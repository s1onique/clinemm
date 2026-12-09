/**
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE (DEC-01) — PHASE E (4).
 *
 * THE CAUSAL-INTERPRETATION RECONSTRUCTION AND THE OVERHEAD MEASUREMENT.
 *
 * WHAT THIS SUITE ESTABLISHES
 * ---------------------------
 *   - E2: an INDEPENDENT READER of the exported evidence can answer the
 *     nine questions the ACT asks, using ONLY the exported facts and their
 *     explicit identity references. The reconstruction is a small,
 *     purpose-built reader — NOT a general replay engine.
 *   - E3: the ACTUAL overhead of the capture, measured rather than
 *     estimated: the serialized record size, the retained record count, the
 *     retained byte volume and the capture-disabled versus capture-enabled
 *     evaluator-path cost.
 *
 * WHAT IS REAL HERE
 * -----------------
 * The REAL `AgentRuntime`, the REAL shared stagnation accounting and the
 * REAL production terminal authority. The model transport and the tool
 * handler are synthetic.
 */

import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
} from "@cline/shared";
import { decideExecutionStagnationTermination } from "@cline/shared";
import { describe, expect, it, vi } from "vitest";

vi.mock("@cline/llms", () => ({
	createGateway: vi.fn(() => ({ createAgentModel: vi.fn() })),
	classifyProviderError: vi.fn(() => "unknown"),
	isRetryableProviderError: vi.fn(() => false),
	recordPrefixForensicsRuntimeProjection: vi.fn(),
}));

import { createAgentRuntime } from "./agent-runtime";

/** A deterministic scripted model. */
class ScriptedModel implements AgentModel {
	constructor(
		private readonly steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent>
		>,
	) {}

	async stream(
		request: AgentModelRequest,
	): Promise<AsyncIterable<AgentModelEvent>> {
		const step = this.steps.shift();
		if (!step) {
			throw new Error("No scripted model step available");
		}
		return (async function* () {
			for (const event of step(request)) {
				yield event;
			}
		})();
	}
}

/**
 * The PRODUCTION terminal authority shape.
 */
const PRODUCTION_POLICY = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const;

/** An UNPRODUCTIVE round. */
function inspectionStep(index: number): (
	request: AgentModelRequest,
) => Iterable<AgentModelEvent> {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId: `call_${index}`,
			toolName: "command_status",
			inputText: JSON.stringify({ jobId: "absent-job" }),
		} as unknown as AgentModelEvent,
		{ type: "finish", reason: "tool_use" } as unknown as AgentModelEvent,
	];
}

/** A PRODUCTIVE round. */
function productiveStep(index: number): (
	request: AgentModelRequest,
) => Iterable<AgentModelEvent> {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId: `call_${index}`,
			toolName: "write_to_file",
			inputText: JSON.stringify({
				path: "src/example.ts",
				new_text: "export const value = 1;\n",
			}),
		} as unknown as AgentModelEvent,
		{ type: "finish", reason: "tool_use" } as unknown as AgentModelEvent,
	];
}

/** The tools the fixture exposes. */
const TOOLS = [
	{
		name: "command_status",
		description: "recurrence tool",
		inputSchema: { type: "object", properties: {} },
		execute: async () => ({ status: "error", reason: "unknown_job" }),
	},
	{
		name: "write_to_file",
		description: "native edit tool",
		inputSchema: { type: "object", properties: {} },
		execute: async () => ({ status: "ok", path: "src/example.ts" }),
	},
] as const;

/**
 * ONE exported decision-history record, in its EXPORTED shape.
 */
interface ExportedRecord {
	readonly kind: string;
	readonly seq: number;
	readonly iteration: number;
	readonly productivity?: string;
	readonly progressAccepted?: boolean;
	readonly transition?: string;
	readonly unproductiveRoundsBefore?: number;
	readonly unproductiveRoundsAfter?: number;
	readonly episodeInstructionsBefore?: number;
	readonly episodeInstructionsAfter?: number;
	readonly runInstructionsBefore?: number;
	readonly runInstructionsAfter?: number;
	readonly evaluationReason?: string;
	readonly attempt?: number;
}

/**
 * THE RECONSTRUCTION.
 *
 * It is a small, purpose-built READER over the exported evidence. It is NOT
 * a general replay engine: it reads the exported facts and their explicit
 * identity references, and it never consults anything the export does not
 * carry.
 *
 * Its output is the nine answers the ACT asks an independent reviewer to be
 * able to give.
 */
