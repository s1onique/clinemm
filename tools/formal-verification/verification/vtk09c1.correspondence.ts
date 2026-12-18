// ACT-CLINEMM-VTK-09-C1-PUBLICATION-FENCING-CANONICAL-QUALIFICATION-01
// WITNESS-CORRESPONDENCE + EXECUTABLE CORRESPONDENCE producer.
//
// * runs the registered vitest witness roster (real production seams);
// * compiles the frozen model to JS and runs the executable harness;
// * runs the REAL production differential driver;
// * validates the EXACT case population for every subcampaign against an
//   INDEPENDENTLY constructed expected key set (never read from a stream);
// * includes a negative control: a duplicated-index (parent defect) stream that
//   is byte-identical across both sides MUST fail qualification.
//
// Usage: VTK09_EVIDENCE_OUT=<fresh dir> bun tools/formal-verification/verification/vtk09c1.correspondence.ts
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { VTK09_DIFFERENTIAL, VTK09_MODEL, VTK_09_PUBLICATION_FENCING_TARGET } from "../gate/kernels"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const APPS = join(REPO, "apps/vscode")
const GATE = "tools/formal-verification/verification/vtk09c1.correspondence.ts"
const sha256 = (v: string | Buffer): string => createHash("sha256").update(v).digest("hex")

const target = VTK_09_PUBLICATION_FENCING_TARGET
const outDir = (process.env.VTK09_EVIDENCE_OUT ?? "").trim()
if (outDir.length === 0) {
	process.stderr.write("VTK09_EVIDENCE_OUT is not set\n")
	process.exit(2)
}
mkdirSync(outDir, { recursive: true })
const lines: string[] = []
const failures: string[] = []

const IDENTS = ["sA", "sB", "sC"]
const TASKS = ["tA", "tB", "tC"]
const EPOCHS = [3, 4, 5]
const VERSIONS = [99, 100, 101]
const recKey = (i: number, j: number, e: number, v: number): string => `${IDENTS[i]}:${TASKS[j]}:${EPOCHS[e]}:${VERSIONS[v]}`
const recFull = (i: number, j: number, e: number, v: number, s: number): string => `${recKey(i, j, e, v)}:${s}`

// ---- INDEPENDENT expected key sets (from the frozen domain only) ----
function incidentRanges(cb: (i: number, j: number, e: number, v: number) => void): void {
	for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let e = 0; e < 3; e++) for (let v = 0; v < 3; v++) cb(i, j, e, v)
}
function expectedCartesian(): string[] {
	const out: string[] = []
	incidentRanges((ci, cj, ce, cv) => incidentRanges((ri, rj, re, rv) => out.push(`${recKey(ci, cj, ce, cv)}|${recKey(ri, rj, re, rv)}`)))
	return out
}
function expectedEmptyInit(): string[] {
	const out: string[] = []
	incidentRanges((ri, rj, re, rv) => out.push(`EMPTY|${recFull(ri, rj, re, rv, 2)}`))
	return out
}
function expectedInvalidateSeed(): string[] {
	const out: string[] = []
	incidentRanges((ci, cj, ce, cv) => incidentRanges((ri, rj, re, rv) => out.push(`INV:${recKey(ci, cj, ce, cv)}|${recKey(ri, rj, re, rv)}`)))
	return out
}
function expectedReadFence(): string[] {
	const out: string[] = []
	incidentRanges((ri, rj, re, rv) => {
		for (let qi = 0; qi < 3; qi++) for (let qj = 0; qj < 3; qj++) for (let qe = 0; qe < 3; qe++)
			out.push(`${recKey(ri, rj, re, rv)}|${IDENTS[qi]}:${TASKS[qj]}:${EPOCHS[qe]}`)
	})
	return out
}
function expectedLifecycle(): string[] {
	const digits = ["", "0", "1", "2", "3", "4", "5", "6"]
	const out: string[] = []
	for (const c0 of digits) {
		if (c0 === "") { out.push("LIFE:"); continue }
		out.push(`LIFE:${c0}`)
		for (const c1 of digits.slice(1)) {
			out.push(`LIFE:${c0}${c1}`)
			for (const c2 of digits.slice(1)) out.push(`LIFE:${c0}${c1}${c2}`)
		}
	}
	return out
}

function expectedTrace(): string[] {
	const TD = ["A", "B", "U"]
	const out: string[] = ["TRACE:"]
	for (let d1 = 0; d1 < 3; d1++) {
		out.push(`TRACE:${TD[d1]}`)
		for (let d2 = 0; d2 < 3; d2++) out.push(`TRACE:${TD[d1]}${TD[d2]}`)
	}
	return out
}

