/**
 * ACT-CLINEMM-IEBC-01-C6 — EXACT SUBJECT, FORMAL AND NATIVE CURRENT CLOSURE.
 *
 * W1/Q — REAL-SEAM ACCEPTANCE WITNESSES. This suite RENEWS the three C5 P0
 * discriminators against the FROZEN production source at the C6 entry and
 * supplies the named C6 evidence correction:
 *
 *   (a) C5's "recovery" pruned an UNVERIFIABLE index record by hand-editing the
 *       fixture index. That is a CONDITIONAL RECONCILIATION of a now-complete
 *       roster, NOT autonomous production repair of a lost index. C6 therefore
 *       also demonstrates a POSITIVE recovery through a LEGITIMATE supported
 *       write path only, and never labels a manual fixture edit a repair.
 *
 *   (b) C5's "reload" was a fresh read INSIDE THE SAME PROCESS. C6 therefore
 *       launches a SEPARATELY EXECUTED second process (see
 *       fixtures/iebc01-c6-process-b.fixture.ts) that shares no module state and
 *       observes only the durable store.
 *
 * Classification: SYNTHETIC_REAL (real persister, real temp store, real files,
 * independently measured raw bytes). SIMULATED interruption is not a live or
 * power-failure claim. Every byte figure is measured INDEPENDENTLY from the real
 * persisted files (stat + Buffer.byteLength), never echoed from a report.
 */

