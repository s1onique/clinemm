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
	TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE,
} from "../task-work-ledger/activation-policy"
import { consumeExecutableQualificationEvidence } from "../task-work-ledger/executable-qualification-consumer"
import {
	TWL_EXECUTION_CONTAINMENT_ASSURANCE,
	TWL_EXECUTION_SNAPSHOT_PARENT_SEGMENTS,
} from "../task-work-ledger/executable-qualification-predicate"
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
		// The SAME workspace, with the DEDICATED EXPERIMENTAL PROFILE explicitly
		// selected by the operator for this activation.
		process.env[DEMONSTRATION_SWITCH] = TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE
		// The selection is the profile IDENTITY, not a boolean.
		expect(resolveEffectiveExecutionPolicy({}).executableQualificationProfile.profile).toBe(
			TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE,
		)
		const workspace = stageLayoutWorkspace(CORRECT_SUBJECT)
		const sessionsDir = tempDir("twl-eqisc01-sessions-")
		const sessionId = "session-eqisc01-sc-m2"
		const manager = newManager()
		const binding = await openSession(sessionId, sessionsDir, workspace, manager)

		await taskWorkLedgerCompletionGate(sessionId)

		const authority = qualificationAuthority(binding)
		expect(authority?.outcome).toBe("pass")
	}, 240_000)

	test("SC-M3 — a GENERIC selector token obtains NO demonstration credit", async () => {
		// The operator REQUIRED executable qualification and set a GENERIC truthy
		// token on the profile selector. That token does not NAME the dedicated
		// experimental profile, so it selects nothing.
		process.env[DEMONSTRATION_SWITCH] = "1"

		// The resolver refuses the generic token: it is an EXPLICIT `none`, not a
		// fall-through and not an enable.
		expect(resolveEffectiveExecutionPolicy({}).executableQualificationProfile).toEqual({
			profile: "none",
			source: "environment",
		})

		// The production completion seam therefore obtains NO predicate authority,
		// while the REQUIREMENT it was given stays in force.
		const workspace = stageLayoutWorkspace(CORRECT_SUBJECT)
		const sessionsDir = tempDir("twl-eqisc01-sessions-")
		const sessionId = "session-eqisc01-sc-m3"
		const manager = newManager()
		const binding = await openSession(sessionId, sessionsDir, workspace, manager)

		await taskWorkLedgerCompletionGate(sessionId)

		const model = binding.coordinator.model() as unknown as Record<string, unknown>
		expect(model.qualificationRequirement).toBe("executable_qualification_required")
		expect(qualificationAuthority(binding)).toBeNull()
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
			predicate: admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
			executionDeadlineMs: 120_000,
			waitBudgetMs: 120_000,
		})

		// The AUTHORIZED harness evaluated the IDENTIFIED subject, and that
		// subject is deliberately wrong: the predicate FAILS.
		expect(evidence.outcome).toBe("fail")

		const consumption = await consumeExecutableQualificationEvidence({
			coordinator: binding.coordinator,
			evidence,
			predicate: admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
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
			predicate: admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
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
			predicate: admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
		})
		expect(consumption.accepted).toBe(false)
	}, 240_000)
})

