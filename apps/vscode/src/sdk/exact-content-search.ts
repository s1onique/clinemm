/**
 * ACT-CLINEMM-SDT-05-DETERMINISTIC-EXACT-CONTENT-SEARCH-01
 *
 * Kernel for the bounded, READ-ONLY, deterministic EXACT-TEXT search operation
 * `search_workspace_text`.
 *
 * It composes the proven SDT-01 bounded-discovery discipline (byte-order BFS,
 * no-follow symlinks, per-path authority, monotonic deadline, cancellation,
 * handle cleanup, stable ordering, single authoritative UTF-8 finalizer) and
 * adds the one semantic the incumbent search tools lacked: an EXACT,
 * CASE-SENSITIVE, LITERAL substring search returning one row per matching
 * physical line with truthful completeness.
 *
 * WHAT THE MODEL MAY SUPPLY
 * -------------------------
 * A nonempty single-line literal (`literal`), an optional workspace-root
 * relative `directory`, an optional SDT-01 path `glob` (matched RELATIVE to the
 * selected directory), and a `limit` that can only NARROW the host ceiling.
 * There is deliberately NO absolute path, NO root, NO authority field, NO
 * regex/eval/shell and NO argument that can widen scope.
 *
 * WHAT THE HOST SUPPLIES
 * ----------------------
 * Every authority fact (authorized root, live read authority, task/owner
 * identity, editor trust, per-path disclosure boundary) comes from the host
 * seam (`./repository-inspection-host.ts`). It grants NO authority of its own.
 *
 * DECLARED TEXT DOMAIN
 * --------------------
 * Disk-backed ordinary regular UTF-8 text files inside the authorized scope.
 * A file that contains a NUL byte or is not valid UTF-8 is a declared NON-TEXT
 * exclusion (counted in `skippedNonTextCount`), NOT a silent empty search, and
 * `complete`/`no_matches` are therefore claims about the declared text domain
 * only. A file larger than the per-file cap, an unreadable file, or an
 * enumeration/read failure is an explicit INCOMPLETE cause — never `complete`.
 */

import * as fs from "node:fs"
import * as path from "node:path"
import {
	classifySearchDiscovery,
	type ExactContentSearchStatus,
	INITIAL_SEARCH_DECISION_STATE,
	isSearchTerminal,
	type SearchDecisionCeilings,
	type SearchDecisionState,
	type SearchDiscoveryEvent,
	type SearchTruncationCause,
	stepSearchDiscovery,
} from "./exact-content-search-decision"
import {
	type GlobDirectoryEntry,
	type GlobDirectoryHandle,
	globClosure,
	globStep,
	parseWorkspaceGlob,
	type RepositoryInspectionAuthority,
	type RepositoryInspectionReason,
	resolveContainedDirectory,
} from "./repository-inspection"

// Re-exported so consumers keep importing from this module.
export type { ExactContentSearchStatus, SearchTruncationCause }

/** Default host-owned bounds for `search_workspace_text`. */
export const DEFAULT_EXACT_CONTENT_SEARCH_LIMITS = Object.freeze({
	/** Maximum literal length in UTF-16 code units. */
	maxLiteralChars: 256,
	/** Maximum length of the optional workspace-relative glob pattern. */
	maxGlobChars: 256,
	/** Maximum returned matching lines (also the model `limit` ceiling). */
	maxMatches: 200,
	/** Maximum directories read before the scan budget is exhausted. */
	maxVisitedDirectories: 2000,
	/** Aggregate per-entry work cap across the whole scan. */
	maxConsideredEntries: 20000,
	/** Pending-frontier cap for admitted child directories. */
	maxPendingDirectories: 2000,
	/** Wall-clock scan budget in milliseconds (monotonic clock). */
	maxElapsedMs: 2000,
	/** Ceiling on the serialized model-visible response, in UTF-8 bytes. */
	maxOutputChars: 65536,
	/** Ceiling on the number of files opened for reading. */
	maxOpenedFiles: 2000,
	/** Per-file byte cap: an eligible file larger than this is INCOMPLETE. */
	maxFileBytes: 1024 * 1024,
	/** Aggregate charged read-byte cap across the whole call. */
	maxTotalReadBytes: 32 * 1024 * 1024,
	/** Maximum UTF-16 code units of the bounded matching preview. */
	maxPreviewChars: 320,
	/** Maximum length of the echoed caller operationId (bounded, never authority). */
	maxOperationIdChars: 200,
})

export interface ExactContentSearchLimits {
	readonly maxLiteralChars: number
	readonly maxGlobChars: number
	readonly maxMatches: number
	readonly maxVisitedDirectories: number
	readonly maxConsideredEntries: number
	readonly maxPendingDirectories: number
	readonly maxElapsedMs: number
	readonly maxOutputChars: number
	readonly maxOpenedFiles: number
	readonly maxFileBytes: number
	readonly maxTotalReadBytes: number
	readonly maxPreviewChars: number
	readonly maxOperationIdChars: number
}

