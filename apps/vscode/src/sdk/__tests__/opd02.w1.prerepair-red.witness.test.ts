/**
 * ACT-CLINEMM-OPD-02 — W1 PRE-REPAIR RED WITNESS (isolated; OWN route config
 * `vitest.config.opd02red.ts`; EXCLUDED from the base suite).
 *
 * THE DEFECT THIS WITNESS ASSERTS
 * -------------------------------
 * Seven production writers can commit the `resumable` phase. The PRE-REPAIR
 * `@shared/pause-reason` taxonomy classifies ONLY two writer identities
 * (`controller-cancel-task`, `task-control-cancel-no-active-session`) and only
 * a handful of applied-stop tuples. Every OTHER accepted resumable publication
 * — the host-owned mode switch, the containment hold, the BCB completion-barrier
 * hold, the restore/resume ask — therefore resolves to the generic `unavailable`
 * cause and BOTH operator surfaces render the generic label
 * "Paused — reason unavailable". An APPLIED runtime stop whose declared reason
 * is outside the pre-repair tuple vocabulary degrades the same way even though
 * the applied evidence is COMPLETE.
 *
 * THIS FILE ASSERTS THE DEFECT ON PURPOSE: it is EXPECTED TO PASS against the
 * UNMODIFIED (HEAD) production tree and EXPECTED TO FAIL once the repair lands.
 * It is therefore NOT part of the post-repair GREEN gate.
 *
 * THE REAL PRODUCTION SEAM DRIVEN (nothing is stubbed):
 *   - the REAL compiled `@cline/core` abort-cause RETENTION;
 *   - the REAL host adapter `resolvePauseCauseForWriter`;
 *   - the REAL `TurnStateTracker.setWithWriter` mutation seam;
 *   - the REAL selection rule `selectSelectedPauseReason`;
 *   - the REAL operator projections `taskHeaderPresentationStateLabel`
 *     (TaskHeader) and `pauseReasonPresentation` (resume panel).
 *
 * CLASSIFICATION: the retained runtime records are INJECTED (SYNTHETIC_REAL);
 * everything they flow through is REAL production code. NOT LIVE.
 */
import {
	_resetSdkAbortCauseRetention,
	captureSdkAbortCauseSnapshot,
	observeSdkAbortCauseRecord,
	setSdkAbortCauseRecordProvider,
} from "@cline/core"
import { ModelBehaviorTraceRecorder } from "@cline/shared"
import type { TurnState } from "@shared/ExtensionMessage"
import { pauseReasonPresentation, RUNTIME_INTERRUPTION_WRITER } from "@shared/pause-reason"
import { describe, expect, it } from "vitest"
import { selectSelectedPauseReason } from "../../../webview-ui/src/components/chat/pause-reason-selection"
import { taskHeaderPresentationStateLabel } from "../../../webview-ui/src/components/chat/task-header/taskHeaderTelemetryHelpers"
import { MessageIdMinter } from "../message-id-minter"
import { resolvePauseCauseForWriter } from "../turn-abort-origin"
import { TurnStateTracker } from "../turn-state-tracker"

const SESSION_ID = "1798900000000_opd02w1"
const TASK_ID = "conv_opd02_w1_task"
const EPOCH = 7
const RETAINED_RUN_ID = "run_OPD02w1"
const GENERIC_LABEL = "Paused — reason unavailable"

/** Retain ONE applied runtime stop record-stream for a session. */
function retainAppliedStop(
	sessionId: string,
	declared: Record<string, unknown>,
	terminal: Record<string, unknown>,
	runId: string = RETAINED_RUN_ID,
): void {
	const recorder = new ModelBehaviorTraceRecorder()
	recorder.setEnabled(true)
	setSdkAbortCauseRecordProvider(() => recorder.getRecords())
	const observe =
		(event: "model_request_start" | "run_abort_requested" | "run_terminated") => (payload: Record<string, unknown>) => {
			const stored = recorder.record(event, { sessionId, runId, modelRequestId: "req_opd02" }, payload)
			observeSdkAbortCauseRecord(stored)
			captureSdkAbortCauseSnapshot(stored)
		}
	observe("model_request_start")({})
	observe("run_abort_requested")(declared)
	observe("run_terminated")(terminal)
}

/** The REAL production tracker wired to the REAL host pause-cause resolver. */
function makeTracker(sessionId: string | undefined = SESSION_ID): TurnStateTracker {
	return new TurnStateTracker(new MessageIdMinter(), (writerId, expectedOccurrence) =>
		resolvePauseCauseForWriter(writerId, sessionId, expectedOccurrence),
	)
}

/** Commit one `resumable` transition through the REAL mutation seam. */
function commitResumable(tracker: TurnStateTracker, writerId: string, interruptionOccurrence?: string): TurnState {
	tracker.setWithWriter("resumable", undefined, {
		writerId: writerId as never,
		taskId: TASK_ID,
		epoch: EPOCH,
		...(interruptionOccurrence !== undefined ? { interruptionOccurrence } : {}),
	})
	return tracker.get()
}

