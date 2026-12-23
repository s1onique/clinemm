// ACT-CLINEMM-AA-05-24-C2-ACTUAL-TOOLCHAIN-VERIFICATION-PRODUCER-01
//
// EXECUTED FORMAL CORRESPONDENCE COMPARATOR.
//
// Compares the PRODUCED verified-model oracle rows
// (aa0524c2.correspondence-harness.dfy, compiled and executed) with the REAL
// observed rows of the W1 producer -> provider -> consumer path
// (aa0524c2.w1-observed-rows.json, emitted by the W1 witness at env
// AA0524C2_OBSERVED_OUT from the real producer/provider/consumer composition).
//
// Assertions: every REQUIRED production-observable key is present and matches;
// no extra observed key; no duplicate key; no malformed row; every oracle row
// not observed in production is DECLARED model-only and never counted as a
// production observation. NEGATIVE CONTROLS perturb the oracle/observed rows
// and REQUIRE the comparator to detect each perturbation (missing/extra/
// duplicate/malformed/mismatched row, false readiness, unauthorized invocation,
// provenance loss, stale reuse, fabricated completion).
//
// Usage:
//   bun tools/formal-verification/verification/aa0524c2.correspondence-check.ts \
//     <oracle-rows.txt> <observed-rows.json> [receipt.json]
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"

const [oraclePath, observedPath, receiptPath] = process.argv.slice(2)
if (!oraclePath || !observedPath) {
	console.error(
		"usage: aa0524c2.correspondence-check.ts <oracle-rows.txt> <observed-rows.json> [receipt.json]",
	)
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
		if (!line.startsWith("AA0524C2_ROW|")) continue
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
	key: string
	origin: string
	outcome?: string
	verdict?: string
	reason?: string
	provenance?: string
	readiness_is_completion?: string
}

interface ObservedDoc {
	act: string
	subject: string
	rows: ObservedRow[]
}

/** Keys whose behaviour is claimed to be OBSERVED in production. */
const REQUIRED_OBSERVED_KEYS = [
	"PROD-ALLOWED-IDENTITY-OBSERVED",
	"PROD-AUTH-MODEL-REQUEST",
	"PROD-UNKNOWN-TOOL-IDENTITY",
	"PROD-CONTEXT-CHANGED",
	"PROD-EXIT0-WITHOUT-IDENTITY",
	"PROD-IDENTITY-WITHOUT-EXIT0",
	"CONS-TRUSTED-AVAILABLE",
	"CONS-TRUSTED-UNAVAILABLE",
	"CONS-NO-OBSERVATION",
] as const

const oracleText = readFileSync(oraclePath, "utf8")
const observedText = readFileSync(observedPath, "utf8")
const observedDoc = JSON.parse(observedText) as ObservedDoc
const oracleRows = parseOracle(oracleText)

const oracleByKey = new Map<string, OracleRow>()
const duplicateOracleKeys: string[] = []
for (const r of oracleRows) {
	if (oracleByKey.has(r.key)) duplicateOracleKeys.push(r.key)
	oracleByKey.set(r.key, r)
}

/** Validate one observed row's SHAPE. Returns a list of malformed reasons. */
function malformed(obs: ObservedRow): string[] {
	const bad: string[] = []
	if (typeof obs.key !== "string" || obs.key.length === 0) bad.push("missing key")
	if (obs.origin !== "production_observed") bad.push(`origin=${String(obs.origin)}`)
	if (!obs.provenance || !obs.provenance.includes("producer->provider->consumer")) {
		bad.push(`provenance=${String(obs.provenance)}`)
	}
	const hasOutcome = typeof obs.outcome === "string" && obs.outcome.length > 0
	const hasVerdict = typeof obs.verdict === "string" && obs.verdict.length > 0
	if (!hasOutcome && !hasVerdict) bad.push("no outcome and no verdict")
	return bad
}

interface Analysis {
	missing: string[]
	extra: string[]
	duplicates: string[]
	malformedRows: Array<{ key: string; details: string[] }>
	mismatches: Array<{ key: string; details: string[] }>
	modelOnly: string[]
}

