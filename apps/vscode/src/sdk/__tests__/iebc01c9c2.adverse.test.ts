/**
 * ACT-CLINEMM-IEBC-01-C9-C2 — REGENERATED production adverse variants P-M06a/b/c.
 *
 * R06: the three adverse variants are REGENERATED from the EXACT CURRENT
 * canonical production module bytes on every run, into a FRESH CONFINED scratch
 * directory (never the historical C8 evidence paths, never the canonical file),
 * with ONE targeted semantic mutation each. Each mutant module is actually
 * IMPORTED and executed against a real temp store; its false exact receipt is
 * compared with the compiled oracle on the ACTUAL measured state and must be
 * REJECTED. The canonical source sha256 is measured BEFORE and AFTER.
 *
 * Per-variant receipts are emitted as a LOSSLESS RAW SEQUENCE (a JSON array)
 * into the path named by `IEBC01C9C2_ADVERSE_OUT`.
 */
import { execFile } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync } from "node:fs"
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, relative } from "node:path"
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
const SDK_DIR = join(REPO_ROOT, "apps/vscode/src/sdk")
const CANONICAL = join(SDK_DIR, "automatic-incident-persistence.ts")
const ORACLE_HARNESS = "tools/formal-verification/verification/iebc01c7.oracle.harness.dfy"
const ORACLE_HEADER = "IEBC01C7_ORACLE_V1"

const OUT = process.env.IEBC01C9C2_ADVERSE_OUT ?? ""
const SCRATCH_ROOT = process.env.IEBC01C9C2_ADVERSE_SCRATCH ?? ""

const sha256 = (s: string): string => createHash("sha256").update(s, "utf8").digest("hex")

/** Rewrite the mutant's relative sibling imports to the CANONICAL siblings. */
function rewriteImports(source: string, scratchDirReal: string, sdkDirReal: string): string {
	const rel = relative(scratchDirReal, sdkDirReal).replaceAll("\\", "/")
	const prefix = rel.startsWith(".") ? rel : `./${rel}`
	return source.replace(/from "\.\/([^"]+)"/g, (_m, p: string) => `from "${prefix}/${p}"`)
}

interface MutantSpec {
	readonly id: string
	readonly variant: string
	readonly corruption: string
	readonly from: string
	readonly to: string
}

const SPECS: readonly MutantSpec[] = [
	{
		id: "p-m06a",
		variant: "P-M06a",
		corruption: "stale-cached-measured-trusted",
		from: "\tfor (const entry of carried) {\n\t\tconst measured = await measureRetainedPrimaryDocumentBytes(context, entry)",
		to: '\tfor (const entry of carried) {\n\t\tconst measured =\n\t\t\tentry.bytesMeasurement === "MEASURED"\n\t\t\t\t? { bytes: entry.bytes, revision: entry.revision }\n\t\t\t\t: await measureRetainedPrimaryDocumentBytes(context, entry)',
	},
	{
		id: "p-m06b",
		variant: "P-M06b",
		corruption: "missing-primary-accepted-as-exact",
		from: '\t\tif (measured === undefined) {\n\t\t\tallRetainedMeasured = false\n\t\t\treconciled.push({ ...entry, bytesMeasurement: "UNMEASURED" })\n\t\t\tcontinue\n\t\t}',
		to: '\t\tif (measured === undefined) {\n\t\t\treconciled.push({ ...entry, bytesMeasurement: "MEASURED" })\n\t\t\tcontinue\n\t\t}',
	},
	{
		id: "p-m06c",
		variant: "P-M06c",
		corruption: "unknown-inventory-forgotten-across-write",
		from: "\tconst inventoryComplete = indexRosterTrusted && allRetainedMeasured && !evictionFailed && rosterMatchesStore",
		to: "\tconst inventoryComplete = true",
	},
]

