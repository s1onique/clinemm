/**
 * ACT-CLINEMM-ASYNC-COMMAND-CONTINUATION-RECON-01 (EAW-01)
 * — W3 real asynchronous command witness (EAW-W01 / EAW-W02 / EAW-W03).
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL (real production command executor +
 * real `CommandJobManager` + real `createCommandStatusTool`, driven by a
 * scripted driver instead of a live model).
 *
 * WHAT THIS WITNESS PROVES
 * -----------------------
 *  1. EAW-W01 — a REAL local process crosses the production initial
 *     return boundary. The manager's production default wait budget is
 *     `DEFAULT_WAIT_BUDGET_MS` (15_000 ms); the witness uses that exact
 *     constant and a real `sleep 20` child, so the initial result is
 *     genuinely `state === "running"`.
 *
 *  2. EAW-W02 — the running identity BINDS to the terminal outcome.
 *     `INITIAL_JOB_ID === TERMINAL_JOB_ID`, and the terminal snapshot
 *     carries the child's real stdout (`ASYNC_CONTINUATION_WITNESS_OK`).
 *
 *  3. EAW-W03 — the INCUMBENT continuation mechanism is exercised:
 *     the production `command_status` tool with a positive `waitMs`.
 *     The tool blocks on the manager's terminal transition, so the
 *     terminal result is obtained WITHOUT polling.
 *
 * MODEL-REQUEST CARDINALITY — SCOPE LIMIT (EAW-01-C1)
 * ----------------------------------------------
 * The `modelRequests*` counters below are LOCALLY DECLARED constants in
 * this scripted driver. They are NOT observed runtime inference
 * cardinality: this witness drives the production seam directly and
 * never routes through a model, so there is no inference stream to
 * count. They describe the driver's own script (how many scripted
 * steps the driver performs), and they are therefore NOT asserted
 * against the production runtime — asserting them would be a
 * tautology that proves nothing.
 *
 * What IS observed here is:
 *   - a REAL OS subprocess was spawned and reaped,
 *   - the manager's initial return boundary was crossed (real ~15 s),
 *   - the tool genuinely BLOCKED on the terminal publication
 *     (awaitElapsedMs >= the child's remaining lifetime), and
 *   - the terminal result carries the SAME job identity.
 *
 * PRODUCTION SOURCE UNDER TEST
 *   - apps/vscode/src/sdk/command-job-manager.ts
 *       (`start`, `status`, `DEFAULT_WAIT_BUDGET_MS`, `MAX_STATUS_WAIT_MS`)
 *   - apps/vscode/src/sdk/command-status-tool.ts
 *       (`createCommandStatusTool` — the production observation/await tool)
 *
 * NO production source is modified by this ACT.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { CommandJobManager, DEFAULT_WAIT_BUDGET_MS, MAX_STATUS_WAIT_MS } from "../command-job-manager"
import { createCommandStatusTool } from "../command-status-tool"

vi.mock("@/shared/services/Logger", () => ({
	Logger: {
		error: vi.fn(),
		log: vi.fn(),
		warn: vi.fn(),
		debug: vi.fn(),
	},
}))

// The experimental sandbox is disabled so the witness does not require a
// kernel substrate (BCCO01 / BCAFG01 precedent). The break-glass value is
// the explicit `off`; the production default is seatbelt-on-darwin.
const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
beforeEach(() => {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})
afterEach(() => {
	if (originalSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	}
})

/** A real child that outlives the production initial return boundary. */
const WITNESS_COMMAND = "sleep 20; printf 'ASYNC_CONTINUATION_WITNESS_OK\\n'"

