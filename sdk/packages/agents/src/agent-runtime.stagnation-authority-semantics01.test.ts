/**
 * ACT-CLINEMM-STAGNATION-AUTHORITY-SEMANTICS-01.
 *
 * THE TERMINAL POLICY MUST DISCRIMINATE STAGNATION FROM EXPLORATION.
 *
 * THE LIVE INCIDENT
 * -----------------
 * `manual-incident-mxe63llv-1-azhsjf`, run `run_YKiKXEOt`, model
 * `deepseek-flash`, installed HEAD `99dd0a82c`.
 *
 *   - abort sequence 392, authority `terminal_authority`,
 *     reason `execution_stagnation_recovery_exhausted`;
 *   - VERIFIED mutations at iterations 26, 28 and 29;
 *   - iterations 30-40: twelve successful tool calls with DISTINCT
 *     argument fingerprints;
 *   - the final action was a SOURCE INSPECTION before the intended
 *     implementation edit;
 *   - termination at iteration 40, recovery instruction 2/2.
 *
 * THE DEFECT THIS WITNESS MEASURES
 * --------------------------------
 * `decideExecutionStagnationTermination` receives `unproductiveRounds` and
 * NEVER READS IT. Its branches are:
 *
 *   (1) the round was `edited` / `executed` / `awaiting` -> continue;
 *   (2) `authorizedInterventionReachable` -> continue;
 *   (3) `recoveryInstructionsInjected < maxRecoveryInstructions` -> continue;
 *   (4) otherwise -> TERMINATE.
 *
 * So once the run-scoped corrective-instruction allowance is spent, the
 * FIRST round that is not literally `edited`/`executed`/`awaiting`
 * terminates the run — on a streak of ONE, against a policy whose own
 * `unproductiveRoundThreshold` is five.
 *
 * The allowance is deliberately RUN-SCOPED and is never replenished by a
 * productive round (`foldExecutionRound` preserves `instructionsInjected`).
 * That is correct and is NOT changed here. But it means that after
 * exhaustion the incumbent policy stops measuring CONSECUTIVE
 * UNPRODUCTIVITY ENTIRELY: a single read-only source inspection, taken
 * after verified edits and successful executions, is declared terminal
 * stagnation.
 *
 * `isAuthorizedInterventionReachable()` returns false at that point (the
 * allowance is spent and R2 is not installed in ordinary production), and
 * its own comment claims "the streak itself needs no condition here". That
 * is the reasoning error: it establishes that the R1 SEAM is unreachable,
 * not that STAGNATION is established.
 *
 * EVIDENCE CLASS
 * --------------
 *   REAL_PRODUCTION_SEAM: the REAL `AgentRuntime`, the REAL structural
 *     round classification, the REAL `foldExecutionRound` /
 *     `decideExecutionStagnation` / `applyExecutionStagnationDecision`
 *     accounting, the REAL `isAuthorizedInterventionReachable()` authority
 *     and the REAL shared `decideExecutionStagnationTermination` decision.
 *   SYNTHETIC: the scripted model and the tool handlers.
 *
 * The live incident's exact terminal decision inputs are NOT established by
 * this witness and are not claimed: this file establishes the DEFECT IN THE
 * PRODUCTION DECISION, not a historical reproduction.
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
// THE PRODUCTION POLICY
// ---------------------------------------------------------------------------

/**
 * The policy the VS Code session factory installs
 * (`apps/vscode/src/sdk/cline-session-factory.ts`): threshold five,
 * corrective-instruction allowance two, enabled.
 *
 * It is reproduced verbatim so the witness runs the PRODUCTION arithmetic.
 * The repair does NOT change any of these numbers.
 */
const PRODUCTION_POLICY = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	enabled: true,
} as const;

/**
 * The PRODUCTION terminal authority — the REAL shared pure decision, exactly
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

/** One captured terminal-authority decision input. */
interface CapturedDecisionInput {
	readonly roundProductivity: string;
	readonly unproductiveRounds: number;
	readonly recoveryInstructionsInjected: number;
	// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01-CORRECTION-01
	// (ESFP-01-C01): the RUN-SCOPED ceiling, captured alongside the
	// episode counter so the decision boundary is fully observable.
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

// ---------------------------------------------------------------------------
// PRODUCTION-SHAPED TOOLS
// ---------------------------------------------------------------------------

/**
 * A read-only source investigation.
 *
 * The input carries ONLY a `path`, so the runtime's structural classifier
 * sees no edit shape and no command array: the round is `inspected`. That is
 * exactly what a legitimate source inspection is.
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
	/** The run's terminal error, when the run ended in failure. */
	readonly error: unknown;
}

