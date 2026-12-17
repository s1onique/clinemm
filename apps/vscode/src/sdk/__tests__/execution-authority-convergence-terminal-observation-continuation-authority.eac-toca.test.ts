/**
 * ACT-CLINEMM-EAC-TERMINAL-OBSERVATION-AND-CONTINUATION-AUTHORITY-CONSERVATION-01
 * (EAC-TOCA) — W3 RED-B: STALE TERMINAL PHASE OVERWRITES AN ADMITTED SUCCESSOR.
 *
 * THE LIVE INCIDENT (manual-incident-mxrelx8j-1 / mxren8wb-2, 2026-12-17):
 *
 *   10:15:33.806  phase writer session-event-bcb-hold-resumable -> `resumable`
 *   10:15:33.832  phase writer session-event-pending-prompt-submitted -> `streaming`
 *                 (the BCB continuation is draining; a successor run is now
 *                  ADMITTED under the SAME epoch)
 *   10:15:33.861  phase writer session-event-bcb-blocked-stalled-no-progress
 *                 -> `error`  (streaming -> error)
 *   10:15:33.979+ successor run issues model requests AFTER error publication
 *
 * DEFECT B — AUTHORITY DIVERGENCE: a disposition that has LOST authority (the
 * evaluated episode's stalled verdict, decided before the successor was
 * admitted) overwrites the phase of an ADMITTED successor run, publishing an
 * actionable `error`/Retry UI while that successor executes.
 *
 * SOURCE HYPOTHESIS (sdk-session-event-coordinator.ts:5125-5137): the ownership
 * fence that guards the `stalled_no_progress` lifecycle write only refuses when
 * the committed phase is `resumable` AND not published by the BCB hold (the
 * operator-cancel case, DV-01). When the successor has advanced the committed
 * phase to `streaming` (writer session-event-pending-prompt-submitted), the
 * guard's `=== "resumable"` predicate is FALSE, so the stale verdict is NOT
 * refused and commits `streaming -> error` (L5277).
 *
 * WHAT IS EXERCISED (real production implementation, controlled dependencies):
 *   SdkSessionEventCoordinator.handleSessionEvent        (real translator)
 *   SdkSessionEventCoordinator.reevaluateDeferredCompletionBarrier
 *   SdkSessionEventCoordinator.applyBlockedCompletionContinuationOutcome
 *     -> the REAL TurnStateTracker via the production `setTurnPhase` option
 */

import { type CoreSessionEvent } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	getCompletionContinuationUpstreamCounters,
	resetCompletionContinuationUpstreamForTests,
} from "../completion-continuation-upstream-runtime"
import { applyCompletionContinuationUpstreamDiagnosticProfile } from "../dogfood-diagnostic-profile"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import type { SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { SdkSessionEventCoordinator } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalSettingsKey: () => "default",
			getGlobalStateKey: () => undefined,
			setGlobalState: vi.fn(),
		}),
	},
}))

vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: { captureTerminalUserIntervention: () => {}, captureTerminalExecution: () => {} },
}))

interface CapturedEnqueueIdentity {
	readonly sessionId: string
	readonly taskId: string | undefined
	readonly enqueueEpoch: number
	/** ACT-CLINEMM-EAC-TOCA-C1 — causal successor-admission generation. */
	readonly successorAdmissionGeneration?: number
}

interface Harness {
	readonly coordinator: SdkSessionEventCoordinator
	readonly tracker: TurnStateTracker
	readonly translatorState: MessageTranslatorState
	readonly sendLog: Array<{ prompt: string; sessionId: string; taskId?: string }>
	readonly phaseWrites: Array<{ phase: string; writerId: string }>
	readonly runtimeErrors: Array<{ source: string; correlationId: string }>
	readonly sessionId: string
	readonly taskId: string
	heldJobIdsRef: string[]
	countRef: number
	irrecoverableJobIdsRef: string[]
	liveToolNamesRef: string[]
	enqueueOutcomeRef: "delivered" | "rejected"
	activeNotifyCountRef: number
}

const agentEvent = (sessionId: string, event: Record<string, unknown>): CoreSessionEvent =>
	({ type: "agent_event", payload: { sessionId, event: event as never } }) as CoreSessionEvent

const pendingPromptSubmitted = (sessionId: string): CoreSessionEvent =>
	({ type: "pending_prompt_submitted", payload: { sessionId } }) as unknown as CoreSessionEvent

