/**
 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01, W1+W2) —
 * THE SUPPORTED SCOPE OF THE EXPERIMENTAL PREDICATE.
 *
 * WHAT IT WITNESSES
 * -----------------
 *   SC-M1  A GENERIC task whose workspace merely CONTAINS the demonstration
 *          fixture obtains NO positive predicate authority: the requirement
 *          survives, the qualification stays unproven (F12).
 *   SC-M2  An EXPLICITLY authorized demonstration is evaluated by the
 *          production completion seam and reaches an applicable trusted pass.
 *   SC-W1  A model-supplied runner configuration cannot change what "pass"
 *          means: the host-owned snapshot executes the AUTHORIZED harness
 *          against the identified subject, so a deliberately WRONG subject
 *          FAILS even when the workspace configures the runner to pass (F16).
 *   SC-W2  The positive observation applies to the bytes that were ACTUALLY
 *          evaluated: a workspace mutation while the invocation is in flight
 *          neither changes what ran nor grants credit for the new bytes.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM — the real admission boundary, the real
 * completion gate, the real `CommandJobManager` and the real consumer.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import {
	bindSessionExecutionPolicy,
	clearSessionExecutionPolicy,
	resolveEffectiveExecutionPolicy,
} from "../task-work-ledger/activation-policy"
import { consumeExecutableQualificationEvidence } from "../task-work-ledger/executable-qualification-consumer"
import {
	admitAuthorizedExecutablePredicate,
	observeExecutableQualificationInvocation,
	produceExecutableQualificationEvidence,
} from "../task-work-ledger/executable-qualification-producer"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"

const QUALIFICATION_SWITCH = "CLINEMM_TWL_EXECUTABLE_QUALIFICATION"
const DEMONSTRATION_SWITCH = "CLINEMM_TWL_QUALIFICATION_DEMONSTRATION"
const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"

const SUBJECT_PATH = "src/sdk/__tests__/fixtures/eqi03.subject.v1.ts"
const ORACLE_PATH = "src/sdk/__tests__/fixtures/eqi03.oracle.v1.ts"
const SUBJECT_TEST_PATH = "src/sdk/__tests__/fixtures/eqi03.subject.v1.test.ts"

const PACKAGE_ROOT = path.resolve(fileURLToPath(new URL("../../..", import.meta.url)))

/** The CORRECT implementation: it satisfies the independent oracle. */
const CORRECT_SUBJECT = `import { readdirSync } from "node:fs"

export const subject = {
	qualifyWorkspace(directory: string): number {
		return readdirSync(directory).filter((name) => name.endsWith(".qualified")).length
	},
}
`

/** The DELIBERATELY INCORRECT implementation: the negative control. */
const WRONG_SUBJECT = `import { readdirSync } from "node:fs"

export const subject = {
	qualifyWorkspace(directory: string): number {
		return readdirSync(directory).length
	},
}
`

const managers: CommandJobManager[] = []
const tempRoots: string[] = []
const openedSessions = new Set<string>()
const savedSwitches: Record<string, string | undefined> = {}
const savedSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

beforeEach(() => {
	for (const key of [QUALIFICATION_SWITCH, DEMONSTRATION_SWITCH, LEDGER_SWITCH]) {
		savedSwitches[key] = process.env[key]
		delete process.env[key]
	}
	process.env[LEDGER_SWITCH] = "1"
	process.env[QUALIFICATION_SWITCH] = "1"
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
	while (managers.length > 0) managers.pop()?.dispose?.()
	while (tempRoots.length > 0) fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
	for (const [key, value] of Object.entries(savedSwitches)) {
		if (value === undefined) delete process.env[key]
		else process.env[key] = value
	}
	if (savedSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = savedSandbox
})

function tempDir(prefix: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
	tempRoots.push(dir)
	return dir
}

/**
 * Stage a workspace that CARRIES the predicate's layout — the exact situation
 * the predecessor silently treated as "this task is the demonstration".
 */
function stageLayoutWorkspace(subjectSource: string): string {
	const workspace = tempDir("twl-eqisc01-workspace-")
	for (const relative of [SUBJECT_PATH, ORACLE_PATH, SUBJECT_TEST_PATH]) {
		const target = path.join(workspace, relative)
		fs.mkdirSync(path.dirname(target), { recursive: true })
		fs.copyFileSync(path.join(PACKAGE_ROOT, relative), target)
	}
	if (subjectSource.length > 0) fs.writeFileSync(path.join(workspace, SUBJECT_PATH), subjectSource, "utf8")
	return workspace
}

function newManager(): CommandJobManager {
	const manager = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(manager)
	return manager
}

async function openSession(sessionId: string, sessionsDir: string, workspace: string, manager: CommandJobManager) {
	bindSessionExecutionPolicy(sessionId, resolveEffectiveExecutionPolicy({}))
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "Prove the change with the authorized suite.",
		mode: "act",
		sessionsDir,
		workspaceRoots: [workspace],
		qualificationExecutor: manager,
	})
	expect(binding).not.toBeNull()
	openedSessions.add(sessionId)
	return binding as NonNullable<typeof binding>
}

/** The CURRENT qualification authority the kernel holds, if any. */
function qualificationAuthority(binding: { coordinator: { model(): unknown } }) {
	const model = binding.coordinator.model() as unknown as Record<string, unknown>
	return model.qualificationAuthority as { outcome?: string; subjectDigest?: string } | null | undefined
}

