/**
 * ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1-C1 — bounded fix-forward
 * witnesses for the three C1 diagnostic-exporter gaps.
 *
 *   A  same-boundary blocking-membership provenance. A count observed at the
 *      HOLD boundary and an identity set replaced by a LATER evaluation are
 *      never asserted to correspond: `KNOWN_COMPLETE` requires ONE authority
 *      evaluation that supplied BOTH. The summary, coverage and provenance
 *      views all share ONE classifier.
 *   B  reconciliation acquisition availability. The persisted incident and the
 *      exported manifest distinguish DISABLED, ARMED_NO_MATCHING_EVENTS,
 *      ARMED_MATCHING_EVENTS, ARMED_UNRELATED_EVENTS_ONLY,
 *      ARMED_EVICTION_SUBJECT_LOSS_UNKNOWN and ACQUISITION_FAILED, and a
 *      failed acquisition is never reported as a successful empty capture.
 *   C  per-blocker causal capsule rather than the 16-newest source quota.
 *      Older blocker-bound causal facts survive 16 newer same-session noise
 *      rows, wrong-session rows do not outrank them, and the selection is
 *      deterministic and bounded.
 *
 * Production seams exercised: captureAutomaticIncident, captureManualIncident,
 * captureReconciliationDiagnostic / snapshotReconciliationAcquisition,
 * readContainmentProvenanceForBlockingJobs, buildAutomaticIncidentSummary,
 * enforceManualIncidentByteBound, prepareAutomaticIncidentExport.
 * Stimuli are synthetic; no live incident is asserted.
 */

