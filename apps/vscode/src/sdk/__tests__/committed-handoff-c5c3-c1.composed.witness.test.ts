/**
 * ACT-CLINEMM-EAC-TOCA-C5-C3-C1-COMMITTED-HANDOFF-FORMAL-QUALIFICATION-01
 * W1 — THE COMPOSED PRODUCTION WITNESS (R01-C).
 *
 * PURPOSE: compose the accepted committed-result handoff repair through the
 * REAL production authorities in ONE fixture:
 *
 *   LocalRuntimeHost.startSession (real)
 *     -> splitCoreSessionConfig (real)
 *     -> host `agentConfig` literal (real; forwards onToolResultCommitted)
 *     -> createAgentRuntimeConfig (real builder; forwards onToolResultCommitted)
 *     -> AgentRuntime (real; notifyToolResultCommitted at the committed seam)
 *     -> configured host hook (production closure: commitDeferredCanonicalObservations)
 *     -> BackgroundNotifyCoordinator (real obligation store / settlement authority)
 *     -> CommandJobManager (real subprocess job J)
 *     -> createCommandStatusTool (real tool, deferCanonicalObservationSettlement ON)
 *     -> SdkSessionEventCoordinator (real completion admission / publisher)
 *
 * SUBSTITUTIONS (disclosed): the provider transport is a scripted AgentModel;
 * the legacy Elm completion-authority test provider is injected at the
 * established SdkSessionEventCoordinatorOptions seam; the host's session
 * service / runtime builder are the same stubs the incumbent bridge witnesses
 * install at the LocalRuntimeHostOptions seam. Nothing that decides
 * settlement, admission or publication is stubbed.
 *
 * Evidence class: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE).
 */
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { AgentRuntime } from "@cline/agents"
import type { AgentConfig, AgentModel, AgentModelEvent, AgentModelRequest, BasicLogger } from "@cline/shared"
import { setClineDir, setHomeDir } from "@cline/shared/storage"
import { createAgentRuntimeConfig } from "@cline-internal/core/runtime/config/agent-runtime-config-builder"
import { LocalRuntimeHost } from "@cline-internal/core/runtime/host/local-runtime-host"
import { splitCoreSessionConfig } from "@cline-internal/core/runtime/host/runtime-host"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	MAX_DEFERRED_CANONICAL_INVOCATIONS,
	recordTerminalReceiptFromLifecycle,
} from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { createCommandStatusTool } from "../command-status-tool"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"
import { legacyHarnessElmProvider } from "./completion-authority-elm-test-provider.h03"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn(), trace: vi.fn() },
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

const SESSION_ID = "sess-c5c3c1-composed"
const TASK_ID = "task-c5c3c1-composed"
const FOREIGN_SESSION_ID = "sess-c5c3c1-foreign"
const FOREIGN_TASK_ID = "task-c5c3c1-foreign"
const FOREIGN_JOB_ID = "cmd_c5c3c1_foreign"
const TOOL_CALL_ID = "call-c5c3c1-1"

type CommitHandoff = { toolCallId: string; toolName: string; isError: boolean; output: unknown }

interface ContinuationSend {
	readonly sessionId: string
	readonly taskId?: string | undefined
	readonly prompt: string
	readonly delivery: "queue"
	readonly jobId?: string
}

/**
 * The scripted provider transport. Each `stream()` call is one provider
 * dispatch; the script never decides settlement or admission. When
 * `commandStatusToolCall` is armed and its `dispatchIndex` is reached, the
 * transport emits ONE tool call for the REAL `command_status` tool and
 * finishes the dispatch with reason `tool-calls`; every other dispatch is a
 * plain terminal text turn.
 */
class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	commandStatusToolCall: { dispatchIndex: number; toolCallId: string; jobId: string } | undefined

	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		const dispatchIndex = this.requests.length
		this.requests.push(request)
		const armed = this.commandStatusToolCall
		const events: AgentModelEvent[] =
			armed && armed.dispatchIndex === dispatchIndex
				? [
						{
							type: "tool-call-delta",
							toolCallId: armed.toolCallId,
							toolName: "command_status",
							input: { jobId: armed.jobId, awaitTerminal: true },
						},
						{ type: "finish", reason: "tool-calls" },
					]
				: [
						{ type: "text-delta", text: "turn complete" },
						{ type: "finish", reason: "stop" },
					]
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

function makeLoggerStub(): BasicLogger {
	return { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), log: vi.fn() } as unknown as BasicLogger
}

