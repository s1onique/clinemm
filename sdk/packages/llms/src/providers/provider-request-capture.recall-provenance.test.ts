/**
 * ACT-CLINEMM-HAA-05-04-01-RECALL-FINAL-REQUEST-PROVENANCE-CONSERVATION-01
 *
 * The FINAL-REQUEST recall-provenance witnesses at the REAL sanitized
 * provider-request capture boundary.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL. Deterministic, offline, non-paid: no
 * network, no provider, no model, no memory backend. The REAL incumbent
 * writer (`recordProviderRequestCapture`) is driven with the REAL HAA-05-02
 * metadata key/source-class vocabulary, and the observation is read back from
 * the ACTUAL capture records written to disk.
 *
 * WHAT IS ESTABLISHED HERE
 * -------------------------
 *   RR1 — a genuinely PRESENT contribution is observed with a verdict on the
 *         actual representation (not metadata existence alone), its revision
 *         is verified, and the incumbent preparation identity is correlated.
 *   RR2 — metadata retained on a request whose representation does NOT carry
 *         the contribution is NOT reported as consumed recall.
 *   RR3 — a CHANGED representation revision is reported honestly (never
 *         complete).
 *   RR4 — an AMBIGUOUS double contribution is never complete.
 *   RR5 — an UNINSPECTABLE wire representation retains `unknown` and never
 *         claims complete (no wire evidence).
 *   RR6 — a malformed/inconsistent record is rejected, never promoted.
 *   RR7 — the feature-OFF path (no recall metadata) conserves the incumbent
 *         capture record byte-for-byte.
 *   RR8 — a valid wire-stage representation is observed at its own stage and
 *         correlates the SAME preparation identity.
 *   RR9 — a partial record stays partial; an inconsistent binding never
 *         completes; source class and authorization are conserved.
 */
import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	type GatewayStreamRequest,
	MODEL_BEHAVIOR_WIRE_REASONING_REQUEST_ID_METADATA_KEY,
	MYC_RECALL_AUTHORIZATION,
	MYC_RECALL_PROVENANCE_METADATA_KEY,
	MYC_RECALL_SOURCE_CLASS,
} from "@cline/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { recordProviderRequestCapture } from "./provider-request-capture";

const SESSION_ID = "session-1";
const TS = 1700000000000;
const PREPARATION_ID = "req_prep-1";
const RECALL_TEXT = "benign-recall-body-0123456789";

function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex");
}

function makeRecord(
	overrides: Record<string, unknown> = {},
): Record<string, unknown> {
	return {
		sourceClass: MYC_RECALL_SOURCE_CLASS,
		authorization: MYC_RECALL_AUTHORIZATION,
		representationClass: "synthetic_user_message_envelope",
		recallId: `myc-recall-${SESSION_ID}-${TS}`,
		sessionId: SESSION_ID,
		occurrenceTs: TS,
		sourceKind: "mcp_tool_result",
		sourceIdentity: "myc:myc_prime",
		consumedContentSha256: sha256(RECALL_TEXT),
		requestedScope: { kind: "workspace", scopeSha256: "a".repeat(64) },
		availability: "complete",
		binding: "consistent",
		...overrides,
	};
}

function packetText(text = RECALL_TEXT): string {
	return (
		`<prime_packet source="myc" session="${SESSION_ID}" ts="${TS}" ` +
		`source_class="${MYC_RECALL_SOURCE_CLASS}" authorization="${MYC_RECALL_AUTHORIZATION}">\n` +
		`${text}\n</prime_packet>`
	);
}

function makeRequest(
	extraMetadata: Record<string, unknown>,
): GatewayStreamRequest {
	return {
		providerId: "test-provider",
		modelId: "test-model",
		messages: [],
		metadata: {
			sessionId: SESSION_ID,
			runId: "run-1",
			iteration: 1,
			[MODEL_BEHAVIOR_WIRE_REASONING_REQUEST_ID_METADATA_KEY]: PREPARATION_ID,
			...extraMetadata,
		},
	} as unknown as GatewayStreamRequest;
}

function captureMetadata(record: unknown): Record<string, unknown> {
	return { [MYC_RECALL_PROVENANCE_METADATA_KEY]: record };
}

function aiSdkPayload(packets: string[]): { messages: unknown[] } {
	return {
		messages: [
			...packets.map((packet) => ({
				role: "user",
				content: [{ type: "text", text: packet }],
			})),
			{ role: "user", content: [{ type: "text", text: "hello" }] },
		],
	};
}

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

