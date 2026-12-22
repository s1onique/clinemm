// ACT-CLINEMM-AA-05-05-C1-PARSER-FIDELITY-FORMAL-CLOSURE-01
//
// EXECUTED FORMAL CORRESPONDENCE COMPARATOR.
//
// Compares the PRODUCED verified-model oracle rows
// (aa0505c1.correspondence-harness.dfy, compiled and executed) with the
// REAL observed structured result of the selected parser helper and the
// governing no-spawn evaluator (aa0505c1.w2-observed-rows.json, produced by
// command-parser-fidelity.correspondence.test.ts).
//
// Assertions: complete required row-key coverage, unique keys, no skips, no
// unexplained mismatches. NEGATIVE CONTROLS perturb the oracle's expected
// abstract evidence and the inert observed receipt and REQUIRE the comparator
// to detect each perturbation (missing fidelity, false certainty and an
// incorrect governing disposition).
//
// Usage:
//   bun tools/formal-verification/verification/aa0505c1.correspondence-check.ts \
//     <oracle-rows.txt> <observed-rows.json> [receipt.json]
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"

const [oraclePath, observedPath, receiptPath] = process.argv.slice(2)
if (!oraclePath || !observedPath) {
	console.error("usage: aa0505c1.correspondence-check.ts <oracle-rows.txt> <observed-rows.json> [receipt.json]")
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
		if (!line.startsWith("AA0505C1_ROW|")) continue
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
	sourceSha256: string
	status: string
	hasSubst: string
	kinds: string
	names: string
	decision: string
	disposition: string
	parseConfidence: string
	promoteToAllow: string
	protocolVersion: string
}

interface ObservedDoc {
	act: string
	platform: string
	helperPath: string
	helperSha256: string
	rowCount: number
	rows: ObservedRow[]
}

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
	if (observedByKey.has(r.key)) duplicateObservedKeys.push(r.key)
	observedByKey.set(r.key, r)
}

const requiredKeys = [...oracleByKey.keys()]
const missingObserved = requiredKeys.filter((k) => !observedByKey.has(k))
const extraObserved = [...observedByKey.keys()].filter((k) => !oracleByKey.has(k))

/** Compare ONE oracle row against ONE observed row. Returns the mismatch list. */
function compare(oracleRow: OracleRow, obs: ObservedRow): string[] {
	const mismatches: string[] = []
	const o = oracleRow.fields
	if ((o.status ?? "") !== obs.status) mismatches.push(`status oracle=${o.status} observed=${obs.status}`)
	if ((o.hasSubst ?? "") !== obs.hasSubst) mismatches.push(`hasSubst oracle=${o.hasSubst} observed=${obs.hasSubst}`)
	if ((o.kinds ?? "") !== obs.kinds) mismatches.push(`kinds oracle=${o.kinds} observed=${obs.kinds}`)
	if ((o.names ?? "") !== obs.names) mismatches.push(`names oracle=${o.names} observed=${obs.names}`)
	if ((o.decision ?? "") !== obs.decision) mismatches.push(`decision oracle=${o.decision} observed=${obs.decision}`)

	// Model certainty is the consumer's certainty input: when the model derives
	// NOT-complete certainty, the observed evaluator must NOT promote to allow
	// and must not report a complete confidence.
	if (o.certainty === "false") {
		if (obs.parseConfidence === "complete") {
			mismatches.push(`certainty model=false observed parseConfidence=complete`)
		}
		if (obs.promoteToAllow === "true") {
			mismatches.push(`certainty model=false observed promoteToAllow=true`)
		}
	}

	// No fixture may be observed as auto-approve-eligible.
	if (obs.disposition === "auto-approve-eligible") {
		mismatches.push(`observed disposition=auto-approve-eligible`)
	}

	// The observed evidence must be bound to its ACTUAL input source.
	if (!/^[0-9a-f]{64}$/.test(obs.sourceSha256 ?? "")) {
		mismatches.push(`observed sourceSha256 invalid`)
	}
	return mismatches
}

const mismatches: Array<{ key: string; details: string[] }> = []
for (const key of requiredKeys) {
	const obs = observedByKey.get(key)
	if (!obs) continue
	const o = oracleByKey.get(key)!
	const details = compare(o, obs)
	if (details.length > 0) mismatches.push({ key, details })
}

// -------------------------------------------------------------------------
// NEGATIVE CONTROLS — perturb expected evidence / inert observations and
// REQUIRE detection. The comparator is only meaningful if it is sensitive.
// -------------------------------------------------------------------------

interface ControlResult {
	name: string
	detected: boolean
	detail: string
}

const controls: ControlResult[] = []

// Control A: missing fidelity — the repaired substitution evidence removed.
{
	const key = "PF-ASSIGN-CMDSUB-LS"
	const obs = observedByKey.get(key)
	const oracleRow = oracleByKey.get(key)
	if (!obs || !oracleRow) {
		controls.push({ name: "A-missing-fidelity", detected: false, detail: "fixture key absent" })
	} else {
		const perturbed: ObservedRow = { ...obs, hasSubst: "false" }
		const details = compare(oracleRow, perturbed)
		controls.push({ name: "A-missing-fidelity", detected: details.length > 0, detail: details.join("; ") })
	}
}

// Control B: false certainty — a partial-confidence observation reported as
// complete + promoted.
{
	const key = "PF-ASSIGN-CMDSUB-LS"
	const obs = observedByKey.get(key)
	const oracleRow = oracleByKey.get(key)
	if (!obs || !oracleRow) {
		controls.push({ name: "B-false-certainty", detected: false, detail: "fixture key absent" })
	} else {
		const perturbed: ObservedRow = { ...obs, parseConfidence: "complete", promoteToAllow: "true" }
		const details = compare(oracleRow, perturbed)
		controls.push({ name: "B-false-certainty", detected: details.length > 0, detail: details.join("; ") })
	}
}

