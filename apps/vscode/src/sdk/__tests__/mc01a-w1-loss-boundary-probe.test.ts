/**
 * ACT-CLINEMM-MODEL-CONVERGENCE-01A (MC-01A) — W1 PROBE.
 *
 * THE QUESTION
 * ------------
 * The exported incident bundle carries model-behavior-trace records
 * whose `payload` is `{}` for every tool, edit, request and compaction
 * event. Is that because the PRODUCER never captured a payload, or
 * because the EXPORT PROJECTION discarded a payload the recorder
 * actually held?
 *
 * THE EXPERIMENT
 * --------------
 * Drive the REAL production seam:
 *
 *   1. seed the REAL recorder through the REAL producer API
 *      (`recordModelBehaviorTrace`) with the payload SHAPES that the
 *      REAL SDK emitters produce (`agent-runtime.ts`), and
 *   2. read the RAW recorder records back (the upstream state), and
 *   3. read the SAME records through the REAL export projection
 *      (`collectEvidenceInventory`, the canonical incident ZIP's
 *      collector), and
 *   4. compare.
 *
 * If the raw record holds a payload and the projected record does not,
 * the loss boundary is the EXPORT PROJECTION, and the metadata is
 * AVAILABLE upstream.
 *
 * This is a PROBE, not a gate: it asserts nothing about the desired
 * outcome, it only MEASURES the boundary.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { collectEvidenceInventory } from "@/sdk/incident-evidence-inventory"
import {
	_resetModelBehaviorTrace,
	getModelBehaviorTraceRecords,
	recordModelBehaviorTrace,
	setModelBehaviorTraceEnabled,
} from "@/sdk/model-behavior-trace-runtime"

const SESSION = "session-mc01a-w1"
const TASK = "task-mc01a-w1"

describe("MC-01A W1 — where the model-behavior-trace payload is lost", () => {
	beforeEach(() => {
		_resetModelBehaviorTrace()
		setModelBehaviorTraceEnabled(true)
	})
	afterEach(() => {
		_resetModelBehaviorTrace()
		setModelBehaviorTraceEnabled(false)
	})

	it("PROBE — compares the RAW recorder state with the EXPORTED projection", () => {
		// The REAL shapes produced by the SDK emitters
		// (`sdk/packages/agents/src/agent-runtime.ts`).
		recordModelBehaviorTrace("tool_start", {
			sessionId: SESSION,
			runId: "run_probe",
			iteration: 7,
			modelRequestId: "model_request_probe",
			providerId: "minimax",
			modelId: "MiniMax-M3.1-Flash",
			payload: {
				toolName: "editor",
				toolCallId: "call_probe",
				origin: "model_requested",
			},
		})
		recordModelBehaviorTrace("edit_attempt", {
			sessionId: SESSION,
			runId: "run_probe",
			payload: {
				toolCallId: "call_probe",
				toolName: "editor",
				operation: "replace",
				fileIdentity: "fp_abcdef",
				targetCount: 2,
				requestedChars: 128,
				approvalOutcome: "approved",
			},
		})
		recordModelBehaviorTrace("model_request_start", {
			sessionId: SESSION,
			runId: "run_probe",
			iteration: 7,
			payload: {
				messageCount: 12,
				totalChars: 4096,
				toolSchemaCount: 23,
			},
		})
		recordModelBehaviorTrace("edit_failure", {
			sessionId: SESSION,
			runId: "run_probe",
			payload: {
				failureCategory: "content_mismatch",
				toolName: "editor",
			},
		})
		recordModelBehaviorTrace("compaction_completed", {
			sessionId: SESSION,
			runId: "run_probe",
			payload: {
				compactionReason: "context_budget",
				removedMessages: 4,
			},
		})

		// (2) The RAW upstream recorder state.
		const raw = getModelBehaviorTraceRecords() as unknown as Record<string, unknown>[]
		const rawByEvent = new Map(raw.map((r) => [String(r.event), r]))

		// (3) The SAME records through the REAL export projection.
		const entry = collectEvidenceInventory({ taskId: TASK, sessionId: SESSION }).entries.find(
			(e) => e.sourceId === "model_behavior_trace",
		)
		const exported = (entry?.records ?? []) as Record<string, unknown>[]
		const exportedByEvent = new Map(exported.map((r) => [String(r.event), r]))

		const report: Record<string, unknown> = {}
		for (const event of ["tool_start", "edit_attempt", "model_request_start", "edit_failure", "compaction_completed"]) {
			const rawRecord = rawByEvent.get(event)
			const exportedRecord = exportedByEvent.get(event)
			report[event] = {
				rawPayload: rawRecord?.payload,
				exportedPayload: exportedRecord?.payload,
				rawTopLevelKeys: rawRecord ? Object.keys(rawRecord).sort() : undefined,
				exportedTopLevelKeys: exportedRecord ? Object.keys(exportedRecord).sort() : undefined,
			}
		}
		// Printed so the boundary is OBSERVABLE, not asserted.
		// biome-ignore lint/suspicious/noConsole: this is the probe's output channel.
		console.log("MC01A_W1_PROBE=" + JSON.stringify(report, null, 2))

		// The probe's only hard assertion: the export seam really ran
		// and really selected the subject's records.
		expect(entry?.selectedRecordCount).toBe(5)
		expect(exported.length).toBe(5)
	})
})
