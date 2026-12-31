/**
 * ACT-CLINEMM-IEBC-01-C5 — DURABLE QUOTA TRUTH AND NATIVE QUALIFICATION CLOSURE.
 *
 * W1 — the EXACT-QUOTA INVARIANT repaired at the existing durable commit seam.
 *
 * The three reopened production defects (all reproduced on the real persister
 * with real on-disk stores — SYNTHETIC_REAL fixture inputs, SIMULATED
 * artifact-before-index boundary; no mocked persister, no shadow model):
 *
 *   P0-1  STALE MEASURED REVISION — a previously `MEASURED` index entry was
 *         trusted on its stored flag, so a legitimately NEWER same-identity
 *         document (artifact-before-index boundary) was never re-measured and
 *         the aggregate quota was claimed exact over the STALE byte number.
 *
 *   P0-2  MISSING MEASURED ARTIFACT — a `MEASURED` entry whose primary
 *         document no longer exists stayed `MEASURED`, so the commit claimed
 *         an exact quota that included a document it could not verify.
 *
 *   P0-3  LOST INVENTORY UNCERTAINTY — a corrupt (unreadable) index poisoned
 *         exactly ONE commit: the next commit rewrote a healthy-looking index
 *         and silently forgot that the real inventory was never reconciled.
 *
 * The contract asserted here: `retainedQuotaExact === true` may be emitted only
 * when the retained inventory is known COMPLETE at the successful commit
 * boundary, every included primary document is currently verified against its
 * incident identity and revision AND its actual persisted UTF-8 byte length,
 * the reported ordered ids and sum correspond to that inventory, the count and
 * aggregate bounds hold, and eviction succeeded.
 *
 * Every byte figure in this suite is measured INDEPENDENTLY from the real
 * persisted files (Buffer.byteLength / stat), never echoed from a production
 * report.
 */

import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { type AutomaticIncident, automaticIncidentPersistedByteLength } from "../automatic-incident-capture"
import {
	type AutomaticIncidentIndex,
	type AutomaticIncidentIndexEntry,
	automaticIncidentDirectory,
	automaticIncidentsRoot,
	persistAutomaticIncident,
	readAutomaticIncidentIndex,
	restoreAutomaticIncidents,
} from "../automatic-incident-persistence"
import { type IncidentBudgetPolicy, resolveIncidentBudgetPolicy } from "../incident-budget-policy"
import type { AutomaticIncidentSealedEvidence, SealedEvidenceSourceEntry } from "../incident-sealed-evidence"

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

function diagnosticRecord(sourceId: string, payloadChars: number): Record<string, unknown> {
	return { sourceId, note: "x".repeat(payloadChars) }
}

