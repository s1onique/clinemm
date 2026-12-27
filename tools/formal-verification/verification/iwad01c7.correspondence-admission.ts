// ACT-CLINEMM-IWAD-01-C7 — STRICT correspondence ADMISSION comparator (v7).
//
// Additive successor to iwad01c6.correspondence-comparator.ts. It closes the
// two C6 acceptance gaps identified by independent review:
//
//   P1-COMPLETE: the predecessor DERIVED the supplemental expected roster from
//   the supplied supplemental corpus and treated the supplemental inputs as
//   OPTIONAL. Jointly deleting a supplemental row from corpus+oracle, or
//   omitting the supplemental inputs, therefore passed GREEN.
//
// This comparator fixes BOTH by:
//   * freezing an INDEPENDENT supplemental roster (SUPPLEMENTAL_ROSTER, 10 rows,
//     independent of any compared document) and requiring corpus+oracle match;
//   * making --supplemental and --supplemental-oracle MANDATORY (fail-closed);
//   * validating distinct ids, typed required fields and exact ordered roster
//     for both measured and supplemental populations;
//   * optionally binding provenance sha256 of each input (custody, not a
//     substitute for the semantic roster witness);
//   * rejecting malformed/trailing oracle data.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE. Never alters the frozen C6 files.
//
// Usage (bun):
//   bun iwad01c7.correspondence-admission.ts \
//     --corpus <w1-observed-rows.json> --oracle <measured-oracle.txt> \
//     --supplemental <supp-observed.json> --supplemental-oracle <supp-oracle.txt> \
//     --receipt <receipt.json> \
//     [--corpus-sha256 <hex>] [--oracle-sha256 <hex>] \
//     [--supplemental-sha256 <hex>] [--supplemental-oracle-sha256 <hex>] \
//     [--ablate-independent-roster] [--ablate-mandatory-supplemental]
//
// Exit 0 = GREEN (admitted), 1 = RED (rejected).
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"

function optArg(name: string): string | undefined {
	const i = process.argv.indexOf(`--${name}`)
	if (i < 0 || i + 1 >= process.argv.length) return undefined
	return process.argv[i + 1]
}
function flag(name: string): boolean {
	return process.argv.includes(`--${name}`)
}
const sha256 = (s: string): string => createHash("sha256").update(s, "utf8").digest("hex")

// INDEPENDENT FROZEN ROSTERS (order frozen BEFORE comparison; never derived
// from any compared document).
const MEASURED_ROSTER: readonly string[] = [
	"R1", "R2", "R3", "R4", "R5", "R6a", "R6b",
	"R6c-expiry", "R6c-renewal", "R7a", "R7b",
	"R8a", "R8b", "R8c", "R8d",
]
const SUPPLEMENTAL_ROSTER: readonly string[] = [
	"SYN-foreign", "SYN-null", "SYN-bare", "SYN-wrongrev", "SYN-suffix",
	"SYN-restore", "SYN-empty", "SYN-nonroot-inprogress", "SYN-duplicate-root",
	"SYN-tampered-session",
]
const EXPECTED_MEASURED_TRUE = 4
const EXPECTED_SUPPLEMENTAL_TRUE = 0

type FailClass = "missing-input" | "schema" | "identity" | "semantic" | "provenance"
interface Fail {
	cls: FailClass
	msg: string
}
const fails: Fail[] = []
const addFail = (cls: FailClass, msg: string): void => {
	fails.push({ cls, msg })
}

interface SelectorDecision {
	kind: string
	itemId?: string
	eligible?: number
}
interface CorpusRow {
	rowId: string
	transition: string
	outcomeKind: string
	classifierGenuineInitial: boolean
	selectorDecision: SelectorDecision
}
interface OracleRow {
	id: string
	genuine: boolean
	selKind: string
	selItem?: string
	selEligible?: number
}

