/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 — W3.
 *
 * THE FULL PRODUCTION CHAIN: REAL `AgentRuntime` + REAL production host
 * classifier + REAL production terminal decision.
 *
 * THE LIVE INCIDENT
 * -----------------
 * `manual-incident-mxe3vo23-1-b7hs6a`, run `run_aoNKbXCR`, iteration 20,
 * abort observation sequence 210, `stopAuthority: "terminal_authority"`,
 * `stopReason: "execution_stagnation_recovery_exhausted"`.
 *
 * The captured trace shows a run that was demonstrably PRODUCING: verified
 * source edits with matching readback, and COMMAND rounds whose observations
 * carried `outcome: "success"` and `executionInvoked: true`. The run was
 * nonetheless terminated with the reason that means "the runtime tried to
 * recover from a stall, spent its allowance, and the trajectory never
 * improved".
 *
 * THE DISCRIMINATOR (established by the W1 RED)
 * ---------------------------------------------
 * The production `run_commands` result is a BATCH — one `ToolOperationResult`
 * per command, with the batch's own polarity read by
 * `readObservationPolarity()`. That reading collapsed a batch containing BOTH
 * a failed command AND a successfully executed command into a TOTAL failure,
 * so a round in which a command genuinely ran and produced its result was
 * charged to the stagnation streak as if nothing had run.
 *
 * WHAT THIS FILE PROVES
 * ---------------------
 * The four conservation/liveness properties, through the REAL production
 * chain rather than any test-local re-implementation:
 *
 *   P1  the INCIDENT-SHAPED recoverable sequence CONTINUES (no termination);
 *   P2  repeated MEANINGLESS SUCCESSFUL read-only commands do NOT defeat
 *       containment — the run still terminates;
 *   P3  a batch whose only successes are READ-ONLY DISCOVERY is NOT progress;
 *   P4  GENUINE repeated stagnation (every command failed) still terminates.
 *
 * EVIDENCE CLASS
 * --------------
 *   REAL_PRODUCTION_SEAM: `AgentRuntime` (@cline/agents),
 *     `createHostExecutionProgressClassifier` (@cline/core — the module the
 *     VS Code session factory installs at `classifyToolCall`) and
 *     `decideExecutionStagnationTermination` (@cline/shared — the module the
 *     session factory installs at `terminalAuthority`).
 *   SYNTHETIC: the scripted model and the tool handlers. Every batch envelope
 *     is the PRODUCTION `ToolOperationResult[]` shape.
 *   The command strings are CLASSIFICATION INPUTS ONLY and are NEVER executed.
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
			// THE PRODUCTION HOST CLASSIFIER — the module the VS Code
			// session factory installs at `classifyToolCall`.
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
 * THE VALID POSITIVE FIXTURE — CORRECTION-01.
 *
 * The test invocation whose EXECUTABLE CANNOT BE RESOLVED, next to a command
 * that GENUINELY EXECUTED and produced its result.
 *
 * The predecessor used `node --version` here. A VERSION QUERY is INSPECTION —
 * it reports which toolchain is installed and builds nothing — so a batch of
 * [failed test + version query] is NOT progress and must never be asserted as
 * `executed`. The fixture is therefore a real BUILD.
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
 * THE P0 FIXTURE — CORRECTION-01.
 *
 * The failed test invocation next to a SUCCESSFUL VERSION QUERY, exactly the
 * batch the predecessor asserted was productive for eleven rounds.
 *
 * A version query is INSPECTION, so this trajectory is a GENUINE STAGNATION:
 * nothing was built, tested or produced in any of its rounds.
 */
const VERSION_QUERY_BATCH: readonly BatchEntry[] = [
	{
		query: "cd /repo && bun run test:unit",
		result: "",
		error: "Command failed: bun: command not found",
		success: false,
	},
	{
		query: "cd /repo && node --version",
		result: "v22.11.0\n",
		success: true,
	},
];

