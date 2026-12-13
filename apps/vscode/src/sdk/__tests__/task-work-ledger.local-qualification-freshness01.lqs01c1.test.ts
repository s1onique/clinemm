/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-AUTHORITY-INTEGRATION-01 (LQAI-01, W1) —
 * FOCUSED REGRESSION WITNESSES FOR THE REPRODUCED LQS-01 SOURCE-FRESHNESS AND
 * LIFECYCLE DEFECTS.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL. Every source-freshness witness drives the
 * REAL production observation against a REAL temporary git repository. The
 * lifecycle witnesses use a controlled manager double, because what they must
 * prove is the producer's OWN settlement obligation (request cancellation and
 * drain), not what a particular manager does afterwards.
 *
 * Each witness is a RED discriminator against the entry implementation:
 *
 *   G01 F01  an explicitly relevant IGNORED file is invisible to the subject
 *   G02 F02  an `assume-unchanged` tracked file can hide a modified source
 *   G03 F03  a nested workspace root loses the repository-relative namespace
 *   G04 F04  an unobservable terminal result abandons job settlement
 *   G05 P1   an unreadable relevant input silently reads as `absent`
 *   G06 P1   a `cwdRelative` that escapes the workspace is not contained
 *   G07 P1   the manager owner context is untyped (no correlation contract)
 */

import { execFileSync } from "node:child_process"
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, afterEach, beforeEach, describe, expect, test } from "vitest"

import type { CommandJobManager } from "../command-job-manager"
import {
	declareAuthorizedLocalCheck,
	observeLocalSourceSubject,
	runLocalWorkingCopyQualification,
} from "../task-work-ledger/local-working-copy-qualification"

const tempRoots: string[] = []
const savedSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

beforeEach(() => {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})

afterEach(() => {
	if (savedSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = savedSandbox
	}
})

afterAll(() => {
	for (const root of tempRoots) {
		try {
			chmodSync(path.join(root, "locked.txt"), 0o600)
		} catch {
			// best effort
		}
		try {
			rmSync(root, { recursive: true, force: true })
		} catch {
			// best effort
		}
	}
})

function gitIn(root: string, args: string[]): string {
	return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()
}

