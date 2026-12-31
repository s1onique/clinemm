/**
 * ACT-CLINEMM-OPD-01-C1 — PAUSE OCCURRENCE AUTHORITY AND DURABILITY.
 *
 * W1 RED WITNESS: same-session successive-run attribution leak.
 *
 * THE STRUCTURAL DEFECT UNDER TEST
 * --------------------------------
 * The host adapter `getRetainedAppliedStopEvidence(sessionId)`
 * (apps/vscode/src/sdk/turn-abort-origin.ts) resolves an APPLIED stop for a
 * committed `resumable` transition by selecting the LATEST retained
 * abnormal-terminal snapshot for the SESSION — with NO binding to the
 * execution occurrence / applied-interruption that the committed transition
 * actually belongs to.
 *
 * A session is NOT an execution occurrence. So when one session runs twice:
 *
 *   Run A: applied stagnation stop -> snapshot retained for the session.
 *   Resume -> incumbent phase cleared, a NEW execution occurrence begins.
 *   Run B: interrupted at its own `interrupted-resumable` transition, with
 *          NO applicable applied-stop evidence of its own.
 *
 * the incumbent lookup falls back to Run A's historical stagnation snapshot
 * and MISATTRIBUTES Run A's cause to Run B: the operator is told
 * "Paused due to stagnation" for a run for which no stagnation stop was ever
 * applied.
 *
 * EVIDENCE CLASSIFICATION (honest)
 * --------------------------------
 *   - The retained runtime records are SYNTHETIC / injected (an
 *     incident-shaped record stream; NOT a live capture and NO live UI).
 *   - Everything the records then flow through is REAL production code:
 *     the real abort-cause retention (`observeSdkAbortCauseRecord` /
 *     `captureSdkAbortCauseSnapshot`), the real host resolver
 *     (`resolvePauseCauseForWriter`), the real `TurnStateTracker`
 *     mutation seam, and the real operator presentation helpers.
 */

import {
	_resetSdkAbortCauseRetention,
	captureSdkAbortCauseSnapshot,
	observeSdkAbortCauseRecord,
	setSdkAbortCauseRecordProvider,
} from "@cline/core"
import { ModelBehaviorTraceRecorder } from "@cline/shared"
import { pauseReasonPresentation } from "@shared/pause-reason"
import { beforeEach, describe, expect, it } from "vitest"
import { taskHeaderPresentationStateLabel } from "../../../webview-ui/src/components/chat/task-header/taskHeaderTelemetryHelpers"
import { MessageIdMinter } from "../message-id-minter"
import { resolvePauseCauseForWriter } from "../turn-abort-origin"
import { TurnStateTracker } from "../turn-state-tracker"

const SESSION_ID = "1797781701903_opdc1"
const TASK_ID = "conv_opd01c1_task"
const EPOCH = 4

const INTERRUPTED_WRITER = "session-event-turn-complete-interrupted-resumable"

type TraceEvent = "model_request_start" | "run_abort_requested" | "run_terminated"

/** Install a recorder as the retention's record provider; return the observe helper. */
function installRecorder(): {
	observe: (event: TraceEvent, payload: Record<string, unknown>, identity?: Record<string, unknown>) => void
} {
	const recorder = new ModelBehaviorTraceRecorder()
	recorder.setEnabled(true)
	setSdkAbortCauseRecordProvider(() => recorder.getRecords())
	const observe = (event: TraceEvent, payload: Record<string, unknown>, identity: Record<string, unknown> = {}): void => {
		const stored = recorder.record(
			event,
			{ sessionId: SESSION_ID, runId: "run_opdc1", modelRequestId: "req_opdc1", ...identity },
			payload,
		)
		observeSdkAbortCauseRecord(stored)
		captureSdkAbortCauseSnapshot(stored)
	}
	return { observe }
}

/** Run A: an APPLIED execution-stagnation stop retained for the session. */
function retainRunAStagnationStop(identity: Record<string, unknown>): void {
	const { observe } = installRecorder()
	observe("model_request_start", {}, identity)
	observe(
		"run_abort_requested",
		{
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
		},
		identity,
	)
	// ACT-CLINEMM-OPD-01-C2: the terminal record carries the APPLICATION fact.
	observe(
		"run_terminated",
		{
			status: "aborted",
			terminalPath: "controlled_stop",
			stopReason: "execution_stagnation_recovery_exhausted",
			stagnationTerminalOutcome: "applied",
			stagnationTerminalEvaluationSeq: 1,
		},
		identity,
	)
}

