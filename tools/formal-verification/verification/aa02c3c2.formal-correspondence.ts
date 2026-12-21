// ACT-CLINEMM-AA-02-C3-C2-BATCH-AUTHORITY-AND-CONTAINMENT-CONTRACT-01
// W3 — FAIL-CLOSED EXECUTED MODEL-TO-PRODUCTION BATCH CORRESPONDENCE RUNNER.
//
// This runner proves nothing itself. It:
//   1. binds the invocation subject (HEAD/TREE);
//   2. runs the AA-02-C3-C2 formal producer (verify + audit + no-bypass +
//      frozen model sha + B1..B6 lemma roster + witness roster);
//   3. compiles the verified model's EXECUTABLE harness
//      (`dafny translate js --include-runtime`, verification ENABLED, never
//      --no-verify) into a clean disposable directory and EXECUTES it under
//      bun, capturing the model's batch + lifecycle rows;
//   4. runs the vitest correspondence suite with `AA02C3C2_ORACLE_PATH` set to
//      those rows, and requires a JSON report with ZERO failed tests and ZERO
//      skipped tests and the exact roster population;
//   5. emits a receipt only when every decision records PASS.
//
// Run from the repository root:
//   AA02C3C2_CORRESPONDENCE_OUT=<fresh dir> \
//     bun tools/formal-verification/verification/aa02c3c2.formal-correspondence.ts
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const APPS = join(REPO, "apps/vscode")
const MODEL = join(HERE, "aa02c3c2.batch-authority.dfy")
const HARNESS = join(HERE, "aa02c3c2.correspondence-harness.dfy")
const PRODUCER = "tools/formal-verification/verification/aa02c3c2.formal-verify.ts"
const CORRESPONDENCE_TEST = "src/sdk/__tests__/act-clinemm-aa-02-c3-c2.formal-correspondence.test.ts"
const DAFNY = process.env.DAFNY_BIN ?? "dafny"
const HOME_BUN = join(process.env.HOME ?? "", ".bun/bin/bun")
const BUN = process.env.BUN_BIN ?? (existsSync(HOME_BUN) ? HOME_BUN : "bun")

const outDirRaw = (process.env.AA02C3C2_CORRESPONDENCE_OUT ?? "").trim()
if (outDirRaw.length === 0) {
	process.stderr.write("AA02C3C2_CORRESPONDENCE_OUT is required (fresh evidence directory)\n")
	process.exit(2)
}
const outDir = resolve(outDirRaw)
if (existsSync(outDir) && readdirSync(outDir).length > 0) {
	process.stderr.write(`AA02C3C2_CORRESPONDENCE_OUT '${outDir}' already holds evidence: refusing to overwrite\n`)
	process.exit(2)
}
mkdirSync(join(outDir, "raw"), { recursive: true })

const sha256 = (value: string | Buffer): string => createHash("sha256").update(value).digest("hex")

interface ToolResult {
	status: number | null
	timedOut: boolean
	out: string
}
function run(cmd: string[], cwd: string, timeout = 900_000, env: NodeJS.ProcessEnv = process.env): ToolResult {
	const proc = spawnSync(cmd[0]!, cmd.slice(1), { cwd, encoding: "utf8", timeout, env })
	const timedOut = (proc.error as NodeJS.ErrnoException | undefined)?.code === "ETIMEDOUT"
	return { status: proc.status, timedOut, out: `${proc.stdout ?? ""}${proc.stderr ?? ""}` }
}

const failures: string[] = []
const check = (ok: boolean, message: string): void => {
	if (!ok) failures.push(message)
}

// ---- 1. subject identity -------------------------------------------------
const git = (args: string[]): string => {
	const r = run(["git", ...args], REPO, 30_000)
	return r.status === 0 ? r.out.trim() : ""
}
const subjectHead = git(["rev-parse", "HEAD"])
const subjectTree = git(["rev-parse", "HEAD^{tree}"])
check(/^[0-9a-f]{40}$/.test(subjectHead), `SUBJECT_HEAD: ${subjectHead}`)
check(/^[0-9a-f]{40}$/.test(subjectTree), `SUBJECT_TREE: ${subjectTree}`)