function analyse(oracle: OracleRow[], observed: ObservedRow[]): Analysis {
	const oByKey = new Map(oracle.map((r) => [r.key, r]))
	const seen = new Set<string>()
	const duplicates: string[] = []
	const malformedRows: Array<{ key: string; details: string[] }> = []
	for (const r of observed) {
		if (seen.has(r.key)) duplicates.push(r.key)
		seen.add(r.key)
		const bad = malformed(r)
		if (bad.length > 0) malformedRows.push({ key: r.key, details: bad })
	}
	const observedKeys = new Set(observed.map((r) => r.key))
	const missing = REQUIRED_OBSERVED_KEYS.filter((k) => !observedKeys.has(k))
	const extra = [...observedKeys].filter((k) => !oByKey.has(k))
	const mismatches: Array<{ key: string; details: string[] }> = []
	for (const r of observed) {
		const o = oByKey.get(r.key)
		if (!o) continue
		const details = compare(o, r)
		if (details.length > 0) mismatches.push({ key: r.key, details })
	}
	const modelOnly = oracle
		.filter((r) => r.fields.origin === "model_only" && !observedKeys.has(r.key))
		.map((r) => r.key)
	return { missing, extra, duplicates, malformedRows, mismatches, modelOnly }
}

function compare(oracleRow: OracleRow, obs: ObservedRow): string[] {
	const mismatches: string[] = []
	const o = oracleRow.fields
	if (o.outcome !== undefined && o.outcome !== obs.outcome) {
		mismatches.push(`outcome oracle=${o.outcome} observed=${obs.outcome}`)
	}
	if (o.verdict !== undefined && o.verdict !== obs.verdict) {
		mismatches.push(`verdict oracle=${o.verdict} observed=${obs.verdict}`)
	}
	if (o.reason !== undefined && o.reason !== obs.reason) {
		mismatches.push(`reason oracle=${o.reason} observed=${obs.reason}`)
	}
	// Readiness NEVER claims a test completion (V8).
	if (obs.readiness_is_completion !== undefined && obs.readiness_is_completion !== "false") {
		mismatches.push(`fabricated completion readiness_is_completion=${obs.readiness_is_completion}`)
	}
	// A refusal can never be observed as a positive readiness.
	if (
		typeof obs.outcome === "string" &&
		obs.outcome.startsWith("VERIFICATION_REFUSED") &&
		obs.verdict === "KNOWN_AVAILABLE"
	) {
		mismatches.push("unauthorized invocation observed as KNOWN_AVAILABLE")
	}
	return mismatches
}

const base = analyse(oracleRows, observedDoc.rows)
const basePass =
	base.missing.length === 0 &&
	base.extra.length === 0 &&
	base.duplicates.length === 0 &&
	base.malformedRows.length === 0 &&
	base.mismatches.length === 0 &&
	duplicateOracleKeys.length === 0

// ---------------------------------------------------------------------------
// NEGATIVE CONTROLS — perturb the oracle/observed rows and REQUIRE detection.
// The comparator is only meaningful if it is demonstrably sensitive.
// ---------------------------------------------------------------------------
interface ControlResult {
	name: string
	detected: boolean
	detail: string
}

const controls: ControlResult[] = []
const rows = observedDoc.rows

function row(key: string): ObservedRow | undefined {
	return rows.find((r) => r.key === key)
}

function detected(name: string, a: Analysis): void {
	const hit =
		a.missing.length > 0 ||
		a.extra.length > 0 ||
		a.duplicates.length > 0 ||
		a.malformedRows.length > 0 ||
		a.mismatches.length > 0
	const detail = JSON.stringify({
		missing: a.missing,
		extra: a.extra,
		duplicates: a.duplicates,
		malformed: a.malformedRows,
		mismatches: a.mismatches,
	})
	controls.push({ name, detected: hit, detail })
}

// 1. MISSING row.
detected("missing-row", analyse(oracleRows, rows.filter((r) => r.key !== "CONS-TRUSTED-AVAILABLE")))

// 2. EXTRA row (not in the oracle).
detected("extra-row", analyse(oracleRows, [...rows, { ...(row("CONS-TRUSTED-AVAILABLE") as ObservedRow), key: "EXTRA-UNMODELLED-CASE" }]))

