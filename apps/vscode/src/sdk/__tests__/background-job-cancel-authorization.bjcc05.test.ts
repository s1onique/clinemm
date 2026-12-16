/**
 * ACT-CLINEMM-BJCC-05 (W2) — ACTUAL MUTATION AUTHORIZATION AT THE HOST BOUNDARY.
 *
 * WHAT IS DRIVEN
 * --------------
 * The REAL `SdkController.prototype.cancelBackgroundCommand` (the production
 * mutation boundary reached by the `cancelBackgroundCommand` gRPC handler) over
 * a REAL `CommandJobManager` — the real job registry, the real FSM, the real
 * `cancel()` mutation and the real terminal-state projection. Jobs are started
 * through the manager's own `start()` with a fake process SUPERVISOR, so no POSIX
 * shell is spawned; the manager's decision surface stays entirely real.
 *
 * WHAT IS SUBSTITUTED (declared)
 * ------------------------------
 *   - the process supervisor (`spawnFactory`) — no shell, no host side effects;
 *   - the `VscodeSessionHost.cancelBackgroundCommand` ADAPTER. Building a real
 *     `VscodeSessionHost` needs a `ClineCore`, which is out of scope for a
 *     focused witness. The adapter performs EXACTLY the production call
 *     (`getActiveJobIds()` for the session-wide form, then
 *     `commandJobManager.cancel({ jobId, origin: "background_cancel_rpc" })`);
 *     every assertion below is on the MANAGER's own observable effects
 *     (`isJobActive`, `observeTerminalJob`, active identities), never on a
 *     callback count or a mock argument;
 *   - `postStateToWebview` / the session-event coordinator, which are
 *     presentation/turn-state side effects, not the cancellation authority.
 *
 * The authorization decision itself is NOT scripted: it is taken by the
 * production `SdkController.cancelBackgroundCommand` using the host's own
 * launch-time owner metadata (`backgroundCommandJobOwners`).
 */
import type { SupervisableShellProcess } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { Controller } from "../SdkController"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn(), trace: vi.fn() },
}))

// ---------------------------------------------------------------------------
// Fake supervisor — keeps the manager FSM real without spawning a shell.
// ---------------------------------------------------------------------------
let supervisorPidCounter = 910000

interface FakeSupervisorHandle {
	supervisor: SupervisableShellProcess
	resolveExit: (code: number | null) => void
	terminateCalls: () => number
}

function fakeSupervisor(): FakeSupervisorHandle {
	const pid = ++supervisorPidCounter
	const pgid = pid
	let terminateCount = 0
	let resolveExit: (code: number | null) => void = () => {}
	const exitPromise = new Promise<number | null>((resolve) => {
		resolveExit = resolve
	})
	const supervisor: SupervisableShellProcess = Object.freeze({
		exit: exitPromise as unknown as Promise<never>,
		pid,
		pgid,
		killTree: async () => {},
		terminateTree: async () => {
			terminateCount += 1
			resolveExit(0)
			return { treeTerminated: true, escalatedToKill: false, epermDetected: false }
		},
		stdoutSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
		stderrSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
	})
	return { supervisor, resolveExit, terminateCalls: () => terminateCount }
}

/** A REAL manager whose only substitution is the process supervisor. */
function makeManager(): { manager: CommandJobManager; handles: FakeSupervisorHandle[] } {
	const handles: FakeSupervisorHandle[] = []
	const manager = new CommandJobManager({
		maxWaitBudgetMs: 5_000,
		maxExecutionDeadlineMs: 90_000,
		spawnFactory: () => {
			const handle = fakeSupervisor()
			handles.push(handle)
			return handle.supervisor
		},
	})
	return { manager, handles }
}

/** Start a REAL background command owned by the given session. */
async function startJob(manager: CommandJobManager, ownerSessionId: string): Promise<string> {
	const result = await manager.start(
		{
			command: "/bin/sh -c 'sleep 30'",
			cwd: process.cwd(),
			waitBudgetMs: 25,
			executionDeadlineMs: 90_000,
		},
		{ sessionId: ownerSessionId } as never,
	)
	expect(result.state).toBe("running")
	return result.jobId
}

/**
 * The production `VscodeSessionHost.cancelBackgroundCommand` call shape.
 * Substituted only because a real `VscodeSessionHost` needs a `ClineCore`.
 */
