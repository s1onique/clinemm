// ACT-CLINEMM-IWAD-01-C11 — W1 C10-1 strict-admission NEGATIVE CONTROL suite.
//
// Runs the CORRECTED comparator (iwad01c10.runtime-comparison.ts) against
// SYNTHETIC comparator-only fixtures derived from the six-row-shaped baseline
// probe corpus and the ACTUAL C10 oracle bytes. These are parser/admission
// controls, NOT runtime evidence.
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const REPO = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth"
const VER = `${REPO}/tools/formal-verification/verification`
const EV = `${REPO}/.factory/evidence/ACT-CLINEMM-IWAD-01-C11-COMPARATOR-NEGATIVE-CONTROLS-AND-CANONICAL-CQ-CLOSURE-01`
const PROBE = `${EV}/probe`
const BUN = `${process.env.HOME}/.bun/bin/bun`
const sha256 = (s: string): string => createHash("sha256").update(s, "utf8").digest("hex")

const baseCorpusText = readFileSync(`${PROBE}/corpus-baseline.json`, "utf8")
const actualOracleText = readFileSync(
	`${REPO}/.factory/evidence/ACT-CLINEMM-IWAD-01-C10-C9-EXECUTION-CONTINUATION-AND-EXACT-QUALIFICATION-CLOSURE-01/c10-runtime-oracle.txt`,
	"utf8",
)
const tmp = mkdtempSync(join(tmpdir(), "iwad-c11-neg-"))

interface Case {
	label: string
	expected: "GREEN" | "RED"
	corpus: string
	oracle: string
	extraArgs?: string[]
}

const oracleLines = actualOracleText.split("\n")
const idx = (id: string) => oracleLines.findIndex((l) => l.includes(`id=${id}|`))

function oracleWithout(id: string): string {
	return oracleLines.filter((l) => !l.includes(`id=${id}|`)).join("\n")
}
function oracleWith(l: string, after: number): string {
	const copy = [...oracleLines]
	copy.splice(after, 0, l)
	return copy.join("\n")
}
function corpusWith(mutate: (c: { declaredRoster: string[]; rows: Array<Record<string, unknown>> }) => void): string {
	const c = JSON.parse(baseCorpusText) as { declaredRoster: string[]; rows: Array<Record<string, unknown>> }
	mutate(c)
	return `${JSON.stringify(c, null, 2)}\n`
}

const duplicateOracleLine = oracleLines[idx("R-F4A-P1")]!

const cases: Case[] = [
	{ label: "intact-baseline", expected: "GREEN", corpus: baseCorpusText, oracle: actualOracleText },
	{
		label: "negative-missing-corpus-row",
		expected: "RED",
		corpus: corpusWith((c) => {
			c.rows = c.rows.filter((r) => r.rowId !== "R-N2")
		}),
		oracle: actualOracleText,
	},
	{
		label: "negative-extra-corpus-row",
		expected: "RED",
		corpus: corpusWith((c) => {
			c.rows = [...c.rows, { ...c.rows[0], rowId: "R-EXTRA" }]
		}),
		oracle: actualOracleText,
	},
	{
		label: "negative-reorder-corpus-rows",
		expected: "RED",
		corpus: corpusWith((c) => {
			c.rows = [c.rows[1]!, c.rows[0]!, ...c.rows.slice(2)]
		}),
		oracle: actualOracleText,
	},
	{
		label: "negative-paired-deletion-corpus-and-oracle",
		expected: "RED",
		corpus: corpusWith((c) => {
			c.rows = c.rows.filter((r) => r.rowId !== "R-N1")
			c.declaredRoster = c.declaredRoster.filter((r) => r !== "R-N1")
		}),
		oracle: oracleWithout("R-N1"),
	},
	{
		label: "negative-duplicate-corpus-rowid",
		expected: "RED",
		corpus: corpusWith((c) => {
			c.rows = [...c.rows, c.rows[4]!]
		}),
		oracle: actualOracleText,
	},
	{
		label: "negative-duplicate-oracle-row",
		expected: "RED",
		corpus: baseCorpusText,
		oracle: oracleWith(duplicateOracleLine, idx("R-F4A-P1")),
	},
	{
		label: "negative-oracle-reorder",
		expected: "RED",
		corpus: baseCorpusText,
		oracle: [oracleLines[0]!, oracleLines[2]!, oracleLines[1]!, ...oracleLines.slice(3)].join("\n"),
	},
	{
		label: "negative-trailing-oracle-data",
		expected: "RED",
		corpus: baseCorpusText,
		oracle: `${actualOracleText}TRAILING NOISE\n`,
	},
	{
		label: "negative-foreign-provenance-corpus",
		expected: "RED",
		corpus: baseCorpusText,
		oracle: actualOracleText,
		extraArgs: [
			"--corpus-sha256",
			"0000000000000000000000000000000000000000000000000000000000000000",
		],
	},
	{
		label: "negative-wrong-semantic-value-valid-provenance",
		expected: "RED",
		corpus: baseCorpusText,
		oracle: actualOracleText.replace(
			"IWAD01C10|id=R-N1|genuine=true|select=unique:root|attempted=false|credited=none|admits=false",
			"IWAD01C10|id=R-N1|genuine=true|select=unique:root|attempted=true|credited=owner:root|admits=true",
		),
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
	const args = [
		"iwad01c10.runtime-comparison.ts",
		corpusPath,
		oraclePath,
		receiptPath,
		...(c.extraArgs ?? []),
	]
	let exit = 0
	let verdict = "?"
	try {
		const out = execFileSync(BUN, args, { cwd: VER, encoding: "utf8" })
		verdict = (JSON.parse(out.trim()) as { verdict: string }).verdict
	} catch (e) {
		const err = e as { status?: number; stdout?: string }
		exit = err.status ?? 2
		const m = /"verdict":"(\w+)"/.exec(err.stdout ?? "")
		if (m) verdict = m[1]!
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
		corpusSha256: sha256(c.corpus),
		oracleSha256: sha256(c.oracle),
	})
	console.log(`${ok ? "OK " : "FAIL"} ${c.label}: expected=${c.expected} exit=${exit} verdict=${verdict}`)
}

const report = {
	schema: "iwad01c11.comparator.negatives.report.v1",
	fixtureClass: "SYNTHETIC_COMPARATOR_PROBE_FIXTURES (not runtime evidence)",
	comparator: "iwad01c10.runtime-comparison.ts (C11 strict admission correction)",
	actualOracleSha256: sha256(actualOracleText),
	caseCount: results.length,
	allAsExpected: allOk,
	results,
}
writeFileSync(`${PROBE}/comparator-negatives-report.json`, `${JSON.stringify(report, null, 2)}\n`, "utf8")
console.log(JSON.stringify({ caseCount: results.length, allAsExpected: allOk }))
process.exit(allOk ? 0 : 1)
