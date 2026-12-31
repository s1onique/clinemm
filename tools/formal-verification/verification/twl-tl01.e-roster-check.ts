// ACT-CLINEMM-TWL-TL01 — E01-E18 FROZEN CONNECTED ROSTER VERIFIER.
//
// Verifies the FROZEN source-owned E01-E18 roster against the ACTUAL streams
// produced on the committed subject:
//
//   - every family's modeled key(s) resolve EXACTLY ONCE in BOTH the compiled
//     Dafny oracle stream and the independent real production-collector stream,
//     with every modeled decisive value (decision/reason/producer/pending/repair)
//     identical on both sides — exact N/N, no missing, extra or duplicate row;
//   - every family's connected witness path(s) exist on disk (unmodeled
//     properties are carried as separate connected assertions and are never
//     asserted from the formal oracle);
//   - the correspondence receipt's rejecting controls are present and all
//     rejected (12 paired stream controls + causal/negative controls).
//
// It reads the roster and the streams; it never rewrites either.
//
// Usage: bun twl-tl01.e-roster-check.ts [--roster <json>] [--receipt <json>] [--out <json>]
import { existsSync, readFileSync, writeFileSync } from "node:fs"

type Family = {
	readonly id: string
	readonly family: string
	readonly modeledKeys: readonly string[]
	readonly admissionKeys?: readonly string[]
	readonly connected: readonly string[]
}
type Row = {
	readonly key: string
	readonly decision: string
	readonly reason: string
	readonly producer: string
	readonly pending: string
	readonly repair: string
}

function optArg(name: string): string | undefined {
	const i = process.argv.indexOf(`--${name}`)
	return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : undefined
}

function parseRows(text: string, prefix: string): { rows: Map<string, Row>; total: number; duplicates: string[] } {
	const rows = new Map<string, Row>()
	const duplicates: string[] = []
	let total = -1
	for (const raw of text.split("\n")) {
		const line = raw.trim()
		if (line.length === 0) continue
		// ACT-CLINEMM-TWL-TL01-C2 (W3): the oracle stream now carries a SECOND
		// block (TL01C2 admission rows). The denominator must bind to THIS
		// prefix's own total line — a bare `_TOTAL=` match let TL01C2_TOTAL=64
		// overwrite TL01_TOTAL=288 and reported ORACLE_DENOMINATOR:64.
		if (line.startsWith(`${prefix}_TOTAL=`)) {
			total = Number(line.slice(`${prefix}_TOTAL=`.length))
			continue
		}
		if (!line.startsWith(`${prefix}|`)) continue
		const parts = line.split("|")
		const key = parts[1]
		const fields: Record<string, string> = {}
		for (let i = 2; i < parts.length; i += 1) {
			const eq = parts[i].indexOf("=")
			if (eq <= 0) continue
			fields[parts[i].slice(0, eq)] = parts[i].slice(eq + 1)
		}
		if (rows.has(key)) duplicates.push(key)
		rows.set(key, {
			key,
			decision: fields.decision ?? "",
			reason: fields.reason ?? "",
			producer: fields.producer ?? "",
			pending: fields.pending ?? "",
			repair: fields.repair ?? "",
		})
	}
	return { rows, total, duplicates }
}

/**
 * ACT-CLINEMM-TWL-TL01-C2 (W3) — admission-row parser (`TL01C2|` / `TL01C2P|`).
 * Row shape: PREFIX|key|route=..|admission=..|stage=..|reason=..|requirement_after=..
 */
function parseAdmissionRows(text: string, prefix: string): Map<string, Record<string, string>> {
	const rows = new Map<string, Record<string, string>>()
	for (const raw of text.split("\n")) {
		const line = raw.trim()
		if (!line.startsWith(`${prefix}|`)) continue
		const parts = line.split("|")
		const key = parts[1]
		const fields: Record<string, string> = {}
		for (let i = 2; i < parts.length; i += 1) {
			const eq = parts[i].indexOf("=")
			if (eq <= 0) continue
			fields[parts[i].slice(0, eq)] = parts[i].slice(eq + 1)
		}
		rows.set(key, fields)
	}
	return rows
}

