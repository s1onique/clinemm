/**
 * ACT-CLINEMM-ESPC-03-C1-C2 — R21a (F01) PRODUCTION-SEAM WITNESS.
 *
 * THE DEFECT THIS WITNESS REPRODUCES (C2-F01)
 * --------------------------------------------
 * `hasActionableAuthorizedIntervention()` (agent-runtime.ts) answered TRUE at
 * the independent reconnaissance-continuation bound — streak 0, a SPENT
 * run-wide recovery ceiling, novelty grace exhausted, the over-bound
 * continuation run at the incumbent threshold — because its branch (4)
 * delegated to `isAuthorizedInterventionReachable()`. That helper is
 * deliberately CONSERVATIVE: under the migrated finite task-global composition
 * the episode allowance is still unspent (episode = 0 < 2), so its R1
 * "hypothetical future" arm (streak < threshold) answers TRUE.
 *
 * Meanwhile the SAME admission decision the runtime would act on
 * (`decideExecutionStagnation`) returns `allowance_exhausted` with the
 * independent reconnaissance reason, and the admission consumer EXPLICITLY
 * declines R2 activation for that reason. So at this boundary NO intervention
 * can actually execute.
 *
 * REQUIRED (GREEN): the independent reconnaissance bound produces the distinct
 * reconnaissance stop reason, no unauthorized R2 activation, and no further
 * model dispatch after the applied terminal.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { createHash } from "node:crypto";
import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentTool,
	ExecutionStagnationTerminalObservation,
} from "@cline/shared";
import {
	decideExecutionStagnationTermination,
	establishTaskGlobalInferenceAuthority,
	EXECUTION_STAGNATION_RECONNAISSANCE_EXHAUSTED_REASON,
} from "@cline/shared";
import { describe, expect, it } from "vitest";
import { AgentRuntime } from "./agent-runtime";
import { ResourceAdmissionEnvelope } from "./resource-admission";

/** The PRODUCTION stagnation policy shape (5 / 2 / 4). */
const PRODUCTION_POLICY = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const;

/** `MAX_RECONNAISSANCE_CONTINUATION_ROUNDS` for the production values 4 / 5. */
const NOVELTY_GRACE_ROUNDS = (4 + 1) * 5 * (5 + 1);

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = [];
	constructor(private readonly steps: Array<() => AgentModelEvent[]>) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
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

/** One un-trusted read-only inspection (`read_source_file` → charged). */
function inspectedStep(id: string): () => AgentModelEvent[] {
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

/** One successful native edit (qualified progress → discharges the episode). */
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

/** One trusted NOVEL read (`read_files` → inspected, new observation). */
function novelReadStep(id: string): () => AgentModelEvent[] {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId: id,
			toolName: "read_files",
			inputText: JSON.stringify({ path: "src/index.ts" }),
		},
		{ type: "finish", reason: "tool-calls" },
	];
}

function createInspectionTool(name = "read_source_file"): AgentTool {
	return {
		name,
		description: "Reads a source file",
		inputSchema: { type: "object" },
		async execute(input: unknown) {
			return `contents of ${String((input as { path?: unknown }).path ?? "")}`;
		},
	} as unknown as AgentTool;
}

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

function digestObservation(content: string): string {
	return createHash("sha256").update(content, "utf8").digest("hex");
}

/** A trusted `read_files` producer that emits a FRESH identity on every call. */
function createNovelReadTool(): AgentTool {
	let counter = 0;
	return {
		name: "read_files",
		description: "Reads files and reports an observation identity",
		inputSchema: { type: "object" },
		async execute(input: unknown) {
			const path = String((input as { path?: unknown }).path ?? "");
			counter += 1;
			const content = `content of ${path} #${counter}\n`;
			return {
				query: `read:${path}`,
				result: content,
				success: true,
				observation: { observationId: digestObservation(content) },
			};
		},
	} as unknown as AgentTool;
}

interface HistoryRecord {
	readonly kind: string;
	readonly seq: number;
	readonly productivity?: string;
	readonly transition?: string;
	readonly unproductiveRoundsAfter?: number;
	readonly evaluationReason?: string;
	readonly terminalEvaluation?: string;
	readonly terminalOutcome?: string;
	readonly stopReason?: string;
}

