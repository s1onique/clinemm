/**
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 — W4 GREEN.
 *
 * The GREEN counterpart of the W1 R3/R4 RED witnesses.
 *
 * It drives the REAL production seams:
 *
 *   - `captureManualIncident` (the capture + seal + persistence),
 *   - `prepareAutomaticIncidentExport` (the canonical export),
 *   - `collectEvidenceInventory` (the canonical evidence inventory), and
 *   - the live collector rings.
 *
 * The proof obligations:
 *
 *   - the privacy-safe projection is applied BEFORE the snapshot is
 *     durable (the PERSISTED artifact is inspected, not only the
 *     decompressed archive),
 *   - value-bearing fields are validated against the source contract,
 *   - absent subject evidence is reported as absent, and
 *   - no false EXACT_SUBJECT labelling.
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
	clearHostOwnershipDiagnostic,
	disableHostOwnershipDiagnostic,
	enableHostOwnershipDiagnostic,
	recordHostOwnershipFacts,
} from "@shared/host-ownership-diagnostic"
import {
	clearTurnStateWriterProvenanceDiagnostic,
	disableTurnStateWriterProvenanceDiagnostic,
	enableTurnStateWriterProvenanceDiagnostic,
	recordTurnStateWriterProvenance,
} from "@shared/turn-state-writer-provenance"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { prepareAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import { automaticIncidentDirectory, persistAutomaticIncident } from "@/sdk/automatic-incident-persistence"
import { collectEvidenceInventory } from "@/sdk/incident-evidence-inventory"
import { captureManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"
import {
	_resetModelBehaviorTrace,
	recordModelBehaviorTrace,
	setModelBehaviorTraceEnabled,
} from "@/sdk/model-behavior-trace-runtime"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const TASK_A = "task-frc-c01-w4-a"
const TASK_B = "task-frc-c01-w4-b"
const SESSION_A = "session-frc-c01-w4-a"
const EPOCH_A = 4

const SENTINEL = "PRIVACY-SENTINEL-FRC-C01"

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

const seedPhaseWriter = (taskId: string, epoch: number, phase?: string) =>
	recordTurnStateWriterProvenance({
		capturedAt: Date.now(),
		writerId: "session-event-turn-complete-completed" as never,
		taskId,
		epoch,
		previous: { phase: (phase ?? "awaiting_followup") as never, seq: 1, anchorTs: 1 },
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

const membersOf = async (incidentId: string, activeTaskId?: string) => {
	const prepared = await prepareAutomaticIncidentExport({
		context: context(),
		activeTaskId,
		requestedIncidentId: incidentId,
		buildIdentity: BUILD_IDENTITY,
	})
	if (!prepared.ok || !prepared.bundle) {
		return { ok: false as const, members: {} as Record<string, string> }
	}
	const members: Record<string, string> = {}
	for (const file of prepared.bundle.files) {
		members[file.path] = file.contents
	}
	return { ok: true as const, members }
}

beforeEach(() => {
	tmp = mkdtempSync(join(tmpdir(), "frc-c01-w4-green-"))
	clearManualIncidents()
	clearTurnStateWriterProvenanceDiagnostic()
	enableTurnStateWriterProvenanceDiagnostic()
	clearCompletionIncidentRecorder()
	setCompletionIncidentFlightRecorderEnabled(true)
	_resetModelBehaviorTrace()
	setModelBehaviorTraceEnabled(true)
	clearHostOwnershipDiagnostic()
	disableHostOwnershipDiagnostic()
})

afterEach(() => {
	clearManualIncidents()
	clearTurnStateWriterProvenanceDiagnostic()
	disableTurnStateWriterProvenanceDiagnostic()
	clearCompletionIncidentRecorder()
	setCompletionIncidentFlightRecorderEnabled(false)
	_resetModelBehaviorTrace()
	setModelBehaviorTraceEnabled(false)
	clearHostOwnershipDiagnostic()
	disableHostOwnershipDiagnostic()
	if (tmp && existsSync(tmp)) {
		rmSync(tmp, { recursive: true, force: true })
	}
})

// ===========================================================================
// W4 — the privacy-safe projection is applied BEFORE durability
// ===========================================================================
describe("W4 — privacy before durability", () => {
	it("W4-GREEN — a value-bearing phase sentinel NEVER reaches the PERSISTED snapshot", async () => {
		seedPhaseWriter(TASK_A, EPOCH_A, SENTINEL)
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		expect(captured.incident).toBeDefined()
		const persisted = readFileSync(
			join(automaticIncidentDirectory(context(), captured.incident!.incidentId), "incident.json"),
			"utf8",
		)
		// The projection ran BEFORE the snapshot became durable.
		expect(persisted).not.toContain(SENTINEL)
	})

	it("W4-GREEN — a value-bearing phase sentinel NEVER reaches the exported archive", async () => {
		seedPhaseWriter(TASK_A, EPOCH_A, SENTINEL)
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		const after = await membersOf(captured.incident!.incidentId, TASK_A)
		expect(after.ok).toBe(true)
		expect(Object.values(after.members).join("\n")).not.toContain(SENTINEL)
	})

	it("W4-GREEN — an ARBITRARY numeric payload key is NOT forwarded into the archive", async () => {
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
		// The source-specific numeric FACT is retained...
		expect(after.members["evidence-model-behavior-trace.jsonl"]).toContain("toolCount")
		// ...and the free-form property NAME is dropped.
		expect(Object.values(after.members).join("\n")).not.toContain(SENTINEL)
	})

	it("W4-GREEN — the raw provider payload source stays EXCLUDED from the archive", async () => {
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		const after = await membersOf(captured.incident!.incidentId, TASK_A)
		expect(after.ok).toBe(true)
		const index = JSON.parse(after.members["evidence-index.json"]) as {
			entries: Array<{ sourceId: string; membership: string; exclusionReason?: string }>
		}
		const excluded = index.entries.find((e) => e.sourceId === "provider_request_capture")
		expect(excluded?.membership).toBe("excluded")
		expect(excluded?.exclusionReason).toBeTruthy()
	})
})

// ===========================================================================
// W4 — the evidence AUTHORITY: armed, retained and selected are independent
// ===========================================================================
describe("W4 — evidence authority", () => {
	it("W4-GREEN — a NONEMPTY global ring with NO matching subject records is reported as ABSENT, not AVAILABLE", async () => {
		seedPhaseWriter(TASK_B, EPOCH_A)
		const inventory = collectEvidenceInventory({ taskId: TASK_A, sessionId: SESSION_A, epoch: EPOCH_A })
		const tswpd = inventory.entries.find((e) => e.sourceId === "turn_state_writer_provenance")
		expect(tswpd?.availability).not.toBe("AVAILABLE")
		expect(tswpd?.selectedRecordCount).toBe(0)
		// The absence of MATCHING evidence is explicit.
		expect(tswpd?.reason).toBe("no_matching_records")
	})

	it("W4-GREEN — a DISABLED collector that still RETAINS a matching record reports the retained evidence", async () => {
		seedPhaseWriter(TASK_A, EPOCH_A)
		disableTurnStateWriterProvenanceDiagnostic()

		const inventory = collectEvidenceInventory({ taskId: TASK_A, sessionId: SESSION_A, epoch: EPOCH_A })
		const tswpd = inventory.entries.find((e) => e.sourceId === "turn_state_writer_provenance")
		// The retained record IS the subject's evidence...
		expect(tswpd?.selectedRecordCount).toBe(1)
		expect(tswpd?.availability).toBe("AVAILABLE")
		// ...and the arming state is reported SEPARATELY.
		expect(tswpd?.armed).toBe(false)
	})

	it("W4-GREEN — an ARMED collector with no record at all reports the EMPTY evidence", async () => {
		const inventory = collectEvidenceInventory({ taskId: TASK_A, sessionId: SESSION_A, epoch: EPOCH_A })
		const tswpd = inventory.entries.find((e) => e.sourceId === "turn_state_writer_provenance")
		expect(tswpd?.armed).toBe(true)
		expect(tswpd?.availability).toBe("ENABLED_NO_EVENTS")
		expect(tswpd?.selectedRecordCount).toBe(0)
	})
})

// ===========================================================================
// W4 — identity scope
// ===========================================================================
describe("W4 — identity scope", () => {
	it("W4-GREEN — a manual incident with an UNOBSERVED epoch RETAINS its task-scoped evidence under the weaker scope", async () => {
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

		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		expect(captured.incident?.identity.epoch).toBe("UNOBSERVED")

		const inventory = collectEvidenceInventory({ taskId: TASK_A }, captured.incident?.sealedEvidence)
		const cifr = inventory.entries.find((e) => e.sourceId === "completion_incident_flight_recorder")
		const ownership = inventory.entries.find((e) => e.sourceId === "host_ownership_diagnostic")
		// The task-scoped evidence is RETAINED...
		expect(cifr?.selectedRecordCount).toBeGreaterThan(0)
		expect(ownership?.selectedRecordCount).toBeGreaterThan(0)
		// ...under the WEAKER, TRUTHFUL scope.
		expect(cifr?.identityScope).toBe("TASK_SCOPED")
		expect(ownership?.identityScope).toBe("TASK_SCOPED")
	})

	it("W4-GREEN — a record from a DIFFERENT session of the same task is excluded", async () => {
		seedFlightRecorder(TASK_A, EPOCH_A)
		const inventory = collectEvidenceInventory({ taskId: TASK_A, sessionId: "another-session", epoch: EPOCH_A })
		const cifr = inventory.entries.find((e) => e.sourceId === "completion_incident_flight_recorder")
		expect(cifr?.selectedRecordCount).toBe(0)
	})

	it("W4-GREEN — an OBSERVED epoch still selects EXACTLY the subject's epoch", async () => {
		seedFlightRecorder(TASK_A, EPOCH_A)
		const inventory = collectEvidenceInventory({ taskId: TASK_A, sessionId: SESSION_A, epoch: EPOCH_A })
		const cifr = inventory.entries.find((e) => e.sourceId === "completion_incident_flight_recorder")
		expect(cifr?.selectedRecordCount).toBe(1)
		expect(cifr?.identityScope).toBe("EXACT_SUBJECT")
	})
})
