/**
 * ACT-CLINEMM-EAC-11 — W3 — Q09 THE LOAD-BEARING INCIDENT-EXPORT GATE.
 *
 * WHY THIS FILE EXISTS. Qualifying the capture by reading the in-memory ring
 * proves NOTHING about what an operator will actually receive. W1 recorded
 * `RETENTION_INSUFFICIENT` on the observation->settlement hops, and this gate
 * found a REAL defect: the incumbent `BJLA_KEYS` projection retained only
 * `event`, `capturedAt` and `jobId`, so an exported commitment record lost its
 * `invocationId`, `phase` and `settlementOutcome` and the chain could not be
 * joined from the artifact even though it was joinable in memory. Extending
 * that allowlist is the smallest correction to the retention boundary; this
 * witness PROVES the correction and fails again if it regresses.
 *
 * WHAT IS REAL HERE
 *   - the incumbent bounded ring (`background-job-liveness-authority`),
 *   - `collectEvidenceInventory` and its subject selection,
 *   - `buildAutomaticIncidentExportBundle` and the fixed member set.
 *
 * WHAT IS SYNTHETIC
 *   - the three-obligation cohort and the buffer pressure are STIMULI; the
 *     publication records are injected through the production capture API, so
 *     every observation below is `SYNTHETIC_REAL` (the incumbent flight
 *     recorder's own classification), NOT a live dogfood qualification.
 *
 * ABSENCE DISCIPLINE. The gate asserts what IS joinable. It never claims an
 * event did not happen: truncation is reported as `evictedRecordCount > 0` and
 * as an explicit excluded count, so a truncated capture can never be mistaken
 * for a complete one.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { type AutomaticIncident } from "../automatic-incident-capture"
import { AUTOMATIC_INCIDENT_EXPORT_SCHEMA_VERSION, buildAutomaticIncidentExportBundle } from "../automatic-incident-export"
import {
	captureBackgroundJobLivenessAuthorityRecord,
	clearBackgroundJobLivenessAuthorityCaptureRecords,
	getBackgroundJobLivenessAuthorityCaptureRecords,
	getBackgroundJobLivenessAuthorityRingEvictedRecordCount,
	setBackgroundJobLivenessAuthorityCaptureBufferSize,
	setBackgroundJobLivenessAuthorityCaptureEnabled,
} from "../background-job-liveness-authority"
import { BackgroundNotifyCoordinator, type DeferredCanonicalObservation } from "../background-notify-coordinator"
import { collectEvidenceInventory } from "../incident-evidence-inventory"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const SESSION_ID = "sess-eac11-q09"
const TASK_ID = "task-eac11-q09"
const owner = () => ({ sessionId: SESSION_ID, taskId: TASK_ID })
const MEMBER = "evidence-background-job-liveness.jsonl"

const incident = (): AutomaticIncident =>
	({
		schemaVersion: 1,
		incidentId: "inc-eac11-q09",
		identity: { incidentId: "inc-eac11-q09" },
		openedAt: "2026-12-16T00:00:00.000Z",
		updatedAt: "2026-12-16T00:00:00.000Z",
		trigger: "completion_held",
		revision: 1,
		observations: [],
		// The incident-shaped blocking cohort: all three obligations block.
		blockingJobIds: ["job-a", "job-b", "job-c"],
		coverage: [],
		loss: { classification: "CAPTURE_SUFFICIENT" },
		observedPhase: "UNOBSERVED",
		completionCommitted: false,
		reconciliationTimeline: [],
	}) as unknown as AutomaticIncident

const buildIdentity = {
	schemaVersion: AUTOMATIC_INCIDENT_EXPORT_SCHEMA_VERSION,
	provenanceVerification: "UNOBSERVED" as const,
}

function makeCoordinator(): BackgroundNotifyCoordinator {
	let now = 0
	return new BackgroundNotifyCoordinator({
		resolveActiveOwner: owner,
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
		now: () => ++now,
	})
}

function observation(jobId: string): DeferredCanonicalObservation {
	return {
		jobId,
		sessionId: SESSION_ID,
		taskId: TASK_ID,
		resolution: "canonical_status_observed",
		toolName: "command_status",
		committedJobState: "exited",
		resolveNotifyObligation: true,
		drainNonNotifyObservation: false,
	} as DeferredCanonicalObservation
}

function handoff(toolCallId: string, jobId: string) {
	return {
		toolCallId,
		toolName: "command_status",
		isError: false,
		output: [{ ok: true, jobId, state: "exited", stdout: "" }],
	} as never
}

/** Publish the head of the chain through the production capture API. */
function publish(jobId: string, decisionClass: string, ownerRelation: string): void {
	captureBackgroundJobLivenessAuthorityRecord({
		event: "terminal_observation_publication",
		capturedAt: 1,
		jobId,
		ownerSessionId: SESSION_ID,
		ownerTaskId: TASK_ID,
		decisionClass: decisionClass as never,
		ownerRelation: ownerRelation as never,
		executionEpoch: null,
		heldCount: 3,
		activeNotifyCount: 3,
	})
}

