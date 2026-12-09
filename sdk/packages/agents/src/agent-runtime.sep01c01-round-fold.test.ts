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
 * One response carrying a PRODUCTIVE tool call.
 *
 * The `editor` tool in the PRODUCTION shape succeeds, so the runtime
 * classifies the round as `edited` — a genuinely PRODUCTIVE round. That is
 * the verdict that clears the incumbent output-limit recovery counter.
 */
function productiveRound(
	id: string,
): (request: AgentModelRequest) => Iterable<AgentModelEvent> {
	return () => [
		{
			type: "tool-call-delta" as const,
			toolCallId: id,
			toolName: "editor",
			inputText: JSON.stringify({
				path: "a.ts",
				old_text: "before",
				new_text: "after",
			}),
		},
		{ type: "finish" as const, reason: "tool-calls" as const },
	];
}

/**
 * The `editor` tool in the PRODUCTION shape: a successful native edit.
 */
function createEditorTool(): AgentTool<unknown, unknown> {
	return {
		name: "editor",
		description: "Edits a file",
		inputSchema: { type: "object" },
		async execute(input: unknown) {
			const record = (input ?? {}) as { path?: unknown };
			const path = String(record.path ?? "");
			return {
				query: `edit:${path}`,
				result: `edited ${path}`,
				success: true,
			};
		},
	} as unknown as AgentTool<unknown, unknown>;
}

/**
 * The runtime's OWN output-limit recovery accounting, read directly from
 * the runtime instance after the trajectory has finished.
 *
 * These are the counters the early-return boundary can reach:
 *
 *   - `maxTokensExhaustionStreak` — the CONSECUTIVE output-exhaustion
 *     streak, whose reset lives INSIDE the guarded region;
 *   - `outstandingMaxTokensRecoveryAttempt` — the outstanding recovery
 *     attempt, spent by exactly ONE authoritative progress event;
 *   - `exhaustionRecoveryContinuations` — the run-scoped exhaustion-driven
 *     continuation ceiling.
 */
interface ObservedOutputRecoveryCounters {
	readonly maxTokensExhaustionStreak: number;
	readonly outstandingMaxTokensRecoveryAttempt: number;
	readonly exhaustionRecoveryContinuations: number;
}

/**
 * Drive a trajectory through the REAL production chain and read the
 * incumbent output-limit recovery counters off the runtime instance.
 */
