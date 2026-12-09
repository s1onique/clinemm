/**
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE (DEC-01) — PHASE B.
 *
 * THE RED WITNESS AT THE EXECUTION-STAGNATION DECISION BOUNDARY.
 *
 * WHAT THIS WITNESS ESTABLISHES
 * ------------------------------
 * The incumbent terminal snapshot carries CURRENT-STATE predicates only. It
 * cannot establish the DECISION HISTORY that produced them.
 *
 * THE OBSERVABILITY DEFICIENCY (NOT A PAUSE DEFECT)
 * ---------------------------------------------------
 * Two DISTINCT causal histories can end in IDENTICAL terminal accounting
 * values, and the incumbent export cannot tell them apart:
 *
 *   HISTORY A — an episode of unproductive rounds spent the EPISODE-scoped
 *                allowance, then a PRODUCTIVE round arrived (which resets the
 *                streak AND discharges the episode allowance but preserves the
 *                RUN-scoped ceiling), then a fresh episode exhausted the
 *                run-scoped ceiling.
 *
 *   HISTORY B — a single uninterrupted episode spent both allowances.
 *
 * At the terminal boundary both histories can present the same
 * `unproductiveRounds`, the same episode counter and the same run counter.
 * The incumbent `buildExecutionStagnationDecisionFacts()` reports exactly
 * those current-state values, so an independent reviewer of an exported
 * incident CANNOT tell which history occurred.
 *
 * This is NOT a RED for the historical ESFP-02 pause. The historical
 * reproduction and causal attribution remain frozen
 * (`HALT_RED_NOT_REPRODUCED` / `CAPTURE_INSUFFICIENT`). This witness
 * demonstrates an OBSERVABILITY deficiency: the relevant execution occurred,
 * but the incumbent exported evidence cannot establish its decision history.
 *
 * WHAT IS REAL HERE
 * -----------------
 *   - the REAL `AgentRuntime` and its REAL stagnation accounting;
 *   - the REAL production terminal authority
 *     (`decideExecutionStagnationTermination` from `@cline/shared`);
 *   - the REAL `modelBehaviorTraceSink` export channel.
 *
 * The model transport and the tool handler are synthetic; the tool inputs are
 * CLASSIFICATION INPUTS ONLY and are never executed as commands.
 */

import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	ModelBehaviorTraceObservation,
} from "@cline/shared";
import { decideExecutionStagnationTermination } from "@cline/shared";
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

/** A collecting trace sink. */
function makeCollectingSink(): {
	sink: NonNullable<
		Parameters<typeof createAgentRuntime>[0]["modelBehaviorTraceSink"]
	>;
	observations: Array<
		ModelBehaviorTraceObservation & { readonly kind: string }
	>;
} {
	const observations: Array<
		ModelBehaviorTraceObservation & { readonly kind: string }
	> = [];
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
	return { sink, observations };
}


/**
 * The PRODUCTION terminal authority shape, installed as the session factory
 * installs it (`apps/vscode/src/sdk/cline-session-factory.ts`).
 */
const PRODUCTION_POLICY = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const;

/**
 * A round that calls the recurrence tool and asks for another round.
 *
 * The recurrence tool is NOT command-shaped and its result carries no
 * `exitCode`/`ok`/`success` field, so the runtime's structural classifier
 * reads the round as an INSPECTION (`inspected`) — a successful read that
 * moved nothing. It is therefore UNPRODUCTIVE.
 */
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
 * A round that performs a SUCCESSFUL NATIVE EDIT and asks for another round.
 *
 * The edit tool's input carries `path` + `new_text`, so the runtime's
 * structural classifier reads the round as `edited` — PRODUCTIVE. It is the
 * round that RESETS the stagnation streak and DISCHARGES the episode-scoped
 * allowance, while PRESERVING the run-scoped ceiling.
 */
function productiveStep(index: number): (
	request: AgentModelRequest,
) => Iterable<AgentModelEvent> {
	return () => [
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
	];
}

/** The kind of round a scripted trajectory step performs. */
type RoundKind = "inspection" | "productive";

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

/**
 * Drive the REAL runtime through the given sequence of rounds.
 */
async function driveToExhaustion(options: {
	readonly rounds: readonly RoundKind[];
}): Promise<
	Array<ModelBehaviorTraceObservation & { readonly kind: string }>
