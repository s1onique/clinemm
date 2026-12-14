/**
 * ACT-CLINEMM-DEV-02A-C3-C4 (W4, A13-C1) — EXACT RECEIPT REPLAY.
 *
 * A REPEATED VERIFICATION IS NOT A REPLAY.
 * ----------------------------------------
 * Running the authorized oracle a second time produces a NEW execution and a NEW
 * receipt, and is ordinary re-verification. The defect class here is different:
 * offering the ALREADY CONSUMED receipt object to the incumbent consumer a
 * second time. That must not create a second logical settlement, must not expand
 * authority, and must not produce a contradictory state transition.
 *
 * The acceptable outcomes are an EXPLICIT duplicate/replay refusal or an
 * idempotent acknowledgement that conserves the already established logical
 * settlement. This suite records which of the two the incumbent actually does.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import {
	bindLocalQualificationToCommittedRequirement,
	consumeBoundLocalQualification,
} from "../task-work-ledger/local-qualification-authority"
import { resolveBunExecutable } from "../task-work-ledger/local-qualification-selection"
import {
	declareAuthorizedLocalCheck,
	digestWorkspaceFile,
	runLocalWorkingCopyQualification,
	type TWLLocalQualificationReceipt,
} from "../task-work-ledger/local-working-copy-qualification"
import {
	bindObligationVerification,
	type TWLObligationVerificationBinding,
} from "../task-work-ledger/obligation-verification-binding"
import {
	readAppliedEvidenceSubject,
	runBoundObligationQualification,
	settleObligationFromExecutableEvidence,
} from "../task-work-ledger/obligation-verification-settlement"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const ADMISSION_SWITCH = "CLINEMM_TWL_WORK_PLANE_ADMISSION"
const MANDATE_SWITCH = "CLINEMM_TWL_EXECUTABLE_QUALIFICATION"
const ATTESTATION_SWITCH = "CLINEMM_TWL_SEMANTIC_ATTESTATION"

const SAVED = {
	ledger: process.env[LEDGER_SWITCH],
	sandbox: process.env.CLINEMM_EXPERIMENTAL_SANDBOX,
	admission: process.env[ADMISSION_SWITCH],
	mandate: process.env[MANDATE_SWITCH],
	attestation: process.env[ATTESTATION_SWITCH],
	clineDir: process.env.CLINE_DIR,
}

const O1 = "c3c4-replay-o1"
const CONDITION_O1 = "the authorized oracle one passes on the committed implementation"
const ORACLE_O1 = 'const { total } = require("./impl.js")\nprocess.exit(total([-3, 7, -2, 10]) === 12 ? 0 : 1)\n'
const IMPL_CORRECT = "exports.total = (values) => values.reduce((a, b) => a + b, 0)\n"
const IMPL_CHANGED = "exports.total = (values) => values.reduce((a, b) => a + b, 0)\nexports.version = 2\n"

const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const attachedSessions = new Set<string>()

beforeEach(() => {
	process.env[LEDGER_SWITCH] = "1"
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	process.env[ADMISSION_SWITCH] = "1"
	process.env[ATTESTATION_SWITCH] = "1"
	delete process.env[MANDATE_SWITCH]
})

afterEach(() => {
	for (const sessionId of attachedSessions) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that already failed closed must not mask the assertion.
		}
	}
	attachedSessions.clear()
	while (managers.length > 0) managers.pop()?.dispose()
	while (tempRoots.length > 0) {
		const dir = tempRoots.pop() as string
		try {
			fs.chmodSync(dir, 0o755)
		} catch {
			// already writable or already gone
		}
		fs.rmSync(dir, { recursive: true, force: true })
	}
	for (const [key, value] of [
		[LEDGER_SWITCH, SAVED.ledger],
		["CLINEMM_EXPERIMENTAL_SANDBOX", SAVED.sandbox],
		[ADMISSION_SWITCH, SAVED.admission],
		[MANDATE_SWITCH, SAVED.mandate],
		[ATTESTATION_SWITCH, SAVED.attestation],
		["CLINE_DIR", SAVED.clineDir],
	] as const) {
		if (value === undefined) delete process.env[key]
		else process.env[key] = value
	}
})

function tempDir(prefix: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
	tempRoots.push(dir)
	return dir
}

function gitIn(root: string, args: string[]): string {
	return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()
}

function makeWorkspace(implementation: string = IMPL_CORRECT): string {
	const root = tempDir("dev02a-c3c4-w4-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev02a-c3c4@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV-02A-C3-C4"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	fs.writeFileSync(path.join(root, "oracle-one.js"), ORACLE_O1)
	fs.writeFileSync(path.join(root, "impl.js"), implementation)
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture: authorized oracle + implementation"])
	return root
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

function specFor() {
	return {
		itemId: O1,
		title: `The implementation satisfies ${O1}`,
		verificationCondition: CONDITION_O1,
		executable: resolveBunExecutable() ?? process.execPath,
		argv: ["oracle-one.js"],
		executionDeadlineMs: 30_000,
		relevantPaths: ["oracle-one.js", "impl.js"],
		oracleRelativePath: "oracle-one.js",
	}
}

async function attach(sessionId: string, workspace: string, sessionsDir: string) {
	process.env.CLINE_DIR = path.join(tempDir("dev02a-c3c4-cline-"), ".cline")
	const bound = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "Establish the executable engineering proposition under the authorized oracle.",
		mode: "act",
		sessionsDir,
		workspaceRoots: [workspace],
		qualificationExecutor: manager(),
		taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		executableObligations: [specFor()],
	} as Parameters<typeof attachTaskWorkLedgerForStartedSession>[0])
	if (bound !== null) attachedSessions.add(sessionId)
	return bound
}

function coordinatorOf(sessionId: string) {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (binding === undefined) throw new Error(`no binding for ${sessionId}`)
	return binding.coordinator
}

function modelOf(sessionId: string): Record<string, unknown> {
	return coordinatorOf(sessionId).model() as unknown as Record<string, unknown>
}

function itemOf(sessionId: string, itemId: string): Record<string, unknown> | undefined {
	const model = modelOf(sessionId) as { readonly items?: readonly Record<string, unknown>[] }
	return (model.items ?? []).find((item) => item.itemId === itemId)
}

function taskIdOf(sessionId: string): string {
	return String(modelOf(sessionId).taskId)
}

/** Count the kernel receipts recording a `verified` executed settlement. */
function settlementCardinality(sessionId: string, itemId: string): number {
	const item = itemOf(sessionId, itemId) as
		| { readonly receipts?: readonly { readonly source?: string; readonly verdict?: string }[] }
		| undefined
	return (item?.receipts ?? []).filter((receipt) => receipt.source === "executed_check" && receipt.verdict === "verified")
		.length
}

