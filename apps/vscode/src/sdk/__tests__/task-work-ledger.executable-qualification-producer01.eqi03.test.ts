/**
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03, W2) —
 * THE TRUSTED EXECUTABLE PRODUCER.
 *
 * WHAT THIS EXERCISES
 * -------------------
 * The REAL production execution seam, end to end:
 *
 *   the authorized predicate (frozen argv)
 *     -> the incumbent `CommandJobManager` (a REAL child process)
 *        -> the manager's OWN terminal job record
 *           -> a CONDITION-BOUND observation
 *
 * The observation must distinguish the two controls the ACT requires:
 *
 *   - the CORRECT implementation produces a PASSING observation;
 *   - the DELIBERATELY INCORRECT implementation produces a FAILING observation.
 *
 * Both run through the SAME authorized oracle and the SAME authorized argv. The
 * observation comes from the production execution seam, not from a synthetic
 * receipt inserted into a consumer.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL — an actual subprocess running against
 * controlled fixture inputs. It is NOT live provider qualification, and it is
 * not claimed to be.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE } from "../task-work-ledger/activation-policy"
import {
	computeSubjectIdentity,
	TWL_EXECUTABLE_PREDICATE_DEFINITION_DIGEST,
	TWL_EXECUTABLE_PREDICATE_ID,
} from "../task-work-ledger/executable-qualification-predicate"
import {
	admitAuthorizedExecutablePredicate,
	produceExecutableQualificationEvidence,
	TWL_EXECUTABLE_EVIDENCE_PRODUCER_IDENTITY,
} from "../task-work-ledger/executable-qualification-producer"

const SUBJECT_PATH = "src/sdk/__tests__/fixtures/eqi03.subject.v1.ts"
const ORACLE_PATH = "src/sdk/__tests__/fixtures/eqi03.oracle.v1.ts"
const SUBJECT_TEST_PATH = "src/sdk/__tests__/fixtures/eqi03.subject.v1.test.ts"

/**
 * The workspace the predicate is evaluated in.
 *
 * The predicate's subject, oracle and argv are all relative to the
 * `apps/vscode` package root, which is the invocation's working directory —
 * so the workspace under evaluation IS that package root. It is resolved from
 * this file's own location rather than hardcoded.
 */
const WORKSPACE_ROOT = path.resolve(fileURLToPath(new URL("../../..", import.meta.url)))

const managers: CommandJobManager[] = []
const tempRoots: string[] = []
const savedSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

/**
 * The CORRECT subject implementation.
 *
 * It exports BOTH names the authorized fixture test imports, so the module
 * shape is stable across the positive and negative controls — only the
 * BEHAVIOUR differs.
 */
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

/**
 * The DELIBERATELY WRONG subject: it counts EVERY file, so it disagrees with
 * the oracle on any directory that contains a non-qualified file.
 *
 * The `subject` export is the wrong implementation; the
 * `deliberatelyWrongSubject` export stays wrong too, so the fixture test's
 * own negative-control case still fails. The authorized test therefore FAILS
 * against this subject — which is exactly the observation the ACT requires
 * for the negative control.
 */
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

beforeEach(() => {
	tempRoots.length = 0
	// ACT-CLINEMM-SEATBELT-DEFAULT-ON01: the sandbox is secure-by-default on
	// darwin, and the Seatbelt path refused the spawn in this hermetic
	// witness. The break-glass `off` setting selects the CLASSIC supervised
	// spawn — the same path the incumbent command-job-manager witnesses use.
	// The invocation is a REAL process either way; the sandbox setting only
	// decides WHICH supervision applies.
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})

afterEach(() => {
	while (managers.length > 0) managers.pop()?.dispose?.()
	while (tempRoots.length > 0) fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
	if (savedSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = savedSandbox
	}
})

/**
 * Stage a workspace for the predicate.
 *
 * `subjectSource` of `null` means "use the repository's own subject file
 * verbatim" — which is the POSITIVE control: the real, correct implementation.
 * A source string OVERWRITES the subject file — which is how the NEGATIVE
 * control is produced: the SAME authorized oracle, the SAME authorized argv,
 * a DIFFERENT subject.
 *
 * The scratch workspace becomes the invocation's working directory, so the
 * cwd-relative argv resolves against it.
 */
function stageWorkspace(subjectSource: string | null): string {
	const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "twl-eqi03-producer-"))
	tempRoots.push(workspace)
	for (const relative of [SUBJECT_PATH, ORACLE_PATH, SUBJECT_TEST_PATH]) {
		const target = path.join(workspace, relative)
		fs.mkdirSync(path.dirname(target), { recursive: true })
		fs.copyFileSync(path.join(WORKSPACE_ROOT, relative), target)
	}
	if (subjectSource !== null) {
		fs.writeFileSync(path.join(workspace, SUBJECT_PATH), subjectSource, "utf8")
	}
	return workspace
}

/**
 * Run the authorized predicate against a staged workspace through the REAL
 * execution seam.
 */
