// ACT-CLINEMM-VTK-RID-C2 — FAIL-CLOSED FORMAL-VERIFY GATE (G01/G02).
//
// Verification-only tooling: it proves nothing itself. It runs the PINNED
// Dafny toolchain against the byte-conserved C1 model and emits a receipt ONLY
// when every decision passes:
//
//   1. MODEL IDENTITY  model SHA-256 equals the conserved C1 hash
//   2. NO-BYPASS       `dafny audit` completes with 0 findings AND a static scan
//                      of comment-stripped code finds no assume / axiom /
//                      {:verify false} / decreases * / extern
//   3. POSITIVE VERIFY `dafny verify` exits 0 with the admitted 230 verified,
//                      0 errors and no timeout/resource diagnostics
//   4. EXECUTED MODEL  the EXACT model is compiled (`dafny build --target:js`)
//                      through the test-only execution harness, the compiled
//                      artifact is hashed and EXECUTED, its rows are compared
//                      for EXACT equality against an independent expected map,
//                      a comparator negative control proves an intentionally
//                      wrong expectation is detected, and input sensitivity
//                      proves the output changes with input.
//
// The receipt is OVERWRITTEN on every run: PASS markers on success, FAIL on any
// failure (a stale PASS can never survive a failing rerun).
//
// Run from the repository root:
//   ~/.bun/bin/bun tools/formal-verification/verification/vtk_rid.formal-verify.ts

import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { resolveRidEvidenceOut } from "./vtk_rid.evidence-out"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const TOOL = join(REPO, "tools/formal-verification")
const MODEL = join(HERE, "vtk_rid.recovery-attribution.dfy")
const HARNESS = join(HERE, "vtk_rid.execution-harness.dfy")
// ACT-CLINEMM-VTK-RID-C3 — INVOCATION-OWNED destination (no silent fallback to
// the historical ACT-CLINEMM-VTK-RID-C2 evidence tree).
const EVIDENCE = (() => {
	try {
		return resolveRidEvidenceOut(REPO)
	} catch (error) {
		console.error(`FATAL: ${error instanceof Error ? error.message : String(error)}`)
		process.exit(1)
	}
})()
const RECEIPT = join(EVIDENCE, "formal-verify-receipt.txt")
const LOGFILE = join(EVIDENCE, "formal-verify.log")

const EXPECTED_MODEL_SHA256 = "ef09bed8c72dddae7a4c36455b718bf4a335d084d4cb581bb076c5f888c769d6"
const EXPECTED_VERIFIED = 230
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
const EXPECTED_ROWS: readonly string[] = [
	"C1-empty-groups|0",
	"C1-empty-restore|ok=true|same=true|out=(none)|attr=(none)",
	"C1-empty-restore-canonical|(none)",
	"C2-ordinary-groups|1",
	"C2-ordinary-restore|ok=true|same=true|out=Assistant:T[hi]|attr=-",
	"C2-ordinary-restore-canonical|Assistant:T[hi]",
	"C3-recovery-groups|1",
	"C3-recovery-restore|ok=true|same=true|out=User:T[recover now]|attr=ref=ref-A",
	"C3-recovery-restore-canonical|User:T[recover now]",
	"C4-group3-groups|1",
	"C4-group3-restore|ok=true|same=true|out=User:TR[t1=r1];TR[t2=r2];TR[t3=r3]|attr=-",
	"C4-group3-restore-canonical|User:TR[t1=r1];TR[t2=r2];TR[t3=r3]",
	"C5-before-after-groups|3",
	"C5-before-after-restore|ok=true|same=true|out=User:T[recover before]||User:TR[t1=r1];TR[t2=r2];TR[t3=r3]||User:T[recover after]|attr=ref=ref-before;-;ref=ref-after",
	"C5-before-after-restore-canonical|User:T[recover before]||User:TR[t1=r1];TR[t2=r2];TR[t3=r3]||User:T[recover after]",
	"C5-host|User:T[recover before]@ref=ref-before||User:TR[t1=r1];TR[t2=r2];TR[t3=r3]@-||User:T[recover after]@ref=ref-after",
	"C5-emit|2,2,2",
	"C5-wire|User:T[recover before]||User:TR[t1=r1];TR[t2=r2];TR[t3=r3]||User:T[recover after]",
	"W1-vt|false",
	"W2-nel|true",
	"W3-nbsp|false",
	"W4-zwsp|true",
	"W5-padded|true",
	"W6-blank|false",
	"W7-empty|false",
	"F1-foldtool|User",
	"F2-foldassistant|Assistant",
	"F3-eligible|true",
	"F4-ineligible-auth|false",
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
	// A duplicate row makes the counts differ even when the sets agree.
	const sameCount = actual.length === expected.length
	return { ok: sameCount && missing.length === 0 && extra.length === 0, missing, extra }
}

