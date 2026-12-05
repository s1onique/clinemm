/**
 * ACT-CLINEMM-ABORT-ORIGIN-RECOVERY-01 — the CONTAINMENT AUTHORIZATION
 * gate (P2).
 *
 * WHAT THIS IS
 * ------------
 * The SEPARATE, explicit gate that answers ONE question:
 *
 *   "For a classified abort ORIGIN and a CONTAINMENT state, may a successor
 *    be dispatched?"
 *
 * It is deliberately SEPARATE from the origin CLASSIFICATION
 * (`turn-abort-origin.ts`): classification says WHO ended the run;
 * authorization says whether a successor may be dispatched. One does not
 * imply the other, and neither is inferred from the other.
 *
 * THE GATE DISPATCHES NOTHING
 * ---------------------------
 *   - No dispatch mechanism, no wire field, no state machine, no recorder.
 *   - The gate is a PURE decision surface. It is NOT consulted by any
 *     production dispatch path, because a successor-dispatch proposal is a
 *     SEPARATE, explicitly authorized step that this ACT does not make.
 *   - AUTOMATIC RESUME REMAINS NOT AUTHORIZED. Every cell of the gate
 *     resolves to "not authorized"; the cells differ in their REASON and in
 *     the PRECONDITIONS a separately authorized proposal would have to
 *     witness.
 *
 * THE CONTAINMENT STATES ARE REAL PRODUCTION WRITERS
 * -------------------------------------------------
 * Each containment state names the PRODUCTION turn-phase writer that owns
 * it, and the writer identity is typed against the closed
 * `TurnStateWriterId` union — so the vocabulary cannot drift from the
 * production writers it claims to describe.
 */
import type { TurnAbortOriginClass } from "@cline/core"
import type { TurnStateWriterId } from "@/shared/turn-state-writer-provenance"

/**
 * The CONTAINMENT states the turn-ownership boundary can be in when a run
 * terminated abnormally.
 *
 * These are the production states, not an invented taxonomy:
 *   - `cancel_committed_resumable`       — the operator's cancel path
 *     committed `resumable` BEFORE the abort was awaited.
 *   - `containment_failed_resumable`     — the containment-failure hold.
 *   - `bcb_hold_resumable`               — the BCB hold (a completion the
 *     runtime will never deliver).
 *   - `interrupted_resumable`            — the interrupted-run writer: the
 *     run was ABANDONED (not yielded) and the truthful stopped phase was
 *     published.
 *   - `authoritative_terminal_preserved` — the straggler guard: an
 *     authoritative terminal phase was already committed, so this boundary
 *     wrote NOTHING.
 */
export type TurnAbortContainmentState =
	| "cancel_committed_resumable"
	| "containment_failed_resumable"
	| "bcb_hold_resumable"
	| "interrupted_resumable"
	| "authoritative_terminal_preserved"

/**
 * The PRODUCTION writer that owns each containment state.
 *
 * The value type is the closed `TurnStateWriterId` union, so a containment
 * state can only name a writer that actually exists in production.
 *
 * `undefined` marks the SUPPRESSION state: the turn-ownership boundary
 * wrote nothing at all, so no writer owns it. (The
 * `session-event-turn-complete-resumable-straggler-preserve` writer is NOT
 * one of these states: it publishes the USER-OWNED `awaiting_followup`
 * handoff for a genuine YIELD, which is not an abnormal termination.)
 */
export const TURN_ABORT_CONTAINMENT_WRITER: Readonly<Record<TurnAbortContainmentState, TurnStateWriterId | undefined>> = {
	cancel_committed_resumable: "controller-cancel-task",
	containment_failed_resumable: "session-event-turn-complete-containment-failed-resumable",
	bcb_hold_resumable: "session-event-bcb-hold-resumable",
	interrupted_resumable: "session-event-turn-complete-interrupted-resumable",
	authoritative_terminal_preserved: undefined,
}

