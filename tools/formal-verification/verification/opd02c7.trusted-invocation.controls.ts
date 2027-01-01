/**
 * ACT-CLINEMM-OPD-02-C7 W1b — QD3 CONTROLS (isolated, NONQUALIFYING harness
 * around the REAL qualifying entrypoint).
 *
 * Executed negatives:
 *  QD3-C1  control-only env / baseline omission is REFUSED at the real
 *          pre-collection boundary with ZERO consumption
 *          (comparator_invocations=0, observed_acquisitions=0, compared_rows=0).
 *  QD3-C2  a caller-supplied coherent receipt, a JSON round-trip and a frozen
 *          plain copy are NOT capabilities.
 *  QD3-C3  observed-raw structural validation is duplicate-aware, type-checked
 *          and rejects empty/malformed/duplicate/wrong-type raws.
 *  QD3-C4  closure drift is detected by the shared predicate (the same one the
 *          post-collection and post-compare re-observations use).
 */
const ti = await import("./opd02c7.trusted-invocation.ts")

const failures: string[] = []
const ok = (cond: boolean, label: string): void => {
	console.log(`CONTROL ${label} ${cond ? "PASS" : "FAIL"}`)
	if (!cond) failures.push(label)
}

// ── QD3-C1 control-only env / baseline omission, at the REAL boundary ───────
for (const name of ti.CONTROL_ONLY_ENV) {
	process.env[name] = name.includes("SKIP_BASELINE") ? "1" : "/tmp/c7-clinemm/forged-artifact.js"
	const outcome = await ti.runC7QualifyingInvocation()
	delete process.env[name]
	const cap = outcome.capability
	console.log(
		`QD3-C1 env=${name} verdict=${cap.verdict} qualifying=${outcome.qualifying} compare_dispatches=${cap.compareDispatches} observed_acquisitions=${cap.observedAcquisitions} families=${cap.families.length}`,
	)
	ok(cap.verdict === "REFUSED_PRE_COLLECTION", `QD3-C1_${name}_refused_pre_collection`)
	ok(!outcome.qualifying, `QD3-C1_${name}_not_qualifying`)
	ok(cap.compareDispatches === 0, `QD3-C1_${name}_zero_comparator_dispatches`)
	ok(cap.observedAcquisitions === 0, `QD3-C1_${name}_zero_observed_acquisitions`)
	ok(cap.families.length === 0, `QD3-C1_${name}_zero_consumed_rows`)
	ok(
		cap.failures.some((f) => f.startsWith(`CONTROL_ONLY_ENV_REFUSED:${name}`)),
		`QD3-C1_${name}_named_refusal`,
	)
}

// ── QD3-C2 capability is not forgeable ──────────────────────────────────────
const genuine = (await ti.runC7QualifyingInvocation()).capability
ok(ti.assertCapability(genuine), "QD3-C2_genuine_capability_accepted")
ok(!ti.assertCapability({ verdict: "ADMITTED_GREEN" }), "QD3-C2_plain_object_refused")
ok(!ti.assertCapability(JSON.parse(JSON.stringify(genuine))), "QD3-C2_json_roundtrip_refused")
ok(!ti.assertCapability({ ...genuine }), "QD3-C2_spread_copy_refused")
ok(!ti.assertCapability(true), "QD3-C2_boolean_refused")
ok(!ti.assertCapability(null), "QD3-C2_null_refused")

// ── QD3-C3 observed-raw structural validation ───────────────────────────────
const goodRaw = ti.serializeObserved([{ id: "A-01", expected: "x", observed: "x" }])
ok(ti.validateObservedRaw(goodRaw).ok, "QD3-C3_valid_raw_accepted")
const bad: readonly (readonly [string, string])[] = [
	["empty", ""],
	["malformed", "{not json"],
	["not_object", "[]"],
	["duplicate_id", ti.serializeObserved([{ id: "A-01", expected: "x", observed: "x" }, { id: "A-01", expected: "y", observed: "y" }])],
	["empty_expected", JSON.stringify({ id: "A-01", expected: "", observed: "x" })],
	["expected_wrong_type", JSON.stringify({ id: "A-01", expected: 3, observed: "x" })],
	["observed_wrong_type", JSON.stringify({ id: "A-01", expected: "x", observed: null })],
	["missing_id", JSON.stringify({ expected: "x", observed: "x" })],
]
for (const [label, raw] of bad) {
	const v = ti.validateObservedRaw(raw)
	console.log(`QD3-C3 ${label} ok=${v.ok} failures=${v.failures.length}`)
	ok(!v.ok, `QD3-C3_${label}_rejected`)
}

// ── QD3-C4 closure drift ────────────────────────────────────────────────────
const snap = ti.captureClosure()
ok(ti.closureDrift(snap, ti.captureClosure()).length === 0, "QD3-C4_no_drift_on_identical_closure")
const mutated = snap.map((c, i) => (i === 0 ? { ...c, sha256: "0".repeat(64) } : c))
const drift = ti.closureDrift(snap, mutated)
console.log(`QD3-C4 drift_failures=${drift.length} first=${drift[0] ?? "none"}`)
ok(drift.length > 0 && drift[0] !== undefined && drift[0].startsWith("CLOSURE_DRIFT:"), "QD3-C4_drift_detected")
const absent = snap.map((c, i) => (i === 1 ? { ...c, sha256: "ABSENT", bytes: -1 } : c))
ok(ti.closureDrift(absent, snap).some((f) => f.startsWith("CLOSURE_FILE_ABSENT:")), "QD3-C4_absent_file_detected")

for (const f of failures) console.error(`CONTROL_FAILURE ${f}`)
console.log(`QD3_CONTROL_FAILURES=${failures.length}`)
console.log(`QD3_CONTROLS_ALL_PASS=${failures.length === 0}`)
if (failures.length > 0) process.exit(1)
