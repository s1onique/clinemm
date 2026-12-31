/**
 * ACT-CLINEMM-IEBC-01-C8 W3 — PRODUCTION ADVERSE VARIANTS P-M06a/b/c.
 *
 * Each variant is an ISOLATED scratch COPY of the canonical production module
 * (never the canonical file) with ONE targeted semantic mutation. Each runs
 * against a REAL temp store through the real receiving seam, and its false
 * exact receipt is then compared with the compiled oracle on the ACTUAL state.
 */

import { execFile } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { promisify } from "node:util"
import { describe, expect, it } from "vitest"
import {
	automaticIncidentDirectory,
	automaticIncidentsRoot,
	persistAutomaticIncident,
	readAutomaticIncidentIndex,
	restoreAutomaticIncidents,
} from "../automatic-incident-persistence"
import { actualPrimaryBytes, incidentWithPayload, POLICY_2, withTempStore } from "./fixtures/iebc01-c6-fixtures"

const execFileAsync = promisify(execFile)
const REPO_ROOT = join(__dirname, "../../../../..")
const W3 = ".factory/evidence/ACT-CLINEMM-IEBC-01-C8-SELECTIVE-CUSTODY-AND-NATIVE-CURRENT-CLOSURE-01/w3"
const ORACLE_HARNESS = "tools/formal-verification/verification/iebc01c7.oracle.harness.dfy"
const ORACLE_HEADER = "IEBC01C7_ORACLE_V1"

const sha256 = (s: string): string => createHash("sha256").update(s, "utf8").digest("hex")

async function buildOracle(): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), "iebc01c8-adverse-"))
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
		throw new Error(`oracle emitted ${lines.length - 1} decision lines`)
	}
	return lines[1]
}

interface MutantModule {
	persistAutomaticIncident: typeof persistAutomaticIncident
	readAutomaticIncidentIndex: typeof readAutomaticIncidentIndex
	restoreAutomaticIncidents: typeof restoreAutomaticIncidents
}

async function loadMutant(id: string): Promise<{ module: MutantModule; sha256: string; path: string }> {
	const path = `${W3}/scratch/${id}/automatic-incident-persistence.ts`
	const module = (await import(join(REPO_ROOT, path))) as MutantModule
	const text = await readFile(join(REPO_ROOT, path), "utf8")
	return { module, sha256: sha256(text), path }
}

/** F04E argv for a single-entry state. */
function f04e(
	count: number,
	aggregate: number,
	inventoryKnown: boolean,
	entry: { id: number; rev: number; bytes: number; measured: boolean },
	doc: { id: number; rev: number; bytes: number; present: boolean },
): string[] {
	return [
		"F04E",
		String(count),
		String(aggregate),
		inventoryKnown ? "1" : "0",
		"1",
		"1",
		String(entry.id),
		String(entry.rev),
		String(entry.bytes),
		entry.measured ? "1" : "0",
		"0",
		"0",
		"0",
		"0",
		String(doc.id),
		String(doc.rev),
		String(doc.bytes),
		doc.present ? "1" : "0",
		"0",
		"0",
		"0",
		"0",
	]
}

// The executable seam types `retainedQuotaExact` as OPTIONAL. A missing value
// is NOT evidence of `false` — it renders its own marker so no unwitnessed
// state is silently normalised into a boolean observation.
const present = (v: boolean | undefined): string => (v === undefined ? "undefined" : v ? "true" : "false")

