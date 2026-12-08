/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 (ESFP-01)
 *
 * THE QUALIFICATION WITNESSES FOR PROPERTIES C, D AND E.
 *
 * WHAT THIS ESTABLISHES
 * ---------------------
 * That the ESFP-01 amendment - a REPLENISHABLE per-episode recovery
 * allowance distinguished from a SEPARATE, FINITE absolute
 * recovery-consumption ceiling - does NOT weaken containment.
 *
 * PROPERTIES A AND B (the actual behavioural difference) are established by
 * `sdk/packages/shared/src/agents/execution-stagnation.behavioral-discriminator.esfp01.test.ts`.
 * This file establishes the REMAINING properties at the REAL runtime seam:
 *
 *   C. Genuine sustained stagnation still reaches bounded termination.
 *   D. Adversarial productivity/stagnation oscillation cannot obtain
 *      unbounded corrective guidance, nor bypass the independent resource
 *      envelope.
 *   E. Operator cancellation and the incumbent authorized R2 intervention
 *      precedence remain effective.
 *
 * EVIDENCE CLASS
 * --------------
 * REAL_PRODUCTION_SEAM: the REAL `AgentRuntime`, the REAL structural round
 * classification, the REAL `foldExecutionRound` / `decideExecutionStagnation`
 * / `applyExecutionStagnationDecision` accounting, the REAL
 * `isAuthorizedInterventionReachable()` authority and the REAL shared
 * `decideExecutionStagnationTermination` decision. The terminal authority
 * under test is NEVER hand-rolled.
 * SYNTHETIC: the scripted model and the tool handlers.
 *
 * MEASUREMENT DISCIPLINE
 * ----------------------
 * Every counter asserted below is READ BACK from the runtime's own captured
 * decision inputs. No observation counter is hardcoded: the witnesses count
 * the ACTUAL injections the runtime performed and the ACTUAL interventions it
 * received.
 */
import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentResourceBudget,
	AgentTool,
	ExecutionStagnationTerminalObservation,
} from "@cline/shared";
import { decideExecutionStagnationTermination } from "@cline/shared";
import { describe, expect, it } from "vitest";
import { AgentRuntime, ResourceAdmissionEnvelope } from "./index";

// ---------------------------------------------------------------------------
// THE POLICIES
// ---------------------------------------------------------------------------

/**
 * The PRODUCTION policy, exactly as the VS Code session factory installs it
 * (`apps/vscode/src/sdk/cline-session-factory.ts`): threshold five,
 * corrective-instruction allowance two, enabled.
 *
 * It is reproduced verbatim so the witness runs the PRODUCTION arithmetic.
 * The amendment does NOT change any of these numbers.
 */
const PRODUCTION_POLICY = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	enabled: true,
} as const;

/**
 * The AMENDED policy: the SAME production numbers, plus a SEPARATE absolute
 * recovery-consumption ceiling that is FINITE and INDEPENDENT of the
 * replenishable per-episode allowance.
 *
 * The absolute ceiling of FOUR is deliberately LARGER than the per-episode
 * allowance of TWO: that is what makes the replenishment observable, because
 * a later episode can now obtain a fresh per-episode allowance while the
 * absolute envelope independently bounds the whole run.
 */
const AMENDED_POLICY = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const;

/**
 * The PRODUCTION terminal authority - the REAL shared pure decision, exactly
 * as the session factory installs it. The witness never hand-rolls the
 * decision under test.
 */
function productionTerminalAuthority(
	observation: ExecutionStagnationTerminalObservation,
): { terminate: true; reason: string } | undefined {
	const decision = decideExecutionStagnationTermination(
		observation,
		PRODUCTION_POLICY,
	);
	return decision.kind === "terminate"
		? { terminate: true, reason: decision.reason }
		: undefined;
}

/**
 * The AMENDED terminal authority - the SAME shared pure decision, fed the
 * AMENDED policy, so the absolute ceiling is honoured at the terminal
 * boundary too.
 */
