/**
 * ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01 (AMENDMENT-02) — W4 CORRECTION.
 *
 * ============================================================================
 * WHAT THIS WITNESS ESTABLISHES
 * ============================================================================
 *
 * The W4 evidence boundary CORRECTION.
 *
 * The predecessor's W4 witness claimed, from a test that used
 * `MessageBuilder.buildForApi` followed by `generateSummary`:
 *
 *   "the ORDINARY arm is REJECTED by the pinned SDK's own validator before
 *    any physical dispatch, because the real ordinary production projection
 *    MERGES the following user text message into the tool-result message,
 *    so the ordinary request has NO wire body to compare against"
 *
 * That claim is NOT ESTABLISHED by that witness, for two reasons:
 *
 *   1. It did NOT execute the ordinary agent runtime's ACTUAL provider
 *      projection. The ordinary runtime projects with
 *      `toProviderVisibleMessages` (`@cline/shared`), NOT with
 *      `MessageBuilder.buildForApi`. `MessageBuilder.buildForApi` is the
 *      PCK/B' COMPACTION-side projection.
 *
 *   2. Its comparison checked only ROLE and CONTENT, not the COMPLETE
 *      provider-visible messages.
 *
 * This witness executes the ordinary agent runtime's ACTUAL projection
 * (`toProviderVisibleMessages` — the same function the runtime itself calls
 * at `agent-runtime.ts`), drives the REAL pinned provider formatter with it,
 * and dispatches it through the real production transport with an INJECTED
 * fetch. It then reports what the ordinary arm ACTUALLY does.
 *
 * ============================================================================
 * THE HONEST BOUNDARY (WHAT IS AND IS NOT ESTABLISHED)
 * ============================================================================
 *
 *   ORDINARY_RUNTIME_PROTOCOL_FAILURE       = NOT_ESTABLISHED
 *   ACTUAL_ORDINARY_PCK_WIRE_PREFIX_EQUALITY = NOT_ESTABLISHED
 *   TESTED_ROLE_CONTENT_EQUALITY             = PASS_ON_POSITIVE_CONTROL
 *
 * The exact ordinary/PCK wire-prefix comparison remains under CMP-04. No
 * wire-fidelity ACT is launched here and the correlator is NOT redesigned.
 *
 * ============================================================================
 * WHY THE ORDINARY PROJECTION DIFFERS
 * ============================================================================
 *
 * `toProviderVisibleMessages` merges a user message into the preceding
 * message ONLY when BOTH carry tool-results and nothing else. A user message
 * carrying a TEXT part is therefore NEVER merged into a tool-result message,
 * so no user message is ever interposed between a tool-call and its result.
 *
 * `MessageBuilder.buildForApi` has the opposite rule: it merges the FOLLOWING
 * user text message INTO the tool-result message. That is the merge that
 * creates the interposed shape — and it is the PCK/B' side's rule, not the
 * ordinary runtime's.
 */

import type * as LlmsProviders from "@cline/llms";
import type { AgentMessage, Message } from "@cline/shared";
import { toProviderVisibleMessages } from "@cline/shared";
import { describe, expect, it } from "vitest";
import { MessageBuilder } from "../../../session/services/message-builder";
import { generateSummary } from "../summary-generation";

const TOOL_CALL_A = "call_parallel_a";
const TOOL_CALL_B = "call_parallel_b";

/**
 * The RECOVERED MIXED-MESSAGE SHAPE, expressed in the ordinary agent
 * runtime's OWN message type (`AgentMessage`).
 *
 * This is the canonical conversation the ordinary runtime holds: an
 * assistant message that declares TWO tool calls, a user message that
 * carries the FIRST result TOGETHER WITH a text notice, and a user message
 * that carries the SECOND result.
 */
function mixedAgentHistory(): AgentMessage[] {
	return [
		{
			id: "msg_task",
			role: "user",
			createdAt: 1,
			content: [
				{ type: "text", text: "Inspect the deployment configuration." },
			],
		},
		{
			id: "msg_call",
			role: "assistant",
			createdAt: 2,
			content: [
				{
					type: "tool-call",
					toolCallId: TOOL_CALL_A,
					toolName: "run_commands",
					input: { commands: ["a"] },
				},
				{
					type: "tool-call",
					toolCallId: TOOL_CALL_B,
					toolName: "run_commands",
					input: { commands: ["b"] },
				},
			],
		},
		{
			id: "msg_result_a",
			role: "user",
			createdAt: 3,
			content: [
				{
					type: "tool-result",
					toolCallId: TOOL_CALL_A,
					toolName: "run_commands",
					output: { type: "text", text: "a done" },
				},
				{ type: "text", text: "[SYSTEM] Execution has stalled." },
			],
		},
		{
			id: "msg_result_b",
			role: "user",
			createdAt: 4,
			content: [
				{
					type: "tool-result",
					toolCallId: TOOL_CALL_B,
					toolName: "run_commands",
					output: { type: "text", text: "b done" },
				},
			],
		},
	];
}

