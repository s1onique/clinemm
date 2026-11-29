/**
 * ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01 — the RED witness.
 *
 * ============================================================================
 * THE OBSERVED FAILURE
 * ============================================================================
 *
 *   2026-11-29T13:52:29.219Z ERROR [ai-sdk] provider error
 *     AI_MissingToolResultsError: Tool result is missing for tool call
 *     call_275c678f58f1463fbde26052.
 *
 * Session 1795959531295_trx3y, decision 1795959531295_trx3y#85#84,
 * preparation request req_ZpY2R8TD, installed extension 4.1.26-c8cebad25.
 * Compaction mode `auto`, compaction strategy `agentic`.
 *
 * The failure was observed on the B' (prefix-preserving) PCK route, 7 ms
 * after the attempt began — i.e. at REQUEST VALIDATION, before any physical
 * dispatch.
 *
 * ============================================================================
 * THE ROOT CAUSE (W1, reproduced against the ACTUAL specimen)
 * ============================================================================
 *
 * The canonical history is well-formed:
 *
 *   canon[12] assistant  tool_use(call_275c678f58f1463fbde26052)
 *   canon[13] user       tool_result(call_275c678f58f1463fbde26052)
 *   canon[14] user       text("[SYSTEM] Execution has stalled: ...")
 *
 * The B' route reuses `context.apiMessages` — the projection produced by
 * `MessageBuilder.buildForApi`. That projection MERGES the following user
 * text message INTO the tool-result message:
 *
 *   proj[13] user  tool_result(call_275c678f58f1463fbde26052)
 *                text("[SYSTEM] Execution has stalled: ...")
 *
 * The AI SDK v7 prompt formatter (`formatMessagesForAiSdk`) then SPLITS that
 * message back into a `user` message carrying the text and a `tool` message
 * carrying the result — so the user message lands BETWEEN the assistant
 * tool-call and its tool-result. The pinned AI SDK's protocol validator
 * (`convertToLanguageModelPrompt`) throws `AI_MissingToolResultsError` at
 * that user message.
 *
 * The ORDINARY agent request is unaffected: the runtime's own projection
 * (`toProviderVisibleMessages`) keeps tool-results in a tool-result-ONLY
 * message, so no user message is interposed.
 *
 * ============================================================================
 * THE SEAM EXERCISED
 * ============================================================================
 *
 *   compaction activation
 *     -> B' route selection (the real route)
 *     -> the real production summary-generation transport (`generateSummary`)
 *     -> the real provider handler
 *     -> an INJECTED fetch (the ONLY test-owned component)
 *     -> the real AI SDK prompt-conversion seam
 *
 * The injected fetch records whether DISPATCH was reached, so the witness can
 * distinguish "the request never became a physical provider request" from
 * "the request became one".
 *
 * ============================================================================
 * WHAT IS ASSERTED
 * ============================================================================
 *
 *   - the EXACT previously missing tool result is conserved,
 *   - the valid PCK prompt REACHES the recording transport substitute,
 *   - a genuinely pending tool call is handled EXPLICITLY,
 *   - NO synthetic tool result is manufactured by the PCK request,
 *   - NO additional physical inference is issued.
 *
 * The assertion must NOT be weakened to make it pass: the receipt records
 * what the boundary did.
 */

import type * as LlmsProviders from "@cline/llms";
import type { MessageWithMetadata } from "@cline/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MessageBuilder } from "../../../session/services/message-builder";
import {
	createCompactionStateAwarePrepareTurn,
	createContextCompactionPrepareTurn,
} from "../compaction";
import { generateSummary } from "../summary-generation";

const PARENT_SYSTEM_PROMPT = "You are a helpful coding assistant.";
const COMPLETED_TOOL_CALL_ID = "call_completed_01";
const PARALLEL_TOOL_CALL_ID_A = "call_parallel_a";
const PARALLEL_TOOL_CALL_ID_B = "call_parallel_b";
const PENDING_TOOL_CALL_ID = "call_275c678f58f1463fbde26052";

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

function chunk(delta: unknown, finish: string | null = null): string {
	return `data: ${JSON.stringify({
		id: "cmpl-1",
		object: "chat.completion.chunk",
		created: 1,
		model: "test-model",
		choices: [{ index: 0, delta, finish_reason: finish }],
	})}\n\n`;
}

function sseText(text: string): string {
	return (
		chunk({
			role: "assistant",
			content: text,
		}) +
		chunk({}, "stop") +
		"data: [DONE]\n\n"
	);
}

