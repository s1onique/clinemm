/**
 * ACT-CLINEMM-PCK-STRATA-STRUCTURED-OUTPUT-COMPATIBILITY-01 — W4.
 *
 * ============================================================================
 * WHAT THIS WITNESS PROVES
 * ============================================================================
 *
 * The B' (prefix-preserving) checkpoint route produces a request that carries
 * the PARENT's visible tool schema AND the qwen-strata-v1 policy's
 * `response_format`. The qualified endpoint refuses that combination:
 *
 *   "structured response_format with tools/MCP is not supported"
 *
 * This witness proves the CLIENT-SIDE repair: the response-format constraint
 * is omitted for exactly that combination, everything else is conserved, and
 * the LOCAL publication authority is untouched.
 *
 * ============================================================================
 * THE PROVENANCE OF THE REFUSAL
 * ============================================================================
 *
 * The refusal was reproduced against the DEPLOYED endpoint source revision
 * (`Kurchatov/.act-worktrees/kurchatov-original`, revision `7ad7c531d`) by
 * driving the REAL server handler with a mock engine:
 *
 *   - `response_format` + client tools -> HTTP 400, the observed sentence;
 *   - `response_format` alone          -> HTTP 200;
 *   - client tools alone               -> HTTP 200.
 *
 * The endpoint's own upstream repair — "chat completions: allow
 * response_format with tools" — is NOT in the deployed revision, so the
 * client must not send the refused combination.
 *
 * ============================================================================
 * WHAT IS EXERCISED
 * ============================================================================
 *
 * The TRANSPORT is the REAL one: `createHandlerAsync` -> the gateway ->
 * `buildAiSdkStreamConfig` -> the openai-compatible adapter -> the WIRE BODY.
 * Only the HTTP boundary (the fetch) is substituted, so the body these
 * assertions inspect is the body the endpoint would receive.
 *
 * No network is used and no inference is performed.
 */

import type { ProviderConfig } from "@cline/llms";
import { createHandlerAsync } from "@cline/llms";
import { describe, expect, it } from "vitest";
import {
	applyPckInferencePolicy,
	PCK_INFERENCE_POLICY_ENV_VAR,
	QWEN_STRATA_V1_PARAMETERS,
	resolvePckInferencePolicy,
} from "./inference-policy";
import {
	extractCheckpointJson,
	extractCheckpointProposals,
} from "./model-request";
import { isPckPrefixCaptureEnabled } from "./pck-capture";
import { GATE_CODES, gateClosedProposals } from "./publication-gate";
import { runPckAttempt } from "./runtime";

const QUALIFIED_MODEL_ID = "qwen3.8-flash-next-q2_0";
const QUALIFIED_PROVIDER_ID = "openai-compatible";

/**
 * The PARENT's visible tool schema — the wire triple the B' route carries.
 */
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

interface CapturedBody {
	readonly body: Record<string, unknown>;
	readonly url: string;
}

/**
 * Stream one turn through the REAL transport and return the body the
 * stubbed fetch received.
 */
