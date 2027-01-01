/**
 * ACT-CLINEMM-OPD-02-C6 W2 — THE SINGLE VERSIONED C6 TRUSTED QUALIFYING
 * ENTRYPOINT (QD3 closure).
 *
 * WHY THIS EXISTS
 * ---------------
 * The frozen C4 route consumes evidence after FAILED admission: an executed
 * C6 discriminator showed that with a coherent STALE receipt
 * (`admission_failures=1`) and structurally valid raw, the real comparator was
 * still invoked (`actual_comparator_invocations=1`, `actual_compared_rows=56`,
 * `dispatch=56`, `post_compare_failures=0`). Source-confirmed at frozen
 * opd02c4.compiled-correspondence.ts:477-505, where admission failures are only
 * appended to `failures` while the `parsed.ok` branch still calls
 * compareRowsC2 and stages 4/5/6 run unconditionally.
 *
 * This module is the ONE qualifying entrypoint used by the CLI, the native
 * campaign, replay and every control. It gates BEFORE every comparison and
 * before any observed-stage consumption, and on a refused admission it returns
 * immediately with ZERO consumption — the qualification route is not even
 * imported, so comparison cannot run.
 */
import { execFileSync } from "node:child_process"
import {
	admitC2,
	invokeTrustedInvocation,
	postCompareReverify,
} from "./opd02c2.compiled-correspondence.ts"
import type { TrustedInvocationC2 } from "./opd02c2.compiled-correspondence.ts"

const REPO_ROOT = `${import.meta.dir}/../../..`
const line = (...parts: unknown[]): void => console.log(parts.map((p) => String(p)).join(" "))

interface Refusal {
	readonly failures: readonly string[]
	readonly head: string
	readonly tree: string
	readonly invocation?: TrustedInvocationC2
}

/**
 * PROCESS-OWNED ADMISSION. No caller-supplied freshness or identity is
 * accepted, and no qualifying archive path exists.
 */
function admitC6(): Refusal {
	const failures: string[] = []

	// 1. THE CONTROL-ONLY OVERRIDE IS REFUSED OUTRIGHT. W1's wrong-compiled-value
	//    discriminator used it; it is never a qualifying path.
	if (
		process.env.OPD02C6_HARNESS_OVERRIDE_ARTIFACT !== undefined &&
		process.env.OPD02C6_HARNESS_OVERRIDE_ARTIFACT !== ""
	) {
		failures.push("CONTROL_ONLY_ORACLE_OVERRIDE_REFUSED_ON_QUALIFYING_PATH")
	}

	// 2. ACTUAL committed identity and a CLEAN closure, observed here.
	let head = ""
	let tree = ""
	let porcelain = ""
	try {
		head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: REPO_ROOT, encoding: "utf8" }).trim()
		tree = execFileSync("git", ["rev-parse", "HEAD^{tree}"], {
			cwd: REPO_ROOT,
			encoding: "utf8",
		}).trim()
		porcelain = execFileSync("git", ["status", "--porcelain"], {
			cwd: REPO_ROOT,
			encoding: "utf8",
		}).trim()
	} catch (err) {
		failures.push(`GIT_IDENTITY_UNAVAILABLE:${err instanceof Error ? err.message : String(err)}`)
	}
	line(`dispatch_subject_head=${head}`)
	line(`dispatch_subject_tree=${tree}`)
	if (porcelain !== "") failures.push("DIRTY_CLOSURE_REFUSED")

	// 3. THE FROZEN FAIL-CLOSED ADMISSION over a REAL process-owned invocation.
	//    The invocation's own receipt is re-checked against the identity just
	//    observed, so a stale/foreign artifact cannot pass.
	let rawRows = 0
	let invocation: TrustedInvocationC2 | undefined
	try {
		const inv = invokeTrustedInvocation()
		invocation = inv
		line(`dispatch_artifact_sha256=${inv.receipt.artifactSha256}`)
		line(`dispatch_model_sha256=${inv.receipt.modelSha256}`)
		if (inv.receipt.subjectHead !== head) {
			failures.push(`STALE_SUBJECT_HEAD:${inv.receipt.subjectHead}!=${head}`)
		}
		if (inv.receipt.subjectTree !== tree) {
			failures.push(`STALE_SUBJECT_TREE:${inv.receipt.subjectTree}!=${tree}`)
		}
		for (const f of admitC2(inv)) failures.push(`ADMISSION:${f}`)
		rawRows = inv.rawStdout.split("\n").filter((l) => l.length > 0).length
	} catch (err) {
		failures.push(`INVOCATION_FAILED:${err instanceof Error ? err.message : String(err)}`)
	}
	line(`dispatch_raw_rows=${rawRows}`)
	return { failures, head, tree, ...(invocation !== undefined ? { invocation } : {}) }
}

