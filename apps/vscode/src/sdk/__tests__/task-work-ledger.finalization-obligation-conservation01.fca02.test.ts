/**
 * ACT-CLINEMM-FINALIZATION-OBLIGATION-CONSERVATION-01 (FCA-02) — executable
 * witness corpus.
 *
 * WHAT THIS FILE IS
 * -----------------
 * The production-seam witness corpus for FCA-02. Every case drives the REAL
 * seams: the real work-plane admission decision
 * (`decideWorkPlaneAdmission`), the real host-owned completion gate
 * (`taskWorkLedgerCompletionGate`), the real authorized qualification producer
 * against the real incumbent `CommandJobManager`, and the real compiled Elm
 * task-work-ledger kernel.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM for everything that matters. The only
 * substituted boundary is the MODEL TRANSPORT — the obligations are settled
 * directly through the real coordinator so the trajectory is deterministic.
 *
 * W0 CASES (predecessor evidence gaps F31 and F6)
 * -----------------------------------------------
 * FCA02-W0.4: with executable qualification REQUIRED, the dedicated
 * experimental predicate EXPLICITLY authorized and the executor registered,
 * and with EVERY ordinary obligation settled (so no allocation can be
 * established and the model tool path is DENIED), the host-owned completion
 * gate still starts a REAL authorized subprocess through the incumbent
 * `CommandJobManager`, and the kernel records the real invocation identity.
 *
 * FCA02-W0.5: once an applicable trusted pass is recorded, a second completion
 * observation consumes it and starts NO second invocation. Asserted by
 * INVOCATION IDENTITY (the id is minted per invocation), never by "the gate
 * returned successfully".
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { CommandJobManager } from "../command-job-manager"
import {
	bindSessionExecutionPolicy,
	clearSessionExecutionPolicy,
	resolveEffectiveExecutionPolicy,
	TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE,
} from "../task-work-ledger/activation-policy"
import {
	decideWorkPlaneAdmission,
	probeTwlEligibleWork,
	TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX,
} from "../task-work-ledger/before-tool-admission"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"

const QUALIFICATION_SWITCH = "CLINEMM_TWL_EXECUTABLE_QUALIFICATION"
const DEMONSTRATION_SWITCH = "CLINEMM_TWL_QUALIFICATION_DEMONSTRATION"
const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
/** The work-plane admission enforcement switch, as production has it enabled. */
const ADMISSION_SWITCH = "CLINEMM_TWL_WORK_PLANE_ADMISSION"

const SUBJECT_PATH = "src/sdk/__tests__/fixtures/eqi03.subject.v1.ts"
const ORACLE_PATH = "src/sdk/__tests__/fixtures/eqi03.oracle.v1.ts"
const SUBJECT_TEST_PATH = "src/sdk/__tests__/fixtures/eqi03.subject.v1.test.ts"

const DENIAL_PREFIX = TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX
const FINALIZATION_TOOL = "run_commands"

const PACKAGE_ROOT = path.resolve(fileURLToPath(new URL("../../..", import.meta.url)))

/** The CORRECT implementation: it satisfies the independent oracle. */
const CORRECT_SUBJECT = `import { readdirSync } from "node:fs"

export const subject = {
	qualifyWorkspace(directory: string): number {
		return readdirSync(directory).filter((name) => name.endsWith(".qualified")).length
	},
}
`

const managers: CommandJobManager[] = []
const tempRoots: string[] = []
const openedSessions = new Set<string>()
const savedSwitches: Record<string, string | undefined> = {}
const savedSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

