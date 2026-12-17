// ACT-CLINEMM-VTK-TOCA-01 — FAIL-CLOSED FORMAL-VERIFY GATE (Q02/Q03/Q05).
//
// Verification-only tooling: it proves nothing itself. It runs the PINNED
// Dafny toolchain against the TOCA model and emits a receipt ONLY when every
// decision passes:
//
//   1. MODEL IDENTITY  model SHA-256 equals the admitted TOCA model hash
//   2. NO-BYPASS       `dafny audit` completes with 0 findings AND a static
//                      scan of comment-stripped code finds no assume / axiom /
//                      {:verify false} / decreases * / extern
//   3. POSITIVE VERIFY `dafny verify` exits 0 with the admitted verified count,
//                      0 errors and no timeout/resource diagnostic
//   4. EXECUTED MODEL  the EXACT model is compiled (`dafny build --target:js`)
//                      through the test-only execution harness, the compiled
//                      artifact is hashed and EXECUTED, its rows are compared
//                      for EXACT equality against an independent expected map,
//                      a comparator negative control proves an intentionally
//                      wrong expectation is detected, and input sensitivity
//                      proves the output changes with input.
//
// Invocation (from the repository root):
//   TOCA_EVIDENCE_OUT=.factory/evidence/ACT-CLINEMM-VTK-TOCA-01 \
//     ~/.bun/bin/bun tools/formal-verification/verification/vtk_toca.formal-verify.ts

import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { resolveTocaEvidenceOut } from "./vtk_toca.evidence-out"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const TOOL = join(REPO, "tools/formal-verification")
const MODEL = join(HERE, "vtk_toca.terminal-authority.dfy")
const HARNESS = join(HERE, "vtk_toca.execution-harness.dfy")
const EVIDENCE = (() => {
	try {
		return resolveTocaEvidenceOut(REPO)
	} catch (error) {
		console.error(`FATAL: ${error instanceof Error ? error.message : String(error)}`)
		process.exit(1)
	}
})()
const RECEIPT = join(EVIDENCE, "formal-verify-receipt.txt")
const LOGFILE = join(EVIDENCE, "formal-verify.log")

const EXPECTED_MODEL_SHA256 = "70f86bca326f212bf459bc1064e1a053df549bc1fc075218c03336e7b1ae5335"
const EXPECTED_VERIFIED = 52
const DAFNY = process.env.DAFNY_BIN ?? "dafny"
const BUN = process.env.BUN_BIN ?? process.execPath

function sha256(value: string | Buffer): string {
	return createHash("sha256").update(value).digest("hex")
}

interface ToolResult {
	readonly status: number | null
	readonly signal: string | null
	readonly error: string | null
	readonly out: string
}

function run(cmd: string[], cwd: string): ToolResult {
	const proc = spawnSync(cmd[0]!, cmd.slice(1), {
		cwd,
		encoding: "utf8",
		env: { ...process.env, NODE_PATH: join(TOOL, "node_modules") },
		timeout: 1_800_000,
	})
	return {
		status: proc.status,
		signal: proc.signal ?? null,
		error: proc.error ? String(proc.error) : null,
		out: `${proc.stdout ?? ""}${proc.stderr ?? ""}`,
	}
}

const log: string[] = []
function note(line: string): void {
	log.push(line)
	console.log(line)
}

