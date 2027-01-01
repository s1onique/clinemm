/**
 * ACT-CLINEMM-OPD-02-C9 W1 — CONTROL CORPUS for the C9 receipt binding.
 *
 * Every arm mutates a REAL value produced by a REAL invocation on the real
 * seam and asserts the intended named discriminator. Nothing here fabricates a
 * PASS: the arms prove the C9 binding is LOAD-BEARING (an omission, a wrong
 * value or a forged receipt must be RED / refused with truthful zero compare
 * consumption).
 *
 * No committed production or model edit; mutations happen in memory only.
 * Honest classification: SYNTHETIC_REAL, not LIVE. No production change.
 */
import {
	C9_STRICT_REQUIRED_IDS,
	type C9Record,
	comparePolicyBaselineC9,
	compareStrictC9,
	parseC9Observed,
	serializeC9Observed,
} from "./opd02c9.receipt-binding.ts"
import {
	assertC9Capability,
	c9BindFromSuppliedInput,
	runC9QualifyingInvocation,
} from "./opd02c9.trusted-invocation.ts"

const line = (...parts: unknown[]): void => console.log(parts.map((p) => String(p)).join(" "))
let failures = 0
const check = (label: string, ok: boolean, detail: string): void => {
	if (!ok) failures += 1
	line(`c9ctl ${label} ${ok ? "GREEN" : "RED"} ${detail}`)
}

export const dropFamily = (records: readonly C9Record[], family: string): C9Record[] =>
	records.filter((r) => r.family !== family)

export const setValue = (
	records: readonly C9Record[],
	family: string,
	id: string,
	slot: string,
	value: string,
): C9Record[] =>
	records.map((r) => (r.family === family && r.id === id && r.slot === slot ? { ...r, value } : r))

async function main(): Promise<void> {
	// ── BASELINE: one real invocation produces the real raw pair ──────────────
	const real = await runC9QualifyingInvocation()
	const cap = real.capability
	check("baseline", real.qualifying && cap.verdict === "ADMITTED_GREEN", `verdict=${cap.verdict}`)
	check("baseline_branded", assertC9Capability(cap), `branded=${assertC9Capability(cap)}`)
	check(
		"baseline_observed_complete",
		cap.observedRecords.length > 0 && cap.observedRawSha256.length === 64,
		`records=${cap.observedRecords.length} raw_sha=${cap.observedRawSha256.slice(0, 12)}`,
	)
	const records = [...cap.observedRecords]
	const expectedPolicyRaw = cap.expectedPolicyRaw

	// ── RB1 OMISSION ARMS ────────────────────────────────────────────────────
	const noPolicy = comparePolicyBaselineC9(expectedPolicyRaw, dropFamily(records, "C1C2-baseline"))
	check(
		"omission_policy_family",
		noPolicy.failures.some((f) => f.startsWith("C9_POLICY_OBSERVED_MISSING:")),
		`failures=${noPolicy.failures.length} first=${noPolicy.failures[0] ?? "none"}`,
	)
	check(
		"omission_policy_not_green",
		noPolicy.passedFields < noPolicy.fieldCount || noPolicy.failures.length > 0,
		`passed=${noPolicy.passedFields}/${noPolicy.fieldCount}`,
	)

	const noStrict = compareStrictC9(dropFamily(records, "C4-strict-readback"))
	check(
		"omission_strict_family",
		noStrict.failures.some((f) => f.startsWith("C9_STRICT_OBSERVED_MISSING:")),
		`failures=${noStrict.failures.length} first=${noStrict.failures[0] ?? "none"}`,
	)
	check("omission_strict_not_observed", noStrict.observed !== 19, `observed=${noStrict.observed}`)

	// The exact frozen-C8 49-only shape: only semantic + wrapper + additive.
	const only49 = records.filter(
		(r) =>
			r.family === "C7-semantic" ||
			r.family === "C7-wrapper-publication" ||
			r.family === "C4-additive+C6-length",
	)
	const only49Policy = comparePolicyBaselineC9(expectedPolicyRaw, only49)
	const only49Strict = compareStrictC9(only49)
	check(
		"omission_49_only_shape_is_red",
		only49Policy.failures.length > 0 && only49Strict.failures.length > 0,
		`policy_failures=${only49Policy.failures.length} strict_failures=${only49Strict.failures.length} policy_fields=${only49Policy.fieldCount} strict_outcomes=${only49Strict.outcomes.length}`,
	)

	// ── SHAPE ARMS ───────────────────────────────────────────────────────────
	const realRaw = serializeC9Observed(records)
	const dupRaw = `${realRaw}\n${serializeC9Observed([records[0]!])}`
	check(
		"shape_duplicate_key",
		parseC9Observed(dupRaw).failures.some((f) => f.startsWith("C9_OBSERVED_RAW_DUPLICATE:")),
		`failures=${parseC9Observed(dupRaw).failures.length}`,
	)
	const malformedRaw = `${realRaw}\nfamily\tid\tslot`
	check(
		"shape_malformed_line",
		parseC9Observed(malformedRaw).failures.some((f) => f.startsWith("C9_OBSERVED_RAW_MALFORMED:")),
		`failures=${parseC9Observed(malformedRaw).failures.length}`,
	)
	check(
		"shape_empty_value",
		parseC9Observed(`${realRaw}\nC7-semantic\tX\tobserved\t`).failures.some((f) =>
			f.startsWith("C9_OBSERVED_RAW_EMPTY_VALUE:"),
		),
		"empty value refused",
	)

	// ── E9 WRONG-VALUE ARM: W4-16 detail collapse, coarse cause unchanged ────
	const e9Target = records.find(
		(r) => r.family === "C1C2-baseline" && r.slot === "detail" && r.value === "stagnation_reconnaissance",
	)
	if (e9Target === undefined) {
		check("e9_w4_16_present", false, "no stagnation_reconnaissance detail record found")
	} else {
		const mutated = setValue(records, "C1C2-baseline", e9Target.id, "detail", "stagnation_recovery")
		const cmp = comparePolicyBaselineC9(expectedPolicyRaw, mutated)
		check(
			"e9_w4_16_detail_collapse",
			cmp.mismatches.length === 1 && cmp.mismatches[0]!.slot === "detail" && cmp.mismatches[0]!.id === e9Target.id,
			`id=${e9Target.id} mismatches=${cmp.mismatches.length} slot=${cmp.mismatches[0]?.slot ?? "none"} passed=${cmp.passedFields}/${cmp.fieldCount}`,
		)
		const cmpDiag = comparePolicyBaselineC9(
			expectedPolicyRaw,
			setValue(records, "C1C2-baseline", e9Target.id, "bridge", "caused:operator_interruption"),
		)
		check(
			"wrong_diagnosis_valid_shape",
			cmpDiag.mismatches.some((m) => m.slot === "bridge"),
			`mismatches=${cmpDiag.mismatches.length} slots=${cmpDiag.mismatches.map((m) => m.slot).join(",")}`,
		)
		const cmpKey = comparePolicyBaselineC9(
			expectedPolicyRaw,
			setValue(
				records,
				"C1C2-baseline",
				e9Target.id,
				"inputKey",
				"writer=other_token;hold=absent_or_unknown;ev=absent",
			),
		)
		check(
			"wrong_typed_input_identity",
			cmpKey.mismatches.length >= 1 && cmpKey.mismatches.every((m) => m.slot === "inputKey"),
			`mismatches=${cmpKey.mismatches.length} slots=${cmpKey.mismatches.map((m) => m.slot).join(",")}`,
		)
	}
	return finish(records, cap, expectedPolicyRaw)
}

