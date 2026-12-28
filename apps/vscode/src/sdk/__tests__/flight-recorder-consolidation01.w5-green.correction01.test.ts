/**
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 — W5 GREEN.
 *
 * The GREEN counterpart of the W1 R5 RED witness and the W6 deletion
 * witness.
 *
 * It drives the REAL production seams:
 *
 *   - `captureManualIncident` (the capture + seal + byte bound),
 *   - `persistAutomaticIncident` / `restoreAutomaticIncidents` (the durable
 *     bounded store),
 *   - `deleteAllRetainedIncidents` (the explicit deletion), and
 *   - `prepareAutomaticIncidentExport` (the canonical export).
 */

import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
	clearTurnStateWriterProvenanceDiagnostic,
	disableTurnStateWriterProvenanceDiagnostic,
	enableTurnStateWriterProvenanceDiagnostic,
	recordTurnStateWriterProvenance,
	setTurnStateWriterProvenanceBufferSize,
} from "@shared/turn-state-writer-provenance"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	automaticIncidentByteLength,
	captureAutomaticIncident,
	clearAutomaticIncidents,
	getAutomaticIncidents,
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
import { getEffectiveIncidentBudgetPolicy } from "@/sdk/incident-budget-policy"
import { deleteAllRetainedIncidents } from "@/sdk/incident-retention"
import { captureManualIncident, clearManualIncidents, getManualIncidents } from "@/sdk/manual-incident-capture"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const TASK_A = "task-frc-c01-w5-a"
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

/**
 * A seal that EXCEEDS the per-incident byte bound.
 */
const seedOversizedEvidence = (): void => {
	setTurnStateWriterProvenanceBufferSize(1000)
	// ACT-CLINEMM-IEBC-01-C4: the DEFAULT incident budget is now 8 MiB (it was
	// 2 MiB). The seeded payload is scaled so it is STILL genuinely OVERSIZED
	// for the default bound — the witness keeps its original meaning (a real
	// trim to fit the bound) instead of silently becoming a no-pressure case.
	const longWriterId = "w".repeat(16384)
	for (let i = 0; i < 700; i++) {
		recordTurnStateWriterProvenance({
			capturedAt: Date.now(),
			writerId: longWriterId as never,
			taskId: TASK_A,
			epoch: EPOCH_A,
			previous: { phase: "awaiting_followup" as never, seq: i, anchorTs: i },
			requested: { phase: "resumable" as never, anchorTs: i },
			committed: { phase: "resumable" as never, seq: i, anchorTs: i },
		})
	}
}

beforeEach(() => {
	tmp = mkdtempSync(join(tmpdir(), "frc-c01-w5-green-"))
	clearAutomaticIncidents()
	clearManualIncidents()
	setAutomaticIncidentCaptureEnabled(true)
	setAutomaticIncidentCaptureMode("minimal")
	clearTurnStateWriterProvenanceDiagnostic()
	enableTurnStateWriterProvenanceDiagnostic()
})

afterEach(() => {
	setAutomaticIncidentCaptureEnabled(false)
	clearAutomaticIncidents()
	clearManualIncidents()
	clearTurnStateWriterProvenanceDiagnostic()
	disableTurnStateWriterProvenanceDiagnostic()
	if (tmp && existsSync(tmp)) {
		rmSync(tmp, { recursive: true, force: true })
	}
})

// ===========================================================================
// W5 — ONE bounded incident object
// ===========================================================================
type CapturedResult = Awaited<ReturnType<typeof captureManualIncident>>

const requireDefined = <T>(value: T | undefined, what: string): T => {
	if (value === undefined) {
		throw new Error(`expected ${what} to be defined`)
	}
	return value
}

const requireIncident = (captured: CapturedResult) => requireDefined(captured.incident, "a captured incident")

