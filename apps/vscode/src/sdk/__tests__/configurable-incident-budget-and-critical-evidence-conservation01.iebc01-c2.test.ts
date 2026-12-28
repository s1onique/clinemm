/**
 * ACT-CLINEMM-IEBC-01-C2 — W4 GREEN witness (Q01..Q03, focused).
 *
 * Drives the REAL production seams:
 *   - resolveIncidentBudgetPolicy / getEffectiveIncidentBudgetPolicy
 *   - enforceManualIncidentByteBound (the real allocator)
 *   - enforceAutomaticIncidentByteBound (the real automatic bound)
 *
 * The fixture is SYNTHETIC_REAL: an already-acquired, privacy-valid sealed
 * inventory shaped like the 2026-12-28 operator incident, using the REAL
 * producer identity scopes (three HOST_SCOPED, one SESSION_SCOPED).
 *
 * Note: the production constants MAX_INCIDENT_BYTES etc. remain the
 * DEFAULT/CEILING compatibility values; the ACTIVE policy is the resolved
 * one passed into the allocator.
 */

import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import {
	type AutomaticIncident,
	automaticIncidentByteLength,
	automaticIncidentPersistedByteLength,
	enforceAutomaticIncidentByteBound,
	MAX_INCIDENT_BYTES,
} from "../automatic-incident-capture"
import { persistAutomaticIncident, readAutomaticIncidentIndex } from "../automatic-incident-persistence"
import {
	getEffectiveIncidentBudgetPolicy,
	INCIDENT_BUDGET_MAX_MIB,
	INCIDENT_BUDGET_MIN_MIB,
	resolveIncidentBudgetPolicy,
} from "../incident-budget-policy"
import type { AutomaticIncidentSealedEvidence, SealedEvidenceSourceEntry } from "../incident-sealed-evidence"
import { enforceManualIncidentByteBound } from "../manual-incident-capture"

const PRODUCER_IDENTITY_SCOPE: Record<string, string> = {
	twl_allocation_telemetry: "TASK_SCOPED",
	observation_capacity_diagnostic: "HOST_SCOPED",
	execution_stagnation_decision_snapshot: "SESSION_SCOPED",
	dogfood_feature_configuration: "HOST_SCOPED",
	hep_twl_allocation_shadow_availability: "HOST_SCOPED",
	hep_compaction_shadow_availability: "HOST_SCOPED",
	model_behavior_trace: "TASK_SCOPED",
}

function modelBehaviorRecord(index: number): Record<string, unknown> {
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

function entry(sourceId: string, records: readonly unknown[]): SealedEvidenceSourceEntry {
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

const DIAGNOSTIC_SOURCE_IDS = [
	"execution_stagnation_decision_snapshot",
	"dogfood_feature_configuration",
	"hep_twl_allocation_shadow_availability",
	"hep_compaction_shadow_availability",
] as const

function sealedFixture(modelBehaviorCount: number): AutomaticIncidentSealedEvidence {
	const modelRecords = Array.from({ length: modelBehaviorCount }, (_, i) => modelBehaviorRecord(i))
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

function incidentWith(sealed: AutomaticIncidentSealedEvidence): AutomaticIncident {
	const now = "2026-06-12T00:00:00.000Z"
	return {
		schemaVersion: 1,
		incidentId: "manual-incident-fixture",
		identity: {
			sessionId: "session-under-investigation",
			taskId: "task-under-investigation",
			epoch: 1,
			barrierId: "UNOBSERVED",
			coordinatorInstanceId: "coordinator-1",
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
				dedupKey: "manual|task-under-investigation|fixture",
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
	} as AutomaticIncident
}

function retainedEntry(incident: AutomaticIncident, sourceId: string): SealedEvidenceSourceEntry | undefined {
	return (incident.sealedEvidence?.sources.inventory?.entries ?? []).find((e) => e.sourceId === sourceId)
}

describe("IEBC-01-C2 Q01 — diagnostic singleton retention at the explicit 2 MiB pressure bound", () => {
	it("conserves the incumbent minima AND all four diagnostic singletons while bulk yields", () => {
		// ACT-CLINEMM-IEBC-01-C4: the 2 MiB PRESSURE fixture is preserved with
		// an explicit low-budget selection — the DEFAULT is now 8 MiB.
		const defaultPolicy = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "2" })
		expect(defaultPolicy.perIncidentBytes).toBe(MAX_INCIDENT_BYTES)

		const raw = incidentWith(sealedFixture(6000))
		expect(automaticIncidentPersistedByteLength(raw)).toBeGreaterThan(defaultPolicy.perIncidentBytes)

		const bounded = enforceManualIncidentByteBound(raw, defaultPolicy)

		// Incumbent critical minima survive.
		expect(retainedEntry(bounded, "twl_allocation_telemetry")?.records?.length).toBe(1)
		expect(retainedEntry(bounded, "observation_capacity_diagnostic")?.records?.length).toBe(1)

		// The four previously-evicted diagnostic singletons now survive.
		for (const id of DIAGNOSTIC_SOURCE_IDS) {
			const e = retainedEntry(bounded, id)
			expect(e?.records?.length, `${id} retained`).toBe(1)
			expect(e?.availability, `${id} availability`).toBe("AVAILABLE")
			expect(e?.loss, `${id} loss`).toBe(false)
		}

		// Bulk history yields under pressure (it is not protected).
		expect(retainedEntry(bounded, "model_behavior_trace")?.records?.length).toBeGreaterThan(0)
		expect(retainedEntry(bounded, "model_behavior_trace")?.records?.length).toBeLessThan(6000)

		// The final materialized document fits the bound AFTER loss metadata.
		expect(automaticIncidentPersistedByteLength(bounded)).toBeLessThanOrEqual(defaultPolicy.perIncidentBytes)
	})
})

describe("IEBC-01-C2 Q02 — operator budget resolution", () => {
	it("maps unset/2/8 to the documented P/A/E and rejects invalid values safely", () => {
		// ACT-CLINEMM-IEBC-01-C4: the DEFAULT budget is now 8 MiB.
		const def = resolveIncidentBudgetPolicy({})
		expect(def.configuredMib).toBe(8)
		expect(def.configSource).toBe("default")
		expect(def.perIncidentBytes).toBe(8 * 1024 * 1024)
		expect(def.aggregateRetainedBytes).toBe(32 * 1024 * 1024)
		expect(def.exportMemberBytes).toBe(32 * 1024 * 1024)
		expect(def.retainedIncidentCount).toBe(4)

		const two = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "2" })
		expect(two.configSource).toBe("operator_environment")
		expect(two.perIncidentBytes).toBe(2 * 1024 * 1024)
		expect(two.aggregateRetainedBytes).toBe(12 * 1024 * 1024)
		expect(two.exportMemberBytes).toBe(8 * 1024 * 1024)

		const eight = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "8" })
		expect(eight.configSource).toBe("operator_environment")
		expect(eight.perIncidentBytes).toBe(8 * 1024 * 1024)
		expect(eight.aggregateRetainedBytes).toBe(32 * 1024 * 1024)
		expect(eight.exportMemberBytes).toBe(32 * 1024 * 1024)

		const intermediate = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "5" })
		expect(intermediate.perIncidentBytes).toBe(5 * 1024 * 1024)

		// Invalid values fall back to the DEFAULT 8 MiB with a bounded reason.
		for (const [raw, reason] of [
			["", "empty"],
			["3.5", "non_canonical_integer"],
			["-4", "non_canonical_integer"],
			["8MiB", "non_canonical_integer"],
			["08", "non_canonical_integer"],
			["0", "out_of_range"],
			["1", "out_of_range"],
			["9", "out_of_range"],
			["99999999999999999999", "unsafe_integer"],
		] as const) {
			const p = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: raw })
			expect(p.configuredMib, `raw=${raw}`).toBe(8)
			expect(p.configSource).toBe("invalid_default")
			expect(p.invalidReason, `raw=${raw}`).toBe(reason)
			// The raw value is never echoed into the policy object. (`""` is
			// trivially contained in every string, so only non-empty raw
			// values carry the echo-check.)
			if (raw.length > 0) {
				expect(JSON.stringify(p)).not.toContain(`"${raw}"`)
			}
		}

		// Hard ceilings: no valid input exceeds 8 MiB.
		expect(INCIDENT_BUDGET_MAX_MIB).toBe(8)
		expect(INCIDENT_BUDGET_MIN_MIB).toBe(2)
		expect(resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "8" }).perIncidentBytes).toBeLessThanOrEqual(
			8 * 1024 * 1024,
		)
	})

	it("resolves to one process-start stable effective policy", () => {
		expect(getEffectiveIncidentBudgetPolicy()).toBe(getEffectiveIncidentBudgetPolicy())
	})
})

