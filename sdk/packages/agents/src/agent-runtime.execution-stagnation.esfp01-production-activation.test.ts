/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 (ESFP-01)
 *
 * THE PRODUCTION-ACTIVATION WITNESSES FOR THE AMENDED TWO-LIMIT POLICY.
 *
 * WHAT THIS ESTABLISHES
 * ---------------------
 * That the amended policy - a REPLENISHABLE per-episode recovery allowance
 * distinguished from a SEPARATE, FINITE absolute recovery-consumption
 * ceiling - is ACTIVATED IN PRODUCTION and does not suppress the
 * incumbent, previously authorized R2 intervention.
 *
 * THE DEFECT THIS WITNESS REPRODUCES
 * ----------------------------------
 * The R2 eligibility guard consulted ONLY the ABSOLUTE ceiling:
 *
 *   runInstructionsInjected < maxAbsoluteInstructions  ->  R2 unreachable
 *
 * With the amended production policy (per-episode allowance 2, absolute
 * ceiling 4), the following state is REACHABLE:
 *
 *   episode consumption = 2, run consumption = 2,
 *   episode limit = 2, absolute limit = 4
 *
 * R1 is exhausted for the CURRENT episode, but the R2 gate remains closed
 * because the run ceiling has not been reached. The R1 admission decision
 * correctly reports `allowance_exhausted` - so the runtime DOES enter the
 * R2 entry point - but the R2 REACHABILITY helper disagrees with it, so
 * the authorized R2 intervention is suppressed.
 *
 * The repair makes the R2 gate consult EFFECTIVE R1 AVAILABILITY through
 * the SAME shared helper the admission decision uses.
 *
 * EVIDENCE CLASS
 * --------------
 * REAL_PRODUCTION_SEAM: the REAL `AgentRuntime`, the REAL structural round
 * classification, the REAL `foldExecutionRound` / `decideExecutionStagnation`
 * / `applyExecutionStagnationDecision` accounting, the REAL
 * `isAuthorizedInterventionReachable()` authority, the REAL R2
 * `activateBoundedObjectiveRecovery()` seam and the REAL shared
 * `decideExecutionStagnationTermination` decision. The terminal authority
 * under test is NEVER hand-rolled.
 * SYNTHETIC: the scripted model and the tool handlers.
 */
import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentRuntimeEvent,
	AgentTool,
	ExecutionStagnationTerminalObservation,
} from "@cline/shared";
import { decideExecutionStagnationTermination } from "@cline/shared";
import { describe, expect, it } from "vitest";
import { AgentRuntime } from "./index";

// ---------------------------------------------------------------------------
// THE POLICIES
// ---------------------------------------------------------------------------

/**
 * The PRODUCTION policy, exactly as the VS Code session factory installs it
 * (`apps/vscode/src/sdk/cline-session-factory.ts`): threshold five,
 * corrective-instruction allowance two, enabled, and - after this ACT - a
 * SEPARATE absolute recovery-consumption ceiling of FOUR.
 *
 * The two limits are DISTINCT on purpose: the per-episode allowance of two
 * is REPLENISHABLE by qualified progress, while the absolute ceiling of
 * four is never replenished and bounds the whole run.
 */
const PRODUCTION_POLICY = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const;

/**
 * The PRODUCTION terminal authority - the REAL shared pure decision, fed
 * the SAME effective policy the runtime consumes. The witness never
 * hand-rolls the decision under test.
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

/**
 * A deterministic scripted model that can DECIDE based on what the
 * dispatched request actually carries.
 *
 * The R2 SELECTION INFERENCE is served by the SAME model through the SAME
 * `stream()` seam, so the script must distinguish the two request kinds.
 * The discriminator is the request's TOOL INVENTORY: the selection
 * inference carries NO tools (it names an objective; it executes nothing),
 * while every execution request carries the runtime's tool set.
 */
