/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C3-C1 — PM-M19 ISOLATED MUTATION RUNNER.
 *
 * One closed, dedicated paired replay (no generalized producer):
 *  - creates an OWNED detached Git worktree of the frozen committed subject;
 *  - mirrors dependency node_modules as symlinks and generated artifacts as
 *    verified copies (the authoritative checkout is NEVER mutated);
 *  - runs the ACTUAL committed-webview consumer suite (QP-1..QP-5) against the
 *    SAME immutable host artifact bytes for baseline / mutant / restoration;
 *  - mutant PM-M19 edits ONLY apps/vscode/webview-ui/src/components/chat/
 *    chat-view/messageReducer.ts (applyStateSnapshot) so that a STALE
 *    publication ignores the publication revision guard and overwrites the
 *    committed state (the exact abstract M19 defect);
 *  - designates QP-3 RP13_STALE_PUBLICATION_ACTIONABILITY and requires its
 *    named semantic assertion "settled revision conserved" to fail;
 *  - replays the scope-local validator on baseline/restore (must PASS) and on
 *    the mutant (must REJECT);
 *  - removes ONLY the worktree it created.
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "..", "..", "..", "..")
const BUN = process.execPath
const sha256 = (v: string | Buffer): string => createHash("sha256").update(v).digest("hex")

const MUTANT_SOURCE = "apps/vscode/webview-ui/src/components/chat/chat-view/messageReducer.ts"
const CONSUMER_SUITE =
	"src/components/chat/chat-view/__tests__/act-clinemm-vtk-aa-01-c3-c3-c4-c1-c2-c3-c3-c1.rp13-publication.consumer.test.tsx"
const WEBVIEW_CWD = "apps/vscode/webview-ui"
const DESIGNATED_PREFIX = "QP-3 "
const EXPECTED_TOKENS = ["stale F1_M_pending: settled revision conserved"]

const ORIGINAL_BLOCK = `\tif (snapshotVersion !== 0 && snapshotVersion <= state.stateVersion) {
\t\t// A newer (or equal) snapshot already applied for the transcript — but a turnState with a
\t\t// higher seq may still need to move the UI forward, so don't bail before the seq gate.
\t\treturn applyTurnState(state, snapshotTurnState)
\t}`
const MUTANT_BLOCK = `\tif (snapshotVersion !== 0 && snapshotVersion <= state.stateVersion) {
\t\t// MUTATION PM-M19: stale publication ignores the revision guard and overwrites committed state
\t\treturn resetTo(snapshotEpoch, snapshotMessages, snapshotVersion, snapshotTurnState)
\t}`

const NODE_MODULES_MIRROR = [
	"node_modules",
	"apps/vscode",
	"apps/vscode/webview-ui",
	"sdk/packages/agents",
	"sdk/packages/core",
	"sdk/packages/llms",
	"sdk/packages/policy-host",
	"sdk/packages/sdk",
	"sdk/packages/shared",
	"sdk/packages/ui",
	"tools/formal-verification",
]
const GENERATED_MIRROR = ["apps/vscode/src/generated", "apps/vscode/src/shared/proto"]

const env = (name: string): string => (process.env[name] ?? "").trim()
const expectedHead = env("RP13_EXPECTED_HEAD")
const expectedTree = env("RP13_EXPECTED_TREE")
const runId = env("RP13_RUN_ID")
const artifactPath = resolve(env("RP13_ARTIFACT_PATH"))
const hostReportPath = resolve(env("RP13_HOST_REPORT_PATH"))
const outDir = resolve(env("RP13_OUT_DIR"))
const validatorPath = resolve(env("RP13_VALIDATOR_PATH"))

const failLines: string[] = []
const detail: string[] = []
const receipt: string[] = []

const fail = (line: string): void => {
	failLines.push(line)
}

const git = (args: readonly string[], cwd = REPO): { ok: boolean; out: string } => {
	const r = spawnSync("git", [...args], { cwd, encoding: "utf8" })
	return { ok: r.status === 0, out: r.status === 0 ? (r.stdout ?? "").trim() : (r.stderr ?? "").trim() }
}

