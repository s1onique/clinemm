/**
 * ACT-CLINEMM-OPD-01-C2 — TERMINAL APPLICATION AUTHORITY (witnesses).
 *
 * EVIDENCE CLASSIFICATION (honest)
 * --------------------------------
 *   - The runtime records are INJECTED (a synthetic, incident-shaped record
 *     stream). The runtime side is therefore SYNTHETIC_REAL — not a live
 *     capture, no live UI, no live operator session.
 *   - Everything the records flow through afterwards is REAL production code:
 *     the real abort-cause retention (`observeSdkAbortCauseRecord` /
 *     `captureSdkAbortCauseSnapshot`), the real host resolver
 *     (`resolvePauseCauseForWriter`), the real `TurnStateTracker` mutation
 *     seam, the real presentation helpers.
 *
 * WHAT C2 CHANGED (and these witnesses pin)
 * -----------------------------------------
 *   - NO latest-for-session lookup: the expected interruption occurrence is
 *     supplied by the ACCEPTED transition and must match the evidence's OWN
 *     identity exactly.
 *   - NO application inference from an abnormal terminal: the `run_terminated`
 *     record must establish the APPLICATION (`stagnationTerminalOutcome ===
 *     "applied"` at status `aborted`). A request is not an application.
 *   - NO consumed-occurrence cache and NO phase-equality duplicate heuristic:
 *     a `resumable` phase already being committed is not evidence that the
 *     next accepted transition is the same interruption.
 */

import {
	_resetSdkAbortCauseRetention,
	captureSdkAbortCauseSnapshot,
	getSdkAbortCauseSnapshots,
	observeSdkAbortCauseRecord,
	setSdkAbortCauseRecordProvider,
} from "@cline/core"
import { ModelBehaviorTraceRecorder } from "@cline/shared"
import { pauseReasonPresentation } from "@shared/pause-reason"
import { beforeEach, describe, expect, it } from "vitest"
import { taskHeaderPresentationStateLabel } from "../../../webview-ui/src/components/chat/task-header/taskHeaderTelemetryHelpers"
import { MessageIdMinter } from "../message-id-minter"
import { getRetainedAppliedStopEvidence, resolvePauseCauseForWriter } from "../turn-abort-origin"
import { TurnStateTracker } from "../turn-state-tracker"

const SESSION_ID = "1797790676122_opdc2"
const FOREIGN_SESSION_ID = "1797790676122_other"
const TASK_ID = "conv_opd01c2_task"
const EPOCH = 7

const INTERRUPTED_WRITER = "session-event-turn-complete-interrupted-resumable"
const CONTAINMENT_WRITER = "session-event-turn-complete-containment-failed-resumable"
const OPERATOR_CANCEL_WRITER = "controller-cancel-task"

type TraceEvent = "model_request_start" | "run_abort_requested" | "run_terminated"

type Observe = (event: TraceEvent, payload: Record<string, unknown>, identity?: Record<string, unknown>) => void

function makeRecorder(sessionId: string = SESSION_ID): Observe {
	const recorder = new ModelBehaviorTraceRecorder()
	recorder.setEnabled(true)
	setSdkAbortCauseRecordProvider(() => recorder.getRecords())
	return (event, payload, identity = {}) => {
		const stored = recorder.record(event, { sessionId, modelRequestId: "req_opdc2", ...identity }, payload)
		observeSdkAbortCauseRecord(stored)
		captureSdkAbortCauseSnapshot(stored)
	}
}

/**
 * Retain ONE APPLIED stagnation stop: the runtime's REAL producer shape —
 * a `run_abort_requested` REQUEST at the decision boundary and a
 * `run_terminated` record that carries the APPLICATION fact and its own
 * evaluation join identity.
 */
function retainAppliedStagnationStop(observe: Observe, runId: string, counts: Record<string, number> = STAGNATION_COUNTS): void {
	observe("model_request_start", {}, { runId })
	observe(
		"run_abort_requested",
		{
			abortOrigin: "runtime_controlled_stop",
			initiator: "agent_runtime",
			stopAuthority: "terminal_authority",
			stopReason: "execution_stagnation_recovery_exhausted",
			// ACT-CLINEMM-OPD-01-C3 (P10): the runtime's request boundary
			// records the evaluation identity it acted on, matching the
			// terminal boundary's applied evaluation identity. This is the
			// exact linkage the accounting detail joins through.
			stagnationTerminalEvaluationSeq: 11,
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
			stagnationTerminalEvaluationSeq: 11,
			stagnationTerminalApplication: { kind: "terminal_application", seq: 11 },
		},
		{ runId },
	)
}

