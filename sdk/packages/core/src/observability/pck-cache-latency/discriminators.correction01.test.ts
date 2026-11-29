/**
 * ACT-CLINEMM-PCK-CORRELATED-CACHE-REUSE-LATENCY-DISCRIMINATOR-01
 * (CORRECTION-01)
 *
 * The REPRODUCED DEFECTS, exercised through the corrected actual
 * seams.
 *
 * Each case names the defect the reviewer reproduced against the
 * unchanged entry implementation and asserts the CORRECTED behaviour
 * through the artifact loader or the correlator — never through an
 * already-normalized shortcut.
 *
 * Every fixture is SYNTHETIC.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadArtifacts } from "./artifact-loader";
import { correlate } from "./correlator";
import type {
	CompactionDecisionObservation,
	PhysicalRequestObservation,
} from "./types";

const roots: string[] = [];

afterEach(() => {
	for (const root of roots.splice(0)) {
		rmSync(root, { recursive: true, force: true });
	}
});

/**
 * Create a bundle directory.
 */
function bundle(options: {
	readonly pckLines?: readonly Record<string, unknown>[];
	readonly events?: readonly Record<string, unknown>[];
}): {
	readonly pckCaptureDir: string;
	readonly usageObservabilityDir: string;
	readonly latencyTraceFile: string;
} {
	const root = mkdtempSync(join(tmpdir(), "pck-discriminators-"));
	roots.push(root);
	const pckCaptureDir = join(root, "pck");
	const usageObservabilityDir = join(root, "usage");
	mkdirSync(pckCaptureDir, { recursive: true });
	mkdirSync(usageObservabilityDir, { recursive: true });
	writeFileSync(
		join(pckCaptureDir, "pck-prefix-capture.jsonl"),
		options.pckLines === undefined
			? ""
			: `${options.pckLines.map((line) => JSON.stringify(line)).join("\n")}\n`,
		"utf8",
	);
	const latencyTraceFile = join(root, "roundc-latency-trace.json");
	writeFileSync(
		latencyTraceFile,
		`${JSON.stringify({
			schema: "cline.roundc-latency-trace.v1",
			sessionId: "sess-1",
			events: options.events ?? [],
		})}\n`,
		"utf8",
	);
	return { pckCaptureDir, usageObservabilityDir, latencyTraceFile };
}

/**
 * One PCK capture line.
 */
function pckLine(
	overrides: Record<string, unknown> = {},
): Record<string, unknown> {
	return {
		runCohortId: "cohort-abc",
		capturedAt: "2026-11-26T12:00:11.000Z",
		sessionId: "sess-1",
		decisionId: "sess-1#4#0",
		preparationRequestId: "req_parent",
		pckLogicalRequestId: "sess-1#4#0#b_prime",
		pckPhysicalAttemptId: "gw_pck1",
		route: "b_prime",
		providerId: "openai-compatible",
		modelId: "m1",
		inputTokens: 100_000,
		cacheReadTokens: 96_000,
		durationMs: 1_200,
		physicalAttemptCount: 1,
		...overrides,
	};
}

