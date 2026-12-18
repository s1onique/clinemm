// ACT-CLINEMM-VTK-08-C7 W1 — WITNESS CORRESPONDENCE PRODUCER for the registered
// composite `vtk-08-completion-admission` target.
//
// It executes the REAL witness suites (C2/C3/C4/C6 applicable cases) through the
// incumbent vitest runner and writes a receipt that binds:
//   * the frozen C5 model identity (byte-exact);
//   * the producer's own bytes;
//   * the CURRENT witness suite bytes (roster digest);
//   * the PER-CASE outcome of every REGISTERED required case identity.
// A missing, failed, duplicated or unexpected required case is a NON-ZERO exit:
// a runner aggregate exit alone is never sufficient evidence.
//
// Usage: VTK08_EVIDENCE_OUT=<fresh dir> bun tools/formal-verification/verification/vtk08c7.witness-correspondence.ts
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { VTK_08_COMPLETION_ADMISSION_TARGET } from "../gate/kernels"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const APPS = join(REPO, "apps/vscode")
const GATE = "tools/formal-verification/verification/vtk08c7.witness-correspondence.ts"

const sha256 = (value: string | Buffer): string => createHash("sha256").update(value).digest("hex")

interface VitestAssertion {
	readonly title?: string
	readonly status?: string
}
interface VitestFileResult {
	readonly name?: string
	readonly assertionResults?: readonly VitestAssertion[]
}
interface VitestReport {
	readonly numTotalTests?: number
	readonly numFailedTests?: number
	readonly testResults?: readonly VitestFileResult[]
}

const lines: string[] = []
const failures: string[] = []
const target = VTK_08_COMPLETION_ADMISSION_TARGET
const outDir = (process.env.VTK08_EVIDENCE_OUT ?? "").trim()
if (outDir.length === 0) {
	process.stderr.write("VTK08_EVIDENCE_OUT is not set: a fresh evidence destination is required\n")
	process.exit(2)
}
mkdirSync(outDir, { recursive: true })
const receiptPath = join(outDir, "witness-correspondence-receipt.txt")

const modelText = readFileSync(join(REPO, target.model), "utf8")
lines.push(`VTK08C7_MODEL_SHA256=${sha256(modelText)}`)
lines.push(`VTK08C7_GATE_SHA256=${sha256(readFileSync(join(REPO, GATE)))}`)
lines.push(`VTK08C7_GATE=${GATE}`)
if (sha256(modelText) !== target.modelSha256) {
	failures.push(`MODEL_IDENTITY: ${sha256(modelText)} != frozen ${target.modelSha256}`)
}

// Roster digest over the CURRENT bytes of every REGISTERED witness suite.
const rosterLines = target.witnessSuites.map((s) => `${s.suite}=${sha256(readFileSync(join(REPO, s.suite)))}`)
lines.push(`VTK08C7_WITNESS_ROSTER_DIGEST=${sha256(rosterLines.join("\n"))}`)

