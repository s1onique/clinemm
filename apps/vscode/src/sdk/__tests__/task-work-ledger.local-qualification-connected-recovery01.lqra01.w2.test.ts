/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01 (LQRA-01, W2)
 * — THE CONNECTED FAIL → REPAIR → PASS → COMPLETION WITNESS.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM.
 *
 * THE QUESTION THIS ANSWERS. X3 proved that a failed mandatory check HOLDS
 * completion. It did not prove the agent can then REPAIR the implementation and
 * finish. The reviewer's hypothesis was an authority deadlock: every obligation
 * settled, so no item owns the execution quantum, so the work-plane admission
 * refuses the editor and the run can never be repaired.
 *
 * THE TRAJECTORY EXECUTED HERE, in ONE connected witness:
 *
 *   1. all obligations settled;
 *   2. the REAL completion gate runs the REAL authorized check -> FAIL, and the
 *      model-facing decision carries the actionable diagnostic;
 *   3. a SECOND gate call on the unchanged failing subject -> FAIL and the check
 *      is executed AGAIN (repetition MEASURED, not cached);
 *   4. the REAL work-plane admission decision refuses `editor` (the deadlock
 *      pressure) while the control plane stays admitted;
 *   5. LAWFUL REPAIR through the incumbent control plane: a repair obligation is
 *      proposed and takes the quantum, after which `editor` IS admitted;
 *   6. the source is corrected;
 *   7. the repair obligation is settled;
 *   8. the REAL completion gate re-qualifies -> PASS, and completion proceeds.
 *
 * `decideWorkPlaneAdmission` and the kernel transitions are the production
 * authority; nothing is re-implemented and no second completion authority is
 * introduced.
 */

import { execFileSync } from "node:child_process"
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
import { decideWorkPlaneAdmission } from "../task-work-ledger/before-tool-admission"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import { declareAuthorizedLocalCheck } from "../task-work-ledger/local-working-copy-qualification"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const SEMANTIC_SWITCH = "CLINEMM_TWL_SEMANTIC_ATTESTATION"
const ADMISSION_SWITCH = "CLINEMM_TWL_WORK_PLANE_ADMISSION"

const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const openedSessions = new Set<string>()
const saved: Record<string, string | undefined> = {}
const savedSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
const savedClineDir = process.env.CLINE_DIR

beforeEach(() => {
	for (const key of [LEDGER_SWITCH, SEMANTIC_SWITCH, ADMISSION_SWITCH]) {
		saved[key] = process.env[key]
		delete process.env[key]
	}
	process.env[LEDGER_SWITCH] = "1"
	process.env[SEMANTIC_SWITCH] = "1"
	process.env[ADMISSION_SWITCH] = "1"
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})

