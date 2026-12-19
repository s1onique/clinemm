/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C3-C1 (W2) — RP-13 fresh source-bound
 * paired qualification runner (host producer -> committed webview consumer).
 *
 * Split witness with TWO EXECUTED SPLIT PHASES (not live IPC):
 *   1. HOST PRODUCER (`apps/vscode`, dedicated real-core config
 *      `vitest.config.aa01c3c3c4c1.ts`) writes the real wire artifact with the
 *      explicit invocation run id and the independently captured HEAD/TREE;
 *   2. WEBVIEW CONSUMER (`apps/vscode/webview-ui`, jsdom) reads ONLY that
 *      artifact and drives the real reception path (QP-1..QP-5).
 *
 * Fail-closed: missing / wrong-subject (head or tree) / altered bytes /
 * wrong run id artifacts are rejected through the real consumer route (five
 * negative controls). The scope-local SP-QUEUE-PROJECTION-JOIN validator is
 * invoked against the raw bytes and reports; its PASS is a scope-local receipt,
 * not the global canonical machine join.
 *
 * Usage (from repo root):
 *   bun apps/vscode/scripts/run-aa01-c3c3c4c1c2c3c3c1-rp13-pair.ts [evidenceDir]
 */
import { execFileSync, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { copyFileSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { validateRp13PublicationArtifact } from "../src/shared/aa01-rp13-publication-artifact"

const REPO_ROOT = resolve(import.meta.dirname, "..", "..", "..")
const PROJECT_ROOT = join(REPO_ROOT, "apps", "vscode")
const WEBVIEW_ROOT = join(PROJECT_ROOT, "webview-ui")
const PRODUCER_CONFIG = "vitest.config.aa01c3c3c4c1.ts"
const CONSUMER_TEST =
	"src/components/chat/chat-view/__tests__/act-clinemm-vtk-aa-01-c3-c3-c4-c1-c2-c3-c3-c1.rp13-publication.consumer.test.tsx"
const DEFAULT_EVIDENCE_DIR = join(REPO_ROOT, ".factory", "evidence", "ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C3-C1")
const VALIDATOR_SCRIPT = join(DEFAULT_EVIDENCE_DIR, "validate-sp-queue-projection-join.ts")
const BUN = process.execPath

function git(args: string[]): string {
	return execFileSync("git", args, { cwd: REPO_ROOT, encoding: "utf8" }).trim()
}

function currentSource(): { head: string; tree: string; trackedClean: boolean } {
	const porcelain = git(["status", "--porcelain", "--untracked-files=no"])
	return {
		head: git(["rev-parse", "HEAD"]),
		tree: git(["rev-parse", "HEAD^{tree}"]),
		trackedClean: porcelain.length === 0,
	}
}

const sha256Text = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex")

function log(line: string): void {
	console.log(`[aa01-rp13-pair] ${line}`)
}

function fail(message: string): never {
	console.error(`[aa01-rp13-pair] FAIL: ${message}`)
	process.exit(1)
}

type ReportSummary = {
	ok: boolean
	total: number
	passed: number
	failed: number
	pending: number
	todo: number
	titles: string[]
	reason?: string
}

function readVitestReport(reportPath: string): ReportSummary {
	if (!existsSync(reportPath)) {
		return { ok: false, total: 0, passed: 0, failed: 0, pending: 0, todo: 0, titles: [], reason: "report missing" }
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
	return { ok, total, passed, failed, pending, todo, titles, ...(ok ? {} : { reason: "raw report not all green/zero-skip" }) }
}

type RunResult = { status: number; stdout: string; stderr: string }

function runVitest(cwd: string, args: string[], env: Record<string, string>): RunResult {
	const result = spawnSync(BUN, ["x", "vitest", "run", ...args], {
		cwd,
		env: { ...process.env, ...env },
		encoding: "utf8",
		maxBuffer: 64 * 1024 * 1024,
	})
	return { status: result.status ?? 1, stdout: result.stdout ?? "", stderr: result.stderr ?? "" }
}

function runConsumer(
	artifactPath: string,
	runId: string,
	source: { head: string; tree: string },
	consumerOutPath: string,
	consumerReportPath: string,
): { result: RunResult; report: ReportSummary } {
	const result = runVitest(WEBVIEW_ROOT, [CONSUMER_TEST, "--reporter=json", `--outputFile=${consumerReportPath}`], {
		AA01_RP13_ARTIFACT_PATH: artifactPath,
		AA01_RP13_RUN_ID: runId,
		AA01_RP13_MODE: "fresh_pair",
		AA01_RP13_EXPECTED_HEAD: source.head,
		AA01_RP13_EXPECTED_TREE: source.tree,
		AA01_RP13_CONSUMER_OUT: consumerOutPath,
	})
	return { result, report: readVitestReport(consumerReportPath) }
}

function main(): void {
	const evidenceDir = process.argv[2] ? resolve(process.argv[2]) : undefined
	const source = currentSource()
	log(`source head=${source.head} tree=${source.tree} trackedClean=${source.trackedClean}`)
	if (!source.trackedClean) fail("the tracked worktree is dirty — commit SUBJECT_HEAD/TREE before qualification")

	const runDir = mkdtempSync(join(tmpdir(), "aa01-rp13-pair-"))
	const runId = `rp13-${Date.now()}-${process.pid}`
	if (runId === "rp13run1") fail("fresh run id may not reuse the historic rp13run1 label")
	const artifactPath = join(runDir, "rp13-artifact.json")
	const hostReportPath = join(runDir, "rp13-host-report.json")
	const consumerOutPath = join(runDir, "rp13-consumer-out.json")
	const consumerReportPath = join(runDir, "rp13-consumer-report.json")
	log(`runDir=${runDir} runId=${runId}`)

	// 1. host producer (dedicated real-core configuration)
	const producer = runVitest(PROJECT_ROOT, ["--config", PRODUCER_CONFIG, "--reporter=json", `--outputFile=${hostReportPath}`], {
		AA01C3C4C2_RP08_EVENT_OUT: artifactPath,
		AA01_RP13_RUN_ID: runId,
		AA01_RP13_EXPECTED_HEAD: source.head,
		AA01_RP13_EXPECTED_TREE: source.tree,
	})
	const hostReport = readVitestReport(hostReportPath)
	log(`producer status=${producer.status} total=${hostReport.total} passed=${hostReport.passed} failed=${hostReport.failed}`)
	if (producer.status !== 0 || !hostReport.ok) {
		console.error(producer.stdout)
		console.error(producer.stderr)
		fail("host producer did not pass a zero-skip raw report")
	}
	if (hostReport.total !== 12 || hostReport.passed !== 12) {
		fail(`host producer report is not the 12-case zero-skip report (total=${hostReport.total})`)
	}
	for (const prefix of ["RP08-1 ", "RP08-2 "]) {
		if (!hostReport.titles.some((t) => t.startsWith(prefix))) fail(`host raw report missing case ${prefix.trim()}`)
	}
	if (!existsSync(artifactPath)) fail(`producer did not write the artifact at ${artifactPath}`)

	// 2. validate artifact against the INDEPENDENT subject capture + run id
	const rawArtifact = JSON.parse(readFileSync(artifactPath, "utf8")) as unknown
	let artifact: ReturnType<typeof validateRp13PublicationArtifact>
	try {
		artifact = validateRp13PublicationArtifact(rawArtifact, {
			runId,
			source: { head: source.head, tree: source.tree, trackedClean: true },
		})
	} catch (error) {
		fail(`artifact validation rejected producer output: ${(error as Error).message}`)
	}
	const rp081 = artifact.cases.find((c) => c.caseId === "RP08-1")
	const rp082 = artifact.cases.find((c) => c.caseId === "RP08-2")
	if (!rp081 || !rp082) fail("artifact missing RP08-1/RP08-2")
	const frameOf = (c: NonNullable<typeof rp081>, phase: string) => c.frames?.find((f) => f.phase === phase)
	const mId = frameOf(rp081, "F1_M_pending")?.actionableApprovalRequestId
	const aId = frameOf(rp081, "F5_A_awaits")?.actionableApprovalRequestId
	const noId = frameOf(rp082, "F1_M_pending")?.actionableApprovalRequestId
	if (!mId || !aId || !noId) fail("artifact frames do not carry actionable identities for M, A and RP08-2 M")
	if (new Set([mId, aId, noId]).size !== 3) fail("M / A / RP08-2 M approval identities are not distinct")
	log(
		`artifact validated: runId=${runId} cases=RP08-1,RP08-2 frames=${(rp081.frames ?? []).length}+${(rp082.frames ?? []).length}`,
	)

	// 3. webview consumer (positive) — fresh source-bound pair
	const consumer = runConsumer(artifactPath, runId, source, consumerOutPath, consumerReportPath)
	log(
		`consumer status=${consumer.result.status} total=${consumer.report.total} passed=${consumer.report.passed} failed=${consumer.report.failed}`,
	)
	if (consumer.result.status !== 0 || !consumer.report.ok || consumer.report.total !== 5 || consumer.report.passed !== 5) {
		console.error(consumer.result.stdout)
		console.error(consumer.result.stderr)
		fail("consumer qualification did not run/pass the 5 required QP cases (zero skips)")
	}
	for (const id of ["QP-1", "QP-2", "QP-3", "QP-4", "QP-5"]) {
		if (!consumer.report.titles.some((t) => t.startsWith(`${id} `))) fail(`consumer raw report missing ${id}`)
	}
	if (!existsSync(consumerOutPath)) fail("consumer did not write its observations artifact")
	const consumerOut = JSON.parse(readFileSync(consumerOutPath, "utf8")) as {
		mode?: string
		runId?: string
		artifactSha256?: string
		emissions?: Array<{
			role: string
			caseId: string
			phase: string
			responseType: string
			approvalRequestId: string | null
			byteLength: number
			sha256: string
			bytesBase64: string
		}>
	}
	if (consumerOut.mode !== "fresh_pair") fail(`consumer out mode ${String(consumerOut.mode)} != fresh_pair`)
	if (consumerOut.runId !== runId) fail(`consumer out run id ${String(consumerOut.runId)} != ${runId}`)
	if (consumerOut.artifactSha256 !== sha256Text(readFileSync(artifactPath, "utf8"))) {
		fail("consumer out artifact digest mismatch")
	}
	const responsesOf = (c: NonNullable<typeof rp081>, role: string) => (c.responses ?? []).find((r) => r.role === role)
	const byteJoinPairs: Array<{ consumerRole: string; caseId: string; hostRole: string }> = [
		{ consumerRole: "M_YES", caseId: "RP08-1", hostRole: "M" },
		{ consumerRole: "M_YES_AFTER_UNRELATED_F2", caseId: "RP08-1", hostRole: "M" },
		{ consumerRole: "A_YES", caseId: "RP08-1", hostRole: "A" },
		{ consumerRole: "M_delayed_after_F5", caseId: "RP08-1", hostRole: "M_stale_after_settle" },
		{ consumerRole: "M_NO", caseId: "RP08-2", hostRole: "M" },
	]
	const byteJoin: Array<Record<string, unknown>> = []
	for (const pair of byteJoinPairs) {
		const emitted = (consumerOut.emissions ?? []).find((e) => e.role === pair.consumerRole)
		const host = responsesOf(pair.caseId === "RP08-1" ? rp081 : rp082, pair.hostRole)
		if (!emitted) fail(`consumer did not emit ${pair.consumerRole}`)
		if (!host) fail(`host artifact missing response ${pair.caseId}/${pair.hostRole}`)
		if (emitted.bytesBase64 !== host.bytesBase64 || emitted.sha256 !== host.sha256) {
			fail(
				`byte join mismatch ${pair.consumerRole} <=> ${pair.caseId}/${pair.hostRole} (consumer ${emitted.sha256.slice(0, 12)} host ${host.sha256.slice(0, 12)})`,
			)
		}
		byteJoin.push({
			consumerRole: emitted.role,
			consumerCase: emitted.caseId,
			consumerPhase: emitted.phase,
			hostCase: pair.caseId,
			hostRole: pair.hostRole,
			sha256: emitted.sha256,
			byteLength: emitted.byteLength,
			equal: true,
		})
	}
	log(`byte join verified for ${byteJoin.length} response records`)

	// 4. five negative controls through the REAL consumer route (must fail closed)
	const tampered = rawArtifact as {
		subject: Record<string, unknown>
		cases: Array<{ frames: Array<{ stateJson: string; sha256: string }> }>
	}
	const negatives: Array<{ name: string; path: string; runId: string; expectedBoundary: string }> = []
	negatives.push({
		name: "missing",
		path: join(runDir, "missing-artifact.json"),
		runId,
		expectedBoundary: "artifact file absent",
	})
	const wrongHeadPath = join(runDir, "wrong-head.json")
	writeFileSync(wrongHeadPath, JSON.stringify({ ...tampered, subject: { ...tampered.subject, head: "0".repeat(40) } }), "utf8")
	negatives.push({
		name: "wrong-subject-head",
		path: wrongHeadPath,
		runId,
		expectedBoundary: "subject head mismatch",
	})
	const wrongTreePath = join(runDir, "wrong-tree.json")
	writeFileSync(wrongTreePath, JSON.stringify({ ...tampered, subject: { ...tampered.subject, tree: "0".repeat(40) } }), "utf8")
	negatives.push({
		name: "wrong-subject-tree",
		path: wrongTreePath,
		runId,
		expectedBoundary: "subject tree mismatch",
	})
	const alteredPath = join(runDir, "altered-bytes.json")
	const altered = {
		...tampered,
		cases: tampered.cases.map((c, ci) => ({
			...c,
			frames: c.frames.map((f, fi) => (ci === 0 && fi === 0 ? { ...f, stateJson: `${f.stateJson} ` } : f)),
		})),
	}
	writeFileSync(alteredPath, JSON.stringify(altered), "utf8")
	negatives.push({
		name: "altered-bytes",
		path: alteredPath,
		runId,
		expectedBoundary: "frame bytes do not match sha256",
	})
	const wrongRunPath = join(runDir, "wrong-run-id.json")
	writeFileSync(wrongRunPath, JSON.stringify({ ...tampered, runId: "wrong-run-id" }), "utf8")
	negatives.push({
		name: "wrong-run-id",
		path: wrongRunPath,
		runId,
		expectedBoundary: "run id mismatch",
	})
	const negativeResults: Array<Record<string, unknown>> = []
	for (const negative of negatives) {
		const out = join(runDir, `neg-${negative.name}-out.json`)
		const report = join(runDir, `neg-${negative.name}-report.json`)
		const outcome = runConsumer(negative.path, negative.runId, source, out, report)
		const passed = outcome.report.passed
		log(`negative[${negative.name}] status=${outcome.result.status} passed=${passed}`)
		if (outcome.result.status === 0 || passed > 0) {
			fail(`negative control "${negative.name}" was NOT rejected (status=${outcome.result.status}, passed=${passed})`)
		}
		negativeResults.push({
			name: negative.name,
			status: outcome.result.status,
			passed,
			rejected: true,
			expectedBoundary: negative.expectedBoundary,
			stderrTail: (outcome.result.stderr ?? "").split("\n").slice(-4).join("\n"),
		})
	}

	// 5. scope-local SP-QUEUE-PROJECTION-JOIN validator (independent invocation)
	if (!existsSync(VALIDATOR_SCRIPT)) fail(`scope-local validator missing: ${VALIDATOR_SCRIPT}`)
	const validator = spawnSync(
		BUN,
		[VALIDATOR_SCRIPT, source.head, source.tree, runId, artifactPath, hostReportPath, consumerOutPath, consumerReportPath],
		{ cwd: REPO_ROOT, env: process.env, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 },
	)
	log(`validator status=${validator.status}: ${(validator.stdout ?? "").trim()}`)
	if (validator.status !== 0) {
		console.error(validator.stdout)
		console.error(validator.stderr)
		fail("scope-local SP-QUEUE-PROJECTION-JOIN validator rejected the paired artifacts")
	}

	// 6. optional evidence capture
	if (evidenceDir) {
		copyFileSync(artifactPath, join(evidenceDir, "rp13-fresh-pair-artifact.json"))
		copyFileSync(hostReportPath, join(evidenceDir, "rp13-fresh-pair-host-report.json"))
		copyFileSync(consumerOutPath, join(evidenceDir, "rp13-fresh-pair-consumer-out.json"))
		copyFileSync(consumerReportPath, join(evidenceDir, "rp13-fresh-pair-consumer-report.json"))
		writeFileSync(
			join(evidenceDir, "rp13-fresh-pair-receipt.json"),
			`${JSON.stringify(
				{
					actId: "ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C3-C1",
					runId,
					subject: source,
					artifactSha256: sha256Text(readFileSync(artifactPath, "utf8")),
					hostReport: {
						total: hostReport.total,
						passed: hostReport.passed,
						failed: hostReport.failed,
						pending: hostReport.pending,
						todo: hostReport.todo,
					},
					consumerReport: {
						total: consumer.report.total,
						passed: consumer.report.passed,
						failed: consumer.report.failed,
						pending: consumer.report.pending,
						todo: consumer.report.todo,
					},
					identities: { m: mId, a: aId, noM: noId },
					byteJoin,
					negatives: negativeResults,
					validator: { status: validator.status, stdout: (validator.stdout ?? "").trim() },
					limits: [
						"TWO EXECUTED SPLIT PHASES (host producer then committed webview consumer); not observation of bytes crossing live IPC.",
						"Consumer input is the exact producer artifact bytes verbatim.",
						"Frame capture is via an explicit controlled flush of the real serializer (not automatic publication timing).",
					],
				},
				null,
				"\t",
			)}\n`,
			"utf8",
		)
		log(`evidence copies written to ${evidenceDir}`)
	}
	log(
		`QUALIFIED: fresh pair PASS runId=${runId} subject=${source.head}/${source.tree} negativesRejected=${negatives.length} byteJoin=${byteJoin.length}`,
	)
}

main()