function hostAdapter(manager: CommandJobManager): {
	cancelBackgroundCommand: (jobId?: string) => Promise<number>
} {
	return {
		cancelBackgroundCommand: async (jobId?: string) => {
			const targetIds = jobId ? [jobId] : manager.getActiveJobIds()
			if (targetIds.length === 0) return 0
			const results = await Promise.all(
				targetIds.map((id) => manager.cancel({ jobId: id, origin: "background_cancel_rpc" })),
			)
			return results.filter((entry) => entry.ok).length
		},
	}
}

interface Subject {
	backgroundCommandRunning: boolean
	backgroundCommandTaskId: string | undefined
	backgroundCommandJobStates: Record<string, string>
	backgroundCommandJobOwners: Record<string, string | undefined>
	postStateToWebview: () => Promise<void>
	sessions: { getActiveSession: () => { sessionId: string; sdkHost: unknown } | undefined }
	sessionEvents: {
		reevaluateDeferredContinuation: () => void
		reevaluateDeferredCompletionBarrier: () => Promise<void>
	}
}

function makeSubject(options: {
	activeSessionId: string | undefined
	host: unknown
	jobStates: Record<string, string>
	jobOwners: Record<string, string | undefined>
}): Subject {
	return {
		backgroundCommandRunning: Object.values(options.jobStates).some((state) => state === "running"),
		backgroundCommandTaskId: undefined,
		backgroundCommandJobStates: { ...options.jobStates },
		backgroundCommandJobOwners: { ...options.jobOwners },
		postStateToWebview: vi.fn(async () => {}),
		sessions: {
			getActiveSession: () =>
				options.activeSessionId === undefined || options.host === undefined
					? undefined
					: { sessionId: options.activeSessionId, sdkHost: options.host },
		},
		sessionEvents: {
			reevaluateDeferredContinuation: vi.fn(),
			reevaluateDeferredCompletionBarrier: vi.fn(async () => {}),
		},
	}
}

/** Invoke the REAL production mutation boundary. */
async function cancelViaHost(subject: Subject, jobId?: string): Promise<void> {
	await Controller.prototype.cancelBackgroundCommand.call(
		// biome-ignore lint/suspicious/noExplicitAny: focused partial subject (the production method is driven directly)
		subject as any,
		jobId,
	)
}

const ACTIVE = "sess-bjcc05-active"
const OTHER = "sess-bjcc05-other"

