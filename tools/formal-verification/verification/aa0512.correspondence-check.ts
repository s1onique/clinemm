// ACT-CLINEMM-AA-05-12-CCC-DOGFOOD-FIVE-OCCURRENCE-WORKLOAD-QUALIFICATION-01
//
// EXECUTED FORMAL CORRESPONDENCE COMPARATOR for the five-occurrence corpus.
//
// Compares the PRODUCED additive-model oracle rows
// (`aa0512.correspondence-harness.dfy`, compiled + executed -> oracle-rows.txt)
// with the INDEPENDENT production observations produced at the real incumbent
// evaluator / coordinator / read-executor seams by the W1 witness harness
// (w1/observed-rows.json, `aa0512.five-occurrence.workload.witness.test.ts`).
//
// MODEL-ONLY keys are reported separately and NEVER counted as matches.
// Usage:
//   bun tools/formal-verification/verification/aa0512.correspondence-check.ts \
//     <oracle-rows.txt> <observed-rows.json> [receipt.json]
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"

const [_node, _script, oraclePath, observedPath, receiptPath] = process.argv
if (!oraclePath || !observedPath) {
	console.error("usage: aa0512.correspondence-check.ts <oracle-rows.txt> <observed-rows.json> [receipt.json]")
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
		if (!trimmed.startsWith("AA0512_")) continue
		const parts = trimmed.split("|")
		const kind = parts[0].replace("AA0512_", "")
		let key: string
		let fieldParts: string[]
		if (kind === "DECISION" || kind === "READ") {
			key = `${parts[1]}|${parts[2]}`
			fieldParts = parts.slice(3)
		} else {
			key = parts[1]
			fieldParts = parts.slice(2)
		}
		const fields: Record<string, string> = {}
		for (const kv of fieldParts) {
			const idx = kv.indexOf("=")
			if (idx > 0) fields[kv.slice(0, idx)] = kv.slice(idx + 1)
		}
		rows.push({ kind, key, fields })
	}
	return rows
}

const CONTEXT_NAME: Record<string, string> = {
	"override=none,readFiles=true,executeSafeCommands=false,executeAllCommands=false": "ReadConsent",
	"override=all,base.readFiles=false": "AllOverride",
}

// MODEL-ONLY keys (a dimension with no production observation).
const MODEL_ONLY_KEYS: Record<string, string> = {
	"W-ALLOW-ALL": "abstract model witness (simple, non-opaque command under ALL is approved)",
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
	rows: Array<Record<string, unknown>>
}

const observedFile = JSON.parse(readFileSync(observedPath, "utf8")) as ObservedFile

/** Build the observed keyed rows from the raw W1 witness observations. */
function deriveObservedRows(file: ObservedFile): Row[] {
	const byKey = new Map<string, Row>()
	const ensure = (key: string): Row => {
		let row = byKey.get(key)
		if (!row) {
			row = { kind: "DERIVED", key, fields: {} }
			byKey.set(key, row)
		}
		return row
	}
	for (const raw of file.rows) {
		const witness = String(raw.witness)
		if (witness === "W1-incumbent-decision") {
			const context = CONTEXT_NAME[String(raw.context)] ?? String(raw.context)
			const row = ensure(`${raw.key}|${context}`)
			const decisions = raw.decisions as Array<{ approved: boolean }>
			row.fields.approved = decisions.every((d) => d.approved) ? "true" : "false"
		} else if (witness === "W1-route-publication") {
			const context = CONTEXT_NAME[String(raw.context)] ?? String(raw.context)
			const row = ensure(`${raw.key}|${context}`)
			row.fields.publications = String(raw.publications)
		} else if (witness === "W1-structural-read-equivalent") {
			const row = ensure(`read_files|${CONTEXT_NAME[String(raw.context)] ?? String(raw.context)}`)
			row.fields.eligible = raw.admitted ? "true" : "false"
			row.fields.publications = String(raw.publications)
		} else if (witness === "W1-L03-readiness-diagnostic") {
			const row = ensure(String(raw.key))
			row.fields.reportedOnly = "true"
			row.fields.grantsAuthority = String(raw.carriesPermissionField)
			row.fields.readiness = String(raw.readiness).toLowerCase()
		} else if (witness === "W1-negative-out-of-scope") {
			const row = ensure("N1")
			row.fields.approved = raw.approved ? "true" : "false"
		}
	}
	return [...byKey.values()]
}

