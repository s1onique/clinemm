/**
 * ACT-CLINEMM-IEBC-01-C6 — shared real-seam fixture builders for the C6 Q
 * witnesses. Reused verbatim from the incumbent C5 harness shape so the C6
 * roster exercises the SAME real stores, the SAME incident representation and
 * the SAME receiving seams — no new testbed, no mocked persister.
 *
 * All inputs are SYNTHETIC_REAL fixture inputs; the persister, the filesystem,
 * the index and the archive writer are the real production ones.
 */

import { mkdtemp, readFile, rm, stat } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AutomaticIncident } from "../../automatic-incident-capture"
import { automaticIncidentDirectory } from "../../automatic-incident-persistence"
import { type IncidentBudgetPolicy, resolveIncidentBudgetPolicy } from "../../incident-budget-policy"
import type { AutomaticIncidentSealedEvidence, SealedEvidenceSourceEntry } from "../../incident-sealed-evidence"

export const PRODUCER_IDENTITY_SCOPE: Record<string, string> = {
	twl_allocation_telemetry: "TASK_SCOPED",
	observation_capacity_diagnostic: "HOST_SCOPED",
	execution_stagnation_decision_snapshot: "SESSION_SCOPED",
	dogfood_feature_configuration: "HOST_SCOPED",
	hep_twl_allocation_shadow_availability: "HOST_SCOPED",
	hep_compaction_shadow_availability: "HOST_SCOPED",
	model_behavior_trace: "TASK_SCOPED",
}

export function modelBehaviorRecord(index: number): Record<string, unknown> {
	return {
		sourceId: "model_behavior_trace",
		sequence: index,
		sessionId: "session-under-investigation",
		taskId: "task-under-investigation",
		kind: "model_behavior_trace",
		decision: "tool_selection",
		tool: "read_file",
		reasoningSummary: `the assistant considered candidate tool ${index} and decided to continue the investigation`,
	}
}

export function entry(sourceId: string, records: readonly unknown[]): SealedEvidenceSourceEntry {
	return {
		sourceId,
		membership: "canonical",
		armed: true,
		availability: "AVAILABLE",
		identityScope: PRODUCER_IDENTITY_SCOPE[sourceId] ?? "TASK_SCOPED",
		acquiredAt: "2026-06-12T00:00:00.000Z",
		recordCount: records.length,
		selectedRecordCount: records.length,
		excludedRecordCount: 0,
		loss: false,
		memberPath: `evidence-${sourceId}.jsonl`,
		records,
	} as SealedEvidenceSourceEntry
}

export function diagnosticRecord(sourceId: string, payloadChars: number): Record<string, unknown> {
	return { sourceId, note: "x".repeat(payloadChars) }
}

export function sealedFixture(modelBehaviorCount: number, records?: readonly unknown[]): AutomaticIncidentSealedEvidence {
	const modelRecords = records ?? Array.from({ length: modelBehaviorCount }, (_, i) => modelBehaviorRecord(i))
	return {
		schemaVersion: 1,
		sealedAt: "2026-06-12T00:00:00.000Z",
		acquisitionBoundary: "fixture",
		identityProvenance: "authoritative",
		sources: {
			phaseWriters: [],
			phaseWriterStatus: {
				availability: "unavailable",
				reason: "no_matching_records",
				recordCount: 0,
				excludedCount: 0,
				armed: true,
			},
			continuationSummary: {
				status: "unavailable",
				reason: "no_matching_records",
				bcaptRecords: [],
				ccardRecords: [],
			},
			reconciliationAvailability: "unknown",
			reconciliationExportTimeArming: "disarmed",
			members: [],
			inventory: {
				schemaVersion: 1,
				acquiredAt: "2026-06-12T00:00:00.000Z",
				subject: { taskId: "task-under-investigation", sessionId: "session-under-investigation" },
				entries: [
					entry("twl_allocation_telemetry", [{ sourceId: "twl_allocation_telemetry", allocation: { granted: 3 } }]),
					entry("execution_stagnation_decision_snapshot", [
						{ sourceId: "execution_stagnation_decision_snapshot", decision: "continue" },
					]),
					entry("dogfood_feature_configuration", [
						{ sourceId: "dogfood_feature_configuration", activeProfile: "dogfood" },
					]),
					entry("hep_twl_allocation_shadow_availability", [
						{ sourceId: "hep_twl_allocation_shadow_availability", availability: "AVAILABLE" },
					]),
					entry("hep_compaction_shadow_availability", [
						{ sourceId: "hep_compaction_shadow_availability", availability: "AVAILABLE" },
					]),
					entry("model_behavior_trace", modelRecords),
					entry("observation_capacity_diagnostic", [
						{ sourceId: "observation_capacity_diagnostic", capacity: { limit: 32, inUse: 4 } },
					]),
				],
			},
		},
	} as AutomaticIncidentSealedEvidence
}

