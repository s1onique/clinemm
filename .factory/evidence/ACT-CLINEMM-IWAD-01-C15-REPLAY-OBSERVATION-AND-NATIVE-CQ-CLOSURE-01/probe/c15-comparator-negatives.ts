// ACT-CLINEMM-IWAD-01-C15 — bounded sensitivity controls for the strict comparator.
// Runs the comparator against the ACTUAL C15 raw corpus + compiled oracle, then
// against SYNTHETIC mutated operands (comparison-only fixtures, NOT runtime
// evidence). Every mutation must be rejected; baseline must be GREEN.
//
// C15 adds FOUR targeted negatives: replay-window identity (observer window not
// proven active) and next-round identity (receiving binding repeated / expected
// round pinned to the first canonical round).
//
// Usage: bun c15-comparator-negatives.ts <evidence-dir> <verification-dir>
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const EV = process.argv[2]
const VER = process.argv[3]
if (!EV || !VER) throw new Error("usage: <evidence-dir> <verification-dir>")
const PROBE = `${EV}/probe`
const BUN = `${process.env.HOME}/.bun/bin/bun`
const sha256 = (s: string): string => createHash("sha256").update(s, "utf8").digest("hex")

const baseCorpusText = readFileSync(`${EV}/c15-runtime-corpus.json`, "utf8")
const baseOracleText = readFileSync(`${EV}/c15-runtime-oracle.txt`, "utf8")
const tmp = mkdtempSync(join(tmpdir(), "iwad-c15-neg-"))

interface CorpusShape {
	schema: string
	declaredRoster: string[]
	rows: Array<Record<string, unknown>>
	declaredSyntheticRoster: string[]
	syntheticRows: Array<Record<string, unknown>>
}
function corpusWith(mutate: (c: CorpusShape) => void): string {
	const c = JSON.parse(baseCorpusText) as CorpusShape
	mutate(c)
	return `${JSON.stringify(c, null, 2)}\n`
}
const oracleLines = baseOracleText.split("\n")
function oracleLineIndex(id: string): number {
	return oracleLines.findIndex((line) => line.includes(`id=${id}|`))
}
function oracleWithout(id: string): string {
	return oracleLines.filter((line) => !line.includes(`id=${id}|`)).join("\n")
}
function oracleReplaceLine(id: string, next: string): string {
	const copy = [...oracleLines]
	const i = oracleLineIndex(id)
	if (i < 0) throw new Error(`oracle line not found: ${id}`)
	copy[i] = next
	return copy.join("\n")
}
function oracleWith(line: string, at: number): string {
	const copy = [...oracleLines]
	copy.splice(at, 0, line)
	return copy.join("\n")
}

interface Case {
	label: string
	expected: "GREEN" | "RED"
	corpus: string
	oracle: string
	extraArgs?: string[]
}