describe("IEBC-01-C8 W3 — production adverse variants P-M06a/b/c (isolated scratch copies)", () => {
	it("each adverse mutant produces a false exact receipt that the compiled oracle rejects", async () => {
		const oraclePy = await buildOracle()
		const two = POLICY_2()
		const rows: Array<Record<string, unknown>> = []

		// ---------- P-M06a: trust a cached stale MEASURED value ----------
		{
			const m = await loadMutant("p-m06a")
			await withTempStore("iebc01c8-pm06a-", async (dir) => {
				const context = { globalStorageUri: { fsPath: dir } }
				const first = await m.module.persistAutomaticIncident(
					context,
					incidentWithPayload(1000, "stale-a"),
					undefined,
					two,
				)
				expect(first.succeeded).toBe(true)
				const idx0 = await m.module.readAutomaticIncidentIndex(context)
				const e0 = idx0.index.entries.find((e) => e.incidentId === "stale-a")
				if (!e0) throw new Error("stale-a entry missing")
				// a REAL newer, much larger revision written at the artifact-before-index boundary
				const big = incidentWithPayload(13_000_000, "stale-a", { revision: e0.revision + 1 })
				await writeFile(
					join(automaticIncidentDirectory(context, "stale-a"), "incident.json"),
					JSON.stringify(big, null, 2),
					"utf8",
				)
				const actual = await actualPrimaryBytes(context, "stale-a")
				expect(actual).toBeGreaterThan(two.aggregateRetainedBytes)
				// an ordinary real write re-measures; the MUTANT trusts the cached stale value
				const second = await m.module.persistAutomaticIncident(
					context,
					incidentWithPayload(300, "fresh-a"),
					undefined,
					two,
				)
				expect(second.succeeded).toBe(true)
				expect(second.retainedQuotaExact, "the mutant claims an EXACT receipt").toBe(true)
				expect(second.retainedIncidentIds).toContain("stale-a")
				const argv = f04e(
					two.retainedIncidentCount,
					two.aggregateRetainedBytes,
					true,
					{ id: 1, rev: e0.revision, bytes: e0.bytes, measured: true },
					{ id: 1, rev: e0.revision + 1, bytes: actual, present: true },
				)
				const decision = await oracleDecision(oraclePy, argv)
				expect(decision, "the oracle REJECTS the false exact receipt").toBe(
					`inventoryKnown=true|evictionSucceeded=true|entries=1|verifiedSum=${actual}|exact=false`,
				)
				rows.push({
					variant: "P-M06a",
					mutant: m.path,
					mutantSha256: m.sha256,
					mutantClaim: `retainedQuotaExact=${present(second.retainedQuotaExact)} retainedIds=${JSON.stringify(second.retainedIncidentIds)}`,
					actualPrimaryBytes: actual,
					aggregateRetainedBytes: two.aggregateRetainedBytes,
					oracleArgvSha256: sha256(JSON.stringify(argv)),
					oracleDecision: decision,
					rejected: decision.endsWith("exact=false"),
				})
			})
		}

		// ---------- P-M06b: a MISSING previously measured primary accepted -----
		{
			const m = await loadMutant("p-m06b")
			await withTempStore("iebc01c8-pm06b-", async (dir) => {
				const context = { globalStorageUri: { fsPath: dir } }
				const first = await m.module.persistAutomaticIncident(
					context,
					incidentWithPayload(1000, "missing-b"),
					undefined,
					two,
				)
				expect(first.succeeded).toBe(true)
				const idx0 = await m.module.readAutomaticIncidentIndex(context)
				const e0 = idx0.index.entries.find((e) => e.incidentId === "missing-b")
				if (!e0) throw new Error("missing-b entry missing")
				await rm(join(automaticIncidentDirectory(context, "missing-b"), "incident.json"), { force: true })
				const second = await m.module.persistAutomaticIncident(
					context,
					incidentWithPayload(300, "fresh-b"),
					undefined,
					two,
				)
				expect(second.succeeded).toBe(true)
				expect(second.retainedQuotaExact, "the mutant accepts a MISSING primary as exact").toBe(true)
				const argv = f04e(
					two.retainedIncidentCount,
					two.aggregateRetainedBytes,
					true,
					{ id: 1, rev: e0.revision, bytes: e0.bytes, measured: true },
					{ id: 1, rev: 0, bytes: 0, present: false },
				)
				const decision = await oracleDecision(oraclePy, argv)
				expect(decision, "the oracle REJECTS the fabricated proof").toBe(
					"inventoryKnown=true|evictionSucceeded=true|entries=1|verifiedSum=0|exact=false",
				)
				rows.push({
					variant: "P-M06b",
					mutant: m.path,
					mutantSha256: m.sha256,
					mutantClaim: `retainedQuotaExact=${present(second.retainedQuotaExact)} qualification=${second.inventoryQualification}`,
					actualPrimaryBytes: null,
					aggregateRetainedBytes: two.aggregateRetainedBytes,
					oracleArgvSha256: sha256(JSON.stringify(argv)),
					oracleDecision: decision,
					rejected: decision.endsWith("exact=false"),
				})
			})
		}

		// ---------- P-M06c: UNKNOWN roster forgotten after a corrupt index -----
		{
			const m = await loadMutant("p-m06c")
			await withTempStore("iebc01c8-pm06c-", async (dir) => {
				const context = { globalStorageUri: { fsPath: dir } }
				const first = await m.module.persistAutomaticIncident(
					context,
					incidentWithPayload(1000, "kept-c"),
					undefined,
					two,
				)
				expect(first.succeeded).toBe(true)
				await writeFile(join(automaticIncidentsRoot(context), "index.json"), "{ this is not json", "utf8")
				const second = await m.module.persistAutomaticIncident(
					context,
					incidentWithPayload(300, "claimed-c"),
					undefined,
					two,
				)
				expect(second.succeeded).toBe(true)
				expect(second.inventoryQualification, "the mutant claims COMPLETE over a partial roster").toBe("COMPLETE")
				expect(second.retainedQuotaExact).toBe(true)
				const restored = await m.module.restoreAutomaticIncidents(context)
				const seen = restored.incidents.map((i) => i.incidentId)
				expect(seen, "the old artifact survives the corrupt rewrite").toContain("kept-c")
				expect(second.retainedIncidentIds, "the roster lost the old artifact").not.toContain("kept-c")
				const idx2 = await m.module.readAutomaticIncidentIndex(context)
				const e2 = idx2.index.entries.find((e) => e.incidentId === "claimed-c")
				if (!e2) throw new Error("claimed-c entry missing")
				const actual2 = await actualPrimaryBytes(context, "claimed-c")
				const argv = f04e(
					two.retainedIncidentCount,
					two.aggregateRetainedBytes,
					false,
					{ id: 2, rev: e2.revision, bytes: e2.bytes, measured: true },
					{ id: 2, rev: e2.revision, bytes: actual2, present: true },
				)
				const decision = await oracleDecision(oraclePy, argv)
				expect(decision, "the oracle REFUSES completeness over an UNKNOWN roster").toBe(
					`inventoryKnown=false|evictionSucceeded=true|entries=1|verifiedSum=${actual2}|exact=false`,
				)
				rows.push({
					variant: "P-M06c",
					mutant: m.path,
					mutantSha256: m.sha256,
					mutantClaim: `qualification=${second.inventoryQualification} retainedQuotaExact=${present(second.retainedQuotaExact)} roster=${JSON.stringify(second.retainedIncidentIds)}`,
					restoredIncidentIds: seen,
					oracleArgvSha256: sha256(JSON.stringify(argv)),
					oracleDecision: decision,
					rejected: decision.endsWith("exact=false"),
				})
			})
		}

		const lines: string[] = [
			"ACT-CLINEMM-IEBC-01-C8 W3 — PRODUCTION ADVERSE VARIANTS P-M06a / P-M06b / P-M06c",
			"isolated_scratch_copies=yes canonical_source_untouched=yes",
			`variants=${rows.length}`,
		]
		for (const r of rows) {
			lines.push(
				`variant=${String(r.variant)}`,
				`  mutant_module=${String(r.mutant)}`,
				`  mutant_sha256=${String(r.mutantSha256)}`,
				`  mutant_claim=${String(r.mutantClaim)}`,
				`  oracle_argv_sha256=${String(r.oracleArgvSha256)}`,
				`  oracle_decision=${String(r.oracleDecision)}`,
				`  rejected=${String(r.rejected)}`,
			)
		}
		lines.push(
			`rejected_all=${String(rows.every((r) => r.rejected === true))}`,
			`aggregate_retained_bytes=${two.aggregateRetainedBytes}`,
		)
		await writeFile(
			join(REPO_ROOT, `${W3}/adverse-observations.json`),
			`${JSON.stringify({ schema: "iebc01c8.adverse-observations.v1", rows }, null, 2)}\n`,
			"utf8",
		)
		await writeFile(join(REPO_ROOT, `${W3}/adverse.receipt.txt`), `${lines.join("\n")}\n`, "utf8")
		expect(rows.length).toBe(3)
		expect(rows.every((r) => r.rejected === true)).toBe(true)
	}, 900_000)
})
