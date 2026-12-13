/**
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1 (EQI-03-C1,
 * W1) — THE THREE DECISIVE AUTHORITY COUNTEREXAMPLES.
 *
 * WHAT THIS EXERCISES
 * -------------------
 * The REAL producer, the REAL applicability consumer, the REAL compiled Elm
 * kernel and the REAL completion gate:
 *
 *   C1 — FAILED REVOCATION: a genuine qualification passes, the subject then
 *        changes, the revocation COMMIT actually FAILS at the persistence
 *        boundary, and the terminal decision still must NOT authorize a
 *        qualified success on the old credit.
 *   C2 — EXECUTION-TIME SUBJECT MUTATION: the subject changes inside the
 *        evaluation window, and the observation is NOT credited to bytes that
 *        were never evaluated.
 *   C3 — UNAUTHORIZED HARNESS: a substituted harness cannot manufacture a
 *        passing qualification, and the AUTHORIZED assertions really execute
 *        (a failing subject yields a genuine failing exit).
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 * ONLY the subject under evaluation and the elapsed-time waits. The execution
 * authority is the REAL `CommandJobManager`.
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
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import { consumeExecutableQualificationEvidence } from "../task-work-ledger/executable-qualification-consumer"
import {
	admitAuthorizedExecutablePredicate,
	produceExecutableQualificationEvidence,
} from "../task-work-ledger/executable-qualification-producer"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"

const QUALIFICATION_SWITCH = "CLINEMM_TWL_EXECUTABLE_QUALIFICATION"
// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01, W1):
// the DEMONSTRATION AUTHORIZATION is a separate operator act.
const DEMONSTRATION_SWITCH = "CLINEMM_TWL_QUALIFICATION_DEMONSTRATION"
const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const SEMANTIC_SWITCH = "CLINEMM_TWL_SEMANTIC_ATTESTATION"

const SUBJECT_PATH = "src/sdk/__tests__/fixtures/eqi03.subject.v1.ts"
const ORACLE_PATH = "src/sdk/__tests__/fixtures/eqi03.oracle.v1.ts"
const SUBJECT_TEST_PATH = "src/sdk/__tests__/fixtures/eqi03.subject.v1.test.ts"
const SETTLED_REPORT_FILE = "settled-report.txt"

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
const savedClineDir = process.env.CLINE_DIR

beforeEach(() => {
	for (const key of [QUALIFICATION_SWITCH, DEMONSTRATION_SWITCH, LEDGER_SWITCH, SEMANTIC_SWITCH]) {
		savedSwitches[key] = process.env[key]
		delete process.env[key]
	}
	process.env[LEDGER_SWITCH] = "1"
	process.env[QUALIFICATION_SWITCH] = "1"
	process.env[DEMONSTRATION_SWITCH] = "experimental-demonstration"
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
	while (managers.length > 0) managers.pop()?.dispose?.()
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

/** Stage a workspace carrying the predicate layout and the subject under test. */
function stageWorkspace(subjectSource: string): string {
	const workspace = tempDir("twl-eqi03c1-w1-")
	for (const relative of [SUBJECT_PATH, ORACLE_PATH, SUBJECT_TEST_PATH]) {
		const target = path.join(workspace, relative)
		fs.mkdirSync(path.dirname(target), { recursive: true })
		fs.copyFileSync(path.join(PACKAGE_ROOT, relative), target)
	}
	fs.writeFileSync(path.join(workspace, SUBJECT_PATH), subjectSource, "utf8")
	fs.writeFileSync(path.join(workspace, SETTLED_REPORT_FILE), "the obligation under test was settled by this run\n")
	return workspace
}

