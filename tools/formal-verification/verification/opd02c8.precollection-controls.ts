/**
 * ACT-CLINEMM-OPD-02-C8 W1 — INHERITED C7 W1b SIX PRE-COLLECTION REFUSALS
 * MAPPED ONTO THE C8 COMMON ROUTE.
 *
 * The C7 W1b corpus exercised six `CONTROL_ONLY_ENV` switches at the real
 * pre-collection boundary. The C8 route conserves the SAME six switches, now
 * at the C8 interface (opd02c8.trusted-invocation.ts:491-493 reads
 * `CONTROL_ONLY_ENV` and pushes `CONTROL_ONLY_ENV_REFUSED:<name>=<value>`).
 *
 * This control re-executes all six against `runC8QualifyingInvocation()` and
 * asserts, for EACH, that the real boundary refuses BEFORE any real collector
 * or comparator runs: verdict REFUSED_PRE_COLLECTION, not qualifying, ZERO
 * comparator dispatches, ZERO observed acquisitions, ZERO consumed families.
 *
 * REQUIRES A CLEAN CLOSURE (the C8 admission refuses DIRTY_CLOSURE_REFUSED).
 *
 * Isolated, NONQUALIFYING control. It issues no receipt.
 */
const c8 = await import("./opd02c8.trusted-invocation.ts")

const failures: string[] = []
const ok = (cond: boolean, label: string): void => {
	console.log(`CONTROL ${label} ${cond ? "PASS" : "FAIL"}`)
	if (!cond) failures.push(label)
}

// The six inherited C7 W1b switches, re-read from the C8 route's own import.
const SWITCHES: readonly string[] = [
	"OPD02C6_HARNESS_OVERRIDE_ARTIFACT",
	"OPD02C6_SKIP_BASELINE",
	"OPD02C7_SKIP_BASELINE",
	"OPD02C7_HARNESS_OVERRIDE_ARTIFACT",
	"OPD02C7_ARCHIVE_RECEIPT",
	"OPD02C7_REPLAY_STDOUT_ONLY",
]
ok(SWITCHES.length === 6, "W1b_six_switches_declared")

for (const name of SWITCHES) {
	process.env[name] = name.includes("SKIP_BASELINE") ? "1" : "/tmp/c8-clinemm/forged-artifact.js"
	const outcome = await c8.runC8QualifyingInvocation()
	delete process.env[name]
	const cap = outcome.capability
	console.log(
		`W1b env=${name} verdict=${cap.verdict} qualifying=${outcome.qualifying} compare_dispatches=${cap.compareDispatches} observed_acquisitions=${cap.observedAcquisitions} families=${cap.families.length} compared_rows=${cap.comparedRows} compared_fields=${cap.comparedFields}`,
	)
	ok(cap.verdict === "REFUSED_PRE_COLLECTION", `W1b_${name}_refused_pre_collection`)
	ok(!outcome.qualifying, `W1b_${name}_not_qualifying`)
	ok(cap.compareDispatches === 0, `W1b_${name}_zero_comparator_dispatches`)
	ok(cap.observedAcquisitions === 0, `W1b_${name}_zero_observed_acquisitions`)
	ok(cap.families.length === 0, `W1b_${name}_zero_consumed_rows`)
	ok(cap.comparedRows === 0, `W1b_${name}_zero_compared_rows`)
	ok(cap.comparedFields === 0, `W1b_${name}_zero_compared_fields`)
	ok(
		cap.failures.some((f) => f.startsWith(`CONTROL_ONLY_ENV_REFUSED:${name}`)),
		`W1b_${name}_named_refusal`,
	)
}

console.log(`c8_w1b_precollection_controls_failures=${failures.length}`)
console.log(`c8_w1b_precollection_controls_all_pass=${failures.length === 0}`)
if (failures.length > 0) process.exit(1)