import { execFile } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { homedir, tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"
import { inflateRawSync } from "node:zlib"
import { describe, expect, it } from "vitest"
import { automaticIncidentPersistedByteLength } from "../automatic-incident-capture"
import { buildAutomaticIncidentExportBundle, writeAutomaticIncidentZip } from "../automatic-incident-export"
import {
	automaticIncidentDirectory,
	automaticIncidentsRoot,
	persistAutomaticIncident,
	readAutomaticIncidentIndex,
	restoreAutomaticIncidents,
} from "../automatic-incident-persistence"
import type { AutomaticIncidentSealedEvidence } from "../incident-sealed-evidence"
import { enforceManualIncidentByteBound } from "../manual-incident-capture"
import {
	actualPrimaryBytes,
	actualRetainedSum,
	diagnosticRecord,
	entry,
	incidentWith,
	incidentWithPayload,
	POLICY_2,
	POLICY_8,
	sealedFixture,
	withTempStore,
} from "./fixtures/iebc01-c6-fixtures"

const execFileAsync = promisify(execFile)

/**
 * FROZEN C6 Q ROSTER (declared BEFORE execution and before any oracle output is
 * compared; never pruned or relabelled to make a case pass).
 */
export const C6_Q_ROSTER = [
	["Q04-P0-1 STALE MEASURED REVISION", "persistAutomaticIncident", "A=12582912, oldest-first eviction"],
	["Q04-P0-2 MISSING MEASURED PRIMARY", "persistAutomaticIncident + restoreAutomaticIncidents", "UNKNOWN not exact, corrupt"],
	["Q04-P0-3 CORRUPT INDEX UNCERTAINTY", "readAutomaticIncidentIndex + persistAutomaticIncident", "repeat write conserved"],
	["Q04 FRESH PROCESS RESTART", "persistAutomaticIncident (separate process)", "two pids, no shared state"],
	["Q04 POSITIVE RECOVERY LEGITIMATE", "persistAutomaticIncident", "supported write path only"],
	["Q04 HEALTHY POSITIVE", "persistAutomaticIncident", "exact admission realizable"],
] as const

const BUN_BIN = process.env.C6_BUN_BIN ?? join(homedir(), ".bun", "bin", "bun")
const PROCESS_B_WITNESS = fileURLToPath(new URL("./fixtures/iebc01-c6-process-b.witness.test.ts", import.meta.url))
const VSCODE_ROOT = fileURLToPath(new URL("../../../", import.meta.url))

interface ProcessBObservation {
	processIdentity: string
	pid: number
	ppid: number
	arrivingId: string
	policyMib: string
	beforeCorrupt: boolean
	beforeQualification: string | null
	beforeEntryIds: string[]
	persistSucceeded: boolean
	persistRetainedQuotaExact: boolean
	reportedRetainedIncidentIds: string[]
	reportedRetainedMeasuredBytes: number | null
	independentlyMeasuredPrimaryBytes: Record<string, number | null>
	independentlyMeasuredSum: number
	restoredIncidentIds: string[]
	restoredCorruptIncidentIds: string[]
	afterCorrupt: boolean
	afterQualification: string | null
	afterEntryIds: string[]
}

/** Launch the SEPARATELY EXECUTED second process and consume its real stdout. */
async function runProcessB(
	storeDir: string,
	arrivingSpecPath: string,
	policyMib: string,
): Promise<{ observation: ProcessBObservation; exitCode: number; pid: number; stderr: string }> {
	const resultPath = `${arrivingSpecPath}.result.json`
	const { stdout, stderr } = await execFileAsync(
		BUN_BIN,
		["x", "vitest", "run", "--config", "vitest.config.ts", PROCESS_B_WITNESS],
		{
			cwd: VSCODE_ROOT,
			env: {
				...process.env,
				C6_STORE_DIR: storeDir,
				C6_ARRIVING_SPEC: arrivingSpecPath,
				C6_RESULT_PATH: resultPath,
				C6_PROCESS_B_POLICY_MIB: policyMib,
			},
			timeout: 240_000,
		},
	)
	const observation = JSON.parse(await readFile(resultPath, "utf8")) as ProcessBObservation
	expect(observation.processIdentity, `process B output: ${stdout}\n${stderr}`).toBe("PROCESS_B")
	return { observation, exitCode: 0, pid: observation.pid, stderr }
}

describe("IEBC-01-C6 W1 Q04 — renewal of the three C5 P0 discriminators", () => {
	it("Q04-P0-1 STALE MEASURED REVISION: reports INDEPENDENTLY measured bytes and evicts oldest-first", async () => {
		const eight = POLICY_8()
		const two = POLICY_2()
		expect(two.perIncidentBytes).toBe(2097152)
		expect(two.aggregateRetainedBytes).toBe(12582912)

		await withTempStore("iebc01-c6-p01-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			const oldA = incidentWithPayload(4_100_000, "old-a")
			const oldB = incidentWithPayload(4_100_000, "old-b")
			const a1 = await persistAutomaticIncident(context, oldA, undefined, eight)
			expect(a1.succeeded).toBe(true)
			expect(a1.retainedQuotaExact).toBe(true)
			const b1 = await persistAutomaticIncident(context, oldB, undefined, eight)
			expect(b1.succeeded).toBe(true)
			expect(b1.retainedQuotaExact).toBe(true)

			// A LEGITIMATELY NEWER revision of the SAME identity at the
			// primary-document-before-index boundary (SIMULATED interruption).
			const newerA = incidentWithPayload(7_500_000, "old-a", { revision: 2 })
			await writeFile(
				join(automaticIncidentDirectory(context, "old-a"), "incident.json"),
				JSON.stringify(newerA, null, 2),
				"utf8",
			)
			const newerBytes = await actualPrimaryBytes(context, "old-a")

			const before = await readAutomaticIncidentIndex(context)
			expect(before.corrupt).toBe(false)
			const stale = before.index.entries.find((e) => e.incidentId === "old-a")
			expect(stale?.bytesMeasurement).toBe("MEASURED")
			expect(stale?.revision).toBe(1)
			expect(stale?.bytes).toBeLessThan(newerBytes)

			const newC = incidentWithPayload(1_500_000, "new-c")
			const cBytes = automaticIncidentPersistedByteLength(newC)
			const result = await persistAutomaticIncident(context, newC, undefined, two)
			expect(result.succeeded).toBe(true)
			expect(result.bytes).toBe(cBytes)

			const ids = result.retainedIncidentIds ?? []
			const independentSum = await actualRetainedSum(context, ids)
			// THE DISCRIMINATOR: reported aggregate must equal the REAL bytes.
			expect(result.retainedMeasuredBytes, `ids=${JSON.stringify(ids)}`).toBe(independentSum)
			expect(result.retainedQuotaExact).toBe(true)
			expect(ids).toEqual(["old-b", "new-c"])
			expect(independentSum).toBeLessThanOrEqual(two.aggregateRetainedBytes)
			expect(await actualPrimaryBytes(context, "old-b")).toBe(4_110_910)
			await expect(readFile(join(automaticIncidentDirectory(context, "old-a"), "incident.json"), "utf8")).rejects.toThrow()
		})
	})

	it("Q04-P0-2 MISSING MEASURED PRIMARY: UNKNOWN/non-exact and restore reports it corrupt", async () => {
		const eight = POLICY_8()
		await withTempStore("iebc01-c6-p02-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			for (const id of ["old-a", "old-b", "new-c"]) {
				const r = await persistAutomaticIncident(context, incidentWithPayload(1000, id), undefined, eight)
				expect(r.succeeded, id).toBe(true)
				expect(r.retainedQuotaExact, id).toBe(true)
			}
			await rm(join(automaticIncidentDirectory(context, "old-a"), "incident.json"), { force: true })

			const newD = incidentWithPayload(1000, "new-d")
			const result = await persistAutomaticIncident(context, newD, undefined, eight)
			expect(result.succeeded).toBe(true)
			expect(result.bytes).toBe(automaticIncidentPersistedByteLength(newD))
			expect(result.retainedQuotaExact).toBe(false)

			const after = await readAutomaticIncidentIndex(context)
			const entryA = after.index.entries.find((e) => e.incidentId === "old-a")
			expect(entryA?.bytesMeasurement).toBe("UNMEASURED")
			expect(entryA?.bytes).toBe(automaticIncidentPersistedByteLength(incidentWithPayload(1000, "old-a")))

			const ids = result.retainedIncidentIds ?? []
			expect(ids).toContain("new-d")
			expect(result.retainedMeasuredBytes).toBe(
				await actualRetainedSum(
					context,
					ids.filter((id) => id !== "old-a"),
				),
			)

			const restored = await restoreAutomaticIncidents(context)
			expect(restored.corruptIncidentIds).toEqual(["old-a"])
			expect(restored.incidents.map((i) => i.incidentId).sort()).toEqual(["new-c", "new-d", "old-b"])
		})
	})

	it("Q04-P0-3 CORRUPT INDEX UNCERTAINTY: conserved across ordinary writes and a fresh read", async () => {
		const eight = POLICY_8()
		await withTempStore("iebc01-c6-p03-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			const root = automaticIncidentsRoot(context)
			await persistAutomaticIncident(context, incidentWithPayload(1000, "before-corruption"), undefined, eight)
			await writeFile(join(root, "index.json"), "{ not json", "utf8")
			expect((await readAutomaticIncidentIndex(context)).corrupt).toBe(true)

			const first = await persistAutomaticIncident(context, incidentWithPayload(1000, "first-after"), undefined, eight)
			expect(first.succeeded).toBe(true)
			expect(first.retainedQuotaExact).toBe(false)

			const second = await persistAutomaticIncident(context, incidentWithPayload(1000, "second-after"), undefined, eight)
			expect(second.succeeded).toBe(true)
			expect(second.retainedQuotaExact).toBe(false)

			const restored = await restoreAutomaticIncidents(context)
			expect(restored.corruptIncidentIds).toEqual([])
			expect(restored.incidents.map((i) => i.incidentId).sort()).toEqual([
				"before-corruption",
				"first-after",
				"second-after",
			])

			const reloaded = await readAutomaticIncidentIndex(context)
			expect(reloaded.corrupt).toBe(false)
			const persisted = (reloaded.index as unknown as { inventoryQualification?: string }).inventoryQualification
			expect(persisted).not.toBe("COMPLETE")
		})
	})

	it("Q04-HEALTHY-POSITIVE exact admission is realizable on a healthy store", async () => {
		const eight = POLICY_8()
		await withTempStore("iebc01-c6-healthy-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			const first = await persistAutomaticIncident(context, incidentWithPayload(1000, "first"), undefined, eight)
			expect(first.succeeded).toBe(true)
			expect(first.retainedQuotaExact).toBe(true)
			expect(first.retainedIncidentIds).toEqual(["first"])
			expect(first.retainedMeasuredBytes).toBe(await actualRetainedSum(context, ["first"]))
		})
	})
})