if (!/^[0-9a-f]{40}$/.test(expectedHead)) fail(`EXPECTED_HEAD_ARG: ${expectedHead}`)
if (!/^[0-9a-f]{40}$/.test(expectedTree)) fail(`EXPECTED_TREE_ARG: ${expectedTree}`)
if (runId.length === 0 || runId === "rp13run1") fail(`RUN_ID_ARG: ${runId}`)
if (!existsSync(artifactPath)) fail(`ARTIFACT_MISSING: ${artifactPath}`)
if (!existsSync(hostReportPath)) fail(`HOST_REPORT_MISSING: ${hostReportPath}`)
if (!existsSync(validatorPath)) fail(`VALIDATOR_MISSING: ${validatorPath}`)
mkdirSync(outDir, { recursive: true })

const preflight = (): void => {
	const head = git(["rev-parse", "HEAD"]).out
	const tree = git(["rev-parse", "HEAD^{tree}"]).out
	if (head !== expectedHead) fail(`HEAD_MISMATCH: ${head} != ${expectedHead}`)
	if (tree !== expectedTree) fail(`TREE_MISMATCH: ${tree} != ${expectedTree}`)
	if (git(["status", "--porcelain", "--untracked-files=no"]).out.length > 0) fail("TRACKED_WORKDIRTY")
	if (env("RP13_IGNORE_DIRTY") !== "1" && git(["status", "--porcelain", "--untracked-files=no"]).out.length > 0) {
		// already recorded above; kept explicit for clarity
	}
	const artifactSha = sha256(readFileSync(artifactPath))
	detail.push(`RUN=${runId}`, `SUBJECT_HEAD=${expectedHead}`, `SUBJECT_TREE=${expectedTree}`)
	detail.push(`ARTIFACT=${artifactPath} ARTIFACT_SHA256=${artifactSha}`)
	detail.push(`HOST_REPORT=${hostReportPath} HOST_REPORT_SHA256=${sha256(readFileSync(hostReportPath))}`)
	detail.push(`VALIDATOR=${validatorPath} VALIDATOR_SHA256=${sha256(readFileSync(validatorPath))}`)
	receipt.push(`RUN=${runId}`, `SUBJECT_HEAD=${expectedHead}`, `SUBJECT_TREE=${expectedTree}`)
	receipt.push(`ARTIFACT_SHA256=${artifactSha}`)
}

if (failLines.length > 0) {
	writeFileSync(join(outDir, "pm-m19-preflight.log"), `${failLines.join("\n")}\n`, "utf8")
	process.stderr.write(`${failLines.join("\n")}\n`)
	process.exit(1)
}
preflight()
if (failLines.length > 0) {
	writeFileSync(join(outDir, "pm-m19-preflight.log"), `${failLines.join("\n")}\n`, "utf8")
	process.stderr.write(`${failLines.join("\n")}\n`)
	process.exit(1)
}

// ---------------------------------------------------------------------------
// 1. OWNED detached worktree of the frozen committed subject.
// ---------------------------------------------------------------------------
const worktreeRoot = join(REPO, ".worktrees")
mkdirSync(worktreeRoot, { recursive: true })
const wtPath = join(worktreeRoot, `aa01-rp13-pm-m19-${Date.now()}-${process.pid}`)
const addWt = git(["worktree", "add", "--detach", wtPath, expectedHead])
if (!addWt.ok) {
	writeFileSync(join(outDir, "pm-m19-preflight.log"), `WORKTREE_ADD_FAILED: ${addWt.out}\n`, "utf8")
	process.stderr.write(`WORKTREE_ADD_FAILED: ${addWt.out}\n`)
	process.exit(1)
}
let wtRemoved = false
const cleanupWt = (): void => {
	if (wtRemoved) return
	wtRemoved = true
	if (existsSync(wtPath)) git(["worktree", "remove", "--force", wtPath])
	if (existsSync(wtPath)) rmSync(wtPath, { recursive: true, force: true })
}
process.on("uncaughtException", (error) => {
	try {
		cleanupWt()
	} catch {
		// best effort, owned worktree only
	}
	process.stderr.write(`UNCAUGHT: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`)
	process.exit(1)
})

