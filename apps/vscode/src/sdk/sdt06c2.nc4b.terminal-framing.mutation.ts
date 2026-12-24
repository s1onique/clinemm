/**
 * ACT-CLINEMM-SDT-06-C2 — ISOLATED NEGATIVE CONTROL NC4b (incomplete terminal
 * framing must be rejected).
 *
 * Disposable mutant of `git-history-inspection.ts` in which the parser PADS a
 * missing terminal NUL instead of refusing the stream.
 * Case: the frozen oracle case `f4-missing-terminal-nul` (the transport returns
 * the diff-tree byte stream WITHOUT its last NUL).
 * PREDICTED MISMATCH: the oracle row is `truncated … rows=0`; the mutant
 * accepts the shortened frame and discloses rows.
 * EXPECTED EXIT: 1. Never touches the installed source. NOT LIVE.
 */

import * as fs from "node:fs"
import * as path from "node:path"
import {
	authorityFor,
	buildLinear,
	commitAll,
	disposeAll,
	finishControl,
	observedRow,
	oracleRow,
	withMutableModule,
} from "./sdt06c2.nc-harness"

const FAMILY = "SDT06C2_F4"
const CASE_ID = "f4-missing-terminal-nul"
const EXPECTED = oracleRow(CASE_ID)

function truncatedRuntime(): unknown {
	return {
		now: () => Date.now(),
		exec: async (request: unknown) => {
			const production = await import("./git-history-inspection")
			const outcome = await production.DEFAULT_GIT_HISTORY_RUNTIME.exec(request as never)
			const args = (request as { args: readonly string[] }).args
			if (outcome.kind === "exit" && args[0] === "diff-tree") {
				const truncated = outcome.stdout.subarray(0, outcome.stdout.length - 1)
				return { ...outcome, stdout: truncated, stdoutBytes: truncated.length }
			}
			return outcome
		},
	}
}

async function main(): Promise<void> {
	const work = buildLinear("sdt06c2-nc4b-", 1)
	fs.writeFileSync(path.join(work.root, "added.txt"), "added\n", "utf8")
	const head = commitAll(work.root, "second")
	const request = { operationId: CASE_ID, mode: "changes", from: work.first, to: head }

	const production = await import("./git-history-inspection")
	const baseline = observedRow(
		FAMILY,
		CASE_ID,
		await production.runGitHistoryInspection(
			request as never,
			authorityFor(work.root) as never,
			production.DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			truncatedRuntime() as never,
		),
	)
	if (baseline !== EXPECTED) {
		process.stdout.write(`NC4b baseline mismatch: installed production produced ${baseline}` + "\n")
		disposeAll()
		process.exit(2)
	}

	const mutantObserved = await withMutableModule(
		"git-history-inspection.ts",
		"nc4b",
		[
			[
				"export function parseGitNameStatusRecords(stdout: Uint8Array): GitNameStatusRecord[] | undefined {\n\tconst bytes = Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout)",
				"export function parseGitNameStatusRecords(stdout: Uint8Array): GitNameStatusRecord[] | undefined {\n\tconst rawBytes = Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout)\n\t// NC4b: a missing terminal NUL is PADDED instead of refused (disposable mutant).\n\tconst bytes = rawBytes.length === 0 || rawBytes[rawBytes.length - 1] === 0 ? rawBytes : Buffer.concat([rawBytes, Buffer.from([0])])",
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
				await run(request, authorityFor(work.root), mod.DEFAULT_GIT_HISTORY_LIMITS, () => false, truncatedRuntime()),
			)
		},
	)
	finishControl("NC4b", EXPECTED, mutantObserved)
}

main().catch((error) => {
	process.stderr.write(`NC4b FAILED TO RUN: ${String(error)}` + "\n")
	disposeAll()
	process.exit(3)
})