describe("IEBC-01-C6 W1 Q04 — C5 evidence correction: real restart and legitimate positive recovery", () => {
	it("Q04-FRESH-PROCESS-RESTART: a separately launched process B observes the durable uncertainty and the real artifacts", async () => {
		const eight = POLICY_8()
		await withTempStore("iebc01-c6-restart-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			const root = automaticIncidentsRoot(context)

			// PROCESS A (this vitest process): valid history, corrupt ONLY the
			// test index, then the first ordinary write after the corruption.
			await persistAutomaticIncident(context, incidentWithPayload(1000, "before-corruption"), undefined, eight)
			await writeFile(join(root, "index.json"), "{ not json", "utf8")
			const first = await persistAutomaticIncident(context, incidentWithPayload(1000, "first-after"), undefined, eight)
			expect(first.succeeded).toBe(true)
			expect(first.retainedQuotaExact).toBe(false)
			const pidA = process.pid

			// The arriving incident is transported as fixture INPUT to process B.
			const specDir = await mkdtemp(join(tmpdir(), "iebc01-c6-spec-"))
			const specPath = join(specDir, "arriving.json")
			await writeFile(specPath, JSON.stringify(incidentWithPayload(1000, "second-after"), null, 2), "utf8")

			const { observation, pid } = await runProcessB(dir, specPath, "8")
			await rm(specDir, { recursive: true, force: true })

			// TWO DISTINCT PROCESS IDENTITIES: no shared process state.
			expect(observation.processIdentity).toBe("PROCESS_B")
			expect(pid).not.toBe(pidA)
			expect(observation.pid).toBe(pid)

			// Process B saw the durable uncertainty BEFORE it wrote anything.
			expect(observation.beforeCorrupt).toBe(false)
			expect(observation.beforeQualification).not.toBe("COMPLETE")

			// Process B's write succeeded, and exactness was NOT claimed.
			expect(observation.persistSucceeded).toBe(true)
			expect(observation.persistRetainedQuotaExact).toBe(false)

			// Process B's own INDEPENDENT measurements are positive real bytes.
			for (const id of observation.reportedRetainedIncidentIds) {
				expect(observation.independentlyMeasuredPrimaryBytes[id], id).toBeGreaterThan(0)
			}
			// An UNKNOWN roster may only claim an honest subtotal, never more.
			if (observation.reportedRetainedMeasuredBytes !== null) {
				expect(observation.reportedRetainedMeasuredBytes).toBeLessThanOrEqual(observation.independentlyMeasuredSum)
			}

			// Process B's real restore in its own process found every artifact.
			expect(observation.restoredCorruptIncidentIds).toEqual([])
			expect(observation.restoredIncidentIds).toEqual(["before-corruption", "first-after", "second-after"])

			// Back in process A, the write is durable and still honestly UNKNOWN.
			const after = await readAutomaticIncidentIndex(context)
			expect(after.corrupt).toBe(false)
			expect(after.index.entries.map((e) => e.incidentId)).toContain("second-after")
			const restoredA = await restoreAutomaticIncidents(context)
			expect(restoredA.incidents.map((i) => i.incidentId).sort()).toEqual([
				"before-corruption",
				"first-after",
				"second-after",
			])
			expect(await actualPrimaryBytes(context, "before-corruption")).toBeGreaterThan(0)
		})
	})

	it("Q04-POSITIVE-RECOVERY-LEGITIMATE: an unverifiable entry becomes verifiable again through the supported write path only", async () => {
		const eight = POLICY_8()
		await withTempStore("iebc01-c6-recover-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			await persistAutomaticIncident(context, incidentWithPayload(1000, "old-a"), undefined, eight)
			await persistAutomaticIncident(context, incidentWithPayload(1000, "old-b"), undefined, eight)

			// PRECONDITION / FIXTURE INTERVENTION (explicitly NOT a product
			// capability): the primary document of old-a disappears.
			await rm(join(automaticIncidentDirectory(context, "old-a"), "incident.json"), { force: true })
			const afterLoss = await persistAutomaticIncident(context, incidentWithPayload(1000, "new-c"), undefined, eight)
			expect(afterLoss.succeeded).toBe(true)
			expect(afterLoss.retainedQuotaExact).toBe(false)

			// LEGITIMATE RECOVERY: the same incident is written again through the
			// real persister. No index record is hand-edited or pruned.
			const recovered = await persistAutomaticIncident(
				context,
				incidentWithPayload(1000, "old-a", { revision: 2 }),
				undefined,
				eight,
			)
			expect(recovered.succeeded).toBe(true)

			// The document truthfully returned: independently measurable again.
			const realBytes = await actualPrimaryBytes(context, "old-a")
			expect(realBytes).toBeGreaterThan(0)

			const index = await readAutomaticIncidentIndex(context)
			const entryA = index.index.entries.find((e) => e.incidentId === "old-a")
			// The previously unverifiable entry is verifiable against its real bytes.
			expect(entryA?.bytesMeasurement).toBe("MEASURED")
			expect(entryA?.bytes).toBe(realBytes)
			expect(entryA?.revision).toBe(2)

			// Every retained id's independent bytes are positive, and any exact
			// receipt must equal the independently measured sum.
			const ids = recovered.retainedIncidentIds ?? []
			expect(ids).toContain("old-a")
			const independentSum = await actualRetainedSum(context, ids)
			if (recovered.retainedQuotaExact === true) {
				expect(recovered.retainedMeasuredBytes).toBe(independentSum)
			} else {
				expect(recovered.retainedMeasuredBytes ?? 0).toBeLessThanOrEqual(independentSum)
			}
		})
	})
})

