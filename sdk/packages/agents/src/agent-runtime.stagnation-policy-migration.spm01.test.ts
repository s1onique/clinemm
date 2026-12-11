/**
 * ACT-CLINEMM-STAGNATION-POLICY-MIGRATION-01 (SPM-01) — W3 RUNTIME WITNESSES
 * (A, D, E-runtime).
 *
 * WHAT THESE WITNESSES ESTABLISH
 * ------------------------------
 * The shared-layer witnesses prove the EVALUATORS' decisions. These prove the
 * same composition reached through the REAL runtime: the real `AgentRuntime`
 * loop, its real stagnation accounting, the real task-global
 * `ResourceAdmissionEnvelope` charged before every provider dispatch, and the
 * PRODUCTION policy shape (5 / 2 / 4) with the real
 * `decideExecutionStagnationTermination` installed exactly as the VS Code
 * session factory installs it.
 *
 *   A. INCIDENT-SHAPED MECHANICAL REPAIR. Run-wide expenditure reaches 4 while
 *      the current episode's allowance is unused and a FINITE task-global
 *      entitlement remains. Recovery is still admitted (a FIFTH instruction is
 *      injected), no independent run-ceiling terminal decision is taken, and
 *      subsequent governed inference keeps consuming the entitlement.
 *   D. GLOBAL EXHAUSTION. The task-global entitlement is exhausted while local
 *      recovery would still be available. NO subsequent governed dispatch
 *      occurs and the stop is attributable to the ENTITLEMENT, not to
 *      stagnation.
 *   E. LEGACY FALLBACK. With a delegation tool reachable (`spawn_agent`), the
 *      composition is NOT qualified, and the incumbent run-wide ceiling of
 *      four terminates the SAME incident shape.
 *
 * The `containment` the terminal authority reads is NOT injected by this
 * fixture: the runtime publishes it from production facts
 * (`resolveExecutionStagnationContainment()`), which is exactly the wiring
 * under test.
 *
 * SYNTHETIC: the model transport and the tool handlers are scripted and
 * labelled. Every accounting value asserted is read back from the runtime's own
 * authority (`gateState()` / the real envelope), never assumed.
 */

import { describe, expect, it } from "vitest";
import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentTool,
} from "@cline/shared";
import {
	decideExecutionStagnationTermination,
	EXECUTION_STAGNATION_TERMINATION_REASON,
	type ExecutionStagnationTerminalObservation,
} from "@cline/shared";
import { AgentRuntime } from "./agent-runtime";
import { ResourceAdmissionEnvelope } from "./resource-admission";

/**
 * The PRODUCTION stagnation policy shape (threshold 5 / episode 2 / run 4).
 *
 * The SAME object is handed to the runtime AND to the terminal authority, as
 * the VS Code session factory does.
 */
const PRODUCTION_POLICY = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const;

/** A scripted model transport. It records every DISPATCHED request. */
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

/** One round that asks for the read-only inspection tool. */
function stalledStep(id: string): () => AgentModelEvent[] {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId: id,
			toolName: "read_source_file",
			inputText: JSON.stringify({ path: "src/index.ts" }),
		},
		{ type: "finish", reason: "tool-calls" },
	];
}

/** One round that performs a successful native edit (qualified progress). */
function productiveStep(id: string): () => AgentModelEvent[] {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId: id,
			toolName: "apply_edit",
			inputText: JSON.stringify({
				path: "src/index.ts",
				old_text: "a",
				new_text: "b",
			}),
		},
		{ type: "finish", reason: "tool-calls" },
	];
}

/** The final assistant round. */
function finishStep(): () => AgentModelEvent[] {
	return () => [
		{ type: "text-delta", text: "done" },
		{ type: "finish", reason: "stop" },
	];
}

/** A read-only inspection tool: the round is classified `inspected`. */
function createReadTool(): AgentTool {
	return {
		name: "read_source_file",
		description: "Reads a source file",
		inputSchema: { type: "object" },
		async execute(input: unknown) {
			return `contents of ${String((input as { path?: string }).path ?? "")}`;
		},
	} as unknown as AgentTool;
}

/** A native edit tool: the round is classified `edited`. */
function createEditTool(): AgentTool {
	return {
		name: "apply_edit",
		description: "Applies a native edit",
		inputSchema: { type: "object" },
		async execute() {
			return "edit applied";
		},
	} as unknown as AgentTool;
}

/**
 * THE DELEGATION TOOL, present only where the witness deliberately leaves
 * child execution REACHABLE. It never runs: its mere presence in the effective
 * tool set is the production fact that disqualifies single-agent scope.
 */
