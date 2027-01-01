/**
 * ACT-CLINEMM-OPD-02-C9 W1 — DISJOINT INDEPENDENT REPLAY.
 *
 * Runs the SAME C9 qualifying entrypoint a SECOND time in this fresh process
 * (its own scratch, its own compiled oracle artifacts, its own observation
 * identities) and compares the two runs' CONSUMER-VISIBLE SEMANTICS:
 *
 *   - the complete observed record roster and per-record values,
 *   - the full expected policy raw and the full expected transport raw,
 *   - the per-family counts and the per-field outcomes,
 *   - the six family cardinalities 56/137 + 19 + 12 + 9 + 28.
 *
 * Volatile identities (scratch paths, run ids, artifact/driver digests) are
 * EXPECTED to differ and are reported, never normalized into the semantic
 * comparison. A semantic difference is RED.
 *
 * Honest classification: SYNTHETIC_REAL, not LIVE. No production change.
 */
import { comparePolicyBaselineC9, compareStrictC9 } from "./opd02c9.receipt-binding.ts"
import { assertC9Capability, runC9QualifyingInvocation } from "./opd02c9.trusted-invocation.ts"

const line = (...parts: unknown[]): void => console.log(parts.map((p) => String(p)).join(" "))
let failures = 0
const check = (label: string, ok: boolean, detail: string): void => {
	if (!ok) failures += 1
	line(`c9replay ${label} ${ok ? "GREEN" : "RED"} ${detail}`)
}

async function main(): Promise<void> {
	const first = await runC9QualifyingInvocation()
	const second = await runC9QualifyingInvocation()
	const a = first.capability
	const b = second.capability

	check("run1_green", first.qualifying && assertC9Capability(a), `verdict=${a.verdict}`)
	check("run2_green", second.qualifying && assertC9Capability(b), `verdict=${b.verdict}`)

	// Disjointness is REAL: the two runs used distinct scratch and run ids.
	check("disjoint_run_ids", a.runId !== b.runId, `run1=${a.runId} run2=${b.runId}`)
	check(
		"disjoint_artifact_paths",
		a.transportArtifactPath !== b.transportArtifactPath && a.transportDriverPath !== b.transportDriverPath,
		`artifact1=${a.transportArtifactPath} artifact2=${b.transportArtifactPath}`,
	)

	// Volatile identities: reported, expected to differ, NOT normalized away.
	line(`c9replay volatile transport_artifact_sha run1=${a.transportArtifactSha256.slice(0, 12)} run2=${b.transportArtifactSha256.slice(0, 12)}`)
	line(`c9replay volatile transport_driver_sha run1=${a.transportDriverSha256.slice(0, 12)} run2=${b.transportDriverSha256.slice(0, 12)}`)
	line(`c9replay volatile policy_artifact_sha run1=${a.policyArtifactSha256.slice(0, 12)} run2=${b.policyArtifactSha256.slice(0, 12)}`)

	// ── THE SEMANTIC COMPARISON: byte-identical expected side + observed records ──
	check(
		"semantic_expected_policy_raw_identical",
		a.expectedPolicyRaw === b.expectedPolicyRaw && a.expectedPolicyRawSha256 === b.expectedPolicyRawSha256,
		`sha=${a.expectedPolicyRawSha256.slice(0, 12)} bytes=${a.expectedPolicyRawBytes}`,
	)
	check(
		"semantic_expected_transport_raw_identical",
		a.expectedTransportRaw === b.expectedTransportRaw &&
			a.expectedTransportRawSha256 === b.expectedTransportRawSha256,
		`sha=${a.expectedTransportRawSha256.slice(0, 12)} bytes=${a.expectedTransportRawBytes}`,
	)
	check(
		"semantic_observed_raw_identical",
		a.observedRaw === b.observedRaw && a.observedRawSha256 === b.observedRawSha256,
		`sha=${a.observedRawSha256.slice(0, 12)} records=${a.observedRecords.length}`,
	)
	check(
		"semantic_per_field_outcomes_identical",
		a.outcomes.length === b.outcomes.length &&
			a.outcomes.every(
				(o, i) =>
					o.family === b.outcomes[i]!.family &&
					o.id === b.outcomes[i]!.id &&
					o.slot === b.outcomes[i]!.slot &&
					o.expected === b.outcomes[i]!.expected &&
					o.observed === b.outcomes[i]!.observed &&
					o.pass === b.outcomes[i]!.pass,
			),
		`outcomes_run1=${a.outcomes.length} outcomes_run2=${b.outcomes.length}`,
	)

	// ── INDEPENDENT RE-DERIVATION OF BOTH RUNS FROM THEIR OWN RAW PAIRS ───────
	for (const [label, cap] of [
		["run1", a],
		["run2", b],
	] as const) {
		const policy = comparePolicyBaselineC9(cap.expectedPolicyRaw, cap.observedRecords)
		const strict = compareStrictC9(cap.observedRecords)
		check(
			`${label}_policy_rederived`,
			policy.failures.length === 0 && policy.rowCount === 56 && policy.fieldCount === 137 && policy.passedFields === 137,
			`rows=${policy.rowCount} fields=${policy.fieldCount} passed=${policy.passedFields}`,
		)
		check(
			`${label}_strict_rederived`,
			strict.failures.length === 0 && strict.required === 19 && strict.observed === 19 && strict.refused === 0 && strict.substituted === 0,
			`observed=${strict.observed} refused=${strict.refused} substituted=${strict.substituted}`,
		)
		check(
			`${label}_family_cardinalities`,
			cap.families.map((f) => f.compared).join(",") === "56,137,19,12,9,28" &&
				cap.families.every((f) => f.passed === f.required && f.mismatches === 0),
			`compared=${cap.families.map((f) => f.compared).join(",")}`,
		)
		check(`${label}_single_dispatch`, cap.compareDispatches === 1, `dispatches=${cap.compareDispatches}`)
		check(
			`${label}_post_dispatch_reverify_clean`,
			cap.postDispatchReverify.length === 0,
			`post_failures=${cap.postDispatchReverify.length}`,
		)
	}

	line(`c9replay_FAILURES=${failures}`)
	line(`c9replay_ALL_PASS=${failures === 0}`)
	if (failures !== 0) process.exit(1)
}

if (import.meta.main) await main()
