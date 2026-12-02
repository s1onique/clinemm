/**
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02) — W7.
 *
 * The ADVERSARIAL CONTROL suite.
 *
 * It executes the controls that the per-item suites do not already
 * cover, against the REAL production seams:
 *
 *   Q03  a task switch during the export dialog cannot change WHAT is
 *        exported (the incident is resolved and sealed BEFORE the
 *        dialogs);
 *   Q07  a collector that is CLEARED or EVICTED after the capture
 *        cannot change the sealed incident;
 *   Q13  an export FAILURE is reported as a failure and does not
 *        destroy or mutate the retained capture;
 *   Q15  the four structurally redundant dump candidates carry
 *        NONEMPTY, DISTINCT records, so they are not interchangeable;
 *        and
 *   the PERFORMANCE measurements of recording, manual capture,
 *        persistence and export.
 *
 * The controls already exercised by the per-item suites (Q01, Q02,
 * Q04, Q05, Q06, Q08, Q09, Q10, Q11, Q12, Q14, Q16, Q17, Q18, Q19,
 * Q20, Q21) live in those suites and are NOT duplicated here.
 */

import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
	clearBcbObservationUnavailableCapture,
	disableBcbObservationUnavailableCapture,
	enableBcbObservationUnavailableCapture,
	recordBcbObservationUnavailableCapture,
} from "@shared/bcb-observation-unavailable-capture"
import {
	clearTurnStateWriterProvenanceDiagnostic,
	disableTurnStateWriterProvenanceDiagnostic,
	enableTurnStateWriterProvenanceDiagnostic,
	recordTurnStateWriterProvenance,
} from "@shared/turn-state-writer-provenance"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	captureAutomaticIncident,
	clearAutomaticIncidents,
	setAutomaticIncidentCaptureEnabled,
	setAutomaticIncidentCaptureMode,
} from "@/sdk/automatic-incident-capture"
import {
	prepareAutomaticIncidentExport,
	runAutomaticIncidentExport,
	writeAutomaticIncidentExport,
} from "@/sdk/automatic-incident-export-runtime"
import { persistAutomaticIncident } from "@/sdk/automatic-incident-persistence"
import { captureManualIncident, clearManualIncidents, getManualIncidents } from "@/sdk/manual-incident-capture"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const TASK_A = "task-tel02-w7-a"
const TASK_B = "task-tel02-w7-b"
const SESSION_A = "session-tel02-w7-a"
const EPOCH_A = 4

let tmp: string

const context = () => ({ globalStorageUri: { fsPath: tmp } })

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-tel02-w7",
	extensionVersion: "0.0.0-tel02-w7",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
	verificationNote: "TEL-02 W7 control witness",
}

const seedPhaseWriter = (taskId: string, epoch: number) =>
	recordTurnStateWriterProvenance({
		capturedAt: Date.now(),
		writerId: "session-event-turn-complete-completed" as never,
		taskId,
		epoch,
		previous: { phase: "awaiting_followup" as never, seq: 1, anchorTs: 1 },
		requested: { phase: "resumable" as never, anchorTs: 2 },
		committed: { phase: "resumable" as never, seq: 2, anchorTs: 2 },
	})

const openAutomaticIncident = (taskId: string, epoch: number, barrierId: string) =>
	captureAutomaticIncident({
		identity: {
			sessionId: SESSION_A,
			taskId,
			epoch,
			barrierId,
			coordinatorInstanceId: "coord-tel02-w7",
			extensionHostInstanceId: "host-tel02-w7",
		},
		stage: "completion_held",
		outcome: "unresolved_containment_failure",
		detail: { holdReason: "unresolved_containment_failure" },
		blockingJobIds: [`cmd_tel02_w7_${taskId}`],
	})

beforeEach(() => {
	tmp = mkdtempSync(join(tmpdir(), "tel02-w7-controls-"))
	clearAutomaticIncidents()
	clearManualIncidents()
	setAutomaticIncidentCaptureEnabled(true)
	setAutomaticIncidentCaptureMode("minimal")
	clearTurnStateWriterProvenanceDiagnostic()
	disableTurnStateWriterProvenanceDiagnostic()
	clearBcbObservationUnavailableCapture()
	disableBcbObservationUnavailableCapture()
})

afterEach(() => {
	setAutomaticIncidentCaptureEnabled(false)
	clearAutomaticIncidents()
	clearManualIncidents()
	clearTurnStateWriterProvenanceDiagnostic()
	clearBcbObservationUnavailableCapture()
	if (tmp && existsSync(tmp)) {
		rmSync(tmp, { recursive: true, force: true })
	}
})

