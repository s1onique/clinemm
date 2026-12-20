/**
 * ACT-CLINEMM-VE-BRQ-04-A — W3 REAL PAIRED-EVIDENCE MAPPING WITNESS (NO SETTLEMENT).
 *
 * Drives the ACTUAL incumbent committed-subject Bun producer + the corrected
 * BRQ-03-C1 host-owned paired-evidence authority against ONE disposable Git repo,
 * then maps each real admitted pair into the PURE production decision domain
 * (`baseline-relative-decision.ts`) and runs `classifyBroPair`.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL (disposable owned repo).
 * NOT a verdict, NOT absolute credit, NOT relative credit issuance, NOT settlement.
 * Only facts the host actually supplies are mapped; every unavailable formal
 * premise is recorded explicitly (never invented).
 */
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { CommandJobManager } from "../../../../apps/vscode/src/sdk/command-job-manager"
import {
	BRO_ASSURANCE_CLASS,
	type BroObservationBinding,
	BroPairedEvidenceAuthority,
	type BroPairedEvidenceHandoff,
} from "../../../../apps/vscode/src/sdk/task-work-ledger/baseline-relative-observation"
import {
	defineCommittedSubjectCheck,
	runCommittedSubjectQualification,
} from "../../../../apps/vscode/src/sdk/task-work-ledger/committed-subject-qualification"
import {
	type BroDecisionCaseEntry,
	type BroDecisionDefinitionId,
	type BroDecisionObservation,
	type BroDecisionRunnerId,
	type BroDecisionScopeAuth,
	type BroDecisionSubjectId,
	broComparable,
	broDecisionSignatureFromBroFailure,
	broInventoryConserved,
	broMatchesScopeAuth,
	broTerminalConsistent,
	classifyBroPair,
} from "../../../../apps/vscode/src/sdk/task-work-ledger/baseline-relative-decision"

process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"

const HERE = path.dirname(fileURLToPath(import.meta.url))
const BUN = process.env.BUN_BIN ?? path.join(os.homedir(), ".bun", "bin", "bun")
const CORRECT =
	"export function add(left: number, right: number): number {\n\treturn left + right\n}\n\nexport function mul(left: number, right: number): number {\n\treturn left * right\n}\n"
const DEBT =
	"export function add(left: number, right: number): number {\n\treturn left + right\n}\n\nexport function mul(left: number, right: number): number {\n\treturn left + right\n}\n"
const NEW_FAIL =
	"export function add(left: number, right: number): number {\n\treturn left * right\n}\n\nexport function mul(left: number, right: number): number {\n\treturn left * right\n}\n"
const TEST =
	'import { expect, test } from "bun:test"\nimport { add, mul } from "../src/calc"\n\ntest("adds", () => {\n\texpect(add(2, 3)).toBe(5)\n})\n\ntest("multiplies", () => {\n\texpect(mul(2, 3)).toBe(6)\n})\n'

function git(cwd: string, args: readonly string[]): string {
	return execFileSync("git", [...args], { cwd, encoding: "utf8" }).trim()
}
function commit(root: string, files: Record<string, string>, message: string): string {
	for (const [relative, content] of Object.entries(files)) {
		const absolute = path.join(root, relative)
		fs.mkdirSync(path.dirname(absolute), { recursive: true })
		fs.writeFileSync(absolute, content)
	}
	git(root, ["add", "-A"])
	git(root, ["commit", "-q", "-m", message])
	return git(root, ["rev-parse", "HEAD"])
}

const root = fs.mkdtempSync(path.join(os.tmpdir(), "brq04a-probe-repo-"))
git(root, ["init", "-q", "-b", "main"])
git(root, ["config", "user.email", "brq04a@example.invalid"])
git(root, ["config", "user.name", "BRQ-04-A"])
git(root, ["config", "commit.gpgsign", "false"])
const debtCommit = commit(root, { "src/calc.ts": DEBT, "test/calc.test.ts": TEST }, "pre-existing defect")
const cleanCommit = commit(root, { "src/calc.ts": CORRECT }, "clean repair")
const preservedCommit = commit(root, { "src/calc.ts": DEBT, "src/README.md": "preserved defect twin\n" }, "preserved defect")
const newFailCommit = commit(root, { "src/calc.ts": NEW_FAIL }, "new failure")

