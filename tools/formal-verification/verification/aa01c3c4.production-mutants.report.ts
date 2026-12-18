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

export interface SuiteSchemaResult {
	readonly ok: boolean
	readonly why: string
}

/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C1: reject malformed / placeholder Vitest
 * JSON. A report is schema-valid ONLY when it carries numeric summary counters
 * that are INTERNALLY CONSISTENT with the per-assertion statuses, a non-empty
 * testResults population, no setup/collection failure (a failed file with zero
 * assertions), and only known assertion states. A `{"synthetic":true}` object
 * can therefore never be accepted as a raw report.
 */
export function validateReportSchema(report: VitestReport | null): SuiteSchemaResult {
	if (report === null) return { ok: false, why: "UNREADABLE_REPORT" }
	const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v)
	if (!isNum(report.numTotalTests) || !isNum(report.numFailedTests) || !isNum(report.numPassedTests) || !isNum(report.numPendingTests)) {
		return { ok: false, why: "SCHEMA_COUNTERS_MISSING" }
	}
	if (typeof report.success !== "boolean") return { ok: false, why: "SCHEMA_SUCCESS_MISSING" }
	const files = report.testResults
	if (!Array.isArray(files) || files.length === 0) return { ok: false, why: "SCHEMA_NO_TEST_RESULTS" }
	let total = 0
	let failed = 0
	let passed = 0
	let pending = 0
	for (const f of files) {
		if (typeof f.name !== "string" || f.name.length === 0) return { ok: false, why: "SCHEMA_FILE_NAME" }
		if (f.status !== "passed" && f.status !== "failed") return { ok: false, why: `SCHEMA_FILE_STATUS(${String(f.status)})` }
		if (!Array.isArray(f.assertionResults)) return { ok: false, why: "SCHEMA_ASSERTION_RESULTS" }
		if (f.status === "failed" && f.assertionResults.length === 0) return { ok: false, why: "SETUP_FAILURE" }
		for (const a of f.assertionResults) {
			if (typeof a.title !== "string" || a.title.length === 0) return { ok: false, why: "SCHEMA_ASSERTION_TITLE" }
			if (typeof a.status !== "string") return { ok: false, why: "SCHEMA_ASSERTION_STATUS" }
			total += 1
			if (a.status === "failed") failed += 1
			else if (a.status === "passed") passed += 1
			else if (a.status === "skipped" || a.status === "pending" || a.status === "todo") pending += 1
			else return { ok: false, why: `SCHEMA_ASSERTION_STATE(${a.status})` }
		}
	}
	if (total !== report.numTotalTests) return { ok: false, why: `SCHEMA_TOTAL_MISMATCH(${total}!=${report.numTotalTests})` }
	if (failed !== report.numFailedTests) return { ok: false, why: `SCHEMA_FAILED_MISMATCH(${failed}!=${report.numFailedTests})` }
	if (passed !== report.numPassedTests) return { ok: false, why: `SCHEMA_PASSED_MISMATCH(${passed}!=${report.numPassedTests})` }
	if (pending !== report.numPendingTests) return { ok: false, why: `SCHEMA_PENDING_MISMATCH(${pending}!=${report.numPendingTests})` }
	return { ok: true, why: "OK" }
}

/** The leading case identity token of a Vitest test title (text before " — "). */
export function leadToken(title: string | undefined): string {
	return ((title ?? "").split(" — ")[0] ?? "").trim()
}

/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C1: EXACT designated case identity.
 *
 * A bare `startsWith` can match a DIFFERENT case whose identifier merely shares
 * a prefix (e.g. `R16-2` also matches `R16-20`, `E01-A` matches `E01-A-NEG`).
 * The registered case identity must be a COMPLETE token: the title must equal
 * the prefix or continue with a delimiter (end, whitespace, `:` or a dash
 * separator). A longer identifier continuation (`-NEG`) is NEVER a match.
 */
export function designatedMatches(title: string | undefined, prefix: string): boolean {
	const t = (title ?? "").trim()
	const p = prefix.trim()
	if (t.length === 0 || p.length === 0) return false
	if (!t.startsWith(p)) return false
	const rest = t.slice(p.length)
	if (rest.length === 0) return true
	const c = rest[0]!
	return c === ":" || c === " " || c === "\t" || c === "—" || c === "–"
}

/**
 * True when a report file entry refers to the exact registered suite path, and
 * (when `runId` is supplied) that path resolves inside the isolated producer
 * worktree `.worktrees/aa01c3c4-pm-<runId>/`. Binding the worktree path means a
 * report produced by a DIFFERENT run (or outside the owned worktree) cannot be
 * passed off as this run's raw evidence.
 */