export interface ExactContentSearchRequest {
	readonly operationId: string
	/** Nonempty, case-sensitive, single-line exact literal (never a regex/glob). */
	readonly literal: string
	/** Optional workspace-root relative directory restricting the subtree. */
	readonly directory?: string
	/** Optional SDT-01 path glob, matched RELATIVE to the selected directory. */
	readonly glob?: string
	/** Optional returned-row cap (1..maxMatches); the host ceiling is never raised. */
	readonly limit?: number
}

/** One matching physical line. */
export interface ExactContentSearchMatch {
	/** Root-relative POSIX path (never an absolute machine path). */
	readonly path: string
	/** One-based physical line number. */
	readonly line: number
	/** One-based UTF-16 code-unit column of the first case-sensitive literal occurrence. */
	readonly column: number
	/** Bounded excerpt of the matching line (always contains the literal). */
	readonly preview: string
	/** True when the preview is a clipped window of a longer line. */
	readonly previewClipped: boolean
}

export interface ExactContentSearchResult {
	readonly operationId: string
	readonly status: ExactContentSearchStatus
	readonly reason?: RepositoryInspectionReason
	/** The caller-supplied literal, echoed for correlation (bounded). */
	readonly literal: string
	/** The traversal subtree, root-relative POSIX path (`.` for the root). */
	readonly directory: string
	/** The caller-supplied glob, echoed only when supplied. */
	readonly glob?: string
	readonly matches: ExactContentSearchMatch[]
	/** Returned rows (== matches.length). */
	readonly matchCount: number
	/** Matching physical lines found before the returned-row limit. */
	readonly matchedLineCount: number
	readonly truncated: boolean
	readonly truncatedBy?: SearchTruncationCause
	readonly visitedDirectoryCount: number
	readonly consideredEntryCount: number
	readonly openedFileCount: number
	/** Eligible text files searched completely. */
	readonly completedFileCount: number
	/** Aggregate charged read bytes. */
	readonly readByteCount: number
	/** Declared non-text (NUL / invalid UTF-8) exclusions — never silent. */
	readonly skippedNonTextCount: number
	/** Entries excluded because the read boundary marked them protected. */
	readonly filteredProtectedCount: number
	/** Symbolic-link entries not followed or disclosed. */
	readonly skippedLinkCount: number
	readonly authorityApplied: boolean
	readonly note?: string
}

/** True when the literal is a valid, in-domain exact search literal. */
export function isValidExactSearchLiteral(literal: unknown, maxLiteralChars: number): literal is string {
	if (typeof literal !== "string") return false
	if (literal.length === 0 || literal.length > maxLiteralChars) return false
	for (let i = 0; i < literal.length; i += 1) {
		const code = literal.charCodeAt(i)
		// Reject NUL (0x00), LF (0x0A) and CR (0x0D): the literal is single-line.
		if (code === 0x00 || code === 0x0a || code === 0x0d) return false
	}
	return true
}

/** Decoded-text-domain outcome for one file's bytes. */
export type DecodedText = { readonly kind: "text"; readonly text: string } | { readonly kind: "non_text" }

/**
 * The declared UTF-8 text domain decoder.
 *
 * A NUL byte means the file is BINARY (non-text). A byte sequence that is not
 * strict UTF-8 is non-text too (malformed bytes are NEVER replaced as if
 * exact). A leading UTF-8 BOM is treated purely as an ENCODING MARKER and
 * stripped; the content is otherwise never normalised.
 */
export function decodeTextDomain(bytes: Uint8Array): DecodedText {
	for (let i = 0; i < bytes.length; i += 1) {
		if (bytes[i] === 0) return { kind: "non_text" }
	}
	let text: string
	try {
		text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bytes)
	} catch {
		return { kind: "non_text" }
	}
	if (text.length > 0 && text.charCodeAt(0) === 0xfeff) text = text.slice(1)
	return { kind: "text", text }
}

/**
 * Build a bounded preview window around the FIRST literal occurrence.
 *
 * The window ALWAYS contains the literal (callers guarantee
 * `maxPreviewChars >= literal.length`). It never fabricates text.
 */
export function buildExactSearchPreview(
	line: string,
	matchIndex: number,
	literal: string,
	maxPreviewChars: number,
): { readonly preview: string; readonly previewClipped: boolean } {
	if (line.length <= maxPreviewChars) return { preview: line, previewClipped: false }
	const half = Math.floor(Math.max(0, maxPreviewChars - literal.length) / 2)
	let start = Math.max(0, matchIndex - half)
	const end = Math.min(line.length, start + maxPreviewChars)
	if (end - start < maxPreviewChars) start = Math.max(0, end - maxPreviewChars)
	return { preview: line.slice(start, end), previewClipped: start > 0 || end < line.length }
}

// ---------------------------------------------------------------------------
// TOTAL FINAL-OUTPUT ENVELOPE CONTRACT (mirrors SDT-01 C2)
//
// The model-visible result is the JSON serialization of an
// `ExactContentSearchResult`. `maxOutputChars` (host-owned, default 65536
// UTF-8 bytes) bounds THAT serialization — paths, previews, escaping,
// correlation labels, counters, notes and the terminal envelope — not just the
// summed preview lengths.
// ---------------------------------------------------------------------------

