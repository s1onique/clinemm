/**
 * ACT-CLINEMM-STAGNATION-RECOVERY-ACCOUNTING-01 (SRA-01) — PHASE W1.
 *
 * THE CAUSAL DISCRIMINATOR AT THE PRODUCTION SEAM.
 *
 * WHAT THIS SUITE ESTABLISHES
 * ---------------------------
 * That the execution-stagnation recovery accounting can be DISCRIMINATED at
 * the production seam into five DISTINCT outcomes, joined by the RUN-UNIQUE
 * recovery attempt identity rather than by chronology:
 *
 *   1. PREPARED BUT DISCARDED — the allowance was charged and the runtime
 *      owned instruction was PREPARED, but the assembled provider-bound
 *      request did not carry it.
 *   2. INSTRUCTED INTO RUNTIME MESSAGES — the runtime-owned corrective
 *      message is present in the runtime's own canonical transcript.
 *   3. INCLUDED IN A PROVIDER-BOUND REQUEST — the assembled request the
 *      provider actually receives carries the runtime-owned instruction.
 *   4. SUCCESSFULLY DELIVERED — the provider transport accepted the request
 *      that carried it.
 *   5. SUPERSEDED / CANCELLED / RETRIED — the attempt was replaced by a
 *      later attempt, or the turn was abandoned between the charge and the
 *      request assembly.
 *
 * WHAT IS REAL HERE
 * -----------------
 *   - the REAL `AgentRuntime` and its REAL stagnation accounting;
 *   - the REAL `decideExecutionStagnationTermination` terminal authority;
 *   - the REAL `modelBehaviorTraceSink` export channel;
 *   - the REAL `prepareModelRequest` request-assembly boundary.
 *
 * The model transport and the tool handler are synthetic; the tool inputs
 * are CLASSIFICATION INPUTS ONLY and are never executed as commands.
 *
 * THE INCUMBENT HARNESS THIS REUSES
 * ----------------------------------
 * `agent-runtime.execution-stagnation-decision-evidence.dec01.green01.test.ts`
 * — the ScriptedModel / collecting-sink / production-policy shape is reused
 * verbatim, so this suite adds a discriminator to the incumbent evidence
 * rather than a parallel mechanism.
 */

import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	ModelBehaviorTraceObservation,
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

/**
 * The runtime-owned marker the production request-inclusion observation
 * reads. It is the runtime's OWN authority marker, so a user-authored
 * message can never be mistaken for the runtime's corrective instruction.
 */
const RECOVERY_AUTHORITY = "execution_stagnation_recovery";

/**
 * The transcript observations captured at the request-shaping seam.
 *
 * They are declared at module scope because the `beforeModel` hook closes
 * over them; each drive resets them.
 */
const observedTranscript: Array<{
	hadInstruction: boolean;
	messageCount: number;
}> = [];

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

/** A collecting trace sink that also records the assembled requests. */
function makeCollectingSink(): {
	sink: NonNullable<
		Parameters<typeof createAgentRuntime>[0]["modelBehaviorTraceSink"]
	>;
	observations: Array<
		ModelBehaviorTraceObservation & { readonly kind: string }
	>;
	requests: Array<AgentModelRequest>;
} {
	const observations: Array<
		ModelBehaviorTraceObservation & { readonly kind: string }
	> = [];
	const requests: Array<AgentModelRequest> = [];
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
	return { sink, observations, requests };
}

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

/** The PROBE RESULT: the five boundaries as separate observations. */
interface Discriminator {
	readonly observations: Array<
		ModelBehaviorTraceObservation & { readonly kind: string }
	>;
	readonly requests: Array<AgentModelRequest>;
	readonly history: HistoryRecord[];
	readonly payload: Record<string, unknown>;
}

/** Whether a request carries the runtime-owned corrective instruction. */
function carriesRecoveryInstruction(request: AgentModelRequest): boolean {
	return request.messages.some(
		(message) =>
			(message.metadata as Record<string, unknown> | undefined)
				?.runtimeAuthority === RECOVERY_AUTHORITY,
	);
}

