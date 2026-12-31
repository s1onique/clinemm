/**
 * ACT-CLINEMM-OPD-01 — AUTHORITATIVE PAUSE REASON PROJECTION.
 *
 * THE DEFECT THIS WITNESS MEASURES
 * --------------------------------
 * At the pre-repair source the `resumable` phase told the operator THAT the
 * run stopped and nothing about WHY. Both operator surfaces rendered the
 * same generic state:
 *
 *   TaskHeader   -> taskHeaderPresentationStateLabel(...) -> "Paused"
 *   Resume panel -> BUTTON_CONFIGS.resume_task           -> "Resume Task"
 *
 * so an accepted explicit operator pause, an APPLIED execution-stagnation
 * recovery-exhausted stop and an interruption whose cause was never retained
 * were indistinguishable.
 *
 * THE PRODUCTION SEAM THIS WITNESS DRIVES (none of it is stubbed)
 * --------------------------------------------------------------
 *   - the REAL SDK abort-cause RETENTION (`observeSdkAbortCauseRecord` /
 *     `captureSdkAbortCauseSnapshot`, re-exported from the REAL SDK source
 *     by the `@cline/core` vitest stub);
 *   - the REAL host adapter `resolvePauseCauseForWriter`, which reads the
 *     retained abnormal-terminal snapshot of ONE session;
 *   - the REAL `TurnStateTracker.setWithWriter` mutation seam, which
 *     commits the cause WITH the phase and its seq;
 *   - the REAL operator projections: `taskHeaderPresentationStateLabel`
 *     (TaskHeader) and `pauseReasonPresentation` (resume panel).
 *
 * EVIDENCE CLASSIFICATION (honest)
 * --------------------------------
 *   - The retained runtime records are INJECTED (a synthetic incident-shaped
 *     record stream), so the RUNTIME side is SYNTHETIC_REAL — this is not a
 *     LIVE capture and it claims no live UI operation.
 *   - Everything the records then flow through is the REAL production code.
 */

import {
	_resetSdkAbortCauseRetention,
	captureSdkAbortCauseSnapshot,
	observeSdkAbortCauseRecord,
	setSdkAbortCauseRecordProvider,
} from "@cline/core"
import { ModelBehaviorTraceRecorder } from "@cline/shared"
import type { TurnState } from "@shared/ExtensionMessage"
import { pauseCauseLabel, pauseReasonPresentation } from "@shared/pause-reason"
import { beforeEach, describe, expect, it } from "vitest"
import { taskHeaderPresentationStateLabel } from "../../../webview-ui/src/components/chat/task-header/taskHeaderTelemetryHelpers"
import { MessageIdMinter } from "../message-id-minter"
import { getRetainedAppliedStopEvidence, resolvePauseCauseForWriter } from "../turn-abort-origin"
import { TurnStateTracker } from "../turn-state-tracker"

const SESSION_ID = "1797781701903_jjeyn"
const OTHER_SESSION_ID = "1797781701903_other1"
const TASK_ID = "conv_opd01_task"
const EPOCH = 4

const INTERRUPTED_WRITER = "session-event-turn-complete-interrupted-resumable"
const OPERATOR_CANCEL_WRITER = "controller-cancel-task"

/**
 * THE INCIDENT-SHAPED APPLIED STAGNATION STOP.
 *
 * Anchored to the OPD-01 incident accounting: threshold 5, final streak 5,
 * episode budget 2/2, run budget 3/4. The record stream is the runtime's OWN
 * `run_abort_requested` / `run_terminated` boundary — the snapshot the
 * retention persists is only created at the abnormal terminal status.
 */
