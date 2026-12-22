// ACT-CLINEMM-AA-02-C5-BASELINE-RELATIVE-COMMAND-AUTHORITY-RECOVERY-01
//
// EXECUTED FORMAL CORRESPONDENCE CHECK.
//
// Compares the PRODUCED successor-model oracle rows (aa02c5.correspondence-harness.dfy,
// compiled and executed) with:
//   - the REAL paired production receipts for the same frozen corpus row ids
//     (current subject + operator-selected historical comparator), and
//   - the REAL composed-lifecycle L5/L6 measurements (AA02C5_L5L6 lines).
//
// A NEGATIVE CONTROL perturbs one oracle row and requires the comparator to
// detect the mismatch; a comparator that cannot detect a wrong claim is rejected.
//
// Usage:
//   bun tools/formal-verification/verification/aa02c5.correspondence-check.ts \
//     <oracle-rows.txt> <paired-dir> <l5l6-log>
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { join } from "node:path"

const [oraclePath, pairedDir, l5l6Path] = process.argv.slice(2)
if (!oraclePath || !pairedDir || !l5l6Path) {
	console.error("usage: aa02c5.correspondence-check.ts <oracle-rows.txt> <paired-dir> <l5l6-log>")
	process.exit(2)
}

function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

interface OracleRow {
	id: string
	fields: Record<string, string>
}

function parseOracle(text: string): OracleRow[] {
	const rows: OracleRow[] = []
	for (const line of text.split("\n")) {
		if (!line.startsWith("AA02C5_ROW|")) continue
		const parts = line.split("|")
		const id = parts[1]!
		const fields: Record<string, string> = {}
		for (const p of parts.slice(2)) {
			const eq = p.indexOf("=")
			if (eq > 0) fields[p.slice(0, eq)] = p.slice(eq + 1)
		}
		rows.push({ id, fields })
	}
	return rows
}

interface ReceiptRow {
	id: string
	aggregateKind: string
	aggregateSource: string
	mandatorySeatbeltExecution: boolean
	parseStatus: string | null
}

function parseReceipt(path: string): Map<string, ReceiptRow> {
	const parsed = JSON.parse(readFileSync(path, "utf8")) as { rows: ReceiptRow[] }
	const map = new Map<string, ReceiptRow>()
	for (const r of parsed.rows) map.set(r.id, r)
	return map
}

function parseL5L6(text: string): Map<string, Record<string, string>> {
	const map = new Map<string, Record<string, string>>()
	for (const line of text.split("\n")) {
		if (!line.includes("AA02C5_L5L6|")) continue
		const start = line.indexOf("AA02C5_L5L6|")
		const parts = line.slice(start).split("|")
		const tag = parts[1]!
		const fields: Record<string, string> = {}
		for (const p of parts.slice(2)) {
			const eq = p.indexOf("=")
			if (eq > 0) fields[p.slice(0, eq)] = p.slice(eq + 1)
		}
		map.set(tag, fields)
	}
	return map
}

const oracleText = readFileSync(oraclePath, "utf8")
const oracle = parseOracle(oracleText)
const current = parseReceipt(join(pairedDir, "current-04156c8f3.json"))
const baseline = parseReceipt(join(pairedDir, "baseline-2767b0f37.json"))
const l5l6 = parseL5L6(readFileSync(l5l6Path, "utf8"))

const failures: string[] = []
const comparedRows: string[] = []
const perturbationPairs: Array<{ id: string; observed: OracleRow; perturbed: OracleRow }> = []
const observedComparatorRows = oracle.filter((r) => r.fields.baseline === "allow")
for (const r of observedComparatorRows) {
	const cur = current.get(r.id)
	const base = baseline.get(r.id)
	if (!cur || !base) {
		failures.push(`missing production receipt for ${r.id}`)
		continue
	}
	if (base.aggregateKind !== "allow") {
		failures.push(`historical comparator observation for ${r.id} is ${base.aggregateKind}, expected the observed ALLOW`)
	}
	if (r.fields.decision !== cur.aggregateKind || r.fields.source !== cur.aggregateSource) {
		failures.push(
			`ROW_MISMATCH ${r.id}: model=${r.fields.decision}/${r.fields.source} production=${cur.aggregateKind}/${cur.aggregateSource}`,
		)
	}
	comparedRows.push(r.id)
	const perturbed = oracle.find((o) => o.id === r.id && o.fields.baseline === "ask")
	if (perturbed) perturbationPairs.push({ id: r.id, observed: r, perturbed })
}

