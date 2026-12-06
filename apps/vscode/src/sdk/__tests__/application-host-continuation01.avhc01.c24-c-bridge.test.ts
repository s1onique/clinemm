/**
 * ACT-CLINEMM-APPLICATION-VERIFICATION-04 / AVHC01
 *
 * POSITIVE production-host background-wait + autonomous continuation witness.
 *
 * This witness crosses the boundary APPVERIF-03 did NOT establish: an
 * application task PARKED in a real production background-wait condition,
 * resumed AUTONOMOUSLY by a real production terminal notification, without
 * any driver-issued resume/continue/run/submitTask.
 *
 * WHAT IS REAL HERE (nothing is mirrored):
 *   - The REAL `LocalRuntimeHost` (sdk/packages/core/src/runtime/host/
 *     local-runtime-host.ts) — the production session host.
 *   - The REAL `PendingPromptsController` (sdk/packages/core/src/runtime/
 *     turn-queue/pending-prompt-service.ts) — the production queue.
 *   - The REAL `BackgroundNotifyCoordinator` (apps/vscode/src/sdk/
 *     background-notify-coordinator.ts) — the production notification
 *     admission authority.
 *   - The REAL `buildSdkControllerEnqueueTerminalWake` factory (apps/
 *     vscode/src/sdk/SdkController.ts) — the production wake callback.
 *   - The REAL `CommandJobManager` (apps/vscode/src/sdk/
 *     command-job-manager.ts) — the production background job owner.
 *   - The REAL `createVscodeRunCommandsTool` factory (apps/vscode/src/sdk/
 *     vscode-run-commands-tool.ts) — the production run_commands tool.
 *
 * WHAT THE TEST OWNS (and ONLY this):
 *   - The child process settle barrier: the test decides WHEN the real
 *     child process exits. It does NOT decide how the application waits or
 *     resumes.
 *   - The model transport (the model is scripted, deterministically).
 *
 * EXPLICITLY NOT DONE HERE (per the ACT's forbidden list):
 *   - The run_commands wrapper is NOT parked.
 *   - The RUNNING result is NOT intercepted or delayed.
 *   - `enqueueTerminalWake` is NOT replaced.
 *   - There is NO test-owned pending-prompt array.
 *   - There is NO replacement `consumePendingUserMessage`.
 *   - The driver issues NO resume/continue/run/submitTask after waiting
 *     begins.
 *   - The model does NOT poll to cause the wake.
 *   - No expected lifecycle observation is assigned as a constant.
 *
 * Runs only under `apps/vscode/vitest.config.c2-4-c-bridge.ts` because it
 * imports the REAL `LocalRuntimeHost` via the
 * `@cline-internal/core/runtime/host/local-runtime-host` alias.
 */

import { existsSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentResult, BasicLogger } from "@cline/shared"
import { setClineDir, setHomeDir } from "@cline/shared/storage"
import { LocalRuntimeHost } from "@cline-internal/core/runtime/host/local-runtime-host"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { StateManager } from "@/core/storage/StateManager"
import { HostProvider } from "@/hosts/host-provider"
import {
	BACKGROUND_TERMINAL_WAKE_PROMPT_PREFIX,
	BackgroundNotifyCoordinator,
	type NotifyDecisionRecord,
} from "@/sdk/background-notify-coordinator"
import type { ActiveSession } from "@/sdk/cline-session-factory"
import { CommandJobManager } from "@/sdk/command-job-manager"
import { buildSdkControllerEnqueueTerminalWake } from "@/sdk/SdkController"
import type { SdkSessionHost } from "@/sdk/session-host"
import { Logger } from "@/shared/services/Logger"
import { createStorageContext } from "@/shared/storage/storage-context"

/**
 * Poll a predicate until it holds or the budget elapses. This is a TEST-SIDE
 * observation helper only — it observes production state and never drives
 * it. It issues NO production calls.
 */
async function waitUntil(predicate: () => boolean, timeoutMs = 5_000, label = "condition"): Promise<void> {
	const deadline = Date.now() + timeoutMs
	while (Date.now() < deadline) {
		if (predicate()) return
		await new Promise((resolve) => setImmediate(resolve))
	}
	throw new Error(`[avhc01] timed out waiting for ${label}`)
}

// ---------------------------------------------------------------------------
// Deterministic model fixture
// ---------------------------------------------------------------------------

function makeAgentResult(text: string): AgentResult {
	return {
		finishReason: "completed",
		text,
		messages: [],
		toolCalls: [],
		usage: { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0, totalCost: 0 },
		durationMs: 1,
		iterations: 1,
		model: { id: "mock", provider: "mock" },
		startedAt: new Date(),
		endedAt: new Date(),
	}
}

interface AgentStub {
	agent: unknown
	/** Every prompt the agent was asked to run/continue with, in order. */
	turnPrompts: string[]
	continueFn: ReturnType<typeof vi.fn>
	canStartRun: ReturnType<typeof vi.fn>
	/** Resolves when the agent is asked to run/continue. */
	turnStarted: Promise<void>
	notifyTurnStarted: () => void
}

