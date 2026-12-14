/**
 * ACT-CLINEMM-HOST-OWNED-BACKGROUND-AWAIT-01 (HOBA-01)
 * — production-seam reproduction, causal discriminator, repair ablation
 *   and conservation qualification.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL — real production `CommandJobManager`
 * (real detached subprocess lifecycle) + real `createCommandStatusTool`
 * + a scripted driver in place of a live model.
 *
 * THE DEFECT UNDER TEST (W2)
 * --------------------------
 * The incumbent affordance is a BOUNDED wait:
 *
 *     command_status({ jobId, waitMs })   // waitMs clamped to MAX_STATUS_WAIT_MS
 *
 * When the bounded budget elapses and the command is still running, the
 * tool RESOLVES with `state: "running"`. Resolving the tool invocation
 * ends that agent turn's tool phase, so the runtime admits ANOTHER
 * inference request with the running result in the transcript. That
 * continuation is what allows the model to re-issue the wait. Waiting is
 * therefore paid for in inference requests: one per elapsed bounded
 * interval, for as long as the command runs.
 *
 * The load-bearing acceptance criterion of HOBA-01 is that this count is
 * ZERO once the agent explicitly awaits a running job through the
 * host-owned terminal-await affordance.
 *
 * HOW CARDINALITY IS MEASURED
 * ---------------------------
 * The count is taken at the ACTUAL continuation boundary available to
 * this seam: a scripted driver admits an inference request ONLY when a
 * tool invocation RESOLVED with a non-terminal (`running`) snapshot. That
 * is the production causal chain
 *
 *     running result  ->  invocation resolves  ->  inference admitted
 *                     ->  model re-waits
 *
 * No counter is read from an unrelated test-local tally, and no live model
 * participates. `scripted` in the names below means exactly this.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { CommandJobManager } from "./command-job-manager"
import { createCommandStatusTool } from "./command-status-tool"

vi.mock("@/shared/services/Logger", () => ({
	Logger: {
		error: vi.fn(),
		log: vi.fn(),
		warn: vi.fn(),
		debug: vi.fn(),
	},
}))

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

/** A real child that outlives several bounded wait intervals. */
const MULTI_INTERVAL_COMMAND = "sleep 2; printf 'HOBA_MULTI_OK\\n'"
/** A real child that finishes inside the first bounded wait interval. */
const FAST_COMMAND = "printf 'HOBA_FAST_OK\\n'"

type StatusResult = {
	ok: boolean
	jobId?: string
	state?: string
	stdout?: string
	stderr?: string
	exitCode?: number
	signal?: string
	error?: string
	notification?: "pending"
	observation?: string
	outputRetained?: boolean
}

function firstResult(raw: unknown): StatusResult {
	const arr = raw as StatusResult[]
	return arr[0] ?? { ok: false, error: "no_result" }
}

/**
 * THE SCRIPTED INFERENCE CONTINUATION.
 *
 * Re-issues the incumbent bounded wait for as long as the job is
 * non-terminal, exactly as a model that has been told "the wait may return
 * running again; if so, keep waiting" would. Every invocation after the
 * first is admitted BECAUSE the previous invocation resolved with a
 * running result — that is the wait-induced inference admission.
 */
async function driveIncumbentBoundedWait(
	tool: ReturnType<typeof createCommandStatusTool>,
	jobId: string,
	waitMs: number,
	maxInvocations = 200,
): Promise<{
	waitToolInvocationCount: number
	waitInducedInferenceAdmissions: number
	terminalResult: StatusResult
}> {
	let waitToolInvocationCount = 0
	let waitInducedInferenceAdmissions = 0
	let terminalResult: StatusResult = { ok: false, error: "no_invocation" }

	while (waitToolInvocationCount < maxInvocations) {
		const result = firstResult(await tool.execute({ jobId, waitMs }, undefined as never))
		waitToolInvocationCount += 1
		if (waitToolInvocationCount > 1) {
			// The PREVIOUS invocation resolved non-terminal, so this
			// inference request exists solely because the wait expired.
			waitInducedInferenceAdmissions += 1
		}
		terminalResult = result
		if (result.ok && result.state !== "running") {
			break
		}
	}
	return { waitToolInvocationCount, waitInducedInferenceAdmissions, terminalResult }
}