async function runTrajectory(options: {
	readonly steps: Array<() => AgentModelEvent[]>;
	/**
	 * ACT-CLINEMM-STAGNATION-AUTHORITY-SEMANTICS-01 (W2 CONTAINMENT
	 * QUALIFICATION).
	 *
	 * The task-scoped resource-admission envelope, attached through the SAME
	 * production seam the runtime host uses (`AgentRuntimeConfig.resourceBudget`
	 * — see `LocalRuntimeHost.resolveTaskResourceBudget()` ->
	 * `TaskResourceBudgetAuthority.acquire()`). When it is absent, the runtime
	 * constructs an envelope over `resourceLimits`, which ordinary production
	 * does not install either, so NO resource bound applies.
	 */
	readonly resourceBudget?: AgentResourceBudget;
	/**
	 * An OPERATOR-CANCELLATION seam: invoked immediately before the Nth
	 * source inspection executes, with the live runtime, so the witness can
	 * exercise the public operator abort API at a real point in the run.
	 */
	readonly beforeRead?: (runtime: AgentRuntime, readIndex: number) => void;
}): Promise<TrajectoryRun> {
	const reads = { count: 0 };
	const edits = { count: 0 };
	const commands = { count: 0 };
	const terminations: string[] = [];
	const inputs: CapturedDecisionInput[] = [];
	// The runtime is not yet constructed when the tools are built, so the
	// operator seam reads it through a holder.
	const holder: { runtime?: AgentRuntime } = {};

	const readTool = createReadSourceFileTool(reads);
	const originalRead = readTool.execute.bind(readTool);
	readTool.execute = async (input: unknown) => {
		if (options.beforeRead && holder.runtime) {
			options.beforeRead(holder.runtime, reads.count + 1);
		}
		return originalRead(input);
	};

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
			...PRODUCTION_POLICY,
			// The PRODUCTION terminal authority, wrapped ONLY to capture the
			// actual decision inputs inside the fixture.
			terminalAuthority: (observation) => {
				inputs.push(describeDecisionInput(observation));
				const decision = productionTerminalAuthority(observation);
				if (decision) {
					terminations.push(decision.reason);
				}
				return decision;
			},
		},
	});
	holder.runtime = runtime;

	const result = await runtime.run("Implement the bounded repair.");
	return {
		status: result.status,
		terminations,
		inputs,
		reads: reads.count,
		edits: edits.count,
		error: result.error,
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

/**
 * THE ELEVEN LEGITIMATE INVESTIGATIONS.
 *
 * Each one reads a DIFFERENT source file, because that is what bounded
 * engineering exploration is: the agent has verified progress behind it and
 * still needs to inspect several distinct files before it can make its next
 * productive edit. None of them is a repeat.
 */
const ELEVEN_DISTINCT_INVESTIGATIONS = [
	"src/core/controller/index.ts",
	"src/core/controller/state/updateSettings.ts",
	"src/sdk/cline-session-factory.ts",
	"sdk/packages/shared/src/agents/execution-stagnation.ts",
	"sdk/packages/agents/src/agent-runtime.ts",
	"sdk/packages/core/src/extensions/tools/execution-progress-classifier.ts",
	"proto/cline/state.proto",
	"src/shared/storage/state-keys.ts",
	"src/shared/ExtensionMessage.ts",
	"webview-ui/src/context/ExtensionStateContext.tsx",
	"src/core/controller/task/task.ts",
] as const;

// ---------------------------------------------------------------------------
// W1 — VERIFIED PROGRESS -> DISTINCT INVESTIGATION -> PRODUCTIVE EDIT
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-STAGNATION-AUTHORITY-SEMANTICS-01 / W1", () => {
	it("W1-R1: verified progress, then eleven DISTINCT source investigations, then a productive edit is NOT terminated", async () => {
		const run = await runTrajectory({
			steps: [
				// 1. VERIFIED SOURCE PROGRESS: a native edit lands.
				productiveEdit("edit_progress", "src/core/controller/index.ts"),
				// 2. ELEVEN DISTINCT, LEGITIMATE SOURCE INVESTIGATIONS the task
				//    requires. The recovery allowance (two) is spent during
				//    them — that is the PRODUCTION arithmetic, not a guess:
				//    the threshold is five, an injection resets the streak, so
				//    the allowance is spent on rounds 5 and 10 of the streak.
				...ELEVEN_DISTINCT_INVESTIGATIONS.map((path) => inspection(path)),
				// 3. THE NEXT SCRIPTED ACTION IS THE PRODUCTIVE EDIT the
				//    investigation was FOR.
				productiveEdit("edit_deliverable", "src/core/controller/index.ts"),
				() => finishStep(),
			],
		});

		// THE DECISION INPUTS ARE CAPTURED, and pinned for diagnosis.
		expect(run.inputs.length).toBeGreaterThan(0);

		// THE RED ASSERTION: the productive edit must be ALLOWED to run.
		expect(run.terminations).not.toContain(
			"execution_stagnation_recovery_exhausted",
		);
		expect(run.status).toBe("completed");
		// Both edits executed: the verified progress AND the deliverable.
		expect(run.edits).toBe(2);
		// Every one of the eleven investigations executed.
		expect(run.reads).toBe(ELEVEN_DISTINCT_INVESTIGATIONS.length);

		// THE ALLOWANCE REALLY WAS EXHAUSTED. Without this the witness would
		// prove nothing: the run must have reached the exhausted state and
		// still not have been terminated by it.
		expect(
			run.inputs.some((input) => input.recoveryInstructionsInjected === 2),
		).toBe(true);
	});

	it("W1-R2: the CONTROL — repeated MEANINGLESS inspection of ONE file terminates the run", async () => {
		// The same file, read over and over. This is genuine stagnation: no
		// new information is being acquired and no deliverable moves. It MUST
		// still terminate, or the repair would have removed containment.
		const run = await runTrajectory({
			steps: [
				...Array.from({ length: 24 }, () =>
					inspection("src/core/controller/index.ts"),
				),
				() => finishStep(),
			],
		});

		expect(run.terminations).toContain(
			"execution_stagnation_recovery_exhausted",
		);
		expect(run.status).toBe("aborted");
		expect(run.edits).toBe(0);
	});
});

