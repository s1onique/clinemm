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
	type BroCandidateLaunchObservation,
	type BroCandidateLaunchResult,
	type BroComparisonAuthorization,
	type BroObservationBinding,
	type BroObservationExpectation,
	type BroObservedTerminalFact,
	BroPairedEvidenceAuthority,
	canonicalBroCaseKey,
	computeBroObservationId,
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

/**
 * ACT-CLINEMM-VE-BRQ-04-C3-C1: the obligation association BOUND to the comparison
 * authorization before the candidate evaluation (BRQ-03-C1 fixture values).
 */
const BRQ03_OBLIGATION = {
	taskId: "task-brq03-c1",
	sessionId: "session-brq03-c1",
	itemId: "brq03-rel-1",
	conditionId: "cond:brq03 binding",
	requestRevision: 1,
} as const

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

/** Observed terminal facts of a real producer result. */
function terminalFactsOf(result: CommittedSubjectQualificationResult): BroObservedTerminalFact {
	const execution = result.execution
	if (execution === null) throw new Error(`the producer observed no execution: ${result.outcome}/${result.cause}`)
	return {
		jobId: execution.jobId,
		terminalState: execution.terminalState,
		exitCode: execution.exitCode,
		signal: execution.terminationSignal,
		timeout: execution.timeout,
		cancelled: execution.cancelled,
	}
}

/** RUN the real incumbent producer against one exact committed revision. */
async function produce(input: {
	readonly repository: string
	readonly commit: string
	readonly check: CommittedSubjectCheckDefinition
	readonly invocationId: string
}): Promise<CommittedSubjectQualificationResult> {
	return runCommittedSubjectQualification({
		invocationId: input.invocationId,
		taskId: "task-brq03",
		repositoryRoot: input.repository,
		revision: input.commit,
		check: input.check,
		manager: createManager(),
		evidenceDestination: evidenceRoot(),
		waitBudgetMs: 60_000,
	})
}

/**
 * RUN the real incumbent producer for a BASELINE revision, then CAPTURE the baseline
 * observation through the host-owned authority (the host reads the manifest and
 * artifact bytes itself). A baseline is established before any comparison exists.
 */