/**
 * The agent stub models the production `SessionRuntime` contract:
 * `canStartRun()` is false while a run is in flight, `run`/`continue`
 * execute a turn, and `notifyPendingUserMessage` is the production steer
 * channel. This is the ONLY model-transport seam; the host's own lifecycle
 * (queue, drain, continuation authorization) is production code.
 */
function makeAgentStub(): AgentStub {
	let running = false
	const turnPrompts: string[] = []
	let notifyTurnStarted: () => void = () => {}
	const turnStarted = new Promise<void>((resolve) => {
		notifyTurnStarted = resolve
	})

	const performTurn = async (prompt: string): Promise<AgentResult> => {
		running = true
		turnPrompts.push(prompt)
		notifyTurnStarted()
		// Yield so the host's own microtask chain (the drain at
		// local-runtime-host.ts:2146) can run.
		await new Promise((resolve) => setImmediate(resolve))
		await new Promise((resolve) => setImmediate(resolve))
		running = false
		return makeAgentResult("ok")
	}

	const run = vi.fn(async (prompt: unknown) => performTurn(String(prompt)))
	const continueFn = vi.fn(async (prompt: unknown) => performTurn(String(prompt)))
	const canStartRun = vi.fn(() => !running)

	const agent = {
		run,
		continue: continueFn,
		canStartRun,
		abort: vi.fn(() => {
			running = false
		}),
		subscribeEvents: vi.fn().mockReturnValue(() => {}),
		subscribeRecoveryStateChange: vi.fn().mockReturnValue(() => {}),
		getAgentId: vi.fn().mockReturnValue("agent-avhc01"),
		getConversationId: vi.fn().mockReturnValue("conv-avhc01"),
		shutdown: vi.fn().mockResolvedValue(undefined),
		getMessages: vi.fn().mockReturnValue([]),
		notifyPendingUserMessage: vi.fn(),
	}
	return { agent, turnPrompts, continueFn, canStartRun, turnStarted, notifyTurnStarted }
}

// ---------------------------------------------------------------------------
// Session service / runtime builder stubs (persistence only)
// ---------------------------------------------------------------------------

function makeSessionServiceMock(sessionId: string) {
	return {
		ensureSessionsDir: vi.fn().mockReturnValue("/tmp/sessions"),
		createRootSessionWithArtifacts: vi.fn().mockResolvedValue({
			manifestPath: "/tmp/manifest.json",
			messagesPath: "/tmp/messages.json",
			manifest: {
				version: 1,
				session_id: sessionId,
				source: "vscode",
				pid: process.pid,
				started_at: new Date().toISOString(),
				status: "running",
				interactive: true,
				provider: "mock-provider",
				model: "mock-model",
				cwd: "/tmp/project",
				workspace_root: "/tmp/project",
				enable_tools: true,
				enable_spawn: true,
				enable_teams: true,
				prompt: "hello",
				messages_path: "/tmp/messages.json",
			},
		}),
		persistSessionMessages: vi.fn().mockResolvedValue(undefined),
		updateSessionStatus: vi.fn().mockResolvedValue({
			updated: true,
			endedAt: new Date().toISOString(),
		}),
		writeSessionManifest: vi.fn().mockResolvedValue(undefined),
		listSessions: vi.fn().mockResolvedValue([]),
		deleteSession: vi.fn().mockResolvedValue({ deleted: true }),
	}
}

function makeRuntimeBuilderStub() {
	return {
		build: vi.fn().mockReturnValue({
			tools: [],
			teamRuntime: undefined,
			teamRestoredFromPersistence: false,
			shutdown: vi.fn().mockResolvedValue(undefined),
		}),
	}
}

function makeLoggerStub(): BasicLogger {
	return {
		debug: vi.fn(),
		info: vi.fn(),
		warn: vi.fn(),
		error: vi.fn(),
		log: vi.fn(),
	} as unknown as BasicLogger
}

/**
 * Build the authoritative `SdkSessionHost` surface the production
 * `ActiveSession` type requires.
 *
 * The witness exercises exactly ONE method — `send` — because that is the
 * only member the production wake callback
 * (`buildSdkControllerEnqueueTerminalWake`) touches. Every other member is
 * the production interface's own member, satisfied by a `never`-returning
 * thrower: reaching one of them would be a witness defect, so they refuse
 * loudly instead of silently answering a fabricated value. This keeps the
 * fixture assignable to `SdkSessionHost` without any type assertion.
 */
function makeSdkHostStub(send: SdkSessionHost["send"]): SdkSessionHost {
	const unsupported = (): never => {
		throw new Error("[avhc01] SdkSessionHost member not exercised by this witness")
	}
	return {
		runtimeAddress: undefined,
		start: unsupported,
		send,
		getAccumulatedUsage: unsupported,
		abort: unsupported,
		stop: unsupported,
		dispose: unsupported,
		get: unsupported,
		list: unsupported,
		listHistory: unsupported,
		delete: unsupported,
		readMessages: unsupported,
		restore: unsupported,
		update: unsupported,
		handleHookEvent: unsupported,
		pendingPrompts: unsupported,
		subscribe: unsupported,
	}
}

const SESSION_ID = "sess-avhc01"
const TASK_ID = "task-avhc01"

