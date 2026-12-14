/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02 (DEV-02, W2) — THE
 * HOST-OWNED OBLIGATION VERIFICATION BINDING.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. Every control below uses a REAL git
 * fixture working copy, a REAL session ledger (real Elm kernel) and the real
 * host binding seam. No coordinator, kernel or subject double is used.
 *
 * The property under test is the authority boundary established BEFORE
 * execution:
 *
 *   B01 BOUND              committed obligation + outstanding request + authorized check -> bound
 *   B02 NO_REQUEST         no outstanding request                                -> refused
 *   B03 LOOKALIKE_CHECK    model-shaped check without host capability            -> refused
 *   B04 FOREIGN_LEDGER     binding names another task                            -> refused
 *   B05 WEAK_ASSURANCE     local evidence demanded as isolated                   -> refused
 *   B06 UNSUPPORTED_SUBJECT a symlinked relevant input                           -> refused
 *   B07 NO_FORGERY         a look-alike binding object carries NO host authority
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import {
	TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
	TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
} from "../task-work-ledger/contracts"
import { declareAuthorizedLocalCheck, observeLocalSourceSubject } from "../task-work-ledger/local-working-copy-qualification"
import {
	bindObligationVerification,
	hasObligationVerificationBindingCapability,
	resolveObligationBoundCheck,
	type TWLObligationVerificationBinding,
} from "../task-work-ledger/obligation-verification-binding"
import { openTaskWorkLedgerForSession } from "../task-work-ledger/session-binding"
import { disposeTaskWorkLedgerBinding } from "../task-work-ledger/session-host"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const ITEM = "W-A"
const CONDITION = "the authorized executable predicate passes on the committed source subject"

const tempRoots: string[] = []
const openedSessions = new Set<string>()
const savedSwitch = process.env[LEDGER_SWITCH]
const savedClineDir = process.env.CLINE_DIR

