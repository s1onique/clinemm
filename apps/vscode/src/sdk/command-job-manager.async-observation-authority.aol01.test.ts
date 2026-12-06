/**
 * ACT-CLINEMM-ASYNC-OBSERVATION-LOOP-DETECTION-01 (AOL-01) — W4 (CORRECTION-01).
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
 * AOL-01 C1 CORRECTION-01 — WHAT CHANGED AND WHY
 * ----------------------------------------------
 * The previous revision of this file SKIPPED every row that required a
 * genuinely running job, on the stated ground that "the manager's supervised
 * spawn returns `spawn_failed` inside vitest here" and that this was "a
 * test-runner/sandbox limitation".
 *
 * That diagnosis was WRONG, and the wrong diagnosis is what produced the
 * skip. The actual cause is the Seatbelt-default-on contract
 * (ACT-CLINEMM-SEATBELT-DEFAULT-ON01): on darwin,
 * `resolveExperimentalSandboxMode()` returns `"seatbelt-experimental"` for any
 * unset/empty/`"seatbelt"` value, and `CommandJobManager.start()` then
 * FAIL-CLOSES with
 *
 *   "sandbox-unavailable: opt-in seatbelt-experimental but no backend resolved"
 *
 * BEFORE any `spawn()` call is attempted. The failure is therefore not a
 * subprocess-capability limitation at all — it is the manager's own
 * fail-closed sandbox contract refusing to execute without a Seatbelt backend.
 * The identical `spawn_failed` was already visible in the pre-existing
 * production suite `command-job-manager.test.ts` (18 of 20 rows failing the
 * same way), which is the SAME root cause and NOT an independent environment
 * limitation.
 *
 * The fix is the repository's EXISTING break-glass, already used by the
 * production real-process fixture
 * `apps/vscode/src/sdk/__tests__/containment-process-fixture.a2.test.ts`:
 * `CLINEMM_EXPERIMENTAL_SANDBOX=off` selects the CLASSIC supervised spawn
 * path — the same path the LIVE incident used. No production source is
 * modified, no new seam is introduced, and the production predicate under
 * test (`isAuthorizedBoundedObservationTarget`) is exercised DIRECTLY.
 *
 * The capability probe is retained, but it now probes the ACTUAL precondition
 * and its result is reported truthfully. A row whose precondition cannot be
 * met is reported NOT_EXECUTED (skipped), never promoted to a passing witness.
 *
 * EVIDENCE CLASSIFICATION (AOL-01 C1 CORRECTION-01).
 *
 * ESTABLISHED by this suite:
 *   - the PRODUCTION predicate `CommandJobManager.isAuthorizedBoundedObservationTarget`
 *     is exercised DIRECTLY (no stand-in, no re-implementation) against the
 *     REAL manager's authoritative job map, with REAL subprocesses and REAL
 *     ownership/deadline/lifecycle transitions.
 *
 * NOT ESTABLISHED by this suite (it does not claim them):
 *   - connected observation dispatch (no runtime, no orchestrator, no real
 *     `command_status` call is dispatched here),
 *   - loop-adjudication causality (that is established by the core AOL-01
 *     suites, at detector level only),
 *   - TWL conservation, production race qualification.
 *
 * NOT a live operator reproduction.
 */

import { type AgentToolContext } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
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

/**
 * A shell that ignores SIGTERM, so the manager's deadline watchdog fires
 * (the job's own timer) while the CHILD is still alive. That is what makes
 * the EXPIRED-DEADLINE row reachable at all: without it, the deadline timer
 * and the child exit race, and the job would simply become terminal.
 *
 * `trap '' TERM` makes the shell ignore SIGTERM; the inner `sleep` is a
 * separate process that DOES receive it and dies, but the shell stays alive
 * holding the job open until the manager escalates to SIGKILL.
 */
function stubbornShell(seconds: number): string {
	return `/bin/sh -c "trap '' TERM; sleep ${seconds}"`
}

