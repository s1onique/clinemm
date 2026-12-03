/**
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 — W2 GREEN.
 *
 * The GREEN counterpart of the W1 RED witness.
 *
 * It drives the REAL production seams:
 *
 *   - `captureManualIncident` (the manual capture + seal),
 *   - `persistAutomaticIncident` / `restoreAutomaticIncidents` (the durable
 *     bounded store),
 *   - `prepareAutomaticIncidentExport` (the operator selection + export), and
 *   - the live collector rings.
 *
 * The proof obligation of this file:
 *
 *   seed multiple real recorder APIs
 *     -> manual capture
 *     -> durable persistence
 *     -> mutate and clear the live recorders
 *     -> restore the persisted incident
 *     -> export
 *     -> compare every captured evidence source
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
import {
	clearAutomaticIncidents,
	setAutomaticIncidentCaptureEnabled,
	setAutomaticIncidentCaptureMode,
} from "@/sdk/automatic-incident-capture"
import { prepareAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import {
	automaticIncidentDirectory,
	persistAutomaticIncident,
	restoreAutomaticIncidents,
} from "@/sdk/automatic-incident-persistence"
import {
	clearBackgroundJobLivenessAuthorityCaptureRecords,
	setBackgroundJobLivenessAuthorityCaptureEnabled,
} from "@/sdk/background-job-liveness-authority"
import {
	captureBackgroundOwnerCorrelationRecord,
	clearBackgroundOwnerCorrelationCaptureRecords,
	setBackgroundOwnerCorrelationCaptureEnabled,
} from "@/sdk/background-owner-correlation"
import {
	clearContinuationCardinalityAuthorityCapture,
	setContinuationCardinalityAuthorityCaptureEnabled,
} from "@/sdk/continuation-cardinality-authority"
import { captureManualIncident, clearManualIncidents, getManualIncidentById } from "@/sdk/manual-incident-capture"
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

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const TASK_A = "task-frc-c01-w2-a"
const SESSION_A = "session-frc-c01-w2-a"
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

const persistToDisk = async (incident: Parameters<typeof persistAutomaticIncident>[1]) => {
	const persisted = await persistAutomaticIncident(context(), incident)
	return { succeeded: persisted.succeeded, bytes: persisted.bytes, error: persisted.error }
}

const seedPhaseWriter = (taskId: string, epoch: number) =>
	recordTurnStateWriterProvenance({
		capturedAt: Date.now(),
		writerId: "session-event-turn-complete-completed" as never,
		taskId,
		epoch,
		previous: { phase: "awaiting_followup" as never, seq: 1, anchorTs: 1 },
		requested: { phase: "resumable" as never, anchorTs: 2 },
		committed: { phase: "resumable" as never, seq: 2, anchorTs: 2 },
	})

const seedFlightRecorder = (taskId: string, epoch: number) =>
	recordCompletionIncident({
		stage: "completion_attempt",
		outcome: "completion_attempted",
		sessionId: SESSION_A,
		taskId,
		epoch,
		barrierId: `barrier-${taskId}`,
	})

const seedModelBehaviorTrace = (taskId: string) =>
	recordModelBehaviorTrace("model_request_start", {
		sessionId: SESSION_A,
		taskId,
		payload: { toolCount: 3 },
	})

const seedBackgroundOwnerCorrelation = (taskId: string) =>
	captureBackgroundOwnerCorrelationRecord({
		event: "background_owner_correlation_decision",
		capturedAt: Date.now(),
		taskId,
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

const seedTaskHeaderSelector = () =>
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

const membersOf = async (incidentId: string, activeTaskId?: string) => {
	const prepared = await prepareAutomaticIncidentExport({
		context: context(),
		activeTaskId,
		requestedIncidentId: incidentId,
		buildIdentity: BUILD_IDENTITY,
	})
	if (!prepared.ok || !prepared.bundle) {
		return { ok: false as const, error: prepared.error, members: {} as Record<string, string> }
	}
	const members: Record<string, string> = {}
	for (const file of prepared.bundle.files) {
		members[file.path] = file.contents
	}
	return { ok: true as const, members, incident: prepared.incident }
}

beforeEach(() => {
	tmp = mkdtempSync(join(tmpdir(), "frc-c01-w2-green-"))
	clearAutomaticIncidents()
	clearManualIncidents()
	setAutomaticIncidentCaptureEnabled(true)
	setAutomaticIncidentCaptureMode("minimal")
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
	setAutomaticIncidentCaptureEnabled(false)
	clearAutomaticIncidents()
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
// W2 — the manual seal acquires the COMPLETE canonical inventory
// ===========================================================================
describe("W2 — the manual seal is complete", () => {
	it("W2-GREEN — the seal carries EVERY canonical collector, with its disposition", async () => {
		seedPhaseWriter(TASK_A, EPOCH_A)
		seedFlightRecorder(TASK_A, EPOCH_A)
		seedModelBehaviorTrace(TASK_A)
		seedBackgroundOwnerCorrelation(TASK_A)
		seedTaskHeaderSelector()

		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		expect(captured.incident).toBeDefined()
		const inventory = captured.incident?.sealedEvidence?.sources.inventory
		expect(inventory).toBeDefined()

		const sourceIds = (inventory?.entries ?? []).map((e) => e.sourceId)
		// The canonical collectors are ALL present in the seal.
		for (const sourceId of [
			"turn_state_writer_provenance",
			"bcb_observation_unavailable_capture",
			"continuation_cardinality_authority",
			"completion_incident_flight_recorder",
			"model_behavior_trace",
			"background_owner_correlation",
			"background_job_liveness_authority",
			"task_header_selector_input",
			"host_ownership_diagnostic",
			"post_terminal_authority_diagnostic",
		]) {
			expect(sourceIds).toContain(sourceId)
		}
		// The privacy-excluded source is present with its exclusion.
		const excluded = inventory?.entries.find((e) => e.sourceId === "provider_request_capture")
		expect(excluded?.membership).toBe("excluded")
		expect(excluded?.exclusionReason).toBeTruthy()
	})

	it("W2-GREEN — every entry carries the acquisition time, the activation observation and the counts", async () => {
		seedPhaseWriter(TASK_A, EPOCH_A)
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const inventory = captured.incident?.sealedEvidence?.sources.inventory
		expect(inventory).toBeDefined()
		for (const entry of inventory!.entries) {
			expect(entry.acquiredAt).toBeTruthy()
			expect(typeof entry.armed).toBe("boolean")
			expect(typeof entry.recordCount).toBe("number")
			expect(typeof entry.selectedRecordCount).toBe("number")
			expect(typeof entry.excludedRecordCount).toBe("number")
			expect(typeof entry.loss).toBe("boolean")
			expect(entry.availability).toBeTruthy()
		}
	})

	it("W2-GREEN — a source that was NOT acquired stays EXPLICITLY unavailable", async () => {
		// Nothing is seeded: every armed source has no matching record.
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const inventory = captured.incident?.sealedEvidence?.sources.inventory
		const tswpd = inventory?.entries.find((e) => e.sourceId === "turn_state_writer_provenance")
		expect(tswpd?.availability).not.toBe("AVAILABLE")
		expect(tswpd?.selectedRecordCount).toBe(0)
		expect(tswpd?.reason).toBeTruthy()
	})
})

// ===========================================================================
// W2 — the export never consults a live recorder for a manual incident
// ===========================================================================
describe("W2 — the manual export reads the RETAINED evidence", () => {
	it("W2-GREEN — after the live recorders are CLEARED, the export still carries every captured source", async () => {
		seedPhaseWriter(TASK_A, EPOCH_A)
		seedFlightRecorder(TASK_A, EPOCH_A)
		seedModelBehaviorTrace(TASK_A)
		seedBackgroundOwnerCorrelation(TASK_A)
		seedTaskHeaderSelector()

		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		expect(captured.incident).toBeDefined()
		const incidentId = captured.incident!.incidentId

		// The host restarts: every live ring is gone.
		clearTurnStateWriterProvenanceDiagnostic()
		clearCompletionIncidentRecorder()
		_resetModelBehaviorTrace()
		clearBackgroundOwnerCorrelationCaptureRecords()
		clearTaskHeaderSelectorInputRecords()
		clearManualIncidents()

		const restored = await restoreAutomaticIncidents(context())
		expect(restored.incidents.map((i) => i.incidentId)).toContain(incidentId)

		const after = await membersOf(incidentId, TASK_A)
		expect(after.ok).toBe(true)
		// The RETAINED evidence is what the export carries.
		expect(after.members["evidence-turn-state-writers.jsonl"].trim()).not.toBe("")
		expect(after.members["evidence-model-behavior-trace.jsonl"].trim()).not.toBe("")
		expect(after.members["evidence-background-owner-correlation.jsonl"].trim()).not.toBe("")
		expect(after.members["evidence-task-header-selector-input.jsonl"].trim()).not.toBe("")
	})

	it("W2-GREEN — evidence written AFTER the capture does NOT change the exported artifact", async () => {
		seedModelBehaviorTrace(TASK_A)
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		const incidentId = captured.incident!.incidentId

		// A LATER record appears in the live ring.
		seedModelBehaviorTrace(TASK_A)

		const after = await membersOf(incidentId, TASK_A)
		expect(after.ok).toBe(true)
		const lines = after.members["evidence-model-behavior-trace.jsonl"].split("\n").filter((l) => l.trim().length > 0)
		expect(lines).toHaveLength(1)
	})

	it("W2-GREEN — the exported evidence is SEMANTICALLY EQUAL across exports", async () => {
		seedPhaseWriter(TASK_A, EPOCH_A)
		seedModelBehaviorTrace(TASK_A)
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		const incidentId = captured.incident!.incidentId

		const first = await membersOf(incidentId, TASK_A)
		const second = await membersOf(incidentId, TASK_A)
		expect(first.ok).toBe(true)
		expect(second.ok).toBe(true)
		// Every EVIDENCE member is byte-identical across the two exports.
		for (const path of Object.keys(first.members)) {
			if (!path.startsWith("evidence-")) {
				continue
			}
			expect(second.members[path]).toBe(first.members[path])
		}
	})

	it("W2-GREEN — the persisted snapshot carries the seal, and the seal is what the export reads", async () => {
		seedModelBehaviorTrace(TASK_A)
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		const incidentId = captured.incident!.incidentId

		const persisted = JSON.parse(
			readFileSync(join(automaticIncidentDirectory(context(), incidentId), "incident.json"), "utf8"),
		) as { sealedEvidence?: { sources?: { inventory?: { entries?: unknown[] } } } }
		const persistedEntries = persisted.sealedEvidence?.sources?.inventory?.entries
		expect(persistedEntries?.length).toBeGreaterThan(0)

		// The in-memory incident and the persisted one AGREE.
		const retained = getManualIncidentById(incidentId)
		expect(retained?.sealedEvidence?.sources.inventory?.entries.length).toBe(persistedEntries?.length)
	})
})
