/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C3 — SHARED SP-AUTO-IDENTITY-ORDER
 * PRODUCER (automatic identity/order scope run).
 *
 * Reusable, parameterized on the OUTPUT DIRECTORY and an INDEPENDENTLY SUPPLIED
 * invocation (subject HEAD/TREE + run id). Executes the committed source-bound
 * `SP-AUTO-IDENTITY-ORDER` host witness under the registered agents-source
 * config with the narrow invocation envelope + opt-in event output, and emits
 * RAW evidence only (raw report, ordered observation artifact, log). It never
 * writes a semantic receipt nor derives the expected identity from the artifact.
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, "../../..")
const sha256 = (v: Buffer | string): string => createHash("sha256").update(v).digest("hex")

export const AA01_AIO_WITNESS_SUITE =
	"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c4-c1-c2-c2-c3-c1.sp-identity-order.host.test.ts"
export const AA01_AIO_SUITE_REL =
	"src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c4-c1-c2-c2-c3-c1.sp-identity-order.host.test.ts"
export const AA01_AIO_CONFIG_BASE = "vitest.config.aa01-agents-source.ts"
export const AA01_AIO_REPORT_NAME = "sp-aio-source-bound-report.json"
export const AA01_AIO_OBSERVATION = "sp-aio-identity-order-artifact.json"
export const AA01_AIO_LOG_NAME = "sp-aio-host.log"
export const AA01_AIO_REQUIRED_CASES = [
	"SP-AIO-1",
	"SP-AIO-2",
	"SP-AIO-3",
	"SP-AIO-4",
	"SP-AIO-5",
	"SP-AIO-6",
] as const

export interface Aa01AioProducerOptions {
	readonly outDir: string
	readonly head: string
	readonly tree: string
	readonly runId: string
}

export interface Aa01AioProducerResult {
	readonly ok: boolean
	readonly tokens: readonly string[]
	readonly exit: number
	readonly reportName: string
	readonly reportSha256: string
	readonly reportTotal: number | null
	readonly reportPassed: number | null
	readonly observationName: string
	readonly observationSha256: string
}

const git = (args: readonly string[]): string => {
	const r = spawnSync("git", [...args], { cwd: ROOT, encoding: "utf8" })
	return r.status === 0 ? (r.stdout ?? "").trim() : ""
}