describe("IEBC-01-C6 W1 Q08 — deterministic finite retention and conservation of the retained set", () => {
	it("Q08 TRIM CONSERVATION: count/order/identity conserves, no fabrication, exact receipt equals measured bytes", async () => {
		const two = POLICY_2()
		expect(two.perIncidentBytes).toBe(2097152)
		expect(two.aggregateRetainedBytes).toBe(12582912)
		expect(two.retainedIncidentCount).toBe(4)

		await withTempStore("iebc01-c6-q08-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			const arrivalIds = ["t1", "t2", "t3", "t4", "t5", "t6", "t7"]
			const serializedById = new Map<string, string>()
			let last: Awaited<ReturnType<typeof persistAutomaticIncident>> | undefined
			for (const id of arrivalIds) {
				const incident = incidentWithPayload(2_000_000, id)
				serializedById.set(id, JSON.stringify(incident, null, 2))
				last = await persistAutomaticIncident(context, incident, undefined, two)
				expect(last.succeeded, id).toBe(true)
			}
			expect(last).toBeDefined()
			if (!last) {
				throw new Error("no persist result")
			}

			const ids = last.retainedIncidentIds ?? []
			// COUNT bound and multiplicity: no duplicate, at most the retained count.
			expect(new Set(ids).size).toBe(ids.length)
			expect(ids.length).toBeLessThanOrEqual(two.retainedIncidentCount)

			// IDENTITY conservation: no fabricated record, and arrival order preserved.
			for (const id of ids) {
				expect(arrivalIds, `${id} was never written`).toContain(id)
			}
			const positions = ids.map((id) => arrivalIds.indexOf(id))
			expect([...positions].sort((a, b) => a - b)).toEqual(positions)

			// CONTENT/SCOPE conservation: every retained document is byte-identical
			// to what was written (no rewrite, no recapture, no foreign record).
			for (const id of ids) {
				const onDisk = await readFile(join(automaticIncidentDirectory(context, id), "incident.json"), "utf8")
				expect(onDisk, `${id} content drifted`).toBe(serializedById.get(id))
			}

			// EVICTION really happened: the non-retained arrivals are gone from disk.
			for (const id of arrivalIds.filter((candidate) => !ids.includes(candidate))) {
				await expect(
					readFile(join(automaticIncidentDirectory(context, id), "incident.json"), "utf8"),
					`${id} should be evicted`,
				).rejects.toThrow()
			}

			// EXACT REPRESENTATION COST: the receipt equals the real measured bytes
			// and obeys the aggregate bound A.
			const independentSum = await actualRetainedSum(context, ids)
			expect(last.retainedMeasuredBytes, `ids=${JSON.stringify(ids)}`).toBe(independentSum)
			expect(last.retainedQuotaExact).toBe(true)
			expect(independentSum).toBeLessThanOrEqual(two.aggregateRetainedBytes)

			// The published index agrees with the receipt: same ids, same real bytes.
			const index = await readAutomaticIncidentIndex(context)
			expect(index.corrupt).toBe(false)
			expect(index.index.entries.map((e) => e.incidentId)).toEqual(ids)
			for (const e of index.index.entries) {
				expect(e.bytesMeasurement, e.incidentId).toBe("MEASURED")
				expect(e.bytes, e.incidentId).toBe(await actualPrimaryBytes(context, e.incidentId))
			}
		})
	})
})

