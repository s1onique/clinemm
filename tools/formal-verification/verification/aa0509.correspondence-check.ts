// ACT-CLINEMM-AA-05-09-OPERATOR-CONTROLLED-TASK-RESOURCE-AUTHORIZATION-01
//
// EXECUTED FORMAL CORRESPONDENCE COMPARATOR.
//
// Compares the PRODUCED verified-model oracle rows
// (aa0509.correspondence-harness.dfy, compiled and executed) with the REAL
// observed projection produced by the production review store
// (aa0509.correspondence-observe.ts -> observed-rows.json).
//
// Compared production-observable fields: consentState, enforceability,
// admitsExecution, admitsResourceAccess. Model-only rows
// (AA0509_MODEL_ONLY_ROW) are labelled MODEL-ONLY and never counted as
// production matches.
//
// Usage:
//   bun tools/formal-verification/verification/aa0509.correspondence-check.ts \
//     <oracle-rows.txt> <observed-rows.json> [receipt.json]
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"

const [_node, _script, oraclePath, observedPath, receiptPath] = process.argv
if (!oraclePath || !observedPath) {
	console.error("usage: aa0509.correspondence-check.ts <oracle-rows.txt> <observed-rows.json> [receipt.json]")
	process.exit(2)
}

function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

interface OracleRow {
	key: string
	fields: Record<string, string>
}

function parsePrefixed(text: string, prefix: string): OracleRow[] {
	const rows: OracleRow[] = []
	for (const line of text.split("\n")) {
		if (!line.startsWith(prefix)) continue
		const parts = line.split("|")
		const key = parts[1]!
		const fields: Record<string, string> = {}
		for (const p of parts.slice(2)) {
			const eq = p.indexOf("=")
			if (eq > 0) fields[p.slice(0, eq)] = p.slice(eq + 1)
		}
		rows.push({ key, fields })
	}
	return rows
}

interface ObservedRow {
	id: string
	consentState: string
	enforceability: string
	admitsExecution: boolean
	admitsResourceAccess: boolean
}

interface ObservedDoc {
	rows: ObservedRow[]
}

const REQUIRED_KEYS = ["P1", "P2", "P3", "P4", "N1", "N2", "N3", "N4", "N5"] as const

const oracleText = readFileSync(oraclePath, "utf8")
const observedText = readFileSync(observedPath, "utf8")
const observedDoc = JSON.parse(observedText) as ObservedDoc
const oracleRows = parsePrefixed(oracleText, "AA0509_ROW|")
const modelOnlyRows = parsePrefixed(oracleText, "AA0509_MODEL_ONLY_ROW|")
const observed = observedDoc.rows

const oracleByKey = new Map<string, OracleRow>()
const duplicateOracleKeys: string[] = []
for (const r of oracleRows) {
	if (oracleByKey.has(r.key)) duplicateOracleKeys.push(r.key)
	oracleByKey.set(r.key, r)
}
const observedByKey = new Map<string, ObservedRow>()
const duplicateObservedKeys: string[] = []
for (const r of observed) {
	if (observedByKey.has(r.id)) duplicateObservedKeys.push(r.id)
	observedByKey.set(r.id, r)
}

const missingObserved = REQUIRED_KEYS.filter((k) => !observedByKey.has(k))
const missingOracle = REQUIRED_KEYS.filter((k) => !oracleByKey.has(k))
const extraObserved = [...observedByKey.keys()].filter((k) => !(REQUIRED_KEYS as readonly string[]).includes(k))
const extraOracle = [...oracleByKey.keys()].filter((k) => !(REQUIRED_KEYS as readonly string[]).includes(k))

const COMPARE_FIELDS = ["consentState", "enforceability", "admitsExecution", "admitsResourceAccess"] as const

function observedValue(obs: ObservedRow, field: (typeof COMPARE_FIELDS)[number]): string {
	const v = (obs as unknown as Record<string, unknown>)[field]
	return typeof v === "boolean" ? (v ? "true" : "false") : String(v ?? "")
}

/** Compare ONE oracle row against ONE observed row. Returns the mismatch list. */
function compare(oracleRow: OracleRow, obs: ObservedRow): string[] {
	const mismatches: string[] = []
	for (const field of COMPARE_FIELDS) {
		const ov = oracleRow.fields[field] ?? ""
		const rv = observedValue(obs, field)
		if (ov !== rv) mismatches.push(`${field} oracle=${ov} observed=${rv}`)
	}
	return mismatches
}

