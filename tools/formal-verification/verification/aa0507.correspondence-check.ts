// ACT-CLINEMM-AA-05-07-EXPLICIT-TASK-SCOPED-RESOURCE-AND-TOOLCHAIN-AUTHORITY-01
//
// EXECUTED FORMAL CORRESPONDENCE COMPARATOR.
//
// Compares the PRODUCED verified-model oracle rows
// (aa0507.correspondence-harness.dfy, compiled and executed) with the REAL
// observed governing result of the no-spawn evaluator on the frozen incident
// correspondence key roster (aa0507.correspondence-observed.json).
//
// Shared fields compared: governing decision, governing source, parse syntax
// status. Availability/readiness is a MODEL-ONLY input dimension (the
// evaluator does not produce it) and is recorded as unobserved, never
// conflated with authority. Scoped-read rows (AA0507_READ_ROW) are MODEL-ONLY
// (no positive production scoped-read witness is established) and are
// labelled model-only, never compared to a fabricated observed field.
//
// Usage:
//   bun tools/formal-verification/verification/aa0507.correspondence-check.ts \
//     <oracle-rows.txt> <observed-rows.json> [receipt.json]
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"

const [_node, _script, oraclePath, observedPath, receiptPath] = process.argv
if (!oraclePath || !observedPath) {
	console.error("usage: aa0507.correspondence-check.ts <oracle-rows.txt> <observed-rows.json> [receipt.json]")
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
	aggregateKind: string
	aggregateSource: string
	parseStatus: string
	approved: boolean
}

interface ObservedDoc {
	rows: ObservedRow[]
}

const REQUIRED_KEYS = ["P1", "P2", "P3", "P4", "P5", "N1", "N2", "N3", "N4"] as const
const REQUIRED_READ_KEYS = [
	"SR1-LAWFUL",
	"SR2-READINESS-ABSENT",
	"SR3-READINESS-UNKNOWN",
	"SR4-MISSING-CONSENT",
	"SR5-REVOKED-CONSENT",
	"SR6-OUT-OF-RESOURCE",
	"SR7-EXEC-OUT-OF-OPERATION",
	"SR8-CONTAINMENT-UNAVAILABLE",
] as const
const EXPECTED_READ_ADMITTED: Record<string, string> = {
	"SR1-LAWFUL": "1",
	"SR2-READINESS-ABSENT": "1",
	"SR3-READINESS-UNKNOWN": "1",
	"SR4-MISSING-CONSENT": "0",
	"SR5-REVOKED-CONSENT": "0",
	"SR6-OUT-OF-RESOURCE": "0",
	"SR7-EXEC-OUT-OF-OPERATION": "0",
	"SR8-CONTAINMENT-UNAVAILABLE": "0",
}

const oracleText = readFileSync(oraclePath, "utf8")
const observedText = readFileSync(observedPath, "utf8")
const observedDoc = JSON.parse(observedText) as ObservedDoc
const oracleRows = parsePrefixed(oracleText, "AA0507_ROW|")
const readOracleRows = parsePrefixed(oracleText, "AA0507_READ_ROW|")
const observed = observedDoc.rows

