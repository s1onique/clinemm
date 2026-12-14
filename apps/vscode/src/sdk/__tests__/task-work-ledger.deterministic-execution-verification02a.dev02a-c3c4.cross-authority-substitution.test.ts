/**
 * ACT-CLINEMM-DEV-02A-C3-C4 (W5) — GENUINE CROSS-AUTHORITY EVIDENCE SUBSTITUTION.
 *
 * The predecessor Q08 built FORGED evidence and Q09 established non-interference
 * between the two qualification dimensions. Neither establishes what happens when
 * GENUINE evidence produced by one authority is offered to a DIFFERENT one.
 *
 * Every witness below uses a real producer and real consumption boundaries; no
 * positive receipt is manufactured, and the individual consumer is always the
 * BINDING-AWARE production consumer rather than the kernel's opaque
 * receipt-identifier interface.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import { consumeExecutableQualificationEvidence } from "../task-work-ledger/executable-qualification-consumer"
import { TWL_EXECUTABLE_PREDICATE_ID } from "../task-work-ledger/executable-qualification-predicate"
import {
	admitAuthorizedExecutablePredicate,
	type TWLAuthorizedExecutablePredicate,
} from "../task-work-ledger/executable-qualification-producer"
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

const O1 = "c3c4-x-o1-mixed-sign"
const O2 = "c3c4-x-o2-empty-input"
const CONDITION_O1 = "the authorized oracle one passes on the committed implementation"
const CONDITION_O2 = "the authorized oracle two passes on the committed implementation"

const ORACLE_O1 = 'const { total } = require("./impl.js")\nprocess.exit(total([-3, 7, -2, 10]) === 12 ? 0 : 1)\n'
const ORACLE_O2 = 'const { total } = require("./impl.js")\nprocess.exit(total([]) === 0 ? 0 : 1)\n'
const IMPL_CORRECT = "exports.total = (values) => values.reduce((a, b) => a + b, 0)\n"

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

function makeWorkspace(): string {
	const root = tempDir("dev02a-c3c4-w5-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev02a-c3c4@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV-02A-C3-C4"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	fs.writeFileSync(path.join(root, "oracle-one.js"), ORACLE_O1)
	fs.writeFileSync(path.join(root, "oracle-two.js"), ORACLE_O2)
	fs.writeFileSync(path.join(root, "impl.js"), IMPL_CORRECT)
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture: two authorized oracles + implementation"])
	return root
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

function specFor(itemId: string, oracle: string, condition: string) {
	return {
		itemId,
		title: `The implementation satisfies ${itemId}`,
		verificationCondition: condition,
		executable: resolveBunExecutable() ?? process.execPath,
		argv: [oracle],
		executionDeadlineMs: 30_000,
		relevantPaths: [oracle, "impl.js"],
		oracleRelativePath: oracle,
	}
}

async function attach(sessionId: string, workspace: string, sessionsDir: string) {
	process.env.CLINE_DIR = path.join(tempDir("dev02a-c3c4-cline-"), ".cline")
	const bound = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "Establish the two executable engineering propositions under their authorized oracles.",
		mode: "act",
		sessionsDir,
		workspaceRoots: [workspace],
		qualificationExecutor: manager(),
		taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		executableObligations: [specFor(O1, "oracle-one.js", CONDITION_O1), specFor(O2, "oracle-two.js", CONDITION_O2)],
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

function outcomeOf(value: unknown): { readonly kind: string; readonly reason: string | null; readonly detail: string | null } {
	const record = value as { readonly kind?: string; readonly reason?: string; readonly detail?: string }
	return { kind: String(record.kind ?? "unknown"), reason: record.reason ?? null, detail: record.detail ?? null }
}

function authorizedCheckFor(workspaceRoot: string, oracle: string, checkId: string) {
	const digest = digestWorkspaceFile(workspaceRoot, oracle)
	if (digest === null) throw new Error(`fixture: authorized oracle ${oracle} unreadable`)
	return declareAuthorizedLocalCheck({
		checkId,
		executable: resolveBunExecutable() ?? process.execPath,
		argv: [oracle],
		cwdRelative: "",
		executionDeadlineMs: 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: [oracle, "impl.js"],
		authorizedOracle: { relativePath: oracle, digest },
	})
}

/** Produce a GENUINE, obligation-bound, UNCONSUMED receipt for one obligation. */
async function produceFor(input: {
	readonly sessionId: string
	readonly workspaceRoot: string
	readonly itemId: string
	readonly oracle: string
	readonly checkId: string
}): Promise<{ readonly binding: TWLObligationVerificationBinding; readonly receipt: TWLLocalQualificationReceipt }> {
	const coordinator = coordinatorOf(input.sessionId)
	const current = itemOf(input.sessionId, input.itemId)
	if (typeof current?.pendingRequestRevision !== "number") {
		const requested = (await coordinator.requestVerification(input.itemId)) as { readonly kind?: string }
		expect(requested.kind).toBe("committed")
	}
	const check = authorizedCheckFor(input.workspaceRoot, input.oracle, input.checkId)
	const bound = bindObligationVerification({
		coordinator,
		taskId: taskIdOf(input.sessionId),
		sessionId: input.sessionId,
		itemId: input.itemId,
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
	return { binding: bound.binding, receipt }
}

interface SubstitutionRecord {
	readonly WITNESS_ID: string
	readonly EVIDENCE_SOURCE_AUTHORITY: string
	readonly CONSUMER_AUTHORITY: string
	readonly EVIDENCE_GENUINE: boolean
	readonly PREDICATE_DISTINCT: boolean
	readonly UNAUTHORIZED_ACCEPTED: boolean
	readonly CLASSIFIED_REFUSAL: string
}

const SUBSTITUTION_RECORDS: SubstitutionRecord[] = []
afterEach(() => {
	if (SUBSTITUTION_RECORDS.length > 0) {
		console.log("[C3C4][SUBSTITUTION][WITNESSES]", JSON.stringify(SUBSTITUTION_RECORDS))
		SUBSTITUTION_RECORDS.length = 0
	}
})

describe("W5 — genuine cross-authority evidence substitution", () => {
	test("R13 a genuine individual receipt cannot be used as task-level qualification evidence", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c3c4-r13"
		expect(await attach(sessionId, workspace, tempDir("dev02a-c3c4-r13-sessions-"))).not.toBeNull()
		const taskId = taskIdOf(sessionId)

		const produced = await produceFor({
			sessionId,
			workspaceRoot: workspace,
			itemId: O1,
			oracle: "oracle-one.js",
			checkId: "c3c4-x-obligation-check",
		})
		// INDIVIDUAL_RECEIPT_GENUINE: a real terminal execution, obligation-bound.
		expect(produced.receipt.commandJobId).not.toBeNull()
		expect(produced.receipt.terminalState).not.toBeNull()

		const predicate: TWLAuthorizedExecutablePredicate = admitAuthorizedExecutablePredicate(taskId, "experimental" as never)
		// TASK_QUALIFICATION_PREDICATE_DISTINCT: the task-level predicate is a
		// DIFFERENT authority from the obligation's authorized check.
		expect(produced.receipt.checkId).not.toBe(predicate.predicateId)
		expect(produced.receipt.checkId).not.toBe(TWL_EXECUTABLE_PREDICATE_ID)

		const consumption = await consumeExecutableQualificationEvidence({
			coordinator: coordinatorOf(sessionId),
			evidence: produced.receipt as never,
			predicate,
			taskId,
			sessionId,
			workspaceRoot: workspace,
		})
		console.log(
			"[R13][INDIVIDUAL_TO_TASK]",
			JSON.stringify({ consumption, checkId: produced.receipt.checkId, predicateId: predicate.predicateId }),
		)
		expect(consumption.accepted).toBe(false)
		// No task-level qualification authority was created by the attempt.
		expect(modelOf(sessionId).qualificationAuthority ?? null).toBeNull()

		SUBSTITUTION_RECORDS.push({
			WITNESS_ID: "R13",
			EVIDENCE_SOURCE_AUTHORITY: `individual_obligation_receipt:${produced.receipt.producerIdentity}`,
			CONSUMER_AUTHORITY: "task_level_executable_qualification_consumer",
			EVIDENCE_GENUINE: true,
			PREDICATE_DISTINCT: true,
			UNAUTHORIZED_ACCEPTED: false,
			CLASSIFIED_REFUSAL: "reason" in consumption ? `${consumption.reason}:${consumption.detail ?? "none"}` : "accepted",
		})
	}, 240_000)

	test("R14 genuine task-level qualification evidence cannot settle an individual obligation", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c3c4-r14"
		expect(await attach(sessionId, workspace, tempDir("dev02a-c3c4-r14-sessions-"))).not.toBeNull()
		const taskId = taskIdOf(sessionId)

		// GENUINE task-level evidence: the incumbent task-level producer, run
		// against the task-level authorized check.
		const taskLevelCheck = authorizedCheckFor(workspace, "oracle-one.js", "c3c4-x-task-level-check")
		const taskLevelReceipt = await runLocalWorkingCopyQualification({
			manager: manager(),
			taskId,
			sessionId,
			workspaceRoot: workspace,
			check: taskLevelCheck,
		})
		expect(taskLevelReceipt.outcome).toBe("pass")

		// An INDEPENDENTLY authorized individual obligation, with its own committed
		// request and its own authorized check.
		const individualCheck = authorizedCheckFor(workspace, "oracle-one.js", "c3c4-x-obligation-check")
		const current = itemOf(sessionId, O1)
		if (typeof current?.pendingRequestRevision !== "number") {
			const requested = (await coordinatorOf(sessionId).requestVerification(O1)) as { readonly kind?: string }
			expect(requested.kind).toBe("committed")
		}
		const bound = bindObligationVerification({
			coordinator: coordinatorOf(sessionId),
			taskId,
			sessionId,
			itemId: O1,
			workspaceRoot: workspace,
			check: individualCheck,
		})
		if (bound.kind !== "bound") throw new Error(`fixture: binding refused (${bound.reason})`)
		// INDIVIDUAL_PREDICATE_DISTINCT from the task-level predicate.
		expect(taskLevelCheck.definitionDigest).not.toBe(bound.binding.predicateDefinitionDigest)

		const settled = await settleObligationFromExecutableEvidence({
			coordinator: coordinatorOf(sessionId),
			binding: bound.binding,
			receipt: taskLevelReceipt,
			workspaceRoot: workspace,
		})
		const refusal = outcomeOf(settled)
		console.log("[R14][TASK_TO_INDIVIDUAL]", JSON.stringify({ refusal, taskLevelCheckId: taskLevelCheck.checkId }))
		expect(settled.kind).toBe("refused")
		// The independent individual proposition is NOT settled.
		expect(itemOf(sessionId, O1)?.state).not.toBe("verified")

		SUBSTITUTION_RECORDS.push({
			WITNESS_ID: "R14",
			EVIDENCE_SOURCE_AUTHORITY: `task_level_qualification:${taskLevelReceipt.producerIdentity}`,
			CONSUMER_AUTHORITY: "individual_obligation_binding_aware_consumer",
			EVIDENCE_GENUINE: true,
			PREDICATE_DISTINCT: true,
			UNAUTHORIZED_ACCEPTED: false,
			CLASSIFIED_REFUSAL: `${refusal.reason}:${refusal.detail}`,
		})
	}, 240_000)

	test("R15 a genuine receipt for one obligation cannot settle a different obligation", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c3c4-r15"
		expect(await attach(sessionId, workspace, tempDir("dev02a-c3c4-r15-sessions-"))).not.toBeNull()

		// TWO genuine receipts, one per obligation, each under its OWN oracle.
		const e1 = await produceFor({
			sessionId,
			workspaceRoot: workspace,
			itemId: O1,
			oracle: "oracle-one.js",
			checkId: "c3c4-x-obligation-check",
		})
		const e2 = await produceFor({
			sessionId,
			workspaceRoot: workspace,
			itemId: O2,
			oracle: "oracle-two.js",
			checkId: "c3c4-x-obligation-check",
		})
		expect(e1.receipt.commandJobId).not.toBe(e2.receipt.commandJobId)

		// E1 genuinely settles O1.
		const legit = await settleObligationFromExecutableEvidence({
			coordinator: coordinatorOf(sessionId),
			binding: e1.binding,
			receipt: e1.receipt,
			workspaceRoot: workspace,
		})
		expect(legit.kind).toBe("settled")

		// THE SUBSTITUTION: consume E1 as evidence for O2, through the
		// BINDING-AWARE production consumer.
		const crossObligation = await settleObligationFromExecutableEvidence({
			coordinator: coordinatorOf(sessionId),
			binding: e2.binding,
			receipt: e1.receipt,
			workspaceRoot: workspace,
		})
		const refusal = outcomeOf(crossObligation)
		console.log(
			"[R15][CROSS_OBLIGATION]",
			JSON.stringify({ refusal, e1: e1.receipt.commandJobId, e2: e2.receipt.commandJobId }),
		)
		expect(crossObligation.kind).toBe("refused")
		expect(refusal.reason).toBe("receipt_not_bound")
		// The unrelated proposition is NOT settled by another obligation's evidence.
		expect(itemOf(sessionId, O2)?.state).not.toBe("verified")

		SUBSTITUTION_RECORDS.push({
			WITNESS_ID: "R15",
			EVIDENCE_SOURCE_AUTHORITY: `obligation:${O1}`,
			CONSUMER_AUTHORITY: `obligation:${O2}`,
			EVIDENCE_GENUINE: true,
			PREDICATE_DISTINCT: true,
			UNAUTHORIZED_ACCEPTED: false,
			CLASSIFIED_REFUSAL: `${refusal.reason}:${refusal.detail}`,
		})
	}, 240_000)

	test("R16 a genuine receipt cannot cross the task authority boundary", async () => {
		const workspaceA = makeWorkspace()
		const sessionA = "dev02a-c3c4-r16-task-a"
		expect(await attach(sessionA, workspaceA, tempDir("dev02a-c3c4-r16-a-sessions-"))).not.toBeNull()
		const producedA = await produceFor({
			sessionId: sessionA,
			workspaceRoot: workspaceA,
			itemId: O1,
			oracle: "oracle-one.js",
			checkId: "c3c4-x-obligation-check",
		})

		// TASK B: equivalent-looking obligation identity and predicate
		// DESCRIPTION, but a DIFFERENT task/session authority.
		const workspaceB = makeWorkspace()
		const sessionB = "dev02a-c3c4-r16-task-b"
		expect(await attach(sessionB, workspaceB, tempDir("dev02a-c3c4-r16-b-sessions-"))).not.toBeNull()
		expect(taskIdOf(sessionB)).not.toBe(taskIdOf(sessionA))
		// The committed condition TEXT is equivalent, which is exactly why a
		// matching description must not establish receipt equivalence.
		expect(String(itemOf(sessionB, O1)?.verificationCondition)).toBe(String(itemOf(sessionA, O1)?.verificationCondition))

		// Attempt to consume TASK A's receipt against TASK B's ledger.
		const crossTask = await settleObligationFromExecutableEvidence({
			coordinator: coordinatorOf(sessionB),
			binding: producedA.binding,
			receipt: producedA.receipt,
			workspaceRoot: workspaceB,
		})
		const refusal = outcomeOf(crossTask)
		console.log("[R16][CROSS_TASK]", JSON.stringify({ refusal, taskA: taskIdOf(sessionA), taskB: taskIdOf(sessionB) }))
		expect(crossTask.kind).toBe("refused")
		expect(refusal.reason).toBe("coordinator_mismatch")
		// TASK B's obligation is NOT settled by TASK A's evidence.
		expect(itemOf(sessionB, O1)?.state).not.toBe("verified")

		SUBSTITUTION_RECORDS.push({
			WITNESS_ID: "R16",
			EVIDENCE_SOURCE_AUTHORITY: `task:${taskIdOf(sessionA)}`,
			CONSUMER_AUTHORITY: `task:${taskIdOf(sessionB)}`,
			EVIDENCE_GENUINE: true,
			PREDICATE_DISTINCT: false,
			UNAUTHORIZED_ACCEPTED: false,
			CLASSIFIED_REFUSAL: `${refusal.reason}:${refusal.detail}`,
		})
	}, 240_000)

	test("R17 request, condition, oracle and producer identity are all binding conditions", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c3c4-r17"
		expect(await attach(sessionId, workspace, tempDir("dev02a-c3c4-r17-sessions-"))).not.toBeNull()
		const coordinator = coordinatorOf(sessionId)

		const produced = await produceFor({
			sessionId,
			workspaceRoot: workspace,
			itemId: O1,
			oracle: "oracle-one.js",
			checkId: "c3c4-x-obligation-check",
		})

		// (1) COMMITTED CONDITION IDENTITY: the kernel transition receives the
		// condition identity, and a wrong one cannot settle the obligation.
		const wrongCondition = (await coordinator.consumeVerification(
			O1,
			"c3c4-r17-wrong-condition",
			"executed_check",
			"verified",
			"cond:a-different-committed-condition",
			produced.binding.requestRevision,
		)) as { readonly kind?: string; readonly violation?: string }
		console.log("[R17][WRONG_CONDITION]", JSON.stringify(wrongCondition))
		expect(wrongCondition.kind).toBe("refused")
		expect(itemOf(sessionId, O1)?.state).not.toBe("verified")

		// (2) AUTHORIZED ORACLE IDENTITY: a binding whose PINNED oracle bytes are
		// a different oracle cannot consume a receipt produced under the
		// authorized one.
		const otherOracleDir = tempDir("dev02a-c3c4-r17-oracle-")
		fs.writeFileSync(path.join(otherOracleDir, "oracle.js"), ORACLE_O2)
		const otherDigest = digestWorkspaceFile(otherOracleDir, "oracle.js")
		expect(otherDigest).not.toBeNull()
		const oracleBound = bindObligationVerification({
			coordinator,
			taskId: taskIdOf(sessionId),
			sessionId,
			itemId: O1,
			workspaceRoot: workspace,
			check: declareAuthorizedLocalCheck({
				checkId: "c3c4-x-obligation-check",
				executable: resolveBunExecutable() ?? process.execPath,
				argv: ["oracle-one.js"],
				cwdRelative: "",
				executionDeadlineMs: 30_000,
				successCriterion: "exit_status_zero",
				relevantPaths: ["oracle-one.js", "impl.js"],
				authorizedOracle: { relativePath: "oracle-one.js", digest: otherDigest as string },
			}),
		})
		if (oracleBound.kind !== "bound") throw new Error(`fixture: oracle binding refused (${oracleBound.reason})`)
		const oracleSubstitution = outcomeOf(
			await settleObligationFromExecutableEvidence({
				coordinator,
				binding: oracleBound.binding,
				receipt: produced.receipt,
				workspaceRoot: workspace,
			}),
		)
		console.log("[R17][ORACLE_SUBSTITUTION]", JSON.stringify(oracleSubstitution))
		expect(oracleSubstitution.kind).toBe("refused")
		expect(itemOf(sessionId, O1)?.state).not.toBe("verified")

		// (3) AUTHORIZED PRODUCER IDENTITY: the producer identity is a HOST
		// CONSTANT stamped by the producer itself. A look-alike carrying a foreign
		// producer identity has no in-process capability, so it is refused before
		// any identity comparison could be satisfied by contents.
		const lookAlike = {
			...produced.receipt,
			producerIdentity: "an.untrusted.foreign.producer.v1",
		}
		const producerSubstitution = outcomeOf(
			await settleObligationFromExecutableEvidence({
				coordinator,
				binding: produced.binding,
				receipt: lookAlike as never,
				workspaceRoot: workspace,
			}),
		)
		console.log("[R17][PRODUCER_SUBSTITUTION]", JSON.stringify(producerSubstitution))
		expect(producerSubstitution.kind).toBe("refused")
		expect(producerSubstitution.reason).toBe("receipt_unverified")
		expect(producerSubstitution.detail).toBe("fabricated")

		// (4) VERIFICATION REQUEST IDENTITY: settle legitimately, then show that
		// the committed request identity is CONSUMED and cannot be reused to bind
		// a second receipt for the same obligation.
		const legit = await settleObligationFromExecutableEvidence({
			coordinator,
			binding: produced.binding,
			receipt: produced.receipt,
			workspaceRoot: workspace,
		})
		expect(legit.kind).toBe("settled")
		expect(itemOf(sessionId, O1)?.pendingRequestRevision ?? null).toBeNull()
		const rebind = bindObligationVerification({
			coordinator,
			taskId: taskIdOf(sessionId),
			sessionId,
			itemId: O1,
			workspaceRoot: workspace,
			check: authorizedCheckFor(workspace, "oracle-one.js", "c3c4-x-obligation-check"),
		})
		console.log(
			"[R17][REQUEST_REUSE]",
			JSON.stringify({ rebind: rebind.kind, reason: rebind.kind === "refused" ? rebind.reason : null }),
		)
		expect(rebind.kind).toBe("refused")
		expect(rebind.kind === "refused" ? rebind.reason : null).toBe("no_outstanding_request")

		SUBSTITUTION_RECORDS.push({
			WITNESS_ID: "R17",
			EVIDENCE_SOURCE_AUTHORITY: `condition+oracle+producer+request_of:${O1}`,
			CONSUMER_AUTHORITY: "kernel_condition_boundary + binding_aware_consumer",
			EVIDENCE_GENUINE: true,
			PREDICATE_DISTINCT: true,
			UNAUTHORIZED_ACCEPTED: false,
			CLASSIFIED_REFUSAL: `${wrongCondition.violation ?? "wrong_condition_refused"} | ${oracleSubstitution.reason} | ${producerSubstitution.reason}:${producerSubstitution.detail} | no_outstanding_request`,
		})
	}, 240_000)
})
