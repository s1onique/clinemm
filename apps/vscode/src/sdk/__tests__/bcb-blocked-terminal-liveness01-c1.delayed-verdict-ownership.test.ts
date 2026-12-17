/**
 * ACT-CLINEMM-BCB-BLOCKED-TERMINAL-LIVENESS-01-C1 (BCTL01-C1) — W1
 * DELAYED-VERDICT OWNERSHIP WITNESSES.
 *
 * THE QUESTION THIS FILE SETTLES
 * -----------------------------
 * BCTL01 (accepted production repair, commit 3b740fc0d) made the
 * `stalled_no_progress` verdict a LIFECYCLE DISPOSITION: the publication choke
 * point `SdkSessionEventCoordinator.applyBlockedCompletionContinuationOutcome`
 * now commits the `error` phase under the writer
 * `session-event-bcb-blocked-stalled-no-progress`.
 *
 * That helper is invoked from an ASYNCHRONOUS DECISION BOUNDARY. Both
 * production callers fire an enqueue and apply the verdict in a `.then`:
 *
 *   sdk-session-event-coordinator.ts:3192-3218  (terminal-idle reevaluation,
 *                                                fire-and-forget `void`)
 *   sdk-session-event-coordinator.ts:3757-3768  (required-result-consumption
 *                                                settlement, awaited)
 *
 * Between the moment the continuation authority DECIDES "no progress" and the
 * moment the verdict is APPLIED, other production authorities can legitimately
 * move the lifecycle: the operator can cancel, a successor run can be admitted
 * and start, or a new obligation episode can be registered. The question is
 * whether the new phase write is FENCED against a stale verdict winning that
 * race.
 *
 * WHAT IS EXERCISED (real production implementation, controlled dependencies)
 * --------------------------------------------------------------------------
 *   SdkSessionEventCoordinator.handleSessionEvent        (real translator)
 *     -> BCB deferred-completion-barrier registration + phase publication
 *     -> SdkSessionEventCoordinator.reevaluateDeferredCompletionBarrier
 *       -> SdkSessionEventCoordinator.enqueueCompletionContinuationIfHeld
 *         -> pickContinuationDirectiveForPublication   (REAL Elm kernel)
 *   SdkSessionEventCoordinator.applyBlockedCompletionContinuationOutcome
 *     -> the REAL TurnStateTracker via the production `setTurnPhase` option
 *
 * The DELAY is exercised by capturing the identity triple the production
 * caller captures at fire time and replaying the caller's `.then` body after
 * the intervening authority has acted — exactly the ordering the asynchronous
 * boundary permits in production. The helper's own fences (identity, epoch
 * binding, marker existence, idempotence) are the production implementation
 * under test; none of them is re-implemented here.
 *
 * INVARIANTS ASSERTED (the ownership contract)
 * -------------------------------------------
 * A stale or premature settlement must NOT:
 *   - overwrite a legitimate active successor run,
 *   - override operator cancellation,
 *   - mutate another completion episode,
 *   - fabricate successful completion.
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
	Logger: {
		error: vi.fn(),
		log: vi.fn(),
		warn: vi.fn(),
		debug: vi.fn(),
		info: vi.fn(),
	},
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
	telemetryService: {
		captureTerminalUserIntervention: () => {},
		captureTerminalExecution: () => {},
	},
}))

/** The identity triple the production caller captures at fire time. */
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
	sessionId: string
	readonly taskId: string
	activeSessionAbsentRef: boolean
	heldJobIdsRef: string[]
	countRef: number
	irrecoverableJobIdsRef: string[]
	liveToolNamesRef: string[]
	enqueueOutcomeRef: "delivered" | "rejected"
	activeNotifyCountRef: number
}

const agentEvent = (sessionId: string, event: Record<string, unknown>): CoreSessionEvent =>
	({
		type: "agent_event",
		payload: {
			sessionId,
			event: event as never,
		},
	}) as CoreSessionEvent

