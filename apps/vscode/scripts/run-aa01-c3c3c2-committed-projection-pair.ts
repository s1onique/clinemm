/**
 * ACT-CLINEMM-VTK-AA-01-C3-C3-C2 (F02) — paired committed-projection
 * qualification runner.
 *
 * The split witness has two halves:
 *   - HOST PRODUCER (`apps/vscode`, node env) writes the real wire artifact;
 *   - WEBVIEW CONSUMER (`apps/vscode/webview-ui`, jsdom) reads ONLY that
 *     artifact and drives the real reception path.
 *
 * This runner is the QUALIFICATION ROUTE. It:
 *   1. mints a FRESH ISOLATED run directory (never a fixed/reused path);
 *   2. runs the producer with `AA01_PROJECTION_RUN_DIR` / `_RUN_ID` and
 *      requires producer exit 0 + the artifact to exist;
 *   3. validates the artifact against the CURRENT frozen source
 *      (`head` + `tree` + `trackedClean` — the whole committed tree, not a
 *      handpicked subset) and the exact run identity, using the SAME shared
 *      contract the consumer uses;
 *   4. runs the consumer against that exact path/run identity and requires it
 *      to have executed the qualification cases (passed >= 4, skipped === 0);
 *   5. fails closed on a missing / wrong-subject / altered / wrong-run-id
 *      artifact (negative controls executed through the real consumer route).
 *
 * Usage (from repo root):
 *   bun apps/vscode/scripts/run-aa01-c3c3c2-committed-projection-pair.ts
 */
