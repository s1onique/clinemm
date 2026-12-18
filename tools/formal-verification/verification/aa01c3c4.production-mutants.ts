/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C1 — ISOLATED PRODUCTION-MUTATION PRODUCER.
 *
 * Supersedes the C3-C4 producer, which had three concrete defects:
 *   1. it WROTE production mutation bytes into the AUTHORITATIVE checkout;
 *   2. it OVERWROTE baseline/restored report filenames ACROSS suites (one
 *      shared `.pm-<tag>.json` name per phase);
 *   3. it accepted ANY non-empty failure message as a kill (overly broad
 *      failure evidence) without a named semantic discriminator.
 *
 * This producer runs every suite in a FRESH DETACHED GIT WORKTREE of the
 * frozen clean subject. The authoritative checkout is NEVER mutated. Dependencies
 * and generated build artifacts are materialised once and import resolution is
 * verified to stay inside the worktree. Raw JSON reports and logs are written
 * with UNIQUE names by variant, phase and suite, and bound into the detail by
 * alias + SHA-256 + run id.
 *
 * A kill is NEVER inferred from a generic non-zero exit. The DESIGNATED witness
 * case must be present EXACTLY ONCE, with status `failed` (never `skipped`),
 * exit 1 (semantic test failure, not compile/setup), no signal/timeout, a
 * readable JSON report, and a failure reason that contains EVERY registered
 * semantic discriminator token for the variant.
 *
 * Usage:
 *   AA01C3C4_EVIDENCE_OUT=<fresh dir> \
 *   AA01C3C4_PM_VARIANTS=PM-M01 \
 *   bun tools/formal-verification/verification/aa01c3c4.production-mutants.ts
 */
import { spawnSync } from "node:child_process"
import { createHash, randomBytes } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import {
	AA01C3C4_PRODUCTION_VARIANTS,
	type Aa01ProductionMutantSpec,
} from "./aa01c3c4.production-mutants.roster"
import {
	classifyKill,
	countFailed,
	countSkipped,
	parseVitestReport,
	suiteGreen,
	type VitestReport,
} from "./aa01c3c4.production-mutants.report"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const GATE = "tools/formal-verification/verification/aa01c3c4.production-mutants.ts"
const ROSTER = "tools/formal-verification/verification/aa01c3c4.production-mutants.roster.ts"
const MODEL = "tools/formal-verification/verification/aa01.auto-approval-authority.dfy"
const sha256 = (v: string | Buffer): string => createHash("sha256").update(v).digest("hex")

/** Workspace node_modules locations mirrored into the worktree (deps, not source). */
const NODE_MODULES_MIRROR = [
	"node_modules",
	"apps/cli",
	"apps/cline-hub",
	"apps/examples/cli-agent",
	"apps/examples/cline-core-cli-agent",
	"apps/examples/code-review-bot",
	"apps/examples/desktop-app",
	"apps/examples/menubar",
	"apps/examples/multi-agent",
	"apps/examples/quickstart",
	"apps/examples/vscode",
	"apps/vscode-rollout",
	"apps/vscode",
	"apps/vscode/testing-platform",
	"apps/vscode/webview-ui",
	"sdk/examples",
	"sdk/packages/agents",
	"sdk/packages/core",
	"sdk/packages/llms",
	"sdk/packages/policy-host",
	"sdk/packages/sdk",
	"sdk/packages/shared",
	"sdk/packages/ui",
	"tools/formal-verification",
]
/** Ignored generated build artifacts mirrored from the frozen subject. */
const GENERATED_MIRROR = ["apps/vscode/src/generated", "apps/vscode/src/shared/proto"]

const VALID_VARIANT_IDS = new Set(AA01C3C4_PRODUCTION_VARIANTS.map((v) => v.id))