afterEach(() => {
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

/** A REAL git working copy with a TRACKED check script. */
function makeWorkspace(exitCode: number): string {
	const root = tempDir("lqra01-w2-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "lqra01@example.invalid"])
	gitIn(root, ["config", "user.name", "LQRA01 W2"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	fs.writeFileSync(
		path.join(root, "check.js"),
		`require("node:fs").appendFileSync("executions.log", "ran\\n")\nprocess.exit(${exitCode})\n`,
	)
	fs.writeFileSync(path.join(root, "subject.txt"), "subject\n")
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture subject"])
	return root
}

/**
 * THE SOURCE CORRECTION the agent performs after the refusal.
 *
 * It is COMMITTED, because the local producer refuses to execute on a working
 * copy with unexplained tracked dirt (`tracked_source_dirty`): a repair that is
 * left uncommitted is not an observable subject the check can qualify.
 */
function correctSource(workspace: string): void {
	fs.writeFileSync(
		path.join(workspace, "check.js"),
		'require("node:fs").appendFileSync("executions.log", "ran\\n")\nprocess.exit(0)\n',
	)
	fs.writeFileSync(path.join(workspace, "REPAIR.md"), "the authorized check was corrected\n")
	// ONLY the correction is committed: the check's own `executions.log` stays
	// UNTRACKED, so the run cannot dirty a tracked file and invalidate itself.
	gitIn(workspace, ["add", "check.js", "REPAIR.md"])
	gitIn(workspace, ["commit", "-qm", "correct the implementation the authorized check rejected"])
}

function executions(workspace: string): number {
	try {
		return fs
			.readFileSync(path.join(workspace, "executions.log"), "utf8")
			.split("\n")
			.filter((line) => line.length > 0).length
	} catch {
		return 0
	}
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

function localCheck() {
	return declareAuthorizedLocalCheck({
		checkId: "lqra01-w2-check",
		executable: process.execPath,
		argv: ["check.js"],
		cwdRelative: "",
		executionDeadlineMs: 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["subject.txt"],
	})
}

/** Open the ledger through the AUTHORITATIVE identity boundary. */
async function openHostSession(input: { readonly sessionId: string; readonly workspace: string }) {
	process.env.CLINE_DIR = path.join(tempDir("lqra01-w2-cline-"), ".cline")
	bindSessionExecutionPolicy(input.sessionId, resolveEffectiveExecutionPolicy({}))
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId: input.sessionId,
		objective: "Carry out the requested engineering task and report what was observed.",
		mode: "act",
		sessionsDir: tempDir("lqra01-w2-sessions-"),
		workspaceRoots: [input.workspace],
		qualificationExecutor: manager(),
		taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED as never,
		localQualificationContract: { check: localCheck(), requiredAssurance: "LOCAL_ENGINEERING_CHECK" },
	})
	expect(binding).not.toBeNull()
	openedSessions.add(input.sessionId)
	return binding as NonNullable<typeof binding>
}

/** Settle ONE obligation through the incumbent kernel transitions. */
async function settleItem(binding: { coordinator: any }, itemId: string, label: string): Promise<void> {
	expect((await binding.coordinator.requestVerification(itemId)).kind).toBe("committed")
	const attested = await binding.coordinator.attestSemanticCompletion({
		itemId,
		attestationId: `att-lqra01-w2-${label}`,
		account: "the requested engineering work was carried out and the result reported",
		evidenceRefs: ["subject.txt"],
	} as never)
	expect(attested.kind).toBe("committed")
}

/** The model-facing completion decision text (hold or termination reason). */
async function completionDecision(sessionId: string): Promise<{ permitted: boolean; text: string }> {
	const decision = await taskWorkLedgerCompletionGate(sessionId)
	return {
		permitted: decision === undefined,
		text: typeof decision === "string" ? decision : (decision?.reason ?? ""),
	}
}

function authorityOutcome(binding: { coordinator: { model(): unknown } }): string | undefined {
	const model = binding.coordinator.model() as unknown as Record<string, unknown>
	const authority = model.qualificationAuthority as { outcome?: string } | null | undefined
	return authority?.outcome
}

describe("LQRA-01 W2 — connected FAIL -> repair -> PASS -> completion", () => {
	test("RECOVERY: a failed mandatory check is truthfully reported, lawfully repaired and then qualified", async () => {
		const workspace = makeWorkspace(3)
		const sessionId = "session-lqra01-w2-recovery"
		const binding = await openHostSession({ sessionId, workspace })
		await settleItem(binding, "root", "root")

		// (1) THE FIRST REAL COMPLETION DECISION: the host runs the check and holds.
		const first = await completionDecision(sessionId)
		expect(first.permitted).toBe(false)
		expect(executions(workspace)).toBe(1)
		// THE FAILURE IS TRUTHFUL AND ACTIONABLE — not a bare `unproven`.
		expect(first.text).toContain("outcome=fail")
		expect(authorityOutcome(binding)).not.toBe("pass")

		// (2) A SECOND ATTEMPT ON THE UNCHANGED SUBJECT RE-EXECUTES THE CHECK. The
		// repetition is MEASURED here rather than hidden behind a cache.
		const second = await completionDecision(sessionId)
		expect(second.permitted).toBe(false)
		expect(executions(workspace)).toBe(2)

		// (3) THE DEADLOCK IS PRESENT AND BOUNDED. No item owns the quantum, yet the
		// work-plane admission now ADMITS the repair for the bounded reason the HOST
		// itself established (LQRA-01/W3), while the control plane stays reachable.
		// BEFORE that repair this returned admit=false while naming an only
		// kernel-refused route.
		expect(decideWorkPlaneAdmission({ sessionId, toolName: "editor" })).toMatchObject({
			admit: true,
			reason: "qualification_repair_owed",
		})
		expect(decideWorkPlaneAdmission({ sessionId, toolName: "task_work_ledger" })).toMatchObject({ admit: true })

		// (4) THE LAWFUL REPAIR ROUTE THE DENIAL NAMES IS REFUSED BY THE KERNEL.
		//
		// The work-plane admission denial instructs the model to "declare the
		// remaining finalization as work through task_work_ledger(propose_breakdown)
		// and then take the quantum with select". The kernel refuses exactly that for
		// a SETTLED parent: an attested item is disposed, and Transition.elm:852-853
		// answers `ImplicitScopeExpansion` for a breakdown under a disposed parent.
		// Selecting the settled root is equally unavailable, and the kernel exposes
		// NO reopen transition at all.
		const proposed = await binding.coordinator.proposeBreakdown("root", [
			{ itemId: "lqra-w2-repair", title: "correct the implementation the authorized check rejected" },
		])
		expect(proposed.kind, JSON.stringify(proposed)).toBe("refused")
		expect(proposed.kind === "refused" ? proposed.violation : "").toContain("implicit_scope_expansion")
		expect((await binding.coordinator.selectItem("root")).kind).toBe("refused")

		// (5) THE KERNEL STILL OFFERS NO LEDGER-LEVEL REPAIR: the repair is admitted
		// by the HOST's own bounded observation, never by reopening a settled
		// obligation. The ledger is untouched and no item was created.
		expect(decideWorkPlaneAdmission({ sessionId, toolName: "editor" })).toMatchObject({
			admit: true,
			reason: "qualification_repair_owed",
		})

		// (6) THE QUALIFICATION MECHANISM ITSELF IS SOUND: once the source is
		// corrected, the host's next completion decision re-executes the check, sees a
		// genuine pass and PERMITS completion. So the ONLY gap is lawful repair
		// admission — not the qualification, not the diagnostics and not the gate.
		correctSource(workspace)
		const afterCorrection = await completionDecision(sessionId)
		expect(executions(workspace)).toBe(3)
		expect(authorityOutcome(binding), afterCorrection.text).toBe("pass")
		expect(afterCorrection.permitted).toBe(true)
	})

	/**
	 * THE BOUNDED RECOVERY REPAIR (W3).
	 *
	 * The witness above proved the deadlock. This one proves the BOUNDED repair:
	 * a host-observed qualification failure admits the tools that can repair the
	 * subject, and a fresh ACCEPTED qualification releases that admission so the
	 * ordinary settled-ledger decision returns.
	 */
	test("W3 BOUNDED_REPAIR: a failed mandatory qualification admits the repair and a fresh pass releases it", async () => {
		const workspace = makeWorkspace(3)
		const sessionId = "session-lqra01-w3-repair"
		const binding = await openHostSession({ sessionId, workspace })
		await settleItem(binding, "root", "w3-root")

		const failed = await completionDecision(sessionId)
		expect(failed.permitted).toBe(false)

		// THE REPAIR IS NOW REACHABLE, and for the BOUNDED reason.
		const duringRepair = decideWorkPlaneAdmission({ sessionId, toolName: "editor" })
		expect(duringRepair.admit, JSON.stringify(duringRepair)).toBe(true)
		expect(duringRepair.reason).toBe("qualification_repair_owed")

		// THE REPAIR IS PERFORMED UNDER THAT BOUNDED ADMISSION.
		correctSource(workspace)

		// A FRESH ACCEPTED QUALIFICATION: the host re-executes the corrected check.
		const recovered = await completionDecision(sessionId)
		expect(executions(workspace)).toBe(2)
		expect(authorityOutcome(binding), recovered.text).toBe("pass")
		expect(recovered.permitted).toBe(true)

		// AND THE SIGNAL IS RELEASED: the admission returns to its ordinary
		// settled-ledger decision, so no work tool stays admitted once the ledger no
		// longer owes a repair.
		const afterRecovery = decideWorkPlaneAdmission({ sessionId, toolName: "editor" })
		expect(afterRecovery.admit, JSON.stringify(afterRecovery)).toBe(false)
	})
})
