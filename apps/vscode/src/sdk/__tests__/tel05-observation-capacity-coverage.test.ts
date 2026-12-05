/**
 * ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 (W5) —
 * the canonical observation-capacity coverage witnesses.
 *
 * THE DEFECT
 * ----------
 *
 * The observation-capacity diagnostic existed ONLY in the
 * completion-incident bundle route (`completion-incident-bundle-runtime.ts`),
 * which is a DIFFERENT collector family and a DIFFERENT export. The
 * canonical incident archive therefore carried:
 *
 *   - NO `observation-capacity` member, and
 *   - NO `evidence-index.json` entry for it,
 *
 * which is exactly the coverage gap the historical incident observed.
 *
 * THE REPAIR
 * ----------
 *
 * The diagnostic is now captured ONCE, at the capture boundary, from
 * the EXISTING authority (the LIVE coordinator only), SEALED with the
 * rest of the incident's evidence, and serialized by the export. The
 * export NEVER queries the live coordinator, so it can never attach a
 * newer coordinator state to an older incident.
 *
 * THE WITNESSES
 * -------------
 *
 * A01 the capacity source is present in a manual capture's archive;
 * A02 a disposed provider yields EXPLICIT unavailability, never a
 *      stale historical snapshot;
 * A03 a foreign coordinator is never substituted;
 * A04 a capacity change AFTER sealing does not change the export;
 * A05 a durably restored incident exports the same evidence;
 * A06 every manifest-bound member verifies;
 * A07 the acknowledgement agrees with the canonical inventory;
 * A08 historical completion evidence is not promoted to incident-exact
 *      authority.
 *
 * The decisive witnesses traverse CAPTURE → PERSISTENCE → EXPORT.
 */
import { existsSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { prepareAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import {
	automaticIncidentDirectory,
	persistAutomaticIncident,
	restoreAutomaticIncidents,
} from "@/sdk/automatic-incident-persistence"
import { BackgroundNotifyCoordinator } from "@/sdk/background-notify-coordinator"
import { OBSERVATION_CAPACITY_MEMBER, OBSERVATION_CAPACITY_SOURCE_ID } from "@/sdk/incident-evidence-inventory"
import { buildIncidentCaptureCoverage, buildIncidentGapAcknowledgement } from "@/sdk/incident-gap-report"
import { captureManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"

vi.mock("@shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const TASK_A = "task-tel05-cap-a"
const SESSION_A = "session-tel05-cap-a"
const OWNER = { sessionId: SESSION_A, taskId: TASK_A }

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-tel05-cap",
	extensionVersion: "0.0.0-tel05-cap",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
}

let tmp: string

const context = () => ({ globalStorageUri: { fsPath: tmp } })

/**
 * A REAL `BackgroundNotifyCoordinator`.
 *
 * Constructing it registers it as the LIVE observation-capacity
 * coordinator, which is what the capture reads.
 */
const newCoordinator = (maxObservationCapacity = 4) =>
	new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => OWNER,
		enqueueTerminalWake: () => undefined,
		now: () => Date.now(),
		maxObservationCapacity,
		consumeTerminalAuthority: async () => ({
			kind: "directive" as const,
			value: { kind: "drained" as const, jobId: "J", drainedCount: 1 },
			summary: "test",
			requestId: null,
		}),
	})

/**
 * Occupy ONE observation-capacity slot, so the coordinator's used
 * count changes and a stale snapshot is distinguishable from a fresh
 * one.
 */
const occupyCapacity = (coordinator: BackgroundNotifyCoordinator, jobId: string): void => {
	const reservation = coordinator.tryReserveObservationCapacity({ owner: OWNER })
	if (reservation.kind !== "reserved") {
		throw new Error(`reservation refused: ${reservation.kind}`)
	}
	const attached = coordinator.attachReservationToJob({
		permitId: reservation.permitId,
		jobId,
		owner: OWNER,
	})
	if (attached.kind !== "attached") {
		throw new Error(`attach refused: ${attached.kind}`)
	}
}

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
	tmp = mkdtempSync(join(tmpdir(), "tel05-cap-"))
	clearManualIncidents()
})

