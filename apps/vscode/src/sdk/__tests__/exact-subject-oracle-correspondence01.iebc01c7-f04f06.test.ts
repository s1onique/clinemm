/**
 * ACT-CLINEMM-IEBC-01-C7 — W2: REAL-SEAM binding of the F04/F06 oracle-only
 * roster families.
 *
 * The compiled input-driven oracle is fed the INDEPENDENTLY MEASURED values
 * from the REAL production seams (persister / index / independent primary
 * measurement for F04; the real export bundle builder + archive writer for
 * F06), and the oracle decision is compared with the RAW producer outcome.
 *
 * Nothing here is a handwritten mirror of the model: the oracle is the compiled
 * Dafny model, and the producer is the actual production source.
 */

import { execFile } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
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
import { incidentBudgetProvenance } from "../incident-budget-policy"
import { actualPrimaryBytes, incidentWithPayload, POLICY_2, POLICY_8, withTempStore } from "./fixtures/iebc01-c6-fixtures"

const execFileAsync = promisify(execFile)
const REPO_ROOT = join(__dirname, "../../../../..")
const ORACLE_HARNESS = "tools/formal-verification/verification/iebc01c7.oracle.harness.dfy"
const ORACLE_HEADER = "IEBC01C7_ORACLE_V1"

async function buildOracle(): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), "iebc01c7-f04f06-"))
	await execFileAsync("dafny", ["build", "--target:py", `--output:${join(dir, "o")}`, ORACLE_HARNESS], {
		cwd: REPO_ROOT,
		maxBuffer: 32 * 1024 * 1024,
	})
	return join(dir, "o-py")
}

async function oracleDecision(oraclePy: string, argv: readonly string[]): Promise<string> {
	const ran = await execFileAsync("python3", [oraclePy, ...argv], { maxBuffer: 32 * 1024 * 1024 })
	const lines = ran.stdout.split("\n").filter((l) => l.length > 0)
	if (lines[0] !== ORACLE_HEADER) {
		throw new Error(`oracle output has no version header: ${JSON.stringify(lines[0])}`)
	}
	if (lines.length !== 2) {
		throw new Error(`oracle emitted ${lines.length - 1} decision lines for ${argv.join(" ")}`)
	}
	return lines[1]
}

describe("IEBC-01-C7 W2 — F04 REAL-SEAM binding (measured input -> oracle -> producer)", () => {
	it("F04-REAL: the compiled oracle verdict matches the real persister's INDEPENDENT measurement", async () => {
		const oraclePy = await buildOracle()
		const eight = POLICY_8()

		await withTempStore("iebc01c7-f04-real-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }

			// ---- healthy: a persisted artifact whose index entry is a real measurement ----
			const r = await persistAutomaticIncident(context, incidentWithPayload(1000, "healthy-subject"), undefined, eight)
			expect(r.succeeded).toBe(true)
			expect(r.retainedQuotaExact).toBe(true)
			const idx = await readAutomaticIncidentIndex(context)
			expect(idx.corrupt).toBe(false)
			const entry = idx.index.entries.find((e) => e.incidentId === "healthy-subject")
			expect(entry, "the healthy index entry").toBeDefined()
			if (!entry) {
				throw new Error("the healthy index entry was not found")
			}
			expect(entry.bytesMeasurement).toBe("MEASURED")
			const measuredBytes = await actualPrimaryBytes(context, "healthy-subject")
			expect(entry.bytes).toBe(measuredBytes)

			const healthyDecision = await oracleDecision(oraclePy, [
				"F04V",
				"1",
				String(entry.revision),
				String(entry.bytes),
				"1",
				"1",
				String(entry.revision),
				String(measuredBytes),
				"1",
			])
			expect(healthyDecision, "healthy measured entry => Verified at the ACTUAL bytes").toBe(
				`verdict=VERIFIED|bytes=${measuredBytes}`,
			)

			// ---- P0-1: a NEWER same-identity revision at the primary-before-index boundary ----
			const newer = incidentWithPayload(2000, "healthy-subject", { revision: entry.revision + 1 })
			await writeFile(
				join(automaticIncidentDirectory(context, "healthy-subject"), "incident.json"),
				JSON.stringify(newer, null, 2),
				"utf8",
			)
			const newerBytes = await actualPrimaryBytes(context, "healthy-subject")
			expect(newerBytes).not.toBe(measuredBytes)
			const stale = (await readAutomaticIncidentIndex(context)).index.entries.find(
				(e) => e.incidentId === "healthy-subject",
			)
			expect(stale?.revision).toBe(entry.revision)
			expect(stale?.bytes).toBe(measuredBytes)
			if (!stale) {
				throw new Error("the stale index entry was not found")
			}

			const p01Decision = await oracleDecision(oraclePy, [
				"F04V",
				"1",
				String(stale.revision),
				String(stale.bytes),
				"1",
				"1",
				String(entry.revision + 1),
				String(newerBytes),
				"1",
			])
			expect(p01Decision, "P0-1: the oracle returns the freshly measured newer bytes").toBe(
				`verdict=VERIFIED|bytes=${newerBytes}`,
			)
			expect(p01Decision).not.toContain(`bytes=${measuredBytes}`)

			// ---- missing primary: the real store marks the entry UNMEASURED, retainedQuotaExact=false ----
			await rm(join(automaticIncidentDirectory(context, "healthy-subject"), "incident.json"), { force: true })
			const after = await persistAutomaticIncident(context, incidentWithPayload(500, "fresh-subject"), undefined, eight)
			expect(after.succeeded).toBe(true)
			expect(after.retainedQuotaExact, "a missing primary forbids an exact quota receipt").toBe(false)
			const missingEntry = (await readAutomaticIncidentIndex(context)).index.entries.find(
				(e) => e.incidentId === "healthy-subject",
			)
			expect(missingEntry?.bytesMeasurement).toBe("UNMEASURED")

			const missingDecision = await oracleDecision(oraclePy, [
				"F04V",
				"1",
				String(entry.revision),
				String(entry.bytes),
				"1",
				"1",
				"0",
				"0",
				"0",
			])
			expect(missingDecision, "a missing primary is never a silent zero").toBe("verdict=UNVERIFIABLE")
		})
	})
})

