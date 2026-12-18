// ACT-CLINEMM-VTK-09-C1-PUBLICATION-FENCING-CANONICAL-QUALIFICATION-01
// PRODUCTION-MUTATION PRODUCER (real source injection into the production
// authority, exact read-back, mutation kill by the real witness suite, and exact
// source restoration verified byte-for-byte).
//
// ACT-CLINEMM-VTK-09-C2-C1-QUALIFICATION-INTEGRITY-CLOSURE-01 (I02): the mutant
// roster is now read from the ONE declarative registry in `gate/kernels.ts`
// (`VTK09_PRODUCTION_MUTANT_SPECS`) instead of a second, drifting table here, and
// a kill is NEVER inferred from a non-zero exit. `classifyProductionRun` requires
// an authentic semantic failure: a NORMAL non-zero process exit (not a spawn
// failure, not a signal, not a timeout), a readable report, the DESIGNATED case
// present EXACTLY ONCE in its registered suite with explicit `failed` status and
// an assertion reason. Skipped/pending/todo/unknown status, an ambiguous or
// missing case, an infrastructure exception and an unreadable report are all
// NOT_KILLED (INFRASTRUCTURE_FAILURE / NOT_EXECUTED), never a kill.
//
// Usage: VTK09_EVIDENCE_OUT=<fresh dir> bun tools/formal-verification/verification/vtk09c1.production-mutants.ts
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { VTK09_MODEL, VTK09_MODEL_SHA, VTK09_PRODUCTION_MUTANT_IDS, VTK09_PRODUCTION_MUTANT_SPECS, VTK09_WITNESS_SUITES } from "../gate/kernels"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const APPS = join(REPO, "apps/vscode")
const GATE = "tools/formal-verification/verification/vtk09c1.production-mutants.ts"
const sha256 = (v: string | Buffer): string => createHash("sha256").update(v).digest("hex")
const SUITE = VTK09_WITNESS_SUITES[0]!.suite
const ALL_SUITES: readonly string[] = VTK09_WITNESS_SUITES.map((s) => s.suite)
/** Registered witness case identities of the execution-owned suites. */
const REQUIRED_CASES: readonly string[] = VTK09_WITNESS_SUITES.flatMap((s) => s.requiredCaseIds)
/** The semantic test-failure exit of the real runner (vitest exits 1 on failure). */
const SEMANTIC_FAILURE_EXIT = 1
/** An assertion failure reason, not an infrastructure exception. */
const ASSERTION_FAILURE = /^AssertionError\b/

export interface VitestAssertionRes {
	readonly title?: string
	readonly status?: string
	readonly failureMessages?: readonly string[]
}
export interface VitestFileRes {
	readonly name?: string
	readonly assertionResults?: readonly VitestAssertionRes[]
}
export interface VitestReportRes {
	readonly numTotalTests?: number
	readonly numFailedTests?: number
	readonly testResults?: readonly VitestFileRes[]
}
/** The real subprocess outcome of one runner invocation. */
export interface ProductionSuiteRun {
	readonly exitCode: number | null
	readonly signal: string | null
	readonly spawnFailed: boolean
	readonly timedOut: boolean
	readonly report: VitestReportRes | null
}

export type ProductionVerdict = "KILLED" | "SURVIVED" | "INFRASTRUCTURE_FAILURE" | "NOT_EXECUTED"

export interface ProductionClassification {
	readonly verdict: ProductionVerdict
	readonly reason: string
	/** Case ids whose OWN assertion status is exactly `failed`. */
	readonly failedCases: readonly string[]
}

const leadToken = (title: string): string => (title.split(" — ")[0] ?? "").trim()

const allAssertions = (report: VitestReportRes): Array<{ file: VitestFileRes; assertion: VitestAssertionRes }> => {
	const out: Array<{ file: VitestFileRes; assertion: VitestAssertionRes }> = []
	for (const file of report.testResults ?? []) for (const assertion of file.assertionResults ?? []) out.push({ file, assertion })
	return out
}

