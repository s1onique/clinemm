/**
 * ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01 — THE COMPLETION-HOLD DEAD END.
 *
 * WHAT THIS IS
 * ------------
 * ONE policy switch and ONE decision function that decide whether a run that
 * the durable ledger holds at completion may be TERMINATED TRUTHFULLY,
 * instead of being re-prompted forever.
 *
 * WHY IT EXISTS
 * -------------
 * The runtime's completion gate HOLDS completion by delivering a runtime
 * reminder and CONTINUING the loop (`agent-runtime.ts:5012-5019` for the
 * zero-tool-call success path, `agent-runtime.ts:5123-5127` for the terminal
 * completion tool path). A hold is therefore not a termination.
 *
 * When the outstanding obligations are all BLOCKED, the re-prompt is a LOOP:
 *
 *   - the model's tool surface has NO `unblock` operation
 *     (`TWL_OPERATION_ARGUMENTS`, ledger-tool.ts:152), so it cannot clear the
 *     recorded prerequisite;
 *   - an attestation can NEVER answer a blocked obligation;
 *   - the coordinator's `unblock` is host-side only.
 *
 * So every iteration produces another truthful partial completion and another
 * ACTUAL model invocation — indefinitely. The live incident is exactly this.
 *
 * WHAT IT DOES NOT DO
 * -------------------
 *   - it does NOT complete, verify, attest or withdraw anything;
 *   - it does NOT fabricate verification;
 *   - it does NOT claim a user handoff ("Your turn");
 *   - it does NOT resume a run or dispatch a successor;
 *   - it does NOT use the completion report as a substitute for terminating
 *     execution — the stop IS the termination;
 *   - it does NOT create a scheduler, a durable counter, a recorder or a
 *     progress oracle.
 *
 * DEFAULT OFF
 * -----------
 * `CLINEMM_TWL_COMPLETION_HOLD_DEAD_END` — `1`/`true` enables the
 * termination; every other non-blank value disables it; an ABSENT or blank
 * value falls through to the disabled default. This mirrors the existing TWL
 * switches exactly, so an isolated experiment needs no user-settings surface.
 */

import { observeTaskWorkLedgerCompletionHoldDeadEnd } from "./session-host"

/**
 * The stable prefix of the stop reason this module produces.
 *
 * It must never be confused with a completion, a user cancellation, a
 * provider failure or an ordinary yield to the operator.
 */
export const TWL_COMPLETION_HOLD_DEAD_END_PREFIX = "twl_completion_hold_dead_end:"

/**
 * The EXPLICIT environment override.
 *
 * `1`/`true` enables the termination, every other non-blank value disables it,
 * and an ABSENT or blank value falls through to the disabled default.
 */
export function readCompletionHoldDeadEndEnvironmentOverride(): boolean | undefined {
	const raw = process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
	if (typeof raw !== "string") return undefined
	const value = raw.trim().toLowerCase()
	if (value.length === 0) return undefined
	if (value === "1" || value === "true") return true
	return false
}

/** The EFFECTIVE policy. The DEFAULT is DISABLED. */
export function resolveCompletionHoldDeadEndPolicy(): { readonly enabled: boolean } {
	return { enabled: readCompletionHoldDeadEndEnvironmentOverride() === true }
}

/** The facts the decision is made from. */
export interface TWLCompletionHoldDeadEndInput {
	/**
	 * The completion hold the production policy produced, or `undefined` when
	 * the ledger does NOT hold completion.
	 *
	 * A ledger that does not hold completion is not in a dead end — it is
	 * simply still working.
	 */
	readonly hold: string | undefined
	/**
	 * The dead-end observation, or `null` when the state is UNKNOWN.
	 *
	 * An unknown observation ADMITS the invocation: the dead end is what
	 * authorizes a truthful termination, and an unknown state must never
	 * authorize one.
	 */
	readonly deadEnd: {
		readonly outstanding: boolean
		readonly allOutstandingBlocked: boolean
		readonly blockedItemIds: readonly string[]
		readonly blockedPrerequisites: readonly string[]
	} | null
}

/** The dead-end decision for one model invocation. */
export type TWLCompletionHoldDeadEndDecision =
	| { readonly terminate: false; readonly reason: string }
	| { readonly terminate: true; readonly reason: string }

/**
 * Decide whether the run may be TERMINATED at a completion-hold dead end.
 *
 * A termination is produced ONLY when every one of these is positively
 * established:
 *
 *   1. the policy is enabled (default off);
 *   2. the ledger really HOLDS completion;
 *   3. the dead-end observation is KNOWN (an unknown state admits);
 *   4. the ledger still OWES work;
 *   5. EVERY outstanding obligation is BLOCKED — none of them is something the
 *      model could still discharge.
 *
 * Everything else admits, so an ordinary working session is never terminated.
 */
export function decideCompletionHoldDeadEnd(input: TWLCompletionHoldDeadEndInput): TWLCompletionHoldDeadEndDecision {
	if (!resolveCompletionHoldDeadEndPolicy().enabled) return { terminate: false, reason: "policy_disabled" }
	if (input.hold === undefined) return { terminate: false, reason: "completion_not_held" }
	const deadEnd = input.deadEnd
	if (deadEnd === null) return { terminate: false, reason: "state_unknown" }
	if (!deadEnd.outstanding) return { terminate: false, reason: "nothing_outstanding" }
	if (!deadEnd.allOutstandingBlocked) return { terminate: false, reason: "model_can_continue" }
	return {
		terminate: true,
		reason: `${TWL_COMPLETION_HOLD_DEAD_END_PREFIX}${deadEnd.blockedItemIds.join(",")}:${deadEnd.blockedPrerequisites.join(",")}`,
	}
}

/**
 * Observe the dead-end state of one session through the EXISTING host.
 *
 * Kept separate from the pure decision so the decision stays pure and
 * testable, and so the observation failure-isolates itself.
 */
export function observeCompletionHoldDeadEnd(sessionId: string | undefined) {
	try {
		return observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
	} catch {
		// An unreadable ledger is NOT an established dead end.
		return null
	}
}
