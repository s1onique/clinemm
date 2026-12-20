/**
 * ACT-CLINEMM-VE-BRQ-04-C3 — AUTHORITATIVE RELATIVE SETTLEMENT (Q01/Q02 core).
 *
 * ISOLATED LOCAL SYNTHETIC fixtures — no real user data, no live install. The
 * witnesses drive the ACTUAL production route end-to-end: C2 host admission ->
 * incumbent request_verification -> real committed-subject Bun runs via
 * BroPairedEvidenceAuthority (bounded repeat-consistency: two independently
 * executed complete observations of each side) -> real paired evidence admission
 * -> coordinator.settleBaselineRelativeObligation (frozen classifyBroPair /
 * admitBroCredit; effect-time currentness pre-check) -> compiled Elm kernel
 * consume_verification (typed v4 relative receipt) -> durable readback.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { resolveBaselineRelativeAdmissionMandate } from "../task-work-ledger/activation-policy"
import {
	type BroCandidateLaunchResult,
	type BroComparisonAuthorization,
	type BroObservationBinding,
	type BroObservationExpectation,
	type BroObservedTerminalFact,
	BroPairedEvidenceAuthority,
} from "../task-work-ledger/baseline-relative-observation"
import {
	type CommittedSubjectCheckDefinition,
	type CommittedSubjectQualificationResult,
	defineCommittedSubjectCheck,
	runCommittedSubjectQualification,
	validateCommittedSubjectQualificationEvidence,
} from "../task-work-ledger/committed-subject-qualification"
import { snapshotValid, TWL_CRITERION_BASELINE_RELATIVE } from "../task-work-ledger/contracts"
import { TaskWorkLedgerCoordinator } from "../task-work-ledger/coordinator"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"

const KERNEL_PATH = fileURLToPath(new URL("../../../elm/task-work-ledger/vendor/task-work-ledger.js", import.meta.url))
const ADMISSION_ENV = "CLINEMM_TWL_BASELINE_RELATIVE_ADMISSION"

const BUN_EXECUTABLE = (() => {
	const versions = process.versions as Record<string, string | undefined>
	if (versions.bun !== undefined) return process.execPath
	const candidates = [path.join(process.env.HOME ?? "", ".bun", "bin", "bun"), "/opt/homebrew/bin/bun", "/usr/local/bin/bun"]
	const found = candidates.find((candidate) => fs.existsSync(candidate))
	if (found === undefined) throw new Error("the BRQ-04-C3 witnesses require a bun runtime")
	return found
})()

const CORRECT_SOURCE =
	"export function add(left: number, right: number): number {\n\treturn left + right\n}\n\nexport function mul(left: number, right: number): number {\n\treturn left * right\n}\n"
const DEBT_SOURCE =
	"export function add(left: number, right: number): number {\n\treturn left + right\n}\n\nexport function mul(left: number, right: number): number {\n\treturn left + right\n}\n"
const SHIFTED_DEFECT_SOURCE =
	"export function add(left: number, right: number): number {\n\treturn left + right\n}\n\nexport function mul(left: number, right: number): number {\n\treturn left * right + 1\n}\n"
const TEST_FILE =
	'import { expect, test } from "bun:test"\nimport { add, mul } from "../src/calc"\n\ntest("adds", () => {\n\texpect(add(2, 3)).toBe(5)\n})\n\ntest("multiplies", () => {\n\texpect(mul(2, 3)).toBe(6)\n})\n'

let sessionsDir: string
const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const savedSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
let previousAdmissionEnv: string | undefined

function git(cwd: string, args: readonly string[]): string {
	return execFileSync("git", [...args], { cwd, encoding: "utf8" }).trim()
}
function createRepository(): string {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "brq04c3-repo-"))
	tempRoots.push(root)
	git(root, ["init", "-q", "-b", "main"])
	git(root, ["config", "user.email", "brq04c3@example.invalid"])
	git(root, ["config", "user.name", "BRQ-04-C3"])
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
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "brq04c3-evidence-"))
	tempRoots.push(root)
	return root
}
function fixtureCheck(): CommittedSubjectCheckDefinition {
	const definition = defineCommittedSubjectCheck({
		checkId: "brq04c3.fixture.bun-test.v1",
		executablePath: BUN_EXECUTABLE,
		testSelection: ["test/calc.test.ts"],
		minimumDiscoveredTests: 1,
		maximumExecutionMs: 60_000,
	})
	if (definition.kind !== "defined") throw new Error(`the fixture check was refused: ${definition.cause}`)
	return definition.check
}
function treeOf(repository: string, commit: string): string {
	return git(repository, ["rev-parse", `${commit}^{tree}`])
}

beforeEach(() => {
	sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), "twl-brq04c3-settle-"))
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	previousAdmissionEnv = process.env[ADMISSION_ENV]
	process.env[ADMISSION_ENV] = "1"
})

afterEach(() => {
	if (previousAdmissionEnv === undefined) delete process.env[ADMISSION_ENV]
	else process.env[ADMISSION_ENV] = previousAdmissionEnv
	if (savedSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = savedSandbox
	for (const manager of managers.splice(0)) manager.dispose?.()
	for (const root of tempRoots.splice(0)) fs.rmSync(root, { recursive: true, force: true })
	fs.rmSync(sessionsDir, { recursive: true, force: true })
})

interface Observed {
	readonly result: CommittedSubjectQualificationResult
	readonly binding: BroObservationBinding
}
type AuthorizedComparison = Extract<BroComparisonAuthorization, { readonly kind: "authorized" }>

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
async function produce(input: {
	readonly repository: string
	readonly commit: string
	readonly check: CommittedSubjectCheckDefinition
	readonly invocationId: string
	readonly taskId: string
}): Promise<CommittedSubjectQualificationResult> {
	return runCommittedSubjectQualification({
		invocationId: input.invocationId,
		taskId: input.taskId,
		repositoryRoot: input.repository,
		revision: input.commit,
		check: input.check,
		manager: createManager(),
		evidenceDestination: evidenceRoot(),
		waitBudgetMs: 60_000,
	})
}
async function observe(input: {
	readonly authority: BroPairedEvidenceAuthority
	readonly repository: string
	readonly commit: string
	readonly check: CommittedSubjectCheckDefinition
	readonly invocationId: string
	readonly taskId: string
}): Promise<Observed> {
	const result = await produce(input)
	if (result.evidence === null || result.execution === null) {
		throw new Error(`the producer published no evidence for ${input.invocationId}: ${result.outcome}/${result.cause}`)
	}
	const expectation: BroObservationExpectation = {
		role: "baseline",
		invocationId: input.invocationId,
		taskId: input.taskId,
		repositoryRoot: input.repository,
		commitOid: input.commit,
		treeOid: treeOf(input.repository, input.commit),
		check: input.check,
		terminal: terminalFactsOf(result),
	}
	const admission = input.authority.captureObservation({ expectation, manifestPath: result.evidence.manifestPath })
	if (admission.kind !== "admitted_observation") {
		throw new Error(`baseline observation refused: ${admission.reason} (${admission.detail})`)
	}
	return { result, binding: admission.binding }
}
function authorizeCandidate(input: {
	readonly authority: BroPairedEvidenceAuthority
	readonly repository: string
	readonly commit: string
	readonly invocationId: string
}): AuthorizedComparison {
	const authorization = input.authority.authorizeComparison({
		candidateCommitOid: input.commit,
		candidateTreeOid: treeOf(input.repository, input.commit),
		candidateInvocationId: input.invocationId,
	})
	if (authorization.kind !== "authorized") {
		throw new Error(`authorization refused: ${authorization.reason} (${authorization.detail})`)
	}
	return authorization
}
async function launchCandidate(input: {
	readonly authority: BroPairedEvidenceAuthority
	readonly repository: string
	readonly check: CommittedSubjectCheckDefinition
	readonly taskId: string
	readonly authorization: AuthorizedComparison
}): Promise<BroCandidateLaunchResult> {
	return input.authority.launchAuthorizedCandidate({
		authorizationRevision: input.authorization.revision,
		evaluationId: input.authorization.evaluationId,
		repositoryRoot: input.repository,
		taskId: input.taskId,
		check: input.check,
		manager: createManager(),
		evidenceDestination: evidenceRoot(),
		waitBudgetMs: 60_000,
	})
}
/** AUTHORIZE (fresh evaluation) then LAUNCH one fresh authorized candidate occurrence. */
async function authorizedCandidate(input: {
	readonly authority: BroPairedEvidenceAuthority
	readonly repository: string
	readonly commit: string
	readonly check: CommittedSubjectCheckDefinition
	readonly invocationId: string
	readonly taskId: string
}): Promise<{
	authorization: AuthorizedComparison
	binding: BroObservationBinding
	result: CommittedSubjectQualificationResult
}> {
	const authorization = authorizeCandidate(input)
	const launched = await launchCandidate({
		authority: input.authority,
		repository: input.repository,
		check: input.check,
		taskId: input.taskId,
		authorization,
	})
	if (launched.kind !== "captured") throw new Error(`candidate launch refused: ${launched.reason} (${launched.detail})`)
	return { authorization, binding: launched.binding, result: launched.result }
}

