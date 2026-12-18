/**
 * ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1 — W1 RED witness.
 *
 * F1  the guarded reconciliation sink records the bounded recovery
 *     lifecycle but the incident capture/export does not join a manual
 *     report's session-scoped lifecycle, and a pre-hold lifecycle is
 *     never replayed into an incident when the hold opens it.
 * F2  a POSITIVE unresolved-containment count with an ABSENT blocking
 *     identity set is exported as known-empty, not UNKNOWN membership.
 * F3  the retained historical flight-recorder hold
 *     (`completion_attempt`/`held`) and committed `resumable` phase are
 *     not recognised by the summary build.
 * F4  the per-incident byte budget drains scarce CAUSAL evidence while
 *     retaining the bulk telemetry stream.
 *
 * Production seams exercised: captureReconciliationDiagnostic (sink),
 * captureAutomaticIncident / captureManualIncident, the CFPR01 protected
 * store, buildAutomaticIncidentSummary, readContainmentProvenanceFor…,
 * enforceManualIncidentByteBound.
 * Stimuli are synthetic; the F3 hold/phase rows are AUTHENTIC_HISTORICAL_REPLAY
 * from the parent sanitized fixture slice.
 */

import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	type AutomaticIncident,
	type AutomaticIncidentIdentity,
	automaticIncidentPersistedByteLength,
	buildAutomaticIncidentSummary,
	captureAutomaticIncident,
	clearAutomaticIncidents,
	getAutomaticIncidentForTask,
	MAX_INCIDENT_BYTES,
	setAutomaticIncidentCaptureEnabled,
	setAutomaticIncidentCaptureMode,
} from "@/sdk/automatic-incident-capture"
import { readContainmentProvenanceForBlockingJobs } from "@/sdk/automatic-incident-containment-provenance"
import {
	captureBackgroundJobLivenessAuthorityRecord,
	clearBackgroundJobLivenessAuthorityCaptureRecords,
	clearBackgroundJobLivenessAuthorityProvenanceStore,
	setBackgroundJobLivenessAuthorityCaptureEnabled,
} from "@/sdk/background-job-liveness-authority"
import type { AutomaticIncidentSealedEvidence, SealedEvidenceSourceEntry } from "@/sdk/incident-sealed-evidence"
import { captureManualIncident, clearManualIncidents, enforceManualIncidentByteBound } from "@/sdk/manual-incident-capture"
import {
	captureReconciliationDiagnostic,
	classifyReconciliation,
	clearReconciliationDiagnosticRecords,
	getReconciliationDiagnosticRecords,
	setReconciliationDiagnosticCaptureBufferSize,
	setReconciliationDiagnosticCaptureEnabled,
} from "@/sdk/reconciliation-diagnostic-capture"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const TASK = "1797592521942_ggade"
const SESSION = "1797592521942_ggade"
const EPOCH = 18
const JOB = "cmd_mxswwusqasxganmb"
const BARRIER = "barrier-coord-1-1797592521942_ggade-1797592521942_ggade-18-17"

let tmp: string

beforeEach(() => {
	tmp = mkdtempSync(join(tmpdir(), "crlec01-"))
	clearAutomaticIncidents()
	clearManualIncidents()
	clearReconciliationDiagnosticRecords()
	setReconciliationDiagnosticCaptureBufferSize(512)
	clearBackgroundJobLivenessAuthorityCaptureRecords()
	clearBackgroundJobLivenessAuthorityProvenanceStore()
	setAutomaticIncidentCaptureEnabled(true)
	setAutomaticIncidentCaptureMode("detailed")
	setReconciliationDiagnosticCaptureEnabled(true)
	setBackgroundJobLivenessAuthorityCaptureEnabled(true)
})

