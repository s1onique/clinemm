// ACT-CLINEMM-VE-BRQ-02 — FAIL-CLOSED FORMAL-VERIFY GATE for the pure BRQ model.
//
// Verification-only tooling: it proves nothing itself. It runs the PINNED Dafny
// toolchain against the BRQ semantic model and emits a receipt ONLY when every
// decision passes:
//
//   1. MODEL IDENTITY   model and harness SHA-256 equal the admitted values
//   2. NO-BYPASS        `dafny audit` completes with 0 findings AND a static
//                       scan of comment-stripped code finds no assume / axiom /
//                       {:verify false} / decreases * / extern
//   3. DECLARATION ROSTER every named BRQ-P01..P08 theorem declaration exists in
//                       the model source
//   4. POSITIVE VERIFY  `dafny verify` exits 0 with the admitted verified count,
//                       0 errors and no timeout/resource diagnostics
//   5. EXECUTED MODEL   the EXACT model is compiled (`dafny build --target:js`)
//                       through the test-only execution harness, the compiled
//                       artifact is hashed and EXECUTED, its rows are compared
//                       for EXACT equality against an independent expected map,
//                       a comparator negative control proves an intentionally
//                       wrong expectation is detected, and input sensitivity
//                       proves the output changes with input.
//
// The receipt is OVERWRITTEN on every run: PASS markers on success, FAIL on any
// failure (a stale PASS can never survive a failing rerun).
//
// Run from the repository root:
//   ~/.bun/bin/bun tools/formal-verification/verification/brq02.formal-verify.ts \
//     --out-dir .factory/acts/ACT-CLINEMM-VE-BRQ-02

import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import {
	copyFileSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const TOOL = join(REPO, "tools/formal-verification")
const MODEL = join(HERE, "brq02.baseline-relative-qualification.dfy")
const HARNESS = join(HERE, "brq02.execution-harness.dfy")
const NODE_MODULES = join(TOOL, "node_modules")

const DAFNY = process.env.DAFNY_BIN ?? "dafny"
const HOME_BUN = join(process.env.HOME ?? "", ".bun/bin/bun")
const BUN = process.env.BUN_BIN ?? (existsSync(HOME_BUN) ? HOME_BUN : "bun")

function arg(name: string): string | null {
	const i = process.argv.indexOf(name)
	return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1]! : null
}
const OUT_DIR = resolve(REPO, arg("--out-dir") ?? ".factory/acts/ACT-CLINEMM-VE-BRQ-02")
mkdirSync(OUT_DIR, { recursive: true })
const RECEIPT = join(OUT_DIR, "brq02-formal-verify-receipt.txt")
const LOGFILE = join(OUT_DIR, "brq02-formal-verify.log")

const EXPECTED_MODEL_SHA256 = "7ae0539e52e68c453c89c118adbea8c32d5bc7cb0e75687a8e0a0b616a98a1c8"
const EXPECTED_HARNESS_SHA256 = "f6b06482bf7b331bb5d90afe060776a21405a050e42f1df15c73415f6bed04a5"
const EXPECTED_VERIFIED = 127
const VERIFY_TIME_LIMIT = "120"

function sha256(value: string | Buffer): string {
	return createHash("sha256").update(value).digest("hex")
}

interface ToolResult {
	readonly status: number | null
	readonly signal: string | null
	readonly spawnFailed: boolean
	readonly out: string
}

function run(cmd: string[], cwd: string, timeout = 3_000_000): ToolResult {
	const proc = spawnSync(cmd[0]!, cmd.slice(1), {
		cwd,
		encoding: "utf8",
		env: { ...process.env, NODE_PATH: NODE_MODULES },
		timeout,
	})
	return {
		status: proc.status,
		signal: proc.signal ?? null,
		spawnFailed: proc.error !== undefined,
		out: `${proc.stdout ?? ""}${proc.stderr ?? ""}`,
	}
}

const log: string[] = []
function note(line: string): void {
	log.push(line)
	console.log(line)
}

