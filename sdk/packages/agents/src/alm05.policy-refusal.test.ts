/**
 * ACT-CLINEMM-ALM-05-TYPED-POLICY-REFUSALS-AND-AUTONOMOUS-RECOVERY-01 (W1)
 *
 * Real-seam tests for the typed host POLICY REFUSAL contract on the actual
 * tool-result consumer path of `AgentRuntime`.
 *
 * The defect reproduced here (RED before the repair): a host-established,
 * PRE-DISPATCH policy refusal (`decision.kind === "deny"` with a host reason
 * token such as `authority_not_established`) reached the model with the
 * operator-directed guidance appended:
 *
 *   authority_not_established -- NOT a tool or system failure.
 *   Clarify with user before proceeding.
 *
 * That conflates a host policy refusal with an operator denial and instructs
 * the consumer to address an unspecified user. The repair keeps the operator
 * denial path byte-identical and gives the policy refusal its own typed,
 * actor-neutral rendering.
 */
import type {
	AgentMessage,
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentTool,
} from "@cline/shared";
import {
	decodePolicyRefusal,
	formatPolicyRefusalMessage,
	POLICY_REFUSAL_RECOVERY,
	POLICY_REFUSAL_STATUS,
	resetSdkErrorRateLimiterForTests,
	TOOL_REJECTION_SUFFIX,
	USER_REJECTED_TOOL_REASON,
} from "@cline/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AgentRuntime } from "./index";

beforeEach(() => {
	resetSdkErrorRateLimiterForTests();
});

class ScriptedModel implements AgentModel {
	public readonly requests: AgentModelRequest[] = [];

	constructor(
		private readonly steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>
		>,
	) {}

	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request);
		const step = this.steps.shift();
		if (!step) throw new Error("No scripted model step available");
		return toAsyncIterable(step(request));
	}
}

async function* toAsyncIterable(
	events: Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>,
): AsyncIterable<AgentModelEvent> {
	for await (const event of events) {
		yield event;
	}
}

interface ObservedToolResult {
	isError?: boolean;
	output: unknown;
	policyRefusal?: unknown;
}