const keyTwo = (row: string): string => {
	const a = row.indexOf("|")
	const b = row.indexOf("|", a + 1)
	return b >= 0 ? row.slice(0, b) : row
}
const keyFirst = (row: string): string => {
	const a = row.indexOf("|")
	return a >= 0 ? row.slice(0, a) : row
}

interface PopulationResult {
	readonly rows: number
	readonly unique: number
	readonly matched: number
}
function validatePopulation(label: string, expected: string[], modelRows: string[], prodRows: string[], keyFn: (row: string) => string): PopulationResult {
	if (modelRows.length !== expected.length) throw new Error(`${label}: model population ${modelRows.length} != expected ${expected.length}`)
	if (prodRows.length !== expected.length) throw new Error(`${label}: prod population ${prodRows.length} != expected ${expected.length}`)
	const modelMap = new Map<string, string>()
	const prodMap = new Map<string, string>()
	for (const r of modelRows) {
		const k = keyFn(r)
		if (modelMap.has(k)) throw new Error(`${label}: DUPLICATE key in model stream: ${k}`)
		modelMap.set(k, r)
	}
	for (const r of prodRows) {
		const k = keyFn(r)
		if (prodMap.has(k)) throw new Error(`${label}: DUPLICATE key in prod stream: ${k}`)
		prodMap.set(k, r)
	}
	const expSet = new Set(expected)
	if (expSet.size !== expected.length) throw new Error(`${label}: expected key set self-inconsistent`)
	for (const k of expSet) {
		if (!modelMap.has(k)) throw new Error(`${label}: model missing expected key ${k}`)
		if (!prodMap.has(k)) throw new Error(`${label}: prod missing expected key ${k}`)
	}
	for (const k of modelMap.keys()) if (!expSet.has(k)) throw new Error(`${label}: model extra key ${k}`)
	for (const k of prodMap.keys()) if (!expSet.has(k)) throw new Error(`${label}: prod extra key ${k}`)
	let matched = 0
	for (const k of expSet) {
		if (modelMap.get(k) !== prodMap.get(k)) throw new Error(`${label}: OUTPUT MISMATCH at ${k}`)
		matched += 1
	}
	return { rows: expected.length, unique: expSet.size, matched }
}

function spawn(cmd: string, args: string[], cwd: string, env?: Record<string, string>): { status: number; out: string } {
	const r = spawnSync(cmd, args, { cwd, encoding: "utf8", env: { ...process.env, ...(env ?? {}) }, timeout: 1_200_000, maxBuffer: 256 * 1024 * 1024 })
	return { status: typeof r.status === "number" ? r.status : 1, out: `${r.stdout ?? ""}${r.stderr ?? ""}` }
}
function splitSections(text: string): Map<string, string[]> {
	const map = new Map<string, string[]>()
	let cur = ""
	for (const line of text.split("\n")) {
		if (line.trim().length === 0) continue
		if (line.startsWith("#")) {
			cur = line.trim()
			map.set(cur, [])
			continue
		}
		map.get(cur)!.push(line)
	}
	return map
}

// ---- 1. model identity + witness roster ----
const modelText = readFileSync(join(REPO, target.model), "utf8")
const modelSha = sha256(modelText)
lines.push(`VTK09C1_MODEL_SHA256=${modelSha}`)
lines.push(`VTK09C1_GATE_SHA256=${sha256(readFileSync(join(REPO, GATE)))}`)
lines.push(`VTK09C1_GATE=${GATE}`)
if (modelSha !== target.modelSha256) failures.push(`MODEL_IDENTITY: ${modelSha} != frozen ${target.modelSha256}`)
const rosterLines = target.witnessSuites.map((s) => `${s.suite}=${sha256(readFileSync(join(REPO, s.suite)))}`)
lines.push(`VTK09C1_WITNESS_ROSTER_DIGEST=${sha256(rosterLines.join("\n"))}`)

