/**
 * ACT-CLINEMM-SDT-06-C2 — ISOLATED NEGATIVE CONTROL NC1 (positive membership
 * admission is required).
 *
 * Disposable mutant of `git-history-inspection.ts` in which the POSITIVE
 * membership gate before an explicit commit object is disclosed is OMITTED.
 * Case: an orphan commit object that is NOT reachable from the captured HEAD.
 * PREDICTED MISMATCH (declared before execution): the contract requires
 * `refused/out_of_scope` with zero rows; the mutant discloses the unadmitted
 * object (`complete`, one row).
 * EXPECTED EXIT: 1. Never touches the installed source. NOT LIVE.
 */
import {
	authorityFor,
	buildLinear,
	disposeAll,
	finishControl,
	gitRun,
	observedRow,
	withMutableModule,
} from "./sdt06c2.nc-harness"

const FAMILY = "SDT06C2_F2"
const CASE_ID = "nc1-unreachable-membership"
// Frozen contract row for an unadmitted (unreachable) explicit object: the
// coarse refusal discloses NO pinned identity and NO counters at all.
const EXPECTED = `${FAMILY}|${CASE_ID}|status=refused|reason=out_of_scope|rows=0|head=no|complete=no|dispatch=no`

async function main(): Promise<void> {
	const work = buildLinear("sdt06c2-nc1-", 1)
	const orphan = gitRun(work.root, ["commit-tree", `${work.head}^{tree}`, "-m", "orphan"])
		.toString("utf8")
		.trim()
	const request = { operationId: CASE_ID, mode: "commit", revision: orphan }

	// Baseline: the INSTALLED seam must already produce the contract row.
	const production = await import("./git-history-inspection")
	const baseline = observedRow(
		FAMILY,
		CASE_ID,
		await production.runGitHistoryInspection(
			request as never,
			authorityFor(work.root) as never,
			production.DEFAULT_GIT_HISTORY_LIMITS,
		),
	)
	if (baseline !== EXPECTED) {
		process.stdout.write(`NC1 baseline mismatch: installed production produced ${baseline}` + "\n")
		disposeAll()
		process.exit(2)
	}

	const mutantObserved = await withMutableModule(
		"git-history-inspection.ts",
		"nc1",
		[
			[
				'\t\tif (!membershipAdmitted(reach.exitCode === 0 ? "yes" : "no")) {',
				"\t\tif (false) {\n\t\t\t// NC1: positive membership admission OMITTED (disposable mutant).",
			],
		],
		async (mod) => {
			const run = mod.runGitHistoryInspection as (a: unknown, b: unknown, c: unknown) => Promise<unknown>
			return observedRow(FAMILY, CASE_ID, await run(request, authorityFor(work.root), mod.DEFAULT_GIT_HISTORY_LIMITS))
		},
	)
	finishControl("NC1", EXPECTED, mutantObserved)
}

main().catch((error) => {
	process.stderr.write(`NC1 FAILED TO RUN: ${String(error)}` + "\n")
	disposeAll()
	process.exit(3)
})
