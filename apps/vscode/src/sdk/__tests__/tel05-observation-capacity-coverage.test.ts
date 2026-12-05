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
import {
	captureAutomaticIncident,
	clearAutomaticIncidents,
	setAutomaticIncidentCaptureEnabled,
} from "@/sdk/automatic-incident-capture"
import { prepareAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import {
	automaticIncidentDirectory,
	persistAutomaticIncident,
	restoreAutomaticIncidents,
} from "@/sdk/automatic-incident-persistence"
import { BackgroundNotifyCoordinator } from "@/sdk/background-notify-coordinator"
import {
	captureContinuationCardinalityAuthorityRecord,
	clearContinuationCardinalityAuthorityCapture,
	setContinuationCardinalityAuthorityCaptureEnabled,
} from "@/sdk/continuation-cardinality-authority"
import { OBSERVATION_CAPACITY_MEMBER, OBSERVATION_CAPACITY_SOURCE_ID } from "@/sdk/incident-evidence-inventory"
import { buildIncidentCaptureCoverage, buildIncidentGapAcknowledgement } from "@/sdk/incident-gap-report"
import { adoptManualIncident, captureManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"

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
		// ACT-CLINEMM-TEL-05-CORRECTION-01: the wake seam carries a
		// TYPED outcome. The stub returns the fail-closed
		// `session_gone` outcome: these witnesses never enqueue a
		// terminal wake, and a stub that reported `undefined` was no
		// longer a member of the contract.
		enqueueTerminalWake: async () => ({ kind: "session_gone" as const }),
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

/**
 * The archive states the observation-capacity fact in FOUR places: the
 * member's CONTENT, the evidence-index ENTRY, the manifest's
 * SOURCE-AVAILABILITY entry and the REPORTED RECORD COUNT.
 *
 * A reader may take any one of them as authoritative, so they must not
 * disagree. This helper extracts all four so a witness can assert their
 * SEMANTIC agreement — not merely that the manifest's byte size and
 * SHA-256 match the member.
 */
type CapacityArchiveAgreement = {
	readonly memberRecords: number
	readonly indexAvailability: string | undefined
	readonly indexRecordCount: number | undefined
	readonly indexSelectedRecordCount: number | undefined
	readonly indexMemberPath: string | undefined
	readonly indexReason: string | undefined
	readonly manifestStatus: string | undefined
	readonly manifestRecordCount: number | undefined
	readonly manifestReason: string | undefined
}

const capacityAgreementOf = (members: Record<string, string>): CapacityArchiveAgreement => {
	const index = JSON.parse(members["evidence-index.json"]) as {
		entries: Array<{
			sourceId: string
			availability: string
			recordCount: number
			selectedRecordCount: number
			memberPath?: string
			reason?: string
		}>
	}
	const manifest = JSON.parse(members["manifest.json"]) as {
		sources: Array<{ file: string; status: string; recordCount?: number; availabilityReason?: string }>
	}
	const indexEntry = index.entries.find((e) => e.sourceId === OBSERVATION_CAPACITY_SOURCE_ID)
	const manifestEntry = manifest.sources.find((s) => s.file === OBSERVATION_CAPACITY_MEMBER)
	const memberText = (members[OBSERVATION_CAPACITY_MEMBER] ?? "").trim()
	return {
		memberRecords: memberText.length === 0 ? 0 : memberText.split("\n").length,
		indexAvailability: indexEntry?.availability,
		indexRecordCount: indexEntry?.recordCount,
		indexSelectedRecordCount: indexEntry?.selectedRecordCount,
		indexMemberPath: indexEntry?.memberPath,
		indexReason: indexEntry?.reason,
		manifestStatus: manifestEntry?.status,
		manifestRecordCount: manifestEntry?.recordCount,
		manifestReason: manifestEntry?.availabilityReason,
	}
}

/**
 * Assert that the archive's four statements of the capacity fact AGREE.
 *
 * The member's CONTENT is the fact: the capacity was observed, or it
 * was not. The index and the manifest must state the same thing, and
 * the reported record count must be the same count in every place.
 */
const expectCapacityAgreement = (members: Record<string, string>): CapacityArchiveAgreement => {
	const agreement = capacityAgreementOf(members)
	const memberPresent = agreement.memberRecords > 0
	// The index states the same fact as the member's content.
	expect(agreement.indexAvailability === "AVAILABLE", "the index entry must agree with the member content").toBe(memberPresent)
	// The manifest states the same fact as the member's content.
	expect(agreement.manifestStatus === "available", "the manifest source entry must agree with the member content").toBe(
		memberPresent,
	)
	// The REPORTED RECORD COUNT is the same count everywhere.
	expect(agreement.manifestRecordCount).toBe(agreement.memberRecords)
	expect(agreement.indexSelectedRecordCount).toBe(agreement.memberRecords)
	expect(agreement.indexRecordCount).toBe(agreement.memberRecords)
	// The index names the member the manifest names.
	expect(agreement.indexMemberPath).toBe(OBSERVATION_CAPACITY_MEMBER)
	return agreement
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
	// ACT-CLINEMM-TEL-05-CORRECTION-01: the completion-commitment
	// evidence A08 seeds is armed for the duration of THAT witness
	// only. Leaving it armed would change the canonical inventory of
	// every later test, so the seam is restored exactly as it was.
	clearContinuationCardinalityAuthorityCapture()
	setContinuationCardinalityAuthorityCaptureEnabled(false)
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

		// ACT-CLINEMM-TEL-05-CORRECTION-01 (P0): the member's CONTENT, the
		// evidence-index ENTRY, the manifest's SOURCE-AVAILABILITY entry and
		// the REPORTED RECORD COUNT must AGREE.
		//
		// The pre-correction exporter derived the manifest's availability
		// from the incident's TOP-LEVEL capacity fields, while the manual
		// route carries the capacity exclusively INSIDE the authoritative
		// seal. The manifest therefore reported an UNAVAILABLE, zero-record
		// member for an archive whose member carried the snapshot and whose
		// index reported it AVAILABLE with one record.
		const agreement = expectCapacityAgreement(exported.members)
		expect(agreement.memberRecords).toBe(1)
		expect(agreement.manifestRecordCount).toBe(1)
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

		// ACT-CLINEMM-TEL-05-CORRECTION-01 (P0): the UNAVAILABLE case must
		// AGREE as well. The manifest may not report an available member
		// for an empty member, and the reported record count must be zero
		// in every place.
		const agreement = expectCapacityAgreement(exported.members)
		expect(agreement.memberRecords).toBe(0)
		expect(agreement.manifestStatus).toBe("unavailable")
		expect(agreement.manifestRecordCount).toBe(0)
	})

	it("A03 the captured capacity carries the LIVE COORDINATOR's own values and provenance", async () => {
		// ACT-CLINEMM-TEL-05-CORRECTION-01 (P1): A03 asserts the ACTUAL
		// captured values and the PROVENANCE of the capture, not only the
		// HOST_SCOPED label.
		//
		// THE COORDINATOR AUTHORITY
		// ------------------------
		//
		// `liveObservationCapacityCoordinator` is a SINGLE module-level
		// slot: it is set when a coordinator is constructed and cleared
		// when that coordinator is disposed (and only then). There is
		// therefore exactly ONE authoritative live coordinator reference
		// at any moment, by construction — not an aggregate over several
		// coordinators. A coordinator constructed later REPLACES the
		// registered one.
		//
		// The captured capacity is therefore THE HOST's single live
		// coordinator's own state. It is never attributed to a task: it
		// carries no task identity, so the archive states host-scoped
		// provenance and never claims a task-specific capacity.
		const foreign = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: "session-other", taskId: "task-other" }),
			enqueueTerminalWake: async () => ({ kind: "session_gone" as const }),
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
		// The member carries the ACTUAL captured values of the live
		// coordinator: its own limit, and its own occupancy.
		const capacity = JSON.parse(exported.members[OBSERVATION_CAPACITY_MEMBER]) as {
			capacity: { limit: number; used: number }
		}
		expect(capacity.capacity.limit).toBe(9)
		expect(capacity.capacity.used).toBe(0)

		const index = JSON.parse(exported.members["evidence-index.json"]) as {
			entries: Array<{ sourceId: string; identityScope: string; reason?: string }>
		}
		const entry = index.entries.find((e) => e.sourceId === OBSERVATION_CAPACITY_SOURCE_ID)
		// The coordinator's capacity is never presented as the SUBJECT's
		// own evidence: the scope says host-scoped.
		expect(entry?.identityScope).toBe("HOST_SCOPED")
		// The PROVENANCE is stated: the values are the LIVE
		// COORDINATOR'S OWN counts.
		expect(entry?.reason).toContain("live observation-capacity coordinator")
		// It is NEVER described as a host-wide AGGREGATE: no aggregation
		// across coordinators is implemented, so the archive must not
		// claim one.
		expect(entry?.reason).not.toContain("runtime-wide")

		// THE SINGLE LIVE IDENTITY, DISCRIMINATED.
		//
		// `liveObservationCapacityCoordinator` is ONE module-level
		// registration slot. The questions this must answer are:
		//
		//   (a) is a coordinator's capacity ever an AGGREGATE over
		//       several coordinators? NO: the slot holds ONE
		//       coordinator, and a newly constructed coordinator
		//       REPLACES the registration rather than joining it;
		//   (b) does disposing a SUPERSEDED coordinator unregister the
		//       live one? NO: `dispose()` clears the slot only when the
		//       disposed coordinator IS the registered one.
		//
		// Both are witnessed here against the live slot, so the proof is
		// behavioural rather than a claim about the source.
		const superseded = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: "session-superseded", taskId: "task-superseded" }),
			enqueueTerminalWake: async () => ({ kind: "session_gone" as const }),
			now: () => Date.now(),
			maxObservationCapacity: 5,
			consumeTerminalAuthority: async () => ({
				kind: "directive" as const,
				value: { kind: "drained" as const, jobId: "J", drainedCount: 1 },
				summary: "test",
				requestId: null,
			}),
		})
		// The NEW coordinator REPLACES the registration. Its own limit
		// (5) is now the authoritative one; the replaced one (9) is not
		// aggregated with it.
		const afterReplace = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			liveIdentity: { taskId: TASK_A, sessionId: SESSION_A, epoch: 2 },
			persist: async () => ({ succeeded: true, bytes: 1024 }),
		})
		const replacedIncident = afterReplace.incident
		if (!replacedIncident) {
			throw new Error("the manual capture produced no incident")
		}
		const replacedExport = await membersOf(replacedIncident.incidentId, TASK_A)
		expect(replacedExport.ok).toBe(true)
		if (!replacedExport.ok) {
			return
		}
		const replacedCapacity = JSON.parse(replacedExport.members[OBSERVATION_CAPACITY_MEMBER]) as {
			capacity: { limit: number }
		}
		// The captured limit is the REGISTERED coordinator's own limit —
		// never a sum or a maximum over coordinators.
		expect(replacedCapacity.capacity.limit).toBe(5)

		// Disposing the SUPERSEDED coordinator does NOT unregister the
		// live one: the live coordinator's state is still observable.
		foreign.dispose()
		const afterSupersededDispose = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			liveIdentity: { taskId: TASK_A, sessionId: SESSION_A, epoch: 2 },
			persist: async () => ({ succeeded: true, bytes: 1024 }),
		})
		const liveIncident = afterSupersededDispose.incident
		if (!liveIncident) {
			throw new Error("the manual capture produced no incident")
		}
		const liveExport = await membersOf(liveIncident.incidentId, TASK_A)
		expect(liveExport.ok).toBe(true)
		if (!liveExport.ok) {
			return
		}
		const liveCapacity = JSON.parse(liveExport.members[OBSERVATION_CAPACITY_MEMBER]) as {
			capacity: { limit: number }
		}
		expect(liveCapacity.capacity.limit).toBe(5)

		// Once the REGISTERED coordinator is disposed, the accessor
		// yields EXPLICIT unavailability: the exported incident's
		// diagnostic is never reconstructed from a disposed coordinator
		// and never from a historical snapshot.
		superseded.dispose()
		const afterDispose = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			liveIdentity: { taskId: TASK_A, sessionId: SESSION_A, epoch: 2 },
			persist: async () => ({ succeeded: true, bytes: 1024 }),
		})
		const afterIncident = afterDispose.incident
		if (!afterIncident) {
			throw new Error("the manual capture produced no incident")
		}
		const afterExport = await membersOf(afterIncident.incidentId, TASK_A)
		expect(afterExport.ok).toBe(true)
		if (!afterExport.ok) {
			return
		}
		const afterIndex = JSON.parse(afterExport.members["evidence-index.json"]) as {
			entries: Array<{ sourceId: string; availability: string; reason?: string }>
		}
		const afterEntry = afterIndex.entries.find((e) => e.sourceId === OBSERVATION_CAPACITY_SOURCE_ID)
		expect(afterEntry?.availability).toBe("LIVE_UNOBSERVABLE")
		expect(afterEntry?.reason).toContain("no live observation-capacity coordinator")
		// The NO-HISTORICAL-FALLBACK rule holds: the earlier live
		// coordinator's values are not resurrected.
		expect(afterExport.members[OBSERVATION_CAPACITY_MEMBER] ?? "").not.toContain('"limit":9')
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

		// ACT-CLINEMM-TEL-05-CORRECTION-01 (P0): the manifest's INTEGRITY
		// contract is NECESSARY but NOT SUFFICIENT.
		//
		// Byte size and SHA-256 prove that the member was not corrupted
		// in transit. They say NOTHING about whether the member's
		// CONTENT agrees with the availability the manifest REPORTS for
		// it. The archive must ALSO be semantically consistent, so the
		// capacity member's content, the evidence-index entry and the
		// manifest's source-availability entry state the SAME fact.
		const agreement = expectCapacityAgreement(exported.members)
		expect(agreement.memberRecords).toBe(1)
		expect(agreement.manifestRecordCount).toBe(1)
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

		// ACT-CLINEMM-TEL-05-CORRECTION-01 (P1): A08 carries REAL
		// HISTORICAL COMMITTED-COMPLETION EVIDENCE.
		//
		// The predecessor's A08 asserted only the NEGATIVE (the
		// incident-exact completion is UNOBSERVED). That proves the
		// archive does not promote a task-scoped fact, but it does not
		// prove the archive actually RETAINS such a fact — an archive
		// that dropped the historical evidence entirely would pass the
		// same assertion.
		//
		// So the historical evidence is seeded through the REAL
		// production seam: the continuation-cardinality authority
		// records the `task_completion_committed` stage for THIS task
		// and session, exactly as the completion authority does.
		setContinuationCardinalityAuthorityCaptureEnabled(true)
		captureContinuationCardinalityAuthorityRecord({
			stage: "task_completion_committed",
			origin: "explicit_user",
			sessionId: SESSION_A,
			taskId: TASK_A,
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
		const manifest = JSON.parse(exported.members["manifest.json"]) as {
			completionCommittedObservation: "OBSERVED" | "UNOBSERVED"
			completionCommitted: boolean
		}
		// The incident observed no completion itself, so the typed
		// observation says UNOBSERVED — it is never read as "the
		// completion did not commit".
		expect(manifest.completionCommittedObservation).toBe("UNOBSERVED")
		expect(manifest.completionCommitted).toBe(false)

		// AND the archive DOES retain the REAL historical evidence: the
		// task-scoped completion commitment is present, with its source
		// named, and stated at its OWN (task-scoped) scope.
		const summary = JSON.parse(exported.members["summary.json"]) as {
			historicalTaskEvidence?: {
				scope: string
				completionCommitmentObserved: boolean
				completionCommitmentSourceId?: string
			}
			observed: string[]
		}
		expect(summary.historicalTaskEvidence?.scope).toBe("TASK_SCOPED")
		expect(summary.historicalTaskEvidence?.completionCommitmentObserved).toBe(true)
		expect(summary.historicalTaskEvidence?.completionCommitmentSourceId).toBe("continuation_cardinality_authority")
		expect(
			summary.observed.some(
				(line) => line.includes("Historical task-scoped evidence") && line.includes("completion commitment was observed"),
			),
		).toBe(true)
	})

	// =====================================================================
	// A09 / A10 — the OTHER ROUTE, and the historical pre-acquisition case
	// =====================================================================
	it("A09 the AUTOMATIC capture route agrees across member, index and manifest", async () => {
		// ACT-CLINEMM-TEL-05-CORRECTION-01 (P0): the AUTOMATIC route
		// carries the captured capacity ON the incident (it is
		// deliberately not sealed). The availability must still be
		// derived from the RESOLVED INVENTORY, so the three statements
		// agree here exactly as they do on the manual route.
		const coordinator = newCoordinator(4)
		occupyCapacity(coordinator, "job-1")
		setAutomaticIncidentCaptureEnabled(true)
		try {
			const incident = captureAutomaticIncident({
				identity: {
					sessionId: SESSION_A,
					taskId: TASK_A,
					epoch: 2,
					barrierId: "barrier-tel05-auto",
					coordinatorInstanceId: "coord-tel05-auto",
					extensionHostInstanceId: "host-tel05-auto",
				},
				stage: "completion_held",
				outcome: "unresolved_containment_failure",
			})
			expect(incident).toBeDefined()
			if (!incident) {
				return
			}
			// ACT-CLINEMM-TEL-05-CORRECTION-01 (P1): the CAPTURE-TIME
			// evidence stays IMMUTABLE during a later export. The
			// coordinator's state changes AFTER the incident was
			// captured, and the export still carries the captured copy.
			occupyCapacity(coordinator, "job-2")
			const exported = await membersOf(incident.incidentId, TASK_A)
			expect(exported.ok).toBe(true)
			if (!exported.ok) {
				return
			}
			// The member carries the CAPTURED capacity (used 1), never the
			// coordinator's later state (used 2).
			const capacity = JSON.parse(exported.members[OBSERVATION_CAPACITY_MEMBER]) as {
				capacity: { limit: number; used: number }
			}
			expect(capacity.capacity.limit).toBe(4)
			expect(capacity.capacity.used).toBe(1)
			// The three statements AGREE.
			const agreement = expectCapacityAgreement(exported.members)
			expect(agreement.memberRecords).toBe(1)
			expect(agreement.manifestRecordCount).toBe(1)
		} finally {
			setAutomaticIncidentCaptureEnabled(false)
			clearAutomaticIncidents()
		}
	})

	it("A10 a HISTORICAL incident predating the capacity acquisition reports NOT CAPTURED, never an absent coordinator", async () => {
		// ACT-CLINEMM-TEL-05-CORRECTION-01 (P0): a HISTORICAL incident
		// that predates the canonical capacity acquisition never had the
		// diagnostic acquired for it.
		//
		// The archive must say the diagnostic was NOT CAPTURED. It must
		// NOT claim that the coordinator was ABSENT when the historical
		// incident was captured: nothing observed that, and the
		// coordinator may well have been alive.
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
		// The LEGACY shape: a seal that carries the per-source member
		// statuses but NO complete canonical inventory — exactly what the
		// predecessor produced, and exactly what an incident captured
		// before the capacity acquisition carries.
		const sealed = incident.sealedEvidence
		if (!sealed) {
			throw new Error("the manual capture produced no seal")
		}
		const legacyIncident = {
			...incident,
			sealedEvidence: {
				...sealed,
				sources: {
					...sealed.sources,
					inventory: undefined,
					members: sealed.sources.members?.slice(0, 3),
				},
			},
		}
		adoptManualIncident(legacyIncident)

		const exported = await membersOf(incident.incidentId, TASK_A)
		expect(exported.ok).toBe(true)
		if (!exported.ok) {
			return
		}
		const index = JSON.parse(exported.members["evidence-index.json"]) as {
			entries: Array<{ sourceId: string; availability: string; reason?: string }>
		}
		const entry = index.entries.find((e) => e.sourceId === OBSERVATION_CAPACITY_SOURCE_ID)
		// The source is NAMED (it is never silently omitted).
		expect(entry).toBeDefined()
		expect(entry?.availability).toBe("LIVE_UNOBSERVABLE")
		// The reason states that the diagnostic was NOT ACQUIRED for this
		// incident. It never claims the coordinator was absent.
		expect(entry?.reason).toContain("acquire")
		expect(entry?.reason).not.toContain("no live observation-capacity coordinator")
		expect(entry?.reason).not.toContain("coordinator was absent")

		// The manifest agrees with the index and with the member.
		const agreement = expectCapacityAgreement(exported.members)
		expect(agreement.memberRecords).toBe(0)
		expect(agreement.manifestStatus).toBe("unavailable")
		expect(agreement.manifestRecordCount).toBe(0)
	})
})
