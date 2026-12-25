/**
 * ACT-CLINEMM-SDT-03-BOUNDED-STRUCTURED-TOOL-COMPOSITION-AND-FORMAL-QUALIFICATION-01
 *
 * ONE bounded, typed, read-only composition of already available structured
 * developer operations:
 *
 *   stage 1  discovery          -> the incumbent `glob_workspace_files` kernel
 *   stage 2  exact text search  -> the incumbent `search_workspace_text` kernel,
 *                                  constrained to the ADMITTED discovery set
 *   stage 3  selected range read-> ONE batched bounded read of the selected
 *                                  admitted matches, through the incumbent
 *                                  bounded receiving read seam
 *
 * Every stage REUSES the incumbent kernel (no forked traversal, no second
 * decision relation, no new runtime, no shell, no writes). The composition owns
 * ONLY what a single logical request needs and no incumbent provides:
 *   - the typed inter-stage dependency (search candidates <- admitted discovery
 *     paths; range reads <- admitted match ordinals),
 *   - ONE operation-owned shared budget charged BEFORE each logical receiving
 *     dispatch and never reset per stage,
 *   - ONE authoritative bounded final publication.
 *
 * It grants NO authority: the ONE host binding resolved at request entry
 * (`RepositoryInspectionAuthority` + the incumbent `revalidateAuthority`
 * closure) governs every stage, and a lost binding is absorbing for the WHOLE
 * operation (a later healthy observation cannot revive it).
 */

import * as fs from "node:fs"
import * as path from "node:path"
import {
	buildExactSearchPreview,
	DEFAULT_EXACT_CONTENT_SEARCH_LIMITS,
	DEFAULT_EXACT_CONTENT_SEARCH_RUNTIME,
	decodeTextDomain,
	type ExactContentSearchAuthority,
	type ExactContentSearchMatch,
	type ExactContentSearchRuntime,
	isValidExactSearchLiteral,
	runExactContentSearch,
} from "./exact-content-search"
import {
	DEFAULT_GLOB_WORKSPACE_FILES_LIMITS,
	type GlobWorkspaceFilesRuntime,
	resolveContainedDirectory,
	runGlobWorkspaceFiles,
} from "./repository-inspection"
import {
	type CompositionCeilings,
	type CompositionEvent,
	type CompositionState,
	type CompositionStatus,
	type CompositionStepResult,
	type CompositionTruncationCause,
	classifyComposition,
	INITIAL_COMPOSITION_STATE,
	stepComposition,
} from "./workspace-read-composition-decision"

export type { CompositionStatus, CompositionTruncationCause } from "./workspace-read-composition-decision"

/**
 * Host-owned frozen bounds for the bounded composition. CONCRETE, FINITE and
 * NONZERO. The model may only NARROW `candidateLimit`, `matchLimit`, the
 * per-range span and the selection count; it can never enlarge a host ceiling.
 */
export const DEFAULT_WORKSPACE_READ_COMPOSITION_LIMITS = Object.freeze({
	/** Exactly three ordered stage kinds are admitted (never more). */
	maxStages: 3,
	/** Maximum admitted discovery candidate paths fed to the search stage. */
	maxCandidates: 50,
	/** Maximum admitted exact-search match rows. */
	maxMatches: 20,
	/** Maximum admitted range selections in one logical request. */
	maxSelections: 8,
	/** Maximum inclusive line span of ONE requested range. */
	maxSpanLinesPerRange: 12,
	/** Maximum aggregate admitted inclusive span lines. */
	maxTotalSpanLines: 48,
	/**
	 * Maximum LOGICAL receiving dispatch attempts for the whole operation:
	 * 1 discovery dispatch + 1 search dispatch + up to 8 range-read dispatches.
	 * This is a LOGICAL count (not an OS I/O count); the incumbent per-operation
	 * traversal/read caps remain enforced inside each stage and are NOT
	 * multiplied into an unmarked aggregate.
	 */
	maxDispatches: 10,
	/** Monotonic wall-clock budget for the whole operation, in milliseconds. */
	maxElapsedMs: 4000,
	/** Per-range physical read allowance passed to the receiving seam. */
	maxRangeReadBytes: 64 * 1024,
	/** Maximum characters kept per returned line (defangs minified files). */
	maxLineChars: 400,
	/** Maximum length of the echoed caller operationId (never authority). */
	maxOperationIdChars: 200,
	/** Ceiling on the serialized model-visible response, in UTF-8 bytes. */
	maxOutputChars: 32768,
})

export interface WorkspaceReadCompositionLimits {
	readonly maxStages: number
	readonly maxCandidates: number
	readonly maxMatches: number
	readonly maxSelections: number
	readonly maxSpanLinesPerRange: number
	readonly maxTotalSpanLines: number
	readonly maxDispatches: number
	readonly maxElapsedMs: number
	readonly maxRangeReadBytes: number
	readonly maxLineChars: number
	readonly maxOperationIdChars: number
	readonly maxOutputChars: number
}

