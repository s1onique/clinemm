/**
 * ACT-CLINEMM-TWL-EXTERNAL-BLOCKER-QUIESCENCE-01 (W3) — THE EXTERNAL-DECISION
 * QUIESCENCE PREDICATE.
 *
 * WHAT THIS IS
 * ------------
 * ONE decision function that decides whether the NEXT ordinary scheduling model
 * invocation may be admitted while every outstanding obligation is BLOCKED on
 * an EXTERNAL prerequisite (an operator decision that only the operator can
 * discharge).
 *
 * WHY IT EXISTS
 * -------------
 * The scheduling boundary (`composeTaskWorkLedgerBeforeModel`) consulted
 * exactly one stop authority (the control-plane bound) and computed exactly
 * two model-visible contributions (the scheduling notice and the active
 * objective instruction). It NEVER consulted RUNNABLE-WORK ELIGIBILITY.
 *
 * The consequence was the silent continuation: when the quantum was OWNERLESS
 * the composition contributed NOTHING, so the request proceeded unmodified and
 * another model inference was scheduled — even though no admissible successor
 * existed and every outstanding obligation was blocked on a decision only the
 * operator could make. The model then attempted unauthorized progress, the
 * work-plane admission authority correctly denied it
 * (`twl_work_plane_admission_denied`), and the runtime entered a controlled
 * stop that the host translated into `resumable` (UI: `Paused` + `Resume
 * Task`). The denial was EXPECTED SAFETY; the continuation was the defect.
 *
 * THE CONTRACT
 * ------------
 * For one scheduling decision, evaluated from COMMITTED state only:
 *
 *   Authoritative external wait exists
 *   AND no independently authorized work is eligible
 *   AND no existing continuation requires execution
 *       => Do not schedule another model inference.
 *
 * "No independently authorized work is eligible" is NOT `blockedCount`. It is
 * the EXISTING continuation-eligibility authority
 * (`selectContinuationTarget` / `classifyNoContinuationTarget`), which
 * already accounts for continuable state, recorded blockers, unresolved
 * dependencies and outstanding verification requests. A ledger with zero
 * runnable obligations is NOT automatically an external-input wait: the
 * classifier distinguishes `continuation_available` /
 * `initialization_permitted` / `completion_authorized` / `owned_wait` from
 * `no_admissible_successor`, and only the LAST is positively established as
 * "nothing can continue".
 *
 * WHAT IT DOES NOT DO
 * -------------------
 *   - it does NOT schedule, allocate or select anything;
 *   - it does NOT complete, verify, attest, withdraw or unblock anything;
 *   - it does NOT manufacture operator approval, and it does NOT parse prose;
 *   - it does NOT bypass the work-plane admission authority;
 *   - it does NOT swallow cancellation, runtime failure, provider errors or
 *     retry exhaustion: those travel their own paths and never reach here;
 *   - it does NOT create a durable counter, a second scheduler, a second
 *     execution-ownership store or a new protocol field: it reads the EXISTING
 *     committed state.
 *
 * DEFAULT OFF
 * -----------
 * `CLINEMM_TWL_EXTERNAL_DECISION_QUIESCENCE` — `1`/`true` enables the
 * predicate; every other non-blank value disables it; an ABSENT or blank value
 * falls through to the disabled default. This mirrors the existing TWL
 * switches exactly, so an isolated experiment needs no user-settings surface
 * and no new configuration system.
 */

import type { PendingOperatorInputEntry } from "./session-host"
import { observeTaskWorkLedgerCompletionHoldDeadEnd, ownedPendingOperatorInputs } from "./session-host"

/**
 * The stable prefix of the stop reason this module produces.
 *
 * It must never be confused with a completion, a user cancellation, a
 * provider failure, a genuine interruption or an ordinary yield to the
 * operator: the run is PARKED on an external decision, not ended.
 */
export const TWL_EXTERNAL_DECISION_QUIESCENCE_PREFIX = "twl_external_decision_quiescence:"

/**
 * The EXPLICIT environment override.
 *
 * `1`/`true` enables the predicate; every other non-blank value disables it.
 */
export function readExternalDecisionQuiescenceEnvironmentOverride(): boolean | undefined {
	const raw = process.env.CLINEMM_TWL_EXTERNAL_DECISION_QUIESCENCE
	if (typeof raw !== "string") return undefined
	const value = raw.trim().toLowerCase()
	if (value.length === 0) return undefined
	if (value === "1" || value === "true") return true
	return false
}

/** The EFFECTIVE policy. The DEFAULT is DISABLED. */
export function resolveExternalDecisionQuiescencePolicy(): { readonly enabled: boolean } {
	return { enabled: readExternalDecisionQuiescenceEnvironmentOverride() === true }
}

/** The decision for one scheduling model invocation. */
export type TWLExternalDecisionQuiescenceDecision =
	| { readonly admit: true; readonly reason: string }
	| { readonly admit: false; readonly reason: string }

/**
 * The facts the decision is made from.
 *
 * Every fact is a projection of COMMITTED ledger state; none of them is
 * inferred from prose, from a filename, from a log or from tool output.
 */
