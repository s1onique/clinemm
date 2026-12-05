/**
 * ACT-CLINEMM-TURN-OWNERSHIP-CLOSURE-01 / A2
 * BOUNDED REAL-PROCESS CONTAINMENT FIXTURE.
 *
 * PURPOSE (ACT Amendment A, A2)
 * -----------------------------
 * Build a small, platform-appropriate process fixture on top of the EXISTING
 * production command manager and exercise the REAL process topologies that the
 * LIVE containment incident depends on, so the containment classification is
 * established from REAL SUBPROCESS EXECUTION rather than from an injected
 * boolean.
 *
 * WHAT IS REAL HERE
 * -----------------
 *   - the REAL `CommandJobManager` (no seam is overridden),
 *   - the REAL supervisor (`spawnSupervisableShellCommand` from `@cline/core`),
 *   - the REAL default terminal postcondition probe (`kill(-pgid, 0)`).
 *
 * The ONLY test-side additions are READ-ONLY observation sinks:
 *   - `onCommandJobLifecycle` (reads the manager's OWN classification), and
 *   - the existing NEPCR01 observation harness (reads kernel truth AFTER the
 *     manager has already made its own decision).
 *
 * WHAT IS SIMULATED (and therefore SEPARATELY LABELLED)
 * ------------------------------------------------------
 * One test drives the `containment_failed` classification through the
 * INJECTED `terminalPostconditionProbe` seam. It is explicitly named
 * `SIMULATED` and it asserts the production CONSERVATION invariant, never a
 * production decision. Every other test in this file is REAL PROCESS.
 *
 * TOPOLOGIES EXERCISED
 * ---------------------
 *   F1  normal foreground command
 *   F2  background subshell whose parent exits first
 *   F3  background descendant INHERITING the stdout descriptor
 *   F4  background descendant REDIRECTING its descriptors
 *   F5  runtime interruption while the job is still active
 *   F6  graceful termination followed by the existing escalation path
 *
 * SAFETY RULES HONOURED (ACT A2)
 * -------------------------------
 *   - short controlled lifetimes (descendants sleep for a bounded time),
 *   - a dedicated temporary directory per test (cwd),
 *   - EXPLICIT process identities only: the descendant PID is read back from
 *     the workload's own stdout and terminated by that exact PID. No
 *     process-NAME-based termination is used anywhere,
 *   - guaranteed cleanup: every descendant PID this file creates is killed by
 *     exact PID in `afterEach`, and every manager is disposed,
 *   - unrelated processes are never signalled: only PIDs this file itself
 *     spawned are ever touched.
 */

import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { type CommandJobLifecycleEvent, CommandJobManager } from "../command-job-manager"

const isPosix = process.platform !== "win32"

/** Liveness of an EXPLICIT pid (POSIX `kill(pid, 0)` semantics). */
function isAlive(pid: number): boolean {
	if (!isPosix) return true
	try {
		process.kill(pid, 0)
		return true
	} catch (error) {
		return !(error instanceof Error && (error as NodeJS.ErrnoException).code === "ESRCH")
	}
}

/**
 * Every descendant PID this file creates, so `afterEach` can guarantee
 * cleanup by EXACT PID. Never a name, never a pattern.
 */
const spawnedDescendants: number[] = []

/** Read the descendant PID the workload printed for us. */
function readDescendant(stdout: string): number | undefined {
	const match = /DESC=(\d+)/.exec(stdout)
	if (!match) return undefined
	const pid = Number(match[1])
	if (!Number.isFinite(pid) || pid <= 0) return undefined
	spawnedDescendants.push(pid)
	return pid
}

/** Terminate ONE explicitly-known descendant. Never by name. */
function killDescendant(pid: number): void {
	if (!isPosix) return
	try {
		process.kill(pid, "SIGKILL")
	} catch {
		// Already gone — nothing to clean up.
	}
}

let workdir: string
const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

beforeEach(() => {
	// The experimental Seatbelt sandbox is disabled so the fixture exercises
	// the CLASSIC supervised path (the one the LIVE incident used).
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	workdir = mkdtempSync(join(tmpdir(), "toc01-a2-"))
})

afterEach(() => {
	if (originalSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	}
	for (const pid of spawnedDescendants.splice(0, spawnedDescendants.length)) {
		killDescendant(pid)
	}
	rmSync(workdir, { recursive: true, force: true })
})

/** The REAL manager with the REAL supervisor and the REAL default probe. */
function buildRealManager(events: CommandJobLifecycleEvent[]): CommandJobManager {
	return new CommandJobManager({
		maxWaitBudgetMs: 5_000,
		maxExecutionDeadlineMs: 60_000,
		onCommandJobLifecycle: (event) => events.push(event),
	})
}

function cleanupEvents(events: CommandJobLifecycleEvent[], jobId: string): CommandJobLifecycleEvent[] {
	return events.filter((event) => event.jobId === jobId)
}

