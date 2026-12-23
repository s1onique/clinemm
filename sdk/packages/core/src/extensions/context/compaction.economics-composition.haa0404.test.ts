/**
 * ACT-CLINEMM-HAA-04-04-COMPACTION-ECONOMICS-COMPOSITION-AND-SUBSUMPTION-01
 * W1 — the ACTUAL production discriminator (C01..C07).
 *
 * Every case drives the REAL production compaction seam
 * (`createContextCompactionPrepareTurn`) into the REAL shipped
 * `LatencyTraceSink` and reads back the SANITIZED trace JSON. Nothing here
 * re-implements a decision, an estimator or an accounting rule; the only
 * synthetic element is the message fixture, which is the incumbent one.
 *
 * The load-bearing question is the bounded economic one:
 *
 *   (1) did compaction merely CHECK, do WORK, or COMMIT?
 *   (2) what candidate/final estimate was observed, with what scope/unit?
 *   (3) what actual invocation/usage is attributable?
 *   (4) which economic quantities remain UNKNOWN?
 *
 * Evidence class: SYNTHETIC_REAL. No provider call, no network.
 */

import type * as LlmsProviders from "@cline/llms";
import { describe, expect, it } from "vitest";
import { LatencyTraceSink } from "../../observability/latency/latency-sink";
import {
	type ContextPipelinePrepareTurnInput,
	createContextCompactionPrepareTurn,
} from "./compaction";

const SYSTEM_PROMPT = "You are a concise coding assistant.";

const TOOLS = [
	{
		name: "read_files",
		description: "Read files",
		input_schema: { type: "object" },
	},
];

/**
 * Messages whose estimated request size is near `targetInputTokens`.
 *
 * The estimator is the production `CHARS_PER_TOKEN` over the serialized
 * request; the size is built from real content and the resulting estimate
 * is read back from production — never asserted from a hand-built number.
 */
function messagesForEstimatedTokens(targetInputTokens: number): {
	messages: LlmsProviders.Message[];
	apiMessages: LlmsProviders.Message[];
} {
	const filler = "x".repeat(Math.max(0, targetInputTokens * 3));
	const messages: LlmsProviders.Message[] = [];
	for (let index = 0; index < 8; index += 1) {
		messages.push({ role: "user", content: `question ${index} ${filler}` });
		messages.push({
			role: "assistant",
			content: `answer ${index} ${filler}`,
		});
	}
	return { messages, apiMessages: messages };
}

function contextFor(
	messages: LlmsProviders.Message[],
	overrides: {
		iteration?: number;
		maxInputTokens?: number;
		contextWindow?: number;
		previousRequestInputTokens?: number;
		userContextCeiling?: number;
		overflowRecovery?: boolean;
		/** The PREPARATION identity the runtime forwards. */
		preparationRequestId?: string;
	} = {},
): ContextPipelinePrepareTurnInput {
	return {
		agentId: "agent-haa0404",
		conversationId: "conv-haa0404",
		parentAgentId: null,
		iteration: overrides.iteration ?? 1,
		abortSignal: new AbortController().signal,
		systemPrompt: SYSTEM_PROMPT,
		tools: TOOLS,
		messages,
		apiMessages: messages,
		model: {
			id: "claude-test",
			provider: "anthropic",
			info: {
				id: "claude-test",
				...(overrides.maxInputTokens !== undefined
					? { maxInputTokens: overrides.maxInputTokens }
					: {}),
				...(overrides.contextWindow !== undefined
					? { contextWindow: overrides.contextWindow }
					: {}),
			},
		},
		...(overrides.previousRequestInputTokens !== undefined
			? { previousRequestInputTokens: overrides.previousRequestInputTokens }
			: {}),
		...(overrides.userContextCeiling !== undefined
			? { userContextCeiling: overrides.userContextCeiling }
			: {}),
		...(overrides.overflowRecovery !== undefined
			? { overflowRecovery: overrides.overflowRecovery }
			: {}),
		...(overrides.preparationRequestId !== undefined
			? { preparationRequestId: overrides.preparationRequestId }
			: {}),
	} as unknown as ContextPipelinePrepareTurnInput;
}

function makeCompaction(
	sink: unknown,
	options: { mode?: "auto" | "manual"; sessionId?: string } = {},
) {
	return createContextCompactionPrepareTurn(
		{
			providerId: "anthropic",
			modelId: "claude-test",
			providerConfig: {
				providerId: "anthropic",
				modelId: "claude-test",
			} as LlmsProviders.ProviderConfig,
			compaction: {
				enabled: true,
				strategy: "basic",
			},
			logger: undefined,
			modelBehaviorTraceSink: sink as never,
			sessionId: options.sessionId ?? "session-haa0404",
		},
		options.mode ? { mode: options.mode } : {},
	);
}

/** The SANITIZED metadata of every event on a boundary. */
function metadataOnBoundary(
	sink: LatencyTraceSink,
	boundary: string,
): Array<Record<string, unknown>> {
	return sink
		.getTrace()
		.events.filter((event) => event.boundary === boundary)
		.map((event) => (event.metadata ?? {}) as Record<string, unknown>);
}

