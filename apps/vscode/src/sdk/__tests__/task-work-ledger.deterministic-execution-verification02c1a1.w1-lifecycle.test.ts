/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1-A1 (DEV-02-C1-A1,
 * W1-W3) — THE VERIFICATION-REQUEST LIFECYCLE AND THE EVIDENCE-CLASSIFICATION
 * TRUTHFULNESS CONTROLS.
 *
 * WHAT C1 DELIVERED AND WHAT IT LEFT OPEN
 * ---------------------------------------
 * C1 connected the model-facing `request_verification` operation to the
 * host-owned executable route. It committed the verification request BEFORE
 * binding and executing, and then refused on several paths WITHOUT any kernel
 * transition that resolves the committed request. The item was therefore left
 * `awaiting_verification` with an outstanding request, and the kernel refuses a
 * SECOND `request_verification` on such an item (`ItemNotEligible`) — a
 * permanent dead end that obstructs the repair the model was asked to perform.
 *
 * The same dispatcher recorded EVERY non-pass receipt as
 * `source = executed_check`, `verdict = unverified`, with the fabricated
 * identity `executable-evidence:unobserved` when no invocation existed. That
 * presents an UNAVAILABLE verifier as an executed failing predicate, and it
 * makes two never-executed attempts collide on one receipt identity.
 *
 * THE FOUR OBSERVATION CLASSES THIS SUITE KEEPS UNCONFUSABLE
 * ---------------------------------------------------------
 *   1. executed and passed        -> verified
 *   2. executed and failed        -> unverified (repairable, executed identity)
 *   3. never executed             -> NO executed-check evidence at all
 *   4. subject identity uncertain -> NO qualification authority
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. Every arm drives the REAL model-facing
 * tool (`buildTaskWorkLedgerTool`) over `openTaskWorkLedgerForSession` (the real
 * session binding, durable sidecar store and compiled Elm kernel), with a real
 * git working copy, the incumbent `CommandJobManager` and real child processes.
 * Nothing is stubbed except the temporary filesystem roots and the ledger's
 * durable store location.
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
import {
	declareAuthorizedLocalCheck,
	runLocalWorkingCopyQualification,
	type TWLAuthorizedLocalCheck,
} from "../task-work-ledger/local-working-copy-qualification"
import { bindObligationVerification } from "../task-work-ledger/obligation-verification-binding"
import {
	runBoundObligationQualification,
	settleObligationFromExecutableEvidence,
} from "../task-work-ledger/obligation-verification-settlement"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"
import { disposeTaskWorkLedgerBinding } from "../task-work-ledger/session-host"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const SAVED_SWITCH = process.env[LEDGER_SWITCH]
const SAVED_SANDBOX = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
const SAVED_CLINE_DIR = process.env.CLINE_DIR

const OBLIGATION = "behaviour"
const CONDITION = "exists:subject.txt"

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

function initWorkspace(prefix: string): string {
	const root = tempDir(prefix)
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev02c1a1-w1@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV02-C1-A1 W1"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	return root
}

