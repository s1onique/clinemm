/**
 * ACT-CLINEMM-SDT-03-BOUNDED-STRUCTURED-TOOL-COMPOSITION-AND-FORMAL-QUALIFICATION-01
 *
 * The PURE admission / termination / result-classification relation consumed by
 * the bounded discover -> exact search -> selected range read composition
 * (`workspace-read-composition.ts`, the `read_workspace_matches` tool).
 *
 * Deliberately small and side-effect free so that (a) production uses the SAME
 * transition function rather than a parallel reference copy and (b) the
 * executable Dafny model
 * (`tools/formal-verification/verification/sdt03.bounded-composition.dfy`)
 * mirrors the same events, counters, ceilings and terminal precedence.
 *
 * It COMPOSES the proven SDT-01 C1/C2 and SDT-05 C1/C2 discipline (monotone
 * counters, host-owned ceilings, terminal absorption INCLUDING publication,
 * explicit-exhaustion-only success) into ONE operation-owned shared budget
 * charged at the receiving/admission boundary BEFORE each eligible action and
 * never reset per stage.
 *
 * Frozen status precedence (highest first):
 *   refused(authority_unavailable) > cancelled >
 *   partial(first-observed truncatedBy cause) > no_matches > complete
 *
 * `complete`/`no_matches` require the REQUESTED bounded workflow to be observed
 * complete (NOT the repository), with NO dependency rejection, NO budget/time/
 * dispatch cut, NO range-read failure, NO lost authority, NO cancellation and
 * exactly one authoritative publication.
 */

/** Why a bounded composition result is not exhaustive. `undefined` = exhaustive. */
export type CompositionTruncationCause =
	/** The admitted discovery candidate set was cut by the host candidate cap. */
	| "candidate_limit"
	/** The admitted match set was cut by the host match cap. */
	| "match_limit"
	/** The requested selection count exceeded the host selection cap. */
	| "selection_limit"
	/** A requested range exceeded the host per-range span cap. */
	| "span_limit"
	/** Aggregate admitted span lines exceeded the host total span cap. */
	| "span_budget"
	/** The operation-wide receiving dispatch budget was exhausted. */
	| "dispatch_budget"
	/** The operation-wide monotonic deadline elapsed. */
	| "time_budget"
	/** The total model-visible output ceiling was reached. */
	| "output_budget"
	/** An admitted range could not be read (I/O or read-boundary failure). */
	| "range_read_error"
	/** The bounded workflow did NOT observe its requested frontier complete. */
	| "incomplete"

/** The closed terminal status vocabulary produced by classification. */
export type CompositionStatus = "complete" | "partial" | "no_matches" | "unsupported_input" | "refused" | "cancelled"

/** Host-owned frozen ceilings. The caller can only NARROW the narrowing fields. */
export interface CompositionCeilings {
	/** Admitted discovery candidate paths (files only) fed to the search stage. */
	readonly maxCandidates: number
	/** Admitted exact-search match rows fed to the range-selection stage. */
	readonly maxMatches: number
	/** Admitted range selections. */
	readonly maxSelections: number
	/** Inclusive line span of ONE requested range. */
	readonly maxSpanLinesPerRange: number
	/** Aggregate admitted span lines across the whole operation. */
	readonly maxTotalSpanLines: number
	/** Aggregate LOGICAL receiving dispatch attempts for the whole operation. */
	readonly maxDispatches: number
	/** Ceiling on the serialized model-visible response, in UTF-8 bytes. */
	readonly maxOutputChars: number
	/** Reserved terminal-envelope bytes inside `maxOutputChars`. */
	readonly envelopeReserve: number
}

/** Monotone bounded counters plus observed-completion flags. */
export interface CompositionState {
	/** LOGICAL receiving dispatch attempts charged so far (monotone). */
	readonly dispatches: number
	/** Admitted discovery candidate paths (files only). */
	readonly candidates: number
	/** Admitted exact-search match rows. */
	readonly matches: number
	/** Admitted range reads. */
	readonly admittedRanges: number
	/** Aggregate admitted inclusive span lines. */
	readonly spanLines: number
	/** Serializable bytes admitted into the model-visible response. */
	readonly outputBytes: number
	/** How many range selections the REQUEST asked for (static request data). */
	readonly selectRequested: number
	readonly truncatedBy: CompositionTruncationCause | undefined
	readonly authorityLost: boolean
	readonly cancelled: boolean
	/** Exactly-once authoritative publication latch. */
	readonly published: boolean
	/**
	 * A PREREQUISITE stage returned bounded PARTIAL coverage. Continuing is
	 * admissible (each admitted row is valid and the remaining work stays
	 * bounded), but the aggregate outcome may then never be reported as
	 * `complete`/`no_matches` — partial coverage is always explicit.
	 */
	readonly partialCoverage: boolean
}

