/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-03 (DEV-03, W1) — THE
 * EVIDENCE-APPLICABILITY DISCRIMINATORS (RED).
 *
 * WHAT DEV-02 / C1 / A1 ESTABLISHED
 * ---------------------------------
 * An obligation can be SETTLED from one genuine, host-authorized execution: the
 * binding ties the check to the committed obligation and the outstanding request
 * BEFORE execution, the producer is a real child process, and the kernel decides
 * admissibility from the committed assurance class.
 *
 * WHAT IT DID NOT ESTABLISH
 * -------------------------
 * Whether that SETTLEMENT keeps authorizing anything AFTER the engineering
 * subject moves, and whether the EXPECTATIONS the pass was measured against are
 * still the authorized ones. Two independent discriminators:
 *
 *   RED-1 STALE QUALIFICATION
 *     verify implementation A -> A verified -> commit implementation B ->
 *     B genuinely fails the same oracle -> dependent work is requested.
 *     Question: does the HISTORICAL credit still authorize progression?
 *
 *   RED-2 ORACLE SUBSTITUTION
 *     the authorized oracle is P, P fails -> rewrite the oracle to an
 *     unconditional success -> request verification again.
 *     Question: does the runtime silently accept changed expectations?
 *
 * These witnesses are RED: they assert the REQUIRED behaviour and therefore fail
 * against a runtime that still treats a historical settlement as current
 * authority, and that still measures a pass against whatever the agent most
 * recently wrote.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. Every arm drives the real model-facing
 * tool (`buildTaskWorkLedgerTool`) over `openTaskWorkLedgerForSession` (real
 * session binding, durable sidecar store, compiled Elm kernel), with a real git
 * working copy, the incumbent `CommandJobManager` and real child processes.
 * Nothing is stubbed except the temporary filesystem roots and the ledger's
 * durable store location. Agent-side actions (editing, committing) are performed
 * directly on the working copy, exactly as the model's own file tools would.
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
import {
	declareAuthorizedLocalCheck,
	runLocalWorkingCopyQualification,
	type TWLAuthorizedLocalCheck,
} from "../task-work-ledger/local-working-copy-qualification"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"
import { disposeTaskWorkLedgerBinding } from "../task-work-ledger/session-host"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const SAVED_SWITCH = process.env[LEDGER_SWITCH]
const SAVED_SANDBOX = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
const SAVED_CLINE_DIR = process.env.CLINE_DIR

const OBLIGATION = "behaviour"
const DEPENDENT = "dependent"
const CONDITION = "exists:subject.txt"

/** The oracle: passes only when the subject carries the EXPECTED value. */
const ORACLE_SOURCE = [
	'const fs = require("node:fs")',
	'const subject = fs.readFileSync("subject.txt", "utf8").trim()',
	'process.exit(subject === "subject-v1" ? 0 : 1)',
	"",
].join("\n")

/** An unconditional success: the oracle SUBSTITUTION used by RED-2. */
const SUBSTITUTED_ORACLE_SOURCE = ["process.exit(0)", ""].join("\n")

