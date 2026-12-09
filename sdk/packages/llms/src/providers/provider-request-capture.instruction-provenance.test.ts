/**
 * ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04 (AG-04) — the instruction-provenance
 * witnesses at the provider-request observation boundary.
 *
 * These witnesses exercise the REAL incumbent capture seam
 * (`recordProviderRequestCapture`) with the REAL carrier
 * (`buildInstructionCompositionProvenance`), and they are deterministic and
 * non-paid: no network, no provider, no model.
 *
 * WHAT IS ESTABLISHED HERE
 * -------------------------
 *   W5 — an instruction revision changing between two requests is associated
 *        with the CORRECT request identity, and no stale metadata is
 *        reported.
 *   W6 — capture disabled produces no capture records at all.
 *   W7 — the recorded composition metadata is bound to the actual request
 *        OBSERVATION STAGE, and the incumbent attempt-ordinal (retry/attempt)
 *        contract is preserved.
 *   W8 — unavailable or incomplete provenance is EXPLICITLY represented and is
 *        never fabricated from the latest filesystem state.
 *
 * The composition identity mechanics (W1–W4) are witnessed in the core
 * package against the real composition seam; this suite covers the capture
 * boundary where the provenance becomes OBSERVABLE.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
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

describe("AG-04 instruction provenance at the provider-request boundary", () => {
	const savedMode = process.env.CLINE_CAPTURE_PROVIDER_REQUEST;
	const savedDir = process.env.CLINE_CAPTURE_DIR;
	let captureDirs: string[] = [];

	beforeEach(() => {
		delete process.env.CLINE_CAPTURE_PROVIDER_REQUEST;
		delete process.env.CLINE_CAPTURE_DIR;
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
		for (const dir of captureDirs) {
			rmSync(dir, { recursive: true, force: true });
		}
		captureDirs = [];
	});

	it("W5: a revision change between two requests is bound to the CORRECT request identity, with no stale metadata", () => {
		const dir = mkdtempSync(join(tmpdir(), "ag04-provenance-"));
		captureDirs.push(dir);
		process.env.CLINE_CAPTURE_PROVIDER_REQUEST = "summary";
		process.env.CLINE_CAPTURE_DIR = dir;

		// Request A: instruction revision A.
		const revisionA = buildInstructionCompositionProvenance([
			{
				sourceId: "AGENTS.md",
				scope: "workspace",
				contentSha256: "a".repeat(64),
				name: "Workspace AGENTS.md",
			},
		]);
		// Request B: the SAME document, a DIFFERENT content revision.
		const revisionB = buildInstructionCompositionProvenance([
			{
				sourceId: "AGENTS.md",
				scope: "workspace",
				contentSha256: "b".repeat(64),
				name: "Workspace AGENTS.md",
			},
		]);
		expect(revisionA.compositionSha256).not.toBe(revisionB.compositionSha256);

		recordProviderRequestCapture({
			stage: "ai_sdk_prompt",
			request: makeGatewayRequest(revisionA, {
				sessionId: "session-1",
				taskId: "task-1",
				runId: "run-1",
			}),
			payload: { body: WIRE_BODY },
		});
		recordProviderRequestCapture({
			stage: "ai_sdk_prompt",
			request: makeGatewayRequest(revisionB, {
				sessionId: "session-1",
				taskId: "task-1",
				runId: "run-2",
			}),
			payload: { body: WIRE_BODY },
		});

		const records = readCaptureRecords(dir);
		expect(records).toHaveLength(2);

		const first = provenanceOf(records[0] ?? {});
		const second = provenanceOf(records[1] ?? {});

		// Each record carries ITS OWN revision — no stale metadata.
		expect(first.compositionSha256).toBe(revisionA.compositionSha256);
		expect(second.compositionSha256).toBe(revisionB.compositionSha256);
		expect(first.compositionSha256).not.toBe(second.compositionSha256);

		// The existing correlation survives untouched.
		expect(
			((records[0]?.correlation ?? {}) as Record<string, unknown>).runId,
		).toBe("run-1");
		expect(
			((records[1]?.correlation ?? {}) as Record<string, unknown>).runId,
		).toBe("run-2");
	});

	it("W6: capture disabled produces NO capture record and no new payload content", () => {
		const dir = mkdtempSync(join(tmpdir(), "ag04-provenance-off-"));
		captureDirs.push(dir);
		// Capture mode is OFF (the incumbent default): nothing is written.
		process.env.CLINE_CAPTURE_DIR = dir;

		const payload = { body: WIRE_BODY };
		const before = JSON.stringify(payload);
		recordProviderRequestCapture({
			stage: "ai_sdk_prompt",
			request: makeGatewayRequest(
				buildInstructionCompositionProvenance([
					{
						sourceId: "AGENTS.md",
						scope: "workspace",
						contentSha256: "c".repeat(64),
					},
				]),
				{ sessionId: "session-1" },
			),
			payload,
		});

		// No record at all.
		expect(
			readdirSync(dir).filter((file) =>
				file.endsWith(".provider-request.json"),
			),
		).toHaveLength(0);
		// And the payload is NOT modified by the capture attempt.
		expect(JSON.stringify(payload)).toBe(before);
	});

	it("W7: the composition metadata is bound to the OBSERVATION STAGE and preserves the attempt ordinal", () => {
		const dir = mkdtempSync(join(tmpdir(), "ag04-provenance-stage-"));
		captureDirs.push(dir);
		process.env.CLINE_CAPTURE_PROVIDER_REQUEST = "summary";
		process.env.CLINE_CAPTURE_DIR = dir;

		const provenance = buildInstructionCompositionProvenance([
			{
				sourceId: "AGENTS.md",
				scope: "workspace",
				contentSha256: "d".repeat(64),
			},
		]);

		// The SAME logical request, observed at the SDK stage and at the wire
		// stage. The incumbent attempt ordinal is per (captureId, stage), so
		// each stage gets its own first attempt.
		recordProviderRequestCapture({
			stage: "ai_sdk_prompt",
			request: makeGatewayRequest(provenance, { captureId: "cap-1" }),
			payload: { body: WIRE_BODY },
		});
		recordProviderRequestCapture({
			stage: "wire_request",
			request: makeGatewayRequest(provenance, { captureId: "cap-1" }),
			payload: { body: WIRE_BODY },
		});
		// A second attempt of the SAME stage — the incumbent retry contract.
		recordProviderRequestCapture({
			stage: "ai_sdk_prompt",
			request: makeGatewayRequest(provenance, { captureId: "cap-1" }),
			payload: { body: WIRE_BODY },
		});

		const records = readCaptureRecords(dir);
		expect(records).toHaveLength(3);

		const byStage = new Map(
			records.map((record) => [String(record.captureStage), record]),
		);

		// Each stage reports ITSELF as the observation stage — the SDK-level
		// composition observation is never promoted to a wire-level claim.
		expect(
			provenanceOf(byStage.get("ai_sdk_prompt") ?? {}).observationStage,
		).toBe("ai_sdk_prompt");
		expect(
			provenanceOf(byStage.get("wire_request") ?? {}).observationStage,
		).toBe("wire_request");

		// The attempt ordinal of the incumbent contract is preserved: the
		// second ai_sdk_prompt observation is attempt 2, the wire one attempt 1.
		const aiStageAttempts = records
			.filter((record) => record.captureStage === "ai_sdk_prompt")
			.map((record) => record.attempt)
			.sort();
		expect(aiStageAttempts).toEqual([1, 2]);
		const wireStageAttempt = records.find(
			(record) => record.captureStage === "wire_request",
		)?.attempt;
		expect(wireStageAttempt).toBe(1);
	});

	it("AG-04-C1 W9: a PARTIAL observation cannot masquerade as complete and carries NO identity", () => {
		const dir = mkdtempSync(join(tmpdir(), "ag04c1-partial-"));
		captureDirs.push(dir);
		process.env.CLINE_CAPTURE_PROVIDER_REQUEST = "summary";
		process.env.CLINE_CAPTURE_DIR = dir;

		// One observed document and ONE UNOBSERVABLE contributing document: the
		// observation is partial, so no identity may be minted over the
		// incomplete inventory.
		const partial = buildInstructionCompositionProvenance(
			[
				{
					sourceId: "AGENTS.md",
					scope: "workspace",
					contentSha256: "e".repeat(64),
					name: "Workspace AGENTS.md",
				},
			],
			{ complete: false },
		);
		expect(partial.availability).toBe("partial");
		expect(partial.compositionSha256).toBeUndefined();

		recordProviderRequestCapture({
			stage: "ai_sdk_prompt",
			request: makeGatewayRequest(partial, { captureId: "cap-partial" }),
			payload: { body: WIRE_BODY },
		});

		const records = readCaptureRecords(dir);
		expect(records).toHaveLength(1);
		const provenance = provenanceOf(records[0] ?? {});
		expect(provenance.availability).toBe("partial");
		// A partial observation never carries a composition identity.
		expect(provenance.compositionSha256).toBeUndefined();
		// Only the OBSERVED document is reported; the unobservable one is not
		// fabricated.
		expect(provenance.documents).toHaveLength(1);
	});

	it("AG-04-C1 W10: a malformed or inconsistent record is REJECTED, not downgraded to complete", () => {
		const dir = mkdtempSync(join(tmpdir(), "ag04c1-malformed-"));
		captureDirs.push(dir);
		process.env.CLINE_CAPTURE_PROVIDER_REQUEST = "summary";
		process.env.CLINE_CAPTURE_DIR = dir;

		const document = {
			sourceId: "AGENTS.md",
			scope: "workspace",
			contentSha256: "f".repeat(64),
			name: "Workspace AGENTS.md",
		};
		const validIdentity = buildInstructionCompositionProvenance([
			document,
		]).compositionSha256;

		// (a) A composed record with an INVALID digest.
		recordProviderRequestCapture({
			stage: "ai_sdk_prompt",
			request: makeGatewayRequest(
				{
					availability: "complete",
					compositionSha256: "not-a-digest",
					documents: [document],
				},
				{ captureId: "cap-bad-digest" },
			),
			payload: { body: WIRE_BODY },
		});
		// (b) An UNAVAILABLE record that nevertheless carries an identity.
		recordProviderRequestCapture({
			stage: "ai_sdk_prompt",
			request: makeGatewayRequest(
				{
					availability: "unavailable",
					compositionSha256: validIdentity,
					documents: [],
				},
				{ captureId: "cap-unavailable-with-identity" },
			),
			payload: { body: WIRE_BODY },
		});
		// (c) A composition digest INCONSISTENT with its document inventory.
		recordProviderRequestCapture({
			stage: "ai_sdk_prompt",
			request: makeGatewayRequest(
				{
					availability: "complete",
					compositionSha256: "0".repeat(64),
					documents: [document],
				},
				{ captureId: "cap-inconsistent" },
			),
			payload: { body: WIRE_BODY },
		});
		// (d) A document carrying an invalid content digest.
		recordProviderRequestCapture({
			stage: "ai_sdk_prompt",
			request: makeGatewayRequest(
				{
					availability: "complete",
					compositionSha256: validIdentity,
					documents: [{ ...document, contentSha256: "short" }],
				},
				{ captureId: "cap-bad-document" },
			),
			payload: { body: WIRE_BODY },
		});
		// (e) An unknown availability value.
		recordProviderRequestCapture({
			stage: "ai_sdk_prompt",
			request: makeGatewayRequest(
				{
					availability: "composed",
					compositionSha256: validIdentity,
					documents: [document],
				},
				{ captureId: "cap-unknown-availability" },
			),
			payload: { body: WIRE_BODY },
		});

		const records = readCaptureRecords(dir);
		expect(records).toHaveLength(5);
		for (const record of records) {
			const provenance = provenanceOf(record);
			// Every malformed record degrades to UNAVAILABLE with no identity.
			expect(provenance.availability).toBe("unavailable");
			expect(provenance.compositionSha256).toBeUndefined();
			expect(provenance.documents).toEqual([]);
		}
	});

	it("AG-04-C1 W11: unexpected document metadata fields are NOT exported", () => {
		const dir = mkdtempSync(join(tmpdir(), "ag04c1-allowlist-"));
		captureDirs.push(dir);
		process.env.CLINE_CAPTURE_PROVIDER_REQUEST = "summary";
		process.env.CLINE_CAPTURE_DIR = dir;

		const document = {
			sourceId: "AGENTS.md",
			scope: "workspace",
			contentSha256: "1".repeat(64),
			name: "Workspace AGENTS.md",
			// Unexpected fields that must never reach the exported record.
			absolutePath: "/Users/operator/secret/AGENTS.md",
			operatorNote: "internal",
			extra: { nested: true },
		};
		const identity = buildInstructionCompositionProvenance([
			{
				sourceId: document.sourceId,
				scope: document.scope,
				contentSha256: document.contentSha256,
				name: document.name,
			},
		]).compositionSha256;

		recordProviderRequestCapture({
			stage: "ai_sdk_prompt",
			request: makeGatewayRequest(
				{
					availability: "complete",
					compositionSha256: identity,
					documents: [document],
				},
				{ captureId: "cap-allowlist" },
			),
			payload: { body: WIRE_BODY },
		});

		const records = readCaptureRecords(dir);
		expect(records).toHaveLength(1);
		const provenance = provenanceOf(records[0] ?? {});
		expect(provenance.availability).toBe("complete");
		const documents = provenance.documents as Array<Record<string, unknown>>;
		expect(documents).toHaveLength(1);
		const exported = documents[0] ?? {};
		expect(Object.keys(exported).sort()).toEqual([
			"contentSha256",
			"name",
			"scope",
			"sourceId",
		]);
		expect(exported.absolutePath).toBeUndefined();
		expect(exported.operatorNote).toBeUndefined();
		expect(exported.extra).toBeUndefined();
	});

	it("AG-04-C1 W12: capture ENABLED preserves the provider payload and the incumbent correlation", () => {
		const dir = mkdtempSync(join(tmpdir(), "ag04c1-enabled-"));
		captureDirs.push(dir);
		process.env.CLINE_CAPTURE_PROVIDER_REQUEST = "summary";
		process.env.CLINE_CAPTURE_DIR = dir;

		const payload = { body: WIRE_BODY };
		const before = JSON.stringify(payload);
		const provenance = buildInstructionCompositionProvenance([
			{
				sourceId: "AGENTS.md",
				scope: "workspace",
				contentSha256: "2".repeat(64),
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

		// The provider payload is untouched by the capture.
		expect(JSON.stringify(payload)).toBe(before);
		const records = readCaptureRecords(dir);
		expect(records).toHaveLength(1);
		const correlation = (records[0]?.correlation ?? {}) as Record<
			string,
			unknown
		>;
		// The incumbent correlation and retention contract survive.
		expect(correlation.sessionId).toBe("session-1");
		expect(correlation.taskId).toBe("task-1");
		expect(correlation.runId).toBe("run-1");
		expect(provenanceOf(records[0] ?? {}).compositionSha256).toBe(
			provenance.compositionSha256,
		);
	});

	it("W8: unavailable provenance is EXPLICITLY represented and never fabricated", () => {
		const dir = mkdtempSync(join(tmpdir(), "ag04-provenance-unavailable-"));
		captureDirs.push(dir);
		process.env.CLINE_CAPTURE_PROVIDER_REQUEST = "summary";
		process.env.CLINE_CAPTURE_DIR = dir;

		// (a) No provenance at all on the request.
		recordProviderRequestCapture({
			stage: "ai_sdk_prompt",
			request: makeGatewayRequest(undefined, { captureId: "cap-none" }),
			payload: { body: WIRE_BODY },
		});
		// (b) A MALFORMED provenance — the untyped metadata bag is read
		// defensively, so it degrades to "unavailable", never to a guess.
		recordProviderRequestCapture({
			stage: "ai_sdk_prompt",
			request: makeGatewayRequest("not-a-provenance", {
				captureId: "cap-malformed",
			}),
			payload: { body: WIRE_BODY },
		});
		// (c) A provenance that was observed but is explicitly UNAVAILABLE.
		const unavailable = buildInstructionCompositionProvenance([]);
		recordProviderRequestCapture({
			stage: "ai_sdk_prompt",
			request: makeGatewayRequest(unavailable, { captureId: "cap-empty" }),
			payload: { body: WIRE_BODY },
		});

		const records = readCaptureRecords(dir);
		expect(records).toHaveLength(3);

		for (const record of records) {
			const provenance = provenanceOf(record);
			expect(provenance.availability).toBe("unavailable");
			// An unavailable composition has NO identity — it is never
			// reconstructed from the latest filesystem state.
			expect(provenance.compositionSha256).toBeUndefined();
			expect(provenance.documents).toEqual([]);
			expect(provenance.observationStage).toBe("ai_sdk_prompt");
		}
	});
});