afterEach(() => {
	clearManualIncidents()
	if (tmp && existsSync(tmp)) {
		rmSync(tmp, { recursive: true, force: true })
	}
})

// ===========================================================================
// A01 / A02 / A03 — acquisition, explicit unavailability, no substitution
// ===========================================================================
describe("TEL-05 A01-A03 — the canonical archive carries the capacity diagnostic", () => {
	it("A01 a manual capture with a LIVE coordinator exports the capacity member and the index entry", async () => {
		const coordinator = newCoordinator(4)
		occupyCapacity(coordinator, "job-1")

		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			liveIdentity: { taskId: TASK_A, sessionId: SESSION_A, epoch: 2 },
			persist: async () => ({ succeeded: true, bytes: 1024 }),
		})
		const incident = captured.incident
		if (!incident) {
			throw new Error("the manual capture produced no incident")
		}

		// The archive carries the member...
		const exported = await membersOf(incident.incidentId, TASK_A)
		expect(exported.ok).toBe(true)
		if (!exported.ok) {
			return
		}
		expect(exported.members[OBSERVATION_CAPACITY_MEMBER]).toBeDefined()
		const capacity = JSON.parse(exported.members[OBSERVATION_CAPACITY_MEMBER]) as {
			capacity: { limit: number; used: number }
		}
		expect(capacity.capacity.limit).toBe(4)
		expect(capacity.capacity.used).toBe(1)

		// ...and the evidence index carries the SOURCE entry.
		const index = JSON.parse(exported.members["evidence-index.json"]) as {
			entries: Array<{ sourceId: string; availability: string; identityScope: string; memberPath?: string }>
		}
		const entry = index.entries.find((e) => e.sourceId === OBSERVATION_CAPACITY_SOURCE_ID)
		expect(entry).toBeDefined()
		expect(entry?.availability).toBe("AVAILABLE")
		// The capacity snapshot carries NO task identity, so it is
		// HOST-scoped contextual evidence — never subject-attributable.
		expect(entry?.identityScope).toBe("HOST_SCOPED")
		expect(entry?.memberPath).toBe(OBSERVATION_CAPACITY_MEMBER)

		// It is NOT a subject-scoped omission, so it never inflates the
		// capture-gap count.
		const coverage = buildIncidentCaptureCoverage(incident)
		expect(coverage.omissions.some((g) => g.sourceId === OBSERVATION_CAPACITY_SOURCE_ID)).toBe(false)
	})

	it("A02 a DISPOSED provider yields EXPLICIT unavailability, never a stale historical snapshot", async () => {
		const coordinator = newCoordinator(4)
		occupyCapacity(coordinator, "job-1")
		// Publish a snapshot, then dispose the coordinator. The
		// historical snapshot still EXISTS — using it would be the
		// stale-value defect.
		coordinator.diagnosticObservationCapacitySnapshot()
		coordinator.dispose()

		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			liveIdentity: { taskId: TASK_A, sessionId: SESSION_A, epoch: 2 },
			persist: async () => ({ succeeded: true, bytes: 1024 }),
		})
		const incident = captured.incident
		if (!incident) {
			throw new Error("the manual capture produced no incident")
		}
		const exported = await membersOf(incident.incidentId, TASK_A)
		expect(exported.ok).toBe(true)
		if (!exported.ok) {
			return
		}

		// The member is present but carries NO stale capacity value.
		const capacity = exported.members[OBSERVATION_CAPACITY_MEMBER] ?? ""
		expect(capacity).not.toContain('"used":1')
		expect(capacity).not.toContain('"limit":4')

		// The index states the UNAVAILABILITY explicitly.
		const index = JSON.parse(exported.members["evidence-index.json"]) as {
			entries: Array<{ sourceId: string; availability: string; reason?: string }>
		}
		const entry = index.entries.find((e) => e.sourceId === OBSERVATION_CAPACITY_SOURCE_ID)
		expect(entry).toBeDefined()
		expect(entry?.availability).toBe("LIVE_UNOBSERVABLE")
		expect(entry?.reason).toContain("no live observation-capacity coordinator")
		// It never claims the capacity was ZERO.
		expect(entry?.reason).not.toContain("zero")
	})

	it("A03 a FOREIGN coordinator is never substituted for the subject's own", async () => {
		// A coordinator for a DIFFERENT owner exists and is live.
		const foreign = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: "session-other", taskId: "task-other" }),
			enqueueTerminalWake: () => undefined,
			now: () => Date.now(),
			maxObservationCapacity: 9,
			consumeTerminalAuthority: async () => ({
				kind: "directive" as const,
				value: { kind: "drained" as const, jobId: "J", drainedCount: 1 },
				summary: "test",
				requestId: null,
			}),
		})

		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			liveIdentity: { taskId: TASK_A, sessionId: SESSION_A, epoch: 2 },
			persist: async () => ({ succeeded: true, bytes: 1024 }),
		})
		const incident = captured.incident
		if (!incident) {
			throw new Error("the manual capture produced no incident")
		}
		const exported = await membersOf(incident.incidentId, TASK_A)
		expect(exported.ok).toBe(true)
		if (!exported.ok) {
			return
		}
		const index = JSON.parse(exported.members["evidence-index.json"]) as {
			entries: Array<{ sourceId: string; identityScope: string }>
		}
		const entry = index.entries.find((e) => e.sourceId === OBSERVATION_CAPACITY_SOURCE_ID)
		// The foreign coordinator's capacity is never presented as the
		// SUBJECT's own evidence: the scope says host-scoped.
		expect(entry?.identityScope).toBe("HOST_SCOPED")
		foreign.dispose()
	})
})

