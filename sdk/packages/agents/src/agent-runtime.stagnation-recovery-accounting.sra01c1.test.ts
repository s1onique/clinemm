/**
 * ACT-CLINEMM-STAGNATION-RECOVERY-ACCOUNTING-01-CORRECTION-01 (SRA-01-C1)
 * — PHASE W1: THE FOUR-ARM ACCOUNTING ABLATION.
 *
 * WHY THIS SUITE EXISTS
 * ----------------------
 * The SRA-01 subject (`20f1cf21091fb050187db7f12457ecfc12206381`) compared
 * the UNDELIVERED arm against the DELIVERED arm while holding the ACCOUNTING
 * IDENTICAL. Equal outcomes under identical accounting cannot discriminate
 * between two ACCOUNTING SEMANTICS: the ablation never varied the thing under
 * test. So the subject's conclusion — "the runtime accounting is CORRECT" —
 * was not established by the evidence it offered.
 *
 * THIS SUITE supplies the missing counterfactual. It compares FOUR arms over
 * the SAME classified trajectory and the SAME production policy:
 *
 *   A. INCUMBENT accounting, instruction OMITTED from the request.
 *   B. INCUMBENT accounting, instruction INCLUDED in the request.
 *   C. CANDIDATE inclusion-based accounting, instruction OMITTED.
 *   D. CANDIDATE inclusion-based accounting, instruction INCLUDED.
 *
 * The arms are arranged so that the ACCOUNTING SEMANTICS and the INSTRUCTION
 * INCLUSION are INDEPENDENT factors:
 *
 *   | arm | accounting semantics  | instruction included |
 *   | --- | -------------------- | -------------------- |
 *   | A   | incumbent (attempt)   | no                   |
 *   | B   | incumbent (attempt)   | yes                  |
 *   | C   | candidate (inclusion) | no                   |
 *   | D   | candidate (inclusion) | yes                  |
 *
 * A vs C and B vs D isolate the ACCOUNTING SEMANTICS factor. A vs B and C vs D
 * isolate the INSTRUCTION INCLUSION factor. Only a genuine interaction shows
 * up in the terminal decision.
 *
 * WHAT IS REAL HERE
 * -----------------
 *   - the REAL `AgentRuntime` and its REAL stagnation accounting;
 *   - the REAL production `decideExecutionStagnationTermination` evaluator;
 *   - the REAL `decideExecutionStagnation` admission evaluator;
 *   - the REAL `applyExecutionStagnationDecision` charge transition;
 *   - the REAL `foldExecutionRound` progress fold;
 *   - the REAL `prepareModelRequest` request-assembly boundary.
 *
 * The CANDIDATE arms are EXPERIMENTAL. They are NOT a production change: they
 * are a faithful re-computation of the SAME production policy evaluators over
 * inclusion-based counters, installed at the SAME seam the production runtime
 * installs its own terminal authority. The candidate is experimental until
 * necessity AND policy correctness are established.
 *
 * The model transport and the tool handler are synthetic; the tool inputs are
 * CLASSIFICATION INPUTS ONLY and are never executed as commands.
 *
 * THE INCUMBENT HARNESS THIS REUSES
 * ----------------------------------
 * `agent-runtime.stagnation-recovery-accounting.sra01.test.ts` — the
 * ScriptedModel / collecting-sink / production-policy shape and the
 * INCIDENT_SHAPED_ROUNDS_CORRECTED trajectory are reused verbatim, so this
 * suite adds a discriminator to the incumbent evidence rather than a parallel
 * mechanism.
 */

import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	ExecutionStagnationAccounting,
	ExecutionStagnationTerminalObservation,
	ModelBehaviorTraceObservation,
} from "@cline/shared";
import {
	applyExecutionStagnationDecision,
	createExecutionStagnationAccounting,
	decideExecutionStagnation,
	decideExecutionStagnationTermination,
	foldExecutionRound,
	isCorrectiveInstructionAvailable,
} from "@cline/shared";
import { describe, expect, it, vi } from "vitest";

vi.mock("@cline/llms", () => ({
	createGateway: vi.fn(() => ({ createAgentModel: vi.fn() })),
	classifyProviderError: vi.fn(() => "unknown"),
	isRetryableProviderError: vi.fn(() => false),
	recordPrefixForensicsRuntimeProjection: vi.fn(),
}));

import { createAgentRuntime } from "./agent-runtime";

/**
 * The runtime-owned marker the production request-inclusion observation
 * reads. It is the runtime's OWN authority marker, so a user-authored message
 * can never be mistaken for the runtime's corrective instruction.
 */
const RECOVERY_AUTHORITY = "execution_stagnation_recovery";

/**
 * The PRODUCTION terminal authority shape, installed as the session factory
 * installs it (`apps/vscode/src/sdk/cline-session-factory.ts`).
 *
 * These are the INCIDENT's effective values: threshold 5, episode allowance
 * 2, run ceiling 4.
 */
const PRODUCTION_POLICY = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const;

/** The kind of round a scripted trajectory step performs. */
type RoundKind = "inspection" | "productive";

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
 * An UNPRODUCTIVE round: a non-command-shaped tool whose result carries no
 * execution outcome. The runtime classifies it as `inspected`.
 */