/**
 * One typed range selection. `matchOrdinal` indexes the ADMITTED match rows
 * (0-based, in the deterministic order the search stage produced them): it is a
 * TYPED DEPENDENCY VALUE from this operation's own prior admissible result, not
 * a model-supplied path substitution. `spanBefore`/`spanAfter` widen the range
 * around the matched line inside the host per-range span ceiling.
 */
export interface WorkspaceReadSelection {
	readonly matchOrdinal: number
	readonly spanBefore?: number
	readonly spanAfter?: number
}

export interface WorkspaceReadCompositionRequest {
	readonly operationId: string
	/** Stage-1 discovery pattern (incumbent SDT-01 workspace-relative glob). */
	readonly glob: string
	/** Stage-2 exact literal (incumbent SDT-05 single-line literal). */
	readonly literal: string
	/** Optional relative subtree restricting discovery AND search. */
	readonly directory?: string
	/** Optional narrowing of the admitted discovery candidate cap. */
	readonly candidateLimit?: number
	/** Optional narrowing of the admitted match-row cap. */
	readonly matchLimit?: number
	/** Stage-3 selected ranges (bounded, strictly ascending by matchOrdinal). */
	readonly selections: readonly WorkspaceReadSelection[]
}

/** One returned bounded range row: text only, never an absolute machine path. */
export interface WorkspaceReadRangeRow {
	/** Root-relative POSIX path of the ADMITTED match this range belongs to. */
	readonly path: string
	/** The 0-based ordinal into the admitted match rows. */
	readonly matchOrdinal: number
	/** One-based inclusive first line of the returned range. */
	readonly startLine: number
	/** One-based inclusive last line of the returned range. */
	readonly endLine: number
	/** The returned text, one entry per line, each bounded by maxLineChars. */
	readonly lines: readonly string[]
	/** True when the returned range or a line was clipped by a host cap. */
	readonly clipped: boolean
}

export interface WorkspaceReadCompositionResult {
	readonly operationId: string
	readonly status: CompositionStatus
	readonly reason?: "authority_unavailable" | "authority_unbound" | "cancelled" | "request_invalid"
	readonly glob: string
	readonly literal: string
	readonly directory: string
	/** Admitted discovery candidate paths, in deterministic order. */
	readonly candidates: readonly string[]
	readonly candidateCount: number
	/** Admitted match rows (path + 1-based line + bounded preview). */
	readonly matches: readonly ExactContentSearchMatch[]
	readonly matchCount: number
	/** Ordered admitted range rows. */
	readonly ranges: readonly WorkspaceReadRangeRow[]
	readonly rangeCount: number
	readonly spanLineCount: number
	/** LOGICAL receiving dispatch attempts charged (public reported counter). */
	readonly dispatches: number
	readonly truncated: boolean
	readonly truncatedBy?: CompositionTruncationCause
	/** Per-stage reasons, in stage order, for any stage that stopped early. */
	readonly stageNotes: readonly string[]
	readonly authorityApplied: boolean
	readonly note?: string
}

/** Optional transport/clock injection seam (never authority). */
export interface WorkspaceReadCompositionRuntime {
	now?: () => number
	search?: ExactContentSearchRuntime
	glob?: GlobWorkspaceFilesRuntime
}

const DEFAULT_COMPOSITION_NOW = (): number => (typeof performance !== "undefined" ? performance.now() : Date.now())

/** The absolute minimal legal model-visible envelope (typed refusal). */
const MINIMAL_COMPOSITION_ENVELOPE = {
	operationId: "",
	status: "refused" as const,
	reason: "request_invalid" as const,
	glob: "",
	literal: "",
	directory: ".",
	candidates: [] as string[],
	candidateCount: 0,
	matches: [] as ExactContentSearchMatch[],
	matchCount: 0,
	ranges: [] as WorkspaceReadRangeRow[],
	rangeCount: 0,
	spanLineCount: 0,
	dispatches: 0,
	truncated: false,
	stageNotes: [] as string[],
	authorityApplied: false,
}

/** Minimum ADMISSIBLE output cap, in UTF-8 bytes of the serialized result. */
export const WORKSPACE_READ_COMPOSITION_MIN_MODEL_OUTPUT_BYTES = Buffer.byteLength(
	JSON.stringify(MINIMAL_COMPOSITION_ENVELOPE),
	"utf8",
)

const compositionBytes = (result: WorkspaceReadCompositionResult): number => Buffer.byteLength(JSON.stringify(result), "utf8")

function minimalCompositionRefusal(): WorkspaceReadCompositionResult {
	return { ...MINIMAL_COMPOSITION_ENVELOPE, candidates: [], matches: [], ranges: [], stageNotes: [] }
}