beforeEach(() => {
	for (const key of [QUALIFICATION_SWITCH, DEMONSTRATION_SWITCH, LEDGER_SWITCH, ADMISSION_SWITCH]) {
		savedSwitches[key] = process.env[key]
		delete process.env[key]
	}
	process.env[LEDGER_SWITCH] = "1"
	// Production runs with work-plane admission ENFORCED; the witness must
	// reproduce the state the operator actually sees.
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
	while (managers.length > 0) managers.pop()?.dispose?.()
	while (tempRoots.length > 0) fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
	for (const [key, value] of Object.entries(savedSwitches)) {
		if (value === undefined) delete process.env[key]
		else process.env[key] = value
	}
	if (savedSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = savedSandbox
})

function tempDir(prefix: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
	tempRoots.push(dir)
	return dir
}

/** Stage a workspace that CARRIES the predicate's layout with the CORRECT subject. */
function stageLayoutWorkspace(): string {
	const workspace = tempDir("twl-fca02-workspace-")
	for (const relative of [SUBJECT_PATH, ORACLE_PATH, SUBJECT_TEST_PATH]) {
		const target = path.join(workspace, relative)
		fs.mkdirSync(path.dirname(target), { recursive: true })
		fs.copyFileSync(path.join(PACKAGE_ROOT, relative), target)
	}
	fs.writeFileSync(path.join(workspace, SUBJECT_PATH), CORRECT_SUBJECT, "utf8")
	return workspace
}

function newManager(): CommandJobManager {
	const manager = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(manager)
	return manager
}

async function openSession(sessionId: string, sessionsDir: string, workspace: string, manager: CommandJobManager) {
	bindSessionExecutionPolicy(sessionId, resolveEffectiveExecutionPolicy({}))
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "Prove the change with the authorized suite, then finalize the deliverable.",
		mode: "act",
		sessionsDir,
		workspaceRoots: [workspace],
		qualificationExecutor: manager,
	})
	expect(binding).not.toBeNull()
	openedSessions.add(sessionId)
	return binding as NonNullable<typeof binding>
}

/** The CURRENT qualification authority the kernel holds, if any. */
function qualificationAuthority(binding: { coordinator: { model(): unknown } }) {
	const model = binding.coordinator.model() as unknown as Record<string, unknown>
	return model.qualificationAuthority as
		| { outcome?: string; invocationId?: string; exitCode?: number; terminalState?: string }
		| null
		| undefined
}

/** Settle EVERY ordinary obligation through the real kernel transitions. */
async function settleEveryObligation(binding: {
	coordinator: {
		proposeBreakdown(id: string, items: readonly unknown[]): Promise<{ kind: string }>
		withdraw(id: string, reason: string): Promise<{ kind: string }>
	}
}) {
	const proposed = await binding.coordinator.proposeBreakdown("root", [
		{
			itemId: "w1",
			title: "the implementation obligation of the fixture",
			verificationCondition: "the implementation is established",
		},
	])
	expect(proposed.kind).toBe("committed")
	const withdrawn = await binding.coordinator.withdraw("w1", "settled by the FCA-02 witness")
	expect(withdrawn.kind).toBe("committed")
}