export const INITIAL_COMPOSITION_STATE: CompositionState = Object.freeze({
	dispatches: 0,
	candidates: 0,
	matches: 0,
	admittedRanges: 0,
	spanLines: 0,
	outputBytes: 0,
	selectRequested: 0,
	truncatedBy: undefined,
	authorityLost: false,
	cancelled: false,
	published: false,
	partialCoverage: false,
})

/**
 * True once a terminal state has been selected (further events are absorbed).
 * Publication is terminal too: no later event may admit new work, disclose a
 * row, re-classify the outcome, and no second publication exists.
 */
export function isCompositionTerminal(state: CompositionState): boolean {
	return state.authorityLost || state.cancelled || state.truncatedBy !== undefined || state.published
}

/** Abstract composition events — observations only, never environment claims. */
export type CompositionEvent =
	/** A logical receiving dispatch is about to be made (charged BEFORE it). */
	| { readonly kind: "dispatch_attempted" }
	/** An admitted discovery candidate path (cost = serialized bytes). */
	| { readonly kind: "candidate_admitted"; readonly cost: number }
	/** An admitted exact-search match row (cost = serialized bytes). */
	| { readonly kind: "match_admitted"; readonly cost: number }
	/** An admitted range read (span = inclusive lines, cost = serialized bytes). */
	| { readonly kind: "range_admitted"; readonly span: number; readonly cost: number }
	/** A dependency value was invalid/foreign/unavailable: no dependent effect. */
	| { readonly kind: "dependency_invalid" }
	/** The selected sequence violated the frozen order (ascending ordinal). */
	| { readonly kind: "selection_order_invalid" }
	/** The request asked for more selections than the host ceiling admits. */
	| { readonly kind: "selection_limit_exceeded" }
	/** A requested range exceeded the per-range span ceiling. */
	| { readonly kind: "span_limit_exceeded" }
	/** An admitted range could not be read. */
	| { readonly kind: "range_read_error" }
	/** A prerequisite stage returned bounded PARTIAL coverage (keeps working). */
	| { readonly kind: "prerequisite_partial" }
	/**
	 * ACT-CLINEMM-SDT-03-C1 (B): an admitted range was CLIPPED — a returned line
	 * was character-clipped by the host per-line cap, or the actually returned
	 * extent was shorter than the requested window (EOF), or no actual selected
	 * window existed at all.
	 *
	 * NOT terminal (the remaining bounded selections stay truthful and bounded),
	 * but it sets `partialCoverage`, so the aggregate outcome can NEVER be
	 * reported as `complete`/`no_matches`. The requested content was withheld.
	 */
	| { readonly kind: "range_clipped" }
	| { readonly kind: "authority_loss" }
	| { readonly kind: "cancelled" }
	| { readonly kind: "time_budget_cut" }
	/** The requested bounded workflow was observed complete. */
	| { readonly kind: "published" }

export interface CompositionStepResult {
	readonly state: CompositionState
	/** Whether the admission succeeded (for the *_attempted / *_admitted events). */
	readonly admitted: boolean
	readonly cause?: CompositionTruncationCause
}

/**
 * The single pure transition function. It never admits work that would exceed a
 * frozen ceiling (it records the truthfully-corresponding cut cause instead),
 * and it absorbs every event after a terminal state has been selected.
 */
