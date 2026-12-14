/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-03 (DEV-03, W5) — THE
 * ADVERSARIAL ACCEPTANCE MATRIX.
 *
 * WHAT THIS SUITE ESTABLISHES
 * ---------------------------
 * That a settlement authorizes dependent work only while its evidence still
 * applies to the current subject and the authorized predicate, and that the
 * withdrawal is a CURRENT-applicability fact rather than a rewrite of history.
 *
 * ROWS COVERED HERE: AC-01, AC-02, AC-03, AC-04, AC-05, AC-06, AC-11, AC-13,
 * AC-15. Rows already witnessed by the W1 discriminator suite are re-asserted
 * only where this suite adds an independent boundary:
 *
 *   - RED-1 (same file) covers AC-02/AC-03 in the selection-boundary form,
 *     AC-07 (repair restores credit) and AC-12 (history unchanged).
 *   - RED-2 covers AC-08, AC-09 and AC-10 (host reauthorization).
 *   - AC-16/AC-17/AC-18 are CONSERVATION rows and are qualified by running the
 *     incumbent suites (reported with the delivery, not restated here).
 *   - AC-14 is demonstrated at the DECISION seam only: the in-process
 *     settlement registry cannot be emptied inside one test process, so an
 *     end-to-end restored-process witness is reported as an explicit
 *     limitation rather than claimed.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. Real model-facing tool, real session
 * binding, real Elm kernel, real git working copy, real child processes.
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
const DEPENDENT = "dependent"
const CONDITION = "exists:subject.txt"

const ORACLE_SOURCE = [
	'const fs = require("node:fs")',
	'const subject = fs.readFileSync("subject.txt", "utf8").trim()',
	'process.exit(subject === "subject-v1" ? 0 : 1)',
	"",
].join("\n")