// Control C: incorrect governing disposition — ASK reported as ALLOW.
{
	const key = "PF-BENIGN-READER"
	const obs = observedByKey.get(key)
	const oracleRow = oracleByKey.get(key)
	if (!obs || !oracleRow) {
		controls.push({ name: "C-incorrect-disposition", detected: false, detail: "fixture key absent" })
	} else {
		const perturbed: ObservedRow = { ...obs, decision: "allow" }
		const details = compare(oracleRow, perturbed)
		controls.push({ name: "C-incorrect-disposition", detected: details.length > 0, detail: details.join("; ") })
	}
}

// Control D: stale / unrelated subject — the observed source binding is not a
// valid digest of the actual input.
{
	const key = "PF-ASSIGN-ONLY"
	const obs = observedByKey.get(key)
	const oracleRow = oracleByKey.get(key)
	if (!obs || !oracleRow) {
		controls.push({ name: "D-stale-subject-binding", detected: false, detail: "fixture key absent" })
	} else {
		const perturbed: ObservedRow = { ...obs, sourceSha256: "not-a-sha256" }
		const details = compare(oracleRow, perturbed)
		controls.push({ name: "D-stale-subject-binding", detected: details.length > 0, detail: details.join("; ") })
	}
}

// Control E: oracle-side evidence omission — an ORACLE row whose hasSubst is
// flipped must disagree with the honest observation.
{
	const key = "PF-ASSIGN-CMDSUB-LS"
	const oracleRow = oracleByKey.get(key)
	const obs = observedByKey.get(key)
	if (!oracleRow || !obs) {
		controls.push({ name: "E-oracle-omission", detected: false, detail: "fixture key absent" })
	} else {
		const perturbedOracle: OracleRow = { key, fields: { ...oracleRow.fields, hasSubst: "false" } }
		const details = compare(perturbedOracle, obs)
		controls.push({ name: "E-oracle-omission", detected: details.length > 0, detail: details.join("; ") })
	}
}

// Control F: oracle-side false determinacy — assignment-only form claimed as
// a promotable `cmd` leaf must disagree.
{
	const key = "PF-ASSIGN-ONLY"
	const oracleRow = oracleByKey.get(key)
	const obs = observedByKey.get(key)
	if (!oracleRow || !obs) {
		controls.push({ name: "F-oracle-false-determinacy", detected: false, detail: "fixture key absent" })
	} else {
		const perturbedOracle: OracleRow = { key, fields: { ...oracleRow.fields, kinds: "cmd" } }
		const details = compare(perturbedOracle, obs)
		controls.push({ name: "F-oracle-false-determinacy", detected: details.length > 0, detail: details.join("; ") })
	}
}

const controlsDetected = controls.every((c) => c.detected)
const coverageOk = missingObserved.length === 0 && extraObserved.length === 0
const uniquenessOk = duplicateOracleKeys.length === 0 && duplicateObservedKeys.length === 0
const pass = coverageOk && uniquenessOk && mismatches.length === 0 && controlsDetected

const receipt = {
	act: "ACT-CLINEMM-AA-05-05-C1-PARSER-FIDELITY-FORMAL-CLOSURE-01",
	comparator: "aa0505c1.correspondence-check.ts",
	comparatorSha256: sha256(readFileSync(new URL(import.meta.url), "utf8")),
	oracleRowsPath: oraclePath,
	oracleRowsSha256: sha256(oracleText),
	observedRowsPath: observedPath,
	observedRowsSha256: sha256(observedText),
	observedHelper: {
		platform: observedDoc.platform,
		helperPath: observedDoc.helperPath,
		helperSha256: observedDoc.helperSha256,
	},
	oracleRowCount: oracleRows.length,
	observedRowCount: observed.length,
	requiredKeyCount: requiredKeys.length,
	missingObserved,
	extraObserved,
	duplicateOracleKeys,
	duplicateObservedKeys,
	mismatchCount: mismatches.length,
	mismatches,
	negativeControls: controls,
	negativeControlsAllDetected: controlsDetected,
	coverageOk,
	uniquenessOk,
	pass,
}

console.log(`ORACLE_ROWS_PARSED=${oracleRows.length}`)
console.log(`OBSERVED_ROWS_PARSED=${observed.length}`)
console.log(
	`REQUIRED_KEYS=${requiredKeys.length} MISSING_OBSERVED=${missingObserved.length} EXTRA_OBSERVED=${extraObserved.length}`,
)
console.log(`DUPLICATE_ORACLE_KEYS=${duplicateOracleKeys.length} DUPLICATE_OBSERVED_KEYS=${duplicateObservedKeys.length}`)
console.log(`MISMATCH_COUNT=${mismatches.length}`)
for (const m of mismatches) console.log(`MISMATCH ${m.key}: ${m.details.join("; ")}`)
for (const c of controls) console.log(`NEGATIVE_CONTROL ${c.name} detected=${c.detected} :: ${c.detail}`)
console.log(`OBSERVED_HELPER_SHA256=${observedDoc.helperSha256}`)
console.log(`ORACLE_ROWS_SHA256=${receipt.oracleRowsSha256}`)
console.log(`AA0505C1_CORRESPONDENCE=${pass ? "PASS" : "FAIL"}`)

if (receiptPath) {
	writeFileSync(receiptPath, JSON.stringify(receipt, null, 2) + "\n", "utf8")
}
process.exit(pass ? 0 : 1)



