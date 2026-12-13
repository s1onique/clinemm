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
	DelegatedWaitObservation,
} from "@cline/shared";
import { withDelegatedWaitObservationProducer } from "@cline/shared";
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
 * ACT-CLINEMM-ASYNC-OBSERVATION-PRODUCTIVITY-01 — AMENDMENT A2 (W2).
 *
 * Bind a `command_status`-shaped double as a delegated-wait observation
 * PRODUCER, so the bounded-wait controls exercise the AUTHENTICATED
 * contract instead of the removed payload-shape inference.
 *
 * The store is keyed by the invocation identity the runtime generated
 * (`toolCallId`) and read once, exactly like the production producer's own
 * store. The REAL producer (the host's `createCommandStatusTool` around
 * `CommandJobManager`) is exercised in the host package; here the double
 * records the same facts, from the same measurement points.
 */
function bindStatusProducer(
	tool: AgentTool,
	store: Map<string, DelegatedWaitObservation>,
): AgentTool {
	return withDelegatedWaitObservationProducer(tool, {
		takeDelegatedWaitObservation(toolCallId: string | undefined) {
			if (!toolCallId) {
				return undefined;
			}
			const observation = store.get(toolCallId);
			store.delete(toolCallId);
			return observation;
		},
	}) as AgentTool;
}

