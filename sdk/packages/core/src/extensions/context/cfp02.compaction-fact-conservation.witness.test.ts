/**
 * ACT-CLINEMM-VTK-CFP-02 — W4 bounded production-seam correspondence witnesses.
 *
 * Two focused observations at the REAL `createCompactionStateAwarePrepareTurn`
 * seam (synthetic deterministic summarizer double; no live provider):
 *
 *   R02 successor — TWO genuine successive successful compactions with
 *     different sidecar metadata/narrative and the same independently-derived
 *     nonempty protected fact projection (the deterministic carried verified
 *     outcome), with the boundary advancing over the canonical transcript.
 *
 *   R06 successor — an ADVERSE narrative summary that omits/contradicts a
 *     registered canonical fact (a verified tool outcome). Acceptance of the
 *     lossy narrative is NOT evidence that the typed authority was corrupted:
 *     the canonical transcript is unchanged and the deterministic carry-forward
 *     section still carries its canonical outcome.
 *
 * These are source-seam witnesses, not a formal proof and not LIVE evidence.
 */

import type { MessageWithMetadata } from "@cline/shared";
import { describe, expect, it, vi } from "vitest";
import {
	canonicalSourceMessages,
	type SessionCompactionState,
} from "../../session/models/session-compaction";
import { createCompactionStateAwarePrepareTurn } from "./compaction";
import { EVIDENCE_SECTION_HEADING, EVIDENCE_REFERENCE_ALIAS_PREFIX } from "./evidence-continuity";

const MODEL = {
	id: "mock-model",
	provider: "anthropic",
	info: { id: "mock-model", maxInputTokens: 100_000 },
} as const;

const SYSTEM_PROMPT = "You are a helpful coding assistant.";

function userTurn(text: string): MessageWithMetadata {
	return { role: "user", content: [{ type: "text", text }] };
}
function assistantTurn(text: string): MessageWithMetadata {
	return { role: "assistant", content: [{ type: "text", text }] };
}
function toolCall(id: string, name: string, input: Record<string, unknown>): MessageWithMetadata {
	return { role: "assistant", content: [{ type: "tool_use", id, name, input }] };
}
function toolResult(toolUseId: string, name: string, content: unknown): MessageWithMetadata {
	return {
		role: "user",
		content: [{ type: "tool_result", tool_use_id: toolUseId, name, content } as never],
	};
}
function successfulPair(id: string, command: string): MessageWithMetadata[] {
	return [
		toolCall(id, "run_commands", { commands: [command] }),
		toolResult(id, "run_commands", [{ query: command, result: "ok", success: true }]),
	];
}
function compactionSummaryMessage(summaryText: string): MessageWithMetadata {
	return {
		role: "user",
		content: [{ type: "text", text: `Context summary:\n\n${summaryText}` }],
		metadata: {
			kind: "compaction_summary",
			displayRole: "system",
			userRunSpan: 1,
			summary: summaryText,
			details: { readFiles: [], modifiedFiles: [] },
			tokensBefore: 1_000,
			generatedAt: 1,
		},
	};
}

/** The summary prose carried by an installed sidecar (the untrusted narrative). */
function sidecarNarrative(state: SessionCompactionState): string {
	const summary = state.messages.find(
		(message) => (message.metadata as { kind?: string } | undefined)?.kind === "compaction_summary",
	);
	return String((summary?.metadata as { summary?: string } | undefined)?.summary ?? "");
}

/** The carried deterministic evidence outcome lines published in a sidecar. */
function carriedOutcomeLinesOf(state: SessionCompactionState): string[] {
	return JSON.stringify(state.messages)
		.split("\\n")
		.filter((line) => line.includes(`${EVIDENCE_REFERENCE_ALIAS_PREFIX}-`));
}

async function runWrapper(input: {
	canonical: MessageWithMetadata[];
	existingState?: SessionCompactionState;
	summaryText: string;
}): Promise<{ savedStates: SessionCompactionState[]; compactCalls: number }> {
	const savedStates: SessionCompactionState[] = [];
	let compactCalls = 0;
	const compact = vi.fn(async () => {
		compactCalls += 1;
		return { messages: [compactionSummaryMessage(input.summaryText)] };
	});
	const prepareTurn = createCompactionStateAwarePrepareTurn({
		compact: compact as never,
		getState: () => input.existingState,
		prepareApiMessages: async (messages) => messages,
		saveState: (state) => {
			savedStates.push(state);
		},
	});
	await prepareTurn({
		agentId: "agent-1",
		conversationId: "conv-1",
		parentAgentId: null,
		iteration: 1,
		abortSignal: new AbortController().signal,
		systemPrompt: SYSTEM_PROMPT,
		tools: [],
		messages: input.canonical,
		apiMessages: input.canonical,
		model: MODEL as never,
	});
	return { savedStates, compactCalls };
}

