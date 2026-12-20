/**
 * ACT-CLINEMM-VE-BRQ-03 — real same-repository paired-evidence probe.
 *
 * Drives the ACTUAL production route (incumbent committed-subject producer -> real
 * Bun runner -> new observation extraction/admission -> host-owned paired-evidence
 * authority) against ONE disposable Git repository and writes the bounded normalized
 * evidence (no raw failure text, no absolute disposable paths) as JSON on stdout.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM.
 */
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { CommandJobManager } from "../../../../apps/vscode/src/sdk/command-job-manager"
import {
	defineCommittedSubjectCheck,
	runCommittedSubjectQualification,
	validateCommittedSubjectQualificationEvidence,
} from "../../../../apps/vscode/src/sdk/task-work-ledger/committed-subject-qualification"
import {
	BRO_ASSURANCE_CLASS,
	BRO_OBSERVATION_POLICY_REVISION,
	BroPairedEvidenceAuthority,
} from "../../../../apps/vscode/src/sdk/task-work-ledger/baseline-relative-observation"

process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"

const BUN = path.join(os.homedir(), ".bun", "bin", "bun")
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

const root = fs.mkdtempSync(path.join(os.tmpdir(), "brq03-probe-repo-"))
git(root, ["init", "-q", "-b", "main"])
git(root, ["config", "user.email", "brq03@example.invalid"])
git(root, ["config", "user.name", "BRQ-03"])
git(root, ["config", "commit.gpgsign", "false"])
const cleanCommit = commit(root, { "src/calc.ts": CORRECT, "test/calc.test.ts": TEST }, "clean")
const debtCommit = commit(root, { "src/calc.ts": DEBT }, "pre-existing defect")
const debtTwinCommit = commit(root, { "src/README.md": "distinct revision, same defect\n" }, "defect preserved")

const definition = defineCommittedSubjectCheck({
	checkId: "brq03.probe.bun-test.v1",
	executablePath: BUN,
	testSelection: ["test/calc.test.ts"],
	minimumDiscoveredTests: 1,
	maximumExecutionMs: 60_000,
})
if (definition.kind !== "defined") throw new Error(`check refused: ${definition.cause}`)
const check = definition.check
const authority = new BroPairedEvidenceAuthority()
const managers: CommandJobManager[] = []

async function observe(role: "baseline" | "subject", revision: string, invocationId: string) {
	const manager = new CommandJobManager({ maxExecutionDeadlineMs: 60_000, maxWaitBudgetMs: 60_000 })
	managers.push(manager)
	const destination = fs.mkdtempSync(path.join(os.tmpdir(), "brq03-probe-evidence-"))
	const result = await runCommittedSubjectQualification({
		invocationId,
		taskId: "task-brq03-probe",
		repositoryRoot: root,
		revision,
		check,
		manager,
		evidenceDestination: destination,
		waitBudgetMs: 60_000,
	})
	const execution = result.execution!
	const admission = authority.captureObservation({
		expectation: {
			role,
			invocationId,
			taskId: "task-brq03-probe",
			repositoryRoot: root,
			commitOid: revision,
			treeOid: git(root, ["rev-parse", `${revision}^{tree}`]),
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
		manifestPath: result.evidence!.manifestPath,
	})
	if (admission.kind !== "admitted_observation") throw new Error(`observation refused: ${admission.reason} ${admission.detail}`)
	const absolute = validateCommittedSubjectQualificationEvidence({ manifestPath: result.evidence!.manifestPath })
	return {
		binding: admission.binding,
		result,
		absolute: { valid: absolute.valid, cause: absolute.cause },
	}
}

const cleanObservation = await observe("baseline", cleanCommit, "probe-inv-clean")
const baselineObservation = await observe("baseline", debtCommit, "probe-inv-debt")
const candidateObservation = await observe("subject", debtTwinCommit, "probe-inv-debt-twin")

const establishment = authority.establishBaseline({ observations: [baselineObservation.binding] })
if (establishment.kind !== "established") throw new Error(`baseline refused: ${establishment.reason}`)
const authorization = authority.authorizeComparison({
	candidateCommitOid: debtTwinCommit,
	candidateTreeOid: git(root, ["rev-parse", `${debtTwinCommit}^{tree}`]),
	candidateInvocationId: "probe-inv-debt-twin",
})
if (authorization.kind !== "authorized") throw new Error(`authorization refused: ${authorization.reason}`)
const pair = authority.admitPairedEvidence({
	baseline: baselineObservation.binding,
	candidate: candidateObservation.binding,
	authorizationRevision: authorization.revision,
	evaluationId: authorization.evaluationId,
})
if (pair.kind !== "admitted") throw new Error(`pair refused: ${pair.reason} ${pair.detail}`)

const summarizeObservation = (observation: { observationId: string; cases: readonly { key: string; identity: { file: string; suitePath: readonly string[]; name: string }; outcome: string; failure: unknown }[]; counts: unknown; selection: readonly string[]; checkId: string; checkFamilyId: string; checkDefinitionDigest: string; executableDigest: string; subjectCommitOid: string; subjectTreeOid: string; subjectContentDigest: string; policyRevision: string }) => ({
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
		failureKind: row.failure === null ? null : (row.failure as { kind: string }).kind,
		failureDigest: row.failure === null ? null : ((row.failure as { digest?: string }).digest ?? null),
		failureType: row.failure === null ? null : ((row.failure as { type?: string }).type ?? null),
	})),
})

