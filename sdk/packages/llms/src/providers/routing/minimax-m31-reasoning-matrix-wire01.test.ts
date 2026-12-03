/**
 * ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01 — W1 reasoning-selection matrix.
 *
 * PURPOSE
 * -------
 * Qualify the FINAL SERIALIZED MiniMax M3.1 Flash reasoning control for
 * every configuration the UI can express, at the REAL production seam.
 *
 * The seam under test, in order:
 *
 *   1. Registry + capability resolution (REAL registry, REAL MiniMax manifest)
 *   2. Reasoning normalization (REAL production code)
 *   3. Provider-option composition (REAL production code)
 *   4. The REAL `@ai-sdk/anthropic` transport, with a controlled fetch
 *      replacement ONLY at the external network boundary
 *
 * The captured body is the SERIALIZED HTTP body — a request-builder object
 * would NOT be sufficient evidence.
 *
 * The matrix distinguishes FOUR distinct facts, which the ACT requires to
 * never be conflated:
 *
 *   requested effort  — what the caller asked for
 *   resolved effort   — what the capability/normalization layer resolved
 *   serialized effort — what the final HTTP body carries
 *   omitted           — the body carries NO effort field at all
 *
 * OMISSION IS NOT "DISABLED". An omitted effort means the provider applies
 * its own documented default (MiniMax: `max`); it does NOT mean reasoning is
 * off.
 *
 * NO PROMPT TEXT, CREDENTIAL OR REASONING CONTENT IS RETAINED. The capture
 * keeps only the reasoning-relevant keys of the serialized body.
 */
import type {
	AgentMessage,
	GatewayStreamRequest,
	ReasoningEffort,
} from "@cline/shared";
import { describe, expect, it, vi } from "vitest";
import { isUnsupportedReasoningConfigurationError } from "../errors";
import { createGateway } from "../gateway";

const MINIMAX_BASE_URL = "https://api.minimax.io/anthropic/v1";

/** The exact official MiniMax M3.1 API model identifier. */
const EXACT_M31_MODEL_ID = "MiniMax-M3.1-Flash";

/** The documented MiniMax M3.1 Flash effort ladder. */
const EFFORT_LADDER = ["low", "medium", "high", "xhigh", "max"] as const;

const REASONING_BODY_KEYS = [
	"model",
	"thinking",
	"reasoning",
	"reasoning_effort",
	"output_config",
	"effort",
	"max_tokens",
] as const;

/** The sanitized, reasoning-only view of a serialized provider body. */
function reasoningOnly(
	body: Record<string, unknown> | undefined,
): Record<string, unknown> {
	if (!body) {
		return {};
	}
	const result: Record<string, unknown> = {};
	for (const key of REASONING_BODY_KEYS) {
		if (key in body) {
			result[key] = body[key];
		}
	}
	return result;
}

/**
 * A NON-EMPTY assistant turn.
 *
 * The transport retries an all-empty turn (see the empty-response retry in
 * the provider transport), so an empty mock response would add extra HTTP
 * attempts that have nothing to do with the reasoning control under test.
 * A non-empty turn keeps the attempt count equal to the request count.
 */
function anthropicSseResponse(): Response {
	const body = [
		'event: message_start\ndata: {"type":"message_start","message":{"id":"msg_1","type":"message","role":"assistant","model":"MiniMax-M3.1-Flash","content":[],"stop_reason":null,"stop_sequence":null,"usage":{"input_tokens":1,"output_tokens":1}}}\n\n',
		'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"ok"}}\n\n',
		'event: content_block_stop\ndata: {"type":"content_block_stop","index":0}\n\n',
		'event: message_stop\ndata: {"type":"message_stop"}\n\n',
	].join("");
	return new Response(body, {
		headers: { "content-type": "text/event-stream" },
	});
}

function makeFetchMock() {
	const fetchMock = vi.fn(async () => anthropicSseResponse());
	return {
		fetchMock,
		fetch: fetchMock as unknown as typeof fetch,
	};
}

function makeGateway(fetchImpl?: typeof fetch) {
	return createGateway({
		providerConfigs: [
			{
				providerId: "minimax",
				apiKey: "test-key",
				baseUrl: MINIMAX_BASE_URL,
				...(fetchImpl ? { fetch: fetchImpl } : {}),
			},
		],
	});
}

