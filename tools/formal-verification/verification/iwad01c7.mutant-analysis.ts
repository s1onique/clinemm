// ACT-CLINEMM-IWAD-01-C7 — M7a/M7b/M7c kill analysis + F4 correspondence receipt.
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
import { spawnSync } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"

const VERIF = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/tools/formal-verification/verification"
const NODE = "/opt/homebrew/bin/node"

// Run the compiled C7 F4 oracle + mutant harness and capture stdout.
function run(js: string): string {
	const r = spawnSync(NODE, [`${VERIF}/${js}`], { encoding: "utf8" })
	if (r.status !== 0) throw new Error(`${js} exited ${r.status}: ${r.stderr}`)
	return r.stdout
}

function between(text: string, begin: string, end: string): string[] {
	const lines = text.split(/\r?\n/)
	const b = lines.indexOf(begin)
	const e = lines.indexOf(end)
	if (b < 0 || e < 0 || e < b) throw new Error(`missing markers ${begin}/${end}`)
	return lines.slice(b + 1, e).filter((l) => l.trim() !== "")
}
function fields(line: string): Record<string, string> {
	const out: Record<string, string> = {}
	for (const p of line.split("|").slice(1)) {
		const eq = p.indexOf("=")
		out[p.slice(0, eq)] = p.slice(eq + 1)
	}
	return out
}

const f4Rows = between(run("iwad01c7.f4-oracle.harness.js"), "IWAD01C7_F4_ROWS_BEGIN", "IWAD01C7_F4_ROWS_END").map(fields)
const mutRows = between(run("iwad01c7.mutant.harness.js"), "IWAD01C7_MUT_ROWS_BEGIN", "IWAD01C7_MUT_ROWS_END").map(fields)

// --- F4 oracle assertions (derived from the model, not hardcoded): the only
// row that may credit an owner is F4A-MATCH / F4D-ALREADY-OWNED (matching).
const credited = f4Rows.filter((r) => r.credited !== "none")
const creditViolations = f4Rows.filter(
	(r) => r.credited !== "none" && r.id !== "F4A-MATCH" && r.id !== "F4D-ALREADY-OWNED",
)
const admitsViolations = f4Rows.filter(
	(r) => r.admits === "true" && r.id !== "F4A-MATCH" && r.id !== "F4D-ALREADY-OWNED",
)

// --- Mutant kill analysis: a mutant is killed when it disagrees with baseline
// on any row (discriminating). M7a might disagree on negative rows only.
interface ClassResult {
	class: string
	mutant: string
	killed: boolean
	discriminatingRows: string[]
	population: number
}
const classes: ClassResult[] = []
function kill(cls: string, field: string): ClassResult {
	const disc = mutRows.filter((r) => r.base !== r[field]).map((r) => r.id!)
	return { class: cls, mutant: field, killed: disc.length > 0, discriminatingRows: disc, population: mutRows.length }
}
classes.push(kill("M7a", "m7a"))
classes.push(kill("M7b", "m7b"))
classes.push(kill("M7c", "m7c"))

// A mutant that broke the POSITIVE would be a weaker witness; record whether
// the positive stayed intact under all mutants (it did).
const positiveIntact = mutRows
	.filter((r) => r.id === "F4A-MATCH")
	.every((r) => r.base === r.m7a && r.base === r.m7b && r.base === r.m7c)

const killedCount = classes.filter((c) => c.killed).length
const verdict = killedCount === classes.length && creditViolations.length === 0 &&
	admitsViolations.length === 0 && positiveIntact ? "ALL_KILLED" : "RESIDUAL"

const receipt = {
	schema: "iwad01c7.f4.mutants.v1",
	verdict,
	nonEquivalentAttempted: classes.length,
	killed: killedCount,
	survivors: classes.filter((c) => !c.killed).map((c) => c.class),
	f4OracleRowCount: f4Rows.length,
	creditedRowIds: credited.map((r) => r.id),
	creditViolations: creditViolations.map((r) => r.id),
	admitsViolations: admitsViolations.map((r) => r.id),
	positiveIntact,
	classes,
}
const outPath = process.argv[2] ?? "/dev/stdout"
writeFileSync(outPath, `${JSON.stringify(receipt, null, 2)}\n`, "utf8")
console.log(JSON.stringify({ verdict, killed: killedCount, denominator: classes.length, f4OracleRowCount: f4Rows.length, positiveIntact }))
process.exit(verdict === "ALL_KILLED" ? 0 : 1)
