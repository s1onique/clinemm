// ACT-CLINEMM-IWAD-01-C6 — M1–M7 semantic-mutant KILL analysis.
//
// Reads the mutant harness stdout (baseline + M1..M7 outcomes over the observed
// snapshots and F4 controls) and computes, per class, the DISCRIMINATING rows
// where the mutant disagrees with the verified baseline (killed) or not.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
import { readFileSync, writeFileSync } from "node:fs"

function arg(name: string): string {
	const i = process.argv.indexOf(`--${name}`)
	if (i < 0 || i + 1 >= process.argv.length) throw new Error(`missing --${name}`)
	return process.argv[i + 1]!
}
const ROWS = arg("rows")
const RECEIPT = arg("receipt")

const text = readFileSync(ROWS, "utf8").split(/\r?\n/)
const begin = text.indexOf("IWAD01C6_MUT_ROWS_BEGIN")
const end = text.indexOf("IWAD01C6_MUT_ROWS_END")
if (begin < 0 || end < 0) throw new Error("missing mutant markers")

const mutRows: Array<Record<string, string>> = []
const f4Rows: Array<Record<string, string>> = []
for (const line of text.slice(begin + 1, end)) {
	if (line.trim() === "") continue
	const parts = line.split("|")
	const kind = parts[0]
	const fields: Record<string, string> = {}
	for (const p of parts.slice(1)) {
		const eq = p.indexOf("=")
		if (eq <= 0) throw new Error(`malformed field ${p}`)
		fields[p.slice(0, eq)] = p.slice(eq + 1)
	}
	if (kind === "MUT") mutRows.push(fields)
	else if (kind === "F4") f4Rows.push(fields)
	else throw new Error(`unknown row kind ${kind}`)
}

interface ClassResult {
	class: string
	mutant: string
	killed: boolean
	discriminatingRows: string[]
	population: number
}
const results: ClassResult[] = []

function boolKill(cls: string, field: string): ClassResult {
	const disc: string[] = []
	for (const r of mutRows) {
		if (r.base !== r[field]) disc.push(r.id!)
	}
	return { class: cls, mutant: field, killed: disc.length > 0, discriminatingRows: disc, population: mutRows.length }
}
function selKill(cls: string): ClassResult {
	const disc: string[] = []
	for (const r of mutRows) {
		if (r.baseSel !== r.m6) disc.push(r.id!)
	}
	return { class: cls, mutant: "m6", killed: disc.length > 0, discriminatingRows: disc, population: mutRows.length }
}
results.push(boolKill("M1", "m1"))
results.push(boolKill("M2", "m2"))
results.push(boolKill("M3", "m3"))
results.push(boolKill("M4", "m4"))
results.push(boolKill("M5", "m5"))
results.push(selKill("M6"))
// M7 over F4 controls
const m7Disc: string[] = []
for (const r of f4Rows) {
	if (r.baseOwner !== r.m7Owner) m7Disc.push(r.id!)
}
results.push({ class: "M7", mutant: "m7Ensure", killed: m7Disc.length > 0, discriminatingRows: m7Disc, population: f4Rows.length })

const killedCount = results.filter((r) => r.killed).length
const equivalenceExcluded: string[] = []
const invalid: string[] = []
const nonEquivalentDenominator = results.length
const verdict = killedCount === nonEquivalentDenominator ? "ALL_KILLED" : "SURVIVORS"
const receipt = {
	schema: "iwad01c6.mutants.v1",
	verdict,
	nonEquivalentAttempted: nonEquivalentDenominator,
	killed: killedCount,
	survivors: results.filter((r) => !r.killed).map((r) => r.class),
	equivalentExcluded: equivalenceExcluded,
	invalid,
	classes: results,
}
writeFileSync(RECEIPT, `${JSON.stringify(receipt, null, 2)}\n`, "utf8")
console.log(JSON.stringify({ verdict, killed: killedCount, denominator: nonEquivalentDenominator, classes: results.map((r) => ({ class: r.class, killed: r.killed, disc: r.discriminatingRows.length })) }))
process.exit(verdict === "ALL_KILLED" ? 0 : 1)