/**
 * THE SINGLE AUTHORITATIVE FINAL PUBLICATION BOUNDARY (total output envelope).
 *
 * Every model-visible outcome — schema refusal, pre-abort cancellation,
 * authority refusal, kernel refusal, partial and complete — passes through this
 * ONE finalizer, so the host-owned output cap bounds the ACTUAL serialized
 * UTF-8 bytes for ALL outcomes. Truncation is always MARKED: the outcome is
 * reported as `partial` with the `output_budget` cause, never as a silent
 * shortening of a `complete` result.
 */
export function finalizeWorkspaceReadCompositionResult(
	result: WorkspaceReadCompositionResult,
	maxOutputChars: number,
): WorkspaceReadCompositionResult {
	const cap = Number.isFinite(maxOutputChars) ? Math.floor(maxOutputChars) : 0
	if (cap < WORKSPACE_READ_COMPOSITION_MIN_MODEL_OUTPUT_BYTES) return minimalCompositionRefusal()
	if (compositionBytes(result) <= cap) return result

	const cut = (candidate: WorkspaceReadCompositionResult): WorkspaceReadCompositionResult => ({
		...candidate,
		status:
			candidate.status === "refused" || candidate.status === "cancelled" || candidate.status === "unsupported_input"
				? candidate.status
				: "partial",
		truncated: true,
		truncatedBy: candidate.truncatedBy ?? "output_budget",
	})
	const dropReason = <T extends { reason?: unknown }>(value: T): Omit<T, "reason"> => {
		const { reason: _omitted, ...rest } = value
		return rest
	}

	// 1) Drop trailing range rows first (the payload), then match rows, then
	//    candidate paths — each step reducing only the PAYLOAD, never the
	//    truthful status, counters or the truncation marker.
	let ranges = result.ranges
	while (ranges.length > 0) {
		const shortened = cut({ ...result, ranges: ranges.slice(0, ranges.length - 1), rangeCount: ranges.length - 1 })
		if (compositionBytes(shortened) <= cap) return shortened
		ranges = ranges.slice(0, ranges.length - 1)
	}
	let matches = result.matches
	while (matches.length > 0) {
		const shortened = cut({
			...result,
			ranges: [],
			rangeCount: 0,
			matches: matches.slice(0, matches.length - 1),
			matchCount: matches.length - 1,
		})
		if (compositionBytes(shortened) <= cap) return shortened
		matches = matches.slice(0, matches.length - 1)
	}
	let candidates = result.candidates
	while (candidates.length > 0) {
		const shortened = cut({
			...result,
			ranges: [],
			rangeCount: 0,
			matches: [],
			matchCount: 0,
			candidates: candidates.slice(0, candidates.length - 1),
			candidateCount: candidates.length - 1,
		})
		if (compositionBytes(shortened) <= cap) return shortened
		candidates = candidates.slice(0, candidates.length - 1)
	}

	// 2) Then the diagnostic note and the per-stage notes.
	const withEmptyPayload = cut({
		...result,
		ranges: [],
		rangeCount: 0,
		matches: [],
		matchCount: 0,
		candidates: [],
		candidateCount: 0,
		stageNotes: [],
	})
	const withoutNote = dropReason(withEmptyPayload)
	const noNoteResult = withoutNote as WorkspaceReadCompositionResult
	if (compositionBytes(noNoteResult) <= cap) return noNoteResult
	return minimalCompositionRefusal()
}

// ---------------------------------------------------------------------------
// Line-range slicing — the incumbent inclusive one-based convention.
//
// LF / CRLF are physical line terminators; a lone CR is ordinary text retained
// verbatim (the SDT-05-C1 C1-F5 convention, mirrored, never re-invented).
// ---------------------------------------------------------------------------
function sliceInclusiveLineRange(
	text: string,
	startLine: number,
	endLine: number,
	maxLineChars: number,
): { readonly lines: string[]; readonly clipped: boolean } {
	const lines: string[] = []
	let clipped = false
	let lineNo = 0
	let start = 0
	const length = text.length
	while (start < length && lineNo < endLine) {
		const nl = text.indexOf("\n", start)
		const rawEnd = nl === -1 ? length : nl
		let contentEnd = rawEnd
		if (nl !== -1 && contentEnd > start && text.charCodeAt(contentEnd - 1) === 0x0d) contentEnd -= 1
		const line = text.slice(start, contentEnd)
		lineNo += 1
		if (lineNo >= startLine) {
			if (line.length > maxLineChars) {
				lines.push(line.slice(0, maxLineChars))
				clipped = true
			} else {
				lines.push(line)
			}
		}
		start = nl === -1 ? length : nl + 1
	}
	return { lines, clipped }
}

/**
 * ACT-CLINEMM-SDT-03-C1 (B): the ONE-based physical line `lineNo` of the SAME
 * decoded byte extent the receiving read returned, under the incumbent
 * LF / CRLF physical-line convention (a lone CR is ordinary text). `undefined`
 * when that physical line does not exist in the returned bytes.
 */
