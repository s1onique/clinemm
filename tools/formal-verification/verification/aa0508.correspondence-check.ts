// ACT-CLINEMM-AA-05-08-HOST-OWNED-TOOLCHAIN-READINESS-DIAGNOSTICS-01
//
// EXECUTED FORMAL CORRESPONDENCE COMPARATOR.
//
// Compares the PRODUCED verified-model oracle rows
// (aa0508.correspondence-harness.dfy, compiled and executed) with the REAL
// observed diagnostic produced by the production TypeScript module
// (aa0508.correspondence-observe.ts -> observed-rows.json).
//
// Compared production-observable fields: attemptOutcome, reportedFailure,
// readiness, occurrenceId. Model-only trusted-evidence rows (AA0508_TRUSTED_ROW)
// are labelled MODEL-ONLY and never counted as production matches.
//
// Usage:
//   bun tools/formal-verification/verification/aa0508.correspondence-check.ts \
//     <oracle-rows.txt> <observed-rows.json> [receipt.json]
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"

const [_node, _script, oraclePath, observedPath, receiptPath] = process.argv
if (!oraclePath || !observedPath) {
	console.error("usage: aa0508.correspondence-check.ts <oracle-rows.txt> <observed-rows.json> [receipt.json]")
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
	attemptOutcome: string
	reportedFailure: string
	readiness: string
	occurrenceId: string
}

interface ObservedDoc {
	rows: ObservedRow[]
}

const REQUIRED_KEYS = ["P1", "P2", "N1", "N2", "N3", "N6", "N7A", "N7B"] as const
const REQUIRED_TRUSTED_KEYS = ["T-AVAILABLE", "T-UNAVAILABLE", "T-STALE"] as const

const oracleText = readFileSync(oraclePath, "utf8")
const observedText = readFileSync(observedPath, "utf8")
const observedDoc = JSON.parse(observedText) as ObservedDoc
const oracleRows = parsePrefixed(oracleText, "AA0508_ROW|")
const trustedRows = parsePrefixed(oracleText, "AA0508_TRUSTED_ROW|")
const observed = observedDoc.rows

const oracleByKey = new Map<string, OracleRow>()
const duplicateOracleKeys: string[] = []
for (const r of oracleRows) {
	if (oracleByKey.has(r.key)) duplicateOracleKeys.push(r.key)
	oracleByKey.set(r.key, r)
}
const trustedByKey = new Map<string, OracleRow>()
for (const r of trustedRows) {
	trustedByKey.set(r.key, r)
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

const COMPARE_FIELDS = ["attemptOutcome", "reportedFailure", "readiness", "occurrenceId"] as const

/** Compare ONE oracle row against ONE observed row. Returns the mismatch list. */
function compare(oracleRow: OracleRow, obs: ObservedRow): string[] {
	const mismatches: string[] = []
	const o = oracleRow.fields
	for (const field of COMPARE_FIELDS) {
		const ov = o[field] ?? ""
		const rv = (obs as unknown as Record<string, string>)[field] ?? ""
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
function fieldFlipDetected(oracleRow: OracleRow, obs: ObservedRow, field: string, bogus: string): boolean {
	const mutated: OracleRow = { key: oracleRow.key, fields: { ...oracleRow.fields, [field]: bogus } }
	return compare(mutated, obs).length > 0
}

const p1 = oracleByKey.get("P1")
const p1Obs = observedByKey.get("P1")
if (p1 && p1Obs) {
	controls.push({ name: "A_readiness_perturbation_detected", detected: fieldFlipDetected(p1, p1Obs, "readiness", "KNOWN_AVAILABLE") })
	controls.push({ name: "B_terminal_class_perturbation_detected", detected: fieldFlipDetected(p1, p1Obs, "attemptOutcome", "CANCELLED") })
	controls.push({ name: "C_occurrence_identity_perturbation_detected", detected: fieldFlipDetected(p1, p1Obs, "occurrenceId", "job-foreign") })
	controls.push({ name: "D_reported_failure_perturbation_detected", detected: fieldFlipDetected(p1, p1Obs, "reportedFailure", "NONE") })
}
const n6 = oracleByKey.get("N6")
const n6Obs = observedByKey.get("N6")
if (n6 && n6Obs) {
	controls.push({ name: "E_containment_mislabel_detected", detected: fieldFlipDetected(n6, n6Obs, "attemptOutcome", "EXITED") })
}
const disclosureClean = !/(rawOutput|credentials|environment=|path=)/.test(oracleText)
controls.push({ name: "F_disclosure_no_sensitive_tokens", detected: disclosureClean })

const controlsPassed = controls.filter((c) => c.detected).length
const controlsFailed = controls.filter((c) => !c.detected).map((c) => c.name)
const modelOnlyKeys = REQUIRED_TRUSTED_KEYS.filter((k) => trustedByKey.has(k))

const pass =
	mismatches.length === 0 &&
	missingObserved.length === 0 &&
	missingOracle.length === 0 &&
	extraObserved.length === 0 &&
	duplicateOracleKeys.length === 0 &&
	duplicateObservedKeys.length === 0 &&
	controlsFailed.length === 0

const receipt = {
	act: "ACT-CLINEMM-AA-05-08-HOST-OWNED-TOOLCHAIN-READINESS-DIAGNOSTICS-01",
	comparator: "aa0508.correspondence-check.ts",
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
	duplicateOracleKeys,
	duplicateObservedKeys,
	mismatchCount: mismatches.length,
	mismatches,
	modelOnlyTrustedRows: modelOnlyKeys,
	modelOnlyNote:
		"AA0508_TRUSTED_ROW rows exercise KNOWN_AVAILABLE/KNOWN_UNAVAILABLE/UNKNOWN trusted evidence; no production producer exists (AA-05-07), so they are MODEL-ONLY and are NOT counted as production matches.",
	controls,
	controlsPassed,
	controlsFailed,
	pass,
}

console.log(`ORACLE_ROWS=${oracleRows.length}`)
console.log(`OBSERVED_ROWS=${observed.length}`)
console.log(`MISSING_OBSERVED=${missingObserved.length} MISSING_ORACLE=${missingOracle.length} EXTRA_OBSERVED=${extraObserved.length}`)
console.log(`DUPLICATE_ORACLE=${duplicateOracleKeys.length} DUPLICATE_OBSERVED=${duplicateObservedKeys.length}`)
console.log(`MISMATCH_COUNT=${mismatches.length}`)
for (const m of mismatches) console.log(`MISMATCH ${m.key}: ${m.details.join("; ")}`)
console.log(`MODEL_ONLY_TRUSTED_ROWS=${modelOnlyKeys.join(",")}`)
console.log(`CONTROLS_PASSED=${controlsPassed}/${controls.length}`)
if (controlsFailed.length > 0) console.log(`CONTROLS_FAILED=${controlsFailed.join(",")}`)
console.log(`AA0508_CORRESPONDENCE=${pass ? "PASS" : "FAIL"}`)

if (receiptPath) {
	writeFileSync(receiptPath, JSON.stringify(receipt, null, 2) + "\n", "utf8")
}
process.exit(pass ? 0 : 1)