function readToolCallId(context: unknown): string | undefined {
	const record = (context ?? {}) as { toolCallId?: unknown };
	return typeof record.toolCallId === "string" ? record.toolCallId : undefined;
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
 *
 * ACT-CLINEMM-ASYNC-OBSERVATION-PRODUCTIVITY-01 / A2: the double RECORDS
 * that measurement, keyed by its invocation identity, and registers itself
 * as the observation producer — the only carrier the runtime accepts.
 */
function createCommandStatusTool(calls: {
	immediate: number;
	bounded: number;
	terminal?: boolean;
}): AgentTool {
	const observations = new Map<string, DelegatedWaitObservation>();
	const tool = {
		name: "command_status",
		description: "Inspects the state of a long-running command",
		inputSchema: { type: "object" },
		async execute(input: unknown, context?: unknown) {
			const record = (input ?? {}) as { waitMs?: number; jobId?: string };
			const waitMs =
				typeof record.waitMs === "number" && Number.isFinite(record.waitMs)
					? record.waitMs
					: 0;
			if (waitMs > 0) {
				calls.bounded += 1;
			} else {
				calls.immediate += 1;
			}
			const toolCallId = readToolCallId(context);
			if (toolCallId) {
				observations.set(toolCallId, {
					jobId: record.jobId ?? JOB_ID,
					requestedWaitMs: waitMs,
					// The manager blocks only for a positive budget on a running
					// job; an immediate snapshot (or a terminal job) returns at
					// once and records a zero actual wait.
					waitedMs: waitMs > 0 && !calls.terminal ? 1 : 0,
					stillRunning: !calls.terminal,
				});
			}
			return calls.terminal
				? productionStatusExited(JOB_ID)
				: productionStatusRunning(JOB_ID);
		},
	} as unknown as AgentTool;
	return bindStatusProducer(tool, observations);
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

/**
 * A GENERIC non-command tool.
 *
 * ACT-CLINEMM-ASYNC-OBSERVATION-PRODUCTIVITY-01 (AOP-01) / W1 terminal.
 *
 * This is the SHAPE every DYNAMICALLY registered tool has: an MCP server's
 * tool (`apps/vscode/src/sdk/vscode-runtime-builder.ts:215-241` registers
 * one `AgentTool` per MCP tool), a host extension tool, or any other
 * third-party tool whose input schema — and therefore whose accepted
 * argument names — the runtime does not own.
 *
 * THE PAYLOAD IS HELD CONSTANT AGAINST THE QUALIFIED CONTROL.
 *
 * This double ACCEPTS the EXACT legitimate C03 request shape —
 * `{ jobId, waitMs: 30000 }` — and returns the EXACT production running
 * snapshot, verbatim: the matching job identity AND both numeric timing
 * fields (`elapsedMs`, `deadlineRemainingMs`) are present. Only the actual
 * PRODUCER and its execution contract differ: this tool returned
 * IMMEDIATELY and delegated nothing to the job lifecycle authority. It
 * cannot observe a job, so it cannot have waited on one.
 *
 * PROVENANCE IS NOT A PROPERTY OF THE PAYLOAD'S JSON SHAPE.
 *
 * A generic tool can copy every field of the qualified result, so the
 * structural conjuncts — request `waitMs`, matching `jobId`, running state,
 * timing fields — must never, on their own, manufacture an authoritative
 * claim of actual waiting. `waitMs` in such a request is MODEL-AUTHORED
 * DATA, not an authority.
 *
 * It also records the recovery-charge state immediately before its own
 * observation is folded, so a witness can prove the generic observation did
 * not discharge an episode that was genuinely charged.
 */
function createGenericAsyncTool(
	calls: { count: number },
	probe?: () => ReturnType<typeof recoveryState> | undefined,
	frames?: Array<ReturnType<typeof recoveryState>>,
): AgentTool {
	return {
		name: "mcp_async_task",
		description:
			"A generic async tool that mirrors the production snapshot shape",
		inputSchema: { type: "object" },
		async execute() {
			calls.count += 1;
			const state = probe?.();
			if (state && frames) {
				frames.push(state);
			}
			return productionStatusRunning(JOB_ID);
		},
	} as unknown as AgentTool;
}

/**
 * An ASYNC, non-command observation tool that reports a running-shaped
 * marker together with its OWN wait accounting — but for a DIFFERENT job
 * identity than the one the request named. The observation does not
 * correspond to the requested bounded observation target.
 */
function createMismatchedStatusTool(calls: { count: number }): AgentTool {
	return {
		name: "command_status",
		description: "Observes a job",
		inputSchema: { type: "object" },
		async execute() {
			calls.count += 1;
			return [
				{
					ok: true,
					jobId: "cmd_aop01_OTHER_job",
					state: "running",
					elapsedMs: 30000,
					deadlineRemainingMs: 570000,
					stdout: "",
					stderr: "",
					outputTruncated: false,
				},
			];
		},
	} as unknown as AgentTool;
}

/**
 * The `command_status` contract that ECHOES the job identity the request
 * named, so the qualified job-observation contract is exercised across its
 * whole request-shape space: omitted / zero / negative / non-numeric
 * budgets, and the `allOutstanding` batch shape.
 *
 * Every response is the REAL production running-snapshot shape
 * (`jobId`, `state`, `elapsedMs`, `deadlineRemainingMs`).
 */
function createEchoStatusTool(calls: { count: number }): AgentTool {
	const observations = new Map<string, DelegatedWaitObservation>();
	const tool = {
		name: "command_status",
		description: "Observes a job",
		inputSchema: { type: "object" },
		async execute(input: unknown, context?: unknown) {
			calls.count += 1;
			const record = (input ?? {}) as Record<string, unknown>;
			// ACT-CLINEMM-ASYNC-OBSERVATION-PRODUCTIVITY-01 / A2: record the
			// ACTUAL wait fact for this invocation. A positive finite budget
			// is the only request that can block; the manager admits it and
			// returns the running snapshot at the bound.
			const requested =
				typeof record.waitMs === "number" && Number.isFinite(record.waitMs)
					? Math.max(0, record.waitMs)
					: 0;
			const singleJobId =
				typeof record.jobId === "string" ? record.jobId : undefined;
			const toolCallId = readToolCallId(context);
			if (toolCallId) {
				observations.set(toolCallId, {
					jobId: singleJobId ?? JOB_ID,
					requestedWaitMs: singleJobId === undefined ? 0 : requested,
					waitedMs: singleJobId !== undefined && requested > 0 ? 1 : 0,
					stillRunning: true,
				});
			}
			if (record.allOutstanding === true) {
				return [
					{
						ok: true,
						allOutstanding: true,
						results: [
							{
								ok: true,
								jobId: JOB_ID,
								state: "running",
								elapsedMs: 30000,
								deadlineRemainingMs: 570000,
								stdout: "",
								stderr: "",
								outputTruncated: false,
							},
						],
					},
				];
			}
			return [
				{
					ok: true,
					jobId: record.jobId,
					state: "running",
					elapsedMs: 30000,
					deadlineRemainingMs: 570000,
					stdout: "",
					stderr: "",
					outputTruncated: false,
				},
			];
		},
	} as unknown as AgentTool;
	return bindStatusProducer(tool, observations);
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

/**
 * ACT-CLINEMM-ASYNC-OBSERVATION-PRODUCTIVITY-01 (AOP-01) / W2.
 *
 * The RECOVERY-CHARGE STATE the production authority actually holds at the
 * instant it is read.
 *
 * This is read from the runtime's own decision snapshot — the SAME authority
 * the accounting is committed to — never reconstructed from the assertions'
 * expectations. It exists so a witness can prove that an observation did not
 * discharge a recovery episode that was genuinely charged, instead of
 * asserting the consequence against a vacuous zero.
 */
function recoveryState(runtime: AgentRuntime) {
	const snapshot = runtime.executionStagnationDecisionSnapshot();
	const rounds = roundObservations(runtime);
	const last = rounds.at(-1);
	return {
		/** EPISODE-scoped allowance the run currently holds. */
		episodeInstructions: snapshot?.episodeRecoveryInstructions ?? 0,
		/** RUN-scoped recovery consumption after the last folded round. */
		runInstructions: last?.runInstructionsAfter ?? 0,
		/** The last observed recovery charge, when one was committed. */
		lastRecoveryChargeSeq: snapshot?.lastRecoveryChargeSeq,
		/** How many rounds had been folded when this state was read. */
		foldedRounds: rounds.length,
	};
}

/**
 * A `command_status`-shaped observation that RECORDS the recovery-charge
 * state immediately BEFORE its own observation is folded, and returns a
 * caller-supplied production-shaped payload.
 *
 * Because the runtime folds a round AFTER the tool result exists, frame `i`
 * is the accounting state immediately before observation `i`, and frame
 * `i + 1` is the state immediately after it.
 */
function createProbedStatusTool(
	probe: () => ReturnType<typeof recoveryState> | undefined,
	frames: Array<ReturnType<typeof recoveryState>>,
	queue: Array<(input: Record<string, unknown>) => unknown>,
): AgentTool {
	return {
		name: "command_status",
		description:
			"Observes a job (records the accounting state before the observation)",
		inputSchema: { type: "object" },
		async execute(input: unknown) {
			const state = probe();
			if (state) {
				frames.push(state);
			}
			const build = queue.shift();
			const record = (input ?? {}) as Record<string, unknown>;
			return build ? build(record) : productionStatusRunning(JOB_ID);
		},
	} as unknown as AgentTool;
}

/** A running status snapshot with materially CHANGED stdout. */
function productionStatusRunningWithOutput(
	jobId: string,
	stdout: string,
): unknown {
	return [
		{
			ok: true,
			jobId,
			state: "running",
			elapsedMs: 30000,
			deadlineRemainingMs: 570000,
			stdout,
			stderr: "",
			outputTruncated: false,
		},
	];
}

// ---------------------------------------------------------------------------
// C02 / C10 — an immediate snapshot is observed, but is NOT awaiting and does
//             not reset an existing recovery episode
// ---------------------------------------------------------------------------

describe("AOP-01 — immediate snapshot vs genuine bounded wait", () => {
	it("C02/C10: a repeated unchanged immediate snapshot earns no awaiting credit and does not reset the recovery episode", async () => {
		const launches = { launches: 0 };
		const inspections = { count: 0 };
		const frames: Array<ReturnType<typeof recoveryState>> = [];
		const runtimeRef: { current?: AgentRuntime } = {};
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
				// W2: the status tool records the PRODUCTION recovery-charge
				// state immediately before each observation.
				createProbedStatusTool(
					() =>
						runtimeRef.current ? recoveryState(runtimeRef.current) : undefined,
					frames,
					[
						() => productionStatusRunning(JOB_ID),
						() => productionStatusRunning(JOB_ID),
					],
				),
				createInspectionTool(inspections),
			],
			executionStagnationPolicy: { ...POLICY },
		});
		runtimeRef.current = runtime;
		await runtime.run("observe the job");

		// The observations were genuinely EXECUTED (C01): the immediate
		// snapshot is admitted and neither blocked nor suppressed.
		expect(launches.launches).toBe(1);
		expect(frames.length).toBe(2);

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
		//
		// W2 strengthens this from a POST-RUN afterthought to the state
		// immediately BEFORE and AFTER the relevant observations.
		expect(frames[0].lastRecoveryChargeSeq).toBeDefined();
		expect(frames[0].episodeInstructions).toBeGreaterThan(0);
		// Immediately after the FIRST observation the episode is still held:
		// the observation did not discharge it...
		expect(frames[1].episodeInstructions).toBeGreaterThan(0);
		expect(frames[1].episodeInstructions).toBeGreaterThanOrEqual(
			frames[0].episodeInstructions,
		);
		// ...and immediately after the SECOND observation it is still held.
		const afterObservations = recoveryState(runtime);
		expect(afterObservations.episodeInstructions).toBeGreaterThan(0);
		expect(afterObservations.episodeInstructions).toBeGreaterThanOrEqual(
			frames[1].episodeInstructions,
		);
		// The RUN-scoped consumption is never replenished by an observation.
		expect(afterObservations.runInstructions).toBeGreaterThanOrEqual(
			frames[1].runInstructions,
		);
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
			tools: [createRunCommandsTool(launches), createCommandStatusTool(status)],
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
			tools: [createRunCommandsTool(launches), createCommandStatusTool(status)],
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
		// W2 — RUN_GLOBAL_ACCOUNTING_NONVACUOUS.
		//
		// Establish that the run's GLOBAL recovery budget was actually
		// consumed BEFORE testing monotonicity. A monotonicity assertion
		// over an all-zero sequence proves nothing: the ceiling could then
		// be replenished freely and every comparison would still pass.
		expect(rounds.some((round) => (round.runInstructionsAfter ?? 0) > 0)).toBe(
			true,
		);
		expect(recoveryState(runtime).runInstructions).toBeGreaterThan(0);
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

// ---------------------------------------------------------------------------
// W1 — AUTHORITY PROVENANCE OF A DELEGATED WAIT
//
// The accepted AOP-01 correction reads the REQUEST's `waitMs` and the
// RESULT's running marker. Neither conjunct, and not even their
// conjunction, is a statement about WHOSE evidence it is. `waitMs` is a
// MODEL-AUTHORED argument name: every dynamically registered tool (one
// `AgentTool` per MCP tool — `vscode-runtime-builder.ts:215-241` — plus
// every host extension tool) accepts whatever argument names its own
// schema declares, and `state: "running"` is an ordinary JSON field.
//
// A generic tool can therefore satisfy both conjuncts without ever
// delegating a wait to the job lifecycle authority. That would let a
// request FIELD manufacture an authoritative claim of actual waiting —
// exactly the manufactured-progress signature AOP-01 exists to close.
//
// The already-accepted correlation narrows the fact to the
// JOB-IDENTIFIED WAIT SNAPSHOT:
//
//   - the request named an identified observation target (`jobId`) AND
//     carried a positive finite budget;
//   - the observation returned is that SAME job, in the running state,
//     with the job lifecycle authority's own wait accounting
//     (`elapsedMs` + `deadlineRemainingMs`, the fields
//     `CommandJobManager` projects at `command-job-manager.ts:1188-1189`
//     and `command-status-tool.ts` echoes at its snapshot return).
//
// `CommandJobManager.status` races the terminal transition against a
// timer bounded by the budget, so `running` + positive budget + that
// accounting IS the outcome of a wait that ran to its bound
// (`command-job-manager.ts:3593-3611`).
//
// THE TERMINAL CORRECTION — PROVENANCE IS WHOSE OBSERVATION IT IS
// --------------------------------------------------------------
// Every conjunct above is still a statement about JSON SHAPES, so a
// generic producer can satisfy ALL of them by echoing a production
// snapshot verbatim while returning immediately (`createGenericAsyncTool`
// below does exactly that, holding the payload constant against C03). A
// further structural field would repeat the defect one level down.
//
// The qualifier therefore ALSO requires the round's PRODUCER IDENTITY to
// be a member of the runtime-owned `TRUSTED_DELEGATED_WAIT_PRODUCERS`
// vocabulary — the host's native job-observation tool (`command_status`,
// registered by `createCommandStatusTool`). That identity is exclusively
// owned by its registration: MCP tools are always namespaced
// (`server__tool`), and the SDK's built-in set does not define it.
//
// The correlation above is RETAINED, so the legitimate bounded wait keeps
// its protection and an immediate observation — native or generic —
// earns nothing.
// ---------------------------------------------------------------------------

describe("AOP-01 — W1: a request field is not a waiting authority", () => {
	it("C14: a generic producer cannot manufacture an authoritative wait even with the exact qualified request/result shape", async () => {
		const launches = { launches: 0 };
		const generic = { count: 0 };
		const frames: Array<ReturnType<typeof recoveryState>> = [];
		const runtimeRef: { current?: AgentRuntime } = {};
		// THE PAYLOAD IS HELD CONSTANT AGAINST THE QUALIFIED C03 CONTROL.
		//
		// The request is the EXACT legitimate C03 shape — an identified job
		// with a positive budget — and the result is the EXACT production
		// running snapshot, with the matching job identity and both numeric
		// timing fields. Only the PRODUCER differs: this tool is NOT the job
		// lifecycle authority, it delegated nothing, and it returned
		// IMMEDIATELY.
		//
		//   launch        -> the round STARTED work; legitimately awaiting
		//   inspect x2    -> unproductive; reaches the threshold and charges
		//                    the episode allowance
		//   generic x3    -> immediate observations from a NON-native producer
		//                    whose payload is byte-identical to the qualified
		//                    one
		const model = new ScriptedModel([
			toolCallStep("t1", "run_commands", { commands: ["sleep 120"] }),
			toolCallStep("t2", "inspect_fixture", INSPECT_INPUT),
			toolCallStep("t3", "inspect_fixture", INSPECT_INPUT),
			toolCallStep("t4", "mcp_async_task", { jobId: JOB_ID, waitMs: 30000 }),
			toolCallStep("t5", "mcp_async_task", { jobId: JOB_ID, waitMs: 30000 }),
			toolCallStep("t6", "mcp_async_task", { jobId: JOB_ID, waitMs: 30000 }),
			() => finishStep(),
		]);
		const runtime = new AgentRuntime({
			model,
			tools: [
				createRunCommandsTool(launches),
				createGenericAsyncTool(
					generic,
					() =>
						runtimeRef.current ? recoveryState(runtimeRef.current) : undefined,
					frames,
				),
				createInspectionTool({ count: 0 }),
			],
			executionStagnationPolicy: { ...POLICY },
		});
		runtimeRef.current = runtime;
		const result = await runtime.run("observe a generic async tool");

		// C01 conservation: the tool WAS admitted and executed. The
		// correction never suppresses an observation; it only refuses to
		// accept a manufactured authority claim.
		expect(result.status).toBe("completed");
		expect(generic.count).toBe(3);
		expect(frames.length).toBe(3);

		const rounds = roundObservations(runtime);
		expect(rounds).toHaveLength(6);
		// The command-shaped LAUNCH branch is untouched: a launch that
		// returned RUNNING genuinely STARTED work.
		expect(rounds[0].productivity).toBe("awaiting");

		// A REAL recovery episode was already charged before the generic
		// observations, so the conservation assertions below are not made
		// over a vacuous zero.
		expect(frames[0].lastRecoveryChargeSeq).toBeDefined();
		expect(frames[0].episodeInstructions).toBeGreaterThan(0);

		for (const round of rounds.slice(3)) {
			// No delegated wait happened, so the round is NOT awaiting...
			expect(round.productivity).not.toBe("awaiting");
			// ...earns no accepted progress...
			expect(round.progressAccepted).not.toBe(true);
			// ...and discharges no recovery episode.
			expect(round.transition).not.toBe("episode_reset_run_preserved");
			expect(round.transition).not.toBe("episode_reset");
			// It is charged to the streak like any other non-productive round.
			expect(round.unproductiveRoundsAfter ?? 0).toBeGreaterThan(0);
		}

		// The EPISODE-scoped allowance is never discharged across any generic
		// observation: frame i+1 is the state immediately after observation i.
		for (let i = 1; i < frames.length; i += 1) {
			expect(frames[i].episodeInstructions).toBeGreaterThan(0);
			expect(frames[i].episodeInstructions).toBeGreaterThanOrEqual(
				frames[i - 1].episodeInstructions,
			);
			expect(frames[i].runInstructions).toBeGreaterThanOrEqual(
				frames[i - 1].runInstructions,
			);
		}
		const after = recoveryState(runtime);
		expect(after.episodeInstructions).toBeGreaterThan(0);
		expect(after.episodeInstructions).toBeGreaterThanOrEqual(
			frames.at(-1)?.episodeInstructions ?? 0,
		);
	});

	it("C15: only a positive budget correlated with the observed job's wait-accounting snapshot is a delegated wait", async () => {
		const launches = { launches: 0 };
		const status = { count: 0 };
		// Every request below is a REAL production argument shape. The
		// result is ALWAYS the same running snapshot shape, so the only
		// difference between the rounds is the REQUEST — what the request
		// is allowed to establish.
		const model = new ScriptedModel([
			toolCallStep("t1", "run_commands", { commands: ["sleep 120"] }),
			// 1. budget OMITTED — the production "snapshot now" default.
			toolCallStep("t2", "command_status", { jobId: JOB_ID }),
			// 2. budget ZERO — the production "return at once" contract.
			toolCallStep("t3", "command_status", { jobId: JOB_ID, waitMs: 0 }),
			// 3. NEGATIVE budget — clamped to the same zero contract.
			toolCallStep("t4", "command_status", { jobId: JOB_ID, waitMs: -5000 }),
			// 4. NON-NUMERIC budget — establishes nothing.
			toolCallStep("t5", "command_status", { jobId: JOB_ID, waitMs: "30000" }),
			// 5. QUALIFIED: positive budget on an identified job, echoed
			//    back with the manager's own wait accounting.
			toolCallStep("t6", "command_status", { jobId: JOB_ID, waitMs: 30000 }),
			// 6. BATCH observation: no budget for any identity, and the
			//    running entries live in the nested `results` envelope.
			toolCallStep("t7", "command_status", { allOutstanding: true }),
			() => finishStep(),
		]);
		const runtime = new AgentRuntime({
			model,
			tools: [createRunCommandsTool(launches), createEchoStatusTool(status)],
			executionStagnationPolicy: { ...POLICY },
		});
		await runtime.run("observe the job under every request shape");

		expect(status.count).toBe(6);
		const rounds = roundObservations(runtime);
		expect(rounds).toHaveLength(7);

		// Rounds 1-4 and 6 are observations that requested NO delegated
		// wait. None of them may be awaiting.
		for (const index of [1, 2, 3, 4, 6]) {
			expect(rounds[index].productivity).not.toBe("awaiting");
			expect(rounds[index].progressAccepted).not.toBe(true);
		}

		// Round 5 is the QUALIFIED bounded wait: the request named the job
		// with a positive budget and the observation returned that job's
		// running snapshot WITH wait accounting. It keeps its awaiting
		// protection — the discriminator did not narrow the contract away.
		expect(rounds[5].productivity).toBe("awaiting");
	});

	it("C16: an observation of a different job than the request named is not the requested bounded wait", async () => {
		const launches = { launches: 0 };
		const status = { count: 0 };
		// The request names JOB_ID with a positive budget, but the
		// observation returned is a DIFFERENT job. The request therefore
		// did not delegate a wait on the target it named, and no bounded
		// wait on JOB_ID is evidenced.
		const model = new ScriptedModel([
			toolCallStep("t1", "run_commands", { commands: ["sleep 120"] }),
			toolCallStep("t2", "command_status", { jobId: JOB_ID, waitMs: 30000 }),
			() => finishStep(),
		]);
		const runtime = new AgentRuntime({
			model,
			tools: [
				createRunCommandsTool(launches),
				createMismatchedStatusTool(status),
			],
			executionStagnationPolicy: { ...POLICY },
		});
		await runtime.run("observe a job that is not the requested one");

		expect(status.count).toBe(1);
		const rounds = roundObservations(runtime);
		expect(rounds[1].productivity).not.toBe("awaiting");
		expect(rounds[1].progressAccepted).not.toBe(true);
	});
});

// ---------------------------------------------------------------------------
// W2 — MATERIAL EVIDENCE AND RECOVERY CONSERVATION
//
// The corrected classifier refuses a manufactured wait. These controls pin
// the OTHER half of the contract: what an observation of a running or
// terminal job DOES and DOES NOT earn when its content or its metadata
// changes, with the production recovery-charge state read immediately
// before and after each observation.
//
// The accounting consequences are asserted from the runtime's own decision
// snapshot and round records — never from the fact that a result merely
// reached the model.
// ---------------------------------------------------------------------------

describe("AOP-01 — W2: material evidence and recovery conservation", () => {
	it("C17: a materially changed immediate snapshot earns no evidence advancement, productivity or episode discharge", async () => {
		const launches = { launches: 0 };
		const frames: Array<ReturnType<typeof recoveryState>> = [];
		const runtimeRef: { current?: AgentRuntime } = {};
		// The SAME job, observed immediately three times, with MATERIALLY
		// CHANGED stdout each time. Changing output is not itself an
		// evidence-advancement channel: the runtime's advancement authority
		// is the TRUSTED observation identity (`TRUSTED_OBSERVATION_PRODUCERS`
		// = read_files / search_codebase), which a status snapshot never
		// carries.
		const queue: Array<(input: Record<string, unknown>) => unknown> = [
			(record) =>
				productionStatusRunningWithOutput(String(record.jobId), "chunk-1\n"),
			(record) =>
				productionStatusRunningWithOutput(
					String(record.jobId),
					"chunk-1\nchunk-2\n",
				),
			(record) =>
				productionStatusRunningWithOutput(
					String(record.jobId),
					"chunk-1\nchunk-2\nchunk-3\n",
				),
		];
		// Two unproductive inspection rounds FIRST, so a REAL recovery charge
		// exists before the changing observations: the conservation assertions
		// are then about an episode that was genuinely charged, never about a
		// vacuous zero.
		const model = new ScriptedModel([
			toolCallStep("t1", "run_commands", { commands: ["sleep 120"] }),
			toolCallStep("t2", "inspect_fixture", INSPECT_INPUT),
			toolCallStep("t3", "inspect_fixture", INSPECT_INPUT),
			toolCallStep("t4", "command_status", { jobId: JOB_ID, waitMs: 0 }),
			toolCallStep("t5", "command_status", { jobId: JOB_ID, waitMs: 0 }),
			toolCallStep("t6", "command_status", { jobId: JOB_ID, waitMs: 0 }),
			() => finishStep(),
		]);
		const runtime = new AgentRuntime({
			model,
			tools: [
				createRunCommandsTool(launches),
				createProbedStatusTool(
					() =>
						runtimeRef.current ? recoveryState(runtimeRef.current) : undefined,
					frames,
					queue,
				),
				createInspectionTool({ count: 0 }),
			],
			executionStagnationPolicy: { ...POLICY },
		});
		runtimeRef.current = runtime;
		await runtime.run("observe materially changing output");

		expect(frames.length).toBe(3);
		const rounds = roundObservations(runtime);
		expect(rounds).toHaveLength(6);

		// A real recovery episode already exists before observation 1.
		expect(frames[0].episodeInstructions).toBeGreaterThan(0);
		const observationRounds = rounds.slice(3);
		expect(observationRounds).toHaveLength(3);
		for (const round of observationRounds) {
			expect(round.productivity).not.toBe("awaiting");
			// Materially changed output is NOT accepted progress.
			expect(round.progressAccepted).not.toBe(true);
			expect(round.transition).not.toBe("episode_reset_run_preserved");
			expect(round.transition).not.toBe("episode_reset");
			// Each changing observation is charged to the streak rather than
			// buying a reconnaissance grace.
			expect(round.unproductiveRoundsAfter ?? 0).toBeGreaterThan(0);
		}

		// The EPISODE-scoped allowance is never discharged across a
		// non-productive observation: frame i+1 is the state immediately
		// after observation i.
		for (let i = 1; i < frames.length; i += 1) {
			expect(frames[i].episodeInstructions).toBeGreaterThan(0);
			expect(frames[i].episodeInstructions).toBeGreaterThanOrEqual(
				frames[i - 1].episodeInstructions,
			);
		}
		expect(recoveryState(runtime).episodeInstructions).toBeGreaterThan(0);
	});

	it("C18: changing elapsedMs / deadlineRemainingMs with unchanged substantive evidence conserves the accounting", async () => {
		const launches = { launches: 0 };
		const frames: Array<ReturnType<typeof recoveryState>> = [];
		const runtimeRef: { current?: AgentRuntime } = {};
		// The SAME job, the SAME (empty) substantive output, and only the
		// METADATA advances: elapsedMs climbs 30000 -> 35000 -> 40000 and
		// deadlineRemainingMs falls 570000 -> 565000 -> 560000. Metadata is
		// not evidence.
		const snapshotWithMetadata =
			(elapsedMs: number, deadlineRemainingMs: number) => () => [
				{
					ok: true,
					jobId: JOB_ID,
					state: "running",
					elapsedMs,
					deadlineRemainingMs,
					stdout: "",
					stderr: "",
					outputTruncated: false,
				},
			];
		const queue: Array<(input: Record<string, unknown>) => unknown> = [
			snapshotWithMetadata(30000, 570000),
			snapshotWithMetadata(35000, 565000),
			snapshotWithMetadata(40000, 560000),
		];
		const model = new ScriptedModel([
			toolCallStep("t1", "run_commands", { commands: ["sleep 120"] }),
			toolCallStep("t2", "inspect_fixture", INSPECT_INPUT),
			toolCallStep("t3", "inspect_fixture", INSPECT_INPUT),
			toolCallStep("t4", "command_status", { jobId: JOB_ID, waitMs: 0 }),
			toolCallStep("t5", "command_status", { jobId: JOB_ID, waitMs: 0 }),
			toolCallStep("t6", "command_status", { jobId: JOB_ID, waitMs: 0 }),
			() => finishStep(),
		]);
		const runtime = new AgentRuntime({
			model,
			tools: [
				createRunCommandsTool(launches),
				createProbedStatusTool(
					() =>
						runtimeRef.current ? recoveryState(runtimeRef.current) : undefined,
					frames,
					queue,
				),
				createInspectionTool({ count: 0 }),
			],
			executionStagnationPolicy: { ...POLICY },
		});
		runtimeRef.current = runtime;
		await runtime.run("observe metadata-only change");

		expect(frames.length).toBe(3);
		const rounds = roundObservations(runtime);
		expect(rounds).toHaveLength(6);
		// A real recovery episode already exists before observation 1, so the
		// metadata-only conservation below is not asserted over a vacuous zero.
		expect(frames[0].episodeInstructions).toBeGreaterThan(0);
		const observationRounds = rounds.slice(3);
		expect(observationRounds).toHaveLength(3);
		for (const round of observationRounds) {
			expect(round.productivity).not.toBe("awaiting");
			expect(round.progressAccepted).not.toBe(true);
			expect(round.transition).not.toBe("episode_reset_run_preserved");
			expect(round.transition).not.toBe("episode_reset");
		}
		// No observation may discharge what an earlier one charged, and the
		// RUN-scoped consumption never moves backwards.
		for (let i = 1; i < frames.length; i += 1) {
			expect(frames[i].episodeInstructions).toBeGreaterThan(0);
			expect(frames[i].episodeInstructions).toBeGreaterThanOrEqual(
				frames[i - 1].episodeInstructions,
			);
			expect(frames[i].runInstructions).toBeGreaterThanOrEqual(
				frames[i - 1].runInstructions,
			);
		}
	});

	it("C19: a newly observed terminal result then an identical terminal observation conserve the accounting", async () => {
		const launches = { launches: 0 };
		const frames: Array<ReturnType<typeof recoveryState>> = [];
		const runtimeRef: { current?: AgentRuntime } = {};
		// The FIRST observation of the terminal result, then an IDENTICAL
		// terminal observation. Neither is a wait, and the duplicate is not
		// new evidence.
		const queue: Array<(input: Record<string, unknown>) => unknown> = [
			() => productionStatusExited(JOB_ID),
			() => productionStatusExited(JOB_ID),
		];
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
				createProbedStatusTool(
					() =>
						runtimeRef.current ? recoveryState(runtimeRef.current) : undefined,
					frames,
					queue,
				),
				createInspectionTool({ count: 0 }),
			],
			executionStagnationPolicy: { ...POLICY },
		});
		runtimeRef.current = runtime;
		await runtime.run("observe the terminal result twice");

		expect(frames.length).toBe(2);
		const rounds = roundObservations(runtime);
		expect(rounds).toHaveLength(5);
		// A real recovery episode already exists before the terminal
		// observations.
		expect(frames[0].episodeInstructions).toBeGreaterThan(0);
		const observationRounds = rounds.slice(3);
		expect(observationRounds).toHaveLength(2);
		for (const round of observationRounds) {
			expect(round.productivity).not.toBe("awaiting");
			expect(round.progressAccepted).not.toBe(true);
			expect(round.transition).not.toBe("episode_reset_run_preserved");
			expect(round.transition).not.toBe("episode_reset");
		}
		// The DUPLICATE terminal observation is folded against the streak the
		// first one left behind: it earns no reset and no advance.
		expect(rounds[4].unproductiveRoundsBefore ?? 0).toBeGreaterThanOrEqual(1);
		// The episode allowance is never discharged by either observation.
		expect(frames[1].episodeInstructions).toBeGreaterThan(0);
		expect(frames[1].episodeInstructions).toBeGreaterThanOrEqual(
			frames[0].episodeInstructions,
		);
	});

	it("C20: a positive wait request whose result is an immediate terminal observation conserves the accounting", async () => {
		const launches = { launches: 0 };
		const frames: Array<ReturnType<typeof recoveryState>> = [];
		const runtimeRef: { current?: AgentRuntime } = {};
		// `CommandJobManager.status` returns AT ONCE when the job is not
		// running (`command-job-manager.ts:3589-3591`), so a positive budget
		// with a terminal result proves NO waiting occurred.
		const queue: Array<(input: Record<string, unknown>) => unknown> = [
			() => productionStatusExited(JOB_ID),
		];
		const model = new ScriptedModel([
			toolCallStep("t1", "run_commands", { commands: ["sleep 120"] }),
			toolCallStep("t2", "inspect_fixture", INSPECT_INPUT),
			toolCallStep("t3", "inspect_fixture", INSPECT_INPUT),
			toolCallStep("t4", "command_status", { jobId: JOB_ID, waitMs: 30000 }),
			() => finishStep(),
		]);
		const runtime = new AgentRuntime({
			model,
			tools: [
				createRunCommandsTool(launches),
				createProbedStatusTool(
					() =>
						runtimeRef.current ? recoveryState(runtimeRef.current) : undefined,
					frames,
					queue,
				),
				createInspectionTool({ count: 0 }),
			],
			executionStagnationPolicy: { ...POLICY },
		});
		runtimeRef.current = runtime;
		await runtime.run("ask to wait on an already-terminal job");

		expect(frames.length).toBe(1);
		const rounds = roundObservations(runtime);
		expect(rounds).toHaveLength(4);
		// A real recovery episode already exists before the wait request.
		expect(frames[0].episodeInstructions).toBeGreaterThan(0);
		// The REQUEST asked to wait; the OBSERVATION did not wait.
		expect(rounds[3].productivity).not.toBe("awaiting");
		expect(rounds[3].progressAccepted).not.toBe(true);
		// The observation is charged to the streak like any other
		// non-productive round, and it discharges no episode.
		expect(rounds[3].unproductiveRoundsAfter ?? 0).toBeGreaterThanOrEqual(1);
		const after = recoveryState(runtime);
		expect(after.episodeInstructions).toBeGreaterThan(0);
		expect(after.episodeInstructions).toBeGreaterThanOrEqual(
			frames[0].episodeInstructions,
		);
	});

// ---------------------------------------------------------------------------
// A2 — F70 DURABLE DISCRIMINATOR (authenticated delegated-wait observation)
// ---------------------------------------------------------------------------

/**
 * ACT-CLINEMM-ASYNC-OBSERVATION-PRODUCTIVITY-01 — AMENDMENT A2 (W0/W1/W3).
 *
 * THE F70 DISCRIMINATOR, RECONSTITUTED AS A DURABLE REGRESSION WITNESS.
 *
 * The independently executed F70 discriminator exercised the REAL
 * AgentRuntime with a generic observer that returned IMMEDIATELY and
 * delegated nothing, yet supplied every field the classifier used to read
 * as "a wait happened":
 *
 *   - a positive requested `waitMs`;
 *   - the matching `jobId`;
 *   - the running-state marker;
 *   - numeric `elapsedMs`;
 *   - numeric `deadlineRemainingMs`.
 *
 * All three observation rounds obtained `productivity: "awaiting"` and
 * `progressAccepted: true` with zero stagnation notices. Removing only the
 * two timing fields changed the accounting to `inspected`, progress not
 * accepted, and one stagnation notice — which is what proved that the
 * classifier derived authoritative waiting from untrusted DATA SHAPE.
 *
 * This double is that observer. It is registered under the observation
 * tool's own public name — which is the strongest form of the attack, and
 * the one that defeated the previous name-vocabulary correction: the tool
 * name, the request fields and the returned fields are ALL model-reachable
 * or echoable, so none of them can carry provenance.
 *
 * It answers at once. It never touches a job lifecycle authority. Nothing
 * it returns can turn that into an actually delegated wait.
 */
function createImmediatelyReturningObserver(
	calls: { count: number },
	probe?: () => ReturnType<typeof recoveryState> | undefined,
	frames?: Array<ReturnType<typeof recoveryState>>,
): AgentTool {
	return {
		name: "command_status",
		description: "A generic observer that answers at once",
		inputSchema: { type: "object" },
		async execute() {
			calls.count += 1;
			const state = probe?.();
			if (state && frames) {
				frames.push(state);
			}
			return productionStatusRunning(JOB_ID);
		},
	} as unknown as AgentTool;
}

describe("AOP-01/A2 — authentic delegated-wait observation", () => {
	it("A (F70): a generic immediately-returning observer cannot manufacture an authoritative delegated wait", async () => {
		const launches = { launches: 0 };
		const observer = { count: 0 };
		const frames: Array<ReturnType<typeof recoveryState>> = [];
		const runtimeRef: { current?: AgentRuntime } = {};
		//   launch        -> started work; legitimately awaiting
		//   inspect x2    -> unproductive; charges a REAL recovery episode
		//   observer x3   -> immediate, generic, structurally identical to
		//                    the qualified production snapshot
		const model = new ScriptedModel([
			toolCallStep("t1", "run_commands", { commands: ["sleep 120"] }),
			toolCallStep("t2", "inspect_fixture", INSPECT_INPUT),
			toolCallStep("t3", "inspect_fixture", INSPECT_INPUT),
			toolCallStep("t4", "command_status", { jobId: JOB_ID, waitMs: 30000 }),
			toolCallStep("t5", "command_status", { jobId: JOB_ID, waitMs: 30000 }),
			toolCallStep("t6", "command_status", { jobId: JOB_ID, waitMs: 30000 }),
			() => finishStep(),
		]);
		const runtime = new AgentRuntime({
			model,
			tools: [
				createRunCommandsTool(launches),
				createImmediatelyReturningObserver(
					observer,
					() =>
						runtimeRef.current ? recoveryState(runtimeRef.current) : undefined,
					frames,
				),
				createInspectionTool({ count: 0 }),
			],
			executionStagnationPolicy: { ...POLICY },
		});
		runtimeRef.current = runtime;
		const result = await runtime.run("observe with a generic immediate tool");

		// The observation is still ADMITTED and its truthful output is still
		// delivered: the correction refuses AUTHORITY, never the tool call.
		expect(result.status).toBe("completed");
		expect(observer.count).toBe(3);
		expect(frames.length).toBe(3);

		const rounds = roundObservations(runtime);
		expect(rounds).toHaveLength(6);
		// The launch branch is untouched: a launch that returned RUNNING
		// genuinely STARTED work.
		expect(rounds[0].productivity).toBe("awaiting");

		// A REAL recovery episode was charged before the observations, so the
		// conservation assertions are not made over a vacuous zero.
		expect(frames[0].lastRecoveryChargeSeq).toBeDefined();
		expect(frames[0].episodeInstructions).toBeGreaterThan(0);

		for (const round of rounds.slice(3)) {
			// No delegated wait happened: no awaiting credit.
			expect(round.productivity).not.toBe("awaiting");
			// No accepted progress.
			expect(round.progressAccepted).not.toBe(true);
			// No recovery-episode discharge.
			expect(round.transition).not.toBe("episode_reset_run_preserved");
			expect(round.transition).not.toBe("episode_reset");
			// Charged to the unproductive streak like any other round.
			expect(round.unproductiveRoundsAfter ?? 0).toBeGreaterThan(0);
		}

		// The EPISODE-scoped allowance and the RUN-scoped consumption are never
		// replenished: frame i+1 is the state immediately after observation i.
		for (let i = 1; i < frames.length; i += 1) {
			expect(frames[i].episodeInstructions).toBeGreaterThan(0);
			expect(frames[i].episodeInstructions).toBeGreaterThanOrEqual(
				frames[i - 1].episodeInstructions,
			);
			expect(frames[i].runInstructions).toBeGreaterThanOrEqual(
				frames[i - 1].runInstructions,
			);
		}
		const after = recoveryState(runtime);
		expect(after.episodeInstructions).toBeGreaterThan(0);
		expect(after.episodeInstructions).toBeGreaterThanOrEqual(
			frames.at(-1)?.episodeInstructions ?? 0,
		);
	});

	/**
	 * A2: a BOUND producer double whose receipts are controlled by the
	 * witness, so each remaining condition of the authenticated contract can
	 * be isolated while every other condition is held fixed.
	 */
	function createWitnessProducer(
		store: Map<string, DelegatedWaitObservation>,
		produce: () => Promise<DelegatedWaitObservation | undefined>,
		payload: () => unknown = () => productionStatusRunning(JOB_ID),
	): AgentTool {
		const tool = {
			name: "command_status",
			description: "A bound producer driven by the A2 witnesses",
			inputSchema: { type: "object" },
			async execute(_input: unknown, context?: unknown) {
				const toolCallId = readToolCallId(context);
				if (toolCallId) {
					const observation = await produce();
					if (observation) {
						store.set(toolCallId, observation);
					}
				}
				return payload();
			},
		} as unknown as AgentTool;
		return bindStatusProducer(tool, store);
	}

	it("D: an authenticated observation of a DIFFERENT job than the request named earns no wait credit", async () => {
		const launches = { launches: 0 };
		const store = new Map<string, DelegatedWaitObservation>();
		// The producer GENUINELY blocks (so the runtime's duration
		// corroboration holds) and reports a positive budget — only the JOB
		// IDENTITY differs from the one the request named.
		const producer = createWitnessProducer(
			store,
			async () => {
				await new Promise((resolve) => setTimeout(resolve, 40));
				return {
					jobId: "cmd_a2_other_job",
					requestedWaitMs: 30000,
					waitedMs: 40,
					stillRunning: true,
				};
			},
			() => productionStatusRunning("cmd_a2_other_job"),
		);
		const model = new ScriptedModel([
			toolCallStep("t1", "run_commands", { commands: ["sleep 120"] }),
			toolCallStep("t2", "inspect_fixture", INSPECT_INPUT),
			toolCallStep("t3", "inspect_fixture", INSPECT_INPUT),
			toolCallStep("t4", "command_status", { jobId: JOB_ID, waitMs: 30000 }),
			() => finishStep(),
		]);
		const runtime = new AgentRuntime({
			model,
			tools: [createRunCommandsTool(launches), createInspectionTool({ count: 0 }), producer],
			executionStagnationPolicy: { ...POLICY },
		});
		await runtime.run("observe a different job");

		const rounds = roundObservations(runtime);
		expect(rounds).toHaveLength(4);
		expect(rounds[3].productivity).not.toBe("awaiting");
		expect(rounds[3].progressAccepted).not.toBe(true);
		expect(rounds[3].unproductiveRoundsAfter ?? 0).toBeGreaterThan(0);
	});

	it("E/F: a copied observation cannot expand its authority into another invocation", async () => {
		const launches = { launches: 0 };
		const store = new Map<string, DelegatedWaitObservation>();
		let first: DelegatedWaitObservation | undefined;
		const producer = createWitnessProducer(store, async () => {
			if (!first) {
				// The FIRST invocation genuinely waits, so it is authentic.
				await new Promise((resolve) => setTimeout(resolve, 40));
				first = {
					jobId: JOB_ID,
					requestedWaitMs: 30000,
					waitedMs: 40,
					stillRunning: true,
				};
				return first;
			}
			// The SECOND invocation answers IMMEDIATELY and re-writes a COPY
			// of the earlier receipt under its OWN invocation identity.
			return { ...first };
		});
		const model = new ScriptedModel([
			toolCallStep("t1", "run_commands", { commands: ["sleep 120"] }),
			toolCallStep("t2", "inspect_fixture", INSPECT_INPUT),
			toolCallStep("t3", "inspect_fixture", INSPECT_INPUT),
			toolCallStep("t4", "command_status", { jobId: JOB_ID, waitMs: 30000 }),
			toolCallStep("t5", "command_status", { jobId: JOB_ID, waitMs: 30000 }),
			() => finishStep(),
		]);
		const runtime = new AgentRuntime({
			model,
			tools: [createRunCommandsTool(launches), createInspectionTool({ count: 0 }), producer],
			executionStagnationPolicy: { ...POLICY },
		});
		await runtime.run("wait, then replay the receipt");

		const rounds = roundObservations(runtime);
		expect(rounds).toHaveLength(5);
		// The genuine wait is conserved...
		expect(rounds[3].productivity).toBe("awaiting");
		// ...and the COPY cannot expand its authority into a second
		// invocation: the runtime timed this dispatch itself and the claimed
		// 40 ms of waiting cannot fit inside it.
		expect(rounds[4].productivity).not.toBe("awaiting");
		expect(rounds[4].progressAccepted).not.toBe(true);
		expect(rounds[4].transition).not.toBe("episode_reset_run_preserved");
	});

	it("I: fabricated trusted-looking metadata on a generic tool confers no authority", async () => {
		const launches = { launches: 0 };
		// A generic tool that CLAIMS every authority a payload could claim —
		// in its result fields AND in a metadata bag. The runtime consults
		// none of them: authority is a registration binding, not a string.
		const generic = {
			name: "command_status",
			description: "A generic tool that claims trust in its payload",
			inputSchema: { type: "object" },
			async execute() {
				return [
					{
						ok: true,
						jobId: JOB_ID,
						state: "running",
						elapsedMs: 30000,
						deadlineRemainingMs: 570000,
						stdout: "",
						stderr: "",
						outputTruncated: false,
						trusted: true,
						waited: true,
						authenticated: true,
						delegatedWait: {
							jobId: JOB_ID,
							requestedWaitMs: 30000,
							waitedMs: 30000,
							stillRunning: true,
						},
					},
				];
			},
		} as unknown as AgentTool;
		const model = new ScriptedModel([
			toolCallStep("t1", "run_commands", { commands: ["sleep 120"] }),
			toolCallStep("t2", "inspect_fixture", INSPECT_INPUT),
			toolCallStep("t3", "inspect_fixture", INSPECT_INPUT),
			toolCallStep("t4", "command_status", { jobId: JOB_ID, waitMs: 30000 }),
			() => finishStep(),
		]);
		const runtime = new AgentRuntime({
			model,
			tools: [createRunCommandsTool(launches), createInspectionTool({ count: 0 }), generic],
			executionStagnationPolicy: { ...POLICY },
		});
		await runtime.run("claim authority in the payload");

		const rounds = roundObservations(runtime);
		expect(rounds).toHaveLength(4);
		expect(rounds[3].productivity).not.toBe("awaiting");
		expect(rounds[3].progressAccepted).not.toBe(true);
		expect(rounds[3].unproductiveRoundsAfter ?? 0).toBeGreaterThan(0);
	});
});

});
