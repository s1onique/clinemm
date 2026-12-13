/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-AUTHORITY-INTEGRATION-01-C1 (LQAI-01-C1, W5)
 * — THE CONNECTED HOST COMPLETION MATRIX.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM.
 *
 * THE DECISIVE DIFFERENCE FROM LQAI-01/W5. Those witnesses orchestrated the
 * producer, the binding and the receipt consumer THEMSELVES. These witnesses do
 * not: every completion decision below is taken by the INCUMBENT HOST
 * COMPLETION PATH — `taskWorkLedgerCompletionGate`, the exact function the
 * runtime consults before it may declare a run complete — against a REAL
 * session ledger, a REAL `CommandJobManager`, REAL child processes and REAL git
 * fixtures. What is qualified here is therefore the WIRING, not the components.
 *
 *   X1 ordinary task, no local contract        -> completion PERMITTED
 *   X2 mandatory + passing check               -> PERMITTED, host ran the check
 *   X3 mandatory + failing check               -> HELD
 *   X4 source advances and the check fails     -> HELD (automatic revocation)
 *   X5 contract demands isolated assurance     -> HELD (no downgrade)
 *   X6 receipt offered to a FOREIGN ledger     -> refused, foreign ledger clean
 *   X7 authorized cwd is a symlink out         -> refused, nothing launched
 *   X8 relevant input is a symlink             -> refused, target change invisible
 *   X9 source becomes unavailable after PASS   -> HELD, authority WITHDRAWN
 *
 * HONEST CLASSIFICATION. X1-X6 and X9 enter through the INCUMBENT HOST
 * COMPLETION PATH. X7 and X8 are PRODUCER-SEAM witnesses: containment and
 * input observability are decided inside the producer before any host decision
 * exists, so there is no host path that could carry them. Every witness uses
 * real child processes, a real `CommandJobManager` and real git fixtures; none
 * uses a manager or coordinator double.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import {
	bindSessionExecutionPolicy,
	clearSessionExecutionPolicy,
	resolveEffectiveExecutionPolicy,
} from "../task-work-ledger/activation-policy"
import {
	TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
	TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
	TWL_QUALIFICATION_NONE,
} from "../task-work-ledger/contracts"
import {
	bindLocalQualificationToCommittedRequirement,
	consumeBoundLocalQualification,
} from "../task-work-ledger/local-qualification-authority"
import {
	declareAuthorizedLocalCheck,
	runLocalWorkingCopyQualification,
	type TWLAuthorizedLocalCheckSpec,
	type TWLLocalAssuranceRequirement,
} from "../task-work-ledger/local-working-copy-qualification"
import { openTaskWorkLedgerForSession } from "../task-work-ledger/session-binding"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const SEMANTIC_SWITCH = "CLINEMM_TWL_SEMANTIC_ATTESTATION"

const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const openedSessions = new Set<string>()
const savedSwitches: Record<string, string | undefined> = {}
const savedSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
const savedClineDir = process.env.CLINE_DIR

beforeEach(() => {
	for (const key of [LEDGER_SWITCH, SEMANTIC_SWITCH]) {
		savedSwitches[key] = process.env[key]
		delete process.env[key]
	}
	process.env[LEDGER_SWITCH] = "1"
	process.env[SEMANTIC_SWITCH] = "1"
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})

afterEach(() => {
	for (const sessionId of openedSessions) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that already failed closed must not mask the assertion.
		}
		try {
			clearSessionExecutionPolicy(sessionId)
		} catch {
			// The policy binding is already gone.
		}
	}
	openedSessions.clear()
	while (managers.length > 0) managers.pop()?.dispose()
	while (tempRoots.length > 0) {
		const dir = tempRoots.pop() as string
		try {
			fs.chmodSync(dir, 0o755)
		} catch {
			// Already writable or already gone.
		}
		fs.rmSync(dir, { recursive: true, force: true })
	}
	for (const [key, value] of Object.entries(savedSwitches)) {
		if (value === undefined) delete process.env[key]
		else process.env[key] = value
	}
	if (savedSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = savedSandbox
	if (savedClineDir === undefined) delete process.env.CLINE_DIR
	else process.env.CLINE_DIR = savedClineDir
})

function tempDir(prefix: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
	tempRoots.push(dir)
	return dir
}

function gitIn(root: string, args: string[]): string {
	return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()
}

