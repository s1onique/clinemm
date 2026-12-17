/**
 * ACT-CLINEMM-RID-02-C1 — Mandatory qualification matrix (codec-level).
 *
 * C02 — valid groups of size 1/2/3/4/N, ordered consumption, recovery before
 *       and after a group, two disjoint groups, multi-block results.
 * C03 — identical/repeated result content, distinct ids, repeated recovery
 *       text with distinct refs: no accidental transfer/duplication/reorder.
 * C04 — reachable malformed/ambiguous inputs remain fail-closed; no fabricated
 *       attribution; ordinary canonical content unchanged.
 * C06 — narrow metadata scope (F04): only the exact validated recovery
 *       authority + valid attempt ref survives; stale refs stay stale.
 *
 * The canonical group shape is ALWAYS derived from the canonical projection
 * (`agentMessagesToMessages` -> `toProviderVisibleMessages`) itself, never from
 * a handwritten substitute. Expected refs come from the ORIGINAL fixture.
 *
 * Evidence class: SYNTHETIC_REAL (real codec + real canonical projection;
 * synthetic fixtures only).
 */

import type { AgentMessage } from "@cline/shared";
import { describe, expect, it } from "vitest";

import {
	agentMessagesToMessages,
	providerMessagesForModelRequest,
} from "../config/agent-message-codec";

const RECOVERY_AUTHORITY = "execution_stagnation_recovery";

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

function userToolResult(
	id: string,
	output: string,
	metadata?: Record<string, unknown>,
): AgentMessage {
	return {
		id: `msg_user_result_${id}`,
		role: "user",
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
		...(metadata ? { metadata } : {}),
	} as unknown as AgentMessage;
}

function userText(
	text: string,
	id: string,
	metadata?: Record<string, unknown>,
): AgentMessage {
	return {
		id,
		role: "user",
		createdAt: 4,
		content: [{ type: "text", text }],
		...(metadata ? { metadata } : {}),
	} as unknown as AgentMessage;
}

function recoveryMessage(
	text: string,
	attemptRef: string,
	extra: Record<string, unknown> = {},
): AgentMessage {
	return userText(text, `msg_${attemptRef}`, {
		displayRole: "system",
		runtimeAuthority: RECOVERY_AUTHORITY,
		executionStagnationRecoveryAttemptRef: attemptRef,
		userRunSpan: 0,
		...extra,
	});
}

function contentProjection(
	messages: readonly { role: string; content: unknown }[],
): unknown {
	return messages.map((message) => ({
		role: message.role,
		content: message.content,
	}));
}

function metadataOf(message: unknown): Record<string, unknown> | undefined {
	return (message as { metadata?: Record<string, unknown> })?.metadata;
}

function attributedEntries(
	messages: readonly { metadata?: unknown }[],
): Array<{ ref: unknown }> {
	return messages
		.map((message) => metadataOf(message))
		.filter(
			(metadata): metadata is Record<string, unknown> =>
				metadata?.runtimeAuthority === RECOVERY_AUTHORITY,
		)
		.map((metadata) => ({
			ref: metadata.executionStagnationRecoveryAttemptRef,
		}));
}

/** Canonical merged tool-result ids in order, or [] when none merged. */
function canonicalToolResultBlocks(
	canonical: readonly { role: string; content: unknown }[],
): string[] {
	const ids: string[] = [];
	for (const message of canonical) {
		if (
			message.role === "user" &&
			Array.isArray(message.content) &&
			message.content.length > 0 &&
			message.content.every(
				(block) => (block as { type?: unknown }).type === "tool_result",
			)
		) {
			for (const block of message.content) {
				ids.push((block as { tool_use_id: string }).tool_use_id);
			}
		}
	}
	return ids;
}

