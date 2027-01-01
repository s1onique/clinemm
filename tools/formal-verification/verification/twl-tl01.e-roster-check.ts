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
import { createHash } from "node:crypto"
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

// ---- E01-E18 SUBKEY BINDING (W3) -------------------------------------------
//
// A family's `connected` list of FILE PATHS is not proof of connected
// execution. Every family must bind at least one SUBKEY naming a FULL test id
// that was ACTUALLY executed and PASSED in a genuine vitest JSON runner
// receipt, and the subkey file must have been built from THAT receipt (sha256).
// Path-only coverage, skipped/failed subcases, a wrong or missing test id, a
// mismatched source file, a tampered count and a stale receipt all fail.
type Subkey = { testId: string; file: string; status: string; assertion: string; observed: string }
type Subkeys = {
	boundReceiptSha256: string
	runnerTotalTests: number
	runnerPassedTests: number
	runnerFailedTests: number
	families: Record<string, Subkey[]>
}
const subkeysPath = optArg("subkeys")
const runnerReceiptPath = optArg("runner-receipt")
const subkeysByFamily = new Map<string, Subkey[]>()
const runnerById = new Map<string, { file: string; status: string }>()
let runnerReceiptSha = ""
if (subkeysPath === undefined || !existsSync(subkeysPath)) {
	failures.push(`SUBKEYS_INPUT_MISSING:${String(subkeysPath)}`)
} else if (runnerReceiptPath === undefined || !existsSync(runnerReceiptPath)) {
	failures.push(`RUNNER_RECEIPT_MISSING:${String(runnerReceiptPath)}`)
} else {
	const subkeys = JSON.parse(readFileSync(subkeysPath, "utf8")) as Subkeys
	const rawReceipt = readFileSync(runnerReceiptPath)
	const r = JSON.parse(rawReceipt.toString("utf8")) as {
		numTotalTests: number
		numPassedTests: number
		numFailedTests: number
		testResults: Array<{ name: string; assertionResults: Array<{ fullName: string; status: string }> }>
	}
	let counted = 0
	let passed = 0
	const outcomeLines: string[] = []
	for (const tr of r.testResults) {
		const file = tr.name.split("/").pop() ?? tr.name
		for (const a of tr.assertionResults) {
			counted += 1
			if (a.status === "passed") passed += 1
			outcomeLines.push(`${file}\u0000${a.fullName}\u0000${a.status}`)
			runnerById.set(a.fullName, { file, status: a.status })
		}
	}
	// The binding is over the deterministic test-OUTCOME ROSTER, not the raw
	// receipt bytes: a vitest JSON carries timestamps, so raw-byte binding would
	// make a FRESH identical run read as stale.
	outcomeLines.sort()
	runnerReceiptSha = createHash("sha256").update(outcomeLines.join("\n")).digest("hex")
	if (subkeys.boundReceiptSha256 !== runnerReceiptSha) {
		failures.push(`RUNNER_RECEIPT_STALE:bound=${subkeys.boundReceiptSha256}:given=${runnerReceiptSha}`)
	}
	// Tampered counts: the receipt's declared totals must equal what its own
	// assertion results actually say.
	if (counted !== r.numTotalTests) failures.push(`RUNNER_COUNT_TAMPER:total=${r.numTotalTests}:actual=${counted}`)
	if (passed !== r.numPassedTests) failures.push(`RUNNER_COUNT_TAMPER:passed=${r.numPassedTests}:actual=${passed}`)
	if (passed !== r.numTotalTests) failures.push(`RUNNER_NOT_ALL_PASSED:${passed}/${r.numTotalTests}`)
	if (counted !== subkeys.runnerTotalTests) failures.push(`RUNNER_TOTAL_DRIFT:subkeys=${subkeys.runnerTotalTests}:receipt=${counted}`)
	for (const [famId, list] of Object.entries(subkeys.families)) subkeysByFamily.set(famId, list)
}

