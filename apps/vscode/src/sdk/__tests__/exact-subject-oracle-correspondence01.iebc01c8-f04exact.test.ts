/**
 * ACT-CLINEMM-IEBC-01-C8 W2-a — F04E EXACT-RECEIPT REAL-SEAM BINDING.
 *
 * Each key: (1) a REAL persist/index observation under the real budget policy,
 * (2) seal the F04E argv with SHA-256 BEFORE the oracle is consulted,
 * (3) run the COMPILED Dafny oracle, (4) compare its exactness verdict with the
 * REAL receipt field `retainedQuotaExact` (production derives it as
 * inventoryQualification === "COMPLETE").
 *
 * DISCLOSED MAPPING (no silent trust of cached flags):
 *   inventoryKnown    <- index.inventoryQualification === "COMPLETE"
 *   evictionSucceeded <- no incident was evicted in the real write
 *   count / aggregate <- the real resolved policy retainedCount / aggregateRetainedBytes
 *   entry fields      <- index entry identity/revision/bytes, bytesMeasurement === "MEASURED"
 *   primary fields    <- the really persisted document revision + independently read UTF-8 bytes
 */

import { execFile } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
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
const OBSERVATIONS = `${OBSERVATIONS_ROOT}/c8-f04exact-observations.json`

const sha256 = (s: string): string => createHash("sha256").update(s, "utf8").digest("hex")
// The executable seam types `retainedQuotaExact` as OPTIONAL. A missing value
// is NOT evidence of `false` — it renders its own marker so no unwitnessed
// state is silently normalised into a boolean observation.
const present = (v: boolean | undefined): string => (v === undefined ? "undefined" : v ? "true" : "false")

async function buildOracle(): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), "iebc01c8-f04e-"))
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