mkdirSync(EVIDENCE, { recursive: true })
const failures: string[] = []

// STEP 1 — model identity.
const modelText = readFileSync(MODEL, "utf8")
const modelSha = sha256(modelText)
note(`MODEL=${MODEL}`)
note(`MODEL_SHA256=${modelSha}`)
if (modelSha !== EXPECTED_MODEL_SHA256) {
	failures.push(`MODEL IDENTITY: sha256 ${modelSha} != conserved ${EXPECTED_MODEL_SHA256}`)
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
let distinctOutputs = 0
let harnessOk = false
let negativeControlOk = false
let compileOut = ""
let execOut = ""
const work = mkdtempSync(join(tmpdir(), "vtk-rid-formal-"))
try {
	copyFileSync(MODEL, join(work, "vtk_rid.recovery-attribution.dfy"))
	copyFileSync(HARNESS, join(work, "vtk_rid.execution-harness.dfy"))
	const copiedSha = sha256(readFileSync(join(work, "vtk_rid.recovery-attribution.dfy")))
	if (copiedSha !== EXPECTED_MODEL_SHA256) failures.push("EXECUTION: copied model identity differs from conserved model")
	const build = run([DAFNY, "build", "--target:js", "vtk_rid.execution-harness.dfy", "-o", "vtkrid"], work)
	compileOut = build.out
	const artifact = join(work, "vtkrid.js")
	if (build.error) failures.push(`EXECUTION: compile spawn error: ${build.error}`)
	if (!existsSync(artifact)) {
		failures.push(`EXECUTION: compiler produced no artifact: ${build.out.slice(-300)}`)
	} else {
		artifactSha = sha256(readFileSync(artifact))
		const execute = run([BUN, "vtkrid.js"], work)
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
		// Input sensitivity: distinct inputs must produce distinct compiled-model outputs.
		const outValues = rows
			.filter((r) => r.includes("|out="))
			.map((r) => r.split("|out=")[1]!.split("|attr=")[0]!)
		distinctOutputs = new Set(outValues).size
		if (distinctOutputs < 3) failures.push(`EXECUTION: input sensitivity too weak (distinct outputs=${distinctOutputs})`)
	}
	note(`HARNESS_EXPECTED_EQUALITY=${harnessOk ? "EXACT" : "MISMATCH"} NEGATIVE_CONTROL=${negativeControlOk ? "DETECTED" : "MISSED"} DISTINCT_OUTPUTS=${distinctOutputs}`)
} finally {
	rmSync(work, { recursive: true, force: true })
}

const pass = failures.length === 0
const receiptLines = pass
	? [
			"VTK_RID_FORMAL_VERIFY=PASS",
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
			`INPUT_SENSITIVITY_DISTINCT_OUTPUTS=${distinctOutputs}`,
			`DAFNY_VERSION=${dafnyVersion}`,
			`EXECUTION_RUNTIME=${BUN}`,
			"GATE=tools/formal-verification/verification/vtk_rid.formal-verify.ts",
		]
	: ["VTK_RID_FORMAL_VERIFY=FAIL", ...failures.map((f) => `FAILURE=${f}`)]

writeFileSync(RECEIPT, `${receiptLines.join("\n")}\n`)
note(`--- VTK_RID_FORMAL_VERIFY --- ${pass ? "PASS" : "FAIL"} failures=${failures.length}`)
for (const f of failures) note(`FAILURE ${f}`)

const logLines = [
	"# ACT-CLINEMM-VTK-RID-C2 formal-verify gate log",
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
