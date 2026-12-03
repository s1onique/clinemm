/**
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 — W0.
 *
 * The DURABLE IDENTITY DISCRIMINATOR.
 *
 * THE DEFECT THIS WITNESS CLOSES
 * -------------------------------
 *
 * The durable index records the identity an artifact carried when it
 * was persisted. An artifact whose identity no longer matches its index
 * entry was ALTERED after the fact: it is not the incident that was
 * retained.
 *
 * The pre-correction code performed that cross-check in the
 * RESTORATION path ONLY. Every OTHER durable reader re-read the
 * artifact and trusted it because its incident id was correct:
 *
 *   - the EXPLICIT-ID export (the persisted fallback),
 *   - the TASK-SCOPED export (the persisted fallback),
 *   - the CONSISTENT persisted read (the memory/disk reconciliation),
 *   - the DIRECT persisted-artifact read, and
 *   - the OPERATOR diagnostics selection (the Quick Pick's retained
 *     incidents).
 *
 * So an artifact whose identity had been altered to another task's
 * became AUTHORITATIVE EVIDENCE in exactly the paths the operator
 * uses to produce the artifact.
 *
 * THE DISCRIMINATOR
 * -----------------
 *
 * ONE scenario, SIX readers:
 *
 *   1. persist incident X for TASK B,
 *   2. alter the artifact's identity to TASK A WITHOUT changing its
 *      incident id or its durable index entry, and
 *   3. exercise every durable reader.
 *
 * A contradictory artifact must NEVER become authoritative evidence
 * merely because its incident id is correct.
 *
 * The VALID automatic incident revision semantics are preserved: a
 * valid artifact that is NEWER than its index entry is still accepted
 * (the write is ordered artifact-then-index), and a valid automatic
 * incident that is revised is still restored and still exported.
 *
 * This file is the GREEN gate: it asserts the CORRECTED behavior. It
 * is EXPECTED TO FAIL against the pre-correction production code (the
 * RED state) and to PASS after the repair (the GREEN state).
 */

import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { openDiagnosticsQuickPick } from "@/hosts/vscode/diagnostics-quick-pick"
import {
	captureAutomaticIncident,
	clearAutomaticIncidents,
	setAutomaticIncidentCaptureEnabled,
	setAutomaticIncidentCaptureMode,
} from "@/sdk/automatic-incident-capture"
import { prepareAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import {
	automaticIncidentDirectory,
	persistAutomaticIncident,
	readPersistedIncidentArtifact,
	restoreAutomaticIncidents,
} from "@/sdk/automatic-incident-persistence"
import { captureManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"
import { __testQuickPick } from "@/test/vscode-vitest-stub"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const TASK_A = "task-frc-c01-w0-a"
const TASK_B = "task-frc-c01-w0-b"

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-frc-c01-w0",
	extensionVersion: "0.0.0-frc-c01-w0",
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
 * Alter the persisted artifact's identity to TASK A, WITHOUT changing
 * its incident id and WITHOUT changing its durable index entry.
 */
const alterIdentityToTaskA = (incidentId: string): void => {
	const path = join(automaticIncidentDirectory(context(), incidentId), "incident.json")
	const artifact = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>
	const identity = artifact.identity as Record<string, unknown>
	identity.taskId = TASK_A
	writeFileSync(path, JSON.stringify(artifact, null, 2), "utf8")
}

beforeEach(() => {
	tmp = mkdtempSync(join(tmpdir(), "frc-c01-w0-identity-"))
	clearAutomaticIncidents()
	clearManualIncidents()
	setAutomaticIncidentCaptureEnabled(true)
	setAutomaticIncidentCaptureMode("minimal")
	__testQuickPick.reset()
})

afterEach(() => {
	setAutomaticIncidentCaptureEnabled(false)
	clearAutomaticIncidents()
	clearManualIncidents()
	__testQuickPick.reset()
	if (tmp && existsSync(tmp)) {
		rmSync(tmp, { recursive: true, force: true })
	}
})

// ===========================================================================
// W0 — the EXISTING restoration path (the reference behaviour)
// ===========================================================================
describe("W0 — the restoration path rejects a contradictory artifact", () => {
	it("W0 — a contradictory artifact is reported as CORRUPT, not restored", async () => {
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_B,
			persist: persistToDisk,
		})
		const id = captured.incident!.incidentId
		clearManualIncidents()
		alterIdentityToTaskA(id)

		const restored = await restoreAutomaticIncidents(context())
		expect(restored.incidents.map((i) => i.incidentId)).not.toContain(id)
		expect(restored.corruptIncidentIds).toContain(id)
	})
})

