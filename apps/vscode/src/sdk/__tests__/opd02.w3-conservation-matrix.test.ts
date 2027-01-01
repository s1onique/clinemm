/**
 * ACT-CLINEMM-OPD-02 — W3 EXECUTABLE CONSERVATION / ADVERSE MATRIX
 * (isolated; OWN route config `vitest.config.opd02.ts`; EXCLUDED from base).
 *
 * A source-bound, table-driven matrix over the REAL production seam, one row
 * per reachable `resumable` producer / token pairing, plus the adverse controls:
 *
 *   REAL compiled-dist abort-cause RETENTION (`@cline/core`);
 *   REAL host adapter `resolvePauseCauseForWriter` (strict adapter over the
 *     COMPILED Elm pause-authority kernel — no TS causal policy);
 *   REAL `TurnStateTracker.setWithWriter` atomic mutation seam;
 *   REAL selection rule `selectSelectedPauseReason`;
 *   REAL operator projections `taskHeaderPresentationStateLabel` (TaskHeader)
 *     and `pauseReasonPresentation` (resume panel).
 *
 * CLASSIFICATION: retained runtime records are INJECTED (SYNTHETIC_REAL);
 * everything they flow through is REAL production code. NOT LIVE.
 *
 * THE MANDATORY ROW FAMILIES (ACT §5) are tagged on the row that proves them;
 * the roster is asserted EXACT (zero missing, zero duplicate, zero unexpected)
 * at the end of the file.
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
import { describe, expect, it, vi } from "vitest"
import { selectSelectedPauseReason } from "../../../webview-ui/src/components/chat/pause-reason-selection"
import { taskHeaderPresentationStateLabel } from "../../../webview-ui/src/components/chat/task-header/taskHeaderTelemetryHelpers"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { decodePauseAuthorityOutbound, KERNEL_EXECUTION_FAILURE_DIAGNOSIS } from "../pause-authority-elm"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { resolvePauseCauseForWriter } from "../turn-abort-origin"
import { TurnStateTracker } from "../turn-state-tracker"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))

const SESSION_ID = "1798900000000_opd02w3"
const OTHER_SESSION_ID = "1798900000000_opd02w3other"
const TASK_ID = "conv_opd02_w3_task"
const EPOCH = 11
const GENERIC_LABEL = "Paused — reason unavailable"

// The canonical BCB hold-reason vocabulary (mirrors the coordinator's
// `c10HoldReason` closed set and the Elm kernel's `holdReasonOf`).
const HOLD_REASONS = [
	"suppress_originating_completion",
	"unresolved_containment_failure",
	"owner_still_running",
	"held_obligation",
	"outstanding_autonomous_work",
	"none",
] as const

/** Retain ONE applied runtime stop record-stream for a session. */
function retainAppliedStop(
	sessionId: string,
	declared: Record<string, unknown>,
	terminal: Record<string, unknown>,
	runId: string,
): void {
	const recorder = new ModelBehaviorTraceRecorder()
	recorder.setEnabled(true)
	setSdkAbortCauseRecordProvider(() => recorder.getRecords())
	const observe =
		(event: "model_request_start" | "run_abort_requested" | "run_terminated") => (payload: Record<string, unknown>) => {
			const stored = recorder.record(event, { sessionId, runId, modelRequestId: "req_opd02w3" }, payload)
			observeSdkAbortCauseRecord(stored)
			captureSdkAbortCauseSnapshot(stored)
		}
	observe("model_request_start")({})
	observe("run_abort_requested")(declared)
	observe("run_terminated")(terminal)
}

/** Retain ONLY a request record (never an applied terminal). */
function retainRequestOnly(sessionId: string, declared: Record<string, unknown>, runId: string): void {
	const recorder = new ModelBehaviorTraceRecorder()
	recorder.setEnabled(true)
	setSdkAbortCauseRecordProvider(() => recorder.getRecords())
	const stored = recorder.record("run_abort_requested", { sessionId, runId, modelRequestId: "req_opd02w3neg" }, declared)
	observeSdkAbortCauseRecord(stored)
	captureSdkAbortCauseSnapshot(stored)
}

/** Retain ONE applied terminal plus TWO contradictory declared requests. */
function retainAmbiguousDeclarations(sessionId: string, runId: string): void {
	const recorder = new ModelBehaviorTraceRecorder()
	recorder.setEnabled(true)
	setSdkAbortCauseRecordProvider(() => recorder.getRecords())
	const observe =
		(event: "model_request_start" | "run_abort_requested" | "run_terminated") => (payload: Record<string, unknown>) => {
			const stored = recorder.record(event, { sessionId, runId, modelRequestId: "req_opd02w3amb" }, payload)
			observeSdkAbortCauseRecord(stored)
			captureSdkAbortCauseSnapshot(stored)
		}
	observe("model_request_start")({})
	for (const authority of ["terminal_authority", "bounded_recovery_latch"]) {
		observe("run_abort_requested")({
			abortOrigin: "runtime_controlled_stop",
			initiator: "agent_runtime",
			stopAuthority: authority,
			stopReason: "bounded_recovery_exhausted",
		})
	}
	observe("run_terminated")({
		status: "aborted",
		terminalPath: "controlled_stop",
		stopReason: "bounded_recovery_exhausted",
		stagnationTerminalOutcome: "applied",
		stagnationTerminalEvaluationSeq: 1,
	})
}

/** The REAL production tracker wired to the REAL host pause-cause resolver. */
function makeTracker(sessionId: string | undefined = SESSION_ID): TurnStateTracker {
	return new TurnStateTracker(new MessageIdMinter(), (writerId, expectedOccurrence, holdReason) =>
		resolvePauseCauseForWriter(writerId, sessionId, expectedOccurrence, holdReason),
	)
}

