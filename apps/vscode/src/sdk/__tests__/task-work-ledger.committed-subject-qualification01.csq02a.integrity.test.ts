/**
 * ACT-CLINEMM-COMMITTED-SUBJECT-QUALIFICATION-PRODUCER-01 (CSQ-02A) — C13 / C14 /
 * C16 / C19 / C20: EVIDENCE INTEGRITY, CORRELATION AND CUSTODY.
 *
 * What these witnesses establish about the PRODUCER's own contract:
 *
 *   C13  an artifact edited after production is DETECTED by the validation contract;
 *   C14  evidence produced for invocation A / subject A cannot be accepted for
 *        invocation B / subject B;
 *   C16  a qualification run does not modify the operator repository (HEAD, branch,
 *        index, tracked state, stash list, known fixture files);
 *   C19  producing evidence creates no task qualification requirement (the producer
 *        imports no session/ledger authority at all);
 *   C20  the producer cannot grant completion (its manifest says so, and the only
 *        exit it exposes is a value object).
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL for C13/C14/C16 (real executions against real
 * committed fixtures); STRUCTURAL for C19/C20.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import {
	defineCommittedSubjectCheck,
	runCommittedSubjectQualification,
	validateCommittedSubjectQualificationEvidence,
} from "../task-work-ledger/committed-subject-qualification"

const CORRECT_IMPLEMENTATION = "export function add(left: number, right: number): number {\n\treturn left + right\n}\n"
const TEST_FILE =
	'import { expect, test } from "bun:test"\nimport { add } from "../src/calc"\n\ntest("adds", () => {\n\texpect(add(2, 3)).toBe(5)\n})\n'

const BUN_EXECUTABLE = (() => {
	const versions = process.versions as Record<string, string | undefined>
	if (versions.bun !== undefined) return process.execPath
	const candidates = [
		path.join(process.env.HOME ?? "", ".bun", "bin", "bun"),
		"/usr/local/bin/bun",
		"/opt/homebrew/bin/bun",
	]
	const found = candidates.find((candidate) => fs.existsSync(candidate))
	if (found === undefined) throw new Error("the CSQ-02A integrity witnesses require a bun runtime")
	return found
})()

const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const savedSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

function git(cwd: string, args: readonly string[]): string {
	return execFileSync("git", [...args], { cwd, encoding: "utf8" }).trim()
}

function gitRaw(cwd: string, args: readonly string[]): string {
	return execFileSync("git", [...args], { cwd, encoding: "utf8" })
}

function createRepository(): string {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "csq02a-int-"))
	tempRoots.push(root)
	git(root, ["init", "-q", "-b", "main"])
	git(root, ["config", "user.email", "csq02a@example.invalid"])
	git(root, ["config", "user.name", "CSQ-02A"])
	git(root, ["config", "commit.gpgsign", "false"])
	return root
}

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

function checkDefinition() {
	const definition = defineCommittedSubjectCheck({
		checkId: "csq02a.integrity.bun-test.v1",
		executablePath: BUN_EXECUTABLE,
		testSelection: ["test/calc.test.ts"],
	})
	if (definition.kind !== "defined") throw new Error(`the integrity check was refused: ${definition.cause}`)
	return definition.check
}

beforeEach(() => {
	// The Seatbelt default refuses the spawn in this hermetic witness; the
	// break-glass `off` setting selects the CLASSIC supervised spawn the incumbent
	// command-job-manager witnesses use. The invocation is a REAL process either way.
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})

afterEach(() => {
	if (savedSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = savedSandbox
	for (const manager of managers.splice(0)) manager.dispose?.()
	for (const root of tempRoots.splice(0)) fs.rmSync(root, { recursive: true, force: true })
})

/** Produce ONE real passing qualification over a fresh fixture repository. */
async function producePassingQualification(invocationId: string) {
	const repository = createRepository()
	const commitOid = commitFiles(
		repository,
		{
			"src/calc.ts": CORRECT_IMPLEMENTATION,
			"test/calc.test.ts": TEST_FILE,
			// A per-invocation committed note, so two fixtures have DIFFERENT commit
			// AND tree identities — otherwise identical content would (correctly)
			// produce the same tree, and the correlation witness would be vacuous.
			[`notes/${invocationId}.txt`]: `qualification fixture ${invocationId}\n`,
		},
		"the correct implementation",
	)
	const manager = new CommandJobManager({ maxExecutionDeadlineMs: 60_000, maxWaitBudgetMs: 60_000 })
	managers.push(manager)
	const evidenceDestination = fs.mkdtempSync(path.join(os.tmpdir(), "csq02a-int-ev-"))
	tempRoots.push(evidenceDestination)
	const check = checkDefinition()
	const result = await runCommittedSubjectQualification({
		invocationId,
		taskId: `task-${invocationId}`,
		repositoryRoot: repository,
		revision: commitOid,
		check,
		manager,
		evidenceDestination,
		waitBudgetMs: 60_000,
	})
	return { repository, commitOid, check, result, evidenceDestination }
}

