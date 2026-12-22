// ACT-CLINEMM-AA-05-02-C2-PROTECTION-AUTHORITY-AND-EXECUTABLE-CLOSURE-01
//
// EXECUTED MODEL-ORACLE <-> PRODUCTION CORRESPONDENCE COMPARATOR.
//
// Inputs:
//   --model-rows <path>       rows emitted by the EXECUTED verified model
//                             oracle (aa0502c2.correspondence-harness.dfy)
//   --production-rows <path>  rows emitted by the REAL production observation
//                             producer (scoped-integrity-c2-production-observation.test.ts)
//   --model <path>            the verified successor model (digest binding)
//   --harness <path>          the oracle harness (digest binding)
//   --receipt <path>          machine-readable receipt
//
// Contract:
//   1. oracle rows are bound to the model + harness digests;
//   2. the frozen row-key set is required in full: no missing rows, no skips,
//      no duplicates;
//   3. shared fields are compared field-by-field (decision/status, admission,
//      member results, lifecycle counters);
//   4. a production field that is NOT observable is reported as an OPEN
//      qualification dimension (never silently equal to the model value);
//   5. comparator SENSITIVITY CONTROLS perturb expected model values for
//      protection, decision, result and lifecycle and REQUIRE detection of
//      every planned discrepancy;
//   6. the unperturbed comparator is re-run afterwards and must be clean.
//
// Run from the repository root:
//   bun tools/formal-verification/verification/aa0502c2.correspondence-check.ts ...
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"

function arg(name: string): string {
	const i = process.argv.indexOf(`--${name}`)
	if (i < 0 || i + 1 >= process.argv.length) throw new Error(`missing --${name}`)
	return process.argv[i + 1]!
}

const MODEL_ROWS = arg("model-rows")
const PRODUCTION_ROWS = arg("production-rows")
const MODEL = arg("model")
const HARNESS = arg("harness")
const RECEIPT = arg("receipt")

const sha256 = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex")

/** Frozen required row keys (request/member granularity, no skips). */
const REQUIRED_IDS: readonly string[] = [
	"C2-R1-TRUSTED-NO-PROTECTION",
	"C2-R2-TRUSTED-PROTECTED-VERIFIED",
	"C2-R3-MISMATCH",
	"C2-R4-OUT-OF-SCOPE",
	"C2-R5-PROTECTED-RESOURCE",
	"C2-R6-REVOKED",
	"C2-R7-STALE-EPOCH",
	"C2-R8-WRONG-CLASS",
	"C2-R9-UNTRUSTED-WITH-PROTECTION",
	"C2-R10-PROTECTION-LOST",
	"C2-R11-REPLAY-CONSERVED",
]

/** Shared fields compared between the executed model oracle and production. */
const SHARED_FIELDS: readonly string[] = [
	"status",
	"admitted",
	"verified",
	"mismatch",
	"refused",
	"published",
	"waits",
	"terminals",
	"replayAdmissions",
	"replayTerminals",
]

type Row = { id: string; fields: Record<string, string> }

function parseRows(text: string): Row[] {
	const rows: Row[] = []
	for (const line of text.split("\n")) {
		const trimmed = line.trim()
		if (!trimmed.startsWith("C2_ROW|")) continue
		const parts = trimmed.split("|")
		const fields: Record<string, string> = {}
		for (const part of parts.slice(1)) {
			const eq = part.indexOf("=")
			if (eq <= 0) continue
			fields[part.slice(0, eq)] = part.slice(eq + 1)
		}
		if (fields.id === undefined) throw new Error(`row without id: ${trimmed}`)
		rows.push({ id: fields.id, fields })
	}
	return rows
}

function index(rows: readonly Row[]): Map<string, Row> {
	const m = new Map<string, Row>()
	for (const r of rows) {
		if (m.has(r.id)) throw new Error(`duplicate row id: ${r.id}`)
		m.set(r.id, r)
	}
	return m
}

type Comparison = {
	mismatches: Array<{ id: string; field: string; model: string; production: string }>
	unobserved: Array<{ id: string; field: string }>
	rowsCompared: number
	fieldsCompared: number
	missingModel: string[]
	missingProduction: string[]
}

function compare(modelRows: readonly Row[], productionRows: readonly Row[]): Comparison {
	const modelIndex = index(modelRows)
	const productionIndex = index(productionRows)
	const missingModel = REQUIRED_IDS.filter((id) => !modelIndex.has(id))
	const missingProduction = REQUIRED_IDS.filter((id) => !productionIndex.has(id))
	const mismatches: Comparison["mismatches"] = []
	const unobserved: Comparison["unobserved"] = []
	let rowsCompared = 0
	let fieldsCompared = 0
	for (const id of REQUIRED_IDS) {
		const m = modelIndex.get(id)
		const p = productionIndex.get(id)
		if (m === undefined || p === undefined) continue
		rowsCompared += 1
		for (const field of SHARED_FIELDS) {
			const mv = m.fields[field]
			const pv = p.fields[field]
			if (mv === undefined) {
				mismatches.push({ id, field, model: "<absent>", production: String(pv) })
				continue
			}
			if (pv === undefined || pv === "unobserved") {
				unobserved.push({ id, field })
				continue
			}
			fieldsCompared += 1
			if (mv !== pv) mismatches.push({ id, field, model: mv, production: pv })
		}
	}
	return { mismatches, unobserved, rowsCompared, fieldsCompared, missingModel, missingProduction }
}

function perturb(rows: readonly Row[], id: string, field: string, value: string): Row[] {
	return rows.map((r) => (r.id === id ? { id: r.id, fields: { ...r.fields, [field]: value } } : r))
}