afterEach(() => {
	setReconciliationDiagnosticCaptureBufferSize(512)
	setAutomaticIncidentCaptureEnabled(false)
	setAutomaticIncidentCaptureMode("minimal")
	setReconciliationDiagnosticCaptureEnabled(false)
	setBackgroundJobLivenessAuthorityCaptureEnabled(false)
	clearAutomaticIncidents()
	clearManualIncidents()
	clearReconciliationDiagnosticRecords()
	clearBackgroundJobLivenessAuthorityCaptureRecords()
	clearBackgroundJobLivenessAuthorityProvenanceStore()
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

/** Flush the lazy-import microtasks of the sink join. */
async function flush(): Promise<void> {
	await new Promise((resolve) => setTimeout(resolve, 20))
}

describe("F1 — the guarded sink lifecycle is joined into the incident (R1)", () => {
	it("F1-automatic: a reconciliation lifecycle recorded BEFORE the hold reaches the incident", async () => {
		captureReconciliationDiagnostic({
			stage: "reconciliation_registered",
			jobId: JOB,
			ownerSessionId: SESSION,
			originalPgid: 4242,
			originalFailure: "substrate_alive",
			restoredTerminalClass: "exited",
		})
		captureReconciliationDiagnostic({
			stage: "reconciliation_exhausted",
			jobId: JOB,
			ownerSessionId: SESSION,
			attempt: 20,
			exhaustionReason: "observation_horizon_exceeded",
		})
		await flush()

		captureAutomaticIncident({
			identity: identityFor(),
			stage: "completion_held",
			outcome: "unresolved_containment_failure",
			detail: { holdReason: "unresolved_containment_failure", unresolvedContainmentFailureCount: 1 },
			blockingJobIds: [JOB],
		})
		await flush()
		const incident = getAutomaticIncidentForTask(TASK)!
		const summary = buildAutomaticIncidentSummary(incident)
		expect(summary.reconciliation.exhausted).toBe(1)
		expect(summary.reconciliation.unknown).toBe(0)
	})

	it("F1-manual: a manual report carries the session-scoped reconciliation lifecycle", async () => {
		captureReconciliationDiagnostic({
			stage: "reconciliation_registered",
			jobId: JOB,
			ownerSessionId: SESSION,
			originalPgid: 4242,
			originalFailure: "substrate_alive",
		})
		captureReconciliationDiagnostic({
			stage: "reconciliation_exhausted",
			jobId: JOB,
			ownerSessionId: SESSION,
			attempt: 20,
			exhaustionReason: "observation_horizon_exceeded",
		})
		await flush()

		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK,
			liveIdentity: { taskId: TASK, sessionId: SESSION, epoch: EPOCH },
		})
		expect(captured.incident).toBeDefined()
		const timeline = captured.incident!.reconciliationTimeline as readonly { scope?: string; stage?: string }[]
		expect(timeline.length).toBeGreaterThan(0)
		expect(timeline.every((r) => r.scope === "SESSION_SCOPED" || r.scope === "EXACT_BOUNDARY")).toBe(true)
		expect(timeline.some((r) => r.stage === "reconciliation_exhausted")).toBe(true)
	})
})

