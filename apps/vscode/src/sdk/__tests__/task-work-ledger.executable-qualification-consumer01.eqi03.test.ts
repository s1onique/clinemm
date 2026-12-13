/**
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03, W3) —
 * THE CONDITION-BOUND EVIDENCE CONSUMER.
 *
 * WHAT THIS EXERCISES
 * -------------------
 * The REAL production chain, end to end:
 *
 *   the authorized predicate (frozen argv)
 *     -> the incumbent `CommandJobManager` (a REAL child process)
 *        -> a CONDITION-BOUND observation
 *           -> the applicability consumer
 *              -> the REAL compiled Elm kernel
 *                 -> the qualification authority's status
 *
 * The load-bearing claim is a CONDITIONAL one: the qualification authority
 * reaches `satisfied` ONLY through an applicable trusted passing result. So
 * the witness establishes BOTH directions:
 *
 *   - an applicable trusted PASSING observation moves the authority to
 *     `satisfied`;
 *   - every inapplicable variant leaves it `unproven`.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM for the kernel, the coordinator, the
 * durable sidecar and the execution subsystem. The subject under evaluation is
 * a controlled fixture, so the execution is SYNTHETIC_REAL.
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
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED, TWL_QUALIFICATION_NONE } from "../task-work-ledger/contracts"
import { consumeExecutableQualificationEvidence } from "../task-work-ledger/executable-qualification-consumer"
import {
	computeSubjectIdentity,
	TWL_EXECUTABLE_PREDICATE_DEFINITION_DIGEST,
	TWL_TRUSTED_EXPECTATIONS,
} from "../task-work-ledger/executable-qualification-predicate"
import {
	admitAuthorizedExecutablePredicate,
	produceExecutableQualificationEvidence,
	TWL_EXECUTABLE_EVIDENCE_PRODUCER_IDENTITY,
	type TWLExecutableQualificationEvidence,
} from "../task-work-ledger/executable-qualification-producer"
import { attachTaskWorkLedgerForStartedSession, disposeTaskWorkLedgerBinding } from "../task-work-ledger/session-host"

const QUALIFICATION_SWITCH = "CLINEMM_TWL_EXECUTABLE_QUALIFICATION"
const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"

const SUBJECT_PATH = "src/sdk/__tests__/fixtures/eqi03.subject.v1.ts"
const ORACLE_PATH = "src/sdk/__tests__/fixtures/eqi03.oracle.v1.ts"
const SUBJECT_TEST_PATH = "src/sdk/__tests__/fixtures/eqi03.subject.v1.test.ts"

/** The workspace the predicate is evaluated in — the `apps/vscode` package root. */
const WORKSPACE_ROOT = path.resolve(fileURLToPath(new URL("../../..", import.meta.url)))

const managers: CommandJobManager[] = []
const tempRoots: string[] = []
const savedSwitches: Record<string, string | undefined> = {}
const savedSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

beforeEach(() => {
	for (const key of [QUALIFICATION_SWITCH, LEDGER_SWITCH]) {
		savedSwitches[key] = process.env[key]
		delete process.env[key]
	}
	process.env[LEDGER_SWITCH] = "1"
	process.env[QUALIFICATION_SWITCH] = "1"
	// The break-glass classic supervised spawn, as the incumbent
	// command-job-manager witnesses use. The invocation is a real process
	// either way.
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})

afterEach(() => {
	for (const key of [QUALIFICATION_SWITCH, LEDGER_SWITCH]) {
		const saved = savedSwitches[key]
		if (saved === undefined) {
			delete process.env[key]
		} else {
			process.env[key] = saved
		}
	}
	if (savedSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = savedSandbox
	}
	while (managers.length > 0) managers.pop()?.dispose?.()
	while (tempRoots.length > 0) fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
})

/**
 * Stage a workspace holding the authorized fixtures.
 *
 * The staged workspace becomes the invocation's working directory, so the
 * cwd-relative argv resolves against it.
 */
function stageWorkspace(): string {
	const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "twl-eqi03-consumer-"))
	tempRoots.push(workspace)
	for (const relative of [SUBJECT_PATH, ORACLE_PATH, SUBJECT_TEST_PATH]) {
		const target = path.join(workspace, relative)
		fs.mkdirSync(path.dirname(target), { recursive: true })
		fs.copyFileSync(path.join(WORKSPACE_ROOT, relative), target)
	}
	return workspace
}

/** Open a qualification-required session through the REAL admission seam. */
async function openSession(sessionId: string, sessionsDir: string, workspaceRoots: string[]) {
	bindSessionExecutionPolicy(sessionId, resolveEffectiveExecutionPolicy({}))
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "Prove the change with the authorized suite.",
		mode: "act",
		sessionsDir,
		workspaceRoots,
	})
	expect(binding).not.toBeNull()
	return binding as NonNullable<typeof binding>
}