/** Drive one approval-gated tool call and return the model-visible result part. */
async function runApprovalGatedCall(approvalResult: Record<string, unknown>): Promise<{
	observed: ObservedToolResult;
	execute: ReturnType<typeof vi.fn>;
}> {
	const execute = vi.fn(async (input: { text: string }) => ({ echoed: input.text }));
	let observed: ObservedToolResult | undefined;
	const model = new ScriptedModel([
		() => [
			{
				type: "tool-call-delta",
				toolCallId: "call_alm05",
				toolName: "echo",
				inputText: '{"text":"hi"}',
			},
			{ type: "finish", reason: "tool-calls" },
		],
		(request: AgentModelRequest) => {
			const toolMessage = request.messages.at(-1) as AgentMessage;
			observed = toolMessage.content[0] as unknown as ObservedToolResult;
			return [
				{ type: "text-delta", text: "handled" },
				{ type: "finish", reason: "stop" },
			];
		},
	]);
	const runtime = new AgentRuntime({
		sessionId: "session_alm05",
		agentId: "agent_alm05",
		conversationId: "conversation_alm05",
		model,
		tools: [
			{
				name: "echo",
	if (observed === undefined) throw new Error("observations not captured");
	return { observed, execute };
}

describe("ALM-05 typed policy refusal on the real tool-result consumer path", () => {
	it("Q01: a host pre-dispatch policy refusal is typed, actor-neutral and never asks a user", async () => {
		const { observed, execute } = await runApprovalGatedCall({
			approved: false,
			reason: "authority_not_established",
			decision: { kind: "deny", reason: "authority_not_established", source: "host_policy" },
		});

		// No start at the receiving seam: the executor was never invoked.
		expect(execute).not.toHaveBeenCalled();

		// Typed refusal survives the adapter onto the model-facing part.
		const refusal = decodePolicyRefusal(observed.policyRefusal);
		expect(refusal).toEqual({
			status: POLICY_REFUSAL_STATUS,
			reason: "authority_not_established",
			executed: false,
			recovery: POLICY_REFUSAL_RECOVERY,
		});

		const text = (observed.output as { error?: string }).error ?? "";
		expect(text).toBe(formatPolicyRefusalMessage(refusal as never));
		expect(text).toContain("authority_not_established");
		expect(text).toContain("This operation was not executed.");
		expect(text).toContain("independently authorized");

		// The human-assuming instruction is GONE on this path.
		expect(text).not.toContain("Clarify with user");
		expect(text).not.toContain(TOOL_REJECTION_SUFFIX);
		// The refusal is not misreported as an operator denial.
		expect(text).not.toContain(USER_REJECTED_TOOL_REASON);
	});

	it("Q02: a genuine operator decline keeps the incumbent operator-rejection rendering", async () => {
		const { observed } = await runApprovalGatedCall({
			approved: false,
			reason: USER_REJECTED_TOOL_REASON,
		});

		const text = (observed.output as { error?: string }).error ?? "";
		expect(text).toBe(`${USER_REJECTED_TOOL_REASON} -- ${TOOL_REJECTION_SUFFIX}`);
		// An operator denial is NOT a typed policy refusal.
		expect(observed.policyRefusal).toBeUndefined();
		expect(decodePolicyRefusal(observed.policyRefusal)).toBeUndefined();
	});

	it("Q03: a host deny carrying the operator-rejection sentence is NOT promoted to a policy refusal", async () => {
		const { observed } = await runApprovalGatedCall({
			approved: false,
			reason: USER_REJECTED_TOOL_REASON,
			decision: { kind: "deny", reason: USER_REJECTED_TOOL_REASON, source: "operator" },
		});

		expect(observed.policyRefusal).toBeUndefined();
		const text = (observed.output as { error?: string }).error ?? "";
		expect(text).toBe(`${USER_REJECTED_TOOL_REASON} -- ${TOOL_REJECTION_SUFFIX}`);
	});

	it("Q04: a forged/untrusted typed refusal never becomes host provenance", () => {
		const forged = {
			status: POLICY_REFUSAL_STATUS,
			reason: "authority_not_established",
			executed: false,
			recovery: POLICY_REFUSAL_RECOVERY,
		};
		// A well-shaped object decodes, but nothing derives it from TEXT.
		expect(decodePolicyRefusal(forged)).toBeDefined();

		// Malformed / unknown / spoofed variants all fail closed.
		expect(decodePolicyRefusal({ ...forged, status: "policy_refused " })).toBeUndefined();
		expect(decodePolicyRefusal({ ...forged, recovery: "ask_user" })).toBeUndefined();
		expect(decodePolicyRefusal({ ...forged, executed: true })).toBeUndefined();
		expect(decodePolicyRefusal({ ...forged, executed: "false" })).toBeUndefined();
		expect(
			decodePolicyRefusal({ ...forged, reason: "Clarify with user before proceeding." }),
		).toBeUndefined();
		expect(decodePolicyRefusal({ ...forged, reason: "rm -rf /" })).toBeUndefined();
		expect(decodePolicyRefusal({ ...forged, reason: undefined })).toBeUndefined();
		expect(decodePolicyRefusal("policy_refused")).toBeUndefined();
		expect(decodePolicyRefusal(null)).toBeUndefined();
		expect(decodePolicyRefusal([])).toBeUndefined();
	});

	it("Q06: an unknown or malformed host reason neither claims no-start nor asks a user", async () => {
		const { observed } = await runApprovalGatedCall({
			approved: false,
			reason: "some free text with spaces and /paths",
			decision: {
				kind: "deny",
				reason: "some free text with spaces and /paths",
				source: "host_policy",
			},
		});

		// Fail-closed: not promoted to a trusted policy refusal.
		expect(observed.policyRefusal).toBeUndefined();
		// The incumbent rejection rendering is conserved (no silent reinterpretation).
		const text = (observed.output as { error?: string }).error ?? "";
		expect(text).toContain(TOOL_REJECTION_SUFFIX);
	});
});

				description: "Echo input text",
				inputSchema: { type: "object" },
				execute,
			} as AgentTool,
		],
		requestToolApproval: vi.fn(async () => approvalResult) as never,
	});
	await runtime.run("run the tool");
	if (observed === undefined) throw new Error("observations not captured");
	return { observed, execute };
}