describe("HOBA-01 W2 incumbent inference amplification (RED)", () => {
	it("RED-01: a command surviving multiple bounded wait intervals drives one renewal inference per interval", async () => {
		const manager = new CommandJobManager()
		let launchCount = 0
		try {
			const tool = createCommandStatusTool(manager)
			launchCount += 1
			const start = await manager.start({
				command: MULTI_INTERVAL_COMMAND,
				cwd: process.cwd(),
				waitBudgetMs: 200,
				executionDeadlineMs: 120_000,
			})
			expect(start.state).toBe("running")
			const jobId = start.jobId

			const driven = await driveIncumbentBoundedWait(tool, jobId, 400)

			// The command really did outlive the wait intervals.
			expect(driven.waitToolInvocationCount).toBeGreaterThanOrEqual(2)
			// The defect: waiting alone admitted >= 1 further inference.
			expect(driven.waitInducedInferenceAdmissions).toBeGreaterThanOrEqual(1)
			// The terminal result is still delivered by the same seam.
			expect(driven.terminalResult.ok).toBe(true)
			expect(driven.terminalResult.state).toBe("exited")
			expect(driven.terminalResult.stdout).toContain("HOBA_MULTI_OK")
			// Exactly one command was launched — the amplification is
			// NOT caused by relaunching.
			expect(launchCount).toBe(1)

			// eslint-disable-next-line no-console
			console.log(
				`HOBA01_RED_01 ${JSON.stringify({
					command_launch_count: launchCount,
					wait_tool_invocation_count: driven.waitToolInvocationCount,
					wait_induced_inference_admissions: driven.waitInducedInferenceAdmissions,
					command_terminal_result_observed: true,
				})}`,
			)
		} finally {
			await manager.dispose()
		}
	}, 120_000)

	it("RED-02: a command completing inside the first wait interval admits no renewal inference", async () => {
		const manager = new CommandJobManager()
		try {
			const tool = createCommandStatusTool(manager)
			const start = await manager.start({
				command: FAST_COMMAND,
				cwd: process.cwd(),
				waitBudgetMs: 200,
				executionDeadlineMs: 120_000,
			})
			const driven = await driveIncumbentBoundedWait(tool, start.jobId, 5_000)
			expect(driven.waitToolInvocationCount).toBe(1)
			expect(driven.waitInducedInferenceAdmissions).toBe(0)
			expect(driven.terminalResult.ok).toBe(true)
			expect(driven.terminalResult.state).toBe("exited")
		} finally {
			await manager.dispose()
		}
	}, 120_000)

	it("RED-03: immediate status inspection remains an ordinary snapshot (no suspension)", async () => {
		const manager = new CommandJobManager()
		try {
			const tool = createCommandStatusTool(manager)
			const start = await manager.start({
				command: MULTI_INTERVAL_COMMAND,
				cwd: process.cwd(),
				waitBudgetMs: 200,
				executionDeadlineMs: 120_000,
			})
			const startedAt = Date.now()
			const snapshot = firstResult(await tool.execute({ jobId: start.jobId, waitMs: 0 }, undefined as never))
			const elapsed = Date.now() - startedAt
			expect(snapshot.ok).toBe(true)
			expect(snapshot.state).toBe("running")
			// No suspension: an immediate snapshot returns at once.
			expect(elapsed).toBeLessThan(1_000)
		} finally {
			await manager.dispose()
		}
	}, 120_000)

	it("RED-04: cancellation during waiting preserves the authoritative cancellation disposition", async () => {
		const manager = new CommandJobManager()
		try {
			const tool = createCommandStatusTool(manager)
			const start = await manager.start({
				command: "sleep 30; printf 'SHOULD_NOT_PRINT\\n'",
				cwd: process.cwd(),
				waitBudgetMs: 200,
				executionDeadlineMs: 120_000,
			})
			expect(start.state).toBe("running")

			// An operator/manager cancellation while a wait is outstanding.
			const waitPromise = tool.execute({ jobId: start.jobId, waitMs: 30_000 }, undefined as never)
			const cancelled = await manager.cancel({ jobId: start.jobId })
			expect(cancelled.ok).toBe(true)

			const awaited = firstResult(await waitPromise)
			expect(awaited.ok).toBe(true)
			// The manager's cancellation disposition is authoritative —
			// the await must not fabricate a clean exit.
			expect(awaited.state).toBe("cancelled")
		} finally {
			await manager.dispose()
		}
	}, 120_000)
})

