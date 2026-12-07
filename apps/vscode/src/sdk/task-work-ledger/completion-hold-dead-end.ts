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

/**
 * ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01-CORRECTION-01 (W1) — THE ACTUAL
 * COMPLETION REJECTION.
 *
 * THE DEFECT THIS CORRECTION REPAIRS
 * ---------------------------------
 * The dead-end termination was evaluated in the `beforeModel` hook. The runtime
 * invokes `beforeModel` BEFORE each model request, so the sequence was:
 *
 *   1. the model calls `report_blocker` (a tool call turn);
 *   2. the runtime prepares the NEXT model request;
 *   3. `beforeModel` observes an all-blocked ledger and returns `stop: true`;
 *   4. the runtime throws `ControlledStopError` — the model's intended FINAL
 *      PARTIAL REPORT IS NEVER PRODUCED.
 *
 * The W1 witness proved this executably: `partialCompletionAttempts` was `0`.
 * The operator received a bare termination with no statement of what was done
 * and what remained unresolved.
 *
 * THE CORRECTION
 * --------------
 * The termination is BOUND TO AN ACTUAL COMPLETION REJECTION. The runtime
 * already has a post-model control seam — `afterModel` — which fires AFTER the
 * assistant message has been created (agent-runtime.ts:7417) and which returns
 * the SAME `AgentStopControl` authority the runtime already consumes through
 * `applyStopControl`. The assistant message is already in the runtime's
 * transcript at that point, so a termination there RETAINS the partial report:
 * the aborted result carries `outputText` and `messages` with the truthful
 * partial outcome.
 *
 * The `beforeModel` seam is used ONLY for the bound that must be able to refuse
 * a request BEFORE it is dispatched (the control-plane bound). The dead-end
 * termination must NOT live there, because a refusal before dispatch is
 * exactly what destroys the final partial report.
 *
 * WHAT IT STILL DOES NOT DO
 * -------------------------
 *   - it never completes, verifies, attests or withdraws anything;
 *   - it never fabricates verification;
 *   - it never claims "Your turn" or any user handoff;
 *   - it never resumes a run or dispatches a successor;
 *   - it adds NO durable counter, recorder, scheduler or supervisor: the
 *     decision is a pure function of the committed ledger state.
 */

import { observeTaskWorkLedgerCompletionHoldDeadEnd, taskWorkLedgerCompletionHold } from "./session-host"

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
		/**
		 * Whether EVERY outstanding obligation is un-dischargeable BY THE MODEL.
		 *
		 * ACT-CLINEMM-TWL-VERIFICATION-LIVENESS-01 (W1). This is the incumbent
		 * dead-end condition EXTENDED to the second class of un-dischargeable
		 * obligation: a host-verification obligation whose condition the HOST
		 * cannot adjudicate.
		 */
		readonly allOutstandingUndischargeable: boolean
		readonly blockedItemIds: readonly string[]
		readonly blockedPrerequisites: readonly string[]
		readonly unadjudicableItemIds: readonly string[]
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
 *   5. EVERY outstanding obligation is UN-DISCHARGEABLE BY THE MODEL — none of
 *      them is something the model could still discharge.
 *
 * Everything else admits, so an ordinary working session is never terminated.
 *
 * ACT-CLINEMM-TWL-VERIFICATION-LIVENESS-01 (W1) — THE SECOND CLASS
 * ---------------------------------------------------------------
 * Condition 5 USED TO MEAN "every outstanding obligation is BLOCKED". That is
 * only ONE class of un-dischargeable obligation. The other class is a
 * host-verification obligation whose condition the HOST cannot adjudicate: the
 * model has no operation that can discharge it either (an attestation is
 * refused for a host-verification requirement — `HostVerificationRequired`),
 * so re-prompting it was a LOOP (the live incident
 * `manual-incident-mxcvt9bj-1-mzv1vk`).
 *
 * The two classes are now admitted TOGETHER, under the ONE property that
 * matters: the model cannot discharge the obligation. The INCUMBENT blocked
 * class is UNCHANGED — `allOutstandingBlocked` still means exactly what it
 * meant — and the new class is admitted only from the host's own settled
 * negative receipts.
 */
