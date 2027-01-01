/**
 * ACT-CLINEMM-OPD-02-C7 W1a — ADDITIONAL SEMANTIC-CLASS CONTROLS.
 *
 * Two controls that the QD2-C7-A/B mutants do NOT establish on their own:
 *
 *  C7-CTL-1  IGNORED-OUTPUT CONTROL. Mutating an oracle row the C7 route
 *            claims NOT to consume (C6T_NEARMISS, classified not-compared)
 *            must leave the semantic AND additive families unchanged and
 *            GREEN. If the route's verdict moved, the row would be silently
 *            consumed while being excluded from the denominator.
 *
 *  C7-CTL-2  STIMULUS/OBSERVED CORRELATION CONTROL. The SAME wrapper drive is
 *            run with the OTHER frozen typed stimulus (W4-16). The observed
 *            side must TRACK the stimulus: the committed detail and readback
 *            must equal the W4-16 roster token, and the W4-15-derived
 *            expectation must then MISMATCH. This proves the observed side is
 *            a real measurement of the driven stimulus, not a constant and
 *            not an echo of the oracle.
 *
 * Isolated, NONQUALIFYING controls. Nothing here issues a receipt.
 */
const c6 = await import("./opd02c6.compiled-correspondence.ts")
const c7 = await import("./opd02c7.semantic-oracle.ts")
const w = await import("./opd02c7.wrapper-witness.ts")
const r = await import("./opd02c7.conserved-roster.ts")

const failures: string[] = []
const ok = (cond: boolean, label: string): void => {
	console.log(`${label} ${cond ? "PASS" : "FAIL"}`)
	if (!cond) failures.push(label)
}

const exp = c6.buildAndRunCompiledHarness()
console.log(`oracle_raw_sha256=${exp.rawSha256}`)
const baseline = c6.parseCompiledHarness(exp.raw, exp.artifactSha256)

const value = (raw: string, key: string): string | undefined => {
	for (const l of raw.split("\n")) if (l.startsWith(`${key} `)) return l.slice(key.length + 1)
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
const familyOf = (parsed: ReturnType<typeof c6.parseCompiledHarness>): { passed: number; total: number } => {
	const rows = c7.c7SemanticGate(parsed)
	let passed = 0
	for (const x of rows) if (x.bound && x.expected === x.observed) passed += 1
	return { passed, total: rows.length }
}

// ── C7-CTL-1 IGNORED-OUTPUT CONTROL ──────────────────────────────────────────
const nearMiss = value(exp.raw, "C6T_NEARMISS")
if (nearMiss === undefined) throw new Error("C6T_NEARMISS_ABSENT")
const rawIgnored = mutate(exp.raw, "C6T_NEARMISS", nearMiss, "[REDACTED_BY_TRACE_SCHEMA]")
const ignoredParsed = c6.parseCompiledHarness(rawIgnored, exp.artifactSha256)
const baseFam = familyOf(baseline)
const ignoredFam = familyOf(ignoredParsed)
const baseAdd = r.c7AdditiveFamily(c6.c6AdditiveGate(baseline))
const ignoredAdd = r.c7AdditiveFamily(c6.c6AdditiveGate(ignoredParsed))
console.log(
	`C7-CTL-1 near_miss_mutated=${nearMiss}->[REDACTED_BY_TRACE_SCHEMA] semantic_baseline=${baseFam.passed}/${baseFam.total} semantic_after=${ignoredFam.passed}/${ignoredFam.total} additive_baseline=${baseAdd.passed}/${baseAdd.required} additive_after=${ignoredAdd.passed}/${ignoredAdd.required} additive_failures_after=${ignoredAdd.failures.length} parser_failures_after=${ignoredParsed.failures.length}`,
)
ok(ignoredParsed.failures.length === 0, "C7-CTL-1_parser_unchanged")
ok(ignoredFam.passed === baseFam.passed && ignoredFam.total === baseFam.total, "C7-CTL-1_semantic_family_unchanged")
ok(ignoredAdd.passed === baseAdd.passed && ignoredAdd.failures.length === 0, "C7-CTL-1_additive_family_unchanged")

// ── C7-CTL-2 STIMULUS/OBSERVED CORRELATION CONTROL ───────────────────────────
const w415 = value(exp.raw, "C6T_W415_DETAIL")
const w416 = value(exp.raw, "C6T_W416_DETAIL")
const modelW415 = c7.modelDetailStopReason(w415)
const modelW416 = c7.modelDetailStopReason(w416)
console.log(`C7-CTL-2 model_w415=${modelW415} model_w416=${modelW416}`)
const withW415 = w.runWrapperWitness(modelW415)
const withW416 = w.runWrapperWitness(modelW415, "W4-16-rt-reconnaissance")
const observedOf = (o: typeof withW415, id: string): string => o.rows.find((x) => x.id === id)?.observed ?? "ABSENT"
const w4_15Obs = observedOf(withW415, "C7-W05-selected-detail-exact")
const w4_16Obs = observedOf(withW416, "C7-W05-selected-detail-exact")
console.log(
	`C7-CTL-2 driven_W4-15_selected_detail=${w4_15Obs} driven_W4-16_selected_detail=${w4_16Obs} expected_W4-16_token=${modelW416}`,
)
ok(w4_15Obs === modelW415, "C7-CTL-2_w415_drive_tracks_w415_stimulus")
ok(w4_16Obs === modelW416, "C7-CTL-2_w416_drive_tracks_w416_stimulus")
ok(w4_15Obs !== w4_16Obs, "C7-CTL-2_observation_differs_between_stimuli")
// The MODEL-DERIVED expectation for W4-15 (C7-W09, which carries the W4-15
// model detail tag through the closed map) must MISMATCH the W4-16
// observation: the drive really measured the OTHER stimulus. (C7-W05's
// expectation IS the stimulus token, so it tracks the stimulus by design and
// is not the mismatch witness.)
const w4_16Row = withW416.rows.find((x) => x.id === "C7-W09-model-detail-maps-to-admitted-token")
console.log(
	`C7-CTL-2 wrong_stimulus_row id=${w4_16Row?.id} expected=${w4_16Row?.expected} observed=${w4_16Row?.observed}`,
)
ok(w4_16Row !== undefined && w4_16Row.expected !== w4_16Row.observed, "C7-CTL-2_wrong_stimulus_mismatches")

for (const f of failures) console.error(`CONTROL_FAILURE ${f}`)
console.log(`CONTROL_FAILURES=${failures.length}`)
console.log(`CONTROLS_ALL_PASS=${failures.length === 0}`)
if (failures.length > 0) process.exit(1)