function retainStagnationStop(sessionId: string = SESSION_ID): void {
	const recorder = new ModelBehaviorTraceRecorder()
	recorder.setEnabled(true)
	setSdkAbortCauseRecordProvider(() => recorder.getRecords())

	const observe =
		(event: "model_request_start" | "run_abort_requested" | "run_terminated") => (payload: Record<string, unknown>) => {
			const stored = recorder.record(event, { sessionId, runId: "run_CYPRp0H9", modelRequestId: "req_opd01" }, payload)
			observeSdkAbortCauseRecord(stored)
			captureSdkAbortCauseSnapshot(stored)
		}

	observe("model_request_start")({})
	observe("run_abort_requested")({
		abortOrigin: "runtime_controlled_stop",
		initiator: "agent_runtime",
		stopAuthority: "terminal_authority",
		stopReason: "execution_stagnation_recovery_exhausted",
		// ACT-CLINEMM-OPD-01-C3 (P10): the request's own evaluation identity,
		// matching the terminal record's applied evaluation identity below.
		stagnationTerminalEvaluationSeq: 1,
		stagnationUnproductiveRounds: 5,
		stagnationUnproductiveRoundThreshold: 5,
		stagnationEpisodeInstructionsInjected: 2,
		stagnationMaxRecoveryInstructions: 2,
		stagnationRunInstructionsInjected: 3,
		stagnationMaxTotalRecoveryInstructions: 4,
	})
	// ACT-CLINEMM-OPD-01-C2: the runtime's terminal record carries the
	// APPLICATION fact (`stagnationTerminalOutcome: "applied"`) and the
	// evaluation join identity — the request alone establishes nothing.
	observe("run_terminated")({
		status: "aborted",
		terminalPath: "controlled_stop",
		stopReason: "execution_stagnation_recovery_exhausted",
		stagnationTerminalOutcome: "applied",
		stagnationTerminalEvaluationSeq: 1,
	})
}

/** The run identity the fixtures above retain. */
const RETAINED_RUN_ID = "run_CYPRp0H9"

/**
 * An abort REQUEST that was NEVER APPLIED: the request is recorded, the run
 * never reaches an abnormal terminal status, so no snapshot is created.
 */
function retainUnappliedAbortRequest(sessionId: string = SESSION_ID): void {
	const recorder = new ModelBehaviorTraceRecorder()
	recorder.setEnabled(true)
	setSdkAbortCauseRecordProvider(() => recorder.getRecords())
	const stored = recorder.record(
		"run_abort_requested",
		{ sessionId, runId: "run_CYPRp0H9", modelRequestId: "req_opd01" },
		{
			abortOrigin: "runtime_controlled_stop",
			initiator: "agent_runtime",
			stopAuthority: "terminal_authority",
			stopReason: "execution_stagnation_recovery_exhausted",
		},
	)
	observeSdkAbortCauseRecord(stored)
	captureSdkAbortCauseSnapshot(stored)
}

/** The REAL production tracker wired to the REAL host pause-cause resolver. */
function makeTracker(sessionId: string | undefined = SESSION_ID): TurnStateTracker {
	return new TurnStateTracker(new MessageIdMinter(), (writerId, expectedOccurrence) =>
		resolvePauseCauseForWriter(writerId, sessionId, expectedOccurrence),
	)
}

/**
 * Commit one `resumable` transition through the REAL mutation seam.
 *
 * ACT-CLINEMM-OPD-01-C2: the expected interruption occurrence is supplied by
 * the ACCEPTED transition.
 */
function commitResumable(tracker: TurnStateTracker, writerId: string, interruptionOccurrence?: string): TurnState {
	tracker.setWithWriter("resumable", undefined, {
		writerId: writerId as never,
		taskId: TASK_ID,
		epoch: EPOCH,
		...(interruptionOccurrence !== undefined ? { interruptionOccurrence } : {}),
	})
	return tracker.get()
}

beforeEach(() => {
	_resetSdkAbortCauseRetention()
})

