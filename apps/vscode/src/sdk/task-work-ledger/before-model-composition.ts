/**
 * ACT-CLINEMM-TWL-LIVE-REQUEST-DELIVERY-DISCRIMINATOR-01 (W4 — bounded repair).
 *
 * The single authority that composes the task-work ledger's model-visible
 * contributions onto a production hook bag's `beforeModel`.
 *
 * WHY THIS MODULE EXISTS
 * ----------------------
 * The ledger has two model-facing contributions and they are DIFFERENT things:
 *
 *   - the SCHEDULING NOTICE describes an ownership TRANSITION and is emitted at
 *     most once per committed transition;
 *   - the ACTIVE OBJECTIVE instruction is the projection of the item that owns
 *     the quantum NOW, and it must reach EVERY ordinary round.
 *
 * Before this module the composition lived inline inside
 * `buildSessionConfig`, and `SdkSessionConfigBuilder.build` — the seam the
 * ORDINARY fresh task actually passes through — REPLACED `config.hooks` with a
 * freshly constructed incumbent bag. The composed hook was therefore never the
 * hook the runtime invoked, and the instruction had no production consumer:
 * the live session ran with the incumbent 355-byte operator checkpoint and no
 * statement of the assigned scope.
 *
 * The composition is applied to whatever bag is finally effective, exactly
 * once, at each of the two configuration seams. `composeTaskWorkLedgerBeforeModel`
 * is IDEMPOTENT so a second application can never double-inject the instruction
 * or consume the scheduling notice twice.
 *
 * CONSERVATION
 * ------------
 *   - the incumbent bag's result is the BASE (`control`): its messages,
 *     options and any incumbent request rewrite are preserved;
 *   - the contributions are bounded APPENDS at the end of the message list, so
 *     the cached prefix is untouched;
 *   - nothing is returned when the ledger contributes nothing (TWL disabled, no
 *     ledger attached, ownerless / suspended / terminal disposition), so an
 *     ordinary request stays byte-identical;
 *   - a throwing renderer degrades to the incumbent result, never to a broken
 *     request.
 */

import type { AgentBeforeModelContext, AgentRuntimeHooks } from "@cline/shared"
import { Logger } from "@shared/services/Logger"
import {
	decideCompletionHoldDeadEnd,
	observeCompletionHoldDeadEnd,
	resolveCompletionHoldDeadEndPolicy,
} from "./completion-hold-dead-end"
import {
	decideControlPlaneBound,
	observeControlPlaneBoundExhaustion,
	resolveControlPlaneBoundPolicy,
} from "./control-plane-bound"
import { buildTWLInjectedMessages } from "./request-instruction"
import {
	awaitTaskWorkLedgerRoundCharge,
	consumeTaskWorkLedgerSchedulingNotice,
	taskWorkLedgerActiveObjectiveInstruction,
	taskWorkLedgerCompletionHold,
} from "./session-host"

type ComposableHookBag = AgentRuntimeHooks & {
	/** Marks a bag this module has already composed, making composition idempotent. */
	readonly taskWorkLedgerBeforeModelComposed?: true
}

/**
 * Compose the task-work ledger contributions onto `hooks`.
 *
 * Returns `hooks` unchanged when it is falsy or already composed.
 */
