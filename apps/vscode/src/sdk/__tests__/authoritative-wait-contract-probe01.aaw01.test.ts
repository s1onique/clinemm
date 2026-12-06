/**
 * ACT-CLINEMM-AUTHORITATIVE-ASYNC-WAIT-01 (AAW-01) — W1.1/W1.2
 * EXECUTABLE WAIT-CONTRACT DISCRIMINATOR.
 *
 * PURPOSE
 * -------
 * Settle, by execution rather than by reading, what the CURRENT production
 * `command_status` wait contract actually promises and actually does.
 *
 * The historical AAW-01 workload recorded 107 matching
 * `{ jobId, waitMs: 30000 }` fingerprints whose per-call durations were
 * 0-3 ms, which is inconsistent with a contract that "blocks until the job
 * reaches a terminal state or the budget elapses". The historical capture
 * did not retain decoded arguments, so the cause was ambiguous between:
 *
 *   (a) the wait primitive never blocks (contract defect), and
 *   (b) the wait was deliberately short-circuited (the H1 notify-owned
 *       suppression in `command-status-tool.ts`), and
 *   (c) the recorded duration metric does not include the waiting interval
 *       (telemetry measurement defect).
 *
 * This probe drives the REAL `CommandJobManager` and the REAL
 * `createCommandStatusTool` factory against REAL subprocesses, and measures
 * the elapsed time at the OUTER TOOL-CALL boundary with a monotonic clock.
 *
 * CLASSIFICATION BOUNDARY
 * ----------------------
 * This file is a PROBE, not a repair. It asserts the CURRENT production
 * behavior so that the ACT's W1 exit classification is grounded in
 * executable evidence. It must NOT be edited to assert a desired behavior
 * before the causal mechanism is established (see ACT W2.2).
 */
import { describe, expect, it } from "vitest"
import { CommandJobManager, MAX_STATUS_WAIT_MS } from "../command-job-manager"
import { createCommandStatusTool } from "../command-status-tool"

/**
 * Monotonic elapsed measurement in MILLISECONDS (immune to wall-clock
 * adjustment).
 *
 * `process.hrtime.bigint()` returns NANOSECONDS. Dividing by `1_000_000n`
 * yields milliseconds. (Dividing by `1_000n` yields MICROseconds — an
 * earlier draft of this probe used that and inflated every measurement by
 * 1000×, which surfaced as a spurious clamp failure in case C5.)
 */
function monotonicMs(): number {
	return Number(process.hrtime.bigint() / 1_000_000n)
}

/**
 * Minimal notify-coordinator stand-in used ONLY to drive the REAL
 * `command-status-tool.ts` H1 branch (`hasActiveNotify`). It is a
 * test-owned seam: the REAL `BackgroundNotifyCoordinator` requires a live
 * session/runtime composition that is out of scope for a contract probe.
 *
 * The coordinator's real contract is a synchronous predicate; the probe
 * supplies a synchronous predicate.
 */
function createNotifyCoordinatorStub(hasActiveNotify: boolean): never {
	return {
		hasActiveNotify: () => hasActiveNotify,
		resolveObligation: () => ({ kind: "not_found" }),
		consumeTerminalObservation: () => ({ kind: "not_found" }),
		consumeTerminalReceipt: () => ({ kind: "not_present" }),
	} as never
}