const pendingPromptSubmitted = (sessionId: string): CoreSessionEvent =>
	({ type: "pending_prompt_submitted", payload: { sessionId } }) as unknown as CoreSessionEvent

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
	const sessionId = opts.sessionId ?? "session-bctl01-c1"
	const taskId = opts.taskId ?? "task-bctl01-c1"
	const heldJobIds = opts.heldJobIds ?? ["cmd_bcb_job"]
	const irrecoverableJobIds = opts.irrecoverableJobIds ?? ["cmd_bcb_job"]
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
			getActiveSession: () => {
				if (harnessRef.current?.activeSessionAbsentRef) return undefined as never
				return {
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
				} as never
			},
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
		// THE AUTHORITATIVE COMMITTED WRITER IDENTITY. SdkController supplies exactly
		// this accessor (SdkController.ts:3629). It is the incumbent mechanism the
		// production coordinator already uses to distinguish a cancel-set `resumable`
		// from a BCB-hold `resumable` (PTWCR01C01 / B2PO01).
		getTurnPhaseWriterId: () => tracker.currentWriterId,
		getElmCompletionAuthorityDecision: () => ({ kind: "authorize" as const, reason: "bctl01-c1-witness-authorize" }),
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
		activeSessionAbsentRef: false,
	}
	harnessRef.current = h
	return h
}

/**
 * Bounded deterministic drain of the Elm worker outbound port and of the
 * fire-and-forget promise continuations. A TEST EXECUTION BOUND: the assertions
 * read COMMITTED lifecycle state, never elapsed time.
 */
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

/** The DELAYED verdict application: exactly the body of the caller's `.then`. */
function applyDelayedVerdict(h: Harness, captured: CapturedEnqueueIdentity): void {
	;(
		h.coordinator as unknown as {
			applyBlockedCompletionContinuationOutcome: (c: CapturedEnqueueIdentity, o: { kind: "stalled_no_progress" }) => void
		}
	).applyBlockedCompletionContinuationOutcome(captured, { kind: "stalled_no_progress" })
}

/** The identity triple the production caller captures at fire time. */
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
 * Establish a REAL BCB obligation episode: the model submits a completion, the
 * BCB registers the deferred-completion-barrier marker at the current epoch,
 * publishes the sibling typed blocked verdict and the bounded continuation is
 * delivered. Returns the identity the caller would have captured at fire time.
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