const rosterPath = optArg("roster") ?? "tools/formal-verification/verification/twl-tl01.e-roster.json"
const receiptPath = optArg("receipt") ?? "tools/formal-verification/verification/twl-tl01.correspondence-receipt.json"
const oraclePath = optArg("oracle") ?? "tools/formal-verification/verification/twl-tl01.oracle-rows.txt"
const producerPath = optArg("producer") ?? "tools/formal-verification/verification/twl-tl01.producer-rows.txt"
const outPath = optArg("out")

const roster = JSON.parse(readFileSync(rosterPath, "utf8")) as { families: Family[] }
const oracle = parseRows(readFileSync(oraclePath, "utf8"), "TL01")
const producer = parseRows(readFileSync(producerPath, "utf8"), "TL01P")
// C2 admission streams: the compiled oracle's TL01C2 block and the INDEPENDENT
// real-producer TL01C2P block.
const admissionProducerPath =
	optArg("admission-producer") ?? "tools/formal-verification/verification/twl-tl01.admission-rows.txt"
const admissionOracle = parseAdmissionRows(readFileSync(oraclePath, "utf8"), "TL01C2")
const admissionProducer = parseAdmissionRows(readFileSync(admissionProducerPath, "utf8"), "TL01C2P")
const receipt = JSON.parse(readFileSync(receiptPath, "utf8")) as {
	summary: {
		controlsRequired: number
		controlsRejected: number
		controls: Array<{ id: string; stream: string; kind: string; rejected: boolean }>
	}
}

const failures: string[] = []
const familyResults: Array<Record<string, unknown>> = []

// ---- roster integrity: exactly E01..E18, once each --------------------------
const ids = roster.families.map((f) => f.id)
const expectedIds = Array.from({ length: 18 }, (_, i) => `E${String(i + 1).padStart(2, "0")}`)
if (ids.length !== 18) failures.push(`ROSTER_FAMILY_COUNT:${ids.length}`)
if (new Set(ids).size !== ids.length) failures.push("ROSTER_DUPLICATE_FAMILY")
for (const id of expectedIds) if (!ids.includes(id)) failures.push(`ROSTER_MISSING_FAMILY:${id}`)
for (const id of ids) if (!expectedIds.includes(id)) failures.push(`ROSTER_EXTRA_FAMILY:${id}`)

// ---- per-family resolution against BOTH streams -----------------------------
let modeledTotal = 0
let modeledResolved = 0
let admissionTotal = 0
let admissionResolved = 0
for (const fam of roster.families) {
	const familyFailures: string[] = []
	// Unmodeled properties must be carried by a real connected witness.
	for (const witness of fam.connected) {
		if (!existsSync(witness)) familyFailures.push(`CONNECTED_WITNESS_MISSING:${witness}`)
	}
	if (fam.modeledKeys.length === 0 && fam.connected.length === 0) {
		familyFailures.push("UNBOUND_FAMILY")
	}
	for (const key of fam.modeledKeys) {
		modeledTotal += 1
		const o = oracle.rows.get(key)
		const p = producer.rows.get(key)
		if (o === undefined) familyFailures.push(`ORACLE_ROW_MISSING:${key}`)
		if (p === undefined) familyFailures.push(`PRODUCER_ROW_MISSING:${key}`)
		if (o !== undefined && p !== undefined) {
			let agree = true
			for (const field of ["decision", "reason", "producer", "pending", "repair"] as const) {
				if (o[field] !== p[field]) {
					agree = false
					familyFailures.push(`DISAGREE:${key}:${field}:oracle=${o[field]}:producer=${p[field]}`)
				}
			}
			if (agree) modeledResolved += 1
		}
	}
	// C2 admission subkeys: each must resolve in BOTH admission streams and every
	// safety-relevant column must agree — except for the DECLARED
	// production-unreachable divergence (restore, local contract, no executor or
	// workspace registration), where EXACTLY route differs (oracle false,
	// producer true). Any other divergence is a family failure.
	for (const key of fam.admissionKeys ?? []) {
		admissionTotal += 1
		const o = admissionOracle.get(key)
		const p = admissionProducer.get(key)
		if (o === undefined) familyFailures.push(`ADMISSION_ORACLE_MISSING:${key}`)
		if (p === undefined) familyFailures.push(`ADMISSION_PRODUCER_MISSING:${key}`)
		if (o !== undefined && p !== undefined) {
			const declared =
				key.startsWith("occ=restore") &&
				key.includes("local=true") &&
				(key.includes("exec=false") || key.includes("ws=false"))
			let agree = true
			for (const field of ["route", "admission", "stage", "reason", "requirement_after"] as const) {
				if (declared && field === "route") {
					if (!(o.route === "false" && p.route === "true")) agree = false
				} else if (o[field] !== p[field]) {
					agree = false
				}
			}
			if (agree) admissionResolved += 1
			else familyFailures.push(`ADMISSION_DISAGREEMENT:${key}`)
		}
	}
	for (const f of familyFailures) failures.push(`${fam.id}:${f}`)
	familyResults.push({
		id: fam.id,
		modeledKeys: fam.modeledKeys.length,
		connectedWitnesses: fam.connected.length,
		ok: familyFailures.length === 0,
		failures: familyFailures,
	})
}