const TASK_ID = "task-brq04c3"
function openLedger(sessionId: string): Promise<TaskWorkLedgerCoordinator> {
	return TaskWorkLedgerCoordinator.open({
		sessionId,
		taskId: TASK_ID,
		objective: "brq04c3 authoritative relative settlement",
		completionCondition: "condition for root",
		roundLimit: 8,
		items: [],
		kernelPath: KERNEL_PATH,
		store: new SidecarTWLSnapshotStore(sessionsDir),
		verificationDeps: defaultVerificationDeps([sessionsDir]),
	})
}
function itemOf(model: unknown, itemId: string): Record<string, unknown> | undefined {
	return (model as { items: Array<Record<string, unknown>> }).items.find((candidate) => candidate.itemId === itemId)
}
function repeatOf(...bindings: BroObservationBinding[]) {
	return {
		observationIds: bindings.map((binding) => binding.observation.observationId),
		invocationIds: bindings.map((binding) => binding.invocationId),
		jobIds: bindings.map((binding) => binding.jobId),
	}
}

describe("ACT-CLINEMM-VE-BRQ-04-C3 — Q01 authoritative clean relative settlement", () => {
	test("Q01: a clean comparable pair yields PASS and one committed typed relative receipt (not absolute credit)", async () => {
		const repository = createRepository()
		const baselineCommit = commitFiles(
			repository,
			{ "src/calc.ts": CORRECT_SOURCE, "test/calc.test.ts": TEST_FILE },
			"clean baseline",
		)
		const candidateCommit = commitFiles(repository, { "src/README.md": "comment-only successor\n" }, "clean successor")
		const check = fixtureCheck()
		const authority = new BroPairedEvidenceAuthority()

		const sessionId = "session-brq04c3-q01"
		const coordinator = await openLedger(sessionId)
		const admitted = await coordinator.admitBaselineRelativeObligation("root", {
			itemId: "rel-1",
			title: "baseline-relative obligation",
			verificationCondition: "candidate preserves the baseline behaviour",
			dependencies: [],
		})
		expect(admitted.kind).toBe("committed")
		const requested = await coordinator.requestVerification("rel-1")
		expect(requested.kind).toBe("committed")

		// Bounded repeat-consistency: TWO independently executed complete baseline
		// observations (distinct invocations + jobs) that agree exactly.
		const b1 = await observe({
			authority,
			repository,
			commit: baselineCommit,
			check,
			invocationId: "inv-b1",
			taskId: TASK_ID,
		})
		const b2 = await observe({
			authority,
			repository,
			commit: baselineCommit,
			check,
			invocationId: "inv-b2",
			taskId: TASK_ID,
		})
		const establishment = authority.establishBaseline({ observations: [b1.binding, b2.binding] })
		expect(establishment.kind).toBe("established")

		// TWO fresh authorized candidate occurrences; the SECOND is the current
		// comparison/evaluation that the admission reflects.
		const c1 = await authorizedCandidate({
			authority,
			repository,
			commit: candidateCommit,
			check,
			invocationId: "inv-c1",
			taskId: TASK_ID,
		})
		const c2 = await authorizedCandidate({
			authority,
			repository,
			commit: candidateCommit,
			check,
			invocationId: "inv-c2",
			taskId: TASK_ID,
		})
		const admission = authority.admitPairedEvidence({
			baseline: b1.binding,
			candidate: c2.binding,
			authorizationRevision: c2.authorization.revision,
			evaluationId: c2.authorization.evaluationId,
		})
		expect(admission.kind).toBe("admitted")
		if (admission.kind !== "admitted") return

		const settled = await coordinator.settleBaselineRelativeObligation({
			itemId: "rel-1",
			receiptId: "rel-receipt-q01",
			handoff: admission.handoff,
			baselineRepeat: repeatOf(b1.binding, b2.binding),
			candidateRepeat: repeatOf(c1.binding, c2.binding),
			authority,
		})
		expect(settled.kind).toBe("committed")
		if (settled.kind !== "committed") return
		expect(settled.model.schemaVersion).toBe(4)
		expect(snapshotValid(settled.model)).toBe(true)
		const rel = itemOf(settled.model, "rel-1")
		expect(rel?.state).toBe("verified")
		expect(rel?.criterion).toBe(TWL_CRITERION_BASELINE_RELATIVE)
		const receipts = (rel?.receipts ?? []) as Array<Record<string, unknown>>
		expect(receipts).toHaveLength(1)
		const receipt = receipts[0]
		console.log(
			`BRQ04C3_Q01_RECEIPT ${JSON.stringify({
				transitionId: (settled as { effect?: { transitionId?: string } }).effect?.transitionId,
				revision: (settled.model as { revision?: number }).revision,
				engineRevision: (settled.model as { engineRevision?: number }).engineRevision,
				schemaVersion: settled.model.schemaVersion,
				receipt,
				baselineObservationId: admission.handoff.baselineObservationId,
				candidateObservationId: admission.handoff.candidateObservationId,
				authorizationRevision: admission.handoff.authorizationRevision,
				evaluationId: admission.handoff.evaluationId,
				admissionEventSequence: admission.handoff.admissionEventSequence,
				epoch: admission.handoff.epoch,
				policyRevision: admission.handoff.policyRevision,
				assurance: admission.handoff.assurance,
			})}`,
		)
		expect(receipt.criterion).toBe(TWL_CRITERION_BASELINE_RELATIVE)
		expect(receipt.verdict).toBe("verified")
		expect(receipt.relativeResult).toBe("pass")
		const binding = receipt.relativeBinding as Record<string, unknown>
		expect(binding.taskId).toBe(TASK_ID)
		expect(binding.sessionId).toBe(sessionId)
		expect(binding.itemId).toBe("rel-1")
		expect(binding.conditionId).toBe("cond:candidate preserves the baseline behaviour")
		expect(binding.comparisonEpoch).toBe(1)
		// NOT absolute credit: the relative result is not an absolute pass.
		expect(receipt.relativeResult).not.toBe("absolute")
	}, 240_000)
})

