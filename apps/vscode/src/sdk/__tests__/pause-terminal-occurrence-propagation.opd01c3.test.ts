/**
 * ACT-CLINEMM-OPD-01-C3 — TERMINAL OCCURRENCE PROPAGATION (W1/W2 witnesses).
 *
 * EVIDENCE CLASSIFICATION (honest)
 * --------------------------------
 *   - The runtime trace records are INJECTED at the recorder boundary
 *     (SYNTHETIC_REAL, incident-shaped). No live provider run, no live UI.
 *   - The retention (`observeSdkAbortCauseRecord` / `captureSdkAbortCauseSnapshot`),
 *     the message translator (`translateSessionEvent`), the coordinator
 *     (`SdkSessionEventCoordinator` — the REAL Q5 deferred marker + release),
 *     the turn-state tracker and the host resolver (`resolvePauseCauseForWriter`)
 *     are REAL production code. The harness wires them exactly as
 *     `SdkController` does (`writerIdentity` = {writerId, taskId: sessionId,
 *     epoch} + the accepted interruption occurrence).
 *
 * WHAT THIS FILE PINS
 * -------------------
 *   R1 — POSITIVE PRODUCTION INGRESS. The accepted interruption transition
 *        must carry the terminal occurrence so the host resolver can bind the
 *        REAL applied stagnation stop. Before the repair the coordinator
 *        supplied NO occurrence and the operator got "Paused — reason
 *        unavailable" for an applied stagnation stop.
 *   R2 — RECOVERY-ACCOUNTING JOIN. Supplemental counts may only be borrowed
 *        from a request record that is linked to the APPLIED evaluation.
 *        A numeric evaluation key's mere presence is not a match.
 */

import {
	_resetSdkAbortCauseRetention,
	captureSdkAbortCauseSnapshot,
	observeSdkAbortCauseRecord,
	setSdkAbortCauseRecordProvider,
} from "@cline/core"
import { ModelBehaviorTraceRecorder } from "@cline/shared"
import { pauseReasonPresentation } from "@shared/pause-reason"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { resolvePauseCauseForWriter } from "../turn-abort-origin"
import { TurnStateTracker } from "../turn-state-tracker"

vi.mock("@/shared/services/Logger", () => ({
	Logger: {
		error: vi.fn(),
		log: vi.fn(),
		warn: vi.fn(),
		debug: vi.fn(),
	},
}))

const SESSION_ID = "1797791479176_opdc3"
const TASK_ID = "conv_opd01c3_task"
const RUN_ID = "run_opd01c3_A"

const INTERRUPTED_WRITER = "session-event-turn-complete-interrupted-resumable"

const STAGNATION_COUNTS = {
	stagnationUnproductiveRounds: 5,
	stagnationUnproductiveRoundThreshold: 5,
	stagnationEpisodeInstructionsInjected: 2,
	stagnationMaxRecoveryInstructions: 2,
	stagnationRunInstructionsInjected: 3,
	stagnationMaxTotalRecoveryInstructions: 4,
}

type TraceEvent = "model_request_start" | "run_abort_requested" | "run_terminated"
type Observe = (event: TraceEvent, payload: Record<string, unknown>, identity?: Record<string, unknown>) => void

function makeRecorder(sessionId: string = SESSION_ID): Observe {
	const recorder = new ModelBehaviorTraceRecorder()
	recorder.setEnabled(true)
	setSdkAbortCauseRecordProvider(() => recorder.getRecords())
	return (event, payload, identity = {}) => {
		const stored = recorder.record(event, { sessionId, modelRequestId: "req_opdc3", ...identity }, payload)
		observeSdkAbortCauseRecord(stored)
		captureSdkAbortCauseSnapshot(stored)
	}
}

/**
 * Retain ONE APPLIED stagnation stop at the runtime's own producer shape:
 * a `run_abort_requested` REQUEST at the decision boundary (carrying its own
 * evaluation join identity AND the bounded accounting) and a `run_terminated`
 * record that carries the APPLICATION fact and the SAME evaluation identity.
 */