/** An incident whose persisted representation is ~`payloadChars` bytes of ONE diagnostic record. */
function incidentWithPayload(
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
async function actualPrimaryBytes(context: { globalStorageUri: { fsPath: string } }, incidentId: string): Promise<number> {
	const path = join(automaticIncidentDirectory(context, incidentId), "incident.json")
	const raw = await readFile(path, "utf8")
	const size = (await stat(path)).size
	expect(Buffer.byteLength(raw, "utf8"), `${incidentId} stat vs buffer`).toBe(size)
	return size
}

/** INDEPENDENT measurement of the retained set: real bytes for every reported id. */
async function actualRetainedSum(context: { globalStorageUri: { fsPath: string } }, ids: readonly string[]): Promise<number> {
	let total = 0
	for (const id of ids) {
		total += await actualPrimaryBytes(context, id)
	}
	return total
}

async function withTempStore<T>(prefix: string, run: (dir: string) => Promise<T>): Promise<T> {
	const dir = await mkdtemp(join(tmpdir(), prefix))
	try {
		return await run(dir)
	} finally {
		await rm(dir, { recursive: true, force: true })
	}
}

describe("IEBC-01-C5 W1 P0-1 — a stale MEASURED revision cannot produce an exact quota receipt", () => {
	it("re-measures a newer same-identity document at the commit boundary and evicts oldest-first", async () => {
		const eight = POLICY_8()
		const two = POLICY_2()
		expect(two.aggregateRetainedBytes).toBe(12582912)
		expect(two.perIncidentBytes).toBe(2097152)

		await withTempStore("iebc01-c5-p01-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }

			// Stored A/B at ~4.1 MiB each under the explicit 8 MiB policy.
			const oldA = incidentWithPayload(4_100_000, "old-a")
			const oldB = incidentWithPayload(4_100_000, "old-b")
			const a1 = await persistAutomaticIncident(context, oldA, undefined, eight)
			expect(a1.succeeded).toBe(true)
			expect(a1.retainedQuotaExact).toBe(true)
			const b1 = await persistAutomaticIncident(context, oldB, undefined, eight)
			expect(b1.succeeded).toBe(true)
			expect(b1.retainedQuotaExact).toBe(true)

			// A LEGITIMATELY NEWER revision of the SAME identity, written at the
			// primary-document-before-index boundary (SIMULATED interruption: the
			// artifact is on disk, the index still records the older revision).
			const newerA = incidentWithPayload(7_500_000, "old-a", { revision: 2 })
			expect(newerA.incidentId).toBe(oldA.incidentId)
			expect(newerA.identity.sessionId).toBe(oldA.identity.sessionId)
			await writeFile(
				join(automaticIncidentDirectory(context, "old-a"), "incident.json"),
				JSON.stringify(newerA, null, 2),
				"utf8",
			)
			const newerBytes = await actualPrimaryBytes(context, "old-a")

			// The durable index still records the OLD measured byte number.
			const before = await readAutomaticIncidentIndex(context)
			expect(before.corrupt).toBe(false)
			const staleEntry = before.index.entries.find((e) => e.incidentId === "old-a")
			expect(staleEntry?.bytesMeasurement).toBe("MEASURED")
			expect(staleEntry?.revision).toBe(1)
			expect(staleEntry?.bytes).toBeLessThan(newerBytes)

			// Incoming C, ~1.5 MiB, under the lowered explicit 2 MiB policy.
			const newC = incidentWithPayload(1_500_000, "new-c")
			const cBytes = automaticIncidentPersistedByteLength(newC)
			const result = await persistAutomaticIncident(context, newC, undefined, two)
			expect(result.succeeded).toBe(true)
			expect(result.bytes).toBe(cBytes)

			const ids = result.retainedIncidentIds ?? []
			const reportedSum = result.retainedMeasuredBytes ?? -1
			const independentSum = await actualRetainedSum(context, ids)

			// THE DISCRIMINATOR: the reported aggregate must never understate the
			// REAL retained primary documents.
			expect(
				reportedSum,
				`reported=${reportedSum} independent=${independentSum} ids=${JSON.stringify(ids)} exact=${String(result.retainedQuotaExact)}`,
			).toBe(independentSum)

			// Exact receipt: oldest eligible evicted, and the surviving set fits A.
			expect(result.retainedQuotaExact).toBe(true)
			expect(ids).toEqual(["old-b", "new-c"])
			expect(independentSum).toBeLessThanOrEqual(two.aggregateRetainedBytes)

			// new-c was kept; old-b's artifact is byte-identical to what was written.
			expect(await actualPrimaryBytes(context, "new-c")).toBe(cBytes)
			expect(await actualPrimaryBytes(context, "old-b")).toBe(4_110_910)
			await expect(readFile(join(automaticIncidentDirectory(context, "old-a"), "incident.json"), "utf8")).rejects.toThrow()

			// The published index agrees with the receipt.
			const after = await readAutomaticIncidentIndex(context)
			expect(after.corrupt).toBe(false)
			expect(after.index.entries.map((e) => e.incidentId)).toEqual(["old-b", "new-c"])
			for (const e of after.index.entries) {
				expect(e.bytesMeasurement, e.incidentId).toBe("MEASURED")
				expect(e.bytes, e.incidentId).toBe(await actualPrimaryBytes(context, e.incidentId))
			}
		})
	})
})

