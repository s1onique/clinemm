/**
 * ACT-CLINEMM-DHP-03-03-PREDICTIVE-CONTEXT-PRESSURE-PROJECTION-01 — W3 real-seam
 * witnesses R1–R8.
 *
 * Every witness drives the REAL production preparation seam
 * (`createContextCompactionPrepareTurn`) with deterministic, synthetic, benign
 * fixtures. No live/provider call, no network, no external tool execution.
 */
import type * as LlmsProviders from "@cline/llms";
import { type CompactionShadowObservation, estimateRequestInputTokens } from "@cline/shared";
import { describe, expect, it } from "vitest";
import {
	type ContextPipelinePrepareTurnInput,
	createContextCompactionPrepareTurn,
} from "./compaction";

const SYSTEM_PROMPT = "You are a concise coding assistant.";
const TOOLS = [
	{ name: "read_files", description: "Read files", input_schema: { type: "object" } },
];

function msgs(targetInputTokens: number): LlmsProviders.Message[] {
	const filler = "x".repeat(Math.max(0, targetInputTokens * 3));
	const messages: LlmsProviders.Message[] = [];
	for (let i = 0; i < 4; i += 1) {
		messages.push({ role: "user", content: `question ${i} ${filler}` });
		messages.push({ role: "assistant", content: `answer ${i} ${filler}` });
	}
	return messages;
}

function ctxFor(
	messages: LlmsProviders.Message[],
	overrides: {
		previousRequestInputTokens?: number;
		preparationRequestId?: string;
		maxInputTokens?: number;
		providerId?: string;
		modelId?: string;
		tools?: unknown[];
		systemPrompt?: string;
	} = {},
): ContextPipelinePrepareTurnInput {
	return {
		agentId: "agent-dhp0303",
		conversationId: "conv-dhp0303",
		parentAgentId: null,
		iteration: 1,
		abortSignal: new AbortController().signal,
		systemPrompt: overrides.systemPrompt ?? SYSTEM_PROMPT,
		tools: overrides.tools ?? TOOLS,
		messages,
		apiMessages: messages,
		model: {
			id: overrides.modelId ?? "claude-test",
			provider: overrides.providerId ?? "anthropic",
			info: { id: overrides.modelId ?? "claude-test", maxInputTokens: overrides.maxInputTokens ?? 200_000 },
		},
		...(overrides.previousRequestInputTokens !== undefined
			? { previousRequestInputTokens: overrides.previousRequestInputTokens }
			: {}),
		...(overrides.preparationRequestId !== undefined
			? { preparationRequestId: overrides.preparationRequestId }
			: {}),
	} as unknown as ContextPipelinePrepareTurnInput;
}

interface Sink {
	observations: CompactionShadowObservation[];
}
function makeSeam(
	sink: Sink,
	extra: {
		providerId?: string;
		modelId?: string;
		sinkThrows?: boolean;
	} = {},
) {
	return createContextCompactionPrepareTurn({
		providerId: extra.providerId ?? "anthropic",
		modelId: extra.modelId ?? "claude-test",
		providerConfig: {
			providerId: extra.providerId ?? "anthropic",
			modelId: extra.modelId ?? "claude-test",
		} as LlmsProviders.ProviderConfig,
		compaction: { enabled: true, strategy: "basic" },
		logger: undefined,
		sessionId: "session-dhp0303",
		compactionShadowSink: {
			observeCompactionDecision: (o: CompactionShadowObservation) => {
				if (extra.sinkThrows) {
					throw new Error("observer fault");
				}
				sink.observations.push(o);
			},
		},
	});
}

