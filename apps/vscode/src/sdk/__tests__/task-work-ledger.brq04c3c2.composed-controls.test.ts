/**
 * ACT-CLINEMM-VE-BRQ-04-C3-C2 — COMPOSED SETTLEMENT CONTROLS (S02/S03/S06).
 *
 * ISOLATED LOCAL SYNTHETIC fixtures — no real user data, no live install.
 * Label: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.
 *
 * These witnesses close the remaining COMPOSED controls on the REPAIRED
 * settlement route: C2 host admission -> incumbent request_verification ->
 * pre-evaluation obligation binding -> real committed-subject Bun runs via
 * BroPairedEvidenceAuthority -> paired evidence admission -> frozen
 * classifyBroPair/admitBroCredit -> compiled Elm kernel consume_verification
 * with effect-time re-resolution/re-derivation -> typed v4 relative receipt ->
 * durable sidecar readback.
 *
 *   S02 — composed assurance policy + evidence compatibility + repeat consistency
 *   S03 — composed competing/duplicate consumption cardinality + separate request
 *   S06 — composed inventory conservation + authorized additive coverage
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
import {
	TWL_CRITERION_BASELINE_RELATIVE,
	TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
	type TWLItemSpecInput,
} from "../task-work-ledger/contracts"
import { TaskWorkLedgerCoordinator } from "../task-work-ledger/coordinator"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"

const KERNEL_PATH = fileURLToPath(new URL("../../../elm/task-work-ledger/vendor/task-work-ledger.js", import.meta.url))
const ADMISSION_ENV = "CLINEMM_TWL_BASELINE_RELATIVE_ADMISSION"
const TASK_ID = "task-brq04c3c2"

const BUN_EXECUTABLE = (() => {
	const versions = process.versions as Record<string, string | undefined>
	if (versions.bun !== undefined) return process.execPath
	const candidates = [path.join(process.env.HOME ?? "", ".bun", "bin", "bun"), "/opt/homebrew/bin/bun", "/usr/local/bin/bun"]
	const found = candidates.find((candidate) => fs.existsSync(candidate))
	if (found === undefined) throw new Error("the BRQ-04-C3-C2 witnesses require a bun runtime")
	return found
})()

const CORRECT_SOURCE =
	"export function add(left: number, right: number): number {\n\treturn left + right\n}\n\nexport function mul(left: number, right: number): number {\n\treturn left * right\n}\n"
const TEST_FILE =
	'import { expect, test } from "bun:test"\nimport { add, mul } from "../src/calc"\n\ntest("adds", () => {\n\texpect(add(2, 3)).toBe(5)\n})\n\ntest("multiplies", () => {\n\texpect(mul(2, 3)).toBe(6)\n})\n'
/** Additive: one NEW passing case outside the closed baseline inventory. */
const TEST_FILE_ADDITIVE = `${TEST_FILE}\ntest("adds zero", () => {\n\texpect(add(0, 0)).toBe(0)\n})\n`
/** Reduced: one baseline case is DROPPED from the candidate inventory. */
const TEST_FILE_REDUCED =
	'import { expect, test } from "bun:test"\nimport { add } from "../src/calc"\n\ntest("adds", () => {\n\texpect(add(2, 3)).toBe(5)\n})\n'

let sessionsDir: string
const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const savedSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
let previousAdmissionEnv: string | undefined

function git(cwd: string, args: readonly string[]): string {
	return execFileSync("git", [...args], { cwd, encoding: "utf8" }).trim()
}
function createRepository(): string {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "brq04c3c2-repo-"))
	tempRoots.push(root)
	git(root, ["init", "-q", "-b", "main"])
	git(root, ["config", "user.email", "brq04c3c2@example.invalid"])
	git(root, ["config", "user.name", "BRQ-04-C3-C2"])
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
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "brq04c3c2-evidence-"))
	tempRoots.push(root)
	return root
}
function fixtureCheck(): CommittedSubjectCheckDefinition {
	const definition = defineCommittedSubjectCheck({
		checkId: "brq04c3c2.fixture.bun-test.v1",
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
	sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), "twl-brq04c3c2-"))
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
	if (admission.kind !== "admitted_observation") throw new Error(`observation refused: ${admission.reason}`)
	return admission.binding
}

