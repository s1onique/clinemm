/**
 * ACT-CLINEMM-DHP-03-03-C1-PRESSURE-LINEAGE-AND-ADMISSION-CORRESPONDENCE-CLOSURE-01
 * — W1 REAL-SEAM PROVENANCE PROBE (CHARACTERIZATION + DESIRED-CONTRACT RED).
 *
 * THE GAP THIS PROBES (P0 qualification claim discrepancy 1)
 * ----------------------------------------------------------
 * The prior DHP-03-03 digest showed the historical observed quantity entering
 * the production seam as a bare SCALAR `previousRequestInputTokens` and being
 * LABELLED provider-reported previous request. The projection's `scope` object
 * is the CURRENT preparation's route/model (`context.model.provider` /
 * `context.model.id`), NOT a separately authenticated historical receipt's own
 * route/model. A scalar may validly be an UNJOINED historical observation, but
 * it must NEVER be presented as a certified, same-scope provider receipt nor
 * implicitly attributed to the NEXT request's route/model.
 *
 * WHY THIS IS RED BEFORE THE BOUNDED CHANGE
 * ------------------------------------------
 * The incumbent projection carries NO provenance field, so a consumer can only
 * read `observed.basis === "PROVIDER_REPORTED_PREVIOUS_REQUEST"` and the current
 * scope — there is no way to tell an unjoined historical scalar from a certified
 * prior receipt, and no explicit assertion that the historical scope is unknown.
 *
 * Every value is read back from the REAL production seam
 * (`createContextCompactionPrepareTurn`) with deterministic benign fixtures. No
 * live/provider call, no network, no external tool execution.
 */
import type * as LlmsProviders from "@cline/llms";
import { type CompactionShadowObservation, projectPredictiveContextPressure } from "@cline/shared";
import { describe, expect, it } from "vitest";
import {
	type ContextPipelinePrepareTurnInput,
	createContextCompactionPrepareTurn,
} from "./compaction";

const SYSTEM_PROMPT = "You are a concise coding assistant.";
const TOOLS = [{ name: "read_files", description: "Read files", input_schema: { type: "object" } }];

function msgs(targetInputTokens: number): LlmsProviders.Message[] {
	const filler = "x".repeat(Math.max(0, targetInputTokens * 3));
	const messages: LlmsProviders.Message[] = [];
	for (let i = 0; i < 4; i += 1) {
		messages.push({ role: "user", content: `q${i} ${filler}` });
		messages.push({ role: "assistant", content: `a${i} ${filler}` });
	}
	return messages;
}

