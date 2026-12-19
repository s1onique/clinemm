/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C3 — SHARED SP-QUEUE-PROJECTION-JOIN
 * PRODUCER (host publication artifact + committed webview consumer).
 *
 * Reusable producer parameterized on the OUTPUT DIRECTORY and an INDEPENDENTLY
 * SUPPLIED invocation (subject HEAD/TREE + run id). It executes the REAL
 * authentic-queue host witness under the incumbent dedicated config and then the
 * ACTUAL committed webview consumer under the source-bound consumer config with
 * the SAME invocation identity. It emits RAW evidence only (both raw reports,
 * the exact host state/response artifact bytes, the consumer's own fresh output,
 * logs) and runs the five paired artifact rejection controls through the REAL
 * consumer route. It never writes a semantic receipt.
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { AA01_CONFIGS } from "./aa01c3c4.roster"
import { validateRp13PublicationArtifact } from "../../../apps/vscode/src/shared/aa01-rp13-publication-artifact"

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, "../../..")
const sha256Text = (t: string): string => createHash("sha256").update(t, "utf8").digest("hex")

export const AA01_QUEUE_HOST_SUITE_REL =
	"src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c4-c1.authentic-queue-consumption.host.test.ts"
export const AA01_QUEUE_CONSUMER_SUITE_REL =
	"src/components/chat/chat-view/__tests__/act-clinemm-vtk-aa-01-c3-c3-c4-c1-c2-c3-c3-c1.rp13-publication.consumer.test.tsx"
export const AA01_QUEUE_HOST_CONFIG_BASE = "vitest.config.aa01c3c3c4c1.ts"
export const AA01_QUEUE_CONSUMER_CONFIG = "vite.config.aa01-rp13-source.ts"

export const AA01_QUEUE_ARTIFACT = "sp-queue-publication-artifact.json"
export const AA01_QUEUE_HOST_REPORT = "sp-queue-host-report.json"
export const AA01_QUEUE_CONSUMER_REPORT = "sp-queue-consumer-report.json"
export const AA01_QUEUE_CONSUMER_OUT = "sp-queue-consumer-out.json"
export const AA01_QUEUE_HOST_LOG = "sp-queue-host.log"
export const AA01_QUEUE_CONSUMER_LOG = "sp-queue-consumer.log"

export interface Aa01QueueProducerOptions {
	readonly outDir: string
	readonly head: string
	readonly tree: string
	readonly runId: string
}

export interface Aa01QueueNegativeResult {
	readonly name: string
	readonly status: number
	readonly passed: number
	readonly rejected: boolean
}

export interface Aa01QueueProducerResult {
	readonly ok: boolean
	readonly tokens: readonly string[]
	readonly hostExit: number
	readonly consumerExit: number
	readonly hostTotal: number | null
	readonly hostPassed: number | null
	readonly consumerTotal: number | null
	readonly consumerPassed: number | null
	readonly negativesRejected: number
	readonly negatives: readonly Aa01QueueNegativeResult[]
	readonly artifactName: string
	readonly hostReportName: string
	readonly consumerReportName: string
	readonly consumerOutName: string
}

interface ReportSummary {
	readonly ok: boolean
	readonly total: number
	readonly passed: number
	readonly failed: number
	readonly pending: number
	readonly todo: number
	readonly titles: string[]
}

function readVitestReport(reportPath: string): ReportSummary {
	if (!existsSync(reportPath)) {
		return { ok: false, total: 0, passed: 0, failed: 0, pending: 0, todo: 0, titles: [] }
	}
	const raw = JSON.parse(readFileSync(reportPath, "utf8")) as Record<string, unknown>
	const titles: string[] = []
	for (const tr of (raw.testResults as Array<Record<string, unknown>> | undefined) ?? []) {
		for (const a of (tr.assertionResults as Array<Record<string, unknown>> | undefined) ?? []) {
			titles.push(String(a.title))
		}
	}
	const total = Number(raw.numTotalTests ?? 0)
	const passed = Number(raw.numPassedTests ?? 0)
	const failed = Number(raw.numFailedTests ?? 0)
	const pending = Number(raw.numPendingTests ?? 0)
	const todo = Number(raw.numTodoTests ?? 0)
	const ok = total > 0 && failed === 0 && pending === 0 && todo === 0 && passed === total
	return { ok, total, passed, failed, pending, todo, titles }
}

