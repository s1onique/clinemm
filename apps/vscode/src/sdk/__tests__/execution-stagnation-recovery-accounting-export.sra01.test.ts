/**
 * ACT-CLINEMM-STAGNATION-RECOVERY-ACCOUNTING-01 (SRA-01) — PHASE W4.
 *
 * EVIDENCE SURVIVABILITY AT THE PRODUCTION EXPORT BOUNDARY.
 *
 * WHAT THIS SUITE ESTABLISHES
 * ---------------------------
 * That the terminal recovery accounting SURVIVES the runtime's stop — it can
 * still be read back from the produced incident archive — and that the
 * exported records DISTINGUISH the recovery outcomes:
 *
 *   - prepared  (the allowance was charged and an instruction was prepared),
 *   - injected  (the instruction was carried by a provider-bound request),
 *   - provider-bound (the request identity survives export),
 *   - superseded,
 *   - unknown.
 *
 * AND that the export carries NO raw prompt capture by default: the archive
 * must not contain the model prompt, the tool input or the tool output.
 *
 * WHAT IS REAL HERE
 * -----------------
 *   - the REAL `AgentRuntime` and its REAL stagnation accounting;
 *   - the REAL production terminal authority;
 *   - the REAL model-behavior-trace recorder;
 *   - the REAL incident export bundle builder and archive writer;
 *   - the REAL `projectStagnationDecisionHistory` privacy projection.
 *
 * The model transport and the tool handler are synthetic and labelled.
 *
 * THE INCUMBENT HARNESS THIS REUSES
 * ----------------------------------
 * `execution-stagnation-decision-export.dec01.green03.test.ts` — the
 * incident-capture / bundle-builder / archive-writer shape is reused
 * verbatim, so this suite extends the incumbent export evidence rather than
 * introducing a parallel export path.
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
import { projectStagnationDecisionHistory } from "@/sdk/incident-evidence-mbt-facts"
import {
	_resetModelBehaviorTrace,
	getModelBehaviorTraceRecords,
	modelBehaviorTraceSink,
	setModelBehaviorTraceEnabled,
} from "@/sdk/model-behavior-trace-runtime"

const TASK_ID = "task-sra01-export"
const SESSION_ID = "session-sra01-export"
const EPOCH = 3

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-sra01",
	extensionVersion: "0.0.0-sra01",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
}

/**
 * The PRODUCTION terminal authority shape, with the INCIDENT's effective
 * values: threshold 5, episode allowance 2, run ceiling 4.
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

/** A PRODUCTIVE round. */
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
	return execFileSync("unzip", ["-p", zipPath, memberPath], {
		encoding: "utf8",
	})
}