function validateCorpusRow(raw: unknown, where: string): CorpusRow | null {
	if (typeof raw !== "object" || raw === null) {
		addFail("schema", `${where}: row is not an object`)
		return null
	}
	const r = raw as Record<string, unknown>
	if (typeof r.rowId !== "string" || r.rowId.length === 0) {
		addFail("schema", `${where}: rowId must be a non-empty string`)
		return null
	}
	if (typeof r.classifierGenuineInitial !== "boolean") {
		addFail("schema", `${where}/${String(r.rowId)}: classifierGenuineInitial must be boolean`)
		return null
	}
	if (typeof r.transition !== "string" || r.transition.length === 0) {
		addFail("schema", `${where}/${String(r.rowId)}: transition must be a non-empty string`)
		return null
	}
	if (typeof r.outcomeKind !== "string" || r.outcomeKind.length === 0) {
		addFail("schema", `${where}/${String(r.rowId)}: outcomeKind must be a non-empty string`)
		return null
	}
	const sd = r.selectorDecision
	if (typeof sd !== "object" || sd === null) {
		addFail("schema", `${where}/${String(r.rowId)}: selectorDecision must be an object`)
		return null
	}
	const s = sd as Record<string, unknown>
	const kind = s.kind
	if (kind !== "unique" && kind !== "ambiguous" && kind !== "no_eligible_candidate") {
		addFail("schema", `${where}/${String(r.rowId)}: selectorDecision.kind invalid=${String(kind)}`)
		return null
	}
	if (kind === "unique") {
		if (typeof s.itemId !== "string" || s.itemId.length === 0) {
			addFail("schema", `${where}/${String(r.rowId)}: unique selector needs string itemId`)
			return null
		}
	} else if (kind === "ambiguous") {
		if (typeof s.eligible !== "number" || !Number.isInteger(s.eligible) || s.eligible < 2) {
			addFail("schema", `${where}/${String(r.rowId)}: ambiguous selector needs integer eligible>=2`)
			return null
		}
	} else {
		if (s.itemId !== undefined || s.eligible !== undefined) {
			addFail("schema", `${where}/${String(r.rowId)}: no_eligible_candidate must not carry itemId/eligible`)
			return null
		}
	}
	return {
		rowId: r.rowId,
		transition: r.transition,
		outcomeKind: r.outcomeKind,
		classifierGenuineInitial: r.classifierGenuineInitial,
		selectorDecision:
			kind === "unique"
				? { kind, itemId: s.itemId as string }
				: kind === "ambiguous"
					? { kind, eligible: s.eligible as number }
					: { kind },
	}
}

function parseOracleLine(line: string, where: string): OracleRow | null {
	const parts = line.split("|")
	if (parts[0] !== "IWAD01C6") {
		addFail("schema", `${where}: bad oracle prefix`)
		return null
	}
	const fields: Record<string, string> = {}
	for (const p of parts.slice(1)) {
		const eq = p.indexOf("=")
		if (eq <= 0) {
			addFail("schema", `${where}: malformed oracle field ${JSON.stringify(p)}`)
			return null
		}
		const k = p.slice(0, eq)
		const v = p.slice(eq + 1)
		if (k in fields) {
			addFail("schema", `${where}: duplicate oracle field ${k}`)
			return null
		}
		fields[k] = v
	}
	if (!("id" in fields)) { addFail("schema", `${where}: missing id`); return null }
	if (!("genuine" in fields)) { addFail("schema", `${where}: missing genuine`); return null }
	if (!("sel" in fields)) { addFail("schema", `${where}: missing sel`); return null }
	if (fields.genuine !== "true" && fields.genuine !== "false") {
		addFail("schema", `${where}: non-bool genuine=${fields.genuine}`)
		return null
	}
	const out: OracleRow = {
		id: fields.id!,
		genuine: fields.genuine === "true",
		selKind: fields.sel!,
	}
	if (out.selKind === "unique") {
		if (!("item" in fields)) { addFail("schema", `${where}: unique without item`); return null }
		out.selItem = fields.item
	} else if (out.selKind === "ambiguous") {
		if (!("eligible" in fields)) { addFail("schema", `${where}: ambiguous without eligible`); return null }
		const n = Number(fields.eligible)
		if (!Number.isInteger(n) || n < 2) { addFail("schema", `${where}: bad eligible=${fields.eligible}`); return null }
		out.selEligible = n
	} else if (out.selKind === "no_eligible_candidate") {
		if ("item" in fields || "eligible" in fields) {
			addFail("schema", `${where}: stray field in no_eligible_candidate`)
			return null
		}
	} else {
		addFail("schema", `${where}: unknown sel kind ${out.selKind}`)
		return null
	}
	return out
}

// Parse an oracle stdout file strictly, rejecting malformed + trailing data.
function parseOracle(text: string, where: string): OracleRow[] {
	const lines = text.split(/\r?\n/)
	const begins = lines.reduce<number[]>((a, l, i) => (l === "IWAD01C6_ORACLE_ROWS_BEGIN" ? [...a, i] : a), [])
	const ends = lines.reduce<number[]>((a, l, i) => (l === "IWAD01C6_ORACLE_ROWS_END" ? [...a, i] : a), [])
	if (begins.length !== 1 || ends.length !== 1) {
		addFail("schema", `${where}: expected exactly one BEGIN and one END marker (got ${begins.length}/${ends.length})`)
		return []
	}
	const begin = begins[0]!
	const end = ends[0]!
	if (end < begin) {
		addFail("schema", `${where}: END before BEGIN`)
		return []
	}
	for (const l of lines.slice(0, begin)) {
		if (l.trim() !== "") { addFail("schema", `${where}: unexpected data before BEGIN`); break }
	}
	for (const l of lines.slice(end + 1)) {
		if (l.trim() !== "") { addFail("schema", `${where}: unexpected trailing data after END`); break }
	}
	const rows: OracleRow[] = []
	for (let i = begin + 1; i < end; i++) {
		const line = lines[i]!
		if (line.trim() === "") continue
		const row = parseOracleLine(line, `${where}:${i + 1}`)
		if (row) rows.push(row)
	}
	return rows
}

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

