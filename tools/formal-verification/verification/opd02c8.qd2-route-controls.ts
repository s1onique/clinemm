/**
 * ACT-CLINEMM-OPD-02-C8 W1 — C7 QD2-A / QD2-B MAPPED ONTO THE C8 ROUTE.
 *
 * The C8 qualifying invocation computes its `C7-semantic` family (12 rows)
 * by calling EXACTLY `c7.c7SemanticGate(parsedTransport)` on the real
 * compiled-and-parsed transport harness (opd02c8.trusted-invocation.ts:264).
 * This control proves that the two C7 QD2 semantic wrong-value mutants remain
 * RED at the INTENDED discriminator through that same computation:
 *
 *   QD2-C7-A  C6T_W415_DETAIL  Recovery -> Reconnaissance
 *             => semantic reject at row C7-03
 *   QD2-C7-B  C6T_P5_MATCH     Caused(OperatorInterruption) -> Caused(
 *             TwlControlPlaneBoundExhausted)
 *             => semantic reject at row C7-09
 *
 * Each mutation is applied to the REAL compiled harness raw bytes (changed
 * bytes, parse-valid, exact anchor hit count verified) and the baseline raw is
 * asserted GREEN 12/12 first, so the reject is a semantic discriminator and not
 * a structural/tool failure.
 *
 * Isolated, NONQUALIFYING control. It issues no receipt.
 */
const c6 = await import("./opd02c6.compiled-correspondence.ts")
const c7 = await import("./opd02c7.semantic-oracle.ts")

const failures: string[] = []
const ok = (cond: boolean, label: string, detail: string): void => {
	console.log(`${label} ${cond ? "PASS" : "FAIL"} ${detail}`)
	if (!cond) failures.push(label)
}

const exp = c6.buildAndRunCompiledHarness()
console.log(`qd2_oracle_raw_sha256=${exp.rawSha256}`)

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

/** Recompute the C8 `C7-semantic` family exactly as the C8 route does. */
const c8SemanticFamily = (raw: string): { passed: number; total: number; mismatched: string[] } => {
	const parsed = c6.parseCompiledHarness(raw, exp.artifactSha256)
	const rows = c7.c7SemanticGate(parsed)
	let passed = 0
	const mismatched: string[] = []
	for (const r of rows) {
		if (r.bound && r.expected === r.observed) passed += 1
		else mismatched.push(r.id)
	}
	return { passed, total: rows.length, mismatched }
}

// ── BASELINE: the untouched real compiled raw is GREEN 12/12 ────────────────
const base = c8SemanticFamily(exp.raw)
ok(base.passed === base.total && base.total === 12, "QD2_C8_BASE_GREEN_12_OF_12", `semantic=${base.passed}/${base.total}`)

// ── QD2-C7-A: collapse the W4-15 detail to the W4-16 token ─────────────────
const w415 = value(exp.raw, "C6T_W415_DETAIL")
const w416 = value(exp.raw, "C6T_W416_DETAIL")
if (w415 === undefined || w416 === undefined) throw new Error("ORACLE_DETAIL_ROWS_ABSENT")
const rawA = mutate(exp.raw, "C6T_W415_DETAIL", w415, w416)
const famA = c8SemanticFamily(rawA)
console.log(
	`QD2_C8_A mutation=C6T_W415_DETAIL:${w415}->${w416} changed_bytes=${rawA !== exp.raw} semantic=${famA.passed}/${famA.total} mismatched=${famA.mismatched.join(",")}`,
)
ok(famA.passed !== famA.total, "QD2_C8_A_semantic_reject", `semantic=${famA.passed}/${famA.total}`)
ok(famA.mismatched.some((m) => m.startsWith("C7-03")), "QD2_C8_A_rejects_at_C7-03", `mismatched=${famA.mismatched.join(",")}`)
ok(
	famA.mismatched.every((m) => m.startsWith("C7-03") || m.startsWith("C7-05") || m.startsWith("C7-07") || m.startsWith("C7-12")),
	"QD2_C8_A_reject_confined_to_detail_dependent_rows",
	`mismatched=${famA.mismatched.join(",")}`,
)

// ── QD2-C7-B: swap the P5 match cause ──────────────────────────────────────
const p5 = value(exp.raw, "C6T_P5_MATCH")
if (p5 === undefined) throw new Error("ORACLE_P5_ROW_ABSENT")
const mm = /Caused\(([\w.]+)\)/.exec(p5)
if (mm === null) throw new Error("P5_MATCH_NOT_CAUSED")
const rawB = mutate(
	exp.raw,
	"C6T_P5_MATCH",
	p5,
	p5.replace(mm[1] as string, "Opd02PauseAuthority.PauseCause.TwlControlPlaneBoundExhausted"),
)
const famB = c8SemanticFamily(rawB)
console.log(
	`QD2_C8_B mutation=C6T_P5_MATCH:${p5}->changed changed_bytes=${rawB !== exp.raw} semantic=${famB.passed}/${famB.total} mismatched=${famB.mismatched.join(",")}`,
)
ok(famB.passed !== famB.total, "QD2_C8_B_semantic_reject", `semantic=${famB.passed}/${famB.total}`)
ok(famB.mismatched.some((m) => m.startsWith("C7-09")), "QD2_C8_B_rejects_at_C7-09", `mismatched=${famB.mismatched.join(",")}`)

console.log(`c8_qd2_route_controls_failures=${failures.length}`)
console.log(`c8_qd2_route_controls_all_pass=${failures.length === 0}`)
if (failures.length > 0) process.exit(1)