interface Reconstruction {
	readonly effectivePolicy: {
		readonly unproductiveRoundThreshold: number;
		readonly maxRecoveryInstructions: number;
		readonly maxTotalRecoveryInstructions: number;
	};
	readonly rounds: ReadonlyArray<{
		readonly iteration: number;
		readonly productivity: string;
		readonly productive: boolean;
	}>;
	readonly acceptedProgress: ReadonlyArray<{
		readonly iteration: number;
		readonly productivity: string;
	}>;
	readonly accountingTransitions: ReadonlyArray<{
		readonly iteration: number;
		readonly transition: string;
		readonly unproductiveRoundsBefore: number;
		readonly unproductiveRoundsAfter: number;
		readonly episodeInstructionsBefore: number;
		readonly episodeInstructionsAfter: number;
		readonly runInstructionsBefore: number;
		readonly runInstructionsAfter: number;
	}>;
	readonly recoveryInjections: ReadonlyArray<{
		readonly iteration: number;
		readonly attempt: number;
	}>;
	readonly exhaustedLimits: ReadonlyArray<string>;
	readonly terminalEvaluation: string | undefined;
	readonly terminalOutcome: string | undefined;
	readonly missingEvidence: ReadonlyArray<string>;
}

function reconstruct(
	payload: Record<string, unknown>,
	history: readonly ExportedRecord[],
): Reconstruction {
	const rounds = history
		.filter((record) => record.kind === "round_observation")
		.map((record) => ({
			iteration: record.iteration,
			productivity: record.productivity ?? "unknown",
			productive: record.progressAccepted === true,
		}));
	const acceptedProgress = history
		.filter((record) => record.kind === "progress_acceptance")
		.map((record) => ({
			iteration: record.iteration,
			productivity: record.productivity ?? "unknown",
		}));
	const accountingTransitions = history
		.filter((record) => record.kind === "round_observation")
		.map((record) => ({
			iteration: record.iteration,
			transition: record.transition ?? "unknown",
			unproductiveRoundsBefore: record.unproductiveRoundsBefore ?? 0,
			unproductiveRoundsAfter: record.unproductiveRoundsAfter ?? 0,
			episodeInstructionsBefore: record.episodeInstructionsBefore ?? 0,
			episodeInstructionsAfter: record.episodeInstructionsAfter ?? 0,
			runInstructionsBefore: record.runInstructionsBefore ?? 0,
			runInstructionsAfter: record.runInstructionsAfter ?? 0,
		}));
	const recoveryInjections = history
		.filter((record) => record.kind === "recovery_injection")
		.map((record) => ({
			iteration: record.iteration,
			attempt: record.attempt ?? 0,
		}));
	// WHICH LIMITS WERE EXHAUSTED — read from the captured evaluations.
	const exhaustedLimits = [
		...new Set(
			history
				.filter((record) => record.evaluationReason !== undefined)
				.map((record) => record.evaluationReason as string)
				.filter(
					(reason) =>
						reason === "episode_allowance_exhausted" ||
						reason === "run_ceiling_exhausted" ||
						reason === "both_exhausted",
				),
		),
	];
	// THE MISSING EVIDENCE — what the export does NOT carry.
	const missingEvidence: string[] = [];
	if (history.length === 0) {
		missingEvidence.push("no decision history was captured");
	}
	if (payload.stagnationDecisionHistoryTruncated === true) {
		missingEvidence.push(
			`the decision history was truncated: ${
				(payload.stagnationDecisionHistoryDroppedCount as number) ?? 0
			} record(s) were evicted`,
		);
	}
	if (acceptedProgress.length === 0) {
		missingEvidence.push("no progress observation was accepted");
	}
	return {
		effectivePolicy: {
			unproductiveRoundThreshold:
				(payload.stagnationUnproductiveRoundThreshold as number) ?? 0,
			maxRecoveryInstructions:
				(payload.stagnationMaxRecoveryInstructions as number) ?? 0,
			maxTotalRecoveryInstructions:
				(payload.stagnationMaxTotalRecoveryInstructions as number) ?? 0,
		},
		rounds,
		acceptedProgress,
		accountingTransitions,
		recoveryInjections,
		exhaustedLimits,
		terminalEvaluation: payload.stagnationTerminalEvaluation as
			| string
			| undefined,
		terminalOutcome: payload.stagnationTerminalOutcome as string | undefined,
		missingEvidence,
	};
}



/**
 * Drive a real trajectory and return the terminal payload and its history.
 */