/** Byte size of the absolute minimal legal model-visible envelope. */
const EXACT_CONTENT_SEARCH_MINIMAL_ENVELOPE_TEMPLATE = {
	operationId: "",
	status: "refused" as const,
	reason: "request_invalid" as const,
	literal: "",
	directory: ".",
	matches: [] as ExactContentSearchMatch[],
	matchCount: 0,
	matchedLineCount: 0,
	truncated: false,
	visitedDirectoryCount: 0,
	consideredEntryCount: 0,
	openedFileCount: 0,
	completedFileCount: 0,
	readByteCount: 0,
	skippedNonTextCount: 0,
	filteredProtectedCount: 0,
	skippedLinkCount: 0,
	authorityApplied: false,
}

/** Minimum ADMISSIBLE output cap, in UTF-8 bytes of the serialized result. */
export const EXACT_CONTENT_SEARCH_MIN_MODEL_OUTPUT_BYTES = Buffer.byteLength(
	JSON.stringify(EXACT_CONTENT_SEARCH_MINIMAL_ENVELOPE_TEMPLATE),
	"utf8",
)

const SEARCH_TRUNCATION_NOTE =
	"The result is a BOUNDED PARTIAL match, not an exhaustive search. Narrow the literal, directory or scope to see more."
const SEARCH_ENUMERATION_ERROR_NOTE =
	"The result is INCOMPLETE: an authorized in-scope directory could not be enumerated. This is an I/O or read-boundary failure, not an absence of matches."
const SEARCH_INCOMPLETE_NOTE =
	"The result is INCOMPLETE: the bounded scan did not observe its work frontier to be exhausted. This is not an absence of matches."
const SEARCH_READ_ERROR_NOTE =
	"The result is INCOMPLETE: an eligible in-scope file could not be fully searched (unreadable, oversized, or a decode/read failure). This is not an absence of matches."

/** The bound-specific diagnostic note for a truncation cause. */
export function exactSearchTruncationNote(cause: SearchTruncationCause): string {
	if (cause === "enumeration_error") return SEARCH_ENUMERATION_ERROR_NOTE
	if (cause === "incomplete") return SEARCH_INCOMPLETE_NOTE
	if (cause === "read_error" || cause === "file_size_budget" || cause === "read_byte_budget" || cause === "file_budget") {
		return SEARCH_READ_ERROR_NOTE
	}
	return SEARCH_TRUNCATION_NOTE
}

function searchResultBytes(result: ExactContentSearchResult): number {
	return Buffer.byteLength(JSON.stringify(result), "utf8")
}

/** The smallest legal bounded envelope: a short typed refusal. */
function minimalSearchRefusal(): ExactContentSearchResult {
	return { ...EXACT_CONTENT_SEARCH_MINIMAL_ENVELOPE_TEMPLATE, matches: [] }
}

/** Whole-row shortening that preserves status / cause semantics. */
function shortenSearchResult(
	result: ExactContentSearchResult,
	matches: ExactContentSearchMatch[],
	cause: SearchTruncationCause,
): ExactContentSearchResult {
	const demoted = result.status === "complete" || result.status === "no_matches"
	return {
		operationId: result.operationId,
		status: demoted ? "truncated" : result.status,
		...(result.reason === undefined ? {} : { reason: result.reason }),
		literal: result.literal,
		directory: result.directory,
		...(result.glob === undefined ? {} : { glob: result.glob }),
		matches,
		matchCount: matches.length,
		matchedLineCount: result.matchedLineCount,
		truncated: true,
		truncatedBy: cause,
		visitedDirectoryCount: result.visitedDirectoryCount,
		consideredEntryCount: result.consideredEntryCount,
		openedFileCount: result.openedFileCount,
		completedFileCount: result.completedFileCount,
		readByteCount: result.readByteCount,
		skippedNonTextCount: result.skippedNonTextCount,
		filteredProtectedCount: result.filteredProtectedCount,
		skippedLinkCount: result.skippedLinkCount,
		authorityApplied: result.authorityApplied,
		note: exactSearchTruncationNote(cause),
	}
}

function omitSearchNote(result: ExactContentSearchResult, cap: number): ExactContentSearchResult {
	const { note: _omitted, ...rest } = result
	const withoutNote = rest as ExactContentSearchResult
	return searchResultBytes(withoutNote) <= cap ? withoutNote : minimalSearchRefusal()
}

/**
 * ACT-CLINEMM-SDT-05 — the SINGLE authoritative finalization boundary for every
 * model-visible `search_workspace_text` outcome.
 *
 * Total: for any `maxOutputChars >= EXACT_CONTENT_SEARCH_MIN_MODEL_OUTPUT_BYTES`
 * the returned result serializes to at most `maxOutputChars` UTF-8 bytes,
 * whatever the outcome. Escalation: (1) unchanged when it fits (exact fit
 * included); (2) drop WHOLE matches preserving the terminal cause; (3) elide the
 * optional note; (4) a short typed refusal when the echoed identity cannot fit.
 * A cap below the floor is inadmissible: the smallest representable envelope is
 * returned. Dropping the last row NEVER relabels an empty result `no_matches`:
 * `complete`/`no_matches` are demoted to `truncated`.
 */