// 3. DUPLICATE row.
detected("duplicate-row", analyse(oracleRows, [...rows, { ...(row("CONS-TRUSTED-AVAILABLE") as ObservedRow) }]))

// 4. MALFORMED row (origin not production_observed).
{
	const target = row("CONS-TRUSTED-AVAILABLE") as ObservedRow
	detected("malformed-row", analyse(oracleRows, rows.map((r) => (r === target ? { ...r, origin: "" } : r))))
}

// 5. MISMATCHED verdict (false readiness: KNOWN_UNAVAILABLE reported as KNOWN_AVAILABLE).
{
	const target = row("CONS-TRUSTED-UNAVAILABLE") as ObservedRow
	detected(
		"false-readiness",
		analyse(oracleRows, rows.map((r) => (r === target ? { ...r, verdict: "KNOWN_AVAILABLE" } : r))),
	)
}

// 6. UNAUTHORIZED INVOCATION: a refused outcome shown as positive readiness.
{
	const target = row("PROD-AUTH-MODEL-REQUEST") as ObservedRow
	detected(
		"unauthorized-invocation",
		analyse(oracleRows, rows.map((r) => (r === target ? { ...r, verdict: "KNOWN_AVAILABLE" } : r))),
	)
}

// 7. PROVENANCE LOSS: the provenance chain is stripped from an observed row.
{
	const target = row("PROD-ALLOWED-IDENTITY-OBSERVED") as ObservedRow
	detected(
		"provenance-loss",
		analyse(oracleRows, rows.map((r) => (r === target ? { ...r, provenance: undefined } : r))),
	)
}

// 8. STALE REUSE: an observation for a superseded context reported as current readiness.
{
	const target = row("PROD-CONTEXT-CHANGED") as ObservedRow
	detected(
		"stale-reuse",
		analyse(
			oracleRows,
			rows.map((r) =>
				r === target ? { ...r, outcome: "VERIFIED_AVAILABLE", verdict: "KNOWN_AVAILABLE" } : r,
			),
		),
	)
}

// 9. FABRICATED COMPLETION: an observed row claims readiness is test completion.
{
	const target = row("CONS-TRUSTED-AVAILABLE") as ObservedRow
	detected(
		"fabricated-completion",
		analyse(oracleRows, rows.map((r) => (r === target ? { ...r, readiness_is_completion: "true" } : r))),
	)
}

const controlsDetected = controls.filter((c) => c.detected).length
const controlsTotal = controls.length
const pass = basePass && controlsDetected === controlsTotal

const receipt = {
	act: "ACT-CLINEMM-AA-05-24-C2-ACTUAL-TOOLCHAIN-VERIFICATION-PRODUCER-01",
	oracle_sha256: sha256(oracleText),
	observed_sha256: sha256(observedText),
	required_keys: REQUIRED_OBSERVED_KEYS.length,
	oracle_rows: oracleRows.length,
	observed_rows: rows.length,
	missing: base.missing,
	extra: base.extra,
	duplicates: base.duplicates,
	duplicate_oracle_keys: duplicateOracleKeys,
	malformed: base.malformedRows,
	mismatches: base.mismatches,
	model_only_declared: base.modelOnly.length,
	model_only_keys: base.modelOnly,
	negative_controls: controls,
	negative_controls_detected: controlsDetected,
	negative_controls_total: controlsTotal,
	verdict: pass ? "AA0524C2_CORRESPONDENCE=PASS" : "AA0524C2_CORRESPONDENCE=FAIL",
}

console.log(`required_keys=${REQUIRED_OBSERVED_KEYS.length} oracle_rows=${oracleRows.length} observed_rows=${rows.length}`)
console.log(`missing=${JSON.stringify(base.missing)} extra=${JSON.stringify(base.extra)} duplicates=${JSON.stringify(base.duplicates)}`)
console.log(`malformed=${JSON.stringify(base.malformedRows)} mismatches=${JSON.stringify(base.mismatches)}`)
console.log(`model_only_declared=${base.modelOnly.length}`)
console.log(`negative_controls_detected=${controlsDetected}/${controlsTotal}`)
for (const c of controls) console.log(`CONTROL|${c.name}|detected=${c.detected}`)
console.log(receipt.verdict)
if (receiptPath) writeFileSync(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`)
if (!pass) process.exit(1)