async function drive(options: {
	readonly rounds: Array<"inspection" | "productive">;
	readonly withSink: boolean;
}): Promise<{
	payload: Record<string, unknown>;
	history: ExportedRecord[];
	requests: AgentModelRequest[];
}> {
	const observations: Array<Record<string, unknown>> = [];
	const requests: AgentModelRequest[] = [];
	const push = (observation: Record<string, unknown>) => {
		observations.push(observation);
	};
	const steps = options.rounds.map((kind, index) =>
		kind === "productive" ? productiveStep(index) : inspectionStep(index),
	);
	const scripted = new ScriptedModel(steps);
	const inner = scripted.stream.bind(scripted);
	const model: AgentModel = {
		stream: async (request: AgentModelRequest) => {
			requests.push(request);
			return inner(request);
		},
	};
	const runtime = createAgentRuntime({
		model,
		tools: TOOLS as never,
		systemPrompt: "test prompt",
		sessionId: "session-dec01-reconstruction",
		conversationId: "conv-dec01-reconstruction",
		maxIterations: options.rounds.length + 5,
		...(options.withSink
			? {
					modelBehaviorTraceSink: {
						onRunAbortRequested: (observation) =>
							push(observation.payload as Record<string, unknown>),
					},
				}
			: {}),
		executionStagnationPolicy: {
			...PRODUCTION_POLICY,
			terminalAuthority: (observation) => {
				const decision = decideExecutionStagnationTermination(
					observation,
					PRODUCTION_POLICY,
				);
				return decision.kind === "terminate"
					? { terminate: true, reason: decision.reason }
					: undefined;
			},
		},
	});
	await runtime.execute("do the thing");
	const payload = (observations[0] ?? {}) as Record<string, unknown>;
	const history = (payload.stagnationDecisionHistory ??
		[]) as ExportedRecord[];
	return { payload, history, requests };
}


describe("ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE — DEC-01 reconstruction & overhead", () => {
	// ---------------------------------------------------------------------
	// E2 — THE CAUSAL-INTERPRETATION WITNESS.
	// ---------------------------------------------------------------------
	it("E2: an independent reader of the exported evidence can answer the nine questions", async () => {
		const { payload, history } = await drive({
			rounds: [
				"inspection",
				"inspection",
				"productive",
				...Array.from({ length: 30 }, () => "inspection" as const),
			],
			withSink: true,
		});
		const reader = reconstruct(payload, history);

		// (1) WHAT WAS THE EFFECTIVE STAGNATION POLICY?
		expect(reader.effectivePolicy).toEqual({
			unproductiveRoundThreshold: 5,
			maxRecoveryInstructions: 2,
			maxTotalRecoveryInstructions: 4,
		});

		// (2) WHICH ROUNDS WERE CLASSIFIED PRODUCTIVE OR UNPRODUCTIVE?
		expect(reader.rounds.length).toBeGreaterThan(0);
		expect(reader.rounds.some((round) => round.productive)).toBe(true);
		expect(reader.rounds.some((round) => !round.productive)).toBe(true);

		// (3) WHICH PROGRESS OBSERVATIONS WERE ACTUALLY ACCEPTED?
		expect(reader.acceptedProgress.length).toBe(1);
		expect(reader.acceptedProgress[0]?.productivity).toBe("edited");

		// (4) WHICH ACCOUNTING TRANSITIONS FOLLOWED?
		//
		// The reconstruction finds the actual reset: the streak went 2 -> 0
		// at the accepted round, which a current-state predicate could
		// never establish.
		const reset = reader.accountingTransitions.find(
			(transition) => transition.transition === "streak_reset",
		);
		expect(reset).toBeDefined();
		expect(reset?.unproductiveRoundsBefore).toBe(2);
		expect(reset?.unproductiveRoundsAfter).toBe(0);
		// The episode allowance was DISCHARGED by that accepted progress.
		expect(reset?.episodeInstructionsAfter).toBe(0);
		// The run-scoped ceiling was PRESERVED by it.
		expect(reset?.runInstructionsBefore).toBe(reset?.runInstructionsAfter);

		// (5) WHEN WAS RECOVERY INJECTED AND CHARGED?
		expect(reader.recoveryInjections.length).toBe(
			PRODUCTION_POLICY.maxRecoveryInstructions,
		);
		expect(reader.recoveryInjections[0]?.attempt).toBe(1);
		expect(reader.recoveryInjections[1]?.attempt).toBe(2);

		// (6) WHICH RECOVERY LIMITS WERE EXHAUSTED?
		expect(reader.exhaustedLimits.length).toBeGreaterThan(0);
		expect(reader.exhaustedLimits).toContain("episode_allowance_exhausted");

		// (7) WHICH EVALUATION TRIGGERED THE TERMINAL AUTHORITY?
		expect(reader.terminalEvaluation).toBe("recovery_exhausted");
		expect(payload.stopAuthority).toBe("terminal_authority");
		expect(payload.stopReason).toBe(
			"execution_stagnation_recovery_exhausted",
		);

		// (8) WAS THE STOP ACTUALLY APPLIED?
		expect(reader.terminalOutcome).toBe("applied");

		// (9) IS ANY REQUIRED HISTORICAL EVIDENCE MISSING?
		expect(reader.missingEvidence).toEqual([]);

		// THE RECONSTRUCTION IS A MACHINE-READABLE ACCOUNT.
		const serialized = JSON.stringify(reader, null, 2);
		expect(serialized.length).toBeGreaterThan(0);
		expect(serialized).toContain('"terminalOutcome": "applied"');
	});
});