export function finalizeExactContentSearchResult(
	result: ExactContentSearchResult,
	maxOutputChars: number,
): ExactContentSearchResult {
	const cap = Number.isFinite(maxOutputChars) ? Math.floor(maxOutputChars) : 0
	if (cap < EXACT_CONTENT_SEARCH_MIN_MODEL_OUTPUT_BYTES) return minimalSearchRefusal()
	if (searchResultBytes(result) <= cap) return result

	if (result.matches.length > 0) {
		const cause: SearchTruncationCause = result.truncatedBy ?? "output_budget"
		let matches = result.matches
		while (matches.length > 0 && searchResultBytes(shortenSearchResult(result, matches, cause)) > cap) {
			matches = matches.slice(0, matches.length - 1)
		}
		const shortened = shortenSearchResult(result, matches, cause)
		if (searchResultBytes(shortened) <= cap) return shortened
		return shortened.note === undefined ? shortened : omitSearchNote(shortened, cap)
	}

	const unnoticed = result.note === undefined ? result : omitSearchNote(result, cap)
	if (searchResultBytes(unnoticed) <= cap) return unnoticed
	return minimalSearchRefusal()
}

// ---------------------------------------------------------------------------
// Host-owned runtime seam (transport only — grants NO authority).
//
// The default runtime uses the native async directory iterator and a bounded
// open/read loop. Tests may inject a deterministic runtime (logical clock,
// controlled directory handle, controlled file bytes) to qualify cancellation,
// deadline, byte-charge, oversize and handle-cleanup behaviour. Every path is
// still authorized per-path through `authority.resolvePathAuthority`.
// ---------------------------------------------------------------------------

/** Outcome of a bounded file read. */
export type ExactSearchFileRead =
	| { readonly kind: "ok"; readonly bytes: Uint8Array }
	| { readonly kind: "too_large" }
	| { readonly kind: "error" }

export interface ExactContentSearchRuntime {
	now(): number
	openDirectory(absolutePath: string): Promise<GlobDirectoryHandle>
	/** Read at most `maxBytes` of a regular file; `too_large` when it exceeds the cap. */
	readFileBounded(absolutePath: string, maxBytes: number): Promise<ExactSearchFileRead>
}

const DEFAULT_EXACT_CONTENT_SEARCH_RUNTIME: ExactContentSearchRuntime = {
	now: () => (typeof performance !== "undefined" ? performance.now() : Date.now()),
	openDirectory: async (absolutePath: string): Promise<GlobDirectoryHandle> => {
		const dir = await fs.promises.opendir(absolutePath)
		return {
			read: async () => (await dir.read()) ?? null,
			close: async () => {
				await dir.close()
			},
		}
	},
	readFileBounded: async (absolutePath: string, maxBytes: number): Promise<ExactSearchFileRead> => {
		let handle: fs.promises.FileHandle
		try {
			handle = await fs.promises.open(absolutePath, "r")
		} catch {
			return { kind: "error" }
		}
		try {
			let size: number
			try {
				const st = await handle.stat()
				if (!st.isFile()) return { kind: "error" }
				size = st.size
			} catch {
				return { kind: "error" }
			}
			if (size > maxBytes) return { kind: "too_large" }
			// Bounded read loop: never allocate more than the admitted size.
			const out = Buffer.allocUnsafe(size)
			let offset = 0
			try {
				while (offset < size) {
					const { bytesRead } = await handle.read(out, offset, size - offset, offset)
					if (bytesRead <= 0) break
					offset += bytesRead
				}
			} catch {
				return { kind: "error" }
			}
			return { kind: "ok", bytes: out.subarray(0, offset) }
		} finally {
			try {
				await handle.close()
			} catch {
				/* ancillary cleanup failure: conserve the terminal outcome */
			}
		}
	},
}

function emptySearchResult(
	operationId: string,
	status: ExactContentSearchStatus,
	literal: string,
	directory: string,
	extra?: Partial<ExactContentSearchResult>,
): ExactContentSearchResult {
	return {
		operationId,
		status,
		literal,
		directory,
		matches: [],
		matchCount: 0,
		matchedLineCount: 0,
		truncated: false,
		visitedDirectoryCount: 0,
		consideredEntryCount: 0,
		openedFileCount: 0,
		completedFileCount: 0,
		readByteCount: 0,
		skippedNonTextCount: 0,
		filteredProtectedCount: 0,
		skippedLinkCount: 0,
		authorityApplied: false,
		...extra,
	}
}

/**
 * Conservative upper bound on the NON-match bytes of the model-visible result
 * (echoed labels, worst-case counters, truncation metadata and the longest
 * note). Matches are admitted against `maxOutputChars - reserve`, and the final
 * serialized result is verified authoritatively at the tool-result boundary.
 */
