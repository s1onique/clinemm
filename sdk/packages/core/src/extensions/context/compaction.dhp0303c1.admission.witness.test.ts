/**
 * ACT-CLINEMM-DHP-03-03-C1-PRESSURE-LINEAGE-AND-ADMISSION-CORRESPONDENCE-CLOSURE-01
 * — W1.2 REAL-SEAM ADMISSION DISTINCTION companion witness.
 *
 * THE GAP THIS CORRECTS (P0 qualification claim discrepancy 2)
 * -----------------------------------------------------------
 * DHP-03-03's R6 reported a compaction STRATEGY DECLINE (below threshold,
 * `shouldCompact=false`) and labelled it a "denied candidate". That is a
 * PROJECTION-DECISION decline — NOT a demonstrated refusal of PHYSICAL provider
 * submission and NOT an admission/attempt lineage fact.
 *
 * WHAT THIS COMPANION ESTABLISHES AT THE REAL BOUNDARY
 * ----------------------------------------------------
 *   (a) the REAL compaction preparation seam produces the pressure projection
 *       observation for a DECLINED compaction, carrying its preparation
 *       identity — and the REAL HAA-04 preparation-attribution capture records
 *       that preparation as EVALUATED, `submitted=false`, NO certified attempt:
 *       a compaction decline is NOT a submitted attempt;
 *   (b) ONLY an ACTUAL certified submission/receipt transition (the real
 *       `observeSubmittedRequestLineage` with a certified attempt identity)
 *       makes the same preparation `submitted=true`.
 *
 * The full real-runtime offline admission/submission lineage (physical
 * admission ordering + denied attempt) is the unchanged HAA-04-03-C7 witness
 * (apps/vscode/src/sdk/__tests__/haa0403c7-final-submission-lineage.witness.test.ts),
 * reused with explicit identity correspondence in the evidence README.
 *
 * SYNTHETIC_REAL: deterministic benign fixtures; no provider call, no network.
 */
import type * as LlmsProviders from "@cline/llms";
import { type CompactionShadowObservation } from "@cline/shared";
import { beforeEach, describe, expect, it } from "vitest";
import {
	clearPreparationAttribution,
	getPreparationAttributionRecords,
	observePreparationAttribution,
	observeSubmittedRequestLineage,
	setPreparationAttributionCaptureArmed,
} from "../../observability/context-economics-preparation-capture";
import {
	type ContextPipelinePrepareTurnInput,
	createContextCompactionPrepareTurn,
} from "./compaction";

const SYSTEM_PROMPT = "You are a concise coding assistant.";
const TOOLS = [{ name: "read_files", description: "Read files", input_schema: { type: "object" } }];
const SESSION_ID = "session-dhp0303c1-adm";
const TASK_ID = "task-dhp0303c1-adm";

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
	overrides: { previousRequestInputTokens?: number; preparationRequestId?: string } = {},
): ContextPipelinePrepareTurnInput {
	return {
		agentId: "agent-dhp0303c1-adm",
		conversationId: TASK_ID,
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
			info: { id: "claude-test", maxInputTokens: 200_000 },
		},
		...(overrides.previousRequestInputTokens !== undefined
			? { previousRequestInputTokens: overrides.previousRequestInputTokens }
			: {}),
		...(overrides.preparationRequestId !== undefined
			? { preparationRequestId: overrides.preparationRequestId }
			: {}),
	} as unknown as ContextPipelinePrepareTurnInput;
}

function makeSeam(sink: CompactionShadowObservation[]) {
	return createContextCompactionPrepareTurn({
		providerId: "anthropic",
		modelId: "claude-test",
		providerConfig: { providerId: "anthropic", modelId: "claude-test" } as LlmsProviders.ProviderConfig,
		compaction: { enabled: true, strategy: "basic" },
		logger: undefined,
		sessionId: SESSION_ID,
		compactionShadowSink: {
			observeCompactionDecision: (o: CompactionShadowObservation) => {
				sink.push(o);
			},
		},
	});
}

beforeEach(() => {
	clearPreparationAttribution();
	setPreparationAttributionCaptureArmed(true);
});

describe("DHP-03-03-C1 W1.2 — real-seam admission distinction (compaction decline != submitted attempt)", () => {
	it("D1: a COMPACTION DECLINE produces a projection observation but is NOT a submitted attempt — a certified submission is required", async () => {
		const observations: CompactionShadowObservation[] = [];
		const compact = makeSeam(observations);
		const PREP = "prep-D1-declined";

		// (a) REAL compaction seam: below threshold -> compaction DECLINES.
		await compact?.(ctxFor(msgs(1_000), { previousRequestInputTokens: 5_000, preparationRequestId: PREP }));
		const obs = observations[0];
		expect(obs?.shouldCompact).toBe(false);
		expect(obs?.compactionInitiated).toBe(false);
		const proj = obs?.predictivePressureProjection;
		expect(proj?.scope.preparationRequestId).toBe(PREP);
		// The historical observation is UNJOINED at the real seam (no receipt).
		expect(proj?.observedProvenance.status).toBe("UNJOINED_PRIOR_OBSERVATION");

		// (b) REAL HAA-04 capture: the preparation is EVALUATED, NOT submitted.
		observePreparationAttribution({
			context: {
				sessionId: SESSION_ID,
				taskId: TASK_ID,
				preparationRequestId: PREP,
				providerId: "anthropic",
				modelId: "claude-test",
			},
			originalBytes: 100,
			projectedBytes: 90,
			compositeEdge: false,
			observedAt: 1,
		});
		let records = getPreparationAttributionRecords();
		expect(records).toHaveLength(1);
		expect(records[0]?.submitted).toBe(false); // a compaction decline is NOT a submission
		expect(records[0]?.classification).toBe("unknown");

		// (c) ONLY an actual certified submission/receipt makes it submitted.
		const bound = observeSubmittedRequestLineage({
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			preparationRequestId: PREP,
			attemptId: "ATT-CERTIFIED-1",
			providerId: "anthropic",
			modelId: "claude-test",
			observedAt: 2,
		});
		expect(bound).toBe(true);
		records = getPreparationAttributionRecords();
		expect(records[0]?.submitted).toBe(true);
		expect(records[0]?.classification).toBe("first-observation");
	});

	it("D2: a certified attempt with a FOREIGN task scope cannot bind — the decline stays unsubmitted", async () => {
		const observations: CompactionShadowObservation[] = [];
		const compact = makeSeam(observations);
		const PREP = "prep-D2-declined";
		await compact?.(ctxFor(msgs(1_000), { previousRequestInputTokens: 5_000, preparationRequestId: PREP }));
		expect(observations[0]?.shouldCompact).toBe(false);

		observePreparationAttribution({
			context: {
				sessionId: SESSION_ID,
				taskId: TASK_ID,
				preparationRequestId: PREP,
				providerId: "anthropic",
				modelId: "claude-test",
			},
			originalBytes: 100,
			projectedBytes: 90,
			compositeEdge: false,
			observedAt: 1,
		});
		// A submission with a FOREIGN task scope cannot bind (fail-closed).
		const bound = observeSubmittedRequestLineage({
			sessionId: SESSION_ID,
			taskId: "task-FOREIGN",
			preparationRequestId: PREP,
			attemptId: "ATT-CERTIFIED-2",
			providerId: "anthropic",
			modelId: "claude-test",
			observedAt: 2,
		});
		expect(bound).toBe(false);
		const records = getPreparationAttributionRecords();
		expect(records[0]?.submitted).toBe(false);
	});
});
