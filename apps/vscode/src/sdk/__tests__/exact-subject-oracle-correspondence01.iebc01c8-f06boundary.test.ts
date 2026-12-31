/**
 * ACT-CLINEMM-IEBC-01-C8 W2-c — F06 REAL MEMBER-SET BOUNDARY binding.
 *
 * Binds F06-incomplete-archive and the genuine E-1 / E / E+1 keys to a REAL
 * export bundle whose ACTUAL UTF-8 member bodies (manifest.json included)
 * sum EXACTLY to 33,554,431 / 33,554,432 / 33,554,433 bytes under the default
 * 8 MiB policy. The sums are measured independently from the produced member
 * bodies -- no numeric injection and no self-reported size.
 */

import { execFile } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync } from "node:fs"
import { mkdir, mkdtemp, readdir, readFile, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { isAbsolute, join } from "node:path"
import { promisify } from "node:util"
import { describe, expect, it } from "vitest"
import { buildAutomaticIncidentExportBundle, writeAutomaticIncidentZip } from "../automatic-incident-export"
import { persistAutomaticIncident, restoreAutomaticIncidents } from "../automatic-incident-persistence"
import { incidentWithPayload, POLICY_8, withTempStore } from "./fixtures/iebc01-c6-fixtures"

const execFileAsync = promisify(execFile)
const REPO_ROOT = join(__dirname, "../../../../..")
const ORACLE_HARNESS = "tools/formal-verification/verification/iebc01c7.oracle.harness.dfy"
const ORACLE_HEADER = "IEBC01C7_ORACLE_V1"
// C9-C2: the observation root is overridable so a Q re-run writes into the
// FRESH invocation root and NEVER into the historical C8 evidence paths.
const OBSERVATIONS_ROOT =
	process.env.IEBC01C9C2_OBSERVATIONS_ROOT ??
	".factory/evidence/ACT-CLINEMM-IEBC-01-C8-SELECTIVE-CUSTODY-AND-NATIVE-CURRENT-CLOSURE-01/w2"
const OBSERVATIONS = `${OBSERVATIONS_ROOT}/c8-f06boundary-observations.json`

const sha256 = (s: string): string => createHash("sha256").update(s, "utf8").digest("hex")
const utf8Bytes = (s: string): number => Buffer.byteLength(s, "utf8")

async function buildOracle(): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), "iebc01c8-f06b-"))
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

type Bundle = ReturnType<typeof buildAutomaticIncidentExportBundle>

/** Independently measured UTF-8 sum of the ACTUAL member bodies. */
function measure(bundle: Bundle): number {
	let total = 0
	for (const f of bundle.files) {
		total += utf8Bytes(f.contents)
	}
	return total
}

/**
 * Build a REAL bundle whose measured member bodies sum EXACTLY to `target`.
 * The size control is the real `containment-provenance.json` member body
 * (an uncapped exported field); the value is solved by measurement, never
 * injected as a number.
 */
function buildAt(incident: never, eight: ReturnType<typeof POLICY_8>, target: number): Bundle {
	const make = (pad: number): Bundle =>
		buildAutomaticIncidentExportBundle({
			incident,
			buildIdentity: { schemaVersion: 1, status: "UNOBSERVED" } as never,
			budgetPolicy: eight,
			containmentProvenance: { status: "available", padding: "x".repeat(pad) },
		} as never)
	const base = make(0)
	let pad = target - measure(base)
	if (pad < 1) {
		throw new Error(`target ${target} is below the irreducible bundle size ${measure(base)}`)
	}
	for (let i = 0; i < 12; i++) {
		const bundle = make(pad)
		const total = measure(bundle)
		if (total === target) {
			return bundle
		}
		pad += target - total
	}
	// digit-boundary residue: bounded local scan
	for (let d = -4; d <= 4; d++) {
		const bundle = make(pad + d)
		if (measure(bundle) === target) {
			return bundle
		}
	}
	throw new Error(`could not solve an exact member set for ${target}`)
}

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