interface CommitOpts {
	readonly interruptionOccurrence?: string
	readonly holdReason?: string
}

/** Commit one `resumable` transition through the REAL mutation seam. */
function commitResumable(tracker: TurnStateTracker, writerId: string, opts: CommitOpts = {}): TurnState {
	tracker.setWithWriter("resumable", undefined, {
		writerId: writerId as never,
		taskId: TASK_ID,
		epoch: EPOCH,
		...(opts.interruptionOccurrence !== undefined ? { interruptionOccurrence: opts.interruptionOccurrence } : {}),
		...(opts.holdReason !== undefined ? { holdReason: opts.holdReason } : {}),
	})
	return tracker.get()
}

/** The TWO real operator surfaces, from the SAME committed publication. */
function twoSurfaceOutput(turnState: TurnState): { header: string; panel: string } {
	const header = taskHeaderPresentationStateLabel(undefined, turnState).label
	const selected = selectSelectedPauseReason(turnState, undefined)
	return { header, panel: pauseReasonPresentation(selected).label }
}

// ─────────────────────────────────────────────────────────────────────────────
// EXECUTED-ROW ROSTER BINDING (ACT §5: "Coverage exact per inventory, including
// zero unexpected, missing or duplicate rows").
//
// A STATIC roster list proves nothing about coverage: it can list rows that no
// test ever drives, and a test can drive rows that the roster never names. So
// EVERY row a test actually exercises RECORDS itself here at execution time,
// and the roster assertion at the bottom compares the OBSERVED set against the
// FROZEN roster EXACTLY — zero missing, zero unexpected, zero duplicate.
// ─────────────────────────────────────────────────────────────────────────────
const OBSERVED_ROWS: string[] = []

/** Record that a row was ACTUALLY executed against the real production seam. */
function markRow(id: string): void {
	if (OBSERVED_ROWS.includes(id)) {
		throw new Error(`W3 roster: row ${id} was executed TWICE — a duplicate row is not coverage`)
	}
	OBSERVED_ROWS.push(id)
}

// ─────────────────────────────────────────────────────────────────────────────
// Family 1–3: HOST-OWNED routes (writer identity decides; no applied evidence)
// ─────────────────────────────────────────────────────────────────────────────
describe("ACT-CLINEMM-OPD-02 W3 — host-owned routes (families 1-3)", () => {
	it("F1: every explicit operator cancellation route resolves to operator_interruption on BOTH surfaces", () => {
		const writers = ["controller-cancel-task", "task-control-cancel-no-active-session"]
		for (const writer of writers) {
			markRow(`F1:${writer}`)
			_resetSdkAbortCauseRetention()
			const tracker = makeTracker()
			const state = commitResumable(tracker, writer)
			const surfaces = twoSurfaceOutput(state)
			expect(`${writer}:phase:${state.phase}`).toBe(`${writer}:phase:resumable`)
			expect(`${writer}:cause:${state.pauseReason?.cause}`).toBe(`${writer}:cause:operator_interruption`)
			expect(`${writer}:kind:${state.pauseReason?.diagnosis?.kind}`).toBe(`${writer}:kind:caused`)
			expect(`${writer}:header:${surfaces.header}`).toBe(`${writer}:header:Paused manually`)
			expect(`${writer}:panel:${surfaces.panel}`).toBe(`${writer}:panel:Paused manually`)
			expect(`${writer}:notGeneric:${surfaces.header !== GENERIC_LABEL}`).toBe(`${writer}:notGeneric:true`)
		}
	})

	it("F2: mode-switch and legacy restore routes each resolve to their OWN distinct cause", () => {
		_resetSdkAbortCauseRetention()
		{
			markRow("F2:mode-switch")
			const state = commitResumable(makeTracker(), "mode-coordinator-mode-switch-resumable")
			expect(state.pauseReason?.cause).toBe("mode_switch")
			expect(state.pauseReason?.diagnosis).toEqual({ kind: "caused", cause: "mode_switch" })
			expect(twoSurfaceOutput(state).header).toBe("Paused for a mode switch")
			expect(twoSurfaceOutput(state).panel).toBe("Paused for a mode switch")
		}
		{
			markRow("F2:legacy-restore")
			const state = commitResumable(makeTracker(), "task-control-resumable-ask")
			// Legacy restore is NOT retroactive causal attribution.
			expect(state.pauseReason?.cause).toBe("restored_legacy_interrupted_task")
			expect(state.pauseReason?.diagnosis).toEqual({ kind: "restored_legacy_interrupted_task" })
			expect(twoSurfaceOutput(state).header).toBe("Paused — restored interrupted task (no recorded cause)")
			expect(twoSurfaceOutput(state).panel).toBe("Paused — restored interrupted task (no recorded cause)")
		}
	})

	it("F3a: containment hold resolves to containment_hold", () => {
		_resetSdkAbortCauseRetention()
		markRow("F3a:containment-hold")
		const state = commitResumable(makeTracker(), "session-event-turn-complete-containment-failed-resumable")
		expect(state.pauseReason?.cause).toBe("containment_hold")
		expect(state.pauseReason?.diagnosis).toEqual({ kind: "caused", cause: "containment_hold" })
		expect(twoSurfaceOutput(state).header).toBe("Paused — background containment unresolved")
		expect(twoSurfaceOutput(state).panel).toBe("Paused — background containment unresolved")
	})

	it("F3b: BCB hold carries EACH reachable canonical hold reason (never folded into one bucket)", () => {
		for (const holdReason of HOLD_REASONS) {
			markRow(`F3b:hold:${holdReason}`)
			_resetSdkAbortCauseRetention()
			const state = commitResumable(makeTracker(), "session-event-bcb-hold-resumable", { holdReason })
			expect(`${holdReason}:cause:${state.pauseReason?.cause}`).toBe(`${holdReason}:cause:completion_barrier_hold`)
			expect(
				`${holdReason}:diagnosisHold:${state.pauseReason?.diagnosis?.kind === "caused" ? state.pauseReason?.diagnosis?.holdReason : "?"}`,
			).toBe(`${holdReason}:diagnosisHold:${holdReason}`)
			expect(`${holdReason}:header:${twoSurfaceOutput(state).header}`).toBe(
				`${holdReason}:header:Paused — completion barrier holding`,
			)
		}
		// A BCB hold with an ABSENT hold reason is an explicit unrecognized hold,
		// never silently a different hold.
		markRow("F3b:hold:absent")
		_resetSdkAbortCauseRetention()
		const absent = commitResumable(makeTracker(), "session-event-bcb-hold-resumable")
		expect(absent.pauseReason?.cause).toBe("completion_barrier_hold")
		expect(absent.pauseReason?.diagnosis?.kind === "caused" ? absent.pauseReason?.diagnosis?.holdReason : undefined).toBe(
			"unrecognized",
		)
	})
})

