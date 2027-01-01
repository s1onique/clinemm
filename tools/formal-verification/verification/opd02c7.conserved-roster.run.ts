/**
 * ACT-CLINEMM-OPD-02-C7 W1a — CONSERVED ROSTER EXECUTION.
 *
 * Runs, in ONE process on ONE freshly compiled oracle:
 *   - the C7 semantic gate (12 rows),
 *   - the independent wrapper/publication witness (9 rows),
 *   - the frozen 25 C4 additive IDs + the 3 C6 length rows,
 *   - the conserved 19 strict readback obligations,
 *   - the conserved 56-row / 137-comparison C1/C2 policy baseline,
 *   - the claimed-field inventory guard,
 * and prints the per-family required/executed/compared/passed record.
 *
 * It is EXPECTED to be run on a CLEAN COMMITTED subject: the conserved
 * baseline admission fails closed on a dirty closure, which is the predecessor
 * behaviour being conserved, not a defect.
 */
const c6 = await import("./opd02c6.compiled-correspondence.ts")
const c7 = await import("./opd02c7.semantic-oracle.ts")
const w = await import("./opd02c7.wrapper-witness.ts")
const r = await import("./opd02c7.conserved-roster.ts")

const failures: string[] = []
const families: import("./opd02c7.conserved-roster.ts").C7FamilyRecord[] = []

const exp = c6.buildAndRunCompiledHarness()
console.log(`oracle_artifact_sha256=${exp.artifactSha256}`)
console.log(`oracle_raw_sha256=${exp.rawSha256}`)
console.log(`oracle_rows=${exp.rows.size} oracle_parse_failures=${exp.failures.length}`)
for (const f of exp.failures) failures.push(`ORACLE:${f}`)
for (const f of c7.C7_SEMANTIC_MAP_FAILURES) failures.push(`C7_MAP:${f}`)

const parsed = c6.parseCompiledHarness(exp.raw, exp.artifactSha256)

// ── C7 semantic family
const semantic = c7.c7SemanticGate(parsed)
let sBound = 0
let sPassed = 0
for (const row of semantic) {
	if (row.bound) sBound += 1
	const ok = row.bound && row.expected === row.observed
	if (ok) sPassed += 1
	else failures.push(`C7_ROW:${row.id}:expected=${row.expected}:observed=${row.observed}`)
}
const sMissing = c7.REQUIRED_C7_SEMANTIC_IDS.filter((id) => !semantic.some((x) => x.id === id))
const sExtra = semantic.map((x) => x.id).filter((id) => !c7.REQUIRED_C7_SEMANTIC_IDS.includes(id))
for (const id of sMissing) failures.push(`C7_ROSTER_MISSING:${id}`)
for (const id of sExtra) failures.push(`C7_ROSTER_EXTRA:${id}`)
families.push({
	family: "C7-semantic",
	required: c7.REQUIRED_C7_SEMANTIC_IDS.length,
	executed: semantic.length,
	compared: semantic.length,
	passed: sPassed,
	mismatches: semantic.length - sPassed,
	refusals: 0,
	substitutions: 0,
})

// ── wrapper/publication witness family
const witness = w.runWrapperWitness(c7.modelDetailStopReason(parsed.rows.get("C6T_W415_DETAIL")))
let wPassed = 0
for (const row of witness.rows) {
	const ok = row.bound && row.expected === row.observed
	if (ok) wPassed += 1
	else failures.push(`WRAPPER_ROW:${row.id}:expected=${row.expected}:observed=${row.observed}`)
}
families.push({
	family: "C7-wrapper-publication",
	required: witness.rows.length,
	executed: witness.rows.length,
	compared: witness.rows.length,
	passed: wPassed,
	mismatches: witness.rows.length - wPassed,
	refusals: 0,
	substitutions: 0,
})
console.log(
	`WRAPPER_TOTAL rows=${witness.rows.length} passed=${wPassed} run_id=${witness.runId} committed_seq=${witness.committedSeq} retained_records=${witness.retainedRecords}`,
)

// ── frozen additive + length family
const additive = r.c7AdditiveFamily(c6.c6AdditiveGate(parsed))
for (const f of additive.failures) failures.push(f)
families.push({
	family: additive.family,
	required: additive.required,
	executed: additive.executed,
	compared: additive.compared,
	passed: additive.passed,
	mismatches: additive.mismatches,
	refusals: additive.refusals,
	substitutions: additive.substitutions,
})

// ── strict readback family
const strict = r.c7StrictGate()
for (const f of strict.failures) failures.push(f)
families.push({
	family: strict.family,
	required: strict.required,
	executed: strict.executed,
	compared: strict.compared,
	passed: strict.passed,
	mismatches: strict.mismatches,
	refusals: strict.refusals,
	substitutions: strict.substitutions,
})

// ── conserved baseline family
const baseline = r.c7ConservedBaseline()
for (const f of baseline.failures) failures.push(f)
families.push({
	family: baseline.family,
	required: baseline.required,
	executed: baseline.executed,
	compared: baseline.compared,
	passed: baseline.passed,
	mismatches: baseline.mismatches,
	refusals: baseline.refusals,
	substitutions: baseline.substitutions,
})

// ── claimed-field inventory guard
const emitted = [...semantic.map((x) => x.id), ...witness.rows.map((x) => x.id)]
for (const f of r.c7InventoryGuard(emitted)) failures.push(f)
for (const f of r.reportFamilies(families)) failures.push(f)

for (const f of failures) console.error(`FAILURE ${f}`)
console.log(`FAILURES=${failures.length}`)
console.log(`ALL_PASS=${failures.length === 0}`)
if (failures.length > 0) process.exit(1)