// ---------------------------------------------------------------------------
// W2 — CONTAINMENT QUALIFICATION: WHICH INDEPENDENT BOUND APPLIES
// ---------------------------------------------------------------------------

/**
 * HOW MANY CONSECUTIVE UNPRODUCTIVE ROUNDS CONSUME THE WHOLE ALLOWANCE.
 *
 * An injection RESETS the streak, so with threshold five the two allowed
 * corrective instructions are spent when the streak reaches five and then
 * five again: TEN consecutive unproductive rounds. This is the PRODUCTION
 * arithmetic of the policy, not a witness preference.
 */
const ROUNDS_THAT_CONSUME_THE_ALLOWANCE =
	PRODUCTION_POLICY.unproductiveRoundThreshold *
	PRODUCTION_POLICY.maxRecoveryInstructions;

/**
 * THE SCRIPTED TRAJECTORY W2 QUALIFIES.
 *
 * Phase 1 — the allowance is POSITIVELY SPENT: ten DISTINCT source inspections
 * with no productive step, which is exactly what the production policy needs to
 * deliver both corrective instructions.
 * Phase 2 — the ABUSE the allowance invariant forbids: alternating one trivial
 * successful edit with one inspection. Each edit resets the consecutive streak,
 * so the stagnation authority's own threshold is never reached again and no
 * further instruction is authorized.
 *
 * Phase 2 is deliberately LONGER than the twenty rounds the previous witness
 * declared as its "bound", so the trajectory supplies more scripted work than
 * that fixture value ever allowed.
 */
const ALTERNATION_PAIRS = 14;
/**
 * The value the PREVIOUS W2 witness passed as `maxIterations`. It is recorded
 * here only as the historical fixture cap this trajectory must EXCEED — it is
 * not production authority and no longer caps anything.
 */
const PREVIOUS_FIXTURE_BOUND = 20;
const SCRIPTED_TOOL_ROUNDS =
	ROUNDS_THAT_CONSUME_THE_ALLOWANCE + ALTERNATION_PAIRS * 2;

