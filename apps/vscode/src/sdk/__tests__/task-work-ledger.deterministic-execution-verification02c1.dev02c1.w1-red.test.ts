/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1 (DEV-02-C1, W1) — THE
 * RUNTIME-REACHABILITY RED.
 *
 * WHAT DEV-02 DELIVERED AND WHAT IT DID NOT
 * ----------------------------------------
 * DEV-02 delivered two host-owned production modules
 * (`obligation-verification-binding.ts`, `obligation-verification-settlement.ts`)
 * and exercised them from its own tests by calling the three functions IN
 * SEQUENCE. No incumbent production file was modified, so nothing established
 * that an ORDINARY MODEL-FACING verification request reaches them.
 *
 * This witness drives the REAL model-facing ingress (`buildTaskWorkLedgerTool`,
 * the single `task_work_ledger` tool) over `openTaskWorkLedgerForSession` (the
 * real session binding, durable sidecar store and the compiled Elm kernel), in
 * a task whose HOST-OWNED contract declares
 * `qualificationRequirement = executable_qualification_required`, and measures
 * whether EXECUTED BEHAVIOUR has any influence on the settlement.
 *
 * THE ARMS
 * --------
 *   RED-1a  authorized executable check FAILS (real child process), the artifact
 *           condition HOLDS  -> the model-facing request VERIFIES the obligation;
 *   RED-1b  authorized executable check PASSES (real child process), the artifact
 *           condition does NOT hold -> the model-facing request does NOT verify
 *           the obligation.
 *
 * Together those two arms discriminate INDEPENDENT INFLUENCE: settlement follows
 * the artifact observation and is completely unmoved by the executable result,
 * in BOTH directions. The executable producer itself is genuinely exercised in
 * the same witness, so the gap is INTEGRATION, not missing capability.
 *
 *   RED-2   semantic attestation against an executable-required task settles an
 *           obligation and RELEASES its dependent, while the authorized check
 *           genuinely FAILS and no executable evidence exists.
 *
 *   RED-3   no settled item carries an `executable-evidence:` receipt: the
 *           DEV-02 settlement seam is never reached from the model surface.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM (real model-facing tool, real
 * coordinator, real compiled Elm kernel, real git fixture, real
 * `CommandJobManager`, real child processes). Nothing is stubbed except the
 * temporary filesystem root and the ledger's durable store location.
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
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import { declareAuthorizedLocalCheck, type TWLAuthorizedLocalCheck } from "../task-work-ledger/local-working-copy-qualification"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"
import { disposeTaskWorkLedgerBinding } from "../task-work-ledger/session-host"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const SAVED_SWITCH = process.env[LEDGER_SWITCH]
const SAVED_SANDBOX = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
const SAVED_CLINE_DIR = process.env.CLINE_DIR

const OBLIGATION = "behaviour"
const DEPENDENT = "release"
const ARTIFACT_CONDITION = "exists:report.md"
const SEMANTIC_CONDITION =
	"The investigation establishes that the reported predicate reproduces against the incumbent production seam"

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

/**
 * A real git working copy whose authorized check exits with `exitCode`.
 * `artifact` decides whether the machine-checkable artifact condition holds.
 */
