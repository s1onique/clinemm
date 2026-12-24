/**
 * ACT-CLINEMM-SDT-06-C2-C1 — ISOLATED NEGATIVE CONTROL NC7 (R4: the 1,024-entry
 * storage-inspection cap must be a GENUINE bound that REFUSES overflow, not an
 * unbounded enumeration whose result is truncated).
 *
 * Disposable mutant of `git-history-inspection.ts` in which the bounded
 * observation TRUNCATES at the cap and accepts the truncated listing instead of
 * refusing it.
 * Case: the successor oracle case `f7-bounded-one-over` (1,025 entries in one
 * storage directory — one beyond the cap).
 * PREDICTED MISMATCH: the oracle row is `refused/out_of_scope … actual=0`; the
 * mutant admits the over-cap layout.
 * EXPECTED EXIT: 1. Never touches the installed source. NOT LIVE.
 */

import * as fs from "node:fs"
import * as path from "node:path"
import { authorityFor, disposeAll, finishControl, gitRun, tempDir, withMutableModule } from "./sdt06c2.nc-harness"
import { countingRunner, observedRowC2C1, oracleRowC2C1 } from "./sdt06c2c1.nc-harness"

const FAMILY = "SDT06C2C1_F7"
const CASE_ID = "f7-bounded-one-over"
const EXPECTED = oracleRowC2C1(CASE_ID)

const OVERFLOW_REFUSAL = '\t\t\tif (names.length >= GIT_STORAGE_ENTRY_CAP) return { kind: "overflow" }'
const TRUNCATING_ACCEPT =
	'\t\t\t// NC7: over-cap listing TRUNCATED and accepted instead of refused (disposable mutant).\n\t\t\tif (names.length >= GIT_STORAGE_ENTRY_CAP) return { kind: "ok", names }'

async function main(): Promise<void> {
	const parent = tempDir("sdt06c2c1-nc7-")
	const work = path.join(parent, "work")
	fs.mkdirSync(work)
	gitRun(work, ["init", "-q", "-b", "main", "."])
	gitRun(work, ["config", "user.email", "inert@example.invalid"])
	gitRun(work, ["config", "user.name", "inert"])
	fs.writeFileSync(path.join(work, "a.txt"), "a\n", "utf8")
	gitRun(work, ["add", "-A"])
	gitRun(work, ["commit", "-q", "-m", "base"])
	const infoDir = path.join(work, ".git", "objects", "info")
	fs.mkdirSync(infoDir, { recursive: true })
	for (let index = 0; index < 1025; index += 1) {
		fs.writeFileSync(path.join(infoDir, `e-${String(index).padStart(5, "0")}`), "", "utf8")
	}
	const request = { operationId: CASE_ID, mode: "commit" }

	const production = await import("./git-history-inspection")
	const baselineRunner = countingRunner()
	const baseline = observedRowC2C1(
		FAMILY,
		CASE_ID,
		await production.runGitHistoryInspection(
			request as never,
			authorityFor(work) as never,
			production.DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			baselineRunner.runtime as never,
		),
		baselineRunner.stats.invocations,
	)
	if (baseline !== EXPECTED) {
		process.stdout.write(`NC7 baseline mismatch: installed production produced ${baseline}\n`)
		disposeAll()
		process.exit(2)
	}

	const mutantObserved = await withMutableModule(
		"git-history-inspection.ts",
		"nc7",
		[[OVERFLOW_REFUSAL, TRUNCATING_ACCEPT]],
		async (mod) => {
			const run = mod.runGitHistoryInspection as (
				a: unknown,
				b: unknown,
				c: unknown,
				d: unknown,
				e: unknown,
			) => Promise<unknown>
			const runner = countingRunner()
			const result = (await run(
				request,
				authorityFor(work),
				mod.DEFAULT_GIT_HISTORY_LIMITS,
				() => false,
				runner.runtime,
			)) as Parameters<typeof observedRowC2C1>[2]
			return observedRowC2C1(FAMILY, CASE_ID, result, runner.stats.invocations)
		},
	)
	finishControl("NC7", EXPECTED, mutantObserved)
}

main().catch((error) => {
	process.stderr.write(`NC7 FAILED TO RUN: ${String(error)}\n`)
	disposeAll()
	process.exit(3)
})