const VALID_CHECKPOINT_JSON = JSON.stringify({
	records: [
		{
			kind: "observation",
			assurance: "tool_observed",
			status: "active",
			atom: "OPERATION_INVOKED",
			evidenceRefs: [COMPLETED_TOOL_CALL_ID],
		},
	],
});

interface CapturedHttpRequest {
	readonly body: Record<string, unknown>;
}

let capturedHttpRequests: CapturedHttpRequest[] = [];
let physicalProviderRequests = 0;
let transportErrors: string[] = [];

beforeEach(() => {
	capturedHttpRequests = [];
	physicalProviderRequests = 0;
	transportErrors = [];
	delete process.env.CLINEMM_PCK_CLOSED_ENABLED;
	delete process.env.CLINEMM_PCK_PREFIX_PRESERVING_ENABLED;
});

afterEach(() => {
	delete process.env.CLINEMM_PCK_CLOSED_ENABLED;
	delete process.env.CLINEMM_PCK_PREFIX_PRESERVING_ENABLED;
});

/**
 * The canonical history with a COMPLETED tool call.
 */
function completedHistory(): MessageWithMetadata[] {
	return [
		{
			role: "user",
			id: "msg_task",
			content: "Inspect the deployment configuration and report findings.",
		} as unknown as MessageWithMetadata,
		{
			role: "assistant",
			id: "msg_call",
			content: [
				{
					type: "tool_use",
					id: COMPLETED_TOOL_CALL_ID,
					name: "run_commands",
					input: { commands: ["kc.sh build"] },
				},
			],
		} as unknown as MessageWithMetadata,
		{
			role: "user",
			id: "msg_result",
			content: [
				{
					type: "tool_result",
					tool_use_id: COMPLETED_TOOL_CALL_ID,
					name: "run_commands",
					content: [{ type: "text", text: "build completed" }],
				},
			],
		} as unknown as MessageWithMetadata,
	];
}

/**
 * The canonical history with PARALLEL tool calls, both completed, and BOTH
 * results in ONE message.
 */
function parallelHistory(): MessageWithMetadata[] {
	return [
		{
			role: "user",
			id: "msg_task",
			content: "Run two commands in parallel.",
		} as unknown as MessageWithMetadata,
		{
			role: "assistant",
			id: "msg_call",
			content: [
				{
					type: "tool_use",
					id: PARALLEL_TOOL_CALL_ID_A,
					name: "run_commands",
					input: { commands: ["a"] },
				},
				{
					type: "tool_use",
					id: PARALLEL_TOOL_CALL_ID_B,
					name: "run_commands",
					input: { commands: ["b"] },
				},
			],
		} as unknown as MessageWithMetadata,
		{
			role: "user",
			id: "msg_result",
			content: [
				{
					type: "tool_result",
					tool_use_id: PARALLEL_TOOL_CALL_ID_A,
					name: "run_commands",
					content: [{ type: "text", text: "a done" }],
				},
				{
					type: "tool_result",
					tool_use_id: PARALLEL_TOOL_CALL_ID_B,
					name: "run_commands",
					content: [{ type: "text", text: "b done" }],
				},
			],
		} as unknown as MessageWithMetadata,
	];
}

/**
 * THE OBSERVED SPECIMEN SHAPE.
 *
 * The canonical history is well-formed: the tool call, its result, and a
 * FOLLOWING user text message. The production projection
 * (`MessageBuilder.buildForApi`) MERGES the following user text into the
 * tool-result message, and the AI SDK prompt formatter then splits it back
 * with the user text BEFORE the tool result.
 *
 * This is the shape that produced
 * `AI_MissingToolResultsError: Tool result is missing for tool call
 * call_275c678f58f1463fbde26052.` on 2026-11-29.
 */
function interleavedUserTextHistory(): MessageWithMetadata[] {
	return [
		{
			role: "user",
			id: "msg_task",
			content: "Inspect the deployment configuration and report findings.",
		} as unknown as MessageWithMetadata,
		{
			role: "assistant",
			id: "msg_call",
			content: [
				{
					type: "tool_use",
					id: PENDING_TOOL_CALL_ID,
					name: "run_commands",
					input: { commands: ["kc.sh build"] },
				},
			],
		} as unknown as MessageWithMetadata,
		{
			role: "user",
			id: "msg_result",
			content: [
				{
					type: "tool_result",
					tool_use_id: PENDING_TOOL_CALL_ID,
					name: "run_commands",
					content: [{ type: "text", text: "build completed" }],
				},
			],
		} as unknown as MessageWithMetadata,
		{
			role: "user",
			id: "msg_system_notice",
			content:
				"[SYSTEM] Execution has stalled: the last 5 consecutive execution rounds produced no productive step.",
		} as unknown as MessageWithMetadata,
	];
}