> {
	const { sink, observations } = makeCollectingSink();
	const steps = options.rounds.map((kind, index) =>
		kind === "productive" ? productiveStep(index) : inspectionStep(index),
	);
	const runtime = createAgentRuntime({
		model: new ScriptedModel(steps),
		tools: TOOLS as never,
		systemPrompt: "test prompt",
		sessionId: "session-dec01-red",
		conversationId: "conv-dec01-red",
		modelBehaviorTraceSink: sink,
		maxIterations: options.rounds.length + 5,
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
	return observations;
}

/**
 * The terminal-abort payload of a driven trajectory.
 */
function terminalPayload(
	observations: Array<ModelBehaviorTraceObservation & { readonly kind: string }>,
): Record<string, unknown> {
	const aborts = observations.filter((o) => o.kind === "abort_requested");
	expect(aborts.length).toBe(1);
	return aborts[0]?.payload as Record<string, unknown>;
}

describe("ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE — DEC-01 RED witness", () => {
	it("the incumbent terminal snapshot carries CURRENT-STATE predicates only", async () => {
		// A single uninterrupted episode: inspections until the episode
		// allowance is spent and the run ceiling is spent.
		const observations = await driveToExhaustion({
			rounds: Array.from({ length: 25 }, () => "inspection" as const),
		});
		const payload = terminalPayload(observations);

		// The incumbent terminal facts ARE present and authoritative.
		expect(payload.abortOrigin).toBe("runtime_controlled_stop");
		expect(payload.stopAuthority).toBe("terminal_authority");
		expect(payload.stopReason).toBe(
			"execution_stagnation_recovery_exhausted",
		);
		expect(payload.stagnationUnproductiveRounds).toBe(
			PRODUCTION_POLICY.unproductiveRoundThreshold,
		);
		expect(payload.stagnationUnproductiveRoundThreshold).toBe(
			PRODUCTION_POLICY.unproductiveRoundThreshold,
		);
		expect(payload.stagnationMaxRecoveryInstructions).toBe(
			PRODUCTION_POLICY.maxRecoveryInstructions,
		);
		expect(payload.stagnationMaxTotalRecoveryInstructions).toBe(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		);
		expect(payload.stagnationRecoveryExhausted).toBe(true);

		// ---- THE OBSERVABILITY DEFICIENCY ----
		//
		// The incumbent evidence consists ONLY of current-state predicates and
		// current counters. There is NO record of:
		//
		//   - the PER-ROUND productivity verdicts that led to the streak;
		//   - the ACCOUNTING TRANSITIONS (before/after) as they were applied;
		//   - the IDENTITY of the progress observation that was accepted;
		//   - the ACTUAL reset events;
		//   - the RECOVERY INJECTION / CHARGE history;
		//   - WHICH recovery limit became exhausted FIRST.
		//
		// The incumbent source says so itself: the runtime "does not retain
		// the event history that would support it" for the reset event and
		// "does not retain the event history that would establish which bound
		// first" for the exhaustion ordering.
		const historyKeys = [
			"stagnationRoundVerdicts",
			"stagnationAccountingTransitions",
			"stagnationLastAcceptedProgress",
			"stagnationRecoveryInjections",
			"stagnationExhaustedAt",
		];
		for (const key of historyKeys) {
			expect(payload[key]).toBeUndefined();
		}
	});

	it("TWO DISTINCT causal histories end in IDENTICAL terminal snapshots", async () => {
		// HISTORY A — a PRODUCTIVE round arrives BEFORE the first injection,
		// so it RESETS the streak and DISCHARGES the episode allowance while
		// PRESERVING the run-scoped ceiling. A later episode then exhausts
		// the episode allowance again.
		//
		// The productive round MUST precede the first injection: the episode
		// allowance is spent at the FIRST injection, and a productive round
		// arriving after that point cannot discharge an already-spent
		// episode counter. Placing it at index 2 keeps both histories'
		// terminal accounting identical, which is exactly what makes the
		// pair discriminating.
		const historyA = await driveToExhaustion({
			rounds: [
				"inspection",
				"inspection",
				"productive",
				...Array.from({ length: 30 }, () => "inspection" as const),
			],
		});
		// HISTORY B — one uninterrupted episode spends both allowances.
		const historyB = await driveToExhaustion({
			rounds: Array.from({ length: 25 }, () => "inspection" as const),
		});

		const payloadA = terminalPayload(historyA);
		const payloadB = terminalPayload(historyB);

		// Both histories reach the SAME canonical terminal reason.
		expect(payloadA.stopReason).toBe(payloadB.stopReason);
		expect(payloadA.stopReason).toBe(
			"execution_stagnation_recovery_exhausted",
		);

		// And the incumbent evidence makes them INDISTINGUISHABLE.
		//
		// This is the decisive discriminator: the exported evidence carries
		// the same terminal accounting values for two histories whose
		// per-round verdicts, reset transitions and recovery-charge histories
		// genuinely DIFFER.
		expect(payloadA.stagnationUnproductiveRounds).toBe(
			payloadB.stagnationUnproductiveRounds,
		);
		expect(payloadA.stagnationEpisodeInstructionsInjected).toBe(
			payloadB.stagnationEpisodeInstructionsInjected,
		);
		expect(payloadA.stagnationRunInstructionsInjected).toBe(
			payloadB.stagnationRunInstructionsInjected,
		);
		expect(payloadA.stagnationCurrentlyExhaustedBy).toBe(
			payloadB.stagnationCurrentlyExhaustedBy,
		);
		expect(payloadA.stagnationLastRoundProductivity).toBe(
			payloadB.stagnationLastRoundProductivity,
		);

		// A reviewer CANNOT recover the history from the exported facts: there
		// is no field that says "a productive round was accepted here" and
		// therefore no field that says "the episode allowance was discharged
		// here".
		expect(payloadA.stagnationLastAcceptedProgress).toBeUndefined();
		expect(payloadA.stagnationAccountingTransitions).toBeUndefined();
		expect(payloadB.stagnationLastAcceptedProgress).toBeUndefined();
		expect(payloadB.stagnationAccountingTransitions).toBeUndefined();
	});
});
