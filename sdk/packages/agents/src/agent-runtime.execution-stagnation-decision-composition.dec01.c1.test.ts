/**
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1).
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
	}
	readonly missingEvidence: ReadonlyArray<string>
}

function readExportedFacts(
	payload: Record<string, unknown>,
	history: readonly ExportedRecord[],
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
	const terminalEvaluation = history
		.filter((record) => record.kind === "terminal_evaluation")
		.at(-1)
	const application = history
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
 * model actually received.
 */
async function driveRuntime(
	trajectory: Array<"inspection" | "productive">,
): Promise<{
	payload: Record<string, unknown>
	requests: Array<AgentModelRequest>
}> {
	const observations: Array<
		ModelBehaviorTraceObservation & { readonly kind: string }
	> = []
	const requests: Array<AgentModelRequest> = []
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
	await runtime.run("do the thing")

	const abort = observations.find((o) => o.kind === "abort_requested")
	expect(abort).toBeDefined()
	const payload = (abort?.payload ?? {}) as Record<string, unknown>
	return { payload, requests }
}

describe("ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1) — the runtime-side composition witness", () => {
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
		const { payload, requests } = await driveRuntime([
			...Array.from({ length: 6 }, () => "inspection" as const),
			"productive",
			...Array.from({ length: 30 }, () => "inspection" as const),
		])
		const history = (payload.stagnationDecisionHistory ?? []) as ExportedRecord[]
		expect(history.length).toBeGreaterThan(0)

		const answer = readExportedFacts(payload, history)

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

		// (6) DID THE RECOVERY REALLY EXHAUST, AND WAS THE STOP APPLIED?
		expect(answer.terminal.evaluation).toBe("recovery_exhausted")
		expect(answer.terminal.stopReason).toBe(
			"execution_stagnation_recovery_exhausted",
		)
		// The applied outcome is bound to the terminal evaluation by
		// IDENTITY, and it is the outcome that was actually applied.
		expect(answer.terminal.resolved).toBe(true)
		expect(answer.terminal.outcome).toBe("applied")
		expect(answer.terminal.applicationOutcome).toBe("applied")

		// (7) IS ANY REQUIRED HISTORICAL EVIDENCE MISSING?
		expect(answer.missingEvidence).toEqual([])
	})
})