export function stepComposition(
	state: CompositionState,
	event: CompositionEvent,
	ceilings: CompositionCeilings,
): CompositionStepResult {
	if (isCompositionTerminal(state)) return { state, admitted: false }
	switch (event.kind) {
		case "dispatch_attempted": {
			if (state.dispatches >= ceilings.maxDispatches) {
				return { state: { ...state, truncatedBy: "dispatch_budget" }, admitted: false, cause: "dispatch_budget" }
			}
			return { state: { ...state, dispatches: state.dispatches + 1 }, admitted: true }
		}
		case "candidate_admitted": {
			if (state.candidates >= ceilings.maxCandidates) {
				return { state: { ...state, truncatedBy: "candidate_limit" }, admitted: false, cause: "candidate_limit" }
			}
			if (state.outputBytes + event.cost + ceilings.envelopeReserve > ceilings.maxOutputChars) {
				return { state: { ...state, truncatedBy: "output_budget" }, admitted: false, cause: "output_budget" }
			}
			return {
				state: { ...state, candidates: state.candidates + 1, outputBytes: state.outputBytes + event.cost },
				admitted: true,
			}
		}
		case "match_admitted": {
			if (state.matches >= ceilings.maxMatches) {
				return { state: { ...state, truncatedBy: "match_limit" }, admitted: false, cause: "match_limit" }
			}
			if (state.outputBytes + event.cost + ceilings.envelopeReserve > ceilings.maxOutputChars) {
				return { state: { ...state, truncatedBy: "output_budget" }, admitted: false, cause: "output_budget" }
			}
			return {
				state: { ...state, matches: state.matches + 1, outputBytes: state.outputBytes + event.cost },
				admitted: true,
			}
		}
		case "range_admitted": {
			if (state.admittedRanges >= ceilings.maxSelections) {
				return { state: { ...state, truncatedBy: "selection_limit" }, admitted: false, cause: "selection_limit" }
			}
			if (event.span > ceilings.maxSpanLinesPerRange) {
				return { state: { ...state, truncatedBy: "span_limit" }, admitted: false, cause: "span_limit" }
			}
			if (state.spanLines + event.span > ceilings.maxTotalSpanLines) {
				return { state: { ...state, truncatedBy: "span_budget" }, admitted: false, cause: "span_budget" }
			}
			if (state.outputBytes + event.cost + ceilings.envelopeReserve > ceilings.maxOutputChars) {
				return { state: { ...state, truncatedBy: "output_budget" }, admitted: false, cause: "output_budget" }
			}
			return {
				state: {
					...state,
					admittedRanges: state.admittedRanges + 1,
					spanLines: state.spanLines + event.span,
					outputBytes: state.outputBytes + event.cost,
				},
				admitted: true,
			}
		}
		case "dependency_invalid":
			return { state: { ...state, truncatedBy: "incomplete" }, admitted: false, cause: "incomplete" }
		case "selection_order_invalid":
			return { state: { ...state, truncatedBy: "incomplete" }, admitted: false, cause: "incomplete" }
		case "selection_limit_exceeded":
			return { state: { ...state, truncatedBy: "selection_limit" }, admitted: false, cause: "selection_limit" }
		case "span_limit_exceeded":
			return { state: { ...state, truncatedBy: "span_limit" }, admitted: false, cause: "span_limit" }
		case "range_read_error":
			return { state: { ...state, truncatedBy: "range_read_error" }, admitted: false, cause: "range_read_error" }
		case "prerequisite_partial":
			// NOT terminal: bounded partial prerequisites may continue. The flag
			// only forbids a later `complete`/`no_matches` classification.
			return { state: { ...state, partialCoverage: true }, admitted: false }
		case "range_clipped":
			// NOT terminal (the remaining bounded selections stay truthful), but
			// the aggregate outcome can never be `complete`/`no_matches`.
			return { state: { ...state, partialCoverage: true }, admitted: false }
		case "authority_loss":
			return { state: { ...state, authorityLost: true }, admitted: false }
		case "cancelled":
			return { state: { ...state, cancelled: true }, admitted: false }
		case "time_budget_cut":
			return { state: { ...state, truncatedBy: "time_budget" }, admitted: false, cause: "time_budget" }
		case "published":
			return { state: { ...state, published: true }, admitted: false }
	}
}

export interface CompositionClassification {
	readonly status: CompositionStatus
	readonly truncatedBy?: CompositionTruncationCause
	readonly reason?: "authority_unavailable" | "authority_unbound" | "cancelled" | "request_invalid"
}

/**
 * The single pure terminal classification.
 *
 * `complete`/`no_matches` require an EXPLICITLY PUBLISHED state (the requested
 * bounded workflow was observed complete) with no cut, no cancellation and no
 * lost authority. A state that was never published is reported as `partial`
 * with the dedicated `incomplete` cause — an honest non-success, never a
 * manufactured completeness.
 */
export function classifyComposition(state: CompositionState): CompositionClassification {
	if (state.authorityLost) return { status: "refused", reason: "authority_unavailable" }
	if (state.cancelled) return { status: "cancelled", reason: "cancelled" }
	if (state.truncatedBy !== undefined) return { status: "partial", truncatedBy: state.truncatedBy }
	if (!state.published) return { status: "partial", truncatedBy: "incomplete" }
	// Bounded PARTIAL prerequisite coverage stays explicit forever: a workflow
	// built on a truncated prerequisite is never reported as complete.
	if (state.partialCoverage) return { status: "partial", truncatedBy: "incomplete" }
	// An EMPTY match set is a successful completed workflow: there was nothing
	// to select, so NO requested range is outstanding (not an incomplete result).
	if (state.matches === 0) return { status: "no_matches" }
	if (state.admittedRanges < state.selectRequested) return { status: "partial", truncatedBy: "incomplete" }
	return { status: "complete" }
}