describe("F2 — positive count with missing membership is UNKNOWN, not known-empty (R2)", () => {
	const seedProtected = (jobId: string) => {
		captureBackgroundJobLivenessAuthorityRecord({
			event: "containment_failure_classified",
			capturedAt: 1_700_000_000_000,
			managerInstance: "M2",
			hostInstance: "host-1",
			jobId,
			ownerSessionId: SESSION,
			pid: 4242,
			pgid: 4242,
			postcondition: "alive",
			osErrorCode: "EPERM",
			containmentFailed: "substrate_eperm",
			jobState: "containment_failed",
		} as never)
		captureBackgroundJobLivenessAuthorityRecord({
			event: "containment_terminal_state_published",
			capturedAt: 1_700_000_000_001,
			managerInstance: "M2",
			hostInstance: "host-1",
			jobId,
			ownerSessionId: SESSION,
			publishedState: "containment_failed",
		} as never)
	}

	it("F2-complete: positive count + same-boundary membership joins exact protected provenance", () => {
		seedProtected(JOB)
		captureAutomaticIncident({
			identity: identityFor(),
			stage: "completion_held",
			outcome: "unresolved_containment_failure",
			detail: { unresolvedContainmentFailureCount: 1 },
			blockingJobIds: [JOB],
		})
		const provenance = readContainmentProvenanceForBlockingJobs([JOB])
		expect(provenance.status).toBe("available")
		expect(provenance.requestedJobIds).toEqual([JOB])
		expect(provenance.jobs[0].availability).toBe("JOIN_COMPLETE")
	})

	it("F2-unknown: positive count + MISSING membership is UNKNOWN, not known-empty", () => {
		captureAutomaticIncident({
			identity: identityFor(),
			stage: "completion_held",
			outcome: "unresolved_containment_failure",
			detail: { unresolvedContainmentFailureCount: 1 },
			blockingJobIds: [],
		})
		const incident = getAutomaticIncidentForTask(TASK)!
		const summary = buildAutomaticIncidentSummary(incident)
		expect(summary.hold.blockingJobCount).toBe(1)
		expect((summary.hold as { blockingMembership?: string }).blockingMembership).toBe("UNKNOWN")
		const provenance = readContainmentProvenanceForBlockingJobs(incident.blockingJobIds, undefined, {
			holdCount: 1,
		})
		expect(provenance.status).toBe("UNAVAILABLE_FROM_TRACE")
		expect((provenance as { blockingMembership?: string }).blockingMembership).toBe("UNKNOWN")
		expect(provenance.reason).not.toBe(
			"the incident names no blocking job, so there is no protected containment evidence to join",
		)
	})

	it("F2-empty: an observed zero count is KNOWN_EMPTY (distinct from UNKNOWN)", () => {
		captureAutomaticIncident({
			identity: identityFor(),
			stage: "completion_held",
			outcome: "no_blockers",
			detail: { unresolvedContainmentFailureCount: 0 },
			blockingJobIds: [],
		})
		const summary = buildAutomaticIncidentSummary(getAutomaticIncidentForTask(TASK)!)
		expect((summary.hold as { blockingMembership?: string }).blockingMembership).toBe("KNOWN_EMPTY")
	})
})