const cases: Case[] = [
	{ label: "intact-baseline-GREEN", expected: "GREEN", corpus: baseCorpusText, oracle: baseOracleText },
	{
		label: "negative-oracle-owner-credit-injected",
		expected: "RED",
		corpus: baseCorpusText,
		oracle: oracleReplaceLine(
			"R-F4B-refusal",
			"IWAD01C10|id=R-F4B-refusal|genuine=true|select=unique:root|attempted=true|credited=owner:root|admits=true",
		),
	},
	{
		label: "negative-oracle-attempt-flag-wrong",
		expected: "RED",
		corpus: baseCorpusText,
		oracle: oracleReplaceLine(
			"R-F4B-refusal",
			"IWAD01C10|id=R-F4B-refusal|genuine=true|select=unique:root|attempted=false|credited=none|admits=false",
		),
	},
	{
		label: "negative-oracle-admits-wrong",
		expected: "RED",
		corpus: baseCorpusText,
		oracle: oracleReplaceLine(
			"R-F4B-repeat-same-round",
			"IWAD01C10|id=R-F4B-repeat-same-round|genuine=true|select=unique:root|attempted=true|credited=none|admits=true",
		),
	},
	{
		label: "negative-corpus-runtime-row-missing",
		expected: "RED",
		corpus: corpusWith((c) => {
			c.rows = c.rows.filter((row) => row.rowId !== "R-F4C-cancel")
		}),
		oracle: baseOracleText,
	},
	{
		label: "negative-corpus-runtime-row-duplicated",
		expected: "RED",
		corpus: corpusWith((c) => {
			c.rows = [...c.rows, c.rows[0]!]
		}),
		oracle: baseOracleText,
	},
	{
		label: "negative-corpus-synthetic-row-missing",
		expected: "RED",
		corpus: corpusWith((c) => {
			c.syntheticRows = c.syntheticRows.filter((row) => row.rowId !== "R-F4CQ-wrong-proposed")
		}),
		oracle: baseOracleText,
	},
	{
		label: "negative-corpus-declared-synthetic-roster-wrong",
		expected: "RED",
		corpus: corpusWith((c) => {
			c.declaredSyntheticRoster = [...c.declaredSyntheticRoster].reverse()
		}),
		oracle: baseOracleText,
	},
	{
		label: "negative-corpus-foreign-binding-made-valid",
		expected: "RED",
		corpus: corpusWith((c) => {
			const row = c.syntheticRows.find((entry) => entry.rowId === "R-F4CQ-foreign-binding")!
			const receipt = row.syntheticReceipt as { bind: Record<string, unknown> }
			const expected = row.expectedBinding as Record<string, unknown>
			receipt.bind = { ...expected }
		}),
		oracle: baseOracleText,
	},
	{
		label: "negative-corpus-refused-disposition-changed",
		expected: "RED",
		corpus: corpusWith((c) => {
			const row = c.syntheticRows.find((entry) => entry.rowId === "R-F4CQ-refused-vs-committed")!
			const receipt = row.syntheticReceipt as { disposition: string }
			receipt.disposition = "committed"
		}),
		oracle: baseOracleText,
	},
	{
		label: "negative-corpus-latch-after-flipped",
		expected: "RED",
		corpus: corpusWith((c) => {
			const row = c.rows.find((entry) => entry.rowId === "R-F4B-repeat-same-round")!
			row.latchAfter = false
		}),
		oracle: baseOracleText,
	},
	{
		label: "negative-oracle-row-missing",
		expected: "RED",
		corpus: baseCorpusText,
		oracle: oracleWithout("R-F4CQ-absent-binding"),
	},
	{
		label: "negative-oracle-duplicate-row",
		expected: "RED",
		corpus: baseCorpusText,
		oracle: oracleWith(oracleLines[oracleLineIndex("R-F4B-refusal")]!, oracleLineIndex("R-F4B-refusal")),
	},
	{
		label: "negative-oracle-row-reordered",
		expected: "RED",
		corpus: baseCorpusText,
		oracle: [oracleLines[0]!, oracleLines[2]!, oracleLines[1]!, ...oracleLines.slice(3)].join("\n"),
	},
	{
		label: "negative-oracle-trailing-data",
		expected: "RED",
		corpus: baseCorpusText,
		oracle: `${baseOracleText}TRAILING NOISE\n`,
	},
	{
		label: "negative-provenance-corpus-mismatch",
		expected: "RED",
		corpus: baseCorpusText,
		oracle: baseOracleText,
		extraArgs: ["--corpus-sha256", "0".repeat(64)],
	},
	{
		label: "negative-provenance-oracle-mismatch",
		expected: "RED",
		corpus: baseCorpusText,
		oracle: baseOracleText,
		extraArgs: ["--oracle-sha256", "0".repeat(64)],
	},
	// --- C15 targeted negatives -------------------------------------------------
	{
		label: "negative-replay-window-start-inactive",
		expected: "RED",
		corpus: corpusWith((c) => {
			const row = c.rows.find((entry) => entry.rowId === "R-F4B-repeat-same-round")!
			const extra = row.extraObservations as { replay: Record<string, unknown> }
			extra.replay.observerInstalledAtReplayStart = false
		}),
		oracle: baseOracleText,
	},
	{
		label: "negative-replay-window-legitimate-invocation-false",
		expected: "RED",
		corpus: corpusWith((c) => {
			const row = c.rows.find((entry) => entry.rowId === "R-F4B-positive-replay")!
			const extra = row.extraObservations as { replay: Record<string, unknown> }
			extra.replay.wrapperObservedLegitimateInvocation = false
		}),
		oracle: baseOracleText,
	},
	{
		label: "negative-next-round-receiving-binding-repeated",
		expected: "RED",
		corpus: corpusWith((c) => {
			const row = c.rows.find((entry) => entry.rowId === "R-F4B-repeat-next-round")!
			row.receivingBinding = {
				sessionId: "SESSION-IWAD01C14-R-F4B-repeat-next-round",
				taskId: "SESSION-IWAD01C14-R-F4B-repeat-next-round",
				activation: 1,
				runId: "run_REPEATED_ORIGINAL_RECEIPT",
				round: 1,
			}
		}),
		oracle: baseOracleText,
	},
	{
		label: "negative-next-round-expected-round-pinned-to-first",
		expected: "RED",
		corpus: corpusWith((c) => {
			const row = c.rows.find((entry) => entry.rowId === "R-F4B-repeat-next-round")!
			const eb = row.expectedBinding as { round: number }
			eb.round = 1
		}),
		oracle: baseOracleText,
	},
]