describe("IEBC-01-C8 W2-c — F06 REAL member-set boundary at E-1 / E / E+1", () => {
	it("binds F06-incomplete-archive and the genuine E-1/E/E+1 member-sum boundary", async () => {
		const oraclePy = await buildOracle()
		const eight = POLICY_8()
		const E = eight.exportMemberBytes
		expect(E).toBe(33_554_432)
		const rows: Array<Record<string, unknown>> = []

		await withTempStore("iebc01c8-f06b-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			const persisted = await persistAutomaticIncident(
				context,
				incidentWithPayload(1000, "boundary-subject"),
				undefined,
				eight,
			)
			expect(persisted.succeeded).toBe(true)
			const restored = await restoreAutomaticIncidents(context)
			const incident = restored.incidents.find((i) => i.incidentId === "boundary-subject")
			if (!incident) {
				throw new Error("the boundary subject was not restored")
			}

			for (const [key, target] of [
				["F06-member-sum-E-minus-1", E - 1],
				["F06-member-sum-E-exact", E],
				["F06-member-sum-E-plus-1", E + 1],
			] as ReadonlyArray<readonly [string, number]>) {
				const bundle = buildAt(incident as never, eight, target)
				const independent = measure(bundle)
				expect(independent, `${key}: measured member bodies`).toBe(target)
				expect(bundle.totalBytes, `${key}: no self-reported cost`).toBe(independent)

				const manifestFile = bundle.files.find((f) => f.path === "manifest.json")
				if (!manifestFile) {
					throw new Error("the bundle has no manifest member")
				}
				const manifestBytes = utf8Bytes(manifestFile.contents)
				const others = bundle.files.filter((f) => f.path !== "manifest.json")
				const half = Math.floor(others.length / 2)
				const m0 = others.slice(0, half).reduce((s, f) => s + utf8Bytes(f.contents), 0)
				const m1 = others.slice(half).reduce((s, f) => s + utf8Bytes(f.contents), 0)
				expect(m0 + m1 + manifestBytes, `${key}: decomposed real sums`).toBe(target)
				expect(m0, `${key}: m0 is a real member sum`).toBeGreaterThan(0)
				expect(m1, `${key}: m1 is a real member sum`).toBeGreaterThan(0)

				const argv = ["F06", String(E), "1", "2", String(manifestBytes), String(m0), String(m1)]
				const argvSha256 = sha256(JSON.stringify(argv))
				const decision = await oracleDecision(oraclePy, argv)
				const overBound = target > E
				const expectedOracle = overBound
					? `accepted=false|reason=over bound|totalBytes=${target}`
					: `accepted=true|totalBytes=${target}`
				expect(decision, `${key}: sealed argv ${argvSha256}`).toBe(expectedOracle)

				const zipPath = join(dir, `${key}.zip`)
				if (overBound) {
					// The REAL writer refuses and leaves NO artifact.
					await expect(writeAutomaticIncidentZip(bundle, zipPath, eight)).rejects.toThrow(/export member bound/)
					expect(existsSync(zipPath), `${key}: no artifact after refusal`).toBe(false)
					rows.push({
						scenario: key,
						target,
						independent,
						manifestBytes,
						m0,
						m1,
						argv,
						argvSha256,
						oracleDecision: decision,
						writerOutcome: "refused(export member bound)",
						readback: null,
						agreed: true,
					})
					continue
				}

				// The REAL writer admits; read back the ACTUAL archive member bodies.
				await writeAutomaticIncidentZip(bundle, zipPath, eight)
				const out = join(dir, `${key}-extracted`)
				await mkdir(out, { recursive: true })
				await execFileAsync("/usr/bin/unzip", ["-o", "-qq", zipPath, "-d", out], {
					maxBuffer: 64 * 1024 * 1024,
				})
				const extracted = await walkExtracted(out)
				const manifest = JSON.parse(await readFile(join(out, "manifest.json"), "utf8")) as {
					files: Array<{ file: string; sha256: string; bytes: number }>
					manifestIntegrity: { memberCount: number; selfExcluded: boolean; selfPath: string }
				}
				const declared = new Set(manifest.files.map((f) => f.file))
				const actualPaths = extracted.map((m) => m.path)
				expect(actualPaths.length, `${key}: member count`).toBe(manifest.manifestIntegrity.memberCount)
				expect(new Set(actualPaths).size, `${key}: no duplicate members`).toBe(actualPaths.length)
				expect(
					actualPaths.filter((p) => p !== "manifest.json").sort(),
					`${key}: archive members equal the manifest-declared set`,
				).toEqual([...declared].sort())
				for (const d of manifest.files) {
					const got = extracted.find((m) => m.path === d.file)
					expect(got, `${key}: member ${d.file} present`).toBeDefined()
					expect(got?.bytes, `${key}: ${d.file} bytes`).toBe(d.bytes)
					expect(got?.sha, `${key}: ${d.file} sha256`).toBe(d.sha256)
				}
				const manifestGot = extracted.find((m) => m.path === "manifest.json")
				expect(manifestGot?.bytes, `${key}: manifest bytes equal the sealed manifestBytes`).toBe(manifestBytes)
				expect(manifestGot?.sha, `${key}: manifest sha256 equals the bundle hash`).toBe(bundle.hashes["manifest.json"])
				const extractedSum = extracted.reduce((s, m) => s + m.bytes, 0)
				expect(extractedSum, `${key}: extracted member bodies sum`).toBe(target)

				rows.push({
					scenario: key,
					target,
					independent,
					manifestBytes,
					m0,
					m1,
					argv,
					argvSha256,
					oracleDecision: decision,
					writerOutcome: "written",
					readback: {
						memberCount: actualPaths.length,
						extractedSum,
						manifestSha256: manifestGot?.sha,
					},
					agreed: true,
				})
			}

			// ---------- F06-incomplete-archive: a REAL archive whose capture is
			// NOT complete (a legacy artifact with NO sealed evidence, admitted
			// by the real writer; the manifest's own coverage observation) ------
			{
				const legacy = incidentWithPayload(1000, "incomplete-subject") as unknown as Record<string, unknown>
				delete legacy.sealedEvidence
				const written = await persistAutomaticIncident(context, legacy as never, undefined, eight)
				expect(written.succeeded, "the real writer admits a legacy artifact without sealed evidence").toBe(true)
				const legacyRestored = await restoreAutomaticIncidents(context)
				const incompleteIncident = legacyRestored.incidents.find((i) => i.incidentId === "incomplete-subject")
				if (!incompleteIncident) {
					throw new Error("the legacy artifact was not restored")
				}
				const bare = buildAutomaticIncidentExportBundle({
					incident: incompleteIncident,
					buildIdentity: { schemaVersion: 1, status: "UNOBSERVED" } as never,
					budgetPolicy: eight,
				} as never)
				const manifestFile = bare.files.find((f) => f.path === "manifest.json")
				if (!manifestFile) {
					throw new Error("the bare bundle has no manifest member")
				}
				const manifest = JSON.parse(manifestFile.contents) as {
					captureCoverage: { complete: boolean; inventoryAvailable: boolean }
				}
				// The REAL producer reports the capture as NOT complete.
				expect(manifest.captureCoverage.complete, "real capture coverage is not complete").toBe(false)
				const argv = ["F06", String(E), "0", "0", "0", "0", "0"]
				const argvSha256 = sha256(JSON.stringify(argv))
				const decision = await oracleDecision(oraclePy, argv)
				expect(decision, `F06-incomplete-archive: sealed argv ${argvSha256}`).toBe(
					"accepted=false|reason=incomplete archive|totalBytes=0",
				)
				rows.push({
					scenario: "F06-incomplete-archive",
					target: 0,
					argv,
					argvSha256,
					oracleDecision: decision,
					seamOutcome: {
						captureCoverageComplete: manifest.captureCoverage.complete,
						inventoryAvailable: manifest.captureCoverage.inventoryAvailable,
					},
					agreed: true,
				})
			}

			const out = {
				schema: "iebc01c8.f06boundary-observations.v1",
				policyMib: 8,
				exportMemberBytes: E,
				boundKeys: rows.length,
				agreedCount: rows.filter((r) => r.agreed === true).length,
				rows,
			}
			// C9-C2: the confined observation root may be ABSOLUTE. Resolve against
			// REPO_ROOT only when it is relative so the artifact lands exactly once.
			await writeFile(
				isAbsolute(OBSERVATIONS) ? OBSERVATIONS : join(REPO_ROOT, OBSERVATIONS),
				JSON.stringify(out, null, 2),
				"utf8",
			)
			expect(out.agreedCount).toBe(rows.length)
			expect(rows.length).toBe(4)
		})
	}, 900_000)
})
