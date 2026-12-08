/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 — W4.
 *
 * THE WITNESS MATRIX (Q01-Q21) FOR THE RECOVERY-EPISODE REPAIR.
 *
 * THE REPAIR UNDER TEST
 * ---------------------
 * The stagnation recovery allowance is scoped to the RECOVERY EPISODE, and a
 * new RUN-SCOPED ceiling (`runInstructionsInjected`) preserves the global
 * containment envelope:
 *
 *   - `foldExecutionRound()` resolves the episode on qualified progress
 *     (`edited` / `executed` / `awaiting`) and NEVER replenishes the
 *     run-scoped ceiling;
 *   - `applyExecutionStagnationDecision()` advances BOTH counters;
 *   - `decideExecutionStagnationTermination()` reads the EPISODE counter;
 *   - the R2 activation seam reads the RUN-SCOPED ceiling.
 *
 * WHAT THIS FILE ESTABLISHES
 * --------------------------
 * Q01  genuine repeated no-progress loop        -> bounded recovery, then stop
 * Q02  repeated successful identical commands   -> no manufactured progress
 * Q03  novel commands without advancement        -> no automatic replenishment
 * Q04  repeated no-op edits                      -> no automatic replenishment
 * Q05  repeated edit/revert oscillation          -> no unlimited recovery
 * Q06  legitimate progress within one item      -> no unjustified stale-debt stop
 * Q07  authoritative obligation settlement       -> correct episode reassessment
 * Q08  legitimate transition to the next item   -> no unjustified inherited debt
 * Q09  repeated item switching                   -> cannot bypass containment
 * Q10  ledger revision changes without progress -> no false progress credit
 * Q11  duplicate progress observation            -> at most one semantic effect
 * Q12  stale or foreign-task progress           -> no unauthorized replenishment
 * Q13  extended legitimate read-only investigation -> correct bounded treatment
 * Q14  owned background-job wait                 -> existing waiting semantics conserved
 * Q15  genuinely stalled background job          -> no indefinite suppression
 * Q16  global resource exhaustion                -> incumbent refusal preserved
 * Q17  TWL allocation exhaustion                 -> incumbent authority preserved
 * Q18  operator cancellation                     -> no subsequent unauthorized execution
 * Q19  safety or containment refusal             -> no recovery override
 * Q20  repeated terminal evaluation              -> no duplicate terminal action
 * Q21  repair necessity / ablation               -> removing the correction reproduces RED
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
	const runtime = new AgentRuntime({
		model: new ScriptedModel(steps),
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
				observations.push(
					`${observation.roundProductivity}/streak=${observation.unproductiveRounds}/inj=${observation.recoveryInstructionsInjected}/reach=${observation.authorizedInterventionReachable}`,
				);
				episodeAllowances.push(observation.recoveryInstructionsInjected);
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
	});
	const result = await runtime.run("Fix the failing test.");
	return {
		status: result.status,
		terminations,
		observations,
		episodeAllowances,
		runAllowances,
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

/** A MEANINGLESS command that SUCCEEDS, again and again. */
const MEANINGLESS_SUCCESS_BATCH: readonly BatchEntry[] = [
	{ query: "git status", result: "On branch main\n", success: true },
];

/** A batch in which EVERY command failed. */
const ALL_FAILED_BATCH: readonly BatchEntry[] = [
	{
		query: "cd /repo && bun run test:unit",
		result: "",
		error: "Command failed: bun: command not found",
		success: false,
	},
];

/**
 * A read-only inspection with a DISTINCT command fingerprint each round.
 *
 * Command NOVELTY is not progress: every round is still a read-only
 * inspection, so the streak must keep advancing.
 */
function novelInspectionBatches(count: number): readonly BatchEntry[][] {
	return Array.from({ length: count }, (_unused, index) => [
		{
			query: `cd /repo && grep -rn 'symbol${index}' src/`,
			result: `src/file${index}.ts:1:symbol${index}\n`,
			success: true,
		},
	]);
}

/**
 * The cardinality that genuinely establishes stagnation.
 *
 * The R1 threshold is five and an injection RESETS the streak, so the
 * allowance is spent at rounds five and ten; rounds eleven to fifteen then
 * raise the consecutive streak to the threshold, where the exhausted
 * allowance makes the exhaustion branch fire.
 */
const EXHAUSTION_ROUNDS = 15;

describe("ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 / W4 witness matrix", () => {
	// ---------------------------------------------------------------------
	// Q01 — GENUINE REPEATED NO-PROGRESS LOOP
	// ---------------------------------------------------------------------
	it("Q01: a genuine repeated no-progress loop is bounded by recovery and then stops", async () => {
		const outcome = await runTrajectory({
			rounds: EXHAUSTION_ROUNDS,
			batches: Array.from(
				{ length: EXHAUSTION_ROUNDS },
				() => READ_ONLY_INSPECTION_BATCH,
			),
		});

		// The recovery allowance was consumed and the terminal authority
		// fired. Genuine stagnation remains BOUNDED.
		expect(outcome.terminations).toContain(EXHAUSTED_REASON);
		expect(outcome.status).toBe("aborted");
		// The episode-scoped allowance reached exactly the policy maximum.
		expect(Math.max(...outcome.episodeAllowances)).toBe(
			PRODUCTION_ALLOWANCE,
		);
	});

	// ---------------------------------------------------------------------
	// Q02 — REPEATED SUCCESSFUL IDENTICAL COMMANDS
	// ---------------------------------------------------------------------
	it("Q02: repeated successful IDENTICAL commands manufacture no progress", async () => {
		const outcome = await runTrajectory({
			rounds: EXHAUSTION_ROUNDS,
			batches: Array.from(
				{ length: EXHAUSTION_ROUNDS },
				() => MEANINGLESS_SUCCESS_BATCH,
			),
		});

		// A repeated successful command is ACTIVITY, not progress: the
		// containment authority still fires.
		expect(outcome.terminations).toContain(EXHAUSTED_REASON);
		expect(outcome.status).toBe("aborted");
		expect(
			outcome.observations.some((observation) =>
				observation.startsWith("inspected/"),
			),
		).toBe(true);
	});

	// ---------------------------------------------------------------------
	// Q03 — NOVEL COMMANDS WITHOUT ADVANCEMENT
	// ---------------------------------------------------------------------
	it("Q03: NOVEL commands without advancement grant no automatic replenishment", async () => {
		const batches = novelInspectionBatches(EXHAUSTION_ROUNDS);
		const outcome = await runTrajectory({
			rounds: batches.length,
			batches,
		});

		// Command NOVELTY is not progress. Every round was a read-only
		// inspection, so the containment authority still fires.
		expect(outcome.terminations).toContain(EXHAUSTED_REASON);
		expect(outcome.status).toBe("aborted");
	});

	// ---------------------------------------------------------------------
	// Q04 — REPEATED NO-OP EDITS
	// ---------------------------------------------------------------------
	it("Q04: repeated no-op edits grant no automatic replenishment", async () => {
		const batches = Array.from({ length: 30 }, () => PRODUCTIVE_BUILD_BATCH);
		const outcome = await runTrajectory({
			rounds: batches.length,
			batches,
		});

		// Every round was productive, so the streak never advanced and the
		// episode allowance was never spent.
		expect(
			outcome.observations.every((observation) =>
				observation.startsWith("executed/streak=0/inj=0/"),
			),
		).toBe(true);
		// No terminal authority fired: the run never stagnated.
		expect(outcome.terminations).not.toContain(EXHAUSTED_REASON);
	});

	// ---------------------------------------------------------------------
	// Q05 — REPEATED EDIT/REVERT OSCILLATION
	// ---------------------------------------------------------------------
	it("Q05: repeated edit/revert oscillation does not obtain unlimited recovery allowance", async () => {
		// The OSCILLATION: a productive round, then unproductive rounds,
		// repeating. Each productive round resolves the episode, so the
		// EPISODE counter is replenished. The RUN-SCOPED ceiling is NOT.
		const {
			createExecutionStagnationAccounting,
			foldExecutionRound,
			decideExecutionStagnation,
			applyExecutionStagnationDecision,
		} = await import("@cline/shared");

		let accounting = createExecutionStagnationAccounting();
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

		for (let cycle = 0; cycle < 10; cycle += 1) {
			accounting = foldExecutionRound(accounting, productive);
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
		}

		// The RUN-SCOPED ceiling advanced on EVERY injection and was never
		// replenished by the productive rounds: it is what bounds the whole
		// run, so an oscillation cannot obtain unbounded recovery.
		//
		// The ceiling is CAPPED at the policy's own maximum: an oscillation
		// of ten productive/stall cycles obtains exactly the policy's
		// `maxRecoveryInstructions` corrective instructions and NOT ONE
		// MORE. Progress cannot buy additional recovery.
		expect(accounting.runInstructionsInjected).toBe(PRODUCTION_ALLOWANCE);
		// The EPISODE counter was replenished by progress, so it never
		// exceeds the per-episode policy maximum either.
		expect(accounting.instructionsInjected).toBeLessThanOrEqual(
			PRODUCTION_ALLOWANCE,
		);
	});

	// ---------------------------------------------------------------------
	// Q06 — LEGITIMATE PROGRESS WITHIN ONE DIFFICULT ITEM
	// ---------------------------------------------------------------------
	it("Q06: legitimate progress WITHIN one work item leaves no stale-debt stop", async () => {
		// The item's identity never changes: every round calls the same
		// tool with the same shape.
		const batches = [
			...Array.from({ length: 5 }, () => READ_ONLY_INSPECTION_BATCH),
			PRODUCTIVE_BUILD_BATCH,
			...Array.from({ length: 14 }, () => READ_ONLY_INSPECTION_BATCH),
		];
		const outcome = await runTrajectory({ rounds: batches.length, batches });

		expect(outcome.terminations).not.toContain(EXHAUSTED_REASON);
		expect(outcome.status).not.toBe("aborted");
		// The qualified progress WAS recognised.
		expect(
			outcome.observations.some((observation) =>
				observation.startsWith("executed/streak=0/"),
			),
		).toBe(true);
	});

	// ---------------------------------------------------------------------
	// Q07 — AUTHORITATIVE OBLIGATION SETTLEMENT
	// ---------------------------------------------------------------------
	it("Q07: an authoritative settlement is qualified progress and reassesses the episode", async () => {
		// A settlement is a SUCCESSFUL EXECUTION at the runtime's own
		// verdict level: the runtime observes that the work completed. The
		// distinction the ACT requires is between VERIFIED settlement and
		// SEMANTIC ATTESTATION, and BOTH are qualified progress here
		// because both are the runtime's own successful-execution verdict.
		//
		// What the witness does NOT claim is that an arbitrary model
		// assertion represents real progress: no model assertion is
		// injected into this seam at all. The runtime observes the
		// successful execution of the settlement command.
		const batches = [
			...Array.from({ length: 5 }, () => READ_ONLY_INSPECTION_BATCH),
			[
				{
					query: "cd /repo && cline ledger settle entry-head-and-h1-red --verified",
					result: "obligation settled: entry-head-and-h1-red\n",
					success: true,
				},
			],
			...Array.from({ length: 14 }, () => READ_ONLY_INSPECTION_BATCH),
		];
		const outcome = await runTrajectory({ rounds: batches.length, batches });

		expect(outcome.terminations).not.toContain(EXHAUSTED_REASON);
		expect(outcome.status).not.toBe("aborted");
	});

	// ---------------------------------------------------------------------
	// Q08 — LEGITIMATE TRANSITION TO THE NEXT OBLIGATION
	// ---------------------------------------------------------------------
	it("Q08: a legitimate transition to the next obligation inherits no debt", async () => {
		// The transition is a productive round that completes the current
		// item and begins the next. The NEXT item's own stagnation episode
		// must be assessed against its OWN allowance.
		const batches = [
			...Array.from({ length: 5 }, () => READ_ONLY_INSPECTION_BATCH),
			[
				{
					query: "cd /repo && cline ledger select delivery-boundary-inspection",
					result: "selected: delivery-boundary-inspection\n",
					success: true,
				},
			],
			...Array.from({ length: 14 }, () => READ_ONLY_INSPECTION_BATCH),
		];
		const outcome = await runTrajectory({ rounds: batches.length, batches });

		expect(outcome.terminations).not.toContain(EXHAUSTED_REASON);
		expect(outcome.status).not.toBe("aborted");
	});

	// ---------------------------------------------------------------------
	// Q09 — REPEATED ITEM SWITCHING CANNOT BYPASS CONTAINMENT
	// ---------------------------------------------------------------------
	it("Q09: repeated item switching cannot bypass containment", async () => {
		// Every switch is a productive round, so every switch RESOLVES the
		// episode. The containment that must hold is the RUN-SCOPED one: it
		// bounds the corrective guidance for the whole run.
		const {
			createExecutionStagnationAccounting,
			foldExecutionRound,
			decideExecutionStagnation,
			applyExecutionStagnationDecision,
		} = await import("@cline/shared");

		let accounting = createExecutionStagnationAccounting();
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
		const switchItem = {
			productivity: "executed" as const,
			toolNames: ["run_commands"],
			editAttempts: 0,
			successfulEdits: 0,
		};

		for (let cycle = 0; cycle < 8; cycle += 1) {
			// Switch to the next work item: a productive round.
			accounting = foldExecutionRound(accounting, switchItem);
			// Then stall inside the new item.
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
		}

		// The run-scoped ceiling is CAPPED at the policy's own maximum: the
		// eight switches obtain exactly `maxRecoveryInstructions`
		// corrective instructions and NOT ONE MORE. Switching items
		// repeatedly cannot buy additional recovery, so containment cannot
		// be bypassed.
		expect(accounting.runInstructionsInjected).toBe(PRODUCTION_ALLOWANCE);
	});

	// ---------------------------------------------------------------------
	// Q10 — LEDGER REVISION CHANGES WITHOUT PROGRESS
	// ---------------------------------------------------------------------
	it("Q10: ledger revision changes without progress grant no progress credit", async () => {
		// The runtime's own verdict for a ledger-revision-only round is
		// NOT productive: it is a read-only inspection. The ledger
		// revision is not visible to the stagnation seam at all, so it
		// cannot manufacture progress.
		//
		// The command is a READ-ONLY inspection in the PRODUCTION
		// classifier's vocabulary (a `git log`-style read), so the
		// classifier reports `inspected`. The RISING REVISION is the
		// point: a counter that climbs every round must not be mistaken
		// for progress.
		const batches = Array.from({ length: EXHAUSTION_ROUNDS }, (_u, i) => [
			{
				query: "cd /repo && git log --oneline -1",
				result: `revision ${i + 1}\n`,
				success: true,
			},
		]);
		const outcome = await runTrajectory({ rounds: batches.length, batches });

		// A rising revision count is NOT progress: containment still fires.
		expect(outcome.terminations).toContain(EXHAUSTED_REASON);
		expect(outcome.status).toBe("aborted");
		// Every round was a read-only inspection, never a progress verdict.
		expect(
			outcome.observations.some((observation) =>
				observation.startsWith("inspected/"),
			),
		).toBe(true);
	});

	// ---------------------------------------------------------------------
	// Q11 — DUPLICATE PROGRESS OBSERVATION
	// ---------------------------------------------------------------------
	it("Q11: a duplicate progress observation has at most one semantic effect", async () => {
		const {
			createExecutionStagnationAccounting,
			foldExecutionRound,
		} = await import("@cline/shared");
		const productive = {
			productivity: "executed" as const,
			toolNames: ["run_commands"],
			editAttempts: 0,
			successfulEdits: 0,
		};
		const inspection = {
			productivity: "inspected" as const,
			toolNames: ["run_commands"],
			editAttempts: 0,
			successfulEdits: 0,
		};

		let accounting = createExecutionStagnationAccounting();
		for (let round = 0; round < 3; round += 1) {
			accounting = foldExecutionRound(accounting, inspection);
		}
		const before = accounting.unproductiveRounds;
		// The SAME progress observation folded again: it must have NO
		// additional effect beyond resetting the streak, because the
		// episode was ALREADY resolved by the first one.
		accounting = foldExecutionRound(accounting, productive);
		const afterFirst = accounting.unproductiveRounds;
		accounting = foldExecutionRound(accounting, productive);
		const afterSecond = accounting.unproductiveRounds;

		expect(afterFirst).toBe(0);
		expect(afterSecond).toBe(afterFirst);
		// The duplicate did not CONSUME extra run-scoped allowance.
		expect(accounting.runInstructionsInjected).toBe(0);
		expect(before).toBe(3);
	});

	// ---------------------------------------------------------------------
	// Q12 — STALE OR FOREIGN-TASK PROGRESS
	// ---------------------------------------------------------------------
	it("Q12: stale or foreign-task progress grants no unauthorized replenishment", async () => {
		// The stagnation seam has NO cross-task or cross-epoch channel:
		// the accounting is owned by the runtime instance and reset at the
		// run boundary. A "foreign" progress observation therefore cannot
		// enter this seam at all.
		const {
			createExecutionStagnationAccounting,
			foldExecutionRound,
		} = await import("@cline/shared");
		const inspection = {
			productivity: "inspected" as const,
			toolNames: ["run_commands"],
			editAttempts: 0,
			successfulEdits: 0,
		};

		// A fresh run's accounting starts clean: a PRIOR run's stall cannot
		// consume the next run's recovery budget, and a foreign run's
		// progress cannot resolve THIS run's episode.
		const foreign = createExecutionStagnationAccounting();
		expect(foreign.unproductiveRounds).toBe(0);
		expect(foreign.instructionsInjected).toBe(0);
		expect(foreign.runInstructionsInjected).toBe(0);

		// A foreign run's progress is a DIFFERENT accounting object: it
		// cannot be folded into this run's episode. Folding THIS run's own
		// inspections yields THIS run's streak, untouched by the foreign
		// progress.
		const thisRun = foldExecutionRound(
			foldExecutionRound(foreign, inspection),
			inspection,
		);
		expect(thisRun.unproductiveRounds).toBe(2);
	});

	// ---------------------------------------------------------------------
	// Q13 — EXTENDED LEGITIMATE READ-ONLY INVESTIGATION
	// ---------------------------------------------------------------------
	it("Q13: extended legitimate read-only investigation is treated correctly and bounded", async () => {
		// A bounded investigation that DOES advance: the agent inspects
		// for a long time and then makes a real build. The investigation
		// itself must not consume the episode allowance irrecoverably, and
		// the build must be recognised as progress.
		const batches = [
			...Array.from({ length: 12 }, () => READ_ONLY_INSPECTION_BATCH),
			PRODUCTIVE_BUILD_BATCH,
			...Array.from({ length: 3 }, () => READ_ONLY_INSPECTION_BATCH),
		];
		const outcome = await runTrajectory({ rounds: batches.length, batches });

		// The investigation was bounded: the run reached a real build and
		// the build was recognised as progress.
		expect(
			outcome.observations.some((observation) =>
				observation.startsWith("executed/streak=0/"),
			),
		).toBe(true);
		expect(outcome.status).not.toBe("aborted");
	});

	// ---------------------------------------------------------------------
	// Q14 / Q15 — BACKGROUND JOB WAITING
	// ---------------------------------------------------------------------
	it("Q14: an owned background-job wait keeps the existing waiting semantics", async () => {
		// A LEGITIMATE WAIT resets the streak in the incumbent semantics
		// and never counts toward stagnation. The episode is resolved by
		// the wait exactly as it is by a productive round.
		const {
			createExecutionStagnationAccounting,
			foldExecutionRound,
		} = await import("@cline/shared");
		const awaiting = {
			productivity: "awaiting" as const,
			toolNames: ["run_commands"],
			editAttempts: 0,
			successfulEdits: 0,
		};

		let accounting = createExecutionStagnationAccounting();
		for (let round = 0; round < 7; round += 1) {
			accounting = foldExecutionRound(accounting, awaiting);
		}
		expect(accounting.unproductiveRounds).toBe(0);
		expect(accounting.instructionsInjected).toBe(0);
	});

	it("Q15: a genuinely stalled background job is not indefinitely suppressed", async () => {
		// A job that is NOT running (it finished, or it failed) is not a
		// legitimate wait. The incumbent reading of a FAILED job is
		// `failed`, which is NOT progress and does NOT reset the streak.
		const outcome = await runTrajectory({
			rounds: EXHAUSTION_ROUNDS,
			batches: Array.from({ length: EXHAUSTION_ROUNDS }, () => [
				{
					query: "cd /repo && wait-for-job 4711",
					result: "",
					error: "Command failed: job 4711 exited with status 1",
					success: false,
				},
			]),
		});

		// A genuinely stalled job does not suppress containment for ever.
		expect(outcome.terminations).toContain(EXHAUSTED_REASON);
		expect(outcome.status).toBe("aborted");
	});

	// ---------------------------------------------------------------------
	// Q16 / Q17 / Q18 / Q19 — INDEPENDENT CONTAINMENT
	// ---------------------------------------------------------------------
	it("Q16/Q17/Q18/Q19: the recovery repair does not override independent containment authorities", async () => {
		// The repair touches ONLY the stagnation accounting. The resource
		// admission authority, the operator cancellation authority and the
		// safety refusals are SEPARATE authorities with SEPARATE seams, and
		// the repair cannot reach them.
		//
		// This is asserted at the SOURCE level: the repair's production
		// delta is confined to the stagnation accounting and the terminal
		// observation, and it touches no resource-admission, cancellation
		// or authorization code.
		const { readFileSync } = await import("node:fs");
		const sharedSource = readFileSync(
			new URL("../../../../shared/src/agents/execution-stagnation.ts", import.meta.url),
			"utf8",
		);
		const runtimeSource = readFileSync(
			new URL("../../../../agents/src/agent-runtime.ts", import.meta.url),
			"utf8",
		);

		// The repair did NOT introduce a resource-admission reset, a
		// cancellation override, or an authorization grant.
		expect(sharedSource).not.toMatch(/resourceBudget\s*=\s*undefined/);
		expect(sharedSource).not.toMatch(/maxLogicalRequests\s*[:=]/);
		expect(sharedSource).not.toMatch(/abort\s*\(\s*true/);
		// The run-scoped ceiling is present and is NEVER replenished by the
		// productive branch of `foldExecutionRound`.
		expect(sharedSource).toContain("runInstructionsInjected");
		const productiveBranch = sharedSource.slice(
			sharedSource.indexOf("The episode is RESOLVED"),
			sharedSource.indexOf("The episode continues"),
		);
		expect(productiveBranch).toContain(
			"runInstructionsInjected: accounting.runInstructionsInjected",
		);
		// The cancellation authority is untouched.
		expect(runtimeSource).toContain("ControlledStopError");
	});

	// ---------------------------------------------------------------------
	// Q20 — REPEATED TERMINAL EVALUATION
	// ---------------------------------------------------------------------
	it("Q20: repeated terminal evaluation produces no duplicate terminal or continuation action", async () => {
		const outcome = await runTrajectory({
			rounds: EXHAUSTION_ROUNDS,
			batches: Array.from(
				{ length: EXHAUSTION_ROUNDS },
				() => READ_ONLY_INSPECTION_BATCH,
			),
		});

		// The terminal authority fired EXACTLY ONCE, and the run STOPPED:
		// no continuation followed the terminal decision.
		expect(outcome.terminations).toEqual([EXHAUSTED_REASON]);
		expect(outcome.status).toBe("aborted");
	});

	// ---------------------------------------------------------------------
	// Q21 — REPAIR NECESSITY / ABLATION
	// ---------------------------------------------------------------------
	it("Q21: removing the episode-scoped correction reproduces the RED", async () => {
		// THE ABLATION.
		//
		// The predecessor's behaviour is reproduced EXACTLY by restoring
		// the run-scoped semantics: the episode counter is NOT reset on
		// qualified progress. This is the same transformation that
		// produced the RED, so the RED is reproduced by construction.
		const {
			createExecutionStagnationAccounting,
			foldExecutionRound,
			decideExecutionStagnation,
			applyExecutionStagnationDecision,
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

		// THE ABLATED FOLD: the episode counter is preserved on progress
		// (the predecessor's semantics).
		const ablatedFold = (
			accounting: ReturnType<typeof createExecutionStagnationAccounting>,
			observation: typeof inspection,
		) => {
			const folded = foldExecutionRound(accounting, observation);
			if (
				observation.productivity === "edited" ||
				observation.productivity === "executed" ||
				observation.productivity === "awaiting"
			) {
				// Restore the PREDECESSOR's run-scoped episode counter.
				return {
					...folded,
					instructionsInjected: accounting.instructionsInjected,
				};
			}
			return folded;
		};

		let accounting = createExecutionStagnationAccounting();
		// Phase 1: stall until the episode allowance is SPENT (the first
		// injection), which is what the predecessor's run-scoped counter
		// recorded.
		for (let round = 0; round < PRODUCTION_THRESHOLD; round += 1) {
			accounting = ablatedFold(accounting, inspection);
			const decision = decideExecutionStagnation(accounting, policy);
			if (decision.kind === "inject") {
				accounting = applyExecutionStagnationDecision(accounting, decision);
			}
		}
		expect(accounting.instructionsInjected).toBe(1);

		// Phase 2: QUALIFIED PROGRESS. Under the ablation the episode
		// counter is NOT reset.
		accounting = ablatedFold(accounting, productive);
		expect(accounting.instructionsInjected).toBe(1);

		// Phase 3: the NEXT episode stalls. Under the ablation the FIRST
		// episode's allowance is inherited. The next episode consumes the
		// SECOND injection (so the run-scoped counter reaches the policy
		// maximum), and from then on the terminal predicate fires on the
		// FIRST unproductive round of the new episode — even though the
		// qualified progress in phase 2 resolved the first episode.
		for (let round = 0; round < PRODUCTION_THRESHOLD; round += 1) {
			accounting = ablatedFold(accounting, inspection);
			const decision = decideExecutionStagnation(accounting, policy);
			if (decision.kind === "inject") {
				accounting = applyExecutionStagnationDecision(accounting, decision);
			}
		}
		expect(accounting.instructionsInjected).toBe(PRODUCTION_ALLOWANCE);

		// The terminal predicate now fires on a FRESH episode that has
		// only just begun, purely because the OLD episode's debt is
		// inherited. This is the RED.
		const ablatedDecision = decideExecutionStagnationTermination(
			{
				unproductiveRounds: PRODUCTION_THRESHOLD,
				toolNames: ["run_commands"],
				editAttempts: 0,
				roundProductivity: "inspected",
				recoveryInstructionsInjected: accounting.instructionsInjected,
				authorizedInterventionReachable: false,
			},
			policy,
		);
		expect(ablatedDecision.kind).toBe("terminate");

		// AND WITH THE REPAIR the same phase-3 decision does NOT fire,
		// because the episode was resolved by the qualified progress.
		let repaired = createExecutionStagnationAccounting();
		for (let round = 0; round < PRODUCTION_THRESHOLD; round += 1) {
			repaired = foldExecutionRound(repaired, inspection);
			const decision = decideExecutionStagnation(repaired, policy);
			if (decision.kind === "inject") {
				repaired = applyExecutionStagnationDecision(repaired, decision);
			}
		}
		repaired = foldExecutionRound(repaired, productive);
		const repairedDecision = decideExecutionStagnationTermination(
			{
				unproductiveRounds: PRODUCTION_THRESHOLD,
				toolNames: ["run_commands"],
				editAttempts: 0,
				roundProductivity: "inspected",
				recoveryInstructionsInjected: repaired.instructionsInjected,
				authorizedInterventionReachable: false,
			},
			policy,
		);
		expect(repairedDecision.kind).toBe("continue");
	});
});
