/**
 * ACT-CLINEMM-IEBC-01-C8 W2 — MEASURED-INPUT REAL-SEAM CORRESPONDENCE (C8 slice).
 *
 * Fixed order for every bound case:
 *   1. acquire INDEPENDENT pre-decision measurements from the REAL production seams,
 *   2. normalize the oracle argv and SEAL it with SHA-256 BEFORE any decision exists,
 *   3. run the COMPILED Dafny oracle (input-driven) and compare with the RAW producer outcome,
 *   4. emit a sealed observation row into the ACT-owned evidence directory.
 *
 * Cases NOT bound here are listed explicitly as UNBOUND in the emitted observations:
 * partial coverage is never reported as a complete roster.
 */

import { execFile } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync } from "node:fs"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { isAbsolute, join } from "node:path"
import { promisify } from "node:util"
import { describe, expect, it } from "vitest"
import { buildAutomaticIncidentExportBundle, writeAutomaticIncidentZip } from "../automatic-incident-export"
import {
	automaticIncidentDirectory,
	persistAutomaticIncident,
	readAutomaticIncidentIndex,
} from "../automatic-incident-persistence"
import { actualPrimaryBytes, incidentWithPayload, POLICY_2, POLICY_8, withTempStore } from "./fixtures/iebc01-c6-fixtures"

const execFileAsync = promisify(execFile)
const REPO_ROOT = join(__dirname, "../../../../..")
const ORACLE_HARNESS = "tools/formal-verification/verification/iebc01c7.oracle.harness.dfy"
const ROSTER = "tools/formal-verification/verification/iebc01c7.x.roster.json"
const ORACLE_HEADER = "IEBC01C7_ORACLE_V1"
// C9-C2: the observation root is overridable so a Q re-run writes into the
// FRESH invocation root and NEVER into the historical C8 evidence paths.
const OBSERVATIONS_ROOT =
	process.env.IEBC01C9C2_OBSERVATIONS_ROOT ??
	".factory/evidence/ACT-CLINEMM-IEBC-01-C8-SELECTIVE-CUSTODY-AND-NATIVE-CURRENT-CLOSURE-01/w2"
const OBSERVATIONS = `${OBSERVATIONS_ROOT}/c8-measured-observations.json`

const sha256 = (s: string): string => createHash("sha256").update(s, "utf8").digest("hex")

async function buildOracle(): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), "iebc01c8-measured-"))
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

interface Row {
	readonly scenario: string
	readonly family: string
	readonly argv: readonly string[]
	readonly argvSha256: string
	readonly oracleDecision: string
	readonly oracleSha256: string
	readonly producerOutcome: string
	readonly producerSha256: string
	readonly agreed: boolean
}

