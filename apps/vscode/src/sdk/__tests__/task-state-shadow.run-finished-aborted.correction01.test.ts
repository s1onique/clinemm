/**
 * ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01 (W3) — THE CONSUMER-SIDE
 * REPRODUCTION OF THE `run-finished` STATUS DEFECT.
 *
 * THE QUESTION THIS FILE ANSWERS
 * ------------------------------
 *   At the ACTUAL CONSUMER of the runtime event — the production shadow
 *   comparator — does a `run-finished` event whose OWN payload carries
 *   `result.status === "aborted"` produce a `task_completed` observation and
 *   a visible "completed" task state?
 *
 * WHY THE ADAPTER-LEVEL TEST IS NOT ENOUGH
 * -----------------------------------------
 *   The adapter test (`sdk/packages/agents/src/runtime/state/task-state/
 *   shadow-adapter.run-finished-status.correction01.test.ts`) proves the
 *   mapping. THIS file proves the CONSEQUENCE at the consumer that production
 *   actually uses: `TaskShadowComparator.observeRuntimeEvent` -> the real
 *   `TaskStateShadow` -> the real reducer -> the projected phase and the
 *   lifecycle the visible task state reads.
 *
 * WHAT IS REAL
 * ------------
 *   `TaskShadowComparator` (apps/vscode/src/sdk/task-state-shadow.ts) — the
 *   production comparator — with the REAL `TaskStateShadow` and the REAL
 *   reducer from `@cline/agents`. Only the runtime EVENT is constructed.
 *
 * WHAT IS DELIBERATELY NOT DONE
 * -----------------------------
 *   - The comparator is NEVER mutated into agreement: the legacy phase is
 *     whatever the fixture states, and the divergence is recorded truthfully.
 *   - No completion is asserted for the aborted run.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import type { AgentRuntimeEvent, AgentRuntimeStateSnapshot } from "@cline/shared"
import { describe, expect, it } from "vitest"
import { TaskShadowComparator } from "../task-state-shadow"

const NOW = 1_700_000_000_000

function makeSnapshot(status: string): AgentRuntimeStateSnapshot {
	return {
		agentId: "a",
		status,
		iteration: 1,
		messages: [],
		pendingToolCalls: [],
		usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, totalCost: 0 },
		runId: "run-1",
		recovery: {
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
		},
		execution: { modelStreaming: false, tooling: false, awaitingApproval: false },
	} as unknown as AgentRuntimeStateSnapshot
}

/**
 * The REAL event shape the runtime emits for a terminal run
 * (`agent-runtime.ts:5249-5254`): `run-finished` carries the run's terminal
 * `result.status`, and `status` is `"aborted"` for a controlled stop.
 */
function runFinished(status: "completed" | "aborted"): AgentRuntimeEvent {
	return {
		type: "run-finished",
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
	} as unknown as AgentRuntimeEvent
}

describe("ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01 / W3 — the consumer-side run-finished status discriminator", () => {
	it("W3.C1 RED — an ABORTED run must not be observed as a COMPLETION at the consumer", () => {
		const comparator = new TaskShadowComparator()
		const { observation } = comparator.observeRuntimeEvent(runFinished("aborted"), "idle", NOW)

		// The consumer's own observation must not say "the task completed".
		expect(observation.event).not.toBe("task_completed")
		// And the visible lifecycle must not report a completion.
		expect(observation.model.lifecycle.kind).not.toBe("completed")
		// The projected phase must not report a completion either.
		expect(observation.projections.turnPhase).not.toBe("completed")
	})

	it("W3.C2 — a SUCCESSFUL run IS observed as a completion at the consumer", () => {
		const comparator = new TaskShadowComparator()
		const { observation } = comparator.observeRuntimeEvent(runFinished("completed"), "idle", NOW)

		expect(observation.event).toBe("task_completed")
		expect(observation.model.lifecycle.kind).toBe("completed")
		expect(observation.projections.turnPhase).toBe("completed")
	})

	it("W3.C3 — an ABORTED run leaves the comparator's OWN snapshot non-completed", () => {
		const comparator = new TaskShadowComparator()
		comparator.observeRuntimeEvent(runFinished("aborted"), "idle", NOW)
		// The comparator's own debug snapshot is what the host reads.
		expect(comparator.debugSnapshot().lifecycle.kind).not.toBe("completed")
	})
})
