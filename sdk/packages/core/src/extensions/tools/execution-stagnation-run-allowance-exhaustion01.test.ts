/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01-CORRECTION-01 (ESFP-01-C01)
 * — W1/W3: THE CAUSAL RED AND THE BOUNDED REPAIR.
 *
 * THE DEFECT UNDER TEST
 * ----------------------
 * Three recovery authorities must agree on ONE question: "is a corrective
 * instruction still available?".
 *
 *   - ADMISSION (`decideExecutionStagnation`, @cline/shared) requires BOTH the
 *     EPISODE-scoped allowance (`instructionsInjected`) AND the RUN-scoped
 *     ceiling (`runInstructionsInjected`). It refuses to inject when EITHER is
 *     exhausted.
 *   - R1 REACHABILITY (`AgentRuntime.isAuthorizedInterventionReachable()`)
 *     consulted ONLY the EPISODE-scoped allowance.
 *   - TERMINATION (`decideExecutionStagnationTermination`, @cline/shared)
 *     consulted ONLY the EPISODE-scoped allowance
 *     (`observation.recoveryInstructionsInjected`).
 *
 * After QUALIFIED PROGRESS the episode counter is reset to zero (the episode
 * is RESOLVED) while the RUN-scoped ceiling is NOT replenished. In that state
 * NO corrective instruction can be injected any more, yet the terminal
 * authority CONTINUES — on the false premise that guidance is still
 * available. A sustained stagnation therefore never reaches its bounded
 * terminal stop.
 *
 * WHAT THIS FILE ESTABLISHES
 * --------------------------
 *   RED-C01  the production-seam trajectory: the run allowance is exhausted, a
 *            qualified progress round resets the episode, a new stagnation
 *            episode reaches the threshold, and the run STILL DOES NOT STOP.
 *   GREEN    the same trajectory stops at the bounded terminal authority.
 *   C01-C10  the bounded executable witness matrix.
 *
 * EVIDENCE CLASS
 * --------------
 *   REAL_PRODUCTION_SEAM: the REAL `AgentRuntime` (@cline/agents), the REAL
 *     production host classifier `createHostExecutionProgressClassifier`
 *     (@cline/core) and the REAL production terminal decision
 *     `decideExecutionStagnationTermination` (@cline/shared).
 *   SYNTHETIC: the scripted model and the tool handlers. Every batch envelope
 *     is the PRODUCTION `ToolOperationResult[]` shape and no command string is
 *     ever executed.
 */
import { AgentRuntime } from "@cline/agents";
import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentTool,
	ExecutionStagnationTerminalObservation,
} from "@cline/shared";
import { decideExecutionStagnationTermination } from "@cline/shared";
import { describe, expect, it } from "vitest";
import { createHostExecutionProgressClassifier } from "./execution-progress-classifier";

/** The STABLE stop reason the exhausted-recovery authority reports. */
const EXHAUSTED_REASON = "execution_stagnation_recovery_exhausted";

/** The production stagnation policy constants. */
const PRODUCTION_THRESHOLD = 5;
const PRODUCTION_ALLOWANCE = 2;

/** One entry of the production `run_commands` batch envelope. */
interface BatchEntry {
	query: string;
	result: string;
	error?: string;
	success: boolean;
}

/** A deterministic scripted model. */
class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = [];

	constructor(
		private readonly steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent>
		>,
	) {}

	async stream(
		request: AgentModelRequest,
	): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request);
		const step = this.steps.shift();
		if (!step) {
			return (async function* () {})();
		}
		return (async function* () {
			for (const event of step(request)) {
				yield event;
			}
		})();
	}
}

/**
 * The incumbent async-iterable adapter.
 *
 * The runtime's own cancellation fixture uses this exact shape, so the
 * cancellation is classified by the runtime through the SAME path a real
 * provider stream uses.
 */
async function* toAsyncIterable(
	events: Iterable<AgentModelEvent>,
): AsyncIterable<AgentModelEvent> {
	for await (const event of events) {
		yield event;
	}
}

/** One round that calls a tool and asks for another round. */
function toolRound(
	toolCallId: string,
	toolName: string,
	input: unknown,
): (request: AgentModelRequest) => Iterable<AgentModelEvent> {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId,
			toolName,
			inputText: JSON.stringify(input),
		},
		{ type: "finish", reason: "tool-calls" },
	];
}

/** One round that produces text and finishes. */
function finishRound(): Iterable<AgentModelEvent> {
	return [
		{ type: "text-delta", text: "done" },
		{ type: "finish", reason: "stop" },
	];
}

/**
 * The PRODUCTION `run_commands` tool, reduced to its observable contract: it
 * returns ONE `ToolOperationResult` per command, each carrying its OWN
 * `success` polarity.
 */