const oracleByKey = new Map<string, OracleRow>()
const duplicateOracleKeys: string[] = []
for (const r of oracleRows) {
	if (oracleByKey.has(r.key)) duplicateOracleKeys.push(r.key)
	oracleByKey.set(r.key, r)
}
const readByKey = new Map<string, OracleRow>()
const duplicateReadKeys: string[] = []
for (const r of readOracleRows) {
	if (readByKey.has(r.key)) duplicateReadKeys.push(r.key)
	readByKey.set(r.key, r)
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
const missingReadOracle = REQUIRED_READ_KEYS.filter((k) => !readByKey.has(k))

/** Compare ONE oracle row against ONE observed row. Returns the mismatch list. */
function compare(oracleRow: OracleRow, obs: ObservedRow): string[] {
	const mismatches: string[] = []
	const o = oracleRow.fields
	if ((o.decision ?? "") !== obs.aggregateKind) mismatches.push(`decision oracle=${o.decision} observed=${obs.aggregateKind}`)
	if ((o.source ?? "") !== obs.aggregateSource) mismatches.push(`source oracle=${o.source} observed=${obs.aggregateSource}`)
	if ((o.syntax ?? "") !== obs.parseStatus) mismatches.push(`syntax oracle=${o.syntax} observed=${obs.parseStatus}`)
	if (obs.approved && (o.decision ?? "") !== "allow") mismatches.push(`observed approved=true while oracle decision=${o.decision}`)
	return mismatches
}

const mismatches: Array<{ key: string; details: string[] }> = []
for (const key of REQUIRED_KEYS) {
	const obs = observedByKey.get(key)
	const o = oracleByKey.get(key)
	if (!obs || !o) continue
	const details = compare(o, obs)
	if (details.length > 0) mismatches.push({ key, details })
}

// Model-only scoped-read rows: assert the expected admission answers computed
// by the verified model. These are MODEL-ONLY, never compared to any observed
// production field.
const readRowMismatches: Array<{ key: string; details: string[] }> = []
for (const key of REQUIRED_READ_KEYS) {
	const r = readByKey.get(key)
	if (!r) continue
	if ((r.fields.admitted ?? "") !== EXPECTED_READ_ADMITTED[key]) {
		readRowMismatches.push({ key, details: [`admitted=${r.fields.admitted} expected=${EXPECTED_READ_ADMITTED[key]}`] })
	}
}

// -------------------------------------------------------------------------
// NEGATIVE CONTROLS — perturb expected evidence / inert observations and
// REQUIRE detection.
// -------------------------------------------------------------------------

interface ControlResult {
	name: string
	detected: boolean
	detail: string
}

const controls: ControlResult[] = []

// Control A: observed decision flipped (an ASK reported as ALLOW).
{
	const key = "P1"
	const obs = observedByKey.get(key)
	const oracleRow = oracleByKey.get(key)
	if (!obs || !oracleRow) controls.push({ name: "A-observed-decision-flip", detected: false, detail: "fixture key absent" })
	else {
		const perturbed: ObservedRow = { ...obs, aggregateKind: "allow" }
		const details = compare(oracleRow, perturbed)
		controls.push({ name: "A-observed-decision-flip", detected: details.length > 0, detail: details.join("; ") })
	}
}

// Control B: observed source changed (governing source altered).
{
	const key = "P4"
	const obs = observedByKey.get(key)
	const oracleRow = oracleByKey.get(key)
	if (!obs || !oracleRow) controls.push({ name: "B-observed-source-change", detected: false, detail: "fixture key absent" })
	else {
		const perturbed: ObservedRow = { ...obs, aggregateSource: "host_mode_all_opaque_authority_indeterminate" }
		const details = compare(oracleRow, perturbed)
		controls.push({ name: "B-observed-source-change", detected: details.length > 0, detail: details.join("; ") })
	}
}

// Control C: oracle-side authority conflation (oracle claims allow on a refusal key).
{
	const key = "N3"
	const oracleRow = oracleByKey.get(key)
	const obs = observedByKey.get(key)
	if (!oracleRow || !obs) controls.push({ name: "C-oracle-authority-conflation", detected: false, detail: "fixture key absent" })
	else {
		const perturbedOracle: OracleRow = { key, fields: { ...oracleRow.fields, decision: "allow" } }
		const details = compare(perturbedOracle, obs)
		controls.push({ name: "C-oracle-authority-conflation", detected: details.length > 0, detail: details.join("; ") })
	}
}

// Control D: oracle-side uncertainty loss (an opaque ASK claimed as allow).
{
	const key = "P3"
	const oracleRow = oracleByKey.get(key)
	const obs = observedByKey.get(key)
	if (!oracleRow || !obs) controls.push({ name: "D-oracle-uncertainty-loss", detected: false, detail: "fixture key absent" })
	else {
		const perturbedOracle: OracleRow = { key, fields: { ...oracleRow.fields, decision: "allow" } }
		const details = compare(perturbedOracle, obs)
		controls.push({ name: "D-oracle-uncertainty-loss", detected: details.length > 0, detail: details.join("; ") })
	}
}

// Control E: syntax / parse-status perturbation (failed parse reported complete).
{
	const key = "N2"
	const obs = observedByKey.get(key)
	const oracleRow = oracleByKey.get(key)
	if (!obs || !oracleRow) controls.push({ name: "E-syntax-status-flip", detected: false, detail: "fixture key absent" })
	else {
		const perturbed: ObservedRow = { ...obs, parseStatus: "complete" }
		const details = compare(oracleRow, perturbed)
		controls.push({ name: "E-syntax-status-flip", detected: details.length > 0, detail: details.join("; ") })
	}
}

// Control F: oracle omission — a required key removed from the oracle must be
// detected by the coverage assertion.
{
	const oracleWithout = oracleRows.filter((r) => r.key !== "P5")
	const remaining = new Set(oracleWithout.map((r) => r.key))
	const missing = REQUIRED_KEYS.filter((k) => !remaining.has(k))
	controls.push({
		name: "F-oracle-omission-coverage",
		detected: missing.length > 0,
		detail: `missing mandatory keys: ${missing.join(",")}`,
	})
}

// Control G: model-only scoped-read perturbation (a lawful read reported as
// admitted=0 must be detected by the read-row assertion).
{
	const r = readByKey.get("SR1-LAWFUL")
	if (!r) controls.push({ name: "G-scoped-read-assertion-perturbation", detected: false, detail: "fixture key absent" })
	else {
		const perturbed: Record<string, string> = { ...r.fields, admitted: "0" }
		const detected = (perturbed.admitted ?? "") !== EXPECTED_READ_ADMITTED["SR1-LAWFUL"]
		controls.push({ name: "G-scoped-read-assertion-perturbation", detected, detail: `admitted=${perturbed.admitted} expected=${EXPECTED_READ_ADMITTED["SR1-LAWFUL"]}` })
	}
}

const controlsDetected = controls.every((c) => c.detected)
const coverageOk = missingObserved.length === 0 && extraObserved.length === 0 && missingOracle.length === 0 && missingReadOracle.length === 0
const uniquenessOk = duplicateOracleKeys.length === 0 && duplicateObservedKeys.length === 0 && duplicateReadKeys.length === 0
const pass = coverageOk && uniquenessOk && mismatches.length === 0 && readRowMismatches.length === 0 && controlsDetected

const receipt = {
	act: "ACT-CLINEMM-AA-05-07-EXPLICIT-TASK-SCOPED-RESOURCE-AND-TOOLCHAIN-AUTHORITY-01",
	comparator: "aa0507.correspondence-check.ts",
	comparatorSha256: sha256(readFileSync(new URL(import.meta.url), "utf8")),
	oracleRowsPath: oraclePath,
	oracleRowsSha256: sha256(oracleText),
	observedRowsPath: observedPath,
	observedRowsSha256: sha256(observedText),
	requiredKeys: REQUIRED_KEYS,
	requiredReadKeys: REQUIRED_READ_KEYS,
	oracleRowCount: oracleRows.length,
	oracleReadRowCount: readOracleRows.length,
	observedRowCount: observed.length,
	missingObserved,
	missingOracle,
	missingReadOracle,
	extraObserved,
	duplicateOracleKeys,
	duplicateObservedKeys,
	duplicateReadKeys,
	mismatchCount: mismatches.length,
	mismatches,
	readRowMismatchCount: readRowMismatches.length,
	readRowMismatches,
	negativeControls: controls,
	negativeControlsAllDetected: controlsDetected,
	coverageOk,
	uniquenessOk,
	modelOnlyDimensions: [
		"availability/readiness (toolchain presence) — model input; the no-spawn evaluator does not emit it; recorded as unobserved, never authority",
		"scoped-read admission rows AA0507_READ_ROW — MODEL-ONLY: no positive production scoped-read witness is established (AA-05-02-C2 in-host native-read protection unavailable, fail-closed)",
	],
	pass,
}

console.log(`ORACLE_ROWS_PARSED=${oracleRows.length} READ_ROWS_PARSED=${readOracleRows.length}`)
console.log(`OBSERVED_ROWS_PARSED=${observed.length}`)
console.log(
	`REQUIRED_KEYS=${REQUIRED_KEYS.length} MISSING_OBSERVED=${missingObserved.length} MISSING_ORACLE=${missingOracle.length} MISSING_READ_ORACLE=${missingReadOracle.length} EXTRA_OBSERVED=${extraObserved.length}`,
)
console.log(`DUPLICATE_ORACLE_KEYS=${duplicateOracleKeys.length} DUPLICATE_OBSERVED_KEYS=${duplicateObservedKeys.length} DUPLICATE_READ_KEYS=${duplicateReadKeys.length}`)
console.log(`MISMATCH_COUNT=${mismatches.length} READ_ROW_MISMATCH_COUNT=${readRowMismatches.length}`)
for (const m of mismatches) console.log(`MISMATCH ${m.key}: ${m.details.join("; ")}`)
for (const m of readRowMismatches) console.log(`READ_MISMATCH ${m.key}: ${m.details.join("; ")}`)
for (const c of controls) console.log(`NEGATIVE_CONTROL ${c.name} detected=${c.detected} :: ${c.detail}`)
console.log(`ORACLE_ROWS_SHA256=${receipt.oracleRowsSha256}`)
console.log(`AA0507_CORRESPONDENCE=${pass ? "PASS" : "FAIL"}`)

if (receiptPath) writeFileSync(receiptPath, JSON.stringify(receipt, null, 2) + "\n", "utf8")
process.exit(pass ? 0 : 1)