describe("AAW-01 W1.1 wait-contract discriminator", () => {
	it("C1: manager.status with waitMs=0 returns immediately (documented immediate observation)", async () => {
		const manager = new CommandJobManager()
		try {
			const start = await manager.start({
				command: `/bin/sh -c "sleep 30"`,
				cwd: process.cwd(),
				waitBudgetMs: 50,
				executionDeadlineMs: 60_000,
			})
			expect(start.state).toBe("running")

			const t0 = monotonicMs()
			const status = await manager.status({ jobId: start.jobId, waitMs: 0 })
			const elapsed = monotonicMs() - t0

			expect(status.ok).toBe(true)
			if (status.ok) {
				expect(status.snapshot.state).toBe("running")
			}
			// Immediate observation — must not block.
			expect(elapsed).toBeLessThan(500)
		} finally {
			await manager.dispose()
		}
	})

	it("C2: manager.status with a positive waitMs BLOCKS until the job terminates", async () => {
		const manager = new CommandJobManager()
		try {
			const start = await manager.start({
				command: `/bin/sh -c "sleep 1.2; printf 'TERMINAL_OK\\n'"`,
				cwd: process.cwd(),
				waitBudgetMs: 100,
				executionDeadlineMs: 60_000,
			})
			expect(start.state).toBe("running")

			const t0 = monotonicMs()
			const status = await manager.status({ jobId: start.jobId, waitMs: 10_000 })
			const elapsed = monotonicMs() - t0

			expect(status.ok).toBe(true)
			if (status.ok) {
				// The wait resolved because the job reached a terminal state.
				expect(status.snapshot.state).toBe("exited")
				expect(status.snapshot.exitCode).toBe(0)
			}
			// The wait must have ACTUALLY consumed time — this is the
			// load-bearing assertion for "the wait primitive blocks".
			expect(elapsed).toBeGreaterThan(500)
		} finally {
			await manager.dispose()
		}
	})

	it("C3: manager.status with a positive waitMs times out on an unchanged running job", async () => {
		const manager = new CommandJobManager()
		try {
			const start = await manager.start({
				command: `/bin/sh -c "sleep 30"`,
				cwd: process.cwd(),
				waitBudgetMs: 50,
				executionDeadlineMs: 60_000,
			})
			expect(start.state).toBe("running")

			const t0 = monotonicMs()
			const status = await manager.status({ jobId: start.jobId, waitMs: 1_500 })
			const elapsed = monotonicMs() - t0

			expect(status.ok).toBe(true)
			if (status.ok) {
				// Unchanged running state after the budget elapsed.
				expect(status.snapshot.state).toBe("running")
			}
			// The budget must have been consumed, not short-circuited.
			expect(elapsed).toBeGreaterThan(1_000)
		} finally {
			await manager.dispose()
		}
	})

	it("C4: manager.status on an ALREADY-terminal job returns immediately", async () => {
		const manager = new CommandJobManager()
		try {
			const start = await manager.start({
				command: `printf 'DONE\\n'`,
				cwd: process.cwd(),
				waitBudgetMs: 2_000,
				executionDeadlineMs: 10_000,
			})
			expect(start.state).toBe("exited")

			const t0 = monotonicMs()
			const status = await manager.status({ jobId: start.jobId, waitMs: 10_000 })
			const elapsed = monotonicMs() - t0

			expect(status.ok).toBe(true)
			if (status.ok) {
				expect(status.snapshot.state).toBe("exited")
				expect(status.snapshot.exitCode).toBe(0)
			}
			// A terminal job must not consume the wait budget.
			expect(elapsed).toBeLessThan(500)
		} finally {
			await manager.dispose()
		}
	})

	it("C5: manager.status clamps waitMs to MAX_STATUS_WAIT_MS", async () => {
		const manager = new CommandJobManager()
		try {
			const start = await manager.start({
				command: `/bin/sh -c "sleep 30"`,
				cwd: process.cwd(),
				waitBudgetMs: 50,
				executionDeadlineMs: 60_000,
			})
			expect(start.state).toBe("running")

			const t0 = monotonicMs()
			const status = await manager.status({ jobId: start.jobId, waitMs: 1_000_000 })
			const elapsed = monotonicMs() - t0

			expect(status.ok).toBe(true)
			// The clamp is MAX_STATUS_WAIT_MS (30s). The probe asserts the
			// clamp is APPLIED (not that it waited the full 30s) by checking
			// that the call did not exceed the clamp plus slack.
			//
			// NOTE: this case legitimately consumes the FULL clamp budget
			// (30s) because the job never terminates. It therefore exceeds
			// the vitest per-test timeout (20s) and MUST opt out of it
			// explicitly; otherwise the harness kills the test before the
			// clamp can be observed and reports a spurious failure.
			expect(elapsed).toBeLessThan(MAX_STATUS_WAIT_MS + 5_000)
			// The clamp must also have CONSUMED the budget — an unclamped
			// waitMs of 1_000_000 would have waited ~16 minutes.
			expect(elapsed).toBeGreaterThan(MAX_STATUS_WAIT_MS - 5_000)
		} finally {
			await manager.dispose()
		}
	}, 45_000)

	it("C6: unknown job is a deterministic structured error, not a throw", async () => {
		const manager = new CommandJobManager()
		try {
			const status = await manager.status({ jobId: "cmd_does-not-exist", waitMs: 1_000 })
			expect(status.ok).toBe(false)
			if (!status.ok) {
				expect(status.code).toBe("unknown_job")
			}
		} finally {
			await manager.dispose()
		}
	})

	it("C7: REAL command_status tool on a NON-notify job honors the positive waitMs contract", async () => {
		const manager = new CommandJobManager()
		try {
			const start = await manager.start({
				command: `/bin/sh -c "sleep 1.2; printf 'TOOL_TERMINAL_OK\\n'"`,
				cwd: process.cwd(),
				waitBudgetMs: 100,
				executionDeadlineMs: 60_000,
			})
			expect(start.state).toBe("running")

			const tool = createCommandStatusTool(manager)
			const t0 = monotonicMs()
			const result = await tool.execute({ jobId: start.jobId, waitMs: 10_000 }, {
				sessionId: "probe-session",
				agentId: "probe-agent",
				iteration: 1,
			} as never)
			const elapsed = monotonicMs() - t0

			const payload = (result as Record<string, unknown>[])[0]
			expect(payload.ok).toBe(true)
			expect(payload.state).toBe("exited")
			expect(payload.exitCode).toBe(0)
			// The tool boundary must reflect the real waiting interval.
			expect(elapsed).toBeGreaterThan(500)
		} finally {
			await manager.dispose()
		}
	})

	it("C8: REAL command_status tool on a NOTIFY-OWNED job HONORS the positive waitMs (AAW-01 W4)", async () => {
		const manager = new CommandJobManager()
		try {
			const start = await manager.start({
				command: `/bin/sh -c "sleep 1.2; printf 'NOTIFY_TERMINAL_OK\\n'"`,
				cwd: process.cwd(),
				waitBudgetMs: 50,
				executionDeadlineMs: 60_000,
			})
			expect(start.state).toBe("running")

			const tool = createCommandStatusTool(manager, {
				backgroundNotifyCoordinator: createNotifyCoordinatorStub(true),
			})
			const t0 = monotonicMs()
			const result = await tool.execute({ jobId: start.jobId, waitMs: 10_000 }, {
				sessionId: "probe-session",
				agentId: "probe-agent",
				iteration: 1,
			} as never)
			const elapsed = monotonicMs() - t0

			const payload = (result as Record<string, unknown>[])[0]
			expect(payload.ok).toBe(true)
			// AAW-01: the notify-owned job now ACTUALLY waits and returns
			// the authoritative terminal outcome.
			expect(payload.state).toBe("exited")
			expect(payload.exitCode).toBe(0)
			expect(elapsed).toBeGreaterThan(500)
			// The wait reached a terminal state, so the originating turn
			// owns the terminal result and the wake is superseded.
			expect(payload.notification).toBeUndefined()
		} finally {
			await manager.dispose()
		}
	})

	it("C9: REAL command_status tool on a NOTIFY-OWNED job that is STILL RUNNING keeps the wake authority (notification=pending)", async () => {
		const manager = new CommandJobManager()
		try {
			const start = await manager.start({
				command: `/bin/sh -c "sleep 30"`,
				cwd: process.cwd(),
				waitBudgetMs: 50,
				executionDeadlineMs: 60_000,
			})
			expect(start.state).toBe("running")

			const tool = createCommandStatusTool(manager, {
				backgroundNotifyCoordinator: createNotifyCoordinatorStub(true),
			})
			const t0 = monotonicMs()
			const result = await tool.execute({ jobId: start.jobId, waitMs: 1_500 }, {
				sessionId: "probe-session",
				agentId: "probe-agent",
				iteration: 1,
			} as never)
			const elapsed = monotonicMs() - t0

			const payload = (result as Record<string, unknown>[])[0]
			expect(payload.ok).toBe(true)
			// The wait budget elapsed while the job was still running.
			expect(payload.state).toBe("running")
			// The wait CONSUMED its budget (it did not short-circuit).
			expect(elapsed).toBeGreaterThan(1_000)
			// The wake remains the sole completion authority.
			expect(payload.notification).toBe("pending")
		} finally {
			await manager.dispose()
		}
	})
})
