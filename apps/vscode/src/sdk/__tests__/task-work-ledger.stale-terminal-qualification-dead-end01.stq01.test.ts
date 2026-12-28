/**
 * ACT-CLINEMM-TWL-STALE-TERMINAL-QUALIFICATION-DEAD-END-01 (W1/W2) — THE
 * INCIDENT-SHAPED REGRESSION AND ITS DISCRIMINATORS.
 *
 * THE DEFECT: `taskWorkLedgerCompletionGate()` refuses completion while the
 * host has recorded that a STALE qualification authority could not be REVOKED.
 * That veto is correct and fail-closed. What was missing is its TERMINATION:
 * when the committed ledger has ALREADY terminally completed, the kernel
 * refuses every later transition (`terminal_ledger_frozen`), so the stale
 * credit can never be revoked and a fresh qualification can never be committed.
 * The veto then held completion for ever and the runtime re-prompted forever.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. Nothing in the production path is
 * substituted: the PASS comes from a genuine local execution, the terminal
 * status from the kernel's own `authorize_parent_completion` and the refusal
 * from the real frozen kernel.
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import {
	bindSessionExecutionPolicy,
	clearSessionExecutionPolicy,
	resolveEffectiveExecutionPolicy,
} from "../task-work-ledger/activation-policy"
import { decideWorkPlaneAdmission, TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX } from "../task-work-ledger/before-tool-admission"
import {
	decideStaleTerminalQualification,
	TWL_STALE_TERMINAL_QUALIFICATION_REASON,
} from "../task-work-ledger/completion-hold-dead-end"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import { declareAuthorizedLocalCheck } from "../task-work-ledger/local-working-copy-qualification"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	setOutstandingTerminalObservationProvider,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"
import { twlSnapshotPath } from "../task-work-ledger/snapshot-store"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const SEMANTIC_SWITCH = "CLINEMM_TWL_SEMANTIC_ATTESTATION"
const ADMISSION_SWITCH = "CLINEMM_TWL_WORK_PLANE_ADMISSION"
const DEAD_END_SWITCH = "CLINEMM_TWL_COMPLETION_HOLD_DEAD_END"

const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const openedSessions = new Set<string>()
const saved: Record<string, string | undefined> = {}
const savedSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
const savedClineDir = process.env.CLINE_DIR

beforeEach(() => {
	for (const key of [LEDGER_SWITCH, SEMANTIC_SWITCH, ADMISSION_SWITCH, DEAD_END_SWITCH]) {
		saved[key] = process.env[key]
		delete process.env[key]
	}
	process.env[LEDGER_SWITCH] = "1"
	process.env[SEMANTIC_SWITCH] = "1"
	process.env[ADMISSION_SWITCH] = "1"
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	setOutstandingTerminalObservationProvider(undefined)
})

afterEach(() => {
	setOutstandingTerminalObservationProvider(undefined)
	for (const sessionId of openedSessions) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that already failed closed must not mask the assertion.
		}
		try {
			clearSessionExecutionPolicy(sessionId)
		} catch {
			// The policy binding is already gone.
		}
	}
	openedSessions.clear()
	while (managers.length > 0) managers.pop()?.dispose()
	while (tempRoots.length > 0) {
		fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
	}
	for (const [key, value] of Object.entries(saved)) {
		if (value === undefined) delete process.env[key]
		else process.env[key] = value
	}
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

const CHECK_ORACLE = [
	'import assert from "node:assert/strict"',
	'import { add } from "./add.mjs"',
	"assert.equal(add(2, 2), 4)",
	"",
].join("\n")

function makeWorkspace(): string {
	const root = tempDir("stq01-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "stq01@example.invalid"])
	gitIn(root, ["config", "user.name", "STQ01"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	fs.writeFileSync(path.join(root, "check.mjs"), CHECK_ORACLE)
	fs.writeFileSync(path.join(root, "add.mjs"), "export function add(a, b) {\n\treturn a + b\n}\n")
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
		checkId: "stq01-add",
		executable: process.execPath,
		argv: ["check.mjs"],
		cwdRelative: "",
		executionDeadlineMs: 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["subject.txt", "add.mjs", "check.mjs"],
	})
}

async function openHostSession(input: { readonly sessionId: string; readonly workspace: string }) {
	process.env.CLINE_DIR = path.join(tempDir("stq01-cline-"), ".cline")
	bindSessionExecutionPolicy(input.sessionId, resolveEffectiveExecutionPolicy({}))
	const sessionsDir = tempDir("stq01-sessions-")
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId: input.sessionId,
		objective: "Carry out the requested engineering task and report what was observed.",
		mode: "act",
		sessionsDir,
		workspaceRoots: [input.workspace],
		qualificationExecutor: manager(),
		taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED as never,
		localQualificationContract: { check: localCheck(), requiredAssurance: "LOCAL_ENGINEERING_CHECK" },
	})
	expect(binding).not.toBeNull()
	openedSessions.add(input.sessionId)
	return { binding: binding as NonNullable<typeof binding>, sessionsDir }
}

async function settleRoot(binding: { coordinator: any }, label: string): Promise<void> {
	expect((await binding.coordinator.requestVerification("root")).kind).toBe("committed")
	const attested = await binding.coordinator.attestSemanticCompletion({
		itemId: "root",
		attestationId: `att-stq01-${label}`,
		account: "the requested engineering work was carried out and the result reported",
		evidenceRefs: ["subject.txt"],
	} as never)
	expect(attested.kind).toBe("committed")
}

function modelOf(binding: { coordinator: { model(): unknown } }): Record<string, any> {
	return binding.coordinator.model() as unknown as Record<string, any>
}

function authoritySubjectDigest(binding: { coordinator: { model(): unknown } }): string | undefined {
	const authority = modelOf(binding).qualificationAuthority as { subjectDigest?: string } | null | undefined
	return authority?.subjectDigest
}

function digestOf(file: string): string {
	return createHash("sha256").update(fs.readFileSync(file)).digest("hex")
}

type GateResult = string | { readonly terminate: true; readonly reason: string } | undefined

function describeGate(result: GateResult): { kind: "permitted" | "hold" | "terminate"; text: string } {
	if (result === undefined) return { kind: "permitted", text: "" }
	if (typeof result === "string") return { kind: "hold", text: result }
	return { kind: "terminate", text: result.reason }
}

/**
 * R01 — THE EXACT INCIDENT-SHAPED TRAJECTORY: a genuine local PASS for subject
 * A, committed terminal completion, real git advancement to B, and the next
 * completion rejection must reach a TRUTHFUL UNQUALIFIED TERMINATION.
 */