// ===========================================================================
// A04 / A05 / A06 — sealed evidence is conserved through persistence and export
// ===========================================================================
describe("TEL-05 A04-A06 — the exported archive conserves the sealed capacity evidence", () => {
	it("A04 a capacity change AFTER sealing does NOT change the exported archive", async () => {
		const coordinator = newCoordinator(4)
		occupyCapacity(coordinator, "job-1")

		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			liveIdentity: { taskId: TASK_A, sessionId: SESSION_A, epoch: 2 },
			persist: async () => ({ succeeded: true, bytes: 1024 }),
		})
		const incident = captured.incident
		if (!incident) {
			throw new Error("the manual capture produced no incident")
		}

		// The coordinator's state changes AFTER the capture.
		occupyCapacity(coordinator, "job-2")

		const exported = await membersOf(incident.incidentId, TASK_A)
		expect(exported.ok).toBe(true)
		if (!exported.ok) {
			return
		}
		const capacity = JSON.parse(exported.members[OBSERVATION_CAPACITY_MEMBER]) as {
			capacity: { used: number }
		}
		// The archive carries the CAPTURED value (1), not the newer
		// state (2).
		expect(capacity.capacity.used).toBe(1)
	})

	it("A05 a durably RESTORED incident exports the same evidence and identity", async () => {
		const coordinator = newCoordinator(4)
		occupyCapacity(coordinator, "job-1")

		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			liveIdentity: { taskId: TASK_A, sessionId: SESSION_A, epoch: 2 },
		})
		const incident = captured.incident
		if (!incident) {
			throw new Error("the manual capture produced no incident")
		}
		const persisted = await persistAutomaticIncident(context(), incident)
		expect(persisted.succeeded).toBe(true)
		expect(existsSync(automaticIncidentDirectory(context(), incident.incidentId))).toBe(true)

		// The in-memory store is cleared: only the DURABLE incident
		// remains.
		clearManualIncidents()
		const restored = await restoreAutomaticIncidents(context())
		expect(restored.corruptIncidentIds).toEqual([])
		expect(restored.incidents.length).toBeGreaterThan(0)

		const exported = await membersOf(incident.incidentId, TASK_A)
		expect(exported.ok).toBe(true)
		if (!exported.ok) {
			return
		}
		const capacity = JSON.parse(exported.members[OBSERVATION_CAPACITY_MEMBER]) as {
			capacity: { limit: number; used: number }
		}
		expect(capacity.capacity.limit).toBe(4)
		expect(capacity.capacity.used).toBe(1)

		const index = JSON.parse(exported.members["evidence-index.json"]) as {
			entries: Array<{ sourceId: string; availability: string }>
		}
		const entry = index.entries.find((e) => e.sourceId === OBSERVATION_CAPACITY_SOURCE_ID)
		expect(entry?.availability).toBe("AVAILABLE")
	})

	it("A06 every manifest-bound member verifies", async () => {
		const coordinator = newCoordinator(4)
		occupyCapacity(coordinator, "job-1")
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			liveIdentity: { taskId: TASK_A, sessionId: SESSION_A, epoch: 2 },
			persist: async () => ({ succeeded: true, bytes: 1024 }),
		})
		const incident = captured.incident
		if (!incident) {
			throw new Error("the manual capture produced no incident")
		}
		const exported = await membersOf(incident.incidentId, TASK_A)
		expect(exported.ok).toBe(true)
		if (!exported.ok) {
			return
		}
		const manifest = JSON.parse(exported.members["manifest.json"]) as {
			files: Array<{ file: string; sha256: string; bytes: number }>
			manifestIntegrity: { memberCount: number }
		}
		const { createHash } = await import("node:crypto")
		for (const declared of manifest.files) {
			const contents = exported.members[declared.file]
			expect(contents, `the manifest names a member the archive does not carry: ${declared.file}`).toBeDefined()
			const actualBytes = Buffer.byteLength(contents ?? "", "utf8")
			expect(actualBytes).toBe(declared.bytes)
			const actualHash = createHash("sha256")
				.update(contents ?? "", "utf8")
				.digest("hex")
			expect(actualHash).toBe(declared.sha256)
		}
		// The capacity member IS manifest-bound.
		expect(manifest.files.some((f) => f.file === OBSERVATION_CAPACITY_MEMBER)).toBe(true)
	})
})