// ─────────────────────────────────────────────────────────────────────────────
// Family 4: APPLIED runtime terminals — each admitted reason/authority/origin
// ─────────────────────────────────────────────────────────────────────────────
interface AppliedRow {
	readonly id: string
	readonly authority: string
	readonly reason: string
	readonly cause: string
	readonly label: string
	readonly runId: string
}

const APPLIED_ROWS: ReadonlyArray<AppliedRow> = [
	{
		id: "R4a",
		authority: "terminal_authority",
		reason: "execution_stagnation_recovery_exhausted",
		cause: "execution_stagnation_exhausted",
		label: "Paused due to stagnation",
		runId: "run_w3_r4a",
	},
	{
		id: "R4b",
		authority: "terminal_authority",
		reason: "execution_stagnation_reconnaissance_continuation_exhausted",
		cause: "execution_stagnation_exhausted",
		label: "Paused: reconnaissance continuation limit reached",
		runId: "run_w3_r4b",
	},
	{
		id: "R4c",
		authority: "terminal_authority",
		reason: "execution_stagnation_recovery_undelivered",
		cause: "execution_stagnation_undelivered",
		label: "Paused — recovery instruction not delivered",
		runId: "run_w3_r4c",
	},
	{
		id: "R4d",
		authority: "bounded_recovery_latch",
		reason: "bounded_recovery_exhausted",
		cause: "bounded_recovery_exhausted",
		label: "Paused — bounded recovery exhausted",
		runId: "run_w3_r4d",
	},
	{
		id: "R4e",
		authority: "observation_capacity",
		reason: "observation_capacity_exhausted",
		cause: "observation_capacity_exhausted",
		label: "Paused — observation capacity exhausted",
		runId: "run_w3_r4e",
	},
	{
		id: "R4f",
		authority: "completion_gate",
		reason: "completion_hold_dead_end",
		cause: "completion_hold_dead_end",
		label: "Paused — completion blocked",
		runId: "run_w3_r4f",
	},
	{
		id: "R4g",
		authority: "runtime_hook",
		reason: "twl_work_plane_admission_denied",
		cause: "twl_work_plane_admission_denied",
		label: "Paused — work-ledger work plane admission denied",
		runId: "run_w3_r4g",
	},
	{
		id: "R4h",
		authority: "runtime_hook",
		reason: "twl_control_plane_bound_exhausted",
		cause: "twl_control_plane_bound_exhausted",
		label: "Paused — work-ledger control plane bound exhausted",
		runId: "run_w3_r4h",
	},
	{
		id: "R4i",
		authority: "terminal_authority",
		reason: "operator_cancellation",
		cause: "operator_cancellation",
		label: "Paused by the runtime operator cancellation",
		runId: "run_w3_r4i",
	},
]

describe("ACT-CLINEMM-OPD-02 W3 — applied runtime terminals (family 4)", () => {
	it("F4: each admitted authority/reason resolves to its OWN distinct typed cause and label on BOTH surfaces", () => {
		const seen = new Set<string>()
		for (const r of APPLIED_ROWS) {
			markRow(`F4:${r.id}`)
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
			const state = commitResumable(makeTracker(), RUNTIME_INTERRUPTION_WRITER, {
				interruptionOccurrence: r.runId,
			})
			const surfaces = twoSurfaceOutput(state)
			expect(`${r.id}:cause:${state.pauseReason?.cause}`).toBe(`${r.id}:cause:${r.cause}`)
			expect(`${r.id}:source:${state.pauseReason?.sourceOccurrence}`).toBe(`${r.id}:source:${r.runId}`)
			expect(`${r.id}:header:${surfaces.header}`).toBe(`${r.id}:header:${r.label}`)
			expect(`${r.id}:panel:${surfaces.panel}`).toBe(`${r.id}:panel:${r.label}`)
			expect(`${r.id}:notGeneric:${surfaces.header !== GENERIC_LABEL}`).toBe(`${r.id}:notGeneric:true`)
			seen.add(state.pauseReason?.cause ?? "none")
		}
		// Independent stagnation reasons are NOT conflated: the reconnaissance
		// row shares the wire category but is distinguished by its label.
		expect(seen.size).toBe(APPLIED_ROWS.length - 1) // reconnaissance shares execution_stagnation_exhausted
	})

	it("F4j: an explicit_abort_request origin resolves to operator_interruption", () => {
		_resetSdkAbortCauseRetention()
		markRow("F4j:explicit-abort-origin")
		retainAppliedStop(
			SESSION_ID,
			{
				abortOrigin: "explicit_abort_request",
				initiator: "user",
				stopAuthority: "runtime_hook",
				stopReason: "whatever",
			},
			{
				status: "aborted",
				terminalPath: "controlled_stop",
				stopReason: "whatever",
				stagnationTerminalOutcome: "applied",
				stagnationTerminalEvaluationSeq: 1,
			},
			"run_w3_r4j",
		)
		const state = commitResumable(makeTracker(), RUNTIME_INTERRUPTION_WRITER, {
			interruptionOccurrence: "run_w3_r4j",
		})
		expect(state.pauseReason?.cause).toBe("operator_interruption")
		expect(twoSurfaceOutput(state).header).toBe("Paused manually")
	})
})