describe("STQ-01 R01 — stale unrevocable qualification authority on a terminal ledger", () => {
	test("R01/G01: the terminal stale veto terminates truthfully instead of re-prompting", async () => {
		const workspace = makeWorkspace()
		const sessionId = "session-stq01-r01"
		const { binding, sessionsDir } = await openHostSession({ sessionId, workspace })
		await settleRoot(binding, "r01")

		// (1) THE GENUINE PASS: the gate executes the authorized local check in
		// the real working copy and consumes the receipt through the kernel.
		const first = describeGate(await taskWorkLedgerCompletionGate(sessionId))
		expect(first.kind, first.text).toBe("permitted")
		const subjectA = authoritySubjectDigest(binding)
		expect(subjectA).toBeDefined()
		expect(modelOf(binding).qualificationAuthority?.outcome).toBe("pass")

		// (2) THE COMMITTED TERMINAL COMPLETION: the kernel's own disposition.
		expect(modelOf(binding).status.kind).toBe("terminal")
		expect(modelOf(binding).status.disposition).toBe("completed")

		const headA = gitIn(workspace, ["rev-parse", "HEAD"])
		const treeA = gitIn(workspace, ["rev-parse", "HEAD^{tree}"])
		const revisionA = modelOf(binding).revision
		const snapshotPath = twlSnapshotPath(sessionsDir, sessionId)
		const persistedBefore = fs.readFileSync(snapshotPath)

		// (3) THE REAL SUBJECT ADVANCEMENT — every relevant file byte is
		// UNCHANGED; only the repository HEAD advances.
		const addBefore = digestOf(path.join(workspace, "add.mjs"))
		fs.writeFileSync(path.join(workspace, "integration-advance.txt"), "concurrent repository advance\n")
		gitIn(workspace, ["add", "integration-advance.txt"])
		gitIn(workspace, ["commit", "-qm", "concurrent repository advance"])
		expect(digestOf(path.join(workspace, "add.mjs"))).toBe(addBefore)
		expect(gitIn(workspace, ["rev-parse", "HEAD"])).not.toBe(headA)
		expect(gitIn(workspace, ["rev-parse", "HEAD^{tree}"])).not.toBe(treeA)

		// (4) THE NEXT COMPLETION REJECTION. The real local applicability check
		// observes the advancement and attempts withdrawal; the real frozen
		// kernel refuses it and the host records the session-specific veto.
		const second = describeGate(await taskWorkLedgerCompletionGate(sessionId))
		expect(second.kind, second.text).toBe("terminate")
		expect(second.text).toBe(TWL_STALE_TERMINAL_QUALIFICATION_REASON)

		// (5) G04 LEDGER CONSERVATION: the frozen terminal snapshot, its
		// revision and the historical PASS are all UNCHANGED.
		expect(modelOf(binding).status.kind).toBe("terminal")
		expect(modelOf(binding).status.disposition).toBe("completed")
		expect(modelOf(binding).revision).toBe(revisionA)
		expect(fs.readFileSync(snapshotPath).equals(persistedBefore)).toBe(true)
		expect(authoritySubjectDigest(binding)).toBe(subjectA)

		// (6) THE WORK-PLANE ADMISSION: a would-be repairing/executing operation
		// is DENIED on the terminal ledger.
		const admission = decideWorkPlaneAdmission({ sessionId, toolName: "editor" })
		expect(admission.admit).toBe(false)
		expect(admission.reason.startsWith(TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX)).toBe(true)

		// (7) G10 ADVERSARIAL REPEAT: a further rejection yields the SAME
		// decision — no unbounded competing loop, no new ledger write.
		const third = describeGate(await taskWorkLedgerCompletionGate(sessionId))
		expect(third.kind, third.text).toBe("terminate")
		expect(third.text).toBe(TWL_STALE_TERMINAL_QUALIFICATION_REASON)
		expect(modelOf(binding).revision).toBe(revisionA)
		expect(fs.readFileSync(snapshotPath).equals(persistedBefore)).toBe(true)
	})

	test("R01 HEAD-only: a same-tree empty-commit advancement also terminates", async () => {
		const workspace = makeWorkspace()
		const sessionId = "session-stq01-r01-headonly"
		const { binding } = await openHostSession({ sessionId, workspace })
		await settleRoot(binding, "r01-headonly")
		expect(describeGate(await taskWorkLedgerCompletionGate(sessionId)).kind).toBe("permitted")

		const subjectA = authoritySubjectDigest(binding)
		const headA = gitIn(workspace, ["rev-parse", "HEAD"])
		const treeBefore = gitIn(workspace, ["rev-parse", "HEAD^{tree}"])
		gitIn(workspace, ["commit", "--allow-empty", "-qm", "HEAD-only advance"])
		expect(gitIn(workspace, ["rev-parse", "HEAD"])).not.toBe(headA)
		expect(gitIn(workspace, ["rev-parse", "HEAD^{tree}"])).toBe(treeBefore)

		const decision = describeGate(await taskWorkLedgerCompletionGate(sessionId))
		expect(decision.kind, decision.text).toBe("terminate")
		expect(authoritySubjectDigest(binding)).toBe(subjectA)
	})
})

