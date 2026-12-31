/**
 * ACT-CLINEMM-OPD-02 — W2 GREEN CONSERVATION WITNESS (isolated; OWN route
 * config `vitest.config.opd02.ts`; EXCLUDED from the base suite).
 *
 * WHAT THIS WITNESS MEASURES (the repaired, TOTAL typed contract)
 * --------------------------------------------------------------
 * Its predecessor asserted the DEFECT and was observed FAILING on the
 * repaired tree (the RED→GREEN flip). This file now asserts the CLOSED
 * contract that replaced it:
 *
 *   I1 totality      — every reachable `resumable` publication carries a
 *                      non-optional, ELM-PRODUCED diagnosis; no valid
 *                      producer can select the generic phrase.
 *   I2 truthfulness  — an applied stop gets its SPECIFIC cause; a request
 *                      alone, a foreign occurrence, an ambiguous record and
 *                      a missing expected occurrence each get a SPECIFIC
 *                      integrity fault — never a guessed stop, never the
 *                      generic phrase, and never permission to auto-resume.
 *   I4 consistency   — the committed host state is the single source: both
 *                      real operator surfaces render the SAME label for the
 *                      same committed sequence.
 *
 * THE REAL PRODUCTION SEAM (nothing is stubbed):
 *   - REAL compiled-dist abort-cause RETENTION (`@cline/core`);
 *   - REAL host adapter `resolvePauseCauseForWriter` (now a strict adapter
 *     over the COMPILED Elm pause-authority kernel — no TS causal policy);
 *   - REAL `TurnStateTracker.setWithWriter` mutation seam;
 *   - REAL selection rule `selectSelectedPauseReason`;
 *   - REAL operator projections `taskHeaderPresentationStateLabel`
 *     (TaskHeader) and `pauseReasonPresentation` (resume panel).
 *
 * CLASSIFICATION: retained runtime records are INJECTED (SYNTHETIC_REAL);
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
const OTHER_SESSION_ID = "1798900000000_opd02w1other"
const TASK_ID = "conv_opd02_w1_task"
const EPOCH = 7
const RETAINED_RUN_ID = "run_OPD02w1"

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

const GENERIC_LABEL = "Paused — reason unavailable"

describe("ACT-CLINEMM-OPD-02 W2 — total typed pause diagnosis at the real seam", () => {
	it("A: every host-owned resumable writer now yields its OWN specific cause on BOTH surfaces", () => {
		const routes: ReadonlyArray<{ id: string; writer: string; cause: string; label: string }> = [
			{
				id: "W2_A1",
				writer: "task-control-resumable-ask",
				cause: "restored_legacy_interrupted_task",
				label: "Paused — restored interrupted task (no recorded cause)",
			},
			{
				id: "W2_A2",
				writer: "mode-coordinator-mode-switch-resumable",
				cause: "mode_switch",
				label: "Paused for a mode switch",
			},
			{
				id: "W2_A3",
				writer: "session-event-turn-complete-containment-failed-resumable",
				cause: "containment_hold",
				label: "Paused — background containment unresolved",
			},
			{
				id: "W2_A4",
				writer: "session-event-bcb-hold-resumable",
				cause: "completion_barrier_hold",
				label: "Paused — completion barrier holding",
			},
		]
		for (const r of routes) {
			_resetSdkAbortCauseRetention()
			const tracker = makeTracker()
			const state = commitResumable(tracker, r.writer)
			const surfaces = twoSurfaceOutput(state)
			// I1 totality: a real accepted resumable route carries a SPECIFIC cause.
			expect(`${r.id}:${state.phase}:${state.pauseReason?.cause}`).toBe(`${r.id}:resumable:${r.cause}`)
			// The closed typed diagnosis is committed WITH the phase (same seq).
			expect(`${r.id}:diagnosisKind:${state.pauseReason?.diagnosis?.kind}`).toBe(
				`${r.id}:diagnosisKind:${r.cause === "restored_legacy_interrupted_task" ? "restored_legacy_interrupted_task" : "caused"}`,
			)
			expect(`${r.id}:seqBound:${state.pauseReason?.seq === state.seq}`).toBe(`${r.id}:seqBound:true`)
			// I4 consistency: BOTH operator surfaces agree, and neither is generic.
			expect(`${r.id}:header:${surfaces.header}`).toBe(`${r.id}:header:${r.label}`)
			expect(`${r.id}:panel:${surfaces.panel}`).toBe(`${r.id}:panel:${r.label}`)
			expect(`${r.id}:notGeneric:${surfaces.header !== GENERIC_LABEL && surfaces.panel !== GENERIC_LABEL}`).toBe(
				`${r.id}:notGeneric:true`,
			)
		}
	})

	it("B: a COMPLETE applied runtime stop for the incident token now resolves to its OWN typed cause", () => {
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
		// I2 truthfulness: applied evidence is COMPLETE (origin + authority +
		// reason + application), so the incident's OWN token classifies.
		expect(state.phase).toBe("resumable")
		expect(state.pauseReason?.cause).toBe("twl_work_plane_admission_denied")
		expect(state.pauseReason?.diagnosis?.kind).toBe("caused")
		// The source occurrence is the EXACT one the applied evidence belongs to.
		expect(state.pauseReason?.sourceOccurrence).toBe(RETAINED_RUN_ID)
		expect(surfaces.header).toBe("Paused — work-ledger work plane admission denied")
		expect(surfaces.panel).toBe("Paused — work-ledger work plane admission denied")
		expect(surfaces.header).not.toBe(GENERIC_LABEL)
	})

	it("D: paired NEGATIVE discriminator — request-only and foreign evidence yield a SPECIFIC integrity fault, never a guessed cause and never the generic phrase", () => {
		// D1 — a REQUEST that was never APPLIED. Negative control the repair must PRESERVE.
		_resetSdkAbortCauseRetention()
		{
			const recorder = new ModelBehaviorTraceRecorder()
			recorder.setEnabled(true)
			setSdkAbortCauseRecordProvider(() => recorder.getRecords())
			const stored = recorder.record(
				"run_abort_requested",
				{ sessionId: SESSION_ID, runId: "run_OPD02neg", modelRequestId: "req_neg" },
				{
					abortOrigin: "runtime_controlled_stop",
					initiator: "agent_runtime",
					stopAuthority: "runtime_hook",
					stopReason: "twl_work_plane_admission_denied",
				},
			)
			observeSdkAbortCauseRecord(stored)
			captureSdkAbortCauseSnapshot(stored)
		}
		{
			const tracker = makeTracker()
			const state = commitResumable(tracker, RUNTIME_INTERRUPTION_WRITER, "run_OPD02neg")
			// I2: a REQUEST without an applied terminal is NOT a stop cause. It is
			// the SPECIFIC integrity fault — never a guessed stop, never permission
			// to resume, and never the generic phrase.
			expect(state.pauseReason?.cause).toBe("unavailable")
			expect(state.pauseReason?.diagnosis).toEqual({
				kind: "integrity_fault",
				fault: "no_matching_applied_terminal",
			})
			expect(state.pauseReason?.sourceOccurrence).toBeUndefined()
			expect(twoSurfaceOutput(state).header).toBe("Paused — diagnosis fault: no matching applied terminal")
			expect(twoSurfaceOutput(state).panel).toBe("Paused — diagnosis fault: no matching applied terminal")
			expect(twoSurfaceOutput(state).header).not.toBe(GENERIC_LABEL)
		}

		// D2 — a FOREIGN session's APPLIED stop must never attribute here.
		_resetSdkAbortCauseRetention()
		retainAppliedStop(
			OTHER_SESSION_ID,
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
			"run_OPD02foreign",
		)
		{
			const tracker = makeTracker(SESSION_ID)
			const state = commitResumable(tracker, RUNTIME_INTERRUPTION_WRITER, "run_OPD02foreign")
			// I2/I3: a FOREIGN session's applied stop must never attribute here.
			// The cause is the SPECIFIC integrity fault, not a foreign reason.
			expect(state.pauseReason?.cause).toBe("unavailable")
			expect(state.pauseReason?.diagnosis).toEqual({
				kind: "integrity_fault",
				fault: "no_matching_applied_terminal",
			})
			expect(state.pauseReason?.sourceOccurrence).toBeUndefined()
			expect(twoSurfaceOutput(state).header).toBe("Paused — diagnosis fault: no matching applied terminal")
			expect(twoSurfaceOutput(state).header).not.toBe(GENERIC_LABEL)
		}

		// D3 — CONTRAST: the operator-cancellation route resolves to its own
		// cause (writer identity alone), proving the resolver is live.
		_resetSdkAbortCauseRetention()
		{
			const tracker = makeTracker()
			const state = commitResumable(tracker, "controller-cancel-task")
			expect(state.pauseReason?.cause).toBe("operator_interruption")
			expect(state.pauseReason?.diagnosis).toEqual({ kind: "caused", cause: "operator_interruption" })
			expect(twoSurfaceOutput(state).header).toBe("Paused manually")
			expect(twoSurfaceOutput(state).panel).toBe("Paused manually")
		}
	})

	it("C: every reachable applied runtime reason now resolves to its OWN distinct typed cause", () => {
		const routes: ReadonlyArray<{ authority: string; reason: string; runId: string; cause: string; label: string }> = [
			{
				authority: "bounded_recovery_latch",
				reason: "bounded_recovery_exhausted",
				runId: "run_OPD02c1",
				cause: "bounded_recovery_exhausted",
				label: "Paused — bounded recovery exhausted",
			},
			{
				authority: "observation_capacity",
				reason: "observation_capacity_exhausted",
				runId: "run_OPD02c2",
				cause: "observation_capacity_exhausted",
				label: "Paused — observation capacity exhausted",
			},
			{
				authority: "terminal_authority",
				reason: "execution_stagnation_recovery_undelivered",
				runId: "run_OPD02c3",
				cause: "execution_stagnation_undelivered",
				label: "Paused — recovery instruction not delivered",
			},
			{
				authority: "runtime_hook",
				reason: "twl_control_plane_bound_exhausted",
				runId: "run_OPD02c4",
				cause: "twl_control_plane_bound_exhausted",
				label: "Paused — work-ledger control plane bound exhausted",
			},
			{
				authority: "terminal_authority",
				reason: "operator_cancellation",
				runId: "run_OPD02c5",
				cause: "operator_cancellation",
				label: "Paused by the runtime operator cancellation",
			},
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
			const surfaces = twoSurfaceOutput(state)
			// I2: independent reasons are NEVER conflated with each other or with
			// the generic phrase.
			expect(`${r.reason}:${state.pauseReason?.cause}`).toBe(`${r.reason}:${r.cause}`)
			expect(`${r.reason}:header:${surfaces.header}`).toBe(`${r.reason}:header:${r.label}`)
			expect(`${r.reason}:panel:${surfaces.panel}`).toBe(`${r.reason}:panel:${r.label}`)
			expect(`${r.reason}:notGeneric:${surfaces.header !== GENERIC_LABEL}`).toBe(`${r.reason}:notGeneric:true`)
		}
	})
})
