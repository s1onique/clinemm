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
import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import {
	defineCommittedSubjectCheck,
	disposeCommittedSubjectRoot,
	materializeCommittedSubject,
	resolveCommittedSubject,
	runCommittedSubjectQualification,
	validateCommittedSubjectQualificationEvidence,
	verifyMaterializedSubject,
} from "../task-work-ledger/committed-subject-qualification"

const CORRECT_IMPLEMENTATION = "export function add(left: number, right: number): number {\n\treturn left + right\n}\n"
const TEST_FILE =
	'import { expect, test } from "bun:test"\nimport { add } from "../src/calc"\n\ntest("adds", () => {\n\texpect(add(2, 3)).toBe(5)\n})\n'

const BUN_EXECUTABLE = (() => {
	const versions = process.versions as Record<string, string | undefined>
	if (versions.bun !== undefined) return process.execPath
	const candidates = [path.join(process.env.HOME ?? "", ".bun", "bin", "bun"), "/usr/local/bin/bun", "/opt/homebrew/bin/bun"]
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
		const failingCommit = commitFiles(
			repository,
			{ "src/calc.ts": "export function add(): number {\n\treturn 0\n}\n" },
			"wrong",
		)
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

/**
 * CSQ-02A-C1 / W1 — PASS ELIGIBILITY OF THE VALIDATOR.
 *
 * The CSQ-02A validator established that a manifest was SHAPED like a producer
 * manifest and named the expected identities, then accepted any manifest whose
 * `producerOutcome` string was `pass`. Because `producerOutcome` is one field of a
 * record written by the same filesystem authority, a manifest whose OWN recorded
 * facts contradict PASS was accepted as qualifying evidence.
 *
 * These witnesses use a REAL passing qualification (so nothing about the fixture
 * is synthetic) and then rewrite only the facts under test. They discriminate the
 * validator's decision, not the producer's execution.
 */
describe("C21 / C22 — the validator re-derives PASS from the manifest's own facts", () => {
	/** Rewrite a real manifest with substituted top-level facts, keeping families intact. */
	async function rewriteManifest(
		invocationId: string,
		mutate: (manifest: Record<string, unknown>) => Record<string, unknown>,
	): Promise<string> {
		const { result } = await producePassingQualification(invocationId)
		expect(result.outcome).toBe("pass")
		const manifestPath = result.evidence?.manifestPath ?? ""
		const original = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as Record<string, unknown>
		const rewritten = mutate(original)
		const rewrittenPath = path.join(path.dirname(manifestPath), `${invocationId}.rewritten.json`)
		fs.writeFileSync(rewrittenPath, `${JSON.stringify(rewritten, null, 2)}\n`)
		return rewrittenPath
	}

	/**
	 * C21: `producerOutcome = pass` while the execution record says the process
	 * exited NON-ZERO, the criteria were NOT satisfied, and the subject content was
	 * NOT conserved. The shape and the correlation identities are untouched.
	 */
	test("C21 a manifest whose own facts contradict PASS is refused", async () => {
		const manifestPath = await rewriteManifest("inv-c21", (manifest) => ({
			...manifest,
			execution: {
				...(manifest.execution as Record<string, unknown>),
				terminalState: "exited",
				exitCode: 1,
				timeout: false,
				cancelled: false,
			},
			checkCriteria: {
				...(manifest.checkCriteria as Record<string, unknown>),
				tests: 0,
				failures: 1,
				satisfied: false,
			},
			sourceIntegrity: {
				...(manifest.sourceIntegrity as Record<string, unknown>),
				conserved: false,
				violationCount: 3,
			},
		}))
		const original = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as Record<string, unknown>
		const validation = validateCommittedSubjectQualificationEvidence({
			manifestPath,
			expectation: {
				invocationId: "inv-c21",
				commitOid: String(original.subjectCommitOid),
				checkId: String(original.checkId),
			},
		})
		expect(validation.valid).toBe(false)
		expect(validation.cause).toBe("outcome_not_supported_by_manifest")
	}, 120_000)

	/**
	 * C22: `producerOutcome = pass` with NO retained artifacts. The CSQ-02A artifact
	 * loop executed zero iterations, so the mandatory structured-result artifact was
	 * never required. A PASS without the check's own result artifact is not evidence.
	 */
	test("C22 a PASS manifest without the mandatory structured-result artifact is refused", async () => {
		const manifestPath = await rewriteManifest("inv-c22", (manifest) => ({ ...manifest, artifacts: [] }))
		const validation = validateCommittedSubjectQualificationEvidence({
			manifestPath,
			expectation: { invocationId: "inv-c22" },
		})
		expect(validation.valid).toBe(false)
		expect(validation.cause).toBe("required_artifact_absent")
	}, 120_000)
})

/**
 * CSQ-02A-C1 / W3 — HONEST SOURCE INTEGRITY AND PUBLICATION.
 *
 * The CSQ-02A verifier iterated the COMMITTED manifest, so an extra file in the
 * materialized workspace was invisible to it, and the producer could answer `pass`
 * with `evidence: null` when the manifest could not be written. Both are corrected
 * here at the production seams.
 */
describe("W3C1 — workspace contents and evidence publication", () => {
	/**
	 * C26 — AN ADDITIONAL WORKSPACE ENTRY IS A VIOLATION. The verifier must establish
	 * that the workspace contains NOTHING BUT the committed tree, not merely that the
	 * committed files are present.
	 */
	test("C26 an unexpected file in the materialized workspace is a violation", () => {
		const repository = createRepository()
		const commitOid = commitFiles(
			repository,
			{ "src/calc.ts": CORRECT_IMPLEMENTATION, "test/calc.test.ts": TEST_FILE },
			"the correct implementation",
		)
		const resolved = resolveCommittedSubject({ repositoryRoot: repository, revision: commitOid })
		expect(resolved.kind).toBe("resolved")
		if (resolved.kind !== "resolved") return
		const materialization = materializeCommittedSubject(resolved.subject)
		expect(materialization.kind).toBe("materialized")
		if (materialization.kind !== "materialized") return
		const workspace = materialization.workspace
		try {
			// The untouched extraction is exactly the committed tree.
			const pristine = verifyMaterializedSubject(workspace)
			expect({ verified: pristine.verified, violations: pristine.violationCount }).toEqual({
				verified: true,
				violations: 0,
			})

			// An extra file the workload could have written during execution.
			fs.writeFileSync(path.join(workspace.root, "test", "smuggled.test.ts"), "// unexpected\n")
			const tampered = verifyMaterializedSubject(workspace)
			expect(tampered.verified).toBe(false)
			expect(tampered.violationCount).toBe(1)
			expect(tampered.violations).toContainEqual({ path: "test/smuggled.test.ts", kind: "unexpected" })
		} finally {
			disposeCommittedSubjectRoot(path.resolve(workspace.root, ".."))
		}
	}, 60_000)

	/**
	 * C27 — AN UNPUBLISHED RESULT IS NOT A PASS. The manifest path is occupied by a
	 * DIRECTORY, so the host's write must fail; the invocation then has no evidence
	 * and must not report success.
	 */
	test("C27 a manifest that could not be published is not a PASS", async () => {
		const repository = createRepository()
		const commitOid = commitFiles(
			repository,
			{ "src/calc.ts": CORRECT_IMPLEMENTATION, "test/calc.test.ts": TEST_FILE },
			"the correct implementation",
		)
		const evidenceDestination = fs.mkdtempSync(path.join(os.tmpdir(), "csq02a-int-pub-"))
		tempRoots.push(evidenceDestination)
		// A directory where the manifest file must be written: EISDIR, deterministically.
		fs.mkdirSync(path.join(evidenceDestination, "inv-c27.committed-subject-qualification.json"))
		const manager = new CommandJobManager({ maxExecutionDeadlineMs: 60_000, maxWaitBudgetMs: 60_000 })
		managers.push(manager)
		const result = await runCommittedSubjectQualification({
			invocationId: "inv-c27",
			taskId: "task-c27",
			repositoryRoot: repository,
			revision: commitOid,
			check: checkDefinition(),
			manager,
			evidenceDestination,
			waitBudgetMs: 60_000,
		})
		// The execution itself really succeeded...
		expect(result.execution?.exitCode).toBe(0)
		expect(result.checkResult?.tests).toBe(1)
		// ...but a claim with no published evidence is not a qualification.
		expect(result.evidence).toBeNull()
		expect(result.outcome).toBe("invalid_evidence")
		expect(result.cause).toBe("evidence_manifest_not_published")
	}, 120_000)

	/**
	 * C28 — THE RECORD NAMES ITS EXACT SCOPE. The conservation claim covers the two
	 * ENDPOINTS of the execution window; it never claims continuous integrity.
	 */
	test("C28 the source-integrity record states its narrowed scope", async () => {
		const { result } = await producePassingQualification("inv-c28")
		expect(result.outcome).toBe("pass")
		expect(result.sourceIntegrity?.scope).toBe("pre_post_endpoint_comparison")
		expect(result.sourceIntegrity?.continuousIntegrity).toBe("NOT_ESTABLISHED")
		const manifest = JSON.parse(fs.readFileSync(result.evidence?.manifestPath ?? "", "utf8")) as {
			sourceIntegrity: { scope: string; continuousIntegrity: string }
		}
		expect(manifest.sourceIntegrity.scope).toBe("pre_post_endpoint_comparison")
		expect(manifest.sourceIntegrity.continuousIntegrity).toBe("NOT_ESTABLISHED")
	}, 120_000)
})

/**
 * CSQ-02A-C1 / W5 — THE EVIDENCE TRUST BOUNDARY.
 *
 * The workload and the host share filesystem authority, so a manifest and its
 * artifacts can be edited TOGETHER and stay internally consistent. Content identity
 * is therefore not authenticity. The producer says so about itself, and a consumer
 * can only upgrade a bundle to authoritative by validating it against an anchor the
 * host recorded independently.
 */
describe("W5C1 — evidence authenticity binding", () => {
	/**
	 * C30 — EVIDENCE MODIFIED TOGETHER WITH ITS DIGESTS is either refused by a
	 * trusting-anchored consumer or explicitly classified non-authoritative.
	 */
	test("C30 evidence rewritten along with its recorded digests is not authoritative", async () => {
		const { result } = await producePassingQualification("inv-c30")
		expect(result.outcome).toBe("pass")
		// The producer never claims authenticity for its own record.
		expect(result.evidenceAuthority).toBe("NON_AUTHORITATIVE_UNBOUND")
		expect(result.evidenceAuthorityCause).toBe("workload_shares_evidence_filesystem_authority")

		const manifestPath = result.evidence?.manifestPath ?? ""
		const trustedManifestSha256 = result.evidence?.manifestSha256 ?? ""
		expect(trustedManifestSha256).toMatch(/^[0-9a-f]{64}$/)

		// Baseline: bound to the trusted anchor, the evidence IS authoritative.
		const baseline = validateCommittedSubjectQualificationEvidence({
			manifestPath,
			expectation: { manifestSha256: trustedManifestSha256 },
		})
		expect({ valid: baseline.valid, authority: baseline.authority }).toEqual({
			valid: true,
			authority: "authoritative",
		})

		// Now rewrite the artifact AND the manifest's digests for it, exactly as a
		// workload with filesystem authority could.
		const structured = result.evidence?.artifacts.find((artifact) => artifact.kind === "structured_result")
		expect(structured).toBeDefined()
		fs.appendFileSync(structured?.path ?? "", "\n<!-- rewritten together with the manifest -->\n")
		const tamperedBytes = fs.readFileSync(structured?.path ?? "")
		const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
			artifacts: { path: string; byteSize: number; sha256: string }[]
		}
		manifest.artifacts = manifest.artifacts.map((artifact) =>
			artifact.path === structured?.path
				? {
						...artifact,
						byteSize: tamperedBytes.length,
						sha256: createHash("sha256").update(tamperedBytes).digest("hex"),
					}
				: artifact,
		)
		fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)

		// Consistency alone still holds: this is exactly why it cannot be authority.
		const unbound = validateCommittedSubjectQualificationEvidence({ manifestPath })
		expect({ valid: unbound.valid, authority: unbound.authority }).toEqual({
			valid: true,
			authority: "non_authoritative",
		})

		// The anchor the workload could not rewrite refuses the rewritten bundle.
		const bound = validateCommittedSubjectQualificationEvidence({
			manifestPath,
			expectation: { manifestSha256: trustedManifestSha256 },
		})
		expect(bound.valid).toBe(false)
		expect(bound.cause).toBe("manifest_not_host_bound")
		expect(bound.authority).toBe("non_authoritative")
	}, 120_000)
})
