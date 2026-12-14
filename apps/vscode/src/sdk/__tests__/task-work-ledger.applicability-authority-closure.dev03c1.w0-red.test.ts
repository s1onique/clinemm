/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-03-C1 (DEV-03-C1, W0) — THE
 * APPLICABILITY-AUTHORITY REPRODUCTION DISCRIMINATORS (RED).
 *
 * THE FINDINGS THIS FILE REPRODUCES
 * ---------------------------------
 *   F1  Reconciliation is skipped whenever the task's executable-verification
 *       authority is absent — even for a committed obligation whose assurance
 *       class REQUIRES executable evidence. A restored task therefore keeps
 *       CURRENT credit for evidence it can no longer observe or re-establish.
 *   F2  A detected lapse is not a committed revocation: the reconciliation
 *       discards the outcome of the withdrawal transition, so a persistence
 *       failure leaves the stale credit in force and progression continues.
 *
 * THE DISCRIMINATORS
 * ------------------
 *   RED-1  A previously verified executable obligation is restored WITHOUT the
 *          configured authority. Dependent selection must NOT be released on
 *          that historical settlement.
 *
 *   RED-2  A stale subject is detected, but the revocation's durable write
 *          fails EXACTLY ONCE. The withdrawal must not be silently skipped:
 *          selection must not commit on credit that was never revoked.
 *
 *   RED-4  The same authority-loss condition observed at the OTHER progression
 *          boundary: terminal completion. The restored obligation must not keep
 *          current applicability merely because the authority disappeared.
 *
 * These witnesses assert the REQUIRED behaviour, so against the DEV-03 runtime
 * they are expected to FAIL (RED). A witness that PASSES is reported as
 * NOT_REPRODUCED and conserved as an effective incumbent protection.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. Real session binding, real durable
 * sidecar store, compiled Elm kernel, real git working copy, real
 * `CommandJobManager` child processes and the real model-facing tool.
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
import { SidecarTWLSnapshotStore, type TWLSnapshotStore } from "../task-work-ledger/snapshot-store"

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

function committedWorkspace(prefix: string): string {
	const root = tempDir(prefix)
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev03c1-w0@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV-03-C1 W0"])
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
		checkId: "dev03c1-w0-check",
		executable: process.execPath,
		argv: ["check.js"],
		cwdRelative: "",
		executionDeadlineMs: 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["subject.txt"],
		authorizedOracle: { relativePath: "check.js", digest: AUTHORIZED_ORACLE_DIGEST },
	})
}

interface Authority {
	readonly manager: CommandJobManager
	readonly workspaceRoot: string
	checkFor(itemId: string): TWLAuthorizedLocalCheck | null
}

interface Session {
	readonly binding: TaskWorkLedgerSessionBinding
	call(input: Record<string, unknown>): Promise<Record<string, unknown>>
	readonly authority: Authority | undefined
}

interface OpenRequest {
	readonly workspace: string
	readonly sessionsDir: string
	/** The exact task/session identity. Reused to RESTORE a durable ledger. */
	readonly identity: string
	readonly withAuthority: boolean
	readonly store?: TWLSnapshotStore
}

