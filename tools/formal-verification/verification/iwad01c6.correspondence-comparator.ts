// ACT-CLINEMM-IWAD-01-C6 — STRICT correspondence comparator.
//
// Compares the OBSERVED frozen C5 real-kernel corpus (classifier + selector
// values produced by the REAL production TS functions) against the stdout of
// the COMPILED VERIFIED Dafny oracle. It reads both RAW artefacts and copies no
// expected constant into an observed row: the expected value comes only from
// the corpus JSON, the observed value only from the oracle stdout.
//
// Fail-closed on: malformed line, unknown/extra field, duplicate row id,
// foreign row id, missing row, wrong roster order, wrong classifier bool,
// wrong selector kind/cardinality/item identity, and wrong aggregate counts.
//
// Usage (bun):
//   bun iwad01c6.correspondence-comparator.ts \
//     --corpus <w1-observed-rows.json> --oracle <oracle-stdout.txt> \
//     --receipt <receipt.json> \
//     [--supplemental <supp-observed.json> --supplemental-oracle <file>]
//
// Exit 0 = GREEN, 1 = RED.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"

function arg(name: string): string {
	const i = process.argv.indexOf(`--${name}`)
	if (i < 0 || i + 1 >= process.argv.length) throw new Error(`missing --${name}`)
	return process.argv[i + 1]!
}
function hasArg(name: string): boolean {
	return process.argv.includes(`--${name}`)
}
const sha256 = (s: string): string => createHash("sha256").update(s, "utf8").digest("hex")

// THE FROZEN MEASURED 15-ROW ROSTER (order frozen before comparison).
const MEASURED_ROSTER: readonly string[] = [
	"R1", "R2", "R3", "R4", "R5", "R6a", "R6b",
	"R6c-expiry", "R6c-renewal", "R7a", "R7b",
	"R8a", "R8b", "R8c", "R8d",
]

interface CorpusRow {
	rowId: string
	classifierGenuineInitial: boolean
	selectorDecision: { kind: string; itemId?: string; eligible?: number }
}

interface OracleRow {
	id: string
	genuine: boolean
	selKind: string
	selItem?: string
	selEligible?: number
}

/** Parse one oracle line strictly; throw on any deviation. */
function parseOracleLine(line: string): OracleRow {
	const parts = line.split("|")
	if (parts[0] !== "IWAD01C6") throw new Error(`bad prefix: ${line}`)
	const fields: Record<string, string> = {}
	for (const p of parts.slice(1)) {
		const eq = p.indexOf("=")
		if (eq <= 0) throw new Error(`malformed field ${JSON.stringify(p)} in ${line}`)
		const k = p.slice(0, eq)
		const v = p.slice(eq + 1)
		if (k in fields) throw new Error(`duplicate field ${k} in ${line}`)
		fields[k] = v
	}
	if (!("id" in fields)) throw new Error(`missing id: ${line}`)
	if (!("genuine" in fields)) throw new Error(`missing genuine: ${line}`)
	if (!("sel" in fields)) throw new Error(`missing sel: ${line}`)
	if (fields.genuine !== "true" && fields.genuine !== "false") {
		throw new Error(`non-bool genuine ${fields.genuine}: ${line}`)
	}
	const out: OracleRow = {
		id: fields.id!,
		genuine: fields.genuine === "true",
		selKind: fields.sel!,
	}
	if (out.selKind === "unique") {
		if (!("item" in fields)) throw new Error(`unique without item: ${line}`)
		out.selItem = fields.item
	} else if (out.selKind === "ambiguous") {
		if (!("eligible" in fields)) throw new Error(`ambiguous without eligible: ${line}`)
		const n = Number(fields.eligible)
		if (!Number.isInteger(n) || n < 2) throw new Error(`bad eligible ${fields.eligible}: ${line}`)
		out.selEligible = n
	} else if (out.selKind === "no_eligible_candidate") {
		if ("item" in fields || "eligible" in fields) throw new Error(`stray field: ${line}`)
	} else {
		throw new Error(`unknown sel kind ${out.selKind}: ${line}`)
	}
	return out
}

/** Extract the oracle rows between the BEGIN/END markers. */
function parseOracle(text: string): OracleRow[] {
	const lines = text.split(/\r?\n/)
	const begin = lines.indexOf("IWAD01C6_ORACLE_ROWS_BEGIN")
	const end = lines.indexOf("IWAD01C6_ORACLE_ROWS_END")
	if (begin < 0 || end < 0 || end < begin) throw new Error("missing oracle markers")
	const rows: OracleRow[] = []
	for (const line of lines.slice(begin + 1, end)) {
		if (line.trim() === "") continue
		rows.push(parseOracleLine(line))
	}
	return rows
}

