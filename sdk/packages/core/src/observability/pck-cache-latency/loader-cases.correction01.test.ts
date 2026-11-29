/**
 * ACT-CLINEMM-PCK-CORRELATED-CACHE-REUSE-LATENCY-DISCRIMINATOR-01
 * (CORRECTION-01)
 *
 * The LOADER-LEVEL qualification cases: A0, the LEGACY route and the B'
 * route.
 *
 * Every fixture is SYNTHETIC and exercises the ACTUAL loader and
 * correlator seams, never an already-normalized synthetic decision.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { loadArtifacts } from "./artifact-loader";
import { correlate } from "./correlator";

const roots: string[] = [];

afterEach(() => {
	for (const root of roots.splice(0)) {
		rmSync(root, { recursive: true, force: true });
	}
});

/**
 * Create a bundle directory with a PCK capture, a usage capture and a
 * latency trace.
 */
function bundle(options: {
	readonly pckLines?: readonly Record<string, unknown>[];
	readonly usage?: readonly Record<string, unknown>[];
	readonly events?: readonly Record<string, unknown>[];
}): {
	readonly pckCaptureDir: string;
	readonly usageObservabilityDir: string;
	readonly latencyTraceFile: string;
} {
	const root = mkdtempSync(join(tmpdir(), "pck-loader-cases-"));
	roots.push(root);
	const pckCaptureDir = join(root, "pck");
	const usageObservabilityDir = join(root, "usage");
	mkdirSync(pckCaptureDir, { recursive: true });
	mkdirSync(usageObservabilityDir, { recursive: true });
	if (options.pckLines !== undefined) {
		writeFileSync(
			join(pckCaptureDir, "pck-prefix-capture.jsonl"),
			`${options.pckLines.map((line) => JSON.stringify(line)).join("\n")}\n`,
			"utf8",
		);
	}
	for (const [index, observation] of (options.usage ?? []).entries()) {
		writeFileSync(
			join(usageObservabilityDir, `uo_${index}.json`),
			`${JSON.stringify(observation)}\n`,
			"utf8",
		);
	}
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
 * The PCK capture line of one attempt.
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

describe("loader-level cases (SYNTHETIC)", () => {
	it("A0: a decision with NO PCK attempt observation stays a decision", () => {
		const paths = bundle({
			pckLines: [
				{
					runCohortId: "cohort-abc",
					capturedAt: "2026-11-26T12:00:11.000Z",
					sessionId: "sess-1",
					decisionId: "sess-1#4#0",
					preparationRequestId: "req_parent",
				},
			],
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
		expect(artifacts.decisions).toHaveLength(1);
		expect(artifacts.decisions[0].executionStatus).toBe("observed");
		const receipt = correlate({
			decisions: artifacts.decisions,
			requests: artifacts.requests,
			evidenceKind: "SYNTHETIC",
		});
		const record = receipt.records[0];
		expect(record.pckExecutionStatus).toBe("unavailable");
		expect(record.pckAttempts).toHaveLength(0);
		// The absence is classified, not turned into a non-execution
		// claim.
		const missing = record.missingObservations.find(
			(item) => item.observation === "PCK auxiliary request",
		);
		expect(missing?.reason).toContain("not evidence");
	});

	it("LEGACY: the loader reads the legacy route the attempt actually took", () => {
		const paths = bundle({ pckLines: [pckLine({ route: "legacy" })] });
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
		expect(receipt.records[0].selectedRoute).toBe("legacy");
		expect(receipt.records[0].pckExecutionStatus).toBe("observed");
	});

	it("B': the loader reads the prefix-preserving route the attempt actually took", () => {
		const paths = bundle({ pckLines: [pckLine({ route: "b_prime" })] });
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
		expect(receipt.records[0].selectedRoute).toBe("b_prime");
		expect(receipt.records[0].pckExecutionStatus).toBe("observed");
	});
});
