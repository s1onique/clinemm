/**
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE (DEC-01) — PHASE E.
 *
 * THE GREEN WITNESSES AT THE EXECUTION-STAGNATION DECISION BOUNDARY.
 *
 * WHAT THIS SUITE ESTABLISHES
 * ---------------------------
 * That the DECISION HISTORY is actually captured — not reconstructed — and
 * that it is captured at the production boundaries that took the decisions.
 *
 * THE RED WITNESS THIS SUITE ANSWERS
 * ------------------------------------
 * `agent-runtime.execution-stagnation-decision-history.dec01.red01.test.ts`
 * established that the incumbent terminal snapshot cannot distinguish two
 * histories whose terminal accounting is IDENTICAL. This suite establishes
 * that the captured evidence DOES distinguish them.
 *
 * WHAT IS REAL HERE
 * -----------------
 *   - the REAL `AgentRuntime` and its REAL stagnation accounting;
 *   - the REAL production terminal authority
 *     (`decideExecutionStagnationTermination` from `@cline/shared`);
 *   - the REAL `modelBehaviorTraceSink` export channel.
 *
 * The model transport and the tool handler are synthetic; the tool inputs
 * are CLASSIFICATION INPUTS ONLY and are never executed as commands.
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

/** A collecting trace sink that also records the assembled requests. */
function makeCollectingSink(): {
	sink: NonNullable<
		Parameters<typeof createAgentRuntime>[0]["modelBehaviorTraceSink"]
	>;
	observations: Array<
		ModelBehaviorTraceObservation & { readonly kind: string }
	>;
	requests: Array<AgentModelRequest>;
} {
	const observations: Array<
		ModelBehaviorTraceObservation & { readonly kind: string }
	> = [];
	const requests: Array<AgentModelRequest> = [];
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
	return { sink, observations, requests };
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
 * An UNPRODUCTIVE round: a non-command-shaped tool whose result carries no
 * execution outcome. The runtime classifies it as `inspected`.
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
 * A PRODUCTIVE round: a native edit whose input carries `path` +
 * `new_text`. The runtime classifies it as `edited`.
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

/** The shape of one captured decision-history record. */
interface HistoryRecord {
	readonly kind: string;
	readonly seq: number;
	readonly iteration: number;
	readonly productivity?: string;
	readonly progressAccepted?: boolean;
	readonly transition?: string;
	readonly unproductiveRoundsBefore?: number;
	readonly unproductiveRoundsAfter?: number;
	readonly episodeInstructionsBefore?: number;
	readonly episodeInstructionsAfter?: number;
	readonly runInstructionsBefore?: number;
	readonly runInstructionsAfter?: number;
	readonly evaluationReason?: string;
	readonly attempt?: number;
}

/**
 * Drive the REAL runtime through the given sequence of rounds.
 */
async function drive(options: {
	readonly rounds: readonly RoundKind[];
	readonly sessionId?: string;
	readonly maxIterations?: number;
}): Promise<{
	observations: Array<ModelBehaviorTraceObservation & { readonly kind: string }>;
	requests: Array<AgentModelRequest>;
}> {
	const { sink, observations, requests } = makeCollectingSink();
	const steps = options.rounds.map((kind, index) =>
		kind === "productive" ? productiveStep(index) : inspectionStep(index),
	);
	// The ASSEMBLED requests are captured at the model's own stream
	// boundary, so the injection witness asserts on the request the
	// transport ACTUALLY received — not on an internal intent.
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
		tools: TOOLS as never,
		systemPrompt: "test prompt",
		sessionId: options.sessionId ?? "session-dec01-green",
		conversationId: "conv-dec01-green",
		modelBehaviorTraceSink: sink,
		maxIterations: options.maxIterations ?? options.rounds.length + 5,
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
	return { observations, requests };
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

/**
 * The captured decision history of a terminal-abort payload.
 */
function historyOf(payload: Record<string, unknown>): HistoryRecord[] {
	return (payload.stagnationDecisionHistory ?? []) as HistoryRecord[];
}


describe("ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE — DEC-01 GREEN witnesses", () => {
	// ---------------------------------------------------------------------
	// WITNESS A — ACTUAL PROGRESS ACCOUNTING.
	// ---------------------------------------------------------------------
	it("Witness A: the ACTUAL per-round verdicts, accounting transitions and accepted-progress identity survive capture", async () => {
		const { observations } = await drive({
			// The productive round arrives at index 2, BEFORE the first
			// injection. It therefore RESETS the streak and DISCHARGES the
			// episode allowance while PRESERVING the run-scoped ceiling,
			// and the trajectory still goes on to a genuine exhaustion.
			rounds: [
				"inspection",
				"inspection",
				"productive",
				...Array.from({ length: 30 }, () => "inspection" as const),
			],
			maxIterations: 35,
		});
		const payload = terminalPayload(observations);
		const history = historyOf(payload);

		// THE PER-ROUND PRODUCTIVITY VERDICTS survive capture.
		const rounds = history.filter((r) => r.kind === "round_observation");
		expect(rounds.length).toBeGreaterThanOrEqual(8);
		expect(rounds[0]?.productivity).toBe("inspected");
		expect(rounds[2]?.productivity).toBe("edited");
		expect(rounds[3]?.productivity).toBe("inspected");

		// THE ACTUAL BEFORE/AFTER ACCOUNTING TRANSITIONS survive capture.
		//
		// The productive round at index 2 RESET the streak: the streak went
		// 2 -> 0. A current-state predicate could never establish that.
		const reset = rounds.find((r) => r.transition === "streak_reset");
		expect(reset).toBeDefined();
		expect(reset?.unproductiveRoundsBefore).toBe(2);
		expect(reset?.unproductiveRoundsAfter).toBe(0);

		// The streak ADVANCED on the unproductive rounds.
		const advanced = rounds.filter((r) => r.transition === "advanced");
		expect(advanced.length).toBeGreaterThanOrEqual(4);
		expect(advanced[0]?.unproductiveRoundsBefore).toBe(0);
		expect(advanced[0]?.unproductiveRoundsAfter).toBe(1);

		// THE OBSERVED RESET HAS THE CORRECT TRIGGERING IDENTITY.
		//
		// The progress-acceptance record names the round whose verdict was
		// accepted. It is NOT a current-state predicate: it is the identity
		// of the ACCEPTED round.
		const acceptances = history.filter((r) => r.kind === "progress_acceptance");
		expect(acceptances.length).toBe(1);
		expect(acceptances[0]?.iteration).toBe(rounds[2]?.iteration);
		expect(acceptances[0]?.productivity).toBe("edited");
		expect(acceptances[0]?.progressAccepted).toBe(true);
		expect(acceptances[0]?.unproductiveRoundsBefore).toBe(2);
		expect(acceptances[0]?.unproductiveRoundsAfter).toBe(0);
		// The episode allowance was DISCHARGED by the accepted progress.
		expect(acceptances[0]?.episodeInstructionsAfter).toBe(0);

		// THE LAST ACCEPTED PROGRESS REFERENCE identifies the accepted round.
		expect(payload.stagnationLastAcceptedProgressIteration).toBe(
			rounds[2]?.iteration,
		);
		expect(payload.stagnationLastAcceptedProgressProductivity).toBe("edited");
		expect(payload.stagnationLastAcceptedProgressSeq).toBe(
			acceptances[0]?.seq,
		);

		// THE WITNESS MUST FAIL IF THE HISTORICAL RESET EVIDENCE IS REPLACED
		// WITH A CURRENT-STATE PREDICATE.
		//
		// The incumbent terminal snapshot reports
		// `stagnationStreakEmptyAtDecision`. The captured history must
		// additionally carry the TRANSITION that reset the streak, and the
		// acceptance record that identifies its cause.
		expect(payload.stagnationStreakEmptyAtDecision).toBe(false);
		expect(reset?.unproductiveRoundsBefore).toBeGreaterThan(0);
		expect(acceptances.length).toBe(1);
	});
});


describe("ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE — DEC-01 GREEN witnesses (2)", () => {
	// ---------------------------------------------------------------------
	// WITNESS B — RECOVERY FOLLOWED BY PROGRESS.
	// ---------------------------------------------------------------------
	it("Witness B: a recovery instruction is genuinely INJECTED, CHARGED, and the later productive round is identified", async () => {
		const { observations, requests } = await drive({
			// The trajectory spends the EPISODE allowance first, then a
			// PRODUCTIVE round arrives, then the later episode exhausts the
			// run-scoped ceiling. The productive round therefore follows a
			// REAL injection and the trajectory still terminates genuinely.
			rounds: [
				...Array.from({ length: 6 }, () => "inspection" as const),
				"productive",
				...Array.from({ length: 30 }, () => "inspection" as const),
			],
			maxIterations: 40,
		});
		const payload = terminalPayload(observations);
		const history = historyOf(payload);

		// THE RECOVERY ELIGIBILITY AND THE INJECTION ARE DISTINGUISHABLE.
		const evaluations = history.filter((r) => r.kind === "recovery_evaluation");
		const injections = history.filter((r) => r.kind === "recovery_injection");
		expect(evaluations.length).toBeGreaterThan(0);
		expect(injections.length).toBeGreaterThan(0);
		// The evaluation that ADMITTED the instruction is distinct from the
		// charge that recorded it.
		expect(evaluations.some((r) => r.evaluationReason === "available")).toBe(
			true,
		);

		// THE CHARGE TRANSITION IS PRESERVED.
		const firstCharge = injections[0];
		expect(firstCharge?.transition).toBe("episode_charged");
		expect(firstCharge?.episodeInstructionsBefore).toBe(0);
		expect(firstCharge?.episodeInstructionsAfter).toBe(1);
		expect(firstCharge?.runInstructionsBefore).toBe(0);
		expect(firstCharge?.runInstructionsAfter).toBe(1);
		expect(firstCharge?.attempt).toBe(1);

		// THE RECOVERY INSTRUCTION WAS GENUINELY INJECTED INTO AN ASSEMBLED
		// MODEL REQUEST.
		//
		// The assertion is on the ASSEMBLED REQUEST, not on a tool call:
		// the corrective instruction must actually be carried by a request
		// the runtime assembled. The request's own messages are inspected,
		// so the assertion is about the request CONTENT the model received.
		const injected = requests.filter((request) =>
			request.messages.some((message) =>
				JSON.stringify(message).includes("Execution has stalled"),
			),
		);
		expect(injected.length).toBeGreaterThan(0);
		// The injected instruction is the runtime's own bounded template, so
		// the assembled request carries the canonical prefix.
		expect(
			JSON.stringify(injected[0]?.messages).includes(
				"Execution has stalled: the last",
			),
		).toBe(true);

		// THE LATER PRODUCTIVE ROUND IS CORRECTLY IDENTIFIED.
		const acceptances = history.filter((r) => r.kind === "progress_acceptance");
		expect(acceptances.length).toBe(1);
		expect(acceptances[0]?.productivity).toBe("edited");

		// THE EPISODE ACCOUNTING RESETS ACCORDING TO INCUMBENT SEMANTICS.
		//
		// The accepted progress discharged the episode allowance, but the
		// RUN-scoped ceiling is NEVER replenished by progress.
		expect(acceptances[0]?.episodeInstructionsAfter).toBe(0);
		expect(acceptances[0]?.runInstructionsAfter).toBe(1);

		// A PREVIOUSLY SPENT NONZERO RUN ALLOWANCE REMAINS SPENT.
		const laterCharge = injections.at(-1);
		expect(laterCharge?.runInstructionsBefore).toBeGreaterThanOrEqual(1);
		expect(laterCharge?.runInstructionsAfter).toBe(
			(laterCharge?.runInstructionsBefore ?? 0) + 1,
		);
	});
});


describe("ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE — DEC-01 GREEN witnesses (3)", () => {
	// ---------------------------------------------------------------------
	// WITNESS C — GENUINE TERMINAL RECOVERY EXHAUSTION.
	// ---------------------------------------------------------------------
	it("Witness C: a genuine stagnation termination exposes the effective policy, the triggering evaluation and the applied stop", async () => {
		const { observations } = await drive({
			rounds: Array.from({ length: 25 }, () => "inspection" as const),
		});
		const payload = terminalPayload(observations);
		const history = historyOf(payload);

		// THE TERMINAL REASON IS THE INCUMBENT CANONICAL REASON.
		expect(payload.stopReason).toBe(
			"execution_stagnation_recovery_exhausted",
		);
		expect(payload.abortOrigin).toBe("runtime_controlled_stop");
		expect(payload.stopAuthority).toBe("terminal_authority");

		// THE ACTUAL EFFECTIVE POLICY IS DISCLOSED.
		expect(payload.stagnationUnproductiveRoundThreshold).toBe(
			PRODUCTION_POLICY.unproductiveRoundThreshold,
		);
		expect(payload.stagnationMaxRecoveryInstructions).toBe(
			PRODUCTION_POLICY.maxRecoveryInstructions,
		);
		expect(payload.stagnationMaxTotalRecoveryInstructions).toBe(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		);

		// THE TRIGGERING EVALUATION IS IDENTIFIABLE.
		const exhausted = history.filter(
			(r) => r.evaluationReason === "episode_allowance_exhausted",
		);
		expect(exhausted.length).toBeGreaterThan(0);

		// THE EXHAUSTED ACCOUNTING IS SUPPORTED BY CAPTURED TRANSITIONS.
		const charges = history.filter((r) => r.kind === "recovery_injection");
		expect(charges.length).toBe(PRODUCTION_POLICY.maxRecoveryInstructions);
		expect(charges.at(-1)?.episodeInstructionsAfter).toBe(
			PRODUCTION_POLICY.maxRecoveryInstructions,
		);

		// EPISODE AND RUN EXHAUSTION ARE DISTINGUISHABLE.
		//
		// The episode allowance is spent while the run ceiling is NOT, so
		// the captured evaluation names the EPISODE allowance — and the
		// captured transitions establish that the run ceiling was never
		// reached.
		expect(payload.stagnationCurrentlyExhaustedBy).toBe("episode_allowance");
		expect(payload.stagnationRunInstructionsInjected).toBeLessThan(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		);

		// THE STOP APPLICATION IS SEPARATELY REPRESENTED.
		expect(payload.stagnationTerminalEvaluation).toBe("recovery_exhausted");
		expect(payload.stagnationTerminalOutcome).toBe("applied");

		// THE INCIDENT EXPORT CONTAINS A SUFFICIENT CAUSAL CHAIN.
		expect(history.length).toBeGreaterThan(0);
		expect(payload.stagnationDecisionHistoryTruncated).toBe(false);
		expect(payload.stagnationDecisionHistoryDroppedCount).toBe(0);
	});

	// ---------------------------------------------------------------------
	// WITNESS E — IDENTITY ISOLATION.
	// ---------------------------------------------------------------------
	it("Witness E: no decision evidence from one execution is attributed to another", async () => {
		const first = await drive({
			rounds: [
				"inspection",
				"inspection",
				"productive",
				...Array.from({ length: 30 }, () => "inspection" as const),
			],
			sessionId: "session-dec01-isolation-a",
			maxIterations: 35,
		});
		const second = await drive({
			rounds: Array.from({ length: 25 }, () => "inspection" as const),
			sessionId: "session-dec01-isolation-b",
		});

		const payloadA = terminalPayload(first.observations);
		const payloadB = terminalPayload(second.observations);
		const historyA = historyOf(payloadA);
		const historyB = historyOf(payloadB);

		// THE TWO EXECUTIONS CARRY DISTINCT RUN IDENTITIES.
		//
		// The run identity rides on the OBSERVATION identity, not on the
		// payload, so it is read from the abort observation itself.
		const abortA = first.observations.find((o) => o.kind === "abort_requested");
		const abortB = second.observations.find((o) => o.kind === "abort_requested");
		expect(abortA?.runId).toBeDefined();
		expect(abortB?.runId).toBeDefined();
		expect(abortA?.runId).not.toBe(abortB?.runId);

		// THE SEQUENCE NUMBERING RESTSARTS WITH THE RUN, so a sequence
		// number is meaningful only inside its own execution.
		expect(historyA[0]?.seq).toBe(1);
		expect(historyB[0]?.seq).toBe(1);

		// THE SECOND EXECUTION CARRIES NO ACCEPTED PROGRESS OF THE FIRST.
		//
		// The first execution accepted a productive round; the second never
		// did. The last-accepted-progress fact therefore differs, and the
		// first's identity never leaks into the second.
		expect(payloadA.stagnationLastAcceptedProgressIteration).toBeDefined();
		expect(payloadB.stagnationLastAcceptedProgressIteration).toBeUndefined();
	});
});