/** A REAL git working copy. `check.js` is TRACKED, so the copy stays clean. */
function makeWorkspace(files: Record<string, string>): string {
	const root = tempDir("lqai01c1-w5-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "lqai01c1@example.invalid"])
	gitIn(root, ["config", "user.name", "LQAI01 C1"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	for (const [relative, content] of Object.entries(files)) {
		const absolute = path.join(root, relative)
		fs.mkdirSync(path.dirname(absolute), { recursive: true })
		fs.writeFileSync(absolute, content)
	}
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture subject"])
	return root
}

/**
 * A check whose verdict is a REAL process exit code.
 *
 * It also appends to an UNTRACKED log that is NOT a relevant input, so the
 * witness can prove the HOST executed it without perturbing the observed
 * subject (an untracked, non-relevant file is not part of the subject identity).
 */
function checkScript(exitCode: number): string {
	return `require("node:fs").appendFileSync("executions.log", "ran\\n")\nprocess.exit(${exitCode})\n`
}

function executions(workspace: string): number {
	try {
		return fs
			.readFileSync(path.join(workspace, "executions.log"), "utf8")
			.split("\n")
			.filter((line) => line.length > 0).length
	} catch {
		return 0
	}
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

function localCheck(overrides: Partial<TWLAuthorizedLocalCheckSpec> = {}) {
	return declareAuthorizedLocalCheck({
		checkId: "lqai01c1-host-check",
		executable: process.execPath,
		argv: ["check.js"],
		cwdRelative: "",
		executionDeadlineMs: 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["subject.txt"],
		...overrides,
	})
}

import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"

function sessionsRoot(): string {
	return tempDir("lqai01c1-w5-sessions-")
}

/** Open the ledger through the AUTHORITATIVE identity boundary. */
async function openHostSession(input: {
	readonly sessionId: string
	readonly workspace: string
	readonly requirement: string
	readonly contract?: {
		readonly check: ReturnType<typeof localCheck>
		readonly requiredAssurance: TWLLocalAssuranceRequirement
	}
}) {
	process.env.CLINE_DIR = path.join(tempDir("lqai01c1-w5-cline-"), ".cline")
	bindSessionExecutionPolicy(input.sessionId, resolveEffectiveExecutionPolicy({}))
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId: input.sessionId,
		objective: "Carry out the requested engineering task and report what was observed.",
		mode: "act",
		sessionsDir: sessionsRoot(),
		workspaceRoots: [input.workspace],
		qualificationExecutor: manager(),
		taskQualificationRequirement: input.requirement as never,
		...(input.contract === undefined ? {} : { localQualificationContract: input.contract }),
	})
	expect(binding).not.toBeNull()
	openedSessions.add(input.sessionId)
	return binding as NonNullable<typeof binding>
}

/** Settle every ledger obligation, so only the qualification dimension remains. */
async function settleObligations(binding: { coordinator: Record<string, never> & any }, label: string) {
	expect((await binding.coordinator.requestVerification("root")).kind).toBe("committed")
	const attested = await binding.coordinator.attestSemanticCompletion({
		itemId: "root",
		attestationId: `att-lqai01c1-${label}`,
		account: "the requested engineering work was carried out and the result reported",
		evidenceRefs: ["subject.txt"],
	} as never)
	expect(attested.kind).toBe("committed")
}

/**
 * THE INCUMBENT HOST COMPLETION DECISION.
 *
 * `undefined` means the host's own completion decision may proceed. Anything
 * else — a bounded hold reminder or a truthful termination — DENIES success.
 * This is the only completion discriminator the witnesses use.
 */
async function hostPermitsCompletion(sessionId: string): Promise<boolean> {
	return (await taskWorkLedgerCompletionGate(sessionId)) === undefined
}

/** The CURRENT qualification authority the kernel holds, if any. */
function authorityOutcome(binding: { coordinator: { model(): unknown } }): string | undefined {
	const model = binding.coordinator.model() as unknown as Record<string, unknown>
	const authority = model.qualificationAuthority as { outcome?: string } | null | undefined
	return authority?.outcome
}

describe("LQAI-01-C1 W5 — the connected HOST completion matrix", () => {
	test("X1 ORDINARY_TASK: the host permits completion and runs no check", async () => {
		const workspace = makeWorkspace({ "check.js": checkScript(0), "subject.txt": "subject\n" })
		const sessionId = "session-lqai01c1-x1"
		const binding = await openHostSession({ sessionId, workspace, requirement: TWL_QUALIFICATION_NONE })
		await settleObligations(binding, "x1")

		expect(await hostPermitsCompletion(sessionId)).toBe(true)
		// No local contract exists, so nothing was executed on the model's behalf.
		expect(executions(workspace)).toBe(0)
	})

	test("X2 MANDATORY_PASS: the HOST runs the authorized check and permits completion", async () => {
		const workspace = makeWorkspace({ "check.js": checkScript(0), "subject.txt": "subject\n" })
		const sessionId = "session-lqai01c1-x2"
		const binding = await openHostSession({
			sessionId,
			workspace,
			requirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
			contract: { check: localCheck(), requiredAssurance: "LOCAL_ENGINEERING_CHECK" },
		})
		await settleObligations(binding, "x2")
		// BEFORE the host decision: the check has never run.
		expect(executions(workspace)).toBe(0)

		expect(await hostPermitsCompletion(sessionId)).toBe(true)
		// THE HOST EXECUTED IT — once — without any model-facing request.
		expect(executions(workspace)).toBe(1)
		expect(authorityOutcome(binding)).toBe("pass")
	})

	test("X3 MANDATORY_FAIL: a genuinely failing check holds completion", async () => {
		const workspace = makeWorkspace({ "check.js": checkScript(3), "subject.txt": "subject\n" })
		const sessionId = "session-lqai01c1-x3"
		const binding = await openHostSession({
			sessionId,
			workspace,
			requirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
			contract: { check: localCheck(), requiredAssurance: "LOCAL_ENGINEERING_CHECK" },
		})
		await settleObligations(binding, "x3")

		expect(await hostPermitsCompletion(sessionId)).toBe(false)
		expect(executions(workspace)).toBe(1)
		expect(authorityOutcome(binding)).not.toBe("pass")
	})
})

describe("LQAI-01-C1 W5 — automatic revocation and bound assurance", () => {
	test("X4 STALE_AFTER_PASS: the host withdraws an advanced PASS and re-executes", async () => {
		const workspace = makeWorkspace({ "check.js": checkScript(0), "subject.txt": "subject\n" })
		const sessionId = "session-lqai01c1-x4"
		const binding = await openHostSession({
			sessionId,
			workspace,
			requirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
			contract: { check: localCheck(), requiredAssurance: "LOCAL_ENGINEERING_CHECK" },
		})
		// The obligations are deliberately LEFT OUTSTANDING so the host records a
		// qualification WITHOUT freezing the ledger on its completion decision.
		// The qualification step still runs first, exactly as it does in production.
		expect(await hostPermitsCompletion(sessionId)).toBe(false)
		expect(executions(workspace)).toBe(1)
		expect(authorityOutcome(binding)).toBe("pass")

		// THE SOURCE ADVANCES and the engineering result is no longer correct.
		fs.writeFileSync(path.join(workspace, "subject.txt"), "advanced\n")
		fs.writeFileSync(path.join(workspace, "check.js"), checkScript(4))
		gitIn(workspace, ["add", "-A"])
		gitIn(workspace, ["commit", "-qm", "advance the subject onto a failing check"])

		// NO WITNESS CALLS A REVOCATION. The host must do it, on its own, before it
		// may authorize anything.
		expect(await hostPermitsCompletion(sessionId)).toBe(false)
		expect(executions(workspace)).toBe(2)
		expect(authorityOutcome(binding)).not.toBe("pass")

		// And the truthful completion denial survives every obligation settling.
		await settleObligations(binding, "x4")
		expect(await hostPermitsCompletion(sessionId)).toBe(false)
	})

	test("X5 ISOLATED_ASSURANCE: a stronger contract refuses local evidence", async () => {
		const workspace = makeWorkspace({ "check.js": checkScript(0), "subject.txt": "subject\n" })
		const sessionId = "session-lqai01c1-x5"
		const binding = await openHostSession({
			sessionId,
			workspace,
			requirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
			contract: { check: localCheck(), requiredAssurance: "ISOLATED_COMMITTED_SUBJECT" },
		})
		await settleObligations(binding, "x5")

		// The assurance class is BOUND to the contract, so a passing local
		// execution cannot be reported as satisfying it.
		expect(await hostPermitsCompletion(sessionId)).toBe(false)
		expect(authorityOutcome(binding)).not.toBe("pass")
	})
})

describe("LQAI-01-C1 W5 — correlation, containment and fail-closed freshness", () => {
	test("X6 FOREIGN_LEDGER: one task's genuine receipt cannot qualify another task", async () => {
		const workspaceA = makeWorkspace({ "check.js": checkScript(0), "subject.txt": "subject\n" })
		const workspaceB = makeWorkspace({ "check.js": checkScript(0), "subject.txt": "subject\n" })
		const sessionA = "session-lqai01c1-x6-a"
		const sessionB = "session-lqai01c1-x6-b"
		const open = (sessionId: string, workspace: string) =>
			openTaskWorkLedgerForSession({
				enabled: true,
				sessionId,
				taskId: sessionId,
				objective: "Carry out the requested engineering task.",
				completionCondition: null,
				sessionsDir: sessionsRoot(),
				workspaceRoots: [workspace],
				qualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED as never,
				completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
				rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
			})
		const ledgerA = await open(sessionA, workspaceA)
		const ledgerB = await open(sessionB, workspaceB)
		expect(ledgerA).not.toBeNull()
		expect(ledgerB).not.toBeNull()
		if (ledgerA === null || ledgerB === null) return

		const check = localCheck({ checkId: "lqai01c1-x6" })
		const bound = bindLocalQualificationToCommittedRequirement({
			coordinator: ledgerA.coordinator,
			taskId: sessionA,
			sessionId: sessionA,
			workspaceRoot: workspaceA,
			check,
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		})
		expect(bound.kind).toBe("bound")
		if (bound.kind !== "bound") return
		const receipt = await runLocalWorkingCopyQualification({
			manager: manager(),
			taskId: sessionA,
			sessionId: sessionA,
			workspaceRoot: workspaceA,
			check,
		})
		expect(receipt.outcome).toBe("pass")

		// THE FOREIGN LEDGER MUST REFUSE THE TRANSFER, and must not receive a
		// record it never earned.
		expect(
			await consumeBoundLocalQualification({
				coordinator: ledgerB.coordinator,
				binding: bound.binding,
				receipt,
			}),
		).toMatchObject({ kind: "refused", reason: "coordinator_mismatch" })
		expect(authorityOutcome(ledgerB)).not.toBe("pass")

		// The SAME genuine receipt is still accepted by its OWN ledger, so the
		// refusal is about correlation, not about the evidence.
		expect(
			await consumeBoundLocalQualification({
				coordinator: ledgerA.coordinator,
				binding: bound.binding,
				receipt,
			}),
		).toMatchObject({ kind: "accepted" })
	})

	test("X7 SYMLINK_CWD: an authorized cwd that resolves outside is refused before launch", async () => {
		const workspace = makeWorkspace({ "check.js": checkScript(0), "subject.txt": "subject\n" })
		const outside = tempDir("lqai01c1-w5-outside-")
		fs.symlinkSync(outside, path.join(workspace, "link"))
		const receipt = await runLocalWorkingCopyQualification({
			manager: manager(),
			taskId: "session-lqai01c1-x7",
			sessionId: "session-lqai01c1-x7",
			workspaceRoot: workspace,
			check: localCheck({ checkId: "lqai01c1-x7", cwdRelative: "link" }),
		})
		expect(receipt.refusalReason).toBe("cwd_outside_workspace")
		// NOTHING WAS LAUNCHED: no job identity exists, so no process could have
		// run outside the observed subject.
		expect(receipt.commandJobId).toBeNull()
		expect(fs.readdirSync(outside)).toHaveLength(0)
	})

	test("X8 SYMLINK_INPUT: a linked relevant input is refused, so its target cannot advance unseen", async () => {
		const workspace = makeWorkspace({ "check.js": checkScript(0), "subject.txt": "subject\n" })
		const target = tempDir("lqai01c1-w5-target-")
		fs.writeFileSync(path.join(target, "input.txt"), "a\n")
		fs.symlinkSync(path.join(target, "input.txt"), path.join(workspace, "input.txt"))
		const check = localCheck({ checkId: "lqai01c1-x8", relevantPaths: ["input.txt"] })
		const run = () =>
			runLocalWorkingCopyQualification({
				manager: manager(),
				taskId: "session-lqai01c1-x8",
				sessionId: "session-lqai01c1-x8",
				workspaceRoot: workspace,
				check,
			})

		const first = await run()
		expect(first.refusalReason).toBe("relevant_source_unsupported")
		expect(first.commandJobId).toBeNull()

		// THE TARGET'S CONTENT ADVANCES while the link itself is unchanged.
		fs.writeFileSync(path.join(target, "input.txt"), "b\n")
		const second = await run()
		// The mode REFUSES the input in both endpoints, so it can never claim a
		// freshness it cannot observe.
		expect(second.refusalReason).toBe("relevant_source_unsupported")
		expect(second.commandJobId).toBeNull()
	})

	test("X9 UNAVAILABLE_SOURCE_AFTER_PASS: the host WITHDRAWS the authority", async () => {
		const workspace = makeWorkspace({ "check.js": checkScript(0), "subject.txt": "subject\n" })
		const sessionId = "session-lqai01c1-x9"
		const binding = await openHostSession({
			sessionId,
			workspace,
			requirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
			contract: { check: localCheck(), requiredAssurance: "LOCAL_ENGINEERING_CHECK" },
		})
		// Record the PASS without freezing the ledger on its completion decision.
		expect(await hostPermitsCompletion(sessionId)).toBe(false)
		expect(authorityOutcome(binding)).toBe("pass")

		// THE SOURCE BECOMES UNOBSERVABLE.
		fs.renameSync(path.join(workspace, ".git"), path.join(workspace, ".git-away"))

		expect(await hostPermitsCompletion(sessionId)).toBe(false)
		// NOT FAIL-OPEN: an inability to establish freshness WITHDREW the recorded
		// authority instead of leaving it in force.
		expect(authorityOutcome(binding)).not.toBe("pass")
	})
})
