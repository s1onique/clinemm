/**
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1 (EQI-03-C1,
 * W2) — SAME-INVOCATION PENDING CONSUMPTION.
 *
 *   P1 — An ACTUAL authorized invocation is observed while it is STILL RUNNING
 *        (a bounded wait that cannot outlast the predicate), the REAL terminal
 *        decision is consulted BEFORE it terminates, and the result of THAT
 *        SAME invocation is then consumed.
 *   P3 — An UNAVAILABLE execution route does not advertise a repairable
 *        failure, so it cannot produce optimistic infinite recovery.
 *
 * This is deliberately NOT "a sleep process followed by a different predicate
 * invocation": the pending observation's own `invocationId` is the job that is
 * resumed, and the subject identity of the evaluated bytes is carried through.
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
import {
	decideCompletionHoldDeadEndTermination,
	observeQualificationRecovery,
} from "../task-work-ledger/completion-hold-dead-end"
import { consumeExecutableQualificationEvidence } from "../task-work-ledger/executable-qualification-consumer"
import {
	admitAuthorizedExecutablePredicate,
	classifyObservedExecution,
	observeExecutableQualificationInvocation,
	produceExecutableQualificationEvidence,
} from "../task-work-ledger/executable-qualification-producer"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"

const QUALIFICATION_SWITCH = "CLINEMM_TWL_EXECUTABLE_QUALIFICATION"
const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const SEMANTIC_SWITCH = "CLINEMM_TWL_SEMANTIC_ATTESTATION"
/** ACT-CLINEMM-TWL-TL01 (R02): the dedicated experimental profile — the route fact the executor path requires. */
const DEMONSTRATION_SWITCH = "CLINEMM_TWL_QUALIFICATION_DEMONSTRATION"

const SUBJECT_PATH = "src/sdk/__tests__/fixtures/eqi03.subject.v1.ts"
const ORACLE_PATH = "src/sdk/__tests__/fixtures/eqi03.oracle.v1.ts"
const SUBJECT_TEST_PATH = "src/sdk/__tests__/fixtures/eqi03.subject.v1.test.ts"

const PACKAGE_ROOT = path.resolve(fileURLToPath(new URL("../../..", import.meta.url)))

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

const managers: CommandJobManager[] = []
const tempRoots: string[] = []
const openedSessions = new Set<string>()
const savedSwitches: Record<string, string | undefined> = {}
const savedSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