describe("ACT-CLINEMM-VE-BRQ-04-C3 — Q02 preserved-failure relative settlement", () => {
	test("Q02: genuine failing pair preserves bounded debt -> BASELINE_PRESERVED committed receipt; absolute refuses; durable readback conserves", async () => {
		const repository = createRepository()
		const baselineCommit = commitFiles(
			repository,
			{ "src/calc.ts": DEBT_SOURCE, "test/calc.test.ts": TEST_FILE },
			"pre-existing defect",
		)
		const candidateCommit = commitFiles(repository, { "src/README.md": "comment-only successor\n" }, "defect preserved")
		const check = fixtureCheck()
		const authority = new BroPairedEvidenceAuthority()

		const sessionId = "session-brq04c3-q02"
		const coordinator = await openLedger(sessionId)
		const admitted = await coordinator.admitBaselineRelativeObligation("root", {
			itemId: "rel-1",
			title: "baseline-relative obligation",
			verificationCondition: "candidate preserves the baseline behaviour",
			dependencies: [],
		})
		expect(admitted.kind).toBe("committed")
		const requested = await coordinator.requestVerification("rel-1")
		expect(requested.kind).toBe("committed")

		const b1 = await observe({
			authority,
			repository,
			commit: baselineCommit,
			check,
			invocationId: "inv-b1",
			taskId: TASK_ID,
		})
		const b2 = await observe({
			authority,
			repository,
			commit: baselineCommit,
			check,
			invocationId: "inv-b2",
			taskId: TASK_ID,
		})
		expect(b1.binding.completion).toBe("completed_with_failures")
		const establishment = authority.establishBaseline({ observations: [b1.binding, b2.binding] })
		expect(establishment.kind).toBe("established")

		const c1 = await authorizedCandidate({
			authority,
			repository,
			commit: candidateCommit,
			check,
			invocationId: "inv-c1",
			taskId: TASK_ID,
		})
		const c2 = await authorizedCandidate({
			authority,
			repository,
			commit: candidateCommit,
			check,
			invocationId: "inv-c2",
			taskId: TASK_ID,
		})
		const admission = authority.admitPairedEvidence({
			baseline: b1.binding,
			candidate: c2.binding,
			authorizationRevision: c2.authorization.revision,
			evaluationId: c2.authorization.evaluationId,
		})
		expect(admission.kind).toBe("admitted")
		if (admission.kind !== "admitted") return
		// Genuine preserved debt: the same failing case with known-equal signature.
		expect(admission.handoff.cases.some((row) => row.failureEquivalence === "known_equal")).toBe(true)

		// INCUMBENT ABSOLUTE VALIDATOR still refuses BOTH failing receipts.
		expect(validateCommittedSubjectQualificationEvidence({ manifestPath: b1.result.evidence!.manifestPath }).valid).toBe(
			false,
		)
		expect(validateCommittedSubjectQualificationEvidence({ manifestPath: c2.result.evidence!.manifestPath }).valid).toBe(
			false,
		)

		const settled = await coordinator.settleBaselineRelativeObligation({
			itemId: "rel-1",
			receiptId: "rel-receipt-q02",
			handoff: admission.handoff,
			baselineRepeat: repeatOf(b1.binding, b2.binding),
			candidateRepeat: repeatOf(c1.binding, c2.binding),
			authority,
		})
		expect(settled.kind).toBe("committed")
		if (settled.kind !== "committed") return
		expect(settled.model.schemaVersion).toBe(4)
		const rel = itemOf(settled.model, "rel-1")
		expect(rel?.state).toBe("verified")
		const receipt = ((rel?.receipts ?? []) as Array<Record<string, unknown>>)[0]
		console.log(
			`BRQ04C3_Q02_RECEIPT ${JSON.stringify({
				transitionId: (settled as { effect?: { transitionId?: string } }).effect?.transitionId,
				revision: (settled.model as { revision?: number }).revision,
				engineRevision: (settled.model as { engineRevision?: number }).engineRevision,
				schemaVersion: settled.model.schemaVersion,
				receipt,
				baselineObservationId: admission.handoff.baselineObservationId,
				candidateObservationId: admission.handoff.candidateObservationId,
				authorizationRevision: admission.handoff.authorizationRevision,
				evaluationId: admission.handoff.evaluationId,
				admissionEventSequence: admission.handoff.admissionEventSequence,
				epoch: admission.handoff.epoch,
				policyRevision: admission.handoff.policyRevision,
				assurance: admission.handoff.assurance,
			})}`,
		)
		expect(receipt.relativeResult).toBe("baseline_preserved")
		expect(receipt.criterion).toBe(TWL_CRITERION_BASELINE_RELATIVE)

		// DURABLE READBACK: a NEW coordinator restores through the compiled kernel
		// and preserves criterion/result/full binding.
		coordinator.dispose()
		const restored = await openLedger(sessionId)
		expect(restored.restored).toBe(true)
		const restoredRel = itemOf(restored.model(), "rel-1")
		expect(restoredRel?.state).toBe("verified")
		const restoredReceipt = ((restoredRel?.receipts ?? []) as Array<Record<string, unknown>>)[0]
		expect(restoredReceipt.criterion).toBe(TWL_CRITERION_BASELINE_RELATIVE)
		expect(restoredReceipt.relativeResult).toBe("baseline_preserved")
		const restoredBinding = restoredReceipt.relativeBinding as Record<string, unknown>
		expect(restoredBinding.taskId).toBe(TASK_ID)
		expect(restoredBinding.sessionId).toBe(sessionId)
		expect(restoredBinding.itemId).toBe("rel-1")
		expect(restoredBinding.evaluationOccurrenceId).toBe(c2.authorization.evaluationId)
		expect(snapshotValid(restored.model())).toBe(true)
	}, 240_000)
})