describe("IEBC-01-C2 Q03 — compact-vs-persisted byte authority", () => {
	it("enforceAutomaticIncidentByteBound now admits on the PERSISTED measure", async () => {
		const raw = incidentWith(sealedFixture(4300))
		const compact = automaticIncidentByteLength(raw)
		const persisted = automaticIncidentPersistedByteLength(raw)
		// ACT-CLINEMM-IEBC-01-C4: explicit 2 MiB pressure policy (the default is 8).
		const policy = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "2" })
		// The discriminator: compact fits, persisted exceeds.
		expect(compact).toBeLessThanOrEqual(policy.perIncidentBytes)
		expect(persisted).toBeGreaterThan(policy.perIncidentBytes)

		// ACT-CLINEMM-IEBC-01-C3 (R05): the pre-correction witness stopped at
		// `expect(bounded).toBeDefined()`. That assertion is satisfied by ANY
		// object, including the pre-correction behaviour where the original
		// loss:false document (one byte OVER the bound) was returned UNCHANGED
		// because the bound measured a loss:true CLONE. The witness below
		// asserts the EXACT final bytes and the REAL persistence decision.
		const bounded = enforceAutomaticIncidentByteBound(raw, policy)

		// This fixture carries ONE observation: the automatic bound's only
		// lever is intermediate observations, so nothing can be trimmed. The
		// result must therefore be honestly over-bound — NOT dressed up as
		// fitting by inventing a loss disposition.
		expect(bounded.loss.incidentSnapshotTruncations).toBe(0)
		expect(bounded.loss.loss).toBe(false)
		expect(automaticIncidentPersistedByteLength(bounded)).toBe(persisted)
		expect(automaticIncidentPersistedByteLength(bounded)).toBeGreaterThan(policy.perIncidentBytes)

		// The REAL persister refuses it explicitly: no successful persistence,
		// no artifact and no durable index entry.
		const dir = await mkdtemp(join(tmpdir(), "iebc01-c2-q03-"))
		try {
			const context = { globalStorageUri: { fsPath: dir } }
			const result = await persistAutomaticIncident(context, bounded, undefined, policy)
			expect(result.succeeded).toBe(false)
			expect(result.bytes).toBe(persisted)
			expect(result.error).toBe(`incident exceeds the ${policy.perIncidentBytes}-byte bound`)
			const { index } = await readAutomaticIncidentIndex(context)
			expect(index.entries.length).toBe(0)
		} finally {
			await rm(dir, { recursive: true, force: true })
		}
	})
})
