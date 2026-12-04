/**
 * ACT-CLINEMM-TEL-04-INCIDENT-CAPTURE-INTEGRITY-01 (W2).
 *
 * The LEGACY / CANONICAL evidence INTERPRETATION witnesses.
 *
 * They drive the REAL production seams:
 *
 *   - `captureManualIncident` (the capture + seal),
 *   - `buildAutomaticIncidentSummary` (the legacy summary), and
 *   - `buildAutomaticIncidentExportBundle` (the manifest),
 *
 * with SYNTHETIC records injected into the production collector rings.
 * Every observation is `SYNTHETIC_REAL`.
 *
 * This is NOT a live dogfood UI qualification.
 */

import {
	clearCompletionIncidentRecorder,
	recordCompletionIncident,
	resetCompletionIncidentRecorderForTests,
	setCompletionIncidentFlightRecorderEnabled,
} from "@shared/completion-incident-flight-recorder"
import {
	clearTurnStateWriterProvenanceDiagnostic,
	disableTurnStateWriterProvenanceDiagnostic,
	enableTurnStateWriterProvenanceDiagnostic,
} from "@shared/turn-state-writer-provenance"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { buildAutomaticIncidentSummary } from "@/sdk/automatic-incident-capture"
import { buildAutomaticIncidentExportBundle } from "@/sdk/automatic-incident-export"
import {
	captureContinuationCardinalityAuthorityRecord,
	clearContinuationCardinalityAuthorityCapture,
	setContinuationCardinalityAuthorityCaptureEnabled,
} from "@/sdk/continuation-cardinality-authority"
import { buildIncidentGapReport, buildIncidentOmissions, hasActualRecordLoss } from "@/sdk/incident-gap-report"
import { captureManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const TASK_A = "task-tel04-w2-a"
const SESSION_A = "session-tel04-w2-a"
const EPOCH_A = 2

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-tel04-w2",
	extensionVersion: "0.0.0-tel04-w2",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
}

/**
 * Seed the flight recorder with a completion HOLD, a CONTINUATION and
 * a committed completion for the subject task.
 */
const seedHistoricalLifecycle = (taskId: string, sessionId: string, epoch: number) => {
	recordCompletionIncident({
		stage: "completion_authority",
		outcome: "withheld",
		sessionId,
		taskId,
		epoch,
	})
	recordCompletionIncident({
		stage: "continuation",
		outcome: "enqueue_attempted",
		sessionId,
		taskId,
		epoch,
	})
	recordCompletionIncident({
		stage: "completion_authority",
		outcome: "committed",
		sessionId,
		taskId,
		epoch,
	})
}

/**
 * Seed the canonical per-task completion-commit assertion.
 */
const seedCompletionCommit = (taskId: string, sessionId: string) =>
	captureContinuationCardinalityAuthorityRecord({
		stage: "task_completion_committed",
		sessionId,
		taskId,
	})

beforeEach(() => {
	// The reset restores a PRISTINE recorder, so the recorder is armed
	// AFTER the reset: a disarmed recorder records nothing at all.
	resetCompletionIncidentRecorderForTests()
	setCompletionIncidentFlightRecorderEnabled(true)
	clearTurnStateWriterProvenanceDiagnostic()
	enableTurnStateWriterProvenanceDiagnostic()
	clearContinuationCardinalityAuthorityCapture()
	setContinuationCardinalityAuthorityCaptureEnabled(true)
	clearManualIncidents()
})

afterEach(() => {
	clearCompletionIncidentRecorder()
	resetCompletionIncidentRecorderForTests()
	clearTurnStateWriterProvenanceDiagnostic()
	clearContinuationCardinalityAuthorityCapture()
	clearManualIncidents()
})

