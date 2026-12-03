/**
 * ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01 — Amendment A (W1).
 *
 * DETERMINISTIC OFFLINE RED/GREEN REGRESSION FOR THE EVIDENCE-AGGREGATION
 * DEFECTS.
 *
 * The raw receipts of the predecessor ACT are used as REGRESSION FIXTURES.
 * No provider request is made, no credential is read, and no network
 * access occurs: this suite is a pure function of the frozen JSONL.
 *
 * RED   — the legacy (defective) aggregation reproduces each demonstrated
 *        defect against the frozen receipts.
 * GREEN — the corrected aggregation produces the required reference values.
 *
 * The corrected reference values are fixed by the Amendment A contract:
 *
 *   | Arm | Total elapsed ms | Accepted | ms/accepted |
 *   | A   |           28126  |    6     |    4687.67  |
 *   | B   |           21290  |    5     |    4258.00  |
 *   | C   |            6658  |    2     |    3329.00  |
 *   | D   |           19229  |    6     |    3204.83  |
 *   | E   |           28717  |    6     |    4786.17  |
 *
 *   A/C pooled (documented wire equivalence): 34784 ms / 8 = 4348 ms.
 */

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
	A_C_WIRE_EQUIVALENCE,
	type ArmAggregate,
	aggregateArm,
	groupRuns,
	type InvocationRecord,
	legacyAggregateArm,
	type RunAggregate,
	roundAggregate,
} from "./minimax-reasoning-arms-aggregation";

const HERE = dirname(fileURLToPath(import.meta.url));

/** The repository root, located from this file's own location. */
const REPO_ROOT = resolve(HERE, "../../../../..");

/** The frozen evidence directory of the predecessor ACT. */
const FROZEN_DIR = resolve(
	REPO_ROOT,
	".factory/evidence/ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01",
);

/** The frozen evidence directory of this amendment. */
const AMENDMENT_DIR = resolve(
	REPO_ROOT,
	".factory/evidence/ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01-AMENDMENT-A",
);

/** Read a frozen JSONL receipt file as invocation records. */
function readInvocations(file: string): InvocationRecord[] {
	const raw = readFileSync(resolve(FROZEN_DIR, file), "utf8");
	return raw
		.trim()
		.split("\n")
		.map((line) => JSON.parse(line) as InvocationRecord)
		.filter((record) => record.kind === "invocation");
}

/** Read a frozen JSON artifact. */
function readJson<T>(file: string): T {
	return JSON.parse(readFileSync(resolve(FROZEN_DIR, file), "utf8")) as T;
}

const PRIMARY = readInvocations("live-results.jsonl");
const CONTEXT_SCALE = readInvocations("context-scale-live-results.jsonl");
const EXACT_HEAD = readInvocations("exact-head-live-results.jsonl");
const PILOT = readInvocations("pilot-live-results.jsonl");

const PRIMARY_RUNS = groupRuns(PRIMARY, "primary");
const CONTEXT_SCALE_RUNS = groupRuns(CONTEXT_SCALE, "context-scale");
const EXACT_HEAD_RUNS = groupRuns(EXACT_HEAD, "exact-head");
const PILOT_RUNS = groupRuns(PILOT, "pilot");

/** The corrected aggregate of one arm of one experiment. */
function arm(
	runs: readonly RunAggregate[],
	experiment: string,
	armId: string,
	fixture: string | null = null,
): ArmAggregate {
	return roundAggregate(
		aggregateArm(runs, { experiment, arms: [armId], fixture }),
	);
}

