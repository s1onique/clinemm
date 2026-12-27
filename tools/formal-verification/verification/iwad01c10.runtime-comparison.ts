// ACT-CLINEMM-IWAD-01-C10 (C9 P1b/W1) — COMPILED RUNTIME CORRESPONDENCE COMPARATOR.
//
// Compares the COMPILED verified C7 `EnsureInitialC7` output over the MEASURED
// runtime rows against the independently observed runtime facts of the same
// rows. A mutation/ablation or a missing row must be REJECTED.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
// Usage: bun iwad01c10.runtime-comparison.ts <corpus.json> <oracle-stdout.txt> <receipt.json>
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"

const DECLARED_ROSTER = ["R-F4A-P1", "R-F4A-P2", "R-F4C-bind", "R-F4D-owned", "R-N1", "R-N2"] as const

const [, , corpusPath, oraclePath, receiptPath] = process.argv
if (!corpusPath || !oraclePath || !receiptPath) {
	throw new Error("usage: <corpus.json> <oracle-stdout.txt> <receipt.json>")
}
const sha256 = (s: string): string => createHash("sha256").update(s, "utf8").digest("hex")

const corpusText = readFileSync(corpusPath, "utf8")
const oracleText = readFileSync(oraclePath, "utf8")
const corpus = JSON.parse(corpusText) as {
	schema?: string
	declaredRoster?: string[]
	rows?: Array<Record<string, unknown>>
}
const fails: string[] = []
if (corpus.schema !== "iwad01c9.runtime.corpus.v1") fails.push(`corpus schema ${String(corpus.schema)}`)
const rows = (corpus.rows ?? []) as Array<Record<string, unknown>>
if (JSON.stringify(rows.map((r) => r.rowId)) !== JSON.stringify(DECLARED_ROSTER)) {
	fails.push("corpus roster mismatch")
}

// Parse the compiled oracle stdout strictly.
const lines = oracleText.split(/\r?\n/)
const begin = lines.indexOf("IWAD01C10_RUNTIME_ROWS_BEGIN")
const end = lines.indexOf("IWAD01C10_RUNTIME_ROWS_END")
if (begin < 0 || end < 0 || end < begin) throw new Error("missing compiled-oracle markers")
const oracle: Record<string, Record<string, string>> = {}
for (let i = begin + 1; i < end; i++) {
	const line = lines[i]!
	if (line.trim() === "") continue
	if (!line.startsWith("IWAD01C10|")) throw new Error(`malformed oracle row ${line}`)
	const fields: Record<string, string> = {}
	for (const part of line.split("|").slice(1)) {
		const eq = part.indexOf("=")
		fields[part.slice(0, eq)] = part.slice(eq + 1)
	}
	oracle[fields.id!] = fields
}
if (JSON.stringify(Object.keys(oracle)) !== JSON.stringify(DECLARED_ROSTER)) {
	fails.push(`oracle roster mismatch: ${JSON.stringify(Object.keys(oracle))}`)
}

function ownerTag(v: string | null | undefined): string {
	return v === null || v === undefined ? "none" : `owner:${v}`
}

const perRow: Array<Record<string, unknown>> = []
for (const row of rows) {
	const id = row.rowId as string
	const o = oracle[id]
	if (!o) continue
	const admissions = (row.admissions ?? []) as Array<{ toolName: string; skipped: boolean; ownerAtAdmission: string | null }>
	const gitAdmission = admissions.find((a) => a.toolName === "inspect_git")
	if (!gitAdmission) fails.push(`${id}: no inspect_git admission observed`)
	const observedOwner = (row.committedActiveItemId ?? null) as string | null
	const observedAttempted = (row.hostAllocationCommitsAtFirstDispatch as number) > 0
	const observedAdmits = gitAdmission ? gitAdmission.skipped === false : false
	const observedGenuine = row.beforeStateGenuineInitial === true
	const observedSelect = row.selectedCandidate === null || row.selectedCandidate === undefined
		? "none"
		: `unique:${String(row.selectedCandidate)}`

	const checks: Array<[string, string, string]> = [
		["genuine", o.genuine ?? "?", String(observedGenuine)],
		["select", o.select ?? "?", observedSelect],
		["attempted", o.attempted ?? "?", String(observedAttempted)],
		["credited", o.credited ?? "?", ownerTag(observedOwner)],
		["admits", o.admits ?? "?", String(observedAdmits)],
	]
	const rowFails: string[] = []
	for (const [field, modeled, observed] of checks) {
		if (modeled !== observed) rowFails.push(`${field}: modeled=${modeled} observed=${observed}`)
	}
	for (const f of rowFails) fails.push(`${id}: ${f}`)
	perRow.push({ rowId: id, modeled: o, observed: { genuine: observedGenuine, select: observedSelect, attempted: observedAttempted, credited: ownerTag(observedOwner), admits: observedAdmits }, verdict: rowFails.length === 0 ? "MATCH" : "MISMATCH", failures: rowFails })
}

const verdict = fails.length === 0 ? "GREEN" : "RED"
const receipt = {
	schema: "iwad01c10.runtime.comparison.receipt.v1",
	verdict,
	declaredRoster: DECLARED_ROSTER,
	corpusSha256: sha256(corpusText),
	oracleSha256: sha256(oracleText),
	rowCount: perRow.length,
	perRow,
	failures: fails,
}
writeFileSync(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`, "utf8")
console.log(JSON.stringify({ verdict, rowCount: perRow.length, failureCount: fails.length }))
if (fails.length > 0) {
	for (const f of fails) console.error(`  ${f}`)
	process.exit(1)
}
process.exit(0)
