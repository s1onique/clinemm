/**
 * ACT-CLINEMM-SDT-06-C2-C1 — ISOLATED NEGATIVE CONTROL NC8 (R2: the C2
 * conflation — deriving the ACTUAL dispatch observation from the
 * model-visible counter that is SUPPRESSED on authority loss).
 *
 * Controlled observation input only: the SAME real production result is measured
 * the C2 way (`actual := reported counter`). No production weakening and no
 * unauthorized I/O.
 * Case: the successor oracle case `f5-equal-path-substituted-storage`
 * (actual runner invocations = 1, returned counter = 0).
 * PREDICTED MISMATCH: the oracle row is `… actual=1 reported=0`; the conflated
 * observation reports `actual=0`.
 * EXPECTED EXIT: 1.
 */

import * as fs from "node:fs"
import * as path from "node:path"
import { authorityFor, disposeAll, finishControl, gitRun, tempDir } from "./sdt06c2.nc-harness"
import { countingRunner, observedRowC2C1, oracleRowC2C1 } from "./sdt06c2c1.nc-harness"

const FAMILY = "SDT06C2C1_F5"
const CASE_ID = "f5-equal-path-substituted-storage"
const EXPECTED = oracleRowC2C1(CASE_ID)

function substituteDirectory(target: string, replacement: string): void {
	fs.rmSync(target, { recursive: true, force: true })
	fs.cpSync(replacement, target, { recursive: true })
}

async function main(): Promise<void> {
	const parent = tempDir("sdt06c2c1-nc8-")
	const work = path.join(parent, "work")
	fs.mkdirSync(work)
	gitRun(work, ["init", "-q", "-b", "main", "."])
	gitRun(work, ["config", "user.email", "inert@example.invalid"])
	gitRun(work, ["config", "user.name", "inert"])
	fs.writeFileSync(path.join(work, "a.txt"), "a\n", "utf8")
	gitRun(work, ["add", "-A"])
	gitRun(work, ["commit", "-q", "-m", "original"])
	const other = path.join(parent, "other")
	fs.mkdirSync(other)
	gitRun(other, ["init", "-q", "-b", "main", "."])
	gitRun(other, ["config", "user.email", "inert@example.invalid"])
	gitRun(other, ["config", "user.name", "inert"])
	fs.writeFileSync(path.join(other, "z.txt"), "z\n", "utf8")
	gitRun(other, ["add", "-A"])
	gitRun(other, ["commit", "-q", "-m", "substituted"])
	const request = { operationId: CASE_ID, mode: "commit" }

	const production = await import("./git-history-inspection")
	const runner = countingRunner((count) => {
		if (count === 1) substituteDirectory(path.join(work, ".git"), path.join(other, ".git"))
	})
	const result = await production.runGitHistoryInspection(
		request as never,
		authorityFor(work) as never,
		production.DEFAULT_GIT_HISTORY_LIMITS,
		() => false,
		runner.runtime as never,
	)
	const actual = runner.stats.invocations
	const reported = (result as { invocationCount: number }).invocationCount
	// The independent observation must reproduce the frozen oracle row.
	const baseline = observedRowC2C1(FAMILY, CASE_ID, result as never, actual)
	if (baseline !== EXPECTED) {
		process.stdout.write(`NC8 baseline mismatch: installed production produced ${baseline}\n`)
		disposeAll()
		process.exit(2)
	}
	// NC8 — the C2 conflation: `actual` is derived from the suppressed counter.
	const conflated = observedRowC2C1(FAMILY, CASE_ID, result as never, reported)
	finishControl("NC8", EXPECTED, conflated)
}

main().catch((error) => {
	process.stderr.write(`NC8 FAILED TO RUN: ${String(error)}\n`)
	disposeAll()
	process.exit(3)
})