function runVitest(cwd: string, args: string[], env: Record<string, string>): { status: number; text: string } {
	const result = spawnSync(process.execPath, ["x", "vitest", "run", ...args], {
		cwd,
		env: { ...process.env, NO_COLOR: "1", ...env },
		encoding: "utf8",
		timeout: 1_800_000,
		maxBuffer: 64 * 1024 * 1024,
	})
	return {
		status: typeof result.status === "number" ? result.status : -1,
		text: `${result.stdout ?? ""}${result.stderr ?? ""}`,
	}
}

const git = (args: readonly string[]): string => {
	const r = spawnSync("git", [...args], { cwd: ROOT, encoding: "utf8" })
	return r.status === 0 ? (r.stdout ?? "").trim() : ""
}

/** Run the consumer (positive or a rejection control) with explicit env. */
function runConsumer(
	env: Record<string, string>,
	reportPath: string,
): { status: number; report: ReportSummary; text: string } {
	const r = runVitest(
		resolve(ROOT, "apps/vscode/webview-ui"),
		[
			"--config",
			AA01_QUEUE_CONSUMER_CONFIG,
			"--reporter=json",
			`--outputFile=${reportPath}`,
			AA01_QUEUE_CONSUMER_SUITE_REL,
		],
		env,
	)
	return { status: r.status, report: readVitestReport(reportPath), text: r.text }
}

