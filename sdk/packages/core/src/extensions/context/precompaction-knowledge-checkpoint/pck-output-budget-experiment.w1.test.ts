/**
 * ACT-CLINEMM-PCK-OUTPUT-BUDGET-QUALIFICATION-01 — W1/W3.
 *
 * WHAT THIS WITNESS PROVES — the experimental change is EXACTLY ONE parameter
 * of the accepted `qwen-strata-v1` policy: the output budget, 1024 → 4096.
 *
 *   W3.1  the PREDECESSOR parameter set still emits `max_tokens: 1024`
 *   W3.2  the EXPERIMENTAL parameter set emits `max_tokens: 4096`
 *   W3.3  `reasoning_effort` remains `none`
 *   W3.4  temperature and EVERY other request property are conserved
 *   W3.5  the accepted `response_format` omission stays effective for B′
 *   W3.6  ordinary (non-PCK) requests are unchanged
 *   W3.7  valid knowledge remains admissible
 *   W3.8  truncated/invalid JSON remains NON-publishable
 *   W3.9  an unexpected model tool call remains non-executable
 *   W3.10 exactly ONE physical request; no retry or fallback expansion
 *   W3.11 existing capture behaviour stays compatible with older records
 *   W3.12 the generation-termination observations survive the REAL capture
 *         seam, and unavailable values are never fabricated as zero
 *
 * WHAT IT DOES NOT PROVE — synthetic witnesses qualify IMPLEMENTATION
 * behaviour, not successful live extraction. Nothing here claims that a
 * 4096-token budget repairs the `invalid_json` outcome of the first physical
 * B′ inference; that requires live evidence this ACT does not have.
 *
 * The transport is the REAL production serialization (`createHandlerAsync` ->
 * the gateway -> the openai-compatible adapter -> the wire body); only the
 * HTTP boundary is stubbed. No network is used and no inference is performed.
 */

import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ProviderConfig } from "@cline/llms";
import { createHandlerAsync } from "@cline/llms";
import { describe, expect, it } from "vitest";
import {
	applyPckInferencePolicy,
	PCK_EXPERIMENT_OUTPUT_BUDGET_TOKENS,
	PCK_OUTPUT_BUDGET_EXPERIMENT_ID,
	PCK_PREDECESSOR_OUTPUT_BUDGET_TOKENS,
	type PckInferencePolicyParameters,
	QWEN_STRATA_V1_PARAMETERS,
} from "./inference-policy";
import {
	extractCheckpointJson,
	extractCheckpointProposals,
} from "./model-request";
import {
	isPckPrefixCaptureEnabled,
	recordPckPrefixCapture,
} from "./pck-capture";
import { GATE_CODES, gateClosedProposals } from "./publication-gate";
import { runPckAttempt } from "./runtime";

const QUALIFIED_MODEL_ID = "qwen3.8-flash-next-q2_0";
const QUALIFIED_PROVIDER_ID = "openai-compatible";
const INHERITED_MAX_OUTPUT_TOKENS = 16_384;

/**
 * The PREDECESSOR parameter set — the ONE the first physical B′ inference ran
 * under. It is reconstructed HERE, not read from history, so the comparison
 * below is predecessor-versus-treatment on the SAME transport.
 */
const PREDECESSOR_PARAMETERS: PckInferencePolicyParameters = {
	reasoningEffort: "none",
	temperature: 0.1,
	maxOutputTokens: PCK_PREDECESSOR_OUTPUT_BUDGET_TOKENS,
	responseFormat: { type: "json_object" },
};

/** The PLAN on the B′ route: the parent's visible tool schema, verbatim. */
const PARENT_TOOLS = [
	{
		name: "run_commands",
		description: "Run shell commands.",
		inputSchema: {
			type: "object",
			properties: {
				commands: { type: "array", items: { type: "string" } },
			},
			required: ["commands"],
		},
	},
];

const SSE_OK = [
	'data: {"id":"1","object":"chat.completion.chunk","created":0,"model":"m","choices":[{"index":0,"delta":{"role":"assistant","content":"{\\"records\\":[]}"},"finish_reason":null}]}',
	'data: {"id":"1","object":"chat.completion.chunk","created":0,"model":"m","choices":[{"index":0,"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":7,"completion_tokens":3,"total_tokens":10}}',
	"data: [DONE]",
	"",
].join("\n\n");