export interface TWLExternalDecisionQuiescenceInput {
	/**
	 * Whether EVERY effective outstanding obligation is blocked on an external
	 * prerequisite, or `null` when the state is UNKNOWN.
	 *
	 * `null` means UNKNOWN, and an unknown state ADMITS the invocation: only
	 * a POSITIVELY established external wait may refuse a request.
	 */
	readonly allOutstandingBlocked: boolean | null
	/** The blocked obligation identities, for the retained reason. */
	readonly blockedItemIds: readonly string[]
	/** The recorded external prerequisites, for the retained reason. */
	readonly blockedPrerequisites: readonly string[]
	/**
	 * The outstanding pending operator inputs the CANONICAL authority reports.
	 *
	 * This is the AUTHORITY for the wait. It is EMPTY when nothing is known
	 * to be outstanding (including when no provider is registered, and when
	 * the provider fails), and an empty list therefore ADMITS the invocation:
	 * the predicate can never invent an operator wait.
	 */
	readonly pendingOperatorInputs: readonly PendingOperatorInputEntry[]
}

/**
 * Decide whether the next ordinary scheduling model invocation may be admitted.
 *
 * A refusal is produced ONLY when every one of these is positively
 * established:
 *
 *   1. the policy is enabled (default off);
 *   2. the ledger still OWES work;
 *   3. EVERY effective outstanding obligation is BLOCKED on a recorded
 *      external prerequisite; AND
 *   4. the CANONICAL operator-input authority reports at least one
 *      outstanding pending operator input.
 *
 * Everything else admits, so an ordinary working session — including one with
 * an independently eligible obligation — is never refused.
 *
 * WHY THE CANONICAL AUTHORITY IS REQUIRED (the C1 correction)
 * ------------------------------------------------------------
 * The predecessor decided the wait from conditions 1–3 alone. That is an
 * AUTHORITY SUBSTITUTION: the ledger's `blockers` are OPAQUE STRINGS chosen
 * by the model, and nothing about them says that an operator decision is
 * outstanding. A ledger blocked on `"waiting-for-some-external-system"` was
 * therefore treated exactly like a ledger blocked on an operator decision,
 * and the runtime refused the next inference on the strength of a string.
 *
 * The W0 witness EXECUTED that: on one session the canonical operator-input
 * authority held a structured pending entry while the ledger's blocked
 * prerequisite was an unrelated opaque string, and the two authorities were
 * DISJOINT.
 *
 * Condition 4 makes the wait AUTHORITATIVE: the refusal now rests on the
 * host's own structured, identity-bearing pending-operator-input store — the
 * same authority that delivers the operator's response — and not on ledger
 * prose.
 *
 * WHY THE EFFECTIVE OBLIGATION SET IS THE AUTHORITY (not `blockedCount`)
 * ------------------------------------------------------------------------
 * The effective set is the set of obligations the model could still be asked
 * to DISCHARGE: every outstanding item, with a DECOMPOSED CONTAINER excluded
 * while its children are still outstanding (a container's own condition
 * becomes dischargeable only once its children are dispositioned). That is the
 * SAME rule the completion-hold dead-end observation already applies, so the
 * two authorities agree by construction.
 *
 * `blockedCount` alone could not express this: a ledger whose root container
 * is `in_progress` while its only child is blocked has ONE blocked item and
 * ONE non-blocked container, yet the model can discharge NOTHING. Conversely
 * a ledger with zero blocked items and one eligible obligation must never be
 * refused.
 *
 * The predicate deliberately does NOT consult `selectContinuationTarget`:
 * that selector reports a DECOMPOSED container as a continuable target (its
 * PREFERENCE rule prefers children, but its ELIGIBILITY rule does not exclude
 * a container whose children are outstanding), so it never reports the
 * absence of runnable work for a decomposed ledger. The effective obligation
 * set answers the ACTUAL question — "is there anything the model could still
 * discharge?" — and it is the authority the incumbent completion-hold dead
 * end already relies on.
 */
export function decideExternalDecisionQuiescence(
	input: TWLExternalDecisionQuiescenceInput | null,
): TWLExternalDecisionQuiescenceDecision {
	if (!resolveExternalDecisionQuiescencePolicy().enabled) return { admit: true, reason: "policy_disabled" }
	if (input === null) return { admit: true, reason: "state_unknown" }
	if (input.allOutstandingBlocked === null) return { admit: true, reason: "state_unknown" }
	if (!input.allOutstandingBlocked) return { admit: true, reason: "model_can_continue" }
	// THE AUTHORITY GATE. Without a structured pending operator input there
	// is no established operator wait, so the invocation is admitted: a
	// generic blocked ledger must never silence the model.
	if (input.pendingOperatorInputs.length === 0) return { admit: true, reason: "no_pending_operator_input" }
	return {
		admit: false,
		reason: `${TWL_EXTERNAL_DECISION_QUIESCENCE_PREFIX}${input.blockedItemIds.join(",")}:${input.pendingOperatorInputs.map((entry) => entry.id).join(",")}`,
	}
}

/**
 * Observe the external-decision quiescence state of one session through the
 * EXISTING host.
 *
 * The facts are read from the committed ledger only, through the EXISTING
 * effective-obligation observation. An unreadable ledger, a suspended ledger
 * and a terminal ledger are NOT an established external wait: the observation
 * returns `null` and the caller admits the invocation.
 */
export function observeExternalDecisionQuiescence(sessionId: string | undefined): TWLExternalDecisionQuiescenceInput | null {
	const deadEnd = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
	if (deadEnd === null) return null
	if (!deadEnd.outstanding) return null
	return {
		allOutstandingBlocked: deadEnd.allOutstandingBlocked,
		blockedItemIds: deadEnd.blockedItemIds,
		blockedPrerequisites: deadEnd.blockedPrerequisites,
		pendingOperatorInputs: ownedPendingOperatorInputs(sessionId ?? ""),
	}
}
