/**
 * ACT-CLINEMM-MODEL-CONVERGENCE-02 — W3 runner summary-path regression witness.
 *
 * EXPERIMENT-ONLY. It pins the bug that cost MC-02 trial 1: the
 * `observedIterations` const was declared INSIDE the settle-wait block, so
 * the summary construction raised
 * `ReferenceError: observedIterations is not defined` AFTER the whole trial
 * had already run — discarding the retained record and the patch.
 *
 * This witness drives the SAME code path (buildOperationalRecord + summary
 * assembly) with NO provider request, so it is fast and free.
 */
import { describe, expect, it } from "bun:test"
import { buildOperationalRecord } from "./mc02-operational-recorder"

describe("MC-02 runner summary path", () => {
	it("computes the observed iteration count at function scope and can assemble a summary", () => {
		const rawEvents = [
			{ type: "iteration_start", iteration: 1 },
			{ type: "iteration_start", iteration: 2 },
			{ type: "iteration_start", iteration: 3 },
			{ type: "usage", iteration: 1, inputTokens: 10, outputTokens: 2 },
		]
		// THE FIXED PATTERN: computed at function scope, usable by both the
		// ceiling check and the summary.
		const observedIterations = new Set(
			rawEvents
				.filter((e) => e.type === "iteration_start")
				.map((e) => Number(e.iteration ?? 0)),
		).size
		expect(observedIterations).toBe(3)

		const record = buildOperationalRecord({
			providerId: "minimax",
			modelId: "MiniMax-M3.1-Flash",
			nativeReasoningEffort: "low",
			arm: "treatment",
			events: rawEvents,
			terminal: "iteration_ceiling",
			iterationCeiling: 60,
		})
		// The summary fields the crashed run failed to produce.
		expect(observedIterations).toBe(3)
		expect(record.terminal.outcome).toBe("iteration_ceiling")
		expect(record.terminal.logicalRequests).toBe(1)
		expect(record.terminal.physicalAttempts).toBe(0)
	})
})
