/**
 * ACT-CLINEMM-RID-02-C1 — Projection Correspondence and Terminal Conservation.
 *
 * W1 — THE THREE-RESULT GROUP COUNTEREXAMPLE (F01).
 *
 * `toProviderVisibleMessages` (the canonical provider-visible projection) MERGES
 * consecutive tool-result messages into ONE projected user message whose content
 * is the concatenation of the source results in source order. The predecessor
 * `providerMessagesForModelRequest` matched a merge head, advanced its
 * projection cursor ONCE, and then checked each following source tool result
 * against the TAIL of the whole merged message. With three distinct results
 * [T1,T2,T3] the second source result T2 is compared with the tail [T3] and
 * rejected, so the correspondence check FAILS CLOSED and the plain projection
 * (all restored attribution dropped) is returned — including attribution that
 * belongs to an UNRELATED later recovery message.
 *
 * These witnesses assert the canonical group shape FROM THE CANONICAL
 * PROJECTION ITSELF (never a handwritten substitute), derive the expected
 * attempt ref from the ORIGINAL recovery fixture (never from projected output),
 * and assert that ordinary content is byte-equal to the canonical projection.
 *
 * Evidence class: SYNTHETIC_REAL (real codec + real projection; synthetic
 * fixtures only). This is not a live provider incident.
 */

import type { AgentMessage } from "@cline/shared";
import { describe, expect, it } from "vitest";

import {
	agentMessagesToMessages,
	providerMessagesForModelRequest,
} from "../config/agent-message-codec";

const RECOVERY_AUTHORITY = "execution_stagnation_recovery";

/** A plain assistant turn issuing N distinct, ordered tool calls. */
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

/** One distinct tool-result message (role "tool" → projected as user). */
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

/** A genuine runtime-owned recovery instruction with its own attempt ref. */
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

/** The content projection of a message list, with the envelope removed. */
function contentProjection(
	messages: readonly { role: string; content: unknown }[],
): unknown {
	return messages.map((message) => ({
		role: message.role,
		content: message.content,
	}));
}

const THREE_IDS = ["call_a", "call_b", "call_c"] as const;

describe("ACT-CLINEMM-RID-02-C1 — F01 three-result group correspondence", () => {
	it("C01: canonical projection groups three distinct tool results in source order", () => {
		const source = [
			assistantToolCalls(THREE_IDS),
			toolResult("call_a", "out_a"),
			toolResult("call_b", "out_b"),
			toolResult("call_c", "out_c"),
		];
		const canonical = agentMessagesToMessages(source);
		// The canonical projection itself must produce ONE merged user message
		// carrying THREE distinct tool_result blocks in source order. This is
		// the assertion of the actual canonical group shape, not a substitute.
		const merged = canonical.find(
			(message) =>
				message.role === "user" &&
				Array.isArray(message.content) &&
				message.content.every(
					(block) => (block as { type?: unknown }).type === "tool_result",
				),
		);
		expect(merged).toBeDefined();
		const blocks = merged?.content as Array<{
			type: string;
			tool_use_id: string;
		}>;
		expect(blocks).toHaveLength(3);
		expect(blocks.map((block) => block.tool_use_id)).toEqual([
			"call_a",
			"call_b",
			"call_c",
		]);
		expect(canonical).toHaveLength(2);
	});

	it("C01 RED: recovery attribution survives a three-result merge group", () => {
		const expectedRef = "recovery_attempt_run_C1_1";
		const source = [
			assistantToolCalls(THREE_IDS),
			toolResult("call_a", "out_a"),
			toolResult("call_b", "out_b"),
			toolResult("call_c", "out_c"),
			recoveryMessage("Execution has stalled: ...", expectedRef),
		];

		const projected = providerMessagesForModelRequest(source);
		const canonical = agentMessagesToMessages(source);

		// Ordinary canonical content must be EXACTLY preserved.
		expect(contentProjection(projected)).toEqual(contentProjection(canonical));

		// The recovery instruction must be its own projected entry and must
		// carry its OWN verified attempt ref (derived from the fixture).
		const recoveryEntry = projected.find((message) => {
			const metadata = message.metadata as Record<string, unknown> | undefined;
			return metadata?.runtimeAuthority === RECOVERY_AUTHORITY;
		});
		expect(recoveryEntry).toBeDefined();
		expect(
			(recoveryEntry?.metadata as Record<string, unknown> | undefined)
				?.executionStagnationRecoveryAttemptRef,
		).toBe(expectedRef);

		// No unrelated entry may acquire attribution.
		const attributed = projected.filter(
			(message) =>
				(message.metadata as Record<string, unknown> | undefined)
					?.runtimeAuthority === RECOVERY_AUTHORITY,
		);
		expect(attributed).toHaveLength(1);
	});

	it("C01 GREEN: a recovery instruction BEFORE the three-result group keeps its ref", () => {
		const expectedRef = "recovery_attempt_run_C1_2";
		const source = [
			recoveryMessage("Execution has stalled: earlier", expectedRef),
			assistantToolCalls(THREE_IDS),
			toolResult("call_a", "out_a"),
			toolResult("call_b", "out_b"),
			toolResult("call_c", "out_c"),
		];

		const projected = providerMessagesForModelRequest(source);
		const canonical = agentMessagesToMessages(source);

		expect(contentProjection(projected)).toEqual(contentProjection(canonical));
		expect(
			(projected[0]?.metadata as Record<string, unknown> | undefined)
				?.executionStagnationRecoveryAttemptRef,
		).toBe(expectedRef);
	});
});