/**
 * The BCB's OWN continuation re-entry (the successor ADMISSION event). Exact
 * LIVE shape delivered by `PendingPromptService` after the drain: the
 * production `buildSdkControllerEnqueueCompletionContinuation` sends it with
 * `runtimeControlKind: "completion_continuation_control"`. Under a live barrier
 * this commits `streaming` under `session-event-pending-prompt-submitted`
 * (`sdk-session-event-coordinator.ts:5574-5598`).
 */
const pendingPromptSubmittedContinuation = (sessionId: string): CoreSessionEvent =>
	({
		type: "pending_prompt_submitted",
		payload: {
			sessionId,
			id: "pending-eac-toca",
			prompt: "continue",
			delivery: "queue",
			attachmentCount: 0,
			runtimeControlKind: "completion_continuation_control",
		},
	}) as unknown as CoreSessionEvent

function makeHarness(
	opts: {
		sessionId?: string
		taskId?: string
		heldJobIds?: readonly string[]
		irrecoverableJobIds?: readonly string[]
		liveToolNames?: readonly string[]
		enqueueOutcome?: "delivered" | "rejected"
		activeNotifyCount?: number
	} = {},
): Harness {
	const sessionId = opts.sessionId ?? "session-eac-toca"
	const taskId = opts.taskId ?? "task-eac-toca"
	const heldJobIds = opts.heldJobIds ?? ["cmd_eac_toca_job"]
	const irrecoverableJobIds = opts.irrecoverableJobIds ?? ["cmd_eac_toca_job"]
	const liveToolNames = opts.liveToolNames ?? ["command_status", "submit_and_exit"]
	const enqueueOutcome = opts.enqueueOutcome ?? "delivered"
	const activeNotifyCount = opts.activeNotifyCount ?? 0
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const sendLog: Array<{ prompt: string; sessionId: string; taskId?: string }> = []
	const phaseWrites: Array<{ phase: string; writerId: string }> = []
	const runtimeErrors: Array<{ source: string; correlationId: string }> = []
	const harnessRef: { current: Harness } = { current: undefined as unknown as Harness }

	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		translateSessionEvent,
		sessions: {
			getActiveSession: () =>
				({
					sessionId: harnessRef.current?.sessionId ?? sessionId,
					sdkHost: {
						send: (input: { sessionId: string; prompt: string; delivery: "queue" }) => {
							sendLog.push({
								prompt: input.prompt,
								sessionId: input.sessionId,
								taskId: harnessRef.current?.taskId,
							})
							return Promise.resolve()
						},
					},
					unsubscribe: () => undefined,
					startResult: { sessionId },
					isRunning: false,
				}) as never,
			setRunning: () => undefined,
		},
		messages: { appendAndEmit: () => undefined },
		taskHistory: { updateTaskUsage: () => undefined },
		getTask: () => ({ taskId: harnessRef.current?.taskId ?? taskId }) as never,
		postStateToWebview: async () => undefined,
		setTurnPhase: ((phase, anchorTs, writerId) => {
			phaseWrites.push({ phase, writerId: writerId ?? "unknown-legacy-writer" })
			tracker.setWithWriter(phase, anchorTs, {
				writerId: (writerId ?? "unknown-legacy-writer") as never,
			})
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		getTurnPhase: () => tracker.currentPhase,
		getTurnPhaseWriterId: () => tracker.currentWriterId,
		getElmCompletionAuthorityDecision: () => ({ kind: "authorize" as const, reason: "eac-toca-authorize" }),
		pendingPromptsController: {
			enqueue: () => ({ id: "fake" }),
			getPendingPromptCountRead: () => 0,
			hasPendingPrompts: () => false,
			discardByPredicate: () => true,
		} as never,
		pendingPromptAuthorityAvailable: true,
		getPendingPromptCount: () => ({ available: true as const, count: 0 }),
		getActiveNotifyCount: () => harnessRef.current?.activeNotifyCountRef ?? activeNotifyCount,
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: () => harnessRef.current?.countRef ?? 0,
		getUnconsumedOwnedTerminalJobIds: () => {
			const ref = harnessRef.current
			return ref ? [...ref.heldJobIdsRef] : []
		},
		getIrrecoverableOwnedTerminalJobIds: () => {
			const ref = harnessRef.current
			return ref ? [...ref.irrecoverableJobIdsRef] : []
		},
		getUnrecoverableSettledOwnedTerminalJobIds: () => [],
		hasActiveNotify: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		isWakeAuthoritySettled: () => false,
		getLaunchedBackgroundJobIds: () => [],
		enqueueCompletionContinuation: (input: {
			sessionId: string
			taskId: string | undefined
			heldJobIds: readonly string[]
		}) => {
			const outcome = harnessRef.current?.enqueueOutcomeRef ?? enqueueOutcome
			if (outcome === "delivered") {
				sendLog.push({
					prompt: `mock:${input.heldJobIds.join(",")}`,
					sessionId: input.sessionId,
					taskId: input.taskId,
				})
			}
			return Promise.resolve({ kind: outcome })
		},
		liveTools: () => harnessRef.current?.liveToolNamesRef ?? liveToolNames,
		taskTelemetry: {
			recordRuntimeError: (incident: { source: string; correlationId: string }) => {
				runtimeErrors.push({ source: incident.source, correlationId: incident.correlationId })
			},
		} as never,
	} as unknown as SdkSessionEventCoordinatorOptions)

	const h: Harness = {
		coordinator,
		tracker,
		translatorState,
		sendLog,
		phaseWrites,
		runtimeErrors,
		sessionId,
		taskId,
		heldJobIdsRef: [...heldJobIds],
		countRef: heldJobIds.length,
		irrecoverableJobIdsRef: [...irrecoverableJobIds],
		liveToolNamesRef: [...liveToolNames],
		enqueueOutcomeRef: enqueueOutcome,
		activeNotifyCountRef: activeNotifyCount,
	}
	harnessRef.current = h
	return h
}