/** The REAL production tracker wired to the REAL host pause-cause resolver. */
function makeTracker(sessionId: string | undefined = SESSION_ID): TurnStateTracker {
	return new TurnStateTracker(new MessageIdMinter(), (writerId, expectedOccurrence) =>
		resolvePauseCauseForWriter(writerId, sessionId, expectedOccurrence),
	)
}

/** Commit one `resumable` transition through the REAL mutation seam. */
function commitResumable(tracker: TurnStateTracker, writerId: string, epoch = EPOCH, interruptionOccurrence?: string) {
	tracker.setWithWriter("resumable", undefined, {
		writerId: writerId as never,
		taskId: TASK_ID,
		epoch,
		// ACT-CLINEMM-OPD-01-C2: the expected interruption occurrence is supplied
		// by the ACCEPTED transition. The C1 witnesses below that assert a KNOWN
		// runtime cause now supply it explicitly — attributing by session alone
		// is exactly the C2 defect.
		...(interruptionOccurrence !== undefined ? { interruptionOccurrence } : {}),
	})
	return tracker.get()
}

beforeEach(() => {
	_resetSdkAbortCauseRetention()
})

describe("ACT-CLINEMM-OPD-01-C1 — pause occurrence authority (RED)", () => {
	it("same-session successive run: Run B (no applicable evidence) must NOT inherit Run A's stagnation cause", () => {
		// RUN A — applied stagnation stop retained for the session.
		retainRunAStagnationStop({ runId: "run_A" })
		const tracker = makeTracker()

		const first = commitResumable(tracker, INTERRUPTED_WRITER, EPOCH, "run_A")
		expect(first.pauseReason?.cause).toBe("execution_stagnation_exhausted")

		// RESUME — a new execution occurrence begins in the SAME session.
		tracker.setWithWriter("streaming", undefined, {
			writerId: "controller-ask-response" as never,
			taskId: TASK_ID,
			epoch: EPOCH,
		})
		expect(tracker.get().pauseReason).toBeUndefined()

		// RUN B — interrupted at its own interrupted-resumable transition with
		// NO applicable applied-stop evidence of its own (Run A's snapshot is
		// the latest retained for the session).
		const second = commitResumable(tracker, INTERRUPTED_WRITER)

		// THE DISCRIMINATOR: Run B must NOT be labelled stagnation from Run A.
		// ACT-CLINEMM-OPD-02: the negative attribution is preserved (the legacy
		// sentinel cause, no source occurrence, no stagnation) and the surface
		// now names the SPECIFIC integrity fault rather than the generic phrase.
		expect(second.pauseReason?.cause).toBe("unavailable")
		expect(second.pauseReason?.sourceOccurrence).toBeUndefined()
		expect(second.pauseReason?.diagnosis).toEqual({
			kind: "integrity_fault",
			fault: "missing_expected_occurrence",
		})
		const header = taskHeaderPresentationStateLabel(undefined, second)
		expect(header.label).toBe("Paused — diagnosis fault: no expected execution occurrence")
		expect(pauseReasonPresentation(second.pauseReason).label).not.toContain("stagnation")
	})

	it("split fields across two run_abort_requested events must NOT compose into a stagnation tuple", () => {
		const { observe } = installRecorder()
		observe("model_request_start", {})
		// Two requests, each individually incomplete.
		observe("run_abort_requested", {
			abortOrigin: "runtime_controlled_stop",
			stopAuthority: "terminal_authority",
		})
		observe("run_abort_requested", {
			stopReason: "execution_stagnation_recovery_exhausted",
		})
		observe("run_terminated", { status: "aborted", terminalPath: "controlled_stop" })

		const tracker = makeTracker()
		const state = commitResumable(tracker, INTERRUPTED_WRITER)
		// No SINGLE instruction carried the authoritative tuple.
		expect(state.pauseReason?.cause).toBe("unavailable")
	})
})