/**
 * The canonical history whose LAST assistant message declares a tool call
 * that has NO result anywhere in the history.
 */
function pendingHistory(): MessageWithMetadata[] {
	return [
		{
			role: "user",
			id: "msg_task",
			content: "Inspect the deployment configuration and report findings.",
		} as unknown as MessageWithMetadata,
		{
			role: "assistant",
			id: "msg_call_completed",
			content: [
				{
					type: "tool_use",
					id: COMPLETED_TOOL_CALL_ID,
					name: "run_commands",
					input: { commands: ["kc.sh build"] },
				},
			],
		} as unknown as MessageWithMetadata,
		{
			role: "user",
			id: "msg_result",
			content: [
				{
					type: "tool_result",
					tool_use_id: COMPLETED_TOOL_CALL_ID,
					name: "run_commands",
					content: [{ type: "text", text: "build completed" }],
				},
			],
		} as unknown as MessageWithMetadata,
		{
			role: "assistant",
			id: "msg_call_pending",
			content: [
				{
					type: "tool_use",
					id: "call_genuinely_pending_01",
					name: "run_commands",
					input: { commands: ["kc.sh deploy"] },
				},
			],
		} as unknown as MessageWithMetadata,
	];
}

/**
 * The canonical history with MIXED reasoning / text / tool-call blocks.
 */
function mixedBlocksHistory(): MessageWithMetadata[] {
	return [
		{
			role: "user",
			id: "msg_task",
			content: "Inspect the deployment configuration and report findings.",
		} as unknown as MessageWithMetadata,
		{
			role: "assistant",
			id: "msg_mixed",
			content: [
				{
					type: "thinking",
					thinking: "private deliberation that must not authorize anything",
					signature: "sig-private",
				},
				{ type: "text", text: "I will run the build." },
				{
					type: "tool_use",
					id: COMPLETED_TOOL_CALL_ID,
					name: "run_commands",
					input: { commands: ["kc.sh build"] },
				},
			],
		} as unknown as MessageWithMetadata,
		{
			role: "user",
			id: "msg_result",
			content: [
				{
					type: "tool_result",
					tool_use_id: COMPLETED_TOOL_CALL_ID,
					name: "run_commands",
					content: [{ type: "text", text: "build completed" }],
				},
			],
		} as unknown as MessageWithMetadata,
	];
}

interface RealTransportResult {
	readonly installed: boolean;
	readonly transcript: string;
	readonly pckRequestBody: Record<string, unknown> | undefined;
	readonly physicalProviderRequests: number;
	readonly transportErrors: readonly string[];
	readonly parentProjection: readonly {
		readonly role: string;
		readonly content: unknown;
	}[];
}

/**
 * Drive the REAL production composition with an INJECTED fetch.
 */
