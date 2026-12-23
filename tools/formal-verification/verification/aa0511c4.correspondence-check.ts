// ACT-CLINEMM-AA-05-11-C5-INTEGRATED-EXECUTABLE-QUALIFICATION-CLOSURE-01
//
// C4-SPECIFIC EXECUTED FORMAL CORRESPONDENCE COMPARATOR.
//
// Compares the PRODUCED verified-C4-model oracle rows
// (aa0511c4.correspondence-harness.dfy, compiled+executed -> oracle-rows.txt)
// with the INDEPENDENT production observed rows (observed-rows.json, produced
// at the real decision/kernel/coordinator seams by the C5 witness harness).
//
// MODEL-ONLY keys (dimensions not observable in production) are reported
// separately and NEVER counted as correspondence successes.
//
// Usage:
//   bun tools/formal-verification/verification/aa0511c4.correspondence-check.ts \
//     <oracle-rows.txt> <observed-rows.json> [receipt.json]
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"

const [_node, _script, oraclePath, observedPath, receiptPath] = process.argv
if (!oraclePath || !observedPath) {
	console.error("usage: aa0511c4.correspondence-check.ts <oracle-rows.txt> <observed-rows.json> [receipt.json]")
	process.exit(2)
}

function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

interface Row {
	kind: string
	key: string
	fields: Record<string, string>
}

function parseOracle(text: string): Row[] {
	const rows: Row[] = []
	for (const line of text.split("\n")) {
		const trimmed = line.trim()
		if (!trimmed.startsWith("AA0511C4_")) continue
		const parts = trimmed.split("|")
		const kind = parts[0].replace("AA0511C4_", "")
		const key = parts[1]
		const fields: Record<string, string> = {}
		for (const kv of parts.slice(2)) {
			const idx = kv.indexOf("=")
			if (idx > 0) fields[kv.slice(0, idx)] = kv.slice(idx + 1)
		}
		rows.push({ kind, key, fields })
	}
	return rows
}

// MODEL-ONLY keys: a dimension with NO production observation.
const MODEL_ONLY_KEYS: Record<string, string> = {
	"A-ELIGIBLE-waits-observable": "distinct committed waits carry no occurrence identity at setTurnPhase",
	"P-INCOMPLETE-NO-GAIN": "abstract MeasuredImprovement predicate row",
	"P-UNPROTECTED-NO-GAIN": "abstract MeasuredImprovement predicate row",
	"P-NO-DECREASE": "abstract MeasuredImprovement predicate row",
	"P-MODEL-WITNESS-IMPROVEMENT": "abstract model witness accounting (setup 1->1)",
}

const oracleRows = parseOracle(readFileSync(oraclePath, "utf8"))
const oracleByKey = new Map<string, Row>()
const duplicateOracle: string[] = []
for (const row of oracleRows) {
	if (oracleByKey.has(row.key)) duplicateOracle.push(row.key)
	oracleByKey.set(row.key, row)
}

const requiredKeys = oracleRows
	.map((row) => row.key)
	.filter((key) => !(key in MODEL_ONLY_KEYS))
	.sort()
const modelOnlyKeys = oracleRows.map((row) => row.key).filter((key) => key in MODEL_ONLY_KEYS)

interface ObservedFile {
	rows: Row[]
}

function compare(observed: ObservedFile): {
	missing: string[]
	extra: string[]
	duplicates: string[]
	mismatchCount: number
	mismatches: Array<{ key: string; oracle: Record<string, string>; observed: Record<string, string> }>
} {
	const observedByKey = new Map<string, Row>()
	const duplicates: string[] = []
	for (const row of observed.rows) {
		if (observedByKey.has(row.key)) duplicates.push(row.key)
		observedByKey.set(row.key, row)
	}
	const missing: string[] = []
	const extra: string[] = []
	const mismatches: Array<{ key: string; oracle: Record<string, string>; observed: Record<string, string> }> = []
	const requiredSet = new Set(requiredKeys)
	for (const key of requiredKeys) {
		if (!observedByKey.has(key)) missing.push(key)
	}
	for (const key of observedByKey.keys()) {
		if (!requiredSet.has(key)) extra.push(key)
	}
	for (const key of requiredKeys) {
		const oracle = oracleByKey.get(key)
		const obs = observedByKey.get(key)
		if (!oracle || !obs) continue
		const oracleFields = oracle.fields
		const obsFields = obs.fields
		const fieldKeys = new Set([...Object.keys(oracleFields), ...Object.keys(obsFields)])
		let differs = false
		for (const f of fieldKeys) {
			if (oracleFields[f] !== obsFields[f]) differs = true
		}
		if (differs) mismatches.push({ key, oracle: oracleFields, observed: obsFields })
	}
	return { missing, extra, duplicates, mismatchCount: mismatches.length, mismatches }
}

