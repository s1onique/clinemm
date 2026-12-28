/**
 * ACT-CLINEMM-IEBC-01-C4 — W1/W2/W3 executable witnesses.
 *
 * Drives the REAL production seams:
 *   - resolveIncidentBudgetPolicy / getEffectiveIncidentBudgetPolicy
 *   - enforceManualIncidentByteBound / enforceAutomaticIncidentByteBound
 *   - persistAutomaticIncident / readAutomaticIncidentIndex /
 *     restoreAutomaticIncidents / readPersistedIncidentArtifact
 *   - buildAutomaticIncidentExportBundle / writeAutomaticIncidentZip
 *
 * W1 — 8 MiB is the normal incident budget. Explicit 2 keeps the low-budget
 * mode; an invalid value falls back to the SAME absent default 8 MiB with a
 * bounded classification/reason (so "08" and "8" have the same numeric quota
 * but a DIFFERENT authority classification).
 *
 * W2 — legacy durable accounting. The predecessor durable index recorded the
 * COMPACT byte cost of an incident while the persister wrote the INDENTED
 * document. `updateIndex` carried those entries forward and summed the
 * RECORDED numbers, so the aggregate bound A was enforced over an understated
 * total. The retained inventory is now reconciled against the ACTUAL persisted
 * primary documents.
 */

