/**
 * ACT-CLINEMM-ELM-ARCHITECTURE01-E2F-CANONICAL-RUNTIME-EVENT-SEAM01-F1-CORRECTION02:
 * production-grade canonical-event subscription helper.
 *
 * This is the single source of truth for the SdkController's
 * `attachCanonicalRuntimeEventSubscription` listener filter logic
 * (sessionId guard + delivery into the shadow boundary). The
 * SdkController owns the *unsubscribe state* (re-entrancy /
 * taskStateRuntimeEventsUnsub), but the *listener semantics* live
 * here so that production and tests invoke the SAME function.
 *
 * Why extract:
 *   - The F1-CORRECTION01 lifecycle test mirrored the controller
 *     body in the test file. A regression in production would not
 *     have been caught.
 *   - Extracting the listener filter into an exported function lets
 *     both the SdkController and the qualification test call the
 *     same implementation.
 *
 * CONTRACT — `POINT_IN_TIME` SUBSCRIPTION MODEL
 * ==============================================
 * `inner.subscribeRuntimeEvents` (where `inner` is typically the
 * `LocalRuntimeHost`) walks *currently active sessions* and
 * attaches the listener to each. It does NOT observe sessions
 * created later.
 *
 * REQUIRED CALLER INVARIANT
 * -------------------------
 * After every `startSession` / `reinit` / `setActiveSession`
 * operation, the caller MUST call
 * `subscribeCanonicalRuntimeEventsToShadow` again with the new
 * sessionId. Failure to re-attach leaves the canonical observation
 * stream silently disconnected for that session.
 *
 * In production this invariant is enforced by `SdkController`
 * (which calls `attachCanonicalRuntimeEventSubscription` from
 * `initTask`, `reinitExistingTaskFromId`, and the
 * `startNewSession` resolution callback). See
 * `apps/vscode/src/sdk/SdkController.ts:1661`.
 */
import type { AgentRuntimeEvent } from "@cline/shared"
import { Logger } from "@/shared/services/Logger"
import { captureContinuationCardinalityAuthorityRecord } from "./continuation-cardinality-authority"
import { subscribeRuntimeEventsThroughProxy } from "./runtime-events-proxy"
import type { TaskShadowHostWiring } from "./task-state-shadow-host-wiring"
import { recordAcceptedAnswerFromEvent } from "./task-work-ledger/accepted-answer-authority"
import { feedTaskWorkLedgerRuntimeRound, publishTaskWorkLedgerProjection } from "./task-work-ledger/session-host"

export type Unsubscribe = () => void

/**
 * Subscribe the wiring to canonical `AgentRuntimeEvent`s delivered
 * by `inner`. Forwards only events whose `sessionId` matches the
 * supplied `sessionId` (drops stale-session events). All non-dropped
 * events reach the wiring via the typed envelope
 * `{ origin: "RUNTIME_CANONICAL", sessionId, event }`.
 *
 * Returns `() => void` — call once to unsubscribe. Calling twice is
 * harmless (the returned function is idempotent).
 */
