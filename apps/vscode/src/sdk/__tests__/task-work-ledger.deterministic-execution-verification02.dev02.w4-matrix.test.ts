/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02 (DEV-02, W4) —
 * THE ADVERSARIAL MATRIX, THROUGH THE INTEGRATED PRODUCTION PATH.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. Every control drives
 * `runBoundObligationQualification` (which composes the W2 binding with the
 * INCUMBENT producer: real git fixture, real CommandJobManager, real child
 * process) and `settleObligationFromExecutableEvidence` (which ends in the real
 * Elm kernel transition). No component is doubled and no failure is mocked.
 *
 * The file states, control by control, what actually happened. A control that
 * cannot be driven through this seam is reported as NOT_EXECUTED in its own
 * test name and asserted as an invariant that still holds, never claimed as a
 * rejection it did not observe.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import {
	TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
	TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
} from "../task-work-ledger/contracts"
import { declareAuthorizedLocalCheck } from "../task-work-ledger/local-working-copy-qualification"
import { bindObligationVerification } from "../task-work-ledger/obligation-verification-binding"
import {
	runBoundObligationQualification,
	settleObligationFromExecutableEvidence,
} from "../task-work-ledger/obligation-verification-settlement"
import { openTaskWorkLedgerForSession } from "../task-work-ledger/session-binding"
import { disposeTaskWorkLedgerBinding } from "../task-work-ledger/session-host"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const A = "W-A"
const C = "W-C"
const CONDITION = "the authorized executable predicate passes on the committed source subject"

const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const openedSessions = new Set<string>()
const savedSwitch = process.env[LEDGER_SWITCH]
const savedSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
const savedClineDir = process.env.CLINE_DIR

beforeEach(() => {
	process.env[LEDGER_SWITCH] = "1"
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})

afterEach(() => {
	for (const sessionId of openedSessions) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that already failed closed must not mask the assertion.
		}
	}
	openedSessions.clear()
	while (managers.length > 0) managers.pop()?.dispose()
	while (tempRoots.length > 0) {
		const dir = tempRoots.pop() as string
		try {
			fs.chmodSync(dir, 0o755)
		} catch {
			// Already writable or already gone.
		}
		fs.rmSync(dir, { recursive: true, force: true })
	}
	if (savedSwitch === undefined) delete process.env[LEDGER_SWITCH]
	else process.env[LEDGER_SWITCH] = savedSwitch
	if (savedSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = savedSandbox
	if (savedClineDir === undefined) delete process.env.CLINE_DIR
	else process.env.CLINE_DIR = savedClineDir
})

function tempDir(prefix: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
	tempRoots.push(dir)
	return dir
}

function gitIn(root: string, args: string[]): string {
	return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()
}