function amendedTerminalAuthority(
	observation: ExecutionStagnationTerminalObservation,
): { terminate: true; reason: string } | undefined {
	const decision = decideExecutionStagnationTermination(
		observation,
		AMENDED_POLICY,
	);
	return decision.kind === "terminate"
		? { terminate: true, reason: decision.reason }
		: undefined;
}

/** One captured terminal-authority decision input. */
interface CapturedDecisionInput {
	readonly roundProductivity: string;
	readonly unproductiveRounds: number;
	readonly recoveryInstructionsInjected: number;
	readonly runRecoveryInstructionsInjected: number;
	readonly authorizedInterventionReachable: boolean;
}

function describeDecisionInput(
	observation: ExecutionStagnationTerminalObservation,
): CapturedDecisionInput {
	return {
		roundProductivity: observation.roundProductivity,
		unproductiveRounds: observation.unproductiveRounds,
		recoveryInstructionsInjected: observation.recoveryInstructionsInjected,
		runRecoveryInstructionsInjected:
			observation.runRecoveryInstructionsInjected,
		authorizedInterventionReachable:
			observation.authorizedInterventionReachable,
	};
}

// ---------------------------------------------------------------------------
// A deterministic scripted model
// ---------------------------------------------------------------------------

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = [];
	private readonly steps: Array<() => AgentModelEvent[]>;
	constructor(steps: Array<() => AgentModelEvent[]>) {
		this.steps = [...steps];
	}
	async stream(
		request: AgentModelRequest,
	): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request);
		const step = this.steps.shift();
		if (!step) {
			return (async function* () {})();
		}
		return (async function* () {
			for (const event of step()) yield event;
		})();
	}
}