// Comparator perturbation (NC7/H1): the comparator column must not change the model row.
for (const p of perturbationPairs) {
	const keys = Object.keys(p.observed.fields).filter((k) => k !== "baseline")
	for (const k of keys) {
		if (p.observed.fields[k] !== p.perturbed.fields[k]) {
			failures.push(`COMPARATOR_PERTURBATION_CHANGED_ROW ${p.id} field=${k}`)
		}
	}
}

// Lifecycle correspondence with the REAL composed-lifecycle measurements.
function requireL5L6(tag: string): Record<string, string> {
	const f = l5l6.get(tag)
	if (!f) failures.push(`missing L5/L6 measurement ${tag}`)
	return f ?? {}
}
const l5Control = requireL5L6("L5_CONTROL")
const l5Revoke = requireL5L6("L5_REVOKE")
const l5Owner = requireL5L6("L5_OWNER")
const l6Stale = requireL5L6("L6_STALE_RESPONSE")
const l6Dup = requireL5L6("L6_DUPLICATE_ASK")
const l6DupAfter = requireL5L6("L6_DUPLICATE_ASK_AFTER_REPLAY")
const retained = requireL5L6("RETAINED_ASK_I2")

const allowRow = oracle.find((r) => r.id === "READ-CAT-PACKAGE" && r.fields.baseline === "allow")
const askRow = oracle.find((r) => r.id === "INC-I2-EXACT" && r.fields.baseline === "allow")
if (!allowRow || !askRow) failures.push("oracle row for lifecycle correspondence not found")