function alternationSteps(): Array<() => AgentModelEvent[]> {
	const steps: Array<() => AgentModelEvent[]> = [];
	for (let index = 0; index < ROUNDS_THAT_CONSUME_THE_ALLOWANCE; index += 1) {
		steps.push(inspection(`src/recovery_${index}.ts`));
	}
	for (let index = 0; index < ALTERNATION_PAIRS; index += 1) {
		steps.push(productiveEdit(`edit_${index}`, `src/file_${index}.ts`));
		steps.push(inspection(`src/file_${index}.ts`));
	}
	steps.push(() => finishStep());
	return steps;
}

describe("ACT-CLINEMM-STAGNATION-AUTHORITY-SEMANTICS-01 / W2", () => {
	it("W2-R0: ordinary production installs NO independent resource bound [STRUCTURAL]", async () => {
		// THE QUESTION: which INDEPENDENTLY ENFORCED resource bound applies to
		// an ordinary production VS Code session?
		//
		// It is NOT answered by what CAN be configured. Both candidate bounds
		// are OPT-IN:
		//
		//   - `AgentRuntimeConfig.maxIterations` — the execution-budget
		//     authority. The production session factory installs `undefined`,
		//     so the runtime loop is unbounded.
		//   - the task-scoped `ResourceAdmissionEnvelope` — attached from the
		//     session-config builder ONLY when the operator's process
		//     environment declares limits, and `readOperatorResourceLimits()`
		//     is DEFAULT OFF.
		//
		// A configuration option is not an installed bound. This witness
		// establishes the installation FACT structurally; the witnesses below
		// then establish its consequence by execution.
		const fs = await import("node:fs");
		const path = await import("node:path");
		const repoRoot = path.resolve(
			new URL(".", import.meta.url).pathname,
			"../../../../",
		);
		const factorySource = fs.readFileSync(
			path.join(repoRoot, "apps/vscode/src/sdk/cline-session-factory.ts"),
			"utf8",
		);
		// The production factory declares the execution budget as ABSENT.
		expect(factorySource).toContain("maxIterations: undefined");

		const builderSource = fs.readFileSync(
			path.join(repoRoot, "apps/vscode/src/sdk/sdk-session-config-builder.ts"),
			"utf8",
		);
		// The envelope is attached ONLY when the operator opt-in resolves
		// limits; unset environment leaves the config byte-identical to a run
		// with no envelope at all.
		expect(builderSource).toContain(
			"const operatorResourceLimits = readOperatorResourceLimits()",
		);
		expect(builderSource).toContain("if (operatorResourceLimits)");
	});
	it("W2-R1: alternating trivial edits and reads never RENEWS the allowance — and nothing else bounds the run", async () => {
		// THE ABUSE THE AUC ALLOWANCE INVARIANT FORBIDS
		// ---------------------------------------------
		// "A verified edit is not sufficient by itself to permit unlimited
		// recovery renewal."
		//
		// W2-R0 established that ordinary production installs NEITHER the
		// iteration cap NOR a resource envelope, so this trajectory runs with
		// exactly the production configuration: no `maxIterations`, no
		// `resourceLimits`, no `resourceBudget`.
		//
		// The repair must NOT turn the alternation into unlimited RECOVERY
		// RENEWAL: the run-scoped corrective-instruction allowance must stay
		// SPENT. Conservation is asserted here — and, truthfully, the fact that
		// NOTHING terminates the run, which is why production containment is
		// UNESTABLISHED.
		const run = await runTrajectory({ steps: alternationSteps() });

		// BOTH RECOVERY INSTRUCTIONS WERE POSITIVELY CONSUMED.
		expect(run.inputs.length).toBeGreaterThan(0);
		expect(
			run.inputs.some(
				(input) =>
					input.recoveryInstructionsInjected ===
					PRODUCTION_POLICY.maxRecoveryInstructions,
			),
		).toBe(true);

		// THE CONSERVATION: no edit bought a new corrective instruction. The
		// allowance is never renewed beyond the policy's own maximum.
		const maxInjected = Math.max(
			...run.inputs.map((input) => input.recoveryInstructionsInjected),
		);
		expect(maxInjected).toBe(PRODUCTION_POLICY.maxRecoveryInstructions);

		// THE STAGNATION AUTHORITY NEVER FIRES on the alternation: an edit
		// resets the streak, so the consecutive-unproductivity threshold is
		// never reached again.
		expect(run.terminations).toEqual([]);

		// AND NOTHING ELSE TERMINATES IT. Every scripted round executed — all
		// thirty-eight, more than the twenty the previous witness declared as
		// its bound — and the run ended only because the SCRIPT ran out.
		expect(SCRIPTED_TOOL_ROUNDS).toBeGreaterThan(PREVIOUS_FIXTURE_BOUND);
		expect(run.reads + run.edits).toBe(SCRIPTED_TOOL_ROUNDS);
		expect(run.status).toBe("completed");
		// NOT a resource-admission refusal: no bound was installed to refuse.
		expect((run.error as Error | undefined)?.name).not.toBe(
			"ResourceAdmissionError",
		);
	});

	it("W2-R2: the INCUMBENT task-scoped envelope terminates the same trajectory at its exact accounting boundary [EXECUTED]", async () => {
		// THE INCUMBENT PRODUCTION SEAM
		// -----------------------------
		// A fixture-only `maxIterations` value proves nothing about production,
		// so this witness installs the REAL `ResourceAdmissionEnvelope` through
		// the SAME seam the runtime host uses to admit inference
		// (`AgentRuntimeConfig.resourceBudget`, resolved by
		// `LocalRuntimeHost.resolveTaskResourceBudget()` ->
		// `TaskResourceBudgetAuthority.acquire()`), and the runtime charges it
		// at the top of every round through `enforceLogicalAdmission()`.
		//
		// THE EXACT BOUND: one LOGICAL REQUEST per round. Fifteen are admitted
		// and the sixteenth is refused BEFORE dispatch.
		const admittedLogicalRequests = 15;
		const envelope = new ResourceAdmissionEnvelope({
			maxLogicalRequests: admittedLogicalRequests,
		});

		const run = await runTrajectory({
			steps: alternationSteps(),
			resourceBudget: envelope,
		});

		// THE EXACT TERMINATING AUTHORITY: the resource-admission refusal, NOT
		// the stagnation authority. It is a truthful FAILURE, not a completion
		// and not a cancellation.
		expect(run.terminations).toEqual([]);
		expect(run.status).toBe("failed");
		const error = run.error as Error | undefined;
		expect(error?.name).toBe("ResourceAdmissionError");
		expect(String(error?.message)).toContain("LOGICAL_REQUEST_LIMIT_EXHAUSTED");

		// THE EXACT APPLICABLE ACCOUNTING BOUNDARY: fifteen admitted logical
		// requests, each of which executed exactly one tool.
		expect(run.reads + run.edits).toBe(admittedLogicalRequests);
		// SUBSEQUENT TOOL EXECUTION DID NOT OCCUR: the remaining scripted
		// rounds — including every later trivial edit — never ran.
		expect(run.reads + run.edits).toBeLessThan(SCRIPTED_TOOL_ROUNDS);

		// THE SPENT RECOVERY ALLOWANCE IS UNCHANGED: still exactly two, never
		// renewed by the alternation and not extended by the termination.
		const maxInjected = Math.max(
			...run.inputs.map((input) => input.recoveryInstructionsInjected),
		);
		expect(maxInjected).toBe(PRODUCTION_POLICY.maxRecoveryInstructions);
	});
});

