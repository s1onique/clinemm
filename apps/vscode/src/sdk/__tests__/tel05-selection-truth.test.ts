/**
 * ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 (W3-W4) —
 * the background-job capture-gap classification witnesses.
 *
 * WHAT THIS FILE PROVES
 * ---------------------
 *
 * It drives the REAL production seams:
 *
 *   - the REAL bounded recorder rings (`background-job-liveness-authority`,
 *     `background-owner-correlation`),
 *   - the REAL canonical inventory (`collectEvidenceInventory`),
 *   - the REAL manual capture and seal (`captureManualIncident`), and
 *   - the REAL coverage/acknowledgement authority
 *     (`buildIncidentCaptureCoverage`, `buildIncidentGapAcknowledgement`).
 *
 * THE DEFECTS THIS COVERS
 * -----------------------
 *
 * D1 — SELECTOR_IDENTITY_DEFECT. The background-job liveness source was
 *      selected by `typeof record.taskId === "string" && record.taskId
 *      === subject.taskId`, but NO production producer of that source
 *      ever stamps a task id: every `command-job-manager.ts` call site
 *      stamps `taskId: null`, and the remaining record shapes carry no
 *      `taskId` field at all. The selector therefore excluded EVERY
 *      production record of EVERY task — the mechanism behind the
 *      historical "256 retained records, 0 selected".
 *
 * D2 — OMISSION_REASON_DEFECT. Both background sources reported the
 *      IDENTITY SCOPE ("the records carry no epoch, so they are
 *      task-level observations") AS THE REASON for the absence of
 *      selected evidence. That sentence explains nothing about why zero
 *      records were selected.
 *
 * D3 — RETENTION_HISTORY_UNAVAILABLE. The bounded rings evicted
 *      SILENTLY (`buffer.shift()` with no accounting), so a capture
 *      could not distinguish "the subject produced no record" from "the
 *      subject's record was evicted" — and therefore could neither
 *      establish NOR exclude a task-specific record loss.
 *
 * The witnesses below are the EXECUTION EVIDENCE for the repair of all
 * three, and they are deliberately conservative: a controlled
 * reproduction proves the MECHANISM, not the historical occurrence.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	captureBackgroundJobLivenessAuthorityRecord,
	clearBackgroundJobLivenessAuthorityCaptureRecords,
	getBackgroundJobLivenessAuthorityRingEvictedRecordCount,
	setBackgroundJobLivenessAuthorityCaptureBufferSize,
	setBackgroundJobLivenessAuthorityCaptureEnabled,
} from "@/sdk/background-job-liveness-authority"
import {
	captureBackgroundOwnerCorrelationRecord,
	clearBackgroundOwnerCorrelationCaptureRecords,
	getBackgroundOwnerCorrelationRingEvictedRecordCount,
	setBackgroundOwnerCorrelationCaptureBufferSize,
	setBackgroundOwnerCorrelationCaptureEnabled,
} from "@/sdk/background-owner-correlation"
import { collectEvidenceInventory } from "@/sdk/incident-evidence-inventory"
import {
	buildIncidentCaptureCoverage,
	buildIncidentGapAcknowledgement,
	buildIncidentGapReport,
	isSubjectScopedAcquisitionFailure,
	isSubjectScopedOmission,
} from "@/sdk/incident-gap-report"
import { captureManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"

vi.mock("@shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const TASK_A = "task-tel05-a"
const TASK_B = "task-tel05-b"
const SESSION_A = "session-tel05-a"
const SESSION_B = "session-tel05-b"

/**
 * The PRODUCTION shape of a background-job liveness record.
 *
 * The producer (`command-job-manager.ts`) stamps `taskId: null` — the
 * manager does not own the task identity — and carries the OWNER
 * SESSION instead.
 */
const seedLiveness = (ownerSessionId: string | null, taskId: string | null = null, jobId = "job-1") =>
	captureBackgroundJobLivenessAuthorityRecord({
		event: "job_active_inserted",
		capturedAt: 1_700_000_000_000,
		managerInstance: "mgr-1",
		hostInstance: "host-1",
		taskId,
		jobId,
		ownerSessionId,
		state: "running",
		pid: 4242,
		pgid: 4242,
	})

/** The PRODUCTION shape of a background-owner correlation record. */
const seedOwnerCorrelation = (taskId: string | null, sessionId: string | null = SESSION_A) =>
	captureBackgroundOwnerCorrelationRecord({
		event: "background_owner_correlation_decision",
		capturedAt: 1_700_000_000_000,
		taskId,
		sessionEventSessionId: sessionId,
		activeSessionId: sessionId,
		currentPhase: "streaming",
		candidatePhase: "awaiting_followup",
		guardAvailable: true,
		queriedOwnerSessionId: sessionId,
		guardResult: true,
		activeJobs: [],
		candidateWriterId: "session-event-turn-complete-completed" as never,
	})

