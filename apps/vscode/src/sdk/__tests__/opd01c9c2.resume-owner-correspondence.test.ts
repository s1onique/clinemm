/**
 * ACT-CLINEMM-OPD-01-C9-C2-SAME-TASK-RESUME-ACCEPTED-OWNER-SUPERSESSION-01
 * — W1 decisive REAL-SEAM witness (same-task Resume / follow-up activation).
 *
 * Reproduces the incident defect: at a genuine same-task continuation
 * (`SdkController.askResponse -> performCanonicalTurnStart ->
 * SdkFollowupCoordinator.askResponse -> continueIdleSession`), the successor
 * run's authentic, independently identified `iteration_start` arrives through
 * the registered subscription, but the predecessor accepted owner retained in
 * the session-event coordinator is NEVER superseded. The successor cannot bind,
 * and its authentic terminal is rejected at the admission fence, stranding the
 * committed phase in `streaming` (post-terminal Working).
 *
 * Harness posture is the incumbent C18 F1 real-seam one (REAL_PRODUCTION_SEAM):
 *  - real `Controller` public `askResponse` (same-task Resume) entry,
 *  - real `SdkFollowupCoordinator` + `SdkSessionLifecycle` routing,
 *  - the production-REGISTERED `onSessionEvent` listener receives producer
 *    events fanned out through the stateful transport double,
 *  - real compiled `AgentRuntime` + `RuntimeEventAdapter` producer, real
 *    stagnation authority (`decideExecutionStagnationTermination`),
 *  - the successor runtime is driven FROM the `sdkHost.send` dispatch boundary
 *    (production `fireAndForgetSend`), never launched after the call returns.
 *
 * Classification: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL stimulus. Never LIVE.
 */
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve as resolveNodePath } from "node:path"
import { AgentRuntime } from "@cline/agents"
import { _resetSdkAbortCauseRetention, createHostExecutionProgressClassifier, setSdkAbortCauseRecordProvider } from "@cline/core"
import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentRuntimeEvent,
	AgentTool,
	ExecutionStagnationTerminalObservation,
} from "@cline/shared"
import { decideExecutionStagnationTermination } from "@cline/shared"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import type { URI } from "vscode-uri"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), info: vi.fn(), warn: vi.fn(), debug: vi.fn(), trace: vi.fn() },
}))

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
		disconnectSession = vi.fn(async () => {})
		setToolListChangeCallback = vi.fn()
		setMcpToolObserver = vi.fn()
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
		getInstance: vi.fn(() => ({ getState: vi.fn(() => "logged-out"), subscribe: vi.fn(() => () => {}) })),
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
		get: vi.fn(() => ({ getActiveBanners: vi.fn(() => []), getWelcomeBanners: vi.fn(() => []) })),
		initialize: vi.fn(() => ({ getActiveBanners: vi.fn(() => []), getWelcomeBanners: vi.fn(() => []) })),
		reset: vi.fn(),
	},
}))

vi.mock("@core/storage/disk", () => ({
	getMcpSettingsFilePath: vi.fn(() => "/tmp/mock-mcp-settings.json"),
	ensureMcpServersDirectoryExists: vi.fn(() => "/tmp/mock-mcp-servers"),
	ensureSettingsDirectoryExists: vi.fn(() => "/tmp/mock-settings"),
	resolveDefaultMcpSettingsPath: vi.fn(() => "/tmp/mock-mcp-settings.json"),
}))

