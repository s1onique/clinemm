/**
 * ACT-CLINEMM-VE-BRQ-03-C1 — chronological paired-witness probe.
 *
 * Drives the ACTUAL corrected production route (host-owned paired-evidence authority
 * -> incumbent committed-subject producer -> real Bun runner -> occurrence-bound
 * candidate capture -> paired admission) against ONE disposable Git repository and
 * records the ordered host-observed events and identities as JSON.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. Bounded: no raw failure text, no absolute
 * disposable paths.
 */
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { CommandJobManager } from "../../../../apps/vscode/src/sdk/command-job-manager"
import {
	type BroObservationBinding,
	BroPairedEvidenceAuthority,
	BRO_ASSURANCE_CLASS,
	BRO_OBSERVATION_POLICY_REVISION,
} from "../../../../apps/vscode/src/sdk/task-work-ledger/baseline-relative-observation"
import {
	defineCommittedSubjectCheck,
	runCommittedSubjectQualification,
	validateCommittedSubjectQualificationEvidence,
} from "../../../../apps/vscode/src/sdk/task-work-ledger/committed-subject-qualification"

process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"

const HERE = path.dirname(fileURLToPath(import.meta.url))
const BUN = process.env.BUN_BIN ?? path.join(os.homedir(), ".bun", "bin", "bun")
const CORRECT =
	"export function add(left: number, right: number): number {\n\treturn left + right\n}\n\nexport function mul(left: number, right: number): number {\n\treturn left * right\n}\n"
const DEBT =
	"export function add(left: number, right: number): number {\n\treturn left + right\n}\n\nexport function mul(left: number, right: number): number {\n\treturn left + right\n}\n"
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

const root = fs.mkdtempSync(path.join(os.tmpdir(), "brq03c1-probe-repo-"))
git(root, ["init", "-q", "-b", "main"])
git(root, ["config", "user.email", "brq03c1@example.invalid"])
git(root, ["config", "user.name", "BRQ-03-C1"])
git(root, ["config", "commit.gpgsign", "false"])
const debtCommit = commit(root, { "src/calc.ts": DEBT, "test/calc.test.ts": TEST }, "pre-existing defect")
const cleanTwinCommit = commit(root, { "src/calc.ts": CORRECT }, "clean repair")
const cleanSuccessorCommit = commit(root, { "src/README.md": "distinct clean successor\n" }, "clean successor")

const definition = defineCommittedSubjectCheck({
	checkId: "brq03c1.probe.bun-test.v1",
	executablePath: BUN,
	testSelection: ["test/calc.test.ts"],
	minimumDiscoveredTests: 1,
	maximumExecutionMs: 60_000,
})
if (definition.kind !== "defined") throw new Error(`check refused: ${definition.cause}`)
const check = definition.check
const authority = new BroPairedEvidenceAuthority()
const managers: CommandJobManager[] = []
const destinations: string[] = []

function newDestination(): string {
	const destination = fs.mkdtempSync(path.join(os.tmpdir(), "brq03c1-probe-evidence-"))
	destinations.push(destination)
	return destination
}

function summarizeAnchor(binding: BroObservationBinding) {
	return {
		anchorId: binding.anchor.anchorId,
		kind: binding.anchor.kind,
		manifestByteSize: binding.anchor.manifestByteSize,
		manifestSha256: binding.anchor.manifestSha256,
		structuredArtifactByteSize: binding.anchor.structuredArtifactByteSize,
		structuredArtifactSha256: binding.anchor.structuredArtifactSha256,
		captureSequence: binding.anchor.captureSequence,
	}
}

function summarizeObservation(binding: BroObservationBinding) {
	const observation = binding.observation
	return {
		observationId: observation.observationId,
		subjectCommitOid: observation.subjectCommitOid,
		subjectTreeOid: observation.subjectTreeOid,
		subjectContentDigest: observation.subjectContentDigest,
		checkId: observation.checkId,
		checkFamilyId: observation.checkFamilyId,
		checkDefinitionDigest: observation.checkDefinitionDigest,
		executableDigest: observation.executableDigest,
		policyRevision: observation.policyRevision,
		selection: observation.selection,
		counts: observation.counts,
		cases: observation.cases.map((row) => ({
			canonicalCaseIdentityDigest: row.key,
			file: row.identity.file,
			suitePath: row.identity.suitePath,
			name: row.identity.name,
			outcome: row.outcome,
			failureKind: row.failure === null ? null : row.failure.kind,
			failureDigest: row.failure === null ? null : (row.failure as { digest?: string }).digest ?? null,
			failureType: row.failure === null ? null : (row.failure as { type?: string }).type ?? null,
		})),
		invocationId: binding.invocationId,
		taskId: binding.taskId,
		jobId: binding.jobId,
		terminal: binding.terminal,
		completion: binding.completion,
		role: binding.role,
		producerIdentity: binding.producerIdentity,
		assurance: binding.assurance,
		capturedEventSequence: binding.capturedEventSequence,
	}
}

