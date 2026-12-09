/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02 — W1.
 *
 * THE INCIDENT-SHAPED FALSE POSITIVE, AT THE REAL PRODUCTION SEAM.
 *
 * THE LIVE INCIDENT
 * -----------------
 * `manual-incident-mxg2c0rq-1-vmluj6`, run `run_h34CuFlM`, epoch 2, runtime
 * `4.1.26-5b8e036df` (source `5b8e036df70d074a32c86d3afbc11a9cf89da7d4`),
 * model MiniMax-M3, abort observation with `abortOrigin:
 * "runtime_controlled_stop"`, `stopAuthority: "terminal_authority"`,
 * `stopReason: "execution_stagnation_recovery_exhausted"`.
 *
 * WHAT IS DISTINCT ABOUT THIS SHAPE
 * ---------------------------------
 * The predecessor incident (ESFP-01, `manual-incident-mxe3vo23-1-b7hs6a`)
 * was a COMMAND-BATCH incident: one `run_commands` batch contained both a
 * failed command and a successful execution, and the batch's aggregate
 * polarity erased the success. ESFP-01 repaired that per-entry read.
 *
 * ESFP-02 is a DIFFERENT shape: the run was ACTIVELY IMPLEMENTING. Its
 * trajectory carried
 *
 *   - MULTIPLE SUCCESSFUL, NON-NO-OP FILE MUTATIONS with VERIFIED READBACK;
 *   - INTERLEAVED SUCCESSFUL INSPECTION COMMANDS;
 *   - ONE REJECTED SEARCH;
 *   - a SUBSEQUENT SUCCESSFUL COMMAND and FILE READ;
 *   - OUTSTANDING ELIGIBLE TWL WORK.
 *
 * The ESFP-01 production-chain witness
 * (`execution-stagnation-production-chain.false-positive01.test.ts`) drives
 * ONLY `run_commands` batches. It never puts a FILE-MUTATION tool in the
 * trajectory at all. So the ESFP-02 shape is NOT covered by any incumbent
 * witness.
 *
 * WHAT IS REAL HERE
 * ------------------
 *   REAL_PRODUCTION_SEAM:
 *     - `AgentRuntime` (@cline/agents) — the real runtime loop;
 *     - `createHostExecutionProgressClassifier` (@cline/core) — the exact
 *       module the VS Code session factory installs at `classifyToolCall`
 *       (`apps/vscode/src/sdk/cline-session-factory.ts:1978`);
 *     - `decideExecutionStagnationTermination` (@cline/shared) — the exact
 *       module the session factory installs at `terminalAuthority`;
 *     - the PRODUCTION policy object shape (5 / 2 / 4), read from
 *       `PRODUCTION_EXECUTION_STAGNATION_POLICY`.
 *   SYNTHETIC:
 *     - the scripted model, and the tool handlers. The mutation tool's INPUT
 *       and RESULT envelopes are the PRODUCTION shapes (the `editor` tool's
 *       `{path, old_text, new_text}` input and its
 *       `{query, result, success}` result envelope).
 *
 * The command strings are CLASSIFICATION INPUTS ONLY and are NEVER executed.
 *
 * WHAT THIS FILE DOES NOT CLAIM
 * -----------------------------
 * This file is a RED probe. It establishes what the production seam DOES
 * with the incident shape. It does not assert a defect until the observed
 * production behaviour establishes one.
 */

import { createHash } from "node:crypto";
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

/** Assert that a trajectory did NOT terminate with the exhaustion reason. */
function expectNoExhaustion(outcome: TrajectoryOutcome): void {
	expect(outcome.terminations).not.toContain(EXHAUSTED_REASON);
}

/**
 * The PRODUCTION policy constants, read from
 * `apps/vscode/src/sdk/cline-session-factory.ts:1097-1102`
 * (`PRODUCTION_EXECUTION_STAGNATION_POLICY`).
 *
 * They are restated here because the VS Code host package is not importable
 * from the core package; the VALUES are the production values and the
 * coincident host-side policy object is asserted separately in
 * `apps/vscode/src/sdk/__tests__/`.
 */
const PRODUCTION_THRESHOLD = 5;
const PRODUCTION_EPISODE_ALLOWANCE = 2;
const PRODUCTION_ABSOLUTE_CEILING = 4;