const AUTHORIZED_ORACLE_DIGEST = createHash("sha256").update(ORACLE_SOURCE).digest("hex")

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
	gitIn(root, ["config", "user.email", "dev03-w5@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV-03 W5"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	return root
}

function committedWorkspace(prefix: string): string {
	const root = initWorkspace(prefix)
	fs.writeFileSync(path.join(root, "check.js"), ORACLE_SOURCE)
	fs.writeFileSync(path.join(root, "subject.txt"), "subject-v1\n")
	fs.writeFileSync(path.join(root, "notes.md"), "# unrelated notes\n")
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture: implementation A"])
	return root
}

function commitFile(root: string, relative: string, content: string, message: string): void {
	fs.writeFileSync(path.join(root, relative), content)
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", message])
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

function authorizedCheck(): TWLAuthorizedLocalCheck {
	return declareAuthorizedLocalCheck({
		checkId: "dev03-w5-check",
		executable: process.execPath,
		argv: ["check.js"],
		cwdRelative: "",
		executionDeadlineMs: 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["subject.txt"],
		authorizedOracle: { relativePath: "check.js", digest: AUTHORIZED_ORACLE_DIGEST },
	})
}

interface Session {
	readonly binding: TaskWorkLedgerSessionBinding
	call(input: Record<string, unknown>): Promise<Record<string, unknown>>
	readonly authority: {
		readonly manager: CommandJobManager
		readonly workspaceRoot: string
		checkFor(itemId: string): TWLAuthorizedLocalCheck | null
	}
}

async function openSession(label: string, workspace: string): Promise<Session> {
	process.env.CLINE_DIR = path.join(tempDir(`dev03-w5-cline-${label}-`), ".cline")
	const executionManager = manager()
	const authorized = authorizedCheck()
	const authority = {
		manager: executionManager,
		workspaceRoot: workspace,
		checkFor: (itemId: string) => (itemId === OBLIGATION ? authorized : null),
	}
	const binding = await openTaskWorkLedgerForSession({
		enabled: true,
		sessionId: `session-dev03-w5-${label}`,
		taskId: `session-dev03-w5-${label}`,
		objective: "Carry out the requested engineering task and report what was observed.",
		completionCondition: null,
		sessionsDir: tempDir(`dev03-w5-sessions-${label}-`),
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
			{
				itemId: DEPENDENT,
				title: "Dependent work that may only start once the obligation holds",
				verificationCondition: "The dependent work reports what it observed.",
				dependencies: [OBLIGATION],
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

function modelOf(session: Session): Record<string, unknown> {
	return session.binding.coordinator.model() as unknown as Record<string, unknown>
}

function committedItem(session: Session, itemId: string): Record<string, unknown> | undefined {
	const items = Array.isArray(modelOf(session).items) ? (modelOf(session).items as Array<Record<string, unknown>>) : []
	return items.find((candidate) => candidate.itemId === itemId)
}

function applicabilityOf(session: Session, itemId: string): string {
	return String(committedItem(session, itemId)?.qualificationApplicability ?? "absent")
}

async function requestVerification(session: Session): Promise<Record<string, unknown>> {
	return session.call({ operation: "request_verification", expectedRevision: token(session), itemId: OBLIGATION })
}

async function selectDependent(session: Session): Promise<Record<string, unknown>> {
	return session.call({ operation: "select", expectedRevision: token(session), itemId: DEPENDENT })
}

/** Verify implementation A through the real model-facing route. */
async function verifyImplementationA(session: Session): Promise<void> {
	const verified = await requestVerification(session)
	expect(JSON.stringify(verified)).toContain("committed")
	expect(committedItem(session, OBLIGATION)?.state).toBe("verified")
	expect(applicabilityOf(session, OBLIGATION)).toBe("applicable")
}

describe("DEV-03 W5 — evidence applicability at the progression boundaries", () => {
	test("AC-01: an unchanged verified subject preserves current qualification", async () => {
		const workspace = committedWorkspace("dev03-w5-ac01-")
		const session = await openSession("ac01", workspace)
		await verifyImplementationA(session)

		const selection = await selectDependent(session)
		expect(selection.ok).toBe(true)
		expect(applicabilityOf(session, OBLIGATION)).toBe("applicable")
		expect(committedItem(session, OBLIGATION)?.state).toBe("verified")
	})

	test("AC-02/AC-03/AC-12: a moved subject invalidates current qualification and refuses dependent selection", async () => {
		const workspace = committedWorkspace("dev03-w5-ac02-")
		const session = await openSession("ac02", workspace)
		await verifyImplementationA(session)
		const history = committedItem(session, OBLIGATION)?.receipts

		commitFile(workspace, "subject.txt", "subject-v2\n", "implementation B")

		const selection = await selectDependent(session)
		expect(selection.ok).toBe(false)
		expect(applicabilityOf(session, OBLIGATION)).toBe("not_applicable:subject_advanced")
		// The HISTORICAL settlement is untouched: the withdrawal is not a reopen.
		expect(committedItem(session, OBLIGATION)?.state).toBe("verified")
		expect(committedItem(session, OBLIGATION)?.receipts).toEqual(history)
	})

	test("AC-04/AC-05: an ALREADY-selected dependent cannot bypass the withdrawn prerequisite", async () => {
		const workspace = committedWorkspace("dev03-w5-ac04-")
		const session = await openSession("ac04", workspace)
		await verifyImplementationA(session)

		// The dependent takes the quantum WHILE the credit is still current.
		const selected = await selectDependent(session)
		expect(selected.ok).toBe(true)

		// The subject then moves; the already-selected work cannot observe that by
		// itself, so the COMPLETION boundary must.
		commitFile(workspace, "subject.txt", "subject-v2\n", "implementation B")
		const completion = await session.binding.coordinator.evaluateCompletion()

		expect(applicabilityOf(session, OBLIGATION)).toBe("not_applicable:subject_advanced")
		expect(JSON.stringify(completion)).not.toContain("parent_completion_authorized")
		expect(JSON.stringify(modelOf(session).status)).not.toContain("completed")
	})

	test("AC-06: requalification against an implementation that still fails leaves it unqualified", async () => {
		const workspace = committedWorkspace("dev03-w5-ac06-")
		// The implementation never satisfies the oracle.
		commitFile(workspace, "subject.txt", "subject-v2\n", "an implementation the oracle rejects")
		const session = await openSession("ac06", workspace)

		const first = await requestVerification(session)
		expect(JSON.stringify(first)).toContain("committed")
		expect(committedItem(session, OBLIGATION)?.state).toBe("in_progress")
		// A genuine EXECUTED failure is recorded truthfully, and grants nothing.
		const executed = (
			Array.isArray(committedItem(session, OBLIGATION)?.receipts)
				? (committedItem(session, OBLIGATION)?.receipts as Array<Record<string, unknown>>)
				: []
		).filter((receipt) => receipt.source === "executed_check")
		expect(executed).toHaveLength(1)
		expect(executed[0]?.verdict).toBe("unverified")

		// A second attempt is admissible and still does not qualify it.
		const second = await requestVerification(session)
		expect(JSON.stringify(second)).toContain("committed")
		expect(committedItem(session, OBLIGATION)?.state).toBe("in_progress")
		const selection = await selectDependent(session)
		expect(selection.ok).toBe(false)
	})

	test("AC-11: a prior successful receipt replayed against a changed subject is rejected", async () => {
		const workspace = committedWorkspace("dev03-w5-ac11-")
		const session = await openSession("ac11", workspace)
		const coordinator = session.binding.coordinator
		const model = modelOf(session)

		const requested = await coordinator.requestVerification(OBLIGATION)
		expect(requested.kind).toBe("committed")
		const bound = bindObligationVerification({
			coordinator,
			taskId: String(model.taskId),
			sessionId: String(model.sessionId),
			itemId: OBLIGATION,
			workspaceRoot: workspace,
			check: authorizedCheck(),
		})
		expect(bound.kind).toBe("bound")
		if (bound.kind !== "bound") return

		// The execution genuinely PASSES on implementation A, so the receipt is
		// real evidence — of THIS subject.
		const receipt = await runBoundObligationQualification({
			binding: bound.binding,
			manager: session.authority.manager,
			workspaceRoot: workspace,
		})
		expect(receipt.outcome).toBe("pass")

		// The subject then moves BEFORE the receipt is consumed. The same genuine
		// receipt must not dispose of the obligation any more.
		commitFile(workspace, "subject.txt", "subject-v2\n", "implementation B")
		const settlement = await settleObligationFromExecutableEvidence({
			coordinator,
			binding: bound.binding,
			receipt,
			workspaceRoot: workspace,
		})
		expect(settlement.kind).toBe("refused")
		expect(settlement.kind === "refused" ? settlement.reason : "").toBe("subject_mismatch")
		expect(committedItem(session, OBLIGATION)?.state).not.toBe("verified")
	})

	test("AC-13: an unobservable subject fails closed, and restoration requalifies", async () => {
		const workspace = committedWorkspace("dev03-w5-ac13-")
		const session = await openSession("ac13", workspace)
		await verifyImplementationA(session)

		// The relevant input still exists but can no longer be OBSERVED. The host
		// must not read that as "unchanged", and must not treat it as a failing
		// predicate either: it fails closed with an explicit unobservability.
		fs.chmodSync(path.join(workspace, "subject.txt"), 0o000)
		const refused = await selectDependent(session)
		expect(refused.ok).toBe(false)
		expect(applicabilityOf(session, OBLIGATION)).toBe("not_applicable:subject_unobservable")

		// Restoration plus a fresh, genuine PASS restores current credit.
		fs.chmodSync(path.join(workspace, "subject.txt"), 0o644)
		const requalified = await requestVerification(session)
		expect(JSON.stringify(requalified)).toContain("committed")
		expect(applicabilityOf(session, OBLIGATION)).toBe("applicable")
		const admitted = await selectDependent(session)
		expect(admitted.ok).toBe(true)
	})

	test("AC-15: an UNRELATED committed mutation — the input-independence probe", async () => {
		const workspace = committedWorkspace("dev03-w5-ac15-")
		const session = await openSession("ac15", workspace)
		await verifyImplementationA(session)

		// A tracked file that is NOT in the authorized check's relevant inputs.
		commitFile(workspace, "notes.md", "# unrelated notes, edited\n", "unrelated documentation edit")

		const selection = await selectDependent(session)
		const applicability = applicabilityOf(session, OBLIGATION)

		// SELECTIVE PRESERVATION would require a sound dependency boundary. The
		// incumbent producer's source identity binds the committed tree, so an
		// unrelated commit IS inside it. This is therefore reported honestly as
		// CONSERVATIVE_INVALIDATION — the accepted outcome of this slice — and not
		// as selective invalidation the implementation cannot support.
		expect(applicability).toBe("not_applicable:subject_advanced")
		expect(selection.ok).toBe(false)
		// The historical settlement is still conserved.
		expect(committedItem(session, OBLIGATION)?.state).toBe("verified")
	})
})
