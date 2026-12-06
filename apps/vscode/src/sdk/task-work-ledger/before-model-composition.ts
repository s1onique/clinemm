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
	decideControlPlaneBound,
	observeControlPlaneBoundExhaustion,
	resolveControlPlaneBoundPolicy,
} from "./control-plane-bound"
import {
	decideExternalDecisionQuiescence,
	observeExternalDecisionQuiescence,
	resolveExternalDecisionQuiescencePolicy,
} from "./external-decision-quiescence"
import { buildTWLInjectedMessages } from "./request-instruction"
import {
	awaitTaskWorkLedgerRoundCharge,
	consumeTaskWorkLedgerSchedulingNotice,
	taskWorkLedgerActiveObjectiveInstruction,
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

				// ACT-CLINEMM-TWL-EXTERNAL-BLOCKER-QUIESCENCE-01 (W3) — THE
				// EXTERNAL-DECISION QUIESCENCE PREDICATE.
				//
				// The control-plane bound above governs the OWNERSHIP episode:
				// it refuses a request once the bounded scheduling grace elapsed
				// and the ONE permitted host-owned continuation failed. It does
				// NOT answer a different question — "may another inference be
				// scheduled at all?".
				//
				// This block answers THAT question, at the SAME seam, from the
				// SAME committed state:
				//
				//   Authoritative external wait exists
				//   AND no independently authorized work is eligible
				//   AND no existing continuation requires execution
				//       => Do not schedule another model inference.
				//
				// The historical incident was exactly the missing case: every
				// outstanding obligation was blocked on an operator decision,
				// NO admissible successor existed, and the runtime nevertheless
				// scheduled another inference. The model then attempted
				// unauthorized progress, the work-plane admission authority
				// correctly denied it, and the runtime entered a controlled stop
				// the host translated into `resumable` (UI: `Paused`). The
				// denial was EXPECTED SAFETY; the CONTINUATION was the defect.
				//
				// DEFAULT OFF, AND THE DEFAULT PATH IS BYTE-IDENTICAL: with the
				// policy disabled this whole block is SKIPPED — no observation,
				// no decision and no request change.
				//
				// The refusal is CONSUMED through the EXISTING
				// `AgentBeforeModelResult.stop` authority, exactly like the
				// control-plane bound, so the runtime's own
				// `applyStopControl` produces the run's terminal outcome. It is
				// NOT a completion, NOT an approval, NOT an authorization to
				// resume and NOT a fabricated ledger transition: the
				// outstanding obligations simply remain outstanding until the
				// operator's decision arrives through the canonical path.
				//
				// STOP PRECEDENCE, identically to the control-plane bound: an
				// earlier control result that already authorizes a stop is
				// AUTHORITATIVE and is preserved verbatim.
				if (resolveExternalDecisionQuiescencePolicy().enabled) {
					const quiescence = decideExternalDecisionQuiescence(observeExternalDecisionQuiescence(sessionId))
					if (!quiescence.admit) {
						if (control?.stop === true) return control
						Logger.log(
							`[TWL] external-decision quiescence: refusing a scheduling model invocation (${quiescence.reason})`,
						)
						return { ...control, stop: true, reason: quiescence.reason }
					}
				}

				// ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01-CORRECTION-01 (W1) —
				// THE DEAD-END TERMINATION MOVED OFF THIS SEAM.
				//
				// The dead-end termination used to be evaluated HERE, in
				// `beforeModel`. The runtime invokes `beforeModel` BEFORE each
				// model request, so the sequence was: the model reports the
				// blocker, the runtime prepares the NEXT request, and this hook
				// observes an all-blocked ledger and refuses the request. The
				// refusal happened BEFORE the model's intended FINAL PARTIAL
				// REPORT could be produced, so the run was terminated with no
				// statement of what was done or what remained unresolved. The
				// W1 witness proved this executably (`partialCompletionAttempts`
				// was `0`).
				//
				// The termination is now BOUND TO AN ACTUAL COMPLETION
				// REJECTION at the `afterModel` seam — the post-model control
				// seam the runtime already consults AFTER the assistant message
				// has been created. There the partial report already exists and
				// is retained by the aborted result.
				//
				// The `beforeModel` seam keeps the control-plane bound, which
				// genuinely must be able to refuse a request BEFORE it is
				// dispatched.
				//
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