import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	type AutomaticIncident,
	type AutomaticIncidentIdentity,
	automaticIncidentBlockingMembershipHint,
	automaticIncidentPersistedByteLength,
	buildAutomaticIncidentSummary,
	captureAutomaticIncident,
	classifyBlockingMembership,
	clearAutomaticIncidents,
	MAX_INCIDENT_BYTES,
	setAutomaticIncidentCaptureEnabled,
	setAutomaticIncidentCaptureMode,
} from "@/sdk/automatic-incident-capture"
import { readContainmentProvenanceForBlockingJobs } from "@/sdk/automatic-incident-containment-provenance"
import { writeAutomaticIncidentZip } from "@/sdk/automatic-incident-export"
import { prepareAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import type { AutomaticIncidentSealedEvidence, SealedEvidenceSourceEntry } from "@/sdk/incident-sealed-evidence"
import {
	captureManualIncident,
	clearManualIncidents,
	enforceManualIncidentByteBound,
	selectCausalCapsule,
} from "@/sdk/manual-incident-capture"
import {
	captureReconciliationDiagnostic,
	classifyReconciliationAcquisition,
	clearReconciliationDiagnosticRecords,
	getReconciliationDiagnosticCaptureGeneration,
	setReconciliationDiagnosticCaptureBufferSize,
	setReconciliationDiagnosticCaptureEnabled,
	snapshotReconciliationAcquisition,
} from "@/sdk/reconciliation-diagnostic-capture"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const TASK = "1797592521942_ggade"
const SESSION = "1797592521942_ggade"
const EPOCH = 18
const JOB_A = "cmd_mxswwusqasxganmb"
const JOB_B = "cmd_second_blocker_c1c1"
const BARRIER = "barrier-coord-1-1797592521942_ggade-1797592521942_ggade-18-17"

let tmp: string

beforeEach(() => {
	tmp = mkdtempSync(join(tmpdir(), "crlec01-c1c1-"))
	clearAutomaticIncidents()
	clearManualIncidents()
	clearReconciliationDiagnosticRecords()
	setReconciliationDiagnosticCaptureBufferSize(512)
	setAutomaticIncidentCaptureEnabled(true)
	setAutomaticIncidentCaptureMode("detailed")
	setReconciliationDiagnosticCaptureEnabled(true)
})

afterEach(() => {
	setReconciliationDiagnosticCaptureBufferSize(512)
	setAutomaticIncidentCaptureEnabled(false)
	setAutomaticIncidentCaptureMode("minimal")
	setReconciliationDiagnosticCaptureEnabled(false)
	clearAutomaticIncidents()
	clearManualIncidents()
	clearReconciliationDiagnosticRecords()
	if (tmp) {
		rmSync(tmp, { recursive: true, force: true })
	}
})

const identityFor = (overrides: Partial<AutomaticIncidentIdentity> = {}): AutomaticIncidentIdentity => ({
	sessionId: SESSION,
	taskId: TASK,
	epoch: EPOCH,
	barrierId: BARRIER,
	coordinatorInstanceId: "coord-1",
	extensionHostInstanceId: "host-1",
	...overrides,
})

const FIXED_NOW = "2026-12-18T11:37:47.500Z"

/**
 * A minimal boundary-less incident: used only for the historical/legacy
 * classification witness (A4). It carries NO `blockingSetBoundary`.
 */
function minimalIncidentFixture(): AutomaticIncident {
	return {
		schemaVersion: 1,
		incidentId: "manual-incident-legacy-membership-fixture",
		identity: identityFor(),
		openedAt: FIXED_NOW,
		updatedAt: FIXED_NOW,
		trigger: "manual_operator_report",
		revision: 1,
		observations: [],
		blockingJobIds: [],
		coverage: [],
		loss: {
			cifrEvictedCapsules: 0,
			cifrEvictedRecords: 0,
			cifrCapsuleDroppedRecords: 0,
			cifrCheckpointTruncatedCapsules: 0,
			cifrCheckpointTruncatedRecords: 0,
			bjlaProtectedProvenanceEvictions: 0,
			incidentSnapshotTruncations: 0,
			persistenceFailures: 0,
			exportOmissions: 0,
			loss: false,
		},
		observedPhase: "UNOBSERVED",
		completionCommitted: false,
		reconciliationTimeline: [],
	}
}

describe("A — same-boundary blocking-membership provenance", () => {
	it("A1: a count from the HOLD boundary and an identity set replaced by a LATER evaluation are PARTIAL, not KNOWN_COMPLETE", () => {
		captureAutomaticIncident({
			identity: identityFor(),
			stage: "completion_held",
			outcome: "unresolved_containment_failure",
			detail: { holdReason: "unresolved_containment_failure", unresolvedContainmentFailureCount: 1 },
			blockingJobIds: [JOB_A],
		})
		const incident = captureAutomaticIncident({
			identity: identityFor(),
			stage: "reconciliation_observed",
			outcome: "reconciliation_observation_joined",
			detail: { observed: true },
			blockingJobIds: [JOB_B],
		})
		expect(incident).toBeDefined()
		expect(incident!.blockingSetBoundary?.stage).toBe("reconciliation_observed")
		expect(incident!.blockingSetBoundary?.blockingJobCount).toBe("UNOBSERVED")
		expect(incident!.blockingSetBoundary?.blockingJobIds).toEqual([JOB_B])
		const summary = buildAutomaticIncidentSummary(incident!)
		expect(summary.hold.blockingMembership).toBe("PARTIAL")
		const hint = automaticIncidentBlockingMembershipHint(incident!)
		expect(hint.sameEvaluationBoundary).toBe(true)
		expect(hint.holdCount).toBe("UNOBSERVED")
		const provenance = readContainmentProvenanceForBlockingJobs(incident!.blockingJobIds, undefined, hint)
		expect(provenance.blockingMembership).toBe("PARTIAL")
	})

	it("A2: ONE evaluation that supplied BOTH a count and a matching identity set is KNOWN_COMPLETE", () => {
		const incident = captureAutomaticIncident({
			identity: identityFor(),
			stage: "completion_held",
			outcome: "unresolved_containment_failure",
			detail: { holdReason: "unresolved_containment_failure", unresolvedContainmentFailureCount: 1 },
			blockingJobIds: [JOB_A],
		})
		expect(incident!.blockingSetBoundary?.blockingJobCount).toBe(1)
		expect(incident!.blockingSetBoundary?.blockingJobIds).toEqual([JOB_A])
		expect(buildAutomaticIncidentSummary(incident!).hold.blockingMembership).toBe("KNOWN_COMPLETE")
		const hint = automaticIncidentBlockingMembershipHint(incident!)
		expect(hint).toEqual({ holdCount: 1, sameEvaluationBoundary: true })
		expect(readContainmentProvenanceForBlockingJobs([JOB_A], undefined, hint).blockingMembership).toBe("KNOWN_COMPLETE")
	})

	it("A3: count mismatch is PARTIAL, positive count without identities is UNKNOWN, exact zero with empty identities is KNOWN_EMPTY", () => {
		const mismatch = captureAutomaticIncident({
			identity: identityFor(),
			stage: "completion_held",
			outcome: "unresolved_containment_failure",
			detail: { holdReason: "unresolved_containment_failure", unresolvedContainmentFailureCount: 2 },
			blockingJobIds: [JOB_A],
		})
		expect(buildAutomaticIncidentSummary(mismatch!).hold.blockingMembership).toBe("PARTIAL")

		const absent = captureAutomaticIncident({
			identity: identityFor({ taskId: "task-absent-membership" }),
			stage: "completion_held",
			outcome: "unresolved_containment_failure",
			detail: { holdReason: "unresolved_containment_failure", unresolvedContainmentFailureCount: 1 },
		})
		expect(buildAutomaticIncidentSummary(absent!).hold.blockingMembership).toBe("UNKNOWN")

		const empty = captureAutomaticIncident({
			identity: identityFor({ taskId: "task-empty-membership" }),
			stage: "completion_held",
			outcome: "resolved_containment",
			detail: { unresolvedContainmentFailureCount: 0 },
			blockingJobIds: [],
		})
		expect(buildAutomaticIncidentSummary(empty!).hold.blockingMembership).toBe("KNOWN_EMPTY")

		expect(classifyBlockingMembership(2, 1, true)).toBe("PARTIAL")
		expect(classifyBlockingMembership(1, 0, true)).toBe("UNKNOWN")
		expect(classifyBlockingMembership(0, 0, true)).toBe("KNOWN_EMPTY")
		expect(classifyBlockingMembership(1, 1, false)).toBe("PARTIAL")
	})

	it("A4: a historical / boundary-less incident never claims KNOWN_COMPLETE from cardinality alone", () => {
		const incident: AutomaticIncident = {
			...minimalIncidentFixture(),
			observations: [
				{
					schemaVersion: 1,
					stage: "completion_held",
					outcome: "unresolved_containment_failure",
					timestamp: FIXED_NOW,
					observationCount: 1,
					firstSeenAt: FIXED_NOW,
					lastSeenAt: FIXED_NOW,
					dedupKey: "legacy|hold",
					detail: { holdReason: "unresolved_containment_failure", unresolvedContainmentFailureCount: 1 },
				},
			],
			blockingJobIds: [JOB_A],
		}
		expect(incident.blockingSetBoundary).toBeUndefined()
		expect(buildAutomaticIncidentSummary(incident).hold.blockingMembership).toBe("PARTIAL")
		const hint = automaticIncidentBlockingMembershipHint(incident)
		expect(hint.sameEvaluationBoundary).toBe(false)
		expect(readContainmentProvenanceForBlockingJobs([JOB_A], undefined, hint).blockingMembership).toBe("PARTIAL")
	})
})

describe("B — reconciliation acquisition availability at the acquisition boundary", () => {
	it("B1: DISABLED — an unarmed sink is distinguishable from an armed sink without events", async () => {
		setReconciliationDiagnosticCaptureEnabled(false)
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK,
			liveIdentity: { taskId: TASK, sessionId: SESSION, epoch: EPOCH },
		})
		expect(captured.incident).toBeDefined()
		expect(captured.incident!.reconciliationAcquisition?.classification).toBe("DISABLED")
		expect(captured.incident!.reconciliationAcquisition?.armed).toBe(false)
		expect(captured.incident!.reconciliationAcquisition?.subjectLoss).toBe("NOT_OBSERVED")
	})

	it("B2: ARMED_NO_MATCHING_EVENTS — armed, nothing retained, nothing evicted, selection boundary named", async () => {
		setReconciliationDiagnosticCaptureEnabled(true)
		clearReconciliationDiagnosticRecords()
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK,
			liveIdentity: { taskId: TASK, sessionId: SESSION, epoch: EPOCH },
		})
		const acquisition = captured.incident!.reconciliationAcquisition!
		expect(acquisition.classification).toBe("ARMED_NO_MATCHING_EVENTS")
		expect(acquisition.armed).toBe(true)
		expect(acquisition.retainedRecordCount).toBe(0)
		expect(acquisition.matchingRecordCount).toBe(0)
		expect(acquisition.ringEvictedRecordCount).toBe(0)
		expect(acquisition.subjectLoss).toBe("NOT_OBSERVED")
		expect(acquisition.selectionBoundary.length).toBeGreaterThan(0)
	})

	it("B3: ARMED_MATCHING_EVENTS — armed and matching retained records", async () => {
		captureReconciliationDiagnostic({
			stage: "reconciliation_registered",
			jobId: JOB_A,
			ownerSessionId: SESSION,
		})
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK,
			liveIdentity: { taskId: TASK, sessionId: SESSION, epoch: EPOCH },
		})
		const acquisition = captured.incident!.reconciliationAcquisition!
		expect(acquisition.classification).toBe("ARMED_MATCHING_EVENTS")
		expect(acquisition.matchingRecordCount).toBeGreaterThan(0)
		expect(acquisition.subjectLoss).toBe("NOT_OBSERVED")
	})

	it("B4: ARMED_UNRELATED_EVENTS_ONLY — retained records exist but none match this subject", async () => {
		setReconciliationDiagnosticCaptureBufferSize(512)
		captureReconciliationDiagnostic({
			stage: "reconciliation_registered",
			jobId: JOB_A,
			ownerSessionId: "foreign-session-c1c1",
		})
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK,
			liveIdentity: { taskId: TASK, sessionId: SESSION, epoch: EPOCH },
		})
		const acquisition = captured.incident!.reconciliationAcquisition!
		expect(acquisition.classification).toBe("ARMED_UNRELATED_EVENTS_ONLY")
		expect(acquisition.retainedRecordCount).toBeGreaterThan(0)
		expect(acquisition.matchingRecordCount).toBe(0)
		expect(acquisition.subjectLoss).toBe("NOT_OBSERVED")
	})

	it("B5: ARMED_EVICTION_SUBJECT_LOSS_UNKNOWN — an eviction makes absence unattributable", async () => {
		// A retained FOREIGN record is evicted by the shrink. Nothing in the
		// ring matches this subject, and the ring HAS evicted a record: the
		// subject's absence is therefore UNATTRIBUTABLE, never exact loss.
		setReconciliationDiagnosticCaptureBufferSize(1)
		captureReconciliationDiagnostic({
			stage: "reconciliation_registered",
			jobId: "cmd_foreign_evicted",
			ownerSessionId: "foreign-session-c1c1",
		})
		captureReconciliationDiagnostic({
			stage: "reconciliation_attempt",
			jobId: "cmd_foreign_retained",
			ownerSessionId: "foreign-session-c1c1",
			attempt: 1,
		})
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK,
			liveIdentity: { taskId: TASK, sessionId: SESSION, epoch: EPOCH },
		})
		const acquisition = captured.incident!.reconciliationAcquisition!
		expect(acquisition.classification).toBe("ARMED_EVICTION_SUBJECT_LOSS_UNKNOWN")
		expect(acquisition.ringEvictedRecordCount).toBeGreaterThan(0)
		expect(acquisition.subjectLoss).toBe("UNKNOWN")
		expect(acquisition.reason).toBeDefined()
		setReconciliationDiagnosticCaptureBufferSize(512)
	})

	it("B6: ACQUISITION_FAILED — a throwing acquisition is never reported as an empty capture", () => {
		// A retained record makes the acquisition actually RUN; the failing
		// matcher then throws inside the acquisition boundary.
		captureReconciliationDiagnostic({ stage: "reconciliation_registered", jobId: JOB_A, ownerSessionId: SESSION })
		const failed = snapshotReconciliationAcquisition({
			selectionBoundary: "ownerSessionId === subject.sessionId",
			match: () => {
				throw new Error("synthetic acquisition failure")
			},
		})
		expect(failed.classification).toBe("ACQUISITION_FAILED")
		expect(failed.subjectLoss).toBe("UNKNOWN")
		expect(failed.reason).toContain("synthetic acquisition failure")
		const precedence = classifyReconciliationAcquisition({
			armed: true,
			generation: 3,
			selectionBoundary: "x",
			retainedRecordCount: 4,
			matchingRecordCount: 4,
			ringEvictedRecordCount: 0,
			acquisitionFailed: true,
			failureReason: "boom",
		})
		expect(precedence.classification).toBe("ACQUISITION_FAILED")
	})

	it("B7: the snapshot carries the sink generation, and re-arming bumps it", async () => {
		setReconciliationDiagnosticCaptureEnabled(false)
		setReconciliationDiagnosticCaptureEnabled(true)
		const before = getReconciliationDiagnosticCaptureGeneration()
		setReconciliationDiagnosticCaptureEnabled(false)
		setReconciliationDiagnosticCaptureEnabled(true)
		expect(getReconciliationDiagnosticCaptureGeneration()).toBeGreaterThan(before)
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK,
			liveIdentity: { taskId: TASK, sessionId: SESSION, epoch: EPOCH },
		})
		expect(captured.incident!.reconciliationAcquisition?.generation).toBe(getReconciliationDiagnosticCaptureGeneration())
	})

	it("B8: the automatic capture boundary writes the same acquisition snapshot", () => {
		const incident = captureAutomaticIncident({
			identity: identityFor(),
			stage: "completion_held",
			outcome: "unresolved_containment_failure",
			detail: { holdReason: "unresolved_containment_failure", unresolvedContainmentFailureCount: 1 },
			blockingJobIds: [JOB_A],
		})
		expect(incident!.reconciliationAcquisition).toBeDefined()
		expect(incident!.reconciliationAcquisition!.classification).toBe("ARMED_NO_MATCHING_EVENTS")
	})
	it("B9: the acquisition classification survives the REAL export path into the manifest", async () => {
		clearReconciliationDiagnosticRecords()
		captureAutomaticIncident({
			identity: identityFor(),
			stage: "completion_held",
			outcome: "unresolved_containment_failure",
			detail: { holdReason: "unresolved_containment_failure", unresolvedContainmentFailureCount: 1 },
			blockingJobIds: [JOB_A],
		})
		const prepared = await prepareAutomaticIncidentExport({
			context: { globalStorageUri: { fsPath: tmp } },
			activeTaskId: TASK,
			buildIdentity: {
				schemaVersion: 1,
				provenanceVerification: "UNOBSERVED",
				runtimeInstanceId: "extension-host-test",
				extensionVersion: "9.9.9-test",
				hostPlatform: "darwin",
				hostArchitecture: "arm64",
				verificationNote: "c1c1 witness",
			},
		})
		expect(prepared.ok, `export preparation failed: ${prepared.error}`).toBe(true)
		const bundle = prepared.bundle
		if (!bundle) {
			throw new Error("no export bundle was prepared")
		}
		const zipPath = join(tmp, "incident-c1c1.zip")
		await writeAutomaticIncidentZip(bundle, zipPath)
		const outDir = join(tmp, "unzipped")
		execFileSync("unzip", ["-o", "-q", zipPath, "-d", outDir])
		const manifest = JSON.parse(readFileSync(join(outDir, "manifest.json"), "utf8")) as {
			sources: { file: string; acquisitionClassification?: string; acquisitionArmed?: boolean }[]
		}
		const source = manifest.sources.find((s) => s.file === "reconciliation-timeline.jsonl")
		expect(source).toBeDefined()
		expect(source?.acquisitionClassification).toBe("ARMED_NO_MATCHING_EVENTS")
		expect(source?.acquisitionArmed).toBe(true)
	})
})