const jsonPath = join(outDir, "witness-vitest.json")
const suiteArgs = target.witnessSuites.map((s) => s.suite.replace(/^apps\/vscode\//, ""))
const run = spawnSync(
	process.execPath,
	["x", "vitest", "run", "--config", "vitest.config.ts", "--reporter=json", `--outputFile=${jsonPath}`, ...suiteArgs],
	{ cwd: APPS, encoding: "utf8", env: { ...process.env, NO_COLOR: "1" } },
)
writeFileSync(join(outDir, "witness-vitest.log"), `${run.stdout ?? ""}${run.stderr ?? ""}`, "utf8")
const vitestExit = typeof run.status === "number" ? run.status : 1
lines.push(`VTK08C7_WITNESS_VITEST_EXIT=${vitestExit}`)
if (run.status !== 0) failures.push(`VITEST_EXIT: ${String(run.status)}`)

let report: VitestReport = {}
try {
	report = JSON.parse(readFileSync(jsonPath, "utf8")) as VitestReport
} catch (error) {
	failures.push(`VITEST_REPORT: unreadable/absent JSON report: ${error instanceof Error ? error.message : String(error)}`)
}

const files = report.testResults ?? []
let totalFailedTests = 0
const suiteCounts: string[] = []
const caseLines: string[] = []
let requiredPassed = 0
let requiredFailed = 0
for (const suite of target.witnessSuites) {
	const base = suite.suite.split("/").pop()!
	const fileResult = files.find((f) => (f.name ?? "").endsWith(base))
	let passed = 0
	for (const id of suite.requiredCaseIds) {
		const matches = (fileResult?.assertionResults ?? []).filter((a) => {
			const lead = (a.title ?? "").split(" — ")[0]?.trim() ?? ""
			return lead === id
		})
		const key = `VTK08C7_CASE_${id.replace(/[^A-Za-z0-9]/g, "_").toUpperCase()}`
		if (matches.length !== 1) {
			failures.push(`CASE_IDENTITY: ${id} matched ${matches.length} test(s) in ${base}; exactly one is required`)
			requiredFailed += 1
			caseLines.push(`${key}=FAIL`)
			continue
		}
		if (matches[0]!.status !== "passed") {
			failures.push(`CASE_STATUS: ${id} status=${String(matches[0]!.status)} in ${base}`)
			requiredFailed += 1
			caseLines.push(`${key}=FAIL`)
			continue
		}
		passed += 1
		requiredPassed += 1
		caseLines.push(`${key}=PASS`)
	}
	suiteCounts.push(`${base}=${passed}/${suite.requiredCaseIds.length}`)
	if (fileResult === undefined) {
		failures.push(`SUITE_ABSENT: ${base} produced no result in the vitest report`)
	}
}
// Any failing test in the executed suites is a failure even if not a required id.
for (const f of files) {
	for (const a of f.assertionResults ?? []) {
		if (a.status === "failed") totalFailedTests += 1
	}
}
const totalRequired = target.witnessSuites.reduce((n, s) => n + s.requiredCaseIds.length, 0)
lines.push(`VTK08C7_WITNESS_SUITE_COUNTS=${suiteCounts.join(",")}`)
lines.push(`VTK08C7_WITNESS_REQUIRED_PASSED=${requiredPassed}/${totalRequired}`)
lines.push(`VTK08C7_WITNESS_REQUIRED_FAILED=${requiredFailed}`)
lines.push(`VTK08C7_WITNESS_TESTS_TOTAL=${String(report.numTotalTests ?? 0)}`)
lines.push(`VTK08C7_WITNESS_TESTS_FAILED=${String(Math.max(totalFailedTests, report.numFailedTests ?? 0))}`)
if (requiredPassed !== totalRequired || requiredFailed !== 0) {
	failures.push(`ROSTER: ${requiredPassed}/${totalRequired} required cases established, ${requiredFailed} failed`)
}
if (totalFailedTests > 0) failures.push(`SUITE_FAILURES: ${totalFailedTests} failing test(s) in the executed suites`)
/**
 * ACT-CLINEMM-VTK-08-C8 W2 — the producer OBSERVES the committed subject itself.
 * When the canonical gate states the expected subject, a differing observation
 * is a refusal (never an echo of the caller's value).
 */
const gitValue = (args: readonly string[]): string => {
	const r = spawnSync("git", [...args], { cwd: REPO, encoding: "utf8" })
	return r.status === 0 ? (r.stdout ?? "").trim() : "UNAVAILABLE"
}
const subjectHead = gitValue(["rev-parse", "HEAD"])
const subjectTree = gitValue(["rev-parse", "HEAD^{tree}"])
lines.push(`VTK08C7_WITNESS_SUBJECT_HEAD=${subjectHead}`)
lines.push(`VTK08C7_WITNESS_SUBJECT_TREE=${subjectTree}`)
if (!/^[0-9a-f]{40}$/.test(subjectHead) || /^0+$/.test(subjectHead)) failures.push(`SUBJECT_HEAD: ${subjectHead}`)
if (!/^[0-9a-f]{40}$/.test(subjectTree) || /^0+$/.test(subjectTree)) failures.push(`SUBJECT_TREE: ${subjectTree}`)
const expectedHead = (process.env.VTK08_EXPECTED_SUBJECT_HEAD ?? "").trim()
const expectedTree = (process.env.VTK08_EXPECTED_SUBJECT_TREE ?? "").trim()
if (expectedHead.length > 0 && expectedHead !== subjectHead) {
	failures.push(`SUBJECT_HEAD_MISMATCH: observed ${subjectHead} != expected ${expectedHead}`)
}
if (expectedTree.length > 0 && expectedTree !== subjectTree) {
	failures.push(`SUBJECT_TREE_MISMATCH: observed ${subjectTree} != expected ${expectedTree}`)
}
lines.push(...caseLines)
const ok = failures.length === 0
lines.push(`VTK08C7_WITNESS_CORRESPONDENCE=${ok ? "PASS" : "FAIL"}`)
writeFileSync(receiptPath, `${lines.join("\n")}\n`, "utf8")
process.stdout.write(`${lines.join("\n")}\n`)
if (!ok) {
	process.stderr.write(`failures:\n${failures.join("\n")}\n`)
	process.exit(1)
}
process.exit(0)
