/**
 * ACT-CLINEMM-EXECUTION-OWNERSHIP-CONTINUITY-02 / EOC02
 *
 * SYNTHETIC_REAL witness driving the REAL production seam that committed the
 * incident transition:
 *
 *   writer = session-event-turn-complete-resumable-straggler-preserve
 *   streaming -> awaiting_followup   (sdk-session-event-coordinator.ts:6112-6116)
 *
 * Production source exercised (no stubs on the decision path):
 *   - apps/vscode/src/sdk/command-job-manager.ts
 *       (CommandJob admission, ownerSessionId stamp, active map,
 *        hasRunningBackgroundJobForOwner, getActiveJobOwnershipSnapshot)
 *   - apps/vscode/src/sdk/sdk-session-event-coordinator.ts
 *       (the `done` handler LHOWA01 boundary at :5940-6118)
 *   - apps/vscode/src/sdk/turn-state-tracker.ts
 *       (setWithWriter -> committed phase + writer identity + seq)
 *
 * The guard is wired EXACTLY the way SdkController wires it in production
 * (SdkController.ts:3174-3186 -> VscodeSessionHost:907-910 -> manager),
 * which in this witness collapses to the manager delegation because a real
 * CommandJobManager is used.
 *
 * WHY THIS IS A RED (and not a characterization test)
 * ---------------------------------------------------
 * The predecessor ACT BCAFG01 already *characterized* the defective
 * behaviour: `background-command-awaiting-followup-guard01.bcafg01-...`
 * BCAFG01-IDENTITY-MISMATCH asserts that awaiting_followup IS committed when
 * a running job's ownerSessionId does not match. This ACT asserts the
 * OPPOSITE (the correct) contract, so it fails on unmodified source.
 *
 * THE CONTRACT UNDER TEST
 * -----------------------
 * GIVEN a current task/session/epoch, autonomous execution authorized,
 *       a RUNNING managed CommandJob whose owner identity is UNATTRIBUTABLE
 *       (ownerSessionId === undefined -- neither this session nor a provably
 *       different one),
 *       and no other outstanding autonomous work,
 * WHEN  the provider turn completes with no committed terminal response,
 * THEN  execution ownership MUST be retained (deferred),
 * AND   awaiting_followup MUST NOT be committed.
 *
 * The invariant violated by the unmodified source is the one Site A already
 * honours for containment failures (sdk-session-event-coordinator.ts:1735-1741,
 * "OWNER-SCOPE FAIL-CLOSED ... it is RETAINED (fail closed)"). Site B reads the
 * same unknown owner identity fail-OPEN (`?? false`, :5959).
 */

import { type CoreSessionEvent, type SupervisableShellProcess } from "@cline/core"
import {
	clearTurnStateWriterProvenanceDiagnostic,
	disableTurnStateWriterProvenanceDiagnostic,
	enableTurnStateWriterProvenanceDiagnostic,
	findTurnStateWriterProvenanceByWriter,
} from "@shared/turn-state-writer-provenance"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { CommandJobManager } from "../command-job-manager"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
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

const WRITER = "session-event-turn-complete-resumable-straggler-preserve"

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

let supervisorPid = 96000

function fakeSupervisor(opts: { pid: number; pgid: number }): SupervisableShellProcess {
	let resolveExit: (code: number | null) => void = () => {}
	const exitPromise = new Promise<number | null>((resolve) => {
		resolveExit = resolve
	})
	return Object.freeze({
		exit: exitPromise as unknown as Promise<never>,
		pid: opts.pid,
		pgid: opts.pgid,
		killTree: async () => {},
		terminateTree: async () => {
			resolveExit(null)
			return {
				treeTerminated: true,
				escalatedToKill: false,
				epermDetected: false,
			}
		},
		stdoutSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
		stderrSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
	})
}

interface Harness {
	coordinator: SdkSessionEventCoordinator
	tracker: TurnStateTracker
	manager: CommandJobManager
	activeSessionId: string
}

interface HarnessOptions {
	/**
	 * Wire `hasRunningBackgroundJobForOwner` the way SdkController does in
	 * production (SdkController.ts:3174-3186): delegate to the host, which
	 * delegates to the manager. Default: wired.
	 */
	wireGuard?: boolean
}

const ACTIVE_SESSION_ID = "session-eoc02"

