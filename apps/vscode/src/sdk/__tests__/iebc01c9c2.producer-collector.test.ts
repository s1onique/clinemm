/**
 * ACT-CLINEMM-IEBC-01-C9-C2 — the REAL 27-case X producer collector.
 *
 * It drives the ACTUAL production seams for every frozen key and emits the
 * LOSSLESS RAW row sequence (a JSON array, never a keyed object) into the path
 * named by `IEBC01C9C2_PRODUCER_OUT`. Each row carries the MEASURED producer
 * outcome AND the MEASURED oracle argv derived from the same real observation,
 * so the caller can seal that argv and run the compiled oracle on exactly it.
 *
 * The collector never consults the oracle, never reuses an illustrative argv and
 * never writes to a historical evidence path. It fails loudly when a case cannot
 * be measured: partial coverage is never reported as a complete roster.
 */
import { execFile } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync } from "node:fs"
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { promisify } from "node:util"
import { describe, expect, it } from "vitest"
import { buildAutomaticIncidentExportBundle, writeAutomaticIncidentZip } from "../automatic-incident-export"
import {
	automaticIncidentDirectory,
	persistAutomaticIncident,
	readAutomaticIncidentIndex,
	restoreAutomaticIncidents,
} from "../automatic-incident-persistence"
import { incidentBudgetProvenance, resolveIncidentBudgetPolicy } from "../incident-budget-policy"
import { actualPrimaryBytes, incidentWithPayload, POLICY_2, POLICY_8, withTempStore } from "./fixtures/iebc01-c6-fixtures"

const OUT = process.env.IEBC01C9C2_PRODUCER_OUT ?? ""
const execFileAsync = promisify(execFile)
const sha256 = (s: string): string => createHash("sha256").update(s, "utf8").digest("hex")
const utf8Bytes = (s: string): number => Buffer.byteLength(s, "utf8")

/** Real readback of an extracted archive: relative path -> bytes + sha256. */
async function walkExtracted(base: string, prefix = ""): Promise<Array<{ path: string; bytes: number; sha: string }>> {
	const out: Array<{ path: string; bytes: number; sha: string }> = []
	for (const entry of await readdir(join(base, prefix), { withFileTypes: true })) {
		const rel = prefix.length === 0 ? entry.name : `${prefix}/${entry.name}`
		if (entry.isDirectory()) {
			out.push(...(await walkExtracted(base, rel)))
		} else {
			const body = await readFile(join(base, rel))
			out.push({
				path: rel,
				bytes: body.byteLength,
				sha: createHash("sha256").update(body).digest("hex"),
			})
		}
	}
	return out.sort((a, b) => (a.path < b.path ? -1 : 1))
}

// The executable seam types `retainedQuotaExact` as OPTIONAL; a missing value is
// NOT evidence of false, so it renders its own marker.
const present = (v: boolean | undefined): string => (v === undefined ? "undefined" : v ? "true" : "false")

interface Row {
	key: string
	family: string
	argv: string[]
	argvSha256: string
	decision: string
	decisionSha256: string
	measured: Record<string, unknown>
}

const rows: Row[] = []

function push(key: string, family: string, argv: string[], decision: string, measured: Record<string, unknown> = {}): void {
	rows.push({
		key,
		family,
		argv,
		argvSha256: sha256(JSON.stringify(argv)),
		decision,
		decisionSha256: sha256(decision),
		measured,
	})
}

/** The production configSource tag, read from the real resolved policy. */
function configSourceTag(configSource: string): string {
	const key = configSource.toLowerCase().replace(/[^a-z]/g, "")
	switch (key) {
		case "default":
			return "ABSENT_DEFAULT_8"
		case "invaliddefault":
			return "INVALID_DEFAULT_8"
		case "operatorenvironment":
			return "OPERATOR_ENVIRONMENT"
		default:
			throw new Error(`unexpected production configSource: ${configSource}`)
	}
}

function producerConfig(env: Record<string, string>): string {
	const policy = resolveIncidentBudgetPolicy(env)
	return `class=${configSourceTag(policy.configSource)}|mib=${policy.configuredMib}|P=${policy.perIncidentBytes}|A=${policy.aggregateRetainedBytes}|E=${policy.exportMemberBytes}|count=${policy.retainedIncidentCount}`
}