function createSpawnAgentTool(): AgentTool {
	return {
		name: "spawn_agent",
		description: "Delegates work to a sub-agent",
		inputSchema: { type: "object" },
		async execute() {
			throw new Error("the witness never delegates");
		},
	} as unknown as AgentTool;
}

/** The observable outcome of ONE production runtime run. */
interface WitnessRun {
	/** Dispatched provider requests — the governed dispatch cardinality. */
	readonly dispatched: number;
	/** Logical requests the task-global envelope actually charged. */
	readonly consumed: number;
	/** Every stagnation termination the REAL terminal authority returned. */
	readonly terminations: readonly string[];
	/** The highest RUN-WIDE recovery count any decision boundary observed. */
	readonly maxRunRecoveryInstructions: number;
	/** The highest EPISODE recovery count any decision boundary observed. */
	readonly maxEpisodeRecoveryInstructions: number;
	/** Terminal status, or `"threw"` when the run raised. */
	readonly status: string;
	/** The raised error, when the run raised. */
	readonly error: unknown;
	/** The run's error message, whether the run failed or raised. */
	readonly errorMessage: string | undefined;
}

/**
 * Run the REAL runtime over a scripted trajectory under a REAL task-global
 * envelope, capturing what the REAL terminal authority was actually handed.
 */
async function runWitness(options: {
	readonly steps: Array<() => AgentModelEvent[]>;
	readonly maxLogicalRequests: number;
	readonly extraTools?: readonly AgentTool[];
	readonly maxIterations?: number;
}): Promise<WitnessRun> {
	const model = new ScriptedModel(options.steps);
	const envelope = new ResourceAdmissionEnvelope({
		maxLogicalRequests: options.maxLogicalRequests,
	});
	const terminations: string[] = [];
	let maxRunRecoveryInstructions = 0;
	let maxEpisodeRecoveryInstructions = 0;

	const runtime = new AgentRuntime({
		model,
		tools: [createReadTool(), createEditTool(), ...(options.extraTools ?? [])],
		// THE TASK-GLOBAL ENTITLEMENT: the real production envelope class.
		resourceBudget: envelope,
		maxIterations: options.maxIterations ?? 120,
		executionStagnationPolicy: {
			...PRODUCTION_POLICY,
			// THE PRODUCTION TERMINAL AUTHORITY, installed exactly as the VS
			// Code session factory installs it. It reads the composition from
			// the RUNTIME-PUBLISHED observation.
			terminalAuthority: (observation: ExecutionStagnationTerminalObservation) => {
				maxRunRecoveryInstructions = Math.max(
					maxRunRecoveryInstructions,
					observation.runRecoveryInstructionsInjected,
				);
				maxEpisodeRecoveryInstructions = Math.max(
					maxEpisodeRecoveryInstructions,
					observation.recoveryInstructionsInjected,
				);
				const decision = decideExecutionStagnationTermination(
					observation,
					PRODUCTION_POLICY,
				);
				if (decision.kind !== "terminate") {
					return undefined;
				}
				terminations.push(decision.reason);
				return { terminate: true, reason: decision.reason };
			},
		},
	});

	let status = "returned";
	let error: unknown;
	let errorMessage: string | undefined;
	try {
		const result = await runtime.run("Complete the bounded repair.");
		status = result.status;
		// A refused admission is reported as a FAILED run whose error carries
		// the envelope's own authoritative reason.
		error = result.error;
		errorMessage = result.error?.message;
	} catch (raised) {
		status = "threw";
		error = raised;
		errorMessage = (raised as Error).message;
	}

	return {
		dispatched: model.requests.length,
		consumed: envelope.snapshot().logicalRequests,
		terminations,
		maxRunRecoveryInstructions,
		maxEpisodeRecoveryInstructions,
		status,
		error,
		errorMessage,
	};
}

/**
 * THE INCIDENT-SHAPED TRAJECTORY.
 *
 * Two recovery episodes each spend their FULL local allowance, and each is
 * RESOLVED by an accepted edit. The run-wide counter therefore stands at FOUR
 * with the episode allowance fresh (0 of 2) and the global entitlement intact,
 * and the trajectory then stalls again — the exact shape all three live
 * incidents ended on.
 *
 * The final stall is what the repair must survive: under the incumbent
 * composition the terminal authority terminates there, and under the migrated
 * composition recovery is admitted and execution continues.
 */