describe("EQI-SC-01 containment — no protection claim, no qualification outside the experiment", () => {
	test("SC-C1 — the staging location is NOT claimed as model-inaccessible", () => {
		// The snapshot lives under the installed package directory, and that is
		// exactly what the predecessor mistook for a protection boundary. The
		// typed assurance says the opposite, so no consumer can infer protection
		// from the path.
		expect([...TWL_EXECUTION_SNAPSHOT_PARENT_SEGMENTS]).toEqual(["node_modules", ".twl-qualification"])
		expect(TWL_EXECUTION_CONTAINMENT_ASSURANCE.classification).toBe("host_owned_unprotected")
		expect(TWL_EXECUTION_CONTAINMENT_ASSURANCE.modelInaccessible).toBe(false)
		expect(TWL_EXECUTION_CONTAINMENT_ASSURANCE.establishes).toBe("exact_subject_execution")
		expect([...TWL_EXECUTION_CONTAINMENT_ASSURANCE.doesNotEstablish]).toEqual([
			"protected_execution",
			"model_inaccessible_authority_storage",
		])
		// The assurance is FROZEN: no caller and no model turn can upgrade it.
		expect(Object.isFrozen(TWL_EXECUTION_CONTAINMENT_ASSURANCE)).toBe(true)
	})

	test("SC-C2 — positive qualification is REFUSED outside the experimental profile", async () => {
		const workspace = stageLayoutWorkspace(CORRECT_SUBJECT)
		const manager = newManager()
		const evidence = await produceExecutableQualificationEvidence({
			taskId: "session-eqisc01-sc-c2",
			sessionId: "session-eqisc01-sc-c2",
			workspaceRoot: workspace,
			manager,
			// Admitted OUTSIDE the dedicated experimental profile.
			predicate: admitAuthorizedExecutablePredicate("session-eqisc01-sc-c2", "none"),
			executionDeadlineMs: 120_000,
			waitBudgetMs: 120_000,
		})
		// The refusal is `unavailable`, never `fail`: nothing was evaluated.
		expect(evidence.outcome).toBe("unavailable")
		expect(evidence.terminalState).toBe("positive_qualification_requires_experimental_profile")
		// NOTHING was executed: there is no invocation to observe, and no exit
		// status to read as a verdict.
		expect(evidence.invocationId).toBe("")
		expect(evidence.exitCode).toBeUndefined()
	}, 240_000)

	test("SC-C3 — the SAME subject IS qualified under the dedicated experimental profile", async () => {
		// The discriminating pair for this decision: the subject and the oracle
		// are byte-identical to SC-C2, and only the admitted profile differs.
		const workspace = stageLayoutWorkspace(CORRECT_SUBJECT)
		const manager = newManager()
		const evidence = await produceExecutableQualificationEvidence({
			taskId: "session-eqisc01-sc-c3",
			sessionId: "session-eqisc01-sc-c3",
			workspaceRoot: workspace,
			manager,
			predicate: admitAuthorizedExecutablePredicate(
				"session-eqisc01-sc-c3",
				TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE,
			),
			executionDeadlineMs: 120_000,
			waitBudgetMs: 120_000,
		})
		expect(evidence.outcome).toBe("pass")
		expect(evidence.invocationId.length).toBeGreaterThan(0)
	}, 240_000)
})

describe("EQI-SC-01 W3 — a terminal observation cannot be edited before consumption", () => {
	test("SC-O1 — the authoritative metadata is immutable, and the real verdict is still consumed", async () => {
		const workspace = stageLayoutWorkspace(CORRECT_SUBJECT)
		const sessionsDir = tempDir("twl-eqisc01-sessions-")
		const sessionId = "session-eqisc01-sc-o1"
		const manager = newManager()
		const binding = await openSession(sessionId, sessionsDir, workspace, manager)

		const evidence = await produceExecutableQualificationEvidence({
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
			manager,
			predicate: admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
			executionDeadlineMs: 120_000,
			waitBudgetMs: 120_000,
		})
		expect(evidence.outcome).toBe("pass")

		// The observation AND its nested subject identity are frozen at mint. A
		// shallow freeze would leave the digest fields writable — exactly the
		// fields the applicability check and the kernel payload read.
		expect(Object.isFrozen(evidence)).toBe(true)
		expect(Object.isFrozen(evidence.subjectIdentity)).toBe(true)

		const mutateOutcome = (): void => {
			;(evidence as unknown as Record<string, unknown>).outcome = "fail"
		}
		const mutateSubject = (): void => {
			;(evidence.subjectIdentity as unknown as Record<string, unknown>).subjectDigest = "0".repeat(64)
		}
		expect(mutateOutcome).toThrow()
		expect(mutateSubject).toThrow()
		expect(evidence.outcome).toBe("pass")

		// The consumer still reads the REAL verdict through the producer's record,
		// so freezing cannot be mistaken for the authority itself.
		const consumption = await consumeExecutableQualificationEvidence({
			coordinator: binding.coordinator,
			evidence,
			predicate: admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
		})
		expect(consumption.accepted).toBe(true)
	}, 240_000)

	test("SC-O2 — a look-alike object carries no authoritative metadata and is refused", async () => {
		const workspace = stageLayoutWorkspace(CORRECT_SUBJECT)
		const sessionsDir = tempDir("twl-eqisc01-sessions-")
		const sessionId = "session-eqisc01-sc-o2"
		const manager = newManager()
		const binding = await openSession(sessionId, sessionsDir, workspace, manager)

		const evidence = await produceExecutableQualificationEvidence({
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
			manager,
			predicate: admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
			executionDeadlineMs: 120_000,
			waitBudgetMs: 120_000,
		})
		expect(evidence.outcome).toBe("pass")

		// A copy of every FIELD, including a passing outcome. It satisfies every
		// correlation check, and it is still not the producer's observation: the
		// consumer derives its decisions from the producer's record, so a
		// look-alike has no authoritative metadata at all.
		const lookAlike = { ...evidence }
		const consumption = await consumeExecutableQualificationEvidence({
			coordinator: binding.coordinator,
			evidence: lookAlike,
			predicate: admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
		})
		expect(consumption.accepted).toBe(false)
		expect(consumption.accepted === false ? consumption.reason : "").toBe("producer_unverified")
	}, 240_000)
})