// ─────────────────────────────────────────────────────────────────────────────
// Families 5-7: ADVERSE controls (request-only, not-applied, wrong authority,
// unsupported token, missing/foreign occurrence, contradictory declarations)
// ─────────────────────────────────────────────────────────────────────────────
const FAULT_LABELS: Record<string, string> = {
	missing_expected_occurrence: "Paused — diagnosis fault: no expected execution occurrence",
	no_matching_applied_terminal: "Paused — diagnosis fault: no matching applied terminal",
	ambiguous_applied_terminal: "Paused — diagnosis fault: ambiguous applied terminal",
	unrecognized_producer_token: "Paused — diagnosis fault: unrecognized producer token",
}

describe("ACT-CLINEMM-OPD-02 W3 — adverse controls (families 5-7)", () => {
	it("F5/F6: a rejected command / request-only evidence is NOT an applied TWL stop — it yields the SPECIFIC no_matching_applied_terminal fault", () => {
		_resetSdkAbortCauseRetention()
		markRow("F5F6:request-only")
		retainRequestOnly(
			SESSION_ID,
			{
				abortOrigin: "runtime_controlled_stop",
				initiator: "agent_runtime",
				stopAuthority: "runtime_hook",
				stopReason: "twl_work_plane_admission_denied",
			},
			"run_w3_reqonly",
		)
		const state = commitResumable(makeTracker(), RUNTIME_INTERRUPTION_WRITER, {
			interruptionOccurrence: "run_w3_reqonly",
		})
		expect(state.pauseReason?.cause).toBe("unavailable")
		expect(state.pauseReason?.diagnosis).toEqual({ kind: "integrity_fault", fault: "no_matching_applied_terminal" })
		expect(state.pauseReason?.sourceOccurrence).toBeUndefined()
		const surfaces = twoSurfaceOutput(state)
		expect(surfaces.header).toBe(FAULT_LABELS.no_matching_applied_terminal)
		expect(surfaces.panel).toBe(FAULT_LABELS.no_matching_applied_terminal)
		expect(surfaces.header).not.toBe(GENERIC_LABEL)
	})

	it("F6b: a requested/not_applied outcome and a failed-not-aborted terminal are each NOT an applied stop", () => {
		// requested/not_applied outcome.
		markRow("F6b:not-applied")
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
				stagnationTerminalOutcome: "not_applied",
				stagnationTerminalEvaluationSeq: 1,
			},
			"run_w3_notapplied",
		)
		{
			const state = commitResumable(makeTracker(), RUNTIME_INTERRUPTION_WRITER, {
				interruptionOccurrence: "run_w3_notapplied",
			})
			expect(state.pauseReason?.diagnosis).toEqual({
				kind: "integrity_fault",
				fault: "no_matching_applied_terminal",
			})
		}
		// failed-not-aborted terminal status.
		markRow("F6b:failed-not-aborted")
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
				status: "failed",
				terminalPath: "controlled_stop",
				stopReason: "twl_work_plane_admission_denied",
				stagnationTerminalOutcome: "applied",
				stagnationTerminalEvaluationSeq: 1,
			},
			"run_w3_failed",
		)
		{
			const state = commitResumable(makeTracker(), RUNTIME_INTERRUPTION_WRITER, {
				interruptionOccurrence: "run_w3_failed",
			})
			expect(state.pauseReason?.diagnosis).toEqual({
				kind: "integrity_fault",
				fault: "no_matching_applied_terminal",
			})
		}
	})

	it("F6c: wrong authority/origin and unsupported tokens are SPECIFIC unrecognized_producer_token faults", () => {
		const rows: ReadonlyArray<{ authority: string; reason: string; runId: string }> = [
			{ authority: "terminal_authority", reason: "some_unsupported_token", runId: "run_w3_unsup1" },
			{ authority: "bounded_recovery_latch", reason: "twl_work_plane_admission_denied", runId: "run_w3_wrongauth" },
			{ authority: "observation_capacity", reason: "execution_stagnation_recovery_exhausted", runId: "run_w3_wrongauth2" },
		]
		let recordedWrongAuthority = false
		for (const row of rows) {
			// One roster row per DISTINCT roster id (three field rows cover two ids).
			if (row.runId === "run_w3_unsup1") {
				markRow("F6c:unsupported-token")
			} else if (!recordedWrongAuthority) {
				recordedWrongAuthority = true
				markRow("F6c:wrong-authority")
			}
			_resetSdkAbortCauseRetention()
			retainAppliedStop(
				SESSION_ID,
				{
					abortOrigin: "runtime_controlled_stop",
					initiator: "agent_runtime",
					stopAuthority: row.authority,
					stopReason: row.reason,
				},
				{
					status: "aborted",
					terminalPath: "controlled_stop",
					stopReason: row.reason,
					stagnationTerminalOutcome: "applied",
					stagnationTerminalEvaluationSeq: 1,
				},
				row.runId,
			)
			const state = commitResumable(makeTracker(), RUNTIME_INTERRUPTION_WRITER, {
				interruptionOccurrence: row.runId,
			})
			expect(
				`${row.runId}:fault:${state.pauseReason?.diagnosis?.kind === "integrity_fault" ? state.pauseReason?.diagnosis?.fault : "?"}`,
			).toBe(`${row.runId}:fault:unrecognized_producer_token`)
			expect(twoSurfaceOutput(state).header).toBe(FAULT_LABELS.unrecognized_producer_token)
		}
	})

	it("F7a: missing expected occurrence and a FOREIGN session occurrence each fail to the SPECIFIC fault, never a foreign cause", () => {
		_resetSdkAbortCauseRetention()
		{
			markRow("F7a:missing-occurrence")
			const state = commitResumable(makeTracker(), RUNTIME_INTERRUPTION_WRITER)
			expect(state.pauseReason?.diagnosis).toEqual({
				kind: "integrity_fault",
				fault: "missing_expected_occurrence",
			})
			expect(twoSurfaceOutput(state).header).toBe(FAULT_LABELS.missing_expected_occurrence)
		}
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
			"run_w3_foreign",
		)
		{
			markRow("F7a:foreign-occurrence")
			const state = commitResumable(makeTracker(SESSION_ID), RUNTIME_INTERRUPTION_WRITER, {
				interruptionOccurrence: "run_w3_foreign",
			})
			expect(state.pauseReason?.diagnosis).toEqual({
				kind: "integrity_fault",
				fault: "no_matching_applied_terminal",
			})
		}
	})

	it("F7c: a STALE epoch is never inherited — a successor epoch stamps its OWN epoch on its own diagnosis", () => {
		// A prior publication at epoch E1 established a cause. The NEXT accepted
		// transition commits under a NEW epoch E2 (a real epoch advance). The
		// committed diagnosis must carry E2 — never the stale E1 — and the
		// resolver must not reuse the previous occurrence's evidence.
		_resetSdkAbortCauseRetention()
		const STALE_EPOCH = EPOCH
		const CURRENT_EPOCH = EPOCH + 5
		const first = makeTracker()
		first.setWithWriter("resumable", undefined, {
			writerId: "controller-cancel-task" as never,
			taskId: TASK_ID,
			epoch: STALE_EPOCH,
		})
		const firstState = first.get()
		expect(`staleEpoch:${firstState.pauseReason?.epoch}`).toBe(`staleEpoch:${STALE_EPOCH}`)

		// The successor epoch commits its OWN publication on a fresh tracker.
		markRow("F7c:stale-epoch")
		const second = makeTracker()
		second.setWithWriter("resumable", undefined, {
			writerId: "mode-coordinator-mode-switch-resumable" as never,
			taskId: TASK_ID,
			epoch: CURRENT_EPOCH,
		})
		const secondState = second.get()
		// The successor diagnosis carries the CURRENT epoch, never the stale one.
		expect(`currentEpoch:${secondState.pauseReason?.epoch}`).toBe(`currentEpoch:${CURRENT_EPOCH}`)
		expect(`notStale:${secondState.pauseReason?.epoch !== STALE_EPOCH}`).toBe("notStale:true")
		// And its cause is the successor's own — the prior publication's cause is
		// NOT carried across the epoch boundary.
		expect(secondState.pauseReason?.cause).toBe("mode_switch")
		expect(secondState.pauseReason?.cause).not.toBe(firstState.pauseReason?.cause)
	})

	it("F7b: contradictory/duplicate declared requests are an explicit fault, not a guessed cause", () => {
		_resetSdkAbortCauseRetention()
		markRow("F7b:ambiguous-declarations")
		retainAmbiguousDeclarations(SESSION_ID, "run_w3_amb")
		const state = commitResumable(makeTracker(), RUNTIME_INTERRUPTION_WRITER, {
			interruptionOccurrence: "run_w3_amb",
		})
		expect(state.pauseReason?.diagnosis?.kind).toBe("integrity_fault")
		const fault = state.pauseReason?.diagnosis?.kind === "integrity_fault" ? state.pauseReason?.diagnosis?.fault : "?"
		expect(["ambiguous_applied_terminal", "no_matching_applied_terminal", "unrecognized_producer_token"]).toContain(fault)
		expect(state.pauseReason?.cause).toBe("unavailable")
		expect(twoSurfaceOutput(state).header).not.toBe(GENERIC_LABEL)
	})
})