const inventoryOf = (taskId: string | undefined, sessionId: string | undefined) => collectEvidenceInventory({ taskId, sessionId })

const entryOf = (taskId: string | undefined, sessionId: string | undefined, sourceId: string) =>
	inventoryOf(taskId, sessionId).entries.find((e) => e.sourceId === sourceId)

beforeEach(() => {
	clearManualIncidents()
	clearBackgroundJobLivenessAuthorityCaptureRecords()
	clearBackgroundOwnerCorrelationCaptureRecords()
	setBackgroundJobLivenessAuthorityCaptureEnabled(true)
	setBackgroundOwnerCorrelationCaptureEnabled(true)
	// The PRODUCTION ring bounds: 256 liveness records, 64 correlation
	// records. They are restored after every test.
	setBackgroundJobLivenessAuthorityCaptureBufferSize(256)
	setBackgroundOwnerCorrelationCaptureBufferSize(64)
})

afterEach(() => {
	clearManualIncidents()
	clearBackgroundJobLivenessAuthorityCaptureRecords()
	clearBackgroundOwnerCorrelationCaptureRecords()
	setBackgroundJobLivenessAuthorityCaptureEnabled(false)
	setBackgroundOwnerCorrelationCaptureEnabled(false)
	setBackgroundJobLivenessAuthorityCaptureBufferSize(256)
	setBackgroundOwnerCorrelationCaptureBufferSize(64)
})

// ===========================================================================
// E01 / E02 — the selection actually reaches the producer's records
// ===========================================================================
describe("TEL-05 E01-E02 — the liveness source selects the records the producer really writes", () => {
	it("E02 a record whose OWNER SESSION is the subject's session IS selected", () => {
		seedLiveness(SESSION_A)
		const entry = entryOf(TASK_A, SESSION_A, "background_job_liveness_authority")
		expect(entry?.selectedRecordCount).toBe(1)
		expect(entry?.availability).toBe("AVAILABLE")
		expect(entry?.recordCount).toBe(1)
	})

	it("E01 an enabled source with NO applicable event is a truthful absence, not a failure", () => {
		const entry = entryOf(TASK_A, SESSION_A, "background_job_liveness_authority")
		expect(entry?.armed).toBe(true)
		expect(entry?.selectedRecordCount).toBe(0)
		expect(entry?.recordCount).toBe(0)
		// The reason states WHAT IS KNOWN: the source retained nothing.
		expect(entry?.reason).toBe("no_records")
		// It is an ordinary absence, NOT a loss and NOT a failure.
		expect(entry?.loss).toBe(false)
		expect(entry?.availability).toBe("ENABLED_NO_EVENTS")
	})

	it("D2 the omission reason is NOT the identity scope", () => {
		seedLiveness(SESSION_B)
		const entry = entryOf(TASK_A, SESSION_A, "background_job_liveness_authority")
		// The reason explains the ABSENCE of selected evidence.
		expect(entry?.reason).toBe("no_matching_records")
		expect(entry?.reason).not.toContain("epoch")
		expect(entry?.identityScope).toBe("TASK_SCOPED")
	})

	it("D2 the correlation source likewise reports the absence, not the scope", () => {
		seedOwnerCorrelation(TASK_B)
		const entry = entryOf(TASK_A, SESSION_A, "background_owner_correlation")
		expect(entry?.reason).toBe("no_matching_records")
		expect(entry?.reason).not.toContain("epoch")
	})
})