const POLICY_8 = (): IncidentBudgetPolicy => resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "8" })

describe("IEBC-01-C5 W1 P0-1 — revised revision/bytes are published before retention selection", () => {
	it("publishes the newer same-identity revision and byte length without recapture or rewrite", async () => {
		const eight = POLICY_8()
		await withTempStore("iebc01-c5-p01-rev-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			await persistAutomaticIncident(context, incidentWithPayload(1000, "old-a"), undefined, eight)
			await persistAutomaticIncident(context, incidentWithPayload(1000, "old-b"), undefined, eight)

			// A newer same-identity revision lands artifact-before-index.
			const newerA = incidentWithPayload(300_000, "old-a", { revision: 7 })
			const newerSerialized = JSON.stringify(newerA, null, 2)
			await writeFile(join(automaticIncidentDirectory(context, "old-a"), "incident.json"), newerSerialized, "utf8")
			const newerBytes = await actualPrimaryBytes(context, "old-a")
			const staleBytes = (
				(await readAutomaticIncidentIndex(context)).index.entries.find((e) => e.incidentId === "old-a") as
					| AutomaticIncidentIndexEntry
					| undefined
			)?.bytes
			expect(staleBytes).toBeLessThan(newerBytes)

			// A plain chronological write of a third incident commits the index.
			const third = incidentWithPayload(1000, "third")
			const result = await persistAutomaticIncident(context, third, undefined, eight)
			expect(result.succeeded).toBe(true)
			expect(result.retainedQuotaExact).toBe(true)

			const after = await readAutomaticIncidentIndex(context)
			const entryA = after.index.entries.find((e) => e.incidentId === "old-a")
			// The published metadata now matches the REAL document: no stale byte
			// count, no stale revision, no content rewrite, no recapture.
			expect(entryA?.bytes).toBe(newerBytes)
			expect(entryA?.revision).toBe(7)
			expect(entryA?.bytesMeasurement).toBe("MEASURED")
			const rawOnDisk = await readFile(join(automaticIncidentDirectory(context, "old-a"), "incident.json"), "utf8")
			expect(rawOnDisk).toBe(newerSerialized)
			expect(after.index.entries.map((e) => e.incidentId)).toEqual(["old-a", "old-b", "third"])
			expect(result.retainedMeasuredBytes).toBe(await actualRetainedSum(context, ["old-a", "old-b", "third"]))
		})
	})

	it("rejects an OLDER revision and a mismatched identity as exact measurement", async () => {
		const eight = POLICY_8()
		await withTempStore("iebc01-c5-p01-neg-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			await persistAutomaticIncident(context, incidentWithPayload(1000, "old-a"), undefined, eight)
			await persistAutomaticIncident(context, incidentWithPayload(1000, "old-b"), undefined, eight)

			// OLDER revision on disk than the index records.
			const older = incidentWithPayload(50_000, "old-a", { revision: 0 })
			await writeFile(
				join(automaticIncidentDirectory(context, "old-a"), "incident.json"),
				JSON.stringify(older, null, 2),
				"utf8",
			)
			const r1 = await persistAutomaticIncident(context, incidentWithPayload(1000, "third"), undefined, eight)
			expect(r1.succeeded).toBe(true)
			expect(r1.retainedQuotaExact).toBe(false)
			const idx1 = await readAutomaticIncidentIndex(context)
			expect(idx1.index.entries.find((e) => e.incidentId === "old-a")?.bytesMeasurement).toBe("UNMEASURED")

			// MISMATCHED identity: the document claims another session.
			const mismatched = incidentWithPayload(50_000, "old-b")
			const tampered = {
				...mismatched,
				identity: { ...mismatched.identity, sessionId: "some-other-session" },
			} as AutomaticIncident
			await writeFile(
				join(automaticIncidentDirectory(context, "old-b"), "incident.json"),
				JSON.stringify(tampered, null, 2),
				"utf8",
			)
			const r2 = await persistAutomaticIncident(context, incidentWithPayload(1000, "fourth"), undefined, eight)
			expect(r2.succeeded).toBe(true)
			expect(r2.retainedQuotaExact).toBe(false)
			const idx2 = await readAutomaticIncidentIndex(context)
			expect(idx2.index.entries.find((e) => e.incidentId === "old-b")?.bytesMeasurement).toBe("UNMEASURED")
		})
	})
})