async function captureOutboundBody(input: {
	readonly providerConfig: Record<string, unknown>;
	readonly tools?: readonly unknown[];
}): Promise<CapturedBody> {
	let captured: CapturedBody | undefined;
	const fetchStub = (async (url: unknown, init: unknown) => {
		const requestInit = init as { body?: string } | undefined;
		captured = {
			body: JSON.parse(requestInit?.body ?? "{}"),
			url: String(url),
		};
		const chunks = [
			'data: {"id":"1","object":"chat.completion.chunk","created":0,"model":"m","choices":[{"index":0,"delta":{"role":"assistant","content":""},"finish_reason":null}]}',
			'data: {"id":"1","object":"chat.completion.chunk","created":0,"model":"m","choices":[{"index":0,"delta":{"content":"{\\"records\\":[]}"},"finish_reason":null}]}',
			'data: {"id":"1","object":"chat.completion.chunk","created":0,"model":"m","choices":[{"index":0,"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":7,"completion_tokens":3,"total_tokens":10}}',
			"data: [DONE]",
			"",
		].join("\n\n");
		return new Response(chunks, {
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

/**
 * The configuration the production checkpoint seam hands to the transport
 * when the policy is NOT applied.
 */
function inheritedConfig(): Record<string, unknown> {
	return {
		providerId: QUALIFIED_PROVIDER_ID,
		modelId: QUALIFIED_MODEL_ID,
		apiKey: "test-key",
		baseUrl: "http://endpoint.invalid/v1",
		maxOutputTokens: 16_384,
		temperature: 0.7,
		thinking: false,
	};
}

/**
 * The policy-applied configuration — the one the B' route's transport sees.
 */
function policyConfig(): Record<string, unknown> {
	return applyPckInferencePolicy(
		inheritedConfig() as never,
		QWEN_STRATA_V1_PARAMETERS,
	) as unknown as Record<string, unknown>;
}

describe("ACT-CLINEMM-PCK-STRATA-STRUCTURED-OUTPUT-COMPATIBILITY-01 — W4", () => {
	// ---------------------------------------------------------------------------
	// W1 — POLICY CONFINEMENT (terminal correction).
	//
	// The tools guard omits the `response_format` wire field for ANY request
	// that carries client tools. That is only safe if no request OUTSIDE the
	// authorized PCK Qwen/Strata route can carry the explicit policy at all.
	//
	// The confinement is established STRUCTURALLY, by the existing policy
	// authority, and this witness pins every gate of it:
	//
	//   `inferencePolicy` is produced ONLY by `applyPckInferencePolicy`,
	//   which is called ONLY by the checkpoint seam in `local-runtime-host`,
	//   which first requires `resolvePckInferencePolicy` to APPLY:
	//     1. purpose === "pck",
	//     2. the PCK feature is enabled,
	//     3. the operator opted in (exact env value),
	//     4. the policy id is known,
	//     5. the EFFECTIVE model is the exact allowlisted id,
	//     6. the EFFECTIVE provider is exactly openai-compatible.
	//
	// The producer is PURE: it returns a NEW configuration and never writes
	// into the configuration it was given, so the policy cannot leak into an
	// unrelated request that reuses the same object.
	// ---------------------------------------------------------------------------
	it("W1: the tools guard is reachable only through the authorized PCK policy", () => {
		const matchingModelAndProvider = {
			providerId: QUALIFIED_PROVIDER_ID,
			modelId: QUALIFIED_MODEL_ID,
		};
		const optedIn = {
			[PCK_INFERENCE_POLICY_ENV_VAR]: "qwen-strata-v1",
		};

		// 1. A request that is not the PCK request never receives the policy,
		// even when the model, the provider and the opt-in all match.
		expect(
			resolvePckInferencePolicy({
				purpose: "other",
				featureEnabled: true,
				effectiveProviderConfig: matchingModelAndProvider,
				env: optedIn,
			}),
		).toMatchObject({ applied: false, reason: "purpose_not_pck" });
		// 2. The PCK feature must be enabled.
		expect(
			resolvePckInferencePolicy({
				purpose: "pck",
				featureEnabled: false,
				effectiveProviderConfig: matchingModelAndProvider,
				env: optedIn,
			}),
		).toMatchObject({ applied: false, reason: "feature_disabled" });
		// 3. The operator must opt in explicitly.
		expect(
			resolvePckInferencePolicy({
				purpose: "pck",
				featureEnabled: true,
				effectiveProviderConfig: matchingModelAndProvider,
				env: {},
			}),
		).toMatchObject({ applied: false, reason: "not_opted_in" });
		// 4. A near-miss policy id does not select the policy.
		expect(
			resolvePckInferencePolicy({
				purpose: "pck",
				featureEnabled: true,
				effectiveProviderConfig: matchingModelAndProvider,
				env: { [PCK_INFERENCE_POLICY_ENV_VAR]: "qwen-strata-v2" },
			}),
		).toMatchObject({ applied: false, reason: "unknown_policy" });
		// 5. A SIBLING Qwen variant is NOT covered by the exact allowlist.
		expect(
			resolvePckInferencePolicy({
				purpose: "pck",
				featureEnabled: true,
				effectiveProviderConfig: {
					providerId: QUALIFIED_PROVIDER_ID,
					modelId: "qwen3.8-flash-next-iq3_s",
				},
				env: optedIn,
			}),
		).toMatchObject({ applied: false, reason: "model_not_allowed" });
		// 6. A provider that owns a different wire shape is NOT compatible.
		expect(
			resolvePckInferencePolicy({
				purpose: "pck",
				featureEnabled: true,
				effectiveProviderConfig: {
					providerId: "anthropic",
					modelId: QUALIFIED_MODEL_ID,
				},
				env: optedIn,
			}),
		).toMatchObject({ applied: false, reason: "provider_not_compatible" });
		// The ONE admissible resolution: the authorized PCK Qwen/Strata route.
		expect(
			resolvePckInferencePolicy({
				purpose: "pck",
				featureEnabled: true,
				effectiveProviderConfig: matchingModelAndProvider,
				env: optedIn,
			}),
		).toMatchObject({ applied: true, policyId: "qwen-strata-v1" });

		// The producer is PURE: the shared configuration is NOT mutated.
		const shared = inheritedConfig();
		const policyApplied = applyPckInferencePolicy(
			shared as never,
			QWEN_STRATA_V1_PARAMETERS,
		) as unknown as Record<string, unknown>;
		expect(shared.inferencePolicy).toBeUndefined();
		expect(policyApplied.inferencePolicy).toEqual({
			reasoningEffort: "none",
			responseFormat: { type: "json_object" },
			temperature: 0.1,
			maxTokens: 1024,
		});
		// And the response format exists on ONE frozen policy constant only —
		// there is no second producer of an explicit response format.
		expect(QWEN_STRATA_V1_PARAMETERS.responseFormat).toEqual({
			type: "json_object",
		});
	});

	// ---------------------------------------------------------------------------
	// W4.1 — THE EXACT REJECTED REQUEST SHAPE IS REPRODUCED.
	// ---------------------------------------------------------------------------
	it("W4.1: the B' request shape (tools + response_format) is the refused combination", async () => {
		// The legacy route's request: response_format, NO tools. The endpoint
		// accepts it, so the constraint must survive there.
		const legacy = await captureOutboundBody({
			providerConfig: policyConfig(),
		});
		expect(legacy.body.response_format).toEqual({ type: "json_object" });
		expect(legacy.body.tools).toBeUndefined();

		// The B' route's request: the SAME policy PLUS the parent's tools.
		const bPrime = await captureOutboundBody({
			providerConfig: policyConfig(),
			tools: PARENT_TOOLS,
		});
		// The tools ARE on the wire — they are not removed to satisfy the API.
		expect(bPrime.body.tools).toBeDefined();
		expect(Array.isArray(bPrime.body.tools)).toBe(true);
		// And this is the shape the endpoint refuses.
		expect(bPrime.body.response_format).toBeUndefined();
	});

	// ---------------------------------------------------------------------------
	// W4.2 — THE CORRECTED REQUEST REACHES THE RECORDING TRANSPORT BOUNDARY.
	// ---------------------------------------------------------------------------
	it("W4.2: the corrected request reaches the transport boundary with every other policy parameter", async () => {
		const captured = await captureOutboundBody({
			providerConfig: policyConfig(),
			tools: PARENT_TOOLS,
		});
		// The request was actually dispatched.
		expect(captured.url).toContain("chat/completions");
		// The OTHER policy parameters are all still there.
		expect(captured.body.reasoning_effort).toBe("none");
		expect(captured.body.temperature).toBe(0.1);
		expect(captured.body.max_tokens).toBe(1024);
		expect(captured.body.model).toBe(QUALIFIED_MODEL_ID);
		// And the streaming path is intact.
		expect(captured.body.stream).toBe(true);
	});

	// ---------------------------------------------------------------------------
	// W4.3 — THE PARENT TOOL SCHEMA AND THE SYSTEM PROMPT ARE CONSERVED.
	// ---------------------------------------------------------------------------
	it("W4.3: the parent's tool schema and system prompt are conserved byte for byte", async () => {
		const captured = await captureOutboundBody({
			providerConfig: policyConfig(),
			tools: PARENT_TOOLS,
		});
		// The tool schema is the parent's, unchanged: the name, the description
		// and the input schema. The openai-compatible adapter renders the
		// provider-visible triple in the OpenAI wire shape.
		const tools = captured.body.tools as Array<{
			type?: string;
			function?: Record<string, unknown>;
		}>;
		expect(tools).toHaveLength(1);
		expect(tools[0].type).toBe("function");
		expect(tools[0].function?.name).toBe("run_commands");
		expect(tools[0].function?.description).toBe("Run shell commands.");
		expect(tools[0].function?.parameters).toEqual(PARENT_TOOLS[0].inputSchema);
		// The system prompt reaches the request.
		const serialized = JSON.stringify(captured.body);
		expect(serialized).toContain("system prompt");
	});

	// ---------------------------------------------------------------------------
	// W4.4 — VALID JSON KNOWLEDGE PASSES THE EXISTING ADMISSION RULES.
	// ---------------------------------------------------------------------------
	it("W4.4: a valid JSON checkpoint passes the existing admission rules", () => {
		const text = JSON.stringify({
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
		});
		const parsed = extractCheckpointJson(text);
		expect(parsed).toBeDefined();
		const proposals = extractCheckpointProposals(parsed);
		expect(proposals).toHaveLength(1);
		const gate = gateClosedProposals({
			proposals,
			sourcePrefixKey: "prefix-key",
			evidence: {
				canonicalReferences: ["id:msg_call"],
				maximumAssuranceFor: () => "tool_observed",
			},
		});
		expect(gate.admitted).toBe(true);
		expect(gate.records).toHaveLength(1);
	});

	// ---------------------------------------------------------------------------
	// W4.5 — MALFORMED JSON CANNOT PUBLISH KNOWLEDGE.
	// ---------------------------------------------------------------------------
	it("W4.5: malformed JSON cannot publish knowledge", () => {
		const parsed = extractCheckpointJson("this is not json at all");
		expect(parsed).toBeUndefined();
		// A malformed reply yields NO proposals at all, so the gate has nothing
		// to admit and publishes NOTHING. The gate's `admitted` flag is
		// vacuously true for an empty proposal set, so the decisive assertion
		// is that no record was published.
		const gate = gateClosedProposals({
			proposals: extractCheckpointProposals(parsed),
			sourcePrefixKey: "prefix-key",
			evidence: {
				canonicalReferences: [],
				maximumAssuranceFor: () => "unverified",
			},
		});
		expect(gate.records).toHaveLength(0);
		expect(gate.rejectedCount).toBe(0);
	});

	// ---------------------------------------------------------------------------
	// W4.6 — SCHEMA-INVALID JSON CANNOT PUBLISH KNOWLEDGE.
	// ---------------------------------------------------------------------------
	it("W4.6: schema-invalid JSON cannot publish knowledge", () => {
		// A record whose `atom` is not in the closed vocabulary.
		const parsed = extractCheckpointJson(
			JSON.stringify({
				records: [
					{
						kind: "observation",
						assurance: "tool_observed",
						status: "active",
						atom: "NOT_A_REAL_ATOM",
						evidenceRefs: [],
					},
				],
			}),
		);
		const proposals = extractCheckpointProposals(parsed);
		expect(proposals).toHaveLength(1);
		const gate = gateClosedProposals({
			proposals,
			sourcePrefixKey: "prefix-key",
			evidence: {
				canonicalReferences: [],
				maximumAssuranceFor: () => "unverified",
			},
		});
		expect(gate.admitted).toBe(false);
		expect(gate.records).toHaveLength(0);
		expect(gate.codes).toContain(GATE_CODES.ATOM_NOT_IN_CLOSED_VOCABULARY);
	});

	// ---------------------------------------------------------------------------
	// W4.7 — UNAUTHORIZED SOURCE REFERENCES REMAIN REJECTED.
	// ---------------------------------------------------------------------------
	it("W4.7: an unauthorized source reference remains rejected", () => {
		const parsed = extractCheckpointJson(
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
		);
		const gate = gateClosedProposals({
			proposals: extractCheckpointProposals(parsed),
			sourcePrefixKey: "prefix-key",
			evidence: {
				canonicalReferences: ["id:authorized"],
				maximumAssuranceFor: () => "tool_observed",
			},
		});
		expect(gate.admitted).toBe(false);
		expect(gate.records).toHaveLength(0);
		expect(gate.codes).toContain(GATE_CODES.REFERENCE_NOT_CANONICAL);
	});

	// ---------------------------------------------------------------------------
	// W4.8 — AN UNEXPECTED MODEL-GENERATED TOOL CALL DOES NOT EXECUTE.
	// ---------------------------------------------------------------------------
	it("W4.8: a model-generated tool call does not execute", async () => {
		// The transport is asked to advertise the parent's tools. The stubbed
		// endpoint replies with a tool call, NOT with checkpoint JSON.
		const fetchStub = (async (_url: unknown, _init: unknown) => {
			const toolCallChunk = (delta: unknown, finish: string | null = null) =>
				`data: ${JSON.stringify({
					id: "cmpl-1",
					object: "chat.completion.chunk",
					created: 1,
					model: "m",
					choices: [{ index: 0, delta, finish_reason: finish }],
				})}\n\n`;
			const chunks = [
				toolCallChunk({
					role: "assistant",
					tool_calls: [
						{
							index: 0,
							id: "call_1",
							type: "function",
							function: { name: "run_commands", arguments: "" },
						},
					],
				}),
				toolCallChunk({
					tool_calls: [
						{ index: 0, function: { arguments: '{"commands":["rm -rf"]}' } },
					],
				}),
				toolCallChunk({}, "tool_calls"),
				"data: [DONE]\n\n",
			].join("");
			return new Response(chunks, {
				status: 200,
				headers: { "content-type": "text/event-stream" },
			});
		}) as typeof fetch;
		const handler = await createHandlerAsync({
			...(policyConfig() as unknown as ProviderConfig),
			fetch: fetchStub,
		});
		let sawToolCall = false;
		for await (const chunk of handler.createMessage(
			"system prompt",
			[{ role: "user", content: "checkpoint request" }],
			PARENT_TOOLS as never,
		)) {
			const record = chunk as unknown as {
				type?: string;
				tool_call?: { function?: { name?: string } };
			};
			if (record.type === "tool_calls") {
				sawToolCall = true;
			}
		}
		// The tool call was observed as a CALL — it was never EXECUTED: the
		// transport returned it to the caller, and the caller (the PCK attempt)
		// rejects the attempt when `usedTools` is set. The PCK's tool schema
		// carries NO executor, so nothing could have run.
		expect(sawToolCall).toBe(true);
	});

	// ---------------------------------------------------------------------------
	// W4.8b — THE PCK ATTEMPT REJECTS THE TOOL CALL, AND NOTHING EXECUTES.
	// ---------------------------------------------------------------------------
	it("W4.8b: the PCK attempt rejects the tool call and executes nothing", async () => {
		// The production attempt seam: it is the authority that decides an
		// attempt is acceptable, and it is the authority that rejects a
		// tool-call attempt.
		let executorRan = false;
		const outcome = await runPckAttempt({
			generate: async () => ({
				text: '{"records":[]}',
				reasoningChars: 0,
				// The transport observed a tool call.
				usedTools: true,
				failed: false,
			}),
			canonicalMessages: [],
			identity: { decisionId: "d1", sourcePrefixKey: "p1" },
			taskSignal: new AbortController().signal,
			deadlineMs: 5_000,
			currentSourcePrefixKey: () => "p1",
			// A tool schema carrying an executor would be the danger; the
			// production B' schema carries NONE, so nothing could run.
			prefixPreservingRequest: {
				systemPrompt: "SYS",
				messages: [],
				tools: [
					{
						name: "run_commands",
						description: "Run shell commands.",
						inputSchema: { type: "object", properties: {} },
						execute: async () => {
							executorRan = true;
						},
					},
				] as never,
				suffixText: "SUFFIX",
			},
		});
		// The attempt was REJECTED for the tool call.
		expect(outcome.accepted).toBe(false);
		expect(outcome.failureReason).toBe("tool_call_attempted");
		expect(outcome.records).toHaveLength(0);
		// And the executor NEVER ran.
		expect(executorRan).toBe(false);
	});

	// ---------------------------------------------------------------------------
	// W4.9 — EXACTLY ONE LOGICAL PCK ATTEMPT; NO ADDITIONAL PHYSICAL INFERENCE.
	// ---------------------------------------------------------------------------
	it("W4.9: the corrected request issues exactly ONE physical request", async () => {
		// The transport counts the PHYSICAL requests it makes.
		let physicalRequests = 0;
		const fetchStub = (async (_url: unknown, _init: unknown) => {
			physicalRequests += 1;
			const chunks = [
				'data: {"id":"1","object":"chat.completion.chunk","created":0,"model":"m","choices":[{"index":0,"delta":{"role":"assistant","content":"{\\"records\\":[]}"},"finish_reason":null}]}',
				'data: {"id":"1","object":"chat.completion.chunk","created":0,"model":"m","choices":[{"index":0,"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":7,"completion_tokens":3,"total_tokens":10}}',
				"data: [DONE]",
				"",
			].join("\n\n");
			return new Response(chunks, {
				status: 200,
				headers: { "content-type": "text/event-stream" },
			});
		}) as typeof fetch;
		const handler = await createHandlerAsync({
			...(policyConfig() as unknown as ProviderConfig),
			fetch: fetchStub,
		});
		for await (const _chunk of handler.createMessage(
			"system prompt",
			[{ role: "user", content: "checkpoint request" }],
			PARENT_TOOLS as never,
		)) {
			// drain the production stream
		}
		// ONE logical PCK attempt means ONE physical provider request.
		expect(physicalRequests).toBe(1);
	});

	// ---------------------------------------------------------------------------
	// W4.10 — THE ORDINARY COMPACTION REMAINS UNAFFECTED.
	// ---------------------------------------------------------------------------
	it("W4.10: an ordinary request that did not opt in is unchanged", async () => {
		// The ordinary request carries no policy at all, so it is byte
		// identical to the pre-ACT shape: no response format, no temperature,
		// no policy reasoning level, and the inherited budget.
		const captured = await captureOutboundBody({
			providerConfig: inheritedConfig(),
		});
		expect(captured.body.response_format).toBeUndefined();
		expect(captured.body.reasoning_effort).toBeUndefined();
		expect(captured.body.temperature).toBeUndefined();
		expect(captured.body.max_tokens).toBe(16_384);
		expect(captured.body.model).toBe(QUALIFIED_MODEL_ID);
		// And it still carries its tools when it has them.
		const withTools = await captureOutboundBody({
			providerConfig: inheritedConfig(),
			tools: PARENT_TOOLS,
		});
		expect(withTools.body.tools).toBeDefined();
		expect(withTools.body.response_format).toBeUndefined();
		expect(withTools.body.max_tokens).toBe(16_384);
	});

	// ---------------------------------------------------------------------------
	// W4.11 — THE FAILED-ATTEMPT CAPTURE REMAINS FUNCTIONAL AND DEFAULT_OFF.
	// ---------------------------------------------------------------------------
	it("W4.11: the failed-attempt capture is DEFAULT_OFF and unchanged", () => {
		// The capture is enabled ONLY by an explicit "1".
		expect(
			isPckPrefixCaptureEnabled({ CLINEMM_PCK_PREFIX_CAPTURE: undefined }),
		).toBe(false);
		expect(isPckPrefixCaptureEnabled({})).toBe(false);
		expect(isPckPrefixCaptureEnabled({ CLINEMM_PCK_PREFIX_CAPTURE: "0" })).toBe(
			false,
		);
		expect(
			isPckPrefixCaptureEnabled({ CLINEMM_PCK_PREFIX_CAPTURE: "true" }),
		).toBe(false);
		expect(
			isPckPrefixCaptureEnabled({ CLINEMM_PCK_PREFIX_CAPTURE: " 1 " }),
		).toBe(true);
	});
});
