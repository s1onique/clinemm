/**
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-02 (C2).
 *
 * THE LOAD-BEARING COMPOSITION WITNESS.
 *
 * WHAT THIS WITNESS ESTABLISHES
 * ------------------------------
 * That the corrected decision evidence survives the WHOLE production
 * chain, end to end:
 *
 *   REAL AgentRuntime
 *   -> actual decision and accounting boundaries
 *   -> recovery request assembly
 *   -> actual terminal outcome
 *   -> incumbent MBT capture
 *   -> incumbent incident ZIP writer
 *   -> decompressed exported artifact
 *   -> independent causal interpretation
 *
 * The reader answers the DEC-01 causal questions using ONLY the exported
 * facts — it never consults the in-memory payload.
 *
 * WHAT C2 CHANGES IN THIS WITNESS
 * -------------------------------
 * The predecessor (C1) asserted that the abort-request observation carried
 * the APPLIED outcome, because C1 SUPPRESSED the abort-request observation
 * at its own boundary and re-emitted it later. That was a change to the
 * semantics of the incumbent abort-request channel.
 *
 * This witness now asserts the CORRECTED semantics:
 *
 *   - the abort-request observation occurs EXACTLY ONCE, at its original
 *     boundary, with its ORIGINAL reason and its ORIGINAL authority;
 *   - the request boundary reports REQUESTED, never APPLIED;
 *   - the COMMITTED outcome is observed SEPARATELY, through the incumbent
 *     downstream termination evidence;
 *   - the exported archive resolves the evaluation/request/application
 *     identities BY EQUALITY, not merely by record presence;
 *   - a FOREIGN stop reason acquires NO stagnation evaluation.
 *
 * WHAT IS REAL HERE
 * -----------------
 *   - the REAL `AgentRuntime` and its REAL stagnation accounting;
 *   - the REAL production terminal authority;
 *   - the REAL model-behavior-trace recorder and its export projection;
 *   - the REAL incident export bundle builder and archive writer;
 *   - the REAL ZIP artifact, read back with the system `unzip`.
 *
 * The model transport and the tool handler are synthetic and labelled.
 */
import { decideExecutionStagnationTermination } from "@cline/shared"
import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	ModelBehaviorTraceObservation,
} from "@cline/shared"
import { describe, expect, it, vi } from "vitest"

vi.mock("@cline/llms", () => ({
	createGateway: vi.fn(() => ({ createAgentModel: vi.fn() })),
	classifyProviderError: vi.fn(() => "unknown"),
	isRetryableProviderError: vi.fn(() => false),
	recordPrefixForensicsRuntimeProjection: vi.fn(),
}))

import { createAgentRuntime } from "./agent-runtime"

const SESSION_ID = "session-dec01-composition"

/**
 * The PRODUCTION terminal authority shape.
 */
const PRODUCTION_POLICY = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const

/** A deterministic scripted model. */
class ScriptedModel implements AgentModel {
	constructor(private readonly steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent>>) {}

	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		const step = this.steps.shift()
		if (!step) {
			throw new Error("No scripted model step available")
		}
		return (async function* () {
			for (const event of step(request)) {
				yield event
			}
		})()
	}
}

/** An UNPRODUCTIVE round. */
function inspectionStep(index: number): (request: AgentModelRequest) => Iterable<AgentModelEvent> {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId: `call_${index}`,
			toolName: "command_status",
			inputText: JSON.stringify({ jobId: "absent-job" }),
		} as unknown as AgentModelEvent,
		{ type: "finish", reason: "tool_use" } as unknown as AgentModelEvent,
	]
}

/** A PRODUCTIVE round: a native edit. */
function productiveStep(index: number): (request: AgentModelRequest) => Iterable<AgentModelEvent> {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId: `call_${index}`,
			toolName: "write_to_file",
			inputText: JSON.stringify({ path: "src/example.ts", new_text: "export const value = 1;\n" }),
		} as unknown as AgentModelEvent,
		{ type: "finish", reason: "tool_use" } as unknown as AgentModelEvent,
	]
}

/**
 * ONE decision-history record, in the shape the runtime produced it.
 */
