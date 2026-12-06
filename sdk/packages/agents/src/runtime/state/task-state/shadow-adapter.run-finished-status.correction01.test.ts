/**
 * ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01 (W3) — THE STATUS-SENSITIVE
 * `run-finished` MAPPING.
 *
 * THE QUESTION THIS FILE ANSWERS
 * ------------------------------
 *   Does the production adapter map a `run-finished` event whose OWN payload
 *   carries `result.status === "aborted"` to `task_completed`?
 *
 * WHY IT MATTERS
 * --------------
 *   The runtime emits `run-finished` for BOTH a successful completion AND an
 *   ABORTED run (`agent-runtime.ts:5249-5254` — the `run-finished` branch is
 *   taken for every non-`failed` status, and `status` is `"aborted"` for a
 *   controlled stop). The terminal event's OWN `result.status` is therefore
 *   the fact that distinguishes them.
 *
 *   A controlled stop is NOT a completion. When the adapter maps it to
 *   `task_completed`, the shadow's reducer sets `lifecycle.kind = "completed"`
 *   and the visible task state reports a COMPLETION for a run that was
 *   deliberately stopped with its obligations still outstanding.
 *
 *   This is the DOWNSTREAM PROJECTION BOUNDARY of the completion-hold loop:
 *   the ledger correctly refuses completion and the run is stopped, but the
 *   projection reports "completed".
 *
 * NOTE ON CAUSATION (deliberately not claimed):
 *   This defect is a CONSEQUENCE-SHAPED, not the cause of the live completion
 *   loop. The live loop's cause was established separately: a completion hold
 *   is delivered as a runtime reminder and the loop CONTINUES
 *   (`agent-runtime.ts:5012-5019` and `5123-5127`). The two are distinct
 *   seams, and this file does not claim the projection defect causes the loop.
 *
 * WHAT IS REAL
 * ------------
 *   `adaptRuntimeEvent` (the production adapter) and `TaskStateShadow`
 *   (the production shadow) — both from the real source.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { describe, expect, it } from "vitest";
import type {
	AgentRuntimeExecutionState,
	AgentRuntimeRecoverySnapshot,
	AgentRuntimeStateSnapshot,
} from "@cline/shared";
import { adaptRuntimeEvent, TaskStateShadow } from "./shadow-adapter";

const NOW = 1_700_000_000_000;

function makeRecoverySnapshot(): AgentRuntimeRecoverySnapshot {
	return {
		state: "idle",
		tracker: {
			state: "idle",
			currentFamilyId: undefined,
			currentFamilyConfidence: "structured",
			currentFamilyEligible: false,
			currentToolName: undefined,
			currentToolFailureClass: undefined,
			repairAttempts: 0,
			episodeFailures: 1,
			episodeStart: NOW,
		},
		secondStage: "idle",
		episodeFailures: 1,
		maxEpisodeFailures: 5,
		circuitNoticeCount: 0,
	};
}

function makeExecutionState(): AgentRuntimeExecutionState {
	return { modelStreaming: false, tooling: false, awaitingApproval: false };
}

function makeSnapshot(status: string): AgentRuntimeStateSnapshot {
	return {
		agentId: "a",
		status,
		iteration: 1,
		messages: [],
		pendingToolCalls: [],
		usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, totalCost: 0 },
		runId: "run-1",
		recovery: makeRecoverySnapshot(),
		execution: makeExecutionState(),
	} as AgentRuntimeStateSnapshot;
}

/**
 * A `run-finished` event whose OWN payload carries the run's terminal status.
 *
 * This is the REAL shape the runtime emits: `agent-runtime.ts:5249-5254`
 * emits `{ type: "run-finished", snapshot, result }` for every non-`failed`
 * terminal status, and `result.status` is the run's terminal status.
 */
function runFinished(status: "completed" | "aborted") {
	return {
		type: "run-finished" as const,
		snapshot: makeSnapshot(status),
		result: {
			agentId: "a",
			runId: "run-1",
			status,
			iterations: 1,
			outputText: "",
			messages: [],
			usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, totalCost: 0 },
		},
	} as unknown as Parameters<typeof adaptRuntimeEvent>[0];
}

describe("adaptRuntimeEvent — the run-finished status discriminator", () => {
	it("W3.1 — a SUCCESSFUL run still maps to task_completed", () => {
		const out = adaptRuntimeEvent(runFinished("completed"), NOW);
		expect(out).toEqual([{ type: "task_completed", at: NOW }]);
	});

	it("W3.2 RED — an ABORTED run must NOT be reported as task_completed", () => {
		const out = adaptRuntimeEvent(runFinished("aborted"), NOW);
		// The run was deliberately STOPPED. Reporting it as a completion is a
		// false completion: the obligations were still outstanding.
		expect(out).not.toEqual([{ type: "task_completed", at: NOW }]);
		expect(out.some((msg) => msg.type === "task_completed")).toBe(false);
	});

	it("W3.3 — the shadow's lifecycle must not report 'completed' for an ABORTED run", () => {
		const shadow = new TaskStateShadow();
		const observation = shadow.observeRuntimeEvent(runFinished("aborted"), NOW);
		// The projection the visible task state reads.
		expect(observation?.model.lifecycle.kind).not.toBe("completed");
	});

	it("W3.4 — the shadow's lifecycle DOES report 'completed' for a SUCCESSFUL run", () => {
		const shadow = new TaskStateShadow();
		const observation = shadow.observeRuntimeEvent(runFinished("completed"), NOW);
		expect(observation?.model.lifecycle.kind).toBe("completed");
	});
});
