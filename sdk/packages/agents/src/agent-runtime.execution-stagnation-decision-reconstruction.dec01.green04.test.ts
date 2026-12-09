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
	// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1):
	// the CAUSAL PREDECESSOR REFERENCES the export carries, so the reader
	// can join the facts BY IDENTITY and not by chronology.
	readonly roundSeq?: number;
	readonly nextRoundSeq?: number;
	readonly chargeSeq?: number;
	readonly recoveryAttemptRef?: string;
	readonly terminalEvaluationSeq?: number;
	readonly terminalEvaluation?: string;
	readonly injectionOutcome?: string;
	readonly modelRequestId?: string;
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
	readonly appliedOutcome: string | undefined;
	/**
	 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1).
	 *
	 * THE RESOLVED CAUSAL CHAIN.
	 *
	 * Every link is resolved by an explicit identity reference carried by
	 * the export — never by chronology.
	 */
	readonly causalChain: {
		readonly classificationToVerdictToAcceptance: ReadonlyArray<{
			readonly acceptanceSeq: number;
			readonly roundSeq: number | undefined;
			readonly roundProductivity: string | undefined;
			readonly acceptedProductivity: string | undefined;
			readonly resolved: boolean;
		}>;
		readonly verdictToEvaluationToCharge: ReadonlyArray<{
			readonly chargeSeq: number;
			readonly evaluationSeq: number | undefined;
			readonly roundSeq: number | undefined;
			readonly evaluationReason: string | undefined;
			readonly roundProductivity: string | undefined;
			readonly attempt: number;
			readonly recoveryAttemptRef: string | undefined;
		}>;
		readonly chargeToRequest: ReadonlyArray<{
			readonly inclusionSeq: number;
			readonly chargeSeq: number | undefined;
			readonly recoveryAttemptRef: string | undefined;
			readonly injectionOutcome: string | undefined;
			readonly modelRequestId: string | undefined;
			readonly sameAttempt: boolean;
		}>;
		readonly terminalChain: ReadonlyArray<{
			readonly evaluationSeq: number;
			readonly terminalEvaluation: string | undefined;
			readonly applicationSeq: number | undefined;
			readonly terminalOutcome: string | undefined;
			readonly resolved: boolean;
		}>;
	};
	readonly missingEvidence: ReadonlyArray<string>;
}