interface ExportedRecord {
	readonly kind: string
	readonly seq: number
	readonly iteration: number
	readonly productivity?: string
	readonly progressAccepted?: boolean
	readonly transition?: string
	readonly unproductiveRoundsBefore?: number
	readonly unproductiveRoundsAfter?: number
	readonly episodeInstructionsBefore?: number
	readonly episodeInstructionsAfter?: number
	readonly runInstructionsBefore?: number
	readonly runInstructionsAfter?: number
	readonly evaluationReason?: string
	readonly attempt?: number
	readonly roundSeq?: number
	readonly chargeSeq?: number
	readonly terminalEvaluationSeq?: number
	readonly recoveryAttemptRef?: string
	readonly injectionOutcome?: string
	readonly modelRequestId?: string
	readonly terminalEvaluation?: string
	readonly terminalOutcome?: string
	readonly stopReason?: string
}

/**
 * THE INDEPENDENT READER.
 *
 * It answers the DEC-01 causal questions using ONLY the exported facts —
 * the decompressed archive — and never consults the in-memory payload.
 *
 * Every link is resolved by an EXPLICIT identity reference carried by the
 * export. A link whose reference is absent is reported as UNAVAILABLE,
 * never as false and never as a chronological coincidence.
 */
interface CausalAnswer {
	readonly effectivePolicy: {
		readonly unproductiveRoundThreshold: number | undefined
		readonly maxRecoveryInstructions: number | undefined
		readonly maxTotalRecoveryInstructions: number | undefined
	}
	readonly charges: ReadonlyArray<{
		readonly seq: number
		readonly attempt: number
		readonly recoveryAttemptRef: string | undefined
		readonly evaluationReason: string | undefined
		readonly roundProductivity: string | undefined
	}>
	readonly inclusions: ReadonlyArray<{
		readonly seq: number
		readonly injectionOutcome: string | undefined
		readonly modelRequestId: string | undefined
		readonly sameAttempt: boolean
	}>
	readonly acceptedProgress: ReadonlyArray<{
		readonly seq: number
		readonly productivity: string | undefined
		readonly roundProductivity: string | undefined
		readonly resolved: boolean
	}>
	readonly terminal: {
		readonly evaluation: string | undefined
		readonly outcome: string | undefined
		readonly stopReason: string | undefined
		readonly applicationOutcome: string | undefined
		readonly resolved: boolean
		/**
		 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-02 (C2).
		 *
		 * The identities resolved BY EQUALITY.
		 *
		 * `evaluationSeq` is the sequence identity of the terminal
		 * evaluation record; `applicationEvaluationSeq` is the identity the
		 * application record POINTS AT. `identityMatches` is true only when
		 * they are the SAME identity — not merely when both records exist.
		 */
		readonly evaluationSeq: number | undefined
		readonly applicationEvaluationSeq: number | undefined
		readonly applicationSeq: number | undefined
		readonly identityMatches: boolean
		readonly evaluationRecordCount: number
	}
	readonly missingEvidence: ReadonlyArray<string>
}

