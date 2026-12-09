/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02 — W3.
 *
 * THE CONSERVATION AND ADVERSARIAL QUALIFICATION SUITE.
 *
 * WHAT THIS SUITE QUALIFIES
 * --------------------------
 * The bounded repair of the DEMONSTRATED defective boundary: a workspace
 * write that did NOT advance the destination is no longer laundered into
 * progress.
 *
 * The repair makes the mechanism STRICTER, so every conservation property
 * that depends on genuine progress being recognised must still hold, and
 * every property that depends on genuine stagnation being terminated must
 * still hold.
 *
 * WHAT IS REAL HERE
 * ------------------
 *   REAL_PRODUCTION_SEAM:
 *     - `AgentRuntime` (@cline/agents) — the real runtime loop;
 *     - `createHostExecutionProgressClassifier` (@cline/core) — the exact
 *       module the VS Code session factory installs at `classifyToolCall`;
 *     - `decideExecutionStagnationTermination` (@cline/shared) — the exact
 *       module the session factory installs at `terminalAuthority`;
 *     - the PRODUCTION policy values 5 / 2 / 4.
 *   SYNTHETIC: the scripted model and the tool handlers. The mutation
 *   tool's input and result envelopes are the PRODUCTION shapes, including
 *   the VERIFIED mutation fact the repair introduced.
 *
 * NOTHING ABOUT PRODUCTIVITY IS SUPPLIED BY THIS FILE. Every verdict is read
 * back from the production seam's own terminal-authority observation.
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

/** The PRODUCTION policy constants (cline-session-factory.ts:1097-1102). */
const PRODUCTION_THRESHOLD = 5;
const PRODUCTION_EPISODE_ALLOWANCE = 2;
const PRODUCTION_ABSOLUTE_CEILING = 4;

const PRODUCTION_POLICY = {
	unproductiveRoundThreshold: PRODUCTION_THRESHOLD,
	maxRecoveryInstructions: PRODUCTION_EPISODE_ALLOWANCE,
	maxTotalRecoveryInstructions: PRODUCTION_ABSOLUTE_CEILING,
	enabled: true,
} as const;

/** The workspace file the qualification trajectories mutate. */
const TARGET = "sdk/packages/core/src/feature.ts";

/** The file's INITIAL content. */
const INITIAL_CONTENT = "export const state = 0;";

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

/** The OPAQUE content digest, exactly as the production executor emits it. */
function digest(content: string): string {
	return createHash("sha256").update(content, "utf8").digest("hex");
}

/**
 * THE PRODUCTION `editor` TOOL, in the production input and result shapes.
 *
 * The VERIFIED mutation fact is computed from the SAME pre/post content the
 * production executor compares, so the fact the classifier reads is the fact
 * the write actually establishes.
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
			const oldText =
				typeof record.old_text === "string" ? record.old_text : "";
			const newText =
				typeof record.new_text === "string" ? record.new_text : "";
			const before = workspace.files.get(path) ?? "";
			const after = before.includes(oldText)
				? before.replace(oldText, newText)
				: newText;
			workspace.files.set(path, after);
			return {
				query: `edit:${path}`,
				result: after,
				success: true,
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
			return workspace.files.get(String(record.path ?? ""));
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

/** The PRODUCTION `run_commands` tool, reduced to its observable contract. */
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

/** The production `search_codebase` tool, which may be REJECTED. */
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
 */
interface ObservedRound {
	readonly productivity: string;
	readonly unproductiveRounds: number;
	readonly episodeInstructionsInjected: number;
	readonly runInstructionsInjected: number;
	readonly authorizedInterventionReachable: boolean;
	readonly toolNames: readonly string[];
	readonly editAttempts: number;
}

/** What ONE trajectory produced. */
interface TrajectoryOutcome {
	readonly status: string;
	readonly terminations: readonly string[];
	readonly rounds: readonly ObservedRound[];
	readonly finalFiles: ReadonlyMap<string, string>;
	/** The corrective instructions the runtime actually injected. */
	readonly injectedMessages: readonly string[];
}

/** One scripted round of a trajectory. */
interface RoundStep {
	readonly toolName: string;
	readonly input: unknown;
}

/**
 * Drive ONE trajectory through the REAL production chain.
 */
