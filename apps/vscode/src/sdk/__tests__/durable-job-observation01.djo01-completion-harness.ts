/**
 * ACT-CLINEMM-DJO-01-FINAL-P0-REPAIR — the COMPLETION-BARRIER HARNESS.
 *
 * The REAL host completion barrier (`SdkSessionEventCoordinator`) wired
 * to the REAL BCB coordinator's facts — exactly the production wiring
 * `SdkController` uses. The `getIrrecoverableOwnedTerminalJobIds`
 * accessor delegates to the REAL `BackgroundNotifyCoordinator`, so the
 * barrier consults the REAL containment guard.
 *
 * This mirrors the incumbent harness in
 * `terminal-authority-quiescence01.w1.test.ts`; it is NOT a new
 * generalized test harness — it is the same composition, extracted so
 * the DJO-01 witnesses can reuse it without duplicating it.
 */

import { BackgroundNotifyCoordinator } from "../background-notify-coordinator"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState } from "../message-translator"
import { buildSdkControllerEnqueueCompletionContinuation } from "../SdkController"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"

export interface CompletionHostHarness {
	readonly coordinator: SdkSessionEventCoordinator
	readonly tracker: TurnStateTracker
	readonly sendLog: Array<{ sessionId: string; prompt: string }>
	readonly setTurnPhaseCalls: () => ReadonlyArray<{ phase: string; writerId: string }>
	readonly translatorState: MessageTranslatorState
	readonly getMarkerReason: () => string | undefined
}

export function buildCompletionHostHarness(
	notifyCoordinator: BackgroundNotifyCoordinator,
	sessionId: string,
	taskId: string,
): CompletionHostHarness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const sendLog: Array<{ sessionId: string; prompt: string }> = []
	const setTurnPhaseCallsLog: { phase: string; writerId: string }[] = []

	const sendFn = ({ sessionId: sid, prompt }: { sessionId: string; prompt: string }) => {
		sendLog.push({ sessionId: sid, prompt })
		return Promise.resolve()
	}

	const fakeActiveSession = {
		sessionId,
		sdkHost: { send: sendFn } as never,
		unsubscribe: () => undefined,
		startResult: { sessionId },
		isRunning: false,
	}

	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		translateSessionEvent: ((event: { type: string; payload: { event: { type?: string } } }) => ({
			messages: [],
			sessionEnded: false,
			turnComplete: event.type === "agent_event" && event.payload.event?.type === "done",
		})) as unknown as NonNullable<SdkSessionEventCoordinatorOptions["translateSessionEvent"]>,
		sessions: {
			getActiveSession: () => fakeActiveSession,
			setRunning: () => undefined,
		},
		messages: { appendAndEmit: (() => undefined) as never },
		taskHistory: { updateTaskUsage: () => undefined } as never,
		getTask: () => ({ taskId }) as never,
		postStateToWebview: () => Promise.resolve(undefined),
		setTurnPhase: ((phase, _anchorTs, writerId) => {
			tracker.setWithWriter(phase, undefined, { writerId: writerId as never })
			setTurnPhaseCallsLog.push({ phase: String(phase), writerId: String(writerId ?? "unknown-legacy-writer") })
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		getTurnPhase: () => tracker.currentPhase,
		hasRunningBackgroundJobForOwner: () => false,
		getActiveJobOwnershipSnapshot: () => [],
		getActiveSessionHost: () => undefined,
		getUnconsumedOwnedTerminalResultCount: (ownerSessionId: string | undefined) =>
			notifyCoordinator.unconsumedTerminalCountForOwner(ownerSessionId ?? sessionId, taskId),
		getUnconsumedOwnedTerminalJobIds: (_ownerSessionId: string, ownerTaskId: string | undefined) =>
			notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, ownerTaskId),
		// The REAL containment-guard read the completion barrier consults.
		getIrrecoverableOwnedTerminalJobIds: (_ownerSessionId: string, ownerTaskId: string | undefined) =>
			notifyCoordinator.irrecoverableObservationJobIdsForOwner(sessionId, ownerTaskId),
		// ACT-CLINEMM-HOST-OWNED-TERMINAL-SETTLEMENT-01-CORRECTION-01
		// (HOTS-01-C01) — C2 REPAIR: the owner's UNRECOVERABLE SETTLED
		// terminal observations (the facts the host-owned settlement
		// released because they could never be delivered).
		getUnrecoverableSettledOwnedTerminalJobIds: (_ownerSessionId: string, ownerTaskId: string | undefined) =>
			notifyCoordinator.unrecoverableSettledObservationJobIdsForOwner(sessionId, ownerTaskId),
		getPendingPromptCount: () => ({ available: true, count: 0 }),
		getActiveNotifyCount: () => 0,
		hasActiveNotify: (jobId: string) => notifyCoordinator.hasActiveNotify(jobId),
		wasWakeDispatchRequested: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchFailed: () => false,
		isWakeAuthoritySettled: () => false,
		getOutstandingAutonomousWork: () => false,
		getLaunchedBackgroundJobIds: () => [],
		enqueueCompletionContinuation: buildSdkControllerEnqueueCompletionContinuation({
			getActiveSession: () => fakeActiveSession as never,
			// The model HAS the observation mechanism — the condition
			// under which the predecessor enqueued another continuation
			// prompt instead of failing closed.
			liveTools: () => ["command_status", "submit_and_exit"],
			invokeElmForProduction: async () => ({
				kind: "directive" as const,
				heldSetProgress: "indeterminate" as const,
				value: {
					completionStatus: "HELD" as const,
					requiredAction: "observe_then_submit" as const,
					tag: "observe_then_retry" as const,
				},
			}),
			logger: { warn: () => undefined },
		}),
		pendingPromptsController: {
			enqueue: () => ({ id: "fake" }),
			getPendingPromptCountRead: () => 0,
			hasPendingPrompts: () => false,
			discardByPredicate: () => true,
		} as never,
		pendingPromptAuthorityAvailable: true,
		beginProviderFailureTelemetryTurn: () => undefined,
		captureProviderApiError: () => undefined,
		getElmCompletionAuthorityDecision: () => ({
			kind: "authorize",
			reason: "djo01_p0_2_authorize",
		}),
		flushElmAuthorityForSession: async () => undefined,
		liveTools: () => ["command_status", "submit_and_exit"],
	} as unknown as SdkSessionEventCoordinatorOptions)

	return {
		coordinator,
		tracker,
		sendLog,
		setTurnPhaseCalls: () => setTurnPhaseCallsLog.slice(),
		translatorState,
		getMarkerReason: () => {
			const barrier = coordinator.getCurrentDeferredCompletionBarrier() as { reason?: string } | undefined
			return barrier?.reason
		},
	}
}

/**
 * Drive the REAL host settlement path: the model issues
 * `submit_and_exit` and the turn completes.
 */
export async function emitCompletionTurn(
	coordinator: SdkSessionEventCoordinator,
	sessionId: string,
	translatorState: MessageTranslatorState,
): Promise<void> {
	translatorState.setAttemptCompletionSeen()
	translatorState.setTerminalResponseCommittedThisTurn()
	const doneEvent = {
		type: "agent_event",
		payload: {
			sessionId,
			event: { type: "done", reason: "completed", text: "Task completed.", iterations: 1 },
		},
	} as never
	await coordinator.handleSessionEvent(doneEvent)
	await new Promise<void>((r) => setTimeout(r, 50))
}