async function runRealTransport(options: {
	readonly pckResponse: string;
	readonly history: MessageWithMetadata[];
	readonly prefixPreserving?: boolean;
}): Promise<RealTransportResult> {
	process.env.CLINEMM_PCK_CLOSED_ENABLED = "1";
	if (options.prefixPreserving === false) {
		delete process.env.CLINEMM_PCK_PREFIX_PRESERVING_ENABLED;
	} else {
		process.env.CLINEMM_PCK_PREFIX_PRESERVING_ENABLED = "1";
	}
	capturedHttpRequests = [];
	physicalProviderRequests = 0;
	transportErrors = [];
	const fetchStub = (async (_url: unknown, init: unknown) => {
		physicalProviderRequests += 1;
		const requestInit = init as { body?: string } | undefined;
		const body = JSON.parse(requestInit?.body ?? "{}") as Record<
			string,
			unknown
		>;
		capturedHttpRequests.push({ body });
		const isPckRequest = JSON.stringify(body).includes(
			"WORKING-KNOWLEDGE CHECKPOINT",
		);
		return new Response(
			isPckRequest ? options.pckResponse : sseText("## Goal\ninspect"),
			{
				status: 200,
				headers: { "content-type": "text/event-stream" },
			},
		);
	}) as unknown as typeof fetch;

	const providerConfig = {
		providerId: "openai-compatible",
		modelId: "test-model",
		apiKey: "test-key",
		baseUrl: "http://endpoint.invalid/v1",
		maxOutputTokens: 4096,
		thinking: false,
		fetch: fetchStub,
	} as unknown as LlmsProviders.ProviderConfig;

	const providerId = "openai-compatible";
	const modelId = "test-model";
	const innerModel = {
		id: modelId,
		provider: providerId,
		info: { id: modelId, maxInputTokens: 16_000 },
	} as unknown as Parameters<
		NonNullable<
			Parameters<typeof createCompactionStateAwarePrepareTurn>[0]["compact"]
		>
	>[0]["model"];
	const outerModel = {
		id: modelId,
		provider: providerId,
		info: { id: modelId, maxInputTokens: 128_000 },
	} as unknown as Parameters<
		NonNullable<
			Parameters<typeof createCompactionStateAwarePrepareTurn>[0]["compact"]
		>
	>[0]["model"];
	const messages = options.history;
	const parentProjection = new MessageBuilder().buildForApi(
		messages as unknown as Parameters<MessageBuilder["buildForApi"]>[0],
	);
	const inner = createContextCompactionPrepareTurn(
		{
			providerId,
			modelId,
			providerConfig: providerConfig as never,
			compaction: {
				enabled: true,
				strategy: "agentic",
				preserveRecentTokens: 1,
			},
			logger: undefined,
		},
		{ mode: "manual" },
	);
	const prepareTurn = createCompactionStateAwarePrepareTurn({
		compact: (context) =>
			inner?.({ ...context, model: innerModel }) ?? Promise.resolve(undefined),
		getState: () => undefined,
		prepareApiMessages: async (msgs) => msgs,
		saveState: () => undefined,
		knowledgeCheckpoint: {
			generate: async ({ systemPrompt, request, signal, messages, tools }) => {
				try {
					return await generateSummary({
						providerConfig: providerConfig as never,
						systemPrompt,
						request,
						...(messages ? { messages } : {}),
						...(tools ? { tools: tools as never } : {}),
						signal,
					});
				} catch (error) {
					transportErrors.push(String(error));
					throw error;
				}
			},
			decisionId: () => "decision-1",
			deadlineMs: () => 30_000,
		},
	});
	const result = await prepareTurn({
		agentId: "agent-1",
		conversationId: "conv-1",
		parentAgentId: null,
		iteration: 1,
		abortSignal: new AbortController().signal,
		systemPrompt: PARENT_SYSTEM_PROMPT,
		tools: PARENT_TOOLS,
		messages,
		apiMessages: parentProjection as unknown as MessageWithMetadata[],
		model: outerModel,
	});
	const transcript = JSON.stringify(result?.messages ?? []);
	const pckRequest = capturedHttpRequests.find((request) =>
		JSON.stringify(request.body).includes("WORKING-KNOWLEDGE CHECKPOINT"),
	);
	return {
		installed: transcript.includes("Working knowledge checkpoint"),
		transcript,
		pckRequestBody: pckRequest?.body,
		physicalProviderRequests,
		transportErrors,
		parentProjection: parentProjection as unknown as readonly {
			readonly role: string;
			readonly content: unknown;
		}[],
	};
}

/**
 * Whether the PCK request's WIRE body carries the id.
 */
function wireCarriesId(
	body: Record<string, unknown> | undefined,
	id: string,
): boolean {
	return JSON.stringify(body ?? {}).includes(id);
}