import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import {
	type AutomaticIncident,
	automaticIncidentByteLength,
	automaticIncidentPersistedByteLength,
	enforceAutomaticIncidentByteBound,
} from "../automatic-incident-capture"
import { buildAutomaticIncidentExportBundle, writeAutomaticIncidentZip } from "../automatic-incident-export"
import {
	type AutomaticIncidentIndex,
	type AutomaticIncidentIndexEntry,
	automaticIncidentDirectory,
	automaticIncidentsRoot,
	persistAutomaticIncident,
	readAutomaticIncidentIndex,
	readPersistedIncidentArtifact,
	restoreAutomaticIncidents,
} from "../automatic-incident-persistence"
import {
	getEffectiveIncidentBudgetPolicy,
	INCIDENT_BUDGET_DEFAULT_MIB,
	INCIDENT_BUDGET_MAX_MIB,
	INCIDENT_BUDGET_MIN_MIB,
	incidentBudgetProvenance,
	resolveIncidentBudgetPolicy,
	unknownIncidentBudgetProvenance,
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

const DIAGNOSTIC_SOURCE_IDS = [
	"execution_stagnation_decision_snapshot",
	"dogfood_feature_configuration",
	"hep_twl_allocation_shadow_availability",
	"hep_compaction_shadow_availability",
] as const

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

function sealedFixture(modelBehaviorCount: number, records?: readonly unknown[]): AutomaticIncidentSealedEvidence {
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

function incidentWith(
	sealed: AutomaticIncidentSealedEvidence,
	options?: { readonly incidentId?: string; readonly observationCount?: number; readonly revision?: number },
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

function retainedEntry(incident: AutomaticIncident, sourceId: string): SealedEvidenceSourceEntry | undefined {
	return (incident.sealedEvidence?.sources.inventory?.entries ?? []).find((e) => e.sourceId === sourceId)
}

function modelRecordCount(incident: AutomaticIncident): number {
	return retainedEntry(incident, "model_behavior_trace")?.records?.length ?? 0
}

function diagnosticRecord(sourceId: string, payloadChars: number): Record<string, unknown> {
	return { sourceId, note: "x".repeat(payloadChars) }
}

/**
 * An incident carrying `count` TINY model-behavior records.
 *
 * The compact/indented ratio is largest for SMALL records (indentation is a
 * fixed per-line cost), which is exactly what makes the legacy COMPACT
 * byte recording diverge sharply from the ACTUAL persisted document.
 */
function incidentWithTinyRecords(count: number, incidentId: string): AutomaticIncident {
	const base = sealedFixture(0)
	const entries = (base.sources.inventory?.entries ?? []).map((e) =>
		e.sourceId === "model_behavior_trace"
			? { ...e, records: Array.from({ length: count }, (_, i) => ({ i })), recordCount: count, selectedRecordCount: count }
			: e,
	)
	const sealed = {
		...base,
		sources: { ...base.sources, inventory: { ...base.sources.inventory!, entries } },
	} as AutomaticIncidentSealedEvidence
	return incidentWith(sealed, { incidentId })
}

/** An incident whose persisted representation is ~`payloadChars` bytes of ONE diagnostic record. */
function incidentWithPayload(payloadChars: number, incidentId: string): AutomaticIncident {
	const base = sealedFixture(8)
	const entries = base.sources.inventory?.entries ?? []
	const without = entries.filter((e) => e.sourceId !== "dogfood_feature_configuration")
	const sealed = {
		...base,
		sources: {
			...base.sources,
			inventory: {
				...base.sources.inventory!,
				entries: [
					...without,
					entry("dogfood_feature_configuration", [diagnosticRecord("dogfood_feature_configuration", payloadChars)]),
				],
			},
		},
	} as AutomaticIncidentSealedEvidence
	return incidentWith(sealed, { incidentId })
}

/**
 * Build an incident whose ACTUAL persisted (indented UTF-8) representation is
 * EXACTLY `target` bytes, using a BINARY SEARCH over the model-behavior count
 * so an 8 MiB fixture is built in a handful of serializations.
 */
function incidentAtExactPersistedBytes(
	target: number,
	options?: { readonly loss?: boolean; readonly observationCount?: number; readonly incidentId?: string },
): AutomaticIncident {
	const withLoss = (incident: AutomaticIncident, loss: boolean): AutomaticIncident =>
		loss === incident.loss.loss ? incident : { ...incident, loss: { ...incident.loss, loss } }
	const wantedLoss = options?.loss === true
	const measured = (incident: AutomaticIncident): AutomaticIncident => withLoss(incident, wantedLoss)
	const size = (count: number): number =>
		automaticIncidentPersistedByteLength(measured(incidentWith(sealedFixture(count), options)))
	let low = 0
	let high = 1
	while (size(high) <= target) {
		high *= 2
		if (high > 400_000) {
			throw new Error(`fixture target ${target} too large for binary search`)
		}
	}
	while (low + 1 < high) {
		const mid = Math.floor((low + high) / 2)
		if (size(mid) <= target) {
			low = mid
		} else {
			high = mid
		}
	}
	const count = Math.max(0, low)
	const base = measured(incidentWith(sealedFixture(count), options))
	const residual = target - automaticIncidentPersistedByteLength(base)
	expect(residual).toBeGreaterThanOrEqual(0)
	const records = Array.from({ length: count }, (_, i) => modelBehaviorRecord(i))
	if (count > 0) {
		const last = records[records.length - 1] as Record<string, unknown>
		records[records.length - 1] = {
			...last,
			reasoningSummary: `${String(last.reasoningSummary)}${"x".repeat(residual)}`,
		}
	}
	const incident = measured(incidentWith(sealedFixture(count, records), options))
	expect(automaticIncidentPersistedByteLength(incident), "fixture is exactly the requested byte length").toBe(target)
	return incident
}

/**
 * Seed a PREDECESSOR-FORMAT durable index: entries carry the COMPACT byte cost
 * (`automaticIncidentByteLength`, the pre-C2 recorded value) and NO
 * `bytesMeasurement` state, alongside the REAL matching primary documents
 * (which are the INDENTED representation — therefore strictly LARGER).
 */
async function seedLegacyIndex(
	root: string,
	seeds: readonly { readonly incidentId: string; readonly incident: AutomaticIncident }[],
): Promise<{ readonly compact: number[]; readonly actual: number[] }> {
	const compact: number[] = []
	const actual: number[] = []
	const entries: AutomaticIncidentIndexEntry[] = []
	await mkdir(root, { recursive: true })
	for (const seed of seeds) {
		const serialized = JSON.stringify(seed.incident, null, 2)
		const dir = join(root, seed.incidentId)
		await mkdir(dir, { recursive: true })
		await writeFile(join(dir, "incident.json"), serialized, "utf8")
		const onDisk = (await stat(join(dir, "incident.json"))).size
		const compactBytes = automaticIncidentByteLength(seed.incident)
		// The discriminator: the LEGACY recorded (compact) cost really is
		// strictly smaller than the document that is actually on disk.
		expect(compactBytes, seed.incidentId).toBeLessThan(onDisk)
		compact.push(compactBytes)
		actual.push(onDisk)
		entries.push({
			incidentId: seed.incidentId,
			taskId: "task-under-investigation",
			sessionId: "session-under-investigation",
			epoch: 1,
			openedAt: seed.incident.openedAt,
			updatedAt: seed.incident.updatedAt,
			revision: seed.incident.revision,
			bytes: compactBytes,
			trigger: seed.incident.trigger,
		})
	}
	const index: AutomaticIncidentIndex = {
		schemaVersion: 1,
		updatedAt: "2026-06-12T00:00:00.000Z",
		entries,
	}
	await writeFile(join(root, "index.json"), JSON.stringify(index, null, 2), "utf8")
	return { compact, actual }
}

describe("IEBC-01-C4 W1 — the normal incident budget is 8 MiB", () => {
	it("an ABSENT setting captures, persists and reloads a >2 MiB diagnostic payload the old 2 MiB default evicted", async () => {
		const policy = resolveIncidentBudgetPolicy({})
		expect(policy.configuredMib).toBe(8)
		expect(policy.configSource).toBe("default")
		expect(policy.perIncidentBytes).toBe(8388608)
		expect(policy.aggregateRetainedBytes).toBe(33554432)
		expect(policy.exportMemberBytes).toBe(33554432)
		expect(policy.retainedIncidentCount).toBe(4)
		expect(INCIDENT_BUDGET_DEFAULT_MIB).toBe(8)

		// A payload the OLD 2 MiB default could NOT carry (its persisted
		// document is > 2 MiB) and that the 8 MiB default carries UNTRIMMED.
		const raw = incidentWithPayload(2_600_000, "c4-default-eight")
		const rawBytes = automaticIncidentPersistedByteLength(raw)
		expect(rawBytes).toBeGreaterThan(2 * 1048576)
		expect(rawBytes).toBeLessThanOrEqual(policy.perIncidentBytes)

		const bounded = enforceManualIncidentByteBound(raw, policy)
		// The whole point of the new default: NO trim happened.
		expect(bounded).toBe(raw)
		expect(bounded.loss.loss).toBe(false)
		expect(bounded.loss.incidentSnapshotTruncations).toBe(0)
		expect(automaticIncidentPersistedByteLength(bounded)).toBe(rawBytes)
		expect(retainedEntry(bounded, "twl_allocation_telemetry")?.records?.length).toBe(1)
		expect(retainedEntry(bounded, "observation_capacity_diagnostic")?.records?.length).toBe(1)
		for (const id of DIAGNOSTIC_SOURCE_IDS) {
			expect(retainedEntry(bounded, id)?.records?.length, `${id} retained`).toBe(1)
		}

		const provenance = incidentBudgetProvenance(policy)
		expect(provenance.configSource).toBe("default")
		expect(provenance.perIncidentBytes).toBe(8388608)

		const dir = await mkdtemp(join(tmpdir(), "iebc01-c4-w1-"))
		try {
			const context = { globalStorageUri: { fsPath: dir } }
			// Persist through the REAL persister with the PROCESS-EFFECTIVE
			// default policy (no explicit policy argument).
			const result = await persistAutomaticIncident(context, bounded)
			expect(result.succeeded).toBe(true)
			expect(result.bytes).toBe(rawBytes)
			expect(result.retainedQuotaExact).toBe(true)
			expect(result.retainedIncidentIds).toEqual(["c4-default-eight"])
			expect(result.retainedMeasuredBytes).toBe(rawBytes)

			// EXACT primary-document bytes on disk, independently measured.
			const path = join(automaticIncidentDirectory(context, "c4-default-eight"), "incident.json")
			const onDisk = await readFile(path, "utf8")
			expect(Buffer.byteLength(onDisk, "utf8")).toBe(rawBytes)
			expect((await stat(path)).size).toBe(rawBytes)

			const { index, corrupt } = await readAutomaticIncidentIndex(context)
			expect(corrupt).toBe(false)
			expect(index.entries.map((e) => e.incidentId)).toEqual(["c4-default-eight"])
			expect(index.entries[0]?.bytes).toBe(rawBytes)
			expect(index.entries[0]?.bytesMeasurement).toBe("MEASURED")

			// Reload through the real readers: diagnostics survived.
			const restored = await restoreAutomaticIncidents(context)
			expect(restored.corruptIncidentIds).toEqual([])
			expect(restored.incidents.length).toBe(1)
			const reloaded = restored.incidents[0]!
			expect(modelRecordCount(reloaded)).toBe(8)
			for (const id of DIAGNOSTIC_SOURCE_IDS) {
				expect(retainedEntry(reloaded, id)?.records?.length, `${id} reloaded`).toBe(1)
			}
			const byId = await readPersistedIncidentArtifact(context, "c4-default-eight")
			expect(byId?.incidentId).toBe("c4-default-eight")

			// Export authority is resolved INDEPENDENTLY: the default 32 MiB
			// member bound (the explicit-2 export bound was 8 MiB).
			const exportPolicy = getEffectiveIncidentBudgetPolicy()
			expect(exportPolicy.exportMemberBytes).toBe(33554432)

			const bundle = buildAutomaticIncidentExportBundle({
				incident: reloaded,
				buildIdentity: { schemaVersion: 1, status: "UNOBSERVED" } as never,
			} as never)
			// The export bundle is capped per-string / per-array (an existing
			// export invariant), so its size is NOT the incident size. What
			// this witness asserts is that the export authority is the new
			// default 32 MiB bound and the real writer accepts the bundle.
			expect(bundle.totalBytes).toBeGreaterThan(0)
			expect(bundle.totalBytes).toBeLessThanOrEqual(exportPolicy.exportMemberBytes)

			const zipPath = join(dir, "c4-default-eight.zip")
			await writeAutomaticIncidentZip(bundle, zipPath, exportPolicy)
			expect((await stat(zipPath)).size).toBeGreaterThan(0)
		} finally {
			await rm(dir, { recursive: true, force: true })
		}
	})

	it("an explicit 2 MiB selection still enforces the prior exact limits and reservation policy", async () => {
		const policy = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "2" })
		expect(policy.configSource).toBe("operator_environment")
		expect(policy.configuredMib).toBe(2)
		expect(policy.perIncidentBytes).toBe(2097152)
		expect(policy.aggregateRetainedBytes).toBe(12582912)
		expect(policy.exportMemberBytes).toBe(8388608)
		expect(policy.retainedIncidentCount).toBe(4)

		// The same >2 MiB payload does NOT fit the explicit 2 MiB bound.
		const raw = incidentWithPayload(2_600_000, "c4-explicit-two")
		expect(automaticIncidentPersistedByteLength(raw)).toBeGreaterThan(policy.perIncidentBytes)
		const bounded = enforceManualIncidentByteBound(raw, policy)
		expect(automaticIncidentPersistedByteLength(bounded)).toBeLessThanOrEqual(policy.perIncidentBytes)
		// The incumbent minima still survive the 2 MiB trim.
		expect(retainedEntry(bounded, "twl_allocation_telemetry")?.records?.length).toBe(1)
		expect(retainedEntry(bounded, "observation_capacity_diagnostic")?.records?.length).toBe(1)
		// The persister refuses an over-bound document at explicit 2.
		const dir = await mkdtemp(join(tmpdir(), "iebc01-c4-w1-two-"))
		try {
			const context = { globalStorageUri: { fsPath: dir } }
			const refused = await persistAutomaticIncident(context, raw, undefined, policy)
			expect(refused.succeeded).toBe(false)
			expect(refused.error).toContain(`${policy.perIncidentBytes}-byte bound`)
			const { index } = await readAutomaticIncidentIndex(context)
			expect(index.entries.length).toBe(0)
		} finally {
			await rm(dir, { recursive: true, force: true })
		}
	})
})

describe("IEBC-01-C4 Q02 — whole canonical domain and absent/invalid-default semantics", () => {
	it("resolves the full 2..8 domain, the new default and the invalid classification exactly", () => {
		for (let mib = INCIDENT_BUDGET_MIN_MIB; mib <= INCIDENT_BUDGET_MAX_MIB; mib += 1) {
			const p = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: String(mib) })
			const P = mib * 1048576
			expect(p.configSource, `mib=${mib}`).toBe("operator_environment")
			expect(p.configuredMib, `mib=${mib}`).toBe(mib)
			expect(p.perIncidentBytes, `mib=${mib}`).toBe(P)
			expect(p.aggregateRetainedBytes, `mib=${mib}`).toBe(Math.max(12582912, 4 * P))
			expect(p.exportMemberBytes, `mib=${mib}`).toBe(4 * P)
			expect(p.retainedIncidentCount, `mib=${mib}`).toBe(4)
		}

		const absent = resolveIncidentBudgetPolicy({})
		expect(absent.configSource).toBe("default")
		expect(absent.configuredMib).toBe(8)
		expect(absent.perIncidentBytes).toBe(8388608)
		expect(absent.invalidReason).toBeUndefined()

		// A valid "8" and an invalid "08" have the SAME numerical quota and a
		// DIFFERENT authority classification — capacity alone cannot
		// discriminate them.
		const valid = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "8" })
		const leadingZero = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "08" })
		expect(valid.perIncidentBytes).toBe(leadingZero.perIncidentBytes)
		expect(valid.aggregateRetainedBytes).toBe(leadingZero.aggregateRetainedBytes)
		expect(valid.exportMemberBytes).toBe(leadingZero.exportMemberBytes)
		expect(valid.perIncidentBytes).toBe(absent.perIncidentBytes)
		expect(valid.configSource).toBe("operator_environment")
		expect(leadingZero.configSource).toBe("invalid_default")
		expect(leadingZero.invalidReason).toBe("non_canonical_integer")
		expect(JSON.stringify(leadingZero)).not.toContain('"08"')

		const rejected: readonly [string, string][] = [
			["08", "non_canonical_integer"],
			["0008", "non_canonical_integer"],
			["+8", "non_canonical_integer"],
			[" 8", "non_canonical_integer"],
			["8 ", "non_canonical_integer"],
			["8.0", "non_canonical_integer"],
			["8e0", "non_canonical_integer"],
			["8MiB", "non_canonical_integer"],
			["", "empty"],
			["0", "out_of_range"],
			["1", "out_of_range"],
			["9", "out_of_range"],
			["-2", "non_canonical_integer"],
			["99999999999999999999", "unsafe_integer"],
		]
		for (const [raw, reason] of rejected) {
			const p = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: raw })
			expect(p.configSource, raw).toBe("invalid_default")
			expect(p.configuredMib, raw).toBe(8)
			expect(p.perIncidentBytes, raw).toBe(8388608)
			expect(p.invalidReason, raw).toBe(reason)
			if (raw.length > 1) {
				expect(JSON.stringify(p), `no raw echo for ${raw}`).not.toContain(JSON.stringify(raw))
				expect(Object.values(p), `no raw value for ${raw}`).not.toContain(raw)
			}
		}

		// Hard ceilings are unchanged.
		expect(INCIDENT_BUDGET_MIN_MIB).toBe(2)
		expect(INCIDENT_BUDGET_MAX_MIB).toBe(8)
		expect(INCIDENT_BUDGET_DEFAULT_MIB).toBe(8)
		for (const raw of ["2", "3", "4", "5", "6", "7", "8"]) {
			expect(resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: raw }).perIncidentBytes).toBeLessThanOrEqual(8388608)
		}
	})

	it("keeps ONE immutable process-start policy object for the host lifetime", () => {
		const first = getEffectiveIncidentBudgetPolicy()
		const second = getEffectiveIncidentBudgetPolicy()
		expect(first).toBe(second)
		expect(Object.isFrozen(first)).toBe(true)
		expect(first.configuredMib).toBe(8)
	})
})

