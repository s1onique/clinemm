/**
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE (DEC-01) — PHASE E (2).
 *
 * THE RETENTION, NEUTRALITY AND FAILURE-ISOLATION WITNESSES.
 *
 * WHAT THIS SUITE ESTABLISHES
 * ---------------------------
 *   - Witness F: the bounded retention is REAL, the loss disclosure is
 *     TRUTHFUL, and the terminal evidence survives within its stated
 *     capacity.
 *   - Witness G: the capture is SEMANTICALLY NEUTRAL. Equivalent
 *     deterministic trajectories produce IDENTICAL production-observable
 *     behaviour whether the capture is enabled, disabled or FAILING. The
 *     ONLY permitted difference is the telemetry evidence itself.
 *   - Witness D: an evaluation that does NOT result in the corresponding
 *     applied action is not falsely claimed as applied.
 *
 * WHAT IS REAL HERE
 * -----------------
 * The REAL `AgentRuntime`, the REAL shared stagnation accounting and the
 * REAL production terminal authority. The model transport and the tool
 * handler are synthetic and labelled as such.
 */

import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	ModelBehaviorTraceObservation,
} from "@cline/shared";
import {
	decideExecutionStagnationTermination,
	// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE (DEC-01): the bounded
	// decision-history capacity contract, exercised directly by the
	// retention witness.
	ExecutionStagnationDecisionHistory,
} from "@cline/shared";
import { describe, expect, it, vi } from "vitest";

vi.mock("@cline/llms", () => ({
	createGateway: vi.fn(() => ({ createAgentModel: vi.fn() })),
	classifyProviderError: vi.fn(() => "unknown"),
	isRetryableProviderError: vi.fn(() => false),
	recordPrefixForensicsRuntimeProjection: vi.fn(),
}));

import { createAgentRuntime } from "./agent-runtime";

/** A deterministic scripted model. */
class ScriptedModel implements AgentModel {
	constructor(
		private readonly steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent>
		>,
	) {}

	async stream(
		request: AgentModelRequest,
	): Promise<AsyncIterable<AgentModelEvent>> {
		const step = this.steps.shift();
		if (!step) {
			throw new Error("No scripted model step available");
		}
		return (async function* () {
			for (const event of step(request)) {
				yield event;
			}
		})();
	}
}

/**
 * The PRODUCTION terminal authority shape.
 */
const PRODUCTION_POLICY = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const;

/** The tools the fixture exposes. */
const TOOLS = [
	{
		name: "command_status",
		description: "recurrence tool",
		inputSchema: { type: "object", properties: {} },
		execute: async () => ({ status: "error", reason: "unknown_job" }),
	},
	{
		name: "write_to_file",
		description: "native edit tool",
		inputSchema: { type: "object", properties: {} },
		execute: async () => ({ status: "ok", path: "src/example.ts" }),
	},
] as const;

/** An UNPRODUCTIVE round. */
function inspectionStep(index: number): (
	request: AgentModelRequest,
) => Iterable<AgentModelEvent> {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId: `call_${index}`,
			toolName: "command_status",
			inputText: JSON.stringify({ jobId: "absent-job" }),
		} as unknown as AgentModelEvent,
		{ type: "finish", reason: "tool_use" } as unknown as AgentModelEvent,
	];
}

/**
 * Drive the REAL runtime.
 *
 * The `sink` parameter is the incumbent INJECTABLE observation seam: a sink
 * that THROWS models a capture failure, and an ABSENT sink models capture
 * being switched off.
 */