describe("ACT-CLINEMM-HAA-04-04 / C01 auto no-op is a CHECK, not work", () => {
	it("C01: below threshold leaves a decision POINT and NO compaction span; no installed effect", async () => {
		const sink = new LatencyTraceSink("haa0404-c01");
		const compact = makeCompaction(sink);
		const { messages } = messagesForEstimatedTokens(1_000);
		const result = await compact?.(
			contextFor(messages, {
				maxInputTokens: 200_000,
				preparationRequestId: "prep-c01",
			}),
		);

		// AUTO below trigger: the seam returns undefined — no installation.
		expect(result).toBeUndefined();

		const decisions = metadataOnBoundary(sink, "compaction_decision");
		expect(decisions).toHaveLength(1);
		// The eligibility RESULT and the INITIATION discriminator are distinct.
		expect(decisions[0]?.shouldCompact).toBe(false);
		expect(decisions[0]?.compactionInitiated).toBe(false);
		// A CHECK is never a compaction execution span.
		expect(metadataOnBoundary(sink, "compaction")).toHaveLength(0);
	});
});

describe("ACT-CLINEMM-HAA-04-04 / C02 the CANDIDATE estimate survives to the consumer", () => {
	it("C02: the sanitized decision record carries the candidate estimate with its provenance", async () => {
		const sink = new LatencyTraceSink("haa0404-c02");
		const compact = makeCompaction(sink);
		const { messages } = messagesForEstimatedTokens(60_000);
		await compact?.(
			contextFor(messages, {
				maxInputTokens: 200_000,
				preparationRequestId: "prep-c02",
			}),
		);

		const decisions = metadataOnBoundary(sink, "compaction_decision");
		expect(decisions).toHaveLength(1);
		const decision = decisions[0] ?? {};

		// (a) the decision identity + join authority + lifecycle discriminators
		expect(decision.shouldCompact).toBe(true);
		expect(decision.compactionInitiated).toBe(true);
		expect(decision.decisionId).toBe("session-haa0404#1#0");
		expect(decision.decisionOrdinal).toBe(0);
		expect(decision.preparationRequestId).toBe("prep-c02");
		expect(decision.decisionJoinAuthority).toBe("AUTHORITATIVE");
		expect(decision.requestTriggerTokens).toBeTypeOf("number");
		// (b) THE CANDIDATE ESTIMATE — the estimator's input-token estimate at
		//     the decision boundary. ACT-CLINEMM-HAA-04-04 bounded repair: the
		//     producer always published it, and this field is now admitted by
		//     the trace allowlist, so the CONSUMER can read it.
		expect(decision.requestInputTokens).toBeTypeOf("number");
		expect(decision.requestInputTokens as number).toBeGreaterThan(0);
		// (c) the calibrated max is NOT published, but it is EXACTLY derivable
		//     from the two surviving operands (`rawMaxInputTokens` /
		//     `underestimateFactor`), so the threshold arithmetic stays auditable.
		const rawMax = decision.rawMaxInputTokens as number;
		const factor = decision.underestimateFactor as number;
		expect(rawMax).toBeTypeOf("number");
		expect(factor).toBeTypeOf("number");
		expect(Number.isFinite(rawMax / factor)).toBe(true);
		// The production policy `shouldCompact === (requestInputTokens >=
		// requestTriggerTokens)` is verifiable from the CONSUMER's own fields.
		expect(decision.shouldCompact).toBe(
			(decision.requestInputTokens as number) >=
				(decision.requestTriggerTokens as number),
		);
	});
});

describe("ACT-CLINEMM-HAA-04-04 / C03 identity must be POSITIVELY established", () => {
	it("C03: a missing preparation identity reports UNAVAILABLE and never a positive join", async () => {
		const sink = new LatencyTraceSink("haa0404-c03-missing");
		const compact = makeCompaction(sink);
		const { messages } = messagesForEstimatedTokens(60_000);
		// NO preparationRequestId is supplied by the host.
		await compact?.(contextFor(messages, { maxInputTokens: 200_000 }));

		const decisions = metadataOnBoundary(sink, "compaction_decision");
		expect(decisions).toHaveLength(1);
		// Fail-closed: the join authority is UNAVAILABLE, not AUTHORITATIVE.
		expect(decisions[0]?.decisionJoinAuthority).toBe("UNAVAILABLE");
		expect(decisions[0]?.preparationRequestId).toBeUndefined();
	});

	it("C03: two decisions for ONE preparation are AMBIGUOUS — distinct ordinals, same preparation", async () => {
		const sink = new LatencyTraceSink("haa0404-c03-ambiguous");
		const compact = makeCompaction(sink);
		const { messages } = messagesForEstimatedTokens(60_000);
		await compact?.(
			contextFor(messages, {
				maxInputTokens: 200_000,
				preparationRequestId: "prep-c03",
			}),
		);
		await compact?.(
			contextFor(messages, {
				maxInputTokens: 200_000,
				preparationRequestId: "prep-c03",
				iteration: 2,
			}),
		);

		const decisions = metadataOnBoundary(sink, "compaction_decision");
		expect(decisions).toHaveLength(2);
		// Same preparation identity on BOTH — so a consumer that joins by
		// preparation identity alone gets TWO eligible candidates, i.e. the
		// association is AMBIGUOUS and cannot be resolved by chronology.
		expect(decisions[0]?.preparationRequestId).toBe("prep-c03");
		expect(decisions[1]?.preparationRequestId).toBe("prep-c03");
		// The ordinals are DISTINCT, so the two decisions ARE distinguishable.
		expect(decisions[0]?.decisionOrdinal).not.toBe(decisions[1]?.decisionOrdinal);
		expect(decisions[0]?.decisionId).not.toBe(decisions[1]?.decisionId);
	});
});

