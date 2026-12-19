/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C2 — SHARED C5 PRODUCER.
 *
 * ONE reusable producer for the two C5 scope properties (SP-X14-3D-REAL-PARSER
 * and SP-S02-BARRIER). It invokes the REAL committed C5 execution-constraint
 * host suite under the registered `agents-source` config (the whole registered
 * agents-source group, so the SAME raw Vitest JSON report also serves the
 * ordinary agents-source correspondence row group — the complete C5 suite is
 * never re-run per SP), with BOTH opt-in observation writers enabled on the
 * SAME run:
 *
 *   AA01C1_SP_X14_3D_REAL_OUT=<fresh owned parser observation path>
 *   AA01C1_SP_RUN_ID / AA01C1_SP_SUBJECT_HEAD / AA01C1_SP_SUBJECT_TREE
 *   AA01C5_SP_S02_BARRIER_OUT=<fresh owned barrier observation path>
 *   AA01C5_SP_RUN_ID / AA01C5_SP_SUBJECT_HEAD / AA01C5_SP_SUBJECT_TREE
 *
 * It emits RAW evidence only: the raw report, both raw observations, the log
 * and the independent direct helper-binary probe bytes. It never invents an
 * observation and never writes a semantic receipt (the canonical scope-adapter
 * CLI derives the receipts from these actual bytes).
 *
 * Invocation (from repo root):
 *   AA01C5_EVIDENCE_OUT=<fresh dir> AA01C5_RUN_ID=<run> \
 *   AA01C5_SUBJECT_HEAD=<40hex> AA01C5_SUBJECT_TREE=<40hex> \
 *     bun tools/formal-verification/verification/aa01c3c4c1c2c7c3c2c2.c5-producer.ts
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { AA01_CONFIGS, AA01_SUITES, type AaSuiteKey } from "./aa01c3c4.roster"

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, "../../..")
const sha256 = (v: Buffer | string): string => createHash("sha256").update(v).digest("hex")

export const AA01C5_WITNESS_SUITE =
	"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c5.execution-constraint-authority.host.test.ts"
export const AA01C5_REPORT_NAME = "vitest-agents-source.json"
export const AA01C5_LOG_NAME = "vitest-agents-source.log"
export const AA01C5_X14_OBSERVATION = "sp-x14-3d-real-observation.json"
export const AA01C5_S02_OBSERVATION = "sp-s02-barrier-observation.json"
export const AA01C5_PROBE_REQUEST = "sp-x14-3d-real-probe-request.bin"
export const AA01C5_PROBE_RESPONSE = "sp-x14-3d-real-probe-response.bin"
export const AA01C5_PROBE_STDERR = "sp-x14-3d-real-probe-stderr.bin"

export interface Aa01C5ProducerOptions {
	readonly outDir: string
	readonly head: string
	readonly tree: string
	readonly runId: string
}

export interface Aa01C5ProducerResult {
	readonly ok: boolean
	readonly tokens: readonly string[]
	readonly exit: number
	readonly reportName: string
	readonly reportSha256: string
	readonly reportTotal: number | null
	readonly reportPassed: number | null
	readonly reportFailed: number | null
	readonly reportPending: number | null
	readonly x14ObservationSha256: string
	readonly s02ObservationSha256: string
	readonly helperSha256: string
	readonly probeResponseSha256: string
	readonly probeLosslessEqual: boolean
}

const git = (args: readonly string[]): string => {
	const r = spawnSync("git", [...args], { cwd: ROOT, encoding: "utf8" })
	return r.status === 0 ? (r.stdout ?? "").trim() : ""
}