describe("F3 — historical hold / committed phase recognised by the summary build (R3)", () => {
	// AUTHENTIC_HISTORICAL_REPLAY: the parent sanitized hold slice and phase
	// writer rows. The epoch/barrier identity is exact.
	const holdSlice = [
		{
			eventSeq: 16253,
			timestamp: "2026-12-18T11:37:47.469Z",
			stage: "completion_attempt",
			outcome: "held",
			taskId: TASK,
			sessionId: SESSION,
			epoch: EPOCH,
			barrierId: BARRIER,
			coordinatorInstanceId: "coord-1",
			predicates: { unresolvedContainmentFailureCount: 1 },
			detail: { holdReason: "unresolved_containment_failure" },
		},
		{
			eventSeq: 16255,
			timestamp: "2026-12-18T11:37:47.469Z",
			stage: "barrier_registration",
			outcome: "held_phase_published",
			taskId: TASK,
			sessionId: SESSION,
			epoch: EPOCH,
			barrierId: BARRIER,
			phaseWriter: "session-event-bcb-hold-resumable",
			phase: "resumable",
		},
	]
	const phaseWriterRow = {
		writerId: "session-event-bcb-hold-resumable",
		taskId: TASK,
		epoch: EPOCH,
		previousPhase: "streaming",
		requestedPhase: "resumable",
		committedPhase: "resumable",
		capturedAt: 1_797_592_667_470,
	}
	const entry = (sourceId: string, records: readonly unknown[]): SealedEvidenceSourceEntry => ({
		sourceId,
		membership: "canonical",
		armed: true,
		availability: "AVAILABLE",
		identityScope: "TASK_SCOPED",
		acquiredAt: "2026-12-18T11:37:47.500Z",
		recordCount: records.length,
		selectedRecordCount: records.length,
		excludedRecordCount: 0,
		loss: false,
		memberPath: `evidence-${sourceId}.jsonl`,
		records,
	})
	const sealed: AutomaticIncidentSealedEvidence = {
		schemaVersion: 1,
		sealedAt: "2026-12-18T11:37:47.500Z",
		acquisitionBoundary: "extension-host realm",
		identityProvenance: "authoritative",
		sources: {
			phaseWriters: [phaseWriterRow],
			phaseWriterStatus: { availability: "available", recordCount: 1, excludedCount: 0, armed: true },
			continuationSummary: { status: "unavailable", bcaptRecords: [], ccardRecords: [] },
			reconciliationAvailability: "unknown",
			reconciliationExportTimeArming: "disarmed",
			members: [],
			inventory: {
				schemaVersion: 1,
				acquiredAt: "2026-12-18T11:37:47.500Z",
				subject: { taskId: TASK, sessionId: SESSION },
				entries: [
					entry("completion_incident_flight_recorder", holdSlice),
					entry("turn_state_writer_provenance", [phaseWriterRow]),
				],
			},
		},
	}
	const now = "2026-12-18T11:37:47.500Z"
	const incident: AutomaticIncident = {
		schemaVersion: 1,
		incidentId: "manual-incident-mxswzf0z-1-11cnke",
		identity: {
			sessionId: SESSION,
			taskId: TASK,
			epoch: "UNOBSERVED",
			barrierId: "UNOBSERVED",
			coordinatorInstanceId: "UNOBSERVED",
			extensionHostInstanceId: "host-1",
		},
		openedAt: now,
		updatedAt: now,
		trigger: "manual_operator_report",
		revision: 1,
		observations: [
			{
				schemaVersion: 1,
				stage: "manual_operator_report",
				outcome: "operator_observed",
				timestamp: now,
				observationCount: 1,
				firstSeenAt: now,
				lastSeenAt: now,
				dedupKey: "manual|fixture",
				detail: { holdReason: "operator_reported" },
			},
		],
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
		sealedEvidence: sealed,
	}

	it("F3 — retained hold and committed resumable phase recognised, live snapshot stays unknown", () => {
		const summary = buildAutomaticIncidentSummary(incident)
		expect(summary.historicalTaskEvidence?.completionHoldObserved).toBe(true)
		expect(summary.historicalTaskEvidence?.observedCommittedPhases).toContain("resumable")
		expect(summary.observedPhase).toBe("UNOBSERVED")
		expect(summary.completionCommitted).toBe("UNOBSERVED")
		expect(summary.observed.join(" ")).toContain("completion hold was observed for this task")
		expect(summary.notEstablished.join(" ")).not.toContain("neither a completion hold")
	})
})

