/**
 * ACT-CLINEMM-TDP-04 — bounded, in-memory input reader.
 *
 * Reads an incident ZIP (extracting ONLY the target allocation-evidence member
 * in memory, never writing to disk, never following archive paths) or a raw
 * standalone `evidence-twl-allocation.jsonl`. All expansion is bounded and
 * explicit; malformed/ambiguous/over-limit inputs fail with deterministic,
 * typed reason codes — never a stack trace, never raw bytes in the message.
 *
 * SHA-256 digests are computed over the RAW bytes BEFORE any decode/parse.
 */

import { createHash } from "node:crypto"
import { inflateRawSync } from "node:zlib"

export const TWL_ALLOCATION_MEMBER = "evidence-twl-allocation.jsonl"

export const READ_LIMITS = {
	maxArchiveBytes: 64 * 1024 * 1024,
	maxMemberBytes: 32 * 1024 * 1024,
	maxArchiveEntries: 4096,
	maxRecords: 4096,
	maxRecordBytes: 8 * 1024 * 1024,
} as const

export type ReadStatus =
	| "ok"
	| "input_read_failed"
	| "input_parse_failed"
	| "ambiguous_member"
	| "member_missing"
	| "limit_exceeded"
	| "unsupported_archive"

export interface ReadResult {
	readonly status: ReadStatus
	readonly reason: string | null
	readonly inputType: "zip" | "jsonl" | null
	readonly memberName: string | null
	readonly memberBytes: number | null
	readonly memberSha256: string | null
	readonly records: readonly Record<string, unknown>[]
	readonly recordSha256: readonly string[]
	readonly rawArchiveBytes: number | null
	readonly rawArchiveSha256: string | null
}

function sha256Hex(bytes: Uint8Array): string {
	return createHash("sha256").update(bytes).digest("hex")
}

function fail(status: ReadStatus, reason: string, inputType: "zip" | "jsonl" | null): ReadResult {
	return {
		status,
		reason,
		inputType,
		memberName: null,
		memberBytes: null,
		memberSha256: null,
		records: [],
		recordSha256: [],
		rawArchiveBytes: null,
		rawArchiveSha256: null,
	}
}

// --- ZIP (in-memory, bounded) ----------------------------------------------

interface ZipEntry {
	readonly name: string
	readonly method: number
	readonly compressedSize: number
	readonly uncompressedSize: number
	readonly localHeaderOffset: number
}

function readU16(buf: Buffer, off: number): number {
	return buf.readUInt16LE(off)
}
function readU32(buf: Buffer, off: number): number {
	return buf.readUInt32LE(off)
}

function parseCentralDirectory(buf: Buffer): { entries: ZipEntry[] } | { error: string } {
	// Locate End Of Central Directory (signature 0x06054b50), searching the last
	// 64KiB + 22 bytes (max comment + EOCD record).
	const minEocd = Math.max(0, buf.length - (0xffff + 22))
	let eocd = -1
	for (let i = buf.length - 22; i >= minEocd; i -= 1) {
		if (readU32(buf, i) === 0x06054b50) {
			eocd = i
			break
		}
	}
	if (eocd < 0) return { error: "eocd_not_found" }
	const totalEntries = readU16(buf, eocd + 10)
	const cdSize = readU32(buf, eocd + 12)
	const cdOffset = readU32(buf, eocd + 16)
	if (totalEntries > READ_LIMITS.maxArchiveEntries) return { error: "archive_entry_limit_exceeded" }
	if (cdOffset + cdSize > buf.length) return { error: "central_directory_out_of_bounds" }
	const entries: ZipEntry[] = []
	let cursor = cdOffset
	for (let n = 0; n < totalEntries; n += 1) {
		if (cursor + 46 > buf.length) return { error: "central_directory_truncated" }
		if (readU32(buf, cursor) !== 0x02014b50) return { error: "central_directory_signature_invalid" }
		const method = readU16(buf, cursor + 10)
		const compressedSize = readU32(buf, cursor + 20)
		const uncompressedSize = readU32(buf, cursor + 24)
		const nameLen = readU16(buf, cursor + 28)
		const extraLen = readU16(buf, cursor + 30)
		const commentLen = readU16(buf, cursor + 32)
		const localHeaderOffset = readU32(buf, cursor + 42)
		const nameStart = cursor + 46
		if (nameStart + nameLen > buf.length) return { error: "central_directory_name_truncated" }
		const name = buf.subarray(nameStart, nameStart + nameLen).toString("utf8")
		entries.push({ name, method, compressedSize, uncompressedSize, localHeaderOffset })
		cursor = nameStart + nameLen + extraLen + commentLen
	}
	return { entries }
}

