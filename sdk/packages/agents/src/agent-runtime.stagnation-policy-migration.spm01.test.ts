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

import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentResourceBudget,
	AgentTool,
} from "@cline/shared";
import {
	decideExecutionStagnationTermination,
	EXECUTION_STAGNATION_TERMINATION_REASON,
	type ExecutionStagnationTerminalObservation,
	establishTaskGlobalInferenceAuthority,
} from "@cline/shared";
import { describe, expect, it } from "vitest";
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
	/**
	 * ACT-CLINEMM-STAGNATION-POLICY-MIGRATION-01-CORRECTION-01 (SPM-01-C1).
	 *
	 * The runtime's OWN retained decision evidence, read through the
	 * incumbent capture-time read surface. It is used to establish which limit
	 * the recovery evaluation ATTRIBUTED the exhaustion to.
	 */
	readonly evaluationReasons: readonly string[];
	/** The RUN-scoped recovery counts recorded at each evaluation boundary. */
	readonly evaluationRunCounts: readonly number[];
}

/**
 * HOW the task-global entitlement is supplied to the runtime.
 *
 * ACT-CLINEMM-STAGNATION-POLICY-MIGRATION-01-CORRECTION-01 (SPM-01-C1).
 *
 * Each mode corresponds to one CONSTRUCTION BOUNDARY, and the whole point of
 * the discriminator is that only the first one is the qualified production
 * composition:
 *
 *   "host-qualified"  the task owner that OWNS the envelope established the
 *                     capability — the qualified construction seam;
 *   "direct-budget"   a generic direct runtime construction that supplies its
 *                     own finite envelope and establishes NOTHING;
 *   "custom-budget"   a structurally compatible CUSTOM budget that exposes a
 *                     finite `grantState()` — the exact shape the delivered
 *                     SPM-01 mistook for a qualified authority.
 */
type BudgetMode = "host-qualified" | "direct-budget" | "custom-budget";

/**
 * A STRUCTURALLY COMPATIBLE CUSTOM BUDGET.
 *
 * It is NOT a `ResourceAdmissionEnvelope`: it is an independent implementation
 * of the admission surface that ALSO exposes the finite `grantState()` shape.
 * Under the delivered SPM-01 this was sufficient to obtain the migrated
 * composition. It must not be.
 */