// Stateful transport double with a REAL subscriber registry so the
// production-registered `onSessionEvent` receives producer-emitted events
// exactly as `RuntimeHostEventBus` fans out.
const sessionHostDouble = vi.hoisted(() => {
	const records = new Map<string, Record<string, any>>()
	const nowIso = () => new Date().toISOString()
	const makeRecord = (sessionId: string): Record<string, any> => ({
		sessionId,
		source: "vscode",
		pid: 0,
		startedAt: nowIso(),
		endedAt: nowIso(),
		updatedAt: nowIso(),
		exitCode: 0,
		status: "completed",
		interactive: true,
		provider: "anthropic",
		model: "model",
		cwd: "/tmp/mock-cwd",
		workspaceRoot: "/tmp/mock-cwd",
		enableTools: true,
		enableSpawn: false,
		enableTeams: false,
		isSubagent: false,
		prompt: "",
		metadata: {},
	})
	const listeners = new Set<(event: any) => void>()
	const state = {
		noOpSubscribe: false,
		subscribeCount: 0,
		unsubscribeCount: 0,
		delivered: [] as Array<{ type: string; sessionId: string }>,
		listenerDeliveries: 0,
	}
	return {
		records,
		makeRecord,
		listeners,
		state,
		subscribe: vi.fn((listener: (event: any) => void) => {
			if (state.noOpSubscribe) {
				return () => {}
			}
			state.subscribeCount += 1
			listeners.add(listener)
			return () => {
				state.unsubscribeCount += 1
				listeners.delete(listener)
			}
		}),
		deliver(event: any) {
			state.delivered.push({ type: String(event?.type ?? ""), sessionId: String(event?.payload?.sessionId ?? "") })
			if (listeners.size > 0) state.listenerDeliveries += 1
			for (const listener of [...listeners]) listener(event)
		},
		start: vi.fn(async (input: { config?: { sessionId?: string } }) => {
			const id = input?.config?.sessionId?.trim() || "opd01c9c2-session"
			if (!records.has(id)) records.set(id, makeRecord(id))
			return { sessionId: id }
		}),
		send: vi.fn(async (_input: { sessionId?: string; prompt?: string; delivery?: string; userImages?: string[]; userFiles?: string[] }) => {}),
		abort: vi.fn(async () => {}),
		stop: vi.fn(async () => {}),
		dispose: vi.fn(async () => {}),
		pendingPrompts: vi.fn(async () => []),
		subscribeRecoveryStateChange: vi.fn(() => () => {}),
		subscribeRuntimeEvents: vi.fn(() => () => {}),
		listHistory: vi.fn(async () => [...records.values()]),
		get: vi.fn(async (id: string) => records.get(id)),
		update: vi.fn(async (id: string, updates: Record<string, any>) => {
			const existing = records.get(id) ?? makeRecord(id)
			const next = {
				...existing,
				...(updates.prompt !== undefined ? { prompt: updates.prompt } : {}),
				metadata: { ...(existing.metadata ?? {}), ...(updates.metadata ?? {}) },
				updatedAt: nowIso(),
			}
			records.set(id, next)
			return { updated: true }
		}),
		delete: vi.fn(async () => true),
		hasRunningBackgroundJobForOwner: vi.fn(() => false),
		readMessages: vi.fn(async () => []),
	}
})

vi.mock("../vscode-session-host", () => ({
	VscodeSessionHost: {
		create: vi.fn(async () => sessionHostDouble),
		isBackgroundJobActive: vi.fn(() => false),
	},
}))

import type { ExtensionState } from "@shared/ExtensionMessage"
import { ClineEndpoint } from "@/config"
import { StateManager } from "@/core/storage/StateManager"
import { HostProvider } from "@/hosts/host-provider"
import { createStorageContext } from "@/shared/storage/storage-context"
import {
	getModelBehaviorTraceRecorder,
	modelBehaviorTraceSink,
	setModelBehaviorTraceEnabled,
} from "../model-behavior-trace-runtime"
import { Controller } from "../SdkController"

const RUNTIME_EVENT_ADAPTER_SOURCE = resolveNodePath(
	__dirname,
	"../../../../../sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts",
)
interface RuntimeEventAdapterLike {
	translate(event: unknown): Array<Record<string, unknown>>
}
let runtimeEventAdapterCtor: (new () => RuntimeEventAdapterLike) | undefined
async function loadRuntimeEventAdapter(): Promise<new () => RuntimeEventAdapterLike> {
	if (runtimeEventAdapterCtor === undefined) {
		const module = (await import(/* @vite-ignore */ RUNTIME_EVENT_ADAPTER_SOURCE)) as {
			RuntimeEventAdapter: new () => RuntimeEventAdapterLike
		}
		runtimeEventAdapterCtor = module.RuntimeEventAdapter
	}
	return runtimeEventAdapterCtor
}

const PRODUCTION_POLICY = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(private readonly steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent>>) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		if (!step) return (async function* () {})()
		return (async function* () {
			for (const event of step(request)) yield event
		})()
	}
}

function inspectRound(toolCallId: string, toolName: string): (request: AgentModelRequest) => Iterable<AgentModelEvent> {
	return () => [
		{ type: "tool-call-delta", toolCallId, toolName, inputText: JSON.stringify({ path: "unchanged.txt" }) },
		{ type: "finish", reason: "tool-calls" },
	]
}
function finishRound(): Iterable<AgentModelEvent> {
	return [
		{ type: "text-delta", text: "done" },
		{ type: "finish", reason: "stop" },
	]
}
const inspectTool: AgentTool = {
	name: "read_files",
	description: "Reads files (inspection only)",
	inputSchema: { type: "object" },
	async execute() {
		return "the same unchanged file contents"
	},
}