/** Stream one turn through the REAL transport and return the WIRE BODY. */
async function captureOutboundBody(input: {
	readonly providerConfig: Record<string, unknown>;
	readonly tools?: readonly unknown[];
}): Promise<{ body: Record<string, unknown> }> {
	let captured: { body: Record<string, unknown> } | undefined;
	const fetchStub = (async (_url: unknown, init: unknown) => {
		const requestInit = init as { body?: string } | undefined;
		captured = { body: JSON.parse(requestInit?.body ?? "{}") };
		return new Response(SSE_OK, {
			status: 200,
			headers: { "content-type": "text/event-stream" },
		});
	}) as typeof fetch;
	const handler = await createHandlerAsync({
		...(input.providerConfig as unknown as ProviderConfig),
		fetch: fetchStub,
	});
	for await (const _chunk of handler.createMessage(
		"system prompt",
		[{ role: "user", content: "checkpoint request" }],
		input.tools as never,
	)) {
		// drain the production stream
	}
	if (!captured) {
		throw new Error("the stubbed fetch was never called");
	}
	return captured;
}

/** The configuration the checkpoint seam hands to the transport. */
function inheritedConfig(): Record<string, unknown> {
	return {
		providerId: QUALIFIED_PROVIDER_ID,
		modelId: QUALIFIED_MODEL_ID,
		apiKey: "test-key",
		baseUrl: "http://endpoint.invalid/v1",
		maxOutputTokens: INHERITED_MAX_OUTPUT_TOKENS,
		temperature: 0.7,
		thinking: false,
	};
}

function withPolicy(
	parameters: PckInferencePolicyParameters,
): Record<string, unknown> {
	return applyPckInferencePolicy(
		inheritedConfig() as never,
		parameters,
	) as unknown as Record<string, unknown>;
}

/** Drop `undefined`-valued keys so two bodies can be compared. */
function defined(body: Record<string, unknown>): Record<string, unknown> {
	return Object.fromEntries(
		Object.entries(body).filter(([, value]) => value !== undefined),
	);
}

describe("ACT-CLINEMM-PCK-OUTPUT-BUDGET-QUALIFICATION-01 — W1 source identity", () => {
	it("W1.1: the experiment names the ONE changed parameter and both budgets", () => {
		expect(PCK_PREDECESSOR_OUTPUT_BUDGET_TOKENS).toBe(1024);
		expect(PCK_EXPERIMENT_OUTPUT_BUDGET_TOKENS).toBe(4096);
		expect(PCK_OUTPUT_BUDGET_EXPERIMENT_ID).toContain("1024->4096");
		expect(QWEN_STRATA_V1_PARAMETERS.maxOutputTokens).toBe(
			PCK_EXPERIMENT_OUTPUT_BUDGET_TOKENS,
		);
	});

	it("W1.2: every parameter except the budget is CONSERVED", () => {
		expect(QWEN_STRATA_V1_PARAMETERS.reasoningEffort).toBe(
			PREDECESSOR_PARAMETERS.reasoningEffort,
		);
		expect(QWEN_STRATA_V1_PARAMETERS.temperature).toBe(
			PREDECESSOR_PARAMETERS.temperature,
		);
		expect(QWEN_STRATA_V1_PARAMETERS.responseFormat).toEqual(
			PREDECESSOR_PARAMETERS.responseFormat,
		);
		// The budget is the ONLY difference.
		expect(QWEN_STRATA_V1_PARAMETERS.maxOutputTokens).not.toBe(
			PREDECESSOR_PARAMETERS.maxOutputTokens,
		);
	});
});