const agentsSourceSuites = (): string[] =>
	(Object.keys(AA01_SUITES) as AaSuiteKey[])
		.filter((k) => AA01_SUITES[k].config === "agents-source")
		.map((k) => AA01_SUITES[k].path.replace(/^apps\/vscode\//, ""))

const failure = (tokens: string[], exit = -1): Aa01C5ProducerResult => ({
	ok: false,
	tokens,
	exit,
	reportName: AA01C5_REPORT_NAME,
	reportSha256: "",
	reportTotal: null,
	reportPassed: null,
	reportFailed: null,
	reportPending: null,
	x14ObservationSha256: "",
	s02ObservationSha256: "",
	helperSha256: "",
	probeResponseSha256: "",
	probeLosslessEqual: false,
})

/**
 * Run the registered agents-source group ONCE with both observation writers and
 * return the RAW evidence it produced. Fails closed on any invocation/subject
 * mismatch, non-clean tracked tree, pre-existing artifact, non-zero exit, absent
 * observation or a report that is not green.
 */
export function runAa01C5Producer(opts: Aa01C5ProducerOptions): Aa01C5ProducerResult {
	const tokens: string[] = []
	const outDir = resolve(opts.outDir)
	if (!/^[0-9a-f]{40}$/.test(opts.head)) tokens.push("INVOCATION_HEAD_MISSING")
	if (!/^[0-9a-f]{40}$/.test(opts.tree)) tokens.push("INVOCATION_TREE_MISSING")
	if (!/^[A-Za-z0-9][A-Za-z0-9._-]{2,63}$/.test(opts.runId)) tokens.push("INVOCATION_RUN_ID_INVALID")

	// ---- the live checkout must BE the supplied committed subject -----------
	const liveHead = git(["rev-parse", "HEAD"])
	const liveTree = git(["rev-parse", "HEAD^{tree}"])
	if (liveHead !== opts.head) tokens.push(`SUBJECT_HEAD_MISMATCH:${liveHead}`)
	if (liveTree !== opts.tree) tokens.push(`SUBJECT_TREE_MISMATCH:${liveTree}`)
	if (git(["status", "--porcelain", "--untracked-files=no"]).length > 0) tokens.push("TRACKED_TREE_DIRTY")

	if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true })
	for (const name of [
		AA01C5_REPORT_NAME,
		AA01C5_LOG_NAME,
		AA01C5_X14_OBSERVATION,
		AA01C5_S02_OBSERVATION,
		AA01C5_PROBE_REQUEST,
		AA01C5_PROBE_RESPONSE,
		AA01C5_PROBE_STDERR,
	]) {
		if (existsSync(join(outDir, name))) tokens.push(`PREEXISTING_ARTIFACT:${name}`)
	}
	if (tokens.length > 0) return failure(tokens)

	// ---- ONE real agents-source group run, both observation writers on ------
	const config = AA01_CONFIGS["agents-source"]
	const reportPath = join(outDir, AA01C5_REPORT_NAME)
	const x14Path = join(outDir, AA01C5_X14_OBSERVATION)
	const s02Path = join(outDir, AA01C5_S02_OBSERVATION)
	const suites = agentsSourceSuites()
	const r = spawnSync(
		process.execPath,
		[
			"x",
			"vitest",
			"run",
			"--config",
			"vitest.config.aa01-agents-source.ts",
			"--reporter=json",
			`--outputFile=${reportPath}`,
			...suites,
		],
		{
			cwd: join(ROOT, config.cwd),
			encoding: "utf8",
			timeout: 1_800_000,
			maxBuffer: 64 * 1024 * 1024,
			env: {
				...process.env,
				NO_COLOR: "1",
				AA01C1_SP_X14_3D_REAL_OUT: x14Path,
				AA01C1_SP_RUN_ID: opts.runId,
				AA01C1_SP_SUBJECT_HEAD: opts.head,
				AA01C1_SP_SUBJECT_TREE: opts.tree,
				AA01C5_SP_S02_BARRIER_OUT: s02Path,
				AA01C5_SP_RUN_ID: opts.runId,
				AA01C5_SP_SUBJECT_HEAD: opts.head,
				AA01C5_SP_SUBJECT_TREE: opts.tree,
			},
		},
	)
	writeFileSync(join(outDir, AA01C5_LOG_NAME), `${r.stdout ?? ""}${r.stderr ?? ""}`, "utf8")
	const exit = typeof r.status === "number" ? r.status : -1
	if (exit !== 0) tokens.push(`VITEST_AGENTS_SOURCE_EXIT:${exit}`)
	if (!existsSync(reportPath)) tokens.push("RAW_REPORT_ABSENT")
	if (!existsSync(x14Path)) tokens.push("X14_OBSERVATION_ABSENT")
	if (!existsSync(s02Path)) tokens.push("S02_OBSERVATION_ABSENT")
	if (tokens.length > 0) return failure(tokens, exit)

	const reportBytes = readFileSync(reportPath)
	const report = JSON.parse(reportBytes.toString("utf8")) as {
		numTotalTests?: number
		numPassedTests?: number
		numFailedTests?: number
		numPendingTests?: number
		numTodoTests?: number
	}
	if (report.numFailedTests !== 0) tokens.push(`RAW_REPORT_FAILED:${String(report.numFailedTests)}`)
	if (report.numPendingTests !== 0) tokens.push(`RAW_REPORT_SKIPPED:${String(report.numPendingTests)}`)
	if ((report.numTodoTests ?? 0) !== 0) tokens.push(`RAW_REPORT_TODO:${String(report.numTodoTests)}`)
	if (report.numTotalTests !== report.numPassedTests) {
		tokens.push(`RAW_REPORT_NOT_ALL_PASSED:${String(report.numPassedTests)}/${String(report.numTotalTests)}`)
	}

	// ---- independent direct helper-binary protocol probe (SEPARATE invocation)
	const x14 = JSON.parse(readFileSync(x14Path, "utf8")) as {
		protocolRequest?: { bytes?: string }
		decodedObject?: { canonicalSerializationSha256?: string; sourceSha256?: string }
		helper?: { binaryRealpath?: string | null; binarySha256?: string | null }
	}
	const binaryPath = x14.helper?.binaryRealpath ?? ""
	if (binaryPath.length === 0 || !existsSync(binaryPath)) tokens.push("HELPER_BINARY_ABSENT")
	const requestBytes = Buffer.from(x14.protocolRequest?.bytes ?? "", "utf8")
	if (requestBytes.length === 0) tokens.push("PROTOCOL_REQUEST_ABSENT")
	let probeResponseSha256 = ""
	let probeLosslessEqual = false
	let helperSha256 = ""
	if (tokens.length === 0) {
		const binaryReal = realpathSync(binaryPath)
		helperSha256 = sha256(readFileSync(binaryReal))
		const st = statSync(binaryReal)
		if ((st.mode & 0o111) === 0) tokens.push("HELPER_NOT_EXECUTABLE")
		if (x14.helper?.binarySha256 !== helperSha256) tokens.push("HELPER_DIGEST_NOT_RECOMPUTED")
		const probe = spawnSync(binaryReal, [], { input: requestBytes, timeout: 10_000, maxBuffer: 16 * 1024 * 1024 })
		const probeStdout = Buffer.isBuffer(probe.stdout) ? probe.stdout : Buffer.from(String(probe.stdout ?? ""), "utf8")
		const probeStderr = Buffer.isBuffer(probe.stderr) ? probe.stderr : Buffer.from(String(probe.stderr ?? ""), "utf8")
		writeFileSync(join(outDir, AA01C5_PROBE_REQUEST), requestBytes)
		writeFileSync(join(outDir, AA01C5_PROBE_RESPONSE), probeStdout)
		writeFileSync(join(outDir, AA01C5_PROBE_STDERR), probeStderr)
		if (probe.status !== 0) tokens.push(`PROBE_EXIT:${String(probe.status)}`)
		probeResponseSha256 = sha256(probeStdout)
		try {
			const parsed = JSON.parse(probeStdout.toString("utf8")) as Record<string, unknown>
			probeLosslessEqual =
				sha256(JSON.stringify(parsed)) === (x14.decodedObject?.canonicalSerializationSha256 ?? "") &&
				parsed.sourceSha256 === (x14.decodedObject?.sourceSha256 ?? "")
		} catch {
			tokens.push("PROBE_UNPARSEABLE")
		}
		if (!probeLosslessEqual) tokens.push("PROBE_LOSSLESS_MISMATCH")
	}

	const ok = tokens.length === 0
	return {
		ok,
		tokens,
		exit,
		reportName: AA01C5_REPORT_NAME,
		reportSha256: sha256(reportBytes),
		reportTotal: report.numTotalTests ?? null,
		reportPassed: report.numPassedTests ?? null,
		reportFailed: report.numFailedTests ?? null,
		reportPending: report.numPendingTests ?? null,
		x14ObservationSha256: sha256(readFileSync(x14Path)),
		s02ObservationSha256: sha256(readFileSync(s02Path)),
		helperSha256,
		probeResponseSha256,
		probeLosslessEqual,
	}
}