// ---- stream exactness (no missing/extra/duplicate rows) ---------------------
if (oracle.total !== 288) failures.push(`ORACLE_DENOMINATOR:${String(oracle.total)}`)
if (producer.total !== 150) failures.push(`PRODUCER_DENOMINATOR:${String(producer.total)}`)
if (oracle.rows.size !== oracle.total) failures.push(`ORACLE_ROWCOUNT:${oracle.rows.size}`)
if (producer.rows.size !== producer.total) failures.push(`PRODUCER_ROWCOUNT:${producer.rows.size}`)
if (oracle.duplicates.length > 0) failures.push(`ORACLE_DUPLICATE_ROWS:${oracle.duplicates.length}`)
if (producer.duplicates.length > 0) failures.push(`PRODUCER_DUPLICATE_ROWS:${producer.duplicates.length}`)
for (const key of producer.rows.keys()) {
	if (!oracle.rows.has(key)) failures.push(`PRODUCER_KEY_NOT_IN_ORACLE:${key}`)
}

// ---- rejecting controls: 12 paired stream controls + causal/negative --------
const controls = receipt.summary.controls
if (receipt.summary.controlsRequired !== 17) failures.push(`CONTROLS_REQUIRED:${receipt.summary.controlsRequired}`)
if (receipt.summary.controlsRejected !== 17) failures.push(`CONTROLS_REJECTED:${receipt.summary.controlsRejected}`)
const pairedKinds = ["missing", "extra", "duplicate", "stale_foreign_identity", "empty", "wrong_decision_effect"]
for (const stream of ["oracle", "producer"]) {
	const present = controls.filter((c) => c.stream === stream && c.rejected).map((c) => c.kind)
	for (const kind of pairedKinds) {
		if (!present.includes(kind)) failures.push(`PAIRED_CONTROL_MISSING:${stream}:${kind}`)
	}
}
const causalIds = [
	"causal-swapped-artifact-subject",
	"causal-false-summary",
	"causal-failed-subprocess",
	"causal-unknown-as-no-route",
	"causal-held-as-terminal-qualified-success",
]
for (const id of causalIds) {
	const c = controls.find((x) => x.id === id)
	if (!c || !c.rejected) failures.push(`CAUSAL_CONTROL_NOT_REJECTED:${id}`)
}

const result = {
	roster: rosterPath,
	oracle: oraclePath,
	producer: producerPath,
	families: roster.families.length,
	modeledKeys: modeledTotal,
	modeledResolved,
	oracleDenominator: oracle.total,
	producerDenominator: producer.total,
	controlsRequired: receipt.summary.controlsRequired,
	controlsRejected: receipt.summary.controlsRejected,
	familyResults,
	failures,
	ok: failures.length === 0,
}
if (outPath) writeFileSync(outPath, `${JSON.stringify(result, null, 2)}\n`)
console.log(JSON.stringify(result))
if (!result.ok) process.exit(1)
