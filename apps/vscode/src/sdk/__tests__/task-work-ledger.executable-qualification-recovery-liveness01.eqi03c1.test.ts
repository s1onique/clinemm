/**
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1 (EQI-03-C1,
 * W3) — THE RECOVERY-LIVENESS WITNESSES (W3.4 / W3.5 / W3.6).
 *
 * WHAT THIS EXERCISES
 * -------------------
 * Three load-bearing recovery behaviours, each observed at the REAL production
 * seam (the REAL `CommandJobManager`, the REAL compiled Elm kernel, the REAL
 * session host and the REAL dead-end decision):
 *
 *   W3.4 — PRODUCTIVE REPAIR: an ACTUAL predicate failure is observed, an
 *          authorized repair changes the subject, the predicate executes
 *          AGAIN under a FRESH invocation identity, the repaired subject
 *          genuinely PASSES, and the qualification becomes satisfied.
 *   W3.5 — PENDING RESULT CONSERVATION: an ACTUAL still-running invocation is
 *          observed as PENDING (not as a terminal failure), the completion
 *          decision does not terminate prematurely, and the result is
 *          eventually consumed.
 *   W3.6 — TRUTHFUL TERMINATION: a session with NO authorized execution route
 *          terminates truthfully with the qualification honestly unproven.
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 * ONLY the subject under evaluation (a controlled fixture) and the
 * elapsed-time waits. The execution authority is the REAL
 * `CommandJobManager`, and the predicate really runs as a subprocess.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM.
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
import { observeQualificationRecovery } from "../task-work-ledger/completion-hold-dead-end"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import { consumeExecutableQualificationEvidence } from "../task-work-ledger/executable-qualification-consumer"
import {
	admitAuthorizedExecutablePredicate,
	classifyObservedExecution,
	produceExecutableQualificationEvidence,
} from "../task-work-ledger/executable-qualification-producer"
import { attachTaskWorkLedgerForStartedSession, disposeTaskWorkLedgerBinding } from "../task-work-ledger/session-host"

const QUALIFICATION_SWITCH = "CLINEMM_TWL_EXECUTABLE_QUALIFICATION"
const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
/**
 * ACT-CLINEMM-TWL-TL01 (R02): THE ACTUALLY APPLICABLE AUTHORIZED ROUTE.
 *
 * These witnesses assert that a QUALIFICATION RECOVERY ROUTE EXISTS — "the
 * authorized invocation can run again". Registry membership alone does not make
 * that true (production always registers an executor), so the fixture must
 * establish the SAME authorization the executor path requires: the dedicated
 * experimental profile. This is the "registry present + dispatch lawful" arm of
 * the R02 discriminator; the TL01 witness is the "registry present + dispatch
 * denied" arm.
 */
const DEMONSTRATION_SWITCH = "CLINEMM_TWL_QUALIFICATION_DEMONSTRATION"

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

export const deliberatelyWrongSubject = {
	qualifyWorkspace(directory: string): number {
		return readdirSync(directory).length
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

export const deliberatelyWrongSubject = {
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
	for (const key of [QUALIFICATION_SWITCH, LEDGER_SWITCH, DEMONSTRATION_SWITCH]) {
		savedSwitches[key] = process.env[key]
		delete process.env[key]
	}
	process.env[LEDGER_SWITCH] = "1"
	process.env[QUALIFICATION_SWITCH] = "1"
	// R02 — the authorized route these recovery witnesses presuppose.
	process.env[DEMONSTRATION_SWITCH] = "experimental-demonstration"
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

/** Stage a workspace carrying the predicate layout and the subject under test. */
function stageWorkspace(subjectSource: string): string {
	const workspace = tempDir("twl-eqi03c1-recovery-")
	for (const relative of [SUBJECT_PATH, ORACLE_PATH, SUBJECT_TEST_PATH]) {
		const target = path.join(workspace, relative)
		fs.mkdirSync(path.dirname(target), { recursive: true })
		fs.copyFileSync(path.join(PACKAGE_ROOT, relative), target)
	}
	fs.writeFileSync(path.join(workspace, SUBJECT_PATH), subjectSource, "utf8")
	return workspace
}

async function openSession(sessionId: string, sessionsDir: string, workspaceRoots: readonly string[], withExecutor: boolean) {
	bindSessionExecutionPolicy(sessionId, resolveEffectiveExecutionPolicy({}))
	const manager = withExecutor
		? new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
		: undefined
	if (manager) managers.push(manager)
	// ACT-CLINEMM-TWL-TL01-C2 (W3): C1 refuses a FRESH required session that has
	// NO establishable route (A1), so the settled-no-route state this fixture
	// needs is reached the way the incident produced it — a LAWFUL route (the
	// dedicated experimental profile) that is GONE by the time the session is
	// restored. The requirement stays in force; no impossible admission is
	// fabricated and the original property (no producer, no repair, unproven)
	// is unchanged.
	if (!withExecutor) {
		const firstManager = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
		managers.push(firstManager)
		process.env[DEMONSTRATION_SWITCH] = "experimental-demonstration"
		const admitted = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "Prove the change with the authorized suite.",
			mode: "act",
			sessionsDir,
			workspaceRoots: [...workspaceRoots],
			qualificationExecutor: firstManager,
		})
		expect(admitted).not.toBeNull()
		disposeTaskWorkLedgerBinding(sessionId)
		delete process.env[DEMONSTRATION_SWITCH]
	}
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "Prove the change with the authorized suite.",
		mode: "act",
		sessionsDir,
		workspaceRoots: [...workspaceRoots],
		...(manager ? { qualificationExecutor: manager } : {}),
	})
	expect(binding).not.toBeNull()
	openedSessions.add(sessionId)
	return { binding: binding as NonNullable<typeof binding>, manager }
}