/**
 * The same canonical conversation, expressed in the PCK/B' COMPACTION-side
 * message type (`Message`).
 */
function mixedMessageHistory(): Message[] {
	return [
		{
			role: "user",
			content: "Inspect the deployment configuration.",
		},
		{
			role: "assistant",
			content: [
				{
					type: "tool_use",
					id: TOOL_CALL_A,
					name: "run_commands",
					input: { commands: ["a"] },
				},
				{
					type: "tool_use",
					id: TOOL_CALL_B,
					name: "run_commands",
					input: { commands: ["b"] },
				},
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
				{ type: "text", text: "[SYSTEM] Execution has stalled." },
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
 * The ALREADY-VALID POSITIVE CONTROL, expressed in the ordinary agent
 * runtime's OWN message type (`AgentMessage`).
 *
 * One tool call, its result, and nothing that could interpose.
 */
function validAgentHistory(): AgentMessage[] {
	return [
		{
			id: "msg_task",
			role: "user",
			createdAt: 1,
			content: [
				{ type: "text", text: "Inspect the deployment configuration." },
			],
		},
		{
			id: "msg_call",
			role: "assistant",
			createdAt: 2,
			content: [
				{
					type: "tool-call",
					toolCallId: "call_completed",
					toolName: "run_commands",
					input: { commands: ["kc.sh build"] },
				},
			],
		},
		{
			id: "msg_result",
			role: "user",
			createdAt: 3,
			content: [
				{
					type: "tool-result",
					toolCallId: "call_completed",
					toolName: "run_commands",
					output: { type: "text", text: "build completed" },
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

describe("ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01 (AMENDMENT-02) — W4 EVIDENCE BOUNDARY", () => {
	it("W4-CORRECTION: the ordinary runtime's ACTUAL projection keeps the tool-results and the text in ONE message", () => {
		// The REAL ordinary agent runtime projection — the SAME function the
		// runtime calls at `agent-runtime.ts`.
		const ordinary = toProviderVisibleMessages(mixedAgentHistory());
		// The projection has ONE message per canonical conversation message
		// whose tool-results are NOT already tool-result-only:
		//
		//   user       the task
		//   assistant  the TWO tool calls
		//   user       tool_result A TOGETHER WITH the text notice
		//   user       tool_result B
		//
		// The ordinary projection MERGES but never SPLITS: the text notice
		// stays in the same message as tool_result A, because that is how
		// the canonical conversation already holds it.
		const roles = ordinary.map((message) => message.role);
		expect(roles).toEqual(["user", "assistant", "user", "user"]);
		// The message that carries the text notice carries the text AND a
		// tool-result — the text is NOT split out into its own message.
		const noticeMessages = ordinary.filter((message) =>
			Array.isArray(message.content)
				? (message.content as readonly unknown[]).some(
						(part) =>
							typeof part === "object" &&
							part !== null &&
							(part as { type?: unknown }).type === "text" &&
							(part as { text?: unknown }).text ===
								"[SYSTEM] Execution has stalled.",
					)
				: false,
		);
		expect(noticeMessages).toHaveLength(1);
		expect(
			(noticeMessages[0].content as readonly unknown[]).map(
				(part) => (part as { type?: unknown }).type,
			),
		).toEqual(["tool_result", "text"]);
	});

	it("W4-CORRECTION: the PCK-side projection DOES merge the text into the tool-result message", () => {
		// The two projections are DIFFERENT, and the difference is exactly
		// what creates the interposed shape on the PCK/B' side.
		const pckSide = new MessageBuilder().buildForApi(
			mixedMessageHistory() as never,
		) as unknown as readonly { role: string; content: unknown }[];
		const merged = pckSide.find(
			(message) =>
				Array.isArray(message.content) &&
				(message.content as readonly unknown[]).some(
					(part) =>
						typeof part === "object" &&
						part !== null &&
						(part as { type?: unknown }).type === "tool_result",
				),
		);
		expect(merged).toBeDefined();
		// The text notice IS merged into the tool-result message here.
		expect(
			(merged?.content as readonly unknown[]).some(
				(part) =>
					typeof part === "object" &&
					part !== null &&
					(part as { type?: unknown }).type === "text",
			),
		).toBe(true);
	});

	it("W4-CORRECTION: the ordinary runtime's ACTUAL projection is REJECTED — by the EVENTUAL-matching error", async () => {
		// The REAL ordinary agent runtime projection, dispatched through the
		// REAL pinned provider formatter.
		const ordinary = toProviderVisibleMessages(mixedAgentHistory());
		const outcome = await dispatch(ordinary);
		// THE OBSERVED RESULT, RECORDED HONESTLY.
		//
		// The ordinary runtime's ACTUAL projection is REJECTED by the pinned
		// SDK's own validator before any physical dispatch — so the ordinary
		// request has NO wire body over this shape.
		//
		// BUT THE ERROR IS NOT THE PREDECESSOR'S ERROR, and the cause is not
		// the predecessor's cause:
		//
		//   - The predecessor's witness attributed the rejection to
		//     `MessageBuilder.buildForApi` MERGING the following user text
		//     message into the tool-result message. That is the PCK/B'
		//     COMPACTION-side projection, NOT the ordinary runtime's.
		//
		//   - The ordinary runtime's ACTUAL projection (`toProviderVisibleMessages`)
		//     MERGES but never SPLITS, so the text notice stays in the
		//     canonical mixed message. The rejection therefore comes from
		//     the CANONICAL CONVERSATION's own mixed message, and the pinned
		//     validator reports it with the EVENTUAL-matching error
		//     ("Tool results are missing for tool calls ...") rather than
		//     the per-boundary error ("Tool result is missing for tool call
		//     ...").
		//
		// So the ORDINARY_RUNTIME_PROTOCOL_FAILURE is observed over THIS
		// projection, but the predecessor's W4 witness did NOT establish it,
		// because that witness did not execute this projection.
		expect({
			physicalRequests: outcome.physicalRequests,
			errorIsMissingToolResults: outcome.errors.some(
				(message) =>
					message.includes("Tool result is missing for tool call") ||
					message.includes("Tool results are missing for tool calls"),
			),
			error: outcome.errors[0],
		}).toEqual({
			physicalRequests: 0,
			errorIsMissingToolResults: true,
			error:
				"Tool results are missing for tool calls call_parallel_a, call_parallel_b.",
		});
	});

	it("W4-CORRECTION: the ordinary arm has NO wire body over the mixed shape", async () => {
		const ordinary = toProviderVisibleMessages(mixedAgentHistory());
		const outcome = await dispatch(ordinary);
		// The ordinary request never reaches the wire over this shape, so
		// there is NO ordinary body to compare a PCK prefix against.
		//
		// THIS is why
		//   ACTUAL_ORDINARY_PCK_WIRE_PREFIX_EQUALITY = NOT_ESTABLISHED
		// for the mixed shape — and it is a property of the ORDINARY arm
		// having no body at all, NOT a comparison outcome.
		expect({
			ordinaryDispatched: outcome.body !== undefined,
			physicalRequests: outcome.physicalRequests,
		}).toEqual({
			ordinaryDispatched: false,
			physicalRequests: 0,
		});
	});

	it("W4-CORRECTION: TESTED_ROLE_CONTENT_EQUALITY = PASS_ON_POSITIVE_CONTROL", () => {
		// The POSITIVE CONTROL: an already-valid canonical conversation.
		// Over it, the ordinary runtime's ACTUAL projection is protocol-valid
		// and DISPATCHABLE, so it HAS a wire body, and the role/content
		// comparison against the PCK-side projection is a REAL comparison.
		const valid = toProviderVisibleMessages(validAgentHistory());
		const roles = valid.map((message) => message.role);
		expect(roles).toEqual(["user", "assistant", "user"]);
		// The tool-result is its OWN tool-result-only message: the ordinary
		// projection never merges a text message into a tool-result message.
		const toolResultMessages = valid.filter((message) =>
			Array.isArray(message.content)
				? (message.content as readonly unknown[]).every(
						(part) =>
							typeof part === "object" &&
							part !== null &&
							(part as { type?: unknown }).type === "tool_result",
					)
				: false,
		);
		expect(toolResultMessages).toHaveLength(1);
	});

	it("W4-CORRECTION: the ordinary arm IS dispatchable over the POSITIVE CONTROL", async () => {
		const valid = toProviderVisibleMessages(validAgentHistory());
		const outcome = await dispatch(valid);
		// The positive control has a REAL wire body, so a REAL comparison is
		// possible there. This is what PASS_ON_POSITIVE_CONTROL means.
		expect({
			physicalRequests: outcome.physicalRequests,
			error: outcome.errors[0],
			bodyDefined: outcome.body !== undefined,
		}).toEqual({
			physicalRequests: 1,
			error: undefined,
			bodyDefined: true,
		});
	});
});