describe("Q-matrix — outcomes, membership, identity collision, sink states", () => {
	it("Q03/Q06: every lifecycle outcome is conserved once; foreign owner/job never joins", async () => {
		const stages = [
			{
				stage: "reconciliation_registered",
				jobId: JOB,
				ownerSessionId: SESSION,
				originalPgid: 4242,
				originalFailure: "substrate_alive",
			},
			{ stage: "reconciliation_skipped", jobId: JOB, ownerSessionId: SESSION, skipReason: "capacity_exceeded" },
			{ stage: "reconciliation_attempt", jobId: JOB, ownerSessionId: SESSION, attempt: 1, postcondition: "alive" },
			{ stage: "reconciliation_resolved", jobId: JOB, ownerSessionId: SESSION, attempt: 2, postcondition: "gone" },
			{
				stage: "reconciliation_exhausted",
				jobId: JOB,
				ownerSessionId: SESSION,
				attempt: 20,
				exhaustionReason: "observation_horizon_exceeded",
			},
			{ stage: "reconciliation_cancelled", jobId: JOB, ownerSessionId: SESSION },
		] as const
		for (const s of stages) captureReconciliationDiagnostic(s as never)
		// Identity-collision controls: a foreign owner for the SAME job and a
		// foreign job for the SAME owner must never join.
		captureReconciliationDiagnostic({
			stage: "reconciliation_exhausted",
			jobId: JOB,
			ownerSessionId: "foreign-session",
			attempt: 20,
		})
		captureReconciliationDiagnostic({
			stage: "reconciliation_exhausted",
			jobId: "cmd_foreign_job",
			ownerSessionId: SESSION,
			attempt: 20,
		})
		await flush()
		captureAutomaticIncident({
			identity: identityFor(),
			stage: "completion_held",
			outcome: "unresolved_containment_failure",
			detail: { unresolvedContainmentFailureCount: 1 },
			blockingJobIds: [JOB],
		})
		await flush()
		const incident = getAutomaticIncidentForTask(TASK)!
		const timeline = incident.reconciliationTimeline as readonly { stage?: string; jobId?: string }[]
		expect(timeline.map((r) => r.stage).sort()).toEqual([...stages.map((s) => s.stage)].sort())
		expect(timeline.every((r) => r.jobId === JOB)).toBe(true)
		const summary = buildAutomaticIncidentSummary(incident)
		expect(summary.reconciliation.resolved).toBe(1)
		expect(summary.reconciliation.exhausted).toBe(1)
		// A second capture replays the SAME retained sink: no fabricated duplicates.
		const before = incident.reconciliationTimeline.length
		captureAutomaticIncident({
			identity: identityFor(),
			stage: "completion_held",
			outcome: "unresolved_containment_failure",
			detail: { unresolvedContainmentFailureCount: 1 },
			blockingJobIds: [JOB],
		})
		await flush()
		expect(getAutomaticIncidentForTask(TASK)!.reconciliationTimeline.length).toBe(before)
	})

	it("Q05: positive count with a PARTIAL identity set is PARTIAL, not complete", () => {
		captureAutomaticIncident({
			identity: identityFor(),
			stage: "completion_held",
			outcome: "unresolved_containment_failure",
			detail: { unresolvedContainmentFailureCount: 2 },
			blockingJobIds: [JOB],
		})
		const summary = buildAutomaticIncidentSummary(getAutomaticIncidentForTask(TASK)!)
		expect(summary.hold.blockingJobCount).toBe(2)
		expect(summary.hold.blockingMembership).toBe("PARTIAL")
		expect(readContainmentProvenanceForBlockingJobs([], undefined, { holdCount: 0 }).blockingMembership).toBe("KNOWN_EMPTY")
		expect(readContainmentProvenanceForBlockingJobs([], undefined, { holdCount: 1 }).blockingMembership).toBe("UNKNOWN")
	})

	it("Q06: a manual report excludes foreign-session lifecycle, keeps its own", async () => {
		captureReconciliationDiagnostic({
			stage: "reconciliation_registered",
			jobId: JOB,
			ownerSessionId: "foreign-session",
			originalPgid: 4242,
			originalFailure: "substrate_alive",
		})
		captureReconciliationDiagnostic({
			stage: "reconciliation_registered",
			jobId: JOB,
			ownerSessionId: SESSION,
			originalPgid: 4242,
			originalFailure: "substrate_alive",
		})
		await flush()
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK,
			liveIdentity: { taskId: TASK, sessionId: SESSION, epoch: EPOCH },
		})
		const timeline = captured.incident!.reconciliationTimeline as readonly {
			ownerSessionId?: string
			scope?: string
		}[]
		expect(timeline.length).toBe(1)
		expect(timeline.every((r) => r.ownerSessionId === SESSION && r.scope === "SESSION_SCOPED")).toBe(true)
	})

	it("Q08: no captured hold observation vs unavailable capture vs historical hold stay distinct", () => {
		captureAutomaticIncident({
			identity: identityFor(),
			stage: "manual_operator_report",
			outcome: "operator_observed",
			detail: { holdReason: "operator_reported" },
		})
		const summary = buildAutomaticIncidentSummary(getAutomaticIncidentForTask(TASK)!)
		expect(summary.observed.join(" ")).not.toContain("completion hold was observed for this task")
		expect(summary.notEstablished.join(" ")).toContain("No completion hold observation was captured for this incident.")
		expect(summary.completionCommitted).toBe("UNOBSERVED")
	})

	it("Q09: disabled sink, armed-no-events, evicted records and observed outcomes are distinct", () => {
		setReconciliationDiagnosticCaptureEnabled(false)
		captureReconciliationDiagnostic({
			stage: "reconciliation_registered",
			jobId: JOB,
			ownerSessionId: SESSION,
			originalPgid: 4242,
			originalFailure: "substrate_alive",
		})
		expect(getReconciliationDiagnosticRecords().length).toBe(0)
		setReconciliationDiagnosticCaptureEnabled(true)
		expect(getReconciliationDiagnosticRecords().length).toBe(0)
		expect(classifyReconciliation([])).toBe("UNAVAILABLE_FROM_TRACE")
		setReconciliationDiagnosticCaptureBufferSize(2)
		captureReconciliationDiagnostic({
			stage: "reconciliation_registered",
			jobId: JOB,
			ownerSessionId: SESSION,
			originalPgid: 1,
			originalFailure: "substrate_alive",
		})
		captureReconciliationDiagnostic({ stage: "reconciliation_attempt", jobId: JOB, ownerSessionId: SESSION, attempt: 1 })
		captureReconciliationDiagnostic({
			stage: "reconciliation_exhausted",
			jobId: JOB,
			ownerSessionId: SESSION,
			attempt: 2,
			exhaustionReason: "attempt_budget_exhausted",
		})
		const ring = getReconciliationDiagnosticRecords()
		expect(ring.length).toBe(2)
		expect(ring.map((r) => r.stage)).toEqual(["reconciliation_attempt", "reconciliation_exhausted"])
		expect(classifyReconciliation(ring)).toBe("EXHAUSTED_NON_GONE")
		setReconciliationDiagnosticCaptureBufferSize(512)
	})
})

