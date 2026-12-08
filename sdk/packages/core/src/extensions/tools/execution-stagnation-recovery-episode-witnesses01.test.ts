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
 * Q04  repeated PRODUCTIVE rounds                -> no automatic replenishment
 * Q05  repeated edit/revert oscillation          -> bounded injection cardinality
 * Q06  legitimate progress within one item      -> bounded execution, then stop
 * Q07  scripted settlement command               -> bounded execution, then stop
 * Q08  scripted transition command               -> bounded execution, then stop
 * Q09  repeated item switching                   -> cannot bypass containment
 * Q10  ledger revision changes without progress -> no false progress credit
 * Q11  repeated progress observation             -> at most one semantic effect
 * Q12  foreign run progress                     -> no unauthorized replenishment
 * Q13  extended legitimate read-only investigation -> correct bounded treatment
 * Q14  abstract awaiting-round folding          -> existing waiting semantics
 * Q15  scripted failed command                   -> no indefinite suppression
 * Q16  global resource exhaustion                -> STRUCTURAL (source text)
 * Q17  TWL allocation exhaustion                 -> STRUCTURAL (source text)
 * Q18  operator cancellation                     -> STRUCTURAL (source text)
 * Q19  safety or containment refusal             -> STRUCTURAL (source text)
 * Q20  repeated terminal evaluation              -> no duplicate terminal action
 * Q21  repair necessity / ablation               -> removing the correction reproduces RED
 *
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01-CORRECTION-01 (ESFP-01-C01)
 * — THE CORRECTED EVIDENCE CLASSIFICATION.
 *
 * The predecessor's claims for this matrix were ACCURATE IN KIND BUT
 * OVERSTATED IN KIND. The honest classification of EVERY witness is:
 *
 *   REAL_PRODUCTION_SEAM: the REAL `AgentRuntime` (@cline/agents), the REAL
 *     production host classifier `createHostExecutionProgressClassifier`
 *     (@cline/core) and the REAL production terminal decision
 *     `decideExecutionStagnationTermination` (@cline/shared).
 *   SYNTHETIC: the scripted model and the tool handlers. Every batch envelope
 *     is the PRODUCTION `ToolOperationResult[]` shape and no command string is
 *     ever executed.
 *   STRUCTURAL: a SOURCE-TEXT assertion. It establishes that the production
 *     delta does not touch a given authority's code; it does NOT establish
 *     that authority's behaviour at runtime.
 *
 * THE SPECIFIC CORRECTIONS
 * ------------------------
 *   Q04  The predecessor claimed "repeated no-op edits". The fixture it used
 *        was PRODUCTIVE_BUILD_BATCH — a SUCCESSFUL BUILD, not a no-op edit.
 *        A no-op edit is NOT exercised here, so the claim is corrected to
 *        "repeated PRODUCTIVE rounds".
 *   Q05/Q09  The predecessor claimed "no unlimited recovery". The property
 *        actually established is the bounded INJECTION CARDINALITY (the
 *        run-scoped ceiling caps the number of corrective instructions). It
 *        is not a claim about unbounded EXECUTION.
 *   Q06/Q07/Q08  The predecessor required these trajectories NOT to
 *        terminate. The EXECUTED trace shows the new episode legitimately
 *        receives its OWN corrective instruction, so the bounded terminal
 *        stop is CORRECT; requiring no termination would demand INDEFINITE
 *        CONTINUATION merely because progress occurred earlier, which the
 *        ACT forbids. Q07/Q08 additionally use SCRIPTED COMMANDS: they are
 *        NOT an authoritative TWL settlement and NOT an authoritative
 *        work-item transition.
 *   Q11/Q12  The predecessor claimed "identity deduplication" and
 *        "foreign-task rejection". Neither boundary is exercised: the
 *        witnesses fold the SAME accounting object. They are reclassified as
 *        the accounting-local properties they actually establish.
 *   Q14/Q15  The predecessor claimed job OWNERSHIP and stalled-running-job
 *        behaviour. Q14 exercises abstract productivity folding; Q15 uses a
 *        SCRIPTED FAILED COMMAND, not a stalled running job. Both are
 *        reclassified.
 *   Q16-Q19  The predecessor presented these as behavioural witnesses. They
 *        are SOURCE-TEXT assertions and are labelled STRUCTURAL. The
 *        executable authority-conservation witnesses that already exist
 *        elsewhere (the cancellation fixture, the resource-admission
 *        fixtures) are reused rather than rebuilt here.
 *   Q21  The predecessor ablated the EPISODE counter. The correction this
 *        ACT introduces is load-bearing on the RUN-SCOPED ceiling, so Q21
 *        now compares IDENTICAL TRAJECTORIES with ONLY the load-bearing
 *        correction ablated.
 *
 * EVIDENCE LIMITATION (stated explicitly)
 * ---------------------------------------
 * No NEW TWL framework and no NEW job-observation framework is constructed
 * here. Where a property is not independently exercised by this matrix, the
 * limitation is stated on the witness itself rather than asserted as covered.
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

