/**
 * ACT-CLINEMM-ESPC-03-C1-C2 — R22a/R22b (F02) CAUSE-CONSERVATION WITNESS.
 *
 * THE DEFECT THIS WITNESS MEASURES (C2-F02)
 * -----------------------------------------
 * The runtime's own authority records the distinct independent cause
 * `execution_stagnation_reconnaissance_continuation_exhausted` (and the
 * evaluation reason `reconnaissance_continuation_exhausted`), but the closed
 * vocabularies at the receiving seams DROPPED it, and the operator
 * presentation collapsed it into the stagnation/recovery explanation.
 *
 * These witnesses drive the REAL production receivers on the new cause and
 * assert it survives, while the incumbent causes and the unknown / malformed
 * / not-applied / operator controls are conserved.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM (the applied evidence
 * records are injected; every receiver they flow through is production code).
 */

import { createHash } from "node:crypto"
import { AgentRuntime, ResourceAdmissionEnvelope } from "@cline/agents"
import {
	_resetSdkAbortCauseRetention,
	captureSdkAbortCauseSnapshot,
	getSdkAbortCauseSnapshots,
	observeSdkAbortCauseRecord,
	setSdkAbortCauseRecordProvider,
} from "@cline/core"
import {
	type AgentModel,
	type AgentModelEvent,
	type AgentModelRequest,
	type AgentTool,
	decideExecutionStagnationTermination,
	type ExecutionStagnationTerminalObservation,
	establishTaskGlobalInferenceAuthority,
	ModelBehaviorTraceRecorder,
} from "@cline/shared"
import {
	classifyPauseCauseFromAppliedTerminalOutcome,
	PAUSE_RECONNAISSANCE_EXHAUSTED_LABEL,
	PAUSE_RECONNAISSANCE_EXHAUSTED_STOP_REASON,
	PAUSE_STAGNATION_STOP_REASON,
	pauseReasonPresentation,
	RUNTIME_INTERRUPTION_WRITER,
} from "@shared/pause-reason"
import { describe, expect, it } from "vitest"
import { projectMbtPayload, projectStagnationDecisionHistory } from "../incident-evidence-mbt-facts"
import {
	observeExecutionStagnationSettlement,
	projectExecutionStagnationSettlement,
	readExecutionStagnationSettlement,
	recordExecutionStagnationSettlement,
} from "../task-work-ledger/execution-stagnation-settlement"
import { RUNTIME_STOP_REASON_CLASSES, readTerminalOccurrenceAttribution } from "../terminal-occurrence-attribution"
import { getRetainedAppliedStopEvidence, resolvePauseCauseForWriter } from "../turn-abort-origin"

const RECON = "execution_stagnation_reconnaissance_continuation_exhausted" as const
const RECON_EVAL = "reconnaissance_continuation_exhausted" as const
const OLD = "execution_stagnation_recovery_exhausted" as const
const UNDELIVERED = "execution_stagnation_recovery_undelivered" as const

describe("ESPC-03 C1-C2 R22a — the independent reconnaissance cause survives the closed receiving seams", () => {
	it("projectMbtPayload retains the new stopReason and stagnationStopReason (never drops to {})", () => {
		const projected = projectMbtPayload({
			abortOrigin: "runtime_controlled_stop",
			stopReason: RECON,
			stagnationStopReason: RECON,
			stopAuthority: "terminal_authority",
		})
		expect(projected.stopReason).toBe(RECON)
		expect(projected.stagnationStopReason).toBe(RECON)
	})

	it("projectStagnationDecisionHistory retains the new stopReason and evaluationReason", () => {
		const projected = projectStagnationDecisionHistory([
			{ kind: "recovery_evaluation", evaluationReason: RECON_EVAL },
			{ kind: "terminal_evaluation", stopReason: RECON, terminalEvaluation: "unavailable" },
			{ kind: "terminal_application", stopReason: RECON, terminalOutcome: "applied" },
		])
		expect(projected).toHaveLength(3)
		expect(projected[0].evaluationReason).toBe(RECON_EVAL)
		expect(projected[1].stopReason).toBe(RECON)
		expect(projected[2].stopReason).toBe(RECON)
	})

	it("RUNTIME_STOP_REASON_CLASSES admits the reconnaissance token (no UNKNOWN degradation)", () => {
		expect((RUNTIME_STOP_REASON_CLASSES as readonly string[]).includes(RECON)).toBe(true)
	})

	it("controls: the incumbent causes are conserved and an out-of-vocabulary value is DROPPED", () => {
		const oldProjected = projectMbtPayload({ stopReason: OLD, stagnationStopReason: OLD })
		expect(oldProjected.stopReason).toBe(OLD)
		expect(oldProjected.stagnationStopReason).toBe(OLD)
		const undeliveredProjected = projectMbtPayload({ stopReason: UNDELIVERED })
		expect(undeliveredProjected.stopReason).toBe(UNDELIVERED)
		// An unrecognized value is dropped (never coerced to a known cause).
		const malformed = projectMbtPayload({ stopReason: "execution_stagnation_made_up_reason" })
		expect(malformed.stopReason).toBeUndefined()
	})
})

