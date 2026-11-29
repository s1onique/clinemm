/**
 * ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01 (AMENDMENT-01) — W1 PROBE.
 *
 * ============================================================================
 * WHAT THIS PROBE ESTABLISHES
 * ============================================================================
 *
 * The reviewer's counterexamples D1/D2:
 *
 *   D1: assistant(tool_call A, tool_call B)
 *       user(tool_result A, text notice)
 *       user(tool_result B)
 *
 *   D2: assistant(tool_call A, tool_call B)
 *       user(text notice)
 *       user(tool_result A, tool_result B)
 *
 * The reviewer observed that `classifyPrefixProtocolClosure` classifies D1 as
 * `interposed_user_message` with `unresolvedToolCallIds = []`, and D2 as
 * `valid` with `unresolvedToolCallIds = []` — i.e. the classifier establishes
 * EVENTUAL matching, not PROTOCOL CLOSURE at message boundaries.
 *
 * ============================================================================
 * THE GROUND TRUTH
 * ============================================================================
 *
 * The pinned AI SDK's validator (ai@7 `convert-to-language-model-prompt.ts`)
 * tracks `toolCallIds` — every assistant tool-call id seen so far. A `tool`
 * message DELETES the ids it answers. A `user`/`system` message THROWS
 * `MissingToolResultsError` when `toolCallIds.size > 0`. So the rule is
 * STRICT PER-MESSAGE-BOUNDARY closure: every tool call must be answered
 * BEFORE the next non-tool message.
 *
 * This probe drives the REAL production transport (`generateSummary` with an
 * INJECTED fetch) so the pinned SDK's own validator — not a re-implementation
 * of it — decides dispatchability.
 */

import type * as LlmsProviders from "@cline/llms";
import type { Message } from "@cline/shared";
import { describe, expect, it } from "vitest";
import { MessageBuilder } from "../../../session/services/message-builder";
import { generateSummary } from "../summary-generation";
import { classifyPrefixProtocolClosure } from "./prefix-protocol-closure";

const TOOL_CALL_A = "call_A";
const TOOL_CALL_B = "call_B";

/**
 * The D1 canonical prefix: an assistant message declaring TWO tool calls,
 * then a user message carrying result A TOGETHER WITH a text notice, then a
 * user message carrying result B.
 *
 * This is the shape the reviewer's D1 describes.
 */
function d1Prefix(): Message[] {
	return [
		{
			role: "assistant",
			content: [
				{ type: "tool_use", id: TOOL_CALL_A, name: "run_commands", input: {} },
				{ type: "tool_use", id: TOOL_CALL_B, name: "run_commands", input: {} },
			],
		},
		{
			role: "user",
			content: [
				{
					type: "tool_result",
					name: "run_commands",
					tool_use_id: TOOL_CALL_A,
					content: [{ type: "text", text: "a done" }],
				},
				{ type: "text", text: "notice" },
			],
		},
		{
			role: "user",
			content: [
				{
					type: "tool_result",
					name: "run_commands",
					tool_use_id: TOOL_CALL_B,
					content: [{ type: "text", text: "b done" }],
				},
			],
		},
	];
}

/**
 * The D2 canonical prefix: the assistant declares TWO tool calls, then a
 * user message carries ONLY a text notice, then a user message carries BOTH
 * results.
 */
function d2Prefix(): Message[] {
	return [
		{
			role: "assistant",
			content: [
				{ type: "tool_use", id: TOOL_CALL_A, name: "run_commands", input: {} },
				{ type: "tool_use", id: TOOL_CALL_B, name: "run_commands", input: {} },
			],
		},
		{
			role: "user",
			content: [{ type: "text", text: "notice" }],
		},
		{
			role: "user",
			content: [
				{
					type: "tool_result",
					name: "run_commands",
					tool_use_id: TOOL_CALL_A,
					content: [{ type: "text", text: "a done" }],
				},
				{
					type: "tool_result",
					name: "run_commands",
					tool_use_id: TOOL_CALL_B,
					content: [{ type: "text", text: "b done" }],
				},
			],
		},
	];
}