const results: Array<Record<string, unknown>> = []
let allOk = true
for (const c of cases) {
	const corpusPath = join(tmp, `${c.label}.corpus.json`)
	const oraclePath = join(tmp, `${c.label}.oracle.txt`)
	const receiptPath = join(tmp, `${c.label}.receipt.json`)
	writeFileSync(corpusPath, c.corpus, "utf8")
	writeFileSync(oraclePath, c.oracle, "utf8")
	const args = ["iwad01c10.runtime-comparison.ts", corpusPath, oraclePath, receiptPath, ...(c.extraArgs ?? [])]
	let exit = 0
	let verdict = "?"
	let failures: string[] = []
	try {
		const out = execFileSync(BUN, args, { cwd: VER, encoding: "utf8" })
		const parsed = JSON.parse(out.trim()) as { verdict: string; failureCount: number }
		verdict = parsed.verdict
		if (parsed.failureCount > 0) {
			failures = (JSON.parse(readFileSync(receiptPath, "utf8")) as { failures: string[] }).failures
		}
	} catch (e) {
		const err = e as { status?: number; stdout?: string }
		exit = err.status ?? 2
		const m = /"verdict":"(\w+)"/.exec(err.stdout ?? "")
		if (m) verdict = m[1]!
		try {
			failures = (JSON.parse(readFileSync(receiptPath, "utf8")) as { failures: string[] }).failures
		} catch {
			failures = []
		}
	}
	const ok =
		(c.expected === "GREEN" && exit === 0 && verdict === "GREEN") ||
		(c.expected === "RED" && exit === 1 && verdict === "RED")
	if (!ok) allOk = false
	results.push({
		label: c.label,
		expected: c.expected,
		actualExit: exit,
		actualVerdict: verdict,
		ok,
		failureCount: failures.length,
		sampleFailures: failures.slice(0, 3),
		corpusSha256: sha256(c.corpus),
		oracleSha256: sha256(c.oracle),
	})
	console.log(`${ok ? "OK  " : "FAIL"} ${c.label}: expected=${c.expected} exit=${exit} verdict=${verdict}`)
}

const report = {
	schema: "iwad01c15.comparator.negatives.report.v1",
	fixtureClass: "SYNTHETIC_COMPARATOR_SENSITIVITY_FIXTURES (not runtime evidence)",
	comparator: "iwad01c10.runtime-comparison.ts (C15 adaptation)",
	actualCorpusSha256: sha256(baseCorpusText),
	actualOracleSha256: sha256(baseOracleText),
	caseCount: results.length,
	allAsExpected: allOk,
	results,
}
writeFileSync(`${PROBE}/c15-comparator-negatives-report.json`, `${JSON.stringify(report, null, 2)}\n`, "utf8")
console.log(JSON.stringify({ caseCount: results.length, allAsExpected: allOk }))
process.exit(allOk ? 0 : 1)

