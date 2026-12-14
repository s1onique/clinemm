/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1 (DEV-02-C1, W4) — THE
 * MEANINGFUL REGRESSION REPAIR, WITH A FIXED ORACLE.
 *
 * THE DEFECT THIS REPLACES (review finding F7)
 * --------------------------------------------
 * The predecessor's repair witness rewrote the CHECK ITSELF:
 *
 *     fs.writeFileSync(path.join(workspace, "check.js"), "process.exit(0)\n")
 *
 * That is a genuine executable PASS, but it changed the oracle instead of
 * repairing the implementation the oracle evaluates. "Make the test pass" is
 * not "make the code correct", so independent verification was never shown.
 *
 * THE THREE SEPARATED ENTITIES
 * ----------------------------
 *   implementation under test   `impl.js`   — the model MAY repair it
 *   authorized oracle           `oracle.js` — FIXED: its bytes are asserted
 *                                              IDENTICAL across both attempts
 *   qualification harness       this witness — mutates only `impl.js`
 *
 * THE PROGRESSION
 * ---------------
 *   incorrect implementation -> genuine FAIL -> obligation settled NOTHING
 *   -> implementation repaired -> SAME oracle -> genuine PASS
 *   -> runtime settlement -> dependent obligation eligible
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM (real model-facing tool, real
 * coordinator, real compiled Elm kernel, real git fixture, real
 * `CommandJobManager`, real child processes).
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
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
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import { declareAuthorizedLocalCheck, type TWLAuthorizedLocalCheck } from "../task-work-ledger/local-working-copy-qualification"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"
import { disposeTaskWorkLedgerBinding } from "../task-work-ledger/session-host"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const SAVED_SWITCH = process.env[LEDGER_SWITCH]
const SAVED_SANDBOX = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
const SAVED_CLINE_DIR = process.env.CLINE_DIR

const OBLIGATION = "implement-sum"
const DEPENDENT = "release"
const EXECUTABLE_CONDITION = "the authorized behavioural oracle passes on the committed implementation"

const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const openedSessions = new Set<string>()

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
	if (SAVED_SWITCH === undefined) delete process.env[LEDGER_SWITCH]
	else process.env[LEDGER_SWITCH] = SAVED_SWITCH
	if (SAVED_SANDBOX === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = SAVED_SANDBOX
	if (SAVED_CLINE_DIR === undefined) delete process.env.CLINE_DIR
	else process.env.CLINE_DIR = SAVED_CLINE_DIR
})

function tempDir(prefix: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
	tempRoots.push(dir)
	return dir
}

function gitIn(root: string, args: string[]): string {
	return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()
}

function sha256File(file: string): string {
	return createHash("sha256").update(fs.readFileSync(file)).digest("hex")
}

/** THE AUTHORIZED ORACLE. It evaluates `impl.js` and never changes. */
const ORACLE_SOURCE = `const { total } = require("./impl.js")
const observed = total([1, 2, 3])
if (observed !== 6) {
\tconsole.error("expected 6, observed " + observed)
\tprocess.exit(1)
}
console.log("oracle satisfied")
process.exit(0)
`

const INCORRECT_IMPLEMENTATION = "exports.total = (values) => values.reduce((a, b) => a + b, 0) - 1\n"
const REPAIRED_IMPLEMENTATION = "exports.total = (values) => values.reduce((a, b) => a + b, 0)\n"