describe("ESPC-03 C1-C2 R22b — truthful operator presentation for the applied reconnaissance cause", () => {
	it("classifies an APPLIED reconnaissance stop into the stagnation category (taxonomy unchanged)", () => {
		expect(
			classifyPauseCauseFromAppliedTerminalOutcome({
				terminalStatus: "aborted",
				stagnationTerminalOutcome: "applied",
				stopReason: PAUSE_RECONNAISSANCE_EXHAUSTED_STOP_REASON,
			}),
		).toBe("execution_stagnation_exhausted")
	})

	it("renders a distinct, truthful label and detail — NOT 'consecutive unproductive rounds' as the cause", () => {
		const presentation = pauseReasonPresentation({
			cause: "execution_stagnation_exhausted",
			seq: 12,
			detail: {
				stopReasonCode: PAUSE_RECONNAISSANCE_EXHAUSTED_STOP_REASON,
				finalUnproductiveRounds: 0,
				unproductiveRoundThreshold: 5,
				episodeRecoveryCharged: 0,
				episodeRecoveryLimit: 2,
				runRecoveryCharged: 0,
				runRecoveryLimit: 4,
			},
		})
		expect(presentation.label).toBe(PAUSE_RECONNAISSANCE_EXHAUSTED_LABEL)
		expect(presentation.label).toContain("reconnaissance")
		// The detail names the ACTUAL limit; the measured counters stay factual.
		expect(presentation.detail).toContain("reconnaissance continuation limit reached")
		expect(presentation.detail).toContain("0/2 episode recovery charges")
		expect(presentation.detail).toContain("0/4 run recovery budget")
		// It must NOT assert non-advancement / recovery failure caused the pause.
		expect(presentation.detail).not.toContain("consecutive unproductive rounds")
	})

	it("conserves the OLD stagnation presentation and the not-applied / operator / unknown controls", () => {
		// The canonical old cause keeps its incumbent label and detail.
		const oldPresentation = pauseReasonPresentation({
			cause: "execution_stagnation_exhausted",
			seq: 13,
			detail: {
				stopReasonCode: PAUSE_STAGNATION_STOP_REASON,
				finalUnproductiveRounds: 5,
				unproductiveRoundThreshold: 5,
			},
		})
		expect(oldPresentation.label).toBe("Paused due to stagnation")
		expect(oldPresentation.detail).toContain("5 consecutive unproductive rounds (threshold 5)")

		// A not-applied reconnaissance outcome is not an application -> unavailable.
		expect(
			classifyPauseCauseFromAppliedTerminalOutcome({
				terminalStatus: "aborted",
				stagnationTerminalOutcome: "requested",
				stopReason: PAUSE_RECONNAISSANCE_EXHAUSTED_STOP_REASON,
			}),
		).toBe("unavailable")
		// An explicit operator abort is not the runtime's reconnaissance stop.
		expect(
			classifyPauseCauseFromAppliedTerminalOutcome({
				stagnationTerminalOutcome: "applied",
				stopReason: PAUSE_RECONNAISSANCE_EXHAUSTED_STOP_REASON,
			}),
		).toBe("unavailable")
	})
})

// ===========================================================================
// ACT-CLINEMM-ESPC-03-C1-C14-C2-EXACT-OCCURRENCE-AND-POST-INTEGRATION-CQ-
// RENEWAL-01 — R22-X: THE COMPOSED EXACT-OCCURRENCE WITNESS.
//
// WHY THIS SUPPLEMENT EXISTS
// --------------------------
// The C14-C1 R22 row cited seven PASSING component tests that each INJECT an
// applied record / classification / counter. They establish receiver-level
// conservation, but they never identify a SINGLE applied reconnaissance
// terminal occurrence across the whole chain. This supplement closes that gap.
//
// WHAT IS REAL HERE (a single process, one occurrence, handed through FIFO)
// ------------------------------------------------------------------------
//   - the REAL `AgentRuntime` (@cline/agents) driving the REAL runtime
//     decision/application seam to the independent reconnaissance-continuation
//     exhaustion stop (R21 harness: PRODUCTION_POLICY 5/2/4 + the migrated
//     finite task-global containment + a scripted model transport);
//   - the REAL model-behavior trace sink wiring, feeding the ACTUAL emitted
//     `run_terminated` / `run_abort_requested` observations into a REAL
//     `ModelBehaviorTraceRecorder` and then the REAL bounded retention
//     (`observeSdkAbortCauseRecord` + `captureSdkAbortCauseSnapshot`);
//   - the REAL exact-occurrence join (`getRetainedAppliedStopEvidence`) and the
//     REAL attribution receiver (`readTerminalOccurrenceAttribution`);
//   - the REAL typed decision-history / incident projector
//     (`projectStagnationDecisionHistory`, `projectMbtPayload`);
//   - the REAL settlement writer seam (`observeExecutionStagnationSettlement`,
//     `recordExecutionStagnationSettlement`, `readExecutionStagnationSettlement`);
//   - the REAL operator pause classification/presentation
//     (`classifyPauseCauseFromAppliedTerminalOutcome`, `pauseReasonPresentation`).
//
// The SAME observed record (or records derived from it) is carried from one
// real receiver to the next. Nothing is re-typed as an expected event.
//
// EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM — controlled fixture input
// through actual production seams. NOT LIVE.
// ===========================================================================