function makeHarness(opts: HarnessOptions = {}): Harness {
	const wireGuard = opts.wireGuard ?? true
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState()

	const manager = new CommandJobManager({
		maxWaitBudgetMs: 50,
		spawnFactory: () => fakeSupervisor({ pid: ++supervisorPid, pgid: ++supervisorPid }),
	})

	const options: Record<string, unknown> = {
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () => ({
				sessionId: ACTIVE_SESSION_ID,
				sdkHost: {},
				unsubscribe: vi.fn(),
				startResult: { sessionId: ACTIVE_SESSION_ID },
				isRunning: false,
			}),
			setRunning: vi.fn(),
		},
		messages: { appendAndEmit: vi.fn() },
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => undefined,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: (
			phase: Parameters<NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>>[0],
			anchorTs?: number,
			writerId?: string,
		) => {
			tracker.setWithWriter(phase, anchorTs, {
				writerId: (writerId ?? "unknown-legacy-writer") as never,
			})
		},
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent,
		// Known-empty queue so the PPAT01 authority-unavailable term does not
		// mask the term under test. This is reachability plumbing, not the
		// condition being discriminated.
		getPendingPromptCount: () => ({ available: true, count: 0 }),
		// No notify-owned obligations: isolates `ownerStillRunning`.
		getActiveNotifyCount: () => 0,
		// Already used by the production BOCOR capture at :6058.
		getActiveJobOwnershipSnapshot: () => manager.getActiveJobOwnershipSnapshot(),
	}

	if (wireGuard) {
		options.hasRunningBackgroundJobForOwner = (id: string | undefined) => manager.hasRunningBackgroundJobForOwner(id)
	}

	return {
		coordinator: new SdkSessionEventCoordinator(options as unknown as SdkSessionEventCoordinatorOptions),
		tracker,
		manager,
		activeSessionId: ACTIVE_SESSION_ID,
	}
}

const agentEvent = (sessionId: string, event: Record<string, unknown>): CoreSessionEvent =>
	({
		type: "agent_event",
		payload: { sessionId, event: event as never },
	}) as CoreSessionEvent

/**
 * Start a real managed background command that outlives the initial
 * observation (the incident's `sleep`-style job).
 *
 * `owner` controls the owner identity the production producer stamps:
 *   - a string  -> AgentToolContext { sessionId: owner, ... } (normal path)
 *   - undefined -> NO AgentToolContext, which is exactly how the production
 *                  stamp at command-job-manager.ts:2566 yields
 *                  `ownerSessionId === undefined`
 */
async function startRunningJob(manager: CommandJobManager, owner: string | undefined): Promise<string> {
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
		owner === undefined ? undefined : { sessionId: owner, agentId: "eoc02-agent", iteration: 1 },
	)
	if (start.state !== "running") {
		throw new Error(`expected an asynchronous running receipt, got state=${start.state}`)
	}
	return start.jobId
}

/** Provider turn completes with no committed terminal response (Site B). */
async function completeTurnWithoutTerminalResponse(h: Harness): Promise<void> {
	await h.coordinator.handleSessionEvent(
		agentEvent(h.activeSessionId, {
			type: "done",
			reason: "completed",
			text: "Still checking the extension gate result.",
			iterations: 1,
		}),
	)
}

function commitsByWriter(): number {
	return findTurnStateWriterProvenanceByWriter(WRITER).filter(
		(r) => r.previous.phase === "streaming" && r.committed.phase === "awaiting_followup",
	).length
}

