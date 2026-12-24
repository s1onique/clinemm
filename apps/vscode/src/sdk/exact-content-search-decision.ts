/**
 * ACT-CLINEMM-SDT-05-DETERMINISTIC-EXACT-CONTENT-SEARCH-01
 *
 * The PURE admission / termination / result-classification relation consumed by
 * the bounded exact-content search (`exact-content-search.ts`, the
 * `search_workspace_text` tool).
 *
 * It is deliberately small and side-effect free so that (a) production uses the
 * SAME predicates/transition function rather than a parallel reference copy and
 * (b) the executable Dafny model
 * (`tools/formal-verification/verification/sdt05.exact-content-search.dfy`)
 * mirrors the exact same events, counters, ceilings and terminal precedence.
 *
 * It composes the proven SDT-01 C1/C2 discovery discipline (monotone counters,
 * host-owned ceilings, terminal absorption INCLUDING successful exhaustion,
 * explicit-exhaustion-only success) and adds the two dimensions an exact content
 * search needs: aggregate charged READ BYTES and matched-line / output
 * admission.
 *
 * Frozen status precedence (highest first):
 *   refused(authority_unavailable) > cancelled >
 *   truncated(with the single first-observed truncatedBy cause) >
 *   no_matches > complete
 *
 * `complete`/`no_matches` therefore require successful exhaustion of the
 * modelled work frontier with NO enumeration failure, NO budget/time cut, NO
 * read/oversize failure, NO lost authority and NO cancellation. Intentional
 * scope exclusions (protected paths, links, binary/undecodable non-text files)
 * are NOT failures and never invalidate completeness.
 */

/** Why a bounded exact-content search result is not exhaustive. `undefined` = exhaustive. */
export type SearchTruncationCause =
	| "limit"
	| "scan_budget"
	| "time_budget"
	| "output_budget"
	| "enumeration_error"
	| "entry_budget"
	| "queue_budget"
	/** Per-file size exceeded the host cap: an eligible file could not be fully searched. */
	| "file_size_budget"
	/** An eligible file could not be read (I/O or read-boundary failure). */
	| "read_error"
	/** Aggregate charged read bytes exceeded the host cap. */
	| "read_byte_budget"
	/** Opened-file count exceeded the host cap. */
	| "file_budget"
	/**
	 * The traversal frontier was NOT observed to be successfully exhausted. An
	 * honest non-success for an unfinished state (matches SDT-01 C2 `incomplete`).
	 */
	| "incomplete"

/** The closed terminal status vocabulary produced by classification. */
export type ExactContentSearchStatus =
	| "complete"
	| "truncated"
	| "no_matches"
	| "not_found"
	| "unsupported_input"
	| "refused"
	| "cancelled"

/** Host-owned frozen ceilings (the caller can only narrow `matchLimit`). */
export interface SearchDecisionCeilings {
	/** Effective returned-row limit (1..maxMatches); never raised by the model. */
	readonly matchLimit: number
	readonly maxVisitedDirectories: number
	readonly maxConsideredEntries: number
	readonly maxPendingDirectories: number
	/** Ceiling on the number of files opened for reading. */
	readonly maxOpenedFiles: number
	/** Ceiling on aggregate charged read bytes across the whole call. */
	readonly maxTotalReadBytes: number
	/** Ceiling on the serialized model-visible response, in UTF-8 bytes. */
	readonly maxOutputChars: number
	/** Reserved terminal-envelope bytes inside `maxOutputChars`. */
	readonly envelopeReserve: number
}

/** Monotone bounded counters plus observed-completion flags. */
export interface SearchDecisionState {
	readonly visitedDirectories: number
	readonly consideredEntries: number
	readonly enqueuedDirectories: number
	readonly openedFiles: number
	/** Aggregate bytes CHARGED to the read budget (independent of a match). */
	readonly readBytes: number
	/** Matching physical lines found (before the returned-row limit). */
	readonly matchedLines: number
	/** Rows admitted into the model-visible result. */
	readonly emittedRows: number
	readonly outputBytes: number
	readonly truncatedBy: SearchTruncationCause | undefined
	readonly authorityLost: boolean
	readonly cancelled: boolean
	readonly exhausted: boolean
}

