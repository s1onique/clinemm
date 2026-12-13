/**
 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01, W0) —
 * PRODUCER AUTHENTICITY ACROSS RESUMPTION (F15).
 *
 * THE DEFECT THIS WITNESSES
 * -------------------------
 * The predecessor's `observeExecutableQualificationInvocation()` accepted ANY
 * evidence-shaped object, observed whatever `invocationId` that object NAMED,
 * spread the object's own fields into a new observation and minted the
 * producer capability for it. So an arbitrary object that merely named a
 * genuine, already-successful job became a TRUSTED PASSING OBSERVATION: the
 * producer authenticated the JOB but never authenticated the OBSERVATION.
 *
 * WHAT REPLACES IT
 * ----------------
 * The producer owns the binding between the opaque capability, the original
 * pending observation, the `CommandJobManager` that started the invocation,
 * the invocation identity, the authorized predicate and the evaluated
 * subject. A resumption is authoritative only when the object being resumed
 * was minted by the producer, is still pending, and names the SAME manager,
 * and every identity is then taken from the producer's own record rather than
 * from the caller's object.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM — the real `CommandJobManager`, the
 * real producer and the real applicability consumer. Nothing is re-implemented.
 *
 * SCOPE NOTE: the producer is not exposed through the model-facing ledger
 * tool, so this is an IN-PROCESS authority boundary, not a demonstrated
 * model-facing exploit.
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
	admitAuthorizedExecutablePredicate,
	hasTrustedProducerCapability,
	observeExecutableQualificationInvocation,
	produceExecutableQualificationEvidence,
	type TWLExecutableQualificationEvidence,
} from "../task-work-ledger/executable-qualification-producer"
import { attachTaskWorkLedgerForStartedSession, disposeTaskWorkLedgerBinding } from "../task-work-ledger/session-host"

const QUALIFICATION_SWITCH = "CLINEMM_TWL_EXECUTABLE_QUALIFICATION"
const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"

const SUBJECT_PATH = "src/sdk/__tests__/fixtures/eqi03.subject.v1.ts"
const ORACLE_PATH = "src/sdk/__tests__/fixtures/eqi03.oracle.v1.ts"
const SUBJECT_TEST_PATH = "src/sdk/__tests__/fixtures/eqi03.subject.v1.test.ts"

const PACKAGE_ROOT = path.resolve(fileURLToPath(new URL("../../..", import.meta.url)))

const managers: CommandJobManager[] = []
const tempRoots: string[] = []
const openedSessions = new Set<string>()
const savedSwitches: Record<string, string | undefined> = {}
const savedSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

beforeEach(() => {
	for (const key of [QUALIFICATION_SWITCH, LEDGER_SWITCH]) {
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

/** Stage a workspace that CARRIES the predicate's layout (the supported subject). */
function stageWorkspace(): string {
	const workspace = tempDir("twl-eqisc01-w0-")
	for (const relative of [SUBJECT_PATH, ORACLE_PATH, SUBJECT_TEST_PATH]) {
		const target = path.join(workspace, relative)
		fs.mkdirSync(path.dirname(target), { recursive: true })
		fs.copyFileSync(path.join(PACKAGE_ROOT, relative), target)
	}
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

/** Produce with an EXPLICIT bounded wait, so a real invocation can be seen pending. */
async function produce(workspace: string, sessionId: string, manager: CommandJobManager, waitBudgetMs: number) {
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

async function consume(
	binding: { coordinator: Parameters<typeof consumeExecutableQualificationEvidence>[0]["coordinator"] },
	evidence: TWLExecutableQualificationEvidence,
	sessionId: string,
	workspace: string,
) {
	return await consumeExecutableQualificationEvidence({
		coordinator: binding.coordinator,
		evidence,
		predicate: admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
		taskId: sessionId,
		sessionId,
		workspaceRoot: workspace,
	})
}

describe("EQI-SC-01 W0 — producer authenticity across resumption", () => {
	test("SC01 — an AUTHENTIC pending observation is resumed by its own manager", async () => {
		const workspace = stageWorkspace()
		const sessionsDir = tempDir("twl-eqisc01-w0-sessions-")
		const sessionId = "session-eqisc01-w0-sc01"
		const manager = newManager()
		const binding = await openSession(sessionId, sessionsDir, workspace, manager)

		const pending = await produce(workspace, sessionId, manager, 1)
		// A real invocation that has not produced its verdict yet.
		expect(pending.outcome).toBe("pending")
		expect(hasTrustedProducerCapability(pending)).toBe(true)

		const resumed = await observeExecutableQualificationInvocation({
			evidence: pending,
			manager,
			waitBudgetMs: 120_000,
		})
		expect(resumed.outcome).toBe("pass")
		expect(resumed.invocationId).toBe(pending.invocationId)
		expect(resumed.subjectIdentity.subjectDigest).toBe(pending.subjectIdentity.subjectDigest)
		expect(hasTrustedProducerCapability(resumed)).toBe(true)

		const consumption = await consume(binding, resumed, sessionId, workspace)
		expect(consumption.accepted).toBe(true)
	}, 240_000)

	test("SC02 — an UNAUTHENTICATED observation naming a genuine successful job grants NOTHING", async () => {
		const workspace = stageWorkspace()
		const sessionsDir = tempDir("twl-eqisc01-w0-sessions-")
		const sessionId = "session-eqisc01-w0-sc02"
		const manager = newManager()
		const binding = await openSession(sessionId, sessionsDir, workspace, manager)

		// A REAL passing invocation, fully observed by the producer.
		const produced = await produce(workspace, sessionId, manager, 120_000)
		expect(produced.outcome).toBe("pass")
		expect(hasTrustedProducerCapability(produced)).toBe(true)

		// THE FORGERY: every identity field a consumer checks is correct — the
		// task, the session, the predicate, the definition digest, the subject
		// identity, the producer identity string — and the invocation id names
		// a genuinely successful job. Only the producer capability is absent,
		// because this object was not created by the producer.
		const forged: TWLExecutableQualificationEvidence = {
			...produced,
			evidenceId: `forged:${produced.invocationId}`,
			outcome: "pending",
			terminalState: "running",
			exitCode: undefined,
		}
		expect(hasTrustedProducerCapability(forged)).toBe(false)

		const resumed = await observeExecutableQualificationInvocation({
			evidence: forged,
			manager,
			waitBudgetMs: 120_000,
		})
		// The producer must not mint authority for an observation it did not
		// create...
		expect(hasTrustedProducerCapability(resumed)).toBe(false)
		// ...and it must not hand back the caller's identity either.
		expect(resumed.invocationId).toBe("")
		expect(resumed.taskId).toBe("")
		expect(resumed.outcome).toBe("unavailable")

		// THE DECISIVE OUTCOME: no qualification credit.
		const consumption = await consume(binding, resumed, sessionId, workspace)
		expect(consumption.accepted).toBe(false)
	}, 240_000)

	test("SC03 — an AUTHENTIC observation resumed through a DIFFERENT manager grants NOTHING", async () => {
		const workspace = stageWorkspace()
		const sessionsDir = tempDir("twl-eqisc01-w0-sessions-")
		const sessionId = "session-eqisc01-w0-sc03"
		const manager = newManager()
		const binding = await openSession(sessionId, sessionsDir, workspace, manager)
		// A second, real execution authority that does NOT own the invocation.
		const otherManager = newManager()

		const pending = await produce(workspace, sessionId, manager, 1)
		expect(pending.outcome).toBe("pending")
		expect(hasTrustedProducerCapability(pending)).toBe(true)

		const resumed = await observeExecutableQualificationInvocation({
			evidence: pending,
			manager: otherManager,
			waitBudgetMs: 5_000,
		})
		// The authority that RAN the invocation is the only authority that may
		// resume it.
		expect(hasTrustedProducerCapability(resumed)).toBe(false)
		expect(resumed.outcome).toBe("unavailable")
		expect(resumed.invocationId).toBe("")

		const consumption = await consume(binding, resumed, sessionId, workspace)
		expect(consumption.accepted).toBe(false)
	}, 240_000)

	test("SC04 — MUTATED observation metadata cannot redirect the resumption", async () => {
		const workspace = stageWorkspace()
		const sessionsDir = tempDir("twl-eqisc01-w0-sessions-")
		const sessionId = "session-eqisc01-w0-sc04"
		const manager = newManager()
		const binding = await openSession(sessionId, sessionsDir, workspace, manager)

		const pending = await produce(workspace, sessionId, manager, 1)
		expect(pending.outcome).toBe("pending")
		const authoritativeSubjectDigest = pending.subjectIdentity.subjectDigest
		const authoritativeInvocationId = pending.invocationId

		// THE EXPOSED OBSERVATION CANNOT BE MUTATED AT ALL. The producer freezes
		// it — and its nested subject identity — at mint, so the caller-visible
		// fields cannot be re-pointed before the resumption reads them.
		expect(Object.isFrozen(pending)).toBe(true)
		expect(Object.isFrozen(pending.subjectIdentity)).toBe(true)
		const mutateInPlace = (): void => {
			Object.assign(pending, {
				taskId: "another-task",
				sessionId: "another-session",
				subjectIdentity: { subjectDigest: "deadbeef", oracleDigest: "cafebabe" },
				invocationId: "another-invocation",
			})
		}
		expect(mutateInPlace).toThrow()

		// A LOOK-ALIKE carries exactly those substituted fields and is REFUSED:
		// the producer's record is keyed by the observation OBJECT, so only the
		// observation the producer itself minted can be resumed. Metadata is
		// therefore not a route to another task, another invocation or another
		// subject either.
		const lookAlike = {
			...pending,
			taskId: "another-task",
			sessionId: "another-session",
			subjectIdentity: { subjectDigest: "deadbeef", oracleDigest: "cafebabe" },
			invocationId: "another-invocation",
		}
		const redirected = await observeExecutableQualificationInvocation({
			evidence: lookAlike,
			manager,
			waitBudgetMs: 5_000,
		})
		expect(hasTrustedProducerCapability(redirected)).toBe(false)
		expect(redirected.outcome).toBe("unavailable")

		const resumed = await observeExecutableQualificationInvocation({
			evidence: pending,
			manager,
			waitBudgetMs: 120_000,
		})
		// The producer's OWN record decides what the resumption is about.
		expect(resumed.taskId).toBe(sessionId)
		expect(resumed.sessionId).toBe(sessionId)
		expect(resumed.invocationId).toBe(authoritativeInvocationId)
		expect(resumed.subjectIdentity.subjectDigest).toBe(authoritativeSubjectDigest)
		expect(resumed.outcome).toBe("pass")
		expect(hasTrustedProducerCapability(resumed)).toBe(true)

		// The credit therefore applies to the subject that was ACTUALLY
		// evaluated, never to the substituted identity the caller wrote.
		const consumption = await consume(binding, resumed, sessionId, workspace)
		expect(consumption.accepted).toBe(true)
	}, 240_000)
})