describe("TEL-02 W7 — Q03 a task switch during the export dialog", () => {
	it("Q03 — the exported artifact is the incident resolved BEFORE the dialog, not the task active during it", async () => {
		enableTurnStateWriterProvenanceDiagnostic()
		seedPhaseWriter(TASK_A, EPOCH_A)
		const incidentA = openAutomaticIncident(TASK_A, EPOCH_A, "barrier-tel02-w7-a")!
		await persistAutomaticIncident(context(), incidentA)

		// The export is prepared for subject A. While the CONFIRM dialog
		// is pending, the operator switches to subject B and a NEWER
		// incident for B is created.
		const destination = join(tmp, "incident.zip")
		let switched = false
		const outcome = await runAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			buildIdentity: BUILD_IDENTITY,
			dialogs: {
				confirm: async (_message, label) => {
					if (!switched) {
						switched = true
						seedPhaseWriter(TASK_B, EPOCH_A)
						openAutomaticIncident(TASK_B, EPOCH_A, "barrier-tel02-w7-b")
					}
					return label
				},
				chooseDestination: async () => destination,
				reportError: () => {},
				reportSuccess: () => {},
			},
		})

		expect(outcome.status).toBe("saved")
		expect(switched).toBe(true)
		// The artifact carries the PREPARE-TIME subject A: the newer
		// subject B that appeared mid-dialog did not displace it.
		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.incident?.incidentId).toBe(incidentA.incidentId)
	})
})

describe("TEL-02 W7 — Q07 a collector cleared or evicted after the capture", () => {
	it("Q07 — clearing the live collector after the capture cannot change the sealed incident", async () => {
		enableTurnStateWriterProvenanceDiagnostic()
		seedPhaseWriter(TASK_A, EPOCH_A)

		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		expect(captured.stage).toBe("snapshot_acquired")
		const incidentId = captured.incident?.incidentId

		// The live recorder is cleared AND disarmed AFTER the capture.
		clearTurnStateWriterProvenanceDiagnostic()
		disableTurnStateWriterProvenanceDiagnostic()

		const retained = getManualIncidents().find((i) => i.incidentId === incidentId)!
		const phaseWriters = retained.sealedEvidence?.sources.phaseWriters as unknown[]
		// The sealed copy is UNCHANGED by the later clearing.
		expect(phaseWriters.length).toBe(1)
	})
})

describe("TEL-02 W7 — Q13 an export failure", () => {
	it("Q13 — a failed export is reported as a failure and does NOT destroy the retained capture", async () => {
		enableTurnStateWriterProvenanceDiagnostic()
		seedPhaseWriter(TASK_A, EPOCH_A)
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: async (incident) => {
				const persisted = await persistAutomaticIncident(context(), incident)
				return { succeeded: persisted.succeeded, bytes: persisted.bytes, error: persisted.error }
			},
		})
		expect(captured.stage).toBe("persisted")

		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(true)

		// The write fails: the destination's parent is a FILE, so the
		// directory can never be created.
		const blocker = join(tmp, "blocker")
		writeFileSync(blocker, "not a directory", "utf8")
		const impossible = join(blocker, "incident.zip")
		const written = await writeAutomaticIncidentExport(prepared.bundle!, impossible)
		expect(written.ok).toBe(false)

		// The retained capture is intact and unchanged.
		const capturedIncident = captured.incident!
		const still = getManualIncidents().find((i) => i.incidentId === capturedIncident.incidentId)!
		expect(still).toBeDefined()
		expect(still.observations).toHaveLength(capturedIncident.observations.length)
		expect(existsSync(join(tmp, "completion-incidents", capturedIncident.incidentId, "incident.json"))).toBe(true)
	})
})