const modelText = readFileSync(MODEL, "utf8")
const harnessText = readFileSync(HARNESS, "utf8")
const modelRowsText = readFileSync(MODEL_ROWS, "utf8")
const productionRowsText = readFileSync(PRODUCTION_ROWS, "utf8")
const modelRows = parseRows(modelRowsText)
const productionRows = parseRows(productionRowsText)

const canonical = compare(modelRows, productionRows)

/**
 * Sensitivity controls. Each control alters ONE expected model value on an
 * OBSERVED field (never an `unobserved` one) for one of the four required
 * dimensions — protection, decision, result, lifecycle — and the comparator
 * MUST detect it. Production authority is never touched.
 */
const CONTROLS: ReadonlyArray<{ name: string; dimension: string; id: string; field: string; value: string }> = [
	{
		name: "perturb-protection-disposition",
		dimension: "protection",
		id: "C2-R1-TRUSTED-NO-PROTECTION",
		field: "admitted",
		value: "1",
	},
	{
		name: "perturb-decision-status",
		dimension: "decision",
		id: "C2-R3-MISMATCH",
		field: "status",
		value: "all_verified",
	},
	{
		name: "perturb-result-count",
		dimension: "result",
		id: "C2-R5-PROTECTED-RESOURCE",
		field: "refused",
		value: "0",
	},
	{
		name: "perturb-lifecycle-terminals",
		dimension: "lifecycle",
		id: "C2-R2-TRUSTED-PROTECTED-VERIFIED",
		field: "terminals",
		value: "2",
	},
	{
		name: "perturb-protection-lost-binding",
		dimension: "protection",
		id: "C2-R10-PROTECTION-LOST",
		field: "status",
		value: "all_verified",
	},
]

const controlResults = CONTROLS.map((c) => {
	const mutated = perturb(modelRows, c.id, c.field, c.value)
	const result = compare(mutated, productionRows)
	const detected = result.mismatches.some((m) => m.id === c.id && m.field === c.field)
	return { name: c.name, dimension: c.dimension, id: c.id, field: c.field, detected }
})
const allControlsDetected = controlResults.every((c) => c.detected)

// Re-run the UNPERTURBED comparator after the controls.
const unperturbedAfterControls = compare(modelRows, productionRows)

const receipt = {
	act: "ACT-CLINEMM-AA-05-02-C2-PROTECTION-AUTHORITY-AND-EXECUTABLE-CLOSURE-01",
	comparator: "aa0502c2.correspondence-check.ts",
	identity: {
		model: MODEL,
		modelSha256: sha256(modelText),
		harness: HARNESS,
		harnessSha256: sha256(harnessText),
		modelRowsSha256: sha256(modelRowsText),
		productionRowsSha256: sha256(productionRowsText),
	},
	requiredRowIds: REQUIRED_IDS,
	sharedFields: SHARED_FIELDS,
	canonical: {
		rowsCompared: canonical.rowsCompared,
		fieldsCompared: canonical.fieldsCompared,
		mismatchCount: canonical.mismatches.length,
		mismatches: canonical.mismatches,
		missingModel: canonical.missingModel,
		missingProduction: canonical.missingProduction,
		unobservedFields: canonical.unobserved,
		unobservedCount: canonical.unobserved.length,
	},
	sensitivityControls: {
		planned: CONTROLS.length,
		detected: controlResults.filter((c) => c.detected).length,
		results: controlResults,
		allDetected: allControlsDetected,
	},
	unperturbedAfterControls: {
		rowsCompared: unperturbedAfterControls.rowsCompared,
		mismatchCount: unperturbedAfterControls.mismatches.length,
	},
}

const PASS =
	canonical.missingModel.length === 0 &&
	canonical.missingProduction.length === 0 &&
	canonical.mismatches.length === 0 &&
	canonical.rowsCompared === REQUIRED_IDS.length &&
	allControlsDetected &&
	unperturbedAfterControls.mismatches.length === 0

console.log(`MODEL_SHA256=${receipt.identity.modelSha256}`)
console.log(`HARNESS_SHA256=${receipt.identity.harnessSha256}`)
console.log(`MODEL_ROWS_SHA256=${receipt.identity.modelRowsSha256}`)
console.log(`PRODUCTION_ROWS_SHA256=${receipt.identity.productionRowsSha256}`)
console.log(`REQUIRED_ROWS=${REQUIRED_IDS.length} ROWS_COMPARED=${canonical.rowsCompared}`)
console.log(`FIELDS_COMPARED=${canonical.fieldsCompared} MISMATCHES=${canonical.mismatches.length}`)
console.log(`MISSING_MODEL=${canonical.missingModel.length} MISSING_PRODUCTION=${canonical.missingProduction.length}`)
console.log(`UNOBSERVED_FIELDS=${canonical.unobserved.length}`)
for (const u of canonical.unobserved) console.log(`UNOBSERVED|id=${u.id}|field=${u.field}`)
console.log(
	`SENSITIVITY_CONTROLS planned=${CONTROLS.length} detected=${controlResults.filter((c) => c.detected).length} allDetected=${allControlsDetected}`,
)
for (const c of controlResults) console.log(`SENSITIVITY|name=${c.name}|dimension=${c.dimension}|detected=${c.detected}`)
console.log(`UNPERTURBED_AFTER_CONTROLS_MISMATCHES=${unperturbedAfterControls.mismatches.length}`)
console.log(`AA0502C2_CORRESPONDENCE=${PASS ? "PASS" : "FAIL"}`)

writeFileSync(RECEIPT, JSON.stringify({ ...receipt, pass: PASS }, null, 2) + "\n", "utf8")
process.exit(PASS ? 0 : 1)