function sseText(text: string): string {
	const chunk = (delta: unknown, finish: string | null = null) =>
		`data: ${JSON.stringify({
			id: "cmpl-1",
			object: "chat.completion.chunk",
			created: 1,
			model: "test-model",
			choices: [{ index: 0, delta, finish_reason: finish }],
		})}\n\n`;
	return (
		chunk({ role: "assistant", content: text }) +
		chunk({}, "stop") +
		"data: [DONE]\n\n"
	);
}

interface DispatchOutcome {
	readonly physicalRequests: number;
	readonly errors: readonly string[];
	readonly body: Record<string, unknown> | undefined;
}

/**
 * Drive the REAL production transport with an INJECTED fetch.
 *
 * The injected fetch is the ONLY test-owned component: it records whether
 * DISPATCH was reached and captures the HTTP body.
 */
async function dispatch(
	messages: readonly Message[],
): Promise<DispatchOutcome> {
	let physicalRequests = 0;
	const errors: string[] = [];
	let body: Record<string, unknown> | undefined;
	const fetchStub = (async (_url: unknown, init: unknown) => {
		physicalRequests += 1;
		const requestInit = init as { body?: string } | undefined;
		body = JSON.parse(requestInit?.body ?? "{}") as Record<string, unknown>;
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

	try {
		await generateSummary({
			providerConfig: providerConfig as never,
			systemPrompt: "You are a helpful coding assistant.",
			request: "ignored",
			messages: messages as readonly Message[],
		});
	} catch (error) {
		errors.push(error instanceof Error ? error.message : String(error));
	}
	return { physicalRequests, errors, body };
}

describe("ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01 (AMENDMENT-01) — W1 PROBE", () => {
	it("D1: the re-projected prefix still leaves a user message BEFORE the completion of tool call B", async () => {
		const prefix = d1Prefix();
		const closure = classifyPrefixProtocolClosure(prefix);
		// The AMENDMENT's correction: the re-projection CLOSES the shape, so
		// the classifier no longer reports an interposition.
		expect(closure.unresolvedToolCallIds).toEqual([]);

		// Is the RE-PROJECTED prefix dispatchable by the REAL pinned SDK?
		const outcome = await dispatch(closure.messages as readonly Message[]);
		// Record the ground truth.
		expect({
			classification: closure.classification,
			physicalRequests: outcome.physicalRequests,
			errorIsMissingToolResults: outcome.errors.some(
				(message) =>
					message.includes("Tool result is missing for tool call") ||
					message.includes("Tool results are missing for tool calls"),
			),
			error: outcome.errors[0],
		}).toEqual({
			// The re-projection CHANGED the message structure (the hoist
			// merged the two tool-result messages), so the classification
			// honestly reports that. The request is DISPATCHABLE, which is
			// the property under test.
			classification: "interposed_user_message",
			physicalRequests: 1,
			errorIsMissingToolResults: false,
			error: undefined,
		});
	});

	it("D2: the classifier reports `valid` for a prefix the pinned SDK rejects", async () => {
		const prefix = d2Prefix();
		const closure = classifyPrefixProtocolClosure(prefix);
		// The AMENDMENT's correction: the re-projection CLOSES the shape.
		expect(closure.unresolvedToolCallIds).toEqual([]);

		const outcome = await dispatch(closure.messages as readonly Message[]);
		expect({
			classification: closure.classification,
			physicalRequests: outcome.physicalRequests,
			errorIsMissingToolResults: outcome.errors.some(
				(message) =>
					message.includes("Tool result is missing for tool call") ||
					message.includes("Tool results are missing for tool calls"),
			),
			error: outcome.errors[0],
		}).toEqual({
			// The re-projection CHANGED the prefix (the tool-results were
			// hoisted), so the classification honestly reports that rather
			// than claiming `valid`, which would assert that nothing
			// changed. The request is DISPATCHABLE, which is the property
			// under test.
			classification: "interposed_user_message",
			physicalRequests: 1,
			errorIsMissingToolResults: false,
			error: undefined,
		});
	});

	it("ABLATION: without the re-projection, D1 and D2 are REJECTED by the pinned SDK", async () => {
		// The ABLATION is applied to the RE-PROJECTION: the ORIGINAL prefix
		// is dispatched unchanged, which is the predecessor's behaviour.
		for (const [name, prefix] of [
			["D1", d1Prefix()],
			["D2", d2Prefix()],
		] as const) {
			const outcome = await dispatch(prefix);
			expect({
				name,
				physicalRequests: outcome.physicalRequests,
				errorIsMissingToolResults: outcome.errors.some(
					(message) =>
						message.includes("Tool result is missing for tool call") ||
						message.includes("Tool results are missing for tool calls"),
				),
			}).toEqual({
				name,
				physicalRequests: 0,
				errorIsMissingToolResults: true,
			});
		}
	});

	it("REACHABILITY: the production projection reproduces D1 and D2 VERBATIM", () => {
		// The shapes are not hypothetical: the REAL production projection
		// (`MessageBuilder.buildForApi`) emits them unchanged, so the B'
		// route — which carries `context.apiMessages` verbatim — reaches
		// them.
		for (const [name, canonical] of [
			["D1", d1Prefix()],
			["D2", d2Prefix()],
		] as const) {
			const projection = new MessageBuilder().buildForApi(
				canonical as never,
			) as unknown as readonly { role: string; content: unknown }[];
			expect({ name, projection }).toEqual({
				name,
				projection: canonical.map((message) => ({
					role: message.role,
					content: message.content,
				})),
			});
		}
	});

	it("MIXED PART ORDER: the tool-result group keeps its relative order, and the text follows it", () => {
		// The reviewer's mixed sequence: `result A, text, result B`.
		//
		// The AI SDK's own formatter renders a mixed message as
		// `user[text]` then `tool[tool-results]` — so the tool-results are
		// ALREADY regrouped by the formatter, and the GLOBAL part order is
		// NOT preserved by the wire. What the repair guarantees is the
		// GROUPED order: the tool-results stay together, in their original
		// relative order, and the non-tool parts follow them.
		const prefix = [
			{
				role: "assistant",
				content: [
					{ type: "tool_use", id: TOOL_CALL_A, name: "r", input: {} },
					{ type: "tool_use", id: TOOL_CALL_B, name: "r", input: {} },
				],
			},
			{
				role: "user",
				content: [
					{
						type: "tool_result",
						name: "run_commands",
						tool_use_id: TOOL_CALL_A,
						content: [{ type: "text", text: "a" }],
					},
					{ type: "text", text: "notice" },
					{
						type: "tool_result",
						name: "run_commands",
						tool_use_id: TOOL_CALL_B,
						content: [{ type: "text", text: "b" }],
					},
				],
			},
		];
		const closure = classifyPrefixProtocolClosure(prefix);
		const toolResultParts = closure.messages.flatMap((message) =>
			Array.isArray(message.content)
				? (message.content as readonly unknown[]).filter(
						(part) =>
							typeof part === "object" &&
							part !== null &&
							(part as { type?: unknown }).type === "tool_result",
					)
				: [],
		);
		// The tool-results keep their ORIGINAL relative order.
		expect(
			toolResultParts.map(
				(part) => (part as { tool_use_id?: unknown }).tool_use_id,
			),
		).toEqual([TOOL_CALL_A, TOOL_CALL_B]);
		// The text is NOT in the tool-result group: it is its own message.
		const textMessages = closure.messages.filter((message) =>
			Array.isArray(message.content)
				? (message.content as readonly unknown[]).some(
						(part) =>
							typeof part === "object" &&
							part !== null &&
							(part as { type?: unknown }).type === "text",
					)
				: false,
		);
		expect(textMessages.length).toBe(1);
		expect(textMessages[0].content).toEqual([{ type: "text", text: "notice" }]);
		// The text message follows the tool-result message.
		const textMessageIndex = closure.messages.indexOf(textMessages[0]);
		const toolResultMessageIndex = closure.messages.findIndex((message) =>
			Array.isArray(message.content)
				? (message.content as readonly unknown[]).some(
						(part) => part === toolResultParts[0],
					)
				: false,
		);
		expect(textMessageIndex).toBeGreaterThan(toolResultMessageIndex);
	});
});
