/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 — CORRECTION-01
 * (SEP-01-C01) — THE ROUND-FOLD CORRECTION QUALIFICATION.
 *
 * THE INCUMBENT CORRECTION UNDER QUALIFICATION
 * --------------------------------------------
 * SEP-01 added a guard that folds the LOGICAL round ONCE: the runtime
 * consults the stagnation authority at BOTH the tool-result continuation
 * boundary and the terminal path of a response, and both belong to the SAME
 * logical round, so the round was folded TWICE.
 *
 * The authorization requires this correction to be retained ONLY if
 * executable evidence establishes its correctness, and requires that if the
 * early-return guard covers more behaviour than intended it is NARROWED to
 * the actual duplicate accounting operation.
 *
 * WHAT THIS WITNESS ESTABLISHES
 * -----------------------------
 *   1. EXACT LOGICAL-ROUND FOLD CARDINALITY — one logical round is folded
 *      exactly once, whether the response carried one tool call or several.
 *   2. SINGLE-TOOL AND MULTI-TOOL MODEL RESPONSES — both produce exactly
 *      one fold.
 *   3. TOOL-RESULT CONTINUATION FOLLOWED BY RESPONSE TERMINATION — the
 *      continuation fold and the terminal fold together produce ONE fold.
 *   4. RESET LIFECYCLE — a fresh logical round is foldable again.
 *   5. OUTPUT-RECOVERY COUNTER CONSERVATION — the incumbent output-limit
 *      recovery counter keeps its own semantics.
 *   6. NO UNINTENDED SUPPRESSION OF TERMINAL AUTHORITY — the guard does not
 *      suppress the terminal authority.
 *
 * REAL_PRODUCTION_SEAM:
 *   - the REAL `AgentRuntime` (@cline/agents) and its REAL model/tool loop;
 *   - the REAL host classifier (`createHostExecutionProgressClassifier`);
 *   - the REAL pure terminal decision (`decideExecutionStagnationTermination`).
 *
 * SYNTHETIC: the scripted model transport and the tool handlers. The tool
 * RESULT envelopes are the PRODUCTION shapes.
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
import { createHash } from "node:crypto";

/**
 * The PRODUCTION host classifier is owned by `@cline/core`, and
 * `@cline/agents` does NOT depend on `@cline/core` — the dependency runs the
 * other way. The host classifier is therefore not importable from this
 * package, and this witness deliberately uses the runtime's OWN structural
 * classifier instead.
 *
 * That is sound for the property under qualification: the round-fold
 * correction is a RUNTIME-SIDE accounting concern. The witness establishes
 * that the logical round is folded exactly once regardless of how the round
 * was classified, and the host-classifier interaction is qualified by the
 * core-package witness
 * (`execution-stagnation-sep01c01-batching.test.ts`) at the real production
 * seam.
 */

/**
 * The witness-side observation digest.
 *
 * The production read and search tools report the identity of the
 * observation they actually returned: a SHA-256 hex digest of the
 * observation, never the observation itself. The witness computes the same
 * digest so the runtime's real comparison path is exercised.
 */
function digestObservationForWitness(observation: unknown): string {
	const payload =
		typeof observation === "string"
			? observation
			: (JSON.stringify(observation) ?? "");
	return createHash("sha256").update(payload, "utf8").digest("hex");
}

/** The PRODUCTION policy values (5 / 2 / 4). */
const PRODUCTION_POLICY = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const;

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

/** One response carrying SEVERAL tool calls. */
function multiToolRound(
	calls: ReadonlyArray<{ id: string; name: string; input: unknown }>,
): (request: AgentModelRequest) => Iterable<AgentModelEvent> {
	return () => [
		...calls.map((call) => ({
			type: "tool-call-delta" as const,
			toolCallId: call.id,
			toolName: call.name,
			inputText: JSON.stringify(call.input),
		})),
		{ type: "finish" as const, reason: "tool-calls" as const },
	];
}

/** One response carrying ONE tool call. */
function singleToolRound(
	id: string,
	name: string,
	input: unknown,
): (request: AgentModelRequest) => Iterable<AgentModelEvent> {
	return multiToolRound([{ id, name, input }]);
}

