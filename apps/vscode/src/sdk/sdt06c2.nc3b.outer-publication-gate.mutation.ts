/**
 * ACT-CLINEMM-SDT-06-C2 — ISOLATED NEGATIVE CONTROL NC3b (the ACTUAL OUTER
 * publication revalidation is essential).
 *
 * Disposable mutant of `repository-inspection-tool.ts` in which the outer
 * storage-identity re-consumption (the publication gate's `gitStoragePerimeterIntact`
 * check) is OMITTED while the kernel is untouched.
 * Case: the frozen oracle case `f5-publication-storage-swap` (the storage is
 * replaced at the same path exactly at the OUTER publication boundary).
 * PREDICTED MISMATCH: the oracle row is `refused/authority_unavailable`; the
 * mutant publishes the kernel's `complete` result.
 * EXPECTED EXIT: 1. Never touches the installed source. NOT LIVE.
 */

import * as path from "node:path"
import { DEFAULT_GIT_HISTORY_LIMITS } from "./git-history-inspection"
import {
	buildLinear,
	disposeAll,
	finishControl,
	observedRow,
	oracleRow,
	substituteDirectory,
	withMutableModule,
} from "./sdt06c2.nc-harness"

const FAMILY = "SDT06C2_F5"
const CASE_ID = "f5-publication-storage-swap"
const EXPECTED = oracleRow(CASE_ID)

function countedHost(root: string, onPathCall?: (call: number) => void): unknown {
	let pathCalls = 0
	return {
		resolveAuthorityRevision: () => 1,
		resolveAuthority: (decisionEpoch: number) =>
			decisionEpoch !== 1
				? undefined
				: {
						authorizedRoot: root,
						taskId: "sdt06c2-nc3b",
						ownerId: "sdt06c2-nc3b",
						grantEpoch: 1,
						decisionEpoch,
						valid: true,
						resolvePathAuthority: () => {
							pathCalls += 1
							onPathCall?.(pathCalls)
							return true
						},
					},
	}
}

async function main(): Promise<void> {
	const work = buildLinear("sdt06c2-nc3b-", 2)
	const other = buildLinear("sdt06c2-nc3b-other-", 1)
	const request = { operationId: CASE_ID, mode: "commit" }
	const makeHost = (): unknown =>
		countedHost(work.root, (call) => {
			if (call === 2) substituteDirectory(path.join(work.root, ".git"), path.join(other.root, ".git"))
		})

	const production = await import("./repository-inspection-tool")
	const baseline = observedRow(
		FAMILY,
		CASE_ID,
		await production.runInspectGitHistoryToolRequest(
			request as never,
			{} as never,
			makeHost() as never,
			DEFAULT_GIT_HISTORY_LIMITS,
		),
	)
	if (baseline !== EXPECTED) {
		process.stdout.write(`NC3b baseline mismatch: installed production produced ${baseline}` + "\n")
		disposeAll()
		process.exit(2)
	}

	const mutantObserved = await withMutableModule(
		"repository-inspection-tool.ts",
		"nc3b",
		[
			[
				"\t\t!gitHistoryStorageObservationIntact(admittedStorage)",
				"\t\tfalse // NC3b: outer storage-identity re-consumption OMITTED (disposable mutant).",
			],
		],
		async (mod) => {
			const run = mod.runInspectGitHistoryToolRequest as (
				a: unknown,
				b: unknown,
				c: unknown,
				d: unknown,
			) => Promise<unknown>
			return observedRow(FAMILY, CASE_ID, await run(request, {}, makeHost(), mod.DEFAULT_GIT_HISTORY_LIMITS as unknown))
		},
	)
	finishControl("NC3b", EXPECTED, mutantObserved)
}

main().catch((error) => {
	process.stderr.write(`NC3b FAILED TO RUN: ${String(error)}` + "\n")
	disposeAll()
	process.exit(3)
})