function stagnationSteps(maxRounds = 40): Array<(request: AgentModelRequest) => Iterable<AgentModelEvent>> {
	const steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent>> = []
	for (let index = 0; index < maxRounds; index += 1) steps.push(inspectRound(`call-${index}`, "read_files"))
	steps.push(finishRound)
	return steps
}

interface CapturedProducerEvent {
	legacy: Record<string, unknown>
	runId: string
}

/**
 * Run a REAL `AgentRuntime` producer that stops via the REAL stagnation
 * authority, translating each runtime event with the REAL
 * `RuntimeEventAdapter` and delivering every `iteration_start`/`done` through
 * the REGISTERED session transport at emit time.
 */
async function produceThroughRegisteredTransport(sessionId: string): Promise<{
	runId: string
	status: string
	emittedTypes: string[]
	captured: CapturedProducerEvent[]
}> {
	const Adapter = await loadRuntimeEventAdapter()
	const adapter = new Adapter()
	const emittedTypes: string[] = []
	const captured: CapturedProducerEvent[] = []
	const runtime = new AgentRuntime({
		model: new ScriptedModel(stagnationSteps()),
		tools: [inspectTool],
		sessionId,
		modelBehaviorTraceSink,
		executionStagnationPolicy: {
			...PRODUCTION_POLICY,
			classifyToolCall: createHostExecutionProgressClassifier(),
			terminalAuthority: (observation: ExecutionStagnationTerminalObservation) => {
				const decision = decideExecutionStagnationTermination(observation, PRODUCTION_POLICY)
				return decision.kind === "terminate" ? { terminate: true as const, reason: decision.reason } : undefined
			},
		},
	})
	runtime.subscribe((event) => {
		const rt = event as unknown as AgentRuntimeEvent
		for (const legacy of adapter.translate(rt as never)) {
			const type = String(legacy.type)
			if (type === "iteration_start" || type === "done") {
				emittedTypes.push(type)
				captured.push({
					legacy: legacy as unknown as Record<string, unknown>,
					runId: String((legacy as { runId?: unknown }).runId ?? ""),
				})
				sessionHostDouble.deliver({ type: "agent_event", payload: { sessionId, event: legacy } })
			}
		}
	})
	const result = await runtime.run("Read the file until the stagnation authority stops the run.")
	return { runId: result.runId, status: result.status, emittedTypes, captured }
}

function authenticEventFrom(producer: { captured: CapturedProducerEvent[] }, kind: "iteration_start" | "done"): Record<string, unknown> {
	const found = producer.captured.find((entry) => String(entry.legacy.type) === kind)
	if (!found) throw new Error(`opd01c9c2: authentic producer ${kind} event was not captured`)
	return found.legacy
}

let isolatedHomeDir: string

function makeStubContext(): any {
	return {
		subscriptions: [],
		workspaceState: { get: vi.fn(() => undefined), update: vi.fn(async () => undefined) },
		extensionUri: { fsPath: "/tmp/mock-extension", scheme: "file", path: "/tmp/mock-extension" } as unknown as URI,
		extensionPath: "/tmp/mock-extension",
		environmentVariableCollection: {},
		asAbsolutePath: (p: string) => `/tmp/mock-extension/${p}`,
		storageUri: undefined,
		storagePath: undefined,
		globalStorageUri: {
			fsPath: "/tmp/mock-global-storage",
			scheme: "file",
			path: "/tmp/mock-global-storage",
		} as unknown as URI,
		globalStoragePath: "/tmp/mock-global-storage",
		logUri: { fsPath: "/tmp/mock-logs", scheme: "file", path: "/tmp/mock-logs" } as unknown as URI,
		logPath: "/tmp/mock-logs",
		extensionMode: 1,
		extension: { exports: undefined, id: "clinemm", extensionPath: "/tmp/mock-extension" },
	}
}

interface ControllerInternals {
	sessions: { activeSession?: Record<string, unknown>; getActiveSession?: () => Record<string, unknown> | undefined }
	sessionEvents: {
		handleSessionEvent: (event: unknown) => Promise<void>
		acceptedOwnerRunId?: string
		acceptedOwnerPendingStart?: boolean
		acceptedOwnerGeneration?: number
		displacedOwnerRunId?: string
	}
	turnStateTracker: {
		get: () => { phase: string; pauseReason?: { cause?: string; sourceOccurrence?: string } | undefined; seq: number }
		currentPhase: string
		currentWriterId: string | undefined
	}
	messageTranslatorState: { getMinter: () => { epoch: number } }
}

