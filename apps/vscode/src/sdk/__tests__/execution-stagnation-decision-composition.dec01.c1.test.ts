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
import { execFileSync } from "node:child_process"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentModel, AgentModelEvent, AgentModelRequest } from "@cline/shared"
import { decideExecutionStagnationTermination } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

import {
	captureAutomaticIncident,
	clearAutomaticIncidents,
	setAutomaticIncidentCaptureEnabled,
} from "@/sdk/automatic-incident-capture"
import { buildAutomaticIncidentExportBundle, writeAutomaticIncidentZip } from "@/sdk/automatic-incident-export"
import { captureEvidenceInventory } from "@/sdk/incident-evidence-inventory"
import {
	_resetModelBehaviorTrace,
	modelBehaviorTraceSink,
	setModelBehaviorTraceEnabled,
} from "@/sdk/model-behavior-trace-runtime"

const TASK_ID = "task-dec01-composition"
const SESSION_ID = "session-dec01-composition"
const EPOCH = 3

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-dec01-c1",
	extensionVersion: "0.0.0-dec01-c1",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
}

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
 * Read ONE archive member out of the produced ZIP.
 *
 * The archive is read with the system `unzip`, so the witness observes the
 * artifact a reviewer would actually receive.
 */
function readArchiveMember(zipPath: string, memberPath: string): string {
	return execFileSync("unzip", ["-p", zipPath, memberPath], { encoding: "utf8" })
}

/**
 * ONE exported decision-history record, in its EXPORTED shape.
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
				resolved: round !== undefined && round.kind === "round_observation" && round.productivity === record.productivity,
			}
		})
	const terminalEvaluations = history.filter((record) => record.kind === "terminal_evaluation")
	const terminalEvaluation = terminalEvaluations.at(-1)
	// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-02 (C2).
	//
	// THE APPLICATION RECORD COMES FROM THE DOWNSTREAM TERMINATION EVIDENCE.
	//
	// The abort-request payload is a SNAPSHOT taken at the request boundary,
	// so it cannot carry the application record — that record is produced
	// LATER, at the boundary that commits the terminal disposition. The
	// application therefore arrives on the incumbent downstream termination
	// channel, and the reader resolves it there.
	const application = downstreamApplication ?? history.filter((record) => record.kind === "terminal_application").at(-1)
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
	// whether the projection had been built.
	if (terminalEvaluations.length > 1) {
		missingEvidence.push(`the terminal evaluation was recorded ${terminalEvaluations.length} times for one decision`)
	}
	return {
		effectivePolicy: {
			unproductiveRoundThreshold: payload.stagnationUnproductiveRoundThreshold as number | undefined,
			maxRecoveryInstructions: payload.stagnationMaxRecoveryInstructions as number | undefined,
			maxTotalRecoveryInstructions: payload.stagnationMaxTotalRecoveryInstructions as number | undefined,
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
			// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-02 (C2).
			// The identity resolves BY EQUALITY: the application record must
			// point AT the evaluation record that exists.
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
 * EXECUTE THE TRAJECTORY AND WRITE THE REAL ARCHIVE.
 *
 * It returns the DECOMPRESSED archive member, so the reader below works
 * only on the artifact a reviewer would actually receive.
 */
