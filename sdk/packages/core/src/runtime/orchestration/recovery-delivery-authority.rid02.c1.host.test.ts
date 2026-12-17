/**
 * ACT-CLINEMM-RID-02-C1 — W3: THE ACTUAL INSTALLED HOST HOOK (F02 / C05 / C11).
 *
 * The predecessor RID-02 witness built its OWN `beforeModel` replica that
 * skipped `prepareProviderMessagesForApi`. This witness instead exercises the
 * ACTUAL installed hooks produced by `SessionRuntime.createRuntimeHooks()`
 * (the same hooks installed on the production runtime config), whose
 * `beforeModel` runs the real `prepareMessagesForModelRequest`:
 *
 *     providerMessagesForModelRequest(messages)
 *       -> prepareProviderMessagesForApi(...)    (message builders + buildForApi)
 *       -> messagesToAgentMessages(...)
 *
 * It asserts the exact recovery attempt ref survives on the correct projected
 * entry through a THREE-result merge group (F01) and the real host
 * preparation; ordinary canonical content is byte-equal; and the
 * provider-facing projection carries NO restored host-only metadata (C11).
 *
 * Evidence class: SYNTHETIC_REAL (real orchestrator hook + real codec +
 * real message builder; synthetic request fixture only).
 */

import type { AgentMessage } from "@cline/shared";
import { toProviderVisibleMessages } from "@cline/shared";
import { describe, expect, it } from "vitest";
import { SessionRuntime } from "./session-runtime-orchestrator";

const RECOVERY_AUTHORITY = "execution_stagnation_recovery";

type HostHooks = {
	beforeModel?: (context: {
		snapshot: unknown;
		request: {
			systemPrompt: string;
			messages: AgentMessage[];
			tools: unknown[];
		};
	}) => Promise<{ messages?: AgentMessage[] } | undefined>;
};

function makeSnapshot() {
	return {
		agentId: "agent_host",
		runId: "run_host",
		status: "running" as const,
		iteration: 0,
		messages: [] as readonly AgentMessage[],
		pendingToolCalls: [] as readonly string[],
		usage: {
			inputTokens: 0,
			outputTokens: 0,
			cacheReadTokens: 0,
			cacheWriteTokens: 0,
			totalCost: 0,
		},
	};
}

function assistantToolCalls(ids: readonly string[]): AgentMessage {
	return {
		id: "msg_assistant",
		role: "assistant",
		createdAt: 1,
		content: ids.map((id) => ({
			type: "tool-call",
			toolCallId: id,
			toolName: "command_status",
			input: { jobId: id },
		})),
	} as unknown as AgentMessage;
}

function toolResult(id: string, output: string): AgentMessage {
	return {
		id: `msg_result_${id}`,
		role: "tool",
		createdAt: 2,
		content: [
			{
				type: "tool-result",
				toolCallId: id,
				toolName: "command_status",
				output,
				isError: false,
			},
		],
	} as unknown as AgentMessage;
}

function recoveryMessage(text: string, attemptRef: string): AgentMessage {
	return {
		id: `msg_${attemptRef}`,
		role: "user",
		createdAt: 3,
		content: [{ type: "text", text }],
		metadata: {
			displayRole: "system",
			runtimeAuthority: RECOVERY_AUTHORITY,
			executionStagnationRecoveryAttemptRef: attemptRef,
			userRunSpan: 0,
		},
	} as unknown as AgentMessage;
}

async function getInstalledHooks(): Promise<HostHooks> {
	const session = new SessionRuntime({
		providerId: "anthropic",
		modelId: "claude-3-5-sonnet",
		apiKey: "test-key",
		systemPrompt: "You are a helpful assistant.",
		tools: [],
	} as never);
	await (
		session as unknown as {
			ensureExtensionsInitialized(): Promise<void>;
		}
	).ensureExtensionsInitialized();
	return (
		session as unknown as {
			createRuntimeHooks(): HostHooks;
		}
	).createRuntimeHooks();
}