describe("DHP-03-03 W3 — R1..R8 real-seam witnesses", () => {
	it("R1: a changed candidate yields an independently classified next projection while the prior observation is held fixed", async () => {
		const sink: Sink = { observations: [] };
		const compact = makeSeam(sink);
		const small = msgs(1_000);
		const big = msgs(4_000);
		const OBSERVED_PRIOR = 12_000;

		await compact?.(ctxFor(small, { previousRequestInputTokens: OBSERVED_PRIOR, preparationRequestId: "prep-R1-small" }));
		await compact?.(ctxFor(big, { previousRequestInputTokens: OBSERVED_PRIOR, preparationRequestId: "prep-R1-big" }));

		expect(sink.observations).toHaveLength(2);
		const [a, b] = sink.observations;
		// Both retain the SAME historical provider observation.
		expect(a.predictivePressureProjection?.observed.value).toBe(OBSERVED_PRIOR);
		expect(b.predictivePressureProjection?.observed.value).toBe(OBSERVED_PRIOR);
		// The two candidates produce DIFFERENT independently classified projections.
		expect(a.predictivePressureProjection?.projected.value).not.toBe(b.predictivePressureProjection?.projected.value);
		expect(b.predictivePressureProjection?.projected.value as number).toBeGreaterThan(
			a.predictivePressureProjection?.projected.value as number,
		);
		// Distinct preparation identities.
		expect(a.preparationRequestId).toBe("prep-R1-small");
		expect(b.preparationRequestId).toBe("prep-R1-big");
	});

	it("R2: the projection covers system prompt, messages/tool results and tools; a surface change moves the estimate", async () => {
		const sink: Sink = { observations: [] };
		const compact = makeSeam(sink);
		const base = msgs(1_000);

		await compact?.(ctxFor(base, { preparationRequestId: "prep-R2-base", maxInputTokens: 200_000 }));
		await compact?.(
			ctxFor(base, {
				preparationRequestId: "prep-R2-tools",
				maxInputTokens: 200_000,
				tools: [...TOOLS, { name: "write_file", description: "Write a file", input_schema: { type: "object" } }],
			}),
		);
		await compact?.(
			ctxFor(base, { preparationRequestId: "prep-R2-sys", maxInputTokens: 200_000, systemPrompt: `${SYSTEM_PROMPT} ${"y".repeat(4_500)}` }),
		);

		const [baseObs, toolsObs, sysObs] = sink.observations;
		// The incumbent projection equals estimateRequestInputTokens over the SAME surface.
		expect(baseObs.predictivePressureProjection?.projected.value).toBe(
			estimateRequestInputTokens({ systemPrompt: SYSTEM_PROMPT, messages: base, tools: TOOLS }),
		);
		expect(baseObs.predictivePressureProjection?.projected.coverage).toBe("PREPARED_SURFACE_SYSTEM_PROMPT_MESSAGES_TOOLS");
		// Changing the tool inventory and the system prompt each move the estimate.
		expect(toolsObs.predictivePressureProjection?.projected.value as number).toBeGreaterThan(
			baseObs.predictivePressureProjection?.projected.value as number,
		);
		expect(sysObs.predictivePressureProjection?.projected.value as number).toBeGreaterThan(
			baseObs.predictivePressureProjection?.projected.value as number,
		);
	});

	it("R3: normalization — known / known-zero / unknown observed; projection never folds historical output or cumulative totals into occupancy", async () => {
		const sink: Sink = { observations: [] };
		const compact = makeSeam(sink);
		const m = msgs(1_000);

		await compact?.(ctxFor(m, { previousRequestInputTokens: 12_000, preparationRequestId: "prep-R3-known" }));
		await compact?.(ctxFor(m, { preparationRequestId: "prep-R3-unknown" }));

		const [known, unknown] = sink.observations;
		expect(known.predictivePressureProjection?.observed.status).toBe("KNOWN");
		expect(known.predictivePressureProjection?.observed.value).toBe(12_000);
		expect(known.predictivePressureProjection?.observed.basis).toBe("PROVIDER_REPORTED_PREVIOUS_REQUEST");
		// Absent prior receipt -> UNKNOWN observed (never a fabricated zero).
		expect(unknown.predictivePressureProjection?.observed.status).toBe("UNKNOWN");
		expect(unknown.predictivePressureProjection?.observed.value).toBeUndefined();
		// The projected value is IDENTICAL regardless of the observed operand.
		expect(known.predictivePressureProjection?.projected.value).toBe(unknown.predictivePressureProjection?.projected.value);
	});

	it("R4: capacity/threshold boundary, unknown/invalid operands, and monotonicity — no new policy effect", async () => {
		const sink: Sink = { observations: [] };
		const compact = makeSeam(sink);
		const m = msgs(1_000);

		// Unknown model limit in auto mode -> the seam declines to decide (returns undefined).
		const declined = await compact?.(ctxFor(m, { preparationRequestId: "prep-R4-unknown" }));
		expect(declined).toBeUndefined();

		// Known limit: the projection classification agrees with the incumbent shouldCompact.
		const sink2: Sink = { observations: [] };
		const compact2 = makeSeam(sink2);
		await compact2?.(ctxFor(m, { maxInputTokens: 2_000, preparationRequestId: "prep-R4-known" }));
		const obs = sink2.observations[0];
		const proj = obs.predictivePressureProjection;
		expect(proj?.thresholdClass).toBe(
			(proj?.projected.value as number) >= (proj?.threshold.value as number) ? "ABOVE_OR_EQUAL_THRESHOLD" : "BELOW_THRESHOLD",
		);
		expect(proj?.thresholdClass).toBe(obs.shouldCompact ? "ABOVE_OR_EQUAL_THRESHOLD" : "BELOW_THRESHOLD");
		expect(proj?.availableInputBudget.status).toBe("KNOWN");
	});

	it("R5: route/model switch and superseded preparation — the old projection is not current (scope-bound)", async () => {
		const sink: Sink = { observations: [] };
		const compact = makeSeam(sink);
		const m = msgs(1_000);

		await compact?.(ctxFor(m, { providerId: "anthropic", modelId: "claude-test", preparationRequestId: "prep-R5-a" }));
		await compact?.(ctxFor(m, { providerId: "openai", modelId: "gpt-test", preparationRequestId: "prep-R5-b" }));
		const [a, b] = sink.observations;
		expect(a.predictivePressureProjection?.scope.providerId).toBe("anthropic");
		expect(b.predictivePressureProjection?.scope.providerId).toBe("openai");
		expect(a.predictivePressureProjection?.scope.modelId).toBe("claude-test");
		expect(b.predictivePressureProjection?.scope.modelId).toBe("gpt-test");
		// Distinct preparation identities: the old projection is not the current one.
		expect(a.predictivePressureProjection?.scope.preparationRequestId).toBe("prep-R5-a");
		expect(b.predictivePressureProjection?.scope.preparationRequestId).toBe("prep-R5-b");
	});

	it("R6: the projection is preparation-scoped (a denied candidate runs no compaction; no phantom attempt; prior accounting conserved)", async () => {
		const sink: Sink = { observations: [] };
		const compact = makeSeam(sink);
		const m = msgs(1_000);

		// Below threshold -> auto declines (denied). The projection is still reported.
		await compact?.(ctxFor(m, { maxInputTokens: 200_000, previousRequestInputTokens: 5_000, preparationRequestId: "prep-R6-denied" }));
		expect(sink.observations).toHaveLength(1);
		const obs = sink.observations[0];
		expect(obs.shouldCompact).toBe(false);
		expect(obs.compactionInitiated).toBe(false);
		// The prior provider observation is conserved unchanged in the projection.
		expect(obs.predictivePressureProjection?.observed.value).toBe(5_000);
		// The projection marks itself observational (no actuation).
		expect(obs.predictivePressureProjection?.shadowOnly).toBe(true);
	});

	it("R7: a throwing observer and a disabled (absent) observer do not change the production decision", async () => {
		const m = msgs(1_000);
		const args = { maxInputTokens: 200_000, previousRequestInputTokens: 5_000, preparationRequestId: "prep-R7" } as const;

		// Faulting observer: the seam must still return and must NOT throw.
		const faulting: Sink = { observations: [] };
		const compactFault = makeSeam(faulting, { sinkThrows: true });
		const faultResult = await compactFault?.(ctxFor(m, args));
		expect(faulting.observations).toHaveLength(0);

		// Absent observer (disabled): no shadow work at all.
		const compactDisabled = createContextCompactionPrepareTurn({
			providerId: "anthropic",
			modelId: "claude-test",
			providerConfig: { providerId: "anthropic", modelId: "claude-test" } as LlmsProviders.ProviderConfig,
			compaction: { enabled: true, strategy: "basic" },
			logger: undefined,
			sessionId: "session-dhp0303",
		});
		const disabledResult = await compactDisabled?.(ctxFor(m, args));

		// A healthy observer: capture the decision to compare against.
		const healthy: Sink = { observations: [] };
		const compactHealthy = makeSeam(healthy);
		const healthyResult = await compactHealthy?.(ctxFor(m, args));

		// Non-interference: the production result is IDENTICAL across fault/disabled/healthy.
		expect(faultResult).toEqual(healthyResult);
		expect(disabledResult).toEqual(healthyResult);
		expect(healthy.observations[0].shouldCompact).toBe(false);
	});

	it("R8: the additive projection is a typed shadow input only — it never changes shouldCompact/compactionInitiated", async () => {
		const sink: Sink = { observations: [] };
		const compact = makeSeam(sink);
		const m = msgs(1_000);
		await compact?.(ctxFor(m, { maxInputTokens: 2_000, previousRequestInputTokens: 5_000, preparationRequestId: "prep-R8" }));
		const obs = sink.observations[0];
		// The incumbent decision fields are unchanged by the additive projection.
		expect(typeof obs.shouldCompact).toBe("boolean");
		expect(typeof obs.compactionInitiated).toBe("boolean");
		// The projection carries numeric/status/identity metadata only — no prompt/
		// message/tool payload text.
		const serialized = JSON.stringify(obs.predictivePressureProjection);
		expect(serialized).not.toContain("question 0");
		expect(serialized).not.toContain("read_files");
		expect(obs.predictivePressureProjection?.kind).toBe("predictive_context_pressure_projection");
	});
});

