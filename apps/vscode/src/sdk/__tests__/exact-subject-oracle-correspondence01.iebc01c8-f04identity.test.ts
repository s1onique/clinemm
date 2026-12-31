/**
 * ACT-CLINEMM-IEBC-01-C8 W2-b — F04 identity / revision measurement binding.
 *
 * Binds F04-P0-2b-foreign-identity and F04-P0-2c-older-revision to REAL
 * persisted primary files and the incumbent index measurement seam:
 *   1. the real persister commits the entry,
 *   2. a REAL primary document is written that claims a foreign identity or an
 *      older revision,
 *   3. an ordinary real write re-commits the index and the seam re-measures,
 *   4. the F04V argv is SEALED (sha256) before the compiled oracle is asked,
 *   5. the oracle verdict is compared with what the real seam could establish.
 */

import { execFile } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdtemp, readFile, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { isAbsolute, join } from "node:path"
import { promisify } from "node:util"
import { describe, expect, it } from "vitest"
import {
	automaticIncidentDirectory,
	persistAutomaticIncident,
	readAutomaticIncidentIndex,
} from "../automatic-incident-persistence"
import { actualPrimaryBytes, incidentWithPayload, POLICY_2, withTempStore } from "./fixtures/iebc01-c6-fixtures"

const execFileAsync = promisify(execFile)
const REPO_ROOT = join(__dirname, "../../../../..")
const ORACLE_HARNESS = "tools/formal-verification/verification/iebc01c7.oracle.harness.dfy"
const ORACLE_HEADER = "IEBC01C7_ORACLE_V1"
// C9-C2: the observation root is overridable so a Q re-run writes into the
// FRESH invocation root and NEVER into the historical C8 evidence paths.
const OBSERVATIONS_ROOT =
	process.env.IEBC01C9C2_OBSERVATIONS_ROOT ??
	".factory/evidence/ACT-CLINEMM-IEBC-01-C8-SELECTIVE-CUSTODY-AND-NATIVE-CURRENT-CLOSURE-01/w2"
const OBSERVATIONS = `${OBSERVATIONS_ROOT}/c8-f04identity-observations.json`

const sha256 = (s: string): string => createHash("sha256").update(s, "utf8").digest("hex")

async function buildOracle(): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), "iebc01c8-f04id-"))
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

describe("IEBC-01-C8 W2-b — foreign identity and older revision are never verified", () => {
	it("binds F04-P0-2b-foreign-identity and F04-P0-2c-older-revision to the real measurement seam", async () => {
		const oraclePy = await buildOracle()
		const two = POLICY_2()
		const rows: Array<Record<string, unknown>> = []

		const bind = async (key: string, argv: readonly string[], seamOutcome: string): Promise<void> => {
			const argvSha256 = sha256(JSON.stringify(argv))
			const decision = await oracleDecision(oraclePy, argv)
			rows.push({
				scenario: key,
				argv,
				argvSha256,
				oracleDecision: decision,
				oracleSha256: sha256(decision),
				seamOutcome,
				seamSha256: sha256(seamOutcome),
				agreed: decision === seamOutcome,
			})
			expect(decision, `${key} seam=${seamOutcome}`).toBe(seamOutcome)
		}

		// ---------- F04-P0-2b-foreign-identity ----------
		await withTempStore("iebc01c8-f04id-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			const first = await persistAutomaticIncident(context, incidentWithPayload(800, "identity-subject"), undefined, two)
			expect(first.succeeded).toBe(true)
			const entry = (await readAutomaticIncidentIndex(context)).index.entries.find(
				(e) => e.incidentId === "identity-subject",
			)
			if (!entry) {
				throw new Error("identity entry missing")
			}
			expect(entry.bytesMeasurement).toBe("MEASURED")
			const measuredBytes = await actualPrimaryBytes(context, "identity-subject")

			// A REAL primary document that claims a FOREIGN identity in this slot.
			const foreign = incidentWithPayload(1500, "other-identity")
			await writeFile(
				join(automaticIncidentDirectory(context, "identity-subject"), "incident.json"),
				JSON.stringify(foreign, null, 2),
				"utf8",
			)
			// An ordinary real write re-commits the index and re-measures the seam.
			const afterForeign = await persistAutomaticIncident(context, incidentWithPayload(300, "fresh-a"), undefined, two)
			expect(afterForeign.succeeded).toBe(true)
			const foreignEntry = (await readAutomaticIncidentIndex(context)).index.entries.find(
				(e) => e.incidentId === "identity-subject",
			)
			expect(foreignEntry, "the foreign-identity slot is still indexed").toBeDefined()
			// The seam can NOT establish a verified measurement for a foreign identity.
			expect(foreignEntry?.bytesMeasurement, "a foreign identity is never MEASURED").not.toBe("MEASURED")
			const seamForeign = "verdict=UNVERIFIABLE"
			await bind(
				"F04-P0-2b-foreign-identity",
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
				seamForeign,
			)
		})

		// ---------- F04-P0-2c-older-revision ----------
		await withTempStore("iebc01c8-f04rev-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			const first = await persistAutomaticIncident(context, incidentWithPayload(800, "revision-subject"), undefined, two)
			expect(first.succeeded).toBe(true)
			const entry = (await readAutomaticIncidentIndex(context)).index.entries.find(
				(e) => e.incidentId === "revision-subject",
			)
			if (!entry) {
				throw new Error("revision entry missing")
			}
			expect(entry.bytesMeasurement).toBe("MEASURED")
			const measuredBytes = await actualPrimaryBytes(context, "revision-subject")
			const docPath = join(automaticIncidentDirectory(context, "revision-subject"), "incident.json")
			const original = JSON.parse(await readFile(docPath, "utf8")) as { revision: number }
			expect(original.revision).toBeGreaterThan(0)

			// A REAL primary document carrying an OLDER revision in this slot.
			const older = incidentWithPayload(1200, "revision-subject", {
				revision: original.revision - 1,
			})
			await writeFile(docPath, JSON.stringify(older, null, 2), "utf8")
			const afterOlder = await persistAutomaticIncident(context, incidentWithPayload(300, "fresh-b"), undefined, two)
			expect(afterOlder.succeeded).toBe(true)
			const olderEntry = (await readAutomaticIncidentIndex(context)).index.entries.find(
				(e) => e.incidentId === "revision-subject",
			)
			expect(olderEntry, "the older-revision slot is still indexed").toBeDefined()
			// The seam can NOT establish a verified measurement for an older revision.
			expect(olderEntry?.bytesMeasurement, "an older revision is never MEASURED").not.toBe("MEASURED")
			await bind(
				"F04-P0-2c-older-revision",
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
			)
		})

		const out = {
			schema: "iebc01c8.f04identity-observations.v1",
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
		expect(rows.length).toBe(2)
	}, 300_000)
})