/** Run the source-bound SP-AUTO-IDENTITY-ORDER host witness on supplied evidence. */
export function runAa01AioProducer(opts: Aa01AioProducerOptions): Aa01AioProducerResult {
	const tokens: string[] = []
	const outDir = resolve(opts.outDir)
	const fail = (exit = -1): Aa01AioProducerResult => ({
		ok: false,
		tokens: [...tokens],
		exit,
		reportName: AA01_AIO_REPORT_NAME,
		reportSha256: "",
		reportTotal: null,
		reportPassed: null,
		observationName: AA01_AIO_OBSERVATION,
		observationSha256: "",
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
	for (const name of [AA01_AIO_REPORT_NAME, AA01_AIO_OBSERVATION, AA01_AIO_LOG_NAME]) {
		if (existsSync(join(outDir, name))) tokens.push(`PREEXISTING_ARTIFACT:${name}`)
	}
	if (tokens.length > 0) return fail()

	const reportPath = join(outDir, AA01_AIO_REPORT_NAME)
	const observationPath = join(outDir, AA01_AIO_OBSERVATION)
	const r = spawnSync(
		process.execPath,
		[
			"x",
			"vitest",
			"run",
			"--config",
			AA01_AIO_CONFIG_BASE,
			"--reporter=json",
			`--outputFile=${reportPath}`,
			AA01_AIO_SUITE_REL,
		],
		{
			cwd: resolve(ROOT, "apps/vscode"),
			encoding: "utf8",
			timeout: 1_800_000,
			maxBuffer: 64 * 1024 * 1024,
			env: {
				...process.env,
				NO_COLOR: "1",
				AA01C3C4C1_SP_EVENT_OUT: observationPath,
				AA01C3C4C1_SP_RUN_ID: opts.runId,
				AA01C3C4C1_SP_SUBJECT_HEAD: opts.head,
				AA01C3C4C1_SP_SUBJECT_TREE: opts.tree,
			},
		},
	)
	writeFileSync(join(outDir, AA01_AIO_LOG_NAME), `${r.stdout ?? ""}${r.stderr ?? ""}`, "utf8")
	const exit = typeof r.status === "number" ? r.status : -1
	if (exit !== 0) tokens.push(`AIO_VITEST_EXIT:${exit}`)
	if (!existsSync(reportPath)) tokens.push("AIO_REPORT_ABSENT")
	if (!existsSync(observationPath)) tokens.push("AIO_OBSERVATION_ABSENT")
	if (tokens.length > 0) return fail(exit)

	const reportBytes = readFileSync(reportPath)
	const report = JSON.parse(reportBytes.toString("utf8")) as {
		numTotalTests?: number
		numPassedTests?: number
		numFailedTests?: number
		numPendingTests?: number
		numTodoTests?: number
	}
	if (report.numFailedTests !== 0) tokens.push(`AIO_REPORT_FAILED:${String(report.numFailedTests)}`)
	if (report.numPendingTests !== 0) tokens.push(`AIO_REPORT_SKIPPED:${String(report.numPendingTests)}`)
	if ((report.numTodoTests ?? 0) !== 0) tokens.push(`AIO_REPORT_TODO:${String(report.numTodoTests)}`)
	if (report.numTotalTests !== report.numPassedTests) {
		tokens.push(`AIO_REPORT_NOT_ALL_PASSED:${String(report.numPassedTests)}/${String(report.numTotalTests)}`)
	}
	if (report.numTotalTests !== AA01_AIO_REQUIRED_CASES.length) {
		tokens.push(`AIO_REPORT_TOTAL:${String(report.numTotalTests)}`)
	}
	return {
		ok: tokens.length === 0,
		tokens,
		exit,
		reportName: AA01_AIO_REPORT_NAME,
		reportSha256: sha256(reportBytes),
		reportTotal: report.numTotalTests ?? null,
		reportPassed: report.numPassedTests ?? null,
		observationName: AA01_AIO_OBSERVATION,
		observationSha256: sha256(readFileSync(observationPath)),
	}
}

const isMain = process.argv[1] !== undefined && import.meta.url.endsWith(process.argv[1].split("/").pop() ?? "\u0000")
if (isMain) {
	const outDir = (process.env.AA01_AIO_EVIDENCE_OUT ?? "").trim()
	const runId = (process.env.AA01_AIO_RUN_ID ?? "").trim()
	const head = (process.env.AA01_AIO_SUBJECT_HEAD ?? "").trim()
	const tree = (process.env.AA01_AIO_SUBJECT_TREE ?? "").trim()
	if (outDir.length === 0 || runId.length === 0 || head.length === 0 || tree.length === 0) {
		process.stderr.write(
			"FAIL-CLOSED: AA01_AIO_EVIDENCE_OUT / AA01_AIO_RUN_ID / AA01_AIO_SUBJECT_HEAD / AA01_AIO_SUBJECT_TREE are required\n",
		)
		process.exit(4)
	}
	const res = runAa01AioProducer({ outDir, head, tree, runId })
	process.stdout.write(
		[
			`AA01_AIO_PRODUCER=${res.ok ? "OK" : "FAILED"}`,
			`AA01_AIO_EXIT=${res.exit}`,
			`AA01_AIO_REPORT=${res.reportName}`,
			`AA01_AIO_REPORT_SHA256=${res.reportSha256}`,
			`AA01_AIO_REPORT_TOTAL=${String(res.reportTotal)}`,
			`AA01_AIO_REPORT_PASSED=${String(res.reportPassed)}`,
			`AA01_AIO_OBSERVATION=${res.observationName}`,
			`AA01_AIO_OBSERVATION_SHA256=${res.observationSha256}`,
			`AA01_AIO_SUBJECT_HEAD=${head}`,
			`AA01_AIO_SUBJECT_TREE=${tree}`,
			`AA01_AIO_RUN_ID=${runId}`,
			...(res.tokens.length > 0 ? [`AA01_AIO_TOKENS=${res.tokens.join(",")}`] : []),
		].join("\n") + "\n",
	)
	process.exit(res.ok ? 0 : 1)
}