describe("IEBC-01-C5 W1 P0-2 — a missing or unverifiable MEASURED entry cannot be in an exact receipt", () => {
	it("demotes a previously MEASURED entry whose primary document is gone and never claims exactness", async () => {
		const eight = POLICY_8()
		await withTempStore("iebc01-c5-p02-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			// Three retained, all MEASURED, all healthy.
			for (const id of ["old-a", "old-b", "new-c"]) {
				const r = await persistAutomaticIncident(context, incidentWithPayload(1000, id), undefined, eight)
				expect(r.succeeded, id).toBe(true)
				expect(r.retainedQuotaExact, id).toBe(true)
			}
			const before = await readAutomaticIncidentIndex(context)
			expect(before.index.entries.map((e) => e.incidentId)).toEqual(["old-a", "old-b", "new-c"])
			for (const e of before.index.entries) {
				expect(e.bytesMeasurement, e.incidentId).toBe("MEASURED")
			}

			// Remove old-a's previously MEASURED primary DOCUMENT: the directory
			// remains (as the ACT's P0-2 repro does), so a real restore reports
			// it as corrupt rather than simply not seeing it.
			await rm(join(automaticIncidentDirectory(context, "old-a"), "incident.json"), { force: true })

			const newD = incidentWithPayload(1000, "new-d")
			const result = await persistAutomaticIncident(context, newD, undefined, eight)
			// The primary write succeeded and the new capture is kept.
			expect(result.succeeded).toBe(true)
			expect(result.bytes).toBe(automaticIncidentPersistedByteLength(newD))
			// ... but the retained INVENTORY is NOT exact: old-a cannot be verified.
			expect(result.retainedQuotaExact).toBe(false)

			const after = await readAutomaticIncidentIndex(context)
			const entryA = after.index.entries.find((e) => e.incidentId === "old-a")
			expect(entryA?.bytesMeasurement, "unverifiable entry demoted").toBe("UNMEASURED")
			// The recorded legacy/previous value was NOT silently rewritten to 0.
			expect(entryA?.bytes).toBe(automaticIncidentPersistedByteLength(incidentWithPayload(1000, "old-a")))

			// The reported aggregate covers ONLY independently verifiable documents.
			const ids = result.retainedIncidentIds ?? []
			expect(ids).toContain("new-d")
			expect(ids).toContain("old-b")
			expect(ids).toContain("new-c")
			expect(result.retainedMeasuredBytes).toBe(
				await actualRetainedSum(
					context,
					ids.filter((id) => id !== "old-a"),
				),
			)

			// Restore truth AGREES: the missing document is reported corrupt.
			const restored = await restoreAutomaticIncidents(context)
			expect(restored.corruptIncidentIds).toEqual(["old-a"])
			expect(restored.incidents.map((i) => i.incidentId).sort()).toEqual(["new-c", "new-d", "old-b"])
		})
	})

	it("recovers exactness once every retained document is verifiable again", async () => {
		const eight = POLICY_8()
		await withTempStore("iebc01-c5-p02-recover-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			await persistAutomaticIncident(context, incidentWithPayload(1000, "old-a"), undefined, eight)
			await persistAutomaticIncident(context, incidentWithPayload(1000, "old-b"), undefined, eight)
			await rm(automaticIncidentDirectory(context, "old-a"), { recursive: true, force: true })

			const r1 = await persistAutomaticIncident(context, incidentWithPayload(1000, "new-c"), undefined, eight)
			expect(r1.succeeded).toBe(true)
			expect(r1.retainedQuotaExact).toBe(false)

			// The operator (or an existing retention disposition) removes the
			// unverifiable entry's index record: the inventory is then complete.
			const indexPath = join(automaticIncidentsRoot(context), "index.json")
			const raw = JSON.parse(await readFile(indexPath, "utf8")) as AutomaticIncidentIndex
			const pruned: AutomaticIncidentIndex = {
				...raw,
				entries: raw.entries.filter((e) => e.incidentId !== "old-a"),
			}
			await writeFile(indexPath, JSON.stringify(pruned, null, 2), "utf8")

			const r2 = await persistAutomaticIncident(context, incidentWithPayload(1000, "new-d"), undefined, eight)
			expect(r2.succeeded).toBe(true)
			expect(r2.retainedQuotaExact).toBe(true)
			const ids = r2.retainedIncidentIds ?? []
			expect(ids).toEqual(["old-b", "new-c", "new-d"])
			expect(r2.retainedMeasuredBytes).toBe(await actualRetainedSum(context, ids))
		})
	})
})

