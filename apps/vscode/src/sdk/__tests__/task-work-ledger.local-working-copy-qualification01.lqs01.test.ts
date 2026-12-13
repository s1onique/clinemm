/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-SIMPLIFICATION-01 (LQS-01, W4) —
 * FOCUSED EXECUTABLE CONTROLS FOR THE LOCAL WORKING-COPY QUALIFICATION PATH.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL — every control drives the REAL production
 * seam (`runLocalWorkingCopyQualification` -> the incumbent `CommandJobManager`
 * -> a REAL child process) against a disposable git fixture repository, and
 * the producer qualifies that fixture IN PLACE. No receipt is fabricated to
 * stand in for an execution, and no source tree is ever cloned, exported or
 * materialised.
 *
 * C09's negative is a real deadline/cancellation of a real process; C10's
 * fabricated receipt IS fabricated, deliberately, because that is exactly the
 * refusal it must demonstrate.
 */

import { execFileSync } from "node:child_process"
import { accessSync, constants, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll, afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import { consumeExecutableQualificationEvidence } from "../task-work-ledger/executable-qualification-consumer"
import { classifyLocalQualificationRepairEligibility } from "../task-work-ledger/local-qualification-authority"
import {
	consumeLocalWorkingCopyQualification,
	declareAuthorizedLocalCheck,
	observeLocalSourceSubject,
	runLocalWorkingCopyQualification,
	type TWLLocalQualificationReceipt,
} from "../task-work-ledger/local-working-copy-qualification"

/** The repository root, resolved from this file's own location. */
const REPO_ROOT = path.resolve(fileURLToPath(new URL("../../../../..", import.meta.url)))

/**
 * The BUN runtime that can actually execute this repository's `bun:test` gates.
 *
 * LQAI-01 W1 PORTABILITY CORRECTION: `process.execPath` is NOT a safe
 * assumption. Under `vitest` it is the NODE binary, and `node test <file>`
 * exits non-zero with empty output — which made this positive control fail for
 * a reason that had nothing to do with the qualification mechanism. The check
 * definition must therefore NAME the runtime that can run the gate, and it must
 * use Bun's EXACT-FILE argv form (`./path`), because a bare relative path is a
 * substring filter rather than a file selection.
 */
function resolveBunExecutable(): string {
	if (path.basename(process.execPath).toLowerCase().includes("bun")) return process.execPath
	for (const directory of (process.env.PATH ?? "").split(path.delimiter)) {
		if (directory.length === 0) continue
		for (const name of process.platform === "win32" ? ["bun.exe", "bun"] : ["bun"]) {
			const candidate = path.join(directory, name)
			try {
				accessSync(candidate, constants.X_OK)
				return candidate
			} catch {
				// keep looking
			}
		}
	}
	throw new Error("the Bun runtime is required to execute this repository's bun:test gates but was not found on PATH")
}

/** This module's own source, for the structural conservation witnesses. */
const MODULE_SOURCE = readFileSync(
	fileURLToPath(new URL("../task-work-ledger/local-working-copy-qualification.ts", import.meta.url)),
	"utf8",
)

const tempRoots: string[] = []
const managers: CommandJobManager[] = []

/**
 * The sandbox substrate.
 *
 * The manager's DEFAULT composition on this host opts in to
 * `seatbelt-experimental` with no backend resolvable, so every spawn fails
 * closed. That is the incumbent behaviour every other
 * `CommandJobManager`-driving suite in this repository neutralises the same
 * way: the sandbox is explicitly OFF for the test process. LQS-01 neither
 * changes nor depends on that policy — the qualification seam consumes
 * whatever external authority the manager applies.
 */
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
	for (const manager of managers) {
		try {
			manager.dispose()
		} catch {
			// best effort
		}
	}
	for (const root of tempRoots) {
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
	const root = mkdtempSync(path.join(tmpdir(), "lqs01-fixture-"))
	tempRoots.push(root)
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "lqs01@example.invalid"])
	gitIn(root, ["config", "user.name", "LQS01 Fixture"])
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

function newManager(): CommandJobManager {
	const manager = new CommandJobManager()
	managers.push(manager)
	return manager
}

