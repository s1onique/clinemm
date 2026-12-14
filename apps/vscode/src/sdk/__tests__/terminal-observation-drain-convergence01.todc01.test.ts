/**
 * ACT-CLINEMM-TERMINAL-OBSERVATION-DRAIN-CONVERGENCE-01 — TODC-01
 *
 * The invariant under test:
 *
 *   Engineering obligations settled
 *     + No genuinely running owned work
 *     + All required terminal observations consumed
 *     + No other legitimate completion hold
 *     = Host completion authorized
 *
 * The specific seam this suite discriminates is the NOTIFY-OWNED terminal
 * observation. The incumbent predecessors (`CFC10A01` / `CFC10AR01` /
 * `PCCA01`) all register their terminal obligation through
 * `recordNonNotifyTerminalObservation`, i.e. the fire-and-forget
 * (`notifyOnCompletion !== true`) shape. The notify-owned shape is a
 * DIFFERENT obligation carrier (`notificationMarkers`) and it reaches
 * `command_status` through different gates:
 *
 *   - Path B (`command-status-tool.ts:1045-1082`) is suppressed for
 *     `snap.state === "containment_failed"` by design.
 *   - Path C' (`command-status-tool.ts:1108-1129`) is gated on
 *     `!backgroundNotifyCoordinator.hasActiveNotify(jobId)`, so it cannot
 *     drain a LIVE notify marker either.
 *
 * So a notify-owned job whose containment verdict is `containment_failed`
 * has NO `command_status` drain path at all. Whether that is correct
 * depends on whether some other authority (the wake) settles it. This
 * suite measures the actual production disposition instead of assuming
 * one.
 *
 * EVIDENCE CLASSIFICATION: SYNTHETIC_REAL. The production
 * `BackgroundNotifyCoordinator`, `CommandJobManager`,
 * `SdkSessionEventCoordinator` and `createCommandStatusTool` are the REAL
 * seams; only the supervisor double and the manager's own documented
 * `terminalPostconditionProbe` injection are synthetic. No live
 * process-group claim is made here.
 */

import type { CoreSessionEvent, SupervisableShellProcess } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { BackgroundNotifyCoordinator, legacyConsumeTerminalPolicy } from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { createCommandStatusTool } from "../command-status-tool"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalSettingsKey: () => "default",
			getGlobalStateKey: () => undefined,
			setGlobalState: vi.fn(),
		}),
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

/**
 * A supervisor whose `terminateTree` resolves the exit promise (so the
 * manager's `finalize()` runs) while the injected
 * `terminalPostconditionProbe` reports the verdict under test.
 */
function makeSupervisorDouble(pid: number, pgid: number): SupervisableShellProcess {
	let exitResolve: ((v: { exitCode: number | null; signal: NodeJS.Signals | null }) => void) | null = null
	const exit = new Promise<{ exitCode: number | null; signal: NodeJS.Signals | null }>((r) => {
		exitResolve = r
	})
	return {
		pid,
		pgid,
		exit,
		killTree: async () => {},
		terminateTree: async () => {
			setImmediate(() => {
				exitResolve?.({ exitCode: null, signal: "SIGKILL" })
			})
			return { treeTerminated: true, escalatedToKill: false, epermDetected: false }
		},
		stdoutSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
		stderrSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
	} as unknown as SupervisableShellProcess
}

interface Harness {
	readonly coordinator: SdkSessionEventCoordinator
	readonly tracker: TurnStateTracker
	readonly translatorState: MessageTranslatorState
	readonly notifyCoordinator: BackgroundNotifyCoordinator
	readonly manager: CommandJobManager
	readonly sessionId: string
	readonly taskId: string
	readonly completionCommitCount: () => number
	readonly jobStates: Record<string, string>
	readonly jobOwners: Record<string, string | undefined>
	readonly publishTerminalState: (jobId: string, state: string, ownerSessionId?: string) => void
}

