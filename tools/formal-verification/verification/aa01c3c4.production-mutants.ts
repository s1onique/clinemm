/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4 — W2 CONCRETE PRODUCTION-MUTATION PRODUCER.
 *
 * Every registered concrete variant is ONE anchored edit to the REAL production
 * module; the REAL registered witness suite is executed through the incumbent
 * vitest runner (JSON reporter). A kill is NEVER inferred from a non-zero exit:
 * the DESIGNATED witness case must be present EXACTLY ONCE with explicit
 * `failed` status and an assertion failure reason at the semantic exit code.
 *
 * The tracked worktree is never left mutated: the exact original bytes are
 * restored after each variant and the final restored baseline is required
 * positive. Source hashes are checked before/after.
 *
 * Usage:
 *   AA01C3C4_EVIDENCE_OUT=<fresh dir> bun tools/formal-verification/verification/aa01c3c4.production-mutants.ts
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const APPS = join(REPO, "apps/vscode")
const GATE = "tools/formal-verification/verification/aa01c3c4.production-mutants.ts"
const sha256 = (v: string | Buffer): string => createHash("sha256").update(v).digest("hex")

const POLICY = "apps/vscode/src/sdk/sdk-tool-policies.ts"
const COORD = "apps/vscode/src/sdk/sdk-interaction-coordinator.ts"
const IDENTITY = "apps/vscode/src/sdk/approval-request-identity.ts"

const E01A = "apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c2.e01a-executor-witness.test.ts"
const RESPONSE = "apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c2.response-ownership.host.test.ts"
const R11P = "apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c3-c1.r11p-parser-boundary.host.test.ts"

interface VariantSpec {
	readonly id: string
	readonly families: readonly string[]
	readonly defect: string
	readonly file: string
	readonly from: string
	readonly to: string
	readonly suite: string
	readonly designatedCase: string
}

const VARIANTS: readonly VariantSpec[] = [
	{
		id: "PM-M01",
		families: ["M01", "M-CAUSAL"],
		defect: "drop host path context on manual-base->ALL composition",
		file: POLICY,
		from: '\t\t\tresolved = commandHostAuthorization({ mode: "manual", ...hostWorkspaceContext })',
		to: '\t\t\tresolved = commandHostAuthorization({ mode: "manual" })',
		suite: E01A,
		designatedCase: "E01-A:",
	},
	{
		id: "PM-M02",
		families: ["M02"],
		defect: "bypass hard-veto/hardened-plan deny short-circuit in the coordinator",
		file: COORD,
		from: "\t\t\tif (commandEval.decision?.kind === \"deny\") {",
		to: "\t\t\tif (false) {",
		suite: E01A,
		designatedCase: "P04-A/C-DENY-A",
	},
	{
		id: "PM-M04",
		families: ["M04", "M14", "M17", "M20"],
		defect: "approval response identity equality always true (stale/foreign accepted)",
		file: IDENTITY,
		from: "\treturn trimmed === expected",
		to: "\treturn true",
		suite: RESPONSE,
		designatedCase: "R16-2:",
	},
	{
		id: "PM-M06",
		families: ["M06"],
		defect: "post-evaluation owner/epoch fence disabled (stale decision consumed)",
		file: COORD,
		from: "\t\t\tif (!ownerUnchangedAfterEvaluation) {",
		to: "\t\t\tif (false) {",
		suite: R11P,
		designatedCase: "R11-P4b",
	},
	{
		id: "PM-M11",
		families: ["M11", "M12"],
		defect: "matching rejection response treated as approval (NO approves)",
		file: COORD,
		from: '\t\tconst approved = responseType === "yesButtonClicked"',
		to: "\t\tconst approved = true",
		suite: E01A,
		designatedCase: "E01-A-NEG",
	},
	{
		id: "PM-M07",
		families: ["M07"],
		defect: "auto-grant path no longer short-circuits (auto ALLOW falls through to a pending ask)",
		file: COORD,
		from: "\t\t\tif (commandEval.approved) {",
		to: "\t\t\tif (false) {",
		suite: E01A,
		designatedCase: "E01-A:",
	},
]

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

const leadToken = (title: string): string => (title.split(" — ")[0] ?? "").trim()

const outDir = resolve((process.env.AA01C3C4_EVIDENCE_OUT ?? "").trim() || ".")
if (!(process.env.AA01C3C4_EVIDENCE_OUT ?? "").trim()) {
	process.stderr.write("AA01C3C4_EVIDENCE_OUT is not set\n")
	process.exit(2)
}
mkdirSync(outDir, { recursive: true })

const git = (args: readonly string[]): string => {
	const r = spawnSync("git", [...args], { cwd: REPO, encoding: "utf8" })
	return r.status === 0 ? (r.stdout ?? "").trim() : ""
}

interface SuiteRun {
	readonly exit: number
	readonly signal: string | null
	readonly timedOut: boolean
	readonly report: VitestReport | null
}