function checkDistinct(ids: readonly string[], where: string): void {
	const seen = new Set<string>()
	for (const id of ids) {
		if (seen.has(id)) addFail("identity", `${where}: duplicate id ${id}`)
		seen.add(id)
	}
}

function comparePopulation(
	corpusRows: readonly CorpusRow[],
	oracleRows: readonly OracleRow[],
	frozenRoster: readonly string[],
	tag: string,
	expectedTrue: number,
): void {
	checkDistinct(corpusRows.map((r) => r.rowId), `${tag} corpus`)
	checkDistinct(oracleRows.map((r) => r.id), `${tag} oracle`)

	const corpusIds = corpusRows.map((r) => r.rowId)
	if (JSON.stringify(corpusIds) !== JSON.stringify(frozenRoster)) {
		addFail("semantic", `${tag} corpus roster mismatch: got ${JSON.stringify(corpusIds)} expected ${JSON.stringify(frozenRoster)}`)
	}
	const oracleIds = oracleRows.map((r) => r.id)
	if (JSON.stringify(oracleIds) !== JSON.stringify(frozenRoster)) {
		addFail("semantic", `${tag} oracle roster mismatch: got ${JSON.stringify(oracleIds)} expected ${JSON.stringify(frozenRoster)}`)
	}
	const corpusTrue = corpusRows.filter((r) => r.classifierGenuineInitial).length
	const oracleTrue = oracleRows.filter((r) => r.genuine).length
	if (corpusRows.length !== frozenRoster.length) {
		addFail("semantic", `${tag} corpus row count ${corpusRows.length} != ${frozenRoster.length}`)
	}
	if (oracleRows.length !== frozenRoster.length) {
		addFail("semantic", `${tag} oracle row count ${oracleRows.length} != ${frozenRoster.length}`)
	}
	if (corpusTrue !== expectedTrue) addFail("semantic", `${tag} corpus true-count ${corpusTrue} != ${expectedTrue}`)
	if (oracleTrue !== expectedTrue) addFail("semantic", `${tag} oracle true-count ${oracleTrue} != ${expectedTrue}`)

	const byId = new Map(oracleRows.map((r) => [r.id, r]))
	for (const c of corpusRows) {
		const o = byId.get(c.rowId)
		if (!o) {
			addFail("semantic", `${tag} missing oracle row ${c.rowId}`)
			continue
		}
		for (const e of compareRow(c, o)) addFail("semantic", `${tag}/${c.rowId}: ${e}`)
	}
}

// ---------------------------------------------------------------------------
// Main — MANDATORY inputs first (fail-closed).
// ---------------------------------------------------------------------------
const ablationIndependentRoster = flag("ablate-independent-roster")
const ablationMandatorySupp = flag("ablate-mandatory-supplemental")

const corpusPath = optArg("corpus")
const oraclePath = optArg("oracle")
const receiptPath = optArg("receipt")
const suppPath = optArg("supplemental")
const suppOraclePath = optArg("supplemental-oracle")

let corpusText = ""
let oracleText = ""
let suppText = ""
let suppOracleText = ""

if (!corpusPath) addFail("missing-input", "missing --corpus")
if (!oraclePath) addFail("missing-input", "missing --oracle")
if (!receiptPath) addFail("missing-input", "missing --receipt")
if (!suppPath && !ablationMandatorySupp) addFail("missing-input", "missing --supplemental (mandatory in the canonical route)")
if (!suppOraclePath && !ablationMandatorySupp) addFail("missing-input", "missing --supplemental-oracle (mandatory in the canonical route)")

const provenance: Array<{ name: string; actual: string; expected: string; ok: boolean }> = []
function verifyProvenance(name: string, text: string, expected: string | undefined): void {
	if (expected === undefined) return
	const actual = sha256(text)
	const ok = actual === expected
	provenance.push({ name, actual, expected, ok })
	if (!ok) addFail("provenance", `${name} sha256 mismatch: got ${actual} expected ${expected}`)
}

let corpusRows: CorpusRow[] = []
let oracleRows: OracleRow[] = []
let suppRows: CorpusRow[] = []
let suppOracleRows: OracleRow[] = []