// ---- 2. no-bypass static scan (model + harness) -------------------------
const modelSource = readFileSync(MODEL, "utf8")
const harnessSource = readFileSync(HARNESS, "utf8")
const modelSha = sha256(modelSource)
const harnessSha = sha256(harnessSource)
const forbidden: ReadonlyArray<readonly [RegExp, string]> = [
	[/\bassume\b/, "assume"],
	[/\{:axiom\b/, "axiom"],
	[/\{:verify\s+false\b/, "verify false"],
	[/\bexpect\b/, "expect"],
	[/\{:extern\b/, "extern"],
]
for (const [label, source] of [
	["model", modelSource],
	["harness", harnessSource],
] as const) {
	const stripped = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "")
	for (const [re, name] of forbidden) {
		check(!re.test(stripped), `NO_BYPASS: forbidden construct '${name}' in ${label}`)
	}
}

// ---- 3. formal producer (verify + audit + roster + frozen sha) ----------
const producer = run([BUN, PRODUCER], REPO, 900_000, {
	...process.env,
	AA02C3C2_FORMAL_RECEIPT: join(outDir, "formal-verify-receipt.json"),
})
writeFileSync(join(outDir, "raw", "01-formal-verify.log"), `${producer.out}\nPRODUCER_EXIT=${String(producer.status)}\n`)
check(producer.status === 0, `FORMAL_PRODUCER: exit ${String(producer.status)}`)
check(/AA02C3C2_FORMAL_VERIFY=PASS/.test(producer.out), "FORMAL_PRODUCER: PASS marker missing")

// ---- 4. execute the verified model harness -------------------------------
const harnessDir = mkdtempSync(join(tmpdir(), "aa02c3c2-harness-"))
let translateExit: number | null = null
let harnessRunExit: number | null = null
let artifactSha: string | null = null
let oracleRows: string[] = []
let harnessLog = ""
try {
	// The Dafny JS runtime requires bignumber.js for `int`. Link the workspace's
	// existing dependency into the DISPOSABLE directory (no install, no new
	// dependency, nothing written into the repository).
	const bunStore = join(REPO, "node_modules/.bun")
	const bignumberEntry = existsSync(bunStore)
		? readdirSync(bunStore).find((entry) => entry.startsWith("bignumber.js@"))
		: undefined
	if (bignumberEntry !== undefined) {
		mkdirSync(join(harnessDir, "node_modules"), { recursive: true })
		symlinkSync(
			join(bunStore, bignumberEntry, "node_modules/bignumber.js"),
			join(harnessDir, "node_modules/bignumber.js"),
			"dir",
		)
		harnessLog += `BIGNUMBER_ENTRY=${bignumberEntry}\n`
	} else {
		check(false, "HARNESS: workspace bignumber.js dependency not found (Dafny JS runtime needs it)")
	}

	const translate = run(
		[DAFNY, "translate", "js", "--include-runtime", HARNESS, "-o", join(harnessDir, "aa02c3c2witness")],
		HERE,
		900_000,
	)
	translateExit = translate.status
	harnessLog += `TRANSLATE_EXIT=${String(translate.status)}\n${translate.out}\n`
	check(translate.status === 0, `HARNESS: dafny translate js exited ${String(translate.status)}`)
	const built = join(harnessDir, "aa02c3c2witness.js")
	check(existsSync(built), "HARNESS: translated artifact missing")
	if (existsSync(built)) {
		const bytes = readFileSync(built)
		artifactSha = sha256(bytes)
		harnessLog += `ARTIFACT_SHA256=${artifactSha}\nARTIFACT_BYTES=${String(bytes.length)}\n`
		const executed = run([BUN, built], harnessDir, 180_000)
		harnessRunExit = executed.status
		harnessLog += `RUN_EXIT=${String(executed.status)}\n${executed.out}\n`
		check(executed.status === 0, `HARNESS: emitted artifact exited ${String(executed.status)}`)
		oracleRows = executed.out
			.split("\n")
			.map((l) => l.trim())
			.filter((l) => l.startsWith("AA02C3C2_ROW|") || l.startsWith("AA02C3C2_LIFE|"))
	}
} finally {
	rmSync(harnessDir, { recursive: true, force: true })
}
writeFileSync(join(outDir, "raw", "02-harness-translate-run.log"), harnessLog)
writeFileSync(join(outDir, "model-oracle-rows.txt"), `${oracleRows.join("\n")}\n`)
check(oracleRows.length === 9, `ORACLE: expected 9 model rows (6 batch + 3 lifecycle rows), got ${String(oracleRows.length)}`)

// ---- 5. production-side correspondence (vitest, real seam) ---------------
const oraclePath = join(outDir, "model-oracle-rows.txt")
const reportPath = join(outDir, "raw", "03-correspondence-vitest.json")
const vitest = run(
	[
		BUN,
		"x",
		"vitest",
		"run",
		"--config",
		"vitest.config.ts",
		"--reporter=json",
		"--outputFile",
		reportPath,
		CORRESPONDENCE_TEST,
	],
	APPS,
	900_000,
	{ ...process.env, AA02C3C2_ORACLE_PATH: oraclePath },
)
writeFileSync(join(outDir, "raw", "03-correspondence-vitest.log"), `${vitest.out}\nVITEST_EXIT=${String(vitest.status)}\n`)
check(vitest.status === 0, `VITEST: exit ${String(vitest.status)}`)

interface VitestReport {
	numTotalTests?: number
	numPassedTests?: number
	numFailedTests?: number
	numPendingTests?: number
	numSkippedTests?: number
	testResults?: Array<{
		name?: string
		status?: string
		assertionResults?: Array<{ fullName?: string; status?: string }>
	}>
}
let vitestTotal = -1
let vitestPassed = -1
let vitestFailed = -1
let vitestSkipped = -1
let vitestReportedTests = -1
if (existsSync(reportPath)) {
	const report = JSON.parse(readFileSync(reportPath, "utf8")) as VitestReport
	vitestTotal = report.numTotalTests ?? -1
	vitestPassed = report.numPassedTests ?? -1
	vitestFailed = report.numFailedTests ?? -1
	vitestSkipped = (report.numPendingTests ?? 0) + (report.numSkippedTests ?? 0)
	const assertions = (report.testResults ?? []).flatMap((r) => r.assertionResults ?? [])
	vitestReportedTests = assertions.length
	const notPassed = assertions
		.filter((a) => a.status !== "passed")
		.map((a) => `${a.fullName ?? "?"}:${a.status ?? "?"}`)
	check(notPassed.length === 0, `VITEST: non-passing assertions: ${notPassed.join("; ")}`)
} else {
	check(false, "VITEST: JSON report missing")
}
check(vitestFailed === 0, `VITEST: failed=${String(vitestFailed)}`)
check(vitestSkipped === 0, `VITEST: skipped=${String(vitestSkipped)} (skipped suite is not PASS)`)
check(
	vitestTotal > 0 && vitestTotal === vitestPassed,
	`VITEST: total=${String(vitestTotal)} passed=${String(vitestPassed)}`,
)
check(
	vitestReportedTests === vitestTotal,
	`VITEST: reported assertions=${String(vitestReportedTests)} total=${String(vitestTotal)}`,
)
// 1 roster-integrity test + 6 batch-row comparators (SAFE2, SAFE3, SAFE_OPAQUE,
// OPAQUE_ONLY, SAFE_DENY, SAFE_ALL) + 2 BATCH_AUTO_PATH composed-seam
// witnesses (all-safe positive control + repaired mixed-batch path) +
// BATCH_OPAQUE_ASK + BATCH_REVOKED + unsafe-leaf control + lifecycle-comparator
// negative control = 13 correspondence tests
// (ACT-CLINEMM-AA-02-C3-C2-C1-EXACT-SUBJECT-BATCH-LIFECYCLE-CORRESPONDENCE-01).
check(vitestTotal === 13, `VITEST: expected 13 correspondence tests, got ${String(vitestTotal)}`)

// ---- 6. receipt ----------------------------------------------------------
const dafnyVersion = run([DAFNY, "--version"], REPO, 60_000).out.trim()
const pass = failures.length === 0
const kv = [
	`AA02C3C2_CORRESPONDENCE=${pass ? "PASS" : "FAIL"}`,
	`SUBJECT_HEAD=${subjectHead}`,
	`SUBJECT_TREE=${subjectTree}`,
	`MODEL_SHA256=${modelSha}`,
	`HARNESS_SHA256=${harnessSha}`,
	`DAFNY_VERSION=${dafnyVersion}`,
	`TRANSLATE_EXIT=${String(translateExit)}`,
	`HARNESS_RUN_EXIT=${String(harnessRunExit)}`,
	`HARNESS_ARTIFACT_SHA256=${artifactSha ?? ""}`,
	`ORACLE_ROWS=${String(oracleRows.length)}`,
	`VITEST_TOTAL=${String(vitestTotal)}`,
	`VITEST_PASSED=${String(vitestPassed)}`,
	`VITEST_FAILED=${String(vitestFailed)}`,
	`VITEST_SKIPPED=${String(vitestSkipped)}`,
	`FAILURES=${String(failures.length)}`,
]
writeFileSync(join(outDir, "aa02c3c2-correspondence-receipt.txt"), `${kv.join("\n")}\n`, "utf8")
if (failures.length > 0) {
	writeFileSync(join(outDir, "FAILURES.txt"), `${failures.join("\n")}\n`, "utf8")
}
process.stdout.write(`${kv.join("\n")}\n`)
for (const f of failures) process.stdout.write(`FAILURE: ${f}\n`)
process.exit(pass ? 0 : 1)
