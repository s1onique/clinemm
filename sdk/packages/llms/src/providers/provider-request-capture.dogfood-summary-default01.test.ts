/**
 * ACT-CLINEMM-DOGFOOD-PROVIDER-REQUEST-CAPTURE-01 (DPRC-01) — the
 * SUMMARY-MODE capture witnesses at the REAL provider-request writer.
 *
 * EVIDENCE CLASSIFICATION: SYNTHETIC_REAL.
 *   These witnesses drive the REAL incumbent writer
 *   (`recordProviderRequestCapture`) with the REAL AG-04 provenance
 *   carrier. They are deterministic and non-paid: no network, no provider,
 *   no model.
 *
 * WHAT IS ESTABLISHED HERE
 * -------------------------
 *   D1 — the dogfood profile default actually REACHES the writer: the
 *        writer's own mode reader observes "summary", and a capture record
 *        is produced.
 *   D2 — the summary record carries the AG-04 instruction provenance and
 *        the incumbent request/attempt correlation.
 *   D3 — the summary record carries NO raw provider payload (the "full"
 *        mode's `payload` field is absent), so the default retains no
 *        prompt content.
 *   D4 — the provider payload is UNCHANGED by the capture.
 *   D5 — the explicit operator selection "full" REMAINS operator-controlled
 *        and is the ONLY way raw payloads are retained.
 *   D6 — the explicit operator selection "off" disables the capture.
 *   D7 — the retention bound (24h prune) remains effective.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	buildInstructionCompositionProvenance,
	type GatewayStreamRequest,
	INSTRUCTION_PROVENANCE_METADATA_KEY,
} from "@cline/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { recordProviderRequestCapture } from "./provider-request-capture";

/** The serialized body a provider would receive. */
const WIRE_BODY = JSON.stringify({
	messages: [{ role: "user", content: "go" }],
});

/**
 * A gateway request carrying the composition provenance in the EXISTING
 * transport metadata bag — the channel the runtime uses.
 */
function makeGatewayRequest(
	provenance?: unknown,
	correlation?: Record<string, unknown>,
): GatewayStreamRequest {
	return {
		providerId: "test-provider",
		modelId: "test-model",
		messages: [],
		...(correlation ? { metadata: correlation } : {}),
		...(provenance === undefined
			? {}
			: {
					metadata: {
						...(correlation ?? {}),
						[INSTRUCTION_PROVENANCE_METADATA_KEY]: provenance,
					},
				}),
	};
}

/** The capture records written to `dir`, in file order. */
function readCaptureRecords(dir: string): Array<Record<string, unknown>> {
	return readdirSync(dir)
		.filter((file) => file.endsWith(".provider-request.json"))
		.sort()
		.map(
			(file) =>
				JSON.parse(readFileSync(join(dir, file), "utf8")) as Record<
					string,
					unknown
				>,
		);
}

/** The provenance block of a capture record. */
function provenanceOf(
	record: Record<string, unknown>,
): Record<string, unknown> {
	return (record.instructionProvenance ?? {}) as Record<string, unknown>;
}


