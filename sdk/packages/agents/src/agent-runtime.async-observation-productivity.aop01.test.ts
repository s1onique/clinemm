/**
 * ACT-CLINEMM-ASYNC-OBSERVATION-PRODUCTIVITY-01 (AOP-01).
 *
 * THE PERMANENT REGRESSION for the observation/productivity composition.
 *
 * THE DEFECT THIS PINS
 * --------------------
 * The runtime's structural productivity classifier
 * (`AgentRuntime.classifyToolCallProductivity`) read ONE fact from a
 * non-command-shaped observation: whether the tool RESULT carried a
 * "still running" marker. It never consulted how the observation was
 * REQUESTED.
 *
 * The consequence is that an IMMEDIATE SNAPSHOT
 * (`command_status({ jobId, waitMs: 0 })`) and a GENUINE BOUNDED WAIT
 * (`command_status({ jobId, waitMs: 30000 })`) were classified IDENTICALLY
 * as `awaiting` — and `awaiting` is not a passive label. In
 * `foldExecutionRound` it:
 *
 *   - resets `unproductiveRounds` to 0, and
 *   - discharges the EPISODE-scoped recovery allowance
 *     (`instructionsInjected: 0`),
 *
 * while conserving the run-scoped ceiling. That exact transition is
 * recorded as `episode_reset_run_preserved`.
 *
 * So a repeated immediate observation of an UNCHANGED running job
 * manufactured a recovery reset. That is the historical incident
 * signature (`productivity=awaiting`, `progressAccepted=true`,
 * `transition=episode_reset_run_preserved`) and it let redundant
 * model-mediated observation masquerade as progress.
 *
 * THE CORRECTED CONTRACT (what this file asserts)
 * -----------------------------------------------
 *   - `awaiting` means what its own documentation says: the round STARTED
 *     work that is still running. A launch that returns the RUNNING
 *     envelope started work. An observation of work started in an EARLIER
 *     round did not start anything.
 *   - An immediate snapshot is NOT awaiting. It remains fully ADMITTED and
 *     returns the truthful observed state (C01); it simply earns no
 *     unconditional productivity or recovery reset (C02).
 *   - A genuine bounded wait — a positive `waitMs` that returns a
 *     still-running result, i.e. the manager's race ran to its bound —
 *     keeps its awaiting protection (C03).
 *   - A terminal observation keeps its terminal identity and is never read
 *     as "still running" or as a fabricated wait (C05/C06).
 *   - Genuine productivity from a sibling tool call in the same round is
 *     preserved (C13).
 *   - Run-global recovery accounting is never replenished (C11).
 *
 * EVIDENCE CLASS
 * --------------
 * SYNTHETIC_REAL_PRODUCTION_SEAM — the model is a deterministic scripted
 * double and the tools return the REAL production result shapes; the
 * classifiers, the fold, the accounting and the decision history under
 * assertion are the REAL production implementation. NOT a live operator
 * reproduction.
 */
import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentRuntimeEvent,
	AgentTool,
} from "@cline/shared";
import { describe, expect, it } from "vitest";
import { AgentRuntime } from "./index";


// ---------------------------------------------------------------------------
// PRODUCTION RESULT SHAPES
// ---------------------------------------------------------------------------

/**
 * The REAL production shape of a `run_commands` result that reports the
 * command is STILL RUNNING.
 *
 * Source: `apps/vscode/src/sdk/vscode-run-commands-tool.ts` — the RUNNING
 * branch serialises `runningPayload` with `JSON.stringify`.
 */
function productionLaunchRunning(jobId: string): string {
	return JSON.stringify({
		status: "running",
		jobId,
		elapsedMs: 15000,
		deadlineRemainingMs: 585000,
		outputTruncated: false,
		stdout: "",
	});
}

/**
 * The REAL production shape of a `command_status` observation of a job that
 * is STILL RUNNING.
 *
 * Source: `apps/vscode/src/sdk/command-status-tool.ts` — the snapshot path
 * returns an ARRAY of operation results, so the marker lives on the ENTRY.
 */
function productionStatusRunning(jobId: string): unknown {
	return [
		{
			ok: true,
			jobId,
			state: "running",
			elapsedMs: 30000,
			deadlineRemainingMs: 570000,
			stdout: "",
			stderr: "",
			outputTruncated: false,
		},
	];
}