/** Strict-substitution, RB4 forgery and truthful-zero refusal arms. */
async function finish(records: readonly C9Record[], cap: Awaited<ReturnType<typeof runC9QualifyingInvocation>>["capability"], _expectedPolicyRaw: string): Promise<void> {
	// ── STRICT SUBSTITUTION ARM: a real read-back replaced by a model-only one ─
	const strictId = C9_STRICT_REQUIRED_IDS[0]!
	const substituted = setValue(
		setValue(records, "C4-strict-readback", strictId, "source", "MODEL_ONLY_CLASSIFIER_NO_APPLIED_TERMINAL"),
		"C4-strict-readback",
		strictId,
		"verdict",
		"NOT_A_PRODUCTION_OBSERVATION:MODEL_ONLY_CLASSIFIER",
	)
	const cmpStrict = compareStrictC9(substituted)
	check(
		"strict_readback_substitution_refused",
		cmpStrict.substituted === 1 && cmpStrict.observed === 18,
		`id=${strictId} observed=${cmpStrict.observed} substituted=${cmpStrict.substituted} refused=${cmpStrict.refused}`,
	)
	const refusedStrict = setValue(
		setValue(records, "C4-strict-readback", strictId, "status", "REFUSED"),
		"C4-strict-readback",
		strictId,
		"verdict",
		"REFUSED:REQUIRED_READBACK_ELIDED:[STRING:65]",
	)
	const cmpRefused = compareStrictC9(refusedStrict)
	check(
		"strict_readback_refusal_typed",
		cmpRefused.refused === 1 && cmpRefused.observed === 18,
		`observed=${cmpRefused.observed} refused=${cmpRefused.refused}`,
	)

	// ── RB4 FORGERY ARMS: no caller-supplied object mints a capability ────────
	check(
		"forgery_shallow_object",
		!assertC9Capability(Object.freeze({ schema: "opd02c9.trusted-invocation.v1", verdict: "ADMITTED_GREEN" })),
		"shallow frozen object refused",
	)
	check(
		"forgery_json_roundtrip",
		!assertC9Capability(JSON.parse(JSON.stringify({ ...cap, failures: [] }))),
		"JSON round-trip of a real receipt is not a capability",
	)
	check("forgery_object_spread", !assertC9Capability({ ...cap }), "spread copy is not a capability")

	// The exported control path never mints, and a refusal consumes zero rows.
	const controlOutcome = await c9BindFromSuppliedInput({ transportRaw: cap.expectedTransportRaw })
	check(
		"control_path_never_branded",
		!assertC9Capability(controlOutcome.capability),
		`verdict=${controlOutcome.capability.verdict} branded=${assertC9Capability(controlOutcome.capability)}`,
	)
	const refusedByControl = await c9BindFromSuppliedInput({
		transportRaw: "",
		preFailures: ["C9_CONTROL_SUPPLIED_REFUSAL"],
	})
	check(
		"refusal_consumes_zero",
		refusedByControl.capability.compareDispatches === 0 &&
			refusedByControl.capability.comparedRows === 0 &&
			refusedByControl.capability.comparedFields === 0 &&
			refusedByControl.qualifying === false,
		`dispatches=${refusedByControl.capability.compareDispatches} rows=${refusedByControl.capability.comparedRows} fields=${refusedByControl.capability.comparedFields}`,
	)
	check(
		"refusal_not_branded",
		!assertC9Capability(refusedByControl.capability),
		`verdict=${refusedByControl.capability.verdict}`,
	)

	line(`c9ctl_FAILURES=${failures}`)
	line(`c9ctl_ALL_PASS=${failures === 0}`)
	if (failures !== 0) process.exit(1)
}

if (import.meta.main) await main()