/** Create a real, committed git repository holding `files`. */
function makeRepo(files: Record<string, string>): string {
	const root = mkdtempSync(path.join(tmpdir(), "lqs01c1-fixture-"))
	tempRoots.push(root)
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "lqs01c1@example.invalid"])
	gitIn(root, ["config", "user.name", "LQS01C1 Fixture"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	for (const [relative, content] of Object.entries(files)) {
		const absolute = path.join(root, relative)
		mkdirSync(path.dirname(absolute), { recursive: true })
		writeFileSync(absolute, content)
	}
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture subject"])
	return root
}

const PASS_SCRIPT = "process.exit(0)\n"
const TASK = "task-lqs01c1"
const SESSION = "session-lqs01c1"

/** A manager double that records exactly the calls the producer makes. */
interface ManagerDouble {
	readonly manager: CommandJobManager
	startCalls: number
	statusCalls: number
	cancelCalls: number
	capturedContext: unknown
}

function managerDouble(behaviour: { statusOk?: boolean } = {}): ManagerDouble {
	const double: ManagerDouble = {
		manager: null as never,
		startCalls: 0,
		statusCalls: 0,
		cancelCalls: 0,
		capturedContext: undefined,
	}
	const fake = {
		async start(_options: unknown, context?: unknown) {
			double.startCalls += 1
			double.capturedContext = context
			return { jobId: "job-lqs01c1", state: "running" }
		},
		async status() {
			double.statusCalls += 1
			if (behaviour.statusOk === true) {
				return { ok: true as const, snapshot: { state: "exited", exitCode: 0 } }
			}
			return { ok: false as const, code: "unknown_job" as const }
		},
		async cancel() {
			double.cancelCalls += 1
			return { ok: true as const, state: "cancelled" as const }
		},
		dispose() {
			// no-op
		},
	}
	double.manager = fake as unknown as CommandJobManager
	return double
}

describe("LQAI-01 W1 — local qualification source freshness and lifecycle", () => {
	// ---------------------------------------------------------------------
	// G01 / F01 — an explicitly authorized relevant input that git IGNORES
	// is nevertheless part of the subject identity.
	// ---------------------------------------------------------------------
	test("G01 IGNORED_RELEVANT_INPUT: a modified ignored relevant file changes the subject digest", () => {
		const root = makeRepo({
			".gitignore": "sub/input.txt\n",
			"sub/input.txt": "a\n",
			"sub/check.js": PASS_SCRIPT,
		})
		const before = observeLocalSourceSubject(root, ["sub/input.txt"])
		expect(before).not.toBeNull()

		writeFileSync(path.join(root, "sub/input.txt"), "b\n")

		const after = observeLocalSourceSubject(root, ["sub/input.txt"])
		expect(after).not.toBeNull()
		expect(after?.subjectDigest).not.toBe(before?.subjectDigest)
	})

	// ---------------------------------------------------------------------
	// G02 / F02 — a tracked file carrying `assume-unchanged` can conceal a
	// modification. The clean-source contract is REFUSED rather than
	// silently qualified through a weakened index.
	// ---------------------------------------------------------------------
	test("G02 ASSUME_UNCHANGED: an index flag that hides modifications is refused", () => {
		const root = makeRepo({ "sub/check.js": PASS_SCRIPT })
		gitIn(root, ["update-index", "--assume-unchanged", "sub/check.js"])
		writeFileSync(path.join(root, "sub/check.js"), "process.exit(3)\n")

		const subject = observeLocalSourceSubject(root, ["sub/check.js"])
		expect(subject?.unsupportedIndexState ?? null).toBe("assume_unchanged")
	})

	// ---------------------------------------------------------------------
	// G03 / F03 — a workspace that is NOT the repository root keeps ONE
	// repository-relative namespace, and its relevant inputs stay observable.
	// ---------------------------------------------------------------------
	test("G03 NESTED_WORKSPACE: a nested workspace root resolves to the canonical repository root", () => {
		const root = makeRepo({ "sub/extra.js": "a\n", "sub/check.js": PASS_SCRIPT })
		const workspace = path.join(root, "sub")
		const canonicalRoot = realpathSync(root)

		const before = observeLocalSourceSubject(workspace, ["extra.js"])
		expect(before).not.toBeNull()
		expect(before?.repositoryRoot).toBe(canonicalRoot)
		expect(before?.workspaceRoot).toBe(workspace)
		expect(before?.workspacePrefix).toBe("sub")

		writeFileSync(path.join(workspace, "extra.js"), "b\n")

		const after = observeLocalSourceSubject(workspace, ["extra.js"])
		expect(after?.subjectDigest).not.toBe(before?.subjectDigest)
	})

	// ---------------------------------------------------------------------
	// G04 / F04 — an unobservable terminal result must still SETTLE the
	// owned job: request cancellation and drain the terminal state.
	// ---------------------------------------------------------------------
	test("G04 UNOBSERVABLE_SETTLEMENT: an unobservable job is cancelled and drained", async () => {
		const root = makeRepo({ "check.js": PASS_SCRIPT })
		const check = declareAuthorizedLocalCheck({
			checkId: "g04-unobservable",
			executable: process.execPath,
			argv: ["check.js"],
			cwdRelative: "",
			executionDeadlineMs: 5_000,
			successCriterion: "exit_status_zero",
			relevantPaths: [],
		})
		const double = managerDouble({ statusOk: false })

		const receipt = await runLocalWorkingCopyQualification({
			manager: double.manager,
			taskId: TASK,
			sessionId: SESSION,
			workspaceRoot: root,
			check,
		})

		expect(receipt.outcome).toBe("unavailable")
		expect(receipt.refusalReason).toBe("terminal_observation_unavailable")
		expect(double.cancelCalls).toBe(1)
		// The settlement drains AFTER the cancellation request.
		expect(double.statusCalls).toBeGreaterThan(1)
	})

	// ---------------------------------------------------------------------
	// G05 — an unreadable relevant input fails closed; it never degrades
	// into the same identity as a missing file.
	// ---------------------------------------------------------------------
	test("G05 UNREADABLE_RELEVANT_INPUT: an unreadable relevant input refuses qualification", async () => {
		const root = makeRepo({ "check.js": PASS_SCRIPT, "locked.txt": "secret\n" })
		chmodSync(path.join(root, "locked.txt"), 0o000)

		const check = declareAuthorizedLocalCheck({
			checkId: "g05-unreadable",
			executable: process.execPath,
			argv: ["check.js"],
			cwdRelative: "",
			executionDeadlineMs: 5_000,
			successCriterion: "exit_status_zero",
			relevantPaths: ["locked.txt"],
		})
		const double = managerDouble({ statusOk: true })

		const receipt = await runLocalWorkingCopyQualification({
			manager: double.manager,
			taskId: TASK,
			sessionId: SESSION,
			workspaceRoot: root,
			check,
		})

		expect(receipt.outcome).toBe("unavailable")
		expect(receipt.refusalReason).toBe("relevant_source_unreadable")
		expect(double.startCalls).toBe(0)
	})

	// ---------------------------------------------------------------------
	// G06 — the authorized working directory must stay inside the workspace.
	// ---------------------------------------------------------------------
	test("G06 CWD_CONTAINMENT: a cwdRelative that escapes the workspace is refused", async () => {
		const root = makeRepo({ "check.js": PASS_SCRIPT })
		const check = declareAuthorizedLocalCheck({
			checkId: "g06-cwd-escape",
			executable: process.execPath,
			argv: ["check.js"],
			cwdRelative: "../outside",
			executionDeadlineMs: 5_000,
			successCriterion: "exit_status_zero",
			relevantPaths: [],
		})
		const double = managerDouble({ statusOk: true })

		const receipt = await runLocalWorkingCopyQualification({
			manager: double.manager,
			taskId: TASK,
			sessionId: SESSION,
			workspaceRoot: root,
			check,
		})

		expect(receipt.outcome).toBe("unavailable")
		expect(receipt.refusalReason).toBe("cwd_outside_workspace")
		expect(double.startCalls).toBe(0)
	})

	// ---------------------------------------------------------------------
	// G07 — the manager owner context is the INCUMBENT typed contract and
	// carries the session correlation the receipt claims.
	// ---------------------------------------------------------------------
	test("G07 TYPED_OWNER: the manager receives the typed owner context with the session", async () => {
		const root = makeRepo({ "check.js": PASS_SCRIPT })
		const check = declareAuthorizedLocalCheck({
			checkId: "g07-typed-owner",
			executable: process.execPath,
			argv: ["check.js"],
			cwdRelative: "",
			executionDeadlineMs: 5_000,
			successCriterion: "exit_status_zero",
			relevantPaths: [],
		})
		const double = managerDouble({ statusOk: true })

		const receipt = await runLocalWorkingCopyQualification({
			manager: double.manager,
			taskId: TASK,
			sessionId: SESSION,
			workspaceRoot: root,
			check,
		})

		expect(double.startCalls).toBe(1)
		const context = double.capturedContext as { sessionId?: string; agentId?: string; iteration?: number } | undefined
		expect(context?.sessionId).toBe(SESSION)
		expect(typeof context?.agentId).toBe("string")
		expect((context?.agentId ?? "").length).toBeGreaterThan(0)
		expect(typeof context?.iteration).toBe("number")
		expect(receipt.outcome).toBe("pass")
		expect(receipt.taskId).toBe(TASK)
	})
})
