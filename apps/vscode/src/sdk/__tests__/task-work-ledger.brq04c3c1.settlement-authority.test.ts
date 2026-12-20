/**
 * ACT-CLINEMM-VE-BRQ-04-C3-C1 — SETTLEMENT AUTHORITY INTEGRITY WITNESSES.
 *
 * ISOLATED LOCAL SYNTHETIC fixtures — no real user data, no live install.
 *
 * These witnesses drive the REPAIRED production route end-to-end at the actual
 * owner: C2 host admission -> incumbent request_verification -> pre-evaluation
 * obligation binding -> real committed-subject Bun runs via
 * BroPairedEvidenceAuthority -> real paired evidence admission ->
 * coordinator.settleBaselineRelativeObligation (authority-owned evidence,
 * bound obligation, frozen classifyBroPair/admitBroCredit) -> compiled Elm
 * kernel consume_verification with EFFECT-TIME re-resolution and re-derivation.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import {
	type BroCandidateLaunchResult,
	type BroComparisonAuthorization,
	type BroObligationBindingRef,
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
} from "../task-work-ledger/committed-subject-qualification"
import { TWL_CRITERION_BASELINE_RELATIVE } from "../task-work-ledger/contracts"
import { TaskWorkLedgerCoordinator } from "../task-work-ledger/coordinator"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"

const KERNEL_PATH = fileURLToPath(new URL("../../../elm/task-work-ledger/vendor/task-work-ledger.js", import.meta.url))
const ADMISSION_ENV = "CLINEMM_TWL_BASELINE_RELATIVE_ADMISSION"
const TASK_ID = "task-brq04c3c1"

const BUN_EXECUTABLE = (() => {
	const versions = process.versions as Record<string, string | undefined>
	if (versions.bun !== undefined) return process.execPath
	const candidates = [path.join(process.env.HOME ?? "", ".bun", "bin", "bun"), "/opt/homebrew/bin/bun", "/usr/local/bin/bun"]
	const found = candidates.find((candidate) => fs.existsSync(candidate))
	if (found === undefined) throw new Error("the BRQ-04-C3-C1 witnesses require a bun runtime")
	return found
})()

const CORRECT_SOURCE =
	"export function add(left: number, right: number): number {\n\treturn left + right\n}\n\nexport function mul(left: number, right: number): number {\n\treturn left * right\n}\n"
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
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "brq04c3c1-repo-"))
	tempRoots.push(root)
	git(root, ["init", "-q", "-b", "main"])
	git(root, ["config", "user.email", "brq04c3c1@example.invalid"])
	git(root, ["config", "user.name", "BRQ-04-C3-C1"])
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
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "brq04c3c1-evidence-"))
	tempRoots.push(root)
	return root
}
function fixtureCheck(): CommittedSubjectCheckDefinition {
	const definition = defineCommittedSubjectCheck({
		checkId: "brq04c3c1.fixture.bun-test.v1",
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
	sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), "twl-brq04c3c1-"))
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
async function observe(input: {
	readonly authority: BroPairedEvidenceAuthority
	readonly repository: string
	readonly commit: string
	readonly check: CommittedSubjectCheckDefinition
	readonly invocationId: string
}): Promise<BroObservationBinding> {
	const result = await runCommittedSubjectQualification({
		invocationId: input.invocationId,
		taskId: TASK_ID,
		repositoryRoot: input.repository,
		revision: input.commit,
		check: input.check,
		manager: createManager(),
		evidenceDestination: evidenceRoot(),
		waitBudgetMs: 60_000,
	})
	if (result.evidence === null || result.execution === null) throw new Error(`no evidence for ${input.invocationId}`)
	const expectation: BroObservationExpectation = {
		role: "baseline",
		invocationId: input.invocationId,
		taskId: TASK_ID,
		repositoryRoot: input.repository,
		commitOid: input.commit,
		treeOid: treeOf(input.repository, input.commit),
		check: input.check,
		terminal: terminalFactsOf(result),
	}
	const admission = input.authority.captureObservation({ expectation, manifestPath: result.evidence.manifestPath })
	if (admission.kind !== "admitted_observation") throw new Error(`baseline refused: ${admission.reason}`)
	return admission.binding
}

/** The obligation association bound BEFORE the candidate evaluation. */
function obligationFor(sessionId: string, requestRevision: number): BroObligationBindingRef {
	return {
		taskId: TASK_ID,
		sessionId,
		itemId: "rel-1",
		conditionId: "cond:candidate preserves the baseline behaviour",
		requestRevision,
	}
}
function openLedger(sessionId: string): Promise<TaskWorkLedgerCoordinator> {
	return TaskWorkLedgerCoordinator.open({
		sessionId,
		taskId: TASK_ID,
		objective: "brq04c3c1 settlement authority integrity",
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
async function authorizedCandidate(input: {
	readonly authority: BroPairedEvidenceAuthority
	readonly repository: string
	readonly commit: string
	readonly check: CommittedSubjectCheckDefinition
	readonly invocationId: string
	readonly obligation: BroObligationBindingRef
}): Promise<{ authorization: AuthorizedComparison; binding: BroObservationBinding }> {
	const authorization = input.authority.authorizeComparison({
		candidateCommitOid: input.commit,
		candidateTreeOid: treeOf(input.repository, input.commit),
		candidateInvocationId: input.invocationId,
		obligation: input.obligation,
	})
	if (authorization.kind !== "authorized") {
		throw new Error(`authorization refused: ${authorization.reason} (${authorization.detail})`)
	}
	const launched: BroCandidateLaunchResult = await input.authority.launchAuthorizedCandidate({
		authorizationRevision: authorization.revision,
		evaluationId: authorization.evaluationId,
		repositoryRoot: input.repository,
		taskId: TASK_ID,
		check: input.check,
		manager: createManager(),
		evidenceDestination: evidenceRoot(),
		waitBudgetMs: 60_000,
	})
	if (launched.kind !== "captured") throw new Error(`candidate launch refused: ${launched.reason} (${launched.detail})`)
	return { authorization, binding: launched.binding }
}

interface Fixture {
	readonly coordinator: TaskWorkLedgerCoordinator
	readonly authority: BroPairedEvidenceAuthority
	readonly obligation: BroObligationBindingRef
	readonly repository: string
	readonly check: CommittedSubjectCheckDefinition
	readonly baseline: BroObservationBinding
	readonly candidate: BroObservationBinding
}

async function settleableFixture(sessionId: string): Promise<Fixture> {
	const repository = createRepository()
	const baselineCommit = commitFiles(
		repository,
		{ "src/calc.ts": CORRECT_SOURCE, "test/calc.test.ts": TEST_FILE },
		"clean baseline",
	)
	const candidateCommit = commitFiles(repository, { "src/README.md": "comment-only successor\n" }, "clean successor")
	const check = fixtureCheck()
	const authority = new BroPairedEvidenceAuthority()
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
	const pending = itemOf(coordinator.model(), "rel-1")?.pendingRequestRevision
	if (typeof pending !== "number") throw new Error("the request lifecycle bound no request revision")
	const obligation = obligationFor(sessionId, pending)
	const b1 = await observe({ authority, repository, commit: baselineCommit, check, invocationId: "inv-b1" })
	const b2 = await observe({ authority, repository, commit: baselineCommit, check, invocationId: "inv-b2" })
	expect(authority.establishBaseline({ observations: [b1, b2] }).kind).toBe("established")
	const c1 = await authorizedCandidate({
		authority,
		repository,
		commit: candidateCommit,
		check,
		invocationId: "inv-c1",
		obligation,
	})
	const c2 = await authorizedCandidate({
		authority,
		repository,
		commit: candidateCommit,
		check,
		invocationId: "inv-c2",
		obligation,
	})
	void c1
	const admission = authority.admitPairedEvidence({
		baseline: b1,
		candidate: c2.binding,
		authorizationRevision: c2.authorization.revision,
		evaluationId: c2.authorization.evaluationId,
	})
	expect(admission.kind).toBe("admitted")
	return {
		coordinator,
		authority,
		obligation,
		repository,
		check,
		baseline: b1,
		candidate: c2.binding,
	}
}

describe("ACT-CLINEMM-VE-BRQ-04-C3-C1 — S05 effect-time currentness at the consuming effect", () => {
	test("S05: a legitimate supersession AFTER the decision and BEFORE the consuming effect refuses with NO committed state, while the adjacent valid control commits", async () => {
		// VALID CONTROL through the SAME actual route and the same wrapper shape.
		const control = await settleableFixture("session-brq04c3c1-s05-control")
		let controlResolutionCalls = 0
		const controlAuthority = {
			snapshot: () => control.authority.snapshot(),
			resolveSettlementEvidence: (input: { readonly consuming: BroObligationBindingRef }) => {
				controlResolutionCalls += 1
				return control.authority.resolveSettlementEvidence(input)
			},
		}
		const controlSettled = await control.coordinator.settleBaselineRelativeObligation({
			itemId: "rel-1",
			receiptId: "rel-receipt-c3c1-s05-control",
			authority: controlAuthority,
		})
		expect(controlSettled.kind).toBe("committed")
		// The consuming effect RE-RESOLVED and RE-DERIVED the owned evidence.
		expect(controlResolutionCalls).toBe(2)
		const controlReceipt = ((itemOf(control.coordinator.model(), "rel-1")?.receipts ?? []) as Array<Record<string, unknown>>)[0]
		expect(controlReceipt.relativeResult).toBe("pass")
		expect(controlReceipt.criterion).toBe(TWL_CRITERION_BASELINE_RELATIVE)

		// INTERVENING LEGITIMATE CHANGE between the decision and the consuming effect.
		const fixture = await settleableFixture("session-brq04c3c1-s05-intervened")
		const before = fixture.coordinator.model()
		let superseded = false
		let intervenedResolutionCalls = 0
		const interveningAuthority = {
			snapshot: () => fixture.authority.snapshot(),
			resolveSettlementEvidence: (input: { readonly consuming: BroObligationBindingRef }) => {
				intervenedResolutionCalls += 1
				const resolved = fixture.authority.resolveSettlementEvidence(input)
				if (!superseded) {
					superseded = true
					// A LEGITIMATE fresh comparison authorization, committed by the
					// ordinary lifecycle AFTER the canonical decision was derived and
					// BEFORE the serialized consuming effect.
					queueMicrotask(() => {
						fixture.authority.authorizeComparison({
							candidateCommitOid: fixture.candidate.observation.subjectCommitOid,
							candidateTreeOid: fixture.candidate.observation.subjectTreeOid,
							candidateInvocationId: "inv-successor",
							obligation: fixture.obligation,
						})
					})
				}
				return resolved
			},
		}
		const intervened = await fixture.coordinator.settleBaselineRelativeObligation({
			itemId: "rel-1",
			receiptId: "rel-receipt-c3c1-s05-intervened",
			authority: interveningAuthority,
		})
		expect(intervened.kind).toBe("refused")
		if (intervened.kind !== "refused") return
		// The refusal comes from the EFFECT-TIME re-resolution, not from the
		// decision: the decision already resolved once (call #1), and the
		// consuming effect resolved a second time and saw the supersession.
		expect(intervenedResolutionCalls).toBe(2)
		expect(intervened.violation.startsWith("relative_settlement_authority_stale:")).toBe(true)
		const rel = itemOf(fixture.coordinator.model(), "rel-1")
		expect(rel?.state).toBe("awaiting_verification")
		expect(((rel?.receipts ?? []) as unknown[]).length).toBe(0)
		expect((fixture.coordinator.model() as { revision: number }).revision).toBe((before as { revision: number }).revision)
	}, 240_000)
})

describe("ACT-CLINEMM-VE-BRQ-04-C3-C1 — S04 bound obligation association", () => {
	test("S04: an obsolete bound association cannot settle the current request; a FRESH legitimate successor bound to the current request settles", async () => {
		const fixture = await settleableFixture("session-brq04c3c1-s04")
		const currentRevision = fixture.obligation.requestRevision
		// An OBSOLETE bound association: a comparison authorized against the request
		// revision that existed BEFORE the incumbent request_verification issued the
		// consuming request. The authority binds exactly what it was given; it never
		// fills a field from the destination ledger, and settlement VALIDATES the
		// stored relation against the consuming request.
		const obsoleteObligation: BroObligationBindingRef = {
			...fixture.obligation,
			requestRevision: currentRevision - 1,
		}
		const obsoleteCandidate = await authorizedCandidate({
			authority: fixture.authority,
			repository: fixture.repository,
			commit: fixture.candidate.observation.subjectCommitOid,
			check: fixture.check,
			invocationId: "inv-s04-obsolete",
			obligation: obsoleteObligation,
		})
		const obsoleteAdmission = fixture.authority.admitPairedEvidence({
			baseline: fixture.baseline,
			candidate: obsoleteCandidate.binding,
			authorizationRevision: obsoleteCandidate.authorization.revision,
			evaluationId: obsoleteCandidate.authorization.evaluationId,
		})
		expect(obsoleteAdmission.kind).toBe("admitted")

		const before = fixture.coordinator.model()
		const obsolete = await fixture.coordinator.settleBaselineRelativeObligation({
			itemId: "rel-1",
			receiptId: "rel-receipt-c3c1-s04-obsolete",
			authority: fixture.authority,
		})
		expect(obsolete.kind).toBe("refused")
		if (obsolete.kind !== "refused") return
		expect(obsolete.violation).toBe("relative_settlement_binding_stale:rel-1")
		const unchanged = itemOf(fixture.coordinator.model(), "rel-1")
		expect(unchanged?.state).toBe("awaiting_verification")
		expect(((unchanged?.receipts ?? []) as unknown[]).length).toBe(0)
		expect((fixture.coordinator.model() as { revision: number }).revision).toBe((before as { revision: number }).revision)

		// FRESH legitimate successor: a new comparison authorization bound to the
		// CURRENT consuming request, a fresh authorized candidate occurrence, a fresh
		// admitted pair. The SAME route then settles.
		const freshCandidate = await authorizedCandidate({
			authority: fixture.authority,
			repository: fixture.repository,
			commit: fixture.candidate.observation.subjectCommitOid,
			check: fixture.check,
			invocationId: "inv-s04-successor",
			obligation: fixture.obligation,
		})
		const freshAdmission = fixture.authority.admitPairedEvidence({
			baseline: fixture.baseline,
			candidate: freshCandidate.binding,
			authorizationRevision: freshCandidate.authorization.revision,
			evaluationId: freshCandidate.authorization.evaluationId,
		})
		expect(freshAdmission.kind).toBe("admitted")
		const settled = await fixture.coordinator.settleBaselineRelativeObligation({
			itemId: "rel-1",
			receiptId: "rel-receipt-c3c1-s04-successor",
			authority: fixture.authority,
		})
		expect(settled.kind).toBe("committed")
		if (settled.kind !== "committed") return
		const receipt = ((itemOf(settled.model, "rel-1")?.receipts ?? []) as Array<Record<string, unknown>>)[0]
		expect(receipt.relativeResult).toBe("pass")
		const binding = receipt.relativeBinding as Record<string, unknown>
		expect(binding.requestRevision).toBe(currentRevision)
		expect(binding.taskId).toBe(TASK_ID)
		expect(binding.sessionId).toBe("session-brq04c3c1-s04")
		expect(binding.itemId).toBe("rel-1")
	}, 240_000)
})