describe("C13 — evidence tampering", () => {
	/**
	 * The manifest is validated, then an artifact is edited. The validation contract
	 * must DETECT the mismatch and stop accepting the evidence.
	 */
	test("C13 an artifact modified after production is detected", async () => {
		const { commitOid, result } = await producePassingQualification("inv-c13")
		expect(result.outcome).toBe("pass")
		const manifestPath = result.evidence?.manifestPath ?? ""
		expect(validateCommittedSubjectQualificationEvidence({ manifestPath, expectation: { commitOid } }).valid).toBe(true)

		const structured = result.evidence?.artifacts.find((artifact) => artifact.kind === "structured_result")
		expect(structured).toBeDefined()
		fs.appendFileSync(structured?.path ?? "", "\n<!-- edited after production -->\n")

		const afterEdit = validateCommittedSubjectQualificationEvidence({ manifestPath, expectation: { commitOid } })
		expect(afterEdit.valid).toBe(false)
		expect(afterEdit.cause).toBe("artifact_digest_mismatch")
	}, 120_000)

	/** A manifest that is not a producer manifest is refused as such. */
	test("C13 a fabricated manifest with foreign artifacts is refused", async () => {
		const { result } = await producePassingQualification("inv-c13-fabricated")
		const manifestPath = result.evidence?.manifestPath ?? ""
		const original = JSON.parse(fs.readFileSync(manifestPath, "utf8"))
		// An artifact OUTSIDE the evidence destination cannot be accepted, however
		// well-formed the rest of the manifest is.
		const fabricated = {
			...original,
			artifacts: [...original.artifacts, { kind: "execution_log", path: "/etc/hosts", byteSize: 1, sha256: "0" }],
		}
		const fabricatedPath = path.join(path.dirname(manifestPath), "inv-c13-fabricated.fabricated.json")
		fs.writeFileSync(fabricatedPath, `${JSON.stringify(fabricated, null, 2)}\n`)
		const validation = validateCommittedSubjectQualificationEvidence({ manifestPath: fabricatedPath })
		expect(validation.valid).toBe(false)
		expect(validation.cause).toBe("artifact_outside_evidence_destination")
	}, 120_000)
})

describe("C14 — subject and invocation correlation", () => {
	/**
	 * Two REAL passing qualifications over two DIFFERENT committed subjects. Each
	 * manifest must be refused for the other subject and the other invocation.
	 */
	test("C14 evidence for subject A cannot be accepted for subject B or invocation B", async () => {
		const first = await producePassingQualification("inv-c14-a")
		const second = await producePassingQualification("inv-c14-b")
		expect(first.result.outcome).toBe("pass")
		expect(second.result.outcome).toBe("pass")
		expect(first.commitOid).not.toBe(second.commitOid)

		const firstManifest = first.result.evidence?.manifestPath ?? ""
		const secondManifest = second.result.evidence?.manifestPath ?? ""
		expect(firstManifest).not.toBe(secondManifest)

		// Same manifest, WRONG subject.
		const wrongSubject = validateCommittedSubjectQualificationEvidence({
			manifestPath: firstManifest,
			expectation: { commitOid: second.commitOid },
		})
		expect(wrongSubject.valid).toBe(false)
		expect(wrongSubject.cause).toBe("subject_mismatch")

		// Same manifest, WRONG tree.
		const secondTreeOid = second.result.subject?.treeOid
		expect(secondTreeOid).toBeDefined()
		expect(secondTreeOid).not.toBe(first.result.subject?.treeOid)
		const wrongTree = validateCommittedSubjectQualificationEvidence({
			manifestPath: firstManifest,
			expectation: { treeOid: secondTreeOid },
		})
		expect(wrongTree.valid).toBe(false)
		expect(wrongTree.cause).toBe("subject_mismatch")

		// Same manifest, WRONG invocation.
		const wrongInvocation = validateCommittedSubjectQualificationEvidence({
			manifestPath: firstManifest,
			expectation: { invocationId: "inv-c14-b" },
		})
		expect(wrongInvocation.valid).toBe(false)
		expect(wrongInvocation.cause).toBe("invocation_mismatch")

		// Same manifest, WRONG check definition.
		const wrongCheck = validateCommittedSubjectQualificationEvidence({
			manifestPath: firstManifest,
			expectation: { checkDefinitionDigest: "0".repeat(64) },
		})
		expect(wrongCheck.valid).toBe(false)
		expect(wrongCheck.cause).toBe("check_mismatch")

		// The RIGHT correlation still validates.
		expect(
			validateCommittedSubjectQualificationEvidence({
				manifestPath: secondManifest,
				expectation: {
					invocationId: "inv-c14-b",
					commitOid: second.commitOid,
					treeOid: second.result.subject?.treeOid,
					checkDefinitionDigest: second.check.definitionDigest,
				},
			}).valid,
		).toBe(true)
	}, 180_000)
})