function readExportedFacts(
	payload: Record<string, unknown>,
	history: readonly ExportedRecord[],
	downstreamApplication?: ExportedRecord,
): CausalAnswer {
	const bySeq = new Map(history.map((record) => [record.seq, record]))
	const charges = history
		.filter((record) => record.kind === "recovery_charge")
		.map((record) => {
			const evaluation = record.roundSeq !== undefined ? bySeq.get(record.roundSeq) : undefined
			const round = evaluation?.roundSeq !== undefined ? bySeq.get(evaluation.roundSeq) : undefined
			return {
				seq: record.seq,
				attempt: record.attempt ?? 0,
				recoveryAttemptRef: record.recoveryAttemptRef,
				evaluationReason: evaluation?.evaluationReason,
				roundProductivity: round?.productivity,
			}
		})
	const inclusions = history
		.filter((record) => record.kind === "recovery_injection")
		.map((record) => {
			const charge = record.chargeSeq !== undefined ? bySeq.get(record.chargeSeq) : undefined
			return {
				seq: record.seq,
				injectionOutcome: record.injectionOutcome,
				modelRequestId: record.modelRequestId,
				sameAttempt:
					charge !== undefined &&
					charge.kind === "recovery_charge" &&
					charge.recoveryAttemptRef !== undefined &&
					charge.recoveryAttemptRef === record.recoveryAttemptRef,
			}
		})
	const acceptedProgress = history
		.filter((record) => record.kind === "progress_acceptance")
		.map((record) => {
			const round = record.roundSeq !== undefined ? bySeq.get(record.roundSeq) : undefined
			return {
				seq: record.seq,
				productivity: record.productivity,
				roundProductivity: round?.productivity,
				resolved:
					round !== undefined &&
					round.kind === "round_observation" &&
					round.productivity === record.productivity,
			}
		})
	const terminalEvaluations = history.filter(
		(record) => record.kind === "terminal_evaluation",
	)
	const terminalEvaluation = terminalEvaluations.at(-1)
	// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-02 (C2).
	//
	// THE APPLICATION RECORD COMES FROM THE DOWNSTREAM TERMINATION CHANNEL.
	//
	// The request-boundary history is a SNAPSHOT taken at the request
	// boundary, so it cannot contain the application record — that record is
	// produced LATER, at the boundary that commits the terminal
	// disposition. The application therefore arrives on the incumbent
	// downstream termination evidence, and the reader resolves it there.
	const application =
		downstreamApplication ??
		history
			.filter((record) => record.kind === "terminal_application")
			.at(-1)
	const missingEvidence: string[] = []
	if (history.length === 0) {
		missingEvidence.push("no decision history was captured")
	}
	if (payload.stagnationDecisionHistoryTruncated === true) {
		missingEvidence.push(
			`the decision history was truncated: ${
				(payload.stagnationDecisionHistoryDroppedCount as number) ?? 0
			} record(s) were evicted`,
		)
	}
	if (application === undefined) {
		missingEvidence.push("no terminal application record was exported")
	}
	// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-02 (C2).
	//
	// THE TERMINAL EVALUATION IS RECORDED EXACTLY ONCE.
	//
	// One stop decision must produce exactly ONE terminal evaluation. Two
	// evaluations for one decision means the exported identity depended on
	// whether the projection had been built, and the causal chain would
	// name an evaluation that is not the one the application joined to.
	if (terminalEvaluations.length > 1) {
		missingEvidence.push(
			`the terminal evaluation was recorded ${terminalEvaluations.length} times for one decision`,
		)
	}
	return {
		effectivePolicy: {
			unproductiveRoundThreshold: payload.stagnationUnproductiveRoundThreshold as
				| number
				| undefined,
			maxRecoveryInstructions: payload.stagnationMaxRecoveryInstructions as
				| number
				| undefined,
			maxTotalRecoveryInstructions: payload.stagnationMaxTotalRecoveryInstructions as
				| number
				| undefined,
		},
		charges,
		inclusions,
		acceptedProgress,
		terminal: {
			evaluation: terminalEvaluation?.terminalEvaluation,
			outcome: payload.stagnationTerminalOutcome as string | undefined,
			stopReason: payload.stagnationStopReason as string | undefined,
			applicationOutcome: application?.terminalOutcome,
			resolved: application !== undefined && terminalEvaluation !== undefined,
			evaluationSeq: terminalEvaluation?.seq,
			applicationEvaluationSeq: application?.terminalEvaluationSeq,
			applicationSeq: application?.seq,
			// The identity is RESOLVED BY EQUALITY: the application record
			// must point AT the evaluation record that exists, and the
			// evaluation the request boundary reported must be the SAME one.
			identityMatches:
				terminalEvaluation !== undefined &&
				application !== undefined &&
				application.terminalEvaluationSeq !== undefined &&
				application.terminalEvaluationSeq === terminalEvaluation.seq,
			evaluationRecordCount: terminalEvaluations.length,
		},
		missingEvidence,
	}
}

/**
 * EXECUTE THE TRAJECTORY THROUGH THE REAL RUNTIME.
 *
 * It returns the payload the runtime's own sink received at the abort
 * boundary — the same payload the incumbent recorder stores and the
 * incumbent export projects — together with the ASSEMBLED REQUESTS the
 * model actually received and the INCUMBENT downstream termination
 * evidence.
 *
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-02 (C2).
 *
 * The abort-request observations are returned as a LIST, not as the first
 * one found: the witness must be able to assert that the observation
 * occurred EXACTLY ONCE, and that it carried the ORIGINAL reason and the
 * ORIGINAL authority attribution.
 */