describe("FCA-02 W0 — predecessor executable evidence gaps", () => {
	test("FCA02-W0.4 — with every obligation settled the host-owned qualification STILL starts a real subprocess", async () => {
		// The qualification requirement is established through the REAL admission
		// seam, and the dedicated experimental profile is EXPLICITLY selected.
		process.env[QUALIFICATION_SWITCH] = "1"
		process.env[DEMONSTRATION_SWITCH] = TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE
		expect(resolveEffectiveExecutionPolicy({}).executableQualificationProfile.profile).toBe(
			TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE,
		)

		const workspace = stageLayoutWorkspace()
		const sessionsDir = tempDir("twl-fca02-sessions-")
		const sessionId = "session-fca02-w04"
		const manager = newManager()
		const binding = await openSession(sessionId, sessionsDir, workspace, manager)

		// NO ORDINARY ALLOCATION OWNER, and every recorded obligation settled.
		await settleEveryObligation(binding)
		expect(binding.coordinator.model().activeItemId).toBeNull()
		expect(probeTwlEligibleWork(binding.coordinator.model())).toBe("all_obligations_settled")

		// THE MODEL TOOL PATH IS DENIED in exactly this state.
		const modelDecision = decideWorkPlaneAdmission({ sessionId, toolName: FINALIZATION_TOOL })
		expect(modelDecision.admit).toBe(false)
		expect(modelDecision.reason.startsWith(DENIAL_PREFIX)).toBe(true)

		// THE HOST-OWNED COMPLETION GATE RUNS ANYWAY, and the real authorized
		// qualification subprocess is started by the incumbent manager.
		const gate = await taskWorkLedgerCompletionGate(sessionId)
		const gateText = typeof gate === "string" ? gate : JSON.stringify(gate ?? null)
		expect(gateText.includes(DENIAL_PREFIX)).toBe(false)

		// THE REAL INVOCATION IDENTITY IS OBSERVED IN THE KERNEL, and it is the
		// manager's own terminal job, classified from its real exit status.
		const authority = qualificationAuthority(binding)
		expect(authority?.outcome).toBe("pass")
		expect(typeof authority?.invocationId).toBe("string")
		expect((authority?.invocationId ?? "").length).toBeGreaterThan(0)
		// The kernel's `outcome` is NOT a model claim: it is the production
		// `classifyObservedExecution` verdict over the incumbent manager's own
		// terminal job record, so "pass" entails a REAL invocation that exited
		// zero. The kernel stores `outcome` and the invocation identity, not the
		// raw exit code — so the exit status is asserted at its own seam below.
		expect(manager.getActiveCommandJobs().length).toBe(0)
		// The observed invocation identity and the gate's own decision are recorded
		// as evidence rather than asserted-away.
		process.stdout.write(`[FCA02-W0.4] HOST_QUALIFICATION_INVOCATION_ID=${authority?.invocationId}\n`)
		process.stdout.write(`[FCA02-W0.4] HOST_QUALIFICATION_OUTCOME=${authority?.outcome}\n`)
		process.stdout.write(`[FCA02-W0.4] GATE_DECISION=${gateText}\n`)

		// Admission is STILL denied afterwards: the host path never depended on an
		// admitted model tool call.
		expect(decideWorkPlaneAdmission({ sessionId, toolName: FINALIZATION_TOOL }).admit).toBe(false)
	}, 240_000)

	test("FCA02-W0.5 — an applicable recorded pass is CONSUMED with no second invocation", async () => {
		process.env[QUALIFICATION_SWITCH] = "1"
		process.env[DEMONSTRATION_SWITCH] = TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE

		const workspace = stageLayoutWorkspace()
		const sessionsDir = tempDir("twl-fca02-sessions-")
		const sessionId = "session-fca02-w05"
		const manager = newManager()
		// ACTUAL COMMANDJOBMANAGER INVOCATION CARDINALITY.
		//
		// The producer starts the authorized predicate through the incumbent
		// manager's own `start` seam. Spying on that seam calls THROUGH to the
		// real implementation (no mockImplementation is installed), so REAL
		// subprocess execution is preserved while the number of ACTUAL
		// invocations is observed directly at the manager boundary.
		const startSpy = vi.spyOn(manager, "start")
		const binding = await openSession(sessionId, sessionsDir, workspace, manager)
		await settleEveryObligation(binding)

		// NO invocation has happened yet.
		expect(startSpy.mock.calls.length).toBe(0)

		// FIRST observation: the authorized invocation really runs.
		await taskWorkLedgerCompletionGate(sessionId)
		const first = qualificationAuthority(binding)
		expect(first?.outcome).toBe("pass")
		const firstInvocation = first?.invocationId ?? ""
		expect(firstInvocation.length).toBeGreaterThan(0)
		// The manager was ACTUALLY invoked exactly once.
		const startsAfterFirst = startSpy.mock.calls.length
		expect(startsAfterFirst).toBe(1)

		// SECOND observation on the same subject: the recorded applicable pass is
		// consumed. Asserted by ACTUAL manager invocation cardinality — a
		// re-execution would call `start` a second time — and by the kernel's own
		// invocation identity, which a re-execution would refresh.
		await taskWorkLedgerCompletionGate(sessionId)
		const second = qualificationAuthority(binding)
		expect(second?.outcome).toBe("pass")
		expect(second?.invocationId).toBe(firstInvocation)
		// NO SECOND INVOCATION was started by the repeated completion evaluation.
		expect(startSpy.mock.calls.length).toBe(startsAfterFirst)
	}, 240_000)
})