interface MutantModule {
	persistAutomaticIncident: typeof persistAutomaticIncident
	readAutomaticIncidentIndex: typeof readAutomaticIncidentIndex
	restoreAutomaticIncidents: typeof restoreAutomaticIncidents
}

async function buildOracle(): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), "iebc01c9c2-adverse-"))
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
	return lines[1]!
}

/** STRICT F04E decision parser: an accepted exact receipt is NEVER inferred. */
function parseF04EDecision(decision: string): {
	readonly inventoryKnown: boolean
	readonly evictionSucceeded: boolean
	readonly entries: number
	readonly verifiedSum: number
	readonly exact: boolean
} {
	const m =
		/^inventoryKnown=(true|false)\|evictionSucceeded=(true|false)\|entries=(\d+)\|verifiedSum=(\d+)\|exact=(true|false)$/.exec(
			decision,
		)
	if (!m) throw new Error(`unparseable F04E decision: ${decision}`)
	return {
		inventoryKnown: m[1] === "true",
		evictionSucceeded: m[2] === "true",
		entries: Number(m[3]),
		verifiedSum: Number(m[4]),
		exact: m[5] === "true",
	}
}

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

const present = (v: boolean | undefined): string => (v === undefined ? "undefined" : v ? "true" : "false")

interface VariantRow {
	readonly variant: string
	readonly corruption: string
	readonly canonicalShaBefore: string
	readonly canonicalShaAfter: string
	readonly canonicalUnchanged: boolean
	readonly mutantModule: string
	readonly mutantSha256: string
	readonly mutationFrom: string
	readonly mutationTo: string
	readonly anchorHits: number
	readonly mutantClaim: string
	readonly oracleArgv: readonly string[]
	readonly oracleArgvSha256: string
	readonly oracleDecision: string
	readonly rejected: boolean
	readonly measured: Record<string, unknown>
}

