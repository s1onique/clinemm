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
import { buildTWLInjectedMessages } from "./request-instruction"
import { consumeTaskWorkLedgerSchedulingNotice, taskWorkLedgerActiveObjectiveInstruction } from "./session-host"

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