/**
 * WHY a successor may not be dispatched, in a CLOSED vocabulary.
 *
 * - `operator_stop_authority` — an explicit stop was requested by a human or
 *   a host. A successor would contradict that instruction, so no automatic
 *   successor may ever override it.
 * - `runtime_abandoned_obligation_outstanding` — the runtime ended the run
 *   itself while a progress obligation was still outstanding. The task is
 *   structurally stranded WITHOUT a successor; that is precisely the case a
 *   successor proposal would have to address, under separate authorization.
 * - `runtime_abandoned_no_obligation` — the runtime ended the run and no
 *   obligation is outstanding: the truthful state is stopped, and there is
 *   nothing for a successor to continue.
 * - `origin_unclassified` — the origin was not retained. An unclassified
 *   origin authorizes nothing.
 */
export type TurnAbortAuthorizationReason =
	| "operator_stop_authority"
	| "runtime_abandoned_obligation_outstanding"
	| "runtime_abandoned_no_obligation"
	| "origin_unclassified"

/**
 * The CLOSED set of things that would have to be witnessed before a
 * successor-dispatch proposal could even be considered for a cell.
 *
 * These are PRECONDITIONS, not permissions: satisfying them is a
 * prerequisite of a SEPARATE, explicitly authorized proposal. Nothing here
 * authorizes a dispatch.
 */
export type TurnAbortAuthorizationPrecondition =
	| "operator_consent"
	| "witnessed_continuation_obligation"
	| "witnessed_containment_state"
	| "separately_authorized_successor_proposal"

/**
 * The authorization decision for ONE cell.
 */
export interface TurnAbortSuccessorDispatchDecision {
	/**
	 * Whether a successor MAY be dispatched. It is currently ALWAYS
	 * `not_authorized`: automatic resume remains NOT AUTHORIZED, and this
	 * ACT makes no successor-dispatch proposal.
	 */
	readonly automaticSuccessorDispatch: "not_authorized"
	/** WHY the cell is not authorized. */
	readonly reason: TurnAbortAuthorizationReason
	/** WHAT would have to be witnessed before a proposal could be made. */
	readonly preconditions: readonly TurnAbortAuthorizationPrecondition[]
}

/**
 * Authorize (or refuse) an automatic successor dispatch for ONE cell.
 *
 * The function is TOTAL over the closed origin x containment grid, and it
 * NEVER authorizes: the decision field is a literal type, so the gate
 * cannot be widened to "authorized" without changing this signature.
 */
export function authorizeAutomaticSuccessorDispatch(input: {
	readonly originClass: TurnAbortOriginClass
	readonly containmentState: TurnAbortContainmentState
}): TurnAbortSuccessorDispatchDecision {
	const { originClass } = input
	switch (originClass) {
		case "operator_explicit_abort":
			// The operator (or a host) stopped the run on purpose. A
			// successor would override an explicit instruction.
			return {
				automaticSuccessorDispatch: "not_authorized",
				reason: "operator_stop_authority",
				preconditions: ["operator_consent", "separately_authorized_successor_proposal"],
			}
		case "runtime_internal_abort":
			// The runtime ended the run itself. Whether an obligation is
			// still outstanding is a CONTAINMENT fact, not an ORIGIN fact.
			return input.containmentState === "interrupted_resumable" ||
				input.containmentState === "containment_failed_resumable" ||
				input.containmentState === "bcb_hold_resumable"
				? {
						automaticSuccessorDispatch: "not_authorized",
						reason: "runtime_abandoned_obligation_outstanding",
						preconditions: [
							"witnessed_continuation_obligation",
							"witnessed_containment_state",
							"separately_authorized_successor_proposal",
						],
					}
				: {
						automaticSuccessorDispatch: "not_authorized",
						reason: "runtime_abandoned_no_obligation",
						preconditions: ["separately_authorized_successor_proposal"],
					}
		default:
			// `unknown` (or any value outside the declared origins): an
			// unclassified origin authorizes nothing.
			return {
				automaticSuccessorDispatch: "not_authorized",
				reason: "origin_unclassified",
				preconditions: ["witnessed_containment_state", "separately_authorized_successor_proposal"],
			}
	}
}