describe("ACT-CLINEMM-VE-BRQ-04-C3 — Q04 changed failure signature -> REGRESSION, zero credit", () => {
	test("Q04: a changed known failure signature yields REGRESSION and NO relative settlement", async () => {
		const repository = createRepository()
		const baselineCommit = commitFiles(
			repository,
			{ "src/calc.ts": DEBT_SOURCE, "test/calc.test.ts": TEST_FILE },
			"debt baseline",
		)
		// mul now returns left*right+1: still fails "multiplies" but with a NEW
		// received value (7 vs 5) => changed known signature => REGRESSION.
		const candidateCommit = commitFiles(repository, { "src/calc.ts": SHIFTED_DEFECT_SOURCE }, "shifted defect")
		const check = fixtureCheck()
		const authority = new BroPairedEvidenceAuthority()

		const sessionId = "session-brq04c3-q04"
		const coordinator = await openLedger(sessionId)
		expect(
			(
				await coordinator.admitBaselineRelativeObligation("root", {
					itemId: "rel-1",
					title: "baseline-relative obligation",
					verificationCondition: "candidate preserves the baseline behaviour",
					dependencies: [],
				})
			).kind,
		).toBe("committed")
		expect((await coordinator.requestVerification("rel-1")).kind).toBe("committed")

		const b1 = await observe({
			authority,
			repository,
			commit: baselineCommit,
			check,
			invocationId: "inv-b1",
			taskId: TASK_ID,
		})
		const b2 = await observe({
			authority,
			repository,
			commit: baselineCommit,
			check,
			invocationId: "inv-b2",
			taskId: TASK_ID,
		})
		expect(authority.establishBaseline({ observations: [b1.binding, b2.binding] }).kind).toBe("established")

		const c1 = await authorizedCandidate({
			authority,
			repository,
			commit: candidateCommit,
			check,
			invocationId: "inv-c1",
			taskId: TASK_ID,
		})
		const c2 = await authorizedCandidate({
			authority,
			repository,
			commit: candidateCommit,
			check,
			invocationId: "inv-c2",
			taskId: TASK_ID,
		})
		const admission = authority.admitPairedEvidence({
			baseline: b1.binding,
			candidate: c2.binding,
			authorizationRevision: c2.authorization.revision,
			evaluationId: c2.authorization.evaluationId,
		})
		expect(admission.kind).toBe("admitted")
		if (admission.kind !== "admitted") return
		// The changed signature must show as a non-equal equivalence.
		expect(admission.handoff.cases.some((row) => row.failureEquivalence === "known_different")).toBe(true)

		const before = coordinator.model()
		const settled = await coordinator.settleBaselineRelativeObligation({
			itemId: "rel-1",
			receiptId: "rel-receipt-q04",
			handoff: admission.handoff,
			baselineRepeat: repeatOf(b1.binding, b2.binding),
			candidateRepeat: repeatOf(c1.binding, c2.binding),
			authority,
		})
		expect(settled.kind).toBe("refused")
		if (settled.kind !== "refused") return
		expect(settled.violation.startsWith("relative_settlement_ineligible:")).toBe(true)
		// NO unintended effect: no receipt, item unchanged, revision unchanged.
		const model = coordinator.model()
		const rel = itemOf(model, "rel-1")
		expect(rel?.state).toBe("awaiting_verification")
		expect(((rel?.receipts ?? []) as unknown[]).length).toBe(0)
		expect((model as { revision: number }).revision).toBe((before as { revision: number }).revision)
	}, 240_000)
})