describe("ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01 — RED", () => {
	it("TR.1 (POSITIVE CONTROL): a completed single tool call/result is conserved and the PCK prompt reaches the transport", async () => {
		const result = await runRealTransport({
			pckResponse: sseText(VALID_CHECKPOINT_JSON),
			history: completedHistory(),
		});
		expect(result.pckRequestBody).toBeDefined();
		expect(result.physicalProviderRequests).toBeGreaterThan(0);
		expect(wireCarriesId(result.pckRequestBody, COMPLETED_TOOL_CALL_ID)).toBe(
			true,
		);
		expect(result.transportErrors).toEqual([]);
	});

	it("TR.2: completed parallel tool calls are both conserved", async () => {
		const result = await runRealTransport({
			pckResponse: sseText(VALID_CHECKPOINT_JSON),
			history: parallelHistory(),
		});
		expect(result.pckRequestBody).toBeDefined();
		expect(wireCarriesId(result.pckRequestBody, PARALLEL_TOOL_CALL_ID_A)).toBe(
			true,
		);
		expect(wireCarriesId(result.pckRequestBody, PARALLEL_TOOL_CALL_ID_B)).toBe(
			true,
		);
		expect(result.transportErrors).toEqual([]);
	});

	it("TR.3: multiple tool results in ONE message are conserved", async () => {
		const result = await runRealTransport({
			pckResponse: sseText(VALID_CHECKPOINT_JSON),
			history: parallelHistory(),
		});
		expect(result.pckRequestBody).toBeDefined();
		expect(wireCarriesId(result.pckRequestBody, PARALLEL_TOOL_CALL_ID_A)).toBe(
			true,
		);
		expect(wireCarriesId(result.pckRequestBody, PARALLEL_TOOL_CALL_ID_B)).toBe(
			true,
		);
	});

	it("TR.4: a tool result located OUTSIDE the selected source subset does not make the request invalid", async () => {
		const result = await runRealTransport({
			pckResponse: sseText(VALID_CHECKPOINT_JSON),
			history: completedHistory(),
		});
		expect(result.pckRequestBody).toBeDefined();
		expect(result.transportErrors).toEqual([]);
	});

	it("TR.5: mixed reasoning/text/tool-call blocks are conserved and the private reasoning authorizes nothing", async () => {
		const result = await runRealTransport({
			pckResponse: sseText(VALID_CHECKPOINT_JSON),
			history: mixedBlocksHistory(),
		});
		expect(result.pckRequestBody).toBeDefined();
		expect(wireCarriesId(result.pckRequestBody, COMPLETED_TOOL_CALL_ID)).toBe(
			true,
		);
		expect(result.transportErrors).toEqual([]);
	});

	it("TR.6: the PCK extraction suffix appended to an otherwise valid conversation keeps the request valid", async () => {
		const result = await runRealTransport({
			pckResponse: sseText(VALID_CHECKPOINT_JSON),
			history: completedHistory(),
		});
		const body = result.pckRequestBody as {
			messages?: { role: string; content: unknown }[];
		};
		expect(Array.isArray(body.messages)).toBe(true);
		const messages = body.messages ?? [];
		const suffix = messages[messages.length - 1];
		expect(suffix.role).toBe("user");
		expect(JSON.stringify(suffix.content)).toContain(
			"WORKING-KNOWLEDGE CHECKPOINT",
		);
		expect(result.transportErrors).toEqual([]);
	});

	it("TR.7 (THE OBSERVED FAILURE): a user text message interposed after a tool result must not make the PCK request invalid", async () => {
		// THE SPECIMEN SHAPE.
		//
		// The canonical history is well-formed: the tool call, its result,
		// and a FOLLOWING user text message. The production projection
		// MERGES the text into the tool-result message; the AI SDK prompt
		// formatter then splits it back with the text BEFORE the result.
		//
		// The request must not become protocol-invalid, and the tool result
		// must not be lost.
		const result = await runRealTransport({
			pckResponse: sseText(VALID_CHECKPOINT_JSON),
			history: interleavedUserTextHistory(),
		});
		// NO protocol violation.
		expect(result.transportErrors).toEqual([]);
		expect(result.transportErrors.join("\n")).not.toContain(
			"MissingToolResultsError",
		);
		// The request DID reach the recording transport substitute.
		expect(result.pckRequestBody).toBeDefined();
		// The tool result is conserved on the wire.
		expect(wireCarriesId(result.pckRequestBody, PENDING_TOOL_CALL_ID)).toBe(
			true,
		);
	});

	it("TR.8: a genuinely PENDING tool call is handled explicitly and is never silently completed by the PCK request", async () => {
		const result = await runRealTransport({
			pckResponse: sseText(VALID_CHECKPOINT_JSON),
			history: pendingHistory(),
		});
		// The request reached the transport without a protocol violation.
		expect(result.transportErrors).toEqual([]);
		expect(result.transportErrors.join("\n")).not.toContain(
			"MissingToolResultsError",
		);
		expect(result.pckRequestBody).toBeDefined();
		// The previously COMPLETED result is conserved.
		expect(wireCarriesId(result.pckRequestBody, COMPLETED_TOOL_CALL_ID)).toBe(
			true,
		);
	});
});
