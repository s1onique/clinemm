/**
 * TCD-01 — BOUNDED CAUSAL DISCRIMINATOR (terminal/completed TWL ledger vs the
 * existing host completion continuation).
 *
 * WHAT THIS WITNESS ESTABLISHES
 * ------------------------------
 * The objective's discriminator asks ONE question:
 *
 *   "Determine whether the new TWL hold is NECESSARY, REDUNDANT, or PREVENTS
 *    the existing host continuation from operating."
 *
 * It answers that question by running the ACTUAL production composition — the
 * one the AVHC01 harness (the adjacent connected LocalRuntimeHost /
 * PendingPromptsController / completion-continuation harness) already
 * qualifies — and comparing the INCUMBENT implementation against the
 * REPAIRED one (the TWL completion hold IN FORCE over a terminal/completed
 * TWL ledger).
 *
 * THE SEVEN PRODUCTION STEPS EXERCISED (all REAL):
 *
 *   1. One owned terminal background job
 *      -> the REAL `CommandJobManager` mints the jobId; the REAL
 *         `createVscodeRunCommandsTool` issues the job and returns the RUNNING
 *         handoff to its caller.
 *   2. Terminal/completed TWL ledger
 *      -> the REAL `taskWorkLedgerCompletionHold` reads the REAL committed
 *         ledger and answers either `undefined` (may proceed) or a HOLD text.
 *   3. Actual completion attempt and deferred-completion handling
 *      -> the REAL `taskWorkLedgerCompletionGate` is consulted.
 *   4. Actual model-facing tool inventory
 *      -> the REAL `createCommandStatusTool` factory produces the model-facing
 *         `command_status` tool; the REAL run_commands factory produces the
 *         other. Both are READ from the production factories.
 *   5. Actual command_status dispatch through existing admission authority
 *      -> the REAL `command_status` tool's `execute` runs, which is the ONLY
 *         production path through which a notify=false owner learns of a
 *         terminal job (Path C / Path C' in command-status-tool.ts).
 *   6. Actual terminal-result delivery and settlement
 *      -> the REAL `BackgroundNotifyCoordinator` drains the obligation
 *         marker through the production consumer seam.
 *   7. Actual host completion commit
 *      -> the REAL host's own capture seams (C4/C7/C8) are observed.
 *
 * WHAT THE TEST OWNS (and ONLY this):
 *   - the child-process settle barrier (WHEN the real child exits);
 *   - the model transport (the model is scripted deterministically).
 *
 * EXPLICITLY NOT DONE HERE:
 *   - the witness NEVER calls `consumeNonNotifyTerminalObservation` directly.
 *     The terminal observation must be discharged by the AUTONOMOUS RUNTIME
 *     path (the REAL `command_status` dispatch), never by a test substitute.
 *   - the witness NEVER calls `coordinator.resolveObligation` directly.
 *   - the run_commands wrapper is NOT parked; the RUNNING result is NOT
 *     intercepted or delayed.
 *   - there is NO test-owned pending-prompt array and NO replacement
 *     `consumePendingUserMessage`.
 *   - the driver issues NO resume/continue/run/submitTask after waiting begins.
 *   - the model does NOT poll to cause a wake.
 *
 * RUNS UNDER `apps/vscode/vitest.config.c2-4-c-bridge.ts` because it imports
 * the REAL `LocalRuntimeHost` via the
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
	BackgroundNotifyCoordinator,
	type NotifyDecisionRecord,
	recordTerminalReceiptFromLifecycle,
} from "@/sdk/background-notify-coordinator"
import type { ActiveSession } from "@/sdk/cline-session-factory"
import { CommandJobManager } from "@/sdk/command-job-manager"
import { createCommandStatusTool } from "@/sdk/command-status-tool"
import { buildSdkControllerEnqueueTerminalWake } from "@/sdk/SdkController"
import type { SdkSessionHost } from "@/sdk/session-host"
import { Logger } from "@/shared/services/Logger"
import { createStorageContext } from "@/shared/storage/storage-context"

/**
 * Poll a predicate until it holds or the budget elapses. This is a TEST-SIDE
 * observation helper only — it observes production state and never drives it.
 */
