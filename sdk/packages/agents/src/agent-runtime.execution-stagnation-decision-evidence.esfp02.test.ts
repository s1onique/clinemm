/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02 — W4.
 *
 * THE DECISION-EVIDENCE WITNESS AT THE CONTROLLED-STOP BOUNDARY.
 *
 * WHAT THIS WITNESS ESTABLISHES
 * -----------------------------
 * The incumbent controlled-stop diagnostic carries the IDENTITY-BOUND facts
 * that distinguish a JUSTIFIED `execution_stagnation_recovery_exhausted`
 * from an UNJUSTIFIED one.
 *
 * The stop reason says WHICH authority stopped the run. It does NOT say why
 * that authority believed the run was stagnant. Before this change the
 * exported incident could say "the terminal authority stopped the run
 * because the recovery was exhausted" and NOTHING more — it could not say
 * what the counters were, what thresholds they were compared against, what
 * the last accepted progress classification was, or whether that progress
 * had reset the accounting. Those are exactly the facts the ESFP-02
 * incident's attribution needed.
 *
 * WHAT IS REAL HERE
 * -----------------
 *   - the REAL `AgentRuntime` and its REAL stagnation accounting;
 *   - the REAL production terminal authority
 *     (`decideExecutionStagnationTermination` from `@cline/shared`);
 *   - the REAL `modelBehaviorTraceSink` export channel.
 *
 * The model transport and the tool handler are synthetic; the command
 * strings are CLASSIFICATION INPUTS ONLY and are never executed.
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

