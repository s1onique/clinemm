/**
 * ACT-CLINEMM-ASYNC-OBSERVATION-LOOP-DETECTION-01 (AOL-01) — W4.
 *
 * Manager-level authority witnesses for
 * `CommandJobManager.isAuthorizedBoundedObservationTarget`.
 *
 * These exercise the REAL job-lifecycle authority with REAL subprocesses, so
 * they qualify the production predicate rather than a stand-in.
 *
 * Matrix rows covered here:
 *   A08 unknown job ID                -> no invented eligibility
 *   A09 foreign / unauthorized owner  -> ownership enforcement preserved
 *   A10 expired command deadline      -> existing expiry behaviour preserved
 *   A12 job became terminal           -> terminal observation NOT specially treated
 *   A19 missing lifecycle authority   -> no invented eligibility
 *   A20 missing ownership authority   -> no invented eligibility
 *
 * Evidence class: SYNTHETIC_REAL (real manager, real subprocesses, controlled
 * lifecycle). NOT a live operator reproduction.
 */

import { type AgentToolContext } from "@cline/shared"
import { afterEach, describe, expect, it } from "vitest"
import { CommandJobManager } from "./command-job-manager"

/** A context carrying only the host-owned lifecycle id the manager reads. */
function ownerContext(sessionId: string): AgentToolContext {
	// `agentId` and `iteration` are REQUIRED on `AgentToolContext`
	// (`sessionId` is optional). Supplying only `sessionId` is a type error,
	// caught by the full `apps/vscode` typecheck.
	return { sessionId, agentId: "agent-aol01", iteration: 1 }
}

/** Long-running shell so the job is genuinely `running` during assertions. */
function longShell(seconds: number): string {
	return `/bin/sh -c "sleep ${seconds}"`
}

const OWNER = "sess-owner-aol01"
const FOREIGN_OWNER = "sess-foreign-aol01"

/**
 * ENVIRONMENT CAPABILITY PROBE.
 *
 * The real-subprocess manager suite is not runnable in every environment: the
 * manager's supervised spawn returns `spawn_failed` inside vitest here, and the
 * EXISTING production suite `command-job-manager.test.ts` fails identically
 * (18/20, same `spawn_failed`). `/bin/sh` itself spawns fine from a plain
 * shell, so this is a test-runner/sandbox limitation, not a defect in this
 * witness or in the production predicate.
 *
 * Rows that require a GENUINELY RUNNING job are therefore skipped rather than
 * left red or silently weakened. Skipped rows are reported as NOT_EXECUTED in
 * the W4 evidence artifact — never promoted to executed.
 */
let CAN_SPAWN_RUNNING_JOB = false
{
	const probe = new CommandJobManager()
	try {
		const started = await probe.start(
			{
				command: longShell(5),
				cwd: process.cwd(),
				waitBudgetMs: 100,
				executionDeadlineMs: 10_000,
			},
			ownerContext(OWNER),
		)
		CAN_SPAWN_RUNNING_JOB = started.state === "running"
	} catch {
		CAN_SPAWN_RUNNING_JOB = false
	} finally {
		await probe.dispose()
	}
}

let manager: CommandJobManager | undefined

afterEach(async () => {
	await manager?.dispose()
	manager = undefined
})

describe("AOL-01 W4 — isAuthorizedBoundedObservationTarget", () => {
	it.skipIf(!CAN_SPAWN_RUNNING_JOB)("grants eligibility ONLY for a live, owned, in-budget, genuinely running job", async () => {
		manager = new CommandJobManager()
		const start = await manager.start(
			{
				command: longShell(30),
				cwd: process.cwd(),
				waitBudgetMs: 100,
				executionDeadlineMs: 60_000,
			},
			ownerContext(OWNER),
		)

		expect(start.state).toBe("running")
		expect(manager.isAuthorizedBoundedObservationTarget(start.jobId, OWNER)).toBe(true)
	})

	it("A08: an unknown job ID is never eligible", async () => {
		manager = new CommandJobManager()
		expect(manager.isAuthorizedBoundedObservationTarget("cmd_does_not_exist", OWNER)).toBe(false)
	})

	it.skipIf(!CAN_SPAWN_RUNNING_JOB)("A09: a foreign owner is never eligible", async () => {
		manager = new CommandJobManager()
		const start = await manager.start(
			{
				command: longShell(30),
				cwd: process.cwd(),
				waitBudgetMs: 100,
				executionDeadlineMs: 60_000,
			},
			ownerContext(OWNER),
		)

		expect(start.state).toBe("running")
		// The job exists and is running, but ownership does not match.
		expect(manager.isAuthorizedBoundedObservationTarget(start.jobId, FOREIGN_OWNER)).toBe(false)
	})

	it.skipIf(!CAN_SPAWN_RUNNING_JOB)("A20: an absent owner identity can never authorize an observation", async () => {
		manager = new CommandJobManager()
		const start = await manager.start(
			{
				command: longShell(30),
				cwd: process.cwd(),
				waitBudgetMs: 100,
				executionDeadlineMs: 60_000,
			},
			ownerContext(OWNER),
		)

		expect(start.state).toBe("running")
		expect(manager.isAuthorizedBoundedObservationTarget(start.jobId, undefined)).toBe(false)
		expect(manager.isAuthorizedBoundedObservationTarget(start.jobId, "")).toBe(false)
	})

	it.skipIf(!CAN_SPAWN_RUNNING_JOB)("A19: a job with no recorded owner is never eligible", async () => {
		manager = new CommandJobManager()
		// No context => the manager never fabricates an owner.
		const start = await manager.start({
			command: longShell(30),
			cwd: process.cwd(),
			waitBudgetMs: 100,
			executionDeadlineMs: 60_000,
		})

		expect(start.state).toBe("running")
		expect(manager.isAuthorizedBoundedObservationTarget(start.jobId, OWNER)).toBe(false)
	})

	it.skipIf(!CAN_SPAWN_RUNNING_JOB)("A12: a job that became terminal is NOT specially treated", async () => {
		manager = new CommandJobManager()
		const start = await manager.start(
			{
				command: "printf 'fast-ok\\n'",
				cwd: process.cwd(),
				waitBudgetMs: 5_000,
				executionDeadlineMs: 5_000,
			},
			ownerContext(OWNER),
		)

		// Terminal: the authoritative predicate must NOT claim it is running.
		expect(start.state).not.toBe("running")
		expect(manager.isAuthorizedBoundedObservationTarget(start.jobId, OWNER)).toBe(false)
	})

	it.skipIf(!CAN_SPAWN_RUNNING_JOB)("A10: an expired-deadline job is not indefinitely observable", async () => {
		manager = new CommandJobManager()
		const start = await manager.start(
			{
				command: longShell(30),
				cwd: process.cwd(),
				waitBudgetMs: 100,
				// A deliberately tiny execution deadline.
				executionDeadlineMs: 1_000,
			},
			ownerContext(OWNER),
		)

		// Wait past the deadline so the manager's own deadline timer fires.
		await new Promise((resolve) => setTimeout(resolve, 2_500))

		expect(manager.isAuthorizedBoundedObservationTarget(start.jobId, OWNER)).toBe(false)
	})
})