describe("W5 — one bounded incident object", () => {
	it("W5-GREEN — the RETAINED, PERSISTED and RETURNED snapshots are the SAME bounded object", async () => {
		seedOversizedEvidence()

		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		// ACT-CLINEMM-TEL-04-CORRECTION-01 (W2): the snapshot was TRUNCATED
		// to fit the byte bound, so the capture is durable but NOT
		// complete. The stage states that instead of claiming a clean
		// `persisted`.
		expect(captured.stage).toBe("partial_capture")
		expect(requireIncident(captured).loss.incidentSnapshotTruncations).toBeGreaterThan(0)
		const incidentId = requireIncident(captured).incidentId

		const retained = getManualIncidents().find((i) => i.incidentId === incidentId)
		const persisted = JSON.parse(
			readFileSync(join(automaticIncidentDirectory(context(), incidentId), "incident.json"), "utf8"),
		) as { sealedEvidence?: { sources?: { inventory?: { entries?: unknown[] } } } }

		// The retained, the returned and the persisted snapshot AGREE.
		expect(captured.incident?.sealedEvidence?.sources.inventory?.entries.length).toBe(
			retained?.sealedEvidence?.sources.inventory?.entries.length,
		)
		const persistedEntries = persisted.sealedEvidence?.sources?.inventory?.entries
		expect(captured.incident?.sealedEvidence?.sources.inventory?.entries.length).toBe(persistedEntries?.length)
		// And the object respects the EFFECTIVE budget (ACT-CLINEMM-IEBC-01-C4:
		// the default per-incident bound is now 8 MiB — the resolved policy is
		// the authority, not the 2 MiB low-cap compatibility constant).
		const effectiveBound = getEffectiveIncidentBudgetPolicy().perIncidentBytes
		expect(automaticIncidentByteLength(requireIncident(captured))).toBeLessThanOrEqual(effectiveBound)
		expect(automaticIncidentByteLength(requireDefined(retained, "the retained incident"))).toBeLessThanOrEqual(
			effectiveBound,
		)
	})

	it("W5-GREEN — a truncated snapshot REPORTS the loss: it never claims durable completeness", async () => {
		seedOversizedEvidence()

		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		const incident = requireIncident(captured)
		// The truncation is explicit.
		expect(incident.loss.incidentSnapshotTruncations).toBeGreaterThan(0)
		expect(incident.loss.loss).toBe(true)
		// And the persisted artifact carries the SAME loss.
		const persisted = JSON.parse(
			readFileSync(join(automaticIncidentDirectory(context(), incident.incidentId), "incident.json"), "utf8"),
		) as { loss?: { incidentSnapshotTruncations?: number; loss?: boolean } }
		expect(persisted.loss?.incidentSnapshotTruncations).toBe(incident.loss.incidentSnapshotTruncations)
		expect(persisted.loss?.loss).toBe(true)
	})

	it("W5-GREEN — an ordinary capture is NOT truncated and is persisted whole", async () => {
		recordTurnStateWriterProvenance({
			capturedAt: Date.now(),
			writerId: "session-event-turn-complete-completed" as never,
			taskId: TASK_A,
			epoch: EPOCH_A,
			previous: { phase: "awaiting_followup" as never, seq: 1, anchorTs: 1 },
			requested: { phase: "resumable" as never, anchorTs: 2 },
			committed: { phase: "resumable" as never, seq: 2, anchorTs: 2 },
		})
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		expect(captured.stage).toBe("persisted")
		expect(captured.incident?.loss.incidentSnapshotTruncations).toBe(0)
	})
})