/** Strip `//` line comments (the model contains no `//` inside a string literal). */
function codeOnly(source: string): string {
	return source
		.replace(/\/\*[\s\S]*?\*\//g, "")
		.split("\n")
		.map((line) => {
			const i = line.indexOf("//")
			return i >= 0 ? line.slice(0, i) : line
		})
		.join("\n")
}

const NO_BYPASS_TOKENS: ReadonlyArray<{ readonly name: string; readonly re: RegExp }> = [
	{ name: "assume", re: /\bassume\b/ },
	{ name: "axiom", re: /\baxiom\b/ },
	{ name: "{:verify false}", re: /\{:[\s]*verify\s+false\s*\}/ },
	{ name: "{:axiom}", re: /\{:[\s]*axiom\b/ },
	{ name: "decreases *", re: /\bdecreases\s+\*/ },
	{ name: "extern", re: /\bextern\b/ },
]

// The named BRQ-P01..P08 theorem closure. Every name must exist in the model.
const EXPECTED_THEOREMS: readonly string[] = [
	"BRQ_P01_ClassificationPartition",
	"BRQ_P01_ClassificationCorrespondence",
	"BRQ_P02_PassCharacterisation",
	"BRQ_P03_BaselinePreservedCharacterisation",
	"BRQ_P04_NovelFailureRegression",
	"BRQ_P05_AbsoluteCreditConservation",
	"BRQ_P05_ValidAbsoluteReceiptSufficient",
	"BRQ_P05_RelativeResultNeverGrantsAbsoluteCredit",
	"BRQ_P06_RelativeCreditCharacterisation",
	"BRQ_P06_RelativeCreditNecessaryPremises",
	"BRQ_P06_UnboundClaimRefused",
	"BRQ_P06_RegressionNoCredit",
	"BRQ_P06_IndeterminateNoCredit",
	"BRQ_P07_CandidateVerdictCannotChangeState",
	"BRQ_P07_UnauthorizedOperationNoChange",
	"BRQ_P07_EstablishAuthorized",
	"BRQ_P07_EstablishUnauthorized",
	"BRQ_P07_ReplaceAuthorizedAdvancesEpoch",
	"BRQ_P07_ReplaceUnauthorizedNoChange",
	"BRQ_P07_EstablishDoesNotReplaceAdmitted",
	"BRQ_P07_EpochProgress",
	"BRQ_P07_ComparisonAuthorizationBoundToEpoch",
	"BRQ_P07_StaleEpochPrecludesRelativeCredit",
	"BRQ_P07_EpochAdvanceInvalidatesPriorAdmission",
	"BRQ_P08_PermutationInvariance",
	"BRQ_P08_DuplicateRejectedSubject",
	"BRQ_P08_DuplicateRejectedBaseline",
	"BRQ_P08_NewFailureNotPreserved",
	// ACT-CLINEMM-VE-BRQ-02-C1 — canonical theorem families
	"C1_P01_NoCurrentComparisonNoCredit",
	"C1_P01_BadEpochOrBaselineNoCredit",
	"C1_P01_CreditableReferencesStoredAuthority",
	"C1_P02_EstablishThenAuthorizeDistinctCandidate",
	"C1_P02_UnauthorizedAuthorizeRefused",
	"C1_P02_ConflictingAuthorizeRefused",
	"C1_P02_CandidateVerdictCannotAuthorizeOrAdvance",
	"C1_P02_AuthorizedReplaceClearsComparison",
	"C1_P02_SupersessionInvalidatesOldAuthorization",
	"C1_P02_SupersededAuthorizationRefused",
	"C1_P03_BaselineInventoryAuthoritative",
	"C1_P03_CreditRequiresAuthorizedInventory",
	"C1_P03_AdditivePassingExtensionAdmitted",
	"C1_P03_NewFailingAdditiveCaseRegression",
	"C1_P04_SubjectTerminalContradictionIndeterminate",
	"C1_P04_BaselineTerminalContradictionIndeterminate",
	"C1_P04_UnsupportedTerminalIndeterminate",
	"C1_P04_IncompleteOrDuplicateIndeterminate",
	"C1_P04_RelativeRunNeverAbsolutePass",
	"C1_P04_ExitResultMismatchIndeterminate",
	"C1_P04_CleanExitMismatchIndeterminate",
	"C1_P05_PermutationBothSides",
	"C1_P06_GuardGivesCredit",
	"C1_P06_CreditImpliesIndependentSpec",
	"C1_P06_AuthorizedFactsGiveCredit",
	"C1_P06_AbsoluteNonInterference",
	"C1_P06_NoRelativeEvidenceGrantsAbsolute",
]

// INDEPENDENT expected row map (derived from the frozen contract, not from the run).
const EXPECTED_ROWS: readonly string[] = [
	"W01-clean-pair|PASS",
	"W02-historical-a-persists|BASELINE_PRESERVED",
	"W03-historical-ab-to-b|BASELINE_PRESERVED",
	"W04-historical-ab-to-c|REGRESSION",
	"W05-historical-a-to-b|REGRESSION",
	"W06-same-id-non-equivalent-sig|REGRESSION",
	"W07-same-id-unknown-equivalence|INDETERMINATE",
	"W08-all-old-failures-fixed|PASS",
	"W09a-new-passing-expanded|PASS",
	"W09b-new-passing-expanded-with-debt|BASELINE_PRESERVED",
	"W10-new-failing-expanded|REGRESSION",
	"W11a-required-removed|INDETERMINATE",
	"W11b-required-skipped|INDETERMINATE",
	"W11c-required-error|INDETERMINATE",
	"W12a-duplicate-subject-key|INDETERMINATE",
	"W12b-duplicate-baseline-key|INDETERMINATE",
	"W12c-ambiguous-id|INDETERMINATE",
	"W13a-empty-scope|INDETERMINATE",
	"W13b-incomplete-report|INDETERMINATE",
	"W13c-terminal-contradiction|INDETERMINATE",
	"W14a-timeout|INDETERMINATE",
	"W14b-cancelled|INDETERMINATE",
	"W14c-runner-failure|INDETERMINATE",
	"W15a-unknown-compat|INDETERMINATE",
	"W15b-unstable|INDETERMINATE",
	"W16-original-classification|BASELINE_PRESERVED",
	"W16-permuted-classification|BASELINE_PRESERVED",
	"W16-clean-permuted-classification|PASS",
	"W17-pass-no-absolute|REFUSED:absolute_evidence_not_valid",
	"W17-baseline-preserved-no-absolute|REFUSED:absolute_evidence_not_valid",
	"W17-regression-no-absolute|REFUSED:absolute_evidence_not_valid",
	"W17-indeterminate-no-absolute|REFUSED:absolute_evidence_not_valid",
	"W18a-absolute-varied-no-auth|ABSOLUTE_PASS",
	"W18b-absolute-varied-wrong-claim|ABSOLUTE_PASS",
	"W18c-absolute-varied-indeterminate-pair|ABSOLUTE_PASS",
	"W19a-relative-no-authorization|REFUSED:missing_authorization",
	"W19b-relative-not-committed|REFUSED:missing_authorization",
	"W20a-stale-epoch|REFUSED:stale_epoch",
	"W20b-wrong-role|REFUSED:result_not_eligible",
	"W20c-wrong-repository|REFUSED:binding_mismatch",
	"W20d-wrong-source|REFUSED:binding_mismatch",
	"W20e-wrong-check|REFUSED:binding_mismatch",
	"W20f-wrong-scope|REFUSED:binding_mismatch",
	"W20g-wrong-task|REFUSED:binding_mismatch",
	"W20h-wrong-session|REFUSED:binding_mismatch",
	"W20i-wrong-item|REFUSED:binding_mismatch",
	"W20j-wrong-request|REFUSED:binding_mismatch",
	"W20k-wrong-invocation|REFUSED:binding_mismatch",
	"W21a-missing-anchor|REFUSED:result_not_eligible",
	"W21b-insufficient-assurance|REFUSED:assurance_mismatch",
	"W22a-establish|ADMITTED(e0,noauth)",
	"W22b-replace|ADMITTED(e1,noauth)",
	"W22c-prior-admission-stale|REFUSED:stale_epoch",
	"W23a-unauthorized-establish|NO_BASELINE",
	"W23b-unauthorized-replace|ADMITTED(e0,noauth)",
	"W23c-candidate-pass-no-advance|ADMITTED(e0,noauth)",
	"W23d-op-unauthorized-no-change|ADMITTED(e0,noauth)",
	"C1A1-no-current-comparison-refused|REFUSED:stale_epoch",
	"C1A2-authorize-distinct-candidate|ADMITTED(e0,bound)",
	"C1A3-stored-binding-disagrees|REFUSED:stale_epoch",
	"C1B1a-reduced-required-expanded-omitted-B|INDETERMINATE",
	"C1B1b-closed-reduced-required-omitted-B|INDETERMINATE",
	"C1B2a-expansion-true-new-pass|PASS",
	"C1B2b-expansion-false-new-pass|INDETERMINATE",
	"C1B2c-policy-change-not-in-authority|REFUSED:derived_result_mismatch",
	"C1C1a-fail-with-success-exit|INDETERMINATE",
	"C1C1b-clean-with-fail-exit|INDETERMINATE",
	"C1C1c-terminal-contradiction-no-credit|REFUSED:result_not_eligible",
	"C1POS-pass-credit-authorized-lifecycle|NON_REGRESSION_CREDIT",
	"C1POS-baseline-preserved-credit-authorized-lifecycle|NON_REGRESSION_CREDIT",
	"C1REP-replace-clears-comparison|ADMITTED(e1,noauth)",
	"C1REP-prior-auth-stale-after-replace|REFUSED:stale_epoch",
	"C1REP-reauthorized-state|ADMITTED(e1,bound)",
	"C1REP-requalified-after-replace|NON_REGRESSION_CREDIT",
	"C1SUP-supersession-state|ADMITTED(e0,bound)",
	"C1SUP-old-authorization-refused-same-epoch|REFUSED:stale_epoch",
	"C1SUP-successor-authorization-credit|NON_REGRESSION_CREDIT",
	"C1OBS-same-source-wrong-observation-identity|REFUSED:binding_mismatch",
	"C1PERM-baseline-permuted-classification|BASELINE_PRESERVED",
	"C1PERM-credit-subject-permuted|NON_REGRESSION_CREDIT",
	"C1PERM-credit-both-permuted|NON_REGRESSION_CREDIT",
]
interface RowComparison {
	readonly ok: boolean
	readonly missing: readonly string[]
	readonly extra: readonly string[]
}

function compareRows(actual: readonly string[], expected: readonly string[]): RowComparison {
	const aSet = new Set(actual)
	const eSet = new Set(expected)
	const missing = [...eSet].filter((x) => !aSet.has(x)).sort()
	const extra = [...aSet].filter((x) => !eSet.has(x)).sort()
	const sameCount = actual.length === expected.length
	return { ok: sameCount && missing.length === 0 && extra.length === 0, missing, extra }
}

const failures: string[] = []

// STEP 1 — model + harness identity.
const modelText = readFileSync(MODEL, "utf8")
const harnessText = readFileSync(HARNESS, "utf8")
const modelSha = sha256(modelText)
const harnessSha = sha256(harnessText)
note(`MODEL=${MODEL}`)
note(`MODEL_SHA256=${modelSha}`)
note(`HARNESS_SHA256=${harnessSha}`)
if (modelSha !== EXPECTED_MODEL_SHA256) {
	failures.push(`MODEL IDENTITY: sha256 ${modelSha} != admitted ${EXPECTED_MODEL_SHA256}`)
}
if (harnessSha !== EXPECTED_HARNESS_SHA256) {
	failures.push(`HARNESS IDENTITY: sha256 ${harnessSha} != admitted ${EXPECTED_HARNESS_SHA256}`)
}

// STEP 2 — no-bypass (static token scan + dafny audit).
for (const [label, text] of [
	["model", modelText],
	["harness", harnessText],
] as const) {
	const code = codeOnly(text)
	for (const token of NO_BYPASS_TOKENS) {
		if (token.re.test(code)) failures.push(`NO-BYPASS: forbidden token '${token.name}' present in ${label} code`)
	}
}
const audit = run([DAFNY, "audit", MODEL], REPO)
const auditLine = /Dafny auditor completed with (\d+) findings/.exec(audit.out)
const auditFindings = auditLine ? Number(auditLine[1]) : null
note(`AUDIT_EXIT=${audit.status} AUDIT_FINDINGS=${auditFindings ?? "?"} AUDIT_OUT=${audit.out.trim().slice(-200)}`)
if (audit.spawnFailed) failures.push("NO-BYPASS: dafny audit spawn failed")
if (auditFindings === null) failures.push(`NO-BYPASS: dafny audit emitted no completion line: ${audit.out.trim().slice(-200)}`)
else if (auditFindings !== 0) failures.push(`NO-BYPASS: dafny audit reported ${auditFindings} finding(s)`)

// STEP 3 — declaration roster.
const decls = new Set<string>()
for (const m of modelText.matchAll(
	/^(?:ghost\s+)?(?:function\s+method|function|predicate|method|lemma|datatype|type|const|class)\s+([A-Za-z0-9_]+)/gm,
)) {
	decls.add(m[1]!)
}
let rosterOk = true
for (const name of EXPECTED_THEOREMS) {
	if (!decls.has(name)) {
		rosterOk = false
		failures.push(`DECLARATION ROSTER: required theorem declaration absent: ${name}`)
	}
}
note(`DECLARATION_ROSTER_OK=${rosterOk} REQUIRED=${EXPECTED_THEOREMS.length} TOTAL_DECLARATIONS=${decls.size}`)

// STEP 4 — positive pinned verify.
const verify = run([DAFNY, "verify", `--verification-time-limit:${VERIFY_TIME_LIMIT}`, MODEL], REPO)
const vsum = /Dafny program verifier finished with (\d+) verified, (\d+) errors?/.exec(verify.out)
const verifiedCount = vsum ? Number(vsum[1]) : null
const errorCount = vsum ? Number(vsum[2]) : null
note(`VERIFY_EXIT=${verify.status} VERIFIED=${verifiedCount ?? "?"} ERRORS=${errorCount ?? "?"}`)
if (verify.spawnFailed) failures.push("VERIFY: spawn error")
if (verify.signal) failures.push(`VERIFY: signalled (${verify.signal})`)
if (verify.status !== 0) failures.push(`VERIFY: non-zero exit ${verify.status}`)
if (vsum === null) failures.push("VERIFY: no verifier summary line (absent/truncated output)")
if (verifiedCount !== EXPECTED_VERIFIED) failures.push(`VERIFY: verified=${verifiedCount ?? "?"} != admitted ${EXPECTED_VERIFIED}`)
if (errorCount !== 0) failures.push(`VERIFY: errors=${errorCount ?? "?"} != 0`)
if (/timed out|out of resource|verification inconclusive|out of memory/i.test(verify.out)) {
	failures.push("VERIFY: a timeout/resource/inconclusive diagnostic is present")
}
if (/\bError:/.test(verify.out)) failures.push("VERIFY: an Error diagnostic is present in a positive run")

const versionRes = run([DAFNY, "--version"], REPO)
const dafnyVersion = (versionRes.out.trim().split("\n")[0] ?? "").trim()
note(`DAFNY_VERSION=${dafnyVersion}`)

// STEP 5 — compile and EXECUTE the exact model through the test-only harness.
let artifactSha = ""
let rows: string[] = []
let harnessOk = false
let negativeControlOk = false
let distinctOutputs = 0
let compileOut = ""
let execOut = ""
const work = mkdtempSync(join(tmpdir(), "brq02-formal-"))
try {
	copyFileSync(MODEL, join(work, "brq02.baseline-relative-qualification.dfy"))
	copyFileSync(HARNESS, join(work, "brq02.execution-harness.dfy"))
	const copiedSha = sha256(readFileSync(join(work, "brq02.baseline-relative-qualification.dfy")))
	if (copiedSha !== EXPECTED_MODEL_SHA256) failures.push("EXECUTION: copied model identity differs from conserved model")
	if (existsSync(NODE_MODULES)) symlinkSync(NODE_MODULES, join(work, "node_modules"))
	const build = run([DAFNY, "build", "--target:js", "brq02.execution-harness.dfy", "-o", "brq02harness"], work)
	compileOut = build.out
	const artifact = join(work, "brq02harness.js")
	if (build.spawnFailed) failures.push("EXECUTION: compile spawn error")
	if (!existsSync(artifact)) {
		failures.push(`EXECUTION: compiler produced no artifact: ${build.out.slice(-300)}`)
	} else {
		artifactSha = sha256(readFileSync(artifact))
		const execute = run([BUN, "brq02harness.js"], work)
		execOut = execute.out
		const nonEmpty = execOut
			.split("\n")
			.map((line) => line.replace(/\r$/, ""))
			.filter((line) => line.length > 0)
		note(`EXECUTE_EXIT=${execute.status} ARTIFACT_SHA256=${artifactSha} OUTPUT_ROWS=${nonEmpty.length}`)
		if (execute.spawnFailed) failures.push("EXECUTION: run spawn error")
		if (execute.signal) failures.push(`EXECUTION: signalled (${execute.signal})`)
		if (execute.status !== 0) failures.push(`EXECUTION: compiled model exited ${execute.status}`)
		const malformed = nonEmpty.filter((line) => !/^[A-Za-z0-9_.-]+\|/.test(line))
		if (malformed.length > 0) failures.push(`EXECUTION: ${malformed.length} malformed row(s), e.g. ${malformed[0]?.slice(0, 80)}`)
		rows = nonEmpty
		const comparison = compareRows(rows, EXPECTED_ROWS)
		harnessOk = comparison.ok
		if (!harnessOk) {
			failures.push(
				`EXECUTION: independent expected map mismatch (missing=${comparison.missing.length} extra=${comparison.extra.length}) ` +
					`missing=[${comparison.missing.slice(0, 3).join(" ; ")}] extra=[${comparison.extra.slice(0, 3).join(" ; ")}]`,
			)
		}
		// Comparator NEGATIVE control: a tampered expected observation MUST be detected.
		const tampered = [...EXPECTED_ROWS]
		tampered[0] = `${tampered[0]}-TAMPERED`
		const tamperedResult = compareRows(rows, tampered)
		negativeControlOk = !tamperedResult.ok
		if (!negativeControlOk) failures.push("EXECUTION: comparator negative control did NOT detect a tampered expected row")
		// Input sensitivity: distinct verdict values must be produced.
		const verdictValues = rows.map((row) => row.split("|")[1] ?? "")
		distinctOutputs = new Set(verdictValues).size
		if (distinctOutputs < 6) failures.push(`EXECUTION: input sensitivity too weak (distinct verdict values=${distinctOutputs})`)
	}
	note(`HARNESS_EXPECTED_EQUALITY=${harnessOk ? "EXACT" : "MISMATCH"} NEGATIVE_CONTROL=${negativeControlOk ? "DETECTED" : "MISSED"} DISTINCT_VERDICT_VALUES=${distinctOutputs}`)
} finally {
	rmSync(work, { recursive: true, force: true })
}

const pass = failures.length === 0
const receiptLines = pass
	? [
			"BRQ02_FORMAL_VERIFY=PASS",
			`MODEL_SHA256=${modelSha}`,
			`HARNESS_SHA256=${harnessSha}`,
			`VERIFIED=${verifiedCount}`,
			`ERRORS=${errorCount}`,
			"TIMEOUTS=0",
			`AUDIT_FINDINGS=${auditFindings}`,
			"NO_BYPASS_STATIC_SCAN=CLEAN",
			`DECLARATION_ROSTER=${EXPECTED_THEOREMS.length}`,
			`COMPILED_ARTIFACT_SHA256=${artifactSha}`,
			`EXECUTED_ROWS=${rows.length}`,
			"HARNESS_EXPECTED_EQUALITY=EXACT",
			"HARNESS_NEGATIVE_CONTROL=DETECTED",
			`INPUT_SENSITIVITY_DISTINCT_VERDICTS=${distinctOutputs}`,
			`DAFNY_VERSION=${dafnyVersion}`,
			`VERIFY_TIME_LIMIT=${VERIFY_TIME_LIMIT}`,
			`EXECUTION_RUNTIME=${BUN}`,
			"GATE=tools/formal-verification/verification/brq02.formal-verify.ts",
			"CLASSIFICATION=EXECUTED_FORMAL_MODEL",
		]
	: ["BRQ02_FORMAL_VERIFY=FAIL", ...failures.map((f) => `FAILURE=${f}`)]

writeFileSync(RECEIPT, `${receiptLines.join("\n")}\n`)
note(`--- BRQ02_FORMAL_VERIFY --- ${pass ? "PASS" : "FAIL"} failures=${failures.length}`)
for (const f of failures) note(`FAILURE ${f}`)

const logLines = [
	"# ACT-CLINEMM-VE-BRQ-02 formal-verify gate log",
	...log,
	"# RAW COMPILE OUTPUT (tail)",
	compileOut.trim().slice(-1200),
	"# RAW EXECUTION OUTPUT",
	execOut.trim(),
	"# RECEIPT",
	...receiptLines,
]
writeFileSync(LOGFILE, `${logLines.join("\n")}\n`)
process.exit(pass ? 0 : 1)
