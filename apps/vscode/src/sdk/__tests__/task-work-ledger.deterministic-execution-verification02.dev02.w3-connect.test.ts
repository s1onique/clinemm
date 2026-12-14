/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02 (DEV-02, W3) — THE
 * COMPOSITION: authorized execution -> bound receipt -> incumbent settlement.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. Real git fixtures, a real
 * `CommandJobManager`, real child processes, the real producer, the real W2
 * binding, the real W3 settlement seam and the real Elm kernel behind the
 * coordinator. No component is doubled.
 *
 *   C01 SETTLED           genuine PASS -> obligation verified, dependent eligible
 *   C02 FAIL              genuine FAIL -> no settlement
 *   C03 FABRICATED        a look-alike receipt -> refused
 *   C04 DUPLICATE         the same receipt delivered twice -> ONE settlement
 *   C05 SUBJECT_MOVED     source changes before consumption -> refused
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
const ITEM = "W-A"
const DEPENDENT = "W-B"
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

function makeWorkspace(exitCode: number): string {
	const root = tempDir("dev02-w3-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev02-w3@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV02 W3"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	fs.writeFileSync(
		path.join(root, "check.js"),
		'require("node:fs").appendFileSync("executions.log", "ran\\n")\nprocess.exit(' + exitCode + ")\n",
	)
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
		checkId: "dev02-w3-check",
		executable: process.execPath,
		argv: ["check.js"],
		cwdRelative: "",
		executionDeadlineMs: 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["subject.txt"],
	})
}