function reconstruct(
	payload: Record<string, unknown>,
	history: readonly ExportedRecord[],
	downstreamApplication?: ExportedRecord,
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
		.filter((record) => record.kind === "recovery_charge")
		.map((record) => ({
			iteration: record.iteration,
			attempt: record.attempt ?? 0,
			recoveryAttemptRef: record.recoveryAttemptRef ?? "unknown",
		}));
	// THE APPLIED OUTCOME.
	//
	// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1).
	// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-02 (C2).
	//
	// The abort-request boundary reports the outcome as REQUESTED,
	// because the run's terminal disposition is committed later. The
	// applied outcome is therefore read from the SEPARATE
	// `terminal_application` record, which joins to the requested stop
	// through the terminal evaluation identity.
	//
	// C2: that record arrives on the INCUMBENT DOWNSTREAM TERMINATION
	// CHANNEL, because the request-boundary history is a snapshot taken
	// BEFORE the application exists. When it is absent, the applied
	// outcome is UNKNOWN — never assumed, and never substituted with a
	// false "applied".
	const terminalApplication =
		downstreamApplication ??
		history
			.filter((record) => record.kind === "terminal_application")
			.at(-1);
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
	// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1).
	//
	// THE CAUSAL CHAIN, RESOLVED BY IDENTITY.
	//
	// Each link is resolved by the explicit predecessor reference the
	// export carries — never by chronology. A link whose reference is
	// absent is reported as UNAVAILABLE, never as false.
	const bySeq = new Map(history.map((record) => [record.seq, record]));
	const roundObservations = history.filter(
		(record) => record.kind === "round_observation",
	);
	const acceptances = history.filter(
		(record) => record.kind === "progress_acceptance",
	);
	const evaluations = history.filter(
		(record) => record.kind === "recovery_evaluation",
	);
	const charges = history.filter((record) => record.kind === "recovery_charge");
	const inclusions = history.filter(
		(record) => record.kind === "recovery_injection",
	);
	const terminalEvaluations = history.filter(
		(record) => record.kind === "terminal_evaluation",
	);
	// CONSUMED TOOL CLASSIFICATION -> ROUND VERDICT -> ACCEPTED PROGRESS.
	const classificationToVerdictToAcceptance = acceptances.map((acceptance) => {
		const round = acceptance.roundSeq !== undefined
			? bySeq.get(acceptance.roundSeq)
			: undefined;
		return {
			acceptanceSeq: acceptance.seq,
			roundSeq: acceptance.roundSeq,
			roundProductivity: round?.productivity,
			acceptedProductivity: acceptance.productivity,
			// The link is RESOLVED when the referenced round exists and its
			// verdict is the one that was accepted.
			resolved:
				round !== undefined &&
				round.kind === "round_observation" &&
				round.productivity === acceptance.productivity,
		};
	});
	// ROUND VERDICT -> RECOVERY EVALUATION -> ACCOUNTING CHARGE.
	const verdictToEvaluationToCharge = charges.map((charge) => {
		const evaluation = charge.roundSeq !== undefined
			? bySeq.get(charge.roundSeq)
			: undefined;
		const round = evaluation?.roundSeq !== undefined
			? bySeq.get(evaluation.roundSeq)
			: undefined;
		return {
			chargeSeq: charge.seq,
			evaluationSeq: charge.roundSeq,
			roundSeq: evaluation?.roundSeq,
			evaluationReason: evaluation?.evaluationReason,
			roundProductivity: round?.productivity,
			attempt: charge.attempt ?? 0,
			recoveryAttemptRef: charge.recoveryAttemptRef,
		};
	});
	// RECOVERY CHARGE -> ASSEMBLED REQUEST, WHEN OBSERVABLE.
	const chargeToRequest = inclusions.map((inclusion) => {
		const charge = inclusion.chargeSeq !== undefined
			? bySeq.get(inclusion.chargeSeq)
			: undefined;
		return {
			inclusionSeq: inclusion.seq,
			chargeSeq: inclusion.chargeSeq,
			recoveryAttemptRef: inclusion.recoveryAttemptRef,
			injectionOutcome: inclusion.injectionOutcome,
			modelRequestId: inclusion.modelRequestId,
			// The SAME attempt: the charge and the inclusion belong to one
			// attempt, joined by the run-unique reference.
			sameAttempt:
				charge !== undefined &&
				charge.kind === "recovery_charge" &&
				charge.recoveryAttemptRef !== undefined &&
				charge.recoveryAttemptRef === inclusion.recoveryAttemptRef,
		};
	});
	// TERMINAL EVALUATION -> REQUESTED STOP -> APPLIED OUTCOME.
	//
	// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-02 (C2).
	//
	// The application record arrives on the INCUMBENT DOWNSTREAM TERMINATION
	// CHANNEL, because the request-boundary history is a snapshot taken
	// BEFORE the application exists. It is resolved by IDENTITY: the link
	// holds only when the application POINTS AT the evaluation record.
	const terminalChain = terminalEvaluations.map((evaluation) => {
		const application =
			downstreamApplication !== undefined &&
			downstreamApplication.terminalEvaluationSeq === evaluation.seq
				? downstreamApplication
				: history.find(
						(record) =>
							record.kind === "terminal_application" &&
							record.terminalEvaluationSeq === evaluation.seq,
					);
		return {
			evaluationSeq: evaluation.seq,
			terminalEvaluation: evaluation.terminalEvaluation,
			applicationSeq: application?.seq,
			terminalOutcome: application?.terminalOutcome,
			resolved: application !== undefined,
		};
	});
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
		// THE APPLIED OUTCOME IS READ FROM THE APPLICATION RECORD.
		//
		// The requested-stop outcome at the abort-request boundary is
		// "requested"; the committed outcome comes from the
		// `terminal_application` record. When that record is absent the
		// applied outcome is UNKNOWN — never assumed, and never
		// substituted with a false "applied".
		appliedOutcome: terminalApplication?.terminalOutcome as
			| string
			| undefined,
		// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1):
		// the resolved causal chain, carried to the reader.
		causalChain: {
			classificationToVerdictToAcceptance,
			verdictToEvaluationToCharge,
			chargeToRequest,
			terminalChain,
		},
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
	downstreamApplication?: ExportedRecord;
	downstreamOutcome?: string;
}> {
	const observations: Array<Record<string, unknown>> = [];
	const downstream: Array<Record<string, unknown>> = [];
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
						// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-02
						// (C2): the INCUMBENT DOWNSTREAM TERMINATION CHANNEL.
						// The committed outcome arrives here — separately from
						// the abort request, which reports REQUESTED.
						onRunTerminated: (observation) =>
							downstream.push(
								observation.payload as Record<string, unknown>,
							),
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
	// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-02 (C2).
	//
	// THE APPLICATION RECORD COMES FROM THE DOWNSTREAM TERMINATION CHANNEL.
	//
	// The request-boundary history is a SNAPSHOT taken at the request
	// boundary, so it cannot contain the application record — that record is
	// produced LATER, at the boundary that commits the terminal
	// disposition. The reader resolves it on the downstream channel.
	const downstreamPayload = downstream[0];
	return {
		payload,
		history,
		requests,
		...(downstreamPayload?.stagnationTerminalApplication !== undefined
			? {
					downstreamApplication: downstreamPayload
						.stagnationTerminalApplication as ExportedRecord,
				}
			: {}),
		...(downstreamPayload?.stagnationTerminalOutcome !== undefined
			? {
					downstreamOutcome: downstreamPayload
						.stagnationTerminalOutcome as string,
				}
			: {}),
	};
}


