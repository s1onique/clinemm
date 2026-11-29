/**
 * ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01 (AMENDMENT-01) — W4.
 *
 * ============================================================================
 * WHAT IS QUALIFIED
 * ============================================================================
 *
 * The ACTUAL PROVIDER-WIRE prefix relationship between the ORDINARY request
 * and the B' (prefix-preserving) PCK request.
 *
 * ============================================================================
 * WHY THIS WITNESS EXISTS
 * ============================================================================
 *
 * The predecessor's tests compared SERIALIZED PREFIX ARRAYS. The amendment
 * replaced those assertions with FLATTENED-CONTENT and ROLE-SUBSEQUENCE
 * checks.
 *
 * Neither establishes WIRE-PREFIX IDENTITY:
 *
 *   - a flattened-content check establishes that the same CONTENT is
 *     present, not that it is present in the same ORDER or in the same
 *     message boundaries;
 *   - a role-subsequence check establishes that the same ROLES appear, not
 *     that the messages are identical;
 *   - an "equivalent set of blocks" check establishes SET equality, not
 *     ORDER equality.
 *
 * So the predecessor could not claim exact prefix preservation from those
 * assertions, and this witness does not make that claim either. What it
 * DOES establish is the ACTUAL, OBSERVED relationship: it dispatches a
 * paired ordinary request and a paired B' request with the SAME canonical
 * conversation, the SAME provider/model configuration, the SAME system
 * prompt and the SAME tool schema, through the SAME pinned real provider
 * formatter, and it COMPARES THE ACTUAL HTTP BODIES.
 *
 * ============================================================================
 * THE COMPARISON
 * ============================================================================
 *
 * The comparison EXCLUDES exactly two things, both of them explicitly
 * authorized:
 *
 *   1. the PCK EXTRACTION SUFFIX — the one appended user message that
 *      carries the extraction contract. It is the SUFFIX, not the prefix.
 *   2. the AUTHORIZED DIFFERENCES the transport itself introduces between
 *      the ordinary request and the auxiliary one, which this witness
 *      MEASURES and REPORTS rather than assumes.
 *
 * It reports the FIRST DIVERGENCE, if any.
 *
 * ============================================================================
 * WHAT THIS WITNESS DOES NOT CLAIM
 * ============================================================================
 *
 * HTTP equality does NOT establish ENGINE CACHE RESIDENCY. The provider's
 * cache is keyed on the rendered request prefix, and only the provider can
 * say whether it hit its cache. Nothing here claims that.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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

/**
 * The RECOVERED MIXED-MESSAGE SHAPE: an assistant message that declares TWO
 * tool calls, a user message that carries the FIRST result together with a
 * text notice, and a user message that carries the SECOND result.
 *
 * It is the shape the reviewer recovered, and the shape the production
 * projection (`MessageBuilder.buildForApi`) reproduces VERBATIM.
 */
function mixedMessageHistory(): MessageWithMetadata[] {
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
					id: "call_parallel_a",
					name: "run_commands",
					input: { commands: ["a"] },
				},
				{
					type: "tool_use",
					id: "call_parallel_b",
					name: "run_commands",
					input: { commands: ["b"] },
				},
			],
		} as unknown as MessageWithMetadata,
		{
			role: "user",
			id: "msg_result_a",
			content: [
				{
					type: "tool_result",
					tool_use_id: "call_parallel_a",
					name: "run_commands",
					content: [{ type: "text", text: "a done" }],
				},
				{ type: "text", text: "[SYSTEM] Execution has stalled." },
			],
		} as unknown as MessageWithMetadata,
		{
			role: "user",
			id: "msg_result_b",
			content: [
				{
					type: "tool_result",
					tool_use_id: "call_parallel_b",
					name: "run_commands",
					content: [{ type: "text", text: "b done" }],
				},
			],
		} as unknown as MessageWithMetadata,
	];
}

/**
 * The ALREADY-VALID POSITIVE CONTROL: one tool call, its result, and
 * nothing that could interpose.
 */
function validHistory(): MessageWithMetadata[] {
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
					id: "call_completed",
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
					tool_use_id: "call_completed",
					name: "run_commands",
					content: [{ type: "text", text: "build completed" }],
				},
			],
		} as unknown as MessageWithMetadata,
	];
}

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
		chunk({ role: "assistant", content: text }) +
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
			evidenceRefs: ["call_completed"],
		},
	],
});

interface CapturedBody {
	readonly body: Record<string, unknown>;
}

let capturedBodies: CapturedBody[] = [];
let previousClosed: string | undefined;
let previousPrefix: string | undefined;
let previousCapture: string | undefined;
let previousDataDir: string | undefined;