export function composeTaskWorkLedgerBeforeModel<T extends AgentRuntimeHooks | undefined>(hooks: T): T {
	if (!hooks) return hooks
	if ((hooks as ComposableHookBag).taskWorkLedgerBeforeModelComposed === true) return hooks

	const baseBeforeModel = hooks.beforeModel
	const composed: ComposableHookBag = {
		...hooks,
		beforeModel: async (context: AgentBeforeModelContext) => {
			const control = await baseBeforeModel?.(context)
			try {
				const sessionId = context.snapshot.sessionId
				// ACT-CLINEMM-TWL-CONTROL-PLANE-BOUND-01.
				//
				// The control-plane bound is evaluated at the REAL model-request
				// preparation boundary, which is the only production point at
				// which a request can still be refused before the provider is
				// dispatched. The decision is CONSUMED through the EXISTING
				// `AgentBeforeModelResult.stop` authority, which the runtime
				// turns into a `ControlledStopError` before dispatch.
				//
				// DEFAULT OFF, AND THE DEFAULT PATH IS BYTE-IDENTICAL: with the
				// policy disabled this whole block is SKIPPED — no observation,
				// no await, no decision and no request change. Nothing in the
				// ordinary path is touched by CPB01 existing at all.
				//
				// A denial is truthful and TERMINAL for the run — it is NOT a
				// completion, NOT a user handoff and NOT an authorization to
				// resume: the outstanding obligations simply remain outstanding.
				if (resolveControlPlaneBoundPolicy().enabled) {
					// Settle the CURRENT turn's pending round charge FIRST, so
					// the decision is made on AUTHORITATIVE committed state
					// rather than on a request-time observation. The round feed
					// stays fire-and-forget by design; only this READ-ONLY
					// await is added, and it is the same discipline the
					// scheduling notice already uses.
					await awaitTaskWorkLedgerRoundCharge(sessionId)
					const bound = decideControlPlaneBound({
						sessionId,
						exhaustion: observeControlPlaneBoundExhaustion(sessionId),
					})
					if (!bound.admit) {
						// ACT-CLINEMM-TWL-CONTROL-PLANE-BOUND-01-CORRECTION-01 (W2.1) —
						// STOP PRECEDENCE. An earlier control result that already
						// authorizes a stop is AUTHORITATIVE: its reason names the
						// decision that actually stopped the run, and the control-plane
						// bound must neither replace the stop nor its reason. The
						// existing result is therefore PRESERVED verbatim rather than
						// reconstructed.
						if (control?.stop === true) return control
						Logger.log(`[TWL] control-plane bound: refusing a scheduling model invocation (${bound.reason})`)
						return { ...control, stop: true, reason: bound.reason }
					}
				}

				// ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01 (W2) — THE TRUTHFUL
				// TERMINATION AT A COMPLETION-HOLD DEAD END.
				//
				// The completion hold is delivered as a runtime reminder and the
				// loop CONTINUES. When EVERY outstanding obligation is BLOCKED,
				// that re-prompt is a LOOP: the model has no authorized next
				// action that could discharge a blocked obligation (its tool
				// surface has no `unblock`, and an attestation can never answer a
				// blocked obligation), so every iteration produces another
				// truthful partial completion and another ACTUAL model
				// invocation, forever.
				//
				// The repair reuses the EXISTING runtime control authority —
				// `AgentBeforeModelResult.stop`, the same authority the
				// control-plane bound above uses. The runtime turns it into a
				// `ControlledStopError`, which is a TRUTHFUL TERMINATION:
				// `status: "aborted"`, NOT a completion.
				//
				// WHAT IT DOES NOT DO:
				//   - it never completes, verifies, attests or withdraws anything;
				//     the outstanding obligations REMAIN OUTSTANDING and BLOCKED;
				//   - it never fabricates verification;
				//   - it never claims "Your turn" or any user handoff;
				//   - it never resumes a run or dispatches a successor;
				//   - it never uses the completion report as a substitute for
				//     terminating execution — it IS the termination.
				//
				// CONSERVATION: an existing control result that already
				// authorizes a stop is AUTHORITATIVE and is preserved verbatim,
				// exactly as the control-plane bound does above.
				//
				// DEFAULT OFF, AND THE DEFAULT PATH IS BYTE-IDENTICAL: with the
				// policy disabled this whole block is SKIPPED — no observation,
				// no await, no decision and no request change.
				if (resolveCompletionHoldDeadEndPolicy().enabled) {
					await awaitTaskWorkLedgerRoundCharge(sessionId)
					// The DEAD END is only established when the ledger really
					// holds completion. A ledger that does NOT hold completion
					// is not in a dead end — it is simply still working.
					const hold = await taskWorkLedgerCompletionHold(sessionId)
					const decision = decideCompletionHoldDeadEnd({
						hold,
						deadEnd: observeCompletionHoldDeadEnd(sessionId),
					})
					if (decision.terminate) {
						Logger.log(`[TWL] completion hold dead end: terminating the run truthfully (${decision.reason})`)
						if (control?.stop === true) return control
						return { ...control, stop: true, reason: decision.reason }
					}
				}
				// The notice describes an OWNERSHIP TRANSITION (at most once per
				// committed transition). The ACTIVE OBJECTIVE instruction states
				// what the model is executing for EVERY ordinary round. Both are
				// bounded appends, so the cached prefix is preserved.
				const notice = await consumeTaskWorkLedgerSchedulingNotice(sessionId)
				const activeObjective = taskWorkLedgerActiveObjectiveInstruction(sessionId)
				const injected = buildTWLInjectedMessages(
					sessionId ?? "session",
					[
						...(notice ? [{ kind: "scheduling" as const, text: notice }] : []),
						...(activeObjective ? [{ kind: "active-objective" as const, text: activeObjective }] : []),
					],
					Date.now(),
				)
				if (injected.length === 0) return control
				const messages = control?.messages ?? context.request.messages
				return {
					...control,
					messages: [...messages, ...injected],
				}
			} catch (error) {
				// Never throw: a failing renderer must not break the request.
				Logger.warn("[TWL] beforeModel composition failed:", error)
				return control
			}
		},
		taskWorkLedgerBeforeModelComposed: true,
	}
	return composed as T
}