describe("ACT-CLINEMM-EXECUTION-OWNERSHIP-CONTINUITY-02 / EOC02", () => {
	beforeEach(() => {
		clearTurnStateWriterProvenanceDiagnostic()
		disableTurnStateWriterProvenanceDiagnostic()
	})

	afterEach(() => {
		clearTurnStateWriterProvenanceDiagnostic()
		disableTurnStateWriterProvenanceDiagnostic()
	})

	/**
	 * THE RED.
	 *
	 * A real running background job exists in the real CommandJobManager's
	 * active map. Its owner identity is UNATTRIBUTABLE: the producer stamped
	 * `ownerSessionId === undefined` (no AgentToolContext), so the job can be
	 * proven to belong neither to this session nor to a different one.
	 *
	 * Unmodified production collapses "unknown owner" to "no running job"
	 * (`?? false` at :5959) and commits awaiting_followup. That is an
	 * unjustified relinquishment of execution ownership: the observable truth
	 * is that a managed process IS still running for this task.
	 */
	it("EOC02-RED-OC1: running job with unattributable owner MUST NOT release ownership to awaiting_followup", async () => {
		const h = makeHarness({ wireGuard: true })
		h.tracker.setWithWriter("streaming", undefined, { writerId: "task-start-init-task" })

		const jobId = await startRunningJob(h.manager, undefined)

		// Observable truth: the process is RUNNING and owned by nobody we can name.
		expect(h.manager.getActiveJobIds()).toContain(jobId)
		const snapshot = h.manager.getActiveJobOwnershipSnapshot()
		expect(snapshot).toHaveLength(1)
		expect(snapshot[0]).toMatchObject({ jobId, state: "running", ownerSessionId: undefined })

		// The production guard, queried exactly as the coordinator queries it,
		// answers false purely because the owner is unknown.
		expect(h.manager.hasRunningBackgroundJobForOwner(h.activeSessionId)).toBe(false)

		enableTurnStateWriterProvenanceDiagnostic()
		await completeTurnWithoutTerminalResponse(h)

		const phase = h.tracker.currentPhase
		const commits = commitsByWriter()

		await h.manager.dispose()

		// THE CONTRACT. Fails on unmodified source.
		expect(
			phase,
			"awaiting_followup was committed while a managed background job was still running; " +
				"execution ownership was relinquished on an UNKNOWN owner identity (fail-open). " +
				"Site A already fails CLOSED on an unknown owner (:1735-1741).",
		).not.toBe("awaiting_followup")
		expect(commits, `writer ${WRITER} must not commit streaming -> awaiting_followup`).toBe(0)
	}, 20_000)

	/**
	 * CONSERVATION C12 — a job provably owned by a DIFFERENT session must not
	 * block this session. This holds before AND after the repair; it pins the
	 * boundary of the fix so "fail closed" cannot be over-applied.
	 */
	it("EOC02-CONSERVATION-C12: job owned by a different KNOWN session does not retain ownership", async () => {
		const h = makeHarness({ wireGuard: true })
		h.tracker.setWithWriter("streaming", undefined, { writerId: "task-start-init-task" })

		const jobId = await startRunningJob(h.manager, "session-somebody-else")
		const snapshot = h.manager.getActiveJobOwnershipSnapshot()
		expect(snapshot[0]).toMatchObject({ jobId, state: "running", ownerSessionId: "session-somebody-else" })

		enableTurnStateWriterProvenanceDiagnostic()
		await completeTurnWithoutTerminalResponse(h)

		const phase = h.tracker.currentPhase
		const commits = commitsByWriter()
		await h.manager.dispose()

		expect(phase).toBe("awaiting_followup")
		expect(commits).toBeGreaterThanOrEqual(1)
	}, 20_000)

	/**
	 * CONSERVATION C05 — with no outstanding autonomous work at all, a genuine
	 * operator handoff must remain possible. Pins that the repair does not
	 * suppress legitimate follow-up.
	 */
	it("EOC02-CONSERVATION-C05: no background work still yields a legitimate awaiting_followup", async () => {
		const h = makeHarness({ wireGuard: true })
		h.tracker.setWithWriter("streaming", undefined, { writerId: "task-start-init-task" })

		expect(h.manager.getActiveJobOwnershipSnapshot()).toHaveLength(0)

		enableTurnStateWriterProvenanceDiagnostic()
		await completeTurnWithoutTerminalResponse(h)

		const phase = h.tracker.currentPhase
		const commits = commitsByWriter()
		await h.manager.dispose()

		expect(phase).toBe("awaiting_followup")
		expect(commits).toBeGreaterThanOrEqual(1)
	}, 20_000)

	/**
	 * CONSERVATION C01 (green baseline) — a job owned by THIS session retains
	 * ownership. Already holds; proves the witness is not merely asserting a
	 * universally-deferred coordinator.
	 */
	it("EOC02-CONSERVATION-C01: job owned by this session retains ownership (existing guard preserved)", async () => {
		const h = makeHarness({ wireGuard: true })
		h.tracker.setWithWriter("streaming", undefined, { writerId: "task-start-init-task" })

		await startRunningJob(h.manager, h.activeSessionId)
		expect(h.manager.hasRunningBackgroundJobForOwner(h.activeSessionId)).toBe(true)

		enableTurnStateWriterProvenanceDiagnostic()
		await completeTurnWithoutTerminalResponse(h)

		const phase = h.tracker.currentPhase
		const commits = commitsByWriter()
		await h.manager.dispose()

		expect(phase).not.toBe("awaiting_followup")
		expect(commits).toBe(0)
	}, 20_000)
})
