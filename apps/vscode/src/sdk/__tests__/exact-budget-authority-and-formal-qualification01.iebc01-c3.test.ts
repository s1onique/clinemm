/**
 * ACT-CLINEMM-IEBC-01-C3 — W1 RED/GREEN witnesses (R01..R04).
 *
 * Drives the REAL production seams:
 *   - resolveIncidentBudgetPolicy / getEffectiveIncidentBudgetPolicy
 *   - enforceManualIncidentByteBound   (the real manual allocator)
 *   - enforceAutomaticIncidentByteBound (the real automatic bound)
 *   - persistAutomaticIncident / readAutomaticIncidentIndex
 *
 * R01 — exact final serialized-byte admission. The C2 bound measured a CLONE of
 * the candidate with `loss: true` forced (one UTF-8 byte shorter than the real
 * `loss: false`) and then returned the ORIGINAL object unchanged. A document
 * exactly one byte over the bound was therefore "admitted" by the bound and
 * refused by the real persister.
 *
 * R02 — the SAME immutable normalized policy must govern admission, the
 * primary write and the durable index/retention decision: C2 forwarded the
 * policy into admission but re-read the process default inside `updateIndex`.
 *
 * R03 — the operator value must be a CANONICAL base-10 integer: `"08"` and
 * `"0008"` are NOT `"8"`.
 */

import { mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import {
	type AutomaticIncident,
	automaticIncidentPersistedByteLength,
	enforceAutomaticIncidentByteBound,
	MAX_INCIDENT_BYTES,
} from "../automatic-incident-capture"
import {
	automaticIncidentDirectory,
	persistAutomaticIncident,
	readAutomaticIncidentIndex,
} from "../automatic-incident-persistence"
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

function observationsAt(count: number): AutomaticIncident["observations"] {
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
	options?: { readonly incidentId?: string; readonly observationCount?: number },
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
		updatedAt: now,
		trigger: "manual_operator_report",
		revision: 1,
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

function retainedEntry(incident: AutomaticIncident, sourceId: string): SealedEvidenceSourceEntry | undefined {
	return (incident.sealedEvidence?.sources.inventory?.entries ?? []).find((e) => e.sourceId === sourceId)
}

function modelRecordCount(incident: AutomaticIncident): number {
	return retainedEntry(incident, "model_behavior_trace")?.records?.length ?? 0
}

/**
 * Build an incident whose ACTUAL persisted (indented UTF-8) representation is
 * EXACTLY `target` bytes, with the given original `loss.loss` value.
 *
 * Reviewer calibration: start near the default boundary, take the largest
 * model-behavior count whose representation still fits `target`, then extend
 * one already-synthetic record string by the exact residual (one ASCII byte per
 * character, and ASCII is never JSON-escaped).
 */
export function incidentAtExactPersistedBytes(
	target: number,
	options?: { readonly loss?: boolean; readonly observationCount?: number; readonly incidentId?: string },
): AutomaticIncident {
	const withLoss = (incident: AutomaticIncident, loss: boolean): AutomaticIncident => {
		if (loss === incident.loss.loss) {
			return incident
		}
		return { ...incident, loss: { ...incident.loss, loss } }
	}
	const wantedLoss = options?.loss === true
	const measured = (incident: AutomaticIncident): AutomaticIncident => withLoss(incident, wantedLoss)
	let count = 4250
	while (automaticIncidentPersistedByteLength(measured(incidentWith(sealedFixture(count + 1), options))) <= target) {
		count += 1
	}
	const base = measured(incidentWith(sealedFixture(count), options))
	const residual = target - automaticIncidentPersistedByteLength(base)
	expect(residual).toBeGreaterThanOrEqual(0)
	const records = Array.from({ length: count }, (_, i) => modelBehaviorRecord(i))
	const last = records[records.length - 1] as Record<string, unknown>
	records[records.length - 1] = {
		...last,
		reasoningSummary: `${String(last.reasoningSummary)}${"x".repeat(residual)}`,
	}
	const incident = measured(incidentWith(sealedFixture(count, records), options))
	expect(automaticIncidentPersistedByteLength(incident), "fixture is exactly the requested byte length").toBe(target)
	return incident
}

describe("IEBC-01-C3 R01 — exact final serialized-byte admission", () => {
	it("the manual allocator never returns an over-bound loss:false document it measured only as a loss:true clone", () => {
		// ACT-CLINEMM-IEBC-01-C4: the 2 MiB PRESSURE witness is preserved with an
		// EXPLICIT low-budget selection. The DEFAULT is now 8 MiB, so an unset
		// `{}` here would no longer exercise the 2 MiB boundary at all.
		const policy = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "2" })
		const P = policy.perIncidentBytes
		expect(P).toBe(MAX_INCIDENT_BYTES)

		const raw = incidentAtExactPersistedBytes(P + 1)
		// The discriminator: the ORIGINAL representation is exactly one byte OVER
		// the bound, with the original loss flag still false.
		expect(automaticIncidentPersistedByteLength(raw)).toBe(P + 1)
		expect(raw.loss.loss).toBe(false)

		const bounded = enforceManualIncidentByteBound(raw, policy)
		// The exact final representation must govern. This fixture IS trimmable
		// (thousands of interchangeable history records), so the allocator must
		// trim lawfully and the FINAL document must fit the bound.
		expect(automaticIncidentPersistedByteLength(bounded)).toBeLessThanOrEqual(P)
		// ...and the lawful trim is disclosed, never silent.
		expect(bounded.loss.loss).toBe(true)
		expect(bounded.loss.incidentSnapshotTruncations).toBeGreaterThan(0)
		// The incumbent critical minimum and the four diagnostic singletons
		// survive the trim.
		expect(retainedEntry(bounded, "twl_allocation_telemetry")?.records?.length).toBe(1)
		expect(retainedEntry(bounded, "observation_capacity_diagnostic")?.records?.length).toBe(1)
		for (const id of DIAGNOSTIC_SOURCE_IDS) {
			expect(retainedEntry(bounded, id)?.records?.length, `${id} retained`).toBe(1)
		}
		// History was reduced, not emptied.
		expect(modelRecordCount(bounded)).toBeGreaterThan(0)
		expect(modelRecordCount(bounded)).toBeLessThan(modelRecordCount(raw))
	})

	it("the automatic bound trims an over-bound loss:false document instead of returning it unchanged", () => {
		// ACT-CLINEMM-IEBC-01-C4: explicit 2 MiB pressure policy (the default is 8).
		const policy = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "2" })
		const P = policy.perIncidentBytes

		const raw = incidentAtExactPersistedBytes(P + 1, { observationCount: 6 })
		expect(automaticIncidentPersistedByteLength(raw)).toBe(P + 1)
		expect(raw.loss.loss).toBe(false)

		const bounded = enforceAutomaticIncidentByteBound(raw, policy)
		expect(automaticIncidentPersistedByteLength(bounded)).toBeLessThanOrEqual(P)
		expect(bounded.loss.loss).toBe(true)
		expect(bounded.loss.incidentSnapshotTruncations).toBeGreaterThan(0)
		// The ORIGINAL (first) and TERMINAL (last) observations are preserved.
		expect(bounded.observations.length).toBeGreaterThanOrEqual(2)
		expect(bounded.observations.length).toBeLessThan(raw.observations.length)
		expect(bounded.observations[0]).toEqual(raw.observations[0])
		expect(bounded.observations[bounded.observations.length - 1]).toEqual(raw.observations[raw.observations.length - 1])
	})

	it("an IRREDUCIBLE over-bound automatic document fails explicitly at the real persister and is never presented as admitted", async () => {
		// ACT-CLINEMM-IEBC-01-C4: explicit 2 MiB pressure policy (the default is 8).
		const policy = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "2" })
		const P = policy.perIncidentBytes

		// ONE observation: the automatic bound's only lever is intermediate
		// observations, so this document cannot be trimmed by it.
		const raw = incidentAtExactPersistedBytes(P + 1, { incidentId: "r01-irreducible" })
		expect(raw.loss.loss).toBe(false)

		const bounded = enforceAutomaticIncidentByteBound(raw, policy)
		// No trim happened, so the bound must NOT invent a loss disposition to
		// make the document one byte smaller and thus "fit".
		expect(bounded.loss.incidentSnapshotTruncations).toBe(0)
		expect(bounded.loss.loss).toBe(false)
		expect(automaticIncidentPersistedByteLength(bounded)).toBe(P + 1)

		// The REAL persister refuses it explicitly, writes nothing and records
		// no index entry.
		const dir = await mkdtemp(join(tmpdir(), "iebc01-c3-r01-"))
		try {
			const context = { globalStorageUri: { fsPath: dir } }
			const result = await persistAutomaticIncident(context, bounded, undefined, policy)
			expect(result.succeeded).toBe(false)
			expect(result.bytes).toBe(P + 1)
			expect(result.error).toContain(`${P}-byte bound`)
			const { index } = await readAutomaticIncidentIndex(context)
			expect(index.entries.length).toBe(0)
			await expect(
				readFile(join(automaticIncidentDirectory(context, "r01-irreducible"), "incident.json"), "utf8"),
			).rejects.toThrow()
		} finally {
			await rm(dir, { recursive: true, force: true })
		}
	})

	it("does not regress the boundary: a document that ALREADY fits is returned untouched", () => {
		// ACT-CLINEMM-IEBC-01-C4: explicit 2 MiB pressure policy (the default is 8).
		const policy = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "2" })
		const P = policy.perIncidentBytes
		for (const loss of [false, true]) {
			const atBound = incidentAtExactPersistedBytes(P, { loss })
			expect(automaticIncidentPersistedByteLength(atBound)).toBe(P)
			const manual = enforceManualIncidentByteBound(atBound, policy)
			expect(automaticIncidentPersistedByteLength(manual)).toBe(P)
			expect(manual.loss.loss).toBe(loss)
			expect(manual.loss.incidentSnapshotTruncations).toBe(0)
			expect(manual).toBe(atBound)
			const automatic = enforceAutomaticIncidentByteBound(atBound, policy)
			expect(automaticIncidentPersistedByteLength(automatic)).toBe(P)
			expect(automatic.loss.loss).toBe(loss)
			expect(automatic).toBe(atBound)
		}
	})
})