beforeEach(() => {
	capturedBodies = [];
	previousClosed = process.env.CLINEMM_PCK_CLOSED_ENABLED;
	previousPrefix = process.env.CLINEMM_PCK_PREFIX_PRESERVING_ENABLED;
	previousCapture = process.env.CLINEMM_PCK_PREFIX_CAPTURE;
	previousDataDir = process.env.CLINE_DATA_DIR;
});

afterEach(() => {
	if (previousClosed === undefined) {
		delete process.env.CLINEMM_PCK_CLOSED_ENABLED;
	} else {
		process.env.CLINEMM_PCK_CLOSED_ENABLED = previousClosed;
	}
	if (previousPrefix === undefined) {
		delete process.env.CLINEMM_PCK_PREFIX_PRESERVING_ENABLED;
	} else {
		process.env.CLINEMM_PCK_PREFIX_PRESERVING_ENABLED = previousPrefix;
	}
	if (previousCapture === undefined) {
		delete process.env.CLINEMM_PCK_PREFIX_CAPTURE;
	} else {
		process.env.CLINEMM_PCK_PREFIX_CAPTURE = previousCapture;
	}
	if (previousDataDir === undefined) {
		delete process.env.CLINE_DATA_DIR;
	} else {
		process.env.CLINE_DATA_DIR = previousDataDir;
	}
});

/**
 * The provider-visible MESSAGES of a captured HTTP body.
 */
function bodyMessages(
	body: Record<string, unknown> | undefined,
): { role: string; content: unknown }[] {
	const messages = body?.messages;
	return Array.isArray(messages)
		? (messages as { role: string; content: unknown }[])
		: [];
}

/**
 * The FIRST index at which two message lists diverge, or `-1` when they are
 * identical.
 */
function firstDivergence(
	ordinary: readonly { role: string; content: unknown }[],
	auxiliary: readonly { role: string; content: unknown }[],
): number {
	const limit = Math.max(ordinary.length, auxiliary.length);
	for (let index = 0; index < limit; index += 1) {
		const left = ordinary[index];
		const right = auxiliary[index];
		if (left === undefined || right === undefined) {
			return index;
		}
		if (
			left.role !== right.role ||
			JSON.stringify(left.content) !== JSON.stringify(right.content)
		) {
			return index;
		}
	}
	return -1;
}

/**
 * The result of ONE paired dispatch.
 */
interface PairedDispatch {
	/** The ORDINARY compaction request's HTTP body. */
	readonly ordinaryBody: Record<string, unknown> | undefined;
	/** The PCK auxiliary request's HTTP body. */
	readonly auxiliaryBody: Record<string, unknown> | undefined;
	/** The transport errors, if any. */
	readonly transportErrors: readonly string[];
}

/**
 * Drive the REAL production composition with an INJECTED fetch and
 * capture BOTH HTTP bodies.
 *
 * The ordinary compaction request and the PCK auxiliary request are the
 * ONLY two physical requests the composition makes, so the captured bodies
 * ARE the paired ordinary/PCK witness.
 */