const wtHead = git(["rev-parse", "HEAD"], wtPath).out
const wtTree = git(["rev-parse", "HEAD^{tree}"], wtPath).out
if (wtHead !== expectedHead || wtTree !== expectedTree) fail(`WORKTREE_IDENTITY: ${wtHead}/${wtTree}`)
if (git(["status", "--porcelain", "--untracked-files=no"], wtPath).out.length > 0) fail("WORKTREE_DIRTY")
detail.push(`WORKTREE=${wtPath}`, `WORKTREE_HEAD=${wtHead}`, `WORKTREE_TREE=${wtTree}`)

for (const rel of NODE_MODULES_MIRROR) {
	const src = join(REPO, rel, "node_modules")
	if (!existsSync(src)) continue
	const dst = join(wtPath, rel, "node_modules")
	if (existsSync(dst)) continue
	mkdirSync(dirname(dst), { recursive: true })
	symlinkSync(src, dst)
}
for (const rel of GENERATED_MIRROR) {
	const src = join(REPO, rel)
	const dst = join(wtPath, rel)
	if (!existsSync(src) || existsSync(dst)) continue
	spawnSync("cp", ["-R", src, dst], { cwd: REPO })
}
// Gitignored generated webview gRPC client (not source, not in the frozen tree).
const GENERATED_FILES = ["apps/vscode/webview-ui/src/services/grpc-client.ts"]
for (const rel of GENERATED_FILES) {
	const src = join(REPO, rel)
	const dst = join(wtPath, rel)
	if (!existsSync(src) || existsSync(dst)) continue
	mkdirSync(dirname(dst), { recursive: true })
	spawnSync("cp", [src, dst], { cwd: REPO })
}
if (GENERATED_FILES.some((rel) => !existsSync(join(wtPath, rel)))) {
	writeFileSync(join(outDir, "pm-m19-preflight.log"), "GENERATED_FILE_MIRROR_MISSING\n", "utf8")
	process.exit(1)
}

const mutantFile = join(wtPath, MUTANT_SOURCE)
const originalContent = readFileSync(mutantFile, "utf8")
const originalSha = sha256(originalContent)
detail.push(`MUTANT_SOURCE=${MUTANT_SOURCE}`, `MUTANT_SOURCE_ORIGINAL_SHA256=${originalSha}`)
if (originalContent.split(ORIGINAL_BLOCK).length !== 2) fail(`MUTANT_BLOCK_NOT_UNIQUE_IN_SOURCE: ${MUTANT_SOURCE}`)
if (failLines.length > 0) {
	cleanupWt()
	writeFileSync(join(outDir, "pm-m19-preflight.log"), `${failLines.join("\n")}\n`, "utf8")
	process.stderr.write(`${failLines.join("\n")}\n`)
	process.exit(1)
}

// ---------------------------------------------------------------------------
// 2. Phase execution (identical argv / env / cwd / artifact for all phases).
// ---------------------------------------------------------------------------
type AssertionRecord = { title: string; status: string; failureMessages: string[] }
type PhaseResult = {
	phase: string
	exit: number
	total: number
	passed: number
	failed: number
	skipped: number
	designated: AssertionRecord[]
	assertions: AssertionRecord[]
	reportPath: string
	outPath: string
	logPath: string
}

const vitestConfigSha = sha256(readFileSync(join(wtPath, WEBVIEW_CWD, "vite.config.ts")))
detail.push(`WEBVIEW_CONFIG=${WEBVIEW_CWD}/vite.config.ts WEBVIEW_CONFIG_SHA256=${vitestConfigSha}`)