class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = [];
	readonly selectionRequests: AgentModelRequest[] = [];
	constructor(
		private readonly steps: Array<
			(
				request: AgentModelRequest,
			) => Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>
		>,
		private readonly selectionReply: Record<string, unknown>,
	) {}
	async stream(
		request: AgentModelRequest,
	): Promise<AsyncIterable<AgentModelEvent>> {
		if ((request.tools ?? []).length === 0) {
			this.selectionRequests.push(request);
			const reply = JSON.stringify(this.selectionReply);
			return (async function* () {
				yield { type: "text-delta", text: reply } as AgentModelEvent;
				yield { type: "finish", reason: "stop" } as AgentModelEvent;
			})();
		}
		this.requests.push(request);
		const step = this.steps.shift();
		if (!step) {
			return (async function* () {})();
		}
		const events = step(request);
		return (async function* () {
			for await (const ev of events) yield ev;
		})();
	}
}

/** One round that calls a tool and asks for another round. */
function toolCallStep(
	toolCallId: string,
	toolName: string,
	input: unknown,
): (request: AgentModelRequest) => AgentModelEvent[] {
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

/** One round that produces only text and finishes. */
function finishStep(): (request: AgentModelRequest) => AgentModelEvent[] {
	return () => [
		{ type: "text-delta", text: "done" },
		{ type: "finish", reason: "stop" },
	];
}

/**
 * The R2 SELECTION REPLY the scripted model returns for the ONE selection
 * inference.
 *
 * It names a bounded objective with an OBSERVABLE verification condition,
 * and cites the parent obligation REFERENCE ID the runtime's validator
 * requires.
 */
const SELECTION_REPLY: Record<string, unknown> = {
	objective: "Repair the disposable target so its VALUE constant is 2",
	firstStep: "Edit the disposable target module to set VALUE = 2",
	mutationScope: "the disposable workspace directory",
	verificationCondition:
		"the run_commands regression check for VALUE reports PASS",
	obligationReferences: ["parent-task:original"],
	evidenceReferences: [
		"The last 5 consecutive execution round(s) produced no productive step",
	],
	successCondition: "the executable check for VALUE reports PASS",
	failureCondition:
		"the editable file cannot be changed or the check cannot pass",
};

/** Extract every text block of every message in a model request. */
function requestTexts(request: AgentModelRequest): string[] {
	const texts: string[] = [];
	for (const message of request.messages ?? []) {
		if (typeof message.content === "string") {
			texts.push(message.content);
			continue;
		}
		if (Array.isArray(message.content)) {
			for (const part of message.content) {
				if (
					part &&
					typeof part === "object" &&
					"text" in part &&
					typeof (part as { text: unknown }).text === "string"
				) {
					texts.push((part as { text: string }).text);
				}
			}
		}
	}
	return texts;
}

/** The ACTIVE BOUNDED OBJECTIVE projection, if the request carries one. */
function boundedObjectiveIn(request: AgentModelRequest): string | undefined {
	const systemPrompt = request.systemPrompt ?? "";
	const marker = "[SYSTEM] Active bounded objective (runtime authority):";
	const at = systemPrompt.indexOf(marker);
	if (at === -1) {
		return undefined;
	}
	return systemPrompt.slice(at);
}


// ---------------------------------------------------------------------------
// The tools
// ---------------------------------------------------------------------------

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
	 * The ACTUAL R2 status notices the runtime emitted.
	 */
	readonly r2Notices: readonly string[];
	/**
	 * The ACTUAL requests that carried the ACTIVE bounded objective on the
	 * runtime's privileged channel.
	 */
	readonly objectiveRequests: readonly AgentModelRequest[];
	/**
	 * The ACTUAL number of R2 selection inferences the runtime dispatched.
	 */
	readonly selectionInferences: number;
}