describe("DPRC-01: the dogfood SUMMARY default reaches the real provider-request writer", () => {
	const savedMode = process.env.CLINE_CAPTURE_PROVIDER_REQUEST;
	const savedDir = process.env.CLINE_CAPTURE_DIR;
	const savedCleanup = process.env.CLINE_CAPTURE_CLEANUP;
	let captureDirs: string[] = [];

	beforeEach(() => {
		delete process.env.CLINE_CAPTURE_PROVIDER_REQUEST;
		delete process.env.CLINE_CAPTURE_DIR;
		delete process.env.CLINE_CAPTURE_CLEANUP;
		captureDirs = [];
	});

	afterEach(() => {
		if (savedMode === undefined) {
			delete process.env.CLINE_CAPTURE_PROVIDER_REQUEST;
		} else {
			process.env.CLINE_CAPTURE_PROVIDER_REQUEST = savedMode;
		}
		if (savedDir === undefined) {
			delete process.env.CLINE_CAPTURE_DIR;
		} else {
			process.env.CLINE_CAPTURE_DIR = savedDir;
		}
		if (savedCleanup === undefined) {
			delete process.env.CLINE_CAPTURE_CLEANUP;
		} else {
			process.env.CLINE_CAPTURE_CLEANUP = savedCleanup;
		}
		for (const dir of captureDirs) {
			rmSync(dir, { recursive: true, force: true });
		}
		captureDirs = [];
	});

	it("D1+D2+D3+D4: the summary default produces a real capture record with AG-04 provenance, no raw payload, and an unchanged provider payload", () => {
		const dir = mkdtempSync(join(tmpdir(), "dprc01-summary-"));
		captureDirs.push(dir);
		// The RESOLVED dogfood default that the activation seam publishes.
		// The writer reads this from its own environment, so this is the
		// REAL production mode reader observing the REAL resolved value.
		process.env.CLINE_CAPTURE_PROVIDER_REQUEST = "summary";
		process.env.CLINE_CAPTURE_DIR = dir;

		const payload = { body: WIRE_BODY };
		const before = JSON.stringify(payload);
		const provenance = buildInstructionCompositionProvenance([
			{
				sourceId: "AGENTS.md",
				scope: "workspace",
				contentSha256: "9".repeat(64),
				name: "Workspace AGENTS.md",
			},
		]);

		recordProviderRequestCapture({
			stage: "ai_sdk_prompt",
			request: makeGatewayRequest(provenance, {
				sessionId: "session-1",
				taskId: "task-1",
				runId: "run-1",
			}),
			payload,
		});

		// D1: a REAL capture record was produced.
		const records = readCaptureRecords(dir);
		expect(records).toHaveLength(1);
		const record = records[0] ?? {};
		expect(record.mode).toBe("summary");
		expect(record.captureStage).toBe("ai_sdk_prompt");

		// D2: the AG-04 instruction provenance is present and correct.
		const observed = provenanceOf(record);
		expect(observed.availability).toBe("complete");
		expect(observed.compositionSha256).toBe(provenance.compositionSha256);
		expect(observed.observationStage).toBe("ai_sdk_prompt");
		expect(observed.documents).toHaveLength(1);
		// The incumbent request/attempt correlation survives.
		const correlation = (record.correlation ?? {}) as Record<string, unknown>;
		expect(correlation.sessionId).toBe("session-1");
		expect(correlation.taskId).toBe("task-1");
		expect(correlation.runId).toBe("run-1");
		expect(record.attempt).toBe(1);

		// D3: the summary record carries NO raw provider payload. The
		// "full" mode's `payload` field is absent, so the default retains
		// no prompt content.
		expect(record.payload).toBeUndefined();
		// The summary block IS present (byte count, token estimate, digest).
		expect(record.summary).toBeDefined();

		// D4: the provider payload is UNCHANGED.
		expect(JSON.stringify(payload)).toBe(before);
	});


	it("D5: the explicit operator selection \"full\" remains operator-controlled and IS the only way a raw payload is retained", () => {
		const dir = mkdtempSync(join(tmpdir(), "dprc01-full-"));
		captureDirs.push(dir);
		process.env.CLINE_CAPTURE_PROVIDER_REQUEST = "full";
		process.env.CLINE_CAPTURE_DIR = dir;

		recordProviderRequestCapture({
			stage: "ai_sdk_prompt",
			request: makeGatewayRequest(undefined, { captureId: "cap-full" }),
			payload: { body: WIRE_BODY },
		});

		const records = readCaptureRecords(dir);
		expect(records).toHaveLength(1);
		expect(records[0]?.mode).toBe("full");
		// ONLY "full" retains the raw payload.
		expect(records[0]?.payload).toBeDefined();
	});

	it("D6: the explicit operator selection \"off\" disables the capture entirely", () => {
		const dir = mkdtempSync(join(tmpdir(), "dprc01-off-"));
		captureDirs.push(dir);
		process.env.CLINE_CAPTURE_PROVIDER_REQUEST = "off";
		process.env.CLINE_CAPTURE_DIR = dir;

		recordProviderRequestCapture({
			stage: "ai_sdk_prompt",
			request: makeGatewayRequest(undefined, { captureId: "cap-off" }),
			payload: { body: WIRE_BODY },
		});

		expect(
			readdirSync(dir).filter((file) => file.endsWith(".provider-request.json")),
		).toHaveLength(0);
	});

	it("D7: the retention bound (24h prune) remains effective for summary captures", () => {
		const dir = mkdtempSync(join(tmpdir(), "dprc01-retention-"));
		captureDirs.push(dir);
		process.env.CLINE_CAPTURE_PROVIDER_REQUEST = "summary";
		process.env.CLINE_CAPTURE_DIR = dir;

		// Seed a capture file that is ALREADY beyond the 24h retention TTL.
		// The incumbent cleanup pass runs ONCE per directory per process,
		// so the stale file must exist BEFORE the first write into this
		// directory — otherwise the pass has already been spent on it.
		const staleName = "cap_stale.ai_sdk_prompt.1.provider-request.json";
		const stalePath = join(dir, staleName);
		writeFileSync(stalePath, JSON.stringify({ mode: "summary" }), "utf8");
		const staleTime = (Date.now() - 25 * 60 * 60 * 1000) / 1000;
		utimesSync(stalePath, staleTime, staleTime);
		expect(statSync(stalePath).mtimeMs).toBeLessThan(Date.now() - 24 * 60 * 60 * 1000);

		// The first capture into this directory triggers the cleanup pass,
		// which prunes the aged capture.
		recordProviderRequestCapture({
			stage: "ai_sdk_prompt",
			request: makeGatewayRequest(undefined, { captureId: "cap-fresh" }),
			payload: { body: WIRE_BODY },
		});

		const remaining = readdirSync(dir).filter((file) =>
			file.endsWith(".provider-request.json"),
		);
		// The aged capture is pruned; the fresh one survives.
		expect(remaining).toHaveLength(1);
		expect(remaining).not.toContain(staleName);
		expect(statSync(stalePath, { throwIfNoEntry: false })).toBeUndefined();
	});

	it("the capture writer NEVER touches a file that is not a capture record", () => {
		const dir = mkdtempSync(join(tmpdir(), "dprc01-root-"));
		captureDirs.push(dir);
		process.env.CLINE_CAPTURE_PROVIDER_REQUEST = "summary";
		process.env.CLINE_CAPTURE_DIR = dir;

		// A stray file that is NOT a capture record is never touched.
		const foreign = join(dir, "not-a-capture.txt");
		writeFileSync(foreign, "keep me", "utf8");

		recordProviderRequestCapture({
			stage: "ai_sdk_prompt",
			request: makeGatewayRequest(undefined, { captureId: "cap-root" }),
			payload: { body: WIRE_BODY },
		});

		expect(readdirSync(dir)).toContain("not-a-capture.txt");
	});
});