function runPhase(phase: string, expectedSourceSha: string): PhaseResult {
	const actualSha = sha256(readFileSync(mutantFile))
	if (actualSha !== expectedSourceSha) fail(`PHASE_SOURCE_SHA_MISMATCH: ${phase} ${actualSha} != ${expectedSourceSha}`)
	const outPath = join(outDir, `pm-m19-${phase}-consumer-out.json`)
	const reportPath = join(outDir, `pm-m19-${phase}-report.json`)
	const logPath = join(outDir, `pm-m19-${phase}.log`)
	const r = spawnSync(BUN, ["x", "vitest", "run", CONSUMER_SUITE, "--reporter=json", `--outputFile=${reportPath}`], {
		cwd: join(wtPath, WEBVIEW_CWD),
		env: {
			...process.env,
			AA01_RP13_ARTIFACT_PATH: artifactPath,
			AA01_RP13_RUN_ID: runId,
			AA01_RP13_MODE: "fresh_pair",
			AA01_RP13_EXPECTED_HEAD: expectedHead,
			AA01_RP13_EXPECTED_TREE: expectedTree,
			AA01_RP13_CONSUMER_OUT: outPath,
		},
		encoding: "utf8",
		maxBuffer: 64 * 1024 * 1024,
	})
	writeFileSync(
		logPath,
		`PHASE=${phase}\nEXIT=${String(r.status)}\nSOURCE_SHA256=${actualSha}\n--- STDOUT ---\n${r.stdout ?? ""}\n--- STDERR ---\n${r.stderr ?? ""}\n`,
		"utf8",
	)
	const raw = existsSync(reportPath) ? (JSON.parse(readFileSync(reportPath, "utf8")) as Record<string, unknown>) : {}
	const assertions: AssertionRecord[] = []
	for (const tr of (raw.testResults as Array<Record<string, unknown>> | undefined) ?? []) {
		for (const a of (tr.assertionResults as Array<Record<string, unknown>> | undefined) ?? []) {
			assertions.push({
				title: String(a.title ?? ""),
				status: String(a.status ?? ""),
				failureMessages: ((a.failureMessages as string[] | undefined) ?? []).map(String),
			})
		}
	}
	const result: PhaseResult = {
		phase,
		exit: r.status ?? 1,
		total: Number(raw.numTotalTests ?? 0),
		passed: Number(raw.numPassedTests ?? 0),
		failed: Number(raw.numFailedTests ?? 0),
		skipped: Number(raw.numPendingTests ?? 0) + Number(raw.numTodoTests ?? 0),
		designated: assertions.filter((a) => a.title.startsWith(DESIGNATED_PREFIX)),
		assertions,
		reportPath,
		outPath,
		logPath,
	}
	detail.push(
		`PHASE=${phase} EXIT=${result.exit} TOTAL=${result.total} PASSED=${result.passed} FAILED=${result.failed} SKIPPED=${result.skipped} SOURCE_SHA256=${actualSha}`,
	)
	return result
}

function replayValidator(phase: string, result: PhaseResult): { status: number; stdout: string; stderr: string } {
	const r = spawnSync(
		BUN,
		[validatorPath, expectedHead, expectedTree, runId, artifactPath, hostReportPath, result.outPath, result.reportPath],
		{ cwd: REPO, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 },
	)
	const stdout = r.stdout ?? ""
	const stderr = r.stderr ?? ""
	writeFileSync(
		join(outDir, `pm-m19-${phase}-validator.log`),
		`PHASE=${phase}\nEXIT=${String(r.status)}\n--- STDOUT ---\n${stdout}\n--- STDERR ---\n${stderr}\n`,
		"utf8",
	)
	detail.push(`VALIDATOR_REPLAY phase=${phase} exit=${String(r.status)} stdout=${stdout.trim()} stderr=${stderr.trim()}`)
	return { status: r.status ?? 1, stdout, stderr }
}

const baseline = runPhase("baseline", originalSha)
if (baseline.exit !== 0 || baseline.total !== 5 || baseline.passed !== 5 || baseline.failed !== 0 || baseline.skipped !== 0) {
	fail(`BASELINE_NOT_GREEN: exit=${baseline.exit} total=${baseline.total} passed=${baseline.passed}`)
}