class CustomFiniteBudget implements AgentResourceBudget {
	private consumed = 0;
	private readonly ceiling: number;
	constructor(ceiling: number) {
		this.ceiling = ceiling;
	}
	admitLogicalRequest() {
		if (this.consumed >= this.ceiling) {
			return {
				ok: false as const,
				reason: "LOGICAL_REQUEST_LIMIT_EXHAUSTED" as const,
			};
		}
		this.consumed += 1;
		return { ok: true as const };
	}
	admitPhysicalAttempt() {
		return { ok: true as const };
	}
	markProviderQuotaExhausted() {}
	get exhausted() {
		return this.consumed >= this.ceiling;
	}
	/** The STRUCTURAL shape SPM-01 probed. */
	grantState() {
		return {
			consumed: this.consumed,
			allocated: this.ceiling,
			authorized: this.ceiling,
			trancheSize: undefined,
			consumedEvidenceCount: 0,
		};
	}
	snapshot() {
		return {
			logicalRequests: this.consumed,
			physicalAttempts: 0,
			providerQuotaExhausted: false,
			denialCount: 0,
		};
	}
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
	/**
	 * The CONSTRUCTION BOUNDARY. Defaults to the qualified production
	 * composition, which is what the incident witnesses exercise.
	 */
	readonly budgetMode?: BudgetMode;
	/**
	 * The host's own NORMALIZED execution capability. When child execution is
	 * reachable the qualified host establishes the capability with
	 * `singleAgentExecution: false`, exactly as `LocalRuntimeHost` does.
	 */
	readonly hostChildExecutionReachable?: boolean;
}): Promise<WitnessRun> {
	const model = new ScriptedModel(options.steps);
	const budgetMode: BudgetMode = options.budgetMode ?? "host-qualified";
	const envelope =
		budgetMode === "custom-budget"
			? new CustomFiniteBudget(options.maxLogicalRequests)
			: new ResourceAdmissionEnvelope({
					maxLogicalRequests: options.maxLogicalRequests,
				});
	const terminations: string[] = [];
	let maxRunRecoveryInstructions = 0;
	let maxEpisodeRecoveryInstructions = 0;

	const runtime = new AgentRuntime({
		model,
		tools: [createReadTool(), createEditTool(), ...(options.extraTools ?? [])],
		// THE TASK-GLOBAL ENTITLEMENT: the real production envelope class, or
		// the structurally compatible custom budget.
		resourceBudget: envelope,
		// THE QUALIFIED CONSTRUCTION PROVENANCE.
		//
		// Only the qualified mode establishes it, and it is minted by the SAME
		// production function the runtime host uses. The other two boundaries
		// establish NOTHING, which is exactly what a generic SDK consumer and a
		// custom-budget caller get.
		...(budgetMode === "host-qualified"
			? {
					taskGlobalInferenceAuthority: establishTaskGlobalInferenceAuthority({
						envelope,
						singleAgentExecution: options.hostChildExecutionReachable !== true,
					}),
				}
			: {}),
		maxIterations: options.maxIterations ?? 120,
		executionStagnationPolicy: {
			...PRODUCTION_POLICY,
			// THE PRODUCTION TERMINAL AUTHORITY, installed exactly as the VS
			// Code session factory installs it. It reads the composition from
			// the RUNTIME-PUBLISHED observation.
			terminalAuthority: (
				observation: ExecutionStagnationTerminalObservation,
			) => {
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
		// THE RUNTIME'S OWN RETAINED DECISION EVIDENCE, read through the
		// incumbent capture-time read surface. Nothing is reconstructed here:
		// these are the records the runtime itself captured.
		evaluationReasons: (
			runtime.executionStagnationDecisionSnapshot()?.records ?? []
		)
			.filter((record) => record.kind === "recovery_evaluation")
			.map((record) => String(record.evaluationReason)),
		evaluationRunCounts: (
			runtime.executionStagnationDecisionSnapshot()?.records ?? []
		)
			.filter((record) => record.kind === "recovery_evaluation")
			.map((record) => record.runInstructionsAfter ?? -1),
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
		// ACT-CLINEMM-STAGNATION-POLICY-MIGRATION-01-CORRECTION-01 (SPM-01-C1):
		// THE ACTUAL EXPECTED TERMINAL STATUS, not merely "it did not throw".
		// The incident shape ENDS on a scripted assistant turn, so a run that
		// survived the third stall must COMPLETE.
		expect(run.status).toBe("completed");
		expect(run.errorMessage).toBeUndefined();
	});
});

describe("SPM-01 W2 — THE EXECUTABLE SCOPE DISCRIMINATOR", () => {
	/**
	 * THE ONE TRAJECTORY every discriminator below reuses: the incident shape
	 * whose third stall is the decision boundary the migration changes.
	 */
	const incident = incidentShapedSteps;

	it("W2-1 QUALIFIED production construction ENABLES the migrated composition", async () => {
		const run = await runWitness({
			steps: incident(),
			maxLogicalRequests: 60,
			budgetMode: "host-qualified",
		});

		// THE ADMISSION DECISION: a FIFTH instruction was really injected,
		// past the historical run-wide ceiling of four.
		expect(run.maxRunRecoveryInstructions).toBe(5);
		expect(run.maxRunRecoveryInstructions).toBeGreaterThan(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		);

		// THE TERMINAL DECISION: no run-ceiling stop was concluded.
		expect(run.terminations).toEqual([]);
		expect(run.status).toBe("completed");
	});

	it("W2-2 generic DIRECT runtime construction with a finite local budget stays LEGACY", async () => {
		const run = await runWitness({
			steps: incident(),
			maxLogicalRequests: 60,
			// THE ONLY DIFFERENCE from W2-1: no qualified provenance is
			// established. The budget is the REAL production envelope class,
			// finite and structurally identical — which is exactly why
			// structure alone must not qualify.
			budgetMode: "direct-budget",
		});

		// THE TERMINAL DECISION: the incumbent run-wide ceiling of four bound
		// the SAME trajectory.
		expect(run.terminations).toEqual([EXECUTION_STAGNATION_TERMINATION_REASON]);
		// THE ADMISSION DECISION: the fifth instruction was never admitted.
		expect(run.maxRunRecoveryInstructions).toBeLessThanOrEqual(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		);
		expect(run.status).toBe("aborted");
	});

	it("W2-3 an UNQUALIFIED custom budget exposing finite grantState cannot activate migration", async () => {
		const run = await runWitness({
			steps: incident(),
			maxLogicalRequests: 60,
			// THE EXACT SHAPE the delivered SPM-01 mistook for a qualified
			// authority: an independent budget that exposes a FINITE
			// `grantState()`. It is not the host's envelope and no host
			// established the capability, so it must stay LEGACY.
			budgetMode: "custom-budget",
		});

		expect(run.terminations).toEqual([EXECUTION_STAGNATION_TERMINATION_REASON]);
		expect(run.maxRunRecoveryInstructions).toBeLessThanOrEqual(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		);
		expect(run.status).toBe("aborted");
	});

	it("W2-4 DELEGATION-ENABLED execution stays LEGACY even under the qualified host", async () => {
		const run = await runWitness({
			steps: incident(),
			maxLogicalRequests: 60,
			budgetMode: "host-qualified",
			// The qualified HOST's own normalized execution configuration
			// reaches child execution, so it establishes the capability with
			// `singleAgentExecution: false` — exactly as `LocalRuntimeHost`
			// does for `enableSpawnAgent` / `enableAgentTeams`.
			hostChildExecutionReachable: true,
			// The effective tool set ALSO carries the delegation surface.
			extraTools: [createSpawnAgentTool()],
		});

		expect(run.terminations).toEqual([EXECUTION_STAGNATION_TERMINATION_REASON]);
		expect(run.maxRunRecoveryInstructions).toBeLessThanOrEqual(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		);
		expect(run.status).toBe("aborted");
	});
});

describe("SPM-01 W3-F — ONE runtime execution: fifth admission, continued charging, then GLOBAL exhaustion", () => {
	/**
	 * ACT-CLINEMM-STAGNATION-POLICY-MIGRATION-01-CORRECTION-01 (SPM-01-C1).
	 *
	 * THE COMBINED CONTAINMENT WITNESS.
	 *
	 * The incident shape reaches the FIFTH historical recovery admission, and
	 * execution then CONTINUES under the finite task-global entitlement until
	 * that entitlement is genuinely SPENT. Everything below is observed in ONE
	 * real runtime execution — no part of it is composed from separate runs.
	 */
	function incidentThenRelentlessStalling(
		tailRounds: number,
	): Array<() => AgentModelEvent[]> {
		const steps: Array<() => AgentModelEvent[]> = [];
		let id = 0;
		const stall = (count: number) => {
			for (let round = 0; round < count; round += 1) {
				steps.push(stalledStep(`call_${id++}`));
			}
		};
		// THE INCIDENT SHAPE, without its terminal scripted turn: two resolved
		// episodes, then the third stall that carries the FIFTH admission.
		stall(5);
		stall(5);
		steps.push(productiveStep(`call_${id++}`));
		stall(5);
		stall(5);
		steps.push(productiveStep(`call_${id++}`));
		stall(5);
		// ...and then it never recovers: the global entitlement is the ONLY
		// thing left that can stop it.
		stall(tailRounds);
		return steps;
	}

	it("admits the fifth recovery, keeps charging, then stops on the GLOBAL entitlement with no dispatch beyond it", async () => {
		const MAX_LOGICAL_REQUESTS = 30;
		const run = await runWitness({
			steps: incidentThenRelentlessStalling(40),
			maxLogicalRequests: MAX_LOGICAL_REQUESTS,
		});

		// (1) FIFTH (or subsequent) HISTORICAL RECOVERY ADMISSION.
		expect(run.maxRunRecoveryInstructions).toBeGreaterThanOrEqual(5);
		expect(run.maxRunRecoveryInstructions).toBeGreaterThan(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		);

		// (2) THE EPISODE BOUND STILL GOVERNED EACH EPISODE.
		expect(run.maxEpisodeRecoveryInstructions).toBeLessThanOrEqual(
			PRODUCTION_POLICY.maxRecoveryInstructions,
		);

		// (3) CONTINUED AUTHORITATIVE GLOBAL LOGICAL CHARGING: every dispatched
		// request was charged, and charging continued well past the point at
		// which the historical run ceiling of four would have stopped it.
		expect(run.consumed).toBeGreaterThan(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		);

		// (4) SUBSEQUENT GLOBAL ENTITLEMENT EXHAUSTION, with the EXACT
		// consumed entitlement and the ACTUAL dispatch count.
		expect(run.consumed).toBe(MAX_LOGICAL_REQUESTS);
		expect(run.dispatched).toBe(MAX_LOGICAL_REQUESTS);

		// (5) NO DISPATCH BEYOND EXHAUSTION: the transport recorded exactly the
		// charged cardinality, so the denied request never reached the provider.
		expect(run.dispatched).toBe(run.consumed);

		// (6) THE TERMINAL OUTCOME IS ATTRIBUTABLE TO THE GLOBAL ADMISSION
		// AUTHORITY: the run failed on the envelope's own refusal reason, and
		// NO stagnation terminal decision was ever taken.
		expect(run.terminations).toEqual([]);
		expect(run.status).toBe("failed");
		expect(run.errorMessage).toContain("Inference admission denied");
		expect(run.errorMessage).toContain("LOGICAL_REQUEST_LIMIT_EXHAUSTED");
	});

	it("never reports the OBSERVATIONAL historical ceiling as binding exhaustion", async () => {
		// The SAME trajectory, stopped by the global entitlement only after the
		// historical ceiling of four has been exceeded.
		const run = await runWitness({
			steps: incidentThenRelentlessStalling(40),
			maxLogicalRequests: 30,
		});

		// The historical ceiling really WAS exceeded at the decision boundaries
		// the runtime recorded...
		expect(Math.max(...run.evaluationRunCounts)).toBeGreaterThan(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		);

		// ...and yet it is never ATTRIBUTED as the limit that bound anything.
		expect(run.evaluationReasons).not.toContain("run_ceiling_exhausted");
		expect(run.evaluationReasons).not.toContain("both_exhausted");

		// The only exhaustion the attribution may name is the EPISODE bound,
		// which is the sole remaining binding authority under this composition.
		for (const reason of run.evaluationReasons) {
			expect([
				"below_threshold",
				"available",
				"episode_allowance_exhausted",
			]).toContain(reason);
		}
	});

	it("the LEGACY composition still attributes its exhaustion to the run ceiling", async () => {
		// THE SAME trajectory at the SAME entitlement, WITHOUT the qualified
		// provenance. The historical ceiling binds, and the attribution must
		// still say so — the repair must not blind the legacy evidence.
		const run = await runWitness({
			steps: incidentThenRelentlessStalling(40),
			maxLogicalRequests: 30,
			budgetMode: "direct-budget",
		});

		expect(run.evaluationReasons).toContain("run_ceiling_exhausted");
		expect(run.terminations).toEqual([EXECUTION_STAGNATION_TERMINATION_REASON]);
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
		expect(run.terminations).toEqual([EXECUTION_STAGNATION_TERMINATION_REASON]);

		// The run-wide counter never exceeded the policy ceiling of four.
		expect(run.maxRunRecoveryInstructions).toBeLessThanOrEqual(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		);
		expect(run.status).toBe("aborted");
	});
});