beforeEach(() => {
	process.env[LEDGER_SWITCH] = "1"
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

function makeWorkspace(): string {
	const root = tempDir("dev02-w2-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev02-w2@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV02 W2"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	fs.writeFileSync(path.join(root, "check.js"), "process.exit(0)\n")
	fs.writeFileSync(path.join(root, "subject.txt"), "subject\n")
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture subject"])
	return root
}

function localCheck() {
	return declareAuthorizedLocalCheck({
		checkId: "dev02-w2-check",
		executable: process.execPath,
		argv: ["check.js"],
		cwdRelative: "",
		executionDeadlineMs: 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["subject.txt"],
	})
}

async function openLedger(sessionId: string, workspace: string) {
	process.env.CLINE_DIR = path.join(tempDir("dev02-w2-cline-"), ".cline")
	const ledger = await openTaskWorkLedgerForSession({
		enabled: true,
		sessionId,
		taskId: sessionId,
		objective: "Carry out the requested engineering task and report what was observed.",
		completionCondition: null,
		sessionsDir: tempDir("dev02-w2-sessions-"),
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

async function declareObligation(
	coordinator: { proposeBreakdown(parent: string, items: unknown[]): Promise<{ kind: string }> },
	itemId = ITEM,
): Promise<void> {
	expect(
		(
			await coordinator.proposeBreakdown("root", [
				{
					itemId,
					title: "the executable predicate is independently verified",
					verificationCondition: CONDITION,
					// DEV-02-C1: the COMMITTED obligation now carries the executable
					// assurance class, which is what the binding reads.
					assuranceRequirement: "executable_verification",
				},
			])
		).kind,
	).toBe("committed")
}

describe("DEV-02 W2 — host-owned obligation verification binding", () => {
	test("B01 BOUND: a committed obligation with an outstanding request binds the authorized check", async () => {
		const workspace = makeWorkspace()
		const sessionId = "session-dev02-w2-b01"
		const ledger = await openLedger(sessionId, workspace)
		const coordinator = ledger.coordinator
		await declareObligation(coordinator)

		// The HOST commits the verification request BEFORE any execution.
		expect((await coordinator.requestVerification(ITEM)).kind).toBe("committed")
		const committed = committedItem(coordinator, ITEM)
		expect(typeof committed?.pendingRequestRevision).toBe("number")
		expect(typeof committed?.conditionId).toBe("string")
		expect(committed?.conditionId).not.toBe("")

		const check = localCheck()
		const outcome = bindObligationVerification({
			coordinator,
			taskId: sessionId,
			sessionId,
			itemId: ITEM,
			workspaceRoot: workspace,
			check,
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		})
		expect(outcome.kind).toBe("bound")
		if (outcome.kind !== "bound") return

		// EVERY identity comes from the COMMITTED model, not from the caller.
		expect(outcome.binding.itemId).toBe(ITEM)
		expect(outcome.binding.conditionId).toBe(committed?.conditionId)
		expect(outcome.binding.requestRevision).toBe(committed?.pendingRequestRevision)
		expect(outcome.binding.sessionId).toBe(sessionId)
		expect(outcome.binding.predicateId).toBe(check.checkId)
		expect(outcome.binding.predicateDefinitionDigest).toBe(check.definitionDigest)

		// The SUBJECT identity is the observed source, established BEFORE execution.
		const observed = observeLocalSourceSubject(workspace, check.relevantPaths)
		expect(outcome.binding.subjectDigest).toBe(observed?.subjectDigest)

		// Host capability is object identity, not shape.
		expect(hasObligationVerificationBindingCapability(outcome.binding)).toBe(true)
		expect(resolveObligationBoundCheck(outcome.binding)?.checkId).toBe(check.checkId)
	})

	test("B02 NO_REQUEST: an obligation without an outstanding request cannot bind", async () => {
		const workspace = makeWorkspace()
		const sessionId = "session-dev02-w2-b02"
		const ledger = await openLedger(sessionId, workspace)
		await declareObligation(ledger.coordinator)

		const outcome = bindObligationVerification({
			coordinator: ledger.coordinator,
			taskId: sessionId,
			sessionId,
			itemId: ITEM,
			workspaceRoot: workspace,
			check: localCheck(),
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		})
		expect(outcome).toMatchObject({ kind: "refused", reason: "no_outstanding_request" })
	})

	test("B03 LOOKALIKE_CHECK: a model-shaped check carries no authority", async () => {
		const workspace = makeWorkspace()
		const sessionId = "session-dev02-w2-b03"
		const ledger = await openLedger(sessionId, workspace)
		await declareObligation(ledger.coordinator)
		expect((await ledger.coordinator.requestVerification(ITEM)).kind).toBe("committed")

		// A look-alike that copies every byte of the authorized definition.
		const lookalike = { ...localCheck() }
		const outcome = bindObligationVerification({
			coordinator: ledger.coordinator,
			taskId: sessionId,
			sessionId,
			itemId: ITEM,
			workspaceRoot: workspace,
			check: lookalike,
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		})
		expect(outcome).toMatchObject({ kind: "refused", reason: "check_not_authorized" })
	})

	test("B04 FOREIGN_LEDGER: a binding naming another task is refused", async () => {
		const workspace = makeWorkspace()
		const sessionId = "session-dev02-w2-b04"
		const ledger = await openLedger(sessionId, workspace)
		await declareObligation(ledger.coordinator)
		expect((await ledger.coordinator.requestVerification(ITEM)).kind).toBe("committed")

		const outcome = bindObligationVerification({
			coordinator: ledger.coordinator,
			taskId: "some-other-task",
			sessionId,
			itemId: ITEM,
			workspaceRoot: workspace,
			check: localCheck(),
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		})
		expect(outcome).toMatchObject({ kind: "refused", reason: "task_mismatch" })
	})

	test("B05 WEAK_ASSURANCE: local evidence cannot bind an isolated requirement", async () => {
		const workspace = makeWorkspace()
		const sessionId = "session-dev02-w2-b05"
		const ledger = await openLedger(sessionId, workspace)
		await declareObligation(ledger.coordinator)
		expect((await ledger.coordinator.requestVerification(ITEM)).kind).toBe("committed")

		const outcome = bindObligationVerification({
			coordinator: ledger.coordinator,
			taskId: sessionId,
			sessionId,
			itemId: ITEM,
			workspaceRoot: workspace,
			check: localCheck(),
			requiredAssurance: "ISOLATED_COMMITTED_SUBJECT",
		})
		expect(outcome).toMatchObject({ kind: "refused", reason: "assurance_mismatch" })
	})

	test("B06 UNSUPPORTED_SUBJECT: a symlinked relevant input is refused, not assumed", async () => {
		const workspace = makeWorkspace()
		const sessionId = "session-dev02-w2-b06"
		const ledger = await openLedger(sessionId, workspace)
		await declareObligation(ledger.coordinator)
		expect((await ledger.coordinator.requestVerification(ITEM)).kind).toBe("committed")

		const target = tempDir("dev02-w2-target-")
		fs.writeFileSync(path.join(target, "input.txt"), "a\n")
		fs.symlinkSync(path.join(target, "input.txt"), path.join(workspace, "link.txt"))
		const check = declareAuthorizedLocalCheck({
			checkId: "dev02-w2-check-link",
			executable: process.execPath,
			argv: ["check.js"],
			cwdRelative: "",
			executionDeadlineMs: 30_000,
			successCriterion: "exit_status_zero",
			relevantPaths: ["link.txt"],
		})
		const outcome = bindObligationVerification({
			coordinator: ledger.coordinator,
			taskId: sessionId,
			sessionId,
			itemId: ITEM,
			workspaceRoot: workspace,
			check,
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		})
		expect(outcome).toMatchObject({ kind: "refused", reason: "subject_unsupported" })
	})

	test("B07 NO_FORGERY: a look-alike binding object carries no host authority", async () => {
		const workspace = makeWorkspace()
		const sessionId = "session-dev02-w2-b07"
		const ledger = await openLedger(sessionId, workspace)
		await declareObligation(ledger.coordinator)
		expect((await ledger.coordinator.requestVerification(ITEM)).kind).toBe("committed")

		const check = localCheck()
		const bound = bindObligationVerification({
			coordinator: ledger.coordinator,
			taskId: sessionId,
			sessionId,
			itemId: ITEM,
			workspaceRoot: workspace,
			check,
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		})
		expect(bound.kind).toBe("bound")
		if (bound.kind !== "bound") return

		const forged = { ...bound.binding } as TWLObligationVerificationBinding
		expect(hasObligationVerificationBindingCapability(forged)).toBe(false)
		expect(resolveObligationBoundCheck(forged)).toBeNull()
	})
})