/** A real git working copy whose authorized check is `checkSource`. */
function committedWorkspace(prefix: string, checkSource: string, extra: (root: string) => void = () => {}): string {
	const root = initWorkspace(prefix)
	fs.writeFileSync(path.join(root, "check.js"), checkSource)
	fs.writeFileSync(path.join(root, "subject.txt"), "subject\n")
	extra(root)
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture subject"])
	return root
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

function authorizedCheck(
	overrides: Partial<{ checkId: string; executable: string; relevantPaths: string[] }> = {},
): TWLAuthorizedLocalCheck {
	return declareAuthorizedLocalCheck({
		checkId: overrides.checkId ?? "dev02c1a1-check",
		executable: overrides.executable ?? process.execPath,
		argv: ["check.js"],
		cwdRelative: "",
		executionDeadlineMs: 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: overrides.relevantPaths ?? ["subject.txt"],
	})
}

interface Session {
	readonly binding: TaskWorkLedgerSessionBinding
	call(input: Record<string, unknown>): Promise<Record<string, unknown>>
	/** The production authority the host forwards for this obligation. */
	readonly authority: {
		readonly manager: CommandJobManager
		readonly workspaceRoot: string
		checkFor(itemId: string): TWLAuthorizedLocalCheck | null
	}
}

/**
 * The REAL model-facing session under a task whose HOST-OWNED contract demands
 * executable qualification. Nothing about that demand is model-supplied.
 */
async function openSession(
	label: string,
	workspace: string,
	options: { readonly check?: TWLAuthorizedLocalCheck | null } = {},
): Promise<Session> {
	process.env.CLINE_DIR = path.join(tempDir(`dev02c1a1-w1-cline-${label}-`), ".cline")
	const executionManager = manager()
	const authorized = options.check === undefined ? authorizedCheck() : options.check
	const authority = {
		manager: executionManager,
		workspaceRoot: workspace,
		checkFor: (itemId: string) => (itemId === OBLIGATION ? authorized : null),
	}
	const binding = await openTaskWorkLedgerForSession({
		enabled: true,
		sessionId: `session-dev02c1a1-w1-${label}`,
		taskId: `session-dev02c1a1-w1-${label}`,
		objective: "Carry out the requested engineering task and report what was observed.",
		completionCondition: null,
		sessionsDir: tempDir(`dev02c1a1-w1-sessions-${label}-`),
		workspaceRoots: [workspace],
		qualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
		rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
		items: [
			{
				itemId: OBLIGATION,
				title: "The mandatory behavioural obligation",
				verificationCondition: CONDITION,
				assuranceRequirement: "executable_verification",
			},
		],
		executableVerification: authority,
	})
	expect(binding).not.toBeNull()
	const attached = binding as TaskWorkLedgerSessionBinding
	openedSessions.add(attached.taskId)
	return {
		binding: attached,
		authority,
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

function executedCheckReceipts(session: Session, itemId: string): CommittedReceipt[] {
	return receiptsOf(session, itemId).filter((receipt) => receipt.source === "executed_check")
}

/** The request identity the committed item is waiting on, or `null`. */
function pendingRequest(session: Session, itemId: string): number | null {
	const value = committedItem(session, itemId)?.pendingRequestRevision
	return typeof value === "number" ? value : null
}

async function requestVerification(session: Session): Promise<Record<string, unknown>> {
	return session.call({ operation: "request_verification", expectedRevision: token(session), itemId: OBLIGATION })
}

describe("DEV-02-C1-A1 W1 — a committed executable verification request is never stranded", () => {
	test("W1/F2: an UNEXECUTED attempt records no executed-check evidence and stays recoverable", async () => {
		// A real working copy whose authorized check would PASS, but whose
		// relevant source is DIRTY (modified, not committed). No execution can
		// legitimately qualify a dirty subject.
		const workspace = committedWorkspace("dev02c1a1-dirty-", "process.exit(0)\n")
		fs.appendFileSync(path.join(workspace, "subject.txt"), "uncommitted change\n")
		const session = await openSession("dirty", workspace)

		const refused = await requestVerification(session)
		// NOTHING IS VERIFIED and nothing is presented as an executed predicate.
		expect(refused.ok).toBe(false)
		expect(committedItem(session, OBLIGATION)?.state).not.toBe("verified")
		expect(executedCheckReceipts(session, OBLIGATION)).toEqual([])
		expect(receiptsOf(session, OBLIGATION)).toEqual([])

		// THE REQUEST IS NOT STRANDED: it is still outstanding, and the item can
		// be verified again once the obstruction is repaired.
		expect(committedItem(session, OBLIGATION)?.state).toBe("awaiting_verification")
		expect(pendingRequest(session, OBLIGATION)).not.toBeNull()

		// The repair the model was told to perform: commit the source.
		gitIn(workspace, ["add", "-A"])
		gitIn(workspace, ["commit", "-qm", "commit the repaired subject"])

		const verified = await requestVerification(session)
		expect(JSON.stringify(verified)).toContain("committed")
		expect(committedItem(session, OBLIGATION)?.state).toBe("verified")
		const verifiedReceipts = receiptsOf(session, OBLIGATION).filter((receipt) => receipt.verdict === "verified")
		expect(verifiedReceipts).toHaveLength(1)
		expect(verifiedReceipts[0]?.source).toBe("executed_check")
	})

	test("W1: a BINDING refusal after the request is recoverable once the obstruction is repaired", async () => {
		// A relevant input whose filesystem identity is a SYMBOLIC LINK cannot be
		// observed as an input, so the PRE-EXECUTION binding refuses it.
		const workspace = committedWorkspace("dev02c1a1-link-", "process.exit(0)\n", (root) => {
			fs.writeFileSync(path.join(root, "report.md"), "# report\n")
		})
		fs.rmSync(path.join(workspace, "report.md"))
		fs.symlinkSync("subject.txt", path.join(workspace, "report.md"))
		gitIn(workspace, ["add", "-A"])
		gitIn(workspace, ["commit", "-qm", "link the report"])

		const session = await openSession("link", workspace, {
			check: authorizedCheck({ relevantPaths: ["subject.txt", "report.md"] }),
		})

		const refused = await requestVerification(session)
		expect(refused.ok).toBe(false)
		expect(JSON.stringify(refused)).toContain("subject_unsupported")
		expect(committedItem(session, OBLIGATION)?.state).not.toBe("verified")
		expect(receiptsOf(session, OBLIGATION)).toEqual([])
		expect(pendingRequest(session, OBLIGATION)).not.toBeNull()

		// The repair: the relevant input becomes a REAL file again.
		fs.rmSync(path.join(workspace, "report.md"))
		fs.writeFileSync(path.join(workspace, "report.md"), "# report\n")
		gitIn(workspace, ["add", "-A"])
		gitIn(workspace, ["commit", "-qm", "materialise the report"])

		// The SAME model-facing operation must now be able to run. Without the
		// request-lifecycle closure it was refused as `item_not_eligible`,
		// because the request the first attempt committed could never be
		// resolved by anyone.
		const verified = await requestVerification(session)
		expect(JSON.stringify(verified)).toContain("committed")
		expect(committedItem(session, OBLIGATION)?.state).toBe("verified")
		expect(receiptsOf(session, OBLIGATION).filter((receipt) => receipt.verdict === "verified")).toHaveLength(1)
	})

	test("W1/F2: a genuine STALE executed PASS records no qualification authority and stays recoverable", async () => {
		// The authorized check PASSES but mutates a relevant input while it runs,
		// so the subject the pass applied to is not the subject that exists at the
		// closing endpoint. This is the "subject identity uncertain" class: it may
		// not be recorded as executed-check evidence at all.
		const workspace = committedWorkspace(
			"dev02c1a1-stale-",
			[
				'const fs = require("node:fs")',
				'if (!fs.existsSync(".executed-marker")) {',
				'  fs.writeFileSync(".executed-marker", "ran\\n")',
				'  fs.appendFileSync("subject.txt", "mutation during execution\\n")',
				"}",
				"process.exit(0)",
				"",
			].join("\n"),
		)
		const session = await openSession("stale", workspace)

		const refused = await requestVerification(session)
		expect(refused.ok).toBe(false)
		expect(committedItem(session, OBLIGATION)?.state).not.toBe("verified")
		expect(executedCheckReceipts(session, OBLIGATION)).toEqual([])
		expect(receiptsOf(session, OBLIGATION)).toEqual([])
		expect(pendingRequest(session, OBLIGATION)).not.toBeNull()

		// The repair: commit the subject the check produced, so the NEXT run has a
		// stable subject (the mutation only happens on the first run).
		gitIn(workspace, ["add", "-A"])
		gitIn(workspace, ["commit", "-qm", "commit the subject the check produced"])

		const verified = await requestVerification(session)
		expect(JSON.stringify(verified)).toContain("committed")
		expect(committedItem(session, OBLIGATION)?.state).toBe("verified")
	})

	test("W1/F2: an UNAVAILABLE producer fabricates neither an invocation identity nor a predicate failure", async () => {
		// The authorized executable does not exist, so no invocation can happen.
		const workspace = committedWorkspace("dev02c1a1-unlaunchable-", "process.exit(0)\n")
		const session = await openSession("unlaunchable", workspace, {
			check: authorizedCheck({ executable: path.join(workspace, "no-such-executable") }),
		})

		const refused = await requestVerification(session)
		expect(refused.ok).toBe(false)
		expect(committedItem(session, OBLIGATION)?.state).not.toBe("verified")
		// NO fabricated invocation identity (`executable-evidence:unobserved`) and
		// no executed predicate failure.
		expect(executedCheckReceipts(session, OBLIGATION)).toEqual([])
		expect(receiptsOf(session, OBLIGATION)).toEqual([])
		expect(pendingRequest(session, OBLIGATION)).not.toBeNull()

		// A SECOND attempt is possible (the request stays reusable), and it is
		// refused for the SAME truthful reason rather than because the item is
		// stuck awaiting a verdict nobody can deliver.
		const second = await requestVerification(session)
		expect(second.ok).toBe(false)
		expect(JSON.stringify(second)).not.toContain("item_not_eligible")
		expect(executedCheckReceipts(session, OBLIGATION)).toEqual([])
	})

	test("W2: a genuine EXECUTED FAIL is conserved with its REAL invocation identity and stays repairable", async () => {
		const workspace = committedWorkspace("dev02c1a1-fail-", "process.exit(1)\n")
		const session = await openSession("fail", workspace)

		const recorded = await requestVerification(session)
		expect(recorded.ok).toBe(true)
		expect(JSON.stringify(recorded)).toContain("committed")
		// Truthful executed failure: `unverified`, NOT verified, and the receipt
		// names the REAL invocation (never the fabricated `unobserved`).
		const executed = executedCheckReceipts(session, OBLIGATION)
		expect(executed).toHaveLength(1)
		expect(executed[0]?.verdict).toBe("unverified")
		expect(String(executed[0]?.receiptId)).toMatch(/^executable-evidence:/)
		expect(String(executed[0]?.receiptId)).not.toContain("unobserved")
		expect(committedItem(session, OBLIGATION)?.state).toBe("in_progress")
		// The request is consumed by the truthful failure, so a NEW request is
		// admissible — the repairable behaviour C1 established is conserved.
		expect(pendingRequest(session, OBLIGATION)).toBeNull()
	})
})

describe("DEV-02-C1-A1 W3 — consumption controls", () => {
	test("W3: concurrent consumption of ONE genuine receipt settles the obligation exactly once", async () => {
		const workspace = committedWorkspace("dev02c1a1-concurrent-", "process.exit(0)\n")
		const session = await openSession("concurrent", workspace)
		const coordinator = session.binding.coordinator
		const model = coordinator.model()
		const requested = await coordinator.requestVerification(OBLIGATION)
		expect(requested.kind).toBe("committed")

		const bound = bindObligationVerification({
			coordinator,
			taskId: model.taskId,
			sessionId: model.sessionId,
			itemId: OBLIGATION,
			workspaceRoot: workspace,
			check: authorizedCheck(),
		})
		expect(bound.kind).toBe("bound")
		if (bound.kind !== "bound") return

		const receipt = await runBoundObligationQualification({
			binding: bound.binding,
			manager: session.authority.manager,
			workspaceRoot: workspace,
		})
		expect(receipt.outcome).toBe("pass")

		const outcomes = await Promise.all([
			settleObligationFromExecutableEvidence({ coordinator, binding: bound.binding, receipt, workspaceRoot: workspace }),
			settleObligationFromExecutableEvidence({ coordinator, binding: bound.binding, receipt, workspaceRoot: workspace }),
		])
		expect(outcomes.filter((outcome) => outcome.kind === "settled")).toHaveLength(1)
		expect(receiptsOf(session, OBLIGATION).filter((entry) => entry.verdict === "verified")).toHaveLength(1)
		expect(committedItem(session, OBLIGATION)?.state).toBe("verified")
	})

	test("W3: a SUBSTITUTED authorized predicate cannot settle the obligation", async () => {
		const workspace = committedWorkspace("dev02c1a1-substitute-", "process.exit(0)\n")
		const session = await openSession("substitute", workspace)
		const coordinator = session.binding.coordinator
		const model = coordinator.model()
		const requested = await coordinator.requestVerification(OBLIGATION)
		expect(requested.kind).toBe("committed")

		// The binding is authorized for predicate A.
		const bound = bindObligationVerification({
			coordinator,
			taskId: model.taskId,
			sessionId: model.sessionId,
			itemId: OBLIGATION,
			workspaceRoot: workspace,
			check: authorizedCheck({ checkId: "authorized-a" }),
		})
		expect(bound.kind).toBe("bound")
		if (bound.kind !== "bound") return

		// A DIFFERENT authorized predicate genuinely runs and passes, through the
		// incumbent producer. Its receipt must not dispose of the obligation.
		const substituted = await runLocalWorkingCopyQualification({
			manager: session.authority.manager,
			taskId: model.taskId,
			sessionId: model.sessionId,
			workspaceRoot: workspace,
			check: authorizedCheck({ checkId: "substituted-b" }),
		})
		expect(substituted.outcome).toBe("pass")

		const outcome = await settleObligationFromExecutableEvidence({
			coordinator,
			binding: bound.binding,
			receipt: substituted,
			workspaceRoot: workspace,
		})
		expect(outcome.kind).toBe("refused")
		expect(outcome.kind === "refused" ? outcome.reason : "").toBe("receipt_not_bound")
		expect(committedItem(session, OBLIGATION)?.state).toBe("awaiting_verification")
		expect(receiptsOf(session, OBLIGATION).filter((receipt) => receipt.verdict === "verified")).toEqual([])
	})
})