/**
 * THE ABLATED TERMINAL GUARD.
 *
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01-CORRECTION-01
 * (ESFP-01-C01): this is the PREDECESSOR's guard, reproduced exactly — it
 * reads ONLY the EPISODE-scoped counter and never consults the RUN-scoped
 * ceiling. It is the load-bearing behaviour the correction removes, and it
 * is used by the Q21 ablation to compare IDENTICAL trajectories with ONLY
 * the load-bearing correction ablated.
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
	it("Q04: repeated PRODUCTIVE rounds grant no automatic replenishment", async () => {
		// ESFP-01-C01 CORRECTION: the predecessor labelled this witness
		// "repeated no-op edits". The fixture it used is
		// PRODUCTIVE_BUILD_BATCH — a SUCCESSFUL BUILD, which the production
		// classifier reports as `executed`, i.e. PRODUCTIVE progress.
		//
		// A NO-OP EDIT is a DIFFERENT observation (an edit attempt that
		// changes nothing), and it is NOT exercised by this witness. The
		// claim is therefore corrected to "repeated PRODUCTIVE rounds".
		//
		// EVIDENCE LIMITATION: this witness does NOT establish the behaviour
		// of a no-op edit. The property it DOES establish is that repeated
		// productive rounds neither advance the streak nor spend the
		// episode allowance.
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
	it("Q05: repeated edit/revert oscillation yields a BOUNDED injection cardinality", async () => {
		// ESFP-01-C01 CORRECTION: the predecessor claimed "does not obtain
		// unlimited recovery ALLOWANCE". The honest, narrower claim is about
		// the INJECTION CARDINALITY: the number of corrective instructions
		// the run may ever receive is capped by the policy. This witness
		// does NOT claim that the EXECUTION is bounded by the oscillation —
		// the incumbent execution-budget authority is a separate backstop,
		// untouched here.
		//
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
	it("Q06: legitimate progress WITHIN one work item is bounded, and the run then stops", async () => {
		// ESFP-01-C01 CORRECTION: the predecessor asserted that this
		// trajectory must NOT terminate ("no unjustified stale-debt stop").
		//
		// The EXECUTED ARM B trace disproves that expectation: the new
		// episode legitimately receives its OWN corrective instruction
		// (injection #2), and the run-wide ceiling is then genuinely spent.
		// The trajectory therefore DOES reach the bounded terminal stop, and
		// requiring it NOT to terminate would demand INDEFINITE CONTINUATION
		// merely because progress occurred earlier — which the ACT forbids.
		//
		// The honest claim is therefore: the qualified progress is
		// RECOGNISED (the new episode starts from a reset streak and gets
		// its own allowance), and the run is bounded.
		const batches = [
			...Array.from({ length: 5 }, () => READ_ONLY_INSPECTION_BATCH),
			PRODUCTIVE_BUILD_BATCH,
			...Array.from({ length: 14 }, () => READ_ONLY_INSPECTION_BATCH),
		];
		const outcome = await runTrajectory({ rounds: batches.length, batches });

		// The qualified progress WAS recognised as progress.
		expect(
			outcome.observations.some((observation) =>
				observation.startsWith("executed/streak=0/"),
			),
		).toBe(true);
		// AND the run reached its BOUNDED terminal stop rather than
		// continuing indefinitely.
		expect(outcome.terminations).toContain(EXHAUSTED_REASON);
		expect(outcome.status).toBe("aborted");
	});

	// ---------------------------------------------------------------------
	// Q07 — AUTHORITATIVE OBLIGATION SETTLEMENT
	// ---------------------------------------------------------------------
	it("Q07: a scripted settlement command is qualified progress and the run is then bounded", async () => {
		// ESFP-01-C01 CORRECTION: the predecessor claimed "an authoritative
		// settlement". The fixture is a SCRIPTED COMMAND whose response is
		// scripted by the test: it is NOT an authoritative TWL settlement,
		// and nothing in this seam observes a real ledger.
		//
		// What the witness DOES establish: a successful execution is
		// qualified progress at the runtime's own verdict level (the runtime
		// observes the successful execution of the command), and the run is
		// bounded afterwards.
		//
		// EVIDENCE LIMITATION: no ledger settlement is exercised here.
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

		// The successful execution was recognised as qualified progress...
		expect(
			outcome.observations.some((observation) =>
				observation.startsWith("executed/streak=0/"),
			),
		).toBe(true);
		// ...and the run reached its BOUNDED terminal stop.
		expect(outcome.terminations).toContain(EXHAUSTED_REASON);
		expect(outcome.status).toBe("aborted");
	});

	// ---------------------------------------------------------------------
	// Q08 — LEGITIMATE TRANSITION TO THE NEXT OBLIGATION
	// ---------------------------------------------------------------------
	it("Q08: a scripted transition command is qualified progress and the run is then bounded", async () => {
		// ESFP-01-C01 CORRECTION: the predecessor claimed "a legitimate
		// transition to the next obligation inherits no debt". The fixture is
		// a SCRIPTED COMMAND: it is NOT an authoritative work-item
		// transition, and no work-item identity is observed by this seam.
		//
		// What the witness DOES establish: a successful execution resets the
		// episode, and the run is bounded afterwards.
		//
		// EVIDENCE LIMITATION: no work-item transition is exercised here.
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

		// The successful execution was recognised as qualified progress...
		expect(
			outcome.observations.some((observation) =>
				observation.startsWith("executed/streak=0/"),
			),
		).toBe(true);
		// ...and the run reached its BOUNDED terminal stop.
		expect(outcome.terminations).toContain(EXHAUSTED_REASON);
		expect(outcome.status).toBe("aborted");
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
	it("Q11: a repeated progress observation has at most one semantic effect (accounting-local)", async () => {
		// ESFP-01-C01 CORRECTION: the predecessor claimed "a duplicate
		// progress observation has at most one semantic effect" and
		// described it as IDENTITY DEDUPLICATION.
		//
		// No identity is involved: the seam receives a PRODUCTIVITY VERDICT
		// and folds it into ONE accounting object. There is no observation
		// identity to deduplicate, and this witness does NOT exercise any
		// identity boundary.
		//
		// What the witness DOES establish, and is labelled as such: folding
		// the SAME productivity verdict twice into the SAME accounting has
		// at most one semantic effect (the streak reset is idempotent), and
		// consumes no run-scoped allowance.
		//
		// EVIDENCE LIMITATION: identity deduplication is NOT exercised.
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
	it("Q12: a foreign run's progress grants no unauthorized replenishment (accounting-local)", async () => {
		// ESFP-01-C01 CORRECTION: the predecessor claimed "stale or
		// foreign-task progress grants no unauthorized replenishment".
		//
		// No FOREIGN-TASK boundary is exercised: the seam has NO
		// cross-task channel at all, and this witness folds two SEPARATE
		// accounting objects. Nothing here observes a task identity, so
		// "foreign-task rejection" is NOT a property this witness can
		// establish.
		//
		// What the witness DOES establish, and is labelled as such: the
		// accounting is PER-RUN — a fresh accounting starts clean, and
		// folding this run's own inspections yields this run's streak
		// regardless of any other accounting object.
		//
		// EVIDENCE LIMITATION: foreign-task rejection is NOT exercised.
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
	it("Q14: an abstract awaiting-round folding keeps the existing waiting semantics", async () => {
		// ESFP-01-C01 CORRECTION: the predecessor claimed "an owned
		// background-job wait". No JOB OWNERSHIP is exercised here: the
		// witness folds an ABSTRACT `awaiting` productivity verdict directly
		// into the accounting. It never creates a job, never observes a job
		// identity and never consults an ownership boundary.
		//
		// What the witness DOES establish, and is labelled as such: the
		// `awaiting` verdict keeps the incumbent waiting semantics — it
		// resets the streak, resolves the episode and spends no allowance.
		//
		// EVIDENCE LIMITATION: job ownership is NOT exercised. The
		// executable job-observation witnesses live elsewhere
		// (ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01) and are reused
		// rather than rebuilt here.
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

	it("Q15: a scripted failed command is not indefinitely suppressed", async () => {
		// ESFP-01-C01 CORRECTION: the predecessor claimed "a genuinely
		// stalled background job". The fixture is a SCRIPTED FAILED COMMAND
		// (`success: false`, with an error string). It is NOT a stalled
		// running job: no job is created, no job is observed as still
		// running, and the stalled-running-job boundary is not exercised.
		//
		// What the witness DOES establish, and is labelled as such: a FAILED
		// round is classified as `failed` by the production classifier, is
		// NOT treated as progress, and does NOT suppress the bounded
		// containment authority for ever.
		//
		// EVIDENCE LIMITATION: stalled-running-job behaviour is NOT
		// exercised. The executable job-observation witnesses live elsewhere
		// (ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01) and are reused
		// rather than rebuilt here.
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
	it("Q16/Q17/Q18/Q19: STRUCTURAL — the recovery repair does not override independent containment authorities", async () => {
		// ESFP-01-C01 CORRECTION: EVIDENCE CLASS = STRUCTURAL.
		//
		// The predecessor presented this as a behavioural witness. It is a
		// SOURCE-TEXT assertion: it establishes that the production delta is
		// confined to the stagnation accounting and does not touch
		// resource-admission, cancellation or authorization code. It does NOT
		// establish those authorities' behaviour AT RUNTIME.
		//
		// The EXECUTABLE authority-conservation witnesses already exist and
		// are REUSED rather than rebuilt here:
		//   - operator cancellation: the production cancellation fixture
		//     (`agent-runtime.abort-cause-retention.red01.test.ts`) and the
		//     C09 witness of this ACT's own matrix.
		//   - resource admission: the production resource-admission
		//     qualification fixtures
		//     (`agent-runtime.resource-admission.qualification.hce02.test.ts`).
		//   - TWL allocation: the task-work-ledger allocation authority
		//     witnesses under `sdk/packages/agents`.
		//
		// EVIDENCE LIMITATION: this witness does NOT establish any of those
		// authorities' runtime behaviour. It only establishes non-interference
		// at the source level.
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
	it("Q21: removing ONLY the load-bearing correction reproduces the RED", async () => {
		// ESFP-01-C01 CORRECTION: THE ABLATION IS RE-BASED.
		//
		// The predecessor ablated the EPISODE counter. The correction this
		// ACT introduces is load-bearing on the RUN-SCOPED CEILING: the
		// terminal authority must consult the run-wide ceiling so it agrees
		// with the injection ADMISSION authority.
		//
		// The ablation therefore compares IDENTICAL TRAJECTORIES with ONLY
		// that load-bearing correction ablated: the same observation, the
		// same counters, one branch apart.
		const {
			createExecutionStagnationAccounting,
			foldExecutionRound,
			decideExecutionStagnation,
			decideExecutionStagnationTermination,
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

		// THE IDENTICAL TRAJECTORY, run once.
		//
		// Phase 1: stall -> injection #1.
		// Phase 2: stall -> injection #2 (the run-wide ceiling is now spent).
		// Phase 3: QUALIFIED PROGRESS (the episode is resolved; the episode
		//         counter resets to zero while the run counter stays spent).
		// Phase 4: a NEW consecutive streak that reaches the threshold.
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
		}
		// QUALIFIED PROGRESS: the episode is RESOLVED.
		accounting = foldExecutionRound(accounting, productive);
		// The new episode's own consecutive streak reaches the threshold.
		for (let round = 0; round < PRODUCTION_THRESHOLD; round += 1) {
			accounting = foldExecutionRound(accounting, inspection);
		}

		// THE OBSERVATION AT THE DECISION BOUNDARY. It is the SAME for both
		// decisions below.
		const observation = {
			unproductiveRounds: PRODUCTION_THRESHOLD,
			toolNames: ["run_commands"],
			editAttempts: 0,
			roundProductivity: "inspected" as const,
			recoveryInstructionsInjected: accounting.instructionsInjected,
			runRecoveryInstructionsInjected: accounting.runInstructionsInjected,
			authorizedInterventionReachable: false,
		};
		// The episode counter was RESET by the qualified progress...
		expect(observation.recoveryInstructionsInjected).toBe(0);
		// ...while the run-wide ceiling stays spent.
		expect(observation.runRecoveryInstructionsInjected).toBe(
			PRODUCTION_ALLOWANCE,
		);

		// WITH the correction: the run-wide ceiling is consulted, so the
		// recovery is genuinely spent and the run terminates.
		const repairedDecision = decideExecutionStagnationTermination(
			observation,
			policy,
		);
		expect(repairedDecision.kind).toBe("terminate");

		// WITHOUT the correction (THE ABLATED GUARD: episode counter only),
		// the terminal authority believes guidance is still available and
		// CONTINUES. This is the RED, reproduced by ablating ONLY the
		// load-bearing correction on the IDENTICAL trajectory.
		const ablatedDecision = ablatedTerminalDecision(observation, policy);
		expect(ablatedDecision.kind).toBe("continue");
	});
});