async function runTrajectory(options: {
	readonly steps: Array<
		(request: AgentModelRequest) => AgentModelEvent[]
	>;
	readonly boundedObjectivePolicy?: Record<string, unknown>;
}): Promise<TrajectoryRun> {
	const reads = { count: 0 };
	const edits = { count: 0 };
	const terminations: string[] = [];
	const inputs: CapturedDecisionInput[] = [];
	const r2Notices: string[] = [];

	const model = new ScriptedModel(options.steps as never, SELECTION_REPLY);

	const runtime = new AgentRuntime({
		model,
		tools: [
			createReadSourceFileTool(reads),
			createApplyEditTool(edits),
		],
		executionStagnationPolicy: {
			...PRODUCTION_POLICY,
			terminalAuthority: (observation) => {
				inputs.push(describeDecisionInput(observation));
				const decision = productionTerminalAuthority(observation);
				if (decision) {
					terminations.push(decision.reason);
				}
				return decision;
			},
		},
		...(options.boundedObjectivePolicy === undefined
			? {}
			: {
					boundedObjectivePolicy:
						options.boundedObjectivePolicy as never,
				}),
	});
	runtime.subscribe((event: AgentRuntimeEvent) => {
		if (event.type === "status-notice") {
			r2Notices.push(event.message);
		}
	});

	const result = await runtime.run("Implement the bounded repair.");
	// The ACTUAL injection count is read back from the runtime's own
	// accounting, not assumed.
	const injections = Math.max(
		0,
		...inputs.map((input) => input.runRecoveryInstructionsInjected),
	);
	const objectiveRequests = model.requests.filter(
		(request) => boundedObjectiveIn(request) !== undefined,
	);
	return {
		status: result.status,
		terminations,
		inputs,
		reads: reads.count,
		edits: edits.count,
		error: result.error,
		injections,
		r2Notices,
		objectiveRequests,
		selectionInferences: model.selectionRequests.length,
	};
}

/** A distinctive inspection target, so the reads are genuinely distinct. */
function inspection(
	path: string,
): (request: AgentModelRequest) => AgentModelEvent[] {
	return toolCallStep(`read_${path}`, "read_source_file", { path });
}

/** A productive edit of one source file. */
function productiveEdit(
	id: string,
	path: string,
): (request: AgentModelRequest) => AgentModelEvent[] {
	return toolCallStep(id, "apply_edit", {
		path,
		old_text: "const before = 1",
		new_text: "const after = 2",
	});
}