// ===========================================================================
// W5 — retention across the stores
// ===========================================================================
describe("W5 — retention bounds", () => {
	it("W5-GREEN — the manual store keeps its own bounded set of incidents", async () => {
		for (let i = 0; i < 6; i++) {
			await captureManualIncident({ operatorObservedTaskId: `${TASK_A}-${i}` })
		}
		expect(getManualIncidents().length).toBe(4)
	})

	it("W5-GREEN — the automatic store keeps its own bounded set of incidents", () => {
		for (let i = 0; i < 6; i++) {
			captureAutomaticIncident({
				identity: {
					sessionId: `session-${i}`,
					taskId: `${TASK_A}-${i}`,
					epoch: i,
					barrierId: `barrier-${i}`,
					coordinatorInstanceId: "UNOBSERVED",
					extensionHostInstanceId: "UNOBSERVED",
				},
				stage: "manual_operator_report",
				outcome: "operator_observed",
			})
		}
		expect(getAutomaticIncidents().length).toBe(4)
	})

	it("W5-GREEN — the manual and the automatic incidents keep DISTINCT identities", async () => {
		const manual = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const automatic = captureAutomaticIncident({
			identity: {
				sessionId: "session-automatic",
				taskId: TASK_A,
				epoch: EPOCH_A,
				barrierId: "barrier-automatic",
				coordinatorInstanceId: "UNOBSERVED",
				extensionHostInstanceId: "UNOBSERVED",
			},
			stage: "manual_operator_report",
			outcome: "operator_observed",
		})
		expect(manual.incident?.incidentId).not.toBe(automatic?.incidentId)
		// The manual report has NO authoritative epoch; the automatic one
		// has its own.
		expect(manual.incident?.identity.epoch).toBe("UNOBSERVED")
		expect(automatic?.identity.epoch).toBe(EPOCH_A)
	})
})

// ===========================================================================
// W1 — the trim CONSERVES the source projections
// ===========================================================================
describe("W1 — the trim conserves the source projections", () => {
	it("W1-GREEN — a trimmed source reports the counts, availability and loss it ACTUALLY has", async () => {
		seedOversizedEvidence()

		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const retained = getManualIncidents().find((i) => i.incidentId === requireIncident(captured).incidentId)
		const entries = retained?.sealedEvidence?.sources.inventory?.entries ?? []

		// The trim really happened.
		expect(retained?.loss.incidentSnapshotTruncations).toBeGreaterThan(0)
		expect(retained?.loss.loss).toBe(true)

		// EVERY trimmed source conserves its projections: the reported
		// selected count is the count of the records it RETAINS, and a
		// source that retains none is no longer reported as AVAILABLE.
		for (const entry of entries) {
			if (!entry.records) {
				continue
			}
			expect(entry.selectedRecordCount).toBe(entry.records.length)
			if (entry.selectedRecordCount === 0) {
				expect(entry.availability).not.toBe("AVAILABLE")
				expect(entry.reason).toBeDefined()
			}
			// A trimmed source reports its known loss.
			expect(entry.loss).toBe(true)
		}
	})

	it("W1-GREEN — an UNTRIMMED source keeps its own projections", async () => {
		await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const retained = getManualIncidents()[0]
		const entries = retained?.sealedEvidence?.sources.inventory?.entries ?? []
		for (const entry of entries) {
			expect(entry.selectedRecordCount).toBe(entry.records?.length ?? entry.selectedRecordCount)
		}
	})
})

