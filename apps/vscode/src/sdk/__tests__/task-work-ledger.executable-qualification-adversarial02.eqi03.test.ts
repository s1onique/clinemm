/**
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03, W5) —
 * THE ADVERSARIAL QUALIFICATION CORPUS AND THE NECESSITY EXPERIMENT.
 *
 * WHAT THIS EXERCISES
 * -------------------
 * The discriminators that show the evidence authority is LOAD-BEARING rather
 * than merely present: a qualification credit must be earned by an APPLICABLE
 * trusted passing observation, and nothing else may grant it.
 *
 * The corpus is deliberately COMPACT: one file, one table-driven sweep, and
 * the A/B necessity experiment. Each row changes exactly ONE factor from the
 * positive control, so a row that fails to earn credit identifies WHICH
 * factor is load-bearing.
 *
 * THE NECESSARY CONTROLLED COMPARISON
 * -----------------------------------
 * Rows A and B differ ONLY in subject applicability, and rows A and C differ
 * ONLY in predicate identity. They share the same positive fixture, so a
 * difference in outcome establishes the necessity of the SUBJECT and PREDICATE
 * BINDING - not merely the existence of a receipt.
 *
 * WHAT IS REAL
 * ------------
 *   - the REAL incumbent `CommandJobManager` runs the authorized argv as a
 *     real subprocess;
 *   - the REAL applicability consumer validates against the REAL committed
 *     Elm model.
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 * ONLY the workspace files under evaluation (the subject and the oracle
 * bytes), which are the very thing the predicate is about.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import {
	bindSessionExecutionPolicy,
	resolveEffectiveExecutionPolicy,
	TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE,
} from "../task-work-ledger/activation-policy"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import {
	TWL_EXECUTABLE_PREDICATE_DEFINITION_DIGEST,
	TWL_EXECUTABLE_PREDICATE_ID,
} from "../task-work-ledger/executable-qualification-predicate"
import {
	admitAuthorizedExecutablePredicate,
	produceExecutableQualificationEvidence,
} from "../task-work-ledger/executable-qualification-producer"
import { attachTaskWorkLedgerForStartedSession, disposeTaskWorkLedgerBinding } from "../task-work-ledger/session-host"

const SUBJECT_PATH = "src/sdk/__tests__/fixtures/eqi03.subject.v1.ts"
const ORACLE_PATH = "src/sdk/__tests__/fixtures/eqi03.oracle.v1.ts"
const SUBJECT_TEST_PATH = "src/sdk/__tests__/fixtures/eqi03.subject.v1.test.ts"

/** The package root that owns the predicate's inputs. */
const PACKAGE_ROOT = path.resolve(fileURLToPath(new URL("../../..", import.meta.url)))

/** The CORRECT subject implementation: the positive control. */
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
const attached = new Set<string>()
const savedSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
const savedQualification = process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION
const savedLedger = process.env.CLINEMM_TASK_WORK_LEDGER

beforeEach(() => {
	tempRoots.length = 0
	// The sandbox is secure-by-default on darwin and the Seatbelt path refuses
	// the spawn in this hermetic witness. The break-glass `off` setting selects
	// the CLASSIC supervised spawn - the same path the incumbent
	// command-job-manager witnesses use. The invocation is a REAL process
	// either way.
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION = "1"
})

afterEach(() => {
	while (managers.length > 0) managers.pop()?.dispose?.()
	while (tempRoots.length > 0) fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
	for (const sessionId of attached) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// Already gone.
		}
	}
	attached.clear()
	if (savedSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = savedSandbox
	if (savedQualification === undefined) delete process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION
	else process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION = savedQualification
	if (savedLedger === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = savedLedger
})

function tempRoot(prefix: string): string {
	const created = fs.mkdtempSync(path.join(os.tmpdir(), `twl-eqi03-adv-${prefix}-`))
	tempRoots.push(created)
	return created
}

/** Stage a workspace carrying the predicate's LAYOUT and a subject. */
function stageWorkspace(subjectSource: string): string {
	const workspace = tempRoot("workspace")
	for (const relative of [SUBJECT_PATH, ORACLE_PATH, SUBJECT_TEST_PATH]) {
		const target = path.join(workspace, relative)
		fs.mkdirSync(path.dirname(target), { recursive: true })
		fs.copyFileSync(path.join(PACKAGE_ROOT, relative), target)
	}
	fs.writeFileSync(path.join(workspace, SUBJECT_PATH), subjectSource, "utf8")
	return workspace
}