function makeTracker(sessionId: string = SESSION_ID): TurnStateTracker {
	return new TurnStateTracker(new MessageIdMinter(), (writerId, expectedOccurrence) =>
		resolvePauseCauseForWriter(writerId, sessionId, expectedOccurrence),
	)
}

function commitResumable(tracker: TurnStateTracker, writerId: string, interruptionOccurrence?: string) {
	tracker.setWithWriter("resumable", undefined, {
		writerId: writerId as never,
		taskId: TASK_ID,
		epoch: EPOCH,
		...(interruptionOccurrence !== undefined ? { interruptionOccurrence } : {}),
	})
	return tracker.get()
}

function resumeToStreaming(tracker: TurnStateTracker): void {
	tracker.setWithWriter("streaming", undefined, {
		writerId: "controller-ask-response" as never,
		taskId: TASK_ID,
		epoch: EPOCH,
	})
}

beforeEach(() => {
	_resetSdkAbortCauseRetention()
})

const STAGNATION_COUNTS = {
	stagnationUnproductiveRounds: 5,
	stagnationUnproductiveRoundThreshold: 5,
	stagnationEpisodeInstructionsInjected: 2,
	stagnationMaxRecoveryInstructions: 2,
	stagnationRunInstructionsInjected: 3,
	stagnationMaxTotalRecoveryInstructions: 4,
}