function computeSearchEnvelopeReserve(
	operationId: string,
	literal: string,
	directory: string,
	globLabel: string | undefined,
): number {
	const notes = [SEARCH_TRUNCATION_NOTE, SEARCH_ENUMERATION_ERROR_NOTE, SEARCH_INCOMPLETE_NOTE, SEARCH_READ_ERROR_NOTE]
	let longestNote = ""
	for (const n of notes) if (n.length > longestNote.length) longestNote = n
	const template = {
		operationId,
		status: "truncated",
		reason: "enumeration_error",
		literal,
		directory,
		...(globLabel === undefined ? {} : { glob: globLabel }),
		matches: [] as ExactContentSearchMatch[],
		matchCount: 999999999,
		matchedLineCount: 999999999,
		truncated: true,
		truncatedBy: "enumeration_error",
		visitedDirectoryCount: 999999999,
		consideredEntryCount: 999999999,
		openedFileCount: 999999999,
		completedFileCount: 999999999,
		readByteCount: 999999999,
		skippedNonTextCount: 999999999,
		filteredProtectedCount: 999999999,
		skippedLinkCount: 999999999,
		authorityApplied: true,
		note: longestNote,
	}
	return Buffer.byteLength(JSON.stringify(template), "utf8")
}

/**
 * Bounded, READ-ONLY, deterministic exact-text search over the authorized scope.
 *
 * Authorization is applied PER PATH before any content is read or disclosed: a
 * path the boundary marks `false` (protected) is never opened and never
 * appears; a path whose authority is `"unavailable"` aborts the whole operation
 * (fail-closed). Symbolic links are never followed or disclosed.
 */
export async function runExactContentSearch(
	request: ExactContentSearchRequest,
	authority: RepositoryInspectionAuthority,
	limits: ExactContentSearchLimits = DEFAULT_EXACT_CONTENT_SEARCH_LIMITS,
	isCancelled?: () => boolean,
	runtime: ExactContentSearchRuntime = DEFAULT_EXACT_CONTENT_SEARCH_RUNTIME,
): Promise<ExactContentSearchResult> {
	const dirLabel = request.directory?.trim() || "."
	const literalLabel = typeof request.literal === "string" ? request.literal : ""
	const globLabel = typeof request.glob === "string" ? request.glob : undefined
	if (isCancelled?.() === true) {
		return emptySearchResult(request.operationId, "cancelled", literalLabel, dirLabel, { reason: "cancelled" })
	}

	// Supported input domain — unsupported values refuse BEFORE any traversal.
	if (!isValidExactSearchLiteral(request.literal, limits.maxLiteralChars)) {
		return emptySearchResult(request.operationId, "unsupported_input", literalLabel, dirLabel, {
			reason: "unsupported_input",
			...(globLabel === undefined ? {} : { glob: globLabel }),
		})
	}
	let patternSegments: string[] | undefined
	if (globLabel !== undefined) {
		patternSegments = parseWorkspaceGlob(globLabel, limits.maxGlobChars)
		if (patternSegments === undefined) {
			return emptySearchResult(request.operationId, "unsupported_input", literalLabel, dirLabel, {
				reason: "unsupported_input",
				glob: globLabel,
			})
		}
	}
	const limit = request.limit ?? limits.maxMatches
	if (!Number.isInteger(limit) || limit < 1 || limit > limits.maxMatches) {
		return emptySearchResult(request.operationId, "unsupported_input", literalLabel, dirLabel, {
			reason: "unsupported_input",
			...(globLabel === undefined ? {} : { glob: globLabel }),
		})
	}

	let authorizedRoot: string
	try {
		authorizedRoot = fs.realpathSync(authority.authorizedRoot)
	} catch {
		return emptySearchResult(request.operationId, "refused", literalLabel, dirLabel, {
			reason: "authority_unbound",
			...(globLabel === undefined ? {} : { glob: globLabel }),
		})
	}
	const normalized = resolveContainedDirectory(authorizedRoot, request.directory)
	if (normalized === undefined) {
		return emptySearchResult(request.operationId, "refused", literalLabel, dirLabel, {
			reason: "out_of_scope",
			...(globLabel === undefined ? {} : { glob: globLabel }),
		})
	}
	const rootDirLabel = path.relative(authorizedRoot, normalized.abs).split(path.sep).join("/") || "."

	const dirAuthority = authority.resolvePathAuthority(normalized.abs)
	if (dirAuthority === "unavailable") {
		return emptySearchResult(request.operationId, "refused", literalLabel, rootDirLabel, {
			reason: "authority_unavailable",
			...(globLabel === undefined ? {} : { glob: globLabel }),
		})
	}
	if (dirAuthority === false) {
		return emptySearchResult(request.operationId, "refused", literalLabel, rootDirLabel, {
			reason: "out_of_scope",
			...(globLabel === undefined ? {} : { glob: globLabel }),
		})
	}

	let stat: fs.Stats
	try {
		stat = fs.statSync(normalized.abs)
	} catch (error) {
		const code = (error as NodeJS.ErrnoException | undefined)?.code
		if (code === "ENOENT" || code === "ENOTDIR") {
			return emptySearchResult(request.operationId, "not_found", literalLabel, rootDirLabel, {
				reason: "not_found",
				...(globLabel === undefined ? {} : { glob: globLabel }),
			})
		}
		return emptySearchResult(request.operationId, "truncated", literalLabel, rootDirLabel, {
			reason: "enumeration_error",
			truncated: true,
			truncatedBy: "enumeration_error",
			authorityApplied: true,
			note: SEARCH_ENUMERATION_ERROR_NOTE,
			...(globLabel === undefined ? {} : { glob: globLabel }),
		})
	}
	if (!stat.isDirectory()) {
		return emptySearchResult(request.operationId, "unsupported_input", literalLabel, rootDirLabel, {
			reason: "unsupported_input",
			...(globLabel === undefined ? {} : { glob: globLabel }),
		})
	}

	return searchDirectoryBounded(
		request.operationId,
		literalLabel,
		globLabel,
		patternSegments,
		normalized.abs,
		authorizedRoot,
		limit,
		authority,
		limits,
		isCancelled,
		runtime,
	)
}

