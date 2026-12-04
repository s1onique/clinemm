/**
 * ACT-CLINEMM-TEL-04-INCIDENT-CAPTURE-INTEGRITY-01 (bounded continuation).
 *
 * The RESIDUAL LOSS-AUTHORITY and IDENTITY-AUTHORITY witnesses.
 *
 * They drive the REAL production seams:
 *
 *   - `buildIncidentRecordLoss` / `buildIncidentCaptureCoverage` (the ONE
 *     loss interpretation),
 *   - `buildAutomaticIncidentSummary` (the summary),
 *   - `buildAutomaticIncidentExportBundle` (the manifest),
 *   - `buildIncidentGapAcknowledgement` (the acknowledgement),
 *   - `captureManualIncident` (the identity acquisition).
 *
 * TWO COUNTEREXAMPLES
 * -------------------
 *
 *   L1 A LEGACY incident reports `loss: true` with `exportOmissions: 3` while
 *      every NAMED actual-loss counter is zero. Its legacy boolean must not
 *      independently establish that records were DESTROYED: the report is
 *      ambiguous (reported, unclassified), which is neither established
 *      destruction nor established absence of destruction.
 *   L2 A CANONICAL source reports actual loss while EVERY aggregate loss
 *      counter is zero. The structured interpretation, the summary, the
 *      manifest and the acknowledgement must all agree that loss IS
 *      established.
 *
 * This is NOT a live dogfood UI qualification.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { type AutomaticIncident, buildAutomaticIncidentSummary } from "@/sdk/automatic-incident-capture"
import { buildAutomaticIncidentExportBundle } from "@/sdk/automatic-incident-export"
import {
	buildIncidentCaptureCoverage,
	buildIncidentGapAcknowledgement,
	buildIncidentGapReport,
	buildIncidentRecordLoss,
	hasActualRecordLoss,
} from "@/sdk/incident-gap-report"
import { captureManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const TASK_A = "task-tel04-c1-a"
const TASK_B = "task-tel04-c1-b"
const SESSION_A = "session-tel04-c1-a"
const SESSION_B = "session-tel04-c1-b"

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-tel04-c1",
	extensionVersion: "0.0.0-tel04-c1",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
}

/** Every named actual-loss counter, at zero. */
const NO_NAMED_LOSS = {
	cifrEvictedCapsules: 0,
	cifrEvictedRecords: 0,
	cifrCapsuleDroppedRecords: 0,
	cifrCheckpointTruncatedCapsules: 0,
	cifrCheckpointTruncatedRecords: 0,
	bjlaProtectedProvenanceEvictions: 0,
	incidentSnapshotTruncations: 0,
	persistenceFailures: 0,
} as const

/**
 * A LEGACY incident: it joined its sources at EXPORT time, so it carries NO
 * sealed canonical inventory. Its only loss evidence is the legacy summary
 * boolean and the (non-loss) omission count.
 *
 * It is built from a REAL capture and then stripped of the fields a legacy
 * incident never had, so the shape stays the production contract's.
 */
async function legacyIncident(overrides?: Partial<AutomaticIncident["loss"]>): Promise<AutomaticIncident> {
	const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A })
	const incident = captured.incident
	if (!incident) {
		throw new Error("the manual capture produced no incident")
	}
	const { sealedEvidence: _sealed, identityResolution: _resolution, ...legacy } = incident
	return { ...legacy, loss: { ...NO_NAMED_LOSS, exportOmissions: 3, loss: true, ...overrides } }
}

/**
 * Flip ONE canonical source to "this source reported ACTUAL record loss"
 * while leaving EVERY aggregate loss counter at zero.
 */
function withCanonicalSourceLoss(incident: AutomaticIncident, extraLoss?: Partial<AutomaticIncident["loss"]>): AutomaticIncident {
	const sealed = incident.sealedEvidence
	if (!sealed?.sources.inventory) {
		throw new Error("the captured incident retained no canonical inventory")
	}
	const entries = sealed.sources.inventory.entries.map((entry, index) =>
		index === 0 && entry.membership === "canonical" ? { ...entry, loss: true } : entry,
	)
	return {
		...incident,
		loss: {
			...NO_NAMED_LOSS,
			exportOmissions: incident.loss.exportOmissions,
			loss: false,
			...extraLoss,
		},
		sealedEvidence: {
			...sealed,
			sources: { ...sealed.sources, inventory: { ...sealed.sources.inventory, entries } },
		},
	}
}

beforeEach(() => {
	clearManualIncidents()
})

afterEach(() => {
	clearManualIncidents()
})