describe("IEBC-01-C4 W2 — legacy compact-index accounting is reconciled to actual persisted bytes", () => {
	it("evicts the oldest legacy entry whose ACTUAL persisted bytes exceed the aggregate bound", async () => {
		// The operator LOWERED the cap to 2 MiB (A = 12 MiB) while the retained
		// history was admitted under the legitimate 8 MiB hard ceiling (each
		// legacy document <= 8 MiB, so every one of them was a lawful
		// admission). Three ~4 MiB legacy documents + one ~1.2 MiB arrival
		// exceed A on ACTUAL bytes (~13.2 MiB > 12 MiB) but FIT it on the
		// legacy COMPACT recording (~11.4 MiB <= 12 MiB): the predecessor
		// retained all four.
		const lowered = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "2" })
		expect(lowered.aggregateRetainedBytes).toBe(12582912)

		const dir = await mkdtemp(join(tmpdir(), "iebc01-c4-w2-legacy-"))
		try {
			const context = { globalStorageUri: { fsPath: dir } }
			const root = automaticIncidentsRoot(context)
			// Size each legacy document to ~4.1 MiB of ACTUAL persisted bytes
			// using TINY records, so the legacy COMPACT recording diverges
			// sharply from the real document.
			const target = 4_100_000
			let lo = 1
			let hi = 400_000
			while (lo + 1 < hi) {
				const mid = Math.floor((lo + hi) / 2)
				if (automaticIncidentPersistedByteLength(incidentWithTinyRecords(mid, "probe")) <= target) {
					lo = mid
				} else {
					hi = mid
				}
			}
			const legacyA = incidentWithTinyRecords(lo, "legacy-a")
			const legacyB = incidentWithTinyRecords(lo, "legacy-b")
			const legacyC = incidentWithTinyRecords(lo, "legacy-c")
			const seeded = await seedLegacyIndex(root, [
				{ incidentId: "legacy-a", incident: legacyA },
				{ incidentId: "legacy-b", incident: legacyB },
				{ incidentId: "legacy-c", incident: legacyC },
			])
			for (const actualBytes of seeded.actual) {
				expect(actualBytes).toBeGreaterThan(4_000_000)
				expect(actualBytes).toBeLessThanOrEqual(8 * 1048576)
			}
			const legacySumCompact = seeded.compact.reduce((a, b) => a + b, 0)
			const legacySumActual = seeded.actual.reduce((a, b) => a + b, 0)
			expect(legacySumCompact).toBeLessThan(legacySumActual)

			const incoming = incidentWithPayload(1_200_000, "incoming-d")
			const incomingBytes = automaticIncidentPersistedByteLength(incoming)
			expect(incomingBytes).toBeLessThanOrEqual(lowered.perIncidentBytes)

			const result = await persistAutomaticIncident(context, incoming, undefined, lowered)
			expect(result.succeeded).toBe(true)
			expect(result.bytes).toBe(incomingBytes)
			expect(result.retainedQuotaExact).toBe(true)

			// THE DISCRIMINATOR: actual retained bytes must fit A = 12 MiB.
			expect(legacySumActual + incomingBytes).toBeGreaterThan(lowered.aggregateRetainedBytes)
			expect(legacySumCompact + incomingBytes).toBeLessThanOrEqual(lowered.aggregateRetainedBytes)

			const { index, corrupt } = await readAutomaticIncidentIndex(context)
			expect(corrupt).toBe(false)
			// Oldest first: legacy-a is gone; legacy-b, legacy-c, incoming-d remain.
			expect(index.entries.map((e) => e.incidentId)).toEqual(["legacy-b", "legacy-c", "incoming-d"])
			for (const e of index.entries) {
				expect(e.bytesMeasurement, e.incidentId).toBe("MEASURED")
				const onDisk = await readFile(join(automaticIncidentDirectory(context, e.incidentId), "incident.json"), "utf8")
				expect(Buffer.byteLength(onDisk, "utf8"), e.incidentId).toBe(e.bytes)
			}
			const sum = index.entries.reduce((acc, e) => acc + e.bytes, 0)
			expect(sum).toBeLessThanOrEqual(lowered.aggregateRetainedBytes)
			expect(sum).toBe(result.retainedMeasuredBytes)
			expect(result.retainedIncidentIds).toEqual(["legacy-b", "legacy-c", "incoming-d"])

			// The evicted legacy directory is really gone; a retained legacy
			// document is byte-identical to what was seeded (no recapture, no
			// content rewrite).
			await expect(
				readFile(join(automaticIncidentDirectory(context, "legacy-a"), "incident.json"), "utf8"),
			).rejects.toThrow()
			const keptB = await readFile(join(automaticIncidentDirectory(context, "legacy-b"), "incident.json"), "utf8")
			expect(keptB).toBe(JSON.stringify(legacyB, null, 2))
			expect(Buffer.byteLength(keptB, "utf8")).toBe(seeded.actual[1])
		} finally {
			await rm(dir, { recursive: true, force: true })
		}
	})

	it("marks an unverifiable legacy entry UNMEASURED and never claims an exact quota receipt", async () => {
		const policy = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "8" })
		const dir = await mkdtemp(join(tmpdir(), "iebc01-c4-w2-unmeasured-"))
		try {
			const context = { globalStorageUri: { fsPath: dir } }
			const root = automaticIncidentsRoot(context)
			const legacy = incidentWithPayload(1_500_000, "legacy-missing")
			await seedLegacyIndex(root, [{ incidentId: "legacy-missing", incident: legacy }])
			// Remove the legacy primary document: its size is now UNKNOWN, and
			// must NOT be replaced by zero / the compact estimate.
			await rm(automaticIncidentDirectory(context, "legacy-missing"), { recursive: true, force: true })

			const incoming = incidentWithPayload(1000, "incoming-e")
			const result = await persistAutomaticIncident(context, incoming, undefined, policy)
			expect(result.succeeded).toBe(true)
			expect(result.retainedQuotaExact).toBe(false)

			const { index } = await readAutomaticIncidentIndex(context)
			const legacyEntry = index.entries.find((e) => e.incidentId === "legacy-missing")
			expect(legacyEntry?.bytesMeasurement).toBe("UNMEASURED")
			// The recorded legacy value was NOT silently rewritten to 0 or to a
			// new estimate.
			expect(legacyEntry?.bytes).toBe(automaticIncidentByteLength(legacy))
			expect(result.retainedMeasuredBytes).toBe(automaticIncidentPersistedByteLength(incoming))
		} finally {
			await rm(dir, { recursive: true, force: true })
		}
	})

	it("treats a legacy entry whose recorded identity CONTRADICTS its document as UNMEASURED", async () => {
		const policy = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "8" })
		const dir = await mkdtemp(join(tmpdir(), "iebc01-c4-w2-mismatch-"))
		try {
			const context = { globalStorageUri: { fsPath: dir } }
			const root = automaticIncidentsRoot(context)
			const legacy = incidentWithPayload(1000, "legacy-mismatch")
			await seedLegacyIndex(root, [{ incidentId: "legacy-mismatch", incident: legacy }])

			// Rewrite the seeded index entry so its recorded IDENTITY contradicts
			// the document that is actually on disk.
			const indexPath = join(root, "index.json")
			const raw = JSON.parse(await readFile(indexPath, "utf8")) as AutomaticIncidentIndex
			const tampered: AutomaticIncidentIndex = {
				...raw,
				entries: raw.entries.map((e) =>
					e.incidentId === "legacy-mismatch" ? { ...e, sessionId: "other-session" } : e,
				),
			}
			await writeFile(indexPath, JSON.stringify(tampered, null, 2), "utf8")

			const incoming = incidentWithPayload(1000, "incoming-f")
			const result = await persistAutomaticIncident(context, incoming, undefined, policy)
			expect(result.succeeded).toBe(true)
			expect(result.retainedQuotaExact).toBe(false)
			const { index } = await readAutomaticIncidentIndex(context)
			const legacyEntry = index.entries.find((e) => e.incidentId === "legacy-mismatch")
			expect(legacyEntry?.bytesMeasurement).toBe("UNMEASURED")
		} finally {
			await rm(dir, { recursive: true, force: true })
		}
	})

	it("reports a corrupt index as non-qualifying instead of an empty healthy store", async () => {
		const policy = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "8" })
		const dir = await mkdtemp(join(tmpdir(), "iebc01-c4-w2-corrupt-"))
		try {
			const context = { globalStorageUri: { fsPath: dir } }
			const root = automaticIncidentsRoot(context)
			await mkdir(root, { recursive: true })
			await writeFile(join(root, "index.json"), "{ not json", "utf8")

			const read = await readAutomaticIncidentIndex(context)
			expect(read.corrupt).toBe(true)
			expect(read.index.entries).toEqual([])

			const incoming = incidentWithPayload(1000, "incoming-g")
			const result = await persistAutomaticIncident(context, incoming, undefined, policy)
			expect(result.succeeded).toBe(true)
			expect(result.retainedQuotaExact).toBe(false)
		} finally {
			await rm(dir, { recursive: true, force: true })
		}
	})

	it("serializes the shared index commit so DISTINCT concurrent incidents all survive", async () => {
		const policy = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "8" })
		const dir = await mkdtemp(join(tmpdir(), "iebc01-c4-w2-concurrent-"))
		try {
			const context = { globalStorageUri: { fsPath: dir } }
			const ids = ["concurrent-a", "concurrent-b", "concurrent-c"]
			const incidents = ids.map((id) => incidentWithPayload(2000, id))
			const results = await Promise.all(
				incidents.map((incident) => persistAutomaticIncident(context, incident, undefined, policy)),
			)
			for (const [i, result] of results.entries()) {
				expect(result.succeeded, ids[i]).toBe(true)
			}
			const { index } = await readAutomaticIncidentIndex(context)
			// Every distinct incident has an entry: no shared-index lost update.
			expect(index.entries.map((e) => e.incidentId).sort()).toEqual([...ids].sort())
			for (const id of ids) {
				const raw = await readFile(join(automaticIncidentDirectory(context, id), "incident.json"), "utf8")
				expect(raw.length, id).toBeGreaterThan(0)
			}
		} finally {
			await rm(dir, { recursive: true, force: true })
		}
	})
})