function incidentShapedSteps(): Array<() => AgentModelEvent[]> {
	const steps: Array<() => AgentModelEvent[]> = [];
	let id = 0;
	const stall = (count: number) => {
		for (let round = 0; round < count; round += 1) {
			steps.push(stalledStep(`call_${id++}`));
		}
	};
	// Episode 1: two corrective instructions, then qualified progress.
	stall(5);
	stall(5);
	steps.push(productiveStep(`call_${id++}`));
	// Episode 2: two corrective instructions, then qualified progress.
	stall(5);
	stall(5);
	steps.push(productiveStep(`call_${id++}`));
	// The third stall: the decision boundary the migration changes.
	stall(5);
	steps.push(finishStep());
	return steps;
}

describe("SPM-01 W3-A — under qualified finite global containment the incident shape RECOVERS", () => {
	it("admits a FIFTH recovery, takes NO run-ceiling terminal decision, and keeps charging the entitlement", async () => {
		// A generous FINITE entitlement: the global bound is real but far from
		// spent, which is exactly the live incident posture.
		const run = await runWitness({
			steps: incidentShapedSteps(),
			maxLogicalRequests: 60,
		});

		// (1) NO INDEPENDENT RUN-CEILING TERMINAL DECISION was taken. The
		// incumbent authority would have terminated at run 4 / episode 0.
		expect(run.terminations).toEqual([]);

		// (2) RECOVERY WAS ADMITTED PAST THE HISTORICAL CEILING: the run-wide
		// counter reached FIVE, i.e. a fifth corrective instruction was really
		// injected, and it exceeded the policy's run-wide limit of four.
		expect(run.maxRunRecoveryInstructions).toBeGreaterThan(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		);
		expect(run.maxRunRecoveryInstructions).toBe(5);

		// (3) THE EPISODE BOUND REMAINED IN FORCE AND BOUNDED: the per-episode
		// allowance was never exceeded, so only the RUN-WIDE authority was
		// retired. The episode authority still governs each episode.
		expect(run.maxEpisodeRecoveryInstructions).toBeGreaterThan(0);
		expect(run.maxEpisodeRecoveryInstructions).toBeLessThanOrEqual(
			PRODUCTION_POLICY.maxRecoveryInstructions,
		);

		// (4) SUBSEQUENT GOVERNED INFERENCE STILL CONSUMED THE ENTITLEMENT, and
		// every dispatched request was charged exactly once.
		expect(run.consumed).toBeGreaterThan(0);
		expect(run.consumed).toBe(run.dispatched);
		expect(run.status).not.toBe("threw");
	});
});

describe("SPM-01 W3-D — global entitlement exhaustion stops the run without a stagnation decision", () => {
	it("dispatches nothing after the entitlement is spent and attributes the stop to the ENTITLEMENT", async () => {
		const steps: Array<() => AgentModelEvent[]> = [];
		for (let round = 0; round < 40; round += 1) {
			steps.push(stalledStep(`call_d${round}`));
		}
		steps.push(finishStep());

		const run = await runWitness({ steps, maxLogicalRequests: 6 });

		// THE ENTITLEMENT IS THE AUTHORITY THAT STOPPED THE RUN, not the
		// stagnation machinery: NO stagnation termination was ever returned.
		expect(run.terminations).toEqual([]);

		// NO SUBSEQUENT GOVERNED DISPATCH: the consumed count is exactly the six
		// that were charged, and the denied seventh request never reached the
		// provider.
		expect(run.consumed).toBe(6);
		expect(run.dispatched).toBe(6);

		// The terminal outcome is the truthful admission refusal, raised before
		// any provider dispatch. The runtime reports it as a FAILED run carrying
		// the envelope's own authoritative reason.
		expect(run.status).toBe("failed");
		expect(run.errorMessage).toContain("Inference admission denied");
		expect(run.errorMessage).toContain("LOGICAL_REQUEST_LIMIT_EXHAUSTED");
	});
});

describe("SPM-01 W3-E — reachable child execution preserves the INCUMBENT ceiling of four", () => {
	it("terminates the SAME incident shape at run 4 when a delegation tool is present", async () => {
		const run = await runWitness({
			steps: incidentShapedSteps(),
			maxLogicalRequests: 60,
			// THE ONLY DIFFERENCE from W3-A: child execution is REACHABLE.
			extraTools: [createSpawnAgentTool()],
		});

		// The migration did NOT silently expand into unqualified scope: the
		// incumbent run-wide ceiling terminated the run.
		expect(run.terminations).toEqual([
			EXECUTION_STAGNATION_TERMINATION_REASON,
		]);

		// The run-wide counter never exceeded the policy ceiling of four.
		expect(run.maxRunRecoveryInstructions).toBeLessThanOrEqual(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		);
		expect(run.status).toBe("aborted");
	});
});