async function driveAndExport(
	trajectory: Array<"inspection" | "productive">,
	workDir: string,
): Promise<{
	member: string
	lines: Array<Record<string, unknown>>
	zipPath: string
}> {
	const { createAgentRuntime } = await import("@cline/agents").then((m) => ({
		createAgentRuntime: m.createAgentRuntime,
	}))
	const steps = trajectory.map((kind, index) => (kind === "productive" ? productiveStep(index) : inspectionStep(index)))
	const runtime = createAgentRuntime({
		model: new ScriptedModel(steps),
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
		// THE REAL incumbent sink: the same channel the production session
		// factory installs, so the recorder receives the runtime's
		// observations exactly as it does in production.
		modelBehaviorTraceSink,
		maxIterations: trajectory.length + 10,
		executionStagnationPolicy: {
			...PRODUCTION_POLICY,
			terminalAuthority: (observation) => {
				const decision = decideExecutionStagnationTermination(observation, PRODUCTION_POLICY)
				return decision.kind === "terminate" ? { terminate: true, reason: decision.reason } : undefined
			},
		},
	})
	await runtime.run("do the thing")

	// OPEN A REAL INCIDENT AND BUILD THE REAL EXPORT BUNDLE.
	const incident = captureAutomaticIncident({
		identity: {
			taskId: TASK_ID,
			sessionId: SESSION_ID,
			epoch: EPOCH,
			barrierId: "UNOBSERVED",
			coordinatorInstanceId: "UNOBSERVED",
		} as never,
		stage: "completion_committed" as never,
		outcome: "execution_stagnation_recovery_exhausted",
	})
	expect(incident).toBeDefined()
	const inventory = captureEvidenceInventory({
		taskId: TASK_ID,
		sessionId: SESSION_ID,
		epoch: EPOCH,
	} as never)
	const bundle = buildAutomaticIncidentExportBundle({
		incident: incident as never,
		buildIdentity: BUILD_IDENTITY,
		evidenceInventory: inventory,
	})

	// WRITE THE REAL ARCHIVE.
	const zipPath = join(workDir, "incident.zip")
	await writeAutomaticIncidentZip(bundle, zipPath)

	// READ THE ARTIFACT BACK.
	const member = readArchiveMember(zipPath, "evidence-model-behavior-trace.jsonl")
	const lines = member
		.trim()
		.split("\n")
		.filter((line) => line.trim().length > 0)
		.map((line) => JSON.parse(line) as Record<string, unknown>)
	return { member, lines, zipPath }
}

