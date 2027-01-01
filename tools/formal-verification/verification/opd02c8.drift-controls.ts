/**
 * ACT-CLINEMM-OPD-02-C8 W1 — POST-COLLECTION / POST-COMPARE IDENTITY DRIFT.
 *
 * Closes the last W1 acceptance clause: an identity drift between the closure
 * admitted at the start and the closure re-observed by the C8 route must be
 * REFUSED, and the refusal must report ZERO comparison consumption.
 *
 * The C8 route re-observes the closure twice:
 *   opd02c8.trusted-invocation.ts:283-284  POST_COLLECT_  (after the collector)
 *   opd02c8.trusted-invocation.ts:439      POST_COMPARE_  (after the compare)
 * both via `closureDrift` from the frozen C7 module.
 *
 * This control drives the REAL admission/collection/comparison stage
 * (`c8CompleteInvocation`, the exact function the qualifying entrypoint calls)
 * with a STALE closure (one entry's sha256 replaced by a wrong digest — a
 * stale/tampered closure, i.e. exactly what a mid-flight drift looks like at
 * the guard). The guard must fire and the refusal must show zero dispatches.
 *
 * REQUIRES A CLEAN CLOSURE (the policy oracle admission recomputes digests and
 * refuses dirt), so the C8 evidence directory must be held out of the tree.
 *
 * Isolated, NONQUALIFYING control. It issues no receipt.
 */
const c8 = await import("./opd02c8.trusted-invocation.ts")
const c6 = await import("./opd02c6.compiled-correspondence.ts")
const c7ti = await import("./opd02c7.trusted-invocation.ts")

let failures = 0
const line = (...parts: unknown[]): void => console.log(parts.map((p) => String(p)).join(" "))
const ok = (cond: boolean, label: string, detail: string): void => {
	if (!cond) {
		failures += 1
		console.error(`C8_DRIFT_FAIL ${label} ${detail}`)
		return
	}
	line(`c8_drift_control PASS ${label} ${detail}`)
}

// A real expected transport oracle, built and run by the frozen C6 route.
const exp = c6.buildAndRunCompiledHarness()
line(`drift_transport_raw_sha=${exp.rawSha256}`)

const subject = c7ti.observeSubject()
const closure = c7ti.captureClosure()
const absent = closure.filter((c) => c.sha256 === "ABSENT")
ok(absent.length === 0, "closure_complete", `files=${closure.length} absent=${absent.length}`)

// ── STALE CLOSURE: one bound file's digest is wrong (drift) ─────────────────
const staleClosure = closure.map((c, i) => (i === 0 ? { ...c, sha256: "0".repeat(64) } : c))
line(`drift_tampered_path=${staleClosure[0]?.path ?? "none"}`)

const outcome = await c8.c8CompleteInvocation({
	steps: [],
	preFailures: [],
	closure: staleClosure,
	subject: subject.identity,
	transportRaw: exp.raw,
	transportArtifactSha256: exp.artifactSha256,
	transportDriverSha256: exp.artifactSha256,
})
const cap = outcome.capability
line(
	`drift verdict=${cap.verdict} qualifying=${outcome.qualifying} compare_dispatches=${cap.compareDispatches} observed_acquisitions=${cap.observedAcquisitions} families=${cap.families.length} compared_rows=${cap.comparedRows} compared_fields=${cap.comparedFields}`,
)
ok(cap.verdict === "REFUSED_POST_COLLECTION", "post_collection_drift_refused", `verdict=${cap.verdict}`)
ok(!outcome.qualifying, "post_collection_drift_not_qualifying", `qualifying=${outcome.qualifying}`)
ok(cap.compareDispatches === 0, "post_collection_zero_comparator_dispatches", `dispatches=${cap.compareDispatches}`)
ok(cap.families.length === 0, "post_collection_zero_consumed_families", `families=${cap.families.length}`)
ok(cap.comparedRows === 0, "post_collection_zero_compared_rows", `rows=${cap.comparedRows}`)
ok(cap.comparedFields === 0, "post_collection_zero_compared_fields", `fields=${cap.comparedFields}`)
ok(cap.observedAcquisitions > 0, "post_collection_collector_had_run", `acquisitions=${cap.observedAcquisitions}`)
ok(
	cap.failures.some((f) => f.startsWith("POST_COLLECT_CLOSURE_DRIFT")),
	"post_collection_named_drift_refusal",
	`failures=${cap.failures.length} first=${cap.failures[0] ?? "none"}`,
)

line(`c8_drift_controls_failures=${failures}`)
line(`c8_drift_controls_all_pass=${failures === 0}`)
if (failures > 0) process.exit(1)