/**
 * R02 / G05-G08 — DISCRIMINATORS AND NECESSARY CONDITIONS.
 */
describe("STQ-01 R02 — discriminators and necessary conditions", () => {
	test("G05 FRESH-TERMINAL CONTROL: an UNCHANGED subject on a terminal ledger still completes", async () => {
		const workspace = makeWorkspace()
		const sessionId = "session-stq01-g05"
		const { binding } = await openHostSession({ sessionId, workspace })
		await settleRoot(binding, "g05")

		expect(describeGate(await taskWorkLedgerCompletionGate(sessionId)).kind).toBe("permitted")
		expect(modelOf(binding).status.kind).toBe("terminal")

		// NO advancement: the current authority is re-established and the ledger
		// completes again — the new stop must NOT fire.
		const again = describeGate(await taskWorkLedgerCompletionGate(sessionId))
		expect(again.kind, again.text).toBe("permitted")
	})

	test("G06 RECOVERABLE NON-TERMINAL: a subject advance on a NON-terminal ledger fails closed with no terminal abort", async () => {
		const workspace = makeWorkspace()
		const sessionId = "session-stq01-g06"
		const { binding } = await openHostSession({ sessionId, workspace })

		// The root is NOT settled, so the ledger is non-terminal.
		const gate = await taskWorkLedgerCompletionGate(sessionId)
		expect(typeof gate === "string").toBe(true)
		expect(modelOf(binding).status.kind).not.toBe("terminal")

		// A subject advance while non-terminal must NOT produce the terminal abort.
		gitIn(workspace, ["commit", "--allow-empty", "-qm", "advance while non-terminal"])
		const after = await taskWorkLedgerCompletionGate(sessionId)
		expect(typeof after === "string").toBe(true)
		expect(describeGate(after).text).not.toBe(TWL_STALE_TERMINAL_QUALIFICATION_REASON)
	})

	test("G07 POLICY AND UNKNOWN: the decision is closed, fails closed on unknown, and is independent of the blocked-obligation switch", async () => {
		// The pure decision reads committed observations only.
		expect(
			decideStaleTerminalQualification({
				staleVeto: false,
				terminality: "terminal_completed",
				recovery: "unavailable",
				drain: "none",
			}),
		).toEqual({ kind: "incumbent" })
		expect(
			decideStaleTerminalQualification({
				staleVeto: true,
				terminality: "unknown",
				recovery: "unavailable",
				drain: "none",
			}),
		).toEqual({ kind: "incumbent_hold" })
		expect(
			decideStaleTerminalQualification({
				staleVeto: true,
				terminality: "not_terminal_completed",
				recovery: "available",
				drain: "none",
			}),
		).toEqual({ kind: "incumbent_hold" })
		expect(
			decideStaleTerminalQualification({
				staleVeto: true,
				terminality: "terminal_completed",
				recovery: "unknown",
				drain: "none",
			}),
		).toEqual({ kind: "incumbent_hold" })
		expect(
			decideStaleTerminalQualification({
				staleVeto: true,
				terminality: "terminal_completed",
				recovery: "unavailable",
				drain: "unknown",
			}),
		).toEqual({ kind: "incumbent_hold" })

		// The terminal-stale stop is NOT gated on the blocked-obligation switch.
		process.env[DEAD_END_SWITCH] = "0"
		const workspace = makeWorkspace()
		const sessionId = "session-stq01-g07"
		const { binding } = await openHostSession({ sessionId, workspace })
		await settleRoot(binding, "g07")
		expect(describeGate(await taskWorkLedgerCompletionGate(sessionId)).kind).toBe("permitted")
		gitIn(workspace, ["commit", "--allow-empty", "-qm", "advance"])
		const decision = describeGate(await taskWorkLedgerCompletionGate(sessionId))
		expect(decision.kind, decision.text).toBe("terminate")
		expect(decision.text).toBe(TWL_STALE_TERMINAL_QUALIFICATION_REASON)
	})

	test("G08 TERMINAL OBSERVATION: a legitimately pending drain preserves the bounded opportunity", async () => {
		const workspace = makeWorkspace()
		const sessionId = "session-stq01-g08"
		const { binding } = await openHostSession({ sessionId, workspace })
		await settleRoot(binding, "g08")
		expect(describeGate(await taskWorkLedgerCompletionGate(sessionId)).kind).toBe("permitted")

		gitIn(workspace, ["commit", "--allow-empty", "-qm", "advance"])

		// An independent admitted terminal observation is still outstanding: the
		// stale veto must NOT skip it, and must never declare success.
		setOutstandingTerminalObservationProvider(() => ["cmd_pending_result"])
		const pending = describeGate(await taskWorkLedgerCompletionGate(sessionId))
		expect(pending.kind, pending.text).toBe("hold")
		expect(pending.text).not.toBe(TWL_STALE_TERMINAL_QUALIFICATION_REASON)
		expect(modelOf(binding).status.kind).toBe("terminal")

		// Once the obligation settles, the terminal-stale unsuccessful path is
		// taken — the drain opportunity was preserved, not skipped.
		setOutstandingTerminalObservationProvider(() => [])
		const settled = describeGate(await taskWorkLedgerCompletionGate(sessionId))
		expect(settled.kind, settled.text).toBe("terminate")
		expect(settled.text).toBe(TWL_STALE_TERMINAL_QUALIFICATION_REASON)

		// An UNREADABLE drain authority must fail closed, never terminate.
		setOutstandingTerminalObservationProvider(() => {
			throw new Error("observation authority unavailable")
		})
		const unreadable = describeGate(await taskWorkLedgerCompletionGate(sessionId))
		expect(unreadable.kind, unreadable.text).toBe("hold")
	})

	/**
	 * ACT-CLINEMM-STQ-01-C6 W3 / G06 POSITIVE RECOVERY CLAUSE.
	 *
	 * The G06 witness above only establishes that a subject advance on a
	 * NON-terminal ledger does not trigger the stale-terminal abort — it begins
	 * with NO recorded PASS. The missing lifecycle is RECOVERY of a previously
	 * qualified subject:
	 *
	 *   (1) a GENUINE LOCAL PASS recorded while the ledger is still
	 *       NON-terminal (the real authorized local check runs through the real
	 *       CommandJobManager and its receipt is consumed by the real
	 *       qualification gate);
	 *   (2) a REAL git subject advancement A -> B;
	 *   (3) the recorded PASS is fail-closed (no longer current authority) and
	 *       the run is NOT terminated by the stale-terminal veto;
	 *   (4) the incumbent AUTHORIZED RECOVERY executes the check again and
	 *       records a genuinely fresh executable PASS bound to B;
	 *   (5) eventual VALID COMPLETION: once the work item is settled the gate
	 *       permits and the kernel commits terminal completion.
	 *
	 * No recovery policy is changed and the terminal-ledger immutability rule
	 * is not reopened — this trajectory never records a terminal ledger before
	 * B is qualified.
	 */
	test("G06 POSITIVE RECOVERY: a real local PASS on a non-terminal subject A is recovered by a fresh executable PASS bound to B, then completes", async () => {
		const workspace = makeWorkspace()
		const sessionId = "session-stq01-g06-recovery"
		const { binding } = await openHostSession({ sessionId, workspace })

		// (1) THE GENUINE LOCAL PASS WHILE THE LEDGER IS NON-TERMINAL. The root
		//     work item is NOT settled, so the ledger has not terminally
		//     completed; the gate still executes the authorized local check and
		//     consumes its genuine receipt.
		const first = describeGate(await taskWorkLedgerCompletionGate(sessionId))
		expect(first.kind, first.text).toBe("hold")
		expect(modelOf(binding).status.kind).not.toBe("terminal")
		expect(modelOf(binding).qualificationAuthority?.outcome).toBe("pass")
		const subjectA = authoritySubjectDigest(binding)
		expect(subjectA).toBeDefined()

		// (2) THE REAL SUBJECT ADVANCEMENT A -> B. Every relevant file byte is
		//     unchanged; only the repository HEAD advances.
		const headA = gitIn(workspace, ["rev-parse", "HEAD"])
		const addBefore = digestOf(path.join(workspace, "add.mjs"))
		fs.writeFileSync(path.join(workspace, "integration-advance.txt"), "authorised subject advancement\n")
		gitIn(workspace, ["add", "integration-advance.txt"])
		gitIn(workspace, ["commit", "-qm", "authorised subject advancement"])
		expect(digestOf(path.join(workspace, "add.mjs"))).toBe(addBefore)
		expect(gitIn(workspace, ["rev-parse", "HEAD"])).not.toBe(headA)

		// (3) FAIL-CLOSED OLD QUALIFICATION, NO STALE-TERMINAL ABORT. The gate
		//     re-observes the live subject, withdraws the no-longer-current
		//     recorded PASS and stays in the incumbent fail-closed HOLD. It must
		//     NOT take the terminal-stale termination: the ledger was never
		//     terminally completed.
		const second = describeGate(await taskWorkLedgerCompletionGate(sessionId))
		expect(second.kind, second.text).toBe("hold")
		expect(second.text).not.toBe(TWL_STALE_TERMINAL_QUALIFICATION_REASON)
		expect(modelOf(binding).status.kind).not.toBe("terminal")

		// (4) THE GENUINE FRESH EXECUTABLE PASS BOUND TO B. Recovery is the
		//     incumbent authorized route: the check really ran again against the
		//     advanced working copy and its receipt was consumed. The subject
		//     digest is now the advanced subject and is NOT the old one.
		const subjectB = authoritySubjectDigest(binding)
		expect(subjectB).toBeDefined()
		expect(subjectB).not.toBe(subjectA)
		expect(modelOf(binding).qualificationAuthority?.outcome).toBe("pass")

		// (5) EVENTUAL VALID COMPLETION on the recovered qualification.
		await settleRoot(binding, "g06-recovery")
		const final = describeGate(await taskWorkLedgerCompletionGate(sessionId))
		expect(final.kind, final.text).toBe("permitted")
		expect(modelOf(binding).status.kind).toBe("terminal")
		expect(modelOf(binding).status.disposition).toBe("completed")
	})
})