// ---------------------------------------------------------------------------
// W3 — GENUINE REPEATED FAILURES STILL TERMINATE
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-STAGNATION-AUTHORITY-SEMANTICS-01 / W3", () => {
	it("W3-R1: a run whose every experiment FAILS is still bounded-terminated", async () => {
		// A failed execution is a real result, but it is NOT progress: it does
		// not reset the streak. A run that keeps failing therefore reaches the
		// threshold and is terminated. The repair does not change this.
		const run = await runTrajectory({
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
	});
});

// ---------------------------------------------------------------------------
// W4 — OPERATOR STOP AUTHORITY REMAINS EFFECTIVE
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-STAGNATION-AUTHORITY-SEMANTICS-01 / W4", () => {
	it("W4-R1: an operator cancellation still ends the run and is NOT attributed to stagnation", async () => {
		// The operator presses stop during the run. This must remain fully
		// effective: the repair adds a `continue` branch and nothing else, so
		// it cannot suppress an authoritative cancellation.
		const run = await runTrajectory({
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
		// The stagnation authority never got to declare a terminal stall: the
		// operator stopped the run long before any streak could accumulate.
		expect(run.terminations).not.toContain(
			"execution_stagnation_recovery_exhausted",
		);
		expect(run.reads).toBeLessThan(6);
	});
});