describe("IEBC01_C9_C2 R06 — regenerated production adverse variants P-M06a/b/c", () => {
	it("regenerates each variant from CURRENT production bytes into a fresh confined scratch dir and rejects every false exact receipt", async () => {
		if (OUT.length === 0) {
			throw new Error("IEBC01C9C2_ADVERSE_OUT is unset: the adverse witness has nowhere to emit")
		}
		if (SCRATCH_ROOT.length === 0) {
			throw new Error("IEBC01C9C2_ADVERSE_SCRATCH is unset: the scratch root must be confined")
		}
		// FRESH confined scratch: clear anything stale, then recreate.
		await rm(SCRATCH_ROOT, { recursive: true, force: true })
		await mkdir(SCRATCH_ROOT, { recursive: true })

		const canonBefore = await readFile(CANONICAL, "utf8")
		const canonShaBefore = sha256(canonBefore)
		const oraclePy = await buildOracle()
		const two = POLICY_2()
		const rows: VariantRow[] = []

		const prepare = async (
			spec: MutantSpec,
		): Promise<{ module: MutantModule; path: string; sha: string; anchorHits: number }> => {
			const hits = canonBefore.split(spec.from).length - 1
			if (hits !== 1) {
				throw new Error(`${spec.variant}: mutation anchor occurs ${hits} times (expected exactly 1)`)
			}
			const dir = join(SCRATCH_ROOT, spec.id)
			await mkdir(dir, { recursive: true })
			// REAL paths: a scratch root under a symlinked tmp must still resolve.
			const dirReal = await realpath(dir)
			const sdkReal = await realpath(SDK_DIR)
			const mutated = rewriteImports(canonBefore.replace(spec.from, spec.to), dirReal, sdkReal)
			const outPath = join(dir, "automatic-incident-persistence.ts")
			await writeFile(outPath, mutated, "utf8")
			expect(existsSync(outPath)).toBe(true)
			const module = (await import(outPath)) as MutantModule
			return { module, path: outPath, sha: sha256(mutated), anchorHits: hits }
		}

		const push = (
			spec: MutantSpec,
			prepared: { path: string; sha: string; anchorHits: number },
			claim: string,
			argv: readonly string[],
			decision: string,
			measured: Record<string, unknown>,
		): void => {
			rows.push({
				variant: spec.variant,
				corruption: spec.corruption,
				canonicalShaBefore: canonShaBefore,
				canonicalShaAfter: "",
				canonicalUnchanged: false,
				mutantModule: prepared.path,
				mutantSha256: prepared.sha,
				mutationFrom: spec.from,
				mutationTo: spec.to,
				anchorHits: prepared.anchorHits,
				mutantClaim: claim,
				oracleArgv: argv,
				oracleArgvSha256: sha256(JSON.stringify(argv)),
				oracleDecision: decision,
				rejected: true,
				measured,
			})
		}

		// ---------- P-M06a: trust a cached stale MEASURED value ----------
		{
			const spec = SPECS.find((s) => s.id === "p-m06a")!
			const prepared = await prepare(spec)
			await withTempStore("iebc01c9c2-pm06a-", async (dir) => {
				const context = { globalStorageUri: { fsPath: dir } }
				const first = await prepared.module.persistAutomaticIncident(
					context,
					incidentWithPayload(1000, "stale-a"),
					undefined,
					two,
				)
				expect(first.succeeded).toBe(true)
				const idx0 = await prepared.module.readAutomaticIncidentIndex(context)
				const e0 = idx0.index.entries.find((e) => e.incidentId === "stale-a")
				if (!e0) throw new Error("stale-a entry missing")
				const big = incidentWithPayload(13_000_000, "stale-a", { revision: e0.revision + 1 })
				await writeFile(
					join(automaticIncidentDirectory(context, "stale-a"), "incident.json"),
					JSON.stringify(big, null, 2),
					"utf8",
				)
				const actual = await actualPrimaryBytes(context, "stale-a")
				expect(actual).toBeGreaterThan(two.aggregateRetainedBytes)
				const second = await prepared.module.persistAutomaticIncident(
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
				const parsed = parseF04EDecision(decision)
				expect(decision, "the oracle REJECTS the false exact receipt").toBe(
					`inventoryKnown=true|evictionSucceeded=true|entries=1|verifiedSum=${actual}|exact=false`,
				)
				expect(parsed.exact, "the false receipt is rejected").toBe(false)
				push(
					spec,
					prepared,
					`retainedQuotaExact=${present(second.retainedQuotaExact)} retainedIds=${JSON.stringify(second.retainedIncidentIds)}`,
					argv,
					decision,
					{
						actualPrimaryBytes: actual,
						aggregateRetainedBytes: two.aggregateRetainedBytes,
						recomputedExact: parsed.exact,
					},
				)
			})
		}

		// ---------- P-M06b: a MISSING previously measured primary accepted -----
		{
			const spec = SPECS.find((s) => s.id === "p-m06b")!
			const prepared = await prepare(spec)
			await withTempStore("iebc01c9c2-pm06b-", async (dir) => {
				const context = { globalStorageUri: { fsPath: dir } }
				const first = await prepared.module.persistAutomaticIncident(
					context,
					incidentWithPayload(1000, "missing-b"),
					undefined,
					two,
				)
				expect(first.succeeded).toBe(true)
				const idx0 = await prepared.module.readAutomaticIncidentIndex(context)
				const e0 = idx0.index.entries.find((e) => e.incidentId === "missing-b")
				if (!e0) throw new Error("missing-b entry missing")
				await rm(join(automaticIncidentDirectory(context, "missing-b"), "incident.json"), {
					force: true,
				})
				const second = await prepared.module.persistAutomaticIncident(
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
				const parsed = parseF04EDecision(decision)
				expect(decision, "the oracle REJECTS the fabricated proof").toBe(
					"inventoryKnown=true|evictionSucceeded=true|entries=1|verifiedSum=0|exact=false",
				)
				expect(parsed.exact).toBe(false)
				push(
					spec,
					prepared,
					`retainedQuotaExact=${present(second.retainedQuotaExact)} qualification=${second.inventoryQualification}`,
					argv,
					decision,
					{
						actualPrimaryBytes: null,
						aggregateRetainedBytes: two.aggregateRetainedBytes,
						recomputedExact: parsed.exact,
					},
				)
			})
		}

		// ---------- P-M06c: UNKNOWN roster forgotten after a corrupt index -----
		{
			const spec = SPECS.find((s) => s.id === "p-m06c")!
			const prepared = await prepare(spec)
			await withTempStore("iebc01c9c2-pm06c-", async (dir) => {
				const context = { globalStorageUri: { fsPath: dir } }
				const first = await prepared.module.persistAutomaticIncident(
					context,
					incidentWithPayload(1000, "kept-c"),
					undefined,
					two,
				)
				expect(first.succeeded).toBe(true)
				await writeFile(join(automaticIncidentsRoot(context), "index.json"), "{ this is not json", "utf8")
				const second = await prepared.module.persistAutomaticIncident(
					context,
					incidentWithPayload(300, "claimed-c"),
					undefined,
					two,
				)
				expect(second.succeeded).toBe(true)
				expect(second.inventoryQualification, "the mutant claims COMPLETE over a partial roster").toBe("COMPLETE")
				expect(second.retainedQuotaExact).toBe(true)
				const restored = await prepared.module.restoreAutomaticIncidents(context)
				const seen = restored.incidents.map((i) => i.incidentId)
				expect(seen, "the old artifact survives the corrupt rewrite").toContain("kept-c")
				expect(second.retainedIncidentIds, "the roster lost the old artifact").not.toContain("kept-c")
				const idx2 = await prepared.module.readAutomaticIncidentIndex(context)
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
				const parsed = parseF04EDecision(decision)
				expect(decision, "the oracle REFUSES completeness over an UNKNOWN roster").toBe(
					`inventoryKnown=false|evictionSucceeded=true|entries=1|verifiedSum=${actual2}|exact=false`,
				)
				expect(parsed.inventoryKnown, "the recomputed inventory is NOT known").toBe(false)
				expect(parsed.exact).toBe(false)
				push(
					spec,
					prepared,
					`qualification=${second.inventoryQualification} retainedQuotaExact=${present(second.retainedQuotaExact)} roster=${JSON.stringify(second.retainedIncidentIds)}`,
					argv,
					decision,
					{
						actualPrimaryBytes: actual2,
						aggregateRetainedBytes: two.aggregateRetainedBytes,
						restoredIncidentIds: seen,
						recomputedExact: parsed.exact,
						recomputedInventoryKnown: parsed.inventoryKnown,
					},
				)
			})
		}

		// The canonical source is measured AGAIN after all three variants ran.
		const canonAfter = await readFile(CANONICAL, "utf8")
		const canonShaAfter = sha256(canonAfter)
		expect(canonShaAfter, "the canonical production module is unchanged").toBe(canonShaBefore)
		const finalRows = rows.map((r) => ({
			...r,
			canonicalShaAfter: canonShaAfter,
			canonicalUnchanged: canonShaAfter === canonShaBefore,
		}))

		expect(finalRows.length).toBe(3)
		expect(new Set(finalRows.map((r) => r.variant)).size).toBe(3)
		expect(finalRows.every((r) => r.rejected)).toBe(true)
		expect(finalRows.every((r) => r.canonicalUnchanged)).toBe(true)

		await writeFile(
			OUT,
			JSON.stringify(
				{
					rows: finalRows,
					canonicalSha256: canonShaBefore,
					canonicalUnchanged: canonShaAfter === canonShaBefore,
					scratchRoot: SCRATCH_ROOT,
				},
				null,
				2,
			),
			"utf8",
		)
	}, 1_200_000)
})