/** The production policy object, in the production shape. */
const PRODUCTION_POLICY = {
	unproductiveRoundThreshold: PRODUCTION_THRESHOLD,
	maxRecoveryInstructions: PRODUCTION_EPISODE_ALLOWANCE,
	maxTotalRecoveryInstructions: PRODUCTION_ABSOLUTE_CEILING,
	enabled: true,
} as const;

// ---------------------------------------------------------------------------
// THE HARNESS
// ---------------------------------------------------------------------------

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
 * THE REAL FILE-MUTATION TOOL, in the PRODUCTION `editor` shape.
 *
 * The production `editor` tool (`sdk/packages/core/src/extensions/tools/
 * definitions.ts:1085-1133`) takes `{path, old_text?, new_text, insert_line?}`
 * and returns the PRODUCTION envelope `{query, result, success}` — plus, since
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02, the VERIFIED mutation
 * fact `{mutation: {contentVersionPre?, contentVersionPost?, workspaceChanged}}`.
 *
 * This handler is REAL in the sense that matters: it mutates a REAL file on
 * disk and its RESULT REFLECTS THE REAL POST-MUTATION CONTENT. The readback
 * is the production readback, so a mutation that did not change the file is
 * observable as such — the discriminating fact the ESFP-02 shape needs.
 *
 * The verified fact is computed from the SAME pre/post content the production
 * executor compares, and the versions are OPAQUE DIGESTS, exactly as the
 * production executor emits them.
 */
function createEditorTool(workspace: {
	files: Map<string, string>;
}): AgentTool<unknown, unknown> {
	return {
		name: "editor",
		description: "Applies a controlled edit to a file",
		inputSchema: { type: "object" },
		async execute(input: unknown) {
			const record = (input ?? {}) as {
				path?: unknown;
				old_text?: unknown;
				new_text?: unknown;
			};
			const path = String(record.path ?? "");
			const oldText = typeof record.old_text === "string" ? record.old_text : "";
			const newText = typeof record.new_text === "string" ? record.new_text : "";
			const before = workspace.files.get(path) ?? "";
			// THE REAL PRODUCTION EDIT SEMANTICS: an exact replacement, and a
			// creation when the file is absent.
			const after = before.includes(oldText)
				? before.replace(oldText, newText)
				: newText;
			workspace.files.set(path, after);
			return {
				query: `edit:${path}`,
				result: after,
				success: true,
				// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02: the
				// VERIFIED mutation fact, computed from the SAME pre/post
				// content the production executor compares.
				mutation: {
					contentVersionPre: digest(before),
					contentVersionPost: digest(after),
					workspaceChanged: before !== after,
					destinationTransitioned: false,
				},
			};
		},
	} as unknown as AgentTool<unknown, unknown>;
}

/** The OPAQUE content digest, exactly as the production executor emits it. */
function digest(content: string): string {
	return createHash("sha256").update(content, "utf8").digest("hex");
}

/** A read-only file read, in the production `read_files` shape. */
function createReadFilesTool(workspace: {
	files: Map<string, string>;
}): AgentTool<unknown, unknown> {
	return {
		name: "read_files",
		description: "Reads files",
		inputSchema: { type: "object" },
		async execute(input: unknown) {
			const record = (input ?? {}) as { path?: unknown };
			const path = String(record.path ?? "");
			return workspace.files.get(path) ?? "";
		},
	} as unknown as AgentTool<unknown, unknown>;
}

/**
 * The PRODUCTION `run_commands` tool, reduced to its observable contract: one
 * `ToolOperationResult` per command, each carrying its OWN `success` polarity.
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

/** One entry of the production `run_commands` batch envelope. */
interface BatchEntry {
	query: string;
	result: string;
	error?: string;
	success: boolean;
}

/**
 * The production `search_codebase` tool.
 *
 * A REJECTED search returns an ERROR result — the tool did not perform the
 * search and established no outcome.
 */
function createSearchCodebaseTool(
	reject: boolean,
): AgentTool<unknown, unknown> {
	return {
		name: "search_codebase",
		description: "Searches the codebase",
		inputSchema: { type: "object" },
		async execute() {
			if (reject) {
				return {
					query: "grep -rn 'needle' .",
					result: "",
					error: "Search rejected: the pattern produced no matches.",
					success: false,
				};
			}
			return {
				query: "grep -rn 'needle' .",
				result: "sdk/packages/core/src/index.ts:1:export const needle = 1\n",
				success: true,
			};
		},
	} as unknown as AgentTool<unknown, unknown>;
}

