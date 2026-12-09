/**
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE (DEC-01) — PHASE E (3).
 *
 * WITNESS H — THE ACTUAL INCIDENT EXPORT, READ BACK.
 *
 * WHAT THIS WITNESS ESTABLISHES
 * ---------------------------
 * That the captured DECISION EVIDENCE survives the REAL incident-export
 * path — the incumbent archive writer — and can be READ BACK from the
 * produced artifact.
 *
 * IT DOES NOT STOP AT THE COLLECTOR.
 *
 * The trajectory is executed by the REAL `AgentRuntime`, its observations
 * are recorded by the REAL model-behavior-trace recorder, the export bundle
 * is built by the REAL `buildAutomaticIncidentExportBundle`, and the archive
 * is written by the REAL `writeAutomaticIncidentZip`. The DECOMPRESSED
 * archive is then inspected.
 *
 * WHAT IS REAL HERE
 * -----------------
 *   - the REAL `AgentRuntime` and its REAL stagnation accounting;
 *   - the REAL production terminal authority;
 *   - the REAL model-behavior-trace recorder and its export projection;
 *   - the REAL incident export bundle builder and archive writer.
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
	getModelBehaviorTraceRecords,
	modelBehaviorTraceSink,
	setModelBehaviorTraceEnabled,
} from "@/sdk/model-behavior-trace-runtime"

const TASK_ID = "task-dec01-export"
const SESSION_ID = "session-dec01-export"
const EPOCH = 2

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-dec01",
	extensionVersion: "0.0.0-dec01",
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

describe("ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE — DEC-01 export witness", () => {
	let workDir: string

	beforeEach(() => {
		workDir = mkdtempSync(join(tmpdir(), "dec01-export-"))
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

	it("Witness H: the decision evidence survives the REAL incident export and can be READ BACK from the archive", async () => {
		// EXECUTE A REAL TRAJECTORY THROUGH THE REAL RUNTIME.
		//
		// The runtime's observations are recorded by the REAL
		// model-behavior-trace recorder, which is the producer the incident
		// export consumes.
		const { createAgentRuntime } = await import("@cline/agents").then((m) => ({
			createAgentRuntime: m.createAgentRuntime,
		}))
		const steps = Array.from({ length: 25 }, (_unused, index) => inspectionStep(index))
		const runtime = createAgentRuntime({
			model: new ScriptedModel(steps),
			tools: [
				{
					name: "command_status",
					description: "recurrence tool",
					inputSchema: { type: "object", properties: {} },
					execute: async () => ({ status: "error", reason: "unknown_job" }),
				},
			] as never,
			systemPrompt: "test prompt",
			sessionId: SESSION_ID,
			conversationId: "conv-dec01-export",
			// The REAL incumbent sink: the same channel the production
			// session factory installs, so the recorder receives the
			// runtime's observations exactly as it does in production.
			modelBehaviorTraceSink,
			maxIterations: 30,
			executionStagnationPolicy: {
				...PRODUCTION_POLICY,
				terminalAuthority: (observation) => {
					const decision = decideExecutionStagnationTermination(observation, PRODUCTION_POLICY)
					return decision.kind === "terminate" ? { terminate: true, reason: decision.reason } : undefined
				},
			},
		})
		await runtime.run("do the thing")

		// THE REAL RECORDER HOLDS THE OBSERVATIONS.
		const traceRecords = getModelBehaviorTraceRecords() as unknown as Array<Record<string, unknown>>
		const abortRecord = traceRecords.find((record) => record.event === "run_abort_requested")
		expect(abortRecord).toBeDefined()
		const abortPayload = (abortRecord?.payload ?? {}) as Record<string, unknown>
		// The decision history was captured at the REAL boundary.
		expect(Array.isArray(abortPayload.stagnationDecisionHistory)).toBe(true)
		expect((abortPayload.stagnationDecisionHistory as unknown[]).length).toBeGreaterThan(0)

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
			// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1):
			// `captureAutomaticIncident` returns `AutomaticIncident | undefined`
			// (it is undefined when capture is disabled). The assertion above
			// establishes that it is defined, so the narrowing is asserted
			// here rather than assumed.
			incident: incident as never,
			buildIdentity: BUILD_IDENTITY,
			evidenceInventory: inventory,
		})

		// WRITE THE REAL ARCHIVE.
		const zipPath = join(workDir, "incident.zip")
		await writeAutomaticIncidentZip(bundle, zipPath)

		// READ THE ARTIFACT BACK.
		const member = readArchiveMember(zipPath, "evidence-model-behavior-trace.jsonl")
		expect(member.trim().length).toBeGreaterThan(0)
		const lines = member
			.trim()
			.split("\n")
			.filter((line) => line.trim().length > 0)
			.map((line) => JSON.parse(line) as Record<string, unknown>)
		expect(lines.length).toBeGreaterThan(0)

		// THE TERMINAL SNAPSHOT REMAINS AVAILABLE IN THE EXPORT.
		const exportedAbort = lines.find((line) => line.event === "run_abort_requested")
		expect(exportedAbort).toBeDefined()
		const exportedPayload = (exportedAbort?.payload ?? {}) as Record<string, unknown>
		expect(exportedPayload.stopReason).toBe("execution_stagnation_recovery_exhausted")
		expect(exportedPayload.stopAuthority).toBe("terminal_authority")

		// THE RELEVANT DECISION EVIDENCE IS PRESENT IN THE EXPORTED ARTIFACT.
		const exportedHistory = exportedPayload.stagnationDecisionHistory as Array<Record<string, unknown>> | undefined
		expect(Array.isArray(exportedHistory)).toBe(true)
		expect(exportedHistory?.length ?? 0).toBeGreaterThan(0)

		// THE ALLOWED FIELDS SURVIVE EXPORT.
		//
		// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-02 (C2):
		// the ABORT-REQUEST boundary reports REQUESTED. The run's terminal
		// disposition is not committed at that boundary, so an applied
		// outcome MUST NOT be claimed there; the committed outcome is
		// observed separately, through the incumbent downstream termination
		// evidence.
		expect(exportedPayload.stagnationTerminalOutcome).toBe("requested")
		expect(exportedPayload.stagnationTerminalEvaluation).toBe("recovery_exhausted")
		expect(exportedPayload.stagnationUnproductiveRoundThreshold).toBe(PRODUCTION_POLICY.unproductiveRoundThreshold)
		expect(exportedPayload.stagnationMaxRecoveryInstructions).toBe(PRODUCTION_POLICY.maxRecoveryInstructions)
		expect(exportedPayload.stagnationMaxTotalRecoveryInstructions).toBe(PRODUCTION_POLICY.maxTotalRecoveryInstructions)

		// THE COVERAGE AND TRUNCATION DISCLOSURE SURVIVES EXPORT.
		expect(exportedPayload.stagnationDecisionHistoryTruncated).toBe(false)
		expect(exportedPayload.stagnationDecisionHistoryDroppedCount).toBe(0)
		expect(exportedPayload.stagnationDecisionHistoryRetainedCount).toBe(exportedHistory?.length)

		// THE CAUSAL REFERENCES REMAIN JOINABLE.
		//
		// A reviewer can find the accepted progress and the recovery charges
		// inside the exported history, and each carries its own identity.
		const exportedAcceptances = exportedHistory?.filter((record) => record.kind === "progress_acceptance")
		// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1):
		// the ACCOUNTING CHARGE carries the transition; the REQUEST
		// INCLUSION carries the attempt identity and the request identity.
		const exportedCharges = exportedHistory?.filter((record) => record.kind === "recovery_charge")
		const exportedInjections = exportedHistory?.filter((record) => record.kind === "recovery_injection")
		expect(exportedCharges?.length ?? 0).toBeGreaterThan(0)
		for (const record of exportedCharges ?? []) {
			expect(typeof record.seq).toBe("number")
			expect(typeof record.iteration).toBe("number")
			expect(record.transition).toBe("episode_charged")
		}
		expect(exportedInjections?.length ?? 0).toBeGreaterThan(0)
		for (const record of exportedInjections ?? []) {
			expect(typeof record.seq).toBe("number")
			expect(typeof record.iteration).toBe("number")
			expect(typeof record.recoveryAttemptRef).toBe("string")
		}
		// The accepted progress (when the trajectory had one) is joinable
		// by its own identity.
		for (const record of exportedAcceptances ?? []) {
			expect(typeof record.seq).toBe("number")
			expect(record.progressAccepted).toBe(true)
		}

		// THE EXISTING INCIDENT INVENTORY REMAINS COMPATIBLE.
		const index = JSON.parse(readArchiveMember(zipPath, "evidence-index.json")) as {
			present: boolean
			entries: Array<{ sourceId: string; selectedRecordCount: number }>
		}
		expect(index.present).toBe(true)
		expect(index.entries.find((e) => e.sourceId === "model_behavior_trace")?.selectedRecordCount).toBeGreaterThan(0)

		// THE SENSITIVE EXCLUDED MATERIAL IS ABSENT.
		//
		// The decision history must not carry a prompt, a command string or
		// a tool payload.
		expect(member).not.toContain("absent-job")
		expect(member).not.toContain("do the thing")
	})
})