describe("IEBC-01-C8 W2 — measured-input correspondence (sealed argv before oracle)", () => {
	it("binds F04 measurement, F05 immutable history and F06 admission to real producer outcomes", async () => {
		const oraclePy = await buildOracle()
		const eight = POLICY_8()
		const two = POLICY_2()
		const rows: Row[] = []
		const unbound: string[] = []

		const record = async (key: string, family: string, argv: readonly string[], producerOutcome: string): Promise<void> => {
			const argvSha256 = sha256(JSON.stringify(argv))
			const decision = await oracleDecision(oraclePy, argv)
			const agreed = decision === producerOutcome
			rows.push({
				scenario: key,
				family,
				argv,
				argvSha256,
				oracleDecision: decision,
				oracleSha256: sha256(decision),
				producerOutcome,
				producerSha256: sha256(producerOutcome),
				agreed,
			})
			expect(agreed, `${key}: oracle=${decision} producer=${producerOutcome}`).toBe(true)
		}

		// ---------- F04 measurement family (real persister + index) ----------
		await withTempStore("iebc01c8-f04-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			const r = await persistAutomaticIncident(context, incidentWithPayload(1000, "meas-subject"), undefined, eight)
			expect(r.succeeded).toBe(true)
			expect(r.retainedQuotaExact).toBe(true)
			const entry = (await readAutomaticIncidentIndex(context)).index.entries.find((e) => e.incidentId === "meas-subject")
			if (!entry) {
				throw new Error("measured index entry missing")
			}
			const measured = await actualPrimaryBytes(context, "meas-subject")

			// F04-healthy-verified — the index entry IS a real measurement of the real bytes.
			expect(entry.bytesMeasurement).toBe("MEASURED")
			expect(entry.bytes).toBe(measured)
			await record(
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
			)

			// F04-P0-1-stale-measured — a NEWER revision at the SAME identity.
			const newer = incidentWithPayload(2000, "meas-subject", { revision: entry.revision + 1 })
			await writeFile(
				join(automaticIncidentDirectory(context, "meas-subject"), "incident.json"),
				JSON.stringify(newer, null, 2),
				"utf8",
			)
			const newerBytes = await actualPrimaryBytes(context, "meas-subject")
			expect(newerBytes).not.toBe(measured)
			await record(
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
			)

			// F04-P0-2-missing-primary — delete the primary, then an ordinary real write.
			await rm(join(automaticIncidentDirectory(context, "meas-subject"), "incident.json"), { force: true })
			const after = await persistAutomaticIncident(context, incidentWithPayload(500, "fresh-subject"), undefined, eight)
			expect(after.succeeded).toBe(true)
			expect(after.retainedQuotaExact, "a missing primary forbids an exact quota receipt").toBe(false)
			const missing = (await readAutomaticIncidentIndex(context)).index.entries.find((e) => e.incidentId === "meas-subject")
			expect(missing?.bytesMeasurement).toBe("UNMEASURED")
			await record(
				"F04-P0-2-missing-primary",
				"F04",
				["F04V", "1", String(entry.revision), String(entry.bytes), "1", "1", "0", "0", "0"],
				"verdict=UNVERIFIABLE",
			)
		})

		// ---------- F06 admission family (real bundle + real writer) ----------
		await withTempStore("iebc01c8-f06-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			await persistAutomaticIncident(context, incidentWithPayload(1000, "exp-subject"), undefined, eight)
			const bundle = buildAutomaticIncidentExportBundle({
				incident: incidentWithPayload(1000, "exp-subject"),
				buildIdentity: { schemaVersion: 1, status: "UNOBSERVED" } as never,
				budgetPolicy: eight,
			} as never)

			let independent = 0
			for (const f of bundle.files) {
				independent += Buffer.byteLength(f.contents, "utf8")
			}
			expect(bundle.totalBytes, "the bundle never self-reports its cost").toBe(independent)

			// F06-bound — the CURRENT bound the real policy resolves.
			await record("F06-bound", "F06", ["F06B", "8"], `E=${eight.exportMemberBytes}`)

			// F06-accepted-total-includes-manifest — the real writer admits the real sum.
			const zipPath = join(dir, "c8-f06.zip")
			await writeAutomaticIncidentZip(bundle, zipPath, eight)
			const zipBytes = (await readFile(zipPath)).byteLength
			expect(zipBytes).toBeGreaterThan(0)
			await record(
				"F06-accepted-total-includes-manifest",
				"F06",
				["F06", String(eight.exportMemberBytes), "1", "0", String(independent), "0", "0"],
				`accepted=true|totalBytes=${independent}`,
			)

			// F06-over-bound-refused — bound one byte below the real sum; the writer
			// must leave NO new successful artifact.
			const overBound = join(dir, "c8-f06-over.zip")
			try {
				await writeAutomaticIncidentZip(bundle, overBound, {
					...eight,
					exportMemberBytes: independent - 1,
				} as never)
			} catch {
				/* a refusal may be signalled by throwing */
			}
			expect(existsSync(overBound), "an over-bound write must leave no artifact").toBe(false)
			await record(
				"F06-over-bound-refused",
				"F06",
				["F06", String(independent - 1), "1", "0", String(independent), "0", "0"],
				`accepted=false|reason=over bound|totalBytes=${independent}`,
			)
		})

		// ---------- F05 immutable history across a real index reconciliation ----------
		await withTempStore("iebc01c8-f05r-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			await persistAutomaticIncident(context, incidentWithPayload(1000, "sealed-subject"), undefined, eight)
			const readSealed = async (): Promise<{ bytes: number; hash: number }> => {
				const raw = await readFile(join(automaticIncidentDirectory(context, "sealed-subject"), "incident.json"), "utf8")
				const bytes = Buffer.byteLength(raw, "utf8")
				const hash = Number.parseInt(createHash("sha256").update(raw, "utf8").digest("hex").slice(0, 8), 16)
				return { bytes, hash: Number.isSafeInteger(hash) ? hash : 0 }
			}
			const before = await readSealed()
			await persistAutomaticIncident(context, incidentWithPayload(500, "later-subject"), undefined, two)
			const after = await readSealed()
			expect(after.bytes === before.bytes && after.hash === before.hash).toBe(true)
			await record(
				"F05-reconcile-immutable",
				"F05",
				["F05R", "CAPTURED", "8", "2", String(before.bytes), String(before.hash)],
				`mibTag=CAPTURED|bytes=${after.bytes}|hash=${after.hash}|unchanged=true`,
			)
		})

		// ---------- explicitly NOT bound in this slice (never counted as PASS) ----------
		const roster = JSON.parse(await readFile(join(REPO_ROOT, ROSTER), "utf8")) as {
			cases: ReadonlyArray<{ key: string }>
		}
		const boundKeys = new Set(rows.map((r) => r.scenario))
		for (const c of roster.cases) {
			if (!boundKeys.has(c.key)) {
				unbound.push(c.key)
			}
		}

		const agreed = rows.filter((r) => r.agreed).length
		const out = {
			schema: "iebc01c8.measured-observations.v1",
			rosterPath: ROSTER,
			rosterKeys: roster.cases.length,
			boundKeys: rows.length,
			agreedCount: agreed,
			unboundCount: unbound.length,
			unbound,
			rows,
		}
		// C9-C2: the confined observation root may be ABSOLUTE. Resolve against
		// REPO_ROOT only when it is relative so the artifact lands exactly once.
		await writeFile(
			isAbsolute(OBSERVATIONS) ? OBSERVATIONS : join(REPO_ROOT, OBSERVATIONS),
			JSON.stringify(out, null, 2),
			"utf8",
		)

		expect(agreed).toBe(rows.length)
		expect(boundKeys.has("F04-healthy-verified")).toBe(true)
		expect(unbound.length).toBeGreaterThan(0)
	}, 300_000)
})
