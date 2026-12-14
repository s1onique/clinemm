/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04-C1 (DEV-04-C1, W4) —
 * AUTHORITY CONTINUITY WITNESSES.
 *
 * REACHABLE THROUGH PRODUCTION SEAMS:
 *
 *   RECEIPT IDENTITY   the applied settlement record names an ACTUAL committed
 *                      successful receipt of that obligation (not merely a
 *                      non-empty string);
 *   RESTORATION        a re-attached session that no longer carries the
 *                      provisioned authority conserves the historical
 *                      settlement but cannot release the dependent: current
 *                      authority is process-local and requalification is
 *                      required;
 *   WITHDRAWAL         a withdrawn settlement contributes no completion credit:
 *                      the dependent stays open and the task does not complete.
 *
 * NOT REACHABLE through production seams in this slice (recorded honestly, not
 * claimed): injecting a FOREIGN/MISSING applied receipt and a REFUSED
 * revocation requires mutating process-internal records that are module-private
 * by design, so those negatives are CAPTURE_INSUFFICIENT here.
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
import { readAppliedEvidenceSubject } from "../task-work-ledger/obligation-verification-settlement"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const ADMISSION_SWITCH = "CLINEMM_TWL_WORK_PLANE_ADMISSION"
const SAVED_SWITCH = process.env[LEDGER_SWITCH]
const SAVED_SANDBOX = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
const SAVED_CLINE_DIR = process.env.CLINE_DIR
const SAVED_ADMISSION = process.env[ADMISSION_SWITCH]
const SAVED_QUALIFICATION = process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION

const OBLIGATION = "implement-sum"
const DEPENDENT = "release"
const CONDITION = "the authorized behavioural oracle passes on the committed implementation"

const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const attached = new Set<string>()