describe("ACT-CLINEMM-BJCC-05 W2 — actual background-command mutation authorization", () => {
	beforeEach(() => {
		// The incumbent harness precondition (BCTCP01): pin the experimental
		// sandbox OFF so the manager's prepare() path cannot fail-closed into
		// `spawn_failed`. The sandbox decision itself is unrelated to the
		// cancellation-authorization question under test.
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		vi.clearAllMocks()
	})

	afterEach(() => {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	})

	it("OWN_RUNNING_JOB_CANCEL_ALLOWED: the active session may cancel the job it owns (real manager effect)", async () => {
		const { manager } = makeManager()
		const jobId = await startJob(manager, ACTIVE)
		expect(manager.isJobActive(jobId)).toBe(true)

		const subject = makeSubject({
			activeSessionId: ACTIVE,
			host: hostAdapter(manager),
			jobStates: { [jobId]: "running" },
			jobOwners: { [jobId]: ACTIVE },
		})
		await cancelViaHost(subject, jobId)

		// ACTUAL manager effects, not a UI callback count.
		expect(manager.isJobActive(jobId)).toBe(false)
		expect(manager.observeTerminalJob(jobId)?.state).not.toBe("running")
		expect(subject.backgroundCommandJobStates[jobId]).toBe("cancelled")
		expect(subject.backgroundCommandRunning).toBe(false)
		await manager.dispose()
	})

	it("KNOWN_FOREIGN_JOB_CANCEL_REFUSED: a job the host attributes to ANOTHER session is never mutated", async () => {
		const { manager } = makeManager()
		const jobId = await startJob(manager, OTHER)

		const subject = makeSubject({
			activeSessionId: ACTIVE,
			host: hostAdapter(manager),
			jobStates: { [jobId]: "running" },
			jobOwners: { [jobId]: OTHER },
		})
		await cancelViaHost(subject, jobId)

		// The foreign job is untouched at the manager level.
		expect(manager.isJobActive(jobId)).toBe(true)
		expect(manager.observeTerminalJob(jobId)?.state).toBe("running")
		// No optimistic settlement was published either.
		expect(subject.backgroundCommandJobStates[jobId]).toBe("running")
		expect(subject.backgroundCommandRunning).toBe(true)
		await manager.dispose()
	})

	it("UNKNOWN_OWNER_LOCAL_JOB_CANCEL_ALLOWED_IF_INCUMBENT_CONTRACT_PERMITS: absent owner + locally live job stays cancellable", async () => {
		const { manager } = makeManager()
		const jobId = await startJob(manager, ACTIVE)

		const subject = makeSubject({
			activeSessionId: ACTIVE,
			host: hostAdapter(manager),
			jobStates: { [jobId]: "running" },
			// The host published NO owner for this identity.
			jobOwners: {},
		})
		await cancelViaHost(subject, jobId)

		expect(manager.isJobActive(jobId)).toBe(false)
		expect(subject.backgroundCommandJobStates[jobId]).toBe("cancelled")
		await manager.dispose()
	})

	it("UNKNOWN_OWNER_FOREIGN_JOB_CANCEL_REFUSED_OR_NO_OP: absent owner + job absent from this manager is a no-op", async () => {
		// The job lives in ANOTHER session's manager — this is the cross-session
		// hazard an operator control could otherwise reach.
		const foreign = makeManager()
		const foreignJobId = await startJob(foreign.manager, OTHER)
		const local = makeManager()

		const subject = makeSubject({
			activeSessionId: ACTIVE,
			host: hostAdapter(local.manager),
			jobStates: { [foreignJobId]: "running" },
			jobOwners: {},
		})
		await cancelViaHost(subject, foreignJobId)

		// The foreign manager's job survives: no cross-session mutation.
		expect(foreign.manager.isJobActive(foreignJobId)).toBe(true)
		expect(foreign.manager.observeTerminalJob(foreignJobId)?.state).toBe("running")
		await foreign.manager.dispose()
		await local.manager.dispose()
	})

	it("STALE_SESSION_CANCEL_NO_CROSS_SESSION_MUTATION: after a session switch the previous session's rows cannot be cancelled", async () => {
		const previous = makeManager()
		const previousJobId = await startJob(previous.manager, OTHER)
		const current = makeManager()

		// (a) The owner IS recorded and belongs to the previous session: refused.
		const withOwner = makeSubject({
			activeSessionId: ACTIVE,
			host: hostAdapter(current.manager),
			jobStates: { [previousJobId]: "running" },
			jobOwners: { [previousJobId]: OTHER },
		})
		await cancelViaHost(withOwner, previousJobId)
		expect(previous.manager.isJobActive(previousJobId)).toBe(true)
		expect(withOwner.backgroundCommandJobStates[previousJobId]).toBe("running")

		// (b) The owner is absent: the incumbent session-scoped contract allows the
		// request, and the CURRENT session's manager proves it is a no-op.
		const withoutOwner = makeSubject({
			activeSessionId: ACTIVE,
			host: hostAdapter(current.manager),
			jobStates: { [previousJobId]: "running" },
			jobOwners: {},
		})
		await cancelViaHost(withoutOwner, previousJobId)
		expect(previous.manager.isJobActive(previousJobId)).toBe(true)
		expect(previous.manager.observeTerminalJob(previousJobId)?.state).toBe("running")

		await previous.manager.dispose()
		await current.manager.dispose()
	})

	it("NO_ACTIVE_SESSION: the mutation boundary is a no-op without changing any projection", async () => {
		const { manager } = makeManager()
		const jobId = await startJob(manager, ACTIVE)
		const subject = makeSubject({
			activeSessionId: undefined,
			host: undefined,
			jobStates: { [jobId]: "running" },
			jobOwners: { [jobId]: ACTIVE },
		})
		await cancelViaHost(subject, jobId)
		expect(manager.isJobActive(jobId)).toBe(true)
		expect(subject.backgroundCommandJobStates[jobId]).toBe("running")
		await manager.dispose()
	})
})
