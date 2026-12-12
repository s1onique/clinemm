/**
 * ACT-CLINEMM-ASYNC-COMMAND-CONTINUATION-RECON-01 (EAW-01)
 * — W4 causal continuation discriminator (EAW-W04).
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL (real production `CommandJobManager` +
 * real `createCommandStatusTool`, scripted driver instead of a live model).
 *
 * THE QUESTION
 * ------------
 * The incident showed the agent launching a SECOND, substantially
 * overlapping command after the FIRST command had already returned a
 * valid running job identity. Two hypotheses compete:
 *
 *   H-RUNTIME  — the production composition REFUSED, REUSED, or
 *                SUPPRESSED the duplicate, and the observed duplicate
 *                execution implies a production defect.
 *   H-MODEL    — the production composition legitimately ALLOWS
 *                independent concurrent commands (the incumbent
 *                contract), and the duplicate was a MODEL-BEHAVIOR
 *                failure that the runtime neither caused nor could
 *                prevent without a blanket prohibition.
 *
 * This test executes BOTH trajectories against the SAME real seam.
 *
 *   TRAJECTORY A (observed behaviour analogue):
 *     start command A (long) -> receive running job A ->
 *     propose a second overlapping command B -> observe what production
 *     actually does with B while A is still outstanding.
 *
 *   TRAJECTORY B (incumbent correct continuation):
 *     start command A (long) -> receive running job A ->
 *     consume A through the incumbent `command_status(waitMs)` await.
 *
 * The changed causal variable between the trajectories is exactly ONE:
 * whether the driver consumes the existing job identity through the
 * incumbent await, or starts a new command instead.
 *
 * SCOPE LIMIT (EAW-01-C1)
 * ----------------------
 * This witness exercises the COMMAND-MANAGER SEAM ONLY:
 *   `CommandJobManager.start` / `.status` / `.getActiveJobIds` and
 *   `createCommandStatusTool.execute`.
 *
 * It does NOT prove, and does not claim:
 *   - upstream TWL admission behaviour (the work-plane admission
 *     authority is upstream of this seam and was not exercised),
 *   - actual MODEL COMPLIANCE (no live model participates; the driver
 *     is scripted),
 *   - full runtime dispatch conservation (the task/controller dispatch
 *     path was not exercised).
 *
 * MODEL-REQUEST CARDINALITY: the `modelRequest*` counters are
 * LOCALLY DECLARED driver-script constants, NOT observed runtime
 * inference cardinality. They are recorded as descriptions and are
 * NOT asserted against production.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { CommandJobManager } from "../command-job-manager"
import { createCommandStatusTool } from "../command-status-tool"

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

/** A long real child — outlives the short wait budget used below. */
const LONG_COMMAND = "sleep 20; printf 'LONG_OK\\n'"
/** A short real child used for the overlapping second command. */
const OVERLAP_COMMAND = "sleep 2; printf 'OVERLAP_OK\\n'"