describe("ACT-CLINEMM-BCB-BLOCKED-TERMINAL-LIVENESS-01-C1 — delayed-verdict ownership", () => {
	beforeEach(() => {
		resetCompletionContinuationUpstreamForTests()
		applyCompletionContinuationUpstreamDiagnosticProfile(true)
	})

	afterEach(() => {
		resetCompletionContinuationUpstreamForTests()
	})

	/**
	 * DV-01 — OPERATOR CANCELLATION interposed between the decision and the
	 * verdict application.
	 *
	 * The operator's cancel writes `resumable` DIRECTLY to the TurnStateTracker
	 * under `controller-cancel-task` (SdkController.cancelTask). That write is
	 * synchronous and is NOT routed through this coordinator, so the delayed
	 * verdict is the only remaining writer that could clobber it. The ownership
	 * contract: the cancel-set phase must survive.
	 */
	it("DV-01: a delayed stalled verdict must not override operator cancellation", async () => {
		const h = makeHarness()
		const captured = await establishEpisode(h)

		// The episode is real and the captured identity still binds the live marker,
		// so a refusal below can only come from the CANCELLATION fence — not from the
		// incumbent epoch / identity / marker-existence fences.
		const barrierBefore = h.coordinator.getCurrentDeferredCompletionBarrier()
		expect(barrierBefore).toBeDefined()
		expect(barrierBefore?.epoch).toBe(captured.enqueueEpoch)
		expect(barrierBefore?.sessionId).toBe(captured.sessionId)
		expect(barrierBefore?.taskId).toBe(captured.taskId)
		expect(h.sendLog.length).toBe(1)

		// THE OPERATOR ACTS. This is the production cancel write.
		h.tracker.setWithWriter("resumable", undefined, { writerId: "controller-cancel-task" } as never)
		expect(h.tracker.get().phase).toBe("resumable")
		expect(h.tracker.currentWriterId).toBe("controller-cancel-task")

		// THE DELAYED VERDICT ARRIVES.
		applyDelayedVerdict(h, captured)
		await drain()

		// THE CONTRACT: cancellation is not overridden.
		expect(h.tracker.get().phase).toBe("resumable")
		expect(h.tracker.currentWriterId).toBe("controller-cancel-task")

		// No fabricated success, no new continuation, no settlement of a cancelled run.
		expect(h.tracker.get().phase).not.toBe("completed")
		expect(h.sendLog.length).toBe(1)
		expect(getCompletionContinuationUpstreamCounters().blockedOutcomeStalledNoProgress ?? 0).toBe(0)
	})

	/**
	 * DV-02 — A LEGITIMATE SUCCESSOR EPISODE supersedes the evaluated obligation.
	 *
	 * A successor run is admitted, works the continuation and submits its own
	 * completion, so the BCB re-registers the marker for a NEW obligation episode.
	 * A verdict decided for the PREVIOUS episode must not reach the successor's
	 * marker or lifecycle.
	 */
	it("DV-02: a delayed stalled verdict must not overwrite a legitimate successor episode", async () => {
		const h = makeHarness()
		const staleCaptured = await establishEpisode(h)
		expect(h.sendLog.length).toBe(1)

		const staleBarrier = h.coordinator.getCurrentDeferredCompletionBarrier()
		expect(staleBarrier?.epoch).toBe(staleCaptured.enqueueEpoch)

		// THE SUCCESSOR. A new episode boundary (`bumpEpoch` is the production call
		// made on task/resume/session boundaries), a fresh turn, and the successor's
		// OWN obligation: a DIFFERENT background job is now the held obligation, so
		// the successor's completion hold registers a GENUINELY DISTINCT episode.
		h.translatorState.getMinter().bumpEpoch()
		h.heldJobIdsRef = ["cmd_successor_job"]
		h.countRef = 1
		h.irrecoverableJobIdsRef = ["cmd_successor_job"]
		await h.coordinator.handleSessionEvent(pendingPromptSubmitted(h.sessionId))
		await drain()
		expect(h.tracker.get().phase).toBe("streaming")
		expect(h.tracker.currentWriterId).toBe("session-event-pending-prompt-submitted")

		await emitCompletionAttempt(h.coordinator, h.translatorState, h.sessionId)
		await h.coordinator.reevaluateDeferredCompletionBarrier()
		await drain()

		const successorPhaseBefore = h.tracker.get().phase
		const successorWriterBefore = h.tracker.currentWriterId
		const successorBarrier = h.coordinator.getCurrentDeferredCompletionBarrier()
		expect(successorBarrier).toBeDefined()
		// The successor registered a NEW episode: a different obligation identity.
		expect(successorBarrier?.epoch).not.toBe(staleCaptured.enqueueEpoch)

		// THE STALE VERDICT ARRIVES for the SUPERSEDED episode.
		applyDelayedVerdict(h, staleCaptured)
		await drain()

		// THE CONTRACT: the legitimate active successor run is not overwritten.
		expect(h.tracker.get().phase).toBe(successorPhaseBefore)
		expect(h.tracker.currentWriterId).toBe(successorWriterBefore)

		// The successor episode's marker is not mutated by the stale verdict.
		expect(h.coordinator.getCurrentDeferredCompletionBarrier()?.epoch).toBe(successorBarrier?.epoch)
		expect(h.coordinator.getCurrentDeferredCompletionBarrier()?.reason).toBe(successorBarrier?.reason)

		// No fabricated success, no settlement counter, and no continuation for the
		// STALE held set: the successor legitimately delivered its OWN continuation
		// (`cmd_successor_job`), so exactly one delivery belongs to each episode.
		expect(h.tracker.get().phase).not.toBe("completed")
		expect(h.sendLog.length).toBe(2)
		expect(h.sendLog.some((d) => d.prompt.includes("cmd_bcb_job"))).toBe(true)
		expect(h.sendLog.filter((d) => d.prompt.includes("cmd_bcb_job")).length).toBe(1)
		expect(getCompletionContinuationUpstreamCounters().blockedOutcomeStalledNoProgress ?? 0).toBe(0)
	})

	/**
	 * DV-03 — AN ADMITTED CONTINUATION THAT HAS NOT YET STARTED.
	 *
	 * The bounded coalesced continuation for this episode has been DELIVERED
	 * (admitted by the continuation sink) and the successor run has not started.
	 * A verdict arriving in that window must not mutate another completion
	 * episode, must not re-deliver, and must not fabricate completion.
	 */
	it("DV-03: a verdict during an admitted-but-unstarted continuation cannot mutate another episode", async () => {
		const h = makeHarness()
		const captured = await establishEpisode(h)

		// The continuation is ADMITTED (delivered to the queue) and not yet started.
		expect(h.sendLog.length).toBe(1)
		const admittedBarrier = h.coordinator.getCurrentDeferredCompletionBarrier()
		expect(admittedBarrier?.epoch).toBe(captured.enqueueEpoch)
		expect(admittedBarrier?.sessionId).toBe(captured.sessionId)
		expect(admittedBarrier?.taskId).toBe(captured.taskId)

		applyDelayedVerdict(h, captured)
		await drain()

		// THE CONTRACT: the episode identity triple is conserved, no second
		// continuation is delivered for the unchanged held set, and no successful
		// completion is fabricated.
		const afterBarrier = h.coordinator.getCurrentDeferredCompletionBarrier()
		expect(afterBarrier?.epoch).toBe(admittedBarrier?.epoch)
		expect(afterBarrier?.sessionId).toBe(admittedBarrier?.sessionId)
		expect(afterBarrier?.taskId).toBe(admittedBarrier?.taskId)
		expect(h.sendLog.length).toBe(1)
		expect(h.tracker.get().phase).not.toBe("completed")
		expect(h.tracker.get().phase).not.toBe("awaiting_followup")

		// Idempotence: a repeated delayed verdict for the SAME episode is a no-op
		// (exactly one settlement for one obligation episode).
		const settledPhase = h.tracker.get().phase
		const settledWriter = h.tracker.currentWriterId
		const stalledCount = getCompletionContinuationUpstreamCounters().blockedOutcomeStalledNoProgress ?? 0
		applyDelayedVerdict(h, captured)
		await drain()
		expect(h.tracker.get().phase).toBe(settledPhase)
		expect(h.tracker.currentWriterId).toBe(settledWriter)
		expect(getCompletionContinuationUpstreamCounters().blockedOutcomeStalledNoProgress ?? 0).toBe(stalledCount)
	})

	/**
	 * DV-04 — a verdict for an episode whose session is GONE (the operator closed
	 * or replaced the task) must not settle anything.
	 */
	it("DV-04: a delayed stalled verdict for a gone session settles nothing", async () => {
		const h = makeHarness()
		const captured = await establishEpisode(h)
		const phaseBefore = h.tracker.get().phase
		const writerBefore = h.tracker.currentWriterId

		// The task/session is replaced between decision and application.
		h.activeSessionAbsentRef = true

		applyDelayedVerdict(h, captured)
		await drain()

		expect(h.tracker.get().phase).toBe(phaseBefore)
		expect(h.tracker.currentWriterId).toBe(writerBefore)
		expect(getCompletionContinuationUpstreamCounters().blockedOutcomeStalledNoProgress ?? 0).toBe(0)
	})
})