// ---- per-family resolution against BOTH streams -----------------------------
let modeledTotal = 0
let modeledResolved = 0
let admissionTotal = 0
let admissionResolved = 0
let subkeyTotal = 0
let subkeyBound = 0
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
	// C2 admission subkeys: each must resolve in BOTH admission streams and EVERY
	// safety-relevant column must agree EXACTLY.
	//
	// ACT-CLINEMM-TWL-TL01-C5-R2 (W1): the former permissive branch — which
	// excused a route disagreement for a restored key declaring a local contract
	// with no executor/workspace registration — is REMOVED. Those twelve keys are
	// now ordinary members of the closed domain (the model carries the INHERITED
	// effective facts), so any disagreement is a family failure.
	for (const key of fam.admissionKeys ?? []) {
		admissionTotal += 1
		const o = admissionOracle.get(key)
		const p = admissionProducer.get(key)
		if (o === undefined) familyFailures.push(`ADMISSION_ORACLE_MISSING:${key}`)
		if (p === undefined) familyFailures.push(`ADMISSION_PRODUCER_MISSING:${key}`)
		if (o !== undefined && p !== undefined) {
			let agree = true
			for (const field of ["route", "admission", "stage", "reason", "requirement_after"] as const) {
				if (o[field] !== p[field]) {
					agree = false
					familyFailures.push(`ADMISSION_DISAGREEMENT:${key}:${field}:oracle=${o[field]}:producer=${p[field]}`)
				}
			}
			if (agree) admissionResolved += 1
		}
	}
	// ---- E01-E18 SUBKEY: real executed runner evidence for this family --------
	const boundSubkeys: string[] = []
	const bound = subkeysByFamily.get(fam.id) ?? []
	if (subkeysByFamily.size > 0) {
		if (bound.length === 0) {
			// A family carried only by file paths is PATH-ONLY PSEUDO COVERAGE.
			familyFailures.push(fam.connected.length > 0 ? "PATH_ONLY_PSEUDO_COVERAGE" : "SUBKEY_MISSING")
		}
		for (const sk of bound) {
			const hit = runnerById.get(sk.testId)
			if (hit === undefined) {
				familyFailures.push(`SUBKEY_TEST_NOT_FOUND:${sk.testId}`)
				continue
			}
			if (hit.status !== "passed") familyFailures.push(`SUBKEY_NOT_PASSED:${sk.testId}:${hit.status}`)
			if (hit.file !== sk.file) familyFailures.push(`SUBKEY_FILE_MISMATCH:${sk.testId}:${hit.file}!=${sk.file}`)
			if (sk.assertion.trim().length === 0) familyFailures.push(`SUBKEY_ASSERTION_MISSING:${sk.testId}`)
			if (sk.observed.trim().length === 0) familyFailures.push(`SUBKEY_OBSERVED_MISSING:${sk.testId}`)
			if (hit.status === "passed" && hit.file === sk.file && sk.assertion.trim().length > 0 && sk.observed.trim().length > 0) {
				boundSubkeys.push(sk.testId)
			}
		}
	}
	subkeyTotal += bound.length
	subkeyBound += boundSubkeys.length
	for (const f of familyFailures) failures.push(`${fam.id}:${f}`)
	familyResults.push({
		id: fam.id,
		modeledKeys: fam.modeledKeys.length,
		connectedWitnesses: fam.connected.length,
		subkeys: bound.length,
		subkeysBound: boundSubkeys.length,
		ok: familyFailures.length === 0,
		failures: familyFailures,
	})
}

// ---- subkey family coverage: every E01..E18 must carry a bound subkey -------
if (subkeysByFamily.size > 0) {
	for (const id of expectedIds) if (!subkeysByFamily.has(id)) failures.push(`SUBKEY_FAMILY_MISSING:${id}`)
	for (const id of subkeysByFamily.keys()) if (!expectedIds.includes(id)) failures.push(`SUBKEY_EXTRA_FAMILY:${id}`)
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
	subkeyFile: subkeysPath ?? null,
	runnerReceipt: runnerReceiptPath ?? null,
	runnerReceiptSha256: runnerReceiptSha,
	subkeys: subkeyTotal,
	subkeysBound: subkeyBound,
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