describe("C02 — valid merge groups are consumed in source order", () => {
	describe.each([1, 2, 3, 4, 8])("group size %i", (size) => {
		it(`C02: a ${size}-result group keeps ordinary content and the recovery ref`, () => {
			const ids = Array.from({ length: size }, (_, index) => `call_${index}`);
			const expectedRef = `recovery_attempt_run_C02_SIZE_${size}`;
			const source = [
				assistantToolCalls(ids),
				...ids.map((id, index) => toolResult(id, `out_${index}`)),
				recoveryMessage("Execution has stalled: ...", expectedRef),
			];

			const canonical = agentMessagesToMessages(source);
			expect(canonicalToolResultBlocks(canonical)).toEqual(ids);

			const projected = providerMessagesForModelRequest(source);
			expect(contentProjection(projected)).toEqual(
				contentProjection(canonical),
			);
			expect(attributedEntries(projected)).toEqual([{ ref: expectedRef }]);
			expect(
				metadataOf(projected[projected.length - 1])
					?.executionStagnationRecoveryAttemptRef,
			).toBe(expectedRef);
		});

		it(`C02: a recovery BEFORE a ${size}-result group keeps its ref`, () => {
			const ids = Array.from({ length: size }, (_, index) => `call_${index}`);
			const expectedRef = `recovery_attempt_run_C02_BEFORE_${size}`;
			const source = [
				recoveryMessage("Execution has stalled: earlier", expectedRef),
				assistantToolCalls(ids),
				...ids.map((id, index) => toolResult(id, `out_${index}`)),
			];

			const canonical = agentMessagesToMessages(source);
			const projected = providerMessagesForModelRequest(source);
			expect(contentProjection(projected)).toEqual(
				contentProjection(canonical),
			);
			expect(attributedEntries(projected)).toEqual([{ ref: expectedRef }]);
			expect(
				metadataOf(projected[0])?.executionStagnationRecoveryAttemptRef,
			).toBe(expectedRef);
		});
	});

	it("C02: two disjoint tool-result groups both keep the recovery ref", () => {
		const expectedRef = "recovery_attempt_run_C02_DISJOINT";
		const source = [
			assistantToolCalls(["call_a"]),
			toolResult("call_a", "out_a"),
			assistantToolCalls(["call_b", "call_c", "call_d"]),
			toolResult("call_b", "out_b"),
			toolResult("call_c", "out_c"),
			toolResult("call_d", "out_d"),
			recoveryMessage("Execution has stalled: ...", expectedRef),
		];

		const canonical = agentMessagesToMessages(source);
		expect(canonicalToolResultBlocks(canonical)).toEqual([
			"call_a",
			"call_b",
			"call_c",
			"call_d",
		]);
		const groupSizes = canonical
			.filter(
				(message) =>
					message.role === "user" &&
					Array.isArray(message.content) &&
					message.content.every(
						(block) => (block as { type?: unknown }).type === "tool_result",
					),
			)
			.map((message) => (message.content as unknown[]).length);
		expect(groupSizes).toEqual([1, 3]);

		const projected = providerMessagesForModelRequest(source);
		expect(contentProjection(projected)).toEqual(contentProjection(canonical));
		expect(attributedEntries(projected)).toEqual([{ ref: expectedRef }]);
	});

	it("C02: a multi-block tool-result message is consumed block-by-block", () => {
		const expectedRef = "recovery_attempt_run_C02_MULTIBLOCK";
		const multiBlockResult = {
			id: "msg_multi",
			role: "tool",
			createdAt: 2,
			content: [
				{
					type: "tool-result",
					toolCallId: "call_a",
					toolName: "command_status",
					output: "out_a",
					isError: false,
				},
				{
					type: "tool-result",
					toolCallId: "call_b",
					toolName: "command_status",
					output: "out_b",
					isError: false,
				},
			],
		} as unknown as AgentMessage;
		const source = [
			assistantToolCalls(["call_a", "call_b"]),
			multiBlockResult,
			recoveryMessage("Execution has stalled: ...", expectedRef),
		];

		const canonical = agentMessagesToMessages(source);
		expect(canonicalToolResultBlocks(canonical)).toEqual(["call_a", "call_b"]);

		const projected = providerMessagesForModelRequest(source);
		expect(contentProjection(projected)).toEqual(contentProjection(canonical));
		expect(attributedEntries(projected)).toEqual([{ ref: expectedRef }]);
	});
});

describe("C03 — identical content keeps distinct identity", () => {
	it("C03: repeated identical tool-result output keeps distinct ids/order", () => {
		const expectedRef = "recovery_attempt_run_C03_RESULTS";
		const source = [
			assistantToolCalls(["call_a", "call_b", "call_c"]),
			toolResult("call_a", "same-output"),
			toolResult("call_b", "same-output"),
			toolResult("call_c", "same-output"),
			recoveryMessage("Execution has stalled: ...", expectedRef),
		];

		const canonical = agentMessagesToMessages(source);
		expect(canonicalToolResultBlocks(canonical)).toEqual([
			"call_a",
			"call_b",
			"call_c",
		]);

		const projected = providerMessagesForModelRequest(source);
		expect(contentProjection(projected)).toEqual(contentProjection(canonical));
		expect(attributedEntries(projected)).toEqual([{ ref: expectedRef }]);
	});

	it("C03: repeated recovery TEXT with distinct refs keeps each ref", () => {
		const text = "Execution has stalled: same text";
		const source = [
			recoveryMessage(text, "recovery_attempt_run_C03_A"),
			userText("intervening prompt", "msg_intervening"),
			recoveryMessage(text, "recovery_attempt_run_C03_B"),
		];

		const projected = providerMessagesForModelRequest(source);
		expect(projected).toHaveLength(3);
		expect(
			metadataOf(projected[0])?.executionStagnationRecoveryAttemptRef,
		).toBe("recovery_attempt_run_C03_A");
		expect(metadataOf(projected[1])).toBeUndefined();
		expect(
			metadataOf(projected[2])?.executionStagnationRecoveryAttemptRef,
		).toBe("recovery_attempt_run_C03_B");
		expect(
			projected.filter(
				(message) =>
					metadataOf(message)?.runtimeAuthority === RECOVERY_AUTHORITY,
			),
		).toHaveLength(2);
	});
});

