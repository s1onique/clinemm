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
		hasRunningBackgroundJobForOwner: () => ownedJobs.length > 0,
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
	launch: () => Promise<string>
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

			const reps0 = h.notifyCoordinator.diagnosticObservationCapacitySnapshot().representations
			console.log("[CHRP01-C] representations before observation:", JSON.stringify(reps0))
			console.log("[CHRP01-C] hasActiveNotify(j1):", h.notifyCoordinator.hasActiveNotify(j1))

			// The canonical observation executes.
			const statusResult = (await statusTool.execute(
				{ jobId: j1, waitMs: 0 },
				{ sessionId: h.activeSessionId, agentId: "test-agent", iteration: 1 },
			)) as Array<{ ok: boolean; state?: string }>
			console.log("[CHRP01-C] command_status:", JSON.stringify(statusResult[0]))

			// OBSERVATION 1: the canonical Path B settlement did NOT resolve.
			const pathB = h.notifyCoordinator.resolveObligation({
				jobId: j1,
				sessionId: h.activeSessionId,
				taskId: h.activeTaskId,
				resolution: "canonical_status_observed",
			})
			console.log("[CHRP01-C] resolveObligation(j1) AFTER observation:", JSON.stringify(pathB))

			// OBSERVATION 2: the obligation is still represented.
			const reps1 = h.notifyCoordinator.diagnosticObservationCapacitySnapshot().representations
			console.log("[CHRP01-C] representations after observation:", JSON.stringify(reps1))
			console.log(
				"[CHRP01-C] count after observation:",
				h.notifyCoordinator.unconsumedTerminalCountForOwner(h.activeSessionId, h.activeTaskId),
			)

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
			const reps2 = h.notifyCoordinator.diagnosticObservationCapacitySnapshot().representations
			console.log("[CHRP01-C] representations after receipt path:", JSON.stringify(reps2))
			console.log(
				"[CHRP01-C] count after receipt path:",
				h.notifyCoordinator.unconsumedTerminalCountForOwner(h.activeSessionId, h.activeTaskId),
			)
			expect(h.notifyCoordinator.unconsumedTerminalCountForOwner(h.activeSessionId, h.activeTaskId)).toBe(0)
		} finally {
			h.notifyCoordinator.dispose()
			await h.manager.dispose()
		}
	}, 30_000)

	it("CHRP-01-D: CONSERVATION — a genuinely running owner keeps the completion HELD after the parked result is observed", async () => {
		const { h, j1, j2, statusTool } = await makeParkedObligation({ keepSiblingRunning: true })
		try {
			// J2 is a genuinely RUNNING owned job (its notify marker is live).
			h.ownedJobs.length = 0
			h.ownedJobs.push({ jobId: j2, notify: true })
			const countBefore = h.notifyCoordinator.unconsumedTerminalCountForOwner(h.activeSessionId, h.activeTaskId)
			expect(countBefore).toBe(2) // J1 parked + J2 live marker

			await emitSubmitAndExit(h)
			expect(h.completionCommitCount()).toBe(0)

			// The parked result IS observed and settled...
			const res = (await statusTool.execute(
				{ jobId: j1, waitMs: 0 },
				{ sessionId: h.activeSessionId, agentId: "test-agent", iteration: 1 },
			)) as Array<{ ok: boolean }>
			expect(res[0]?.ok).toBe(true)
			// ...and the PARKED identity is released (exactly one released).
			const heldAfter = h.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(h.activeSessionId, h.activeTaskId)
			expect(heldAfter).not.toContain(j1)
			expect(h.notifyCoordinator.unconsumedTerminalCountForOwner(h.activeSessionId, h.activeTaskId)).toBe(countBefore - 1)

			// ...but the completion is STILL HELD: the owner still has a
			// RUNNING job, so the running-owner conjunct holds the barrier.
			await emitSubmitAndExit(h)
			expect(h.completionCommitCount()).toBe(0)

			// When the owner has no running job left, the completion commits.
			h.ownedJobs.length = 0
			h.notifyCoordinator.resolveObligation({
				jobId: j2,
				sessionId: h.activeSessionId,
				taskId: h.activeTaskId,
				resolution: "canonical_status_observed",
			})
			await emitSubmitAndExit(h)
			expect(h.completionCommitCount()).toBe(1)
		} finally {
			h.notifyCoordinator.dispose()
			await h.manager.dispose()
		}
	}, 30_000)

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

	it("CHRP-01-E: CONSERVATION — same-cardinality replacement: the REPLACEMENT identity still holds the barrier", async () => {
		const { h, j1, statusTool } = await makeParkedObligation()
		try {
			// Observe and settle the ORIGINAL parked result.
			await statusTool.execute(
				{ jobId: j1, waitMs: 0 },
				{ sessionId: h.activeSessionId, agentId: "test-agent", iteration: 1 },
			)
			expect(h.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(h.activeSessionId, h.activeTaskId)).toEqual([])

			// A NEW terminal result replaces it. J4's live notify marker makes
			// J3's consume-terminal verdict HELD, so J3 is parked exactly like
			// J1 was.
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
			// Settle the sibling marker so J3 is the ONLY outstanding
			// obligation.
			h.notifyCoordinator.resolveObligation({
				jobId: "J4",
				sessionId: h.activeSessionId,
				taskId: h.activeTaskId,
				resolution: "canonical_status_observed",
			})

			// The held set has the SAME CARDINALITY (one) but a DIFFERENT identity.
			const held = h.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(h.activeSessionId, h.activeTaskId)
			expect(held.length).toBe(1)
			expect(held).not.toContain(j1)
			expect(held).toContain("J3")
			expect(h.notifyCoordinator.unconsumedTerminalCountForOwner(h.activeSessionId, h.activeTaskId)).toBe(1)

			// The replacement still holds the completion.
			await emitSubmitAndExit(h)
			expect(h.completionCommitCount()).toBe(0)
			await drainContinuationTrigger()
			expect(h.sendLog.length).toBe(1)
			expect(h.sendLog[0]?.prompt).toContain("J3")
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
})
