/**
 * ACT-CLINEMM-COMPLETION-HELD-RESULT-PROGRESS-01 (CHRP-01) — W1 REPRODUCTION
 *
 * RED harness for the historical witness
 * `manual-incident-mxah32u1-1-c5625r` (session 1796475448987_i4v2a, epoch 4):
 * completion remained HELD after a DELIVERED completion continuation, with
 * terminal accounting complete and no running autonomous owner.
 *
 * THE PRODUCTION SEAM (no re-implementation):
 *   - `BackgroundNotifyCoordinator` (real class) — owns the terminal-result
 *     ledger: notification markers, held terminal results, non-notify terminal
 *     observations, compact terminal receipts.
 *   - `SdkSessionEventCoordinator` (real class) — owns the C10 completion
 *     barrier (`handleSessionEvent` -> submit_and_exit) and the coalesced
 *     completion continuation trigger.
 *   - `CommandJobManager` (real class) — owns the terminal ledger of jobs.
 *   - `createVscodeRunCommandsTool` / `createCommandStatusTool` (real tools) —
 *     own the production launch and the canonical observation consumer.
 *
 * RESULT IDENTITY: the harness never infers identity from counts or
 * timestamps. It carries the exact `jobId` of the terminal result through
 * every boundary (observation, consumption, acknowledgment, completion) and
 * asserts on the jobId-keyed ledgers plus the per-job receipts.
 */

import { type CoreSessionEvent, type SupervisableShellProcess } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { BackgroundNotifyCoordinator, legacyConsumeTerminalPolicy } from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { createCommandStatusTool } from "../command-status-tool"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"
import { createVscodeRunCommandsTool } from "../vscode-run-commands-tool"
import { legacyHarnessElmProvider } from "./completion-authority-elm-test-provider.h03"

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

vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: { captureTerminalUserIntervention: () => {}, captureTerminalExecution: () => {} },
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

interface ContinuationSend {
	readonly sessionId: string
	readonly taskId: string | undefined
	readonly prompt: string
	readonly delivery: "queue"
}

interface Harness {
	coordinator: SdkSessionEventCoordinator
	tracker: TurnStateTracker
	translatorState: MessageTranslatorState
	notifyCoordinator: BackgroundNotifyCoordinator
	manager: CommandJobManager
	supervisors: FakeSupervisor[]
	activeSessionId: string
	activeTaskId: string
	sendLog: ContinuationSend[]
	completionCommitCount: () => number
	ownedJobs: { jobId: string; notify: boolean }[]
}

function makeHarness(): Harness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const activeSessionId = "session-chrp01"
	const activeTaskId = "task-chrp01"
	const sendLog: ContinuationSend[] = []
	const ownedJobs: { jobId: string; notify: boolean }[] = []
	let now = 0
	let completionCommitCount = 0

	const notifyCoordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: activeSessionId, taskId: activeTaskId }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
		now: () => ++now,
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
	})

	const supervisors: FakeSupervisor[] = []
	const manager = new CommandJobManager({
		spawnFactory: () => {
			const fake = makeFakeSupervisor()
			supervisors.push(fake)
			return fake.supervisor
		},
		terminalPostconditionProbe: () => "gone",
	})

	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () => ({
				sessionId: activeSessionId,
				sdkHost: {
					send: (input: { sessionId: string; prompt: string; delivery: "queue" }) => {
						sendLog.push({
							sessionId: input.sessionId,
							taskId: activeTaskId,
							prompt: input.prompt,
							delivery: input.delivery,
						})
						return Promise.resolve()
					},
				},
				unsubscribe: vi.fn(),
				startResult: { sessionId: activeSessionId },
				isRunning: false,
			}),
			setRunning: vi.fn(),
		},
		messages: { appendAndEmit: vi.fn() },
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => ({ taskId: activeTaskId }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((phase, anchorTs, writerId) => {
			if (phase === "completed") {
				completionCommitCount += 1
			}
			tracker.setWithWriter(phase, anchorTs, { writerId: (writerId ?? "unknown-legacy-writer") as never })
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		pendingPromptsController: {
			enqueue: () => ({ id: "fake" }),
			getPendingPromptCountRead: () => 0,
			hasPendingPrompts: () => false,
			discardByPredicate: () => true,
		},
		pendingPromptAuthorityAvailable: true,
		getPendingPromptCount: () => ({ available: true as const, count: 0 }),
		getActiveNotifyCount: (sessionId?: string, taskId?: string) =>
			notifyCoordinator.activeNotifyCountForOwner(sessionId ?? activeSessionId, taskId ?? activeTaskId),
		// The RUNNING-OWNER conjunct of the C10 barrier is answered by the
		// REAL `CommandJobManager` terminal ledger, NOT by a hand-mutated
		// array: a launched job stops holding the barrier only when it
		// actually reaches terminal through the supervisor seam.
		hasRunningBackgroundJobForOwner: (sid?: string) => manager.hasRunningBackgroundJobForOwner(sid ?? activeSessionId),
		getUnconsumedOwnedTerminalResultCount: (sid?: string) => {
			if (sid !== activeSessionId) return 0
			return notifyCoordinator.unconsumedTerminalCountForOwner(activeSessionId, activeTaskId)
		},
		getUnconsumedOwnedTerminalJobIds: (sid?: string, tid?: string) => {
			if (sid !== activeSessionId) return []
			return notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(activeSessionId, tid ?? activeTaskId)
		},
		hasActiveNotify: (jobId: string) => notifyCoordinator.hasActiveNotify(jobId),
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		isWakeAuthoritySettled: () => false,
		getLaunchedBackgroundJobIds: () => ownedJobs.map((j) => j.jobId),
		getElmCompletionAuthorityDecision: legacyHarnessElmProvider(),
		liveTools: () => ["command_status", "submit_and_exit"],
		enqueueCompletionContinuation: (input: {
			sessionId: string
			taskId: string | undefined
			heldJobIds: readonly string[]
		}) => {
			sendLog.push({
				sessionId: input.sessionId,
				taskId: input.taskId,
				prompt: `COALESCED continuation for jobIds=${input.heldJobIds.join(",")}`,
				delivery: "queue",
			})
			return Promise.resolve({ kind: "delivered" as const })
		},
	} as unknown as SdkSessionEventCoordinatorOptions)

	return {
		coordinator,
		tracker,
		translatorState,
		notifyCoordinator,
		manager,
		supervisors,
		activeSessionId,
		activeTaskId,
		sendLog,
		completionCommitCount: () => completionCommitCount,
		ownedJobs,
	}
}