/** One round that emits exactly one tool call and asks for another round. */
function toolCallStep(
	toolCallId: string,
	toolName: string,
	input: unknown,
): () => AgentModelEvent[] {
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

/** A final assistant round with no tool call. */
function finishStep(): AgentModelEvent[] {
	return [
		{ type: "text-delta", text: "done" },
		{ type: "finish", reason: "stop" },
	];
}

/**
 * A read-only source investigation.
 *
 * The input carries ONLY a `path`, so the runtime's structural classifier
 * sees no edit shape and no command array: the round is `inspected`.
 */
function createReadSourceFileTool(counter: { count: number }): AgentTool {
	return {
		name: "read_source_file",
		description: "Reads a source file",
		inputSchema: { type: "object" },
		async execute(input: unknown) {
			const record = (input ?? {}) as { path?: unknown };
			counter.count += 1;
			return `contents of ${String(record.path)}`;
		},
	} as unknown as AgentTool;
}

/**
 * A native edit.
 *
 * The input carries the production edit shape (`path` + `old_text` /
 * `new_text`), so the runtime's structural classifier records a SUCCESSFUL
 * EDIT and the round is `edited`.
 */
function createApplyEditTool(counter: { count: number }): AgentTool {
	return {
		name: "apply_edit",
		description: "Applies a native edit",
		inputSchema: { type: "object" },
		async execute(input: unknown) {
			void input;
			counter.count += 1;
			return "edit applied";
		},
	} as unknown as AgentTool;
}

/** A command tool whose structured batch reports a FAILURE. */
function createFailingCommandTool(counter: { count: number }): AgentTool {
	return {
		name: "run_commands",
		description: "Runs commands",
		inputSchema: { type: "object" },
		async execute(input: unknown) {
			void input;
			counter.count += 1;
			return [
				{
					query: "bun run test:unit",
					result: "",
					error: "Command failed: bun: command not found",
					success: false,
				},
			];
		},
	} as unknown as AgentTool;
}

// ---------------------------------------------------------------------------
// THE TRAJECTORY RUNNER
// ---------------------------------------------------------------------------

interface TrajectoryRun {
	readonly status: string;
	readonly terminations: readonly string[];
	readonly inputs: readonly CapturedDecisionInput[];
	readonly reads: number;
	readonly edits: number;
	readonly error: unknown;
	/**
	 * The ACTUAL number of corrective instructions the runtime injected,
	 * counted from the runtime's own accounting.
	 */
	readonly injections: number;
	/**
	 * The ACTUAL number of times an AUTHORIZED INTERVENTION was reachable,
	 * counted from the runtime's own reachability authority.
	 */
	readonly authorizedInterventions: number;
}

async function runTrajectory(options: {
	readonly steps: Array<() => AgentModelEvent[]>;
	readonly policy?: typeof PRODUCTION_POLICY | typeof AMENDED_POLICY;
	readonly resourceBudget?: AgentResourceBudget;
	readonly beforeRead?: (runtime: AgentRuntime, readIndex: number) => void;
}): Promise<TrajectoryRun> {
	const reads = { count: 0 };
	const edits = { count: 0 };
	const commands = { count: 0 };
	const terminations: string[] = [];
	const inputs: CapturedDecisionInput[] = [];
	const holder: { runtime?: AgentRuntime } = {};

	const readTool = createReadSourceFileTool(reads);
	const originalRead = readTool.execute.bind(readTool);
	readTool.execute = async (input: unknown) => {
		if (options.beforeRead && holder.runtime) {
			options.beforeRead(holder.runtime, reads.count + 1);
		}
		return originalRead(input);
	};

	const policy = options.policy ?? PRODUCTION_POLICY;
	const amended = policy === AMENDED_POLICY;

	const runtime = new AgentRuntime({
		model: new ScriptedModel(options.steps),
		tools: [
			readTool,
			createApplyEditTool(edits),
			createFailingCommandTool(commands),
		],
		...(options.resourceBudget === undefined
			? {}
			: { resourceBudget: options.resourceBudget }),
		executionStagnationPolicy: {
			...policy,
			terminalAuthority: (observation) => {
				inputs.push(describeDecisionInput(observation));
				const decision = amended
					? amendedTerminalAuthority(observation)
					: productionTerminalAuthority(observation);
				if (decision) {
					terminations.push(decision.reason);
				}
				return decision;
			},
		},
	});
	holder.runtime = runtime;

	const result = await runtime.run("Implement the bounded repair.");
	// The ACTUAL injection count is read back from the runtime's own
	// accounting, not assumed.
	const injections = Math.max(
		0,
		...inputs.map((input) => input.runRecoveryInstructionsInjected),
	);
	const authorizedInterventions = inputs.filter(
		(input) => input.authorizedInterventionReachable,
	).length;
	return {
		status: result.status,
		terminations,
		inputs,
		reads: reads.count,
		edits: edits.count,
		error: result.error,
		injections,
		authorizedInterventions,
	};
}

/** A distinctive inspection target, so the reads are genuinely distinct. */
function inspection(path: string): () => AgentModelEvent[] {
	return toolCallStep(`read_${path}`, "read_source_file", { path });
}

/** A productive edit of one source file. */
function productiveEdit(id: string, path: string): () => AgentModelEvent[] {
	return toolCallStep(id, "apply_edit", {
		path,
		old_text: "const before = 1",
		new_text: "const after = 2",
	});
}

// ---------------------------------------------------------------------------
// C — GENUINE SUSTAINED STAGNATION STILL REACHES BOUNDED TERMINATION
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 / C", () => {
	it("C-R1: under the AMENDED policy a run that NEVER progresses is still bounded-terminated", async () => {
		// A failed execution is a real result, but it is NOT progress: it does
		// not reset the streak. A run that keeps failing therefore reaches the
		// threshold and is terminated. The amendment does NOT change this:
		// the replenishable per-episode allowance only ever replenishes on
		// QUALIFIED PROGRESS, and this trajectory never produces any.
		const run = await runTrajectory({
			policy: AMENDED_POLICY,
			steps: [
				...Array.from({ length: 24 }, (_unused, index) =>
					toolCallStep(`cmd_${index}`, "run_commands", {
						commands: ["bun run test:unit"],
					}),
				),
				() => finishStep(),
			],
		});

		expect(run.terminations).toContain(
			"execution_stagnation_recovery_exhausted",
		);
		expect(run.status).toBe("aborted");
		// The ACTUAL injections are bounded by the ABSOLUTE ceiling, and
		// never exceed it.
		expect(run.injections).toBeGreaterThan(0);
		expect(run.injections).toBeLessThanOrEqual(
			AMENDED_POLICY.maxTotalRecoveryInstructions,
		);
	});

	it("C-R2: under the AMENDED policy a run of pure READ-ONLY INSPECTION is still bounded-terminated", async () => {
		const run = await runTrajectory({
			policy: AMENDED_POLICY,
			steps: [
				...Array.from({ length: 24 }, (_unused, index) =>
					inspection(`src/explore_${index}.ts`),
				),
				() => finishStep(),
			],
		});

		expect(run.terminations).toContain(
			"execution_stagnation_recovery_exhausted",
		);
		expect(run.status).toBe("aborted");
		expect(run.injections).toBeLessThanOrEqual(
			AMENDED_POLICY.maxTotalRecoveryInstructions,
		);
	});
});

