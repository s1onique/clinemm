/**
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 — W3 GREEN.
 *
 * The GREEN counterpart of the W1 R2 RED witnesses.
 *
 * It drives the REAL production seams:
 *
 *   - `captureManualIncident` (the capture + seal),
 *   - `persistAutomaticIncident` / `restoreAutomaticIncidents` (the durable
 *     bounded store),
 *   - `prepareAutomaticIncidentExport` (the operator selection + export), and
 *   - `resolveAutomaticIncidentForExport` (the in-memory selection).
 */

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	clearAutomaticIncidents,
	setAutomaticIncidentCaptureEnabled,
	setAutomaticIncidentCaptureMode,
} from "@/sdk/automatic-incident-capture"
import { prepareAutomaticIncidentExport, resolveAutomaticIncidentForExport } from "@/sdk/automatic-incident-export-runtime"
import {
	automaticIncidentDirectory,
	automaticIncidentsRoot,
	deleteAllAutomaticIncidents,
	persistAutomaticIncident,
	restoreAutomaticIncidents,
} from "@/sdk/automatic-incident-persistence"
import { captureManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const TASK_A = "task-frc-c01-w3-a"
const TASK_B = "task-frc-c01-w3-b"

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

const writeArtifact = (path: string, value: unknown): void => {
	writeFileSync(path, JSON.stringify(value, null, 2))
}

beforeEach(() => {
	tmp = mkdtempSync(join(tmpdir(), "frc-c01-w3-green-"))
	clearAutomaticIncidents()
	clearManualIncidents()
	setAutomaticIncidentCaptureEnabled(true)
	setAutomaticIncidentCaptureMode("minimal")
})

afterEach(() => {
	setAutomaticIncidentCaptureEnabled(false)
	clearAutomaticIncidents()
	clearManualIncidents()
	if (tmp && existsSync(tmp)) {
		rmSync(tmp, { recursive: true, force: true })
	}
})

// ===========================================================================
// W3 — an EXPLICIT incident id resolves EXACTLY that id, or it fails
// ===========================================================================
describe("W3 — explicit incident id resolution", () => {
	it("W3-GREEN — an explicit id that is not retained resolves to NOTHING (it never substitutes the active task's incident)", async () => {
		await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const resolved = resolveAutomaticIncidentForExport({
			activeTaskId: TASK_A,
			requestedIncidentId: "incident-that-does-not-exist",
		})
		expect(resolved).toBeUndefined()
	})

	it("W3-GREEN — an explicit id that exists only on DISK resolves to exactly that incident", async () => {
		const onDisk = await captureManualIncident({
			operatorObservedTaskId: TASK_B,
			persist: persistToDisk,
		})
		const diskId = onDisk.incident!.incidentId
		clearManualIncidents()
		// The active task's incident is retained in memory.
		await captureManualIncident({ operatorObservedTaskId: TASK_A })

		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			requestedIncidentId: diskId,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(true)
		expect(prepared.incident?.incidentId).toBe(diskId)
		expect(prepared.incident?.identity.taskId).toBe(TASK_B)
	})

	it("W3-GREEN — an explicit id that exists in BOTH memory and on disk resolves to that id", async () => {
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		const id = captured.incident!.incidentId
		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_B,
			requestedIncidentId: id,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(true)
		expect(prepared.incident?.incidentId).toBe(id)
	})
})

// ===========================================================================
// W3 — a TASK-SCOPED lookup excludes other tasks
// ===========================================================================
describe("W3 — task-scoped lookup", () => {
	it("W3-GREEN — a task-scoped export NEVER exports another task's persisted incident", async () => {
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
		// There is NO incident for TASK_A: the export FAILS rather
		// than presenting TASK_B's evidence.
		expect(prepared.ok).toBe(false)
		expect(prepared.incident?.incidentId).not.toBe(foreignId)
	})

	it("W3-GREEN — the task-scoped export returns the ACTIVE TASK's incident when one exists", async () => {
		const mine = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		const mineId = mine.incident!.incidentId
		await captureManualIncident({ operatorObservedTaskId: TASK_B, persist: persistToDisk })
		clearManualIncidents()

		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(true)
		expect(prepared.incident?.incidentId).toBe(mineId)
	})
})

// ===========================================================================
// W3 — the LATEST incident uses the CHRONOLOGICAL order
// ===========================================================================
describe("W3 — chronological latest selection", () => {
	it("W3-GREEN — the chronologically LATEST persisted incident wins, even when an older one has a higher revision", async () => {
		const older = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		const olderId = older.incident!.incidentId
		const newer = await captureManualIncident({
			operatorObservedTaskId: TASK_B,
			persist: persistToDisk,
		})
		const newerId = newer.incident!.incidentId
		clearManualIncidents()

		// The OLD incident is revised many times: its revision is high
		// but its capture time is early.
		const indexPath = join(automaticIncidentsRoot(context()), "index.json")
		const index = JSON.parse(readFileSync(indexPath, "utf8")) as {
			entries: Array<{ incidentId: string; revision: number; openedAt: string; updatedAt: string }>
		}
		for (const entry of index.entries) {
			if (entry.incidentId === olderId) {
				entry.revision = 99
				entry.openedAt = "2020-01-01T00:00:00.000Z"
				entry.updatedAt = "2020-01-01T00:00:00.000Z"
			}
			if (entry.incidentId === newerId) {
				entry.revision = 1
				entry.openedAt = "2030-01-01T00:00:00.000Z"
				entry.updatedAt = "2030-01-01T00:00:00.000Z"
			}
		}
		writeArtifact(indexPath, index)

		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: undefined,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(true)
		expect(prepared.incident?.incidentId).toBe(newerId)
	})
})

// ===========================================================================
// W3 — a DELETED incident does not resolve to another incident
// ===========================================================================
describe("W3 — deleted and altered artifacts", () => {
	it("W3-GREEN — a DELETED incident id does not resolve to a DIFFERENT incident", async () => {
		const deleted = await captureManualIncident({
			operatorObservedTaskId: TASK_B,
			persist: persistToDisk,
		})
		const deletedId = deleted.incident!.incidentId
		clearManualIncidents()
		await deleteAllAutomaticIncidents(context())

		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			requestedIncidentId: deletedId,
			buildIdentity: BUILD_IDENTITY,
		})
		// The requested incident is GONE: the export fails rather
		// than exporting some other incident.
		expect(prepared.ok).toBe(false)
		expect(prepared.incident?.incidentId).not.toBe(deletedId)
	})

	it("W3-GREEN — an artifact whose identity CONTRADICTS the durable index is reported as CORRUPT, not restored", async () => {
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_B,
			persist: persistToDisk,
		})
		const id = captured.incident!.incidentId
		clearManualIncidents()

		// The artifact is ALTERED after the fact: it now claims a
		// different task than the durable index recorded.
		const path = join(automaticIncidentDirectory(context(), id), "incident.json")
		const artifact = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>
		const identity = artifact.identity as Record<string, unknown>
		identity.taskId = TASK_A
		writeArtifact(path, artifact)

		const restored = await restoreAutomaticIncidents(context())
		expect(restored.incidents.map((i) => i.incidentId)).not.toContain(id)
		expect(restored.corruptIncidentIds).toContain(id)
	})

	it("W3-GREEN — an UNRELATED artifact is reported as CORRUPT, not restored", async () => {
		const dir = automaticIncidentDirectory(context(), "not-an-incident")
		mkdirSync(dir, { recursive: true })
		writeArtifact(join(dir, "incident.json"), {
			incidentId: "not-an-incident",
			observations: [{ stage: "completion_held" }],
		})

		const restored = await restoreAutomaticIncidents(context())
		expect(restored.incidents.map((i) => i.incidentId)).not.toContain("not-an-incident")
		expect(restored.corruptIncidentIds).toContain("not-an-incident")
	})
})
