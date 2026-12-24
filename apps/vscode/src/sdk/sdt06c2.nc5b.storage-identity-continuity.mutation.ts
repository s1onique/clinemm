/**
 * ACT-CLINEMM-SDT-06-C2 — ISOLATED NEGATIVE CONTROL NC5b (original filesystem
 * storage identity continuity must be distinguished from path equality).
 *
 * Disposable mutant of `git-history-inspection.ts` in which the filesystem
 * identity comparison (`dev`/`ino`/kind) is OMITTED from
 * `gitStoragePerimeterIntact`, leaving canonical PATHNAME equality only.
 * Case: the frozen oracle case `f5-equal-path-substituted-storage` (the storage
 * object is replaced at the SAME canonical path between native invocations).
 * PREDICTED MISMATCH: the oracle row is `refused/authority_unavailable … rows=0`;
 * the mutant adopts the substituted storage and reports `complete`.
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

function swapRuntime(work: string, other: string): unknown {
	let calls = 0
	return {
		now: () => Date.now(),
		exec: async (request: unknown) => {
			const production = await import("./git-history-inspection")
			const outcome = await production.DEFAULT_GIT_HISTORY_RUNTIME.exec(request as never)
			calls += 1
			if (calls === 1) substituteDirectory(path.join(work, ".git"), path.join(other, ".git"))
			return outcome
		},
	}
}

async function main(): Promise<void> {
	const parent = tempDir("sdt06c2-nc5b-")
	const work = path.join(parent, "work")
	const other = path.join(parent, "other")
	for (const [dir, marker] of [
		[work, "original"],
		[other, "substituted"],
	] as const) {
		fs.mkdirSync(dir)
		gitRun(dir, ["init", "-q", "-b", "main", "."])
		gitRun(dir, ["config", "user.email", "inert@example.invalid"])
		gitRun(dir, ["config", "user.name", "inert"])
		fs.writeFileSync(path.join(dir, `${marker}.txt`), `${marker}\n`, "utf8")
		commitAll(dir, marker)
	}
	const request = { operationId: CASE_ID, mode: "commit" }

	const production = await import("./git-history-inspection")
	const baseline = observedRow(
		FAMILY,
		CASE_ID,
		await production.runGitHistoryInspection(
			request as never,
			authorityFor(work) as never,
			production.DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			swapRuntime(work, other) as never,
		),
	)
	if (baseline !== EXPECTED) {
		process.stdout.write(`NC5b baseline mismatch: installed production produced ${baseline}` + "\n")
		disposeAll()
		process.exit(2)
	}

	const mutantObserved = await withMutableModule(
		"git-history-inspection.ts",
		"nc5b",
		[
			[
				"\t\tif (original.identity.kind !== observed.identity.kind) return false\n\t\tif (original.identity.dev !== observed.identity.dev) return false\n\t\tif (original.identity.ino !== observed.identity.ino) return false",
				"\t\t// NC5b: filesystem storage identity comparison OMITTED — pathname equality only (disposable mutant).",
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
				await run(request, authorityFor(work), mod.DEFAULT_GIT_HISTORY_LIMITS, () => false, swapRuntime(work, other)),
			)
		},
	)
	finishControl("NC5b", EXPECTED, mutantObserved)
}

main().catch((error) => {
	process.stderr.write(`NC5b FAILED TO RUN: ${String(error)}` + "\n")
	disposeAll()
	process.exit(3)
})