// ---- 2. witness vitest roster ----
const jsonPath = join(outDir, "witness-vitest.json")
const suiteArgs = target.witnessSuites.map((s) => s.suite.replace(/^apps\/vscode\//, ""))
const vt = spawn(process.execPath, ["x", "vitest", "run", "--config", "vitest.config.ts", "--reporter=json", `--outputFile=${jsonPath}`, ...suiteArgs], APPS, { NO_COLOR: "1" })
writeFileSync(join(outDir, "witness-vitest.log"), vt.out, "utf8")
lines.push(`VTK09C1_WITNESS_VITEST_EXIT=${vt.status}`)
if (vt.status !== 0) failures.push(`VITEST_EXIT: ${vt.status}`)
interface VAssert { title?: string; status?: string }
interface VFile { name?: string; assertionResults?: VAssert[] }
interface VReport { numTotalTests?: number; numFailedTests?: number; testResults?: VFile[] }
let report: VReport = {}
try { report = JSON.parse(readFileSync(jsonPath, "utf8")) as VReport } catch (e) { failures.push(`VITEST_REPORT: ${String(e)}`) }
const files = report.testResults ?? []
let reqPassed = 0
let reqFailed = 0
const suiteCounts: string[] = []
const caseLines: string[] = []
for (const suite of target.witnessSuites) {
	const base = suite.suite.split("/").pop()!
	const fr = files.find((f) => (f.name ?? "").endsWith(base))
	let passed = 0
	for (const id of suite.requiredCaseIds) {
		const matches = (fr?.assertionResults ?? []).filter((a) => ((a.title ?? "").split(" — ")[0] ?? "").trim() === id)
		const casePrefix = id.startsWith("VTK09C2-") ? "VTK09C2_CASE_" : "VTK09C1_CASE_"
		const key = `${casePrefix}${id.replace(/[^A-Za-z0-9]/g, "_").toUpperCase()}`
		if (matches.length !== 1 || matches[0]!.status !== "passed") {
			failures.push(`CASE: ${id} matched=${matches.length} status=${String(matches[0]?.status)}`)
			reqFailed += 1
			caseLines.push(`${key}=FAIL`)
			continue
		}
		passed += 1
		reqPassed += 1
		caseLines.push(`${key}=PASS`)
	}
	suiteCounts.push(`${base}=${passed}/${suite.requiredCaseIds.length}`)
	if (fr === undefined) failures.push(`SUITE_ABSENT: ${base}`)
}
const totalRequired = target.witnessSuites.reduce((n, s) => n + s.requiredCaseIds.length, 0)
lines.push(`VTK09C1_WITNESS_SUITE_COUNTS=${suiteCounts.join(",")}`)
lines.push(`VTK09C1_WITNESS_REQUIRED_PASSED=${reqPassed}/${totalRequired}`)
lines.push(`VTK09C1_WITNESS_REQUIRED_FAILED=${reqFailed}`)
lines.push(`VTK09C1_WITNESS_TESTS_TOTAL=${String(report.numTotalTests ?? 0)}`)
lines.push(`VTK09C1_WITNESS_TESTS_FAILED=${String(report.numFailedTests ?? 0)}`)

// ---- 3. compile model harness + run production differential ----
const work = mkdtempSync(join(tmpdir(), "vtk09c1-correspondence-"))
let modelOut = ""
let prodOut = ""
try {
	writeFileSync(join(work, "m.dfy"), modelText, "utf8")
	const build = spawn("dafny", ["build", "--target:js", "m.dfy", "-o", "sweep"], work, { NODE_PATH: join(REPO, "tools/formal-verification/node_modules") })
	if (build.status !== 0) failures.push(`MODEL_BUILD_FAILED: ${build.out.slice(-400)}`)
	const mrun = spawn("node", ["sweep.js"], work, { NODE_PATH: join(REPO, "tools/formal-verification/node_modules") })
	if (mrun.status !== 0) failures.push(`MODEL_RUN_FAILED: ${mrun.out.slice(-400)}`)
	modelOut = mrun.out
	const prun = spawn(process.execPath, [join(REPO, VTK09_DIFFERENTIAL)], REPO)
	if (prun.status !== 0) failures.push(`PROD_RUN_FAILED: ${prun.out.slice(-400)}`)
	prodOut = prun.out
} finally {
	rmSync(work, { recursive: true, force: true })
}
writeFileSync(join(outDir, "model-out.txt"), modelOut, "utf8")
writeFileSync(join(outDir, "prod-out.txt"), prodOut, "utf8")
const modelSec = splitSections(modelOut)
const prodSec = splitSections(prodOut)

const specs: Array<{ label: string; expected: string[]; keyFn: (r: string) => string }> = [
	{ label: "#CARTESIAN", expected: expectedCartesian(), keyFn: keyTwo },
	{ label: "#EMPTY_INIT", expected: expectedEmptyInit(), keyFn: keyTwo },
	{ label: "#INVALIDATE_SEED", expected: expectedInvalidateSeed(), keyFn: keyTwo },
	{ label: "#READ_FENCE", expected: expectedReadFence(), keyFn: keyTwo },
	{ label: "#TRACE", expected: expectedTrace(), keyFn: keyFirst },
	{ label: "#LIFECYCLE", expected: expectedLifecycle(), keyFn: keyFirst },
]
const counts: Record<string, PopulationResult> = {}
for (const s of specs) {
	const m = modelSec.get(s.label) ?? []
	const p = prodSec.get(s.label) ?? []
	try {
		counts[s.label] = validatePopulation(s.label, s.expected, m, p, s.keyFn)
	} catch (e) {
		failures.push(`POPULATION ${s.label}: ${e instanceof Error ? e.message : String(e)}`)
	}
}
const c = counts["#CARTESIAN"]
lines.push(`VTK09C1_CARTESIAN_ROWS=${c?.rows ?? 0}`)
lines.push(`VTK09C1_CARTESIAN_UNIQUE=${c?.unique ?? 0}`)
lines.push(`VTK09C1_CARTESIAN_MATCHED=${c?.matched ?? 0}`)
lines.push(`VTK09C1_EMPTY_INIT_ROWS=${counts["#EMPTY_INIT"]?.rows ?? 0}`)
lines.push(`VTK09C1_INVALIDATE_SEED_ROWS=${counts["#INVALIDATE_SEED"]?.rows ?? 0}`)
lines.push(`VTK09C1_READ_FENCE_ROWS=${counts["#READ_FENCE"]?.rows ?? 0}`)
lines.push(`VTK09C1_TRACE_ROWS=${counts["#TRACE"]?.rows ?? 0}`)
lines.push(`VTK09C2_LIFECYCLE_ROWS=${counts["#LIFECYCLE"]?.rows ?? 0}`)
lines.push(`VTK09C2_LIFECYCLE_UNIQUE=${counts["#LIFECYCLE"]?.unique ?? 0}`)
lines.push(`VTK09C2_LIFECYCLE_MATCHED=${counts["#LIFECYCLE"]?.matched ?? 0}`)
lines.push(`VTK09C1_POST_STATE_MATCHED=${modelOut === prodOut && modelOut.length > 0 ? "YES" : "NO"}`)
if (modelOut !== prodOut) failures.push("STREAM_DIFF: model and production streams are not byte-identical")

// ---- 4. NEGATIVE CONTROL: duplicated-index stream (parent defect) must FAIL ----
const badCartesian: string[] = []
incidentRanges((ci, _cj, ce, cv) => {
	const cur = recKey(ci, ci, ce, cv) // duplicated index: task tied to ident index
	incidentRanges((ri, rj, re, rv) => badCartesian.push(`${cur}|${recKey(ri, rj, re, rv)}|x`))
})
let negRejected = false
try {
	validatePopulation("negative-control", expectedCartesian(), badCartesian, [...badCartesian], keyTwo)
} catch {
	negRejected = true
}
lines.push(`VTK09C1_NEGATIVE_CONTROL=${negRejected ? "REJECTED" : "ACCEPTED_BAD"}`)
if (!negRejected) failures.push("NEGATIVE_CONTROL_NOT_REJECTED: duplicated-index deficient stream was accepted")

// ---- 5. NEGATIVE CONTROL (C2): a TRUNCATED lifecycle stream must FAIL ----
const fullLife = expectedLifecycle()
const truncatedLife = fullLife.slice(0, fullLife.length - 1)
let lifeNegRejected = false
try {
	validatePopulation("lifecycle-negative-control", fullLife, truncatedLife, [...truncatedLife], keyFirst)
} catch {
	lifeNegRejected = true
}
lines.push(`VTK09C2_LIFECYCLE_NEGATIVE_CONTROL=${lifeNegRejected ? "REJECTED" : "ACCEPTED_BAD"}`)
if (!lifeNegRejected) failures.push("LIFECYCLE_NEGATIVE_CONTROL_NOT_REJECTED: truncated lifecycle stream was accepted")

lines.push(...caseLines)
const subject = (a: string[]): string => {
	const r = spawnSync("git", a, { cwd: REPO, encoding: "utf8" })
	return r.status === 0 ? (r.stdout ?? "").trim() : "UNAVAILABLE"
}
lines.push(`VTK09C1_SUBJECT_HEAD=${subject(["rev-parse", "HEAD"])}`)
lines.push(`VTK09C1_SUBJECT_TREE=${subject(["rev-parse", "HEAD^{tree}"])}`)
const ok = failures.length === 0
lines.push(`VTK09C1_CORRESPONDENCE=${ok ? "PASS" : "FAIL"}`)
if (!ok) lines.push(`FAILURE=CORRESPONDENCE: ${failures.slice(0, 6).join(" | ")}`)
writeFileSync(join(outDir, "correspondence-receipt.txt"), `${lines.join("\n")}\n`, "utf8")
writeFileSync(join(outDir, "correspondence-detail.txt"), `${failures.join("\n")}\n`, "utf8")
process.stdout.write(`${lines.join("\n")}\n`)
if (!ok) {
	process.stderr.write(`\nfailures:\n${failures.join("\n")}\n`)
	process.exit(1)
}
process.exit(0)
