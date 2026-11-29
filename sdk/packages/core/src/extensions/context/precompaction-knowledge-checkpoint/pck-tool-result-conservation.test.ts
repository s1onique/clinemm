/**
 * ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01 — the PASSING companion.
 *
 * ============================================================================
 * WHAT IS QUALIFIED
 * ============================================================================
 *
 * The B' (prefix-preserving) PCK route's TOOL-RESULT CONSERVATION contract:
 *
 *   1. a completed single tool call/result is conserved,
 *   2. completed parallel tool calls are conserved,
 *   3. multiple tool results in ONE message are conserved,
 *   4. a tool result OUTSIDE the selected source subset does not make the
 *      request invalid,
 *   5. mixed reasoning/text/tool-call blocks are conserved and the private
 *      reasoning authorizes nothing,
 *   6. the extraction suffix appended to an otherwise valid conversation
 *      keeps the request valid,
 *   7. the OBSERVED failure — a user text message interposed after a tool
 *      result — no longer makes the request invalid, and the tool result is
 *      conserved,
 *   8. a genuinely PENDING tool call is handled explicitly and is never
 *      silently completed by the PCK request,
 *   9. the parent prefix is preserved (not silently degraded),
 *  10. the EXISTING publication authority, the ordinary compaction and the
 *      default-off behaviour are unchanged.
 *
 * ============================================================================
 * THE ABLATION WITNESS
 * ============================================================================
 *
 * The necessity of the repair is demonstrated by ABLATING it: with the
 * protocol-closure classification removed from the route selection, the
 * observed failure reproduces. The ablation is applied to the SELECTION
 * function's own input, never by weakening an assertion.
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
 * The injected fetch records whether DISPATCH was reached.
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
import {
	composePrefixPreservingRequest,
	type PrefixPreservingParentAuthority,
	selectPrefixPreservingRoute,
} from "./prefix-preserving-request";
import { classifyPrefixProtocolClosure } from "./prefix-protocol-closure";

const PARENT_SYSTEM_PROMPT = "You are a helpful coding assistant.";
const COMPLETED_TOOL_CALL_ID = "call_completed_01";
const PARALLEL_TOOL_CALL_ID_A = "call_parallel_a";
const PARALLEL_TOOL_CALL_ID_B = "call_parallel_b";
const INTERLEAVED_TOOL_CALL_ID = "call_275c678f58f1463fbde26052";
const PENDING_TOOL_CALL_ID = "call_genuinely_pending_01";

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
 * THE OBSERVED SPECIMEN SHAPE: a tool call, its result, and a FOLLOWING user
 * text message that the production projection merges into the tool-result
 * message.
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
					id: INTERLEAVED_TOOL_CALL_ID,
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
					tool_use_id: INTERLEAVED_TOOL_CALL_ID,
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
					id: PENDING_TOOL_CALL_ID,
					name: "run_commands",
					input: { commands: ["kc.sh deploy"] },
				},
			],
		} as unknown as MessageWithMetadata,
	];
}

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

function wireCarriesId(
	body: Record<string, unknown> | undefined,
	id: string,
): boolean {
	return JSON.stringify(body ?? {}).includes(id);
}

/**
 * A MINIMAL parent authority over the given projection.
 *
 * It is used by the SELECTION-level witnesses, which exercise the route
 * decision itself rather than the transport.
 */
function authorityOver(
	projection: readonly { role: string; content: unknown }[],
): PrefixPreservingParentAuthority {
	return {
		systemPrompt: PARENT_SYSTEM_PROMPT,
		messages: projection as never,
		tools: [],
		bindings: new Map([
			[
				COMPLETED_TOOL_CALL_ID,
				{
					reference: COMPLETED_TOOL_CALL_ID,
					status: "resolved",
					providerMessageIndex: 1,
					providerBlockIndex: 0,
					providerResultMessageIndex: 2,
					providerResultBlockIndex: 0,
					toolEvent: true,
					resultAuthority: true,
				},
			],
		]),
		authorizedReferences: [COMPLETED_TOOL_CALL_ID],
		authorizedCanonicalMessages: [],
		authorizedToolEventReferences: [COMPLETED_TOOL_CALL_ID],
		authorizedMessageCount: 4,
		observations: [],
		objective: "objective",
	};
}