/** The PRODUCTION stagnation policy shape (5 / 2 / 4). */
const R22X_PRODUCTION_POLICY = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const

/** `MAX_RECONNAISSANCE_CONTINUATION_ROUNDS` for the production values 4 / 5. */
const R22X_NOVELTY_GRACE_ROUNDS = (4 + 1) * 5 * (5 + 1)

let r22xSequence = 0
function r22xSessionId(): string {
	r22xSequence += 1
	return `sess-espc03c1c14c2-r22x-${r22xSequence}`
}

class R22xScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(private readonly steps: Array<() => AgentModelEvent[]>) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		if (!step) return (async function* () {})()
		return (async function* () {
			for (const event of step()) yield event
		})()
	}
}

function r22xToolCallStep(id: string, toolName: string, input: Record<string, unknown>): () => AgentModelEvent[] {
	return () => [
		{ type: "tool-call-delta", toolCallId: id, toolName, inputText: JSON.stringify(input) },
		{ type: "finish", reason: "tool-calls" },
	]
}

function r22xInspectionTool(): AgentTool {
	return {
		name: "read_source_file",
		description: "Reads a source file",
		inputSchema: { type: "object" },
		async execute() {
			return "contents of src/index.ts"
		},
	} as unknown as AgentTool
}

function r22xEditTool(): AgentTool {
	return {
		name: "apply_edit",
		description: "Applies a native edit",
		inputSchema: { type: "object" },
		async execute() {
			return "edit applied"
		},
	} as unknown as AgentTool
}

/** A trusted read_files producer emitting a FRESH canonical observation digest. */
function r22xNovelReadTool(): AgentTool {
	let counter = 0
	return {
		name: "read_files",
		description: "Reads files and reports an observation identity",
		inputSchema: { type: "object" },
		async execute(input: unknown) {
			const path = String((input as { path?: unknown }).path ?? "")
			counter += 1
			const content = `content of ${path} #${counter}\n`
			return {
				query: `read:${path}`,
				result: content,
				success: true,
				observation: { observationId: createHash("sha256").update(content, "utf8").digest("hex") },
			}
		},
	} as unknown as AgentTool
}

/**
 * The R21 warm-up: one cycle charges ONE episode-scoped instruction and then
 * resolves the episode with accepted progress, leaving the RUN-scoped counter
 * preserved. Four cycles reach the incident's run-counter state (run = 4,
 * episode = 0, streak = 0).
 */
function r22xWarmupCycles(cycles: number): {
	steps: Array<() => AgentModelEvent[]>
	nextId: number
	rounds: number
} {
	const steps: Array<() => AgentModelEvent[]> = []
	let id = 0
	for (let cycle = 0; cycle < cycles; cycle += 1) {
		for (let round = 0; round < 5; round += 1) {
			steps.push(r22xToolCallStep(`call_${id++}`, "read_source_file", { path: "src/index.ts" }))
		}
		steps.push(r22xToolCallStep(`call_${id++}`, "apply_edit", { path: "src/index.ts", old_text: "a", new_text: "b" }))
		steps.push(r22xToolCallStep(`call_${id++}`, "read_source_file", { path: "src/index.ts" }))
		steps.push(r22xToolCallStep(`call_${id++}`, "apply_edit", { path: "src/index.ts", old_text: "a", new_text: "b" }))
	}
	return { steps, nextId: id, rounds: steps.length }
}

interface R22xEmittedObservation {
	readonly event: string
	readonly observation: Record<string, unknown>
	readonly payload: Record<string, unknown>
}

interface R22xComposedTrace {
	readonly sessionId: string
	readonly occurrence: string | undefined
	readonly status: string
	readonly dispatches: number
	readonly terminations: readonly string[]
	readonly terminalObservation: ExecutionStagnationTerminalObservation | undefined
	readonly decisionRecords: readonly Record<string, unknown>[]
	readonly runTerminated: readonly R22xEmittedObservation[]
	readonly abortRequested: readonly R22xEmittedObservation[]
	readonly r2Activity: readonly string[]
}