/**
 * ACT-CLINEMM-ESPC-03-C1-C3 — THE ACTUAL R2 ACTIVATION/SELECTION EVENT.
 *
 * A `status-notice` whose `metadata.kind === "bounded_objective_recovery"` is
 * the INCUMBENT source-boundary event the runtime emits when it actually
 * attempts an R2 activation or a selection inference. It is NOT a decision
 * record (the decision-history vocabulary has no `bounded_objective_*` kind),
 * so the predecessor's filter over the decision snapshot could never observe
 * it: the assertion was vacuous and would have passed even if R2 had ACTUALLY
 * activated.
 *
 * This observer reads the runtime's own event stream (`subscribe`), so a
 * positive control can prove it SEES a real activation.
 */
interface R2ActivityRecord {
	readonly kind: string;
	readonly reason: string | undefined;
	readonly phase: string | undefined;
	readonly activation: number | undefined;
}

interface WitnessRun {
	readonly status: string;
	readonly dispatched: number;
	readonly terminations: readonly string[];
	readonly records: readonly HistoryRecord[];
	readonly terminalObservation:
		| ExecutionStagnationTerminalObservation
		| undefined;
	/** The ACTUAL R2 activation/selection events emitted by the runtime. */
	readonly r2Activity: readonly R2ActivityRecord[];
}

/**
 * Reach the incident's run-counter state LEGITIMATELY: one warm-up cycle
 * charges ONE episode-scoped instruction and then resolves the episode with
 * accepted progress, leaving the run-scoped counter preserved.
 */
function warmupCycles(cycles: number): {
	steps: Array<() => AgentModelEvent[]>;
	nextId: number;
	rounds: number;
} {
	const steps: Array<() => AgentModelEvent[]> = [];
	let id = 0;
	for (let cycle = 0; cycle < cycles; cycle += 1) {
		for (let round = 0; round < 5; round += 1) {
			steps.push(inspectedStep(`call_${id++}`));
		}
		steps.push(productiveStep(`call_${id++}`));
		steps.push(inspectedStep(`call_${id++}`));
		steps.push(productiveStep(`call_${id++}`));
	}
	return { steps, nextId: id, rounds: steps.length };
}

async function runWitness(options: {
	steps: Array<() => AgentModelEvent[]>;
	maxIterations?: number;
}): Promise<WitnessRun> {
	const model = new ScriptedModel(options.steps);
	const envelope = new ResourceAdmissionEnvelope({ maxLogicalRequests: 1000 });
	const terminations: string[] = [];
	let terminalObservation: ExecutionStagnationTerminalObservation | undefined;
	const runtime = new AgentRuntime({
		model,
		tools: [createInspectionTool(), createEditTool(), createNovelReadTool()],
		resourceBudget: envelope,
		taskGlobalInferenceAuthority: establishTaskGlobalInferenceAuthority({
			envelope,
			singleAgentExecution: true,
		}),
		maxIterations: options.maxIterations ?? 400,
		boundedObjectivePolicy: { enabled: true },
		executionStagnationPolicy: {
			...PRODUCTION_POLICY,
			terminalAuthority: (
				observation: ExecutionStagnationTerminalObservation,
			) => {
				terminalObservation = observation;
				const decision = decideExecutionStagnationTermination(
					observation,
					PRODUCTION_POLICY,
				);
				if (decision.kind !== "terminate") return undefined;
				terminations.push(decision.reason);
				return { terminate: true, reason: decision.reason };
			},
		},
	});
	let status = "returned";
	// THE ACTUAL R2 SOURCE-BOUNDARY OBSERVER.
	//
	// Subscribed BEFORE the run so no activation event can be missed. It reads
	// the runtime's OWN emitted `status-notice` events — the incumbent seam the
	// runtime uses to announce a real bounded-objective activation/selection —
	// never a synthetic adapter and never a re-derivation.
	const r2Activity: R2ActivityRecord[] = [];
	runtime.subscribe((event) => {
		if (event.type !== "status-notice") return;
		const metadata = event.metadata as Record<string, unknown> | undefined;
		if (metadata?.kind !== "bounded_objective_recovery") return;
		r2Activity.push({
			kind: String(metadata.kind),
			reason:
				typeof metadata.reason === "string" ? metadata.reason : undefined,
			phase: typeof metadata.phase === "string" ? metadata.phase : undefined,
			activation:
				typeof metadata.activation === "number"
					? metadata.activation
					: undefined,
		});
	});
	try {
		const result = await runtime.run("Complete the bounded repair.");
		status = result.status;
	} catch {
		status = "threw";
	}
	const snapshot = runtime.executionStagnationDecisionSnapshot();
	return {
		status,
		dispatched: model.requests.length,
		terminations,
		records: (snapshot?.records ?? []) as unknown as HistoryRecord[],
		terminalObservation,
		r2Activity,
	};
}