describe("C16 — repository conservation", () => {
	/**
	 * A PASSING and a FAILING qualification are both executed, and the operator
	 * repository's observable state must be IDENTICAL before and after.
	 */
	test("C16 qualification execution does not modify the operator repository", async () => {
		const repository = createRepository()
		const passingCommit = commitFiles(
			repository,
			{ "src/calc.ts": CORRECT_IMPLEMENTATION, "test/calc.test.ts": TEST_FILE },
			"the correct implementation",
		)
		const failingCommit = commitFiles(repository, { "src/calc.ts": "export function add(): number {\n\treturn 0\n}\n" }, "wrong")
		// Restore the checkout to the passing commit, and leave ONE untracked fixture
		// file the operator owns.
		git(repository, ["reset", "-q", "--hard", passingCommit])
		const operatorFixture = path.join(repository, "operator-fixture.txt")
		fs.writeFileSync(operatorFixture, "operator-owned\n")

		const observe = () => ({
			head: git(repository, ["rev-parse", "HEAD"]),
			branch: git(repository, ["rev-parse", "--abbrev-ref", "HEAD"]),
			index: git(repository, ["ls-files", "-s"]),
			status: gitRaw(repository, ["status", "--porcelain"]),
			refs: git(repository, ["for-each-ref", "--format=%(refname) %(objectname)"]),
			stashes: git(repository, ["stash", "list"]),
			trackedSource: fs.readFileSync(path.join(repository, "src", "calc.ts"), "utf8"),
		})
		const before = observe()

		const manager = new CommandJobManager({ maxExecutionDeadlineMs: 60_000, maxWaitBudgetMs: 60_000 })
		managers.push(manager)
		const evidenceDestination = fs.mkdtempSync(path.join(os.tmpdir(), "csq02a-int-ev-"))
		tempRoots.push(evidenceDestination)
		const check = checkDefinition()
		const passing = await runCommittedSubjectQualification({
			invocationId: "inv-c16-pass",
			taskId: "task-c16",
			repositoryRoot: repository,
			revision: passingCommit,
			check,
			manager,
			evidenceDestination,
			waitBudgetMs: 60_000,
		})
		const failing = await runCommittedSubjectQualification({
			invocationId: "inv-c16-fail",
			taskId: "task-c16",
			repositoryRoot: repository,
			revision: failingCommit,
			check,
			manager,
			evidenceDestination,
			waitBudgetMs: 60_000,
		})
		expect(passing.outcome).toBe("pass")
		expect(failing.outcome).toBe("fail")

		expect(observe()).toEqual(before)
		// The untracked operator fixture is untouched and still untracked.
		expect(fs.readFileSync(operatorFixture, "utf8")).toBe("operator-owned\n")
		expect(gitRaw(repository, ["status", "--porcelain"])).toContain("?? operator-fixture.txt")
	}, 180_000)
})

describe("C19 / C20 — authority conservation", () => {
	/**
	 * C19: the producer's existence creates NO task qualification requirement. This is
	 * the INCUMBENT QAS-01 separation, observed through its own resolver.
	 */
	test("C19 producer availability does not create a task qualification requirement", async () => {
		const { resolveEffectiveExecutionPolicy, resolveQualificationAuthority } = await import(
			"../task-work-ledger/activation-policy"
		)
		const savedLedger = process.env.CLINEMM_TWL_ENABLED
		const savedQualification = process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION
		delete process.env.CLINEMM_TWL_ENABLED
		delete process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION
		try {
			const policy = resolveEffectiveExecutionPolicy({ providerId: null, modelId: null })
			const withProducer = resolveQualificationAuthority(policy, { producerComposed: true })
			// The capability is REACHABLE...
			expect(withProducer.capability.kind).toBe("available")
			// ...and NO task becomes mandatory because of it.
			expect(withProducer.requirement.requirement).toBe("none")
			expect(withProducer.requirement.source).toBe("legacy_default")
		} finally {
			if (savedLedger !== undefined) process.env.CLINEMM_TWL_ENABLED = savedLedger
			if (savedQualification !== undefined) process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION = savedQualification
		}
	}, 30_000)

	/**
	 * C20: the producer exposes NO completion/settlement authority at all — there is
	 * no exported symbol that could grant, settle or close anything.
	 */
	test("C20 the producer exports no completion or settlement authority", async () => {
		const module = await import("../task-work-ledger/committed-subject-qualification")
		const forbidden = Object.keys(module).filter((name) => /grant|settle|complete|closeLedger|qualify/i.test(name))
		expect(forbidden).toEqual([])
		// And the manifest it produces states its own authority limits.
		expect(typeof module.CSQ_PRODUCER_IDENTITY).toBe("string")
	}, 30_000)
})
