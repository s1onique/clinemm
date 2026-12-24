/**
 * ACT-CLINEMM-SDT-06-C2-C1-BOUNDED-STORAGE-AND-CORRESPONDENCE-CLOSURE-01
 *
 * Shared helpers for the ISOLATED SEMANTIC NEGATIVE CONTROLS of this ACT
 * (NC6 R1, NC7 R4, NC8 R2). Reuses the incumbent C2 harness transport
 * (`sdt06c2.nc-harness.ts`) — no new framework — and adds the successor oracle
 * reader plus the corrected `actual=` / `reported=` row builder.
 *
 * NOT production code and NOT a test: `*.mutation.ts` files are excluded from
 * the default suite and are run explicitly.
 */
import * as fs from "node:fs"
import * as path from "node:path"
import { DEFAULT_GIT_HISTORY_RUNTIME, type GitHistoryResult, type GitHistoryRuntime } from "./git-history-inspection"

export const ORACLE_FILE_C2C1 = path.join(__dirname, "__tests__", "fixtures", "sdt06c2c1.oracle-rows.txt")

export function oracleRowC2C1(caseId: string): string {
	const lines = fs
		.readFileSync(ORACLE_FILE_C2C1, "utf8")
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line.length > 0)
	for (const line of lines) {
		if (line.split("|")[1] === caseId) return line
	}
	throw new Error(`NC: successor oracle row not found for case ${caseId}`)
}

export interface CountingRunner {
	readonly runtime: GitHistoryRuntime
	readonly stats: { invocations: number }
}

/** Counting runtime delegate — INDEPENDENT observation of actual dispatch. */
export function countingRunner(onInvocation?: (count: number) => void): CountingRunner {
	const stats = { invocations: 0 }
	const runtime: GitHistoryRuntime = {
		now: () => Date.now(),
		exec: async (request) => {
			stats.invocations += 1
			const outcome = await DEFAULT_GIT_HISTORY_RUNTIME.exec(request)
			onInvocation?.(stats.invocations)
			return outcome
		},
	}
	return { runtime, stats }
}

/** Build the successor observed row from the ACTUAL result + actual invocation count. */
export function observedRowC2C1(family: string, id: string, result: GitHistoryResult, actualInvocations: number): string {
	const head = result.capturedHead === undefined ? "no" : "yes"
	const complete = result.scopeComplete ? "yes" : "no"
	return `${family}|${id}|status=${result.status}|reason=${result.reason ?? "none"}|rows=${result.rowCount}|head=${head}|complete=${complete}|actual=${actualInvocations}|reported=${result.invocationCount}`
}