// ===========================================================================
// E03 / E04 — identity isolation is preserved
// ===========================================================================
describe("TEL-05 E03-E04 — the selection never crosses an identity boundary", () => {
	it("E03 a FOREIGN task's records are never selected", () => {
		seedLiveness(SESSION_B, TASK_B)
		seedOwnerCorrelation(TASK_B, SESSION_B)
		const liveness = entryOf(TASK_A, SESSION_A, "background_job_liveness_authority")
		const correlation = entryOf(TASK_A, SESSION_A, "background_owner_correlation")
		expect(liveness?.selectedRecordCount).toBe(0)
		expect(liveness?.excludedRecordCount).toBe(1)
		expect(correlation?.selectedRecordCount).toBe(0)
		expect(correlation?.excludedRecordCount).toBe(1)
	})

	it("E03 a record with NO identity at all is never selected", () => {
		seedLiveness(null)
		const entry = entryOf(TASK_A, SESSION_A, "background_job_liveness_authority")
		expect(entry?.recordCount).toBe(1)
		expect(entry?.selectedRecordCount).toBe(0)
	})

	it("E03 a DIFFERENT session of the SAME task is not this subject's evidence", () => {
		seedLiveness(SESSION_B, TASK_A)
		const entry = entryOf(TASK_A, SESSION_A, "background_job_liveness_authority")
		expect(entry?.selectedRecordCount).toBe(0)
	})

	it("E04 the task-scoped scope without an epoch remains a VALID scope", () => {
		seedLiveness(SESSION_A)
		const entry = entryOf(TASK_A, SESSION_A, "background_job_liveness_authority")
		// The source carries no epoch, so its evidence is task-scoped —
		// a legitimate, preserved scope.
		expect(entry?.identityScope).toBe("TASK_SCOPED")
		expect(entry?.availability).toBe("AVAILABLE")
	})

	it("E04 a subject with NO proven session selects no session-bound record", () => {
		seedLiveness(SESSION_A)
		const entry = entryOf(TASK_A, undefined, "background_job_liveness_authority")
		expect(entry?.selectedRecordCount).toBe(0)
	})
})

// ===========================================================================
// E05 / E06 / E07 — the retention boundary is observable and never fabricated
// ===========================================================================
describe("TEL-05 E05-E07 — the retention boundary is distinguishable", () => {
	it("E05 matching records that CROSS the retention limit are evicted, and the eviction is observable", () => {
		setBackgroundJobLivenessAuthorityCaptureBufferSize(4)
		seedLiveness(SESSION_A, TASK_A, "job-a")
		for (let i = 0; i < 8; i++) {
			seedLiveness(SESSION_B, TASK_B, `job-b-${i}`)
		}
		// The subject's OWN record was evicted by the later foreign ones.
		expect(getBackgroundJobLivenessAuthorityRingEvictedRecordCount()).toBeGreaterThan(0)
		const entry = entryOf(TASK_A, SESSION_A, "background_job_liveness_authority")
		expect(entry?.selectedRecordCount).toBe(0)
		// The eviction is PUBLISHED, so the reader knows the absence is
		// not a proof that no record was ever produced.
		expect(entry?.evictedRecordCount).toBeGreaterThan(0)
	})

	it("E06 a saturated store of FOREIGN records fabricates NO task-specific loss", () => {
		setBackgroundJobLivenessAuthorityCaptureBufferSize(4)
		for (let i = 0; i < 8; i++) {
			seedLiveness(SESSION_B, TASK_B, `job-b-${i}`)
		}
		const entry = entryOf(TASK_A, SESSION_A, "background_job_liveness_authority")
		expect(entry?.recordCount).toBe(4)
		expect(entry?.selectedRecordCount).toBe(0)
		// NO loss is established: the eviction is not attributable to
		// this subject.
		expect(entry?.loss).toBe(false)
		expect(entry?.evictedRecordCount).toBeGreaterThan(0)
	})

	it("E07 a LEGITIMATE absence and an UNKNOWN absence are distinguishable", () => {
		// (a) nothing retained, nothing ever evicted.
		const legitimate = entryOf(TASK_A, SESSION_A, "background_job_liveness_authority")
		expect(legitimate?.recordCount).toBe(0)
		expect(legitimate?.evictedRecordCount).toBe(0)
		expect(legitimate?.reason).toBe("no_records")

		// (b) nothing retained, but the ring HAS evicted records.
		setBackgroundJobLivenessAuthorityCaptureBufferSize(2)
		for (let i = 0; i < 6; i++) {
			seedLiveness(SESSION_B, TASK_B, `job-b-${i}`)
		}
		const unknown = entryOf(TASK_A, SESSION_A, "background_job_liveness_authority")
		expect(unknown?.recordCount).toBe(2)
		expect(unknown?.selectedRecordCount).toBe(0)
		expect(unknown?.evictedRecordCount).toBeGreaterThan(0)
		// The UNKNOWN stays unknown: no loss is asserted either way.
		expect(unknown?.loss).toBe(false)
	})

	it("E07 the correlation ring reports its eviction the same way", () => {
		setBackgroundOwnerCorrelationCaptureBufferSize(2)
		for (let i = 0; i < 6; i++) {
			seedOwnerCorrelation(TASK_B, SESSION_B)
		}
		expect(getBackgroundOwnerCorrelationRingEvictedRecordCount()).toBeGreaterThan(0)
		const entry = entryOf(TASK_A, SESSION_A, "background_owner_correlation")
		expect(entry?.evictedRecordCount).toBeGreaterThan(0)
		expect(entry?.loss).toBe(false)
	})
})

