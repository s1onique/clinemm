// ACT-CLINEMM-AA-05-11-C1-AUTHORIZATION-CONTEXT-CORRESPONDENCE-AND-WORKFLOW-CLOSURE-01
//
// EXECUTED FORMAL CORRESPONDENCE COMPARATOR.
//
// Compares the PRODUCED verified-model oracle rows
// (aa0511c1.correspondence-harness.dfy, compiled and executed) with the REAL
// observed rows produced by the independent observation seams
// (aa0511c1.correspondence-observe.ts -> observed rows JSON).
//
// Required keys: the 25 frozen incident occurrence keys, 5 synthetic witness
// keys, 7 bounded-domain keys and 3 interaction-accounting keys (40 total).
// Perturbation controls must be DETECTED on context/occurrence identity,
// evidence class, outcome, interaction and output fields.
//
// Usage:
//   bun tools/formal-verification/verification/aa0511c1.correspondence-check.ts \
//     <oracle-rows.txt> <observed-rows.json> [receipt.json]
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"

const [_node, _script, oraclePath, observedPath, receiptPath] = process.argv
if (!oraclePath || !observedPath) {
	console.error("usage: aa0511c1.correspondence-check.ts <oracle-rows.txt> <observed-rows.json> [receipt.json]")
	process.exit(2)
}

function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

type Kind = "ROW" | "DATA" | "PAIR"

interface OracleRow {
	kind: Kind
	key: string
	fields: Record<string, string>
}

interface ObservedRow {
	key: string
	kind: Kind
	fields: Record<string, string>
}

const INCIDENT_KEYS = [
	"K01#0",
	"K01#1",
	"K01#2",
	"K02#0",
	"K02#1",
	"K02#2",
	"K02#3",
	"K03#0",
	"K03#1",
	"K03#2",
	"K04#0",
	"K04#1",
	"K05#0",
	"K05#1",
	"K05#2",
	"K06#0",
	"K06#1",
	"K07#0",
	"K07#1",
	"K07#2",
	"K07#3",
	"K07#4",
	"K07#5",
	"K07#6",
	"K07#7",
] as const

const WITNESS_KEYS = ["W-MATCH", "W-MISMATCH", "W-UNAVAILABLE", "W-COUNTERFACTUAL", "W-SUBJECT-UNBOUND"] as const
const DATA_KEYS = [
	"D-COMPLETE",
	"D-MALFORMED",
	"D-MISSING",
	"D-AMBIGUOUS",
	"D-TRUNCATED",
	"D-REFUSED",
	"D-UNSUPPORTED",
] as const
const PAIR_KEYS = ["P-EQUIV", "P-INCOMPARABLE", "P-RETAINED"] as const

const REQUIRED: Array<{ key: string; kind: Kind; fields: string[] }> = [
	...INCIDENT_KEYS.map((key) => ({ key, kind: "ROW" as const, fields: ["label", "historicalEquivalent", "evidence"] })),
	...WITNESS_KEYS.map((key) => ({ key, kind: "ROW" as const, fields: ["label", "historicalEquivalent", "evidence"] })),
	...DATA_KEYS.map((key) => ({ key, kind: "DATA" as const, fields: ["status", "truncated", "bounded"] })),
	...PAIR_KEYS.map((key) => ({ key, kind: "PAIR" as const, fields: ["beforeTotal", "afterTotal", "improvement"] })),
]

const PREFIX: Record<string, Kind> = { AA0511C1_ROW: "ROW", AA0511C1_DATA: "DATA", AA0511C1_PAIR: "PAIR" }

function parseOracle(text: string): OracleRow[] {
	const rows: OracleRow[] = []
	for (const line of text.split("\n")) {
		const parts = line.split("|")
		const kind = PREFIX[parts[0] ?? ""]
		if (!kind) continue
		const key = parts[1] as string
		const fields: Record<string, string> = {}
		for (const p of parts.slice(2)) {
			const eq = p.indexOf("=")
			if (eq > 0) fields[p.slice(0, eq)] = p.slice(eq + 1)
		}
		rows.push({ kind, key, fields })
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
		if (obsByKey.has(r.key)) duplicates.push(`observed:${r.key}`)
		obsByKey.set(r.key, r)
	}

	const requiredKeys = new Set(REQUIRED.map((r) => r.key))
	for (const req of REQUIRED) {
		const o = byKey.get(req.key)
		const x = obsByKey.get(req.key)
		if (o === undefined) missing.push(`oracle:${req.key}`)
		if (x === undefined) missing.push(`observed:${req.key}`)
		if (o === undefined || x === undefined) continue
		if (o.kind !== req.kind) mismatches.push(`${req.key}:kind oracle=${o.kind} required=${req.kind}`)
		if (x.kind !== req.kind) mismatches.push(`${req.key}:kind observed=${x.kind} required=${req.kind}`)
		for (const f of req.fields) {
			const ov = o.fields[f]
			const xv = x.fields[f]
			if (ov === undefined) mismatches.push(`${req.key}:${f} oracle-field-missing`)
			else if (xv === undefined) mismatches.push(`${req.key}:${f} observed-field-missing`)
			else if (ov !== xv) mismatches.push(`${req.key}:${f} oracle=${ov} observed=${xv}`)
		}
	}

	for (const r of oracleRows) if (!requiredKeys.has(r.key)) extra.push(`oracle:${r.key}`)
	for (const r of observedRows) if (!requiredKeys.has(r.key)) extra.push(`observed:${r.key}`)

	return { missing, extra, duplicates, mismatches, checked: REQUIRED.length }
}

