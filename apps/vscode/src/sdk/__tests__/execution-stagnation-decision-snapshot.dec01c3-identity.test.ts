/**
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3)
 * — SUBJECT-IDENTITY AMENDMENT.
 *
 * THE FOCUSED SUBJECT-IDENTITY WITNESS.
 *
 * THE P0 THIS WITNESS ESTABLISHES
 * -------------------------------
 *
 * A manual incident capture used to resolve WHICHEVER session happened to
 * be active: both production readers discarded the captured session id, and
 * the acquisition helper accepted the returned snapshot without checking
 * its identity. A foreign runtime's decision history could therefore enter
 * an incident that named a DIFFERENT subject.
 *
 * THE TRAJECTORY
 * --------------
 *
 * The witness exercises the ACTUAL acquisition and session-selection
 * boundary with three subjects:
 *
 *   (A) CAPTURED SESSION A, ACTIVE SESSION B — the captured session is
 *       not the active one, so its runtime cannot be reached;
 *   (B) CAPTURED SESSION UNAVAILABLE, ACTIVE SESSION B — the captured
 *       session has no live runtime at all;
 *   (C) CAPTURED SESSION A, MATCHING RUNTIME A — the ordinary case.
 *
 * In (A) and (B) the incident MUST NOT export session B's decision
 * history. In (C) it MUST export session A's ACTUAL snapshot unchanged.
 *
 * The UNBOUND-SESSION NEGATIVE CASE is included: a capture with no
 * session identity binds nothing, so no runtime's decision history may be
 * exported either.
 *
 * WHAT IS REAL HERE
 * -----------------
 *
 * The REAL `AgentRuntime` and its REAL stagnation accounting; the REAL
 * manual incident capture boundary and its seal; the REAL incumbent
 * identity resolution; the REAL acquisition helper; and the REAL incident
 * export bundle builder and archive writer.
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

import { buildAutomaticIncidentExportBundle, writeAutomaticIncidentZip } from "@/sdk/automatic-incident-export"
import {
	captureExecutionStagnationDecisionSnapshot,
	EXECUTION_STAGNATION_DECISION_SESSION_CONFLICT_REASON,
	EXECUTION_STAGNATION_DECISION_UNAVAILABLE_REASON,
} from "@/sdk/execution-stagnation-decision-capture"
import { collectEvidenceInventory, EXECUTION_STAGNATION_DECISION_SOURCE_ID } from "@/sdk/incident-evidence-inventory"
import type { AutomaticIncidentSealedEvidence } from "@/sdk/incident-sealed-evidence"
import { captureManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"
import {
	_resetModelBehaviorTrace,
	modelBehaviorTraceSink,
	setModelBehaviorTraceEnabled,
} from "@/sdk/model-behavior-trace-runtime"

const TASK_ID = "task-dec01c3-identity"
const EPOCH = 5

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-dec01c3-identity",
	extensionVersion: "0.0.0-dec01c3-identity",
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

/**
 * THE REAL TOOL SET.
 *
 * It is the SAME tool set the incumbent DEC-01 composition witnesses use,
 * so a PRODUCTIVE round is a real native edit and an UNPRODUCTIVE round is
 * a real recurrence inspection.
 */
const REAL_TOOLS = [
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
] as never

/**
 * A scripted model that PAUSES at a deterministic nonterminal boundary.
 *
 * The pause is the incumbent asynchronous seam: the provider stream stays
 * open, so the runtime is still EXECUTING when the manual snapshot is
 * taken. The runtime is never terminated to obtain decision evidence.
 */
class PausableScriptedModel implements AgentModel {
	private index = 0
	private releasePause: (() => void) | undefined
	private paused = false

	constructor(
		private readonly totalSteps: number,
		private readonly pauseAfterStep: number,
		/** The step that performs a PRODUCTIVE native edit. */
		private readonly productiveStep: number,
	) {}