// ===========================================================================
// W1 — the COMBINED manual/automatic retention contract
// ===========================================================================
describe("W1 — the combined retention contract", () => {
	it("W1-GREEN — the COMBINED retained set honours the documented FOUR-incident bound", async () => {
		// Two manual and two automatic incidents: the combined set is
		// at the bound.
		for (let i = 0; i < 2; i++) {
			await captureManualIncident({ operatorObservedTaskId: `${TASK_A}-manual-${i}` })
		}
		for (let i = 0; i < 2; i++) {
			captureAutomaticIncident({
				identity: {
					sessionId: `session-${i}`,
					taskId: `${TASK_A}-automatic-${i}`,
					epoch: i,
					barrierId: `barrier-${i}`,
					coordinatorInstanceId: "UNOBSERVED",
					extensionHostInstanceId: "UNOBSERVED",
				},
				stage: "manual_operator_report",
				outcome: "operator_observed",
			})
		}
		expect(getManualIncidents().length + getAutomaticIncidents().length).toBe(4)

		// ONE more incident, of EITHER kind, releases the OLDEST of the
		// COMBINED set. The bound is the documented FOUR, not four per
		// store.
		const before = [...getManualIncidents(), ...getAutomaticIncidents()]
		await captureManualIncident({ operatorObservedTaskId: `${TASK_A}-manual-extra` })
		const combined = getManualIncidents().length + getAutomaticIncidents().length
		expect(combined).toBe(4)

		// The OLDEST captured incident was the one released: it is no
		// longer retained, and every other one still is.
		const retainedIds = new Set([...getManualIncidents(), ...getAutomaticIncidents()].map((i) => i.incidentId))
		const oldest = before.reduce((a, b) => (a.openedAt <= b.openedAt ? a : b))
		expect(retainedIds.has(oldest.incidentId)).toBe(false)
		expect(retainedIds.size).toBe(4)
	})

	it("W1-GREEN — an automatic capture also honours the COMBINED bound", async () => {
		for (let i = 0; i < 4; i++) {
			await captureManualIncident({ operatorObservedTaskId: `${TASK_A}-manual-${i}` })
		}
		expect(getManualIncidents().length).toBe(4)
		captureAutomaticIncident({
			identity: {
				sessionId: "session-combined",
				taskId: TASK_A,
				epoch: EPOCH_A,
				barrierId: "barrier-combined",
				coordinatorInstanceId: "UNOBSERVED",
				extensionHostInstanceId: "UNOBSERVED",
			},
			stage: "manual_operator_report",
			outcome: "operator_observed",
		})
		// The automatic incident is retained, and the OLDEST manual
		// incident was released to honour the shared budget.
		expect(getAutomaticIncidents().length).toBe(1)
		expect(getManualIncidents().length).toBe(3)
	})
})

// ===========================================================================
// W5 — explicit deletion
// ===========================================================================
describe("W5 — explicit deletion", () => {
	it("W5-GREEN — the deletion removes the MEMORY stores, the ARTIFACTS and the INDEX", async () => {
		await captureManualIncident({ operatorObservedTaskId: TASK_A, persist: persistToDisk })
		captureAutomaticIncident({
			identity: {
				sessionId: "session-automatic",
				taskId: TASK_A,
				epoch: EPOCH_A,
				barrierId: "barrier-automatic",
				coordinatorInstanceId: "UNOBSERVED",
				extensionHostInstanceId: "UNOBSERVED",
			},
			stage: "manual_operator_report",
			outcome: "operator_observed",
		})
		expect(getManualIncidents().length).toBe(1)
		expect(getAutomaticIncidents().length).toBe(1)
		expect(existsSync(automaticIncidentsRoot(context()))).toBe(true)

		const outcome = await deleteAllRetainedIncidents(context())
		expect(outcome.releasedManualIncidents).toBe(1)
		expect(outcome.releasedAutomaticIncidents).toBe(1)

		// EVERY store is empty.
		expect(getManualIncidents()).toHaveLength(0)
		expect(getAutomaticIncidents()).toHaveLength(0)
		expect(existsSync(automaticIncidentsRoot(context()))).toBe(false)
	})

	it("W5-GREEN — after the deletion, NOTHING is restorable and NOTHING is exportable", async () => {
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A, persist: persistToDisk })
		const incidentId = requireIncident(captured).incidentId
		await deleteAllRetainedIncidents(context())

		const restored = await restoreAutomaticIncidents(context())
		expect(restored.incidents.map((i) => i.incidentId)).not.toContain(incidentId)

		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			requestedIncidentId: incidentId,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(false)
	})
})

// ===========================================================================
// W5 — the export is NON-DESTRUCTIVE
// ===========================================================================
describe("W5 — the export preserves the evidence", () => {
	it("W5-GREEN — exporting an incident does NOT delete it", async () => {
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A, persist: persistToDisk })
		const incidentId = requireIncident(captured).incidentId

		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			requestedIncidentId: incidentId,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(true)

		// The incident is still retained and still durable.
		expect(getManualIncidents().map((i) => i.incidentId)).toContain(incidentId)
		expect(existsSync(join(automaticIncidentDirectory(context(), incidentId), "incident.json"))).toBe(true)
	})
})