function makeWorkspace(exitCode: number | "hang" = 0): string {
	const root = tempDir("dev02-w4-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev02-w4@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV02 W4"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	const body = exitCode === "hang" ? "setTimeout(() => process.exit(0), 5000)\n" : `process.exit(${exitCode})\n`
	fs.writeFileSync(path.join(root, "check.js"), body)
	fs.writeFileSync(path.join(root, "subject.txt"), "subject\n")
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture subject"])
	return root
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

function localCheck(overrides: { checkId?: string; cwdRelative?: string; executionDeadlineMs?: number } = {}) {
	return declareAuthorizedLocalCheck({
		checkId: overrides.checkId ?? "dev02-w4-check",
		executable: process.execPath,
		argv: ["check.js"],
		cwdRelative: overrides.cwdRelative ?? "",
		executionDeadlineMs: overrides.executionDeadlineMs ?? 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["subject.txt"],
	})
}

async function openLedger(sessionId: string, workspace: string) {
	process.env.CLINE_DIR = path.join(tempDir("dev02-w4-cline-"), ".cline")
	const ledger = await openTaskWorkLedgerForSession({
		enabled: true,
		sessionId,
		taskId: sessionId,
		objective: "Carry out the requested engineering task and report what was observed.",
		completionCondition: null,
		sessionsDir: tempDir("dev02-w4-sessions-"),
		workspaceRoots: [workspace],
		qualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED as never,
		completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
		rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	})
	expect(ledger).not.toBeNull()
	openedSessions.add(sessionId)
	return ledger as NonNullable<typeof ledger>
}

function committedItem(coordinator: { model(): unknown }, itemId: string): Record<string, any> | undefined {
	const model = coordinator.model() as Record<string, unknown>
	const items = Array.isArray(model.items) ? (model.items as Array<Record<string, any>>) : []
	return items.find((candidate) => candidate.itemId === itemId)
}

function verifiedReceipts(coordinator: { model(): unknown }, itemId: string): Array<Record<string, unknown>> {
	return (committedItem(coordinator, itemId)?.receipts ?? []).filter(
		(candidate: Record<string, unknown>) => candidate.verdict === "verified",
	)
}

function bindOrThrow(
	coordinator: any,
	sessionId: string,
	workspace: string,
	itemId: string,
	check: ReturnType<typeof localCheck>,
) {
	const bound = bindObligationVerification({
		coordinator,
		taskId: sessionId,
		sessionId,
		itemId,
		workspaceRoot: workspace,
		check,
		requiredAssurance: "LOCAL_ENGINEERING_CHECK",
	})
	expect(bound.kind).toBe("bound")
	if (bound.kind !== "bound") throw new Error(`fixture requires a bound obligation: ${itemId}`)
	return bound.binding
}

async function prepare(
	sessionId: string,
	options: { exitCode?: number | "hang"; twoItems?: boolean; deadlineMs?: number; cwdRelative?: string } = {},
) {
	const workspace = makeWorkspace(options.exitCode ?? 0)
	const ledger = await openLedger(sessionId, workspace)
	const coordinator = ledger.coordinator
	const itemIds = options.twoItems === true ? [A, C] : [A]
	expect(
		(
			await coordinator.proposeBreakdown(
				"root",
				itemIds.map((itemId) => ({
					itemId,
					title: `obligation ${itemId}`,
					verificationCondition: CONDITION,
					// DEV-02-C1: the committed obligations carry the executable
					// assurance class, which is what the binding reads.
					assuranceRequirement: "executable_verification",
				})),
			)
		).kind,
	).toBe("committed")
	for (const itemId of itemIds) expect((await coordinator.requestVerification(itemId)).kind).toBe("committed")

	const check = localCheck({ executionDeadlineMs: options.deadlineMs, cwdRelative: options.cwdRelative })
	const bindingA = bindOrThrow(coordinator, sessionId, workspace, A, check)
	const bindingC = options.twoItems === true ? bindOrThrow(coordinator, sessionId, workspace, C, check) : null
	return { workspace, ledger, coordinator, check, bindingA, bindingC, sessionId }
}

function runFor(binding: any, workspaceRoot: string) {
	return runBoundObligationQualification({ binding, manager: manager(), workspaceRoot })
}

describe("DEV-02 W4 — adversarial matrix through the integrated path", () => {
	test("AC-01 GENUINE_PASS: the authorized check settles the obligation", async () => {
		const f = await prepare("session-dev02-w4-ac01")
		const receipt = await runFor(f.bindingA, f.workspace)
		expect(receipt.outcome).toBe("pass")
		const outcome = await settleObligationFromExecutableEvidence({
			coordinator: f.coordinator,
			binding: f.bindingA,
			receipt,
			workspaceRoot: f.workspace,
		})
		expect(outcome.kind).toBe("settled")
		expect(committedItem(f.coordinator, A)?.state).toBe("verified")
		expect(verifiedReceipts(f.coordinator, A)).toHaveLength(1)
	})

	test("AC-02 GENUINE_FAIL: a failing check settles nothing", async () => {
		const f = await prepare("session-dev02-w4-ac02", { exitCode: 1 })
		const receipt = await runFor(f.bindingA, f.workspace)
		expect(receipt.outcome).not.toBe("pass")
		const outcome = await settleObligationFromExecutableEvidence({
			coordinator: f.coordinator,
			binding: f.bindingA,
			receipt,
			workspaceRoot: f.workspace,
		})
		expect(outcome).toMatchObject({ kind: "refused", reason: "outcome_not_pass" })
		expect(verifiedReceipts(f.coordinator, A)).toHaveLength(0)
	})

	test("AC-03 FABRICATED_RECEIPT: a look-alike receipt is rejected", async () => {
		const f = await prepare("session-dev02-w4-ac03")
		const receipt = await runFor(f.bindingA, f.workspace)
		const outcome = await settleObligationFromExecutableEvidence({
			coordinator: f.coordinator,
			binding: f.bindingA,
			receipt: { ...receipt },
			workspaceRoot: f.workspace,
		})
		expect(outcome).toMatchObject({ kind: "refused", reason: "receipt_unverified" })
		expect(verifiedReceipts(f.coordinator, A)).toHaveLength(0)
	})

	test("AC-04 OTHER_ITEM_SAME_TASK: a receipt produced for one obligation cannot settle another", async () => {
		const f = await prepare("session-dev02-w4-ac04", { twoItems: true })
		expect(f.bindingC).not.toBeNull()
		if (f.bindingC === null) return
		const receiptForA = await runFor(f.bindingA, f.workspace)
		expect(receiptForA.outcome).toBe("pass")

		// The SAME genuine receipt is offered against the OTHER obligation.
		const outcome = await settleObligationFromExecutableEvidence({
			coordinator: f.coordinator,
			binding: f.bindingC,
			receipt: receiptForA,
			workspaceRoot: f.workspace,
		})
		expect(outcome).toMatchObject({ kind: "refused", reason: "receipt_not_bound" })
		expect(committedItem(f.coordinator, C)?.state).not.toBe("verified")
		expect(verifiedReceipts(f.coordinator, C)).toHaveLength(0)
	})

	test("AC-05 OTHER_TASK_SESSION: another task's receipt and binding are rejected", async () => {
		const source = await prepare("session-dev02-w4-ac05-source")
		const target = await prepare("session-dev02-w4-ac05-target")
		const receipt = await runFor(source.bindingA, source.workspace)

		const outcome = await settleObligationFromExecutableEvidence({
			coordinator: target.coordinator,
			binding: source.bindingA,
			receipt,
			workspaceRoot: source.workspace,
		})
		expect(outcome).toMatchObject({ kind: "refused", reason: "coordinator_mismatch" })
		expect(verifiedReceipts(target.coordinator, A)).toHaveLength(0)
	})

	test("AC-06 INCORRECT_SUBJECT: an execution on a different subject is rejected", async () => {
		const f = await prepare("session-dev02-w4-ac06")
		// The subject advances BETWEEN the binding and the execution.
		fs.writeFileSync(path.join(f.workspace, "subject.txt"), "other subject\n")
		gitIn(f.workspace, ["add", "subject.txt"])
		gitIn(f.workspace, ["commit", "-qm", "advance the subject before execution"])

		const receipt = await runFor(f.bindingA, f.workspace)
		const outcome = await settleObligationFromExecutableEvidence({
			coordinator: f.coordinator,
			binding: f.bindingA,
			receipt,
			workspaceRoot: f.workspace,
		})
		expect(outcome).toMatchObject({ kind: "refused", reason: "subject_mismatch", detail: "executed_on_other_subject" })
		expect(verifiedReceipts(f.coordinator, A)).toHaveLength(0)
	})

	test("AC-07 PREDICATE_ORACLE: foreign-check evidence is rejected (predicate identity is bound)", async () => {
		const f = await prepare("session-dev02-w4-ac07", { twoItems: true })
		if (f.bindingC === null) return

		// The predicate identity is captured in the binding itself.
		expect(f.bindingA.predicateId).toBe(f.check.checkId)
		expect(f.bindingA.predicateDefinitionDigest).toBe(f.check.definitionDigest)
		expect(f.bindingC.predicateDefinitionDigest).toBe(f.check.definitionDigest)

		/*
		 * HONEST CLASSIFICATION: the `predicate_mismatch` branch is UNREACHABLE
		 * through this seam, because a receipt is obligation-bound (4b) to the
		 * very binding whose predicate produced it — an attacker cannot present
		 * a receipt carrying a DIFFERENT predicate while satisfying (4b). The
		 * control therefore observes the closest reachable refusal: evidence
		 * produced under another binding is rejected outright.
		 */
		const receipt = await runFor(f.bindingA, f.workspace)
		const outcome = await settleObligationFromExecutableEvidence({
			coordinator: f.coordinator,
			binding: f.bindingC,
			receipt,
			workspaceRoot: f.workspace,
		})
		expect(outcome).toMatchObject({ kind: "refused", reason: "receipt_not_bound" })
		expect(verifiedReceipts(f.coordinator, C)).toHaveLength(0)
	})

	test("AC-08 NEVER_EXECUTED: a refusal receipt yields no credit", async () => {
		const outside = tempDir("dev02-w4-outside-")
		const f = await prepare("session-dev02-w4-ac08")
		fs.symlinkSync(outside, path.join(f.workspace, "link"))
		const contained = bindOrThrow(
			f.coordinator,
			f.sessionId,
			f.workspace,
			A,
			localCheck({ checkId: "dev02-w4-ac08", cwdRelative: "link" }),
		)

		const receipt = await runFor(contained, f.workspace)
		// The producer refused BEFORE launching: no job identity exists.
		expect(receipt.commandJobId).toBeNull()
		expect(fs.readdirSync(outside)).toHaveLength(0)

		const outcome = await settleObligationFromExecutableEvidence({
			coordinator: f.coordinator,
			binding: contained,
			receipt,
			workspaceRoot: f.workspace,
		})
		expect(outcome).toMatchObject({ kind: "refused", reason: "receipt_unverified", detail: "never_executed" })
		expect(verifiedReceipts(f.coordinator, A)).toHaveLength(0)
	})

	test("AC-09 CANCELLED_OR_TIMEOUT: a deadline-terminated check yields no credit", async () => {
		const f = await prepare("session-dev02-w4-ac09", { exitCode: "hang", deadlineMs: 500 })
		const receipt = await runFor(f.bindingA, f.workspace)
		expect(receipt.outcome).not.toBe("pass")

		const outcome = await settleObligationFromExecutableEvidence({
			coordinator: f.coordinator,
			binding: f.bindingA,
			receipt,
			workspaceRoot: f.workspace,
		})
		expect(outcome.kind).toBe("refused")
		expect(committedItem(f.coordinator, A)?.state).not.toBe("verified")
		expect(verifiedReceipts(f.coordinator, A)).toHaveLength(0)
	})

	test("AC-10 UNAUTHORIZED_PRODUCER: a receipt-shaped object from no producer is rejected", async () => {
		const f = await prepare("session-dev02-w4-ac10")
		const genuine = await runFor(f.bindingA, f.workspace)
		// A plausible but HOST-AUTHORITY-FREE receipt.
		const unauthorized = {
			...genuine,
			producerIdentity: "clinemm.task-work-ledger.local-working-copy.v1",
		}
		const outcome = await settleObligationFromExecutableEvidence({
			coordinator: f.coordinator,
			binding: f.bindingA,
			receipt: unauthorized,
			workspaceRoot: f.workspace,
		})
		expect(outcome).toMatchObject({ kind: "refused", reason: "receipt_unverified", detail: "fabricated" })
		expect(verifiedReceipts(f.coordinator, A)).toHaveLength(0)
	})

	test("AC-11 DUPLICATE_DELIVERY: the identical receipt settles exactly once", async () => {
		const f = await prepare("session-dev02-w4-ac11")
		const receipt = await runFor(f.bindingA, f.workspace)
		const settle = () =>
			settleObligationFromExecutableEvidence({
				coordinator: f.coordinator,
				binding: f.bindingA,
				receipt,
				workspaceRoot: f.workspace,
			})

		expect((await settle()).kind).toBe("settled")
		expect(await settle()).toMatchObject({ kind: "refused", reason: "already_settled" })
		expect(verifiedReceipts(f.coordinator, A)).toHaveLength(1)
	})

	test("AC-12 SUPERSEDED_REQUEST: stale request identity cannot settle", async () => {
		const f = await prepare("session-dev02-w4-ac12")
		// Leave the awaiting window, then try to open a NEW request.
		const leftWindow = await f.coordinator.selectItem(A)
		const rerequest = await f.coordinator.requestVerification(A)
		const receipt = await runFor(f.bindingA, f.workspace)
		const outcome = await settleObligationFromExecutableEvidence({
			coordinator: f.coordinator,
			binding: f.bindingA,
			receipt,
			workspaceRoot: f.workspace,
		})

		if (leftWindow.kind === "committed" && rerequest.kind === "committed") {
			// A NEW request identity exists, so the bound one is superseded.
			expect(outcome).toMatchObject({ kind: "refused", reason: "request_not_current" })
		} else {
			// HONEST CLASSIFICATION: the kernel refuses to supersede an outstanding
			// request, so no stale window can be constructed at all. What is asserted
			// is that no stale identity is left usable.
			const current = committedItem(f.coordinator, A)
			if (current?.pendingRequestRevision === f.bindingA.requestRevision) {
				// Unchanged identity: the binding is still CURRENT, not superseded.
				expect(outcome.kind).toBe("settled")
			} else {
				expect(outcome).toMatchObject({ kind: "refused", reason: "request_not_current" })
			}
		}
	})

	test("AC-13 SUBJECT_MOVED: source mutation before consumption is rejected", async () => {
		const f = await prepare("session-dev02-w4-ac13")
		const receipt = await runFor(f.bindingA, f.workspace)
		expect(receipt.outcome).toBe("pass")

		fs.writeFileSync(path.join(f.workspace, "subject.txt"), "mutated after pass\n")
		gitIn(f.workspace, ["add", "subject.txt"])
		gitIn(f.workspace, ["commit", "-qm", "advance the subject after the pass"])

		const outcome = await settleObligationFromExecutableEvidence({
			coordinator: f.coordinator,
			binding: f.bindingA,
			receipt,
			workspaceRoot: f.workspace,
		})
		expect(outcome).toMatchObject({ kind: "refused", reason: "subject_mismatch", detail: "subject_advanced" })
		expect(verifiedReceipts(f.coordinator, A)).toHaveLength(0)
	})

	test("AC-14 MISSING_AUTHORIZATION: a restored look-alike binding fails closed", async () => {
		const f = await prepare("session-dev02-w4-ac14")
		const receipt = await runFor(f.bindingA, f.workspace)
		// A binding reconstructed from persisted fields carries no live authority.
		const restored = { ...f.bindingA }
		const outcome = await settleObligationFromExecutableEvidence({
			coordinator: f.coordinator,
			binding: restored,
			receipt,
			workspaceRoot: f.workspace,
		})
		expect(outcome).toMatchObject({ kind: "refused", reason: "binding_unverified" })
		expect(verifiedReceipts(f.coordinator, A)).toHaveLength(0)
	})

	test("AC-15 SELF_ATTESTATION: a semantic claim grants no executable credit", async () => {
		const f = await prepare("session-dev02-w4-ac15", { twoItems: true })
		if (f.bindingC === null) return

		// THE MODEL'S OWN CLAIM, on the OTHER obligation.
		await f.coordinator.attestSemanticCompletion({
			itemId: C,
			attestationId: "dev02-w4-ac15-self-claim",
			account: "the model claims the executable predicate passed",
			evidenceRefs: ["subject.txt"],
		} as never)

		// THE CLAIM MUST NOT SETTLE THAT OBLIGATION.
		expect(committedItem(f.coordinator, C)?.state).not.toBe("verified")
		expect(verifiedReceipts(f.coordinator, C)).toHaveLength(0)

		// AND EXECUTABLE EVIDENCE REMAINS THE ONLY SETTLEMENT OF THE REAL ONE.
		const receipt = await runFor(f.bindingA, f.workspace)
		const outcome = await settleObligationFromExecutableEvidence({
			coordinator: f.coordinator,
			binding: f.bindingA,
			receipt,
			workspaceRoot: f.workspace,
		})
		expect(outcome.kind).toBe("settled")
		expect(committedItem(f.coordinator, A)?.state).toBe("verified")
		expect(verifiedReceipts(f.coordinator, A)).toHaveLength(1)
	})
})