function outcomeOf(value: unknown): { readonly kind: string; readonly reason: string | null; readonly detail: string | null } {
	const record = value as { readonly kind?: string; readonly reason?: string; readonly detail?: string }
	return { kind: String(record.kind ?? "unknown"), reason: record.reason ?? null, detail: record.detail ?? null }
}

/**
 * Produce ONE genuine receipt and consume it through the incumbent settlement
 * authority, returning everything needed to REPLAY that exact receipt object.
 */
async function produceAndConsume(input: { readonly sessionId: string; readonly workspaceRoot: string }): Promise<{
	readonly binding: TWLObligationVerificationBinding
	readonly receipt: TWLLocalQualificationReceipt
	readonly receiptId: string
}> {
	const sessionId = input.sessionId
	const coordinator = coordinatorOf(sessionId)
	const current = itemOf(sessionId, O1)
	if (typeof current?.pendingRequestRevision !== "number") {
		const requested = (await coordinator.requestVerification(O1)) as { readonly kind?: string }
		expect(requested.kind).toBe("committed")
	}
	const digest = digestWorkspaceFile(input.workspaceRoot, "oracle-one.js")
	if (digest === null) throw new Error("fixture: authorized oracle unreadable")
	const check = declareAuthorizedLocalCheck({
		checkId: "c3c4-replay-authorized-oracle-one",
		executable: resolveBunExecutable() ?? process.execPath,
		argv: ["oracle-one.js"],
		cwdRelative: "",
		executionDeadlineMs: 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["oracle-one.js", "impl.js"],
		authorizedOracle: { relativePath: "oracle-one.js", digest },
	})
	const bound = bindObligationVerification({
		coordinator,
		taskId: taskIdOf(sessionId),
		sessionId,
		itemId: O1,
		workspaceRoot: input.workspaceRoot,
		check,
	})
	if (bound.kind !== "bound") throw new Error(`fixture: binding refused (${bound.reason})`)
	const receipt = await runBoundObligationQualification({
		binding: bound.binding,
		manager: manager(),
		workspaceRoot: input.workspaceRoot,
	})
	expect(receipt.outcome).toBe("pass")
	const settled = await settleObligationFromExecutableEvidence({
		coordinator,
		binding: bound.binding,
		receipt,
		workspaceRoot: input.workspaceRoot,
	})
	expect(settled.kind).toBe("settled")
	return { binding: bound.binding, receipt, receiptId: settled.kind === "settled" ? settled.receiptId : "none" }
}