/** The TWO real operator surfaces, from the SAME committed publication. */
function twoSurfaceOutput(turnState: TurnState): { header: string; panel: string; selectedCause: string } {
	const header = taskHeaderPresentationStateLabel(undefined, turnState).label
	const selected = selectSelectedPauseReason(turnState, undefined)
	const panel = pauseReasonPresentation(selected).label
	return { header, panel, selectedCause: selected?.cause ?? "none" }
}

describe("ACT-CLINEMM-OPD-02 W1 PRE-REPAIR RED — the generic fallback defect", () => {
	it("RED A: every host-owned resumable writer collapses to the GENERIC unavailable cause on BOTH surfaces", () => {
		const routes: ReadonlyArray<{ id: string; writer: string }> = [
			{ id: "W1_A1", writer: "task-control-resumable-ask" },
			{ id: "W1_A2", writer: "mode-coordinator-mode-switch-resumable" },
			{ id: "W1_A3", writer: "session-event-turn-complete-containment-failed-resumable" },
			{ id: "W1_A4", writer: "session-event-bcb-hold-resumable" },
		]
		for (const r of routes) {
			_resetSdkAbortCauseRetention()
			const tracker = makeTracker()
			const state = commitResumable(tracker, r.writer)
			const surfaces = twoSurfaceOutput(state)
			// THE DEFECT: a real accepted resumable publication carries the
			// generic cause and the operator sees the generic phrase on BOTH
			// surfaces — the cause is NOT established.
			expect(`${r.id}:phase:${state.phase}`).toBe(`${r.id}:phase:resumable`)
			expect(`${r.id}:cause:${state.pauseReason?.cause}`).toBe(`${r.id}:cause:unavailable`)
			expect(`${r.id}:header:${surfaces.header}`).toBe(`${r.id}:header:${GENERIC_LABEL}`)
			expect(`${r.id}:panel:${surfaces.panel}`).toBe(`${r.id}:panel:${GENERIC_LABEL}`)
		}
	})

	it("RED B: a COMPLETE applied runtime stop for the incident token still collapses to GENERIC", () => {
		_resetSdkAbortCauseRetention()
		retainAppliedStop(
			SESSION_ID,
			{
				abortOrigin: "runtime_controlled_stop",
				initiator: "agent_runtime",
				stopAuthority: "runtime_hook",
				stopReason: "twl_work_plane_admission_denied",
			},
			{
				status: "aborted",
				terminalPath: "controlled_stop",
				stopReason: "twl_work_plane_admission_denied",
				stagnationTerminalOutcome: "applied",
				stagnationTerminalEvaluationSeq: 1,
			},
		)
		const tracker = makeTracker()
		const state = commitResumable(tracker, RUNTIME_INTERRUPTION_WRITER, RETAINED_RUN_ID)
		const surfaces = twoSurfaceOutput(state)
		// THE DEFECT: the applied evidence is COMPLETE (origin + authority +
		// reason + application), yet the cause is the generic sentinel.
		expect(state.phase).toBe("resumable")
		expect(state.pauseReason?.cause).toBe("unavailable")
		expect(surfaces.header).toBe(GENERIC_LABEL)
		expect(surfaces.panel).toBe(GENERIC_LABEL)
	})

	it("RED C: other COMPLETE applied runtime reasons also collapse to GENERIC", () => {
		const routes: ReadonlyArray<{ authority: string; reason: string; runId: string }> = [
			{ authority: "bounded_recovery_latch", reason: "bounded_recovery_exhausted", runId: "run_OPD02c1" },
			{ authority: "observation_capacity", reason: "observation_capacity_exhausted", runId: "run_OPD02c2" },
			{ authority: "terminal_authority", reason: "execution_stagnation_recovery_undelivered", runId: "run_OPD02c3" },
			{ authority: "runtime_hook", reason: "twl_control_plane_bound_exhausted", runId: "run_OPD02c4" },
			{ authority: "terminal_authority", reason: "operator_cancellation", runId: "run_OPD02c5" },
		]
		for (const r of routes) {
			_resetSdkAbortCauseRetention()
			retainAppliedStop(
				SESSION_ID,
				{
					abortOrigin: "runtime_controlled_stop",
					initiator: "agent_runtime",
					stopAuthority: r.authority,
					stopReason: r.reason,
				},
				{
					status: "aborted",
					terminalPath: "controlled_stop",
					stopReason: r.reason,
					stagnationTerminalOutcome: "applied",
					stagnationTerminalEvaluationSeq: 1,
				},
				r.runId,
			)
			const tracker = makeTracker()
			const state = commitResumable(tracker, RUNTIME_INTERRUPTION_WRITER, r.runId)
			expect(`${r.reason}:cause:${state.pauseReason?.cause}`).toBe(`${r.reason}:cause:unavailable`)
		}
	})

	it("RED D: the paired POSITIVE control — the incumbent operator-cancel route DOES resolve (resolver is live)", () => {
		_resetSdkAbortCauseRetention()
		const tracker = makeTracker()
		const state = commitResumable(tracker, "controller-cancel-task")
		const surfaces = twoSurfaceOutput(state)
		expect(state.pauseReason?.cause).toBe("operator_interruption")
		expect(surfaces.header).toBe("Paused manually")
		expect(surfaces.panel).toBe("Paused manually")
		expect(surfaces.header).not.toBe(GENERIC_LABEL)
	})
})