describe("TEL-04 C1 L1 — a legacy loss boolean never establishes destruction on its own", () => {
	it("exportOmissions: 3 with loss: true and zero named counters is REPORTED-BUT-UNCLASSIFIED", async () => {
		const incident = await legacyIncident()
		// The legacy boolean alone cannot say WHICH records were destroyed.
		const loss = buildIncidentRecordLoss(incident)
		expect(loss.established).toBe(false)
		expect(loss.recordCount).toBe(0)
		// It is not silently dropped either: the report is ambiguous.
		expect(loss.unclassified).toBe(true)
		// And the omission count is NOT a loss counter.
		expect(loss.reasons.join(" ")).not.toContain("exportOmissions")
	})

	it("the ambiguity is not read as established ABSENCE of loss", async () => {
		const incident = await legacyIncident()
		expect(hasActualRecordLoss(incident)).toBe(false)
		const coverage = buildIncidentCaptureCoverage(incident)
		expect(coverage.recordLoss.established).toBe(false)
		expect(coverage.recordLoss.unclassified).toBe(true)
		// Completeness stays NOT established.
		expect(coverage.complete).toBe(false)
	})

	it("the acknowledgement states the ambiguous report instead of dropping it", async () => {
		const incident = await legacyIncident()
		const acknowledgement = buildIncidentGapAcknowledgement(incident)
		expect(acknowledgement.complete).toBe(false)
		expect(acknowledgement.recordLoss.established).toBe(false)
		expect(acknowledgement.recordLoss.unclassified).toBe(true)
		expect(acknowledgement.text.toLowerCase()).toContain("unclassified")
		// The omission count is still reported, on its OWN axis.
		expect(acknowledgement.coverageLines.join(" ")).toContain("3 omission(s)")
	})

	it("the summary and the manifest carry the same ambiguous classification", async () => {
		const incident = await legacyIncident()
		const summary = buildAutomaticIncidentSummary(incident)
		expect(summary.evidence.captureCoverage.recordLoss.established).toBe(false)
		expect(summary.evidence.classification).toBe("CAPTURE_INSUFFICIENT")

		const bundle = buildAutomaticIncidentExportBundle({ incident, buildIdentity: BUILD_IDENTITY })
		const manifest = JSON.parse(bundle.files.find((file) => file.path === "manifest.json")!.contents) as {
			captureCoverage: { recordLoss: { established: boolean; unclassified: boolean } }
		}
		expect(manifest.captureCoverage.recordLoss.established).toBe(false)
		expect(manifest.captureCoverage.recordLoss.unclassified).toBe(true)
	})

	it("a NAMED counter still establishes loss beside the legacy boolean", async () => {
		const incident = await legacyIncident({ cifrEvictedRecords: 4 })
		const loss = buildIncidentRecordLoss(incident)
		expect(loss.established).toBe(true)
		expect(loss.recordCount).toBe(4)
		expect(loss.unclassified).toBe(false)
	})
})

describe("TEL-04 C1 L2 — a canonical source loss is established with ZERO aggregate counters", () => {
	const capture = async () => {
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const incident = captured.incident
		if (!incident) {
			throw new Error("the manual capture produced no incident")
		}
		return withCanonicalSourceLoss(incident)
	}

	it("the structured loss interpretation establishes the loss", async () => {
		const incident = await capture()
		// Every aggregate counter is zero...
		expect(incident.loss.cifrEvictedRecords).toBe(0)
		expect(incident.loss.cifrCapsuleDroppedRecords).toBe(0)
		expect(incident.loss.cifrCheckpointTruncatedRecords).toBe(0)
		expect(incident.loss.incidentSnapshotTruncations).toBe(0)
		expect(incident.loss.bjlaProtectedProvenanceEvictions).toBe(0)
		// ...yet the canonical source reported loss.
		expect(buildIncidentGapReport(incident).some((gap) => gap.recordLoss)).toBe(true)
		const loss = buildIncidentRecordLoss(incident)
		expect(loss.established).toBe(true)
		expect(loss.unclassified).toBe(false)
		expect(loss.reasons.length).toBeGreaterThan(0)
	})

	it("the coverage, the summary, the manifest and the acknowledgement AGREE", async () => {
		const incident = await capture()

		const coverage = buildIncidentCaptureCoverage(incident)
		expect(coverage.recordLoss.established).toBe(true)
		expect(coverage.complete).toBe(false)

		const acknowledgement = buildIncidentGapAcknowledgement(incident)
		expect(acknowledgement.recordLoss.established).toBe(true)
		expect(acknowledgement.complete).toBe(false)
		expect(acknowledgement.headline).toContain("record loss")
		expect(acknowledgement.lossLines.length).toBeGreaterThan(0)

		const summary = buildAutomaticIncidentSummary(incident)
		expect(summary.evidence.captureCoverage.recordLoss.established).toBe(true)
		expect(summary.evidence.captureCoverage.complete).toBe(false)
		expect(summary.evidence.classification).toBe("CAPTURE_INSUFFICIENT")

		const bundle = buildAutomaticIncidentExportBundle({ incident, buildIdentity: BUILD_IDENTITY })
		const manifest = JSON.parse(bundle.files.find((file) => file.path === "manifest.json")!.contents) as {
			captureCoverage: { complete: boolean; recordLoss: { established: boolean } }
		}
		expect(manifest.captureCoverage.complete).toBe(false)
		expect(manifest.captureCoverage.recordLoss.established).toBe(true)
	})

	it("such a capture is NOT reported as persisted", async () => {
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: async () => ({ succeeded: true, bytes: 1 }),
		})
		const acknowledged = buildIncidentGapAcknowledgement(withCanonicalSourceLoss(captured.incident!))
		expect(acknowledged.complete).toBe(false)
	})
})