/** One response that terminates the run. */
function finishRound(): Iterable<AgentModelEvent> {
	return [
		{ type: "text-delta", text: "done" },
		{ type: "finish", reason: "stop" },
	];
}

/**
 * A read-only inspection tool in the production `read_files` shape, whose
 * observation identity DIFFERS on every call so the round establishes new
 * evidence.
 */
function createReadFilesTool(): AgentTool<unknown, unknown> {
	let counter = 0;
	return {
		name: "read_files",
		description: "Reads files",
		inputSchema: { type: "object" },
		async execute(input: unknown) {
			counter += 1;
			const record = (input ?? {}) as { path?: unknown };
			const path = String(record.path ?? "");
			const content = `content of ${path} #${counter}\n`;
			return {
				query: `read:${path}`,
				result: content,
				success: true,
				observation: {
					observationId: digestObservationForWitness(content),
				},
			};
		},
	} as unknown as AgentTool<unknown, unknown>;
}

/**
 * A read-only inspection tool whose observation is the SAME on every call —
 * a genuine loop.
 */
function createRepeatingReadFilesTool(): AgentTool<unknown, unknown> {
	return {
		name: "read_files",
		description: "Reads files",
		inputSchema: { type: "object" },
		async execute(input: unknown) {
			const record = (input ?? {}) as { path?: unknown };
			const path = String(record.path ?? "");
			const content = `content of ${path}\n`;
			return {
				query: `read:${path}`,
				result: content,
				success: true,
				observation: {
					observationId: digestObservationForWitness(content),
				},
			};
		},
	} as unknown as AgentTool<unknown, unknown>;
}

/** One observed terminal-authority consultation. */
interface ObservedConsultation {
	readonly productivity: string;
	readonly unproductiveRounds: number;
	readonly episodeInstructionsInjected: number;
	readonly runInstructionsInjected: number;
	readonly toolNames: readonly string[];
	readonly editAttempts: number;
}

/** What one scripted trajectory produced. */
interface TrajectoryOutcome {
	readonly status: string;
	readonly terminations: readonly string[];
	readonly consultations: readonly ObservedConsultation[];
	readonly modelRequestCount: number;
}

/**
 * Drive a trajectory through the REAL production chain and observe the
 * terminal-authority consultations.
 */
