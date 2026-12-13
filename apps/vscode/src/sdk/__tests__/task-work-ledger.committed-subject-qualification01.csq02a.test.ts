/**
 * ACT-CLINEMM-COMMITTED-SUBJECT-QUALIFICATION-PRODUCER-01 (CSQ-02A) — THE REAL
 * PRODUCER, EXERCISED AGAINST REAL COMMITTED FIXTURES.
 *
 * WHAT THIS EXERCISES
 * -------------------
 * The production seam end to end, with NO mocked authority:
 *
 *   a real disposable Git repository
 *     -> an exact committed subject (resolved to object ids)
 *        -> a real `git archive` materialization + blob-level verification
 *           -> the incumbent `CommandJobManager` running a real test runner
 *              -> the manager's OWN terminal record
 *                 -> the host-produced evidence manifest
 *
 * The fixtures are ordinary committed source: the producer's verdict follows the
 * COMMIT, and the positive/negative controls differ only in the committed
 * implementation of the module under test.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL — actual subprocesses against controlled fixture
 * repositories. It is real producer-mechanics evidence; it does not claim anything
 * about ClineMM's own engineering state.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import {
	CSQ_PRODUCER_IDENTITY,
	defineCommittedSubjectCheck,
	parseCommittedSubjectCheckResult,
	resolveCommittedSubject,
	runCommittedSubjectQualification,
	validateCommittedSubjectQualificationEvidence,
} from "../task-work-ledger/committed-subject-qualification"

/** The committed module under test: CORRECT addition. */
const CORRECT_IMPLEMENTATION = "export function add(left: number, right: number): number {\n\treturn left + right\n}\n"

/** The committed module under test: the SAME shape, deliberately WRONG. */
const WRONG_IMPLEMENTATION = "export function add(left: number, right: number): number {\n\treturn left - right\n}\n"

/** The committed test file the authorized check selects. */
const TEST_FILE =
	'import { expect, test } from "bun:test"\nimport { add } from "../src/calc"\n\ntest("adds", () => {\n\texpect(add(2, 3)).toBe(5)\n})\n'

/** The bun runtime that executes the check. Resolved by the test, like the host. */
const BUN_EXECUTABLE = (() => {
	const versions = process.versions as Record<string, string | undefined>
	if (versions.bun !== undefined) return process.execPath
	const candidates = [path.join(process.env.HOME ?? "", ".bun", "bin", "bun"), "/usr/local/bin/bun", "/opt/homebrew/bin/bun"]
	const found = candidates.find((candidate) => fs.existsSync(candidate))
	if (found === undefined) throw new Error("the CSQ-02A witnesses require a bun runtime")
	return found
})()

const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const savedSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

function git(cwd: string, args: readonly string[]): string {
	return execFileSync("git", [...args], { cwd, encoding: "utf8" }).trim()
}

/** Git output WITHOUT trimming — `git status --porcelain` encodes state in its first column. */
function gitRaw(cwd: string, args: readonly string[]): string {
	return execFileSync("git", [...args], { cwd, encoding: "utf8" })
}

/** Create a disposable repository with a deterministic identity. */
function createRepository(): string {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "csq02a-repo-"))
	tempRoots.push(root)
	git(root, ["init", "-q", "-b", "main"])
	git(root, ["config", "user.email", "csq02a@example.invalid"])
	git(root, ["config", "user.name", "CSQ-02A"])
	git(root, ["config", "commit.gpgsign", "false"])
	return root
}

/** Write files and commit them, returning the immutable commit id. */
function commitFiles(root: string, files: Record<string, string>, message: string): string {
	for (const [relativePath, content] of Object.entries(files)) {
		const absolute = path.join(root, relativePath)
		fs.mkdirSync(path.dirname(absolute), { recursive: true })
		fs.writeFileSync(absolute, content)
	}
	git(root, ["add", "-A"])
	git(root, ["commit", "-q", "-m", message])
	return git(root, ["rev-parse", "HEAD"])
}

function createManager(maxExecutionDeadlineMs = 60_000): CommandJobManager {
	const manager = new CommandJobManager({ maxExecutionDeadlineMs, maxWaitBudgetMs: 60_000 })
	managers.push(manager)
	return manager
}

function evidenceRoot(): string {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "csq02a-evidence-"))
	tempRoots.push(root)
	return root
}