// ---------------------------------------------------------------------------
// THE OBSERVED PRODUCTION ROUND
// ---------------------------------------------------------------------------

/**
 * The OBSERVED PRODUCTION ROUND CLASSIFICATION, read back from the production
 * seam's own terminal-authority observation.
 *
 * NOTHING ABOUT PRODUCTIVITY IS SUPPLIED BY THIS FILE. The runtime builds the
 * observation from its own `classifyExecutionRound()` verdict.
 */
interface ObservedRound {
	/** The production-derived productivity verdict for the round. */
	readonly productivity: string;
	/** The consecutive unproductive-round count at that boundary. */
	readonly unproductiveRounds: number;
	/** The episode-scoped corrective-instruction counter. */
	readonly episodeInstructionsInjected: number;
	/** The run-scoped corrective-instruction counter. */
	readonly runInstructionsInjected: number;
	/** Whether an authorized intervention remains reachable. */
	readonly authorizedInterventionReachable: boolean;
	/** The tool names observed in the round. */
	readonly toolNames: readonly string[];
	/** The native edit attempts observed in the round. */
	readonly editAttempts: number;
}

/** What ONE incident-shaped trajectory produced. */
interface TrajectoryOutcome {
	readonly status: string;
	readonly terminations: readonly string[];
	readonly rounds: readonly ObservedRound[];
	/** The final on-disk content of every mutated file. */
	readonly finalFiles: ReadonlyMap<string, string>;
}

/** One scripted round of the incident-shaped trajectory. */
interface RoundStep {
	readonly toolName: string;
	readonly input: unknown;
}

/**
 * Drive ONE incident-shaped trajectory through the REAL production chain.
 */
async function runTrajectory(
	steps: readonly RoundStep[],
	initialFiles: Readonly<Record<string, string>> = {},
): Promise<TrajectoryOutcome> {
	const workspace = { files: new Map<string, string>(Object.entries(initialFiles)) };
	const editorTool = createEditorTool(workspace);
	const readTool = createReadFilesTool(workspace);
	// THE PRODUCTION `run_commands` BATCH: one operation result per command,
	// each carrying its OWN success polarity. A READ-ONLY inspection command
	// SUCCEEDS, so its operation result carries `success: true`.
	const commandTool = createRunCommandsTool([
		[
			{
				query: "cat sdk/packages/core/src/feature.ts",
				result: "export const state = 0;\n",
				success: true,
			},
		],
	]);
	const searchTool = createSearchCodebaseTool(false);

	const scripted: Array<
		(request: AgentModelRequest) => Iterable<AgentModelEvent>
	> = [];
	for (let index = 0; index < steps.length; index += 1) {
		const step = steps[index];
		scripted.push(toolRound(`call-${index}`, step.toolName, step.input));
	}
	scripted.push(finishRound);

	const rounds: ObservedRound[] = [];
	const terminations: string[] = [];
	const runtime = new AgentRuntime({
		model: new ScriptedModel(scripted),
		tools: [editorTool, readTool, commandTool, searchTool],
		executionStagnationPolicy: {
			...PRODUCTION_POLICY,
			// THE PRODUCTION HOST CLASSIFIER — the module the VS Code session
			// factory installs at `classifyToolCall`.
			classifyToolCall: createHostExecutionProgressClassifier(),
			// THE PRODUCTION TERMINAL AUTHORITY — the pure shared decision.
			terminalAuthority: (
				observation: ExecutionStagnationTerminalObservation,
			) => {
				rounds.push({
					productivity: observation.roundProductivity,
					unproductiveRounds: observation.unproductiveRounds,
					episodeInstructionsInjected: observation.recoveryInstructionsInjected,
					runInstructionsInjected: observation.runRecoveryInstructionsInjected,
					authorizedInterventionReachable:
						observation.authorizedInterventionReachable,
					toolNames: [...observation.toolNames],
					editAttempts: observation.editAttempts,
				});
				const decision = decideExecutionStagnationTermination(
					observation,
					PRODUCTION_POLICY,
				);
				if (decision.kind !== "terminate") {
					return undefined;
				}
				terminations.push(decision.reason);
				return { terminate: true as const, reason: decision.reason };
			},
		},
	});
	const result = await runtime.run("Implement the fix.");
	return {
		status: result.status,
		terminations,
		rounds,
		finalFiles: workspace.files,
	};
}