describe("TEL-04 C1 L3 — overlapping loss counters are never double counted", () => {
	it("capsule counters do not add records to the record counters", async () => {
		const incident = await legacyIncident({
			// Evicting a capsule drops the records inside it; those records
			// are the SAME events the record counter names.
			cifrEvictedCapsules: 4,
			cifrEvictedRecords: 10,
			cifrCheckpointTruncatedCapsules: 2,
			cifrCheckpointTruncatedRecords: 6,
		})
		const loss = buildIncidentRecordLoss(incident)
		expect(loss.established).toBe(true)
		expect(loss.recordCount).toBe(16)
	})

	it("a per-source loss flag adds no quantity to the record count", async () => {
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const withSourceLoss = withCanonicalSourceLoss(captured.incident!, { cifrEvictedRecords: 10 })
		const loss = buildIncidentRecordLoss(withSourceLoss)
		expect(loss.established).toBe(true)
		// The counter owns the QUANTITY; the source flag only names the
		// source, so counting both would count the same event twice.
		expect(loss.recordCount).toBe(10)
	})
})

describe("TEL-04 C1 A1 — the operator-observed session never overrides the live execution", () => {
	it("a contradiction is preserved while the live session keeps acquisition authority", async () => {
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			hostResolvedTaskId: TASK_A,
			operatorObservedSessionId: SESSION_A,
			hostResolvedSessionId: SESSION_A,
			liveIdentity: { taskId: TASK_A, sessionId: "session-live-tel04-c1", epoch: 9 },
		})
		// Authority: the validated live execution.
		expect(captured.subject.sessionProvenance).toBe("CURRENT_EXECUTION")
		expect(captured.subject.capturedSessionId).toBe("session-live-tel04-c1")
		expect(captured.incident?.identity.sessionId).toBe("session-live-tel04-c1")
		// Conservation: the contradiction is NOT erased by the choice.
		expect(captured.subject.sessionContradiction).toBe(true)
	})
})

describe("TEL-04 C1 A2 — a session of ANOTHER task is never bound to the subject", () => {
	it("the host-resolved session of a different task is withheld from the operator-selected task", async () => {
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			hostResolvedTaskId: TASK_B,
			hostResolvedSessionId: SESSION_B,
		})
		// The SUBJECT is the operator-selected task...
		expect(captured.subject.capturedTaskId).toBe(TASK_A)
		// ...and the mismatch is preserved.
		expect(captured.subject.subjectMismatch).toBe(true)
		// ...so a session that belongs to TASK B must NOT scope TASK A's
		// evidence.
		expect(captured.subject.capturedSessionId).toBeUndefined()
		expect(captured.subject.sessionProvenance).not.toBe("HOST_RESOLVED")
	})

	it("a live authority that owns another task is not bound to the subject", async () => {
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			hostResolvedTaskId: TASK_B,
			hostResolvedSessionId: SESSION_B,
			liveIdentity: { taskId: TASK_B, sessionId: SESSION_B, epoch: 3 },
		})
		expect(captured.subject.capturedTaskId).toBe(TASK_A)
		expect(captured.subject.identityResolution.kind).not.toBe("live")
		expect(captured.subject.capturedSessionId).toBeUndefined()
		expect(captured.subject.sessionProvenance).toBe("UNOBSERVED")
		expect(captured.incident?.identity.sessionId).toBe("UNOBSERVED")
	})

	it("a consistent single-task binding still carries its session exactly once", async () => {
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			hostResolvedTaskId: TASK_A,
			hostResolvedSessionId: SESSION_A,
		})
		expect(captured.subject.capturedTaskId).toBe(TASK_A)
		expect(captured.subject.capturedSessionId).toBe(SESSION_A)
		expect(captured.subject.sessionProvenance).toBe("HOST_RESOLVED")
		expect(captured.subject.sessionContradiction).toBe(false)
	})
})