describe("ACT-CLINEMM-VE-BRQ-04-C3 — Q09 effect-time currentness (supersession + disable)", () => {
	test("Q09: a superseded comparison authority refuses at the serialized effect with NO settlement", async () => {
		const repository = createRepository()
		const baselineCommit = commitFiles(
			repository,
			{ "src/calc.ts": CORRECT_SOURCE, "test/calc.test.ts": TEST_FILE },
			"clean baseline",
		)
		const candidateCommit = commitFiles(repository, { "src/README.md": "comment-only successor\n" }, "clean successor")
		const check = fixtureCheck()
		const authority = new BroPairedEvidenceAuthority()

		const sessionId = "session-brq04c3-q09a"
		const coordinator = await openLedger(sessionId)
		expect(
			(
				await coordinator.admitBaselineRelativeObligation("root", {
					itemId: "rel-1",
					title: "baseline-relative obligation",
					verificationCondition: "candidate preserves the baseline behaviour",
					dependencies: [],
				})
			).kind,
		).toBe("committed")
		expect((await coordinator.requestVerification("rel-1")).kind).toBe("committed")

		const b1 = await observe({
			authority,
			repository,
			commit: baselineCommit,
			check,
			invocationId: "inv-b1",
			taskId: TASK_ID,
		})
		const b2 = await observe({
			authority,
			repository,
			commit: baselineCommit,
			check,
			invocationId: "inv-b2",
			taskId: TASK_ID,
		})
		expect(authority.establishBaseline({ observations: [b1.binding, b2.binding] }).kind).toBe("established")
		const c1 = await authorizedCandidate({
			authority,
			repository,
			commit: candidateCommit,
			check,
			invocationId: "inv-c1",
			taskId: TASK_ID,
		})
		const c2 = await authorizedCandidate({
			authority,
			repository,
			commit: candidateCommit,
			check,
			invocationId: "inv-c2",
			taskId: TASK_ID,
		})
		const admission = authority.admitPairedEvidence({
			baseline: b1.binding,
			candidate: c2.binding,
			authorizationRevision: c2.authorization.revision,
			evaluationId: c2.authorization.evaluationId,
		})
		expect(admission.kind).toBe("admitted")
		if (admission.kind !== "admitted") return

		// A legitimate fresh authorization supersedes the evaluation the handoff
		// reflects BEFORE the effect. The stale settlement MUST have no effect.
		authorizeCandidate({ authority, repository, commit: candidateCommit, invocationId: "inv-c3" })

		const before = coordinator.model()
		const settled = await coordinator.settleBaselineRelativeObligation({
			itemId: "rel-1",
			receiptId: "rel-receipt-q09a",
			handoff: admission.handoff,
			baselineRepeat: repeatOf(b1.binding, b2.binding),
			candidateRepeat: repeatOf(c1.binding, c2.binding),
			authority,
		})
		expect(settled.kind).toBe("refused")
		if (settled.kind !== "refused") return
		expect(settled.violation).toBe(`relative_settlement_authority_stale:${c2.authorization.evaluationId}`)
		const rel = itemOf(coordinator.model(), "rel-1")
		expect(rel?.state).toBe("awaiting_verification")
		expect(((rel?.receipts ?? []) as unknown[]).length).toBe(0)
		expect((coordinator.model() as { revision: number }).revision).toBe((before as { revision: number }).revision)
	}, 240_000)

	test("Q09: disabling the policy between decision and effect refuses with NO settlement", async () => {
		const repository = createRepository()
		const baselineCommit = commitFiles(
			repository,
			{ "src/calc.ts": CORRECT_SOURCE, "test/calc.test.ts": TEST_FILE },
			"clean baseline",
		)
		const candidateCommit = commitFiles(repository, { "src/README.md": "comment-only successor\n" }, "clean successor")
		const check = fixtureCheck()
		const authority = new BroPairedEvidenceAuthority()

		const sessionId = "session-brq04c3-q09b"
		const coordinator = await openLedger(sessionId)
		expect(
			(
				await coordinator.admitBaselineRelativeObligation("root", {
					itemId: "rel-1",
					title: "baseline-relative obligation",
					verificationCondition: "candidate preserves the baseline behaviour",
					dependencies: [],
				})
			).kind,
		).toBe("committed")
		expect((await coordinator.requestVerification("rel-1")).kind).toBe("committed")

		const b1 = await observe({
			authority,
			repository,
			commit: baselineCommit,
			check,
			invocationId: "inv-b1",
			taskId: TASK_ID,
		})
		const b2 = await observe({
			authority,
			repository,
			commit: baselineCommit,
			check,
			invocationId: "inv-b2",
			taskId: TASK_ID,
		})
		expect(authority.establishBaseline({ observations: [b1.binding, b2.binding] }).kind).toBe("established")
		const c1 = await authorizedCandidate({
			authority,
			repository,
			commit: candidateCommit,
			check,
			invocationId: "inv-c1",
			taskId: TASK_ID,
		})
		const c2 = await authorizedCandidate({
			authority,
			repository,
			commit: candidateCommit,
			check,
			invocationId: "inv-c2",
			taskId: TASK_ID,
		})
		const admission = authority.admitPairedEvidence({
			baseline: b1.binding,
			candidate: c2.binding,
			authorizationRevision: c2.authorization.revision,
			evaluationId: c2.authorization.evaluationId,
		})
		expect(admission.kind).toBe("admitted")
		if (admission.kind !== "admitted") return

		// Operator disables the policy at the effect boundary.
		process.env[ADMISSION_ENV] = "0"
		const before = coordinator.model()
		const settled = await coordinator.settleBaselineRelativeObligation({
			itemId: "rel-1",
			receiptId: "rel-receipt-q09b",
			handoff: admission.handoff,
			baselineRepeat: repeatOf(b1.binding, b2.binding),
			candidateRepeat: repeatOf(c1.binding, c2.binding),
			authority,
		})
		expect(settled.kind).toBe("refused")
		if (settled.kind !== "refused") return
		expect(settled.violation).toBe("relative_settlement_disabled")
		const rel = itemOf(coordinator.model(), "rel-1")
		expect(rel?.state).toBe("awaiting_verification")
		expect(((rel?.receipts ?? []) as unknown[]).length).toBe(0)
		expect((coordinator.model() as { revision: number }).revision).toBe((before as { revision: number }).revision)
	}, 240_000)
})