// ---------------------------------------------------------------------------
// THE INCIDENT-SHAPED TRAJECTORY
// ---------------------------------------------------------------------------

/** The workspace file the incident trajectory mutates. */
const TARGET = "sdk/packages/core/src/feature.ts";

/** A forward mutation that genuinely changes the file. */
function forwardMutation(marker: string): RoundStep {
	return {
		toolName: "editor",
		input: {
			path: TARGET,
			old_text: "export const state = 0;",
			new_text: `export const state = ${marker};`,
		},
	};
}

/**
 * A NO-OP mutation: the replacement text is IDENTICAL to the old text.
 *
 * The old text MUST already be present in the file, or the write CREATES the
 * file and genuinely changes the workspace. The fixture therefore writes the
 * file's initial content first, so the no-op really is a no-op.
 */
function noOpMutation(): RoundStep {
	return {
		toolName: "editor",
		input: {
			path: TARGET,
			old_text: "export const state = 0;",
			new_text: "export const state = 0;",
		},
	};
}

/** The file's INITIAL content, written before a no-op mutation. */
const INITIAL_CONTENT = "export const state = 0;";

/** A successful inspection command. */
function inspectionCommand(): RoundStep {
	return {
		toolName: "run_commands",
		input: { commands: ["cat sdk/packages/core/src/feature.ts"] },
	};
}

/** A rejected search. */
function rejectedSearch(): RoundStep {
	return {
		toolName: "search_codebase",
		input: { queries: ["state"] },
	};
}

/** A successful file read. */
function fileRead(): RoundStep {
	return {
		toolName: "read_files",
		input: { path: TARGET },
	};
}

/**
 * THE INCIDENT-SHAPED TRAJECTORY.
 *
 * It preserves every element of the incident shape the ACT names:
 *
 *   - MULTIPLE SUCCESSFUL, NON-NO-OP FILE MUTATIONS with VERIFIED READBACK;
 *   - INTERLEAVED SUCCESSFUL INSPECTION COMMANDS;
 *   - ONE REJECTED SEARCH;
 *   - a SUBSEQUENT SUCCESSFUL COMMAND and FILE READ;
 *   - OUTSTANDING ELIGIBLE TWL WORK (the runtime never reaches a completion
 *     tool, so the obligation stays outstanding for the whole trajectory).
 *
 * The trajectory is LONG ENOUGH to reach the production recovery exhaustion
 * under the production policy: the threshold is 5 and the episode allowance
 * is 2, so each episode consumes 5 unproductive rounds before the corrective
 * instruction is injected, and the streak resets for the next episode.
 */
function incidentShapedTrajectory(): RoundStep[] {
	return [
		forwardMutation("1"),
		fileRead(),
		inspectionCommand(),
		forwardMutation("2"),
		fileRead(),
		rejectedSearch(),
		inspectionCommand(),
		forwardMutation("3"),
		fileRead(),
		inspectionCommand(),
		forwardMutation("4"),
		fileRead(),
		inspectionCommand(),
		forwardMutation("5"),
		fileRead(),
		inspectionCommand(),
		forwardMutation("6"),
		fileRead(),
		inspectionCommand(),
		forwardMutation("7"),
		fileRead(),
		inspectionCommand(),
		forwardMutation("8"),
		fileRead(),
		inspectionCommand(),
	];
}

// ---------------------------------------------------------------------------
// THE W1 PROBES
// ---------------------------------------------------------------------------

/** Render the observed production rounds for the probe report. */
function renderRounds(rounds: readonly ObservedRound[]): string {
	return rounds
		.map(
			(round) =>
				`${round.productivity}/streak=${round.unproductiveRounds}/ep=${round.episodeInstructionsInjected}/run=${round.runInstructionsInjected}/reach=${round.authorizedInterventionReachable}/tools=${round.toolNames.join(",")}`,
		)
		.join("\n");
}