async function observeBaseline(): Promise<{
	readonly binding: BroObservationBinding
	readonly absolute: { valid: boolean; cause: string | null }
}> {
	const manager = new CommandJobManager({ maxExecutionDeadlineMs: 60_000, maxWaitBudgetMs: 60_000 })
	managers.push(manager)
	const invocationId = "bro-c1-probe-baseline"
	const result = await runCommittedSubjectQualification({
		invocationId,
		taskId: "task-brq03c1-probe",
		repositoryRoot: root,
		revision: debtCommit,
		check,
		manager,
		evidenceDestination: newDestination(),
		waitBudgetMs: 60_000,
	})
	const execution = result.execution
	if (execution === null || result.evidence === null) {
		throw new Error(`baseline producer published no evidence: ${result.outcome}/${result.cause}`)
	}
	const admission = authority.captureObservation({
		expectation: {
			role: "baseline",
			invocationId,
			taskId: "task-brq03c1-probe",
			repositoryRoot: root,
			commitOid: debtCommit,
			treeOid: git(root, ["rev-parse", `${debtCommit}^{tree}`]),
			check,
			terminal: {
				jobId: execution.jobId,
				terminalState: execution.terminalState,
				exitCode: execution.exitCode,
				signal: execution.terminationSignal,
				timeout: execution.timeout,
				cancelled: execution.cancelled,
			},
		},
		manifestPath: result.evidence.manifestPath,
	})
	if (admission.kind !== "admitted_observation") {
		throw new Error(`baseline observation refused: ${admission.reason} ${admission.detail}`)
	}
	const absolute = validateCommittedSubjectQualificationEvidence({ manifestPath: result.evidence.manifestPath })
	return { binding: admission.binding, absolute: { valid: absolute.valid, cause: absolute.cause } }
}


const baseline = await observeBaseline()
const establishment = authority.establishBaseline({ observations: [baseline.binding] })
if (establishment.kind !== "established") throw new Error(`baseline refused: ${establishment.reason}`)

// CAUSAL ORDER: authorize the exact candidate comparison BEFORE the producer launches.
const authorization = authority.authorizeComparison({
	candidateCommitOid: cleanTwinCommit,
	candidateTreeOid: git(root, ["rev-parse", `${cleanTwinCommit}^{tree}`]),
	candidateInvocationId: "bro-c1-probe-candidate",
})
if (authorization.kind !== "authorized") throw new Error(`authorization refused: ${authorization.reason}`)

const candidateManager = new CommandJobManager({ maxExecutionDeadlineMs: 60_000, maxWaitBudgetMs: 60_000 })
managers.push(candidateManager)
const launched = await authority.launchAuthorizedCandidate({
	authorizationRevision: authorization.revision,
	evaluationId: authorization.evaluationId,
	repositoryRoot: root,
	taskId: "task-brq03c1-probe",
	check,
	manager: candidateManager,
	evidenceDestination: newDestination(),
	waitBudgetMs: 60_000,
})
if (launched.kind !== "captured") throw new Error(`candidate launch refused: ${launched.reason} ${launched.detail}`)

const pair = authority.admitPairedEvidence({
	baseline: baseline.binding,
	candidate: launched.binding,
	authorizationRevision: authorization.revision,
	evaluationId: authorization.evaluationId,
})
if (pair.kind !== "admitted") throw new Error(`pair refused: ${pair.reason} ${pair.detail}`)

const candidateExecution = launched.result.execution
if (candidateExecution === null || launched.result.evidence === null) {
	throw new Error(`candidate producer published no evidence: ${launched.result.outcome}/${launched.result.cause}`)
}
const candidateAbsolute = validateCommittedSubjectQualificationEvidence({
	manifestPath: launched.result.evidence.manifestPath,
})

const events = [
	{
		sequence: baseline.binding.capturedEventSequence,
		event: "baseline_observation_captured",
		observationId: baseline.binding.observation.observationId,
		anchorId: baseline.binding.anchor.anchorId,
		jobId: baseline.binding.jobId,
	},
	{
		sequence: establishment.establishedEventSequence,
		event: "baseline_established",
		epoch: establishment.epoch,
		baselineObservationId: establishment.baselineObservationId,
	},
	{
		sequence: authorization.authorizedEventSequence,
		event: "comparison_authorized",
		epoch: authorization.epoch,
		revision: authorization.revision,
		evaluationId: authorization.evaluationId,
		candidateCommitOid: authorization.candidateCommitOid,
		candidateTreeOid: authorization.candidateTreeOid,
		candidateInvocationId: authorization.candidateInvocationId,
	},
	{
		sequence: launched.launch.launchEventSequence,
		event: "candidate_launch_started",
		evaluationId: launched.launch.evaluationId,
		authorizationRevision: launched.launch.authorizationRevision,
		invocationId: launched.launch.invocationId,
		jobId: launched.launch.jobId,
	},
	{
		sequence: launched.launch.capturedEventSequence,
		event: "candidate_observation_captured",
		observationId: launched.launch.observationId,
		anchorId: launched.launch.anchorId,
		jobId: launched.launch.jobId,
		terminal: launched.launch.terminal,
	},
	{
		sequence: pair.handoff.admissionEventSequence,
		event: "paired_evidence_admitted",
		epoch: pair.handoff.epoch,
		authorizationRevision: pair.handoff.authorizationRevision,
		evaluationId: pair.handoff.evaluationId,
		baselineObservationId: pair.handoff.baselineObservationId,
		candidateObservationId: pair.handoff.candidateObservationId,
	},
].sort((left, right) => left.sequence - right.sequence)


