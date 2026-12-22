// ACT-CLINEMM-AA-05-10-REPOSITORY-INSPECTION-WORKFLOW-QUALIFICATION-01
//
// EXECUTED FORMAL CORRESPONDENCE COMPARATOR.
//
// Compares the PRODUCED verified-model oracle rows
// (aa0510.correspondence-harness.dfy, compiled and executed) with the REAL
// observed outcomes produced by the production TypeScript operation
// (aa0510.correspondence-observe.ts -> observed rows JSON).
//
// Compared production-observable fields: status, truncated, carriesData.
// `emittedChars` is compared only as a BOUND (observed <= budget), because the
// model abstracts the emitted size to the budget; it is never compared for
// equality. Model-only facts are labelled MODEL-ONLY and are not compared.
//
// Sensitivity controls (self-checks) must detect injected errors in: result
// equality, disclosure bound, identity, roster coverage and replay.
//
// Usage:
//   bun tools/formal-verification/verification/aa0510.correspondence-check.ts \
//     <oracle-rows.txt> <observed-rows.json> [receipt.json]
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"

const [_node, _script, oraclePath, observedPath, receiptPath] = process.argv
if (!oraclePath || !observedPath) {
	console.error("usage: aa0510.correspondence-check.ts <oracle-rows.txt> <observed-rows.json> [receipt.json]")
	process.exit(2)
}

function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

interface OracleRow {
	key: string
	fields: Record<string, string>
}

interface ObservedRow {
	id: string
	status: string
	truncated: boolean
	carriesData: boolean
	emittedChars: number
	emittedCharsLeqBudget: boolean
	dataScope: string
	reason: string
}

const REQUIRED_KEYS = [
	"J04-SHAPE",
	"J04-COUNT",
	"J06-EXCERPT",
	"J07-RECORD",
	"N-MALFORMED",
	"N-MISSING-LOCATION",
	"N-MISSING-FIELD",
	"N-AMBIGUOUS",
	"N-RECORD-ABSENT",
	"N-TRUNCATED",
	"N-WIDE-KEYS",
	"N-KIND-UNSUPPORTED",
	"N-OVER-IN-BUDGET",
	"N-FORBIDDEN-FIELD",
] as const

function parseOracle(text: string): OracleRow[] {
	const rows: OracleRow[] = []
	for (const line of text.split("\n")) {
		if (!line.startsWith("AA0510_ROW|")) continue
		const parts = line.split("|")
		const key = parts[1] as string
		const fields: Record<string, string> = {}
		for (const p of parts.slice(2)) {
			const eq = p.indexOf("=")
			if (eq > 0) fields[p.slice(0, eq)] = p.slice(eq + 1)
		}
		rows.push({ key, fields })
	}
	return rows
}

interface Comparison {
	missing: string[]
	extra: string[]
	duplicates: string[]
	mismatches: string[]
	checked: number
}

function compare(oracleRows: OracleRow[], observedRows: ObservedRow[]): Comparison {
	const missing: string[] = []
	const extra: string[] = []
	const duplicates: string[] = []
	const mismatches: string[] = []

	const byKey = new Map<string, OracleRow>()
	for (const r of oracleRows) {
		if (byKey.has(r.key)) duplicates.push(`oracle:${r.key}`)
		byKey.set(r.key, r)
	}
	const obsByKey = new Map<string, ObservedRow>()
	for (const r of observedRows) {
		if (obsByKey.has(r.id)) duplicates.push(`observed:${r.id}`)
		obsByKey.set(r.id, r)
	}

	for (const key of REQUIRED_KEYS) {
		const o = byKey.get(key)
		const x = obsByKey.get(key)
		if (o === undefined) missing.push(`oracle:${key}`)
		if (x === undefined) missing.push(`observed:${key}`)
		if (o === undefined || x === undefined) continue
		if (o.fields.status !== x.status) mismatches.push(`${key}:status oracle=${o.fields.status} observed=${x.status}`)
		if (o.fields.truncated !== String(x.truncated)) {
			mismatches.push(`${key}:truncated oracle=${o.fields.truncated} observed=${x.truncated}`)
		}
		if (o.fields.carriesData !== String(x.carriesData)) {
			mismatches.push(`${key}:carriesData oracle=${o.fields.carriesData} observed=${x.carriesData}`)
		}
		if (!x.emittedCharsLeqBudget) mismatches.push(`${key}:disclosure-bound observed ${x.emittedChars} > budget`)
		if (x.dataScope !== "caller_supplied_content_only") mismatches.push(`${key}:dataScope ${x.dataScope}`)
	}

	for (const r of oracleRows) {
		if (!REQUIRED_KEYS.includes(r.key as (typeof REQUIRED_KEYS)[number])) extra.push(`oracle:${r.key}`)
	}
	for (const r of observedRows) {
		if (!REQUIRED_KEYS.includes(r.id as (typeof REQUIRED_KEYS)[number])) extra.push(`observed:${r.id}`)
	}

	return { missing, extra, duplicates, mismatches, checked: REQUIRED_KEYS.length }
}

