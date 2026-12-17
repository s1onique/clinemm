// ACT-CLINEMM-VTK-RID-C4-C2 — SEAM BRIDGE EVALUATION (ANSI-INVARIANT PARSING).
//
// The canonical correspondence gate executes the three incumbent production-seam
// suites (CP06/CP09 codec-host-runtime, CP07 retention-compaction, CP09
// observer-attempt identity) and decides each one from the child's exit status
// AND the vitest summary counts.
//
// This module is the ONE place that evaluates a seam suite from its raw
// subprocess result. The summary regexes run over a control-character-free
// local view of the merged stream so terminal presentation (colorization) can
// never change the verdict; the raw `out`/streams are left untouched.

import { stripVTControlCharacters } from "node:util"

/** The raw observation of one seam-suite child process. */
export interface SeamBridgeRun {
	readonly status: number | null
	readonly signal: string | null
	readonly error: string | null
	/** Merged stream — the EXACT text the incumbent predicate consumes. */
	readonly out: string
	readonly stdout: string
	readonly stderr: string
}

/** The structured evaluation of one seam suite. */
export interface SeamBridgeResult {
	readonly id: string
	readonly ok: boolean
	readonly status: number | null
	readonly signal: string | null
	readonly error: string | null
	readonly expected: {
		readonly filesPassed: number | null
		readonly filesTotal: number | null
		readonly testsPassed: number | null
		readonly testsTotal: number | null
	}
	readonly regex: { readonly files: boolean; readonly tests: boolean }
	readonly predicate: {
		readonly statusZero: boolean
		readonly filesComplete: boolean
		readonly testsComplete: boolean
	}
	readonly summary: string
	/** The exact failure entry the receipt records (null when ok). */
	readonly failure: string | null
}

/**
 * Evaluate one seam suite. The acceptance predicate is IDENTICAL to the
 * incumbent inline one: exit status 0, both vitest summary regexes matched,
 * and passed == total for files AND tests.
 */
export function evaluateSeamBridge(id: string, res: SeamBridgeRun): SeamBridgeResult {
	// ACT-CLINEMM-VTK-RID-C4-C2 — ANSI-INVARIANT SUMMARY PARSING.
	// Vitest may colorize its summary (e.g. `\u001b[1m\u001b[32m5 passed\u001b[39m`),
	// which the incumbent regexes cannot see. Normalize a LOCAL parser view of
	// the merged stream ONCE (Node util.stripVTControlCharacters) so presentation
	// no longer changes the verdict. The raw `res.out` (and streams) are retained
	// untouched for diagnostics; only this local view drives the two regexes.
	const parserView = stripVTControlCharacters(res.out)
	const filesMatch = /Test Files\s+(\d+)\s+passed\s+\((\d+)\)/.exec(parserView)
	const testsMatch = /Tests\s+(\d+)\s+passed\s+\((\d+)\)/.exec(parserView)
	const statusZero = res.status === 0
	const filesComplete = filesMatch !== null && filesMatch[1] === filesMatch[2]
	const testsComplete = testsMatch !== null && testsMatch[1] === testsMatch[2]
	const ok = statusZero && filesComplete && testsComplete
	const summary = `${id}=exit:${res.status},files:${filesMatch?.[1] ?? "?"}/${filesMatch?.[2] ?? "?"},tests:${testsMatch?.[1] ?? "?"}/${testsMatch?.[2] ?? "?"}`
	const failure = ok ? null : `SEAM BRIDGE ${id}: ${summary} tail=${res.out.trim().slice(-300)}`
	return {
		id,
		ok,
		status: res.status,
		signal: res.signal,
		error: res.error,
		expected: {
			filesPassed: filesMatch ? Number(filesMatch[1]) : null,
			filesTotal: filesMatch ? Number(filesMatch[2]) : null,
			testsPassed: testsMatch ? Number(testsMatch[1]) : null,
			testsTotal: testsMatch ? Number(testsMatch[2]) : null,
		},
		regex: { files: filesMatch !== null, tests: testsMatch !== null },
		predicate: { statusZero, filesComplete, testsComplete },
		summary,
		failure,
	}
}