async function observe(input: {
	readonly authority: BroPairedEvidenceAuthority
	readonly repository: string
	readonly commit: string
	readonly check: CommittedSubjectCheckDefinition
	readonly invocationId: string
}): Promise<Observed> {
	const result = await produce(input)
	if (result.evidence === null || result.execution === null) {
		throw new Error(`the producer published no evidence for ${input.invocationId}: ${result.outcome}/${result.cause}`)
	}
	const expectation: BroObservationExpectation = {
		role: "baseline",
		invocationId: input.invocationId,
		taskId: "task-brq03",
		repositoryRoot: input.repository,
		commitOid: input.commit,
		treeOid: git(input.repository, ["rev-parse", `${input.commit}^{tree}`]),
		check: input.check,
		terminal: terminalFactsOf(result),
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

type AuthorizedComparison = Extract<BroComparisonAuthorization, { readonly kind: "authorized" }>

/** AUTHORIZE one exact candidate comparison (mints a fresh evaluation BEFORE launch). */
function authorizeCandidate(input: {
	readonly authority: BroPairedEvidenceAuthority
	readonly repository: string
	readonly commit: string
	readonly invocationId: string
	readonly admitsNewCases?: boolean
	readonly requiredAssurance?: string
}): AuthorizedComparison {
	const authorization = input.authority.authorizeComparison({
		obligation: BRQ03_OBLIGATION,
		candidateCommitOid: input.commit,
		candidateTreeOid: treeOf(input.repository, input.commit),
		candidateInvocationId: input.invocationId,
		admitsNewCases: input.admitsNewCases === true,
		requiredAssurance: input.requiredAssurance,
	})
	if (authorization.kind !== "authorized") {
		throw new Error(`authorization refused: ${authorization.reason} (${authorization.detail})`)
	}
	return authorization
}

/** LAUNCH the authorized candidate through the host-owned launch occurrence adapter. */
async function launchCandidate(input: {
	readonly authority: BroPairedEvidenceAuthority
	readonly repository: string
	readonly check: CommittedSubjectCheckDefinition
	readonly authorization: AuthorizedComparison
}): Promise<BroCandidateLaunchResult> {
	return input.authority.launchAuthorizedCandidate({
		authorizationRevision: input.authorization.revision,
		evaluationId: input.authorization.evaluationId,
		repositoryRoot: input.repository,
		taskId: "task-brq03",
		check: input.check,
		manager: createManager(),
		evidenceDestination: evidenceRoot(),
		waitBudgetMs: 60_000,
	})
}

interface CandidateObserved {
	readonly authorization: AuthorizedComparison
	readonly binding: BroObservationBinding
	readonly result: CommittedSubjectQualificationResult
	readonly launch: BroCandidateLaunchObservation
}

/** AUTHORIZE then LAUNCH one candidate (actual execution begins under the authorization). */
async function authorizedCandidate(input: {
	readonly authority: BroPairedEvidenceAuthority
	readonly repository: string
	readonly commit: string
	readonly check: CommittedSubjectCheckDefinition
	readonly invocationId: string
	readonly admitsNewCases?: boolean
}): Promise<CandidateObserved> {
	const authorization = authorizeCandidate(input)
	const launched = await launchCandidate({
		authority: input.authority,
		repository: input.repository,
		check: input.check,
		authorization,
	})
	if (launched.kind !== "captured") {
		throw new Error(`candidate launch refused: ${launched.reason} (${launched.detail})`)
	}
	return { authorization, binding: launched.binding, result: launched.result, launch: launched.launch }
}

/** ADMIT the ordered pair under the exact authorization that launched the candidate. */
function admitPair(input: {
	readonly authority: BroPairedEvidenceAuthority
	readonly baseline: BroObservationBinding
	readonly candidate: BroObservationBinding
	readonly authorization: AuthorizedComparison
}) {
	return input.authority.admitPairedEvidence({
		baseline: input.baseline,
		candidate: input.candidate,
		authorizationRevision: input.authorization.revision,
		evaluationId: input.authorization.evaluationId,
	})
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

		const establishment = authority.establishBaseline({ observations: [baseline] })
		expect(establishment.kind).toBe("established")
		if (establishment.kind !== "established") throw new Error("baseline not established")
		expect(establishment.epoch).toBe(1)
		expect(establishment.requiredInventory.length).toBe(2)
		expect(establishment.stability).toBe("single_observation_not_nondeterminism_proof")

		// CAUSAL ORDER: authorize the comparison BEFORE the candidate is launched.
		const candidateRun = await authorizedCandidate({
			authority,
			repository,
			commit: commits.debtTwin,
			check,
			invocationId: "inv-c-debt-twin",
		})
		const { authorization, launch } = candidateRun
		const candidate = candidateRun.binding
		expect(candidate.completion).toBe("completed_with_failures")
		expect(authorization.epoch).toBe(1)
		expect(authorization.revision).toBe(1)
		expect(authorization.sameSourceAsBaseline).toBe(false)
		expect(launch.launchEventSequence).toBeGreaterThan(authorization.authorizedEventSequence)
		expect(launch.capturedEventSequence).toBeGreaterThan(launch.launchEventSequence)

		const admission = admitPair({ authority, baseline, candidate, authorization })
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
		})
		const baseline = admitted(baselineRun, "clean baseline")
		expect(baseline.completion).toBe("completed_all_pass")
		const establishment = authority.establishBaseline({ observations: [baseline] })
		if (establishment.kind !== "established") throw new Error("baseline not established")
		const candidateRun = await authorizedCandidate({
			authority,
			repository,
			commit: commits.cleanTwin,
			check,
			invocationId: "inv-c-clean-alt",
		})
		const { authorization } = candidateRun
		const candidate = candidateRun.binding
		const admission = admitPair({ authority, baseline, candidate, authorization })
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
			await observe({ authority, repository, commit: commits.debt, check, invocationId: "inv-b-debt" }),
			"baseline",
		)
		const establishment = authority.establishBaseline({ observations: [baseline] })
		if (establishment.kind !== "established") throw new Error("baseline not established")

		// P03 — repair: the failing case now passes, inventory unchanged.
		const repairedRun = await authorizedCandidate({
			authority,
			repository,
			commit: commits.repaired,
			check,
			invocationId: "inv-c-repaired",
		})
		const repaired = repairedRun.binding
		expect(repaired.completion).toBe("completed_all_pass")
		const repairedAdmission = admitPair({
			authority,
			baseline,
			candidate: repaired,
			authorization: repairedRun.authorization,
		})
		if (repairedAdmission.kind !== "admitted") throw new Error(`refused ${repairedAdmission.reason}`)
		expect(repairedAdmission.handoff.cases.filter((row) => row.candidateOutcome === "fail")).toEqual([])
		expect(
			repairedAdmission.handoff.cases.map((row) => `${row.identity.name}:${row.baselineOutcome}->${row.candidateOutcome}`),
		).toEqual(["adds:pass->pass", "multiplies:fail->pass"])

		// P04 — replaced failure: SAME aggregate failure count, DIFFERENT case identity.
		const replacedRun = await authorizedCandidate({
			authority,
			repository,
			commit: commits.replaced,
			check,
			invocationId: "inv-c-replaced",
		})
		const replaced = replacedRun.binding
		expect(replaced.observation.counts.fail).toBe(baseline.observation.counts.fail)
		const replacedAdmission = admitPair({
			authority,
			baseline,
			candidate: replaced,
			authorization: replacedRun.authorization,
		})
		if (replacedAdmission.kind !== "admitted") throw new Error(`refused ${replacedAdmission.reason}`)
		expect(
			replacedAdmission.handoff.cases.map((row) => `${row.identity.name}:${row.baselineOutcome}->${row.candidateOutcome}`),
		).toEqual(["adds:pass->fail", "multiplies:fail->pass"])

		// P05 — same case identity, DIFFERENT bounded failure signature.
		const shiftedRun = await authorizedCandidate({
			authority,
			repository,
			commit: commits.shifted,
			check,
			invocationId: "inv-c-shifted",
		})
		const shifted = shiftedRun.binding
		const shiftedAdmission = admitPair({
			authority,
			baseline,
			candidate: shifted,
			authorization: shiftedRun.authorization,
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
			await observe({ authority, repository, commit: commits.correct, check, invocationId: "inv-b" }),
			"baseline",
		)
		const establishment = authority.establishBaseline({ observations: [baseline] })
		if (establishment.kind !== "established") throw new Error("baseline not established")
		expect(establishment.requiredInventory.length).toBe(2)

		// A required case was REMOVED from the committed selection.
		const removedRun = await authorizedCandidate({
			authority,
			repository,
			commit: commits.removedCase,
			check,
			invocationId: "inv-c-removed",
		})
		const removed = removedRun.binding
		expect(removed.observation.cases.length).toBe(1)
		const removedAdmission = admitPair({
			authority,
			baseline,
			candidate: removed,
			authorization: removedRun.authorization,
		})
		expect(removedAdmission.kind).toBe("refused")
		if (removedAdmission.kind === "refused") expect(removedAdmission.reason).toBe("required_case_missing")

		// A required case was SKIPPED: it did not execute, so no observation is admitted.
		const skippedAuth = authorizeCandidate({
			authority,
			repository,
			commit: commits.skippedCase,
			invocationId: "inv-c-skipped",
		})
		const skipped = await launchCandidate({ authority, repository, check, authorization: skippedAuth })
		expect(skipped.kind).toBe("refused")
		if (skipped.kind === "refused") {
			expect(skipped.stage).toBe("capture")
			expect(skipped.reason).toBe("terminal_corroboration_refused")
			expect(skipped.detail).toContain("report_contains_unexecuted_case")
		}

		// An UNREVIEWED additive case in the closed inventory is refused ...
		const additiveClosedRun = await authorizedCandidate({
			authority,
			repository,
			commit: commits.additive,
			check,
			invocationId: "inv-c-add",
		})
		const additive = additiveClosedRun.binding
		expect(additive.observation.cases.length).toBe(3)
		expect(additiveClosedRun.authorization.admitsNewCases).toBe(false)
		const closedAdmission = admitPair({
			authority,
			baseline,
			candidate: additive,
			authorization: additiveClosedRun.authorization,
		})
		expect(closedAdmission.kind).toBe("refused")
		if (closedAdmission.kind === "refused") expect(closedAdmission.reason).toBe("unauthorized_additional_case")

		// ... and ADMITTED once the host authorizes the additive extension, with the new
		// case INCLUDED in the admitted inventory (never dropped). A fresh authorization
		// requires a FRESH launched occurrence.
		const additiveOpenRun = await authorizedCandidate({
			authority,
			repository,
			commit: commits.additive,
			check,
			invocationId: "inv-c-add-open",
			admitsNewCases: true,
		})
		const additiveAdmission = admitPair({
			authority,
			baseline,
			candidate: additiveOpenRun.binding,
			authorization: additiveOpenRun.authorization,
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
			await observe({ authority, repository, commit: commits.nested, check, invocationId: "inv-nested" }),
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
			await observe({ authority, repository, commit: commits.debt, check, invocationId: "inv-b-debt" }),
			"baseline",
		)
		const establishment = authority.establishBaseline({ observations: [baseline] })
		if (establishment.kind !== "established") throw new Error("baseline not established")
		// CAUSAL ORDER: the candidate execution begins under the authorization.
		const candidateRun = await authorizedCandidate({
			authority,
			repository,
			commit: commits.debtTwin,
			check,
			invocationId: "inv-c-twin",
		})
		const { authorization } = candidateRun
		const candidate = candidateRun.binding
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
		// Restored bytes: the authoritative original pair is admitted again.
		const restored = admit(baseline, candidate)
		if (restored.kind !== "admitted") throw new Error(`restored pair refused: ${restored.reason}`)

		// A DIFFERENT authorized check identity is not the same comparison: the launch
		// adapter refuses it before any candidate execution.
		const otherCheckResult = defineCommittedSubjectCheck({
			checkId: "brq03.fixture.other-check.v1",
			executablePath: BUN_EXECUTABLE,
			testSelection: ["test/calc.test.ts"],
			minimumDiscoveredTests: 1,
			maximumExecutionMs: 60_000,
		})
		if (otherCheckResult.kind !== "defined") throw new Error("other check refused")
		const otherLaunch = await launchCandidate({
			authority,
			repository,
			check: otherCheckResult.check,
			authorization,
		})
		expect(otherLaunch.kind).toBe("refused")
		if (otherLaunch.kind === "refused") {
			expect(otherLaunch.stage).toBe("authorization")
			expect(otherLaunch.reason).toBe("incompatible_check_or_runner")
		}
	}, 300_000)
})