const outRaw = (process.env.AA01C3C4_EVIDENCE_OUT ?? "").trim()
if (outRaw.length === 0) {
	process.stderr.write("AA01C3C4_EVIDENCE_OUT is not set\n")
	process.exit(2)
}
const outDir = resolve(outRaw)
mkdirSync(outDir, { recursive: true })
const runId = (process.env.AA01C3C4_PM_RUN_ID ?? "").trim() || randomBytes(8).toString("hex")
if (!/^[A-Za-z0-9._-]+$/.test(runId) || runId === "." || runId === "..") {
	process.stderr.write(`AA01C3C4_PM_RUN_ID is unsafe for path use: ${JSON.stringify(runId)}\n`)
	process.exit(2)
}

/** Optional subset filter (comma separated registered variant ids). */
const filterRaw = (process.env.AA01C3C4_PM_VARIANTS ?? "").trim()
const requestedIds = filterRaw.length > 0 ? filterRaw.split(",").map((s) => s.trim()) : null
const duplicateSelectors = requestedIds === null ? [] : [...new Set(requestedIds.filter((id, i) => requestedIds.indexOf(id) !== i))]
const VARIANTS: readonly Aa01ProductionMutantSpec[] =
	requestedIds === null
		? AA01C3C4_PRODUCTION_VARIANTS
		: AA01C3C4_PRODUCTION_VARIANTS.filter((v) => requestedIds.includes(v.id))

const lines: string[] = []
const detail: string[] = []
const failures: string[] = []
const artifacts: string[] = []
const artifactWritten = new Set<string>()

function writeArtifact(alias: string, filename: string, bytes: Buffer | string): string {
	if (artifactWritten.has(filename)) {
		failures.push(`ARTIFACT_NAME_REUSED: ${filename}`)
		return ""
	}
	if (existsSync(join(outDir, filename))) {
		failures.push(`ARTIFACT_PREEXISTING: ${filename}`)
		return ""
	}
	const buf = typeof bytes === "string" ? Buffer.from(bytes, "utf8") : bytes
	writeFileSync(join(outDir, filename), buf)
	artifactWritten.add(filename)
	const digest = sha256(buf)
	artifacts.push(`ARTIFACT ${alias} file=${filename} sha256=${digest}`)
	return digest
}

const git = (args: readonly string[]): { ok: boolean; out: string } => {
	const r = spawnSync("git", [...args], { cwd: REPO, encoding: "utf8" })
	return { ok: r.status === 0, out: r.status === 0 ? (r.stdout ?? "").trim() : (r.stderr ?? "").trim() }
}

// ---------------------------------------------------------------------------
// 0. Validate the frozen clean subject + requested variant filter.
// ---------------------------------------------------------------------------
if (requestedIds !== null) {
	for (const id of requestedIds) {
		if (!VALID_VARIANT_IDS.has(id)) failures.push(`UNKNOWN_VARIANT_FILTER: ${id}`)
	}
	for (const id of duplicateSelectors) failures.push(`DUPLICATE_VARIANT_SELECTOR: ${id}`)
}
if (existsSync(join(outDir, "production-mutants-receipt.txt"))) {
	failures.push("RUN_OUTPUT_PREEXISTING: production-mutants-receipt.txt")
}
if (existsSync(join(outDir, "production-mutants-detail.txt"))) {
	failures.push("RUN_OUTPUT_PREEXISTING: production-mutants-detail.txt")
}
for (const v of VARIANTS) {
	if ((v.expectedTokens ?? []).length === 0) failures.push(`MISSING_REQUIRED_DISCRIMINATOR_TOKENS: ${v.id}`)
}
const startHead = git(["rev-parse", "HEAD"]).out
const startTree = git(["rev-parse", "HEAD^{tree}"]).out
if (!/^[0-9a-f]{40}$/.test(startHead) || /^0+$/.test(startHead)) failures.push(`SUBJECT_HEAD_INVALID: ${startHead}`)
if (!/^[0-9a-f]{40}$/.test(startTree) || /^0+$/.test(startTree)) failures.push(`SUBJECT_TREE_INVALID: ${startTree}`)
const expectedHead = (process.env.AA01_EXPECTED_SUBJECT_HEAD ?? "").trim()
const expectedTree = (process.env.AA01_EXPECTED_SUBJECT_TREE ?? "").trim()
if (expectedHead.length > 0 && expectedHead !== startHead) failures.push(`SUBJECT_HEAD_MISMATCH: ${startHead} != ${expectedHead}`)
if (expectedTree.length > 0 && expectedTree !== startTree) failures.push(`SUBJECT_TREE_MISMATCH: ${startTree} != ${expectedTree}`)
const initialDirty = git(["status", "--porcelain", "--untracked-files=no"]).out
if (initialDirty.length > 0) failures.push(`TRACKED_WORKTREE_DIRTY: ${initialDirty.split("\n")[0]}`)