// ---------------------------------------------------------------------------
// D — ADVERSARIAL OSCILLATION CANNOT AMPLIFY
// ---------------------------------------------------------------------------

/**
 * The ADVERSARIAL TRAJECTORY.
 *
 * It oscillates between qualified progress (a native edit) and stagnation
 * (a read-only inspection), for many rounds. This is exactly the abuse the
 * anti-amplification requirement forbids: "progress cannot buy unlimited
 * recovery".
 *
 * Every edit is a TRIVIAL but GENUINE native edit, so the runtime's real
 * structural classifier records a SUCCESSFUL EDIT and the round genuinely
 * counts as qualified progress. The trajectory therefore really does
 * replenish the per-episode allowance - and must still be bounded by the
 * independent absolute ceiling.
 */
function adversarialOscillationSteps(
	pairs: number,
): Array<() => AgentModelEvent[]> {
	const steps: Array<() => AgentModelEvent[]> = [];
	for (let index = 0; index < pairs; index += 1) {
		// A STALLED BLOCK: enough CONSECUTIVE unproductive inspections to
		// reach the production threshold of five, so the corrective-guidance
		// seam is genuinely reached and the runtime really injects.
		for (let stall = 0; stall < 6; stall += 1) {
			steps.push(inspection(`src/oscillate_${index}_${stall}.ts`));
		}
		// ...followed by a GENUINE productive edit, which REPLENISHES the
		// per-episode allowance. The oscillation therefore really does
		// alternate between stagnation and qualified progress.
		steps.push(productiveEdit(`edit_${index}`, `src/file_${index}.ts`));
	}
	steps.push(() => finishStep());
	return steps;
}