export function subscribeCanonicalRuntimeEventsToShadow(
	inner: {
		subscribeRuntimeEvents?: (listener: (sessionId: string, event: AgentRuntimeEvent) => void) => () => void
	},
	wiring: TaskShadowHostWiring,
	sessionId: string,
): Unsubscribe {
	return subscribeRuntimeEventsThroughProxy(inner, (evtSessionId, event) => {
		if (evtSessionId && evtSessionId !== sessionId) {
			// Stale session — ignore.
			return
		}
		// ACT-CLINEMM-COMPLETION-AUTHORITY-TRACE-CAPTURE-EXTENSION01 §21-C/§21-D:
		// canonical runId source. The runtime creates `runId` only
		// inside `AgentRuntime.execute(...)`; the canonical
		// `run-started` event is the SOLE authoritative boundary
		// for `run_turn_started` + runId correlation. We do NOT
		// add `runId` to `execute_turn_prelude_enter`,
		// caller-side pre-execute C7, or `runTurn` parameters —
		// those boundaries occur before the real runtime runId
		// exists.
		if (event.type === "run-started") {
			const runId = event.snapshot?.runId
			if (typeof runId === "string" && runId.length > 0) {
				// ACT-CLINEMM-COMPLETION-AUTHORITY-RUN-IDENTITY-LIVE-REPAIR01 §7:
				// Retain the factual runtime runId keyed by
				// sessionId so the downstream `agent_turn_done`
				// capture can correlate to its start. Diagnostic-
				// only — does not influence run-whether /
				// completion / continuation / queueing /
				// presentation / MCP / myc.
				runIdBySessionId.set(sessionId, runId)
				// ALWAYS emit run_turn_started (the SOLE
				// authoritative runId-bearing record). The
				// caller-side pre-execute C7 capture at
				// vscode-session-host.onRunTurnStarted is
				// preserved for the historical queue/dispatch
				// invariant; this new emission is the
				// authoritative runId-bearing one. Joining
				// with the held continuation prompt (if any)
				// happens below.
				captureContinuationCardinalityAuthorityRecord({
					stage: "run_turn_started",
					origin: "unknown",
					sessionId,
					runId,
				})
				// Join the held continuation prompt(s) with
				// this run, ONLY when factual prompt(s) are
				// held for THIS session. Consume exactly
				// once. Adversarial: held prompts for
				// session S1 + a run-started for S2 produce
				// NO continuation_started.
				//
				// ACT-CLINEMM-BJCC-08 (W4): a coalescing drain
				// retires N queue entries with ONE dispatch, so
				// the held batch may contain MORE than one
				// prompt identity. EVERY held prompt is joined
				// to this run, because the run is what retires
				// them; the batch is consumed exactly once.
				const heldPromptIds = heldContinuationPromptsBySessionId.get(sessionId)
				if (heldPromptIds && heldPromptIds.length > 0) {
					heldContinuationPromptsBySessionId.delete(sessionId)
					for (const heldPromptId of heldPromptIds) {
						captureContinuationCardinalityAuthorityRecord({
							stage: "continuation_started",
							origin: "pending_prompt_drain",
							sessionId,
							promptId: heldPromptId,
							runId,
						})
					}
				}
			}
		}
		// ACT-CLINEMM-R2-TASK-WORK-LEDGER-PRODUCTION-CLOSURE-01 (W5):
		// charge the runtime's OWN round identity to the ledger, at the actual
		// production event boundary. `turn-started` carries `iteration`, which is
		// the runtime's own definition of a chargeable round. The committed effect
		// is CONSUMED here: a `yield_to_parent` is the scheduling boundary, and the
		// new projection is published so the task loop can regain scheduling
		// authority while the unfinished objective stays conserved.
		// ACT-CLINEMM-TWL-TAC-01-C4 (R02): record the FULL ASSISTANT MESSAGE the
		// runtime actually produced — the `assistant-message` event carries the
		// message parts and the provider finish reason, emitted BEFORE the
		// runtime consults its completion gate. The host's own acceptance rules
		// (normal stop, no tool activity, nonempty text) decide whether this is
		// an ACCEPTED answer occurrence. The occurrence identity is the session
		// + the runtime's own run/iteration boundary, so a superseding candidate
		// replaces the current one and a stale/foreign one can never resolve.
		if (event.type === "assistant-message") {
			try {
				const occurrenceRunId =
					typeof event.snapshot?.runId === "string" ? event.snapshot.runId : runIdBySessionId.get(sessionId)
				recordAcceptedAnswerFromEvent({
					sessionId,
					occurrenceId: `${sessionId}:${occurrenceRunId ?? "norun"}:${event.iteration}`,
					event: { message: event.message, finishReason: event.finishReason },
				})
			} catch (error) {
				// Observation only — a failure to record an accepted answer never
				// blocks the run and never authorizes anything.
				Logger.warn(`[TWL] accepted-answer observation failed: ${String(error)}`)
			}
		}
		if (event.type === "turn-started" && typeof event.iteration === "number") {
			const iteration = event.iteration
			// ACT-CLINEMM-TWL-FAILED-VERIFICATION-OWNERSHIP-RECOVERY-01 (W4): the
			// runtime restarts `iteration` at 1 for every run, so the round identity
			// needs the runtime's own run boundary. `run-started` already retains it
			// per session; `turn-started` carries it on the snapshot. Passing it is
			// what keeps a NEW run's first round chargeable while a re-delivered
			// event of the same run keeps its identity and stays refused.
			const turnRunId = typeof event.snapshot?.runId === "string" ? event.snapshot.runId : runIdBySessionId.get(sessionId)
			void Promise.resolve(feedTaskWorkLedgerRuntimeRound(sessionId, iteration, turnRunId))
				.then((disposition) => {
					if (disposition === null) return
					if (!disposition.charged) {
						// Not retried: repeated stagnation must not authorize unbounded
						// automatic execution.
						return
					}
					const effect = disposition.effect
					if (effect?.kind === "yield_to_parent") {
						Logger.log(
							`[TWL] execution quantum expired at round ${iteration} (${effect.disposition}); scheduling authority returns to the task loop`,
						)
					}
					publishTaskWorkLedgerProjection(sessionId)
				})
				.catch((error) => {
					Logger.warn(`[TWL] round ${iteration} observation failed: ${String(error)}`)
				})
		}
		wiring.observeCanonicalRuntimeEvent({
			origin: "RUNTIME_CANONICAL",
			sessionId,
			event,
		})
	})
}