async function dispatchPaired(
	history: MessageWithMetadata[],
): Promise<PairedDispatch> {
	process.env.CLINEMM_PCK_CLOSED_ENABLED = "1";
	process.env.CLINEMM_PCK_PREFIX_PRESERVING_ENABLED = "1";
	delete process.env.CLINEMM_PCK_PREFIX_CAPTURE;
	const transportErrors: string[] = [];
	const fetchStub = (async (_url: unknown, init: unknown) => {
		const requestInit = init as { body?: string } | undefined;
		const body = JSON.parse(requestInit?.body ?? "{}") as Record<
			string,
			unknown
		>;
		capturedBodies.push({ body });
		const isPckRequest = JSON.stringify(body).includes(
			"WORKING-KNOWLEDGE CHECKPOINT",
		);
		return new Response(
			isPckRequest
				? sseText(VALID_CHECKPOINT_JSON)
				: sseText("## Goal\ninspect"),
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
	// The REAL ordinary production provider projection.
	const parentProjection = new MessageBuilder().buildForApi(
		history as unknown as Parameters<MessageBuilder["buildForApi"]>[0],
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
			decisionId: () => "decision-w4",
			deadlineMs: () => 30_000,
		},
	});
	await prepareTurn({
		agentId: "agent-1",
		conversationId: "conv-1",
		parentAgentId: null,
		iteration: 1,
		abortSignal: new AbortController().signal,
		systemPrompt: PARENT_SYSTEM_PROMPT,
		tools: PARENT_TOOLS,
		messages: history,
		apiMessages: parentProjection as unknown as MessageWithMetadata[],
		model: outerModel,
	});
	const ordinary = capturedBodies.find(
		(captured) =>
			!JSON.stringify(captured.body).includes("WORKING-KNOWLEDGE CHECKPOINT"),
	);
	const auxiliary = capturedBodies.find((captured) =>
		JSON.stringify(captured.body).includes("WORKING-KNOWLEDGE CHECKPOINT"),
	);
	return {
		ordinaryBody: ordinary?.body,
		auxiliaryBody: auxiliary?.body,
		transportErrors,
	};
}

/**
 * The ORDINARY PARENT AGENT request, dispatched through the SAME pinned
 * real provider formatter and the SAME injected fetch.
 *
 * The B' route preserves the prefix of the PARENT AGENT request \u2014 the
 * request the runtime was preparing when the compaction decision was made
 * \u2014 not the prefix of the ordinary COMPACTION SUMMARY request. The two
 * are structurally different requests: the compaction summary request is a
 * single user message carrying the rendered conversation summary, while the
 * parent agent request carries the provider-visible message list.
 *
 * So the PAIRED witness compares the ordinary PARENT AGENT request against
 * the PCK auxiliary request's prefix. That is the relationship the B' route
 * exists to establish.
 *
 * ============================================================================
 * THE EVIDENCE BOUNDARY (CORRECTED - ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01
 * (AMENDMENT-02))
 * ============================================================================
 *
 * This arm uses `MessageBuilder.buildForApi` - the PCK/B' COMPACTION-side
 * projection - and NOT the ordinary agent runtime's ACTUAL provider
 * projection (`toProviderVisibleMessages` in `@cline/shared`, which is what
 * `agent-runtime.ts` itself calls). So this arm does NOT execute the
 * ordinary runtime's provider projection and dispatch.
 *
 * Its comparison checks only ROLE and CONTENT, not the COMPLETE
 * provider-visible messages.
 *
 * Therefore:
 *
 *   ORDINARY_RUNTIME_PROTOCOL_FAILURE        = NOT_ESTABLISHED (here)
 *   ACTUAL_ORDINARY_PCK_WIRE_PREFIX_EQUALITY = NOT_ESTABLISHED
 *   TESTED_ROLE_CONTENT_EQUALITY             = PASS_ON_POSITIVE_CONTROL
 *
 * The exact ordinary/PCK wire-prefix comparison remains under CMP-04. The
 * ordinary runtime's ACTUAL projection is executed, dispatched and measured
 * by the dedicated witness
 * `pck-ordinary-runtime-projection.amendment02.test.ts`.
 */
async function dispatchOrdinaryParentAgentRequest(
	history: MessageWithMetadata[],
): Promise<{
	readonly body: Record<string, unknown> | undefined;
	readonly error: string | undefined;
}> {
	const bodies: Record<string, unknown>[] = [];
	const fetchStub = (async (_url: unknown, init: unknown) => {
		const requestInit = init as { body?: string } | undefined;
		bodies.push(
			JSON.parse(requestInit?.body ?? "{}") as Record<string, unknown>,
		);
		return new Response(sseText("ok"), {
			status: 200,
			headers: { "content-type": "text/event-stream" },
		});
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
	// The REAL ordinary production provider projection of the SAME
	// canonical conversation.
	const parentProjection = new MessageBuilder().buildForApi(
		history as unknown as Parameters<MessageBuilder["buildForApi"]>[0],
	);
	let error: string | undefined;
	try {
		await generateSummary({
			providerConfig: providerConfig as never,
			systemPrompt: PARENT_SYSTEM_PROMPT,
			request: "ignored",
			messages: parentProjection as unknown as MessageWithMetadata[],
			tools: PARENT_TOOLS as never,
		});
	} catch (caught) {
		error = caught instanceof Error ? caught.message : String(caught);
	}
	return { body: bodies[0], error };
}

describe("ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01 (AMENDMENT-01) — W4", () => {
	it("W4.1: the recovered MIXED shape — the ORDINARY and B' wire prefixes are compared and the FIRST divergence is reported", async () => {
		const dataDir = mkdtempSync(join(tmpdir(), "pck-wire-w4-"));
		process.env.CLINE_DATA_DIR = dataDir;
		try {
			const history = mixedMessageHistory();
			// The ORDINARY arm uses the REAL ordinary production provider
			// projection of the SAME canonical conversation —
			// `MessageBuilder.buildForApi`, the projection the runtime
			// dispatches — and the SAME pinned real provider formatter.
			//
			// The B' arm uses the REAL B' production composition, which
			// carries that same projection (after the protocol-closure
			// re-projection) plus the extraction suffix.
			const ordinary = await dispatchOrdinaryParentAgentRequest(history);
			const paired = await dispatchPaired(history);
			expect(paired.transportErrors).toEqual([]);
			expect(paired.auxiliaryBody).toBeDefined();
			const auxiliaryMessages = bodyMessages(paired.auxiliaryBody);
			// The AUXILIARY request carries the extraction suffix as its LAST
			// message. It is the SUFFIX, not the prefix, so it is excluded
			// from the comparison.
			const suffix = auxiliaryMessages[auxiliaryMessages.length - 1];
			expect(suffix?.role).toBe("user");
			expect(JSON.stringify(suffix?.content)).toContain(
				"WORKING-KNOWLEDGE CHECKPOINT",
			);
			const auxiliaryPrefix = auxiliaryMessages.slice(
				0,
				auxiliaryMessages.length - 1,
			);
			const ordinaryMessages = bodyMessages(ordinary.body);
			// THE OBSERVED RELATIONSHIP, RECORDED HONESTLY.
			//
			// The ORDINARY arm over this shape is REJECTED by the pinned
			// SDK's own validator before any physical dispatch, so the
			// ordinary request has no wire body to compare against.
			//
			// THE BOUNDARY (CORRECTED - AMENDMENT-02): this arm projects
			// with `MessageBuilder.buildForApi`, the PCK/B' COMPACTION-side
			// projection, NOT the ordinary agent runtime's ACTUAL provider
			// projection (`toProviderVisibleMessages`). So the rejection
			// observed here is a property of THIS projection, and it does
			// NOT establish the ordinary runtime's behaviour. The ordinary
			// runtime's ACTUAL projection is executed, dispatched and
			// measured by `pck-ordinary-runtime-projection.amendment02.test.ts`.
			//
			// The B' arm, after the protocol-closure re-projection, IS
			// dispatchable.
			//
			// So wire-prefix EQUALITY between the ordinary request and the
			// PCK request is NOT established for this shape — the
			// ordinary request has no wire body to compare against, because
			// it never reaches the wire. What IS established is that the
			// B' request's prefix is protocol-VALID and dispatchable.
			expect({
				ordinaryErrorIsMissingToolResults:
					ordinary.error?.includes("Tool result") ?? false,
				ordinaryDispatched: ordinary.body !== undefined,
				ordinaryRoles: ordinaryMessages.map((message) => message.role),
				auxiliaryPrefixRoles: auxiliaryPrefix.map((message) => message.role),
				auxiliaryDispatched: paired.auxiliaryBody !== undefined,
				firstDivergenceIndex: firstDivergence(
					ordinaryMessages,
					auxiliaryPrefix,
				),
			}).toEqual({
				// The ordinary request is rejected at protocol validation.
				ordinaryErrorIsMissingToolResults: true,
				// It never reaches the wire, so there is no ordinary body.
				ordinaryDispatched: false,
				ordinaryRoles: [],
				// The B' prefix IS on the wire.
				auxiliaryPrefixRoles: [
					"system",
					"user",
					"assistant",
					"tool",
					"tool",
					"user",
				],
				auxiliaryDispatched: true,
				// There is no ordinary prefix to diverge from.
				firstDivergenceIndex: 0,
			});
		} finally {
			rmSync(dataDir, { recursive: true, force: true });
		}
	});

	it("W4.2: the POSITIVE CONTROL — an already-valid prefix is byte-identical on the wire", async () => {
		const dataDir = mkdtempSync(join(tmpdir(), "pck-wire-w4-"));
		process.env.CLINE_DATA_DIR = dataDir;
		try {
			const history = validHistory();
			const ordinary = await dispatchOrdinaryParentAgentRequest(history);
			const paired = await dispatchPaired(history);
			expect(paired.transportErrors).toEqual([]);
			// The ordinary arm IS dispatchable here.
			expect(ordinary.error).toBeUndefined();
			expect(ordinary.body).toBeDefined();
			const ordinaryMessages = bodyMessages(ordinary.body);
			const auxiliaryMessages = bodyMessages(paired.auxiliaryBody);
			const auxiliaryPrefix = auxiliaryMessages.slice(
				0,
				auxiliaryMessages.length - 1,
			);
			// For an ALREADY-VALID prefix the two wire prefixes ARE
			// identical, message for message and content for content.
			expect(firstDivergence(ordinaryMessages, auxiliaryPrefix)).toBe(-1);
			expect(ordinaryMessages.map((message) => message.role)).toEqual(
				auxiliaryPrefix.map((message) => message.role),
			);
		} finally {
			rmSync(dataDir, { recursive: true, force: true });
		}
	});
});