function retainAppliedStagnationStop(
	observe: Observe,
	runId: string,
	counts: Record<string, number> = STAGNATION_COUNTS,
	terminalEvaluationSeq = 11,
): void {
	observe("model_request_start", {}, { runId })
	observe(
		"run_abort_requested",
		{
			abortOrigin: "runtime_controlled_stop",
			initiator: "agent_runtime",
			stopAuthority: "terminal_authority",
			stopReason: "execution_stagnation_recovery_exhausted",
			stagnationTerminalEvaluationSeq: terminalEvaluationSeq,
			...counts,
		},
		{ runId },
	)
	observe(
		"run_terminated",
		{
			status: "aborted",
			stopReason: "execution_stagnation_recovery_exhausted",
			stagnationTerminalOutcome: "applied",
			stagnationTerminalEvaluationSeq: terminalEvaluationSeq,
			stagnationTerminalApplication: { kind: "terminal_application", seq: terminalEvaluationSeq },
		},
		{ runId },
	)
}

interface Harness {
	readonly coordinator: SdkSessionEventCoordinator
	readonly tracker: TurnStateTracker
	readonly translatorState: MessageTranslatorState
}

/**
 * The REAL SdkController wiring, mirrored:
 *   - the tracker resolver is `resolvePauseCauseForWriter(writerId,
 *     activeSessionId, expectedOccurrence)` (SdkController L2508);
 *   - the `setTurnPhase` wrapper builds `writerIdentity(writerId)` =
 *     {writerId, taskId: sessionId, epoch} (SdkController L2079-2093) and —
 *     after the repair — carries the accepted interruption occurrence.
 */