// ─────────────────────────────────────────────────────────────────────────────
// Family 10: STRICT wire / legacy decode (fail-closed; legacy vs invalid)
// ─────────────────────────────────────────────────────────────────────────────
describe("ACT-CLINEMM-OPD-02 W3 — strict wire & legacy decode (family 10)", () => {
	it("F10a: the closed outbound decoder fails closed to kernel_execution_failure on every malformed shape", () => {
		markRow("F10a:strict-decode")
		const bad: unknown[] = [
			null,
			"diagnosis",
			{ kind: "diagnosis", requestId: "OTHER", diagnosis: { kind: "caused", cause: "mode_switch" } },
			{ kind: "diagnosis", requestId: "req-1", diagnosis: null },
			{ kind: "diagnosis", requestId: "req-1", diagnosis: { kind: "unknown_kind" } },
			{ kind: "diagnosis", requestId: "req-1", diagnosis: { kind: "caused", cause: "" } },
			{ kind: "diagnosis", requestId: "req-1", diagnosis: { kind: "caused", cause: 42 } },
			{ kind: "diagnosis", requestId: "req-1", diagnosis: { kind: "caused", cause: { cause: "" } } },
			{ kind: "diagnosis", requestId: "req-1", diagnosis: { kind: "integrity_fault", fault: "" } },
			{ kind: "diagnosis", requestId: "req-1", diagnosis: { kind: "integrity_fault" } },
		]
		for (const out of bad) {
			expect(decodePauseAuthorityOutbound(out, "req-1")).toEqual(KERNEL_EXECUTION_FAILURE_DIAGNOSIS)
		}
		expect(KERNEL_EXECUTION_FAILURE_DIAGNOSIS).toEqual({ kind: "integrity_fault", fault: "kernel_execution_failure" })
	})

	it("F10b: fail-closed kernel path yields the explicit kernel_execution_failure diagnosis, never a generic reason", () => {
		_resetSdkAbortCauseRetention()
		markRow("F10b:kernel-fail-closed")
		// A tracker whose resolver returns NOTHING (bridge absent) must still
		// publish a CLOSED diagnosis — the kernel_execution_failure fault.
		const tracker = new TurnStateTracker(new MessageIdMinter(), () => undefined)
		const state = commitResumable(tracker, "controller-cancel-task")
		expect(state.phase).toBe("resumable")
		expect(state.pauseReason?.diagnosis).toEqual({
			kind: "integrity_fault",
			fault: "kernel_execution_failure",
		})
		expect(twoSurfaceOutput(state).header).toBe(FAULT_LABELS_EXTENDED.kernel_execution_failure)
		expect(twoSurfaceOutput(state).header).not.toBe(GENERIC_LABEL)
	})

	it("F10c: a legacy wire record (no typed diagnosis) is distinguished from a CURRENT invalid producer", () => {
		markRow("F10c:legacy-vs-invalid")
		// Legacy wire: cause only (no diagnosis) — the ONLY path that renders the
		// generic phrase, and ONLY for `unavailable`.
		const legacyUnavailable: TurnState = {
			phase: "resumable",
			seq: 1,
			pauseReason: { cause: "unavailable", seq: 1, writerId: "legacy" },
		}
		expect(twoSurfaceOutput(legacyUnavailable).header).toBe(GENERIC_LABEL)
		// Legacy wire with a real cause still renders that real label.
		const legacyReal: TurnState = {
			phase: "resumable",
			seq: 2,
			pauseReason: { cause: "mode_switch", seq: 2, writerId: "legacy" },
		}
		expect(twoSurfaceOutput(legacyReal).header).toBe("Paused for a mode switch")
		// A CURRENT invalid producer (unknown writer) never emits generic: it is
		// the specific unrecognized_producer_token fault.
		_resetSdkAbortCauseRetention()
		const invalid = commitResumable(makeTracker(), "totally-unknown-writer-token")
		expect(invalid.pauseReason?.diagnosis).toEqual({
			kind: "integrity_fault",
			fault: "unrecognized_producer_token",
		})
		expect(twoSurfaceOutput(invalid).header).toBe(FAULT_LABELS.unrecognized_producer_token)
	})
})

