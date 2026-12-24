/**
 * ACT-CLINEMM-SDT-06-C2 — ISOLATED NEGATIVE CONTROL NC3a (the same-binding
 * receiving stop / storage-identity re-consumption is essential).
 *
 * Disposable mutant of `git-history-inspection.ts` in which `settleAuthority`
 * never observes a loss (the receiving stop and the original-identity
 * re-consumption are OMITTED).
 * Case: the frozen oracle case `f5-equal-path-substituted-storage` (the storage
 * is replaced at the SAME canonical path between native invocations).
 * PREDICTED MISMATCH: the oracle row is `refused/authority_unavailable` with
 * zero rows; the mutant returns the substituted repository's own `complete`
 * result — an ordinary successful return.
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
	substituteDirectory,
	tempDir,
	withMutableModule,
} from "./sdt06c2.nc-harness"

const FAMILY = "SDT06C2_F5"
const CASE_ID = "f5-equal-path-substituted-storage"
const EXPECTED = oracleRow(CASE_ID)

async function main(): Promise<void> {
	const parent = tempDir("sdt06c2-nc3a-")
	const work = path.join(parent, "work")
	fs.mkdirSync(work)
	initRepoAt(work, "original")
	const other = path.join(parent, "other")
	fs.mkdirSync(other)
	initRepoAt(other, "substituted")
	const request = { operationId: CASE_ID, mode: "commit" }

	const makeRuntime = (): unknown => {
		let calls = 0
		return {
			now: () => Date.now(),
			exec: async (req: unknown) => {
				const production = await import("./git-history-inspection")
				const outcome = await production.DEFAULT_GIT_HISTORY_RUNTIME.exec(req as never)
				calls += 1
				if (calls === 1) substituteDirectory(path.join(work, ".git"), path.join(other, ".git"))
				return outcome
			},
		}
	}

	// Baseline: the INSTALLED seam must already suppress the substituted result.
	const production = await import("./git-history-inspection")
	const baseline = observedRow(
		FAMILY,
		CASE_ID,
		await production.runGitHistoryInspection(
			request as never,
			authorityFor(work) as never,
			production.DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			makeRuntime() as never,
		),
	)
	if (baseline !== EXPECTED) {
		process.stdout.write(`NC3a baseline mismatch: installed production produced ${baseline}` + "\n")
		disposeAll()
		process.exit(2)
	}

	const mutantObserved = await withMutableModule(
		"git-history-inspection.ts",
		"nc3a",
		[
			[
				"\tconst settleAuthority = (): boolean => {\n\t\tif (state.authorityLost) return true",
				"\tconst settleAuthority = (): boolean => {\n\t\tif (true) return false // NC3a: receiving stop + identity re-consumption OMITTED.\n\t\tif (state.authorityLost) return true",
			],
		],
		async (mod) => {
			const run = mod.runGitHistoryInspection as (
				a: unknown,
				b: unknown,
				c: unknown,
				d: unknown,
				e: unknown,
			) => Promise<unknown>
			return observedRow(
				FAMILY,
				CASE_ID,
				await run(request, authorityFor(work), mod.DEFAULT_GIT_HISTORY_LIMITS, () => false, makeRuntime()),
			)
		},
	)
	finishControl("NC3a", EXPECTED, mutantObserved)
}

function initRepoAt(dir: string, marker: string): void {
	gitRun(dir, ["init", "-q", "-b", "main", "."])
	gitRun(dir, ["config", "user.email", "inert@example.invalid"])
	gitRun(dir, ["config", "user.name", "inert"])
	fs.writeFileSync(path.join(dir, `${marker}.txt`), `${marker}\n`, "utf8")
	commitAll(dir, marker)
}

main().catch((error) => {
	process.stderr.write(`NC3a FAILED TO RUN: ${String(error)}` + "\n")
	disposeAll()
	process.exit(3)
})
