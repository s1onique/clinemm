/**
 * ACT-CLINEMM-PCK-CORRELATED-CACHE-REUSE-LATENCY-DISCRIMINATOR-01
 *
 * The STRUCTURAL qualification of the artifact loader.
 *
 * ## What this file proves
 *
 * It proves that the loader reads the PRODUCTION artifact shapes and
 * establishes the joins between them:
 *
 *   - the PCK prefix capture supplies the DECISION identity, the
 *     PHYSICAL attempt identity, the route and the attempt's own token
 *     accounting;
 *   - the usage-observability capture supplies the ordinary request's
 *     provider token accounting;
 *   - the Round C latency trace supplies the compaction EXECUTION span,
 *     the compaction DECISION point and the bridge from the LOGICAL
 *     model-request identity to the PREPARATION identity.
 *
 * Every fixture is SYNTHETIC. It proves the LOADER's behaviour and
 * establishes no fact about any live run.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadArtifacts } from "./artifact-loader";
import { correlate } from "./correlator";

let root: string;
let pckDir: string;
let usageDir: string;
let traceFile: string;

/**
 * Write a PCK capture line.
 */
function writePck(lines: readonly Record<string, unknown>[]): void {
	writeFileSync(
		join(pckDir, "pck-prefix-capture.jsonl"),
		`${lines.map((line) => JSON.stringify(line)).join("\n")}\n`,
		"utf8",
	);
}

beforeAll(() => {
	root = mkdtempSync(join(tmpdir(), "pck-correlator-loader-"));
	pckDir = join(root, "pck");
	usageDir = join(root, "usage");
	mkdirSync(pckDir, { recursive: true });
	mkdirSync(usageDir, { recursive: true });

	writePck([
		{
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
			resolvedInferencePolicyId: "qwen-fast",
			inputTokens: 100_000,
			cacheReadTokens: 96_000,
			durationMs: 1_200,
			physicalAttemptCount: 1,
			extractionOutcome: "accepted",
			gateAdmittedRecordCount: 3,
			projectedRecordCount: 3,
			committedRecordCount: 3,
		},
	]);

	writeFileSync(
		join(usageDir, "uo_prev.json"),
		`${JSON.stringify({
			schemaVersion: 1,
			observedAt: "2026-11-26T12:00:01.900Z",
			providerId: "openai-compatible",
			modelId: "m1",
			sessionId: "sess-1",
			modelRequestId: "model_request_prev",
			iteration: 3,
			clineUsage: { inputTokens: 100_000, cacheReadTokens: 90_000 },
			usageScope: "physical-attempt",
			observedAttemptCount: 1,
		})}\n`,
		"utf8",
	);

	traceFile = join(root, "roundc-latency-trace.json");
	writeFileSync(
		traceFile,
		`${JSON.stringify({
			schema: "cline.roundc-latency-trace.v1",
			sessionId: "sess-1",
			events: [
				{
					boundary: "provider_submitted",
					phase: "start",
					wallClockIso: "2026-11-26T12:00:01.000Z",
					metadata: {
						modelRequestId: "model_request_prev",
						preparationRequestId: "prep_prev",
					},
				},
				{
					boundary: "provider_submitted",
					phase: "end",
					wallClockIso: "2026-11-26T12:00:01.900Z",
					durationMs: 900,
					metadata: { modelRequestId: "model_request_prev" },
				},
				{
					boundary: "compaction_decision",
					phase: "start",
					wallClockIso: "2026-11-26T12:00:09.900Z",
					metadata: { decisionId: "sess-1#4#0", shouldCompact: true },
				},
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
		})}\n`,
		"utf8",
	);
});

afterAll(() => {
	rmSync(root, { recursive: true, force: true });
});