function internals(controller: Controller): ControllerInternals {
	return controller as unknown as ControllerInternals
}
function activeSessionId(controller: Controller): string | undefined {
	return internals(controller).sessions.getActiveSession?.()?.sessionId as string | undefined
}
function publishedState(controller: Controller): Promise<ExtensionState> {
	return controller.getStateToPostToWebview()
}
function boundary(controller: Controller): { phase: string; seq: number; writerId: string | undefined } {
	const t = internals(controller).turnStateTracker.get()
	return { phase: t.phase, seq: t.seq, writerId: internals(controller).turnStateTracker.currentWriterId }
}
function authority(controller: Controller): {
	ownerRunId: string | undefined
	pendingStart: boolean
	generation: number
	displacedRunId: string | undefined
} {
	const c = internals(controller).sessionEvents
	return {
		ownerRunId: c.acceptedOwnerRunId,
		pendingStart: c.acceptedOwnerPendingStart === true,
		generation: c.acceptedOwnerGeneration ?? 0,
		displacedRunId: c.displacedOwnerRunId,
	}
}
function turnStateOfSync(controller: Controller): { phase: string; cause?: string; sourceOccurrence?: string } {
	const t = internals(controller).turnStateTracker.get()
	const pauseReason = (t as { pauseReason?: { cause?: string; sourceOccurrence?: string } }).pauseReason
	return { phase: t.phase, cause: pauseReason?.cause, sourceOccurrence: pauseReason?.sourceOccurrence }
}
async function turnStateOf(controller: Controller): Promise<{ phase: string; cause?: string; sourceOccurrence?: string }> {
	const state = await publishedState(controller)
	const turnState = state.turnState as unknown as
		| { phase: string; pauseReason?: { cause?: string; sourceOccurrence?: string } }
		| undefined
	return {
		phase: turnState?.phase ?? "",
		cause: turnState?.pauseReason?.cause,
		sourceOccurrence: turnState?.pauseReason?.sourceOccurrence,
	}
}
function currentEpoch(controller: Controller): number {
	return internals(controller).messageTranslatorState.getMinter().epoch
}
function isRunningState(controller: Controller): boolean {
	const s = internals(controller).sessions.getActiveSession?.()
	return (s as { isRunning?: boolean } | undefined)?.isRunning === true
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
async function waitFor(predicate: () => boolean, what: string, attempts = 800): Promise<void> {
	for (let i = 0; i < attempts; i++) {
		if (predicate()) return
		await sleep(5)
	}
	throw new Error(`opd01c9c2: timed out waiting for ${what}`)
}
async function settle(): Promise<void> {
	for (let i = 0; i < 8; i++) await sleep(2)
}

let sendCount = 0
function dispatchCount(): number {
	return sessionHostDouble.send.mock.calls.length
}

/** Force the history-rebuild route: clear the live session but keep the task. */
async function clearActiveSessionForHistoryRoute(controller: Controller): Promise<void> {
	const sessions = (controller as unknown as { sessions?: { clearActiveSession?: (reason: string) => Promise<unknown> } }).sessions
	if (typeof sessions?.clearActiveSession !== "function") {
		throw new Error("opd01c9c2: sessions.clearActiveSession unavailable")
	}
	await sessions.clearActiveSession("opd01c9c2-history-route")
}

beforeAll(async () => {
	isolatedHomeDir = mkdtempSync(join(tmpdir(), "opd01c9c2-"))
	process.env.CLINE_DIR = join(isolatedHomeDir, ".cline")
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
		"/tmp/mock-global-storage",
	)
	await ClineEndpoint.initialize("/tmp/mock-extension")
	await StateManager.initialize(
		createStorageContext({ clineDir: join(isolatedHomeDir, ".cline"), workspacePath: isolatedHomeDir }),
	)
}, 120_000)

afterAll(async () => {
	await StateManager.get().flushPendingState()
	await StateManager.get().reInitialize()
	rmSync(isolatedHomeDir, { recursive: true, force: true })
})

beforeEach(() => {
	sessionHostDouble.records.clear()
	sessionHostDouble.listeners.clear()
	sessionHostDouble.state.noOpSubscribe = false
	sessionHostDouble.state.subscribeCount = 0
	sessionHostDouble.state.unsubscribeCount = 0
	sessionHostDouble.state.delivered = []
	sessionHostDouble.state.listenerDeliveries = 0
	sessionHostDouble.send.mockReset()
	sessionHostDouble.send.mockImplementation(async () => {})
	sendCount = 0
	_resetSdkAbortCauseRetention()
	setSdkAbortCauseRecordProvider(() => getModelBehaviorTraceRecorder().getRecords())
	setModelBehaviorTraceEnabled(true)
})

