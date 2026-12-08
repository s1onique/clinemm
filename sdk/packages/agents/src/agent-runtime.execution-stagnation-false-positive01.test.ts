/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 — W2.
 *
 * THE INCIDENT-SHAPED FALSE POSITIVE, AT THE REAL RUNTIME SEAM.
 *
 * THE LIVE INCIDENT
 * -----------------
 * `manual-incident-mxe3vo23-1-b7hs6a`, run `run_aoNKbXCR`, iteration 20.
 *
 * The captured model-behaviour trace shows a run that was demonstrably
 * PRODUCING:
 *
 *   - seq163-166  a source EDIT applied, write verification
 *                 `readbackMatched: true` — VERIFIED PROGRESS;
 *   - seq175-178  a further edit REJECTED (`invalid_patch`) — a failed
 *                 attempt: real evidence, but not progress;
 *   - seq187-190  a further edit applied and VERIFIED — VERIFIED PROGRESS;
 *   - seq198-200  a COMMAND ran, `outcome: "success"`,
 *                 `executionInvoked: true`;
 *   - seq207-209  a further COMMAND ran, `outcome: "success"`,
 *                 `executionInvoked: true`;
 *   - seq210       the run ABORTED — `stopAuthority: "terminal_authority"`,
 *                 `stopReason: "execution_stagnation_recovery_exhausted"`.
 *
 * THE DEFECT THIS WITNESS MEASURES
 * -------------------------------
 * A ROUND is one model request plus the tool calls it produced. It may
 * therefore contain SEVERAL tool calls: the failing test invocation whose
 * executable could not be resolved, AND the toolchain discovery that DID
 * run successfully.
 *
 * The runtime classified each tool call on its own — one `"failed"`, one
 * `"executed"` — but the ROUND verdict gave the failure precedence over the
 * successful execution, so the round was reported `"failed"`.
 *
 * `"failed"` is deliberately NOT progress-shaped: it does not reset the
 * stagnation streak, and it is not one of `{edited, executed, awaiting}` in
 * `decideExecutionStagnationTermination`. So a round in which a command
 * genuinely RAN and produced its result was charged to the stagnation
 * streak as if nothing had run; the recovery allowance was spent on a
 * productive trajectory; and the terminal authority terminated the run.
 *
 * EVIDENCE CLASS
 * --------------
 *   REAL_PRODUCTION_SEAM: the REAL `AgentRuntime`, the REAL shared
 *     stagnation decision, and the REAL production `run_commands` result
 *     shape (`ToolOperationResult[]`).
 *   SYNTHETIC: the scripted model and the tool handlers.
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
// PRODUCTION TOOL RESULT SHAPES
// ---------------------------------------------------------------------------

/**
 * The PRODUCTION `run_commands` batch envelope.
 *
 * The production tool returns ONE `ToolOperationResult` per command:
 * `{query, result, error?, success, duration?}`. A batch in which one
 * command failed and another succeeded is a REAL production shape — the
 * production tool runs the batch and reports each command's own outcome.
 */
function productionBatch(
	entries: ReadonlyArray<{ query: string; success: boolean; error?: string }>,
): unknown {
	return entries.map((entry) => ({
		query: entry.query,
		result: entry.success ? "ok\n" : "",
		...(entry.error === undefined ? {} : { error: entry.error }),
		success: entry.success,
	}));
}