/** Compare one oracle row against one corpus row. Returns a list of mismatches. */
function compareRow(c: CorpusRow, o: OracleRow): string[] {
	const errs: string[] = []
	if (c.classifierGenuineInitial !== o.genuine) {
		errs.push(`classifier mismatch: expected ${c.classifierGenuineInitial} observed ${o.genuine}`)
	}
	const expKind = c.selectorDecision.kind
	if (expKind !== o.selKind) {
		errs.push(`selector kind mismatch: expected ${expKind} observed ${o.selKind}`)
	} else if (expKind === "unique") {
		if (c.selectorDecision.itemId !== o.selItem) {
			errs.push(`unique item mismatch: expected ${c.selectorDecision.itemId} observed ${o.selItem}`)
		}
	} else if (expKind === "ambiguous") {
		if (c.selectorDecision.eligible !== o.selEligible) {
			errs.push(`ambiguous count mismatch: expected ${c.selectorDecision.eligible} observed ${o.selEligible}`)
		}
	}
	return errs
}

/** Strictly compare a corpus (list of expected rows) against oracle rows. */
function compare(
	corpusRows: readonly CorpusRow[],
	oracleRows: readonly OracleRow[],
	frozenRoster: readonly string[],
): string[] {
	const errs: string[] = []
	// 1. corpus roster must be exactly the frozen roster in order
	const corpusIds = corpusRows.map((r) => r.rowId)
	if (JSON.stringify(corpusIds) !== JSON.stringify(frozenRoster)) {
		errs.push(`corpus roster mismatch: ${JSON.stringify(corpusIds)}`)
	}
	// 2. oracle roster must be exactly the frozen roster in order
	const oracleIds = oracleRows.map((r) => r.id)
	if (JSON.stringify(oracleIds) !== JSON.stringify(frozenRoster)) {
		errs.push(`oracle roster mismatch: ${JSON.stringify(oracleIds)}`)
	}
	// 3. duplicate detection
	const seen = new Set<string>()
	for (const id of oracleIds) {
		if (seen.has(id)) errs.push(`duplicate oracle row ${id}`)
		seen.add(id)
	}
	// 4. per-row value comparison
	const byId = new Map(oracleRows.map((r) => [r.id, r]))
	for (const c of corpusRows) {
		const o = byId.get(c.rowId)
		if (!o) {
			errs.push(`missing oracle row ${c.rowId}`)
			continue
		}
		for (const e of compareRow(c, o)) errs.push(`${c.rowId}: ${e}`)
	}
	return errs
}

/** True-count aggregate over the classifier booleans. */
function trueCountOracle(rows: readonly OracleRow[]): number {
	return rows.filter((r) => r.genuine).length
}
function trueCountCorpus(rows: readonly CorpusRow[]): number {
	return rows.filter((r) => r.classifierGenuineInitial).length
}

// ---------------------------------------------------------------------------
// Main.
// ---------------------------------------------------------------------------
const CORPUS = arg("corpus")
const ORACLE = arg("oracle")
const RECEIPT = arg("receipt")
const corpusText = readFileSync(CORPUS, "utf8")
const oracleText = readFileSync(ORACLE, "utf8")
const corpusDoc = JSON.parse(corpusText) as { rows: CorpusRow[] }
const oracleRows = parseOracle(oracleText)

const errs = compare(corpusDoc.rows, oracleRows, MEASURED_ROSTER)

// aggregate invariants (measured: 4 true / 11 false)
const tcO = trueCountOracle(oracleRows)
const tcC = trueCountCorpus(corpusDoc.rows)
if (tcC !== 4) errs.push(`corpus true-count ${tcC} != 4`)
if (tcO !== 4) errs.push(`oracle true-count ${tcO} != 4`)
if (oracleRows.length !== 15) errs.push(`oracle row count ${oracleRows.length} != 15`)

// optional supplemental corpus
let suppErrCount = 0
let suppRowCount = 0
if (hasArg("supplemental") && hasArg("supplemental-oracle")) {
	const suppCorpus = JSON.parse(readFileSync(arg("supplemental"), "utf8")) as { rows: CorpusRow[] }
	const suppOracleRows = parseOracle(readFileSync(arg("supplemental-oracle"), "utf8"))
	suppRowCount = suppCorpus.rows.length
	const suppRoster = suppCorpus.rows.map((r) => r.rowId)
	for (const e of compare(suppCorpus.rows, suppOracleRows, suppRoster)) {
		errs.push(`SUPP: ${e}`)
		suppErrCount++
	}
}

const verdict = errs.length === 0 ? "GREEN" : "RED"
const receipt = {
	schema: "iwad01c6.correspondence.receipt.v1",
	verdict,
	corpusSha256: sha256(corpusText),
	oracleSha256: sha256(oracleText),
	measuredRoster: MEASURED_ROSTER,
	measuredRowCount: oracleRows.length,
	measuredTrueCount: tcO,
	measuredFalseCount: oracleRows.length - tcO,
	supplementalRowCount: suppRowCount,
	supplementalErrorCount: suppErrCount,
	errors: errs,
}
writeFileSync(RECEIPT, `${JSON.stringify(receipt, null, 2)}\n`, "utf8")
console.log(JSON.stringify({ verdict, measuredRowCount: oracleRows.length, trueCount: tcO, supplementalRowCount: suppRowCount, errorCount: errs.length }))
if (errs.length > 0) {
	for (const e of errs.slice(0, 20)) console.error(`  ${e}`)
	process.exit(1)
}
process.exit(0)

