/**
 * ACT-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-02 (EAC-02) — W3 CURRENT-HEAD
 * RED CAMPAIGN / C-1 CAUSAL DISCRIMINATOR.
 *
 * THE QUESTION THIS FILE SETTLES
 * ------------------------------
 * C-1 (a HYPOTHESIS carried out of EAC-01, never a reproduced defect) claims:
 *
 *   The episode-scoped publication predicate
 *   `sameObligationAlreadyObservationUnavailable`
 *   (sdk-session-event-coordinator.ts:6249-6251, consumed ONLY at L6291)
 *   can incorrectly PREVENT the authoritative settlement of a CURRENT
 *   blocked/stalled verdict, because the predicate is keyed on a reason
 *   "pinned by the PREVIOUS obligation episode, not by the deciding one".
 *
 * W2 bound that claim to source and found it contradicted by two independent
 * production invariants:
 *
 *   (a) the predicate's ONLY consumer wraps the
 *       `fail_closed(observation_unavailable)` publication and its
 *       writer-identity `error` write. The BCTL01 terminal writer
 *       (`session-event-bcb-blocked-stalled-no-progress`, L4876-4878) lives
 *       in `applyBlockedCompletionContinuationOutcome` and is OUTSIDE that
 *       scope — it is reached from L3214 / L3764, neither of which is gated
 *       by the predicate;
 *   (b) the marker's `reason` survives a BCB re-registration ONLY when the
 *       identity triple (sessionId, taskId, epoch) is IDENTICAL
 *       (L6043-6051), and `applyBlockedCompletionContinuationOutcome`
 *       refuses whenever `marker.epoch !== captured.enqueueEpoch`
 *       (L4680-4682), so a PRIOR episode (epoch bump) can never carry its
 *       reason into the deciding one.
 *
 * This file is the EXECUTABLE adjudication of that reading. It is a
 * FALSIFICATION campaign: it succeeds by failing to reproduce a defect.
 *
 * WHAT IS EXERCISED (real production implementation, controlled dependencies)
 * --------------------------------------------------------------------------
 *   SdkSessionEventCoordinator.handleSessionEvent        (real translator)
 *     -> BCB deferred-completion-barrier registration + preserved-reason rule
 *     -> SdkSessionEventCoordinator.reevaluateDeferredCompletionBarrier
 *       -> SdkSessionEventCoordinator.enqueueCompletionContinuationIfHeld
 *         -> pickContinuationDirectiveForPublication   (REAL Elm kernel)
 *   SdkSessionEventCoordinator.applyBlockedCompletionContinuationOutcome
 *     -> identity guards, BCTL01-C1 ownership fence, same-reason idempotence,
 *        the BCTL01 terminal writer
 *     -> the REAL TurnStateTracker through the production `setTurnPhase` option
 *
 * The committed phase is read from the REAL tracker store. Committed
 * TRANSITIONS are counted by CHANGE of the committed (phase, writerId) pair —
 * never by writer invocation count.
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

/** One COMMITTED lifecycle transition: a change of the (phase, writerId) pair. */
interface CommittedTransition {
	readonly phase: string
	readonly writerId: string
}

