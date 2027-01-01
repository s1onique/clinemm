/**
 * ACT-CLINEMM-OPD-02-C8 W1 — OMITTED-FAMILY / ROSTER CONTROL CORPUS.
 *
 * The defect this ACT closes (QD3-R1, QD3-R2) is that the frozen C7 qualifying
 * invocation reported `ADMITTED_GREEN` while consuming only 49 of the required
 * rows and registering NO policy-baseline family and NO strict-readback family.
 *
 * The C8 successor therefore ships a structural guard —
 * `assertCompleteRoster` — and this corpus is its discriminating witness: a
 * roster with the 56-row policy baseline or the 19 strict readbacks OMITTED
 * (or duplicated / zero-required / short / carrying an unexpected family) can
 * never be a complete qualifying roster.
 *
 * These are real changed-input controls against a true GREEN baseline: the
 * baseline roster is constructed from the authoritative required cardinalities
 * and only the ONE intended condition is changed per arm.
 *
 * Honest classification: this corpus exercises the C8 structural guard at the
 * actual consumer boundary. The comparator-level wrong-value controls and the
 * disjoint fresh replay are separate obligations of this ACT.
 */
import {
	type C8FamilyCount,
	C8_REQUIRED_POLICY_FIELDS,
	C8_REQUIRED_POLICY_ROWS,
	C8_REQUIRED_STRICT_READBACKS,
	assertCompleteRoster,
} from "./opd02c8.trusted-invocation.ts"

let failures = 0
const line = (...parts: unknown[]): void => console.log(parts.map((p) => String(p)).join(" "))

/** A family that is required N, executed N, compared N and fully passed. */
const ok = (family: string, n: number): C8FamilyCount => ({
	family,
	required: n,
	executed: n,
	compared: n,
	passed: n,
	mismatches: 0,
	refusals: 0,
	substitutions: 0,
})

/** THE TRUE GREEN BASELINE: every mandatory family, correct cardinality. */
const greenRoster = (): C8FamilyCount[] => [
	ok("C1C2-baseline-policy", C8_REQUIRED_POLICY_ROWS),
	ok("C1C2-baseline-fields", C8_REQUIRED_POLICY_FIELDS),
	ok("C4-strict-readback", C8_REQUIRED_STRICT_READBACKS),
	ok("C7-semantic", 12),
	ok("C7-wrapper-publication", 9),
	ok("C4-additive+C6-length", 28),
]

let controls = 0

/** Each arm: mutate ONE condition, then assert the intended guard token fires. */
function control(label: string, roster: C8FamilyCount[], expectToken: string): void {
	controls += 1
	const f: string[] = []
	assertCompleteRoster(roster, f)
	const hit = f.some((x) => x.includes(expectToken))
	if (!hit) {
		failures += 1
		console.error(`C8_CONTROL_FAIL ${label} expected=${expectToken} got=${JSON.stringify(f)}`)
	} else {
		line(`c8_control PASS ${label} token=${expectToken}`)
	}
}

// ── 0. BASELINE: the complete roster has ZERO failures (no false positive) ──
{
	controls += 1
	const f: string[] = []
	assertCompleteRoster(greenRoster(), f)
	if (f.length !== 0) {
		failures += 1
		console.error(`C8_CONTROL_FAIL green-baseline expected=[] got=${JSON.stringify(f)}`)
	} else {
		line("c8_control PASS green-baseline token=NONE")
	}
}

// ── 1. QD3-R1: the 56-row POLICY BASELINE FAMILY OMITTED ────────────────────
control(
	"omit-baseline-policy-family",
	greenRoster().filter((f) => f.family !== "C1C2-baseline-policy"),
	"C8_FAMILY_ABSENT:C1C2-baseline-policy",
)
control(
	"omit-baseline-fields-family",
	greenRoster().filter((f) => f.family !== "C1C2-baseline-fields"),
	"C8_FAMILY_ABSENT:C1C2-baseline-fields",
)

// ── 2. QD3-R2: the 19 STRICT READBACK FAMILY OMITTED ────────────────────────
control(
	"omit-strict-19-family",
	greenRoster().filter((f) => f.family !== "C4-strict-readback"),
	"C8_FAMILY_ABSENT:C4-strict-readback",
)

// ── 3. BOTH omitted at once (the exact frozen-C7 shape: 12 + 9 + 28 only) ───
{
	controls += 1
	const f: string[] = []
	assertCompleteRoster(
		[ok("C7-semantic", 12), ok("C7-wrapper-publication", 9), ok("C4-additive+C6-length", 28)],
		f,
	)
	const expects = [
		"C8_FAMILY_ABSENT:C1C2-baseline-policy",
		"C8_FAMILY_ABSENT:C1C2-baseline-fields",
		"C8_FAMILY_ABSENT:C4-strict-readback",
	]
	const missing = expects.filter((e) => !f.some((x) => x.includes(e)))
	if (missing.length !== 0) {
		failures += 1
		console.error(`C8_CONTROL_FAIL frozen-c7-49-only-shape missing=${JSON.stringify(missing)}`)
	} else {
		line("c8_control PASS frozen-c7-49-only-shape token=THREE_ABSENT_FAMILIES")
	}
}

// ── 4. DUPLICATED / ZERO-REQUIRED / SHORT / UNEXPECTED ──────────────────────
control(
	"duplicate-strict-family",
	[...greenRoster(), ok("C4-strict-readback", C8_REQUIRED_STRICT_READBACKS)],
	"C8_FAMILY_DUPLICATED:C4-strict-readback",
)
control(
	"zero-required-baseline",
	greenRoster().map((f) =>
		f.family === "C1C2-baseline-policy"
			? { ...f, required: 0, executed: 0, compared: 0, passed: 0 }
			: f,
	),
	"C8_FAMILY_ZERO_REQUIRED:C1C2-baseline-policy",
)
control(
	"short-strict-family",
	greenRoster().map((f) => (f.family === "C4-strict-readback" ? { ...f, compared: 18 } : f)),
	"C8_FAMILY_SHORT:C4-strict-readback",
)
control(
	"unexpected-extra-family",
	[...greenRoster(), ok("C8-invented-family", 1)],
	"C8_FAMILY_UNEXPECTED:C8-invented-family",
)

line(`c8_controls_total=${controls}`)
line(`c8_controls_failures=${failures}`)
line(`c8_controls_all_pass=${failures === 0}`)
if (failures > 0) process.exit(1)