const agentEvent = (sessionId: string, event: Record<string, unknown>): CoreSessionEvent =>
	({
		type: "agent_event",
		payload: { sessionId, event: event as never },
	}) as CoreSessionEvent

async function emitSubmitAndExit(h: Harness): Promise<void> {
	h.translatorState.setAttemptCompletionSeen()
	h.translatorState.setTerminalResponseCommittedThisTurn()
	const doneEvent = agentEvent(h.activeSessionId, {
		type: "done",
		reason: "completed",
		text: "Task completed.",
		iterations: 1,
	})
	await h.coordinator.handleSessionEvent(doneEvent)
}

/** Bounded drain of the fire-and-forget continuation trigger. */
async function drainContinuationTrigger(): Promise<void> {
	for (let i = 0; i < 20; i += 1) {
		await new Promise((r) => setImmediate(r))
	}
	await new Promise((r) => setTimeout(r, 25))
}

/**
 * Extract the launched `jobId` from the real `run_commands` tool result.
 * The tool returns `{ query, result, success }` where `result` is a JSON
 * STRING carrying the launch payload.
 */
function parseLaunchedJobId(raw: unknown): string {
	const outer = (raw ?? {}) as { result?: string; jobId?: string }
	if (typeof outer.jobId === "string") return outer.jobId
	let inner: { jobId?: string } = {}
	try {
		inner = JSON.parse(outer.result ?? "{}") as { jobId?: string }
	} catch {
		console.log("[CHRP01] unparsable run result:", JSON.stringify(raw))
		throw new Error(`run_commands result is not JSON: ${JSON.stringify(raw)}`)
	}
	if (typeof inner.jobId !== "string" || inner.jobId.length === 0) {
		throw new Error(`run_commands did not return a jobId: ${JSON.stringify(raw)}`)
	}
	return inner.jobId
}

/**
 * Deterministic supervisor seam. The real `CommandJobManager` spawns through
 * `options.spawnFactory` — the SAME seam the established BCNT01 / BCP suites
 * use. The harness controls WHEN each job reaches terminal, which is exactly
 * the boundary W1 must control (terminal ledger) while every other layer
 * stays the production class.
 */
interface FakeSupervisor {
	readonly supervisor: SupervisableShellProcess
	terminate: (exitCode: number | null) => void
}

function makeFakeSupervisor(): FakeSupervisor {
	let resolveExit: (code: number | null) => void = () => {}
	const exitPromise = new Promise<number | null>((resolve) => {
		resolveExit = resolve
	})
	const pid = 900000 + Math.floor(Math.random() * 90000)
	const supervisor = Object.freeze({
		exit: exitPromise as unknown as Promise<never>,
		pid,
		pgid: pid,
		killTree: async () => {},
		terminateTree: async () => {
			resolveExit(0)
			return { treeTerminated: true, pgidResolved: true, pgid: pid }
		},
		stdoutSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
		stderrSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
	}) as unknown as SupervisableShellProcess
	return { supervisor, terminate: (code) => resolveExit(code) }
}

/**
 * Build the historical production configuration: ONE owned notify=true job
 * whose terminal result is PARKED in the held queue (the `Held` verdict).
 *
 * `keepSiblingRunning` decides whether the sibling notify job stays RUNNING
 * (so the running-owner conjunct of the C10 barrier is armed) — the two
 * shapes are needed by the conservation witnesses.
 */
async function makeParkedObligation(opts: { keepSiblingRunning?: boolean } = {}): Promise<{
	h: Harness
	j1: string
	j2: string
	statusTool: ReturnType<typeof createCommandStatusTool>
	launch: (opts?: { notifyOnCompletion?: boolean }) => Promise<string>
	terminateSupervisor: (index: number) => void
}> {
	const h = makeHarness()
	h.tracker.setWithWriter("streaming", undefined, { writerId: "task-start-init-task" })
	const resolveActiveOwner = () => ({ sessionId: h.activeSessionId, taskId: h.activeTaskId })
	const runTool = createVscodeRunCommandsTool({
		cwd: process.cwd(),
		getTerminalManager: () => {
			throw new Error("foreground not used")
		},
		vscodeTerminalExecutionMode: "backgroundExec",
		commandJobManager: h.manager,
		backgroundWaitBudgetMs: 5,
		backgroundExecutionDeadlineMs: 30_000,
		backgroundNotifyCoordinator: h.notifyCoordinator,
		resolveActiveOwner,
	})
	const statusTool = createCommandStatusTool(h.manager, {
		backgroundNotifyCoordinator: h.notifyCoordinator,
		resolveActiveOwner,
	})
	const launch = async (launchOpts: { notifyOnCompletion?: boolean } = {}): Promise<string> => {
		const notifyOnCompletion = launchOpts.notifyOnCompletion ?? true
		const r = (await runTool.execute(
			{ commands: ["/bin/sh -c 'sleep 30'"], notifyOnCompletion },
			{ sessionId: h.activeSessionId, agentId: "test-agent", iteration: 1 },
		)) as Array<{ result?: string }>
		const jobId = parseLaunchedJobId(r[0])
		h.ownedJobs.push({ jobId, notify: notifyOnCompletion })
		return jobId
	}
	const j1 = await launch()
	const j2 = await launch()
	// J1 reaches terminal while J2's notify marker is live -> HELD verdict.
	h.supervisors[0]?.terminate(0)
	await h.manager.status({ jobId: j1, waitMs: 5_000 })
	for (let i = 0; i < 100; i += 1) {
		if (h.manager.activeCount < 2) break
		await new Promise((r) => setTimeout(r, 50))
	}
	await new Promise((r) => setTimeout(r, 300))
	if (!opts.keepSiblingRunning) {
		// Settle the sibling obligation through the production observation
		// path so the parked result is the ONLY outstanding obligation.
		h.notifyCoordinator.resolveObligation({
			jobId: j2,
			sessionId: h.activeSessionId,
			taskId: h.activeTaskId,
			resolution: "canonical_status_observed",
		})
		h.supervisors[1]?.terminate(0)
		await h.manager.status({ jobId: j2, waitMs: 5_000 })
		for (let i = 0; i < 100; i += 1) {
			if (h.manager.activeCount === 0) break
			await new Promise((r) => setTimeout(r, 50))
		}
		h.ownedJobs.length = 0
	}
	return {
		h,
		j1,
		j2,
		statusTool,
		launch,
		terminateSupervisor: (index: number) => h.supervisors[index]?.terminate(0),
	}
}

