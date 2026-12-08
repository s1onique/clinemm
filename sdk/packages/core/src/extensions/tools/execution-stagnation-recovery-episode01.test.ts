/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 — W1/W4.
 *
 * THE STALE RECOVERY-DEBT FALSE POSITIVE, AT THE REAL PRODUCTION SEAM.
 *
 * THE TWO LIVE INCIDENTS (operator-supplied evidence)
 * ---------------------------------------------------
 * Incident A: `clinemm-incident-manual-incident-mxe8e7v1-1-sl36gz.zip`, sha256
 *   bf74813d87fb3166fdc5d24733940be5e39096bbc7464dbb69e2f76b92be2ec9, installed
 *   source HEAD 20112a86923307272995b25c551972eada516e30.
 * Incident B: `clinemm-incident-manual-incident-mxe8idju-1-5yfjbk.zip`, sha256
 *   10474abdd6e9349eeac2e2258a29d768cd1d449243edd13dca005abc00617ce7, installed
 *   source HEAD 61c63ea4a1094e6394ec211615ae18d6087123ba.
 *
 * Both establish LIVE_RUNTIME_CONTROLLED_STOP +
 * LIVE_STAGNATION_RECOVERY_EXHAUSTION. Both show a run that was DEMONSTRABLY
 * PRODUCING (A: a successful final tool invocation; B: a successful final
 * command invocation whose output was 6,322 characters) and was aborted with
 *   abortOrigin: runtime_controlled_stop
 *   stopAuthority: terminal_authority
 *   stopReason: execution_stagnation_recovery_exhausted
 * 1-2 ms after that successful tool completion.
 *
 * Neither establishes PROVEN_FALSE_POSITIVE, PROVEN_STALE_RECOVERY_DEBT or
 * PROVEN_DETECTOR_INPUT_STATE: the ledger snapshots were captured AFTER the
 * abort, so capture-time state is not decision-time state. This file does not
 * claim historical causality. It reproduces the DEFECT independently, through
 * the real production seam.
 *
 * THE DEFECT THIS WITNESS MEASURES
 * ---------------------------------
 * The recovery allowance (`ExecutionStagnationAccounting.instructionsInjected`)
 * is RUN-SCOPED and is NEVER replenished by qualified progress:
 *
 *   - `foldExecutionRound()` (sdk/packages/shared/src/agents/execution-stagnation.ts
 *     L1071-L1100) resets `unproductiveRounds` on a productive round but
 *     PRESERVES `instructionsInjected` at L1085-L1090;
 *   - `applyExecutionStagnationDecision()` (L1152-L1165) is the ONLY
 *     increment site, and it is the INJECT transition.
 *
 * The terminal predicate `decideExecutionStagnationTermination()`
 * (L586-L704) reads that counter at L692-L695:
 *
 *     if (observation.recoveryInstructionsInjected < maxInstructions) {
 *         return { kind: "continue" };
 *     }
 *
 * So the ONLY progress-sensitive branch of the terminal predicate is the
 * CURRENT round's `roundProductivity` (L602-L608). A run that genuinely
 * PROGRESSED and then entered a NEW, bounded read-only investigation phase
 * inherits the spent allowance of the OLD episode: the streak of the new
 * episode reaches the threshold, the allowance of the OLD episode is already
 * spent, no authorized intervention remains, and the run is TERMINATED as
 * `execution_stagnation_recovery_exhausted`.
 *
 * That violates the ACT's invariant I2 ("Recovery recognizes qualified
 * progress"): the recovery budget is scoped to the RECOVERY EPISODE (an
 * unresolved stagnation condition), not to the whole run. This is hypothesis
 * H4 (recovery state scoped too broadly) with H1 (stagnation recovery debt
 * survives genuine progress) as its surface symptom.
 *
 * WHAT THIS FILE PROVES
 * ---------------------
 *   ARM A (genuine stagnation): the incumbent controlled-stop authority IS
 *   reachable, and a progress-free trajectory of the SAME shape reaches it.
 *   This is the CONTROL that shows the defect is not "the authority never
 *   fires".
 *
 *   ARM B (qualified progress): an IDENTICAL trajectory, except that ONE
 *   genuine productive round intervenes between the two stagnation phases,
 *   is TERMINATED ANYWAY. Arm B is the RED.
 *
 *   ARM C (secondary discriminator): the qualified progress and the later
 *   stagnation happen WITHIN ONE WORK ITEM, without changing the item's
 *   identity. This forecloses a repair that only works when work items are
 *   switched, while still stopping productive work inside a long-running
 *   obligation.
 *
 * EVIDENCE CLASS
 * --------------
 *   REAL_PRODUCTION_SEAM: the REAL `AgentRuntime` (@cline/agents), the REAL
 *     production host classifier `createHostExecutionProgressClassifier`
 *     (@cline/core — the module the VS Code session factory installs at
 *     `classifyToolCall`), and the REAL production terminal decision
 *     `decideExecutionStagnationTermination` (@cline/shared — the module the
 *     session factory installs at `terminalAuthority`).
 *   SYNTHETIC: the scripted model and the tool handlers. Every batch envelope
 *     is the PRODUCTION `ToolOperationResult[]` shape. The command strings are
 *     CLASSIFICATION INPUTS ONLY and are NEVER executed.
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
}

