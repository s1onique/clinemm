/**
 * ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01 (HOJO-01) — RESIDUAL CLEANUP.
 *
 * THE RESIDUAL DEFECT
 * -------------------
 * The HOJO-01 retention seam in `vscode-run-commands-tool.ts` slices BOTH
 * streams to their last 1024 characters BEFORE handing the result to the
 * coordinator:
 *
 *     const stdoutTail = snapshot.stdout?.slice(-1024)
 *     const stderrTail = snapshot.stderr?.slice(-1024)
 *
 * and reported the truncation flag as the JOB MANAGER's flag alone:
 *
 *     outputTruncated: snapshot.outputTruncated === true
 *
 * The downstream formatters detect the HOST's own cut by LENGTH against
 * their per-fact cap (`background-notify-coordinator.ts`,
 * `host-owned-job-observation-delivery.ts`):
 *
 *     const hostCut = fact.outputTail.length > 1_024
 *
 * But the tail they receive has ALREADY been sliced to that very cap here,
 * so their length test can never fire for a seam-produced tail. The
 * formatter's "host cut" branch was therefore DEAD for this producer, and
 * the ONLY surviving signal was the manager's flag.
 *
 * THE OBSERVABLE HARM
 * -------------------
 * A job whose stdout exceeded 1024 characters but whose manager flag was
 * FALSE was delivered to the model as if the output were COMPLETE, while
 * the model actually received only the last 1024 characters. The message
 * never said the evidence was partial.
 *
 * THIS REGRESSION
 * ---------------
 * ONE focused case: LONG STDOUT-ONLY output with the ORIGINAL truncation
 * flag FALSE. The command's stdout is comfortably longer than the 1024
 * cut but far below the job manager's 64K response cap, so the manager's
 * own flag is genuinely FALSE — the exact shape that used to be delivered
 * as "complete". The seam must report the UNION: the manager's flag OR
 * the host's own tail cut.
 *
 * REAL SEAMS ONLY: the production `CommandJobManager`, the production
 * `createVscodeRunCommandsTool` factory and the production
 * `BackgroundNotifyCoordinator`.
 */
import { afterEach, describe, expect, it, vi } from "vitest"
import { BackgroundNotifyCoordinator } from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { createVscodeRunCommandsTool } from "../vscode-run-commands-tool"

const SESSION = "sess-hojo01-residual"
const TASK = "task-hojo01-residual"

/**
 * The host's per-stream tail cut at the retention seam. Mirrors the
 * `slice(-1024)` in `vscode-run-commands-tool.ts`.
 */
const HOST_TAIL_CUT_CHARS = 1_024

/**
 * Long stdout, comfortably above the host's 1024 cut but far below the
 * job manager's 64K response cap — so the manager's OWN truncation flag
 * is genuinely FALSE for this output. The stderr stream stays EMPTY, so
 * the case is stdout-only.
 */
const LONG_STDOUT_CHARS = 4_096

const mocks = vi.hoisted(() => ({
	getGlobalSettingsKey: vi.fn(() => "default"),
}))

// The production `run_commands` tool snapshots the user's shell through
// `getShellForProfile()`. Under the unit-test host `os.userInfo().shell`
// is the literal string `"unknown"` (not a falsy value), so the production
// resolver returns a non-existent executable and the REAL supervisor can
// never spawn. This is a HOST-CONFIGURATION seam, not the mechanism under
// test: the witness pins the shell to a POSIX shell that exists on every
// supported host. Same seam as the sibling HOJO-01 real-subprocess suite.
vi.mock("@/utils/shell", () => ({
	getShellForProfile: () => "/bin/sh",
}))

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({ getGlobalSettingsKey: mocks.getGlobalSettingsKey }),
	},
}))

vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: {
		captureTerminalUserIntervention: () => {},
		captureTerminalExecution: () => {},
	},
}))

const originalPlatform = process.platform
const originalEnv = { ...process.env }

afterEach(() => {
	vi.useRealTimers()
	Object.defineProperty(process, "platform", { value: originalPlatform })
	process.env = { ...originalEnv }
	mocks.getGlobalSettingsKey.mockReset()
	mocks.getGlobalSettingsKey.mockReturnValue("default")
})

/**
 * Make the background spawn actually happen in this environment.
 *
 * Two environment facts are needed, and NEITHER is the subject of this
 * regression (the subject is the retention seam's truncation accounting):
 *
 *   1. `SHELL` — the tool resolves its shell through
 *      `getShellForProfile` -> `getShell()`, which falls back to `SHELL`
 *      and then to `/bin/sh`. A test environment with no `SHELL` set
 *      resolves the literal string `"unknown"`, and every spawn fails
 *      immediately with exit code 1 — the command never produces output,
 *      so the seam is never reached.
 *
 *   2. `CLINEMM_EXPERIMENTAL_SANDBOX=off` — the job manager reads the
 *      experimental sandbox selector when the job is STARTED. On darwin
 *      the secure default is Seatbelt, and a host without a resolved
 *      Seatbelt backend refuses the spawn outright ("sandbox-unavailable:
 *      opt-in seatbelt-experimental but no backend resolved"). `off` is
 *      the documented break-glass for CLASSIC execution
 *      (`sandbox-policy.ts`, `resolveExperimentalSandboxMode`).
 */