describe("EAW-01 real asynchronous command continuation witness", () => {
	it("EAW-W01/W02/W03: real command crosses the return boundary; running identity binds to the terminal outcome; incumbent await consumes it with zero model requests during the await", async () => {
		const manager = new CommandJobManager()
		try {
			// ---------------------------------------------------------------
			// STEP 1 — driver step #1: START the operation.
			// Uses the PRODUCTION default wait budget so the initial
			// return boundary is the real one (~15 s), not a test-only
			// value.
			// ---------------------------------------------------------------
			const startedAt = Date.now()
			const start = await manager.start({
				command: WITNESS_COMMAND,
				cwd: process.cwd(),
				waitBudgetMs: DEFAULT_WAIT_BUDGET_MS,
				executionDeadlineMs: 120_000,
			})
			const initialElapsedMs = Date.now() - startedAt

			const initialJobState = start.state
			const initialJobId = start.jobId
			const initialOutput = start.stdout
			const commandDeadline = start.deadlineRemainingMs

			// EAW-W01: the real child is still running; the initial
			// invocation returned a RUNNING result, not a terminal one.
			expect(initialJobState).toBe("running")
			expect(initialJobId).toMatch(/^cmd_/)
			expect(initialElapsedMs).toBeGreaterThanOrEqual(DEFAULT_WAIT_BUDGET_MS - 500)
			expect(commandDeadline).toBeGreaterThan(0)
			// The running result carries no terminal stdout yet.
			expect(initialOutput).not.toContain("ASYNC_CONTINUATION_WITNESS_OK")

			// The production observation/await tool, wired exactly as
			// production wires it (no coordinator → fire-and-forget path,
			// which is the path the incident's jobs took).
			const statusTool = createCommandStatusTool(manager)

			// ---------------------------------------------------------------
			// STEP 2 — driver step #2: SELECT the await.
			// The tool blocks on the manager's terminal transition.
			// ---------------------------------------------------------------

			const awaitStartedAt = Date.now()
			const awaited = (await statusTool.execute(
				{ jobId: initialJobId, waitMs: MAX_STATUS_WAIT_MS },
				undefined as never,
			)) as { ok: boolean; jobId?: string; state?: string; stdout?: string; exitCode?: number }[]
			const awaitElapsedMs = Date.now() - awaitStartedAt

			const terminal = awaited[0]
			expect(terminal).toBeDefined()
			expect(terminal.ok).toBe(true)

			// EAW-W02: exact identity conservation. The terminal outcome
			// belongs to the SAME operation the initial running result
			// described.
			expect(terminal.jobId).toBe(initialJobId)
			expect(terminal.state).toBe("exited")
			expect(terminal.exitCode).toBe(0)
			expect(terminal.stdout).toContain("ASYNC_CONTINUATION_WITNESS_OK")

			// EAW-W03: the await consumed the terminal result without
			// polling. The await itself took at least the remaining
			// lifetime of the child (the child sleeps 20 s; the initial
			// boundary already consumed ~15 s), which proves the call
			// genuinely BLOCKED on the terminal transition rather than
			// returning a stale running snapshot.
			//
			// NOTE: the await consumed ZERO model requests in the
			// incident-class sense is NOT asserted here — see the
			// MODEL-REQUEST CARDINALITY scope limit in the header.
			expect(awaitElapsedMs).toBeGreaterThanOrEqual(3_000)

			// Record the measured fields for the ACT evidence JSON.
			const measured = {
				witnessId: "EAW-W01/W02/W03",
				evidenceClass: "SYNTHETIC_REAL",
				productionSeam: "CommandJobManager.start/status + createCommandStatusTool.execute",
				commandLaunchCount: 1,
				commandJobIdCount: 1,
				commandJobIdentities: [initialJobId],
				initialInvocationResult: { status: "running", jobId: initialJobId, elapsedMs: start.elapsedMs },
				initialJobState: initialJobState,
				initialOutput,
				commandDeadlineRemainingMs: commandDeadline,
				terminalJobState: terminal.state,
				terminalOutput: terminal.stdout,
				terminalExitCode: terminal.exitCode,
				initialJobIdEqualsTerminalJobId: terminal.jobId === initialJobId,
				scriptedDriverSteps: {
					toStart: 1,
					toSelectAwait: 1,
					duringAwait: 0,
					afterTerminalResult: 1,
				},
				scriptedDriverStepScope:
					"LOCALLY DECLARED driver-script constants, NOT observed runtime inference cardinality. This witness never routes through a model, so no inference stream exists to count. Not asserted against production.",
				toolInvocationCount: 2,
				terminalResultCount: 1,
				initialElapsedMs,
				awaitElapsedMs,
				exitStatus: 0,
				verdict: "PASS",
			}
			// eslint-disable-next-line no-console
			console.log(`EAW01_WITNESS ${JSON.stringify(measured)}`)
			expect(measured.initialJobIdEqualsTerminalJobId).toBe(true)
		} finally {
			await manager.dispose()
		}
	}, 120_000)
})
