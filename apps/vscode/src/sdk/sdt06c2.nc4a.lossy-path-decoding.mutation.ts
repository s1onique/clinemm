/**
 * ACT-CLINEMM-SDT-06-C2 — ISOLATED NEGATIVE CONTROL NC4a (lossy path decoding
 * must be rejected).
 *
 * Disposable mutant of `git-history-inspection.ts` in which the STRICT UTF-8
 * decoder is replaced by a permissive (U+FFFD-substituting) decoder.
 * Case: the frozen oracle case `f4-invalid-utf8-pathname` (authentic raw Git
 * bytes for a pathname that is NOT valid UTF-8).
 * PREDICTED MISMATCH: the oracle row is `truncated … rows=0`; the mutant
 * discloses a SUBSTITUTED spelling as a successful row.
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
	initRepo,
	observedRow,
	oracleRow,
	withMutableModule,
} from "./sdt06c2.nc-harness"

const FAMILY = "SDT06C2_F4"
const CASE_ID = "f4-invalid-utf8-pathname"
const EXPECTED = oracleRow(CASE_ID)

function rawEntry(mode: string, type: string, oid: string, rawPath: Buffer): Buffer {
	return Buffer.concat([Buffer.from(`${mode} ${type} ${oid}\t`, "ascii"), rawPath, Buffer.from([0])])
}

async function main(): Promise<void> {
	const root = initRepo("sdt06c2-nc4a-")
	fs.writeFileSync(path.join(root, "a.txt"), "a\n", "utf8")
	const base = commitAll(root, "base")
	const aBlob = gitRun(root, ["rev-parse", "HEAD:a.txt"]).toString("utf8").trim()
	const rawBlob = gitRun(root, ["hash-object", "-w", "--stdin"], Buffer.from("x")).toString("utf8").trim()
	const rawPath = Buffer.concat([Buffer.from("invalid-", "ascii"), Buffer.from([0xff]), Buffer.from(".txt", "ascii")])
	const treeInput = Buffer.concat([
		rawEntry("100644", "blob", aBlob, Buffer.from("a.txt", "ascii")),
		rawEntry("100644", "blob", rawBlob, rawPath),
	])
	const rawTree = gitRun(root, ["mktree", "-z"], treeInput).toString("utf8").trim()
	const rawCommit = gitRun(root, ["commit-tree", rawTree, "-p", base, "-m", "raw"]).toString("utf8").trim()
	gitRun(root, ["update-ref", "refs/heads/main", rawCommit])
	const request = { operationId: CASE_ID, mode: "changes", from: base, to: rawCommit }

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
		process.stdout.write(`NC4a baseline mismatch: installed production produced ${baseline}` + "\n")
		disposeAll()
		process.exit(2)
	}

	const mutantObserved = await withMutableModule(
		"git-history-inspection.ts",
		"nc4a",
		[
			[
				'const STRICT_UTF8_DECODER = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })',
				'const STRICT_UTF8_DECODER = new TextDecoder("utf-8", { fatal: false, ignoreBOM: true }) // NC4a: lossy decode (disposable mutant).',
			],
		],
		async (mod) => {
			const run = mod.runGitHistoryInspection as (a: unknown, b: unknown, c: unknown) => Promise<unknown>
			return observedRow(FAMILY, CASE_ID, await run(request, authorityFor(root), mod.DEFAULT_GIT_HISTORY_LIMITS))
		},
	)
	finishControl("NC4a", EXPECTED, mutantObserved)
}

main().catch((error) => {
	process.stderr.write(`NC4a FAILED TO RUN: ${String(error)}` + "\n")
	disposeAll()
	process.exit(3)
})
