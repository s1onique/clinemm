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
	/**
	 * ACT-CLINEMM-SDT-03 — optional ADMITTED CANDIDATE SET from a prior bounded
	 * discovery, as root-relative POSIX paths. When present the traversal is
	 * constrained to EXACTLY those files: a regular file outside the set is
	 * never opened and never charged (a PRE-OPEN admission restriction, never a
	 * post-read filter). Absent = the incumbent unconstrained behaviour, so
	 * every existing caller is byte-for-byte conserved.
	 */
	readonly candidatePaths?: readonly string[]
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
		// ACT-CLINEMM-SDT-05-C1 (C1-F5): the STRICT decoder's BOM-removal policy is
		// the SINGLE policy — `ignoreBOM: false` strips exactly ONE leading
		// byte-order mark and preserves every subsequent code unit. There is
		// deliberately NO manual second slice: a doubled BOM keeps its second
		// U+FEFF as content (earliest occurrence is then at UTF-16 column 2).
		text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bytes)
	} catch {
		return { kind: "non_text" }
	}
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

/**
 * Outcome of a bounded file read.
 *
 * ACT-CLINEMM-SDT-05-C1 (C1-F2/C1-F3): every outcome reports the PHYSICAL bytes
 * the native boundary actually returned (`chargedBytes`) — including on a
 * failed or over-allowance read — so admission and accounting cannot diverge.
 * `too_large` / `error` report the bytes transferred before the boundary
 * stopped (0 when only descriptor metadata established the oversize condition).
 */
export type ExactSearchFileRead =
	| { readonly kind: "ok"; readonly bytes: Uint8Array; readonly chargedBytes?: number }
	| { readonly kind: "too_large"; readonly chargedBytes?: number }
	| { readonly kind: "error"; readonly chargedBytes?: number }

/**
 * ACT-CLINEMM-SDT-05-C1 (C1-F1): the host-bound authority reference for ONE
 * search operation. `revalidateAuthority` re-asks the incumbent host seam about
 * the SAME captured binding (never recapturing a new authority) and answers
 * `true` only while that bound identity is still current and valid.
 */
export interface ExactContentSearchAuthority extends RepositoryInspectionAuthority {
	/**
	 * REQUIRED current-authority check produced by the incumbent host: `true`
	 * only while the SAME bound identity (root/task/owner/grant/decision epoch,
	 * live + valid) is still current. Never a literal true.
	 */
	readonly revalidateAuthority: () => boolean
}

export interface ExactContentSearchRuntime {
	now(): number
	openDirectory(absolutePath: string): Promise<GlobDirectoryHandle>
	/**
	 * Read at most `maxBytes` of a regular file; `too_large` when it exceeds the
	 * cap. `maxBytes` is the ADMITTED allowance = min(remaining per-file,
	 * remaining aggregate) — the native boundary must never be asked for more.
	 * `guard` (ACT-CLINEMM-SDT-05-C1) is an optional read-admission predicate
	 * the reader re-consults before starting ANOTHER awaited chunk read; a false
	 * answer stops the read and reports the bytes actually transferred.
	 */
	readFileBounded(absolutePath: string, maxBytes: number, guard?: () => boolean): Promise<ExactSearchFileRead>
}

/**
 * ACT-CLINEMM-SDT-03: the incumbent bounded receiving read seam is REUSED by the
 * bounded composition's range-read stage (narrow export — no behaviour change).
 */
