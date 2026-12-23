/**
 * ACT-CLINEMM-SDT-01-C1-BOUNDED-DISCOVERY-AND-RESULT-INTEGRITY-CLOSURE-01
 *
 * The PURE admission / termination / result-classification relation consumed by
 * the bounded `glob_workspace_files` traversal (`repository-inspection.ts`).
 *
 * It is deliberately small and side-effect free so that (a) production uses the
 * SAME predicates/transition function rather than a parallel reference copy and
 * (b) the executable Dafny model
 * (`tools/formal-verification/verification/sdt01c1.bounded-discovery.dfy`)
 * mirrors the exact same events, counters, ceilings and terminal precedence.
 *
 * Frozen status precedence (highest first):
 *   refused(authority_unavailable) > cancelled >
 *   truncated(with the single first-observed truncatedBy cause) >
 *   no_matches > complete
 *
 * `complete`/`no_matches` therefore require successful exhaustion of the
 * modelled work frontier with NO enumeration failure, NO budget/time cut, NO
 * cancellation and NO lost authority. Intentional scope exclusions (protected
 * paths, links, non-matches) are NOT failures and never invalidate completeness.
 *
 * ACT-CLINEMM-SDT-01-C2 — TERMINAL-CORRESPONDENCE CLOSURE:
 *   - successful exhaustion (`exhausted`) is itself an ABSORBING TERMINAL state
 *     (`isGlobTerminal`), so every terminal state — success included — absorbs
 *     later events without further admission or disclosure;
 *   - `complete`/`no_matches` are returned ONLY for an EXPLICITLY EXHAUSTED
 *     state; an unfinished state that is classified without an observed
 *     exhaustion is reported as `truncated` with cause `incomplete`, never as a
 *     success. Exhaustion is an OBSERVATION (the caller set it after observing
 *     the drained frontier), never an inference from the absence of a failure.
 */

/** Why a bounded glob result is not exhaustive. `undefined` means exhaustive. */
export type GlobTruncationCause =
	| "limit"
	| "scan_budget"
	| "time_budget"
	| "output_budget"
	| "enumeration_error"
	| "entry_budget"
	| "queue_budget"
	/**
	 * ACT-CLINEMM-SDT-01-C2: the traversal frontier was NOT observed to be
	 * successfully exhausted. An honest non-success for an unfinished state.
	 */
	| "incomplete"

/** The closed terminal status vocabulary produced by classification. */
export type GlobDiscoveryStatus =
	| "complete"
	| "truncated"
	| "no_matches"
	| "not_found"
	| "unsupported_input"
	| "refused"
	| "cancelled"

/** Host-owned frozen ceilings (the caller can only narrow `entryLimit`). */
export interface GlobDecisionCeilings {
	/** Effective returned-entry limit (1..maxEntries); never raised by the model. */
	readonly entryLimit: number
	readonly maxVisitedDirectories: number
	readonly maxConsideredEntries: number
	readonly maxPendingDirectories: number
	/** Ceiling on the serialized model-visible response, in UTF-8 bytes. */
	readonly maxOutputChars: number
	/** Reserved terminal-envelope bytes inside `maxOutputChars`. */
	readonly envelopeReserve: number
}

/** Monotone bounded counters plus observed-completion flags. */
export interface GlobDecisionState {
	readonly visitedDirectories: number
	readonly consideredEntries: number
	readonly enqueuedDirectories: number
	readonly emittedEntries: number
	readonly matchedCount: number
	readonly outputBytes: number
	readonly truncatedBy: GlobTruncationCause | undefined
	readonly authorityLost: boolean
	readonly cancelled: boolean
	readonly exhausted: boolean
}

export const INITIAL_GLOB_DECISION_STATE: GlobDecisionState = Object.freeze({
	visitedDirectories: 0,
	consideredEntries: 0,
	enqueuedDirectories: 0,
	emittedEntries: 0,
	matchedCount: 0,
	outputBytes: 0,
	truncatedBy: undefined,
	authorityLost: false,
	cancelled: false,
	exhausted: false,
})

/**
 * True once a terminal state has been selected (further events are absorbed).
 *
 * ACT-CLINEMM-SDT-01-C2: SUCCESSFUL EXHAUSTION is a terminal state too. Once the
 * frontier was observed to be exhausted, the outcome is decided and no later
 * event may admit new work, disclose a match or re-classify the outcome.
 */
export function isGlobTerminal(state: GlobDecisionState): boolean {
	return state.authorityLost || state.cancelled || state.truncatedBy !== undefined || state.exhausted
}

/** Abstract discovery events — observations only, never environment claims. */
export type GlobDiscoveryEvent =
	| { readonly kind: "directory_attempted" }
	| { readonly kind: "entry_attempted" }
	| { readonly kind: "queue_attempted" }
	| { readonly kind: "match_found"; readonly cost: number }
	| { readonly kind: "excluded" }
	| { readonly kind: "enumeration_error" }
	| { readonly kind: "authority_loss" }
	| { readonly kind: "cancelled" }
	| { readonly kind: "time_budget_cut" }
	| { readonly kind: "exhausted" }

export interface GlobStepResult {
	readonly state: GlobDecisionState
	/** Whether the admission succeeded (for the *_attempted / match_found events). */
	readonly admitted: boolean
	readonly cause?: GlobTruncationCause
}

/**
 * The single pure transition function. It never admits work that would exceed a
 * frozen ceiling (it records the truthfully-corresponding cut cause instead),
 * and it absorbs every event after a terminal state has been selected.
 */
export function stepGlobDiscovery(
	state: GlobDecisionState,
	event: GlobDiscoveryEvent,
	ceilings: GlobDecisionCeilings,
): GlobStepResult {
	if (isGlobTerminal(state)) return { state, admitted: false }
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
		case "match_found": {
			const matchedCount = state.matchedCount + 1
			if (state.emittedEntries >= ceilings.entryLimit) {
				return { state: { ...state, matchedCount, truncatedBy: "limit" }, admitted: false, cause: "limit" }
			}
			if (state.outputBytes + event.cost + ceilings.envelopeReserve > ceilings.maxOutputChars) {
				return {
					state: { ...state, matchedCount, truncatedBy: "output_budget" },
					admitted: false,
					cause: "output_budget",
				}
			}
			return {
				state: {
					...state,
					matchedCount,
					emittedEntries: state.emittedEntries + 1,
					outputBytes: state.outputBytes + event.cost,
				},
				admitted: true,
			}
		}
		case "excluded":
			return { state, admitted: false }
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

export interface GlobClassification {
	readonly status: GlobDiscoveryStatus
	readonly truncatedBy?: GlobTruncationCause
	readonly reason?: "authority_unavailable" | "cancelled"
}

/**
 * The single pure terminal classification.
 *
 * ACT-CLINEMM-SDT-01-C2: `complete`/`no_matches` require an EXPLICITLY OBSERVED
 * exhaustion (`state.exhausted === true`). A state that was never observed to be
 * exhausted is reported as `truncated` with the dedicated `incomplete` cause —
 * an honest non-success, never a manufactured completeness.
 */
export function classifyGlobDiscovery(state: GlobDecisionState): GlobClassification {
	if (state.authorityLost) return { status: "refused", reason: "authority_unavailable" }
	if (state.cancelled) return { status: "cancelled", reason: "cancelled" }
	if (state.truncatedBy !== undefined) return { status: "truncated", truncatedBy: state.truncatedBy }
	if (!state.exhausted) return { status: "truncated", truncatedBy: "incomplete" }
	if (state.emittedEntries === 0) return { status: "no_matches" }
	return { status: "complete" }
}