describe("IEBC-01-C3 R02 — the resolved policy governs admission, write AND durable retention", () => {
	it("an explicit 8 MiB policy retains all four 4.1 MiB incidents (aggregate A = 32 MiB), not three", async () => {
		const policy = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "8" })
		expect(policy.configSource).toBe("operator_environment")
		expect(policy.perIncidentBytes).toBe(8 * 1048576)
		expect(policy.aggregateRetainedBytes).toBe(32 * 1048576)
		expect(policy.exportMemberBytes).toBe(32 * 1048576)
		// ACT-CLINEMM-IEBC-01-C4: the DEFAULT is now 8 MiB, so the process
		// default NO LONGER differs from the explicit 8 MiB policy: this
		// witness can no longer discriminate a lost forwarding parameter on
		// its own. The isolated-process witness in
		// `eight-mib-default-and-native-qualification-closure01.iebc01-c4.test.ts`
		// (C4 R02) restores the discriminator by pinning the effectIVE PROCESS
		// policy to 2 MiB while the operation policy is explicitly 8 MiB.
		expect(getEffectiveIncidentBudgetPolicy().configuredMib).toBe(8)

		const dir = await mkdtemp(join(tmpdir(), "iebc01-c3-r02-"))
		try {
			const context = { globalStorageUri: { fsPath: dir } }
			const ids = ["r02-incident-0", "r02-incident-1", "r02-incident-2", "r02-incident-3"]
			const persistedBytes: number[] = []
			for (const incidentId of ids) {
				const incident = incidentWith(sealedFixture(8500), { incidentId })
				const expectedBytes = automaticIncidentPersistedByteLength(incident)
				// Each incident is over the 2 MiB default and under the 8 MiB bound.
				expect(expectedBytes, incidentId).toBeGreaterThan(2 * 1048576)
				expect(expectedBytes, incidentId).toBeLessThanOrEqual(policy.perIncidentBytes)
				const result = await persistAutomaticIncident(context, incident, undefined, policy)
				expect(result.succeeded, `${incidentId} persisted`).toBe(true)
				expect(result.bytes, `${incidentId} bytes`).toBe(expectedBytes)
				persistedBytes.push(expectedBytes)
			}

			const { index, corrupt } = await readAutomaticIncidentIndex(context)
			expect(corrupt).toBe(false)

			// ALL FOUR are retained, in insertion order, and each durable index
			// entry carries the PERSISTED (indented) byte count.
			expect(index.entries.map((e) => e.incidentId)).toEqual(ids)
			expect(index.entries.map((e) => e.bytes)).toEqual(persistedBytes)
			const total = index.entries.reduce((sum, e) => sum + e.bytes, 0)
			expect(total).toBe(4 * persistedBytes[0])
			expect(total).toBeLessThanOrEqual(policy.aggregateRetainedBytes)

			// The PHYSICAL primary documents exist for every retained id and their
			// real on-disk UTF-8 byte length equals the index's recorded bytes.
			for (let i = 0; i < ids.length; i += 1) {
				const raw = await readFile(join(automaticIncidentDirectory(context, ids[i]), "incident.json"), "utf8")
				expect(Buffer.byteLength(raw, "utf8"), ids[i]).toBe(persistedBytes[i])
			}
		} finally {
			await rm(dir, { recursive: true, force: true })
		}
	})

	it("the explicit 2 MiB low-budget policy still retains 4 incidents of 2 MiB-class size and evicts oldest-first past the count", async () => {
		// ACT-CLINEMM-IEBC-01-C4: the DEFAULT is now 8 MiB (A = 32 MiB); the
		// 2 MiB LOW-BUDGET selection keeps the original aggregate A = 12 MiB.
		const policy = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "2" })
		expect(policy.aggregateRetainedBytes).toBe(12 * 1048576)
		const dir = await mkdtemp(join(tmpdir(), "iebc01-c3-r02-default-"))
		try {
			const context = { globalStorageUri: { fsPath: dir } }
			const ids = ["d0", "d1", "d2", "d3", "d4"]
			for (const incidentId of ids) {
				const incident = incidentWith(sealedFixture(800), { incidentId })
				expect(automaticIncidentPersistedByteLength(incident)).toBeLessThanOrEqual(policy.perIncidentBytes)
				const result = await persistAutomaticIncident(context, incident, undefined, policy)
				expect(result.succeeded, `${incidentId} persisted`).toBe(true)
			}
			const { index } = await readAutomaticIncidentIndex(context)
			// count = 4, oldest evicted first.
			expect(index.entries.map((e) => e.incidentId)).toEqual(["d1", "d2", "d3", "d4"])
			await expect(readFile(join(automaticIncidentDirectory(context, "d0"), "incident.json"), "utf8")).rejects.toThrow()
		} finally {
			await rm(dir, { recursive: true, force: true })
		}
	})
})