async function openLedger(sessionId: string, workspace: string) {
	process.env.CLINE_DIR = path.join(tempDir("dev02-w3-cline-"), ".cline")
	const ledger = await openTaskWorkLedgerForSession({
		enabled: true,
		sessionId,
		taskId: sessionId,
		objective: "Carry out the requested engineering task and report what was observed.",
		completionCondition: null,
		sessionsDir: tempDir("dev02-w3-sessions-"),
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

/**
 * Drive the WHOLE composition: declare the obligations, commit the request,
 * bind BEFORE execution, run the authorized check for real, and return the
 * bound identity plus the receipt the producer minted.
 */
async function prepare(exitCode: number, sessionId: string) {
	const workspace = makeWorkspace(exitCode)
	const ledger = await openLedger(sessionId, workspace)
	const coordinator = ledger.coordinator
	expect(
		(
			await coordinator.proposeBreakdown("root", [
				{
					itemId: ITEM,
					title: "the executable predicate is independently verified",
					verificationCondition: CONDITION,
					// DEV-02-C1: the committed obligation carries the executable
					// assurance class, which is what the binding reads.
					assuranceRequirement: "executable_verification",
				},
				{
					itemId: DEPENDENT,
					title: "the dependent obligation rests on W-A",
					dependencies: [ITEM],
					verificationCondition: "the dependent obligation rests on W-A",
				},
			])
		).kind,
	).toBe("committed")
	expect((await coordinator.requestVerification(ITEM)).kind).toBe("committed")

	const check = localCheck()
	const bound = bindObligationVerification({
		coordinator,
		taskId: sessionId,
		sessionId,
		itemId: ITEM,
		workspaceRoot: workspace,
		check,
		requiredAssurance: "LOCAL_ENGINEERING_CHECK",
	})
	expect(bound.kind).toBe("bound")
	if (bound.kind !== "bound") throw new Error("fixture requires a bound obligation")

	const receipt = await runBoundObligationQualification({
		binding: bound.binding,
		manager: manager(),
		workspaceRoot: workspace,
	})
	return { workspace, ledger, coordinator, check, binding: bound.binding, receipt }
}

describe("DEV-02 W3 — executable evidence settles the incumbent obligation", () => {
	test("C01 SETTLED: a genuine PASS settles the obligation and releases the dependent", async () => {
		const fixture = await prepare(0, "session-dev02-w3-c01")
		expect(fixture.receipt.outcome).toBe("pass")
		expect(fixture.receipt.commandJobId).not.toBeNull()

		const outcome = await settleObligationFromExecutableEvidence({
			coordinator: fixture.coordinator,
			binding: fixture.binding,
			receipt: fixture.receipt,
			workspaceRoot: fixture.workspace,
		})
		expect(outcome.kind).toBe("settled")

		// THE KERNEL SETTLED IT, bound to the committed condition and request.
		const settled = committedItem(fixture.coordinator, ITEM)
		expect(settled?.state).toBe("verified")
		const verified = (settled?.receipts ?? []).filter(
			(candidate: Record<string, unknown>) => candidate.verdict === "verified",
		)
		expect(verified).toHaveLength(1)
		expect(verified[0].conditionId).toBe(fixture.binding.conditionId)
		expect(verified[0].requestRevision).toBe(fixture.binding.requestRevision)

		// THE DEPENDENT OBLIGATION BECOMES ELIGIBLE through incumbent scheduling.
		expect((await fixture.coordinator.selectItem(DEPENDENT)).kind).toBe("committed")
	})

	test("C02 FAIL: a genuine FAIL leaves the obligation unsettled", async () => {
		const fixture = await prepare(1, "session-dev02-w3-c02")
		expect(fixture.receipt.outcome).not.toBe("pass")

		const outcome = await settleObligationFromExecutableEvidence({
			coordinator: fixture.coordinator,
			binding: fixture.binding,
			receipt: fixture.receipt,
			workspaceRoot: fixture.workspace,
		})
		expect(outcome).toMatchObject({ kind: "refused", reason: "outcome_not_pass" })
		expect(committedItem(fixture.coordinator, ITEM)?.state).not.toBe("verified")
		expect((await fixture.coordinator.selectItem(DEPENDENT)).kind).toBe("refused")
	})

	test("C03 FABRICATED: a look-alike receipt cannot settle anything", async () => {
		const fixture = await prepare(0, "session-dev02-w3-c03")
		// A byte-identical COPY of a genuine receipt: it carries no producer capability.
		const fabricated = { ...fixture.receipt }

		const outcome = await settleObligationFromExecutableEvidence({
			coordinator: fixture.coordinator,
			binding: fixture.binding,
			receipt: fabricated,
			workspaceRoot: fixture.workspace,
		})
		expect(outcome).toMatchObject({ kind: "refused", reason: "receipt_unverified" })
		expect(committedItem(fixture.coordinator, ITEM)?.state).not.toBe("verified")
	})

	test("C04 DUPLICATE: delivering the same receipt twice produces ONE settlement", async () => {
		const fixture = await prepare(0, "session-dev02-w3-c04")
		const settle = () =>
			settleObligationFromExecutableEvidence({
				coordinator: fixture.coordinator,
				binding: fixture.binding,
				receipt: fixture.receipt,
				workspaceRoot: fixture.workspace,
			})

		expect((await settle()).kind).toBe("settled")
		// A DELAYED duplicate of the SAME genuine receipt must have no second effect.
		expect(await settle()).toMatchObject({ kind: "refused", reason: "already_settled" })

		const settled = committedItem(fixture.coordinator, ITEM)
		expect(settled?.state).toBe("verified")
		const verified = (settled?.receipts ?? []).filter(
			(candidate: Record<string, unknown>) => candidate.verdict === "verified",
		)
		expect(verified).toHaveLength(1)
	})

	test("C05 SUBJECT_MOVED: source mutation before consumption is refused", async () => {
		const fixture = await prepare(0, "session-dev02-w3-c05")
		expect(fixture.receipt.outcome).toBe("pass")

		// THE SUBJECT ADVANCES after the pass and before the settlement.
		fs.writeFileSync(path.join(fixture.workspace, "subject.txt"), "mutated\n")
		gitIn(fixture.workspace, ["add", "subject.txt"])
		gitIn(fixture.workspace, ["commit", "-qm", "advance the subject after the pass"])

		const outcome = await settleObligationFromExecutableEvidence({
			coordinator: fixture.coordinator,
			binding: fixture.binding,
			receipt: fixture.receipt,
			workspaceRoot: fixture.workspace,
		})
		expect(outcome).toMatchObject({ kind: "refused", reason: "subject_mismatch" })
		expect(committedItem(fixture.coordinator, ITEM)?.state).not.toBe("verified")
	})
})