async function dispatch(): Promise<void> {
	const admission = admitC6()
	line(`admission_failures=${admission.failures.length}`)

	if (admission.failures.length > 0) {
		// ── REFUSAL: RETURN IMMEDIATELY. The qualification route is NOT
		// imported and NOT called, so no comparison and no observed-stage
		// consumption is reachable.
		line("dispatch=REFUSED")
		line("comparator_invocations=0")
		line("observed_dispatches=0")
		line("compared_rows=0")
		line("compared_fields=0")
		for (const f of admission.failures) console.error(`REFUSAL ${f}`)
		line("ALL_PASS=false")
		process.exit(1)
	}

	// ── ADMITTED: exactly ONE actual dispatch of the real qualification route.
	const route = await import("./opd02c6.compiled-correspondence.ts")
	const result = route.runC6QualificationRoute()
	const failures = [...result.failures]
	line("comparator_invocations=1")
	line("observed_dispatches=1")
	// ROW-LEVEL producer dispatch and compared-FIELD counts, recorded SEPARATELY
	// from the invocation-level dispatch count above.
	line(`row_producer_dispatches=${result.additiveRows + result.baselineRows}`)
	line(`compared_rows=${result.comparedRows}`)
	line(`compared_fields=${result.comparedFields}`)
	line(
		`additive_rows=${result.additiveRows} baseline_rows=${result.baselineRows} strict_rows=${result.strictRows}`,
	)
	// ── POST-COMPARE REVERIFY (W2): the committed closure, the artifacts and
	// the raw linkage are re-observed AFTER the comparison. A result produced
	// across a change is INVALIDATED, not silently accepted.
	const postFailures: string[] = []
	try {
		const headAfter = execFileSync("git", ["rev-parse", "HEAD"], {
			cwd: REPO_ROOT,
			encoding: "utf8",
		}).trim()
		const treeAfter = execFileSync("git", ["rev-parse", "HEAD^{tree}"], {
			cwd: REPO_ROOT,
			encoding: "utf8",
		}).trim()
		const porcelainAfter = execFileSync("git", ["status", "--porcelain"], {
			cwd: REPO_ROOT,
			encoding: "utf8",
		}).trim()
		if (headAfter !== admission.head) {
			postFailures.push(`POST_SUBJECT_HEAD_CHANGED:${admission.head}!=${headAfter}`)
		}
		if (treeAfter !== admission.tree) {
			postFailures.push(`POST_SUBJECT_TREE_CHANGED:${admission.tree}!=${treeAfter}`)
		}
		if (porcelainAfter !== "") postFailures.push("POST_CLOSURE_DIRTY")
		if (admission.invocation !== undefined) {
			for (const f of postCompareReverify(admission.invocation)) {
				postFailures.push(`POST:${f}`)
			}
		} else {
			postFailures.push("POST_REVERIFY_NO_INVOCATION")
		}
	} catch (err) {
		postFailures.push(
			`POST_REVERIFY_FAILED:${err instanceof Error ? err.message : String(err)}`,
		)
	}
	line(`post_compare_failures=${postFailures.length}`)
	for (const f of postFailures) {
		console.error(`FAILURE ${f}`)
		failures.push(f)
	}

	for (const f of failures) console.error(`FAILURE ${f}`)
	const allPass = failures.length === 0
	line(`FAILURES=${failures.length}`)
	line(`ALL_PASS=${allPass}`)
	if (!allPass) process.exit(1)
}

if (import.meta.main) await dispatch()