describe("ACT-CLINEMM-VE-BRQ-04-C3 — Q12 profile matrix (dogfood ON / operator OFF)", () => {
	test("Q12: dogfood profile default ON settles via the enabled actual route; explicit operator OFF refuses", async () => {
		const previousProfile = process.env.CLINEMM_RUNTIME_PROFILE
		// dogfood profile, NO feature override -> the qualified route is ON.
		delete process.env[ADMISSION_ENV]
		process.env.CLINEMM_RUNTIME_PROFILE = "dogfood"
		try {
			const repository = createRepository()
			const baselineCommit = commitFiles(
				repository,
				{ "src/calc.ts": CORRECT_SOURCE, "test/calc.test.ts": TEST_FILE },
				"clean baseline",
			)
			const candidateCommit = commitFiles(repository, { "src/README.md": "comment-only successor\n" }, "clean successor")
			const check = fixtureCheck()
			const authority = new BroPairedEvidenceAuthority()

			const sessionId = "session-brq04c3-q12"
			const coordinator = await openLedger(sessionId)
			expect(
				(
					await coordinator.admitBaselineRelativeObligation("root", {
						itemId: "rel-1",
						title: "baseline-relative obligation",
						verificationCondition: "candidate preserves the baseline behaviour",
						dependencies: [],
					})
				).kind,
			).toBe("committed")
			expect((await coordinator.requestVerification("rel-1")).kind).toBe("committed")

			const b1 = await observe({
				authority,
				repository,
				commit: baselineCommit,
				check,
				invocationId: "inv-b1",
				taskId: TASK_ID,
			})
			const b2 = await observe({
				authority,
				repository,
				commit: baselineCommit,
				check,
				invocationId: "inv-b2",
				taskId: TASK_ID,
			})
			expect(authority.establishBaseline({ observations: [b1.binding, b2.binding] }).kind).toBe("established")
			const c1 = await authorizedCandidate({
				authority,
				repository,
				commit: candidateCommit,
				check,
				invocationId: "inv-c1",
				taskId: TASK_ID,
			})
			const c2 = await authorizedCandidate({
				authority,
				repository,
				commit: candidateCommit,
				check,
				invocationId: "inv-c2",
				taskId: TASK_ID,
			})
			const admission = authority.admitPairedEvidence({
				baseline: b1.binding,
				candidate: c2.binding,
				authorizationRevision: c2.authorization.revision,
				evaluationId: c2.authorization.evaluationId,
			})
			expect(admission.kind).toBe("admitted")
			if (admission.kind !== "admitted") return

			// DOGFOOD DEFAULT ON: the enabled route settles with no feature env var.
			const settled = await coordinator.settleBaselineRelativeObligation({
				itemId: "rel-1",
				receiptId: "rel-receipt-q12-dogfood",
				handoff: admission.handoff,
				baselineRepeat: repeatOf(b1.binding, b2.binding),
				candidateRepeat: repeatOf(c1.binding, c2.binding),
				authority,
			})
			expect(settled.kind).toBe("committed")
			if (settled.kind !== "committed") return
			const rel = itemOf(settled.model, "rel-1")
			expect(rel?.state).toBe("verified")
			expect(((rel?.receipts ?? []) as Array<Record<string, unknown>>)[0].relativeResult).toBe("pass")
		} finally {
			process.env[ADMISSION_ENV] = "1"
			if (previousProfile === undefined) delete process.env.CLINEMM_RUNTIME_PROFILE
			else process.env.CLINEMM_RUNTIME_PROFILE = previousProfile
		}
	}, 240_000)

	test("Q12: explicit operator OFF wins even under dogfood; stable profile stays OFF", () => {
		// explicit OFF under dogfood
		delete process.env[ADMISSION_ENV]
		const previousProfile = process.env.CLINEMM_RUNTIME_PROFILE
		process.env.CLINEMM_RUNTIME_PROFILE = "dogfood"
		process.env[ADMISSION_ENV] = "0"
		try {
			const mandate = resolveBaselineRelativeAdmissionMandate()
			expect(mandate.enabled).toBe(false)
			expect(mandate.authority).toBe("EXPLICIT_ENVIRONMENT_OVERRIDE")
		} finally {
			process.env[ADMISSION_ENV] = "1"
			if (previousProfile === undefined) delete process.env.CLINEMM_RUNTIME_PROFILE
			else process.env.CLINEMM_RUNTIME_PROFILE = previousProfile
		}
		// stable profile, no override -> OFF
		delete process.env[ADMISSION_ENV]
		const prev2 = process.env.CLINEMM_RUNTIME_PROFILE
		process.env.CLINEMM_RUNTIME_PROFILE = "stable"
		try {
			expect(resolveBaselineRelativeAdmissionMandate().enabled).toBe(false)
		} finally {
			process.env[ADMISSION_ENV] = "1"
			if (prev2 === undefined) delete process.env.CLINEMM_RUNTIME_PROFILE
			else process.env.CLINEMM_RUNTIME_PROFILE = prev2
		}
	})
})