async function drain(predicate?: () => boolean, maxTicks = 400): Promise<void> {
	for (let i = 0; i < maxTicks; i++) {
		await new Promise((r) => setTimeout(r, 5))
		if (!predicate || predicate()) {
			await new Promise((r) => setTimeout(r, 5))
			return
		}
	}
}

async function emitCompletionAttempt(
	coordinator: SdkSessionEventCoordinator,
	translatorState: MessageTranslatorState,
	sessionId: string,
): Promise<void> {
	translatorState.setAttemptCompletionSeen()
	translatorState.setTerminalResponseCommittedThisTurn()
	await coordinator.handleSessionEvent(
		agentEvent(sessionId, { type: "done", reason: "completed", text: "Task completed.", iterations: 1 }),
	)
	await drain()
}

/** The DELAYED verdict application: the body of the production caller's `.then`. */
function applyDelayedVerdict(h: Harness, captured: CapturedEnqueueIdentity): void {
	;(
		h.coordinator as unknown as {
			applyBlockedCompletionContinuationOutcome: (c: CapturedEnqueueIdentity, o: { kind: "stalled_no_progress" }) => void
		}
	).applyBlockedCompletionContinuationOutcome(captured, { kind: "stalled_no_progress" })
}

function captureIdentity(h: Harness): CapturedEnqueueIdentity {
	return {
		sessionId: h.sessionId,
		taskId: h.taskId,
		enqueueEpoch: h.translatorState.getMinter().epoch,
		successorAdmissionGeneration: (h.coordinator as unknown as { bcbSuccessorAdmissionGeneration: number })
			.bcbSuccessorAdmissionGeneration,
	}
}

/**
 * Establish a REAL BCB obligation episode and return the identity the caller
 * would have captured at fire time. The continuation is delivered, leaving the
 * committed phase at the BCB hold `resumable`.
 */
async function establishEpisode(h: Harness): Promise<CapturedEnqueueIdentity> {
	await h.coordinator.handleSessionEvent(pendingPromptSubmitted(h.sessionId))
	await drain()
	const captured = captureIdentity(h)
	await emitCompletionAttempt(h.coordinator, h.translatorState, h.sessionId)
	await h.coordinator.reevaluateDeferredCompletionBarrier()
	await drain(() => h.sendLog.length > 0)
	return captured
}

