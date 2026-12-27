// ACT-CLINEMM-IWAD-01-C10 (C9 P1b/W1) — COMPILED RUNTIME CORRESPONDENCE COMPARATOR.
// ACT-CLINEMM-IWAD-01-C11 — STRICT ADMISSION CORRECTION (C10-1).
//
// Compares the COMPILED verified C7 `EnsureInitialC7` output over the MEASURED
// runtime rows against the independently observed runtime facts of the same
// rows. A mutation/ablation or a missing row must be REJECTED.
//
// C11 bounded correction (qualification-only) closes the two executably
// reproduced C10-1 defects:
//   * the oracle map silently OVERWROTE duplicate ids (last-wins) and never
//     rejected a duplicate row — the oracle is now parsed into an ORDERED list
//     whose ids must be DISTINCT and exactly equal to the frozen roster;
//   * `corpus.declaredRoster` was read but NEVER validated — it is now required
//     to be a distinct string array exactly equal to the frozen roster, and the
//     population must be complete (no missing/extra/reorder/paired deletion).
// The oracle parser additionally rejects unknown/duplicate fields, malformed
// values, non-bool flags, duplicate envelopes and trailing/leading data.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
// Usage: bun iwad01c10.runtime-comparison.ts <corpus.json> <oracle-stdout.txt> <receipt.json> \
//          [--corpus-sha256 <hex>] [--oracle-sha256 <hex>]
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"

const DECLARED_ROSTER = ["R-F4A-P1", "R-F4A-P2", "R-F4C-bind", "R-F4D-owned", "R-N1", "R-N2"] as const

function optArg(name: string): string | undefined {
	const i = process.argv.indexOf(`--${name}`)
	if (i < 0 || i + 1 >= process.argv.length) return undefined
	return process.argv[i + 1]
}

const positional = process.argv
	.slice(2)
	.filter((a, i, arr) => !a.startsWith("--") && (i === 0 || !arr[i - 1]!.startsWith("--")))
const [corpusPath, oraclePath, receiptPath] = positional
if (!corpusPath || !oraclePath || !receiptPath) {
	throw new Error(
		"usage: <corpus.json> <oracle-stdout.txt> <receipt.json> [--corpus-sha256 <hex>] [--oracle-sha256 <hex>]",
	)
}
const sha256 = (s: string): string => createHash("sha256").update(s, "utf8").digest("hex")

const corpusText = readFileSync(corpusPath, "utf8")
const oracleText = readFileSync(oraclePath, "utf8")
const fails: string[] = []

// Provenance binding (custody, NOT a substitute for the semantic roster witness).
if (optArg("corpus-sha256") !== undefined) {
	const expected = optArg("corpus-sha256")!
	const actual = sha256(corpusText)
	if (actual !== expected) fails.push(`corpus provenance sha256 mismatch: got ${actual} expected ${expected}`)
}
if (optArg("oracle-sha256") !== undefined) {
	const expected = optArg("oracle-sha256")!
	const actual = sha256(oracleText)
	if (actual !== expected) fails.push(`oracle provenance sha256 mismatch: got ${actual} expected ${expected}`)
}

// ---------------------------------------------------------------------------
// Corpus admission — strict envelope, strict declared roster, strict rows.
// ---------------------------------------------------------------------------
let corpusDoc: { schema?: unknown; declaredRoster?: unknown; rows?: unknown } = {}
try {
	corpusDoc = JSON.parse(corpusText) as typeof corpusDoc
} catch (e) {
	fails.push(`corpus parse error: ${(e as Error).message}`)
}
if (corpusDoc.schema !== "iwad01c9.runtime.corpus.v1") fails.push(`corpus schema ${String(corpusDoc.schema)}`)