function runSuite(tag: string, suiteRel: string): SuiteRun {
	const jsonPath = join(outDir, `.pm-${tag}.json`)
	const rel = suiteRel.replace(/^apps\/vscode\//, "")
	const r = spawnSync(
		process.execPath,
		["x", "vitest", "run", "--config", "vitest.config.ts", "--reporter=json", `--outputFile=${jsonPath}`, rel],
		{ cwd: APPS, encoding: "utf8", env: { ...process.env, NO_COLOR: "1" }, timeout: 600_000, maxBuffer: 64 * 1024 * 1024 },
	)
	writeFileSync(join(outDir, `.pm-${tag}.log`), `${r.stdout ?? ""}${r.stderr ?? ""}`, "utf8")
	let report: VitestReport | null = null
	try {
		report = JSON.parse(readFileSync(jsonPath, "utf8")) as VitestReport
	} catch {
		report = null
	}
	const code = (r.error as { code?: string } | undefined)?.code
	return {
		exit: typeof r.status === "number" ? r.status : -1,
		signal: r.signal ?? null,
		timedOut: code === "ETIMEDOUT",
		report,
	}
}

function designatedAssertions(report: VitestReport | null, suiteRel: string, prefix: string): VitestAssertion[] {
	const base = suiteRel.split("/").pop()!
	const out: VitestAssertion[] = []
	for (const f of report?.testResults ?? []) {
		if (!(f.name ?? "").split("/").pop()!.includes(base.replace(/\.test\.ts$/, ""))) continue
		for (const a of f.assertionResults ?? []) {
			if (leadToken(a.title ?? "").startsWith(prefix)) out.push(a)
		}
	}
	return out
}

function classifiedFailure(run: SuiteRun, suiteRel: string, prefix: string): { failed: boolean; reason: string } {
	if (run.timedOut) return { failed: false, reason: "TIMEOUT" }
	if (run.signal !== null) return { failed: false, reason: `SIGNAL(${run.signal})` }
	if (run.report === null) return { failed: false, reason: `UNREADABLE_REPORT(exit=${run.exit})` }
	if (run.exit === 0) return { failed: false, reason: "ZERO_EXIT" }
	const matches = designatedAssertions(run.report, suiteRel, prefix)
	if (matches.length !== 1) return { failed: false, reason: `CASE_IDENTITY(${prefix} matched ${matches.length})` }
	const a = matches[0]!
	if (a.status !== "failed") return { failed: false, reason: `CASE_STATUS(${String(a.status)})` }
	const reason = (a.failureMessages ?? []).join(" ").replace(/\s+/g, " ").trim()
	if (reason.length === 0) return { failed: false, reason: "EMPTY_ASSERTION_REASON" }
	return { failed: true, reason: reason.slice(0, 200) }
}

const lines: string[] = []
const detail: string[] = []
const failures: string[] = []
lines.push(`AA01C3C4_PM_GATE=${GATE}`)
lines.push(`AA01C3C4_PM_GATE_SHA256=${sha256(readFileSync(join(REPO, GATE)))}`)
const startHead = git(["rev-parse", "HEAD"])
const startTree = git(["rev-parse", "HEAD^{tree}"])
lines.push(`AA01C3C4_PM_SUBJECT_HEAD=${startHead}`)
lines.push(`AA01C3C4_PM_SUBJECT_TREE=${startTree}`)
detail.push(`SUBJECT_HEAD=${startHead}`, `SUBJECT_TREE=${startTree}`, `GATE=${GATE}`)

// 1. baseline: the unchanged witness suites used by the variants must be positive.
const baselineSuites = [...new Set(VARIANTS.map((v) => v.suite))]
for (const suite of baselineSuites) {
	const run = runSuite("baseline", suite)
	const base = suite.split("/").pop()
	let failed = 0
	for (const f of run.report?.testResults ?? []) for (const a of f.assertionResults ?? []) if (a.status === "failed") failed += 1
	const ok = run.report !== null && run.exit === 0 && failed === 0
	detail.push(`BASELINE suite=${base} exit=${run.exit} failed=${failed} ${ok ? "PASS" : "FAIL"}`)
	if (!ok) failures.push(`BASELINE_NOT_POSITIVE: ${base} exit=${run.exit} failed=${failed}`)
}

// 2. variants
const verdicts: Array<{ id: string; verdict: string }> = []
const originals = new Map<string, string>()
for (const v of VARIANTS) if (!originals.has(v.file)) originals.set(v.file, readFileSync(join(REPO, v.file), "utf8"))
const originalsHash = new Map<string, string>()
for (const [f, t] of originals) originalsHash.set(f, sha256(t))

try {
	for (const v of VARIANTS) {
		const orig = originals.get(v.file)!
		const anchors = orig.split(v.from).length - 1
		if (anchors !== 1) {
			verdicts.push({ id: v.id, verdict: "INVALID_MUTANT" })
			detail.push(`VARIANT ${v.id} VERDICT=INVALID_MUTANT anchor=${anchors}`)
			failures.push(`${v.id}: anchor ${anchors} != 1`)
			continue
		}
		const mutated = orig.replace(v.from, v.to)
		if (sha256(mutated) === sha256(orig)) {
			verdicts.push({ id: v.id, verdict: "INVALID_MUTANT" })
			failures.push(`${v.id}: unchanged digest`)
			continue
		}
		writeFileSync(join(REPO, v.file), mutated, "utf8")
		const readback = readFileSync(join(REPO, v.file), "utf8")
		if (readback !== mutated) failures.push(`${v.id}: readback mismatch`)
		const run = runSuite(v.id, v.suite)
		const c = classifiedFailure(run, v.suite, v.designatedCase)
		const verdict = c.failed ? "KILLED" : "NOT_KILLED"
		verdicts.push({ id: v.id, verdict })
		detail.push(
			`VARIANT ${v.id} FAMILIES=${v.families.join(",")} FILE=${v.file}`,
			`VARIANT ${v.id} DEFECT=${v.defect}`,
			`VARIANT ${v.id} MUTANT_SHA256=${sha256(mutated)}`,
			`VARIANT ${v.id} SUITE=${v.suite}`,
			`VARIANT ${v.id} DESIGNATED=${v.designatedCase}`,
			`VARIANT ${v.id} EXIT=${run.exit}`,
			`VARIANT ${v.id} VERDICT=${verdict}`,
			`VARIANT ${v.id} REASON=${c.reason}`,
		)
		if (!c.failed) failures.push(`${v.id}: NOT_KILLED ${c.reason}`)
		// restore exact original bytes
		writeFileSync(join(REPO, v.file), orig, "utf8")
		const restored = sha256(readFileSync(join(REPO, v.file), "utf8"))
		if (restored !== originalsHash.get(v.file)!) failures.push(`${v.id}: RESTORE_MISMATCH`)
	}
} finally {
	for (const [f, t] of originals) writeFileSync(join(REPO, f), t, "utf8")
}

// 3. restored positive + source conservation
for (const suite of baselineSuites) {
	const run = runSuite("restored", suite)
	let failed = 0
	for (const f of run.report?.testResults ?? []) for (const a of f.assertionResults ?? []) if (a.status === "failed") failed += 1
	const ok = run.report !== null && run.exit === 0 && failed === 0
	detail.push(`RESTORED suite=${suite.split("/").pop()} exit=${run.exit} failed=${failed} ${ok ? "PASS" : "FAIL"}`)
	if (!ok) failures.push(`RESTORED_NOT_POSITIVE: ${suite.split("/").pop()}`)
}
for (const [f, h] of originalsHash) {
	const now = sha256(readFileSync(join(REPO, f), "utf8"))
	if (now !== h) failures.push(`SOURCE_DRIFT: ${f}`)
	detail.push(`SOURCE_CONSERVED file=${f} sha256=${now}`)
}
const endHead = git(["rev-parse", "HEAD"])
const endTree = git(["rev-parse", "HEAD^{tree}"])
if (endHead !== startHead || endTree !== startTree) failures.push(`SUBJECT_DRIFT: ${startHead}/${startTree} -> ${endHead}/${endTree}`)

const killed = verdicts.filter((v) => v.verdict === "KILLED").length
lines.push(`AA01C3C4_PRODUCTION_MUTANT_IDS=${VARIANTS.map((v) => v.id).join(",")}`)
lines.push(`AA01C3C4_PRODUCTION_MUTANTS_KILLED=${killed}/${VARIANTS.length}`)
lines.push(`AA01C3C4_PRODUCTION_MUTANT_FAMILIES=${[...new Set(VARIANTS.flatMap((v) => v.families))].join(",")}`)
const ok = failures.length === 0
lines.push(`AA01C3C4_PRODUCTION_MUTATION_LAYER=${ok ? "PASS" : "FAIL"}`)
if (!ok) lines.push(`FAILURE=PRODUCTION_MUTANTS: ${failures.slice(0, 6).join(" | ")}`)
const detailBytes = Buffer.from(`${detail.join("\n")}\n`, "utf8")
lines.push(`AA01C3C4_PRODUCTION_DETAIL=production-mutants-detail.txt`)
lines.push(`AA01C3C4_PRODUCTION_DETAIL_SHA256=${sha256(detailBytes)}`)
writeFileSync(join(outDir, "production-mutants-detail.txt"), detailBytes)
writeFileSync(join(outDir, "production-mutants-receipt.txt"), `${lines.join("\n")}\n`, "utf8")
process.stdout.write(`${lines.join("\n")}\n`)
if (!ok) {
	process.stderr.write(`\nfailures:\n${failures.join("\n")}\n`)
	process.exit(1)
}
process.exit(0)