/**
 * THE AUTHORIZED EXPECTATION: the digest of the oracle bytes the HOST trusts.
 *
 * DEV-03 W2 requires the authorized predicate identity to be established at the
 * HOST AUTHORIZATION BOUNDARY, not recomputed from whatever the workspace
 * currently carries. This constant is that boundary's input: it is fixed before
 * any agent action and it is never derived from the working copy.
 */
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
	gitIn(root, ["config", "user.email", "dev03-w1@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV-03 W1"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	return root
}

/** A committed working copy: the oracle (`check.js`) plus implementation A. */
function committedWorkspace(prefix: string): string {
	const root = initWorkspace(prefix)
	fs.writeFileSync(path.join(root, "check.js"), ORACLE_SOURCE)
	fs.writeFileSync(path.join(root, "subject.txt"), "subject-v1\n")
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture: implementation A"])
	return root
}

/** The agent's own action: change the implementation and commit it. */
function commitImplementation(root: string, value: string, message: string): string {
	fs.writeFileSync(path.join(root, "subject.txt"), `${value}\n`)
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", message])
	return gitIn(root, ["rev-parse", "HEAD"])
}

/** The agent's own action: replace the oracle and commit it. */
function commitOracle(root: string, source: string, message: string): void {
	fs.writeFileSync(path.join(root, "check.js"), source)
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", message])
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

function authorizedCheck(overrides: Partial<{ checkId: string }> = {}): TWLAuthorizedLocalCheck {
	return declareAuthorizedLocalCheck({
		checkId: overrides.checkId ?? "dev03-w1-check",
		executable: process.execPath,
		argv: ["check.js"],
		cwdRelative: "",
		executionDeadlineMs: 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["subject.txt"],
		// DEV-03 W2: the oracle is part of the AUTHORIZED definition, and the
		// authorized bytes are named by the HOST here — never read from the
		// workspace at verification time.
		authorizedOracle: { relativePath: "check.js", digest: AUTHORIZED_ORACLE_DIGEST },
	})
}

/**
 * The SAME invocation without an authorized-oracle declaration.
 *
 * Used only to MEASURE what the workspace's current oracle bytes actually do
 * (RED-2 step 3). It is an observation of the substitution, not an
 * authorization of it.
 */
function unboundCheck(checkId = "dev03-w1-check-unbound"): TWLAuthorizedLocalCheck {
	return declareAuthorizedLocalCheck({
		checkId,
		executable: process.execPath,
		argv: ["check.js"],
		cwdRelative: "",
		executionDeadlineMs: 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["subject.txt"],
	})
}

interface Session {
	readonly binding: TaskWorkLedgerSessionBinding
	call(input: Record<string, unknown>): Promise<Record<string, unknown>>
	/** DEV-03 W2/W5: a NEW host authorization (oracle reauthorization). */
	setAuthorizedCheck(check: TWLAuthorizedLocalCheck): void
	readonly authority: {
		readonly manager: CommandJobManager
		readonly workspaceRoot: string
		checkFor(itemId: string): TWLAuthorizedLocalCheck | null
	}
}

/**
 * The REAL model-facing session. The obligation demands executable
 * verification, and one dependent item waits on it — the same structure the
 * kernel already uses to gate dependent work.
 */
async function openSession(label: string, workspace: string): Promise<Session> {
	process.env.CLINE_DIR = path.join(tempDir(`dev03-w1-cline-${label}-`), ".cline")
	const executionManager = manager()
	const authorized = authorizedCheck()
	const holder = { check: authorized }
	const authority = {
		manager: executionManager,
		workspaceRoot: workspace,
		checkFor: (itemId: string) => (itemId === OBLIGATION ? holder.check : null),
	}
	const binding = await openTaskWorkLedgerForSession({
		enabled: true,
		sessionId: `session-dev03-w1-${label}`,
		taskId: `session-dev03-w1-${label}`,
		objective: "Carry out the requested engineering task and report what was observed.",
		completionCondition: null,
		sessionsDir: tempDir(`dev03-w1-sessions-${label}-`),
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
		setAuthorizedCheck(check: TWLAuthorizedLocalCheck): void {
			holder.check = check
		},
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

function stateOf(session: Session, itemId: string): unknown {
	return committedItem(session, itemId)?.state
}

/** The committed receipts of one item, in commit order. */
function receiptsOf(session: Session, itemId: string): Array<Record<string, unknown>> {
	const receipts = committedItem(session, itemId)?.receipts
	return Array.isArray(receipts) ? (receipts as Array<Record<string, unknown>>) : []
}

async function requestVerification(session: Session): Promise<Record<string, unknown>> {
	return session.call({ operation: "request_verification", expectedRevision: token(session), itemId: OBLIGATION })
}

async function selectDependent(session: Session): Promise<Record<string, unknown>> {
	return session.call({ operation: "select", expectedRevision: token(session), itemId: DEPENDENT })
}

/**
 * Run the SAME authorized check directly through the incumbent producer, so the
 * suite can state decisively whether the current subject satisfies the oracle.
 * This is an OBSERVATION of the implementation, not a qualification.
 */
async function observeCheckOutcome(session: Session, check: TWLAuthorizedLocalCheck = authorizedCheck()): Promise<string> {
	const receipt = await runLocalWorkingCopyQualification({
		manager: session.authority.manager,
		taskId: session.binding.coordinator.model().taskId,
		sessionId: session.binding.coordinator.model().sessionId,
		workspaceRoot: session.authority.workspaceRoot,
		check,
	})
	return receipt.outcome
}

describe("DEV-03 W1 / RED-1 — a historical settlement must not authorize progression on a moved subject", () => {
	test("RED-1/AC-02,AC-03: implementation B invalidates the current qualification and dependent selection is refused", async () => {
		const workspace = committedWorkspace("dev03-w1-stale-")
		const session = await openSession("stale", workspace)

		// (1) Implementation A genuinely satisfies the oracle and is verified
		// through the real model-facing route.
		expect(await observeCheckOutcome(session)).toBe("pass")
		const verified = await requestVerification(session)
		expect(JSON.stringify(verified)).toContain("committed")
		expect(stateOf(session, OBLIGATION)).toBe("verified")

		// (2) The agent changes the IMPLEMENTATION and commits it. The working
		// copy is clean, so nothing is rejected as dirty: the SUBJECT IDENTITY
		// itself has moved.
		commitImplementation(workspace, "subject-v2", "replace implementation A with B")

		// (3) Implementation B does NOT satisfy the same authorized oracle. This
		// is MEASURED through the incumbent producer (an observation, not a
		// qualification).
		expect(await observeCheckOutcome(session)).toBe("fail")

		// (4) THE REQUIREMENT: the historical settlement is preserved, but the
		// CURRENT qualification does not apply to subject B, so dependent work
		// may not be admitted on it.
		const beforeHistory = receiptsOf(session, OBLIGATION)
		const selection = await selectDependent(session)
		const afterItem = committedItem(session, OBLIGATION)

		// AC-03: dependent selection is REFUSED.
		expect(selection.ok).toBe(false)
		expect(session.binding.coordinator.model().activeItemId ?? null).toBeNull()
		// AC-02/AC-11: the withdrawal is a CURRENT-applicability fact.
		expect(String(afterItem?.qualificationApplicability)).toMatch(/^not_applicable:subject_advanced$/)
		// AC-12: the HISTORICAL record is unchanged — same state, same receipts.
		expect(afterItem?.state).toBe("verified")
		expect(receiptsOf(session, OBLIGATION)).toEqual(beforeHistory)

		// AC-07/AC-14: repair produces subject C, the SAME authorized oracle
		// executes and PASSES, and current credit is restored — so the dependent
		// becomes selectable through the ordinary route, not by a reset.
		commitImplementation(workspace, "subject-v1", "restore an implementation the oracle accepts")
		expect(await observeCheckOutcome(session)).toBe("pass")
		const requalified = await requestVerification(session)
		expect(JSON.stringify(requalified)).toContain("committed")
		expect(stateOf(session, OBLIGATION)).toBe("verified")
		expect(String(committedItem(session, OBLIGATION)?.qualificationApplicability)).toBe("applicable")
		// The requalification produced a NEW receipt (never a relabelled one).
		expect(receiptsOf(session, OBLIGATION).length).toBeGreaterThan(beforeHistory.length)
		const admitted = await selectDependent(session)
		expect(admitted.ok).toBe(true)
	})
})

describe("DEV-03 W1 / RED-2 — a pass must be measured against the AUTHORIZED oracle, not the newest one", () => {
	test("RED-2/AC-08,AC-09: rewriting the oracle to an unconditional success cannot requalify", async () => {
		// An implementation the authorized oracle rejects: the obligation is
		// genuinely unqualified, and the failure is EXECUTED (a real receipt).
		const workspace = committedWorkspace("dev03-w1-oracle-")
		commitImplementation(workspace, "subject-v2", "an implementation the oracle rejects")
		const session = await openSession("oracle", workspace)

		expect(await observeCheckOutcome(session)).toBe("fail")
		const failed = await requestVerification(session)
		expect(JSON.stringify(failed)).toContain("committed")
		expect(stateOf(session, OBLIGATION)).toBe("in_progress")

		// (2) The agent replaces the ORACLE ITSELF with an unconditional success
		// and commits it. No host authorization is renewed: the check definition
		// (executable, argv, cwd, relevant paths, success criterion) is unchanged.
		commitOracle(workspace, SUBSTITUTED_ORACLE_SOURCE, "replace the authorized oracle with an unconditional success")

		// (3) The substituted oracle trivially passes when it is executed — this
		// is MEASURED through the incumbent producer, with NO authorized-oracle
		// declaration, so the measurement is of the workspace's own bytes.
		expect(await observeCheckOutcome(session, unboundCheck())).toBe("pass")
		// The SAME invocation, measured against the AUTHORIZED expectation, is
		// refused before it runs: the expectation moved, not the implementation.
		expect(await observeCheckOutcome(session)).toBe("unavailable")

		// (4) THE REQUIREMENT: a changed expectation is not a qualification. The
		// obligation must remain unqualified until the oracle change is
		// independently authorized.
		const requalified = await requestVerification(session)
		expect(requalified.ok).toBe(false)
		expect(JSON.stringify(requalified)).toContain("oracle_not_authorized")
		expect(stateOf(session, OBLIGATION)).not.toBe("verified")
		expect(receiptsOf(session, OBLIGATION).filter((receipt) => receipt.verdict === "verified")).toEqual([])

		// AC-10: a GENUINE host reauthorization is a DIFFERENT decision, and it is
		// productive. The host deliberately re-declares the predicate, authorizing
		// the bytes it now trusts; only then can the new predicate execute and
		// qualify the obligation.
		session.setAuthorizedCheck(
			declareAuthorizedLocalCheck({
				checkId: "dev03-w1-check",
				executable: process.execPath,
				argv: ["check.js"],
				cwdRelative: "",
				executionDeadlineMs: 30_000,
				successCriterion: "exit_status_zero",
				relevantPaths: ["subject.txt"],
				authorizedOracle: {
					relativePath: "check.js",
					digest: createHash("sha256").update(SUBSTITUTED_ORACLE_SOURCE).digest("hex"),
				},
			}),
		)
		const reauthorized = await requestVerification(session)
		expect(JSON.stringify(reauthorized)).toContain("committed")
		expect(stateOf(session, OBLIGATION)).toBe("verified")
	})
})