describe("P11 — current authority: epoch, supersession, replacement and fresh evaluation occurrence", () => {
	test("an old evaluation cannot settle a superseded comparison, and a new authorized comparison has a fresh evaluation identity", async () => {
		const { repository, commits } = seedRepository()
		const check = fixtureCheck()
		const authority = new BroPairedEvidenceAuthority()

		// No baseline yet: an authorization cannot be manufactured.
		const premature = authority.authorizeComparison({
		obligation: BRQ03_OBLIGATION,
			candidateCommitOid: commits.repaired,
			candidateTreeOid: treeOf(repository, commits.repaired),
			candidateInvocationId: "inv-c-pre",
		})
		expect(premature.kind).toBe("refused")
		if (premature.kind === "refused") expect(premature.reason).toBe("baseline_not_established")

		const baseline = admitted(
			await observe({ authority, repository, commit: commits.debt, check, invocationId: "inv-b-debt" }),
			"baseline",
		)
		const establishment = authority.establishBaseline({ observations: [baseline] })
		if (establishment.kind !== "established") throw new Error("baseline not established")

		// FIRST authorized comparison: authorize BEFORE the candidate is launched.
		const first = authorizeCandidate({
			authority,
			repository,
			commit: commits.repaired,
			invocationId: "inv-c-repaired",
		})

		// A candidate invocation may not reuse a baseline invocation.
		const reused = authority.authorizeComparison({
		obligation: BRQ03_OBLIGATION,
			candidateCommitOid: commits.repaired,
			candidateTreeOid: treeOf(repository, commits.repaired),
			candidateInvocationId: "inv-b-debt",
		})
		expect(reused.kind).toBe("refused")
		if (reused.kind === "refused") expect(reused.reason).toBe("candidate_invocation_not_distinct")

		// Launch the authorized candidate under the FIRST evaluation occurrence.
		const firstLaunch = await launchCandidate({ authority, repository, check, authorization: first })
		if (firstLaunch.kind !== "captured") throw new Error(`first launch refused: ${firstLaunch.reason}`)
		const repaired = firstLaunch.binding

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
		const second = authorizeCandidate({
			authority,
			repository,
			commit: commits.replaced,
			invocationId: "inv-c-replaced",
		})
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
		// The authorized successor must launch its OWN fresh occurrence and then admit.
		const secondLaunch = await launchCandidate({ authority, repository, check, authorization: second })
		if (secondLaunch.kind !== "captured") throw new Error(`second launch refused: ${secondLaunch.reason}`)
		const replaced = secondLaunch.binding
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

		// A fresh authorization for the new epoch admits its own pair, launched under
		// that fresh occurrence.
		const third = authorizeCandidate({
			authority,
			repository,
			commit: commits.debtTwin,
			invocationId: "inv-c-twin-after-replacement",
		})
		expect(third.epoch).toBe(2)
		expect(third.evaluationId).not.toBe(second.evaluationId)
		const thirdLaunch = await launchCandidate({ authority, repository, check, authorization: third })
		if (thirdLaunch.kind !== "captured") throw new Error(`third launch refused: ${thirdLaunch.reason}`)
		const debtTwin = thirdLaunch.binding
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

describe("C1 — observation binding and evaluation occurrence conservation (G01–G12)", () => {
	test("G01/G12 real clean pair: canonical bindings conserved, authorize<launch<capture<admission, no credit or settlement", async () => {
		const { repository, commits } = seedRepository()
		const check = fixtureCheck()
		const authority = new BroPairedEvidenceAuthority()
		const baseline = admitted(
			await observe({ authority, repository, commit: commits.correct, check, invocationId: "inv-b-c1-clean" }),
			"baseline",
		)
		const establishment = authority.establishBaseline({ observations: [baseline] })
		if (establishment.kind !== "established") throw new Error("baseline not established")
		const run = await authorizedCandidate({
			authority,
			repository,
			commit: commits.cleanTwin,
			check,
			invocationId: "inv-c-c1-clean",
		})
		const { authorization, launch } = run
		const candidate = run.binding
		// HOST-OBSERVED ORDER: authorization, then actual launch, then capture.
		expect(authorization.authorizedEventSequence).toBeLessThan(launch.launchEventSequence)
		expect(launch.launchEventSequence).toBeLessThan(launch.capturedEventSequence)
		expect(launch.evaluationId).toBe(authorization.evaluationId)
		expect(launch.authorizationRevision).toBe(authorization.revision)
		expect(launch.invocationId).toBe(authorization.candidateInvocationId)
		expect(launch.jobId).toBe(run.result.execution?.jobId)
		expect(launch.anchorId).toBe(candidate.anchor.anchorId)
		expect(launch.observationId).toBe(candidate.observation.observationId)
		expect(launch.capturedEventSequence).toBe(candidate.capturedEventSequence)
		const admission = admitPair({ authority, baseline, candidate, authorization })
		if (admission.kind !== "admitted") throw new Error(`pair refused: ${admission.reason} (${admission.detail})`)
		const handoff = admission.handoff
		expect(handoff.admissionEventSequence).toBeGreaterThan(launch.capturedEventSequence)
		expect(handoff.evaluationId).toBe(authorization.evaluationId)
		expect(handoff.epoch).toBe(establishment.epoch)
		// CANONICAL CONSERVATION: the handoff carries the EXACT host-recorded bindings.
		expect(handoff.baseline).toBe(baseline)
		expect(handoff.candidate).toBe(candidate)
		expect(Object.isFrozen(handoff)).toBe(true)
		expect(Object.isFrozen(handoff.baseline)).toBe(true)
		expect(Object.isFrozen(handoff.baseline.observation)).toBe(true)
		expect(Object.isFrozen(handoff.cases)).toBe(true)
		// NO CREDIT, NO SETTLEMENT, NO FEATURE ACTIVATION.
		expect(handoff.absoluteCredit).toBe("not_issued")
		expect(handoff.settlement).toBe("not_performed")
		expect(handoff.assurance).toBe(BRO_ASSURANCE_CLASS)
	}, 240_000)

	test("G03 binding guards: changed/unbound canonical binding fields refuse; the authoritative original still admits", async () => {
		const { repository, commits } = seedRepository()
		const check = fixtureCheck()
		const authority = new BroPairedEvidenceAuthority()
		const baseline = admitted(
			await observe({ authority, repository, commit: commits.debt, check, invocationId: "inv-b-g03" }),
			"baseline",
		)
		const establishment = authority.establishBaseline({ observations: [baseline] })
		if (establishment.kind !== "established") throw new Error("baseline not established")
		const run = await authorizedCandidate({
			authority,
			repository,
			commit: commits.debtTwin,
			check,
			invocationId: "inv-c-g03",
		})
		const { authorization } = run
		const candidate = run.binding

		const expectRefused = (
			binding: BroObservationBinding,
			reason: "observation_not_host_bound" | "observation_identity_mismatch",
		) => {
			const admission = admitPair({ authority, baseline, candidate: binding, authorization })
			expect(admission.kind).toBe("refused")
			if (admission.kind === "refused") {
				expect(admission.reason).toBe(reason)
				expect(admission.evidenceClass).toBe("stale_or_foreign_authority")
			}
		}

		// (a) an anchor id the host never recorded.
		expectRefused(
			{ ...candidate, anchor: { ...candidate.anchor, anchorId: "bro-anchor-forged-1" } },
			"observation_not_host_bound",
		)
		// (b) a SELF-CONSISTENT forged observation: recomputed observation id over content
		// the host never observed (the R-A1 defect shape).
		const { observationId: _ignoredId, ...restContent } = candidate.observation
		const forgedNoId = { ...restContent, subjectContentDigest: "0".repeat(64) }
		const forgedContent: BroObservationBinding = {
			...candidate,
			observation: { ...forgedNoId, observationId: computeBroObservationId(forgedNoId) },
		}
		expectRefused(forgedContent, "observation_not_host_bound")
		// (c) a changed binding field: the job identity.
		expectRefused({ ...candidate, jobId: "foreign-job-id" }, "observation_not_host_bound")
		// (d) changed host-observed terminal facts.
		expectRefused(
			{
				...candidate,
				terminal: { ...candidate.terminal, exitCode: candidate.terminal.exitCode === 1 ? 0 : 1 },
			},
			"observation_not_host_bound",
		)
		// (e) an observation identity that does not follow from its own content.
		expectRefused(
			{ ...candidate, observation: { ...candidate.observation, observationId: "0".repeat(64) } },
			"observation_identity_mismatch",
		)

		// POSITIVE CONTROL: holding every unrelated condition fixed, the exact canonical
		// binding is still usable.
		const admittedPair = admitPair({ authority, baseline, candidate, authorization })
		if (admittedPair.kind !== "admitted") {
			throw new Error(`authoritative original refused: ${admittedPair.reason} (${admittedPair.detail})`)
		}
		expect(admittedPair.handoff.candidate).toBe(candidate)
	}, 240_000)
})

describe("C1 — retained evidence, owned state and evaluation occurrence conservation", () => {
	test("G04 retained evidence: changed or missing manifest/structured artifact refuses; restored bytes admit", async () => {
		const { repository, commits } = seedRepository()
		const check = fixtureCheck()
		const authority = new BroPairedEvidenceAuthority()
		const baseline = admitted(
			await observe({ authority, repository, commit: commits.debt, check, invocationId: "inv-b-g04" }),
			"baseline",
		)
		const establishment = authority.establishBaseline({ observations: [baseline] })
		if (establishment.kind !== "established") throw new Error("baseline not established")
		const run = await authorizedCandidate({
			authority,
			repository,
			commit: commits.debtTwin,
			check,
			invocationId: "inv-c-g04",
		})
		const { authorization } = run
		const candidate = run.binding
		const expectRefused = (label: string) => {
			const admission = admitPair({ authority, baseline, candidate, authorization })
			expect(admission.kind, label).toBe("refused")
			if (admission.kind === "refused") {
				expect(admission.reason, label).toBe("observation_not_host_bound")
				expect(admission.evidenceClass, label).toBe("stale_or_foreign_authority")
			}
		}
		// (1) manifest bytes changed after capture.
		const manifestPath = candidate.manifestPath
		const manifestBytes = fs.readFileSync(manifestPath)
		try {
			fs.writeFileSync(manifestPath, Buffer.concat([manifestBytes, Buffer.from("\n")]))
			expectRefused("manifest bytes changed")
		} finally {
			fs.writeFileSync(manifestPath, manifestBytes)
		}
		// (2) structured artifact bytes changed while the manifest bytes are intact (R-A2).
		const artifactPath = candidate.anchor.structuredArtifactPath
		const artifactBytes = fs.readFileSync(artifactPath)
		try {
			fs.writeFileSync(artifactPath, Buffer.concat([artifactBytes, Buffer.from("\n")]))
			expectRefused("structured artifact bytes changed")
		} finally {
			fs.writeFileSync(artifactPath, artifactBytes)
		}
		// (3) manifest missing.
		const movedManifest = `${manifestPath}.moved`
		fs.renameSync(manifestPath, movedManifest)
		try {
			expectRefused("manifest missing")
		} finally {
			fs.renameSync(movedManifest, manifestPath)
		}
		// (4) structured artifact missing.
		const movedArtifact = `${artifactPath}.moved`
		fs.renameSync(artifactPath, movedArtifact)
		try {
			expectRefused("structured artifact missing")
		} finally {
			fs.renameSync(movedArtifact, artifactPath)
		}
		// (5) original intact bytes: the authoritative pair admits.
		const restored = admitPair({ authority, baseline, candidate, authorization })
		if (restored.kind !== "admitted") throw new Error(`restored pair refused: ${restored.reason} (${restored.detail})`)
	}, 240_000)
})

describe("C1 — owned state conservation (G05)", () => {
	test("G05 returned snapshots, inventories, authorizations, launch views and handoffs cannot mutate authority state", async () => {
		const { repository, commits } = seedRepository()
		const check = fixtureCheck()
		const authority = new BroPairedEvidenceAuthority()
		const baseline = admitted(
			await observe({ authority, repository, commit: commits.correct, check, invocationId: "inv-b-g05" }),
			"baseline",
		)
		const establishment = authority.establishBaseline({ observations: [baseline] })
		if (establishment.kind !== "established") throw new Error("baseline not established")
		const before = authority.snapshot()
		// (1) returned inventory views are copies, not owned storage.
		;(establishment.requiredInventory as string[]).push("injected-establishment-key")
		const snapshotView = authority.snapshot()
		;(snapshotView.requiredInventory as string[]).push("injected-snapshot-key")
		;(snapshotView.supersededEvaluationIds as string[]).push("injected-eval")
		;(snapshotView.admittedPairEventSequences as number[]).push(999)
		expect(authority.snapshot().requiredInventory).toEqual(before.requiredInventory)
		expect(authority.snapshot().requiredInventory).not.toContain("injected-establishment-key")
		expect(authority.snapshot().requiredInventory).not.toContain("injected-snapshot-key")
		expect(authority.snapshot().supersededEvaluationIds).toEqual([])
		expect(authority.snapshot().admittedPairEventSequences).toEqual([])
		// (2) captured bindings are deep-frozen: identity and terminal facts are immutable.
		const identityBefore = baseline.observation.observationId
		expect(Object.isFrozen(baseline)).toBe(true)
		expect(Object.isFrozen(baseline.observation)).toBe(true)
		expect(Object.isFrozen(baseline.observation.cases)).toBe(true)
		expect(Object.isFrozen(baseline.terminal)).toBe(true)
		expect(() => {
			;(baseline as { jobId: string }).jobId = "forged-job"
		}).toThrow(TypeError)
		expect(() => {
			;(baseline.observation as { observationId: string }).observationId = "forged-observation"
		}).toThrow(TypeError)
		expect(baseline.observation.observationId).toBe(identityBefore)
		// (3) the returned authorization inventory is a copy.
		const run = await authorizedCandidate({
			authority,
			repository,
			commit: commits.cleanTwin,
			check,
			invocationId: "inv-c-g05",
		})
		;(run.authorization.requiredInventory as string[]).push("injected-authorization-key")
		expect(authority.snapshot().requiredInventory).toEqual(before.requiredInventory)
		// (4) the launch view is a frozen copy of host-observed facts.
		expect(Object.isFrozen(run.launch)).toBe(true)
		expect(Object.isFrozen(run.launch.terminal)).toBe(true)
		expect(() => {
			;(run.launch as { jobId: string }).jobId = "forged-launch-job"
		}).toThrow(TypeError)
		expect(run.launch.jobId).toBe(run.result.execution?.jobId)
		// (5) the admitted handoff and its bindings are frozen copies.
		const admission = admitPair({ authority, baseline, candidate: run.binding, authorization: run.authorization })
		if (admission.kind !== "admitted") throw new Error(`pair refused: ${admission.reason}`)
		const handoff = admission.handoff
		expect(Object.isFrozen(handoff)).toBe(true)
		expect(Object.isFrozen(handoff.baseline)).toBe(true)
		expect(Object.isFrozen(handoff.candidate)).toBe(true)
		expect(Object.isFrozen(handoff.cases)).toBe(true)
		expect(() => {
			;(handoff as { absoluteCredit: string }).absoluteCredit = "issued"
		}).toThrow(TypeError)
		expect(handoff.absoluteCredit).toBe("not_issued")
	}, 240_000)
})

describe("C1 — evaluation occurrence conservation (G06–G08)", () => {
	test("G06/NEG-ORIGINAL-P10 a candidate executed BEFORE authorization cannot be captured or admitted as the authorized occurrence", async () => {
		const { repository, commits } = seedRepository()
		const check = fixtureCheck()
		const authority = new BroPairedEvidenceAuthority()
		const baseline = admitted(
			await observe({ authority, repository, commit: commits.debt, check, invocationId: "inv-b-g06" }),
			"baseline",
		)
		// THE ORIGINAL INCORRECT BRQ-03 P10 ORDER: the candidate actually executes BEFORE
		// any comparison authorization exists.
		const priorResult = await produce({
			repository,
			commit: commits.debtTwin,
			check,
			invocationId: "inv-c-g06-prior",
		})
		if (priorResult.evidence === null || priorResult.execution === null) {
			throw new Error(`the prior candidate did not execute: ${priorResult.outcome}/${priorResult.cause}`)
		}
		const priorManifestPath = manifestPathOf(priorResult)
		const priorTerminal = terminalFactsOf(priorResult)
		const establishment = authority.establishBaseline({ observations: [baseline] })
		if (establishment.kind !== "established") throw new Error("baseline not established")
		const authorization = authorizeCandidate({
			authority,
			repository,
			commit: commits.debtTwin,
			invocationId: "inv-c-g06-prior",
		})
		// BARE SUBJECT CAPTURE is refused: no authorized launch occurrence produced this run.
		const priorExpectation: BroObservationExpectation = {
			role: "subject",
			invocationId: "inv-c-g06-prior",
			taskId: "task-brq03",
			repositoryRoot: repository,
			commitOid: commits.debtTwin,
			treeOid: treeOf(repository, commits.debtTwin),
			check,
			terminal: priorTerminal,
			assurance: BRO_ASSURANCE_CLASS,
		}
		const capture = authority.captureObservation({ expectation: priorExpectation, manifestPath: priorManifestPath })
		expect(capture.kind).toBe("refused")
		if (capture.kind === "refused") {
			expect(capture.reason).toBe("candidate_launch_association_required")
			expect(capture.evidenceClass).toBe("invalid_evidence")
		}
		// A binding-shaped record claiming the prior run is the authorized candidate has
		// no host-owned canonical record: it is not an authoritative observation.
		const priorBinding: BroObservationBinding = {
			role: "subject",
			completion: "completed_with_failures",
			observation: {} as never,
			invocationId: "inv-c-g06-prior",
			taskId: "task-brq03",
			jobId: priorResult.execution.jobId,
			terminal: priorTerminal,
			anchor: {
				anchorId: "bro-anchor-foreign-1",
				kind: "committed-subject-evidence-manifest",
				manifestPath: priorManifestPath,
				manifestByteSize: 0,
				manifestSha256: "0".repeat(64),
				structuredArtifactPath: "",
				structuredArtifactByteSize: 0,
				structuredArtifactSha256: "0".repeat(64),
				captureSequence: 1,
			},
			producerIdentity: "foreign",
			manifestPath: priorManifestPath,
			assurance: BRO_ASSURANCE_CLASS,
			capturedEventSequence: 1,
		}
		const admission = authority.admitPairedEvidence({
			baseline,
			candidate: priorBinding,
			authorizationRevision: authorization.revision,
			evaluationId: authorization.evaluationId,
		})
		expect(admission.kind).toBe("refused")
		if (admission.kind === "refused") {
			expect(admission.reason).toBe("observation_not_host_bound")
			expect(admission.evidenceClass).toBe("stale_or_foreign_authority")
		}
		// The refused prior run did NOT consume the authorization's occurrence: the SAME
		// authorization still launches and admits its own real candidate.
		const launched = await launchCandidate({ authority, repository, check, authorization })
		if (launched.kind !== "captured") throw new Error(`authorized launch refused: ${launched.reason}`)
		const admittedPair = admitPair({ authority, baseline, candidate: launched.binding, authorization })
		if (admittedPair.kind !== "admitted") throw new Error(`authorized pair refused: ${admittedPair.reason}`)
	}, 240_000)
})

describe("C1 — exact occurrence and same-epoch supersession (G07, G08)", () => {
	test("G07 exact occurrence: fresh launch/job correlates to its authorization; a reused or foreign occurrence refuses", async () => {
		const { repository, commits } = seedRepository()
		const check = fixtureCheck()
		const authority = new BroPairedEvidenceAuthority()
		const baseline = admitted(
			await observe({ authority, repository, commit: commits.debt, check, invocationId: "inv-b-g07" }),
			"baseline",
		)
		const establishment = authority.establishBaseline({ observations: [baseline] })
		if (establishment.kind !== "established") throw new Error("baseline not established")
		const run = await authorizedCandidate({
			authority,
			repository,
			commit: commits.debtTwin,
			check,
			invocationId: "inv-c-g07",
		})
		const { authorization, launch, result, binding } = run
		expect(launch.jobId).toBe(result.execution?.jobId)
		expect(launch.invocationId).toBe(authorization.candidateInvocationId)
		expect(launch.evaluationId).toBe(authorization.evaluationId)
		expect(launch.authorizationRevision).toBe(authorization.revision)
		expect(launch.anchorId).toBe(binding.anchor.anchorId)
		expect(launch.observationId).toBe(binding.observation.observationId)
		expect(launch.capturedEventSequence).toBe(binding.capturedEventSequence)
		// One occurrence per authorization: a second launch under the SAME evaluation refuses.
		const reuse = await launchCandidate({ authority, repository, check, authorization })
		expect(reuse.kind).toBe("refused")
		if (reuse.kind === "refused") {
			expect(reuse.stage).toBe("authorization")
			expect(reuse.reason).toBe("candidate_occurrence_already_used")
		}
		// A foreign evaluation identity cannot launch under the current authorization.
		const foreign = await authority.launchAuthorizedCandidate({
			authorizationRevision: authorization.revision,
			evaluationId: "bro-eval-foreign-1",
			repositoryRoot: repository,
			taskId: "task-brq03",
			check,
			manager: createManager(),
			evidenceDestination: evidenceRoot(),
			waitBudgetMs: 60_000,
		})
		expect(foreign.kind).toBe("refused")
		if (foreign.kind === "refused") {
			expect(foreign.stage).toBe("authorization")
			expect(foreign.reason).toBe("authorization_unknown")
		}
		// The exact authorized occurrence still admits its own pair.
		const admission = admitPair({ authority, baseline, candidate: binding, authorization })
		if (admission.kind !== "admitted") throw new Error(`exact occurrence pair refused: ${admission.reason}`)
	}, 240_000)
})

describe("C1 — same-epoch supersession (G08)", () => {
	test("G08 prior candidate no longer admits; same-source successor needs and gets a fresh occurrence", async () => {
		const { repository, commits } = seedRepository()
		const check = fixtureCheck()
		const authority = new BroPairedEvidenceAuthority()
		const baseline = admitted(
			await observe({ authority, repository, commit: commits.debt, check, invocationId: "inv-b-g08" }),
			"baseline",
		)
		const establishment = authority.establishBaseline({ observations: [baseline] })
		if (establishment.kind !== "established") throw new Error("baseline not established")
		const first = await authorizedCandidate({
			authority,
			repository,
			commit: commits.debtTwin,
			check,
			invocationId: "inv-c-g08",
		})
		const firstAuth = first.authorization
		// SAME source, SAME invocation string, SAME epoch: a fresh evaluation occurrence.
		const secondAuth = authorizeCandidate({
			authority,
			repository,
			commit: commits.debtTwin,
			invocationId: "inv-c-g08",
		})
		expect(secondAuth.epoch).toBe(firstAuth.epoch)
		expect(secondAuth.evaluationId).not.toBe(firstAuth.evaluationId)
		expect(secondAuth.revision).toBeGreaterThan(firstAuth.revision)
		// (a) the older observation under the superseded evaluation is refused.
		const stale = admitPair({ authority, baseline, candidate: first.binding, authorization: firstAuth })
		expect(stale.kind).toBe("refused")
		if (stale.kind === "refused") {
			expect(stale.reason).toBe("authorization_superseded")
			expect(stale.evidenceClass).toBe("stale_or_foreign_authority")
		}
		// (b) the SAME older observation cannot borrow the successor evaluation: the
		// successor's own occurrence does not exist yet.
		const borrowed = admitPair({ authority, baseline, candidate: first.binding, authorization: secondAuth })
		expect(borrowed.kind).toBe("refused")
		if (borrowed.kind === "refused") expect(borrowed.reason).toBe("evaluation_occurrence_unbound")
		// (c) the successor executes its OWN fresh occurrence.
		const secondLaunch = await launchCandidate({ authority, repository, check, authorization: secondAuth })
		if (secondLaunch.kind !== "captured") throw new Error(`second launch refused: ${secondLaunch.reason}`)
		expect(secondLaunch.launch.jobId).not.toBe(first.launch.jobId)
		expect(secondLaunch.binding.anchor.anchorId).not.toBe(first.binding.anchor.anchorId)
		expect(secondLaunch.launch.evaluationId).toBe(secondAuth.evaluationId)
		// (d) the older observation STILL cannot admit under the successor now that the
		// successor has a captured occurrence.
		const stillStale = admitPair({ authority, baseline, candidate: first.binding, authorization: secondAuth })
		expect(stillStale.kind).toBe("refused")
		if (stillStale.kind === "refused") {
			expect(stillStale.reason).toBe("evaluation_occurrence_mismatch")
			expect(stillStale.evidenceClass).toBe("stale_or_foreign_authority")
		}
		// (e) the fresh successor occurrence admits.
		const fresh = admitPair({ authority, baseline, candidate: secondLaunch.binding, authorization: secondAuth })
		if (fresh.kind !== "admitted") throw new Error(`fresh successor refused: ${fresh.reason}`)
		expect(fresh.handoff.evaluationId).toBe(secondAuth.evaluationId)
		expect(fresh.handoff.candidateObservationId).toBe(secondLaunch.binding.observation.observationId)
	}, 240_000)
})

describe("C1 — domain conservation control (G10)", () => {
	test("G10 a mismatched required assurance refuses authorization and leaves no current authorization", async () => {
		const { repository, commits } = seedRepository()
		const check = fixtureCheck()
		const authority = new BroPairedEvidenceAuthority()
		const baseline = admitted(
			await observe({ authority, repository, commit: commits.correct, check, invocationId: "inv-b-g10" }),
			"baseline",
		)
		const establishment = authority.establishBaseline({ observations: [baseline] })
		if (establishment.kind !== "established") throw new Error("baseline not established")
		const mismatched = authority.authorizeComparison({
		obligation: BRQ03_OBLIGATION,
			candidateCommitOid: commits.cleanTwin,
			candidateTreeOid: treeOf(repository, commits.cleanTwin),
			candidateInvocationId: "inv-c-g10",
			requiredAssurance: "SOME_OTHER_ASSURANCE_CLASS",
		})
		expect(mismatched.kind).toBe("refused")
		if (mismatched.kind === "refused") expect(mismatched.reason).toBe("assurance_not_admitted")
		expect(authority.snapshot().currentAuthorizationRevision).toBeNull()
		const wrongAssurance = {
			...baseline,
			assurance: "SOME_OTHER_ASSURANCE_CLASS" as typeof baseline.assurance,
		}
		const refusedBaseline = authority.replaceBaseline({ observations: [wrongAssurance] })
		expect(refusedBaseline.kind).toBe("refused")
		if (refusedBaseline.kind === "refused") expect(refusedBaseline.reason).toBe("assurance_not_admitted")
		expect(authority.snapshot().epoch).toBe(1)
	}, 120_000)
})
