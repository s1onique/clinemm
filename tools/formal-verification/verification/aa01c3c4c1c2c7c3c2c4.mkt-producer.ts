/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C4 — SHARED SP-MKT-ROOT-DOWNSTREAM
 * PRODUCER (mktemp evidence-scope downstream root run).
 *
 * Reusable, parameterized on the OUTPUT DIRECTORY and an INDEPENDENTLY SUPPLIED
 * invocation (subject HEAD/TREE + run id). Executes the COMMITTED dedicated C6
 * host witness (`act-clinemm-vtk-aa-01-c3-c4-c1-c2-c6.sp-mkt-root-downstream`)
 * under the registered default config with the narrow evidence-dir envelope so
 * the witness dumps the actual observed profile bytes and per-case evidence
 * JSON into the owned invocation directory.
 *
 * It emits RAW evidence only: the raw Vitest JSON report, the observed evidence
 * artifacts (D1/D2/D3/D4 + raw profile bytes) and the raw run log. It never
 * writes a semantic receipt nor derives an expected identity from the artifact
 * (the registered scope adapter / scope-adapter CLI derives those).
 *
 * No new root handling, model policy or native sandbox operation: the witness
 * already exercises the production seam through the existing controlled
 * supervisor infrastructure.
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, "../../..")
const sha256 = (v: Buffer | string): string => createHash("sha256").update(v).digest("hex")

export const AA01_MKT_WITNESS_SUITE =
	"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c4-c1-c2-c6.sp-mkt-root-downstream.host.test.ts"
export const AA01_MKT_SUITE_REL =
	"src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c4-c1-c2-c6.sp-mkt-root-downstream.host.test.ts"
export const AA01_MKT_CONFIG_BASE = "vitest.config.ts"
export const AA01_MKT_REPORT_NAME = "mkt-report.json"
export const AA01_MKT_LOG_NAME = "mkt-run.log"
export const AA01_MKT_REQUIRED_CASES = ["MKT-D1", "MKT-D2", "MKT-D3", "MKT-D4"] as const
/** Observed artifacts the witness dumps when the evidence-dir env is set. */
export const AA01_MKT_EVIDENCE_ARTIFACTS = [
	"D1-canonical-positive.evidence.json",
	"D1-canonical-positive.profile.txt",
	"D2-raw-fallback-alias.evidence.json",
	"D2-raw-fallback-alias.profile.txt",
	"D3-unresolvable-raw-root.evidence.json",
	"D4-isolation.evidence.json",
] as const

export interface Aa01MktProducerOptions {
	readonly outDir: string
	readonly head: string
	readonly tree: string
	readonly runId: string
}

export interface Aa01MktProducerResult {
	readonly ok: boolean
	readonly tokens: readonly string[]
	readonly exit: number
	readonly reportName: string
	readonly reportSha256: string
	readonly reportTotal: number | null
	readonly reportPassed: number | null
}

const git = (args: readonly string[]): string => {
	const r = spawnSync("git", [...args], { cwd: ROOT, encoding: "utf8" })
	return r.status === 0 ? (r.stdout ?? "").trim() : ""
}