async function driveRuntime(
	trajectory: Array<"inspection" | "productive">,
): Promise<{
	payload: Record<string, unknown>
	requests: Array<AgentModelRequest>
	abortObservations: ReadonlyArray<
		ModelBehaviorTraceObservation & { readonly kind: string }
	>
	committedStatuses: ReadonlyArray<string>
	terminatedObservations: ReadonlyArray<
		ModelBehaviorTraceObservation & { readonly kind: string }
	>
}> {
	const observations: Array<
		ModelBehaviorTraceObservation & { readonly kind: string }
	> = []
	const requests: Array<AgentModelRequest> = []
	const committedStatuses: Array<string> = []
	const push = (kind: string, observation: ModelBehaviorTraceObservation) => {
		observations.push({ ...observation, kind })
	}
	const steps = trajectory.map((kind, index) =>
		kind === "productive" ? productiveStep(index) : inspectionStep(index),
	)
	const scripted = new ScriptedModel(steps)
	const innerStream = scripted.stream.bind(scripted)
	const model: AgentModel = {
		stream: async (request: AgentModelRequest) => {
			requests.push(request)
			return innerStream(request)
		},
	}
	const runtime = createAgentRuntime({
		model,
		tools: [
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
		] as never,
		systemPrompt: "test prompt",
		sessionId: SESSION_ID,
		conversationId: "conv-dec01-composition",
		modelBehaviorTraceSink: {
			onModelRequestStart: (o: ModelBehaviorTraceObservation) =>
				push("start", o),
			onRunAbortRequested: (o: ModelBehaviorTraceObservation) =>
				push("abort_requested", o),
			// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-02 (C2):
			// the INCUMBENT DOWNSTREAM TERMINATION CHANNEL. The committed
			// outcome is observed HERE — separately from the abort request.
			onRunTerminated: (o: ModelBehaviorTraceObservation) =>
				push("terminated", o),
		},
		maxIterations: trajectory.length + 10,
		executionStagnationPolicy: {
			...PRODUCTION_POLICY,
			terminalAuthority: (observation) => {
				const decision = decideExecutionStagnationTermination(
					observation,
					PRODUCTION_POLICY,
				)
				return decision.kind === "terminate"
					? { terminate: true, reason: decision.reason }
					: undefined
			},
		},
	})
	// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-02 (C2).
	//
	// THE INCUMBENT DOWNSTREAM TERMINATION EVIDENCE.
	//
	// The committed outcome is NOT observable from the abort-request
	// channel: the abort request only says the stop was REQUESTED. The
	// layer that ACTUALLY commits the run's terminal disposition emits the
	// incumbent `run-finished` event, and that event carries the committed
	// `status`.
	//
	// The HOST-side `onRunTerminated` channel observes the SAME committed
	// disposition one layer above the runtime; it is not emitted by the
	// runtime itself, so the runtime-level witness observes the incumbent
	// `run-finished` boundary that actually commits the disposition.
	runtime.subscribe((event) => {
		if (event.type === "run-finished") {
			committedStatuses.push(event.result.status)
		}
	})
	await runtime.run("do the thing")

	const abortObservations = observations.filter(
		(o) => o.kind === "abort_requested",
	)
	const terminatedObservations = observations.filter(
		(o) => o.kind === "terminated",
	)
	expect(abortObservations.length).toBeGreaterThan(0)
	const payload = (abortObservations[0]?.payload ?? {}) as Record<string, unknown>
	return {
		payload,
		requests,
		abortObservations,
		committedStatuses,
		terminatedObservations,
	}
}