/** One round that calls the recurrence tool and asks for another round. */
function recurrenceStep(index: number): (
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
 * Drive the REAL runtime to the terminal-authority exhaustion.
 *
 * The trajectory is the INCUMBENT production fixture shape: a RECURRENCE
 * tool that answers with an error, driven for enough rounds to exhaust the
 * corrective-instruction allowance. The exhaustion is therefore reached
 * through the REAL runtime accounting, not a synthesised state.
 */
async function driveToExhaustion(options: {
	readonly rounds: number;
	readonly withPolicy: boolean;
}): Promise<Array<ModelBehaviorTraceObservation & { readonly kind: string }>> {
	const { sink, observations } = makeCollectingSink();
	const steps = Array.from({ length: options.rounds }, (_unused, index) =>
		recurrenceStep(index),
	);
	const runtime = createAgentRuntime({
		model: new ScriptedModel(steps),
		tools: [
			{
				name: "command_status",
				description: "recurrence tool",
				inputSchema: { type: "object", properties: {} },
				execute: async () => ({ status: "error", reason: "unknown_job" }),
			},
		],
		systemPrompt: "test prompt",
		sessionId: "session-esfp02-evidence",
		conversationId: "conv-esfp02-evidence",
		modelBehaviorTraceSink: sink,
		maxIterations: options.rounds,
		...(options.withPolicy
			? {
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
				}
			: {}),
	});
	await runtime.execute("do the thing");
	return observations;
}

describe("ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02 — W4 decision evidence", () => {
	it("the terminal-authority abort carries the IDENTITY-BOUND stagnation decision facts", async () => {
		const observations = await driveToExhaustion({
			rounds: 25,
			withPolicy: true,
		});
		const aborts = observations.filter((o) => o.kind === "abort_requested");
		// CARDINALITY FIRST: an assertion over an empty collection proves
		// nothing.
		expect(aborts.length).toBe(1);
		const payload = aborts[0]?.payload as Record<string, unknown>;

		// THE TERMINAL STOP DECISION IDENTITY — the incumbent facts.
		expect(payload.abortOrigin).toBe("runtime_controlled_stop");
		expect(payload.stopAuthority).toBe("terminal_authority");
		expect(payload.stopReason).toBe(
			"execution_stagnation_recovery_exhausted",
		);

		// THE STAGNATION AND RECOVERY COUNTERS.
		//
		// The EPISODE allowance (2) is the BINDING limit here, so the
		// run-scoped counter has also reached 2 — the two counters advance
		// together on every injection. The run-scoped counter is NOT 4: the
		// absolute ceiling of 4 was never reached, because the episode
		// allowance was exhausted FIRST.
		//
		// This is exactly the fact an exported incident needs: it says the
		// recovery stopped because the PER-EPISODE budget was spent, not
		// because the whole-run ceiling was.
		expect(payload.stagnationUnproductiveRounds).toBe(
			PRODUCTION_POLICY.unproductiveRoundThreshold,
		);
		expect(payload.stagnationEpisodeInstructionsInjected).toBe(
			PRODUCTION_POLICY.maxRecoveryInstructions,
		);
		expect(payload.stagnationRunInstructionsInjected).toBe(
			PRODUCTION_POLICY.maxRecoveryInstructions,
		);
		// The run-scoped counter is BELOW the absolute ceiling, which is what
		// identifies the EPISODE allowance as the binding limit.
		expect(
			(payload.stagnationRunInstructionsInjected as number) <
				(payload.stagnationMaxTotalRecoveryInstructions as number),
		).toBe(true);

		// THE EFFECTIVE THRESHOLDS.
		expect(payload.stagnationUnproductiveRoundThreshold).toBe(
			PRODUCTION_POLICY.unproductiveRoundThreshold,
		);
		expect(payload.stagnationMaxRecoveryInstructions).toBe(
			PRODUCTION_POLICY.maxRecoveryInstructions,
		);
		expect(payload.stagnationMaxTotalRecoveryInstructions).toBe(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		);

		// THE LAST ACCEPTED PROGRESS CLASSIFICATION.
		//
		// The recurrence tool is NOT command-shaped — its input is
		// `{jobId}`, not a `commands` array — so the runtime's structural
		// classifier reads it as an INSPECTION. Its result carries no
		// `exitCode`, `ok` or `success` field, so the outcome is MISSING
		// rather than failed. The round is therefore `inspected`: a
		// successful read that moved nothing.
		//
		// This is the production verdict, READ BACK — the witness does not
		// assert a verdict, it reads the one the seam produced.
		expect(payload.stagnationLastRoundProductivity).toBe("inspected");

		// THE CURRENT ACCOUNTING STATE AT THE DECISION BOUNDARY.
		//
		// These are CURRENT-STATE predicates, NOT historical reset events.
		// The streak had ADVANCED to the threshold at the decision boundary,
		// so the streak was not empty and the episode allowance was spent.
		expect(payload.stagnationStreakEmptyAtDecision).toBe(false);
		expect(payload.stagnationEpisodeAllowanceUndischargedAtDecision).toBe(
			false,
		);

		// THE RECOVERY OUTCOME AND EXHAUSTION REASON.
		expect(payload.stagnationRecoveryExhausted).toBe(true);
		expect(payload.stagnationAuthorizedInterventionReachable).toBe(false);
		// WHICH BUDGET IS CURRENTLY SPENT.
		//
		// The per-episode allowance is spent and the run-scoped counter is
		// below the absolute ceiling, so the episode allowance is reported.
		//
		// This is a CURRENT predicate with a FIXED precedence, not a record
		// of which budget bound first. The precedence is reported
		// explicitly so a consumer cannot read it as a historical
		// ordering.
		expect(payload.stagnationCurrentlyExhaustedBy).toBe("episode_allowance");
		expect(payload.stagnationExhaustionPredicatePrecedence).toBe(
			"episode_allowance_first",
		);
	});

	it("the facts are INERT when the stagnation policy is ABSENT", async () => {
		const observations = await driveToExhaustion({
			rounds: 25,
			withPolicy: false,
		});
		const aborts = observations.filter((o) => o.kind === "abort_requested");
		// Without the policy there is no terminal-authority stop at all.
		expect(aborts.length).toBe(0);
	});
});