/** Run the fresh authentic host + committed consumer pair on supplied evidence. */
export function runAa01QueueProducer(opts: Aa01QueueProducerOptions): Aa01QueueProducerResult {
	const tokens: string[] = []
	const outDir = resolve(opts.outDir)
	const hostReportPath = join(outDir, AA01_QUEUE_HOST_REPORT)
	const consumerReportPath = join(outDir, AA01_QUEUE_CONSUMER_REPORT)
	const consumerOutPath = join(outDir, AA01_QUEUE_CONSUMER_OUT)
	const artifactPath = join(outDir, AA01_QUEUE_ARTIFACT)
	const hostLogPath = join(outDir, AA01_QUEUE_HOST_LOG)
	const consumerLogPath = join(outDir, AA01_QUEUE_CONSUMER_LOG)

	const fail = (): Aa01QueueProducerResult => ({
		ok: false,
		tokens: [...tokens],
		hostExit: -1,
		consumerExit: -1,
		hostTotal: null,
		hostPassed: null,
		consumerTotal: null,
		consumerPassed: null,
		negativesRejected: 0,
		negatives: [],
		artifactName: AA01_QUEUE_ARTIFACT,
		hostReportName: AA01_QUEUE_HOST_REPORT,
		consumerReportName: AA01_QUEUE_CONSUMER_REPORT,
		consumerOutName: AA01_QUEUE_CONSUMER_OUT,
	})

	if (!/^[0-9a-f]{40}$/.test(opts.head)) tokens.push("INVOCATION_HEAD_MISSING")
	if (!/^[0-9a-f]{40}$/.test(opts.tree)) tokens.push("INVOCATION_TREE_MISSING")
	if (!/^[A-Za-z0-9][A-Za-z0-9._-]{2,63}$/.test(opts.runId) || opts.runId === "rp13run1") {
		tokens.push("INVOCATION_RUN_ID_INVALID")
	}
	if (tokens.length > 0) return fail()

	// ---- the live checkout must BE the supplied committed subject -----------
	const liveHead = git(["rev-parse", "HEAD"])
	const liveTree = git(["rev-parse", "HEAD^{tree}"])
	if (liveHead !== opts.head) tokens.push(`SUBJECT_HEAD_MISMATCH:${liveHead}`)
	if (liveTree !== opts.tree) tokens.push(`SUBJECT_TREE_MISMATCH:${liveTree}`)
	if (git(["status", "--porcelain", "--untracked-files=no"]).length > 0) tokens.push("TRACKED_TREE_DIRTY")
	if (tokens.length > 0) return fail()

	if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true })
	for (const name of [
		AA01_QUEUE_ARTIFACT,
		AA01_QUEUE_HOST_REPORT,
		AA01_QUEUE_CONSUMER_REPORT,
		AA01_QUEUE_CONSUMER_OUT,
		AA01_QUEUE_HOST_LOG,
		AA01_QUEUE_CONSUMER_LOG,
	]) {
		if (existsSync(join(outDir, name))) tokens.push(`PREEXISTING_ARTIFACT:${name}`)
	}
	if (tokens.length > 0) return fail()
	// ---- 1. authentic queue host witness (dedicated real-core config) -------
	const hostConfig = AA01_CONFIGS["queue"]
	const hostRun = runVitest(
		resolve(ROOT, hostConfig.cwd),
		[
			"--config",
			AA01_QUEUE_HOST_CONFIG_BASE,
			"--reporter=json",
			`--outputFile=${hostReportPath}`,
			AA01_QUEUE_HOST_SUITE_REL,
		],
		{
			AA01C3C4C2_RP08_EVENT_OUT: artifactPath,
			AA01_RP13_RUN_ID: opts.runId,
			AA01_RP13_EXPECTED_HEAD: opts.head,
			AA01_RP13_EXPECTED_TREE: opts.tree,
		},
	)
	writeFileSync(hostLogPath, hostRun.text, "utf8")
	const hostReport = readVitestReport(hostReportPath)
	if (hostRun.status !== 0) tokens.push(`HOST_VITEST_EXIT:${hostRun.status}`)
	if (!hostReport.ok) tokens.push("HOST_REPORT_NOT_GREEN")
	if (hostReport.total !== 12 || hostReport.passed !== 12) {
		tokens.push(`HOST_REPORT_COUNT:${hostReport.passed}/${hostReport.total}`)
	}
	for (const prefix of ["RP08-1 ", "RP08-2 "]) {
		if (!hostReport.titles.some((t) => t.startsWith(prefix))) tokens.push(`HOST_REPORT_MISSING_CASE:${prefix.trim()}`)
	}
	if (!existsSync(artifactPath)) tokens.push("HOST_ARTIFACT_ABSENT")
	if (tokens.length > 0) return fail()

	// ---- 2. host publication artifact contract (independent re-derivation) --
	const rawArtifact = JSON.parse(readFileSync(artifactPath, "utf8")) as unknown
	try {
		validateRp13PublicationArtifact(rawArtifact, {
			runId: opts.runId,
			source: { head: opts.head, tree: opts.tree, trackedClean: true },
		})
	} catch (error) {
		tokens.push(`ARTIFACT_CONTRACT:${(error as Error).message.slice(0, 120)}`)
		return fail()
	}

	// ---- 3. committed webview consumer (source-bound consumer config) -------
	const positiveEnv = {
		AA01_RP13_ARTIFACT_PATH: artifactPath,
		AA01_RP13_RUN_ID: opts.runId,
		AA01_RP13_MODE: "fresh_pair",
		AA01_RP13_EXPECTED_HEAD: opts.head,
		AA01_RP13_EXPECTED_TREE: opts.tree,
		AA01_RP13_CONSUMER_OUT: consumerOutPath,
	}
	const consumerRun = runConsumer(positiveEnv, consumerReportPath)
	writeFileSync(consumerLogPath, consumerRun.text, "utf8")
	if (consumerRun.status !== 0) tokens.push(`CONSUMER_VITEST_EXIT:${consumerRun.status}`)
	if (!consumerRun.report.ok) tokens.push("CONSUMER_REPORT_NOT_GREEN")
	if (consumerRun.report.total !== 5 || consumerRun.report.passed !== 5) {
		tokens.push(`CONSUMER_REPORT_COUNT:${consumerRun.report.passed}/${consumerRun.report.total}`)
	}
	for (const id of ["QP-1", "QP-2", "QP-3", "QP-4", "QP-5"]) {
		if (!consumerRun.report.titles.some((t) => t.startsWith(`${id} `))) tokens.push(`CONSUMER_REPORT_MISSING:${id}`)
	}
	if (!existsSync(consumerOutPath)) tokens.push("CONSUMER_OUT_ABSENT")
	if (tokens.length > 0) return fail()
	// ---- 4. five paired artifact rejection controls via the REAL consumer ---
	const base = mkdtempSync(join(tmpdir(), "aa01-queue-neg-"))
	const negatives: Aa01QueueNegativeResult[] = []
	try {
		const tampered = rawArtifact as {
			subject: Record<string, unknown>
			cases: Array<{ frames: Array<{ stateJson: string; sha256: string }> }>
		}
		const controls: Array<{ name: string; artifactPath: string }> = [
			{ name: "missing", artifactPath: join(base, "missing-artifact.json") },
			{ name: "wrong-subject-head", artifactPath: join(base, "wrong-head.json") },
			{ name: "wrong-subject-tree", artifactPath: join(base, "wrong-tree.json") },
			{ name: "altered-bytes", artifactPath: join(base, "altered-bytes.json") },
			{ name: "wrong-run-id", artifactPath: join(base, "wrong-run-id.json") },
		]
		writeFileSync(
			controls[1]!.artifactPath,
			JSON.stringify({ ...tampered, subject: { ...tampered.subject, head: "0".repeat(40) } }),
			"utf8",
		)
		writeFileSync(
			controls[2]!.artifactPath,
			JSON.stringify({ ...tampered, subject: { ...tampered.subject, tree: "0".repeat(40) } }),
			"utf8",
		)
		const altered = {
			...tampered,
			cases: tampered.cases.map((c, ci) => ({
				...c,
				frames: c.frames.map((f, fi) => (ci === 0 && fi === 0 ? { ...f, stateJson: `${f.stateJson} ` } : f)),
			})),
		}
		writeFileSync(controls[3]!.artifactPath, JSON.stringify(altered), "utf8")
		writeFileSync(controls[4]!.artifactPath, JSON.stringify({ ...tampered, runId: "wrong-run-id" }), "utf8")
		for (const c of controls) {
			const out = join(base, `neg-${c.name}-out.json`)
			const report = join(base, `neg-${c.name}-report.json`)
			const outcome = runConsumer(
				{
					AA01_RP13_ARTIFACT_PATH: c.artifactPath,
					AA01_RP13_RUN_ID: opts.runId,
					AA01_RP13_MODE: "fresh_pair",
					AA01_RP13_EXPECTED_HEAD: opts.head,
					AA01_RP13_EXPECTED_TREE: opts.tree,
					AA01_RP13_CONSUMER_OUT: out,
				},
				report,
			)
			const rejected = outcome.status !== 0 && outcome.report.passed === 0
			negatives.push({ name: c.name, status: outcome.status, passed: outcome.report.passed, rejected })
			if (!rejected) tokens.push(`NEGATIVE_NOT_REJECTED:${c.name}`)
		}
	} finally {
		rmSync(base, { recursive: true, force: true })
	}

	const negativesRejected = negatives.filter((n) => n.rejected).length
	return {
		ok: tokens.length === 0,
		tokens,
		hostExit: hostRun.status,
		consumerExit: consumerRun.status,
		hostTotal: hostReport.total,
		hostPassed: hostReport.passed,
		consumerTotal: consumerRun.report.total,
		consumerPassed: consumerRun.report.passed,
		negativesRejected,
		negatives,
		artifactName: AA01_QUEUE_ARTIFACT,
		hostReportName: AA01_QUEUE_HOST_REPORT,
		consumerReportName: AA01_QUEUE_CONSUMER_REPORT,
		consumerOutName: AA01_QUEUE_CONSUMER_OUT,
	}
}