describe("ACT-CLINEMM-HAA-04-04 / C04 initiation is NOT installation", () => {
	it("C04: manual initiation carries shouldCompact=false — the two facts are distinct", async () => {
		const sink = new LatencyTraceSink("haa0404-c04-manual");
		const compact = makeCompaction(sink, { mode: "manual" });
		const { messages } = messagesForEstimatedTokens(1_000);
		await compact?.(
			contextFor(messages, {
				maxInputTokens: 200_000,
				preparationRequestId: "prep-c04",
			}),
		);

		const decisions = metadataOnBoundary(sink, "compaction_decision");
		expect(decisions).toHaveLength(1);
		// Manual mode proceeds to real work whatever eligibility said.
		expect(decisions[0]?.shouldCompact).toBe(false);
		expect(decisions[0]?.compactionInitiated).toBe(true);
		// The EXECUTION span exists, and its OBSERVED terminal outcome is
		// recorded — a consumer must read the outcome, not assume success.
		const spans = sink.getTrace().events.filter(
			(event) => event.boundary === "compaction",
		);
		expect(spans.length).toBeGreaterThan(0);
		const outcomes = spans
			.map((event) => event.metadata?.compactionOutcome)
			.filter((value) => value !== undefined);
		expect(outcomes.length).toBeGreaterThan(0);
		expect(outcomes).toContain("completed");
	});
});

describe("ACT-CLINEMM-HAA-04-04 / C06 prior provider input is NOT candidate usage", () => {
	it("C06: previousRequestInputTokens is a PRIOR provider value, not the candidate's usage", async () => {
		const sink = new LatencyTraceSink("haa0404-c06-prior");
		const compact = makeCompaction(sink);
		const { messages } = messagesForEstimatedTokens(60_000);
		await compact?.(
			contextFor(messages, {
				maxInputTokens: 200_000,
				preparationRequestId: "prep-c06",
				previousRequestInputTokens: 123_456,
			}),
		);

		const decisions = metadataOnBoundary(sink, "compaction_decision");
		expect(decisions).toHaveLength(1);
		const decision = decisions[0] ?? {};
		// The prior provider value survives, clearly named as prior.
		expect(decision.actualPreviousInputTokens).toBe(123_456);
		// The CANDIDATE estimate is a separate quantity with its own value.
		expect(decision.requestInputTokens).toBeTypeOf("number");
		expect(decision.requestInputTokens as number).not.toBe(123_456);
		// No provider-reported INPUT usage count is published for the candidate.
		expect(decision.inputTokens).toBeUndefined();
	});
});

describe("ACT-CLINEMM-HAA-04-04 / C07 observer OFF and FAULT conserve the outcome", () => {
	it("C07: observer OFF, observer ON and a THROWING observer produce the same compaction outcome", async () => {
		const { messages } = messagesForEstimatedTokens(60_000);
		const prep = {
			maxInputTokens: 200_000,
			preparationRequestId: "prep-c07",
		};

		// Observer OFF.
		const offCompact = makeCompaction(undefined, { mode: "manual" });
		const offResult = await offCompact?.(contextFor(messages, prep));

		// Observer ON (the shipped sanitized-trace sink).
		const onSink = new LatencyTraceSink("haa0404-c07-on");
		const onCompact = makeCompaction(onSink, { mode: "manual" });
		const onResult = await onCompact?.(contextFor(messages, prep));

		// Observer FAULT (a sink that throws on every channel).
		const faultySink = {
			onCompactionDiagnostics: () => {
				throw new Error("observer fault");
			},
			onCompactionCompleted: () => {
				throw new Error("observer fault");
			},
			isTraceEnabled: () => true,
		};
		const faultyCompact = makeCompaction(faultySink, { mode: "manual" });
		const faultyResult = await faultyCompact?.(contextFor(messages, prep));

		// The compaction's OWN outcome is unchanged in all three cases.
		expect(onResult).toBeDefined();
		expect(faultyResult).toBeDefined();
		expect(JSON.stringify(onResult)).toBe(JSON.stringify(offResult));
		expect(JSON.stringify(faultyResult)).toBe(JSON.stringify(offResult));

		// Privacy: the sanitized trace carries no candidate CONTENT.
		const serialized = JSON.stringify(onSink.getTrace());
		expect(serialized).not.toContain("question 0");
	});
});