function makeHarness(opts: { sessionId?: string; taskId?: string } = {}): Harness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const sessionId = opts.sessionId ?? "session-todc01"
	const taskId = opts.taskId ?? "task-todc01"

	const notifyCoordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId, taskId }),
		enqueueTerminalWake: async () => ({ kind: "delivered" as const }),
		now: () => Date.now(),
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
	})

	const jobStates: Record<string, string> = {}
	const jobOwners: Record<string, string | undefined> = {}
	let completionCommitCount = 0

	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () => ({
				sessionId,
				sdkHost: {},
				unsubscribe: vi.fn(),
				startResult: { sessionId },
				isRunning: false,
			}),
			setRunning: vi.fn(),
		},
		messages: { appendAndEmit: vi.fn() },
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => ({ taskId }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((phase, anchorTs, writerId) => {
			if (phase === "completed") {
				completionCommitCount += 1
			}
			tracker.setWithWriter(phase, anchorTs, { writerId: (writerId ?? "unknown-legacy-writer") as never })
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		getTurnPhase: () => tracker.currentPhase,
		// The manager removes a job from its active map on BOTH the clean
		// path and the containment-failure path, so this is `false` at the
		// C10 boundary in every arm below.
		hasRunningBackgroundJobForOwner: () => false,
		getPendingPromptCount: () => ({ available: true as const, count: 0 }),
		getActiveNotifyCount: () => 0,
		hasActiveNotify: (jobId: string) => notifyCoordinator.hasActiveNotify(jobId),
		wasWakeDelivered: (jobId: string) => notifyCoordinator.wasWakeDelivered(jobId),
		// The REAL BCB predicates this ACT is about.
		getUnconsumedOwnedTerminalResultCount: (sid: string | undefined) =>
			sid === sessionId ? notifyCoordinator.unconsumedTerminalCountForOwner(sessionId, taskId) : 0,
		getUnconsumedOwnedTerminalJobIds: (sid: string, tid: string | undefined) =>
			sid === sessionId ? notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sid, tid) : [],
		getBackgroundCommandJobStates: () => jobStates,
		getBackgroundCommandJobOwners: () => jobOwners,
		// No unresolved Elm obligation: the TS barrier is the ONLY thing
		// that can hold the C10 commit in this suite.
		getElmCompletionAuthorityDecision: () => ({ kind: "authorize" }) as const,
	} as unknown as SdkSessionEventCoordinatorOptions)

	const manager = new CommandJobManager()

	return {
		coordinator,
		tracker,
		translatorState,
		notifyCoordinator,
		manager,
		sessionId,
		taskId,
		completionCommitCount: () => completionCommitCount,
		jobStates,
		jobOwners,
		publishTerminalState: (jobId: string, state: string, ownerSessionId?: string) => {
			jobStates[jobId] = state
			if (ownerSessionId !== undefined) {
				jobOwners[jobId] = ownerSessionId
			}
		},
	}
}

const agentEvent = (sessionId: string, event: Record<string, unknown>): CoreSessionEvent =>
	({ type: "agent_event", payload: { sessionId, event: event as never } }) as CoreSessionEvent

async function emitCompletionTurn(h: Harness): Promise<void> {
	h.translatorState.setAttemptCompletionSeen()
	h.translatorState.setTerminalResponseCommittedThisTurn()
	await h.coordinator.handleSessionEvent(
		agentEvent(h.sessionId, { type: "done", reason: "completed", text: "Task completed.", iterations: 1 }),
	)
}

/**
 * Start a job through the REAL manager with a controlled terminal
 * postcondition, run it to terminal, and publish the per-job terminal
 * projection exactly as the production runner does.
 */
async function startJobAndRunToTerminal(
	h: Harness,
	opts: { postcondition: "gone" | "alive" | "eperm" | "unknown"; pid: number },
): Promise<{ jobId: string; state: string; manager: CommandJobManager }> {
	const manager = new CommandJobManager({
		spawnFactory: () => makeSupervisorDouble(opts.pid, opts.pid),
		terminalPostconditionProbe: () => opts.postcondition,
	})
	const started = await manager.start(
		{
			command: "/bin/sh -c 'sleep 60'",
			cwd: process.cwd(),
			waitBudgetMs: 5,
			executionDeadlineMs: 30_000,
		},
		{ sessionId: h.sessionId } as never,
	)
	const jobId = started.jobId
	await manager.cancel({ jobId })
	for (let i = 0; i < 200; i += 1) {
		const status = await manager.status({ jobId, waitMs: 0 })
		if (status.ok && status.snapshot.state !== "running") break
		await new Promise((r) => setTimeout(r, 10))
	}
	const terminal = await manager.status({ jobId, waitMs: 0 })
	const state = terminal.ok ? terminal.snapshot.state : "unknown"
	h.publishTerminalState(jobId, state, h.sessionId)
	return { jobId, state, manager }
}

/** Register the notify-owned obligation exactly as the runner does. */
function registerNotifyMarker(h: Harness, jobId: string): void {
	const registration = h.notifyCoordinator.registerMarker({
		jobId,
		sessionId: h.sessionId,
		taskId: h.taskId,
	})
	expect(registration.kind).toBe("registered")
}

interface StatusRow {
	ok: boolean
	state?: string
	error?: string
	notification?: string
}