/**
 * DRIVE the real runtime decision/application seam to the applied recon stop,
 * with a REAL trace sink that feeds the ACTUAL emitted records into the REAL
 * retention. Returns the observed records (never a fabricated event).
 */
async function r22xDriveComposedReconStop(): Promise<R22xComposedTrace> {
	const sessionId = r22xSessionId()
	const recorder = new ModelBehaviorTraceRecorder()
	recorder.setEnabled(true)
	setSdkAbortCauseRecordProvider(() => recorder.getRecords())
	const emitted: R22xEmittedObservation[] = []
	const store = (event: string, observation: Record<string, unknown>): void => {
		const payload = (observation.payload ?? {}) as Record<string, unknown>
		const stored = recorder.record(
			event as never,
			{
				...(observation.sessionId !== undefined ? { sessionId: observation.sessionId as string } : {}),
				...(observation.runId !== undefined ? { runId: observation.runId as string } : {}),
				...(observation.iteration !== undefined ? { iteration: observation.iteration as number } : {}),
				...(observation.modelRequestId !== undefined ? { modelRequestId: observation.modelRequestId as string } : {}),
			},
			payload,
		)
		// THE REAL RETENTION CONSUMES THE SAME RECORD THE RECORDER PRODUCED.
		observeSdkAbortCauseRecord(stored)
		captureSdkAbortCauseSnapshot(stored)
		emitted.push({ event, observation, payload })
	}
	const sink = {
		isTraceEnabled: () => true,
		onRunTerminated: (observation: never) => store("run_terminated", observation as never),
		onRunAbortRequested: (observation: never) => store("run_abort_requested", observation as never),
	}

	const warm = r22xWarmupCycles(4)
	const steps: Array<() => AgentModelEvent[]> = [...warm.steps]
	let id = warm.nextId
	const totalNovel = R22X_NOVELTY_GRACE_ROUNDS + 20
	for (let i = 0; i < totalNovel; i += 1) {
		steps.push(r22xToolCallStep(`call_${id++}`, "read_files", { path: "src/index.ts" }))
	}
	const model = new R22xScriptedModel(steps)
	const envelope = new ResourceAdmissionEnvelope({ maxLogicalRequests: 1000 })
	const terminations: string[] = []
	let terminalObservation: ExecutionStagnationTerminalObservation | undefined
	const runtime = new AgentRuntime({
		model,
		sessionId,
		modelBehaviorTraceSink: sink as never,
		resourceBudget: envelope,
		taskGlobalInferenceAuthority: establishTaskGlobalInferenceAuthority({
			envelope,
			singleAgentExecution: true,
		}),
		tools: [r22xInspectionTool(), r22xEditTool(), r22xNovelReadTool()],
		maxIterations: 400,
		boundedObjectivePolicy: { enabled: true },
		executionStagnationPolicy: {
			...R22X_PRODUCTION_POLICY,
			terminalAuthority: (observation: ExecutionStagnationTerminalObservation) => {
				terminalObservation = observation
				const decision = decideExecutionStagnationTermination(observation, R22X_PRODUCTION_POLICY)
				if (decision.kind !== "terminate") return undefined
				terminations.push(decision.reason)
				return { terminate: true, reason: decision.reason }
			},
		},
	})
	const r2Activity: string[] = []
	runtime.subscribe((event) => {
		if (event.type !== "status-notice") return
		const metadata = event.metadata as Record<string, unknown> | undefined
		if (metadata?.kind !== "bounded_objective_recovery") return
		r2Activity.push(String(metadata.phase ?? "unknown"))
	})
	let status = "returned"
	try {
		const result = await runtime.run("Complete the bounded repair.")
		status = result.status
	} catch {
		status = "threw"
	}
	const snapshot = runtime.executionStagnationDecisionSnapshot() as { records?: Array<Record<string, unknown>> } | undefined
	const runTerminated = emitted.filter((e) => e.event === "run_terminated")
	return {
		sessionId,
		occurrence: runTerminated[0]?.observation.runId as string | undefined,
		status,
		dispatches: model.requests.length,
		terminations,
		terminalObservation,
		decisionRecords: (snapshot?.records ?? []) as Array<Record<string, unknown>>,
		runTerminated,
		abortRequested: emitted.filter((e) => e.event === "run_abort_requested"),
		r2Activity,
	}
}

/**
 * ONE composed correspondence row, with INDEPENDENTLY DECLARED expectations.
 * Every field is expected to be the exact value the DESIGNED contract requires;
 * it is never derived from the observed value under test.
 */