// ---------------------------------------------------------------------------
// W5 — TARGETED ABLATION: THE STREAK GATE IS THE LOAD-BEARING DISCRIMINATOR
// ---------------------------------------------------------------------------

/**
 * The PREDECESSOR decision, reproduced verbatim EXCEPT for the streak gate.
 *
 * It is the ablation control: identical inputs, identical policy, one branch
 * removed. If it reaches a DIFFERENT verdict on the SAME captured observation,
 * the removed branch is proven load-bearing rather than incidental.
 */
function predecessorDecisionWithoutStreakGate(
	observation: ExecutionStagnationTerminalObservation,
): "continue" | "terminate" {
	if (
		observation.roundProductivity === "edited" ||
		observation.roundProductivity === "executed" ||
		observation.roundProductivity === "awaiting"
	) {
		return "continue";
	}
	// NO streak gate.
	if (observation.authorizedInterventionReachable) {
		return "continue";
	}
	if (
		observation.recoveryInstructionsInjected <
		PRODUCTION_POLICY.maxRecoveryInstructions
	) {
		return "continue";
	}
	return "terminate";
}

describe("ACT-CLINEMM-STAGNATION-AUTHORITY-SEMANTICS-01 / W5", () => {
	it("W5-R1: ABLATION — removing ONLY the streak gate restores the false termination on the SAME inputs", async () => {
		// The exact W1-R1 trajectory, replayed to capture its decision inputs.
		const run = await runTrajectory({
			steps: [
				productiveEdit("edit_progress", "src/core/controller/index.ts"),
				...ELEVEN_DISTINCT_INVESTIGATIONS.map((path) => inspection(path)),
				productiveEdit("edit_deliverable", "src/core/controller/index.ts"),
				() => finishStep(),
			],
		});

		// The RED-shaped observation really occurred: a read-only round on a
		// STREAK OF ONE with the allowance already spent.
		const redShaped = run.inputs.filter(
			(input) =>
				input.roundProductivity === "inspected" &&
				input.recoveryInstructionsInjected ===
					PRODUCTION_POLICY.maxRecoveryInstructions &&
				!input.authorizedInterventionReachable,
		);
		expect(redShaped.length).toBeGreaterThan(0);
		expect(
			redShaped.some(
				(input) =>
					input.unproductiveRounds <
					PRODUCTION_POLICY.unproductiveRoundThreshold,
			),
		).toBe(true);

		// EVERY such observation is now CONTINUE under the repaired decision,
		// and TERMINATE under the ablation. Same inputs, one branch apart.
		for (const input of redShaped) {
			const observation: ExecutionStagnationTerminalObservation = {
				unproductiveRounds: input.unproductiveRounds,
				toolNames: [],
				editAttempts: 0,
				roundProductivity:
					input.roundProductivity as ExecutionStagnationTerminalObservation["roundProductivity"],
				recoveryInstructionsInjected: input.recoveryInstructionsInjected,
				runRecoveryInstructionsInjected:
					input.runRecoveryInstructionsInjected,
				authorizedInterventionReachable: input.authorizedInterventionReachable,
			};

			expect(
				decideExecutionStagnationTermination(observation, PRODUCTION_POLICY)
					.kind,
			).toBe("continue");
			expect(predecessorDecisionWithoutStreakGate(observation)).toBe(
				"terminate",
			);
		}
	});

	it("W5-R2: the gate does NOT rescue a run that never made progress", async () => {
		// NECESSITY IN THE OTHER DIRECTION: the gate must not become an escape
		// hatch. On a trajectory with NO productive round at all, the streak
		// reaches the threshold and the repaired decision still TERMINATES.
		// The ablation would terminate too — the gate is not what decides it.
		const observation: ExecutionStagnationTerminalObservation = {
			unproductiveRounds: PRODUCTION_POLICY.unproductiveRoundThreshold,
			toolNames: ["read_source_file"],
			editAttempts: 0,
			roundProductivity: "inspected",
			recoveryInstructionsInjected: PRODUCTION_POLICY.maxRecoveryInstructions,
			runRecoveryInstructionsInjected:
				PRODUCTION_POLICY.maxRecoveryInstructions,
			authorizedInterventionReachable: false,
		};
		expect(
			decideExecutionStagnationTermination(observation, PRODUCTION_POLICY).kind,
		).toBe("terminate");
		expect(predecessorDecisionWithoutStreakGate(observation)).toBe("terminate");
	});
});