/**
 * Yield one row per matching physical line, in ascending line order, LAZILY so
 * the caller can stop admitting rows the instant the decision relation becomes
 * terminal (a bounded scan never materialises an unbounded row list).
 */
function* iterateMatchingLines(
	text: string,
	literal: string,
	maxPreviewChars: number,
): Generator<{ line: number; column: number; preview: string; previewClipped: boolean }> {
	// LF/CRLF physical lines; a final line without a trailing newline is a line.
	// A lone CR is retained as an ordinary character (never silently normalised).
	let lineNo = 0
	let start = 0
	const length = text.length
	while (start < length) {
		const nl = text.indexOf("\n", start)
		const rawEnd = nl === -1 ? length : nl
		let contentEnd = rawEnd
		if (contentEnd > start && text.charCodeAt(contentEnd - 1) === 0x0d) contentEnd -= 1 // CRLF terminator
		const line = text.slice(start, contentEnd)
		lineNo += 1
		const idx = line.indexOf(literal)
		if (idx !== -1) {
			const { preview, previewClipped } = buildExactSearchPreview(line, idx, literal, maxPreviewChars)
			yield { line: lineNo, column: idx + 1, preview, previewClipped }
		}
		start = nl === -1 ? length : nl + 1
	}
}

/**
 * The bounded, pattern-pruned breadth-first exact-content traversal.
 *
 * BFS over byte-order-sorted directory entries gives a deterministic order for a
 * fixed filesystem snapshot. Exhaustion is an OBSERVATION (queue drained, last
 * directory reached EOF, no terminal cut) — never inferred from absence of
 * failure. A match row is admitted through the SAME decision relation as every
 * other charged event, so no row can be added past a frozen ceiling.
 */
