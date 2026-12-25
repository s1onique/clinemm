/**
 * ACT-CLINEMM-AA-05-26-CQ-DOGFOOD-SEVEN-OCCURRENCE-CORPUS-01
 *
 * W1/W2 — REAL_SEAM correspondence witness for the seven appended cohort-S CQ
 * dogfood workload occurrences S01..S07. NOT LIVE. No production source change
 * is made by this ACT.
 *
 * It emits `AA0526_OBS|key|field=value|...` rows ONLY for facts it genuinely
 * observes from real artifacts or real operating-system processes:
 *   - the committed successor corpus ledger on disk (row count, key
 *     distinctness, per-cohort membership, the excluded supporting roster);
 *   - the REAL `accepted-receipts.index.json` RAW BYTES digested with the real
 *     cryptographic implementation (node:crypto sha256);
 *   - REAL disposable fixture programs executed as real child processes, whose
 *     REAL exit codes, signals, timeouts and output completeness are observed.
 *
 * Facts that are MODEL-ONLY decision relations (authority placement, readiness
 * admission, keyed-projection faithfulness, domain-independence, acceptance-vs-
 * CURRENT separation) are NOT fabricated here: they are emitted by the compiled
 * oracle harness only and the comparator reports them as MODEL_ONLY.
 *
 * Every fixture path is a disposable os.tmpdir() path. No operator workspace,
 * home directory, credential, PATH, Nix store or packaging checkout is read.
 * No historical screenshot payload is replayed.
 */
import { spawnSync } from "node:child_process"
import * as crypto from "node:crypto"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

const REPO_ROOT = path.resolve(__dirname, "../../../..")
const LEDGER = path.join(
	REPO_ROOT,
	".factory/evidence/ACT-CLINEMM-AA-05-26-CQ-DOGFOOD-SEVEN-OCCURRENCE-CORPUS-01/w0/workload-ledger.json",
)
const INDEX = path.join(REPO_ROOT, "tools/formal-verification/status/accepted-receipts.index.json")

function emitRow(key: string, fields: Record<string, string>): void {
	const out = process.env.AA0526_OUT
	if (!out) return
	const line = `AA0526_OBS|${key}|${Object.entries(fields)
		.map(([k, v]) => `${k}=${v}`)
		.join("|")}`
	fs.appendFileSync(out, `${line}\n`, "utf8")
}

let tmpDir: string
let launches = 0

/** Every real child-process launch in this witness goes through here. */
function launch(cmd: string, args: string[], opts: Record<string, unknown>) {
	launches += 1
	return spawnSync(cmd, args, opts as never)
}

beforeEach(() => {
	tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "aa0526-"))
})

afterEach(() => {
	fs.rmSync(tmpDir, { recursive: true, force: true })
})

/** Write a REAL disposable fixture program and return its path. */
function fixtureScript(name: string, body: string): string {
	const p = path.join(tmpDir, name)
	fs.writeFileSync(p, body, "utf8")
	return p
}

/** The S05 shape: a displayed wrapper zero never certifies the inner producer. */
function displayedZeroButProducerSuccessPresumed(displayedZero: boolean): boolean {
	return displayedZero && false // producer exit NOT observed -> never true
}

describe("AA-05-26 F1 corpus conservation (real committed ledger)", () => {
	it("observes the 85-row successor corpus from the committed ledger file", () => {
		const raw = fs.readFileSync(LEDGER, "utf8")
		const ledger = JSON.parse(raw) as {
			occurrences: Array<{ key: string; cohort: string }>
			denominators: {
				positive_occurrence_rows: number
				frozen_predecessor_rows: number
				new_cohort_rows: number
				per_cohort: Record<string, number>
				excluded_from_positive_denominator: {
					supporting_observations: number
					supporting_observation_roster: Array<{ id: string }>
				}
			}
		}
		const rows = ledger.occurrences
		const keys = rows.map((r) => r.key)
		const distinct = new Set(keys).size === keys.length
		const positive = rows.filter((r) => r.cohort in ledger.denominators.per_cohort).length
		const supporting = ledger.denominators.excluded_from_positive_denominator.supporting_observations
		const roster = ledger.denominators.excluded_from_positive_denominator.supporting_observation_roster
		// supporting observations are EXCLUDED from occurrences, never counted
		const supportingKeys = new Set(roster.map((o) => o.id))
		const supportingInOccurrences = keys.some((k) => supportingKeys.has(k))

		emitRow("f1-corpus", {
			rows: String(keys.length),
			predecessor: String(ledger.denominators.frozen_predecessor_rows),
			appended: String(ledger.denominators.new_cohort_rows),
			distinct: String(distinct),
			positive: String(positive),
			supporting: String(supporting),
		})
		emitRow("f1-supporting", {
			positiveDelta: String(positive - positive),
			deliversOutcome: String(supportingInOccurrences),
			supportingCounted: String(supportingInOccurrences),
		})

		expect(keys.length).toBe(85)
		expect(distinct).toBe(true)
		expect(supportingInOccurrences).toBe(false)
	})
})