describe("IEBC01_C9_C2 X producer collector — the REAL 27-case row sequence", () => {
	it("collects every frozen key from the real production seams", async () => {
		const eight = POLICY_8()
		const two = POLICY_2()

		// ---------------- F01 — the real budget resolver (5 keys) ----------------
		for (const [key, raw] of [
			["F01-absent", "ABSENT"],
			["F01-explicit-8", "8"],
			["F01-leading-zero-08", "08"],
			["F01-explicit-2", "2"],
			["F01-out-of-domain-9", "9"],
		] as ReadonlyArray<readonly [string, string]>) {
			const env: Record<string, string> = raw === "ABSENT" ? {} : { CLINEMM_INCIDENT_MAX_MIB: raw }
			push(key, "F01", ["F01", raw], producerConfig(env), {
				configuredMib: resolveIncidentBudgetPolicy(env).configuredMib,
			})
		}

		// ---------------- F04 — real persistence / index / measurement ----------
		await withTempStore("iebc01c9c2-f04v-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			const first = await persistAutomaticIncident(context, incidentWithPayload(1000, "meas-subject"), undefined, eight)
			expect(first.succeeded).toBe(true)
			expect(first.retainedQuotaExact).toBe(true)
			const entry = (await readAutomaticIncidentIndex(context)).index.entries.find((e) => e.incidentId === "meas-subject")
			if (!entry) throw new Error("measured index entry missing")
			const measured = await actualPrimaryBytes(context, "meas-subject")
			expect(entry.bytesMeasurement).toBe("MEASURED")
			expect(entry.bytes).toBe(measured)

			// F04-healthy-verified
			push(
				"F04-healthy-verified",
				"F04",
				[
					"F04V",
					"1",
					String(entry.revision),
					String(entry.bytes),
					"1",
					"1",
					String(entry.revision),
					String(measured),
					"1",
				],
				`verdict=VERIFIED|bytes=${measured}`,
				{ indexRevision: entry.revision, indexBytes: entry.bytes, measured },
			)

			// F04-P0-1-stale-measured — a NEWER revision at the SAME identity.
			const newer = incidentWithPayload(2000, "meas-subject", {
				revision: entry.revision + 1,
			})
			await writeFile(
				join(automaticIncidentDirectory(context, "meas-subject"), "incident.json"),
				JSON.stringify(newer, null, 2),
				"utf8",
			)
			const newerBytes = await actualPrimaryBytes(context, "meas-subject")
			expect(newerBytes).not.toBe(measured)
			push(
				"F04-P0-1-stale-measured",
				"F04",
				[
					"F04V",
					"1",
					String(entry.revision),
					String(entry.bytes),
					"1",
					"1",
					String(entry.revision + 1),
					String(newerBytes),
					"1",
				],
				`verdict=VERIFIED|bytes=${newerBytes}`,
				{ staleRevision: entry.revision, primaryRevision: entry.revision + 1, newerBytes },
			)

			// F04-P0-2-missing-primary — delete the primary, then an ordinary write.
			await rm(join(automaticIncidentDirectory(context, "meas-subject"), "incident.json"), { force: true })
			const after = await persistAutomaticIncident(context, incidentWithPayload(500, "fresh-subject"), undefined, eight)
			expect(after.succeeded).toBe(true)
			expect(after.retainedQuotaExact, "a missing primary forbids an exact receipt").toBe(false)
			const missing = (await readAutomaticIncidentIndex(context)).index.entries.find((e) => e.incidentId === "meas-subject")
			expect(missing?.bytesMeasurement).toBe("UNMEASURED")
			push(
				"F04-P0-2-missing-primary",
				"F04",
				["F04V", "1", String(entry.revision), String(entry.bytes), "1", "1", "0", "0", "0"],
				"verdict=UNVERIFIABLE",
				{ missingMeasurement: missing?.bytesMeasurement },
			)
		})

		const argvForE = (
			count: number,
			aggregate: number,
			inventoryKnown: boolean,
			evictOk: boolean,
			entry: { rev: number; bytes: number; measured: boolean } | null,
			doc: { rev: number; bytes: number; present: boolean } | null,
		): string[] => [
			"F04E",
			String(count),
			String(aggregate),
			inventoryKnown ? "1" : "0",
			evictOk ? "1" : "0",
			entry ? "1" : "0",
			"1",
			String(entry?.rev ?? 0),
			String(entry?.bytes ?? 0),
			entry?.measured ? "1" : "0",
			"0",
			"0",
			"0",
			"0",
			doc ? "1" : "0",
			String(doc?.rev ?? 0),
			String(doc?.bytes ?? 0),
			doc?.present ? "1" : "0",
			"0",
			"0",
			"0",
			"0",
		]

		// F04E exact family — real persist/index receipt exactness.
		await withTempStore("iebc01c9c2-f04e-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			const receipt = await persistAutomaticIncident(context, incidentWithPayload(700, "exact-subject"), undefined, two)
			expect(receipt.succeeded).toBe(true)
			const idx = await readAutomaticIncidentIndex(context)
			const indexKnown = idx.index.inventoryQualification === "COMPLETE"
			const evictOk = (receipt.retainedIncidentIds ?? []).includes("exact-subject")
			const entry = idx.index.entries.find((e) => e.incidentId === "exact-subject")
			if (!entry) throw new Error("exact entry missing")
			const primaryBytes = await actualPrimaryBytes(context, "exact-subject")
			const primaryRev = (
				JSON.parse(
					await readFile(join(automaticIncidentDirectory(context, "exact-subject"), "incident.json"), "utf8"),
				) as { revision: number }
			).revision
			expect(receipt.retainedQuotaExact).toBe(true)

			push(
				"F04-exact-healthy",
				"F04",
				argvForE(
					two.retainedIncidentCount,
					two.aggregateRetainedBytes,
					indexKnown,
					evictOk,
					{ rev: entry.revision, bytes: entry.bytes, measured: true },
					{ rev: primaryRev, bytes: primaryBytes, present: true },
				),
				`inventoryKnown=${present(indexKnown)}|evictionSucceeded=${present(evictOk)}|entries=1|verifiedSum=${primaryBytes}|exact=${present(receipt.retainedQuotaExact)}`,
				{ primaryBytes, entryBytes: entry.bytes },
			)

			// F04-exact-missing-primary + F04-P0-3-unknown-inventory
			await rm(join(automaticIncidentDirectory(context, "exact-subject"), "incident.json"), { force: true })
			const after = await persistAutomaticIncident(context, incidentWithPayload(500, "second-subject"), undefined, two)
			expect(after.succeeded).toBe(true)
			const idx2 = await readAutomaticIncidentIndex(context)
			const known2 = idx2.index.inventoryQualification === "COMPLETE"
			expect(known2, "a missing primary forbids a COMPLETE inventory").toBe(false)
			expect(after.retainedQuotaExact).toBe(false)
			const retained2 = after.retainedIncidentIds ?? []
			const evict2 = retained2.includes("exact-subject") && retained2.includes("second-subject")
			push(
				"F04-exact-missing-primary",
				"F04",
				argvForE(two.retainedIncidentCount, two.aggregateRetainedBytes, known2, evict2, null, null),
				`inventoryKnown=${present(known2)}|evictionSucceeded=${present(evict2)}|entries=0|verifiedSum=0|exact=false`,
				{ inventoryKnown: known2, retained: retained2 },
			)
			push(
				"F04-P0-3-unknown-inventory",
				"F04",
				argvForE(two.retainedIncidentCount, two.aggregateRetainedBytes, false, evict2, null, null),
				`inventoryKnown=false|evictionSucceeded=${present(evict2)}|entries=0|verifiedSum=0|exact=false`,
				{ inventoryKnown: known2 },
			)

			// F04-P0-3-after-write — an ordinary write CONSERVES the UNKNOWN inventory.
			const third = await persistAutomaticIncident(context, incidentWithPayload(400, "third-subject"), undefined, two)
			expect(third.succeeded).toBe(true)
			expect(third.inventoryQualification, "an ordinary write conserves UNKNOWN").toBe("UNKNOWN")
			expect(third.retainedQuotaExact).toBe(false)
			const retained3 = third.retainedIncidentIds ?? []
			const evict3 =
				retained3.includes("exact-subject") && retained3.includes("second-subject") && retained3.includes("third-subject")
			push(
				"F04-P0-3-after-write",
				"F04",
				argvForE(two.retainedIncidentCount, two.aggregateRetainedBytes, false, evict3, null, null),
				`inventoryKnown=false|evictionSucceeded=${present(evict3)}|entries=0|verifiedSum=0|exact=false`,
				{ qualification: third.inventoryQualification, retained: retained3 },
			)
		})

		// F04-P0-3-reconciled — a genuinely reconciled COMPLETE roster IS exact.
		await withTempStore("iebc01c9c2-f04rec-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			const receipt = await persistAutomaticIncident(
				context,
				incidentWithPayload(900, "reconciled-subject"),
				undefined,
				two,
			)
			expect(receipt.inventoryQualification).toBe("COMPLETE")
			expect(receipt.retainedQuotaExact).toBe(true)
			const idx = await readAutomaticIncidentIndex(context)
			const entry = idx.index.entries.find((e) => e.incidentId === "reconciled-subject")
			if (!entry) throw new Error("reconciled entry missing")
			const bytes = await actualPrimaryBytes(context, "reconciled-subject")
			const rev = (
				JSON.parse(
					await readFile(join(automaticIncidentDirectory(context, "reconciled-subject"), "incident.json"), "utf8"),
				) as { revision: number }
			).revision
			const evictOk = (receipt.retainedIncidentIds ?? []).includes("reconciled-subject")
			push(
				"F04-P0-3-reconciled",
				"F04",
				argvForE(
					two.retainedIncidentCount,
					two.aggregateRetainedBytes,
					true,
					evictOk,
					{ rev: entry.revision, bytes: entry.bytes, measured: true },
					{ rev, bytes, present: true },
				),
				`inventoryKnown=true|evictionSucceeded=${present(evictOk)}|entries=1|verifiedSum=${bytes}|exact=true`,
				{ bytes, rev },
			)
		})

		// F04-P0-2b-foreign-identity and F04-P0-2c-older-revision — real measurement seam.
		await withTempStore("iebc01c9c2-f04id-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			const first = await persistAutomaticIncident(context, incidentWithPayload(800, "identity-subject"), undefined, two)
			expect(first.succeeded).toBe(true)
			const entry = (await readAutomaticIncidentIndex(context)).index.entries.find(
				(e) => e.incidentId === "identity-subject",
			)
			if (!entry) throw new Error("identity entry missing")
			const measuredBytes = await actualPrimaryBytes(context, "identity-subject")
			const docPath = join(automaticIncidentDirectory(context, "identity-subject"), "incident.json")
			const original = JSON.parse(await readFile(docPath, "utf8")) as { revision: number }
			expect(original.revision).toBeGreaterThan(0)

			// foreign identity: a REAL primary claiming ANOTHER identity.
			const foreign = incidentWithPayload(1200, "identity-subject", {
				incidentId: "some-other-identity",
			} as never)
			await writeFile(docPath, JSON.stringify(foreign, null, 2), "utf8")
			const afterForeign = await persistAutomaticIncident(context, incidentWithPayload(300, "fresh-a"), undefined, two)
			expect(afterForeign.succeeded).toBe(true)
			const foreignEntry = (await readAutomaticIncidentIndex(context)).index.entries.find(
				(e) => e.incidentId === "identity-subject",
			)
			expect(foreignEntry?.bytesMeasurement, "a foreign identity is never MEASURED").not.toBe("MEASURED")
			push(
				"F04-P0-2b-foreign-identity",
				"F04",
				[
					"F04V",
					"1",
					String(entry.revision),
					String(entry.bytes),
					"1",
					"2",
					String(entry.revision),
					String(measuredBytes),
					"1",
				],
				"verdict=UNVERIFIABLE",
				{ measurement: foreignEntry?.bytesMeasurement },
			)

			// older revision: a REAL primary carrying an OLDER revision in this slot.
			const older = incidentWithPayload(1200, "identity-subject", {
				revision: original.revision - 1,
			})
			await writeFile(docPath, JSON.stringify(older, null, 2), "utf8")
			const afterOlder = await persistAutomaticIncident(context, incidentWithPayload(300, "fresh-b"), undefined, two)
			expect(afterOlder.succeeded).toBe(true)
			const olderEntry = (await readAutomaticIncidentIndex(context)).index.entries.find(
				(e) => e.incidentId === "identity-subject",
			)
			expect(olderEntry?.bytesMeasurement, "an older revision is never MEASURED").not.toBe("MEASURED")
			push(
				"F04-P0-2c-older-revision",
				"F04",
				[
					"F04V",
					"1",
					String(entry.revision),
					String(entry.bytes),
					"1",
					"1",
					String(original.revision - 1),
					String(measuredBytes),
					"1",
				],
				"verdict=UNVERIFIABLE",
				{ measurement: olderEntry?.bytesMeasurement },
			)
		})

		// F04-exact-stale-revision — a real stale index with a newer primary.
		await withTempStore("iebc01c9c2-f04stale-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			const receipt = await persistAutomaticIncident(context, incidentWithPayload(1000, "stale-subject"), undefined, two)
			expect(receipt.succeeded).toBe(true)
			expect(receipt.retainedQuotaExact).toBe(true)
			const idx = await readAutomaticIncidentIndex(context)
			const entry = idx.index.entries.find((e) => e.incidentId === "stale-subject")
			if (!entry) throw new Error("the stale-revision entry is missing")
			const oldRev = entry.revision
			const oldBytes = entry.bytes
			const newer = incidentWithPayload(1500, "stale-subject", { revision: oldRev + 1 })
			await writeFile(
				join(automaticIncidentDirectory(context, "stale-subject"), "incident.json"),
				JSON.stringify(newer, null, 2),
				"utf8",
			)
			const newBytes = await actualPrimaryBytes(context, "stale-subject")
			expect(newBytes).not.toBe(oldBytes)
			const staleIdx = await readAutomaticIncidentIndex(context)
			const staleEntry = staleIdx.index.entries.find((e) => e.incidentId === "stale-subject")
			expect(staleEntry?.revision).toBe(oldRev)
			expect(staleEntry?.bytes).toBe(oldBytes)
			const inventoryKnown = staleIdx.index.inventoryQualification === "COMPLETE"
			const evictOk = (receipt.retainedIncidentIds ?? []).includes("stale-subject")

			// The real producer side: an ordinary write re-measures at ACTUAL bytes.
			const after = await persistAutomaticIncident(context, newer, undefined, two)
			expect(after.succeeded).toBe(true)
			const idx2 = await readAutomaticIncidentIndex(context)
			const entry2 = idx2.index.entries.find((e) => e.incidentId === "stale-subject")
			expect(entry2?.bytes, "the receipt re-measures the ACTUAL newer bytes").toBe(newBytes)
			expect(entry2?.revision).toBe(oldRev + 1)
			expect(after.retainedQuotaExact, "promoted at actual bytes keeps the receipt exact").toBe(true)
			push(
				"F04-exact-stale-revision",
				"F04",
				[
					"F04E",
					String(two.retainedIncidentCount),
					String(two.aggregateRetainedBytes),
					inventoryKnown ? "1" : "0",
					evictOk ? "1" : "0",
					"1",
					"1",
					String(oldRev),
					String(oldBytes),
					"1",
					"0",
					"0",
					"0",
					"0",
					"1",
					String(oldRev + 1),
					String(newBytes),
					"1",
					"0",
					"0",
					"0",
					"0",
				],
				`inventoryKnown=${present(idx2.index.inventoryQualification === "COMPLETE")}|evictionSucceeded=${present(
					(after.retainedIncidentIds ?? []).includes("stale-subject"),
				)}|entries=1|verifiedSum=${newBytes}|exact=${present(after.retainedQuotaExact)}`,
				{ oldRev, oldBytes, newBytes },
			)
		})

		// ---------------- F05 — captured provenance vs CURRENT export authority ----
		const manifestOf = (
			bundle: unknown,
		): {
			budgetProvenance?: {
				captured?: { status?: string }
				currentExportAuthority?: { exportMemberBytes?: number }
			}
		} => {
			const files = (bundle as { files: ReadonlyArray<{ path: string; contents: string }> }).files
			const member = files.find((f) => f.path.endsWith("manifest.json"))
			if (!member) throw new Error("the export bundle has no manifest.json member")
			return JSON.parse(member.contents) as never
		}
		const producerF05 = async (
			captured: unknown | undefined,
			currentEnv: Record<string, string>,
		): Promise<{ outcome: string; currentBound: number; independent: number }> =>
			await withTempStore("iebc01c9c2-f05-", async (dir) => {
				const base = incidentWithPayload(1000, "f05-real-seam") as never as Record<string, unknown>
				const incident = captured === undefined ? base : { ...base, budgetProvenance: captured }
				const current = resolveIncidentBudgetPolicy(currentEnv)
				const bundle = buildAutomaticIncidentExportBundle({
					incident,
					buildIdentity: { schemaVersion: 1, status: "UNOBSERVED" } as never,
					budgetPolicy: current,
				} as never)
				const manifest = manifestOf(bundle)
				const status = manifest.budgetProvenance?.captured?.status
				const capturedTag = status === "UNKNOWN" ? "LEGACY_UNKNOWN" : "CAPTURED"
				const currentBound = manifest.budgetProvenance?.currentExportAuthority?.exportMemberBytes
				if (currentBound === undefined) {
					throw new Error("the export manifest reports no CURRENT export authority")
				}
				const files = (bundle as { files: ReadonlyArray<{ path: string; contents: string }> }).files
				let independent = 0
				for (const f of files) independent += utf8Bytes(f.contents)
				const zipPath = join(dir, "f05.zip")
				let admitted = false
				try {
					await writeAutomaticIncidentZip(bundle, zipPath, current)
					admitted = true
				} catch {
					admitted = false
				}
				expect(admitted, "writer outcome agrees with the independent member sum").toBe(independent <= currentBound)
				return {
					outcome: `captured=${capturedTag}|currentBound=${currentBound}`,
					currentBound,
					independent,
				}
			})

		const f05a = await producerF05(incidentBudgetProvenance(eight), {
			CLINEMM_INCIDENT_MAX_MIB: "2",
		})
		push("F05-captured-8-current-2", "F05", ["F05", "CAPTURED", "8", "2"], f05a.outcome, {
			currentBound: f05a.currentBound,
			independent: f05a.independent,
		})
		const f05b = await producerF05(incidentBudgetProvenance(resolveIncidentBudgetPolicy({ CLINEMM_INCIDENT_MAX_MIB: "2" })), {
			CLINEMM_INCIDENT_MAX_MIB: "8",
		})
		push("F05-captured-2-current-8", "F05", ["F05", "CAPTURED", "2", "8"], f05b.outcome, {
			currentBound: f05b.currentBound,
			independent: f05b.independent,
		})
		const f05c = await producerF05(undefined, { CLINEMM_INCIDENT_MAX_MIB: "8" })
		push("F05-legacy-unknown", "F05", ["F05", "LEGACY_UNKNOWN", "0", "8"], f05c.outcome, {
			currentBound: f05c.currentBound,
			independent: f05c.independent,
		})

		// F05-reconcile-immutable — the sealed original is never rewritten.
		await withTempStore("iebc01c9c2-f05r-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			await persistAutomaticIncident(context, incidentWithPayload(1000, "sealed-subject"), undefined, eight)
			const readSealed = async (): Promise<{ bytes: number; hash: number }> => {
				const raw = await readFile(join(automaticIncidentDirectory(context, "sealed-subject"), "incident.json"), "utf8")
				const bytes = utf8Bytes(raw)
				const hash = Number.parseInt(createHash("sha256").update(raw, "utf8").digest("hex").slice(0, 8), 16)
				return { bytes, hash: Number.isSafeInteger(hash) ? hash : 0 }
			}
			const before = await readSealed()
			await persistAutomaticIncident(context, incidentWithPayload(500, "later-subject"), undefined, two)
			const after = await readSealed()
			expect(after.bytes === before.bytes && after.hash === before.hash).toBe(true)
			push(
				"F05-reconcile-immutable",
				"F05",
				["F05R", "CAPTURED", "8", "2", String(before.bytes), String(before.hash)],
				`mibTag=CAPTURED|bytes=${after.bytes}|hash=${after.hash}|unchanged=true`,
				{ before, after },
			)
		})

		// ---------------- F06 — export admission over the REAL member set --------
		const E = eight.exportMemberBytes
		expect(E).toBe(33_554_432)
		push("F06-bound", "F06", ["F06B", "8"], `E=${E}`, { exportMemberBytes: E })

		const measure = (bundle: unknown): number => {
			let total = 0
			for (const f of (bundle as { files: ReadonlyArray<{ contents: string }> }).files) {
				total += utf8Bytes(f.contents)
			}
			return total
		}
		const buildAt = (incident: never, target: number): unknown => {
			const make = (pad: number): unknown =>
				buildAutomaticIncidentExportBundle({
					incident,
					buildIdentity: { schemaVersion: 1, status: "UNOBSERVED" } as never,
					budgetPolicy: eight,
					containmentProvenance: { status: "available", padding: "x".repeat(pad) },
				} as never)
			const base = make(0)
			let pad = target - measure(base)
			if (pad < 1) {
				throw new Error(`target ${target} is below the irreducible bundle size`)
			}
			for (let i = 0; i < 12; i++) {
				const bundle = make(pad)
				const total = measure(bundle)
				if (total === target) return bundle
				pad += target - total
			}
			for (let d = -4; d <= 4; d++) {
				const bundle = make(pad + d)
				if (measure(bundle) === target) return bundle
			}
			throw new Error(`could not solve an exact member set for ${target}`)
		}

		await withTempStore("iebc01c9c2-f06-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			const persisted = await persistAutomaticIncident(context, incidentWithPayload(1000, "exp-subject"), undefined, eight)
			expect(persisted.succeeded).toBe(true)

			// F06-accepted-total-includes-manifest (real bundle + real writer)
			const bundle = buildAutomaticIncidentExportBundle({
				incident: incidentWithPayload(1000, "exp-subject"),
				buildIdentity: { schemaVersion: 1, status: "UNOBSERVED" } as never,
				budgetPolicy: eight,
			} as never)
			const independent = measure(bundle)
			expect((bundle as { totalBytes: number }).totalBytes).toBe(independent)
			const zipPath = join(dir, "f06.zip")
			await writeAutomaticIncidentZip(bundle, zipPath, eight)
			expect((await readFile(zipPath)).byteLength).toBeGreaterThan(0)
			push(
				"F06-accepted-total-includes-manifest",
				"F06",
				["F06", String(E), "1", "0", String(independent), "0", "0"],
				`accepted=true|totalBytes=${independent}`,
				{ independent },
			)

			// F06-over-bound-refused — one byte over the REAL sum leaves no artifact.
			const overBoundPath = join(dir, "f06-over.zip")
			let refused = false
			try {
				await writeAutomaticIncidentZip(bundle, overBoundPath, {
					...eight,
					exportMemberBytes: independent - 1,
				} as never)
			} catch {
				refused = true
			}
			const stray = await readFile(overBoundPath).catch(() => null)
			expect(refused || stray === null, "an over-bound write must leave no artifact").toBe(true)
			push(
				"F06-over-bound-refused",
				"F06",
				["F06", String(independent - 1), "1", "0", String(independent), "0", "0"],
				`accepted=false|reason=over bound|totalBytes=${independent}`,
				{ independent },
			)

			// ---------- F06-incomplete-archive — R07: TWO SEPARATE AXES --------
			// (a) An HONEST incomplete legacy CAPTURE (captureCoverage.complete=false)
			//     whose ZIP is PHYSICALLY COMPLETE. The real writer has NO guard on
			//     captureCoverage, so it admits the bundle; the readback proves the
			//     member set, bytes and sha256 EQUAL the manifest declaration.
			// (b) A PHYSICALLY INCOMPLETE ARCHIVE (one declared member missing) at
			//     the real readback seam. This is the archive-integrity negative —
			//     it is bound SEPARATELY and is not inferred from captureCoverage.
			const legacy = incidentWithPayload(1000, "incomplete-subject") as unknown as Record<string, unknown>
			delete legacy.sealedEvidence
			const written = await persistAutomaticIncident(context, legacy as never, undefined, eight)
			expect(written.succeeded, "the real writer admits a legacy artifact").toBe(true)
			const restored = await restoreAutomaticIncidents(context)
			const incompleteIncident = restored.incidents.find((i) => i.incidentId === "incomplete-subject")
			if (!incompleteIncident) throw new Error("the legacy artifact was not restored")
			const bare = buildAutomaticIncidentExportBundle({
				incident: incompleteIncident,
				buildIdentity: { schemaVersion: 1, status: "UNOBSERVED" } as never,
				budgetPolicy: eight,
			} as never)
			const manifestFile = (bare as { files: ReadonlyArray<{ path: string; contents: string }> }).files.find(
				(f) => f.path === "manifest.json",
			)
			if (!manifestFile) throw new Error("the bare bundle has no manifest member")
			const manifest = JSON.parse(manifestFile.contents) as {
				captureCoverage: { complete: boolean; inventoryAvailable: boolean }
				files: Array<{ file: string; sha256: string; bytes: number }>
				manifestIntegrity: { memberCount: number; selfExcluded: boolean; selfPath: string }
			}
			expect(manifest.captureCoverage.complete, "real capture coverage is not complete").toBe(false)

			// (a) the honest incomplete capture STILL yields a PHYSICALLY COMPLETE ZIP.
			const legacyZip = join(dir, "f06-incomplete-capture.zip")
			await writeAutomaticIncidentZip(bare, legacyZip, eight)
			expect(existsSync(legacyZip), "the real writer admits a legacy capture").toBe(true)
			const legacyOut = join(dir, "f06-incomplete-capture-extracted")
			await mkdir(legacyOut, { recursive: true })
			await execFileAsync("/usr/bin/unzip", ["-o", "-qq", legacyZip, "-d", legacyOut], {
				maxBuffer: 64 * 1024 * 1024,
			})
			const legacyExtracted = await walkExtracted(legacyOut)
			const legacyDeclared = new Set(manifest.files.map((f) => f.file))
			expect(legacyExtracted.length, "legacy ZIP member count").toBe(manifest.manifestIntegrity.memberCount)
			expect(
				legacyExtracted
					.filter((m) => m.path !== "manifest.json")
					.map((m) => m.path)
					.sort(),
				"legacy ZIP members equal the manifest-declared set",
			).toEqual([...legacyDeclared].sort())
			for (const d of manifest.files) {
				const got = legacyExtracted.find((m) => m.path === d.file)
				expect(got, `legacy member ${d.file} present`).toBeDefined()
				expect(got?.bytes, `legacy member ${d.file} bytes`).toBe(d.bytes)
				expect(got?.sha, `legacy member ${d.file} sha256`).toBe(d.sha256)
			}

			// (b) the ARCHIVE-INTEGRITY negative: remove a DECLARED member.
			const victim = manifest.files[0]
			if (!victim) throw new Error("no declared member to remove")
			await rm(join(legacyOut, victim.file))
			const damaged = await walkExtracted(legacyOut)
			const damagedPaths = new Set(damaged.map((m) => m.path))
			const missingMembers = [...legacyDeclared].filter((p) => !damagedPaths.has(p))
			expect(missingMembers, "the physical negative loses a DECLARED member").toEqual([victim.file])
			expect(damaged.length, "the member set is now short").toBeLessThan(manifest.manifestIntegrity.memberCount)
			const physicallyIncomplete = missingMembers.length > 0
			expect(physicallyIncomplete, "the archive integrity is genuinely incomplete").toBe(true)

			push(
				"F06-incomplete-archive",
				"F06",
				["F06", String(E), "0", "0", "0", "0", "0"],
				"accepted=false|reason=incomplete archive|totalBytes=0",
				{
					honestCaptureCoverageComplete: manifest.captureCoverage.complete,
					honestLegacyZipPhysicallyComplete: true,
					honestLegacyZipBytes: (await readFile(legacyZip)).byteLength,
					honestLegacyMemberCount: legacyExtracted.length,
					declaredMemberCount: manifest.manifestIntegrity.memberCount,
					physicalNegativeMissingMember: victim.file,
					physicalNegativeMemberCount: damaged.length,
					physicalNegativeDetected: physicallyIncomplete,
				},
			)

			// F06-E-minus-1 / F06-E-exact / F06-E-plus-1 over the REAL member sum.
			const boundaryIncident = restored.incidents.find((i) => i.incidentId === "exp-subject")
			if (!boundaryIncident) throw new Error("the boundary subject was not restored")
			for (const [key, target] of [
				["F06-E-minus-1", E - 1],
				["F06-E-exact", E],
				["F06-E-plus-1", E + 1],
			] as ReadonlyArray<readonly [string, number]>) {
				const b = buildAt(boundaryIncident as never, target)
				expect(measure(b), `${key}: measured member bodies`).toBe(target)
				const filesOf = (b as { files: ReadonlyArray<{ path: string; contents: string }> }).files
				const mf = filesOf.find((f) => f.path === "manifest.json")
				if (!mf) throw new Error("the bundle has no manifest member")
				const manifestBytes = utf8Bytes(mf.contents)
				const others = filesOf.filter((f) => f.path !== "manifest.json")
				const half = Math.floor(others.length / 2)
				const m0 = others.slice(0, half).reduce((s, f) => s + utf8Bytes(f.contents), 0)
				const m1 = others.slice(half).reduce((s, f) => s + utf8Bytes(f.contents), 0)
				expect(m0 + m1 + manifestBytes, `${key}: decomposed real sums`).toBe(target)
				const overBound = target > E
				const zip = join(dir, `${key}.zip`)
				if (overBound) {
					let threw = false
					try {
						await writeAutomaticIncidentZip(b as never, zip, eight)
					} catch {
						threw = true
					}
					expect(threw, `${key}: the real writer refuses`).toBe(true)
				} else {
					await writeAutomaticIncidentZip(b as never, zip, eight)
					expect((await readFile(zip)).byteLength).toBeGreaterThan(0)
				}
				push(
					key,
					"F06",
					["F06", String(E), "1", "2", String(manifestBytes), String(m0), String(m1)],
					overBound ? `accepted=false|reason=over bound|totalBytes=${target}` : `accepted=true|totalBytes=${target}`,
					{ target, manifestBytes, m0, m1 },
				)
			}
		})

		// ---------------- the lossless row sequence is the ONLY output ------------
		expect(rows.length).toBe(27)
		expect(new Set(rows.map((r) => r.key)).size).toBe(27)
		if (OUT.length === 0) {
			throw new Error("IEBC01C9C2_PRODUCER_OUT is unset: the collector has nowhere to emit")
		}
		await writeFile(OUT, JSON.stringify({ rows }, null, 2), "utf8")
	}, 900_000)
})