describe("the reproduced defects (SYNTHETIC)", () => {
	it("D2: a compaction span with an EMPTY PCK capture is still a decision", () => {
		const paths = bundle({
			pckLines: [],
			events: [
				{
					boundary: "compaction",
					phase: "start",
					wallClockIso: "2026-11-26T12:00:10.000Z",
					metadata: { decisionId: "sess-1#4#0" },
				},
				{
					boundary: "compaction",
					phase: "end",
					wallClockIso: "2026-11-26T12:00:15.000Z",
					durationMs: 5_000,
					metadata: { decisionId: "sess-1#4#0" },
				},
			],
		});
		const artifacts = loadArtifacts({
			pckCaptureDir: paths.pckCaptureDir,
			usageObservabilityDir: paths.usageObservabilityDir,
			latencyTraceFile: paths.latencyTraceFile,
		});
		const receipt = correlate({
			decisions: artifacts.decisions,
			requests: artifacts.requests,
			evidenceKind: "SYNTHETIC",
		});
		expect(receipt.decisionCount).toBe(1);
		expect(receipt.records[0].decisionId).toBe("sess-1#4#0");
		expect(receipt.records[0].compactionExecutionStatus).toBe("observed");
		expect(receipt.records[0].compactionExecutionSpanMs).toBe(5_000);
		expect(receipt.records[0].pckExecutionStatus).toBe("unavailable");
	});

	it("D3: an interval overlap is an intersection, never an exclusive claim", () => {
		const decision: CompactionDecisionObservation = {
			decisionId: "decision-overlap",
			sessionId: "sess-1",
			runCohortId: "cohort-abc",
			executionStartedAt: "1970-01-01T00:00:00.000Z",
			executionSpanMs: 5_000,
			executionStatus: "observed",
		};
		const attempt: PhysicalRequestObservation = {
			physicalRequestId: "phys-overlap",
			identityBoundary: "transport-attempt",
			decisionId: "decision-overlap",
			sessionId: "sess-1",
			runCohortId: "cohort-abc",
			startedAt: "1970-01-01T00:00:04.000Z",
			durationMs: 4_000,
			purpose: "pck",
			route: "b_prime",
		};
		const receipt = correlate({
			decisions: [decision],
			requests: [attempt],
			evidenceKind: "SYNTHETIC",
		});
		const criticalPath = receipt.records[0].criticalPath;
		// The compaction interval is [0, 5000) and the attempt's is
		// [4000, 8000): the intersection is 1 000 ms, NOT the attempt's
		// whole 4 000 ms.
		expect(criticalPath.intervalOverlapMs).toBe(1_000);
		expect(criticalPath.exclusive).toBe(false);
		expect(
			(criticalPath as { exclusiveCriticalPathMs?: number })
				.exclusiveCriticalPathMs,
		).toBeUndefined();
	});

	it("D4: two attempts with one decision identity but different scopes are not merged", () => {
		const decision: CompactionDecisionObservation = {
			decisionId: "decision-scoped",
			sessionId: "sess-1",
			runCohortId: "cohort-abc",
			executionStatus: "observed",
		};
		const inScope: PhysicalRequestObservation = {
			physicalRequestId: "phys-in-scope",
			identityBoundary: "transport-attempt",
			decisionId: "decision-scoped",
			sessionId: "sess-1",
			runCohortId: "cohort-abc",
			durationMs: 100,
			purpose: "pck",
			route: "b_prime",
		};
		const outOfScope: PhysicalRequestObservation = {
			physicalRequestId: "phys-out-of-scope",
			identityBoundary: "transport-attempt",
			decisionId: "decision-scoped",
			sessionId: "sess-other",
			runCohortId: "cohort-other",
			durationMs: 200,
			purpose: "pck",
			route: "b_prime",
		};
		const receipt = correlate({
			decisions: [decision],
			requests: [inScope, outOfScope],
			evidenceKind: "SYNTHETIC",
		});
		const record = receipt.records[0];
		expect(record.pckAttempts).toHaveLength(1);
		expect(record.pckAttempts[0].physicalRequestId).toBe("phys-in-scope");
		expect(
			record.missingObservations.some((missing) =>
				missing.observation.includes("phys-out-of-scope"),
			),
		).toBe(true);
	});

	it("D5a: a missing cache measurement leaves the uncached input UNAVAILABLE", () => {
		const paths = bundle({
			pckLines: [pckLine({ inputTokens: 100, cacheReadTokens: undefined })],
		});
		const artifacts = loadArtifacts({
			pckCaptureDir: paths.pckCaptureDir,
			usageObservabilityDir: paths.usageObservabilityDir,
			latencyTraceFile: paths.latencyTraceFile,
		});
		const receipt = correlate({
			decisions: artifacts.decisions,
			requests: artifacts.requests,
			evidenceKind: "SYNTHETIC",
		});
		const tokens = receipt.records[0].pckAttempts[0].tokens;
		expect(tokens.totalInputTokens).toBe(100);
		expect(tokens.uncachedInputTokens).toBeUndefined();
		expect(tokens.cacheReuseRatio).toBeUndefined();
	});

	it("D5b: a NEGATIVE cache measurement never yields a reuse ratio", () => {
		const paths = bundle({
			pckLines: [pckLine({ inputTokens: 100, cacheReadTokens: -1 })],
		});
		const artifacts = loadArtifacts({
			pckCaptureDir: paths.pckCaptureDir,
			usageObservabilityDir: paths.usageObservabilityDir,
			latencyTraceFile: paths.latencyTraceFile,
		});
		const receipt = correlate({
			decisions: artifacts.decisions,
			requests: artifacts.requests,
			evidenceKind: "SYNTHETIC",
		});
		const tokens = receipt.records[0].pckAttempts[0].tokens;
		expect(tokens.cacheReuseRatio).toBeUndefined();
		expect(tokens.cacheReadTokens).toBeUndefined();
		expect(tokens.invalidMeasurements?.[0].field).toBe("cacheReadTokens");
		expect(tokens.invalidMeasurements?.[0].value).toBe(-1);
	});

	it("D6: duplicate identical observations of one attempt collapse into one attempt", () => {
		const line = pckLine();
		const paths = bundle({ pckLines: [line, { ...line }] });
		const artifacts = loadArtifacts({
			pckCaptureDir: paths.pckCaptureDir,
			usageObservabilityDir: paths.usageObservabilityDir,
			latencyTraceFile: paths.latencyTraceFile,
		});
		expect(artifacts.collapsedDuplicateCount).toBe(1);
		const receipt = correlate({
			decisions: artifacts.decisions,
			requests: artifacts.requests,
			evidenceKind: "SYNTHETIC",
		});
		expect(receipt.records[0].pckAttempts).toHaveLength(1);
		expect(
			receipt.records[0].attemptPopulation.observedUniqueAttemptCount,
		).toBe(1);
	});

	it("D7: a declared cardinality the artifacts do not cover is reported as missing coverage", () => {
		const paths = bundle({
			pckLines: [pckLine({ physicalAttemptCount: 3 })],
		});
		const artifacts = loadArtifacts({
			pckCaptureDir: paths.pckCaptureDir,
			usageObservabilityDir: paths.usageObservabilityDir,
			latencyTraceFile: paths.latencyTraceFile,
		});
		const receipt = correlate({
			decisions: artifacts.decisions,
			requests: artifacts.requests,
			evidenceKind: "SYNTHETIC",
		});
		const population = receipt.records[0].attemptPopulation;
		expect(population.declaredAttemptCount).toBe(3);
		expect(population.observedUniqueAttemptCount).toBe(1);
		expect(population.missingAttemptCount).toBe(2);
		expect(population.coverageComplete).toBe(false);
		const warning = receipt.records[0].missingObservations.find(
			(missing) => missing.observation === "PCK physical attempt coverage",
		);
		expect(warning).toBeDefined();
		expect(warning?.classification).toBe("CAPTURE_INSUFFICIENT");
	});
});