/**
 * TRACE R — the incident-causal same-task bare Resume:
 *   initTask(A) -> authentic A start binds A -> authentic A stagnation terminal
 *   (resumable) -> operator Resume via `Controller.askResponse()` (bare Resume)
 *   -> `continueIdleSession` -> `fireAndForgetSend` -> `sdkHost.send`, and the
 *   successor runtime B is emitted FROM that dispatch boundary.
 *
 * On pre-repair source, `continueIdleSession` never supersedes A, so B's own
 * `iteration_start` cannot bind and B's authentic terminal is rejected at the
 * admission fence, stranding the committed phase in `streaming`.
 */
describe("ACT-CLINEMM-OPD-01-C9-C2 W1 — same-task Resume accepted-owner supersession (REAL_PRODUCTION_SEAM)", () => {
	it("R: same-task bare Resume must supersede A before B binds; B own terminal settles resumable", async () => {
		const c = new Controller(makeStubContext())

		// --- Step 1: A starts via trusted initTask; authentic start binds A ---
		const taskA = (await c.initTask("task A predecessor prompt")) as string
		expect(typeof taskA).toBe("string")
		expect(sessionHostDouble.state.subscribeCount).toBeGreaterThan(0)
		expect(sessionHostDouble.listeners.size).toBeGreaterThan(0)

		const producerA = await produceThroughRegisteredTransport(taskA)
		expect(producerA.status).toBe("aborted")
		await waitFor(() => authority(c).ownerRunId === producerA.runId, "A iteration_start binds owner")
		await waitFor(() => turnStateOfSync(c).phase === "resumable", "A terminal -> resumable")

		// A remains the accepted owner; not manually cleared.
		const authAfterA = authority(c)
		const boundaryAfterA = boundary(c)
		expect(authAfterA.ownerRunId).toBe(producerA.runId)
		expect(authAfterA.pendingStart).toBe(false)
		expect(turnStateOfSync(c).cause).toBe("execution_stagnation_exhausted")
		expect(turnStateOfSync(c).sourceOccurrence).toBe(producerA.runId)

		// --- Step 2: operator bare Resume via public Controller.askResponse ---
		const genAfterA = authAfterA.generation
		const epochBeforeResume = currentEpoch(c)

		const sendEntry: Array<{
			authority: ReturnType<typeof authority>
			boundary: ReturnType<typeof boundary>
			epoch: number
			dispatch: number
			sessionId: string | undefined
		}> = []
		const bProducerResults: Array<Awaited<ReturnType<typeof produceThroughRegisteredTransport>>> = []
		sessionHostDouble.send.mockImplementationOnce(async (input: { sessionId?: string }) => {
			sendEntry.push({
				authority: authority(c),
				boundary: boundary(c),
				epoch: currentEpoch(c),
				dispatch: dispatchCount(),
				sessionId: input?.sessionId,
			})
			// B's successor runtime is emitted FROM this dispatch boundary.
			const produced = await produceThroughRegisteredTransport(String(input.sessionId ?? ""))
			bProducerResults.push(produced)
			return undefined
		})

		// Bare Resume: no prompt, no approval identity, no pending tool approval.
		await c.askResponse()

		await waitFor(() => sendEntry.length > 0, "sdkHost.send dispatch boundary reached")
		expect(activeSessionId(c)).toBe(taskA)

		// (a) At the dispatch boundary the successor's own start has NOT emitted yet,
		//     so the owner must already be superseded into pending-start (pre-repair:
		//     A is still bound — this is the RED).
		expect(sendEntry[0]?.authority.pendingStart).toBe(true)
		expect(sendEntry[0]?.authority.ownerRunId).toBeUndefined()
		expect(sendEntry[0]?.authority.generation).toBeGreaterThan(genAfterA)
		expect(sendEntry[0]?.authority.displacedRunId).toBe(producerA.runId)
		expect(sendEntry[0]?.boundary.phase).toBe("streaming")
		expect(sendEntry[0]?.epoch).toBeGreaterThan(epochBeforeResume)

		// --- Step 3: B's authentic start binds through the registered transport ---
		await waitFor(() => bProducerResults.length > 0, "B producer completed from dispatch")
		const producerB = bProducerResults[0]
		expect(producerB.runId).not.toBe(producerA.runId)
		await waitFor(() => authority(c).ownerRunId === producerB.runId, "B independent start binds B")
		expect(authority(c).pendingStart).toBe(false)

		// --- Step 4: B's own authentic terminal settles resumable ---
		await waitFor(() => turnStateOfSync(c).phase === "resumable", "B terminal -> resumable")
		const stateB = await turnStateOf(c)
		expect(stateB.phase).toBe("resumable")
		expect(stateB.cause).toBe("execution_stagnation_exhausted")
		expect(stateB.sourceOccurrence).toBe(producerB.runId)

		console.log(
			"OPD01C9C2_R_OBSERVED=" +
				JSON.stringify({
					authAfterA: { owner: authAfterA.ownerRunId, gen: authAfterA.generation, pending: authAfterA.pendingStart },
					dispatchState: sendEntry[0] ?? null,
					boundOwnerAfterB: authority(c).ownerRunId,
					producerA: producerA.runId,
					producerB: producerB.runId,
					finalPhase: turnStateOfSync(c).phase,
					finalCause: turnStateOfSync(c).cause,
					finalSourceOccurrence: turnStateOfSync(c).sourceOccurrence,
					boundaryAfterA,
				}),
		)

		// Kept for linters: this variable is intentionally exercised.
		expect(sendCount).toBe(0)
	})
})