describe("TEL-04 W2 — an OMISSION is not a LOSS", () => {
	it("an unavailable armed source is an OMISSION: no record was lost", async () => {
		// The turn-state writer provenance is ARMED but holds no record
		// for the subject: the evidence was never acquired.
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const incident = captured.incident!

		expect(incident.loss.exportOmissions).toBeGreaterThan(0)
		// The record was NOT destroyed: no eviction, no truncation, no
		// persistence failure.
		expect(incident.loss.incidentSnapshotTruncations).toBe(0)
		expect(incident.loss.cifrEvictedRecords).toBe(0)
		expect(incident.loss.cifrCapsuleDroppedRecords).toBe(0)
		expect(incident.loss.cifrCheckpointTruncatedRecords).toBe(0)
		expect(incident.loss.persistenceFailures).toBe(0)
		// So NO loss is established.
		expect(incident.loss.loss).toBe(false)
	})

	it("the capture is still reported as INCOMPLETE: the gaps are visible", async () => {
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: async () => ({ succeeded: true, bytes: 1 }),
		})
		// The stage still says the capture was partial...
		expect(captured.stage).toBe("partial_capture")
		expect(captured.unavailableSourceCount).toBeGreaterThan(0)
		// ...and the omissions are NAMED.
		const omissions = buildIncidentOmissions(captured.incident!)
		expect(omissions.length).toBeGreaterThan(0)
		for (const omission of omissions) {
			expect(omission.armed).toBe(true)
			expect(omission.selectedRecordCount).toBe(0)
			expect(omission.recordLoss).toBe(false)
			expect(["EXACT_SUBJECT", "TASK_SCOPED"]).toContain(omission.identityScope)
		}
	})

	it("a DISABLED collector is NOT a gap", async () => {
		disableTurnStateWriterProvenanceDiagnostic()
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const report = buildIncidentGapReport(captured.incident!)
		const disabled = report.find((gap) => gap.sourceId === "turn_state_writer_provenance")
		expect(disabled).toBeDefined()
		expect(disabled?.armed).toBe(false)
		expect(disabled?.omission).toBe(false)
	})

	it("a PRIVACY-EXCLUDED collector is NOT a gap", async () => {
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const report = buildIncidentGapReport(captured.incident!)
		// The excluded source is not even part of the gap report.
		expect(report.find((gap) => gap.sourceId === "provider_request_capture")).toBeUndefined()
	})

	it("an OMISSION-only capture is still classified CAPTURE_INSUFFICIENT", async () => {
		// ACT-CLINEMM-TEL-04 (W2) guarding W2.5: separating omission from
		// loss must NOT soften the sufficiency verdict. The incident
		// established nothing incident-exactly, so the classification
		// stays INSUFFICIENT even though no record was destroyed.
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const incident = captured.incident!
		expect(incident.loss.loss).toBe(false)
		expect(incident.loss.exportOmissions).toBeGreaterThan(0)
		const summary = buildAutomaticIncidentSummary(incident)
		expect(summary.evidence.classification).toBe("CAPTURE_INSUFFICIENT")
		expect(summary.evidence.loss).toBe(false)
	})

	it("ESTABLISHED record loss is never concealed behind the omission count", async () => {
		// A capture whose snapshot was actually TRUNCATED carries real
		// record loss, and the projection says so instead of falling
		// back to "incomplete".
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const incident = captured.incident!
		expect(hasActualRecordLoss(incident)).toBe(false)
		const truncated = {
			...incident,
			loss: { ...incident.loss, loss: true, incidentSnapshotTruncations: 1 },
		}
		expect(hasActualRecordLoss(truncated)).toBe(true)
		// And the per-source loss of an evicted source is reported as
		// RECORD LOSS, never as an omission.
		const evicted = {
			...incident,
			sealedEvidence: incident.sealedEvidence
				? {
						...incident.sealedEvidence,
						sources: {
							...incident.sealedEvidence.sources,
							inventory: incident.sealedEvidence.sources.inventory
								? {
										...incident.sealedEvidence.sources.inventory,
										entries: incident.sealedEvidence.sources.inventory.entries.map((entry, index) =>
											index === 0 ? { ...entry, loss: true } : entry,
										),
									}
								: undefined,
						},
					}
				: undefined,
		}
		expect(hasActualRecordLoss(evicted)).toBe(true)
		const report = buildIncidentGapReport(evicted)
		expect(report.some((gap) => gap.recordLoss)).toBe(true)
	})
})

describe("TEL-04 W2 — the summary distinguishes the evidence SCOPES", () => {
	it("the INCIDENT-EXACT completion stays UNOBSERVED; the TASK-SCOPED history is reported", async () => {
		seedHistoricalLifecycle(TASK_A, SESSION_A, EPOCH_A)
		seedCompletionCommit(TASK_A, SESSION_A)

		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const summary = buildAutomaticIncidentSummary(captured.incident!)

		// The incident established NOTHING incident-exactly: unknown is
		// not false.
		expect(summary.completionCommitted).toBe("UNOBSERVED")
		expect(summary.notEstablished.join(" ")).toContain("Whether the completion eventually committed was not observed.")

		// The retained TASK-SCOPED evidence is reported WITH its scope.
		expect(summary.historicalTaskEvidence?.scope).toBe("TASK_SCOPED")
		expect(summary.historicalTaskEvidence?.completionHoldObserved).toBe(true)
		expect(summary.historicalTaskEvidence?.continuationObserved).toBe(true)
		expect(summary.historicalTaskEvidence?.completionCommitmentObserved).toBe(true)
		const observed = summary.observed.join(" ")
		expect(observed).toContain("Historical task-scoped evidence: a completion hold was observed")
		expect(observed).toContain("Historical task-scoped evidence: a continuation was observed")
		expect(observed).toContain("Historical task-scoped evidence: a completion commitment was observed")
	})

	it("a task with NO retained history is not given invented history", async () => {
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const summary = buildAutomaticIncidentSummary(captured.incident!)
		expect(summary.historicalTaskEvidence?.completionHoldObserved).toBe(false)
		expect(summary.historicalTaskEvidence?.completionCommitmentObserved).toBe(false)
		expect(summary.observed.join(" ")).not.toContain("Historical task-scoped evidence: a completion commitment was observed")
	})
})

describe("TEL-04 W2 — the manifest and the summary agree", () => {
	it("the manifest states the TYPED completion observation beside the legacy boolean", async () => {
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const bundle = buildAutomaticIncidentExportBundle({
			incident: captured.incident!,
			buildIdentity: BUILD_IDENTITY,
		})
		const manifest = JSON.parse(bundle.files.find((f) => f.path === "manifest.json")!.contents) as {
			completionCommitted: boolean
			completionCommittedObservation: string
		}
		const summary = JSON.parse(bundle.files.find((f) => f.path === "summary.json")!.contents) as {
			completionCommitted: string
		}
		// The legacy boolean is UNCHANGED (a compatible reader keeps
		// working)...
		expect(manifest.completionCommitted).toBe(false)
		// ...and the typed observation states the same fact the summary
		// states: UNOBSERVED, not "false".
		expect(manifest.completionCommittedObservation).toBe("UNOBSERVED")
		expect(manifest.completionCommittedObservation).toBe(summary.completionCommitted)
	})
})