async function openSession(sessionId: string, sessionsDir: string, workspace: string) {
	process.env.CLINE_DIR = path.join(sessionsDir, ".cline")
	bindSessionExecutionPolicy(sessionId, resolveEffectiveExecutionPolicy({}))
	const manager = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(manager)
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

/**
 * Settle EVERY obligation through the REAL model-facing ledger tool, so the
 * qualification is the ONLY thing that can still hold the run.
 *
 * The token is read fresh before each mutation, which is what a real model must
 * do: the host commits between turns.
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

/** Locate the durable sidecar of one session by scanning the sessions dir. */
function findSidecar(sessionsDir: string, sessionId: string): string | null {
	const walk = (dir: string): string[] => {
		const found: string[] = []
		let entries: fs.Dirent[]
		try {
			entries = fs.readdirSync(dir, { withFileTypes: true })
		} catch {
			return found
		}
		for (const entry of entries) {
			const full = path.join(dir, entry.name)
			if (entry.isDirectory()) found.push(...walk(full))
			else if (entry.isFile() && entry.name.endsWith(".json")) found.push(full)
		}
		return found
	}
	for (const candidate of walk(sessionsDir)) {
		try {
			if (fs.readFileSync(candidate, "utf8").includes(sessionId)) return candidate
		} catch {
			// An unreadable candidate is simply not the sidecar.
		}
	}
	return null
}

describe("EQI-03-C1 W1 — AUTHORITY COUNTEREXAMPLES", () => {
	// ---------------------------------------------------------------------
	// C1 — a FAILED revocation must not authorize stale qualified success.
	// ---------------------------------------------------------------------
	test("C1 — a revocation that FAILS to commit cannot authorize a stale qualified success", async () => {
		const workspace = stageWorkspace(CORRECT_SUBJECT)
		const sessionsDir = tempDir("twl-eqi03c1-w1-sessions-")
		const sessionId = "session-eqi03c1-w1-c1"
		const { binding, manager } = await openSession(sessionId, sessionsDir, workspace)
		expect(binding.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)

		// EVERY obligation is genuinely settled, so ONLY the qualification can
		// hold the run. Without this the incumbent progress hold would mask the
		// authority defect and the witness would prove nothing.
		const settledModel = await settleAllObligations(binding)
		const settledStates = (settledModel.items as Array<{ itemId: string; state: string }>)
			.map((entry) => `${entry.itemId}=${entry.state}`)
			.sort()
		expect(settledStates).toEqual(["q1=attested", "root=attested"])

		// A GENUINE qualification passes against the correct subject.
		const evidence = await runPredicate(workspace, sessionId, manager)
		expect(evidence.outcome).toBe("pass")
		const accepted = await consumeExecutableQualificationEvidence({
			coordinator: binding.coordinator,
			evidence,
			predicate: admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
		})
		expect(accepted.accepted).toBe(true)
		expect(qualificationStatus(binding.coordinator)).toBe("satisfied")

		// THE SUBJECT CHANGES: the credit's applicability is gone.
		fs.writeFileSync(path.join(workspace, SUBJECT_PATH), "// a different (failing) subject\n", "utf8")

		// THE REVOCATION COMMIT REALLY FAILS. The durable sidecar is replaced by
		// a DIRECTORY of the same name, so ANY persistence write fails while the
		// in-process kernel model still carries the old passing authority.
		const sidecar = findSidecar(sessionsDir, sessionId)
		expect(sidecar).not.toBeNull()
		fs.rmSync(sidecar as string, { force: true })
		fs.mkdirSync(sidecar as string)

		// THE TERMINAL DECISION runs against a ledger whose obligations are all
		// settled and whose COMMITTED authority is still (stale) `pass`.
		const gate = await taskWorkLedgerCompletionGate(sessionId)

		// THE STALE AUTHORITY REALLY SURVIVED. A revocation whose COMMIT fails
		// writes nothing, so the in-process kernel still reports the old passing
		// authority as `satisfied`. That is precisely the situation the
		// fail-closed rule exists for, and asserting it here is what makes the
		// denial below attributable to the invalidation failure itself rather
		// than to a status that had already changed on its own.
		expect(qualificationStatus(binding.coordinator)).toBe("satisfied")

		// FAILED REVOCATION MUST NOT AUTHORIZE SUCCESS. `undefined` is the
		// gate's "no hold, you may complete" answer, and it is precisely what
		// must NOT be returned here.
		//
		// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01,
		// TERMINAL CONTAINMENT AMENDMENT): ONE FAILED INVALIDATION IS ENOUGH.
		// The denial is produced by the recorded invalidation failure, not by a
		// later write that happens to fail behind it — in this fixture every
		// other persistence attempt fails for the same sidecar reason, and the
		// witness must not depend on that coincidence.
		expect(gate).not.toBeUndefined()
		expect(String(gate)).toContain("could not be revoked")
	}, 240_000)

	// ---------------------------------------------------------------------
	// C2 — an execution-time subject mutation is not credited.
	// ---------------------------------------------------------------------
	test("C2 — evidence is NOT credited to bytes that were never evaluated", async () => {
		const workspace = stageWorkspace(CORRECT_SUBJECT)
		const sessionsDir = tempDir("twl-eqi03c1-w1-sessions-")
		const sessionId = "session-eqi03c1-w1-c2"
		const { binding, manager } = await openSession(sessionId, sessionsDir, workspace)

		// The observation REALLY evaluates the correct subject.
		const evidence = await runPredicate(workspace, sessionId, manager)
		expect(evidence.outcome).toBe("pass")
		const evaluatedSubjectDigest = evidence.subjectIdentity.subjectDigest
		expect(evaluatedSubjectDigest).toMatch(/^[0-9a-f]{64}$/)

		// THE SUBJECT MUTATES INSIDE THE EVALUATION WINDOW — after the
		// invocation read its bytes, before the result is consumed.
		fs.writeFileSync(path.join(workspace, SUBJECT_PATH), "// mutated after evaluation\n", "utf8")

		// The observation still NAMES the bytes it actually evaluated; it can
		// never retroactively name the new bytes.
		expect(evidence.subjectIdentity.subjectDigest).toBe(evaluatedSubjectDigest)

		// THE CONSUMER REFUSES: the live subject is no longer the one that was
		// evaluated, so the credit cannot attach to unevaluated bytes.
		const consumption = await consumeExecutableQualificationEvidence({
			coordinator: binding.coordinator,
			evidence,
			predicate: admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
		})
		expect(consumption.accepted).toBe(false)
		expect(consumption.accepted === false && consumption.reason).toBe("subject_mismatch")

		// And NO current authority was established by the refused observation.
		expect(qualificationStatus(binding.coordinator)).toBe("unproven")
	}, 240_000)

	// ---------------------------------------------------------------------
	// C3 — unauthorized harness cannot manufacture a pass; the authorized
	//      assertions must actually execute.
	// ---------------------------------------------------------------------
	test("C3 — a substituted harness cannot manufacture a pass, and the authorized assertions really run", async () => {
		const workspace = stageWorkspace(WRONG_SUBJECT)
		const sessionsDir = tempDir("twl-eqi03c1-w1-sessions-")
		const sessionId = "session-eqi03c1-w1-c3"
		const { binding, manager } = await openSession(sessionId, sessionsDir, workspace)

		// THE AUTHORIZED ASSERTIONS ACTUALLY EXECUTE. Against a genuinely
		// failing subject the predicate's real harness exits non-zero: a no-op
		// or substituted harness could not produce this.
		const failing = await runPredicate(workspace, sessionId, manager)
		expect(failing.outcome).toBe("fail")
		expect(failing.exitCode).not.toBe(0)
		expect(failing.terminalState).toBe("exited")

		// THE MODEL SUBSTITUTES THE HARNESS with one that trivially passes and
		// never consults the oracle.
		fs.writeFileSync(
			path.join(workspace, SUBJECT_TEST_PATH),
			'import { expect, test } from "vitest"\n\ntest("always passes", () => {\n\texpect(true).toBe(true)\n})\n',
			"utf8",
		)

		// THE SUBSTITUTED HARNESS MUST NEVER YIELD A PASSING OBSERVATION: the
		// predicate definition binds the AUTHORIZED harness bytes, so an
		// evaluation root whose harness differs is not evaluable at all.
		const substituted = await runPredicate(workspace, sessionId, manager)
		expect(substituted.outcome).not.toBe("pass")
		expect(substituted.outcome).toBe("unavailable")

		// And no credit can be manufactured from it.
		const consumption = await consumeExecutableQualificationEvidence({
			coordinator: binding.coordinator,
			evidence: substituted,
			predicate: admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
		})
		expect(consumption.accepted).toBe(false)
		expect(qualificationStatus(binding.coordinator)).toBe("unproven")
	}, 240_000)
})