beforeEach(() => {
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	// DEV-04-C1-A1 (W0): THE ADMISSION CONFIGURATION IS EXPLICIT, NOT INHERITED.
	// This suite exercises `decideWorkPlaneAdmission`, and the enforcement is
	// DISABLED BY DEFAULT (`policy_disabled`). A witness that inherited the
	// ambient value therefore proved nothing about the admission decision it
	// asserts: run with the switch absent, `UNWITHDRAWN STALE` observed
	// `admit: true` because the policy was off, not because a stale
	// prerequisite was admitted. W3 already enables it explicitly; W4 now does
	// the same, so both witnesses execute under EQUIVALENT admission
	// configurations and the production decision itself is what is measured.
	process.env[ADMISSION_SWITCH] = "1"
	// The executable-qualification switch is likewise pinned ABSENT so neither
	// suite can be steered by the developer's ambient shell.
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
		[ADMISSION_SWITCH, SAVED_ADMISSION],
		["CLINEMM_TWL_EXECUTABLE_QUALIFICATION", SAVED_QUALIFICATION],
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
const REPAIRED_AND_EXTENDED = "exports.total = (values) => values.reduce((a, b) => a + b, 0)\nexports.version = 2\n"

function makeWorkspace(): string {
	const root = tempDir("dev04c1-w4-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev04c1-w4@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV04C1 W4"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	fs.writeFileSync(path.join(root, "oracle.js"), ORACLE_SOURCE)
	fs.writeFileSync(path.join(root, "impl.js"), REPAIRED)
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture: authorized oracle + implementation"])
	return root
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

interface AttachInput {
	readonly sessionId: string
	readonly workspace: string
	readonly authorized: boolean
	readonly sessionsDir?: string
}

async function attach(input: AttachInput): Promise<string> {
	process.env.CLINE_DIR = path.join(tempDir("dev04c1-w4-cline-"), ".cline")
	const bound = await attachTaskWorkLedgerForStartedSession({
		sessionId: input.sessionId,
		objective: "Repair the implementation until the authorized oracle passes.",
		mode: "act",
		sessionsDir: input.sessionsDir ?? tempDir("dev04c1-w4-sessions-"),
		workspaceRoots: [input.workspace],
		qualificationExecutor: manager(),
		taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		...(input.authorized
			? {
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
				}
			: {}),
	})
	expect(bound).not.toBeNull()
	attached.add(input.sessionId)
	return input.sessionId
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

/** Settle the host-provisioned obligation with one genuine PASS. */
async function settle(sessionId: string): Promise<void> {
	await commitDependent(sessionId)
	expect((await bindingFor(sessionId).coordinator.selectItem(OBLIGATION)).kind).toBe("committed")
	const outcome = await requestVerification(sessionId)
	expect(outcome.ok).toBe(true)
	expect(committedItem(sessionId, OBLIGATION)?.state).toBe("verified")
}

describe("DEV-04-C1 W4 — authority continuity", () => {
	test("RECEIPT IDENTITY: the applied settlement names an ACTUAL committed successful receipt", async () => {
		const workspace = makeWorkspace()
		const sessionId = await attach({ sessionId: "dev04c1-w4-a", workspace, authorized: true })
		await settle(sessionId)

		const applied = readAppliedEvidenceSubject(sessionId, OBLIGATION)
		expect(applied).not.toBeNull()
		const receipts = (committedItem(sessionId, OBLIGATION)?.receipts ?? []) as Array<Record<string, unknown>>
		// The applied identity is not merely non-empty: it is a receipt this
		// obligation ACTUALLY committed, and it recorded a success.
		const matched = receipts.filter((receipt) => receipt.receiptId === applied?.receiptId && receipt.verdict === "verified")
		expect(matched).toHaveLength(1)
		expect(String(applied?.receiptId)).toMatch(/^executable-evidence:/)
	})

	test("RESTORATION: a re-attached session without provisioned authority conserves history but requires requalification", async () => {
		const workspace = makeWorkspace()
		const sessionsDir = tempDir("dev04c1-w4-restore-")
		const sessionId = await attach({ sessionId: "dev04c1-w4-b", workspace, authorized: true, sessionsDir })
		await settle(sessionId)

		// The SAME session is re-attached WITHOUT the host authorization: the
		// historical settlement survives, the provisioned authority does not.
		disposeTaskWorkLedgerBinding(sessionId)
		attached.delete(sessionId)
		await attach({ sessionId: "dev04c1-w4-b", workspace, authorized: false, sessionsDir })

		// History is conserved, never rewritten.
		expect(committedItem(sessionId, OBLIGATION)?.state).toBe("verified")
		// Current credit is process-local: the dependent is not released.
		expect((await bindingFor(sessionId).coordinator.selectItem(DEPENDENT)).kind).toBe("refused")
	})

	test("WITHDRAWAL: a withdrawn settlement contributes no completion credit", async () => {
		const workspace = makeWorkspace()
		const sessionId = await attach({ sessionId: "dev04c1-w4-c", workspace, authorized: true })
		await settle(sessionId)
		expect((await bindingFor(sessionId).coordinator.selectItem(DEPENDENT)).kind).toBe("committed")

		// The subject advances, so the settled evidence is no longer current.
		fs.writeFileSync(path.join(workspace, "impl.js"), REPAIRED_AND_EXTENDED)
		gitIn(workspace, ["add", "impl.js"])
		gitIn(workspace, ["commit", "-qm", "impl: advance the subject"])
		await bindingFor(sessionId).coordinator.evaluateCompletion()

		expect(String(committedItem(sessionId, OBLIGATION)?.qualificationApplicability)).toContain("not_applicable:")
		// No completion credit is manufactured for the dependent or the task.
		expect(committedItem(sessionId, DEPENDENT)?.state).not.toBe("verified")
		expect(committedItem(sessionId, DEPENDENT)?.state).not.toBe("attested")
		expect(committedItem(sessionId, "root")?.state).not.toBe("verified")
	})

	test("UNAPPLIED RECEIPT: an identity the host never applied cannot become current authority", async () => {
		const workspace = makeWorkspace()
		const sessionId = await attach({ sessionId: "dev04c1-w4-d", workspace, authorized: true })
		await commitDependent(sessionId)
		expect((await bindingFor(sessionId).coordinator.selectItem(OBLIGATION)).kind).toBe("committed")

		// The incumbent kernel transition is invoked with an identity the HOST
		// never produced through its applied settlement path. The kernel records
		// the receipt, but there is no applied-observation record behind it.
		expect((await bindingFor(sessionId).coordinator.requestVerification(OBLIGATION)).kind).toBe("committed")
		const requested = committedItem(sessionId, OBLIGATION)
		const conditionId = String(requested?.conditionId ?? "")
		expect(conditionId.length).toBeGreaterThan(0)
		const requestRevision = Number(requested?.pendingRequestRevision)
		await bindingFor(sessionId).coordinator.consumeVerification(
			OBLIGATION,
			"executable-evidence:never-applied",
			"executed_check",
			"verified",
			conditionId,
			requestRevision,
		)
		expect(committedItem(sessionId, OBLIGATION)?.state).toBe("verified")

		// The next progression boundary re-establishes applicability from the
		// host's OWN applied record: absent, so authority is withdrawn and the
		// dependent is not released.
		expect((await bindingFor(sessionId).coordinator.selectItem(DEPENDENT)).kind).toBe("refused")
		expect(String(committedItem(sessionId, OBLIGATION)?.qualificationApplicability)).toContain("not_applicable:")
	})

	test("UNWITHDRAWN STALE: a revocation that never ran cannot release work", async () => {
		const workspace = makeWorkspace()
		const sessionId = await attach({ sessionId: "dev04c1-w4-e", workspace, authorized: true })
		await settle(sessionId)
		expect((await bindingFor(sessionId).coordinator.selectItem(DEPENDENT)).kind).toBe("committed")

		// THE ACTIVE OWNER IS THE DEPENDENT: the refusal below is about the
		// dependent's predecessor, never about an ownerless ledger.
		expect(bindingFor(sessionId).coordinator.model().activeItemId).toBe(DEPENDENT)
		const before = String(bindingFor(sessionId).coordinator.currentEvidenceApplicabilityLapse()?.itemId ?? "")
		expect(before).toBe("")

		// The subject advances. NO reconcile / progression boundary is invoked, so
		// the kernel withdrawal NEVER runs and the applicability label still says
		// current — the strongest available stand-in for a REFUSED revocation.
		const priorSubject = readAppliedEvidenceSubject(sessionId, OBLIGATION)
		expect(priorSubject).not.toBeNull()
		fs.writeFileSync(path.join(workspace, "impl.js"), REPAIRED_AND_EXTENDED)
		gitIn(workspace, ["add", "impl.js"])
		gitIn(workspace, ["commit", "-qm", "impl: advance the subject"])
		// HISTORICAL APPLICABILITY IS STILL UNWITHDRAWN: the kernel has not run,
		// so no `not_applicable:` mark exists yet.
		expect(String(committedItem(sessionId, OBLIGATION)?.qualificationApplicability)).not.toContain("not_applicable:")
		// THE SUBJECT IDENTITY GENUINELY CHANGED, established by the host's OWN
		// re-observation: the live probe compares the CURRENT subject digest with
		// the digest the settlement was bound to and reports `subject_advanced`.
		// The applied record itself is immutable by design, so this is the
		// production-observable witness that the refusal below is not about an
		// unchanged subject.
		const live = bindingFor(sessionId).coordinator.currentEvidenceApplicabilityLapse()
		expect(live?.itemId).toBe(OBLIGATION)
		expect(live?.reason).toBe("subject_advanced")
		// The applied settlement still names its ORIGINAL subject: history is
		// conserved, not rewritten.
		expect(readAppliedEvidenceSubject(sessionId, OBLIGATION)?.subjectDigest).toBe(priorSubject?.subjectDigest)

		// Admission re-derives applicability from the LIVE subject plus the host's
		// applied-evidence record, so a withdrawal that did not happen (or a
		// revocation the kernel refused) cannot release ordinary work. The bounded
		// repair family stays admitted so the subject can be fixed.
		const denied = decideWorkPlaneAdmission({ sessionId, toolName: "browser_action" })
		expect(denied).toEqual({
			admit: false,
			reason: expect.stringContaining(`${TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX} "${DEPENDENT}"`),
		})
		expect(denied.reason).toContain(`prerequisite "${OBLIGATION}"`)
		expect(decideWorkPlaneAdmission({ sessionId, toolName: "read_files" })).toEqual({
			admit: true,
			reason: `stale_prerequisite_repair:${OBLIGATION}`,
		})
		// The control plane stays reachable: requalification is the lawful exit.
		expect(decideWorkPlaneAdmission({ sessionId, toolName: "task_work_ledger" }).admit).toBe(true)
	})
})
