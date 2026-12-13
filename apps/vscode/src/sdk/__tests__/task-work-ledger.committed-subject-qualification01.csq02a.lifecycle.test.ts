/**
 * ACT-CLINEMM-COMMITTED-SUBJECT-QUALIFICATION-PRODUCER-01 (CSQ-02A) — C09 / C10:
 * THE BOUNDED EXECUTION LIFECYCLE.
 *
 * Both controls execute a REAL committed subject whose authorized test genuinely
 * takes longer than the observed window, and both consume the INCUMBENT
 * `CommandJobManager` lifecycle — deadline termination and cancellation — rather
 * than any producer-invented stopping mechanism.
 *
 * What must hold in both cases:
 *
 *   - the outcome is NEVER `pass`;
 *   - the terminal class is the manager's own (`deadline_exceeded` / `cancelled`);
 *   - the producer-owned workspace is still cleaned up; and
 *   - the retained manifest records the truthful terminal state, so a future
 *     consumer can tell a timeout from a subject failure.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL — real subprocesses against controlled fixtures.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import {
	defineCommittedSubjectCheck,
	runCommittedSubjectQualification,
	validateCommittedSubjectQualificationEvidence,
} from "../task-work-ledger/committed-subject-qualification"

const BUN_EXECUTABLE = (() => {
	const versions = process.versions as Record<string, string | undefined>
	if (versions.bun !== undefined) return process.execPath
	const candidates = [path.join(process.env.HOME ?? "", ".bun", "bin", "bun"), "/usr/local/bin/bun", "/opt/homebrew/bin/bun"]
	const found = candidates.find((candidate) => fs.existsSync(candidate))
	if (found === undefined) throw new Error("the CSQ-02A lifecycle witnesses require a bun runtime")
	return found
})()

/**
 * A committed test that PASSES, but only after a real bounded delay.
 *
 * The delay EXCEEDS the authorized execution deadline (so C09 can observe a
 * deadline), and the test declares its OWN longer timeout so bun's default
 * 5000 ms per-test limit cannot turn it into a subject failure — the fixture must
 * isolate the LIFECYCLE question, not accidentally test bun's timeout.
 */
const SLOW_TEST =
	'import { expect, test } from "bun:test"\n\ntest("sleeps then passes", async () => {\n' +
	"\tawait Bun.sleep(6000)\n\texpect(1).toBe(1)\n}, 30_000)\n"

const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const savedSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

function git(cwd: string, args: readonly string[]): string {
	return execFileSync("git", [...args], { cwd, encoding: "utf8" }).trim()
}

function createRepository(): string {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "csq02a-life-"))
	tempRoots.push(root)
	git(root, ["init", "-q", "-b", "main"])
	git(root, ["config", "user.email", "csq02a@example.invalid"])
	git(root, ["config", "user.name", "CSQ-02A"])
	git(root, ["config", "commit.gpgsign", "false"])
	return root
}

function commitSlowSubject(root: string): string {
	fs.mkdirSync(path.join(root, "test"), { recursive: true })
	fs.writeFileSync(path.join(root, "test", "calc.test.ts"), SLOW_TEST)
	git(root, ["add", "-A"])
	git(root, ["commit", "-q", "-m", "a slow but passing check"])
	return git(root, ["rev-parse", "HEAD"])
}

function createManager(maxExecutionDeadlineMs: number): CommandJobManager {
	const manager = new CommandJobManager({ maxExecutionDeadlineMs, maxWaitBudgetMs: 60_000 })
	managers.push(manager)
	return manager
}

function slowCheck(maximumExecutionMs: number) {
	const definition = defineCommittedSubjectCheck({
		checkId: "csq02a.lifecycle.bun-test.v1",
		executablePath: BUN_EXECUTABLE,
		testSelection: ["test/calc.test.ts"],
		minimumDiscoveredTests: 1,
		maximumExecutionMs,
	})
	if (definition.kind !== "defined") throw new Error(`the lifecycle check was refused: ${definition.cause}`)
	return definition.check
}

beforeEach(() => {
	// The Seatbelt default refuses the spawn in this hermetic witness; the
	// break-glass `off` setting selects the CLASSIC supervised spawn the incumbent
	// command-job-manager witnesses use. The invocation is a REAL process either way.
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})