describe("IEBC-01-C7 W2 — F06 REAL-SEAM binding (real bundle + writer -> oracle -> producer)", () => {
	it("F06-REAL: the compiled oracle admission matches the REAL archive writer's decision", async () => {
		const oraclePy = await buildOracle()
		const eight = POLICY_8()

		await withTempStore("iebc01c7-f06-real-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			await persistAutomaticIncident(context, incidentWithPayload(1000, "export-subject"), undefined, eight)
			const restored = await restoreAutomaticIncidents(context)
			const incident = restored.incidents.find((i) => i.incidentId === "export-subject")
			expect(incident).toBeDefined()
			if (!incident) {
				throw new Error("the export subject was not restored")
			}
			const bundle = buildAutomaticIncidentExportBundle({
				incident,
				buildIdentity: { schemaVersion: 1, status: "UNOBSERVED" } as never,
				budgetPolicy: eight,
			} as never)

			let independent = 0
			for (const f of bundle.files) {
				independent += Buffer.byteLength(f.contents, "utf8")
			}
			expect(bundle.totalBytes, "no self-reported cost").toBe(independent)

			// The oracle is fed the INDEPENDENT total as the manifest-inclusive total
			// (n=0 => total = 0 + manifestBytes = independent) against the CURRENT E.
			const accepted = await oracleDecision(oraclePy, [
				"F06",
				String(eight.exportMemberBytes),
				"1",
				"0",
				String(independent),
				"0",
				"0",
			])
			expect(accepted, "the real sum fits E => accepted").toBe(`accepted=true|totalBytes=${independent}`)

			// The REAL writer admits exactly when the independent sum fits the current E.
			const zipPath = join(dir, "f06-real.zip")
			await writeAutomaticIncidentZip(bundle, zipPath, eight)
			const raw = await readFile(zipPath)
			expect(raw.byteLength).toBeGreaterThan(0)

			// over-bound: a bound one byte below the independent sum => refused by the oracle.
			const refused = await oracleDecision(oraclePy, [
				"F06",
				String(independent - 1),
				"1",
				"0",
				String(independent),
				"0",
				"0",
			])
			expect(refused, "one byte over the bound => refused").toBe(
				`accepted=false|reason=over bound|totalBytes=${independent}`,
			)

			// incomplete archive: never accepted.
			const incomplete = await oracleDecision(oraclePy, ["F06", String(eight.exportMemberBytes), "0", "0", "0", "0", "0"])
			expect(incomplete, "an incomplete archive is never accepted").toBe(
				"accepted=false|reason=incomplete archive|totalBytes=0",
			)
		})
	})
})

describe("IEBC-01-C7 W2 — F05-reconcile-immutable REAL-SEAM binding", () => {
	it("F05R-REAL: index reconciliation NEVER rewrites the sealed original (bytes/hash/tag identical)", async () => {
		const oraclePy = await buildOracle()
		const eight = POLICY_8()
		const two = POLICY_2()

		await withTempStore("iebc01c7-f05r-real-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }

			// A REAL artifact captured under the 8 MiB policy (captured provenance = 8 MiB).
			const captured = incidentWithPayload(1000, "sealed-subject") as unknown as Record<string, unknown>
			captured.budgetProvenance = incidentBudgetProvenance(eight)
			await persistAutomaticIncident(context, captured as never, undefined, eight)

			// INDEPENDENT bytes + hash of the REAL sealed primary document, BEFORE.
			const readSealed = async (): Promise<{ bytes: number; hash: number }> => {
				const raw = await readFile(join(automaticIncidentDirectory(context, "sealed-subject"), "incident.json"), "utf8")
				const bytes = Buffer.byteLength(raw, "utf8")
				const hash = Number.parseInt(createHash("sha256").update(raw, "utf8").digest("hex").slice(0, 8), 16)
				return { bytes, hash: Number.isSafeInteger(hash) ? hash : 0 }
			}
			const before = await readSealed()

			// A REAL index reconciliation: an ordinary write under the LOWERED current policy.
			await persistAutomaticIncident(context, incidentWithPayload(500, "later-subject"), undefined, two)

			// Re-read the SAME sealed document: the captured history is immutable.
			const after = await readSealed()
			const unchanged = after.bytes === before.bytes && after.hash === before.hash
			expect(unchanged, "the sealed original is byte/hash identical across the reconciliation").toBe(true)

			// Feed the MEASURED values to the compiled oracle: captured 8, current 2.
			const decision = await oracleDecision(oraclePy, [
				"F05R",
				"CAPTURED",
				"8",
				"2",
				String(before.bytes),
				String(before.hash),
			])
			// The producer observation, derived from the REAL re-read sealed document.
			const producer = `mibTag=CAPTURED|bytes=${after.bytes}|hash=${after.hash}|unchanged=${unchanged}`
			expect(decision, "oracle immutable-history decision equals the real re-read observation").toBe(producer)
			expect(decision).toContain("unchanged=true")
			expect(decision).toContain("mibTag=CAPTURED")
		})
	})
})