const oracleText = readFileSync(oraclePath, "utf8")
const observedText = readFileSync(observedPath, "utf8")
const observedDoc = JSON.parse(observedText) as { budget: number; rows: ObservedRow[] }
const oracleRows = parseOracle(oracleText)
const observedRows = observedDoc.rows

const primary = compare(oracleRows, observedRows)

// --- perturbation controls: inject a defect; the comparator MUST see it ---
const controls: Record<string, string> = {}
function control(name: string, ok: boolean): void {
	controls[name] = ok ? "DETECTED" : "NOT_DETECTED"
}

const flipObserved = (key: string, patch: Record<string, string>): ObservedRow[] =>
	observedRows.map((r) => (r.key === key ? { ...r, fields: { ...r.fields, ...patch } } : r))
const flipOracle = (key: string, patch: Record<string, string>): OracleRow[] =>
	oracleRows.map((r) => (r.key === key ? { ...r, fields: { ...r.fields, ...patch } } : r))

// P1 occurrence identity: a renamed observed key loses its roster identity.
{
	const mutated = observedRows.map((r) => (r.key === "K07#3" ? { ...r, key: "K07#99" } : r))
	const c = compare(oracleRows, mutated)
	control("P1_occurrence_identity", c.missing.length > 0 && c.extra.length > 0)
}
// P2 context identity: the same label claimed in a differing context flips the correction label.
{
	const c = compare(oracleRows, flipObserved("W-MISMATCH", { label: "correlated" }))
	control("P2_context_identity_label", c.mismatches.length > 0)
}
// P3 evidence class: a counterfactual observation relabelled as historical evidence.
{
	const c = compare(oracleRows, flipObserved("W-MATCH", { evidence: "counterfactual_safe_only" }))
	control("P3_evidence_class", c.mismatches.length > 0)
}
// P4 outcome: an unavailable context promoted to a historical-equivalence claim.
{
	const c = compare(oracleRows, flipObserved("W-UNAVAILABLE", { historicalEquivalent: "true" }))
	control("P4_outcome_promotion", c.mismatches.length > 0)
}
// P5 oracle conflation: the oracle claims more certainty than observed.
{
	const c = compare(flipOracle("W-SUBJECT-UNBOUND", { label: "correlated" }), observedRows)
	control("P5_oracle_result_conflation", c.mismatches.length > 0)
}
// P6 output field: a truthful error state reported as complete.
{
	const c = compare(oracleRows, flipObserved("D-MALFORMED", { status: "complete" }))
	control("P6_output_field_status", c.mismatches.length > 0)
}
// P7 output bound: truncation marker lost.
{
	const c = compare(oracleRows, flipObserved("D-TRUNCATED", { truncated: "false" }))
	control("P7_output_field_truncation", c.mismatches.length > 0)
}
// P8 interaction accounting: a reduction claimed for an incomparable pair.
{
	const c = compare(oracleRows, flipObserved("P-INCOMPARABLE", { improvement: "true" }))
	control("P8_interaction_improvement", c.mismatches.length > 0)
}
// P9 roster coverage: a required occurrence row disappears.
{
	const mutated = observedRows.filter((r) => r.key !== "K05#2")
	control("P9_roster_coverage_gap", compare(oracleRows, mutated).missing.length > 0)
}
// P10 duplicate observation: a replayed occurrence row.
{
	const mutated = [...observedRows, observedRows[0] as ObservedRow]
	control("P10_duplicate_occurrence", compare(oracleRows, mutated).duplicates.length > 0)
}

const controlsDetected = Object.values(controls).filter((v) => v === "DETECTED").length
const pass =
	primary.missing.length === 0 &&
	primary.extra.length === 0 &&
	primary.duplicates.length === 0 &&
	primary.mismatches.length === 0 &&
	primary.checked === 40 &&
	oracleRows.length === 40 &&
	observedRows.length === 40 &&
	controlsDetected === Object.keys(controls).length

const receipt = {
	act: "ACT-CLINEMM-AA-05-11-C1-AUTHORIZATION-CONTEXT-CORRESPONDENCE-AND-WORKFLOW-CLOSURE-01",
	class: "REAL_PRODUCTION_SEAM + EVIDENCE_CORPUS / SYNTHETIC_REAL (inert fixtures; not LIVE)",
	oracle_sha256: sha256(oracleText),
	observed_sha256: sha256(observedText),
	oracle_rows: oracleRows.length,
	observed_rows: observedRows.length,
	required_keys: REQUIRED.length,
	checked: primary.checked,
	missing: primary.missing,
	extra: primary.extra,
	duplicates: primary.duplicates,
	mismatch_count: primary.mismatches.length,
	mismatches: primary.mismatches,
	model_only_fields: [
		"Occ.decisionAgrees / Occ.evidenceComplete are model inputs",
		"occurrence decision record presence is observed as decisionRecordPresent (not an oracle field)",
	],
	perturbation_controls: controls,
	perturbation_detected: `${controlsDetected}/${Object.keys(controls).length}`,
	verdict: pass ? "AA0511C1_CORRESPONDENCE=PASS" : "AA0511C1_CORRESPONDENCE=FAIL",
}

console.log(JSON.stringify(receipt, null, 2))
if (receiptPath) writeFileSync(receiptPath, JSON.stringify(receipt, null, 2), "utf8")
process.exit(pass ? 0 : 1)