/** A deterministic scripted model. */
class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = [];
	constructor(
		private readonly steps: Array<
			(
				request: AgentModelRequest,
			) => Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>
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

/**
 * The PRODUCTION terminal authority.
 *
 * It is the REAL shared pure decision, exactly as the production session
 * factory installs it
 * (`apps/vscode/src/sdk/cline-session-factory.ts` -> `terminalAuthority`).
 * The witness never hand-rolls the decision: the production decision is the
 * one under test.
 */
function productionTerminalAuthority(
	observation: ExecutionStagnationTerminalObservation,
): { terminate: true; reason: string } | undefined {
	const decision = decideExecutionStagnationTermination(observation, {
		unproductiveRoundThreshold: 5,
		maxRecoveryInstructions: 2,
		enabled: true,
	});
	return decision.kind === "terminate"
		? { terminate: true, reason: decision.reason }
		: undefined;
}

// ---------------------------------------------------------------------------
// Production tools
// ---------------------------------------------------------------------------

/**
 * The PRODUCTION `run_commands` tool, reduced to its observable contract.
 *
 * The observation is the PRODUCTION batch envelope, and the batch's own
 * per-command outcomes are what the host classifier reads.
 */
function createRunCommandsTool(
	calls: { count: number },
	observations: () => unknown,
): AgentTool {
	return {
		name: "run_commands",
		description: "Runs commands",
		inputSchema: { type: "object" },
		async execute(input: unknown) {
			const record = (input ?? {}) as { commands?: unknown };
			const commands = Array.isArray(record.commands) ? record.commands : [];
			calls.count += 1;
			return observations(commands as string[]);
		},
	} as unknown as AgentTool;
}

/** An edit-shaped tool input. */
const EDIT_INPUT = { path: "/tmp/a.ts", old_text: "a", new_text: "b" };

// ---------------------------------------------------------------------------
// W2 — THE INCIDENT-SHAPED FALSE POSITIVE
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 / W2", () => {
	it("W2-R1: an INCIDENT-SHAPED recoverable sequence is NOT terminated as exhausted", async () => {
		const calls = { count: 0 };
		const terminations: string[] = [];
		const observations: string[] = [];

		// THE INCIDENT-SHAPED ROUND: ONE `run_commands` call whose BATCH
		// contains BOTH the failing test invocation whose executable could
		// not be resolved AND the command that DID run and produce its
		// result.
		//
		// This is the PRODUCTION batch shape, and it is the shape the live
		// incident recorded. ELEVEN successive rounds are used: the recovery
		// allowance is spent at rounds five and ten, so a trajectory in which
		// every round were charged to the streak WOULD reach terminal
		// exhaustion — that is the point. A producing trajectory must not.
		const model = new ScriptedModel([
			...Array.from({ length: 11 }, (_unused, index) =>
				toolCallStep(`t${index}`, "run_commands", {
					commands: ["bun run test:unit", "bun run build"],
				}),
			),
			() => finishStep(),
		]);

		const runtime = new AgentRuntime({
			model,
			tools: [
				createRunCommandsTool(calls, () =>
					productionBatch([
						{
							query: "bun run test:unit",
							success: false,
							error: "Command failed: bun: command not found",
						},
						{ query: "bun run build", success: true },
					]),
				),
			],
			executionStagnationPolicy: {
				unproductiveRoundThreshold: 5,
				maxRecoveryInstructions: 2,
				enabled: true,
				terminalAuthority: (observation) => {
					observations.push(
						`${observation.roundProductivity}/streak=${observation.unproductiveRounds}/inj=${observation.recoveryInstructionsInjected}/reach=${observation.authorizedInterventionReachable}`,
					);
					const decision = productionTerminalAuthority(observation);
					if (decision) {
						terminations.push(decision.reason);
					}
					return decision;
				},
			},
		});

		const result = await runtime.run("Fix the failing test.");

		// THE ASSERTION: the run was NOT terminated with the exhausted
		// reason. A command in that batch RAN successfully, so the round
		// produced a successful execution and must not be charged to the
		// stagnation streak as if nothing ran.
		expect(terminations).not.toContain(
			"execution_stagnation_recovery_exhausted",
		);
		expect(result.status).toBe("completed");
		expect(
			observations.every((observation) => observation.startsWith("executed/")),
		).toBe(true);
	});

	it("W2-R2: a round in which EVERY command failed is still charged to the streak", async () => {
		const calls = { count: 0 };
		const terminations: string[] = [];
		const observations: string[] = [];

		// THE CONSERVATION CONTROL: a genuinely failed round is NOT
		// progress. "Failed command execution must not be interpreted as
		// verified engineering success."
		const model = new ScriptedModel([
			// ACT-CLINEMM-STAGNATION-AUTHORITY-SEMANTICS-01: the round
			// count is the PRODUCTION arithmetic under the REPAIRED
			// discriminator, not a guess and not the predecessor's 11.
			//
			// The R1 threshold is five and an injection RESETS the streak, so
			// the allowance is spent on rounds five and ten; rounds eleven to
			// fifteen then raise the streak to the threshold, where the
			// exhausted allowance makes the exhaustion branch fire.
			//
			// The predecessor's eleven was calibrated to the DEFECT: it
			// relied on terminating at a streak of ONE. The CLASSIFICATION
			// control is unchanged — every round here is `failed`, and none
			// may be read as a productive execution.
			...Array.from({ length: 15 }, (_unused, index) =>
				toolCallStep(`t${index}`, "run_commands", {
					commands: ["bun run test:unit"],
				}),
			),
			() => finishStep(),
		]);

		const runtime = new AgentRuntime({
			model,
			tools: [
				createRunCommandsTool(calls, () =>
					productionBatch([
						{
							query: "bun run test:unit",
							success: false,
							error: "Command failed: bun: command not found",
						},
					]),
				),
			],
			executionStagnationPolicy: {
				unproductiveRoundThreshold: 5,
				maxRecoveryInstructions: 2,
				enabled: true,
				terminalAuthority: (observation) => {
					const decision = productionTerminalAuthority(observation);
					observations.push(
						`${observation.roundProductivity}/streak=${observation.unproductiveRounds}/inj=${observation.recoveryInstructionsInjected}/reach=${observation.authorizedInterventionReachable}`,
					);
					if (decision) {
						terminations.push(decision.reason);
					}
					return decision;
				},
			},
		});

		const result = await runtime.run("Fix the failing test.");
		console.log("OBS:", JSON.stringify(observations));

		// GENUINE repeated stagnation still terminates.
		expect(terminations).toContain("execution_stagnation_recovery_exhausted");
		expect(result.status).toBe("aborted");
	});
	it("W2-R3: a MIXED batch whose other entry reports NO outcome does not fabricate progress", async () => {
		const calls = { count: 0 };
		const terminations: string[] = [];
		const observations: string[] = [];

		// THE ABSENCE-OF-FAILURE CONTROL (the structural fallback reading).
		//
		// The batch pairs an EXPLICIT failure with an entry that never
		// reported an outcome at all — no `success`, no `exitCode`. "Not
		// every entry failed" is NOT "an entry succeeded": reading the
		// absence of a failure as a success manufactured positive execution
		// evidence out of nothing, and the stagnation authority could never
		// fire.
		const model = new ScriptedModel([
			// ACT-CLINEMM-STAGNATION-AUTHORITY-SEMANTICS-01: same corrected
			// cardinality as W2-R2 — the CLASSIFICATION control is
			// unchanged (no entry may be read as a productive execution);
			// only the round count that genuinely establishes stagnation
			// under the REPAIRED discriminator changed.
			...Array.from({ length: 15 }, (_unused, index) =>
				toolCallStep(`t${index}`, "run_commands", {
					commands: ["bun run test:unit", "bun run build"],
				}),
			),
			() => finishStep(),
		]);

		const runtime = new AgentRuntime({
			model,
			tools: [
				createRunCommandsTool(calls, () => [
					{
						query: "bun run test:unit",
						result: "",
						error: "Command failed: bun: command not found",
						success: false,
					},
					// NO outcome field: the entry did not establish anything.
					{ query: "bun run build", result: "" },
				]),
			],
			executionStagnationPolicy: {
				unproductiveRoundThreshold: 5,
				maxRecoveryInstructions: 2,
				enabled: true,
				terminalAuthority: (observation) => {
					observations.push(
						`${observation.roundProductivity}/streak=${observation.unproductiveRounds}/inj=${observation.recoveryInstructionsInjected}/reach=${observation.authorizedInterventionReachable}`,
					);
					const decision = productionTerminalAuthority(observation);
					if (decision) {
						terminations.push(decision.reason);
					}
					return decision;
				},
			},
		});

		const result = await runtime.run("Fix the failing test.");

		// CARDINALITY BEFORE `every`/`some`: `every` over no observations is
		// vacuously true, so the collected set is pinned first.
		expect(observations.length).toBeGreaterThan(0);
		expect(
			observations.some((observation) => observation.startsWith("executed/")),
		).toBe(false);
		expect(terminations).toContain("execution_stagnation_recovery_exhausted");
		expect(result.status).toBe("aborted");
	});
});