type AdmittedHandoff = Extract<ReturnType<BroPairedEvidenceAuthority["admitPairedEvidence"]>, { kind: "admitted" }>["handoff"]
async function settledClean(input: { readonly sessionId: string; readonly candidateSource: string }): Promise<{
	readonly coordinator: TaskWorkLedgerCoordinator
	readonly authority: BroPairedEvidenceAuthority
	readonly handoff: AdmittedHandoff
	readonly b: [Observed, Observed]
	readonly c: [Awaited<ReturnType<typeof authorizedCandidate>>, Awaited<ReturnType<typeof authorizedCandidate>>]
}> {
	const repository = createRepository()
	const baselineCommit = commitFiles(
		repository,
		{ "src/calc.ts": DEBT_SOURCE, "test/calc.test.ts": TEST_FILE },
		"debt baseline",
	)
	const candidateCommit = commitFiles(repository, { "src/calc.ts": input.candidateSource }, "candidate")
	const check = fixtureCheck()
	const authority = new BroPairedEvidenceAuthority()
	const coordinator = await openLedger(input.sessionId)
	expect(
		(
			await coordinator.admitBaselineRelativeObligation("root", {
				itemId: "rel-1",
				title: "baseline-relative obligation",
				verificationCondition: "candidate preserves the baseline behaviour",
				dependencies: [],
			})
		).kind,
	).toBe("committed")
	expect((await coordinator.requestVerification("rel-1")).kind).toBe("committed")
	const b1 = await observe({ authority, repository, commit: baselineCommit, check, invocationId: "inv-b1", taskId: TASK_ID })
	const b2 = await observe({ authority, repository, commit: baselineCommit, check, invocationId: "inv-b2", taskId: TASK_ID })
	expect(authority.establishBaseline({ observations: [b1.binding, b2.binding] }).kind).toBe("established")
	const c1 = await authorizedCandidate({
		authority,
		repository,
		commit: candidateCommit,
		check,
		invocationId: "inv-c1",
		taskId: TASK_ID,
	})
	const c2 = await authorizedCandidate({
		authority,
		repository,
		commit: candidateCommit,
		check,
		invocationId: "inv-c2",
		taskId: TASK_ID,
	})
	const admission = authority.admitPairedEvidence({
		baseline: b1.binding,
		candidate: c2.binding,
		authorizationRevision: c2.authorization.revision,
		evaluationId: c2.authorization.evaluationId,
	})
	expect(admission.kind).toBe("admitted")
	if (admission.kind !== "admitted") throw new Error("pair not admitted")
	return { coordinator, authority, handoff: admission.handoff, b: [b1, b2], c: [c1, c2] }
}