lines.push(`AA01C3C4_PM_GATE=${GATE}`)
lines.push(`AA01C3C4_PM_GATE_SHA256=${sha256(readFileSync(join(REPO, GATE)))}`)
lines.push(`AA01C3C4_PM_MODEL_SHA256=${sha256(readFileSync(join(REPO, MODEL)))}`)
lines.push(`AA01C3C4_PM_ROSTER_SHA256=${sha256(readFileSync(join(REPO, ROSTER)))}`)
lines.push(`AA01C3C4_PM_SUBJECT_HEAD=${startHead}`)
lines.push(`AA01C3C4_PM_SUBJECT_TREE=${startTree}`)
lines.push(`AA01C3C4_PM_RUN_ID=${runId}`)
detail.push(`RUN=${runId}`, `SUBJECT_HEAD=${startHead}`, `SUBJECT_TREE=${startTree}`, `GATE=${GATE}`)

function abort(): never {
	lines.push("AA01C3C4_PRODUCTION_MUTATION_LAYER=FAIL")
	lines.push("AA01C3C4_PRODUCER_ABORT=1")
	lines.push(`FAILURE=PRODUCTION_MUTANTS: ${failures.slice(0, 8).join(" | ")}`)
	writeFileSync(join(outDir, "production-mutants-preflight.log"), `${lines.join("\n")}\n`, "utf8")
	process.stderr.write(`${lines.join("\n")}\n`)
	process.exit(1)
}

if (failures.length > 0) abort()
if (VARIANTS.length === 0) {
	failures.push("NO_VARIANTS_SELECTED")
	abort()
}

// ---------------------------------------------------------------------------
// 1. Materialise an isolated detached worktree of the frozen clean subject.
// ---------------------------------------------------------------------------
const worktreeRoot = join(REPO, ".worktrees")
mkdirSync(worktreeRoot, { recursive: true })
const wtPath = join(worktreeRoot, `aa01c3c4-pm-${runId}`)
const addWt = git(["worktree", "add", "--detach", wtPath, startHead])
if (!addWt.ok) {
	failures.push(`WORKTREE_ADD_FAILED: ${addWt.out.split("\n")[0]}`)
	abort()
}
const cleanupWt = (): void => {
	// Remove ONLY the worktree we created, never the shared repo or other
	// worktrees. Never run a global `git worktree prune` or a broad rm.
	if (existsSync(wtPath)) git(["worktree", "remove", "--force", wtPath])
	if (existsSync(wtPath)) rmSync(wtPath, { recursive: true, force: true })
}
// Scoped cleanup even on an unexpected error: remove only the owned worktree.
process.on("uncaughtException", (error) => {
	try {
		cleanupWt()
	} catch {
		// best effort
	}
	process.stderr.write(`UNCAUGHT: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`)
	process.exit(1)
})

const wtHead = git(["-C", wtPath, "rev-parse", "HEAD"]).out
const wtTree = git(["-C", wtPath, "rev-parse", "HEAD^{tree}"]).out
if (wtHead !== startHead || wtTree !== startTree) {
	failures.push(`WORKTREE_IDENTITY: ${wtHead}/${wtTree} != ${startHead}/${startTree}`)
	cleanupWt()
	abort()
}
if (git(["-C", wtPath, "status", "--porcelain", "--untracked-files=no"]).out.length > 0) {
	failures.push("WORKTREE_DIRTY_AFTER_CHECKOUT")
	cleanupWt()
	abort()
}