/** The REAL production shape of a `command_status` observation of a TERMINAL job. */
function productionStatusExited(jobId: string): unknown {
	return [
		{
			ok: true,
			jobId,
			state: "exited",
			elapsedMs: 120000,
			deadlineRemainingMs: 0,
			stdout: "ESR_R01_JOB_DONE\n",
			stderr: "",
			outputTruncated: false,
			exitCode: 0,
		},
	];
}

const JOB_ID = "cmd_aop01_job_0001";

// ---------------------------------------------------------------------------
// Test doubles
// ---------------------------------------------------------------------------

/** A deterministic scripted model; records every request it received. */
class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = [];
	constructor(
		private readonly steps: Array<
			() => AgentModelEvent[] | AsyncIterable<AgentModelEvent>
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
		const events = step();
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

/** One round that produces only text and finishes. */
function finishStep(): AgentModelEvent[] {
	return [
		{ type: "text-delta", text: "done" },
		{ type: "finish", reason: "stop" },
	];
}

/** The production `run_commands` contract: launches ONE job, returns RUNNING. */
function createRunCommandsTool(calls: { launches: number }): AgentTool {
	return {
		name: "run_commands",
		description: "Runs commands",
		inputSchema: { type: "object" },
		async execute() {
			calls.launches += 1;
			return productionLaunchRunning(JOB_ID);
		},
	} as unknown as AgentTool;
}

/**
 * The production `command_status` contract: observes ONE already-launched
 * job by id and never launches anything.
 *
 * The observation mirrors the production manager's own composition:
 *   - `waitMs === 0` -> the manager returns the current snapshot at once;
 *   - `waitMs > 0`   -> the manager races the terminal transition against
 *                       the bounded timer, so a `running` result means the
 *                       bounded wait actually ran to its bound.
 */
function createCommandStatusTool(calls: {
	immediate: number;
	bounded: number;
	terminal?: boolean;
}): AgentTool {
	return {
		name: "command_status",
		description: "Inspects the state of a long-running command",
		inputSchema: { type: "object" },
		async execute(input: unknown) {
			const record = (input ?? {}) as { waitMs?: number };
			const waitMs =
				typeof record.waitMs === "number" && Number.isFinite(record.waitMs)
					? record.waitMs
					: 0;
			if (waitMs > 0) {
				calls.bounded += 1;
			} else {
				calls.immediate += 1;
			}
			return calls.terminal
				? productionStatusExited(JOB_ID)
				: productionStatusRunning(JOB_ID);
		},
	} as unknown as AgentTool;
}

/** An inspection-only tool: it reads, and never edits. */
function createInspectionTool(calls: { count: number }): AgentTool {
	return {
		name: "inspect_fixture",
		description: "Reads files (inspection only)",
		inputSchema: { type: "object" },
		async execute() {
			calls.count += 1;
			return "file contents";
		},
	} as unknown as AgentTool;
}

/** An edit-shaped tool: a SUCCESSFUL native edit (productive). */
function createEditTool(calls: { edits: number }): AgentTool {
	return {
		name: "write_to_file",
		description: "Writes a file",
		inputSchema: { type: "object" },
		async execute() {
			calls.edits += 1;
			return "wrote";
		},
	} as unknown as AgentTool;
}

const INSPECT_INPUT = { path: "/tmp/aop01-fixture.ts" };
const EDIT_INPUT = {
	path: "/tmp/aop01-fixture.ts",
	old_text: "a",
	new_text: "b",
};

/** The production policy shape the session factory installs. */
const POLICY = {
	unproductiveRoundThreshold: 2,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const;

/** Every round-observation record the runtime actually committed. */
function roundObservations(runtime: AgentRuntime) {
	return (runtime.executionStagnationDecisionSnapshot()?.records ?? []).filter(
		(record) => record.kind === "round_observation",
	);
}


// ---------------------------------------------------------------------------
// C02 / C10 — an immediate snapshot is observed, but is NOT awaiting and does
//             not reset an existing recovery episode
// ---------------------------------------------------------------------------

describe("AOP-01 — immediate snapshot vs genuine bounded wait", () => {
	it("C02/C10: a repeated unchanged immediate snapshot earns no awaiting credit and does not reset the recovery episode", async () => {
		const launches = { launches: 0 };
		const status = { immediate: 0, bounded: 0 };
		const inspections = { count: 0 };
		// The trajectory the historical incident actually ran — but with an
		// EXISTING recovery charge established first, so the episode-reset
		// consequence is observable rather than latent.
		//
		//   launch        -> the round STARTED work; legitimately awaiting
		//   inspect x2    -> unproductive; reaches the threshold and charges
		//                    the episode allowance
		//   immediate x2  -> unchanged observations of the SAME running job
		const model = new ScriptedModel([
			toolCallStep("t1", "run_commands", { commands: ["sleep 120"] }),
			toolCallStep("t2", "inspect_fixture", INSPECT_INPUT),
			toolCallStep("t3", "inspect_fixture", INSPECT_INPUT),
			toolCallStep("t4", "command_status", { jobId: JOB_ID, waitMs: 0 }),
			toolCallStep("t5", "command_status", { jobId: JOB_ID, waitMs: 0 }),
			() => finishStep(),
		]);
		const runtime = new AgentRuntime({
			model,
			tools: [
				createRunCommandsTool(launches),
				createCommandStatusTool(status),
				createInspectionTool(inspections),
			],
			executionStagnationPolicy: { ...POLICY },
		});
		await runtime.run("observe the job");

		// The observations were genuinely EXECUTED (C01): the immediate
		// snapshot is admitted and neither blocked nor suppressed.
		expect(launches.launches).toBe(1);
		expect(status.immediate).toBe(2);

		const rounds = roundObservations(runtime);
		// The launch round STARTED work that is still running: awaiting.
		expect(rounds[0].productivity).toBe("awaiting");
		// The observations did NOT start work. They must not be awaiting...
		const observationRounds = rounds.slice(3);
		expect(observationRounds).toHaveLength(2);
		for (const round of observationRounds) {
			expect(round.productivity).not.toBe("awaiting");
			// ...and must not claim accepted progress on that basis.
			expect(round.progressAccepted).not.toBe(true);
			// ...and must not discharge the recovery episode. This is the
			// EXACT historical incident transition; it is the RED signature.
			expect(round.transition).not.toBe("episode_reset_run_preserved");
			expect(round.transition).not.toBe("episode_reset");
		}
		// The episode allowance WAS genuinely charged before the
		// observations, so the assertions above are about a real, existing
		// recovery episode and not about a vacuous zero.
		const snapshot = runtime.executionStagnationDecisionSnapshot();
		expect(snapshot?.lastRecoveryChargeSeq).toBeDefined();
		expect(snapshot?.episodeRecoveryInstructions ?? 0).toBeGreaterThan(0);
	});

	it("C03: a genuine bounded wait keeps its awaiting protection and never manufactures a stall", async () => {
		const launches = { launches: 0 };
		const status = { immediate: 0, bounded: 0 };
		// A POSITIVE waitMs whose result is still `running` means the
		// manager's bounded race ran to its bound: the observation actually
		// delegated waiting and the operation had not completed. That is
		// legitimate waiting, not a stall.
		const model = new ScriptedModel([
			toolCallStep("t1", "run_commands", { commands: ["sleep 120"] }),
			toolCallStep("t2", "command_status", { jobId: JOB_ID, waitMs: 30000 }),
			toolCallStep("t3", "command_status", { jobId: JOB_ID, waitMs: 30000 }),
			toolCallStep("t4", "command_status", { jobId: JOB_ID, waitMs: 30000 }),
			toolCallStep("t5", "command_status", { jobId: JOB_ID, waitMs: 30000 }),
			() => finishStep(),
		]);
		const runtime = new AgentRuntime({
			model,
			tools: [
				createRunCommandsTool(launches),
				createCommandStatusTool(status),
			],
			executionStagnationPolicy: { ...POLICY },
		});
		const notices: string[] = [];
		runtime.subscribe((event: AgentRuntimeEvent) => {
			if (event.type === "status-notice") notices.push(event.message);
		});
		const result = await runtime.run("wait for the job");

		expect(result.status).toBe("completed");
		expect(launches.launches).toBe(1);
		expect(status.bounded).toBe(4);
		// Every bounded wait kept its awaiting classification...
		for (const round of roundObservations(runtime)) {
			expect(round.productivity).toBe("awaiting");
		}
		// ...so a legitimately waiting run is never declared stalled.
		expect(
			notices.filter((n) => n.includes("execution stagnation detected")),
		).toHaveLength(0);
	});
});


// ---------------------------------------------------------------------------
// C05 / C06 — terminal observation conservation
// ---------------------------------------------------------------------------

describe("AOP-01 — terminal observation conservation", () => {
	it("C05/C06: a newly observed terminal result keeps its terminal identity and fabricates no wait", async () => {
		const launches = { launches: 0 };
		const status = { immediate: 0, bounded: 0, terminal: true };
		const model = new ScriptedModel([
			toolCallStep("t1", "run_commands", { commands: ["sleep 120"] }),
			toolCallStep("t2", "command_status", { jobId: JOB_ID, waitMs: 0 }),
			() => finishStep(),
		]);
		const runtime = new AgentRuntime({
			model,
			tools: [
				createRunCommandsTool(launches),
				createCommandStatusTool(status),
			],
			executionStagnationPolicy: { ...POLICY },
		});
		await runtime.run("report the job");

		// The terminal observation was EXECUTED and is not a wait.
		expect(status.immediate).toBe(1);
		const rounds = roundObservations(runtime);
		const observationRound = rounds[1];
		expect(observationRound.productivity).not.toBe("awaiting");
		// The terminal result is carried back to the model verbatim, so the
		// exit status remains available to the next request.
		const delivered = JSON.stringify(model.requests.at(-1) ?? {});
		expect(delivered).toContain("ESR_R01_JOB_DONE");
	});
});

// ---------------------------------------------------------------------------
// C11 — run-global recovery conservation
// ---------------------------------------------------------------------------

describe("AOP-01 — run-global recovery conservation", () => {
	it("C11: repeated immediate observations never replenish the run-scoped recovery ceiling", async () => {
		const launches = { launches: 0 };
		const status = { immediate: 0, bounded: 0 };
		const steps: Array<() => AgentModelEvent[]> = [
			toolCallStep("t0", "run_commands", { commands: ["sleep 120"] }),
		];
		// An unproductive / observing saw-tooth long enough to charge the
		// episode allowance more than once.
		for (let i = 0; i < 10; i += 1) {
			steps.push(toolCallStep(`i${i}`, "inspect_fixture", INSPECT_INPUT));
			steps.push(
				toolCallStep(`s${i}`, "command_status", { jobId: JOB_ID, waitMs: 0 }),
			);
		}
		steps.push(() => finishStep());
		const runtime = new AgentRuntime({
			model: new ScriptedModel(steps),
			tools: [
				createRunCommandsTool(launches),
				createCommandStatusTool(status),
				createInspectionTool({ count: 0 }),
			],
			executionStagnationPolicy: { ...POLICY },
		});
		await runtime.run("observe repeatedly");

		const rounds = roundObservations(runtime);
		// The run-scoped ceiling only ever climbs: it is never replenished by
		// an observation, a wait or an episode transition.
		for (let i = 1; i < rounds.length; i += 1) {
			expect(rounds[i].runInstructionsAfter).toBeGreaterThanOrEqual(
				rounds[i - 1].runInstructionsAfter ?? 0,
			);
		}
	});
});

// ---------------------------------------------------------------------------
// C13 — mixed tool batches keep their genuine productivity
// ---------------------------------------------------------------------------

describe("AOP-01 — mixed tool batches", () => {
	it("C13: an unchanged observation does not erase genuine progress from a productive sibling", async () => {
		const launches = { launches: 0 };
		const status = { immediate: 0, bounded: 0 };
		const edits = { edits: 0 };
		// ONE round carrying BOTH an immediate observation and a real edit.
		const model = new ScriptedModel([
			toolCallStep("t1", "run_commands", { commands: ["sleep 120"] }),
			() => [
				{
					type: "tool-call-delta",
					toolCallId: "t2",
					toolName: "command_status",
					inputText: JSON.stringify({ jobId: JOB_ID, waitMs: 0 }),
				},
				{
					type: "tool-call-delta",
					toolCallId: "t3",
					toolName: "write_to_file",
					inputText: JSON.stringify(EDIT_INPUT),
				},
				{ type: "finish", reason: "tool-calls" },
			],
			() => finishStep(),
		]);
		const runtime = new AgentRuntime({
			model,
			tools: [
				createRunCommandsTool(launches),
				createCommandStatusTool(status),
				createEditTool(edits),
			],
			executionStagnationPolicy: { ...POLICY },
		});
		await runtime.run("observe and edit");

		expect(status.immediate).toBe(1);
		expect(edits.edits).toBe(1);
		// The genuine edit still makes the round productive.
		const rounds = roundObservations(runtime);
		expect(rounds[1].productivity).toBe("edited");
		expect(rounds[1].progressAccepted).toBe(true);
	});
});