function makeMessages() {
	return [
		{
			id: "user_1",
			role: "user" as const,
			content: [{ type: "text" as const, text: "hi" }],
			createdAt: 1,
		},
	];
}

/**
 * Drive the REAL gateway through the REAL Anthropic-compatible transport and
 * capture the serialized HTTP body.
 */
async function captureGatewayBody(options: {
	modelId?: string;
	reasoning?: GatewayStreamRequest["reasoning"];
	maxTokens?: number;
}): Promise<{
	body: Record<string, unknown> | undefined;
	fetchMock: ReturnType<typeof vi.fn>;
}> {
	const { fetchMock, fetch } = makeFetchMock();
	const gateway = makeGateway(fetch);
	const stream = await gateway.stream({
		providerId: "minimax",
		modelId: options.modelId ?? EXACT_M31_MODEL_ID,
		messages: makeMessages(),
		reasoning: options.reasoning,
		maxTokens: options.maxTokens,
	});
	// The transport happens while the stream is consumed.
	for await (const _event of stream) {
		// drain
	}
	const init = fetchMock.mock.calls.at(-1)?.[1];
	return {
		body:
			typeof init?.body === "string"
				? (JSON.parse(init.body) as Record<string, unknown>)
				: undefined,
		fetchMock,
	};
}