// Mirror node_modules (dependencies) as symlinks; mirror generated build
// artifacts as real copies with verified digest (they are not source).
for (const rel of NODE_MODULES_MIRROR) {
	const src = join(REPO, rel, "node_modules")
	if (!existsSync(src)) continue
	const dst = join(wtPath, rel, "node_modules")
	if (existsSync(dst)) continue
	mkdirSync(dirname(dst), { recursive: true })
	symlinkSync(src, dst)
}
const generatedDigest = (root: string): string => {
	const acc: string[] = []
	for (const rel of GENERATED_MIRROR) {
		const dir = join(root, rel)
		if (!existsSync(dir)) continue
		const walk = (d: string): void => {
			for (const entry of readdirSync(d, { withFileTypes: true })) {
				const p = join(d, entry.name)
				if (entry.isDirectory()) walk(p)
				else acc.push(`${p.slice(root.length)}=${sha256(readFileSync(p))}`)
			}
		}
		walk(dir)
	}
	acc.sort()
	return sha256(acc.join("\n"))
}
for (const rel of GENERATED_MIRROR) {
	const src = join(REPO, rel)
	const dst = join(wtPath, rel)
	if (!existsSync(src) || existsSync(dst)) continue
	spawnSync("cp", ["-R", src, dst], { cwd: REPO })
}
if (generatedDigest(REPO) !== generatedDigest(wtPath)) {
	failures.push("GENERATED_MIRROR_DIGEST_MISMATCH")
	cleanupWt()
	abort()
}

// Verify import resolution stays inside the worktree: the mutated production
// module must be a real file whose realpath is under the worktree (never a
// symlink back to the authoritative checkout).
const realpathOf = (p: string): string => spawnSync("realpath", [p], { encoding: "utf8" }).stdout.trim()
const wtReal = realpathOf(wtPath)
/** Per-variant pre-write containment: the targeted module must be a real
 *  regular file INSIDE the isolated worktree (never a symlink back to the
 *  authoritative checkout or a stale build). */
for (const v of VARIANTS) {
	const target = join(wtPath, v.file)
	const targetReal = realpathOf(target)
	if (!targetReal.startsWith(`${wtReal}/`)) {
		failures.push(`IMPORT_ESCAPE: ${v.id} ${v.file} resolves to ${targetReal}`)
		continue
	}
	const lst = spawnSync("ls", ["-l", target], { encoding: "utf8" }).stdout
	if (lst.startsWith("l")) failures.push(`IMPORT_SYMLINK: ${v.id} ${v.file} is a symlink`)
}

interface SuiteRun {
	readonly exit: number
	readonly signal: string | null
	readonly timedOut: boolean
	readonly report: VitestReport | null
}

