/**
 * ACT-CLINEMM-SDT-06-C2 — ISOLATED NEGATIVE CONTROL NC5a (effective nested
 * storage admission must be distinguished from the weaker enclosing-path
 * observation).
 *
 * Disposable mutant of `git-history-inspection.ts` in which the storage
 * component probe FOLLOWS symlinks (`statSync` instead of `lstatSync`), i.e.
 * the nested object store is admitted merely because its enclosing object
 * directory is inside the authorized root.
 * Case: the frozen oracle case `f1-unadmitted-nested-pack-store` (a packed
 * repository whose `objects/pack` directory is a symlink OUTSIDE the root).
 * PREDICTED MISMATCH: the oracle row is `refused/out_of_scope … dispatch=no`;
 * the mutant reads the external store and reports `complete`.
 * EXPECTED EXIT: 1. Never touches the installed source. NOT LIVE.
 */

import * as fs from "node:fs"
import * as path from "node:path"
import {
	authorityFor,
	commitAll,
	disposeAll,
	finishControl,
	gitRun,
	observedRow,
	oracleRow,
	tempDir,
	withMutableModule,
} from "./sdt06c2.nc-harness"

const FAMILY = "SDT06C2_F1"
const CASE_ID = "f1-unadmitted-nested-pack-store"
const EXPECTED = oracleRow(CASE_ID)

async function main(): Promise<void> {
	const parent = tempDir("sdt06c2-nc5a-")
	const work = path.join(parent, "work")
	fs.mkdirSync(work)
	gitRun(work, ["init", "-q", "-b", "main", "."])
	gitRun(work, ["config", "user.email", "inert@example.invalid"])
	gitRun(work, ["config", "user.name", "inert"])
	fs.writeFileSync(path.join(work, "a.txt"), "a\n", "utf8")
	commitAll(work, "packed")
	gitRun(work, ["gc", "-q"])
	const packDir = path.join(work, ".git", "objects", "pack")
	const external = path.join(parent, "external-pack")
	fs.renameSync(packDir, external)
	fs.symlinkSync(external, packDir, "dir")
	const request = { operationId: CASE_ID, mode: "commit" }

	const production = await import("./git-history-inspection")
	const baseline = observedRow(
		FAMILY,
		CASE_ID,
		await production.runGitHistoryInspection(
			request as never,
			authorityFor(work) as never,
			production.DEFAULT_GIT_HISTORY_LIMITS,
		),
	)
	if (baseline !== EXPECTED) {
		process.stdout.write(`NC5a baseline mismatch: installed production produced ${baseline}` + "\n")
		disposeAll()
		process.exit(2)
	}

	const mutantObserved = await withMutableModule(
		"git-history-inspection.ts",
		"nc5a",
		[
			[
				"\t\tconst stat = fs.lstatSync(abs, { bigint: true })",
				"\t\tconst stat = fs.statSync(abs, { bigint: true }) // NC5a: FOLLOW symlinks — enclosing-path observation only (disposable mutant).",
			],
		],
		async (mod) => {
			const run = mod.runGitHistoryInspection as (a: unknown, b: unknown, c: unknown) => Promise<unknown>
			return observedRow(FAMILY, CASE_ID, await run(request, authorityFor(work), mod.DEFAULT_GIT_HISTORY_LIMITS))
		},
	)
	finishControl("NC5a", EXPECTED, mutantObserved)
}

main().catch((error) => {
	process.stderr.write(`NC5a FAILED TO RUN: ${String(error)}` + "\n")
	disposeAll()
	process.exit(3)
})