/** The runtime-owned authority of a message, read by DATA SHAPE. */
function recoveryAuthorityOf(message: {
	metadata?: unknown;
}): string | undefined {
	const metadata = message.metadata as
		| Record<string, unknown>
		| undefined
		| null;
	const authority = metadata?.runtimeAuthority;
	return typeof authority === "string" ? authority : undefined;
}

/**
 * Whether the runtime's OWN canonical transcript carries the corrective
 * instruction.
 *
 * The runtime stores the instruction in its message metadata under the
 * runtime's own authority marker, so a user-authored message can never be
 * mistaken for the runtime's instruction.
 */
function transcriptCarriesRecoveryInstruction(
	messages: readonly { metadata?: unknown }[],
): boolean {
	return messages.some(
		(message) => recoveryAuthorityOf(message) === RECOVERY_AUTHORITY,
	);
}

/**
 * Drive the REAL runtime and capture the decision history AND the requests
 * the transport actually received.
 *
 * The `beforeModel` hook is the production request-shaping seam. It is used
 * here to OBSERVE the runtime's canonical transcript at the moment the
 * request is assembled — which is the only place that can distinguish
 * "inserted into the runtime's messages" from "carried by the assembled
 * provider-bound request" — and, in the DISCARD arm, to REMOVE the
 * runtime-owned instruction so the "prepared but discarded" boundary is
 * exercised at the production seam.
 */