describe("ACT-CLINEMM-VE-BRQ-04-C3 — Q03/Q05/Q10 remaining controls", () => {
	test("Q03: repairing the baseline debt yields PASS and no implicit baseline replacement/epoch advance", async () => {
		const s = await settledClean({ sessionId: "session-brq04c3-q03", candidateSource: CORRECT_SOURCE })
		const epochBefore = s.authority.snapshot().epoch
		const settled = await s.coordinator.settleBaselineRelativeObligation({
			itemId: "rel-1",
			receiptId: "rel-receipt-q03",
			handoff: s.handoff,
			baselineRepeat: repeatOf(s.b[0].binding, s.b[1].binding),
			candidateRepeat: repeatOf(s.c[0].binding, s.c[1].binding),
			authority: s.authority,
		})
		expect(settled.kind).toBe("committed")
		if (settled.kind !== "committed") return
		const receipt = ((itemOf(settled.model, "rel-1")?.receipts ?? []) as Array<Record<string, unknown>>)[0]
		expect(receipt.relativeResult).toBe("pass")
		// No implicit baseline replacement / epoch advance.
		expect((receipt.relativeBinding as Record<string, unknown>).comparisonEpoch).toBe(1)
		expect(s.authority.snapshot().epoch).toBe(epochBefore)
	}, 240_000)

	test("Q05: insufficient repeat evidence (single baseline observation) refuses with ZERO settlement", async () => {
		const s = await settledClean({ sessionId: "session-brq04c3-q05", candidateSource: CORRECT_SOURCE })
		const before = s.coordinator.model()
		const settled = await s.coordinator.settleBaselineRelativeObligation({
			itemId: "rel-1",
			receiptId: "rel-receipt-q05",
			handoff: s.handoff,
			// ONLY ONE baseline observation => bounded stability is unknown.
			baselineRepeat: repeatOf(s.b[0].binding),
			candidateRepeat: repeatOf(s.c[0].binding, s.c[1].binding),
			authority: s.authority,
		})
		expect(settled.kind).toBe("refused")
		if (settled.kind !== "refused") return
		expect(settled.violation.startsWith("relative_settlement_ineligible:")).toBe(true)
		const rel = itemOf(s.coordinator.model(), "rel-1")
		expect(rel?.state).toBe("awaiting_verification")
		expect(((rel?.receipts ?? []) as unknown[]).length).toBe(0)
		expect((s.coordinator.model() as { revision: number }).revision).toBe((before as { revision: number }).revision)
	}, 240_000)

	test("Q10: a duplicate settlement on an already-settled item commits at most one receipt", async () => {
		const s = await settledClean({ sessionId: "session-brq04c3-q10", candidateSource: CORRECT_SOURCE })
		const first = await s.coordinator.settleBaselineRelativeObligation({
			itemId: "rel-1",
			receiptId: "rel-receipt-q10",
			handoff: s.handoff,
			baselineRepeat: repeatOf(s.b[0].binding, s.b[1].binding),
			candidateRepeat: repeatOf(s.c[0].binding, s.c[1].binding),
			authority: s.authority,
		})
		expect(first.kind).toBe("committed")
		if (first.kind !== "committed") return
		const before = s.coordinator.model()
		const second = await s.coordinator.settleBaselineRelativeObligation({
			itemId: "rel-1",
			receiptId: "rel-receipt-q10-dup",
			handoff: s.handoff,
			baselineRepeat: repeatOf(s.b[0].binding, s.b[1].binding),
			candidateRepeat: repeatOf(s.c[0].binding, s.c[1].binding),
			authority: s.authority,
		})
		expect(second.kind).toBe("refused")
		if (second.kind !== "refused") return
		expect(second.violation).toBe("verification_request_required:rel-1")
		const rel = itemOf(s.coordinator.model(), "rel-1")
		expect(rel?.state).toBe("verified")
		expect(((rel?.receipts ?? []) as unknown[]).length).toBe(1)
		expect((s.coordinator.model() as { revision: number }).revision).toBe((before as { revision: number }).revision)
	}, 240_000)
})
