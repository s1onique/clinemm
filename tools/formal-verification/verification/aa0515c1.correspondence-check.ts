// ACT-CLINEMM-AA-05-15-C1-CORPUS-AND-FORMAL-QUALIFICATION-CLOSURE-01
//
// EXECUTED FORMAL CORRESPONDENCE COMPARATOR for the AA-05-15 delivery
// transition. Compares the PRODUCED additive-model oracle rows
// (`aa0515c1.correspondence-harness.dfy`, compiled + executed) with INDEPENDENT
// production observations from the real coordinator seam
// (`aa0515c1.delivery-transition.correspondence.test.ts` -> observed-rows.json).
//
// MODEL-ONLY witness rows are reported separately and NEVER counted as
// production matches. Sensitivity controls prove the comparator detects every
// required mismatch type.
//
// Usage:
//   bun tools/formal-verification/verification/aa0515c1.correspondence-check.ts \
//     <oracle-rows.txt> <observed-rows.json> [receipt.json]
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"

const [_node, _script, oraclePath, observedPath, receiptPath] = process.argv
if (!oraclePath || !observedPath) {
	console.error("usage: aa0515c1.correspondence-check.ts <oracle-rows.txt> <observed-rows.json> [receipt.json]")
	process.exit(2)
}

function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

interface Row {
	key: string
	fields: Record<string, string>
}

function parseFields(parts: string[]): Record<string, string> {
	const fields: Record<string, string> = {}
	for (const kv of parts) {
		const idx = kv.indexOf("=")
		if (idx > 0) fields[kv.slice(0, idx)] = kv.slice(idx + 1)
	}
	return fields
}

function parseOracle(text: string): { rows: Row[]; witnesses: Row[] } {
	const rows: Row[] = []
	const witnesses: Row[] = []
	for (const line of text.split("\n")) {
		const trimmed = line.trim()
		if (trimmed.startsWith("AA0515C1_ROW|")) {
			const parts = trimmed.split("|")
			rows.push({ key: parts[1], fields: parseFields(parts.slice(2)) })
		} else if (trimmed.startsWith("AA0515C1_WITNESS|")) {
			const parts = trimmed.split("|")
			witnesses.push({ key: parts[1], fields: parseFields(parts.slice(2)) })
		}
	}
	return { rows, witnesses }
}

interface ObservedFile {
	rows: Array<Record<string, unknown>>
}

function deriveObserved(file: ObservedFile): Row[] {
	const rows: Row[] = []
	for (const raw of file.rows) {
		if (String(raw.witness) !== "AA0515C1-delivery-observation") continue
		rows.push({
			key: String(raw.key),
			fields: {
				delivery: String(raw.delivery),
				publications: String(raw.publications),
				approved: raw.approved ? "true" : "false",
			},
		})
	}
	return rows
}

interface Verdict {
	missing: string[]
	extra: string[]
	duplicates: string[]
	mismatches: Array<{ key: string; oracle: Record<string, string>; observed: Record<string, string> }>
	missingFields: string[]
}

function compare(oracle: Row[], observed: Row[]): Verdict {
	const oracleByKey = new Map<string, Row>()
	const duplicates: string[] = []
	for (const row of oracle) {
		if (oracleByKey.has(row.key)) duplicates.push(row.key)
		oracleByKey.set(row.key, row)
	}
	const observedByKey = new Map<string, Row>()
	for (const row of observed) {
		if (observedByKey.has(row.key)) duplicates.push(row.key)
		observedByKey.set(row.key, row)
	}
	const missing: string[] = []
	const mismatches: Verdict["mismatches"] = []
	const missingFields: string[] = []
	for (const key of [...oracleByKey.keys()].sort()) {
		const obs = observedByKey.get(key)
		if (!obs) {
			missing.push(key)
			continue
		}
		const o = oracleByKey.get(key)!
		let same = true
		for (const field of Object.keys(o.fields).sort()) {
			if (!(field in obs.fields)) {
				missingFields.push(`${key}.${field}`)
				same = false
			} else if (o.fields[field] !== obs.fields[field]) {
				same = false
			}
		}
		if (!same) mismatches.push({ key, oracle: o.fields, observed: obs.fields })
	}
	const extra = [...observedByKey.keys()].filter((key) => !oracleByKey.has(key)).sort()
	return { missing, extra, duplicates, mismatches, missingFields }
}