// declaredRoster MUST be a distinct string array exactly equal to the frozen
// independent roster (the C10 defect: it was read but never validated).
if (!Array.isArray(corpusDoc.declaredRoster)) {
	fails.push("corpus declaredRoster missing or not an array")
} else {
	const declared = corpusDoc.declaredRoster as unknown[]
	if (!declared.every((v) => typeof v === "string" && (v as string).length > 0)) {
		fails.push("corpus declaredRoster must be non-empty strings")
	} else {
		const declaredStrings = declared as string[]
		if (new Set(declaredStrings).size !== declaredStrings.length) {
			fails.push(`corpus declaredRoster has duplicate ids: ${JSON.stringify(declaredStrings)}`)
		}
		if (JSON.stringify(declaredStrings) !== JSON.stringify(DECLARED_ROSTER)) {
			fails.push(
				`corpus declaredRoster mismatch: got ${JSON.stringify(declaredStrings)} expected ${JSON.stringify(DECLARED_ROSTER)}`,
			)
		}
	}
}

const rows = Array.isArray(corpusDoc.rows) ? (corpusDoc.rows as Array<Record<string, unknown>>) : []
if (!Array.isArray(corpusDoc.rows)) fails.push("corpus rows missing or not an array")
const corpusIds = rows.map((r) => (typeof r === "object" && r !== null ? (r.rowId as unknown) : undefined))
if (!corpusIds.every((v) => typeof v === "string" && (v as string).length > 0)) {
	fails.push("corpus row missing non-empty string rowId")
}
const corpusIdStrings = corpusIds as string[]
if (new Set(corpusIdStrings).size !== corpusIdStrings.length) {
	fails.push(`corpus has duplicate rowId: ${JSON.stringify(corpusIdStrings)}`)
}
if (JSON.stringify(corpusIdStrings) !== JSON.stringify(DECLARED_ROSTER)) {
	fails.push(`corpus roster mismatch: got ${JSON.stringify(corpusIdStrings)} expected ${JSON.stringify(DECLARED_ROSTER)}`)
}


interface OracleFields {
	id: string
	genuine: boolean
	select: string
	attempted: boolean
	credited: string
	admits: boolean
}
const ORACLE_KEYS = ["id", "genuine", "select", "attempted", "credited", "admits"] as const
const oracleRows: OracleFields[] = []