export function observationsAt(count: number): AutomaticIncident["observations"] {
	const now = "2026-06-12T00:00:00.000Z"
	return Array.from({ length: count }, (_, index) => ({
		schemaVersion: 1,
		stage: "manual_operator_report",
		outcome: "operator_observed",
		timestamp: now,
		observationCount: 1,
		firstSeenAt: now,
		lastSeenAt: now,
		dedupKey: `manual|task-under-investigation|fixture|${index}`,
		detail: { holdReason: "operator_reported", sequence: index },
	})) as AutomaticIncident["observations"]
}

export function incidentWith(
	sealed: AutomaticIncidentSealedEvidence,
	options?: {
		readonly incidentId?: string
		readonly observationCount?: number
		readonly revision?: number
		readonly updatedAt?: string
	},
): AutomaticIncident {
	const now = "2026-06-12T00:00:00.000Z"
	return {
		schemaVersion: 1,
		incidentId: options?.incidentId ?? "manual-incident-fixture",
		identity: {
			sessionId: "session-under-investigation",
			taskId: "task-under-investigation",
			epoch: 1,
			barrierId: "UNOBSERVED",
			coordinatorInstanceId: "coordinator-1",
			extensionHostInstanceId: "host-1",
		},
		openedAt: now,
		updatedAt: options?.updatedAt ?? now,
		trigger: "manual_operator_report",
		revision: options?.revision ?? 1,
		observations: observationsAt(options?.observationCount ?? 1),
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
	} as AutomaticIncident
}

/** An incident whose persisted representation is ~`payloadChars` bytes of ONE diagnostic record. */
export function incidentWithPayload(
	payloadChars: number,
	incidentId: string,
	options?: { readonly revision?: number; readonly updatedAt?: string },
): AutomaticIncident {
	const base = sealedFixture(8)
	const inventory = base.sources.inventory
	if (!inventory) {
		throw new Error("fixture inventory is missing")
	}
	const entries = inventory.entries ?? []
	const without = entries.filter((e) => e.sourceId !== "dogfood_feature_configuration")
	const sealed = {
		...base,
		sources: {
			...base.sources,
			inventory: {
				...inventory,
				entries: [
					...without,
					entry("dogfood_feature_configuration", [diagnosticRecord("dogfood_feature_configuration", payloadChars)]),
				],
			},
		},
	} as AutomaticIncidentSealedEvidence
	return incidentWith(sealed, { incidentId, ...(options ?? {}) })
}

/** INDEPENDENT measurement of a primary document: its real on-disk UTF-8 byte length. */
export async function actualPrimaryBytes(context: { globalStorageUri: { fsPath: string } }, incidentId: string): Promise<number> {
	const path = join(automaticIncidentDirectory(context, incidentId), "incident.json")
	const raw = await readFile(path, "utf8")
	const size = (await stat(path)).size
	if (Buffer.byteLength(raw, "utf8") !== size) {
		throw new Error(`${incidentId}: stat vs buffer disagreement`)
	}
	return size
}

/** INDEPENDENT measurement of the retained set: real bytes for every reported id. */
export async function actualRetainedSum(
	context: { globalStorageUri: { fsPath: string } },
	ids: readonly string[],
): Promise<number> {
	let total = 0
	for (const id of ids) {
		total += await actualPrimaryBytes(context, id)
	}
	return total
}

export async function withTempStore<T>(prefix: string, run: (dir: string) => Promise<T>): Promise<T> {
	const dir = await mkdtemp(join(tmpdir(), prefix))
	try {
		return await run(dir)
	} finally {
		await rm(dir, { recursive: true, force: true })
	}
}

export const POLICY_8 = (): IncidentBudgetPolicy => resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "8" })
export const POLICY_2 = (): IncidentBudgetPolicy => resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "2" })