/** Build the incident-shaped three-obligation cohort. */
function buildCohort(): void {
	// Publication (head of every chain).
	publish("job-a", "retained", "matching")
	publish("job-b", "retained", "matching")
	publish("job-c", "evidence_unavailable", "mismatching")

	const coordinator = makeCoordinator()
	const pairs = [
		["job-a", "call-a"],
		["job-b", "call-b"],
		["job-c", "call-c"],
	] as const
	for (const [jobId, callId] of pairs) {
		expect(coordinator.registerMarker({ jobId, sessionId: SESSION_ID, taskId: TASK_ID }).kind).toBe("registered")
		coordinator.recordDeferredCanonicalObservation(callId, observation(jobId))
	}
	// job-a settles authoritatively; job-b's commit does not carry it;
	// job-c is observed but NEVER committed (the historical liveness shape).
	expect(coordinator.commitDeferredCanonicalObservations(handoff("call-a", "job-a"))).toBe(1)
	expect(coordinator.commitDeferredCanonicalObservations(handoff("call-b", "some-other-job"))).toBe(0)
}

/** The exported member, parsed back into records. */
function exportedMember(bundle: ReturnType<typeof buildAutomaticIncidentExportBundle>): Record<string, unknown>[] {
	const member = bundle.files.find((f) => f.path === MEMBER)
	expect(member).toBeDefined()
	return member === undefined
		? []
		: member.contents
				.split("\n")
				.filter((line) => line.trim().length > 0)
				.map((line) => JSON.parse(line) as Record<string, unknown>)
}

/** The exported evidence index entry for the BJLA source. */
function indexEntry(bundle: ReturnType<typeof buildAutomaticIncidentExportBundle>) {
	const index = bundle.files.find((f) => f.path === "evidence-index.json")
	expect(index).toBeDefined()
	const parsed = JSON.parse(index?.contents ?? "{}") as {
		entries?: {
			sourceId: string
			recordCount?: number
			selectedRecordCount?: number
			excludedRecordCount?: number
			evictedRecordCount?: number
		}[]
	}
	const found = (parsed.entries ?? []).find((e) => e.sourceId === "background_job_liveness_authority")
	expect(found).toBeDefined()
	return found
}

beforeEach(() => {
	clearBackgroundJobLivenessAuthorityCaptureRecords()
	setBackgroundJobLivenessAuthorityCaptureEnabled(false)
})

afterEach(() => {
	setBackgroundJobLivenessAuthorityCaptureEnabled(false)
	setBackgroundJobLivenessAuthorityCaptureBufferSize(256)
	clearBackgroundJobLivenessAuthorityCaptureRecords()
})

