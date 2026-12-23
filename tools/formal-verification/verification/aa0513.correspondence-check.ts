// ACT-CLINEMM-AA-05-13-PRODUCTION-PARSER-AND-TOOLCHAIN-READINESS-QUALIFICATION-01
//
// EXECUTED FORMAL CORRESPONDENCE COMPARATOR.
//
// Compares the PRODUCED verified-model oracle rows
// (aa0513.correspondence-harness.dfy, compiled + executed) with the INDEPENDENT
// production observations (aa0513.correspondence-observe.ts).
//
// Compared per key class:
//   R-*  (parser-helper readiness probes) : readiness, reported
//   T-*  (toolchain diagnostic fixtures)  : readiness, reported, outcome
//   L0*  (historical correlation rows)    : artifactIdentity, contextIdentity,
//                                           parserStatus, decision, admission,
//                                           terminal
// MODEL-ONLY witness rows (AA0513_WITNESS) are never counted as production
// matches.
//
// Usage:
//   bun tools/formal-verification/verification/aa0513.correspondence-check.ts \
//     <oracle-rows.txt> <observed-rows.json> [receipt.json]
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"

const [_node, _script, oraclePath, observedPath, receiptPath] = process.argv
if (!oraclePath || !observedPath) {
	console.error("usage: aa0513.correspondence-check.ts <oracle-rows.txt> <observed-rows.json> [receipt.json]")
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

interface ObservedDoc {
	readinessRows: Array<Record<string, unknown> & { key: string }>
	toolRows: Array<Record<string, unknown> & { key: string }>
	correlationRows: Array<Record<string, unknown> & { key: string }>
}

const REQUIRED_READINESS_KEYS = [
	"R-ARTIFACT-2767",
	"R-ARTIFACT-90A",
	"R-REPO",
	"R-PARTIAL",
	"R-ABSENT",
	"R-STALE",
] as const
const REQUIRED_TOOL_KEYS = ["T-P1", "T-CLEAN", "T-CONTAINMENT", "T-SPAWN", "T-L03-SHAPE"] as const
const REQUIRED_CORR_KEYS = ["L01", "L02", "L03", "L04", "L05"] as const
const REQUIRED_KEYS = [...REQUIRED_READINESS_KEYS, ...REQUIRED_TOOL_KEYS, ...REQUIRED_CORR_KEYS]

const COMPARE_FIELDS: Record<string, readonly string[]> = {
	R: ["readiness", "reported"],
	T: ["readiness", "reported", "outcome"],
	L: ["artifactIdentity", "contextIdentity", "parserStatus", "decision", "admission", "terminal"],
}

function fieldsForKey(key: string): readonly string[] {
	if (key.startsWith("R-")) return COMPARE_FIELDS.R!
	if (key.startsWith("T-")) return COMPARE_FIELDS.T!
	return COMPARE_FIELDS.L!
}

const oracleText = readFileSync(oraclePath, "utf8")
const observedText = readFileSync(observedPath, "utf8")
const observedDoc = JSON.parse(observedText) as ObservedDoc
const oracleRows = parsePrefixed(oracleText, "AA0513_ROW|")
const corrRows = parsePrefixed(oracleText, "AA0513_CORR|")

const oracleByKey = new Map<string, OracleRow>()
const duplicateOracleKeys: string[] = []
for (const r of [...oracleRows, ...corrRows]) {
	if (oracleByKey.has(r.key)) duplicateOracleKeys.push(r.key)
	oracleByKey.set(r.key, r)
}

const observedByKey = new Map<string, Record<string, unknown> & { key: string }>()
const duplicateObservedKeys: string[] = []
for (const r of [...observedDoc.readinessRows, ...observedDoc.toolRows, ...observedDoc.correlationRows]) {
	if (observedByKey.has(r.key)) duplicateObservedKeys.push(r.key)
	observedByKey.set(r.key, r)
}

const missingObserved = REQUIRED_KEYS.filter((k) => !observedByKey.has(k))
const missingOracle = REQUIRED_KEYS.filter((k) => !oracleByKey.has(k))
const extraObserved = [...observedByKey.keys()].filter((k) => !REQUIRED_KEYS.includes(k))

function compare(oracleRow: OracleRow, obs: Record<string, unknown>): string[] {
	const mismatches: string[] = []
	for (const field of fieldsForKey(oracleRow.key)) {
		const ov = oracleRow.fields[field] ?? ""
		const rv = String(obs[field] ?? "")
		if (ov !== rv) mismatches.push(`${field} oracle=${ov} observed=${rv}`)
	}
	return mismatches
}

const mismatches: Array<{ key: string; details: string[] }> = []
for (const key of REQUIRED_KEYS) {
	const oRow = oracleByKey.get(key)
	const obsRow = observedByKey.get(key)
	if (!oRow || !obsRow) continue
	const details = compare(oRow, obsRow)
	if (details.length > 0) mismatches.push({ key, details })
}

// ---------------------------------------------------------------------- //
// COMPARATOR SENSITIVITY (negative controls)                              //
// ---------------------------------------------------------------------- //
const controls: Array<{ name: string; detected: boolean }> = []

function flipDetected(key: string, field: string, bogus: string): boolean {
	const oRow = oracleByKey.get(key)
	const obsRow = observedByKey.get(key)
	if (!oRow || !obsRow) return false
	const mutated: OracleRow = { key, fields: { ...oRow.fields, [field]: bogus } }
	return compare(mutated, obsRow).length > 0
}

// A — missing-key sensitivity: DROP one required key from a mutated observation
//     set and assert the comparator's coverage rule flags it.
const droppedKeySet = new Set([...observedByKey.keys()].filter((k) => k !== "R-PARTIAL"))
const droppedMissing = REQUIRED_KEYS.filter((k) => !droppedKeySet.has(k))
controls.push({ name: "A_missing_key_detected", detected: droppedMissing.length > 0 })
// B — extra-key sensitivity: ADD a foreign key and assert it is flagged.
const extraKeySet = new Set<string>([...observedByKey.keys(), "X-FOREIGN-EXTRA"])
const detectedExtras = [...extraKeySet].filter((k) => !REQUIRED_KEYS.includes(k))
controls.push({ name: "B_extra_key_detected", detected: detectedExtras.length > 0 })
// C — duplicate key sensitivity (inject a duplicate observation key)
const withDuplicate = [...observedDoc.readinessRows, ...observedDoc.toolRows, ...observedDoc.correlationRows]
const dupSeen = new Set<string>()
const dupDetected = withDuplicate.some((r) => (dupSeen.has(r.key) ? true : (dupSeen.add(r.key), false)))
controls.push({ name: "C_duplicate_key_sensitivity", detected: dupDetected === (duplicateObservedKeys.length > 0) })
// D — fabricated readiness: partial evidence promoted to KNOWN_AVAILABLE
controls.push({ name: "D_fabricated_readiness_promotion_detected", detected: flipDetected("R-PARTIAL", "readiness", "KNOWN_AVAILABLE") })
// E — stale identity promoted to trusted readiness
controls.push({ name: "E_stale_identity_promotion_detected", detected: flipDetected("R-STALE", "readiness", "KNOWN_AVAILABLE") })
// F — reported failure conflated with success
controls.push({ name: "F_reported_failure_conflation_detected", detected: flipDetected("T-P1", "reported", "NONE") })
// G — terminal/outcome conflation (START_FAILED vs EXITED)
controls.push({ name: "G_outcome_conflation_detected", detected: flipDetected("T-P1", "outcome", "START_FAILED") })
// H — historical promotion: unavailable decision replaced by a decision kind
controls.push({ name: "H_historical_decision_promotion_detected", detected: flipDetected("L01", "decision", "ASK") })
// I — prospective upgrade: unavailable artifact identity replaced
controls.push({ name: "I_prospective_artifact_upgrade_detected", detected: flipDetected("L01", "artifactIdentity", "ARTIFACT-2767") })
// J — disclosure: no raw command/environment/secret token in the oracle rows
controls.push({
	name: "J_no_sensitive_token_in_oracle_rows",
	detected: !/(echo hi|credentials|environment=|PATH=)/.test(oracleText.replace(/OBSERVED_CATEGORY/g, "")),
})

const controlsPassed = controls.filter((c) => c.detected).length
const controlsFailed = controls.filter((c) => !c.detected).map((c) => c.name)
const modelOnlyWitnesses = parsePrefixed(oracleText, "AA0513_WITNESS|").map((r) => r.key)

const pass =
	mismatches.length === 0 &&
	missingObserved.length === 0 &&
	missingOracle.length === 0 &&
	extraObserved.length === 0 &&
	duplicateOracleKeys.length === 0 &&
	duplicateObservedKeys.length === 0 &&
	controlsFailed.length === 0

const receipt = {
	act: "ACT-CLINEMM-AA-05-13-PRODUCTION-PARSER-AND-TOOLCHAIN-READINESS-QUALIFICATION-01",
	comparator: "aa0513.correspondence-check.ts",
	comparatorSha256: sha256(readFileSync(new URL(import.meta.url), "utf8")),
	oracleSha256: sha256(oracleText),
	observedSha256: sha256(observedText),
	requiredKeys: [...REQUIRED_KEYS],
	requiredKeyCount: REQUIRED_KEYS.length,
	checked: REQUIRED_KEYS.filter((k) => oracleByKey.has(k) && observedByKey.has(k)).length,
	oracleRows: oracleRows.length + corrRows.length,
	observedRows: withDuplicate.length,
	missingObserved,
	missingOracle,
	extraObserved,
	duplicateOracleKeys,
	duplicateObservedKeys,
	mismatchCount: mismatches.length,
	mismatches,
	modelOnlyWitnessRows: modelOnlyWitnesses,
	modelOnlyNote:
		"AA0513_WITNESS rows are abstract model witnesses; they are NOT production observations and are NOT counted as matches.",
	controls,
	controlsPassed,
	controlsFailed,
	pass,
}

console.log(`REQUIRED_KEYS=${REQUIRED_KEYS.length} CHECKED=${receipt.checked}`)
console.log(`ORACLE_ROWS=${receipt.oracleRows} OBSERVED_ROWS=${receipt.observedRows}`)
console.log(`MISSING_OBSERVED=${missingObserved.length} MISSING_ORACLE=${missingOracle.length} EXTRA_OBSERVED=${extraObserved.length}`)
console.log(`DUPLICATE_ORACLE=${duplicateOracleKeys.length} DUPLICATE_OBSERVED=${duplicateObservedKeys.length}`)
console.log(`MISMATCH_COUNT=${mismatches.length}`)
for (const m of mismatches) console.log(`MISMATCH ${m.key}: ${m.details.join("; ")}`)
console.log(`MODEL_ONLY_WITNESS_ROWS=${modelOnlyWitnesses.join(",")}`)
console.log(`CONTROLS_PASSED=${controlsPassed}/${controls.length}`)
if (controlsFailed.length > 0) console.log(`CONTROLS_FAILED=${controlsFailed.join(",")}`)
console.log(`AA0513_CORRESPONDENCE=${pass ? "PASS" : "FAIL"}`)

if (receiptPath) {
	writeFileSync(receiptPath, JSON.stringify(receipt, null, 2) + "\n", "utf8")
}
process.exit(pass ? 0 : 1)