const definition = defineCommittedSubjectCheck({
	checkId: "brq04a.probe.bun-test.v1",
	executablePath: BUN,
	testSelection: ["test/calc.test.ts"],
	minimumDiscoveredTests: 1,
	maximumExecutionMs: 60_000,
})
if (definition.kind !== "defined") throw new Error(`check refused: ${definition.cause}`)
const check = definition.check
const managers: CommandJobManager[] = []
const destinations: string[] = []
const newDestination = (): string => {
	const d = fs.mkdtempSync(path.join(os.tmpdir(), "brq04a-probe-evidence-"))
	destinations.push(d)
	return d
}

interface BaselineCapture {
	readonly result: Awaited<ReturnType<typeof runCommittedSubjectQualification>>
	readonly manifestPath: string
	readonly treeOid: string
}

async function observeCommitted(revision: string, invocationId: string): Promise<BaselineCapture> {
	const manager = new CommandJobManager({ maxExecutionDeadlineMs: 60_000, maxWaitBudgetMs: 60_000 })
	managers.push(manager)
	const result = await runCommittedSubjectQualification({
		invocationId,
		taskId: "task-brq04a-probe",
		repositoryRoot: root,
		revision,
		check,
		manager,
		evidenceDestination: newDestination(),
		waitBudgetMs: 60_000,
	})
	if (result.execution === null || result.evidence === null) {
		throw new Error(`producer published no evidence for ${invocationId}: ${result.outcome}/${result.cause}`)
	}
	return { result, manifestPath: result.evidence.manifestPath, treeOid: git(root, ["rev-parse", `${revision}^{tree}`]) }
}

function terminalOf(capture: BaselineCapture): {
	readonly jobId: string
	readonly terminalState: string
	readonly exitCode: number | undefined
	readonly signal: string | undefined
	readonly timeout: boolean
	readonly cancelled: boolean
} {
	const execution = capture.result.execution!
	return {
		jobId: execution.jobId,
		terminalState: execution.terminalState,
		exitCode: execution.exitCode,
		signal: execution.terminationSignal,
		timeout: execution.timeout,
		cancelled: execution.cancelled,
	}
}

function mapTerminal(binding: BroObservationBinding): BroDecisionObservation["terminal"] {
	const t = binding.terminal
	if (t.cancelled) return { kind: "cancelled" }
	if (t.timeout) return { kind: "timeout" }
	if (t.terminalState !== "exited") return { kind: "runner_error" }
	if (t.exitCode === undefined) return { kind: "unavailable" }
	return { kind: "exit", code: t.exitCode }
}

interface ScenarioResult {
	readonly scenario: string
	readonly candidateCommit: string
	readonly classification: string
	readonly credit: string
	readonly predicateEvaluation: Record<string, boolean>
	readonly missingPremises: readonly string[]
	readonly rawComparisonObservable: string
	readonly pairedCases: number
	readonly rawCounts: {
		readonly knownEqual: number
		readonly knownDifferent: number
		readonly unknown: number
		readonly subjectFailures: number
	}
}

async function runScenario(scenario: string, candidateRevision: string, candidateInvocation: string): Promise<ScenarioResult> {
	const baselineCapture = await observeCommitted(debtCommit, "brq04a-probe-baseline")
	const candidateCapture = await observeCommitted(candidateRevision, candidateInvocation)
	const authority = new BroPairedEvidenceAuthority()
	const taskId = "task-brq04a-probe"

	const baselineAdmission = authority.captureObservation({
		expectation: {
			role: "baseline",
			invocationId: "brq04a-probe-baseline",
			taskId,
			repositoryRoot: root,
			commitOid: debtCommit,
			treeOid: baselineCapture.treeOid,
			check,
			terminal: terminalOf(baselineCapture),
		},
		manifestPath: baselineCapture.manifestPath,
	})
	if (baselineAdmission.kind !== "admitted_observation") throw new Error(`baseline observation refused: ${baselineAdmission.reason} ${baselineAdmission.detail}`)
	const establishment = authority.establishBaseline({ observations: [baselineAdmission.binding] })
	if (establishment.kind !== "established") throw new Error(`baseline refused: ${establishment.reason}`)

	// CAUSAL ORDER: authorize the exact candidate BEFORE launching it.
	const authorization = authority.authorizeComparison({
		candidateCommitOid: candidateRevision,
		candidateTreeOid: candidateCapture.treeOid,
		candidateInvocationId: candidateInvocation,
	})
	if (authorization.kind !== "authorized") throw new Error(`authorization refused: ${authorization.reason}`)
	const manager = new CommandJobManager({ maxExecutionDeadlineMs: 60_000, maxWaitBudgetMs: 60_000 })
	managers.push(manager)
	const launched = await authority.launchAuthorizedCandidate({
		authorizationRevision: authorization.revision,
		evaluationId: authorization.evaluationId,
		repositoryRoot: root,
		taskId,
		check,
		manager,
		evidenceDestination: newDestination(),
		waitBudgetMs: 60_000,
	})
	if (launched.kind !== "captured") throw new Error(`candidate launch refused: ${launched.reason} ${launched.detail}`)

	const pair = authority.admitPairedEvidence({
		baseline: baselineAdmission.binding,
		candidate: launched.binding,
		authorizationRevision: authorization.revision,
		evaluationId: authorization.evaluationId,
	})
	if (pair.kind !== "admitted") throw new Error(`pair refused: ${pair.reason} ${pair.detail}`)
	const handoff = pair.handoff
	return mapAndClassify(scenario, candidateRevision, handoff, baselineAdmission.binding, launched.binding)
}