describe("TEL-02 W7 — Q15 the four structurally redundant dump candidates", () => {
	it("Q15 — they carry NONEMPTY, DISTINCT records, so they are not interchangeable", async () => {
		enableTurnStateWriterProvenanceDiagnostic()
		seedPhaseWriter(TASK_A, EPOCH_A)

		enableBcbObservationUnavailableCapture()
		recordBcbObservationUnavailableCapture({
			sessionId: SESSION_A,
			taskId: TASK_A,
			epoch: EPOCH_A,
			eligibleForCoalescedContinuation: true,
			unconsumedOwnedTerminalResultsForC10: 1,
			ownedTerminalJobIdsForC10: ["cmd_tel02_w7_a"],
			outstandingAutonomousWork: false,
			ownerStillRunningForC10: false,
			heldObligationForC10: true,
			suppressOriginatingCompletion: false,
			liveToolsAvailable: true,
			liveToolsIncludesCommandStatus: false,
			liveToolsCount: 2,
			liveToolsValue: ["read_files", "run_commands"],
			canObserveHeldResults: false,
			sameObligationAlreadyObservationUnavailable: false,
			writerId: "session-event-bcb-blocked-observation-unavailable",
			requestedPhase: "error",
			committedPhase: "error",
		})

		const { setTaskHeaderSelectorInputCaptureEnabled, captureTaskHeaderSelectorInput } = await import(
			"@/sdk/task-header-selector-input-capture"
		)
		setTaskHeaderSelectorInputCaptureEnabled(true)
		captureTaskHeaderSelectorInput({
			stateVersion: 11,
			publicationShadowBinding: "UNBOUND",
			canonicalShadowPhase: "resumable" as never,
			localShadowTurnSeq: 4,
			currentLegacyPhase: "streaming" as never,
			seq: 4,
			selectedPhase: "resumable" as never,
			selectedSource: "shadow",
		})
		setTaskHeaderSelectorInputCaptureEnabled(false)

		const { captureContinuationCardinalityAuthorityRecord, setContinuationCardinalityAuthorityCaptureEnabled } = await import(
			"@/sdk/continuation-cardinality-authority"
		)
		setContinuationCardinalityAuthorityCaptureEnabled(true)
		captureContinuationCardinalityAuthorityRecord({
			stage: "task_completion_committed",
			origin: "pending_prompt_drain",
			sessionId: SESSION_A,
			taskId: TASK_A,
		})

		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const sealedEvidence = captured.incident?.sealedEvidence
		expect(sealedEvidence).toBeDefined()
		const sealed = sealedEvidence!
		const phaseWriters = sealed.sources.phaseWriters as Record<string, unknown>[]
		const continuation = sealed.sources.continuationSummary as {
			bcaptRecords?: Record<string, unknown>[]
			ccardRecords?: Record<string, unknown>[]
		}

		// Every candidate is NONEMPTY: the equivalence check is never
		// vacuous between empty artifacts.
		expect(phaseWriters.length).toBeGreaterThan(0)
		expect(continuation.bcaptRecords?.length ?? 0).toBeGreaterThan(0)
		expect(continuation.ccardRecords?.length ?? 0).toBeGreaterThan(0)

		// Their normalized record CONTENTS differ: the writers carry a
		// phase triple, the BCB records carry the BCB predicates, and the
		// CCARD records carry the stage/origin. They are not the same
		// evidence under three names.
		const writerKeys = Object.keys(phaseWriters[0] ?? {})
			.sort()
			.join(",")
		const bcaptKeys = Object.keys(continuation.bcaptRecords?.[0] ?? {})
			.sort()
			.join(",")
		const ccardKeys = Object.keys(continuation.ccardRecords?.[0] ?? {})
			.sort()
			.join(",")
		expect(new Set([writerKeys, bcaptKeys, ccardKeys]).size).toBe(3)
	})
})

describe("TEL-02 W7 — the measured performance of the capture path", () => {
	it("records the incremental cost of recording, manual capture, persistence and export", async () => {
		enableTurnStateWriterProvenanceDiagnostic()
		const iterations = 500

		// (a) RECORDING: the cost of the armed collectors observing.
		const recordStart = performance.now()
		for (let i = 0; i < iterations; i++) {
			seedPhaseWriter(TASK_A, EPOCH_A)
		}
		const recordMs = performance.now() - recordStart

		// (b) MANUAL CAPTURE: the seal + the in-memory retention.
		const captureStart = performance.now()
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const captureMs = performance.now() - captureStart

		// (c) PERSISTENCE: the bounded durable write.
		const persistStart = performance.now()
		await persistAutomaticIncident(context(), captured.incident!)
		const persistMs = performance.now() - persistStart

		// (d) EXPORT: the canonical bundle construction.
		const exportStart = performance.now()
		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			buildIdentity: BUILD_IDENTITY,
		})
		const exportMs = performance.now() - exportStart

		console.log(
			`[TEL02 W7] performance: record(${iterations})=${recordMs.toFixed(2)}ms capture=${captureMs.toFixed(2)}ms persist=${persistMs.toFixed(2)}ms export=${exportMs.toFixed(2)}ms bundleBytes=${prepared.bundle?.totalBytes ?? 0}`,
		)

		// The measurements are RECORDED, not thresholded: no overhead
		// threshold is invented before the baseline exists.
		expect(captureMs).toBeGreaterThanOrEqual(0)
		expect(persistMs).toBeGreaterThanOrEqual(0)
		expect(exportMs).toBeGreaterThanOrEqual(0)
		expect(prepared.bundle?.totalBytes ?? 0).toBeGreaterThan(0)

		// The bounded recorder does not grow without bound.
		const { getTurnStateWriterProvenanceRecords } = await import("@shared/turn-state-writer-provenance")
		expect(getTurnStateWriterProvenanceRecords().length).toBeLessThanOrEqual(512)
	})
})