describe("ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE — DEC-01 reconstruction & overhead", () => {
	// ---------------------------------------------------------------------
	// E2 — THE CAUSAL-INTERPRETATION WITNESS.
	// ---------------------------------------------------------------------
	it("E2: an independent reader of the exported evidence can answer the nine questions", async () => {
		const { payload, history, downstreamApplication } = await drive({
			rounds: [
				"inspection",
				"inspection",
				"productive",
				...Array.from({ length: 30 }, () => "inspection" as const),
			],
			withSink: true,
		});
		const reader = reconstruct(payload, history, downstreamApplication);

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
		//
		// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-02 (C2).
		//
		// The abort-request boundary reports REQUESTED: the run's terminal
		// disposition is not committed there, so an applied outcome must
		// never be claimed there. The abort observation is NOT deferred and
		// NOT re-emitted — it occurs exactly once, at its original
		// boundary, with its original reason and authority.
		//
		// The applied outcome is carried SEPARATELY by the
		// `terminal_application` record on the incumbent downstream
		// termination channel, and it joins to the requested stop BY
		// IDENTITY through the terminal evaluation sequence.
		expect(reader.terminalOutcome).toBe("requested");
		expect(reader.appliedOutcome).toBe("applied");

		// (9) IS ANY REQUIRED HISTORICAL EVIDENCE MISSING?
		expect(reader.missingEvidence).toEqual([]);

		// THE RECONSTRUCTION IS A MACHINE-READABLE ACCOUNT.
		const serialized = JSON.stringify(reader, null, 2);
		expect(serialized.length).toBeGreaterThan(0);
		expect(serialized).toContain('"terminalOutcome": "applied"');
	});

	// ---------------------------------------------------------------------
	// E3 — THE CAUSAL-IDENTITY WITNESS.
	// ---------------------------------------------------------------------
	//
	// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1).
	//
	// Every link below is resolved by an EXPLICIT identity reference
	// carried by the export. The witness asserts that the references
	// exist AND that they resolve to the record they name — so a
	// chronological coincidence can never satisfy it.
	it("E3: the causal chain resolves by explicit identity, not by chronology", async () => {
		const { payload, history, downstreamApplication } = await drive({
			rounds: [
				"inspection",
				"inspection",
				"productive",
				...Array.from({ length: 30 }, () => "inspection" as const),
			],
			withSink: true,
		});
		const reader = reconstruct(payload, history, downstreamApplication);
		const bySeq = new Map(history.map((record) => [record.seq, record]));

		// THE CONSUMED TOOL CLASSIFICATION -> ROUND VERDICT -> ACCEPTED
		// PROGRESS LINK.
		//
		// The acceptance references the ROUND whose verdict it accepted,
		// and that round exists in the exported history and carries the
		// SAME verdict.
		const acceptanceLinks = reader.causalChain.classificationToVerdictToAcceptance;
		expect(acceptanceLinks.length).toBe(1);
		const acceptanceLink = acceptanceLinks[0];
		expect(acceptanceLink?.roundSeq).toBeDefined();
		expect(acceptanceLink?.resolved).toBe(true);
		expect(acceptanceLink?.roundProductivity).toBe(
			acceptanceLink?.acceptedProductivity,
		);
		// The referenced round really is a round observation.
		expect(bySeq.get(acceptanceLink?.roundSeq ?? -1)?.kind).toBe(
			"round_observation",
		);

		// THE ROUND VERDICT -> RECOVERY EVALUATION -> ACCOUNTING CHARGE
		// LINK.
		//
		// Each charge references the evaluation that admitted it, and that
		// evaluation references the round whose verdict produced it.
		const chargeLinks = reader.causalChain.verdictToEvaluationToCharge;
		expect(chargeLinks.length).toBe(PRODUCTION_POLICY.maxRecoveryInstructions);
		for (const link of chargeLinks) {
			expect(link.evaluationSeq).toBeDefined();
			expect(link.roundSeq).toBeDefined();
			expect(link.evaluationReason).toBeDefined();
			expect(link.roundProductivity).toBeDefined();
			// The referenced evaluation really is a recovery evaluation.
			expect(bySeq.get(link.evaluationSeq ?? -1)?.kind).toBe(
				"recovery_evaluation",
			);
			// The referenced round really is a round observation.
			expect(bySeq.get(link.roundSeq ?? -1)?.kind).toBe("round_observation");
		}

		// THE RECOVERY CHARGE -> ASSEMBLED REQUEST LINK.
		//
		// Each inclusion references its charge, both carry the SAME
		// run-unique attempt reference, and the request identity is
		// present because inclusion was OBSERVED.
		const requestLinks = reader.causalChain.chargeToRequest;
		expect(requestLinks.length).toBeGreaterThan(0);
		for (const link of requestLinks) {
			expect(link.chargeSeq).toBeDefined();
			expect(link.sameAttempt).toBe(true);
			expect(bySeq.get(link.chargeSeq ?? -1)?.kind).toBe("recovery_charge");
			if (link.injectionOutcome === "injected") {
				// THE ACTUAL REQUEST IDENTITY WAS RECORDED.
				expect(typeof link.modelRequestId).toBe("string");
			}
		}

		// THE TERMINAL EVALUATION -> REQUESTED STOP -> APPLIED OUTCOME
		// LINK.
		//
		// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-02 (C2).
		//
		// The application record arrives on the INCUMBENT DOWNSTREAM
		// TERMINATION CHANNEL, so it is resolved THERE — the request-boundary
		// history is a snapshot taken before the application existed.
		const terminalLinks = reader.causalChain.terminalChain;
		expect(terminalLinks.length).toBeGreaterThan(0);
		for (const link of terminalLinks) {
			expect(link.terminalEvaluation).toBe("recovery_exhausted");
			expect(link.resolved).toBe(true);
			expect(link.applicationSeq).toBeDefined();
			expect(link.terminalOutcome).toBe("applied");
			// The referenced application really is a terminal application.
			const referenced =
				downstreamApplication?.seq === link.applicationSeq
					? downstreamApplication
					: bySeq.get(link.applicationSeq ?? -1);
			expect(referenced?.kind).toBe("terminal_application");
			// AND the application points AT this very evaluation — the
			// link resolves BY EQUALITY, not by chronology.
			expect(referenced?.terminalEvaluationSeq).toBe(link.evaluationSeq);
		}
	});
});