describe("IEBC-01-C4 Q03 — the 8 MiB default boundary is exact", () => {
	it("admits P-1/P and trims P+1 at the default 8 MiB bound with Unicode and indentation", async () => {
		const policy = resolveIncidentBudgetPolicy({})
		const P = policy.perIncidentBytes
		expect(P).toBe(8388608)

		for (const [label, delta] of [
			["P-1", -1],
			["P", 0],
			["P+1", 1],
		] as const) {
			const doc = incidentAtExactPersistedBytes(P + delta, { incidentId: `c4-q03-${label}` })
			expect(automaticIncidentPersistedByteLength(doc), label).toBe(P + delta)
			const bounded = enforceManualIncidentByteBound(doc, policy)
			if (delta <= 0) {
				// fits — returned untouched
				expect(automaticIncidentPersistedByteLength(bounded), label).toBe(P + delta)
				expect(bounded.loss.loss, label).toBe(false)
			} else {
				// over by one byte — trimmed lawfully and disclosed
				expect(automaticIncidentPersistedByteLength(bounded), label).toBeLessThanOrEqual(P)
				expect(bounded.loss.loss, label).toBe(true)
			}
		}

		// Unicode: a non-ASCII payload is measured in UTF-8 BYTES, not chars.
		const unicodeIncident = incidentWithPayload(1000, "c4-q03-unicode")
		const sealedWithUnicode = {
			...unicodeIncident.sealedEvidence!,
			sources: {
				...unicodeIncident.sealedEvidence!.sources,
				inventory: {
					...unicodeIncident.sealedEvidence!.sources.inventory!,
					entries: (unicodeIncident.sealedEvidence!.sources.inventory!.entries ?? []).map((e) =>
						e.sourceId === "dogfood_feature_configuration"
							? { ...e, records: [{ sourceId: "dogfood_feature_configuration", note: "é😀".repeat(200) }] }
							: e,
					),
				},
			},
		} as AutomaticIncidentSealedEvidence
		const unicodeDoc = incidentWith(sealedWithUnicode, { incidentId: "c4-q03-unicode-2" })
		const utf8 = automaticIncidentPersistedByteLength(unicodeDoc)
		const utf16 = JSON.stringify(unicodeDoc, null, 2).length
		expect(utf8).toBeGreaterThan(utf16)
		expect(utf8).toBeLessThanOrEqual(P)

		// An IRREDUCIBLE over-bound document is refused at the real persister
		// and produces no successful artifact and no index entry.
		const over = incidentAtExactPersistedBytes(P + 1, { incidentId: "c4-q03-irreducible" })
		const dir = await mkdtemp(join(tmpdir(), "iebc01-c4-q03-"))
		try {
			const context = { globalStorageUri: { fsPath: dir } }
			const refused = await persistAutomaticIncident(
				context,
				enforceAutomaticIncidentByteBound(over, policy),
				undefined,
				policy,
			)
			// The automatic bound can only trim intermediate observations; this
			// fixture has ONE observation, so it cannot be trimmed.
			expect(refused.succeeded).toBe(false)
			expect(refused.bytes).toBe(P + 1)
			const { index } = await readAutomaticIncidentIndex(context)
			expect(index.entries.length).toBe(0)
		} finally {
			await rm(dir, { recursive: true, force: true })
		}
	})
})