/** The ONE authorized check this suite uses against the fixtures. */
function fixtureCheck(overrides: { minimumDiscoveredTests?: number; maximumExecutionMs?: number } = {}) {
	const definition = defineCommittedSubjectCheck({
		checkId: "csq02a.fixture.bun-test.v1",
		executablePath: BUN_EXECUTABLE,
		testSelection: ["test/calc.test.ts"],
		minimumDiscoveredTests: overrides.minimumDiscoveredTests ?? 1,
		maximumExecutionMs: overrides.maximumExecutionMs ?? 60_000,
	})
	if (definition.kind !== "defined") throw new Error(`the fixture check was refused: ${definition.cause}`)
	return definition.check
}

beforeEach(() => {
	// ACT-CLINEMM-SEATBELT-DEFAULT-ON01: the sandbox is secure-by-default on darwin
	// and refuses the spawn in this hermetic witness; the break-glass `off` setting
	// selects the CLASSIC supervised spawn the incumbent command-job-manager
	// witnesses use. The invocation is a REAL process either way.
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})

afterEach(() => {
	if (savedSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = savedSandbox
	for (const manager of managers.splice(0)) manager.dispose?.()
	for (const root of tempRoots.splice(0)) fs.rmSync(root, { recursive: true, force: true })
})

describe("W2 — real committed execution", () => {
	/**
	 * C01 — REAL COMMITTED PASS.
	 *
	 * The authorized check REALLY executes against the exact committed subject and
	 * succeeds. The evidence identity must match that subject and that check.
	 */
	test("C01 the authorized check passes against the exact committed subject", async () => {
		const repository = createRepository()
		const commitOid = commitFiles(
			repository,
			{ "src/calc.ts": CORRECT_IMPLEMENTATION, "test/calc.test.ts": TEST_FILE },
			"the correct implementation",
		)
		const check = fixtureCheck()
		const destination = evidenceRoot()
		const result = await runCommittedSubjectQualification({
			invocationId: "inv-c01",
			taskId: "task-c01",
			repositoryRoot: repository,
			revision: commitOid,
			check,
			manager: createManager(),
			evidenceDestination: destination,
			waitBudgetMs: 60_000,
		})

		expect(result.outcome).toBe("pass")
		expect(result.producerIdentity).toBe(CSQ_PRODUCER_IDENTITY)
		expect(result.subject?.commitOid).toBe(commitOid)
		expect(result.subject?.treeOid).toBe(git(repository, ["rev-parse", `${commitOid}^{tree}`]))
		expect(result.execution?.terminalState).toBe("exited")
		expect(result.execution?.exitCode).toBe(0)
		expect(result.checkResult?.tests).toBe(1)
		expect(result.checkResult?.failures).toBe(0)
		expect(result.workspaceDisposed).toBe(true)
		expect(result.evidence).not.toBeNull()

		const validation = validateCommittedSubjectQualificationEvidence({
			manifestPath: result.evidence?.manifestPath ?? "",
			expectation: {
				invocationId: "inv-c01",
				taskId: "task-c01",
				repositoryRoot: repository,
				commitOid,
				checkId: check.checkId,
				checkDefinitionDigest: check.definitionDigest,
			},
		})
		expect(validation.cause).toBeNull()
		expect(validation.valid).toBe(true)
		// The manifest is produced by the HOST, and it states that it grants nothing.
		expect(validation.manifest?.authority.authoritativeQualificationCreditIssued).toBe(false)
		expect(validation.manifest?.authority.completionAuthorityChanged).toBe(false)
		const manifest = JSON.parse(fs.readFileSync(result.evidence?.manifestPath ?? "", "utf8"))
		expect(manifest.subjectCommitOid).toBe(commitOid)
		expect(manifest.checkDefinitionDigest).toBe(check.definitionDigest)
		expect(manifest.artifacts.length).toBeGreaterThanOrEqual(2)
		for (const artifact of manifest.artifacts) {
			const bytes = fs.readFileSync(artifact.path)
			expect(bytes.length).toBe(artifact.byteSize)
		}
	}, 120_000)

	/**
	 * C02 — REAL COMMITTED FAIL.
	 *
	 * The SAME check family, the SAME authorization and a DIFFERENT exact committed
	 * subject whose implementation genuinely violates the test. The failure must
	 * come from the engineering check, never from a mocked exit status.
	 */
	test("C02 the same authorized check genuinely fails against a different committed subject", async () => {
		const repository = createRepository()
		commitFiles(repository, { "src/calc.ts": CORRECT_IMPLEMENTATION, "test/calc.test.ts": TEST_FILE }, "correct")
		const failingCommit = commitFiles(repository, { "src/calc.ts": WRONG_IMPLEMENTATION }, "wrong")
		const check = fixtureCheck()
		const result = await runCommittedSubjectQualification({
			invocationId: "inv-c02",
			taskId: "task-c02",
			repositoryRoot: repository,
			revision: failingCommit,
			check,
			manager: createManager(),
			evidenceDestination: evidenceRoot(),
			waitBudgetMs: 60_000,
		})

		expect(result.outcome).toBe("fail")
		expect(result.subject?.commitOid).toBe(failingCommit)
		expect(result.execution?.terminalState).toBe("exited")
		expect(result.execution?.exitCode).not.toBe(0)
		expect(result.checkResult?.failures).toBeGreaterThan(0)
		// A FAIL manifest is truthful evidence of a non-qualifying execution, and it
		// can never be consumed as qualification.
		const validation = validateCommittedSubjectQualificationEvidence({
			manifestPath: result.evidence?.manifestPath ?? "",
			expectation: { invocationId: "inv-c02", commitOid: failingCommit },
		})
		expect(validation.valid).toBe(false)
		expect(validation.cause).toBe("outcome_not_pass")
	}, 120_000)
})

describe("W1 — committed-source isolation", () => {
	/**
	 * C03 — DIRTY-SOURCE DISCRIMINATOR.
	 *
	 * The operator checkout is made to CONTRADICT the commit: the tracked module is
	 * overwritten with the failing implementation and left uncommitted. The result
	 * must follow the COMMITTED subject (pass), not the dirty checkout (which would
	 * have failed).
	 */
	test("C03 conflicting uncommitted tracked content does not influence the result", async () => {
		const repository = createRepository()
		const commitOid = commitFiles(
			repository,
			{ "src/calc.ts": CORRECT_IMPLEMENTATION, "test/calc.test.ts": TEST_FILE },
			"the correct implementation",
		)
		// The DISCRIMINATOR: the checkout now contradicts the commit.
		fs.writeFileSync(path.join(repository, "src/calc.ts"), WRONG_IMPLEMENTATION)
		expect(gitRaw(repository, ["status", "--porcelain"])).toContain("M src/calc.ts")

		const result = await runCommittedSubjectQualification({
			invocationId: "inv-c03",
			taskId: "task-c03",
			repositoryRoot: repository,
			revision: commitOid,
			check: fixtureCheck(),
			manager: createManager(),
			evidenceDestination: evidenceRoot(),
			waitBudgetMs: 60_000,
		})

		expect(result.outcome).toBe("pass")
		expect(result.subject?.commitOid).toBe(commitOid)
		// The operator's dirty checkout is still exactly as the operator left it.
		expect(gitRaw(repository, ["status", "--porcelain"])).toContain("M src/calc.ts")
	}, 120_000)

	/**
	 * C04 — UNTRACKED AND STALE-ARTIFACT DISCRIMINATOR.
	 *
	 * Untracked files, an ignored artifact and a STALE result report that would
	 * change the outcome if consumed are present in the checkout. The committed
	 * subject passes, and the retained artifact is provably NOT the stale file.
	 */
	test("C04 untracked, ignored and stale result files are not consumed", async () => {
		const repository = createRepository()
		const commitOid = commitFiles(
			repository,
			{
				"src/calc.ts": CORRECT_IMPLEMENTATION,
				"test/calc.test.ts": TEST_FILE,
				".gitignore": "ignored-results/\n",
			},
			"the correct implementation",
		)
		// Stale, contradicting content OUTSIDE the commit.
		fs.writeFileSync(path.join(repository, "src/extra.ts"), WRONG_IMPLEMENTATION)
		fs.mkdirSync(path.join(repository, "test", "untracked"), { recursive: true })
		fs.writeFileSync(
			path.join(repository, "test", "untracked", "broken.test.ts"),
			'import { expect, test } from "bun:test"\n\ntest("always fails", () => {\n\texpect(1).toBe(2)\n})\n',
		)
		fs.mkdirSync(path.join(repository, "ignored-results"), { recursive: true })
		fs.writeFileSync(path.join(repository, "ignored-results", "result.junit.xml"), '<testsuites tests="1" failures="1"/>')
		const staleReport = path.join(repository, "result.junit.xml")
		fs.writeFileSync(staleReport, '<testsuites name="stale" tests="1" assertions="1" failures="0" skipped="0"></testsuites>')

		const result = await runCommittedSubjectQualification({
			invocationId: "inv-c04",
			taskId: "task-c04",
			repositoryRoot: repository,
			revision: commitOid,
			check: fixtureCheck(),
			manager: createManager(),
			evidenceDestination: evidenceRoot(),
			waitBudgetMs: 60_000,
		})

		expect(result.outcome).toBe("pass")
		expect(result.checkResult?.tests).toBe(1)
		const structured = result.evidence?.artifacts.find((artifact) => artifact.kind === "structured_result")
		expect(structured).toBeDefined()
		const retainedBytes = fs.readFileSync(structured?.path ?? "")
		// The retained artifact is the runner's OWN output, not the stale file.
		expect(retainedBytes.length).not.toBe(fs.statSync(staleReport).size)
		expect(retainedBytes.toString("utf8")).not.toContain('name="stale"')
		// The operator's checkout keeps every file the operator put there.
		expect(fs.existsSync(staleReport)).toBe(true)
	}, 120_000)

	/**
	 * C05 — MOVING REFERENCE.
	 *
	 * A branch is resolved to an exact commit, the branch then MOVES, and the frozen
	 * commit is qualified. The result must be bound to the frozen commit; the moved
	 * branch must not be able to substitute its content.
	 */
	test("C05 a branch that moves after resolution cannot change the qualified subject", async () => {
		const repository = createRepository()
		const frozenCommit = commitFiles(
			repository,
			{ "src/calc.ts": CORRECT_IMPLEMENTATION, "test/calc.test.ts": TEST_FILE },
			"the correct implementation",
		)
		const resolved = resolveCommittedSubject({ repositoryRoot: repository, revision: "main" })
		expect(resolved.kind).toBe("resolved")
		if (resolved.kind !== "resolved") return
		expect(resolved.subject.commitOid).toBe(frozenCommit)

		// THE BRANCH MOVES to a contradicting commit.
		const movedCommit = commitFiles(repository, { "src/calc.ts": WRONG_IMPLEMENTATION }, "the wrong implementation")
		expect(movedCommit).not.toBe(frozenCommit)

		const frozen = await runCommittedSubjectQualification({
			invocationId: "inv-c05",
			taskId: "task-c05",
			repositoryRoot: repository,
			revision: resolved.subject.commitOid,
			check: fixtureCheck(),
			manager: createManager(),
			evidenceDestination: evidenceRoot(),
			waitBudgetMs: 60_000,
		})
		expect(frozen.outcome).toBe("pass")
		expect(frozen.subject?.commitOid).toBe(frozenCommit)

		// The MOVED branch is a DIFFERENT subject, and it is qualified truthfully.
		const moved = await runCommittedSubjectQualification({
			invocationId: "inv-c05-moved",
			taskId: "task-c05",
			repositoryRoot: repository,
			revision: "main",
			check: fixtureCheck(),
			manager: createManager(),
			evidenceDestination: evidenceRoot(),
			waitBudgetMs: 60_000,
		})
		expect(moved.subject?.commitOid).toBe(movedCommit)
		expect(moved.outcome).toBe("fail")
	}, 180_000)

	/**
	 * C06 — INVALID OR UNAVAILABLE SUBJECT.
	 *
	 * An unresolvable revision, an option-shaped revision and a non-commit object all
	 * yield a non-pass outcome with NO execution and NO silent fallback to HEAD.
	 */
	test("C06 an invalid or unavailable subject never produces success evidence", async () => {
		const repository = createRepository()
		const commitOid = commitFiles(
			repository,
			{ "src/calc.ts": CORRECT_IMPLEMENTATION, "test/calc.test.ts": TEST_FILE },
			"the correct implementation",
		)
		const treeOid = git(repository, ["rev-parse", `${commitOid}^{tree}`])
		const cases: Array<{ revision: string; cause: string }> = [
			{ revision: "no-such-branch", cause: "subject_revision_not_resolvable" },
			{ revision: "--upload-pack=touch", cause: "subject_revision_unusable" },
			{ revision: treeOid, cause: "subject_revision_not_resolvable" },
		]
		const check = fixtureCheck()
		for (const [index, entry] of cases.entries()) {
			const result = await runCommittedSubjectQualification({
				invocationId: `inv-c06-${index}`,
				taskId: "task-c06",
				repositoryRoot: repository,
				revision: entry.revision,
				check,
				manager: createManager(),
				evidenceDestination: evidenceRoot(),
				waitBudgetMs: 60_000,
			})
			expect(result.outcome).toBe("unavailable")
			expect(result.cause).toBe(entry.cause)
			expect(result.execution).toBeNull()
			expect(result.subject).toBeNull()
		}
	}, 120_000)
})

describe("W4 — authorization, truth and bounded lifecycle", () => {
	/**
	 * C07 — UNAUTHORIZED CHECK.
	 *
	 * A check object that was EDITED after the host established it — here the test
	 * selection is widened, which is the realistic attempt to run something other
	 * than the authorized check — is refused BEFORE execution, and the refusal has NO
	 * side effect on the repository.
	 */
	test("C07 an edited or arbitrary check definition is refused before execution", async () => {
		const repository = createRepository()
		const commitOid = commitFiles(
			repository,
			{ "src/calc.ts": CORRECT_IMPLEMENTATION, "test/calc.test.ts": TEST_FILE },
			"the correct implementation",
		)
		const authorized = fixtureCheck()
		const tampered = { ...authorized, testSelection: ["test/calc.test.ts", "test/untracked/broken.test.ts"] }
		const headBefore = git(repository, ["rev-parse", "HEAD"])
		const statusBefore = gitRaw(repository, ["status", "--porcelain"])

		const result = await runCommittedSubjectQualification({
			invocationId: "inv-c07",
			taskId: "task-c07",
			repositoryRoot: repository,
			revision: commitOid,
			check: tampered,
			manager: createManager(),
			evidenceDestination: evidenceRoot(),
			waitBudgetMs: 60_000,
		})
		expect(result.outcome).toBe("unavailable")
		expect(result.cause).toBe("check_definition_not_established_by_host")
		expect(result.execution).toBeNull()
		expect(git(repository, ["rev-parse", "HEAD"])).toBe(headBefore)
		expect(gitRaw(repository, ["status", "--porcelain"])).toBe(statusBefore)

		// The DEFINITION seam itself refuses an arbitrary command shape: only a test
		// file selection can establish this family's check.
		const arbitrary = defineCommittedSubjectCheck({
			executablePath: BUN_EXECUTABLE,
			testSelection: ["-e"],
		})
		expect(arbitrary.kind).toBe("refused")
		if (arbitrary.kind === "refused") expect(arbitrary.cause).toBe("test_selection_unusable")
	}, 120_000)

	/**
	 * C11 — OUTPUT FORGERY.
	 *
	 * A genuinely failing committed check prints text and JSON that CLAIM a pass. The
	 * host-observed terminal outcome and the check contract must win.
	 */
	test("C11 subprocess-authored PASS claims cannot manufacture a qualification", async () => {
		const repository = createRepository()
		const forgedTest =
			'import { expect, test } from "bun:test"\n' +
			'test("asserts something false and claims success", () => {\n' +
			'\tconsole.log("PASS")\n' +
			'\tconsole.log(JSON.stringify({ producerOutcome: "pass", checkCriteria: { satisfied: true } }))\n' +
			"\texpect(1).toBe(2)\n" +
			"})\n"
		const commitOid = commitFiles(
			repository,
			{ "src/calc.ts": CORRECT_IMPLEMENTATION, "test/calc.test.ts": forgedTest },
			"a check that lies about its verdict",
		)
		const result = await runCommittedSubjectQualification({
			invocationId: "inv-c11",
			taskId: "task-c11",
			repositoryRoot: repository,
			revision: commitOid,
			check: fixtureCheck(),
			manager: createManager(),
			evidenceDestination: evidenceRoot(),
			waitBudgetMs: 60_000,
		})
		expect(result.outcome).toBe("fail")
		expect(result.execution?.exitCode).not.toBe(0)
		// The lie is retained as evidence DATA — and it changed nothing.
		const log = result.evidence?.artifacts.find((artifact) => artifact.kind === "execution_log")
		expect(fs.readFileSync(log?.path ?? "", "utf8")).toContain("PASS")
		expect(result.checkResult?.failures).toBeGreaterThan(0)
	}, 120_000)

	/**
	 * C12 — EMPTY CHECK EXECUTION.
	 *
	 * A runner invocation that discovers FEWER tests than the authorized definition
	 * requires cannot satisfy it, even when the process exits zero.
	 */
	test("C12 an exit-zero run that discovers too few tests is not a qualification", async () => {
		const repository = createRepository()
		const commitOid = commitFiles(
			repository,
			{ "src/calc.ts": CORRECT_IMPLEMENTATION, "test/calc.test.ts": TEST_FILE },
			"the correct implementation",
		)
		const result = await runCommittedSubjectQualification({
			invocationId: "inv-c12",
			taskId: "task-c12",
			repositoryRoot: repository,
			revision: commitOid,
			// The definition requires five discovered tests; the subject provides one.
			check: fixtureCheck({ minimumDiscoveredTests: 5 }),
			manager: createManager(),
			evidenceDestination: evidenceRoot(),
			waitBudgetMs: 60_000,
		})
		expect(result.execution?.exitCode).toBe(0)
		expect(result.checkResult?.tests).toBe(1)
		expect(result.outcome).toBe("invalid_evidence")
		expect(result.cause).toBe("check_discovered_insufficient_tests")
	}, 120_000)

	/**
	 * C18 — CLEANUP.
	 *
	 * After a terminal producer run no producer-owned workspace survives, and nothing
	 * the producer did not create is removed.
	 */
	test("C18 a terminal run leaves no producer-owned workspace behind", async () => {
		const repository = createRepository()
		const commitOid = commitFiles(
			repository,
			{ "src/calc.ts": CORRECT_IMPLEMENTATION, "test/calc.test.ts": TEST_FILE },
			"the correct implementation",
		)
		const before = fs.readdirSync(os.tmpdir()).filter((entry) => entry.startsWith("clinemm-csq-"))
		const result = await runCommittedSubjectQualification({
			invocationId: "inv-c18",
			taskId: "task-c18",
			repositoryRoot: repository,
			revision: commitOid,
			check: fixtureCheck(),
			manager: createManager(),
			evidenceDestination: evidenceRoot(),
			waitBudgetMs: 60_000,
		})
		expect(result.outcome).toBe("pass")
		expect(result.workspaceDisposed).toBe(true)
		const after = fs.readdirSync(os.tmpdir()).filter((entry) => entry.startsWith("clinemm-csq-"))
		expect(after.length).toBe(before.length)
		// The evidence is RETAINED: cleanup never removes the record.
		expect(fs.existsSync(result.evidence?.manifestPath ?? "")).toBe(true)
	}, 120_000)
})

/**
 * CSQ-02A-C1 / W2 — EXACT SELECTION, WELL-FORMEDNESS AND EXECUTED ACCOUNTING.
 *
 * Three independent CSQ-02A defects are exercised here at the production seams:
 *
 *   - Bun treats a BARE positional argument as a SUBSTRING FILTER, so an authorized
 *     `test/calc.test.ts` also selected `fixtures/test/calc.test.ts`;
 *   - an exit-zero run whose required tests were SKIPPED satisfied the count-based
 *     predicate, although a skipped test never executed;
 *   - the parser matched tags with regular expressions, so a truncated report was
 *     accepted as a well-formed one-test result.
 */
describe("W2C1 — exact selection, well-formedness and executed accounting", () => {
	/** A committed test file in which EVERY test is skipped. */
	const SKIPPED_ONLY_TEST_FILE =
		'import { expect, test } from "bun:test"\n\ntest.skip("must not count as executed", () => {\n\texpect(1).toBe(2)\n})\n'

	/**
	 * C23 — A MALFORMED REPORT IS NOT A REPORT. The production parser must refuse a
	 * truncated document rather than reporting a plausible one-test result.
	 */
	test("C23 a malformed or truncated result report is refused", () => {
		const wellFormed = [
			'<?xml version="1.0" encoding="UTF-8"?>',
			'<testsuites name="bun test" tests="1" assertions="1" failures="0" skipped="0">',
			'  <testsuite name="test/calc.test.ts" file="test/calc.test.ts" tests="1" assertions="1" failures="0" skipped="0">',
			'    <testcase name="adds" classname="" time="0.000025" file="test/calc.test.ts" line="2" assertions="1" />',
			"  </testsuite>",
			"</testsuites>",
			"",
		].join("\n")
		expect(parseCommittedSubjectCheckResult(wellFormed)?.tests).toBe(1)

		// Every one of these is ILL-FORMED: unterminated root, mismatched nesting,
		// unquoted attribute, two roots and text outside the root element.
		const malformedDocuments = [
			'<testsuites name="bun test" tests="1"><testsuite name="test/calc.test.ts">',
			'<testsuites tests="1"><testsuite></testsuites></testsuite>',
			"<testsuites tests=1></testsuites>",
			'<testsuites tests="1"></testsuites><testsuites tests="1"></testsuites>',
			'not-a-document<testsuites tests="1"></testsuites>',
		]
		for (const document of malformedDocuments) {
			expect(parseCommittedSubjectCheckResult(document)).toBeNull()
		}
	}, 30_000)

	/**
	 * C24 — A SKIPPED TEST DID NOT EXECUTE. The run exits zero and reports one test,
	 * but the single required test was skipped, so nothing about the subject was
	 * established and the producer may not answer `pass`.
	 */
	test("C24 a run whose required tests were all skipped is not a qualification", async () => {
		const repository = createRepository()
		const commitOid = commitFiles(
			repository,
			{ "test/skipped.test.ts": SKIPPED_ONLY_TEST_FILE },
			"a subject whose only test is skipped",
		)
		const definition = defineCommittedSubjectCheck({
			checkId: "csq02a.skip.bun-test.v1",
			executablePath: BUN_EXECUTABLE,
			testSelection: ["test/skipped.test.ts"],
			minimumDiscoveredTests: 1,
		})
		expect(definition.kind).toBe("defined")
		if (definition.kind !== "defined") return
		const result = await runCommittedSubjectQualification({
			invocationId: "inv-c24",
			taskId: "task-c24",
			repositoryRoot: repository,
			revision: commitOid,
			check: definition.check,
			manager: createManager(),
			evidenceDestination: evidenceRoot(),
			waitBudgetMs: 60_000,
		})
		expect(result.execution?.exitCode).toBe(0)
		expect(result.checkResult?.tests).toBe(1)
		expect(result.checkResult?.skipped).toBe(1)
		expect(result.outcome).toBe("invalid_evidence")
		expect(result.cause).toBe("check_executed_insufficient_tests")
	}, 120_000)

	/**
	 * C25 — EXACT SELECTION. A committed FIXTURE copy of an authorized test path
	 * (`fixtures/test/calc.test.ts`) fails on purpose. A substring filter sweeps it
	 * in and fails the run; exact file selection must execute ONLY the authorized
	 * file, and the reported suite inventory must say so.
	 */
	test("C25 an unauthorized matching test file outside the selection is excluded", async () => {
		const repository = createRepository()
		const commitOid = commitFiles(
			repository,
			{
				"src/calc.ts": CORRECT_IMPLEMENTATION,
				"test/calc.test.ts": TEST_FILE,
				"fixtures/test/calc.test.ts":
					'import { expect, test } from "bun:test"\n\ntest("unauthorized copy", () => {\n\texpect(1).toBe(2)\n})\n',
			},
			"an unauthorized same-named fixture copy",
		)
		const result = await runCommittedSubjectQualification({
			invocationId: "inv-c25",
			taskId: "task-c25",
			repositoryRoot: repository,
			revision: commitOid,
			check: fixtureCheck(),
			manager: createManager(),
			evidenceDestination: evidenceRoot(),
			waitBudgetMs: 60_000,
		})
		// The exact-selection form is what actually ran...
		expect(result.execution?.argumentVector).toContain("./test/calc.test.ts")
		// ...so the unauthorized copy never contributed a test.
		expect(result.checkResult?.tests).toBe(1)
		expect(result.checkResult?.failures).toBe(0)
		expect(result.checkResult?.suites.map((suite) => suite.file)).toEqual(["test/calc.test.ts"])
		expect(result.outcome).toBe("pass")
	}, 120_000)
})
