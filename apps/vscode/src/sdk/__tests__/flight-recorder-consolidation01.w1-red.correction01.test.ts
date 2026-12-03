/**
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 — W1.
 *
 * The R1..R6 EXECUTABLE COUNTEREXAMPLES for the demonstrated forensic
 * correctness defects. This file drives the REAL production seams:
 *
 *   - `captureManualIncident` (the manual capture + seal),
 *   - `persistAutomaticIncident` / `restoreAutomaticIncidents` (the durable
 *     bounded store),
 *   - `prepareAutomaticIncidentExport` (the operator selection + export),
 *   - `collectEvidenceInventory` (the canonical evidence inventory),
 *   - `openDiagnosticsQuickPick` (the operator Quick Pick), and
 *   - the live collector rings.
 *
 * BASELINE ASSERTIONS
 * -------------------
 * Every assertion states the CURRENT production behavior. Each block is
 * labelled RED (the defect is demonstrated) or CHARACTERIZED (the boundary
 * already holds and must not regress). The GREEN expectations are asserted
 * by the correction repair suites; this file is the frozen counterexample
 * record.
 *
 * This is NOT a live dogfood UI qualification.
 */

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
	clearCompletionIncidentRecorder,
	recordCompletionIncident,
	setCompletionIncidentFlightRecorderEnabled,
} from "@shared/completion-incident-flight-recorder"
import {
	clearHostOwnershipDiagnostic,
	disableHostOwnershipDiagnostic,
	enableHostOwnershipDiagnostic,
	recordHostOwnershipFacts,
} from "@shared/host-ownership-diagnostic"
import {
	clearTurnStateWriterProvenanceDiagnostic,
	disableTurnStateWriterProvenanceDiagnostic,
	enableTurnStateWriterProvenanceDiagnostic,
	getTurnStateWriterProvenanceRecords,
	recordTurnStateWriterProvenance,
	setTurnStateWriterProvenanceBufferSize,
} from "@shared/turn-state-writer-provenance"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { openDiagnosticsQuickPick } from "@/hosts/vscode/diagnostics-quick-pick"
import {
	automaticIncidentByteLength,
	captureAutomaticIncident,
	clearAutomaticIncidents,
	MAX_INCIDENT_BYTES,
	setAutomaticIncidentCaptureEnabled,
	setAutomaticIncidentCaptureMode,
} from "@/sdk/automatic-incident-capture"
import { prepareAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import {
	automaticIncidentDirectory,
	automaticIncidentsRoot,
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
import {
	captureManualIncident,
	clearManualIncidents,
	getManualIncidentById,
	getManualIncidents,
} from "@/sdk/manual-incident-capture"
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

// ---------------------------------------------------------------------------
// The execution subjects.
// ---------------------------------------------------------------------------
const TASK_A = "task-frc-c01-a"
const TASK_B = "task-frc-c01-b"
const SESSION_A = "session-frc-c01-a"
const EPOCH_A = 4
const EPOCH_B = 5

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

/**
 * The privacy sentinel. It is a string that MUST NOT appear in any
 * persisted snapshot or exported archive member.
 */
const SENTINEL = "PRIVACY-SENTINEL-FRC-C01"

const persistToDisk = async (incident: Parameters<typeof persistAutomaticIncident>[1]) => {
	const persisted = await persistAutomaticIncident(context(), incident)
	return { succeeded: persisted.succeeded, bytes: persisted.bytes, error: persisted.error }
}

/**
 * Write a JSON artifact to disk.
 */
const writeArtifact = (path: string, value: unknown): void => {
	writeFileSync(path, JSON.stringify(value, null, 2))
}

/**
 * Seed the TURN-STATE WRITER PROVENANCE ring (the positive control).
 */
const seedPhaseWriter = (taskId: string, epoch: number, phase = "resumable", writerId?: string) =>
	recordTurnStateWriterProvenance({
		capturedAt: Date.now(),
		writerId: (writerId ?? "session-event-turn-complete-completed") as never,
		taskId,
		epoch,
		previous: { phase: "awaiting_followup" as never, seq: 1, anchorTs: 1 },
		requested: { phase: phase as never, anchorTs: 2 },
		committed: { phase: phase as never, seq: 2, anchorTs: 2 },
	})

/**
 * Seed the COMPLETION FLIGHT RECORDER.
 */
const seedFlightRecorder = (taskId: string, epoch: number) =>
	recordCompletionIncident({
		stage: "completion_attempt",
		outcome: "completion_attempted",
		sessionId: SESSION_A,
		taskId,
		epoch,
		barrierId: `barrier-${taskId}`,
	})

/**
 * Seed the TASK-HEADER SELECTOR INPUT.
 */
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

/**
 * Seed the MODEL BEHAVIOR TRACE.
 */
const seedModelBehaviorTrace = (taskId: string) =>
	recordModelBehaviorTrace("model_request_start", {
		sessionId: SESSION_A,
		taskId,
		payload: { toolCount: 3 },
	})

/**
 * Seed the BACKGROUND OWNER CORRELATION ring.
 */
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

/**
 * Seed the BACKGROUND JOB LIVENESS ring.
 */
const seedBackgroundJobLiveness = (taskId: string) =>
	captureBackgroundJobLivenessAuthorityRecord({
		event: "job_active_inserted",
		capturedAt: Date.now(),
		managerInstance: "manager-frc-c01",
		hostInstance: "host-frc-c01",
		taskId,
		jobId: `job-${taskId}`,
		ownerSessionId: SESSION_A,
		state: "running" as never,
		pid: 4242,
		pgid: 4242,
	})

/**
 * Seed the CONTINUATION CARDINALITY ring.
 */
const seedContinuationCardinality = (taskId: string) =>
	captureContinuationCardinalityAuthorityRecord({
		stage: "terminal_committed",
		origin: "background_terminal",
		sessionId: SESSION_A,
		taskId,
	})

/**
 * The ARCHIVE MEMBER contents of a prepared export, keyed by path.
 */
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
	return { ok: true as const, members, incident: prepared.incident, persisted: prepared.persisted }
}

/**
 * Every string in the prepared export, concatenated.
 */
const allMemberText = (members: Record<string, string>) => Object.values(members).join("\n")

/**
 * A capture that reached the DURABLE store.
 *
 * The stage is `persisted` when every sealed source produced a record
 * and `partial_capture` when some sealed source had no record for the
 * subject. Both are DURABLE: the persistence itself succeeded.
 */
const expectDurable = (result: Awaited<ReturnType<typeof captureManualIncident>>): void => {
	expect(result.persistence?.succeeded).toBe(true)
	expect(["persisted", "partial_capture"]).toContain(result.stage)
}

beforeEach(() => {
	tmp = mkdtempSync(join(tmpdir(), "frc-c01-w1-red-"))
	__testQuickPick.reset()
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
	clearHostOwnershipDiagnostic()
	disableHostOwnershipDiagnostic()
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
	clearHostOwnershipDiagnostic()
	disableHostOwnershipDiagnostic()
	if (tmp && existsSync(tmp)) {
		rmSync(tmp, { recursive: true, force: true })
	}
})

// ===========================================================================
// R1 — INCOMPLETE MANUAL SEAL
// ===========================================================================
describe("R1 — the manual seal is INCOMPLETE", () => {
	it("R1-RED — the seal names only three collectors: the canonical collectors are NOT acquired at the capture boundary", async () => {
		seedPhaseWriter(TASK_A, EPOCH_A)
		seedFlightRecorder(TASK_A, EPOCH_A)
		seedTaskHeaderSelector()
		seedModelBehaviorTrace(TASK_A)
		seedBackgroundOwnerCorrelation(TASK_A)
		seedBackgroundJobLiveness(TASK_A)
		seedContinuationCardinality(TASK_A)

		const result = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const sealed = result.incident?.sealedEvidence
		expect(sealed).toBeDefined()

		const memberIds = (sealed?.sources.members ?? []).map((m) => m.sourceId)
		expect(memberIds).toContain("turn_state_writer_provenance")
		expect(memberIds).toContain("bcb_observation_unavailable_capture")
		expect(memberIds).toContain("continuation_cardinality_authority")

		// RED: the canonical collectors the inventory declares are NOT
		// in the seal, so their evidence is NOT frozen at the capture
		// boundary.
		expect(memberIds).not.toContain("completion_incident_flight_recorder")
		expect(memberIds).not.toContain("task_header_selector_input")
		expect(memberIds).not.toContain("model_behavior_trace")
		expect(memberIds).not.toContain("background_owner_correlation")
		expect(memberIds).not.toContain("background_job_liveness_authority")
	})

	it("R1-RED — after the live ring is CLEARED, the exported artifact LOSES the capture-time evidence", async () => {
		// The MODEL BEHAVIOR TRACE is a canonical collector that the
		// seal does NOT cover, so the export joins the LIVE ring.
		seedModelBehaviorTrace(TASK_A)
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		expectDurable(captured)
		const incidentId = captured.incident!.incidentId

		// The host restarts: the live rings are gone.
		_resetModelBehaviorTrace()
		clearManualIncidents()
		const restored = await restoreAutomaticIncidents(context())
		expect(restored.incidents.map((i) => i.incidentId)).toContain(incidentId)

		const after = await membersOf(incidentId, TASK_A)
		expect(after.ok).toBe(true)
		// RED: the archive member that carries the model-behavior trace
		// is EMPTY, even though the record existed at the capture
		// boundary. The evidence was acquired at EXPORT time, not
		// captured.
		expect(after.members["evidence-model-behavior-trace.jsonl"].trim()).toBe("")
	})

	it("R1-RED — evidence written AFTER the capture boundary CHANGES the exported artifact", async () => {
		seedModelBehaviorTrace(TASK_A)
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		expectDurable(captured)
		const incidentId = captured.incident!.incidentId

		// The live ring grows AFTER the capture boundary.
		seedModelBehaviorTrace(TASK_A)

		const after = await membersOf(incidentId, TASK_A)
		expect(after.ok).toBe(true)
		const member = after.members["evidence-model-behavior-trace.jsonl"]
		// RED: the exported member now carries the LATER record, so the
		// artifact is not the capture-time evidence.
		const lines = member.split("\n").filter((l) => l.trim().length > 0)
		expect(lines.length).toBeGreaterThan(1)
	})
})

// ===========================================================================
// R2 — WRONG PERSISTED INCIDENT SELECTION
// ===========================================================================
describe("R2 — the persisted incident selection can resolve the WRONG subject", () => {
	it("R2-RED — an explicit incident id that exists only on DISK resolves to the ACTIVE TASK's incident instead", async () => {
		// A DIFFERENT incident that exists only on disk.
		const onDisk = await captureManualIncident({
			operatorObservedTaskId: TASK_B,
			persist: persistToDisk,
		})
		const diskId = onDisk.incident!.incidentId
		// The in-memory representation of the disk incident is gone.
		clearManualIncidents()
		// ...but the active task's incident is retained.
		await captureManualIncident({ operatorObservedTaskId: TASK_A })

		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			requestedIncidentId: diskId,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(true)
		// RED: the requested disk incident is IGNORED and the ACTIVE
		// TASK's incident is exported instead.
		expect(prepared.incident?.incidentId).not.toBe(diskId)
		expect(prepared.incident?.identity.taskId).toBe(TASK_A)
	})

	it("R2-RED — the persisted-store lookup returns the artifact with the HIGHEST REVISION, not the CHRONOLOGICALLY LATEST", async () => {
		const old = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		const oldId = old.incident!.incidentId
		const recent = await captureManualIncident({
			operatorObservedTaskId: TASK_B,
			persist: persistToDisk,
		})
		const recentId = recent.incident!.incidentId
		clearManualIncidents()

		// The DURABLE INDEX is what the persisted-store lookup ranks.
		// Give the OLD incident the highest revision and the RECENT
		// incident the lowest, with the recent one carrying the LATER
		// timestamp.
		const indexPath = join(automaticIncidentsRoot(context()), "index.json")
		const index = JSON.parse(readFileSync(indexPath, "utf8")) as {
			entries: Array<{ incidentId: string; revision: number; openedAt: string }>
		}
		for (const entry of index.entries) {
			if (entry.incidentId === oldId) {
				entry.revision = 99
				entry.openedAt = "2020-01-01T00:00:00.000Z"
			}
			if (entry.incidentId === recentId) {
				entry.revision = 1
				entry.openedAt = "2030-01-01T00:00:00.000Z"
			}
		}
		writeArtifact(indexPath, index)

		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: undefined,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(true)
		// RED: the chronologically LATEST incident is NOT selected; the
		// high-revision OLD one wins.
		expect(prepared.incident?.incidentId).toBe(oldId)
		expect(prepared.incident?.incidentId).not.toBe(recentId)
	})

	it("R2-RED — a restored artifact's identity is NOT verified against the requested subject", async () => {
		const foreign = await captureManualIncident({
			operatorObservedTaskId: TASK_B,
			persist: persistToDisk,
		})
		const foreignId = foreign.incident!.incidentId
		clearManualIncidents()

		// REWRITE the artifact so it claims TASK_A.
		const foreignPath = join(automaticIncidentDirectory(context(), foreignId), "incident.json")
		const artifact = JSON.parse(readFileSync(foreignPath, "utf8")) as Record<string, unknown>
		const identity = artifact.identity as Record<string, unknown>
		identity.taskId = TASK_A
		writeArtifact(foreignPath, artifact)

		const restored = await restoreAutomaticIncidents(context())
		const restoredIncident = restored.incidents.find((i) => i.incidentId === foreignId)
		expect(restoredIncident).toBeDefined()
		// RED: the artifact is accepted WITHOUT verifying its identity
		// against the requested subject.
		expect(restoredIncident?.identity.taskId).toBe(TASK_A)
	})

	it("R2-RED — an unrelated artifact that merely HAS an incidentId and an observations array is accepted as an incident", async () => {
		const dir = automaticIncidentDirectory(context(), "not-an-incident")
		mkdirSync(dir, { recursive: true })
		writeArtifact(join(dir, "incident.json"), {
			incidentId: "not-an-incident",
			observations: [{ stage: "completion_held" }],
		})

		const restored = await restoreAutomaticIncidents(context())
		// RED: the malformed artifact is restored as a real incident.
		expect(restored.incidents.map((i) => i.incidentId)).toContain("not-an-incident")
		expect(restored.corruptIncidentIds).not.toContain("not-an-incident")
	})

	it("R2-RED — a FOREIGN task's persisted incident is exported for an active task that has no incident", async () => {
		const foreign = await captureManualIncident({
			operatorObservedTaskId: TASK_B,
			persist: persistToDisk,
		})
		const foreignId = foreign.incident!.incidentId
		clearManualIncidents()

		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(true)
		// RED: the FOREIGN task's incident is exported while TASK_A is
		// the active task.
		expect(prepared.incident?.incidentId).toBe(foreignId)
		expect(prepared.incident?.identity.taskId).toBe(TASK_B)
	})
})

// ===========================================================================
// R3 — PRIVACY BEFORE PERSISTENCE
// ===========================================================================
describe("R3 — privacy is applied AFTER persistence, not before", () => {
	it("R3-RED — a privacy sentinel in a VALUE-BEARING phase field reaches the PERSISTED incident snapshot", async () => {
		// The phase slot is value-bearing: the source contract admits a
		// closed set of legitimate phases.
		recordTurnStateWriterProvenance({
			capturedAt: Date.now(),
			writerId: "session-event-turn-complete-completed" as never,
			taskId: TASK_A,
			epoch: EPOCH_A,
			previous: { phase: SENTINEL as never, seq: 1, anchorTs: 1 },
			requested: { phase: "resumable" as never, anchorTs: 2 },
			committed: { phase: "resumable" as never, seq: 2, anchorTs: 2 },
		})

		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		expectDurable(captured)

		const persisted = readFileSync(
			join(automaticIncidentDirectory(context(), captured.incident!.incidentId), "incident.json"),
			"utf8",
		)
		// RED: the sentinel is IN the durable snapshot. The privacy-safe
		// projection is applied only at export time, so the durable
		// artifact carries the raw value.
		expect(persisted).toContain(SENTINEL)
	})

	it("R3-RED — a privacy sentinel in an ARBITRARY numeric payload key reaches the exported archive", async () => {
		recordModelBehaviorTrace("model_request_start", {
			sessionId: SESSION_A,
			taskId: TASK_A,
			payload: { [SENTINEL]: 42, toolCount: 3 },
		})

		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		const after = await membersOf(captured.incident!.incidentId, TASK_A)
		expect(after.ok).toBe(true)
		const text = allMemberText(after.members)
		// RED: the arbitrary numeric payload KEY (and its value) is
		// forwarded verbatim into the exported evidence member.
		expect(text).toContain(SENTINEL)
	})

	it("R3-CHARACTERIZED — the exported phase-writer member DROPS the out-of-set phase value", async () => {
		recordTurnStateWriterProvenance({
			capturedAt: Date.now(),
			writerId: "session-event-turn-complete-completed" as never,
			taskId: TASK_A,
			epoch: EPOCH_A,
			previous: { phase: SENTINEL as never, seq: 1, anchorTs: 1 },
			requested: { phase: "resumable" as never, anchorTs: 2 },
			committed: { phase: "resumable" as never, seq: 2, anchorTs: 2 },
		})
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		const after = await membersOf(captured.incident!.incidentId, TASK_A)
		expect(after.ok).toBe(true)
		// The EXPORT projection validates the phase against the closed
		// set, so the sentinel does not reach the archive. The leak is
		// at the PERSISTENCE boundary, not the export boundary.
		expect(after.members["phase-writers.jsonl"]).not.toContain(SENTINEL)
	})
})

// ===========================================================================
// R4 — AVAILABILITY AND IDENTITY
// ===========================================================================
describe("R4 — availability and identity scope are overstated", () => {
	it("R4-RED — a NONEMPTY global ring with NO matching subject records is reported as AVAILABLE", async () => {
		// Only FOREIGN records exist in the ring.
		seedPhaseWriter(TASK_B, EPOCH_B)

		const inventory = collectEvidenceInventory({ taskId: TASK_A, sessionId: SESSION_A, epoch: EPOCH_A })
		const tswpd = inventory.entries.find((e) => e.sourceId === "turn_state_writer_provenance")
		expect(tswpd).toBeDefined()
		// RED: the source is reported AVAILABLE (the global ring is
		// nonempty) even though NO record matched the subject.
		expect(tswpd?.availability).toBe("AVAILABLE")
		expect(tswpd?.selectedRecordCount).toBe(0)
	})

	it("R4-RED — a DISABLED collector that still retains historical records is reported as UNAVAILABLE", async () => {
		// The collector was ARMED when the record was produced...
		seedPhaseWriter(TASK_A, EPOCH_A)
		// ...and is DISARMED afterwards.
		disableTurnStateWriterProvenanceDiagnostic()

		const inventory = collectEvidenceInventory({ taskId: TASK_A, sessionId: SESSION_A, epoch: EPOCH_A })
		const tswpd = inventory.entries.find((e) => e.sourceId === "turn_state_writer_provenance")
		// The ring still HOLDS the record.
		expect(getTurnStateWriterProvenanceRecords().length).toBeGreaterThan(0)
		// RED: the retained historical record is reported as UNAVAILABLE
		// because the collector is disarmed NOW — the report infers
		// that the collector could never have produced those
		// observations.
		expect(tswpd?.availability).toBe("DISABLED")
		expect(tswpd?.reason).toBe("not_armed")
	})

	it("R4-RED — a manual incident with an UNOBSERVED epoch discards ALL task-scoped epoch-bearing evidence", async () => {
		seedFlightRecorder(TASK_A, EPOCH_A)
		enableHostOwnershipDiagnostic()
		recordHostOwnershipFacts({
			capturedAt: Date.now(),
			stateVersion: 3,
			sessionId: SESSION_A,
			taskId: TASK_A,
			epoch: EPOCH_A,
			observationAvailable: true,
			sessionStatus: "running",
			sessionIsRunning: true,
		})

		// The manual report has NO authoritative epoch.
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		expect(captured.incident?.identity.epoch).toBe("UNOBSERVED")

		const inventory = collectEvidenceInventory({ taskId: TASK_A }, captured.incident?.sealedEvidence)
		const cifr = inventory.entries.find((e) => e.sourceId === "completion_incident_flight_recorder")
		const ownership = inventory.entries.find((e) => e.sourceId === "host_ownership_diagnostic")
		// RED: the epoch-requiring selection matches NOTHING, so the
		// task-scoped evidence is discarded outright even though the
		// task id matches.
		expect(cifr?.selectedRecordCount).toBe(0)
		expect(ownership?.selectedRecordCount).toBe(0)
	})

	it("R4-CHARACTERIZED — the UNOBSERVED-epoch incident is NOT labelled EXACT_SUBJECT", async () => {
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const inventory = collectEvidenceInventory({ taskId: TASK_A }, captured.incident?.sealedEvidence)
		const cifr = inventory.entries.find((e) => e.sourceId === "completion_incident_flight_recorder")
		// The scope is truthful: TASK_SCOPED, never EXACT_SUBJECT.
		expect(cifr?.identityScope).toBe("TASK_SCOPED")
	})
})

// ===========================================================================
// R5 — BYTE-BOUND CONSERVATION
// ===========================================================================
describe("R5 — the byte-bound policy does not conserve ONE incident object", () => {
	it("R5-RED — the RETAINED, PERSISTED and RETURNED snapshots are DIFFERENT objects", async () => {
		// A seal that EXCEEDS the per-incident byte bound. The writer id
		// is a value-bearing string field, so a long one inflates the
		// sealed copy without inventing a new source.
		setTurnStateWriterProvenanceBufferSize(1000)
		// The writer id is a VALUE-BEARING string field of the record,
		// so a long one inflates the sealed copy without inventing a new
		// source or a new protocol field.
		const longWriterId = "w".repeat(4096)
		for (let i = 0; i < 700; i++) {
			seedPhaseWriter(TASK_A, EPOCH_A, "resumable", longWriterId)
		}

		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		const incidentId = captured.incident!.incidentId

		const retained = getManualIncidentById(incidentId)
		const returnedCount = (captured.incident?.sealedEvidence?.sources.phaseWriters as unknown[]).length
		const retainedCount = (retained?.sealedEvidence?.sources.phaseWriters as unknown[]).length

		// The RETAINED copy is the bounded one...
		expect(retainedCount).toBeGreaterThan(0)
		expect(automaticIncidentByteLength(retained!)).toBeLessThanOrEqual(MAX_INCIDENT_BYTES)
		// ...and it reports the truncation explicitly.
		expect(retained?.loss.incidentSnapshotTruncations).toBeGreaterThan(0)

		// RED: the RETURNED object is the UNBOUNDED original, so it
		// exceeds the bound the retained copy respects.
		expect(returnedCount).toBeGreaterThan(retainedCount)
		expect(automaticIncidentByteLength(captured.incident!)).toBeGreaterThan(MAX_INCIDENT_BYTES)

		// RED: the PERSISTENCE is attempted with that same unbounded
		// object, so it is REFUSED and the capture is NOT durable even
		// though the bounded copy WOULD have fit the budget.
		expect(captured.stage).toBe("persistence_failed")
		expect(existsSync(join(automaticIncidentDirectory(context(), incidentId), "incident.json"))).toBe(false)
	})
})

// ===========================================================================
// R6 — OPERATOR ACTION EXECUTION
// ===========================================================================
describe("R6 — the operator actions are NOT executable", () => {
	const buildIdentity = async () => ({ schemaVersion: 1, extensionVersion: "0.0.0-frc-c01" })

	it("R6-RED — the 'traces' entry only PRINTS a message: it invokes NO trace command", async () => {
		__testQuickPick.answers.push("traces")
		await openDiagnosticsQuickPick(context(), buildIdentity)
		// RED: no legacy trace command was executed.
		expect(__testQuickPick.executedCommands).toEqual([])
		expect(__testQuickPick.infoMessages.join("\n")).toContain("hidden from the palette")
	})

	it("R6-RED — the 'settings' entry only PRINTS a message: it invokes NO toggle", async () => {
		__testQuickPick.answers.push("settings")
		await openDiagnosticsQuickPick(context(), buildIdentity)
		// RED: no activation toggle was executed.
		expect(__testQuickPick.executedCommands).toEqual([])
		expect(__testQuickPick.infoMessages.join("\n")).toContain("Toggle Detailed Local Diagnostics")
	})

	it("R6-RED — selecting an incident does NOT expose its actions: the operator must reopen the menu", async () => {
		const first = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const second = await captureManualIncident({ operatorObservedTaskId: TASK_B })
		expect(first.incident).toBeDefined()
		expect(second.incident).toBeDefined()

		// "Browse" presents the incident picker and then only reports a
		// summary. It does NOT offer the incident's actions.
		__testQuickPick.answers.push("browse", first.incident!.incidentId)
		await openDiagnosticsQuickPick(context(), buildIdentity)
		// RED: exactly TWO Quick Picks were presented (the menu and the
		// incident picker). No ACTION list for the selected incident was
		// ever offered, so the operator must reopen the whole menu.
		expect(__testQuickPick.quickPickCalls).toBe(2)
		expect(__testQuickPick.executedCommands).toEqual([])
	})

	it("R6-RED — the 'latest' entry reports the LAST ELEMENT OF THE CONCATENATION, not the chronologically latest incident", async () => {
		// An OLDER automatic incident, retained in the AUTOMATIC store.
		const older = captureAutomaticIncident({
			identity: {
				sessionId: SESSION_A,
				taskId: TASK_B,
				epoch: EPOCH_B,
				barrierId: "barrier-older",
				coordinatorInstanceId: "UNOBSERVED",
				extensionHostInstanceId: "UNOBSERVED",
			},
			stage: "manual_operator_report",
			outcome: "operator_observed",
		})
		expect(older).toBeDefined()
		// A NEWER manual incident, captured afterwards.
		const newer = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		expect(newer.incident).toBeDefined()

		__testQuickPick.answers.push("latest")
		await openDiagnosticsQuickPick(context(), buildIdentity)
		const message = __testQuickPick.infoMessages.join("\n")
		// RED: the RETAINED list is `[...manual, ...automatic]`, so the
		// last element is the OLDER automatic incident - not the
		// chronologically latest one.
		expect(message).toContain(older!.incidentId)
		expect(message).not.toContain(newer.incident!.incidentId)
	})

	it("R6-RED — the evidence inspection reads the LIVE rings instead of the RETAINED evidence", async () => {
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		expectDurable(captured)
		const incidentId = captured.incident!.incidentId

		// The incident RETAINS a phase-writer record in its seal...
		seedPhaseWriter(TASK_A, EPOCH_A)
		const resealed = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		expectDurable(resealed)
		// ...and the live ring is CLEARED afterwards.
		clearTurnStateWriterProvenanceDiagnostic()

		__testQuickPick.answers.push("evidence", resealed.incident!.incidentId)
		await openDiagnosticsQuickPick(context(), buildIdentity)
		const document = __testQuickPick.openedDocuments.join("\n")
		expect(document).toContain("turn_state_writer_provenance")
		// RED: the inspection reports the LIVE ring (no matching
		// records), not the retained seal that still holds the record.
		expect(document).toContain("selected=0")
	})

	it("R6-RED — the manual deletion leaves the MANUAL memory store intact", async () => {
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		expect(getManualIncidents().length).toBe(1)

		// The Quick Pick's delete action asks for confirmation and then
		// calls `deleteAllAutomaticIncidents(context)`, which only
		// removes the on-disk artifacts.
		__testQuickPick.warningAnswer = "Delete"
		__testQuickPick.answers.push("delete")
		await openDiagnosticsQuickPick(context(), buildIdentity)
		__testQuickPick.warningAnswer = undefined

		// RED: the manual incident is STILL retained in memory, so the
		// evidence remains accessible after the deletion was reported as
		// complete.
		expect(getManualIncidents().length).toBe(1)
		expect(getManualIncidentById(captured.incident!.incidentId)).toBeDefined()
	})
})