const evidence = {
	actId: "ACT-CLINEMM-VE-BRQ-03-C1",
	evidenceClass: "REAL_PRODUCTION_SEAM",
	assurance: BRO_ASSURANCE_CLASS,
	policyRevision: BRO_OBSERVATION_POLICY_REVISION,
	runner: { executablePath: BUN, executableDigest: check.executableDigest },
	fixture: {
		debtCommit,
		debtTree: git(root, ["rev-parse", `${debtCommit}^{tree}`]),
		cleanTwinCommit,
		cleanTwinTree: git(root, ["rev-parse", `${cleanTwinCommit}^{tree}`]),
		cleanSuccessorCommit,
		cleanSuccessorTree: git(root, ["rev-parse", `${cleanSuccessorCommit}^{tree}`]),
	},
	checkDefinition: {
		checkId: check.checkId,
		familyId: check.familyId,
		definitionDigest: check.definitionDigest,
		selection: check.testSelection,
		argumentVectorTemplate: check.argumentVectorTemplate,
		minimumDiscoveredTests: check.minimumDiscoveredTests,
	},
	orderedEvents: events,
	baseline: {
		observation: summarizeObservation(baseline.binding),
		anchor: summarizeAnchor(baseline.binding),
		absoluteValidator: baseline.absolute,
	},
	establishment,
	authorization: {
		kind: authorization.kind,
		epoch: authorization.epoch,
		revision: authorization.revision,
		evaluationId: authorization.evaluationId,
		baselineObservationId: authorization.baselineObservationId,
		requiredInventory: authorization.requiredInventory,
		candidateCommitOid: authorization.candidateCommitOid,
		candidateTreeOid: authorization.candidateTreeOid,
		candidateInvocationId: authorization.candidateInvocationId,
		admitsNewCases: authorization.admitsNewCases,
		sameSourceAsBaseline: authorization.sameSourceAsBaseline,
		authorizedEventSequence: authorization.authorizedEventSequence,
	},
	candidate: {
		observation: summarizeObservation(launched.binding),
		anchor: summarizeAnchor(launched.binding),
		launch: launched.launch,
		producer: {
			invocationId: launched.result.invocationId,
			outcome: launched.result.outcome,
			cause: launched.result.cause,
			jobId: candidateExecution.jobId,
			terminalState: candidateExecution.terminalState,
			exitCode: candidateExecution.exitCode,
			terminationSignal: candidateExecution.terminationSignal,
			timeout: candidateExecution.timeout,
			cancelled: candidateExecution.cancelled,
		},
		absoluteValidator: { valid: candidateAbsolute.valid, cause: candidateAbsolute.cause },
	},
	admission: {
		kind: pair.kind,
		epoch: pair.handoff.epoch,
		authorizationRevision: pair.handoff.authorizationRevision,
		evaluationId: pair.handoff.evaluationId,
		baselineObservationId: pair.handoff.baselineObservationId,
		candidateObservationId: pair.handoff.candidateObservationId,
		inventoryPolicy: pair.handoff.inventoryPolicy,
		requiredInventory: pair.handoff.requiredInventory,
		admittedCaseKeys: pair.handoff.admittedCaseKeys,
		stability: pair.handoff.stability,
		admissionEventSequence: pair.handoff.admissionEventSequence,
		assurance: pair.handoff.assurance,
		authorityClass: pair.handoff.authorityClass,
		absoluteCredit: pair.handoff.absoluteCredit,
		settlement: pair.handoff.settlement,
		limits: pair.handoff.limits,
		canonicalBindingConserved:
			pair.handoff.baseline === baseline.binding && pair.handoff.candidate === launched.binding,
		handoffFrozen: Object.isFrozen(pair.handoff) && Object.isFrozen(pair.handoff.candidate),
		cases: pair.handoff.cases.map((row) => ({
			name: row.identity.name,
			file: row.identity.file,
			baselineOutcome: row.baselineOutcome,
			candidateOutcome: row.candidateOutcome,
			failureEquivalence: row.failureEquivalence,
			baselineFailureKind: row.baselineFailure === null ? null : row.baselineFailure.kind,
			candidateFailureKind: row.candidateFailure === null ? null : row.candidateFailure.kind,
		})),
	},
	snapshot: authority.snapshot(),
}

const outputPath = path.join(HERE, "brq03c1.paired-witness.json")
fs.writeFileSync(outputPath, `${JSON.stringify(evidence, null, 2)}\n`)
for (const manager of managers) manager.dispose?.()
fs.rmSync(root, { recursive: true, force: true })
for (const destination of destinations) fs.rmSync(destination, { recursive: true, force: true })
process.stdout.write(`${outputPath}\n`)