function mapAndClassify(
	scenario: string,
	candidateCommit: string,
	handoff: BroPairedEvidenceHandoff,
	bindingBaseline: BroObservationBinding,
	bindingCandidate: BroObservationBinding,
): ScenarioResult {
	const baselineSubject: BroDecisionSubjectId = {
		commitOid: bindingBaseline.observation.subjectCommitOid,
		treeOid: bindingBaseline.observation.subjectTreeOid,
		contentDigest: bindingBaseline.observation.subjectContentDigest,
	}
	const candidateSubject: BroDecisionSubjectId = {
		commitOid: bindingCandidate.observation.subjectCommitOid,
		treeOid: bindingCandidate.observation.subjectTreeOid,
		contentDigest: bindingCandidate.observation.subjectContentDigest,
	}
	const defId: BroDecisionDefinitionId = {
		family: bindingBaseline.observation.checkFamilyId,
		checkId: bindingBaseline.observation.checkId,
		definitionDigest: bindingBaseline.observation.checkDefinitionDigest,
	}
	const runner: BroDecisionRunnerId = {
		executableDigest: bindingBaseline.observation.executableDigest,
		runtimeVersion: bindingBaseline.producerIdentity,
	}
	const policyRev = bindingBaseline.observation.policyRevision
	const oracleEnv = handoff.schema

	const baselineCases: BroDecisionCaseEntry[] = handoff.cases
		.filter((c) => c.baselineOutcome !== "absent")
		.map((c) => ({
			caseId: c.key,
			outcome:
				c.baselineOutcome === "fail"
					? { kind: "fail", signature: broDecisionSignatureFromBroFailure(c.baselineFailure) }
					: { kind: "pass" },
		}))
	const subjectCases: BroDecisionCaseEntry[] = handoff.cases.map((c) => ({
		caseId: c.key,
		outcome:
			c.candidateOutcome === "fail"
				? { kind: "fail", signature: broDecisionSignatureFromBroFailure(c.candidateFailure) }
				: { kind: "pass" },
	}))



	// sessionId / obligationId / requestRevision are NOT supplied by the producer;
	// placeholders keep the pure relation total and the missing facts are recorded.
	const baselineObs: BroDecisionObservation = {
		role: "baseline",
		repoId: root,
		subjectId: baselineSubject,
		defId,
		runner,
		policyRev,
		oracleEnv,
		obsId: bindingBaseline.observation.observationId,
		invocationId: bindingBaseline.invocationId,
		taskId: bindingBaseline.taskId,
		sessionId: "",
		obligationId: "",
		requestRevision: 0,
		baselineEpoch: handoff.epoch,
		completeness: { kind: "complete" },
		terminal: mapTerminal(bindingBaseline),
		compat: "compatible",
		// Single-observation / repeat-consistency is NOT a proof of absence of
		// nondeterminism, so the stability premise is honestly mapped to "unknown".
		stability: "unknown",
		anchor: "host_anchored",
		validation: "validated",
		cases: baselineCases,
	}
	const subjectObs: BroDecisionObservation = {
		role: "subject",
		repoId: root,
		subjectId: candidateSubject,
		defId,
		runner,
		policyRev,
		oracleEnv,
		obsId: bindingCandidate.observation.observationId,
		invocationId: bindingCandidate.invocationId,
		taskId: bindingCandidate.taskId,
		sessionId: "",
		obligationId: "",
		requestRevision: 0,
		baselineEpoch: handoff.epoch,
		completeness: { kind: "complete" },
		terminal: mapTerminal(bindingCandidate),
		compat: "compatible",
		stability: "unknown",
		anchor: "host_anchored",
		validation: "validated",
		cases: subjectCases,
	}
	const scope: BroDecisionScopeAuth = {
		repoId: root,
		baselineSubject,
		currentSubject: candidateSubject,
		defId,
		runner,
		policyRev,
		oracleEnv,
		baselineEpoch: handoff.epoch,
		baselineInvocation: bindingBaseline.invocationId,
		subjectInvocation: bindingCandidate.invocationId,
	}
	const required = handoff.requiredInventory
	const admitsNewCases = handoff.inventoryPolicy === "authorized_additive"

	const predicateEvaluation = {
		broComparable: broComparable(baselineObs, subjectObs),
		broMatchesScopeAuth: broMatchesScopeAuth(baselineObs, subjectObs, scope),
		broInventoryConserved: broInventoryConserved(baselineObs, subjectObs, required, admitsNewCases),
		baselineTerminalConsistent: broTerminalConsistent(baselineObs.terminal, baselineCases),
		subjectTerminalConsistent: broTerminalConsistent(subjectObs.terminal, subjectCases),
	}
	const classification = classifyBroPair(baselineObs, subjectObs, scope, required, admitsNewCases)

	// Raw comparison observable from paired-case evidence (NOT a production
	// classification and NOT credit): known-equal / known-different / unknown counts.
	let knownEqual = 0
	let knownDifferent = 0
	let unknown = 0
	let subjectFailures = 0
	for (const c of handoff.cases) {
		if (c.candidateOutcome !== "fail") continue
		subjectFailures += 1
		const cand = broDecisionSignatureFromBroFailure(c.candidateFailure)
		const baseEntry = handoff.cases.find((b) => b.key === c.key && b.baselineOutcome !== "absent")
		if (baseEntry === undefined || baseEntry.baselineOutcome !== "fail") {
			knownDifferent += 1
		} else {
			const bsig = broDecisionSignatureFromBroFailure(baseEntry.baselineFailure)
			if (cand.kind === "known" && bsig.kind === "known") {
				if (cand.text === bsig.text) knownEqual += 1
				else knownDifferent += 1
			} else {
				unknown += 1
			}
		}
	}
	const rawComparisonObservable =
		subjectFailures === 0
			? "PASS_RAW"
			: unknown > 0
				? "INDETERMINATE_RAW"
				: knownDifferent > 0
					? "REGRESSION_RAW"
					: "BASELINE_PRESERVED_RAW"

	const missingPremises: string[] = []
	if (!predicateEvaluation.broComparable) {
		missingPremises.push(
			"stability premise NOT established by producer (single observation is not a nondeterminism-absence proof); mapped to unknown => Comparable=false",
		)
	}
	missingPremises.push("host obligation binding (task/session/item/request) NOT supplied by producer; sessionId/obligationId placeholders + requestRevision=0")
	missingPremises.push("numeric assurance level NOT supplied; assurance satisfaction cannot be evaluated")
	missingPremises.push("current stored comparison authorization state + obligation kind NOT supplied by producer (no settlement authority)")
	missingPremises.push("host absolute evidence relation NOT claimed; relative classification never grants absolute credit")

	return {
		scenario,
		candidateCommit,
		classification,
		credit: "NOT_ISSUED",
		predicateEvaluation,
		missingPremises,
		rawComparisonObservable,
		pairedCases: handoff.cases.length,
		rawCounts: { knownEqual, knownDifferent, unknown, subjectFailures },
	}
}


async function main(): Promise<void> {
	const results: ScenarioResult[] = []
	results.push(await runScenario("clean_candidate", cleanCommit, "brq04a-probe-clean"))
	results.push(await runScenario("preserved_failing_candidate", preservedCommit, "brq04a-probe-preserved"))
	results.push(await runScenario("new_failure_candidate", newFailCommit, "brq04a-probe-newfail"))

	const evidence = {
		actId: "ACT-CLINEMM-VE-BRQ-04-A",
		evidenceClass: "REAL_PRODUCTION_SEAM_SYNTHETIC_REAL",
		assurance: BRO_ASSURANCE_CLASS,
		note: "Pure decision relation mapping witness. No settlement, no credit, no host obligation binding/assurance/currentness. Classification is INDETERMINATE because the stability premise is not established by the producer.",
		results,
	}
	fs.writeFileSync(path.join(HERE, "brq04a.paired-mapping.json"), `${JSON.stringify(evidence, null, 2)}\n`)
	console.log(JSON.stringify(evidence, null, 2))

	for (const d of destinations) fs.rmSync(d, { recursive: true, force: true })
	fs.rmSync(root, { recursive: true, force: true })
}

await main()