/** Bounded wait for an EXPLICIT pid to disappear. */
async function waitForGone(pid: number, timeoutMs: number): Promise<boolean> {
	const deadline = Date.now() + timeoutMs
	while (Date.now() < deadline) {
		if (!isAlive(pid)) return true
		await new Promise((r) => setTimeout(r, 50))
	}
	return !isAlive(pid)
}

/**
 * A descendant that IGNORES SIGTERM. It survives the manager's graceful
 * TERM step, so the ES existing escalation path is exercised and the
 * descendant is observably alive while the parent's exit resolves.
 */
const TERM_IGNORING_DESCENDANT = `sh -c 'trap "" TERM; sleep 30'`

describe("ACT-CLINEMM-TURN-OWNERSHIP-CLOSURE-01 / A2 real-process containment fixture", () => {
	it("F1 (REAL): a normal foreground command exits cleanly with no containment failure", async () => {
		const events: CommandJobLifecycleEvent[] = []
		const manager = buildRealManager(events)
		try {
			const started = await manager.start({
				command: "printf 'a2-foreground-ok\\n'",
				cwd: workdir,
				waitBudgetMs: 5_000,
				executionDeadlineMs: 10_000,
			})
			expect(started.state).toBe("exited")
			expect(started.exitCode).toBe(0)
			expect(started.stdout).toContain("a2-foreground-ok")
			await started.terminalPromise

			const status = await manager.status({ jobId: started.jobId, waitMs: 0 })
			expect(status.ok).toBe(true)
			if (status.ok) {
				expect(status.snapshot.state).toBe("exited")
				// A clean exit establishes containment: no containment failure.
				expect(status.snapshot.containmentFailed).toBeUndefined()
			}
			const jobEvents = cleanupEvents(events, started.jobId)
			expect(jobEvents.filter((e) => e.event === "command_job_containment_failed")).toHaveLength(0)
		} finally {
			await manager.dispose()
		}
	})

	it("F2 (REAL): a background subshell whose parent exits first does NOT establish containment of the descendant", async () => {
		const events: CommandJobLifecycleEvent[] = []
		const manager = buildRealManager(events)
		try {
			// The parent spawns a background SUB-SHELL and exits immediately.
			// The sub-shell redirects its own descriptors so the parent's
			// stdout closes on exit (the parent's exit must resolve), but the
			// sub-shell itself survives.
			const started = await manager.start({
				command: `${TERM_IGNORING_DESCENDANT} >/dev/null 2>&1 & echo DESC=$!; exit 0`,
				cwd: workdir,
				waitBudgetMs: 5_000,
				executionDeadlineMs: 10_000,
			})
			await started.terminalPromise

			const descendantPid = readDescendant(started.stdout)
			expect(descendantPid).toBeTypeOf("number")
			// THE LOAD-BEARING FACT: the parent has exited and the job has
			// reached a terminal state, yet the descendant is STILL ALIVE.
			// An exited parent therefore does NOT establish containment.
			expect(isAlive(descendantPid as number)).toBe(true)
		} finally {
			await manager.dispose()
		}
	})

	it("F3 (REAL): a background descendant INHERITING the stdout descriptor keeps the job RUNNING past the wait budget", async () => {
		const events: CommandJobLifecycleEvent[] = []
		const manager = buildRealManager(events)
		try {
			// The descendant inherits stdout, so the pipe stays open and the
			// supervisor's exit resolution is DELAYED until the descendant is
			// gone. The job is therefore still RUNNING when the wait budget
			// expires.
			const started = await manager.start({
				command: `${TERM_IGNORING_DESCENDANT} & echo DESC=$!`,
				cwd: workdir,
				waitBudgetMs: 300,
				executionDeadlineMs: 10_000,
			})
			expect(started.state).toBe("running")
			const descendantPid = readDescendant(started.stdout)
			expect(descendantPid).toBeTypeOf("number")
			expect(isAlive(descendantPid as number)).toBe(true)
		} finally {
			await manager.dispose()
		}
	})

	it("F4 (REAL): a background descendant REDIRECTING its descriptors lets the parent exit resolve while the descendant is still alive", async () => {
		const events: CommandJobLifecycleEvent[] = []
		const manager = buildRealManager(events)
		try {
			// The descendant redirects its descriptors, so the parent's stdout
			// closes on exit and the supervisor's exit promise resolves while
			// the descendant is STILL ALIVE. This is the LIVE shape: the exit
			// resolution can happen while owned work is alive.
			const started = await manager.start({
				command: `${TERM_IGNORING_DESCENDANT} >/dev/null 2>&1 & echo DESC=$!; exit 0`,
				cwd: workdir,
				waitBudgetMs: 5_000,
				executionDeadlineMs: 10_000,
			})
			await started.process.exit

			const descendantPid = readDescendant(started.stdout)
			expect(descendantPid).toBeTypeOf("number")
			// The parent exited; the descendant is still alive.
			expect(isAlive(descendantPid as number)).toBe(true)

			await started.terminalPromise
			// The manager reached a terminal state for the job.
			const status = await manager.status({ jobId: started.jobId, waitMs: 0 })
			expect(status.ok).toBe(true)
			if (status.ok) {
				expect(status.snapshot.state).not.toBe("running")
			}
		} finally {
			await manager.dispose()
		}
	})

	it("F5 (REAL): a runtime interruption while the job is still active terminates the owned group", async () => {
		const events: CommandJobLifecycleEvent[] = []
		const manager = buildRealManager(events)
		try {
			const started = await manager.start({
				command: `${TERM_IGNORING_DESCENDANT} & echo DESC=$!`,
				cwd: workdir,
				waitBudgetMs: 300,
				executionDeadlineMs: 30_000,
			})
			expect(started.state).toBe("running")
			const descendantPid = readDescendant(started.stdout)
			expect(descendantPid).toBeTypeOf("number")
			expect(isAlive(descendantPid as number)).toBe(true)

			// The runtime interruption: the host cancels the running job.
			const cancelled = await manager.cancel({ jobId: started.jobId, origin: "other:a2-fixture" })
			expect(cancelled.ok).toBe(true)
			await started.terminalPromise

			// The owned group must be gone after the termination sequence.
			const gone = await waitForGone(descendantPid as number, 15_000)
			expect(gone).toBe(true)

			const jobEvents = cleanupEvents(events, started.jobId)
			// The production termination sequence ran.
			expect(jobEvents.some((e) => e.event === "command_job_termination_started")).toBe(true)
			expect(jobEvents.some((e) => e.event === "command_job_primary_group_probe")).toBe(true)
		} finally {
			await manager.dispose()
		}
	}, 30_000)

	it("F6 (REAL): graceful termination of a SIGTERM-ignoring descendant escalates and still reaps the group", async () => {
		const events: CommandJobLifecycleEvent[] = []
		const manager = buildRealManager(events)
		try {
			const started = await manager.start({
				command: `${TERM_IGNORING_DESCENDANT} & echo DESC=$!`,
				cwd: workdir,
				waitBudgetMs: 300,
				executionDeadlineMs: 30_000,
			})
			const descendantPid = readDescendant(started.stdout)
			expect(descendantPid).toBeTypeOf("number")

			await manager.cancel({ jobId: started.jobId, origin: "other:a2-fixture" })
			await started.terminalPromise

			// The descendant IGNORES SIGTERM, so only the escalation path can
			// reap it. It MUST still be reaped.
			const gone = await waitForGone(descendantPid as number, 20_000)
			expect(gone).toBe(true)

			const jobEvents = cleanupEvents(events, started.jobId)
			expect(jobEvents.some((e) => e.event === "command_job_primary_group_probe")).toBe(true)
			const cleanup = jobEvents.find((e) => e.event === "command_job_primary_group_cleanup")
			expect(cleanup).toBeDefined()
			if (cleanup && cleanup.event === "command_job_primary_group_cleanup") {
				// The AUTHORITATIVE postcondition probe must report the group
				// as gone once the escalation has completed.
				expect(cleanup.postcondition).toBe("gone")
			}
		} finally {
			await manager.dispose()
		}
	}, 40_000)

	it("SIMULATED: an injected `alive` postcondition probe drives the production containment-failure classification", async () => {
		// NOT a real-process test. The ONLY thing injected is the
		// postcondition probe verdict; the manager, the supervisor and the
		// finalize() path are all REAL. This asserts the PRODUCTION
		// CONSERVATION invariant: the manager must NOT claim a clean terminal
		// state when the owned group is reported alive.
		const events: CommandJobLifecycleEvent[] = []
		const manager = new CommandJobManager({
			maxWaitBudgetMs: 5_000,
			maxExecutionDeadlineMs: 30_000,
			terminalPostconditionProbe: () => "alive",
			onCommandJobLifecycle: (event) => events.push(event),
		})
		try {
			const started = await manager.start({
				command: "printf 'a2-simulated\\n'",
				cwd: workdir,
				waitBudgetMs: 5_000,
				executionDeadlineMs: 10_000,
			})
			await started.terminalPromise

			const status = await manager.status({ jobId: started.jobId, waitMs: 0 })
			expect(status.ok).toBe(true)
			if (status.ok) {
				// Conservation: an `alive` group must NOT be reported as a
				// clean terminal state.
				expect(status.snapshot.state).not.toBe("exited")
			}
			const jobEvents = cleanupEvents(events, started.jobId)
			expect(jobEvents.some((e) => e.event === "command_job_containment_failed")).toBe(true)
		} finally {
			await manager.dispose()
		}
	}, 30_000)
})
