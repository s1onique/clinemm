/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4 — CANONICAL PRODUCTION CORRESPONDENCE PRODUCER.
 *
 * It executes the registered AA suites FRESH through the incumbent vitest runner
 * (JSON reporter), derives EVERY P01–P16 + auxiliary-control status from the
 * ACTUAL named assertions, and refuses a row carried by a missing, skipped,
 * failed or duplicated case identity. For P15 it invokes the incumbent paired
 * committed-projection runner (with a fresh isolated run directory) and requires
 * the real producer+consumer+negative-control qualification.
 *
 * Usage:
 *   AA01C3C4_EVIDENCE_OUT=<fresh dir> bun tools/formal-verification/verification/aa01c3c4.correspondence.ts
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import {
	AA01_CORRESPONDENCE_ROWS,
	AA01_MODEL_PATH,
	AA01_MODEL_SHA256,
	AA01_REQUIRED_ROW_IDS,
	AA01_ROSTER_ROW_IDS,
	AA01_ROSTER_SUITE_PATHS,
	AA01_SUITES,
	type AaRowSpec,
	type AaSuiteKey,
} from "./aa01c3c4.roster"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const APPS = join(REPO, "apps/vscode")
const GATE = "tools/formal-verification/verification/aa01c3c4.correspondence.ts"
const ROSTER = "tools/formal-verification/verification/aa01c3c4.roster.ts"
const sha256 = (value: string | Buffer): string => createHash("sha256").update(value).digest("hex")

const outDir = resolve((process.env.AA01C3C4_EVIDENCE_OUT ?? "").trim() || ".")
if (!(process.env.AA01C3C4_EVIDENCE_OUT ?? "").trim()) {
	process.stderr.write("AA01C3C4_EVIDENCE_OUT is not set: a fresh evidence destination is required\n")
	process.exit(2)
}
mkdirSync(outDir, { recursive: true })

const failures: string[] = []
const lines: string[] = []

interface VitestAssertion {
	readonly title?: string
	readonly status?: string
	readonly failureMessages?: readonly string[]
}
interface VitestFile {
	readonly name?: string
	readonly assertionResults?: readonly VitestAssertion[]
}
interface VitestReport {
	readonly numTotalTests?: number
	readonly numFailedTests?: number
	readonly testResults?: readonly VitestFile[]
}

const git = (args: readonly string[]): string => {
	const r = spawnSync("git", [...args], { cwd: REPO, encoding: "utf8" })
	return r.status === 0 ? (r.stdout ?? "").trim() : "UNAVAILABLE"
}