export const INITIAL_SEARCH_DECISION_STATE: SearchDecisionState = Object.freeze({
	visitedDirectories: 0,
	consideredEntries: 0,
	enqueuedDirectories: 0,
	openedFiles: 0,
	readBytes: 0,
	matchedLines: 0,
	emittedRows: 0,
	outputBytes: 0,
	truncatedBy: undefined,
	authorityLost: false,
	cancelled: false,
	exhausted: false,
})

/**
 * True once a terminal state has been selected (further events are absorbed).
 * SUCCESSFUL EXHAUSTION is a terminal state too (SDT-01 C2): once the frontier
 * was observed exhausted, the outcome is decided and no later event may admit
 * new work, disclose a match or re-classify the outcome.
 */
export function isSearchTerminal(state: SearchDecisionState): boolean {
	return state.authorityLost || state.cancelled || state.truncatedBy !== undefined || state.exhausted
}

/** Abstract search events — observations only, never environment claims. */
export type SearchDiscoveryEvent =
	| { readonly kind: "directory_attempted" }
	| { readonly kind: "entry_attempted" }
	| { readonly kind: "queue_attempted" }
	| { readonly kind: "file_opened" }
	| { readonly kind: "bytes_charged"; readonly cost: number }
	| { readonly kind: "row_found"; readonly cost: number }
	/** A non-text (binary or undecodable) file: an intentional exclusion. */
	| { readonly kind: "excluded" }
	/** An eligible file exceeded the per-file byte cap. */
	| { readonly kind: "file_size_exceeded" }
	/** An eligible file could not be read. */
	| { readonly kind: "read_error" }
	/**
	 * ACT-CLINEMM-SDT-05-C1 (C1-F2): the remaining AGGREGATE read allowance
	 * (rather than the per-file ceiling) was the binding ceiling for this
	 * eligible file — it could not be covered completely inside what remained.
	 * Distinct from `file_size_exceeded` (the per-file ceiling bound).
	 */
	| { readonly kind: "read_byte_budget_cut" }
	| { readonly kind: "enumeration_error" }
	| { readonly kind: "authority_loss" }
	| { readonly kind: "cancelled" }
	| { readonly kind: "time_budget_cut" }
	| { readonly kind: "exhausted" }

export interface SearchStepResult {
	readonly state: SearchDecisionState
	/** Whether the admission succeeded (for the *_attempted / charge / row events). */
	readonly admitted: boolean
	readonly cause?: SearchTruncationCause
}

/**
 * The single pure transition function. It never admits work that would exceed a
 * frozen ceiling (it records the truthfully-corresponding cut cause instead),
 * and it absorbs every event after a terminal state has been selected.
 */