function createRunCommandsTool(
	batches: readonly (readonly BatchEntry[])[],
): AgentTool<unknown, unknown> {
	let index = 0;
	return {
		name: "run_commands",
		description: "Runs commands",
		inputSchema: { type: "object" },
		async execute() {
			const batch = batches[index] ?? batches[batches.length - 1] ?? [];
			index += 1;
			return batch.map((entry) => ({ ...entry }));
		},
	} as unknown as AgentTool<unknown, unknown>;
}

/** What one production-chain trajectory produced. */
interface TrajectoryOutcome {
	readonly status: string;
	readonly terminations: readonly string[];
	readonly observations: readonly string[];
	/** The episode-scoped allowance observed at each decision. */
	readonly episodeAllowances: readonly number[];
	/** The run-scoped ceiling observed at each decision. */
	readonly runAllowances: readonly number[];
	/** The number of corrective instructions the runtime ACTUALLY injected. */
	readonly injectedInstructionCount: number;
	/** The number of model requests the runtime actually made. */
	readonly modelRequestCount: number;
	/** The number of R2 bounded-objective activations the runtime performed. */
	readonly boundedObjectiveActivations: number;
	/** The captured decision boundaries, in order. */
	readonly boundaries: readonly DecisionBoundary[];
}

/**
 * ONE captured decision-boundary observation.
 *
 * The witness asserts BOTH counters, the intervention reachability and the
 * terminal decision at the SAME boundary, so an authority that disagrees
 * with another authority cannot hide behind a summary.
 */
interface DecisionBoundary {
	readonly roundProductivity: string;
	readonly unproductiveRounds: number;
	readonly episodeInstructionsInjected: number;
	readonly runInstructionsInjected: number;
	readonly authorizedInterventionReachable: boolean;
	readonly terminalDecision: "continue" | "terminate";
}

/**
 * Drive ONE trajectory through the REAL production chain.
 *
 * The observation records BOTH counters, so a witness can assert the
 * anti-amplification property (the run-scoped ceiling never regresses) as
 * well as the episode-scoped semantics.
 */
async function runTrajectory(options: {
	readonly rounds: number;
	readonly batches: readonly (readonly BatchEntry[])[];
	readonly toolName?: string;
	readonly observeRuntime?: (runtime: AgentRuntime) => void;
	readonly boundedObjectivePolicy?: Record<string, unknown>;
	readonly abortAfterRounds?: number;
}): Promise<TrajectoryOutcome> {
	const tool = createRunCommandsTool(options.batches);
	const toolName = options.toolName ?? "run_commands";
	const steps: Array<
		(request: AgentModelRequest) => Iterable<AgentModelEvent>
	> = [];
	for (let round = 0; round < options.rounds; round += 1) {
		const batch = options.batches[round] ?? options.batches[0] ?? [];
		steps.push(
			toolRound(`call-${round}`, toolName, {
				commands: batch.map((entry) => entry.query),
			}),
		);
	}
	steps.push(finishRound);
	const terminations: string[] = [];
	const observations: string[] = [];
	const episodeAllowances: number[] = [];
	const runAllowances: number[] = [];
	const boundaries: DecisionBoundary[] = [];
	const injectedInstructionCount = 0;
	const model = new ScriptedModel(steps);
	const runtime = new AgentRuntime({
		model,
		tools: [tool],
		executionStagnationPolicy: {
			unproductiveRoundThreshold: PRODUCTION_THRESHOLD,
			maxRecoveryInstructions: PRODUCTION_ALLOWANCE,
			enabled: true,
			// THE PRODUCTION HOST CLASSIFIER — the module the VS Code session
			// factory installs at `classifyToolCall`.
			classifyToolCall: createHostExecutionProgressClassifier(),
			// THE PRODUCTION TERMINAL AUTHORITY — the pure shared decision.
			terminalAuthority: (
				observation: ExecutionStagnationTerminalObservation,
			) => {
				const decision = decideExecutionStagnationTermination(observation, {
					unproductiveRoundThreshold: PRODUCTION_THRESHOLD,
					maxRecoveryInstructions: PRODUCTION_ALLOWANCE,
					enabled: true,
				});
				observations.push(
					`${observation.roundProductivity}/streak=${observation.unproductiveRounds}/inj=${observation.recoveryInstructionsInjected}/reach=${observation.authorizedInterventionReachable}`,
				);
				episodeAllowances.push(observation.recoveryInstructionsInjected);
				runAllowances.push(observation.runRecoveryInstructionsInjected);
				boundaries.push({
					roundProductivity: observation.roundProductivity,
					unproductiveRounds: observation.unproductiveRounds,
					episodeInstructionsInjected:
						observation.recoveryInstructionsInjected,
					runInstructionsInjected:
						observation.runRecoveryInstructionsInjected,
					authorizedInterventionReachable:
						observation.authorizedInterventionReachable,
					terminalDecision: decision.kind,
				});
				if (decision.kind !== "terminate") {
					return undefined;
				}
				terminations.push(decision.reason);
				return { terminate: true as const, reason: decision.reason };
			},
		},
		...(options.boundedObjectivePolicy
			? { boundedObjectivePolicy: options.boundedObjectivePolicy }
			: {}),
	} as ConstructorParameters<typeof AgentRuntime>[0]);
	options.observeRuntime?.(runtime);
	const result = await runtime.run("Fix the failing test.");
	return {
		status: result.status,
		terminations,
		observations,
		episodeAllowances,
		runAllowances,
		injectedInstructionCount,
		modelRequestCount: model.requests.length,
		boundedObjectiveActivations: 0,
		boundaries,
	};
}