describe("EQI-SC-01 W4 — a failed invalidation fails closed on its own", () => {
	/** Shadow the kernel's invalidation so ONE revocation fails, in isolation. */
	function failInvalidationOnce(binding: { coordinator: unknown }): () => void {
		const coordinator = binding.coordinator as {
			invalidateQualificationEvidence(reason: string): Promise<unknown>
		}
		const original = coordinator.invalidateQualificationEvidence
		coordinator.invalidateQualificationEvidence = async () => {
			throw new Error("isolated invalidation failure")
		}
		return () => {
			coordinator.invalidateQualificationEvidence = original
		}
	}

	test("SC-F1 — ONE isolated invalidation failure denies positive completion", async () => {
		// The dedicated experimental profile is what makes a POSITIVE result
		// reachable at all; without it the requirement alone authorizes nothing.
		process.env[DEMONSTRATION_SWITCH] = TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE
		const workspace = stageLayoutWorkspace(CORRECT_SUBJECT)
		const sessionsDir = tempDir("twl-eqisc01-sessions-")
		const sessionId = "session-eqisc01-sc-f1"
		const manager = newManager()
		const binding = await openSession(sessionId, sessionsDir, workspace, manager)

		// A real passing authority is recorded by the production seam.
		await taskWorkLedgerCompletionGate(sessionId)
		expect(qualificationAuthority(binding)?.outcome).toBe("pass")

		// THE SUBJECT CHANGES: the recorded authority is now stale, and its
		// revocation fails — the ONE failure this witness is about.
		fs.writeFileSync(path.join(workspace, SUBJECT_PATH), WRONG_SUBJECT, "utf8")
		const restore = failInvalidationOnce(binding)
		try {
			const gate = await taskWorkLedgerCompletionGate(sessionId)
			// Completion is DENIED by that single failure, and the denial names it.
			expect(typeof gate).toBe("string")
			expect(String(gate)).toContain("could not be revoked")
			expect(String(gate)).toContain("STALE")
		} finally {
			restore()
		}

		// The KERNEL never changed: it still holds the passing authority. So the
		// denial did not come from the ledger failing a later operation — it came
		// from the isolated invalidation failure alone.
		expect(qualificationAuthority(binding)?.outcome).toBe("pass")
	}, 240_000)

	test("SC-F2 — a later SUCCESSFUL persistence does not release that denial", async () => {
		process.env[DEMONSTRATION_SWITCH] = TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE
		const workspace = stageLayoutWorkspace(CORRECT_SUBJECT)
		const sessionsDir = tempDir("twl-eqisc01-sessions-")
		const sessionId = "session-eqisc01-sc-f2"
		const manager = newManager()
		const binding = await openSession(sessionId, sessionsDir, workspace, manager)

		await taskWorkLedgerCompletionGate(sessionId)
		expect(qualificationAuthority(binding)?.outcome).toBe("pass")

		fs.writeFileSync(path.join(workspace, SUBJECT_PATH), WRONG_SUBJECT, "utf8")
		const restore = failInvalidationOnce(binding)
		try {
			expect(String(await taskWorkLedgerCompletionGate(sessionId))).toContain("could not be revoked")
		} finally {
			restore()
		}

		// EVERYTHING ELSE RECOVERS: the subject is restored, so the recorded
		// authority applies again, and a subsequent persistence operation
		// SUCCEEDS. Under the predecessor the hold was released by exactly such a
		// success; here the isolated failure still denies completion on its own.
		fs.writeFileSync(path.join(workspace, SUBJECT_PATH), CORRECT_SUBJECT, "utf8")
		await binding.coordinator.evaluateCompletion()
		const gate = await taskWorkLedgerCompletionGate(sessionId)
		expect(typeof gate).toBe("string")
		expect(String(gate)).toContain("could not be revoked")
	}, 240_000)
})

// @@TAIL@@
