/**
 * ACT-CLINEMM-SDT-06-C2-C1 — ISOLATED NEGATIVE CONTROL NC9 (R2: POST-LOSS
 * FOLLOW-ON ACCEPTANCE — the latch must not revive after a genuinely healthy
 * later observation).
 *
 * Disposable mutant of `git-history-inspection.ts` in which `settleAuthority`
 * does NOT latch permanently: once a loss was observed, the next healthy
 * observation resumes and dispatches again.
 * Case: the successor oracle case `f5-loss-latched-despite-recovery`.
 * PREDICTED MISMATCH: the oracle row is `refused/authority_unavailable …
 * actual=1 reported=0`; the mutant revives, dispatches again and completes.
 * EXPECTED EXIT: 1. Never touches the installed source. NOT LIVE.
 */

import * as fs from "node:fs"
import * as path from "node:path"
import { authorityFor, disposeAll, finishControl, gitRun, tempDir, withMutableModule } from "./sdt06c2.nc-harness"
import { countingRunner, observedRowC2C1, oracleRowC2C1 } from "./sdt06c2c1.nc-harness"

const FAMILY = "SDT06C2C1_F5"
const CASE_ID = "f5-loss-latched-despite-recovery"
const EXPECTED = oracleRowC2C1(CASE_ID)

const LATCh_HOLD = ["\t\tif (intact) return false", '\t\tstep({ kind: "authority_loss" })', "\t\treturn true"].join("\n")

const NO_LATCH = [
	"\t\t// NC9: POST-LOSS FOLLOW-ON ACCEPTANCE — an observed authority loss neither",
	"\t\t// latches nor stops the operation, so later dispatch is accepted after the",
	"\t\t// loss (disposable mutant).",
	"\t\tif (intact) return false",
	"\t\treturn false",
].join("\n")

async function main(): Promise<void> {
	const parent = tempDir("sdt06c2c1-nc9-")
	const work = path.join(parent, "work")
	fs.mkdirSync(work)
	gitRun(work, ["init", "-q", "-b", "main", "."])
	gitRun(work, ["config", "user.email", "inert@example.invalid"])
	gitRun(work, ["config", "user.name", "inert"])
	fs.writeFileSync(path.join(work, "a.txt"), "a\n", "utf8")
	gitRun(work, ["add", "-A"])
	gitRun(work, ["commit", "-q", "-m", "original"])
	const originalGit = path.join(work, ".git")
	const snapshot = path.join(parent, "snapshot-git")
	fs.cpSync(originalGit, snapshot, { recursive: true })
	const hold = path.join(parent, "hold")
	let substituted = false

	async function runCase(mod: Record<string, unknown>): Promise<string> {
		// Reset the disposable fixture for every run.
		fs.rmSync(originalGit, { recursive: true, force: true })
		if (fs.existsSync(hold)) fs.rmSync(hold, { recursive: true, force: true })
		fs.cpSync(snapshot, originalGit, { recursive: true })
		substituted = false
		const runner = countingRunner((count) => {
			if (count === 1 && !substituted) {
				substituted = true
				fs.renameSync(originalGit, hold)
				fs.cpSync(snapshot, originalGit, { recursive: true })
			}
		})
		const run = mod.runGitHistoryInspection as (
			a: unknown,
			b: unknown,
			c: unknown,
			d: unknown,
			e: unknown,
		) => Promise<unknown>
		const result = (await run(
			{ operationId: CASE_ID, mode: "commit" },
			authorityFor(work),
			mod.DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			runner.runtime,
		)) as Parameters<typeof observedRowC2C1>[2]
		// Recovery after the loss: the ORIGINAL admitted storage identity returns.
		fs.rmSync(originalGit, { recursive: true, force: true })
		if (fs.existsSync(hold)) fs.renameSync(hold, originalGit)
		return observedRowC2C1(FAMILY, CASE_ID, result, runner.stats.invocations)
	}

	const production = (await import("./git-history-inspection")) as unknown as Record<string, unknown>
	const baseline = await runCase(production)
	if (baseline !== EXPECTED) {
		process.stdout.write(`NC9 baseline mismatch: installed production produced ${baseline}\n`)
		disposeAll()
		process.exit(2)
	}
	const mutantObserved = await withMutableModule("git-history-inspection.ts", "nc9", [[LATCh_HOLD, NO_LATCH]], async (mod) =>
		runCase(mod),
	)
	finishControl("NC9", EXPECTED, mutantObserved)
}

main().catch((error) => {
	process.stderr.write(`NC9 FAILED TO RUN: ${String(error)}\n`)
	disposeAll()
	process.exit(3)
})