interface ReplayRecord {
	readonly WITNESS_ID: string
	readonly TASK_ID: string
	readonly OBLIGATION_ID: string
	readonly VERIFICATION_REQUEST_ID: string
	readonly RECEIPT_ID: string
	readonly COMMITTED_CONDITION_ID: string
	readonly PRODUCER_ID: string
	readonly SUBJECT_ID: string
	readonly COMMITTED_LEDGER_REVISION: number
	readonly LOGICAL_SETTLEMENT_CARDINALITY: number
	readonly REPLAY_OUTCOME: string
	readonly CLASSIFIED_REFUSAL: string | null
}

const REPLAY_RECORDS: ReplayRecord[] = []
afterEach(() => {
	if (REPLAY_RECORDS.length > 0) {
		console.log("[C3C4][REPLAY][WITNESSES]", JSON.stringify(REPLAY_RECORDS))
		REPLAY_RECORDS.length = 0
	}
})

function identityOf(
	sessionId: string,
	produced: { readonly receipt: TWLLocalQualificationReceipt },
): {
	readonly taskId: string
	readonly conditionId: string
	readonly subjectId: string
	readonly revision: number
} {
	const taskId = taskIdOf(sessionId)
	const item = itemOf(sessionId, O1) as { readonly conditionId?: string } | undefined
	const applied = readAppliedEvidenceSubject(taskId, O1)
	const revision = modelOf(sessionId).revision
	return {
		taskId,
		conditionId: item?.conditionId ?? "absent",
		subjectId: produced.receipt.postSource?.subjectDigest ?? applied?.subjectDigest ?? "absent",
		revision: typeof revision === "number" ? revision : -1,
	}
}

