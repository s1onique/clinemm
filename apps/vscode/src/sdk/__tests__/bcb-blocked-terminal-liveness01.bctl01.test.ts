/**
 * ACT-CLINEMM-BCB-BLOCKED-TERMINAL-LIVENESS-01 (BCTL01) — W2 INCIDENT-SHAPED
 * EXECUTABLE RED AGAINST THE REAL PRODUCTION COMPLETION SEAM.
 *
 * THE LIVE INCIDENT (manual-incident-mxmjs2yo-2-3ljps6, source HEAD 251667f99)
 * ---------------------------------------------------------------------------
 * The completion flight recorder captured, for ONE task/epoch
 * (1797207726206_6vmjz / epoch 8):
 *
 *   seq 32187 completion_attempt      held
 *   seq 32188 barrier_registration    registered            (phase resumable)
 *   seq 32189 barrier_registration    held_phase_published  (phase resumable)
 *    [ first BCB capture: requestedPhase=error committedPhase=error ]
 *   seq 32190 continuation            eligible
 *   seq 32191 continuation            enqueue_attempted
 *   seq 32192 continuation            delivered
 *    ... a successor run consumed the continuation, the run ended, and a
 *        pending prompt re-entered the turn (committed error -> streaming)
 *   seq 32197 completion_attempt      held
 *   seq 32198 barrier_registration    registered            (NO held_phase_published)
 *    [ second BCB capture: requestedPhase=error, NO committedPhase ]
 *   seq 32199 continuation            eligible              (NO enqueue_attempted)
 *
 * After seq 32199 the capture contains NO continuation delivery and NO terminal
 * settlement, while the committed phase history ends at
 * `session-event-pending-prompt-submitted: error -> streaming`. The task was
 * observed displaying `Working` 162 seconds later with no inference activity.
 *
 * THE PRODUCTION SEAM THIS FILE EXERCISES (no re-implementation)
 * -------------------------------------------------------------
 *   SdkSessionEventCoordinator.handleSessionEvent            (real translator)
 *     -> BCB deferred-completion-barrier registration + phase publication
 *     -> SdkSessionEventCoordinator.reevaluateDeferredCompletionBarrier
 *       -> SdkSessionEventCoordinator.enqueueCompletionContinuationIfHeld
 *         -> pickContinuationDirectiveForPublication  (REAL Elm kernel)
 *           -> applyBlockedCompletionContinuationOutcome
 *     -> the REAL TurnStateTracker via the production setTurnPhase option
 *
 * Every decision under investigation (barrier admission, held-phase
 * publication, capability projection, Elm held-set progress classification,
 * continuation dedupe, blocked-outcome publication) executes its REAL
 * implementation. Only DEPENDENCIES are controlled: the active session, the
 * held-job projection, the owner's terminal disposition classes and the
 * continuation sink.
 *
 * THE LIVENESS INVARIANT UNDER TEST
 * --------------------------------
 * A held completion must not strand the task in an ACTIVE phase once no
 * progress driver remains. A bookkeeping marker, an eligibility flag or an
 * active-looking phase is not a progress driver.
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

interface Harness {
	readonly coordinator: SdkSessionEventCoordinator
	readonly tracker: TurnStateTracker
	readonly translatorState: MessageTranslatorState
	/** Every continuation the production seam actually delivered. */
	readonly sendLog: Array<{ prompt: string; sessionId: string; taskId?: string }>
	/** Every committed phase write (writerId in commit order). */
	readonly phaseWrites: Array<{ phase: string; writerId: string }>
	/** Every runtime-error incident the production sink received. */
	readonly runtimeErrors: Array<{ source: string; correlationId: string }>
	sessionId: string
	readonly taskId: string
	/** When true, the production active-session lookup returns nothing. */
	activeSessionAbsentRef: boolean
	/** The live "unconsumed owned terminal result" projection. */
	heldJobIdsRef: string[]
	countRef: number
	/** The owner's IRRECOVERABLE terminal dispositions (e.g. containment_failed). */
	irrecoverableJobIdsRef: string[]
	/** The live resumed-turn tool registry (capability projection source). */
	liveToolNamesRef: string[]
	/** The continuation sink's production outcome for the next enqueue. */
	enqueueOutcomeRef: "delivered" | "rejected"
	/** The live owner's active notify count (outstanding autonomous work). */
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