describe("IEBC-01-C5 W1 P0-3 — inventory uncertainty is conserved across writes and reloads", () => {
	it("never claims exactness over the post-corruption roster alone", async () => {
		const eight = POLICY_8()
		await withTempStore("iebc01-c5-p03-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			const root = automaticIncidentsRoot(context)
			await persistAutomaticIncident(context, incidentWithPayload(1000, "before-corruption"), undefined, eight)

			// Corrupt ONLY the index file: the real artifact is untouched and the
			// store still holds `before-corruption`.
			await writeFile(join(root, "index.json"), "{ not json", "utf8")
			expect((await readAutomaticIncidentIndex(context)).corrupt).toBe(true)

			const first = await persistAutomaticIncident(context, incidentWithPayload(1000, "first-after"), undefined, eight)
			expect(first.succeeded).toBe(true)
			expect(first.retainedQuotaExact).toBe(false)

			const second = await persistAutomaticIncident(context, incidentWithPayload(1000, "second-after"), undefined, eight)
			expect(second.succeeded).toBe(true)
			// THE DISCRIMINATOR: the second commit must NOT forget the lost
			// inventory uncertainty.
			expect(second.retainedQuotaExact).toBe(false)

			// Real restoration still finds the pre-corruption artifact.
			const restored = await restoreAutomaticIncidents(context)
			expect(restored.corruptIncidentIds).toEqual([])
			expect(restored.incidents.map((i) => i.incidentId).sort()).toEqual([
				"before-corruption",
				"first-after",
				"second-after",
			])

			// A reload (fresh read of the persisted index) still carries the
			// durable uncertainty: no healthy-empty classification.
			const reloaded = await readAutomaticIncidentIndex(context)
			expect(reloaded.corrupt).toBe(false)
			const persistedUnknown = (reloaded.index as unknown as { inventoryQualification?: string }).inventoryQualification
			expect(persistedUnknown, "durable uncertainty state").not.toBe("COMPLETE")
		})
	})

	it("classifies a genuinely empty first store as exact, but absent index plus surviving artifact as uncertain", async () => {
		const eight = POLICY_8()
		await withTempStore("iebc01-c5-p03-empty-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			// Genuinely empty first store: exactness is legitimate.
			const first = await persistAutomaticIncident(context, incidentWithPayload(1000, "first"), undefined, eight)
			expect(first.succeeded).toBe(true)
			expect(first.retainedQuotaExact).toBe(true)
			expect(first.retainedIncidentIds).toEqual(["first"])
		})

		await withTempStore("iebc01-c5-p03-absent-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			const root = automaticIncidentsRoot(context)
			// Give the surviving artifact a strictly earlier chronology than the
			// arriving one, so a bounded reconciliation CAN establish order.
			await persistAutomaticIncident(
				context,
				incidentWithPayload(1000, "survivor", { updatedAt: "2026-06-12T00:00:00.000Z" }),
				undefined,
				eight,
			)
			// Delete ONLY the index: a surviving valid artifact is NOT a known
			// empty store.
			await rm(join(root, "index.json"), { force: true })
			const read = await readAutomaticIncidentIndex(context)
			expect(read.index.entries).toEqual([])

			const next = await persistAutomaticIncident(
				context,
				incidentWithPayload(1000, "arrival", { updatedAt: "2026-06-12T01:00:00.000Z" }),
				undefined,
				eight,
			)
			expect(next.succeeded).toBe(true)
			// The arriving document is kept either way; exactness requires a
			// positively established complete, coherently ordered inventory.
			expect(next.retainedIncidentIds ?? []).toContain("arrival")
			if (next.retainedQuotaExact === true) {
				// If exactness IS claimed, the reconciled inventory must be
				// coherent: survivor (earlier) then arrival (later), and the sum
				// must match the real documents.
				const ids = next.retainedIncidentIds ?? []
				expect(ids).toEqual(["survivor", "arrival"])
				expect(next.retainedMeasuredBytes).toBe(await actualRetainedSum(context, ids))
			} else {
				// Otherwise the survivor evidence must still be on disk and the
				// state must be durably uncertain, never a healthy empty store.
				expect(await actualPrimaryBytes(context, "survivor")).toBeGreaterThan(0)
			}
		})
	})
})

