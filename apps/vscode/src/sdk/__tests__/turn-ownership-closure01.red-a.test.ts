/**
 * ACT-CLINEMM-TURN-OWNERSHIP-CLOSURE-01 / W2 RED-A
 *
 * RED witness: the FALSE USER HANDOFF ("Your turn") produced by the
 * canonical straggler writer
 * `session-event-turn-complete-resumable-straggler-preserve`.
 *
 * THE INCIDENT (immutable anchor)
 *
 *   incident : manual-incident-mxa5rjcl-1-9ikgbj
 *   task     : 1796456891265_dfx7i  (epoch 4)
 *   run      : run_speTI9vS
 *   head     : 46bd2ef2eb2b4e5c4cfe590780b97bd64c306b55
 *   transition: streaming -> awaiting_followup
 *   writer   : session-event-turn-complete-resumable-straggler-preserve
 *   sequence : 74537
 *
 *   The runtime was interrupted (two `run_abort_requested` events). NO
 *   operator cancellation was requested and NO genuine user-input
 *   obligation existed. The canonical runtime shadow read `completed`
 *   while the host phase read `streaming`, and the host phase was then
 *   driven to `awaiting_followup` — the "Your turn" projection — by
 *   the straggler writer, with NO continuation obligation registered
 *   and NO successor dispatched.
 *
 *   PRECISION (CORRECTION-01): the historical incident anchor above is
 *   quoted as recorded. This witness asserts the PHASE-WRITE OUTCOME at the
 *   production seam; it does NOT observe a continuation-dispatch channel,
 *   so it does NOT witness an exact dispatch cardinality. The historical
 *   attribution of the incident to site A versus site B is UNRESOLVED (see
 *   `docs/acts/ACT-CLINEMM-TURN-OWNERSHIP-CLOSURE-01/causality-report.md`
 *   CORRECTION-01 §0); this witness covers BOTH current-source sites —
 *   RED-A-01 (site A) and RED-A-03 (site B).
 *
 * THE CONTRACT UNDER TEST (ACT W2, "RED-A: False user handoff")
 *
 *   Given:
 *     - an autonomous task whose run ENDED WITHOUT a committed
 *       terminal response (the model never declared completion),
 *     - a runtime INTERRUPTION (`done` with reason "aborted") rather
 *       than a genuine, user-owned yield,
 *     - no operator cancellation,
 *
 *   Then:
 *     the task must NOT be committed to `awaiting_followup` (the "Your
 *     turn" handoff) by the straggler writer. The truthful production
 *     affordance for "the run was abandoned before it produced a
 *     terminal response" is the EXISTING `resumable` phase — the same
 *     phase the cancel path and the containment-failure hold already
 *     publish.
 *
 * WHY THIS IS THE RIGHT PLACE
 *
 *   `awaiting_followup` is a USER-OWNED yield: it asserts "the agent
 *   stopped on its own terms; the operator may respond". An INTERRUPTED
 *   run asserts the opposite — nobody chose to stop. Production already
 *   distinguishes these two facts for the operator-cancel case (the
 *   cancel path writes `resumable` directly and the turn-complete
 *   straggler guard preserves it). The INTERNAL interruption case has
 *   no such distinction: `done(reason:"aborted")` and
 *   `done(reason:"completed")` reach the SAME "no committed terminal
 *   response" branch and commit the SAME `awaiting_followup`.
 *
 * REPRODUCTION CLASS: SYNTHETIC_REAL.
 *
 *   Every seam under test is REAL production code:
 *     - `SdkSessionEventCoordinator` (the canonical owner)
 *     - `TurnStateTracker` (the canonical turn-phase store)
 *     - `MessageTranslatorState` + `translateSessionEvent` (the REAL
 *       translator — the abort reason really is translated)
 *
 *   The straggler writer is NEVER stubbed: the phase is committed by
 *   the production code path and the witness only OBSERVES it.
 *
 * THIS FILE IS A RED-ONLY WITNESS.
 *
 *   It asserts the REQUIRED contract, so it FAILS against the
 *   unmodified production tree (the defect is present) and PASSES once
 *   the bounded repair lands. It is therefore excluded from the base
 *   vitest config and run EXPLICITLY:
 *
 *   cd apps/vscode && bun node_modules/vitest/vitest.mjs run \
 *     --config vitest.config.ts \
 *     src/sdk/__tests__/turn-ownership-closure01.red-a.test.ts
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"

vi.mock("@/shared/services/Logger", () => ({
	Logger: {
		error: vi.fn(),
		log: vi.fn(),
		warn: vi.fn(),
		debug: vi.fn(),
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
// ---------------------------------------------------------------------------
// Harness
// ---------------------------------------------------------------------------

const ACTIVE_SESSION_ID = "1796456891265_dfx7i"
const ACTIVE_TASK_ID = "1796456891265_dfx7i"

interface Harness {
	readonly coordinator: SdkSessionEventCoordinator
	readonly tracker: TurnStateTracker
	readonly translatorState: MessageTranslatorState
	/** Every phase write observed through the canonical writer, in order. */
	readonly phaseWrites: () => readonly { phase: string; writerId: string | undefined }[]
	/** The committed phase at any point in time. */
	readonly currentPhase: () => string
}

