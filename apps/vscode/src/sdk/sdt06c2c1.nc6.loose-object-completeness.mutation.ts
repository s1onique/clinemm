/**
 * ACT-CLINEMM-SDT-06-C2-C1 — ISOLATED NEGATIVE CONTROL NC6 (R1: complete
 * effective-storage admission must include the individual LOOSE OBJECTS).
 *
 * Disposable mutant of `git-history-inspection.ts` in which the loose-object
 * component enumeration is REMOVED — the enclosing fan-out directory is
 * admitted but its individual loose objects are never observed (the C2 shape).
 * Case: the successor oracle case `f7-loose-object-symlink-refused` (a loose
 * object inside the fan-out directory is a symlink OUTSIDE the root).
 * PREDICTED MISMATCH: the oracle row is `refused/out_of_scope … actual=0`;
 * the mutant never observes the loose object and admits the layout.
 * EXPECTED EXIT: 1. Never touches the installed source. NOT LIVE.
 */

import * as fs from "node:fs"
import * as path from "node:path"
import { authorityFor, disposeAll, finishControl, gitRun, tempDir, withMutableModule } from "./sdt06c2.nc-harness"
import { countingRunner, observedRowC2C1, oracleRowC2C1 } from "./sdt06c2c1.nc-harness"

const FAMILY = "SDT06C2C1_F7"
const CASE_ID = "f7-loose-object-symlink-refused"
const EXPECTED = oracleRowC2C1(CASE_ID)

const LOOSE_ENUMERATION = [
	"\t\t\tconst looseList = readStorageDirectory(child, budget)",
	'\t\t\tif (looseList.kind !== "ok") return undefined',
	"\t\t\tfor (const looseName of looseList.names) {",
	"\t\t\t\tconst looseEntry = path.join(child, looseName)",
	"\t\t\t\tconst looseProbe = probeStorageEntry(looseEntry)",
	'\t\t\t\tif (looseProbe.kind !== "present" || looseProbe.identity.kind !== "file") return undefined',
	"\t\t\t\tif (!bind(looseEntry, looseProbe.identity)) return undefined",
	"\t\t\t}",
].join("\n")

const NO_LOOSE_ENUMERATION = [
	"\t\t\t// NC6: loose-object component enumeration OMITTED — enclosing fan-out",
	"\t\t\t// directory only, so an unadmitted loose-object component is missed",
	"\t\t\t// (disposable mutant of ACT-CLINEMM-SDT-06-C2-C1).",
	'\t\t\tif (childProbe.identity.kind !== "dir") return undefined',
].join("\n")

async function main(): Promise<void> {
	const parent = tempDir("sdt06c2c1-nc6-")
	const work = path.join(parent, "work")
	fs.mkdirSync(work)
	gitRun(work, ["init", "-q", "-b", "main", "."])
	gitRun(work, ["config", "user.email", "inert@example.invalid"])
	gitRun(work, ["config", "user.name", "inert"])
	fs.writeFileSync(path.join(work, "a.txt"), "a\n", "utf8")
	gitRun(work, ["add", "-A"])
	gitRun(work, ["commit", "-q", "-m", "loose"])
	const head = gitRun(work, ["rev-parse", "HEAD"]).toString("utf8").trim()
	const fanOut = path.join(work, ".git", "objects", head.slice(0, 2))
	const loosePath = path.join(fanOut, head.slice(2))
	const external = path.join(parent, "external-object")
	fs.renameSync(loosePath, external)
	fs.symlinkSync(external, loosePath, "file")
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
		process.stdout.write(`NC6 baseline mismatch: installed production produced ${baseline}\n`)
		disposeAll()
		process.exit(2)
	}

	const mutantObserved = await withMutableModule(
		"git-history-inspection.ts",
		"nc6",
		[[LOOSE_ENUMERATION, NO_LOOSE_ENUMERATION]],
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
	finishControl("NC6", EXPECTED, mutantObserved)
}

main().catch((error) => {
	process.stderr.write(`NC6 FAILED TO RUN: ${String(error)}\n`)
	disposeAll()
	process.exit(3)
})