function recallOf(record: Record<string, unknown>): Record<string, unknown> {
	return (record.recallProvenance ?? {}) as Record<string, unknown>;
}

describe("HAA-05-04 final-request recall provenance at the capture boundary", () => {
	const savedMode = process.env.CLINE_CAPTURE_PROVIDER_REQUEST;
	const savedDir = process.env.CLINE_CAPTURE_DIR;
	let captureDirs: string[] = [];

	beforeEach(() => {
		delete process.env.CLINE_CAPTURE_PROVIDER_REQUEST;
		delete process.env.CLINE_CAPTURE_DIR;
		captureDirs = [];
	});

	afterEach(() => {
		if (savedMode === undefined)
			delete process.env.CLINE_CAPTURE_PROVIDER_REQUEST;
		else process.env.CLINE_CAPTURE_PROVIDER_REQUEST = savedMode;
		if (savedDir === undefined) delete process.env.CLINE_CAPTURE_DIR;
		else process.env.CLINE_CAPTURE_DIR = savedDir;
		for (const dir of captureDirs)
			rmSync(dir, { recursive: true, force: true });
		captureDirs = [];
	});

	function arm(dirName: string): string {
		const dir = mkdtempSync(join(tmpdir(), dirName));
		captureDirs.push(dir);
		process.env.CLINE_CAPTURE_PROVIDER_REQUEST = "summary";
		process.env.CLINE_CAPTURE_DIR = dir;
		return dir;
	}

	it("RR1: a genuinely PRESENT contribution is observed with verified revision and the incumbent preparation identity", () => {
		const dir = arm("haa0504-rr1-");
		const record = makeRecord();
		recordMyc(
			dir,
			makeRequest(captureMetadata(record)),
			aiSdkPayload([packetText()]),
		);

		const [captured] = readCaptureRecords(dir);
		const recall = recallOf(captured ?? {});
		expect(recall.presence).toBe("observed");
		expect(recall.revisionVerified).toBe(true);
		expect(recall.recordValid).toBe(true);
		expect(recall.availability).toBe("complete");
		expect(recall.recordAvailability).toBe("complete");
		expect(recall.binding).toBe("consistent");
		expect(recall.observationStage).toBe("ai_sdk_prompt");
		expect(recall.preparationRequestId).toBe(PREPARATION_ID);
		expect(recall.recallId).toBe(`myc-recall-${SESSION_ID}-${TS}`);
		expect(recall.sessionId).toBe(SESSION_ID);
		expect(recall.consumedContentSha256).toBe(sha256(RECALL_TEXT));
		expect(recall.sourceClass).toBe(MYC_RECALL_SOURCE_CLASS);
		expect(recall.authorization).toBe(MYC_RECALL_AUTHORIZATION);
		// The observed block carries NO raw recall text and NO absolute path.
		expect(JSON.stringify(recall)).not.toContain(RECALL_TEXT);
		expect(JSON.stringify(recall)).not.toContain("/tmp");
		// The incumbent AG-04 block and the existing correlation are conserved.
		expect((captured ?? {}).instructionProvenance).toBeDefined();
		expect(
			((captured ?? {}).correlation as Record<string, unknown>).sessionId,
		).toBe(SESSION_ID);
		expect(
			((captured ?? {}).correlation as Record<string, unknown>).runId,
		).toBe("run-1");
	});

	it("RR2: metadata retained on a request whose representation lacks the contribution is NOT consumed recall", () => {
		const dir = arm("haa0504-rr2-");
		recordMyc(
			dir,
			makeRequest(captureMetadata(makeRecord())),
			aiSdkPayload([]),
		);
		const [captured] = readCaptureRecords(dir);
		const recall = recallOf(captured ?? {});
		expect(recall.presence).toBe("absent");
		expect(recall.revisionVerified).toBe(false);
		expect(recall.availability).toBe("unavailable");
	});

	it("RR3: a CHANGED representation revision is reported honestly and never complete", () => {
		const dir = arm("haa0504-rr3-");
		recordMyc(
			dir,
			makeRequest(captureMetadata(makeRecord())),
			aiSdkPayload([packetText("different-consumed-content")]),
		);
		const [captured] = readCaptureRecords(dir);
		const recall = recallOf(captured ?? {});
		expect(recall.presence).toBe("changed");
		expect(recall.revisionVerified).toBe(false);
		expect(recall.availability).toBe("unavailable");
	});

	it("RR4: an AMBIGUOUS double contribution is never complete", () => {
		const dir = arm("haa0504-rr4-");
		recordMyc(
			dir,
			makeRequest(captureMetadata(makeRecord())),
			aiSdkPayload([packetText(), packetText()]),
		);
		const [captured] = readCaptureRecords(dir);
		const recall = recallOf(captured ?? {});
		expect(recall.presence).toBe("ambiguous");
		expect(recall.availability).toBe("unavailable");
	});

	it("RR5: an UNINSPECTABLE wire representation retains unknown and never claims complete", () => {
		const dir = arm("haa0504-rr5-");
		recordProviderRequestCapture({
			stage: "wire_request",
			request: makeRequest(captureMetadata(makeRecord())),
			payload: {
				url: "https://example.invalid/v1",
				method: "POST",
				body: "not-json",
			},
		});
		const [captured] = readCaptureRecords(dir);
		const recall = recallOf(captured ?? {});
		expect(recall.presence).toBe("unknown");
		expect(recall.revisionVerified).toBe(false);
		expect(recall.availability).toBe("unavailable");
		expect(recall.observationStage).toBe("wire_request");
	});

	it("RR6: a malformed or internally inconsistent record is REJECTED, never promoted", () => {
		const dir = arm("haa0504-rr6-");
		// (a) a complete record with a malformed consumed digest.
		recordMyc(
			dir,
			makeRequest(
				captureMetadata(makeRecord({ consumedContentSha256: "short" })),
			),
			aiSdkPayload([packetText()]),
		);
		// (b) a complete record with an UNSPECIFIED scope (inconsistent with complete).
		recordMyc(
			dir,
			makeRequest(
				captureMetadata(
					makeRecord({ requestedScope: { kind: "unspecified" } }),
				),
			),
			aiSdkPayload([packetText()]),
		);
		// (c) an unavailable record that nevertheless carries a consumed digest.
		recordMyc(
			dir,
			makeRequest(
				captureMetadata(
					makeRecord({
						availability: "unavailable",
						requestedScope: { kind: "unspecified" },
					}),
				),
			),
			aiSdkPayload([packetText()]),
		);
		const records = readCaptureRecords(dir);
		expect(records).toHaveLength(3);
		for (const captured of records) {
			const recall = recallOf(captured);
			expect(recall.recordValid).toBe(false);
			expect(recall.presence).toBe("unknown");
			expect(recall.availability).toBe("unavailable");
			expect(recall.consumedContentSha256).toBeUndefined();
			expect(recall.recallId).toBeUndefined();
		}
	});

	it("RR7: the feature-OFF path (no recall metadata) conserves the incumbent capture record", () => {
		const dir = arm("haa0504-rr7-");
		recordMyc(dir, makeRequest({}), aiSdkPayload([packetText()]));
		const [captured] = readCaptureRecords(dir);
		// No recall observation block is emitted when the capability is OFF.
		expect("recallProvenance" in (captured ?? {})).toBe(false);
		// The incumbent AG-04 block, mode, stage and summary are conserved.
		expect((captured ?? {}).mode).toBe("summary");
		expect((captured ?? {}).captureStage).toBe("ai_sdk_prompt");
		expect((captured ?? {}).instructionProvenance).toBeDefined();
		expect((captured ?? {}).summary).toBeDefined();
	});

	it("RR8: a valid wire-stage representation is observed at its own stage with the SAME preparation identity", () => {
		const dir = arm("haa0504-rr8-");
		const body = JSON.stringify({
			messages: [{ role: "user", content: packetText() }],
		});
		recordProviderRequestCapture({
			stage: "wire_request",
			request: makeRequest(captureMetadata(makeRecord())),
			payload: { url: "https://example.invalid/v1", method: "POST", body },
		});
		const [captured] = readCaptureRecords(dir);
		const recall = recallOf(captured ?? {});
		expect(recall.observationStage).toBe("wire_request");
		expect(recall.presence).toBe("observed");
		expect(recall.revisionVerified).toBe(true);
		expect(recall.availability).toBe("complete");
		expect(recall.preparationRequestId).toBe(PREPARATION_ID);
	});

	it("RR9: partial stays partial, inconsistent binding never completes, source class and authorization are conserved", () => {
		const dir = arm("haa0504-rr9-");
		// partial record: consumed digest known, scope unknown.
		recordMyc(
			dir,
			makeRequest(
				captureMetadata(
					makeRecord({
						availability: "partial",
						requestedScope: { kind: "unspecified" },
					}),
				),
			),
			aiSdkPayload([packetText()]),
		);
		// inconsistent binding, otherwise complete record.
		recordMyc(
			dir,
			makeRequest(captureMetadata(makeRecord({ binding: "inconsistent" }))),
			aiSdkPayload([packetText()]),
		);
		const records = readCaptureRecords(dir);
		expect(records).toHaveLength(2);
		const partial = recallOf(records[0]!);
		expect(partial.availability).toBe("partial");
		expect(partial.recordAvailability).toBe("partial");
		expect(partial.revisionVerified).toBe(true);
		expect(partial.sourceClass).toBe(MYC_RECALL_SOURCE_CLASS);
		expect(partial.authorization).toBe(MYC_RECALL_AUTHORIZATION);
		const inconsistent = recallOf(records[1]!);
		expect(inconsistent.availability).toBe("unavailable");
		expect(inconsistent.binding).toBe("inconsistent");
		expect(inconsistent.sourceClass).toBe(MYC_RECALL_SOURCE_CLASS);
		expect(inconsistent.authorization).toBe(MYC_RECALL_AUTHORIZATION);
	});

	it("RR11: an INCOMPLETE (truncated) representation can NOT produce a definitive absence or unique contribution", () => {
		const dir = arm("haa0504-rr11-");
		// A bounded inspection can only traverse a finite number of text leaves.
		// Place the genuine contribution BEYOND that bound so a truthful
		// inspection has NOT established whether it is present.
		const many: unknown[] = [];
		for (let i = 0; i < 5000; i += 1) {
			many.push({ type: "text", text: `filler-${i}` });
		}
		many.push({ type: "text", text: packetText() });
		recordMyc(dir, makeRequest(captureMetadata(makeRecord())), {
			messages: [{ role: "user", content: many }],
		});
		const [captured] = readCaptureRecords(dir);
		const recall = recallOf(captured ?? {});
		// Incomplete inspection: NEVER a definitive absence, NEVER a complete claim.
		expect(recall.presence).not.toBe("absent");
		expect(recall.presence).toBe("unknown");
		expect(recall.revisionVerified).toBe(false);
		expect(recall.availability).toBe("unavailable");
	});

	it("RR12: an UNSUPPORTED representation is NOT treated as proof of host-contribution identity", () => {
		const dir = arm("haa0504-rr12-");
		// A: an alternate arbitrary textual field (`prompt`/`contents`) is not the
		// supported typed message/content representation.
		recordProviderRequestCapture({
			stage: "wire_request",
			request: makeRequest(captureMetadata(makeRecord())),
			payload: {
				url: "https://example.invalid/v1",
				method: "POST",
				body: JSON.stringify({ prompt: packetText() }),
			},
		});
		// B: unrelated metadata material outside the typed text content parts is
		// not proof of host-contribution identity either.
		recordMyc(dir, makeRequest(captureMetadata(makeRecord())), {
			messages: [
				{
					role: "user",
					content: [{ type: "text", text: "hello" }],
					unrelated: packetText(),
				},
			],
		});
		const records = readCaptureRecords(dir);
		expect(records).toHaveLength(2);
		const wire = records.find((r) => r.captureStage === "wire_request");
		const unrelated = records.find((r) => r.captureStage === "ai_sdk_prompt");
		expect(wire).toBeDefined();
		expect(unrelated).toBeDefined();
		const wireRecall = recallOf(wire!);
		expect(wireRecall.presence).toBe("unknown");
		expect(wireRecall.availability).toBe("unavailable");
		const unrelatedRecall = recallOf(unrelated!);
		expect(unrelatedRecall.presence).not.toBe("observed");
		expect(unrelatedRecall.revisionVerified).toBe(false);
		expect(unrelatedRecall.availability).toBe("unavailable");
	});

	it("RR10: a request with NO preparation identity still reports the honest observation without inventing one", () => {
		const dir = arm("haa0504-rr10-");
		recordProviderRequestCapture({
			stage: "ai_sdk_prompt",
			request: {
				providerId: "test-provider",
				modelId: "test-model",
				messages: [],
				metadata: {
					sessionId: SESSION_ID,
					[MYC_RECALL_PROVENANCE_METADATA_KEY]: makeRecord(),
				},
			} as unknown as GatewayStreamRequest,
			payload: aiSdkPayload([packetText()]),
		});
		const [captured] = readCaptureRecords(dir);
		const recall = recallOf(captured ?? {});
		expect(recall.presence).toBe("observed");
		expect(recall.preparationRequestId).toBeUndefined();
	});
});

function recordMyc(
	_dir: string,
	request: GatewayStreamRequest,
	payload: unknown,
): void {
	recordProviderRequestCapture({ stage: "ai_sdk_prompt", request, payload });
}