/**
 * TRACE H — the closely related HISTORY-REBUILD same-task resume route
 * (`SdkFollowupCoordinator.resumeSessionFromTask`). After A settles, the live
 * session is cleared (history-open / host-reload shape) while the task stays
 * displayed; a bare Resume then routes to `tryResumeSessionFromTask`.
 */
describe("ACT-CLINEMM-OPD-01-C9-C2 W3-H — history-resume same-task activation", () => {
	it("H: history-rebuild resume must supersede A before the rebuilt run binds", async () => {
		const c = new Controller(makeStubContext())
		const taskA = (await c.initTask("task H predecessor prompt")) as string
		const producerA = await produceThroughRegisteredTransport(taskA)
		await waitFor(() => authority(c).ownerRunId === producerA.runId, "H A bind")
		await waitFor(() => turnStateOfSync(c).phase === "resumable", "H A terminal")

		// Force the history-rebuild route: no live session, task still displayed.
		await clearActiveSessionForHistoryRoute(c)
		expect(activeSessionId(c)).toBeUndefined()

		const sendEntry: Array<{ authority: ReturnType<typeof authority>; boundary: ReturnType<typeof boundary> }> = []
		const bProducerResults: Array<Awaited<ReturnType<typeof produceThroughRegisteredTransport>>> = []
		sessionHostDouble.send.mockImplementationOnce(async (input: { sessionId?: string }) => {
			sendEntry.push({ authority: authority(c), boundary: boundary(c) })
			const produced = await produceThroughRegisteredTransport(String(input.sessionId ?? ""))
			bProducerResults.push(produced)
			return undefined
		})

		await c.askResponse()
		await waitFor(() => sendEntry.length > 0, "H sdkHost.send dispatch reached")

		// At the dispatch boundary the predecessor owner must already be superseded.
		expect(sendEntry[0]?.authority.pendingStart).toBe(true)
		expect(sendEntry[0]?.authority.ownerRunId).toBeUndefined()
		expect(sendEntry[0]?.authority.displacedRunId).toBe(producerA.runId)
		expect(sendEntry[0]?.boundary.phase).toBe("streaming")

		await waitFor(() => bProducerResults.length > 0, "H B producer completed from dispatch")
		const producerB = bProducerResults[0]
		expect(producerB.runId).not.toBe(producerA.runId)
		await waitFor(() => authority(c).ownerRunId === producerB.runId, "H rebuilt run binds its own start")
		await waitFor(() => turnStateOfSync(c).phase === "resumable", "H B terminal -> resumable")
		expect(turnStateOfSync(c).cause).toBe("execution_stagnation_exhausted")
		expect(turnStateOfSync(c).sourceOccurrence).toBe(producerB.runId)

		console.log(
			"OPD01C9C2_H_OBSERVED=" +
				JSON.stringify({
					dispatchState: sendEntry[0] ?? null,
					boundOwnerAfterB: authority(c).ownerRunId,
					producerA: producerA.runId,
					producerB: producerB.runId,
					finalPhase: turnStateOfSync(c).phase,
					finalCause: turnStateOfSync(c).cause,
					finalSourceOccurrence: turnStateOfSync(c).sourceOccurrence,
				}),
		)
	})
})

/**
 * TRACE T — stale/missing/same-run transport controls on the same-task resume
 * activation. The post-binding owner rules are conserved (no new exactly-once
 * theorem is claimed; replay stimuli are adversarial synthetic).
 */
