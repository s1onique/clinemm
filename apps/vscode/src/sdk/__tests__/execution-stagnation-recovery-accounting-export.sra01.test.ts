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
			expect([
				"injected",
				"prepared_not_injected",
				"prepared_transcript_not_delivered",
				"superseded",
				"unknown",
			]).toContain(record.injectionOutcome)
		}

		// THE PROVIDER-BOUND IDENTITY SURVIVES FOR THE DELIVERED ONES.
		//
		// A delivered intervention carries the identity of the request the
		// provider actually received; an undelivered one carries none.
		const delivered = exportedInjections.filter((record) => record.injectionOutcome === "injected")
		for (const record of delivered) {
			expect(typeof record.modelRequestId).toBe("string")
		}
		const undelivered = exportedInjections.filter(
			(record) => record.injectionOutcome === "prepared_transcript_not_delivered",
		)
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
})