describe("IEBC-01-C6 W1 Q07 — a reconciled index never retrofits sealed history", () => {
	it("Q07 SEALED HISTORY: the captured original stays byte/hash identical across a policy change and re-index", async () => {
		const eight = POLICY_8()
		const two = POLICY_2()
		await withTempStore("iebc01-c6-q07-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			const path = join(automaticIncidentDirectory(context, "captured-at-default"), "incident.json")

			// Captured under the 8 MiB DEFAULT policy.
			await persistAutomaticIncident(context, incidentWithPayload(1000, "captured-at-default"), undefined, eight)
			const bytesBefore = await readFile(path)
			const digestBefore = createHash("sha256").update(bytesBefore).digest("hex")
			const sizeBefore = bytesBefore.byteLength
			expect(sizeBefore).toBe(await actualPrimaryBytes(context, "captured-at-default"))

			// A LOWERED current policy (2 MiB) plus a further ordinary write. The
			// current authority changed; the SEALED ORIGINAL must not be rewritten,
			// recaptured or retrofitted.
			const later = await persistAutomaticIncident(context, incidentWithPayload(1000, "later-capture"), undefined, two)
			expect(later.succeeded).toBe(true)

			const bytesAfter = await readFile(path)
			expect(createHash("sha256").update(bytesAfter).digest("hex"), "sealed original digest").toBe(digestBefore)
			expect(bytesAfter.byteLength, "sealed original length").toBe(sizeBefore)

			// The reconciled index binds the ORIGINAL artifact's real bytes; it does
			// not restate them under the new policy.
			const index = await readAutomaticIncidentIndex(context)
			expect(index.corrupt).toBe(false)
			const entry = index.index.entries.find((e) => e.incidentId === "captured-at-default")
			expect(entry?.bytesMeasurement).toBe("MEASURED")
			expect(entry?.bytes).toBe(sizeBefore)
			expect(entry?.revision).toBe(1)
		})
	})
})