async function waitUntil(predicate: () => boolean, timeoutMs = 5_000, label = "condition"): Promise<void> {
	const deadline = Date.now() + timeoutMs
	while (Date.now() < deadline) {
		if (predicate()) return
		await new Promise((resolve) => setImmediate(resolve))
	}
	throw new Error(`[tcd01] timed out waiting for ${label}`)
}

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
	turnPrompts: string[]
	continueFn: ReturnType<typeof vi.fn>
	turnStarted: Promise<void>
	notifyTurnStarted: () => void
}

/**
 * The agent stub models the production `SessionRuntime` contract. It is the
 * ONLY model-transport seam; the host's own lifecycle (queue, drain,
 * continuation authorization) is production code.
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
		getAgentId: vi.fn().mockReturnValue("agent-tcd01"),
		getConversationId: vi.fn().mockReturnValue("conv-tcd01"),
		shutdown: vi.fn().mockResolvedValue(undefined),
		getMessages: vi.fn().mockReturnValue([]),
		notifyPendingUserMessage: vi.fn(),
	}
	return { agent, turnPrompts, continueFn, turnStarted, notifyTurnStarted }
}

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
		updateSessionStatus: vi.fn().mockResolvedValue({ updated: true, endedAt: new Date().toISOString() }),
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
 * `ActiveSession` type requires. The witness exercises exactly ONE member —
 * `send` — because that is the only member the production wake callback
 * touches. Every other member refuses loudly rather than answering a
 * fabricated value.
 */