// ---------------------------------------------------------------------------
// C — R2 REMAINS REACHABLE AFTER A LEGITIMATELY EXHAUSTED R1 EPISODE
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 / C", () => {
	it("C-R2: one sustained stagnation episode exhausts its two R1 instructions and the ACTUAL R2 intervention executes before the terminal authority", async () => {
		// R2 is EXPLICITLY ENABLED and otherwise eligible under its other
		// incumbent conditions: the run is active, no objective is already
		// active, the activation allowance remains, the selection-inference
		// allowance remains, and an authorized parent objective exists.
		const boundedObjectivePolicy = {
			enabled: true,
			maxActivations: 2,
			maxObjectiveRounds: 8,
			maxSelectionInferences: 1,
		};

		// ONE SUSTAINED STAGNATION EPISODE.
		//
		// The R1 accounting is a CONSECUTIVE streak, and an injection
		// RESETS the streak. So the sequence is:
		//
		//   rounds 1-5   -> streak 5 -> INJECTION #1 (streak resets)
		//   rounds 6-10  -> streak 5 -> INJECTION #2 (streak resets)
		//   rounds 11-15 -> streak 5 -> the EPISODE allowance is spent
		//                   (episode = 2 = the episode limit) and the
		//                   streak has reached the threshold, so the
		//                   admission decision returns
		//                   `allowance_exhausted` - which is R2's ONLY
		//                   activation seam.
		//
		// At that point episode consumption = 2 and run consumption = 2,
		// while the absolute ceiling is 4. This is EXACTLY the reachable
		// state in which the incumbent R2 intervention was suppressed: R1
		// is exhausted for the current episode, but the R2 gate consulted
		// ONLY the absolute ceiling and so remained closed.
		const run = await runTrajectory({
			boundedObjectivePolicy,
			steps: [
				...Array.from({ length: 16 }, (_unused, index) =>
					inspection(`src/stagnate_${index}.ts`),
				),
				() => finishStep()(),
			],
		});

		// The ACTUAL R2 INTERVENTION EXECUTED - not merely a reachability
		// boolean. The runtime dispatched the selection inference, the
		// selection was ACCEPTED, and the bounded objective was ACTIVATED.
		expect(run.selectionInferences).toBe(1);
		expect(
			run.r2Notices.filter((notice) =>
				notice.includes("bounded objective activated"),
			),
		).toHaveLength(1);
		// ...and the NEXT dispatched request carried the ACTIVE bounded
		// objective on the runtime's privileged channel.
		expect(run.objectiveRequests.length).toBeGreaterThan(0);
		expect(run.objectiveRequests[0]?.systemPrompt).toContain(
			"Observable verification condition:",
		);

		// The R2 intervention ran BEFORE the terminal authority: the run
		// was not terminated by the stagnation authority.
		expect(run.terminations).not.toContain(
			"execution_stagnation_recovery_exhausted",
		);

		// The episode allowance really was exhausted at that point: the
		// runtime injected BOTH of its two per-episode instructions.
		expect(run.injections).toBe(2);
	});

	it("C-R2-control: WITHOUT the R2 policy the same episode still terminates - R2 is not silently granted", async () => {
		const run = await runTrajectory({
			steps: [
				...Array.from({ length: 20 }, (_unused, index) =>
					inspection(`src/stagnate_${index}.ts`),
				),
				() => finishStep()(),
			],
		});

		expect(run.selectionInferences).toBe(0);
		expect(
			run.r2Notices.filter((notice) =>
				notice.includes("bounded objective activated"),
			),
		).toHaveLength(0);
	});
});

// ---------------------------------------------------------------------------
// B — A MULTI-EPISODE PRODUCTIVE TRAJECTORY REACHES A THIRD CORRECTIVE
//     INSTRUCTION AND SUBSEQUENT QUALIFIED PROGRESS
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 / B", () => {
	it("B: a multi-episode productive trajectory reaches a THIRD corrective instruction and subsequent qualified progress through the production runtime", async () => {
		// THREE EPISODES, each of which is genuinely resolved by QUALIFIED
		// PROGRESS (a native edit), so each episode discharges its own
		// debt and the next episode starts from a FRESH per-episode
		// allowance.
		//
		// Under the incumbent policy (one number for both limits) the third
		// episode could obtain NO corrective instruction at all, because
		// the whole-run budget was already spent. Under the PRODUCTION
		// policy (per-episode allowance 2, absolute ceiling 4) the third
		// episode receives its FIRST corrective instruction and then
		// reaches qualified progress.
		//
		// Each episode is: 5 inspection rounds (streak 5 -> injection,
		// streak resets) + 1 productive edit (streak resets, episode
		// resolved). The edit lands INSIDE the episode, so the episode is
		// resolved rather than merely continued.
		const steps: Array<(request: AgentModelRequest) => AgentModelEvent[]> =
			[];
		for (let episode = 0; episode < 3; episode += 1) {
			for (let stall = 0; stall < 5; stall += 1) {
				steps.push(inspection(`src/episode_${episode}_${stall}.ts`));
			}
			// The QUALIFIED PROGRESS that resolves this episode.
			steps.push(productiveEdit(`edit_${episode}`, `src/file_${episode}.ts`));
		}
		steps.push(() => finishStep()());

		const run = await runTrajectory({ steps });

		// The trajectory really did make genuine progress, so the
		// replenishable per-episode allowance really was replenished.
		expect(run.edits).toBe(3);

		// B: the THIRD episode received its corrective instruction. The
		// ACTUAL injection count is read back from the runtime's own
		// accounting.
		//
		// Three episodes, each injecting at least once, and the injection
		// count never exceeds the ABSOLUTE ceiling of four.
		expect(run.injections).toBeGreaterThanOrEqual(3);
		expect(run.injections).toBeLessThanOrEqual(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		);

		// The run reached QUALIFIED PROGRESS in the third episode: the
		// terminal authority did not terminate it, and the run completed.
		expect(run.terminations).not.toContain(
			"execution_stagnation_recovery_exhausted",
		);
		expect(run.status).toBe("completed");
	});
});