export function decideCompletionHoldDeadEnd(input: TWLCompletionHoldDeadEndInput): TWLCompletionHoldDeadEndDecision {
	if (!resolveCompletionHoldDeadEndPolicy().enabled) return { terminate: false, reason: "policy_disabled" }
	if (input.hold === undefined) return { terminate: false, reason: "completion_not_held" }
	const deadEnd = input.deadEnd
	if (deadEnd === null) return { terminate: false, reason: "state_unknown" }
	if (!deadEnd.outstanding) return { terminate: false, reason: "nothing_outstanding" }
	if (!deadEnd.allOutstandingUndischargeable) return { terminate: false, reason: "model_can_continue" }
	// ACT-CLINEMM-TWL-VERIFICATION-LIVENESS-01-CORRECTION-01 (W1) — THE
	// CAUSAL ITEM IDENTITY IS RETAINED IN THE TERMINATION EVIDENCE.
	//
	// The incumbent reason format names the BLOCKED obligations that
	// established the dead end and the prerequisites they wait on. When the
	// dead end is established by the SECOND class — an obligation whose
	// condition the host cannot adjudicate — there are no blocked items and no
	// prerequisites, so the incumbent format produced an EMPTY reason
	// (`twl_completion_hold_dead_end::`). That reason named no CAUSE: it did
	// not identify WHICH obligation could not be discharged.
	//
	// The reason now names the un-adjudicable obligations too, in the SAME
	// two-field format and under the SAME prefix. The INCUMBENT blocked class
	// is UNCHANGED: for a purely blocked dead end the reason is byte-identical
	// to what it always was.
	const causalItemIds =
		deadEnd.blockedItemIds.length > 0
			? deadEnd.blockedItemIds
			: [...new Set([...deadEnd.blockedItemIds, ...deadEnd.unadjudicableItemIds])]
	return {
		terminate: true,
		reason: `${TWL_COMPLETION_HOLD_DEAD_END_PREFIX}${causalItemIds.join(",")}:${deadEnd.blockedPrerequisites.join(",")}`,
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

/**
 * ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01-CORRECTION-01 (W1) — THE
 * TERMINATION DECISION AT THE COMPLETION-REJECTION POINT.
 *
 * The runtime consults the completion gate at the EXACT moment it decides
 * whether the run may complete. By that point the assistant message has
 * already been recorded in the runtime transcript, so a termination decided
 * here RETAINS the model's final partial report.
 *
 * Returns `undefined` when the run must CONTINUE — the ordinary case, and the
 * case where the policy is disabled, the ledger does not hold completion, or
 * the dead end is not established.
 */
export async function decideCompletionHoldDeadEndTermination(
	sessionId: string | undefined,
): Promise<{ readonly terminate: true; readonly reason: string } | undefined> {
	if (!resolveCompletionHoldDeadEndPolicy().enabled) return undefined
	try {
		// The DEAD END is only established when the ledger really holds
		// completion — an ACTUAL completion rejection is in question. A ledger
		// that does NOT hold completion is not in a dead end: it is simply
		// still working.
		const hold = await taskWorkLedgerCompletionHold(sessionId)
		const decision = decideCompletionHoldDeadEnd({
			hold,
			deadEnd: observeCompletionHoldDeadEnd(sessionId),
		})
		if (!decision.terminate) return undefined
		return { terminate: true, reason: decision.reason }
	} catch {
		// An unreadable ledger is NOT an established dead end.
		return undefined
	}
}

/**
 * ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01-CORRECTION-01 (W1) — THE SEAM
 * MATRIX.
 *
 * The termination must be bound to an ACTUAL COMPLETION REJECTION while the
 * model's FINAL PARTIAL REPORT survives. Every candidate seam was observed
 * against the REAL runtime:
 *
 *   - `beforeModel` — fires on EVERY turn, but BEFORE dispatch. A refusal
 *     there means the model's final partial report is NEVER PRODUCED
 *     (`partialCompletionAttempts` was `0`).
 *   - `afterModel` — fires after the model produced its message, but BEFORE
 *     `recordAssistantMessage` pushes it into the transcript
 *     (agent-runtime.ts:7417 versus :4857 -> :6455). The report is produced
 *     but the aborted result carries an EMPTY transcript.
 *   - `beforeTool` — fires AFTER `recordAssistantMessage`, so the message IS
 *     retained, but it is only consulted when the model issues a tool call,
 *     and the final partial turn is TEXT-ONLY. A runtime logger sink
 *     captured the run exhausting `maxIterations` with the dead end never
 *     observed.
 *   - the runtime's COMPLETION GATE — consulted at the EXACT moment the
 *     runtime decides whether the run may complete (agent-runtime.ts:5004 and
 *     :5123), which is AFTER the assistant message was recorded. It is the
 *     only seam that is BOTH reached on a text-only final turn AND reached
 *     with the partial report retained.
 *
 * The termination therefore travels through the completion gate's own return
 * value as a TERMINATING decision, consumed by the runtime at that rejection
 * point.
 */
export interface TWLCompletionHoldDeadEndTermination {
	readonly terminate: true
	readonly reason: string
}
