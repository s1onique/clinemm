/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04-C1 (DEV-04-C1, W3) — THE
 * ACTIVE-DEPENDENT ADMISSION TRAJECTORY.
 *
 * W0 (R4) established by execution that an ACTIVE dependent was admitted for
 * ordinary work after the executable prerequisite it rests on had settled on a
 * subject that no longer exists: the admission boundary tested only
 * `allocation_present`, and the reconciliation that withdraws stale authority
 * happens at the NEXT progression boundary.
 *
 * This witness drives the SAME production seam and the REAL admission function
 * (`decideWorkPlaneAdmission`) through the full lawful trajectory:
 *
 *   prerequisite settled by a genuine PASS
 *     -> dependent selected and ACTIVE
 *        -> subject advances
 *           -> ordinary work REFUSED, naming the stale prerequisite
 *              -> control plane still admitted (requalification)
 *                 -> fresh authorized PASS
 *                    -> ordinary work ADMITTED again
 *
 * A second arm establishes the REPAIR WINDOW: a genuine executed FAIL leaves the
 * prerequisite unverified (not stale), so the dependent's repair work stays
 * admitted while the kernel already refuses to release it.
 *
 * WHAT IS REAL: the production attach seam, the registered binding, the compiled
 * Elm kernel, `decideWorkPlaneAdmission`, the incumbent `CommandJobManager`
 * (real child processes) and a real git working copy.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { decideWorkPlaneAdmission, TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX } from "../task-work-ledger/before-tool-admission"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const SAVED_SWITCH = process.env[LEDGER_SWITCH]
const SAVED_SANDBOX = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
const SAVED_CLINE_DIR = process.env.CLINE_DIR
const SAVED_QUALIFICATION = process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION
const SAVED_ADMISSION = process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION

const OBLIGATION = "implement-sum"
const DEPENDENT = "release"
const CONDITION = "the authorized behavioural oracle passes on the committed implementation"

const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const attached = new Set<string>()

beforeEach(() => {
	process.env[LEDGER_SWITCH] = "1"
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION = "1"
	delete process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION
})

