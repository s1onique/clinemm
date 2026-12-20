/**
 * ACT-CLINEMM-VE-BRQ-03 — W3: REAL SAME-REPOSITORY PAIRED EVIDENCE WITNESSES.
 *
 * WHAT THIS IS
 * ------------
 * One bounded disposable Git repository with REAL baseline and candidate commits in the
 * SAME repository, a frozen host-owned check definition (the incumbent committed-subject
 * Bun family), the actual `CommandJobManager`, the actual Bun junit reporter, the new
 * structured observation extraction / admission seam and the host-owned paired-evidence
 * authority.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM for every committed-subject execution (the real
 * producer materializes the real commit and runs the real runner); SYNTHETIC for the
 * report-structure and terminal-rule controls that drive the validator with constructed
 * artifact bytes.
 *
 * WHAT IT DOES NOT CLAIM
 * ----------------------
 *   - no verdict, no classification (BRQ-04), no qualification credit, no settlement;
 *   - no live model-facing behavior;
 *   - the JUnit report is workload-produced evidence: its PROVENANCE is not authenticated.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import {
	BRO_ASSURANCE_CLASS,
	type BroObservationBinding,
	type BroObservationExpectation,
	BroPairedEvidenceAuthority,
	canonicalBroCaseKey,
	corroborateBroTerminalObservation,
	extractBunJunitObservation,
} from "../task-work-ledger/baseline-relative-observation"
import {
	type CommittedSubjectCheckDefinition,
	type CommittedSubjectQualificationResult,
	defineCommittedSubjectCheck,
	runCommittedSubjectQualification,
	validateCommittedSubjectQualificationEvidence,
} from "../task-work-ledger/committed-subject-qualification"

const BUN_EXECUTABLE = (() => {
	const versions = process.versions as Record<string, string | undefined>
	if (versions.bun !== undefined) return process.execPath
	const candidates = [path.join(process.env.HOME ?? "", ".bun", "bin", "bun"), "/opt/homebrew/bin/bun", "/usr/local/bin/bun"]
	const found = candidates.find((candidate) => fs.existsSync(candidate))
	if (found === undefined) throw new Error("the BRQ-03 witnesses require a bun runtime")
	return found
})()

const CORRECT_SOURCE =
	"export function add(left: number, right: number): number {\n\treturn left + right\n}\n\nexport function mul(left: number, right: number): number {\n\treturn left * right\n}\n"
/** The SAME shape, with `mul` returning the sum: a genuine pre-existing defect. */
const DEBT_SOURCE =
	"export function add(left: number, right: number): number {\n\treturn left + right\n}\n\nexport function mul(left: number, right: number): number {\n\treturn left + right\n}\n"
/** A DIFFERENT defect: the first case fails instead of the second. */
const REPLACED_DEFECT_SOURCE =
	"export function add(left: number, right: number): number {\n\treturn left - right\n}\n\nexport function mul(left: number, right: number): number {\n\treturn left * right\n}\n"
/** The SAME failing case, a DIFFERENT failure message. */
const SHIFTED_DEFECT_SOURCE =
	"export function add(left: number, right: number): number {\n\treturn left + right\n}\n\nexport function mul(left: number, right: number): number {\n\treturn left * right + 1\n}\n"

/** The committed test file the authorized check selects: two ordinary cases. */
const TEST_FILE =
	'import { expect, test } from "bun:test"\nimport { add, mul } from "../src/calc"\n\ntest("adds", () => {\n\texpect(add(2, 3)).toBe(5)\n})\n\ntest("multiplies", () => {\n\texpect(mul(2, 3)).toBe(6)\n})\n'

/** One required case is GONE from the committed selection. */
const REMOVED_CASE_TEST_FILE =
	'import { expect, test } from "bun:test"\nimport { add } from "../src/calc"\n\ntest("adds", () => {\n\texpect(add(2, 3)).toBe(5)\n})\n'

/** One required case is SKIPPED (unexecuted). */
const SKIPPED_CASE_TEST_FILE =
	'import { expect, test } from "bun:test"\nimport { add, mul } from "../src/calc"\n\ntest("adds", () => {\n\texpect(add(2, 3)).toBe(5)\n})\n\ntest.skip("multiplies", () => {\n\texpect(mul(2, 3)).toBe(6)\n})\n'

/** An ADDITIVE passing case in the same selected file. */
const ADDITIVE_CASE_TEST_FILE = `${TEST_FILE}\ntest("adds zero", () => {\n\texpect(add(0, 0)).toBe(0)\n})\n`

/** TWO cases with the SAME logical name: duplicate case identity. */
const DUPLICATE_NAME_TEST_FILE =
	'import { expect, test } from "bun:test"\nimport { mul } from "../src/calc"\n\ntest("multiplies", () => {\n\texpect(mul(2, 3)).toBe(6)\n})\n\ntest("multiplies", () => {\n\texpect(mul(3, 3)).toBe(9)\n})\n'

/** A nested describe hierarchy and a parameterized case. */
const NESTED_TEST_FILE =
	'import { describe, expect, test } from "bun:test"\nimport { mul } from "../src/calc"\n\ndescribe("arithmetic", () => {\n\tdescribe("multiplication", () => {\n\t\ttest.each([1, 2])("scales %d", (factor: number) => {\n\t\t\texpect(mul(factor, 2)).toBe(factor * 2)\n\t\t})\n\t})\n})\n'

/** A module-level import error: the runner exits 1 and writes NO report. */
const IMPORT_ERROR_TEST_FILE =
	'import { expect, test } from "bun:test"\nimport { add } from "../src/calc"\n\nmissingSymbolThatDoesNotExist()\ntest("adds", () => {\n\texpect(add(2, 3)).toBe(5)\n})\n'

const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const savedSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

function git(cwd: string, args: readonly string[]): string {
	return execFileSync("git", [...args], { cwd, encoding: "utf8" }).trim()
}

function createRepository(): string {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "brq03-repo-"))
	tempRoots.push(root)
	git(root, ["init", "-q", "-b", "main"])
	git(root, ["config", "user.email", "brq03@example.invalid"])
	git(root, ["config", "user.name", "BRQ-03"])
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

function createManager(): CommandJobManager {
	const manager = new CommandJobManager({ maxExecutionDeadlineMs: 60_000, maxWaitBudgetMs: 60_000 })
	managers.push(manager)
	return manager
}

function evidenceRoot(): string {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "brq03-evidence-"))
	tempRoots.push(root)
	return root
}

