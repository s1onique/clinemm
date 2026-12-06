/**
 * ACT-CLINEMM-MODEL-CONVERGENCE-02 — W0.2 lifecycle qualification.
 *
 * EXPERIMENT-ONLY test. It lives in the experiment's evidence directory and
 * is not part of any production tree.
 *
 * WHAT IT PROVES
 * --------------
 * The corrected settle-wait distinguishes the REAL SDK session statuses, so
 * that MC-02's terminal outcomes are truthful:
 *
 *  - MC-01 waited for `"aborted"`, which is NOT a session status the SDK
 *    reports. The SDK reports `"cancelled"` for an aborted turn
 *    (`local-runtime-host.ts:3787`). MC-01 therefore NEVER recognised an
 *    aborted/ceiling trial as settled, and every such trial ran to the
 *    wall-clock deadline. This test pins the corrected set.
 *
 *  - An UNKNOWN status must NOT be treated as settled, or a running trial
 *    would be silently truncated.
 *
 *  - `"idle"` is a settled state but does NOT prove task success, so it maps
 *    to `unknown` and never to `completed`.
 *
 *  - The four truthful terminal outcomes are mutually distinguishable:
 *    `completed`, `failed`, `cancelled`, `timed_out` (plus
 *    `iteration_ceiling`).
 *
 * It ALSO re-proves the privacy boundary of the retained record produced by
 * the lifecycle runner, because the runner is the component that persists.
 *
 * Run with:
 *   bun test docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02/evidence/mc02-lifecycle.qualification.test.ts
 */
import { describe, expect, it } from "bun:test"

import {
	isSettledStatus,
	MC02_SETTLED_STATUSES,
	outcomeFromStatus,
} from "./mc02-trial-runner"
import { auditRecordForForbiddenContent, buildOperationalRecord } from "./mc02-operational-recorder"

describe("MC-02 lifecycle — settled-status contract", () => {
	it("recognises exactly the statuses the REAL SDK reports", () => {
		// Observed from local-runtime-host.ts:3787 (finalizeSingleRun),
		// :3801 (failSession), :2301/:2324 (cancelled), :818 (idle).
		expect(isSettledStatus("completed")).toBe(true)
		expect(isSettledStatus("failed")).toBe(true)
		expect(isSettledStatus("cancelled")).toBe(true)
		expect(isSettledStatus("idle")).toBe(true)
		expect(MC02_SETTLED_STATUSES).toEqual(["completed", "failed", "cancelled", "idle"])
	})

	it("does NOT treat the non-status MC-01 waited for as settled", () => {
		// "aborted" is an AgentResult finishReason, NOT a session status.
		// The SDK's session status for an aborted turn is "cancelled".
		expect(isSettledStatus("aborted")).toBe(false)
		// MC-01's own wait list, replayed against the corrected predicate.
		const mc01WaitList = ["completed", "failed", "idle", "aborted"]
		const recognised = mc01WaitList.filter((s) => isSettledStatus(s))
		expect(recognised).toEqual(["completed", "failed", "idle"])
		// The status MC-01 MISSED is precisely the aborted/ceiling one.
		expect(isSettledStatus("cancelled")).toBe(true)
	})

	it("does not treat an unknown or missing status as settled", () => {
		expect(isSettledStatus(undefined)).toBe(false)
		expect(isSettledStatus("running")).toBe(false)
		expect(isSettledStatus("pending")).toBe(false)
		expect(isSettledStatus("")).toBe(false)
		expect(isSettledStatus("weird")).toBe(false)
	})

	it("maps each settled status onto its truthful terminal outcome", () => {
		expect(outcomeFromStatus("completed")).toBe("completed")
		expect(outcomeFromStatus("failed")).toBe("failed")
		expect(outcomeFromStatus("cancelled")).toBe("cancelled")
	})

	it("never reports an idle session as a successful completion", () => {
		// "idle" means "no running turn", not "the task succeeded".
		expect(outcomeFromStatus("idle")).toBe("unknown")
		expect(outcomeFromStatus("idle")).not.toBe("completed")
		expect(outcomeFromStatus(undefined)).toBe("unknown")
	})

	it("keeps the terminal outcomes mutually distinguishable", () => {
		const outcomes = new Set([
			outcomeFromStatus("completed"),
			outcomeFromStatus("failed"),
			outcomeFromStatus("cancelled"),
			outcomeFromStatus("idle"),
		])
		expect(outcomes.size).toBe(4)
	})
})

describe("MC-02 lifecycle — retained record truthfulness", () => {
	it("records the terminal outcome truthfully and keeps the privacy boundary", () => {
		const record = buildOperationalRecord({
			providerId: "minimax",
			modelId: "MiniMax-M3.1-Flash",
			nativeReasoningEffort: "low",
			arm: "treatment",
			events: [
				{ type: "iteration_start", iteration: 1 },
				{ type: "usage", iteration: 1, inputTokens: 100, outputTokens: 10 },
				{
					type: "content_start",
					contentType: "tool",
					toolName: "run_commands",
					toolCallId: "call_1",
				},
				{
					type: "content_end",
					contentType: "tool",
					toolName: "run_commands",
					toolCallId: "call_1",
					durationMs: 500,
					executionDisposition: "executed",
				},
			],
			terminal: "timed_out",
			iterationCeiling: 60,
			deadlineSeconds: 2400,
			operatorIntervention: true,
			elapsedMs: 2400000,
		})

		expect(record.terminal.outcome).toBe("timed_out")
		expect(record.terminal.operatorIntervention).toBe(true)
		expect(record.terminal.iterationCeiling).toBe(60)
		expect(record.terminal.deadlineSeconds).toBe(2400)
		expect(record.terminal.logicalRequests).toBe(1)
		expect(record.terminal.physicalAttempts).toBe(1)
		expect(record.tools[0].outcome).toBe("success")
		expect(record.tools[0].durationMs).toBe(500)
		expect(auditRecordForForbiddenContent(record)).toEqual([])
	})

	it("reports an iteration-ceiling outcome as distinct from a timeout", () => {
		const ceiling = buildOperationalRecord({
			providerId: "minimax",
			modelId: "MiniMax-M3.1-Flash",
			events: [],
			terminal: "iteration_ceiling",
			iterationCeiling: 60,
		})
		const timeout = buildOperationalRecord({
			providerId: "minimax",
			modelId: "MiniMax-M3.1-Flash",
			events: [],
			terminal: "timed_out",
			deadlineSeconds: 2400,
		})
		expect(ceiling.terminal.outcome).toBe("iteration_ceiling")
		expect(timeout.terminal.outcome).toBe("timed_out")
		expect(ceiling.terminal.outcome).not.toBe(timeout.terminal.outcome)
	})
})