// ---------------------------------------------------------------------------
// Oracle admission — strict ordered parse; duplicate ids are REJECTED (never
// last-wins), duplicate envelopes rejected, trailing/leading data rejected.
// ---------------------------------------------------------------------------
const lines = oracleText.split(/\r?\n/)
const begins = lines.reduce<number[]>((acc, l, i) => (l === "IWAD01C10_RUNTIME_ROWS_BEGIN" ? [...acc, i] : acc), [])
const ends = lines.reduce<number[]>((acc, l, i) => (l === "IWAD01C10_RUNTIME_ROWS_END" ? [...acc, i] : acc), [])
if (begins.length !== 1 || ends.length !== 1) {
	fails.push(`oracle envelope: expected exactly one BEGIN and one END marker (got ${begins.length}/${ends.length})`)
} else {
	const begin = begins[0]!
	const end = ends[0]!
	if (end < begin) {
		fails.push("oracle envelope: END before BEGIN")
	} else {
		for (const l of lines.slice(0, begin)) {
			if (l.trim() !== "") {
				fails.push("oracle envelope: unexpected data before BEGIN")
				break
			}
		}
		for (const l of lines.slice(end + 1)) {
			if (l.trim() !== "") {
				fails.push("oracle envelope: unexpected trailing data after END")
				break
			}
		}
		for (let i = begin + 1; i < end; i++) {
			const line = lines[i]!
			if (line.trim() === "") continue
			if (!line.startsWith("IWAD01C10|")) {
				fails.push(`oracle row malformed (bad prefix) at line ${i + 1}: ${JSON.stringify(line)}`)
				continue
			}
			const fields: Record<string, string> = {}
			let ok = true
			for (const part of line.split("|").slice(1)) {
				const eq = part.indexOf("=")
				if (eq <= 0) {
					fails.push(`oracle row malformed field at line ${i + 1}: ${JSON.stringify(part)}`)
					ok = false
					break
				}
				const k = part.slice(0, eq)
				const v = part.slice(eq + 1)
				if (k in fields) {
					fails.push(`oracle row duplicate field ${k} at line ${i + 1}`)
					ok = false
					break
				}
				fields[k] = v
			}
			if (!ok) continue
			for (const k of Object.keys(fields)) {
				if (!(ORACLE_KEYS as readonly string[]).includes(k)) {
					fails.push(`oracle row unknown field ${JSON.stringify(k)} at line ${i + 1}`)
					ok = false
				}
			}
			for (const k of ORACLE_KEYS) {
				if (!(k in fields)) {
					fails.push(`oracle row missing required field ${k} at line ${i + 1}`)
					ok = false
				}
			}
			if (!ok) continue
			const asBool = (k: string): boolean | null => {
				if (fields[k] === "true") return true
				if (fields[k] === "false") return false
				fails.push(`oracle row non-bool ${k}=${String(fields[k])} at line ${i + 1}`)
				return null
			}
			const genuine = asBool("genuine")
			const attempted = asBool("attempted")
			const admits = asBool("admits")
			if (genuine === null || attempted === null || admits === null) continue
			const select = fields.select!
			if (!(select === "none" || select === "ambiguous" || /^unique:.+$/.test(select))) {
				fails.push(`oracle row invalid select=${JSON.stringify(select)} at line ${i + 1}`)
				continue
			}
			const credited = fields.credited!
			if (!(credited === "none" || /^owner:.+$/.test(credited))) {
				fails.push(`oracle row invalid credited=${JSON.stringify(credited)} at line ${i + 1}`)
				continue
			}
			if (fields.id!.length === 0) {
				fails.push(`oracle row empty id at line ${i + 1}`)
				continue
			}
			oracleRows.push({ id: fields.id!, genuine, select, attempted, credited, admits })
		}
	}
}
// Distinct oracle ids (the C10 defect: duplicate ids were silently overwritten).
{
	const seen = new Set<string>()
	for (const o of oracleRows) {
		if (seen.has(o.id)) fails.push(`oracle has duplicate id ${o.id}`)
		seen.add(o.id)
	}
}
if (JSON.stringify(oracleRows.map((o) => o.id)) !== JSON.stringify(DECLARED_ROSTER)) {
	fails.push(
		`oracle roster mismatch: got ${JSON.stringify(oracleRows.map((o) => o.id))} expected ${JSON.stringify(DECLARED_ROSTER)}`,
	)
}
const oracle: Record<string, OracleFields> = Object.fromEntries(oracleRows.map((o) => [o.id, o]))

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
	// C11 (C10-2): `attempted` is the ACTUAL host-owned selection ATTEMPT
	// (invocation), NEVER inferred solely from a successful commit: a genuine
	// kernel-refused attempt commits nothing yet still latches the model. The
	// field is mandatory; its absence is a failure, not a silent false.
	const attemptsRaw = row.hostAllocationAttempts
	if (typeof attemptsRaw !== "number" || !Number.isInteger(attemptsRaw) || attemptsRaw < 0) {
		fails.push(`${id}: missing/invalid hostAllocationAttempts (attempt semantics require the actual attempt)`)
	}
	const observedAttempted =
		typeof attemptsRaw === "number" && Number.isInteger(attemptsRaw) && attemptsRaw > 0
	const observedAdmits = gitAdmission ? gitAdmission.skipped === false : false
	const observedGenuine = row.beforeStateGenuineInitial === true
	const observedSelect = row.selectedCandidate === null || row.selectedCandidate === undefined
		? "none"
		: `unique:${String(row.selectedCandidate)}`

	const checks: Array<[string, string, string]> = [
		["genuine", String(o.genuine), String(observedGenuine)],
		["select", o.select, observedSelect],
		["attempted", String(o.attempted), String(observedAttempted)],
		["credited", o.credited, ownerTag(observedOwner)],
		["admits", String(o.admits), String(observedAdmits)],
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