/** The REAL production turn-start event (writer `session-event-pending-prompt-submitted`). */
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
	const sessionId = opts.sessionId ?? "session-bctl01"
	const taskId = opts.taskId ?? "task-bctl01"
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
		// The REAL production translator, so the `done` event flows through the
		// production predicate chain that reaches BCB re-registration.
		translateSessionEvent,
		sessions: {
			getActiveSession: () => {
				// The production lookup returns NOTHING once the session is gone.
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
		// The Elm completion-authority provider is a REQUIRED option: the
		// coordinator deliberately refuses to fall back to a default Authorize,
		// so a harness that omits it leaves every commit fail-closed. This
		// witness supplies the incumbent AUTHORIZE decision (the same shape the
		// turn-phase contract harness injects); the completion-authority
		// DECISION itself is exercised by the incumbent authority suite, not
		// re-implemented here.
		getElmCompletionAuthorityDecision: () => ({ kind: "authorize" as const, reason: "bctl01-witness-authorize" }),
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
		// THE LOAD-BEARING HELD-OBLIGATION PROJECTION. A positive count forces the
		// BCB admission block to register a deferred-completion-barrier marker.
		getUnconsumedOwnedTerminalResultCount: () => harnessRef.current?.countRef ?? 0,
		getUnconsumedOwnedTerminalJobIds: () => {
			const ref = harnessRef.current
			return ref ? [...ref.heldJobIdsRef] : []
		},
		// The owner terminalized with an UNPROVEN containment postcondition
		// (`containment_failed`), so the terminal fact is PERMANENTLY
		// unrecoverable: no `command_status` will ever return it.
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
			// The sink records only SUCCESSFUL deliveries: a rejected send is a
			// production outcome, not a delivered continuation.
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
		// The resumed turn's REAL tool registry: the model CAN call
		// `command_status` and `submit_and_exit`, so the capability projection is
		// truthful-true. The blocker is the owner's irrecoverable disposition, not
		// a missing capability.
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
 * A bounded deterministic drain of the Elm `Platform.worker` outbound port and
 * of the fire-and-forget promise continuations the production seam uses.
 *
 * This is a TEST EXECUTION BOUND. It is not a production liveness mechanism:
 * the assertions below read the COMMITTED lifecycle state, not elapsed time.
 */
async function drain(predicate?: () => boolean, maxTicks = 400): Promise<void> {
	for (let i = 0; i < maxTicks; i++) {
		await new Promise((r) => setTimeout(r, 5))
		if (!predicate || predicate()) {
			// Give the remaining fire-and-forget `.then` handlers one more turn.
			await new Promise((r) => setTimeout(r, 5))
			return
		}
	}
}

/** Production-shape completion attempt: `done` with a committed completion tool. */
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

describe("ACT-CLINEMM-BCB-BLOCKED-TERMINAL-LIVENESS-01", () => {
	beforeEach(() => {
		// ORDER MATTERS: `resetCompletionContinuationUpstreamForTests()`
		// restores the default-off enablement flag, so it must run BEFORE
		// the profile activation.
		resetCompletionContinuationUpstreamForTests()
		applyCompletionContinuationUpstreamDiagnosticProfile(true)
	})

	afterEach(() => {
		resetCompletionContinuationUpstreamForTests()
	})

	/**
	 * C01 (the primary RED) — the incident-shaped repeated completion hold.
	 *
	 * The committed lifecycle must not remain ACTIVE once no progress driver
	 * remains.
	 */
	it("C01: a second held completion with no remaining progress driver must reach a truthful non-working disposition", async () => {
		const h = makeHarness()

		// --- The task starts a turn: the REAL `streaming` writer. ---------------
		await h.coordinator.handleSessionEvent(pendingPromptSubmitted(h.sessionId))
		await drain()
		expect(h.tracker.get().phase).toBe("streaming")

		// --- Attempt K: the model submits its completion. ----------------------
		// The BCB registers the barrier, the held phase is published, the host
		// publishes the typed observation-unavailable verdict, and the bounded
		// coalesced continuation is delivered to the model.
		await emitCompletionAttempt(h.coordinator, h.translatorState, h.sessionId)
		await h.coordinator.reevaluateDeferredCompletionBarrier()
		await drain(() => h.sendLog.length > 0)

		expect(h.sendLog.length).toBe(1)
		expect(h.coordinator.getCurrentDeferredCompletionBarrier()?.reason).toBe("observation_unavailable")
		expect(h.tracker.get().phase).toBe("error")
		expect(getCompletionContinuationUpstreamCounters().blockedOutcomeObservationUnavailable).toBe(1)

		// --- A successor run is admitted and the model works the continuation. --
		// The committed phase legitimately returns to an ACTIVE value.
		await h.coordinator.handleSessionEvent(pendingPromptSubmitted(h.sessionId))
		await drain()
		expect(h.tracker.get().phase).toBe("streaming")

		// --- Attempt K+1: the model submits a NEW completion. ------------------
		// The held set is UNCHANGED (the owner's terminal fact is irrecoverable),
		// so the continuation must be suppressed and the blocked verdict restated.
		await emitCompletionAttempt(h.coordinator, h.translatorState, h.sessionId)
		await h.coordinator.reevaluateDeferredCompletionBarrier()
		await drain(() => (getCompletionContinuationUpstreamCounters().blockedOutcomeStalledNoProgress ?? 0) > 0)

		const counters = getCompletionContinuationUpstreamCounters()

		// CONSERVATION: the unchanged episode is NOT re-continued.
		expect(h.sendLog.length).toBe(1)
		expect(counters.blockedOutcomeStalledNoProgress).toBe(1)

		// CONSERVATION: no unauthorized successful completion.
		expect(h.tracker.get().phase).not.toBe("completed")
		expect(h.tracker.get().phase).not.toBe("awaiting_followup")

		// THE LIVENESS ASSERTION (the RED predicate): the blocked verdict has been
		// produced and no autonomous progress driver remains, so the committed
		// lifecycle must NOT still advertise an active run.
		expect(h.tracker.get().phase).toBe("error")
	})

	/**
	 * C02 — the same unchanged observation episode keeps its existing
	 * duplicate-continuation protection (a NEGATIVE control: it must pass both
	 * before and after the repair).
	 */
	it("C02: an unchanged held episode never yields a second continuation", async () => {
		const h = makeHarness()

		await h.coordinator.handleSessionEvent(pendingPromptSubmitted(h.sessionId))
		await drain()

		await emitCompletionAttempt(h.coordinator, h.translatorState, h.sessionId)
		await h.coordinator.reevaluateDeferredCompletionBarrier()
		await drain(() => h.sendLog.length > 0)
		expect(h.sendLog.length).toBe(1)

		// A re-evaluation over the same unchanged episode must not deliver again.
		await h.coordinator.reevaluateDeferredCompletionBarrier()
		await drain(() => (getCompletionContinuationUpstreamCounters().blockedOutcomeStalledNoProgress ?? 0) > 0)
		expect(h.sendLog.length).toBe(1)
	})

	/**
	 * C03 — legitimate MATERIAL PROGRESS must not be suppressed.
	 *
	 * The held set changed (the model consumed one job and a DIFFERENT owned
	 * terminal fact is now the obligation), so the continuation authority must
	 * still permit a continuation.
	 */
	it("C03: material progress on a changed held set still permits a continuation", async () => {
		const h = makeHarness()

		await h.coordinator.handleSessionEvent(pendingPromptSubmitted(h.sessionId))
		await drain()
		await emitCompletionAttempt(h.coordinator, h.translatorState, h.sessionId)
		await h.coordinator.reevaluateDeferredCompletionBarrier()
		await drain(() => h.sendLog.length > 0)
		expect(h.sendLog.length).toBe(1)

		// The model consumed the first job; a NEW owned terminal fact is held.
		h.heldJobIdsRef = ["cmd_new_job"]
		h.countRef = 1
		h.irrecoverableJobIdsRef = ["cmd_new_job"]

		await h.coordinator.handleSessionEvent(pendingPromptSubmitted(h.sessionId))
		await drain()
		await emitCompletionAttempt(h.coordinator, h.translatorState, h.sessionId)
		await h.coordinator.reevaluateDeferredCompletionBarrier()
		await drain(() => h.sendLog.length > 1)

		// The membership shift is REAL progress: the successor continuation is
		// delivered and the run is NOT falsely declared blocked.
		expect(h.sendLog.length).toBe(2)
		expect(h.sendLog[1]!.prompt).toContain("cmd_new_job")
		expect(h.tracker.get().phase).not.toBe("error")
	})

	/**
	 * C04 — multiple DISTINCT held observations keep identity-bound custody.
	 */
	it("C04: two distinct held observations stay in custody and are never consumed by publication", async () => {
		const h = makeHarness({ heldJobIds: ["j1", "j2"] })

		await h.coordinator.handleSessionEvent(pendingPromptSubmitted(h.sessionId))
		await drain()
		await emitCompletionAttempt(h.coordinator, h.translatorState, h.sessionId)
		await h.coordinator.reevaluateDeferredCompletionBarrier()
		await drain(() => h.sendLog.length > 0)

		// Identity-bound custody: both identities are handed to the model and
		// NEITHER is removed by the host's own publication.
		expect(h.sendLog.length).toBe(1)
		expect(h.sendLog[0]!.prompt).toContain("j1")
		expect(h.sendLog[0]!.prompt).toContain("j2")
		expect(h.heldJobIdsRef).toEqual(["j1", "j2"])
		expect(h.countRef).toBe(2)
		expect(h.coordinator.getCurrentDeferredCompletionBarrier()?.reason).toBe("observation_unavailable")
	})

	/**
	 * C05 — a SUCCESSFULLY CONSUMED terminal receipt leaves no residual
	 * obligation and the legitimate completion then commits.
	 */
	it("C05: consuming the held receipt leaves no residual obligation and releases the completion", async () => {
		const h = makeHarness({ irrecoverableJobIds: [] })

		await h.coordinator.handleSessionEvent(pendingPromptSubmitted(h.sessionId))
		await drain()
		await emitCompletionAttempt(h.coordinator, h.translatorState, h.sessionId)
		await drain(() => h.sendLog.length > 0)
		expect(h.sendLog.length).toBe(1)

		// The model observed the terminal fact: the obligation is gone.
		h.heldJobIdsRef = []
		h.countRef = 0
		await h.coordinator.reevaluateDeferredCompletionBarrier()
		await drain(() => h.tracker.get().phase === "completed")

		// No residual blocked obligation, no fabricated second continuation, and
		// the completion committed through the EXISTING terminal writer.
		expect(h.coordinator.getCurrentDeferredCompletionBarrier()).toBeUndefined()
		expect(h.sendLog.length).toBe(1)
		expect(h.tracker.get().phase).toBe("completed")
		expect(h.phaseWrites.some((w) => w.writerId === "session-event-turn-complete-completed")).toBe(true)
		expect(h.phaseWrites.some((w) => w.phase === "error")).toBe(false)
	})

	/**
	 * C06 — an UNAVAILABLE observation capability must never fabricate a
	 * successful consumption or a delivery.
	 */
	it("C06: without the observation mechanism the host publishes no continuation and no false consumption", async () => {
		const h = makeHarness({ liveToolNames: ["submit_and_exit"] })

		await h.coordinator.handleSessionEvent(pendingPromptSubmitted(h.sessionId))
		await drain()
		await emitCompletionAttempt(h.coordinator, h.translatorState, h.sessionId)
		await h.coordinator.reevaluateDeferredCompletionBarrier()
		await drain()

		// No prompt the model cannot act on is enqueued...
		expect(h.sendLog.length).toBe(0)
		expect(getCompletionContinuationUpstreamCounters().enqueueCompletionContinuationInvoked).toBe(0)
		// ...the obligation is NOT treated as consumed...
		expect(h.heldJobIdsRef).toEqual(["cmd_bcb_job"])
		expect(h.countRef).toBe(1)
		// ...and the typed verdict is observable with the blocked phase.
		expect(h.coordinator.getCurrentDeferredCompletionBarrier()?.reason).toBe("observation_unavailable")
		expect(h.tracker.get().phase).toBe("error")
	})

	/**
	 * C07 — a GENUINE live background owner is legitimate waiting: the
	 * completion is held, and must NOT be falsely classified as blocked.
	 */
	it("C07: a live background owner keeps the completion held without a false blocked phase", async () => {
		const h = makeHarness({ heldJobIds: [], irrecoverableJobIds: [], activeNotifyCount: 1 })

		await h.coordinator.handleSessionEvent(pendingPromptSubmitted(h.sessionId))
		await drain()
		await emitCompletionAttempt(h.coordinator, h.translatorState, h.sessionId)
		await h.coordinator.reevaluateDeferredCompletionBarrier()
		await drain()

		expect(h.coordinator.getCurrentDeferredCompletionBarrier()).toBeDefined()
		// A live owner is a progress driver, so the truthful phase is the
		// EXISTING non-running hold phase -- not a blocked verdict.
		expect(h.coordinator.getCurrentDeferredCompletionBarrier()?.reason).toBeUndefined()
		expect(h.tracker.get().phase).toBe("resumable")
		expect(h.tracker.get().phase).not.toBe("error")
		expect(h.sendLog.length).toBe(0)
		expect(h.tracker.get().phase).not.toBe("completed")
	})

	/**
	 * C08 — a LIVE session whose continuation delivery was REJECTED, and a
	 * session that has DISAPPEARED, are distinguished and neither leaves an
	 * orphan active lifecycle.
	 */
	it("C08a: a rejected delivery on a live session publishes a typed verdict with no orphan active phase", async () => {
		const h = makeHarness({ enqueueOutcome: "rejected" })

		await h.coordinator.handleSessionEvent(pendingPromptSubmitted(h.sessionId))
		await drain()
		await emitCompletionAttempt(h.coordinator, h.translatorState, h.sessionId)
		await h.coordinator.reevaluateDeferredCompletionBarrier()
		await drain(() => h.coordinator.getCurrentDeferredCompletionBarrier()?.reason === "delivery_rejected")

		expect(h.sendLog.length).toBe(0)
		expect(h.coordinator.getCurrentDeferredCompletionBarrier()?.reason).toBe("delivery_rejected")
		expect(getCompletionContinuationUpstreamCounters().blockedOutcomeDeliveryRejected).toBe(1)
		// "No orphan ACTIVE state": whatever non-active disposition the incumbent
		// contract publishes for a rejected delivery, the task must not still
		// advertise a live run and must not fabricate completion. This ACT does
		// NOT repair that path, so the assertion is the INVARIANT, not a phase.
		expect(["streaming", "awaiting_approval"]).not.toContain(h.tracker.get().phase)
		expect(h.tracker.get().phase).not.toBe("completed")
		expect(h.tracker.get().phase).not.toBe("awaiting_followup")
	})

	it("C08b: a disappeared session clears the obligation without any cross-session phase write", async () => {
		const h = makeHarness()

		await h.coordinator.handleSessionEvent(pendingPromptSubmitted(h.sessionId))
		await drain()
		await emitCompletionAttempt(h.coordinator, h.translatorState, h.sessionId)
		await drain(() => h.sendLog.length > 0)
		const writesBefore = h.phaseWrites.length

		h.activeSessionAbsentRef = true
		await h.coordinator.reevaluateDeferredCompletionBarrier()
		await drain()

		expect(h.coordinator.getCurrentDeferredCompletionBarrier()).toBeUndefined()
		expect(h.phaseWrites.length).toBe(writesBefore)
		expect(h.tracker.get().phase).not.toBe("completed")
	})

	/**
	 * C09 — an outstanding blocked obligation keeps successful completion
	 * UNAUTHORIZED through repeated completion attempts.
	 */
	it("C09: repeated completion attempts never authorize success while the obligation is outstanding", async () => {
		const h = makeHarness()

		await h.coordinator.handleSessionEvent(pendingPromptSubmitted(h.sessionId))
		await drain()
		await emitCompletionAttempt(h.coordinator, h.translatorState, h.sessionId)
		await h.coordinator.reevaluateDeferredCompletionBarrier()
		await drain(() => h.sendLog.length > 0)

		await h.coordinator.handleSessionEvent(pendingPromptSubmitted(h.sessionId))
		await drain()
		await emitCompletionAttempt(h.coordinator, h.translatorState, h.sessionId)
		await h.coordinator.reevaluateDeferredCompletionBarrier()
		await drain(() => (getCompletionContinuationUpstreamCounters().blockedOutcomeStalledNoProgress ?? 0) > 0)

		// UNAUTHORIZED_SUCCESS_COUNT = 0: no `completed` ever commits.
		expect(h.phaseWrites.filter((w) => w.phase === "completed")).toHaveLength(0)
		expect(h.tracker.get().phase).not.toBe("completed")
		// The blocked obligation is still owned by the host.
		expect(h.coordinator.getCurrentDeferredCompletionBarrier()?.reason).toBe("stalled_no_progress")
		expect(h.heldJobIdsRef).toEqual(["cmd_bcb_job"])
	})

	/**
	 * C10 — a FULLY QUALIFIED, legitimately settled task still completes
	 * normally (normal success conserved).
	 */
	it("C10: a task with no outstanding obligation completes normally", async () => {
		const h = makeHarness({ heldJobIds: [], irrecoverableJobIds: [] })

		await h.coordinator.handleSessionEvent(pendingPromptSubmitted(h.sessionId))
		await drain()
		expect(h.tracker.get().phase).toBe("streaming")

		await emitCompletionAttempt(h.coordinator, h.translatorState, h.sessionId)
		await drain(() => h.tracker.get().phase === "completed")

		expect(h.tracker.get().phase).toBe("completed")
		expect(h.phaseWrites.some((w) => w.writerId === "session-event-turn-complete-completed")).toBe(true)
		expect(h.sendLog.length).toBe(0)
		expect(h.phaseWrites.some((w) => w.phase === "error")).toBe(false)
	})

	/**
	 * C11 — the OPERATOR's cancellation supersedes the held completion: a late
	 * re-evaluation must not override it.
	 */
	it("C11: operator cancellation during a held completion is not overridden by a late re-evaluation", async () => {
		const h = makeHarness()

		await h.coordinator.handleSessionEvent(pendingPromptSubmitted(h.sessionId))
		await drain()
		await emitCompletionAttempt(h.coordinator, h.translatorState, h.sessionId)
		await drain(() => h.sendLog.length > 0)

		// The REAL cancel path writes `resumable` straight to the tracker and
		// raises the conversation fence (the minter epoch advances).
		h.tracker.setWithWriter("resumable", undefined, { writerId: "controller-cancel-task" as never })
		h.translatorState.getMinter().bumpEpoch()
		const writesAfterCancel = h.phaseWrites.length
		const continuationsAfterCancel = h.sendLog.length

		await h.coordinator.reevaluateDeferredCompletionBarrier()
		await drain()

		// OPERATOR STOP AUTHORITY CONSERVED: no autonomous write, no
		// continuation, no completion. The superseded obligation is dropped.
		expect(h.phaseWrites.length).toBe(writesAfterCancel)
		expect(h.sendLog.length).toBe(continuationsAfterCancel)
		expect(h.tracker.get().phase).toBe("resumable")
		expect(h.coordinator.getCurrentDeferredCompletionBarrier()).toBeUndefined()
	})

	/**
	 * C12 — a successor session identity must not mutate.
	 */
	it("C12: a successor session identity is not mutated by the previous session's obligation", async () => {
		const h = makeHarness()

		await h.coordinator.handleSessionEvent(pendingPromptSubmitted(h.sessionId))
		await drain()
		await emitCompletionAttempt(h.coordinator, h.translatorState, h.sessionId)
		await drain(() => h.sendLog.length > 0)
		const writesBefore = h.phaseWrites.length
		const continuationsBefore = h.sendLog.length

		// The task view now belongs to a DIFFERENT session.
		h.sessionId = "session-successor"
		await h.coordinator.reevaluateDeferredCompletionBarrier()
		await drain()

		expect(h.phaseWrites.length).toBe(writesBefore)
		expect(h.sendLog.length).toBe(continuationsBefore)
		expect(h.coordinator.getCurrentDeferredCompletionBarrier()).toBeUndefined()
		expect(h.phaseWrites.filter((w) => w.phase === "completed")).toHaveLength(0)
	})
})