function runGroup(tag: string, config: "default" | "queue", suiteKeys: readonly AaSuiteKey[]): {
	report: VitestReport | null
	exit: number
} {
	const jsonPath = join(outDir, `vitest-${tag}.json`)
	const suiteArgs = suiteKeys.map((k) => AA01_SUITES[k].path.replace(/^apps\/vscode\//, ""))
	const configArg = config === "queue" ? "vitest.config.aa01c3c3c4c1.ts" : "vitest.config.ts"
	const r = spawnSync(
		process.execPath,
		["x", "vitest", "run", "--config", configArg, "--reporter=json", `--outputFile=${jsonPath}`, ...suiteArgs],
		{ cwd: APPS, encoding: "utf8", env: { ...process.env, NO_COLOR: "1" }, timeout: 900_000, maxBuffer: 64 * 1024 * 1024 },
	)
	writeFileSync(join(outDir, `vitest-${tag}.log`), `${r.stdout ?? ""}${r.stderr ?? ""}`, "utf8")
	const exit = typeof r.status === "number" ? r.status : -1
	let report: VitestReport | null = null
	try {
		report = JSON.parse(readFileSync(jsonPath, "utf8")) as VitestReport
	} catch {
		report = null
	}
	return { report, exit }
}

/** File results indexed by suite basename. */
const byBasename = new Map<string, VitestFile[]>()
function indexReport(tag: string, report: VitestReport | null): void {
	for (const f of report?.testResults ?? []) {
		const base = (f.name ?? "").split("/").pop() ?? ""
		const prev = byBasename.get(base) ?? []
		prev.push(f)
		byBasename.set(base, prev)
	}
}

const leadToken = (title: string): string => (title.split(" — ")[0] ?? "").trim()

// ---- 1. source receipt bindings ----
const modelText = readFileSync(join(REPO, AA01_MODEL_PATH), "utf8")
const modelSha = sha256(modelText)
lines.push(`AA01C3C4_MODEL_SHA256=${modelSha}`)
lines.push(`AA01C3C4_GATE_SHA256=${sha256(readFileSync(join(REPO, GATE)))}`)
lines.push(`AA01C3C4_ROSTER_SHA256=${sha256(readFileSync(join(REPO, ROSTER)))}`)
lines.push(`AA01C3C4_GATE=${GATE}`)
if (modelSha !== AA01_MODEL_SHA256) failures.push(`MODEL_IDENTITY: ${modelSha} != frozen ${AA01_MODEL_SHA256}`)
const suiteDigestLines = AA01_ROSTER_SUITE_PATHS.map((p) => `${p}=${sha256(readFileSync(join(REPO, p)))}`)
lines.push(`AA01C3C4_ROSTER_SUITE_DIGEST=${sha256(suiteDigestLines.join("\n"))}`)

// ---- 2. run the registered suites FRESH ----
const defaultKeys = Object.keys(AA01_SUITES).filter((k) => AA01_SUITES[k as AaSuiteKey].config === "default") as AaSuiteKey[]
const queueKeys = Object.keys(AA01_SUITES).filter((k) => AA01_SUITES[k as AaSuiteKey].config === "queue") as AaSuiteKey[]
const defaultRun = runGroup("default", "default", defaultKeys)
const queueRun = runGroup("queue", "queue", queueKeys)
lines.push(`AA01C3C4_VITEST_DEFAULT_EXIT=${defaultRun.exit}`)
lines.push(`AA01C3C4_VITEST_QUEUE_EXIT=${queueRun.exit}`)
if (defaultRun.exit !== 0) failures.push(`VITEST_DEFAULT_EXIT: ${defaultRun.exit}`)
if (queueRun.exit !== 0) failures.push(`VITEST_QUEUE_EXIT: ${queueRun.exit}`)
if (defaultRun.report === null) failures.push("VITEST_DEFAULT_REPORT: unreadable/absent JSON report")
if (queueRun.report === null) failures.push("VITEST_QUEUE_REPORT: unreadable/absent JSON report")
indexReport("default", defaultRun.report)
indexReport("queue", queueRun.report)

// any failing or skipped assertion in an executed suite is a refusal.
let totalFailed = 0
let totalSkipped = 0
for (const files of byBasename.values()) {
	for (const f of files) {
		for (const a of f.assertionResults ?? []) {
			if (a.status === "failed") totalFailed += 1
			if (a.status === "skipped" || a.status === "pending" || a.status === "todo") totalSkipped += 1
		}
	}
}
lines.push(`AA01C3C4_TESTS_FAILED=${totalFailed}`)
lines.push(`AA01C3C4_TESTS_SKIPPED=${totalSkipped}`)
if (totalFailed > 0) failures.push(`EXECUTED_SUITE_FAILURES: ${totalFailed} failing assertion(s)`)
if (totalSkipped > 0) failures.push(`EXECUTED_SUITE_SKIPPED: ${totalSkipped} skipped assertion(s) in a required suite`)

/** Resolve a required case identity: exactly one assertion, status passed. */
function resolveCase(suiteKey: AaSuiteKey, prefix: string): { ok: boolean; detail: string } {
	const base = AA01_SUITES[suiteKey].path.split("/").pop()!
	const files = byBasename.get(base) ?? []
	const matches: VitestAssertion[] = []
	for (const f of files) {
		for (const a of f.assertionResults ?? []) {
			if (leadToken(a.title ?? "").startsWith(prefix)) matches.push(a)
		}
	}
	if (files.length === 0) return { ok: false, detail: `SUITE_ABSENT(${base})` }
	if (matches.length !== 1) return { ok: false, detail: `CASE_IDENTITY(${prefix} matched ${matches.length} in ${base})` }
	const status = matches[0]!.status
	if (status !== "passed") return { ok: false, detail: `CASE_STATUS(${prefix} status=${String(status)})` }
	return { ok: true, detail: `PASS(${prefix})` }
}

// ---- 3. derive every row verdict from the actual named cases ----
const rowVerdicts: Array<{ id: string; verdict: "PASS" | "FAIL"; detail: string }> = []
const rowDetail: string[] = []
for (const row of AA01_CORRESPONDENCE_ROWS as readonly AaRowSpec[]) {
	if (row.pairedProjection) {
		// handled later via the incumbent paired projection runner
		rowVerdicts.push({ id: row.id, verdict: "FAIL", detail: "paired-projection-pending" })
		continue
	}
	const caseResults = row.cases.map((c) => ({ c, r: resolveCase(c.suite, c.prefix) }))
	const bad = caseResults.filter((x) => !x.r.ok)
	const ok = row.cases.length > 0 && bad.length === 0
	if (!ok) {
		failures.push(`ROW ${row.id}: ${bad.map((b) => b.r.detail).join("; ") || "no cases"}`)
	}
	rowVerdicts.push({ id: row.id, verdict: ok ? "PASS" : "FAIL", detail: ok ? `${row.cases.length} named case(s) passed` : `${bad.length} case failure(s)` })
	rowDetail.push(
		`ROW ${row.id} KIND=${row.kind} DISPOSITION=${row.disposition} VERDICT=${ok ? "PASS" : "FAIL"} CASES=${row.cases
			.map((c) => `${c.suite}:${c.prefix}`)
			.join(",")} PROPERTY=${row.property}`,
	)
}

// ---- 4. P15 / paired committed projection (incumbent paired runner) ----
// The paired runner creates its own fresh isolated run directories under
// `tmp/` and validates the producer artifact against the COMMITTED source
// (requires a clean tracked worktree). It is invoked against the frozen
// subject and its own artifact/negative-control results are recorded.
let pairedQualified = false
let pairedSummary = "not-run"
const tmpRoot = join(REPO, "tmp")
const tmpRootExisted = (() => {
	try {
		readdirSync(tmpRoot)
		return true
	} catch {
		return false
	}
})()
if (!tmpRootExisted) mkdirSync(tmpRoot, { recursive: true })
const tmpBefore = new Set(readdirSync(tmpRoot).filter((n) => n.startsWith("aa01c3c3c2-")))
const pairRun = spawnSync(process.execPath, [join(REPO, "apps/vscode/scripts/run-aa01-c3c3c2-committed-projection-pair.ts")], {
	cwd: REPO,
	encoding: "utf8",
	env: { ...process.env, NO_COLOR: "1" },
	timeout: 900_000,
	maxBuffer: 64 * 1024 * 1024,
})
const pairLog = `${pairRun.stdout ?? ""}${pairRun.stderr ?? ""}`
writeFileSync(join(outDir, "paired-projection.log"), pairLog, "utf8")
const pairExit = typeof pairRun.status === "number" ? pairRun.status : -1
const pairLines = pairLog
	.split("\n")
	.filter((l) => /QUALIFIED|negative\[|consumer status=|producer status=|emitter/i.test(l))
	.slice(0, 40)
// Clean up the runner's own temporary run directories (no root tmp residue).
try {
	for (const name of readdirSync(tmpRoot)) {
		if (name.startsWith("aa01c3c3c2-") && !tmpBefore.has(name)) {
			rmSync(join(tmpRoot, name), { recursive: true, force: true })
		}
	}
} catch {
	/* best effort */
}
pairedQualified = pairExit === 0 && /QUALIFIED: producer\+consumer PASS/.test(pairLog) && /EMITTER QUALIFIED/.test(pairLog)
pairedSummary = `exit=${pairExit} ${pairedQualified ? "QUALIFIED" : "FAILED"}`
lines.push(`AA01C3C4_PAIRED_PROJECTION_EXIT=${pairExit}`)
lines.push(`AA01C3C4_PAIRED_PROJECTION=${pairedQualified ? "QUALIFIED" : "FAILED"}`)
if (!pairedQualified) failures.push(`PAIRED_PROJECTION: exit=${pairExit}`)
for (const l of pairLines) rowDetail.push(`PAIRED ${l}`)
for (const rv of rowVerdicts) {
	if (rv.id === "P15") {
		rv.verdict = pairedQualified ? "PASS" : "FAIL"
		rv.detail = pairedSummary
		rowDetail.push(
			`ROW P15 KIND=required DISPOSITION=ESTABLISHED_REAL_PRODUCTION_SEAM VERDICT=${rv.verdict} CASES=paired-projection-runner PROPERTY=production host adapter and committed webview projection agree`,
		)
	}
}

// ---- 5. subject identity + receipt ----
const subjectHead = git(["rev-parse", "HEAD"])
const subjectTree = git(["rev-parse", "HEAD^{tree}"])
lines.push(`AA01C3C4_SUBJECT_HEAD=${subjectHead}`)
lines.push(`AA01C3C4_SUBJECT_TREE=${subjectTree}`)
if (!/^[0-9a-f]{40}$/.test(subjectHead) || /^0+$/.test(subjectHead)) failures.push(`SUBJECT_HEAD: ${subjectHead}`)
if (!/^[0-9a-f]{40}$/.test(subjectTree) || /^0+$/.test(subjectTree)) failures.push(`SUBJECT_TREE: ${subjectTree}`)
const trackedDirty = git(["status", "--porcelain", "--untracked-files=no"])
if (trackedDirty.length > 0) failures.push(`TRACKED_WORKTREE_DIRTY: ${trackedDirty.split("\n")[0]}`)
const expectedHead = (process.env.AA01_EXPECTED_SUBJECT_HEAD ?? "").trim()
const expectedTree = (process.env.AA01_EXPECTED_SUBJECT_TREE ?? "").trim()
if (expectedHead.length > 0 && expectedHead !== subjectHead) failures.push(`SUBJECT_HEAD_MISMATCH: ${subjectHead} != ${expectedHead}`)
if (expectedTree.length > 0 && expectedTree !== subjectTree) failures.push(`SUBJECT_TREE_MISMATCH: ${subjectTree} != ${expectedTree}`)

const sortedRequired = [...AA01_REQUIRED_ROW_IDS].sort().join(",")
lines.push(`AA01C3C4_REQUIRED_ROW_IDS=${sortedRequired}`)
for (const rv of rowVerdicts) {
	const key = `AA01C3C4_ROW_${rv.id.replace(/[^A-Za-z0-9]/g, "_").toUpperCase()}`
	lines.push(`${key}=${rv.verdict}`)
}
const passedRequired = rowVerdicts.filter((r) => r.verdict === "PASS" && AA01_REQUIRED_ROW_IDS.includes(r.id)).length
lines.push(`AA01C3C4_REQUIRED_PASSED=${passedRequired}/${AA01_REQUIRED_ROW_IDS.length}`)
lines.push(`AA01C3C4_ROW_TOTAL=${AA01_ROSTER_ROW_IDS.length}`)
const ok = failures.length === 0
lines.push(`AA01C3C4_CORRESPONDENCE=${ok ? "PASS" : "FAIL"}`)
if (!ok) lines.push(`FAILURE=CORRESPONDENCE: ${failures.slice(0, 6).join(" | ")}`)

const detailBytes = Buffer.from(`${rowDetail.join("\n")}\n`, "utf8")
lines.push(`AA01C3C4_DETAIL=correspondence-detail.txt`)
lines.push(`AA01C3C4_DETAIL_SHA256=${sha256(detailBytes)}`)
writeFileSync(join(outDir, "correspondence-detail.txt"), detailBytes)
writeFileSync(join(outDir, "correspondence-receipt.txt"), `${lines.join("\n")}\n`, "utf8")
process.stdout.write(`${lines.join("\n")}\n`)
if (!ok) {
	process.stderr.write(`\nfailures:\n${failures.join("\n")}\n`)
	process.exit(1)
}
process.exit(0)


