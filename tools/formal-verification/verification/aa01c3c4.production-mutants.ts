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
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import {
	AA01C3C4_AGENTS_DIST_ALLOWED_DEEP,
	AA01C3C4_AGENTS_DIST_FORBIDDEN,
	AA01C3C4_AGENTS_SOURCE_CONFIG,
	AA01C3C4_AGENTS_SOURCE_ENTRY,
	AA01C3C4_AGENTS_SOURCE_RUNTIME,
	AA01C3C4_PRODUCTION_VARIANTS,
	AA01C3C4_SOURCE_BOUND_SUITES,
	aa01c3c4SuiteSourceBindingConfig,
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
// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C1: a variant mutating source OUTSIDE
// apps/vscode (`@cline/agents`) is UNOBSERVED unless its package name is bound
// to the OWNED worktree's source. Fail closed on any registered cross-package
// variant without the registered binding config, and on any config other than
// the one registered binding config.
//
// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C2: the binding is a SUITE property.
// The single shared authority is `AA01C3C4_SOURCE_BOUND_SUITES`; every variant
// in a source-bound suite runs under the registered binding config in EVERY
// phase (baseline / variant / restoration), and a variant that declares a
// different (or unregistered) config is refused.
for (const suite of AA01C3C4_SOURCE_BOUND_SUITES) {
	if (aa01c3c4SuiteSourceBindingConfig(suite) !== AA01C3C4_AGENTS_SOURCE_CONFIG) {
		failures.push(`UNREGISTERED_SUITE_BINDING_CONFIG: ${suite}`)
	}
}
for (const v of AA01C3C4_PRODUCTION_VARIANTS) {
	if (v.vitestConfig !== undefined && v.vitestConfig !== AA01C3C4_AGENTS_SOURCE_CONFIG) {
		failures.push(`UNREGISTERED_VITEST_CONFIG: ${v.id} ${v.vitestConfig}`)
	}
	const suiteCfg = aa01c3c4SuiteSourceBindingConfig(v.suite)
	if (v.vitestConfig !== undefined && v.vitestConfig !== suiteCfg) {
		failures.push(`VARIANT_SUITE_BINDING_CONFLICT: ${v.id} ${String(v.vitestConfig)} != ${String(suiteCfg)}`)
	}
	if (suiteCfg === null && !v.file.startsWith("apps/vscode/")) {
		failures.push(`CROSS_PACKAGE_VARIANT_UNBOUND: ${v.id} ${v.file}`)
	}
}
/** One Vitest config per suite: baseline, variant and restoration MUST share it. */
const suiteConfigs = new Map<string, string | null>()
for (const v of VARIANTS) {
	const cfg = aa01c3c4SuiteSourceBindingConfig(v.suite)
	const seen = suiteConfigs.get(v.suite)
	if (seen !== undefined && seen !== cfg) failures.push(`SUITE_CONFIG_CONFLICT: ${v.suite}`)
	suiteConfigs.set(v.suite, cfg)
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

// ---------------------------------------------------------------------------
// 1b. Cross-package SOURCE BINDING containment (ACT-...-C2-C2-C1).
//
// The binding config, the `@cline/agents` entry and the agent runtime must all
// be REAL REGULAR FILES inside the OWNED worktree carrying the frozen
// pre-mutation bytes. The binding config is derived from its own location, so
// a mismatch here means the selected source cannot be bound faithfully.
// ---------------------------------------------------------------------------
const bindingConfigs = [...new Set([...suiteConfigs.values()].filter((c): c is string => c !== null))]
const bindingFailures: string[] = []
const isSymlink = (p: string): boolean => spawnSync("ls", ["-l", p], { encoding: "utf8" }).stdout.startsWith("l")
const sameBytesAsFrozen = (rel: string): boolean => {
	const wtFile = join(wtPath, rel)
	const frozen = join(REPO, rel)
	return existsSync(wtFile) && existsSync(frozen) && sha256(readFileSync(wtFile)) === sha256(readFileSync(frozen))
}
for (const cfgRel of bindingConfigs) {
	const p = join(wtPath, cfgRel)
	if (!existsSync(p)) {
		bindingFailures.push(`BINDING_CONFIG_MISSING: ${cfgRel}`)
		continue
	}
	if (isSymlink(p)) bindingFailures.push(`BINDING_CONFIG_SYMLINK: ${cfgRel}`)
	if (!realpathOf(p).startsWith(`${wtReal}/`)) bindingFailures.push(`BINDING_CONFIG_ESCAPE: ${cfgRel}`)
	if (!sameBytesAsFrozen(cfgRel)) bindingFailures.push(`BINDING_CONFIG_FROZEN_MISMATCH: ${cfgRel}`)
}
for (const v of VARIANTS) {
	if (v.vitestConfig === undefined) continue
	for (const rel of [AA01C3C4_AGENTS_SOURCE_ENTRY, AA01C3C4_AGENTS_SOURCE_RUNTIME]) {
		const p = join(wtPath, rel)
		if (!existsSync(p)) {
			bindingFailures.push(`BINDING_SOURCE_MISSING: ${v.id} ${rel}`)
			continue
		}
		if (isSymlink(p)) bindingFailures.push(`BINDING_SOURCE_SYMLINK: ${v.id} ${rel}`)
		const rp = realpathOf(p)
		if (!rp.startsWith(`${wtReal}/`)) bindingFailures.push(`BINDING_SOURCE_ESCAPE: ${v.id} ${rel} -> ${rp}`)
		if (!sameBytesAsFrozen(rel)) bindingFailures.push(`BINDING_SOURCE_FROZEN_MISMATCH: ${v.id} ${rel}`)
	}
}
if (bindingFailures.length > 0) {
	failures.push(...bindingFailures.slice(0, 8))
	cleanupWt()
	abort()
}

interface SuiteRun {
	readonly exit: number
	readonly signal: string | null
	readonly timedOut: boolean
	readonly report: VitestReport | null
}

/**
 * Per-phase binding identity (ACT-...-C2-C2-C1): the effective config, the
 * `@cline/agents` source entry and the expected runtime source digest for the
 * phase. Identical config/alias/entry across baseline / variant / restoration.
 */
interface SuiteBinding {
	readonly configRel: string
	readonly configSha: string
	readonly entryRel: string
	readonly entryDigest: string
	readonly runtimeRel: string
	readonly runtimeDigest: string
}

interface LoadTraceRecord {
	readonly role?: string
	readonly path?: string
	readonly sha256?: string
}

/**
 * Validate the ACTUAL Vite loader trace of one phase: the owned worktree's
 * `sdk/packages/agents/src/agent-runtime.ts` and `index.ts` must be the ONLY
 * runtime/entry modules loaded, with the phase's expected source digests, and
 * no `dist/index.js` / `dist/agent-runtime.js` identity may load at all.
 */
function bindPhase(aliasStem: string, suiteBinding: SuiteBinding, scratch: string, argv: readonly string[]): void {
	const expectedCwd = "apps/vscode"
	const tracePath = join(scratch, `load-trace-${aliasStem}.json`)
	detail.push(
		`BINDING phase=${aliasStem} config=${suiteBinding.configRel} config_sha256=${suiteBinding.configSha} entry=${suiteBinding.entryRel} entry_sha256=${suiteBinding.entryDigest} cwd=${expectedCwd} argv_sha256=${sha256(JSON.stringify(argv))}`,
	)
	if (!existsSync(tracePath)) {
		failures.push(`BINDING_TRACE_MISSING: ${aliasStem}`)
		return
	}
	const raw = readFileSync(tracePath)
	writeArtifact(`TRACE:${aliasStem}`, `pm-${runId}-${aliasStem}-load-trace.json`, raw)
	let parsed: { records?: unknown } | null = null
	try {
		parsed = JSON.parse(raw.toString("utf8")) as { records?: unknown }
	} catch {
		parsed = null
	}
	if (parsed === null || !Array.isArray(parsed.records)) {
		failures.push(`BINDING_TRACE_UNREADABLE: ${aliasStem}`)
		return
	}
	const records = parsed.records as LoadTraceRecord[]
	const byRole = (role: string): LoadTraceRecord[] => records.filter((r) => r.role === role)
	for (const [role, rel, digest] of [
		["runtime", suiteBinding.runtimeRel, suiteBinding.runtimeDigest],
		["entry", suiteBinding.entryRel, suiteBinding.entryDigest],
	] as const) {
		const matched = byRole(role)
		const record = matched[0]
		if (matched.length !== 1 || record === undefined || typeof record.path !== "string" || typeof record.sha256 !== "string") {
			failures.push(`BINDING_${role.toUpperCase()}_LOAD_UNOBSERVED: ${aliasStem}`)
			continue
		}
		const real = realpathOf(record.path)
		if (!real.startsWith(`${wtReal}/`) || !real.endsWith(`/${rel}`)) {
			failures.push(`BINDING_${role.toUpperCase()}_PATH: ${aliasStem} ${record.path} != ${wtReal}/${rel}`)
		}
		if (record.sha256 !== digest) {
			failures.push(`BINDING_${role.toUpperCase()}_DIGEST: ${aliasStem} ${record.sha256} != ${digest}`)
		}
		detail.push(`BINDING phase=${aliasStem} loaded role=${role} file=${rel} sha256=${record.sha256}`)
	}
	for (const record of records) {
		const p = typeof record.path === "string" ? record.path : ""
		if (AA01C3C4_AGENTS_DIST_FORBIDDEN.some((f) => p.endsWith(`/${f}`))) {
			failures.push(`BINDING_FORBIDDEN_DIST_IDENTITY: ${aliasStem} ${p}`)
		}
		if (record.role === "escape") {
			if (!p.endsWith(`/${AA01C3C4_AGENTS_DIST_ALLOWED_DEEP}`)) {
				failures.push(`BINDING_UNEXPECTED_ESCAPE: ${aliasStem} ${p}`)
			} else {
				detail.push(`BINDING phase=${aliasStem} escape file=${AA01C3C4_AGENTS_DIST_ALLOWED_DEEP} sha256=${record.sha256 ?? ""}`)
			}
		}
		if (record.role === "source" && !realpathOf(p).startsWith(`${wtReal}/`)) {
			failures.push(`BINDING_SOURCE_OUTSIDE_WORKTREE: ${aliasStem} ${p}`)
		}
	}
}

function runSuite(aliasStem: string, suiteRel: string, binding: SuiteBinding | null): SuiteRun {
	const reportFile = `pm-${runId}-${aliasStem}-report.json`
	const logFile = `pm-${runId}-${aliasStem}.log`
	const scratch = join(wtPath, ".pm-reports")
	mkdirSync(scratch, { recursive: true })
	const reportPath = join(scratch, reportFile)
	const rel = suiteRel.replace(/^apps\/vscode\//, "")
	const cwd = join(wtPath, "apps/vscode")
	const configArg =
		binding === null
			? "vitest.config.ts"
			: relative(cwd, join(wtPath, binding.configRel)).replace(/\\/g, "/")
	const argv = ["x", "vitest", "run", "--config", configArg, "--reporter=json", `--outputFile=${reportPath}`, rel]
	const tracePath = binding === null ? null : join(scratch, `load-trace-${aliasStem}.json`)
	if (tracePath !== null && existsSync(tracePath)) rmSync(tracePath, { force: true })
	const env: NodeJS.ProcessEnv = { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0" }
	if (tracePath === null) delete env.AA01C3C4_PM_LOAD_TRACE
	else env.AA01C3C4_PM_LOAD_TRACE = tracePath
	const r = spawnSync(process.execPath, argv, {
		cwd,
		encoding: "utf8",
		env,
		timeout: 900_000,
		maxBuffer: 64 * 1024 * 1024,
	})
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
	if (binding !== null) bindPhase(aliasStem, binding, scratch, argv)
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

// The isolated originals are read BEFORE the baseline phase so the bound
// source identity of the unchanged phase is derived from the same bytes.
const originals = new Map<string, string>()
for (const v of VARIANTS) if (!originals.has(v.file)) originals.set(v.file, readFileSync(join(wtPath, v.file), "utf8"))
const originalHashes = new Map<string, string>()
for (const [f, t] of originals) originalHashes.set(f, sha256(t))

/** Binding identity for a suite phase (null when the suite uses the base config). */
const suiteBindingFor = (suite: string, runtimeDigest: string): SuiteBinding | null => {
	const configRel = suiteConfigs.get(suite) ?? null
	if (configRel === null) return null
	return {
		configRel,
		configSha: sha256(readFileSync(join(wtPath, configRel))),
		entryRel: AA01C3C4_AGENTS_SOURCE_ENTRY,
		entryDigest: sha256(readFileSync(join(wtPath, AA01C3C4_AGENTS_SOURCE_ENTRY), "utf8")),
		runtimeRel: AA01C3C4_AGENTS_SOURCE_RUNTIME,
		runtimeDigest,
	}
}
const unchangedRuntimeDigest = (): string => sha256(readFileSync(join(wtPath, AA01C3C4_AGENTS_SOURCE_RUNTIME), "utf8"))

// 2. Baseline: unchanged witnesses are green in the isolated worktree.
for (const suite of baselineSuites) {
	const base = suite.split("/").pop()!
	const run = runSuite(`baseline-${base}`, suite, suiteBindingFor(suite, unchangedRuntimeDigest()))
	const green = suiteGreen(run, suite, requiredPrefixesFor(suite), runId)
	detail.push(`BASELINE suite=${base} exit=${run.exit} failed=${countFailed(run.report)} skipped=${countSkipped(run.report)} ${green.ok ? "PASS" : "FAIL"}`)
	if (!green.ok) failures.push(`BASELINE_NOT_POSITIVE: ${base} (${green.why})`)
}

// 3. Variants: each registered edit is applied in the ISOLATED worktree only.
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

		const run = runSuite(
			`variant-${v.id}-mutant`,
			v.suite,
			suiteBindingFor(v.suite, v.file === AA01C3C4_AGENTS_SOURCE_RUNTIME ? mutantSha : unchangedRuntimeDigest()),
		)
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
	const run = runSuite(`restore-${base}`, suite, suiteBindingFor(suite, unchangedRuntimeDigest()))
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