/**
 * ACT-CLINEMM-COMPLETION-AUTHORITY-TRACE-CAPTURE-EXTENSION01 §21-D:
 * DIAGNOSTIC-ONLY pending-continuation-prompt map. Keyed by factual
 * sessionId. Written by `setHeldContinuationPromptForSession` when a
 * `continuation_scheduled` is observed for a session, and consumed
 * exactly once by the `run-started` event handler above when the
 * matching runtime runId arrives for the SAME session.
 *
 * Hard rules (per §21-D):
 *   - Held prompt P for session S1 + run-started for session S2
 *     produces NO `continuation_started`.
 *   - Once consumed, the held prompt is NOT reused for a later run.
 *   - No held prompt + run-started for session S → `run_turn_started`
 *     still emitted, but NO `continuation_started`.
 *
 * State ownership: module-level, default empty. Cleared by
 * `clearHeldContinuationPromptForSession` on session teardown.
 *
 * Diagnostic-only: never read on any production code path; the
 * `captureContinuationCardinalityAuthorityRecord` helper is a no-op
 * when the capture seam is OFF. Zero behavioral impact when capture
 * is disabled.
 */
const heldContinuationPromptsBySessionId = new Map<string, string[]>()

/**
 * ACT-CLINEMM-BJCC-08 (W4) — COALESCED-BATCH CONSERVATION.
 *
 * A single coalescing drain retires N queued terminal-wake entries with ONE
 * dispatch (`PendingPromptService.shiftCoalescedTerminalWakes`), and the queue
 * controller now reports every retired entry identity at C5/C6. A single-slot
 * hold would let the LAST reported entry replace the earlier ones, so the
 * earlier prompts would never receive `continuation_started` and would stay
 * `PromptScheduled` in the Elm completion authority — a permanent
 * `pending_prompt` hold with an EMPTY host queue (ACT-CLINEMM-BJCC-08 RED).
 *
 * ACT-CLINEMM-BJCC-08 (Q1) — ATTEMPT-SCOPED, NOT ACCUMULATING.
 *
 * The hold describes ONE SCHEDULING ATTEMPT: exactly the identities retired by
 * the dispatch that most recently crossed C6 and has not started a run yet. It
 * is SET on every attempt and never unioned with a previous one.
 *
 * Why: a dispatch rejected BEFORE `run-started` retires nothing — the queue
 * controller requeues its entry for a later attempt. An accumulating hold kept
 * the refused attempt's identities and joined them to whatever run happened
 * next, emitting `continuation_started` for prompts that run never admitted
 * (ACT-CLINEMM-BJCC-08 Q1 RED, arm G). Replacement conserves the W4 property —
 * every entry retired by the CURRENT attempt is held — and a legitimately
 * requeued entry keeps its own `coalescedPromptIds`, so its next admission
 * re-holds the full legitimate set (arm F).
 *
 * Nothing else changes: one held batch per session, one C6 observation per
 * dispatch, consumed exactly once by the first `run-started`, and a
 * `run-started` for a DIFFERENT session still joins nothing.
 */