import { execFileSync, spawnSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { validateProjectionArtifact } from "../src/shared/aa01-c3c3c2-projection-artifact"

const REPO_ROOT = join(import.meta.dirname, "..", "..", "..")
const PROJECT_ROOT = join(REPO_ROOT, "apps", "vscode")
const WEBVIEW_ROOT = join(PROJECT_ROOT, "webview-ui")
const PRODUCER_TEST = "src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c1.committed-projection.host.test.ts"
const CONSUMER_TEST =
	"src/components/chat/chat-view/__tests__/act-clinemm-vtk-aa-01-c3-c3-c1.committed-projection.consumer.test.tsx"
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

type RunResult = { status: number; stdout: string; stderr: string; passed: number; skipped: number }

function runVitest(cwd: string, args: string[], env: Record<string, string>): RunResult {
	const result = spawnSync(BUN, ["x", "vitest", "run", ...args], {
		cwd,
		env: { ...process.env, ...env },
		encoding: "utf8",
		maxBuffer: 32 * 1024 * 1024,
	})
	const stdout = result.stdout ?? ""
	const stderr = result.stderr ?? ""
	const passed = Number(stdout.match(/Tests\s+(\d+)\s+passed/)?.[1] ?? 0)
	const skipped = Number(stdout.match(/Tests\s+.*?(\d+)\s+skipped/)?.[1] ?? 0)
	return { status: result.status ?? 1, stdout, stderr, passed, skipped }
}

function log(line: string): void {
	console.log(`[aa01-c3c3c2-pair] ${line}`)
}

function fail(message: string): never {
	console.error(`[aa01-c3c3c2-pair] FAIL: ${message}`)
	process.exit(1)
}

function runConsumer(artifactPath: string, runId: string): RunResult {
	return runVitest(WEBVIEW_ROOT, [CONSUMER_TEST], {
		AA01_PROJECTION_ARTIFACT_PATH: artifactPath,
		AA01_PROJECTION_RUN_ID: runId,
	})
}

function main(): void {
	const source = currentSource()
	log(`source head=${source.head} tree=${source.tree} trackedClean=${source.trackedClean}`)
	if (!source.trackedClean) {
		fail("the tracked worktree is dirty — freeze SUBJECT_HEAD/TREE (commit) before qualification")
	}

	// 1. fresh isolated run directory
	const runDir = mkdtempSync(join(REPO_ROOT, "tmp", "aa01c3c3c2-pair-"))
	const runId = `aa01c3c3c2-${Date.now()}-${process.pid}`
	const artifactPath = join(runDir, "artifact.json")
	log(`runDir=${runDir} runId=${runId}`)

	// 2. producer
	const producer = runVitest(PROJECT_ROOT, ["--config", "vitest.config.ts", PRODUCER_TEST], {
		AA01_PROJECTION_RUN_DIR: runDir,
		AA01_PROJECTION_RUN_ID: runId,
	})
	log(`producer status=${producer.status} passed=${producer.passed}`)
	if (producer.status !== 0) {
		console.error(producer.stdout)
		console.error(producer.stderr)
		fail("producer failed")
	}
	if (!existsSync(artifactPath)) {
		fail(`producer did not write the artifact at ${artifactPath}`)
	}

	// 3. validate artifact against frozen source + run id
	const raw = JSON.parse(readFileSync(artifactPath, "utf8")) as unknown
	let artifactValidated = false
	try {
		const artifact = validateProjectionArtifact(raw, { runId, source })
		artifactValidated = artifact.frames.length === 6
	} catch (error) {
		fail(`artifact validation rejected producer output: ${(error as Error).message}`)
	}
	log(`artifact validated against frozen source + run id: ${artifactValidated}`)

	// 4. consumer (positive)
	const consumer = runConsumer(artifactPath, runId)
	log(`consumer status=${consumer.status} passed=${consumer.passed} skipped=${consumer.skipped}`)
	if (consumer.status !== 0 || consumer.passed < 4 || consumer.skipped !== 0) {
		console.error(consumer.stdout)
		console.error(consumer.stderr)
		fail("consumer qualification did not run/pass the required cases")
	}

	// 5. negative controls through the REAL consumer route (must fail closed)
	const tampered = JSON.parse(readFileSync(artifactPath, "utf8")) as {
		runId: string
		source: { head: string; tree: string; trackedClean: boolean }
		frames: Array<{ label: string; stateJson: string; sha256: string }>
	}
	const negatives: Array<{ name: string; path: string; runId: string }> = []

	const missingPath = join(runDir, "missing-artifact.json")
	negatives.push({ name: "missing", path: missingPath, runId })

	const wrongSubjectPath = join(runDir, "wrong-subject.json")
	writeFileSync(
		wrongSubjectPath,
		JSON.stringify({ ...tampered, source: { ...tampered.source, tree: "0".repeat(40) } }),
		"utf8",
	)
	negatives.push({ name: "wrong-subject", path: wrongSubjectPath, runId })

	const alteredBytesPath = join(runDir, "altered-bytes.json")
	const alteredFrames = tampered.frames.map((frame, index) =>
		index === 0 ? { ...frame, stateJson: `${frame.stateJson} ` } : frame,
	)
	writeFileSync(alteredBytesPath, JSON.stringify({ ...tampered, frames: alteredFrames }), "utf8")
	negatives.push({ name: "altered-bytes", path: alteredBytesPath, runId })

	const wrongRunIdPath = join(runDir, "wrong-run-id.json")
	writeFileSync(wrongRunIdPath, JSON.stringify({ ...tampered, runId: "wrong-run-id" }), "utf8")
	negatives.push({ name: "wrong-run-id", path: wrongRunIdPath, runId })

	for (const negative of negatives) {
		const outcome = runConsumer(negative.path, negative.runId)
		log(`negative[${negative.name}] status=${outcome.status} passed=${outcome.passed}`)
		if (outcome.status === 0 || outcome.passed > 0) {
			fail(`negative control "${negative.name}" was NOT rejected (status=${outcome.status}, passed=${outcome.passed})`)
		}
	}

	log(
		`QUALIFIED: producer+consumer PASS (passed=${consumer.passed}), artifactValidated=${artifactValidated}, negativesRejected=${negatives.length}`,
	)
	log(`artifact=${artifactPath}`)
}

main()