// ===========================================================================
// E08 / E09 — failure and disablement are distinguished from absence
// ===========================================================================
describe("TEL-05 E08-E09 — a failure and a disablement are never an absence", () => {
	it("E08 an acquisition failure is a FAILURE, never an omission", () => {
		const entry = {
			sourceId: "background_job_liveness_authority",
			membership: "canonical" as const,
			armed: true,
			availability: "CAPTURE_FAILED" as const,
			identityScope: "TASK_SCOPED" as const,
			selectedRecordCount: 0,
		}
		expect(isSubjectScopedAcquisitionFailure(entry)).toBe(true)
		expect(isSubjectScopedOmission(entry)).toBe(false)
	})

	it("E09 a DISABLED source is positively established, and is never a gap", () => {
		setBackgroundJobLivenessAuthorityCaptureEnabled(false)
		setBackgroundOwnerCorrelationCaptureEnabled(false)
		const liveness = entryOf(TASK_A, SESSION_A, "background_job_liveness_authority")
		const correlation = entryOf(TASK_A, SESSION_A, "background_owner_correlation")
		if (!liveness || !correlation) {
			throw new Error("the inventory is missing a background-job source")
		}
		expect(liveness.armed).toBe(false)
		expect(liveness.availability).toBe("DISABLED")
		expect(liveness.reason).toBe("not_armed")
		expect(correlation.availability).toBe("DISABLED")
		expect(correlation.reason).toBe("not_armed")
		// A disabled collector could not have produced a record.
		expect(isSubjectScopedOmission(liveness)).toBe(false)
		expect(isSubjectScopedOmission(correlation)).toBe(false)
	})
})

// ===========================================================================
// E10 — the acknowledgement agrees with the canonical inventory
// ===========================================================================
describe("TEL-05 E10 — the acknowledgement agrees with the canonical inventory", () => {
	it("E10 the reported gap count is EXACTLY the inventory's omission count", async () => {
		seedLiveness(SESSION_B, TASK_B)
		seedOwnerCorrelation(TASK_B, SESSION_B)
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			liveIdentity: { taskId: TASK_A, sessionId: SESSION_A, epoch: 3 },
			// The capture must be DURABLE for the host message to BE the
			// gap acknowledgement (a memory-only capture truthfully
			// reports that it is not durable yet — a different message).
			persist: async () => ({ succeeded: true, bytes: 2048 }),
		})
		const incident = captured.incident
		if (!incident) {
			throw new Error("the manual capture produced no incident")
		}
		expect(incident).toBeDefined()

		const coverage = buildIncidentCaptureCoverage(incident)
		// The acknowledgement carries the persisted byte count, exactly
		// as the host builds it for the response message.
		const acknowledgement = buildIncidentGapAcknowledgement(incident, { bytes: 2048 })
		// The report's OWN `omission` flag is the authority (it is
		// computed from the INVENTORY entry, which carries the
		// `membership` the omission predicate needs).
		const omissions = buildIncidentGapReport(incident).filter((g) => g.omission)

		// The compact chip and the archive cannot disagree.
		expect(acknowledgement.gapCount).toBe(omissions.length)
		expect(acknowledgement.gapCount).toBe(coverage.omissions.length)
		expect(captured.message).toBe(acknowledgement.text)

		// The two background sources are NAMED with their truthful
		// reason, and NO loss is claimed.
		for (const sourceId of ["background_owner_correlation", "background_job_liveness_authority"]) {
			const line = acknowledgement.gapLines.find((l) => l.startsWith(`${sourceId}:`))
			expect(line).toBeDefined()
			expect(line).toContain("no record loss established")
			expect(line).not.toContain("epoch")
		}
		expect(coverage.recordLoss.established).toBe(false)
		expect(coverage.recordLoss.unclassified).toBe(false)
	})

	it("E10 a capture whose subject HAS matching records reports them, not a gap", async () => {
		seedLiveness(SESSION_A, TASK_A)
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			liveIdentity: { taskId: TASK_A, sessionId: SESSION_A, epoch: 3 },
		})
		const incident = captured.incident
		if (!incident) {
			throw new Error("the manual capture produced no incident")
		}
		const report = buildIncidentGapReport(incident)
		const liveness = report.find((g) => g.sourceId === "background_job_liveness_authority")
		expect(liveness?.selectedRecordCount).toBe(1)
		expect(liveness?.omission).toBe(false)
	})
})