function makeWorkspace(implementation: string): string {
	const root = tempDir("dev02c1-w4-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev02c1-w4@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV02-C1 W4"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	fs.writeFileSync(path.join(root, "oracle.js"), ORACLE_SOURCE)
	fs.writeFileSync(path.join(root, "impl.js"), implementation)
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture: oracle + implementation"])
	return root
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

/** The ONE authorized check: run the FIXED oracle over the implementation. */
function authorizedCheck(): TWLAuthorizedLocalCheck {
	return declareAuthorizedLocalCheck({
		checkId: "dev02c1-w4-oracle",
		executable: process.execPath,
		argv: ["oracle.js"],
		cwdRelative: "",
		executionDeadlineMs: 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["oracle.js", "impl.js"],
	})
}

interface Session {
	readonly binding: TaskWorkLedgerSessionBinding
	call(input: Record<string, unknown>): Promise<Record<string, unknown>>
}

async function openSession(workspace: string): Promise<Session> {
	process.env.CLINE_DIR = path.join(tempDir("dev02c1-w4-cline-"), ".cline")
	const binding = await openTaskWorkLedgerForSession({
		enabled: true,
		sessionId: "session-dev02c1-w4",
		taskId: "session-dev02c1-w4",
		objective: "Repair the implementation until the authorized behavioural oracle passes.",
		completionCondition: null,
		sessionsDir: tempDir("dev02c1-w4-sessions-"),
		workspaceRoots: [workspace],
		qualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
		rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
		// HOST-OWNED contract and HOST-OWNED executable authority.
		items: [
			{
				itemId: OBLIGATION,
				title: "The implementation satisfies the authorized oracle",
				verificationCondition: EXECUTABLE_CONDITION,
				assuranceRequirement: "executable_verification",
			},
			{
				itemId: DEPENDENT,
				title: "The dependent work rests on the implementation",
				dependencies: [OBLIGATION],
				verificationCondition: "the dependent work rests on the implementation",
			},
		],
		executableVerification: {
			manager: manager(),
			workspaceRoot: workspace,
			checkFor: (itemId: string) => (itemId === OBLIGATION ? authorizedCheck() : null),
		},
	})
	expect(binding).not.toBeNull()
	const attached = binding as TaskWorkLedgerSessionBinding
	openedSessions.add(attached.taskId)
	return {
		binding: attached,
		async call(input: Record<string, unknown>): Promise<Record<string, unknown>> {
			const tool = buildTaskWorkLedgerTool(attached, () => true)
			const raw = await tool.execute(input, {} as never)
			return Array.isArray(raw) ? (raw[0] as Record<string, unknown>) : (raw as Record<string, unknown>)
		},
	}
}

function token(session: Session): number {
	return session.binding.coordinator.engineeringRevisionValue()
}

function committedItem(session: Session, itemId: string): Record<string, unknown> | undefined {
	const model = session.binding.coordinator.model() as unknown as Record<string, unknown>
	const items = Array.isArray(model.items) ? (model.items as Array<Record<string, unknown>>) : []
	return items.find((candidate) => candidate.itemId === itemId)
}

type CommittedReceipt = { receiptId?: string; verdict?: string; source?: string }

function receiptsOf(session: Session, itemId: string): CommittedReceipt[] {
	const item = committedItem(session, itemId)
	return (Array.isArray(item?.receipts) ? item?.receipts : []) as CommittedReceipt[]
}

async function requestVerification(session: Session): Promise<Record<string, unknown>> {
	return session.call({
		operation: "request_verification",
		expectedRevision: token(session),
		itemId: OBLIGATION,
	})
}

describe("DEV-02-C1 W4 — a meaningful regression repair under an UNCHANGED authorized oracle", () => {
	test("FAIL -> repaired implementation -> PASS through the same real oracle -> settled, dependent released", async () => {
		const workspace = makeWorkspace(INCORRECT_IMPLEMENTATION)
		const oracleDigestBefore = sha256File(path.join(workspace, "oracle.js"))
		const session = await openSession(workspace)

		// ---- 1. THE INCORRECT IMPLEMENTATION REALLY FAILS -------------------
		const failed = await requestVerification(session)
		// Recorded truthfully by the kernel: the obligation is NOT verified.
		expect(committedItem(session, OBLIGATION)?.state).not.toBe("verified")
		expect(committedItem(session, OBLIGATION)?.state).not.toBe("attested")
		const failedReceipts = receiptsOf(session, OBLIGATION).filter((receipt) => receipt.verdict === "verified")
		expect(failedReceipts).toEqual([])
		// The genuine FAIL is RECORDED (so the work stays repairable) and it is
		// never presented as a success.
		const recorded = receiptsOf(session, OBLIGATION)
		expect(recorded.at(-1)?.verdict).toBe("unverified")
		expect(recorded.at(-1)?.source).toBe("executed_check")
		expect(failed.ok).toBe(true)
		// The dependent obligation is NOT eligible yet.
		expect((await session.binding.coordinator.selectItem(DEPENDENT)).kind).toBe("refused")

		// ---- 2. THE REPAIR CHANGES ONLY THE IMPLEMENTATION ------------------
		//
		// A REPAIR IS A COMMITTED SOURCE CHANGE. The incumbent producer refuses an
		// unexplained dirty tracked subject (`tracked_source_dirty`), and that is
		// correct: an uncommitted edit is not an engineering state the oracle was
		// authorized against. The repair therefore commits `impl.js` — and ONLY
		// `impl.js`.
		fs.writeFileSync(path.join(workspace, "impl.js"), REPAIRED_IMPLEMENTATION)
		gitIn(workspace, ["add", "impl.js"])
		gitIn(workspace, ["commit", "-qm", "repair: total() no longer subtracts one"])

		// The oracle is byte-identical: the authorized expectations did not move.
		expect(sha256File(path.join(workspace, "oracle.js"))).toBe(oracleDigestBefore)
		// The repair really is a source change of the implementation only.
		expect(gitIn(workspace, ["show", "--name-only", "--format=", "HEAD"]).trim()).toBe("impl.js")
		// The subject is CLEAN, so the producer will evaluate it.
		expect(gitIn(workspace, ["status", "--porcelain"])).toBe("")

		// ---- 3. THE SAME ORACLE NOW PASSES ----------------------------------
		const verified = await requestVerification(session)
		expect(verified.ok).toBe(true)
		expect(committedItem(session, OBLIGATION)?.state).toBe("verified")
		const verifiedReceipts = receiptsOf(session, OBLIGATION).filter((receipt) => receipt.verdict === "verified")
		expect(verifiedReceipts).toHaveLength(1)
		expect(verifiedReceipts[0].source).toBe("executed_check")
		expect(String(verifiedReceipts[0].receiptId)).toMatch(/^executable-evidence:/)
		// The oracle really did not move across the qualification.
		expect(sha256File(path.join(workspace, "oracle.js"))).toBe(oracleDigestBefore)

		// ---- 4. THE DEPENDENT BECOMES ELIGIBLE ------------------------------
		expect((await session.binding.coordinator.selectItem(DEPENDENT)).kind).toBe("committed")
	})
})
