// ACT-CLINEMM-VTK-TOCA-01-C5 — ANSI-INVARIANT VITEST OUTPUT ADMISSION.
//
// P0 (reproduced): Vitest may colorize its verbose output (for example when an
// inherited FORCE_COLOR is present), which hid the `✓` file lines and the
// `Test Files ... passed (...)` / `Tests ... passed (...)` summaries from the
// incumbent regexes — 39 admission failures despite Vitest EXIT=0.
//
// TWO independent protections:
//   1. The child Vitest process is launched with colors EXPLICITLY disabled,
//      and any inherited FORCE_COLOR is removed so it cannot re-enable them.
//   2. EVERY parser reads a LOCAL normalized view produced ONCE by Node's
//      `util.stripVTControlCharacters`. The raw stream is never mutated and is
//      retained verbatim for diagnostics / the gate log.
import { stripVTControlCharacters } from "node:util"
import { statusFailures, type RunResult } from "./vtk_toca.comparator"

export interface VitestBridgeExpectation {
	readonly id?: string
	readonly file: string
	readonly tests: number
}

/**
 * Child environment that explicitly disables color and prevents an inherited
 * FORCE_COLOR (or CLICOLOR_FORCE) from overriding the disable.
 */
export function colorDisabledVitestEnvironment(base: NodeJS.ProcessEnv = process.env): Record<string, string> {
	const env: Record<string, string> = {}
	for (const [key, value] of Object.entries(base)) {
		if (value !== undefined) env[key] = value
	}
	// Inherited force-color switches would re-enable ANSI output in the child;
	// remove them so they cannot override the disable below.
	delete env.FORCE_COLOR
	delete env.CLICOLOR_FORCE
	// Explicit disable signals honored by Node, kleur and common CLI tooling.
	env.NO_COLOR = "1"
	env.NODE_DISABLE_COLORS = "1"
	env.CLICOLOR = "0"
	env.TERM = "dumb"
	return env
}

/** The LOCAL parser view: ANSI control sequences removed, raw input untouched. */
export function normalizeVitestOutput(raw: string): string {
	return stripVTControlCharacters(raw)
}

export interface VitestOutputAdmission {
	/** Normalized view the regexes consumed (never the raw stream). */
	readonly parserView: string
	readonly passedByFile: ReadonlyMap<string, number>
	readonly failedFiles: readonly string[]
	readonly filesPassed: number | null
	readonly filesTotal: number | null
	readonly testsPassed: number | null
	readonly testsTotal: number | null
	readonly failures: readonly string[]
}

/**
 * Admission of one Vitest verbose stream against the exact bridge roster.
 * The parser reads ONLY the ANSI-normalized view; the raw string is preserved
 * untouched by the caller.
 */
export function admitVitestOutput(
	raw: string,
	bridges: readonly VitestBridgeExpectation[],
): VitestOutputAdmission {
	const parserView = normalizeVitestOutput(raw)
	const failures: string[] = []
	const passedByFile = new Map<string, number>()
	const failedFiles: string[] = []
	for (const line of parserView.split(/\r?\n/)) {
		const ok = /✓\s+(\S+\.test\.ts)\s+\((\d+)\s+tests?\)/.exec(line)
		if (ok) {
			const file = ok[1]!
			const tests = Number(ok[2])
			if (passedByFile.has(file)) failures.push(`VITEST: duplicate file result ${file}`)
			passedByFile.set(file, tests)
		}
		if (/(?:×|✗|FAIL)\s+\S+\.test\.ts/.test(line)) {
			failedFiles.push(line.trim())
		}
	}
	for (const b of bridges) {
		const passed = passedByFile.get(b.file)
		if (passed === undefined) failures.push(`VITEST: bridge file missing from passing roster: ${b.file}`)
		else if (passed !== b.tests) failures.push(`VITEST: ${b.file} passed ${passed} tests != expected ${b.tests}`)
	}
	for (const file of passedByFile.keys()) {
		if (!bridges.some((b) => b.file === file)) failures.push(`VITEST: unexpected passing bridge file ${file}`)
	}
	if (failedFiles.length > 0) failures.push(`VITEST: failed file result present: ${failedFiles.join(" | ")}`)
	const filesSummary = /Test Files\s+(\d+)\s+passed\s+\((\d+)\)/.exec(parserView)
	const testsSummary = /Tests\s+(\d+)\s+passed\s+\((\d+)\)/.exec(parserView)
	const filesPassed = filesSummary ? Number(filesSummary[1]) : null
	const filesTotal = filesSummary ? Number(filesSummary[2]) : null
	const testsPassed = testsSummary ? Number(testsSummary[1]) : null
	const testsTotal = testsSummary ? Number(testsSummary[2]) : null
	const expectedFiles = bridges.length
	const expectedTests = bridges.reduce((n, b) => n + b.tests, 0)
	if (filesPassed === null || filesTotal === null) failures.push("VITEST: test file summary line missing")
	else {
		if (filesPassed !== filesTotal) failures.push(`VITEST: skipped/failing files (${filesPassed}/${filesTotal})`)
		if (filesPassed !== expectedFiles) failures.push(`VITEST: passed file count ${filesPassed} != expected ${expectedFiles}`)
	}
	if (testsPassed === null || testsTotal === null) failures.push("VITEST: test summary line missing")
	else {
		if (testsPassed !== testsTotal) failures.push(`VITEST: skipped/failing tests (${testsPassed}/${testsTotal})`)
		if (testsPassed !== expectedTests) failures.push(`VITEST: passed test count ${testsPassed} != expected ${expectedTests}`)
	}
	if (/Test Files[^\n]*\(\d+\)[^\n]*skipped|Tests[^\n]*skipped/.test(parserView)) {
		failures.push("VITEST: skipped tests reported")
	}
	return { parserView, passedByFile, failedFiles, filesPassed, filesTotal, testsPassed, testsTotal, failures }
}

export interface VitestRunAdmission extends VitestOutputAdmission {
	readonly failures: readonly string[]
}

/**
 * Full run admission: subprocess status (spawn error / signal / nonzero exit)
 * PLUS the ANSI-normalized output admission. A child PASS-looking stream cannot
 * override a failed exit, and colored/corrupted output is still rejected.
 */
export function admitVitestRun(
	res: RunResult,
	bridges: readonly VitestBridgeExpectation[],
): VitestRunAdmission {
	const output = admitVitestOutput(res.out, bridges)
	return {
		...output,
		failures: [...statusFailures("VITEST", res), ...output.failures],
	}
}