const evidence = {
	actId: "ACT-CLINEMM-VE-BRQ-03",
	evidenceClass: "REAL_PRODUCTION_SEAM",
	assurance: BRO_ASSURANCE_CLASS,
	policyRevision: BRO_OBSERVATION_POLICY_REVISION,
	runner: { executablePath: BUN, executableDigest: check.executableDigest },
	fixture: {
		repositoryRoot: root,
		cleanCommit,
		cleanTree: git(root, ["rev-parse", `${cleanCommit}^{tree}`]),
		debtCommit,
		debtTree: git(root, ["rev-parse", `${debtCommit}^{tree}`]),
		debtTwinCommit,
		debtTwinTree: git(root, ["rev-parse", `${debtTwinCommit}^{tree}`]),
	},
	checkDefinition: {
		checkId: check.checkId,
		familyId: check.familyId,
		definitionDigest: check.definitionDigest,
		selection: check.testSelection,
		argumentVectorTemplate: check.argumentVectorTemplate,
		minimumDiscoveredTests: check.minimumDiscoveredTests,
	},
	observations: {
		clean: { ...summarizeObservation(cleanObservation.binding.observation), completion: cleanObservation.binding.completion, absoluteValidator: cleanObservation.absolute },
		baseline: { ...summarizeObservation(baselineObservation.binding.observation), completion: baselineObservation.binding.completion, absoluteValidator: baselineObservation.absolute },
		candidate: { ...summarizeObservation(candidateObservation.binding.observation), completion: candidateObservation.binding.completion, absoluteValidator: candidateObservation.absolute },
	},
	anchors: {
		clean: cleanObservation.binding.anchor,
		baseline: baselineObservation.binding.anchor,
		candidate: candidateObservation.binding.anchor,
	},
	lifecycle: {
		establishment,
		authorization,
		admission: {
			kind: pair.kind,
			epoch: pair.handoff.epoch,
			authorizationRevision: pair.handoff.authorizationRevision,
			evaluationId: pair.handoff.evaluationId,
			inventoryPolicy: pair.handoff.inventoryPolicy,
			requiredInventory: pair.handoff.requiredInventory,
			admittedCaseKeys: pair.handoff.admittedCaseKeys,
			stability: pair.handoff.stability,
			absoluteCredit: pair.handoff.absoluteCredit,
			settlement: pair.handoff.settlement,
			limits: pair.handoff.limits,
			admissionEventSequence: pair.handoff.admissionEventSequence,
		},
		cases: pair.handoff.cases.map((row) => ({
			name: row.identity.name,
			file: row.identity.file,
			baselineOutcome: row.baselineOutcome,
			candidateOutcome: row.candidateOutcome,
			failureEquivalence: row.failureEquivalence,
			baselineFailureKind: row.baselineFailure === null ? null : row.baselineFailure.kind,
			candidateFailureKind: row.candidateFailure === null ? null : row.candidateFailure.kind,
		})),
		snapshot: authority.snapshot(),
	},
}
const outputPath = path.resolve(process.cwd(), "../../.factory/acts/ACT-CLINEMM-VE-BRQ-03/probe/brq03.paired-witness.json")
fs.writeFileSync(outputPath, `${JSON.stringify(evidence, null, 2)}\n`)
for (const manager of managers) manager.dispose?.()