describe("W4 (A13-C1) — exact individual receipt replay", () => {
	test("R10 replaying the identical consumed receipt creates no second logical settlement", async () => {
		const workspace = makeWorkspace(IMPL_CORRECT)
		const sessionId = "dev02a-c3c4-r10"
		const sessionsDir = tempDir("dev02a-c3c4-r10-sessions-")
		expect(await attach(sessionId, workspace, sessionsDir)).not.toBeNull()

		const produced = await produceAndConsume({ sessionId, workspaceRoot: workspace })
		const identity = identityOf(sessionId, produced)
		const stateAfterConsumption = String(itemOf(sessionId, O1)?.state ?? "absent")
		const cardinalityAfterConsumption = settlementCardinality(sessionId, O1)
		expect(cardinalityAfterConsumption).toBe(1)

		// REPLAY THE EXACT SAME RECEIPT OBJECT through the actual consumer.
		const replay = outcomeOf(
			await settleObligationFromExecutableEvidence({
				coordinator: coordinatorOf(sessionId),
				binding: produced.binding,
				receipt: produced.receipt,
				workspaceRoot: workspace,
			}),
		)
		const cardinalityAfterReplay = settlementCardinality(sessionId, O1)
		const stateAfterReplay = String(itemOf(sessionId, O1)?.state ?? "absent")
		console.log(
			"[R10][REPLAY]",
			JSON.stringify({
				replay,
				stateAfterConsumption,
				stateAfterReplay,
				cardinalityAfterConsumption,
				cardinalityAfterReplay,
			}),
		)

		// An EXPLICIT duplicate/replay refusal (the acceptable outcome here).
		expect(replay.kind).toBe("refused")
		expect(replay.reason).toBe("already_settled")
		// Required invariants.
		expect(cardinalityAfterReplay - cardinalityAfterConsumption).toBe(0) // DUPLICATE_LOGICAL_SETTLEMENTS=0
		expect(stateAfterReplay).toBe(stateAfterConsumption) // no contradictory transition
		expect(cardinalityAfterReplay).toBe(1) // AUTHORITY_EXPANSION=false

		REPLAY_RECORDS.push({
			WITNESS_ID: "R10",
			TASK_ID: identity.taskId,
			OBLIGATION_ID: O1,
			VERIFICATION_REQUEST_ID: `kernel_request_revision:${produced.binding.requestRevision}`,
			RECEIPT_ID: produced.receiptId,
			COMMITTED_CONDITION_ID: identity.conditionId,
			PRODUCER_ID: produced.receipt.producerIdentity,
			SUBJECT_ID: identity.subjectId,
			COMMITTED_LEDGER_REVISION: identity.revision,
			LOGICAL_SETTLEMENT_CARDINALITY: cardinalityAfterReplay,
			REPLAY_OUTCOME: replay.kind,
			CLASSIFIED_REFUSAL: `${replay.reason}:${replay.detail}`,
		})
	}, 240_000)

	test("R11 replay after a relevant mutation neither restores stale qualification nor settles again", async () => {
		const workspace = makeWorkspace(IMPL_CORRECT)
		const sessionId = "dev02a-c3c4-r11"
		const sessionsDir = tempDir("dev02a-c3c4-r11-sessions-")
		expect(await attach(sessionId, workspace, sessionsDir)).not.toBeNull()

		const produced = await produceAndConsume({ sessionId, workspaceRoot: workspace })
		const identity = identityOf(sessionId, produced)
		const cardinalityAfterConsumption = settlementCardinality(sessionId, O1)

		// The relevant subject moves AFTER the legitimate settlement.
		fs.writeFileSync(path.join(workspace, "impl.js"), IMPL_CHANGED)
		gitIn(workspace, ["add", "-A"])
		gitIn(workspace, ["commit", "-qm", "fixture: relevant subject advance after settlement"])

		const replay = outcomeOf(
			await settleObligationFromExecutableEvidence({
				coordinator: coordinatorOf(sessionId),
				binding: produced.binding,
				receipt: produced.receipt,
				workspaceRoot: workspace,
			}),
		)
		const cardinalityAfterReplay = settlementCardinality(sessionId, O1)
		const lapse = coordinatorOf(sessionId).currentEvidenceApplicabilityLapse()
		const applicability = (itemOf(sessionId, O1) as { readonly qualificationApplicability?: string } | undefined)
			?.qualificationApplicability
		console.log(
			"[R11][REPLAY_AFTER_MUTATION]",
			JSON.stringify({ replay, cardinalityAfterConsumption, cardinalityAfterReplay, lapse, applicability }),
		)

		expect(replay.kind).toBe("refused")
		// No new or restored verified settlement.
		expect(cardinalityAfterReplay).toBe(cardinalityAfterConsumption)
		expect(cardinalityAfterReplay).toBe(1)
		// The replay did NOT restore current qualification: the incumbent
		// applicability predicate still reports the settled evidence as NOT
		// current authority for the mutated subject. The MEASURED reason is
		// recorded rather than pinned, because this fixture's settlement is bound
		// to a test-declared check whose definition digest differs from the
		// session's provisioned authority.
		expect(lapse).not.toBeNull()

		REPLAY_RECORDS.push({
			WITNESS_ID: "R11",
			TASK_ID: identity.taskId,
			OBLIGATION_ID: O1,
			VERIFICATION_REQUEST_ID: `kernel_request_revision:${produced.binding.requestRevision}`,
			RECEIPT_ID: produced.receiptId,
			COMMITTED_CONDITION_ID: identity.conditionId,
			PRODUCER_ID: produced.receipt.producerIdentity,
			SUBJECT_ID: identity.subjectId,
			COMMITTED_LEDGER_REVISION: identity.revision,
			LOGICAL_SETTLEMENT_CARDINALITY: cardinalityAfterReplay,
			REPLAY_OUTCOME: `${replay.kind}:${replay.reason}`,
			CLASSIFIED_REFUSAL: `${replay.reason}:${replay.detail} | applicability:${applicability ?? "none"}`,
		})
	}, 240_000)

	test("R12 replay after binding disposal and durable restoration creates no second logical settlement", async () => {
		const workspace = makeWorkspace(IMPL_CORRECT)
		const sessionId = "dev02a-c3c4-r12"
		const sessionsDir = tempDir("dev02a-c3c4-r12-sessions-")
		expect(await attach(sessionId, workspace, sessionsDir)).not.toBeNull()

		const produced = await produceAndConsume({ sessionId, workspaceRoot: workspace })
		const identity = identityOf(sessionId, produced)
		const cardinalityAfterConsumption = settlementCardinality(sessionId, O1)

		// BINDING DISPOSAL, then DURABLE RESTORATION through the incumbent
		// persistence path: the same session id and the same sessions directory.
		disposeTaskWorkLedgerBinding(sessionId)
		const restored = await attach(sessionId, workspace, sessionsDir)
		console.log("[R12][RESTORED]", JSON.stringify({ restored: restored !== null }))
		expect(restored).not.toBeNull()
		const cardinalityAfterRestoration = settlementCardinality(sessionId, O1)

		// REPLAY the previously consumed receipt against the RESTORED ledger.
		const replay = outcomeOf(
			await settleObligationFromExecutableEvidence({
				coordinator: coordinatorOf(sessionId),
				binding: produced.binding,
				receipt: produced.receipt,
				workspaceRoot: workspace,
			}),
		)
		const cardinalityAfterReplay = settlementCardinality(sessionId, O1)
		const lapse = coordinatorOf(sessionId).currentEvidenceApplicabilityLapse()
		console.log(
			"[R12][REPLAY_AFTER_RESTORATION]",
			JSON.stringify({ replay, cardinalityAfterConsumption, cardinalityAfterRestoration, cardinalityAfterReplay, lapse }),
		)

		// The restored ledger still carries the ONE historical settlement and the
		// replay adds none.
		expect(cardinalityAfterRestoration).toBe(cardinalityAfterConsumption)
		expect(cardinalityAfterReplay).toBe(cardinalityAfterConsumption)
		expect(replay.kind).toBe("refused")
		expect(replay.reason).toBe("already_settled")
		// The receipt gains NO new applicability after restoration: no second
		// logical settlement was created, and the incumbent applicability predicate
		// still does not treat the receipt as current authority. The MEASURED
		// reason is recorded rather than pinned (see R11).
		expect(lapse).not.toBeNull()

		REPLAY_RECORDS.push({
			WITNESS_ID: "R12",
			TASK_ID: identity.taskId,
			OBLIGATION_ID: O1,
			VERIFICATION_REQUEST_ID: `kernel_request_revision:${produced.binding.requestRevision}`,
			RECEIPT_ID: produced.receiptId,
			COMMITTED_CONDITION_ID: identity.conditionId,
			PRODUCER_ID: produced.receipt.producerIdentity,
			SUBJECT_ID: identity.subjectId,
			COMMITTED_LEDGER_REVISION: identity.revision,
			LOGICAL_SETTLEMENT_CARDINALITY: cardinalityAfterReplay,
			REPLAY_OUTCOME: `${replay.kind}:${replay.reason}`,
			CLASSIFIED_REFUSAL: `${replay.reason}:${replay.detail}`,
		})
	}, 240_000)
})

