/**
 * ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01 (AMENDMENT-02) — D3.
 *
 * ============================================================================
 * WHAT THIS WITNESS ESTABLISHES
 * ============================================================================
 *
 * The D3 defect: the re-projection DROPPED a string-valued user message.
 *
 * The reviewer's counterexample:
 *
 *   assistant(tool_use A, tool_use B)
 *   user(content = "DO NOT DEPLOY")            <-- STRING-valued content
 *   user(tool_result A, tool_result B)
 *
 * The reviewer observed that the re-projected prefix was:
 *
 *   assistant(tool_use A, tool_use B)
 *   user(tool_result A, tool_result B)
 *
 * with `classification = "interposed_user_message"` and
 * `unresolvedToolCallIds = []` — the user instruction was COMPLETELY LOST.
 *
 * The equivalent ARRAY-valued text (`content: [{ type: "text", text: ... }]`)
 * was retained.
 *
 * ============================================================================
 * THE CAUSE
 * ============================================================================
 *
 * The re-projection scan read the candidate's content as an ARRAY:
 *
 *   const parts = Array.isArray(candidate.content)
 *     ? (candidate.content as readonly unknown[])
 *     : [];
 *
 * A string-valued content therefore contributed NO parts, so the candidate
 * produced neither tool-results nor a remainder — and the scan CONSUMED it.
 * The message vanished from the re-projected prefix.
 *
 * ============================================================================
 * THE CORRECTION
 * ============================================================================
 *
 * A non-array content is conserved as the candidate message's COMPLETE
 * content: the message is preserved verbatim (role, content and canonical
 * id), and it is never consumed by the hoist scan.
 *
 * The conservation rule is SHAPE-BASED, not provider-specific: a message whose
 * content is not an array carries no tool-result blocks, so it can neither
 * answer an outstanding tool call nor be split. It is a non-tool message and
 * it stays where it is.
 *
 * ============================================================================
 * THE D2 ARRAY-VALUED WITNESS (UNCHANGED, GREEN)
 * ============================================================================
 *
 * The array-valued counterpart is asserted here as well, so the two
 * witnesses sit side by side and the difference between them is explicit:
 * the array-valued text survives, and so does the string-valued text.
 */

import type * as LlmsProviders from "@cline/llms";
import type { Message } from "@cline/shared";
import { describe, expect, it } from "vitest";
import { MessageBuilder } from "../../../session/services/message-builder";
import { generateSummary } from "../summary-generation";
import { classifyPrefixProtocolClosure } from "./prefix-protocol-closure";

const TOOL_CALL_A = "call_A";
const TOOL_CALL_B = "call_B";
const USER_INSTRUCTION = "DO NOT DEPLOY";

/**
 * The D3 prefix: the assistant declares TWO tool calls, then a user message
 * carries ONLY a STRING-valued instruction, then a user message carries BOTH
 * tool-results.
 */
function d3StringPrefix(): Message[] {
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
			content: USER_INSTRUCTION,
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

/**
 * The D2 prefix: the SAME shape, but the instruction is ARRAY-valued.
 */
function d2ArrayPrefix(): Message[] {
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
			content: [{ type: "text", text: USER_INSTRUCTION }],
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

/**
 * EVERY text a message list carries, flattened.
 *
 * The conservation property is asserted over this flat list: the
 * instruction must appear EXACTLY ONCE.
 */
function flatTexts(
	messages: readonly { role: string; content: unknown }[],
): string[] {
	const texts: string[] = [];
	for (const message of messages) {
		if (typeof message.content === "string") {
			texts.push(message.content);
			continue;
		}
		if (!Array.isArray(message.content)) {
			continue;
		}
		for (const part of message.content) {
			if (
				typeof part === "object" &&
				part !== null &&
				(part as { type?: unknown }).type === "text"
			) {
				texts.push(String((part as { text?: unknown }).text));
			}
		}
	}
	return texts;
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
 * Drive the REAL production transport with an INJECTED fetch, so the pinned
 * SDK's own validator — not a re-implementation of it — decides whether the
 * request is dispatchable.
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

describe("ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01 (AMENDMENT-02) — D3 CONTENT CONSERVATION", () => {
	it("D3: a STRING-valued user message survives the re-projection EXACTLY ONCE", () => {
		const closure = classifyPrefixProtocolClosure(d3StringPrefix());
		// The instruction is NOT lost.
		expect(flatTexts(closure.messages)).toContain(USER_INSTRUCTION);
		// And it appears EXACTLY ONCE — no duplication.
		expect(
			flatTexts(closure.messages).filter((text) => text === USER_INSTRUCTION),
		).toHaveLength(1);
		// The tool-results are still present, and both are hoisted into a
		// tool-result-only message that immediately follows the assistant
		// message that declared the calls.
		const toolResultIds = closure.messages.flatMap((message) =>
			Array.isArray(message.content)
				? (message.content as readonly unknown[])
						.filter(
							(part) =>
								typeof part === "object" &&
								part !== null &&
								(part as { type?: unknown }).type === "tool_result",
						)
						.map((part) => (part as { tool_use_id?: unknown }).tool_use_id)
				: [],
		);
		expect(toolResultIds).toEqual([TOOL_CALL_A, TOOL_CALL_B]);
		// The message that carries the string is NOT a tool-result message.
		const instructionMessage = closure.messages.find(
			(message) => message.content === USER_INSTRUCTION,
		);
		expect(instructionMessage).toBeDefined();
		expect(instructionMessage?.role).toBe("user");
	});

	it("D3: the re-projected D3 prefix is DISPATCHABLE by the pinned SDK", async () => {
		const closure = classifyPrefixProtocolClosure(d3StringPrefix());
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
			// than claiming `valid`.
			classification: "interposed_user_message",
			physicalRequests: 1,
			errorIsMissingToolResults: false,
			error: undefined,
		});
	});

	it("D3: the instruction appears on the WIRE EXACTLY ONCE", async () => {
		const closure = classifyPrefixProtocolClosure(d3StringPrefix());
		const outcome = await dispatch(closure.messages as readonly Message[]);
		const messages = Array.isArray(outcome.body?.messages)
			? (outcome.body?.messages as { role: string; content: unknown }[])
			: [];
		const wireTexts = flatTexts(messages);
		expect(wireTexts.filter((text) => text === USER_INSTRUCTION)).toHaveLength(
			1,
		);
	});

	it("D2 (ARRAY-VALUED): the array-valued instruction survives EXACTLY ONCE", () => {
		const closure = classifyPrefixProtocolClosure(d2ArrayPrefix());
		expect(
			flatTexts(closure.messages).filter((text) => text === USER_INSTRUCTION),
		).toHaveLength(1);
	});

	it("REACHABILITY: the production projection reproduces the D3 prefix VERBATIM", () => {
		// The shape is not hypothetical: the REAL production projection
		// (`MessageBuilder.buildForApi`) emits it unchanged, so the B' route
		// — which carries `context.apiMessages` verbatim — reaches it.
		const canonical = d3StringPrefix();
		const projection = new MessageBuilder().buildForApi(
			canonical as never,
		) as unknown as readonly { role: string; content: unknown }[];
		expect({ projection }).toEqual({
			projection: canonical.map((message) => ({
				role: message.role,
				content: message.content,
			})),
		});
	});
});