export function suiteFileResolvesUnder(name: string | undefined, suiteRel: string, runId: string | null): boolean {
	const n = (name ?? "").replace(/\\/g, "/")
	const suite = suiteRel.replace(/\\/g, "/")
	if (n.length === 0) return false
	if (!(n === suite || n.endsWith(`/${suite}`))) return false
	if (runId !== null) {
		if (!n.includes(`/.worktrees/aa01c3c4-pm-${runId}/`)) return false
	}
	return true
}

/** True when a report file entry refers to the exact registered suite path. */
export function fileIsSuite(file: VitestFile, suiteRel: string): boolean {
	return suiteFileResolvesUnder(file.name, suiteRel, null)
}

/** All assertion results belonging to the exact registered suite file. */
export function assertionsForSuite(
	report: VitestReport | null,
	suiteRel: string,
	runId: string | null = null,
): VitestAssertion[] {
	const out: VitestAssertion[] = []
	for (const f of report?.testResults ?? []) {
		if (!suiteFileResolvesUnder(f.name, suiteRel, runId)) continue
		for (const a of f.assertionResults ?? []) out.push(a)
	}
	return out
}

/** Assertions whose EXACT case identity equals `prefix` (complete token). */
export function designatedAssertions(
	report: VitestReport | null,
	suiteRel: string,
	prefix: string,
	runId: string | null = null,
): VitestAssertion[] {
	return assertionsForSuite(report, suiteRel, runId).filter((a) => designatedMatches(a.title, prefix))
}

export function countFailed(report: VitestReport | null): number {
	let failed = 0
	for (const f of report?.testResults ?? []) for (const a of f.assertionResults ?? []) if (a.status === "failed") failed += 1
	return failed
}

export function countSkipped(report: VitestReport | null): number {
	let skipped = 0
	for (const f of report?.testResults ?? []) {
		for (const a of f.assertionResults ?? []) {
			if (a.status === "skipped" || a.status === "pending" || a.status === "todo") skipped += 1
		}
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
	runId: string | null = null,
): SuiteGreenResult {
	if (run.timedOut) return { ok: false, why: "TIMEOUT" }
	if (run.signal !== null) return { ok: false, why: `SIGNAL(${run.signal})` }
	if (run.report === null) return { ok: false, why: `UNREADABLE_REPORT(exit=${run.exit})` }
	if (run.exit !== 0) return { ok: false, why: `EXIT(${run.exit})` }
	const schema = validateReportSchema(run.report)
	if (!schema.ok) return { ok: false, why: `REPORT_SCHEMA(${schema.why})` }
	if (countFailed(run.report) !== 0) return { ok: false, why: "FAILED_CASES_PRESENT" }
	if (countSkipped(run.report) !== 0) return { ok: false, why: "SKIPPED_CASES_PRESENT" }
	for (const prefix of requiredPrefixes) {
		const matches = designatedAssertions(run.report, suiteRel, prefix, runId)
		if (matches.length !== 1) return { ok: false, why: `CASE_IDENTITY(${prefix} matched ${matches.length})` }
		if (matches[0]!.status !== "passed") return { ok: false, why: `CASE_STATUS(${prefix}:${String(matches[0]!.status)})` }
	}
	return { ok: true, why: "PASS" }
}

export interface KillSpec {
	readonly suite: string
	readonly designatedCase: string
	readonly expectedTokens: readonly string[]
	/** Optional isolated-worktree run identity the raw report path must resolve under. */
	readonly runId?: string | null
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
	const schema = validateReportSchema(run.report)
	if (!schema.ok) return { killed: false, reason: `REPORT_SCHEMA(${schema.why})` }
	const matches = designatedAssertions(run.report, spec.suite, spec.designatedCase, spec.runId ?? null)
	if (matches.length !== 1) return { killed: false, reason: `CASE_IDENTITY(${spec.designatedCase} matched ${matches.length})` }
	const a = matches[0]!
	if (a.status === "skipped" || a.status === "pending" || a.status === "todo") return { killed: false, reason: "CASE_SKIPPED" }
	if (a.status !== "failed") return { killed: false, reason: `CASE_STATUS(${String(a.status)})` }
	const reason = (a.failureMessages ?? []).join(" ").replace(/\s+/g, " ").trim()
	if (reason.length === 0) return { killed: false, reason: "EMPTY_ASSERTION_REASON" }
	const tokens = spec.expectedTokens.map((t) => t.trim()).filter((t) => t.length > 0)
	if (tokens.length !== spec.expectedTokens.length) return { killed: false, reason: "EMPTY_DISCRIMINATOR_TOKEN" }
	if (tokens.length === 0) return { killed: false, reason: "MISSING_REQUIRED_DISCRIMINATOR_TOKENS" }
	for (const token of tokens) {
		if (!reason.includes(token)) return { killed: false, reason: `MISSING_SEMANTIC_TOKEN(${token})` }
	}
	return { killed: true, reason: reason.slice(0, 240) }
}