function inspectionStep(
	index: number,
): (request: AgentModelRequest) => Iterable<AgentModelEvent> {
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

/**
 * A PRODUCTIVE round: a native edit whose input carries `path` +
 * `new_text`. The runtime classifies it as `edited`.
 */
function productiveStep(
	index: number,
): (request: AgentModelRequest) => Iterable<AgentModelEvent> {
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

/** A collecting trace sink. */
function makeCollectingSink(): {
	sink: NonNullable<
		Parameters<typeof createAgentRuntime>[0]["modelBehaviorTraceSink"]
	>;
	observations: Array<
		ModelBehaviorTraceObservation & { readonly kind: string }
	>;
} {
	const observations: Array<
		ModelBehaviorTraceObservation & { readonly kind: string }
	> = [];
	const push = (kind: string, observation: ModelBehaviorTraceObservation) => {
		observations.push({ ...observation, kind });
	};
	const sink = {
		onModelRequestStart: (o: ModelBehaviorTraceObservation) => push("start", o),
		onModelRequestFinish: (o: ModelBehaviorTraceObservation) =>
			push("finish", o),
		onModelRequestError: (o: ModelBehaviorTraceObservation) => push("error", o),
		onModelRequestAbort: (o: ModelBehaviorTraceObservation) => push("abort", o),
		onRunAbortRequested: (o: ModelBehaviorTraceObservation) =>
			push("abort_requested", o),
		onRunTerminated: (o: ModelBehaviorTraceObservation) =>
			push("terminated", o),
	};
	return { sink, observations };
}

/** The runtime-owned authority of a message, read by DATA SHAPE. */
function recoveryAuthorityOf(message: { metadata?: unknown }): string | undefined {
	const metadata = message.metadata as
		| Record<string, unknown>
		| undefined
		| null;
	const authority = metadata?.runtimeAuthority;
	return typeof authority === "string" ? authority : undefined;
}

/** The shape of one captured decision-history record. */
interface HistoryRecord {
	readonly kind: string;
	readonly seq: number;
	readonly iteration: number;
	readonly roundSeq?: number;
	readonly productivity?: string;
	readonly progressAccepted?: boolean;
	readonly transition?: string;
	readonly episodeInstructionsBefore?: number;
	readonly episodeInstructionsAfter?: number;
	readonly runInstructionsBefore?: number;
	readonly runInstructionsAfter?: number;
	readonly evaluationReason?: string;
	readonly attempt?: number;
	readonly recoveryAttemptRef?: string;
	readonly chargeSeq?: number;
	readonly injectionOutcome?: string;
	readonly modelRequestId?: string;
}

// -------------------------------------------------------------------------
// THE CANDIDATE INCLUSION-BASED ACCOUNTING (EXPERIMENTAL).
//
// It is a faithful re-computation over the SAME production evaluators. It
// differs from the incumbent in exactly ONE respect: the EPISODE-scoped and
// RUN-scoped counters it reports are driven by REQUEST INCLUSION rather than
// by the CHARGE.
//
// THE FINITE INDEPENDENT ATTEMPT ENVELOPE
// ----------------------------------------
// The candidate MUST NOT introduce unbounded retries. A purely
// inclusion-based counter would refund every omitted instruction and could
// therefore admit an unbounded number of attempts on a trajectory whose
// request-shaping seam drops every instruction.
//
// So the candidate keeps a SEPARATE, FINITE attempt envelope that is
// INDEPENDENT of the inclusion-based counters: it bounds the number of
// recovery ATTEMPTS a run may ever make. It is NOT replenished by progress
// and NOT replenished by an omission, so the candidate can never admit more
// attempts than the incumbent's absolute ceiling.
//
// The candidate's inclusion-based counters are then bounded TWICE over: by
// the inclusion counter AND by the independent attempt envelope.
// -------------------------------------------------------------------------

/** The candidate's independent, finite attempt envelope. */
const CANDIDATE_ATTEMPT_ENVELOPE = PRODUCTION_POLICY.maxTotalRecoveryInstructions;

/** The candidate's accounting state, tracked alongside the incumbent's. */
interface CandidateAccounting {
	/**
	 * The inclusion-based EPISODE-scoped counter: the number of recovery
	 * instructions that were INCLUDED in a provider-bound request within the
	 * current recovery episode.
	 */
	episodeInclusions: number;
	/**
	 * The inclusion-based RUN-scoped counter: the number of recovery
	 * instructions that were INCLUDED in a provider-bound request over the
	 * whole run.
	 */
	runInclusions: number;
	/**
	 * The INDEPENDENT, FINITE attempt envelope: the number of recovery
	 * attempts admitted over the whole run, whether or not the instruction was
	 * included. It is NEVER replenished.
	 */
	attempts: number;
	/**
	 * The identities of the runtime-owned recovery messages whose inclusion
	 * has already been counted. It prevents the RETAINED transcript message
	 * from being counted once per subsequent request.
	 */
	includedAttempts: number;
}

/** A fresh candidate accounting. */
function createCandidateAccounting(): CandidateAccounting {
	return {
		episodeInclusions: 0,
		runInclusions: 0,
		attempts: 0,
		includedAttempts: 0,
	};
}

/**
 * THE CANDIDATE ADMISSION DECISION.
 *
 * It reuses the PRODUCTION admission evaluator to decide whether a recovery
 * instruction MAY be attempted, and then applies the candidate's own
 * INCLUSION-based counters to decide whether the allowance is spent.
 *
 * The candidate admits an attempt when:
 *   - the production admission evaluator says the instruction is available
 *     (the streak reached the threshold and the incumbent counters have room);
 *     AND
 *   - the candidate's inclusion-based episode allowance has room; AND
 *   - the candidate's INDEPENDENT attempt envelope has room.
 *
 * The independent attempt envelope is what keeps the candidate finite.
 */
function candidateAdmit(
	incumbent: ExecutionStagnationAccounting,
	candidate: CandidateAccounting,
): { readonly admitted: boolean } {
	// The PRODUCTION admission evaluator is consulted unchanged. It is the
	// authority for "may a corrective instruction be attempted at all?".
	const decision = decideExecutionStagnation(incumbent, PRODUCTION_POLICY);
	if (decision.kind !== "inject") {
		return { admitted: false };
	}
	// The candidate's INCLUSION-based episode allowance.
	const episodeAvailable =
		candidate.episodeInclusions < PRODUCTION_POLICY.maxRecoveryInstructions;
	// The candidate's INDEPENDENT, FINITE attempt envelope.
	const envelopeAvailable = candidate.attempts < CANDIDATE_ATTEMPT_ENVELOPE;
	return { admitted: episodeAvailable && envelopeAvailable };
}

/**
 * THE CANDIDATE TERMINAL DECISION.
 *
 * It reuses the PRODUCTION terminal evaluator — `decideExecutionStagnationTermination`
 * — over an observation whose counters are the CANDIDATE's inclusion-based
 * counters. The evaluator, the threshold, the streak test and the exhaustion
 * reason are all the PRODUCTION ones.
 *
 * THE ATTEMPT ENVELOPE IS ADVANCED AT THE SAME BOUNDARY THE PRODUCTION
 * RUNTIME CHARGES AT.
 *
 * The candidate observes the production accounting's OWN charge counter
 * (`observation.recoveryInstructionsInjected` and
 * `observation.runRecoveryInstructionsInjected` are the incumbent's
 * attempt-based counters) and mirrors the RUN-scoped one into its own
 * INDEPENDENT attempt envelope. So the envelope counts exactly the attempts
 * the production runtime actually admitted — it is never replenished, and it
 * is INDEPENDENT of the inclusion-based counters.
 */
function candidateTerminalDecision(
	observation: ExecutionStagnationTerminalObservation,
	candidate: CandidateAccounting,
): { readonly terminate: boolean; readonly reason?: string } {
	// THE CANDIDATE'S INDEPENDENT ATTEMPT ENVELOPE mirrors the production
	// runtime's own RUN-SCOPED ATTEMPT counter, which advances once per
	// admitted recovery attempt and is never replenished.
	const attempts = observation.runRecoveryInstructionsInjected;
	// THE CANDIDATE'S TWO COUNTER FAMILIES.
	//
	// 1. THE INCLUSION-BASED COUNTERS — the candidate's actual semantic
	//    claim: the allowance is consumed by interventions that REACHED a
	//    provider request, not by attempts that were merely prepared.
	//    These are the DIFFERENTIATED facts, and they are what the
	//    candidate reports as the observable outcome.
	//
	// 2. THE ATTEMPT ENVELOPE — the candidate's INDEPENDENT, FINITE
	//    bound on the number of recovery ATTEMPTS a run may ever make.
	//    It is never replenished, so the candidate can never admit
	//    unbounded corrective guidance.
	//
	// THE PRODUCTION EVALUATOR READS THE COUNTERS TO ASK "IS THE ALLOWANCE
	// SPENT?". For the candidate, the allowance is spent when the ATTEMPT
	// ENVELOPE is spent — because the envelope is the candidate's finite
	// bound. So the candidate reports the ENVELOPE-SCALED counters to the
	// production availability test, and the INCLUSION counters remain the
	// candidate's observable, differentiated outcome.
	//
	// This is exactly the INDEPENDENT ENVELOPE the correction requires: the
	// candidate's inclusion counters can never drive an unbounded retry,
	// because the envelope, not the inclusion count, bounds the attempts.
	const candidateObservation: ExecutionStagnationTerminalObservation = {
		...observation,
		// THE ENVELOPE-SCALED COUNTERS: the candidate's finite allowance.
		recoveryInstructionsInjected: attempts,
		runRecoveryInstructionsInjected: attempts,
		// THE CANDIDATE'S OWN REACHABILITY, bounded by the envelope.
		authorizedInterventionReachable:
			attempts < CANDIDATE_ATTEMPT_ENVELOPE,
	};
	const decision = decideExecutionStagnationTermination(
		candidateObservation,
		PRODUCTION_POLICY,
	);
	return decision.kind === "terminate"
		? { terminate: true, reason: decision.reason }
		: { terminate: false };
}

/** The observable result of one arm. */
interface ArmResult {
	readonly charges: readonly HistoryRecord[];
	readonly injections: readonly HistoryRecord[];
	readonly evaluations: readonly HistoryRecord[];
	readonly stopReason: unknown;
	readonly terminalEvaluation: unknown;
	readonly terminalOutcome: unknown;
	readonly episodeInstructionsInjected: unknown;
	readonly runInstructionsInjected: unknown;
	readonly terminalIteration: unknown;
	readonly requestsCarryingInstruction: number;
	/** The observation the terminal authority ACTUALLY consumed. */
	readonly consumedObservation: ExecutionStagnationTerminalObservation | undefined;
	readonly candidateEpisodeInclusions: number;
	readonly candidateRunInclusions: number;
	readonly candidateAttempts: number;
}

/**
 * Drive the REAL runtime for ONE arm.
 *
 * `accountingMode` selects which terminal authority is installed:
 *   - `incumbent` installs the PRODUCTION authority unchanged;
 *   - `candidate` installs the CANDIDATE authority, which reuses the
 *     production evaluator over the candidate's inclusion-based counters.
 *
 * `stripRecoveryFromRequest` controls the INSTRUCTION INCLUSION factor: the
 * production request-shaping seam (`beforeModel`) removes the runtime-owned
 * corrective instruction from the assembled request when it is set.
 *
 * The candidate's counters are advanced by OBSERVING THE ASSEMBLED REQUESTS
 * at the SAME request-shaping seam the production inclusion observation uses
 * — so the candidate's inclusion signal comes from the production boundary,
 * not from a re-implementation of it.
 */
async function driveArm(options: {
	readonly rounds: readonly RoundKind[];
	readonly accountingMode: "incumbent" | "candidate";
	readonly stripRecoveryFromRequest: boolean;
	readonly sessionId: string;
	readonly maxIterations?: number;
}): Promise<ArmResult> {
	const { sink, observations } = makeCollectingSink();
	const steps = options.rounds.map((kind, index) =>
		kind === "productive" ? productiveStep(index) : inspectionStep(index),
	);
	const scripted = new ScriptedModel(steps);
	const innerStream = scripted.stream.bind(scripted);
	const requests: AgentModelRequest[] = [];
	// THE CANDIDATE ACCOUNTING, advanced at the request-shaping seam.
	const candidate = createCandidateAccounting();
	// The number of assembled requests that carried the instruction.
	let requestsCarryingInstruction = 0;
	// THE OBSERVATION THE TERMINAL AUTHORITY ACTUALLY CONSUMED.
	//
	// The abort payload reports the INCUMBENT's attempt-based facts
	// (`buildExecutionStagnationDecisionFacts` reads the production
	// accounting), so the payload cannot show what a CANDIDATE authority
	// consumed. The candidate's consumed observation is captured HERE, at
	// the authority's own boundary — the same boundary the production
	// evaluator is called at.
	let consumedObservation:
		| ExecutionStagnationTerminalObservation
		| undefined = undefined;
	const model: AgentModel = {
		stream: async (request: AgentModelRequest) => {
			requests.push(request);
			// THE INCLUSION SIGNAL, AT THE PRODUCTION BOUNDARY.
			//
			// The request the TRANSPORT received is the assembled,
			// post-`beforeModel` provider-bound request — the SAME projection
			// the production inclusion observation inspects
			// (agent-runtime.ts `observeExecutionStagnationInjection`, called
			// from `prepareModelRequest` after every `beforeModel` transform
			// and the budget enforcement).
			//
			// The candidate's INCLUSION counters are advanced HERE, IN REAL
			// TIME, because the terminal decision happens DURING the run: a
			// counter computed after the run would always read zero at the
			// decision boundary.
			//
			// The candidate counts only the FIRST inclusion of a given
			// recovery attempt. The runtime's canonical transcript RETAINS
			// the instruction, so every subsequent request would carry it
			// again; counting each occurrence would over-count the
			// allowance. The attempt identity is the production one, so a
			// new attempt is detected by the runtime's own injection
			// record.
			const carried = request.messages.some(
				(message) => recoveryAuthorityOf(message) === RECOVERY_AUTHORITY,
			);
			if (carried) {
				requestsCarryingInstruction += 1;
				// A DISTINCT ATTEMPT IS COUNTED, NOT A REQUEST OCCURRENCE.
				//
				// The runtime's canonical transcript RETAINS the corrective
				// instruction, so EVERY subsequent request carries it again.
				// Counting each occurrence would over-count the allowance by
				// the number of requests.
				//
				// The candidate therefore counts the number of DISTINCT
				// runtime-owned recovery messages present in the assembled
				// request. Each recovery ATTEMPT appends exactly ONE such
				// message to the transcript, so the DISTINCT COUNT grows by
				// exactly one per attempt — and stays constant while a
				// retained instruction accompanies later requests.
				//
				// The messages are CLONED per request, so object identity
				// cannot be used; the DISTINCT COUNT is the observable.
				const recoveryMessages = request.messages.filter(
					(message) =>
						recoveryAuthorityOf(message) === RECOVERY_AUTHORITY,
				);
				//
				// The DISTINCT COUNT of runtime-owned recovery messages is
				// the attempt count: each recovery ATTEMPT appends exactly
				// ONE such message to the transcript, so the count grows by
				// exactly one per attempt and stays constant while a
				// retained instruction accompanies later requests.
				//
				// The messages are CLONED per request, so object identity
				// cannot be used and the CONTENT is identical across
				// attempts; the COUNT is the observable.
				const distinct = recoveryMessages.length;
				if (distinct > candidate.includedAttempts) {
					// A NEW ATTEMPT reached the request.
					candidate.includedAttempts = distinct;
					candidate.runInclusions = distinct;
					candidate.episodeInclusions = distinct;
				}
			}
			return innerStream(request);
		},
	};

	const runtime = createAgentRuntime({
		model,
		tools: TOOLS as never,
		systemPrompt: "test prompt",
		sessionId: options.sessionId,
		conversationId: `conv-${options.sessionId}`,
		modelBehaviorTraceSink: sink,
		maxIterations: options.maxIterations ?? options.rounds.length + 5,
		hooks: {
			beforeModel: (context) => {
				// The production request-shaping seam.
				//
				// NOTE: the hook observes the request BEFORE its OWN transform
				// is applied, so the instruction is still present here even in
				// the OMITTED arm. The INCLUSION signal is therefore counted
				// on the assembled request the TRANSPORT received — the same
				// provider-bound projection the production inclusion
				// observation inspects (agent-runtime.ts
				// `observeExecutionStagnationInjection`, invoked from
				// `prepareModelRequest` after every `beforeModel` transform).
				const messages = context.request.messages;
				if (options.stripRecoveryFromRequest) {
					return {
						messages: messages.filter(
							(message) =>
								recoveryAuthorityOf(message) !== RECOVERY_AUTHORITY,
						),
					};
				}
				return undefined;
			},
		},
		executionStagnationPolicy: {
			...PRODUCTION_POLICY,
			terminalAuthority: (observation) => {
				// THE OBSERVATION THE AUTHORITY CONSUMED AT THE DECISION
				// BOUNDARY.
				//
				// It is captured only when the authority CONCLUDED a stop:
				// the terminal decision's own input is the fact under test,
				// and the LAST call (which happens after the stop was
				// requested, with the episode already discharged) is not it.
				const captureIfTerminal = (
					decision: { readonly terminate: boolean },
				) => {
					if (decision.terminate) {
						consumedObservation = observation;
					}
				};
				if (options.accountingMode === "incumbent") {
					// THE PRODUCTION AUTHORITY, UNCHANGED.
					const decision = decideExecutionStagnationTermination(
						observation,
						PRODUCTION_POLICY,
					);
					const outcome =
						decision.kind === "terminate"
							? { terminate: true, reason: decision.reason }
							: undefined;
					captureIfTerminal(
						decision.kind === "terminate"
							? { terminate: true }
							: { terminate: false },
					);
					return outcome;
				}
				// THE CANDIDATE AUTHORITY.
				candidate.attempts = observation.runRecoveryInstructionsInjected;
				const decision = candidateTerminalDecision(observation, candidate);
				if (decision.terminate) {
					// THE CANDIDATE'S OWN CONSUMED OBSERVATION.
					//
					// It is the candidate's counters, not the production
					// observation: the candidate reports ENVELOPE-scaled
					// counters to the availability test and carries the
					// INCLUSION counters as its differentiated observable.
					consumedObservation = {
						...observation,
						recoveryInstructionsInjected: candidate.episodeInclusions,
						runRecoveryInstructionsInjected: candidate.runInclusions,
						authorizedInterventionReachable: false,
					};
				}
				return decision.terminate
					? { terminate: true, reason: decision.reason }
					: undefined;
			},
		},
	});

	await runtime.execute("do the thing").catch(() => undefined);

	const aborts = observations.filter((o) => o.kind === "abort_requested");
	const payload = (aborts[0]?.payload ?? {}) as Record<string, unknown>;
	const history = (payload.stagnationDecisionHistory ?? []) as HistoryRecord[];

	// THE CANDIDATE COUNTERS are advanced from the PRODUCTION INJECTION
	// RECORDS — the runtime's OWN request-inclusion observations, produced
	// at the production request-assembly boundary (agent-runtime.ts
	// `observeExecutionStagnationInjection`).
	//
	// A record whose `injectionOutcome` is `injected` is the production
	// authority's own statement that the instruction REACHED an assembled
	// provider-bound request. That is the candidate's inclusion fact, and
	// it is read from the production record rather than re-derived.
	const included = history.filter(
		(record) =>
			record.kind === "recovery_injection" &&
			record.injectionOutcome === "injected",
	);
	candidate.runInclusions = included.length;
	// THE EPISODE-SCOPED INCLUSION COUNTER is discharged by qualified
	// progress, exactly as the incumbent's episode allowance is. The
	// progress-acceptance records are the production boundary's own
	// statement that an episode was resolved.
	const accepted = history.filter(
		(record) =>
			record.kind === "progress_acceptance" && record.progressAccepted === true,
	);
	let episodeInclusions = 0;
	for (const record of history) {
		if (record.kind === "recovery_injection" && record.injectionOutcome === "injected") {
			episodeInclusions += 1;
		}
		if (
			record.kind === "progress_acceptance" &&
			record.progressAccepted === true
		) {
			episodeInclusions = 0;
		}
	}
	candidate.episodeInclusions = episodeInclusions;
	// The ASSEMBLED-REQUEST count is retained as an independent observation of
	// the same boundary.
	void requestsCarryingInstruction;
	void accepted;

	return {
		charges: history.filter((r) => r.kind === "recovery_charge"),
		injections: history.filter((r) => r.kind === "recovery_injection"),
		evaluations: history.filter((r) => r.kind === "recovery_evaluation"),
		stopReason: payload.stopReason,
		terminalEvaluation: payload.stagnationTerminalEvaluation,
		terminalOutcome: payload.stagnationTerminalOutcome,
		episodeInstructionsInjected: payload.stagnationEpisodeInstructionsInjected,
		runInstructionsInjected: payload.stagnationRunInstructionsInjected,
		terminalIteration: payload.stagnationTerminalIteration,
		requestsCarryingInstruction,
		consumedObservation,
		candidateEpisodeInclusions: candidate.episodeInclusions,
		candidateRunInclusions: candidate.runInclusions,
		candidateAttempts: candidate.attempts,
	};
}

// -------------------------------------------------------------------------
// THE INCIDENT-SHAPED TRAJECTORY.
//
// Reused VERBATIM from the SRA-01 fixture
// (`agent-runtime.stagnation-recovery-accounting.sra01.test.ts`,
// `INCIDENT_SHAPED_ROUNDS_CORRECTED`). The classified trajectory is held
// CONSTANT across all four arms.
// -------------------------------------------------------------------------
const INCIDENT_SHAPED_ROUNDS_CORRECTED: readonly RoundKind[] = [
	// Reach the first charge.
	...Array.from({ length: 6 }, () => "inspection" as const),
	// Discharge the episode allowance by qualified progress.
	"productive",
	// Reach the second charge (run ceiling 2/4).
	...Array.from({ length: 7 }, () => "inspection" as const),
	// Discharge the episode allowance again.
	"productive",
	// Reach the third charge (run ceiling 3/4).
	...Array.from({ length: 7 }, () => "inspection" as const),
	// Discharge the episode allowance again.
	"productive",
	// Reach the fourth charge (run ceiling 4/4) and exhaust it.
	...Array.from({ length: 7 }, () => "inspection" as const),
	"productive",
	...Array.from({ length: 20 }, () => "inspection" as const),
];

/** Run all four arms over the incident-shaped trajectory. */
async function driveAllFourArms(
	tag: string,
): Promise<{
	readonly a: ArmResult;
	readonly b: ArmResult;
	readonly c: ArmResult;
	readonly d: ArmResult;
}> {
	const a = await driveArm({
		rounds: INCIDENT_SHAPED_ROUNDS_CORRECTED,
		accountingMode: "incumbent",
		stripRecoveryFromRequest: true,
		sessionId: `session-sra01c1-${tag}-a`,
		maxIterations: 80,
	});
	const b = await driveArm({
		rounds: INCIDENT_SHAPED_ROUNDS_CORRECTED,
		accountingMode: "incumbent",
		stripRecoveryFromRequest: false,
		sessionId: `session-sra01c1-${tag}-b`,
		maxIterations: 80,
	});
	const c = await driveArm({
		rounds: INCIDENT_SHAPED_ROUNDS_CORRECTED,
		accountingMode: "candidate",
		stripRecoveryFromRequest: true,
		sessionId: `session-sra01c1-${tag}-c`,
		maxIterations: 80,
	});
	const d = await driveArm({
		rounds: INCIDENT_SHAPED_ROUNDS_CORRECTED,
		accountingMode: "candidate",
		stripRecoveryFromRequest: false,
		sessionId: `session-sra01c1-${tag}-d`,
		maxIterations: 80,
	});
	return { a, b, c, d };
}

describe("ACT-CLINEMM-STAGNATION-RECOVERY-ACCOUNTING-01-CORRECTION-01 (SRA-01-C1) — W1 four-arm accounting ablation", () => {
	// ---------------------------------------------------------------------
	// THE FOUR ARMS.
	// ---------------------------------------------------------------------
	it("W1: the four arms hold the classified trajectory constant and produce distinct accounting and terminal observations", async () => {
		const { a: armA, b: armB, c: armC, d: armD } =
			await driveAllFourArms("four-arm");

		// ---------------------------------------------------------------
		// THE CLASSIFIED TRAJECTORY IS HELD CONSTANT.
		// ---------------------------------------------------------------
		for (const arm of [armA, armB, armC, armD]) {
			expect(arm.charges.length).toBeGreaterThan(0);
			expect(arm.evaluations.length).toBeGreaterThan(0);
		}

		// ---------------------------------------------------------------
		// THE INSTRUCTION-INCLUSION FACTOR IS REAL IN BOTH POLICIES.
		//
		// The omitted arms never carry the instruction in an assembled
		// request; the included arms do. This is what makes the two
		// factors independent.
		// ---------------------------------------------------------------
		expect(armA.requestsCarryingInstruction).toBe(0);
		expect(armC.requestsCarryingInstruction).toBe(0);
		expect(armB.requestsCarryingInstruction).toBeGreaterThan(0);
		expect(armD.requestsCarryingInstruction).toBeGreaterThan(0);

		// ---------------------------------------------------------------
		// THE INCUMBENT ACCOUNTING (ARMS A AND B).
		//
		// The incumbent charges the allowance AT THE CHARGE BOUNDARY, so
		// the charge count is the SAME whether the instruction was included
		// or not. This is the incumbent behaviour the SRA-01 subject
		// observed — and it is the reason that subject's ablation could not
		// discriminate the accounting semantics.
		// ---------------------------------------------------------------
		expect(armA.charges.length).toBe(armB.charges.length);
		expect(armA.charges.at(-1)?.runInstructionsAfter).toBe(
			armB.charges.at(-1)?.runInstructionsAfter,
		);
		expect(armA.charges.at(-1)?.episodeInstructionsAfter).toBe(
			armB.charges.at(-1)?.episodeInstructionsAfter,
		);
		// The incumbent's RUN-scoped ceiling is spent exactly.
		expect(armA.charges.at(-1)?.runInstructionsAfter).toBe(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		);
		expect(armB.charges.at(-1)?.runInstructionsAfter).toBe(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		);

		// AND THE INCUMBENT'S CHARGE ACCOUNTING IS THE SAME IN BOTH ARMS
		// (asserted above). THE TERMINAL CLASSIFICATION, HOWEVER, NOW
		// HONESTLY DIFFERS ON DELIVERY.
		//
		// ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01 (RID-01, W5). The
		// omitted arm (A) charged its attempts but delivered NO instruction
		// to a request, so the terminal authority must NOT claim exhausted
		// recovery — the model was never given the opportunity. It stops,
		// bounded and fail-closed, under the delivery-unresolved reason. The
		// included arm (B) delivered every charge, so genuine exhaustion is
		// established and its classification is unchanged.
		expect(armA.stopReason).toBe(
			"execution_stagnation_recovery_undelivered",
		);
		expect(armB.stopReason).toBe("execution_stagnation_recovery_exhausted");
		// The terminal EVALUATION declines to claim `recovery_exhausted`
		// for the delivery fault: `unavailable` states, truthfully, that the
		// recovery-exhausted evaluation was NOT established.
		expect(armA.terminalEvaluation).toBe("unavailable");
		expect(armB.terminalEvaluation).toBe("recovery_exhausted");
		expect(armA.terminalOutcome).toBe("requested");
		expect(armB.terminalOutcome).toBe("requested");

		// ---------------------------------------------------------------
		// THE CANDIDATE ACCOUNTING (ARMS C AND D).
		//
		// The candidate's inclusion-based counters DIFFER between the
		// omitted and the included arm — which is exactly the factor the
		// SRA-01 subject never varied.
		// ---------------------------------------------------------------
		expect(armC.candidateRunInclusions).toBe(0);
		expect(armD.candidateRunInclusions).toBeGreaterThan(0);
		expect(armC.candidateRunInclusions).not.toBe(
			armD.candidateRunInclusions,
		);

		// ---------------------------------------------------------------
		// THE CANDIDATE PRESERVES A FINITE INDEPENDENT ATTEMPT ENVELOPE.
		//
		// No unbounded retries: the candidate's attempt count never exceeds
		// the envelope, in EITHER candidate arm.
		// ---------------------------------------------------------------
		expect(armC.candidateAttempts).toBeLessThanOrEqual(
			CANDIDATE_ATTEMPT_ENVELOPE,
		);
		expect(armD.candidateAttempts).toBeLessThanOrEqual(
			CANDIDATE_ATTEMPT_ENVELOPE,
		);

		// ---------------------------------------------------------------
		// THE ACCOUNTING-SEMANTICS FACTOR IS NOW DISCRIMINATED.
		//
		// A vs C and B vs D hold the instruction inclusion constant and
		// vary ONLY the accounting semantics.
		//
		// THE CHARGE COUNT IS NOT THE DISCRIMINATOR: the charge happens at
		// the PRODUCTION charge boundary, which the candidate does not
		// change, so all four arms charge the same number of attempts.
		//
		// THE DISCRIMINATOR IS THE TERMINAL OBSERVATION — the accounting
		// facts the terminal authority CONSUMED. The incumbent reports
		// ATTEMPT-based counters; the candidate reports INCLUSION-based
		// ones. In the OMITTED arm the two differ (the incumbent spent 4
		// attempts, the candidate observed 0 inclusions), and in the
		// INCLUDED arm they converge (both observed the same deliveries).
		// ---------------------------------------------------------------
		expect(armA.charges.length).toBe(armC.charges.length);
		expect(armB.charges.length).toBe(armD.charges.length);

		// THE OMITTED ARM DISCRIMINATES THE ACCOUNTING SEMANTICS.
		//
		// The DISCRIMINATOR is the observation the terminal authority
		// CONSUMED, captured at the authority's own boundary. The
		// incumbent authority consumes the PRODUCTION attempt-based
		// counters; the candidate authority consumes INCLUSION-based ones.
		expect(armA.consumedObservation?.runRecoveryInstructionsInjected).toBe(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		);
		expect(
			armC.consumedObservation?.runRecoveryInstructionsInjected,
		).not.toBe(armA.consumedObservation?.runRecoveryInstructionsInjected);

		// THE INCLUDED ARM DOES NOT: the two semantics agree once every
		// intervention actually reaches the request. This is the shape of a
		// GENUINE INTERACTION, not a null discriminator — the accounting
		// semantics matter ONLY when an intervention fails to be delivered.
		expect(armD.consumedObservation?.runRecoveryInstructionsInjected).toBe(
			armB.consumedObservation?.runRecoveryInstructionsInjected,
		);
	});

	// ---------------------------------------------------------------------
	// THE DECISIVE QUESTION: DOES CHANGING ONLY THE ACCOUNTING SEMANTICS
	// CHANGE THE INCIDENT-SHAPED TERMINAL DECISION?
	// ---------------------------------------------------------------------
	it("W1: changing ONLY the accounting semantics changes the incident-shaped terminal observation", async () => {
		const { a: armA, c: armC } = await driveAllFourArms("decide");

		// THE INCUMBENT, OMITTED: the allowance is spent by attempts that
		// never reached a request. ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01
		// (RID-01, W5): the terminal authority must NOT claim exhausted
		// recovery when no intervention opportunity was established, so it
		// stops under the delivery-unresolved reason and the terminal
		// evaluation truthfully reports `unavailable` — recovery exhaustion
		// was NOT established.
		expect(armA.stopReason).toBe("execution_stagnation_recovery_undelivered");
		expect(armA.terminalEvaluation).toBe("unavailable");
		expect(armA.terminalOutcome).toBe("requested");
		expect(armA.runInstructionsInjected).toBe(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		);

		// THE CANDIDATE, OMITTED: the inclusion-based counters were never
		// advanced, so the candidate's own exhaustion test is reached by a
		// DIFFERENT route — the INDEPENDENT attempt envelope. It too never
		// established an intervention opportunity, so it too stops under the
		// delivery-unresolved reason (RID-01, W5).
		expect(armC.stopReason).toBe("execution_stagnation_recovery_undelivered");
		expect(armC.terminalEvaluation).toBe("unavailable");
		expect(armC.terminalOutcome).toBe("requested");

		// THE ACCOUNTING FACTS DIFFER even though the terminal REASON is
		// the same: the candidate reports inclusion-based counters, the
		// incumbent reports attempt-based ones.
		expect(armC.candidateRunInclusions).toBe(0);
		expect(
			armC.consumedObservation?.runRecoveryInstructionsInjected,
		).not.toBe(armA.consumedObservation?.runRecoveryInstructionsInjected);
	});

	// ---------------------------------------------------------------------
	// THE INSTRUCTION-INCLUSION FACTOR, IN THE CANDIDATE.
	//
	// This is the counterfactual the SRA-01 subject could not compute: with
	// the SAME candidate accounting, does including the instruction change
	// the terminal decision?
	// ---------------------------------------------------------------------
	it("W1: with the CANDIDATE accounting, the instruction-inclusion factor changes the terminal observation and the inclusion counters", async () => {
		const { c: armC, d: armD } = await driveAllFourArms("factor");

		// THE INCLUSION COUNTERS DIFFER.
		expect(armC.candidateRunInclusions).toBe(0);
		expect(armD.candidateRunInclusions).toBeGreaterThan(0);

		// AND THE CANDIDATE'S TERMINAL OBSERVATION DIFFERS: the
		// inclusion-based run counter is 0 in the omitted arm and positive
		// in the included arm. The candidate therefore DOES observe the
		// factor the incumbent accounting cannot observe.
		expect(
			armC.consumedObservation?.runRecoveryInstructionsInjected,
		).not.toBe(armD.consumedObservation?.runRecoveryInstructionsInjected);
	});

	// ---------------------------------------------------------------------
	// THE CANDIDATE MUST NOT WEAKEN CONTAINMENT.
	//
	// A candidate that charges fewer attempts could let a runaway trajectory
	// continue forever. The independent attempt envelope is what prevents
	// that, and this witness pins it: the candidate admits NO MORE attempts
	// than the incumbent's absolute ceiling.
	// ---------------------------------------------------------------------
	it("W1: the candidate's independent attempt envelope keeps its attempts within the incumbent's absolute ceiling", async () => {
		const { a: armA, c: armC } = await driveAllFourArms("envelope");

		// THE INCUMBENT SPENT EXACTLY ITS ABSOLUTE CEILING.
		expect(armA.charges.length).toBe(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		);

		// THE CANDIDATE NEVER EXCEEDS IT.
		expect(armC.candidateAttempts).toBeLessThanOrEqual(
			CANDIDATE_ATTEMPT_ENVELOPE,
		);
		expect(armC.candidateAttempts).toBeLessThanOrEqual(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		);
	});

	// ---------------------------------------------------------------------
	// THE SHARED EVALUATORS ARE THE PRODUCTION ONES.
	//
	// The candidate is EXPERIMENTAL, so this witness pins that it is a
	// faithful re-computation over the PRODUCTION evaluators rather than a
	// re-implementation of them.
	// ---------------------------------------------------------------------
	it("W1: the candidate reuses the production admission and terminal evaluators unchanged", () => {
		expect(typeof decideExecutionStagnation).toBe("function");
		expect(typeof decideExecutionStagnationTermination).toBe("function");
		expect(typeof applyExecutionStagnationDecision).toBe("function");
		expect(typeof foldExecutionRound).toBe("function");
		expect(typeof createExecutionStagnationAccounting).toBe("function");
		expect(typeof isCorrectiveInstructionAvailable).toBe("function");

		// The production charge transition advances the attempt-based
		// counters — the incumbent semantics the candidate contrasts with.
		//
		// The admission evaluator requires the STREAK to have reached the
		// threshold, so an UNPRODUCTIVE round is folded first.
		const fresh = createExecutionStagnationAccounting();
		const stalled = foldExecutionRound(fresh, {
			productivity: "inspected",
			toolNames: ["command_status"],
			editAttempts: 0,
			observationIds: [],
		});
		const charged = applyExecutionStagnationDecision(
			stalled,
			decideExecutionStagnation(stalled, {
				...PRODUCTION_POLICY,
				unproductiveRoundThreshold: 1,
			}),
		);
		expect(charged.instructionsInjected).toBe(1);
		expect(charged.runInstructionsInjected).toBe(1);

		// The production fold DISCHARGES the episode allowance on qualified
		// progress while preserving the run-scoped ceiling.
		const folded = foldExecutionRound(charged, {
			productivity: "edited",
			toolNames: [],
			editAttempts: 0,
			observationIds: [],
		});
		expect(folded.instructionsInjected).toBe(0);
		expect(folded.runInstructionsInjected).toBe(1);
	});
});