describe("IEBC-01-C6 W1 Q05 — declared diagnostic priority under tight collective feasibility", () => {
	/** Sealed evidence carrying exact ASCII diagnostic payloads, in a chosen PHYSICAL inventory order. */
	function mixedDiagnosticSealed(
		payloadChars: Readonly<Record<string, number>>,
		order: readonly string[],
	): AutomaticIncidentSealedEvidence {
		const base = sealedFixture(8)
		const inventory = base.sources.inventory
		if (!inventory) {
			throw new Error("fixture inventory is missing")
		}
		const ids = Object.keys(payloadChars)
		const without = (inventory.entries ?? []).filter((e) => !ids.includes(e.sourceId))
		const built = order
			.filter((id) => id in payloadChars)
			.map((id) => entry(id, [diagnosticRecord(id, payloadChars[id] ?? 0)]))
		return {
			...base,
			sources: { ...base.sources, inventory: { ...inventory, entries: [...without, ...built] } },
		} as AutomaticIncidentSealedEvidence
	}

	/** Reads the retained record set of one source out of the REAL bounded incident. */
	function retained(bounded: { sealedEvidence?: unknown }, sourceId: string) {
		const sealed = bounded.sealedEvidence as AutomaticIncidentSealedEvidence | undefined
		return sealed?.sources.inventory?.entries?.find((e) => e.sourceId === sourceId)
	}

	it("Q05-PRIORITY: the higher-priority diagnostic is retained in BOTH physical inventory orders", () => {
		const policy = POLICY_2()
		const P = policy.perIncidentBytes
		const payloads = { dogfood_feature_configuration: 1_000_000, hep_compaction_shadow_availability: 1_100_000 }
		const orders = [
			["dogfood-first", ["dogfood_feature_configuration", "hep_compaction_shadow_availability"]],
			["hep-first", ["hep_compaction_shadow_availability", "dogfood_feature_configuration"]],
		] as const

		const selected: (string | undefined)[] = []
		for (const [label, order] of orders) {
			const bounded = enforceManualIncidentByteBound(incidentWith(mixedDiagnosticSealed(payloads, order)), policy)
			// The exact final representation obeys the hard bound and discloses the trim.
			expect(automaticIncidentPersistedByteLength(bounded), label).toBeLessThanOrEqual(P)
			expect(bounded.loss.loss, label).toBe(true)
			// Incumbent minima survive under pressure (declared priority is subordinate to them).
			expect(retained(bounded, "twl_allocation_telemetry")?.records?.length, `${label} twl`).toBe(1)
			expect(retained(bounded, "observation_capacity_diagnostic")?.records?.length, `${label} capacity`).toBe(1)
			expect(retained(bounded, "execution_stagnation_decision_snapshot")?.records?.length, `${label} stagnation`).toBe(1)
			// The higher-priority diagnostic wins the tight budget...
			const dogfood = retained(bounded, "dogfood_feature_configuration")
			expect(dogfood?.records?.length, `${label} dogfood retained`).toBe(1)
			expect(dogfood?.availability, `${label} dogfood availability`).toBe("AVAILABLE")
			// ...and the lower-priority one is honestly reported as lost, not silently dropped.
			const hep = retained(bounded, "hep_compaction_shadow_availability")
			expect(hep?.records?.length, `${label} hep records`).toBe(0)
			expect(hep?.availability, `${label} hep availability`).toBe("EVICTED")
			expect(hep?.loss, `${label} hep loss`).toBe(true)
			selected.push(`${dogfood?.records?.length}:${hep?.records?.length}`)
		}
		// Physical seal order cannot change which diagnostic the budget keeps.
		expect(selected[0], "order-independent diagnostic selection").toBe(selected[1])
	})

	it("Q05-INFEASIBLE-EARLIER: an infeasible earlier candidate does NOT poison a later feasible one", () => {
		const policy = POLICY_2()
		const P = policy.perIncidentBytes
		// dogfood (declared priority 2) alone cannot fit; hep compaction (priority 4) is small.
		const bounded = enforceManualIncidentByteBound(
			incidentWith(
				mixedDiagnosticSealed({ dogfood_feature_configuration: 2_200_000, hep_compaction_shadow_availability: 4_000 }, [
					"dogfood_feature_configuration",
					"hep_compaction_shadow_availability",
				]),
			),
			policy,
		)
		expect(automaticIncidentPersistedByteLength(bounded)).toBeLessThanOrEqual(P)
		// The oversized candidate is degraded deterministically with disclosed loss.
		const dogfood = retained(bounded, "dogfood_feature_configuration")
		expect(dogfood?.records?.length).toBe(0)
		expect(dogfood?.availability).toBe("EVICTED")
		expect(dogfood?.loss).toBe(true)
		// The later, smaller, feasible candidate is still retained: no grandfathering.
		const hep = retained(bounded, "hep_compaction_shadow_availability")
		expect(hep?.records?.length).toBe(1)
		expect(hep?.availability).toBe("AVAILABLE")
		// The incident still exists (it was trimmed, not refused) and its minima survive.
		expect(retained(bounded, "twl_allocation_telemetry")?.records?.length).toBe(1)
	})
})

interface ZipEntry {
	readonly name: string
	readonly size: number
	readonly data: Buffer
}

/** INDEPENDENT minimal ZIP reader over the REAL archive bytes (central dir + inflate). */
function readZipEntries(buf: Buffer): ZipEntry[] {
	let eocd = -1
	for (let i = buf.length - 22; i >= 0; i--) {
		if (buf.readUInt32LE(i) === 0x06054b50) {
			eocd = i
			break
		}
	}
	if (eocd < 0) {
		throw new Error("no ZIP end-of-central-directory record")
	}
	const count = buf.readUInt16LE(eocd + 10)
	let offset = buf.readUInt32LE(eocd + 16)
	const entries: ZipEntry[] = []
	for (let n = 0; n < count; n++) {
		if (buf.readUInt32LE(offset) !== 0x02014b50) {
			throw new Error("bad central directory header")
		}
		const method = buf.readUInt16LE(offset + 10)
		const compSize = buf.readUInt32LE(offset + 20)
		const size = buf.readUInt32LE(offset + 24)
		const nameLen = buf.readUInt16LE(offset + 28)
		const extraLen = buf.readUInt16LE(offset + 30)
		const commentLen = buf.readUInt16LE(offset + 32)
		const localOffset = buf.readUInt32LE(offset + 42)
		const name = buf.subarray(offset + 46, offset + 46 + nameLen).toString("utf8")
		const lhNameLen = buf.readUInt16LE(localOffset + 26)
		const lhExtraLen = buf.readUInt16LE(localOffset + 28)
		const start = localOffset + 30 + lhNameLen + lhExtraLen
		const raw = buf.subarray(start, start + compSize)
		const data = method === 0 ? Buffer.from(raw) : inflateRawSync(raw)
		entries.push({ name, size, data })
		offset += 46 + nameLen + extraLen + commentLen
	}
	return entries
}