async function observe(
	h: Harness,
	manager: CommandJobManager,
	jobId: string,
	owner: () => { sessionId: string; taskId: string | undefined } = () => ({
		sessionId: h.sessionId,
		taskId: h.taskId,
	}),
): Promise<StatusRow> {
	const statusTool = createCommandStatusTool(manager, {
		backgroundNotifyCoordinator: h.notifyCoordinator,
		resolveActiveOwner: owner,
	})
	const rows = (await statusTool.execute(
		{ jobId, waitMs: 0 },
		{ sessionId: h.sessionId, agentId: "test-agent", iteration: 1 },
	)) as StatusRow[]
	return rows[0] as StatusRow
}

const heldCount = (h: Harness): number => h.notifyCoordinator.unconsumedTerminalCountForOwner(h.sessionId, h.taskId)
const heldIds = (h: Harness): string[] => h.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(h.sessionId, h.taskId)

// =============================================================================
// TODC01-A / AC-01 — an unobserved notify-owned terminal result HOLDS completion
// =============================================================================

describe("TODC-01 A: unobserved terminal obligation", () => {
	it("TODC01-A1 (AC-01): a notify-owned containment-failed terminal result holds the C10 commit while unobserved", async () => {
		const h = makeHarness()
		h.tracker.setWithWriter("streaming", undefined, { writerId: "task-start-init-task" })
		const started = await startJobAndRunToTerminal(h, { postcondition: "alive", pid: 93001 })
		try {
			expect(started.state).toBe("containment_failed")
			registerNotifyMarker(h, started.jobId)
			expect(heldCount(h)).toBe(1)
			expect(heldIds(h)).toEqual([started.jobId])

			await emitCompletionTurn(h)

			// GENUINELY RUNNING WORK: none (the manager's active map is
			// empty). The ONLY hold is the unconsumed terminal obligation.
			expect(started.manager.activeCount).toBe(0)
			expect(h.completionCommitCount()).toBe(0)
			expect(heldCount(h)).toBe(1)
		} finally {
			await started.manager.dispose()
			h.notifyCoordinator.dispose()
			await h.manager.dispose()
		}
	})
})

// =============================================================================
// TODC01-B — THE DISCRIMINATOR: what does a genuine model-facing observation of
// a notify-owned `containment_failed` job actually do to its obligation?
// =============================================================================

describe("TODC-01 B: notify-owned containment_failed observation", () => {
	it("TODC01-B1 (AC-02/AC-05/AC-19): the terminal fact IS delivered to the model, and the obligation is RETAINED because containment is UNPROVEN", async () => {
		const h = makeHarness()
		const started = await startJobAndRunToTerminal(h, { postcondition: "alive", pid: 93002 })
		try {
			expect(started.state).toBe("containment_failed")
			registerNotifyMarker(h, started.jobId)
			// Production terminalizes a notify-owned job through
			// `consumeTerminal`. For `containment_failed` the Elm policy
			// returns `containment_no_wake`, and the coordinator RESTORES
			// the LIVE marker (DJO-01-FINAL-P0-REPAIR) so the observation
			// obligation survives.
			const decision = await h.notifyCoordinator.consumeTerminal({
				jobId: started.jobId,
				terminalState: "containment_failed",
				exitCode: undefined,
				reason: "SIGKILL",
				isContainmentFailed: true,
			})
			expect(decision.kind).toBe("containment_no_wake")
			expect(heldCount(h)).toBe(1)

			const row = await observe(h, started.manager, started.jobId)

			// DELIVERY: the observation DID reach the model. This is not an
			// observation-availability failure and not a stuck drain.
			expect(row.ok).toBe(true)
			expect(row.state).toBe("containment_failed")

			// CONSERVATION: the obligation is RETAINED. Draining it here
			// would empty the barrier's containment guard intersection
			// (`irrecoverableObservationJobIdsForOwner` = retained
			// `containment_failed` dispositions ∩ outstanding obligation
			// identities) and authorize a successful completion against an
			// UNPROVEN containment — the process group may still be ALIVE.
			// The hold is the guard, not a drain defect. (The durable
			// disposition half of that intersection is wired by the host's
			// terminalization sink and is conserved by the incumbent HOTS/DJO
			// suites; this harness wires the obligation half.)
			expect(heldCount(h)).toBe(1)
			expect(heldIds(h)).toEqual([started.jobId])

			// CONTAINMENT TRUTH: untouched by the observation.
			expect(h.jobStates[started.jobId]).toBe("containment_failed")
		} finally {
			await started.manager.dispose()
			h.notifyCoordinator.dispose()
			await h.manager.dispose()
		}
	})

	it("TODC01-B2 (AC-19): the retained obligation is exactly what sustains the containment guard at the completion barrier", async () => {
		const h = makeHarness()
		h.tracker.setWithWriter("streaming", undefined, { writerId: "task-start-init-task" })
		const started = await startJobAndRunToTerminal(h, { postcondition: "alive", pid: 93003 })
		try {
			registerNotifyMarker(h, started.jobId)
			await h.notifyCoordinator.consumeTerminal({
				jobId: started.jobId,
				terminalState: "containment_failed",
				exitCode: undefined,
				reason: "SIGKILL",
				isContainmentFailed: true,
			})
			// The model observes the terminal fact...
			const row = await observe(h, started.manager, started.jobId)
			expect(row.ok).toBe(true)
			expect(row.state).toBe("containment_failed")

			// ...and completion is STILL refused, because the containment is
			// unproven. This is the safety invariant AC-05/AC-19 conserve.
			await emitCompletionTurn(h)
			expect(h.completionCommitCount()).toBe(0)
			expect(heldCount(h)).toBe(1)
		} finally {
			await started.manager.dispose()
			h.notifyCoordinator.dispose()
			await h.manager.dispose()
		}
	})
})