describe("Q09 — the exported artifact preserves the joinable chain", () => {
	it("keeps publication, observation, commitment and settlement joinable for a three-obligation cohort", () => {
		setBackgroundJobLivenessAuthorityCaptureEnabled(true)
		buildCohort()

		const inventory = collectEvidenceInventory({ taskId: TASK_ID, sessionId: SESSION_ID })
		const bundle = buildAutomaticIncidentExportBundle({
			incident: incident(),
			buildIdentity,
			evidenceInventory: inventory,
		})
		const records = exportedMember(bundle)

		// COMPLETENESS IS ESTABLISHED BEFORE ANY ABSENCE IS READ BELOW.
		const evicted = getBackgroundJobLivenessAuthorityRingEvictedRecordCount()
		expect(evicted).toBe(0)

		const of = (event: string) => records.filter((r) => r.event === event)

		// PUBLICATION — the head of every chain survives with its classification.
		const publications = of("terminal_observation_publication")
		expect(publications.map((r) => r.jobId).sort()).toEqual(["job-a", "job-b", "job-c"])
		for (const p of publications) {
			expect(typeof p.decisionClass).toBe("string")
			expect(typeof p.ownerRelation).toBe("string")
		}

		// HELD_OBLIGATION / OBSERVATION — the invocationId -> jobId bond survives.
		const registrations = of("terminal_observation_deferred").filter((r) => r.phase === "registered")
		expect(registrations.map((r) => r.invocationId).sort()).toEqual(["call-a", "call-b", "call-c"])
		expect(registrations.find((r) => r.invocationId === "call-a")?.jobId).toBe("job-a")

		// COMMITMENT + SETTLEMENT — the exact identity and outcome survive, which
		// is precisely what the pre-correction BJLA_KEYS projection destroyed.
		const commitments = of("terminal_observation_commitment")
		const settledA = commitments.find((r) => r.invocationId === "call-a")
		expect(settledA?.phase).toBe("settled")
		expect(settledA?.jobId).toBe("job-a")
		expect(settledA?.settlementOutcome).toBe("resolved")
		// ACT-CLINEMM-EAC-11-C1 (W1/W4): the membership field is exported under
		// the boundary it was actually read at — the COMMITMENT boundary — and the
		// reevaluation question is answered SEPARATELY and truthfully as
		// unavailable instead of being inferred from it.
		expect(settledA?.heldAtCommitmentBoundary).toBe(false)
		expect(settledA?.reevaluationMembership).toBe("unavailable")

		const rejectedB = commitments.find((r) => r.invocationId === "call-b")
		expect(rejectedB?.phase).toBe("rejected_result_mismatch")
		// The incumbent `pick()` projection OMITS null-valued keys, so "no
		// settlement was attempted" is represented by ABSENCE here — not by an
		// explicit null. The omission stays interpretable BECAUSE `phase` is the
		// discriminator and it survived: a `rejected_*` phase provably attempted
		// no settlement. The settled record above DID carry its outcome, so this
		// is a systematic projection contract, not a loss of an observation.
		expect(rejectedB?.settlementOutcome ?? null).toBeNull()
		expect(rejectedB?.heldAtCommitmentBoundary).toBe(true)

		// The historical liveness shape: job-c was OBSERVED but never committed.
		// Because the capture is COMPLETE (evicted === 0), this absence is
		// established rather than merely unobserved.
		expect(commitments.find((r) => r.invocationId === "call-c")).toBeUndefined()

		// NO RAW REASON ANYWHERE IN THE ARTIFACT.
		const serialized = JSON.stringify(records)
		expect(serialized).not.toContain("reason")
		expect(serialized).not.toContain("some-other-job")
	})

	it("reports the selected and total counts so the cohort is auditable in the index", () => {
		setBackgroundJobLivenessAuthorityCaptureEnabled(true)
		buildCohort()
		const inventory = collectEvidenceInventory({ taskId: TASK_ID, sessionId: SESSION_ID })
		const bundle = buildAutomaticIncidentExportBundle({
			incident: incident(),
			buildIdentity,
			evidenceInventory: inventory,
		})
		const entry = indexEntry(bundle)
		expect(entry?.recordCount).toBe(getBackgroundJobLivenessAuthorityCaptureRecords().length)
		expect(entry?.selectedRecordCount).toBe(exportedMember(bundle).length)
		expect(entry?.excludedRecordCount).toBe(0)
		expect(entry?.evictedRecordCount).toBe(0)
	})
})