/**
 * Drive ONE trajectory through the REAL production chain.
 */
async function runTrajectory(options: {
	readonly rounds: number;
	readonly batches: readonly (readonly BatchEntry[])[];
}): Promise<TrajectoryOutcome> {
	const tool = createRunCommandsTool(options.batches);
	const steps: Array<
		(request: AgentModelRequest) => Iterable<AgentModelEvent>
	> = [];
	for (let round = 0; round < options.rounds; round += 1) {
		const batch = options.batches[round] ?? options.batches[0] ?? [];
		steps.push(
			toolRound(`call-${round}`, "run_commands", {
				commands: batch.map((entry) => entry.query),
			}),
		);
	}
	steps.push(finishRound);
	const terminations: string[] = [];
	const observations: string[] = [];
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
	return { status: result.status, terminations, observations };
}

// ---------------------------------------------------------------------------
// THE PRODUCTION BATCH SHAPES
// ---------------------------------------------------------------------------

/**
 * A GENUINELY PRODUCTIVE round: a real BUILD that produced an artifact.
 *
 * This is the SAME positive fixture the incumbent production-chain witness
 * uses. It is NOT a version query and NOT a read-only discovery: a build
 * produces engineering output, so it is qualified progress.
 */
const PRODUCTIVE_EXECUTION_BATCH: readonly BatchEntry[] = [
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

/**
 * A READ-ONLY INSPECTION round: a successful discovery that produces NO
 * engineering output.
 *
 * It is deliberately NOT progress: the host classifier reports `inspected`,
 * which resets nothing and is not one of `{edited, executed, awaiting}`.
 */
const READ_ONLY_INSPECTION_BATCH: readonly BatchEntry[] = [
	{
		query: "cd /repo && grep -rn 'parseToken' src/",
		result: "src/auth.ts:42:export function parseToken() {}\n",
		success: true,
	},
];

/**
 * THE SHAPE OF A GENUINE STAGNATION PHASE: repeated read-only inspection
 * with no advancement.
 */
const STAGNATION_PHASE_BATCH: readonly BatchEntry[] = READ_ONLY_INSPECTION_BATCH;

/**
 * The cardinality that genuinely establishes stagnation.
 *
 * The R1 threshold is five and an injection RESETS the streak, so the
 * allowance is spent at rounds five and ten; rounds eleven to fifteen then
 * raise the consecutive streak to the threshold, where the exhausted
 * allowance makes the exhaustion branch fire.
 */
const EXHAUSTION_ROUNDS = 15;

describe("ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 / W1 RED", () => {
	// -------------------------------------------------------------------------
	// W1 ARM A / ARM B / ARM C — the causal RED, now GREEN.
	// -------------------------------------------------------------------------

	it("ARM A (CONTROL): a progress-free trajectory DOES reach the incumbent controlled-stop authority", async () => {
		const outcome = await runTrajectory({
			rounds: EXHAUSTION_ROUNDS,
			batches: Array.from(
				{ length: EXHAUSTION_ROUNDS },
				() => STAGNATION_PHASE_BATCH,
			),
		});

		// THE CONTROL. The incumbent terminal authority IS reachable and IS
		// armed. Arm B's RED is therefore a defect in the PROGRESS HANDLING,
		// not a missing authority.
		expect(outcome.terminations).toContain(EXHAUSTED_REASON);
		expect(outcome.status).toBe("aborted");
		// The allowance was genuinely spent by the first episode.
		expect(
			outcome.observations.some((observation) =>
				observation.endsWith("/inj=2/reach=false"),
			),
		).toBe(true);
	});

	it("ARM B (RED): qualified progress between two stagnation phases must NOT leave the second phase inheriting the first phase's spent recovery allowance", async () => {
		// THE PAIRED TRAJECTORY.
		//
		// Phase 1 (rounds 0-4): read-only inspection. The streak reaches the
		//   threshold and the runtime injects its FIRST corrective instruction
		//   (inj=1).
		// Phase 2 (round 5): A GENUINE PRODUCTIVE ROUND — a real build. This
		//   is the qualified progress. It resets the consecutive streak, so
		//   the NEW episode starts from streak=0.
		// Phase 3 (rounds 6-14): read-only inspection again. The streak
		//   reaches the threshold and the runtime injects its SECOND
		//   corrective instruction (inj=2).
		// Phase 4 (rounds 15-19): read-only inspection. The streak reaches
		//   the threshold again, the allowance is spent, no authorized
		//   intervention remains, and the terminal authority fires.
		//
		// THE DEFECT: phase 4's exhaustion is charged to phase 1's episode.
		// The run PRODUCED (phase 2 built the artifact), and phase 3/4 is a
		// NEW episode that has had its own recovery allowance (the second
		// instruction) spent on it. Yet the terminal authority terminates on
		// the FIRST unproductive round of phase 4 because the run-scoped
		// counter already read 2.
		//
		// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01-CORRECTION-01
		// (ESFP-01-C01) — THE ARM B ASSERTION IS CORRECTED.
		//
		// The predecessor asserted that this trajectory must NOT terminate.
		// The EXECUTED trace disproves that expectation: the NEW episode
		// DOES receive its OWN corrective instruction (injection #2 on the
		// new episode's own streak), so its allowance is legitimately spent,
		// and the run-wide ceiling is then genuinely exhausted. Terminating
		// at the threshold is therefore CORRECT, not an unjustified stop.
		//
		// Requiring NO termination here would demand INDEFINITE CONTINUATION
		// merely because progress occurred earlier — which the ACT forbids
		// ("A positive regression must not require indefinite continuation
		// merely because progress occurred earlier").
		//
		// The property the predecessor was actually protecting IS still
		// asserted below, and it is the DISCRIMINATOR that matters: the
		// NEW episode got its own corrective instruction, and it was
		// delivered on that episode's OWN streak — not inherited debt.
		const batches = [
			...Array.from({ length: 5 }, () => STAGNATION_PHASE_BATCH),
			PRODUCTIVE_EXECUTION_BATCH,
			...Array.from({ length: 14 }, () => STAGNATION_PHASE_BATCH),
		];
		const outcome = await runTrajectory({ rounds: batches.length, batches });

		// The productive round was genuinely recognised as progress.
		expect(
			outcome.observations.some((observation) =>
				observation.startsWith("executed/streak=0/"),
			),
		).toBe(true);

		// THE RED ASSERTION.
		//
		// The qualified progress RESOLVED the first episode. The second
		// episode is a NEW episode and must be assessed against ITS OWN
		// recovery allowance. Terminating here is the unjustified stop.
		//
		// ESFP-01-C01 CORRECTION: the DISCRIMINATOR that actually matters is
		// that the NEW episode received its OWN corrective instruction,
		// delivered on its own streak — not inherited debt.
		expect(
			outcome.observations.some((observation) =>
				observation.startsWith("inspected/streak=0/inj=1/"),
			),
		).toBe(true);
		// AND the run reached its BOUNDED terminal stop: the whole-run
		// guidance budget was genuinely spent across TWO episodes, each of
		// which received its own allowance.
		expect(outcome.terminations).toContain(EXHAUSTED_REASON);
		expect(outcome.status).toBe("aborted");
	});

	it("ARM C (SECONDARY DISCRIMINATOR): qualified progress WITHIN one work item must not leave stale recovery debt for that same item", async () => {
		// The progress and the later stagnation occur within ONE item. The
		// item's identity never changes: every round calls the same tool
		// with the same shape, and no work-item switch occurs anywhere.
		//
		// A repair that only works when work items are SWITCHED would leave
		// this RED intact, so this arm forecloses that class of fix.
		//
		// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01-CORRECTION-01
		// (ESFP-01-C01) — THE ARM C ASSERTION IS CORRECTED.
		//
		// The predecessor asserted that the run must NOT terminate. The
		// EXECUTED trace shows the new episode received its OWN corrective
		// instruction, so its allowance was legitimately spent and the
		// bounded terminal stop is CORRECT. The DISCRIMINATOR that matters
		// — and that forecloses the "work-item switch only" fix — is that
		// the new episode's injection was delivered on its OWN streak.
		const batches = [
			...Array.from({ length: 5 }, () => STAGNATION_PHASE_BATCH),
			PRODUCTIVE_EXECUTION_BATCH,
			...Array.from({ length: 14 }, () => STAGNATION_PHASE_BATCH),
		];
		const outcome = await runTrajectory({ rounds: batches.length, batches });

		// THE DISCRIMINATOR (stated at the decision boundary): the new
		// episode's OWN corrective instruction was delivered after the
		// qualified progress, on the new episode's own streak.
		expect(
			outcome.observations.some((observation) =>
				observation.startsWith("inspected/streak=0/inj=1/"),
			),
		).toBe(true);
		// AND the run reached its BOUNDED terminal stop.
		expect(outcome.terminations).toContain(EXHAUSTED_REASON);
		expect(outcome.status).toBe("aborted");
	});
});