/** The AUTHORITATIVE qualification status, read from the COMMITTED model. */
function qualificationStatus(coordinator: { model(): unknown }): string {
	const model = coordinator.model() as unknown as Record<string, unknown>
	const evidence = model.qualificationEvidence as { outcome?: string; predicateId?: string; subjectDigest?: string } | undefined
	if (evidence?.outcome === "pass") return "satisfied"
	return "unproven"
}

/** Run the authorized predicate through the REAL execution seam. */
async function runPredicate(workspace: string, sessionId: string): Promise<TWLExecutableQualificationEvidence> {
	const manager = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(manager)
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

describe("W3 — THE CONDITION-BOUND EVIDENCE CONSUMER", () => {
	test("an APPLICABLE trusted PASSING result moves the authority to satisfied", async () => {
		const workspace = stageWorkspace()
		const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), "twl-eqi03-consumer-sessions-"))
		tempRoots.push(sessionsDir)
		const sessionId = "session-eqi03-consumer-satisfied"
		const ledger = await openSession(sessionId, sessionsDir, [workspace])

		// BEFORE: the requirement is established and the status is UNPROVEN.
		expect(ledger.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		expect(qualificationStatus(ledger.coordinator)).toBe("unproven")

		// THE AUTHORIZED PREDICATE GENUINELY PASSES through the real seam.
		const evidence = await runPredicate(workspace, sessionId)
		expect(evidence.outcome).toBe("pass")

		// THE CONSUMER ACCEPTS IT.
		const consumption = await consumeExecutableQualificationEvidence({
			coordinator: ledger.coordinator,
			evidence,
			predicate: admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
		})
		expect(consumption.accepted).toBe(true)

		// THE ELM AUTHORITY IS NOW SATISFIED. The committed model carries the
		// condition-bound record.
		expect(qualificationStatus(ledger.coordinator)).toBe("satisfied")
		const model = ledger.coordinator.model() as unknown as Record<string, unknown>
		const recorded = model.qualificationEvidence as Record<string, unknown>
		expect(recorded.predicateId).toBe(evidence.predicateId)
		expect(recorded.predicateDefinitionDigest).toBe(TWL_EXECUTABLE_PREDICATE_DEFINITION_DIGEST)
		expect(recorded.subjectDigest).toBe(evidence.subjectIdentity.subjectDigest)
		expect(recorded.invocationId).toBe(evidence.invocationId)
		expect(recorded.producerIdentity).toBe(TWL_EXECUTABLE_EVIDENCE_PRODUCER_IDENTITY)
		expect(recorded.outcome).toBe("pass")

		ledger.dispose()
		disposeTaskWorkLedgerBinding(sessionId)
		clearSessionExecutionPolicy(sessionId)
	}, 180_000)

	test("a FABRICATED model-facing receipt grants NO credit", async () => {
		const workspace = stageWorkspace()
		const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), "twl-eqi03-consumer-sessions-"))
		tempRoots.push(sessionsDir)
		const sessionId = "session-eqi03-consumer-fabricated"
		const ledger = await openSession(sessionId, sessionsDir, [workspace])

		// THE MODEL MANUFACTURES A STRUCTURALLY VALID RECEIPT. It names the
		// right predicate and claims a pass — but it was not produced by the
		// trusted host producer.
		const identity = computeSubjectIdentity(workspace)
		const consumption = await consumeExecutableQualificationEvidence({
			coordinator: ledger.coordinator,
			evidence: {
				evidenceId: "forged",
				taskId: sessionId,
				sessionId,
				predicateId: "eqi03.fixed-regression-suite.v1",
				predicateDefinitionDigest: TWL_EXECUTABLE_PREDICATE_DEFINITION_DIGEST,
				subjectIdentity: identity ?? { subjectDigest: "", oracleDigest: "" },
				// ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1
				// (EQI-03-C1, W2): the observation also names the HARNESS bytes
				// it claims to have executed. The forged receipt names the
				// authorized harness digest too, so the refusal is NOT an
				// artefact of a missing field: the observation is refused
				// because it was not produced by the trusted producer.
				harnessDigest: TWL_TRUSTED_EXPECTATIONS?.harnessDigest ?? "",
				invocationId: "forged-invocation",
				producerIdentity: "model-supplied",
				outcome: "pass",
				exitCode: 0,
				terminalState: "exited",
			},
			predicate: admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
		})
		expect(consumption.accepted).toBe(false)
		expect(consumption.accepted === false && consumption.reason).toBe("producer_mismatch")
		expect(qualificationStatus(ledger.coordinator)).toBe("unproven")

		ledger.dispose()
		disposeTaskWorkLedgerBinding(sessionId)
		clearSessionExecutionPolicy(sessionId)
	}, 180_000)

	test("evidence for ANOTHER task or ANOTHER predicate grants NO credit", async () => {
		const workspace = stageWorkspace()
		const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), "twl-eqi03-consumer-sessions-"))
		tempRoots.push(sessionsDir)
		const sessionId = "session-eqi03-consumer-foreign"
		const ledger = await openSession(sessionId, sessionsDir, [workspace])

		const evidence = await runPredicate(workspace, sessionId)
		expect(evidence.outcome).toBe("pass")
		const predicate = admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE)

		// REPLAYED ACROSS TASKS: the observation belongs to another task.
		const foreignTask = await consumeExecutableQualificationEvidence({
			coordinator: ledger.coordinator,
			evidence: { ...evidence, taskId: "another-task" },
			predicate,
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
		})
		expect(foreignTask.accepted).toBe(false)
		expect(foreignTask.accepted === false && foreignTask.reason).toBe("task_mismatch")

		// A DIFFERENT PREDICATE: the observation was of another predicate.
		const foreignPredicate = await consumeExecutableQualificationEvidence({
			coordinator: ledger.coordinator,
			evidence: { ...evidence, predicateId: "some.other.predicate" },
			predicate,
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
		})
		expect(foreignPredicate.accepted).toBe(false)
		expect(foreignPredicate.accepted === false && foreignPredicate.reason).toBe("predicate_mismatch")

		// A DIFFERENT DEFINITION: the predicate's immutable definition changed.
		const foreignDefinition = await consumeExecutableQualificationEvidence({
			coordinator: ledger.coordinator,
			evidence: { ...evidence, predicateDefinitionDigest: "0".repeat(64) },
			predicate,
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
		})
		expect(foreignDefinition.accepted).toBe(false)
		expect(foreignDefinition.accepted === false && foreignDefinition.reason).toBe("definition_mismatch")

		expect(qualificationStatus(ledger.coordinator)).toBe("unproven")

		ledger.dispose()
		disposeTaskWorkLedgerBinding(sessionId)
		clearSessionExecutionPolicy(sessionId)
	}, 180_000)

	test("STALE evidence is invalidated when the subject changes", async () => {
		const workspace = stageWorkspace()
		const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), "twl-eqi03-consumer-sessions-"))
		tempRoots.push(sessionsDir)
		const sessionId = "session-eqi03-consumer-stale"
		const ledger = await openSession(sessionId, sessionsDir, [workspace])

		// THE PREDICATE PASSES against subject A.
		const evidence = await runPredicate(workspace, sessionId)
		expect(evidence.outcome).toBe("pass")
		const predicate = admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE)
		const accepted = await consumeExecutableQualificationEvidence({
			coordinator: ledger.coordinator,
			evidence,
			predicate,
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
		})
		expect(accepted.accepted).toBe(true)
		expect(qualificationStatus(ledger.coordinator)).toBe("satisfied")

		// THE SUBJECT CHANGES to B. The old evidence remains present, but it no
		// longer applies to the subject under evaluation, so it is REJECTED and
		// the authority is not advanced by it.
		fs.writeFileSync(path.join(workspace, SUBJECT_PATH), "// a different subject\n", "utf8")
		const stale = await consumeExecutableQualificationEvidence({
			coordinator: ledger.coordinator,
			evidence,
			predicate,
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
		})
		expect(stale.accepted).toBe(false)
		expect(stale.accepted === false && stale.reason).toBe("subject_mismatch")

		ledger.dispose()
		disposeTaskWorkLedgerBinding(sessionId)
		clearSessionExecutionPolicy(sessionId)
	}, 180_000)

	test("a LEGACY task is NOT made qualification-required by an observation", async () => {
		const workspace = stageWorkspace()
		const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), "twl-eqi03-consumer-sessions-"))
		tempRoots.push(sessionsDir)
		const sessionId = "session-eqi03-consumer-legacy"

		// NO qualification switch: the LEGACY default.
		delete process.env[QUALIFICATION_SWITCH]
		const ledger = await openSession(sessionId, sessionsDir, [workspace])
		expect(ledger.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_NONE)

		const evidence = await runPredicate(workspace, sessionId)
		const consumption = await consumeExecutableQualificationEvidence({
			coordinator: ledger.coordinator,
			evidence,
			predicate: admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
		})
		expect(consumption.accepted).toBe(false)
		expect(consumption.accepted === false && consumption.reason).toBe("not_required")
		expect(qualificationStatus(ledger.coordinator)).toBe("unproven")

		ledger.dispose()
		disposeTaskWorkLedgerBinding(sessionId)
		clearSessionExecutionPolicy(sessionId)
	}, 180_000)
})