const mutatedContent = originalContent.replace(ORIGINAL_BLOCK, MUTANT_BLOCK)
if (mutatedContent === originalContent) fail("MUTATION_NOT_APPLIED")
const mutantSha = sha256(mutatedContent)
writeFileSync(mutantFile, mutatedContent, "utf8")
detail.push(`MUTANT_SOURCE_MUTANT_SHA256=${mutantSha}`)
if (git(["status", "--porcelain", "--untracked-files=no"], wtPath).out.length === 0) fail("MUTANT_NOT_OBSERVED_BY_GIT")
const mutant = runPhase("mutant", mutantSha)
const designated = mutant.designated
if (designated.length !== 1) fail(`DESIGNATED_CASE_COUNT: ${designated.length}`)
const designatedRecord = designated[0]
if (designatedRecord?.status !== "failed") fail(`DESIGNATED_CASE_NOT_FAILED: ${designatedRecord?.status}`)
const failureText = (designatedRecord?.failureMessages ?? []).join("\n")
for (const token of EXPECTED_TOKENS) {
	if (!failureText.includes(token)) fail(`EXPECTED_TOKEN_MISSING: ${token}`)
}
if (mutant.exit !== 1) fail(`MUTANT_EXIT_NOT_1: ${mutant.exit}`)
if (mutant.failed < 1) fail(`MUTANT_NO_FAILURES: failed=${mutant.failed}`)
const failedTitles = mutant.assertions.filter((a) => a.status === "failed").map((a) => a.title.slice(0, 48))
detail.push(`MUTANT_FAILED_CASES=${failedTitles.join(" ; ")}`)
// The mutated revision guard is shared by every stale-publication QP case; the
// KILL is the DESIGNATED QP-3 named assertion, and every collateral failure
// must still be a QP case (never a compile/setup or unrelated-suite failure).
if (mutant.assertions.some((a) => a.status === "failed" && !a.title.startsWith("QP-"))) {
	fail("MUTANT_NON_QP_FAILURE")
}
if (!failureText.includes(`${wtPath}/`)) fail("FAILURE_NOT_FROM_OWNED_WORKTREE")
detail.push(`DESIGNATED_CASE=QP-3 STATUS=${designatedRecord?.status}`)
detail.push(`DESIGNATED_REASON=${failureText.split("\n")[0]}`)

writeFileSync(mutantFile, originalContent, "utf8")
if (sha256(readFileSync(mutantFile)) !== originalSha) fail("RESTORE_SHA_MISMATCH")
if (git(["status", "--porcelain", "--untracked-files=no"], wtPath).out.length > 0) fail("RESTORE_WORKTREE_NOT_CLEAN")
const restore = runPhase("restore", originalSha)
if (restore.exit !== 0 || restore.total !== 5 || restore.passed !== 5 || restore.failed !== 0 || restore.skipped !== 0) {
	fail(`RESTORE_NOT_GREEN: exit=${restore.exit} total=${restore.total} passed=${restore.passed}`)
}

const vBaseline = replayValidator("baseline", baseline)
if (vBaseline.status !== 0 || !vBaseline.stdout.includes("SP_QUEUE_PROJECTION_JOIN_LOCAL_RECEIPT_VALID")) {
	fail(`VALIDATOR_BASELINE_NOT_VALID: ${vBaseline.stderr.trim()}`)
}
const vMutant = replayValidator("mutant", mutant)
if (vMutant.status === 0) fail("VALIDATOR_MUTANT_ACCEPTED")
const vRestore = replayValidator("restore", restore)
if (vRestore.status !== 0 || !vRestore.stdout.includes("SP_QUEUE_PROJECTION_JOIN_LOCAL_RECEIPT_VALID")) {
	fail(`VALIDATOR_RESTORE_NOT_VALID: ${vRestore.stderr.trim()}`)
}

