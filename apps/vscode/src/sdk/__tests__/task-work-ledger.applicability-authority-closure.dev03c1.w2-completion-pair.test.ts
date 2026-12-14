/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-03-C1 (DEV-03-C1, W2) — THE
 * COMPLETION COUNTERFACTUAL PAIR.
 *
 * WHAT THE DEV-03 MATRIX DID NOT ESTABLISH
 * ----------------------------------------
 * The delivered AC-04/AC-05 witness observed `evaluateCompletion()` refusing a
 * ledger whose selected dependent was still unfinished — an INDEPENDENT reason
 * to refuse. It therefore never established that STALE MANDATORY EVIDENCE
 * ALONE blocks an otherwise completion-eligible task.
 *
 * THE PAIR THIS ESTABLISHES
 * -------------------------
 * Two tasks that are IDENTICAL in every completion-relevant fact — the same
 * settled executable obligation, the same host-verified root, the same current
 * task-level qualification authority, the same policy — and differ in exactly
 * ONE: whether the committed subject still matches the evidence the obligation
 * settled on.
 *
 *   CONTROL  current evidence      -> parent_completion_authorized
 *   STALE    withdrawn evidence    -> completion REFUSED
 *
 * The stale arm is not refused for being unfinished, unqualified or
 * unobservable: every one of those facts is positively established in the
 * control arm of the same test.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. Real durable sidecar store, compiled
 * Elm kernel, real git working copy, real `CommandJobManager` child process for
 * the authorized executable predicate.
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import {
	TWL_ASSURANCE_HOST_VERIFICATION,
	TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
	TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
} from "../task-work-ledger/contracts"
import { declareAuthorizedLocalCheck, type TWLAuthorizedLocalCheck } from "../task-work-ledger/local-working-copy-qualification"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"
import { disposeTaskWorkLedgerBinding } from "../task-work-ledger/session-host"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const SAVED_SWITCH = process.env[LEDGER_SWITCH]
const SAVED_SANDBOX = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
const SAVED_CLINE_DIR = process.env.CLINE_DIR

const OBLIGATION = "behaviour"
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

function committedWorkspace(prefix: string): string {
	const root = tempDir(prefix)
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev03c1-w2p@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV-03-C1 W2 pair"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	fs.writeFileSync(path.join(root, "check.js"), ORACLE_SOURCE)
	fs.writeFileSync(path.join(root, "subject.txt"), "subject-v1\n")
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
		checkId: "dev03c1-w2p-check",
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
	readonly workspace: string
}

async function openSession(label: string): Promise<Session> {
	const workspace = committedWorkspace(`dev03c1-w2p-${label}-`)
	const sessionsDir = tempDir(`dev03c1-w2p-${label}-sessions-`)
	process.env.CLINE_DIR = path.join(sessionsDir, "cline")
	const executionManager = manager()
	const authorized = authorizedCheck()
	const binding = await openTaskWorkLedgerForSession({
		enabled: true,
		sessionId: `dev03c1-w2p-${label}`,
		taskId: `dev03c1-w2p-${label}`,
		objective: "Carry out the requested engineering task and report what was observed.",
		// The root obligation is HOST-OBSERVABLE, so both arms can hold the root's
		// settlement FIXED.
		completionCondition: CONDITION,
		sessionsDir,
		workspaceRoots: [workspace],
		qualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
		rootAssurance: TWL_ASSURANCE_HOST_VERIFICATION,
		items: [
			{
				itemId: OBLIGATION,
				title: "The mandatory behavioural obligation",
				verificationCondition: CONDITION,
				assuranceRequirement: "executable_verification",
			},
		],
		executableVerification: {
			manager: executionManager,
			workspaceRoot: workspace,
			checkFor: (itemId: string) => (itemId === OBLIGATION ? authorized : null),
		},
	})
	expect(binding).not.toBeNull()
	const attached = binding as TaskWorkLedgerSessionBinding
	openedSessions.add(attached.taskId)
	return { binding: attached, workspace }
}

/**
 * Establish every fact that makes the task COMPLETION-ELIGIBLE — positively, in
 * BOTH arms: the executable obligation is genuinely settled by an authorized
 * child process, the root obligation is genuinely host-verified, and the
 * task-level qualification authority is CURRENT with a passing observation.
 */
async function makeCompletionEligible(session: Session): Promise<void> {
	const coordinator = session.binding.coordinator
	expect((await coordinator.verifyItem(OBLIGATION)).kind).toBe("committed")
	expect((await coordinator.verifyItem("root")).kind).toBe("committed")
	expect(
		(
			await coordinator.recordQualificationEvidence({
				predicateId: "dev03c1-w2p-check",
				predicateDefinitionDigest: AUTHORIZED_ORACLE_DIGEST,
				subjectDigest: AUTHORIZED_ORACLE_DIGEST,
				oracleDigest: AUTHORIZED_ORACLE_DIGEST,
				invocationId: "dev03c1-w2p-invocation",
				producerIdentity: "dev03c1-w2p-host",
				outcome: "pass",
			})
		).kind,
	).toBe("committed")
}

function itemOf(session: Session, itemId: string): Record<string, unknown> | undefined {
	const items = session.binding.coordinator.model().items as unknown as Array<Record<string, unknown>>
	return items.find((candidate) => candidate.itemId === itemId)
}

describe("DEV-03-C1 W2 — completion counterfactual pair", () => {
	test("CONTROL: an otherwise completion-eligible task with CURRENT mandatory evidence is authorized", async () => {
		const session = await openSession("control")
		await makeCompletionEligible(session)

		const completion = await session.binding.coordinator.evaluateCompletion()
		// The control arm is what makes the pair meaningful: every non-evidence
		// reason to refuse has been removed and observed.
		expect(JSON.stringify(completion)).toContain("parent_completion_authorized")
		expect(String(itemOf(session, OBLIGATION)?.qualificationApplicability)).toBe("applicable")
	})

	test("STALE: the identical task with WITHDRAWN mandatory evidence is refused", async () => {
		const session = await openSession("stale")
		await makeCompletionEligible(session)

		// The ONLY difference from the control arm.
		commitFile(session.workspace, "subject.txt", "subject-v2\n", "implementation B")

		const completion = await session.binding.coordinator.evaluateCompletion()
		expect(JSON.stringify(completion)).not.toContain("parent_completion_authorized")
		// The stale evidence is the discriminator: the settlement's current
		// authority is withdrawn, while its HISTORY is conserved.
		expect(String(itemOf(session, OBLIGATION)?.qualificationApplicability)).not.toBe("applicable")
		expect(itemOf(session, OBLIGATION)?.state).toBe("verified")
	})
})