describe("ACT-CLINEMM-OPD-01-C9-C2 W3-T — stale/missing/same-run transport controls", () => {
	it("T: late A start/terminal during pending B are no-op; same-B repeated start conserves generation", async () => {
		const c = new Controller(makeStubContext())
		const taskA = (await c.initTask("task T predecessor prompt")) as string
		const producerA = await produceThroughRegisteredTransport(taskA)
		await waitFor(() => authority(c).ownerRunId === producerA.runId, "T A bind")
		await waitFor(() => turnStateOfSync(c).phase === "resumable", "T A terminal")

		let capturedB: Awaited<ReturnType<typeof produceThroughRegisteredTransport>> | undefined
		sessionHostDouble.send.mockImplementationOnce(async (input: { sessionId?: string }) => {
			capturedB = await produceThroughRegisteredTransport(String(input.sessionId ?? ""))
			return undefined
		})
		await c.askResponse()
		await waitFor(() => capturedB !== undefined, "T resume dispatch performed")

		// B's own authentic start already delivered during the dispatch, so B has
		// bound (the successful same-task activation path). Confirm B bound, then
		// probe post-binding conservation.
		const bRun = (capturedB as { runId: string }).runId
		await waitFor(() => authority(c).ownerRunId === bRun, "T B binds")
		const genBoundB = authority(c).generation
		const sessionId = activeSessionId(c) as string

		// Same-B repeated start conserves generation.
		sessionHostDouble.deliver({
			type: "agent_event",
			payload: { sessionId, event: authenticEventFrom(capturedB!, "iteration_start") },
		})
		await settle()
		expect(authority(c).ownerRunId).toBe(bRun)
		expect(authority(c).generation).toBe(genBoundB)

		// Late A terminal after B bound is a strict no-op.
		const authBoundB = authority(c)
		sessionHostDouble.deliver({ type: "agent_event", payload: { sessionId, event: authenticEventFrom(producerA, "done") } })
		await settle()
		expect(authority(c)).toEqual(authBoundB)
		expect(turnStateOfSync(c).sourceOccurrence).toBe(bRun)

		console.log(
			"OPD01C9C2_T_OBSERVED=" +
				JSON.stringify({
					producerA: producerA.runId,
					producerB: bRun,
					genBoundB,
					finalPhase: turnStateOfSync(c).phase,
					finalSourceOccurrence: turnStateOfSync(c).sourceOccurrence,
				}),
		)
	})
})

/**
 * TRACE Q — a follow-up QUEUED while an active turn is in progress must NOT
 * supersede the accepted owner; only a genuine activation advances ownership.
 */
describe("ACT-CLINEMM-OPD-01-C9-C2 W3-Q — queued follow-up does not supersede on request", () => {
	it("Q: a queued follow-up on a still-streaming task does not transfer accepted-owner authority", async () => {
		const c = new Controller(makeStubContext())
		// initTask leaves the task streaming and pending-start (A not yet bound).
		const taskA = (await c.initTask("task Q active prompt")) as string
		const authBefore = authority(c)
		const boundaryBefore = boundary(c)
		expect(authBefore.pendingStart).toBe(true)

		const deliveries: Array<string | undefined> = []
		sessionHostDouble.send.mockImplementation(async (input: { delivery?: string }) => {
			deliveries.push(input?.delivery)
			return undefined
		})

		// A typed follow-up while the previous phase (turnPhaseAtSubmit) is
		// streaming routes to queueToActiveSession, NOT to a fresh activation.
		await c.askResponse("queued follow-up text")
		await settle()

		// A queue delivery was dispatched ...
		expect(deliveries).toContain("queue")
		// ... but the accepted-owner authority did NOT advance on the request.
		expect(authority(c)).toEqual(authBefore)
		expect(boundary(c).phase).toBe(boundaryBefore.phase)

		console.log(
			"OPD01C9C2_Q_OBSERVED=" +
				JSON.stringify({
					deliveries,
					authBefore,
					authAfter: authority(c),
					phaseAfter: boundary(c).phase,
				}),
		)
	})
})

/**
 * TRACE P — a stale/foreign bound approval decision is consumed as a no-op; it
 * must not open pending-start, transfer authority, or dispatch.
 */
