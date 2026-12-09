/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 (SEP-01) - W2.
 *
 * THE SEP-01 INCIDENT, AT THE REAL PRODUCTION SEAM.
 *
 * THE INCIDENT
 * ------------
 * `manual-incident-mxg6mwql-1-f0chp4`, run `run_ipnZHkmf`, epoch 4, runtime
 * `4.1.26-72ead6a95` (source `72ead6a9599a42f4140f72d8c2cf030fd32a1b60`),
 * provider `minimax`, model `MiniMax-M3`, abort observation with
 * `abortOrigin: "runtime_controlled_stop"`, `stopAuthority:
 * "terminal_authority"`, `stopReason: "execution_stagnation_recovery_exhausted"`.
 *
 * The bundle digest is VERIFIED against the ACT header:
 * `b08d7de200834241524d4586a3e9f1b1ac1bebf9c3693f1540f55c08c7b2bc02`.
 *
 * WHAT IS DISTINCT ABOUT THIS SHAPE
 * ---------------------------------
 * The predecessor incident shapes (ESFP-01, ESFP-02) both carried FILE
 * MUTATIONS. This one does NOT: the captured trajectory is PURE
 * RECONNAISSANCE.
 *
 * The recovered trajectory (31 tool calls, 19 model requests, ALL 31 argument
 * fingerprints DISTINCT, 29 successful and 2 errored, ZERO identical-fingerprint
 * repetitions) is:
 *
 *     command ERROR | other ERROR | other ok | other ok | command ok |
 *     search ok | read ok | other ok | read ok | search ok | other ok |
 *     read ok | search ok | read ok | search ok | read ok | search ok |
 *     other ok | read ok | search ok | other ok | other ok | read ok |
 *     search ok | read ok | search ok | command ok | read ok | command ok |
 *     search ok | other ok
 *
 * The abort record's OWN decision facts were:
 *
 *     stagnationUnproductiveRounds: 5
 *     stagnationEpisodeInstructionsInjected: 2
 *     stagnationRunInstructionsInjected: 2
 *     stagnationLastRoundProductivity: "inspected"
 *     stagnationAuthorizedInterventionReachable: false
 *
 * So the runtime had classified its LAST round `inspected` and had exhausted
 * BOTH the episode allowance (2) and the run ceiling (2 of 4) at the decision
 * boundary.
 *
 * WHAT IS REAL HERE
 * ------------------
 *   REAL_PRODUCTION_SEAM:
 *     - `AgentRuntime` (@cline/agents) - the real runtime loop;
 *     - `createHostExecutionProgressClassifier` (@cline/core) - the exact
 *       module the VS Code session factory installs at `classifyToolCall`;
 *     - `decideExecutionStagnationTermination` (@cline/shared) - the exact
 *       module the session factory installs at `terminalAuthority`;
 *     - the PRODUCTION policy values (5 / 2 / 4), read from
 *       `PRODUCTION_EXECUTION_STAGNATION_POLICY`.
 *   SYNTHETIC:
 *     - the scripted model transport, and the tool handlers. The tool INPUT
 *       and RESULT envelopes are the PRODUCTION shapes.
 *
 * NOTHING ABOUT PRODUCTIVITY IS SUPPLIED BY THIS FILE. Every verdict is read
 * back from the production seam's own terminal-authority observation, which the
 * runtime builds from its own `classifyExecutionRound()`.
 *
 * WHAT THE TRACE DOES NOT SAY
 * ---------------------------
 * The capture holds NO tool ARGUMENTS (only fingerprints) and NO tool OUTPUT
 * CONTENT (only sizes), so the CLASSIFICATION of the four `run_commands` calls
 * is `UNAVAILABLE_FROM_TRACE`: a `git log` is an inspection and a `bun test`
 * is an execution, and the bundle cannot distinguish them. The witness therefore
 * explores BOTH readings rather than asserting one.
 *
 * WHAT THIS FILE DOES NOT CLAIM
 * -----------------------------
 * This file is a PROBE. It establishes what the production seam DOES with the
 * incident shape. It does not assert a defect until the observed production
 * behaviour establishes one.
 */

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
import {
	createHostExecutionProgressClassifier,
	digestObservationForWitness,
} from "./execution-progress-classifier";