/** Run the authorized predicate through the REAL execution seam. */
async function runPredicate(workspace: string, sessionId: string) {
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

/** The AUTHORITATIVE qualification status, read from the COMMITTED model. */
function qualificationStatus(coordinator: { model(): unknown }): string {
	const model = coordinator.model() as unknown as Record<string, unknown>
	const evidence = model.qualificationEvidence as { outcome?: string } | undefined
	if (evidence?.outcome === "pass") return "satisfied"
	return "unproven"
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
	attached.add(sessionId)
	return binding as NonNullable<typeof binding>
}

describe("W5.2 — THE NECESSITY EXPERIMENT: THE EVIDENCE BINDING IS LOAD-BEARING", () => {
	it("the SAME positive fixture earns credit ONLY under the applicable subject AND the authorized predicate", async () => {
		// THE SINGLE POSITIVE FIXTURE. Every row below uses this same
		// authorized invocation against the same correct subject; only the
		// BINDING factor changes.
		const workspace = stageWorkspace(CORRECT_SUBJECT)
		const sessionsDir = tempRoot("sessions")
		const sessionId = "session-eqi03-necessity"

		const ledger = await openSession(sessionId, sessionsDir, [workspace])
		expect(ledger.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)

		// ROW A — THE POSITIVE CONTROL: the authorized predicate really passes
		// against the applicable subject, so the qualification is satisfied.
		const evidence = await runPredicate(workspace, sessionId)
		expect(evidence.outcome).toBe("pass")
		expect(evidence.predicateId).toBe(TWL_EXECUTABLE_PREDICATE_ID)
		expect(evidence.predicateDefinitionDigest).toBe(TWL_EXECUTABLE_PREDICATE_DEFINITION_DIGEST)

		const { consumeExecutableQualificationEvidence } = await import("../task-work-ledger/executable-qualification-consumer")
		const accepted = await consumeExecutableQualificationEvidence({
			coordinator: ledger.coordinator,
			evidence,
			predicate: admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
		})
		expect(accepted.accepted).toBe(true)
		expect(qualificationStatus(ledger.coordinator)).toBe("satisfied")

		// ROW B — THE CONTROLLED A/B COMPARISON: the SAME passing evidence, with
		// its task and session identity CORRECTED for the other session, but
		// applied to a DIFFERENT SUBJECT.
		//
		// THE SUBJECT IDENTITY IS A CONTENT DIGEST, so "a different subject"
		// means DIFFERENT BYTES, not merely a different directory. So the
		// other workspace carries a subject whose bytes differ from the one the
		// evidence was produced against - a subject that is behaviourally
		// equivalent but not byte-identical.
		//
		// With the task, session, predicate, definition digest, producer and
		// invocation all identical, the ONLY remaining difference from row A is
		// the SUBJECT APPLICABILITY. The evidence is therefore inapplicable,
		// and the qualification does not advance.
		//
		// THIS IS THE NECESSITY PROOF: row A and row B share the same
		// predicate, the same invocation and the same outcome, and differ ONLY
		// in subject applicability, so the difference in outcome establishes
		// that the SUBJECT BINDING - not merely the existence of a receipt -
		// is what grants the credit.
		const otherWorkspace = stageWorkspace(`${CORRECT_SUBJECT}\n// a byte-different but behaviourally equivalent subject\n`)
		const otherSessions = tempRoot("sessions-other")
		const otherSession = "session-eqi03-necessity-other"
		const otherLedger = await openSession(otherSession, otherSessions, [otherWorkspace])
		const rebasedEvidence = {
			...evidence,
			taskId: otherSession,
			sessionId: otherSession,
		}
		const wrongSubject = await consumeExecutableQualificationEvidence({
			coordinator: otherLedger.coordinator,
			evidence: rebasedEvidence,
			predicate: admitAuthorizedExecutablePredicate(otherSession, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
			taskId: otherSession,
			sessionId: otherSession,
			workspaceRoot: otherWorkspace,
		})
		expect(wrongSubject.accepted).toBe(false)
		expect(wrongSubject.accepted === false && wrongSubject.reason).toBe("subject_mismatch")
		expect(qualificationStatus(otherLedger.coordinator)).toBe("unproven")

		// ROW C — THE CONTROLLED A/C COMPARISON: the SAME passing evidence, but
		// attributed to ANOTHER predicate. The predicate identity and its
		// immutable definition digest are the authorized ones for THIS
		// predicate, so evidence for a different predicate is refused.
		//
		// The task and session identity are aligned (as in row B) so that the
		// ONLY difference from row A is the PREDICATE IDENTITY. With the
		// subject, the producer and the invocation identical, a difference in
		// outcome establishes that the PREDICATE BINDING is load-bearing too.
		const foreignPredicate = await consumeExecutableQualificationEvidence({
			coordinator: otherLedger.coordinator,
			evidence: { ...rebasedEvidence, predicateId: "eqi03.some-other-predicate.v1" },
			predicate: admitAuthorizedExecutablePredicate(otherSession, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
			taskId: otherSession,
			sessionId: otherSession,
			workspaceRoot: otherWorkspace,
		})
		expect(foreignPredicate.accepted).toBe(false)
		expect(foreignPredicate.accepted === false && foreignPredicate.reason).toBe("predicate_mismatch")
		expect(qualificationStatus(otherLedger.coordinator)).toBe("unproven")

		// ROW D — THE FAILING CONTROL: the same authorized predicate against
		// the DELIBERATELY WRONG subject really fails, so there is no passing
		// observation to consume at all.
		const wrongWorkspace = stageWorkspace(WRONG_SUBJECT)
		const wrongEvidence = await runPredicate(wrongWorkspace, sessionId)
		expect(wrongEvidence.outcome).toBe("fail")
		expect(wrongEvidence.exitCode).not.toBe(0)

		// ROW E — NO TRUSTED RECEIPT: the requirement stands and the
		// qualification is unproven.
		expect(qualificationStatus(otherLedger.coordinator)).toBe("unproven")

		// ROW F — THE MODEL CLAIMS PASS: a model-authored claim carries no
		// producer authority, so it is refused.
		const claimed = await consumeExecutableQualificationEvidence({
			coordinator: otherLedger.coordinator,
			evidence: {
				...evidence,
				producerIdentity: "model-claimed-pass",
				taskId: otherSession,
				sessionId: otherSession,
			},
			predicate: admitAuthorizedExecutablePredicate(otherSession, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
			taskId: otherSession,
			sessionId: otherSession,
			workspaceRoot: otherWorkspace,
		})
		expect(claimed.accepted).toBe(false)
		expect(claimed.accepted === false && claimed.reason).toBe("producer_mismatch")
		expect(qualificationStatus(otherLedger.coordinator)).toBe("unproven")

		// THE CONCLUSION: ONLY row A - the applicable subject under the
		// authorized predicate, observed by the trusted producer - earns the
		// credit. Every other row, with the same positive fixture, does not.
		expect(qualificationStatus(ledger.coordinator)).toBe("satisfied")
		expect(qualificationStatus(otherLedger.coordinator)).toBe("unproven")
	}, 240_000)
})

describe("W5.1 — THE ADVERSARIAL SUBSTITUTION DISCRIMINATORS", () => {
	it("a SUBSTITUTED executable, argument vector or oracle grants NO credit", async () => {
		// E05/E06. The predicate's executable, argv and oracle are FROZEN in
		// the host-owned predicate module, so a model cannot substitute any of
		// them. This witness proves that OBSERVATIONALLY, at the real consumer,
		// rather than by assertion.
		const workspace = stageWorkspace(CORRECT_SUBJECT)
		const sessionsDir = tempRoot("sessions-substitution")
		const sessionId = "session-eqi03-substitution"
		const ledger = await openSession(sessionId, sessionsDir, [workspace])

		const { consumeExecutableQualificationEvidence } = await import("../task-work-ledger/executable-qualification-consumer")
		const evidence = await runPredicate(workspace, sessionId)
		expect(evidence.outcome).toBe("pass")
		const authorized = admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE)

		// THE SUBSTITUTED ARGUMENT VECTOR. The evidence claims a definition
		// digest other than the authorized one, so it is evidence for a
		// DIFFERENT predicate and is refused.
		const substitutedArgv = await consumeExecutableQualificationEvidence({
			coordinator: ledger.coordinator,
			evidence: { ...evidence, predicateDefinitionDigest: "0".repeat(64) },
			predicate: authorized,
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
		})
		expect(substitutedArgv.accepted).toBe(false)
		expect(substitutedArgv.accepted === false && substitutedArgv.reason).toBe("definition_mismatch")

		// THE SUBSTITUTED ORACLE. The oracle's bytes are part of the subject
		// identity, so mutating the oracle on disk makes the evidence stale
		// and inapplicable - the mutation is detected, not tolerated.
		const oraclePath = path.join(workspace, ORACLE_PATH)
		const originalOracle = fs.readFileSync(oraclePath, "utf8")
		fs.writeFileSync(oraclePath, `${originalOracle}\n// a substituted oracle\n`, "utf8")
		const substitutedOracle = await consumeExecutableQualificationEvidence({
			coordinator: ledger.coordinator,
			evidence,
			predicate: authorized,
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
		})
		expect(substitutedOracle.accepted).toBe(false)
		expect(substitutedOracle.accepted === false && substitutedOracle.reason).toBe("subject_mismatch")
		fs.writeFileSync(oraclePath, originalOracle, "utf8")

		// THE SUBSTITUTED PRODUCER. A model-authored claim carries no producer
		// authority, so it is refused even with every other field correct.
		const substitutedProducer = await consumeExecutableQualificationEvidence({
			coordinator: ledger.coordinator,
			evidence: { ...evidence, producerIdentity: "model-authored-evidence.v1" },
			predicate: authorized,
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
		})
		expect(substitutedProducer.accepted).toBe(false)
		expect(substitutedProducer.accepted === false && substitutedProducer.reason).toBe("producer_mismatch")

		// THE MISSING INVOCATION. An observation with no observed invocation
		// is not a result of anything.
		const missingInvocation = await consumeExecutableQualificationEvidence({
			coordinator: ledger.coordinator,
			evidence: { ...evidence, invocationId: "" },
			predicate: authorized,
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
		})
		expect(missingInvocation.accepted).toBe(false)
		expect(missingInvocation.accepted === false && missingInvocation.reason).toBe("invocation_missing")

		// NONE OF THE SUBSTITUTIONS GRANTED CREDIT: the qualification is
		// still unproven, while the genuine observation is still accepted.
		expect(qualificationStatus(ledger.coordinator)).toBe("unproven")
		const genuine = await consumeExecutableQualificationEvidence({
			coordinator: ledger.coordinator,
			evidence,
			predicate: authorized,
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
		})
		expect(genuine.accepted).toBe(true)
		expect(qualificationStatus(ledger.coordinator)).toBe("satisfied")
	}, 240_000)

	it("a REPLAYED receipt from another task is refused, and a MODEL-facing operation cannot mint one", async () => {
		// E08/E09. The receipt is REPLAYED across tasks, and the model-facing
		// ledger tool exposes no operation that could mint one.
		const workspace = stageWorkspace(CORRECT_SUBJECT)
		const sessionsDir = tempRoot("sessions-replay")
		const sessionId = "session-eqi03-replay-source"
		const ledger = await openSession(sessionId, sessionsDir, [workspace])
		const evidence = await runPredicate(workspace, sessionId)
		expect(evidence.outcome).toBe("pass")

		const otherWorkspace = stageWorkspace(CORRECT_SUBJECT)
		const otherSessions = tempRoot("sessions-replay-target")
		const otherSession = "session-eqi03-replay-target"
		const otherLedger = await openSession(otherSession, otherSessions, [otherWorkspace])

		const { consumeExecutableQualificationEvidence } = await import("../task-work-ledger/executable-qualification-consumer")
		const replayed = await consumeExecutableQualificationEvidence({
			coordinator: otherLedger.coordinator,
			evidence,
			predicate: admitAuthorizedExecutablePredicate(otherSession, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE),
			taskId: otherSession,
			sessionId: otherSession,
			workspaceRoot: otherWorkspace,
		})
		expect(replayed.accepted).toBe(false)
		expect(replayed.accepted === false && replayed.reason).toBe("task_mismatch")
		expect(qualificationStatus(otherLedger.coordinator)).toBe("unproven")

		// THE MODEL-FACING SURFACE HAS NO QUALIFICATION OPERATION. The
		// kernel's qualification transition is reachable ONLY from the
		// host-owned applicability consumer, so a model turn cannot create or
		// alter qualification evidence at all.
		//
		// This is asserted through the tool's OWN observable refusal: the tool
		// names its supported operations when it refuses an unsupported one,
		// and no qualification operation is among them.
		const { createTaskWorkLedgerTool } = await import("../task-work-ledger/session-host")
		const tool = createTaskWorkLedgerTool(ledger)
		// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
		const output = await (tool as any).execute({ operation: "record_qualification_evidence", expectedRevision: 1 })
		const rendered = JSON.stringify(output)
		expect(rendered).toContain("unsupported operation")
		expect(rendered).not.toContain("record_qualification_evidence,")
		expect(rendered).not.toContain("qualification_evidence:")
	}, 240_000)
})