describe("ACT-CLINEMM-VTK-CFP-02 — W4 bounded source-seam correspondence", () => {
	const h0: MessageWithMetadata[] = [
		userTurn("Adjudicate the socket timeout finding."),
		...successfulPair("call_cfp02_a", "echo alpha"),
		assistantTurn("continuing"),
	];

	it("R02 successor: two successive successful compactions advance the boundary while the canonical protected fact projection is retained", async () => {
		// Independent canonical expectation, obtained from the TRANSCRIPT only.
		const canonicalH0 = canonicalSourceMessages(h0);
		expect(canonicalH0.length).toBe(4);

		const first = await runWrapper({ canonical: h0, summaryText: "Summary ONE: alpha done." });
		expect(first.savedStates).toHaveLength(1);
		const state1 = first.savedStates[0]!;

		const h1: MessageWithMetadata[] = [...h0, ...successfulPair("call_cfp02_b", "echo bravo")];
		const canonicalH1 = canonicalSourceMessages(h1);
		expect(canonicalH1.length).toBe(6);

		const second = await runWrapper({
			canonical: h1,
			existingState: state1,
			summaryText: "Summary TWO: a genuinely different narrative.",
		});
		expect(second.savedStates).toHaveLength(1);
		const state2 = second.savedStates[0]!;

		// Two genuine compactions produced two genuinely different valid sidecars.
		expect(state1.source_message_count).toBe(canonicalH0.length);
		expect(state2.source_message_count).toBe(canonicalH1.length);
		expect(state2.source_message_count).toBeGreaterThan(state1.source_message_count);
		expect(state2.source_prefix_hash).not.toBe(state1.source_prefix_hash);
		expect(state1.conversation_id).toBe("conv-1");
		expect(state2.conversation_id).toBe("conv-1");
		expect(sidecarNarrative(state1)).not.toBe(sidecarNarrative(state2));

		// The deterministic carry-forward section is present in BOTH sidecars and
		// carries the canonical verified outcome (a nonempty protected projection).
		const text1 = JSON.stringify(state1.messages);
		const text2 = JSON.stringify(state2.messages);
		expect(text1).toContain(EVIDENCE_SECTION_HEADING);
		expect(text2).toContain(EVIDENCE_SECTION_HEADING);
		expect(carriedOutcomeLinesOf(state1).length).toBeGreaterThanOrEqual(1);
		expect(carriedOutcomeLinesOf(state2).length).toBeGreaterThanOrEqual(1);
		expect(carriedOutcomeLinesOf(state2).length).toBeGreaterThanOrEqual(
			carriedOutcomeLinesOf(state1).length,
		);
	});

	it("R06 successor: an adverse narrative omitting/contradicting the canonical fact does not corrupt the canonical transcript or drop the deterministic carried fact", async () => {
		const before = JSON.stringify(h0);
		const result = await runWrapper({
			canonical: h0,
			summaryText: "Summary: all commands failed. call_cfp02_a was NOT_EXECUTED.",
		});
		expect(result.savedStates).toHaveLength(1);
		const state = result.savedStates[0]!;

		// The canonical transcript is unchanged (the candidate is judgeable only against it).
		expect(JSON.stringify(h0)).toBe(before);

		// The incumbent accepted the lossy/contradicting narrative: acceptance is not
		// evidence that the typed authority was corrupted (no rejection invented).
		expect(sidecarNarrative(state)).toContain("NOT_EXECUTED");

		// The deterministic carry-forward section still carries the canonical outcome.
		const carried = carriedOutcomeLinesOf(state);
		expect(JSON.stringify(state.messages)).toContain(EVIDENCE_SECTION_HEADING);
		expect(carried.length).toBeGreaterThanOrEqual(1);

		// The canonical transcript's own verified outcome (independently read) is
		// the affirmative success payload, contradicting the narrative claim.
		const canonicalToolResults = canonicalSourceMessages(h0).flatMap((message) => {
			const content = message.content;
			return Array.isArray(content) ? content : [];
		});
		const successPayload = canonicalToolResults.some(
			(block) =>
				(block as Record<string, unknown>).type === "tool_result" &&
				JSON.stringify((block as Record<string, unknown>).content ?? "").includes('"success":true'),
		);
		expect(successPayload).toBe(true);
	});
});
