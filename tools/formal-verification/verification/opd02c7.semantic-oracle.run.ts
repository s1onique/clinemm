/**
 * ACT-CLINEMM-OPD-02-C7 W1a — EXECUTED DISCRIMINATOR RUNNER.
 *
 * Builds the FRESH compiled C6 oracle under the pinned Dafny toolchain, then
 * compares the FROZEN C6 gate and the C7 successor semantic gate on:
 *   QD2_C7_BASE  the untouched compiled raw,
 *   QD2_C7_A     C6T_W415_DETAIL Recovery -> Reconnaissance,
 *   QD2_C7_B     C6T_P5_MATCH Caused(OperatorInterruption) -> Caused(TwlControlPlaneBoundExhausted).
 *
 * The frozen C6 gate is expected to report a FALSE GREEN on A and B (that is the
 * reproduced defect). The C7 successor gate must REJECT both, at the intended
 * exact semantic field.
 */
import { createHash } from "node:crypto"

const sha256 = (s: string): string => createHash("sha256").update(s).digest("hex")

const c6 = await import("./opd02c6.compiled-correspondence.ts")
const c7 = await import("./opd02c7.semantic-oracle.ts")

const exp = c6.buildAndRunCompiledHarness()
console.log(`oracle_artifact_sha256=${exp.artifactSha256}`)
console.log(`oracle_raw_sha256=${exp.rawSha256}`)
console.log(`oracle_rows=${exp.rows.size}`)
console.log(`oracle_parse_failures=${exp.failures.length}`)
for (const f of exp.failures) console.log(`ORACLE_FAILURE ${f}`)
for (const f of c7.C7_SEMANTIC_MAP_FAILURES) console.log(`C7_MAP_FAILURE ${f}`)
console.log(`c7_map_failures=${c7.C7_SEMANTIC_MAP_FAILURES.length}`)

const value = (raw: string, key: string): string | undefined => {
	for (const l of raw.split("\n")) {
		if (l.startsWith(`${key} `)) return l.slice(key.length + 1)
	}
	return undefined
}
const mutate = (raw: string, key: string, from: string, to: string): string => {
	let hits = 0
	const out = raw.split("\n").map((l) => {
		if (!l.startsWith(`${key} `)) return l
		if (l.slice(key.length + 1) !== from) return l
		hits += 1
		return `${key} ${to}`
	})
	if (hits !== 1) throw new Error(`MUTATION_ANCHOR_HITS:${key}:${hits}`)
	return out.join("\n")
}

const w415Detail = value(exp.raw, "C6T_W415_DETAIL")
const w416Detail = value(exp.raw, "C6T_W416_DETAIL")
const p5Match = value(exp.raw, "C6T_P5_MATCH")
if (w415Detail === undefined || w416Detail === undefined || p5Match === undefined) {
	throw new Error("ORACLE_REQUIRED_ROWS_ABSENT")
}
const matchCause = /Caused\(([\w.]+)\)/.exec(p5Match)
if (matchCause === null) throw new Error(`P5_MATCH_NOT_CAUSED:${p5Match}`)
const otherCause =
	matchCause[1] === "Opd02PauseAuthority.PauseCause.OperatorInterruption"
		? "Opd02PauseAuthority.PauseCause.TwlControlPlaneBoundExhausted"
		: "Opd02PauseAuthority.PauseCause.OperatorInterruption"

const rawA = mutate(exp.raw, "C6T_W415_DETAIL", w415Detail, w416Detail)
const rawB = mutate(exp.raw, "C6T_P5_MATCH", p5Match, p5Match.replace(matchCause[1] as string, otherCause))

const cases: readonly (readonly [string, string])[] = [
	["QD2_C7_BASE", exp.raw],
	["QD2_C7_A", rawA],
	["QD2_C7_B", rawB],
]

for (const [label, raw] of cases) {
	console.log(`# === ${label} raw_sha256=${sha256(raw)} ===`)
	const parsed = c6.parseCompiledHarness(raw, exp.artifactSha256)
	let c6Passed = 0
	let c6Failed = 0
	for (const r of c6.c6AdditiveGate(parsed)) {
		if (r.bound && r.expected === r.observed) c6Passed += 1
		else c6Failed += 1
	}
	console.log(
		`${label} FROZEN_C6 parser_failures=${parsed.failures.length} passed=${c6Passed} failed=${c6Failed}`,
	)

	const rows = c7.c7SemanticGate(parsed)
	let bound = 0
	let passed = 0
	const failed: string[] = []
	for (const r of rows) {
		if (r.bound) bound += 1
		const ok = r.bound && r.expected === r.observed
		if (ok) passed += 1
		else failed.push(`${r.id}(expected=${r.expected} observed=${r.observed})`)
		console.log(
			`${label} C7_ROW id=${r.id} bound=${r.bound} expected=${JSON.stringify(r.expected)} observed=${JSON.stringify(r.observed)} expected_source=${r.expectedSource} observed_source=${r.observedSource} pass=${ok}`,
		)
	}
	const rosterMissing = c7.REQUIRED_C7_SEMANTIC_IDS.filter((id) => !rows.some((r) => r.id === id))
	const rosterExtra = rows.map((r) => r.id).filter((id) => !c7.REQUIRED_C7_SEMANTIC_IDS.includes(id))
	console.log(
		`${label} C7_TOTAL rows=${rows.length} bound=${bound} passed=${passed} failed=${failed.length} roster_missing=${rosterMissing.length} roster_extra=${rosterExtra.length}`,
	)
	for (const id of rosterMissing) console.log(`${label} C7_ROSTER_MISSING ${id}`)
	for (const id of rosterExtra) console.log(`${label} C7_ROSTER_EXTRA ${id}`)
	for (const f of failed) console.log(`${label} C7_FAILED ${f}`)
}

// ─────────────────────────────────────────────────────────────────────────────
// INDEPENDENT WRAPPER / PUBLICATION WITNESS (real production wrapper edge).
// Driven on the FRESH baseline oracle, because it must be GREEN on the valid
// subject; the QD2 mutants are the ORACLE-side negatives, this is the
// WRAPPER-side observation.
// ─────────────────────────────────────────────────────────────────────────────
const wrapper = await import("./opd02c7.wrapper-witness.ts")
const baselineParsed = c6.parseCompiledHarness(exp.raw, exp.artifactSha256)
const wRows = wrapper.runWrapperWitness(
	c7.modelDetailStopReason(baselineParsed.rows.get("C6T_W415_DETAIL")),
)
let wBound = 0
let wPassed = 0
const wFailed: string[] = []
for (const r of wRows.rows) {
	if (r.bound) wBound += 1
	const ok = r.bound && r.expected === r.observed
	if (ok) wPassed += 1
	else wFailed.push(`${r.id}(expected=${r.expected} observed=${r.observed})`)
	console.log(
		`WRAPPER_ROW id=${r.id} bound=${r.bound} expected=${JSON.stringify(r.expected)} observed=${JSON.stringify(r.observed)} expected_source=${r.expectedSource} observed_source=${r.observedSource} pass=${ok}`,
	)
}
console.log(
	`WRAPPER_TOTAL rows=${wRows.rows.length} bound=${wBound} passed=${wPassed} failed=${wFailed.length} run_id=${wRows.runId} committed_seq=${wRows.committedSeq} retained_records=${wRows.retainedRecords}`,
)
for (const f of wFailed) console.log(`WRAPPER_FAILED ${f}`)