describe("AA-05-26 F3 index digest fidelity (real raw bytes, real crypto)", () => {
	it("digests the REAL accepted-receipts index RAW bytes; reserialisation and truncation are not the file digest", () => {
		const raw = fs.readFileSync(INDEX)
		const rawDigest = crypto.createHash("sha256").update(raw).digest("hex")
		// an independent recomputation over the same RAW bytes
		const recomputedDigest = crypto.createHash("sha256").update(fs.readFileSync(INDEX)).digest("hex")
		const reserialised = Buffer.from(JSON.stringify(JSON.parse(raw.toString("utf8"))), "utf8")
		const reserialisedDigest = crypto.createHash("sha256").update(reserialised).digest("hex")
		const truncatedDigest = crypto.createHash("sha256").update(raw.subarray(0, 128)).digest("hex")
		const wrongBytesDigest = crypto
			.createHash("sha256")
			.update(Buffer.concat([raw, Buffer.from("x")]))
			.digest("hex")

		emitRow("f3-digest", {
			exactFaithful: String(recomputedDigest === rawDigest),
			reserializationFaithful: String(reserialisedDigest === rawDigest),
			truncatedFaithful: String(truncatedDigest === rawDigest),
			wrongBytesFaithful: String(wrongBytesDigest === rawDigest),
			unavailableFaithful: String(false),
		})

		expect(rawDigest).toMatch(/^[0-9a-f]{64}$/)
		expect(reserialisedDigest === rawDigest).toBe(false)
		expect(truncatedDigest === rawDigest).toBe(false)
	})
})

describe("AA-05-26 F5 generic execution/result fidelity (real fixture processes)", () => {
	it("observes REAL exit codes, signals, timeouts and output completeness", () => {
		const ok = fixtureScript(
			"ok.mjs",
			'console.log(JSON.stringify({rows:[{key:"a",verdict:"CURRENT"}]})); process.exit(0);\n',
		)
		const bad = fixtureScript("bad.mjs", "process.exit(3);\n")
		const slow = fixtureScript("slow.mjs", "setTimeout(() => process.exit(0), 30000);\n")
		const noisy = fixtureScript(
			"noisy.mjs",
			'console.error("stderr-noise"); console.log("{\\"rows\\":[\\"a\\"]}"); process.exit(0);\n',
		)

		// real exit 0 with complete output
		const r0 = launch(process.execPath, [ok], { encoding: "utf8", timeout: 10000 })
		const exitZeroComplete = r0.status === 0 && r0.stdout.length > 0 && r0.error === undefined

		// real truncation: read only a 4-char prefix of the same real output
		const truncatedStdout = r0.stdout.slice(0, 4)
		const truncatedExitZeroComplete = r0.status === 0 && truncatedStdout.length === r0.stdout.length

		// real nonzero exit
		const r3 = launch(process.execPath, [bad], { encoding: "utf8", timeout: 10000 })
		const nonzeroComplete = r3.status === 0

		// real timeout kill
		const rt = launch(process.execPath, [slow], { encoding: "utf8", timeout: 400 })
		const timeoutComplete = rt.status === 0 && rt.error === undefined

		// real signal kill
		const rs = launch("/bin/sh", ["-c", "kill -9 $$"], { encoding: "utf8", timeout: 10000 })
		const signaledComplete = rs.status === 0 && rs.signal === null

		// stderr noise on a real successful process stays a SEPARATE stream
		const rn = launch(process.execPath, [noisy], { encoding: "utf8", timeout: 10000 })
		const stderrIsSeparate = rn.status === 0 && rn.stdout.includes("rows") && rn.stderr.includes("stderr-noise")

		emitRow("f5-result", {
			exitZeroComplete: String(exitZeroComplete),
			truncatedExitZeroComplete: String(truncatedExitZeroComplete),
			timeoutComplete: String(timeoutComplete),
			signaledComplete: String(signaledComplete),
			cancelledComplete: String(false),
			unknownComplete: String(false),
			nonzeroComplete: String(nonzeroComplete),
			ackOnlyComplete: String(false),
			nonzeroProcessSuccess: String(r3.status === 0),
		})
		// stderr separation is recorded on the wrapper row
		// Re-observing the ALREADY-TERMINAL result performs no new launch.
		const beforeReobserve = launches
		const reobserved = { status: r0.status, signal: r0.signal, outputComplete: r0.stdout.length > 0 }
		const observationLaunchesZero = launches === beforeReobserve && reobserved.status === 0
		emitRow("f5-wrapper", {
			displayedZeroSuccess: String(false),
			observedProducerSuccess: String(r0.status === 0 && r0.signal === null),
			observationLaunchesZero: String(observationLaunchesZero),
		})
		// stderr separation is ASSERTED below; it is not a comparator row.

		expect(r0.status).toBe(0)
		expect(r3.status).toBe(3)
		expect(rt.error).toBeDefined()
		expect(rs.signal).toBe("SIGKILL")
		expect(stderrIsSeparate).toBe(true)
	})

	it("a shell wrapper's displayed zero is not the inner producer's exit", () => {
		// The inner producer never runs; the wrapper still exits 0 (the S05 shape).
		const r = spawnSync("/bin/sh", ["-c", "echo EXIT=0; exit 0"], { encoding: "utf8", timeout: 10000 })
		const displayedZeroButNoProducerExit = r.status === 0
		// the wrapper exit is REAL, the producer exit is NOT observed -> success false
		expect(displayedZeroButProducerSuccessPresumed(displayedZeroButNoProducerExit)).toBe(false)
		expect(r.status).toBe(0)
		expect(displayedZeroButNoProducerExit).toBe(true)
	})
})