const mismatches: Array<{ key: string; details: string[] }> = []
for (const key of REQUIRED_KEYS) {
	const oRow = oracleByKey.get(key)
	const obsRow = observedByKey.get(key)
	if (!oRow || !obsRow) continue
	const details = compare(oRow, obsRow)
	if (details.length > 0) mismatches.push({ key, details })
}

// ---------------------------------------------------------------------- //
// COMPARATOR SENSITIVITY (negative controls)                              //
// ---------------------------------------------------------------------- //

const controls: Array<{ name: string; detected: boolean }> = []

function perturbObserved(key: string, field: (typeof COMPARE_FIELDS)[number], value: string): string[] {
	const base = observedByKey.get(key)!
	const perturbed: ObservedRow = { ...base, [field]: value } as ObservedRow
	return compare(oracleByKey.get(key)!, perturbed)
}

// A: consent state sensitivity.
controls.push({
	name: "A_consent_state_perturbation_detected",
	detected: perturbObserved("P1", "consentState", "PROPOSED_UNREVIEWED").length > 0,
})

// B: owner/task binding sensitivity (identity mismatch collapses to unreviewed).
controls.push({
	name: "B_identity_binding_perturbation_detected",
	detected:
		perturbObserved("N2", "consentState", "OPERATOR_ACCEPTED").length > 0 &&
		perturbObserved("P1", "consentState", "PROPOSED_UNREVIEWED").length > 0,
})

// C: enforceability sensitivity.
controls.push({
	name: "C_enforceability_perturbation_detected",
	detected: perturbObserved("N5", "enforceability", "QUALIFIED_READ_BOUNDARY_AVAILABLE").length > 0,
})

// D: shell/execution decision sensitivity (admitsExecution is always false).
controls.push({
	name: "D_admits_execution_perturbation_detected",
	detected: perturbObserved("P1", "admitsExecution", "true").length > 0,
})

// E: admission cardinality sensitivity (admitsResourceAccess is always false).
controls.push({
	name: "E_admission_cardinality_perturbation_detected",
	detected: perturbObserved("N5", "admitsResourceAccess", "true").length > 0,
})

// F: disclosure control - observed rows expose no sensitive metadata token.
const observedTokens = observedText.toLowerCase()
const sensitiveTokens = ["/users/", "/volumes/", "process.env", "api_key", "token=", "secret"]
controls.push({
	name: "F_disclosure_no_sensitive_tokens",
	detected: sensitiveTokens.every((t) => !observedTokens.includes(t)),
})

const controlsFailed = controls.filter((c) => !c.detected).map((c) => c.name)

const pass =
	missingObserved.length === 0 &&
	missingOracle.length === 0 &&
	extraObserved.length === 0 &&
	extraOracle.length === 0 &&
	duplicateOracleKeys.length === 0 &&
	duplicateObservedKeys.length === 0 &&
	mismatches.length === 0 &&
	controlsFailed.length === 0

const receipt = {
	act: "ACT-CLINEMM-AA-05-09-OPERATOR-CONTROLLED-TASK-RESOURCE-AUTHORIZATION-01",
	comparator: "aa0509.correspondence-check.ts",
	comparatorSha256: sha256(readFileSync(new URL(import.meta.url), "utf8")),
	oracleSha256: sha256(oracleText),
	observedSha256: sha256(observedText),
	comparedFields: [...COMPARE_FIELDS],
	requiredKeys: [...REQUIRED_KEYS],
	oracleRows: oracleRows.length,
	observedRows: observed.length,
	missingObserved,
	missingOracle,
	extraObserved,
	extraOracle,
	duplicateOracleKeys,
	duplicateObservedKeys,
	mismatchCount: mismatches.length,
	mismatches,
	modelOnlyRows: modelOnlyRows.map((r) => r.key),
	modelOnlyNote:
		"AA0509_MODEL_ONLY_ROW rows exercise the incumbent scoped-read admission with an existing qualified grant; production has no qualified boundary for a sibling-repository read (AA-05-07 / AA-05-02-C2 fail-closed), so they are MODEL-ONLY and NOT counted as production matches.",
	controls,
	controlsPassed: controls.filter((c) => c.detected).length,
	controlsFailed,
	pass,
}

if (receiptPath) {
	writeFileSync(receiptPath, JSON.stringify(receipt, null, 2) + "\n", "utf8")
}
console.log(JSON.stringify(receipt, null, 2))
process.exit(pass ? 0 : 1)