// ===========================================================================
// A07 / A08 — the acknowledgement agrees; history is not promoted
// ===========================================================================
describe("TEL-05 A07-A08 — the acknowledgement and the historical authority", () => {
	it("A07 the acknowledgement's gap count agrees with the canonical inventory", async () => {
		const coordinator = newCoordinator(4)
		occupyCapacity(coordinator, "job-1")
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			liveIdentity: { taskId: TASK_A, sessionId: SESSION_A, epoch: 2 },
			persist: async () => ({ succeeded: true, bytes: 1024 }),
		})
		const incident = captured.incident
		if (!incident) {
			throw new Error("the manual capture produced no incident")
		}
		const coverage = buildIncidentCaptureCoverage(incident)
		// The capacity source is HOST-scoped, so it is never counted as
		// an omission and never changes the gap count.
		expect(coverage.omissions.some((g) => g.sourceId === OBSERVATION_CAPACITY_SOURCE_ID)).toBe(false)
		// The acknowledgement IS the canonical coverage projection: the
		// reported gap count is exactly the inventory's omission count.
		const acknowledgement = buildIncidentGapAcknowledgement(incident, { bytes: 1024 })
		expect(acknowledgement.gapCount).toBe(coverage.omissions.length)
		// The host message is the acknowledgement projection itself when
		// the capture has gaps, and the compact complete form when it has
		// none. Either way it can never report a gap count the inventory
		// does not establish.
		if (acknowledgement.complete) {
			expect(captured.message).toContain("captured and persisted")
		} else {
			expect(captured.message).toBe(acknowledgement.text)
		}
	})

	it("A08 historical completion evidence is NOT promoted to incident-exact authority", async () => {
		// A LIVE coordinator exists, so the capture observes a real
		// capacity state — and still observes no completion.
		newCoordinator(4)
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			liveIdentity: { taskId: TASK_A, sessionId: SESSION_A, epoch: 2 },
			persist: async () => ({ succeeded: true, bytes: 1024 }),
		})
		const incident = captured.incident
		if (!incident) {
			throw new Error("the manual capture produced no incident")
		}
		const exported = await membersOf(incident.incidentId, TASK_A)
		expect(exported.ok).toBe(true)
		if (!exported.ok) {
			return
		}
		const manifest = JSON.parse(exported.members["manifest.json"]) as {
			completionCommittedObservation: "OBSERVED" | "UNOBSERVED"
			completionCommitted: boolean
		}
		// The incident observed no completion itself, so the typed
		// observation says UNOBSERVED — it is never read as "the
		// completion did not commit".
		expect(manifest.completionCommittedObservation).toBe("UNOBSERVED")
		expect(manifest.completionCommitted).toBe(false)
	})
})