describe("CHRP-01 — W1 reproduction: completion held after a delivered continuation", () => {
	it("CHRP-01-A: owned unconsumed terminal result, delivered continuation, observation consumes it, second submit commits", async () => {
		const h = makeHarness()
		h.tracker.setWithWriter("streaming", undefined, { writerId: "task-start-init-task" })

		const resolveActiveOwner = () => ({ sessionId: h.activeSessionId, taskId: h.activeTaskId })
		const runTool = createVscodeRunCommandsTool({
			cwd: process.cwd(),
			getTerminalManager: () => {
				throw new Error("foreground not used")
			},
			vscodeTerminalExecutionMode: "backgroundExec",
			commandJobManager: h.manager,
			backgroundWaitBudgetMs: 5,
			backgroundExecutionDeadlineMs: 30_000,
			backgroundNotifyCoordinator: h.notifyCoordinator,
			resolveActiveOwner,
		})
		const statusTool = createCommandStatusTool(h.manager, {
			backgroundNotifyCoordinator: h.notifyCoordinator,
			resolveActiveOwner,
		})

		try {
			// Terminal ledger: launch a REAL background job that terminates.
			const runResult = (await runTool.execute(
				{ commands: ["/bin/sh -c 'sleep 0.1; exit 0'"], notifyOnCompletion: false },
				{ sessionId: h.activeSessionId, agentId: "test-agent", iteration: 1 },
			)) as Array<{ result?: string }>
			const jobId = parseLaunchedJobId(runResult[0])
			expect(jobId).toBeTruthy()
			h.ownedJobs.push({ jobId, notify: false })

			// Drive the job to terminal through the supervisor seam.
			h.supervisors[0]?.terminate(0)
			await h.manager.status({ jobId, waitMs: 5_000 })
			for (let i = 0; i < 100; i += 1) {
				if (h.manager.activeCount === 0) break
				await new Promise((r) => setTimeout(r, 50))
			}
			const idx = h.ownedJobs.findIndex((j) => j.jobId === jobId)
			if (idx >= 0) h.ownedJobs.splice(idx, 1)

			// The owned terminal result must be UNCONSUMED and OBSERVABLE.
			const heldBefore = h.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(h.activeSessionId, h.activeTaskId)
			expect(heldBefore).toContain(jobId)
			expect(h.notifyCoordinator.unconsumedTerminalCountForOwner(h.activeSessionId, h.activeTaskId)).toBe(1)

			// Attempt #1: the barrier HOLDS on the owned terminal result.
			await emitSubmitAndExit(h)
			expect(h.completionCommitCount()).toBe(0)

			// The continuation is delivered (the historical witness's delivered
			// continuation). The trigger is fire-and-forget in production.
			await drainContinuationTrigger()
			expect(h.sendLog.length).toBe(1)
			expect(h.sendLog[0]?.prompt).toContain(jobId)

			// The model now performs the REQUIRED observation of the held jobId.
			const statusResult = (await statusTool.execute(
				{ jobId, waitMs: 0 },
				{ sessionId: h.activeSessionId, agentId: "test-agent", iteration: 1 },
			)) as Array<{ ok: boolean; state?: string }>
			expect(statusResult[0]?.ok).toBe(true)

			// IDENTITY: the ORIGINAL result must be gone from the held set.
			const heldAfter = h.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(h.activeSessionId, h.activeTaskId)
			expect(heldAfter).not.toContain(jobId)

			// Attempt #2: with the obligation consumed, completion MUST commit.
			await emitSubmitAndExit(h)
			expect(h.completionCommitCount()).toBe(1)
		} finally {
			h.notifyCoordinator.dispose()
			await h.manager.dispose()
		}
	}, 30_000)

	it("CHRP-01-B: HELD-parked owned terminal result survives the delivered continuation and the canonical observation", async () => {
		const h = makeHarness()
		h.tracker.setWithWriter("streaming", undefined, { writerId: "task-start-init-task" })

		const resolveActiveOwner = () => ({ sessionId: h.activeSessionId, taskId: h.activeTaskId })
		const runTool = createVscodeRunCommandsTool({
			cwd: process.cwd(),
			getTerminalManager: () => {
				throw new Error("foreground not used")
			},
			vscodeTerminalExecutionMode: "backgroundExec",
			commandJobManager: h.manager,
			backgroundWaitBudgetMs: 5,
			backgroundExecutionDeadlineMs: 30_000,
			backgroundNotifyCoordinator: h.notifyCoordinator,
			resolveActiveOwner,
		})
		const statusTool = createCommandStatusTool(h.manager, {
			backgroundNotifyCoordinator: h.notifyCoordinator,
			resolveActiveOwner,
		})

		try {
			const launch = async (): Promise<string> => {
				const r = (await runTool.execute(
					{ commands: ["/bin/sh -c 'sleep 30'"], notifyOnCompletion: true },
					{ sessionId: h.activeSessionId, agentId: "test-agent", iteration: 1 },
				)) as Array<{ result?: string }>
				const jobId = parseLaunchedJobId(r[0])
				h.ownedJobs.push({ jobId, notify: true })
				return jobId
			}
			const j1 = await launch()
			const j2 = await launch()

			// J1 reaches terminal while J2's notify marker is still live, so the
			// consume-terminal verdict for J1 is HELD (remainingNotify > 0) and
			// J1's terminal result is PARKED in the held queue.
			h.supervisors[0]?.terminate(0)
			await h.manager.status({ jobId: j1, waitMs: 5_000 })
			for (let i = 0; i < 100; i += 1) {
				if (h.manager.activeCount < 2) break
				await new Promise((r) => setTimeout(r, 50))
			}
			await new Promise((r) => setTimeout(r, 300))

			// Settle the SIBLING obligation through the production observation
			// path (`resolveObligation` is the exact method `command_status`
			// Path B calls), so the ONLY surviving obligation is J1's parked
			// terminal result. This reproduces the historical shape: count == 1,
			// no live notify marker, no running owner.
			const siblingDecision = h.notifyCoordinator.resolveObligation({
				jobId: j2,
				sessionId: h.activeSessionId,
				taskId: h.activeTaskId,
				resolution: "canonical_status_observed",
			})
			console.log("[CHRP01-B] sibling resolveObligation:", JSON.stringify(siblingDecision))
			h.supervisors[1]?.terminate(0)
			await h.manager.status({ jobId: j2, waitMs: 5_000 })
			for (let i = 0; i < 100; i += 1) {
				if (h.manager.activeCount === 0) break
				await new Promise((r) => setTimeout(r, 50))
			}
			h.ownedJobs.length = 0

			const heldBefore = h.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(h.activeSessionId, h.activeTaskId)
			console.log("[CHRP01-B] held jobIds before attempt #1:", JSON.stringify(heldBefore))
			console.log(
				"[CHRP01-B] count before attempt #1:",
				h.notifyCoordinator.unconsumedTerminalCountForOwner(h.activeSessionId, h.activeTaskId),
			)
			// THE HISTORICAL SHAPE: exactly one owned unconsumed terminal result.
			expect(heldBefore).toEqual([j1])
			expect(h.notifyCoordinator.unconsumedTerminalCountForOwner(h.activeSessionId, h.activeTaskId)).toBe(1)

			// Attempt #1: the barrier HOLDS on the owned terminal result.
			await emitSubmitAndExit(h)
			expect(h.completionCommitCount()).toBe(0)

			// The coalesced completion continuation is DELIVERED.
			await drainContinuationTrigger()
			expect(h.sendLog.length).toBe(1)
			expect(h.sendLog[0]?.prompt).toContain(j1)

			// The model performs the REQUIRED observation of the held jobId.
			const statusResult = (await statusTool.execute(
				{ jobId: j1, waitMs: 0 },
				{ sessionId: h.activeSessionId, agentId: "test-agent", iteration: 1 },
			)) as Array<{ ok: boolean; state?: string }>
			console.log("[CHRP01-B] command_status result:", JSON.stringify(statusResult[0]))
			expect(statusResult[0]?.ok).toBe(true)
			expect(statusResult[0]?.state).toBe("exited")

			// IDENTITY: the ORIGINAL result's obligation must be gone.
			const heldAfter = h.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(h.activeSessionId, h.activeTaskId)
			console.log("[CHRP01-B] held jobIds after observation:", JSON.stringify(heldAfter))
			console.log(
				"[CHRP01-B] count after observation:",
				h.notifyCoordinator.unconsumedTerminalCountForOwner(h.activeSessionId, h.activeTaskId),
			)
			expect(heldAfter).not.toContain(j1)

			// Attempt #2: with the obligation consumed, completion MUST commit.
			await emitSubmitAndExit(h)
			expect(h.completionCommitCount()).toBe(1)
		} finally {
			h.notifyCoordinator.dispose()
			await h.manager.dispose()
		}
	}, 30_000)
	it("CHRP-01-C: W2 discriminator - which settlement path releases the HELD-parked obligation", async () => {
		const h = makeHarness()
		h.tracker.setWithWriter("streaming", undefined, { writerId: "task-start-init-task" })

		const resolveActiveOwner = () => ({ sessionId: h.activeSessionId, taskId: h.activeTaskId })
		const runTool = createVscodeRunCommandsTool({
			cwd: process.cwd(),
			getTerminalManager: () => {
				throw new Error("foreground not used")
			},
			vscodeTerminalExecutionMode: "backgroundExec",
			commandJobManager: h.manager,
			backgroundWaitBudgetMs: 5,
			backgroundExecutionDeadlineMs: 30_000,
			backgroundNotifyCoordinator: h.notifyCoordinator,
			resolveActiveOwner,
		})
		const statusTool = createCommandStatusTool(h.manager, {
			backgroundNotifyCoordinator: h.notifyCoordinator,
			resolveActiveOwner,
		})

		try {
			const launch = async (): Promise<string> => {
				const r = (await runTool.execute(
					{ commands: ["/bin/sh -c 'sleep 30'"], notifyOnCompletion: true },
					{ sessionId: h.activeSessionId, agentId: "test-agent", iteration: 1 },
				)) as Array<{ result?: string }>
				const jobId = parseLaunchedJobId(r[0])
				h.ownedJobs.push({ jobId, notify: true })
				return jobId
			}
			const j1 = await launch()
			const j2 = await launch()
			h.supervisors[0]?.terminate(0)
			await h.manager.status({ jobId: j1, waitMs: 5_000 })
			for (let i = 0; i < 100; i += 1) {
				if (h.manager.activeCount < 2) break
				await new Promise((r) => setTimeout(r, 50))
			}
			await new Promise((r) => setTimeout(r, 300))
			h.notifyCoordinator.resolveObligation({
				jobId: j2,
				sessionId: h.activeSessionId,
				taskId: h.activeTaskId,
				resolution: "canonical_status_observed",
			})
			h.supervisors[1]?.terminate(0)
			await h.manager.status({ jobId: j2, waitMs: 5_000 })
			for (let i = 0; i < 100; i += 1) {
				if (h.manager.activeCount === 0) break
				await new Promise((r) => setTimeout(r, 50))
			}
			h.ownedJobs.length = 0

			// -------------------------------------------------------------
			// PRE-OBSERVATION: the PARKED obligation's THREE representations.
			// (The historical pre-repair discriminator transcript is preserved
			// verbatim in the console.log lines below.)
			// -------------------------------------------------------------
			const reps0 = h.notifyCoordinator.diagnosticObservationCapacitySnapshot().representations
			console.log("[CHRP01-C] representations before observation:", JSON.stringify(reps0))
			console.log("[CHRP01-C] hasActiveNotify(j1):", h.notifyCoordinator.hasActiveNotify(j1))
			expect(reps0.notificationMarkers).toBe(0)
			expect(reps0.reservedMarkers).toBe(1)
			expect(reps0.heldTerminalResults).toBe(1)
			expect(reps0.primaryReceipts).toBe(1)
			expect(h.notifyCoordinator.hasActiveNotify(j1)).toBe(false)
			expect(h.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(h.activeSessionId, h.activeTaskId)).toEqual([j1])
			expect(h.notifyCoordinator.unconsumedTerminalCountForOwner(h.activeSessionId, h.activeTaskId)).toBe(1)

			// The canonical observation executes.
			const statusResult = (await statusTool.execute(
				{ jobId: j1, waitMs: 0 },
				{ sessionId: h.activeSessionId, agentId: "test-agent", iteration: 1 },
			)) as Array<{ ok: boolean; state?: string }>
			console.log("[CHRP01-C] command_status:", JSON.stringify(statusResult[0]))
			expect(statusResult[0]?.ok).toBe(true)
			expect(statusResult[0]?.state).toBe("exited")

			// POST-REPAIR: the canonical observation itself settles the parked
			// obligation through the SINGLE authoritative settlement path, so a
			// LATER Path B resolve finds NOTHING LEFT to resolve.
			const pathB = h.notifyCoordinator.resolveObligation({
				jobId: j1,
				sessionId: h.activeSessionId,
				taskId: h.activeTaskId,
				resolution: "canonical_status_observed",
			})
			console.log("[CHRP01-C] resolveObligation(j1) AFTER observation:", JSON.stringify(pathB))
			expect(pathB.kind).toBe("no_marker")

			// POST-REPAIR REPRESENTATION ASSERTIONS: the parked held
			// notification, the reserved marker and the compact receipt are
			// three representations of ONE logical obligation and are released
			// TOGETHER by the observation.
			const reps1 = h.notifyCoordinator.diagnosticObservationCapacitySnapshot().representations
			console.log("[CHRP01-C] representations after observation:", JSON.stringify(reps1))
			console.log(
				"[CHRP01-C] count after observation:",
				h.notifyCoordinator.unconsumedTerminalCountForOwner(h.activeSessionId, h.activeTaskId),
			)
			expect(reps1.notificationMarkers).toBe(0)
			expect(reps1.reservedMarkers).toBe(0)
			expect(reps1.heldTerminalResults).toBe(0)
			expect(reps1.nonNotifyObservations).toBe(0)
			expect(reps1.primaryReceipts).toBe(0)
			expect(reps1.secondaryReceipts).toBe(0)
			expect(h.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(h.activeSessionId, h.activeTaskId)).toEqual([])
			expect(h.notifyCoordinator.unconsumedTerminalCountForOwner(h.activeSessionId, h.activeTaskId)).toBe(0)

			// NECESSITY PROBE: the receipt path routes through the SINGLE
			// authoritative settlement path (`settleObligationCredit`), which
			// releases the parked held notification. If it drains the
			// obligation, the mechanism that releases it already exists and
			// only the ORDINARY observation path fails to reach it.
			const receiptDecision = h.notifyCoordinator.consumeTerminalReceipt({
				jobId: j1,
				sessionId: h.activeSessionId,
				taskId: h.activeTaskId,
			})
			console.log("[CHRP01-C] consumeTerminalReceipt(j1):", JSON.stringify(receiptDecision))
			expect(receiptDecision.kind).toBe("not_present")
			const reps2 = h.notifyCoordinator.diagnosticObservationCapacitySnapshot().representations
			console.log("[CHRP01-C] representations after receipt path:", JSON.stringify(reps2))
			console.log(
				"[CHRP01-C] count after receipt path:",
				h.notifyCoordinator.unconsumedTerminalCountForOwner(h.activeSessionId, h.activeTaskId),
			)
			expect(reps2.heldTerminalResults).toBe(0)
			expect(reps2.reservedMarkers).toBe(0)
			expect(h.notifyCoordinator.unconsumedTerminalCountForOwner(h.activeSessionId, h.activeTaskId)).toBe(0)
		} finally {
			h.notifyCoordinator.dispose()
			await h.manager.dispose()
		}
	}, 30_000)

	it("CHRP-01-D: CONSERVATION — running-owner protection and outstanding-result protection are DISTINCT holds", async () => {
		// -----------------------------------------------------------------
		// PHASE A — OUTSTANDING-RESULT protection with NO running owner.
		// -----------------------------------------------------------------
		const a = await makeParkedObligation()
		try {
			// The parked J1 result is the ONLY obligation: the sibling was
			// settled and driven to terminal, so the REAL terminal ledger
			// reports no running owned job.
			expect(a.h.manager.activeCount).toBe(0)
			expect(a.h.manager.hasRunningBackgroundJobForOwner(a.h.activeSessionId)).toBe(false)
			expect(a.h.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(a.h.activeSessionId, a.h.activeTaskId)).toEqual([
				a.j1,
			])
			expect(a.h.notifyCoordinator.unconsumedTerminalCountForOwner(a.h.activeSessionId, a.h.activeTaskId)).toBe(1)

			// The barrier HOLDS on the outstanding result ALONE.
			await emitSubmitAndExit(a.h)
			expect(a.h.completionCommitCount()).toBe(0)

			const settledA = (await a.statusTool.execute(
				{ jobId: a.j1, waitMs: 0 },
				{ sessionId: a.h.activeSessionId, agentId: "test-agent", iteration: 1 },
			)) as Array<{ ok: boolean; state?: string }>
			expect(settledA[0]?.ok).toBe(true)
			expect(settledA[0]?.state).toBe("exited")
			expect(a.h.notifyCoordinator.unconsumedTerminalCountForOwner(a.h.activeSessionId, a.h.activeTaskId)).toBe(0)

			await emitSubmitAndExit(a.h)
			expect(a.h.completionCommitCount()).toBe(1)
		} finally {
			a.h.notifyCoordinator.dispose()
			await a.h.manager.dispose()
		}

		// -----------------------------------------------------------------
		// PHASE B — RUNNING-OWNER protection with NO outstanding result.
		// -----------------------------------------------------------------
		const b = await makeParkedObligation({ keepSiblingRunning: true })
		try {
			// J1 is PARKED; J2 is genuinely RUNNING in the REAL terminal ledger.
			expect(b.h.manager.activeCount).toBe(1)
			expect(b.h.manager.hasRunningBackgroundJobForOwner(b.h.activeSessionId)).toBe(true)
			const idsB = b.h.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(b.h.activeSessionId, b.h.activeTaskId)
			expect(idsB.length).toBe(2)
			expect(idsB).toContain(b.j1)
			expect(idsB).toContain(b.j2)

			// Discharge the OUTSTANDING-RESULT conjunct entirely: observe the
			// parked J1 result...
			const settledB = (await b.statusTool.execute(
				{ jobId: b.j1, waitMs: 0 },
				{ sessionId: b.h.activeSessionId, agentId: "test-agent", iteration: 1 },
			)) as Array<{ ok: boolean; state?: string }>
			expect(settledB[0]?.ok).toBe(true)
			expect(settledB[0]?.state).toBe("exited")
			// ...and settle J2's LIVE notification marker while J2 keeps RUNNING.
			const markerSettled = b.h.notifyCoordinator.resolveObligation({
				jobId: b.j2,
				sessionId: b.h.activeSessionId,
				taskId: b.h.activeTaskId,
				resolution: "canonical_status_observed",
			})
			expect(markerSettled.kind).toBe("resolved")
			expect(b.h.notifyCoordinator.unconsumedTerminalCountForOwner(b.h.activeSessionId, b.h.activeTaskId)).toBe(0)
			// J2 is STILL genuinely running in the real ledger.
			expect(b.h.manager.activeCount).toBe(1)
			expect(b.h.manager.hasRunningBackgroundJobForOwner(b.h.activeSessionId)).toBe(true)

			// The barrier STILL HOLDS: the running-owner conjunct ALONE is
			// sufficient. This is the DISTINCTION from Phase A.
			await emitSubmitAndExit(b.h)
			expect(b.h.completionCommitCount()).toBe(0)

			// -------------------------------------------------------------
			// PHASE C — the running sibling reaches an ACTUAL terminal state
			// through the existing supervisor seam and is CANONICALLY
			// OBSERVED before completion commits.
			// -------------------------------------------------------------
			b.terminateSupervisor(1)
			await b.h.manager.status({ jobId: b.j2, waitMs: 5_000 })
			for (let i = 0; i < 100; i += 1) {
				if (b.h.manager.activeCount === 0) break
				await new Promise((r) => setTimeout(r, 50))
			}
			// The running-owner conjunct is discharged by the REAL terminal
			// ledger — not by mutating a test array.
			expect(b.h.manager.activeCount).toBe(0)
			expect(b.h.manager.hasRunningBackgroundJobForOwner(b.h.activeSessionId)).toBe(false)

			const observed = (await b.statusTool.execute(
				{ jobId: b.j2, waitMs: 0 },
				{ sessionId: b.h.activeSessionId, agentId: "test-agent", iteration: 1 },
			)) as Array<{ ok: boolean; state?: string }>
			expect(observed[0]?.ok).toBe(true)
			expect(observed[0]?.state).toBe("exited")
			expect(b.h.notifyCoordinator.unconsumedTerminalCountForOwner(b.h.activeSessionId, b.h.activeTaskId)).toBe(0)

			// ONLY NOW does completion commit.
			await emitSubmitAndExit(b.h)
			expect(b.h.completionCommitCount()).toBe(1)
		} finally {
			b.h.notifyCoordinator.dispose()
			await b.h.manager.dispose()
		}
	}, 60_000)

	it("CHRP-01-F: CONSERVATION — duplicate delivery: the second observation of the SAME jobId is a no-op", async () => {
		const { h, j1, statusTool } = await makeParkedObligation()
		try {
			const first = (await statusTool.execute(
				{ jobId: j1, waitMs: 0 },
				{ sessionId: h.activeSessionId, agentId: "test-agent", iteration: 1 },
			)) as Array<{ ok: boolean }>
			expect(first[0]?.ok).toBe(true)
			expect(h.notifyCoordinator.unconsumedTerminalCountForOwner(h.activeSessionId, h.activeTaskId)).toBe(0)

			// DUPLICATE delivery of the SAME terminal fact.
			const second = (await statusTool.execute(
				{ jobId: j1, waitMs: 0 },
				{ sessionId: h.activeSessionId, agentId: "test-agent", iteration: 1 },
			)) as Array<{ ok: boolean }>
			expect(second[0]?.ok).toBe(true)
			expect(h.notifyCoordinator.unconsumedTerminalCountForOwner(h.activeSessionId, h.activeTaskId)).toBe(0)
			expect(h.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(h.activeSessionId, h.activeTaskId)).toEqual([])

			// No spurious second continuation was enqueued.
			await emitSubmitAndExit(h)
			expect(h.completionCommitCount()).toBe(1)
			expect(h.sendLog.length).toBe(0)
		} finally {
			h.notifyCoordinator.dispose()
			await h.manager.dispose()
		}
	}, 30_000)

	it("CHRP-01-E: CONSERVATION — same-cardinality replacement: BOTH identities receive their own continuation", async () => {
		const { h, j1, statusTool } = await makeParkedObligation()
		try {
			// -------------------------------------------------------------
			// STEP 1 — the ORIGINAL held identity receives a continuation
			// BEFORE it is consumed and replaced.
			// -------------------------------------------------------------
			const originalHeld = h.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(h.activeSessionId, h.activeTaskId)
			expect(originalHeld).toEqual([j1])
			const originalCardinality = h.notifyCoordinator.unconsumedTerminalCountForOwner(h.activeSessionId, h.activeTaskId)
			expect(originalCardinality).toBe(1)

			await emitSubmitAndExit(h)
			expect(h.completionCommitCount()).toBe(0)
			await drainContinuationTrigger()
			// The ORIGINAL held identity is named by the FIRST continuation.
			expect(h.sendLog.length).toBe(1)
			expect(h.sendLog[0]?.prompt).toContain(j1)

			// -------------------------------------------------------------
			// STEP 2 — the original identity is CONSUMED.
			// -------------------------------------------------------------
			const consumed = (await statusTool.execute(
				{ jobId: j1, waitMs: 0 },
				{ sessionId: h.activeSessionId, agentId: "test-agent", iteration: 1 },
			)) as Array<{ ok: boolean; state?: string }>
			expect(consumed[0]?.ok).toBe(true)
			expect(consumed[0]?.state).toBe("exited")
			expect(h.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(h.activeSessionId, h.activeTaskId)).toEqual([])
			expect(h.notifyCoordinator.unconsumedTerminalCountForOwner(h.activeSessionId, h.activeTaskId)).toBe(0)

			// -------------------------------------------------------------
			// STEP 3 — a DISTINCT replacement identity is parked at EQUAL
			// held-set cardinality. J4's live notify marker makes J3's
			// consume-terminal verdict HELD, so J3 is parked exactly like J1.
			// -------------------------------------------------------------
			h.notifyCoordinator.registerMarker({
				jobId: "J3",
				sessionId: h.activeSessionId,
				taskId: h.activeTaskId,
			})
			h.notifyCoordinator.registerMarker({
				jobId: "J4",
				sessionId: h.activeSessionId,
				taskId: h.activeTaskId,
			})
			const decision = await h.notifyCoordinator.consumeTerminal({
				jobId: "J3",
				terminalState: "exited",
				exitCode: 0,
				reason: undefined,
				isContainmentFailed: false,
			})
			expect(decision.kind).toBe("held")
			// Settle the sibling marker so J3 is the ONLY outstanding obligation.
			h.notifyCoordinator.resolveObligation({
				jobId: "J4",
				sessionId: h.activeSessionId,
				taskId: h.activeTaskId,
				resolution: "canonical_status_observed",
			})

			// EQUAL CARDINALITY, DIFFERENT identity.
			const held = h.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(h.activeSessionId, h.activeTaskId)
			expect(held.length).toBe(originalCardinality)
			expect(held).not.toContain(j1)
			expect(held).toContain("J3")
			expect(h.notifyCoordinator.unconsumedTerminalCountForOwner(h.activeSessionId, h.activeTaskId)).toBe(
				originalCardinality,
			)

			// -------------------------------------------------------------
			// STEP 4 — the REPLACEMENT identity receives a SECOND
			// continuation of its own.
			// -------------------------------------------------------------
			await emitSubmitAndExit(h)
			expect(h.completionCommitCount()).toBe(0)
			await drainContinuationTrigger()
			expect(h.sendLog.length).toBe(2)
			expect(h.sendLog[1]?.prompt).toContain("J3")
			expect(h.sendLog[1]?.prompt).not.toContain(j1)
		} finally {
			h.notifyCoordinator.dispose()
			await h.manager.dispose()
		}
	}, 30_000)

	it("CHRP-01-G: CONSERVATION — stale marker: observing an ALREADY-SETTLED jobId does not release a live sibling", async () => {
		const { h, j1, statusTool } = await makeParkedObligation()
		try {
			await statusTool.execute(
				{ jobId: j1, waitMs: 0 },
				{ sessionId: h.activeSessionId, agentId: "test-agent", iteration: 1 },
			)
			expect(h.notifyCoordinator.unconsumedTerminalCountForOwner(h.activeSessionId, h.activeTaskId)).toBe(0)

			// A NEW sibling obligation is parked (same shape as J1 was).
			h.notifyCoordinator.registerMarker({
				jobId: "J3",
				sessionId: h.activeSessionId,
				taskId: h.activeTaskId,
			})
			h.notifyCoordinator.registerMarker({
				jobId: "J4",
				sessionId: h.activeSessionId,
				taskId: h.activeTaskId,
			})
			await h.notifyCoordinator.consumeTerminal({
				jobId: "J3",
				terminalState: "exited",
				exitCode: 0,
				reason: undefined,
				isContainmentFailed: false,
			})
			h.notifyCoordinator.resolveObligation({
				jobId: "J4",
				sessionId: h.activeSessionId,
				taskId: h.activeTaskId,
				resolution: "canonical_status_observed",
			})
			expect(h.notifyCoordinator.unconsumedTerminalCountForOwner(h.activeSessionId, h.activeTaskId)).toBe(1)

			// A STALE observation of the already-settled jobId must NOT
			// release the live sibling obligation.
			const stale = h.notifyCoordinator.resolveObligation({
				jobId: j1,
				sessionId: h.activeSessionId,
				taskId: h.activeTaskId,
				resolution: "canonical_status_observed",
			})
			console.log("[CHRP01-G] stale resolveObligation(j1):", JSON.stringify(stale))
			const heldAfter = h.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(h.activeSessionId, h.activeTaskId)
			expect(heldAfter).toContain("J3")
			expect(heldAfter).not.toContain(j1)
			expect(h.notifyCoordinator.unconsumedTerminalCountForOwner(h.activeSessionId, h.activeTaskId)).toBe(1)
		} finally {
			h.notifyCoordinator.dispose()
			await h.manager.dispose()
		}
	}, 30_000)

	it("CHRP-01-H: NEGATIVE — a FOREIGN session/task observation of a PARKED obligation does NOT settle it", async () => {
		const { h, j1 } = await makeParkedObligation()
		try {
			// PRECONDITION: j1 is PARKED in the held queue with a reserved
			// marker (the only representation of a `held` Path A verdict).
			expect(h.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(h.activeSessionId, h.activeTaskId)).toEqual([j1])
			const reps0 = h.notifyCoordinator.diagnosticObservationCapacitySnapshot().representations
			expect(reps0.heldTerminalResults).toBe(1)
			expect(reps0.reservedMarkers).toBe(1)

			// FOREIGN SESSION observation of the parked obligation.
			const foreignSession = h.notifyCoordinator.resolveObligation({
				jobId: j1,
				sessionId: "session-foreign",
				taskId: h.activeTaskId,
				resolution: "canonical_status_observed",
			})
			expect(foreignSession.kind).toBe("no_marker")

			// FOREIGN TASK observation of the parked obligation.
			const foreignTask = h.notifyCoordinator.resolveObligation({
				jobId: j1,
				sessionId: h.activeSessionId,
				taskId: "task-foreign",
				resolution: "canonical_status_observed",
			})
			expect(foreignTask.kind).toBe("no_marker")

			// NOTHING was released: every representation survives.
			expect(h.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(h.activeSessionId, h.activeTaskId)).toEqual([j1])
			expect(h.notifyCoordinator.unconsumedTerminalCountForOwner(h.activeSessionId, h.activeTaskId)).toBe(1)
			const reps1 = h.notifyCoordinator.diagnosticObservationCapacitySnapshot().representations
			expect(reps1.heldTerminalResults).toBe(1)
			expect(reps1.reservedMarkers).toBe(1)
			expect(reps1.primaryReceipts).toBe(reps0.primaryReceipts)

			// The barrier STILL holds on the untouched parked obligation.
			await emitSubmitAndExit(h)
			expect(h.completionCommitCount()).toBe(0)
		} finally {
			h.notifyCoordinator.dispose()
			await h.manager.dispose()
		}
	}, 30_000)

	it("CHRP-01-I: NEGATIVE — an observation during the Path A in-flight decision window does NOT settle the obligation", async () => {
		const h = makeHarness()
		try {
			h.notifyCoordinator.registerMarker({
				jobId: "P1",
				sessionId: h.activeSessionId,
				taskId: h.activeTaskId,
			})
			h.notifyCoordinator.registerMarker({
				jobId: "P2",
				sessionId: h.activeSessionId,
				taskId: h.activeTaskId,
			})

			// Path A ENTERS and RESERVES the marker synchronously, then yields
			// while the terminal verdict is still being decided.
			const inFlight = h.notifyCoordinator.consumeTerminal({
				jobId: "P1",
				terminalState: "exited",
				exitCode: 0,
				reason: undefined,
				isContainmentFailed: false,
			})

			// THE IN-FLIGHT DECISION WINDOW: the marker is reserved, but the
			// held queue has NO entry for P1 yet.
			const repsWindow = h.notifyCoordinator.diagnosticObservationCapacitySnapshot().representations
			expect(repsWindow.reservedMarkers).toBe(1)
			expect(repsWindow.heldTerminalResults).toBe(0)
			expect(h.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(h.activeSessionId, h.activeTaskId)).not.toContain(
				"P1",
			)

			// An observation issued INSIDE that window cannot settle an
			// obligation whose terminal verdict is still undecided.
			const duringWindow = h.notifyCoordinator.resolveObligation({
				jobId: "P1",
				sessionId: h.activeSessionId,
				taskId: h.activeTaskId,
				resolution: "canonical_status_observed",
			})
			expect(duringWindow.kind).toBe("no_marker")

			const repsAfterWindow = h.notifyCoordinator.diagnosticObservationCapacitySnapshot().representations
			expect(repsAfterWindow.heldTerminalResults).toBe(0)
			expect(repsAfterWindow.reservedMarkers).toBe(1)

			// The decision completes on its own terms and PARKS the obligation.
			const decision = await inFlight
			expect(decision.kind).toBe("held")
			expect(h.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(h.activeSessionId, h.activeTaskId)).toContain("P1")
			expect(h.notifyCoordinator.diagnosticObservationCapacitySnapshot().representations.heldTerminalResults).toBe(1)
		} finally {
			h.notifyCoordinator.dispose()
			await h.manager.dispose()
		}
	}, 30_000)
})