export const DEFAULT_EXACT_CONTENT_SEARCH_RUNTIME: ExactContentSearchRuntime = {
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
	/**
	 * ACT-CLINEMM-SDT-05-C1 (C1-F4): the RECEIVING-side native open/descriptor
	 * seam. A prior Dirent classification is NOT trusted: the final component is
	 * opened with O_NOFOLLOW (so a path replaced by a symbolic link is refused,
	 * not followed), the DESCRIPTOR type must be a regular file, and the
	 * descriptor identity (dev/ino) must match the pre-open lstat identity. The
	 * bounded read loop never allocates or reads beyond the admitted `maxBytes`
	 * and reports the PHYSICAL bytes actually transferred.
	 */
	readFileBounded: async (absolutePath: string, maxBytes: number, guard?: () => boolean): Promise<ExactSearchFileRead> => {
		const cap = Number.isFinite(maxBytes) ? Math.max(0, Math.floor(maxBytes)) : 0
		const admit = (): boolean => {
			if (guard === undefined) return true
			try {
				return guard() === true
			} catch {
				return false
			}
		}
		if (!admit()) return { kind: "error", chargedBytes: 0 }
		// Pre-open identity observation. Rejects a link or non-regular entry
		// without opening it at all.
		let before: fs.Stats
		try {
			before = await fs.promises.lstat(absolutePath)
		} catch {
			return { kind: "error", chargedBytes: 0 }
		}
		if (before.isSymbolicLink() || !before.isFile()) return { kind: "error", chargedBytes: 0 }
		// C2-FA (receiving admission): re-consume the invocation-bound guard
		// AFTER the awaited lstat and immediately before the native open. A
		// revocation observed during the metadata await admits NO open at all.
		if (!admit()) return { kind: "error", chargedBytes: 0 }

		let handle: fs.promises.FileHandle
		try {
			const noFollow = typeof fs.constants.O_NOFOLLOW === "number" ? fs.constants.O_NOFOLLOW : 0
			handle = await fs.promises.open(absolutePath, fs.constants.O_RDONLY | noFollow)
		} catch {
			return { kind: "error", chargedBytes: 0 }
		}
		try {
			// C2-FA: after open returns, before ANY further non-cleanup native work.
			if (!admit()) return { kind: "error", chargedBytes: 0 }
			let size: number
			let dev: number
			let ino: number
			try {
				const st = await handle.stat()
				if (!st.isFile()) return { kind: "error", chargedBytes: 0 }
				// Observed identity drift between lstat and the descriptor: the path
				// was replaced. Refuse rather than read an unverified regular file.
				if (st.dev !== before.dev || st.ino !== before.ino) return { kind: "error", chargedBytes: 0 }
				size = st.size
				dev = st.dev
				ino = st.ino
			} catch {
				return { kind: "error", chargedBytes: 0 }
			}
			// C2-FA: after the descriptor stat returns and immediately before the
			// FIRST content read — and before any oversize/empty promotion.
			if (!admit()) return { kind: "error", chargedBytes: 0 }
			// Metadata-only oversize determination: no content byte is consumed.
			if (size > cap) return { kind: "too_large", chargedBytes: 0 }
			if (size === 0) return { kind: "ok", bytes: Buffer.alloc(0), chargedBytes: 0 }
			// Bounded read loop: never allocate or read beyond the admitted size.
			const out = Buffer.allocUnsafe(size)
			let offset = 0
			try {
				while (offset < size) {
					// C2-FA: re-consume the guard immediately before EACH chunk read
					// (first and every subsequent). A read already in flight is not a
					// violation; a NEW dispatch after a stop observation is.
					if (!admit()) return { kind: "error", chargedBytes: offset }
					const { bytesRead } = await handle.read(out, offset, size - offset, offset)
					if (bytesRead <= 0) break
					offset += bytesRead
				}
			} catch {
				// Any bytes transferred before the failure are still charged.
				return { kind: "error", chargedBytes: offset }
			}
			// C2-FA: after the returned content observation, do not promote to
			// `ok` when a cooperative stop has been observed.
			if (!admit()) return { kind: "error", chargedBytes: offset }
			// A SHORT read (EOF before the observed size) is NOT complete coverage.
			if (offset !== size) return { kind: "error", chargedBytes: offset }
			// Re-observe descriptor identity after the read: drift is incomplete.
			try {
				const after = await handle.stat()
				if (after.dev !== dev || after.ino !== ino || after.size !== size) {
					return { kind: "error", chargedBytes: offset }
				}
			} catch {
				return { kind: "error", chargedBytes: offset }
			}
			// C2-FA: after the returned metadata observation, no promotion on stop.
			if (!admit()) return { kind: "error", chargedBytes: offset }
			return { kind: "ok", bytes: out.subarray(0, offset), chargedBytes: offset }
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
	authority: ExactContentSearchAuthority,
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

	// ACT-CLINEMM-SDT-03 — an ADMITTED CANDIDATE SET (when supplied) is a typed
	// input contract: every entry must be a root-relative POSIX path with no
	// traversal and no absolute form. A malformed set refuses BEFORE traversal.
	let candidateSet: Set<string> | undefined
	if (request.candidatePaths !== undefined) {
		if (!Array.isArray(request.candidatePaths)) {
			return emptySearchResult(request.operationId, "unsupported_input", literalLabel, dirLabel, {
				reason: "unsupported_input",
				...(globLabel === undefined ? {} : { glob: globLabel }),
			})
		}
		const set = new Set<string>()
		for (const entry of request.candidatePaths) {
			if (typeof entry !== "string" || entry.length === 0) {
				return emptySearchResult(request.operationId, "unsupported_input", literalLabel, dirLabel, {
					reason: "unsupported_input",
					...(globLabel === undefined ? {} : { glob: globLabel }),
				})
			}
			if (entry.startsWith("/") || entry.includes("\\") || entry.split("/").some((seg) => seg === ".." || seg === ".")) {
				return emptySearchResult(request.operationId, "unsupported_input", literalLabel, dirLabel, {
					reason: "unsupported_input",
					...(globLabel === undefined ? {} : { glob: globLabel }),
				})
			}
			set.add(entry)
		}
		candidateSet = set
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
		candidateSet,
	)
}

/**
 * ACT-CLINEMM-SDT-05-C2 (C2-FA/C2-FB): the canonical DISCLOSURE AUTHORITY
 * perimeter, factored OUT of the kernel egress closure so the SAME policy can
 * be re-consumed synchronously at the registered tool's final publication
 * boundary (after the awaited kernel result, before finalization) without
 * duplicating policy or widening scope.
 *
 * Subordinate to CURRENT authority: it re-asks the incumbent host seam about
 * the SAME captured binding (`revalidateAuthority`) and re-asks the live
 * per-path policy for the authorized root, the selected subtree and every
 * retained row path. A throw or an `unavailable` answer is fail-closed.
 */
export function searchDisclosurePermitted(
	authority: ExactContentSearchAuthority,
	authorizedRoot: string,
	subtreeAbs: string,
	retainedRowPaths: readonly string[],
): boolean {
	const authorityIsCurrent = (): boolean => {
		try {
			return authority.revalidateAuthority() === true
		} catch {
			return false
		}
	}
	const pathUsable = (abs: string): boolean => {
		try {
			return authority.resolvePathAuthority(abs) === true
		} catch {
			return false
		}
	}
	if (!authorityIsCurrent()) return false
	if (!pathUsable(authorizedRoot)) return false
	if (!pathUsable(subtreeAbs)) return false
	for (const relPath of retainedRowPaths) {
		if (!pathUsable(path.join(authorizedRoot, ...relPath.split("/")))) return false
	}
	return true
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
		// ACT-CLINEMM-SDT-05-C1 (C1-F5): ONLY a CR that immediately precedes the
		// LF forming a CRLF terminator is removed. A lone CR (interior, or the
		// last code unit at EOF with no LF) is ordinary TEXT and is retained —
		// including in the preview.
		if (nl !== -1 && contentEnd > start && text.charCodeAt(contentEnd - 1) === 0x0d) contentEnd -= 1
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
	authority: ExactContentSearchAuthority,
	limits: ExactContentSearchLimits,
	isCancelled?: () => boolean,
	runtime: ExactContentSearchRuntime = DEFAULT_EXACT_CONTENT_SEARCH_RUNTIME,
	/** ACT-CLINEMM-SDT-03: the admitted candidate set (undefined = unconstrained). */
	candidateSet?: ReadonlySet<string>,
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
	const refusedResult = (): ExactContentSearchResult =>
		emptySearchResult(operationId, "refused", literal, rootDirLabel, {
			reason: "authority_unavailable",
			...globField,
		})

	// ---------------------------------------------------------------------
	// ACT-CLINEMM-SDT-05-C1 (C1-F1): the bound authority is CONSUMED at each
	// actual USE and at the PUBLICATION boundary — not only at discovery.
	// `authorityIsCurrent` re-asks the incumbent host seam about the SAME
	// captured binding; `pathUsable` re-asks the live per-path policy.
	// ---------------------------------------------------------------------
	let authorityLostInFlight = false
	const authorityIsCurrent = (): boolean => {
		try {
			return authority.revalidateAuthority() === true
		} catch {
			return false
		}
	}
	const pathUsable = (abs: string): boolean => {
		try {
			return authority.resolvePathAuthority(abs) === true
		} catch {
			return false
		}
	}
	/** Record an observed authority loss AND remember it beyond the relation. */
	const markAuthorityLoss = (): void => {
		authorityLostInFlight = true
		apply({ kind: "authority_loss" })
	}
	/**
	 * FINAL DISCLOSURE DECISION — subordinate to CURRENT authority and
	 * INDEPENDENT of the terminal scan state. A complete/no_matches/truncated/
	 * cancelled scan state absorbs a later `authority_loss` event, so disclosure
	 * cannot be decided through the relation. Every retained row path and the
	 * traversed root are re-authorized under the ORIGINAL bound identity; a
	 * failure suppresses ALL rows, paths and previews.
	 */
	const disclosurePermitted = (): boolean => {
		if (authorityLostInFlight) return false
		return searchDisclosurePermitted(
			authority,
			authorizedRoot,
			startAbs,
			matches.map((match) => match.path),
		)
	}
	const gate = (candidate: ExactContentSearchResult): ExactContentSearchResult =>
		disclosurePermitted() ? candidate : refusedResult()

	try {
		while (queue.length > 0 && !isSearchTerminal(state)) {
			if (isCancelled?.() === true) return gate(cancelledResult())
			if (deadlineExceeded()) {
				apply({ kind: "time_budget_cut" })
				break
			}
			if (!authorityIsCurrent()) {
				markAuthorityLoss()
				break
			}
			const dirAdmission = apply({ kind: "directory_attempted" })
			if (!dirAdmission.admitted) break
			const current = queue.shift() as { abs: string; states: Set<number> | undefined }
			// C1-F1 (use boundary): a QUEUED directory is revalidated BEFORE it
			// is opened — a directory authorized when queued may be denied now.
			if (!authorityIsCurrent() || !pathUsable(current.abs)) {
				markAuthorityLoss()
				break
			}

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
					if (isCancelled?.() === true) return gate(cancelledResult())
					if (deadlineExceeded()) {
						apply({ kind: "time_budget_cut" })
						break
					}
					// C1-F1: authority is re-consulted before each awaited entry read.
					if (!authorityIsCurrent() || !pathUsable(current.abs)) {
						markAuthorityLoss()
						break
					}
					let entry: GlobDirectoryEntry | null
					try {
						entry = await handle.read()
					} catch {
						apply({ kind: "enumeration_error" })
						break
					}
					// OBSERVE clock/cancellation/authority AFTER the await and BEFORE
					// admitting any further entry — and before treating a returned EOF
					// as an unconditional complete state.
					if (!authorityIsCurrent() || !pathUsable(current.abs)) {
						markAuthorityLoss()
						break
					}
					if (isCancelled?.() === true) return gate(cancelledResult())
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
			// C1-F1: after cleanup, and before any buffered entry is consumed.
			if (!authorityIsCurrent() || !pathUsable(current.abs)) {
				markAuthorityLoss()
				break
			}
			if (isCancelled?.() === true) return gate(cancelledResult())
			if (deadlineExceeded()) {
				apply({ kind: "time_budget_cut" })
				break
			}
			if (isSearchTerminal(state)) break
			if (authorityLostInFlight) break

			// Deterministic byte-order over the bounded admitted buffer.
			buffer.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))

			for (const entry of buffer) {
				if (isCancelled?.() === true) return gate(cancelledResult())
				if (deadlineExceeded()) {
					apply({ kind: "time_budget_cut" })
					break
				}
				if (!authorityIsCurrent()) {
					markAuthorityLoss()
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
					markAuthorityLoss()
					break
				}
				if (childAuthority === false) {
					// An INITIAL discovery-time policy exclusion is intentional and
					// stays excluded (never re-entered as a use-boundary refusal).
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
				// ACT-CLINEMM-SDT-03 — the ADMITTED CANDIDATE SET (when supplied)
				// restricts which files may be OPENED at all. The check is made
				// BEFORE searchOneFile, so a file outside the admitted set is never
				// opened, never charged and never read: it is out of the declared
				// scope, exactly like a glob non-match.
				if (candidateSet !== undefined) {
					const relCandidate = path.relative(authorizedRoot, childAbs).split(path.sep).join("/")
					if (!candidateSet.has(relCandidate)) continue
				}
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
					authorityIsCurrent,
					pathUsable,
					markAuthorityLoss,
				)
				state = fileOutcome.state
				if (fileOutcome.skippedNonText) skippedNonText += 1
				if (fileOutcome.completed) completedFiles += 1
				if (fileOutcome.stop) break
				if (authorityLostInFlight) break
			}
		}
	} catch {
		// Any unexpected failure is truthful incompleteness, not absence.
		apply({ kind: "enumeration_error" })
	}

	// ---------------------------------------------------------------------
	// EGRESS — the FINAL DISCLOSURE DECISION (C1-F1/C1-F2). It is subordinate to
	// CURRENT authority and independent of the terminal scan state: authority
	// loss here overrides any otherwise complete/partial/truncated/cancelled
	// candidate and suppresses EVERY retained row, path and preview.
	// ---------------------------------------------------------------------
	if (!disclosurePermitted()) return refusedResult()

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
	if (classification.status === "refused") return refusedResult()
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
	authorityIsCurrent: () => boolean,
	pathUsable: (abs: string) => boolean,
	markAuthorityLoss: () => void,
): Promise<OneFileOutcome> {
	let state = initialState
	const applyTracked = (event: SearchDiscoveryEvent): ReturnType<typeof stepSearchDiscovery> => {
		const result = apply(event)
		state = result.state
		return result
	}
	const stopOutcome = (): OneFileOutcome => ({ state, skippedNonText: false, completed: false, stop: true })
	const loseAuthority = (): OneFileOutcome => {
		state = applyTracked({ kind: "authority_loss" }).state
		markAuthorityLoss()
		return stopOutcome()
	}

	const opened = applyTracked({ kind: "file_opened" })
	if (!opened.admitted) return stopOutcome()

	// C1-F1 — USE boundary: the bound authority is re-consulted immediately
	// BEFORE the awaited native read is dispatched.
	if (!authorityIsCurrent() || !pathUsable(absPath)) return loseAuthority()

	if (isCancelled?.() === true) {
		state = applyTracked({ kind: "cancelled" }).state
		return stopOutcome()
	}
	if (deadlineExceeded()) {
		state = applyTracked({ kind: "time_budget_cut" }).state
		return stopOutcome()
	}

	// C1-F2 — PHYSICAL ADMISSION. The native boundary is never asked for more
	// than min(remaining per-file allowance, remaining aggregate allowance).
	// Both allowances are PRECONDITIONS of the read, not acceptance checks on
	// the data it returns.
	const remainingAggregate = Math.max(0, limits.maxTotalReadBytes - state.readBytes)
	const aggregateBinding = remainingAggregate < limits.maxFileBytes
	const allowance = Math.max(0, Math.min(limits.maxFileBytes, remainingAggregate))
	// Re-consulted by the native reader before starting ANOTHER awaited chunk.
	// C2-FA: an authority loss OBSERVED by the guard is LATCHED through this
	// invocation-local closure so it cannot be downgraded to an ordinary
	// `read_error` by a transient recovery during cleanup. Authority loss keeps
	// its incumbent precedence over cancellation/deadline (refused wins).
	let guardObservedAuthorityLoss = false
	const guard = (): boolean => {
		const authorityOk = authorityIsCurrent() && pathUsable(absPath)
		if (!authorityOk) guardObservedAuthorityLoss = true
		const cancelled = isCancelled?.() === true
		const timedOut = deadlineExceeded()
		return authorityOk && !cancelled && !timedOut
	}

	let read: ExactSearchFileRead
	try {
		read = await runtime.readFileBounded(absPath, allowance, guard)
	} catch {
		state = applyTracked({ kind: "read_error" }).state
		return stopOutcome()
	}

	// C1-F2 — HONEST PHYSICAL ACCOUNTING. Bytes actually transferred by the
	// native boundary are charged on EVERY outcome (ok / too_large / error),
	// before any acceptance, stop observation or exclusion is decided.
	const rawCharge = read.kind === "ok" ? (read.chargedBytes ?? read.bytes.length) : (read.chargedBytes ?? 0)
	let invalidObservation = !Number.isInteger(rawCharge) || rawCharge < 0
	let observedCharge = invalidObservation ? 0 : rawCharge
	if (read.kind === "ok" && read.bytes.length > allowance) invalidObservation = true
	if (observedCharge > allowance) {
		// An over-allowance report cannot be trusted: fail closed on the
		// allowance rather than on the inflated claim.
		invalidObservation = true
		observedCharge = allowance
	}
	if (observedCharge > 0) {
		const charged = applyTracked({ kind: "bytes_charged", cost: observedCharge })
		if (!charged.admitted) return stopOutcome()
	}

	// C1-F1 — AFTER the awaited I/O and BEFORE accepting the value (or treating
	// an EOF as complete): changed/revoked/unknown authority admits no row.
	// C2-FA: a guard-observed authority loss is conserved here even if authority
	// transiently recovered during cleanup, and dominates a simultaneous cancel.
	if (guardObservedAuthorityLoss || !authorityIsCurrent() || !pathUsable(absPath)) return loseAuthority()
	if (isCancelled?.() === true) {
		state = applyTracked({ kind: "cancelled" }).state
		return stopOutcome()
	}
	if (deadlineExceeded()) {
		state = applyTracked({ kind: "time_budget_cut" }).state
		return stopOutcome()
	}
	if (invalidObservation) {
		state = applyTracked({ kind: "read_error" }).state
		return stopOutcome()
	}
	if (read.kind === "too_large") {
		// The BINDING ceiling names the cause. Deterministic tie rule: the
		// per-file ceiling binds when it is <= the remaining aggregate allowance.
		state = applyTracked({ kind: aggregateBinding ? "read_byte_budget_cut" : "file_size_exceeded" }).state
		return stopOutcome()
	}
	if (read.kind === "error") {
		state = applyTracked({ kind: "read_error" }).state
		return stopOutcome()
	}

	const decoded = decodeTextDomain(read.bytes)
	if (decoded.kind === "non_text") {
		applyTracked({ kind: "excluded" })
		return { state, skippedNonText: true, completed: false, stop: false }
	}

	const relPath = path.relative(authorizedRoot, absPath).split(path.sep).join("/")
	for (const row of iterateMatchingLines(decoded.text, literal, limits.maxPreviewChars)) {
		if (!authorityIsCurrent() || !pathUsable(absPath)) return loseAuthority()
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