describe("W1 RED — the legacy aggregation reproduces each demonstrated defect", () => {
	it("D1: arm A / F2 / repetition 2 loses the second reported observation (74 instead of 104)", () => {
		const run = PRIMARY_RUNS.find(
			(candidate) =>
				candidate.arm === "A" &&
				candidate.fixture === "F2" &&
				candidate.repetition === 2,
		);
		expect(run).toBeDefined();
		// The run holds TWO reported observations: 74 and 30.
		expect(run?.providerThinkingTokens).toBe(104);
		expect(run?.usageCoverage).toBe("complete");

		// The legacy aggregation reports only the FIRST non-zero value.
		const legacy = legacyAggregateArm(PRIMARY, "A");
		const legacyRun = legacyAggregateArm(
			PRIMARY.filter(
				(record) =>
					record.arm === "A" &&
					record.fixture === "F2" &&
					record.repetition === 2,
			),
			"A",
		);
		expect(legacyRun.providerThinkingTokens).toBe(74);
		expect(legacyRun.providerThinkingTokens).not.toBe(104);
		expect(legacy).toBeDefined();
	});

	it("D1: arm E / F2 / repetition 2 loses the second reported observation (118 instead of 242)", () => {
		const run = PRIMARY_RUNS.find(
			(candidate) =>
				candidate.arm === "E" &&
				candidate.fixture === "F2" &&
				candidate.repetition === 2,
		);
		expect(run?.providerThinkingTokens).toBe(242);
		expect(run?.usageCoverage).toBe("complete");

		const legacyRun = legacyAggregateArm(
			PRIMARY.filter(
				(record) =>
					record.arm === "E" &&
					record.fixture === "F2" &&
					record.repetition === 2,
			),
			"E",
		);
		expect(legacyRun.providerThinkingTokens).toBe(118);
		expect(legacyRun.providerThinkingTokens).not.toBe(242);
	});

	it("D3: the legacy primary metric divides a MEDIAN by a COUNT (512.67 for arm D)", () => {
		const legacyD = legacyAggregateArm(PRIMARY, "D");
		expect(legacyD.msPerAcceptedFixture).toBe(512.67);
		// The corrected metric is total elapsed / accepted runs.
		expect(arm(PRIMARY_RUNS, "primary", "D").msPerAcceptedFixture).toBe(
			3204.83,
		);
	});

	it("D4: the frozen F2-only arm summaries are POOLED (every arm carries the same numbers)", () => {
		const frozen = readJson<{
			f2_only: Record<string, { runs: number; accepted: number }>;
		}>("comparison.json");
		const arms = Object.keys(frozen.f2_only);
		expect(arms.length).toBeGreaterThan(1);
		const signatures = new Set(
			arms.map((armId) => JSON.stringify(frozen.f2_only[armId])),
		);
		// Every arm carries the SAME pooled signature: the defect.
		expect(signatures.size).toBe(1);
	});

	it("D5: the frozen context-scale per-arm summaries are POOLED", () => {
		const frozen = readJson<{
			f2_only_context_scale: Record<string, { runs: number; accepted: number }>;
		}>("comparison.json");
		const arms = Object.keys(frozen.f2_only_context_scale);
		const signatures = new Set(
			arms.map((armId) => JSON.stringify(frozen.f2_only_context_scale[armId])),
		);
		expect(signatures.size).toBe(1);
	});
});