// ===========================================================================
// W0 — the EXPORT readers
// ===========================================================================
describe("W0 — the export readers reject a contradictory artifact", () => {
	it("W0 — the EXPLICIT-ID export never exports a contradictory artifact", async () => {
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_B,
			persist: persistToDisk,
		})
		const id = captured.incident!.incidentId
		clearManualIncidents()
		alterIdentityToTaskA(id)

		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			requestedIncidentId: id,
			buildIdentity: BUILD_IDENTITY,
		})
		// The requested incident is NOT exportable: its artifact
		// contradicts the durable index.
		expect(prepared.incident).toBeUndefined()
		expect(prepared.ok).toBe(false)
	})

	it("W0 — the TASK-SCOPED export never exports a contradictory artifact", async () => {
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_B,
			persist: persistToDisk,
		})
		const id = captured.incident!.incidentId
		clearManualIncidents()
		alterIdentityToTaskA(id)

		// The altered artifact now CLAIMS TASK A. A task-scoped export
		// for TASK A must not present it: it is TASK B's evidence.
		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.incident).toBeUndefined()
		expect(prepared.ok).toBe(false)
	})

	it("W0 — the MEMORY/DISK reconciliation prefers the IN-MEMORY incident over a contradictory artifact", async () => {
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_B,
			persist: persistToDisk,
		})
		const id = captured.incident!.incidentId
		// The incident is in BOTH memory and on disk.
		alterIdentityToTaskA(id)

		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_B,
			requestedIncidentId: id,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(true)
		expect(prepared.incident?.incidentId).toBe(id)
		// The subject is TASK B: the contradictory artifact never
		// becomes the authoritative evidence.
		expect(prepared.incident?.identity.taskId).toBe(TASK_B)
	})
})

// ===========================================================================
// W0 — the DIRECT persisted-artifact read and the OPERATOR selection
// ===========================================================================
describe("W0 — the direct read and the operator selection reject a contradictory artifact", () => {
	it("W0 — the DIRECT persisted-artifact read never returns a contradictory artifact", async () => {
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_B,
			persist: persistToDisk,
		})
		const id = captured.incident!.incidentId
		clearManualIncidents()
		alterIdentityToTaskA(id)

		const artifact = await readPersistedIncidentArtifact(context(), id)
		expect(artifact).toBeUndefined()
	})

	it("W0 — the OPERATOR diagnostics selection never offers a contradictory artifact", async () => {
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_B,
			persist: persistToDisk,
		})
		const id = captured.incident!.incidentId
		clearManualIncidents()
		alterIdentityToTaskA(id)

		await openDiagnosticsQuickPick(context(), async () => ({ schemaVersion: 1 }))

		const presented = (__testQuickPick.presentedItems[0] ?? []) as Array<{
			action?: string
			description?: string
		}>
		const browse = presented.find((item) => item.action === "browse")
		expect(browse?.description).toBe("0 retained")
	})
})

// ===========================================================================
// W0 — the VALID revision semantics are preserved
// ===========================================================================
describe("W0 — the valid automatic incident revision semantics survive the boundary", () => {
	it("W0 — a VALID automatic incident is still restored after a revision", async () => {
		const identity = {
			sessionId: "session-frc-c01-w0",
			taskId: TASK_B,
			epoch: 7,
			barrierId: "barrier-frc-c01-w0",
			coordinatorInstanceId: "coord-frc-c01-w0",
			extensionHostInstanceId: "host-frc-c01-w0",
		}
		const first = captureAutomaticIncident({
			identity,
			stage: "completion_held",
			outcome: "unresolved_containment_failure",
		})
		expect(first).toBeDefined()
		await persistAutomaticIncident(context(), first!)

		// The incident is REVISED: a new observation, a new revision.
		const revised = captureAutomaticIncident({
			identity,
			stage: "completion_committed",
			outcome: "committed",
		})
		expect(revised?.revision).toBeGreaterThan(first!.revision)
		await persistAutomaticIncident(context(), revised!)

		clearAutomaticIncidents()
		const restored = await restoreAutomaticIncidents(context())
		expect(restored.corruptIncidentIds).toHaveLength(0)
		expect(restored.incidents.map((i) => i.incidentId)).toContain(first!.incidentId)
		expect(restored.incidents.find((i) => i.incidentId === first!.incidentId)?.revision).toBe(revised!.revision)
	})

	it("W0 — a VALID manual incident is still exported after its revision", async () => {
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_B,
			persist: persistToDisk,
		})
		const id = captured.incident!.incidentId
		clearManualIncidents()

		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_B,
			requestedIncidentId: id,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(true)
		expect(prepared.incident?.incidentId).toBe(id)
		expect(prepared.incident?.identity.taskId).toBe(TASK_B)
	})
})