beforeEach(() => {
	for (const key of [QUALIFICATION_SWITCH, LEDGER_SWITCH, SEMANTIC_SWITCH, DEMONSTRATION_SWITCH]) {
		savedSwitches[key] = process.env[key]
		delete process.env[key]
	}
	process.env[LEDGER_SWITCH] = "1"
	process.env[QUALIFICATION_SWITCH] = "1"
	process.env[SEMANTIC_SWITCH] = "1"
	// ACT-CLINEMM-TWL-TL01 (R02): this fixture asserts a PENDING AUTHORIZED
	// invocation is not terminated. Registry membership alone does not authorize
	// an invocation — the dedicated experimental profile is the same route fact
	// the executor path requires. (The TL01 witness is the "registry present but
	// no applicable predicate" arm.)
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

function stageWorkspace(subjectSource: string): string {
	const workspace = tempDir("twl-eqi03c1-w2-")
	for (const relative of [SUBJECT_PATH, ORACLE_PATH, SUBJECT_TEST_PATH]) {
		const target = path.join(workspace, relative)
		fs.mkdirSync(path.dirname(target), { recursive: true })
		fs.copyFileSync(path.join(PACKAGE_ROOT, relative), target)
	}
	fs.writeFileSync(path.join(workspace, SUBJECT_PATH), subjectSource, "utf8")
	return workspace
}

async function openSession(sessionId: string, sessionsDir: string, workspace: string, withExecutor: boolean) {
	bindSessionExecutionPolicy(sessionId, resolveEffectiveExecutionPolicy({}))
	const manager = withExecutor
		? new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
		: undefined
	if (manager) managers.push(manager)
	// ACT-CLINEMM-TWL-TL01-C2 (W3): C1 refuses a FRESH required session with NO
	// establishable route (A1), so the settled-no-route state this fixture needs
	// is reached lawfully — a genuine experimental demonstration route that is
	// GONE when the session is restored. The requirement stays in force; the
	// original property (no producer, no repair, truthful termination) is intact.
	if (!withExecutor) {
		const firstManager = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
		managers.push(firstManager)
		process.env[DEMONSTRATION_SWITCH] = "experimental-demonstration"
		const admitted = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "Prove the change with the authorized suite.",
			mode: "act",
			sessionsDir,
			workspaceRoots: [workspace],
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
		workspaceRoots: [workspace],
		...(manager ? { qualificationExecutor: manager } : {}),
	})
	expect(binding).not.toBeNull()
	openedSessions.add(sessionId)
	return { binding: binding as NonNullable<typeof binding>, manager }
}

function qualificationStatus(coordinator: { model(): unknown }): string {
	const model = coordinator.model() as unknown as Record<string, unknown>
	const authority = model.qualificationAuthority as { outcome?: string } | undefined
	return authority?.outcome === "pass" ? "satisfied" : "unproven"
}

/** Produce with an EXPLICIT bounded wait, so a real invocation can be seen pending. */
async function runPredicateWithBudget(workspace: string, sessionId: string, manager: CommandJobManager, waitBudgetMs: number) {
	return await produceExecutableQualificationEvidence({
		taskId: sessionId,
		sessionId,
		workspaceRoot: workspace,
		manager,
		predicate: admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
		executionDeadlineMs: 120_000,
		waitBudgetMs,
	})
}

const SETTLED_REPORT_FILE = "settled-report.txt"

/**
 * Settle EVERY obligation through the REAL model-facing ledger tool, so the
 * qualification is the ONLY thing that can still hold the run. The token is
 * read fresh before each mutation, exactly as a real model must.
 */
async function settleAllObligations(binding: { readonly coordinator: { engineeringRevisionValue(): number; model(): unknown } }) {
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const tool = createTaskWorkLedgerTool(binding as never) as any
	const rev = (): number => binding.coordinator.engineeringRevisionValue()
	await tool.execute({
		operation: "propose_breakdown",
		parentItemId: "root",
		expectedRevision: rev(),
		items: [
			{
				itemId: "q1",
				title: "the obligation under test",
				verificationCondition: "the obligation under test was settled by this run",
			},
		],
	})
	await tool.execute({ operation: "select", itemId: "q1", expectedRevision: rev() })
	await tool.execute({
		operation: "attest_completion",
		itemId: "q1",
		account: "Settled by this run; the report is retained in the workspace.",
		evidenceRefs: [SETTLED_REPORT_FILE],
		expectedRevision: rev(),
	})
	await tool.execute({
		operation: "attest_completion",
		itemId: "root",
		account: "Every child obligation carries a terminal disposition.",
		evidenceRefs: [SETTLED_REPORT_FILE],
		expectedRevision: rev(),
	})
	return binding.coordinator.model() as unknown as Record<string, unknown>
}

describe("EQI-03-C1 W2 — SAME-INVOCATION RECOVERY", () => {
	test("P1 — a PENDING authorized invocation's OWN result is consumed", async () => {
		const workspace = stageWorkspace(CORRECT_SUBJECT)
		fs.writeFileSync(path.join(workspace, SETTLED_REPORT_FILE), "settled\n")
		const sessionsDir = tempDir("twl-eqi03c1-w2-sessions-")
		const sessionId = "session-eqi03c1-w2-p1"
		const { binding, manager } = await openSession(sessionId, sessionsDir, workspace, true)
		const settled = await settleAllObligations(binding)
		expect((settled.items as Array<{ itemId: string; state: string }>).map((e) => `${e.itemId}=${e.state}`).sort()).toEqual([
			"q1=attested",
			"root=attested",
		])

		// A REAL authorized invocation is STARTED and observed while it is STILL
		// RUNNING: the bounded wait cannot outlast the predicate.
		const pending = await runPredicateWithBudget(workspace, sessionId, manager as CommandJobManager, 50)
		expect(pending.outcome).toBe("pending")
		expect(pending.terminalState).toBe("running")
		const invocationId = pending.invocationId
		expect(invocationId.length).toBeGreaterThan(0)

		// THE REAL TERMINAL DECISION IS CONSULTED BEFORE THE INVOCATION ENDS, and
		// it must NOT terminate as a dead end while the authorized route is in
		// flight.
		const termination = await decideCompletionHoldDeadEndTermination(sessionId)
		expect(termination).toBeUndefined()
		expect(observeQualificationRecovery(sessionId)?.producerAvailable).toBe(true)

		// CONSUME THE RESULT OF THAT SAME INVOCATION — same job, same evaluated
		// bytes, and a genuine pass.
		const resumed = await observeExecutableQualificationInvocation({
			evidence: pending,
			manager: manager as CommandJobManager,
			waitBudgetMs: 60_000,
		})
		expect(resumed.invocationId).toBe(invocationId)
		expect(resumed.subjectIdentity.subjectDigest).toBe(pending.subjectIdentity.subjectDigest)
		expect(resumed.outcome).toBe("pass")

		const consumption = await consumeExecutableQualificationEvidence({
			coordinator: binding.coordinator,
			evidence: resumed,
			predicate: admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
		})
		expect(consumption.accepted).toBe(true)
		expect(qualificationStatus(binding.coordinator)).toBe("satisfied")
	}, 240_000)

	test("P3 — an UNAVAILABLE execution route terminates truthfully and advertises no repair", async () => {
		const workspace = stageWorkspace(CORRECT_SUBJECT)
		fs.writeFileSync(path.join(workspace, SETTLED_REPORT_FILE), "settled\n")
		const sessionsDir = tempDir("twl-eqi03c1-w2-sessions-")
		const sessionId = "session-eqi03c1-w2-p3"
		const { binding } = await openSession(sessionId, sessionsDir, workspace, false)
		await settleAllObligations(binding)

		// The non-terminal execution classes are UNAVAILABLE, not failures.
		expect(classifyObservedExecution("spawn_failed", undefined)).toBe("unavailable")
		expect(classifyObservedExecution("deadline_exceeded", undefined)).toBe("unavailable")
		expect(classifyObservedExecution("containment_failed", undefined)).toBe("unavailable")

		// With NO authorized route there is no producer and no repair: the
		// qualification is a GENUINE dead end, not an optimistic recovery.
		const recovery = observeQualificationRecovery(sessionId)
		expect(recovery?.producerAvailable).toBe(false)
		expect(recovery?.repairAvailable).toBe(false)
		expect(recovery?.verificationPending).toBe(false)

		// And the terminal decision terminates TRUTHFULLY instead of looping.
		const termination = await decideCompletionHoldDeadEndTermination(sessionId)
		expect(termination?.terminate).toBe(true)
		expect(termination?.reason ?? "").toContain("twl_qualification_unproven")
	}, 240_000)
})