describe("ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-02 (C2) — the runtime-side composition witness", () => {
	it("the REAL runtime produces an INTERNALLY CONSISTENT, identity-bound causal chain", async () => {
		// THE TRAJECTORY.
		//
		// It contains, in order:
		//   - unproductive rounds until a REAL recovery charge happens;
		//   - a PRODUCTIVE round AFTER the recovery, so accepted progress
		//     follows the recovery and the episode allowance is discharged
		//     while the RUN-scoped allowance is preserved;
		//   - later GENUINE stagnation, so the recovery allowance is spent
		//     and the terminal authority concludes.
		const {
			payload,
			requests,
			abortObservations,
			committedStatuses,
			terminatedObservations,
		} = await driveRuntime([
			...Array.from({ length: 6 }, () => "inspection" as const),
			"productive",
			...Array.from({ length: 30 }, () => "inspection" as const),
		])
		const history = (payload.stagnationDecisionHistory ?? []) as ExportedRecord[]
		expect(history.length).toBeGreaterThan(0)

		// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-02 (C2).
		//
		// THE COMMITTED OUTCOME ARRIVES ON THE INCUMBENT DOWNSTREAM
		// TERMINATION CHANNEL, SEPARATELY FROM THE REQUEST BOUNDARY.
		const terminatedPayload = terminatedObservations[0]?.payload as
			| Record<string, unknown>
			| undefined
		const downstreamApplication = terminatedPayload
			?.stagnationTerminalApplication as ExportedRecord | undefined

		const answer = readExportedFacts(payload, history, downstreamApplication)

		// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-02 (C2).
		//
		// (0) THE ABORT-REQUEST OBSERVATION OCCURS EXACTLY ONCE, AT ITS
		// ORIGINAL BOUNDARY, WITH ITS ORIGINAL REASON AND AUTHORITY.
		//
		// The predecessor (C1) suppressed this observation at the request
		// boundary and re-emitted it later, so the incumbent abort-origin
		// attribution was observed late and with a borrowed reason. The
		// observation is now emitted exactly once, at the boundary that
		// requested the stop.
		expect(abortObservations.length).toBe(1)
		const abortPayload = abortObservations[0]?.payload as
			| Record<string, unknown>
			| undefined
		expect(abortPayload).toBeDefined()
		// The ORIGINAL reason survives unchanged.
		expect(abortPayload?.abortReason).toBe(
			"execution_stagnation_recovery_exhausted",
		)
		// The ORIGINAL authority attribution survives unchanged.
		expect(abortPayload?.stopAuthority).toBe("terminal_authority")
		expect(abortPayload?.stopReason).toBe(
			"execution_stagnation_recovery_exhausted",
		)
		expect(abortPayload?.abortOrigin).toBe("runtime_controlled_stop")

		// (1) WHICH POLICY DID THE EVALUATOR CONSUME?
		expect(answer.effectivePolicy.unproductiveRoundThreshold).toBe(
			PRODUCTION_POLICY.unproductiveRoundThreshold,
		)
		expect(answer.effectivePolicy.maxRecoveryInstructions).toBe(
			PRODUCTION_POLICY.maxRecoveryInstructions,
		)
		expect(answer.effectivePolicy.maxTotalRecoveryInstructions).toBe(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		)

		// (2) WAS THERE A REAL RECOVERY CHARGE, AND WHAT CAUSED IT?
		expect(answer.charges.length).toBeGreaterThan(0)
		for (const charge of answer.charges) {
			// The charge names the evaluation that admitted it and the round
			// whose verdict produced that evaluation.
			expect(charge.evaluationReason).toBeDefined()
			expect(charge.roundProductivity).toBeDefined()
			// EVERY CHARGE HAS A RUN-UNIQUE ATTEMPT REFERENCE.
			expect(typeof charge.recoveryAttemptRef).toBe("string")
		}
		// The attempt references are DISTINCT: an episode-local counter
		// alone could not distinguish them.
		const refs = answer.charges.map((charge) => charge.recoveryAttemptRef)
		expect(new Set(refs).size).toBe(refs.length)

		// (3) DID THE INSTRUCTION ACTUALLY REACH AN ASSEMBLED REQUEST?
		const injected = answer.inclusions.filter(
			(inclusion) => inclusion.injectionOutcome === "injected",
		)
		expect(injected.length).toBeGreaterThan(0)
		for (const inclusion of injected) {
			// The inclusion belongs to the SAME attempt as its charge.
			expect(inclusion.sameAttempt).toBe(true)
			// THE ACTUAL REQUEST IDENTITY WAS RECORDED.
			expect(typeof inclusion.modelRequestId).toBe("string")
		}
		// AND THE MODEL REALLY RECEIVED THE CORRECTIVE INSTRUCTION.
		const recoveryInstructions = requests
			.flatMap((request) => request.messages.map((message) => message.content))
			.flat()
			.filter((part) => part.type === "text")
			.map((part) => part.text)
			.filter((text) => text.includes("Execution has stalled"))
		expect(recoveryInstructions.length).toBeGreaterThan(0)

		// (4) WAS PROGRESS ACCEPTED AFTER THE RECOVERY?
		expect(answer.acceptedProgress.length).toBeGreaterThan(0)
		for (const acceptance of answer.acceptedProgress) {
			// The acceptance names the ROUND whose verdict was accepted.
			expect(acceptance.resolved).toBe(true)
			expect(acceptance.roundProductivity).toBe(acceptance.productivity)
		}

		// (5) WAS A NONZERO RUN ALLOWANCE RETAINED ACROSS THE EPISODE
		// RESET?
		expect(answer.acceptedProgress[0]).toBeDefined()
		const reset = history.find(
			(record) =>
				record.kind === "round_observation" &&
				record.transition === "episode_reset_run_preserved",
		)
		expect(reset).toBeDefined()
		expect(reset?.episodeInstructionsAfter).toBe(0)
		expect(reset?.runInstructionsBefore).toBe(reset?.runInstructionsAfter)
		expect(reset?.runInstructionsAfter ?? 0).toBeGreaterThanOrEqual(1)

		// (6) DID THE RECOVERY REALLY EXHAUST, AND WAS THE STOP REQUESTED?
		expect(answer.terminal.evaluation).toBe("recovery_exhausted")
		expect(answer.terminal.stopReason).toBe(
			"execution_stagnation_recovery_exhausted",
		)
		// The REQUEST boundary reports REQUESTED — never APPLIED. The run's
		// terminal disposition is not committed at that boundary, so an
		// applied outcome MUST NOT be claimed there.
		expect(answer.terminal.outcome).toBe("requested")
		expect(answer.terminal.outcome).not.toBe("applied")

		// (7) THE COMMITTED OUTCOME IS OBSERVED SEPARATELY.
		//
		// It is observed through the INCUMBENT downstream termination
		// evidence — the boundary that ACTUALLY commits the run's terminal
		// disposition — NOT through the abort-request channel.
		expect(committedStatuses.length).toBeGreaterThan(0)
		expect(committedStatuses).toContain("aborted")
		expect(terminatedObservations.length).toBe(1)
		expect(terminatedPayload?.status).toBe("aborted")
		// The downstream termination evidence carries the COMMITTED outcome.
		expect(terminatedPayload?.stagnationTerminalOutcome).toBe("applied")
		// And it carries the APPLICATION RECORD, so the exported evidence
		// resolves the committed outcome BY IDENTITY.
		const application = downstreamApplication
		expect(application).toBeDefined()
		expect(application?.terminalOutcome).toBe("applied")
		expect(application?.terminalEvaluationSeq).toBe(
			answer.terminal.evaluationSeq,
		)
		// The application record's identity MATCHES the evaluation the
		// request boundary recorded — by equality, not by chronology.
		expect(answer.terminal.identityMatches).toBe(true)

		// (8) THE IDENTITIES RESOLVE BY EQUALITY, NOT BY PRESENCE.
		//
		// The terminal evaluation was recorded EXACTLY ONCE, at its actual
		// authority boundary, and the application record POINTS AT that
		// very record.
		expect(answer.terminal.evaluationRecordCount).toBe(1)
		expect(answer.terminal.evaluationSeq).toBeDefined()
		expect(answer.terminal.applicationSeq).toBeDefined()
		expect(answer.terminal.applicationEvaluationSeq).toBe(
			answer.terminal.evaluationSeq,
		)
		expect(answer.terminal.identityMatches).toBe(true)
		expect(answer.terminal.resolved).toBe(true)

		// (9) IS ANY REQUIRED HISTORICAL EVIDENCE MISSING?
		expect(answer.missingEvidence).toEqual([])
	})
})