function physicalLineAt(text: string, lineNo: number): string | undefined {
	if (!Number.isInteger(lineNo) || lineNo < 1) return undefined
	let current = 0
	let start = 0
	const length = text.length
	while (start < length) {
		const nl = text.indexOf("\n", start)
		const rawEnd = nl === -1 ? length : nl
		let contentEnd = rawEnd
		if (nl !== -1 && contentEnd > start && text.charCodeAt(contentEnd - 1) === 0x0d) contentEnd -= 1
		current += 1
		if (current === lineNo) return text.slice(start, contentEnd)
		start = nl === -1 ? length : nl + 1
	}
	return undefined
}

/**
 * ACT-CLINEMM-SDT-03-C1 (C): OBSERVABLE MATCH DEPENDENCY CONTINUITY, established
 * from the SAME bounded receiving bytes (before output clipping) that the range
 * is sliced from.
 *
 * It re-consumes the INCUMBENT exact-search semantics — the same physical-line
 * convention, the same case-sensitive literal occurrence rule, the same
 * `buildExactSearchPreview` window — and requires the admitted match to still
 * be observed at its admitted physical line with the same admitted column and
 * the same comparable preview fields. A throw is fail-closed.
 *
 * This is evidence of observable continuity at THAT receiving boundary, NOT a
 * proof of the same file revision, whole-file equality, an atomic multi-stage
 * read or the absence of intervening change elsewhere.
 */
function observableMatchHeld(text: string, match: ExactContentSearchMatch, literal: string, maxPreviewChars: number): boolean {
	try {
		const line = physicalLineAt(text, match.line)
		if (line === undefined) return false
		const idx = line.indexOf(literal)
		if (idx === -1) return false
		if (idx + 1 !== match.column) return false
		const { preview, previewClipped } = buildExactSearchPreview(line, idx, literal, maxPreviewChars)
		return preview === match.preview && previewClipped === match.previewClipped
	} catch {
		return false
	}
}

/** Build one typed refusal/unsupported result with NO disclosed payload. */
function emptyCompositionResult(
	operationId: string,
	status: CompositionStatus,
	reason: "authority_unavailable" | "authority_unbound" | "cancelled" | "request_invalid",
	glob: string,
	literal: string,
	directory: string,
	stageNotes: readonly string[] = [],
	authorityApplied = false,
): WorkspaceReadCompositionResult {
	return {
		operationId,
		status,
		reason,
		glob,
		literal,
		directory,
		candidates: [],
		candidateCount: 0,
		matches: [],
		matchCount: 0,
		ranges: [],
		rangeCount: 0,
		spanLineCount: 0,
		dispatches: 0,
		truncated: false,
		stageNotes,
		authorityApplied,
	}
}

/** Frozen per-range span helper: inclusive lines of one selection. */
function selectionSpan(selection: WorkspaceReadSelection): number {
	const before = selection.spanBefore ?? 0
	const after = selection.spanAfter ?? 0
	return before + 1 + after
}

/**
 * The bounded, read-only composition kernel.
 *
 * ONE host binding (`authority`, carrying the incumbent `revalidateAuthority`
 * closure) governs ALL three stages. ONE operation-owned budget is charged at
 * the receiving/admission boundary BEFORE each logical dispatch and is never
 * reset per stage. An observed authority loss is ABSORBING for the whole
 * outstanding operation and suppresses every protected byte.
 */