/** Admit a host-owned check that runs `scriptRelative` under this runtime. */
function checkFor(checkId: string, scriptRelative: string, options: { deadlineMs?: number; relevantPaths?: string[] } = {}) {
	return declareAuthorizedLocalCheck({
		checkId,
		executable: process.execPath,
		argv: [scriptRelative],
		cwdRelative: "",
		executionDeadlineMs: options.deadlineMs ?? 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: options.relevantPaths ?? [],
	})
}

const PASS_SCRIPT = 'console.log("lqs01-check: passing")\nprocess.exit(0)\n'
const FAIL_SCRIPT = 'console.log("lqs01-check: failing")\nprocess.exit(3)\n'
const MUTATE_SCRIPT = [
	'import { writeFileSync } from "node:fs"',
	'writeFileSync("subject.txt", "mutated during execution\\n")',
	"process.exit(0)",
	"",
].join("\n")
const SLEEP_SCRIPT = "setTimeout(() => {}, 60_000)\n"

const TASK_A = "task-lqs01-a"
const SESSION_A = "session-lqs01-a"

describe("LQS-01 W4 — local working-copy qualification", () => {
	// ---------------------------------------------------------------------
	// C01 — REAL PASS in the INCUMBENT working copy.
	//
	// The load-bearing positive: the check is a REAL, existing, bounded test
	// gate of THIS repository, executed in THIS working copy through the
	// incumbent command execution facility. No copy is made.
	// ---------------------------------------------------------------------
	test("C01 REAL_PASS: a real host-authorized check passes in the incumbent working copy", async () => {
		const check = declareAuthorizedLocalCheck({
			checkId: "repo-repository-hygiene-bun-test",
			executable: resolveBunExecutable(),
			argv: ["test", "./factory/scripts/repository-hygiene.test.ts"],
			cwdRelative: "",
			executionDeadlineMs: 180_000,
			successCriterion: "exit_status_zero",
			relevantPaths: ["factory/scripts"],
		})
		const before = observeLocalSourceSubject(REPO_ROOT, check.relevantPaths)
		const receipt = await runLocalWorkingCopyQualification({
			manager: newManager(),
			taskId: TASK_A,
			sessionId: SESSION_A,
			workspaceRoot: REPO_ROOT,
			check,
		})

		expect(receipt.outcome).toBe("pass")
		expect(receipt.terminalState).toBe("exited")
		expect(receipt.exitCode).toBe(0)
		expect(receipt.commandJobId).toBeTruthy()
		expect(receipt.source?.head).toBe(before?.head)
		expect(receipt.postSource?.head).toBe(before?.head)
		expect(receipt.assurance.scope).toBe("LOCAL_ENGINEERING_CHECK")
		expect(receipt.assurance.continuousSourceImmutability).toBe("NOT_CLAIMED")

		expect(
			consumeLocalWorkingCopyQualification({
				receipt,
				taskId: TASK_A,
				sessionId: SESSION_A,
				workspaceRoot: REPO_ROOT,
				check,
			}),
		).toEqual({ accepted: true, scope: "LOCAL_ENGINEERING_CHECK", qualificationStatus: "satisfied" })
	}, 240_000)

	// ---------------------------------------------------------------------
	// C02 — REAL FAIL. The same check family genuinely fails, in a real
	// fixture repository, qualified IN PLACE.
	// ---------------------------------------------------------------------
	test("C02 REAL_FAIL: a genuinely failing check produces no qualification PASS", async () => {
		const root = makeRepo({ "check.ts": FAIL_SCRIPT, "subject.txt": "subject\n" })
		const check = checkFor("fixture-fail", "check.ts", { relevantPaths: ["subject.txt"] })
		const receipt = await runLocalWorkingCopyQualification({
			manager: newManager(),
			taskId: TASK_A,
			sessionId: SESSION_A,
			workspaceRoot: root,
			check,
		})

		expect(receipt.outcome).toBe("fail")
		expect(receipt.terminalState).toBe("exited")
		expect(receipt.exitCode).toBe(3)

		expect(
			consumeLocalWorkingCopyQualification({
				receipt,
				taskId: TASK_A,
				sessionId: SESSION_A,
				workspaceRoot: root,
				check,
			}),
		).toMatchObject({ accepted: false, reason: "outcome_not_pass" })
	}, 60_000)

	// ---------------------------------------------------------------------
	// C03 — CHECK CORRELATION. A successful command that is not the
	// AUTHORIZED check cannot satisfy it.
	// ---------------------------------------------------------------------
	test("C03 CHECK_CORRELATION: a different check, or a changed definition, cannot satisfy the requirement", async () => {
		const root = makeRepo({ "check.ts": PASS_SCRIPT, "subject.txt": "subject\n" })
		const authorized = checkFor("fixture-pass", "check.ts")
		const receipt = await runLocalWorkingCopyQualification({
			manager: newManager(),
			taskId: TASK_A,
			sessionId: SESSION_A,
			workspaceRoot: root,
			check: authorized,
		})
		expect(receipt.outcome).toBe("pass")

		// (a) A DIFFERENT authorized check id.
		const otherCheck = checkFor("fixture-other", "check.ts")
		expect(
			consumeLocalWorkingCopyQualification({
				receipt,
				taskId: TASK_A,
				sessionId: SESSION_A,
				workspaceRoot: root,
				check: otherCheck,
			}),
		).toMatchObject({ accepted: false, reason: "check_mismatch" })

		// (b) The SAME id with a DIFFERENT definition (a moved deadline).
		const sameIdDifferentDefinition = checkFor("fixture-pass", "check.ts", { deadlineMs: 60_000 })
		expect(sameIdDifferentDefinition.definitionDigest).not.toBe(authorized.definitionDigest)
		expect(
			consumeLocalWorkingCopyQualification({
				receipt,
				taskId: TASK_A,
				sessionId: SESSION_A,
				workspaceRoot: root,
				check: sameIdDifferentDefinition,
			}),
		).toMatchObject({ accepted: false, reason: "definition_mismatch" })
	}, 60_000)

	// ---------------------------------------------------------------------
	// C04 — TASK CORRELATION.
	// ---------------------------------------------------------------------
	test("C04 TASK_CORRELATION: a receipt from another task or session is refused", async () => {
		const root = makeRepo({ "check.ts": PASS_SCRIPT })
		const check = checkFor("fixture-pass", "check.ts")
		const receipt = await runLocalWorkingCopyQualification({
			manager: newManager(),
			taskId: TASK_A,
			sessionId: SESSION_A,
			workspaceRoot: root,
			check,
		})
		expect(receipt.outcome).toBe("pass")

		expect(
			consumeLocalWorkingCopyQualification({
				receipt,
				taskId: "task-lqs01-other",
				sessionId: SESSION_A,
				workspaceRoot: root,
				check,
			}),
		).toMatchObject({ accepted: false, reason: "task_mismatch" })

		expect(
			consumeLocalWorkingCopyQualification({
				receipt,
				taskId: TASK_A,
				sessionId: "session-lqs01-other",
				workspaceRoot: root,
				check,
			}),
		).toMatchObject({ accepted: false, reason: "session_mismatch" })
	}, 60_000)

	// ---------------------------------------------------------------------
	// C05 — WORKSPACE CORRELATION.
	// ---------------------------------------------------------------------
	test("C05 WRONG_WORKSPACE: a receipt from another working copy is refused", async () => {
		const rootA = makeRepo({ "check.ts": PASS_SCRIPT, "subject.txt": "a\n" })
		const rootB = makeRepo({ "check.ts": PASS_SCRIPT, "subject.txt": "b\n" })
		const check = checkFor("fixture-pass", "check.ts")
		const receipt = await runLocalWorkingCopyQualification({
			manager: newManager(),
			taskId: TASK_A,
			sessionId: SESSION_A,
			workspaceRoot: rootA,
			check,
		})
		expect(receipt.outcome).toBe("pass")

		expect(
			consumeLocalWorkingCopyQualification({
				receipt,
				taskId: TASK_A,
				sessionId: SESSION_A,
				workspaceRoot: rootB,
				check,
			}),
		).toMatchObject({ accepted: false, reason: "workspace_mismatch" })
	}, 60_000)

	// ---------------------------------------------------------------------
	// C06 — DIRTY SOURCE. Unexplained tracked changes prevent a
	// committed-source claim, and they are NEVER discarded.
	// ---------------------------------------------------------------------
	test("C06 DIRTY_SOURCE: unexplained tracked changes refuse qualification and are preserved", async () => {
		const root = makeRepo({ "check.ts": PASS_SCRIPT, "subject.txt": "committed\n" })
		const operatorEdit = "committed\n\noperator change that must survive\n"
		writeFileSync(path.join(root, "subject.txt"), operatorEdit)

		const check = checkFor("fixture-pass", "check.ts", { relevantPaths: ["subject.txt"] })
		const receipt = await runLocalWorkingCopyQualification({
			manager: newManager(),
			taskId: TASK_A,
			sessionId: SESSION_A,
			workspaceRoot: root,
			check,
		})

		expect(receipt.outcome).toBe("unavailable")
		expect(receipt.refusalReason).toBe("tracked_source_dirty")
		// No execution was attempted: a dirty working copy is refused up front.
		expect(receipt.commandJobId ?? null).toBeNull()
		expect(receipt.source?.trackedDirtyPaths).toEqual(["subject.txt"])

		// THE OPERATOR'S CHANGE IS STILL THERE, BYTE FOR BYTE.
		expect(readFileSync(path.join(root, "subject.txt"), "utf8")).toBe(operatorEdit)

		expect(
			consumeLocalWorkingCopyQualification({
				receipt,
				taskId: TASK_A,
				sessionId: SESSION_A,
				workspaceRoot: root,
				check,
			}),
		).toMatchObject({ accepted: false, reason: "tracked_source_dirty" })
	}, 60_000)

	// ---------------------------------------------------------------------
	// C07 — SOURCE CHANGED DURING EXECUTION. The check PASSES, but it
	// mutated a relevant input while it ran: the result is INVALIDATED.
	// ---------------------------------------------------------------------
	test("C07 SOURCE_MUTATION_INVALIDATION: a relevant change spanning the execution invalidates a passing check", async () => {
		const root = makeRepo({ "check.ts": MUTATE_SCRIPT, "subject.txt": "committed\n" })
		const check = checkFor("fixture-mutate", "check.ts", { relevantPaths: ["subject.txt"] })
		const receipt = await runLocalWorkingCopyQualification({
			manager: newManager(),
			taskId: TASK_A,
			sessionId: SESSION_A,
			workspaceRoot: root,
			check,
		})

		// The process exited 0, but the subject moved underneath it.
		expect(receipt.terminalState).toBe("exited")
		expect(receipt.exitCode).toBe(0)
		expect(receipt.outcome).toBe("invalidated")
		expect(receipt.refusalReason).toBe("source_changed_during_execution")
		expect(receipt.source?.subjectDigest).not.toBe(receipt.postSource?.subjectDigest)

		expect(
			consumeLocalWorkingCopyQualification({
				receipt,
				taskId: TASK_A,
				sessionId: SESSION_A,
				workspaceRoot: root,
				check,
			}),
		).toMatchObject({ accepted: false, reason: "source_changed_during_execution" })
		// The workload's mutation is preserved, not reverted.
		expect(readFileSync(path.join(root, "subject.txt"), "utf8")).toBe("mutated during execution\n")
	}, 60_000)

	// ---------------------------------------------------------------------
	// C08 — STALE EVIDENCE. A stored PASS cannot qualify a LATER subject.
	// ---------------------------------------------------------------------
	test("C08 STALE_EVIDENCE_REJECTION: a pass is rejected after the source subject advances", async () => {
		const root = makeRepo({ "check.ts": PASS_SCRIPT, "subject.txt": "v1\n" })
		const check = checkFor("fixture-pass", "check.ts", { relevantPaths: ["subject.txt"] })
		const receipt = await runLocalWorkingCopyQualification({
			manager: newManager(),
			taskId: TASK_A,
			sessionId: SESSION_A,
			workspaceRoot: root,
			check,
		})
		expect(receipt.outcome).toBe("pass")

		// (a) A relevant EDIT after the pass.
		writeFileSync(path.join(root, "subject.txt"), "v2 edited\n")
		expect(
			consumeLocalWorkingCopyQualification({
				receipt,
				taskId: TASK_A,
				sessionId: SESSION_A,
				workspaceRoot: root,
				check,
			}),
		).toMatchObject({ accepted: false, reason: "stale_source" })

		// (b) A NEW COMMIT after the pass. Restore the file so only a genuine
		// new commit differs, then commit — the commit identity must invalidate.
		writeFileSync(path.join(root, "subject.txt"), "v1\n")
		writeFileSync(path.join(root, "advance.txt"), "advanced after the pass\n")
		gitIn(root, ["add", "-A"])
		gitIn(root, ["commit", "-qm", "advance the subject"])
		const consumption = consumeLocalWorkingCopyQualification({
			receipt,
			taskId: TASK_A,
			sessionId: SESSION_A,
			workspaceRoot: root,
			check,
		})
		expect(consumption).toMatchObject({ accepted: false, reason: "stale_source" })

		// A FRESH execution against the advanced subject does qualify.
		const fresh = await runLocalWorkingCopyQualification({
			manager: newManager(),
			taskId: TASK_A,
			sessionId: SESSION_A,
			workspaceRoot: root,
			check,
		})
		expect(fresh.outcome).toBe("pass")
		expect(fresh.source?.head).not.toBe(receipt.source?.head)
		expect(
			consumeLocalWorkingCopyQualification({
				receipt: fresh,
				taskId: TASK_A,
				sessionId: SESSION_A,
				workspaceRoot: root,
				check,
			}),
		).toMatchObject({ accepted: true })
	}, 90_000)

	// ---------------------------------------------------------------------
	// C09 — TERMINAL LIFECYCLE. A deadline-terminated check is a truthful
	// non-PASS, and it leaves NO orphaned owned job.
	// ---------------------------------------------------------------------
	test("C09 TERMINAL_LIFECYCLE: a deadline-terminated check is non-PASS and leaves no orphaned job", async () => {
		const root = makeRepo({ "check.ts": SLEEP_SCRIPT, "subject.txt": "subject\n" })
		const check = checkFor("fixture-sleep", "check.ts", { deadlineMs: 800 })
		const manager = newManager()
		const startedAt = Date.now()
		const receipt = await runLocalWorkingCopyQualification({
			manager,
			taskId: TASK_A,
			sessionId: SESSION_A,
			workspaceRoot: root,
			check,
		})
		const elapsedMs = Date.now() - startedAt

		expect(receipt.outcome).toBe("timeout")
		expect(receipt.terminalState).toBe("deadline_exceeded")
		expect(receipt.outcome).not.toBe("pass")
		// Bounded: the 60s script cannot hold the qualification open.
		expect(elapsedMs).toBeLessThan(20_000)

		// THE OWNED JOB IS TERMINAL — not abandoned while running.
		expect(receipt.commandJobId).toBeTruthy()
		const after = await manager.status({ jobId: receipt.commandJobId as string, waitMs: 0 })
		if (after.ok) {
			expect(after.snapshot.state).not.toBe("running")
		}
	}, 60_000)

	// ---------------------------------------------------------------------
	// C10 — FABRICATED CLAIM. A model assertion, a fabricated receipt or an
	// uncorrelated artefact cannot establish host execution.
	// ---------------------------------------------------------------------
	test("C10 FABRICATED_CLAIM: a hand-built receipt claiming PASS establishes nothing", async () => {
		const root = makeRepo({ "check.ts": PASS_SCRIPT })
		const check = checkFor("fixture-pass", "check.ts")
		const genuine = await runLocalWorkingCopyQualification({
			manager: newManager(),
			taskId: TASK_A,
			sessionId: SESSION_A,
			workspaceRoot: root,
			check,
		})
		expect(genuine.outcome).toBe("pass")

		// A look-alike that copies EVERY field of the genuine receipt.
		const fabricated = JSON.parse(JSON.stringify(genuine)) as TWLLocalQualificationReceipt
		expect(fabricated.outcome).toBe("pass")
		expect(fabricated.source?.subjectDigest).toBe(genuine.source?.subjectDigest)
		expect(
			consumeLocalWorkingCopyQualification({
				receipt: fabricated,
				taskId: TASK_A,
				sessionId: SESSION_A,
				workspaceRoot: root,
				check,
			}),
		).toMatchObject({ accepted: false, reason: "receipt_unverified" })

		// An uncorrelated artefact — a file that merely SAYS it passed — is not
		// consumed by any authority at all.
		writeFileSync(path.join(root, "qualification.json"), JSON.stringify({ passed: true, check: "fixture-pass" }))
		expect(
			consumeLocalWorkingCopyQualification({
				receipt: fabricated,
				taskId: TASK_A,
				sessionId: SESSION_A,
				workspaceRoot: root,
				check,
			}).accepted,
		).toBe(false)

		// Only the object the producer actually minted is accepted.
		expect(
			consumeLocalWorkingCopyQualification({
				receipt: genuine,
				taskId: TASK_A,
				sessionId: SESSION_A,
				workspaceRoot: root,
				check,
			}).accepted,
		).toBe(true)
	}, 60_000)

	// ---------------------------------------------------------------------
	// C11 — EXISTING CACHE REUSE. The check runs in place, and untracked
	// caches/build artefacts outside the check's relevant set neither block
	// nor invalidate it. No source is materialised.
	// ---------------------------------------------------------------------
	test("C11 CACHE_REUSE: an untracked dependency cache does not block or invalidate an in-place pass", async () => {
		const root = makeRepo({ "check.ts": PASS_SCRIPT, "subject.txt": "subject\n" })
		// A realistic untracked dependency cache, created BEFORE the run.
		mkdirSync(path.join(root, "node_modules/.cache"), { recursive: true })
		writeFileSync(path.join(root, "node_modules/.cache/blob.bin"), "x".repeat(2048))
		const headBefore = gitIn(root, ["rev-parse", "HEAD"])

		const check = checkFor("fixture-pass", "check.ts", { relevantPaths: ["subject.txt"] })
		const receipt = await runLocalWorkingCopyQualification({
			manager: newManager(),
			taskId: TASK_A,
			sessionId: SESSION_A,
			workspaceRoot: root,
			check,
		})

		expect(receipt.outcome).toBe("pass")
		// The cache is NOT part of the relevant subject, so it is not a mutation.
		expect(receipt.source?.relevantUntrackedPaths).toEqual([])
		// The same working copy, the same commit: nothing was materialised.
		expect(gitIn(root, ["rev-parse", "HEAD"])).toBe(headBefore)
		expect(receipt.source?.repositoryRoot).toBe(root)
		expect(receipt.postSource?.repositoryRoot).toBe(root)

		// NO MATERIALISATION MACHINERY EXISTS IN THE PRODUCTION PATH.
		expect(MODULE_SOURCE).not.toContain("mkdtemp")
		expect(MODULE_SOURCE).not.toMatch(/git\s+archive/)
		expect(MODULE_SOURCE).not.toMatch(/git\s+clone/)
		expect(MODULE_SOURCE).not.toMatch(/git\s+worktree/)
	}, 60_000)

	// ---------------------------------------------------------------------
	// C12 — ORDINARY TASK CONSERVATION. Local qualification capability does
	// not make qualification MANDATORY, and it writes no kernel state.
	// ---------------------------------------------------------------------
	test("C12 ORDINARY_TASK_CONSERVATION: the local path writes no qualification requirement", async () => {
		const root = makeRepo({ "check.ts": PASS_SCRIPT })
		const check = checkFor("fixture-pass", "check.ts")
		const receipt = await runLocalWorkingCopyQualification({
			manager: newManager(),
			taskId: TASK_A,
			sessionId: SESSION_A,
			workspaceRoot: root,
			check,
		})
		expect(receipt.outcome).toBe("pass")

		// The production module has NO kernel write seam at all: it cannot
		// establish, raise or lower a task's qualification requirement. The
		// witness is CODE, not prose (the doc comments explain what was
		// deliberately NOT wired).
		expect(MODULE_SOURCE).not.toMatch(/recordQualificationEvidence\s*\(/)
		expect(MODULE_SOURCE).not.toMatch(/qualificationRequirement\s*[:=]/)
		expect(MODULE_SOURCE).not.toMatch(/from "\.\/coordinator"/)
		expect(MODULE_SOURCE).not.toMatch(/from "\.\/elm-bridge"/)
		expect(MODULE_SOURCE).not.toMatch(/from "\.\/session-host"/)

		// Consumption is a pure read: repeating it changes nothing.
		const first = consumeLocalWorkingCopyQualification({
			receipt,
			taskId: TASK_A,
			sessionId: SESSION_A,
			workspaceRoot: root,
			check,
		})
		const second = consumeLocalWorkingCopyQualification({
			receipt,
			taskId: TASK_A,
			sessionId: SESSION_A,
			workspaceRoot: root,
			check,
		})
		expect(first).toEqual(second)
	}, 60_000)

	// ---------------------------------------------------------------------
	// C13 — MANDATORY QUALIFICATION CONSERVATION. The incumbent isolated
	// consumer still refuses local evidence, so a mandatory task cannot be
	// satisfied (or bypassed) through this path.
	// ---------------------------------------------------------------------
	test("C13 MANDATORY_AUTHORITY_CONSERVATION: the incumbent isolated consumer refuses local evidence", async () => {
		const root = makeRepo({ "check.ts": PASS_SCRIPT })
		const check = checkFor("fixture-pass", "check.ts")
		const receipt = await runLocalWorkingCopyQualification({
			manager: newManager(),
			taskId: TASK_A,
			sessionId: SESSION_A,
			workspaceRoot: root,
			check,
		})
		expect(receipt.outcome).toBe("pass")

		const coordinator = {
			model: () => ({ qualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED }),
			recordQualificationEvidence: () => {
				throw new Error("the Elm kernel must NOT be reached by a local receipt")
			},
		}

		const refusal = await consumeExecutableQualificationEvidence({
			coordinator: coordinator as never,
			evidence: receipt as never,
			predicate: {
				predicateId: "eqi03.fixed-regression-suite.v1",
				definitionDigest: "sha256:not-the-local-scheme",
			} as never,
			taskId: TASK_A,
			sessionId: SESSION_A,
			workspaceRoot: root,
		})
		expect(refusal.accepted).toBe(false)
		expect(refusal).toMatchObject({ accepted: false, reason: "predicate_mismatch" })
	}, 60_000)

	// ---------------------------------------------------------------------
	// C14 — ISOLATED PRODUCER SEPARATION. The routine path invokes none of
	// the isolated machinery.
	// ---------------------------------------------------------------------
	test("C14 NO_MATERIALIZATION: the local path does not invoke the isolated producer", async () => {
		// The isolated producer is named in the module's DOCUMENTATION (it
		// explains what was deliberately NOT reused), so the witness is about
		// IMPORTS and INVOCATIONS, not prose.
		expect(MODULE_SOURCE).not.toMatch(/from "\.\/committed-subject-qualification"/)
		expect(MODULE_SOURCE).not.toMatch(/from "\.\/executable-qualification-(producer|predicate|consumer)"/)
		expect(MODULE_SOURCE).not.toContain("TWL_EXECUTABLE_PREDICATE_ID")
		expect(MODULE_SOURCE).not.toContain(".twl-qualification")
		expect(MODULE_SOURCE).not.toContain("stageExecutableQualificationSnapshot")
		// No JUnit/XML parsing machinery was added: the chosen check family has
		// an unambiguous exit-status contract.
		expect(MODULE_SOURCE.toLowerCase()).not.toContain("junit")
		expect(MODULE_SOURCE).not.toContain("XMLParser")

		// The only execution authority the module references is the incumbent
		// command execution facility.
		expect(MODULE_SOURCE).toContain('import type { CommandJobManager } from "../command-job-manager"')
	}, 60_000)

	// ---------------------------------------------------------------------
	// C15 — NO ASSURANCE DOWNGRADE. Local evidence cannot satisfy a contract
	// that demands stronger, isolated execution.
	// ---------------------------------------------------------------------
	test("C15 NO_ASSURANCE_DOWNGRADE: a stronger contract is refused, not silently downgraded", async () => {
		const root = makeRepo({ "check.ts": PASS_SCRIPT })
		const check = checkFor("fixture-pass", "check.ts")
		const receipt = await runLocalWorkingCopyQualification({
			manager: newManager(),
			taskId: TASK_A,
			sessionId: SESSION_A,
			workspaceRoot: root,
			check,
		})
		expect(receipt.outcome).toBe("pass")

		expect(
			consumeLocalWorkingCopyQualification({
				receipt,
				taskId: TASK_A,
				sessionId: SESSION_A,
				workspaceRoot: root,
				check,
				requiredAssurance: "ISOLATED_COMMITTED_SUBJECT",
			}),
		).toMatchObject({ accepted: false, reason: "assurance_downgrade_refused" })

		// The receipt itself never claims the stronger properties.
		expect(receipt.assurance.executionWorkspace).toBe("INCUMBENT_WORKING_COPY")
		expect(receipt.assurance.sourceBinding).toBe("PRE_POST_ENDPOINT_COMPARISON")
		expect(receipt.assurance.dependencyHermeticity).toBe("NOT_CLAIMED")
		expect(receipt.assurance.adversarialWorkloadAssurance).toBe("NOT_CLAIMED")
		expect(receipt.assurance.continuousSourceImmutability).toBe("NOT_CLAIMED")
	}, 60_000)

	// ---------------------------------------------------------------------
	// C16 — A LAUNCH THE MANAGER FAIL-CLOSES IS CLASSIFIED FROM THE LAUNCH
	// RESULT, NOT POLLED AS AN UNOBSERVABLE JOB.
	//
	// The defect this pins: `CommandJobManager.start` fail-closes BEFORE any
	// spawn when the secure-default sandbox mode is selected but no backend
	// resolves, returning a TERMINAL `spawn_failed` result for a job that never
	// entered the job map. The producer used to poll `status()` for that
	// identity (unknown), report `terminal_observation_unavailable`, and then
	// request cancellation of a job that did not exist — misattributing a
	// SUBSTRATE refusal as an unobservable terminal.
	// ---------------------------------------------------------------------
	test.skipIf(process.platform !== "darwin")(
		"C16 LAUNCH_FAIL_CLOSED: a check the sandbox substrate refuses before spawning reports the substrate cause with no phantom settlement",
		async () => {
			// The secure default mode on darwin, with the backend deliberately
			// unresolvable: the manager fails closed before the supervisor runs.
			process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "seatbelt"
			const manager = new CommandJobManager({ sandboxBackendResolver: async () => undefined })
			managers.push(manager)
			const root = makeRepo({ "check.ts": PASS_SCRIPT })
			const receipt = await runLocalWorkingCopyQualification({
				manager,
				taskId: TASK_A,
				sessionId: SESSION_A,
				workspaceRoot: root,
				check: checkFor("fixture-launch-refused", "check.ts"),
			})

			expect(receipt.outcome).toBe("unavailable")
			// The CAUSE is the substrate that refused the launch, not an
			// observation failure of a running job.
			expect(receipt.refusalReason).toBe("execution_substrate_failed")
			expect(receipt.terminalState).toBe("spawn_failed")
			expect(receipt.exitCode).toBeNull()
			// NO PHANTOM SETTLEMENT: no job was owned, so none is cancelled.
			expect(receipt.settlement).toBeUndefined()
			// A source repair cannot fix a substrate that refused to launch the
			// check, so the outcome stays NON-REPAIRABLE.
			expect(classifyLocalQualificationRepairEligibility({ receipt, reason: "execution_substrate_failed" })).toEqual({
				repairable: false,
				cause: "qualification_unavailable",
			})
		},
		60_000,
	)
})