describe("ACT-CLINEMM-EAC-TOCA — RED-B: stale stalled verdict vs admitted successor", () => {
	beforeEach(() => {
		resetCompletionContinuationUpstreamForTests()
		applyCompletionContinuationUpstreamDiagnosticProfile(true)
	})

	afterEach(() => {
		resetCompletionContinuationUpstreamForTests()
	})

	/**
	 * RED-B (the live shape): after the BCB hold published `resumable` and the
	 * host-owned continuation drained (`pending_prompt_submitted` with
	 * `completion_continuation_control` -> committed `streaming`, the successor
	 * is ADMITTED under the SAME epoch), the previously-decided
	 * `stalled_no_progress` verdict arrives. It has LOST authority — a successor
	 * owns execution. The contract: it must NOT overwrite the successor's phase
	 * or publish an actionable `error`/Retry over continuing execution.
	 */
	it("RED-B-01: a stale stalled verdict must not overwrite an admitted successor's committed streaming phase", async () => {
		const h = makeHarness()
		const captured = await establishEpisode(h)
		expect(h.sendLog.length).toBe(1)

		// The successor is ADMITTED: the BCB's own continuation drains under the
		// live barrier, committing `streaming` under the pending-prompt writer.
		await h.coordinator.handleSessionEvent(pendingPromptSubmittedContinuation(h.sessionId))
		await drain()
		expect(h.tracker.currentPhase).toBe("streaming")
		expect(h.tracker.currentWriterId).toBe("session-event-pending-prompt-submitted")

		const successorPhaseBefore = h.tracker.currentPhase
		const successorWriterBefore = h.tracker.currentWriterId

		// THE OBSOLETE DISPOSITION ARRIVES (same epoch, same marker).
		applyDelayedVerdict(h, captured)
		await drain()

		// THE CONTRACT: the admitted successor's authority is conserved.
		expect(h.tracker.currentPhase).toBe(successorPhaseBefore)
		expect(h.tracker.currentWriterId).toBe(successorWriterBefore)
		expect(h.tracker.currentPhase).not.toBe("error")
		expect(getCompletionContinuationUpstreamCounters().blockedOutcomeStalledNoProgress ?? 0).toBe(0)
	})

	/**
	 * B07 — INDEPENDENT USER PROMPT supersedes the held episode.
	 *
	 * The predecessor's authority-presence Boolean was cleared by an INDEPENDENT
	 * prompt write (the `else` branch of the pending-prompt-submitted handler),
	 * re-opening the stale-revocation hole: after a host-owned successor owned
	 * `streaming`, an independent user prompt took `streaming` (causal admission
	 * advanced) and then the stale A verdict committed `error` over the ACTIVE
	 * independent prompt.
	 *
	 * The committed phase + writer are IDENTICAL to the B03 / eac02 R02 state
	 * (current verdict applied while committed phase is `streaming`), so phase
	 * identity alone cannot discriminate. The causal successor-admission
	 * generation does: a verdict decided BEFORE the independent admission is
	 * obsolete and refused.
	 */
	it("B07: a stale stalled verdict must not revoke an active independent-prompt successor", async () => {
		const h = makeHarness()
		// `capturedA` is decided at episode A (successor-admission generation = 1).
		const capturedA = await establishEpisode(h)
		expect(capturedA.successorAdmissionGeneration).toBe(1)

		// Host-owned successor B admitted under the live barrier (generation = 2).
		await h.coordinator.handleSessionEvent(pendingPromptSubmittedContinuation(h.sessionId))
		await drain()
		expect(h.tracker.currentPhase).toBe("streaming")
		expect(h.tracker.currentWriterId).toBe("session-event-pending-prompt-submitted")

		// An INDEPENDENT user prompt takes `streaming` (generation = 3). This is a
		// LEGITIMATE active run that the stale A verdict must not revoke.
		await h.coordinator.handleSessionEvent(pendingPromptSubmitted(h.sessionId))
		await drain()
		const independentPhaseBefore = h.tracker.currentPhase
		const independentWriterBefore = h.tracker.currentWriterId
		expect(independentPhaseBefore).toBe("streaming")
		expect(independentWriterBefore).toBe("session-event-pending-prompt-submitted")

		// THE OBSOLETE DISPOSITION ARRIVES (captured before the successor admissions).
		applyDelayedVerdict(h, capturedA)
		await drain()

		// THE CONTRACT: the independent successor's authority is conserved.
		expect(h.tracker.currentPhase).toBe(independentPhaseBefore)
		expect(h.tracker.currentWriterId).toBe(independentWriterBefore)
		expect(h.tracker.currentPhase).not.toBe("error")
		expect(getCompletionContinuationUpstreamCounters().blockedOutcomeStalledNoProgress ?? 0).toBe(0)
	})
})