async function searchDirectoryBounded(
	operationId: string,
	literal: string,
	globLabel: string | undefined,
	patternSegments: readonly string[] | undefined,
	startAbs: string,
	authorizedRoot: string,
	limit: number,
	authority: RepositoryInspectionAuthority,
	limits: ExactContentSearchLimits,
	isCancelled?: () => boolean,
	runtime: ExactContentSearchRuntime = DEFAULT_EXACT_CONTENT_SEARCH_RUNTIME,
): Promise<ExactContentSearchResult> {
	const rootDirLabel = path.relative(authorizedRoot, startAbs).split(path.sep).join("/") || "."
	const globField = globLabel === undefined ? {} : { glob: globLabel }

	// The glob is matched RELATIVE to the selected directory: at the base there
	// are zero consumed segments. A rejected (`undefined`) pattern already
	// returned `unsupported_input` before traversal.
	const baseStates = patternSegments === undefined ? undefined : globClosure(patternSegments, new Set<number>([0]))
	const envelopeReserve = computeSearchEnvelopeReserve(operationId, literal, rootDirLabel, globLabel)
	const ceilings: SearchDecisionCeilings = {
		matchLimit: limit,
		maxVisitedDirectories: limits.maxVisitedDirectories,
		maxConsideredEntries: limits.maxConsideredEntries,
		maxPendingDirectories: limits.maxPendingDirectories,
		maxOpenedFiles: limits.maxOpenedFiles,
		maxTotalReadBytes: limits.maxTotalReadBytes,
		maxOutputChars: limits.maxOutputChars,
		envelopeReserve,
	}

	let state: SearchDecisionState = INITIAL_SEARCH_DECISION_STATE
	const matches: ExactContentSearchMatch[] = []
	let filteredProtected = 0
	let skippedLinks = 0
	let skippedNonText = 0
	let completedFiles = 0
	const queue: Array<{ abs: string; states: Set<number> | undefined }> = [{ abs: startAbs, states: baseStates }]
	let lastDirectoryEofObserved = false
	const startedAt = runtime.now()
	const deadlineExceeded = (): boolean => runtime.now() - startedAt > limits.maxElapsedMs
	const apply = (event: SearchDiscoveryEvent): ReturnType<typeof stepSearchDiscovery> => {
		const result = stepSearchDiscovery(state, event, ceilings)
		state = result.state
		return result
	}
	const cancelledResult = (): ExactContentSearchResult =>
		emptySearchResult(operationId, "cancelled", literal, rootDirLabel, {
			reason: "cancelled",
			authorityApplied: true,
			...globField,
		})

	try {
		while (queue.length > 0 && !isSearchTerminal(state)) {
			if (isCancelled?.() === true) return cancelledResult()
			if (deadlineExceeded()) {
				apply({ kind: "time_budget_cut" })
				break
			}
			const dirAdmission = apply({ kind: "directory_attempted" })
			if (!dirAdmission.admitted) break
			const current = queue.shift() as { abs: string; states: Set<number> | undefined }

			let handle: GlobDirectoryHandle
			try {
				handle = await runtime.openDirectory(current.abs)
			} catch {
				apply({ kind: "enumeration_error" })
				break
			}

			const buffer: GlobDirectoryEntry[] = []
			lastDirectoryEofObserved = false
			try {
				while (true) {
					if (isCancelled?.() === true) return cancelledResult()
					if (deadlineExceeded()) {
						apply({ kind: "time_budget_cut" })
						break
					}
					let entry: GlobDirectoryEntry | null
					try {
						entry = await handle.read()
					} catch {
						apply({ kind: "enumeration_error" })
						break
					}
					// OBSERVE clock/cancellation AFTER the await and BEFORE admitting
					// any further entry — and before treating a returned EOF as an
					// unconditional complete state.
					if (isCancelled?.() === true) return cancelledResult()
					if (deadlineExceeded()) {
						apply({ kind: "time_budget_cut" })
						break
					}
					if (entry === null) {
						lastDirectoryEofObserved = true
						break
					}
					const entryAdmission = apply({ kind: "entry_attempted" })
					if (!entryAdmission.admitted) break
					buffer.push(entry)
				}
			} finally {
				try {
					await handle.close()
				} catch {
					/* ancillary cleanup failure: conserve the terminal outcome */
				}
			}
			if (isCancelled?.() === true) return cancelledResult()
			if (deadlineExceeded()) {
				apply({ kind: "time_budget_cut" })
				break
			}
			if (isSearchTerminal(state)) break

			// Deterministic byte-order over the bounded admitted buffer.
			buffer.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))

			for (const entry of buffer) {
				if (isCancelled?.() === true) return cancelledResult()
				if (deadlineExceeded()) {
					apply({ kind: "time_budget_cut" })
					break
				}
				const childAbs = path.join(current.abs, entry.name)
				if (entry.isSymbolicLink()) {
					skippedLinks += 1
					continue
				}
				const isDirectory = entry.isDirectory()
				const isFile = entry.isFile()
				if (!isDirectory && !isFile) continue

				const childAuthority = authority.resolvePathAuthority(childAbs)
				if (childAuthority === "unavailable") {
					apply({ kind: "authority_loss" })
					break
				}
				if (childAuthority === false) {
					filteredProtected += 1
					continue
				}

				// Pattern prune: a child that cannot be a prefix of any match (and is
				// not itself a match) is neither entered nor read.
				let childStates: Set<number> | undefined
				let isGlobMatch = true
				if (patternSegments !== undefined) {
					if (current.states === undefined) continue
					childStates = globStep(patternSegments, current.states, entry.name)
					if (childStates.size === 0) continue
					isGlobMatch = childStates.has(patternSegments.length)
				}

				if (isDirectory) {
					const queueAdmission = apply({ kind: "queue_attempted" })
					if (!queueAdmission.admitted) break
					queue.push({ abs: childAbs, states: childStates })
					continue
				}

				// A regular file: the glob (when supplied) restricts which files are
				// in the declared search scope. A non-matching file is outside it.
				if (!isGlobMatch) continue
				if (isSearchTerminal(state)) break

				const fileOutcome = await searchOneFile(
					childAbs,
					authorizedRoot,
					literal,
					limits,
					apply,
					state,
					matches,
					isCancelled,
					deadlineExceeded,
					runtime,
				)
				state = fileOutcome.state
				if (fileOutcome.skippedNonText) skippedNonText += 1
				if (fileOutcome.completed) completedFiles += 1
				if (fileOutcome.stop) break
			}
		}
	} catch {
		// Any unexpected failure is truthful incompleteness, not absence.
		apply({ kind: "enumeration_error" })
	}

	// Cancellation observed at the final boundary wins (no partial disclosure).

	// Cancellation observed at the final boundary wins (no partial disclosure).
	if (isCancelled?.() === true) return cancelledResult()
	// EXHAUSTION IS AN OBSERVATION, NEVER AN INFERENCE. The frontier counts as
	// successfully exhausted ONLY when the traversal actually observed it: the
	// admitted work queue is empty, no terminal cut or enumeration failure was
	// recorded, the last directory reached a successful EOF and no buffered entry
	// was left undisclosed.
	const frontierObservedExhausted =
		queue.length === 0 && lastDirectoryEofObserved && !isSearchTerminal(state) && state.truncatedBy === undefined
	if (frontierObservedExhausted) apply({ kind: "exhausted" })

	const classification = classifySearchDiscovery(state)
	if (classification.status === "refused") {
		return emptySearchResult(operationId, "refused", literal, rootDirLabel, {
			reason: "authority_unavailable",
			...globField,
		})
	}
	if (classification.status === "cancelled") return cancelledResult()

	const truncationCause = classification.truncatedBy
	const isTruncated = truncationCause !== undefined
	return {
		operationId,
		status: isTruncated ? "truncated" : classification.status,
		...(truncationCause === undefined ? {} : { truncatedBy: truncationCause }),
		...(truncationCause === "enumeration_error" ? { reason: "enumeration_error" as const } : {}),
		literal,
		directory: rootDirLabel,
		...globField,
		matches,
		matchCount: matches.length,
		matchedLineCount: state.matchedLines,
		truncated: isTruncated,
		visitedDirectoryCount: state.visitedDirectories,
		consideredEntryCount: state.consideredEntries,
		openedFileCount: state.openedFiles,
		completedFileCount: completedFiles,
		readByteCount: state.readBytes,
		skippedNonTextCount: skippedNonText,
		filteredProtectedCount: filteredProtected,
		skippedLinkCount: skippedLinks,
		authorityApplied: true,
		...(isTruncated ? { note: exactSearchTruncationNote(truncationCause) } : {}),
	}
}