/** The ONE frozen host-owned check definition the whole witness suite uses. */
function fixtureCheck(overrides: { maximumExecutionMs?: number } = {}): CommittedSubjectCheckDefinition {
	const definition = defineCommittedSubjectCheck({
		checkId: "brq03.fixture.bun-test.v1",
		executablePath: BUN_EXECUTABLE,
		testSelection: ["test/calc.test.ts"],
		minimumDiscoveredTests: 1,
		maximumExecutionMs: overrides.maximumExecutionMs ?? 60_000,
	})
	if (definition.kind !== "defined") throw new Error(`the fixture check was refused: ${definition.cause}`)
	return definition.check
}

beforeEach(() => {
	// ACT-CLINEMM-SEATBELT-DEFAULT-ON01: the supervisor refuses the spawn in this
	// hermetic witness; the break-glass `off` setting selects the CLASSIC supervised
	// spawn the incumbent command-job-manager witnesses use. REAL process either way.
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})

afterEach(() => {
	if (savedSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = savedSandbox
	for (const manager of managers.splice(0)) manager.dispose?.()
	for (const root of tempRoots.splice(0)) fs.rmSync(root, { recursive: true, force: true })
})

interface Observed {
	readonly result: CommittedSubjectQualificationResult
	readonly binding: BroObservationBinding | null
	readonly refusal: { readonly reason: string; readonly detail: string; readonly evidenceClass: string } | null
}

/**
 * RUN the real incumbent producer against one exact committed revision, then CAPTURE
 * the observation through the host-owned authority (the host reads the manifest and
 * artifact bytes itself).
 */
async function observe(input: {
	readonly authority: BroPairedEvidenceAuthority
	readonly repository: string
	readonly commit: string
	readonly check: CommittedSubjectCheckDefinition
	readonly invocationId: string
	readonly role: "baseline" | "subject"
}): Promise<Observed> {
	const result = await runCommittedSubjectQualification({
		invocationId: input.invocationId,
		taskId: "task-brq03",
		repositoryRoot: input.repository,
		revision: input.commit,
		check: input.check,
		manager: createManager(),
		evidenceDestination: evidenceRoot(),
		waitBudgetMs: 60_000,
	})
	if (result.evidence === null || result.execution === null) {
		throw new Error(`the producer published no evidence for ${input.invocationId}: ${result.outcome}/${result.cause}`)
	}
	const execution = result.execution
	const expectation: BroObservationExpectation = {
		role: input.role,
		invocationId: input.invocationId,
		taskId: "task-brq03",
		repositoryRoot: input.repository,
		commitOid: input.commit,
		treeOid: git(input.repository, ["rev-parse", `${input.commit}^{tree}`]),
		check: input.check,
		terminal: {
			jobId: execution.jobId,
			terminalState: execution.terminalState,
			exitCode: execution.exitCode,
			signal: execution.terminationSignal,
			timeout: execution.timeout,
			cancelled: execution.cancelled,
		},
	}
	const admission = input.authority.captureObservation({ expectation, manifestPath: result.evidence.manifestPath })
	if (admission.kind === "admitted_observation") {
		return { result, binding: admission.binding, refusal: null }
	}
	return {
		result,
		binding: null,
		refusal: { reason: admission.reason, detail: admission.detail, evidenceClass: admission.evidenceClass },
	}
}

/** Require an admitted observation and return its binding. */
function admitted(observed: Observed, label: string): BroObservationBinding {
	if (observed.binding === null) {
		throw new Error(`${label} was refused: ${observed.refusal?.reason ?? "unknown"} (${observed.refusal?.detail ?? ""})`)
	}
	return observed.binding
}

/** Require a found value, so a witness never relies on a non-null assertion. */
function expectFound<T>(value: T | undefined, label: string): T {
	if (value === undefined) throw new Error(`the witness expected ${label}`)
	return value
}

/** The manifest path of a producer result that published evidence. */
function manifestPathOf(result: CommittedSubjectQualificationResult): string {
	if (result.evidence === null) throw new Error(`the producer published no evidence: ${result.outcome}/${result.cause}`)
	return result.evidence.manifestPath
}

/** One disposable repository holding every revision this suite compares. */
function seedRepository(): { readonly repository: string; readonly commits: Record<string, string> } {
	const repository = createRepository()
	const correct = commitFiles(repository, { "src/calc.ts": CORRECT_SOURCE, "test/calc.test.ts": TEST_FILE }, "correct")
	const cleanTwin = commitFiles(
		repository,
		{ "src/README.md": "a comment-only all-pass successor\n" },
		"clean, distinct revision",
	)
	const debt = commitFiles(repository, { "src/calc.ts": DEBT_SOURCE }, "pre-existing defect")
	const debtTwin = commitFiles(
		repository,
		{ "src/README.md": "a comment-only successor\n" },
		"defect preserved, distinct revision",
	)
	const repaired = commitFiles(repository, { "src/calc.ts": CORRECT_SOURCE }, "repair")
	const replaced = commitFiles(repository, { "src/calc.ts": REPLACED_DEFECT_SOURCE }, "replaced defect")
	const shifted = commitFiles(repository, { "src/calc.ts": SHIFTED_DEFECT_SOURCE }, "same case, shifted signature")
	const removedCase = commitFiles(
		repository,
		{ "src/calc.ts": CORRECT_SOURCE, "test/calc.test.ts": REMOVED_CASE_TEST_FILE },
		"removed required case",
	)
	const skippedCase = commitFiles(
		repository,
		{ "src/calc.ts": CORRECT_SOURCE, "test/calc.test.ts": SKIPPED_CASE_TEST_FILE },
		"skipped required case",
	)
	const additive = commitFiles(
		repository,
		{ "src/calc.ts": CORRECT_SOURCE, "test/calc.test.ts": ADDITIVE_CASE_TEST_FILE },
		"authorized additive passing case",
	)
	const duplicateNames = commitFiles(repository, { "test/calc.test.ts": DUPLICATE_NAME_TEST_FILE }, "duplicate case names")
	const nested = commitFiles(
		repository,
		{ "src/calc.ts": CORRECT_SOURCE, "test/calc.test.ts": NESTED_TEST_FILE },
		"nested suites and parameterized cases",
	)
	const importError = commitFiles(
		repository,
		{ "src/calc.ts": CORRECT_SOURCE, "test/calc.test.ts": IMPORT_ERROR_TEST_FILE },
		"module import error",
	)
	return {
		repository,
		commits: {
			correct,
			cleanTwin,
			debt,
			debtTwin,
			repaired,
			replaced,
			shifted,
			removedCase,
			skippedCase,
			additive,
			duplicateNames,
			nested,
			importError,
		},
	}
}

function treeOf(repository: string, commit: string): string {
	return git(repository, ["rev-parse", `${commit}^{tree}`])
}

describe("P01/P02/P12 — real paired evidence and absolute-path conservation", () => {
	test("P01/P02 a genuine completed FALLING baseline and a distinct failing candidate are admitted as EVIDENCE; the absolute route still refuses both", async () => {
		const { repository, commits } = seedRepository()
		const check = fixtureCheck()
		const authority = new BroPairedEvidenceAuthority()

		const baselineRun = await observe({
			authority,
			repository,
			commit: commits.debt,
			check,
			invocationId: "inv-b-debt",
			role: "baseline",
		})
		const baseline = admitted(baselineRun, "baseline observation")
		expect(baselineRun.result.outcome).toBe("fail")
		expect(baseline.completion).toBe("completed_with_failures")
		expect(baseline.role).toBe("baseline")
		// Per-case canonical association: the failing case is identified by name, the
		// passing one is NOT dragged into the failure set.
		const baselineCases = baseline.observation.cases
		expect(baselineCases.map((row) => `${row.identity.file}::${row.identity.name}:${row.outcome}`)).toEqual([
			"test/calc.test.ts::adds:pass",
			"test/calc.test.ts::multiplies:fail",
		])
		const failingRow = expectFound(
			baselineCases.find((row) => row.outcome === "fail"),
			"the failing baseline case",
		)
		expect(failingRow.failure?.kind).toBe("known")
		expect(failingRow.key).toBe(canonicalBroCaseKey(failingRow.identity))

		const candidateRun = await observe({
			authority,
			repository,
			commit: commits.debtTwin,
			check,
			invocationId: "inv-c-debt-twin",
			role: "subject",
		})
		const candidate = admitted(candidateRun, "candidate observation")
		expect(candidate.completion).toBe("completed_with_failures")

		const establishment = authority.establishBaseline({ observations: [baseline] })
		expect(establishment.kind).toBe("established")
		if (establishment.kind !== "established") throw new Error("baseline not established")
		expect(establishment.epoch).toBe(1)
		expect(establishment.requiredInventory.length).toBe(2)
		expect(establishment.stability).toBe("single_observation_not_nondeterminism_proof")

		const authorization = authority.authorizeComparison({
			candidateCommitOid: commits.debtTwin,
			candidateTreeOid: treeOf(repository, commits.debtTwin),
			candidateInvocationId: "inv-c-debt-twin",
		})
		if (authorization.kind !== "authorized") throw new Error(`authorization refused: ${authorization.reason}`)
		expect(authorization.epoch).toBe(1)
		expect(authorization.revision).toBe(1)
		expect(authorization.sameSourceAsBaseline).toBe(false)

		const admission = authority.admitPairedEvidence({
			baseline,
			candidate,
			authorizationRevision: authorization.revision,
			evaluationId: authorization.evaluationId,
		})
		if (admission.kind !== "admitted") throw new Error(`pair refused: ${admission.reason} (${admission.detail})`)
		const handoff = admission.handoff
		expect(handoff.kind).toBe("admitted_pair_evidence")
		expect(handoff.inventoryPolicy).toBe("closed")
		expect(handoff.absoluteCredit).toBe("not_issued")
		expect(handoff.settlement).toBe("not_performed")
		expect(handoff.assurance).toBe(BRO_ASSURANCE_CLASS)
		expect(handoff.limits.reportProvenance).toBe("NOT_ESTABLISHED")
		// The SAME failing case with the SAME bounded signature: known_equal, never guessed.
		const failingCase = expectFound(
			handoff.cases.find((row) => row.baselineOutcome === "fail"),
			"the failing paired case",
		)
		expect(failingCase.candidateOutcome).toBe("fail")
		expect(failingCase.failureEquivalence).toBe("known_equal")
		expect(failingCase.identity.name).toBe("multiplies")
		expect(
			handoff.cases
				.filter((row) => row.baselineOutcome === "pass")
				.every((row) => row.failureEquivalence === "not_applicable"),
		).toBe(true)

		// ABSOLUTE CONSERVATION: both non-pass receipts are still refused by the
		// unchanged absolute validator, and the new path issued no pass receipt.
		const baselineAbsolute = validateCommittedSubjectQualificationEvidence({
			manifestPath: manifestPathOf(baselineRun.result),
		})
		expect(baselineAbsolute.valid).toBe(false)
		expect(baselineAbsolute.cause).toBe("outcome_not_pass")
		const candidateAbsolute = validateCommittedSubjectQualificationEvidence({
			manifestPath: manifestPathOf(candidateRun.result),
		})
		expect(candidateAbsolute.valid).toBe(false)
		expect(candidateAbsolute.cause).toBe("outcome_not_pass")
	}, 240_000)

	test("P01 clean pair: two distinct all-pass revisions admit as evidence while the clean absolute receipt stays valid", async () => {
		const { repository, commits } = seedRepository()
		const check = fixtureCheck()
		const authority = new BroPairedEvidenceAuthority()
		const baselineRun = await observe({
			authority,
			repository,
			commit: commits.correct,
			check,
			invocationId: "inv-b-clean",
			role: "baseline",
		})
		const baseline = admitted(baselineRun, "clean baseline")
		expect(baseline.completion).toBe("completed_all_pass")
		const candidateRun = await observe({
			authority,
			repository,
			commit: commits.cleanTwin,
			check,
			invocationId: "inv-c-clean-alt",
			role: "subject",
		})
		const candidate = admitted(candidateRun, "clean candidate")
		const establishment = authority.establishBaseline({ observations: [baseline] })
		if (establishment.kind !== "established") throw new Error("baseline not established")
		const authorization = authority.authorizeComparison({
			candidateCommitOid: commits.cleanTwin,
			candidateTreeOid: treeOf(repository, commits.cleanTwin),
			candidateInvocationId: "inv-c-clean-alt",
		})
		if (authorization.kind !== "authorized") throw new Error(`authorization refused: ${authorization.reason}`)
		const admission = authority.admitPairedEvidence({
			baseline,
			candidate,
			authorizationRevision: authorization.revision,
			evaluationId: authorization.evaluationId,
		})
		if (admission.kind !== "admitted") throw new Error(`pair refused: ${admission.reason}`)
		expect(admission.handoff.cases.every((row) => row.baselineOutcome === "pass" && row.candidateOutcome === "pass")).toBe(
			true,
		)
		// The incumbent absolute receipt for the SAME clean run is still valid.
		const absolute = validateCommittedSubjectQualificationEvidence({
			manifestPath: manifestPathOf(baselineRun.result),
			expectation: { commitOid: commits.correct, checkId: check.checkId, checkDefinitionDigest: check.definitionDigest },
		})
		expect(absolute.valid).toBe(true)
		expect(absolute.cause).toBeNull()
		expect(absolute.manifest?.authority.authoritativeQualificationCreditIssued).toBe(false)
	}, 240_000)
})

describe("P03/P04/P05 — debt evolution over the SAME required inventory", () => {
	test("repair, replacement and shifted signature are distinguished per case, not by aggregate count", async () => {
		const { repository, commits } = seedRepository()
		const check = fixtureCheck()
		const authority = new BroPairedEvidenceAuthority()
		const baseline = admitted(
			await observe({ authority, repository, commit: commits.debt, check, invocationId: "inv-b-debt", role: "baseline" }),
			"baseline",
		)
		const establishment = authority.establishBaseline({ observations: [baseline] })
		if (establishment.kind !== "established") throw new Error("baseline not established")

		// P03 — repair: the failing case now passes, inventory unchanged.
		const repaired = admitted(
			await observe({
				authority,
				repository,
				commit: commits.repaired,
				check,
				invocationId: "inv-c-repaired",
				role: "subject",
			}),
			"repaired candidate",
		)
		expect(repaired.completion).toBe("completed_all_pass")
		const repairedAuth = authority.authorizeComparison({
			candidateCommitOid: commits.repaired,
			candidateTreeOid: treeOf(repository, commits.repaired),
			candidateInvocationId: "inv-c-repaired",
		})
		if (repairedAuth.kind !== "authorized") throw new Error(`refused ${repairedAuth.reason}`)
		const repairedAdmission = authority.admitPairedEvidence({
			baseline,
			candidate: repaired,
			authorizationRevision: repairedAuth.revision,
			evaluationId: repairedAuth.evaluationId,
		})
		if (repairedAdmission.kind !== "admitted") throw new Error(`refused ${repairedAdmission.reason}`)
		expect(repairedAdmission.handoff.cases.filter((row) => row.candidateOutcome === "fail")).toEqual([])
		expect(
			repairedAdmission.handoff.cases.map((row) => `${row.identity.name}:${row.baselineOutcome}->${row.candidateOutcome}`),
		).toEqual(["adds:pass->pass", "multiplies:fail->pass"])

		// P04 — replaced failure: SAME aggregate failure count, DIFFERENT case identity.
		const replaced = admitted(
			await observe({
				authority,
				repository,
				commit: commits.replaced,
				check,
				invocationId: "inv-c-replaced",
				role: "subject",
			}),
			"replaced candidate",
		)
		expect(replaced.observation.counts.fail).toBe(baseline.observation.counts.fail)
		const replacedAuth = authority.authorizeComparison({
			candidateCommitOid: commits.replaced,
			candidateTreeOid: treeOf(repository, commits.replaced),
			candidateInvocationId: "inv-c-replaced",
		})
		if (replacedAuth.kind !== "authorized") throw new Error(`refused ${replacedAuth.reason}`)
		const replacedAdmission = authority.admitPairedEvidence({
			baseline,
			candidate: replaced,
			authorizationRevision: replacedAuth.revision,
			evaluationId: replacedAuth.evaluationId,
		})
		if (replacedAdmission.kind !== "admitted") throw new Error(`refused ${replacedAdmission.reason}`)
		expect(
			replacedAdmission.handoff.cases.map((row) => `${row.identity.name}:${row.baselineOutcome}->${row.candidateOutcome}`),
		).toEqual(["adds:pass->fail", "multiplies:fail->pass"])

		// P05 — same case identity, DIFFERENT bounded failure signature.
		const shifted = admitted(
			await observe({
				authority,
				repository,
				commit: commits.shifted,
				check,
				invocationId: "inv-c-shifted",
				role: "subject",
			}),
			"shifted candidate",
		)
		const shiftedAuth = authority.authorizeComparison({
			candidateCommitOid: commits.shifted,
			candidateTreeOid: treeOf(repository, commits.shifted),
			candidateInvocationId: "inv-c-shifted",
		})
		if (shiftedAuth.kind !== "authorized") throw new Error(`refused ${shiftedAuth.reason}`)
		const shiftedAdmission = authority.admitPairedEvidence({
			baseline,
			candidate: shifted,
			authorizationRevision: shiftedAuth.revision,
			evaluationId: shiftedAuth.evaluationId,
		})
		if (shiftedAdmission.kind !== "admitted") throw new Error(`refused ${shiftedAdmission.reason}`)
		const shiftedCase = expectFound(
			shiftedAdmission.handoff.cases.find((row) => row.identity.name === "multiplies"),
			"the shifted case",
		)
		expect(shiftedCase.baselineOutcome).toBe("fail")
		expect(shiftedCase.candidateOutcome).toBe("fail")
		expect(shiftedCase.baselineFailure?.kind).toBe("known")
		expect(shiftedCase.candidateFailure?.kind).toBe("known")
		expect(shiftedCase.failureEquivalence).toBe("known_different")
	}, 300_000)
})

describe("P06 — scope conservation and authorized additive extension", () => {
	test("missing, skipped and unauthorized additive cases refuse; an AUTHORIZED additive passing case is admitted", async () => {
		const { repository, commits } = seedRepository()
		const check = fixtureCheck()
		const authority = new BroPairedEvidenceAuthority()
		const baseline = admitted(
			await observe({ authority, repository, commit: commits.correct, check, invocationId: "inv-b", role: "baseline" }),
			"baseline",
		)
		const establishment = authority.establishBaseline({ observations: [baseline] })
		if (establishment.kind !== "established") throw new Error("baseline not established")
		expect(establishment.requiredInventory.length).toBe(2)

		// A required case was REMOVED from the committed selection.
		const removed = admitted(
			await observe({
				authority,
				repository,
				commit: commits.removedCase,
				check,
				invocationId: "inv-c-removed",
				role: "subject",
			}),
			"removed-case candidate",
		)
		expect(removed.observation.cases.length).toBe(1)
		const removedAuth = authority.authorizeComparison({
			candidateCommitOid: commits.removedCase,
			candidateTreeOid: treeOf(repository, commits.removedCase),
			candidateInvocationId: "inv-c-removed",
		})
		if (removedAuth.kind !== "authorized") throw new Error(`refused ${removedAuth.reason}`)
		const removedAdmission = authority.admitPairedEvidence({
			baseline,
			candidate: removed,
			authorizationRevision: removedAuth.revision,
			evaluationId: removedAuth.evaluationId,
		})
		expect(removedAdmission.kind).toBe("refused")
		if (removedAdmission.kind === "refused") expect(removedAdmission.reason).toBe("required_case_missing")

		// A required case was SKIPPED: it did not execute, so no observation is admitted.
		const skipped = await observe({
			authority,
			repository,
			commit: commits.skippedCase,
			check,
			invocationId: "inv-c-skipped",
			role: "subject",
		})
		expect(skipped.binding).toBeNull()
		expect(skipped.refusal?.reason).toBe("terminal_corroboration_refused")
		expect(skipped.refusal?.detail).toContain("report_contains_unexecuted_case")

		// An UNREVIEWED additive case in the closed inventory is refused ...
		const additive = admitted(
			await observe({ authority, repository, commit: commits.additive, check, invocationId: "inv-c-add", role: "subject" }),
			"additive candidate",
		)
		expect(additive.observation.cases.length).toBe(3)
		const closedAuth = authority.authorizeComparison({
			candidateCommitOid: commits.additive,
			candidateTreeOid: treeOf(repository, commits.additive),
			candidateInvocationId: "inv-c-add",
		})
		if (closedAuth.kind !== "authorized") throw new Error(`refused ${closedAuth.reason}`)
		expect(closedAuth.admitsNewCases).toBe(false)
		const closedAdmission = authority.admitPairedEvidence({
			baseline,
			candidate: additive,
			authorizationRevision: closedAuth.revision,
			evaluationId: closedAuth.evaluationId,
		})
		expect(closedAdmission.kind).toBe("refused")
		if (closedAdmission.kind === "refused") expect(closedAdmission.reason).toBe("unauthorized_additional_case")

		// ... and ADMITTED once the host authorizes the additive extension, with the new
		// case INCLUDED in the admitted inventory (never dropped).
		const additiveAuth = authority.authorizeComparison({
			candidateCommitOid: commits.additive,
			candidateTreeOid: treeOf(repository, commits.additive),
			candidateInvocationId: "inv-c-add",
			admitsNewCases: true,
		})
		if (additiveAuth.kind !== "authorized") throw new Error(`refused ${additiveAuth.reason}`)
		const additiveAdmission = authority.admitPairedEvidence({
			baseline,
			candidate: additive,
			authorizationRevision: additiveAuth.revision,
			evaluationId: additiveAuth.evaluationId,
		})
		if (additiveAdmission.kind !== "admitted") throw new Error(`refused ${additiveAdmission.reason}`)
		expect(additiveAdmission.handoff.inventoryPolicy).toBe("authorized_additive")
		expect(additiveAdmission.handoff.cases.length).toBe(3)
		expect(additiveAdmission.handoff.cases.map((row) => row.identity.name)).toContain("adds zero")
		expect(additiveAdmission.handoff.requiredInventory.length).toBe(2)
	}, 300_000)
})

describe("P07 — structure: nested suites, parameterized identity, duplicates, and bounded refusals", () => {
	test("nested describe + parameterized cases keep structural identity; duplicate logical keys refuse", async () => {
		const { repository, commits } = seedRepository()
		const check = fixtureCheck()
		const authority = new BroPairedEvidenceAuthority()
		const nested = admitted(
			await observe({ authority, repository, commit: commits.nested, check, invocationId: "inv-nested", role: "baseline" }),
			"nested observation",
		)
		// Ordered by canonical KEY, so the semantic order of the report is irrelevant.
		const nestedCases = nested.observation.cases
			.map((row) =>
				[`${row.identity.file}`, `[${row.identity.suitePath.join(" > ")}]`, row.identity.name, row.outcome].join("|"),
			)
			.sort()
		expect(nestedCases).toEqual([
			"test/calc.test.ts|[arithmetic > multiplication]|scales 1|pass",
			"test/calc.test.ts|[arithmetic > multiplication]|scales 2|pass",
		])
		// The canonical key is a structured digest of the exact identity.
		const first = expectFound(
			nested.observation.cases.find((row) => row.identity.name === "scales 1"),
			"the first parameterized case",
		)
		expect(first.key).toBe(
			canonicalBroCaseKey({ file: "test/calc.test.ts", suitePath: ["arithmetic", "multiplication"], name: "scales 1" }),
		)
		expect(first.key).not.toBe(
			expectFound(
				nested.observation.cases.find((row) => row.identity.name === "scales 2"),
				"the second parameterized case",
			).key,
		)

		const duplicated = await observe({
			authority,
			repository,
			commit: commits.duplicateNames,
			check,
			invocationId: "inv-dup",
			role: "subject",
		})
		expect(duplicated.binding).toBeNull()
		expect(duplicated.refusal?.reason).toBe("report_extraction_refused")
		expect(duplicated.refusal?.detail).toContain("report_case_identity_duplicate")
	}, 240_000)

	test("SYNTHETIC structure controls: an unsupported or inconsistent report can never become a partial observation", () => {
		const ok = `<?xml version="1.0" encoding="UTF-8"?>\n<testsuites name="bun test" tests="1" assertions="1" failures="0" skipped="0" time="0.01">\n  <testsuite name="test/calc.test.ts" file="test/calc.test.ts" tests="1" assertions="1" failures="0" skipped="0" time="0.01">\n    <testcase name="adds" classname="" time="0.01" file="test/calc.test.ts" line="4" assertions="1" />\n  </testsuite>\n</testsuites>\n`
		const selection = ["test/calc.test.ts"]
		expect(extractBunJunitObservation({ xml: ok, selection }).kind).toBe("extracted")
		const refused = (xml: string): string => {
			const result = extractBunJunitObservation({ xml, selection })
			return result.kind === "refused" ? result.reason : "extracted"
		}
		// Truncated / empty / not-XML.
		expect(refused(ok.slice(0, ok.length - 80))).toBe("report_not_well_formed")
		expect(refused("")).toBe("report_not_well_formed")
		expect(refused("not xml at all")).toBe("report_not_well_formed")
		expect(refused(ok.replace("<testsuites", "<testsuite").replace("</testsuites>", "</testsuite>"))).toBe(
			"report_root_unsupported",
		)
		// Unknown element.
		expect(refused(ok.replace("</testsuite>", "<system-out>x</system-out></testsuite>"))).toBe("report_element_unsupported")
		// Ambiguous case outcome: two children on one case.
		expect(refused(ok.replace('assertions="1" />', 'assertions="1"><failure message="a"/><skipped/></testcase>'))).toBe(
			"report_case_outcome_ambiguous",
		)
		// Inconsistent declared counts.
		expect(refused(ok.replace('tests="1" assertions', 'tests="2" assertions'))).toBe("report_counts_inconsistent")
		// Selection not reported.
		expect(refused(ok.replace(/test\/calc\.test\.ts/g, "test/other.test.ts"))).toBe("report_selection_mismatch")
		// Classname disagrees with the structural hierarchy.
		expect(refused(ok.replace('classname=""', 'classname="ghost"'))).toBe("report_suite_hierarchy_inconsistent")
		// Over-bound attribute.
		expect(refused(ok.replace('name="adds"', `name="${"a".repeat(500)}"`))).toBe("report_case_name_unusable")
		// No cases at all.
		expect(refused(ok.replace(/ {4}<testcase[^\n]*\n/, "").replace(/tests="1"/g, 'tests="0"'))).toBe("report_no_cases")
	})
})

describe("P08 — terminal completeness and the bounded terminal rule", () => {
	test("a module-level import error produces a non-pass manifest with NO report and is refused as runner failure, not test failure", async () => {
		const { repository, commits } = seedRepository()
		const check = fixtureCheck()
		const authority = new BroPairedEvidenceAuthority()
		const observed = await observe({
			authority,
			repository,
			commit: commits.importError,
			check,
			invocationId: "inv-importerr",
			role: "baseline",
		})
		expect(observed.binding).toBeNull()
		expect(observed.refusal?.reason).toBe("required_artifact_absent")
		// The incumbent producer recorded a truthful non-pass outcome; the absolute
		// validator refuses it.
		expect(observed.result.outcome).toBe("fail")
		const absolute = validateCommittedSubjectQualificationEvidence({ manifestPath: manifestPathOf(observed.result) })
		expect(absolute.valid).toBe(false)
		expect(absolute.cause).toBe("outcome_not_pass")
	}, 180_000)

	test("SYNTHETIC terminal controls: contradiction, runner error, unsupported exit, signal, timeout and cancellation refuse", () => {
		const report = {
			files: [],
			declared: { tests: 2, failures: 1, skipped: 0 },
			observed: { pass: 1, fail: 1, skip: 0, error: 0 },
			cases: [],
		}
		const terminal = (
			overrides: Partial<{
				jobId: string
				terminalState: string
				exitCode: number | undefined
				signal: string | undefined
				timeout: boolean
				cancelled: boolean
			}>,
		) => ({
			jobId: "job-1",
			terminalState: "exited",
			exitCode: 1 as number | undefined,
			signal: undefined as string | undefined,
			timeout: false,
			cancelled: false,
			...overrides,
		})
		const reasonOf = (value: ReturnType<typeof corroborateBroTerminalObservation>): string =>
			value.kind === "refused" ? value.reason : `corroborated:${value.completion}`

		// exit 1 with an executed failing case: corroborated as a TEST FAILURE.
		expect(reasonOf(corroborateBroTerminalObservation({ terminal: terminal({}), report }))).toBe(
			"corroborated:completed_with_failures",
		)
		// exit 0 all-pass: corroborated.
		expect(
			reasonOf(
				corroborateBroTerminalObservation({
					terminal: terminal({ exitCode: 0 }),
					report: {
						...report,
						declared: { tests: 1, failures: 0, skipped: 0 },
						observed: { pass: 1, fail: 0, skip: 0, error: 0 },
					},
				}),
			),
		).toBe("corroborated:completed_all_pass")
		// Contradictions and absences.
		expect(reasonOf(corroborateBroTerminalObservation({ terminal: terminal({ exitCode: 0 }), report }))).toBe(
			"terminal_exit_zero_with_failing_cases",
		)
		expect(
			reasonOf(
				corroborateBroTerminalObservation({
					terminal: terminal({}),
					report: {
						...report,
						declared: { tests: 2, failures: 0, skipped: 0 },
						observed: { pass: 2, fail: 0, skip: 0, error: 0 },
					},
				}),
			),
		).toBe("terminal_exit_one_without_test_failure")
		expect(reasonOf(corroborateBroTerminalObservation({ terminal: terminal({ exitCode: 2 }), report }))).toBe(
			"terminal_exit_code_unsupported",
		)
		expect(reasonOf(corroborateBroTerminalObservation({ terminal: terminal({ exitCode: undefined }), report }))).toBe(
			"terminal_exit_code_missing",
		)
		expect(reasonOf(corroborateBroTerminalObservation({ terminal: terminal({ signal: "SIGKILL" }), report }))).toBe(
			"terminal_signal_present",
		)
		expect(
			reasonOf(
				corroborateBroTerminalObservation({
					terminal: terminal({ terminalState: "deadline_exceeded", timeout: true }),
					report,
				}),
			),
		).toBe("terminal_timeout")
		expect(
			reasonOf(
				corroborateBroTerminalObservation({
					terminal: terminal({ terminalState: "cancelled", cancelled: true }),
					report,
				}),
			),
		).toBe("terminal_cancelled")
		expect(
			reasonOf(corroborateBroTerminalObservation({ terminal: terminal({ terminalState: "spawn_failed" }), report })),
		).toBe("terminal_state_not_exited")
		expect(reasonOf(corroborateBroTerminalObservation({ terminal: null, report }))).toBe("terminal_observation_unavailable")
		// Unexecuted and error cases can never join the required executed universe.
		expect(
			reasonOf(
				corroborateBroTerminalObservation({
					terminal: terminal({ exitCode: 0 }),
					report: {
						...report,
						declared: { tests: 2, failures: 0, skipped: 1 },
						observed: { pass: 1, fail: 0, skip: 1, error: 0 },
					},
				}),
			),
		).toBe("report_contains_unexecuted_case")
		expect(
			reasonOf(
				corroborateBroTerminalObservation({
					terminal: terminal({}),
					report: {
						...report,
						declared: { tests: 2, failures: 1, skipped: 0 },
						observed: { pass: 0, fail: 1, skip: 0, error: 1 },
					},
				}),
			),
		).toBe("terminal_exit_one_with_runner_error")
	})
})

describe("P09 — bounded stability policy over repeated observations", () => {
	test("two real observations of the SAME committed source agree exactly; a contradictory repeat refuses", async () => {
		const { repository, commits } = seedRepository()
		const check = fixtureCheck()
		const authority = new BroPairedEvidenceAuthority()
		const first = admitted(
			await observe({
				authority,
				repository,
				commit: commits.correct,
				check,
				invocationId: "inv-stable-1",
				role: "baseline",
			}),
			"first repeat",
		)
		const second = admitted(
			await observe({
				authority,
				repository,
				commit: commits.correct,
				check,
				invocationId: "inv-stable-2",
				role: "baseline",
			}),
			"second repeat",
		)
		// Same SOURCE, same normalized CONTENT -> same observation identity; different runs.
		expect(first.observation.observationId).toBe(second.observation.observationId)
		expect(first.jobId).not.toBe(second.jobId)
		expect(first.invocationId).not.toBe(second.invocationId)
		const stable = authority.establishBaseline({ observations: [first, second] })
		if (stable.kind !== "established") throw new Error(`refused ${stable.reason}`)
		expect(stable.stability).toBe("consistent_repeat")
		expect(stable.observationCount).toBe(2)

		// A conflicting repeat (a different committed source) can never be averaged in.
		const contradictory = admitted(
			await observe({
				authority,
				repository,
				commit: commits.debt,
				check,
				invocationId: "inv-stable-debt",
				role: "baseline",
			}),
			"contradictory repeat",
		)
		const confused = authority.establishBaseline({ observations: [first, contradictory] })
		expect(confused.kind).toBe("refused")
		if (confused.kind === "refused") expect(confused.reason).toBe("baseline_observations_inconsistent")

		// Re-using ONE observation twice is not a repeat observation.
		const duplicated = authority.establishBaseline({ observations: [first, first] })
		expect(duplicated.kind).toBe("refused")
		if (duplicated.kind === "refused") expect(duplicated.reason).toBe("baseline_observations_not_distinct")
	}, 240_000)
})

describe("P10 — evidence identity and independent host anchor", () => {
	test("an unbound, tampered or mismatched binding never yields an authorized pair", async () => {
		const { repository, commits } = seedRepository()
		const check = fixtureCheck()
		const authority = new BroPairedEvidenceAuthority()
		const baseline = admitted(
			await observe({ authority, repository, commit: commits.debt, check, invocationId: "inv-b-debt", role: "baseline" }),
			"baseline",
		)
		const candidateRun = await observe({
			authority,
			repository,
			commit: commits.debtTwin,
			check,
			invocationId: "inv-c-twin",
			role: "subject",
		})
		const candidate = admitted(candidateRun, "candidate")
		const establishment = authority.establishBaseline({ observations: [baseline] })
		if (establishment.kind !== "established") throw new Error("baseline not established")
		const authorization = authority.authorizeComparison({
			candidateCommitOid: commits.debtTwin,
			candidateTreeOid: treeOf(repository, commits.debtTwin),
			candidateInvocationId: "inv-c-twin",
		})
		if (authorization.kind !== "authorized") throw new Error(`refused ${authorization.reason}`)
		const admit = (baselineBinding: BroObservationBinding, candidateBinding: BroObservationBinding) =>
			authority.admitPairedEvidence({
				baseline: baselineBinding,
				candidate: candidateBinding,
				authorizationRevision: authorization.revision,
				evaluationId: authorization.evaluationId,
			})

		// The honest pair is admitted ...
		const honest = admit(baseline, candidate)
		if (honest.kind !== "admitted") throw new Error(`honest pair refused: ${honest.reason}`)

		// ... and an UNBOUND copy (unknown anchor) is not.
		const unboundCandidate: BroObservationBinding = {
			...candidate,
			anchor: { ...candidate.anchor, anchorId: "bro-anchor-forged-1" },
		}
		const unbound = admit(baseline, unboundCandidate)
		expect(unbound.kind).toBe("refused")
		if (unbound.kind === "refused") {
			expect(unbound.reason).toBe("observation_not_host_bound")
			expect(unbound.evidenceClass).toBe("stale_or_foreign_authority")
		}

		// A binding whose recorded observation identity no longer follows from its own
		// content is refused (same-source but substituted observation).
		const substituted: BroObservationBinding = {
			...candidate,
			observation: {
				...candidate.observation,
				cases: candidate.observation.cases.filter((row) => row.outcome === "pass"),
			},
		}
		const substitutedAdmission = admit(baseline, substituted)
		expect(substitutedAdmission.kind).toBe("refused")
		if (substitutedAdmission.kind === "refused") expect(substitutedAdmission.reason).toBe("observation_identity_mismatch")

		// The tale roles cannot be swapped.
		const swapped = admit(candidate, baseline)
		expect(swapped.kind).toBe("refused")
		if (swapped.kind === "refused") expect(swapped.reason).toBe("observation_role_mismatch")

		// CHANGED EVIDENCE CONTENT: the manifest bytes on disk are rewritten after capture.
		const manifestPath = candidate.manifestPath
		const original = fs.readFileSync(manifestPath)
		try {
			fs.writeFileSync(manifestPath, Buffer.concat([original, Buffer.from("\n")]))
			const tampered = admit(baseline, candidate)
			expect(tampered.kind).toBe("refused")
			if (tampered.kind === "refused") expect(tampered.reason).toBe("observation_not_host_bound")
		} finally {
			fs.writeFileSync(manifestPath, original)
		}

		// A DIFFERENT authorized check identity is not the same comparison.
		const otherCheckResult = defineCommittedSubjectCheck({
			checkId: "brq03.fixture.other-check.v1",
			executablePath: BUN_EXECUTABLE,
			testSelection: ["test/calc.test.ts"],
			minimumDiscoveredTests: 1,
			maximumExecutionMs: 60_000,
		})
		if (otherCheckResult.kind !== "defined") throw new Error("other check refused")
		const otherObserved = admitted(
			await observe({
				authority,
				repository,
				commit: commits.debtTwin,
				check: otherCheckResult.check,
				invocationId: "inv-c-twin",
				role: "subject",
			}),
			"other-check observation",
		)
		const incompatible = admit(baseline, otherObserved)
		expect(incompatible.kind).toBe("refused")
		if (incompatible.kind === "refused") expect(incompatible.reason).toBe("incompatible_check_or_runner")
	}, 300_000)
})

describe("P11 — current authority: epoch, supersession, replacement and fresh evaluation occurrence", () => {
	test("an old evaluation cannot settle a superseded comparison, and a new authorized comparison has a fresh evaluation identity", async () => {
		const { repository, commits } = seedRepository()
		const check = fixtureCheck()
		const authority = new BroPairedEvidenceAuthority()

		// No baseline yet: an authorization cannot be manufactured.
		const premature = authority.authorizeComparison({
			candidateCommitOid: commits.repaired,
			candidateTreeOid: treeOf(repository, commits.repaired),
			candidateInvocationId: "inv-c-pre",
		})
		expect(premature.kind).toBe("refused")
		if (premature.kind === "refused") expect(premature.reason).toBe("baseline_not_established")

		const baseline = admitted(
			await observe({ authority, repository, commit: commits.debt, check, invocationId: "inv-b-debt", role: "baseline" }),
			"baseline",
		)
		const establishment = authority.establishBaseline({ observations: [baseline] })
		if (establishment.kind !== "established") throw new Error("baseline not established")

		const repaired = admitted(
			await observe({
				authority,
				repository,
				commit: commits.repaired,
				check,
				invocationId: "inv-c-repaired",
				role: "subject",
			}),
			"repaired candidate",
		)
		const replaced = admitted(
			await observe({
				authority,
				repository,
				commit: commits.replaced,
				check,
				invocationId: "inv-c-replaced",
				role: "subject",
			}),
			"replaced candidate",
		)

		const first = authority.authorizeComparison({
			candidateCommitOid: commits.repaired,
			candidateTreeOid: treeOf(repository, commits.repaired),
			candidateInvocationId: "inv-c-repaired",
		})
		if (first.kind !== "authorized") throw new Error(`refused ${first.reason}`)

		// A candidate invocation may not reuse a baseline invocation.
		const reused = authority.authorizeComparison({
			candidateCommitOid: commits.repaired,
			candidateTreeOid: treeOf(repository, commits.repaired),
			candidateInvocationId: "inv-b-debt",
		})
		expect(reused.kind).toBe("refused")
		if (reused.kind === "refused") expect(reused.reason).toBe("candidate_invocation_not_distinct")

		// An authorization that is not the CURRENT one cannot admit anything.
		const wrongEvaluation = authority.admitPairedEvidence({
			baseline,
			candidate: repaired,
			authorizationRevision: first.revision,
			evaluationId: "bro-eval-forged-1",
		})
		expect(wrongEvaluation.kind).toBe("refused")
		if (wrongEvaluation.kind === "refused") expect(wrongEvaluation.reason).toBe("authorization_unknown")

		// SUPERSESSION: a same-epoch successor authorization mints a FRESH evaluation and
		// makes the old one unusable.
		const second = authority.authorizeComparison({
			candidateCommitOid: commits.replaced,
			candidateTreeOid: treeOf(repository, commits.replaced),
			candidateInvocationId: "inv-c-replaced",
		})
		if (second.kind !== "authorized") throw new Error(`refused ${second.reason}`)
		expect(second.epoch).toBe(first.epoch)
		expect(second.revision).toBeGreaterThan(first.revision)
		expect(second.evaluationId).not.toBe(first.evaluationId)
		const staleAdmission = authority.admitPairedEvidence({
			baseline,
			candidate: repaired,
			authorizationRevision: first.revision,
			evaluationId: first.evaluationId,
		})
		expect(staleAdmission.kind).toBe("refused")
		if (staleAdmission.kind === "refused") {
			expect(staleAdmission.reason).toBe("authorization_superseded")
			expect(staleAdmission.evidenceClass).toBe("stale_or_foreign_authority")
		}
		// A candidate that is not the authorized one is refused even under the current one.
		const wrongCandidate = authority.admitPairedEvidence({
			baseline,
			candidate: repaired,
			authorizationRevision: second.revision,
			evaluationId: second.evaluationId,
		})
		expect(wrongCandidate.kind).toBe("refused")
		if (wrongCandidate.kind === "refused") expect(wrongCandidate.reason).toBe("candidate_source_mismatch")
		// The authorized successor legitimately admits its own pair.
		const successor = authority.admitPairedEvidence({
			baseline,
			candidate: replaced,
			authorizationRevision: second.revision,
			evaluationId: second.evaluationId,
		})
		if (successor.kind !== "admitted") throw new Error(`successor refused: ${successor.reason}`)
		expect(successor.handoff.evaluationId).toBe(second.evaluationId)

		// A candidate outcome never establishes or advances the baseline.
		const before = authority.snapshot()
		expect(before.baselineObservationId).toBe(baseline.observation.observationId)
		expect(before.epoch).toBe(1)

		// IMPLICIT REPLACEMENT: an explicit fresh epoch clears the comparison.
		const cleanBaseline = admitted(
			await observe({
				authority,
				repository,
				commit: commits.correct,
				check,
				invocationId: "inv-b-replacement",
				role: "baseline",
			}),
			"replacement baseline",
		)
		const replacement = authority.replaceBaseline({ observations: [cleanBaseline] })
		if (replacement.kind !== "established") throw new Error(`refused ${replacement.reason}`)
		expect(replacement.epoch).toBe(2)
		expect(replacement.baselineObservationId).toBe(cleanBaseline.observation.observationId)
		const afterReplacement = authority.admitPairedEvidence({
			baseline: cleanBaseline,
			candidate: replaced,
			authorizationRevision: second.revision,
			evaluationId: second.evaluationId,
		})
		expect(afterReplacement.kind).toBe("refused")
		if (afterReplacement.kind === "refused") expect(afterReplacement.reason).toBe("authorization_unknown")
		const snapshot = authority.snapshot()
		expect(snapshot.currentAuthorizationRevision).toBeNull()
		expect(snapshot.supersededEvaluationIds).toContain(first.evaluationId)
		expect(snapshot.supersededEvaluationIds).toContain(second.evaluationId)

		// A fresh authorization for the new epoch admits its own pair.
		const third = authority.authorizeComparison({
			candidateCommitOid: commits.debtTwin,
			candidateTreeOid: treeOf(repository, commits.debtTwin),
			candidateInvocationId: "inv-c-twin-after-replacement",
		})
		if (third.kind !== "authorized") throw new Error(`refused ${third.reason}`)
		expect(third.epoch).toBe(2)
		expect(third.evaluationId).not.toBe(second.evaluationId)
		const debtTwin = admitted(
			await observe({
				authority,
				repository,
				commit: commits.debtTwin,
				check,
				invocationId: "inv-c-twin-after-replacement",
				role: "subject",
			}),
			"post-replacement candidate",
		)
		const fresh = authority.admitPairedEvidence({
			baseline: cleanBaseline,
			candidate: debtTwin,
			authorizationRevision: third.revision,
			evaluationId: third.evaluationId,
		})
		if (fresh.kind !== "admitted") throw new Error(`fresh pair refused: ${fresh.reason}`)
		expect(fresh.handoff.epoch).toBe(2)
		expect(fresh.handoff.evaluationId).toBe(third.evaluationId)

		// A stale-epoch baseline binding cannot be admitted under the new epoch.
		const staleBaseline = authority.admitPairedEvidence({
			baseline,
			candidate: debtTwin,
			authorizationRevision: third.revision,
			evaluationId: third.evaluationId,
		})
		expect(staleBaseline.kind).toBe("refused")
		if (staleBaseline.kind === "refused") expect(staleBaseline.reason).toBe("baseline_observation_mismatch")
	}, 360_000)
})