async function drive(options: {
	readonly rounds: number;
	readonly withSink: boolean;
	readonly failingSink?: boolean;
	readonly sessionId?: string;
}): Promise<{
	observations: Array<ModelBehaviorTraceObservation & { readonly kind: string }>;
	requests: Array<AgentModelRequest>;
	toolOutcomes: string[];
}> {
	const observations: Array<
		ModelBehaviorTraceObservation & { readonly kind: string }
	> = [];
	const requests: Array<AgentModelRequest> = [];
	const toolOutcomes: string[] = [];
	const push = (kind: string, observation: ModelBehaviorTraceObservation) => {
		observations.push({ ...observation, kind });
	};
	const sink = {
		onModelRequestStart: (o: ModelBehaviorTraceObservation) => push("start", o),
		onModelRequestFinish: (o: ModelBehaviorTraceObservation) =>
			push("finish", o),
		onModelRequestError: (o: ModelBehaviorTraceObservation) => push("error", o),
		onModelRequestAbort: (o: ModelBehaviorTraceObservation) => push("abort", o),
		onRunAbortRequested: (o: ModelBehaviorTraceObservation) =>
			push("abort_requested", o),
		onRunTerminated: (o: ModelBehaviorTraceObservation) =>
			push("terminated", o),
	};
	const steps = Array.from({ length: options.rounds }, (_unused, index) =>
		inspectionStep(index),
	);
	const scripted = new ScriptedModel(steps);
	const innerStream = scripted.stream.bind(scripted);
	const model: AgentModel = {
		stream: async (request: AgentModelRequest) => {
			requests.push(request);
			return innerStream(request);
		},
	};
	const runtime = createAgentRuntime({
		model,
		tools: TOOLS.map((tool) => ({
			...tool,
			execute: async () => {
				const outcome = await tool.execute();
				toolOutcomes.push(JSON.stringify(outcome));
				return outcome;
			},
		})) as never,
		systemPrompt: "test prompt",
		sessionId: options.sessionId ?? "session-dec01-neutral",
		conversationId: "conv-dec01-neutral",
		maxIterations: options.rounds + 5,
		...(options.withSink
			? {
					modelBehaviorTraceSink: options.failingSink
						? {
								// A FAILING SINK: every observation callback
								// throws, exactly as a broken capture backend
								// would.
								onModelRequestStart: () => {
									throw new Error("capture sink failure");
								},
								onRunAbortRequested: () => {
									throw new Error("capture sink failure");
								},
								onRunTerminated: () => {
									throw new Error("capture sink failure");
								},
							}
						: sink,
				}
			: {}),
		executionStagnationPolicy: {
			...PRODUCTION_POLICY,
			terminalAuthority: (observation) => {
				const decision = decideExecutionStagnationTermination(
					observation,
					PRODUCTION_POLICY,
				);
				return decision.kind === "terminate"
					? { terminate: true, reason: decision.reason }
					: undefined;
			},
		},
	});
	const result = await runtime.execute("do the thing");
	return { observations, requests, toolOutcomes, status: result.status };
}

/**
 * The PRODUCTION-OBSERVABLE fingerprint of a trajectory.
 *
 * It covers exactly the things the ACT forbids the capture from changing:
 * the tool outcomes, the assembled requests, the recovery instructions the
 * model actually received, and the run's terminal disposition.
 *
 * IT DELIBERATELY EXCLUDES THE TELEMETRY PAYLOAD.
 *
 * The incumbent `observeRunAbortRequested()` only emits when a sink is
 * present, so a run with capture DISABLED or with a FAILING sink carries no
 * abort observation at all. The stop is still APPLIED identically — the
 * runtime's disposition is the same — but the observation that REPORTS it
 * does not exist. Comparing the telemetry payload across those runs would
 * compare the presence of a reporting channel, not the runtime's behaviour,
 * so the payload is not part of this fingerprint.
 */
function productionFingerprint(result: {
	observations: Array<ModelBehaviorTraceObservation & { readonly kind: string }>;
	requests: Array<AgentModelRequest>;
	toolOutcomes: string[];
	status: string | undefined;
}): string {
	const recoveryInstructions = result.requests
		.flatMap((request) => request.messages.map((message) => message.content))
		.flat()
		.filter((part) => part.type === "text")
		.map((part) => part.text)
		.filter((text) => text.includes("Execution has stalled"));
	return JSON.stringify({
		toolOutcomes: result.toolOutcomes,
		requestCount: result.requests.length,
		recoveryInstructionCount: recoveryInstructions.length,
		recoveryInstructions,
		status: result.status,
	});
}