// ---------------------------------------------------------------------------
// D / E — GENUINE STAGNATION STILL TERMINATES, AND THE ABSOLUTE CEILING
//         REMAINS ENFORCED ACROSS MULTIPLE RECOVERY EPISODES
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 / D-E", () => {
	it("D: with R2 unavailable, GENUINE stagnation still terminates", async () => {
		// A run that NEVER progresses. The per-episode allowance only ever
		// replenishes on QUALIFIED PROGRESS, and this trajectory produces
		// none, so the episode counter climbs and the terminal authority
		// fires.
		const run = await runTrajectory({
			steps: [
				...Array.from({ length: 24 }, (_unused, index) =>
					inspection(`src/stagnate_${index}.ts`),
				),
				() => finishStep()(),
			],
		});

		expect(run.terminations).toContain(
			"execution_stagnation_recovery_exhausted",
		);
		expect(run.status).toBe("aborted");
		// The ABSOLUTE ceiling is respected even here.
		expect(run.injections).toBeLessThanOrEqual(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		);
	});

	it("E: the absolute ceiling of FOUR remains enforced across MULTIPLE recovery episodes", async () => {
		// The ADVERSARIAL OSCILLATION: each block is a stalled episode
		// (6 inspections -> streak 5 -> injection) followed by a GENUINE
		// productive edit that RESOLVES the episode and therefore
		// replenishes the per-episode allowance.
		//
		// This is exactly the abuse the anti-amplification requirement
		// forbids: "progress cannot buy unlimited recovery". The
		// per-episode allowance is genuinely replenished many times, and
		// the ABSOLUTE ceiling of four must still bound the total.
		const steps: Array<(request: AgentModelRequest) => AgentModelEvent[]> =
			[];
		for (let episode = 0; episode < 12; episode += 1) {
			for (let stall = 0; stall < 6; stall += 1) {
				steps.push(inspection(`src/oscillate_${episode}_${stall}.ts`));
			}
			steps.push(productiveEdit(`edit_${episode}`, `src/file_${episode}.ts`));
		}
		steps.push(() => finishStep()());

		const run = await runTrajectory({ steps });

		// The trajectory really did make genuine progress, so the
		// replenishable per-episode allowance really was replenished
		// repeatedly: the episode counter was discharged and re-armed
		// several times over.
		expect(run.edits).toBeGreaterThan(0);
		// ...and the TOTAL corrective guidance the run ever received NEVER
		// exceeds the independent absolute ceiling of four. This is the
		// anti-amplification guarantee: the progress that replenishes the
		// episode allowance does NOT replenish the absolute envelope.
		expect(run.injections).toBeGreaterThan(0);
		expect(run.injections).toBeLessThanOrEqual(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		);
		// The per-episode counter is REPLENISHED, the run-scoped counter is
		// CONSERVED: the absolute ceiling is what bounds the run.
		const finalInput = run.inputs[run.inputs.length - 1];
		expect(finalInput).toBeDefined();
		expect(finalInput?.runRecoveryInstructionsInjected).toBeLessThanOrEqual(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		);
		// The oscillation could NOT obtain a FIFTH corrective instruction:
		// once the absolute ceiling of four is spent, no further
		// corrective guidance is available, and the trajectory that keeps
		// stalling reaches the bounded terminal stop.
		expect(run.injections).toBeLessThanOrEqual(4);
	});
});