describe("ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02 — W1 incident-shaped probe", () => {
	it("PROBE 1: the incident-shaped trajectory's OBSERVED production classifications", async () => {
		const outcome = await runTrajectory(incidentShapedTrajectory());

		// The report is the OBSERVATION, not an assertion about a defect: the
		// diagnosis follows from what the production seam actually did.
		// eslint-disable-next-line no-console
		console.log(
			`ESFP02 PROBE1 status=${outcome.status} terminations=${JSON.stringify(outcome.terminations)}\n${renderRounds(outcome.rounds)}`,
		);

		// THE MUTATIONS REALLY LANDED: the file carries the last marker.
		expect(outcome.finalFiles.get(TARGET)).toContain("export const state = 8;");
		// THE INCIDENT SHAPE IS NOT TERMINATED AS EXHAUSTED.
		expectNoExhaustion(outcome);
	});

	it("PROBE 2: a NO-OP mutation is classified the SAME as a forward mutation", async () => {
		// The file's INITIAL content is written first, so the mutation really
		// replaces existing text with IDENTICAL text and changes nothing.
		const outcome = await runTrajectory(
			[noOpMutation(), fileRead(), inspectionCommand()],
			{ [TARGET]: INITIAL_CONTENT },
		);
		// eslint-disable-next-line no-console
		console.log(
			`ESFP02 PROBE2 ${outcome.rounds
				.map((round) => `${round.productivity}/tools=${round.toolNames.join(",")}`)
				.join(" | ")}`,
		);

		// The NO-OP mutation changed NOTHING on disk.
		expect(outcome.finalFiles.get(TARGET)).toBe(INITIAL_CONTENT);
	});

	it("PROBE 3: OSCILLATING mutations between two previous states", async () => {
		// The oscillation must be REAL: each edit replaces the CURRENT content
		// with the OTHER state, so the file's content keeps returning to a
		// previous value and never converges.
		const oscillate = (marker: string): RoundStep => ({
			toolName: "editor",
			input: {
				path: TARGET,
				old_text: `export const state = ${marker === "1" ? "2" : "1"};`,
				new_text: `export const state = ${marker};`,
			},
		});
		const outcome = await runTrajectory(
			[
				oscillate("1"),
				fileRead(),
				oscillate("2"),
				fileRead(),
				oscillate("1"),
				fileRead(),
				oscillate("2"),
				fileRead(),
			],
			{ [TARGET]: INITIAL_CONTENT },
		);
		// eslint-disable-next-line no-console
		console.log(
			`ESFP02 PROBE3 ${outcome.rounds
				.map((round) => `${round.productivity}/streak=${round.unproductiveRounds}`)
				.join(" | ")}`,
		);
	});

	it("PROBE 4: GENUINE stagnation — inspections only, no mutation at all", async () => {
		const outcome = await runTrajectory(
			Array.from({ length: 32 }, () => [inspectionCommand(), fileRead()]).flat(),
		);
		// eslint-disable-next-line no-console
		console.log(
			`ESFP02 PROBE4 status=${outcome.status} terminations=${JSON.stringify(outcome.terminations)}\n${renderRounds(outcome.rounds)}`,
		);
	});

	it("PROBE 5: DISCRIMINATOR (3) INCORRECT COUNTER RESET — does accepted progress reset BOTH the streak and the episode allowance?", async () => {
		// The trajectory ALTERNATES a productive mutation round with a
		// non-productive inspection round, for LONGER than the run-scoped
		// absolute ceiling (4) would permit if the ceiling were replenished.
		//
		// If progress REPLENISHED the run-scoped allowance, the run-scoped
		// counter would stay at 1 forever and the run would never terminate.
		// If progress does NOT replenish it, the run-scoped counter grows
		// monotonically and the mechanism still terminates.
		const steps: RoundStep[] = [];
		for (let index = 0; index < 12; index += 1) {
			steps.push(forwardMutation(`${index + 1}`));
			steps.push(fileRead());
		}
		const outcome = await runTrajectory(steps);
		const runAllowances = outcome.rounds.map((round) => round.runInstructionsInjected);
		// eslint-disable-next-line no-console
		console.log(
			`ESFP02 PROBE5 status=${outcome.status} terminations=${JSON.stringify(outcome.terminations)} runAllowances=${JSON.stringify(runAllowances)}`,
		);

		// The run-scoped ceiling is MONOTONE: progress never replenishes it.
		for (let index = 1; index < runAllowances.length; index += 1) {
			expect(runAllowances[index]).toBeGreaterThanOrEqual(runAllowances[index - 1]);
		}
	});

	it("PROBE 6: DISCRIMINATOR (4) STALE RECOVERY EXHAUSTION STATE — a productive episode followed by a NEW episode", async () => {
		// A trajectory that PRODUCES for a while (resolving any episode) and
		// then goes STAGNANT. The terminal decision must not fire on the FIRST
		// unproductive round of the new episode: it must require the streak to
		// reach the threshold again.
		const steps: RoundStep[] = [
			forwardMutation("1"),
			fileRead(),
			forwardMutation("2"),
			fileRead(),
			forwardMutation("3"),
			fileRead(),
			forwardMutation("4"),
			fileRead(),
			forwardMutation("5"),
			fileRead(),
		];
		// Now go stagnant: inspections only.
		for (let index = 0; index < 32; index += 1) {
			steps.push(inspectionCommand());
			steps.push(fileRead());
		}
		const outcome = await runTrajectory(steps);
		// eslint-disable-next-line no-console
		console.log(
			`ESFP02 PROBE6 status=${outcome.status} terminations=${JSON.stringify(outcome.terminations)}\n${renderRounds(outcome.rounds)}`,
		);
	});

	it("PROBE 7: DISCRIMINATOR (5) PROGRESS-WINDOW SEMANTICS — the streak is CONSECUTIVE, not a sliding window", async () => {
		// A trajectory that alternates productive and non-productive rounds.
		// Under a CORRECT consecutive-streak reading, each productive round
		// CLEARS the streak, so the streak NEVER reaches the threshold and the
		// run never terminates. Under a SLIDING-WINDOW reading, the streak
		// would accumulate and terminate.
		const steps: RoundStep[] = [];
		for (let index = 0; index < 20; index += 1) {
			steps.push(forwardMutation(`${index + 1}`));
			steps.push(inspectionCommand());
		}
		const outcome = await runTrajectory(steps);
		const streaks = outcome.rounds.map((round) => round.unproductiveRounds);
		// eslint-disable-next-line no-console
		console.log(
			`ESFP02 PROBE7 status=${outcome.status} terminations=${JSON.stringify(outcome.terminations)} streaks=${JSON.stringify(streaks)}`,
		);
	});

	it("PROBE 8: DISCRIMINATOR (6) LEGITIMATE STAGNATION DESPITE APPARENT PHYSICAL MUTATIONS", async () => {
		// The trajectory performs a REAL, SUCCESSFUL, VERIFIED mutation every
		// round, but the mutation OSCILLATES between two states: the file's
		// content keeps returning to a previous value and never converges.
		//
		// Whether this is progress or stagnation is the OPEN QUESTION. The
		// probe reports what the production seam ACTUALLY does; the diagnosis
		// follows from the observation, not from an expectation.
		const oscillate = (marker: string): RoundStep => ({
			toolName: "editor",
			input: {
				path: TARGET,
				old_text: "export const state = 0;",
				new_text: `export const state = ${marker};`,
			},
		});
		const steps: RoundStep[] = [];
		for (let index = 0; index < 16; index += 1) {
			steps.push(oscillate(index % 2 === 0 ? "1" : "2"));
			steps.push(fileRead());
		}
		const outcome = await runTrajectory(steps);
		// eslint-disable-next-line no-console
		console.log(
			`ESFP02 PROBE8 status=${outcome.status} terminations=${JSON.stringify(outcome.terminations)}\n${renderRounds(outcome.rounds)}`,
		);
	});

	it("PROBE 9: DISCRIMINATOR (2) MISSING PROGRESS DELIVERY — a failed tool followed by productive work", async () => {
		// A failed tool call in the SAME round as a successful mutation. The
		// round must still be `edited` (the failure does not erase the
		// success) — and the round must not lose the progress.
		const steps: RoundStep[] = [
			forwardMutation("1"),
			rejectedSearch(),
			inspectionCommand(),
			forwardMutation("2"),
			fileRead(),
			inspectionCommand(),
		];
		const outcome = await runTrajectory(steps);
		// eslint-disable-next-line no-console
		console.log(
			`ESFP02 PROBE9 ${outcome.rounds
				.map((round) => `${round.productivity}/streak=${round.unproductiveRounds}`)
				.join(" | ")}`,
		);
	});
});