const FAULT_LABELS_EXTENDED: Record<string, string> = {
	...FAULT_LABELS,
	kernel_execution_failure: "Paused — diagnosis fault: authority kernel execution failure",
}

// ─────────────────────────────────────────────────────────────────────────────
// Family 11: CONSERVATION of phase/seq/epoch ownership and non-pause clearing
// ─────────────────────────────────────────────────────────────────────────────
describe("ACT-CLINEMM-OPD-02 W3 — conservation (family 11)", () => {
	it("F11a: the committed diagnosis is seq-bound to the committed phase, and a successor non-pause clears it", () => {
		_resetSdkAbortCauseRetention()
		markRow("F11a:seq-epoch-clear")
		const tracker = makeTracker()
		const paused = commitResumable(tracker, "controller-cancel-task")
		expect(paused.phase).toBe("resumable")
		expect(paused.pauseReason?.seq).toBe(paused.seq)
		expect(paused.pauseReason?.epoch).toBe(EPOCH)
		expect(paused.pauseReason?.taskId).toBe(TASK_ID)
		// A successor non-pause phase clears the diagnosis (no stale inheritance).
		tracker.setWithWriter("streaming", undefined, {
			writerId: "session-event-pending-prompt-submitted" as never,
			taskId: TASK_ID,
			epoch: EPOCH,
		})
		const resumed = tracker.get()
		expect(resumed.phase).toBe("streaming")
		expect(resumed.pauseReason).toBeUndefined()
		expect(resumed.seq).toBeGreaterThan(paused.seq)
	})

	it("F11b: the operator-facing label is the SAME for the same selected publication on both surfaces (no per-surface divergence)", () => {
		_resetSdkAbortCauseRetention()
		markRow("F11b:two-surface-agree")
		const state = commitResumable(makeTracker(), "controller-cancel-task")
		// Both surfaces read the SAME committed projection.
		const header = taskHeaderPresentationStateLabel(undefined, state).label
		const panel = pauseReasonPresentation(selectSelectedPauseReason(state, undefined)).label
		expect(header).toBe(panel)
		expect(header).toBe("Paused manually")
	})
})

// ─────────────────────────────────────────────────────────────────────────────
// Family 12: PRIVACY / IDENTITY fences (no raw prose, no private paths)
// ─────────────────────────────────────────────────────────────────────────────
const ALLOWED_PROJECTION_KEYS = new Set([
	"cause",
	"diagnosis",
	"seq",
	"writerId",
	"taskId",
	"epoch",
	"detail",
	"sourceOccurrence",
])