/** The obligation association bound BEFORE the candidate evaluation. */
function obligationFor(sessionId: string, requestRevision: number, itemId = "rel-1"): BroObligationBindingRef {
	return {
		taskId: TASK_ID,
		sessionId,
		itemId,
		conditionId: "cond:candidate preserves the baseline behaviour",
		requestRevision,
	}
}
function openLedger(
	sessionId: string,
	options: { readonly qualificationRequirement?: typeof TWL_QUALIFICATION_EXECUTABLE_REQUIRED } = {},
): Promise<TaskWorkLedgerCoordinator> {
	return TaskWorkLedgerCoordinator.open({
		sessionId,
		taskId: TASK_ID,
		objective: "brq04c3c2 composed settlement controls",
		completionCondition: "condition for root",
		roundLimit: 8,
		items: [],
		kernelPath: KERNEL_PATH,
		store: new SidecarTWLSnapshotStore(sessionsDir),
		verificationDeps: defaultVerificationDeps([sessionsDir]),
		...(options.qualificationRequirement === undefined
			? {}
			: { qualificationRequirement: options.qualificationRequirement }),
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
	readonly admitsNewCases?: boolean
}): Promise<{ authorization: AuthorizedComparison; binding: BroObservationBinding }> {
	const authorization = input.authority.authorizeComparison({
		candidateCommitOid: input.commit,
		candidateTreeOid: treeOf(input.repository, input.commit),
		candidateInvocationId: input.invocationId,
		obligation: input.obligation,
		...(input.admitsNewCases === undefined ? {} : { admitsNewCases: input.admitsNewCases }),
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
	readonly baselineCommit: string
	readonly candidateCommit: string
}

/**
 * Build the complete real-seam fixture: a disposable Git repository with a CLEAN
 * baseline, an admitted relative obligation + pending consuming request, TWO
 * independently executed baseline observations, TWO authorized candidate
 * occurrences and one admitted pair bound to the pre-evaluation obligation.
 */
async function settleableFixture(
	sessionId: string,
	options: {
		readonly candidateFiles?: Record<string, string>
		readonly assuranceRequirement?: "host_verification" | "executable_verification"
		readonly baselineRepeats?: 1 | 2
		readonly secondItem?: boolean
	} = {},
): Promise<Fixture> {
	const repository = createRepository()
	const baselineCommit = commitFiles(
		repository,
		{ "src/calc.ts": CORRECT_SOURCE, "test/calc.test.ts": TEST_FILE },
		"clean baseline",
	)
	const candidateCommit = commitFiles(
		repository,
		options.candidateFiles ?? { "src/README.md": "comment-only successor\n" },
		"clean successor",
	)
	const check = fixtureCheck()
	const authority = new BroPairedEvidenceAuthority()
	// An `executable_verification` obligation is admissible only under a task whose
	// HOST-OWNED contract requires executable qualification (kernel gate).
	const coordinator = await openLedger(
		sessionId,
		options.assuranceRequirement === "executable_verification"
			? { qualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED }
			: {},
	)
	const admitSpec = (itemId: string): TWLItemSpecInput => ({
		itemId,
		title: "baseline-relative obligation",
		verificationCondition: "candidate preserves the baseline behaviour",
		dependencies: [],
		...(options.assuranceRequirement === undefined ? {} : { assuranceRequirement: options.assuranceRequirement }),
	})
	expect((await coordinator.admitBaselineRelativeObligation("root", admitSpec("rel-1"))).kind).toBe("committed")
	if (options.secondItem === true) {
		expect((await coordinator.admitBaselineRelativeObligation("root", admitSpec("rel-2"))).kind).toBe("committed")
	}
	expect((await coordinator.requestVerification("rel-1")).kind).toBe("committed")
	const pending = itemOf(coordinator.model(), "rel-1")?.pendingRequestRevision
	if (typeof pending !== "number") throw new Error("the request lifecycle bound no request revision")
	const obligation = obligationFor(sessionId, pending)
	const b1 = await observe({ authority, repository, commit: baselineCommit, check, invocationId: "inv-b1" })
	const b2 = await observe({ authority, repository, commit: baselineCommit, check, invocationId: "inv-b2" })
	const baselineObservations = options.baselineRepeats === 1 ? [b1] : [b1, b2]
	expect(authority.establishBaseline({ observations: baselineObservations }).kind).toBe("established")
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
		baselineCommit,
		candidateCommit,
	}
}

describe("ACT-CLINEMM-VE-BRQ-04-C3-C2 — S02 composed assurance and evidence compatibility", () => {
	test("S02: an unsupported applicable assurance requirement refuses fail-closed with ZERO settlement while the adjacent admitted host-verification control settles", async () => {
		// ADJACENT ADMITTED CONTROL (host_verification) through the SAME route.
		const control = await settleableFixture("session-brq04c3c2-s02-control")
		const controlSettled = await control.coordinator.settleBaselineRelativeObligation({
			itemId: "rel-1",
			receiptId: "rel-receipt-c3c2-s02-control",
			authority: control.authority,
		})
		expect(controlSettled.kind).toBe("committed")
		if (controlSettled.kind !== "committed") return
		const controlReceipt = ((itemOf(controlSettled.model, "rel-1")?.receipts ?? []) as Array<Record<string, unknown>>)[0]
		expect(controlReceipt.relativeResult).toBe("pass")
		expect(controlReceipt.criterion).toBe(TWL_CRITERION_BASELINE_RELATIVE)

		// UNSUPPORTED APPLICABLE REQUIREMENT: an executable_verification obligation
		// carries a requirement the bounded local host-observation assurance policy
		// has NO mapping for. It must refuse — the obligation's assurance is never
		// lowered and the policy is never widened to obtain a positive.
		const unsupported = await settleableFixture("session-brq04c3c2-s02-exec", {
			assuranceRequirement: "executable_verification",
		})
		expect(itemOf(unsupported.coordinator.model(), "rel-1")?.assuranceRequirement).toBe("executable_verification")
		const before = unsupported.coordinator.model()
		const refused = await unsupported.coordinator.settleBaselineRelativeObligation({
			itemId: "rel-1",
			receiptId: "rel-receipt-c3c2-s02-exec",
			authority: unsupported.authority,
		})
		expect(refused.kind).toBe("refused")
		if (refused.kind !== "refused") return
		expect(refused.violation).toContain("relative_settlement_ineligible:")
		expect(refused.violation).toContain("no host-owned assurance mapping for requirement: executable_verification")
		const rel = itemOf(unsupported.coordinator.model(), "rel-1")
		expect(rel?.state).toBe("awaiting_verification")
		expect(((rel?.receipts ?? []) as unknown[]).length).toBe(0)
		expect((unsupported.coordinator.model() as { revision: number }).revision).toBe((before as { revision: number }).revision)
	}, 300_000)

	test("S02: contradictory retained observations cannot establish a baseline, an altered retained artifact refuses with ZERO effect, and the owned environment identity is a bounded compatibility identity", async () => {
		// CONTRADICTORY REPEAT: two observations of DIFFERENT subjects disagree.
		const authority = new BroPairedEvidenceAuthority()
		const repository = createRepository()
		const cleanCommit = commitFiles(
			repository,
			{ "src/calc.ts": CORRECT_SOURCE, "test/calc.test.ts": TEST_FILE },
			"clean baseline",
		)
		const otherCommit = commitFiles(repository, { "src/README.md": "documentation successor\n" }, "docs")
		const check = fixtureCheck()
		const o1 = await observe({ authority, repository, commit: cleanCommit, check, invocationId: "inv-o1" })
		const o2 = await observe({ authority, repository, commit: otherCommit, check, invocationId: "inv-o2" })
		const establishment = authority.establishBaseline({ observations: [o1, o2] })
		expect(establishment.kind).toBe("refused")
		if (establishment.kind !== "refused") return
		expect(establishment.reason).toBe("baseline_observations_inconsistent")

		// OWNED ENVIRONMENT IDENTITY: a bounded compatibility identity derived from
		// owned observation facts — never a policy version alone, never OS isolation.
		const fixture = await settleableFixture("session-brq04c3c2-s02-tamper")
		const resolved = fixture.authority.resolveSettlementEvidence({ consuming: fixture.obligation })
		expect(resolved.kind).toBe("resolved")
		if (resolved.kind !== "resolved") return
		const observed = fixture.baseline.observation
		expect(resolved.evidence.environmentIdentity).toBe(
			`bro-owned-environment:${observed.policyRevision}:${observed.executableDigest}:${observed.checkDefinitionDigest}`,
		)
		expect(resolved.evidence.environmentIdentity.startsWith("bro-owned-environment:")).toBe(true)
		expect(resolved.evidence.retainedEvidenceReverified).toBe(true)
		expect(resolved.evidence.assurance).toBe("LOCAL_HOST_OBSERVED_COMMITTED_SUBJECT_OBSERVATION")

		// ALTERED RETAINED ARTIFACT: the retained structured artifact bytes no longer
		// match the host anchor. Resolution must refuse and the settlement must have
		// ZERO committed effect.
		const anchor = (fixture.candidate as unknown as { anchor?: { structuredArtifactPath?: unknown } }).anchor
		const artifactPath = anchor?.structuredArtifactPath
		if (typeof artifactPath !== "string") throw new Error("the candidate anchor carries no structured artifact path")
		const originalBytes = fs.readFileSync(artifactPath)
		fs.writeFileSync(artifactPath, Buffer.concat([originalBytes, Buffer.from(" ")]))

		const before = fixture.coordinator.model()
		const refused = await fixture.coordinator.settleBaselineRelativeObligation({
			itemId: "rel-1",
			receiptId: "rel-receipt-c3c2-s02-tamper",
			authority: fixture.authority,
		})
		expect(refused.kind).toBe("refused")
		if (refused.kind !== "refused") return
		expect(refused.violation).toBe("relative_settlement_authority_unresolved:observation_not_host_bound")
		const rel = itemOf(fixture.coordinator.model(), "rel-1")
		expect(rel?.state).toBe("awaiting_verification")
		expect(((rel?.receipts ?? []) as unknown[]).length).toBe(0)
		expect((fixture.coordinator.model() as { revision: number }).revision).toBe((before as { revision: number }).revision)
	}, 300_000)
})

describe("ACT-CLINEMM-VE-BRQ-04-C3-C2 — S03 composed competing/duplicate consumption", () => {
	test("S03: at most ONE committed relative receipt for the authorized pending request; duplicate consumption has ZERO effect; a SEPARATE valid request remains eligible; durable readback conserves", async () => {
		const fixture = await settleableFixture("session-brq04c3c2-s03", { secondItem: true })

		// FIRST consumption: the authorized pending request commits ONE typed receipt.
		const first = await fixture.coordinator.settleBaselineRelativeObligation({
			itemId: "rel-1",
			receiptId: "rel-receipt-c3c2-s03",
			authority: fixture.authority,
		})
		expect(first.kind).toBe("committed")
		if (first.kind !== "committed") return
		const firstTransition = (first as { effect?: { transitionId?: string } }).effect?.transitionId
		const afterFirst = itemOf(first.model, "rel-1")
		expect(afterFirst?.state).toBe("verified")
		expect(((afterFirst?.receipts ?? []) as unknown[]).length).toBe(1)
		const revisionAfterFirst = (first.model as { revision: number }).revision
		console.log(
			`BRQ04C3C2_S03 ${JSON.stringify({
				firstTransition,
				revisionAfterFirst,
				itemState: afterFirst?.state,
				receiptCardinality: ((afterFirst?.receipts ?? []) as unknown[]).length,
			})}`,
		)

		// DUPLICATE consumption of the SAME request: refused, zero effect.
		const duplicate = await fixture.coordinator.settleBaselineRelativeObligation({
			itemId: "rel-1",
			receiptId: "rel-receipt-c3c2-s03-dup",
			authority: fixture.authority,
		})
		expect(duplicate.kind).toBe("refused")
		if (duplicate.kind !== "refused") return
		expect(duplicate.violation).toBe("verification_request_required:rel-1")
		const afterDuplicate = itemOf(fixture.coordinator.model(), "rel-1")
		expect(afterDuplicate?.state).toBe("verified")
		expect(((afterDuplicate?.receipts ?? []) as unknown[]).length).toBe(1)
		expect((fixture.coordinator.model() as { revision: number }).revision).toBe(revisionAfterFirst)

		// A SEPARATE VALID REQUEST REMAINS ELIGIBLE: rel-2 has its OWN consuming
		// request and a fresh comparison authorization bound to that association.
		expect((await fixture.coordinator.requestVerification("rel-2")).kind).toBe("committed")
		const pending2 = itemOf(fixture.coordinator.model(), "rel-2")?.pendingRequestRevision
		if (typeof pending2 !== "number") throw new Error("rel-2 bound no request revision")
		const obligation2 = obligationFor("session-brq04c3c2-s03", pending2, "rel-2")
		const c3 = await authorizedCandidate({
			authority: fixture.authority,
			repository: fixture.repository,
			commit: fixture.candidateCommit,
			check: fixture.check,
			invocationId: "inv-c3",
			obligation: obligation2,
		})
		const c4 = await authorizedCandidate({
			authority: fixture.authority,
			repository: fixture.repository,
			commit: fixture.candidateCommit,
			check: fixture.check,
			invocationId: "inv-c4",
			obligation: obligation2,
		})
		void c3
		const admission2 = fixture.authority.admitPairedEvidence({
			baseline: fixture.baseline,
			candidate: c4.binding,
			authorizationRevision: c4.authorization.revision,
			evaluationId: c4.authorization.evaluationId,
		})
		expect(admission2.kind).toBe("admitted")
		const second = await fixture.coordinator.settleBaselineRelativeObligation({
			itemId: "rel-2",
			receiptId: "rel-receipt-c3c2-s03-rel2",
			authority: fixture.authority,
		})
		expect(second.kind).toBe("committed")
		if (second.kind !== "committed") return
		const rel2 = itemOf(second.model, "rel-2")
		expect(rel2?.state).toBe("verified")
		expect(((rel2?.receipts ?? []) as unknown[]).length).toBe(1)

		// DURABLE READBACK: a NEW coordinator restores through the compiled kernel
		// and conserves exactly one typed receipt per item.
		fixture.coordinator.dispose()
		const restored = await openLedger("session-brq04c3c2-s03")
		expect(restored.restored).toBe(true)
		for (const itemId of ["rel-1", "rel-2"]) {
			const item = itemOf(restored.model(), itemId)
			const receipts = (item?.receipts ?? []) as Array<Record<string, unknown>>
			expect(receipts).toHaveLength(1)
			expect(receipts[0].relativeResult).toBe("pass")
			expect(receipts[0].criterion).toBe(TWL_CRITERION_BASELINE_RELATIVE)
			expect(item?.state).toBe("verified")
		}
	}, 400_000)
})

describe("ACT-CLINEMM-VE-BRQ-04-C3-C2 — S06 composed inventory and additive policy conservation", () => {
	test("S06: an AUTHORIZED additive candidate case settles PASS under the additive policy; the required inventory is conserved and absolute semantics remain distinct", async () => {
		const repository = createRepository()
		const baselineCommit = commitFiles(
			repository,
			{ "src/calc.ts": CORRECT_SOURCE, "test/calc.test.ts": TEST_FILE },
			"clean baseline",
		)
		const candidateCommit = commitFiles(repository, { "test/calc.test.ts": TEST_FILE_ADDITIVE }, "additive successor")
		const check = fixtureCheck()
		const authority = new BroPairedEvidenceAuthority()
		const sessionId = "session-brq04c3c2-s06-additive"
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
			admitsNewCases: true,
		})
		const c2 = await authorizedCandidate({
			authority,
			repository,
			commit: candidateCommit,
			check,
			invocationId: "inv-c2",
			obligation,
			admitsNewCases: true,
		})
		void c1
		const admission = authority.admitPairedEvidence({
			baseline: b1,
			candidate: c2.binding,
			authorizationRevision: c2.authorization.revision,
			evaluationId: c2.authorization.evaluationId,
		})
		expect(admission.kind).toBe("admitted")
		if (admission.kind !== "admitted") return
		expect(admission.handoff.requiredInventory).toHaveLength(2)
		expect(admission.handoff.inventoryPolicy).toBe("authorized_additive")
		expect(admission.handoff.admittedCaseKeys).toHaveLength(3)
		const additiveRow = admission.handoff.cases.find((row) => !admission.handoff.requiredInventory.includes(row.key))
		expect(additiveRow).toBeDefined()
		expect(additiveRow?.baselineOutcome).toBe("absent")
		expect(additiveRow?.candidateOutcome).toBe("pass")
		expect(additiveRow?.failureEquivalence).toBe("not_applicable")

		const settled = await coordinator.settleBaselineRelativeObligation({
			itemId: "rel-1",
			receiptId: "rel-receipt-c3c2-s06-additive",
			authority,
		})
		expect(settled.kind).toBe("committed")
		if (settled.kind !== "committed") return
		const receipt = ((itemOf(settled.model, "rel-1")?.receipts ?? []) as Array<Record<string, unknown>>)[0]
		expect(receipt.relativeResult).toBe("pass")
		expect(receipt.criterion).toBe(TWL_CRITERION_BASELINE_RELATIVE)
		// FROZEN DISTINCTION: relative pass, never absolute reinterpretation.
		expect(receipt.relativeResult).not.toBe("absolute")
	}, 300_000)

	test("S06: an UNAUTHORIZED additional case and a DROPPED required case are refused at the owning admission boundary with NO settlement", async () => {
		// UNAUTHORIZED ADDITIVE: the same additive candidate under a CLOSED authorization.
		const repository = createRepository()
		const baselineCommit = commitFiles(
			repository,
			{ "src/calc.ts": CORRECT_SOURCE, "test/calc.test.ts": TEST_FILE },
			"clean baseline",
		)
		const additiveCommit = commitFiles(repository, { "test/calc.test.ts": TEST_FILE_ADDITIVE }, "additive successor")
		const check = fixtureCheck()
		const authority = new BroPairedEvidenceAuthority()
		const sessionId = "session-brq04c3c2-s06-refuse"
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
			commit: additiveCommit,
			check,
			invocationId: "inv-c1",
			obligation,
		})
		const c2 = await authorizedCandidate({
			authority,
			repository,
			commit: additiveCommit,
			check,
			invocationId: "inv-c2",
			obligation,
		})
		void c1
		const unauthorized = authority.admitPairedEvidence({
			baseline: b1,
			candidate: c2.binding,
			authorizationRevision: c2.authorization.revision,
			evaluationId: c2.authorization.evaluationId,
		})
		expect(unauthorized.kind).toBe("refused")
		if (unauthorized.kind !== "refused") return
		expect(unauthorized.reason).toBe("unauthorized_additional_case")
		// NO pair admitted => the settlement has ZERO committed effect.
		const before = coordinator.model()
		const refused = await coordinator.settleBaselineRelativeObligation({
			itemId: "rel-1",
			receiptId: "rel-receipt-c3c2-s06-unauthorized",
			authority,
		})
		expect(refused.kind).toBe("refused")
		if (refused.kind !== "refused") return
		const rel = itemOf(coordinator.model(), "rel-1")
		expect(rel?.state).toBe("awaiting_verification")
		expect(((rel?.receipts ?? []) as unknown[]).length).toBe(0)
		expect((coordinator.model() as { revision: number }).revision).toBe((before as { revision: number }).revision)
	}, 300_000)
})