/** Retain an APPLIED stagnation stop for ONE run (distinct identity + counts). */
function retainStagnationStopFor(runId: string, counts: Record<string, number>): void {
	const { observe } = installRecorder()
	observe("model_request_start", {}, { runId })
	observe(
		"run_abort_requested",
		{
			abortOrigin: "runtime_controlled_stop",
			initiator: "agent_runtime",
			stopAuthority: "terminal_authority",
			stopReason: "execution_stagnation_recovery_exhausted",
			// ACT-CLINEMM-OPD-01-C3 (P10): the request's own evaluation identity,
			// matching the terminal record's applied evaluation identity below.
			stagnationTerminalEvaluationSeq: 1,
			...counts,
		},
		{ runId },
	)
	// ACT-CLINEMM-OPD-01-C2: the terminal record carries the APPLICATION fact.
	observe(
		"run_terminated",
		{
			status: "aborted",
			terminalPath: "controlled_stop",
			stopReason: "execution_stagnation_recovery_exhausted",
			stagnationTerminalOutcome: "applied",
			stagnationTerminalEvaluationSeq: 1,
		},
		{ runId },
	)
}

function resumeToStreaming(tracker: TurnStateTracker): void {
	tracker.setWithWriter("streaming", undefined, {
		writerId: "controller-ask-response" as never,
		taskId: TASK_ID,
		epoch: EPOCH,
	})
}

describe("ACT-CLINEMM-OPD-01-C1 — regression witnesses (GREEN)", () => {
	it("C1.2: same-session Run B with its OWN valid stagnation cause projects B's detail, not A's", () => {
		retainStagnationStopFor("run_A", {
			stagnationUnproductiveRounds: 5,
			stagnationUnproductiveRoundThreshold: 5,
		})
		const tracker = makeTracker()
		const first = commitResumable(tracker, INTERRUPTED_WRITER, EPOCH, "run_A")
		expect(first.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		expect(first.pauseReason?.sourceOccurrence).toBe("run_A")

		resumeToStreaming(tracker)

		// Run B has its OWN applied stop with a different streak/threshold.
		retainStagnationStopFor("run_B", {
			stagnationUnproductiveRounds: 4,
			stagnationUnproductiveRoundThreshold: 4,
		})
		const second = commitResumable(tracker, INTERRUPTED_WRITER, EPOCH, "run_B")
		expect(second.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		expect(second.pauseReason?.sourceOccurrence).toBe("run_B")
		expect(second.pauseReason?.detail?.finalUnproductiveRounds).toBe(4)
		expect(second.pauseReason?.detail?.unproductiveRoundThreshold).toBe(4)
	})

	it("C1.5: accepted operator interruption positive control projects 'Paused manually'", () => {
		const tracker = makeTracker()
		const state = commitResumable(tracker, "controller-cancel-task")
		expect(state.pauseReason?.cause).toBe("operator_interruption")
		expect(taskHeaderPresentationStateLabel(undefined, state).label).toBe("Paused manually")
	})

	it("C1.4: no retained evidence (disabled/absent) fails closed to unavailable", () => {
		const tracker = makeTracker()
		const state = commitResumable(tracker, INTERRUPTED_WRITER)
		expect(state.pauseReason?.cause).toBe("unavailable")
		expect(state.pauseReason?.sourceOccurrence).toBeUndefined()
	})

	it("C1.6: a duplicate re-commit of the SAME resumable pause preserves the accepted cause", () => {
		retainStagnationStopFor("run_A", {
			stagnationUnproductiveRounds: 5,
			stagnationUnproductiveRoundThreshold: 5,
		})
		const tracker = makeTracker()
		const first = commitResumable(tracker, INTERRUPTED_WRITER, EPOCH, "run_A")
		expect(first.pauseReason?.cause).toBe("execution_stagnation_exhausted")

		// Duplicate write while already committed `resumable` — same occurrence.
		const duplicate = commitResumable(tracker, INTERRUPTED_WRITER, EPOCH, "run_A")
		expect(duplicate.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		expect(duplicate.pauseReason?.sourceOccurrence).toBe("run_A")
	})

	it("C1.11: invalid bounded counts (non-integral/negative) are rejected, never fabricated or rounded", () => {
		retainStagnationStopFor("run_A", {
			stagnationUnproductiveRounds: 5.5,
			stagnationUnproductiveRoundThreshold: -1,
		})
		const tracker = makeTracker()
		const state = commitResumable(tracker, INTERRUPTED_WRITER, EPOCH, "run_A")
		expect(state.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		expect(state.pauseReason?.detail?.finalUnproductiveRounds).toBeUndefined()
		expect(state.pauseReason?.detail?.unproductiveRoundThreshold).toBeUndefined()
	})
})