/**
 * W5-R18 — EXACT TASK-LEVEL QUALIFICATION EVIDENCE REPLAY.
 *
 * This is a DIFFERENT evidence type from the individual obligation receipt: the
 * task-level qualification travels through `bindLocalQualificationToCommittedRequirement`
 * / `consumeBoundLocalQualification` and lands in the kernel's qualification
 * authority, not in an obligation's receipts. Replay coverage therefore cannot
 * be inferred from repeated completion-gate evaluation; it is exercised here
 * through the incumbent consumer itself.
 */
function taskLevelIdentity(sessionId: string) {
	const model = modelOf(sessionId) as {
		readonly qualificationEvidence?: { readonly invocationId?: string } | null
		readonly qualificationAuthority?: { readonly outcome?: string } | null
	}
	return {
		QUALIFICATION_EVIDENCE_ID: model.qualificationEvidence?.invocationId ?? null,
		QUALIFICATION_STATE: model.qualificationAuthority?.outcome ?? null,
		LOGICAL_AUTHORITY_CARDINALITY:
			model.qualificationAuthority === null || model.qualificationAuthority === undefined ? 0 : 1,
	}
}

describe("W5-R18 — exact task-level qualification evidence replay", () => {
	test("R18 replaying the exact task-level qualification evidence duplicates no logical qualification", async () => {
		const workspace = makeWorkspace(IMPL_CORRECT)
		const sessionId = "dev02a-c3c4-r18"
		const sessionsDir = tempDir("dev02a-c3c4-r18-sessions-")
		expect(await attach(sessionId, workspace, sessionsDir)).not.toBeNull()
		const coordinator = coordinatorOf(sessionId)
		const taskId = taskIdOf(sessionId)

		const digest = digestWorkspaceFile(workspace, "oracle-one.js")
		if (digest === null) throw new Error("fixture: authorized oracle unreadable")
		const check = declareAuthorizedLocalCheck({
			checkId: "c3c4-r18-task-level-check",
			executable: resolveBunExecutable() ?? process.execPath,
			argv: ["oracle-one.js"],
			cwdRelative: "",
			executionDeadlineMs: 30_000,
			successCriterion: "exit_status_zero",
			relevantPaths: ["oracle-one.js", "impl.js"],
			authorizedOracle: { relativePath: "oracle-one.js", digest },
		})

		// GENUINE task-level production through the incumbent producer.
		const receipt = await runLocalWorkingCopyQualification({
			manager: manager(),
			taskId,
			sessionId,
			workspaceRoot: workspace,
			check,
		})
		expect(receipt.outcome).toBe("pass")
		const bound = bindLocalQualificationToCommittedRequirement({
			coordinator,
			taskId,
			sessionId,
			workspaceRoot: workspace,
			check,
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		})
		if (bound.kind !== "bound") throw new Error(`fixture: task-level binding refused (${bound.reason})`)

		const first = await consumeBoundLocalQualification({ coordinator, binding: bound.binding, receipt })
		const afterFirst = taskLevelIdentity(sessionId)
		const subjectBefore = receipt.postSource?.subjectDigest ?? "absent"
		console.log("[R18][CONSUMED]", JSON.stringify({ first, ...afterFirst, subjectBefore }))
		expect(first.kind).toBe("accepted")
		expect(afterFirst.QUALIFICATION_STATE).toBe("pass")

		// EXACT REPLAY of the same receipt through the same binding.
		const replay = await consumeBoundLocalQualification({ coordinator, binding: bound.binding, receipt })
		const afterReplay = taskLevelIdentity(sessionId)
		console.log(
			"[R18][REPLAY]",
			JSON.stringify({ replay, afterFirst, afterReplay, subjectAfter: receipt.postSource?.subjectDigest ?? "absent" }),
		)
		// No duplicate logical qualification and no authority expansion.
		expect(afterReplay.LOGICAL_AUTHORITY_CARDINALITY).toBe(afterFirst.LOGICAL_AUTHORITY_CARDINALITY)
		expect(afterReplay.LOGICAL_AUTHORITY_CARDINALITY).toBe(1)
		expect(afterReplay.QUALIFICATION_EVIDENCE_ID).toBe(afterFirst.QUALIFICATION_EVIDENCE_ID)

		// REPLAY AFTER A RELEVANT SUBJECT MUTATION: previously consumed evidence
		// must not restore stale qualified success.
		fs.writeFileSync(path.join(workspace, "impl.js"), IMPL_CHANGED)
		gitIn(workspace, ["add", "-A"])
		gitIn(workspace, ["commit", "-qm", "fixture: relevant subject advance after task qualification"])
		const afterMutation = await consumeBoundLocalQualification({ coordinator, binding: bound.binding, receipt })
		const identityAfterMutation = taskLevelIdentity(sessionId)
		console.log("[R18][REPLAY_AFTER_MUTATION]", JSON.stringify({ afterMutation, identityAfterMutation }))
		expect(afterMutation.kind).toBe("refused")
		// The stale evidence produced NO new qualified authority state.
		expect(identityAfterMutation.LOGICAL_AUTHORITY_CARDINALITY).toBe(1)

		REPLAY_RECORDS.push({
			WITNESS_ID: "R18",
			TASK_ID: taskId,
			OBLIGATION_ID: "task_level_qualification",
			VERIFICATION_REQUEST_ID: "not_applicable_task_level",
			RECEIPT_ID: receipt.commandJobId ?? "absent",
			COMMITTED_CONDITION_ID: "not_applicable_task_level",
			PRODUCER_ID: receipt.producerIdentity,
			SUBJECT_ID: subjectBefore,
			COMMITTED_LEDGER_REVISION: Number(modelOf(sessionId).revision ?? -1),
			LOGICAL_SETTLEMENT_CARDINALITY: afterReplay.LOGICAL_AUTHORITY_CARDINALITY,
			REPLAY_OUTCOME: `${replay.kind} | after_mutation:${afterMutation.kind}`,
			CLASSIFIED_REFUSAL:
				"detail" in afterMutation ? `${afterMutation.reason}:${afterMutation.detail ?? "none"}` : replay.kind,
		})
	}, 240_000)
})