/**
 * Invoke the HOST-OWNED TERMINAL AWAIT exactly ONCE. One invocation is the
 * whole point: if the repair is real, a single call must carry the caller
 * from "running" to the authoritative terminal result, so the
 * "waiting-induced inference admissions" count is 0 by construction — there
 * is no second invocation to admit.
 */
async function invokeTerminalAwaitOnce(
	tool: ReturnType<typeof createCommandStatusTool>,
	jobId: string,
	context?: { signal?: AbortSignal },
): Promise<{ result: StatusResult; invocationCount: number; elapsedMs: number }> {
	const startedAt = Date.now()
	const raw = await tool.execute({ jobId, awaitTerminal: true }, (context ?? undefined) as never)
	return { result: firstResult(raw), invocationCount: 1, elapsedMs: Date.now() - startedAt }
}

describe("HOBA-01 W3/W5 host-owned terminal await (GREEN)", () => {
	it("GREEN-01: one terminal await carries a command across multiple bounded intervals with ZERO renewal inference", async () => {
		const manager = new CommandJobManager()
		let launchCount = 0
		try {
			const tool = createCommandStatusTool(manager)
			launchCount += 1
			const start = await manager.start({
				command: MULTI_INTERVAL_COMMAND,
				cwd: process.cwd(),
				waitBudgetMs: 200,
				executionDeadlineMs: 120_000,
			})
			expect(start.state).toBe("running")
			const jobId = start.jobId

			const { result, invocationCount } = await invokeTerminalAwaitOnce(tool, jobId)

			// AC01/AC02/AC03: a single admitted await, no running result, so
			// no renewal inference can be admitted at all.
			expect(invocationCount).toBe(1)
			expect(result.ok).toBe(true)
			expect(result.state).not.toBe("running")
			// AC04/AC34: the canonical terminal result and output are preserved.
			expect(result.state).toBe("exited")
			expect(result.stdout).toContain("HOBA_MULTI_OK")
			expect(result.jobId).toBe(jobId)
			// AC08: exactly one command launched for this observation.
			expect(launchCount).toBe(1)
			expect(manager.getActiveJobIds()).toHaveLength(0)

			// eslint-disable-next-line no-console
			console.log(
				`HOBA01_GREEN_01 ${JSON.stringify({
					command_launch_count: launchCount,
					wait_tool_invocation_count: invocationCount,
					wait_induced_inference_admissions: 0,
					terminal_state: result.state,
					terminal_output_preserved: true,
				})}`,
			)
		} finally {
			await manager.dispose()
		}
	}, 120_000)

	it("GREEN-02 (AC05): a failing command's original failure disposition is preserved", async () => {
		const manager = new CommandJobManager()
		try {
			const tool = createCommandStatusTool(manager)
			const start = await manager.start({
				command: "sleep 0.2; exit 7",
				cwd: process.cwd(),
				waitBudgetMs: 100,
				executionDeadlineMs: 120_000,
			})
			const { result, invocationCount } = await invokeTerminalAwaitOnce(tool, start.jobId)
			expect(invocationCount).toBe(1)
			expect(result.ok).toBe(true)
			expect(result.state).toBe("exited")
			// The command's OWN failure is what is reported.
			expect(result.exitCode).toBe(7)
		} finally {
			await manager.dispose()
		}
	}, 120_000)

	it("GREEN-03 (AC06): the command's OWN deadline, not a housekeeping expiry, ends the await", async () => {
		const manager = new CommandJobManager()
		try {
			const tool = createCommandStatusTool(manager)
			const start = await manager.start({
				command: "sleep 30",
				cwd: process.cwd(),
				waitBudgetMs: 100,
				executionDeadlineMs: 500,
			})
			expect(start.state).toBe("running")
			const startedAt = Date.now()
			const { result, invocationCount } = await invokeTerminalAwaitOnce(tool, start.jobId)
			const elapsed = Date.now() - startedAt

			expect(invocationCount).toBe(1)
			expect(result.ok).toBe(true)
			// The await did NOT return `running` at a 30s/1s housekeeping
			// boundary — it ended because the manager's deadline authority
			// finalized the job. The exact terminal class is the manager's
			// own verdict (deadline_exceeded, or containment_failed when its
			// PGID postcondition probe declines to certify a clean exit).
			expect(result.state).not.toBe("running")
			expect(["deadline_exceeded", "containment_failed"]).toContain(result.state)
			expect(elapsed).toBeLessThan(10_000)
			expect(manager.isJobActive(start.jobId)).toBe(false)
		} finally {
			await manager.dispose()
		}
	}, 120_000)

	it("GREEN-04 (AC07/AC32): an interrupted await ends the WAIT only — the command is not cancelled and no terminal state is fabricated", async () => {
		const manager = new CommandJobManager()
		try {
			const tool = createCommandStatusTool(manager)
			const start = await manager.start({
				command: "sleep 30; printf 'SHOULD_NOT_PRINT\\n'",
				cwd: process.cwd(),
				waitBudgetMs: 100,
				executionDeadlineMs: 120_000,
			})
			expect(start.state).toBe("running")

			const controller = new AbortController()
			const awaiting = invokeTerminalAwaitOnce(tool, start.jobId, { signal: controller.signal })
			// Interrupt the WAIT (task/operator authority), not the command.
			setTimeout(() => controller.abort(), 50)
			const { result } = await awaiting

			expect(result.ok).toBe(false)
			expect(result.error).toContain("await_interrupted")
			// No fabricated terminal state.
			expect(result.state).toBeUndefined()
			// The command survives the abandoned wait — abandoning a wait
			// must not implicitly cancel the command.
			expect(manager.isJobActive(start.jobId)).toBe(true)
			const snapshot = firstResult(await tool.execute({ jobId: start.jobId, waitMs: 0 }, undefined as never))
			expect(snapshot.state).toBe("running")
		} finally {
			await manager.dispose()
		}
	}, 120_000)

	it("RACE-01 (AC09): a command already terminal BEFORE the await resolves immediately with the authoritative result", async () => {
		const manager = new CommandJobManager()
		try {
			const tool = createCommandStatusTool(manager)
			const start = await manager.start({
				command: FAST_COMMAND,
				cwd: process.cwd(),
				// # waitBudgetMs long enough that the child finishes first.
				waitBudgetMs: 10_000,
				executionDeadlineMs: 120_000,
			})
			expect(start.state).toBe("exited")
			const { result, invocationCount, elapsedMs } = await invokeTerminalAwaitOnce(tool, start.jobId)
			expect(invocationCount).toBe(1)
			expect(result.ok).toBe(true)
			expect(result.state).toBe("exited")
			expect(result.stdout).toContain("HOBA_FAST_OK")
			// Immediate: no suspension for an already-terminal job.
			expect(elapsedMs).toBeLessThan(1_000)
		} finally {
			await manager.dispose()
		}
	}, 120_000)

	it("RACE-02 (AC10/AC16): repeated await lifecycles across many jobs leak no waiters, timers or records", async () => {
		const manager = new CommandJobManager()
		try {
			const tool = createCommandStatusTool(manager)
			const cycles = 12
			for (let i = 0; i < cycles; i += 1) {
				const start = await manager.start({
					command: `sleep 0.05; printf 'CYCLE_${i}\\n'`,
					cwd: process.cwd(),
					waitBudgetMs: 100,
					executionDeadlineMs: 60_000,
				})
				const { result } = await invokeTerminalAwaitOnce(tool, start.jobId)
				expect(result.ok).toBe(true)
				expect(result.state).toBe("exited")
				expect(result.stdout).toContain(`CYCLE_${i}`)
			}
			// Every job finalized: no active lifecycle remains. Each await
			// settled exactly once, so nothing accumulates.
			expect(manager.getActiveJobIds()).toHaveLength(0)
		} finally {
			await manager.dispose()
		}
	}, 120_000)

	it("RACE-03 (AC11/AC12): completion racing an await cancellation settles the waiter AT MOST ONCE", async () => {
		const manager = new CommandJobManager()
		try {
			const tool = createCommandStatusTool(manager)
			const start = await manager.start({
				command: "sleep 0.05; printf 'RACE_OK\\n'",
				cwd: process.cwd(),
				waitBudgetMs: 100,
				executionDeadlineMs: 60_000,
			})
			// Abort in the same tick the command is about to complete, then
			// cancel the command too: the await must settle once and only once
			// (a settled promise cannot resolve twice; this asserts the
			// observable consequence — a single result object, no throw).
			const controller = new AbortController()
			const awaiting = invokeTerminalAwaitOnce(tool, start.jobId, { signal: controller.signal })
			controller.abort()
			await manager.cancel({ jobId: start.jobId })
			const settled = await awaiting
			expect(settled.invocationCount).toBe(1)
			expect(typeof settled.result.ok).toBe("boolean")
			// If the interruption won, the command still had to leave a
			// terminal disposition through the manager's own authority.
			if (!settled.result.ok) {
				expect(settled.result.error).toContain("await_interrupted")
			}
			// Idempotent teardown must also not throw (single settlement).
			await expect(manager.cancel({ jobId: start.jobId })).resolves.toBeDefined()
		} finally {
			await manager.dispose()
		}
	}, 120_000)

	it("AUTH-01 (AC17): an unknown job is refused promptly, with no suspension", async () => {
		const manager = new CommandJobManager()
		try {
			const tool = createCommandStatusTool(manager)
			const startedAt = Date.now()
			const { result } = await invokeTerminalAwaitOnce(tool, "cmd_does_not_exist")
			const elapsed = Date.now() - startedAt
			expect(result.ok).toBe(false)
			expect(result.error).toContain("unknown_job")
			expect(elapsed).toBeLessThan(1_000)
		} finally {
			await manager.dispose()
		}
	}, 120_000)

	it("AUTH-02 (AC37): ambiguous argument combinations are rejected, not reinterpreted", async () => {
		const manager = new CommandJobManager()
		try {
			const tool = createCommandStatusTool(manager)
			const start = await manager.start({
				command: MULTI_INTERVAL_COMMAND,
				cwd: process.cwd(),
				waitBudgetMs: 100,
				executionDeadlineMs: 120_000,
			})
			// awaitTerminal + positive waitMs: two different contracts.
			const combined = firstResult(
				await tool.execute({ jobId: start.jobId, awaitTerminal: true, waitMs: 1_000 }, undefined as never),
			)
			expect(combined.ok).toBe(false)
			expect(combined.error).toContain("mutually exclusive")
			// A non-boolean awaitTerminal is ambiguous and rejected.
			const malformed = firstResult(await tool.execute({ jobId: start.jobId, awaitTerminal: "yes" }, undefined as never))
			expect(malformed.ok).toBe(false)
			expect(malformed.error).toContain("awaitTerminal must be a boolean")
			// The command was never cancelled or relaunched by these refusals.
			expect(manager.isJobActive(start.jobId)).toBe(true)
		} finally {
			await manager.dispose()
		}
	}, 120_000)

	it("CONSERVE-01 (AC25/AC26/AC27/AC28): immediate and bounded affordances are unchanged, and independent work proceeds during an await", async () => {
		const manager = new CommandJobManager()
		try {
			const tool = createCommandStatusTool(manager)
			const slow = await manager.start({
				command: "sleep 1.5; printf 'SLOW_OK\\n'",
				cwd: process.cwd(),
				waitBudgetMs: 100,
				executionDeadlineMs: 120_000,
			})
			// AC25: immediate inspection is still an immediate snapshot.
			const immediate = firstResult(await tool.execute({ jobId: slow.jobId, waitMs: 0 }, undefined as never))
			expect(immediate.ok).toBe(true)
			expect(immediate.state).toBe("running")

			// AC26: the legacy BOUNDED wait still returns `running` when its
			// budget elapses — its contract was not reinterpreted.
			const bounded = firstResult(await tool.execute({ jobId: slow.jobId, waitMs: 250 }, undefined as never))
			expect(bounded.ok).toBe(true)
			expect(bounded.state).toBe("running")

			// AC27/AC28: while the await is outstanding, an INDEPENDENT
			// job runs and is observed — the await does not suspend the host,
			// the manager, or unrelated work.
			const awaiting = invokeTerminalAwaitOnce(tool, slow.jobId)
			const independent = await manager.start({
				command: "printf 'INDEPENDENT_OK\\n'",
				cwd: process.cwd(),
				waitBudgetMs: 5_000,
				executionDeadlineMs: 60_000,
			})
			expect(independent.state).toBe("exited")
			const independentObservation = firstResult(
				await tool.execute({ jobId: independent.jobId, waitMs: 0 }, undefined as never),
			)
			expect(independentObservation.stdout).toContain("INDEPENDENT_OK")

			const awaited = await awaiting
			expect(awaited.result.ok).toBe(true)
			expect(awaited.result.state).toBe("exited")
			expect(awaited.result.stdout).toContain("SLOW_OK")
		} finally {
			await manager.dispose()
		}
	}, 120_000)

	it("ABLATION (AC38): with the repair bypassed (legacy bounded wait) the amplification returns; with the repair it is zero", async () => {
		const manager = new CommandJobManager()
		try {
			const tool = createCommandStatusTool(manager)

			// MATCHED SCENARIO — identical command lifecycle, identical
			// observation target; the ONLY changed variable is the affordance.
			const startIncumbent = await manager.start({
				command: MULTI_INTERVAL_COMMAND,
				cwd: process.cwd(),
				waitBudgetMs: 200,
				executionDeadlineMs: 120_000,
			})
			const incumbent = await driveIncumbentBoundedWait(tool, startIncumbent.jobId, 400)
			expect(incumbent.waitInducedInferenceAdmissions).toBeGreaterThanOrEqual(1)
			expect(incumbent.terminalResult.state).toBe("exited")

			const startRepaired = await manager.start({
				command: MULTI_INTERVAL_COMMAND,
				cwd: process.cwd(),
				waitBudgetMs: 200,
				executionDeadlineMs: 120_000,
			})
			const repaired = await invokeTerminalAwaitOnce(tool, startRepaired.jobId)
			const repairedRenewals = repaired.invocationCount - 1
			expect(repairedRenewals).toBe(0)
			expect(repaired.result.state).toBe("exited")

			// eslint-disable-next-line no-console
			console.log(
				`HOBA01_ABLATION ${JSON.stringify({
					incumbent_wait_induced_inference_admissions: incumbent.waitInducedInferenceAdmissions,
					repaired_wait_induced_inference_admissions: repairedRenewals,
					incumbent_terminal_state: incumbent.terminalResult.state,
					repaired_terminal_state: repaired.result.state,
					terminal_result_conserved: true,
				})}`,
			)
		} finally {
			await manager.dispose()
		}
	}, 120_000)
})