const isMain = process.argv[1] !== undefined && import.meta.url.endsWith(process.argv[1].split("/").pop() ?? "\u0000")
if (isMain) {
	const outDir = (process.env.AA01_QUEUE_EVIDENCE_OUT ?? "").trim()
	const runId = (process.env.AA01_QUEUE_RUN_ID ?? "").trim()
	const head = (process.env.AA01_QUEUE_SUBJECT_HEAD ?? "").trim()
	const tree = (process.env.AA01_QUEUE_SUBJECT_TREE ?? "").trim()
	if (outDir.length === 0 || runId.length === 0 || head.length === 0 || tree.length === 0) {
		process.stderr.write(
			"FAIL-CLOSED: AA01_QUEUE_EVIDENCE_OUT / AA01_QUEUE_RUN_ID / AA01_QUEUE_SUBJECT_HEAD / AA01_QUEUE_SUBJECT_TREE are required\n",
		)
		process.exit(4)
	}
	const res = runAa01QueueProducer({ outDir, head, tree, runId })
	process.stdout.write(
		[
			`AA01_QUEUE_PRODUCER=${res.ok ? "OK" : "FAILED"}`,
			`AA01_QUEUE_HOST_EXIT=${res.hostExit}`,
			`AA01_QUEUE_HOST_TOTAL=${String(res.hostTotal)}`,
			`AA01_QUEUE_HOST_PASSED=${String(res.hostPassed)}`,
			`AA01_QUEUE_CONSUMER_EXIT=${res.consumerExit}`,
			`AA01_QUEUE_CONSUMER_TOTAL=${String(res.consumerTotal)}`,
			`AA01_QUEUE_CONSUMER_PASSED=${String(res.consumerPassed)}`,
			`AA01_QUEUE_NEGATIVES_REJECTED=${res.negativesRejected}/5`,
			`AA01_QUEUE_SUBJECT_HEAD=${head}`,
			`AA01_QUEUE_SUBJECT_TREE=${tree}`,
			`AA01_QUEUE_RUN_ID=${runId}`,
			...(res.tokens.length > 0 ? [`AA01_QUEUE_TOKENS=${res.tokens.join(",")}`] : []),
		].join("\n") + "\n",
	)
	process.exit(res.ok ? 0 : 1)
}