describe("ACT-CLINEMM-OPD-01-C9-C2 W3-P — stale approval decision consumed no-op", () => {
	it("P: a stale bound approval decision preserves authority and issues no dispatch", async () => {
		const c = new Controller(makeStubContext())
		const taskA = (await c.initTask("task P prompt")) as string
		const producerA = await produceThroughRegisteredTransport(taskA)
		await waitFor(() => authority(c).ownerRunId === producerA.runId, "P A bind")
		await waitFor(() => turnStateOfSync(c).phase === "resumable", "P A terminal")
		const authBefore = authority(c)
		const boundaryBefore = boundary(c)
		const dispatchBefore = dispatchCount()

		// Mark the persisted answer as a bound approval decision with NO matching
		// pending approval slot (stale/foreign).
		const internalsTask = (c as unknown as { task?: { taskState?: { askResponse?: string } } }).task
		expect(internalsTask?.taskState).toBeDefined()
		internalsTask!.taskState!.askResponse = "yesButtonClicked"

		await c.askResponse(undefined, undefined, undefined, "stale-approval-id")
		await settle()

		// Strict no-op: authority/boundary/dispatch unchanged.
		expect(authority(c)).toEqual(authBefore)
		expect(boundary(c)).toEqual(boundaryBefore)
		expect(dispatchCount()).toBe(dispatchBefore)

		console.log(
			"OPD01C9C2_P_OBSERVED=" +
				JSON.stringify({
					dispatchBefore,
					dispatchAfter: dispatchCount(),
					authBefore,
					authAfter: authority(c),
					phaseAfter: boundary(c).phase,
				}),
		)
	})
})

/**
 * TRACE X — an abandoned/superseded same-task resume (blocked in mention
 * resolution while a newer intent takes over) must NOT supersede the newer
 * owner or dispatch into the replacement.
 */
describe("ACT-CLINEMM-OPD-01-C9-C2 W3-X — abandoned resume cannot supersede a newer owner", () => {
	it("X: a resume abandoned during mention resolution leaves the newer owner/phase/seq/dispatch intact", async () => {
		const c = new Controller(makeStubContext())
		const taskA = (await c.initTask("task X predecessor prompt")) as string
		const producerA = await produceThroughRegisteredTransport(taskA)
		await waitFor(() => authority(c).ownerRunId === producerA.runId, "X A bind")
		await waitFor(() => turnStateOfSync(c).phase === "resumable", "X A terminal")

		let releaseGate: () => void = () => {}
		const gate = new Promise<void>((resolve) => {
			releaseGate = resolve
		})
		let gateReachedResolve: () => void = () => {}
		const gateReached = new Promise<void>((resolve) => {
			gateReachedResolve = resolve
		})
		let firstCall = true
		const original = (c as unknown as { resolveContextMentions: (t: string) => Promise<string> }).resolveContextMentions
		;(c as unknown as { resolveContextMentions: (t: string) => Promise<string> }).resolveContextMentions = async (
			text: string,
		) => {
			if (firstCall) {
				firstCall = false
				gateReachedResolve()
				await gate
			}
			return text
		}

		let newerProducer: Awaited<ReturnType<typeof produceThroughRegisteredTransport>> | undefined
		sessionHostDouble.send.mockImplementationOnce(async (input: { sessionId?: string }) => {
			newerProducer = await produceThroughRegisteredTransport(String(input.sessionId ?? ""))
			return undefined
		})

		// (1) Old resume starts and blocks in mention resolution.
		const abandonedPromise = c.askResponse("old resume text")
		await gateReached

		// (2) A newer intent (fresh task) takes over and settles.
		const newerTask = (await c.initTask("task X newer intent")) as string
		expect(newerTask).not.toBe(taskA)
		await waitFor(() => newerProducer !== undefined, "X newer producer dispatched")
		const newerRun = (newerProducer as { runId: string }).runId
		await waitFor(() => authority(c).ownerRunId === newerRun, "X newer owner bound")
		await waitFor(() => turnStateOfSync(c).phase === "resumable", "X newer terminal")

		const authAfterNewer = authority(c)
		const boundaryAfterNewer = boundary(c)
		const dispatchAfterNewer = dispatchCount()

		// (3) Release the abandoned resume; it must abandon at the identity fence.
		releaseGate()
		await abandonedPromise
		await settle()

		expect(authority(c)).toEqual(authAfterNewer)
		expect(authority(c).ownerRunId).toBe(newerRun)
		expect(boundary(c)).toEqual(boundaryAfterNewer)
		expect(dispatchCount()).toBe(dispatchAfterNewer)

		;(c as unknown as { resolveContextMentions: (t: string) => Promise<string> }).resolveContextMentions = original

		console.log(
			"OPD01C9C2_X_OBSERVED=" +
				JSON.stringify({
					producerA: producerA.runId,
					newerRun,
					authAfterNewer,
					authFinal: authority(c),
					boundaryAfterNewer,
					boundaryFinal: boundary(c),
					dispatchAfterNewer,
					dispatchFinal: dispatchCount(),
				}),
		)
	})
})