function ctxFor(
	messages: LlmsProviders.Message[],
	overrides: {
		previousRequestInputTokens?: number;
		preparationRequestId?: string;
		providerId?: string;
		modelId?: string;
		maxInputTokens?: number;
	} = {},
): ContextPipelinePrepareTurnInput {
	return {
		agentId: "agent-dhp0303c1",
		conversationId: "conv-dhp0303c1",
		parentAgentId: null,
		iteration: 1,
		abortSignal: new AbortController().signal,
		systemPrompt: SYSTEM_PROMPT,
		tools: TOOLS,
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
function makeSeam(sink: Sink, extra: { providerId?: string; modelId?: string } = {}) {
	return createContextCompactionPrepareTurn({
		providerId: extra.providerId ?? "anthropic",
		modelId: extra.modelId ?? "claude-test",
		providerConfig: {
			providerId: extra.providerId ?? "anthropic",
			modelId: extra.modelId ?? "claude-test",
		} as LlmsProviders.ProviderConfig,
		compaction: { enabled: true, strategy: "basic" },
		logger: undefined,
		sessionId: "session-dhp0303c1",
		compactionShadowSink: {
			observeCompactionDecision: (o: CompactionShadowObservation) => {
				sink.observations.push(o);
			},
		},
	});
}

describe("DHP-03-03-C1 W1 — historical observation provenance probe (DESIRED CONTRACT)", () => {
	it("P1: a prior scalar with no attributable receipt is labelled UNJOINED; its historical scope is NOT the current preparation's route/model", async () => {
		const sink: Sink = { observations: [] };
		const compact = makeSeam(sink);
		await compact?.(ctxFor(msgs(1_000), { previousRequestInputTokens: 12_000, preparationRequestId: "prep-P1" }));

		const proj = sink.observations[0]?.predictivePressureProjection;
		expect(proj).toBeDefined();
		const provenance = (proj as unknown as { observedProvenance?: Record<string, unknown> })?.observedProvenance;
		// DESIRED: explicit provenance status (currently undefined => RED).
		expect(provenance).toBeDefined();
		expect(provenance?.status).toBe("UNJOINED_PRIOR_OBSERVATION");
		// The historical scope is UNKNOWN, never the current preparation's route/model.
		expect(provenance?.providerId).toBeUndefined();
		expect(provenance?.modelId).toBeUndefined();
		expect(provenance?.receiptId).toBeUndefined();
		expect(provenance?.sameScopeAsCurrent).toBeUndefined();
	});

	it("P2: a legitimate current route/model change does not re-attribute the unjoined historical observation to the new route", async () => {
		const sink: Sink = { observations: [] };
		const compact = makeSeam(sink, { providerId: "openai", modelId: "gpt-test" });
		await compact?.(
			ctxFor(msgs(1_000), {
				previousRequestInputTokens: 12_000,
				providerId: "openai",
				modelId: "gpt-test",
				preparationRequestId: "prep-P2",
			}),
		);

		const proj = sink.observations[0]?.predictivePressureProjection;
		expect(proj?.scope.providerId).toBe("openai");
		expect(proj?.scope.modelId).toBe("gpt-test");
		const provenance = (proj as unknown as { observedProvenance?: Record<string, unknown> })?.observedProvenance;
		expect(provenance?.status).toBe("UNJOINED_PRIOR_OBSERVATION");
		expect(provenance?.providerId).toBeUndefined();
		expect(provenance?.modelId).toBeUndefined();
	});

	it("P3: absent observed -> UNKNOWN provenance; a known zero is conserved", async () => {
		const sink: Sink = { observations: [] };
		const compact = makeSeam(sink);
		await compact?.(ctxFor(msgs(1_000), { previousRequestInputTokens: 0, preparationRequestId: "prep-P3-zero" }));
		await compact?.(ctxFor(msgs(1_000), { preparationRequestId: "prep-P3-absent" }));

		const zero = sink.observations[0]?.predictivePressureProjection;
		const absent = sink.observations[1]?.predictivePressureProjection;
		expect(zero?.observed.status).toBe("KNOWN");
		expect(zero?.observed.value).toBe(0);

		const absentProv = (absent as unknown as { observedProvenance?: Record<string, unknown> })?.observedProvenance;
		expect(absentProv?.status).toBe("UNKNOWN");
		const zeroProv = (zero as unknown as { observedProvenance?: Record<string, unknown> })?.observedProvenance;
		expect(zeroProv?.status).toBeDefined();
	});

	it("P4: a certified prior receipt is bound ONLY when supplied; same numeric value without a receipt is UNJOINED", () => {
		const withReceipt = projectPredictiveContextPressure({
			observedPromptInputTokens: 12_000,
			projectedNextPromptTokens: 1_500,
			effectiveMaxInputTokens: 200_000,
			thresholdTokens: 180_000,
			scope: { preparationRequestId: "prep-P4-current", providerId: "openai", modelId: "gpt-test" },
			observedReceipt: { receiptId: "req-prior-1", providerId: "anthropic", modelId: "claude-test" },
		} as never);
		const prov = (withReceipt as unknown as { observedProvenance?: Record<string, unknown> }).observedProvenance;
		expect(prov?.status).toBe("CERTIFIED_PRIOR_RECEIPT");
		expect(prov?.receiptId).toBe("req-prior-1");
		expect(prov?.providerId).toBe("anthropic");
		expect(prov?.modelId).toBe("claude-test");
		expect(prov?.sameScopeAsCurrent).toBe(false);

		const noReceipt = projectPredictiveContextPressure({
			observedPromptInputTokens: 12_000,
			projectedNextPromptTokens: 1_500,
			effectiveMaxInputTokens: 200_000,
			thresholdTokens: 180_000,
			scope: { preparationRequestId: "prep-P4-current", providerId: "openai", modelId: "gpt-test" },
		});
		const prov2 = (noReceipt as unknown as { observedProvenance?: Record<string, unknown> }).observedProvenance;
		expect(prov2?.status).toBe("UNJOINED_PRIOR_OBSERVATION");
		expect(prov2?.receiptId).toBeUndefined();
	});
});