interface R22xComposedRow {
	appliedStopReason: string | undefined
	appliedOutcome: string | undefined
	terminalStatus: string | undefined
	attributionOrigin: string | undefined
	attributionLinkage: string | undefined
	attributionStopReasonClass: string | undefined
	attributionOutcomeClass: string | undefined
	settlementReason: string | undefined
	pauseCause: string | undefined
	pauseLabel: string | undefined
	pauseDetail: string | undefined
	measuredStreak: unknown
	measuredThreshold: unknown
}

function r22xAssertComposedRow(row: R22xComposedRow): void {
	// 1. exact terminal reason (the independent reconnaissance cause)
	expect(row.appliedStopReason).toBe(RECON)
	// 2. admitted applied/terminal status (applied, not proposed)
	expect(row.appliedOutcome).toBe("applied")
	expect(row.terminalStatus).toBe("aborted")
	// 3. distinct evaluation/attribution
	expect(row.attributionOrigin).toBe("RUNTIME_TERMINAL_RECORD")
	expect(row.attributionLinkage).toBe("BOUND_EXACT_OCCURRENCE")
	expect(row.attributionStopReasonClass).toBe(RECON)
	expect(row.attributionOutcomeClass).toBe("applied")
	// 4. correct settlement/disposition (never the ordinary stagnation cause)
	expect(row.settlementReason).toBe(RECON)
	expect(row.settlementReason).not.toBe(OLD)
	// 5. truthful operator pause label/detail (no false nonadvancement claim)
	expect(row.pauseCause).toBe("execution_stagnation_exhausted")
	expect(row.pauseLabel).toBe(PAUSE_RECONNAISSANCE_EXHAUSTED_LABEL)
	expect(row.pauseDetail).toContain("reconnaissance continuation limit reached")
	expect(row.pauseDetail).not.toContain("consecutive unproductive rounds")
	// 6. preserved measured counters
	expect(row.measuredStreak).toBe(0)
	expect(row.measuredThreshold).toBe(5)
}