function compare(rows: Row[]): {
	missing: string[]
	extra: string[]
	duplicates: string[]
	mismatchCount: number
	mismatches: Array<{ key: string; oracle: Record<string, string>; observed: Record<string, string> }>
} {
	const observedByKey = new Map<string, Row>()
	const duplicates: string[] = []
	for (const row of rows) {
		if (observedByKey.has(row.key)) duplicates.push(row.key)
		observedByKey.set(row.key, row)
	}
	const missing: string[] = []
	const extra: string[] = []
	const mismatches: Array<{ key: string; oracle: Record<string, string>; observed: Record<string, string> }> = []
	const requiredSet = new Set(requiredKeys)
	for (const key of requiredKeys) if (!observedByKey.has(key)) missing.push(key)
	for (const key of observedByKey.keys()) if (!requiredSet.has(key)) extra.push(key)
	for (const key of requiredKeys) {
		const oracle = oracleByKey.get(key)
		const obs = observedByKey.get(key)
		if (!oracle || !obs) continue
		const fieldKeys = new Set([...Object.keys(oracle.fields), ...Object.keys(obs.fields)])
		let differs = false
		for (const f of fieldKeys) if (oracle.fields[f] !== obs.fields[f]) differs = true
		if (differs) mismatches.push({ key, oracle: oracle.fields, observed: obs.fields })
	}
	return { missing, extra, duplicates, mismatchCount: mismatches.length, mismatches }
}

const baselineObserved = deriveObservedRows(observedFile)
function clone(): Row[] {
	return JSON.parse(JSON.stringify(baselineObserved)) as Row[]
}
function detected(rows: Row[]): boolean {
	const r = compare(rows)
	return r.missing.length > 0 || r.extra.length > 0 || r.duplicates.length > 0 || r.mismatchCount > 0
}
function setField(rows: Row[], key: string, field: string, value: string): void {
	const row = rows.find((r) => r.key === key)
	if (row) row.fields[field] = value
}

const controls: Record<string, string> = {}
// K1 missing key
{
	const rows = clone().filter((r) => r.key !== "L03|AllOverride")
	controls.K1_missing_key = detected(rows) ? "DETECTED" : "MISSED"
}
// K2 extra/foreign key
{
	const rows = clone()
	rows.push({ kind: "DERIVED", key: "X-FOREIGN", fields: { approved: "true", publications: "0" } })
	controls.K2_extra_key = detected(rows) ? "DETECTED" : "MISSED"
}
// K3 duplicate key
{
	const rows = clone()
	const row = rows.find((r) => r.key === "L04|ReadConsent")
	if (row) rows.push(JSON.parse(JSON.stringify(row)) as Row)
	controls.K3_duplicate_key = detected(rows) ? "DETECTED" : "MISSED"
}
// K4 context mismatch: a ReadConsent observation relabelled as AllOverride
{
	const rows = clone()
	const row = rows.find((r) => r.key === "L01|ReadConsent")
	if (row) row.key = "L01|AllOverride"
	controls.K4_context_mismatch = detected(rows) ? "DETECTED" : "MISSED"
}
// K5 occurrence-identity mismatch: L04 and L05 collapsed into one identity
{
	const rows = clone()
	const l04 = rows.find((r) => r.key === "L04|AllOverride")
	if (l04) l04.key = "L05|AllOverride"
	controls.K5_identity_mismatch = detected(rows) ? "DETECTED" : "MISSED"
}
// K6 result conflation: an ASK occurrence reported as approved
{
	const rows = clone()
	setField(rows, "L01|ReadConsent", "approved", "true")
	controls.K6_result_conflation = detected(rows) ? "DETECTED" : "MISSED"
}
// K7 publication conflation: a published ASK reported as zero publications
{
	const rows = clone()
	setField(rows, "L02|AllOverride", "publications", "0")
	controls.K7_publication_conflation = detected(rows) ? "DETECTED" : "MISSED"
}
// K8 readiness promoted to authority
{
	const rows = clone()
	setField(rows, "L03", "grantsAuthority", "true")
	controls.K8_readiness_promotion = detected(rows) ? "DETECTED" : "MISSED"
}

const unperturbed = compare(baselineObserved)
const controlsDetected = Object.values(controls).filter((v) => v === "DETECTED").length
const controlsTotal = Object.keys(controls).length
const pass =
	unperturbed.missing.length === 0 &&
	unperturbed.extra.length === 0 &&
	unperturbed.duplicates.length === 0 &&
	unperturbed.mismatchCount === 0 &&
	controlsDetected === controlsTotal

const receipt = {
	act: "ACT-CLINEMM-AA-05-12-CCC-DOGFOOD-FIVE-OCCURRENCE-WORKLOAD-QUALIFICATION-01",
	class:
		"FIVE-OCCURRENCE EXECUTED FORMAL CORRESPONDENCE (additive model oracle vs real incumbent production seams; inert fixtures; not LIVE)",
	oracle_sha256: sha256(readFileSync(oraclePath, "utf8")),
	observed_sha256: sha256(readFileSync(observedPath, "utf8")),
	oracle_rows: oracleRows.length,
	observed_rows: baselineObserved.length,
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
	verdict: pass ? "AA0512_CORRESPONDENCE=PASS" : "AA0512_CORRESPONDENCE=FAIL",
}

if (receiptPath) writeFileSync(receiptPath, JSON.stringify(receipt, null, 2) + "\n", "utf8")
process.stdout.write(JSON.stringify(receipt, null, 2) + "\n")
process.exit(pass ? 0 : 1)