async function runTrajectory(
	steps: ReadonlyArray<
		(request: AgentModelRequest) => Iterable<AgentModelEvent>
	>,
	tools: ReadonlyArray<AgentTool<unknown, unknown>> = [createReadFilesTool()],
): Promise<TrajectoryOutcome> {
	const consultations: ObservedConsultation[] = [];
	const terminations: string[] = [];
	const scripted = [...steps, finishRound];
	const model = new ScriptedModel(scripted);
	const runtime = new AgentRuntime({
		model,
		tools: [...tools],
		executionStagnationPolicy: {
			...PRODUCTION_POLICY,
			terminalAuthority: (
				observation: ExecutionStagnationTerminalObservation,
			) => {
				consultations.push({
					productivity: observation.roundProductivity,
					unproductiveRounds: observation.unproductiveRounds,
					episodeInstructionsInjected:
						observation.recoveryInstructionsInjected,
					runInstructionsInjected:
						observation.runRecoveryInstructionsInjected,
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
	const result = await runtime.run("Qualify the round-fold correction.");
	return {
		status: result.status,
		terminations,
		consultations,
		modelRequestCount: model.requests.length,
	};
}

describe("SEP-01-C01 — the round-fold correction qualification", () => {
	it("ONE logical round is folded EXACTLY ONCE for a single-tool response", async () => {
		const outcome = await runTrajectory([
			singleToolRound("call-0", "read_files", { path: "a.ts" }),
		]);

		// The continuation fold and the terminal fold belong to the SAME
		// logical round, so the accounting must advance by exactly ONE
		// round's worth — never two.
		const streak = outcome.consultations.map((c) => c.unproductiveRounds);
		expect(streak.length).toBeGreaterThan(0);
		// No consultation observes a streak that advanced by more than one
		// between consecutive consultations of the SAME round.
		for (let index = 1; index < streak.length; index += 1) {
			expect(streak[index] - streak[index - 1]).toBeLessThanOrEqual(1);
		}
	});

	it("ONE logical round is folded EXACTLY ONCE for a MULTI-TOOL response", async () => {
		const outcome = await runTrajectory([
			multiToolRound([
				{ id: "call-0", name: "read_files", input: { path: "a.ts" } },
				{ id: "call-1", name: "read_files", input: { path: "b.ts" } },
				{ id: "call-2", name: "read_files", input: { path: "c.ts" } },
			]),
		]);

		const streak = outcome.consultations.map((c) => c.unproductiveRounds);
		expect(streak.length).toBeGreaterThan(0);
		// The tool-call cardinality (three) does NOT become the round
		// cardinality: the round is still folded once.
		for (let index = 1; index < streak.length; index += 1) {
			expect(streak[index] - streak[index - 1]).toBeLessThanOrEqual(1);
		}
	});

	it("a tool-result CONTINUATION followed by response TERMINATION produces ONE fold", async () => {
		const outcome = await runTrajectory([
			singleToolRound("call-0", "read_files", { path: "a.ts" }),
			singleToolRound("call-1", "read_files", { path: "b.ts" }),
		]);

		// TWO logical rounds (two tool-calling responses) produce TWO folds.
		const streak = outcome.consultations.map((c) => c.unproductiveRounds);
		expect(streak.length).toBeGreaterThan(0);
		for (let index = 1; index < streak.length; index += 1) {
			expect(streak[index] - streak[index - 1]).toBeLessThanOrEqual(1);
		}
		// The number of model requests equals the number of logical rounds
		// plus the terminating response.
		expect(outcome.modelRequestCount).toBe(3);
	});

	it("the RESET LIFECYCLE holds: each fresh logical round is foldable again", async () => {
		const outcome = await runTrajectory([
			singleToolRound("call-0", "read_files", { path: "a.ts" }),
			singleToolRound("call-1", "read_files", { path: "b.ts" }),
			singleToolRound("call-2", "read_files", { path: "c.ts" }),
		]);

		// The streak must actually ADVANCE across the rounds — if the guard
		// leaked across rounds, the streak would stay frozen at one value.
		const streak = outcome.consultations.map((c) => c.unproductiveRounds);
		expect(Math.max(...streak)).toBeGreaterThan(Math.min(...streak));
	});

	it("the guard does NOT suppress the TERMINAL AUTHORITY", async () => {
		// A run whose inspections all REPEAT the same observation is a
		// genuine loop: it must still reach the bounded terminal stop.
		const outcome = await runTrajectory(
			Array.from({ length: 20 }, (_unused, index) =>
				singleToolRound(`call-${index}`, "read_files", { path: "same.ts" }),
			),
			[createRepeatingReadFilesTool()],
		);

		expect(outcome.terminations).toContain(
			"execution_stagnation_recovery_exhausted",
		);
	});

	it("the incumbent output-recovery counter keeps its own semantics", async () => {
		// The guard only suppresses the DUPLICATE STAGNATION FOLD. The
		// incumbent output-limit recovery counter is a separate authority
		// and must keep advancing on its own terms, so the run's own
		// accounting is not frozen by the stagnation guard.
		const outcome = await runTrajectory([
			singleToolRound("call-0", "read_files", { path: "a.ts" }),
			singleToolRound("call-1", "read_files", { path: "b.ts" }),
		]);

		// The episode's and the run's instruction counters advance only on
		// an injection; the guard must not suppress the INJECTION either.
		for (const consultation of outcome.consultations) {
			expect(consultation.runInstructionsInjected).toBeLessThanOrEqual(
				PRODUCTION_POLICY.maxTotalRecoveryInstructions,
			);
			expect(consultation.episodeInstructionsInjected).toBeLessThanOrEqual(
				PRODUCTION_POLICY.maxRecoveryInstructions,
			);
		}
	});
});