describe("ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1) — the load-bearing composition witness", () => {
	let workDir: string

	beforeEach(() => {
		workDir = mkdtempSync(join(tmpdir(), "dec01-composition-"))
		clearAutomaticIncidents()
		// The ORDER MATTERS: `_resetModelBehaviorTrace()` clears the
		// recorder's buffer AND its enable bit, so the recorder must be
		// enabled AFTER the reset, or the capture records nothing.
		_resetModelBehaviorTrace()
		setModelBehaviorTraceEnabled(true)
		setAutomaticIncidentCaptureEnabled(true)
	})

	afterEach(() => {
		setAutomaticIncidentCaptureEnabled(false)
		setModelBehaviorTraceEnabled(false)
		clearAutomaticIncidents()
		rmSync(workDir, { recursive: true, force: true })
	})

	it("the DECOMPRESSED archive answers every DEC-01 causal question, by identity", async () => {
		// THE TRAJECTORY.
		//
		// It contains, in order:
		//   - unproductive rounds until a REAL recovery charge happens;
		//   - a PRODUCTIVE round AFTER the recovery, so accepted progress
		//     follows the recovery and the episode allowance is discharged
		//     while the RUN-scoped allowance is preserved;
		//   - later GENUINE stagnation, so the recovery allowance is spent
		//     and the terminal authority concludes.
		const { member, lines } = await driveAndExport(
			[
				...Array.from({ length: 6 }, () => "inspection" as const),
				"productive",
				...Array.from({ length: 30 }, () => "inspection" as const),
			],
			workDir,
		)

		// READ THE ARCHIVE, NOT THE IN-MEMORY PAYLOAD.
		const exportedAbort = lines.find((line) => line.event === "run_abort_requested")
		expect(exportedAbort).toBeDefined()
		const payload = (exportedAbort?.payload ?? {}) as Record<string, unknown>
		const history = (payload.stagnationDecisionHistory ?? []) as ExportedRecord[]
		expect(history.length).toBeGreaterThan(0)

		// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-02 (C2).
		//
		// THE COMMITTED OUTCOME IS READ FROM THE INCUMBENT DOWNSTREAM
		// TERMINATION EVIDENCE IN THE ARCHIVE.
		//
		// The abort-request record is the REQUEST: it reports the outcome as
		// REQUESTED. The committed outcome arrives on the downstream
		// termination record, which the runtime produced at the boundary that
		// actually committed the disposition.
		const exportedTerminated = lines.find((line) => line.event === "run_terminated")
		expect(exportedTerminated).toBeDefined()
		const terminatedPayload = (exportedTerminated?.payload ?? {}) as Record<string, unknown>
		expect(terminatedPayload.stagnationTerminalOutcome).toBe("applied")
		const downstreamApplication = terminatedPayload.stagnationTerminalApplication as ExportedRecord | undefined
		expect(downstreamApplication).toBeDefined()

		const answer = readExportedFacts(payload, history, downstreamApplication)

		// (1) WHICH POLICY DID THE EVALUATOR CONSUME?
		expect(answer.effectivePolicy.unproductiveRoundThreshold).toBe(PRODUCTION_POLICY.unproductiveRoundThreshold)
		expect(answer.effectivePolicy.maxRecoveryInstructions).toBe(PRODUCTION_POLICY.maxRecoveryInstructions)
		expect(answer.effectivePolicy.maxTotalRecoveryInstructions).toBe(PRODUCTION_POLICY.maxTotalRecoveryInstructions)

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
		const injected = answer.inclusions.filter((inclusion) => inclusion.injectionOutcome === "injected")
		expect(injected.length).toBeGreaterThan(0)
		for (const inclusion of injected) {
			// The inclusion belongs to the SAME attempt as its charge.
			expect(inclusion.sameAttempt).toBe(true)
			// THE ACTUAL REQUEST IDENTITY WAS EXPORTED.
			expect(typeof inclusion.modelRequestId).toBe("string")
		}

		// (4) WAS PROGRESS ACCEPTED AFTER THE RECOVERY?
		expect(answer.acceptedProgress.length).toBeGreaterThan(0)
		for (const acceptance of answer.acceptedProgress) {
			// The acceptance names the ROUND whose verdict was accepted.
			expect(acceptance.resolved).toBe(true)
			expect(acceptance.roundProductivity).toBe(acceptance.productivity)
		}

		// (5) WAS A NONZERO RUN ALLOWANCE RETAINED ACROSS THE EPISODE
		// RESET?
		//
		// The accepted progress DISCHARGED the episode allowance while
		// PRESERVING the run-scoped ceiling, and the LATER charge advanced
		// that preserved run allowance.
		expect(answer.acceptedProgress[0]).toBeDefined()
		const reset = history.find(
			(record) => record.kind === "round_observation" && record.transition === "episode_reset_run_preserved",
		)
		expect(reset).toBeDefined()
		expect(reset?.episodeInstructionsAfter).toBe(0)
		expect(reset?.runInstructionsBefore).toBe(reset?.runInstructionsAfter)
		expect(reset?.runInstructionsAfter ?? 0).toBeGreaterThanOrEqual(1)

		// (6) DID THE RECOVERY REALLY EXHAUST, AND WAS THE STOP REQUESTED?
		expect(answer.terminal.evaluation).toBe("recovery_exhausted")
		expect(answer.terminal.stopReason).toBe("execution_stagnation_recovery_exhausted")
		// The REQUEST boundary reports REQUESTED — never APPLIED. The run's
		// terminal disposition is not committed at that boundary, so an
		// applied outcome MUST NOT be claimed there.
		expect(answer.terminal.outcome).toBe("requested")
		expect(answer.terminal.outcome).not.toBe("applied")
		// The COMMITTED outcome is observed SEPARATELY, through the
		// incumbent downstream termination evidence.
		expect(answer.terminal.applicationOutcome).toBe("applied")

		// (7) THE IDENTITIES RESOLVE BY EQUALITY, NOT BY PRESENCE.
		//
		// The terminal evaluation was recorded EXACTLY ONCE, at its actual
		// authority boundary, and the application record POINTS AT that very
		// record.
		expect(answer.terminal.evaluationRecordCount).toBe(1)
		expect(answer.terminal.evaluationSeq).toBeDefined()
		expect(answer.terminal.applicationSeq).toBeDefined()
		expect(answer.terminal.applicationEvaluationSeq).toBe(answer.terminal.evaluationSeq)
		expect(answer.terminal.identityMatches).toBe(true)
		expect(answer.terminal.resolved).toBe(true)

		// (8) IS ANY REQUIRED HISTORICAL EVIDENCE MISSING?
		expect(answer.missingEvidence).toEqual([])

		// NO RAW PROMPT, TOOL PAYLOAD OR FILE CONTENT IN THE ARCHIVE.
		expect(member).not.toContain("absent-job")
		expect(member).not.toContain("do the thing")
		expect(member).not.toContain("src/example.ts")
	})

	it("a truncated history leaves the missing evidence UNKNOWN, not false", async () => {
		// A LONG PRODUCTIVE TRAJECTORY followed by GENUINE STAGNATION, so
		// the REAL runtime's history really overflows.
		const { lines } = await driveAndExport(
			[
				...Array.from({ length: 400 }, () => "productive" as const),
				...Array.from({ length: 40 }, () => "inspection" as const),
			],
			workDir,
		)
		const exportedAbort = lines.find((line) => line.event === "run_abort_requested")
		expect(exportedAbort).toBeDefined()
		const payload = (exportedAbort?.payload ?? {}) as Record<string, unknown>
		const history = (payload.stagnationDecisionHistory ?? []) as ExportedRecord[]

		// THE HISTORY REALLY WAS TRUNCATED.
		expect(payload.stagnationDecisionHistoryTruncated).toBe(true)
		expect((payload.stagnationDecisionHistoryDroppedCount as number) ?? 0).toBeGreaterThan(0)

		const answer = readExportedFacts(payload, history)

		// THE MISSING EVIDENCE IS DISCLOSED, NOT INFERRED.
		expect(answer.missingEvidence.length).toBeGreaterThan(0)
		expect(answer.missingEvidence.some((entry) => entry.includes("truncated"))).toBe(true)

		// THE EVICTED RANGE IS NAMED, so the missing part is identifiable
		// as missing rather than inferred to have never existed.
		expect(payload.stagnationDecisionHistoryDroppedFromSeq).toBeDefined()
		expect(payload.stagnationDecisionHistoryDroppedToSeq).toBeDefined()

		// A MISSING PREDECESSOR IS UNKNOWN — never a false link.
		//
		// The reader resolves each link ONLY when the referenced record is
		// still retained. A link whose predecessor was EVICTED is
		// reported as unknown: the reader never fabricates a join, and
		// never substitutes a default for the absent fact.
		const bySeq = new Map(history.map((record) => [record.seq, record]))
		const droppedFromSeq = payload.stagnationDecisionHistoryDroppedFromSeq as number
		const droppedToSeq = payload.stagnationDecisionHistoryDroppedToSeq as number
		const evictedSeqs = new Set<number>()
		for (let seq = droppedFromSeq; seq <= droppedToSeq; seq += 1) {
			evictedSeqs.add(seq)
		}
		// The retained history starts AFTER the evicted range, so the
		// earliest retained records reference predecessors that no longer
		// exist in the export.
		const earliestRetained = history[0]
		expect(earliestRetained).toBeDefined()
		expect(evictedSeqs.size).toBeGreaterThan(0)
		// The earliest retained record's own predecessor was evicted.
		expect(evictedSeqs.has((earliestRetained?.seq ?? 0) - 1)).toBe(true)
		// And the reader cannot resolve a reference into the evicted range.
		const unresolvable = answer.charges.filter(
			(charge) => charge.evaluationReason === undefined || bySeq.get(charge.seq) === undefined,
		)
		for (const charge of unresolvable) {
			expect(charge.roundProductivity).toBeUndefined()
		}
	})
})