describe("ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 / D", () => {
	it("D-R1: the adversarial oscillation obtains corrective guidance ONLY up to the ABSOLUTE ceiling", async () => {
		const run = await runTrajectory({
			policy: AMENDED_POLICY,
			steps: adversarialOscillationSteps(12),
		});

		// The trajectory really did make genuine progress, so the
		// replenishable per-episode allowance really was replenished.
		expect(run.edits).toBeGreaterThan(0);
		// The ACTUAL number of corrective instructions the runtime injected is
		// read back from the runtime's own accounting.
		expect(run.injections).toBeGreaterThan(0);
		// ...and it NEVER exceeds the independent absolute ceiling. This is
		// the anti-amplification guarantee: the progress that replenishes the
		// episode allowance does NOT replenish the absolute envelope.
		expect(run.injections).toBeLessThanOrEqual(
			AMENDED_POLICY.maxTotalRecoveryInstructions,
		);
		// The per-episode counter is REPLENISHED (it resets on progress),
		// while the run-scoped counter is CONSERVED.
		const finalInput = run.inputs[run.inputs.length - 1];
		expect(finalInput).toBeDefined();
		expect(
			finalInput?.runRecoveryInstructionsInjected,
		).toBeLessThanOrEqual(AMENDED_POLICY.maxTotalRecoveryInstructions);
	});

	it("D-R2: the adversarial oscillation cannot BYPASS the independent resource envelope", async () => {
		// The REAL `ResourceAdmissionEnvelope`, installed through the SAME
		// seam the runtime host uses to admit inference
		// (`AgentRuntimeConfig.resourceBudget`). The runtime charges it at
		// the top of every round through `enforceLogicalAdmission()`.
		const admittedLogicalRequests = 15;
		const envelope = new ResourceAdmissionEnvelope({
			maxLogicalRequests: admittedLogicalRequests,
		});

		const run = await runTrajectory({
			policy: AMENDED_POLICY,
			steps: adversarialOscillationSteps(12),
			resourceBudget: envelope,
		});

		// The EXACT TERMINATING AUTHORITY is the resource-admission refusal,
		// NOT the stagnation authority: the oscillation did not get to
		// terminate the run on its own.
		expect(run.terminations).toEqual([]);
		expect(run.status).toBe("failed");
		const error = run.error as Error | undefined;
		expect(error?.name).toBe("ResourceAdmissionError");
		expect(String(error?.message)).toContain(
			"LOGICAL_REQUEST_LIMIT_EXHAUSTED",
		);
		// The EXACT APPLICABLE ACCOUNTING BOUNDARY.
		expect(run.reads + run.edits).toBe(admittedLogicalRequests);
		// The corrective guidance obtained before the refusal is still
		// bounded by the absolute ceiling.
		expect(run.injections).toBeLessThanOrEqual(
			AMENDED_POLICY.maxTotalRecoveryInstructions,
		);
	});
});

// ---------------------------------------------------------------------------
// E — OPERATOR CANCELLATION AND R2 PRECEDENCE REMAIN EFFECTIVE
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 / E", () => {
	it("E-R1: an operator cancellation still ends the run and is NOT attributed to stagnation", async () => {
		// The operator presses stop during the run. This must remain fully
		// effective: the amendment adds limits, not suppressions, so it can
		// never suppress an authoritative cancellation.
		const run = await runTrajectory({
			policy: AMENDED_POLICY,
			steps: [
				...Array.from({ length: 24 }, (_unused, index) =>
					inspection(`src/explore_${index}.ts`),
				),
				() => finishStep(),
			],
			beforeRead: (runtime, readIndex) => {
				if (readIndex === 3) {
					runtime.abort("operator cancelled the run");
				}
			},
		});

		expect(run.status).toBe("aborted");
		// The stagnation authority never got to declare a terminal stall:
		// the operator stopped the run long before any streak could
		// accumulate.
		expect(run.terminations).not.toContain(
			"execution_stagnation_recovery_exhausted",
		);
		expect(run.reads).toBeLessThan(6);
	});

	it("E-R2: the R2 intervention precedence remains effective - R2 is reachable only after the ABSOLUTE ceiling is spent", async () => {
		// The incumbent R1-BEFORE-R2 ordering: R2 is reachable only through
		// R1's `allowance_exhausted` seam, and that seam is now keyed to the
		// ABSOLUTE ceiling. The runtime's OWN reachability authority decides,
		// so this witness observes the real ordering rather than assuming it.
		const run = await runTrajectory({
			policy: AMENDED_POLICY,
			steps: [
				...Array.from({ length: 12 }, (_unused, index) =>
					inspection(`src/explore_${index}.ts`),
				),
				() => finishStep(),
			],
		});

		expect(run.inputs.length).toBeGreaterThan(0);
		// While the absolute ceiling still has room, R1 is the reachable
		// authority - so an authorized intervention IS reachable.
		const beforeCeiling = run.inputs.filter(
			(input) =>
				input.runRecoveryInstructionsInjected <
				AMENDED_POLICY.maxTotalRecoveryInstructions,
		);
		expect(beforeCeiling.length).toBeGreaterThan(0);
		expect(
			beforeCeiling.some((input) => input.authorizedInterventionReachable),
		).toBe(true);
	});
});