function makeWorkspace(exitCode: number, artifact: boolean): string {
	const root = tempDir("dev02c1-w1-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev02c1-w1@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV02-C1 W1"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	fs.writeFileSync(
		path.join(root, "check.js"),
		`require("node:fs").appendFileSync("executions.log", "ran\\n")\nprocess.exit(${exitCode})\n`,
	)
	fs.writeFileSync(path.join(root, "subject.txt"), "subject\n")
	if (artifact) fs.writeFileSync(path.join(root, "report.md"), "# report\nthe predicate reproduces\n")
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture subject"])
	return root
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

function localCheck(): TWLAuthorizedLocalCheck {
	return declareAuthorizedLocalCheck({
		checkId: "dev02c1-w1-check",
		executable: process.execPath,
		argv: ["check.js"],
		cwdRelative: "",
		executionDeadlineMs: 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["subject.txt", "report.md"],
	})
}

interface Session {
	readonly binding: TaskWorkLedgerSessionBinding
	call(input: Record<string, unknown>): Promise<Record<string, unknown>>
}

/**
 * The REAL model-facing session under a task whose HOST-OWNED contract demands
 * executable qualification. Nothing about that demand is model-supplied.
 */
async function openSession(label: string, workspace: string, condition: string): Promise<Session> {
	process.env.CLINE_DIR = path.join(tempDir(`dev02c1-w1-cline-${label}-`), ".cline")
	const executionManager = manager()
	const binding = await openTaskWorkLedgerForSession({
		enabled: true,
		sessionId: `session-dev02c1-w1-${label}`,
		taskId: `session-dev02c1-w1-${label}`,
		objective: "Carry out the requested engineering task and report what was observed.",
		completionCondition: null,
		sessionsDir: tempDir(`dev02c1-w1-sessions-${label}-`),
		workspaceRoots: [workspace],
		qualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
		rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
		// THE HOST-OWNED CONTRACT. The executable-required obligation and its
		// dependent are declared by the HOST at the identity boundary — the
		// model-facing tool cannot declare the executable assurance class at all,
		// and the kernel refuses that class under a task that does not require
		// executable qualification.
		items: [
			{
				itemId: OBLIGATION,
				title: "The mandatory behavioural obligation",
				verificationCondition: condition,
				assuranceRequirement: "executable_verification",
			},
			{
				itemId: DEPENDENT,
				title: "The dependent obligation rests on the behavioural obligation",
				dependencies: [OBLIGATION],
				verificationCondition: "the dependent obligation rests on the behavioural obligation",
			},
		],
		// THE HOST-OWNED EXECUTABLE AUTHORITY. The model cannot supply, replace
		// or reach any of these three facts.
		executableVerification: {
			manager: executionManager,
			workspaceRoot: workspace,
			checkFor: (itemId: string) => (itemId === OBLIGATION ? localCheck() : null),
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

function allReceiptIds(session: Session): string[] {
	const model = session.binding.coordinator.model() as unknown as Record<string, unknown>
	const items = Array.isArray(model.items) ? (model.items as Array<Record<string, unknown>>) : []
	return items.flatMap((item) =>
		(Array.isArray(item.receipts) ? item.receipts : []).map((receipt: Record<string, unknown>) => String(receipt.receiptId)),
	)
}

type CommittedReceipt = { receiptId?: string; verdict?: string; source?: string }

function receiptsOf(session: Session, itemId: string): CommittedReceipt[] {
	const item = committedItem(session, itemId)
	return (Array.isArray(item?.receipts) ? item?.receipts : []) as CommittedReceipt[]
}

describe("DEV-02-C1 W2/W3 — the model-facing verification route executes authorized evidence", () => {
	test("W2: an executable-required obligation settles ONLY on a genuine executed PASS", async () => {
		// ARM 1a: the authorized check genuinely FAILS (exit 1) while the
		// artifact condition HOLDS. The artifact must not dispose of it.
		const failingWorkspace = makeWorkspace(1, true)
		const failingSession = await openSession("green-1a", failingWorkspace, ARTIFACT_CONDITION)

		const failed = await failingSession.call({
			operation: "request_verification",
			expectedRevision: token(failingSession),
			itemId: OBLIGATION,
		})
		// THE CONNECTED ROUTE RAN THE AUTHORIZED CHECK AND REFUSED TO SETTLE.
		//
		// A genuine FAIL is recorded TRUTHFULLY by the kernel (`unverified`), so the
		// transition itself is committed — and it is never presented as success.
		expect(failed.ok).toBe(true)
		expect(JSON.stringify(failed)).toContain("committed")
		const failedItem = committedItem(failingSession, OBLIGATION)
		expect(failedItem?.state).not.toBe("verified")
		expect(failedItem?.state).not.toBe("attested")
		expect(receiptsOf(failingSession, OBLIGATION).filter((receipt) => receipt.verdict === "verified")).toEqual([])
		// The genuine FAIL is conserved with its EXECUTED identity.
		const recordedFailures = receiptsOf(failingSession, OBLIGATION)
		expect(recordedFailures.at(-1)?.verdict).toBe("unverified")
		expect(recordedFailures.at(-1)?.source).toBe("executed_check")
		// The artifact did NOT dispose of the executable obligation: no artifact
		// observation receipt exists for it.
		expect(recordedFailures.filter((receipt) => String(receipt.receiptId).startsWith("host:"))).toEqual([])
		// The dependent obligation is NOT released.
		expect((await failingSession.binding.coordinator.selectItem(DEPENDENT)).kind).toBe("refused")

		// ARM 1b: the authorized check genuinely PASSES (exit 0) while the
		// artifact is ABSENT. The artifact observation must not be needed.
		const passingWorkspace = makeWorkspace(0, false)
		const passingSession = await openSession("green-1b", passingWorkspace, ARTIFACT_CONDITION)

		const verified = await passingSession.call({
			operation: "request_verification",
			expectedRevision: token(passingSession),
			itemId: OBLIGATION,
		})
		expect(verified.ok).toBe(true)
		expect(committedItem(passingSession, OBLIGATION)?.state).toBe("verified")

		// THE EVIDENCE CLASS IS EXPLICIT, and it is the EXECUTED one.
		const verifiedReceipts = receiptsOf(passingSession, OBLIGATION).filter((receipt) => receipt.verdict === "verified")
		expect(verifiedReceipts).toHaveLength(1)
		expect(String(verifiedReceipts[0].receiptId)).toMatch(/^executable-evidence:/)
		expect(verifiedReceipts[0].source).toBe("executed_check")

		// Incumbent scheduling releases the dependent.
		expect((await passingSession.binding.coordinator.selectItem(DEPENDENT)).kind).toBe("committed")
	})

	test("W3: semantic attestation cannot settle an executable-required obligation or release its dependent", async () => {
		const workspace = makeWorkspace(1, false)
		const session = await openSession("green-2", workspace, SEMANTIC_CONDITION)
		// The task-level requirement is host-owned and really in force.
		expect(session.binding.coordinator.model().qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)

		// The composed completion intent runs the executable route (the authorized
		// check genuinely FAILS) and must NOT fall back to an attestation.
		const attested = await session.call({
			operation: "attest_completion",
			expectedRevision: token(session),
			itemId: OBLIGATION,
			account: "Reproduced the predicate against the incumbent production seam; the recorded report is the evidence.",
			evidenceRefs: ["check.js"],
		})
		expect(attested.ok).toBe(false)
		// The composed completion intent ran the executable route, which recorded
		// the truthful FAIL, and then REFUSED to attest: the item is no longer
		// awaiting verification, and a model attestation is never admissible for an
		// executable-required obligation.
		expect(JSON.stringify(attested)).toContain("attestation_not_admissible")
		expect(committedItem(session, OBLIGATION)?.state).not.toBe("attested")
		expect(committedItem(session, OBLIGATION)?.state).not.toBe("verified")
		expect(committedItem(session, OBLIGATION)?.attestations ?? []).toEqual([])

		// The dependent obligation is NOT released.
		expect((await session.binding.coordinator.selectItem(DEPENDENT)).kind).toBe("refused")
		expect(session.binding.projection().attestedCount).toBe(0)
		expect(session.binding.projection().verifiedCount).toBe(0)

		// The composed route DID reach the executable producer — that is the
		// integration DEV-02 lacked — and the evidence it minted records the genuine
		// FAIL. Executable evidence exists; it still does not release the work.
		const executableReceipts = allReceiptIds(session).filter((receiptId) => receiptId.startsWith("executable-evidence:"))
		expect(executableReceipts).toHaveLength(1)
		const executedReceipts = receiptsOf(session, OBLIGATION).filter((receipt) => receipt.source === "executed_check")
		expect(executedReceipts).toHaveLength(1)
		expect(executedReceipts[0]?.verdict).toBe("unverified")
	})
})