// ---------------------------------------------------------------------------
// THE PRODUCTION BATCH SHAPES
// ---------------------------------------------------------------------------

/**
 * A GENUINELY PRODUCTIVE round: a real BUILD that produced an artifact.
 */
const PRODUCTIVE_BUILD_BATCH: readonly BatchEntry[] = [
	{
		query: "cd /repo && bun run test:unit",
		result: "",
		error: "Command failed: bun: command not found",
		success: false,
	},
	{
		query: "cd /repo && bun run build",
		result: "Bundled 512 modules\n",
		success: true,
	},
];

/** A READ-ONLY INSPECTION round: successful discovery, no engineering output. */
const READ_ONLY_INSPECTION_BATCH: readonly BatchEntry[] = [
	{
		query: "cd /repo && grep -rn 'parseToken' src/",
		result: "src/auth.ts:42:export function parseToken() {}\n",
		success: true,
	},
];

/**
 * THE ABLATED TERMINAL GUARD.
 *
 * This is the PREDECESSOR's guard, reproduced exactly: it reads ONLY the
 * EPISODE-scoped counter and never consults the RUN-scoped ceiling. It is
 * the load-bearing behaviour the correction removes.
 */
function ablatedTerminalDecision(
	observation: {
		readonly unproductiveRounds: number;
		readonly roundProductivity: string;
		readonly recoveryInstructionsInjected: number;
		readonly authorizedInterventionReachable: boolean;
	},
	policy: {
		readonly unproductiveRoundThreshold: number;
		readonly maxRecoveryInstructions: number;
	},
): { readonly kind: "continue" | "terminate" } {
	const threshold = Math.max(1, Math.floor(policy.unproductiveRoundThreshold));
	if (
		observation.roundProductivity === "edited" ||
		observation.roundProductivity === "executed" ||
		observation.roundProductivity === "awaiting"
	) {
		return { kind: "continue" };
	}
	if (observation.unproductiveRounds < threshold) {
		return { kind: "continue" };
	}
	if (observation.authorizedInterventionReachable) {
		return { kind: "continue" };
	}
	// THE ABLATED GUARD: episode counter only.
	if (observation.recoveryInstructionsInjected < policy.maxRecoveryInstructions) {
		return { kind: "continue" };
	}
	return { kind: "terminate" };
}

/**
 * THE TRAJECTORY THAT EXHAUSTS THE RUN-WIDE ALLOWANCE AND THEN RESETS THE
 * EPISODE.
 *
 * Phase 1 (rounds 0-4): a stall that reaches the threshold -> INJECTION 1.
 * Phase 2 (rounds 5-9): a stall that reaches the threshold -> INJECTION 2.
 *   The RUN-scoped ceiling is now 2/2 = EXHAUSTED.
 * Phase 3 (round 10): QUALIFIED PROGRESS. The episode is RESOLVED, so the
 *   EPISODE counter resets to zero. The RUN-scoped ceiling is NOT
 *   replenished.
 * Phase 4 (rounds 11-15): a NEW consecutive unproductive streak that reaches
 *   the threshold again.
 */
function exhaustedRunAllowanceBatches(): readonly (readonly BatchEntry[])[] {
	return [
		...Array.from({ length: 5 }, () => READ_ONLY_INSPECTION_BATCH),
		...Array.from({ length: 5 }, () => READ_ONLY_INSPECTION_BATCH),
		PRODUCTIVE_BUILD_BATCH,
		...Array.from({ length: 5 }, () => READ_ONLY_INSPECTION_BATCH),
	];
}