function makeHarness(opts: { hasRunningBackgroundJobForOwner?: () => boolean } = {}): Harness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const phaseWrites: { phase: string; writerId: string | undefined }[] = []

	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () => ({
				sessionId: ACTIVE_SESSION_ID,
				sdkHost: {},
				unsubscribe: vi.fn(),
				startResult: { sessionId: ACTIVE_SESSION_ID },
				// The runtime is INACTIVE (`aborted`) when the turn
				// completes — exactly the LIVE incident state.
				isRunning: false,
			}),
			setRunning: vi.fn(),
		},
		messages: { appendAndEmit: vi.fn() },
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => ({ taskId: ACTIVE_TASK_ID }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((phase, anchorTs, writerId) => {
			phaseWrites.push({ phase, writerId })
			tracker.setWithWriter(phase, anchorTs, {
				writerId: (writerId ?? "unknown-legacy-writer") as never,
			})
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		getTurnPhase: () => tracker.currentPhase,
		getTurnPhaseWriterId: () => tracker.currentWriterId,
		translateSessionEvent,
		// The pending-prompt authority IS available and the queue IS
		// empty: the LIVE incident had no queued autonomous work.
		getPendingPromptCount: () => ({ available: true, count: 0 }),
		getActiveNotifyCount: () => 0,
		hasActiveNotify: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		hasRunningBackgroundJobForOwner: opts.hasRunningBackgroundJobForOwner ?? (() => false),
		getUnconsumedOwnedTerminalResultCount: () => 0,
		getUnconsumedOwnedTerminalJobIds: () => [],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
	} as unknown as SdkSessionEventCoordinatorOptions)

	return {
		coordinator,
		tracker,
		translatorState,
		phaseWrites: () => [...phaseWrites],
		currentPhase: () => tracker.currentPhase,
	}
}

const agentEvent = (sessionId: string, event: Record<string, unknown>) =>
	({
		type: "agent_event",
		payload: { sessionId, event: event as never },
	}) as never

/**
 * The RUNTIME INTERRUPTION. `done(reason: "aborted")` is the event
 * `LocalRuntimeHost.completeAbortedInteractiveTurn` dispatches when a
 * turn is aborted (`sdk/packages/core/src/runtime/host/local-runtime-host.ts`).
 *
 * The LIVE specimen's turn produced NO committed terminal response (the
 * model never declared completion), so the coordinator takes the
 * "done-without-completion" branch — the branch whose canonical writer
 * is `session-event-turn-complete-resumable-straggler-preserve`.
 */
async function emitInterruptedTurnDone(h: Harness): Promise<void> {
	await h.coordinator.handleSessionEvent(
		agentEvent(ACTIVE_SESSION_ID, {
			type: "done",
			reason: "aborted",
			text: "",
			iterations: 1,
		}),
	)
}

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
beforeEach(() => {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})
afterEach(() => {
	if (originalSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	}
})