describe("ESPC-03 C1-C14-C2 R22-X — ONE applied reconnaissance occurrence across the composed chain", () => {
	it("drives the real runtime to the applied recon stop and hands THAT occurrence through every real receiver", async () => {
		_resetSdkAbortCauseRetention()
		const trace = await r22xDriveComposedReconStop()

		// ---- 1. THE ACTUAL APPLIED STOP AT THE RUNTIME DECISION/APPLICATION SEAM
		expect(trace.terminations).toEqual([RECON])
		expect(trace.status).toBe("aborted")
		expect(trace.runTerminated).toHaveLength(1)
		expect(trace.abortRequested).toHaveLength(1)
		expect(trace.r2Activity).toHaveLength(0)
		const occurrence = trace.occurrence
		expect(typeof occurrence).toBe("string")
		expect(occurrence?.length).toBeGreaterThan(0)

		// The runtime's OWN terminated observation records the applied outcome.
		const terminatedPayload = trace.runTerminated[0].payload
		expect(terminatedPayload.stopReason).toBe(RECON)
		expect(terminatedPayload.stagnationTerminalOutcome).toBe("applied")
		expect(terminatedPayload.status).toBe("aborted")

		// The terminal APPLICATION record is the committed outcome, not a proposal.
		const application = trace.decisionRecords.filter((r) => r.kind === "terminal_application").at(-1)
		expect(application?.stopReason).toBe(RECON)
		expect(application?.terminalOutcome).toBe("applied")
		// A recovery_evaluation for the recon reason was actually recorded.
		const reconEvaluations = trace.decisionRecords
			.filter((r) => r.kind === "recovery_evaluation")
			.filter((r) => r.evaluationReason === RECON_EVAL)
		expect(reconEvaluations).toHaveLength(1)

		// Case premises: below the ordinary unproductive threshold, no actionable
		// authorized intervention, no extra autonomous dispatch / R2 activation.
		expect(trace.terminalObservation?.unproductiveRounds).toBe(0)
		expect(trace.terminalObservation?.authorizedInterventionActionable).toBe(false)

		// ---- 2. THE RETAINED APPLIED-STOP EVIDENCE (exact-occurrence join)
		const evidence = getRetainedAppliedStopEvidence(trace.sessionId, occurrence)
		expect(evidence).toBeDefined()
		expect(evidence?.terminalStatus).toBe("aborted")
		expect(evidence?.stagnationTerminalOutcome).toBe("applied")
		expect(evidence?.stopReason).toBe(RECON)
		expect(evidence?.occurrence).toBe(occurrence)
		expect(evidence?.detail?.stopReasonCode).toBe(RECON)

		// Measured counters SURVIVE in the retained abort-request evidence (the
		// recon cause does not project sequence/counters into pause detail).
		const snapshot = getSdkAbortCauseSnapshots().find(
			(s) => s.identity.sessionId === trace.sessionId && s.identity.runId === occurrence,
		)
		expect(snapshot).toBeDefined()
		const retainedRequest = snapshot?.events.find((e) => e.event === "run_abort_requested")
		expect(retainedRequest?.payload.stagnationUnproductiveRounds).toBe(0)
		expect(retainedRequest?.payload.stagnationUnproductiveRoundThreshold).toBe(5)
		expect(retainedRequest?.payload.stagnationRunInstructionsInjected).toBe(4)
		expect(retainedRequest?.payload.stagnationMaxTotalRecoveryInstructions).toBe(4)
		expect(retainedRequest?.payload.stagnationEpisodeInstructionsInjected).toBe(0)
		expect(retainedRequest?.payload.stagnationMaxRecoveryInstructions).toBe(2)

		// ---- 3. THE REAL ATTRIBUTION RECEIVER (exact-occurrence match)
		const attribution = readTerminalOccurrenceAttribution(trace.sessionId, occurrence, {
			type: "done",
			reason: "aborted",
		})
		expect(attribution.terminalProducerOrigin).toBe("RUNTIME_TERMINAL_RECORD")
		expect(attribution.terminalProducerIngressLinkage).toBe("BOUND_EXACT_OCCURRENCE")
		expect(attribution.runtimeTerminalStatusClass).toBe("aborted")
		expect(attribution.runtimeStopReasonClass).toBe(RECON)
		expect(attribution.runtimeStagnationOutcomeClass).toBe("applied")
		expect(RUNTIME_STOP_REASON_CLASSES).toContain(RECON)

		// ---- 4. THE REAL TYPED DECISION-HISTORY / INCIDENT PROJECTOR
		const projectedHistory = projectStagnationDecisionHistory(trace.decisionRecords)
		expect(projectedHistory.filter((r) => r.evaluationReason === RECON_EVAL)).toHaveLength(1)
		const projectedApplication = projectedHistory.filter((r) => r.kind === "terminal_application").at(-1)
		expect(projectedApplication?.stopReason).toBe(RECON)
		expect(projectedApplication?.terminalOutcome).toBe("applied")
		const projectedAbort = projectMbtPayload(retainedRequest?.payload as Record<string, unknown>)
		expect(projectedAbort.stopReason).toBe(RECON)
		expect(projectedAbort.stagnationStopReason).toBe(RECON)
		expect(Array.isArray(projectedAbort.stagnationDecisionHistory)).toBe(true)

		// ---- 5. THE REAL SETTLEMENT WRITER SEAM
		const settlement = observeExecutionStagnationSettlement(trace.sessionId, evidence?.stopReason)
		expect(settlement.reason).toBe(RECON)
		expect(settlement.reason).not.toBe(OLD)
		recordExecutionStagnationSettlement(trace.sessionId, occurrence, settlement)
		expect(readExecutionStagnationSettlement(trace.sessionId, occurrence)).toEqual(settlement)
		// The settlement projector keeps the APPLIED cause when the caller has one,
		// and still falls back to the canonical stagnation cause when it does not.
		expect(projectExecutionStagnationSettlement(null, evidence?.stopReason).reason).toBe(RECON)
		expect(projectExecutionStagnationSettlement(null).reason).toBe(OLD)

		// ---- 6. THE REAL OPERATOR PAUSE CLASSIFICATION / PRESENTATION
		const cause = classifyPauseCauseFromAppliedTerminalOutcome(evidence)
		expect(cause).toBe("execution_stagnation_exhausted")
		const presentation = pauseReasonPresentation({
			cause,
			seq: 1,
			sourceOccurrence: evidence?.occurrence,
			detail: evidence?.detail,
		})
		expect(presentation.label).toBe(PAUSE_RECONNAISSANCE_EXHAUSTED_LABEL)
		expect(presentation.detail).toContain("reconnaissance continuation limit reached")
		expect(presentation.detail).not.toContain("consecutive unproductive rounds")

		// ---- ONE COMPOSED CORRESPONDENCE ROW (independently declared expectations)
		r22xAssertComposedRow({
			appliedStopReason: evidence?.stopReason,
			appliedOutcome: evidence?.stagnationTerminalOutcome,
			terminalStatus: evidence?.terminalStatus,
			attributionOrigin: attribution.terminalProducerOrigin,
			attributionLinkage: attribution.terminalProducerIngressLinkage,
			attributionStopReasonClass: attribution.runtimeStopReasonClass,
			attributionOutcomeClass: attribution.runtimeStagnationOutcomeClass,
			settlementReason: settlement.reason,
			pauseCause: cause,
			pauseLabel: presentation.label,
			pauseDetail: presentation.detail,
			measuredStreak: retainedRequest?.payload.stagnationUnproductiveRounds,
			measuredThreshold: retainedRequest?.payload.stagnationUnproductiveRoundThreshold,
		})
	})
})