const oracleText = readFileSync(oraclePath, "utf8")
const observedText = readFileSync(observedPath, "utf8")
const observedFile = JSON.parse(observedText) as ObservedFile
const { rows: oracleRows, witnesses: modelOnly } = parseOracle(oracleText)
const observedRows = deriveObserved(observedFile)

const requiredKeys = oracleRows.map((row) => row.key).sort()
const base = compare(oracleRows, observedRows)
const pass =
	requiredKeys.length > 0 &&
	base.missing.length === 0 &&
	base.extra.length === 0 &&
	base.duplicates.length === 0 &&
	base.mismatches.length === 0 &&
	base.missingFields.length === 0

// --- sensitivity controls: the comparator MUST detect each mismatch type ---
const controls: Array<{ name: string; detected: boolean }> = []

const flipField = (key: string, field: string, value: string): Row[] =>
	oracleRows.map((row) => (row.key === key ? { key: row.key, fields: { ...row.fields, [field]: value } } : row))

controls.push({
	name: "C1-oracle-delivery-mismatch",
	detected: compare(flipField("unbound-path", "delivery", "GuidanceOnly"), observedRows).mismatches.length > 0,
})
controls.push({
	name: "C2-observed-missing-key",
	detected: compare(
		oracleRows,
		observedRows.filter((row) => row.key !== "avoidable-leaf"),
	).missing.includes("avoidable-leaf"),
})
controls.push({
	name: "C3-observed-extra-key",
	detected: compare(oracleRows, [
		...observedRows,
		{ key: "phantom-row", fields: { delivery: "Allowed", publications: "0", approved: "true" } },
	]).extra.includes("phantom-row"),
})
controls.push({
	name: "C4-observed-duplicate-key",
	detected: compare(oracleRows, [...observedRows, observedRows[0]]).duplicates.length > 0,
})
controls.push({
	name: "C5-false-completion-approved-flip",
	detected: compare(
		oracleRows,
		observedRows.map((row) =>
			row.key === "avoidable-leaf" ? { key: row.key, fields: { ...row.fields, approved: "true" } } : row,
		),
	).mismatches.length > 0,
})
controls.push({
	name: "C6-missing-field-publications",
	detected: compare(
		oracleRows,
		observedRows.map((row) =>
			row.key === "mixed"
				? { key: row.key, fields: { delivery: row.fields.delivery, approved: row.fields.approved } }
				: row,
		),
	).missingFields.length > 0,
})

const controlsPass = controls.every((c) => c.detected)
const receipt = {
	act_id: "ACT-CLINEMM-AA-05-15-C1-CORPUS-AND-FORMAL-QUALIFICATION-CLOSURE-01",
	oracle_sha256: sha256(oracleText),
	observed_sha256: sha256(observedText),
	required_keys: requiredKeys,
	required_key_count: requiredKeys.length,
	model_only_witnesses: modelOnly.map((w) => w.key),
	model_only_count: modelOnly.length,
	resolution: base,
	sensitivity_controls: controls,
	controls_pass: controlsPass,
	result: pass && controlsPass ? "CORRESPONDENCE_PASS" : "CORRESPONDENCE_FAIL",
}
if (receiptPath) writeFileSync(receiptPath, JSON.stringify(receipt, null, 2) + "\n", "utf8")
console.log(JSON.stringify(receipt, null, 2))
process.exit(receipt.result === "CORRESPONDENCE_PASS" ? 0 : 1)
