/**
 * ACT-CLINEMM-SDT-06-C2 — ISOLATED NEGATIVE CONTROL NC2 (an incomplete/shallow
 * observation may not be collapsed into an exhaustive/exact parent truth).
 *
 * Disposable mutant of `git-history-inspection.ts` in which the C1 F4 shallow
 * guards are OMITTED (`parentsComplete = complete && graphComplete` becomes
 * `parentsComplete = complete`, and the `incomplete_graph` step is removed).
 * Case: the frozen oracle case `f2-shallow-history-incomplete-graph`.
 * PREDICTED MISMATCH: the oracle row is `truncated … complete=no`; the mutant
 * reports `complete … complete=yes` (a manufactured exhaustive claim).
 * EXPECTED EXIT: 1. Never touches the installed source. NOT LIVE.
 */

import * as fs from "node:fs"
import * as path from "node:path"
import {
	authorityFor,
	buildLinear,
	disposeAll,
	finishControl,
	gitRun,
	observedRow,
	oracleRow,
	tempDir,
	withMutableModule,
} from "./sdt06c2.nc-harness"

const FAMILY = "SDT06C2_F2"
const CASE_ID = "f2-shallow-history-incomplete-graph"
const EXPECTED = oracleRow(CASE_ID)

async function main(): Promise<void> {
	const source = buildLinear("sdt06c2-nc2-", 3)
	const parent = tempDir("sdt06c2-nc2-shallow-")
	const shallow = path.join(parent, "shallow")
	gitRun(parent, ["clone", "-q", "--depth", "1", `file://${source.root}`, shallow])
	const root = fs.realpathSync(shallow)
	const request = { operationId: CASE_ID, mode: "history", limit: 10 }

	const production = await import("./git-history-inspection")
	const baseline = observedRow(
		FAMILY,
		CASE_ID,
		await production.runGitHistoryInspection(
			request as never,
			authorityFor(root) as never,
			production.DEFAULT_GIT_HISTORY_LIMITS,
		),
	)
	if (baseline !== EXPECTED) {
		process.stdout.write(`NC2 baseline mismatch: installed production produced ${baseline}` + "\n")
		disposeAll()
		process.exit(2)
	}

	const mutantObserved = await withMutableModule(
		"git-history-inspection.ts",
		"nc2",
		[
			[
				"\t\t\tconst parentsComplete = complete && graphComplete",
				"\t\t\tconst parentsComplete = complete // NC2: shallow graph guard OMITTED (disposable mutant).",
			],
			[
				'\t\t\tif (!graphComplete) step({ kind: "incomplete_graph" })',
				'\t\t\tif (false) step({ kind: "incomplete_graph" }) // NC2: shallow incompleteness OMITTED.',
			],
		],
		async (mod) => {
			const run = mod.runGitHistoryInspection as (a: unknown, b: unknown, c: unknown) => Promise<unknown>
			return observedRow(FAMILY, CASE_ID, await run(request, authorityFor(root), mod.DEFAULT_GIT_HISTORY_LIMITS))
		},
	)
	finishControl("NC2", EXPECTED, mutantObserved)
}

main().catch((error) => {
	process.stderr.write(`NC2 FAILED TO RUN: ${String(error)}` + "\n")
	disposeAll()
	process.exit(3)
})
