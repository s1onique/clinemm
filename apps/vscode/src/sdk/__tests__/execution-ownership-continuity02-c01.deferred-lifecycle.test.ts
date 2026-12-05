/**
 * ACT-CLINEMM-EXECUTION-OWNERSHIP-CONTINUITY-02-CORRECTION-01 / EOC02-C01
 *
 * DEFERRED OWNERSHIP LIFECYCLE WITNESS.
 *
 * The predecessor ACT (EOC02) proved ONE decision: a `done` event with an
 * unattributable running job must not commit `awaiting_followup`. It did NOT
 * prove that the resulting DEFERRED state ever reaches a valid disposition.
 * Suppressing the handoff is only acceptable if the retained responsibility
 * later settles through the EXISTING lifecycle authority. This witness is the
 * liveness proof for that admission.
 *
 * Exercise (in order, all against real production code):
 *   1. real `CommandJobManager` admission with an UNATTRIBUTABLE owner
 *      (`ownerSessionId === undefined`, stamped from the optional
 *      `context?.sessionId` at command-job-manager.ts:2566)
 *   2. the initial asynchronous `running` receipt
 *   3. a real coordinator `done` event (Site B, :5940-6168)
 *   4. the EXISTING deferred ownership admission (`deferredContinuation` marker)
 *   5. controlled terminal settlement (real `manager.cancel()` +
 *      `start.terminalPromise`)
 *   6. the actual production notification boundary:
 *      `SdkController.maybeReevaluateDeferredContinuation(...)` — the exact
 *      static bridge `updateBackgroundCommandState` calls with the
 *      `previousRunning && !running && taskId === undefined` gate
 *   7. the explicit final ownership disposition (Site A,
 *      `reevaluateDeferredContinuation`)
 *
 * NO downstream callback is invoked by hand to stand in for the upstream
 * notification: the settlement truth is `manager.cancel()` AND the manager's
 * own `terminalPromise`, and the bridge is entered through the production
 * static method with the production gate predicate.
 *
 * Site A adversarial ordering. `reevaluateDeferredContinuation` rule 3
 * consults ONLY `hasRunningBackgroundJobForOwner(activeSession.sessionId)` —
 * an exact-owner match — so an unattributable RUNNING job cannot block the
 * handoff there. The controller's `>0->0` trigger is derived from its own
 * per-job projection map, not from the manager's active map, so a job whose
 * start publication never reached that projection (the documented
 * HALT_MULTI_JOB_START_SIGNAL_DROPPED class, SdkController.ts:2343-2350)
 * leaves exactly the reachable ordering the adversarial witness drives.
 */

import { type CoreSessionEvent, type SupervisableShellProcess } from "@cline/core"
import {
	clearTurnStateWriterProvenanceDiagnostic,
	disableTurnStateWriterProvenanceDiagnostic,
	enableTurnStateWriterProvenanceDiagnostic,
	findTurnStateWriterProvenanceByWriter,
} from "@shared/turn-state-writer-provenance"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { type CommandJobLifecycleEvent, CommandJobManager, type StartCommandJobResult } from "../command-job-manager"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { Controller } from "../SdkController"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"