const verdict = failLines.length === 0 ? "KILLED" : "NOT_KILLED"
const registration = {
	variant: "PM-M19",
	activationId: "ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C3-C1",
	proofFamily: "M19",
	protection: "RP-13-PUBLICATION-IDENTITY",
	defect:
		"stale publication ignores the publication revision guard and overwrites the committed state (applyStateSnapshot resets to the snapshot instead of only advancing the seq-gated turnState)",
	source: { path: MUTANT_SOURCE, originalSha256: originalSha, mutantSha256: mutantSha },
	edit: { oldText: ORIGINAL_BLOCK, newText: MUTANT_BLOCK },
	suite: {
		path: CONSUMER_SUITE,
		cwd: WEBVIEW_CWD,
		config: `${WEBVIEW_CWD}/vite.config.ts`,
		configSha256: vitestConfigSha,
		argv: ["bun", "x", "vitest", "run", CONSUMER_SUITE, "--reporter=json", "--outputFile=<report>"],
	},
	designatedCase: {
		prefix: DESIGNATED_PREFIX,
		assertion: "stale F1_M_pending: settled revision conserved",
		expectedTokens: EXPECTED_TOKENS,
	},
	hostArtifact: {
		path: artifactPath,
		sha256: sha256(readFileSync(artifactPath)),
		hostReportPath,
		hostReportSha256: sha256(readFileSync(hostReportPath)),
	},
	subject: { head: expectedHead, tree: expectedTree, runId },
	phases: {
		baseline: {
			exit: baseline.exit,
			total: baseline.total,
			passed: baseline.passed,
			skipped: baseline.skipped,
			sourceSha256: originalSha,
		},
		mutant: {
			exit: mutant.exit,
			total: mutant.total,
			passed: mutant.passed,
			failed: mutant.failed,
			skipped: mutant.skipped,
			sourceSha256: mutantSha,
			designatedStatus: designatedRecord?.status ?? null,
			designatedReason: failureText.split("\n")[0] ?? "",
		},
		restore: {
			exit: restore.exit,
			total: restore.total,
			passed: restore.passed,
			skipped: restore.skipped,
			sourceSha256: originalSha,
		},
	},
	validatorReplay: {
		baseline: { exit: vBaseline.status, verdict: vBaseline.status === 0 ? "LOCAL_RECEIPT_VALID" : "REJECTED" },
		mutant: { exit: vMutant.status, verdict: vMutant.status === 0 ? "ACCEPTED" : "REJECTED" },
		restore: { exit: vRestore.status, verdict: vRestore.status === 0 ? "LOCAL_RECEIPT_VALID" : "REJECTED" },
	},
	verdict,
	failures: failLines,
}
writeFileSync(join(outDir, "pm-m19-registration.json"), `${JSON.stringify(registration, null, 2)}\n`, "utf8")
receipt.push(`VARIANT=PM-M19 VERDICT=${verdict}`)
receipt.push(`SOURCE=${MUTANT_SOURCE}`)
receipt.push(`ORIGINAL_SHA256=${originalSha} MUTANT_SHA256=${mutantSha}`)
receipt.push(`SUITE=${CONSUMER_SUITE} CWD=${WEBVIEW_CWD}`)
receipt.push(`DESIGNATED_CASE=QP-3 DESIGNATED_STATUS=${designatedRecord?.status ?? "MISSING"}`)
receipt.push(`EXPECTED_TOKENS=${EXPECTED_TOKENS.join(" | ")}`)
receipt.push(`BASELINE exit=${baseline.exit} total=${baseline.total} passed=${baseline.passed} skipped=${baseline.skipped}`)
receipt.push(`MUTANT exit=${mutant.exit} total=${mutant.total} passed=${mutant.passed} failed=${mutant.failed} skipped=${mutant.skipped}`)
receipt.push(`RESTORE exit=${restore.exit} total=${restore.total} passed=${restore.passed} skipped=${restore.skipped}`)
receipt.push(`VALIDATOR_REPLAY baseline=${vBaseline.status} mutant=${vMutant.status} restore=${vRestore.status}`)
if (failLines.length > 0) receipt.push(`FAILURES=${failLines.join(" | ")}`)
writeFileSync(join(outDir, "pm-m19-receipt.txt"), `${receipt.join("\n")}\n`, "utf8")
cleanupWt()
detail.push(`WORKTREE_REMOVED=${!existsSync(wtPath)}`)
writeFileSync(join(outDir, "pm-m19-detail.txt"), `${detail.join("\n")}\n`, "utf8")
process.stdout.write(`${receipt.join("\n")}\n`)
process.exit(failLines.length === 0 ? 0 : 1)