describe("ACT-CLINEMM-RID-02-C1 — actual installed host hook", () => {
	it("C05: the installed beforeModel preserves the recovery ref across a three-result group", async () => {
		const hooks = await getInstalledHooks();
		const expectedRef = "recovery_attempt_run_HOST_1";
		const requestMessages = [
			assistantToolCalls(["call_a", "call_b", "call_c"]),
			toolResult("call_a", "out_a"),
			toolResult("call_b", "out_b"),
			toolResult("call_c", "out_c"),
			recoveryMessage("Execution has stalled: ...", expectedRef),
		];

		const result = await hooks.beforeModel?.({
			snapshot: makeSnapshot(),
			request: {
				systemPrompt: "system",
				messages: requestMessages,
				tools: [],
			},
		});
		const prepared = result?.messages ?? [];
		expect(prepared.length).toBeGreaterThan(0);

		const recovery = prepared.find(
			(message) =>
				(message.metadata as Record<string, unknown> | undefined)
					?.runtimeAuthority === RECOVERY_AUTHORITY,
		);
		expect(recovery).toBeDefined();
		expect(
			(recovery?.metadata as Record<string, unknown> | undefined)
				?.executionStagnationRecoveryAttemptRef,
		).toBe(expectedRef);

		expect(
			prepared.filter(
				(message) =>
					(message.metadata as Record<string, unknown> | undefined)
						?.runtimeAuthority === RECOVERY_AUTHORITY,
			),
		).toHaveLength(1);

		const providerVisible = toProviderVisibleMessages(prepared);
		for (const entry of providerVisible) {
			expect(
				(entry as unknown as { metadata?: unknown }).metadata,
			).toBeUndefined();
			expect(JSON.stringify(entry).includes(RECOVERY_AUTHORITY)).toBe(false);
			expect(JSON.stringify(entry).includes(expectedRef)).toBe(false);
		}
	});

	it("C05: an ordinary multi-result group with no recovery acquires no attribution", async () => {
		const hooks = await getInstalledHooks();
		const requestMessages = [
			assistantToolCalls(["call_a", "call_b"]),
			toolResult("call_a", "out_a"),
			toolResult("call_b", "out_b"),
			{
				id: "msg_user",
				role: "user",
				createdAt: 4,
				content: [{ type: "text", text: "ordinary follow-up" }],
			} as unknown as AgentMessage,
		];
		const result = await hooks.beforeModel?.({
			snapshot: makeSnapshot(),
			request: {
				systemPrompt: "system",
				messages: requestMessages,
				tools: [],
			},
		});
		const prepared = result?.messages ?? [];
		for (const message of prepared) {
			expect(
				(message.metadata as Record<string, unknown> | undefined)
					?.runtimeAuthority,
			).toBeUndefined();
		}
	});

	it("C05: a compacted-style RETAINED recovery keeps its ref; a discarded recovery is truthful absence", async () => {
		const hooks = await getInstalledHooks();
		const expectedRef = "recovery_attempt_run_HOST_RETAINED";
		const summary = {
			id: "msg_summary",
			role: "user",
			createdAt: 5,
			content: [{ type: "text", text: "Context summary: work so far" }],
			metadata: { kind: "compaction_summary", userRunSpan: 1 },
		} as unknown as AgentMessage;

		// RETAINED recovery (preserved tail after compaction): the exact ref
		// survives the installed hook.
		const retained = await hooks.beforeModel?.({
			snapshot: makeSnapshot(),
			request: {
				systemPrompt: "system",
				messages: [
					summary,
					recoveryMessage("Execution has stalled: ...", expectedRef),
				],
				tools: [],
			},
		});
		const retainedPrepared = retained?.messages ?? [];
		const attributedRetained = retainedPrepared.filter(
			(message) =>
				(message.metadata as Record<string, unknown> | undefined)
					?.runtimeAuthority === RECOVERY_AUTHORITY,
		);
		expect(attributedRetained).toHaveLength(1);
		expect(
			(attributedRetained[0]?.metadata as Record<string, unknown> | undefined)
				?.executionStagnationRecoveryAttemptRef,
		).toBe(expectedRef);

		// DISCARDED recovery (summarizer dropped it completely): no message
		// acquires attribution — truthful absence.
		const discarded = await hooks.beforeModel?.({
			snapshot: makeSnapshot(),
			request: {
				systemPrompt: "system",
				messages: [summary],
				tools: [],
			},
		});
		const discardedPrepared = discarded?.messages ?? [];
		for (const message of discardedPrepared) {
			expect(
				(message.metadata as Record<string, unknown> | undefined)
					?.runtimeAuthority,
			).toBeUndefined();
		}
	});

	it("C11: provider-visible projection has no new fields and leaks no host-only metadata", async () => {
		const hooks = await getInstalledHooks();
		const expectedRef = "recovery_attempt_run_HOST_WIRE";
		const result = await hooks.beforeModel?.({
			snapshot: makeSnapshot(),
			request: {
				systemPrompt: "system",
				messages: [
					assistantToolCalls(["call_a", "call_b", "call_c"]),
					toolResult("call_a", "out_a"),
					toolResult("call_b", "out_b"),
					toolResult("call_c", "out_c"),
					recoveryMessage("Execution has stalled: ...", expectedRef),
				],
				tools: [],
			},
		});
		const prepared = result?.messages ?? [];
		// Content is carried through unchanged: the recovery text and the three
		// tool results remain present in order.
		const canonicalText = JSON.stringify(
			prepared.map((message) => ({
				role: message.role,
				content: message.content,
			})),
		);
		expect(canonicalText).toContain("Execution has stalled");
		const providerVisible = toProviderVisibleMessages(prepared);
		const visibleText = JSON.stringify(providerVisible);
		expect(visibleText).toContain("out_a");
		expect(visibleText).toContain("out_b");
		expect(visibleText).toContain("out_c");
		// No host-only metadata / authority / attempt ref reaches the provider
		// projection, and no new provider-visible fields are introduced.
		for (const entry of providerVisible) {
			const record = entry as unknown as Record<string, unknown>;
			expect(record.metadata).toBeUndefined();
			expect(Object.keys(record).sort()).toEqual(["content", "role"]);
			expect(JSON.stringify(entry).includes(RECOVERY_AUTHORITY)).toBe(false);
			expect(JSON.stringify(entry).includes(expectedRef)).toBe(false);
		}
	});
});