/** Run the committed SP-MKT-ROOT-DOWNSTREAM host witness on supplied evidence. */
export function runAa01MktProducer(opts: Aa01MktProducerOptions): Aa01MktProducerResult {
	const tokens: string[] = []
	const outDir = resolve(opts.outDir)
	const fail = (exit = -1): Aa01MktProducerResult => ({
		ok: false,
		tokens: [...tokens],
		exit,
		reportName: AA01_MKT_REPORT_NAME,
		reportSha256: "",
		reportTotal: null,
		reportPassed: null,
	})

	if (!/^[0-9a-f]{40}$/.test(opts.head)) tokens.push("INVOCATION_HEAD_MISSING")
	if (!/^[0-9a-f]{40}$/.test(opts.tree)) tokens.push("INVOCATION_TREE_MISSING")
	if (!/^[A-Za-z0-9][A-Za-z0-9._-]{2,63}$/.test(opts.runId)) tokens.push("INVOCATION_RUN_ID_INVALID")
	if (tokens.length > 0) return fail()

	const liveHead = git(["rev-parse", "HEAD"])
	const liveTree = git(["rev-parse", "HEAD^{tree}"])
	if (liveHead !== opts.head) tokens.push(`SUBJECT_HEAD_MISMATCH:${liveHead}`)
	if (liveTree !== opts.tree) tokens.push(`SUBJECT_TREE_MISMATCH:${liveTree}`)
	if (git(["status", "--porcelain", "--untracked-files=no"]).length > 0) tokens.push("TRACKED_TREE_DIRTY")
	if (tokens.length > 0) return fail()

	if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true })
	for (const name of [AA01_MKT_REPORT_NAME, AA01_MKT_LOG_NAME, ...AA01_MKT_EVIDENCE_ARTIFACTS]) {
		if (existsSync(join(outDir, name))) tokens.push(`PREEXISTING_ARTIFACT:${name}`)
	}
	if (tokens.length > 0) return fail()

	const reportPath = join(outDir, AA01_MKT_REPORT_NAME)
	const r = spawnSync(
		process.execPath,
		[
			"x",
			"vitest",
			"run",
			"--config",
			AA01_MKT_CONFIG_BASE,
			"--reporter=json",
			`--outputFile=${reportPath}`,
			AA01_MKT_SUITE_REL,
		],
		{
			cwd: resolve(ROOT, "apps/vscode"),
			encoding: "utf8",
			timeout: 1_800_000,
			maxBuffer: 64 * 1024 * 1024,
			env: { ...process.env, NO_COLOR: "1", AA01_C6_MKT_EVIDENCE_DIR: outDir },
		},
	)
	writeFileSync(join(outDir, AA01_MKT_LOG_NAME), `${r.stdout ?? ""}${r.stderr ?? ""}`, "utf8")
	const exit = typeof r.status === "number" ? r.status : -1
	if (exit !== 0) tokens.push(`MKT_VITEST_EXIT:${exit}`)
	if (!existsSync(reportPath)) tokens.push("MKT_REPORT_ABSENT")
	for (const name of AA01_MKT_EVIDENCE_ARTIFACTS) {
		if (!existsSync(join(outDir, name))) tokens.push(`MKT_EVIDENCE_ARTIFACT_ABSENT:${name}`)
	}
	if (tokens.length > 0) return fail(exit)

	const reportBytes = readFileSync(reportPath)
	const report = JSON.parse(reportBytes.toString("utf8")) as {
		numTotalTests?: number
		numPassedTests?: number
		numFailedTests?: number
		numPendingTests?: number
		numTodoTests?: number
	}
	if (report.numFailedTests !== 0) tokens.push(`MKT_REPORT_FAILED:${String(report.numFailedTests)}`)
	if (report.numPendingTests !== 0) tokens.push(`MKT_REPORT_SKIPPED:${String(report.numPendingTests)}`)
	if ((report.numTodoTests ?? 0) !== 0) tokens.push(`MKT_REPORT_TODO:${String(report.numTodoTests)}`)
	if (report.numTotalTests !== report.numPassedTests) {
		tokens.push(`MKT_REPORT_NOT_ALL_PASSED:${String(report.numPassedTests)}/${String(report.numTotalTests)}`)
	}
	if (report.numTotalTests !== AA01_MKT_REQUIRED_CASES.length) {
		tokens.push(`MKT_REPORT_TOTAL:${String(report.numTotalTests)}`)
	}
	return {
		ok: tokens.length === 0,
		tokens,
		exit,
		reportName: AA01_MKT_REPORT_NAME,
		reportSha256: sha256(reportBytes),
		reportTotal: report.numTotalTests ?? null,
		reportPassed: report.numPassedTests ?? null,
	}
}

const isMain = process.argv[1] !== undefined && import.meta.url.endsWith(process.argv[1].split("/").pop() ?? "\u0000")
if (isMain) {
	const outDir = (process.env.AA01_MKT_EVIDENCE_OUT ?? "").trim()
	const runId = (process.env.AA01_MKT_RUN_ID ?? "").trim()
	const head = (process.env.AA01_MKT_SUBJECT_HEAD ?? "").trim()
	const tree = (process.env.AA01_MKT_SUBJECT_TREE ?? "").trim()
	if (outDir.length === 0 || runId.length === 0 || head.length === 0 || tree.length === 0) {
		process.stderr.write(
			"FAIL-CLOSED: AA01_MKT_EVIDENCE_OUT / AA01_MKT_RUN_ID / AA01_MKT_SUBJECT_HEAD / AA01_MKT_SUBJECT_TREE are required\n",
		)
		process.exit(4)
	}
	const res = runAa01MktProducer({ outDir, head, tree, runId })
	process.stdout.write(
		[
			`AA01_MKT_PRODUCER=${res.ok ? "OK" : "FAILED"}`,
			`AA01_MKT_EXIT=${res.exit}`,
			`AA01_MKT_REPORT=${res.reportName}`,
			`AA01_MKT_REPORT_SHA256=${res.reportSha256}`,
			`AA01_MKT_REPORT_TOTAL=${String(res.reportTotal)}`,
			`AA01_MKT_REPORT_PASSED=${String(res.reportPassed)}`,
			`AA01_MKT_SUBJECT_HEAD=${head}`,
			`AA01_MKT_SUBJECT_TREE=${tree}`,
			`AA01_MKT_RUN_ID=${runId}`,
			...(res.tokens.length > 0 ? [`AA01_MKT_TOKENS=${res.tokens.join(",")}`] : []),
		].join("\n") + "\n",
	)
	process.exit(res.ok ? 0 : 1)
}