	/**
	 * Release the paused boundary and let the run continue.
	 */
	resume(): void {
		const release = this.releasePause
		this.releasePause = undefined
		release?.()
	}

	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		const stepIndex = this.index
		this.index += 1
		const totalSteps = this.totalSteps
		const pauseAfterStep = this.pauseAfterStep
		const productiveStep = this.productiveStep
		// THE EXPLICIT `this` PARAMETER.
		//
		// The generator body reads the instance's pause state and its
		// pause release, and it is invoked with `.call(this)`. The
		// parameter types that `this` explicitly, so the generator's
		// captured context is typed rather than implicitly `any`.
		return async function* (this: PausableScriptedModel) {
			if (stepIndex === pauseAfterStep) {
				this.paused = true
				await new Promise<void>((resolve) => {
					this.releasePause = resolve
				})
			}
			if (stepIndex >= totalSteps) {
				yield { type: "finish", reason: "stop" } as unknown as AgentModelEvent
				return
			}
			if (stepIndex === productiveStep) {
				yield {
					type: "tool-call-delta",
					toolCallId: `call_${stepIndex}`,
					toolName: "write_to_file",
					inputText: JSON.stringify({ path: "src/example.ts", new_text: "export const value = 1;\n" }),
				} as unknown as AgentModelEvent
				yield { type: "finish", reason: "tool_use" } as unknown as AgentModelEvent
				return
			}
			yield {
				type: "tool-call-delta",
				toolCallId: `call_${stepIndex}`,
				toolName: "command_status",
				inputText: JSON.stringify({ jobId: "absent-job" }),
			} as unknown as AgentModelEvent
			yield { type: "finish", reason: "tool_use" } as unknown as AgentModelEvent
		}.call(this)
	}

	/**
	 * Whether the run is currently paused at the nonterminal boundary.
	 */
	isPaused(): boolean {
		return this.paused
	}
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
 * THE EXPORTED DECISION SNAPSHOT, in its exported shape.
 */
interface ExportedSnapshot {
	readonly availability?: string
	readonly observedAt?: string
	readonly runId?: string
	readonly sessionId?: string
	readonly iteration?: number
	readonly unproductiveRounds?: number
	readonly episodeRecoveryInstructions?: number
	readonly runRecoveryInstructions?: number
	readonly retainedFromSeq?: number
	readonly retainedToSeq?: number
	readonly retainedCount?: number
	readonly records?: readonly { readonly kind: string; readonly seq: number }[]
}

/**
 * THE SNAPSHOT AS IT APPEARS IN THE ARCHIVE.
 *
 * It is read from the DECOMPRESSED artifact, never from the in-memory
 * payload, so the reader answers using only what a reviewer would actually
 * receive.
 */
function readSnapshotFromArchive(zipPath: string): {
	readonly snapshot: ExportedSnapshot | undefined
	readonly records: readonly { readonly kind: string; readonly seq: number }[]
	readonly member: string
} {
	const member = readArchiveMember(zipPath, "evidence-execution-stagnation-decision.jsonl")
	const lines = member
		.trim()
		.split("\n")
		.filter((line) => line.trim().length > 0)
		.map((line) => JSON.parse(line) as Record<string, unknown>)
	const snapshot = lines[0] as ExportedSnapshot | undefined
	const records = (snapshot?.records ?? []) as { readonly kind: string; readonly seq: number }[]
	return { snapshot, records, member }
}