describe("Q09 — truncated coverage is distinguishable from complete coverage", () => {
	it("publishes the eviction count instead of presenting a partial cohort as complete", () => {
		setBackgroundJobLivenessAuthorityCaptureEnabled(true)
		// Representative buffer pressure: the ring cannot hold the cohort.
		setBackgroundJobLivenessAuthorityCaptureBufferSize(3)
		buildCohort()

		expect(getBackgroundJobLivenessAuthorityRingEvictedRecordCount()).toBeGreaterThan(0)

		const inventory = collectEvidenceInventory({ taskId: TASK_ID, sessionId: SESSION_ID })
		const bundle = buildAutomaticIncidentExportBundle({
			incident: incident(),
			buildIdentity,
			evidenceInventory: inventory,
		})
		const entry = indexEntry(bundle)
		// The loss is DISCLOSED, so a reader can never mistake this artifact for
		// a complete capture — and therefore never reads an absence from it.
		expect(entry?.evictedRecordCount).toBeGreaterThan(0)
		// DECISIVE: the cohort produced 8 ACT-owned records (3 publications,
		// 3 registrations, 1 settled, 1 rejected) and the ring holds only 3, so
		// exactly 5 were evicted and the member can carry at most 3.
		expect(entry?.recordCount).toBe(3)
		expect(entry?.evictedRecordCount).toBe(5)
		expect(exportedMember(bundle).length).toBeLessThanOrEqual(3)
	})
})

describe("Q09 — a lifecycle release and an unavailable identity stay attributable", () => {
	it("exports the explicit owner discard without inventing a settlement or an absence", () => {
		setBackgroundJobLivenessAuthorityCaptureEnabled(true)
		const coordinator = makeCoordinator()
		// ONE invocation carries two observed obligations, then is discarded.
		for (const jobId of ["job-r1", "job-r2"]) {
			expect(coordinator.registerMarker({ jobId, sessionId: SESSION_ID, taskId: TASK_ID }).kind).toBe("registered")
			coordinator.recordDeferredCanonicalObservation("call-release", observation(jobId))
		}
		expect(coordinator.discardDeferredCanonicalObservations("call-release")).toBe(2)
		// An invocation with NO registration commits: its identity is UNAVAILABLE.
		expect(coordinator.commitDeferredCanonicalObservations(handoff("call-never-registered", "job-x"))).toBe(0)
		// COMPLETENESS IS ESTABLISHED BEFORE ANY ABSENCE IS READ.
		expect(getBackgroundJobLivenessAuthorityRingEvictedRecordCount()).toBe(0)

		const inventory = collectEvidenceInventory({ taskId: TASK_ID, sessionId: SESSION_ID })
		const bundle = buildAutomaticIncidentExportBundle({
			incident: incident(),
			buildIdentity,
			evidenceInventory: inventory,
		})
		const records = exportedMember(bundle)

		// EVERY released identity survives the export and stays attributable.
		const released = records.filter(
			(r) => r.event === "terminal_observation_deferred" && r.phase === "released_owner_discard",
		)
		expect(released.map((r) => r.jobId).sort()).toEqual(["job-r1", "job-r2"])
		for (const record of released) {
			expect(record.invocationId).toBe("call-release")
			expect(record.ownerSessionId).toBe(SESSION_ID)
		}

		// A release is NOT a settlement and NOT a rejection.
		expect(
			records.filter((r) => r.event === "terminal_observation_commitment" && r.invocationId === "call-release"),
		).toHaveLength(0)

		// THE UNAVAILABLE IDENTITY IS DISCLOSED, never printed as an event that
		// never happened: the commit boundary that carried no job identity is
		// reported through the index's exclusion count (its null owner cannot be
		// attributed to this subject).
		const entry = indexEntry(bundle)
		expect((entry?.recordCount ?? 0) - (entry?.selectedRecordCount ?? 0)).toBe(entry?.excludedRecordCount ?? -1)
		// ...and no forbidden payload survives.
		const serialized = JSON.stringify(records)
		expect(serialized).not.toContain("reason")
		expect(serialized).not.toContain("some-other-job")
	})
})