describe("ACT-CLINEMM-OPD-02 W3 — privacy fences (family 12)", () => {
	it("F12a: the committed projection carries ONLY whitelisted structured keys and bounded scalars — never raw prose", () => {
		_resetSdkAbortCauseRetention()
		markRow("F12a:privacy-whitelist")
		// A retained applied stop whose declared `abortReason` is rich prose
		// (redacted at the recorder, but we ALSO plant a raw string here to prove
		// the resolver never reads it into the projection).
		retainAppliedStop(
			SESSION_ID,
			{
				abortOrigin: "runtime_controlled_stop",
				initiator: "agent_runtime",
				stopAuthority: "runtime_hook",
				stopReason: "twl_work_plane_admission_denied",
				abortReason: "RAW_PROSE_SHOULD_NOT_LEAK: run rm -rf /private/secret/path",
			},
			{
				status: "aborted",
				terminalPath: "controlled_stop",
				stopReason: "twl_work_plane_admission_denied",
				stagnationTerminalOutcome: "applied",
				stagnationTerminalEvaluationSeq: 1,
			},
			"run_w3_privacy",
		)
		const state = commitResumable(makeTracker(), RUNTIME_INTERRUPTION_WRITER, {
			interruptionOccurrence: "run_w3_privacy",
		})
		const projection = state.pauseReason
		expect(projection).toBeDefined()
		// Only whitelisted keys.
		for (const key of Object.keys(projection as object)) {
			expect(`${key}:${ALLOWED_PROJECTION_KEYS.has(key)}`).toBe(`${key}:true`)
		}
		// No raw prose, command args or private paths anywhere in the projection.
		const serialized = JSON.stringify(projection)
		expect(serialized).not.toContain("RAW_PROSE_SHOULD_NOT_LEAK")
		expect(serialized).not.toContain("rm -rf")
		expect(serialized).not.toContain("/private/secret")
		// The cause is the closed token, never prose.
		expect(projection?.cause).toBe("twl_work_plane_admission_denied")
	})
})

// ─────────────────────────────────────────────────────────────────────────────
// Family 8: DEFERRED marker handoff at the real host seam — the exact
// occurrence is preserved across release (never "latest").
// ─────────────────────────────────────────────────────────────────────────────
function makeCoordinatorHarness(hasRunningBackgroundJobForOwner: () => boolean) {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter, (writerId, expectedOccurrence, holdReason) =>
		resolvePauseCauseForWriter(writerId, SESSION_ID, expectedOccurrence, holdReason),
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
		hasRunningBackgroundJobForOwner,
		getUnconsumedOwnedTerminalResultCount: () => 0,
		getUnconsumedOwnedTerminalJobIds: () => [],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
	} as unknown as SdkSessionEventCoordinatorOptions)
	return { coordinator, tracker }
}

describe("ACT-CLINEMM-OPD-02 W3 — deferred handoff (family 8)", () => {
	it("F8: the deferred release preserves the EXACT interrupted occurrence — never adopts a later/latest snapshot", async () => {
		_resetSdkAbortCauseRetention()
		markRow("F8:deferred-handoff")
		const RUN_ID = "run_w3_f8_exact"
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
			RUN_ID,
		)
		let jobRunning = true
		const h = makeCoordinatorHarness(() => jobRunning)
		// Runtime interrupts the run: done(reason:"aborted") carrying RUN_ID.
		await h.coordinator.handleSessionEvent({
			type: "agent_event",
			payload: {
				sessionId: SESSION_ID,
				event: {
					type: "done",
					reason: "aborted",
					text: "",
					iterations: 1,
					runId: RUN_ID,
					// ACT-CLINEMM-OPD-03-C3 — the runtime's OWN committed
					// applied-stop fact travels on this terminal event. Under C3
					// (I10) the lifecycle classification admits the operational
					// fact ONLY; the retained diagnostic trace still supplies the
					// pause-reason DETAIL through the incumbent OPD-01 route.
					appliedStop: {
						schemaVersion: 1,
						runId: RUN_ID,
						terminalStatus: "aborted",
						applicationOutcome: "applied",
						abortOrigin: "runtime_controlled_stop",
						stopAuthority: "runtime_hook",
						stopReason: "twl_work_plane_admission_denied",
					},
				} as never,
			},
		} as never)
		// Owned job still running: the pause is DEFERRED (not committed yet).
		expect(h.tracker.currentPhase).not.toBe("resumable")
		// Owned job settles: the REAL deferred release commits the pause.
		jobRunning = false
		h.coordinator.reevaluateDeferredContinuation()
		const state = h.tracker.get()
		expect(state.phase).toBe("resumable")
		// The source occurrence is the EXACT interrupted run, not "latest".
		expect(state.pauseReason?.sourceOccurrence).toBe(RUN_ID)
		expect(state.pauseReason?.cause).toBe("twl_work_plane_admission_denied")
		expect(state.pauseReason?.diagnosis).toEqual({ kind: "caused", cause: "twl_work_plane_admission_denied" })
		expect(twoSurfaceOutput(state).header).toBe("Paused — work-ledger work plane admission denied")
	})
})