describe("ACT-CLINEMM-OPD-01 — authoritative pause reason projection", () => {
	it("R2: an APPLIED stagnation stop projects 'Paused due to stagnation' on BOTH surfaces, with the budgets distinct", () => {
		retainStagnationStop()
		const tracker = makeTracker()
		tracker.setWithWriter("streaming", undefined, {
			writerId: "task-start-init-task" as never,
			taskId: TASK_ID,
			epoch: EPOCH,
		})
		const turnState = commitResumable(tracker, INTERRUPTED_WRITER, RETAINED_RUN_ID)

		// THE CAUSE reached the committed wire state, stamped with the SAME
		// committed transition identity.
		expect(turnState.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		expect(turnState.pauseReason?.seq).toBe(turnState.seq)
		expect(turnState.pauseReason?.taskId).toBe(TASK_ID)
		expect(turnState.pauseReason?.epoch).toBe(EPOCH)
		expect(turnState.pauseReason?.writerId).toBe(INTERRUPTED_WRITER)

		// THE DETAIL is the APPLIED evidence: 5/5 streak, 2/2 EPISODE and
		// 3/4 RUN — the two budgets stay DISTINCT.
		const detail = turnState.pauseReason?.detail
		expect(detail?.finalUnproductiveRounds).toBe(5)
		expect(detail?.unproductiveRoundThreshold).toBe(5)
		expect(detail?.episodeRecoveryCharged).toBe(2)
		expect(detail?.episodeRecoveryLimit).toBe(2)
		expect(detail?.runRecoveryCharged).toBe(3)
		expect(detail?.runRecoveryLimit).toBe(4)

		// BOTH OPERATOR SURFACES agree, from the SAME shared mapping.
		const header = taskHeaderPresentationStateLabel(undefined, turnState)
		const panel = pauseReasonPresentation(turnState.pauseReason)
		expect(header.label).toBe("Paused due to stagnation")
		expect(panel.label).toBe(header.label)
		expect(panel.detail).toBe(
			"5 consecutive unproductive rounds (threshold 5) · 2/2 episode recovery attempts · 3/4 run recovery budget",
		)
		// The Resume affordance is untouched.
		expect(header.live).toBe(false)
		expect(header.glyph).toBe("↻")
	})

	it("R1: an accepted operator interruption projects 'Paused manually' with NO fabricated stagnation detail", () => {
		retainStagnationStop() // a previous run's stagnation evidence exists
		const tracker = makeTracker()
		const turnState = commitResumable(tracker, OPERATOR_CANCEL_WRITER)

		expect(turnState.pauseReason?.cause).toBe("operator_interruption")
		expect(taskHeaderPresentationStateLabel(undefined, turnState).label).toBe("Paused manually")
		expect(pauseReasonPresentation(turnState.pauseReason)).toEqual({ label: "Paused manually" })
		// No stagnation detail leaks from the earlier run's retained snapshot.
		expect(turnState.pauseReason?.detail).toBeUndefined()
	})

	it("R3: an abort REQUEST that was never applied does NOT label the state as confirmed stagnation", () => {
		retainUnappliedAbortRequest()
		expect(getRetainedAppliedStopEvidence(SESSION_ID)).toBeUndefined()
		const tracker = makeTracker()
		const turnState = commitResumable(tracker, INTERRUPTED_WRITER)

		// ACT-CLINEMM-OPD-02: the NEGATIVE ATTRIBUTION is preserved (no stop
		// cause is attributed — the legacy sentinel and no source occurrence),
		// and the operator surface now names the SPECIFIC integrity fault
		// instead of the generic phrase. It is still NOT a stagnation claim.
		expect(turnState.pauseReason?.cause).toBe("unavailable")
		expect(turnState.pauseReason?.sourceOccurrence).toBeUndefined()
		expect(turnState.pauseReason?.diagnosis).toEqual({
			kind: "integrity_fault",
			fault: "missing_expected_occurrence",
		})
		expect(taskHeaderPresentationStateLabel(undefined, turnState).label).toBe(
			"Paused — diagnosis fault: no expected execution occurrence",
		)
	})

	it("R3/R6: a FOREIGN session's applied stop never attributes its cause to this session's pause", () => {
		retainStagnationStop(OTHER_SESSION_ID)
		const tracker = makeTracker(SESSION_ID)
		const turnState = commitResumable(tracker, INTERRUPTED_WRITER)

		// ACT-CLINEMM-OPD-02: the FOREIGN session's cause is never attributed;
		// the surface names the specific integrity fault, not a foreign reason.
		expect(turnState.pauseReason?.cause).toBe("unavailable")
		expect(turnState.pauseReason?.sourceOccurrence).toBeUndefined()
		expect(turnState.pauseReason?.diagnosis).toEqual({
			kind: "integrity_fault",
			fault: "missing_expected_occurrence",
		})
		expect(pauseReasonPresentation(turnState.pauseReason).label).toBe(
			"Paused — diagnosis fault: no expected execution occurrence",
		)
	})

	it("R4: a legacy resumable state with no reason renders the truthful fallback and does not crash", () => {
		const legacy: TurnState = { phase: "resumable", seq: 7 }
		expect(taskHeaderPresentationStateLabel(undefined, legacy).label).toBe("Paused — reason unavailable")
		expect(pauseReasonPresentation(legacy.pauseReason)).toEqual({ label: "Paused — reason unavailable" })
		expect(pauseCauseLabel(undefined)).toBe("Paused — reason unavailable")
	})

	it("R5: resume then a new stop — the old pause never leaks and the new cause wins", () => {
		retainStagnationStop()
		const tracker = makeTracker()
		const first = commitResumable(tracker, INTERRUPTED_WRITER, RETAINED_RUN_ID)
		expect(first.pauseReason?.cause).toBe("execution_stagnation_exhausted")

		// RESUME: any later phase transition clears the pause explanation.
		tracker.setWithWriter("streaming", undefined, {
			writerId: "controller-ask-response" as never,
			taskId: TASK_ID,
			epoch: EPOCH,
		})
		expect(tracker.get().phase).toBe("streaming")
		expect(tracker.get().pauseReason).toBeUndefined()
		expect(taskHeaderPresentationStateLabel(undefined, tracker.get()).label).toBe("Working")

		// A NEW stop: the operator now pauses explicitly. The new cause wins.
		const second = commitResumable(tracker, OPERATOR_CANCEL_WRITER)
		expect(second.pauseReason?.cause).toBe("operator_interruption")
		expect(second.seq).toBeGreaterThan(first.seq)
		expect(taskHeaderPresentationStateLabel(undefined, second).label).toBe("Paused manually")
	})

	it("R7: completion, failure, approval and streaming are never reclassified as paused", () => {
		retainStagnationStop()
		const tracker = makeTracker()
		const matrix: ReadonlyArray<{
			phase: "streaming" | "awaiting_approval" | "completed" | "error" | "idle"
			label: string
		}> = [
			{ phase: "streaming", label: "Working" },
			{ phase: "awaiting_approval", label: "Approval" },
			{ phase: "completed", label: "Complete" },
			{ phase: "error", label: "Error" },
			{ phase: "idle", label: "Idle" },
		]
		for (const row of matrix) {
			tracker.setWithWriter(row.phase, undefined, {
				writerId: "session-event-turn-complete-completed" as never,
				taskId: TASK_ID,
				epoch: EPOCH,
			})
			const state = tracker.get()
			expect(state.pauseReason).toBeUndefined()
			expect(taskHeaderPresentationStateLabel(undefined, state).label).toBe(row.label)
			expect(taskHeaderPresentationStateLabel(undefined, state).label).not.toContain("Paused")
		}
	})

	it("R6: a late duplicate resumable write is idempotent and a stale projection cannot overwrite a newer phase", () => {
		retainStagnationStop()
		const tracker = makeTracker()
		const first = commitResumable(tracker, INTERRUPTED_WRITER, RETAINED_RUN_ID)
		const duplicate = commitResumable(tracker, INTERRUPTED_WRITER, RETAINED_RUN_ID)

		expect(duplicate.pauseReason?.cause).toBe(first.pauseReason?.cause)
		expect(duplicate.seq).toBeGreaterThan(first.seq)

		// The webview keeps the HIGHEST-seq TurnState, so an older snapshot
		// carrying a stale pause can never be the rendered one: the cause is
		// stamped with the SAME seq as the phase it explains.
		const newer = tracker.get()
		expect(newer.seq).toBe(duplicate.seq)
		expect(newer.pauseReason?.seq).toBe(newer.seq)
	})
})