export async function runWorkspaceReadComposition(
	request: WorkspaceReadCompositionRequest,
	authority: ExactContentSearchAuthority,
	limitsInput: WorkspaceReadCompositionLimits = DEFAULT_WORKSPACE_READ_COMPOSITION_LIMITS,
	isCancelled?: () => boolean,
	runtime: WorkspaceReadCompositionRuntime = {},
): Promise<WorkspaceReadCompositionResult> {
	const limits = limitsInput
	const globLabel = typeof request.glob === "string" ? request.glob : ""
	const literalLabel = typeof request.literal === "string" ? request.literal : ""
	const dirLabel = request.directory?.trim() || "."
	const selections = Array.isArray(request.selections) ? request.selections : []
	const now = runtime.now ?? DEFAULT_COMPOSITION_NOW
	const startedAt = now()
	const deadlineExceeded = (): boolean => now() - startedAt > limits.maxElapsedMs
	const cancelled = (): boolean => isCancelled?.() === true

	const ceilings: CompositionCeilings = {
		maxCandidates: limits.maxCandidates,
		maxMatches: limits.maxMatches,
		maxSelections: limits.maxSelections,
		maxSpanLinesPerRange: limits.maxSpanLinesPerRange,
		maxTotalSpanLines: limits.maxTotalSpanLines,
		maxDispatches: limits.maxDispatches,
		maxOutputChars: limits.maxOutputChars,
		envelopeReserve: WORKSPACE_READ_COMPOSITION_MIN_MODEL_OUTPUT_BYTES,
	}
	let state: CompositionState = { ...INITIAL_COMPOSITION_STATE, selectRequested: selections.length }
	const apply = (event: CompositionEvent): CompositionStepResult => {
		const step = stepComposition(state, event, ceilings)
		state = step.state
		return step
	}

	// -------------------------------------------------------------------------
	// ENTIRE-INPUT VALIDATION BEFORE ANY EFFECT (C1).
	// -------------------------------------------------------------------------
	if (cancelled()) return applyCancelled()
	if (!isValidExactSearchLiteral(literalLabel, DEFAULT_EXACT_CONTENT_SEARCH_LIMITS.maxLiteralChars)) {
		return finalizeWorkspaceReadCompositionResult(
			emptyCompositionResult(
				request.operationId ?? "",
				"unsupported_input",
				"request_invalid",
				globLabel,
				literalLabel,
				dirLabel,
			),
			limits.maxOutputChars,
		)
	}
	if (globLabel.length === 0 || globLabel.length > DEFAULT_GLOB_WORKSPACE_FILES_LIMITS.maxGlobChars) {
		return finalizeWorkspaceReadCompositionResult(
			emptyCompositionResult(
				request.operationId ?? "",
				"unsupported_input",
				"request_invalid",
				globLabel,
				literalLabel,
				dirLabel,
			),
			limits.maxOutputChars,
		)
	}
	if (selections.length > limits.maxSelections) {
		return finalizeWorkspaceReadCompositionResult(
			emptyCompositionResult(
				request.operationId ?? "",
				"unsupported_input",
				"request_invalid",
				globLabel,
				literalLabel,
				dirLabel,
				["selection_limit"],
			),
			limits.maxOutputChars,
		)
	}
	let previousStaticOrdinal = -1
	let staticSpanTotal = 0
	for (const selection of selections) {
		const span = selectionSpan(selection)
		if (!Number.isInteger(selection.matchOrdinal) || selection.matchOrdinal < 0) {
			return finalizeWorkspaceReadCompositionResult(
				emptyCompositionResult(
					request.operationId ?? "",
					"unsupported_input",
					"request_invalid",
					globLabel,
					literalLabel,
					dirLabel,
					["selection_invalid"],
				),
				limits.maxOutputChars,
			)
		}
		// STRICTLY ASCENDING, UNIQUE ordinals are a STATIC input property, so a
		// descending or duplicated selection is refused BEFORE any effect.
		if (selection.matchOrdinal <= previousStaticOrdinal) {
			return finalizeWorkspaceReadCompositionResult(
				emptyCompositionResult(
					request.operationId ?? "",
					"unsupported_input",
					"request_invalid",
					globLabel,
					literalLabel,
					dirLabel,
					["selection_invalid"],
				),
				limits.maxOutputChars,
			)
		}
		previousStaticOrdinal = selection.matchOrdinal
		if (!Number.isInteger(span) || span < 1 || span > limits.maxSpanLinesPerRange) {
			return finalizeWorkspaceReadCompositionResult(
				emptyCompositionResult(
					request.operationId ?? "",
					"unsupported_input",
					"request_invalid",
					globLabel,
					literalLabel,
					dirLabel,
					["span_limit"],
				),
				limits.maxOutputChars,
			)
		}
		staticSpanTotal += span
	}
	// The requested total span is also statically known: refuse an overspend
	// before any effect rather than discovering it at the last range.
	if (staticSpanTotal > limits.maxTotalSpanLines) {
		return finalizeWorkspaceReadCompositionResult(
			emptyCompositionResult(
				request.operationId ?? "",
				"unsupported_input",
				"request_invalid",
				globLabel,
				literalLabel,
				dirLabel,
				["span_budget"],
			),
			limits.maxOutputChars,
		)
	}
	return runStages()

	function applyCancelled(): WorkspaceReadCompositionResult {
		apply({ kind: "cancelled" })
		return finalizeWorkspaceReadCompositionResult(
			emptyCompositionResult(request.operationId ?? "", "cancelled", "cancelled", globLabel, literalLabel, dirLabel),
			limits.maxOutputChars,
		)
	}

	// -------------------------------------------------------------------------
	// The three ordered stages. Whole-input validation above already ran, so no
	// protected effect precedes this point.
	// -------------------------------------------------------------------------
	async function runStages(): Promise<WorkspaceReadCompositionResult> {
		const stageNotes: string[] = []
		// Shared accumulators (declared BEFORE any stage runs, never reset per stage)
		const admittedMatches: ExactContentSearchMatch[] = []
		const rangeRows: WorkspaceReadRangeRow[] = []
		const authorityLostInFlight = false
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

		let authorizedRoot: string
		try {
			authorizedRoot = fs.realpathSync(authority.authorizedRoot)
		} catch {
			apply({ kind: "authority_loss" })
			return finalizeWorkspaceReadCompositionResult(
				emptyCompositionResult(
					request.operationId,
					"refused",
					"authority_unavailable",
					globLabel,
					literalLabel,
					dirLabel,
				),
				limits.maxOutputChars,
			)
		}
		const normalized = resolveContainedDirectory(authorizedRoot, request.directory)
		if (normalized === undefined) {
			return finalizeWorkspaceReadCompositionResult(
				emptyCompositionResult(request.operationId, "refused", "request_invalid", globLabel, literalLabel, dirLabel, [
					"out_of_scope",
				]),
				limits.maxOutputChars,
			)
		}
		const normalizedAbs = normalized.abs
		const rootDirLabel = path.relative(authorizedRoot, normalizedAbs).split(path.sep).join("/") || "."

		/** Suppress EVERY protected byte and publish a truthful refusal. */
		const refuse = (): WorkspaceReadCompositionResult => {
			apply({ kind: "authority_loss" })
			return finalizeWorkspaceReadCompositionResult(
				emptyCompositionResult(
					operationId,
					"refused",
					"authority_unavailable",
					globLabel,
					literalLabel,
					rootDirLabel,
					stageNotes,
					true,
				),
				limits.maxOutputChars,
			)
		}
		const operationId = request.operationId

		// ---------------- STAGE 1 — bounded discovery (incumbent kernel) ------
		const candidateLimit = Math.min(limits.maxCandidates, request.candidateLimit ?? limits.maxCandidates)
		const discoveryDispatch = apply({ kind: "dispatch_attempted" })
		if (!discoveryDispatch.admitted) {
			return finalizeCurrent()
		}
		if (!authorityIsCurrent() || !pathUsable(normalizedAbs)) return refuse()

		const globResult = await runGlobWorkspaceFiles(
			{
				operationId,
				glob: globLabel,
				...(request.directory === undefined ? {} : { directory: request.directory }),
				limit: candidateLimit,
			},
			authority,
			{ ...DEFAULT_GLOB_WORKSPACE_FILES_LIMITS, maxEntries: candidateLimit },
			cancelled,
			runtime.glob,
		)
		if (globResult.status === "refused") return refuse()
		if (globResult.status === "cancelled") return publishCancelled()
		if (globResult.status === "unsupported_input") {
			return finalizeWorkspaceReadCompositionResult(
				emptyCompositionResult(
					operationId,
					"unsupported_input",
					"request_invalid",
					globLabel,
					literalLabel,
					rootDirLabel,
					["discovery"],
				),
				limits.maxOutputChars,
			)
		}
		if (globResult.status === "not_found") stageNotes.push("discovery:not_found")
		if (globResult.truncated) {
			apply({ kind: "prerequisite_partial" })
			stageNotes.push(`discovery:truncated:${globResult.truncatedBy ?? "limit"}`)
		}
		const candidates: string[] = []
		for (const entry of globResult.entries) {
			if (entry.type !== "file") continue
			const admission = apply({
				kind: "candidate_admitted",
				cost: Buffer.byteLength(JSON.stringify(entry.path), "utf8"),
			})
			if (!admission.admitted) {
				stageNotes.push(`candidate_cap:${admission.cause ?? "candidate_limit"}`)
				break
			}
			candidates.push(entry.path)
		}
		if (cancelled()) return publishCancelled()
		if (deadlineExceeded()) {
			apply({ kind: "time_budget_cut" })
			return finalizeCurrent()
		}
		if (!authorityIsCurrent() || !pathUsable(normalizedAbs)) return refuse()
		if (candidates.length === 0) {
			// EMPTY discovery candidate set: stop safely, no dependent dispatch.
			stageNotes.push("search:skipped_empty_candidates")
			return finalizeCurrent()
		}
		return await stageTwo()

		// -------------------- publication helpers ------------------------------

		/** ONE authoritative bounded final publication (never a second one). */
		function finalizeCurrent(): WorkspaceReadCompositionResult {
			apply({ kind: "published" })
			return publishCurrent()
		}
		function publishCancelled(): WorkspaceReadCompositionResult {
			apply({ kind: "cancelled" })
			return finalizeWorkspaceReadCompositionResult(
				emptyCompositionResult(
					request.operationId,
					"cancelled",
					"cancelled",
					globLabel,
					literalLabel,
					rootDirLabel,
					stageNotes,
					true,
				),
				limits.maxOutputChars,
			)
		}
		function publishCurrent(): WorkspaceReadCompositionResult {
			const classification = classifyComposition(state)
			// A refused/cancelled terminal state suppresses EVERY protected byte.
			if (classification.status === "refused" || classification.status === "cancelled") {
				return finalizeWorkspaceReadCompositionResult(
					emptyCompositionResult(
						request.operationId,
						classification.status,
						classification.reason ?? "authority_unavailable",
						globLabel,
						literalLabel,
						rootDirLabel,
						stageNotes,
						true,
					),
					limits.maxOutputChars,
				)
			}
			const truncated = classification.truncatedBy !== undefined
			return finalizeWorkspaceReadCompositionResult(
				{
					operationId: request.operationId,
					status: classification.status,
					glob: globLabel,
					literal: literalLabel,
					directory: rootDirLabel,
					candidates,
					candidateCount: candidates.length,
					matches: admittedMatches,
					matchCount: admittedMatches.length,
					ranges: rangeRows,
					rangeCount: rangeRows.length,
					spanLineCount: state.spanLines,
					dispatches: state.dispatches,
					truncated,
					...(truncated ? { truncatedBy: classification.truncatedBy } : {}),
					stageNotes,
					authorityApplied: true,
					...(truncated ? { note: compositionTruncationNote(classification.truncatedBy) } : {}),
				},
				limits.maxOutputChars,
			)
		}

		// ------------- STAGE 2 — exact search over ADMITTED candidates ----------
		async function stageTwo(): Promise<WorkspaceReadCompositionResult> {
			const matchLimit = Math.min(limits.maxMatches, request.matchLimit ?? limits.maxMatches)
			const searchDispatch = apply({ kind: "dispatch_attempted" })
			if (!searchDispatch.admitted) return finalizeCurrent()
			if (!authorityIsCurrent() || !pathUsable(normalizedAbs)) return refuse()

			const searchResult = await runExactContentSearch(
				{
					operationId,
					literal: literalLabel,
					...(request.directory === undefined ? {} : { directory: request.directory }),
					limit: matchLimit,
					candidatePaths: candidates,
				},
				authority,
				{ ...DEFAULT_EXACT_CONTENT_SEARCH_LIMITS, maxMatches: matchLimit },
				cancelled,
				runtime.search,
			)
			if (searchResult.status === "refused") return refuse()
			if (searchResult.status === "cancelled") return publishCancelled()
			if (searchResult.status === "unsupported_input") {
				return finalizeWorkspaceReadCompositionResult(
					emptyCompositionResult(
						operationId,
						"unsupported_input",
						"request_invalid",
						globLabel,
						literalLabel,
						rootDirLabel,
						["search"],
					),
					limits.maxOutputChars,
				)
			}
			if (searchResult.truncated) {
				apply({ kind: "prerequisite_partial" })
				stageNotes.push(`search:truncated:${searchResult.truncatedBy ?? "limit"}`)
			}
			for (const row of searchResult.matches) {
				const admission = apply({ kind: "match_admitted", cost: Buffer.byteLength(JSON.stringify(row), "utf8") })
				if (!admission.admitted) {
					stageNotes.push(`match_cap:${admission.cause ?? "match_limit"}`)
					break
				}
				admittedMatches.push(row)
			}
			if (cancelled()) return publishCancelled()
			if (deadlineExceeded()) {
				apply({ kind: "time_budget_cut" })
				return finalizeCurrent()
			}
			if (!authorityIsCurrent() || !pathUsable(normalizedAbs)) return refuse()
			if (admittedMatches.length === 0 || selections.length === 0) {
				stageNotes.push(admittedMatches.length === 0 ? "ranges:skipped_empty_matches" : "ranges:not_requested")
				return finalizeCurrent()
			}
			return await stageThree()
		}

		// ---------- STAGE 3 — ONE batched bounded read of admitted matches ----
		async function stageThree(): Promise<WorkspaceReadCompositionResult> {
			const searchRuntime = runtime.search ?? DEFAULT_EXACT_CONTENT_SEARCH_RUNTIME
			let previousOrdinal = -1
			for (const selection of selections) {
				if (selection.matchOrdinal <= previousOrdinal) {
					// Frozen deterministic order: strictly ascending matchOrdinal.
					apply({ kind: "selection_order_invalid" })
					stageNotes.push("selection:order_invalid")
					return finalizeCurrent()
				}
				previousOrdinal = selection.matchOrdinal
				if (selection.matchOrdinal >= admittedMatches.length) {
					// FOREIGN / UNAVAILABLE dependency value: NO dependent effect.
					apply({ kind: "dependency_invalid" })
					stageNotes.push("selection:dependency_invalid")
					return finalizeCurrent()
				}
				if (cancelled()) return publishCancelled()
				if (deadlineExceeded()) {
					apply({ kind: "time_budget_cut" })
					return finalizeCurrent()
				}
				if (!authorityIsCurrent() || !pathUsable(normalizedAbs)) return refuse()

				const match = admittedMatches[selection.matchOrdinal]
				const span = selectionSpan(selection)
				const fileAbs = path.join(authorizedRoot, ...match.path.split("/"))
				if (!pathUsable(fileAbs)) return refuse()

				const dispatch = apply({ kind: "dispatch_attempted" })
				if (!dispatch.admitted) return finalizeCurrent()
				if (!authorityIsCurrent() || !pathUsable(fileAbs)) return refuse()

				let guardObservedLoss = false
				const guard = (): boolean => {
					const authorityOk = authorityIsCurrent() && pathUsable(fileAbs)
					if (!authorityOk) guardObservedLoss = true
					return authorityOk && !cancelled() && !deadlineExceeded()
				}
				const read = await searchRuntime.readFileBounded(fileAbs, limits.maxRangeReadBytes, guard)
				if (guardObservedLoss || !authorityIsCurrent() || !pathUsable(fileAbs)) return refuse()
				if (cancelled()) return publishCancelled()
				if (deadlineExceeded()) {
					apply({ kind: "time_budget_cut" })
					return finalizeCurrent()
				}
				if (read.kind !== "ok") {
					apply({ kind: "range_read_error" })
					stageNotes.push(`range:read_error:${read.kind}`)
					return finalizeCurrent()
				}
				const decoded = decodeTextDomain(read.bytes)
				if (decoded.kind !== "text") {
					apply({ kind: "range_read_error" })
					stageNotes.push("range:read_error:non_text")
					return finalizeCurrent()
				}
				// ---------------------------------------------------------------
				// ACT-CLINEMM-SDT-03-C1 (C): OBSERVABLE MATCH DEPENDENCY CONTINUITY.
				// Before ANY dependent range is admitted, re-establish from the SAME
				// bounded receiving bytes (before output clipping) that the admitted
				// match is still observed at the admitted physical line with the
				// incumbent exact literal semantics and comparable match fields.
				// ---------------------------------------------------------------
				if (
					!observableMatchHeld(decoded.text, match, literalLabel, DEFAULT_EXACT_CONTENT_SEARCH_LIMITS.maxPreviewChars)
				) {
					// A contradicted dependency is NOT a successful dependent range and
					// is never reported complete. No silent substitution, no re-search.
					apply({ kind: "dependency_invalid" })
					stageNotes.push("range:match_dependency_mismatch")
					return finalizeCurrent()
				}
				// ---------------------------------------------------------------
				// ACT-CLINEMM-SDT-03-C1 (B): EXACT INCLUSIVE RANGE.
				// `spanBefore`/`spanAfter` are anchored on the admitted ONE-based match
				// line. The lower bound clamps at BOF and the upper bound is computed
				// INDEPENDENTLY (a BOF clamp never compensates on the after side).
				// The REPORTED extent is the ACTUAL returned extent, never the request.
				// ---------------------------------------------------------------
				const startLine = Math.max(1, match.line - (selection.spanBefore ?? 0))
				const requestedEndLine = match.line + (selection.spanAfter ?? 0)
				const requestedWindowLines = requestedEndLine - startLine + 1
				const sliced = sliceInclusiveLineRange(decoded.text, startLine, requestedEndLine, limits.maxLineChars)
				if (sliced.lines.length === 0) {
					// No valid actual selected range exists in the bounded bytes: return
					// the truthful typed partial path, NEVER an empty row claiming a
					// nonempty interval.
					apply({ kind: "range_clipped" })
					stageNotes.push("range:empty_window")
					return finalizeCurrent()
				}
				const actualEndLine = startLine + sliced.lines.length - 1
				// A character-clipped line OR a returned extent shorter than the
				// requested window is an EXPLICIT omission; the aggregate outcome can
				// then never be reported `complete`.
				const extentClipped = sliced.lines.length < requestedWindowLines
				const row: WorkspaceReadRangeRow = {
					path: match.path,
					matchOrdinal: selection.matchOrdinal,
					startLine,
					endLine: actualEndLine,
					lines: sliced.lines,
					clipped: sliced.clipped || extentClipped,
				}
				const admission = apply({
					kind: "range_admitted",
					span,
					cost: Buffer.byteLength(JSON.stringify(row), "utf8"),
				})
				if (!admission.admitted) {
					stageNotes.push(`range_cap:${admission.cause ?? "selection_limit"}`)
					return finalizeCurrent()
				}
				rangeRows.push(row)
				if (sliced.clipped) stageNotes.push("range:line_clipped")
				if (extentClipped) stageNotes.push("range:extent_short_of_request")
				if (sliced.clipped || extentClipped) apply({ kind: "range_clipped" })
			}
			if (!authorityIsCurrent() || !pathUsable(normalizedAbs)) return refuse()
			if (cancelled()) return publishCancelled()
			if (deadlineExceeded()) {
				apply({ kind: "time_budget_cut" })
				return finalizeCurrent()
			}
			return finalizeCurrent()
		}
	}
}

/** The bound-specific truthful note for a truncation cause. */
function compositionTruncationNote(cause: CompositionTruncationCause | undefined): string {
	if (cause === "output_budget") {
		return "The result is a BOUNDED PARTIAL view: the host output ceiling was reached. Narrow the request to see more."
	}
	if (cause === "incomplete") {
		return "The result is a BOUNDED PARTIAL view: the requested bounded workflow was not observed to complete. This is not a proof of absence."
	}
	return "The result is a BOUNDED PARTIAL view: a host-owned ceiling bounded the response. Narrow the request to see more."
}