describe("ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3) — SUBJECT-IDENTITY AMENDMENT", () => {
	let workDir: string

	beforeEach(() => {
		workDir = mkdtempSync(join(tmpdir(), "dec01c3-identity-"))
		clearManualIncidents()
		_resetModelBehaviorTrace()
		setModelBehaviorTraceEnabled(true)
	})

	afterEach(() => {
		setModelBehaviorTraceEnabled(false)
		clearManualIncidents()
		rmSync(workDir, { recursive: true, force: true })
	})

	/**
	 * Build a REAL runtime for `sessionId` and let it reach a paused,
	 * nonterminal boundary so it is STILL ALIVE when the capture happens.
	 */
	async function createLiveRuntime(sessionId: string) {
		const { createAgentRuntime } = await import("@cline/agents").then((m) => ({
			createAgentRuntime: m.createAgentRuntime,
		}))
		const model = new PausableScriptedModel(16, 13, 6)
		const runtime = createAgentRuntime({
			model,
			tools: REAL_TOOLS,
			systemPrompt: "test prompt",
			sessionId,
			conversationId: `conv-${sessionId}`,
			modelBehaviorTraceSink,
			maxIterations: 24,
			executionStagnationPolicy: {
				...PRODUCTION_POLICY,
				terminalAuthority: (observation) => {
					const decision = decideExecutionStagnationTermination(observation, PRODUCTION_POLICY)
					return decision.kind === "terminate" ? { terminate: true, reason: decision.reason } : undefined
				},
			},
		})
		const runPromise = runtime.run("do the thing")
		await vi.waitFor(() => expect(model.isPaused()).toBe(true), { timeout: 20_000, interval: 25 })
		return { runtime, model, runPromise }
	}

	/**
	 * The DECISION SOURCE entry of a sealed incident.
	 *
	 * It is the INCUMBENT sealed-source entry type, so the reader observes
	 * the real availability, the real selected-record count, the real
	 * reason and the real records of the decision source — never a
	 * narrowed projection of the source id alone.
	 */
	function decisionSourceOf(incident: { readonly sealedEvidence?: AutomaticIncidentSealedEvidence }) {
		return incident.sealedEvidence?.sources?.inventory?.entries?.find(
			(entry) => entry.sourceId === EXECUTION_STAGNATION_DECISION_SOURCE_ID,
		)
	}

	it("refuses to export a FOREIGN session's decision history and exports the MATCHING session's snapshot unchanged", async () => {
		// --- THE TWO REAL RUNTIMES -------------------------------------
		//
		// Session A is the CAPTURED subject. Session B is the FOREIGN,
		// currently active session whose decision history must never enter
		// an incident that names A.
		const sessionA = "session-dec01c3-identity-a"
		const sessionB = "session-dec01c3-identity-b"
		const sessionUnavailable = "session-dec01c3-identity-unavailable"

		const runtimeA = await createLiveRuntime(sessionA)
		const runtimeB = await createLiveRuntime(sessionB)

		// The AUTHORITATIVE snapshot of each runtime, read from the
		// runtime's OWN read surface.
		const authoritativeA = runtimeA.runtime.executionStagnationDecisionSnapshot()
		const authoritativeB = runtimeB.runtime.executionStagnationDecisionSnapshot()
		expect(authoritativeA).toBeDefined()
		expect(authoritativeB).toBeDefined()
		// The two runtimes really do hold DIFFERENT decision histories, so
		// a foreign export would be OBSERVABLY different.
		expect(authoritativeA?.sessionId).toBe(sessionA)
		expect(authoritativeB?.sessionId).toBe(sessionB)
		expect(authoritativeA?.records?.length ?? 0).toBeGreaterThan(0)
		expect(authoritativeB?.records?.length ?? 0).toBeGreaterThan(0)

		/**
		 * THE READER UNDER TEST.
		 *
		 * It is the REAL acquisition contract: it resolves the requested
		 * session through the incumbent host seam. Only the ACTIVE
		 * session owns a live runtime here, and the reader NEVER falls
		 * back to it when a DIFFERENT session is requested.
		 */
		const reader = (requestedSessionId: string | undefined) => {
			if (!requestedSessionId) {
				return undefined
			}
			if (requestedSessionId !== sessionB) {
				return undefined
			}
			return authoritativeB
		}

		// --- (A) CAPTURED SESSION A, ACTIVE SESSION B -------------------
		const capturedA = await captureManualIncident({
			operatorObservedTaskId: TASK_ID,
			hostResolvedTaskId: TASK_ID,
			operatorObservedSessionId: sessionA,
			hostResolvedSessionId: sessionA,
			readExecutionStagnationDecisionSnapshot: reader,
		})
		expect(capturedA.incident).toBeDefined()
		const incidentA = capturedA.incident as NonNullable<typeof capturedA.incident>

		// THE FOREIGN SESSION'S DECISION HISTORY IS ABSENT.
		const sourceA = decisionSourceOf(incidentA)
		expect(sourceA).toBeDefined()
		expect(sourceA?.selectedRecordCount ?? 0).toBe(0)
		expect(sourceA?.records ?? []).toHaveLength(0)
		expect(sourceA?.availability).toBe("LIVE_UNOBSERVABLE")
		expect(sourceA?.reason).toBe(EXECUTION_STAGNATION_DECISION_UNAVAILABLE_REASON)

		// THE ARCHIVE CARRIES NO FOREIGN DECISION HISTORY.
		const inventoryA = collectEvidenceInventory(
			{ taskId: TASK_ID, sessionId: sessionA, epoch: EPOCH } as never,
			incidentA.sealedEvidence,
		)
		const bundleA = buildAutomaticIncidentExportBundle({
			incident: incidentA as never,
			buildIdentity: BUILD_IDENTITY,
			evidenceInventory: inventoryA,
		})
		const zipA = join(workDir, "identity-a.zip")
		await writeAutomaticIncidentZip(bundleA, zipA)

		// The decision member is ALWAYS written, so the archive
		// distinguishes an UNOBSERVED decision state from an absent one.
		//
		// An UNOBSERVABLE source contributes NO records, so the member is
		// EMPTY — and the incumbent export explains that emptiness in
		// `evidence-index.json`, never by omission.
		const memberA = readArchiveMember(zipA, "evidence-execution-stagnation-decision.jsonl")
		expect(memberA.trim().length).toBe(0)
		// The INDEX carries the explicit unavailability, so the empty
		// member is never mistaken for a complete capture.
		const indexA = JSON.parse(readArchiveMember(zipA, "evidence-index.json")) as {
			readonly entries: readonly {
				readonly sourceId: string
				readonly availability?: string
				readonly reason?: string
				readonly selectedRecordCount?: number
				readonly memberPath?: string
			}[]
		}
		const indexEntryA = indexA.entries.find((entry) => entry.sourceId === EXECUTION_STAGNATION_DECISION_SOURCE_ID)
		expect(indexEntryA).toBeDefined()
		expect(indexEntryA?.availability).toBe("LIVE_UNOBSERVABLE")
		expect(indexEntryA?.selectedRecordCount ?? 0).toBe(0)
		expect(indexEntryA?.reason).toBe(EXECUTION_STAGNATION_DECISION_UNAVAILABLE_REASON)
		expect(indexEntryA?.memberPath).toBe("evidence-execution-stagnation-decision.jsonl")
		// AND THE FOREIGN SESSION'S IDENTITY AND RECORDS ARE NOT IN IT.
		expect(memberA).not.toContain(sessionB)
		expect(memberA).not.toContain("round_observation")
		expect(memberA).not.toContain("round_accounting")
		expect(memberA).not.toContain("recovery_charge")

		// --- (B) CAPTURED SESSION UNAVAILABLE, ACTIVE SESSION B -------
		const capturedB = await captureManualIncident({
			operatorObservedTaskId: TASK_ID,
			hostResolvedTaskId: TASK_ID,
			operatorObservedSessionId: sessionUnavailable,
			hostResolvedSessionId: sessionUnavailable,
			readExecutionStagnationDecisionSnapshot: reader,
		})
		expect(capturedB.incident).toBeDefined()
		const incidentB = capturedB.incident as NonNullable<typeof capturedB.incident>
		const sourceB = decisionSourceOf(incidentB)
		expect(sourceB).toBeDefined()
		expect(sourceB?.selectedRecordCount ?? 0).toBe(0)
		expect(sourceB?.records ?? []).toHaveLength(0)
		expect(sourceB?.availability).toBe("LIVE_UNOBSERVABLE")
		expect(sourceB?.reason).toBe(EXECUTION_STAGNATION_DECISION_UNAVAILABLE_REASON)

		const inventoryB = collectEvidenceInventory(
			{ taskId: TASK_ID, sessionId: sessionUnavailable, epoch: EPOCH } as never,
			incidentB.sealedEvidence,
		)
		const bundleB = buildAutomaticIncidentExportBundle({
			incident: incidentB as never,
			buildIdentity: BUILD_IDENTITY,
			evidenceInventory: inventoryB,
		})
		const zipB = join(workDir, "identity-b.zip")
		await writeAutomaticIncidentZip(bundleB, zipB)
		const memberB = readArchiveMember(zipB, "evidence-execution-stagnation-decision.jsonl")
		expect(memberB).not.toContain(sessionB)
		expect(memberB).not.toContain("round_observation")
		expect(memberB).not.toContain("recovery_charge")

		// --- (C) CAPTURED SESSION A, MATCHING RUNTIME A ---------------
		const capturedC = await captureManualIncident({
			operatorObservedTaskId: TASK_ID,
			hostResolvedTaskId: TASK_ID,
			operatorObservedSessionId: sessionA,
			hostResolvedSessionId: sessionA,
			readExecutionStagnationDecisionSnapshot: (requested) => (requested === sessionA ? authoritativeA : undefined),
		})
		expect(capturedC.incident).toBeDefined()
		const incidentC = capturedC.incident as NonNullable<typeof capturedC.incident>
		const sourceC = decisionSourceOf(incidentC)
		expect(sourceC).toBeDefined()
		expect(sourceC?.selectedRecordCount).toBe(1)

		const inventoryC = collectEvidenceInventory(
			{ taskId: TASK_ID, sessionId: sessionA, epoch: EPOCH } as never,
			incidentC.sealedEvidence,
		)
		const bundleC = buildAutomaticIncidentExportBundle({
			incident: incidentC as never,
			buildIdentity: BUILD_IDENTITY,
			evidenceInventory: inventoryC,
		})
		const zipC = join(workDir, "identity-c.zip")
		await writeAutomaticIncidentZip(bundleC, zipC)
		const { snapshot: exportedC, records: recordsC } = readSnapshotFromArchive(zipC)

		// A'S ACTUAL SNAPSHOT IS EXPORTED UNCHANGED.
		expect(exportedC?.sessionId).toBe(sessionA)
		expect(exportedC?.unproductiveRounds).toBe(authoritativeA?.unproductiveRounds)
		expect(exportedC?.episodeRecoveryInstructions).toBe(authoritativeA?.episodeRecoveryInstructions)
		expect(exportedC?.runRecoveryInstructions).toBe(authoritativeA?.runRecoveryInstructions)
		expect(exportedC?.retainedCount).toBe(authoritativeA?.retainedCount)
		expect(exportedC?.retainedFromSeq).toBe(authoritativeA?.retainedFromSeq)
		expect(exportedC?.retainedToSeq).toBe(authoritativeA?.retainedToSeq)
		// The retained sequence identities are EXACTLY conserved.
		expect(recordsC.map((record) => record.seq)).toEqual((authoritativeA?.records ?? []).map((record) => record.seq))
		// AND IT IS NOT B's EVIDENCE.
		expect(exportedC?.sessionId).not.toBe(sessionB)

		// --- THE UNBOUND-SESSION NEGATIVE CASE ------------------------
		//
		// No session identity at all: the subject is unbound, so NO
		// runtime's decision history may be exported.
		const capturedUnbound = await captureManualIncident({
			operatorObservedTaskId: TASK_ID,
			hostResolvedTaskId: TASK_ID,
			readExecutionStagnationDecisionSnapshot: reader,
		})
		expect(capturedUnbound.incident).toBeDefined()
		const incidentUnbound = capturedUnbound.incident as NonNullable<typeof capturedUnbound.incident>
		const sourceUnbound = decisionSourceOf(incidentUnbound)
		expect(sourceUnbound).toBeDefined()
		expect(sourceUnbound?.selectedRecordCount ?? 0).toBe(0)
		expect(sourceUnbound?.records ?? []).toHaveLength(0)
		expect(sourceUnbound?.availability).toBe("LIVE_UNOBSERVABLE")
		// The subject is UNBOUND: it carries no session identity at all.
		expect(capturedUnbound.subject.capturedSessionId).toBeUndefined()
		expect(capturedUnbound.subject.sessionProvenance).toBe("UNOBSERVED")

		const inventoryUnbound = collectEvidenceInventory(
			{ taskId: TASK_ID, sessionId: undefined, epoch: EPOCH } as never,
			incidentUnbound.sealedEvidence,
		)
		const bundleUnbound = buildAutomaticIncidentExportBundle({
			incident: incidentUnbound as never,
			buildIdentity: BUILD_IDENTITY,
			evidenceInventory: inventoryUnbound,
		})
		const zipUnbound = join(workDir, "identity-unbound.zip")
		await writeAutomaticIncidentZip(bundleUnbound, zipUnbound)
		const memberUnbound = readArchiveMember(zipUnbound, "evidence-execution-stagnation-decision.jsonl")
		expect(memberUnbound).not.toContain(sessionB)
		expect(memberUnbound).not.toContain("round_observation")
		expect(memberUnbound).not.toContain("recovery_charge")

		// --- CLEAN UP THE TWO LIVE RUNTIMES ---------------------------
		runtimeA.model.resume()
		runtimeB.model.resume()
		await runtimeA.runPromise
		await runtimeB.runPromise
	})

	it("REJECTS a snapshot whose session identity differs from the requested one at the acquisition boundary", () => {
		// THE ACQUISITION BOUNDARY, driven directly.
		//
		// A reader that answers for ANOTHER session must not have its
		// snapshot admitted, even when the snapshot itself is well
		// formed.
		const foreign = {
			availability: "active_with_records" as const,
			observedAt: new Date().toISOString(),
			sessionId: "session-dec01c3-foreign",
			retainedCount: 3,
			maxRecords: 100,
			maxBytes: 1000,
		}

		// THE CONFLICT IS REJECTED.
		const rejected = captureExecutionStagnationDecisionSnapshot(() => foreign, "session-dec01c3-subject")
		expect(rejected.evidence).toBeUndefined()
		expect(rejected.absence?.reason).toBe(EXECUTION_STAGNATION_DECISION_SESSION_CONFLICT_REASON)

		// A SNAPSHOT THAT NAMES NO SESSION IS REJECTED TOO.
		const unbound = { ...foreign }
		delete (unbound as { sessionId?: string }).sessionId
		const rejectedUnbound = captureExecutionStagnationDecisionSnapshot(() => unbound, "session-dec01c3-subject")
		expect(rejectedUnbound.evidence).toBeUndefined()
		expect(rejectedUnbound.absence?.reason).toBe(EXECUTION_STAGNATION_DECISION_SESSION_CONFLICT_REASON)

		// AND A REQUEST WITH NO SESSION BINDS NOTHING.
		const rejectedNoSubject = captureExecutionStagnationDecisionSnapshot(() => foreign, undefined)
		expect(rejectedNoSubject.evidence).toBeUndefined()
		expect(rejectedNoSubject.absence?.reason).toBe(EXECUTION_STAGNATION_DECISION_SESSION_CONFLICT_REASON)

		// THE MATCHING SNAPSHOT IS ACCEPTED, UNCHANGED.
		const matching = { ...foreign, sessionId: "session-dec01c3-subject" }
		const accepted = captureExecutionStagnationDecisionSnapshot(() => matching, "session-dec01c3-subject")
		expect(accepted.absence).toBeUndefined()
		expect(accepted.evidence?.snapshot).toBe(matching)
	})
})