/** Strip `//` line comments (this pinned model contains no `//` inside a string literal). */
function codeOnly(source: string): string {
	return source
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
	{ name: "{:verify false}", re: /\{:\s*verify\s+false\s*\}/ },
	{ name: "{:axiom}", re: /\{:\s*axiom\b/ },
	{ name: "decreases *", re: /\bdecreases\s+\*/ },
	{ name: "extern", re: /\bextern\b/ },
]
/** EXACT rows the independently-specified smoke roster must produce. */
const ROW_TAIL =
	"|safe=true|held=0|observed=0|settlements=0|publishes=0|gen=0|owner=0|epoch=0|episode=0|total=0|authorized=false|completed=false|commits=0"
const EXPECTED_ROWS: readonly string[] = [
	`H01-init${ROW_TAIL}|containment=0|reservations=0|unretained=0|refused=0|receipts=0|secondary=0`,
	"H02-valid-intervention|safe=true|held=0|observed=0|settlements=0|publishes=1|gen=1|owner=1|epoch=0|episode=0|total=0|authorized=false|completed=false|commits=0|containment=0|reservations=0|unretained=0|refused=0|receipts=0|secondary=0",
	"H03-stale-after-successor|safe=true|held=0|observed=0|settlements=0|publishes=1|gen=2|owner=2|epoch=0|episode=0|total=0|authorized=false|completed=false|commits=0|containment=0|reservations=0|unretained=0|refused=0|receipts=0|secondary=0",
	"H04-foreign-phase-write|safe=true|held=0|observed=0|settlements=0|publishes=0|gen=1|owner=1|epoch=0|episode=0|total=0|authorized=false|completed=false|commits=0|containment=0|reservations=0|unretained=0|refused=0|receipts=0|secondary=0",
	"H05-recovery-bounded|safe=true|held=0|observed=0|settlements=0|publishes=0|gen=1|owner=1|epoch=0|episode=2|total=2|authorized=false|completed=false|commits=0|containment=0|reservations=0|unretained=0|refused=0|receipts=0|secondary=0",
	"H06-fresh-entitlement|safe=true|held=0|observed=1|settlements=1|publishes=0|gen=1|owner=1|epoch=1|episode=1|total=3|authorized=false|completed=false|commits=0|containment=0|reservations=0|unretained=0|refused=0|receipts=0|secondary=0",
	"H07-missing-evidence|safe=true|held=1|observed=0|settlements=0|publishes=0|gen=1|owner=1|epoch=0|episode=0|total=0|authorized=false|completed=false|commits=0|containment=0|reservations=0|unretained=0|refused=0|receipts=0|secondary=0",
	"H08-multi-obligation-partial|safe=true|held=2|observed=1|settlements=1|publishes=0|gen=1|owner=1|epoch=1|episode=0|total=0|authorized=false|completed=false|commits=0|containment=0|reservations=0|unretained=0|refused=0|receipts=1|secondary=0",
	"H09-foreign-settlement|safe=true|held=0|observed=1|settlements=1|publishes=0|gen=1|owner=1|epoch=1|episode=0|total=0|authorized=false|completed=false|commits=0|containment=0|reservations=0|unretained=0|refused=0|receipts=0|secondary=0",
	"H10-snapshot-deferred|safe=true|held=0|observed=1|settlements=1|publishes=0|gen=1|owner=1|epoch=1|episode=0|total=0|authorized=false|completed=false|commits=0|containment=0|reservations=0|unretained=0|refused=0|receipts=0|secondary=0",
]

const EXPECTED_ROWS_REST: readonly string[] = [
	"H11-primary-at-cap|safe=true|held=0|observed=0|settlements=0|publishes=0|gen=0|owner=0|epoch=0|episode=0|total=0|authorized=false|completed=false|commits=0|containment=0|reservations=0|unretained=0|refused=0|receipts=128|secondary=1",
	"H12-both-at-cap|safe=true|held=0|observed=0|settlements=0|publishes=0|gen=0|owner=0|epoch=0|episode=0|total=0|authorized=false|completed=false|commits=0|containment=0|reservations=0|unretained=0|refused=0|receipts=128|secondary=128",
	"H13-refused|safe=true|held=0|observed=0|settlements=0|publishes=0|gen=0|owner=0|epoch=0|episode=0|total=0|authorized=false|completed=false|commits=0|containment=0|reservations=0|unretained=0|refused=1|receipts=128|secondary=128",
	"H14-reservations|safe=true|held=0|observed=0|settlements=0|publishes=0|gen=0|owner=0|epoch=0|episode=0|total=0|authorized=false|completed=false|commits=0|containment=0|reservations=1|unretained=0|refused=0|receipts=0|secondary=0",
	"H14-flags|prot1=true|has1=true|has2=false",
	"H15-containment-reconciled|safe=true|held=0|observed=1|settlements=1|publishes=0|gen=1|owner=1|epoch=1|episode=0|total=0|authorized=false|completed=false|commits=0|containment=0|reservations=0|unretained=0|refused=0|receipts=0|secondary=0",
	"H16-containment-foreign-owner|safe=true|held=1|observed=0|settlements=0|publishes=0|gen=1|owner=1|epoch=0|episode=0|total=0|authorized=false|completed=false|commits=0|containment=1|reservations=0|unretained=0|refused=0|receipts=0|secondary=0",
	"H17-containment-stale-pgid|safe=true|held=1|observed=0|settlements=0|publishes=0|gen=1|owner=1|epoch=0|episode=0|total=0|authorized=false|completed=false|commits=0|containment=1|reservations=0|unretained=0|refused=0|receipts=0|secondary=0",
	"H18-completion-authorized|safe=true|held=0|observed=0|settlements=0|publishes=0|gen=1|owner=1|epoch=0|episode=0|total=0|authorized=false|completed=true|commits=1|containment=0|reservations=0|unretained=0|refused=0|receipts=0|secondary=0",
	"H19-completion-blocked-by-hold|safe=true|held=1|observed=0|settlements=0|publishes=0|gen=1|owner=1|epoch=0|episode=0|total=0|authorized=false|completed=false|commits=0|containment=0|reservations=0|unretained=0|refused=0|receipts=0|secondary=0",
	"H20-completion-blocked-by-run|safe=true|held=0|observed=0|settlements=0|publishes=0|gen=1|owner=1|epoch=0|episode=0|total=0|authorized=false|completed=false|commits=0|containment=0|reservations=0|unretained=0|refused=0|receipts=0|secondary=0",
	"H21-stale-commit-refused|safe=true|held=0|observed=0|settlements=0|publishes=0|gen=1|owner=1|epoch=0|episode=0|total=0|authorized=true|completed=false|commits=0|containment=0|reservations=0|unretained=0|refused=0|receipts=0|secondary=0",
	"H22-composed-trace|safe=true|held=1|observed=1|settlements=1|publishes=1|gen=2|owner=2|epoch=1|episode=0|total=1|authorized=false|completed=false|commits=0|containment=1|reservations=1|unretained=0|refused=0|receipts=0|secondary=0",
]
const ALL_EXPECTED: readonly string[] = [...EXPECTED_ROWS, ...EXPECTED_ROWS_REST]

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
mkdirSync(EVIDENCE, { recursive: true })

// STEP 1 — model identity.
const modelText = readFileSync(MODEL, "utf8")
const modelSha = sha256(modelText)
note(`MODEL=${MODEL}`)
note(`MODEL_SHA256=${modelSha}`)
if (modelSha !== EXPECTED_MODEL_SHA256) {
	failures.push(`MODEL IDENTITY: sha256 ${modelSha} != admitted ${EXPECTED_MODEL_SHA256}`)
}

// STEP 2 — no-bypass (static token scan + dafny audit).
const code = codeOnly(modelText)
for (const token of NO_BYPASS_TOKENS) {
	if (token.re.test(code)) failures.push(`NO-BYPASS: forbidden token '${token.name}' present in model code`)
}
const audit = run([DAFNY, "audit", MODEL], REPO)
const auditLine = /Dafny auditor completed with (\d+) findings/.exec(audit.out)
const auditFindings = auditLine ? Number(auditLine[1]) : null
note(`AUDIT_EXIT=${audit.status} AUDIT_FINDINGS=${auditFindings ?? "?"} AUDIT_OUT=${audit.out.trim().slice(-200)}`)
if (auditFindings === null) failures.push(`NO-BYPASS: dafny audit emitted no completion line: ${audit.out.trim().slice(-200)}`)
else if (auditFindings !== 0) failures.push(`NO-BYPASS: dafny audit reported ${auditFindings} finding(s)`)

// STEP 3 — positive pinned verify.
const verify = run([DAFNY, "verify", MODEL], REPO)
const vsum = /Dafny program verifier finished with (\d+) verified, (\d+) errors?/.exec(verify.out)
const verifiedCount = vsum ? Number(vsum[1]) : null
const errorCount = vsum ? Number(vsum[2]) : null
note(`VERIFY_EXIT=${verify.status} VERIFIED=${verifiedCount ?? "?"} ERRORS=${errorCount ?? "?"}`)
if (verify.error) failures.push(`VERIFY: spawn error: ${verify.error}`)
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

// STEP 4 — compile and EXECUTE the exact model through the test-only harness.
let artifactSha = ""
let rows: string[] = []
let distinctRows = 0
let harnessOk = false
let negativeControlOk = false
let compileOut = ""
let execOut = ""
const work = mkdtempSync(join(tmpdir(), "vtk-toca-formal-"))
try {
	copyFileSync(MODEL, join(work, "vtk_toca.terminal-authority.dfy"))
	copyFileSync(HARNESS, join(work, "vtk_toca.execution-harness.dfy"))
	const copiedSha = sha256(readFileSync(join(work, "vtk_toca.terminal-authority.dfy")))
	if (copiedSha !== EXPECTED_MODEL_SHA256) failures.push("EXECUTION: copied model identity differs from conserved model")
	const build = run([DAFNY, "build", "--target:js", "vtk_toca.execution-harness.dfy", "-o", "vtktoca"], work)
	compileOut = build.out
	const artifact = join(work, "vtktoca.js")
	if (build.error) failures.push(`EXECUTION: compile spawn error: ${build.error}`)
	if (!existsSync(artifact)) {
		failures.push(`EXECUTION: compiler produced no artifact: ${build.out.slice(-300)}`)
	} else {
		artifactSha = sha256(readFileSync(artifact))
		const execute = run([BUN, "vtktoca.js"], work)
		execOut = execute.out
		const nonEmpty = execOut
			.split("\n")
			.map((l) => l.replace(/\r$/, ""))
			.filter((l) => l.length > 0)
		note(`EXECUTE_EXIT=${execute.status} ARTIFACT_SHA256=${artifactSha} OUTPUT_ROWS=${nonEmpty.length}`)
		if (execute.error) failures.push(`EXECUTION: run spawn error: ${execute.error}`)
		if (execute.signal) failures.push(`EXECUTION: signalled (${execute.signal})`)
		if (execute.status !== 0) failures.push(`EXECUTION: compiled model exited ${execute.status}`)
		const malformed = nonEmpty.filter((l) => !/^[A-Za-z0-9_.-]+\|/.test(l))
		if (malformed.length > 0) failures.push(`EXECUTION: ${malformed.length} malformed row(s), e.g. ${malformed[0]?.slice(0, 80)}`)
		rows = nonEmpty
		const comparison = compareRows(rows, ALL_EXPECTED)
		harnessOk = comparison.ok
		if (!harnessOk) {
			failures.push(
				`EXECUTION: independent expected map mismatch (missing=${comparison.missing.length} extra=${comparison.extra.length}) ` +
					`missing=[${comparison.missing.slice(0, 3).join(" ; ")}] extra=[${comparison.extra.slice(0, 3).join(" ; ")}]`,
			)
		}
		// Comparator NEGATIVE control: a tampered expected observation MUST be detected.
		const tampered = [...ALL_EXPECTED]
		tampered[0] = `${tampered[0]}-TAMPERED`
		const tamperedResult = compareRows(rows, tampered)
		negativeControlOk = !tamperedResult.ok
		if (!negativeControlOk) failures.push("EXECUTION: comparator negative control did NOT detect a tampered expected row")
		// Input sensitivity: distinct scenarios must produce distinct compiled-model rows.
		distinctRows = new Set(rows).size
		if (distinctRows < 10) failures.push(`EXECUTION: input sensitivity too weak (distinct rows=${distinctRows})`)
	}
	note(`HARNESS_EXPECTED_EQUALITY=${harnessOk ? "EXACT" : "MISMATCH"} NEGATIVE_CONTROL=${negativeControlOk ? "DETECTED" : "MISSED"} DISTINCT_ROWS=${distinctRows}`)
} finally {
	rmSync(work, { recursive: true, force: true })
}

const pass = failures.length === 0
const receiptLines = pass
	? [
			"VTK_TOCA_FORMAL_VERIFY=PASS",
			`MODEL_SHA256=${modelSha}`,
			`VERIFIED=${verifiedCount}`,
			`ERRORS=${errorCount}`,
			"TIMEOUTS=0",
			`AUDIT_FINDINGS=${auditFindings}`,
			"NO_BYPASS_STATIC_SCAN=CLEAN",
			`COMPILED_ARTIFACT_SHA256=${artifactSha}`,
			`EXECUTED_ROWS=${rows.length}`,
			"HARNESS_EXPECTED_EQUALITY=EXACT",
			"HARNESS_NEGATIVE_CONTROL=DETECTED",
			`INPUT_SENSITIVITY_DISTINCT_ROWS=${distinctRows}`,
			`DAFNY_VERSION=${dafnyVersion}`,
			`EXECUTION_RUNTIME=${BUN}`,
			"GATE=tools/formal-verification/verification/vtk_toca.formal-verify.ts",
		]
	: ["VTK_TOCA_FORMAL_VERIFY=FAIL", ...failures.map((f) => `FAILURE=${f}`)]

writeFileSync(RECEIPT, `${receiptLines.join("\n")}\n`)
note(`--- VTK_TOCA_FORMAL_VERIFY --- ${pass ? "PASS" : "FAIL"} failures=${failures.length}`)
for (const f of failures) note(`FAILURE ${f}`)

const logLines = [
	"# ACT-CLINEMM-VTK-TOCA-01 formal-verify gate log",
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