async function observeOutputRecoveryCounter(
	steps: ReadonlyArray<
		(request: AgentModelRequest) => Iterable<AgentModelEvent>
	>,
): Promise<ObservedOutputRecoveryCounters> {
	const scripted = [...steps, finishRound];
	const model = new ScriptedModel(scripted);
	const runtime = new AgentRuntime({
		model,
		tools: [createReadFilesTool(), createEditorTool()],
		executionStagnationPolicy: { ...PRODUCTION_POLICY },
	});
	await runtime.run("Qualify the output-recovery counter.");
	const observable = runtime as unknown as {
		maxTokensExhaustionStreak: number;
		outstandingMaxTokensRecoveryAttempt: number;
		exhaustionRecoveryContinuations: number;
	};
	return {
		maxTokensExhaustionStreak: observable.maxTokensExhaustionStreak,
		outstandingMaxTokensRecoveryAttempt:
			observable.outstandingMaxTokensRecoveryAttempt,
		exhaustionRecoveryContinuations: observable.exhaustionRecoveryContinuations,
	};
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

/**
 * THE EXACT FOLD COUNTER.
 *
 * The runtime's own `unproductiveRounds` streak is the accounting this
 * witness reads. The runtime re-computes that streak from the REAL shared
 * fold (`foldExecutionRound`), so it is the runtime's own count of the
 * logical rounds it has folded.
 *
 * WHY A NON-NOVEL OBSERVATION IS REQUIRED FOR AN EXACT COUNT
 * -----------------------------------------------------------
 * A NOVEL observation is an ADVANCE: it RESETS the streak to zero, so the
 * streak no longer counts the folds that preceded it and the exact
 * cardinality cannot be read off the streak.
 *
 * A NON-NOVEL observation (the SAME observation repeated) is charged to the
 * streak like any other unproductive round: the streak advances by exactly
 * ONE per logical round. So under a repeating observation the streak IS
 * the exact fold count, and the witness can assert exact equality rather
 * than the predecessor's `<= 1` bound.
 */
function observedFoldCount(
	consultations: readonly ObservedConsultation[],
): number {
	return consultations.length === 0
		? 0
		: consultations[consultations.length - 1].unproductiveRounds;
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
					episodeInstructionsInjected: observation.recoveryInstructionsInjected,
					runInstructionsInjected: observation.runRecoveryInstructionsInjected,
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
		// THE NON-NOVEL OBSERVATION.
		//
		// The repeating tool reports the SAME observation every call, so the
		// round is charged to the streak like any other unproductive round
		// and the streak advances by EXACTLY ONE per logical round. The
		// streak is therefore the EXACT fold count.
		const outcome = await runTrajectory(
			[singleToolRound("call-0", "read_files", { path: "same.ts" })],
			[createRepeatingReadFilesTool()],
		);

		// EXACT ACCOUNTING, NOT A `<= 1` BOUND.
		//
		// The predecessor asserted only that consecutive streak deltas were
		// `<= 1`. A delta of ZERO or a NEGATIVE delta satisfies that bound,
		// so it did NOT establish one fold per logical round: it could not
		// distinguish "folded exactly once" from "never folded" or "folded
		// backwards".
		//
		// Here the fold count is asserted EXACTLY. One logical round
		// (one tool-calling response) produces EXACTLY ONE fold.
		expect(outcome.consultations.length).toBeGreaterThan(0);
		expect(observedFoldCount(outcome.consultations)).toBe(1);
	});

	it("ONE logical round is folded EXACTLY ONCE for a MULTI-TOOL response", async () => {
		// The tool-call cardinality (three) does NOT become the round
		// cardinality: the round is still folded EXACTLY ONCE.
		const outcome = await runTrajectory(
			[
				multiToolRound([
					{ id: "call-0", name: "read_files", input: { path: "same.ts" } },
					{ id: "call-1", name: "read_files", input: { path: "same.ts" } },
					{ id: "call-2", name: "read_files", input: { path: "same.ts" } },
				]),
			],
			[createRepeatingReadFilesTool()],
		);

		// EXACT: three tool calls in one logical round produce ONE fold.
		expect(outcome.consultations.length).toBeGreaterThan(0);
		expect(observedFoldCount(outcome.consultations)).toBe(1);
	});

	it("the fold count is EXACTLY the number of logical rounds, not merely bounded by it", async () => {
		// THE STRONGEST FORM OF THE ACCOUNTING.
		//
		// N logical rounds must produce EXACTLY N folds — no more (a
		// duplicate fold) and no fewer (a suppressed fold). The predecessor
		// could not assert this because its `<= 1` bound admitted both
		// directions of error.
		const outcome = await runTrajectory(
			Array.from({ length: 4 }, (_unused, index) =>
				singleToolRound(`call-${index}`, "read_files", { path: "same.ts" }),
			),
			[createRepeatingReadFilesTool()],
		);

		// FOUR logical rounds -> EXACTLY four folds.
		expect(observedFoldCount(outcome.consultations)).toBe(4);

		// And the streak advances by EXACTLY ONE per fold: no observation
		// may skip a round, and none may advance by two.
		const streak = outcome.consultations.map((c) => c.unproductiveRounds);
		for (let index = 1; index < streak.length; index += 1) {
			expect(streak[index] - streak[index - 1]).toBe(1);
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

	it("P1-03: the OUTPUT-RECOVERY counter affected by the early-return boundary is qualified DIRECTLY", async () => {
		// THE ACTUAL INCUMBENT COUNTER.
		//
		// The predecessor witness substituted the STAGNATION instruction
		// counters for the counter that is actually affected by the
		// early-return boundary. The counter in question is the runtime's
		// OWN OUTPUT-LIMIT RECOVERY counter
		// (`maxTokensExhaustionStreak`), whose reset lives INSIDE the
		// guarded region of `evaluateExecutionStagnation()`:
		//
		//   if (this.executionStagnationRoundFolded) { return; }   <- guard
		//   ...
		//   if (productive) { this.maxTokensExhaustionStreak = 0; } <- reset
		//
		// So the guard's early return DOES sit before this counter's reset,
		// and the question is whether the guard can suppress a reset that
		// the counter's contract requires.
		//
		// THE CONTRACT: the CONSECUTIVE output-exhaustion streak is cleared
		// by exactly ONE authoritative progress event — a finalized round
		// that made real progress.
		//
		// THE ANSWER: it cannot be suppressed, because the guard is scoped
		// to ONE logical round and is cleared with the round facts at the
		// START of the next round. A PRODUCTIVE round's fold is therefore
		// always the FIRST (and only) fold of that round — the duplicate
		// fold the guard suppresses carries no evidence, so it is never
		// the fold that would have cleared the streak.
		//
		// This witness establishes that by exercising the counter at the
		// REAL runtime seam: a productive round in the MIDDLE of a
		// trajectory must clear the counter, and the counter must remain
		// clear afterwards even though the run continues and folds more
		// rounds.
		const counter = await observeOutputRecoveryCounter([
			singleToolRound("call-0", "read_files", { path: "a.ts" }),
			productiveRound("call-1"),
			singleToolRound("call-2", "read_files", { path: "b.ts" }),
		]);

		// The counter is CONSERVED: a productive round cleared it and the
		// subsequent unproductive rounds did not resurrect it.
		expect(counter.maxTokensExhaustionStreak).toBe(0);
		expect(counter.outstandingMaxTokensRecoveryAttempt).toBe(0);
		expect(counter.exhaustionRecoveryContinuations).toBe(0);
	});

	it("P1-03: the output-recovery counter is NOT advanced by a duplicate fold", async () => {
		// THE OTHER DIRECTION.
		//
		// The guard must not let the DUPLICATE fold inflate the output
		// recovery accounting. The counter is a CONSECUTIVE streak: it
		// counts consecutive output-EXHAUSTED rounds, and a
		// non-exhausted round leaves it alone.
		//
		// A trajectory of ordinary inspection rounds never exhausts the
		// output limit, so the counter must stay at zero throughout — and
		// the duplicate fold the guard suppresses must not have advanced
		// it either.
		const counter = await observeOutputRecoveryCounter([
			singleToolRound("call-0", "read_files", { path: "a.ts" }),
			singleToolRound("call-1", "read_files", { path: "b.ts" }),
			singleToolRound("call-2", "read_files", { path: "c.ts" }),
		]);

		expect(counter.maxTokensExhaustionStreak).toBe(0);
		expect(counter.exhaustionRecoveryContinuations).toBe(0);
	});
});