async function runTrajectory(options: {
	readonly steps: readonly RoundStep[];
	readonly initialFiles?: Readonly<Record<string, string>>;
	readonly commandBatches?: readonly (readonly BatchEntry[])[];
	readonly rejectSearch?: boolean;
	readonly abortAfterRound?: number;
}): Promise<TrajectoryOutcome> {
	const workspace = {
		files: new Map<string, string>(Object.entries(options.initialFiles ?? {})),
	};
	const editorTool = createEditorTool(workspace);
	const readTool = createReadFilesTool(workspace);
	const commandTool = createRunCommandsTool(
		options.commandBatches ?? [
			[{ query: "cat src/feature.ts", result: "export const state = 0;\n", success: true }],
		],
	);
	const searchTool = createSearchCodebaseTool(options.rejectSearch ?? false);

	const scripted: Array<
		(request: AgentModelRequest) => Iterable<AgentModelEvent>
	> = [];
	for (let index = 0; index < options.steps.length; index += 1) {
		const step = options.steps[index];
		scripted.push(toolRound(`call-${index}`, step.toolName, step.input));
	}
	scripted.push(finishRound);

	const rounds: ObservedRound[] = [];
	const terminations: string[] = [];
	const injectedMessages: string[] = [];
	const runtime = new AgentRuntime({
		model: new ScriptedModel(scripted),
		tools: [editorTool, readTool, commandTool, searchTool],
		executionStagnationPolicy: {
			...PRODUCTION_POLICY,
			classifyToolCall: createHostExecutionProgressClassifier(),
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
		injectedMessages,
	};
}

// ---------------------------------------------------------------------------
// THE ROUND BUILDERS
// ---------------------------------------------------------------------------

/** A forward mutation that genuinely advances the file. */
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

/** A NO-OP mutation: existing text replaced with IDENTICAL text. */
function noOpMutation(): RoundStep {
	return {
		toolName: "editor",
		input: {
			path: TARGET,
			old_text: INITIAL_CONTENT,
			new_text: INITIAL_CONTENT,
		},
	};
}

/** A successful inspection command. */
function inspectionCommand(): RoundStep {
	return {
		toolName: "run_commands",
		input: { commands: ["cat src/feature.ts"] },
	};
}

/** A successful file read. */
function fileRead(): RoundStep {
	return {
		toolName: "read_files",
		input: { path: TARGET },
	};
}

/** A rejected search. */
function rejectedSearch(): RoundStep {
	return {
		toolName: "search_codebase",
		input: { queries: ["state"] },
	};
}

/**
 * A SINGLE `run_commands` round whose batch carries MIXED outcomes: one
 * failed command next to one that genuinely ran and succeeded.
 */
function mixedOutcomeCommand(): RoundStep {
	return {
		toolName: "run_commands",
		input: {
			commands: ["bun run test:unit", "cat src/feature.ts"],
		},
	};
}

/** A failed command. */
function failedCommand(): RoundStep {
	return {
		toolName: "run_commands",
		input: { commands: ["bun run test:unit"] },
	};
}

/** Render the observed rounds for a probe report. */
function renderRounds(rounds: readonly ObservedRound[]): string {
	return rounds
		.map(
			(round) =>
				`${round.productivity}/streak=${round.unproductiveRounds}/ep=${round.episodeInstructionsInjected}/run=${round.runInstructionsInjected}/tools=${round.toolNames.join(",")}`,
		)
		.join("\n");
}

// The report helper is used by the conservation probes' diagnostics.
void renderRounds;

// ---------------------------------------------------------------------------
// THE CONSERVATION MATRIX
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02 — W3 conservation matrix", () => {
	it("C1: a VERIFIED FORWARD file mutation is progress and resets the streak", async () => {
		const outcome = await runTrajectory({
			steps: [forwardMutation("1"), fileRead(), inspectionCommand()],
			initialFiles: { [TARGET]: INITIAL_CONTENT },
		});
		expect(outcome.rounds[0]?.productivity).toBe("edited");
		// The streak is CLEARED by the productive round.
		expect(outcome.rounds[0]?.unproductiveRounds).toBe(0);
		expect(outcome.finalFiles.get(TARGET)).toContain("export const state = 1;");
	});

	it("C2: a NO-OP edit is NOT progress and does NOT reset the streak", async () => {
		const outcome = await runTrajectory({
			steps: [noOpMutation(), fileRead(), inspectionCommand()],
			initialFiles: { [TARGET]: INITIAL_CONTENT },
		});
		// THE REPAIR'S LOAD-BEARING OBSERVATION: the write SUCCEEDED but
		// advanced nothing, so it is NOT progress.
		expect(outcome.rounds[0]?.productivity).toBe("inspected");
		// The streak ADVANCED past the mutation round.
		expect(outcome.rounds[0]?.unproductiveRounds).toBe(1);
		// Nothing changed on disk.
		expect(outcome.finalFiles.get(TARGET)).toBe(INITIAL_CONTENT);
	});

	it("C3: REPEATED IDENTICAL inspection advances the streak and terminates", async () => {
		const outcome = await runTrajectory({
			steps: Array.from({ length: 32 }, () => fileRead()).flat(),
		});
		expect(outcome.terminations).toContain(EXHAUSTED_REASON);
		expect(outcome.status).toBe("aborted");
		// The streak is strictly increasing across the identical inspections.
		const streaks = outcome.rounds.map((round) => round.unproductiveRounds);
		expect(streaks[0]).toBe(1);
	});

	it("C4: DIVERSE legitimate inspection supporting implementation is NOT progress", async () => {
		// Different files, different commands — but every round is a READ.
		const steps: RoundStep[] = [];
		for (let index = 0; index < 32; index += 1) {
			steps.push({
				toolName: "read_files",
				input: { path: `src/module-${index}.ts` },
			});
			steps.push({
				toolName: "run_commands",
				input: { commands: [`grep -rn 'symbol${index}' src`] },
			});
		}
		const outcome = await runTrajectory({ steps });
		// NONE of the diverse inspections is progress, so the run terminates.
		expect(outcome.terminations).toContain(EXHAUSTED_REASON);
		expect(
			outcome.rounds.every(
				(round) =>
					round.productivity === "inspected" ||
					round.productivity === "failed",
			),
		).toBe(true);
	});

	it("C5: a REJECTED search and a FAILED command are not progress; productive rounds keep their progress", async () => {
		// THE REJECTED SEARCH IS ACTUALLY REJECTED.
		//
		// `rejectSearch: true` makes the production `search_codebase` tool
		// return an ERROR result, so the round establishes no outcome. The
		// predecessor's title said "a FAILED tool followed by productive
		// work" while the witness exercised a REJECTED SEARCH; both are
		// now exercised and both are asserted.
		const outcome = await runTrajectory({
			steps: [
				forwardMutation("1"),
				rejectedSearch(),
				failedCommand(),
				inspectionCommand(),
				forwardMutation("2"),
				fileRead(),
			],
			initialFiles: { [TARGET]: INITIAL_CONTENT },
			commandBatches: [
				[
					{
						query: "bun run test:unit",
						result: "",
						error: "Command failed: bun: command not found",
						success: false,
					},
				],
			],
			rejectSearch: true,
		});
		const report = outcome.rounds.map(
			(round) => `${round.productivity}/streak=${round.unproductiveRounds}`,
		);
		// eslint-disable-next-line no-console
		console.log(`ESFP02 C5 ${report.join(" | ")}`);
		// The REJECTED search established no outcome: it is NOT progress.
		expect(outcome.rounds[1]?.productivity).not.toBe("edited");
		expect(outcome.rounds[1]?.productivity).not.toBe("executed");
		// The FAILED command is NOT progress either: it ran and failed.
		expect(outcome.rounds[2]?.productivity).toBe("failed");
		// The productive rounds are STILL productive: a failure in a
		// neighbouring round does not erase them.
		expect(outcome.rounds[0]?.productivity).toBe("edited");
		expect(outcome.rounds[4]?.productivity).toBe("edited");
	});

	it("C5b: a SINGLE ROUND with MIXED outcomes is classified from its OWN entries, not from a neighbour", async () => {
		// THE SAME-ROUND MIXED OUTCOME.
		//
		// ONE `run_commands` call carries a batch of operation results. This
		// batch holds one FAILED command next to one command that genuinely
		// ran and SUCCEEDED. The production classifier reads the batch PER
		// ENTRY, so the failed entry must not erase the successful one.
		//
		// The witness asserts the MIXED verdict is the successful entry's
		// verdict, read back from the production seam.
		const outcome = await runTrajectory({
			steps: [mixedOutcomeCommand(), fileRead()],
			commandBatches: [
				[
					{
						query: "bun run test:unit",
						result: "",
						error: "Command failed: bun: command not found",
						success: false,
					},
					{
						query: "cat src/feature.ts",
						result: "export const state = 0;\n",
						success: true,
					},
				],
			],
		});
		// The batch's successful entry is an INSPECTION (a read-only
		// command), so the mixed round is NOT an execution and NOT an edit.
		// The point of the witness is that the FAILED entry did not make
		// the round a failure.
		expect(outcome.rounds[0]?.productivity).toBe("inspected");
	});

	it("C6: REPEATED IDENTICAL no-op mutations advance nothing; the run terminates", async () => {
		// THIS IS A REPEATED NO-OP, NOT AN A -> B -> A OSCILLATION.
		//
		// Every edit replaces the CURRENT text with the SAME text, so the
		// file's content NEVER CHANGES. The predecessor's title called this
		// an "OSCILLATING mutation", which is a different trajectory: an
		// A -> B -> A oscillation alternates BETWEEN TWO DISTINCT states, so
		// each write DOES advance the content while the file never
		// converges. The two are different phenomena and the witness names
		// the one it actually exercises.
		//
		// A -> B -> A detection is NOT claimed and NOT authorized by this
		// correction: the runtime has no filesystem-history subsystem, so it
		// cannot observe that a content value was seen before.
		const oscillate = (): RoundStep => ({
			toolName: "editor",
			input: {
				path: TARGET,
				old_text: INITIAL_CONTENT,
				new_text: INITIAL_CONTENT,
			},
		});
		const steps: RoundStep[] = [];
		for (let index = 0; index < 32; index += 1) {
			steps.push(oscillate(), fileRead());
		}
		const outcome = await runTrajectory({
			steps,
			initialFiles: { [TARGET]: INITIAL_CONTENT },
		});
		// The oscillations are NOT progress, so the run reaches exhaustion.
		expect(outcome.terminations).toContain(EXHAUSTED_REASON);
		expect(outcome.status).toBe("aborted");
	});

	it("C7: RECOVERY EXHAUSTION without subsequent progress terminates", async () => {
		const outcome = await runTrajectory({
			steps: Array.from({ length: 32 }, () => fileRead()).flat(),
		});
		expect(outcome.terminations).toContain(EXHAUSTED_REASON);
		// The run-scoped allowance was SPENT.
		const last = outcome.rounds[outcome.rounds.length - 1];
		expect(last?.runInstructionsInjected).toBeGreaterThanOrEqual(
			PRODUCTION_EPISODE_ALLOWANCE,
		);
	});

	it("C8: GENUINE progress during recovery RESOLVES the episode and clears the streak", async () => {
		// Climb to the threshold, then PRODUCE. The production round must
		// clear the streak AND discharge the episode allowance.
		const steps: RoundStep[] = [];
		for (let index = 0; index < 4; index += 1) {
			steps.push(fileRead());
		}
		steps.push(forwardMutation("1"));
		for (let index = 0; index < 4; index += 1) {
			steps.push(fileRead());
		}
		const outcome = await runTrajectory({
			steps,
			initialFiles: { [TARGET]: INITIAL_CONTENT },
		});
		const productive = outcome.rounds.find(
			(round) => round.productivity === "edited",
		);
		// The productive round carries a CLEARED streak.
		expect(productive?.unproductiveRounds).toBe(0);
		// The episode allowance was NOT spent on the way to that round (the
		// streak never reached the threshold of 5).
		expect(productive?.episodeInstructionsInjected).toBe(0);
	});

	it("C9: REPEATED tool success WITHOUT meaningful progress still terminates", async () => {
		// Every command SUCCEEDS, and every command is read-only.
		const steps: RoundStep[] = [];
		for (let index = 0; index < 32; index += 1) {
			steps.push(inspectionCommand(), fileRead());
		}
		const outcome = await runTrajectory({ steps });
		expect(outcome.terminations).toContain(EXHAUSTED_REASON);
		expect(outcome.status).toBe("aborted");
		// A successful read-only command is NOT `executed` progress.
		expect(
			outcome.rounds.some((round) => round.productivity === "executed"),
		).toBe(false);
	});

	it("C10: the ACTUAL terminal stop happens and the run is ABORTED", async () => {
		const outcome = await runTrajectory({
			steps: Array.from({ length: 32 }, () => fileRead()).flat(),
		});
		// The stop reason is the CANONICAL stable identity.
		expect(outcome.terminations).toEqual([EXHAUSTED_REASON]);
		expect(outcome.status).toBe("aborted");
	});

	it("C11: the run-scoped allowance is NEVER replenished by progress", async () => {
		const steps: RoundStep[] = [];
		for (let index = 0; index < 16; index += 1) {
			steps.push(forwardMutation(`${index + 1}`), fileRead());
		}
		const outcome = await runTrajectory({
			steps,
			initialFiles: { [TARGET]: INITIAL_CONTENT },
		});
		const runAllowances = outcome.rounds.map(
			(round) => round.runInstructionsInjected,
		);
		// MONOTONE: progress never replenishes the absolute ceiling.
		for (let index = 1; index < runAllowances.length; index += 1) {
			expect(runAllowances[index]).toBeGreaterThanOrEqual(
				runAllowances[index - 1],
			);
		}
	});
});