const oracleText = readFileSync(oraclePath, "utf8")
const observedText = readFileSync(observedPath, "utf8")
const observedDoc = JSON.parse(observedText) as { budget: number; rows: ObservedRow[] }
const oracleRows = parseOracle(oracleText)
const observedRows = observedDoc.rows

const primary = compare(oracleRows, observedRows)

// --- sensitivity controls: inject a defect and REQUIRE the comparator to see it ---
const controls: Record<string, string> = {}

function control(name: string, ok: boolean): void {
	controls[name] = ok ? "DETECTED" : "NOT_DETECTED"
}

// A: an observed decision flip (status change on a positive row).
{
	const mutated = observedRows.map((r) => (r.id === "J07-RECORD" ? { ...r, status: "missing", carriesData: false } : r))
	control("A_observed_status_flip", compare(oracleRows, mutated).mismatches.length > 0)
}
// B: an observed truthfulness flip (the truncated marker is lost).
{
	const mutated = observedRows.map((r) => (r.id === "N-TRUNCATED" ? { ...r, truncated: false } : r))
	control("B_observed_truthfulness_flip", compare(oracleRows, mutated).mismatches.length > 0)
}
// C: an oracle result conflation (the oracle claims more than production).
{
	const mutated = oracleRows.map((r) =>
		r.key === "N-MALFORMED" ? { ...r, fields: { ...r.fields, status: "complete" } } : r,
	)
	control("C_oracle_result_conflation", compare(mutated, observedRows).mismatches.length > 0)
}
// D: an observed disclosure-bound violation.
{
	const mutated = observedRows.map((r) =>
		r.id === "J04-SHAPE" ? { ...r, emittedChars: observedDoc.budget + 1, emittedCharsLeqBudget: false } : r,
	)
	control("D_disclosure_bound_breach", compare(oracleRows, mutated).mismatches.length > 0)
}
// E: an identity/coverage change (a required row disappears).
{
	const mutated = observedRows.filter((r) => r.id !== "J06-EXCERPT")
	control("E_roster_coverage_gap", compare(oracleRows, mutated).missing.length > 0)
}
// F: a duplicated occurrence.
{
	const mutated = [...observedRows, observedRows[0] as ObservedRow]
	control("F_duplicate_occurrence", compare(oracleRows, mutated).duplicates.length > 0)
}

const controlsDetected = Object.values(controls).filter((v) => v === "DETECTED").length
const pass =
	primary.missing.length === 0 &&
	primary.extra.length === 0 &&
	primary.duplicates.length === 0 &&
	primary.mismatches.length === 0 &&
	controlsDetected === Object.keys(controls).length

const receipt = {
	act: "ACT-CLINEMM-AA-05-10-REPOSITORY-INSPECTION-WORKFLOW-QUALIFICATION-01",
	class: "REAL_PRODUCTION_SEAM/SYNTHETIC_REAL (inert fixtures; not LIVE)",
	oracle_sha256: sha256(oracleText),
	observed_sha256: sha256(observedText),
	oracle_rows: oracleRows.length,
	observed_rows: observedRows.length,
	required_keys: REQUIRED_KEYS.length,
	missing: primary.missing,
	extra: primary.extra,
	duplicates: primary.duplicates,
	mismatch_count: primary.mismatches.length,
	mismatches: primary.mismatches,
	model_only_fields: ["emittedChars equality (abstracted to the budget; compared only as a bound)"],
	sensitivity_controls: controls,
	sensitivity_detected: `${controlsDetected}/${Object.keys(controls).length}`,
	verdict: pass ? "AA0510_CORRESPONDENCE=PASS" : "AA0510_CORRESPONDENCE=FAIL",
}

console.log(JSON.stringify(receipt, null, 2))
if (receiptPath) writeFileSync(receiptPath, JSON.stringify(receipt, null, 2), "utf8")
process.exit(pass ? 0 : 1)