describe("IEBC-01-C3 R03 — canonical operator configuration", () => {
	it("accepts EXACTLY the canonical 2..8 range and rejects every non-canonical form", () => {
		// The canonical domain, checked against INDEPENDENT expected arithmetic.
		for (let mib = INCIDENT_BUDGET_MIN_MIB; mib <= INCIDENT_BUDGET_MAX_MIB; mib += 1) {
			const policy = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: String(mib) })
			const expectedP = mib * 1048576
			expect(policy.configSource, `mib=${mib}`).toBe("operator_environment")
			expect(policy.configuredMib, `mib=${mib}`).toBe(mib)
			expect(policy.perIncidentBytes, `mib=${mib}`).toBe(expectedP)
			expect(policy.aggregateRetainedBytes, `mib=${mib}`).toBe(Math.max(12582912, 4 * expectedP))
			expect(policy.exportMemberBytes, `mib=${mib}`).toBe(4 * expectedP)
			expect(policy.retainedIncidentCount, `mib=${mib}`).toBe(4)
			expect(policy.invalidReason, `mib=${mib}`).toBeUndefined()
		}

		// The unset default.
		const unset = resolveIncidentBudgetPolicy({})
		expect(unset.configSource).toBe("default")
		expect(unset.configuredMib).toBe(8)
		expect(unset.perIncidentBytes).toBe(8388608)
		expect(unset.aggregateRetainedBytes).toBe(33554432)
		expect(unset.exportMemberBytes).toBe(33554432)

		// EVERY non-canonical form falls back to the DEFAULT 8 MiB with a bounded
		// reason and NEVER echoes the raw value. The numeric fallback equals the
		// valid "8" selection, so the CLASSIFICATION is the load-bearing part.
		const rejected: readonly [string, string][] = [
			["08", "non_canonical_integer"],
			["0008", "non_canonical_integer"],
			["008", "non_canonical_integer"],
			["+8", "non_canonical_integer"],
			[" 8", "non_canonical_integer"],
			["8 ", "non_canonical_integer"],
			["8\n", "non_canonical_integer"],
			["8MiB", "non_canonical_integer"],
			["8.0", "non_canonical_integer"],
			["8e0", "non_canonical_integer"],
			["-4", "non_canonical_integer"],
			["0x8", "non_canonical_integer"],
			["", "empty"],
			["0", "out_of_range"],
			["1", "out_of_range"],
			["9", "out_of_range"],
			["16", "out_of_range"],
			["99999999999999999999", "unsafe_integer"],
		]
		for (const [raw, reason] of rejected) {
			const policy = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: raw })
			const label = `raw=${JSON.stringify(raw)}`
			expect(policy.configSource, label).toBe("invalid_default")
			expect(policy.configuredMib, label).toBe(8)
			expect(policy.perIncidentBytes, label).toBe(8388608)
			expect(policy.aggregateRetainedBytes, label).toBe(33554432)
			expect(policy.exportMemberBytes, label).toBe(33554432)
			expect(policy.invalidReason, label).toBe(reason)
			if (raw.length > 1) {
				// The raw value is never echoed as a VALUE: the bounded
				// tokens and the numeric budgets are the only strings.
				expect(JSON.stringify(policy), `no raw echo for ${label}`).not.toContain(JSON.stringify(raw))
				expect(Object.values(policy), `no raw value for ${label}`).not.toContain(raw)
			}
		}
		// ACT-CLINEMM-IEBC-01-C4: leading zeros NEVER grant a larger capacity,
		// and — because the fallback is now 8 MiB — the CLASSIFICATION is what
		// separates an invalid "08" from a valid operator "8".
		expect(resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "08" }).perIncidentBytes).toBe(8388608)
		expect(resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "08" }).configSource).toBe("invalid_default")
		expect(resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "8" }).configSource).toBe("operator_environment")
	})

	it("resolves one immutable process-start policy object", () => {
		const first = getEffectiveIncidentBudgetPolicy()
		const second = getEffectiveIncidentBudgetPolicy()
		expect(first).toBe(second)
		expect(Object.isFrozen(first)).toBe(true)
	})
})

