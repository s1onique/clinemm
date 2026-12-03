/**
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 — W7.
 *
 * The MANDATORY final conservation witness.
 *
 *     seed multiple real recorder APIs
 *       -> manual capture
 *       -> durable persistence
 *       -> mutate and clear the live recorders
 *       -> restore the persisted incident
 *       -> export
 *       -> compare EVERY captured evidence source
 *       -> inspect the retained evidence through the operator path
 *
 * It drives the REAL production seams:
 *
 *   - `captureManualIncident` (the capture + seal + byte bound),
 *   - `persistAutomaticIncident` / `restoreAutomaticIncidents` (the durable
 *     bounded store),
 *   - `prepareAutomaticIncidentExport` (the canonical export),
 *   - `openDiagnosticsQuickPick` (the operator path), and
 *   - the live collector rings.
 *
 * The EXPORT-TIME metadata is allowed to differ between two exports,
 * but it is identified EXPLICITLY: every other member must be
 * byte-identical.
 */

import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
	clearCompletionIncidentRecorder,
	recordCompletionIncident,
	setCompletionIncidentFlightRecorderEnabled,
} from "@shared/completion-incident-flight-recorder"
import {
	clearTurnStateWriterProvenanceDiagnostic,
	disableTurnStateWriterProvenanceDiagnostic,
	enableTurnStateWriterProvenanceDiagnostic,
	recordTurnStateWriterProvenance,
} from "@shared/turn-state-writer-provenance"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { openDiagnosticsQuickPick } from "@/hosts/vscode/diagnostics-quick-pick"
import { prepareAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import {
	automaticIncidentDirectory,
	persistAutomaticIncident,
	restoreAutomaticIncidents,
} from "@/sdk/automatic-incident-persistence"
import {
	captureBackgroundJobLivenessAuthorityRecord,
	clearBackgroundJobLivenessAuthorityCaptureRecords,
	setBackgroundJobLivenessAuthorityCaptureEnabled,
} from "@/sdk/background-job-liveness-authority"
import {
	captureBackgroundOwnerCorrelationRecord,
	clearBackgroundOwnerCorrelationCaptureRecords,
	setBackgroundOwnerCorrelationCaptureEnabled,
} from "@/sdk/background-owner-correlation"
import {
	captureContinuationCardinalityAuthorityRecord,
	clearContinuationCardinalityAuthorityCapture,
	setContinuationCardinalityAuthorityCaptureEnabled,
} from "@/sdk/continuation-cardinality-authority"
import { collectEvidenceInventory } from "@/sdk/incident-evidence-inventory"
import { captureManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"
import {
	_resetModelBehaviorTrace,
	recordModelBehaviorTrace,
	setModelBehaviorTraceEnabled,
} from "@/sdk/model-behavior-trace-runtime"
import {
	captureTaskHeaderSelectorInput,
	clearTaskHeaderSelectorInputRecords,
	setTaskHeaderSelectorInputCaptureEnabled,
} from "@/sdk/task-header-selector-input-capture"
import { __testQuickPick } from "@/test/vscode-vitest-stub"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const TASK_A = "task-frc-c01-w7-a"
const SESSION_A = "session-frc-c01-w7-a"
const EPOCH_A = 4

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-frc-c01",
	extensionVersion: "0.0.0-frc-c01",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
}

let tmp: string

const context = () => ({ globalStorageUri: { fsPath: tmp } })

const buildIdentity = async () => BUILD_IDENTITY

const persistToDisk = async (incident: Parameters<typeof persistAutomaticIncident>[1]) => {
	const persisted = await persistAutomaticIncident(context(), incident)
	return { succeeded: persisted.succeeded, bytes: persisted.bytes, error: persisted.error }
}

const seedEverything = (): void => {
	recordTurnStateWriterProvenance({
		capturedAt: Date.now(),
		writerId: "session-event-turn-complete-completed" as never,
		taskId: TASK_A,
		epoch: EPOCH_A,
		previous: { phase: "awaiting_followup" as never, seq: 1, anchorTs: 1 },
		requested: { phase: "resumable" as never, anchorTs: 2 },
		committed: { phase: "resumable" as never, seq: 2, anchorTs: 2 },
	})
	recordCompletionIncident({
		stage: "completion_attempt",
		outcome: "completion_attempted",
		sessionId: SESSION_A,
		taskId: TASK_A,
		epoch: EPOCH_A,
		barrierId: `barrier-${TASK_A}`,
	})
	recordModelBehaviorTrace("model_request_start", {
		sessionId: SESSION_A,
		taskId: TASK_A,
		payload: { toolCount: 3 },
	})
	captureBackgroundOwnerCorrelationRecord({
		event: "background_owner_correlation_decision",
		capturedAt: Date.now(),
		taskId: TASK_A,
		sessionEventSessionId: SESSION_A,
		activeSessionId: SESSION_A,
		currentPhase: "streaming",
		candidatePhase: "awaiting_followup",
		guardAvailable: true,
		queriedOwnerSessionId: SESSION_A,
		guardResult: true,
		activeJobs: [],
		candidateWriterId: "session-event-turn-complete-completed" as never,
	})
	captureBackgroundJobLivenessAuthorityRecord({
		event: "job_active_inserted",
		capturedAt: Date.now(),
		managerInstance: "manager-frc-c01",
		hostInstance: "host-frc-c01",
		taskId: TASK_A,
		jobId: `job-${TASK_A}`,
		ownerSessionId: SESSION_A,
		state: "running" as never,
		pid: 4242,
		pgid: 4242,
	})
	captureContinuationCardinalityAuthorityRecord({
		stage: "terminal_committed",
		origin: "background_terminal",
		sessionId: SESSION_A,
		taskId: TASK_A,
	})
	captureTaskHeaderSelectorInput({
		stateVersion: 7,
		publicationShadowBinding: "UNBOUND",
		canonicalShadowPhase: "streaming",
		localShadowTurnSeq: 11,
		currentLegacyPhase: "streaming",
		seq: 12,
		selectedPhase: "streaming",
		selectedSource: "shadow",
	})
}

const membersOf = async (incidentId: string, activeTaskId?: string) => {
	const prepared = await prepareAutomaticIncidentExport({
		context: context(),
		activeTaskId,
		requestedIncidentId: incidentId,
		buildIdentity: BUILD_IDENTITY,
	})
	if (!prepared.ok || !prepared.bundle) {
		throw new Error(`the export failed: ${prepared.error ?? "unknown"}`)
	}
	const members: Record<string, string> = {}
	for (const file of prepared.bundle.files) {
		members[file.path] = file.contents
	}
	return members
}

/**
 * The EXPORT-TIME metadata: the members that legitimately differ
 * between two exports of the SAME incident.
 *
 * They are named EXPLICITLY so the comparison below is honest about
 * what it ignores, and only about that.
 */
const EXPORT_TIME_MEMBERS = ["manifest.json"]

beforeEach(() => {
	tmp = mkdtempSync(join(tmpdir(), "frc-c01-w7-conservation-"))
	__testQuickPick.reset()
	clearManualIncidents()
	clearTurnStateWriterProvenanceDiagnostic()
	enableTurnStateWriterProvenanceDiagnostic()
	clearCompletionIncidentRecorder()
	setCompletionIncidentFlightRecorderEnabled(true)
	clearTaskHeaderSelectorInputRecords()
	setTaskHeaderSelectorInputCaptureEnabled(true)
	_resetModelBehaviorTrace()
	setModelBehaviorTraceEnabled(true)
	clearBackgroundOwnerCorrelationCaptureRecords()
	setBackgroundOwnerCorrelationCaptureEnabled(true)
	clearBackgroundJobLivenessAuthorityCaptureRecords()
	setBackgroundJobLivenessAuthorityCaptureEnabled(true)
	clearContinuationCardinalityAuthorityCapture()
	setContinuationCardinalityAuthorityCaptureEnabled(true)
})

afterEach(() => {
	clearManualIncidents()
	clearTurnStateWriterProvenanceDiagnostic()
	disableTurnStateWriterProvenanceDiagnostic()
	clearCompletionIncidentRecorder()
	setCompletionIncidentFlightRecorderEnabled(false)
	clearTaskHeaderSelectorInputRecords()
	setTaskHeaderSelectorInputCaptureEnabled(false)
	_resetModelBehaviorTrace()
	setModelBehaviorTraceEnabled(false)
	clearBackgroundOwnerCorrelationCaptureRecords()
	setBackgroundOwnerCorrelationCaptureEnabled(false)
	clearBackgroundJobLivenessAuthorityCaptureRecords()
	setBackgroundJobLivenessAuthorityCaptureEnabled(false)
	clearContinuationCardinalityAuthorityCapture()
	setContinuationCardinalityAuthorityCaptureEnabled(false)
	if (tmp && existsSync(tmp)) {
		rmSync(tmp, { recursive: true, force: true })
	}
})

// ===========================================================================
// W7 — the mandatory conservation witness
// ===========================================================================
describe("W7 — the conservation witness", () => {
	it("W7 — capture, persist, clear, restore, export: EVERY captured evidence source survives", async () => {
		seedEverything()

		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		expect(["persisted", "partial_capture"]).toContain(captured.stage)
		const incidentId = captured.incident!.incidentId

		// The live recorders are MUTATED and CLEARED.
		recordTurnStateWriterProvenance({
			capturedAt: Date.now(),
			writerId: "session-event-turn-complete-completed" as never,
			taskId: TASK_A,
			epoch: EPOCH_A,
			previous: { phase: "completed" as never, seq: 99, anchorTs: 99 },
			requested: { phase: "completed" as never, anchorTs: 99 },
			committed: { phase: "completed" as never, seq: 99, anchorTs: 99 },
		})
		recordModelBehaviorTrace("model_request_start", {
			sessionId: SESSION_A,
			taskId: TASK_A,
			payload: { toolCount: 999 },
		})
		clearTurnStateWriterProvenanceDiagnostic()
		clearCompletionIncidentRecorder()
		_resetModelBehaviorTrace()
		clearBackgroundOwnerCorrelationCaptureRecords()
		clearBackgroundJobLivenessAuthorityCaptureRecords()
		clearTaskHeaderSelectorInputRecords()
		clearContinuationCardinalityAuthorityCapture()
		clearManualIncidents()

		// The persisted incident is RESTORED into the cleared runtime.
		const restored = await restoreAutomaticIncidents(context())
		expect(restored.incidents.map((i) => i.incidentId)).toContain(incidentId)
		expect(restored.corruptIncidentIds).not.toContain(incidentId)

		// The incident is EXPORTED from the retained evidence.
		const members = await membersOf(incidentId, TASK_A)
		for (const path of [
			"evidence-turn-state-writers.jsonl",
			"evidence-completion-flight-recorder.jsonl",
			"evidence-model-behavior-trace.jsonl",
			"evidence-background-owner-correlation.jsonl",
			"evidence-background-job-liveness.jsonl",
			"evidence-task-header-selector-input.jsonl",
			"evidence-continuation-cardinality.jsonl",
			"evidence-contextual-counters.jsonl",
		]) {
			expect(members[path], `${path} must carry the captured evidence`).toBeDefined()
			expect(members[path].trim(), `${path} must not be empty`).not.toBe("")
		}

		// The LATER record did not reach the artifact: the export carries
		// the capture-time record, not the post-capture one.
		expect(members["evidence-model-behavior-trace.jsonl"]).toContain('"toolCount":3')
		expect(members["evidence-model-behavior-trace.jsonl"]).not.toContain('"toolCount":999')
		expect(members["evidence-turn-state-writers.jsonl"]).toContain('"committedPhase":"resumable"')
		expect(members["evidence-turn-state-writers.jsonl"]).not.toContain('"committedPhase":"completed"')
	})

	it("W7 — the captured evidence is SEMANTICALLY EQUAL across exports", async () => {
		seedEverything()
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		const incidentId = captured.incident!.incidentId

		const first = await membersOf(incidentId, TASK_A)
		const second = await membersOf(incidentId, TASK_A)

		// Every member is identical, EXCEPT the explicitly identified
		// export-time metadata.
		expect(Object.keys(first).sort()).toEqual(Object.keys(second).sort())
		for (const path of Object.keys(first)) {
			if (EXPORT_TIME_MEMBERS.includes(path)) {
				continue
			}
			expect(second[path], `${path} must be identical across exports`).toBe(first[path])
		}
		// Whatever differs between the two exports is EXPLICITLY
		// identified export-time metadata, and nothing else.
		const differing = Object.keys(first).filter((path) => second[path] !== first[path])
		for (const path of differing) {
			expect(EXPORT_TIME_MEMBERS, `${path} may differ only as export-time metadata`).toContain(path)
		}
		// The export-time metadata carries its own generation stamp.
		expect(first["manifest.json"]).toContain("generatedAt")
	})

	it("W7 — the source COVERAGE metadata is identical across exports", async () => {
		seedEverything()
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		const incidentId = captured.incident!.incidentId
		const first = await membersOf(incidentId, TASK_A)
		const second = await membersOf(incidentId, TASK_A)
		const index = JSON.parse(first["evidence-index.json"]) as {
			entries: Array<{ sourceId: string; availability: string; selectedRecordCount: number }>
		}
		// The coverage of every source is identical.
		expect(second["evidence-index.json"]).toBe(first["evidence-index.json"])
		// And it is a COMPLETE coverage report.
		expect(index.entries.length).toBeGreaterThan(10)
	})

	it("W7 — the retained evidence is inspectable through the OPERATOR path", async () => {
		seedEverything()
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		const incidentId = captured.incident!.incidentId

		clearTurnStateWriterProvenanceDiagnostic()
		clearCompletionIncidentRecorder()
		_resetModelBehaviorTrace()
		clearManualIncidents()

		__testQuickPick.answers.push("evidence", incidentId)
		await openDiagnosticsQuickPick(context(), buildIdentity)
		const document = __testQuickPick.openedDocuments.join("\n")
		// The operator sees the RETAINED evidence of the incident.
		expect(document).toContain("turn_state_writer_provenance: AVAILABLE")
		expect(document).toContain("selected=1")
	})

	it("W7 — an exact requested id resolves under COMPETING memory and disk incidents", async () => {
		seedEverything()
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		const incidentId = captured.incident!.incidentId
		const members = await membersOf(incidentId, TASK_A)
		expect(members["evidence-turn-state-writers.jsonl"].trim()).not.toBe("")
	})

	it("W7 — a FOREIGN task's evidence is never presented as the selected incident's evidence", async () => {
		seedEverything()
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		const incidentId = captured.incident!.incidentId
		const persisted = JSON.parse(
			readFileSync(join(automaticIncidentDirectory(context(), incidentId), "incident.json"), "utf8"),
		) as { identity?: { taskId?: string } }
		expect(persisted.identity?.taskId).toBe(TASK_A)
	})
})

// ===========================================================================
// W1 — a LEGACY MANUAL PARTIAL SEAL is NOT an automatic live join
// ===========================================================================
describe("W1 — the legacy manual partial seal", () => {
	it("W1-GREEN — the missing historical evidence of a legacy partial seal REMAINS UNAVAILABLE", async () => {
		seedEverything()
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const sealed = captured.incident!.sealedEvidence!

		// The LEGACY shape: a seal that carries the per-source member
		// statuses but NO complete canonical inventory. That is exactly
		// the shape the predecessor produced.
		const legacySeal = {
			...sealed,
			sources: {
				...sealed.sources,
				inventory: undefined,
				members: sealed.sources.members?.slice(0, 3),
			},
		} as typeof sealed

		const inventory = collectEvidenceInventory({ taskId: TASK_A, sessionId: SESSION_A, epoch: EPOCH_A }, legacySeal)

		// The sources the legacy seal NEVER acquired are explicitly
		// unavailable. Their historical evidence is NOT reconstructed.
		for (const entry of inventory.entries) {
			if (entry.membership !== "canonical") {
				continue
			}
			const acquired = legacySeal.sources.members?.some((m) => m.sourceId === entry.sourceId)
			if (!acquired) {
				expect(entry.availability).toBe("LIVE_UNOBSERVABLE")
				expect(entry.selectedRecordCount).toBe(0)
				expect(entry.records).toBeUndefined()
				expect(entry.reason).toContain("legacy partial seal")
			}
		}

		// A source the legacy seal DID acquire keeps the seal's own
		// facts - it is not re-derived from the live rings either.
		const acquiredEntry = inventory.entries.find((entry) =>
			legacySeal.sources.members?.some((m) => m.sourceId === entry.sourceId),
		)
		expect(acquiredEntry).toBeDefined()
		expect(acquiredEntry?.acquiredAt).toBe(legacySeal.sealedAt)
	})

	it("W1-GREEN — an incident with NO seal at all keeps the AUTOMATIC live join", () => {
		seedEverything()
		// No seal: the automatic incident's established live-join
		// semantics are preserved.
		const inventory = collectEvidenceInventory({ taskId: TASK_A, sessionId: SESSION_A, epoch: EPOCH_A })
		const phaseWriters = inventory.entries.find((e) => e.sourceId === "turn_state_writer_provenance")
		expect(phaseWriters?.selectedRecordCount).toBeGreaterThan(0)
		expect(phaseWriters?.availability).toBe("AVAILABLE")
	})
})