interface Harness {
	readonly coordinator: SdkSessionEventCoordinator
	readonly tracker: TurnStateTracker
	readonly translatorState: MessageTranslatorState
	readonly sendLog: Array<{ prompt: string; sessionId: string; taskId?: string }>
	readonly phaseWrites: Array<{ phase: string; writerId: string }>
	readonly committedTransitions: CommittedTransition[]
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
		payload: { sessionId, event: event as never },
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
	const sessionId = opts.sessionId ?? "session-eac02"
	const taskId = opts.taskId ?? "task-eac02"
	// `irrecoverableJobIds` defaults to EMPTY so the separate irrecoverable-
	// observation branch stays OUT of this campaign: it discriminates the
	// `canObserveHeldResults` / preserved-reason composition only.
	const heldJobIds = opts.heldJobIds ?? ["cmd_eac02_job"]
	const irrecoverableJobIds = opts.irrecoverableJobIds ?? []
	const liveToolNames = opts.liveToolNames ?? ["command_status", "submit_and_exit"]
	const enqueueOutcome = opts.enqueueOutcome ?? "delivered"
	const activeNotifyCount = opts.activeNotifyCount ?? 0
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const sendLog: Array<{ prompt: string; sessionId: string; taskId?: string }> = []
	const phaseWrites: Array<{ phase: string; writerId: string }> = []
	const committedTransitions: CommittedTransition[] = []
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
			const resolvedWriterId = writerId ?? "unknown-legacy-writer"
			phaseWrites.push({ phase, writerId: resolvedWriterId })
			tracker.setWithWriter(phase, anchorTs, { writerId: resolvedWriterId as never })
			// CARDINALITY DISCIPLINE: a transition is a CHANGE of the committed
			// (phase, writerId) pair. A repeat invocation that commits the SAME
			// pair is a writer call, NOT a transition. `get()` exposes the phase;
			// the committed writer identity is the trackers `currentWriterId`.
			const committedPhaseNow = tracker.currentPhase
			const committedWriterNow = tracker.currentWriterId as string | undefined
			const previous = committedTransitions[committedTransitions.length - 1]
			if (
				!previous ||
				previous.phase !== committedPhaseNow ||
				previous.writerId !== (committedWriterNow ?? "unknown-legacy-writer")
			) {
				committedTransitions.push({
					phase: committedPhaseNow,
					writerId: committedWriterNow ?? "unknown-legacy-writer",
				})
			}
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		getTurnPhase: () => tracker.currentPhase,
		getTurnPhaseWriterId: () => tracker.currentWriterId,
		getElmCompletionAuthorityDecision: () => ({ kind: "authorize" as const, reason: "eac02-authorize" }),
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
		committedTransitions,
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
 * fire-and-forget promise continuations. A TEST EXECUTION BOUND: assertions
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
 * The verdict APPLICATION: exactly the body of the caller's `.then`. The
 * verdict KIND is a production-defined closed union; the executor, the fences
 * and the terminal writer are the real implementation.
 */
function applyVerdict(
	h: Harness,
	captured: CapturedEnqueueIdentity,
	outcome: { kind: "stalled_no_progress" } | { kind: "fail_closed"; failureReason: "observation_unavailable" },
): void {
	;(
		h.coordinator as unknown as {
			applyBlockedCompletionContinuationOutcome: (c: CapturedEnqueueIdentity, o: typeof outcome) => void
		}
	).applyBlockedCompletionContinuationOutcome(captured, outcome)
}

/**
 * One full incumbent BCB cycle: a pending prompt is submitted, the model
 * attempts completion, and the production re-evaluation runs. Returns the
 * identity triple the production caller would capture at fire time.
 */
async function runCycle(h: Harness): Promise<CapturedEnqueueIdentity> {
	await h.coordinator.handleSessionEvent(pendingPromptSubmitted(h.sessionId))
	await drain()
	const captured = captureIdentity(h)
	await emitCompletionAttempt(h.coordinator, h.translatorState, h.sessionId)
	await h.coordinator.reevaluateDeferredCompletionBarrier()
	await drain()
	return captured
}

/** Read the REAL committed phase from the production store. */
function committedPhase(h: Harness): string {
	return h.tracker.get().phase
}

function committedWriterId(h: Harness): string | undefined {
	// The tracker's committed writer identity (B2PO01): the SELF-CONSISTENT
	// replacement for a coordinator-private "who published" flag. `get()` does
	// not expose it; `currentWriterId` is the production accessor.
	return h.tracker.currentWriterId as string | undefined
}

function lastTransition(h: Harness): CommittedTransition | undefined {
	return h.committedTransitions[h.committedTransitions.length - 1]
}

describe("ACT-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-02 — blocked-terminal settlement discriminator", () => {
	beforeEach(() => {
		resetCompletionContinuationUpstreamForTests()
		applyCompletionContinuationUpstreamDiagnosticProfile(true)
	})

	afterEach(() => {
		resetCompletionContinuationUpstreamForTests()
	})

	/**
	 * R01 — SAME-EPISODE repeated `observation_unavailable`.
	 *
	 * Two applications of the SAME typed verdict on the SAME identity triple.
	 * The incumbent contract: exactly ONE committed terminal transition, and the
	 * repeat commits nothing. A repeat that commits nothing is NOT a failure.
	 */
	it("R01: a repeated same-episode observation_unavailable verdict commits exactly one terminal transition", async () => {
		const h = makeHarness({ liveToolNames: ["submit_and_exit"] })

		const captured = await runCycle(h)

		expect(h.coordinator.getCurrentDeferredCompletionBarrier()?.reason).toBe("observation_unavailable")
		expect(committedPhase(h)).toBe("error")
		const transitionsAfterFirst = h.committedTransitions.length
		const writesAfterFirst = h.phaseWrites.length

		// Replay the SAME verdict on the SAME captured identity (the duplicate
		// delivery the asynchronous boundary permits).
		applyVerdict(h, captured, { kind: "fail_closed", failureReason: "observation_unavailable" })

		// NO additional committed transition, NO additional writer invocation.
		expect(h.committedTransitions.length).toBe(transitionsAfterFirst)
		expect(h.phaseWrites.length).toBe(writesAfterFirst)
		expect(committedPhase(h)).toBe("error")
	})

	/**
	 * R02 — CURRENT OWNED STALLED VERDICT WITH A PRIOR PRESERVED REASON.
	 *
	 * This is the exact C-1 composition: the marker already carries the
	 * `observation_unavailable` reason when a CURRENT `stalled_no_progress`
	 * verdict is applied on the SAME obligation identity (no epoch bump, so the
	 * preserved-reason rule legitimately carries it).
	 *
	 * The question: does that prior reason suppress the required current
	 * terminal settlement?
	 */
	it("R02: a current owned stalled verdict settles even when the marker already preserves observation_unavailable", async () => {
		const h = makeHarness({ liveToolNames: ["submit_and_exit"] })

		// --- the preserved reason is established by THIS obligation episode
		await runCycle(h)
		const preservedMarker = h.coordinator.getCurrentDeferredCompletionBarrier()
		expect(preservedMarker?.reason).toBe("observation_unavailable")
		expect(committedPhase(h)).toBe("error")

		// --- capability becomes observable WITHIN the same obligation identity
		h.liveToolNamesRef = ["command_status", "submit_and_exit"]

		// --- production produces a CURRENT stalled verdict on that identity and
		//     the incumbent executor applies it.
		const transitionsBefore = h.committedTransitions.length
		await runCycle(h)

		// OBSERVATIONS (the C-1 discriminator):
		//  * the marker accepted the CURRENT verdict (the prior reason did not
		//    block the decision itself),
		//  * the BCTL terminal writer committed the blocked phase,
		//  * the settlement is truthful (no fabricated success),
		//  * the obligation is conserved (nothing released by the settlement).
		const currentMarker = h.coordinator.getCurrentDeferredCompletionBarrier()
		expect(currentMarker?.reason).toBe("stalled_no_progress")
		expect(currentMarker?.epoch).toBe(preservedMarker?.epoch)
		const settledTransitions = h.committedTransitions.slice(transitionsBefore)
		expect(settledTransitions.some((t) => t.writerId === "session-event-bcb-blocked-stalled-no-progress")).toBe(true)
		expect(committedPhase(h)).toBe("error")
		expect(committedPhase(h)).not.toBe("completed")
		expect(h.heldJobIdsRef).toEqual(["cmd_eac02_job"])
		expect(h.countRef).toBe(1)
		console.log(
			`[EAC-02][R02] epoch=${currentMarker?.epoch} phaseBefore=error phaseAfter=${committedPhase(h)} ` +
				`writer=${committedWriterId(h)} settledTransitions=${JSON.stringify(settledTransitions)}`,
		)
	})

	/**
	 * R03 — THE EQUIVALENT CURRENT STALLED VERDICT WITH **NO** PRIOR PRESERVED
	 * REASON. This is R02's held-constant twin: ONLY the prior-reason condition
	 * differs. Every other condition (current identity, held set, capability,
	 * Elm authority, terminal writer) is identical.
	 */
	it("R03: the equivalent current stalled verdict without a prior preserved reason settles identically", async () => {
		const h = makeHarness({ liveToolNames: ["command_status", "submit_and_exit"] })

		// No prior observation_unavailable episode is established at all.
		const transitionsBefore = h.committedTransitions.length
		await runCycle(h)

		expect(h.coordinator.getCurrentDeferredCompletionBarrier()?.reason).toBe("stalled_no_progress")
		const settledTransitions = h.committedTransitions.slice(transitionsBefore)
		expect(settledTransitions.some((t) => t.writerId === "session-event-bcb-blocked-stalled-no-progress")).toBe(true)
		expect(committedPhase(h)).toBe("error")
		expect(committedPhase(h)).not.toBe("completed")
		expect(h.heldJobIdsRef).toEqual(["cmd_eac02_job"])
		console.log(
			`[EAC-02][R03] phaseAfter=${committedPhase(h)} writer=${committedWriterId(h)} ` +
				`settledTransitions=${JSON.stringify(settledTransitions)}`,
		)
	})

	/**
	 * R04 — DELAYED VERDICT AFTER OWNERSHIP SUPERSESSION.
	 *
	 * The operator's cancellation writes `resumable` DIRECTLY to the tracker
	 * under `controller-cancel-task` (SdkController.cancelTask) between the
	 * decision and its application. The incumbent BCTL01-C1 fence must refuse
	 * the delayed verdict.
	 */
	it("R04: a delayed stalled verdict cannot supersede an operator cancellation", async () => {
		const h = makeHarness()

		const captured = await runCycle(h)
		expect(h.coordinator.getCurrentDeferredCompletionBarrier()).toBeDefined()

		// The operator claims the lifecycle (production cancel write, not routed
		// through this coordinator).
		h.tracker.setWithWriter("resumable", undefined, { writerId: "controller-cancel-task" as never })
		const phaseAfterCancel = committedPhase(h)
		const transitionsAfterCancel = h.committedTransitions.length

		applyVerdict(h, captured, { kind: "stalled_no_progress" })

		// The fence refused: no terminal override, no new committed transition.
		expect(committedPhase(h)).toBe(phaseAfterCancel)
		expect(committedWriterId(h)).toBe("controller-cancel-task")
		expect(h.committedTransitions.length).toBe(transitionsAfterCancel)
	})

	/**
	 * R05 — LEGITIMATE CONTINUATION AFTER EPISODE RESOLUTION.
	 *
	 * The held set drains (the model consumed the terminal facts), the episode
	 * resolves, and a subsequent completion must complete NORMALLY. A prior
	 * blocked episode must not destroy a legitimate current continuation.
	 */
	it("R05: after the episode resolves, a legitimate completion is not suppressed by the prior episode", async () => {
		const h = makeHarness({ liveToolNames: ["submit_and_exit"] })

		// Episode 1: blocked (observation_unavailable).
		await runCycle(h)
		expect(h.coordinator.getCurrentDeferredCompletionBarrier()?.reason).toBe("observation_unavailable")
		expect(committedPhase(h)).toBe("error")

		// The obligation resolves: nothing is held any more.
		h.heldJobIdsRef = []
		h.countRef = 0
		h.liveToolNamesRef = ["command_status", "submit_and_exit"]

		// A fresh completion attempt on the SAME live session.
		await runCycle(h)

		expect(committedPhase(h)).toBe("completed")
		expect(h.phaseWrites.some((w) => w.writerId === "session-event-turn-complete-completed")).toBe(true)
	})

	/**
	 * R06 — DUPLICATE DELIVERY OF AN ALREADY-CONSUMED TERMINAL VERDICT.
	 *
	 * The same stalled verdict is delivered twice on the same identity. The
	 * second delivery must commit NO additional terminal transition and must not
	 * create a conflicting effect.
	 */
	it("R06: a duplicate stalled verdict delivery commits no additional terminal transition", async () => {
		const h = makeHarness()

		const captured = await runCycle(h)
		applyVerdict(h, captured, { kind: "stalled_no_progress" })
		expect(committedPhase(h)).toBe("error")
		const transitionsAfterFirst = h.committedTransitions.length
		const writesAfterFirst = h.phaseWrites.length
		const incidentsAfterFirst = h.runtimeErrors.length

		applyVerdict(h, captured, { kind: "stalled_no_progress" })

		expect(h.committedTransitions.length).toBe(transitionsAfterFirst)
		expect(h.phaseWrites.length).toBe(writesAfterFirst)
		expect(h.runtimeErrors.length).toBe(incidentsAfterFirst)
		expect(committedPhase(h)).toBe("error")
		expect(committedPhase(h)).not.toBe("completed")
	})

	/**
	 * X01 — CROSS-EPISODE DISCRIMINATOR: the core falsification witness.
	 *
	 * W2's contract reading says a PRIOR episode (epoch bump) can NEVER carry its
	 * `observation_unavailable` reason into the deciding episode. This test makes
	 * that reachability claim EXECUTABLE: two successive episodes are driven
	 * through the real BCB path, and the second episode's marker must NOT inherit
	 * the first episode's reason as a cross-episode carry-over.
	 */
	it("X01: a new obligation episode does not inherit the previous episode's observation_unavailable reason", async () => {
		const h = makeHarness({ liveToolNames: ["submit_and_exit"] })

		await runCycle(h)
		const firstMarker = h.coordinator.getCurrentDeferredCompletionBarrier()
		expect(firstMarker?.reason).toBe("observation_unavailable")
		const firstEpoch = firstMarker?.epoch

		// Advance the obligation episode exactly as production does when a new
		// message is minted (the epoch is the episode identity component).
		const bumpedEpoch = h.translatorState.getMinter().bumpEpoch()
		expect(bumpedEpoch).not.toBe(firstEpoch)

		await runCycle(h)
		const secondMarker = h.coordinator.getCurrentDeferredCompletionBarrier()
		expect(secondMarker?.epoch).toBe(bumpedEpoch)

		// If the reason is present on the new episode it is because THIS episode's
		// own guard independently fired — not because of cross-episode carry-over.
		// The counter is the production-readable proof of independent production.
		if (secondMarker?.reason === firstMarker?.reason) {
			expect(getCompletionContinuationUpstreamCounters().blockedOutcomeObservationUnavailable).toBe(2)
		} else {
			expect(secondMarker?.reason).toBeUndefined()
		}
		console.log(
			`[EAC-02][X01] firstEpoch=${firstEpoch} bumpedEpoch=${bumpedEpoch} secondReason=${secondMarker?.reason} ` +
				`secondEpoch=${secondMarker?.epoch}`,
		)
	})
})