describe("C04 — malformed/ambiguous inputs fail closed", () => {
	it("C04: attribution on a NON-HEAD group member fails closed (ambiguous origin)", () => {
		const source = [
			assistantToolCalls(["call_a", "call_b"]),
			toolResult("call_a", "out_a"),
			userToolResult("call_b", "out_b", {
				runtimeAuthority: RECOVERY_AUTHORITY,
				executionStagnationRecoveryAttemptRef: "ambiguous_ref",
			}),
		];

		const canonical = agentMessagesToMessages(source);
		expect(canonicalToolResultBlocks(canonical)).toEqual(["call_a", "call_b"]);

		const projected = providerMessagesForModelRequest(source);
		expect(attributedEntries(projected)).toEqual([]);
		expect(contentProjection(projected)).toEqual(contentProjection(canonical));
	});

	it("C04: a malformed ref is never fabricated into attribution", () => {
		const source = [
			userText("Execution has stalled: ...", "msg_missing_ref", {
				runtimeAuthority: RECOVERY_AUTHORITY,
			}),
			userText("Execution has stalled: ...", "msg_empty_ref", {
				runtimeAuthority: RECOVERY_AUTHORITY,
				executionStagnationRecoveryAttemptRef: "   ",
			}),
			userText("Execution has stalled: ...", "msg_numeric_ref", {
				runtimeAuthority: RECOVERY_AUTHORITY,
				executionStagnationRecoveryAttemptRef: 123,
			}),
		];
		const projected = providerMessagesForModelRequest(source);
		expect(projected).toHaveLength(3);
		expect(attributedEntries(projected)).toEqual([]);
		for (const message of projected) {
			expect(metadataOf(message)).toBeUndefined();
		}
	});
});

describe("C06 — narrow metadata scope (F04)", () => {
	it("C06: ordinary messages acquire no metadata", () => {
		const source = [
			userText("hello", "msg_u"),
			assistantToolCalls(["call_1"]),
			toolResult("call_1", "out_1"),
		];
		const projected = providerMessagesForModelRequest(source);
		for (const message of projected) {
			expect(metadataOf(message)).toBeUndefined();
		}
	});

	it("C06: a wrong authority string acquires no attribution", () => {
		const source = [
			userText("Execution has stalled: ...", "msg_wrong_authority", {
				runtimeAuthority: "some_other_authority",
				executionStagnationRecoveryAttemptRef: "ref_x",
			}),
		];
		const projected = providerMessagesForModelRequest(source);
		expect(metadataOf(projected[0])).toBeUndefined();
	});

	it("C06: unrelated metadata is stripped; only the two recovery fields survive", () => {
		const expectedRef = "recovery_attempt_run_C06_NARROW";
		const source = [
			recoveryMessage("Execution has stalled: ...", expectedRef, {
				someUnrelatedField: "must-not-survive",
			}),
		];
		const projected = providerMessagesForModelRequest(source);
		expect(metadataOf(projected[0])).toEqual({
			runtimeAuthority: RECOVERY_AUTHORITY,
			executionStagnationRecoveryAttemptRef: expectedRef,
		});
	});

	it("C06: a stale ref is preserved AS stale, never re-stamped", () => {
		const source = [
			recoveryMessage(
				"Execution has stalled: ...",
				"recovery_attempt_run_C06_STALE",
			),
		];
		const projected = providerMessagesForModelRequest(source);
		expect(
			metadataOf(projected[0])?.executionStagnationRecoveryAttemptRef,
		).toBe("recovery_attempt_run_C06_STALE");
	});

	it("C06: identical text from an unrelated origin acquires no attribution", () => {
		const text = "Execution has stalled: same text";
		const source = [
			userText(text, "msg_unrelated", { unrelated: true }),
			recoveryMessage(text, "recovery_attempt_run_C06_TEXT"),
		];
		const projected = providerMessagesForModelRequest(source);
		expect(projected).toHaveLength(2);
		expect(metadataOf(projected[0])).toBeUndefined();
		expect(
			metadataOf(projected[1])?.executionStagnationRecoveryAttemptRef,
		).toBe("recovery_attempt_run_C06_TEXT");
		expect(
			projected.filter(
				(message) =>
					metadataOf(message)?.runtimeAuthority === RECOVERY_AUTHORITY,
			),
		).toHaveLength(1);
	});
});