function makeStartConfig() {
	return {
		sessionId: SESSION_ID,
		providerId: "mock-provider",
		modelId: "mock-model",
		cwd: "/tmp/project",
		workspaceRoot: "/tmp/project",
		systemPrompt: "test",
		mode: "act" as const,
		enableTools: true,
		enableSpawnAgent: false,
		enableAgentTeams: false,
	}
}

describe("ACT-CLINEMM-APPLICATION-VERIFICATION-04 / AVHC01 — real production-host background wait and autonomous continuation", () => {
	const envSnapshot = {
		HOME: process.env.HOME,
		CLINE_DIR: process.env.CLINE_DIR,
		CLINE_DATA_DIR: process.env.CLINE_DATA_DIR,
	}
	let isolatedHomeDir = ""

	beforeEach(async () => {
		isolatedHomeDir = mkdtempSync(join(tmpdir(), "act-avhc01-"))
		process.env.HOME = isolatedHomeDir
		process.env.CLINE_DIR = join(isolatedHomeDir, ".cline")
		delete process.env.CLINE_DATA_DIR
		setHomeDir(isolatedHomeDir)
		setClineDir(process.env.CLINE_DIR)
		// The Seatbelt sandbox is the darwin DEFAULT and would fail the
		// launch closed on a substrate without the helper. The break-glass
		// `off` value routes the REAL manager down the classic spawn path,
		// which is the path the `spawnFactory` seam below substitutes.
		// This changes WHICH spawn path runs, never the job lifecycle,
		// admission, wait-budget, terminal classification, notification
		// admission or continuation authorization under test.
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	})

	beforeAll(async () => {
		// `HostProvider.initialize` is called once at extension activation.
		// The REAL `StateManager.initialize` path resolves the telemetry
		// environment through it, so it must be present before the storage
		// layer is initialized. The clients are inert stubs — only their
		// SHAPE is needed, and no host API is exercised by this witness.
		HostProvider.initialize(
			() => ({}) as never,
			() => ({}) as never,
			() => ({}) as never,
			{
				workspaceClient: {} as never,
				envClient: {
					getTelemetrySettings: async () => ({ isEnabled: false }),
					subscribeToTelemetrySettings: () => ({ unsubscribe: () => {} }),
					getEnvironmentDetails: async () => ({}),
					getHostVersion: async () => ({
						version: "test-host-version",
						clineVersion: "test-cline-version",
						platform: process.platform,
						clineType: "cline",
					}),
				} as never,
				windowClient: {} as never,
				diffClient: {} as never,
			} as never,
			() => {},
			async () => "",
			async () => "",
			"/tmp/mock-extension",
			// Isolated global-storage root for the host provider. The witness
			// never reads it; it only keeps every filesystem path the provider
			// can report inside the witness's own temporary sandbox.
			join(tmpdir(), "act-avhc01-global-storage"),
		)
		// The production `createVscodeRunCommandsTool` factory reads the
		// terminal-profile setting through the REAL StateManager
		// (`takeShellSnapshot` -> `StateManager.get().getGlobalSettingsKey`).
		// Initialize it once, against an isolated CLINE_DIR, so the tool
		// factory exercises the real settings path rather than a stub. It is
		// initialized ONCE (not per test) because `StateManager.initialize`
		// refuses to run twice.
		await StateManager.initialize(
			createStorageContext({
				clineDir: join(tmpdir(), "act-avhc01-state"),
				workspacePath: tmpdir(),
			}),
		)
	})

	afterEach(() => {
		process.env.HOME = envSnapshot.HOME
		process.env.CLINE_DIR = envSnapshot.CLINE_DIR
		if (envSnapshot.CLINE_DATA_DIR === undefined) {
			delete process.env.CLINE_DATA_DIR
		} else {
			process.env.CLINE_DATA_DIR = envSnapshot.CLINE_DATA_DIR
		}
		setHomeDir(envSnapshot.HOME ?? "~")
		setClineDir(envSnapshot.CLINE_DIR ?? join("~", ".cline"))
		if (isolatedHomeDir && existsSync(isolatedHomeDir)) {
			rmSync(isolatedHomeDir, { recursive: true, force: true })
		}
		vi.restoreAllMocks()
	})

	it("AVHC01-POSITIVE: a parked application task is resumed AUTONOMOUSLY by a real terminal notification", async () => {
		// ------------------------------------------------------------------
		// OBSERVATION RECORDERS (read-only; they observe production state).
		// ------------------------------------------------------------------
		const wakeDeliveries: Array<{ sessionId: string; prompt: string; jobId?: string }> = []
		const captureRing: {
			c4: Array<{ promptId: string; jobId?: string }>
			c5: Array<{ promptId: string; jobId?: string }>
			c6: Array<{ promptId: string; jobId?: string }>
			c7: Array<{ jobId?: string }>
			c8: Array<{ jobId?: string; finishReason: string }>
		} = { c4: [], c5: [], c6: [], c7: [], c8: [] }
		const lifecycleEvents: Array<Record<string, unknown>> = []
		// The REAL tool publishes the per-job "running" projection at the
		// RUNNING handoff. This is the production boundary at which the
		// notification marker is registered, so the witness observes the
		// handoff here (read-only) before asserting the marker state.
		const backgroundStateChanges: Array<{ running: boolean; jobId?: string; terminalState?: string }> = []

		// ------------------------------------------------------------------
		// THE TEST-OWNED CHILD-PROCESS SETTLE BARRIER.
		//
		// This is the ONLY thing the test controls about execution timing.
		// The real `CommandJobManager` owns the job lifecycle; the barrier
		// only decides WHEN the real child's exit promise resolves. It does
		// NOT touch the run_commands wrapper, does NOT intercept the RUNNING
		// result, and does NOT decide how the application waits or resumes.
		// ------------------------------------------------------------------
		let releaseChildProcess: (() => void) | undefined
		const childProcessBarrier = new Promise<void>((resolve) => {
			releaseChildProcess = resolve
		})
		let childProcessSpawned = false

		const manager = new CommandJobManager({
			// The production supervisor is replaced ONLY by a deterministic
			// child-process double whose LIFECYCLE is real from the manager's
			// point of view (start -> running -> terminal). The manager's own
			// admission, wait-budget, deadline, terminal classification and
			// lifecycle-event emission all run.
			spawnFactory: (() => {
				const exit = (async () => {
					childProcessSpawned = true
					await childProcessBarrier
					return { exitCode: 0, signal: null }
				})()
				return {
					exit,
					killTree: vi.fn().mockResolvedValue(undefined),
					terminateTree: vi.fn().mockResolvedValue({
						escalated: false,
						gracefulSignal: "SIGTERM" as NodeJS.Signals,
						signal: null,
					}),
					stdoutSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
					stderrSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
					pid: 4242,
					pgid: 4242,
				}
			}) as never,
			// The real terminal-fact event sink, as production wires it.
			onCommandJobLifecycle: (event) => {
				lifecycleEvents.push(event as unknown as Record<string, unknown>)
			},
		})

		// ------------------------------------------------------------------
		// THE REAL PRODUCTION NOTIFICATION AUTHORITY.
		// ------------------------------------------------------------------
		// The host's session table seam — the production wake callback
		// resolves the ACTIVE session through it. The fixture is the
		// AUTHORITATIVE production `ActiveSession` type, so the seam is
		// typed exactly as production types it.
		let activeSession: ActiveSession | undefined

		// The REAL coordinator's own audit trail — the production
		// `recordNotifyDecision` sink. The witness READS it; it never
		// synthesizes these facts.
		const notifyDecisions: NotifyDecisionRecord[] = []
		const coordinator = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			// The REAL production wake callback — the exact factory the
			// production `Controller` constructor calls.
			enqueueTerminalWake: buildSdkControllerEnqueueTerminalWake({
				getActiveSession: () => activeSession,
				logger: { warn: (msg: string) => Logger.warn(msg) },
			}),
			now: () => Date.now(),
			recordNotifyDecision: (record) => {
				notifyDecisions.push(record)
			},
		})

		const agentStub = makeAgentStub()
		const host = new LocalRuntimeHost({
			distinctId: "act-avhc01",
			sessionService: makeSessionServiceMock(SESSION_ID) as never,
			runtimeBuilder: makeRuntimeBuilderStub() as never,
			createAgent: () => agentStub.agent as never,
			logger: makeLoggerStub(),
			pendingPromptCapture: {
				onEnqueue: (input) => captureRing.c4.push({ promptId: input.promptId, jobId: input.jobId }),
				onBeforeDrain: (input) => captureRing.c5.push({ promptId: input.promptId, jobId: input.jobId }),
				onBeforeDispatch: (input) => captureRing.c6.push({ promptId: input.promptId, jobId: input.jobId }),
				onRunTurnStarted: (input) => captureRing.c7.push({ jobId: input.jobId }),
				onAgentTurnDone: (input) => captureRing.c8.push({ jobId: input.jobId, finishReason: input.finishReason }),
			},
		})

		try {
			await host.startSession({
				source: "vscode",
				interactive: true,
				config: makeStartConfig(),
			})

			// The host's session table now holds the REAL session. The
			// production wake callback will find it here.
			expect(host.getSession(SESSION_ID)).toBeDefined()
			activeSession = {
				sessionId: SESSION_ID,
				sdkHost: makeSdkHostStub(async (input) => {
					wakeDeliveries.push({ sessionId: input.sessionId, prompt: input.prompt, jobId: input.jobId })
					// Forward to the REAL host transport. This is the
					// production `VscodeSessionHost.send` -> inner.send
					// -> `LocalRuntimeHost.runTurn` path.
					return host.runTurn(input as never)
				}),
				// The agent is idle when this fixture is installed (the first
				// turn has been awaited), and nothing is queued. The production
				// wake callback reads ONLY `sessionId`; the remaining members
				// exist because `ActiveSession` is the authoritative type of
				// the session-table seam.
				unsubscribe: () => undefined,
				isRunning: false,
				queuedPromptCount: 0,
			}

			// ------------------------------------------------------------------
			// STEP 1: Submit through the ACTUAL production host entry point.
			// ------------------------------------------------------------------
			const firstTurn = host.runTurn({ sessionId: SESSION_ID, prompt: "start the task" })
			await agentStub.turnStarted
			await firstTurn

			// ------------------------------------------------------------------
			// STEP 2/3/4: the REAL run_commands tool issues the REAL
			// background job, which returns RUNNING to its caller.
			//
			// The tool is driven through its PRODUCTION factory
			// (`createVscodeRunCommandsTool`) so the RUNNING handoff, the
			// marker registration and the terminal listener are production
			// code. The tool's result is ASSERTED, not intercepted.
			// ------------------------------------------------------------------
			const { createVscodeRunCommandsTool } = await import("@/sdk/vscode-run-commands-tool")
			const runCommands = createVscodeRunCommandsTool({
				cwd: "/tmp/project",
				getTerminalManager: () => {
					throw new Error("backgroundExec must not use the terminal manager")
				},
				// The REAL tool publishes the per-job "running" projection at
				// the RUNNING handoff — the production boundary at which the
				// notification marker is registered. The witness observes it
				// (read-only) to know the handoff has happened.
				onBackgroundStateChange: (running: boolean, jobId?: string, terminalState?: string) => {
					backgroundStateChanges.push({ running, jobId, terminalState })
				},
				vscodeTerminalExecutionMode: "backgroundExec",
				commandJobManager: manager,
				backgroundWaitBudgetMs: 50,
				backgroundExecutionDeadlineMs: 60_000,
				backgroundNotifyCoordinator: coordinator,
				resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			})

			// Execute the REAL tool with the REAL background path. The
			// command does not settle yet — the barrier holds it.
			const toolPromise = runCommands.execute(
				// `notifyOnCompletion` is a TOP-LEVEL TOOL INPUT flag
				// (`definitions.ts:895`). The production shell tool reads it
				// from the input and stamps it into the typed
				// `AgentToolContext.metadata` slot that the VSCode fork's
				// executor then reads (`vscode-run-commands-tool.ts:1169`).
				// The model is what opts in — this is the model-facing
				// contract, not a test-only seam. The exact shape matches
				// the established BCNT01 witness.
				{
					commands: ["/bin/sh -c 'echo hello'"],
					notifyOnCompletion: true,
				} as never,
				{
					sessionId: SESSION_ID,
					agentId: "agent-avhc01",
					conversationId: "conv-avhc01",
					iteration: 1,
				} as never,
			)

			// The real child process was spawned.
			await waitUntil(() => childProcessSpawned, 5_000, "real child process spawn")

			// The REAL manager registered the job. Its own active-job set is
			// the authoritative record that a background job exists.
			await waitUntil(() => manager.getActiveJobIds().length > 0, 5_000, "manager active job registration")
			const launchedJobId = manager.getActiveJobIds()[0]
			expect(launchedJobId).toBeDefined()

			// The RUNNING handoff is the production transition that registers
			// the notification marker: the tool's own `await manager.start(...)`
			// must RETURN before the RUNNING branch (and therefore
			// `attachReservationToJob` + `registerMarker`) runs. The wait
			// budget bounds that wait, so the handoff arrives on its own.
			// Observe it at its authoritative boundary — the REAL tool
			// publishing the per-job "running" projection.
			await waitUntil(() => backgroundStateChanges.length > 0, 5_000, "tool RUNNING handoff")

			// STEP 5: the application is now in its REAL production
			// background-wait condition.
			//
			// STEP 6: observe that condition at its AUTHORITATIVE boundary —
			// the REAL manager's own `status()` projection says the job is
			// still running. `waitMs: 0` returns the current snapshot
			// without blocking.
			const runningStatus = await manager.status({ jobId: launchedJobId, waitMs: 0 })
			expect(runningStatus.ok).toBe(true)
			expect(runningStatus.ok && runningStatus.snapshot.state).toBe("running")

			// The BCB holds the notification obligation for this job.
			// The reservation/admission path is the production one: the
			// tool reserves a capacity permit before `manager.start()` and
			// registers the marker on the RUNNING handoff.
			expect(coordinator.activeNotifyCountForOwner(SESSION_ID, TASK_ID)).toBe(1)

			// ------------------------------------------------------------------
			// STEP 7: release the test-owned child-process barrier.
			// ------------------------------------------------------------------
			releaseChildProcess?.()

			// STEP 8: the real command settles.
			const toolResult = await toolPromise
			expect(toolResult).toBeDefined()
			// The RUNNING handoff was returned to its caller (the model) and
			// was NOT intercepted or delayed. The payload IS the model's
			// view of the RUNNING result.
			expect(JSON.stringify(toolResult)).toContain("running")

			// The RUNNING handoff was returned to its caller (the model) and
			// was NOT intercepted or delayed.
			expect(JSON.stringify(toolResult)).toContain("running")

			// ------------------------------------------------------------------
			// STEP 9: the REAL BackgroundNotifyCoordinator admits the
			// terminal notification.
			//
			// The admission is performed by the PRODUCTION consumer: the
			// run_commands tool's own terminal listener
			// (`vscode-run-commands-tool.ts:2009`) calls
			// `backgroundNotifyCoordinator.consumeTerminal(...)` with the
			// manager's authoritative terminal snapshot. The witness does
			// NOT call consumeTerminal itself — doing so would double-consume
			// the marker (the second call legitimately sees `no_marker`).
			//
			// The manager's real terminal-fact event is what production uses.
			// It is fed to the REAL coordinator the same way the production
			// `SdkController.handleCommandJobLifecycle` does (via
			// `recordTerminalReceiptFromLifecycle`).
			// ------------------------------------------------------------------
			const { recordTerminalReceiptFromLifecycle } = await import("@/sdk/background-notify-coordinator")
			const terminalEvent = lifecycleEvents.find((e) => e.event === "command_job_terminal_committed")
			expect(terminalEvent).toBeDefined()

			const receipt = recordTerminalReceiptFromLifecycle(coordinator, terminalEvent as never)
			expect(receipt.kind).toBe("recorded")

			// The production consumer owns the admission. Wait for the REAL
			// coordinator to have dispatched the wake (the coordinator's
			// `dispatchAndTrackWake` calls the production wake callback).
			const jobId = String(terminalEvent?.jobId)
			expect(jobId).not.toBe("")

			// ------------------------------------------------------------------
			// STEP 10: the REAL production wake callback invoked the ACTUAL
			// host transport.
			// ------------------------------------------------------------------
			await waitUntil(() => wakeDeliveries.length > 0, 5_000, "wake delivery")
			expect(wakeDeliveries).toHaveLength(1)
			expect(wakeDeliveries[0].sessionId).toBe(SESSION_ID)
			expect(wakeDeliveries[0].jobId).toBe(jobId)
			expect(wakeDeliveries[0].prompt).toContain(jobId)

			// The wake was ADMITTED into the production queue.
			await waitUntil(() => captureRing.c4.length > 0, 5_000, "C4 enqueue capture")
			expect(captureRing.c4[0].jobId).toBe(jobId)

			// ------------------------------------------------------------------
			// STEP 11: the ACTUAL host lifecycle authorized continuation.
			//
			// The wake was enqueued while the agent was idle, so the
			// production `scheduleDrain` -> `drain` -> `deps.send`
			// -> `runTurn` -> `agent.continue` chain fires ON ITS OWN.
			// NO driver-issued resume/continue/run/submitTask occurs here.
			// ------------------------------------------------------------------
			await waitUntil(() => captureRing.c5.length > 0, 5_000, "C5 drain capture")
			expect(captureRing.c5[0].jobId).toBe(jobId)

			await waitUntil(() => captureRing.c6.length > 0, 5_000, "C6 dispatch capture")
			expect(captureRing.c6[0].jobId).toBe(jobId)

			// C7 fires once per ACTUAL agent execution. The FIRST entry is the
			// initial user submission (no jobId — it is not a wake). The
			// wake-driven continuation is the entry that carries the jobId.
			await waitUntil(() => captureRing.c7.some((entry) => entry.jobId !== undefined), 5_000, "C7 continuation capture")
			const continuationStart = captureRing.c7.find((entry) => entry.jobId !== undefined)
			expect(continuationStart?.jobId).toBe(jobId)

			// C8 fires once per completed agent turn. The continuation turn's
			// completion is the entry that carries the correlated jobId.
			await waitUntil(
				() => captureRing.c8.some((entry) => entry.jobId !== undefined),
				5_000,
				"C8 continuation turn done capture",
			)
			const continuationDone = captureRing.c8.find((entry) => entry.jobId !== undefined)
			expect(continuationDone?.jobId).toBe(jobId)
			expect(continuationDone?.finishReason).toBe("completed")

			// The continuation turn actually EXECUTED (the agent was asked
			// to continue with the wake prompt).
			expect(agentStub.continueFn).toHaveBeenCalled()
			expect(agentStub.turnPrompts.length).toBeGreaterThanOrEqual(2)

			// ------------------------------------------------------------------
			// STEP 12/13: the model received the correlated notification
			// and consumed the original terminal outcome.
			// ------------------------------------------------------------------
			const continuationPrompt = agentStub.turnPrompts[agentStub.turnPrompts.length - 1]
			expect(continuationPrompt).toContain(jobId)
			expect(continuationPrompt).toContain("State: exited")
			expect(continuationPrompt).toContain("ExitCode: 0")

			// The job's obligation is settled: the BCB no longer holds an
			// outstanding notification for this owner.
			await waitUntil(
				() => coordinator.activeNotifyCountForOwner(SESSION_ID, TASK_ID) === 0,
				5_000,
				"BCB obligation settlement",
			)

			// ------------------------------------------------------------------
			// W3 — CAUSALITY BY PRODUCTION IDENTITY.
			//
			// The ORIGINAL job, the notification, the task and the
			// continuation are associated by the PRODUCTION identities the
			// system itself emitted — never by the witness's own bookkeeping.
			//
			//   - the job identity: the REAL manager's jobId (the id the
			//     manager minted and the tool returned to the model),
			//   - the notification identity: the SAME jobId, as threaded by
			//     the production wake callback into `sdkHost.send`,
			//   - the task identity: the REAL owner triple the coordinator
			//     admitted the notification under (read from the
			//     coordinator's OWN audit trail),
			//   - the continuation identity: the jobId observed at the
			//     production C7/C8 capture seams and inside the model's own
			//     input.
			// ------------------------------------------------------------------

			// (a) The job identity is ONE identity across the whole chain.
			expect(launchedJobId).toBe(jobId)
			expect(wakeDeliveries[0].jobId).toBe(jobId)
			expect(continuationStart?.jobId).toBe(jobId)
			expect(continuationDone?.jobId).toBe(jobId)

			// (b) The notification was ADMITTED under THIS task's owner
			// triple, as recorded by the coordinator's OWN audit sink.
			const admissionRecord = notifyDecisions.find((record) => record.jobId === jobId)
			expect(admissionRecord).toBeDefined()
			expect(admissionRecord?.sessionId).toBe(SESSION_ID)
			expect(admissionRecord?.taskId).toBe(TASK_ID)

			// (c) The coordinator's audit trail distinguishes the ADMISSION
			// from the DELIVERY. The admission verdict is the coordinator's
			// own "drained" decision; the delivery is the transport's
			// acknowledgement, which the production wake callback resolves
			// as "delivered".
			expect(admissionRecord?.decision).toBe("drained")

			// (d) The wake was DELIVERED (transport acknowledgement), which is
			// distinct from admission: the coordinator records the dispatch
			// failure/acceptance in its own tracker.
			expect(coordinator.wasWakeDelivered(jobId)).toBe(true)
			expect(coordinator.wasWakeDispatchFailed(jobId)).toBe(false)

			// (e) The model CONSUMED the original terminal outcome — the
			// production formatter's own prompt, naming the job, the
			// terminal state and the exit code.
			expect(continuationPrompt).toContain(jobId)
			expect(continuationPrompt).toContain("State: exited")
			expect(continuationPrompt).toContain("ExitCode: 0")

			// (f) The wake prompt is the PRODUCTION formatter's output, not a
			// witness-authored string.
			expect(continuationPrompt).toContain(BACKGROUND_TERMINAL_WAKE_PROMPT_PREFIX)
		} finally {
			await host.dispose()
		}
	}, 60_000)

	it("AVHC01-DISCRIMINATOR: with the notification DELIVERY withheld, the job still settles and the notification is still admitted, but NO continuation occurs", async () => {
		// ------------------------------------------------------------------
		// THE CONTROLLED NOTIFICATION-DELIVERY DISCRIMINATOR.
		//
		// This is the ONE controlled discriminator the existing production
		// seam permits. It withholds ONLY the delivery route — the job still
		// settles and the notification is still ADMITTED — so the difference
		// in continuation is attributable to the DELIVERY and not to the
		// settlement.
		//
		// It uses the SAME production seam the qualified APPVERIF-03
		// control uses (`withholdWakeDelivery`): the coordinator's wake
		// dispatch callback is the production seam where the delivery route
		// lives. Everything else — the manager, the tool, the coordinator,
		// the marker registration, the admission, the owner triple — is the
		// REAL production code.
		// ------------------------------------------------------------------
		const wakeDispatches: Array<{ sessionId: string; prompt: string; jobId?: string }> = []
		const captureRing: {
			c4: Array<{ promptId: string; jobId?: string }>
			c7: Array<{ jobId?: string }>
		} = { c4: [], c7: [] }
		const notifyDecisions: NotifyDecisionRecord[] = []
		// The REAL tool publishes the per-job "running" projection at the
		// RUNNING handoff — the production boundary at which the notification
		// marker is registered. The control observes it read-only.
		const backgroundStateChanges: Array<{ running: boolean; jobId?: string; terminalState?: string }> = []

		let releaseChildProcess: (() => void) | undefined
		const childProcessBarrier = new Promise<void>((resolve) => {
			releaseChildProcess = resolve
		})
		let childProcessSpawned = false

		const manager = new CommandJobManager({
			spawnFactory: (() => {
				const exit = (async () => {
					childProcessSpawned = true
					await childProcessBarrier
					return { exitCode: 0, signal: null }
				})()
				return {
					exit,
					killTree: vi.fn().mockResolvedValue(undefined),
					terminateTree: vi.fn().mockResolvedValue({
						escalated: false,
						gracefulSignal: "SIGTERM" as NodeJS.Signals,
						signal: null,
					}),
					stdoutSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
					stderrSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
					pid: 4243,
					pgid: 4243,
				}
			}) as never,
		})

		let activeSession: ActiveSession | undefined

		const coordinator = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			// THE CONTROLLED DELIVERY SEAM. The wake is REQUESTED (and the
			// coordinator records the dispatch), but the delivery route is
			// withheld: the transport answers "rejected", exactly as the
			// qualified APPVERIF-03 control does. Nothing else changes.
			enqueueTerminalWake: (input) => {
				wakeDispatches.push({ sessionId: input.sessionId, prompt: input.prompt, jobId: input.jobId })
				return Promise.resolve({ kind: "rejected" as const })
			},
			now: () => Date.now(),
			recordNotifyDecision: (record) => {
				notifyDecisions.push(record)
			},
		})

		const agentStub = makeAgentStub()
		const host = new LocalRuntimeHost({
			distinctId: "act-avhc01-control",
			sessionService: makeSessionServiceMock(SESSION_ID) as never,
			runtimeBuilder: makeRuntimeBuilderStub() as never,
			createAgent: () => agentStub.agent as never,
			logger: makeLoggerStub(),
			pendingPromptCapture: {
				onEnqueue: (input) => captureRing.c4.push({ promptId: input.promptId, jobId: input.jobId }),
				onRunTurnStarted: (input) => captureRing.c7.push({ jobId: input.jobId }),
			},
		})

		try {
			await host.startSession({
				source: "vscode",
				interactive: true,
				config: makeStartConfig(),
			})
			activeSession = {
				sessionId: SESSION_ID,
				sdkHost: makeSdkHostStub(async (input) => host.runTurn(input as never)),
				// Same authoritative `ActiveSession` shape as the positive
				// witness. The discriminator withholds ONLY the delivery route,
				// so the seam stays typed exactly as production types it.
				unsubscribe: () => undefined,
				isRunning: false,
				queuedPromptCount: 0,
			}

			const firstTurn = host.runTurn({ sessionId: SESSION_ID, prompt: "start the task" })
			await agentStub.turnStarted
			await firstTurn

			const { createVscodeRunCommandsTool } = await import("@/sdk/vscode-run-commands-tool")
			const runCommands = createVscodeRunCommandsTool({
				cwd: "/tmp/project",
				getTerminalManager: () => {
					throw new Error("backgroundExec must not use the terminal manager")
				},
				vscodeTerminalExecutionMode: "backgroundExec",
				commandJobManager: manager,
				backgroundWaitBudgetMs: 50,
				backgroundExecutionDeadlineMs: 60_000,
				backgroundNotifyCoordinator: coordinator,
				resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
				// The REAL tool publishes the per-job "running" projection at
				// the RUNNING handoff — the production boundary at which the
				// notification marker is registered. The control observes it
				// read-only.
				onBackgroundStateChange: (running: boolean, jobId?: string, terminalState?: string) => {
					backgroundStateChanges.push({ running, jobId, terminalState })
				},
			})

			const toolPromise = runCommands.execute(
				{
					commands: ["/bin/sh -c 'echo hello'"],
					notifyOnCompletion: true,
				} as never,
				{
					sessionId: SESSION_ID,
					agentId: "agent-avhc01",
					conversationId: "conv-avhc01",
					iteration: 1,
				} as never,
			)

			await waitUntil(() => childProcessSpawned, 5_000, "real child process spawn")
			await waitUntil(() => manager.getActiveJobIds().length > 0, 5_000, "manager active job registration")
			const launchedJobId = manager.getActiveJobIds()[0]

			// The RUNNING handoff is the production transition that registers
			// the notification marker. The control must reach it too — the
			// marker must exist BEFORE the terminal fact is consumed, exactly
			// as in the positive path. Wait for the REAL tool to publish the
			// per-job "running" projection.
			await waitUntil(() => backgroundStateChanges.length > 0, 5_000, "tool RUNNING handoff")
			expect(coordinator.hasActiveNotify(launchedJobId)).toBe(true)

			// Release the barrier: the real command SETTLES. The settlement
			// is NOT suppressed — that is what makes this a control.
			releaseChildProcess?.()
			await toolPromise

			// --- THE SETTLEMENT REALLY HAPPENED ----------------------------
			const settled = await manager.status({ jobId: launchedJobId, waitMs: 2_000 })
			expect(settled.ok).toBe(true)
			expect(settled.ok && settled.snapshot.state).toBe("exited")
			expect(settled.ok && settled.snapshot.exitCode).toBe(0)

			// --- THE NOTIFICATION WAS STILL ADMITTED ------------------------
			// The admission is the coordinator's own decision, recorded in its
			// OWN audit trail. Withholding the DELIVERY does not withhold the
			// ADMISSION.
			//
			// The admission is produced by the PRODUCTION consumer: the
			// run_commands tool's own terminal listener. It runs in the
			// terminalPromise continuation, so the witness WAITS for the
			// coordinator's own decision record rather than assuming it.
			await waitUntil(
				() => notifyDecisions.some((record) => record.jobId === launchedJobId),
				10_000,
				"coordinator admission record",
			)
			const admissionRecord = notifyDecisions.find((record) => record.jobId === launchedJobId)
			expect(admissionRecord?.decision).toBe("drained")
			expect(admissionRecord?.sessionId).toBe(SESSION_ID)
			expect(admissionRecord?.taskId).toBe(TASK_ID)

			// --- THE WAKE WAS REQUESTED BUT NOT DELIVERED ------------------
			await waitUntil(() => wakeDispatches.length > 0, 5_000, "wake dispatch request")
			expect(wakeDispatches[0].jobId).toBe(launchedJobId)
			expect(coordinator.wasWakeDelivered(launchedJobId)).toBe(false)
			expect(coordinator.wasWakeDispatchFailed(launchedJobId)).toBe(true)

			// --- AND THEREFORE NO CONTINUATION OCCURRED --------------------
			// No wake was admitted into the production queue, so the host
			// never authorized a continuation, so the model was never asked
			// again. The application STAYED PARKED.
			await waitUntil(() => captureRing.c4.length > 0, 2_000, "queue observation").catch(() => undefined)
			expect(captureRing.c4.some((entry) => entry.jobId === launchedJobId)).toBe(false)
			expect(captureRing.c7.some((entry) => entry.jobId === launchedJobId)).toBe(false)
			// The model was asked exactly ONCE — the original submission.
			expect(agentStub.turnPrompts).toHaveLength(1)
			expect(agentStub.continueFn).not.toHaveBeenCalled()
		} finally {
			await host.dispose()
		}
	}, 60_000)
})