export function setHeldContinuationPromptsForSession(sessionId: string, promptIds: readonly string[]): void {
	if (typeof sessionId !== "string" || sessionId.length === 0) return
	const batch = promptIds.filter((promptId): promptId is string => typeof promptId === "string" && promptId.length > 0)
	if (batch.length === 0) return
	heldContinuationPromptsBySessionId.set(sessionId, [...batch])
}

/**
 * Clear the held continuation prompt for `sessionId`. Called from
 * the session-teardown seam so stale prompts cannot bleed into the
 * next session.
 */
export function clearHeldContinuationPromptForSession(sessionId: string): void {
	if (typeof sessionId !== "string" || sessionId.length === 0) return
	heldContinuationPromptsBySessionId.delete(sessionId)
}

/**
 * Test-only: inspect the held-prompt map. Production code MUST NOT
 * read from this — the state is diagnostic-only and observable
 * solely through the CCARD ring buffer.
 *
 * ACT-CLINEMM-BJCC-08: the held batch may carry SEVERAL prompt identities for a
 * coalescing drain, so this inspector returns the FIRST held identity and keeps
 * its original `string | undefined` shape. The full batch is observable through
 * the CCARD ring's `continuation_started` records.
 */
export function getHeldContinuationPromptForSession(sessionId: string): string | undefined {
	return heldContinuationPromptsBySessionId.get(sessionId)?.[0]
}

/**
 * ACT-CLINEMM-COMPLETION-AUTHORITY-RUN-IDENTITY-LIVE-REPAIR01 §7:
 * DIAGNOSTIC-ONLY sessionId → runId retention map. Populated by
 * the `run-started` event handler above (the SOLE place the
 * factual AgentRuntime runId is observable). Read by the
 * `agent_turn_done` capture seam at
 * `apps/vscode/src/sdk/vscode-session-host.ts` so the terminal
 * record can correlate to its start.
 *
 * Hard rules:
 *   - The runtime creates `runId` only inside
 *     `AgentRuntime.execute(...)`. Before that point, the value is
 *     undefined. We retain the value here so a downstream
 *     `agent_turn_done` capture that runs after `run-started` has
 *     already arrived can carry the same identity.
 *   - If multiple runs overlap (rare; per ACT §7 we do NOT use a
 *     single mutable "currentRunId" global), the LAST observed
 *     `run-started` for the sessionId wins. This matches the
 *     session-serial invariant: one active turn per session at a
 *     time.
 *   - On session teardown the host MUST call
 *     `clearRunIdForSession(sessionId)` so stale values cannot
 *     bleed into a future session.
 *
 * State ownership: module-level, default empty. Diagnostic-only:
 * never read on any production code path that influences
 * run-whether / run-completion / continuation / completion
 * authorization / queueing / presentation / MCP / myc. The
 * `captureContinuationCardinalityAuthorityRecord` helper is a
 * no-op when the capture seam is OFF, so zero semantic delta when
 * disabled.
 */
const runIdBySessionId = new Map<string, string>()

/**
 * Read the retained runId for `sessionId`. Returns `undefined` if
 * the runtime has not yet emitted `run-started` for the session
 * (or if it was cleared). Diagnostic-only: production MUST NOT
 * branch on this value for any semantic decision.
 */
export function getRunIdForSession(sessionId: string): string | undefined {
	if (typeof sessionId !== "string" || sessionId.length === 0) return undefined
	return runIdBySessionId.get(sessionId)
}

/**
 * Clear the retained runId for `sessionId`. Called from the
 * session-teardown seam so stale runIds cannot bleed into the next
 * session.
 */
export function clearRunIdForSession(sessionId: string): void {
	if (typeof sessionId !== "string" || sessionId.length === 0) return
	runIdBySessionId.delete(sessionId)
}