describe("ACT-CLINEMM-OPD-01-C2 — terminal application authority", () => {
	it("E1: unconsumed A retained; B interrupted with NO B application => no A cause", () => {
		const observe = makeRecorder()
		retainAppliedStagnationStop(observe, "run_A")
		expect(getSdkAbortCauseSnapshots().length).toBe(1)

		const tracker = makeTracker()
		// Run A's pause is published by a writer that does not consult applied
		// evidence, so A's snapshot is NEVER consumed. ACT-CLINEMM-OPD-02: that
		// writer now carries its OWN host-owned cause — it is still NOT a
		// stagnation claim and never attributes A's applied stop.
		const first = commitResumable(tracker, CONTAINMENT_WRITER)
		expect(first.pauseReason?.cause).toBe("containment_hold")
		expect(first.pauseReason?.sourceOccurrence).toBeUndefined()
		expect(first.pauseReason?.detail).toBeUndefined()

		resumeToStreaming(tracker)

		// Run B: its own expected occurrence, for which NO applied outcome exists.
		// ACT-CLINEMM-OPD-02: negative attribution preserved (no cause, no source
		// occurrence, no detail) with the SPECIFIC integrity fault on the surface.
		const second = commitResumable(tracker, INTERRUPTED_WRITER, "run_B")
		expect(second.pauseReason?.cause).toBe("unavailable")
		expect(second.pauseReason?.sourceOccurrence).toBeUndefined()
		expect(second.pauseReason?.detail).toBeUndefined()
		expect(second.pauseReason?.diagnosis).toEqual({
			kind: "integrity_fault",
			fault: "no_matching_applied_terminal",
		})
		expect(taskHeaderPresentationStateLabel(undefined, second).label).toBe(
			"Paused — diagnosis fault: no matching applied terminal",
		)
	})

	it("E3: applied stagnation positive control (incident-shaped accounting: 5/5, 2/2, 3/4)", () => {
		const observe = makeRecorder()
		retainAppliedStagnationStop(observe, "run_3")

		const applied = getRetainedAppliedStopEvidence(SESSION_ID, "run_3")
		expect(applied?.terminalStatus).toBe("aborted")
		expect(applied?.stagnationTerminalOutcome).toBe("applied")
		expect(applied?.occurrence).toBe("run_3")

		const tracker = makeTracker()
		const state = commitResumable(tracker, INTERRUPTED_WRITER, "run_3")
		expect(state.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		expect(state.pauseReason?.sourceOccurrence).toBe("run_3")
		expect(state.pauseReason?.detail).toEqual({
			stopReasonCode: "execution_stagnation_recovery_exhausted",
			finalUnproductiveRounds: 5,
			unproductiveRoundThreshold: 5,
			episodeRecoveryCharged: 2,
			episodeRecoveryLimit: 2,
			runRecoveryCharged: 3,
			runRecoveryLimit: 4,
		})
		expect(taskHeaderPresentationStateLabel(undefined, state).label).toBe("Paused due to stagnation")
		expect(pauseReasonPresentation(state.pauseReason).detail).toContain("5 consecutive unproductive rounds")
	})

	it("E2: consumed A retained; B has its OWN applied stop => B's cause and detail only", () => {
		const observe = makeRecorder()
		retainAppliedStagnationStop(observe, "run_A", {
			...STAGNATION_COUNTS,
			stagnationUnproductiveRounds: 6,
			stagnationUnproductiveRoundThreshold: 6,
		})
		const tracker = makeTracker()
		const first = commitResumable(tracker, INTERRUPTED_WRITER, "run_A")
		expect(first.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		expect(first.pauseReason?.sourceOccurrence).toBe("run_A")

		resumeToStreaming(tracker)
		retainAppliedStagnationStop(observe, "run_B")

		const second = commitResumable(tracker, INTERRUPTED_WRITER, "run_B")
		expect(second.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		expect(second.pauseReason?.sourceOccurrence).toBe("run_B")
		expect(second.pauseReason?.detail?.finalUnproductiveRounds).toBe(5)
		expect(second.pauseReason?.detail?.unproductiveRoundThreshold).toBe(5)
	})

	it("E4a: a REQUEST that did not win the application establishes no cause (status failed)", () => {
		const observe = makeRecorder()
		observe("model_request_start", {}, { runId: "run_X" })
		observe(
			"run_abort_requested",
			{
				abortOrigin: "runtime_controlled_stop",
				initiator: "agent_runtime",
				stopAuthority: "terminal_authority",
				stopReason: "execution_stagnation_recovery_exhausted",
				...STAGNATION_COUNTS,
			},
			{ runId: "run_X" },
		)
		observe(
			"run_terminated",
			{ status: "failed", terminalPath: "provider_error", errorName: "APIConnectionError" },
			{ runId: "run_X" },
		)

		const state = commitResumable(makeTracker(), INTERRUPTED_WRITER, "run_X")
		expect(state.pauseReason?.cause).toBe("unavailable")
		expect(state.pauseReason?.detail).toBeUndefined()
	})

	it("E4b: a REQUEST whose terminal outcome is `requested`/`not_applied` establishes no cause", () => {
		for (const outcome of ["requested", "not_applied"]) {
			_resetSdkAbortCauseRetention()
			const observe = makeRecorder()
			observe("model_request_start", {}, { runId: "run_Y" })
			observe(
				"run_abort_requested",
				{
					abortOrigin: "runtime_controlled_stop",
					initiator: "agent_runtime",
					stopAuthority: "terminal_authority",
					stopReason: "execution_stagnation_recovery_exhausted",
				},
				{ runId: "run_Y" },
			)
			observe(
				"run_terminated",
				{ status: "aborted", stopReason: "execution_stagnation_recovery_exhausted", stagnationTerminalOutcome: outcome },
				{ runId: "run_Y" },
			)
			const state = commitResumable(makeTracker(), INTERRUPTED_WRITER, "run_Y")
			expect(state.pauseReason?.cause).toBe("unavailable")
		}
	})

	it("E4c: split fields across two requests cannot compose", () => {
		const observe = makeRecorder()
		observe("model_request_start", {}, { runId: "run_S" })
		observe(
			"run_abort_requested",
			{ abortOrigin: "runtime_controlled_stop", stopAuthority: "terminal_authority" },
			{ runId: "run_S" },
		)
		observe("run_abort_requested", { stopReason: "execution_stagnation_recovery_exhausted" }, { runId: "run_S" })
		observe(
			"run_terminated",
			{ status: "aborted", stopReason: "execution_stagnation_recovery_exhausted", stagnationTerminalOutcome: "requested" },
			{ runId: "run_S" },
		)
		const state = commitResumable(makeTracker(), INTERRUPTED_WRITER, "run_S")
		expect(state.pauseReason?.cause).toBe("unavailable")
	})

	it("E5: missing expected occurrence, foreign run/session, ambiguity => unavailable", () => {
		const observe = makeRecorder()
		retainAppliedStagnationStop(observe, "run_A")

		// No expected occurrence supplied at all: the transition cannot bind.
		expect(resolvePauseCauseForWriter(INTERRUPTED_WRITER, SESSION_ID, undefined)?.cause).toBe("unavailable")
		// Foreign run identity.
		expect(resolvePauseCauseForWriter(INTERRUPTED_WRITER, SESSION_ID, "run_other")?.cause).toBe("unavailable")
		// Foreign session identity.
		expect(resolvePauseCauseForWriter(INTERRUPTED_WRITER, FOREIGN_SESSION_ID, "run_A")?.cause).toBe("unavailable")
		// Missing session identity.
		expect(resolvePauseCauseForWriter(INTERRUPTED_WRITER, undefined, "run_A")?.cause).toBe("unavailable")
		// The exact identity still resolves (positive control).
		expect(resolvePauseCauseForWriter(INTERRUPTED_WRITER, SESSION_ID, "run_A")?.cause).toBe("execution_stagnation_exhausted")

		// AMBIGUOUS: a second retained snapshot claiming the SAME occurrence.
		retainAppliedStagnationStop(observe, "run_A")
		expect(getSdkAbortCauseSnapshots().length).toBe(2)
		expect(resolvePauseCauseForWriter(INTERRUPTED_WRITER, SESSION_ID, "run_A")?.cause).toBe("unavailable")
	})

	it("E6: accepted operator interruption is positive; a non-operator writer cannot invent it", () => {
		const tracker = makeTracker()
		const manual = commitResumable(tracker, OPERATOR_CANCEL_WRITER)
		expect(manual.pauseReason?.cause).toBe("operator_interruption")
		expect(taskHeaderPresentationStateLabel(undefined, manual).label).toBe("Paused manually")

		resumeToStreaming(tracker)
		// A writer that is neither an operator writer nor the runtime
		// interruption writer cannot INVENT the operator interruption. ACT-CLINEMM-
		// OPD-02: it now carries its own host-owned cause instead of the generic
		// phrase — and still never operator_interruption.
		const other = commitResumable(tracker, CONTAINMENT_WRITER, "run_A")
		expect(other.pauseReason?.cause).toBe("containment_hold")
		expect(other.pauseReason?.cause).not.toBe("operator_interruption")
	})

	it("E7a: duplicate of the SAME accepted application is idempotent for its explanation", () => {
		const observe = makeRecorder()
		retainAppliedStagnationStop(observe, "run_A")
		const tracker = makeTracker()
		const first = commitResumable(tracker, INTERRUPTED_WRITER, "run_A")
		const duplicate = commitResumable(tracker, INTERRUPTED_WRITER, "run_A")
		expect(first.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		expect(duplicate.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		expect(duplicate.pauseReason?.sourceOccurrence).toBe("run_A")
		expect(duplicate.pauseReason?.seq).toBeGreaterThan(first.pauseReason?.seq ?? -1)
	})

	it("E7b: same phase is NOT the same occurrence — a new interruption in the same resumable phase gets no old cause", () => {
		const observe = makeRecorder()
		retainAppliedStagnationStop(observe, "run_A")
		const tracker = makeTracker()
		expect(commitResumable(tracker, INTERRUPTED_WRITER, "run_A").pauseReason?.cause).toBe("execution_stagnation_exhausted")

		// A second accepted interruption in the SAME committed phase, whose own
		// expected occurrence has no applied outcome.
		const second = commitResumable(tracker, INTERRUPTED_WRITER, "run_B")
		expect(second.pauseReason?.cause).toBe("unavailable")
		expect(second.pauseReason?.sourceOccurrence).toBeUndefined()
	})

	it("E7c: a resumed execution clears the pause explanation; the newest accepted state wins", () => {
		const observe = makeRecorder()
		retainAppliedStagnationStop(observe, "run_A")
		const tracker = makeTracker()
		const paused = commitResumable(tracker, INTERRUPTED_WRITER, "run_A")
		expect(paused.pauseReason?.cause).toBe("execution_stagnation_exhausted")

		resumeToStreaming(tracker)
		expect(tracker.get().phase).toBe("streaming")
		expect(tracker.get().pauseReason).toBeUndefined()
	})

	it("E10: invalid bounded counts are rejected (absent), never rounded or fabricated", () => {
		const observe = makeRecorder()
		retainAppliedStagnationStop(observe, "run_A", {
			...STAGNATION_COUNTS,
			stagnationUnproductiveRounds: 5.5,
			stagnationUnproductiveRoundThreshold: -1,
			stagnationEpisodeInstructionsInjected: Number.NaN,
		})
		const state = commitResumable(makeTracker(), INTERRUPTED_WRITER, "run_A")
		expect(state.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		expect(state.pauseReason?.detail?.finalUnproductiveRounds).toBeUndefined()
		expect(state.pauseReason?.detail?.unproductiveRoundThreshold).toBeUndefined()
		expect(state.pauseReason?.detail?.episodeRecoveryCharged).toBeUndefined()
		// The valid fields are still reported truthfully.
		expect(state.pauseReason?.detail?.episodeRecoveryLimit).toBe(2)
		expect(state.pauseReason?.detail?.runRecoveryCharged).toBe(3)
		expect(state.pauseReason?.detail?.runRecoveryLimit).toBe(4)
	})
})