// =============================================================================
// TODC01-C — THE LIVENESS PAIR: a PROVEN terminal drains through the canonical
// observation path and host completion is then authorized.
// =============================================================================

describe("TODC-01 C: proven terminal observation converges", () => {
	it("TODC01-C1 (AC-02/AC-03/AC-09/AC-13): a real observation of a notify-owned PROVEN terminal drains its obligation and completion is authorized", async () => {
		const h = makeHarness()
		h.tracker.setWithWriter("streaming", undefined, { writerId: "task-start-init-task" })
		const started = await startJobAndRunToTerminal(h, { postcondition: "gone", pid: 93004 })
		try {
			// Proven containment: the caller's own terminal reason survives.
			expect(started.state).toBe("cancelled")
			registerNotifyMarker(h, started.jobId)
			expect(heldCount(h)).toBe(1)

			const row = await observe(h, started.manager, started.jobId)
			expect(row.ok).toBe(true)
			expect(row.state).toBe("cancelled")

			// THE INVARIANT: one semantic obligation -> at most one semantic
			// consumption; an accepted observation leaves no residual hold.
			expect(heldCount(h)).toBe(0)
			expect(heldIds(h)).toEqual([])

			// TERMINAL LEDGER + DRAINED OBSERVATIONS -> completion authorized.
			await emitCompletionTurn(h)
			expect(h.completionCommitCount()).toBe(1)
		} finally {
			await started.manager.dispose()
			h.notifyCoordinator.dispose()
			await h.manager.dispose()
		}
	})

	it("TODC01-C2 (AC-06): repeated observation of the same terminal result is semantically idempotent", async () => {
		const h = makeHarness()
		const started = await startJobAndRunToTerminal(h, { postcondition: "gone", pid: 93005 })
		try {
			registerNotifyMarker(h, started.jobId)
			const first = await observe(h, started.manager, started.jobId)
			expect(first.ok).toBe(true)
			expect(heldCount(h)).toBe(0)

			const second = await observe(h, started.manager, started.jobId)
			expect(second.ok).toBe(true)
			expect(second.state).toBe("cancelled")
			// No resurrection, no double-consumption.
			expect(heldCount(h)).toBe(0)
			expect(heldIds(h)).toEqual([])
		} finally {
			await started.manager.dispose()
			h.notifyCoordinator.dispose()
			await h.manager.dispose()
		}
	})

	it("TODC01-C3 (AC-07/AC-18): a foreign owner's observation cannot clear the target owner's hold", async () => {
		const h = makeHarness()
		const started = await startJobAndRunToTerminal(h, { postcondition: "gone", pid: 93006 })
		try {
			registerNotifyMarker(h, started.jobId)
			expect(heldCount(h)).toBe(1)

			const row = await observe(h, started.manager, started.jobId, () => ({
				sessionId: "session-foreign-todc01",
				taskId: "task-foreign-todc01",
			}))
			// The target owner's obligation is untouched by a foreign
			// observation, whatever the tool returned.
			expect(heldCount(h)).toBe(1)
			expect(heldIds(h)).toEqual([started.jobId])
			expect(row.ok || row.error !== undefined).toBe(true)
		} finally {
			await started.manager.dispose()
			h.notifyCoordinator.dispose()
			await h.manager.dispose()
		}
	})
})