describe("ACT-CLINEMM-TURN-OWNERSHIP-CLOSURE-01 / W2 RED-A", () => {
	it("RED-A-01: an interrupted run without a committed terminal response must NOT hand the turn to the operator", async () => {
		const h = makeHarness()

		await emitInterruptedTurnDone(h)

		// The USER-OWNED "Your turn" phase must NOT be committed for an
		// INTERRUPTED run: the operator never asked for the turn and the
		// run was abandoned, not yielded.
		expect(h.phaseWrites().filter((w) => w.phase === "awaiting_followup")).toHaveLength(0)
		// The TRUTHFUL stopped phase is published instead, through the
		// dedicated interrupted-run writer.
		const interruptedWrites = h
			.phaseWrites()
			.filter((w) => w.writerId === "session-event-turn-complete-interrupted-resumable")
		expect(interruptedWrites.length).toBe(1)
		expect(interruptedWrites[0].phase).toBe("resumable")
		expect(h.currentPhase()).toBe("resumable")
	})

	it("RED-A-03: an interrupted run whose owned job settles AFTER the turn termination must NOT hand the turn to the operator", async () => {
		// The SECOND event ordering required by the ACT:
		//   turn termination -> final job settlement.
		//
		// At the moment of the interruption the session still owns a
		// RUNNING asynchronous command, so the done-handler DEFERS the
		// handoff and registers the bounded `deferredContinuation`
		// marker. The owned job then reaches terminal settlement, and
		// the REAL production re-drive boundary
		// (`SdkSessionEventCoordinator.reevaluateDeferredContinuation`,
		// the method `Controller.maybeReevaluateDeferredContinuation`
		// invokes) releases the deferred handoff.
		//
		// The release MUST NOT commit the user-owned `awaiting_followup`
		// for an INTERRUPTED run: the operator never asked for the turn
		// and the run was abandoned, not yielded.
		let jobRunning = true
		const h = makeHarness({
			hasRunningBackgroundJobForOwner: () => jobRunning,
		})

		await emitInterruptedTurnDone(h)

		// The handoff was deferred (no `awaiting_followup` yet).
		expect(h.phaseWrites().filter((w) => w.phase === "awaiting_followup")).toHaveLength(0)

		// The owned job reaches terminal settlement; the REAL re-drive
		// boundary runs.
		jobRunning = false
		await h.coordinator.reevaluateDeferredContinuation()

		// The release must NOT hand the turn to the operator.
		expect(h.phaseWrites().filter((w) => w.phase === "awaiting_followup")).toHaveLength(0)
		const released = h.phaseWrites().filter((w) => w.writerId === "session-event-turn-complete-interrupted-resumable")
		expect(released.length).toBe(1)
		expect(released[0].phase).toBe("resumable")
		expect(h.currentPhase()).toBe("resumable")
	})

	it("RED-A-04 (discriminator): the abort classification is available at the decision boundary and is now PRESERVED through the translator", async () => {
		// THE SINGLE UNRESOLVED CAUSAL DISCRIMINATOR.
		//
		// Two questions must be separated:
		//   (1) Is the fact "this turn was INTERRUPTED, not yielded"
		//       AVAILABLE at the coordinator's decision boundary?
		//   (2) Is it REACHABLE by the authority that decides the phase?
		//
		// This test answers both EXECUTABLY, at the REAL seam.
		const abortedState = new MessageTranslatorState(new MessageIdMinter())
		const completedState = new MessageTranslatorState(new MessageIdMinter())

		const abortedResult = translateSessionEvent(
			agentEvent(ACTIVE_SESSION_ID, { type: "done", reason: "aborted", text: "", iterations: 1 }),
			abortedState,
		)
		const completedResult = translateSessionEvent(
			agentEvent(ACTIVE_SESSION_ID, { type: "done", reason: "completed", text: "", iterations: 1 }),
			completedState,
		)

		// (1) AVAILABLE: the RAW event still carries the classification.
		const abortedRaw = agentEvent(ACTIVE_SESSION_ID, {
			type: "done",
			reason: "aborted",
			text: "",
			iterations: 1,
		}) as unknown as { payload: { event: { reason: string } } }
		expect(abortedRaw.payload.event.reason).toBe("aborted")

		// (2) PRESERVED: the repair makes the interruption classification
		// REACHABLE by the authority that decides the phase. The
		// pre-repair observation was that these fields were IDENTICAL for
		// an interrupted turn and a genuine user-owned yield, so no
		// predicate could separate them.
		expect(abortedResult.turnComplete).toBe(completedResult.turnComplete)
		expect(abortedResult.sessionEnded).toBe(completedResult.sessionEnded)
		expect(abortedState.wasErrorSeen()).toBe(completedState.wasErrorSeen())
		expect(abortedState.wasAttemptCompletionSeen()).toBe(completedState.wasAttemptCompletionSeen())
		expect(abortedState.wasTerminalResponseCommittedThisTurn()).toBe(completedState.wasTerminalResponseCommittedThisTurn())
		// THE DISCRIMINATOR ITSELF: the interruption classification is now
		// DISTINCT between the two terminations.
		expect(abortedState.wasTurnInterrupted()).toBe(true)
		expect(completedState.wasTurnInterrupted()).toBe(false)
	})

	it("RED-A-02 (control): a genuine user-owned yield still hands the turn to the operator", async () => {
		const h = makeHarness()

		await h.coordinator.handleSessionEvent(
			agentEvent(ACTIVE_SESSION_ID, {
				type: "done",
				reason: "completed",
				text: "",
				iterations: 1,
			}),
		)

		const stragglerWrites = h
			.phaseWrites()
			.filter((w) => w.writerId === "session-event-turn-complete-resumable-straggler-preserve")
		expect(stragglerWrites.length).toBe(1)
		expect(stragglerWrites[0].phase).toBe("awaiting_followup")
		expect(h.currentPhase()).toBe("awaiting_followup")
	})
})