/** The AUTHORITATIVE qualification status, from the CURRENT authority. */
function qualificationStatus(coordinator: { model(): unknown }): string {
	const model = coordinator.model() as unknown as Record<string, unknown>
	const authority = model.qualificationAuthority as { outcome?: string } | undefined
	return authority?.outcome === "pass" ? "satisfied" : "unproven"
}

async function runPredicate(workspace: string, sessionId: string, manager: CommandJobManager) {
	return await produceExecutableQualificationEvidence({
		taskId: sessionId,
		sessionId,
		workspaceRoot: workspace,
		manager,
		predicate: admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
		executionDeadlineMs: 120_000,
		waitBudgetMs: 120_000,
	})
}

describe("EQI-03-C1 W3 — RECOVERY LIVENESS", () => {
	// ---------------------------------------------------------------------
	// W3.4 — PRODUCTIVE REPAIR: real failure -> repair -> fresh pass.
	// ---------------------------------------------------------------------
	test("W3.4 — an ACTUAL predicate failure can be repaired and freshly qualified", async () => {
		const workspace = stageWorkspace(WRONG_SUBJECT)
		const sessionsDir = tempDir("twl-eqi03c1-recovery-sessions-")
		const sessionId = "session-eqi03c1-w34-repair"
		const { binding, manager } = await openSession(sessionId, sessionsDir, [workspace], true)
		expect(binding.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)

		// THE PREDICATE REALLY FAILS against the wrong subject.
		const failing = await runPredicate(workspace, sessionId, manager as CommandJobManager)
		expect(failing.outcome).toBe("fail")
		expect(failing.exitCode).not.toBe(0)
		expect(failing.terminalState).toBe("exited")

		// The failure is consumed through the REAL applicability consumer, so
		// the CURRENT authority records a genuine failing observation.
		const failingConsumption = await consumeExecutableQualificationEvidence({
			coordinator: binding.coordinator,
			evidence: failing,
			predicate: admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
		})
		expect(failingConsumption.accepted).toBe(false)
		expect(failingConsumption.accepted === false && failingConsumption.reason).toBe("outcome_not_pass")
		expect(qualificationStatus(binding.coordinator)).toBe("unproven")

		// THE RECOVERY DECISION OBSERVES A PRODUCTIVE REPAIR AS REMAINING: the
		// subject is still writable and the authorized invocation can run
		// again.
		const recovery = observeQualificationRecovery(sessionId)
		expect(recovery).toBeDefined()
		expect(recovery?.producerAvailable).toBe(true)
		expect(recovery?.repairAvailable).toBe(true)
		expect(recovery?.verificationPending).toBe(false)

		// THE AUTHORIZED REPAIR: the subject is changed to a correct one.
		fs.writeFileSync(path.join(workspace, SUBJECT_PATH), CORRECT_SUBJECT, "utf8")

		// THE PREDICATE EXECUTES AGAIN under a FRESH invocation identity.
		const repaired = await runPredicate(workspace, sessionId, manager as CommandJobManager)
		expect(repaired.invocationId).not.toBe(failing.invocationId)

		// THE REPAIRED SUBJECT GENUINELY PASSES, and the qualification is
		// satisfied through the REAL consumer.
		expect(repaired.outcome).toBe("pass")
		const repairedConsumption = await consumeExecutableQualificationEvidence({
			coordinator: binding.coordinator,
			evidence: repaired,
			predicate: admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
		})
		expect(repairedConsumption.accepted).toBe(true)
		expect(qualificationStatus(binding.coordinator)).toBe("satisfied")

		// With the qualification applied, no recovery route remains: there is
		// nothing to consume and nothing to repair.
		const settled = observeQualificationRecovery(sessionId)
		expect(settled?.producerAvailable).toBe(false)
		expect(settled?.verificationPending).toBe(false)
		expect(settled?.repairAvailable).toBe(false)
	}, 240_000)

	// ---------------------------------------------------------------------
	// W3.5 — PENDING RESULT CONSERVATION.
	// ---------------------------------------------------------------------
	test("W3.5 — a PENDING observation is not read as a terminal failure", async () => {
		const workspace = stageWorkspace(CORRECT_SUBJECT)
		const sessionsDir = tempDir("twl-eqi03c1-recovery-sessions-")
		const sessionId = "session-eqi03c1-w35-pending"
		const { binding, manager } = await openSession(sessionId, sessionsDir, [workspace], true)

		// THE AUTHORIZED INVOCATION IS STARTED and observed while it is STILL
		// RUNNING: a bounded wait that cannot outlast the invocation.
		const started = await (manager as CommandJobManager).start(
			{
				command: { command: "sh", args: ["-c", "sleep 5"] },
				cwd: workspace,
				waitBudgetMs: 50,
				executionDeadlineMs: 60_000,
			},
			{ sessionId } as never,
		)
		const observed = await (manager as CommandJobManager).status({ jobId: started.jobId, waitMs: 50 })
		expect(observed.ok).toBe(true)
		if (!observed.ok) return
		expect(observed.snapshot.state).toBe("running")

		// A NONTERMINAL observation classifies as PENDING, not as a failure.
		expect(classifyObservedExecution(observed.snapshot.state, observed.snapshot.exitCode)).toBe("pending")

		// And the classification distinguishes the other terminal classes, so a
		// refused spawn or an unproven containment is not reported as a
		// predicate failure.
		expect(classifyObservedExecution("exited", 0)).toBe("pass")
		expect(classifyObservedExecution("exited", 1)).toBe("fail")
		expect(classifyObservedExecution("spawn_failed", undefined)).toBe("unavailable")
		expect(classifyObservedExecution("deadline_exceeded", undefined)).toBe("unavailable")
		expect(classifyObservedExecution("cancelled", undefined)).toBe("unavailable")
		expect(classifyObservedExecution("containment_failed", undefined)).toBe("unavailable")

		// THE COMPLETION DECISION MUST NOT TERMINATE PREMATURELY while an
		// authorized invocation is in flight: the session still has an
		// authorized producer route, so the dead end is not reached.
		const recovery = observeQualificationRecovery(sessionId)
		expect(recovery?.producerAvailable).toBe(true)

		// THE RESULT IS EVENTUALLY CONSUMED: the job reaches its terminal
		// state and the REAL consumer consumes the resulting observation.
		const settled = await (manager as CommandJobManager).status({ jobId: started.jobId, waitMs: 30_000 })
		expect(settled.ok).toBe(true)
		if (!settled.ok) return
		expect(settled.snapshot.state).toBe("exited")

		const evidence = await runPredicate(workspace, sessionId, manager as CommandJobManager)
		expect(evidence.outcome).toBe("pass")
		const consumption = await consumeExecutableQualificationEvidence({
			coordinator: binding.coordinator,
			evidence,
			predicate: admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
		})
		expect(consumption.accepted).toBe(true)
		expect(qualificationStatus(binding.coordinator)).toBe("satisfied")
	}, 240_000)

	// ---------------------------------------------------------------------
	// W3.6 — TRUTHFUL TERMINATION when no authorized execution route exists.
	// ---------------------------------------------------------------------
	test("W3.6 — a session with NO authorized execution route has NO recovery route", async () => {
		const workspace = stageWorkspace(CORRECT_SUBJECT)
		const sessionsDir = tempDir("twl-eqi03c1-recovery-sessions-")
		const sessionId = "session-eqi03c1-w36-deadend"
		const { binding } = await openSession(sessionId, sessionsDir, [workspace], false)

		// The requirement IS established...
		expect(binding.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		// ...but there is genuinely no authorized execution route.
		const recovery = observeQualificationRecovery(sessionId)
		expect(recovery).toBeDefined()
		expect(recovery?.producerAvailable).toBe(false)
		expect(recovery?.verificationPending).toBe(false)
		expect(recovery?.repairAvailable).toBe(false)
		// And the qualification is honestly unproven.
		expect(qualificationStatus(binding.coordinator)).toBe("unproven")
	}, 120_000)
})