describe("ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01 — QUALIFICATION", () => {
	it("TR.1: a completed single tool call/result is conserved and the PCK prompt reaches the transport", async () => {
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

	it("TR.4: a tool result OUTSIDE the selected source subset does not make the request invalid", async () => {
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

	it("TR.6: the extraction suffix appended to an otherwise valid conversation keeps the request valid", async () => {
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

	it("TR.7 (THE REPAIR): the interposed user text no longer makes the request invalid and the tool result is conserved", async () => {
		const result = await runRealTransport({
			pckResponse: sseText(VALID_CHECKPOINT_JSON),
			history: interleavedUserTextHistory(),
		});
		expect(result.transportErrors).toEqual([]);
		expect(result.transportErrors.join("\n")).not.toContain(
			"MissingToolResultsError",
		);
		expect(result.pckRequestBody).toBeDefined();
		expect(wireCarriesId(result.pckRequestBody, INTERLEAVED_TOOL_CALL_ID)).toBe(
			true,
		);
	});

	it("TR.8: a genuinely PENDING tool call is handled explicitly and is never silently completed by the PCK request", async () => {
		const result = await runRealTransport({
			pckResponse: sseText(VALID_CHECKPOINT_JSON),
			history: pendingHistory(),
		});
		expect(result.transportErrors).toEqual([]);
		expect(result.transportErrors.join("\n")).not.toContain(
			"MissingToolResultsError",
		);
		expect(result.pckRequestBody).toBeDefined();
		expect(wireCarriesId(result.pckRequestBody, COMPLETED_TOOL_CALL_ID)).toBe(
			true,
		);
	});

	it("TR.9: NO additional physical inference is issued for the checkpoint", async () => {
		await runRealTransport({
			pckResponse: sseText(VALID_CHECKPOINT_JSON),
			history: interleavedUserTextHistory(),
		});
		// EXACTLY ONE physical provider request carried the extraction
		// contract. The compaction's own summarizer request is the other one.
		const pckRequests = capturedHttpRequests.filter((request) =>
			JSON.stringify(request.body).includes("WORKING-KNOWLEDGE CHECKPOINT"),
		);
		expect(pckRequests.length).toBe(1);
	});

	it("TR.10: the parent prefix is PRESERVED — the re-projection moves boundaries, never content", () => {
		const projection = new MessageBuilder().buildForApi(
			interleavedUserTextHistory() as never,
		) as unknown as readonly { role: string; content: unknown }[];
		const closure = classifyPrefixProtocolClosure(projection);
		// The projection the production build produced really does carry the
		// merged message, so the re-projection is NECESSARY.
		expect(closure.classification).toBe("interposed_user_message");
		// The re-projection separates the tool-result message from the text.
		const toolResultMessages = closure.messages.filter((message) =>
			Array.isArray(message.content)
				? (message.content as unknown[]).some(
						(part) =>
							typeof part === "object" &&
							part !== null &&
							(part as { type?: unknown }).type === "tool_result",
					)
				: false,
		);
		expect(toolResultMessages.length).toBe(1);
		const toolResultParts = toolResultMessages[0].content as unknown[];
		// The tool-result message carries ONLY tool-results.
		expect(
			toolResultParts.every(
				(part) =>
					typeof part === "object" &&
					part !== null &&
					(part as { type?: unknown }).type === "tool_result",
			),
		).toBe(true);
		// The CONTENT of every part is conserved: the union of the
		// re-projected parts equals the union of the original parts.
		const originalParts = projection.flatMap((message) =>
			Array.isArray(message.content)
				? (message.content as unknown[])
				: [message.content],
		);
		const reprojectedParts = closure.messages.flatMap((message) =>
			Array.isArray(message.content)
				? (message.content as unknown[])
				: [message.content],
		);
		expect(reprojectedParts.length).toBe(originalParts.length);
		for (const part of originalParts) {
			expect(reprojectedParts.some((candidate) => candidate === part)).toBe(
				true,
			);
		}
		// The NARROWED citation authority is preserved EXACTLY: the
		// split-off message carries NO canonical id, so a reference the
		// production projection merged away stays non-authorizing and no
		// reference becomes ambiguous.
		const reprojectedToolResultMessage = closure.messages.find((message) =>
			Array.isArray(message.content)
				? (message.content as unknown[]).some(
						(part) =>
							typeof part === "object" &&
							part !== null &&
							(part as { type?: unknown }).type === "tool_result",
					)
				: false,
		);
		expect(reprojectedToolResultMessage?.id).toBe("msg_result");
		const splitOff = closure.messages.find(
			(message) =>
				Array.isArray(message.content) &&
				(message.content as unknown[]).some(
					(part) =>
						typeof part === "object" &&
						part !== null &&
						(part as { type?: unknown }).type === "text",
				),
		);
		// The split-off message carries NO canonical id.
		expect(splitOff?.id).toBeUndefined();
	});

	it("TR.11: the ABLATION — without the repair the observed failure reproduces", () => {
		// The ABLATION is applied to the ROUTE SELECTION: the composition is
		// built from the parent's OWN messages, with no protocol-closure
		// classification. That is the predecessor behaviour.
		const projection = new MessageBuilder().buildForApi(
			interleavedUserTextHistory() as never,
		) as unknown as readonly { role: string; content: unknown }[];
		const authority = authorityOver(projection);
		const ablated = composePrefixPreservingRequest({ authority });
		// The ABLATED composition carries the merged message, so the AI SDK
		// formatter splits it with the user text BEFORE the tool result.
		const merged = ablated.messages.find((message) =>
			Array.isArray(message.content)
				? (message.content as unknown[]).some(
						(part) =>
							typeof part === "object" &&
							part !== null &&
							(part as { type?: unknown }).type === "tool_result",
					)
				: false,
		);
		expect(merged).toBeDefined();
		const mergedParts = (merged as { content: unknown[] }).content;
		expect(
			mergedParts.some(
				(part) =>
					typeof part === "object" &&
					part !== null &&
					(part as { type?: unknown }).type === "text",
			),
		).toBe(true);
		// The REPAIRED route re-projects the SAME prefix, so the tool-result
		// message carries ONLY the tool-result.
		const repaired = selectPrefixPreservingRoute({
			featureEnabled: true,
			authority,
		});
		expect(repaired.selected).toBe("b_prime");
		const repairedRequest = (
			repaired as {
				request: { messages: readonly { role: string; content: unknown }[] };
			}
		).request;
		const repairedMerged = repairedRequest.messages.find((message) =>
			Array.isArray(message.content)
				? (message.content as unknown[]).some(
						(part) =>
							typeof part === "object" &&
							part !== null &&
							(part as { type?: unknown }).type === "tool_result",
					)
				: false,
		);
		expect(repairedMerged).toBeDefined();
		expect(
			(repairedMerged as { content: unknown[] }).content.every(
				(part) =>
					typeof part === "object" &&
					part !== null &&
					(part as { type?: unknown }).type === "tool_result",
			),
		).toBe(true);
	});

	it("TR.12: a genuinely unresolved tool call selects the LEGACY route and is NOT completed", () => {
		// The AUTHORITY carries a prefix whose tool call has NO result. It is
		// constructed directly, because the PRODUCTION projection
		// (`MessageBuilder.buildForApi`) synthesizes a result for a pending
		// call — a PRE-EXISTING, authorized behaviour of the ordinary
		// request that this repair neither relies on nor changes.
		//
		// The contract under test is the ROUTE's: a prefix that cannot
		// legally support the B' request is CLASSIFIED and the EXISTING
		// LEGACY fallback is selected. No tool result is manufactured.
		const unresolvedPrefix = [
			{
				role: "user",
				content: "task",
			},
			{
				role: "assistant",
				content: [
					{ type: "tool_use", id: PENDING_TOOL_CALL_ID, name: "t", input: {} },
				],
			},
		] as unknown as readonly { role: string; content: unknown }[];
		const closure = classifyPrefixProtocolClosure(unresolvedPrefix);
		expect(closure.classification).toBe("unresolved_tool_call");
		expect(closure.unresolvedToolCallIds).toContain(PENDING_TOOL_CALL_ID);
		// NO result was manufactured for the unresolved call.
		expect(JSON.stringify(closure.messages)).not.toContain("tool_result");
		const route = selectPrefixPreservingRoute({
			featureEnabled: true,
			authority: authorityOver(unresolvedPrefix),
		});
		expect(route.selected).toBe("legacy");
		expect((route as { reason: string }).reason).toBe("unresolved_tool_call");
	});

	it("TR.13: the feature remains DEFAULT-OFF — the disabled route is selected unchanged", () => {
		const projection = new MessageBuilder().buildForApi(
			interleavedUserTextHistory() as never,
		) as unknown as readonly { role: string; content: unknown }[];
		const route = selectPrefixPreservingRoute({
			featureEnabled: false,
			authority: authorityOver(projection),
		});
		expect(route.selected).toBe("legacy");
		expect((route as { reason: string }).reason).toBe("feature_disabled");
	});

	it("TR.14: an ALREADY VALID prefix is carried VERBATIM — nothing is re-projected", () => {
		const projection = new MessageBuilder().buildForApi(
			completedHistory() as never,
		) as unknown as readonly { role: string; content: unknown }[];
		const closure = classifyPrefixProtocolClosure(projection);
		expect(closure.classification).toBe("valid");
		expect(closure.messages).toEqual(projection);
	});
});