describe("W1 GREEN — the corrected aggregation produces the required reference values", () => {
	it("primary matrix: total elapsed ms, accepted runs and ms/accepted per arm", () => {
		const expected: Record<
			string,
			{ totalElapsedMs: number; accepted: number; msPerAcceptedFixture: number }
		> = {
			A: { totalElapsedMs: 28126, accepted: 6, msPerAcceptedFixture: 4687.67 },
			B: { totalElapsedMs: 21290, accepted: 5, msPerAcceptedFixture: 4258 },
			C: { totalElapsedMs: 6658, accepted: 2, msPerAcceptedFixture: 3329 },
			D: { totalElapsedMs: 19229, accepted: 6, msPerAcceptedFixture: 3204.83 },
			E: { totalElapsedMs: 28717, accepted: 6, msPerAcceptedFixture: 4786.17 },
		};
		for (const [armId, reference] of Object.entries(expected)) {
			const aggregate = arm(PRIMARY_RUNS, "primary", armId);
			expect(aggregate.totalElapsedMs, armId).toBe(reference.totalElapsedMs);
			expect(aggregate.accepted, armId).toBe(reference.accepted);
			expect(aggregate.msPerAcceptedFixture, armId).toBe(
				reference.msPerAcceptedFixture,
			);
		}
	});

	it("the failed arm-B run's elapsed time is preserved in the numerator", () => {
		const aggregate = arm(PRIMARY_RUNS, "primary", "B");
		const failed = PRIMARY_RUNS.find(
			(run) => run.arm === "B" && run.fixture === "F2" && run.repetition === 3,
		);
		expect(failed?.accepted).toBe(false);
		expect(aggregate.rejected).toBe(1);
		// The failed run's 3736 ms IS inside the numerator.
		expect(aggregate.totalElapsedMs).toBeGreaterThan(failed?.elapsedMs ?? 0);
		// Without it the metric would be 17554/5 = 3510.8.
		expect(aggregate.msPerAcceptedFixture).toBe(4258);
		expect(aggregate.msPerAcceptedFixture).not.toBe(3510.8);
	});

	it("A/C pooled only under the documented wire equivalence: 34784 ms / 8 = 4348 ms", () => {
		const pooled = roundAggregate(
			aggregateArm(PRIMARY_RUNS, {
				experiment: "primary",
				arms: ["A", "C"],
				equivalences: [A_C_WIRE_EQUIVALENCE],
			}),
		);
		expect(pooled.totalElapsedMs).toBe(34784);
		expect(pooled.accepted).toBe(8);
		expect(pooled.msPerAcceptedFixture).toBe(4348);
	});

	it("pooling arms WITHOUT a documented wire equivalence is refused", () => {
		expect(() =>
			aggregateArm(PRIMARY_RUNS, {
				experiment: "primary",
				arms: ["D", "E"],
				equivalences: [A_C_WIRE_EQUIVALENCE],
			}),
		).toThrow(/not authorized by a documented wire equivalence/);
	});

	it("missing usage information is preserved, not collapsed into zero", () => {
		const missing = PRIMARY_RUNS.find(
			(run) => run.arm === "A" && run.fixture === "F1" && run.repetition === 1,
		);
		expect(missing?.usageCoverage).toBe("missing");
		expect(missing?.providerThinkingTokens).toBeNull();

		const aggregate = arm(PRIMARY_RUNS, "primary", "A");
		// Four of arm A's six runs reported NO usage at all.
		expect(aggregate.runsWithMissingUsage).toBe(4);
		expect(aggregate.runsWithPartialUsage).toBe(1);
		expect(aggregate.runsWithCompleteUsage).toBe(1);
	});

	it("a partial reported sum is distinguished from a complete reported total", () => {
		const partial = PRIMARY_RUNS.find(
			(run) => run.arm === "D" && run.fixture === "F2" && run.repetition === 1,
		);
		// 88 reported on turn 1, nothing reported on turn 2.
		expect(partial?.providerThinkingTokens).toBe(88);
		expect(partial?.usageCoverage).toBe("partial");

		const complete = PRIMARY_RUNS.find(
			(run) => run.arm === "E" && run.fixture === "F2" && run.repetition === 2,
		);
		expect(complete?.providerThinkingTokens).toBe(242);
		expect(complete?.usageCoverage).toBe("complete");
	});

	it("observation coverage is reported for every arm", () => {
		for (const armId of ["A", "B", "C", "D", "E"]) {
			const aggregate = arm(PRIMARY_RUNS, "primary", armId);
			expect(aggregate.usageCoverage.invocations, armId).toBeGreaterThan(0);
			expect(aggregate.usageCoverage.ratio, armId).toBeGreaterThan(0);
			expect(aggregate.usageCoverage.ratio, armId).toBeLessThanOrEqual(1);
			expect(
				aggregate.runsWithCompleteUsage +
					aggregate.runsWithPartialUsage +
					aggregate.runsWithMissingUsage,
				armId,
			).toBe(aggregate.runs);
		}
	});

	it("the F2-only summaries are PER ARM, not pooled", () => {
		const signatures = new Set<string>();
		for (const armId of ["A", "B", "C", "D", "E"]) {
			const aggregate = arm(PRIMARY_RUNS, "primary", armId, "F2");
			expect(aggregate.fixture, armId).toBe("F2");
			expect(aggregate.runs, armId).toBeGreaterThan(0);
			signatures.add(
				`${aggregate.totalElapsedMs}|${aggregate.accepted}|${aggregate.msPerAcceptedFixture}`,
			);
		}
		// The corrected F2-only summaries DIFFER per arm.
		expect(signatures.size).toBeGreaterThan(1);
	});

	it("the context-scale per-arm summaries are PER ARM, not pooled", () => {
		const a = arm(CONTEXT_SCALE_RUNS, "context-scale", "A", "F2");
		const e = arm(CONTEXT_SCALE_RUNS, "context-scale", "E", "F2");
		expect(a.runs).toBe(3);
		expect(e.runs).toBe(3);
		expect(a.totalElapsedMs).not.toBe(e.totalElapsedMs);
		expect(a.msPerAcceptedFixture).not.toBe(e.msPerAcceptedFixture);
	});

	it("the exact-head and pilot receipts aggregate deterministically", () => {
		const exact = arm(EXACT_HEAD_RUNS, "exact-head", "A", "F2");
		expect(exact.runs).toBe(1);
		expect(exact.accepted).toBe(1);

		const pilot = arm(PILOT_RUNS, "pilot", "A");
		expect(pilot.runs).toBe(2);
		expect(pilot.accepted).toBe(2);
	});

	it("the aggregation is deterministic: repeated evaluation is identical", () => {
		const first = JSON.stringify(
			["A", "B", "C", "D", "E"].map((armId) =>
				arm(PRIMARY_RUNS, "primary", armId),
			),
		);
		const second = JSON.stringify(
			["A", "B", "C", "D", "E"].map((armId) =>
				arm(PRIMARY_RUNS, "primary", armId),
			),
		);
		expect(first).toBe(second);
	});

	it("the published corrected comparison artifact agrees with the corrected aggregation", () => {
		const published = readJson<{
			primaryMatrix: Record<
				string,
				{
					totalElapsedMs: number;
					accepted: number;
					msPerAcceptedFixture: number;
				}
			>;
		}>(resolve(AMENDMENT_DIR, "corrected-comparison.json"));
		for (const armId of ["A", "B", "C", "D", "E"]) {
			const aggregate = arm(PRIMARY_RUNS, "primary", armId);
			expect(published.primaryMatrix[armId].totalElapsedMs, armId).toBe(
				aggregate.totalElapsedMs,
			);
			expect(published.primaryMatrix[armId].accepted, armId).toBe(
				aggregate.accepted,
			);
			expect(published.primaryMatrix[armId].msPerAcceptedFixture, armId).toBe(
				aggregate.msPerAcceptedFixture,
			);
		}
	});
});