interface OneFileOutcome {
	readonly state: SearchDecisionState
	readonly skippedNonText: boolean
	readonly completed: boolean
	readonly stop: boolean
}

/**
 * Search ONE eligible regular file: charge the open, read bounded, charge the
 * ACTUAL bytes read (independent of any match), decode the declared UTF-8 text
 * domain, then admit each matching line through the decision relation lazily.
 * A failure to read or an oversize file is an INCOMPLETE cause (never silent).
 */
async function searchOneFile(
	absPath: string,
	authorizedRoot: string,
	literal: string,
	limits: ExactContentSearchLimits,
	apply: (event: SearchDiscoveryEvent) => ReturnType<typeof stepSearchDiscovery>,
	initialState: SearchDecisionState,
	matches: ExactContentSearchMatch[],
	isCancelled: (() => boolean) | undefined,
	deadlineExceeded: () => boolean,
	runtime: ExactContentSearchRuntime,
): Promise<OneFileOutcome> {
	let state = initialState
	const applyTracked = (event: SearchDiscoveryEvent): ReturnType<typeof stepSearchDiscovery> => {
		const result = apply(event)
		state = result.state
		return result
	}
	const stopOutcome = (): OneFileOutcome => ({ state, skippedNonText: false, completed: false, stop: true })

	const opened = applyTracked({ kind: "file_opened" })
	if (!opened.admitted) return stopOutcome()
	if (isCancelled?.() === true) {
		state = applyTracked({ kind: "cancelled" }).state
		return stopOutcome()
	}
	if (deadlineExceeded()) {
		state = applyTracked({ kind: "time_budget_cut" }).state
		return stopOutcome()
	}

	let read: ExactSearchFileRead
	try {
		read = await runtime.readFileBounded(absPath, limits.maxFileBytes)
	} catch {
		state = applyTracked({ kind: "read_error" }).state
		return stopOutcome()
	}
	// Observe stop AFTER the await and BEFORE admitting anything from the value
	// just returned (including a successful read).
	if (isCancelled?.() === true) {
		state = applyTracked({ kind: "cancelled" }).state
		return stopOutcome()
	}
	if (deadlineExceeded()) {
		state = applyTracked({ kind: "time_budget_cut" }).state
		return stopOutcome()
	}
	if (read.kind === "too_large") {
		state = applyTracked({ kind: "file_size_exceeded" }).state
		return stopOutcome()
	}
	if (read.kind === "error") {
		state = applyTracked({ kind: "read_error" }).state
		return stopOutcome()
	}

	const charged = applyTracked({ kind: "bytes_charged", cost: read.bytes.length })
	if (!charged.admitted) return stopOutcome()

	const decoded = decodeTextDomain(read.bytes)
	if (decoded.kind === "non_text") {
		applyTracked({ kind: "excluded" })
		return { state, skippedNonText: true, completed: false, stop: false }
	}

	const relPath = path.relative(authorizedRoot, absPath).split(path.sep).join("/")
	for (const row of iterateMatchingLines(decoded.text, literal, limits.maxPreviewChars)) {
		if (isCancelled?.() === true) {
			state = applyTracked({ kind: "cancelled" }).state
			return stopOutcome()
		}
		if (deadlineExceeded()) {
			state = applyTracked({ kind: "time_budget_cut" }).state
			return stopOutcome()
		}
		const match: ExactContentSearchMatch = {
			path: relPath,
			line: row.line,
			column: row.column,
			preview: row.preview,
			previewClipped: row.previewClipped,
		}
		const cost = Buffer.byteLength(JSON.stringify(match), "utf8") + (matches.length > 0 ? 1 : 0)
		const admission = applyTracked({ kind: "row_found", cost })
		if (!admission.admitted) return stopOutcome()
		matches.push(match)
	}

	return { state, skippedNonText: false, completed: true, stop: false }
}