async function openSession(request: OpenRequest): Promise<Session> {
	process.env.CLINE_DIR = path.join(request.sessionsDir, "cline")
	const executionManager = manager()
	const authorized = authorizedCheck()
	const authority: Authority | undefined = request.withAuthority
		? {
				manager: executionManager,
				workspaceRoot: request.workspace,
				checkFor: (itemId: string) => (itemId === OBLIGATION ? authorized : null),
			}
		: undefined
	const binding = await openTaskWorkLedgerForSession({
		enabled: true,
		sessionId: request.identity,
		taskId: request.identity,
		objective: "Carry out the requested engineering task and report what was observed.",
		completionCondition: null,
		sessionsDir: request.sessionsDir,
		store: request.store,
		workspaceRoots: [request.workspace],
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

async function verifyObligation(session: Session): Promise<void> {
	const verified = await session.call({
		operation: "request_verification",
		expectedRevision: token(session),
		itemId: OBLIGATION,
	})
	expect(JSON.stringify(verified)).toContain("committed")
	expect(committedItem(session, OBLIGATION)?.state).toBe("verified")
	expect(applicabilityOf(session, OBLIGATION)).toBe("applicable")
}

/**
 * A store that fails EXACTLY ONE durable write after it is armed.
 *
 * This is the F2 discriminator: the detected lapse is real, so the withdrawal
 * transition is requested; only its PERSISTENCE fails. The next transition (the
 * dependent selection) must not ride in on the un-revoked credit.
 */
function oneShotFailingStore(sessionsDir: string): {
	readonly store: TWLSnapshotStore
	readonly failures: () => number
	arm(): void
} {
	const inner = new SidecarTWLSnapshotStore(sessionsDir)
	let armed = false
	let failures = 0
	const store: TWLSnapshotStore = {
		read: (sessionId) => inner.read(sessionId),
		write: (snapshot) => {
			// Fail ONLY the durable write that would COMMIT the withdrawn current
			// authority, so the failure is attributable to the revocation itself
			// and not to the transition that follows it.
			if (armed && JSON.stringify(snapshot).includes("not_applicable")) {
				armed = false
				failures += 1
				throw new Error("injected revocation persistence failure")
			}
			return inner.write(snapshot)
		},
		hasInitializationMarker: (sessionId) => inner.hasInitializationMarker?.(sessionId) ?? false,
		claim: (sessionId) => inner.claim?.(sessionId),
		release: (sessionId) => inner.release?.(sessionId),
	}
	return {
		store,
		failures: () => failures,
		arm() {
			armed = true
		},
	}
}

describe("DEV-03-C1 W0 — applicability authority reproduction", () => {
	test("RED-1: a restored executable obligation without authority cannot release dependent work", async () => {
		const workspace = committedWorkspace("dev03c1-w0-red1-")
		const sessionsDir = tempDir("dev03c1-w0-red1-sessions-")
		const identity = "dev03c1-w0-red1"

		const first = await openSession({ workspace, sessionsDir, identity, withAuthority: true })
		await verifyObligation(first)
		first.binding.dispose()
		openedSessions.delete(identity)

		// RESTORED WITHOUT THE CONFIGURED AUTHORITY: the task can no longer
		// observe, and can no longer re-establish, the executable evidence the
		// committed obligation requires. The subject genuinely moved.
		const restored = await openSession({ workspace, sessionsDir, identity, withAuthority: false })
		expect(restored.binding.coordinator.restored).toBe(true)
		commitFile(workspace, "subject.txt", "subject-v2\n", "implementation B")

		const selection = await restored.call({ operation: "select", expectedRevision: token(restored), itemId: DEPENDENT })
		expect(applicabilityOf(restored, OBLIGATION)).not.toBe("applicable")
		expect(selection.ok).toBe(false)
	})

	test("RED-2: a failed revocation persistence cannot permit selection on withdrawn credit", async () => {
		const workspace = committedWorkspace("dev03c1-w0-red2-")
		const sessionsDir = tempDir("dev03c1-w0-red2-sessions-")
		const failing = oneShotFailingStore(sessionsDir)

		const session = await openSession({
			workspace,
			sessionsDir,
			identity: "dev03c1-w0-red2",
			withAuthority: true,
			store: failing.store,
		})
		await verifyObligation(session)

		// The subject moves, so the lapse IS detected at selection.
		commitFile(workspace, "subject.txt", "subject-v2\n", "implementation B")

		// The withdrawal's durable write fails exactly once.
		failing.arm()
		const selection = await session.call({ operation: "select", expectedRevision: token(session), itemId: DEPENDENT })

		// The injected failure must have hit the WITHDRAWAL's own durable write,
		// or this witness has not reached the boundary it claims to exercise.
		expect(failing.failures()).toBe(1)
		// A detected lapse is not a committed revocation: selection must not
		// commit while the credit was never withdrawn.
		expect(selection.ok).toBe(false)
		expect(applicabilityOf(session, OBLIGATION)).not.toBe("applicable")
	})

	test("C1-09: a FOREIGN working copy cannot inherit the settlement's current applicability", async () => {
		const workspaceA = committedWorkspace("dev03c1-w3-ws-a-")
		const workspaceB = committedWorkspace("dev03c1-w3-ws-b-")
		const sessionsDir = tempDir("dev03c1-w3-ws-sessions-")
		const identity = "dev03c1-w3-ws"

		const first = await openSession({ workspace: workspaceA, sessionsDir, identity, withAuthority: true })
		await verifyObligation(first)
		first.binding.dispose()
		openedSessions.delete(identity)

		// The SAME session identity is re-opened against a DIFFERENT authorized
		// working copy carrying IDENTICAL source. The workspace identity the
		// settlement was authorized against must not be inherited by it.
		const foreign = await openSession({ workspace: workspaceB, sessionsDir, identity, withAuthority: true })

		const selection = await foreign.call({ operation: "select", expectedRevision: token(foreign), itemId: DEPENDENT })
		expect(applicabilityOf(foreign, OBLIGATION)).not.toBe("applicable")
		expect(selection.ok).toBe(false)
	})

	test("RED-4: completion cannot rest on a restored obligation whose authority is gone", async () => {
		const workspace = committedWorkspace("dev03c1-w0-red4-")
		const sessionsDir = tempDir("dev03c1-w0-red4-sessions-")
		const identity = "dev03c1-w0-red4"

		const first = await openSession({ workspace, sessionsDir, identity, withAuthority: true })
		await verifyObligation(first)
		first.binding.dispose()
		openedSessions.delete(identity)

		const restored = await openSession({ workspace, sessionsDir, identity, withAuthority: false })
		expect(restored.binding.coordinator.restored).toBe(true)
		commitFile(workspace, "subject.txt", "subject-v2\n", "implementation B")

		await restored.binding.coordinator.evaluateCompletion()

		// The COMPLETION boundary must reach the same conclusion as SELECTION:
		// unavailable authority is a lapse, not an exemption.
		expect(applicabilityOf(restored, OBLIGATION)).not.toBe("applicable")
	})
})