describe("PCK / cache-reuse / compaction-latency artifact loader (SYNTHETIC)", () => {
	it("reads the decision, the PCK attempt and the ordinary request", () => {
		const artifacts = loadArtifacts({
			pckCaptureDir: pckDir,
			usageObservabilityDir: usageDir,
			latencyTraceFile: traceFile,
		});
		expect(artifacts.unreadableFileCount).toBe(0);
		expect(artifacts.decisions).toHaveLength(1);
		expect(artifacts.decisions[0].decisionId).toBe("sess-1#4#0");
		expect(artifacts.decisions[0].preparationRequestId).toBe("req_parent");
		expect(artifacts.decisions[0].executionSpanMs).toBe(5_000);
		expect(artifacts.decisions[0].executionStartedAt).toBe(
			"2026-11-26T12:00:10.000Z",
		);
		expect(artifacts.decisions[0].executionStatus).toBe("observed");
		const pck = artifacts.requests.filter(
			(request) => request.purpose === "pck",
		);
		expect(pck).toHaveLength(1);
		expect(pck[0].physicalRequestId).toBe("gw_pck1");
		expect(pck[0].route).toBe("b_prime");
		expect(pck[0].cacheReadTokens).toBe(96_000);
	});

	it("never presents the CAPTURE instant as the attempt's dispatch instant", () => {
		const artifacts = loadArtifacts({
			pckCaptureDir: pckDir,
			usageObservabilityDir: usageDir,
			latencyTraceFile: traceFile,
		});
		const pck = artifacts.requests.find((request) => request.purpose === "pck");
		expect(pck?.capturedAt).toBe("2026-11-26T12:00:11.000Z");
		expect(pck?.startedAt).toBeUndefined();
	});

	it("bridges the ordinary request to its preparation through the latency trace", () => {
		const artifacts = loadArtifacts({
			pckCaptureDir: pckDir,
			usageObservabilityDir: usageDir,
			latencyTraceFile: traceFile,
		});
		const ordinary = artifacts.requests.filter(
			(request) => request.purpose === "ordinary",
		);
		expect(ordinary).toHaveLength(1);
		expect(ordinary[0].preparationRequestId).toBe("prep_prev");
		expect(ordinary[0].startedAt).toBe("2026-11-26T12:00:01.000Z");
		expect(ordinary[0].cacheReadTokens).toBe(90_000);
		// The provider completion duration is recovered from the
		// provider span's terminal event.
		expect(ordinary[0].durationMs).toBe(900);
		// The capture mints no physical attempt identity, so the
		// observation stays at its LOGICAL boundary.
		expect(ordinary[0].identityBoundary).toBe("logical-request");
		expect(ordinary[0].physicalRequestId).toBe("model_request_prev");
	});

	it("produces a correlated receipt from the production artifact shapes", () => {
		const artifacts = loadArtifacts({
			pckCaptureDir: pckDir,
			usageObservabilityDir: usageDir,
			latencyTraceFile: traceFile,
		});
		const receipt = correlate({
			decisions: artifacts.decisions,
			requests: artifacts.requests,
			evidenceKind: "SYNTHETIC",
		});
		const record = receipt.records[0];
		expect(record.pckExecutionStatus).toBe("observed");
		expect(record.selectedRoute).toBe("b_prime");
		expect(record.pckAttempts).toHaveLength(1);
		expect(record.pckAttempts[0].tokens.cacheReuseRatio).toBeCloseTo(0.96, 6);
		expect(record.precedingPhysicalRequest?.logicalRequestId).toBe(
			"model_request_prev",
		);
		expect(record.compactionExecutionSpanMs).toBe(5_000);
		// The attribution is never exclusive.
		expect(record.criticalPath.exclusive).toBe(false);
		// The cache donor is only INFERRED: no native engine evidence
		// establishes it.
		expect(record.cacheDonor.basis).toBe("inferred");
	});

	it("reports an UNREADABLE artifact instead of silently reporting nothing", () => {
		const artifacts = loadArtifacts({
			pckCaptureDir: join(root, "does-not-exist"),
			usageObservabilityDir: join(root, "also-missing"),
		});
		expect(artifacts.unreadableFileCount).toBe(2);
		expect(artifacts.unreadableReasons).toHaveLength(2);
		expect(artifacts.decisions).toHaveLength(0);
		expect(artifacts.absentCaptures).toContain("pckPrefixCapture");
		expect(artifacts.absentCaptures).toContain("usageObservability");
	});
});