describe("MiniMax M3.1 Flash: reasoning-selection matrix (serialized wire)", () => {
	it("M1: each supported effort is serialized NATIVELY and unmistakenly", async () => {
		for (const effort of EFFORT_LADDER) {
			const { body } = await captureGatewayBody({
				reasoning: { enabled: true, effort: effort as ReasoningEffort },
			});

			// The NATIVE Anthropic-compatible control carries the EXACT effort.
			expect(body?.output_config, `effort=${effort}`).toMatchObject({
				effort,
			});
			// No competing reasoning-effort field may be emitted alongside it.
			expect(body?.reasoning_effort, `effort=${effort}`).toBeUndefined();
			expect(body?.effort, `effort=${effort}`).toBeUndefined();
			expect(body?.reasoning, `effort=${effort}`).toBeUndefined();
			// The exact model spelling survives transport.
			expect(body?.model, `effort=${effort}`).toBe(EXACT_M31_MODEL_ID);
		}
	});

	it("M2: an UNSPECIFIED effort OMITS the control entirely (provider default applies)", async () => {
		const { body } = await captureGatewayBody({ reasoning: undefined });

		// OMITTED — which is NOT the same as "disabled".
		expect(body?.output_config).toBeUndefined();
		expect(body?.reasoning_effort).toBeUndefined();
		expect(body?.effort).toBeUndefined();
		expect(body?.thinking).not.toMatchObject({ type: "disabled" });
	});

	it("M2b: reasoning ENABLED with NO effort resolves to a ladder value (not omission, not disabled)", async () => {
		const { body } = await captureGatewayBody({
			reasoning: { enabled: true },
		});

		// A model that advertises an effort ladder but no "default" affordance
		// receives a RESOLVED ladder value when reasoning is enabled without
		// an explicit effort. For M3.1 that value is "medium".
		//
		// This is deliberately NOT an omission: omitting the effort would let
		// the provider apply its own documented default, which for MiniMax is
		// the MOST expensive setting ("max").
		expect(body?.output_config).toMatchObject({ effort: "medium" });
		// The resolved value must be a value the model actually advertises.
		expect(EFFORT_LADDER).toContain(
			(body?.output_config as { effort: string }).effort,
		);
		expect(body?.thinking).not.toMatchObject({ type: "disabled" });
	});

	it("M3: an explicit None is REJECTED, not silently downgraded to an effort", async () => {
		const { fetchMock, fetch } = makeFetchMock();
		const gateway = makeGateway(fetch);
		const model = gateway.createAgentModel({
			providerId: "minimax",
			modelId: EXACT_M31_MODEL_ID,
		});

		await expect(
			model.stream({
				messages: makeMessages(),
				tools: [],
				options: { reasoning: { enabled: false, effort: "none" } },
			}),
		).rejects.toSatisfy(isUnsupportedReasoningConfigurationError);

		// No request may reach the endpoint with a substituted policy.
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("M4: NO Anthropic-style numeric reasoning-only budget is emitted", async () => {
		const { body } = await captureGatewayBody({
			reasoning: { enabled: true, effort: "low" },
		});

		// No `thinking.budget_tokens`, and no `thinking.type: "enabled"`.
		const thinking = body?.thinking as Record<string, unknown> | undefined;
		expect(thinking?.budget_tokens).toBeUndefined();
		expect(thinking?.type).not.toBe("enabled");
		// The ONLY reasoning control on the body is the native effort.
		expect(reasoningOnly(body)).toMatchObject({
			model: EXACT_M31_MODEL_ID,
			output_config: { effort: "low" },
		});
	});

	it("M5: the effort SURVIVES a successor invocation after a tool result", async () => {
		const { fetchMock, fetch } = makeFetchMock();
		const gateway = makeGateway(fetch);

		const first = await gateway.stream({
			providerId: "minimax",
			modelId: EXACT_M31_MODEL_ID,
			messages: makeMessages(),
			reasoning: { enabled: true, effort: "low" },
		});
		for await (const _event of first) {
			// drain
		}

		// The successor invocation carries the conversation forward (an
		// assistant tool call and its result) and MUST carry the SAME effort.
		const second = await gateway.stream({
			providerId: "minimax",
			modelId: EXACT_M31_MODEL_ID,
			messages: [
				...makeMessages(),
				{
					role: "assistant",
					content: [
						{
							type: "tool-call",
							toolCallId: "call-1",
							toolName: "run_commands",
							input: { commands: ["ls"] },
						},
					],
				} as AgentMessage,
				{
					role: "tool",
					content: [
						{
							type: "tool-result",
							toolCallId: "call-1",
							toolName: "run_commands",
							output: "ok",
						},
					],
				} as AgentMessage,
			],
			reasoning: { enabled: true, effort: "low" },
		});
		for await (const _event of second) {
			// drain
		}

		expect(fetchMock).toHaveBeenCalledTimes(2);
		for (const call of fetchMock.mock.calls) {
			const init = call[1];
			const body =
				typeof init?.body === "string"
					? (JSON.parse(init.body) as Record<string, unknown>)
					: undefined;
			expect(body?.output_config).toMatchObject({ effort: "low" });
		}
	});

	it("M6: the RETRY path re-serializes the SAME effort on every attempt", async () => {
		// An ALL-EMPTY turn makes the transport retry the request. Every
		// attempt of ONE logical request must carry the SAME effort — a
		// retry that dropped or altered the effort would be a silent
		// reasoning-policy change on the retry path.
		const emptySse = [
			'event: message_start\ndata: {"type":"message_start","message":{"id":"msg_1","type":"message","role":"assistant","model":"MiniMax-M3.1-Flash","content":[],"stop_reason":null,"stop_sequence":null,"usage":{"input_tokens":1,"output_tokens":1}}}\n\n',
			'event: message_stop\ndata: {"type":"message_stop"}\n\n',
		].join("");
		const fetchMock = vi.fn(
			async () =>
				new Response(emptySse, {
					headers: { "content-type": "text/event-stream" },
				}),
		);
		const gateway = makeGateway(fetchMock as unknown as typeof fetch);

		const stream = await gateway.stream({
			providerId: "minimax",
			modelId: EXACT_M31_MODEL_ID,
			messages: makeMessages(),
			reasoning: { enabled: true, effort: "low" },
		});
		for await (const _event of stream) {
			// drain
		}

		// The retry actually happened (otherwise this case proves nothing).
		expect(fetchMock.mock.calls.length).toBeGreaterThan(1);
		// EVERY attempt carries the same native effort.
		for (const call of fetchMock.mock.calls) {
			const init = call[1];
			const body =
				typeof init?.body === "string"
					? (JSON.parse(init.body) as Record<string, unknown>)
					: undefined;
			expect(body?.output_config).toMatchObject({ effort: "low" });
		}
	});
});