describe("ESPC-03 C1-C14-C2 R22-X — adverse identity and cause controls", () => {
	it("does not attribute or consume the applied stop for a wrong occurrence/session/run (same reason string)", async () => {
		_resetSdkAbortCauseRetention()
		const trace = await r22xDriveComposedReconStop()
		const occurrence = trace.occurrence as string
		expect(trace.terminations).toEqual([RECON])

		// The retained snapshot DOES carry the recon reason string for the target
		// occurrence — the control must discriminate by IDENTITY, not by reason.
		const snapshots = getSdkAbortCauseSnapshots()
		expect(snapshots.some((s) => s.identity.sessionId === trace.sessionId && s.identity.runId === occurrence)).toBe(true)

		// ---- WRONG OCCURRENCE (same reason string, different occurrence)
		const foreignOccurrence = `${occurrence}-other`
		expect(getRetainedAppliedStopEvidence(trace.sessionId, foreignOccurrence)).toBeUndefined()
		const wrongOccurrenceAttribution = readTerminalOccurrenceAttribution(trace.sessionId, foreignOccurrence, {
			type: "done",
			reason: "aborted",
		})
		expect(wrongOccurrenceAttribution.terminalProducerIngressLinkage).toBe("UNBOUND")
		expect(wrongOccurrenceAttribution.terminalProducerOrigin).not.toBe("RUNTIME_TERMINAL_RECORD")
		expect(wrongOccurrenceAttribution.runtimeStopReasonClass).toBeUndefined()
		expect(wrongOccurrenceAttribution.runtimeStagnationOutcomeClass).toBeUndefined()

		// ---- WRONG SESSION (correct occurrence)
		expect(getRetainedAppliedStopEvidence("sess-unrelated", occurrence)).toBeUndefined()
		// ---- UNDEFINED OCCURRENCE (session is not an execution occurrence)
		expect(getRetainedAppliedStopEvidence(trace.sessionId, undefined)).toBeUndefined()

		// ---- the pause writer resolver must NOT consume the foreign occurrence
		expect(resolvePauseCauseForWriter(RUNTIME_INTERRUPTION_WRITER, trace.sessionId, foreignOccurrence)?.cause).toBe(
			"unavailable",
		)
		expect(resolvePauseCauseForWriter(RUNTIME_INTERRUPTION_WRITER, "sess-unrelated", occurrence)?.cause).toBe("unavailable")
		expect(resolvePauseCauseForWriter(RUNTIME_INTERRUPTION_WRITER, trace.sessionId, undefined)?.cause).toBe("unavailable")

		// ---- the CORRECT occurrence DOES resolve to the recon pause cause
		const correctResolution = resolvePauseCauseForWriter(RUNTIME_INTERRUPTION_WRITER, trace.sessionId, occurrence)
		expect(correctResolution?.cause).toBe("execution_stagnation_exhausted")
		expect(correctResolution?.sourceOccurrence).toBe(occurrence)
		expect(correctResolution?.detail?.stopReasonCode).toBe(RECON)

		// ---- the wrong occurrence cannot donate a settlement reason either
		const evidence = getRetainedAppliedStopEvidence(trace.sessionId, occurrence)
		expect(evidence?.stopReason).toBe(RECON)
		expect(getRetainedAppliedStopEvidence(trace.sessionId, foreignOccurrence)).toBeUndefined()
		expect(getRetainedAppliedStopEvidence(trace.sessionId, foreignOccurrence)?.stopReason).toBeUndefined()
	})

	it("conserves the decided-but-not-applied, operator-abort and unknown/malformed fallbacks and is observer-sensitive", async () => {
		_resetSdkAbortCauseRetention()
		const trace = await r22xDriveComposedReconStop()
		const occurrence = trace.occurrence as string
		const evidence = getRetainedAppliedStopEvidence(trace.sessionId, occurrence)
		expect(evidence?.stopReason).toBe(RECON)
		// SAME observed reason token is used for every adverse classification.
		const observedReason = evidence?.stopReason as string

		// ---- DECIDED BUT NOT APPLIED / NON-TERMINAL: NO invented applied cause
		expect(
			classifyPauseCauseFromAppliedTerminalOutcome({
				terminalStatus: "aborted",
				stagnationTerminalOutcome: "requested",
				stopReason: observedReason,
			}),
		).toBe("unavailable")
		expect(
			classifyPauseCauseFromAppliedTerminalOutcome({
				terminalStatus: "aborted",
				stagnationTerminalOutcome: "not_applied",
				stopReason: observedReason,
			}),
		).toBe("unavailable")
		expect(
			classifyPauseCauseFromAppliedTerminalOutcome({
				stagnationTerminalOutcome: "applied",
				stopReason: observedReason,
			}),
		).toBe("unavailable")
		expect(
			classifyPauseCauseFromAppliedTerminalOutcome({
				terminalStatus: "failed",
				stagnationTerminalOutcome: "applied",
				stopReason: observedReason,
			}),
		).toBe("unavailable")

		// ---- UNKNOWN / MALFORMED REASON: fallbacks conserved
		expect(
			classifyPauseCauseFromAppliedTerminalOutcome({
				terminalStatus: "aborted",
				stagnationTerminalOutcome: "applied",
				stopReason: "execution_stagnation_some_unknown_reason",
			}),
		).toBe("unavailable")
		expect(
			classifyPauseCauseFromAppliedTerminalOutcome({
				terminalStatus: "aborted",
				stagnationTerminalOutcome: "applied",
			}),
		).toBe("unavailable")
		// The ordinary stagnation stop is UNCHANGED by this supplement.
		expect(
			classifyPauseCauseFromAppliedTerminalOutcome({
				terminalStatus: "aborted",
				stagnationTerminalOutcome: "applied",
				stopReason: OLD,
			}),
		).toBe("execution_stagnation_exhausted")
		// The ordinary cause still presents the stagnation detail, not recon text.
		const ordinary = pauseReasonPresentation({
			cause: "execution_stagnation_exhausted",
			seq: 1,
			detail: { stopReasonCode: OLD, finalUnproductiveRounds: 5, unproductiveRoundThreshold: 5 },
		})
		expect(ordinary.detail).toContain("consecutive unproductive rounds")
		expect(ordinary.detail).not.toContain("reconnaissance continuation limit reached")

		// ---- THE COMPOSED ROW FOR THE ACTUAL OCCURRENCE (observer sensitivity)
		const attribution = readTerminalOccurrenceAttribution(trace.sessionId, occurrence, {
			type: "done",
			reason: "aborted",
		})
		const settlement = observeExecutionStagnationSettlement(trace.sessionId, evidence?.stopReason)
		const cause = classifyPauseCauseFromAppliedTerminalOutcome(evidence)
		const presentation = pauseReasonPresentation({
			cause,
			seq: 1,
			sourceOccurrence: evidence?.occurrence,
			detail: evidence?.detail,
		})
		const snapshot = getSdkAbortCauseSnapshots().find(
			(s) => s.identity.sessionId === trace.sessionId && s.identity.runId === occurrence,
		)
		const retainedRequest = snapshot?.events.find((e) => e.event === "run_abort_requested")
		const correctRow: R22xComposedRow = {
			appliedStopReason: evidence?.stopReason,
			appliedOutcome: evidence?.stagnationTerminalOutcome,
			terminalStatus: evidence?.terminalStatus,
			attributionOrigin: attribution.terminalProducerOrigin,
			attributionLinkage: attribution.terminalProducerIngressLinkage,
			attributionStopReasonClass: attribution.runtimeStopReasonClass,
			attributionOutcomeClass: attribution.runtimeStagnationOutcomeClass,
			settlementReason: settlement.reason,
			pauseCause: cause,
			pauseLabel: presentation.label,
			pauseDetail: presentation.detail,
			measuredStreak: retainedRequest?.payload.stagnationUnproductiveRounds,
			measuredThreshold: retainedRequest?.payload.stagnationUnproductiveRoundThreshold,
		}
		// correct record passes the exact independently-declared assertions
		expect(() => r22xAssertComposedRow(correctRow)).not.toThrow()
		// wrong reason FAILS (receiver and comparator both reject the substitution)
		expect(() => r22xAssertComposedRow({ ...correctRow, appliedStopReason: OLD })).toThrow()
		expect(() => r22xAssertComposedRow({ ...correctRow, attributionStopReasonClass: OLD })).toThrow()
		expect(() => r22xAssertComposedRow({ ...correctRow, settlementReason: OLD })).toThrow()
		// wrong counters FAIL
		expect(() => r22xAssertComposedRow({ ...correctRow, measuredStreak: 5 })).toThrow()
		expect(() => r22xAssertComposedRow({ ...correctRow, measuredThreshold: 2 })).toThrow()
		// substitution of the unrelated occurrence FAILS (its evidence is undefined)
		const foreignEvidence = getRetainedAppliedStopEvidence(trace.sessionId, `${occurrence}-other`)
		expect(() =>
			r22xAssertComposedRow({
				...correctRow,
				appliedStopReason: foreignEvidence?.stopReason,
				appliedOutcome: foreignEvidence?.stagnationTerminalOutcome,
				terminalStatus: foreignEvidence?.terminalStatus,
			}),
		).toThrow()
		// a decided-but-not-applied substitution FAILS
		expect(() => r22xAssertComposedRow({ ...correctRow, appliedOutcome: "requested" })).toThrow()
		// a false nonadvancement detail FAILS
		expect(() =>
			r22xAssertComposedRow({ ...correctRow, pauseDetail: "stopped after consecutive unproductive rounds" }),
		).toThrow()
	})
})