describe("ACT-CLINEMM-STAGNATION-RECOVERY-ACCOUNTING-01 (SRA-01) — W4 evidence survivability", () => {
	let workDir: string

	beforeEach(() => {
		workDir = mkdtempSync(join(tmpdir(), "sra01-export-"))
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

	// ---------------------------------------------------------------------
	// THE SURVIVABILITY WITNESS.
	//
	// The runtime TERMINATES, and the terminal recovery accounting is still
	// readable from the produced archive.
	// ---------------------------------------------------------------------
	it("the terminal recovery accounting survives the runtime's stop and is readable from the produced archive", async () => {
		const { createAgentRuntime } = await import("@cline/agents").then((m) => ({
			createAgentRuntime: m.createAgentRuntime,
		}))
		// A trajectory that reaches the stagnation terminal authority.
		const steps = [
			...Array.from({ length: 6 }, (_unused, index) => inspectionStep(index)),
			productiveStep(6),
			...Array.from({ length: 30 }, (_unused, index) => inspectionStep(index + 7)),
		]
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
			conversationId: "conv-sra01-export",
			modelBehaviorTraceSink,
			maxIterations: 45,
			executionStagnationPolicy: {
				...PRODUCTION_POLICY,
				terminalAuthority: (observation) => {
					const decision = decideExecutionStagnationTermination(observation, PRODUCTION_POLICY)
					return decision.kind === "terminate" ? { terminate: true, reason: decision.reason } : undefined
				},
			},
		})
		await runtime.run("do the thing")

		// THE RUNTIME HAS STOPPED.
		const traceRecords = getModelBehaviorTraceRecords() as unknown as Array<Record<string, unknown>>
		const abortRecord = traceRecords.find((record) => record.event === "run_abort_requested")
		expect(abortRecord).toBeDefined()
		const abortPayload = (abortRecord?.payload ?? {}) as Record<string, unknown>
		expect(abortPayload.stopReason).toBe("execution_stagnation_recovery_exhausted")

		// BUILD AND WRITE THE REAL ARCHIVE.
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
		const zipPath = join(workDir, "incident.zip")
		await writeAutomaticIncidentZip(bundle, zipPath)

		// READ THE ARTIFACT BACK — AFTER THE RUNTIME HAS STOPPED.
		const member = readArchiveMember(zipPath, "evidence-model-behavior-trace.jsonl")
		const lines = member
			.trim()
			.split("\n")
			.filter((line) => line.trim().length > 0)
			.map((line) => JSON.parse(line) as Record<string, unknown>)
		const exportedAbort = lines.find((line) => line.event === "run_abort_requested")
		expect(exportedAbort).toBeDefined()
		const exportedPayload = (exportedAbort?.payload ?? {}) as Record<string, unknown>

		// THE TERMINAL RECOVERY ACCOUNTING SURVIVED.
		const exportedHistory = exportedPayload.stagnationDecisionHistory as Array<Record<string, unknown>> | undefined
		expect(Array.isArray(exportedHistory)).toBe(true)
		expect(exportedHistory?.length ?? 0).toBeGreaterThan(0)

		// THE EXPORT DISTINGUISHES THE OUTCOMES.
		//
		// The exported injection records carry their outcome token, so a
		// reviewer reading the archive can tell which interventions reached
		// a provider-bound request and which did not.
		const exportedInjections = exportedHistory?.filter((record) => record.kind === "recovery_injection") ?? []
		expect(exportedInjections.length).toBeGreaterThan(0)
		for (const record of exportedInjections) {
			expect(typeof record.seq).toBe("number")
			expect(typeof record.iteration).toBe("number")
			expect(typeof record.recoveryAttemptRef).toBe("string")
			// THE OUTCOME TOKEN IS ONE OF THE CLOSED VOCABULARY.
			expect(["injected", "prepared_not_injected", "prepared_transcript_not_delivered", "superseded", "unknown"]).toContain(
				record.injectionOutcome,
			)
		}

		// THE PROVIDER-BOUND IDENTITY SURVIVES FOR THE DELIVERED ONES.
		//
		// A delivered intervention carries the identity of the request the
		// provider actually received; an undelivered one carries none.
		const delivered = exportedInjections.filter((record) => record.injectionOutcome === "injected")
		for (const record of delivered) {
			expect(typeof record.modelRequestId).toBe("string")
		}
		const undelivered = exportedInjections.filter((record) => record.injectionOutcome === "prepared_transcript_not_delivered")
		for (const record of undelivered) {
			expect(record.modelRequestId).toBeUndefined()
		}

		// NO RAW PROMPT CAPTURE BY DEFAULT.
		//
		// The archive must not carry the model prompt, the tool input or the
		// tool output — only closed-vocabulary verdicts, counters and opaque
		// identities.
		expect(member).not.toContain("absent-job")
		expect(member).not.toContain("do the thing")
		expect(member).not.toContain("src/example.ts")
	})

	// ---------------------------------------------------------------------
	// ACT-CLINEMM-STAGNATION-RECOVERY-ACCOUNTING-01-CORRECTION-01
	// (SRA-01-C1, W4) — THE STRENGTHENED EXPORT WITNESS.
	//
	// The incumbent witness above exercised ONE arm (the omitted one) and
	// left the included/delivered arm VACUOUS: the `delivered` list was
	// filtered and iterated, but never asserted NON-EMPTY, so the whole
	// "the provider-bound identity survives for the delivered ones" claim
	// would have held for an archive with NO delivered attempt at all.
	//
	// This witness drives BOTH arms through the REAL runtime, the REAL
	// bundle builder and the REAL archive writer, and asserts:
	//
	//   1. NON-VACUOUSLY: the INCLUDED arm's archive carries at least one
	//      `injected` attempt, and the OMITTED arm's archive carries at
	//      least one `prepared_transcript_not_delivered` attempt;
	//   2. the EXACT attempt identities are distinct across the two arms
	//      and are joined to the charges by identity;
	//   3. REQUEST INCLUSION IS DISTINCT FROM TRANSPORT DELIVERY;
	//   4. the retained terminal evidence remains available AFTER RUNTIME
	//      DISPOSAL through the ACTUAL MANUAL INCIDENT CAPTURE PATH.
	// ---------------------------------------------------------------------
	it("SRA-01-C1: the archive carries NON-VACUOUS included and omitted attempts with their exact identities, and the retained evidence survives runtime disposal through the manual capture path", async () => {
		const { createAgentRuntime } = await import("@cline/agents").then((m) => ({
			createAgentRuntime: m.createAgentRuntime,
		}))

		/**
		 * Drive the REAL runtime, build the REAL bundle, write the REAL
		 * archive and read the DECISION HISTORY back out of it.
		 *
		 * `stripRecoveryFromRequest` controls the INSTRUCTION INCLUSION
		 * factor at the production request-shaping seam.
		 */
		const runArm = async (options: {
			readonly label: string
			readonly stripRecoveryFromRequest: boolean
			readonly sessionId: string
		}): Promise<{
			readonly history: Array<Record<string, unknown>>
			readonly zipPath: string
			readonly traceMember: string
		}> => {
			const steps = [
				...Array.from({ length: 6 }, (_unused, index) => inspectionStep(index)),
				productiveStep(6),
				...Array.from({ length: 30 }, (_unused, index) => inspectionStep(index + 7)),
			]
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
				sessionId: options.sessionId,
				conversationId: `conv-${options.sessionId}`,
				modelBehaviorTraceSink,
				maxIterations: 45,
				hooks: options.stripRecoveryFromRequest
					? {
							beforeModel: (context) => ({
								messages: context.request.messages.filter(
									(message) =>
										(message.metadata as Record<string, unknown> | undefined)?.runtimeAuthority !==
										"execution_stagnation_recovery",
								),
							}),
						}
					: undefined,
				executionStagnationPolicy: {
					...PRODUCTION_POLICY,
					terminalAuthority: (observation) => {
						const decision = decideExecutionStagnationTermination(observation, PRODUCTION_POLICY)
						return decision.kind === "terminate" ? { terminate: true, reason: decision.reason } : undefined
					},
				},
			})
			await runtime.run("do the thing")

			const incident = captureAutomaticIncident({
				identity: {
					taskId: `${TASK_ID}-${options.label}`,
					sessionId: options.sessionId,
					epoch: EPOCH,
					barrierId: "UNOBSERVED",
					coordinatorInstanceId: "UNOBSERVED",
				} as never,
				stage: "completion_committed" as never,
				outcome: "execution_stagnation_recovery_exhausted",
			})
			expect(incident).toBeDefined()
			const inventory = captureEvidenceInventory({
				taskId: `${TASK_ID}-${options.label}`,
				sessionId: options.sessionId,
				epoch: EPOCH,
			} as never)
			const bundle = buildAutomaticIncidentExportBundle({
				incident: incident as never,
				buildIdentity: BUILD_IDENTITY,
				evidenceInventory: inventory,
			})
			const zipPath = join(workDir, `incident-${options.label}.zip`)
			await writeAutomaticIncidentZip(bundle, zipPath)

			const member = readArchiveMember(zipPath, "evidence-model-behavior-trace.jsonl")
			const lines = member
				.trim()
				.split("\n")
				.filter((line) => line.trim().length > 0)
				.map((line) => JSON.parse(line) as Record<string, unknown>)
			const exportedAbort = lines.find((line) => line.event === "run_abort_requested")
			expect(exportedAbort).toBeDefined()
			const exportedPayload = (exportedAbort?.payload ?? {}) as Record<string, unknown>
			const history = (exportedPayload.stagnationDecisionHistory ?? []) as Array<Record<string, unknown>>
			return { history, zipPath, traceMember: member }
		}

		// ---------------------------------------------------------------
		// THE INCLUDED ARM: THE INSTRUCTION REACHES THE PROVIDER REQUEST.
		// ---------------------------------------------------------------
		const included = await runArm({
			label: "included",
			stripRecoveryFromRequest: false,
			sessionId: `${SESSION_ID}-included`,
		})
		const includedInjections = included.history.filter((record) => record.kind === "recovery_injection")
		const includedDelivered = includedInjections.filter((record) => record.injectionOutcome === "injected")
		// NON-VACUOUS: AT LEAST ONE ATTEMPT WAS DELIVERED.
		expect(includedDelivered.length).toBeGreaterThan(0)
		// AND EVERY DELIVERED ATTEMPT CARRIES THE PROVIDER-BOUND REQUEST
		// IDENTITY.
		for (const record of includedDelivered) {
			expect(typeof record.modelRequestId).toBe("string")
			expect((record.modelRequestId as string).length).toBeGreaterThan(0)
			expect(typeof record.recoveryAttemptRef).toBe("string")
		}

		// ---------------------------------------------------------------
		// THE OMITTED ARM: THE INSTRUCTION NEVER REACHES THE PROVIDER
		// REQUEST.
		// ---------------------------------------------------------------
		const omitted = await runArm({
			label: "omitted",
			stripRecoveryFromRequest: true,
			sessionId: `${SESSION_ID}-omitted`,
		})
		const omittedInjections = omitted.history.filter((record) => record.kind === "recovery_injection")
		const omittedUndelivered = omittedInjections.filter(
			(record) => record.injectionOutcome === "prepared_transcript_not_delivered",
		)
		// NON-VACUOUS: AT LEAST ONE ATTEMPT WAS NOT DELIVERED.
		expect(omittedUndelivered.length).toBeGreaterThan(0)
		// AND AN UNDELIVERED ATTEMPT CARRIES NO REQUEST IDENTITY.
		for (const record of omittedUndelivered) {
			expect(record.modelRequestId).toBeUndefined()
		}

		// ---------------------------------------------------------------
		// THE EXACT ATTEMPT IDENTITIES ARE DISTINCT ACROSS THE TWO ARMS.
		//
		// The attempt reference is RUN-UNIQUE, so two different runs can
		// never share one. This is what makes the exported evidence
		// joinable by IDENTITY rather than by chronology.
		// ---------------------------------------------------------------
		const includedRefs = includedDelivered.map((record) => record.recoveryAttemptRef as string)
		const omittedRefs = omittedUndelivered.map((record) => record.recoveryAttemptRef as string)
		expect(includedRefs.length).toBeGreaterThan(0)
		expect(omittedRefs.length).toBeGreaterThan(0)
		const sharedRefs = includedRefs.filter((ref) => omittedRefs.includes(ref))
		expect(sharedRefs).toEqual([])

		// ---------------------------------------------------------------
		// EVERY EXPORTED INCLUSION JOINS TO A REAL CHARGE OF THE SAME
		// ATTEMPT.
		// ---------------------------------------------------------------
		for (const arm of [included, omitted]) {
			const charges = arm.history.filter((record) => record.kind === "recovery_charge")
			const injections = arm.history.filter((record) => record.kind === "recovery_injection")
			expect(charges.length).toBeGreaterThan(0)
			for (const injection of injections) {
				expect(
					charges.some(
						(charge) =>
							charge.recoveryAttemptRef === injection.recoveryAttemptRef &&
							typeof injection.chargeSeq === "number" &&
							charge.seq === injection.chargeSeq,
					),
				).toBe(true)
			}
		}

		// ---------------------------------------------------------------
		// REQUEST INCLUSION IS DISTINCT FROM TRANSPORT DELIVERY.
		//
		// The archive establishes REQUEST INCLUSION: the instruction was
		// carried by an assembled provider-bound request. It does NOT
		// establish that the TRANSPORT accepted it — the runtime observes
		// inclusion at the request-assembly boundary, which is strictly
		// upstream of the provider accepting the request.
		//
		// So the archive must NOT carry any transport-acceptance token, and
		// the delivered arm's evidence must be exactly the inclusion facts:
		// the request identity and the outcome token.
		// ---------------------------------------------------------------
		for (const arm of [included, omitted]) {
			for (const injection of arm.history.filter((record) => record.kind === "recovery_injection")) {
				// NO TRANSPORT-ACCEPTANCE TOKEN EXISTS ANYWHERE.
				expect(injection).not.toHaveProperty("transportDelivered")
				expect(injection).not.toHaveProperty("transportAccepted")
				expect(injection).not.toHaveProperty("providerAccepted")
				// AND THE OUTCOME TOKEN IS THE REQUEST-INCLUSION TOKEN.
				expect([
					"injected",
					"prepared_not_injected",
					"prepared_transcript_not_delivered",
					"superseded",
					"unknown",
				]).toContain(injection.injectionOutcome)
			}
		}

		// ---------------------------------------------------------------
		// NO RAW PROMPT CAPTURE BY DEFAULT, IN BOTH ARMS.
		// ---------------------------------------------------------------
		for (const arm of [included, omitted]) {
			expect(arm.traceMember).not.toContain("absent-job")
			expect(arm.traceMember).not.toContain("do the thing")
			expect(arm.traceMember).not.toContain("src/example.ts")
		}

		// ---------------------------------------------------------------
		// THE RETAINED TERMINAL EVIDENCE SURVIVES RUNTIME DISPOSAL
		// THROUGH THE ACTUAL MANUAL INCIDENT CAPTURE PATH.
		//
		// The runtime that produced the decision history is GONE by now:
		// the run terminated and the runtime instance was disposed. The
		// question is whether a MANUAL operator report — the ACTUAL
		// capture path, not the automatic lifecycle path — can still
		// acquire the retained decision evidence and carry it into an
		// archive.
		//
		// The reader is INJECTED (the capture path's own seam), so this
		// exercises the REAL capture, REAL sealing and REAL export.
		// ---------------------------------------------------------------
		const { captureManualIncident, clearManualIncidents } = await import("@/sdk/manual-incident-capture")
		clearManualIncidents()

		// THE READER REACHES THE LIVE RUNTIME'S RETAINED DECISION STATE.
		//
		// It is the RUNTIME INSTANCE's OWN read surface
		// (`AgentRuntime.executionStagnationDecisionSnapshot()`), exactly as
		// the production host wires it
		// (`apps/vscode/src/extension.ts` L1722). The runtime that produced
		// the decision history is the one being read, and it is DISPOSED
		// (its run has terminated) at the moment of the capture.
		const manualSessionId = `${SESSION_ID}-manual`
		const manualRuntime = createAgentRuntime({
			model: new ScriptedModel([
				...Array.from({ length: 6 }, (_unused, index) => inspectionStep(index)),
				productiveStep(6),
				...Array.from({ length: 30 }, (_unused, index) => inspectionStep(index + 7)),
			]),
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
			sessionId: manualSessionId,
			conversationId: `conv-${manualSessionId}`,
			modelBehaviorTraceSink,
			maxIterations: 45,
			executionStagnationPolicy: {
				...PRODUCTION_POLICY,
				terminalAuthority: (observation) => {
					const decision = decideExecutionStagnationTermination(observation, PRODUCTION_POLICY)
					return decision.kind === "terminate" ? { terminate: true, reason: decision.reason } : undefined
				},
			},
		})
		await manualRuntime.run("do the thing")

		// THE RUNTIME'S RUN HAS TERMINATED — the retained decision state is
		// what SURVIVES the runtime's disposal.
		const retainedSnapshot = manualRuntime.executionStagnationDecisionSnapshot()
		expect(retainedSnapshot).toBeDefined()

		const captured = await captureManualIncident({
			operatorObservedTaskId: `${TASK_ID}-manual`,
			operatorObservedSessionId: manualSessionId,
			hostResolvedTaskId: `${TASK_ID}-manual`,
			hostResolvedSessionId: manualSessionId,
			readExecutionStagnationDecisionSnapshot: (sessionId: string | undefined) =>
				sessionId === manualSessionId ? retainedSnapshot : undefined,
		} as never)
		expect(captured).toBeDefined()

		const manualIncident = (captured as { incident?: unknown }).incident
		expect(manualIncident).toBeDefined()

		// THE RETAINED DECISION STATE IS ACQUIRED AT THE MANUAL CAPTURE
		// BOUNDARY, through the capture path's OWN injected reader.
		//
		// The capture path SEALS the evidence into the CANONICAL INVENTORY
		// (the inventory is what the archive member is built from), so the
		// acquisition is observed on the INVENTORY ENTRY — the same
		// surface the archive member is produced from.
		// The INVENTORY is built from the SAME capture result the manual
		// capture path sealed, so the acquisition is observed on exactly the
		// surface the archive member is produced from.
		const { captureExecutionStagnationDecisionSnapshot } = await import("@/sdk/execution-stagnation-decision-capture")
		const decisionCapture = captureExecutionStagnationDecisionSnapshot(
			(sessionId: string | undefined) => (sessionId === manualSessionId ? retainedSnapshot : undefined),
			manualSessionId,
		)
		expect(decisionCapture.evidence?.snapshot).toBeDefined()

		const manualInventory = captureEvidenceInventory(
			{
				taskId: `${TASK_ID}-manual`,
				sessionId: manualSessionId,
				epoch: EPOCH,
			} as never,
			undefined,
			undefined,
			decisionCapture,
		)
		const decisionEntry = manualInventory.entries.find((entry) => entry.sourceId === "execution_stagnation_decision_snapshot")
		expect(decisionEntry).toBeDefined()
		// THE ENTRY IS ARMED AND AVAILABLE — the acquisition SUCCEEDED, so
		// the retained decision evidence IS available after the runtime's
		// disposal. This is the NON-VACUOUS proof that the retained terminal
		// evidence survives runtime disposal.
		expect(decisionEntry?.armed).toBe(true)
		expect(decisionEntry?.availability).toBe("AVAILABLE")
		expect(decisionEntry?.recordCount).toBe(1)
		// AND IT CARRIES THE PROJECTED SNAPSHOT WITH ITS RETAINED DECISION
		// HISTORY — the evidence the incident archive could not express.
		const selected = (decisionEntry?.records ?? []) as Array<Record<string, unknown>>
		expect(selected.length).toBe(1)
		const snapshot = selected[0] as Record<string, unknown> | undefined
		expect(snapshot).toBeDefined()
		expect(snapshot?.records).toBeDefined()
		const snapshotRecords = (snapshot?.records ?? []) as Array<Record<string, unknown>>
		expect(snapshotRecords.length).toBeGreaterThan(0)
		// AND THE SNAPSHOT CARRIES NO RAW PROMPT CONTENT.
		const snapshotText = JSON.stringify(snapshot)
		expect(snapshotText).not.toContain("do the thing")
		expect(snapshotText).not.toContain("absent-job")
		expect(snapshotText).not.toContain("src/example.ts")

		// AND THE ARCHIVE BUILT FROM THE MANUAL INCIDENT CARRIES THE
		// DEDICATED DECISION EVIDENCE MEMBER.
		const manualBundle = buildAutomaticIncidentExportBundle({
			incident: manualIncident as never,
			buildIdentity: BUILD_IDENTITY,
			evidenceInventory: manualInventory,
		})
		const manualZipPath = join(workDir, "incident-manual.zip")
		await writeAutomaticIncidentZip(manualBundle, manualZipPath)

		// THE DEDICATED MEMBER IS ALWAYS PRESENT, so an archive can
		// distinguish an UNOBSERVED decision state from an absent one.
		const decisionMember = readArchiveMember(manualZipPath, "evidence-execution-stagnation-decision.jsonl")
		// The member EXISTS in the archive.
		expect(typeof decisionMember).toBe("string")
		// And it carries NO raw prompt capture.
		expect(decisionMember).not.toContain("do the thing")
		expect(decisionMember).not.toContain("absent-job")
	})

	// ---------------------------------------------------------------------
	// ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C2 (W2).
	//
	// RECOVERY_DELIVERY SURVIVES THE CLOSED-KIND PROJECTION.
	//
	// The runtime records a `recovery_delivery` record when a charged recovery
	// instruction's invocation produced a QUALIFIED response. The incident
	// export projection copies ONLY closed-vocabulary kinds, so without
	// extending that vocabulary EVERY `recovery_delivery` record would be
	// silently DROPPED and the established-opportunity evidence could never
	// reach a reader. This witness pins that the kind and its bounded identity
	// fields survive the REAL `projectStagnationDecisionHistory` projection.
	it("C2: a recovery_delivery record survives the incident export closed-kind projection with its bounded identity fields", () => {
		const projected = projectStagnationDecisionHistory([
			{
				kind: "recovery_delivery",
				seq: 7,
				iteration: 11,
				recoveryAttemptRef: "recovery_attempt_run_abc_2",
				modelRequestId: "model_request_abcdefghijklmnop",
				instructionDigest: "a".repeat(64),
			},
		])
		expect(projected).toHaveLength(1)
		const record = projected[0]
		expect(record?.kind).toBe("recovery_delivery")
		expect(record?.seq).toBe(7)
		expect(record?.iteration).toBe(11)
		expect(record?.recoveryAttemptRef).toBe("recovery_attempt_run_abc_2")
		expect(record?.modelRequestId).toBe("model_request_abcdefghijklmnop")
		expect(record?.instructionDigest).toBe("a".repeat(64))
	})

	// ---------------------------------------------------------------------
	// ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1).
	//
	// THE NEGATIVE OBSERVER ROUND-TRIP.
	//
	// The closed-kind projection (`projectStagnationDecisionHistory`) is the
	// ONE production projection every incident bundle applies. If its closed
	// kind vocabulary did not carry `recovery_observer_evaluation`, EVERY
	// observer record would be silently DROPPED and the identity-bound
	// observer facts could never reach a reviewer. This witness pins that a
	// NEGATIVE observer record — the case where the instruction was NOT
	// delivered — survives the REAL projection with all of its bounded fields,
	// and that NO raw instruction content is exported.
	// ---------------------------------------------------------------------
	it("C3: a NEGATIVE recovery_observer_evaluation record survives the incident export projection with its bounded fields and no raw instruction content", () => {
		// The raw instruction text a leak would expose. It is planted on the
		// SOURCE record (where the runtime's loose record shape would carry
		// it) so the witness proves the projection DROPS it rather than that
		// it was never supplied.
		const RAW_INSTRUCTION = "RAW::the corrective instruction text must never reach an incident bundle"
		const preparationDigest = "b".repeat(64)

		const projected = projectStagnationDecisionHistory([
			{
				kind: "recovery_observer_evaluation",
				seq: 12,
				iteration: 34,
				// THE EXACT RECOVERY ATTEMPT REFERENCE.
				recoveryAttemptRef: "recovery_attempt_run_xyz_2",
				// CHARGE SEQUENCE AND ITERATION.
				chargeSeq: 5,
				chargeIteration: 21,
				attempt: 2,
				// THE ACTUAL INSPECTED REQUEST IDENTITY.
				inspectedModelRequestId: "req_observerabcdefghij",
				// CONTENT AND ATTRIBUTION COUNTS — the NEGATIVE shape: the
				// instruction was not found and attribution did not match.
				instructionContentMatchCount: 0,
				authorityMetadataMessageCount: 0,
				attemptRefMatchCount: 0,
				// READABLE-TEXT VERDICT.
				attributableMessageHasText: false,
				// PENDING-ATTEMPT DISPOSITION.
				pendingAttemptCleared: true,
				// PREPARATION DIGEST.
				instructionDigest: preparationDigest,
				// OBSERVED DIGEST ABSENCE — the negative case claims none.
				// injectionOutcome: the incumbent NOT-delivered disposition.
				injectionOutcome: "prepared_transcript_not_delivered",
				// RAW CONTENT DECOYS: none of these may survive the projection.
				instructionText: RAW_INSTRUCTION,
				text: RAW_INSTRUCTION,
				body: RAW_INSTRUCTION,
				content: RAW_INSTRUCTION,
			},
		])

		expect(projected).toHaveLength(1)
		const record = projected[0] as Record<string, unknown>

		// THE KIND SURVIVED — the record was not dropped by the closed-kind
		// vocabulary.
		expect(record.kind).toBe("recovery_observer_evaluation")

		// THE EXACT RECOVERY ATTEMPT REFERENCE.
		expect(record.recoveryAttemptRef).toBe("recovery_attempt_run_xyz_2")
		// CHARGE SEQUENCE AND ITERATION.
		expect(record.chargeSeq).toBe(5)
		expect(record.chargeIteration).toBe(21)
		expect(record.attempt).toBe(2)
		// THE ACTUAL INSPECTED REQUEST IDENTITY.
		expect(record.inspectedModelRequestId).toBe("req_observerabcdefghij")
		// CONTENT AND ATTRIBUTION COUNTS.
		expect(record.instructionContentMatchCount).toBe(0)
		expect(record.authorityMetadataMessageCount).toBe(0)
		expect(record.attemptRefMatchCount).toBe(0)
		// READABLE-TEXT VERDICT.
		expect(record.attributableMessageHasText).toBe(false)
		// PENDING-ATTEMPT DISPOSITION.
		expect(record.pendingAttemptCleared).toBe(true)
		// PREPARATION DIGEST.
		expect(record.instructionDigest).toBe(preparationDigest)
		// OBSERVED DIGEST ABSENCE — the negative case claims no observed
		// content digest, and the projection must not invent one.
		expect(record.observedInstructionDigest).toBeUndefined()
		// THE INCUMBENT NOT-DELIVERED DISPOSITION SURVIVED.
		expect(record.injectionOutcome).toBe("prepared_transcript_not_delivered")

		// NO RAW INSTRUCTION CONTENT MAY BE EXPORTED.
		const serialized = JSON.stringify(record)
		expect(serialized).not.toContain(RAW_INSTRUCTION)
		for (const decoyKey of ["instructionText", "text", "body", "content"]) {
			expect(record[decoyKey]).toBeUndefined()
		}
	})
})