async function evaluate(workspace: string, sessionId: string) {
	const manager = new CommandJobManager({
		// The break-glass sandbox setting keeps the witness hermetic: the
		// invocation is a real process either way.
		maxExecutionDeadlineMs: 120_000,
		maxWaitBudgetMs: 120_000,
	})
	managers.push(manager)
	const predicate = admitAuthorizedExecutablePredicate(sessionId, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE)
	return await produceExecutableQualificationEvidence({
		taskId: sessionId,
		sessionId,
		workspaceRoot: workspace,
		manager,
		predicate,
		executionDeadlineMs: 120_000,
		waitBudgetMs: 120_000,
	})
}

describe("W2 — THE TRUSTED EXECUTABLE PRODUCER", () => {
	test("the CORRECT implementation produces a PASSING, condition-bound observation", async () => {
		// THE POSITIVE CONTROL: the repository's OWN subject file, verbatim.
		const workspace = stageWorkspace(null)
		const sessionId = "session-eqi03-producer-pass"
		const evidence = await evaluate(workspace, sessionId)

		// THE HOST-OBSERVED RESULT IS A PASS.
		expect(evidence.outcome).toBe("pass")
		expect(evidence.exitCode).toBe(0)
		expect(evidence.terminalState).toBe("exited")

		// THE OBSERVATION IS BOUND TO THE SUBJECT, THE PREDICATE, THE
		// INVOCATION, THE PRODUCER, THE TASK AND THE SESSION.
		expect(evidence.predicateId).toBe(TWL_EXECUTABLE_PREDICATE_ID)
		expect(evidence.predicateDefinitionDigest).toBe(TWL_EXECUTABLE_PREDICATE_DEFINITION_DIGEST)
		expect(evidence.producerIdentity).toBe(TWL_EXECUTABLE_EVIDENCE_PRODUCER_IDENTITY)
		expect(evidence.taskId).toBe(sessionId)
		expect(evidence.sessionId).toBe(sessionId)
		expect(evidence.invocationId).not.toBe("")
		expect(evidence.subjectIdentity.subjectDigest).toMatch(/^[0-9a-f]{64}$/)
		expect(evidence.subjectIdentity.oracleDigest).toMatch(/^[0-9a-f]{64}$/)

		// THE SUBJECT IDENTITY IS THE STAGED SUBJECT'S ACTUAL BYTES — computed
		// by the host itself. For the positive control the staged subject IS
		// the repository's own subject file, so the digests agree by
		// construction; what matters is that the host computed them from the
		// bytes rather than accepting a reported value.
		const staged = computeSubjectIdentity(workspace)
		expect(staged?.subjectDigest).toBe(evidence.subjectIdentity.subjectDigest)
		expect(staged?.oracleDigest).toBe(evidence.subjectIdentity.oracleDigest)
		expect(evidence.subjectIdentity.subjectDigest).toBe(computeSubjectIdentity(WORKSPACE_ROOT)?.subjectDigest)
	}, 180_000)

	test("the DELIBERATELY INCORRECT implementation produces a FAILING observation", async () => {
		// THE NEGATIVE CONTROL: the SAME authorized oracle and the SAME
		// authorized argv, against a deliberately wrong implementation.
		const workspace = stageWorkspace(WRONG_SUBJECT)
		const sessionId = "session-eqi03-producer-fail"
		const evidence = await evaluate(workspace, sessionId)

		// THE OBSERVED RESULT IS A FAILURE — the oracle genuinely discriminates.
		//
		// The process itself still TERMINATED normally (state "exited"); what
		// differs is its EXIT STATUS, which is the host-observed outcome the
		// producer derives the verdict from. So the discriminator is the
		// non-zero exit code, not the terminal state.
		expect(evidence.outcome).toBe("fail")
		expect(evidence.exitCode).not.toBe(0)
		expect(evidence.terminalState).toBe("exited")

		// AND IT IS STILL A CONDITION-BOUND OBSERVATION: it names the subject
		// that failed, the predicate, the invocation and the producer.
		expect(evidence.predicateId).toBe(TWL_EXECUTABLE_PREDICATE_ID)
		expect(evidence.invocationId).not.toBe("")
		expect(evidence.subjectIdentity.subjectDigest).toMatch(/^[0-9a-f]{64}$/)
	}, 180_000)

	test("an UNREADABLE subject produces an UNAVAILABLE observation, never a pass", async () => {
		// The predicate CANNOT be evaluated, so the honest answer is
		// `unavailable` — never a pass and never a fail.
		const workspace = stageWorkspace(CORRECT_SUBJECT)
		fs.rmSync(path.join(workspace, SUBJECT_PATH))
		const sessionId = "session-eqi03-producer-unavailable"
		const evidence = await evaluate(workspace, sessionId)

		expect(evidence.outcome).toBe("unavailable")
		expect(evidence.exitCode).toBeUndefined()
		expect(evidence.invocationId).toBe("")
	}, 180_000)
})
