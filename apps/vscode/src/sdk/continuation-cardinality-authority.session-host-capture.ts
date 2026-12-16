/**
 * ACT-CLINEMM-COMPLETION-AUTHORITY-RUN-IDENTITY-LIVE-REPAIR01
 *
 * PRODUCTION-SEAM capture-object factory for
 * `VscodeSessionHost`. The returned `pendingPromptCapture`
 * object is passed verbatim to the `LocalRuntimeHost` constructor
 * at `apps/vscode/src/sdk/vscode-session-host.ts`. Tests import
 * this SAME factory so they exercise the SAME code path.
 *
 * Why extracted:
 *   Per ACT-CLINEMM-COMPLETION-AUTHORITY-TRACE-CAPTURE-EXTENSION01-
 *   CORRECTION01 reviewer P0 ("Wrong RED seam — synthetic adapter
 *   input presented as proof of production capture"), tests must
 *   not mirror production inline; they must invoke the SAME
 *   callbacks production invokes. This factory is the single
 *   source of truth for the six capture sites
 *   (`onEnqueue`, `onBeforeDrain`, `onBeforeDispatch`,
 *   `onRunTurnStarted`, `onAgentTurnDone`,
 *   `onExecuteTurnPreludeEnter`).
 *
 * Diagnostic-only: the returned object never influences
 * run-whether / run-completion / continuation / completion
 * authorization / queueing / presentation / MCP / myc. When the
 * CCARD seam is OFF, every callback is a complete no-op.
 */

import { setHeldContinuationPromptsForSession } from "./canonical-event-subscription"
import { captureContinuationCardinalityAuthorityRecord } from "./continuation-cardinality-authority"
import { recordAgentTurnDone, recordRunStart } from "./continuation-cardinality-authority.runtime-capture"

export function deriveOrigin(
	delivery: "queue" | "steer" | undefined,
	jobId?: string,
): "pending_prompt_drain" | "deferred_continuation" | "explicit_user" {
	if (delivery === "queue") return "pending_prompt_drain"
	if (delivery === "steer") return "deferred_continuation"
	if (jobId !== undefined) return "pending_prompt_drain"
	return "explicit_user"
}

/**
 * Build the production-shape `pendingPromptCapture` object. The
 * SAME object is passed to `LocalRuntimeHost` in production
 * (`vscode-session-host.ts`) and in tests (the
 * `completion-authority-run-identity-live-repair01.test.ts`
 * bridge test). Any change here changes BOTH surfaces.
 */
export function createProductionPendingPromptCapture(): {
	onEnqueue: (input: { sessionId: string; delivery: "queue" | "steer" | undefined; jobId?: string; promptId: string }) => void
	onBeforeDrain: (input: {
		sessionId: string
		delivery: "queue" | "steer" | undefined
		jobId?: string
		promptId: string
	}) => void
	onBeforeDispatch: (input: {
		sessionId: string
		delivery: "queue" | "steer" | undefined
		jobId?: string
		promptId: string
		/** ACT-CLINEMM-BJCC-08: present only for a multi-entry coalescing drain. */
		retiredPromptIds?: readonly string[]
	}) => void
	/**
	 * ACT-CLINEMM-BJCC-09 — QUEUE-ENTRY RETIREMENT.
	 *
	 * Fired when the host queue legitimately RETIRES an entry that never
	 * started a run. The completion authority is told so it can withdraw the
	 * scheduling authority of an attempt that never began; without it the
	 * identity stayed `PromptScheduled` forever and withheld the completed
	 * phase on `pending_prompt` with an EMPTY physical queue.
	 */
	onRetire: (input: { sessionId: string; delivery: "queue" | "steer" | undefined; jobId?: string; promptId: string }) => void
	onRunTurnStarted: (input: { sessionId: string; delivery: "queue" | "steer" | undefined; jobId?: string }) => void
	onAgentTurnDone: (input: {
		sessionId: string
		finishReason: string
		delivery: "queue" | "steer" | undefined
		jobId?: string
	}) => void
	onExecuteTurnPreludeEnter?: (input: { sessionId: string; delivery: "queue" | "steer" | undefined; jobId?: string }) => void
} {
	return {
		onEnqueue: (input) => {
			captureContinuationCardinalityAuthorityRecord({
				stage: "pending_prompt_enqueued",
				origin: deriveOrigin(input.delivery, input.jobId),
				sessionId: input.sessionId,
				promptId: input.promptId,
				...(input.jobId !== undefined ? { jobId: input.jobId } : {}),
			})
		},
		onBeforeDrain: (input) => {
			captureContinuationCardinalityAuthorityRecord({
				stage: "pending_prompt_dequeued",
				origin: deriveOrigin(input.delivery, input.jobId),
				sessionId: input.sessionId,
				promptId: input.promptId,
				...(input.jobId !== undefined ? { jobId: input.jobId } : {}),
			})
		},
		onBeforeDispatch: (input) => {
			captureContinuationCardinalityAuthorityRecord({
				stage: "continuation_scheduled",
				origin: deriveOrigin(input.delivery, input.jobId),
				sessionId: input.sessionId,
				promptId: input.promptId,
				...(input.jobId !== undefined ? { jobId: input.jobId } : {}),
			})
			// ACT-CLINEMM-BJCC-08 (W4) — COALESCED-BATCH RETIREMENT.
			//
			// ONE coalescing drain retires SEVERAL queue entries and dispatches
			// them as ONE turn, so EVERY retired entry is started by the run that
			// is about to begin. Holding only the aggregate entry left the other
			// entries un-joined, un-started and un-consumed in the completion
			// authority (`PromptQueued` forever) — a permanent `pending_prompt`
			// hold with an EMPTY host queue, which is the incident.
			//
			// The observation cardinality is unchanged (one
			// `continuation_scheduled` per drain); only the held batch carries the
			// full retired set, which the canonical `run-started` join then binds
			// to this run. A single-entry shift holds exactly its own id.
			//
			// ACT-CLINEMM-BJCC-08 (Q1) — the batch is SET, not accumulated: it
			// describes THIS scheduling attempt only. A dispatch refused before
			// `run-started` retires nothing (the controller requeues its entry),
			// so keeping its identities would join them to a later run that never
			// admitted them.
			setHeldContinuationPromptsForSession(input.sessionId, input.retiredPromptIds ?? [input.promptId])
		},
		onRunTurnStarted: (input) => {
			recordRunStart(input)
		},
		onRetire: (input) => {
			// ACT-CLINEMM-BJCC-09 — the queue-entry RETIREMENT fact.
			// The entry left the host queue without ever starting a run, so
			// the scheduling authority of the attempt that named it is
			// obsolete and must be withdrawn.
			captureContinuationCardinalityAuthorityRecord({
				stage: "pending_prompt_removed",
				origin: deriveOrigin(input.delivery, input.jobId),
				sessionId: input.sessionId,
				promptId: input.promptId,
				...(input.jobId !== undefined ? { jobId: input.jobId } : {}),
			})
		},
		onAgentTurnDone: (input) => {
			recordAgentTurnDone(input)
		},
		onExecuteTurnPreludeEnter: (input) => {
			captureContinuationCardinalityAuthorityRecord({
				stage: "execute_turn_prelude_enter",
				origin: deriveOrigin(input.delivery, input.jobId),
				sessionId: input.sessionId,
				...(input.jobId !== undefined ? { jobId: input.jobId } : {}),
			})
		},
	}
}