afterEach(() => {
	if (savedSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = savedSandbox
	for (const manager of managers.splice(0)) manager.dispose?.()
	for (const root of tempRoots.splice(0)) fs.rmSync(root, { recursive: true, force: true })
})

describe("C09 — real bounded timeout", () => {
	/**
	 * The authorized deadline (900 ms) is shorter than the check's real runtime
	 * (≈6 s), so the INCUMBENT manager terminates it. The producer must classify that
	 * as a timeout — never as a pass and never as a subject failure.
	 */
	test("C09 an execution that exceeds its deadline is a truthful timeout", async () => {
		const repository = createRepository()
		const commitOid = commitSlowSubject(repository)
		const result = await runCommittedSubjectQualification({
			invocationId: "inv-c09",
			taskId: "task-c09",
			repositoryRoot: repository,
			revision: commitOid,
			check: slowCheck(900),
			manager: createManager(60_000),
			evidenceDestination: fs.mkdtempSync(path.join(os.tmpdir(), "csq02a-life-ev-")),
			waitBudgetMs: 60_000,
		})

		expect(result.outcome).toBe("timeout")
		expect(result.cause).toBe("execution_deadline_exceeded")
		expect(result.execution?.terminalState).toBe("deadline_exceeded")
		expect(result.execution?.timeout).toBe(true)
		expect(result.execution?.cancelled).toBe(false)
		// The check never produced a verdict, so no success criteria are satisfied.
		expect(result.evidence?.manifestPath).toBeDefined()
		const validation = validateCommittedSubjectQualificationEvidence({
			manifestPath: result.evidence?.manifestPath ?? "",
			expectation: { invocationId: "inv-c09", commitOid },
		})
		expect(validation.valid).toBe(false)
		expect(validation.cause).toBe("outcome_not_pass")
		// And the producer-owned workspace was cleaned up: no orphaned job directory.
		expect(result.workspaceDisposed).toBe(true)
	}, 120_000)
})

describe("C10 — real cancellation", () => {
	/**
	 * The invocation is CANCELLED through the incumbent authority while it is really
	 * running. The producer must consume that terminal record truthfully.
	 */
	test("C10 a cancelled qualification is a truthful cancellation with bounded cleanup", async () => {
		const repository = createRepository()
		const commitOid = commitSlowSubject(repository)
		const manager = createManager(60_000)
		let cancelledJobId: string | null = null
		const result = await runCommittedSubjectQualification({
			invocationId: "inv-c10",
			taskId: "task-c10",
			repositoryRoot: repository,
			revision: commitOid,
			check: slowCheck(60_000),
			manager,
			evidenceDestination: fs.mkdtempSync(path.join(os.tmpdir(), "csq02a-life-ev-")),
			waitBudgetMs: 60_000,
			onExecutionStarted: ({ jobId }) => {
				cancelledJobId = jobId
				setTimeout(() => {
					void manager.cancel({ jobId })
				}, 200)
			},
		})

		expect(cancelledJobId).not.toBeNull()
		expect(result.outcome).toBe("cancelled")
		expect(result.cause).toBe("execution_cancelled")
		expect(result.execution?.terminalState).toBe("cancelled")
		expect(result.execution?.cancelled).toBe(true)
		expect(result.execution?.timeout).toBe(false)
		// The manager — not the producer — owns the terminal state, and the job is
		// terminal (no orphan qualification job remains active).
		const status = await manager.status({ jobId: cancelledJobId ?? "", waitMs: 0 })
		expect(status.ok).toBe(true)
		if (status.ok) expect(status.snapshot.state).toBe("cancelled")
		expect(result.workspaceDisposed).toBe(true)
	}, 120_000)
})

describe("C29 — settlement when the observation budget expires first", () => {
	/**
	 * The authorized deadline is 30 s but the producer is given only a 300 ms
	 * OBSERVATION budget, so `status` returns while the invocation is still running.
	 *
	 * CSQ-02A returned `unavailable` there and walked away: the workspace stayed owned
	 * by a live process with no owner responsible for its eventual disposal. The
	 * correction must SETTLE ownership — cancel through the incumbent authority, drain
	 * the terminal record and dispose — and report the truthful cancellation.
	 */
	test("C29 a live invocation beyond the observation budget is settled and disposed", async () => {
		const repository = createRepository()
		const commitOid = commitSlowSubject(repository)
		const result = await runCommittedSubjectQualification({
			invocationId: "inv-c29",
			taskId: "task-c29",
			repositoryRoot: repository,
			revision: commitOid,
			check: slowCheck(30_000),
			manager: createManager(60_000),
			evidenceDestination: fs.mkdtempSync(path.join(os.tmpdir(), "csq02a-life-ev-")),
			// SHORTER than the process lifetime: the terminal record cannot arrive in it.
			waitBudgetMs: 300,
		})
		// Ownership was settled through cancellation, not abandoned.
		expect(result.outcome).toBe("cancelled")
		expect(result.cause).toContain("terminal_not_observed_within_wait_budget_settled_by_manager_cancel")
		expect(result.execution?.terminalState).toBe("cancelled")
		// DISPOSAL IS THE DIRECT OBSERVATION HERE. A global count of `clinemm-csq-*`
		// entries is not load-bearing in this witness: the suite executes test files
		// concurrently, so another file's live workspace can appear between samples.
		// The serialized cleanup control is C18 in the main suite.
		expect(result.workspaceDisposed).toBe(true)
		// A non-terminal trajectory never produces qualifying evidence.
		expect(result.evidence).toBeNull()
	}, 120_000)
})