function extractMember(buf: Buffer, entry: ZipEntry): { bytes: Buffer } | { error: string } {
	const off = entry.localHeaderOffset
	if (off + 30 > buf.length) return { error: "local_header_out_of_bounds" }
	if (readU32(buf, off) !== 0x04034b50) return { error: "local_header_signature_invalid" }
	const nameLen = readU16(buf, off + 26)
	const extraLen = readU16(buf, off + 28)
	const dataStart = off + 30 + nameLen + extraLen
	if (dataStart + entry.compressedSize > buf.length) return { error: "member_data_out_of_bounds" }
	if (entry.uncompressedSize > READ_LIMITS.maxMemberBytes) return { error: "member_size_limit_exceeded" }
	if (entry.compressedSize > READ_LIMITS.maxArchiveBytes) return { error: "member_compressed_size_limit_exceeded" }
	const compressed = buf.subarray(dataStart, dataStart + entry.compressedSize)
	if (entry.method === 0) {
		return { bytes: Buffer.from(compressed) }
	}
	if (entry.method === 8) {
		try {
			const inflated = inflateRawSync(compressed, { maxOutputLength: READ_LIMITS.maxMemberBytes })
			return { bytes: Buffer.from(inflated) }
		} catch (error) {
			return {
				error:
					error instanceof Error && error.message.includes("larger than")
						? "inflate_size_limit_exceeded"
						: "inflate_failed",
			}
		}
	}
	return { error: "unsupported_compression_method" }
}

// --- JSONL parsing (bounded) ------------------------------------------------

function splitRecords(bytes: Buffer): { records: Record<string, unknown>[]; hashes: string[] } | { error: string } {
	const records: Record<string, unknown>[] = []
	const hashes: string[] = []
	let lineStart = 0
	let count = 0
	for (let i = 0; i <= bytes.length; i += 1) {
		const atEnd = i === bytes.length
		const isNewline = !atEnd && bytes[i] === 0x0a
		if (!atEnd && !isNewline) continue
		const lineEnd = isNewline ? i : bytes.length
		// Strip a trailing CR for CRLF tolerance but hash the exact line bytes
		// excluding the newline delimiter.
		let trimmedEnd = lineEnd
		if (trimmedEnd > lineStart && bytes[trimmedEnd - 1] === 0x0d) trimmedEnd -= 1
		const line = bytes.subarray(lineStart, trimmedEnd)
		lineStart = i + 1
		if (line.length === 0) continue
		count += 1
		if (count > READ_LIMITS.maxRecords) return { error: "record_count_limit_exceeded" }
		if (line.length > READ_LIMITS.maxRecordBytes) return { error: "record_size_limit_exceeded" }
		const text = line.toString("utf8")
		let parsed: unknown
		try {
			parsed = JSON.parse(text)
		} catch {
			return { error: "malformed_jsonl_record" }
		}
		if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
			return { error: "jsonl_record_not_object" }
		}
		records.push(parsed as Record<string, unknown>)
		hashes.push(sha256Hex(line))
	}
	return { records, hashes }
}

function looksLikeZip(bytes: Buffer): boolean {
	return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b
}

/**
 * Read an input path (ZIP or raw JSONL) into bounded, hashed records.
 *
 * `readFileRaw` is injected so this module stays pure w.r.t. the filesystem and
 * the CLI can supply the actual reader.
 */
export function readIncidentInput(inputPath: string, readFileRaw: (path: string) => Buffer): ReadResult {
	let raw: Buffer
	try {
		raw = readFileRaw(inputPath)
	} catch {
		return fail("input_read_failed", "input_file_unreadable", null)
	}
	if (raw.length > READ_LIMITS.maxArchiveBytes) {
		return fail("limit_exceeded", "input_size_limit_exceeded", null)
	}
	if (looksLikeZip(raw)) {
		const rawArchiveSha256 = sha256Hex(raw)
		const cd = parseCentralDirectory(raw)
		if ("error" in cd) return fail("input_parse_failed", cd.error, "zip")
		const matching = cd.entries.filter((e) => e.name === TWL_ALLOCATION_MEMBER)
		if (matching.length === 0) return fail("member_missing", "allocation_member_missing", "zip")
		if (matching.length > 1) return fail("ambiguous_member", "duplicate_allocation_member", "zip")
		const member = extractMember(raw, matching[0])
		if ("error" in member) return fail("input_parse_failed", member.error, "zip")
		const memberSha256 = sha256Hex(member.bytes)
		const split = splitRecords(member.bytes)
		if ("error" in split) return fail("input_parse_failed", split.error, "zip")
		return {
			status: "ok",
			reason: null,
			inputType: "zip",
			memberName: TWL_ALLOCATION_MEMBER,
			memberBytes: member.bytes.length,
			memberSha256,
			records: split.records,
			recordSha256: split.hashes,
			rawArchiveBytes: raw.length,
			rawArchiveSha256,
		}
	}
	// Treat as raw JSONL member.
	const memberSha256 = sha256Hex(raw)
	const split = splitRecords(raw)
	if ("error" in split) return fail("input_parse_failed", split.error, "jsonl")
	return {
		status: "ok",
		reason: null,
		inputType: "jsonl",
		memberName: TWL_ALLOCATION_MEMBER,
		memberBytes: raw.length,
		memberSha256,
		records: split.records,
		recordSha256: split.hashes,
		rawArchiveBytes: null,
		rawArchiveSha256: null,
	}
}