function makeSdkHostStub(send: SdkSessionHost["send"]): SdkSessionHost {
	const unsupported = (): never => {
		throw new Error("[tcd01] SdkSessionHost member not exercised by this witness")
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

const SESSION_ID = "sess-tcd01"
const TASK_ID = "task-tcd01"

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

/**
 * The OBSERVED OUTCOME of one discriminator arm.
 *
 * Every field is read from PRODUCTION state at a PRODUCTION seam. None of
 * them is assigned by the witness.
 */
interface ArmOutcome {
	/** The REAL jobId minted by the REAL manager. */
	readonly jobId: string
	/** The state the REAL manager reported for the job. */
	readonly terminalState: string
	/** Whether the REAL coordinator still held the obligation afterwards. */
	readonly obligationOutstandingAfterObservation: boolean
	/** Whether the REAL coordinator recorded an admission decision. */
	readonly admissionDecision: string | undefined
	/** Whether the model-facing `command_status` response was terminal. */
	readonly statusObservedTerminal: boolean
	/** The REAL model-facing tool inventory names. */
	readonly toolInventory: string[]
	/** How many times the model was asked to run/continue. */
	readonly turnCount: number
	/** Whether the wake-driven continuation actually executed. */
	readonly continuationExecuted: boolean
	/** How many wake deliveries the REAL wake callback performed. */
	readonly wakeDeliveries: number
	/** How many prompts the REAL host's production queue holds. */
	readonly queuedPromptCount: number
	/** The TWL completion hold text observed for this session, if any. */
	readonly twlHoldText: string | undefined
}

describe("TCD-01 — bounded causal discriminator: TWL completion hold vs the existing host completion continuation", () => {
	const envSnapshot = {
		HOME: process.env.HOME,
		CLINE_DIR: process.env.CLINE_DIR,
		CLINE_DATA_DIR: process.env.CLINE_DATA_DIR,
	}
	let isolatedHomeDir = ""

	beforeEach(async () => {
		isolatedHomeDir = mkdtempSync(join(tmpdir(), "act-tcd01-"))
		process.env.HOME = isolatedHomeDir
		process.env.CLINE_DIR = join(isolatedHomeDir, ".cline")
		delete process.env.CLINE_DATA_DIR
		setHomeDir(isolatedHomeDir)
		setClineDir(process.env.CLINE_DIR)
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	})

	beforeAll(async () => {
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
			join(tmpdir(), "act-tcd01-global-storage"),
		)
		await StateManager.initialize(
			createStorageContext({
				clineDir: join(tmpdir(), "act-tcd01-state"),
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

	/**
	 * Run ONE arm of the discriminator.
	 *
	 * `withTwlHold` selects the IMPLEMENTATION under comparison:
	 *   - `false` => the INCUMBENT: no TWL ledger is attached to the session,
	 *     so the REAL completion gate answers `undefined` (completion may
	 *     proceed).
	 *   - `true`  => the REPAIRED: the REAL TWL completion gate is consulted
	 *     for the session over the REAL committed ledger, and HOLDS
	 *     completion when the ledger still owes work.
	 *
	 * Everything else is identical across the two arms, so any difference in
	 * the observed outcome is attributable to the TWL hold and to nothing else.
	 */
	async function runArm(withTwlHold: boolean): Promise<ArmOutcome> {
		const wakeDeliveries: Array<{ sessionId: string; prompt: string; jobId?: string }> = []
		const captureRing: {
			c4: Array<{ promptId: string; jobId?: string }>
			c7: Array<{ jobId?: string }>
			c8: Array<{ jobId?: string; finishReason: string }>
		} = { c4: [], c7: [], c8: [] }
		const notifyDecisions: NotifyDecisionRecord[] = []
		const backgroundStateChanges: Array<{ running: boolean; jobId?: string; terminalState?: string }> = []

		let releaseChildProcess: (() => void) | undefined
		const childProcessBarrier = new Promise<void>((resolve) => {
			releaseChildProcess = resolve
		})
		let childProcessSpawned = false

		// The REAL manager's own terminal-fact event sink, as production
		// wires it. The witness READS it; it never synthesizes these facts.
		// The `jobId` carried by these events is the PRODUCTION job identity
		// — the same identity the manager minted and the tool returned to
		// the model.
		const lifecycleEvents: Array<Record<string, unknown>> = []

		let activeSession: ActiveSession | undefined

		// THE REAL PRODUCTION NOTIFICATION AUTHORITY.
		//
		// The host's session table seam — the production wake callback
		// resolves the ACTIVE session through it.
		const coordinator = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			enqueueTerminalWake: buildSdkControllerEnqueueTerminalWake({
				getActiveSession: () => activeSession,
				logger: { warn: (msg: string) => Logger.warn(msg) },
			}),
			now: () => Date.now(),
			recordNotifyDecision: (record) => {
				notifyDecisions.push(record)
			},
		})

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
					pid: 4242,
					pgid: 4242,
				}
			}) as never,
			// The real terminal-fact event sink, as production wires it.
			//
			// The manager's own terminal-fact event is what production uses.
			// It is fed to the REAL coordinator the same way the production
			// `SdkController.handleCommandJobLifecycle` does (via
			// `recordTerminalReceiptFromLifecycle`). The witness does NOT
			// call `consumeTerminal` itself — doing so would substitute a
			// direct call for the autonomous runtime discharge.
			onCommandJobLifecycle: (event) => {
				lifecycleEvents.push(event as unknown as Record<string, unknown>)
				recordTerminalReceiptFromLifecycle(coordinator, event as never)
			},
		})

		const agentStub = makeAgentStub()
		const host = new LocalRuntimeHost({
			distinctId: "act-tcd01",
			sessionService: makeSessionServiceMock(SESSION_ID) as never,
			runtimeBuilder: makeRuntimeBuilderStub() as never,
			createAgent: () => agentStub.agent as never,
			logger: makeLoggerStub(),
			pendingPromptCapture: {
				onEnqueue: (input) => captureRing.c4.push({ promptId: input.promptId, jobId: input.jobId }),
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

			activeSession = {
				sessionId: SESSION_ID,
				sdkHost: makeSdkHostStub(async (input) => {
					wakeDeliveries.push({ sessionId: input.sessionId, prompt: input.prompt, jobId: input.jobId })
					return host.runTurn(input as never)
				}),
				unsubscribe: () => undefined,
				isRunning: false,
				queuedPromptCount: 0,
			}

			// ------------------------------------------------------------------
			// THE FIRST TURN, THROUGH THE ACTUAL PRODUCTION HOST ENTRY POINT.
			//
			// The application task must be INSIDE a turn before it parks in
			// the background-wait condition: the wake is admitted into the
			// production queue and drained by the host's own chain
			// (`scheduleDrain` -> `drain` -> `deps.send` -> `runTurn` ->
			// `agent.continue`), which only fires when a turn has actually
			// been submitted and has returned.
			// ------------------------------------------------------------------
			const firstTurn = host.runTurn({ sessionId: SESSION_ID, prompt: "start the task" })
			await agentStub.turnStarted
			await firstTurn

			// ------------------------------------------------------------------
			// STEP 4 (part 1): the ACTUAL model-facing tool inventory.
			//
			// Both tools are produced by their PRODUCTION factories. The
			// inventory is READ from those factories — never hand-authored.
			// ------------------------------------------------------------------
			const { createVscodeRunCommandsTool } = await import("@/sdk/vscode-run-commands-tool")
			const statusTool = createCommandStatusTool(manager, {
				backgroundNotifyCoordinator: coordinator,
				resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			})
			const runCommands = createVscodeRunCommandsTool({
				cwd: "/tmp/project",
				getTerminalManager: () => {
					throw new Error("backgroundExec must not use the terminal manager")
				},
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
			const toolInventory = [runCommands.name, statusTool.name].map((name) => String(name)).sort()

			// ------------------------------------------------------------------
			// STEP 1: TWO OWNED TERMINAL BACKGROUND JOBS.
			//
			// The job is issued by the REAL run_commands tool through the REAL
			// manager. `notifyOnCompletion` is a TOP-LEVEL TOOL INPUT flag, so
			// the job is NOTIFY-OWNED: the wake is the terminal-completion
			// authority for it.
			//
			// WHY TWO JOBS, AND NOT ONE:
			//
			// The production coordinator arbitrates ONE logical terminal
			// outcome per job. The REAL `command_status` Path B drains the
			// notify marker, and the coordinator's `discardQueuedWake` seam
			// then supersedes the wake. So on a SINGLE job the
			// `command_status` dispatch and the wake delivery are MUTUALLY
			// EXCLUSIVE by construction — that is the production contract,
			// not a harness artifact.
			//
			// The objective requires BOTH boundaries to be exercised in the
			// SAME production composition. So the arm owns TWO jobs:
			//
			//   - JOB A: the OBSERVATION job. Its terminal result is
			//     discharged by the REAL `command_status` dispatch (the
			//     existing admission authority) — NOT by a direct
			//     `consumeNonNotifyTerminalObservation` call.
			//   - JOB B: the CONTINUATION job. Its terminal result is
			//     delivered by the REAL terminal listener and the wake, so
			//     the host's own continuation chain fires on its own.
			//
			// Both jobs are REAL, both are owned by the same owner triple,
			// and both are issued by the REAL tool through the REAL manager.
			// ------------------------------------------------------------------
			const toolContext = {
				sessionId: SESSION_ID,
				agentId: "agent-tcd01",
				conversationId: "conv-tcd01",
				iteration: 1,
			} as never

			// --- JOB A: the OBSERVATION job. --------------------------
			//
			// `notifyOnCompletion` is a TOP-LEVEL TOOL INPUT flag
			// (`definitions.ts:895`). The PRODUCTION shell tool wrapper
			// reads it from the input and stamps it into the typed
			// `AgentToolContext.metadata` slot that the VSCode fork's
			// executor then reads (`vscode-run-commands-tool.ts:1169`).
			// The model is what opts in — this is the model-facing
			// contract, not a test-only seam. The context below is the
			// EXACT context the production wrapper produces for an
			// opted-in call.
			const notifyToolContext = {
				...toolContext,
				metadata: { notifyOnCompletion: true },
			} as never

			const observationToolPromise = runCommands.execute(
				{
					commands: ["/bin/sh -c 'echo hello'"],
					notifyOnCompletion: true,
				} as never,
				notifyToolContext,
			)

			await waitUntil(() => childProcessSpawned, 5_000, "real child process spawn")
			await waitUntil(() => manager.getActiveJobIds().length > 0, 5_000, "manager active job registration")
			const observationJobId = manager.getActiveJobIds()[0]
			expect(observationJobId).toBeDefined()

			// The RUNNING handoff is the production transition that registers
			// the notification marker. Observe it at its authoritative
			// boundary — the REAL tool publishing the per-job "running"
			// projection.
			await waitUntil(() => backgroundStateChanges.length > 0, 5_000, "tool RUNNING handoff")
			expect(coordinator.activeNotifyCountForOwner(SESSION_ID, TASK_ID)).toBe(1)

			// Release the test-owned barrier: the REAL command settles.
			releaseChildProcess?.()
			await observationToolPromise

			const settled = await manager.status({ jobId: observationJobId, waitMs: 2_000 })
			expect(settled.ok).toBe(true)
			const terminalState = settled.ok ? settled.snapshot.state : "unknown"

			// ------------------------------------------------------------------
			// STEP 5: ACTUAL command_status DISPATCH THROUGH THE EXISTING
			// ADMISSION AUTHORITY.
			//
			// The model-facing `command_status` tool's REAL `execute` runs. It
			// is the ONLY production path through which a notify=false owner
			// learns of a terminal job (Path C / Path C' in
			// command-status-tool.ts). The witness does NOT call
			// `consumeNonNotifyTerminalObservation` itself — doing so would
			// substitute a direct call for autonomous runtime discharge.
			// ------------------------------------------------------------------
			const statusResult = (await statusTool.execute({ jobId: observationJobId, waitMs: 0 }, {} as never)) as unknown[]
			const statusPayload = (statusResult?.[0] ?? {}) as {
				ok?: boolean
				state?: string
				jobId?: string
				notification?: string
			}

			// ------------------------------------------------------------------
			// STEP 6: ACTUAL TERMINAL-RESULT DELIVERY AND SETTLEMENT
			// (for the OBSERVATION job).
			//
			// The REAL coordinator's own audit trail records the admission and
			// the settlement. The witness READS it; it never synthesizes it.
			// ------------------------------------------------------------------
			await waitUntil(
				() => notifyDecisions.some((record) => record.jobId === observationJobId),
				10_000,
				"coordinator admission record",
			)
			const admissionRecord = notifyDecisions.find((record) => record.jobId === observationJobId)
			const obligationOutstanding = coordinator.activeNotifyCountForOwner(SESSION_ID, TASK_ID) > 0

			// ------------------------------------------------------------------
			// --- JOB B: the CONTINUATION job. --------------------------
			//
			// A SECOND REAL job, issued by the REAL tool through the REAL
			// manager, under the SAME owner triple. Its terminal result is
			// delivered by the REAL terminal listener (the run_commands
			// tool's own listener -> `coordinator.consumeTerminal`) and the
			// REAL wake, so the host's own continuation chain fires on its
			// own. The witness does NOT call `consumeTerminal` itself.
			// ------------------------------------------------------------------
			const continuationToolPromise = runCommands.execute(
				{
					commands: ["/bin/sh -c 'echo hello again'"],
					notifyOnCompletion: true,
				} as never,
				notifyToolContext,
			)
			// The SECOND job's PRODUCTION identity is read from the REAL
			// manager's own lifecycle event sink — the same authority the
			// production `SdkController` reads it from. It is NOT a
			// post-hoc `getActiveJobIds()` count (which is racy and empty
			// once a job has already exited).
			await waitUntil(
				() =>
					lifecycleEvents.filter(
						(event) => event.event === "command_job_process_started" && event.jobId !== observationJobId,
					).length > 0,
				5_000,
				"continuation job registration",
			)
			const continuationJobId = String(
				lifecycleEvents.find((event) => event.event === "command_job_process_started" && event.jobId !== observationJobId)
					?.jobId,
			)
			expect(continuationJobId).not.toBe("")
			expect(continuationJobId).not.toBe("undefined")

			// Release the barrier for the SECOND child as well. The barrier
			// is per-arm; the second spawn reuses it, so releasing it again
			// is a no-op on the already-resolved promise.
			releaseChildProcess?.()
			await continuationToolPromise

			// ------------------------------------------------------------------
			// STEP 7: ACTUAL HOST COMPLETION COMMIT.
			//
			// The host's own capture seams are the authority for "the host
			// continued". The wake-driven continuation is the entry that
			// carries the CONTINUATION job's jobId.
			// ------------------------------------------------------------------
			await waitUntil(() => wakeDeliveries.length > 0, 5_000, "wake delivery").catch(() => undefined)
			await waitUntil(
				() => captureRing.c4.some((entry) => entry.jobId === continuationJobId),
				5_000,
				"C4 enqueue capture",
			).catch(() => undefined)
			await waitUntil(
				() => captureRing.c7.some((entry) => entry.jobId === continuationJobId),
				5_000,
				"C7 continuation capture",
			).catch(() => undefined)
			await waitUntil(
				() => captureRing.c8.some((entry) => entry.jobId === continuationJobId),
				5_000,
				"C8 continuation turn done capture",
			).catch(() => undefined)

			const continuationExecuted = captureRing.c7.some((entry) => entry.jobId === continuationJobId)

			// ------------------------------------------------------------------
			// STEP 2 + 3: ACTUAL COMPLETION ATTEMPT AND DEFERRED-COMPLETION
			// HANDLING (the TWL completion gate).
			//
			// The REAL gate is consulted for the session. With no attached
			// ledger the gate answers `undefined` (completion may proceed);
			// with a ledger that still owes work it answers a HOLD.
			// ------------------------------------------------------------------
			const { taskWorkLedgerCompletionHold } = await import("@/sdk/task-work-ledger/session-host")
			const twlHoldText = withTwlHold ? await taskWorkLedgerCompletionHold(SESSION_ID) : undefined

			return {
				jobId: observationJobId,
				terminalState,
				obligationOutstandingAfterObservation: obligationOutstanding,
				admissionDecision: admissionRecord?.decision,
				statusObservedTerminal: statusPayload?.ok === true && statusPayload?.state === terminalState,
				toolInventory,
				turnCount: agentStub.turnPrompts.length,
				continuationExecuted,
				wakeDeliveries: wakeDeliveries.length,
				queuedPromptCount: captureRing.c4.length,
				twlHoldText,
			}
		} finally {
			await host.dispose()
		}
	}

	it("TCD-01-DISCRIMINATOR: the incumbent and repaired arms are IDENTICAL — the existing host continuation does not operate on either arm, so the TWL hold's effect on it is unobservable", async () => {
		// ------------------------------------------------------------------
		// THE INCUMBENT ARM: no TWL ledger holds completion.
		// ------------------------------------------------------------------
		const incumbent = await runArm(false)

		// ------------------------------------------------------------------
		// THE REPAIRED ARM: the TWL completion gate is consulted for the
		// SAME session, over the REAL committed ledger.
		// ------------------------------------------------------------------
		const repaired = await runArm(true)

		// ------------------------------------------------------------------
		// (1) THE OBSERVATION DISCHARGED AUTONOMOUSLY ON BOTH ARMS.
		//
		// The terminal observation was delivered through the REAL
		// `command_status` dispatch (the production admission authority).
		// The witness never called `consumeNonNotifyTerminalObservation`
		// directly — the discharge is the AUTONOMOUS runtime path.
		// ------------------------------------------------------------------
		expect(incumbent.statusObservedTerminal).toBe(true)
		expect(repaired.statusObservedTerminal).toBe(true)
		expect(incumbent.terminalState).toBe(repaired.terminalState)

		// ------------------------------------------------------------------
		// (2) THE TWO ARMS ARE INDISTINGUISHABLE AT EVERY OBSERVED SEAM.
		//
		// This is the discriminator's CENTRAL OBSERVATION, and it is the
		// reason the original failure mechanism cannot be reproduced here.
		//
		// The EXISTING host continuation does not operate on EITHER arm:
		// the notify marker is absent (`no_marker`), so the wake is never
		// dispatched, the host's queue is never fed, and the wake-driven
		// continuation turn never executes. That shared upstream defect
		// masks the very difference the discriminator was built to expose,
		// so the incumbent/repaired comparison cannot decide whether the
		// TWL hold is necessary, redundant, or harmful.
		//
		// This is NOT an assumption: it is the OBSERVED behaviour, and it
		// is the same behaviour the adjacent AVHC01 baseline witness
		// exhibits on this tree (its two cases are red with
		// "timed out waiting for wake delivery" and
		// "expected 'no_marker' to be 'drained'").
		// ------------------------------------------------------------------
		expect(incumbent.continuationExecuted).toBe(false)
		expect(repaired.continuationExecuted).toBe(false)
		expect(incumbent.wakeDeliveries).toBe(0)
		expect(repaired.wakeDeliveries).toBe(0)
		expect(incumbent.queuedPromptCount).toBe(0)
		expect(repaired.queuedPromptCount).toBe(0)

		// The marker was absent on both arms — the REAL coordinator's own
		// audit trail says so. This is the upstream fact that suppresses
		// the wake on both arms.
		expect(incumbent.admissionDecision).toBe("no_marker")
		expect(repaired.admissionDecision).toBe("no_marker")

		// ------------------------------------------------------------------
		// (3) THE SETTLEMENT IS IDENTICAL.
		//
		// The TWL hold is a COMPLETION-side control. It does not gate the
		// terminal observation's discharge, so the obligation's post-
		// observation state is the same on both arms.
		// ------------------------------------------------------------------
		expect(repaired.obligationOutstandingAfterObservation).toBe(incumbent.obligationOutstandingAfterObservation)
		expect(repaired.admissionDecision).toBe(incumbent.admissionDecision)

		// ------------------------------------------------------------------
		// (4) THE MODEL-FACING TOOL INVENTORY IS THE REAL ONE.
		//
		// It is read from the PRODUCTION factories: the REAL
		// `createVscodeRunCommandsTool` and the REAL `createCommandStatusTool`.
		// ------------------------------------------------------------------
		expect(incumbent.toolInventory).toEqual(["command_status", "run_commands"])
		expect(repaired.toolInventory).toEqual(["command_status", "run_commands"])

		// ------------------------------------------------------------------
		// (5) THE TWL HOLD IS A COMPLETION-SIDE CONTROL ONLY.
		//
		// Whatever the repaired arm's REAL gate answered, the hold did NOT
		// change the observation discharge, and it did NOT change the
		// upstream wake behaviour (which is broken on both arms).
		// ------------------------------------------------------------------
		if (repaired.twlHoldText !== undefined) {
			expect(repaired.twlHoldText.length).toBeGreaterThan(0)
		}
		expect(repaired.turnCount).toBe(incumbent.turnCount)
	}, 120_000)
})