afterEach(() => {
	for (const sessionId of attached) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that already failed closed must not mask the assertion.
		}
	}
	attached.clear()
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
	for (const [key, value] of [
		[LEDGER_SWITCH, SAVED_SWITCH],
		["CLINEMM_EXPERIMENTAL_SANDBOX", SAVED_SANDBOX],
		["CLINE_DIR", SAVED_CLINE_DIR],
		["CLINEMM_TWL_EXECUTABLE_QUALIFICATION", SAVED_QUALIFICATION],
		["CLINEMM_TWL_WORK_PLANE_ADMISSION", SAVED_ADMISSION],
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

const ORACLE_SOURCE = `const { total } = require("./impl.js")
const observed = total([1, 2, 3])
if (observed !== 6) {
\tconsole.error("expected 6, observed " + observed)
\tprocess.exit(1)
}
process.exit(0)
`
const REPAIRED = "exports.total = (values) => values.reduce((a, b) => a + b, 0)\n"
/** A subject advance that keeps the oracle satisfied. */
const REPAIRED_AND_EXTENDED = "exports.total = (values) => values.reduce((a, b) => a + b, 0)\nexports.version = 2\n"
/** A subject advance that BREAKS the oracle. */
const BROKEN = "exports.total = (values) => values.reduce((a, b) => a + b, 0) - 1\n"

function makeWorkspace(implementation: string): string {
	const root = tempDir("dev04c1-w3-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev04c1-w3@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV04C1 W3"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	fs.writeFileSync(path.join(root, "oracle.js"), ORACLE_SOURCE)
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

async function attachAuthorized(sessionId: string, workspace: string): Promise<string> {
	process.env.CLINE_DIR = path.join(tempDir("dev04c1-w3-cline-"), ".cline")
	const bound = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "Repair the implementation until the authorized oracle passes.",
		mode: "act",
		sessionsDir: tempDir("dev04c1-w3-sessions-"),
		workspaceRoots: [workspace],
		qualificationExecutor: manager(),
		taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		executableObligation: {
			itemId: OBLIGATION,
			title: "The implementation satisfies the authorized oracle",
			verificationCondition: CONDITION,
			executable: process.execPath,
			argv: ["oracle.js"],
			executionDeadlineMs: 30_000,
			relevantPaths: ["oracle.js", "impl.js"],
			oracleRelativePath: "oracle.js",
		},
	})
	expect(bound).not.toBeNull()
	attached.add(sessionId)
	return sessionId
}

function bindingFor(sessionId: string) {
	const binding = getTaskWorkLedgerBinding(sessionId)
	expect(binding).toBeDefined()
	return binding as NonNullable<ReturnType<typeof getTaskWorkLedgerBinding>>
}

function committedItem(sessionId: string, itemId: string): Record<string, unknown> | undefined {
	const model = bindingFor(sessionId).coordinator.model() as unknown as Record<string, unknown>
	const items = Array.isArray(model.items) ? (model.items as Array<Record<string, unknown>>) : []
	return items.find((candidate) => candidate.itemId === itemId)
}

async function call(sessionId: string, input: Record<string, unknown>): Promise<Record<string, unknown>> {
	const tool = buildTaskWorkLedgerTool(bindingFor(sessionId), () => true)
	const raw = await tool.execute(input, {} as never)
	return Array.isArray(raw) ? (raw[0] as Record<string, unknown>) : (raw as Record<string, unknown>)
}

async function requestVerification(sessionId: string): Promise<Record<string, unknown>> {
	return call(sessionId, {
		operation: "request_verification",
		expectedRevision: bindingFor(sessionId).coordinator.engineeringRevisionValue(),
		itemId: OBLIGATION,
	})
}

async function commitDependent(sessionId: string): Promise<void> {
	const proposed = await bindingFor(sessionId).coordinator.proposeBreakdown("root", [
		{
			itemId: DEPENDENT,
			title: "The dependent work rests on the implementation",
			dependencies: [OBLIGATION],
			verificationCondition: "the dependent work rests on the implementation",
		},
	])
	expect(proposed.kind).toBe("committed")
}

function commitSubject(workspace: string, implementation: string, message: string): void {
	fs.writeFileSync(path.join(workspace, "impl.js"), implementation)
	gitIn(workspace, ["add", "impl.js"])
	gitIn(workspace, ["commit", "-qm", message])
	expect(gitIn(workspace, ["status", "--porcelain"])).toBe("")
}

describe("DEV-04-C1 W3 — active-dependent admission and lawful recovery", () => {
	test("TRAJECTORY: a stale prerequisite refuses ordinary work and requalification restores it", async () => {
		const workspace = makeWorkspace(REPAIRED)
		const sessionId = await attachAuthorized("dev04c1-w3-a", workspace)
		await commitDependent(sessionId)
		expect((await bindingFor(sessionId).coordinator.selectItem(OBLIGATION)).kind).toBe("committed")
		const settled = await requestVerification(sessionId)
		expect(settled.ok).toBe(true)
		expect(committedItem(sessionId, OBLIGATION)?.state).toBe("verified")

		// The dependent takes the quantum: ACTIVE, with a CURRENT prerequisite.
		expect((await bindingFor(sessionId).coordinator.selectItem(DEPENDENT)).kind).toBe("committed")
		expect(bindingFor(sessionId).coordinator.model().activeItemId).toBe(DEPENDENT)
		expect(decideWorkPlaneAdmission({ sessionId, toolName: "browser_action" })).toEqual({
			admit: true,
			reason: "allocation_present",
		})

		// The prerequisite's subject advances: its evidence is no longer current.
		commitSubject(workspace, REPAIRED_AND_EXTENDED, "impl: advance the subject")

		// DESIRED: dependent ordinary work is REFUSED, naming the stale prerequisite.
		const denied = decideWorkPlaneAdmission({ sessionId, toolName: "browser_action" })
		expect(denied.admit).toBe(false)
		if (denied.admit) throw new Error("unreachable: the stale prerequisite must refuse ordinary work")
		expect(denied.reason).toContain(TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX)
		expect(denied.reason).toContain(OBLIGATION)

		// THE BOUNDED REPAIR FAMILY and the CONTROL PLANE stay reachable, so the
		// actual tools that can fix and requalify the subject are available.
		const repair = decideWorkPlaneAdmission({ sessionId, toolName: "read_files" })
		expect(repair.admit).toBe(true)
		expect(repair.admit ? repair.reason : "").toBe(`stale_prerequisite_repair:${OBLIGATION}`)
		expect(decideWorkPlaneAdmission({ sessionId, toolName: "task_work_ledger" }).admit).toBe(true)

		// The progression boundary withdraws the stale authority through the
		// kernel's own transition. The kernel CONSERVES the settled state and its
		// receipts and marks only the applicability — and admission must read that
		// mark, so the dependent is still refused.
		await bindingFor(sessionId).coordinator.evaluateCompletion()
		const withdrawn = committedItem(sessionId, OBLIGATION)
		expect(withdrawn?.state).toBe("verified")
		expect(String(withdrawn?.qualificationApplicability)).toContain("not_applicable:")
		expect(decideWorkPlaneAdmission({ sessionId, toolName: "browser_action" }).admit).toBe(false)

		// A fresh authorized PASS on the advanced subject re-establishes it
		// (the kernel explicitly admits requalification of a not-applicable settlement).
		const requalified = await requestVerification(sessionId)
		expect(requalified.ok).toBe(true)
		expect(committedItem(sessionId, OBLIGATION)?.state).toBe("verified")
		expect(decideWorkPlaneAdmission({ sessionId, toolName: "browser_action" }).admit).toBe(true)
	})

	test("REPAIR WINDOW: a genuine executed FAIL keeps the repair family admitted and ordinary work refused", async () => {
		const workspace = makeWorkspace(REPAIRED)
		const sessionId = await attachAuthorized("dev04c1-w3-b", workspace)
		await commitDependent(sessionId)
		expect((await bindingFor(sessionId).coordinator.selectItem(OBLIGATION)).kind).toBe("committed")
		expect((await requestVerification(sessionId)).ok).toBe(true)
		expect((await bindingFor(sessionId).coordinator.selectItem(DEPENDENT)).kind).toBe("committed")

		// The subject advances into a FAILING state; the stale authority is
		// withdrawn at the progression boundary and the check genuinely FAILS.
		commitSubject(workspace, BROKEN, "impl: regress the implementation")
		await bindingFor(sessionId).coordinator.evaluateCompletion()
		const failed = await requestVerification(sessionId)
		// A genuine executed FAIL is RECORDED truthfully (`unverified`); the call
		// itself succeeds because the observation was committed.
		expect((failed.verification as Record<string, unknown> | undefined)?.verdict).toBe("unverified")
		expect(committedItem(sessionId, OBLIGATION)?.state).not.toBe("verified")

		// A FAIL grants no authority. The repair FAMILY is admitted (it can fix
		// the subject), and the dependent gains NO completion credit: it stays
		// open while its prerequisite remains unresolved.
		expect(decideWorkPlaneAdmission({ sessionId, toolName: "read_files" }).admit).toBe(true)
		await bindingFor(sessionId).coordinator.evaluateCompletion()
		expect(committedItem(sessionId, OBLIGATION)?.state).not.toBe("verified")
		expect(committedItem(sessionId, DEPENDENT)?.state).not.toBe("verified")
		expect(committedItem(sessionId, DEPENDENT)?.state).not.toBe("attested")

		// Lawful repair: an implementation-only fix, committed, then requalified.
		commitSubject(workspace, REPAIRED, "impl: repair the implementation")
		const repaired = await requestVerification(sessionId)
		expect(repaired.ok).toBe(true)
		expect(committedItem(sessionId, OBLIGATION)?.state).toBe("verified")
		expect(decideWorkPlaneAdmission({ sessionId, toolName: "browser_action" }).admit).toBe(true)
	})
})