try {
	if (corpusPath) {
		corpusText = readFileSync(corpusPath, "utf8")
		verifyProvenance("corpus", corpusText, optArg("corpus-sha256"))
		const doc = JSON.parse(corpusText) as { rows?: unknown }
		if (!Array.isArray(doc.rows)) addFail("schema", "corpus: missing rows array")
		else {
			for (let i = 0; i < doc.rows.length; i++) {
				const r = validateCorpusRow(doc.rows[i], `corpus[${i}]`)
				if (r) corpusRows.push(r)
			}
		}
	}
} catch (e) {
	addFail("schema", `corpus parse error: ${(e as Error).message}`)
}
try {
	if (oraclePath) {
		oracleText = readFileSync(oraclePath, "utf8")
		verifyProvenance("oracle", oracleText, optArg("oracle-sha256"))
		oracleRows = parseOracle(oracleText, "oracle")
	}
} catch (e) {
	addFail("schema", `oracle parse error: ${(e as Error).message}`)
}
try {
	if (suppPath) {
		suppText = readFileSync(suppPath, "utf8")
		verifyProvenance("supplemental", suppText, optArg("supplemental-sha256"))
		const doc = JSON.parse(suppText) as { rows?: unknown }
		if (!Array.isArray(doc.rows)) addFail("schema", "supplemental: missing rows array")
		else {
			for (let i = 0; i < doc.rows.length; i++) {
				const r = validateCorpusRow(doc.rows[i], `supplemental[${i}]`)
				if (r) suppRows.push(r)
			}
		}
	}
} catch (e) {
	addFail("schema", `supplemental parse error: ${(e as Error).message}`)
}
try {
	if (suppOraclePath) {
		suppOracleText = readFileSync(suppOraclePath, "utf8")
		verifyProvenance("supplemental-oracle", suppOracleText, optArg("supplemental-oracle-sha256"))
		suppOracleRows = parseOracle(suppOracleText, "supplemental-oracle")
	}
} catch (e) {
	addFail("schema", `supplemental-oracle parse error: ${(e as Error).message}`)
}

// Cross-population distinctness.
if (corpusRows.length > 0 && suppRows.length > 0) {
	const measuredIds = new Set(corpusRows.map((r) => r.rowId))
	for (const s of suppRows) {
		if (measuredIds.has(s.rowId)) addFail("identity", `cross-population duplicate id ${s.rowId}`)
	}
}

if (corpusPath && oraclePath) {
	comparePopulation(corpusRows, oracleRows, MEASURED_ROSTER, "measured", EXPECTED_MEASURED_TRUE)
}
if (suppPath && suppOraclePath) {
	const suppRoster = ablationIndependentRoster ? suppRows.map((r) => r.rowId) : SUPPLEMENTAL_ROSTER
	const expectedSuppTrue = ablationIndependentRoster
		? suppRows.filter((r) => r.classifierGenuineInitial).length
		: EXPECTED_SUPPLEMENTAL_TRUE
	comparePopulation(suppRows, suppOracleRows, suppRoster, "supplemental", expectedSuppTrue)
}

const verdict = fails.length === 0 ? "GREEN" : "RED"
const classes = [...new Set(fails.map((f) => f.cls))]
const receipt = {
	schema: "iwad01c7.correspondence.admission.receipt.v1",
	verdict,
	failureClasses: classes,
	ablation: {
		independentRoster: ablationIndependentRoster,
		mandatorySupplemental: ablationMandatorySupp,
	},
	corpusSha256: corpusPath ? sha256(corpusText) : null,
	oracleSha256: oraclePath ? sha256(oracleText) : null,
	supplementalSha256: suppPath ? sha256(suppText) : null,
	supplementalOracleSha256: suppOraclePath ? sha256(suppOracleText) : null,
	provenance,
	measuredRoster: MEASURED_ROSTER,
	supplementalRosterFrozen: SUPPLEMENTAL_ROSTER,
	measuredRowCount: oracleRows.length,
	measuredTrueCount: oracleRows.filter((r) => r.genuine).length,
	supplementalRowCount: suppOracleRows.length,
	supplementalTrueCount: suppOracleRows.filter((r) => r.genuine).length,
	errors: fails.map((f) => `[${f.cls}] ${f.msg}`),
}
if (receiptPath) writeFileSync(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`, "utf8")
console.log(JSON.stringify({
	verdict,
	failureClasses: classes,
	measuredRowCount: oracleRows.length,
	supplementalRowCount: suppOracleRows.length,
	errorCount: fails.length,
}))
if (fails.length > 0) {
	for (const f of fails.slice(0, 25)) console.error(`  [${f.cls}] ${f.msg}`)
	process.exit(1)
}
process.exit(0)