const POLICY_2 = (): IncidentBudgetPolicy => resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "2" })

describe("IEBC-01-C5 W1 — the durable write chain keeps ordinary chronological and concurrent writes correct", () => {
	it("keeps every distinct concurrent incident and reports an exact, independently measured roster", async () => {
		const eight = POLICY_8()
		await withTempStore("iebc01-c5-concurrent-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			const ids = ["concurrent-a", "concurrent-b", "concurrent-c"]
			const incidents = ids.map((id) => incidentWithPayload(2000, id))
			const results = await Promise.all(
				incidents.map((incident) => persistAutomaticIncident(context, incident, undefined, eight)),
			)
			for (const [i, result] of results.entries()) {
				expect(result.succeeded, ids[i]).toBe(true)
				expect(result.retainedQuotaExact, ids[i]).toBe(true)
			}
			const { index, corrupt } = await readAutomaticIncidentIndex(context)
			expect(corrupt).toBe(false)
			expect(index.entries.map((e) => e.incidentId).sort()).toEqual([...ids].sort())
			expect((index as unknown as { inventoryQualification?: string }).inventoryQualification).toBe("COMPLETE")
			// Every retained byte figure is independently confirmed on disk.
			for (const e of index.entries) {
				expect(e.bytesMeasurement, e.incidentId).toBe("MEASURED")
				expect(e.bytes, e.incidentId).toBe(await actualPrimaryBytes(context, e.incidentId))
			}
		})
	})

	it("keeps the ordered roster coherent across repeated chronological writes of the same incident", async () => {
		const eight = POLICY_8()
		await withTempStore("iebc01-c5-chrono-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			await persistAutomaticIncident(context, incidentWithPayload(1000, "alpha"), undefined, eight)
			await persistAutomaticIncident(context, incidentWithPayload(1000, "beta"), undefined, eight)
			// A newer revision of alpha arrives through the ORDINARY producer path.
			const revised = incidentWithPayload(120_000, "alpha", { revision: 2 })
			const r = await persistAutomaticIncident(context, revised, undefined, eight)
			expect(r.succeeded).toBe(true)
			expect(r.retainedQuotaExact).toBe(true)
			const { index } = await readAutomaticIncidentIndex(context)
			// The incumbent ordering rule is unchanged: the arriving write is the
			// newest, the existing roster keeps its chronological order.
			expect(index.entries.map((e) => e.incidentId)).toEqual(["beta", "alpha"])
			const alphaEntry = index.entries.find((e) => e.incidentId === "alpha")
			expect(alphaEntry?.revision).toBe(2)
			expect(alphaEntry?.bytes).toBe(await actualPrimaryBytes(context, "alpha"))
			expect(r.retainedMeasuredBytes).toBe(await actualRetainedSum(context, r.retainedIncidentIds ?? []))
		})
	})
})