describe("ESPC-03 C1-C2 R21a (F01) — independent reconnaissance bound is NOT blocked by a hypothetical future R2", () => {
	it("stops with the distinct reconnaissance reason at streak 0 with a spent run ceiling and an eligible but unadmitted R2", async () => {
		// 4 warm-up cycles → run ceiling spent (run = 4), episode = 0, streak = 0.
		const warm = warmupCycles(4);
		// Then 150 ENTITLED novel advances, then a buffer of further novel reads
		// (over-bound continuation rounds, streak stays 0).
		const novelSteps: Array<() => AgentModelEvent[]> = [];
		let id = warm.nextId;
		const totalNovel = NOVELTY_GRACE_ROUNDS + 20;
		for (let i = 0; i < totalNovel; i += 1) {
			novelSteps.push(novelReadStep(`call_${id++}`));
		}
		const run = await runWitness({
			steps: [...warm.steps, ...novelSteps],
		});

		const observed = run.records.filter(
			(r) => r.kind === "round_observation",
		);

		// Premise: the run reached the over-bound continuation run at streak 0.
		expect(
			observed.some(
				(r) =>
					r.transition === "preserved" &&
					(r.unproductiveRoundsAfter ?? -1) === 0,
			),
		).toBe(true);

		// The independent bound must stop the run with the DISTINCT reason.
		expect(run.terminations).toEqual([
			EXECUTION_STAGNATION_RECONNAISSANCE_EXHAUSTED_REASON,
		]);
		expect(run.status).toBe("aborted");

		// The terminal observation carries a live, non-hypothetical fact set:
		// streak 0, the run ceiling spent, the over-bound run at the threshold.
		expect(run.terminalObservation?.unproductiveRounds).toBe(0);
		expect(run.terminalObservation?.runRecoveryInstructionsInjected).toBe(4);
		expect(
			run.terminalObservation?.exhaustedContinuationRounds ?? 0,
		).toBeGreaterThanOrEqual(5);
		// A merely-prospective R2 is NOT advertised as actionable now.
		expect(run.terminalObservation?.authorizedInterventionActionable).toBe(
			false,
		);

		// No ACTUAL bounded-objective (R2) activation/selection event was emitted:
		// the independent cause grants R2 nothing. (The predecessor filtered the
		// DECISION snapshot for kinds that do not exist in the decision vocabulary,
		// so this assertion could never observe an activation; the observer above
		// reads the runtime's own R2 source-boundary event stream instead.)
		expect(run.r2Activity).toHaveLength(0);

		// No further model dispatch after the applied terminal: the run stops at
		// the 5th over-bound round (warm-up rounds + 150 entitled + 5).
		expect(run.dispatched).toBe(warm.rounds + NOVELTY_GRACE_ROUNDS + 5);
	});
});

describe("ESPC-03 C1-C3 R21a — the R2 observer SEES a real activation (positive control)", () => {
	it("a genuinely exhausted R1 with an eligible parent/context and selection budget DOES emit a real R2 activation event", async () => {
		// The SAME warm-up reaches the incident's run-counter state: run ceiling
		// spent (run = 4), episode = 0, streak = 0.
		const warm = warmupCycles(4);
		// Then UNPRODUCTIVE rounds drive the real R1 admission authority to its
		// genuine exhaustion seam. Under the MIGRATED finite task-global
		// composition the run-scoped counter is observational only, so the
		// EPISODE allowance (2) must also be spent: 3 full 5-round streaks give
		// inject (episode 1) -> inject (episode 2) -> allowance_exhausted. That
		// last decision carries NO reconnaissance reason, so it is the ONLY seam
		// that may reach R2.
		const unproductive: Array<() => AgentModelEvent[]> = [];
		let id = warm.nextId;
		for (let i = 0; i < 15; i += 1) {
			unproductive.push(inspectedStep(`call_${id++}`));
		}
		const run = await runWitness({ steps: [...warm.steps, ...unproductive] });

		// The observer really sees an activation: the R2 source-boundary event was
		// emitted with the R1-exhaustion reason and a positive activation ordinal.
		expect(run.r2Activity.length).toBeGreaterThan(0);
		expect(
			run.r2Activity.some(
				(e) =>
					e.reason === "execution_stagnation_recovery_allowance_exhausted" &&
					e.phase === "selection_started",
			),
		).toBe(true);
		expect(run.r2Activity.some((e) => (e.activation ?? 0) >= 1)).toBe(true);
	});
});