describe("ACT-CLINEMM-PCK-OUTPUT-BUDGET-QUALIFICATION-01 — W3 transport", () => {
	it("W3.1: the PREDECESSOR parameters emit max_tokens=1024", async () => {
		const captured = await captureOutboundBody({
			providerConfig: withPolicy(PREDECESSOR_PARAMETERS),
		});
		expect(captured.body.max_tokens).toBe(1024);
	});

	it("W3.2: the EXPERIMENTAL parameters emit max_tokens=4096", async () => {
		const captured = await captureOutboundBody({
			providerConfig: withPolicy(QWEN_STRATA_V1_PARAMETERS),
		});
		expect(captured.body.max_tokens).toBe(4096);
		expect(captured.body.max_tokens).not.toBe(1024);
	});

	it("W3.3: reasoning_effort remains none", async () => {
		const captured = await captureOutboundBody({
			providerConfig: withPolicy(QWEN_STRATA_V1_PARAMETERS),
		});
		expect(captured.body.reasoning_effort).toBe("none");
	});

	it("W3.4: temperature and EVERY other property are conserved", async () => {
		const predecessor = await captureOutboundBody({
			providerConfig: withPolicy(PREDECESSOR_PARAMETERS),
		});
		const experiment = await captureOutboundBody({
			providerConfig: withPolicy(QWEN_STRATA_V1_PARAMETERS),
		});
		// The treatment body IS the predecessor body except the budget.
		const { max_tokens: _p, ...predecessorRest } = defined(predecessor.body);
		const { max_tokens: _e, ...experimentRest } = defined(experiment.body);
		expect(experimentRest).toEqual(predecessorRest);
		expect(experiment.body.temperature).toBe(0.1);
		expect(experiment.body.reasoning_effort).toBe("none");
		expect(experiment.body.response_format).toEqual({ type: "json_object" });
		expect(experiment.body.model).toBe(QUALIFIED_MODEL_ID);
		expect(experiment.body.stream).toBe(true);
	});

	it("W3.5: the response_format omission stays effective for B′", async () => {
		// The LEGACY route (no tools) keeps the constraint.
		const legacy = await captureOutboundBody({
			providerConfig: withPolicy(QWEN_STRATA_V1_PARAMETERS),
		});
		expect(legacy.body.response_format).toEqual({ type: "json_object" });
		expect(legacy.body.tools).toBeUndefined();
		// The B′ route (parent tools) omits it, and keeps tools + budget.
		const bPrime = await captureOutboundBody({
			providerConfig: withPolicy(QWEN_STRATA_V1_PARAMETERS),
			tools: PARENT_TOOLS,
		});
		expect(bPrime.body.tools).toBeDefined();
		expect(bPrime.body.response_format).toBeUndefined();
		expect(bPrime.body.max_tokens).toBe(4096);
		expect(bPrime.body.reasoning_effort).toBe("none");
	});

	it("W3.6: an ordinary request is unchanged by the experiment", async () => {
		const captured = await captureOutboundBody({
			providerConfig: inheritedConfig(),
		});
		expect(captured.body.reasoning_effort).toBeUndefined();
		expect(captured.body.response_format).toBeUndefined();
		expect(captured.body.temperature).toBeUndefined();
		expect(captured.body.max_tokens).toBe(INHERITED_MAX_OUTPUT_TOKENS);
		expect(captured.body.max_tokens).not.toBe(4096);
	});

	it("W3.10: exactly ONE physical request — no retry, no fallback", async () => {
		let physicalRequests = 0;
		const fetchStub = (async () => {
			physicalRequests += 1;
			return new Response(SSE_OK, {
				status: 200,
				headers: { "content-type": "text/event-stream" },
			});
		}) as typeof fetch;
		const handler = await createHandlerAsync({
			...(withPolicy(QWEN_STRATA_V1_PARAMETERS) as unknown as ProviderConfig),
			fetch: fetchStub,
		});
		for await (const _chunk of handler.createMessage(
			"system prompt",
			[{ role: "user", content: "checkpoint request" }],
			PARENT_TOOLS as never,
		)) {
			// drain the production stream
		}
		expect(physicalRequests).toBe(1);
	});
});
describe("ACT-CLINEMM-PCK-OUTPUT-BUDGET-QUALIFICATION-01 — W3 admission", () => {
	it("W3.7: valid knowledge remains admissible", () => {
		const parsed = extractCheckpointJson(
			JSON.stringify({
				records: [
					{
						kind: "observation",
						assurance: "tool_observed",
						status: "active",
						atom: "OPERATION_INVOKED",
						qualificationClasses: ["BOUNDED_TO_SEARCH_SCOPE"],
						evidenceRefs: ["id:msg_call"],
					},
				],
			}),
		);
		expect(parsed).toBeDefined();
		const gate = gateClosedProposals({
			proposals: extractCheckpointProposals(parsed),
			sourcePrefixKey: "prefix-key",
			evidence: {
				canonicalReferences: ["id:msg_call"],
				maximumAssuranceFor: () => "tool_observed",
			},
		});
		expect(gate.admitted).toBe(true);
		expect(gate.records).toHaveLength(1);
	});

	it("W3.8: truncated / invalid JSON remains NON-publishable", async () => {
		// The shape the FIRST PHYSICAL B′ inference actually returned: a
		// response cut off at the output budget, so the JSON never closes.
		const truncated =
			'{"records": [{"kind": "observation", "assurance": "tool_obs';
		expect(extractCheckpointJson(truncated)).toBeUndefined();
		const outcome = await runPckAttempt({
			generate: async () => ({
				text: truncated,
				reasoningChars: 0,
				usedTools: false,
				failed: false,
				finishReason: "max-tokens",
				outputTokens: 1024,
			}),
			canonicalMessages: [],
			identity: { decisionId: "d1", sourcePrefixKey: "p1" },
			taskSignal: new AbortController().signal,
			deadlineMs: 5_000,
			currentSourcePrefixKey: () => "p1",
		});
		expect(outcome.accepted).toBe(false);
		expect(outcome.failureReason).toBe("invalid_json");
		expect(outcome.records).toHaveLength(0);
	});

	it("W3.8b: extraction outcome is INDEPENDENT of generation termination", async () => {
		// The generation terminated at the budget, but the public text DID
		// parse. The extraction is therefore NOT reported as `invalid_json`:
		// the gate — not the finish reason — decides the outcome.
		const outcome = await runPckAttempt({
			generate: async () => ({
				text: '{"records": []}',
				reasoningChars: 0,
				usedTools: false,
				failed: false,
				finishReason: "max-tokens",
			}),
			canonicalMessages: [],
			identity: { decisionId: "d1", sourcePrefixKey: "p1" },
			taskSignal: new AbortController().signal,
			deadlineMs: 5_000,
			currentSourcePrefixKey: () => "p1",
		});
		expect(outcome.failureReason).not.toBe("invalid_json");
		// The termination reason is still reported, unchanged.
		expect(outcome.finishReason).toBe("max-tokens");
	});

	it("W3.9: an unexpected model tool call remains non-executable", async () => {
		const outcome = await runPckAttempt({
			generate: async () => ({
				text: '{"records":[]}',
				reasoningChars: 0,
				usedTools: true,
				failed: false,
				finishReason: "tool-calls",
			}),
			canonicalMessages: [],
			identity: { decisionId: "d1", sourcePrefixKey: "p1" },
			taskSignal: new AbortController().signal,
			deadlineMs: 5_000,
			currentSourcePrefixKey: () => "p1",
		});
		expect(outcome.accepted).toBe(false);
		expect(outcome.failureReason).toBe("tool_call_attempted");
		expect(outcome.records).toHaveLength(0);
	});

	it("W3.9b: an UNAUTHORIZED reference remains rejected at the gate", () => {
		const gate = gateClosedProposals({
			proposals: extractCheckpointProposals(
				extractCheckpointJson(
					JSON.stringify({
						records: [
							{
								kind: "observation",
								assurance: "tool_observed",
								status: "active",
								atom: "OPERATION_INVOKED",
								evidenceRefs: ["id:not_authorized"],
							},
						],
					}),
				),
			),
			sourcePrefixKey: "prefix-key",
			evidence: {
				canonicalReferences: ["id:authorized"],
				maximumAssuranceFor: () => "tool_observed",
			},
		});
		expect(gate.records).toHaveLength(0);
		expect(gate.codes).toContain(GATE_CODES.REFERENCE_NOT_CANONICAL);
	});
});
describe("ACT-CLINEMM-PCK-OUTPUT-BUDGET-QUALIFICATION-01 — W3.12 capture", () => {
	it("W3.12: the termination observations survive the REAL capture seam", async () => {
		const observed = await runPckAttempt({
			generate: async () => ({
				text: '{"records": [',
				reasoningChars: 0,
				usedTools: false,
				failed: false,
				providerRequestId: "gw_budget_1",
				finishReason: "max-tokens",
				incompleteReason: "max_output_tokens",
				usage: { inputTokens: 87_244, cacheReadTokens: 77_364 },
				outputTokens: 1024,
				reasoningTokenCount: 0,
			}),
			canonicalMessages: [],
			identity: { decisionId: "d1", sourcePrefixKey: "p1" },
			taskSignal: new AbortController().signal,
			deadlineMs: 5_000,
			currentSourcePrefixKey: () => "p1",
			route: "b_prime",
		});
		// The attempt observed the terminal facts, DISTINCT from the outcome.
		expect(observed.accepted).toBe(false);
		expect(observed.failureReason).toBe("invalid_json");
		expect(observed.finishReason).toBe("max-tokens");
		expect(observed.incompleteReason).toBe("max_output_tokens");
		expect(observed.outputTokens).toBe(1024);
		// A provider-reported ZERO is carried as zero — not as absent.
		expect(observed.reasoningTokenCount).toBe(0);
		expect(observed.publicTextByteSize).toBe(
			Buffer.byteLength('{"records": [', "utf8"),
		);

		const directory = mkdtempSync(join(tmpdir(), "pck-budget-capture-"));
		const previousDataDir = process.env.CLINE_DATA_DIR;
		const previousCapture = process.env.CLINEMM_PCK_PREFIX_CAPTURE;
		try {
			process.env.CLINE_DATA_DIR = join(directory, ".cline", "data");
			process.env.CLINEMM_PCK_PREFIX_CAPTURE = "1";
			// The record the COMPACTION seam builds from the observation.
			recordPckPrefixCapture({
				capturedAt: new Date(0).toISOString(),
				sessionId: "session-1",
				decisionId: "d1",
				preparationRequestId: "preparation-1",
				lastDispatchedRequestId: undefined,
				lastDispatchedRequestIdAvailable: false,
				pckLogicalRequestId: "d1#b_prime",
				pckPhysicalAttemptId: observed.providerRequestId,
				route: observed.route,
				providerId: QUALIFIED_PROVIDER_ID,
				modelId: QUALIFIED_MODEL_ID,
				purpose: "pck",
				resolvedInferencePolicyId: "qwen-strata-v1",
				inputTokens: observed.inputTokens,
				cacheReadTokens: observed.cacheReadTokens,
				durationMs: observed.durationMs,
				physicalAttemptCount: observed.physicalAttemptCount,
				normalizedFinishReason:
					observed.finishReason === undefined
						? undefined
						: String(observed.finishReason),
				incompleteReason: observed.incompleteReason,
				outputTokens: observed.outputTokens,
				reasoningTokenCount: observed.reasoningTokenCount,
				publicTextByteSize: observed.publicTextByteSize,
				extractionOutcome: observed.accepted
					? ("accepted" as const)
					: ("failed" as const),
				failureReason: observed.failureReason,
				gateAdmittedRecordCount: observed.records.length,
				projectedRecordCount: 0,
				committedRecordCount: 0,
			});
			const file = join(
				directory,
				".cline",
				"data",
				"pck-prefix-capture",
				"pck-prefix-capture.jsonl",
			);
			expect(existsSync(file)).toBe(true);
			const record = JSON.parse(readFileSync(file, "utf8").trim());
			expect(record.normalizedFinishReason).toBe("max-tokens");
			expect(record.incompleteReason).toBe("max_output_tokens");
			expect(record.outputTokens).toBe(1024);
			expect(record.reasoningTokenCount).toBe(0);
			expect(record.publicTextByteSize).toBe(13);
			// The extraction outcome is independent of the termination.
			expect(record.extractionOutcome).toBe("failed");
			expect(record.failureReason).toBe("invalid_json");
			expect(record.committedRecordCount).toBe(0);
			// The UNAVAILABLE observations are ABSENT — never fabricated.
			expect(record.rawFinishReason).toBeUndefined();
			expect(record.publicTextTokenCount).toBeUndefined();
		} finally {
			if (previousDataDir === undefined) {
				delete process.env.CLINE_DATA_DIR;
			} else {
				process.env.CLINE_DATA_DIR = previousDataDir;
			}
			if (previousCapture === undefined) {
				delete process.env.CLINEMM_PCK_PREFIX_CAPTURE;
			} else {
				process.env.CLINEMM_PCK_PREFIX_CAPTURE = previousCapture;
			}
			rmSync(directory, { recursive: true, force: true });
		}
	});
});
describe("ACT-CLINEMM-PCK-OUTPUT-BUDGET-QUALIFICATION-01 — W3.11 capture compatibility", () => {
	it("W3.12b: a generation that reported NOTHING leaves the fields ABSENT, not zero", async () => {
		const observed = await runPckAttempt({
			generate: async () => ({
				text: '{"records": []}',
				reasoningChars: 0,
				usedTools: false,
				failed: false,
			}),
			canonicalMessages: [],
			identity: { decisionId: "d1", sourcePrefixKey: "p1" },
			taskSignal: new AbortController().signal,
			deadlineMs: 5_000,
			currentSourcePrefixKey: () => "p1",
		});
		expect(observed.finishReason).toBeUndefined();
		expect(observed.incompleteReason).toBeUndefined();
		expect(observed.outputTokens).toBeUndefined();
		expect(observed.reasoningTokenCount).toBeUndefined();
		// The byte size IS observable, because the text was received.
		expect(observed.publicTextByteSize).toBe(
			Buffer.byteLength('{"records": []}', "utf8"),
		);
	});

	it("W3.11: existing capture behaviour stays compatible with OLDER records", () => {
		const directory = mkdtempSync(join(tmpdir(), "pck-budget-legacy-"));
		const previousDataDir = process.env.CLINE_DATA_DIR;
		const previousCapture = process.env.CLINEMM_PCK_PREFIX_CAPTURE;
		try {
			process.env.CLINE_DATA_DIR = join(directory, ".cline", "data");
			process.env.CLINEMM_PCK_PREFIX_CAPTURE = "1";
			const base = {
				capturedAt: new Date(0).toISOString(),
				sessionId: "session-1",
				decisionId: "decision-1",
				preparationRequestId: "preparation-1",
				lastDispatchedRequestId: undefined,
				lastDispatchedRequestIdAvailable: false,
				pckLogicalRequestId: "decision-1#b_prime",
				pckPhysicalAttemptId: "gw_old",
				route: "b_prime" as const,
				providerId: QUALIFIED_PROVIDER_ID,
				modelId: QUALIFIED_MODEL_ID,
				purpose: "pck" as const,
				resolvedInferencePolicyId: "qwen-strata-v1",
				inputTokens: 1,
				cacheReadTokens: 0,
				durationMs: 1,
				physicalAttemptCount: 1,
				extractionOutcome: "failed" as const,
				failureReason: "invalid_json",
				gateAdmittedRecordCount: 0,
				projectedRecordCount: 0,
				committedRecordCount: 0,
			};
			// The PREDECESSOR's record — no generation-termination fields.
			recordPckPrefixCapture(base);
			// A record from the EXPERIMENTAL seam.
			recordPckPrefixCapture({
				...base,
				pckPhysicalAttemptId: "gw_new",
				normalizedFinishReason: "max-tokens",
				outputTokens: 4096,
				publicTextByteSize: 12,
			});
			const file = join(
				directory,
				".cline",
				"data",
				"pck-prefix-capture",
				"pck-prefix-capture.jsonl",
			);
			const lines = readFileSync(file, "utf8")
				.trim()
				.split("\n")
				.map((line) => JSON.parse(line) as Record<string, unknown>);
			expect(lines).toHaveLength(2);
			// The OLDER record still parses and still carries its identity.
			expect(lines[0].pckPhysicalAttemptId).toBe("gw_old");
			expect(lines[0].extractionOutcome).toBe("failed");
			// It simply has no termination observation — UNKNOWN, not zero.
			expect(lines[0].publicTextByteSize).toBeUndefined();
			expect(lines[0].outputTokens).toBeUndefined();
			expect(lines[0].normalizedFinishReason).toBeUndefined();
			// The NEWER record carries them.
			expect(lines[1].normalizedFinishReason).toBe("max-tokens");
			expect(lines[1].outputTokens).toBe(4096);
			expect(lines[1].publicTextByteSize).toBe(12);
		} finally {
			if (previousDataDir === undefined) {
				delete process.env.CLINE_DATA_DIR;
			} else {
				process.env.CLINE_DATA_DIR = previousDataDir;
			}
			if (previousCapture === undefined) {
				delete process.env.CLINEMM_PCK_PREFIX_CAPTURE;
			} else {
				process.env.CLINEMM_PCK_PREFIX_CAPTURE = previousCapture;
			}
			rmSync(directory, { recursive: true, force: true });
		}
	});

	it("W3.11b: the capture remains DEFAULT_OFF", () => {
		expect(isPckPrefixCaptureEnabled({})).toBe(false);
		expect(isPckPrefixCaptureEnabled({ CLINEMM_PCK_PREFIX_CAPTURE: "0" })).toBe(
			false,
		);
		expect(isPckPrefixCaptureEnabled({ CLINEMM_PCK_PREFIX_CAPTURE: "1" })).toBe(
			true,
		);
	});
});