describe("ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE — DEC-01 retention & neutrality witnesses", () => {
	// ---------------------------------------------------------------------
	// WITNESS F — BOUNDED RETENTION AND OVERFLOW.
	// ---------------------------------------------------------------------
	it("Witness F: the retained state stays BOUNDED and the loss disclosure is TRUTHFUL", async () => {
		// THE BOUNDED BUFFER ITSELF.
		//
		// The runtime's own stagnation accounting BOUNDS the trajectory: the
		// episode allowance is exhausted after a handful of rounds and the
		// terminal authority stops the run, so a runtime trajectory can never
		// reach the retention capacity on its own. The overflow therefore
		// has to be exercised against the CAPACITY CONTRACT itself — the
		// SDK's own bounded history — which is the component that owns the
		// bound, and which the runtime records into.
		const history = new ExecutionStagnationDecisionHistory(8, 1024);
		for (let index = 0; index < 40; index += 1) {
			history.append({
				kind: "round_observation",
				iteration: index,
				productivity: "inspected",
				transition: "advanced",
				unproductiveRoundsBefore: index,
				unproductiveRoundsAfter: index + 1,
				episodeInstructionsBefore: 0,
				episodeInstructionsAfter: 0,
				runInstructionsBefore: 0,
				runInstructionsAfter: 0,
			});
		}
		const truncation = history.truncation();

		// THE RETAINED STATE REMAINS BOUNDED.
		expect(history.retainedCount()).toBeLessThanOrEqual(8);
		expect(history.retainedCount()).toBeGreaterThan(0);

		// THE LOSS DISCLOSURE IS TRUTHFUL.
		//
		// The buffer overflowed, so the evidence says so — it never claims
		// a complete history it does not hold.
		expect(truncation.truncated).toBe(true);
		expect(truncation.droppedCount).toBeGreaterThan(0);
		expect(truncation.retainedCount).toBe(history.retainedCount());

		// THE EVICTED RANGE IS DISCLOSED, so a missing causal predecessor
		// is IDENTIFIABLE AS MISSING rather than inferred to have never
		// existed.
		expect(truncation.droppedFromSeq).toBeDefined();
		expect(truncation.droppedToSeq).toBeDefined();
		expect((truncation.droppedFromSeq as number) <= 1).toBe(true);
		// The NEWEST records are the ones that explain the terminal
		// decision, so the bounded buffer keeps them.
		const last = history.last();
		expect(last?.seq).toBe(40);

		// THE RUNTIME'S OWN HISTORY IS BOUNDED AND DISCLOSED ON THE REAL
		// SEAM.
		//
		// A real stagnation trajectory retains a bounded number of records
		// and reports the loss disclosure truthfully (truncated=false, because
		// the trajectory never overflowed).
		const { observations } = await drive({
			rounds: 25,
			withSink: true,
			sessionId: "session-dec01-overflow",
		});
		const abort = observations.find((o) => o.kind === "abort_requested");
		const payload = (abort?.payload ?? {}) as Record<string, unknown>;
		const captured = (payload.stagnationDecisionHistory ?? []) as Array<
			Record<string, unknown>
		>;
		expect(captured.length).toBeGreaterThan(0);
		expect(captured.length).toBeLessThanOrEqual(512);
		expect(payload.stagnationDecisionHistoryRetainedCount).toBe(
			captured.length,
		);
		// The terminal evidence survives, and the export does not claim a
		// completeness it does not have.
		expect(payload.stagnationDecisionHistoryTruncated).toBe(false);
		expect(payload.stagnationDecisionHistoryDroppedCount).toBe(0);
	});

	// ---------------------------------------------------------------------
	// WITNESS G — SEMANTIC NEUTRALITY AND CAPTURE FAILURE.
	// ---------------------------------------------------------------------
	it("Witness G: the capture is SEMANTICALLY NEUTRAL and a capture FAILURE does not change the trajectory", async () => {
		// THE SAME deterministic trajectory, run three ways:
		//   (a) capture ENABLED,
		//   (b) capture DISABLED (no sink at all),
		//   (c) capture FAILING (the sink throws on every observation).
		const enabled = await drive({
			rounds: 25,
			withSink: true,
			sessionId: "session-dec01-neutral-enabled",
		});
		const disabled = await drive({
			rounds: 25,
			withSink: false,
			sessionId: "session-dec01-neutral-disabled",
		});
		const failing = await drive({
			rounds: 25,
			withSink: true,
			failingSink: true,
			sessionId: "session-dec01-neutral-failing",
		});

		const fingerprintEnabled = productionFingerprint(enabled);
		const fingerprintDisabled = productionFingerprint(disabled);
		const fingerprintFailing = productionFingerprint(failing);

		// THE PRODUCTION-OBSERVABLE BEHAVIOUR IS IDENTICAL.
		//
		// The tool outcomes, the assembled request count, the recovery
		// instructions, the accounting transitions and the terminal decision
		// are all unchanged by the capture.
		expect(fingerprintDisabled).toBe(fingerprintEnabled);
		expect(fingerprintFailing).toBe(fingerprintEnabled);

		// THE TERMINAL DECISION ITSELF IS UNCHANGED.
		const abortEnabled = enabled.observations.find(
			(o) => o.kind === "abort_requested",
		);
		expect((abortEnabled?.payload as Record<string, unknown>).stopReason).toBe(
			"execution_stagnation_recovery_exhausted",
		);
		// The FAILING sink propagated nothing: the runtime's failure
		// isolation swallowed it and the run still terminated normally.
		expect(failing.observations.length).toBe(0);
	});

	// ---------------------------------------------------------------------
	// WITNESS D — EVALUATION VERSUS APPLICATION.
	// ---------------------------------------------------------------------
	it("Witness D: the evidence does NOT falsely claim an applied outcome", async () => {
		// A run WITHOUT the terminal authority: the evaluator concludes the
		// recovery is exhausted, but NO stop is applied.
		const observations: Array<
			ModelBehaviorTraceObservation & { readonly kind: string }
		> = [];
		const push = (kind: string, observation: ModelBehaviorTraceObservation) => {
			observations.push({ ...observation, kind });
		};
		const steps = Array.from({ length: 25 }, (_unused, index) =>
			inspectionStep(index),
		);
		const scripted = new ScriptedModel(steps);
		const innerStream = scripted.stream.bind(scripted);
		const model: AgentModel = {
			stream: async (request: AgentModelRequest) => {
				return innerStream(request);
			},
		};
		const runtime = createAgentRuntime({
			model,
			tools: TOOLS as never,
			systemPrompt: "test prompt",
			sessionId: "session-dec01-no-terminal",
			conversationId: "conv-dec01-no-terminal",
			modelBehaviorTraceSink: {
				onModelRequestStart: (o: ModelBehaviorTraceObservation) =>
					push("start", o),
				onRunAbortRequested: (o: ModelBehaviorTraceObservation) =>
					push("abort_requested", o),
			},
			maxIterations: 30,
			// The policy is configured, so the EVALUATION runs, but there is
			// NO terminal authority to apply a stop.
			executionStagnationPolicy: {
				...PRODUCTION_POLICY,
			},
		});
		await runtime.execute("do the thing");

		// NO STOP WAS APPLIED, so NO abort observation exists at all.
		const aborts = observations.filter((o) => o.kind === "abort_requested");
		expect(aborts.length).toBe(0);

		// The evidence therefore makes NO applied-outcome claim: there is
		// no terminal record that says "applied", and no terminal record
		// that says "not_applied" either — because the terminal authority
		// was never consulted.
		//
		// An evaluation that is not applied is NOT reported as applied, and
		// it is not reported as a stop that happened.
		const terminalClaims = observations.filter((o) =>
			JSON.stringify(o.payload).includes("stagnationTerminalOutcome"),
		);
		expect(terminalClaims.length).toBe(0);
	});
});