/** A case id is "failed" only with explicit `failed` status (never skipped/pending/todo). */
const failedCaseIds = (report: VitestReportRes): string[] => [
	...new Set(
		allAssertions(report)
			.filter((e) => e.assertion.status === "failed")
			.map((e) => leadToken(e.assertion.title ?? ""))
			.filter((t) => t.length > 0),
	),
]
let outDir = ""

/** The REAL subprocess outcome of one vitest invocation (null status is NOT a nonzero exit). */
function runSuite(tag: string, suites: readonly string[] = [SUITE]): { run: ProductionSuiteRun; log: string } {
	const jsonPath = join(outDir, ".vtk09-mut-" + tag + ".json")
	// An invocation-owned FRESH report path: a stale report can never be read as
	// this run's outcome.
	rmSync(jsonPath, { force: true })
	const suiteArgs = suites.map((s) => s.replace(/^apps\/vscode\//, ""))
	const r = spawnSync(
		process.execPath,
		["x", "vitest", "run", "--config", "vitest.config.ts", "--reporter=json", `--outputFile=${jsonPath}`, ...suiteArgs],
		{
			cwd: APPS,
			encoding: "utf8",
			env: { ...process.env, NO_COLOR: "1" },
			timeout: 300_000,
			maxBuffer: 64 * 1024 * 1024,
		},
	)
	const code = (r.error as { code?: string } | undefined)?.code
	let report: VitestReportRes | null = null
	try {
		report = JSON.parse(readFileSync(jsonPath, "utf8")) as VitestReportRes
	} catch {
		report = null
	}
	return {
		run: {
			exitCode: typeof r.status === "number" ? r.status : null,
			signal: r.signal ?? null,
			spawnFailed: r.error !== undefined && code !== "ETIMEDOUT",
			timedOut: code === "ETIMEDOUT",
			report,
		},
		log: `${r.stdout ?? ""}${r.stderr ?? ""}`,
	}
}
/**
 * THE CLASSIFIER. A KILL requires an AUTHENTIC SEMANTIC FAILURE of the DESIGNATED
 * case: a normal non-zero process exit at the semantic test-failure code, no
 * spawn failure / signal / timeout, a readable report, the designated case
 * present EXACTLY ONCE (in its registered suite when one is given) with explicit
 * `failed` status and an assertion failure reason. Nothing else is ever a kill.
 */
export function classifyProductionRun(
	run: ProductionSuiteRun,
	designatedCase: string,
	expectedSuite?: string,
): ProductionClassification {
	const none: readonly string[] = []
	if (run.spawnFailed) return { verdict: "INFRASTRUCTURE_FAILURE", reason: "SPAWN_FAILED", failedCases: none }
	if (run.timedOut) return { verdict: "INFRASTRUCTURE_FAILURE", reason: "TIMEOUT", failedCases: none }
	if (run.signal !== null) return { verdict: "INFRASTRUCTURE_FAILURE", reason: `SIGNALLED(${run.signal})`, failedCases: none }
	if (run.exitCode === null) return { verdict: "INFRASTRUCTURE_FAILURE", reason: "NO_PROCESS_STATUS", failedCases: none }
	if (run.report === null) {
		return { verdict: "INFRASTRUCTURE_FAILURE", reason: `UNREADABLE_REPORT(exit=${run.exitCode})`, failedCases: none }
	}
	const failedCases = failedCaseIds(run.report)
	const matches = allAssertions(run.report).filter((e) => {
		if (leadToken(e.assertion.title ?? "") !== designatedCase) return false
		if (expectedSuite === undefined) return true
		return (e.file.name ?? "").replace(/\\/g, "/").endsWith(expectedSuite)
	})
	if (matches.length !== 1) {
		return { verdict: "NOT_EXECUTED", reason: `CASE_IDENTITY(${designatedCase} matched ${matches.length})`, failedCases }
	}
	const assertion = matches[0]!.assertion
	if (assertion.status === "passed") {
		return { verdict: "SURVIVED", reason: `DESIGNATED_CASE_PASSED(${designatedCase})`, failedCases }
	}
	if (assertion.status !== "failed") {
		return { verdict: "NOT_EXECUTED", reason: `CASE_STATUS(${String(assertion.status)})`, failedCases }
	}
	const reasonText = (assertion.failureMessages ?? []).join(" ").replace(/\s+/g, " ").trim()
	if (reasonText.length === 0) {
		return { verdict: "INFRASTRUCTURE_FAILURE", reason: `EMPTY_ASSERTION_REASON(${designatedCase})`, failedCases }
	}
	if (!ASSERTION_FAILURE.test(reasonText)) {
		// A failure of the test INFRASTRUCTURE (import/hook/runtime exception) is
		// not evidence that the mutation was detected by an assertion.
		return { verdict: "INFRASTRUCTURE_FAILURE", reason: `NON_ASSERTION_FAILURE(${reasonText.slice(0, 120)})`, failedCases }
	}
	if (run.exitCode === 0) {
		return { verdict: "INFRASTRUCTURE_FAILURE", reason: "CONTRADICTORY_EXIT(0 with failed case)", failedCases }
	}
	if (run.exitCode !== SEMANTIC_FAILURE_EXIT) {
		return { verdict: "INFRASTRUCTURE_FAILURE", reason: `EXIT_NOT_SEMANTIC(${run.exitCode})`, failedCases }
	}
	return {
		verdict: "KILLED",
		reason: `DESIGNATED_FAILURE(${designatedCase}): ${reasonText.slice(0, 160)}`,
		failedCases,
	}
}
export interface ProductionBaselineResult {
	readonly ok: boolean
	readonly reason: string
	readonly total: number
	readonly failed: number
}

/** The unchanged witness must be strictly POSITIVE: every registered case, once, passed. */
export function classifyProductionBaseline(run: ProductionSuiteRun, requiredCases: readonly string[]): ProductionBaselineResult {
	// `total`/`failed` are derived from the SAME report classification the gate reads.
	let total = 0
	let notPassed = 0
	if (run.report !== null) {
		for (const entry of allAssertions(run.report)) {
			total += 1
			if (entry.assertion.status !== "passed") notPassed += 1
		}
	}
	const fail = (reason: string): ProductionBaselineResult => ({ ok: false, reason, total, failed: notPassed })
	if (run.spawnFailed) return fail("BASELINE_SPAWN_FAILED")
	if (run.timedOut) return fail("BASELINE_TIMEOUT")
	if (run.signal !== null) return fail(`BASELINE_SIGNALLED(${run.signal})`)
	if (run.exitCode === null) return fail("BASELINE_NO_PROCESS_STATUS")
	if (run.exitCode !== 0) return fail(`BASELINE_EXIT(${run.exitCode})`)
	if (run.report === null) return fail("BASELINE_UNREADABLE_REPORT")
	if (notPassed > 0) return fail(`BASELINE_NOT_POSITIVE(${notPassed})`)
	for (const id of requiredCases) {
		const matches = allAssertions(run.report).filter((e) => leadToken(e.assertion.title ?? "") === id)
		if (matches.length !== 1) return fail(`BASELINE_CASE_IDENTITY(${id} matched ${matches.length})`)
		if (matches[0]!.assertion.status !== "passed") return fail(`BASELINE_CASE_STATUS(${id})`)
	}
	if (total !== requiredCases.length) return fail(`BASELINE_CASE_POPULATION(${total} != ${requiredCases.length})`)
	return { ok: true, reason: "BASELINE_POSITIVE", total, failed: notPassed }
}
// ---- the ONE declarative registry drives the injection ----------------------
const SPEC_FILES: readonly string[] = [...new Set(VTK09_PRODUCTION_MUTANT_SPECS.map((s) => s.file))]

function main(): number {
	const rawOut = (process.env.VTK09_EVIDENCE_OUT ?? "").trim()
	if (rawOut.length === 0) {
		process.stderr.write("VTK09_EVIDENCE_OUT is not set\n")
		process.exit(2)
	}
	outDir = resolve(rawOut)
	mkdirSync(outDir, { recursive: true })
	const modelText = readFileSync(join(REPO, VTK09_MODEL), "utf8")
	const lines: string[] = [
		`VTK09C1_MODEL_SHA256=${sha256(modelText)}`,
		`VTK09C1_GATE_SHA256=${sha256(readFileSync(join(REPO, GATE)))}`,
		`VTK09C1_GATE=${GATE}`,
	]
	const detail: string[] = []
	const failures: string[] = []
	if (sha256(modelText) !== VTK09_MODEL_SHA) failures.push("MODEL_IDENTITY drift")
	// The registry, the registered roster and the witness roster must agree.
	const specIds = VTK09_PRODUCTION_MUTANT_SPECS.map((s) => s.id)
	if (specIds.length !== VTK09_PRODUCTION_MUTANT_IDS.length || specIds.some((id, i) => id !== VTK09_PRODUCTION_MUTANT_IDS[i])) {
		failures.push(`ROSTER: specs [${specIds.join(",")}] != registered [${VTK09_PRODUCTION_MUTANT_IDS.join(",")}]`)
	}
	for (const spec of VTK09_PRODUCTION_MUTANT_SPECS) {
		if (!REQUIRED_CASES.includes(spec.designatedCase)) failures.push(`${spec.id}: designated ${spec.designatedCase} is not a registered witness case`)
		if (
			spec.suite !== undefined &&
			!VTK09_WITNESS_SUITES.some((s) => s.suite === spec.suite && s.requiredCaseIds.includes(spec.designatedCase))
		) {
			failures.push(`${spec.id}: designated ${spec.designatedCase} is outside its registered suite ${spec.suite}`)
		}
	}

	// originals + baseline
	const originals = new Map<string, string>()
	for (const f of SPEC_FILES) originals.set(f, readFileSync(join(REPO, f), "utf8"))
	const base = runSuite("baseline", ALL_SUITES)
	const baseline = classifyProductionBaseline(base.run, REQUIRED_CASES)
	detail.push(
		`BASELINE_EXIT=${base.run.exitCode === null ? "none" : String(base.run.exitCode)}`,
		`BASELINE_FAILED=${baseline.failed}`,
		`BASELINE_TOTAL=${baseline.total}`,
	)
	const baselineOk = baseline.ok
	if (!baselineOk) failures.push(`BASELINE_FAILED ${baseline.reason} exit=${String(base.run.exitCode)}`)

	const verdicts: Array<{ id: string; verdict: string }> = []
	try {
		for (const spec of VTK09_PRODUCTION_MUTANT_SPECS) {
			const orig = originals.get(spec.file)!
			const anchors = orig.split(spec.from).length - 1
			if (anchors !== 1) {
				verdicts.push({ id: spec.id, verdict: "INVALID_INJECTION" })
				detail.push(`VARIANT ${spec.id} VERDICT=INVALID_INJECTION(anchor=${anchors})`)
				failures.push(`${spec.id}: anchor ${anchors} != 1`)
				continue
			}
			const mutated = orig.replace(spec.from, spec.to)
			if (sha256(mutated) === sha256(orig)) {
				verdicts.push({ id: spec.id, verdict: "INVALID_INJECTION" })
				failures.push(`${spec.id}: digest unchanged`)
				continue
			}
			// inject + read-back
			writeFileSync(join(REPO, spec.file), mutated, "utf8")
			const readback = readFileSync(join(REPO, spec.file), "utf8")
			if (readback !== mutated) {
				failures.push(`${spec.id}: read-back mismatch`)
				verdicts.push({ id: spec.id, verdict: "INJECTION_UNVERIFIED" })
			}
			const suite = spec.suite === undefined ? SUITE : spec.suite
			const res = runSuite(spec.id, [suite])
			// A kill is NEVER inferred from a non-zero exit: the designated case must
			// have authentically failed with an assertion at the semantic exit code.
			const c = classifyProductionRun(res.run, spec.designatedCase, suite)
			const killed = c.verdict === "KILLED"
			verdicts.push({ id: spec.id, verdict: c.verdict })
			detail.push(
				`VARIANT ${spec.id} FILE=${spec.file}`,
				`VARIANT ${spec.id} DEFECT=${spec.defect}`,
				`VARIANT ${spec.id} MUTANT_SHA256=${sha256(mutated)}`,
				`VARIANT ${spec.id} DESIGNATED_CASE=${spec.designatedCase}`,
				`VARIANT ${spec.id} FAILED_CASES=${c.failedCases.join(",") || "(none)"}`,
				`VARIANT ${spec.id} EXIT=${res.run.exitCode === null ? "none" : String(res.run.exitCode)}`,
				`VARIANT ${spec.id} VERDICT=${c.verdict}`,
			)
			if (!killed) failures.push(`${spec.id}: ${c.verdict} ${c.reason}`)
			// restore exact original bytes
			writeFileSync(join(REPO, spec.file), orig, "utf8")
			const restored = readFileSync(join(REPO, spec.file), "utf8")
			if (sha256(restored) !== sha256(orig)) failures.push(`${spec.id}: RESTORE_MISMATCH`)
		}
		const missing = VTK09_PRODUCTION_MUTANT_IDS.filter((id) => !verdicts.some((v) => v.id === id))
		if (missing.length > 0) failures.push(`ROSTER not executed: ${missing.join(",")}`)
	} finally {
		// guarantee restoration
		for (const f of SPEC_FILES) writeFileSync(join(REPO, f), originals.get(f)!, "utf8")
	}
	// final restored positive
	const restoredRun = runSuite("restored", ALL_SUITES)
	const restored = classifyProductionBaseline(restoredRun.run, REQUIRED_CASES)
	detail.push(
		`RESTORED_EXIT=${restoredRun.run.exitCode === null ? "none" : String(restoredRun.run.exitCode)}`,
		`RESTORED_FAILED=${restored.failed}`,
		`RESTORED_TOTAL=${restored.total}`,
	)
	const restoredOk = restored.ok
	if (!restoredOk) failures.push(`RESTORED_POSITIVE_FAILED ${restored.reason} exit=${String(restoredRun.run.exitCode)}`)
	const subj = (a: string[]): string => {
		const r = spawnSync("git", a, { cwd: REPO, encoding: "utf8" })
		return r.status === 0 ? (r.stdout ?? "").trim() : "UNAVAILABLE"
	}
	lines.push(`VTK09C1_PRODUCTION_MUTANT_IDS=${VTK09_PRODUCTION_MUTANT_IDS.join(",")}`)
	lines.push(`VTK09C1_PRODUCTION_MUTANTS_KILLED=${verdicts.filter((v) => v.verdict === "KILLED").length}/${VTK09_PRODUCTION_MUTANT_IDS.length}`)
	lines.push(`VTK09C1_PRODUCTION_BASELINE=${baselineOk ? "PASS" : "FAIL"}`)
	lines.push(`VTK09C1_PRODUCTION_RESTORED_POSITIVE=${restoredOk ? "PASS" : "FAIL"}`)
	lines.push(`VTK09C1_PRODUCTION_SUBJECT_HEAD=${subj(["rev-parse", "HEAD"])}`)
	lines.push(`VTK09C1_PRODUCTION_SUBJECT_TREE=${subj(["rev-parse", "HEAD^{tree}"])}`)
	lines.push(`VTK09C1_PRODUCTION_DETAIL=production-mutants-detail.txt`)
	// The detail is serialised ONCE into the exact stored bytes; the receipt
	// digest is the SHA-256 of THOSE bytes (never a second serialisation).
	const detailBytes = Buffer.from(`${detail.join("\n")}\n`, "utf8")
	lines.push(`VTK09C1_PRODUCTION_DETAIL_SHA256=${sha256(detailBytes)}`)
	const ok = failures.length === 0
	lines.push(`VTK09C1_PRODUCTION_MUTATION_LAYER=${ok ? "PASS" : "FAIL"}`)
	if (!ok) lines.push(`FAILURE=PRODUCTION_MUTANTS: ${failures.slice(0, 6).join(" | ")}`)
	writeFileSync(join(outDir, "production-mutants-receipt.txt"), `${lines.join("\n")}\n`, "utf8")
	writeFileSync(join(outDir, "production-mutants-detail.txt"), detailBytes)
	process.stdout.write(`${lines.join("\n")}\n${detail.join("\n")}\n`)
	if (!ok) {
		process.stderr.write(`\nfailures:\n${failures.join("\n")}\n`)
		process.exit(1)
	}
	process.exit(0)
}

if (import.meta.main) process.exit(main())