describe("IEBC-01-C4 Q07 — captured provenance is history, current export authority is independent", () => {
	it("reports UNKNOWN for a document with no captured provenance and never retrofits it", () => {
		const unknown = unknownIncidentBudgetProvenance()
		expect(unknown.status).toBe("UNKNOWN")
		expect(Object.isFrozen(unknown)).toBe(true)
		expect(Object.keys(unknown).sort()).toEqual(["schemaVersion", "status"])
	})

	it("keeps captured provenance separate from a lowered current export authority", () => {
		// Captured under 8 MiB.
		const captured = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "8" })
		const provenance = incidentBudgetProvenance(captured)
		expect(provenance.configSource).toBe("operator_environment")
		expect(provenance.exportMemberBytes).toBe(33554432)

		// Current authority lowered to explicit 2 MiB: the export bound is now
		// 8 MiB. The captured provenance is unchanged HISTORY and grants no
		// current capacity.
		const current = resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "2" })
		expect(current.exportMemberBytes).toBe(8388608)
		expect(provenance.exportMemberBytes).toBe(33554432)
		expect(provenance.exportMemberBytes).not.toBe(current.exportMemberBytes)
		// The provenance object never carries a raw environment value.
		expect(Object.values(provenance)).not.toContain("8")
	})
})