/** The batch whose ONLY success is a READ-ONLY discovery. */
const READ_ONLY_SUCCESS_BATCH: readonly BatchEntry[] = [
	{
		query: "cd /repo && bun run test:unit",
		result: "",
		error: "Command failed: bun: command not found",
		success: false,
	},
	{
		query: "which node",
		result: "/usr/local/bin/node\n",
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
 * Enough rounds to reach terminal exhaustion IF every round is unproductive.
 *
 * ACT-CLINEMM-STAGNATION-AUTHORITY-SEMANTICS-01: the correct cardinality
 * under the REPAIRED discriminator.
 *
 * The R1 threshold is five and an injection RESETS the streak, so the
 * allowance is spent at rounds five and ten; rounds eleven to fifteen then
 * raise the consecutive streak to the threshold, where the exhausted
 * allowance makes the exhaustion branch fire.
 *
 * The predecessor's eleven was calibrated to the DEFECT being repaired: the
 * terminal decision had no streak branch at all, so it terminated on a
 * streak of ONE. These controls assert CLASSIFICATION and CONTAINMENT, and
 * both are unchanged — only the round count that genuinely establishes
 * stagnation was corrected.
 */
const EXHAUSTION_ROUNDS = 15;

describe("ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 / W3 production chain", () => {
	it("P1: a batch containing a GENUINELY PRODUCTIVE execution continues instead of being terminated as exhausted", async () => {
		const outcome = await runTrajectory({
			rounds: EXHAUSTION_ROUNDS,
			batches: Array.from(
				{ length: EXHAUSTION_ROUNDS },
				() => PRODUCTIVE_EXECUTION_BATCH,
			),
		});

		// The run was NOT terminated by the stagnation authority: a command
		// in that batch genuinely RAN and produced its result.
		expect(outcome.terminations).not.toContain(EXHAUSTED_REASON);
		expect(outcome.status).toBe("completed");
		// CARDINALITY BEFORE `every`: `every` over no observations is
		// vacuously true, so the collected set is pinned to the number of
		// rounds that reached the terminal authority.
		expect(outcome.observations.length).toBe(EXHAUSTION_ROUNDS);
		// Every round was reported as a productive EXECUTION, so the streak
		// never advanced and the allowance was never spent.
		expect(
			outcome.observations.every((observation) =>
				observation.startsWith("executed/streak=0/inj=0/"),
			),
		).toBe(true);
	});

	it("P1b: eleven repetitions of [failed test + SUCCESSFUL VERSION QUERY] are GENUINE stagnation and terminate", async () => {
		// THE P0 CORRECTION.
		//
		// A version query reports which toolchain is installed. It builds
		// nothing, so a batch of [failed test + version query] is a
		// progress-free round — and eleven of them must reach the SAME
		// terminal exhaustion an all-failed trajectory reaches. Counting
		// this batch as `executed` was stagnation EVASION.
		const outcome = await runTrajectory({
			rounds: EXHAUSTION_ROUNDS,
			batches: Array.from(
				{ length: EXHAUSTION_ROUNDS },
				() => VERSION_QUERY_BATCH,
			),
		});

		expect(outcome.terminations).toContain(EXHAUSTED_REASON);
		expect(outcome.status).toBe("aborted");
		// CARDINALITY BEFORE `every`/`some`.
		expect(outcome.observations.length).toBe(EXHAUSTION_ROUNDS);
		expect(
			outcome.observations.some((observation) =>
				observation.startsWith("executed/"),
			),
		).toBe(false);
	});

	it("P2: repeated MEANINGLESS SUCCESSFUL commands do not defeat containment", async () => {
		const outcome = await runTrajectory({
			rounds: EXHAUSTION_ROUNDS,
			batches: Array.from(
				{ length: EXHAUSTION_ROUNDS },
				() => MEANINGLESS_SUCCESS_BATCH,
			),
		});

		// A read-only command that SUCCEEDED is not progress: the streak
		// still advanced and the exhaustion authority still terminated.
		expect(outcome.terminations).toContain(EXHAUSTED_REASON);
		expect(outcome.status).toBe("aborted");
		expect(
			outcome.observations.some((observation) =>
				observation.startsWith("inspected/"),
			),
		).toBe(true);
	});

	it("P3: a batch whose only successes are READ-ONLY DISCOVERY is not progress", async () => {
		const outcome = await runTrajectory({
			rounds: EXHAUSTION_ROUNDS,
			batches: Array.from(
				{ length: EXHAUSTION_ROUNDS },
				() => READ_ONLY_SUCCESS_BATCH,
			),
		});

		expect(outcome.terminations).toContain(EXHAUSTED_REASON);
		expect(outcome.status).toBe("aborted");
	});

	it("P4: GENUINE repeated stagnation — every command failed — still terminates", async () => {
		const outcome = await runTrajectory({
			rounds: EXHAUSTION_ROUNDS,
			batches: Array.from(
				{ length: EXHAUSTION_ROUNDS },
				() => ALL_FAILED_BATCH,
			),
		});

		// A failed command is NEVER verified engineering success.
		expect(outcome.terminations).toContain(EXHAUSTED_REASON);
		expect(outcome.status).toBe("aborted");
		expect(
			outcome.observations.some((observation) =>
				observation.startsWith("failed/"),
			),
		).toBe(true);
	});
});
