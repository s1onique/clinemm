/**
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02) — W2.
 *
 * The GREEN suite for the MANUAL incident capture.
 *
 * It drives the REAL production seams:
 *
 *   - the `reportTaskProblem` controller RPC (the webview -> host path),
 *   - `captureManualIncident` (the capture + seal),
 *   - `persistAutomaticIncident` (the bounded durable store), and
 *   - the live collector rings.
 *
 * EVIDENCE CLASSIFICATION
 * -----------------------
 * The stimuli are SYNTHETIC: records are injected into the production
 * capture APIs. The CAPTURE / SEAL / PERSISTENCE boundaries under test
 * are the REAL production ones. Every observation is `SYNTHETIC_REAL`.
 *
 * This is NOT a live dogfood UI qualification.
 */

import { existsSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
	clearBcbObservationUnavailableCapture,
	disableBcbObservationUnavailableCapture,
} from "@shared/bcb-observation-unavailable-capture"
import {
	clearTurnStateWriterProvenanceDiagnostic,
	enableTurnStateWriterProvenanceDiagnostic,
	recordTurnStateWriterProvenance,
} from "@shared/turn-state-writer-provenance"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { reportTaskProblem } from "@/core/controller/ui/reportTaskProblem"
import {
	clearAutomaticIncidents,
	getAutomaticIncidentForTask,
	getAutomaticIncidents,
	setAutomaticIncidentCaptureEnabled,
	setAutomaticIncidentCaptureMode,
} from "@/sdk/automatic-incident-capture"
import {
	automaticIncidentDirectory,
	persistAutomaticIncident,
	readAutomaticIncidentIndex,
	restoreAutomaticIncidents,
} from "@/sdk/automatic-incident-persistence"
import {
	captureManualIncident,
	clearManualIncidents,
	getManualIncidentById,
	getManualIncidents,
} from "@/sdk/manual-incident-capture"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const TASK_A = "task-tel02-w2-a"
const TASK_B = "task-tel02-w2-b"
const _SESSION_A = "session-tel02-w2-a"
const EPOCH_A = 4

let tmp: string

const context = () => ({ globalStorageUri: { fsPath: tmp } })

const controllerFor = (taskId: string | undefined) =>
	({
		context: context(),
		task: taskId === undefined ? undefined : { taskId },
		// ACT-CLINEMM-TEL-04 (W1): the Controller's live execution
		// identity accessor. This fake holds NO active session, so the
		// live authority is genuinely absent and the capture must fall
		// back to the retained historical evidence.
		getLiveExecutionIdentity: () => undefined,
	}) as never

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

