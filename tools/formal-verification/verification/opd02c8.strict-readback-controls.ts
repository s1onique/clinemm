/**
 * ACT-CLINEMM-OPD-02-C8 W1 — STRICT READBACK VARIANT CONTROLS (QD3-R2).
 *
 * The C8 qualifying invocation binds all 19 strict retained readbacks to the
 * SAME identity-bound dispatch (`c8_family name=C4-strict-readback required=19
 * executed=19 compared=19 passed=19 mismatches=0 refusals=0 substitutions=0`).
 * This corpus witnesses that a MISSING / ELIDED / FOREIGN / UNAPPLIED /
 * SUBSTITUTED readback can never count as a qualifying observation, and that no
 * `CLASSIFIER_PROJECTION:*` fallback is accepted.
 *
 * It exercises the REAL consumer predicates exported by the frozen C4 module:
 *   - `strictDetailQualifies`     (the C4 successor's admissibility)
 *   - `incumbentDetailQualifies`  (the incumbent C2 projection's admissibility)
 *
 * Honest classification: the observation INPUTS are constructed to shapes the
 * frozen producer can return (each shape is named in that producer's source);
 * the PREDICATE under test is the real production one. This is a guard-level
 * discriminator, not a fresh production read-back execution — the 19 real
 * read-backs are executed by the C8 invocation itself.
 */
import { incumbentDetailQualifies, strictDetailQualifies } from "./opd02c4.strict-correspondence.ts"

let failures = 0
let controls = 0
const line = (...parts: unknown[]): void => console.log(parts.map((p) => String(p)).join(" "))

/** Assert the real predicate REFUSES the given observation shape. */
function refuses(label: string, obs: never, expectReasonToken: string): void {
	controls += 1
	const verdict = strictDetailQualifies(obs)
	if (verdict.ok) {
		failures += 1
		console.error(`C8_STRICT_FAIL ${label} was_accepted reason=${verdict.reason}`)
		return
	}
	if (!verdict.reason.includes(expectReasonToken)) {
		failures += 1
		console.error(`C8_STRICT_FAIL ${label} wrong_reason expected=${expectReasonToken} got=${verdict.reason}`)
		return
	}
	line(`c8_strict_control PASS ${label} refused_reason=${verdict.reason}`)
}

/** Assert the real predicate ACCEPTS a genuine bounded read-back (baseline). */
function accepts(label: string, obs: never): void {
	controls += 1
	const verdict = strictDetailQualifies(obs)
	if (!verdict.ok) {
		failures += 1
		console.error(`C8_STRICT_FAIL ${label} rejected reason=${verdict.reason}`)
		return
	}
	line(`c8_strict_control PASS ${label} accepted_reason=${verdict.reason}`)
}

// ── 0. BASELINE: a genuine retained applied-terminal read-back qualifies ────
accepts("baseline-bounded-readback", {
	status: "OBSERVED",
	tag: "operator",
	source: "BOUNDED_READBACK",
	sourceOccurrence: 1,
} as never)

// ── 1. MISSING read-back ───────────────────────────────────────────────────
refuses(
	"missing-readback",
	{ status: "REFUSED", refusal: "REQUIRED_READBACK_ABSENT" } as never,
	"REFUSED:REQUIRED_READBACK_ABSENT",
)

// ── 2. ELIDED read-back (the Q1 refused case) ──────────────────────────────
refuses(
	"elided-readback",
	{ status: "REFUSED", refusal: "REQUIRED_READBACK_ELIDED:<elided>" } as never,
	"REFUSED:REQUIRED_READBACK_ELIDED",
)

// ── 3. Incomplete stimulus (no stopAuthority/stopReason to read back) ──────
refuses(
	"incomplete-stimulus",
	{ status: "REFUSED", refusal: "REQUIRED_DETAIL_STIMULUS_INCOMPLETE" } as never,
	"REFUSED:REQUIRED_DETAIL_STIMULUS_INCOMPLETE",
)

// ── 4. FOREIGN source: compiled-Elm classifier projection, NOT a read-back ─
refuses(
	"foreign-model-only-classifier",
	{ status: "OBSERVED", tag: "operator", source: "MODEL_ONLY_CLASSIFIER_NO_APPLIED_TERMINAL" } as never,
	"NOT_A_PRODUCTION_OBSERVATION:MODEL_ONLY_CLASSIFIER",
)

// ── 5. FOREIGN source: a classifier projection masquerading as the source ──
refuses(
	"foreign-classifier-projection-source",
	{ status: "OBSERVED", tag: "operator", source: "CLASSIFIER_PROJECTION:READBACK_ELIDED:required" } as never,
	"NON_QUALIFYING_SOURCE",
)

// ── 6. UNAPPLIED: observed but with an EMPTY tag ───────────────────────────
refuses(
	"unapplied-empty-tag",
	{ status: "OBSERVED", tag: "", source: "BOUNDED_READBACK" } as never,
	"EMPTY_OBSERVED_TAG",
)

// ── 7. INCUMBENT substitution (the false GREEN the C4 successor removed) ───
{
	controls += 1
	const verdict = incumbentDetailQualifies({
		tag: "operator",
		source: "CLASSIFIER_PROJECTION:READBACK_ELIDED:required",
	} as never)
	if (verdict.ok) {
		failures += 1
		console.error("C8_STRICT_FAIL incumbent-readback-elided-substitution was_accepted")
	} else if (!verdict.reason.includes("NON_QUALIFYING_SUBSTITUTED_CLASSIFIER_AFTER_LOST_READBACK")) {
		failures += 1
		console.error(`C8_STRICT_FAIL incumbent-readback-elided-substitution wrong_reason=${verdict.reason}`)
	} else {
		line(`c8_strict_control PASS incumbent-readback-elided-substitution refused_reason=${verdict.reason}`)
	}
}

// ── 8. INCUMBENT: any classifier projection is non-qualifying ──────────────
{
	controls += 1
	const verdict = incumbentDetailQualifies({ tag: "operator", source: "CLASSIFIER_PROJECTION:OTHER" } as never)
	if (verdict.ok) {
		failures += 1
		console.error("C8_STRICT_FAIL incumbent-classifier-projection was_accepted")
	} else if (!verdict.reason.includes("NON_QUALIFYING_SUBSTITUTED_CLASSIFIER")) {
		failures += 1
		console.error(`C8_STRICT_FAIL incumbent-classifier-projection wrong_reason=${verdict.reason}`)
	} else {
		line(`c8_strict_control PASS incumbent-classifier-projection refused_reason=${verdict.reason}`)
	}
}

// ── 9. INCUMBENT: a genuine bounded read-back IS qualifying (baseline) ─────
{
	controls += 1
	const verdict = incumbentDetailQualifies({ tag: "operator", source: "BOUNDED_READBACK" } as never)
	if (!verdict.ok) {
		failures += 1
		console.error(`C8_STRICT_FAIL incumbent-bounded-readback rejected reason=${verdict.reason}`)
	} else {
		line(`c8_strict_control PASS incumbent-bounded-readback accepted_reason=${verdict.reason}`)
	}
}

line(`c8_strict_controls_total=${controls}`)
line(`c8_strict_controls_failures=${failures}`)
line(`c8_strict_controls_all_pass=${failures === 0}`)
if (failures > 0) process.exit(1)
