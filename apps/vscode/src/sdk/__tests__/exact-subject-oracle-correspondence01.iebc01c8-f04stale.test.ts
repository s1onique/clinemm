/**
 * ACT-CLINEMM-IEBC-01-C8 W2-f — F04-exact-stale-revision REAL-SEAM binding.
 *
 * The boundary: a REAL persist commits an index entry at revision R / bytes B.
 * A REAL newer primary revision (R+1, different actual bytes B2) is then
 * written into the same slot. Read BEFORE any further write, the committed
 * index STILL holds the older revision and the old byte count (STALE).
 *
 * The model's property (frozen roster): "stale revision promoted at actual
 * bytes keeps the receipt exact" -- verification uses the ACTUAL primary
 * bytes, not the stale cached index values.
 */

import { execFile } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdtemp, writeFile } from "node:fs/promises"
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
const OBSERVATIONS = `${OBSERVATIONS_ROOT}/c8-f04stale-observations.json`

const sha256 = (s: string): string => createHash("sha256").update(s, "utf8").digest("hex")
// The executable seam types `retainedQuotaExact` as OPTIONAL. A missing value
// is NOT evidence of `false` — it renders its own marker so no unwitnessed
// state is silently normalised into a boolean observation.
const present = (v: boolean | undefined): string => (v === undefined ? "undefined" : v ? "true" : "false")

async function buildOracle(): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), "iebc01c8-f04stale-"))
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

describe("IEBC-01-C8 W2-f — F04-exact-stale-revision bound to a real stale index", () => {
	it("binds the stale-index/newer-primary receipt to the compiled oracle decision", async () => {
		const oraclePy = await buildOracle()
		const two = POLICY_2()
		const rows: Array<Record<string, unknown>> = []

		await withTempStore("iebc01c8-f04stale-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			const receipt = await persistAutomaticIncident(context, incidentWithPayload(1000, "stale-subject"), undefined, two)
			expect(receipt.succeeded).toBe(true)
			expect(receipt.retainedQuotaExact, "the committed receipt is exact at its own revision").toBe(true)
			const idx = await readAutomaticIncidentIndex(context)
			const entry = idx.index.entries.find((e) => e.incidentId === "stale-subject")
			if (!entry) {
				throw new Error("the stale-revision entry is missing")
			}
			expect(entry.bytesMeasurement).toBe("MEASURED")
			const oldRev = entry.revision
			const oldBytes = entry.bytes
			expect(await actualPrimaryBytes(context, "stale-subject")).toBe(oldBytes)

			// A REAL newer primary revision in the same slot (no write yet).
			const newer = incidentWithPayload(1500, "stale-subject", { revision: oldRev + 1 })
			await writeFile(
				join(automaticIncidentDirectory(context, "stale-subject"), "incident.json"),
				JSON.stringify(newer, null, 2),
				"utf8",
			)
			const newBytes = await actualPrimaryBytes(context, "stale-subject")
			expect(newBytes, "the newer revision actually changes the primary bytes").not.toBe(oldBytes)

			// The committed index STILL holds the older revision and the old byte
			// count: this is the real stale state the key is named for.
			const staleIdx = await readAutomaticIncidentIndex(context)
			expect(staleIdx.corrupt).toBe(false)
			const staleEntry = staleIdx.index.entries.find((e) => e.incidentId === "stale-subject")
			expect(staleEntry?.revision, "the index still holds the OLDER revision").toBe(oldRev)
			expect(staleEntry?.bytes, "the index still holds the OLD byte count").toBe(oldBytes)
			expect(staleEntry?.bytesMeasurement).toBe("MEASURED")

			const inventoryKnown = staleIdx.index.inventoryQualification === "COMPLETE"
			expect(inventoryKnown).toBe(true)
			const evictOk = (receipt.retainedIncidentIds ?? []).includes("stale-subject")
			const argv = [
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
			]
			const argvSha256 = sha256(JSON.stringify(argv)) // SEALED before the oracle call
			const decision = await oracleDecision(oraclePy, argv)
			const expected = `inventoryKnown=true|evictionSucceeded=true|entries=1|verifiedSum=${newBytes}|exact=true`
			expect(decision, `sealed argv ${argvSha256}`).toBe(expected)

			// Real producer side: an ordinary write re-measures at the ACTUAL bytes
			// and the receipt stays exact at those actual bytes.
			const after = await persistAutomaticIncident(context, newer, undefined, two)
			expect(after.succeeded).toBe(true)
			const idx2 = await readAutomaticIncidentIndex(context)
			const entry2 = idx2.index.entries.find((e) => e.incidentId === "stale-subject")
			expect(entry2?.bytes, "the receipt re-measures the ACTUAL newer bytes").toBe(newBytes)
			expect(entry2?.revision).toBe(oldRev + 1)
			expect(after.retainedQuotaExact, "promoted at actual bytes keeps the receipt exact").toBe(true)
			const producerOutcome = `inventoryKnown=${present(idx2.index.inventoryQualification === "COMPLETE")}|evictionSucceeded=${present(
				(after.retainedIncidentIds ?? []).includes("stale-subject"),
			)}|entries=1|verifiedSum=${newBytes}|exact=${present(after.retainedQuotaExact)}`
			expect(decision, `sealed argv ${argvSha256} vs producer`).toBe(producerOutcome)

			rows.push({
				scenario: "F04-exact-stale-revision",
				staleIndexRevision: oldRev,
				staleIndexBytes: oldBytes,
				primaryNewRevision: oldRev + 1,
				primaryNewBytes: newBytes,
				argv,
				argvSha256,
				oracleDecision: decision,
				oracleSha256: sha256(decision),
				producerOutcome,
				producerSha256: sha256(producerOutcome),
				agreed: decision === producerOutcome,
			})
		})

		const out = {
			schema: "iebc01c8.f04stale-observations.v1",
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
		expect(out.agreedCount).toBe(1)
		expect(out.boundKeys).toBe(1)
	}, 300_000)
})