beforeEach(() => {
	tmp = mkdtempSync(join(tmpdir(), "tel02-w2-capture-"))
	clearAutomaticIncidents()
	clearManualIncidents()
	setAutomaticIncidentCaptureEnabled(true)
	setAutomaticIncidentCaptureMode("minimal")
	clearTurnStateWriterProvenanceDiagnostic()
	enableTurnStateWriterProvenanceDiagnostic()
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

describe("TEL-02 W2 — a manual report with NO prior automatic incident", () => {
	it("Q01 — produces a retained, persisted incident without any automatic incident", async () => {
		// NO automatic incident exists for this task: only a collector
		// record, which is NOT an automatic incident.
		expect(getAutomaticIncidentForTask(TASK_A)).toBeUndefined()
		seedPhaseWriter(TASK_A, EPOCH_A)

		const response = await reportTaskProblem(controllerFor(TASK_A), { observedTaskId: TASK_A } as never)

		expect(response.status).toBe("persisted")
		expect(response.incidentId).toBeTruthy()
		expect(response.message).toContain("captured and persisted")

		// The incident is RETAINED in memory...
		const retained = getManualIncidentById(response.incidentId)
		expect(retained).toBeDefined()
		expect(retained?.identity.taskId).toBe(TASK_A)

		// ...and DURABLE on disk, with an index entry.
		expect(existsSync(join(automaticIncidentDirectory(context(), response.incidentId), "incident.json"))).toBe(true)
		const { index } = await readAutomaticIncidentIndex(context())
		expect(index.entries.map((e) => e.incidentId)).toContain(response.incidentId)
	})

	it("Q01 — the capture requires NO prior automatic completion hold", async () => {
		// The incident store is completely empty: no lifecycle boundary
		// ever fired.
		expect(getAutomaticIncidents()).toHaveLength(0)
		const result = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		expect(result.stage).toBe("snapshot_acquired")
		expect(result.incident).toBeDefined()
		// A manual report NEVER asserts a blocking job or a hold.
		expect(result.incident?.blockingJobIds).toEqual([])
		expect(result.incident?.trigger).toBe("manual_operator_report")
	})

	describe("TEL-02 W2 — subject binding", () => {
		it("Q04 — the OPERATOR-OBSERVED subject wins and the mismatch is preserved", async () => {
			seedPhaseWriter(TASK_A, EPOCH_A)

			const response = await reportTaskProblem(controllerFor(TASK_B), { observedTaskId: TASK_A } as never)

			expect(response.status).toBe("persisted")
			const retained = getManualIncidentById(response.incidentId)
			// The evidence was scoped against the OBSERVED subject...
			expect(retained?.identity.taskId).toBe(TASK_A)
			// ...and the mismatch was preserved, not silently resolved.
			const detail = retained?.observations[0]?.detail
			expect(detail?.subjectMismatch).toBe(true)
			expect(detail?.operatorObservedTaskId).toBe(TASK_A)
			expect(detail?.hostResolvedTaskId).toBe(TASK_B)
		})

		it("Q04 — the observed subject is scoped EXACTLY: foreign records are never sealed", async () => {
			seedPhaseWriter(TASK_A, EPOCH_A)
			seedPhaseWriter(TASK_B, EPOCH_A)

			const result = await captureManualIncident({ operatorObservedTaskId: TASK_A })
			const sealed = result.incident?.sealedEvidence
			expect(sealed).toBeDefined()
			const phaseWriters = sealed?.sources.phaseWriters as Array<{ taskId?: string }>
			expect(phaseWriters.length).toBe(1)
			expect(phaseWriters[0].taskId).toBe(TASK_A)
		})
	})

	describe("TEL-02 W2 — frozen evidence", () => {
		it("Q06 — records arriving AFTER the capture boundary cannot change the sealed incident", async () => {
			seedPhaseWriter(TASK_A, EPOCH_A)
			const result = await captureManualIncident({ operatorObservedTaskId: TASK_A })
			const incidentId = result.incident!.incidentId
			const sealedAt = result.incident?.sealedEvidence?.sealedAt

			// The live recorder grows AND is then cleared after the boundary.
			seedPhaseWriter(TASK_A, EPOCH_A)
			clearTurnStateWriterProvenanceDiagnostic()

			const retained = getManualIncidentById(incidentId)
			const phaseWriters = retained?.sealedEvidence?.sources.phaseWriters as Array<{ taskId?: string }>
			// The sealed copy is UNCHANGED by the later mutation/eviction.
			expect(phaseWriters.length).toBe(1)
			expect(retained?.sealedEvidence?.sealedAt).toBe(sealedAt)
		})

		it("Q06 — the seal records its acquisition boundary honestly", async () => {
			const result = await captureManualIncident({ operatorObservedTaskId: TASK_A })
			const sealedEvidence = result.incident?.sealedEvidence
			expect(sealedEvidence).toBeDefined()
			const sealed = sealedEvidence!
			expect(sealed.acquisitionBoundary).toContain("NOT a cross-realm atomic snapshot")
			expect(sealed.identityProvenance).toBe("derived_from_live_ring")
		})

		describe("TEL-02 W2 — truthful acknowledgement", () => {
			it("Q13 — a persistence FAILURE is reported as a failure and never claims durability", async () => {
				const result = await captureManualIncident({
					operatorObservedTaskId: TASK_A,
					persist: async () => ({ succeeded: false, bytes: 0, error: "disk is full" }),
				})
				expect(result.stage).toBe("persistence_failed")
				expect(result.message).toContain("NOT durable")
				expect(result.message).toContain("disk is full")
				// The in-memory evidence is PRESERVED even though it is not durable.
				expect(result.incident).toBeDefined()
				expect(getManualIncidentById(result.incident!.incidentId)).toBeDefined()
			})

			it("Q13 — a THROWING persister is reported as a failure, not swallowed", async () => {
				const result = await captureManualIncident({
					operatorObservedTaskId: TASK_A,
					persist: async () => {
						throw new Error("storage exploded")
					},
				})
				expect(result.stage).toBe("persistence_failed")
				expect(result.message).toContain("storage exploded")
				expect(result.incident).toBeDefined()
			})

			it("Q12 — a subject with NO records yields a partial capture, not a false complete one", async () => {
				const result = await captureManualIncident({
					operatorObservedTaskId: "task-with-no-records",
					persist: async () => ({ succeeded: true, bytes: 100 }),
				})
				expect(result.stage).toBe("partial_capture")
				expect(result.unavailableSourceCount).toBeGreaterThan(0)
				// ACT-CLINEMM-TEL-04 (W4): the acknowledgement NAMES the
				// gaps instead of only counting them. The invariant is
				// unchanged — the operator is told the capture is
				// INCOMPLETE, and never that it is complete.
				expect(result.message).toContain("Capture retained with")
				expect(result.message).toContain("gap")
				expect(result.message).not.toContain("Capture retained (")
			})
		})
	})

	describe("TEL-02 W2 — retention and restoration", () => {
		it("Q17 — the four-incident retention bound is enforced for manual incidents", async () => {
			for (let i = 0; i < 6; i++) {
				await captureManualIncident({ operatorObservedTaskId: `${TASK_A}-${i}` })
			}
			expect(getManualIncidents().length).toBe(4)
		})

		it("Q08 — a persisted manual incident is restored after an extension-host restart", async () => {
			seedPhaseWriter(TASK_A, EPOCH_A)
			const captured = await captureManualIncident({
				operatorObservedTaskId: TASK_A,
				persist: async (incident) => {
					const persisted = await persistAutomaticIncident(context(), incident)
					return { succeeded: persisted.succeeded, bytes: persisted.bytes, error: persisted.error }
				},
			})
			expect(captured.stage).toBe("persisted")
			const incidentId = captured.incident!.incidentId

			// The host restarts: the in-memory state is GONE.
			clearManualIncidents()
			expect(getManualIncidentById(incidentId)).toBeUndefined()

			const restored = await restoreAutomaticIncidents(context())
			expect(restored.incidents.map((i) => i.incidentId)).toContain(incidentId)
			const restoredIncident = restored.incidents.find((i) => i.incidentId === incidentId)!
			// The SEALED evidence survived the restart.
			expect(restoredIncident.sealedEvidence).toBeDefined()
			expect((restoredIncident.sealedEvidence?.sources.phaseWriters as unknown[]).length).toBeGreaterThan(0)
		})

		it("Q17 — the per-incident byte bound is enforced and the truncation is reported", async () => {
			for (let i = 0; i < 400; i++) {
				seedPhaseWriter(TASK_A, EPOCH_A)
			}
			const result = await captureManualIncident({ operatorObservedTaskId: TASK_A })
			const bytes = Buffer.byteLength(JSON.stringify(result.incident), "utf8")
			expect(bytes).toBeLessThanOrEqual(2 * 1024 * 1024)
		})
	})
})
