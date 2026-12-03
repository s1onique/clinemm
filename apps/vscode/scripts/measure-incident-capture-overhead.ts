/**
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W7)
 *
 * The capture-path overhead measurement.
 *
 * WHY THIS EXISTS
 * ---------------
 *
 * The corrected manual seal acquires the COMPLETE canonical evidence
 * inventory at the capture boundary, so it necessarily does MORE work
 * than the predecessor's partial seal did. The predecessor's figures
 * are therefore NOT the figures of this implementation: they must be
 * RE-MEASURED, and reported as measurements rather than asserted
 * against an invented threshold.
 *
 * The workload is bounded and representative:
 *
 *   - 500 records in the turn-state writer provenance ring,
 *   - a manual capture (which seals the complete inventory),
 *   - the durable persistence of that capture, and
 *   - the canonical export of it.
 *
 * USAGE
 * -----
 *
 *   bun scripts/measure-incident-capture-overhead.ts
 */

import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
	clearTurnStateWriterProvenanceDiagnostic,
	enableTurnStateWriterProvenanceDiagnostic,
	recordTurnStateWriterProvenance,
} from "@shared/turn-state-writer-provenance"
import { prepareAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import { persistAutomaticIncident } from "@/sdk/automatic-incident-persistence"
import { captureManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"

const RECORDS = 500
const ITERATIONS = 20

const tmp = mkdtempSync(join(tmpdir(), "frc-c01-overhead-"))
const context = () => ({ globalStorageUri: { fsPath: tmp } })

const BUILD_IDENTITY = {
	schemaVersion: 1,
	provenanceVerification: "UNOBSERVED",
	runtimeInstanceId: "overhead-measurement",
	extensionVersion: "0.0.0-overhead",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
}

const measure = (iterations: number, body: () => void): number => {
	const started = process.hrtime.bigint()
	for (let i = 0; i < iterations; i++) {
		body()
	}
	return Number(process.hrtime.bigint() - started) / 1e6
}

/**
 * Measure an ASYNCHRONOUS body.
 *
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W1):
 * the pre-correction `measure` took a SYNCHRONOUS body and the
 * asynchronous operations were invoked with `void`. The promise was
 * therefore never awaited, so the measurement covered only the
 * synchronous dispatch: the reported capture/persist/export figures
 * were the cost of STARTING the operation, not of performing it.
 *
 * The body is now AWAITED, so the measured duration is the real
 * per-operation duration.
 */
const measureAsync = async (iterations: number, body: () => Promise<void>): Promise<number> => {
	const started = process.hrtime.bigint()
	for (let i = 0; i < iterations; i++) {
		await body()
	}
	return Number(process.hrtime.bigint() - started) / 1e6
}

const main = async (): Promise<void> => {
	clearTurnStateWriterProvenanceDiagnostic()
	enableTurnStateWriterProvenanceDiagnostic()

	const recordMs = measure(ITERATIONS, () => {
		for (let i = 0; i < RECORDS; i++) {
			recordTurnStateWriterProvenance({
				capturedAt: Date.now(),
				writerId: "session-event-turn-complete-completed" as never,
				taskId: "task-overhead",
				epoch: 4,
				previous: { phase: "awaiting_followup" as never, seq: i, anchorTs: i },
				requested: { phase: "resumable" as never, anchorTs: i },
				committed: { phase: "resumable" as never, seq: i, anchorTs: i },
			})
		}
	})

	clearManualIncidents()
	const captureMs = await measureAsync(ITERATIONS, async () => {
		await captureManualIncident({ operatorObservedTaskId: "task-overhead" })
	})

	const captured = await captureManualIncident({
		operatorObservedTaskId: "task-overhead",
		persist: async (incident) => {
			const persisted = await persistAutomaticIncident(context(), incident)
			return { succeeded: persisted.succeeded, bytes: persisted.bytes, error: persisted.error }
		},
	})
	const incidentId = captured.incident!.incidentId

	const persistMs = await measureAsync(ITERATIONS, async () => {
		await persistAutomaticIncident(context(), captured.incident!)
	})

	const exportMs = await measureAsync(ITERATIONS, async () => {
		await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: "task-overhead",
			requestedIncidentId: incidentId,
			buildIdentity: BUILD_IDENTITY as never,
		})
	})

	const prepared = await prepareAutomaticIncidentExport({
		context: context(),
		activeTaskId: "task-overhead",
		requestedIncidentId: incidentId,
		buildIdentity: BUILD_IDENTITY as never,
	})
	let bundleBytes = 0
	for (const file of prepared.bundle?.files ?? []) {
		bundleBytes += Buffer.byteLength(file.contents, "utf8")
	}

	console.log(`iterations: ${ITERATIONS}`)
	console.log(`record(${RECORDS}) ${recordMs.toFixed(2)} ms total, ${(recordMs / ITERATIONS).toFixed(2)} ms per operation`)
	console.log(`capture ${captureMs.toFixed(2)} ms total, ${(captureMs / ITERATIONS).toFixed(2)} ms per operation`)
	console.log(`persist ${persistMs.toFixed(2)} ms total, ${(persistMs / ITERATIONS).toFixed(2)} ms per operation`)
	console.log(`export ${exportMs.toFixed(2)} ms total, ${(exportMs / ITERATIONS).toFixed(2)} ms per operation`)
	console.log(`canonical bundle size ${bundleBytes} bytes`)
	console.log(`persisted artifact bytes ${captured.persistence?.bytes ?? 0}`)
	rmSync(tmp, { recursive: true, force: true })
}

void main()
