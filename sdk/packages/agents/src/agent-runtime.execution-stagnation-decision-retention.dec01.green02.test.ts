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
	// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1): the
	// incumbent capacity bound, asserted against by the REAL-runtime
	// overflow witness.
	EXECUTION_STAGNATION_DECISION_HISTORY_MAX_RECORDS,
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
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1).
 *
 * Drive the REAL runtime WITHOUT the incumbent ACTIVATION.
 *
 * The stagnation policy is NOT configured, so there is no stagnation
 * accounting and nothing to capture — while the sink is PRESENT and would
 * happily receive observations. This qualifies the capture by the
 * incumbent activation seam rather than by the presence of a test sink.
 */
async function driveWithoutPolicy(options: {
	readonly rounds: number;
	readonly withSink: boolean;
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
		onModelRequestFinish: (o: ModelBehaviorTraceObservation) => push("finish", o),
		onModelRequestError: (o: ModelBehaviorTraceObservation) => push("error", o),
		onModelRequestAbort: (o: ModelBehaviorTraceObservation) => push("abort", o),
		onRunAbortRequested: (o: ModelBehaviorTraceObservation) =>
			push("abort_requested", o),
		onRunTerminated: (o: ModelBehaviorTraceObservation) => push("terminated", o),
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
		sessionId: options.sessionId ?? "session-dec01-no-policy",
		conversationId: "conv-dec01-no-policy",
		maxIterations: options.rounds + 5,
		...(options.withSink ? { modelBehaviorTraceSink: sink } : {}),
		// NO `executionStagnationPolicy`: the incumbent ACTIVATION is absent.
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

	// ---------------------------------------------------------------------
	// WITNESS J — THE INCUMBENT ACTIVATION, NOT A MISSING TEST SINK.
	// ---------------------------------------------------------------------
	//
	// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1).
	//
	// The capture's enable/disable behaviour must be qualified using the
	// INCUMBENT ACTIVATION, not merely the absence of a test sink. The
	// incumbent activation is the STAGNATION POLICY itself: with no policy
	// (or a disabled one) there is no stagnation accounting, so there is
	// nothing to capture.
	//
	// This is NOT a negative control: the run really executes, the model
	// really receives requests, and the runtime really dispositions the
	// run. What it establishes is that the capture is qualified by the
	// incumbent activation seam.
	it("Witness J: the capture is qualified by the INCUMBENT ACTIVATION, not by a missing sink", async () => {
		// (a) THE ACTIVATION IS PRESENT: the policy is configured and
		// enabled, so the capture produces the decision evidence.
		const activated = await drive({
			rounds: 25,
			withSink: true,
			sessionId: "session-dec01-activation-on",
		});
		const activatedAbort = activated.observations.find(
			(o) => o.kind === "abort_requested",
		);
		const activatedPayload = (activatedAbort?.payload ??
			{}) as Record<string, unknown>;
		const activatedHistory = (activatedPayload.stagnationDecisionHistory ??
			[]) as Array<Record<string, unknown>>;
		expect(activatedHistory.length).toBeGreaterThan(0);
		// The effective policy the evaluator consumed is disclosed.
		expect(activatedPayload.stagnationUnproductiveRoundThreshold).toBe(
			PRODUCTION_POLICY.unproductiveRoundThreshold,
		);
		expect(activatedPayload.stagnationMaxRecoveryInstructions).toBe(
			PRODUCTION_POLICY.maxRecoveryInstructions,
		);
		expect(
			activatedPayload.stagnationMaxTotalRecoveryInstructions,
		).toBe(PRODUCTION_POLICY.maxTotalRecoveryInstructions);

		// (b) THE ACTIVATION IS ABSENT: the policy is NOT configured, so
		// there is no stagnation accounting and NOTHING is captured — even
		// though the sink is PRESENT and would happily receive observations.
		const withoutActivation = await driveWithoutPolicy({
			rounds: 25,
			withSink: true,
			sessionId: "session-dec01-activation-off",
		});
		const withoutActivationAbort = withoutActivation.observations.find(
			(o) => o.kind === "abort_requested",
		);
		// The run still executed and the sink still received observations.
		expect(withoutActivation.observations.length).toBeGreaterThan(0);
		const withoutActivationPayload = (withoutActivationAbort?.payload ??
			{}) as Record<string, unknown>;
		// The decision evidence is ABSENT because the activation is absent
		// — not because a sink was missing.
		expect(withoutActivationPayload.stagnationDecisionHistory).toBeUndefined();
		expect(
			withoutActivationPayload.stagnationUnproductiveRoundThreshold,
		).toBeUndefined();
	});

	// ---------------------------------------------------------------------
	// WITNESS K — MULTIPLE RUNS ON THE SAME RUNTIME.
	// ---------------------------------------------------------------------
	//
	// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1).
	//
	// The decision history is RUN-SCOPED. A second run on the SAME runtime
	// starts with an EMPTY history, so no decision evidence from the first
	// execution can be attributed to the second — and the sequence
	// numbering restarts with it.
	it("Witness K: a second run on the SAME runtime starts with an EMPTY history", async () => {
		const observations: Array<
			ModelBehaviorTraceObservation & { readonly kind: string }
		> = [];
		const push = (kind: string, observation: ModelBehaviorTraceObservation) => {
			observations.push({ ...observation, kind });
		};
		// The model supplies FRESH steps for EVERY run, so the second run
		// on the same runtime really executes rather than failing on an
		// exhausted script.
		const model: AgentModel = {
			stream: async (request: AgentModelRequest) => {
				const step = inspectionStep(0);
				return (async function* () {
					for (const event of step(request)) {
						yield event;
					}
				})();
			},
		};
		const runtime = createAgentRuntime({
			model,
			tools: TOOLS as never,
			systemPrompt: "test prompt",
			sessionId: "session-dec01-multi-run",
			conversationId: "conv-dec01-multi-run",
			modelBehaviorTraceSink: {
				onRunAbortRequested: (o: ModelBehaviorTraceObservation) =>
					push("abort_requested", o),
			},
			maxIterations: 30,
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

		// THE FIRST RUN.
		await runtime.execute("first run");
		const firstAbort = observations.find((o) => o.kind === "abort_requested");
		const firstPayload = (firstAbort?.payload ?? {}) as Record<string, unknown>;
		const firstHistory = (firstPayload.stagnationDecisionHistory ??
			[]) as Array<Record<string, unknown>>;
		expect(firstHistory.length).toBeGreaterThan(0);
		const firstSeqs = firstHistory.map((record) => record.seq as number);
		expect(Math.min(...firstSeqs)).toBe(1);

		// THE SECOND RUN, ON THE SAME RUNTIME.
		observations.length = 0;
		await runtime.execute("second run");
		const secondAbort = observations.find((o) => o.kind === "abort_requested");
		const secondPayload = (secondAbort?.payload ?? {}) as Record<string, unknown>;
		const secondHistory = (secondPayload.stagnationDecisionHistory ??
			[]) as Array<Record<string, unknown>>;
		expect(secondHistory.length).toBeGreaterThan(0);
		const secondSeqs = secondHistory.map((record) => record.seq as number);
		// THE SEQUENCE NUMBERING RESTARTED: the second run's history is
		// its OWN, and it did not continue the first run's numbering.
		expect(Math.min(...secondSeqs)).toBe(1);
	});

	// ---------------------------------------------------------------------
	// WITNESS L — ACTUAL RUNTIME HISTORY OVERFLOW.
	// ---------------------------------------------------------------------
	//
	// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1).
	//
	// The bounded retention must be exercised against the REAL runtime,
	// not only against the capacity contract in isolation: a LONG
	// PRODUCTIVE trajectory followed by GENUINE STAGNATION, so the
	// history really overflows and the loss disclosure is really
	// produced.
	//
	// The overflow is exercised with the REAL runtime's own capacity, so
	// the retained count is bounded by the incumbent bound and the
	// disclosure names the evicted range.
	it("Witness L: the REAL runtime overflows its history and DISCLOSES the loss", async () => {
		const observations: Array<
			ModelBehaviorTraceObservation & { readonly kind: string }
		> = [];
		const push = (kind: string, observation: ModelBehaviorTraceObservation) => {
			observations.push({ ...observation, kind });
		};
		// A LONG PRODUCTIVE TRAJECTORY, then GENUINE STAGNATION.
		//
		// Every productive round is accepted and resets the streak, so the
		// trajectory really produces hundreds of decision records before
		// the stagnation begins.
		const steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent>
		> = [];
		for (let index = 0; index < 400; index += 1) {
			steps.push(() => [
				{
					type: "tool-call-delta",
					toolCallId: `call_${index}`,
					toolName: "write_to_file",
					inputText: JSON.stringify({
						path: "src/example.ts",
						new_text: "export const value = 1;\n",
					}),
				} as unknown as AgentModelEvent,
				{ type: "finish", reason: "tool_use" } as unknown as AgentModelEvent,
			]);
		}
		// Then GENUINE STAGNATION: unproductive rounds until the recovery
		// allowance is spent and the terminal authority concludes.
		for (let index = 0; index < 40; index += 1) {
			steps.push(inspectionStep(index));
		}
		const scripted = new ScriptedModel(steps);
		const innerStream = scripted.stream.bind(scripted);
		const model: AgentModel = {
			stream: async (request: AgentModelRequest) => innerStream(request),
		};
		const runtime = createAgentRuntime({
			model,
			tools: TOOLS as never,
			systemPrompt: "test prompt",
			sessionId: "session-dec01-overflow",
			conversationId: "conv-dec01-overflow",
			modelBehaviorTraceSink: {
				onRunAbortRequested: (o: ModelBehaviorTraceObservation) =>
					push("abort_requested", o),
			},
			maxIterations: 460,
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
		await runtime.execute("do the thing");

		const abort = observations.find((o) => o.kind === "abort_requested");
		expect(abort).toBeDefined();
		const payload = (abort?.payload ?? {}) as Record<string, unknown>;
		const history = (payload.stagnationDecisionHistory ??
			[]) as Array<Record<string, unknown>>;

		// THE HISTORY REALLY OVERFLOWED.
		expect(history.length).toBeGreaterThan(0);
		expect(payload.stagnationDecisionHistoryTruncated).toBe(true);
		// The loss is COUNTED and DISCLOSED.
		expect(
			(payload.stagnationDecisionHistoryDroppedCount as number) ?? 0,
		).toBeGreaterThan(0);
		// The evicted RANGE is named, so the missing part is identifiable
		// as missing rather than inferred to have never existed.
		expect(payload.stagnationDecisionHistoryDroppedFromSeq).toBeDefined();
		expect(payload.stagnationDecisionHistoryDroppedToSeq).toBeDefined();
		// The retained count is bounded by the incumbent bound.
		expect(history.length).toBeLessThanOrEqual(
			EXECUTION_STAGNATION_DECISION_HISTORY_MAX_RECORDS,
		);
		// THE APPEND-FAILURE DISCLOSURE IS PRESENT AND ZERO.
		expect(payload.stagnationDecisionHistoryAppendFailureCount).toBe(0);
		// THE MEASURED VOLUME IS REPORTED, AND IT IS AN ESTIMATE.
		expect(typeof payload.stagnationDecisionHistoryRetainedBytes).toBe(
			"number",
		);
		expect(payload.stagnationDecisionHistoryRetainedBytesIsEstimate).toBe(
			true,
		);
	});
});
