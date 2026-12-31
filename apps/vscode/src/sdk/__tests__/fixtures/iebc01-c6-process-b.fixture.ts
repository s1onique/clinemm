/**
 * ACT-CLINEMM-IEBC-01-C6 — W1/Q04 FRESH-PROCESS RESTART WITNESS — PROCESS B.
 *
 * This file is NOT a test. It is the SEPARATELY LAUNCHED second process of the
 * C6 restart witness, required because C5's "reload" was a fresh read inside
 * the SAME process. Process B shares NO module state, NO in-memory cache and NO
 * process identity with process A: the test starts it through
 * `node:child_process` and it observes only the durable store on disk.
 *
 * argv: [storeDir] [arrivingIncidentSpecPath]
 *
 * In order, it performs:
 *   1. a real read of the persisted index (durable state BEFORE),
 *   2. a real `persistAutomaticIncident` (next valid incident),
 *   3. INDEPENDENT measurement of every retained primary document
 *      (stat + Buffer.byteLength of the real on-disk UTF-8 file),
 *   4. a real `restoreAutomaticIncidents`,
 *   5. a fresh read of the persisted index AFTER the write.
 *
 * It prints exactly one JSON line to stdout. Every number is measured from disk
 * in THIS process, never echoed from a production report.
 *
 * SIMULATED interruption is NOT a live/power-failure claim; the environment is
 * SYNTHETIC_REAL (real persister, real temp store, real files).
 */

import { readFile, stat } from "node:fs/promises"
import { join } from "node:path"
import type { AutomaticIncident } from "../../automatic-incident-capture"
import {
	automaticIncidentDirectory,
	persistAutomaticIncident,
	readAutomaticIncidentIndex,
	restoreAutomaticIncidents,
} from "../../automatic-incident-persistence"
import { resolveIncidentBudgetPolicy } from "../../incident-budget-policy"

/** INDEPENDENT measurement of a primary document: real on-disk UTF-8 byte length. */
async function actualPrimaryBytes(dir: string, incidentId: string): Promise<number | null> {
	const context = { globalStorageUri: { fsPath: dir } }
	const path = join(automaticIncidentDirectory(context, incidentId), "incident.json")
	try {
		const raw = await readFile(path, "utf8")
		const size = (await stat(path)).size
		if (Buffer.byteLength(raw, "utf8") !== size) {
			throw new Error(`${incidentId}: stat vs buffer disagreement`)
		}
		return size
	} catch {
		return null
	}
}

/** The durable uncertainty state recorded in the persisted index, if any. */
function qualificationOf(index: unknown): string | null {
	return (index as { inventoryQualification?: string }).inventoryQualification ?? null
}

export async function observeFromProcessB(dir: string, specPath: string, policyMib: string): Promise<Record<string, unknown>> {
	const context = { globalStorageUri: { fsPath: dir } }
	const policy = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: policyMib })

	// The arriving incident is transport-supplied fixture INPUT (SYNTHETIC_REAL).
	const arriving = JSON.parse(await readFile(specPath, "utf8")) as AutomaticIncident

	// 1. Durable state BEFORE this process writes anything.
	const before = await readAutomaticIncidentIndex(context)

	// 2. A REAL persist through the frozen production persister in THIS process.
	const result = await persistAutomaticIncident(context, arriving, undefined, policy)

	// 3. INDEPENDENTLY measured retained bytes.
	const ids = result.retainedIncidentIds ?? []
	const measured: Record<string, number | null> = {}
	let independentSum = 0
	for (const id of ids) {
		const bytes = await actualPrimaryBytes(dir, id)
		measured[id] = bytes
		independentSum += bytes ?? 0
	}

	// 4. A REAL restore in THIS process.
	const restored = await restoreAutomaticIncidents(context)

	// 5. Fresh read AFTER the write.
	const after = await readAutomaticIncidentIndex(context)

	return {
		processIdentity: "PROCESS_B",
		pid: process.pid,
		ppid: process.ppid,
		arrivingId: arriving.incidentId,
		policyMib,
		beforeCorrupt: before.corrupt,
		beforeQualification: qualificationOf(before.index),
		beforeEntryIds: before.index.entries.map((e) => e.incidentId),
		persistSucceeded: result.succeeded,
		persistRetainedQuotaExact: result.retainedQuotaExact,
		reportedRetainedIncidentIds: ids,
		reportedRetainedMeasuredBytes: result.retainedMeasuredBytes ?? null,
		independentlyMeasuredPrimaryBytes: measured,
		independentlyMeasuredSum: independentSum,
		restoredIncidentIds: restored.incidents.map((i) => i.incidentId).sort(),
		restoredCorruptIncidentIds: restored.corruptIncidentIds,
		afterCorrupt: after.corrupt,
		afterQualification: qualificationOf(after.index),
		afterEntryIds: after.index.entries.map((e) => e.incidentId),
	}
}