describe("EQI-SC-01 W1 — demonstration admission", () => {
	test("SC-M1 — a GENERIC task with the fixture layout obtains NO predicate authority", async () => {
		// The workspace CONTAINS the demonstration layout and executable
		// qualification is REQUIRED — but the demonstration predicate was never
		// authorized for this task.
		const workspace = stageLayoutWorkspace(CORRECT_SUBJECT)
		const sessionsDir = tempDir("twl-eqisc01-sessions-")
		const sessionId = "session-eqisc01-sc-m1"
		const manager = newManager()
		const binding = await openSession(sessionId, sessionsDir, workspace, manager)

		// The PRODUCTION completion seam runs the authorized qualification, and
		// here there is no authorized predicate to run.
		await taskWorkLedgerCompletionGate(sessionId)

		const model = binding.coordinator.model() as unknown as Record<string, unknown>
		// The REQUIREMENT is conserved...
		expect(model.qualificationRequirement).toBe("executable_qualification_required")
		// ...and NO positive predicate authority was minted.
		expect(qualificationAuthority(binding)).toBeNull()
	}, 240_000)

	test("SC-M2 — an EXPLICITLY authorized demonstration reaches an applicable trusted pass", async () => {
		// The SAME workspace, with the demonstration explicitly authorized by
		// the operator for this activation.
		process.env[DEMONSTRATION_SWITCH] = "1"
		const workspace = stageLayoutWorkspace(CORRECT_SUBJECT)
		const sessionsDir = tempDir("twl-eqisc01-sessions-")
		const sessionId = "session-eqisc01-sc-m2"
		const manager = newManager()
		const binding = await openSession(sessionId, sessionsDir, workspace, manager)

		await taskWorkLedgerCompletionGate(sessionId)

		const authority = qualificationAuthority(binding)
		expect(authority?.outcome).toBe("pass")
	}, 240_000)
})

describe("EQI-SC-01 W2 — exact-subject execution", () => {
	test("SC-W1 — a MODEL-SUPPLIED runner configuration cannot make a wrong subject pass", async () => {
		// The workspace carries the layout AND a runner configuration plus a
		// trivially passing test file. Under a workspace-discovered config the
		// runner would execute the FAKE test and exit zero, and the host would
		// record a PASS for a subject it never evaluated.
		const workspace = stageLayoutWorkspace(WRONG_SUBJECT)
		fs.writeFileSync(
			path.join(workspace, "fake.test.ts"),
			'import { expect, test } from "vitest"\n\ntest("always passes", () => {\n\texpect(1).toBe(1)\n})\n',
			"utf8",
		)
		fs.writeFileSync(
			path.join(workspace, "vitest.config.ts"),
			'import { defineConfig } from "vitest/config"\n\nexport default defineConfig({ test: { include: ["fake.test.ts"] } })\n',
			"utf8",
		)
		const sessionsDir = tempDir("twl-eqisc01-sessions-")
		const sessionId = "session-eqisc01-sc-w1"
		const manager = newManager()
		const binding = await openSession(sessionId, sessionsDir, workspace, manager)

		const evidence = await produceExecutableQualificationEvidence({
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
			manager,
			predicate: admitAuthorizedExecutablePredicate(sessionId),
			executionDeadlineMs: 120_000,
			waitBudgetMs: 120_000,
		})

		// The AUTHORIZED harness evaluated the IDENTIFIED subject, and that
		// subject is deliberately wrong: the predicate FAILS.
		expect(evidence.outcome).toBe("fail")

		const consumption = await consumeExecutableQualificationEvidence({
			coordinator: binding.coordinator,
			evidence,
			predicate: admitAuthorizedExecutablePredicate(sessionId),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
		})
		expect(consumption.accepted).toBe(false)
	}, 240_000)

	test("SC-W2 — a workspace mutation while the invocation runs grants NO credit for the new bytes", async () => {
		const workspace = stageLayoutWorkspace(CORRECT_SUBJECT)
		const sessionsDir = tempDir("twl-eqisc01-sessions-")
		const sessionId = "session-eqisc01-sc-w2"
		const manager = newManager()
		const binding = await openSession(sessionId, sessionsDir, workspace, manager)

		// A REAL invocation that has not produced its verdict yet.
		const pending = await produceExecutableQualificationEvidence({
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
			manager,
			predicate: admitAuthorizedExecutablePredicate(sessionId),
			executionDeadlineMs: 120_000,
			waitBudgetMs: 1,
		})
		expect(pending.outcome).toBe("pending")
		const evaluatedSubjectDigest = pending.subjectIdentity.subjectDigest

		// THE SUBSTITUTION: while the invocation is in flight, the workspace
		// subject is replaced by the deliberately wrong implementation.
		fs.writeFileSync(path.join(workspace, SUBJECT_PATH), WRONG_SUBJECT, "utf8")

		const resumed = await observeExecutableQualificationInvocation({
			evidence: pending,
			manager,
			waitBudgetMs: 120_000,
		})
		// The observation names the bytes that WERE evaluated — the staged
		// snapshot the invocation ran in — not the substituted ones.
		expect(resumed.subjectIdentity.subjectDigest).toBe(evaluatedSubjectDigest)
		expect(resumed.outcome).toBe("pass")

		// And the substituted bytes obtain NO credit: the live subject no
		// longer matches the observation.
		const consumption = await consumeExecutableQualificationEvidence({
			coordinator: binding.coordinator,
			evidence: resumed,
			predicate: admitAuthorizedExecutablePredicate(sessionId),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
		})
		expect(consumption.accepted).toBe(false)
	}, 240_000)
})

// @@TAIL@@