const observedText = readFileSync(observedPath, "utf8")
const parseObservedFile = JSON.parse(observedText) as ObservedFile

function cloneObserved(): ObservedFile {
	return JSON.parse(JSON.stringify(parseObservedFile)) as ObservedFile
}

function detected(mutated: ObservedFile): boolean {
	const r = compare(mutated)
	return r.missing.length > 0 || r.extra.length > 0 || r.duplicates.length > 0 || r.mismatchCount > 0
}

const controls: Record<string, string> = {}
function setField(mutated: ObservedFile, key: string, field: string, value: string): void {
	const row = mutated.rows.find((r) => r.key === key)
	if (row) row.fields[field] = value
}

// P1 fabricated gain: claim improvement=true on P-W2-COMPLETE (oracle false).
{
	const m = cloneObserved()
	setField(m, "P-W2-COMPLETE", "improvement", "true")
	controls.P1_fabricated_gain = detected(m) ? "DETECTED" : "MISSED"
}
// P2 confused phase/commit: claim waitsObservable=true where production is UNKNOWN.
{
	const m = cloneObserved()
	setField(m, "A-WAIT-UNOBSERVABLE", "waitsObservable", "true")
	controls.P2_phase_commit_confusion = detected(m) ? "DETECTED" : "MISSED"
}
// P3 approval/execution terminal confusion: flip an eligibility decision.
{
	const m = cloneObserved()
	setField(m, "E-ELIGIBLE-authority", "eligible", "false")
	controls.P3_decision_flip = detected(m) ? "DETECTED" : "MISSED"
}
// P4 missing key: drop one required observed row.
{
	const m = cloneObserved()
	m.rows = m.rows.filter((r) => r.key !== "O-SHAPE-COMPLETE")
	controls.P4_missing_key = detected(m) ? "DETECTED" : "MISSED"
}
// P5 duplicate key: duplicate a required observed row.
{
	const m = cloneObserved()
	const row = m.rows.find((r) => r.key === "E-UNCLASSIFIED-refused")
	if (row) m.rows.push(JSON.parse(JSON.stringify(row)))
	controls.P5_duplicate_key = detected(m) ? "DETECTED" : "MISSED"
}
// P6 extra/foreign key: add an unexpected observed row.
{
	const m = cloneObserved()
	m.rows.push({ kind: "DECISION", key: "X-FOREIGN", fields: { eligible: "true", readFiles: "true" } })
	controls.P6_extra_key = detected(m) ? "DETECTED" : "MISSED"
}
// P7 output truthfulness mismatch: flip a truncation status.
{
	const m = cloneObserved()
	setField(m, "O-EXCERPT-TRUNCATED", "truncated", "false")
	controls.P7_output_status_mismatch = detected(m) ? "DETECTED" : "MISSED"
}

// Re-run the UNPERTURBED comparison after all controls.
const unperturbed = compare(parseObservedFile)
const controlsDetected = Object.values(controls).filter((v) => v === "DETECTED").length
const controlsTotal = Object.keys(controls).length
const pass =
	unperturbed.missing.length === 0 &&
	unperturbed.extra.length === 0 &&
	unperturbed.duplicates.length === 0 &&
	unperturbed.mismatchCount === 0 &&
	controlsDetected === controlsTotal

const receipt = {
	act: "ACT-CLINEMM-AA-05-11-C5-INTEGRATED-EXECUTABLE-QUALIFICATION-CLOSURE-01",
	class: "C4-SPECIFIC EXECUTED FORMAL CORRESPONDENCE (verified C4 model oracle vs real production seams; inert fixtures; not LIVE)",
	oracle_sha256: sha256(readFileSync(oraclePath, "utf8")),
	observed_sha256: sha256(observedText),
	oracle_rows: oracleRows.length,
	observed_rows: parseObservedFile.rows.length,
	required_keys: requiredKeys.length,
	checked: requiredKeys.length,
	missing: unperturbed.missing,
	extra: unperturbed.extra,
	duplicates: [...duplicateOracle, ...unperturbed.duplicates],
	mismatch_count: unperturbed.mismatchCount,
	mismatches: unperturbed.mismatches,
	model_only_keys: modelOnlyKeys.map((k) => ({ key: k, reason: MODEL_ONLY_KEYS[k] })),
	perturbation_controls: controls,
	perturbation_detected: `${controlsDetected}/${controlsTotal}`,
	verdict: pass ? "AA0511C4_CORRESPONDENCE=PASS" : "AA0511C4_CORRESPONDENCE=FAIL",
}

if (receiptPath) {
	writeFileSync(receiptPath, JSON.stringify(receipt, null, 2) + "\n", "utf8")
}
process.stdout.write(JSON.stringify(receipt, null, 2) + "\n")
process.exit(pass ? 0 : 1)