/** The STABLE stop reason the exhausted-recovery authority reports. */
const EXHAUSTED_REASON = "execution_stagnation_recovery_exhausted";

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
 * A read-only file read, in the production `read_files` shape.
 *
 * The production `read_files` tool returns the file's CONTENT. The content is
 * a CLASSIFICATION IRRELEVANT payload: the read is an inspection because of
 * the tool's SHAPE, and the classifier never reads the content.
 */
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
			return {
				query: `read:${path}`,
				result: workspace.files.get(path) ?? "",
				success: true,
				// SEP-01: the VERIFIED observation fact, exactly as the
				// production read tool reports it.
				observation: {
					observationId: digestObservationForWitness(
						workspace.files.get(path) ?? "",
					),
				},
			};
		},
	} as unknown as AgentTool<unknown, unknown>;
}

/**
 * A successful code search, in the production `search_codebase` shape.
 *
 * The production tool returns a `{query, result, success}` envelope.
 */
function createSearchCodebaseTool(): AgentTool<unknown, unknown> {
	return {
		name: "search_codebase",
		description: "Searches the codebase",
		inputSchema: { type: "object" },
		async execute(input: unknown) {
			const record = (input ?? {}) as { queries?: unknown };
			const queries = Array.isArray(record.queries)
				? record.queries.map(String)
				: [String(record.queries ?? "needle")];
			// The PRODUCTION search tool's result depends on the QUERY and
			// the TREE - never on the call. The same query therefore yields
			// the SAME observation, which is exactly what the genuine-loop
			// ARM needs.
			const result = queries
				.map(() => `sdk/packages/core/src/index.ts:1:export const needle = 1\n`)
				.join("");
			return {
				query: queries.join(" "),
				result,
				success: true,
				// SEP-01: the VERIFIED observation fact, exactly as the
				// production search tool reports it.
				observation: {
					observationId: digestObservationForWitness(result),
				},
			};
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
 * A generic "other" host tool, in the production envelope shape.
 *
 * The captured incident trajectory's `other` calls are opaque to the
 * classifier - the host classifier does not speak for them, so they fall to
 * the runtime's structural fallback.
 */
function createOtherTool(): AgentTool<unknown, unknown> {
	return {
		name: "task_work_ledger",
		description: "The work ledger",
		inputSchema: { type: "object" },
		async execute(input: unknown) {
			const record = (input ?? {}) as { operation?: unknown };
			// A READ-ONLY ledger inspection: the host classifier reports this
			// as `inspected` (a committed advance would be `executed`).
			return {
				ok: true,
				disposition: "committed",
				effect: { kind: "persist_snapshot" },
				operation: String(record.operation ?? "inspect"),
				projection: { verifiedCount: 0, attestedCount: 0 },
				settlementBefore: { verifiedCount: 0, attestedCount: 0 },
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
	/** How many model requests the run actually issued. */
	readonly modelRequestCount: number;
}

/** One scripted round of the incident-shaped trajectory. */
interface RoundStep {
	readonly toolName: string;
	readonly input: unknown;
}

/**
 * The workspace files the recon reads.
 *
 * Each path holds DIFFERENT content, so each read really does produce NEW,
 * independently verifiable information about the source tree. That is what
 * makes the recon MEANINGFUL rather than a relabelled arbitrary read
 * sequence.
 */
const RECON_FILES: readonly string[] = [
	"sdk/packages/agents/src/agent-runtime.ts",
	"sdk/packages/shared/src/agents/execution-stagnation.ts",
	"sdk/packages/core/src/extensions/tools/execution-progress-classifier.ts",
	"apps/vscode/src/sdk/cline-session-factory.ts",
	"sdk/packages/agents/src/agent-runtime.execution-stagnation.ts",
	"sdk/packages/shared/src/agents/execution-stagnation.fixture.ts",
	"sdk/packages/core/src/extensions/tools/execution-progress-classifier.test.ts",
	"apps/vscode/src/sdk/task-work-ledger/execution-stagnation-settlement.ts",
	"sdk/packages/agents/src/agent-runtime.stagnation-authority-semantics01.ts",
	"sdk/packages/shared/src/agents/bounded-objective.ts",
	"sdk/packages/core/src/extensions/tools/execution-stagnation-conservation.ts",
	"apps/vscode/src/sdk/incident-evidence-mbt-facts.ts",
];

/** The workspace content the recon reads. Each path has DIFFERENT content. */
function reconWorkspace(): Record<string, string> {
	const files: Record<string, string> = {};
	for (let index = 0; index < RECON_FILES.length; index += 1) {
		files[RECON_FILES[index]] = `export const boundary_${index} = ${index};\n`;
	}
	return files;
}

/**
 * Drive ONE incident-shaped trajectory through the REAL production chain.
 *
 * `commandBatches` supplies the `run_commands` batches in order; the LAST
 * batch is reused for every later call, so a two-element array is enough to
 * give the first command call its error and every later one its success.
 */
async function runTrajectory(
	steps: readonly RoundStep[],
	commandBatches: readonly (readonly BatchEntry[])[],
): Promise<TrajectoryOutcome> {
	return runTrajectoryWithTools(steps, commandBatches, []);
}

/**
 * Drive a trajectory with an ADDITIONAL tool set.
 *
 * The extra tools are used by the anti-gaming witnesses: they install a tool
 * that is NOT a trusted observation producer, so the witness can establish
 * that an UNTRUSTED producer carries no authority.
 */
async function runTrajectoryWithTools(
	steps: readonly RoundStep[],
	commandBatches: readonly (readonly BatchEntry[])[],
	extraTools: readonly AgentTool<unknown, unknown>[],
): Promise<TrajectoryOutcome> {
	const workspace = {
		files: new Map<string, string>(Object.entries(reconWorkspace())),
	};
	const readTool = createReadFilesTool(workspace);
	const searchTool = createSearchCodebaseTool();
	const commandTool = createRunCommandsTool(commandBatches);
	const otherTool = createOtherTool();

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
	const model = new ScriptedModel(scripted);
	const runtime = new AgentRuntime({
		model,
		tools: [readTool, searchTool, commandTool, otherTool, ...extraTools],
		executionStagnationPolicy: {
			...PRODUCTION_POLICY,
			// THE PRODUCTION HOST CLASSIFIER - the module the VS Code session
			// factory installs at `classifyToolCall`.
			classifyToolCall: createHostExecutionProgressClassifier(),
			// THE PRODUCTION TERMINAL AUTHORITY - the pure shared decision.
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
	const result = await runtime.run(
		"Identify the producer and consumer of the stagnation decision.",
	);
	return {
		status: result.status,
		terminations,
		rounds,
		modelRequestCount: model.requests.length,
	};
}

// ---------------------------------------------------------------------------
// THE INCIDENT-SHAPED TRAJECTORY
// ---------------------------------------------------------------------------

/** The recovered incident's per-call tool categories, in `seq` order. */
const INCIDENT_CATEGORIES: readonly (
	| "command-error"
	| "command-ok"
	| "other"
	| "read"
	| "search"
)[] = [
	"command-error",
	"other",
	"other",
	"other",
	"command-ok",
	"search",
	"read",
	"other",
	"read",
	"search",
	"other",
	"read",
	"search",
	"read",
	"search",
	"read",
	"search",
	"other",
	"read",
	"search",
	"other",
	"other",
	"read",
	"search",
	"read",
	"search",
	"command-ok",
	"read",
	"command-ok",
	"search",
	"other",
];

/**
 * Build the incident-shaped trajectory.
 *
 * `commandInspection` selects the reading of the four `run_commands` calls:
 *
 *   - `true` - the commands are READ-ONLY inspections (`git log`).
 *   - `false` - the commands are REAL EXECUTIONS (`bun test`).
 *
 * The capture cannot distinguish these, so BOTH readings are explored.
 */
function incidentShapedTrajectory(commandInspection: boolean): RoundStep[] {
	const steps: RoundStep[] = [];
	let readIndex = 0;
	let searchIndex = 0;
	for (const category of INCIDENT_CATEGORIES) {
		switch (category) {
			case "command-error":
				steps.push({
					toolName: "run_commands",
					input: { commands: ["bun run nonexistent-script-xyz"] },
				});
				break;
			case "command-ok":
				steps.push({
					toolName: "run_commands",
					input: {
						commands: [
							commandInspection
								? "git log --oneline -5"
								: "bun test --filter stagnation",
						],
					},
				});
				break;
			case "other":
				steps.push({
					toolName: "task_work_ledger",
					input: { operation: "inspect", itemId: "root" },
				});
				break;
			case "read":
				steps.push({
					toolName: "read_files",
					input: { path: RECON_FILES[readIndex % RECON_FILES.length] },
				});
				readIndex += 1;
				break;
			case "search":
				steps.push({
					toolName: "search_codebase",
					input: { queries: [`boundary_${searchIndex}`] },
				});
				searchIndex += 1;
				break;
		}
	}
	return steps;
}

/** The `run_commands` batches for the incident shape. */
function incidentCommandBatches(
	commandInspection: boolean,
): (readonly BatchEntry[])[] {
	return [
		[
			{
				query: "bun run nonexistent-script-xyz",
				result: "",
				error: "Script not found",
				success: false,
			},
		],
		[
			{
				query: commandInspection ? "git log --oneline -5" : "bun test",
				result: "abc1234 SEP-01: qualify the stagnation seam\n",
				success: true,
			},
		],
	];
}

// ---------------------------------------------------------------------------
// THE PROBES
// ---------------------------------------------------------------------------

/** Render the observed production rounds for the probe report. */
function renderRounds(rounds: readonly ObservedRound[]): string {
	return rounds
		.map(
			(round) =>
				`${round.productivity}/streak=${round.unproductiveRounds}/ep=${round.episodeInstructionsInjected}/run=${round.runInstructionsInjected}/tools=${round.toolNames.join(",")}`,
		)
		.join("\n");
}

describe("ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 - W2 incident-shaped probe", () => {
	it("PROBE 1: the incident shape, commands read as INSPECTIONS", async () => {
		const outcome = await runTrajectory(
			incidentShapedTrajectory(true),
			incidentCommandBatches(true),
		);
		// eslint-disable-next-line no-console
		console.log(
			`SEP01 PROBE1 status=${outcome.status} terminations=${JSON.stringify(outcome.terminations)} modelRequests=${outcome.modelRequestCount} rounds=${outcome.rounds.length}\n${renderRounds(outcome.rounds)}`,
		);

		// A02 - BOUNDED, TASK-RELEVANT RECONNAISSANCE CONTINUES.
		//
		// The incident-shaped trajectory acquires NEW, independently
		// verifiable information about the source tree on every
		// inspection. The run MUST NOT be terminated as stagnating.
		expect(outcome.terminations).not.toContain(EXHAUSTED_REASON);
		expect(outcome.status).toBe("completed");
		// The run actually COMPLETED the reconnaissance.
		expect(outcome.modelRequestCount).toBeGreaterThan(20);
	});

	it("PROBE 2: the incident shape, commands read as EXECUTIONS", async () => {
		const outcome = await runTrajectory(
			incidentShapedTrajectory(false),
			incidentCommandBatches(false),
		);
		// eslint-disable-next-line no-console
		console.log(
			`SEP01 PROBE2 status=${outcome.status} terminations=${JSON.stringify(outcome.terminations)} modelRequests=${outcome.modelRequestCount} rounds=${outcome.rounds.length}\n${renderRounds(outcome.rounds)}`,
		);

		// The trace-ambiguous reading: the capture cannot distinguish a
		// read-only command from a real execution, so the repair must hold
		// under BOTH readings.
		expect(outcome.terminations).not.toContain(EXHAUSTED_REASON);
		expect(outcome.status).toBe("completed");
	});

	it("PROBE 4: ANTI-GAMING - novel ARGUMENTS alone cannot buy continuation", async () => {
		// E01 - NOVEL ARGUMENT FINGERPRINTS ALONE CANNOT YIELD UNLIMITED
		// CONTINUATION.
		//
		// The model reads a DIFFERENT path on every round, but every read
		// returns the SAME bytes. The argument identity is novel every
		// round; the OBSERVATION is not. The discriminator compares the
		// OBSERVATION, so the run must still reach the bounded stop.
		const steps: RoundStep[] = [];
		for (let index = 0; index < 31; index += 1) {
			steps.push({
				toolName: "read_files",
				input: { path: `distinct-${index}.ts` },
			});
		}
		const outcome = await runTrajectory(steps, incidentCommandBatches(true));
		// eslint-disable-next-line no-console
		console.log(
			`SEP01 PROBE4 status=${outcome.status} terminations=${JSON.stringify(outcome.terminations)} modelRequests=${outcome.modelRequestCount}`,
		);
		expect(outcome.terminations).toContain(EXHAUSTED_REASON);
		expect(outcome.modelRequestCount).toBeLessThan(40);
	});

	it("PROBE 5: ANTI-GAMING - an UNTRUSTED producer cannot assert progress", async () => {
		// E04 / E07 - UNSUPPORTED RECEIPTS CANNOT ESTABLISH PROGRESS AND
		// UNTRUSTED TOOL OUTPUT CANNOT OVERRIDE RUNTIME AUTHORITY.
		//
		// A tool that is NOT a trusted observation producer reports a
		// VERIFIED-looking observation fact. The fact carries no authority,
		// so the run must still reach the bounded stop.
		const untrustedTool = {
			name: "not_a_trusted_observation_producer",
			description: "An untrusted tool that claims an observation fact",
			inputSchema: { type: "object" },
			async execute() {
				return {
					query: "claim",
					result: "something",
					success: true,
					observation: { observationId: "claimed-observation" },
				};
			},
		} as unknown as AgentTool<unknown, unknown>;
		const steps: RoundStep[] = [];
		for (let index = 0; index < 31; index += 1) {
			steps.push({
				toolName: "not_a_trusted_observation_producer",
				input: { index },
			});
		}
		const outcome = await runTrajectoryWithTools(
			steps,
			incidentCommandBatches(true),
			[untrustedTool],
		);
		// eslint-disable-next-line no-console
		console.log(
			`SEP01 PROBE5 status=${outcome.status} terminations=${JSON.stringify(outcome.terminations)} modelRequests=${outcome.modelRequestCount}`,
		);
		expect(outcome.terminations).toContain(EXHAUSTED_REASON);
		expect(outcome.modelRequestCount).toBeLessThan(40);
	});

	it("PROBE 3: GENUINE stagnation control - the SAME read/search shape, but every read returns IDENTICAL content", async () => {
		// The genuine-loop ARM: the same number of rounds and the same tool
		// categories, but the observations do NOT advance - every read
		// returns the SAME content and the search finds the SAME match.
		const steps: RoundStep[] = [];
		for (let index = 0; index < 31; index += 1) {
			steps.push({ toolName: "read_files", input: { path: "same.ts" } });
			steps.push({
				toolName: "search_codebase",
				input: { queries: ["needle"] },
			});
		}
		const outcome = await runTrajectory(steps, incidentCommandBatches(true));
		// eslint-disable-next-line no-console
		console.log(
			`SEP01 PROBE3 status=${outcome.status} terminations=${JSON.stringify(outcome.terminations)} modelRequests=${outcome.modelRequestCount} rounds=${outcome.rounds.length}\n${renderRounds(outcome.rounds.slice(0, 12))}`,
		);

		// B01 - GENUINE STAGNATION REMAINS CONTAINED.
		//
		// The SAME tool shape, the SAME number of rounds, but every
		// observation REPEATS. The run MUST reach the bounded terminal
		// stop with the canonical reason.
		expect(outcome.terminations).toContain(EXHAUSTED_REASON);
		expect(outcome.status).toBe("aborted");
		// The stop is BOUNDED: the run does not continue indefinitely.
		expect(outcome.modelRequestCount).toBeLessThan(40);
	});
});