const isMain = process.argv[1] !== undefined && import.meta.url.endsWith(process.argv[1].split("/").pop() ?? "\u0000")
if (isMain) {
	const outDir = (process.env.AA01C5_EVIDENCE_OUT ?? "").trim()
	const runId = (process.env.AA01C5_RUN_ID ?? "").trim()
	const head = (process.env.AA01C5_SUBJECT_HEAD ?? "").trim()
	const tree = (process.env.AA01C5_SUBJECT_TREE ?? "").trim()
	if (outDir.length === 0 || runId.length === 0 || head.length === 0 || tree.length === 0) {
		process.stderr.write(
			"FAIL-CLOSED: AA01C5_EVIDENCE_OUT / AA01C5_RUN_ID / AA01C5_SUBJECT_HEAD / AA01C5_SUBJECT_TREE are required\n",
		)
		process.exit(4)
	}
	const res = runAa01C5Producer({ outDir, head, tree, runId })
	process.stdout.write(
		[
			`AA01C5_PRODUCER=${res.ok ? "OK" : "FAILED"}`,
			`AA01C5_EXIT=${res.exit}`,
			`AA01C5_REPORT=${res.reportName}`,
			`AA01C5_REPORT_SHA256=${res.reportSha256}`,
			`AA01C5_REPORT_TOTAL=${String(res.reportTotal)}`,
			`AA01C5_REPORT_PASSED=${String(res.reportPassed)}`,
			`AA01C5_REPORT_FAILED=${String(res.reportFailed)}`,
			`AA01C5_REPORT_PENDING=${String(res.reportPending)}`,
			`AA01C5_X14_OBSERVATION_SHA256=${res.x14ObservationSha256}`,
			`AA01C5_S02_OBSERVATION_SHA256=${res.s02ObservationSha256}`,
			`AA01C5_HELPER_SHA256=${res.helperSha256}`,
			`AA01C5_PROBE_RESPONSE_SHA256=${res.probeResponseSha256}`,
			`AA01C5_PROBE_LOSSLESS_EQUAL=${res.probeLosslessEqual}`,
			`AA01C5_SUBJECT_HEAD=${head}`,
			`AA01C5_SUBJECT_TREE=${tree}`,
			`AA01C5_RUN_ID=${runId}`,
			...(res.tokens.length > 0 ? [`AA01C5_TOKENS=${res.tokens.join(",")}`] : []),
		].join("\n") + "\n",
	)
	process.exit(res.ok ? 0 : 1)
}