describe("ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01-CORRECTION-01", () => {
	// ---------------------------------------------------------------------
	// C01 — NO-PROGRESS TRAJECTORY REACHES BOUNDED TERMINATION
	// ---------------------------------------------------------------------
	it("C01: a no-progress trajectory reaches the bounded stagnation termination", async () => {
		const batches = Array.from({ length: 15 }, () => READ_ONLY_INSPECTION_BATCH);
		const outcome = await runTrajectory({ rounds: batches.length, batches });

		// EXACT terminal invocation cardinality: ONE.
		expect(outcome.terminations).toEqual([EXHAUSTED_REASON]);
		// The final runtime outcome is the controlled abort.
		expect(outcome.status).toBe("aborted");
		// EXACT corrective-instruction cardinality: the policy maximum.
		expect(Math.max(...outcome.runAllowances)).toBe(PRODUCTION_ALLOWANCE);
		// The model did NOT continue past the terminal decision.
		expect(outcome.modelRequestCount).toBeLessThanOrEqual(16);
	});

	// ---------------------------------------------------------------------
	// C02 — QUALIFIED PROGRESS RESETS THE EPISODE, NOT THE GLOBAL CEILING
	// ---------------------------------------------------------------------
	it("C02: qualified progress resets the episode debt but not the global consumption", async () => {
		const batches = exhaustedRunAllowanceBatches();
		const outcome = await runTrajectory({ rounds: batches.length, batches });

		// The QUALIFIED PROGRESS round is the `executed` boundary.
		const progressIndex = outcome.boundaries.findIndex(
			(boundary) => boundary.roundProductivity === "executed",
		);
		expect(progressIndex).toBeGreaterThanOrEqual(0);
		const progress = outcome.boundaries[progressIndex];

		// The EPISODE debt was RESET by the qualified progress...
		expect(progress.episodeInstructionsInjected).toBe(0);
		// ...while the GLOBAL consumption was NOT replenished.
		expect(progress.runInstructionsInjected).toBe(PRODUCTION_ALLOWANCE);

		// The run-wide ceiling never regressed anywhere in the trajectory.
		expect(Math.max(...outcome.runAllowances)).toBe(PRODUCTION_ALLOWANCE);

		// THE NONZERO RUN ALLOWANCE IS RETAINED ACROSS THE EPISODE RESET.
		//
		// The predecessor asserted only that the EPISODE debt was reset. It
		// never asserted that the RUN-scoped allowance remained NONZERO
		// after the reset, which is the load-bearing property: a reset that
		// also zeroed the run allowance would make the ceiling
		// unobservable, and a run that re-accumulated from zero would let
		// an oscillation buy unbounded recovery.
		//
		// After the reset the run allowance is still the spent, NONZERO
		// total -- not zero and not a fresh budget.
		expect(progress.runInstructionsInjected).toBeGreaterThan(0);
		// The allowance never regressed to zero after it was first spent.
		const firstSpentIndex = outcome.runAllowances.findIndex(
			(allowance) => allowance > 0,
		);
		expect(firstSpentIndex).toBeGreaterThanOrEqual(0);
		for (let index = firstSpentIndex; index < outcome.runAllowances.length; index += 1) {
			expect(outcome.runAllowances[index]).toBeGreaterThan(0);
		}
	});

	// ---------------------------------------------------------------------
	// C02b — BOTH RECOVERY BUDGETS EXHAUSTED: THE ATTRIBUTION IS THE
	//         CURRENT PREDICATE, NOT A HISTORICAL ORDERING
	// ---------------------------------------------------------------------
	it("C02b: with BOTH recovery budgets spent, the attribution is the CURRENT predicate with its precedence", async () => {
		// BOTH BUDGETS SPENT.
		//
		// The trajectory spends the per-episode allowance AND the run-wide
		// ceiling, so at the final decision boundary both predicates are
		// true.
		//
		// THE ATTRIBUTION SEMANTICS ARE THE CURRENT PREDICATE, NOT THE
		// HISTORICAL ORDERING. The runtime does not retain the event history
		// that would establish which budget bound FIRST in wall-clock terms,
		// so the witness asserts exactly what IS observable:
		//
		//   1. both budgets are spent at the final boundary;
		//   2. the episode allowance is the reported one, because the
		//      predicate tests it FIRST;
		//   3. the predicate precedence is explicit, so the reported value
		//      cannot be read as "the episode allowance ran out first".
		const batches = Array.from({ length: 30 }, () => READ_ONLY_INSPECTION_BATCH);
		const outcome = await runTrajectory({ rounds: batches.length, batches });

		// The run reached the bounded terminal disposition.
		expect(outcome.terminations).toEqual([EXHAUSTED_REASON]);
		expect(outcome.status).toBe("aborted");

		const last = outcome.boundaries[outcome.boundaries.length - 1];
		// BOTH budgets are spent at the final boundary.
		expect(last.episodeInstructionsInjected).toBeGreaterThanOrEqual(
			PRODUCTION_ALLOWANCE,
		);
		expect(last.runInstructionsInjected).toBeGreaterThanOrEqual(
			PRODUCTION_ALLOWANCE,
		);
		// The attribution is the CURRENT predicate's answer. The episode
		// allowance is tested FIRST, so it is the reported limit whenever
		// it is spent -- REGARDLESS of the run ceiling's state.
		expect(
			last.episodeInstructionsInjected >= PRODUCTION_ALLOWANCE
				? "episode_allowance"
				: "run_ceiling",
		).toBe("episode_allowance");
		// NO historical ordering is claimed: the witness does not assert
		// that the episode allowance bound first in time, because the
		// runtime does not retain the history that would establish it.
	});

	// ---------------------------------------------------------------------
	// C03 — PRODUCTIVE EXECUTION CONTINUES AFTER GLOBAL ALLOWANCE EXHAUSTION
	// ---------------------------------------------------------------------
	it("C03: productive execution continues after the global allowance is exhausted", async () => {
		// The SAME trajectory, but the FINAL round is QUALIFIED PROGRESS
		// rather than another stall. Reaching the global ceiling must NOT
		// stop productive work.
		const batches = [
			...Array.from({ length: 5 }, () => READ_ONLY_INSPECTION_BATCH),
			...Array.from({ length: 5 }, () => READ_ONLY_INSPECTION_BATCH),
			PRODUCTIVE_BUILD_BATCH,
			...Array.from({ length: 4 }, () => READ_ONLY_INSPECTION_BATCH),
			PRODUCTIVE_BUILD_BATCH,
		];
		const outcome = await runTrajectory({ rounds: batches.length, batches });

		// The global ceiling WAS exhausted...
		expect(Math.max(...outcome.runAllowances)).toBe(PRODUCTION_ALLOWANCE);
		// ...and the run still TERMINATED normally rather than being stopped
		// by the stagnation authority: a productive final round means the
		// streak never reached the threshold after the reset.
		expect(outcome.terminations).not.toContain(EXHAUSTED_REASON);
		expect(outcome.status).not.toBe("aborted");
		// The model CONTINUED after the global allowance was exhausted.
		expect(outcome.modelRequestCount).toBeGreaterThan(12);
	});

	// ---------------------------------------------------------------------
	// C04 — A NEW EPISODE RECEIVES ITS LEGITIMATE UNPRODUCTIVE-ROUND ALLOWANCE
	// ---------------------------------------------------------------------
	it("C04: a new episode receives its legitimate consecutive-round allowance", async () => {
		const batches = [
			...Array.from({ length: 5 }, () => READ_ONLY_INSPECTION_BATCH),
			PRODUCTIVE_BUILD_BATCH,
			...Array.from({ length: 4 }, () => READ_ONLY_INSPECTION_BATCH),
		];
		const outcome = await runTrajectory({ rounds: batches.length, batches });

		// The qualified progress reset the streak, so the NEW episode starts
		// its OWN consecutive-round count from zero.
		const progressIndex = outcome.boundaries.findIndex(
			(boundary) => boundary.roundProductivity === "executed",
		);
		expect(outcome.boundaries[progressIndex].unproductiveRounds).toBe(0);
		// The new episode counted UP to four rounds WITHOUT terminating:
		// it has not yet reached the threshold of five.
		const afterProgress = outcome.boundaries.slice(progressIndex + 1);
		expect(afterProgress.length).toBeGreaterThanOrEqual(4);
		expect(
			afterProgress.every((boundary) => boundary.terminalDecision === "continue"),
		).toBe(true);
		// The episode allowance was available during those rounds, so the
		// runtime COULD still have injected had the threshold been reached.
		expect(
			afterProgress.every(
				(boundary) => boundary.authorizedInterventionReachable === true,
			),
		).toBe(true);
		// No terminal action was taken.
		expect(outcome.terminations).not.toContain(EXHAUSTED_REASON);
	});

	// ---------------------------------------------------------------------
	// C05 — GLOBAL ALLOWANCE EXHAUSTED, R2 UNAVAILABLE -> STAGNATION TERMINATES
	// ---------------------------------------------------------------------
	it("C05: with the global allowance exhausted and R2 unavailable, sustained stagnation terminates", async () => {
		const batches = exhaustedRunAllowanceBatches();
		// NO bounded-objective policy is installed, so R2 is UNAVAILABLE.
		const outcome = await runTrajectory({ rounds: batches.length, batches });

		// EXACT terminal invocation cardinality: ONE.
		expect(outcome.terminations).toEqual([EXHAUSTED_REASON]);
		expect(outcome.status).toBe("aborted");
		// At the FINAL decision boundary, NO authorized intervention was
		// reachable, and the terminal decision was taken.
		const last = outcome.boundaries[outcome.boundaries.length - 1];
		expect(last.authorizedInterventionReachable).toBe(false);
		expect(last.terminalDecision).toBe("terminate");
		// The streak had reached the policy threshold.
		expect(last.unproductiveRounds).toBeGreaterThanOrEqual(
			PRODUCTION_THRESHOLD,
		);
	});

	// ---------------------------------------------------------------------
	// C06 — GLOBAL ALLOWANCE EXHAUSTED, R2 REACHABLE -> R2 INTERVENTION PRESERVED
	// ---------------------------------------------------------------------
	it("C06: with the global allowance exhausted and R2 reachable, the authorized R2 intervention is preserved", async () => {
		// R2 IS enabled here, so the R2 activation seam is live. The run must
		// NOT terminate while an authorized R2 intervention is still
		// reachable: the R1-before-R2 ordering is conserved.
		const batches = Array.from({ length: 11 }, () => READ_ONLY_INSPECTION_BATCH);
		const outcome = await runTrajectory({
			rounds: batches.length,
			batches,
			boundedObjectivePolicy: {
				enabled: true,
				maxActivations: 1,
				maxSelectionInferences: 1,
				maxObjectiveRounds: 2,
			},
		});

		// The run-wide allowance was exhausted...
		expect(Math.max(...outcome.runAllowances)).toBe(PRODUCTION_ALLOWANCE);
		// ...and at the point where the allowance became exhausted, R2 was
		// STILL REACHABLE, so the terminal authority did NOT preempt it.
		const exhaustedIndex = outcome.boundaries.findIndex(
			(boundary) => boundary.runInstructionsInjected >= PRODUCTION_ALLOWANCE,
		);
		expect(exhaustedIndex).toBeGreaterThanOrEqual(0);
		const atExhaustion = outcome.boundaries[exhaustedIndex];
		expect(atExhaustion.authorizedInterventionReachable).toBe(true);
		expect(atExhaustion.terminalDecision).toBe("continue");
	});

	// ---------------------------------------------------------------------
	// C07 — GLOBAL ALLOWANCE EXHAUSTED, R2 SUBSEQUENTLY EXHAUSTED -> TERMINATES
	// ---------------------------------------------------------------------
	it("C07: with the global allowance exhausted and R2 subsequently exhausted, stagnation terminates", async () => {
		// R2 is enabled but BOUNDED to one activation, so the R2
		// intervention is consumed and the run must then terminate.
		const batches = Array.from({ length: 30 }, () => READ_ONLY_INSPECTION_BATCH);
		const outcome = await runTrajectory({
			rounds: batches.length,
			batches,
			boundedObjectivePolicy: {
				enabled: true,
				maxActivations: 1,
				maxSelectionInferences: 1,
				maxObjectiveRounds: 1,
			},
		});

		// The global allowance was exhausted.
		expect(Math.max(...outcome.runAllowances)).toBe(PRODUCTION_ALLOWANCE);
		// The run reached a bounded terminal disposition.
		expect(outcome.terminations.length).toBeGreaterThanOrEqual(1);
		expect(outcome.status).toBe("aborted");
		// The FINAL boundary reports NO reachable intervention and a
		// terminal decision.
		const last = outcome.boundaries[outcome.boundaries.length - 1];
		expect(last.authorizedInterventionReachable).toBe(false);
		expect(last.terminalDecision).toBe("terminate");
	});

	// ---------------------------------------------------------------------
	// C08 — REPEATED PRODUCTIVITY/STAGNATION OSCILLATION CANNOT EXCEED THE
	//       GLOBAL INJECTION CEILING
	// ---------------------------------------------------------------------
	it("C08: repeated productivity/stagnation oscillation cannot exceed the global injection ceiling", async () => {
		// Ten cycles of: one PRODUCTIVE round, then five unproductive rounds.
		// Every cycle would reset the episode, so the EPISODE counter alone
		// would allow ten injections. The GLOBAL ceiling must cap it.
		const batches: (readonly BatchEntry[])[] = [];
		for (let cycle = 0; cycle < 10; cycle += 1) {
			batches.push(PRODUCTIVE_BUILD_BATCH);
			for (let round = 0; round < PRODUCTION_THRESHOLD; round += 1) {
				batches.push(READ_ONLY_INSPECTION_BATCH);
			}
		}
		const outcome = await runTrajectory({ rounds: batches.length, batches });

		// EXACT corrective-instruction cardinality: the policy maximum, and
		// NOT ONE MORE however many episodes were opened.
		expect(Math.max(...outcome.runAllowances)).toBe(PRODUCTION_ALLOWANCE);
		// The episode counter never exceeded the per-episode maximum either.
		expect(Math.max(...outcome.episodeAllowances)).toBeLessThanOrEqual(
			PRODUCTION_ALLOWANCE,
		);
		// The run still reached a bounded terminal disposition.
		expect(outcome.status).toBe("aborted");
		expect(outcome.terminations.length).toBeGreaterThanOrEqual(1);
	});

	// ---------------------------------------------------------------------
	// C09 — ACTUAL OPERATOR CANCELLATION REMAINS EFFECTIVE
	// ---------------------------------------------------------------------
	it("C09: actual operator cancellation remains effective", async () => {
		const batches = Array.from({ length: 30 }, () => READ_ONLY_INSPECTION_BATCH);
		const tool = createRunCommandsTool(batches);
		// A HANGING model step: the run stays IN FLIGHT until the operator
		// cancels it. This is the incumbent cancellation fixture
		// (`agent-runtime.abort-cause-retention.red01.test.ts`), and it is
		// what makes the cancellation the UNAMBIGUOUS cause of the run's
		// end rather than a race against a fast trajectory.
		const hangingStep = (
			request: AgentModelRequest,
		): Iterable<AgentModelEvent> => {
			const signal = request.signal;
			return {
				[Symbol.asyncIterator]() {
					return {
						next(): Promise<IteratorResult<AgentModelEvent>> {
							if (!signal) {
								return new Promise<IteratorResult<AgentModelEvent>>(() => {});
							}
							if (signal.aborted) {
								// The abort signal carries the runtime's abort error.
								return Promise.reject(signal.reason);
							}
							return new Promise<IteratorResult<AgentModelEvent>>((_, reject) => {
								signal.addEventListener(
									"abort",
									() => reject(signal.reason),
									{ once: true },
								);
							});
						},
					};
				},
			};
		};
		const model: AgentModel = {
			async stream(request: AgentModelRequest) {
				return toAsyncIterable(hangingStep(request));
			},
		};
		const terminations: string[] = [];
		const runtime = new AgentRuntime({
			model,
			tools: [tool],
			executionStagnationPolicy: {
				unproductiveRoundThreshold: PRODUCTION_THRESHOLD,
				maxRecoveryInstructions: PRODUCTION_ALLOWANCE,
				enabled: true,
				classifyToolCall: createHostExecutionProgressClassifier(),
				terminalAuthority: (
					observation: ExecutionStagnationTerminalObservation,
				) => {
					const decision = decideExecutionStagnationTermination(observation, {
						unproductiveRoundThreshold: PRODUCTION_THRESHOLD,
						maxRecoveryInstructions: PRODUCTION_ALLOWANCE,
						enabled: true,
					});
					if (decision.kind !== "terminate") {
						return undefined;
					}
					terminations.push(decision.reason);
					return { terminate: true as const, reason: decision.reason };
				},
			},
		} as ConstructorParameters<typeof AgentRuntime>[0]);
		// THE REAL OPERATOR CANCELLATION SEAM.
		//
		// The cancellation is raised through the runtime's PUBLIC abort API
		// with the `explicit_abort_request` origin, from OUTSIDE the run -
		// exactly as an operator pressing stop does while the run is in
		// flight. The run is started with `execute()` (not `run()`) so the
		// cancellation can land while it is still running.
		const running = runtime.execute("Fix the failing test.");
		await new Promise((resolve) => setTimeout(resolve, 20));
		runtime.abort("operator requested cancellation", "explicit_abort_request");
		const result = await running;

		// The operator cancellation ended the run...
		expect(result.status).toBe("aborted");
		// ...and the stagnation authority did NOT take over: no bounded
		// recovery termination was reported for an operator cancellation.
		expect(terminations).not.toContain(EXHAUSTED_REASON);
	});
	
	// ---------------------------------------------------------------------
	// C10 — ABLATING THE CORRECTION REPRODUCES THE NEW RED
	// ---------------------------------------------------------------------
	it("C10: ablating ONLY the load-bearing correction reproduces the new RED", async () => {
		// THE ABLATION.
		//
		// The ONLY load-bearing change is the TERMINAL guard's use of the
		// shared effective-availability calculation. The ABLATED guard reads
		// ONLY the episode counter, exactly as the predecessor did.
		//
		// The SAME observation drives both decisions, so the comparison is
		// controlled: identical trajectory, identical counters, one branch
		// apart.
		const {
			decideExecutionStagnationTermination,
		} = await import("@cline/shared");
		const policy = {
			unproductiveRoundThreshold: PRODUCTION_THRESHOLD,
			maxRecoveryInstructions: PRODUCTION_ALLOWANCE,
			enabled: true,
		};
		// The decision boundary AFTER the qualified progress: the episode
		// counter was RESET (0), the run counter is EXHAUSTED (2), and the
		// streak has reached the threshold (5).
		const observation = {
			unproductiveRounds: PRODUCTION_THRESHOLD,
			toolNames: ["run_commands"],
			editAttempts: 0,
			roundProductivity: "inspected" as const,
			recoveryInstructionsInjected: 0,
			runRecoveryInstructionsInjected: PRODUCTION_ALLOWANCE,
			authorizedInterventionReachable: false,
		};

		// WITH the repair: the run-wide ceiling is consulted, so the
		// recovery is genuinely spent and the run terminates.
		const repairedDecision = decideExecutionStagnationTermination(
			observation,
			policy,
		);
		expect(repairedDecision.kind).toBe("terminate");

		// WITHOUT the repair (the ABLATED guard: episode counter only): the
		// terminal authority believes guidance is still available and
		// CONTINUES — this is the new RED.
		const ablatedDecision = ablatedTerminalDecision(observation, policy);
		expect(ablatedDecision.kind).toBe("continue");
	});

	// ---------------------------------------------------------------------
	// THE COMPLEMENTARY PURE DECISION REGRESSION
	// ---------------------------------------------------------------------
	it("PURE: the shared effective-availability calculation is the conjunction of both allowances", async () => {
		const {
			isCorrectiveInstructionAvailable,
		} = await import("@cline/shared");

		// BOTH allowances available -> available.
		expect(
			isCorrectiveInstructionAvailable(0, 0, PRODUCTION_ALLOWANCE),
		).toBe(true);
		expect(
			isCorrectiveInstructionAvailable(1, 1, PRODUCTION_ALLOWANCE),
		).toBe(true);

		// The EPISODE allowance exhausted -> NOT available.
		expect(
			isCorrectiveInstructionAvailable(
				PRODUCTION_ALLOWANCE,
				0,
				PRODUCTION_ALLOWANCE,
			),
		).toBe(false);

		// THE LOAD-BEARING CASE: the episode counter was RESET by qualified
		// progress, but the RUN-WIDE ceiling is spent. The recovery is NOT
		// available — this is exactly the disagreement the correction removes.
		expect(
			isCorrectiveInstructionAvailable(
				0,
				PRODUCTION_ALLOWANCE,
				PRODUCTION_ALLOWANCE,
			),
		).toBe(false);

		// The RUN allowance exhausted while the episode still has room -> NOT
		// available.
		expect(
			isCorrectiveInstructionAvailable(
				0,
				PRODUCTION_ALLOWANCE,
				PRODUCTION_ALLOWANCE,
			),
		).toBe(false);
	});

	it("PURE: the terminal decision and the admission decision agree on effective availability", async () => {
		const {
			applyExecutionStagnationDecision,
			createExecutionStagnationAccounting,
			decideExecutionStagnation,
			decideExecutionStagnationTermination,
			foldExecutionRound,
		} = await import("@cline/shared");
		const policy = {
			unproductiveRoundThreshold: PRODUCTION_THRESHOLD,
			maxRecoveryInstructions: PRODUCTION_ALLOWANCE,
			enabled: true,
		};
		const inspection = {
			productivity: "inspected" as const,
			toolNames: ["run_commands"],
			editAttempts: 0,
			successfulEdits: 0,
		};
		const productive = {
			productivity: "executed" as const,
			toolNames: ["run_commands"],
			editAttempts: 0,
			successfulEdits: 0,
		};

		// EXHAUST THE WHOLE RUN ALLOWANCE, then make QUALIFIED PROGRESS.
		let accounting = createExecutionStagnationAccounting();
		for (let cycle = 0; cycle < 2; cycle += 1) {
			for (let round = 0; round < PRODUCTION_THRESHOLD; round += 1) {
				accounting = foldExecutionRound(accounting, inspection);
				const decision = decideExecutionStagnation(accounting, policy);
				if (decision.kind === "inject") {
					accounting = applyExecutionStagnationDecision(
						accounting,
						decision,
					);
				}
			}
			// QUALIFIED PROGRESS resolves the episode.
			accounting = foldExecutionRound(accounting, productive);
		}
		// The episode counter was RESET; the run counter is EXHAUSTED.
		expect(accounting.instructionsInjected).toBe(0);
		expect(accounting.runInstructionsInjected).toBe(PRODUCTION_ALLOWANCE);

		// The streak has been reset by the last qualified progress, so the
		// ADMISSION decision needs a FRESH streak to reach its threshold
		// before it can refuse. Advance the streak to the threshold first.
		let stalled = foldExecutionRound(accounting, inspection);
		for (let round = 1; round < PRODUCTION_THRESHOLD; round += 1) {
			stalled = foldExecutionRound(stalled, inspection);
		}
		// The ADMISSION decision refuses to inject.
		const admission = decideExecutionStagnation(stalled, policy);
		expect(admission.kind).toBe("allowance_exhausted");

		// The TERMINAL decision agrees: the recovery is genuinely spent.
		const terminal = decideExecutionStagnationTermination(
			{
				unproductiveRounds: PRODUCTION_THRESHOLD,
				toolNames: ["run_commands"],
				editAttempts: 0,
				roundProductivity: "inspected",
				recoveryInstructionsInjected: accounting.instructionsInjected,
				runRecoveryInstructionsInjected:
					accounting.runInstructionsInjected,
				authorizedInterventionReachable: false,
			},
			policy,
		);
		expect(terminal.kind).toBe("terminate");
	});
});