describe("C — per-blocker causal capsule rather than the 16-newest source quota", () => {})

describe("C — per-blocker causal capsule rather than the 16-newest source quota", () => {
	function bulkRecord(i: number): Record<string, unknown> {
		return {
			sourceId: "model_behavior_trace",
			sequence: i,
			sessionId: SESSION,
			taskId: TASK,
			decision: "tool_selection",
			summary: `the assistant considered candidate tool ${i} and decided to continue the investigation`,
		}
	}
	function sealedEntry(sourceId: string, records: readonly unknown[]): SealedEvidenceSourceEntry {
		return {
			sourceId,
			membership: "canonical",
			armed: true,
			availability: "AVAILABLE",
			identityScope: "TASK_SCOPED",
			acquiredAt: FIXED_NOW,
			recordCount: records.length,
			selectedRecordCount: records.length,
			excludedRecordCount: 0,
			loss: false,
			memberPath: `evidence-${sourceId}.jsonl`,
			records,
		}
	}
	function budgetIncident(blockingJobIds: readonly string[], entries: readonly SealedEvidenceSourceEntry[]): AutomaticIncident {
		const sealed: AutomaticIncidentSealedEvidence = {
			schemaVersion: 1,
			sealedAt: FIXED_NOW,
			acquisitionBoundary: "extension-host realm",
			identityProvenance: "authoritative",
			sources: {
				phaseWriters: [],
				phaseWriterStatus: { availability: "unavailable", recordCount: 0, excludedCount: 0, armed: true },
				continuationSummary: { status: "unavailable", bcaptRecords: [], ccardRecords: [] },
				reconciliationAvailability: "unknown",
				reconciliationExportTimeArming: "disarmed",
				members: [],
				inventory: {
					schemaVersion: 1,
					acquiredAt: FIXED_NOW,
					subject: { taskId: TASK, sessionId: SESSION },
					entries,
				},
			},
		}
		return {
			...minimalIncidentFixture(),
			incidentId: "manual-incident-c1c1-capsule-fixture",
			blockingJobIds: [...blockingJobIds],
			sealedEvidence: sealed,
		}
	}
	function bjlaRetained(candidate: AutomaticIncident): readonly Record<string, unknown>[] {
		return (candidate.sealedEvidence?.sources.inventory?.entries.find(
			(e) => e.sourceId === "background_job_liveness_authority",
		)?.records ?? []) as readonly Record<string, unknown>[]
	}

	it("C1: a blocker's OLDER causal facts survive 16 newer same-session noise rows under byte pressure", () => {
		const causal = [
			{ event: "containment_failure_classified", capturedAt: 1, jobId: JOB_A, ownerSessionId: SESSION },
			{
				event: "containment_ledger_blocking_set",
				capturedAt: 2,
				jobId: JOB_A,
				blockingJobIds: [JOB_A],
				ownerSessionId: SESSION,
			},
			{ event: "containment_terminal_state_published", capturedAt: 3, jobId: JOB_A, ownerSessionId: SESSION },
		]
		const noise = Array.from({ length: 16 }, (_, i) => ({
			event: "job_active_inserted",
			capturedAt: 1_000 + i,
			jobId: `cmd_noise_${i}`,
			ownerSessionId: SESSION,
		}))
		const bulk = Array.from({ length: 9000 }, (_, i) => bulkRecord(i))
		const incident = budgetIncident(
			[JOB_A],
			[sealedEntry("background_job_liveness_authority", [...causal, ...noise]), sealedEntry("model_behavior_trace", bulk)],
		)
		expect(automaticIncidentPersistedByteLength(incident)).toBeGreaterThan(MAX_INCIDENT_BYTES)
		const bounded = enforceManualIncidentByteBound(incident)
		expect(automaticIncidentPersistedByteLength(bounded)).toBeLessThanOrEqual(MAX_INCIDENT_BYTES)
		const retained = bjlaRetained(bounded)
		// RED (C1's 16-newest policy): the three older causal rows were lost
		// because the 16 newer noise rows filled the quota.
		expect(retained.some((r) => r.event === "containment_failure_classified" && r.jobId === JOB_A)).toBe(true)
		expect(retained.some((r) => r.event === "containment_terminal_state_published")).toBe(true)
		expect(retained.some((r) => r.event === "containment_ledger_blocking_set")).toBe(true)
	})

	it("C2: two independent blockers of different ages are BOTH conserved; wrong-session noise never outranks them", () => {
		const causal = [
			{ event: "containment_failure_classified", capturedAt: 1, jobId: JOB_A, ownerSessionId: SESSION },
			{ event: "containment_failure_classified", capturedAt: 500, jobId: JOB_B, ownerSessionId: SESSION },
		]
		const noise = Array.from({ length: 16 }, (_, i) => ({
			event: "job_active_inserted",
			capturedAt: 1_000 + i,
			jobId: `cmd_noise_${i}`,
			ownerSessionId: SESSION,
		}))
		const foreign = Array.from({ length: 6 }, (_, i) => ({
			event: "containment_failure_classified",
			capturedAt: 2_000 + i,
			jobId: JOB_A,
			ownerSessionId: "foreign-session-c1c1",
		}))
		const bulk = Array.from({ length: 9000 }, (_, i) => bulkRecord(i))
		const records = [...causal, ...noise, ...foreign]
		const incident = budgetIncident(
			[JOB_A, JOB_B],
			[sealedEntry("background_job_liveness_authority", records), sealedEntry("model_behavior_trace", bulk)],
		)
		const bounded = enforceManualIncidentByteBound(incident)
		const retained = bjlaRetained(bounded)
		const jobs = new Set(retained.filter((r) => r.event === "containment_failure_classified").map((r) => r.jobId))
		expect(jobs.has(JOB_A)).toBe(true)
		expect(jobs.has(JOB_B)).toBe(true)
		// The CAPSULE SELECTION never prefers a foreign-session row over the
		// subject's own, even when its job id matches a blocker.
		const selection = selectCausalCapsule(incident, records, 16)
		const chosen = selection.indices.map((i) => records[i])
		expect(chosen.length).toBeGreaterThan(0)
		expect(chosen.every((r) => r.ownerSessionId === SESSION)).toBe(true)
		expect(chosen.some((r) => r.event === "containment_failure_classified" && r.jobId === JOB_A)).toBe(true)
		expect(chosen.some((r) => r.event === "containment_failure_classified" && r.jobId === JOB_B)).toBe(true)
	})

	it("C3: selection is deterministic, repeated selection is identical, and the persisted bytes stay bounded", () => {
		const causal = [{ event: "containment_failure_classified", capturedAt: 1, jobId: JOB_A, ownerSessionId: SESSION }]
		const noise = Array.from({ length: 16 }, (_, i) => ({
			event: "job_active_inserted",
			capturedAt: 1_000 + i,
			jobId: `cmd_noise_${i}`,
			ownerSessionId: SESSION,
		}))
		const bulk = Array.from({ length: 9000 }, (_, i) => bulkRecord(i))
		const incident = budgetIncident(
			[JOB_A],
			[sealedEntry("background_job_liveness_authority", [...causal, ...noise]), sealedEntry("model_behavior_trace", bulk)],
		)
		const first = enforceManualIncidentByteBound(incident)
		const second = enforceManualIncidentByteBound(incident)
		expect(bjlaRetained(first).map((r) => r.event)).toEqual(bjlaRetained(second).map((r) => r.event))
		expect(automaticIncidentPersistedByteLength(first)).toBeLessThanOrEqual(MAX_INCIDENT_BYTES)
		expect(first.loss.incidentSnapshotTruncations).toBeGreaterThan(0)
		expect(first.loss.loss).toBe(true)
	})

	it("C4: excess blockers beyond the quota record WHICH identities are missing, with explicit membership", () => {
		const blockers = Array.from({ length: 20 }, (_, i) => `cmd_blocker_${i}`)
		const records = blockers.map((jobId, i) => ({
			event: "containment_failure_classified",
			capturedAt: i + 1,
			jobId,
			ownerSessionId: SESSION,
		}))
		const incident = budgetIncident(blockers, [sealedEntry("background_job_liveness_authority", records)])
		const selection = selectCausalCapsule(incident, records, 16)
		expect(selection.membershipKnown).toBe(true)
		expect(selection.indices.length).toBe(16)
		// The quota is 16: 4 blocker identities are explicitly reported missing.
		expect(selection.omittedBlockerJobIds.length).toBe(4)
		expect(new Set([...selection.indices.map((i) => records[i].jobId)])).toEqual(
			new Set(blockers.filter((id) => !selection.omittedBlockerJobIds.includes(id))),
		)
	})

	it("C5: unknown blocking membership is preserved as unknown — no job identity is invented", () => {
		const records = [
			{ event: "containment_failure_classified", capturedAt: 1, jobId: JOB_A, ownerSessionId: SESSION },
			{ event: "job_active_inserted", capturedAt: 2, jobId: "cmd_other", ownerSessionId: SESSION },
		]
		const incident = budgetIncident([], [sealedEntry("background_job_liveness_authority", records)])
		const selection = selectCausalCapsule(incident, records, 16)
		expect(selection.membershipKnown).toBe(false)
		expect(selection.omittedBlockerJobIds).toEqual([])
		// The session's own causal rows are still preferred over unrelated rows.
		expect(selection.indices.length).toBeGreaterThan(0)
	})
})