const OWNER = "sess-owner-aol01"
const FOREIGN_OWNER = "sess-foreign-aol01"

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

beforeEach(() => {
	// The experimental Seatbelt sandbox is disabled so the fixture exercises
	// the CLASSIC supervised spawn path — the same path the LIVE incident
	// used, and the same pattern the existing production real-process
	// fixture `containment-process-fixture.a2.test.ts` uses.
	//
	// Without this, the darwin Seatbelt-default-on contract fails closed
	// with "sandbox-unavailable: ... no backend resolved" and NO subprocess
	// is ever spawned.
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})

afterEach(() => {
	if (originalSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	}
})

/**
 * ENVIRONMENT CAPABILITY PROBE.
 *
 * Probes the ACTUAL precondition of the running-job rows: can the manager
 * reach a genuinely `running` job in THIS environment? The probe result is
 * reported truthfully; rows whose precondition is unavailable are SKIPPED and
 * classified NOT_EXECUTED, never promoted to executed.
 */
let CAN_SPAWN_RUNNING_JOB = false
let PROBE_DIAGNOSTIC = ""
{
	// The probe runs at MODULE LOAD, so the break-glass must already be in
	// effect here — the `beforeEach` hook has not run yet. Set it
	// explicitly for the probe, then restore.
	const probeSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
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
		PROBE_DIAGNOSTIC = `state=${started.state}`
	} catch (error) {
		CAN_SPAWN_RUNNING_JOB = false
		PROBE_DIAGNOSTIC = `threw=${error instanceof Error ? error.message : String(error)}`
	} finally {
		await probe.dispose()
		if (probeSandbox === undefined) {
			delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		} else {
			process.env.CLINEMM_EXPERIMENTAL_SANDBOX = probeSandbox
		}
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
		// ...and the OWNER is eligible for the very same job, so the false
		// above is attributable to ownership and not to the job's absence.
		expect(manager.isAuthorizedBoundedObservationTarget(start.jobId, OWNER)).toBe(true)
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

	it.skipIf(!CAN_SPAWN_RUNNING_JOB)("A12b: a job that TRANSITIONS from running to terminal loses eligibility", async () => {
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

		// Genuinely running and eligible BEFORE the transition.
		expect(start.state).toBe("running")
		expect(manager.isAuthorizedBoundedObservationTarget(start.jobId, OWNER)).toBe(true)

		// Drive the REAL terminal transition through the production
		// cancel path, then await the production terminal transition.
		const cancelled = await manager.cancel({ jobId: start.jobId })
		expect(cancelled.ok).toBe(true)
		await start.terminalPromise

		// AFTER the transition the job is terminal: NOT eligible.
		expect(manager.isAuthorizedBoundedObservationTarget(start.jobId, OWNER)).toBe(false)

		// The actual terminal outcome is retrievable from the manager.
		const status = await manager.status({ jobId: start.jobId, waitMs: 0 })
		expect(status.ok).toBe(true)
		if (status.ok) {
			expect(status.snapshot.state).toBe("cancelled")
		}
	})

	it.skipIf(!CAN_SPAWN_RUNNING_JOB)("A10: an expired-deadline job is not indefinitely observable", async () => {
		manager = new CommandJobManager()
		const start = await manager.start(
			{
				command: stubbornShell(30),
				cwd: process.cwd(),
				waitBudgetMs: 100,
				// A deliberately tiny execution deadline.
				executionDeadlineMs: 1_000,
			},
			ownerContext(OWNER),
		)

		expect(start.state).toBe("running")
		// Before the deadline the job IS observable — so the post-deadline
		// false below is attributable to the deadline, not to the job.
		expect(manager.isAuthorizedBoundedObservationTarget(start.jobId, OWNER)).toBe(true)

		// Wait past the deadline so the manager's own deadline timer fires.
		await new Promise((resolve) => setTimeout(resolve, 2_500))

		expect(manager.isAuthorizedBoundedObservationTarget(start.jobId, OWNER)).toBe(false)
	})
})