function makeHarness(opts: { hasRunningBackgroundJobForOwner?: () => boolean } = {}): Harness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter, (writerId, expectedOccurrence) =>
		resolvePauseCauseForWriter(writerId, SESSION_ID, expectedOccurrence),
	)
	const translatorState = new MessageTranslatorState(minter)

	const writerIdentity = (writerId: string, occurrence?: string) => ({
		writerId: writerId as never,
		taskId: SESSION_ID,
		epoch: minter.epoch,
		...(occurrence !== undefined ? { interruptionOccurrence: occurrence } : {}),
	})

	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () => ({
				sessionId: SESSION_ID,
				sdkHost: {},
				unsubscribe: vi.fn(),
				startResult: { sessionId: SESSION_ID },
				isRunning: false,
			}),
			setRunning: vi.fn(),
		},
		messages: { appendAndEmit: vi.fn() },
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => ({ taskId: TASK_ID }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((phase, anchorTs, writerId, interruptionOccurrence) => {
			tracker.setWithWriter(phase, anchorTs, writerIdentity(writerId ?? "unknown-legacy-writer", interruptionOccurrence))
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		getTurnPhase: () => tracker.currentPhase,
		getTurnPhaseWriterId: () => tracker.currentWriterId,
		translateSessionEvent,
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

	return { coordinator, tracker, translatorState }
}

const agentEvent = (sessionId: string, event: Record<string, unknown>) =>
	({
		type: "agent_event",
		payload: { sessionId, event: event as never },
	}) as never

/**
 * ACT-CLINEMM-OPD-03-C3 — THE RUNTIME'S OWN COMMITTED APPLIED-STOP FACT.
 *
 * These witnesses were qualified under the pre-C3 evidence contract, where the
 * retained DIAGNOSTIC trace was the applied-stop source. Under C3 (I10) the
 * lifecycle classification route admits the runtime's committed operational
 * applied-stop fact ONLY — diagnostics are observational and may never grant
 * applied-stop or terminal authority.
 *
 * The real runtime now carries that fact on the SAME interrupted `done` event
 * (`event.appliedStop`, decoded strictly by `readAppliedStopRecord`), so the
 * witnesses supply it through that production carrier. The retained trace is
 * still injected and still supplies the pause-reason DETAIL projection through
 * the incumbent OPD-01 route — nothing is weakened, the evidence source is
 * rebound to the superseding contract.
 */
const appliedStopRecord = (runId: string) => ({
	schemaVersion: 1 as const,
	runId,
	terminalStatus: "aborted" as const,
	applicationOutcome: "applied" as const,
	abortOrigin: "runtime_controlled_stop",
	stopAuthority: "terminal_authority",
	stopReason: "execution_stagnation_recovery_exhausted",
})

/** The runtime's INTERRUPTED terminal event, carrying its own run identity. */
async function emitInterruptedTurnDone(h: Harness, runId: string | undefined): Promise<void> {
	await h.coordinator.handleSessionEvent(
		agentEvent(SESSION_ID, {
			type: "done",
			reason: "aborted",
			text: "",
			iterations: 1,
			...(runId !== undefined ? { runId, appliedStop: appliedStopRecord(runId) } : {}),
		}),
	)
}

beforeEach(() => {
	_resetSdkAbortCauseRetention()
})

describe("ACT-CLINEMM-OPD-01-C3 — terminal occurrence propagation", () => {
	it("R1 (RED): an APPLIED stagnation stop reached through the REAL accepted interruption path is KNOWN to the operator", async () => {
		const observe = makeRecorder()
		retainAppliedStagnationStop(observe, RUN_ID)

		let jobRunning = true
		const h = makeHarness({ hasRunningBackgroundJobForOwner: () => jobRunning })

		// The runtime interrupts the run: `done(reason:"aborted")` carrying the
		// execution-run identity the terminal application belongs to.
		await emitInterruptedTurnDone(h, RUN_ID)

		// The owned job settles; the REAL Q5 deferred release commits the pause.
		jobRunning = false
		h.coordinator.reevaluateDeferredContinuation()

		const state = h.tracker.get()
		expect(state.phase).toBe("resumable")
		expect(h.tracker.currentWriterId).toBe(INTERRUPTED_WRITER)

		// THE DEFECT: production supplied no expected occurrence, so the
		// applied stagnation stop degraded to `unavailable`.
		expect(state.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		expect(state.pauseReason?.sourceOccurrence).toBe(RUN_ID)
		expect(state.pauseReason?.detail).toEqual({
			stopReasonCode: "execution_stagnation_recovery_exhausted",
			finalUnproductiveRounds: 5,
			unproductiveRoundThreshold: 5,
			episodeRecoveryCharged: 2,
			episodeRecoveryLimit: 2,
			runRecoveryCharged: 3,
			runRecoveryLimit: 4,
		})
		expect(pauseReasonPresentation(state.pauseReason).label).toBe("Paused due to stagnation")
	})

	it("R2 (RED): a request record that is NOT linked to the applied evaluation cannot donate its accounting counts", async () => {
		const observe = makeRecorder()
		// A PREVIOUS request (evaluation 9) carries the accounting; the APPLIED
		// terminal record belongs to evaluation 11 and there is NO request for it.
		observe("model_request_start", {}, { runId: RUN_ID })
		observe(
			"run_abort_requested",
			{
				abortOrigin: "runtime_controlled_stop",
				initiator: "agent_runtime",
				stopAuthority: "terminal_authority",
				stopReason: "execution_stagnation_recovery_exhausted",
				stagnationTerminalEvaluationSeq: 9,
				...STAGNATION_COUNTS,
			},
			{ runId: RUN_ID },
		)
		observe(
			"run_terminated",
			{
				status: "aborted",
				stopReason: "execution_stagnation_recovery_exhausted",
				stagnationTerminalOutcome: "applied",
				stagnationTerminalEvaluationSeq: 11,
			},
			{ runId: RUN_ID },
		)

		const h = makeHarness()
		await emitInterruptedTurnDone(h, RUN_ID)

		const state = h.tracker.get()
		// The HEADLINE cause is still established by the applied terminal record.
		expect(state.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		// The DETAIL must NOT be borrowed from the mismatched request.
		expect(state.pauseReason?.detail?.finalUnproductiveRounds).toBeUndefined()
		expect(state.pauseReason?.detail?.episodeRecoveryCharged).toBeUndefined()
		expect(state.pauseReason?.detail?.runRecoveryCharged).toBeUndefined()
	})
})