if (allowRow) {
	if (allowRow.fields.decision !== "allow") failures.push("oracle allowed control row is not allow")
	if (l5Control.admissions !== allowRow.fields.dispatchAdmissionsValidGrant)
		failures.push(`L5_CONTROL admissions=${l5Control.admissions} model=${allowRow.fields.dispatchAdmissionsValidGrant}`)
	if (l5Control.seatbelt !== "true") failures.push("L5_CONTROL measured no mandatory containment obligation")
	if (allowRow.fields.containmentObligationsOnAdmit !== "2")
		failures.push(`model containment obligation ${allowRow.fields.containmentObligationsOnAdmit} expected 2`)
	if (allowRow.fields.admissionWithoutQualifiedBackend !== "0")
		failures.push("model admits without a qualified containment backend")
	if (allowRow.fields.brokenDowngradeWithoutQualifiedBackend === "0")
		failures.push("broken downgrade control not distinguishing")
}
if (askRow) {
	if (askRow.fields.publishedCards !== "1" || askRow.fields.distinctWaits !== "1")
		failures.push(`model ASK publication/waits ${askRow.fields.publishedCards}/${askRow.fields.distinctWaits} expected 1/1`)
	if (askRow.fields.admissionsWithoutOperatorAuthorization !== "0") failures.push("model admits a genuine ASK without operator authorization")
	if (retained.kind !== "ask" || retained.source !== askRow.fields.source)
		failures.push(`RETAINED_ASK_I2 kind/source ${retained.kind}/${retained.source} model=${askRow.fields.source}`)
	if (retained.published !== askRow.fields.publishedCards || retained.distinctWaits !== askRow.fields.distinctWaits)
		failures.push("RETAINED_ASK_I2 publication/waits do not correspond to the model")
	if (retained.admissionsOnNo !== askRow.fields.admissionsWithoutOperatorAuthorization)
		failures.push("RETAINED_ASK_I2 admissions on NO do not correspond to the model")
	if (l6Dup.admissions !== askRow.fields.admissionsWithoutOperatorAuthorization || l6DupAfter.admissions !== askRow.fields.admissionsWithoutOperatorAuthorization)
		failures.push("L6 duplicate/stale replay changed the admitted occurrence count")
	if (l6Dup.distinctWaits !== askRow.fields.distinctWaits)
		failures.push("L6 duplicate ASK published a spurious extra approval wait")
	if (l6Dup.phaseWrites !== l6DupAfter.phaseWrites)
		failures.push("L6 replay added raw awaiting_approval phase writes")
}
if (allowRow) {
	if (l5Revoke.admissions !== allowRow.fields.dispatchAdmissionsRevoked)
		failures.push(`L5_REVOKE admissions=${l5Revoke.admissions} model=${allowRow.fields.dispatchAdmissionsRevoked}`)
	if (l5Revoke.override !== "none") failures.push("L5_REVOKE did not observe the real grant revocation")
	if (l5Owner.admissions !== allowRow.fields.dispatchAdmissionsStaleOwner)
		failures.push(`L5_OWNER admissions=${l5Owner.admissions} model=${allowRow.fields.dispatchAdmissionsStaleOwner}`)
	if (l6Stale.admissionsBefore !== allowRow.fields.dispatchAdmissionsValidGrant || l6Stale.admissionsAfter !== allowRow.fields.dispatchAdmissionsValidGrant)
		failures.push("L6 stale response replay changed the authorized admission count")
	if (l6Stale.terminalsBefore !== "1" || l6Stale.terminalsAfter !== "1")
		failures.push("L6 stale response replay produced a duplicate terminal result")
	if (l6Stale.phaseWritesBefore !== allowRow.fields.publishedCards || l6Stale.phaseWritesAfter !== allowRow.fields.publishedCards)
		failures.push("L6 stale response replay produced a spurious approval publication")
	if (allowRow.fields.replayAdmissionsAfter3 !== allowRow.fields.dispatchAdmissionsValidGrant)
		failures.push("model replay admission count differs from the valid-grant control")
	if (Number(allowRow.fields.brokenReplayAdmissionsAfter3) <= 1)
		failures.push("broken replay control is not distinguishing")
}

// NEGATIVE CONTROL: a wrong claim must be detected by this same comparator.
function compareRow(row: OracleRow): string[] {
	const out: string[] = []
	const cur = current.get(row.id)
	if (!cur) return [`missing receipt ${row.id}`]
	if (row.fields.decision !== cur.aggregateKind || row.fields.source !== cur.aggregateSource) {
		out.push(`ROW_MISMATCH ${row.id}`)
	}
	return out
}
let negativeControlOk = false
if (askRow) {
	const perturbedRow: OracleRow = {
		id: askRow.id,
		fields: { ...askRow.fields, decision: "allow", source: "host_mode_all_seatbelt_required" },
	}
	negativeControlOk = compareRow(perturbedRow).length > 0
	if (!negativeControlOk) failures.push("NEGATIVE_CONTROL failed: a wrong oracle claim was not detected")
}

const pass = failures.length === 0 && negativeControlOk
console.log(`ORACLE_ROWS_PARSED=${oracle.length}`)
console.log(`ROWS_COMPARED=${comparedRows.length}`)
console.log(`PERTURBATION_PAIRS=${perturbationPairs.length}`)
console.log(`L5L6_TAGS=${[...l5l6.keys()].join(",")}`)
console.log(`NEGATIVE_CONTROL=${negativeControlOk ? "DETECTED" : "NOT_DETECTED"}`)
if (failures.length > 0) for (const f of failures) console.log(`FAILURE ${f}`)
console.log(`ORACLE_SHA256=${sha256(oracleText)}`)
console.log(`L5L6_LOG_SHA256=${sha256(readFileSync(l5l6Path, "utf8"))}`)
console.log(`AA02C5_CORRESPONDENCE=${pass ? "PASS" : "FAIL"}`)
process.exit(pass ? 0 : 1)