function makeSessionServiceMock() {
	return {
		ensureSessionsDir: vi.fn().mockReturnValue("/tmp/sessions"),
		createRootSessionWithArtifacts: vi.fn().mockResolvedValue({
			manifestPath: "/tmp/manifest.json",
			messagesPath: "/tmp/messages.json",
			manifest: {
				version: 1,
				session_id: SESSION_ID,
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
				prompt: "",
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

/**
 * The host expects an `AgentRuntime`-shaped agent. This adapter exposes the
 * REAL runtime and only completes the `AgentResult` projection the host reads
 * (every defined runtime field wins). No scheduling, dispatch or admission
 * decision is taken by the adapter.
 */
function makeHostAgent(runtime: AgentRuntime) {
	let running = false
	const run = async (prompt: string) => {
		running = true
		try {
			const result = (await (runtime.run as never as (p: string) => Promise<unknown>)(prompt)) as
				| Record<string, unknown>
				| undefined
			const shell: Record<string, unknown> = {
				finishReason: "completed",
				text: "",
				messages: [],
				toolCalls: [],
				usage: { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0, totalCost: 0 },
				durationMs: 1,
				iterations: 1,
				model: { id: "mock-model", provider: "mock-provider" },
				startedAt: new Date(),
				endedAt: new Date(),
			}
			const defined = Object.fromEntries(Object.entries(result ?? {}).filter(([, value]) => value !== undefined))
			return { ...shell, ...defined }
		} finally {
			running = false
		}
	}
	return {
		run,
		continue: async () => run(""),
		canStartRun: () => !running,
		abort: () => {},
		subscribeEvents: () => () => {},
		subscribeRecoveryStateChange: () => () => {},
		getAgentId: () => "agent-c5c3c1",
		getConversationId: () => "conv-c5c3c1",
		shutdown: async () => {},
		getMessages: () => runtime.snapshot().messages,
	}
}

const agentEvent = (sessionId: string, event: Record<string, unknown>): never =>
	({
		type: "agent_event",
		payload: { sessionId, event },
	}) as never

async function drainContinuationTrigger(): Promise<void> {
	for (let i = 0; i < 20; i += 1) {
		await new Promise((r) => setImmediate(r))
	}
	await new Promise((r) => setTimeout(r, 25))
}

type SetTurnPhaseFn = NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>
type PhaseValue = Parameters<SetTurnPhaseFn>[0]
type PhaseWriter = Parameters<SetTurnPhaseFn>[2]

interface PreCommitObservation {
	outstandingBeforeCommit: readonly string[] | undefined
	deferredCountBeforeCommit: number | undefined
	transcriptHasToolResult: boolean | undefined
}

interface ComposedFixture {
	readonly host: LocalRuntimeHost
	readonly manager: CommandJobManager
	readonly notify: BackgroundNotifyCoordinator
	readonly events: SdkSessionEventCoordinator
	readonly model: ScriptedModel
	readonly translatorState: MessageTranslatorState
	readonly tracker: TurnStateTracker
	readonly seam: { hostHook: unknown; runtimeHook: unknown; agentConfig: AgentConfig | undefined }
	readonly observedHandoffs: CommitHandoff[]
	readonly preCommit: PreCommitObservation
	readonly continuationSends: ContinuationSend[]
	readonly incidents: Array<Record<string, unknown>>
	readonly authoritativePublications: Array<Record<string, unknown>>
	readonly completedPhaseWrites: () => number
	readonly completionCommits: () => number
	readonly currentPhase: () => PhaseValue
	readonly currentWriter: () => PhaseWriter | undefined
	armCommandStatus: (jobId: string, toolCallId: string, dispatchIndex: number) => void
	emitSubmitAndExit: () => Promise<void>
	ownedOutstanding: () => string[]
}

describe("ACT-CLINEMM-EAC-TOCA-C5-C3-C1 — composed committed-handoff witness (R01-C)", () => {
	const envSnapshot = {
		HOME: process.env.HOME,
		CLINE_DIR: process.env.CLINE_DIR,
		CLINE_DATA_DIR: process.env.CLINE_DATA_DIR,
	}
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	let workdir = ""
	let isolatedHomeDir = ""
	let fixture: ComposedFixture | undefined

	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		workdir = mkdtempSync(join(tmpdir(), "c5c3c1-composed-"))
		isolatedHomeDir = mkdtempSync(join(tmpdir(), "c5c3c1-home-"))
		process.env.HOME = isolatedHomeDir
		process.env.CLINE_DIR = join(isolatedHomeDir, ".cline")
		delete process.env.CLINE_DATA_DIR
		setHomeDir(isolatedHomeDir)
		setClineDir(process.env.CLINE_DIR)
	})

	afterEach(async () => {
		try {
			await fixture?.host.dispose()
		} catch {
			// disposing an already-disposed host must not mask assertions
		}
		try {
			fixture?.notify.dispose()
		} catch {
			// best effort
		}
		try {
			await fixture?.manager.dispose()
		} catch {
			// best effort
		}
		fixture = undefined
		if (workdir.length > 0) rmSync(workdir, { recursive: true, force: true })
		if (isolatedHomeDir.length > 0) rmSync(isolatedHomeDir, { recursive: true, force: true })
		if (envSnapshot.HOME !== undefined) process.env.HOME = envSnapshot.HOME
		if (envSnapshot.CLINE_DIR !== undefined) process.env.CLINE_DIR = envSnapshot.CLINE_DIR
		if (envSnapshot.CLINE_DATA_DIR !== undefined) process.env.CLINE_DATA_DIR = envSnapshot.CLINE_DATA_DIR
		if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	})

	async function composeFixture(model: ScriptedModel, options?: { autoCommit?: boolean }): Promise<ComposedFixture> {
		const minter = new MessageIdMinter()
		const tracker = new TurnStateTracker(minter)
		const translatorState = new MessageTranslatorState(minter)
		const manager = new CommandJobManager()
		let now = 0
		const notify = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
			discardQueuedWake: ({ jobId }) => ({ kind: "not_found" as const, jobId }),
			now: () => ++now,
			consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		})
		const statusTool = createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: notify,
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			// The PRODUCTION wiring (vscode-runtime-builder.ts): settlement is
			// deferred to the committed tool-result handoff.
			deferCanonicalObservationSettlement: true,
		})

		const seam: ComposedFixture["seam"] = { hostHook: undefined, runtimeHook: undefined, agentConfig: undefined }
		let runtimeRef: AgentRuntime | undefined
		const observedHandoffs: CommitHandoff[] = []
		const preCommit: PreCommitObservation = {
			outstandingBeforeCommit: undefined,
			deferredCountBeforeCommit: undefined,
			transcriptHasToolResult: undefined,
		}

		// The EXACT production host callback closure: it forwards the committed
		// handoff to the settlement authority. The fixture only OBSERVES the
		// authoritative state immediately before the real call (identity
		// observation), then calls the real authority.
		const configuredHook = (handoff: CommitHandoff): void => {
			observedHandoffs.push({ ...handoff })
			preCommit.outstandingBeforeCommit = notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
			preCommit.deferredCountBeforeCommit = notify.diagnosticDeferredCanonicalObservationCount()
			const transcript = runtimeRef?.snapshot().messages ?? []
			preCommit.transcriptHasToolResult = transcript.some((message) =>
				(message.content as readonly { type?: string; toolCallId?: string }[]).some(
					(part) => part.type === "tool-result" && part.toolCallId === handoff.toolCallId,
				),
			)
			if (options?.autoCommit !== false) {
				notify.commitDeferredCanonicalObservations(handoff)
			}
		}

		const host = new LocalRuntimeHost({
			distinctId: "act-c5c3c1-composed",
			sessionService: makeSessionServiceMock() as never,
			runtimeBuilder: {
				build: vi.fn().mockReturnValue({
					tools: [statusTool],
					teamRuntime: undefined,
					teamRestoredFromPersistence: false,
					shutdown: vi.fn().mockResolvedValue(undefined),
				}),
			} as never,
			createAgent: ((agentConfig: AgentConfig) => {
				seam.agentConfig = agentConfig
				seam.hostHook = (agentConfig as unknown as Record<string, unknown>).onToolResultCommitted
				const runtimeConfig = createAgentRuntimeConfig({
					agentConfig,
					agentId: "agent-c5c3c1",
					model,
					tools: ((agentConfig as unknown as { tools?: unknown[] }).tools ?? []) as never,
				})
				seam.runtimeHook = (runtimeConfig as unknown as Record<string, unknown>).onToolResultCommitted
				const runtime = new AgentRuntime(runtimeConfig)
				runtimeRef = runtime
				return makeHostAgent(runtime) as never
			}) as never,
			logger: makeLoggerStub(),
		})

		let completionCommits = 0
		let completedPhaseWrites = 0
		let submitProposalCounter = 0
		let phase: PhaseValue = "idle"
		let phaseWriter: PhaseWriter | undefined
		const continuationSends: ContinuationSend[] = []
		const incidents: Array<Record<string, unknown>> = []
		const authoritativePublications: Array<Record<string, unknown>> = []

		const events = new SdkSessionEventCoordinator({
			messageTranslatorState: translatorState,
			persistIncident: (incident: never) => {
				incidents.push(incident as unknown as Record<string, unknown>)
			},
			sessions: {
				getActiveSession: () => ({
					sessionId: SESSION_ID,
					sdkHost: {
						send: (input: { sessionId: string; prompt: string; delivery: "queue"; jobId?: string }) => {
							continuationSends.push({ ...input })
							return Promise.resolve()
						},
					},
					unsubscribe: vi.fn(),
					startResult: { sessionId: SESSION_ID },
					isRunning: false,
				}),
				setRunning: vi.fn(),
			},
			messages: {
				appendAndEmit: vi.fn(),
				// The authoritative completion publication channel: the real
				// coordinator calls emitHookMessage with the promoted row.
				emitHookMessage: (row: { isAuthoritativelyCompletedResult?: boolean }) => {
					if (row?.isAuthoritativelyCompletedResult === true) {
						authoritativePublications.push(row as unknown as Record<string, unknown>)
					}
				},
			},
			taskHistory: { updateTaskUsage: vi.fn() },
			getTask: () => ({ taskId: TASK_ID }) as never,
			postStateToWebview: vi.fn().mockResolvedValue(undefined),
			setTurnPhase: ((nextPhase, anchorTs, writerId) => {
				if (nextPhase === "completed") {
					completedPhaseWrites += 1
					if (phase !== "completed") completionCommits += 1
				}
				phase = nextPhase
				phaseWriter = writerId
				tracker.setWithWriter(nextPhase, anchorTs, {
					writerId: (writerId ?? "unknown-legacy-writer") as never,
				})
			}) as SetTurnPhaseFn,
			getTurnPhase: () => phase,
			getTurnPhaseWriterId: () => phaseWriter,
			pendingPromptsController: {
				enqueue: () => ({ id: "fake" }),
				getPendingPromptCountRead: () => 0,
				hasPendingPrompts: () => false,
				discardByPredicate: () => true,
			},
			pendingPromptAuthorityAvailable: true,
			getPendingPromptCount: () => ({ available: true as const, count: 0 }),
			getActiveNotifyCount: () => 0,
			hasRunningBackgroundJobForOwner: (sid: string | undefined) =>
				sid === SESSION_ID && manager.hasRunningBackgroundJobForOwner(SESSION_ID),
			getUnconsumedOwnedTerminalResultCount: (sid: string | undefined) =>
				sid === SESSION_ID ? notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID) : 0,
			getUnconsumedOwnedTerminalJobIds: (sid: string | undefined, tid: string | undefined) =>
				sid === SESSION_ID ? notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, tid) : [],
			hasActiveNotify: () => false,
			wasWakeDelivered: () => false,
			wasWakeDispatchRequested: () => false,
			wasWakeDispatchFailed: () => false,
			isWakeAuthoritySettled: () => false,
			// H03 seam: the legacy Elm provider authorizes the completion; the
			// Elm authority itself is qualified separately.
			getElmCompletionAuthorityDecision: legacyHarnessElmProvider(),
			liveTools: () => ["command_status", "submit_and_exit"],
			getLaunchedBackgroundJobIds: () => translatorState.getLaunchedBackgroundJobIds(),
			enqueueCompletionContinuation: (input: {
				sessionId: string
				taskId: string | undefined
				heldJobIds: readonly string[]
			}) => {
				if (input.heldJobIds.length === 0) {
					return Promise.resolve({ kind: "no_held_job_ids" as const })
				}
				continuationSends.push({
					sessionId: input.sessionId,
					taskId: input.taskId,
					prompt: `COALESCED continuation for jobIds=${input.heldJobIds.join(",")}`,
					delivery: "queue",
				})
				return Promise.resolve({ kind: "delivered" as const })
			},
		} as unknown as SdkSessionEventCoordinatorOptions)

		// The REAL production session config, split by the REAL splitter, with
		// the host-configurable committed-result hook declared on it exactly as
		// vscode-session-host declares it.
		const split = splitCoreSessionConfig({
			sessionId: SESSION_ID,
			providerId: "mock-provider",
			modelId: "mock-model",
			cwd: workdir,
			workspaceRoot: workdir,
			systemPrompt: "test",
			mode: "act",
			enableTools: true,
			enableSpawnAgent: false,
			enableAgentTeams: false,
			onToolResultCommitted: configuredHook,
		} as never)
		await host.startSession({
			source: "vscode",
			interactive: true,
			config: split.config,
			...(split.localRuntime ? { localRuntime: split.localRuntime } : {}),
		} as never)

		return {
			host,
			manager,
			notify,
			events,
			model,
			translatorState,
			tracker,
			seam,
			observedHandoffs,
			preCommit,
			continuationSends,
			incidents,
			authoritativePublications,
			completedPhaseWrites: () => completedPhaseWrites,
			completionCommits: () => completionCommits,
			currentPhase: () => phase,
			currentWriter: () => phaseWriter,
			armCommandStatus: (jobId, toolCallId, dispatchIndex) => {
				model.commandStatusToolCall = { dispatchIndex, toolCallId, jobId }
			},
			emitSubmitAndExit: async () => {
				// The REAL submit_and_exit completion proposal: content_start +
				// content_end tool events translated by the coordinator's real
				// translateSessionEvent, followed by the turn-complete `done`.
				const toolCallId = `tc-submit-${++submitProposalCounter}`
				const summary = "Task completed."
				translatorState.setStreamingToolContext("submit_and_exit", { summary })
				await events.handleSessionEvent(
					agentEvent(SESSION_ID, {
						type: "content_start",
						contentType: "tool",
						toolName: "submit_and_exit",
						toolCallId,
						input: { summary },
					}),
				)
				await events.handleSessionEvent(
					agentEvent(SESSION_ID, {
						type: "content_end",
						contentType: "tool",
						toolName: "submit_and_exit",
						toolCallId,
						input: { summary },
					}),
				)
				await events.handleSessionEvent(
					agentEvent(SESSION_ID, { type: "done", reason: "completed", text: summary, iterations: 1 }),
				)
			},
			ownedOutstanding: () => notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID),
		}
	}

	it("C01-C07: same-run composed witness — commit delivers the handoff, discharges J and admits exactly one completion", async () => {
		const model = new ScriptedModel()
		const f = await composeFixture(model)
		fixture = f

		// ---- C01: real owned J transitions to terminal with a retained valid fact
		// Ownership is stamped from the REAL AgentToolContext (the same slot the
		// real run_commands tool supplies); the manager never fabricates one.
		const started = await f.manager.start(
			{
				command: "printf 'c5c3c1-same-run\\n'",
				cwd: workdir,
				waitBudgetMs: 5_000,
				executionDeadlineMs: 10_000,
			},
			{ sessionId: SESSION_ID } as never,
		)
		// The production launch coupling: the message translator records the
		// launched job id for the owning turn (run_commands does this at launch).
		f.translatorState.recordLaunchedBackgroundJob(started.jobId)
		await started.terminalPromise
		const status = await f.manager.status({ jobId: started.jobId, waitMs: 0 })
		expect(status.ok).toBe(true)
		if (!status.ok) throw new Error("fixture requires a readable terminal snapshot")
		expect(status.snapshot.state).toBe("exited")
		expect(status.snapshot.exitCode).toBe(0)
		expect(f.manager.observeTerminalJob(started.jobId)?.ownerSessionId).toBe(SESSION_ID)

		const recorded = f.notify.recordNonNotifyTerminalObservation({
			jobId: started.jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(recorded.kind).toBe("recorded")
		const receipt = recordTerminalReceiptFromLifecycle(f.notify, {
			event: "command_job_terminal_committed",
			jobId: started.jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: status.snapshot.state,
			exitCode: status.snapshot.exitCode,
		})
		expect(receipt.kind).toBe("recorded")
		// Unrelated foreign-owned obligation for conservation assertions.
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: FOREIGN_JOB_ID,
				sessionId: FOREIGN_SESSION_ID,
				taskId: FOREIGN_TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		// ---- C02: valid completion request BEFORE J is consumed is held -------
		await f.emitSubmitAndExit()
		expect(f.completionCommits()).toBe(0)
		expect(f.currentPhase()).not.toBe("completed")
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		// ---- C03: the REAL status tool executes through the REAL runtime ------
		f.armCommandStatus(started.jobId, TOOL_CALL_ID, 0)
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe the finished job" })

		// The per-boundary identity: host AgentConfig -> builder -> runtime config.
		expect(f.seam.agentConfig).toBeDefined()
		expect(f.seam.hostHook).toBeDefined()
		expect(f.seam.runtimeHook).toBe(f.seam.hostHook)

		// One real provider turn with one tool call + one closing dispatch.
		expect(model.requests.length).toBe(2)

		// Pre-commit boundary: the deferred observation was REGISTERED but J is
		// still unconsumed — a valid result alone is not sufficient.
		expect(f.preCommit.deferredCountBeforeCommit).toBe(1)
		expect(f.preCommit.outstandingBeforeCommit).toEqual([started.jobId])

		// ---- C04: the committed tool-message precedes the callback -----------
		expect(f.preCommit.transcriptHasToolResult).toBe(true)
		expect(f.observedHandoffs).toHaveLength(1)
		const handoff = f.observedHandoffs[0]
		if (!handoff) throw new Error("the runtime must deliver the committed handoff")
		expect(handoff.toolCallId).toBe(TOOL_CALL_ID)
		expect(handoff.toolName).toBe("command_status")
		expect(handoff.isError).toBe(false)
		const outputRecords = (
			Array.isArray(handoff.output) ? handoff.output : [handoff.output]
		) as Array<Record<string, unknown>>
		expect(outputRecords[0]?.ok).toBe(true)
		expect(outputRecords[0]?.jobId).toBe(started.jobId)
		expect(outputRecords[0]?.state).toBe(status.snapshot.state)

		// ---- C05: real settlement consumes exactly J; foreign conserved ------
		expect(f.ownedOutstanding()).toEqual([])
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])

		// ---- C06: a valid final completion is now admitted exactly once ------
		await f.emitSubmitAndExit()
		expect(f.completionCommits()).toBe(1)
		expect(f.completedPhaseWrites()).toBe(1)
		expect(f.authoritativePublications).toHaveLength(1)
		expect(f.currentPhase()).toBe("completed")

		// ---- C07: late duplicate turn-complete + repeated re-evaluation --------
		// The SAME publication identity: the completion attempt is NOT re-armed.
		// A late/duplicate `done` and a repeated barrier re-evaluation must not
		// publish a second logical completion, and no runtime relaunch occurs.
		await f.events.handleSessionEvent(
			agentEvent(SESSION_ID, { type: "done", reason: "completed", text: "Task completed.", iterations: 1 }),
		)
		await f.events.reevaluateDeferredCompletionBarrier()
		await drainContinuationTrigger()
		expect(f.completionCommits()).toBe(1)
		// The logical completion publication is singular: the authoritative
		// completion row is promoted ONCE (the commit consumed the promotion
		// target, so a late duplicate cannot publish a second one).
		expect(f.authoritativePublications).toHaveLength(1)
		expect(f.currentPhase()).toBe("completed")
		expect(model.requests.length).toBe(2)
		expect(f.manager.hasRunningBackgroundJobForOwner(SESSION_ID)).toBe(false)
		// the unrelated foreign obligation is still outstanding (never discharged)
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])
	})

	it("incident-shaped continuation: hold -> delivered continuation -> status commit -> settlement -> one completion", async () => {
		const model = new ScriptedModel()
		const f = await composeFixture(model)
		fixture = f

		// C01: the real owned terminal job.
		const started = await f.manager.start(
			{
				command: "printf 'c5c3c1-continuation\\n'",
				cwd: workdir,
				waitBudgetMs: 5_000,
				executionDeadlineMs: 10_000,
			},
			{ sessionId: SESSION_ID } as never,
		)
		f.translatorState.recordLaunchedBackgroundJob(started.jobId)
		await started.terminalPromise
		const status = await f.manager.status({ jobId: started.jobId, waitMs: 0 })
		if (!status.ok) throw new Error("fixture requires a readable terminal snapshot")
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: started.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(
			recordTerminalReceiptFromLifecycle(f.notify, {
				event: "command_job_terminal_committed",
				jobId: started.jobId,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: status.snapshot.state,
				exitCode: status.snapshot.exitCode,
			}).kind,
		).toBe("recorded")
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		// C02: the completion request is held — J is the blocking predicate.
		await f.emitSubmitAndExit()
		expect(f.completionCommits()).toBe(0)
		expect(f.currentPhase()).not.toBe("completed")
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		// Delivered continuation: the terminal-idle re-evaluation asks the host
		// to deliver a continuation referencing the held job.
		await f.events.reevaluateDeferredCompletionBarrier()
		await drainContinuationTrigger()
		const delivered = f.continuationSends.filter((send) => send.delivery === "queue")
		expect(delivered.length).toBe(1)
		expect(delivered[0]?.prompt).toContain(started.jobId)
		expect(f.completionCommits()).toBe(0)

		// The model receives the continuation and calls the REAL command_status
		// through the REAL runtime: the tool result is committed and the host
		// callback settles J through the REAL coordinator.
		f.armCommandStatus(started.jobId, "call-c5c3c1-continuation", 0)
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: delivered[0]?.prompt ?? "" })
		expect(f.observedHandoffs).toHaveLength(1)
		expect(f.observedHandoffs[0]?.toolName).toBe("command_status")
		expect(f.observedHandoffs[0]?.toolCallId).toBe("call-c5c3c1-continuation")
		expect(f.ownedOutstanding()).toEqual([])

		// The barrier re-evaluates and publishes the completion exactly once.
		await f.events.reevaluateDeferredCompletionBarrier()
		await drainContinuationTrigger()
		expect(f.completionCommits()).toBe(1)
		expect(f.currentPhase()).toBe("completed")

		// Repeated re-evaluation does not publish a second completion.
		await f.events.reevaluateDeferredCompletionBarrier()
		await drainContinuationTrigger()
		expect(f.completionCommits()).toBe(1)
	})

	it("C08-C12: negative handoff authentication — wrong tool/error/foreign payload cannot discharge J; a re-observed valid commit settles J exactly once", async () => {
		const model = new ScriptedModel()
		const f = await composeFixture(model, { autoCommit: false })
		fixture = f

		// Real owned terminal J + retained obligation; unrelated foreign K.
		const started = await f.manager.start(
			{
				command: "printf 'c5c3c1-negative\\n'",
				cwd: workdir,
				waitBudgetMs: 5_000,
				executionDeadlineMs: 10_000,
			},
			{ sessionId: SESSION_ID } as never,
		)
		f.translatorState.recordLaunchedBackgroundJob(started.jobId)
		await started.terminalPromise
		const status = await f.manager.status({ jobId: started.jobId, waitMs: 0 })
		if (!status.ok) throw new Error("fixture requires a readable terminal snapshot")
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: started.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(
			recordTerminalReceiptFromLifecycle(f.notify, {
				event: "command_job_terminal_committed",
				jobId: started.jobId,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: status.snapshot.state,
				exitCode: status.snapshot.exitCode,
			}).kind,
		).toBe("recorded")
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: FOREIGN_JOB_ID,
				sessionId: FOREIGN_SESSION_ID,
				taskId: FOREIGN_TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		const commit = (handoff: CommitHandoff): number => f.notify.commitDeferredCanonicalObservations(handoff)

		// C08: wrong toolName is rejected by the REAL authority; J is not discharged.
		f.armCommandStatus(started.jobId, "call-c5c3c1-neg-1", 0)
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe 1" })
		expect(f.observedHandoffs).toHaveLength(1)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		expect(commit({ ...f.observedHandoffs[0]!, toolName: "run_commands" })).toBe(0)
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		// C09: isError payload is rejected; J is not discharged.
		f.armCommandStatus(started.jobId, "call-c5c3c1-neg-2", 2)
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe 2" })
		expect(f.observedHandoffs).toHaveLength(2)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		expect(commit({ ...f.observedHandoffs[1]!, isError: true })).toBe(0)
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		// C10: a payload carrying a FOREIGN/other job identity is rejected.
		f.armCommandStatus(started.jobId, "call-c5c3c1-neg-3", 4)
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe 3" })
		expect(f.observedHandoffs).toHaveLength(3)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		const h3 = f.observedHandoffs[2]!
		const records3 = (Array.isArray(h3.output) ? h3.output : [h3.output]) as Array<Record<string, unknown>>
		expect(commit({ ...h3, output: [{ ...records3[0], jobId: FOREIGN_JOB_ID }] })).toBe(0)
		expect(f.ownedOutstanding()).toEqual([started.jobId])
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])

		// C11: re-observation registers, and the valid committed payload settles J ONCE.
		f.armCommandStatus(started.jobId, "call-c5c3c1-neg-4", 6)
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe 4" })
		expect(f.observedHandoffs).toHaveLength(4)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		const valid = f.observedHandoffs[3]!
		expect(valid.toolName).toBe("command_status")
		expect(valid.isError).toBe(false)
		expect(commit(valid)).toBe(1)
		expect(f.ownedOutstanding()).toEqual([])
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)

		// C12: a duplicate commit of the same identity cannot discharge twice.
		expect(commit(valid)).toBe(0)
		expect(f.ownedOutstanding()).toEqual([])
		// The unrelated foreign obligation is conserved (never discharged by this owner).
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])
	})

	/**
	 * L04 / R01 — SUCCESSOR-RUN FENCING AND PROGRESS (production correspondence).
	 *
	 * Model rows established (tools/formal-verification/verification/
	 * vtk_toca.committed-handoff-settlement.dfy):
	 *   L04_SuccessorRunChangeConserves / L04_StalePredecessorCannotDischarge /
	 *   L04_StalePredecessorCommitDoesNotDischarge / L04_RegistrationNeverDischarges /
	 *   L04_RequestIsNotProgress — a run handover within the SAME stable owner
	 *   conserves the owed obligation J; a stale predecessor commitment settles
	 *   nothing; neither registration nor a completion request is progress.
	 *   R01_SuccessorSettlesStalePredecessorRejected — the authorized successor
	 *   settles J while the stale predecessor is rejected, and exactly ONE
	 *   authoritative completion is published.
	 *
	 * DECLARED MODEL -> PRODUCTION MAPPING (REAL_PRODUCTION_SEAM):
	 *   owner        -> the stable owner triple (SESSION_ID, TASK_ID) the
	 *                   coordinator resolves; UNCHANGED across the handover.
	 *   inv/Deferred -> the runtime invocation identity the deferred canonical
	 *                   observation is keyed by (recordDeferredCanonicalObservation),
	 *                   carried by the committed handoff's `toolCallId`.
	 *   run authority-> the invoking runtime run. The PREDECESSOR run's uncommitted
	 *                   deferred registration loses commit authority at the run
	 *                   boundary through the production owner-scoped supersession
	 *                   authority (`discardDeferredCanonicalObservationsForOwner`,
	 *                   the same call the production abort/supersession lifecycle
	 *                   makes); the SUCCESSOR run observes J under its OWN
	 *                   invocation identity.
	 *   tool/job/terminal/isError -> the runtime's committed tool-result handoff.
	 *   owed/settled -> the coordinator's owner-scoped unconsumed terminal
	 *                   obligation projection.
	 *   publications -> the SdkSessionEventCoordinator's authoritative completion
	 *                   publication (`isAuthoritativelyCompletedResult`).
	 *
	 * HONEST MAPPING LIMIT: the model CONSERVES the predecessor's pending record
	 * across the run change and rejects the stale handoff on its `run` field;
	 * production carries no `run` field on the committed handoff (its identity is
	 * the invocation identity), so the SAME observable invariants are produced by
	 * the supersession release: the owed obligation is conserved, the stale
	 * predecessor handoff — a perfectly authentic payload — settles NOTHING, the
	 * authorized successor settles J exactly once, and exactly one authoritative
	 * completion is published.
	 */
	it("L04/R01: authorized successor run settles the predecessor-owned terminal job J while a stale predecessor commitment cannot, and exactly one authoritative completion is published", async () => {
		const model = new ScriptedModel()
		// autoCommit OFF: each commitment is delivered through the REAL settlement
		// authority explicitly, so the stale/authorized contrast is controlled.
		const f = await composeFixture(model, { autoCommit: false })
		fixture = f

		const PREDECESSOR_CALL_ID = "call-c5c3c1-predecessor-run"
		const SUCCESSOR_CALL_ID = "call-c5c3c1-successor-run"

		// ---- R01-a: the real owned terminal job J + its retained obligation ----
		const started = await f.manager.start(
			{
				command: "printf 'c5c3c1-successor\\\\n'",
				cwd: workdir,
				waitBudgetMs: 5_000,
				executionDeadlineMs: 10_000,
			},
			{ sessionId: SESSION_ID } as never,
		)
		f.translatorState.recordLaunchedBackgroundJob(started.jobId)
		await started.terminalPromise
		const status = await f.manager.status({ jobId: started.jobId, waitMs: 0 })
		expect(status.ok).toBe(true)
		if (!status.ok) throw new Error("fixture requires a readable terminal snapshot")
		expect(status.snapshot.state).toBe("exited")
		expect(status.snapshot.exitCode).toBe(0)
		expect(f.manager.observeTerminalJob(started.jobId)?.ownerSessionId).toBe(SESSION_ID)
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: started.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(
			recordTerminalReceiptFromLifecycle(f.notify, {
				event: "command_job_terminal_committed",
				jobId: started.jobId,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: status.snapshot.state,
				exitCode: status.snapshot.exitCode,
			}).kind,
		).toBe("recorded")
		// Unrelated foreign obligation for conservation assertions.
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: FOREIGN_JOB_ID,
				sessionId: FOREIGN_SESSION_ID,
				taskId: FOREIGN_TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		// ---- L04: a completion REQUEST is not progress ------------------------
		await f.emitSubmitAndExit()
		expect(f.completionCommits()).toBe(0)
		expect(f.currentPhase()).not.toBe("completed")
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		// ---- R01-b: the PREDECESSOR run observes J through the REAL tool ------
		f.armCommandStatus(started.jobId, PREDECESSOR_CALL_ID, 0)
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "predecessor run observes the predecessor-owned job" })
		expect(f.observedHandoffs).toHaveLength(1)
		const predecessorHandoff = f.observedHandoffs[0]
		if (!predecessorHandoff) throw new Error("the predecessor run must deliver its committed handoff")
		expect(predecessorHandoff.toolCallId).toBe(PREDECESSOR_CALL_ID)
		expect(predecessorHandoff.toolName).toBe("command_status")
		expect(predecessorHandoff.isError).toBe(false)
		const predecessorOutput = (
			Array.isArray(predecessorHandoff.output) ? predecessorHandoff.output : [predecessorHandoff.output]
		) as Array<Record<string, unknown>>
		expect(predecessorOutput[0]?.ok).toBe(true)
		expect(predecessorOutput[0]?.jobId).toBe(started.jobId)
		expect(predecessorOutput[0]?.state).toBe(status.snapshot.state)
		// Registration NEVER discharges (L04_RegistrationNeverDischarges).
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		expect(f.ownedOutstanding()).toEqual([started.jobId])
		expect(f.completionCommits()).toBe(0)

		// ---- R01-c: the run boundary supersedes the predecessor run -----------
		// The successor run belongs to the SAME stable owner (SESSION_ID, TASK_ID).
		// The production supersession authority releases the predecessor's
		// uncommitted deferred registration WITHOUT settlement; the owed
		// obligation J is CONSERVED (fail-safe direction).
		const released = f.notify.discardDeferredCanonicalObservationsForOwner({ sessionId: SESSION_ID })
		expect(released).toBe(1)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		const commit = (handoff: CommitHandoff): number => f.notify.commitDeferredCanonicalObservations(handoff)

		// ---- R01-d: the STALE PREDECESSOR commitment cannot settle J ----------
		// The predecessor handoff is the runtime's OWN authentic result (declared
		// tool, no error, ok/jobId/state payload) — only its superseded authority
		// is gone, and that alone refuses settlement.
		expect(commit(predecessorHandoff)).toBe(0)
		expect(f.ownedOutstanding()).toEqual([started.jobId])
		expect(f.completionCommits()).toBe(0)
		expect(f.currentPhase()).not.toBe("completed")

		// ---- R01-e: the AUTHORIZED SUCCESSOR run observes J -------------------
		f.armCommandStatus(started.jobId, SUCCESSOR_CALL_ID, 2)
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "successor run observes the predecessor-owned job" })
		// Two provider runs: predecessor (2 dispatches) + successor (2 dispatches).
		expect(model.requests.length).toBe(4)
		expect(f.observedHandoffs).toHaveLength(2)
		const successorHandoff = f.observedHandoffs[1]
		if (!successorHandoff) throw new Error("the successor run must deliver its committed handoff")
		expect(successorHandoff.toolCallId).toBe(SUCCESSOR_CALL_ID)
		expect(successorHandoff.toolName).toBe("command_status")
		expect(successorHandoff.isError).toBe(false)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		// ---- R01-f: the successor committed handoff settles J EXACTLY ONCE ----
		expect(commit(successorHandoff)).toBe(1)
		expect(f.ownedOutstanding()).toEqual([])
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		// A duplicate successor commitment cannot discharge twice.
		expect(commit(successorHandoff)).toBe(0)
		// The stale predecessor commitment STILL cannot settle anything.
		expect(commit(predecessorHandoff)).toBe(0)
		expect(f.ownedOutstanding()).toEqual([])
		// The unrelated foreign obligation is conserved (never discharged).
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])

		// ---- L07/Q03: exactly ONE authoritative completion is published -------
		await f.emitSubmitAndExit()
		expect(f.completionCommits()).toBe(1)
		expect(f.completedPhaseWrites()).toBe(1)
		expect(f.authoritativePublications).toHaveLength(1)
		expect(f.currentPhase()).toBe("completed")

		// ---- late duplicate + repeated re-evaluation: no second publication ----
		await f.events.handleSessionEvent(
			agentEvent(SESSION_ID, { type: "done", reason: "completed", text: "Task completed.", iterations: 1 }),
		)
		await f.events.reevaluateDeferredCompletionBarrier()
		await drainContinuationTrigger()
		expect(f.completionCommits()).toBe(1)
		expect(f.authoritativePublications).toHaveLength(1)
		expect(f.currentPhase()).toBe("completed")
		expect(model.requests.length).toBe(4)
		expect(f.manager.hasRunningBackgroundJobForOwner(SESSION_ID)).toBe(false)
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])
	})

	/**
	 * L02 / R04 — BOUNDED DEFERRED-INVOCATION CAPACITY, EVICTION AND
	 * RE-OBSERVATION (production correspondence).
	 *
	 * Model rows established (tools/formal-verification/verification/
	 * vtk_toca.committed-handoff-settlement.dfy):
	 *   L02_EvictNeverDischarges / L02_EvictConservesObligation — bounded
	 *   eviction of a pending invocation settles NOTHING and conserves the owed
	 *   obligation; L02_RegisterAtCapacityEvictsOldest — at/above the real
	 *   capacity a NEW distinct invocation evicts EXACTLY the OLDEST one and
	 *   keeps the retained invocation set bounded; R04_CapacityEvictsOldestAnd-
	 *   ReobservationSettles — the evicted identity can no longer authenticate a
	 *   commitment, while a LATER valid re-observation of the evicted job under
	 *   a new invocation settles it.
	 *
	 * DECLARED MODEL -> PRODUCTION MAPPING (REAL_PRODUCTION_SEAM):
	 *   MAX_DEFERRED_INVOCATIONS -> `MAX_DEFERRED_CANONICAL_INVOCATIONS` (12),
	 *                    the real bound `recordDeferredCanonicalObservation`
	 *                    enforces.
	 *   RegisterStep    -> one REAL `command_status` tool call executed by the
	 *                    REAL runtime; the REAL tool records the deferred
	 *                    canonical observation
	 *                    (`deferCanonicalObservationSettlement`) and the REAL
	 *                    coordinator registers it under the runtime's own
	 *                    invocation identity (`toolCallId`).
	 *   inv / Deferred  -> the invocation identity the registration is keyed by
	 *                    and the observation record the tool produced.
	 *   EvictOldestStep -> the coordinator's OWN bounded-eviction branch inside
	 *                    `recordDeferredCanonicalObservation` (no test-side
	 *                    eviction, no clock manipulation, no direct map access).
	 *   owed / settled  -> `unconsumedOwnedTerminalJobIdsForOwner` (owner-scoped
	 *                    unconsumed terminal obligation projection) and
	 *                    `commitDeferredCanonicalObservations` return value.
	 *   publications    -> the real SdkSessionEventCoordinator authoritative
	 *                    completion publication (`isAuthoritativelyCompletedResult`).
	 *
	 * SUBSTITUTED LIFECYCLE / SCHEDULING BOUNDARY (disclosed): the provider
	 * transport is the incumbent scripted `AgentModel`; each DISTINCT invocation
	 * is produced by ONE separate real `LocalRuntimeHost.runTurn` over the REAL
	 * `command_status` tool, and commitment is delivered EXPLICITLY through the
	 * real `commitDeferredCanonicalObservations` authority (`autoCommit: false`,
	 * the same controlled delivery the incumbent L04/R01 witness uses) instead
	 * of being triggered from inside the turn callback. No settlement,
	 * admission, eviction or publication decision is stubbed or reimplemented.
	 */
	it("L02/R04: bounded deferred-invocation eviction releases exactly the oldest registration without consuming J, and a real re-observation under a new invocation settles J exactly once", async () => {
		const model = new ScriptedModel()
		// autoCommit OFF: each commitment is delivered through the REAL
		// settlement authority explicitly, so eviction/staleness are controlled.
		const f = await composeFixture(model, { autoCommit: false })
		fixture = f

		const INVOCATION_A = "call-c5c3c1-capacity-a"
		const INVOCATION_B = "call-c5c3c1-capacity-b"
		const EVICTING_INVOCATION = "call-c5c3c1-capacity-filler-12"
		// The capacity under test is the REAL production bound (12).
		expect(MAX_DEFERRED_CANONICAL_INVOCATIONS).toBe(12)
		expect(MAX_DEFERRED_CANONICAL_INVOCATIONS).toBe(12)

		// ---- 1: the real owned terminal job J + its retained obligation -----
		const started = await f.manager.start(
			{
				command: "printf 'c5c3c1-capacity\\\\n'",
				cwd: workdir,
				waitBudgetMs: 5_000,
				executionDeadlineMs: 10_000,
			},
			{ sessionId: SESSION_ID } as never,
		)
		f.translatorState.recordLaunchedBackgroundJob(started.jobId)
		await started.terminalPromise
		const status = await f.manager.status({ jobId: started.jobId, waitMs: 0 })
		expect(status.ok).toBe(true)
		if (!status.ok) throw new Error("fixture requires a readable terminal snapshot")
		expect(status.snapshot.state).toBe("exited")
		expect(status.snapshot.exitCode).toBe(0)
		expect(f.manager.observeTerminalJob(started.jobId)?.ownerSessionId).toBe(SESSION_ID)
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: started.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(
			recordTerminalReceiptFromLifecycle(f.notify, {
				event: "command_job_terminal_committed",
				jobId: started.jobId,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: status.snapshot.state,
				exitCode: status.snapshot.exitCode,
			}).kind,
		).toBe("recorded")
		// Unrelated foreign obligation for conservation assertions.
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: FOREIGN_JOB_ID,
				sessionId: FOREIGN_SESSION_ID,
				taskId: FOREIGN_TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		// A completion request while J is owed is HELD (request is not progress).
		await f.emitSubmitAndExit()
		expect(f.completionCommits()).toBe(0)
		expect(f.currentPhase()).not.toBe("completed")
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		const commit = (handoff: CommitHandoff): number => f.notify.commitDeferredCanonicalObservations(handoff)

		/**
		 * One REAL registration: a distinct `command_status` invocation executed
		 * by the REAL runtime against the REAL manager, producing the runtime's
		 * own committed handoff (proved authentic here) and the REAL tool's
		 * deferred canonical observation registered under that invocation id.
		 */
		const observeThroughRealTool = async (toolCallId: string): Promise<CommitHandoff> => {
			const before = f.observedHandoffs.length
			f.armCommandStatus(started.jobId, toolCallId, model.requests.length)
			await f.host.runTurn({ sessionId: SESSION_ID, prompt: `observe J under ${toolCallId}` })
			expect(f.observedHandoffs).toHaveLength(before + 1)
			const handoff = f.observedHandoffs[before]
			if (!handoff) throw new Error(`invocation ${toolCallId} must deliver its committed handoff`)
			expect(handoff.toolCallId).toBe(toolCallId)
			expect(handoff.toolName).toBe("command_status")
			expect(handoff.isError).toBe(false)
			const records = (Array.isArray(handoff.output) ? handoff.output : [handoff.output]) as Array<
				Record<string, unknown>
			>
			expect(records[0]?.ok).toBe(true)
			expect(records[0]?.jobId).toBe(started.jobId)
			expect(records[0]?.state).toBe(status.snapshot.state)
			return handoff
		}

		// ---- 2: invocation A — authentic deferred canonical observation -----
		const handoffA = await observeThroughRealTool(INVOCATION_A)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		// Registration alone NEVER consumes J (L04/L02 conservation).
		expect(f.ownedOutstanding()).toEqual([started.jobId])
		expect(f.completionCommits()).toBe(0)

		// ---- 3: distinct valid registrations REACH the actual capacity ------
		const fillerHandoffs: CommitHandoff[] = []
		for (let i = 1; i < MAX_DEFERRED_CANONICAL_INVOCATIONS; i += 1) {
			const id = `call-c5c3c1-capacity-filler-${String(i).padStart(2, "0")}`
			fillerHandoffs.push(await observeThroughRealTool(id))
			// Cardinality grows by exactly one per distinct invocation.
			expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(i + 1)
		}
		expect(fillerHandoffs).toHaveLength(MAX_DEFERRED_CANONICAL_INVOCATIONS - 1)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(MAX_DEFERRED_CANONICAL_INVOCATIONS)
		expect(f.ownedOutstanding()).toEqual([started.jobId])
		expect(f.completionCommits()).toBe(0)

		// ---- 4/5: EXCEED capacity — bounded eviction releases EXACTLY A -----
		// A is the OLDEST owned invocation; registering the 13th distinct
		// invocation must release it and hold the retained set at the capacity.
		const evictingHandoff = await observeThroughRealTool(EVICTING_INVOCATION)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(MAX_DEFERRED_CANONICAL_INVOCATIONS)
		// Eviction never discharges (L02_EvictNeverDischarges): J is conserved.
		expect(f.ownedOutstanding()).toEqual([started.jobId])
		expect(f.completionCommits()).toBe(0)
		expect(f.currentPhase()).not.toBe("completed")
		// The AUTHENTIC evicted commitment cannot settle J
		// (L02_EvictConservesObligation): A's registration is gone.
		expect(commit(handoffA)).toBe(0)
		expect(f.ownedOutstanding()).toEqual([started.jobId])
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(MAX_DEFERRED_CANONICAL_INVOCATIONS)

		// ---- 6: J is RE-OBSERVED through the real tool under invocation B ---
		const handoffB = await observeThroughRealTool(INVOCATION_B)
		// B entered AT capacity: the oldest RETAINED invocation (filler-01) is
		// released, so the retained set stays bounded at exactly the capacity.
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(MAX_DEFERRED_CANONICAL_INVOCATIONS)
		// ---- 7: registration alone does not consume J -----------------------
		expect(f.ownedOutstanding()).toEqual([started.jobId])
		expect(f.completionCommits()).toBe(0)
		expect(f.currentPhase()).not.toBe("completed")

		// ---- 8: B's authentic committed handoff settles J EXACTLY ONCE -----
		expect(commit(handoffB)).toBe(1)
		expect(f.ownedOutstanding()).toEqual([])
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(MAX_DEFERRED_CANONICAL_INVOCATIONS - 1)

		// ---- 9: duplicate B and late A commitments settle NOTHING -----------
		expect(commit(handoffB)).toBe(0)
		expect(commit(handoffA)).toBe(0)
		expect(f.ownedOutstanding()).toEqual([])
		// ---- 10: unrelated obligations remain conserved ---------------------
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])

		// ---- 11: exactly ONE authoritative completion is published ----------
		await f.emitSubmitAndExit()
		expect(f.completionCommits()).toBe(1)
		expect(f.completedPhaseWrites()).toBe(1)
		expect(f.authoritativePublications).toHaveLength(1)
		expect(f.currentPhase()).toBe("completed")
		// A late duplicate `done` + a repeated barrier re-evaluation publish
		// nothing more: the publication cardinality stays exactly one.
		await f.events.handleSessionEvent(
			agentEvent(SESSION_ID, { type: "done", reason: "completed", text: "Task completed.", iterations: 1 }),
		)
		await f.events.reevaluateDeferredCompletionBarrier()
		await drainContinuationTrigger()
		expect(f.completionCommits()).toBe(1)
		expect(f.authoritativePublications).toHaveLength(1)
		expect(f.currentPhase()).toBe("completed")

		// ---- EXACT evicted / retained identity -------------------------------
		// J is consumed, so an authenticated commitment can no longer settle it
		// but STILL reports 1 iff its invocation is registered. This discriminates
		// membership exactly: A (evicted at the capacity boundary) and filler-01
		// (evicted by B's registration) report 0; the eleven retained
		// registrations report 1; then the retained set is empty.
		expect(commit(fillerHandoffs[0]!)).toBe(0)
		for (const retained of fillerHandoffs.slice(1)) {
			expect(commit(retained)).toBe(1)
		}
		expect(commit(evictingHandoff)).toBe(1)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		expect(commit(handoffA)).toBe(0)
		expect(commit(handoffB)).toBe(0)

		// The obligation set and the unrelated foreign obligation are untouched.
		expect(f.ownedOutstanding()).toEqual([])
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])
		expect(f.completionCommits()).toBe(1)
		expect(f.authoritativePublications).toHaveLength(1)
		// 14 distinct invocations (A + the 12 fillers that exceed the capacity +
		// B), each one real provider turn (tool call + closing dispatch): no
		// extra provider work was substituted.
		expect(model.requests.length).toBe(28)
		expect(f.manager.hasRunningBackgroundJobForOwner(SESSION_ID)).toBe(false)
	})
})