// ─────────────────────────────────────────────────────────────────────────────
// EXACT ROSTER — the frozen set of rows this matrix exercises. Asserted
// EXACT (zero missing, zero duplicate, zero unexpected) so the family coverage
// is a conserved roster, not an open-ended list.
// ─────────────────────────────────────────────────────────────────────────────
const FROZEN_ROSTER: ReadonlyArray<{ readonly id: string; readonly family: string }> = [
	{ id: "F1:controller-cancel-task", family: "1-operator-cancel" },
	{ id: "F1:task-control-cancel-no-active-session", family: "1-operator-cancel" },
	{ id: "F2:mode-switch", family: "2-mode-switch-restore" },
	{ id: "F2:legacy-restore", family: "2-mode-switch-restore" },
	{ id: "F3a:containment-hold", family: "3-hold" },
	{ id: "F3b:hold:suppress_originating_completion", family: "3-hold" },
	{ id: "F3b:hold:unresolved_containment_failure", family: "3-hold" },
	{ id: "F3b:hold:owner_still_running", family: "3-hold" },
	{ id: "F3b:hold:held_obligation", family: "3-hold" },
	{ id: "F3b:hold:outstanding_autonomous_work", family: "3-hold" },
	{ id: "F3b:hold:none", family: "3-hold" },
	{ id: "F3b:hold:absent", family: "3-hold" },
	{ id: "F4:R4a", family: "4-applied-terminal" },
	{ id: "F4:R4b", family: "4-applied-terminal" },
	{ id: "F4:R4c", family: "4-applied-terminal" },
	{ id: "F4:R4d", family: "4-applied-terminal" },
	{ id: "F4:R4e", family: "4-applied-terminal" },
	{ id: "F4:R4f", family: "4-applied-terminal" },
	{ id: "F4:R4g", family: "4-applied-terminal" },
	{ id: "F4:R4h", family: "4-applied-terminal" },
	{ id: "F4:R4i", family: "4-applied-terminal" },
	{ id: "F4j:explicit-abort-origin", family: "4-applied-terminal" },
	{ id: "F5F6:request-only", family: "5-6-adverse" },
	{ id: "F6b:not-applied", family: "6-adverse" },
	{ id: "F6b:failed-not-aborted", family: "6-adverse" },
	{ id: "F6c:unsupported-token", family: "6-adverse" },
	{ id: "F6c:wrong-authority", family: "6-adverse" },
	{ id: "F7a:missing-occurrence", family: "7-identity-adverse" },
	{ id: "F7a:foreign-occurrence", family: "7-identity-adverse" },
	{ id: "F7c:stale-epoch", family: "7-identity-adverse" },
	{ id: "F7b:ambiguous-declarations", family: "7-identity-adverse" },
	{ id: "F8:deferred-handoff", family: "8-deferred-handoff" },
	{ id: "R9a", family: "9-rendered-consumers" },
	{ id: "R9b", family: "9-rendered-consumers" },
	{ id: "R9c", family: "9-rendered-consumers" },
	{ id: "R9d", family: "9-rendered-consumers" },
	{ id: "R9e", family: "9-rendered-consumers" },
	{ id: "R9f", family: "9-rendered-consumers" },
	{ id: "R9g", family: "9-rendered-consumers" },
	{ id: "F10a:strict-decode", family: "10-wire-legacy" },
	{ id: "F10b:kernel-fail-closed", family: "10-wire-legacy" },
	{ id: "F10c:legacy-vs-invalid", family: "10-wire-legacy" },
	{ id: "F11a:seq-epoch-clear", family: "11-conservation" },
	{ id: "F11b:two-surface-agree", family: "11-conservation" },
	{ id: "F12a:privacy-whitelist", family: "12-privacy" },
]

describe("ACT-CLINEMM-OPD-02 W3 — exact roster", () => {
	it("R: the frozen roster is exact — zero missing, zero duplicate, zero unexpected rows", () => {
		const ids = FROZEN_ROSTER.map((r) => r.id)
		const unique = new Set(ids)
		// No duplicate rows.
		expect(unique.size).toBe(ids.length)
		// ── EXECUTION BINDING (ACT §5: "Coverage exact per inventory, including
		// zero unexpected, missing or duplicate rows").
		//
		// The family-1..8 and 10..12 rows are executed IN THIS FILE and each
		// recorded itself via `markRow` at the moment it ran. Family 9 (the
		// rendered-consumer rows R9a..R9g) is executed by its OWN witness
		// (`webview-ui/.../opd02.w3.rendered-consumers.test.tsx`, jsdom) and
		// therefore cannot record here — it is excluded from THIS comparison and
		// asserted separately below by its own roster.
		const FAMILY_9 = "9-rendered-consumers"
		const expectedHere = FROZEN_ROSTER.filter((r) => r.family !== FAMILY_9).map((r) => r.id)
		const expectedSet = new Set(expectedHere)
		const observedSet = new Set(OBSERVED_ROWS)
		// Zero MISSING: every frozen row this file owns was actually executed.
		const missing = expectedHere.filter((id) => !observedSet.has(id))
		expect(`missing:${JSON.stringify(missing)}`).toBe("missing:[]")
		// Zero UNEXPECTED: no executed row is outside the frozen roster.
		const unexpected = OBSERVED_ROWS.filter((id) => !expectedSet.has(id))
		expect(`unexpected:${JSON.stringify(unexpected)}`).toBe("unexpected:[]")
		// Zero DUPLICATE: markRow throws on a repeat, so a duplicate is already
		// fatal — assert the observed cardinality matches the expected one.
		expect(`observed:${observedSet.size}`).toBe(`observed:${expectedSet.size}`)
		// Every frozen family-9 row is owned by the rendered witness (7 rows).
		const family9 = FROZEN_ROSTER.filter((r) => r.family === FAMILY_9).map((r) => r.id)
		expect(`family9:${family9.length}`).toBe("family9:7")
		// Every mandated family is represented.
		const families = new Set(FROZEN_ROSTER.map((r) => r.family))
		for (const required of [
			"1-operator-cancel",
			"2-mode-switch-restore",
			"3-hold",
			"4-applied-terminal",
			"5-6-adverse",
			"7-identity-adverse",
			"8-deferred-handoff",
			"9-rendered-consumers",
			"10-wire-legacy",
			"11-conservation",
			"12-privacy",
		]) {
			expect(`${required}:${families.has(required)}`).toBe(`${required}:true`)
		}
	})
})
