/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2 — SHARED VITEST REPORT INTERPRETER.
 *
 * The isolated production-mutation producer and the canonical gate MUST agree
 * on how a raw Vitest JSON report is interpreted. A kill is NEVER inferred from
 * a generic non-zero exit or a hand-written detail row: the raw report is
 * parsed, the EXACT designated case identity is located, its status and failure
 * reason are read, and every registered semantic discriminator token must be
 * present. The gate re-derives these facts independently from the raw report
 * bytes and compares them against the detail/receipt.
 *
 * This module is pure (no process/env/path side effects).
 */

export interface VitestAssertion {
	readonly title?: string
	readonly fullName?: string
	readonly status?: string
	readonly failureMessages?: readonly string[]
}

export interface VitestFile {
	readonly name?: string
	readonly status?: string
	readonly message?: string
	readonly assertionResults?: readonly VitestAssertion[]
}

export interface VitestReport {
	readonly numTotalTests?: number
	readonly numFailedTests?: number
	readonly numPassedTests?: number
	readonly numPendingTests?: number
	readonly success?: boolean
	readonly testResults?: readonly VitestFile[]
}

/** Parse raw Vitest JSON bytes; returns null for empty/unreadable/non-object input. */
export function parseVitestReport(bytes: Buffer | string): VitestReport | null {
	const text = typeof bytes === "string" ? bytes : bytes.toString("utf8")
	if (text.trim().length === 0) return null
	let parsed: unknown
	try {
		parsed = JSON.parse(text)
	} catch {
		return null
	}
	if (typeof parsed !== "object" || parsed === null) return null
	const report = parsed as VitestReport
	if (!Array.isArray(report.testResults)) return null
	return report
}

/** The leading case identity token of a Vitest test title (text before " — "). */
export function leadToken(title: string | undefined): string {
	return ((title ?? "").split(" — ")[0] ?? "").trim()
}

/** True when a report file entry refers to the exact registered suite path. */
export function fileIsSuite(file: VitestFile, suiteRel: string): boolean {
	const name = (file.name ?? "").replace(/\\/g, "/")
	const suite = suiteRel.replace(/\\/g, "/")
	return name === suite || name.endsWith(`/${suite}`)
}

/** All assertion results belonging to the exact registered suite file. */
export function assertionsForSuite(report: VitestReport | null, suiteRel: string): VitestAssertion[] {
	const out: VitestAssertion[] = []
	for (const f of report?.testResults ?? []) {
		if (!fileIsSuite(f, suiteRel)) continue
		for (const a of f.assertionResults ?? []) out.push(a)
	}
	return out
}

/** Assertions whose leading case identity starts with `prefix`. */
export function designatedAssertions(
	report: VitestReport | null,
	suiteRel: string,
	prefix: string,
): VitestAssertion[] {
	return assertionsForSuite(report, suiteRel).filter((a) => leadToken(a.title).startsWith(prefix))
}

export function countFailed(report: VitestReport | null): number {
	let failed = 0
	for (const f of report?.testResults ?? []) for (const a of f.assertionResults ?? []) if (a.status === "failed") failed += 1
	return failed
}

export function countSkipped(report: VitestReport | null): number {
	let skipped = 0
	for (const f of report?.testResults ?? []) {
		for (const a of f.assertionResults ?? []) if (a.status === "skipped" || a.status === "pending") skipped += 1
	}
	return skipped
}

export interface SuiteRunOutcome {
	readonly exit: number
	readonly signal: string | null
	readonly timedOut: boolean
	readonly report: VitestReport | null
}

export interface SuiteGreenResult {
	readonly ok: boolean
	readonly why: string
}

/**
 * A baseline/restoration suite is green ONLY when: no timeout, no signal,
 * exit 0, readable report, ZERO failed and ZERO skipped assertions, and EVERY
 * required designated prefix (all variants sharing the suite) is present
 * EXACTLY ONCE with status `passed`.
 */
export function suiteGreen(
	run: SuiteRunOutcome,
	suiteRel: string,
	requiredPrefixes: readonly string[],
): SuiteGreenResult {
	if (run.timedOut) return { ok: false, why: "TIMEOUT" }
	if (run.signal !== null) return { ok: false, why: `SIGNAL(${run.signal})` }
	if (run.report === null) return { ok: false, why: `UNREADABLE_REPORT(exit=${run.exit})` }
	if (run.exit !== 0) return { ok: false, why: `EXIT(${run.exit})` }
	if (countFailed(run.report) !== 0) return { ok: false, why: "FAILED_CASES_PRESENT" }
	if (countSkipped(run.report) !== 0) return { ok: false, why: "SKIPPED_CASES_PRESENT" }
	for (const prefix of requiredPrefixes) {
		const matches = designatedAssertions(run.report, suiteRel, prefix)
		if (matches.length !== 1) return { ok: false, why: `CASE_IDENTITY(${prefix} matched ${matches.length})` }
		if (matches[0]!.status !== "passed") return { ok: false, why: `CASE_STATUS(${prefix}:${String(matches[0]!.status)})` }
	}
	return { ok: true, why: "PASS" }
}

export interface KillSpec {
	readonly suite: string
	readonly designatedCase: string
	readonly expectedTokens: readonly string[]
}

export interface KillResult {
	readonly killed: boolean
	readonly reason: string
}

/**
 * A mutant kill is accepted ONLY when: no timeout, no signal, readable report,
 * exit 1 (Vitest semantic test-assertion failure, not compile/setup, not 0),
 * the EXACT designated case is present EXACTLY ONCE with status `failed`
 * (never `skipped`), the failure reason is non-empty and contains EVERY
 * registered semantic discriminator token. Neighboring cases may legitimately
 * fail; we do NOT demand a single failure.
 */
export function classifyKill(run: SuiteRunOutcome, spec: KillSpec): KillResult {
	if (run.timedOut) return { killed: false, reason: "TIMEOUT" }
	if (run.signal !== null) return { killed: false, reason: `SIGNAL(${run.signal})` }
	if (run.report === null) return { killed: false, reason: `UNREADABLE_REPORT(exit=${run.exit})` }
	if (run.exit !== 1) return { killed: false, reason: `EXIT(${run.exit})_NOT_SEMANTIC_TEST_FAILURE` }
	const matches = designatedAssertions(run.report, spec.suite, spec.designatedCase)
	if (matches.length !== 1) return { killed: false, reason: `CASE_IDENTITY(${spec.designatedCase} matched ${matches.length})` }
	const a = matches[0]!
	if (a.status === "skipped" || a.status === "pending") return { killed: false, reason: "CASE_SKIPPED" }
	if (a.status !== "failed") return { killed: false, reason: `CASE_STATUS(${String(a.status)})` }
	const reason = (a.failureMessages ?? []).join(" ").replace(/\s+/g, " ").trim()
	if (reason.length === 0) return { killed: false, reason: "EMPTY_ASSERTION_REASON" }
	if (spec.expectedTokens.length === 0) return { killed: false, reason: "MISSING_REQUIRED_DISCRIMINATOR_TOKENS" }
	for (const token of spec.expectedTokens) {
		if (!reason.includes(token)) return { killed: false, reason: `MISSING_SEMANTIC_TOKEN(${token})` }
	}
	return { killed: true, reason: reason.slice(0, 240) }
}