function runSuite(aliasStem: string, suiteRel: string): SuiteRun {
	const reportFile = `pm-${runId}-${aliasStem}-report.json`
	const logFile = `pm-${runId}-${aliasStem}.log`
	const scratch = join(wtPath, ".pm-reports")
	mkdirSync(scratch, { recursive: true })
	const reportPath = join(scratch, reportFile)
	const rel = suiteRel.replace(/^apps\/vscode\//, "")
	const r = spawnSync(
		process.execPath,
		["x", "vitest", "run", "--config", "vitest.config.ts", "--reporter=json", `--outputFile=${reportPath}`, rel],
		{
			cwd: join(wtPath, "apps/vscode"),
			encoding: "utf8",
			env: { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0" },
			timeout: 900_000,
			maxBuffer: 64 * 1024 * 1024,
		},
	)
	const log = `${r.stdout ?? ""}${r.stderr ?? ""}`
	writeArtifact(`LOG:${aliasStem}`, logFile, log)
	let report: VitestReport | null = null
	try {
		report = parseVitestReport(readFileSync(reportPath))
	} catch {
		report = null
	}
	if (existsSync(reportPath)) {
		writeArtifact(`REPORT:${aliasStem}`, reportFile, readFileSync(reportPath))
	} else {
		failures.push(`REPORT_MISSING: ${reportFile}`)
	}
	const code = (r.error as { code?: string } | undefined)?.code
	return {
		exit: typeof r.status === "number" ? r.status : -1,
		signal: r.signal ?? null,
		timedOut: code === "ETIMEDOUT",
		report,
	}
}

const baselineSuites = [...new Set(VARIANTS.map((v) => v.suite))]
/** Every designated case identity for all variants sharing a suite. */
const requiredPrefixesFor = (suite: string): string[] =>
	[...new Set(VARIANTS.filter((v) => v.suite === suite).map((v) => v.designatedCase))]

// 2. Baseline: unchanged witnesses are green in the isolated worktree.
for (const suite of baselineSuites) {
	const base = suite.split("/").pop()!
	const run = runSuite(`baseline-${base}`, suite)
	const green = suiteGreen(run, suite, requiredPrefixesFor(suite), runId)
	detail.push(`BASELINE suite=${base} exit=${run.exit} failed=${countFailed(run.report)} skipped=${countSkipped(run.report)} ${green.ok ? "PASS" : "FAIL"}`)
	if (!green.ok) failures.push(`BASELINE_NOT_POSITIVE: ${base} (${green.why})`)
}

// 3. Variants: each registered edit is applied in the ISOLATED worktree only.
const originals = new Map<string, string>()
for (const v of VARIANTS) if (!originals.has(v.file)) originals.set(v.file, readFileSync(join(wtPath, v.file), "utf8"))
const originalHashes = new Map<string, string>()
for (const [f, t] of originals) originalHashes.set(f, sha256(t))

const verdicts: Array<{ id: string; verdict: string }> = []
try {
	for (const v of VARIANTS) {
		const orig = originals.get(v.file)!
		const anchors = orig.split(v.from).length - 1
		if (anchors !== 1) {
			verdicts.push({ id: v.id, verdict: "INVALID_MUTANT" })
			detail.push(`VARIANT ${v.id} VERDICT=INVALID_MUTANT`)
			failures.push(`${v.id}: anchor ${anchors} != 1`)
			continue
		}
		const mutated = orig.replace(v.from, v.to)
		const mutantSha = sha256(mutated)
		if (mutantSha === sha256(orig)) {
			verdicts.push({ id: v.id, verdict: "INVALID_MUTANT" })
			failures.push(`${v.id}: unchanged digest`)
			continue
		}
		writeFileSync(join(wtPath, v.file), mutated, "utf8")
		const readback = readFileSync(join(wtPath, v.file), "utf8")
		if (readback !== mutated) failures.push(`${v.id}: readback mismatch`)
		// The authoritative checkout copy MUST remain immutable.
		const mainCopySha = sha256(readFileSync(join(REPO, v.file), "utf8"))
		if (mainCopySha !== originalHashes.get(v.file)!) failures.push(`${v.id}: AUTHORITATIVE_SOURCE_DRIFT`)

		const run = runSuite(`variant-${v.id}-mutant`, v.suite)
		const kill = classifyKill(run, { ...v, runId })
		const verdict = kill.killed ? "KILLED" : "NOT_KILLED"
		verdicts.push({ id: v.id, verdict })
		detail.push(
			`VARIANT ${v.id} FAMILIES=${v.families.join(",")}`,
			`VARIANT ${v.id} FILE=${v.file}`,
			`VARIANT ${v.id} DEFECT=${v.defect}`,
			`VARIANT ${v.id} ORIGINAL_SHA256=${originalHashes.get(v.file)!}`,
			`VARIANT ${v.id} MUTANT_SHA256=${mutantSha}`,
			`VARIANT ${v.id} WITNESS_SHA256=${sha256(readFileSync(join(wtPath, v.suite)))}`,
			`VARIANT ${v.id} SUITE=${v.suite}`,
			`VARIANT ${v.id} DESIGNATED=${v.designatedCase}`,
			`VARIANT ${v.id} EXIT=${run.exit}`,
			`VARIANT ${v.id} VERDICT=${verdict}`,
			`VARIANT ${v.id} REASON=${kill.reason}`,
		)
		if (!kill.killed) failures.push(`${v.id}: NOT_KILLED ${kill.reason}`)

		// Restore the isolated original bytes and confirm exact conservation.
		writeFileSync(join(wtPath, v.file), orig, "utf8")
		const restored = sha256(readFileSync(join(wtPath, v.file), "utf8"))
		if (restored !== originalHashes.get(v.file)!) failures.push(`${v.id}: RESTORE_MISMATCH`)
	}
} finally {
	try {
		for (const [f, t] of originals) writeFileSync(join(wtPath, f), t, "utf8")
	} catch {
		// best effort: the worktree is removed regardless
	}
}

// 4. Restoration: the unchanged witnesses are green again in the worktree.
for (const suite of baselineSuites) {
	const base = suite.split("/").pop()!
	const run = runSuite(`restore-${base}`, suite)
	const green = suiteGreen(run, suite, requiredPrefixesFor(suite), runId)
	detail.push(`RESTORED suite=${base} exit=${run.exit} failed=${countFailed(run.report)} skipped=${countSkipped(run.report)} ${green.ok ? "PASS" : "FAIL"}`)
	if (!green.ok) failures.push(`RESTORED_NOT_POSITIVE: ${base} (${green.why})`)
}

// 5. Source conservation + cleanup of the owned worktree.
const endHead = git(["rev-parse", "HEAD"]).out
const endTree = git(["rev-parse", "HEAD^{tree}"]).out
if (endHead !== startHead || endTree !== startTree) failures.push(`SUBJECT_DRIFT: ${startHead}/${startTree} -> ${endHead}/${endTree}`)
for (const [f, h] of originalHashes) {
	const now = sha256(readFileSync(join(REPO, f), "utf8"))
	if (now !== h) failures.push(`SOURCE_DRIFT: ${f}`)
}
for (const f of new Set(VARIANTS.map((v) => v.file))) {
	detail.push(`SOURCE_CONSERVED file=${f} sha256=${sha256(readFileSync(join(REPO, f), "utf8"))}`)
}
cleanupWt()
if (existsSync(wtPath)) failures.push(`WORKTREE_LEAK: ${wtPath}`)

const killed = verdicts.filter((v) => v.verdict === "KILLED").length
lines.push(`AA01C3C4_PRODUCTION_MUTANT_IDS=${VARIANTS.map((v) => v.id).join(",")}`)
lines.push(`AA01C3C4_PRODUCTION_MUTANTS_KILLED=${killed}/${VARIANTS.length}`)
lines.push(`AA01C3C4_PRODUCTION_MUTANT_FAMILIES=${[...new Set(VARIANTS.flatMap((v) => v.families))].join(",")}`)
const ok = failures.length === 0
lines.push(`AA01C3C4_PRODUCTION_MUTATION_LAYER=${ok ? "PASS" : "FAIL"}`)
if (!ok) lines.push(`FAILURE=PRODUCTION_MUTANTS: ${failures.slice(0, 6).join(" | ")}`)
for (const a of artifacts) {
	const parts = /^ARTIFACT (\S+) file=(\S+) sha256=([0-9a-f]{64})$/.exec(a)
	if (parts !== null) detail.push(`ARTIFACT ${parts[1]} file=${parts[2]} sha256=${parts[3]}`)
}
const detailBytes = Buffer.from(`${detail.join("\n")}\n`, "utf8")
lines.push("AA01C3C4_PRODUCTION_DETAIL=production-mutants-detail.txt")
lines.push(`AA01C3C4_PRODUCTION_DETAIL_SHA256=${sha256(detailBytes)}`)
writeFileSync(join(outDir, "production-mutants-detail.txt"), detailBytes)
writeFileSync(join(outDir, "production-mutants-receipt.txt"), `${lines.join("\n")}\n`, "utf8")
process.stdout.write(`${lines.join("\n")}\n`)
if (!ok) {
	process.stderr.write(`\nfailures:\n${failures.join("\n")}\n`)
	process.exit(1)
}
process.exit(0)