describe("IEBC-01-C8 W2-a — F04E exact receipt bound to the real persist/index receipt", () => {
	it("binds complete, missing-primary, UNKNOWN-inventory, post-write and reconciled keys", async () => {
		const oraclePy = await buildOracle()
		const two = POLICY_2()
		const rows: Array<Record<string, unknown>> = []

		const bind = async (key: string, argv: readonly string[], producerOutcome: string): Promise<void> => {
			const argvSha256 = sha256(JSON.stringify(argv))
			const decision = await oracleDecision(oraclePy, argv)
			rows.push({
				scenario: key,
				argv,
				argvSha256,
				oracleDecision: decision,
				oracleSha256: sha256(decision),
				producerOutcome,
				producerSha256: sha256(producerOutcome),
				agreed: decision === producerOutcome,
			})
			expect(decision, `${key} producer=${producerOutcome}`).toBe(producerOutcome)
		}

		const argvFor = (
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

		await withTempStore("iebc01c8-f04e-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			const receipt = await persistAutomaticIncident(context, incidentWithPayload(1000, "exact-subject"), undefined, two)
			expect(receipt.succeeded).toBe(true)
			const idx = await readAutomaticIncidentIndex(context)
			expect(idx.corrupt).toBe(false)
			const indexKnown = idx.index.inventoryQualification === "COMPLETE"
			expect(indexKnown, "a fresh single measured incident is a COMPLETE inventory").toBe(true)
			// The public persist receipt reports retainedIncidentIds (no evicted list):
			// evictionSucceeded is observed as "every previously retained id survived".
			const evictOk = (receipt.retainedIncidentIds ?? []).includes("exact-subject")
			const entry = idx.index.entries.find((e) => e.incidentId === "exact-subject")
			if (!entry) {
				throw new Error("exact-receipt entry missing")
			}
			expect(entry.bytesMeasurement).toBe("MEASURED")
			const primaryRev = (
				JSON.parse(
					await readFile(join(automaticIncidentDirectory(context, "exact-subject"), "incident.json"), "utf8"),
				) as { revision: number }
			).revision
			const primaryBytes = await actualPrimaryBytes(context, "exact-subject")
			expect(entry.bytes).toBe(primaryBytes)

			// F04-exact-healthy — a healthy verified roster admits an EXACT receipt.
			expect(receipt.retainedQuotaExact).toBe(true)
			await bind(
				"F04-exact-healthy",
				argvFor(
					two.retainedIncidentCount,
					two.aggregateRetainedBytes,
					indexKnown,
					evictOk,
					{ rev: entry.revision, bytes: entry.bytes, measured: true },
					{ rev: primaryRev, bytes: primaryBytes, present: true },
				),
				`inventoryKnown=${present(indexKnown)}|evictionSucceeded=${present(evictOk)}|entries=1|verifiedSum=${primaryBytes}|exact=${present(receipt.retainedQuotaExact)}`,
			)

			// F04-exact-missing-primary — delete the primary, then an ordinary real write.
			await rm(join(automaticIncidentDirectory(context, "exact-subject"), "incident.json"), { force: true })
			const after = await persistAutomaticIncident(context, incidentWithPayload(500, "second-subject"), undefined, two)
			expect(after.succeeded).toBe(true)
			const idx2 = await readAutomaticIncidentIndex(context)
			const known2 = idx2.index.inventoryQualification === "COMPLETE"
			expect(known2, "a missing primary forbids a COMPLETE inventory").toBe(false)
			expect(after.retainedQuotaExact, "a missing primary forbids an EXACT receipt").toBe(false)
			const retained2 = after.retainedIncidentIds ?? []
			const evict2 = retained2.includes("exact-subject") && retained2.includes("second-subject")

			await bind(
				"F04-exact-missing-primary",
				argvFor(two.retainedIncidentCount, two.aggregateRetainedBytes, known2, evict2, null, null),
				`inventoryKnown=${present(known2)}|evictionSucceeded=${present(evict2)}|entries=0|verifiedSum=0|exact=false`,
			)
			await bind(
				"F04-P0-3-unknown-inventory",
				argvFor(two.retainedIncidentCount, two.aggregateRetainedBytes, false, evict2, null, null),
				`inventoryKnown=false|evictionSucceeded=${present(evict2)}|entries=0|verifiedSum=0|exact=false`,
			)

			// F04-P0-3-after-write — an ordinary write CONSERVES the UNKNOWN inventory.
			const third = await persistAutomaticIncident(context, incidentWithPayload(400, "third-subject"), undefined, two)
			expect(third.succeeded).toBe(true)
			expect(third.inventoryQualification, "an ordinary write conserves UNKNOWN").toBe("UNKNOWN")
			expect(third.retainedQuotaExact).toBe(false)
			const retained3 = third.retainedIncidentIds ?? []
			const evict3 =
				retained3.includes("exact-subject") && retained3.includes("second-subject") && retained3.includes("third-subject")
			await bind(
				"F04-P0-3-after-write",
				argvFor(two.retainedIncidentCount, two.aggregateRetainedBytes, false, evict3, null, null),
				`inventoryKnown=false|evictionSucceeded=${present(evict3)}|entries=0|verifiedSum=0|exact=false`,
			)
		})

		// F04-P0-3-reconciled — a genuinely reconciled COMPLETE roster IS exact.
		await withTempStore("iebc01c8-f04e-rec-", async (dir) => {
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
			if (!entry) {
				throw new Error("reconciled entry missing")
			}
			const bytes = await actualPrimaryBytes(context, "reconciled-subject")
			const rev = (
				JSON.parse(
					await readFile(join(automaticIncidentDirectory(context, "reconciled-subject"), "incident.json"), "utf8"),
				) as { revision: number }
			).revision
			const evictOk = (receipt.retainedIncidentIds ?? []).includes("reconciled-subject")
			await bind(
				"F04-P0-3-reconciled",
				argvFor(
					two.retainedIncidentCount,
					two.aggregateRetainedBytes,
					true,
					evictOk,
					{ rev: entry.revision, bytes: entry.bytes, measured: true },
					{ rev, bytes, present: true },
				),
				`inventoryKnown=true|evictionSucceeded=${present(evictOk)}|entries=1|verifiedSum=${bytes}|exact=true`,
			)
		})

		// F04-exact-stale-revision: NOT bound here — the stale-revision state needs the
		// real receipt of a write that observes a newer revision; recorded as UNBOUND.
		const out = {
			schema: "iebc01c8.f04exact-observations.v1",
			boundKeys: rows.length,
			agreedCount: rows.filter((r) => r.agreed === true).length,
			unbound: [
				{
					scenario: "F04-exact-stale-revision",
					reason: "the stale-revision EXACT-RECEIPT state requires a real persist receipt observed at a boundary where the committed index still holds the OLDER revision while the primary carries a NEWER one; in this slice the ordinary write path re-commits the index so that receipt cannot be produced without fabricating the index, which the ACT forbids (no fixture manual index rewrite advertised as automatic capability)",
				},
			],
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
		expect(rows.length).toBe(5)
	}, 300_000)
})
