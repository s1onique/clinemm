/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02 (DEV-02, W5) —
 * CONSERVATION AND CONTINUATION.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. These witnesses exist to show that the
 * new obligation-scoped executable settlement did NOT change incumbent
 * behaviour:
 *
 *   K1 ORDINARY_TASK        an ordinary task still settles semantically
 *   K2 ARTIFACT_OBLIGATION  exists:... verification is untouched
 *   K3 TASK_LEVEL_CONSERVED the incumbent task-level local qualification still works
 *   K4 FAILED_THEN_REPAIR   a genuine FAIL leaves a REPAIRABLE path, and it repairs
 *   K5 DUPLICATE_TERMINAL   a repeated terminal delivery causes no progression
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
import {
	bindLocalQualificationToCommittedRequirement,
	consumeBoundLocalQualification,
} from "../task-work-ledger/local-qualification-authority"
import {
	declareAuthorizedLocalCheck,
	runLocalWorkingCopyQualification,
} from "../task-work-ledger/local-working-copy-qualification"
import { bindObligationVerification } from "../task-work-ledger/obligation-verification-binding"
import {
	runBoundObligationQualification,
	settleObligationFromExecutableEvidence,
} from "../task-work-ledger/obligation-verification-settlement"
import { openTaskWorkLedgerForSession } from "../task-work-ledger/session-binding"
import { disposeTaskWorkLedgerBinding } from "../task-work-ledger/session-host"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const ITEM = "K"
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
			// Already disposed.
		}
	}
	openedSessions.clear()
	while (managers.length > 0) managers.pop()?.dispose()
	while (tempRoots.length > 0) {
		const dir = tempRoots.pop() as string
		try {
			fs.chmodSync(dir, 0o755)
		} catch {
			// Already writable.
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

function makeWorkspace(exitCode: number): string {
	const root = tempDir("dev02-w5-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev02-w5@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV02 W5"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	fs.writeFileSync(path.join(root, "check.js"), `process.exit(${exitCode})\n`)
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

function localCheck() {
	return declareAuthorizedLocalCheck({
		checkId: "dev02-w5-check",
		executable: process.execPath,
		argv: ["check.js"],
		cwdRelative: "",
		executionDeadlineMs: 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["subject.txt"],
	})
}

async function openLedger(sessionId: string, workspace: string, requiresExecutable: boolean) {
	process.env.CLINE_DIR = path.join(tempDir("dev02-w5-cline-"), ".cline")
	const ledger = await openTaskWorkLedgerForSession({
		enabled: true,
		sessionId,
		taskId: sessionId,
		objective: "Carry out the requested engineering task and report what was observed.",
		completionCondition: null,
		sessionsDir: tempDir("dev02-w5-sessions-"),
		workspaceRoots: [workspace],
		...(requiresExecutable ? { qualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED as never } : {}),
		completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
		rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	})
	expect(ledger).not.toBeNull()
	openedSessions.add(sessionId)
	return ledger as NonNullable<typeof ledger>
}

function itemOf(coordinator: { model(): unknown }, itemId = ITEM): Record<string, any> | undefined {
	const model = coordinator.model() as Record<string, unknown>
	const items = Array.isArray(model.items) ? (model.items as Array<Record<string, any>>) : []
	return items.find((candidate) => candidate.itemId === itemId)
}

async function declareAndRequest(coordinator: any, condition: string, executable = true) {
	expect(
		(
			await coordinator.proposeBreakdown("root", [
				{
					itemId: ITEM,
					title: "the obligation under test",
					verificationCondition: condition,
					// DEV-02-C1: an EXECUTABLE obligation carries the executable
					// assurance class, which is what the binding reads. The
					// ORDINARY arm (K1) omits it and keeps the incumbent
					// derivation exactly.
					...(executable ? { assuranceRequirement: "executable_verification" } : {}),
				},
			])
		).kind,
	).toBe("committed")
	expect((await coordinator.requestVerification(ITEM)).kind).toBe("committed")
}

describe("DEV-02 W5 — conservation and continuation", () => {
	test("K1 ORDINARY_TASK: semantic settlement is unchanged", async () => {
		const workspace = makeWorkspace(0)
		const ledger = await openLedger("session-dev02-w5-k1", workspace, false)
		const coordinator = ledger.coordinator
		await declareAndRequest(coordinator, "the requested work is established", false)

		const attested = await coordinator.attestSemanticCompletion({
			itemId: ITEM,
			attestationId: "dev02-w5-k1",
			account: "the requested work was established",
			evidenceRefs: ["subject.txt"],
		} as never)
		expect(attested.kind).toBe("committed")
		// The kernel's own name for a SEMANTIC settlement is `attested`.
		expect(itemOf(coordinator)?.state).toBe("attested")
	})

	test("K2 ARTIFACT_OBLIGATION: exists: verification is unchanged", async () => {
		const workspace = makeWorkspace(0)
		fs.mkdirSync(path.join(workspace, "reports"), { recursive: true })
		fs.writeFileSync(path.join(workspace, "reports", "k2.txt"), "evidence\n")
		const ledger = await openLedger("session-dev02-w5-k2", workspace, false)
		const coordinator = ledger.coordinator
		// `verifyItem` opens the verification request itself, so the item is
		// declared WITHOUT a prior request (pre-requesting makes it refuse).
		expect(
			(
				await coordinator.proposeBreakdown("root", [
					{ itemId: ITEM, title: "the obligation under test", verificationCondition: "exists:reports/k2.txt" },
				])
			).kind,
		).toBe("committed")

		expect((await coordinator.verifyItem(ITEM)).kind).toBe("committed")
		expect(itemOf(coordinator)?.state).toBe("verified")
	})

	test("K3 TASK_LEVEL_CONSERVED: the incumbent task-level qualification still accepts a genuine pass", async () => {
		const workspace = makeWorkspace(0)
		const sessionId = "session-dev02-w5-k3"
		const ledger = await openLedger(sessionId, workspace, true)
		const coordinator = ledger.coordinator
		const check = localCheck()

		const bound = bindLocalQualificationToCommittedRequirement({
			coordinator,
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
			check,
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		})
		expect(bound.kind).toBe("bound")
		if (bound.kind !== "bound") return

		const receipt = await runLocalWorkingCopyQualification({
			manager: manager(),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
			check,
		})
		expect(receipt.outcome).toBe("pass")
		expect(await consumeBoundLocalQualification({ coordinator, binding: bound.binding, receipt })).toMatchObject({
			kind: "accepted",
		})
	})

	test("K4 FAILED_THEN_REPAIR: a genuine FAIL stays repairable and the repair settles", async () => {
		const workspace = makeWorkspace(1)
		const sessionId = "session-dev02-w5-k4"
		const ledger = await openLedger(sessionId, workspace, true)
		const coordinator = ledger.coordinator
		await declareAndRequest(coordinator, CONDITION)

		const bind = () => {
			const bound = bindObligationVerification({
				coordinator,
				taskId: sessionId,
				sessionId,
				itemId: ITEM,
				workspaceRoot: workspace,
				check: localCheck(),
				requiredAssurance: "LOCAL_ENGINEERING_CHECK",
			})
			expect(bound.kind).toBe("bound")
			if (bound.kind !== "bound") throw new Error("fixture requires a bound obligation")
			return bound.binding
		}

		// (1) THE GENUINE FAILURE.
		const firstBinding = bind()
		const failed = await runBoundObligationQualification({
			binding: firstBinding,
			manager: manager(),
			workspaceRoot: workspace,
		})
		expect(failed.outcome).not.toBe("pass")
		expect(
			await settleObligationFromExecutableEvidence({
				coordinator,
				binding: firstBinding,
				receipt: failed,
				workspaceRoot: workspace,
			}),
		).toMatchObject({ kind: "refused", reason: "outcome_not_pass" })
		expect(itemOf(coordinator)?.state).not.toBe("verified")

		// (2) THE AUTHORIZED REPAIR — a committed source change, not a claim.
		fs.writeFileSync(path.join(workspace, "check.js"), "process.exit(0)\n")
		gitIn(workspace, ["add", "check.js"])
		gitIn(workspace, ["commit", "-qm", "correct the implementation the authorized check rejected"])

		// (3) THE REPAIR IS QUALIFIED BY A FRESH BINDING ON THE ADVANCED SUBJECT,
		// still bound to the SAME outstanding request identity.
		const repairedBinding = bind()
		expect(repairedBinding.requestRevision).toBe(firstBinding.requestRevision)
		expect(repairedBinding.subjectDigest).not.toBe(firstBinding.subjectDigest)
		const passed = await runBoundObligationQualification({
			binding: repairedBinding,
			manager: manager(),
			workspaceRoot: workspace,
		})
		expect(passed.outcome).toBe("pass")
		expect(
			await settleObligationFromExecutableEvidence({
				coordinator,
				binding: repairedBinding,
				receipt: passed,
				workspaceRoot: workspace,
			}),
		).toMatchObject({ kind: "settled" })
		expect(itemOf(coordinator)?.state).toBe("verified")
	})

	test("K5 DUPLICATE_TERMINAL: a repeated terminal delivery causes no progression", async () => {
		const workspace = makeWorkspace(0)
		const sessionId = "session-dev02-w5-k5"
		const ledger = await openLedger(sessionId, workspace, true)
		const coordinator = ledger.coordinator
		await declareAndRequest(coordinator, CONDITION)

		const bound = bindObligationVerification({
			coordinator,
			taskId: sessionId,
			sessionId,
			itemId: ITEM,
			workspaceRoot: workspace,
			check: localCheck(),
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		})
		expect(bound.kind).toBe("bound")
		if (bound.kind !== "bound") return

		const receipt = await runBoundObligationQualification({
			binding: bound.binding,
			manager: manager(),
			workspaceRoot: workspace,
		})
		const settle = () =>
			settleObligationFromExecutableEvidence({
				coordinator,
				binding: bound.binding,
				receipt,
				workspaceRoot: workspace,
			})

		expect((await settle()).kind).toBe("settled")
		const afterFirst = JSON.stringify(coordinator.model())
		expect(await settle()).toMatchObject({ kind: "refused", reason: "already_settled" })
		const receiptsAfterSecond = (itemOf(coordinator)?.receipts ?? []).length

		// NO PROGRESSION: the second delivery changed no ledger state at all.
		expect(JSON.stringify(coordinator.model())).toBe(afterFirst)
		expect(receiptsAfterSecond).toBe((itemOf(coordinator)?.receipts ?? []).length)
		expect(itemOf(coordinator)?.state).toBe("verified")
	})
})