describe("IEBC-01-C6 W1 Q06 — export E bound over the REAL member set", () => {
	it("Q06 EXPORT: independent member bytes include the manifest, the real ZIP round-trips, over-bound writes no file", async () => {
		const eight = POLICY_8()
		expect(eight.exportMemberBytes).toBe(33554432)
		await withTempStore("iebc01-c6-q06-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			await persistAutomaticIncident(context, incidentWithPayload(1000, "export-subject"), undefined, eight)
			const restored = await restoreAutomaticIncidents(context)
			const incident = restored.incidents.find((i) => i.incidentId === "export-subject")
			expect(incident).toBeDefined()
			if (!incident) {
				throw new Error("incident was not restored")
			}

			const bundle = buildAutomaticIncidentExportBundle({
				incident,
				buildIdentity: { schemaVersion: 1, status: "UNOBSERVED" } as never,
			} as never)

			// INDEPENDENT sum of the real UTF-8 member bodies (manifest included).
			let independentTotal = 0
			for (const f of bundle.files) {
				independentTotal += Buffer.byteLength(f.contents, "utf8")
			}
			expect(bundle.totalBytes, "no self-reported cost").toBe(independentTotal)
			expect(
				bundle.files.some((f) => f.path.endsWith("manifest.json")),
				"manifest member",
			).toBe(true)
			expect(independentTotal).toBeLessThanOrEqual(eight.exportMemberBytes)

			const zipPath = join(dir, "c6-export.zip")
			await writeAutomaticIncidentZip(bundle, zipPath, eight)

			// REAL reader over the REAL archive bytes.
			const entries = readZipEntries(await readFile(zipPath))
			expect(entries.length).toBe(bundle.files.length)
			for (const f of bundle.files) {
				const z = entries.find((e) => e.name === f.path)
				expect(z, `missing archive member ${f.path}`).toBeDefined()
				if (!z) {
					continue
				}
				const expectedBytes = Buffer.byteLength(f.contents, "utf8")
				expect(z.size, `declared size ${f.path}`).toBe(expectedBytes)
				expect(z.data.byteLength, `inflated size ${f.path}`).toBe(expectedBytes)
				expect(createHash("sha256").update(z.data).digest("hex")).toBe(
					createHash("sha256").update(Buffer.from(f.contents, "utf8")).digest("hex"),
				)
			}

			// REFUSAL PATH (guard injection, explicitly labelled): a bundle whose
			// totalBytes exceeds E is refused with the typed budget error and leaves
			// NO archive behind — no truncated-but-complete success.
			const overBound = { ...bundle, totalBytes: eight.exportMemberBytes + 1 }
			const refusedPath = join(dir, "c6-over-bound.zip")
			await expect(writeAutomaticIncidentZip(overBound as never, refusedPath, eight)).rejects.toThrow(/export member bound/)
			await expect(readFile(refusedPath)).rejects.toThrow()
		})
	})
})

describe("IEBC-01-C6 W1 Q07 — captured provenance vs the separate CURRENT export authority", () => {
	/** The real manifest member of an export bundle, parsed from the actual member body. */
	function manifestOf(bundle: { files: ReadonlyArray<{ path: string; contents: string }> }): {
		budgetProvenance?: { captured?: unknown; currentExportAuthority?: unknown }
	} {
		const member = bundle.files.find((f) => f.path.endsWith("manifest.json"))
		if (!member) {
			throw new Error("the export bundle has no manifest.json member")
		}
		return JSON.parse(member.contents) as {
			budgetProvenance?: { captured?: unknown; currentExportAuthority?: unknown }
		}
	}

	it("Q07-EXPORT-AUTHORITY: the current export authority is reported separately and never retrofits capture history", async () => {
		const eight = POLICY_8()
		const two = POLICY_2()
		let capturedUnderEight: unknown
		let capturedUnderTwo: unknown
		let authorityUnderEight: unknown
		let authorityUnderTwo: unknown

		await withTempStore("iebc01-c6-q07-authority-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			// Captured and persisted under the 8 MiB default.
			await persistAutomaticIncident(context, incidentWithPayload(1000, "q07-authority"), undefined, eight)
			const restored = await restoreAutomaticIncidents(context)
			const incident = restored.incidents.find((i) => i.incidentId === "q07-authority")
			expect(incident).toBeDefined()
			if (!incident) {
				throw new Error("incident was not restored")
			}

			// The SAME captured incident exported under two DIFFERENT current authorities.
			const bundleEight = buildAutomaticIncidentExportBundle({
				incident,
				buildIdentity: { schemaVersion: 1, status: "UNOBSERVED" } as never,
				budgetPolicy: eight,
			} as never)
			const bundleTwo = buildAutomaticIncidentExportBundle({
				incident,
				buildIdentity: { schemaVersion: 1, status: "UNOBSERVED" } as never,
				budgetPolicy: two,
			} as never)
			const manifestEight = manifestOf(bundleEight as never)
			const manifestTwo = manifestOf(bundleTwo as never)
			capturedUnderEight = manifestEight.budgetProvenance?.captured
			capturedUnderTwo = manifestTwo.budgetProvenance?.captured
			authorityUnderEight = manifestEight.budgetProvenance?.currentExportAuthority
			authorityUnderTwo = manifestTwo.budgetProvenance?.currentExportAuthority
			expect(authorityUnderEight, "an export authority is reported").toBeDefined()
			expect(authorityUnderTwo, "an export authority is reported").toBeDefined()

			// The LOWERED current authority governs the export: a bundle within the
			// lowered E is written; one above it is refused (branch chosen from the
			// INDEPENDENT member-byte sum, never assumed).
			let independent = 0
			for (const f of bundleTwo.files) {
				independent += Buffer.byteLength(f.contents, "utf8")
			}
			expect(bundleTwo.totalBytes).toBe(independent)
			const zipPath = join(dir, "q07-lowered.zip")
			if (independent <= two.exportMemberBytes) {
				await writeAutomaticIncidentZip(bundleTwo, zipPath, two)
				const entries = readZipEntries(await readFile(zipPath))
				expect(entries.length, "the archive holds every member").toBe(bundleTwo.files.length)
				expect(entries.some((e) => e.name.endsWith("manifest.json"))).toBe(true)
			} else {
				await expect(writeAutomaticIncidentZip(bundleTwo, zipPath, two)).rejects.toThrow(/export member bound/)
			}
		})

		// CAPTURE HISTORY IS NOT RETROFITTED: the captured provenance is the same
		// fact under both export authorities...
		expect(capturedUnderTwo, "captured provenance is unchanged by the current authority").toEqual(capturedUnderEight)
		// ...while the CURRENT export authority is a genuinely different, current fact.
		expect(authorityUnderTwo, "the export authority is current, not historical").not.toEqual(authorityUnderEight)
	})
})