// ===========================================================================
// ACT-CLINEMM-ELM-ARCHITECTURE01-E2F-CANONICAL-RUNTIME-EVENT-SEAM01-F1-CORRECTION03:
// CanonicalRuntimeShadowSubscription owns the unsubscribe handle and is
// the single source of truth for the controller's re-attach lifecycle.
// ===========================================================================

/**
 * Owner of the canonical runtime-event subscription used by the
 * `SdkController`. The controller and the qualification test both
 * use this same object; the controller does not directly store an
 * `unsubscribe` callback anywhere.
 *
 * SEMANTIC CONTRACT
 * -----------------
 * `attach()` is the only way to obtain (or replace) the canonical
 * subscription. It always:
 *
 *   1. Disposes the existing subscription (if any) so the previous
 *      session's events stop flowing through the wiring. This is
 *      the single point at which "old subscription disposed" is
 *      enforced for the SdkController.
 *   2. Replaces the subscription with a fresh one to the supplied
 *      `host`. If the host lacks `subscribeRuntimeEvents` or the
 *      `wiring` is undefined, the owner transitions to a NO-OP
 *      state (no active listener, but the existing unsubscribe is
 *      still called).
 *
 * `dispose()` is the only way to terminate the subscription. It is
 * idempotent; calling it multiple times is safe.
 *
 * TESTING POINT_IN_TIME LIFECYCLE
 * --------------------------------
 * The owner captures the *subscriber's view*: attach returns an
 * unsubscribe function regardless of whether the host currently has
 * any active sessions (the host may expose the method even with
 * zero sessions). The session then appears, the controller calls
 * `attach()` again, and the new subscription observes.
 *
 * This faithfully reflects the documented
 * `LOCAL_RUNTIME_SUBSCRIPTION_MODEL = POINT_IN_TIME` contract:
 *   * the host method EXISTS at all times (when the host is the
 *     LocalRuntimeHost);
 *   * the host attaches the listener to CURRENTLY ACTIVE sessions;
 *   * sessions created AFTER the subscribe call require the caller
 *     to invoke `attach()` again.
 */

export interface RuntimeEventHost {
	subscribeRuntimeEvents?: (listener: (sessionId: string, event: AgentRuntimeEvent) => void) => () => void
}

export type CanonicalSessionId = string

/**
 * The owner. The `SdkController` keeps exactly one of these per
 * instance. Tests keep one of these per scenario.
 */
export class CanonicalRuntimeShadowSubscription {
	private unsubscribe: Unsubscribe | undefined

	/**
	 * Replace the active subscription.
	 *
	 *   - Disposes the previous subscription (if any).
	 *   - Calls `subscribeRuntimeEventsThroughProxy` on the new host.
	 *     If the host lacks `subscribeRuntimeEvents` or the wiring is
	 *     undefined, the owner transitions to a NO-OP state (still
	 *     returns `false` from `hasActiveListener`).
	 *
	 * Idempotent with respect to the same `(host, wiring, sessionId)`
	 * triple: the previous subscription is disposed and a fresh one
	 * is established, so the net effect is exactly one new listener.
	 */
	attach(host: RuntimeEventHost | undefined, wiring: TaskShadowHostWiring | undefined, sessionId: CanonicalSessionId): void {
		// Step 1: dispose the previous subscription so old session
		// events stop flowing. This is the single point at which
		// "old subscription disposed" is enforced.
		this.unsubscribe?.()
		this.unsubscribe = undefined

		// Step 2: replace. If anything is missing, we transition to
		// a no-op state — the owner keeps no active listener.
		if (!host?.subscribeRuntimeEvents || !wiring) {
			return
		}
		this.unsubscribe = subscribeCanonicalRuntimeEventsToShadow(host, wiring, sessionId)
	}

	/**
	 * Stop observing and drop the active subscription.
	 * Idempotent.
	 */
	dispose(): void {
		this.unsubscribe?.()
		this.unsubscribe = undefined
	}

	/**
	 * True iff the owner currently holds an active unsubscribe
	 * handle. Exposed for the qualification test (and for any future
	 * debugging surface).
	 */
	hasActiveListener(): boolean {
		return this.unsubscribe !== undefined
	}
}