describe("IEBC-01-C3 R04 — deterministic subordinate diagnostic priority", () => {
	/** A singleton diagnostic record carrying an exact ASCII payload. */
	function diagnosticRecord(sourceId: string, payloadChars: number): Record<string, unknown> {
		return { sourceId, note: "x".repeat(payloadChars) }
	}

	/**
	 * The two diagnostics each fit with the incumbent minima on their own, but
	 * NOT jointly:
	 *
	 *   m0 (incident + entry metadata + incumbent minima) ~ a few KiB
	 *   1,000,000 + m0 <= P   (dogfood alone fits)
	 *   1,100,000 + m0 <= P   (hep compaction alone fits)
	 *   2,100,000 + m0 >  P   (never both: P = 2,097,152)
	 */
	function twoDiagnosticSealed(order: readonly string[]): AutomaticIncidentSealedEvidence {
		const base = sealedFixture(6000)
		const diagnostics: Record<string, SealedEvidenceSourceEntry> = {
			dogfood_feature_configuration: entry("dogfood_feature_configuration", [
				diagnosticRecord("dogfood_feature_configuration", 1_000_000),
			]),
			hep_compaction_shadow_availability: entry("hep_compaction_shadow_availability", [
				diagnosticRecord("hep_compaction_shadow_availability", 1_100_000),
			]),
		}
		const entries = base.sources.inventory?.entries ?? []
		const withoutDiagnostics = entries.filter(
			(e) => e.sourceId !== "dogfood_feature_configuration" && e.sourceId !== "hep_compaction_shadow_availability",
		)
		const ordered = order.map((id) => diagnostics[id]).filter((e): e is SealedEvidenceSourceEntry => e !== undefined)
		return {
			...base,
			sources: {
				...base.sources,
				inventory: {
					...base.sources.inventory!,
					entries: [...withoutDiagnostics, ...ordered],
				},
			},
		} as AutomaticIncidentSealedEvidence
	}

	it("admits the HIGHER-priority diagnostic under tight collective feasibility, in BOTH physical inventory orders", () => {
		// ACT-CLINEMM-IEBC-01-C4: the TIGHT collective feasibility fixture is a
		// 2 MiB pressure witness (dogfood 1,000,000 + hep 1,100,000 > 2,097,152
		// but each fits alone). The default is now 8 MiB, so the pressure
		// policy must be selected explicitly.
		const policy = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "2" })
		const P = policy.perIncidentBytes

		const dogfoodFirst = enforceManualIncidentByteBound(
			incidentWith(twoDiagnosticSealed(["dogfood_feature_configuration", "hep_compaction_shadow_availability"])),
			policy,
		)
		const hepFirst = enforceManualIncidentByteBound(
			incidentWith(twoDiagnosticSealed(["hep_compaction_shadow_availability", "dogfood_feature_configuration"])),
			policy,
		)

		for (const [label, bounded] of [
			["dogfood-first", dogfoodFirst],
			["hep-first", hepFirst],
		] as const) {
			// The document fits the exact bound and the trim is disclosed.
			expect(automaticIncidentPersistedByteLength(bounded), label).toBeLessThanOrEqual(P)
			expect(bounded.loss.loss, label).toBe(true)
			// The incumbent minima survive in both orders.
			expect(retainedEntry(bounded, "twl_allocation_telemetry")?.records?.length, `${label} twl`).toBe(1)
			expect(retainedEntry(bounded, "observation_capacity_diagnostic")?.records?.length, `${label} capacity`).toBe(1)
			// The HIGHER-priority diagnostic is admitted...
			expect(retainedEntry(bounded, "dogfood_feature_configuration")?.records?.length, `${label} dogfood`).toBe(1)
			expect(retainedEntry(bounded, "dogfood_feature_configuration")?.availability, `${label} dogfood availability`).toBe(
				"AVAILABLE",
			)
			// ...and the lower-priority one is honestly reported as evicted.
			const hep = retainedEntry(bounded, "hep_compaction_shadow_availability")
			expect(hep?.records?.length, `${label} hep`).toBe(0)
			expect(hep?.availability, `${label} hep availability`).toBe("EVICTED")
			expect(hep?.loss, `${label} hep loss`).toBe(true)
		}

		// The two physical orders select the SAME retained diagnostic set.
		expect(retainedEntry(dogfoodFirst, "dogfood_feature_configuration")?.records?.length, "order-independent selection").toBe(
			retainedEntry(hepFirst, "dogfood_feature_configuration")?.records?.length,
		)
	})
})