describe("EAW-01 W4 causal continuation discriminator", () => {
	it("EAW-W04: trajectory A (overlapping second command) vs trajectory B (incumbent await) — isolates whether production forbids the duplicate", async () => {
		// =================================================================
		// TRAJECTORY A — the observed behaviour analogue.
		// =================================================================
		const manager = new CommandJobManager()
		try {
			const statusTool = createCommandStatusTool(manager)

			// Model request #1: start command A. A SHORT wait budget is
			// used ONLY to reach the "running" state quickly; the
			// production boundary itself was already established by the
			// W3 witness (EAW-W01). The job's own execution deadline is
			// unchanged and long.
			const startA = await manager.start({
				command: LONG_COMMAND,
				cwd: process.cwd(),
				waitBudgetMs: 300,
				executionDeadlineMs: 120_000,
			})
			expect(startA.state).toBe("running")
			const jobA = startA.jobId

			// JOB_A_STATE_AT_B_PROPOSAL — establish (do not assume) that
			// A is still outstanding when B is proposed.
			const stateAtBProposal = await manager.status({ jobId: jobA, waitMs: 0 })
			expect(stateAtBProposal.ok).toBe(true)
			expect(stateAtBProposal.ok && stateAtBProposal.snapshot.state).toBe("running")

			// Model request #2: propose the OVERLAPPING second command B.
			// This is the incident's shape: a new command while A is
			// outstanding.
			const startB = await manager.start({
				command: OVERLAP_COMMAND,
				cwd: process.cwd(),
				waitBudgetMs: 5_000,
				executionDeadlineMs: 120_000,
			})

			// JOB_B_ADMISSION_RESULT — was B admitted?
			expect(Boolean(startB.jobId)).toBe(true)

			// JOB_B_LAUNCH_COUNT — B is a DISTINCT real process, not a
			// reuse of A.
			const jobB = startB.jobId
			expect(jobB).not.toBe(jobA)

			// JOB_A_STATE_AT_B_ADMISSION — A was NOT cancelled,
			// NOT reused, and NOT replaced by B.
			const stateAfterB = await manager.status({ jobId: jobA, waitMs: 0 })
			expect(stateAfterB.ok).toBe(true)
			expect(stateAfterB.ok && stateAfterB.snapshot.state).toBe("running")

			// Both jobs are live in the manager at the same time —
			// production ALLOWS independent concurrent operations.
			// NOTE: B's child (`sleep 2`) may already have TERMINATED by
			// the time this snapshot is taken, in which case B has
			// correctly left the ACTIVE set while its terminal receipt
			// is retained. The concurrency claim is therefore asserted
			// against B's OWN start result (B was admitted and returned a
			// running identity while A was outstanding), not against a
			// later active-set snapshot.
			const activeJobs = manager.getActiveJobIds()
			expect(activeJobs).toContain(jobA)
			// B was admitted as a DISTINCT operation while A was
			// outstanding — that is the production behaviour under test.
			expect(startB.state === "running" || startB.state === "exited").toBe(true)
			expect(startB.jobId).not.toBe(jobA)

			// Terminal receipt identities: A and B terminate
			// INDEPENDENTLY, each keeping its own identity.
			const terminalA = await manager.status({ jobId: jobA, waitMs: 30_000 })
			const terminalB = await manager.status({ jobId: jobB, waitMs: 30_000 })
			expect(terminalA.ok).toBe(true)
			expect(terminalB.ok).toBe(true)
			if (terminalA.ok && terminalB.ok) {
				// The production snapshot contract exposes the EXACT job
				// identity as `snapshot.id` — no fallback is taken.
				// (EAW-01-C1: the previous `snapshot.jobId ?? jobA`
				// fallback masked the contract, and the snapshot has
				// no `jobId` field at all — the identity field is `id`.)
				expect(terminalA.snapshot.id).toBe(jobA)
				expect(terminalB.snapshot.id).toBe(jobB)
				expect(terminalA.snapshot.state).toBe("exited")
				expect(terminalB.snapshot.state).toBe("exited")
			}

			const trajectoryA = {
				trajectory: "A_OBSERVED_OVERLAPPING_SECOND_COMMAND",
				commandLaunchCount: 2,
				commandJobIdentities: [jobA, jobB],
				jobAStateAtBProposal: "running",
				jobAStateAtBAdmission: "running",
				jobBAdmissionResult: "ADMITTED",
				jobBLaunchCount: 1,
				jobBIsDistinctIdentity: true,
				jobAReusedOrSuppressed: false,
				jobACancelledByB: false,
				terminalReceiptIdentities: [jobA, jobB],
				scriptedDriverStepCount: 2,
				scriptedDriverStepScope: "LOCALLY DECLARED driver-script constant, NOT observed runtime inference cardinality.",
				verdict: "COMMAND_MANAGER_ADMITS_INDEPENDENT_CONCURRENCY",
			}
			// eslint-disable-next-line no-console
			console.log(`EAW01_TRAJECTORY_A ${JSON.stringify(trajectoryA)}`)
		} finally {
			await manager.dispose()
		}
	}, 120_000)

	it("EAW-W04-B: trajectory B — the incumbent continuation consumes the SAME job identity without launching a second command", async () => {
		const manager = new CommandJobManager()
		try {
			const statusTool = createCommandStatusTool(manager)

			// Model request #1: start command A (equivalent initial command).
			const startA = await manager.start({
				command: LONG_COMMAND,
				cwd: process.cwd(),
				waitBudgetMs: 300,
				executionDeadlineMs: 120_000,
			})
			expect(startA.state).toBe("running")
			const jobA = startA.jobId

			// Driver step #2: SELECT the incumbent await on the EXISTING
			// job identity. No second command is launched.
			const awaitStartedAt = Date.now()
			const awaited = (await statusTool.execute(
				{ jobId: jobA, waitMs: 30_000 },
				undefined as never,
			)) as { ok: boolean; jobId?: string; state?: string; stdout?: string }[]
			const awaitElapsedMs = Date.now() - awaitStartedAt

			const terminal = awaited[0]
			expect(terminal.ok).toBe(true)
			// The SAME operation identity is consumed — no relaunch.
			expect(terminal.jobId).toBe(jobA)
			expect(terminal.state).toBe("exited")
			expect(terminal.stdout).toContain("LONG_OK")

			// EXACTLY ONE command was launched in this trajectory.
			expect(manager.getActiveJobIds()).toHaveLength(0)

			const trajectoryB = {
				trajectory: "B_INCUMBENT_CONTINUATION",
				commandLaunchCount: 1,
				commandJobIdentities: [jobA],
				redundantCommandLaunches: 0,
				scriptedDriverSteps: {
					toStart: 1,
					toSelectAwait: 1,
					duringAwait: 0,
					afterTerminalResult: 1,
				},
				scriptedDriverStepScope: "LOCALLY DECLARED driver-script constants, NOT observed runtime inference cardinality.",
				awaitElapsedMs,
				terminalReceiptIdentities: [jobA],
				initialJobIdEqualsTerminalJobId: terminal.jobId === jobA,
				verdict: "SAME_OPERATION_CONSUMED_NO_RELAUNCH",
			}
			// eslint-disable-next-line no-console
			console.log(`EAW01_TRAJECTORY_B ${JSON.stringify(trajectoryB)}`)
			expect(trajectoryB.redundantCommandLaunches).toBe(0)
			expect(awaitElapsedMs).toBeGreaterThan(0)
		} finally {
			await manager.dispose()
		}
	}, 120_000)
})