describe("F4 — the byte budget conserves the minimum causal capsule (R4)", () => {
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
	function causalRow(event: string, i: number): Record<string, unknown> {
		return { event, capturedAt: 1_700_000_000_000 + i, jobId: JOB, ownerSessionId: SESSION }
	}
	function sealedEntry(sourceId: string, records: readonly unknown[]): SealedEvidenceSourceEntry {
		return {
			sourceId,
			membership: "canonical",
			armed: true,
			availability: "AVAILABLE",
			identityScope: "TASK_SCOPED",
			acquiredAt: "2026-12-18T11:37:47.500Z",
			recordCount: records.length,
			selectedRecordCount: records.length,
			excludedRecordCount: 0,
			loss: false,
			memberPath: `evidence-${sourceId}.jsonl`,
			records,
		}
	}

	it("F4 — causal provenance/lifecycle rows survive while bulk telemetry absorbs the pressure", () => {
		const causal = [
			causalRow("job_active_inserted", 0),
			causalRow("containment_failure_classified", 1),
			causalRow("containment_terminal_state_published", 2),
			causalRow("command_job_containment_reconciled", 3),
			causalRow("containment_ledger_blocking_set", 4),
		]
		const bulk = Array.from({ length: 9000 }, (_, i) => bulkRecord(i))
		const sealed: AutomaticIncidentSealedEvidence = {
			schemaVersion: 1,
			sealedAt: "2026-12-18T11:37:47.500Z",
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
					acquiredAt: "2026-12-18T11:37:47.500Z",
					subject: { taskId: TASK, sessionId: SESSION },
					entries: [
						sealedEntry("background_job_liveness_authority", causal),
						sealedEntry("model_behavior_trace", bulk),
					],
				},
			},
		}
		const now = "2026-12-18T11:37:47.500Z"
		const incident: AutomaticIncident = {
			schemaVersion: 1,
			incidentId: "manual-incident-budget-fixture",
			identity: {
				sessionId: SESSION,
				taskId: TASK,
				epoch: EPOCH,
				barrierId: BARRIER,
				coordinatorInstanceId: "coord-1",
				extensionHostInstanceId: "host-1",
			},
			openedAt: now,
			updatedAt: now,
			trigger: "manual_operator_report",
			revision: 1,
			observations: [
				{
					schemaVersion: 1,
					stage: "manual_operator_report",
					outcome: "operator_observed",
					timestamp: now,
					observationCount: 1,
					firstSeenAt: now,
					lastSeenAt: now,
					dedupKey: "manual|budget",
					detail: { holdReason: "operator_reported" },
				},
			],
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
			sealedEvidence: sealed,
		}
		expect(automaticIncidentPersistedByteLength(incident)).toBeGreaterThan(MAX_INCIDENT_BYTES)

		const bounded = enforceManualIncidentByteBound(incident)
		expect(automaticIncidentPersistedByteLength(bounded)).toBeLessThanOrEqual(MAX_INCIDENT_BYTES)

		const entries = bounded.sealedEvidence?.sources.inventory?.entries ?? []
		const bjla = entries.find((e) => e.sourceId === "background_job_liveness_authority")
		const retained = (bjla?.records ?? []) as readonly { event?: string }[]
		expect(retained.length).toBeGreaterThan(0)
		expect(retained.some((r) => r.event === "containment_ledger_blocking_set")).toBe(true)
		expect(retained.some((r) => r.event === "containment_failure_classified")).toBe(true)
	})

	it("Q11: multiple blockers are deterministically conserved under budget pressure", () => {
		const JOB_B = "cmd_second_blocker"
		const causal = [
			{ event: "containment_failure_classified", capturedAt: 1, jobId: JOB, ownerSessionId: SESSION },
			{ event: "containment_failure_classified", capturedAt: 2, jobId: JOB_B, ownerSessionId: SESSION },
			{ event: "containment_ledger_blocking_set", capturedAt: 3, jobId: JOB, ownerSessionId: SESSION },
			{ event: "containment_ledger_blocking_set", capturedAt: 4, jobId: JOB_B, ownerSessionId: SESSION },
		]
		const bulk = Array.from({ length: 9000 }, (_, i) => bulkRecord(i))
		const sealed: AutomaticIncidentSealedEvidence = {
			schemaVersion: 1,
			sealedAt: "2026-12-18T11:37:47.500Z",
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
					acquiredAt: "2026-12-18T11:37:47.500Z",
					subject: { taskId: TASK, sessionId: SESSION },
					entries: [
						sealedEntry("background_job_liveness_authority", causal),
						sealedEntry("model_behavior_trace", bulk),
					],
				},
			},
		}
		const now = "2026-12-18T11:37:47.500Z"
		const incident: AutomaticIncident = {
			schemaVersion: 1,
			incidentId: "manual-incident-budget-multi",
			identity: {
				sessionId: SESSION,
				taskId: TASK,
				epoch: EPOCH,
				barrierId: BARRIER,
				coordinatorInstanceId: "coord-1",
				extensionHostInstanceId: "host-1",
			},
			openedAt: now,
			updatedAt: now,
			trigger: "manual_operator_report",
			revision: 1,
			observations: [
				{
					schemaVersion: 1,
					stage: "manual_operator_report",
					outcome: "operator_observed",
					timestamp: now,
					observationCount: 1,
					firstSeenAt: now,
					lastSeenAt: now,
					dedupKey: "manual|multi",
					detail: { holdReason: "operator_reported" },
				},
			],
			blockingJobIds: [JOB, JOB_B],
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
			sealedEvidence: sealed,
		}
		expect(automaticIncidentPersistedByteLength(incident)).toBeGreaterThan(MAX_INCIDENT_BYTES)
		const first = enforceManualIncidentByteBound(incident)
		const second = enforceManualIncidentByteBound(incident)
		const retained = (candidate: AutomaticIncident) =>
			(candidate.sealedEvidence?.sources.inventory?.entries.find((e) => e.sourceId === "background_job_liveness_authority")
				?.records ?? []) as readonly { jobId?: string; event?: string }[]
		expect(automaticIncidentPersistedByteLength(first)).toBeLessThanOrEqual(MAX_INCIDENT_BYTES)
		expect(retained(first).map((r) => `${r.event}|${r.jobId}`)).toEqual(retained(second).map((r) => `${r.event}|${r.jobId}`))
		const jobs = new Set(retained(first).map((r) => r.jobId))
		expect(jobs.has(JOB)).toBe(true)
		expect(jobs.has(JOB_B)).toBe(true)
	})
})