function withExecutableBackgroundSpawn(): void {
	process.env.SHELL = "/bin/sh"
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
}

const isPosix = process.platform !== "win32"

/**
 * Emit `count` characters of stdout and nothing on stderr, then outlive the
 * tool's wait budget so the job is still RUNNING when the tool returns, and
 * exit shortly afterwards so the terminal seam runs.
 *
 * Uses `printf` with a single `%s` so the payload is one long line: the
 * stream content is a plain run of characters, which keeps the test
 * independent of any line-buffering behaviour in the shell.
 */
function longStdoutOnlyCommand(count: number): string {
	if (!isPosix) {
		return "echo HOJO01_RESIDUAL_SKIP"
	}
	return `/bin/sh -c 'printf "%s" "$(head -c ${count} /dev/zero | tr "\\0" "x")"; sleep 0.3'`
}

type ToolRunResult = Array<{ result: string }>

async function executeTool(
	tool: ReturnType<typeof createVscodeRunCommandsTool>,
	input: Parameters<typeof tool.execute>[0],
	context: Parameters<typeof tool.execute>[1],
): Promise<ToolRunResult> {
	return (await tool.execute(input, context)) as ToolRunResult
}

describe("HOJO01-RESIDUAL — the retention seam's truncation flag covers the host's own tail cut", () => {
	it("reports truncation for long stdout-only output whose ORIGINAL manager flag is false", async () => {
		if (!isPosix) {
			return
		}
		withExecutableBackgroundSpawn()
		const manager = new CommandJobManager()
		const coordinator = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
			enqueueTerminalWake: async () => ({ kind: "delivered" as const }),
			now: () => Date.now(),
		})

		const tool = createVscodeRunCommandsTool({
			cwd: process.cwd(),
			getTerminalManager: () => {
				throw new Error("not used in background mode")
			},
			vscodeTerminalExecutionMode: "backgroundExec",
			commandJobManager: manager,
			backgroundWaitBudgetMs: 50,
			backgroundExecutionDeadlineMs: 30_000,
			backgroundNotifyCoordinator: coordinator,
			resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
		})

		try {
			// The command outlives the wait budget, so the tool returns the
			// RUNNING payload and the terminal seam runs LATER, from the
			// manager's own terminal transition.
			const result = await executeTool(
				tool,
				{ commands: [longStdoutOnlyCommand(LONG_STDOUT_CHARS)] },
				{ agentId: "agent-1", conversationId: "conversation-1", iteration: 1 },
			)
			const parsed = JSON.parse(result[0].result)
			expect(parsed.status).toBe("running")
			const jobId = parsed.jobId as string
			expect(jobId).toBeTruthy()

			// The job manager's OWN flag is FALSE for this output: the
			// stream is far below its 64K response cap and nothing was
			// dropped by the manager's retention. This is the precondition
			// that used to make the seam's cut invisible.
			await manager.status({ jobId, waitMs: 30_000 })
			const terminal = await manager.status({ jobId, waitMs: 0 })
			expect(terminal.ok).toBe(true)
			if (!terminal.ok) {
				return
			}
			expect(terminal.snapshot.stdout.length).toBeGreaterThan(HOST_TAIL_CUT_CHARS)
			expect(terminal.snapshot.stderr).toBe("")
			expect(terminal.snapshot.outputTruncated).toBe(false)

			// The seam retains the evidence for the DEFAULT (non-notify)
			// observation. Give the deferred terminal seam a chance to run.
			await new Promise((resolve) => setTimeout(resolve, 500))

			// The fact becomes DELIVERABLE only once the host records the
			// job's terminal classification (a compact receipt). Production
			// does this from the manager's lifecycle event
			// (`recordTerminalReceiptFromLifecycle`); the tool itself does
			// not record it, so the witness records it here — the same
			// production-shaped call the controller makes.
			coordinator.recordTerminalReceipt({
				jobId,
				sessionId: SESSION,
				taskId: TASK,
				terminalState: "exited",
				exitCode: 0,
				reason: undefined,
				isContainmentFailed: false,
			})

			// The retained fact must be marked INCOMPLETE. The host's own
			// 1024-char tail cut dropped content, so the union of the
			// manager's flag and the seam's cut must be TRUE even though
			// the manager's flag alone was FALSE.
			const pending = coordinator.pendingNonNotifyDeliveriesForOwner(SESSION, TASK)
			const fact = pending.find((candidate) => candidate.jobId === jobId)
			expect(fact).toBeDefined()
			expect(fact?.outputTruncated).toBe(true)

			// The retained tail is the CUT tail, and the delivered evidence
			// says so — the model is never told it saw the whole output.
			expect(fact?.outputTail).toBeDefined()
			expect(fact?.outputTail?.length).toBeLessThanOrEqual(HOST_TAIL_CUT_CHARS)
		} finally {
			await coordinator.dispose()
			await manager.dispose()
		}
	})
})
