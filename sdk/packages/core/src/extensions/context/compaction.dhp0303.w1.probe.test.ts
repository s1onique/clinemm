/**
 * ACT-CLINEMM-DHP-03-03-PREDICTIVE-CONTEXT-PRESSURE-PROJECTION-01 — W1 real-seam
 * probe (CHARACTERIZATION + DESIRED-CONTRACT RED).
 *
 * Drives the REAL production preparation seam
 * (`createContextCompactionPrepareTurn`) with a prepared candidate that
 * MATERIALLY DIFFERS from the last submitted request:
 *
 *   - the last submitted request had a provider-REPORTED input occupancy of
 *     `previousRequestInputTokens` (observed), and
 *   - the candidate being prepared now carries a larger model-facing surface,
 *     so its estimate differs.
 *
 * Every value is read back from production; nothing is hand-computed.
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
	{
		name: "read_files",
		description: "Read files",
		input_schema: { type: "object" },
	},
];

/** Build a provider-visible transcript of a chosen size. */
function messagesForEstimatedTokens(targetInputTokens: number): LlmsProviders.Message[] {
	const filler = "x".repeat(Math.max(0, targetInputTokens * 3));
	const messages: LlmsProviders.Message[] = [];
	for (let index = 0; index < 4; index += 1) {
		messages.push({ role: "user", content: `question ${index} ${filler}` });
		messages.push({ role: "assistant", content: `answer ${index} ${filler}` });
	}
	return messages;
}

function contextFor(
	messages: LlmsProviders.Message[],
	overrides: {
		previousRequestInputTokens?: number;
		preparationRequestId?: string;
		maxInputTokens?: number;
	} = {},
): ContextPipelinePrepareTurnInput {
	return {
		agentId: "agent-dhp0303",
		conversationId: "conv-dhp0303",
		parentAgentId: null,
		iteration: 1,
		abortSignal: new AbortController().signal,
		systemPrompt: SYSTEM_PROMPT,
		tools: TOOLS,
		messages,
		apiMessages: messages,
		model: {
			id: "claude-test",
			provider: "anthropic",
			info: { id: "claude-test", maxInputTokens: overrides.maxInputTokens ?? 200_000 },
		},
		...(overrides.previousRequestInputTokens !== undefined
			? { previousRequestInputTokens: overrides.previousRequestInputTokens }
			: {}),
		...(overrides.preparationRequestId !== undefined
			? { preparationRequestId: overrides.preparationRequestId }
			: {}),
	} as unknown as ContextPipelinePrepareTurnInput;
}

interface ProbeSink {
	observations: CompactionShadowObservation[];
	diagnostics: Array<Record<string, unknown>>;
}

function makeSeam(sink: ProbeSink) {
	return createContextCompactionPrepareTurn({
		providerId: "anthropic",
		modelId: "claude-test",
		providerConfig: {
			providerId: "anthropic",
			modelId: "claude-test",
		} as LlmsProviders.ProviderConfig,
		compaction: { enabled: true, strategy: "basic" },
		logger: undefined,
		sessionId: "session-dhp0303",
		compactionShadowSink: {
			observeCompactionDecision: (observation: CompactionShadowObservation) => {
				sink.observations.push(observation);
			},
		},
		modelBehaviorTraceSink: {
			isTraceEnabled: () => true,
			onCompactionDiagnostics: (observation: { payload: Record<string, unknown> }) => {
				sink.diagnostics.push(observation.payload);
			},
		} as never,
	});
}

describe("DHP-03-03 W1 — predictive context pressure over the real preparation seam", () => {
	it("characterizes the incumbent: projected estimate and observed prior input on the REAL seam", async () => {
		const sink: ProbeSink = { observations: [], diagnostics: [] };
		const compact = makeSeam(sink);

		const candidateMessages = messagesForEstimatedTokens(1_500);
		const projected = estimateRequestInputTokens({
			systemPrompt: SYSTEM_PROMPT,
			messages: candidateMessages,
			tools: TOOLS,
		});
		const OBSERVED_PRIOR = 12_000;

		await compact?.(
			contextFor(candidateMessages, {
				previousRequestInputTokens: OBSERVED_PRIOR,
				preparationRequestId: "prep-dhp0303-0001",
			}),
		);

		expect(sink.observations).toHaveLength(1);
		const obs = sink.observations[0];

		// The shadow observation's `requestInputTokens` IS the projection of the
		// prepared candidate (read back from the incumbent estimator).
		expect(obs.requestInputTokens).toBe(projected);
		expect(obs.requestInputTokens).not.toBe(OBSERVED_PRIOR);
		expect(obs.preparationRequestId).toBe("prep-dhp0303-0001");
		expect(obs.maxInputTokens).toBeGreaterThan(0);

		// Diagnostics separately carry the observed prior provider input and the
		// projected estimate.
		const diag = sink.diagnostics[0];
		expect(diag.actualPreviousInputTokens).toBe(OBSERVED_PRIOR);
		expect(diag.requestInputTokens).toBe(projected);

		// CHARACTERIZATION of the gap: the shadow-observation contract exposes
		// the PROJECTION (`requestInputTokens`) but carries NO field that
		// separately states the provider-observed prior occupancy.
		const observationKeys = Object.keys(obs);
		expect(observationKeys).not.toContain("observedPromptInputTokens");
		expect(observationKeys).not.toContain("observedPrompt");
		expect(observationKeys).not.toContain("projectedNextPrompt");
		expect(typeof obs.underestimateFactor).toBe("number");
	});

	it("DESIRED CONTRACT (RED): the shadow observation must separately scope observed vs projected pressure", async () => {
		const sink: ProbeSink = { observations: [], diagnostics: [] };
		const compact = makeSeam(sink);
		const candidateMessages = messagesForEstimatedTokens(1_500);
		const projected = estimateRequestInputTokens({
			systemPrompt: SYSTEM_PROMPT,
			messages: candidateMessages,
			tools: TOOLS,
		});
		const OBSERVED_PRIOR = 12_000;

		await compact?.(
			contextFor(candidateMessages, {
				previousRequestInputTokens: OBSERVED_PRIOR,
				preparationRequestId: "prep-dhp0303-0002",
			}),
		);

		const obs = sink.observations[0] as unknown as Record<string, unknown>;

		// DESIRED: a typed, separately-scoped predictive pressure projection is
		// present on the shadow observation surface, distinguishing the
		// provider-observed prior prompt from the projected next prompt, with an
		// explicit estimate basis, and an identity-bound preparation scope.
		const predictive = obs.predictivePressureProjection as
			| {
					observed: { status: string; value: number | undefined };
					projected: { status: string; value: number | undefined; basis: string; coverage: string };
					scope: { preparationRequestId: string | undefined; routeModel: string };
			  }
			| undefined;
		expect(predictive).toBeDefined();
		expect(predictive?.observed.status).toBe("KNOWN");
		expect(predictive?.observed.value).toBe(OBSERVED_PRIOR);
		expect(predictive?.projected.value).toBe(projected);
		expect(predictive?.projected.basis).toBeTruthy();
		expect(predictive?.scope.preparationRequestId).toBe("prep-dhp0303-0002");
	});
});
