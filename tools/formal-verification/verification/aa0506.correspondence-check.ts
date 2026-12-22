// ACT-CLINEMM-AA-05-06-DHP02-INSPECTION-AND-TOOLCHAIN-AUTHORITY-QUALIFICATION-01
//
// EXECUTED FORMAL CORRESPONDENCE COMPARATOR.
//
// Compares the PRODUCED verified-model oracle rows
// (aa0506.correspondence-harness.dfy, compiled and executed) with the REAL
// observed governing result of the no-spawn evaluator on the incident fixture
// key roster (aa0506.correspondence-observed.json).
//
// Shared fields compared: governing decision, governing source, parse syntax
// status. Availability is a MODEL-ONLY input dimension (the evaluator does not
// produce it) and is recorded as unobserved, never conflated with authority.
//
// Usage:
//   bun tools/formal-verification/verification/aa0506.correspondence-check.ts \
//     <oracle-rows.txt> <observed-rows.json> [receipt.json]
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"

const [oraclePath, observedPath, receiptPath] = process.argv.slice(2)
if (!oraclePath || !observedPath) {
	console.error("usage: aa0506.correspondence-check.ts <oracle-rows.txt> <observed-rows.json> [receipt.json]")
	process.exit(2)
}

function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

interface OracleRow {
	key: string
	fields: Record<string, string>
}

function parseOracle(text: string): OracleRow[] {
	const rows: OracleRow[] = []
	for (const line of text.split("\n")) {
		if (!line.startsWith("AA0506_ROW|")) continue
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

const oracleText = readFileSync(oraclePath, "utf8")
const observedText = readFileSync(observedPath, "utf8")
const observedDoc = JSON.parse(observedText) as ObservedDoc
const oracleRows = parseOracle(oracleText)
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

const controlsDetected = controls.every((c) => c.detected)
const coverageOk = missingObserved.length === 0 && extraObserved.length === 0 && missingOracle.length === 0
const uniquenessOk = duplicateOracleKeys.length === 0 && duplicateObservedKeys.length === 0
const pass = coverageOk && uniquenessOk && mismatches.length === 0 && controlsDetected

const receipt = {
	act: "ACT-CLINEMM-AA-05-06-DHP02-INSPECTION-AND-TOOLCHAIN-AUTHORITY-QUALIFICATION-01",
	comparator: "aa0506.correspondence-check.ts",
	comparatorSha256: sha256(readFileSync(new URL(import.meta.url), "utf8")),
	oracleRowsPath: oraclePath,
	oracleRowsSha256: sha256(oracleText),
	observedRowsPath: observedPath,
	observedRowsSha256: sha256(observedText),
	requiredKeys: REQUIRED_KEYS,
	oracleRowCount: oracleRows.length,
	observedRowCount: observed.length,
	missingObserved,
	missingOracle,
	extraObserved,
	duplicateOracleKeys,
	duplicateObservedKeys,
	mismatchCount: mismatches.length,
	mismatches,
	negativeControls: controls,
	negativeControlsAllDetected: controlsDetected,
	coverageOk,
	uniquenessOk,
	modelOnlyDimensions: [
		"availability (executable toolchain presence) — model input; the no-spawn evaluator does not emit it; recorded as unobserved, never authority",
	],
	pass,
}

console.log(`ORACLE_ROWS_PARSED=${oracleRows.length}`)
console.log(`OBSERVED_ROWS_PARSED=${observed.length}`)
console.log(
	`REQUIRED_KEYS=${REQUIRED_KEYS.length} MISSING_OBSERVED=${missingObserved.length} MISSING_ORACLE=${missingOracle.length} EXTRA_OBSERVED=${extraObserved.length}`,
)
console.log(`DUPLICATE_ORACLE_KEYS=${duplicateOracleKeys.length} DUPLICATE_OBSERVED_KEYS=${duplicateObservedKeys.length}`)
console.log(`MISMATCH_COUNT=${mismatches.length}`)
for (const m of mismatches) console.log(`MISMATCH ${m.key}: ${m.details.join("; ")}`)
for (const c of controls) console.log(`NEGATIVE_CONTROL ${c.name} detected=${c.detected} :: ${c.detail}`)
console.log(`ORACLE_ROWS_SHA256=${receipt.oracleRowsSha256}`)
console.log(`AA0506_CORRESPONDENCE=${pass ? "PASS" : "FAIL"}`)

if (receiptPath) writeFileSync(receiptPath, JSON.stringify(receipt, null, 2) + "\n", "utf8")
process.exit(pass ? 0 : 1)