vi.mock("@/shared/services/Logger", () => ({
	Logger: {
		error: vi.fn(),
		log: vi.fn(),
		warn: vi.fn(),
		debug: vi.fn(),
	},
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

// Importing `Controller` (SdkController.ts) pulls in McpHub, AuthService,
// OcaAuthService, BannerService, telemetry identity and disk paths. The mock
// set below is the SAME proven set used by the BTCONT01 bridge suite — no new
// mock surface is introduced by this witness.
vi.mock("@/services/logging/distinctId", () => ({
	initializeDistinctId: vi.fn(async () => undefined),
	getDistinctId: vi.fn(() => undefined),
	getDeviceId: vi.fn(() => undefined),
	setDistinctId: vi.fn(),
	_GENERATED_MACHINE_ID_KEY: "cline.generatedMachineId",
}))

vi.mock("@/services/mcp/McpHub", () => ({
	McpHub: class {
		getServers = vi.fn(() => [])
		getServersAsMap = vi.fn(() => new Map())
		getAllServers = vi.fn(() => [])
		dispose = vi.fn()
		connectToServer = vi.fn(async () => {})
		setToolListChangeCallback = vi.fn()
	},
}))

vi.mock("@/services/account/ClineAccountService", () => ({
	ClineAccountService: {
		getInstance: vi.fn(() => ({
			getUser: vi.fn(async () => undefined),
			fetchOrganizationBillingData: vi.fn(async () => undefined),
		})),
	},
}))

vi.mock("@/services/auth/AuthService", () => ({
	AuthService: {
		getInstance: vi.fn(() => ({
			getState: vi.fn(() => "logged-out"),
			subscribe: vi.fn(() => () => {}),
		})),
	},
	LogoutReason: { USER_INITIATED: "user_initiated" },
}))

vi.mock("@/services/auth/oca/OcaAuthService", () => ({
	OcaAuthService: {
		initialize: vi.fn(() => ({
			handleAuthCallback: vi.fn(async () => {}),
			handleDeauth: vi.fn(async () => {}),
		})),
	},
}))

vi.mock("@/services/banner/BannerService", () => ({
	BannerService: {
		get: vi.fn(() => ({
			getActiveBanners: vi.fn(() => []),
			getWelcomeBanners: vi.fn(() => []),
		})),
		initialize: vi.fn(() => ({
			getActiveBanners: vi.fn(() => []),
			getWelcomeBanners: vi.fn(() => []),
		})),
		reset: vi.fn(),
	},
}))

vi.mock("@core/storage/disk", () => ({
	getMcpSettingsFilePath: vi.fn(() => "/tmp/mock-mcp-settings.json"),
	ensureMcpServersDirectoryExists: vi.fn(() => "/tmp/mock-mcp-servers"),
	ensureSettingsDirectoryExists: vi.fn(() => "/tmp/mock-settings"),
	resolveDefaultMcpSettingsPath: vi.fn(() => "/tmp/mock-mcp-settings.json"),
}))

// Disable the experimental sandbox so no kernel substrate is required
// (EOC02 / BCAFG01 / BCCO01 precedent).
const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

let supervisorPid = 120000
let spawnCount = 0

function fakeSupervisor(): SupervisableShellProcess {
	const pid = ++supervisorPid
	const pgid = pid
	let resolveExit: (code: number | null) => void = () => {}
	const exitPromise = new Promise<number | null>((resolve) => {
		resolveExit = resolve
	})
	return Object.freeze({
		exit: exitPromise as unknown as Promise<never>,
		pid,
		pgid,
		killTree: async () => {},
		terminateTree: async () => {
			resolveExit(0)
			return { treeTerminated: true, escalatedToKill: false, epermDetected: false }
		},
		stdoutSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
		stderrSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
	})
}

const WRITER = "session-event-turn-complete-resumable-straggler-preserve"
const ACTIVE_SESSION_ID = "session-eoc02c01"
const ACTIVE_TASK_ID = "1796392544676_eoc02c01"

interface Harness {
	coordinator: SdkSessionEventCoordinator
	tracker: TurnStateTracker
	manager: CommandJobManager
	activeSessionId: string
	/** Controller's per-job projection scalar, mirrored exactly. */
	setProjectionRunning: (running: boolean) => void
	getProjectionRunning: () => boolean
	/**
	 * Production-mirror of `SdkController.updateBackgroundCommandState`:
	 * the controller recomputes `anyRunning` from ITS OWN per-job projection
	 * (not from the manager's active map), flips the scalar, and calls the
	 * static bridge on the `>0 -> 0` transition. `taskId === undefined` is
	 * what the controller computes when no projected job is still running.
	 * The bridge itself owns the production gate
	 * (`previousRunning && !running && taskId === undefined`).
	 */
	notifyProjectionIdle: (args: { taskId: string | undefined }) => Promise<void>
	/**
	 * The manager's OWN lifecycle notifications, captured verbatim from the
	 * real `CommandJobManager` sink. The adversarial witness reads these to
	 * prove that the production terminal-settlement notification ACTUALLY
	 * fired (rather than the witness manufacturing a transition).
	 */
	lifecycleEvents: () => readonly CommandJobLifecycleEvent[]
	setActiveSessionAndTask: (sessionId: string, taskId: string) => void
	spawnCount: () => number
}

function makeHarness(): Harness {
	spawnCount = 0
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)

	let currentActiveSession = ACTIVE_SESSION_ID
	let currentActiveTask = ACTIVE_TASK_ID
	const projectionRunning = { value: false }
	// The manager's OWN lifecycle notifications, captured verbatim. The
	// adversarial witness reads them to prove that the production
	// terminal-settlement notification actually fired (and that the
	// discharge was driven by it, not by a manufactured transition).
	const lifecycleEvents: CommandJobLifecycleEvent[] = []
	let manager!: CommandJobManager

	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () => ({
				sessionId: currentActiveSession,
				sdkHost: {},
				unsubscribe: vi.fn(),
				startResult: { sessionId: currentActiveSession },
				isRunning: false,
			}),
			setRunning: vi.fn(),
		},
		messages: { appendAndEmit: vi.fn() },
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => ({ taskId: currentActiveTask }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((phase, anchorTs, writerId) => {
			tracker.setWithWriter(phase, anchorTs, {
				writerId: (writerId ?? "unknown-legacy-writer") as never,
			})
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent,
		// The PRODUCTION guard, delegating to the real manager exactly as
		// SdkController.ts:3174-3186 -> host -> manager does.
		hasRunningBackgroundJobForOwner: (id: string | undefined) => manager.hasRunningBackgroundJobForOwner(id),
		// The SAME authoritative active-map projection the BOCOR capture
		// already consults (and that Site B's repair reads).
		getActiveJobOwnershipSnapshot: () => manager.getActiveJobOwnershipSnapshot(),
		// Known-empty queue / no notify-owned obligations: isolates the
		// background-job ownership term under test.
		getPendingPromptCount: () => ({ available: true, count: 0 }),
		getActiveNotifyCount: () => 0,
	} as unknown as SdkSessionEventCoordinatorOptions)

	// The manager is created AFTER the coordinator so its lifecycle sink can
	// reach the REAL production re-drive boundary
	// (`Controller.maybeReevaluateDeferredContinuationOnTerminalSettlement`).
	manager = new CommandJobManager({
		maxWaitBudgetMs: 50,
		spawnFactory: () => {
			spawnCount += 1
			return fakeSupervisor()
		},
		// The manager's OWN lifecycle sink. This is the production
		// notification path (`SdkController.handleCommandJobLifecycle` is the
		// real host sink; the host's static re-drive boundary is invoked
		// verbatim here so the witness drives production code, not a
		// re-implementation).
		onCommandJobLifecycle: (event: CommandJobLifecycleEvent) => {
			lifecycleEvents.push(event)
			Controller.maybeReevaluateDeferredContinuationOnTerminalSettlement(event, coordinator)
		},
	})

	return {
		coordinator,
		tracker,
		manager,
		activeSessionId: ACTIVE_SESSION_ID,
		setProjectionRunning: (running: boolean) => {
			projectionRunning.value = running
		},
		getProjectionRunning: () => projectionRunning.value,
		notifyProjectionIdle: async ({ taskId }) => {
			const previousRunning = projectionRunning.value
			projectionRunning.value = false
			await Controller.maybeReevaluateDeferredContinuation(previousRunning, false, taskId, coordinator)
		},
		lifecycleEvents: () => lifecycleEvents,
		setActiveSessionAndTask: (sessionId: string, taskId: string) => {
			currentActiveSession = sessionId
			currentActiveTask = taskId
		},
		spawnCount: () => spawnCount,
	}
}

async function startJob(manager: CommandJobManager, owner: string | undefined): Promise<StartCommandJobResult> {
	const start = await manager.start(
		{
			command: "sleep 120",
			cwd: process.cwd(),
			shell: "/bin/sh",
			env: { SHELL: "/bin/sh" },
			waitBudgetMs: 10,
			executionDeadlineMs: 60_000,
			maxOutputChars: 4096,
		},
		// `undefined` omits the AgentToolContext entirely, which is precisely
		// how the production stamp at command-job-manager.ts:2566 yields
		// `ownerSessionId === undefined` (unattributable).
		owner === undefined ? undefined : { sessionId: owner, agentId: "eoc02c01-agent", iteration: 1 },
	)
	if (start.state !== "running") {
		throw new Error(`expected an asynchronous running receipt, got state=${start.state}`)
	}
	return start
}

/** A real coordinator `done` event with no committed terminal response. */
async function completeTurnWithoutTerminalResponse(h: Harness): Promise<void> {
	await h.coordinator.handleSessionEvent({
		type: "agent_event",
		payload: {
			sessionId: h.activeSessionId,
			event: {
				type: "done",
				reason: "completed",
				text: "Waiting for the background gate result.",
				iterations: 1,
			} as never,
		},
	} as CoreSessionEvent)
}

/** Controlled terminal settlement through the manager's own authority. */
async function settleJob(
	manager: CommandJobManager,
	start: StartCommandJobResult,
): Promise<{ becameIdle: boolean; state: string }> {
	const cancelResult = await manager.cancel({ jobId: start.jobId })
	const transition = await start.terminalPromise
	return { becameIdle: transition.becameIdle, state: cancelResult.ok ? cancelResult.state : "unknown" }
}

function handoffCommits(): number {
	return findTurnStateWriterProvenanceByWriter(WRITER).filter(
		(record) => record.previous.phase === "streaming" && record.committed.phase === "awaiting_followup",
	).length
}

describe("ACT-CLINEMM-EXECUTION-OWNERSHIP-CONTINUITY-02-CORRECTION-01 / EOC02-C01", () => {
	beforeEach(() => {
		clearTurnStateWriterProvenanceDiagnostic()
		disableTurnStateWriterProvenanceDiagnostic()
	})

	afterEach(() => {
		clearTurnStateWriterProvenanceDiagnostic()
		disableTurnStateWriterProvenanceDiagnostic()
	})

	/**
	 * THE LIFECYCLE WITNESS (steps 1-7).
	 *
	 * Retention must be a DEFERRAL, not a livelock: the same responsibility the
	 * `done` boundary retained must reach the existing terminal-idle authority
	 * and be discharged there, exactly once, with no stranded `streaming`
	 * phase, no duplicate continuation and no command replay.
	 */
	it("EOC02-C01-LIFECYCLE: unattributable job deferral settles through the production terminal-idle bridge to exactly one valid disposition", async () => {
		const h = makeHarness()
		h.tracker.setWithWriter("streaming", undefined, { writerId: "task-start-init-task" })

		// 1 + 2: real admission with an UNATTRIBUTABLE owner, running receipt.
		const start = await startJob(h.manager, undefined)
		expect(start.state).toBe("running")
		expect(start.jobId).toBeTruthy()
		expect(h.manager.getActiveJobIds()).toContain(start.jobId)
		expect(h.manager.getActiveJobOwnershipSnapshot()).toHaveLength(1)
		expect(h.manager.getActiveJobOwnershipSnapshot()[0]).toMatchObject({
			jobId: start.jobId,
			state: "running",
			ownerSessionId: undefined,
		})
		// The exact-owner liveness guard is FALSE for this job — the fact that
		// made the incident boundary release ownership.
		expect(h.manager.hasRunningBackgroundJobForOwner(h.activeSessionId)).toBe(false)
		h.setProjectionRunning(true)

		// 3 + 4: real `done` event -> EXISTING deferred ownership admission.
		enableTurnStateWriterProvenanceDiagnostic()
		await completeTurnWithoutTerminalResponse(h)

		const marker = h.coordinator.getDeferredContinuationForTesting()
		expect(marker).toEqual({
			sessionId: h.activeSessionId,
			taskId: ACTIVE_TASK_ID,
			epoch: expect.any(Number),
		})
		// Retention, NOT handoff, and NOT a stranded terminal phase.
		expect(h.tracker.currentPhase).toBe("streaming")
		expect(handoffCommits()).toBe(0)

		// 5: controlled terminal settlement through the manager itself.
		const settlement = await settleJob(h.manager, start)
		expect(settlement.becameIdle).toBe(true)
		expect(settlement.state).toBe("cancelled")
		expect(h.manager.getActiveJobIds()).toEqual([])
		expect(h.manager.hasRunningBackgroundJobForOwner(h.activeSessionId)).toBe(false)

		// 6 + 7: the real production notification boundary and the explicit
		// final disposition. `taskId === undefined` is what
		// updateBackgroundCommandState computes when no job is running.
		await h.notifyProjectionIdle({ taskId: undefined })

		expect(h.coordinator.getDeferredContinuationForTesting()).toBeUndefined()
		expect(h.tracker.currentPhase).toBe("awaiting_followup")
		// Exactly ONE logical continuation, from the single-settlement turn.
		expect(handoffCommits()).toBe(1)

		// No actionable autonomous obligation remains at the accepted
		// disposition: no running job, no notify-owned marker, empty queue.
		expect(h.manager.getActiveJobIds()).toEqual([])
		expect(h.manager.getActiveJobOwnershipSnapshot()).toEqual([])
		expect(h.manager.hasRunningBackgroundJobForOwner(h.activeSessionId)).toBe(false)

		// No duplicate continuation on a repeated terminal-idle notification.
		await h.notifyProjectionIdle({ taskId: undefined })
		expect(handoffCommits()).toBe(1)
		expect(h.tracker.currentPhase).toBe("awaiting_followup")

		// No cross-task / cross-epoch mutation: a superseded identity cannot
		// consume the discharged responsibility a second time.
		h.setActiveSessionAndTask("session-eoc02c01-next", "1796392544677_eoc02c01next")
		await h.notifyProjectionIdle({ taskId: undefined })
		expect(handoffCommits()).toBe(1)

		// No command replay: one admission produced exactly one spawn.
		expect(h.spawnCount()).toBe(1)

		await h.manager.dispose()
	}, 30_000)

	/**
	 * ADVERSARIAL — SIGNAL-DROPPED ORDERING (Site A premature release).
	 *
	 * Two REAL running jobs, both UNATTRIBUTABLE. J2's start publication never
	 * reached the controller's per-job projection (the documented multi-job
	 * start-signal-drop class), so when J1 settles the controller derives the
	 * `>0 -> 0` cardinal transition from its OWN projection and fires the
	 * terminal-idle bridge while J2 is still alive in the manager.
	 *
	 * Site A's rule 3 asks only `hasRunningBackgroundJobForOwner(active)`, an
	 * exact-owner match, which is FALSE for both jobs. A boundary that releases
	 * ownership here re-opens the incident class at the discharge end: the user
	 * is handed the turn while a managed process — provably neither this
	 * session's nor another provable session's — is still running.
	 */
	it("EOC02-C01-ADVERSARIAL: Site A must not release deferred ownership while another unattributable job is still running", async () => {
		const h = makeHarness()
		h.tracker.setWithWriter("streaming", undefined, { writerId: "task-start-init-task" })

		const j1 = await startJob(h.manager, undefined)
		const j2 = await startJob(h.manager, undefined)
		expect(h.manager.getActiveJobIds().sort()).toEqual([j1.jobId, j2.jobId].sort())
		// Both jobs are running and neither is attributable.
		expect(
			h.manager.getActiveJobOwnershipSnapshot().every((job) => job.state === "running" && job.ownerSessionId == null),
		).toBe(true)
		expect(h.manager.hasRunningBackgroundJobForOwner(h.activeSessionId)).toBe(false)

		// Controller projection knows only J1 (J2's start publication dropped).
		h.setProjectionRunning(true)

		enableTurnStateWriterProvenanceDiagnostic()
		await completeTurnWithoutTerminalResponse(h)
		expect(h.coordinator.getDeferredContinuationForTesting()).toBeDefined()
		expect(h.tracker.currentPhase).toBe("streaming")

		// J1 settles. The manager's OWN cardinal signal still reports NOT idle
		// (J2 is alive); the controller's projection, which only ever saw J1,
		// therefore derives `>0 -> 0` from itself. That asymmetry is exactly
		// why Site A rule 3 consults the manager instead of the projection.
		const settlement = await settleJob(h.manager, j1)
		expect(settlement.becameIdle).toBe(false)
		expect(h.manager.getActiveJobIds()).toEqual([j2.jobId])
		expect(h.manager.hasRunningBackgroundJobForOwner(h.activeSessionId)).toBe(false)

		await h.notifyProjectionIdle({ taskId: undefined })

		const phaseNow = h.tracker.currentPhase
		const commitsNow = handoffCommits()
		const stillRunning = h.manager.getActiveJobIds()

		// STEP 5 (retention): J2 is still running, the deferred marker is
		// still present, the phase is still streaming and nothing was
		// committed.
		expect(stillRunning, "precondition: the second unattributable job must still be running at the decision point").toEqual([
			j2.jobId,
		])
		expect(
			phaseNow,
			"awaiting_followup was committed while another UNATTRIBUTABLE managed job was still running; " +
				"Site A rule 3 consults only the exact-owner lookup, so the unknown owner is read fail-OPEN at the " +
				"discharge boundary (Site B already fails CLOSED on exactly this fact).",
		).not.toBe("awaiting_followup")
		expect(commitsNow, `writer ${WRITER} must not commit streaming -> awaiting_followup while J2 runs`).toBe(0)
		expect(
			h.coordinator.getDeferredContinuationForTesting(),
			"the deferred responsibility must be RETAINED while J2 runs",
		).toBeDefined()
		expect(h.tracker.currentPhase).toBe("streaming")

		// STEP 6 (the discriminator's precondition): the CONTROLLER's
		// projection is ALREADY FALSE. The dropped J2 start publication
		// means the controller's own per-job projection saw J1 alone, so
		// J1's settlement already flipped the projection idle. The final
		// J2 settlement therefore arrives on a FALSE -> FALSE projection
		// transition, not on the `>0 -> 0` flip the bridge gates on.
		expect(
			h.getProjectionRunning(),
			"precondition: the controller projection must already be false before J2 settles, otherwise the " +
				"false->false re-drive discriminator is never exercised",
		).toBe(false)

		// STEP 7: settle J2 through the manager's ACTUAL settlement
		// mechanism (cancel + the manager's own terminalPromise). No
		// projection value is manufactured by the test here.
		const settlementJ2 = await settleJob(h.manager, j2)
		expect(settlementJ2.becameIdle, "J2 is the last active job, so the manager's own cardinal signal must report idle").toBe(
			true,
		)
		expect(h.manager.getActiveJobIds()).toEqual([])
		expect(
			h.manager.getActiveJobOwnershipSnapshot(),
			"the manager's authoritative active map must be empty after the final settlement",
		).toEqual([])

		// STEP 8: exercise the ACTUAL production notification path with
		// NO new running=true transition.
		//
		// The production path is the manager's OWN terminal-settlement
		// notification (`command_job_terminal_committed`, emitted by the
		// REAL `CommandJobManager` from its post-delete authoritative
		// seam) delivered to the host's re-drive boundary
		// (`Controller.maybeReevaluateDeferredContinuationOnTerminalSettlement`).
		// The harness wires the manager's real sink to that production
		// boundary, so the re-drive below is driven by the manager's own
		// event — NOT by a manufactured projection transition and NOT by a
		// direct call to Site A.
		const j2TerminalEvents = h
			.lifecycleEvents()
			.filter((event) => event.event === "command_job_terminal_committed" && event.jobId === j2.jobId)
		expect(
			j2TerminalEvents.length,
			"the manager must publish exactly ONE authoritative terminal-settlement notification for the final job",
		).toBe(1)
		// The notification is the manager's own terminal fact: the job is
		// already out of the active map and the aggregate gauge is drained.
		expect(j2TerminalEvents[0].activeCommandJobs).toBe(0)

		// STEP 9 (eventual discharge): the manager is idle and the
		// retained deferred responsibility must reach a valid disposition
		// EXACTLY ONCE.
		expect(h.manager.getActiveJobIds(), "the manager must be idle after the final settlement").toEqual([])
		expect(h.manager.hasRunningBackgroundJobForOwner(h.activeSessionId)).toBe(false)
		expect(
			h.coordinator.getDeferredContinuationForTesting(),
			"the retained deferred responsibility must DISCHARGE after the final settlement; a marker that is " +
				"retained forever is a livelock, not a deferral",
		).toBeUndefined()
		expect(h.tracker.currentPhase, "the deferred responsibility must reach awaiting_followup exactly once").toBe(
			"awaiting_followup",
		)
		expect(handoffCommits(), `writer ${WRITER} must commit streaming -> awaiting_followup exactly once`).toBe(1)

		// Idempotency: a repeated final-settlement notification must not
		// commit a second continuation.
		await h.notifyProjectionIdle({ taskId: undefined })
		expect(handoffCommits(), "a repeated terminal-idle notification must not produce a duplicate continuation").toBe(1)
		expect(h.tracker.currentPhase).toBe("awaiting_followup")

		// No command replay: two admissions produced exactly two spawns.
		expect(h.spawnCount()).toBe(2)

		await h.manager.dispose()
	}, 30_000)

	/**
	 * CONSERVATION — UNRELATED SESSION.
	 *
	 * A running job provably owned by a DIFFERENT session defers nothing for
	 * this session, and the later terminal-idle notification is inert: no
	 * marker exists, so no continuation is manufactured. Pins that neither the
	 * EOC02 term nor its Site A counterpart can over-apply.
	 */
	it("EOC02-C01-CONSERVATION-UNRELATED-SESSION: another session's running job neither defers nor is re-driven here", async () => {
		const h = makeHarness()
		h.tracker.setWithWriter("streaming", undefined, { writerId: "task-start-init-task" })

		const foreign = await startJob(h.manager, "session-somebody-else")
		expect(h.manager.getActiveJobOwnershipSnapshot()[0]).toMatchObject({
			jobId: foreign.jobId,
			state: "running",
			ownerSessionId: "session-somebody-else",
		})
		h.setProjectionRunning(true)

		enableTurnStateWriterProvenanceDiagnostic()
		await completeTurnWithoutTerminalResponse(h)

		// No deferral: the obligation is provably another session's.
		expect(h.coordinator.getDeferredContinuationForTesting()).toBeUndefined()
		expect(h.tracker.currentPhase).toBe("awaiting_followup")
		expect(handoffCommits()).toBe(1)

		// The foreign settlement must not re-drive this session's turn.
		const settlement = await settleJob(h.manager, foreign)
		await h.notifyProjectionIdle({ taskId: undefined })
		expect(h.tracker.currentPhase).toBe("awaiting_followup")
		expect(handoffCommits()).toBe(1)
		expect(h.spawnCount()).toBe(1)

		await h.manager.dispose()
	}, 30_000)
})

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