export function stepSearchDiscovery(
	state: SearchDecisionState,
	event: SearchDiscoveryEvent,
	ceilings: SearchDecisionCeilings,
): SearchStepResult {
	if (isSearchTerminal(state)) return { state, admitted: false }
	switch (event.kind) {
		case "directory_attempted": {
			if (state.visitedDirectories >= ceilings.maxVisitedDirectories) {
				return { state: { ...state, truncatedBy: "scan_budget" }, admitted: false, cause: "scan_budget" }
			}
			return { state: { ...state, visitedDirectories: state.visitedDirectories + 1 }, admitted: true }
		}
		case "entry_attempted": {
			if (state.consideredEntries >= ceilings.maxConsideredEntries) {
				return { state: { ...state, truncatedBy: "entry_budget" }, admitted: false, cause: "entry_budget" }
			}
			return { state: { ...state, consideredEntries: state.consideredEntries + 1 }, admitted: true }
		}
		case "queue_attempted": {
			if (state.enqueuedDirectories >= ceilings.maxPendingDirectories) {
				return { state: { ...state, truncatedBy: "queue_budget" }, admitted: false, cause: "queue_budget" }
			}
			return { state: { ...state, enqueuedDirectories: state.enqueuedDirectories + 1 }, admitted: true }
		}
		case "file_opened": {
			if (state.openedFiles >= ceilings.maxOpenedFiles) {
				return { state: { ...state, truncatedBy: "file_budget" }, admitted: false, cause: "file_budget" }
			}
			return { state: { ...state, openedFiles: state.openedFiles + 1 }, admitted: true }
		}
		case "bytes_charged": {
			if (state.readBytes + event.cost > ceilings.maxTotalReadBytes) {
				return { state: { ...state, truncatedBy: "read_byte_budget" }, admitted: false, cause: "read_byte_budget" }
			}
			return { state: { ...state, readBytes: state.readBytes + event.cost }, admitted: true }
		}
		case "row_found": {
			const matchedLines = state.matchedLines + 1
			if (state.emittedRows >= ceilings.matchLimit) {
				return { state: { ...state, matchedLines, truncatedBy: "limit" }, admitted: false, cause: "limit" }
			}
			if (state.outputBytes + event.cost + ceilings.envelopeReserve > ceilings.maxOutputChars) {
				return {
					state: { ...state, matchedLines, truncatedBy: "output_budget" },
					admitted: false,
					cause: "output_budget",
				}
			}
			return {
				state: {
					...state,
					matchedLines,
					emittedRows: state.emittedRows + 1,
					outputBytes: state.outputBytes + event.cost,
				},
				admitted: true,
			}
		}
		case "excluded":
			return { state, admitted: false }
		case "file_size_exceeded":
			return { state: { ...state, truncatedBy: "file_size_budget" }, admitted: false, cause: "file_size_budget" }
		case "read_byte_budget_cut":
			return { state: { ...state, truncatedBy: "read_byte_budget" }, admitted: false, cause: "read_byte_budget" }
		case "read_error":
			return { state: { ...state, truncatedBy: "read_error" }, admitted: false, cause: "read_error" }
		case "enumeration_error":
			return { state: { ...state, truncatedBy: "enumeration_error" }, admitted: false, cause: "enumeration_error" }
		case "authority_loss":
			return { state: { ...state, authorityLost: true }, admitted: false }
		case "cancelled":
			return { state: { ...state, cancelled: true }, admitted: false }
		case "time_budget_cut":
			return { state: { ...state, truncatedBy: "time_budget" }, admitted: false, cause: "time_budget" }
		case "exhausted":
			return { state: { ...state, exhausted: true }, admitted: false }
	}
}

export interface SearchClassification {
	readonly status: ExactContentSearchStatus
	readonly truncatedBy?: SearchTruncationCause
	readonly reason?: "authority_unavailable" | "cancelled"
}

/**
 * The single pure terminal classification.
 *
 * `complete`/`no_matches` require an EXPLICITLY OBSERVED exhaustion
 * (`state.exhausted === true`). A state that was never observed to be exhausted
 * is reported as `truncated` with the dedicated `incomplete` cause — an honest
 * non-success, never a manufactured completeness.
 */
export function classifySearchDiscovery(state: SearchDecisionState): SearchClassification {
	if (state.authorityLost) return { status: "refused", reason: "authority_unavailable" }
	if (state.cancelled) return { status: "cancelled", reason: "cancelled" }
	if (state.truncatedBy !== undefined) return { status: "truncated", truncatedBy: state.truncatedBy }
	if (!state.exhausted) return { status: "truncated", truncatedBy: "incomplete" }
	if (state.emittedRows === 0) return { status: "no_matches" }
	return { status: "complete" }
}