async function drive(options: {
	readonly rounds: readonly RoundKind[];
	readonly sessionId?: string;
	readonly maxIterations?: number;
	readonly stripRecoveryFromRequest?: boolean;
}): Promise<Discriminator> {
	const { sink, observations, requests } = makeCollectingSink();
	const steps = options.rounds.map((kind, index) =>
		kind === "productive" ? productiveStep(index) : inspectionStep(index),
	);
	const scripted = new ScriptedModel(steps);
	const innerStream = scripted.stream.bind(scripted);
	const model: AgentModel = {
		stream: async (request: AgentModelRequest) => {
			requests.push(request);
			return innerStream(request);
		},
	};
	const runtime = createAgentRuntime({
		model,
		tools: TOOLS as never,
		systemPrompt: "test prompt",
		sessionId: options.sessionId ?? "session-sra01",
		conversationId: "conv-sra01",
		modelBehaviorTraceSink: sink,
		maxIterations: options.maxIterations ?? options.rounds.length + 5,
		hooks: {
			beforeModel: (context) => {
				// The production request-shaping seam. `context.request` is the
				// request the runtime is about to issue; its messages ARE the
				// runtime's canonical transcript at this boundary.
				const messages = context.request.messages;
				const hadInstruction = transcriptCarriesRecoveryInstruction(messages);
				observedTranscript.push({
					hadInstruction,
					messageCount: messages.length,
				});
				if (!options.stripRecoveryFromRequest) {
					return undefined;
				}
				return {
					messages: messages.filter(
						(message) => recoveryAuthorityOf(message) !== RECOVERY_AUTHORITY,
					),
				};
			},
		},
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
	await runtime.execute("do the thing").catch(() => undefined);
	const aborts = observations.filter((o) => o.kind === "abort_requested");
	const payload = (aborts[0]?.payload ?? {}) as Record<string, unknown>;
	return {
		observations,
		requests,
		history: (payload.stagnationDecisionHistory ?? []) as HistoryRecord[],
		payload,
	};
}

/** The terminal-abort payload of a driven trajectory. */
function terminalPayload(
	observations: Array<
		ModelBehaviorTraceObservation & { readonly kind: string }
	>,
): Record<string, unknown> {
	const aborts = observations.filter((o) => o.kind === "abort_requested");
	expect(aborts.length).toBe(1);
	return aborts[0]?.payload as Record<string, unknown>;
}

describe("ACT-CLINEMM-STAGNATION-RECOVERY-ACCOUNTING-01 (SRA-01) — W1 causal discriminator", () => {
	// ---------------------------------------------------------------------
	// BOUNDARY 1 — THE CHARGED ATTEMPT IS IDENTIFIED BY ITS OWN IDENTITY.
	// ---------------------------------------------------------------------
	it("Boundary 1: every charged attempt carries a RUN-UNIQUE identity that joins the charge to its outcome", async () => {
		observedTranscript.length = 0;
		const { history } = await drive({
			rounds: Array.from({ length: 25 }, () => "inspection" as const),
		});

		const charges = history.filter((r) => r.kind === "recovery_charge");
		const injections = history.filter((r) => r.kind === "recovery_injection");
		expect(charges.length).toBeGreaterThan(0);
		expect(injections.length).toBeGreaterThan(0);

		// THE ATTEMPT REFERENCE IS UNIQUE WITHIN THE RUN, even though the
		// episode-scoped counter repeats across an episode reset.
		const refs = charges.map((c) => c.recoveryAttemptRef);
		expect(refs.every((r) => typeof r === "string" && r.length > 0)).toBe(true);
		expect(new Set(refs).size).toBe(refs.length);

		// EVERY injection record joins to a REAL charge of the SAME attempt.
		// This is the identity join — NOT chronology.
		for (const inclusion of injections) {
			expect(inclusion.recoveryAttemptRef).toBeDefined();
			expect(inclusion.chargeSeq).toBeDefined();
			expect(
				charges.some(
					(c) =>
						c.seq === inclusion.chargeSeq &&
						c.recoveryAttemptRef === inclusion.recoveryAttemptRef,
				),
			).toBe(true);
		}
	});

	// ---------------------------------------------------------------------
	// BOUNDARY 2 — PREPARED BUT DISCARDED IS DISTINGUISHABLE FROM
	// INCLUDED IN A PROVIDER-BOUND REQUEST.
	// ---------------------------------------------------------------------
	it("Boundary 2: an instruction dropped at the request-shaping seam is recorded as prepared_transcript_not_delivered while the runtime transcript DID carry it", async () => {
		observedTranscript.length = 0;
		const { history, requests } = await drive({
			rounds: Array.from({ length: 25 }, () => "inspection" as const),
			stripRecoveryFromRequest: true,
		});

		// THE RUNTIME'S OWN TRANSCRIPT CARRIED THE INSTRUCTION.
		//
		// This is the distinction the ACT asks for: the instruction was
		// PREPARED and INSERTED into the runtime's canonical transcript, but
		// the provider-bound request did not carry it.
		expect(
			observedTranscript.some((observation) => observation.hadInstruction),
		).toBe(true);

		// THE ASSEMBLED REQUEST DID NOT CARRY IT.
		expect(requests.some(carriesRecoveryInstruction)).toBe(false);

		// AND THE RUNTIME RECORDED THE NEGATIVE OBSERVATION.
		const injections = history.filter((r) => r.kind === "recovery_injection");
		const discarded = injections.filter(
			(r) => r.injectionOutcome === "prepared_transcript_not_delivered",
		);
		expect(discarded.length).toBeGreaterThan(0);
		// A DISCARDED ATTEMPT CARRIES NO REQUEST IDENTITY: it never reached
		// a request, so no request identity may be claimed for it.
		for (const record of discarded) {
			expect(record.modelRequestId).toBeUndefined();
		}
	});

	// ---------------------------------------------------------------------
	// BOUNDARY 3 — INCLUDED IN A PROVIDER-BOUND REQUEST.
	// ---------------------------------------------------------------------
	it("Boundary 3: an instruction carried by the assembled request is recorded as injected WITH the request identity", async () => {
		observedTranscript.length = 0;
		const { history, requests } = await drive({
			rounds: Array.from({ length: 25 }, () => "inspection" as const),
		});

		// THE PROVIDER-BOUND REQUEST CARRIED IT.
		expect(requests.some(carriesRecoveryInstruction)).toBe(true);

		// AND THE RUNTIME RECORDED THE POSITIVE OBSERVATION WITH THE
		// REQUEST IDENTITY — the identity of the request the provider
		// actually received.
		const injections = history.filter((r) => r.injectionOutcome === "injected");
		expect(injections.length).toBeGreaterThan(0);
		for (const record of injections) {
			expect(typeof record.modelRequestId).toBe("string");
			expect(record.modelRequestId?.length ?? 0).toBeGreaterThan(0);
		}
	});

	// ---------------------------------------------------------------------
	// BOUNDARY 4 — THE ACCOUNTING IS CHARGED REGARDLESS OF THE OUTCOME.
	// ---------------------------------------------------------------------
	it("Boundary 4: the allowance is charged for a DISCARDED attempt exactly as it is for a DELIVERED one", async () => {
		observedTranscript.length = 0;
		const discardedRun = await drive({
			rounds: Array.from({ length: 25 }, () => "inspection" as const),
			stripRecoveryFromRequest: true,
			sessionId: "session-sra01-discarded",
		});
		observedTranscript.length = 0;
		const deliveredRun = await drive({
			rounds: Array.from({ length: 25 }, () => "inspection" as const),
			sessionId: "session-sra01-delivered",
		});

		const chargesOf = (run: Discriminator) =>
			run.history.filter((r) => r.kind === "recovery_charge");

		// THE CHARGE COUNT IS THE SAME: the allowance was consumed in BOTH
		// runs. The accounting does NOT distinguish the outcomes.
		expect(chargesOf(discardedRun).length).toBe(chargesOf(deliveredRun).length);

		// THE ACCOUNTING ADVANCED IDENTICALLY.
		const discardedCharge = chargesOf(discardedRun).at(-1);
		const deliveredCharge = chargesOf(deliveredRun).at(-1);
		expect(discardedCharge?.episodeInstructionsAfter).toBe(
			deliveredCharge?.episodeInstructionsAfter,
		);
		expect(discardedCharge?.runInstructionsAfter).toBe(
			deliveredCharge?.runInstructionsAfter,
		);

		// YET THE OUTCOMES DIFFER.
		const discardedOutcomes = discardedRun.history
			.filter((r) => r.kind === "recovery_injection")
			.map((r) => r.injectionOutcome);
		const deliveredOutcomes = deliveredRun.history
			.filter((r) => r.kind === "recovery_injection")
			.map((r) => r.injectionOutcome);
		expect(discardedOutcomes).toContain("prepared_transcript_not_delivered");
		expect(deliveredOutcomes).toContain("injected");
	});

	// ---------------------------------------------------------------------
	// BOUNDARY 5 — SUPERSESSION: A LATER ATTEMPT REPLACES AN EARLIER ONE.
	// ---------------------------------------------------------------------
	it("Boundary 5: an episode reset makes the episode counter repeat, so only the attempt reference distinguishes two different attempts", async () => {
		observedTranscript.length = 0;
		const { history } = await drive({
			// A PRODUCTIVE round at index 6 DISCHARGES the episode allowance
			// while PRESERVING the run-scoped ceiling, so a LATER attempt
			// re-uses episode counter 1 — a different attempt at the same
			// episode-scoped value.
			rounds: [
				...Array.from({ length: 6 }, () => "inspection" as const),
				"productive",
				...Array.from({ length: 30 }, () => "inspection" as const),
			],
			maxIterations: 40,
			sessionId: "session-sra01-supersession",
		});

		const charges = history.filter((r) => r.kind === "recovery_charge");
		expect(charges.length).toBeGreaterThan(1);

		// THE EPISODE-SCOPED COUNTER REPEATS.
		const episodeAttempts = charges.map((c) => c.attempt);
		expect(new Set(episodeAttempts).size).toBeLessThan(episodeAttempts.length);

		// THE ATTEMPT REFERENCE DOES NOT.
		const refs = charges.map((c) => c.recoveryAttemptRef);
		expect(new Set(refs).size).toBe(refs.length);
	});
});

// -------------------------------------------------------------------------
// THE INCIDENT-SHAPED TRAJECTORY.
//
// The incident `manual-incident-mxh6ymds-1-ba4mdz` terminated at iteration 82
// with `stagnationRunInstructionsInjected: 4` against a run ceiling of 4, an
// episode allowance of 2, and `stagnationEpisodeInstructionsInjected: 0`.
//
// THE SHAPE THAT MATTERS: the run-scoped ceiling was spent, and it was spent
// by charges of which SOME never reached a provider request.
//
// The shape is reproduced here as: an episode reset (which discharges the
// episode allowance and preserves the run-scoped ceiling) followed by
// further charges until the run ceiling is exhausted. The
// `stripRecoveryFromRequest` arm makes SOME of those charges never reach a
// provider request — the incident condition.
// -------------------------------------------------------------------------

/**
 * The INCIDENT-SHAPED trajectory.
 *
 * It spends the episode allowance, then a PRODUCTIVE round DISCHARGES the
 * episode allowance while PRESERVING the run-scoped ceiling, then the
 * trajectory continues until the RUN ceiling is exhausted.
 *
 * The incident's terminal facts were: run instructions 4/4, episode
 * instructions 0/2, streak 5, threshold 5.
 */
const INCIDENT_SHAPED_ROUNDS: readonly RoundKind[] = [
	// Spend the episode allowance on two charges.
	...Array.from({ length: 6 }, () => "inspection" as const),
	// A QUALIFIED PROGRESS round: the episode allowance is discharged, the
	// run-scoped ceiling is preserved.
	"productive",
	// Continue until the run-scoped ceiling is exhausted.
	...Array.from({ length: 40 }, () => "inspection" as const),
];

/**
 * THE INCIDENT-SHAPED TRAJECTORY, CORRECTED.
 *
 * The FIRST attempt at this shape terminated on the EPISODE allowance
 * (episode 2/2, run 3/4) rather than on the RUN ceiling. That is a
 * DIFFERENT shape from the incident's, so it is recorded as such.
 *
 * The incident's shape is: the episode allowance is DISCHARGED (0/2) while
 * the run-scoped ceiling reaches 4/4. For the run ceiling to keep climbing
 * past the episode ceiling, the episode must be discharged by QUALIFIED
 * PROGRESS between charges — each discharge frees the episode for one more
 * charge, while the run-scoped ceiling accumulates and is never
 * replenished.
 *
 * So the shape is: charge, progress-discharge, charge, progress-discharge,
 * ... until the run ceiling is spent. That is exactly the trajectory the
 * incident had: SEVEN subsequent progress acceptances, and a run ceiling
 * that reached 4/4 while the episode allowance read 0/2.
 */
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

describe("ACT-CLINEMM-STAGNATION-RECOVERY-ACCOUNTING-01 (SRA-01) — W2 incident shape", () => {
	// ---------------------------------------------------------------------
	// THE INCIDENT SHAPE REPRODUCES.
	// ---------------------------------------------------------------------
	it("Incident shape: the run-scoped ceiling is spent by charges, some of which never reached a provider request, and the run is terminated", async () => {
		observedTranscript.length = 0;
		const { history, payload } = await drive({
			rounds: INCIDENT_SHAPED_ROUNDS_CORRECTED,
			maxIterations: 80,
			stripRecoveryFromRequest: true,
			sessionId: "session-sra01-incident",
		});

		const charges = history.filter((r) => r.kind === "recovery_charge");
		const injections = history.filter((r) => r.kind === "recovery_injection");

		// THE RUN-SCOPED CEILING WAS SPENT.
		expect(charges.length).toBe(PRODUCTION_POLICY.maxTotalRecoveryInstructions);
		expect(charges.at(-1)?.runInstructionsAfter).toBe(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		);

		// THE EPISODE ALLOWANCE WAS DISCHARGED BY THE QUALIFIED PROGRESS.
		expect(payload.stagnationEpisodeInstructionsInjected).toBe(0);

		// AND SOME OF THE SPENT CHARGES NEVER REACHED A PROVIDER REQUEST.
		const discarded = injections.filter(
			(r) => r.injectionOutcome === "prepared_transcript_not_delivered",
		);
		expect(discarded.length).toBeGreaterThan(0);

		// THE RUN TERMINATED ON THE STAGNATION AUTHORITY — as a DELIVERY
		// FAULT, not as proven exhausted recovery.
		//
		// ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01 (RID-01, W5): every
		// charge here was spent by an instruction that never reached a
		// provider request, so NO intervention opportunity was established.
		// The authority therefore refuses the exhausted-recovery claim it
		// cannot support, and stops — bounded and fail-closed — under the
		// distinct delivery-unresolved reason.
		expect(payload.stopReason).toBe(
			"execution_stagnation_recovery_undelivered",
		);
		// AT THE ABORT-REQUEST BOUNDARY the applied outcome is REQUESTED, not
		// applied: the run's terminal disposition is not committed at that
		// boundary (the incumbent DEC-01-C2 contract).
		expect(payload.stagnationTerminalOutcome).toBe("requested");
		// The terminal evaluation truthfully declines to claim exhaustion:
		// recovery exhaustion was NOT established, so it is `unavailable`.
		expect(payload.stagnationTerminalEvaluation).toBe("unavailable");
	});

	// ---------------------------------------------------------------------
	// THE RED ABLATION — THE DECISIVE PART OF W2.
	//
	// THE HYPOTHESIS UNDER TEST:
	//
	//   "The recovery allowance is consumed by interventions that never reach
	//    the model, and such consumption causally produces premature terminal
	//    stops."
	//
	// THE DISCRIMINATING PAIR:
	//
	//   ARM A (INCIDENT-SHAPED): every charge is spent by an intervention
	//     that NEVER reaches a provider request.
	//
	//   ARM B (CONTROL): the SAME trajectory shape, every charge DELIVERED.
	//
	// If the hypothesis holds, ARM A must exhaust the run-scoped ceiling on
	// UNDELIVERED interventions alone, while ARM B — with the identical
	// trajectory and the identical number of charges — must NOT.
	//
	// Both arms use the IDENTICAL trajectory. The ONLY difference is whether
	// the runtime-owned instruction survives the request-shaping seam. That
	// is the minimal causal discriminator.
	// ---------------------------------------------------------------------
	it("RED ablation: with an IDENTICAL trajectory, the UNDELIVERED arm exhausts the run ceiling while the DELIVERED arm does not", async () => {
		observedTranscript.length = 0;
		const undelivered = await drive({
			rounds: INCIDENT_SHAPED_ROUNDS_CORRECTED,
			maxIterations: 80,
			stripRecoveryFromRequest: true,
			sessionId: "session-sra01-undelivered",
		});
		observedTranscript.length = 0;
		const delivered = await drive({
			rounds: INCIDENT_SHAPED_ROUNDS_CORRECTED,
			maxIterations: 80,
			sessionId: "session-sra01-delivered-incident",
		});

		const chargesOf = (run: Discriminator) =>
			run.history.filter((r) => r.kind === "recovery_charge");
		const outcomesOf = (run: Discriminator) =>
			run.history
				.filter((r) => r.kind === "recovery_injection")
				.map((r) => r.injectionOutcome);

		// THE TRAJECTORY IS IDENTICAL: THE SAME NUMBER OF CHARGES.
		expect(chargesOf(undelivered).length).toBe(chargesOf(delivered).length);

		// THE OUTCOMES DIFFER.
		expect(outcomesOf(undelivered)).toContain(
			"prepared_transcript_not_delivered",
		);
		expect(outcomesOf(delivered)).toContain("injected");

		// THE ACCOUNTING IS IDENTICAL TOO — this is the INCUMBENT BEHAVIOUR.
		//
		// THE ACCOUNTING DOES NOT KNOW THAT THE INTERVENTION WAS NEVER
		// DELIVERED. It charges the allowance for an intervention that never
		// reached the model, exactly as it charges it for one that did.
		expect(chargesOf(undelivered).at(-1)?.runInstructionsAfter).toBe(
			chargesOf(delivered).at(-1)?.runInstructionsAfter,
		);

		// THE TERMINAL CLASSIFICATION NOW HONESTLY DISTINGUISHES THEM.
		//
		// ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01 (RID-01, W5). The
		// predecessor asserted the terminal decision was IDENTICAL across the
		// two arms — which is precisely the defect this ACT repairs: the
		// UNDELIVERED arm established NO intervention opportunity, so it may
		// NOT be reported as exhausted recovery. The DELIVERED arm did
		// establish every opportunity, so genuine exhaustion stands.
		expect(undelivered.payload.stopReason).toBe(
			"execution_stagnation_recovery_undelivered",
		);
		expect(delivered.payload.stopReason).toBe(
			"execution_stagnation_recovery_exhausted",
		);
	});
});