describe("IEBC-01-C6 W1 Q06 — 8 MiB default capture chain above the old 2 MiB boundary", () => {
	it("Q06-CAPTURE-CHAIN: a >2 MiB incident is admitted untrimmed, persisted, reloaded and exported", async () => {
		const eight = POLICY_8()
		expect(eight.perIncidentBytes, "frozen default ceiling").toBe(8388608)
		const raw = incidentWithPayload(2_500_000, "q06-capture-chain")
		const bounded = enforceManualIncidentByteBound(raw, eight)

		// The frozen 8 MiB default admits a >2 MiB incident WITHOUT any trimming.
		expect(bounded.loss.loss, "no loss above the old 2 MiB boundary").toBe(false)
		const boundedBytes = automaticIncidentPersistedByteLength(bounded)
		expect(boundedBytes).toBeGreaterThan(2_097_152)
		expect(boundedBytes).toBeLessThanOrEqual(eight.perIncidentBytes)

		await withTempStore("iebc01-c6-q06-chain-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			await persistAutomaticIncident(context, bounded, undefined, eight)

			// INDEPENDENT on-disk measurement of the real primary document.
			const bytes = await actualPrimaryBytes(context, "q06-capture-chain")
			expect(bytes, "real document above the old 2 MiB ceiling").toBeGreaterThan(2_097_152)
			expect(bytes, "real document within the frozen default").toBeLessThanOrEqual(eight.perIncidentBytes)

			const index = await readAutomaticIncidentIndex(context)
			expect(index.corrupt, "healthy index").toBe(false)
			const entry = index.index.entries.find((e) => e.incidentId === "q06-capture-chain")
			expect(entry?.bytesMeasurement, "index records an actual measurement").toBe("MEASURED")
			expect(entry?.bytes, "reported bytes equal the real file").toBe(bytes)
			expect(entry?.revision).toBe(1)

			const restored = await restoreAutomaticIncidents(context)
			const incident = restored.incidents.find((i) => i.incidentId === "q06-capture-chain")
			expect(incident, "the >2 MiB incident reloads").toBeDefined()
			if (!incident) {
				throw new Error("the incident was not restored")
			}

			// The export of the reloaded >2 MiB incident under the same frozen authority.
			const bundle = buildAutomaticIncidentExportBundle({
				incident,
				buildIdentity: { schemaVersion: 1, status: "UNOBSERVED" } as never,
			} as never)
			let independent = 0
			for (const f of bundle.files) {
				independent += Buffer.byteLength(f.contents, "utf8")
			}
			expect(bundle.totalBytes, "no self-reported cost").toBe(independent)
			expect(independent).toBeLessThanOrEqual(eight.exportMemberBytes)

			const zipPath = join(dir, "q06-chain.zip")
			await writeAutomaticIncidentZip(bundle, zipPath, eight)
			const entries = readZipEntries(await readFile(zipPath))
			expect(entries.length, "every member is in the archive").toBe(bundle.files.length)
			expect(
				entries.some((e) => e.name.endsWith("manifest.json")),
				"manifest member",
			).toBe(true)
		})
	})
})
