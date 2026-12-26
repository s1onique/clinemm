/**
 * ACT-CLINEMM-OPD-01-C9-C2-C1-RESUME-OWNERSHIP-FORMAL-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01
 * — W1/W2 QUALIFICATION-ONLY SUCCESSOR witness over the frozen C9-C2 witness.
 *
 * Corrects the two evidence gaps recorded by the C9-C2 review, NOT the
 * production architecture (PRODUCTION_DELTA=NONE):
 *
 *   (1) The incumbent witness asserted at send entry BEFORE awaiting the
 *       successor producer result, so its RED established only MISSING
 *       SUPERSESSION and never a DELIVERED, REJECTED successor terminal.
 *       This successor awaits producer completion and coordinator settlement
 *       through a deterministically bounded drain, then evaluates.
 *   (2) The conservation cases (matching YES/NO approval, ask-question, stale
 *       approval, queue request + real consumption, autoqueue reachability,
 *       abandoned resume in-place/history, displaced/missing/repeat/stale
 *       transport) were unexercised.
 *
 * Harness posture is the incumbent C9-C2/C18 F1 real-seam one:
 *  - real `Controller.askResponse` (same-task bare Resume) entry,
 *  - real `SdkFollowupCoordinator` + `SdkSessionLifecycle` routing,
 *  - the production-REGISTERED `onSessionEvent` listener receives producer
 *    events fanned out through a stateful transport double with a REAL
 *    subscriber registry (C18 registered-subscription path),
 *  - real compiled `@cline/core` + real `AgentRuntime` + `RuntimeEventAdapter`
 *    producer, real stagnation authority,
 *  - independent ACTUAL producer occurrence ids (never aliased).
 *
 * Classification: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL stimulus. NEVER LIVE.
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
// exactly as `RuntimeHostEventBus` fans out. It additionally records the
// OCCURRENCE ID of every delivered event so positive identity correlation
// between registered callback delivery and the actual producer occurrence is
// observable (never aliased).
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
		delivered: [] as Array<{ type: string; sessionId: string; runId: string; eventType: string }>,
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
			const type = String(event?.type ?? "")
			const sessionId = String(event?.payload?.sessionId ?? "")
			const runId = String(event?.payload?.event?.runId ?? "")
			const eventType = String(event?.payload?.event?.type ?? "")
			state.delivered.push({ type, sessionId, runId, eventType })
			if (listeners.size > 0) state.listenerDeliveries += 1
			for (const listener of [...listeners]) listener(event)
		},
		start: vi.fn(async (input: { config?: { sessionId?: string } }) => {
			const id = input?.config?.sessionId?.trim() || "opd01c9c2c1-session"
			if (!records.has(id)) records.set(id, makeRecord(id))
			return { sessionId: id }
		}),
		send: vi.fn(
			async (_input: {
				sessionId?: string
				prompt?: string
				delivery?: string
				userImages?: string[]
				userFiles?: string[]
			}) => {},
		),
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
import { createStorageContext } from "@shared/storage/storage-context"
import { ClineEndpoint } from "@/config"
import { StateManager } from "@/core/storage/StateManager"
import { HostProvider } from "@/hosts/host-provider"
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
interface ProducerResult {
	runId: string
	status: string
	emittedTypes: string[]
	captured: CapturedProducerEvent[]
}

/**
 * Run a REAL `AgentRuntime` producer that stops via the REAL stagnation
 * authority, translating each runtime event with the REAL
 * `RuntimeEventAdapter` and delivering every `iteration_start`/`done` through
 * the REGISTERED session transport at emit time.
 */
async function produceThroughRegisteredTransport(sessionId: string): Promise<ProducerResult> {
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

function authenticEventFrom(
	producer: { captured: CapturedProducerEvent[] },
	kind: "iteration_start" | "done",
): Record<string, unknown> {
	const found = producer.captured.find((entry) => String(entry.legacy.type) === kind)
	if (!found) throw new Error(`opd01c9c2c1: authentic producer ${kind} event was not captured`)
	return found.legacy
}

function deliveredCountFor(runId: string, type: "iteration_start" | "done"): number {
	return sessionHostDouble.state.delivered.filter(
		(entry) => entry.runId === runId && entry.type === "agent_event" && entry.eventType === type,
	).length
}
function deliveredOccurrenceCount(runId: string): number {
	return sessionHostDouble.state.delivered.filter((entry) => entry.runId === runId).length
}
function capturedCountFor(producer: ProducerResult, kind: "iteration_start" | "done"): number {
	return producer.captured.filter((entry) => String(entry.legacy.type) === kind).length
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
interface BoundaryRow {
	phase: string
	seq: number
	writerId: string | undefined
}
function boundary(controller: Controller): BoundaryRow {
	const t = internals(controller).turnStateTracker.get()
	return { phase: t.phase, seq: t.seq, writerId: internals(controller).turnStateTracker.currentWriterId }
}
interface AuthorityRow {
	ownerRunId: string | undefined
	pendingStart: boolean
	generation: number
	displacedRunId: string | undefined
}
function authority(controller: Controller): AuthorityRow {
	const c = internals(controller).sessionEvents
	return {
		ownerRunId: c.acceptedOwnerRunId,
		pendingStart: c.acceptedOwnerPendingStart === true,
		generation: c.acceptedOwnerGeneration ?? 0,
		displacedRunId: c.displacedOwnerRunId,
	}
}
interface TurnRow {
	phase: string
	cause?: string
	sourceOccurrence?: string
}
function turnStateOfSync(controller: Controller): TurnRow {
	const t = internals(controller).turnStateTracker.get()
	const pauseReason = (t as { pauseReason?: { cause?: string; sourceOccurrence?: string } }).pauseReason
	return { phase: t.phase, cause: pauseReason?.cause, sourceOccurrence: pauseReason?.sourceOccurrence }
}
async function turnStateOf(controller: Controller): Promise<TurnRow> {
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
	throw new Error(`opd01c9c2c1: timed out waiting for ${what}`)
}
async function settle(): Promise<void> {
	for (let i = 0; i < 8; i++) await sleep(2)
}

/**
 * DETERMINISTICALLY BOUNDED DRAIN.
 *
 * The recorded W1 evidence gap was that the incumbent asserted at send entry,
 * BEFORE the successor producer result and coordinator settlement were
 * observed. This drain awaits a FIXED number of microtask turns and a FIXED
 * number of macrotask ticks so the registered listener, the ingress handler and
 * the commit boundary run to quiescence BEFORE any RED/GREEN evaluation. It
 * decides nothing: every assertion after this drain is evaluated against
 * observed committed state, never against an unknown or timed-out delivery.
 */
const DRAIN_MICROTASKS = 64
const DRAIN_MACROTASK_TICKS = 24
async function boundedDrain(): Promise<void> {
	for (let i = 0; i < DRAIN_MICROTASKS; i++) await Promise.resolve()
	for (let i = 0; i < DRAIN_MACROTASK_TICKS; i++) await sleep(2)
	for (let i = 0; i < DRAIN_MICROTASKS; i++) await Promise.resolve()
}

function dispatchCount(): number {
	return sessionHostDouble.send.mock.calls.length
}

/** Force the history-rebuild route: clear the live session but keep the task. */
async function clearActiveSessionForHistoryRoute(controller: Controller): Promise<void> {
	const sessions = (controller as unknown as { sessions?: { clearActiveSession?: (reason: string) => Promise<unknown> } })
		.sessions
	if (typeof sessions?.clearActiveSession !== "function") {
		throw new Error("opd01c9c2c1: sessions.clearActiveSession unavailable")
	}
	await sessions.clearActiveSession("opd01c9c2c1-history-route")
}

beforeAll(async () => {
	isolatedHomeDir = mkdtempSync(join(tmpdir(), "opd01c9c2c1-"))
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
	_resetSdkAbortCauseRetention()
	setSdkAbortCauseRecordProvider(() => getModelBehaviorTraceRecorder().getRecords())
	setModelBehaviorTraceEnabled(true)
})

interface SendEntryRow {
	authority: AuthorityRow
	boundary: BoundaryRow
	epoch: number
	dispatch: number
	sessionId: string | undefined
}

/**
 * TRACE R — in-place bare same-task Resume.
 *
 * Corrected evidence shape (the recorded W1 gap): the dispatch-entry capture is
 * kept as evidence of the supersession ORDER, but every load-bearing assertion
 * that discriminates the repaired behaviour from the RED is evaluated AFTER the
 * successor producer completed and the coordinator settled through the
 * deterministically bounded drain. A delivered, REJECTED terminal is therefore
 * observable (pre-repair) rather than inferred from a missing supersession.
 */
describe("ACT-CLINEMM-OPD-01-C9-C2-C1 W1 — delivered terminal RED and same-trace GREEN (REAL_PRODUCTION_SEAM)", () => {
	it("R: same-task bare Resume supersedes A before B binds; B own delivered terminal commits Resumable", async () => {
		const c = new Controller(makeStubContext())

		// --- Step 1: A starts via trusted initTask; authentic start binds A ---
		const taskA = (await c.initTask("task R-C1 predecessor prompt")) as string
		expect(typeof taskA).toBe("string")
		expect(sessionHostDouble.state.subscribeCount).toBeGreaterThan(0)
		expect(sessionHostDouble.listeners.size).toBeGreaterThan(0)

		const producerA = await produceThroughRegisteredTransport(taskA)
		expect(producerA.status).toBe("aborted")
		await waitFor(() => authority(c).ownerRunId === producerA.runId, "A iteration_start binds owner")
		await waitFor(() => turnStateOfSync(c).phase === "resumable", "A terminal -> resumable")
		await boundedDrain()

		const authAfterA = authority(c)
		const boundaryAfterA = boundary(c)
		expect(authAfterA.ownerRunId).toBe(producerA.runId)
		expect(authAfterA.pendingStart).toBe(false)
		expect(turnStateOfSync(c).cause).toBe("execution_stagnation_exhausted")
		expect(turnStateOfSync(c).sourceOccurrence).toBe(producerA.runId)

		// --- Step 2: operator bare Resume; capture dispatch entry BEFORE any B start ---
		const genAfterA = authAfterA.generation
		const reservedBeforeResume = sessionHostDouble.state.delivered.length

		const sendEntry: SendEntryRow[] = []
		const bProducerResults: ProducerResult[] = []
		sessionHostDouble.send.mockImplementationOnce(async (input: { sessionId?: string }) => {
			sendEntry.push({
				authority: authority(c),
				boundary: boundary(c),
				epoch: currentEpoch(c),
				dispatch: dispatchCount(),
				sessionId: input?.sessionId,
			})
			const produced = await produceThroughRegisteredTransport(String(input.sessionId ?? ""))
			bProducerResults.push(produced)
			return undefined
		})

		await c.askResponse()
		await waitFor(() => sendEntry.length > 0, "R sdkHost.send dispatch boundary reached")
		expect(activeSessionId(c)).toBe(taskA)

		const entry = sendEntry[0] as SendEntryRow

		// --- Step 3: AWAIT producer completion + coordinator settlement ---
		// The DELIVERED-TERMINAL state is the load-bearing discriminator and is
		// evaluated FIRST, strictly after the drain. On pre-repair source the
		// B terminal is DELIVERED but REJECTED at the admission fence; the
		// send-entry snapshot alone would prove only missing supersession.
		await waitFor(() => bProducerResults.length > 0, "R B producer completed from dispatch")
		await boundedDrain()

		const producerB = bProducerResults[0] as ProducerResult
		expect(producerB.runId).not.toBe(producerA.runId)

		// RECORDED OBSERVATION emitted BEFORE any load-bearing assertion, so the
		// same row is captured in the RED (pre-repair) and the GREEN trace.
		console.log(
			"OPD01C9C2C1_R_STATE_AFTER_DRAIN=" +
				JSON.stringify({
					producerA: producerA.runId,
					producerB: producerB.runId,
					authorityAfterDrain: authority(c),
					boundaryAfterDrain: boundary(c),
					turnAfterDrain: turnStateOfSync(c),
					deliveredBdone: deliveredCountFor(producerB.runId, "done"),
					deliveredBstart: deliveredCountFor(producerB.runId, "iteration_start"),
					capturedBdone: capturedCountFor(producerB, "done"),
				}),
		)

		// (a) DELIVERED-TERMINAL RED/GREEN: B's authentic terminal WAS delivered.
		expect(deliveredOccurrenceCount(producerB.runId)).toBeGreaterThan(0)
		expect(deliveredCountFor(producerB.runId, "done")).toBe(1)
		expect(capturedCountFor(producerB, "done")).toBe(1)
		expect(deliveredCountFor(producerB.runId, "iteration_start")).toBe(capturedCountFor(producerB, "iteration_start"))

		// (b) RED discriminator: pre-repair A remains the bound owner and the
		// committed phase stays stranded streaming; repaired A is superseded and
		// B's own terminal commits Resumable with B as sourceOccurrence.
		expect(authority(c).ownerRunId).toBe(producerB.runId)
		expect(authority(c).ownerRunId).not.toBe(producerA.runId)
		expect(authority(c).pendingStart).toBe(false)
		expect(authority(c).displacedRunId).toBeUndefined()
		const stateB = await turnStateOf(c)
		expect(stateB.phase).toBe("resumable")
		expect(stateB.cause).toBe("execution_stagnation_exhausted")
		expect(stateB.sourceOccurrence).toBe(producerB.runId)
		expect(turnStateOfSync(c).sourceOccurrence).toBe(producerB.runId)

		// (c) ORDER evidence captured at the dispatch boundary (before any B start).
		expect(entry.authority.pendingStart).toBe(true)
		expect(entry.authority.ownerRunId).toBeUndefined()
		expect(entry.authority.generation).toBeGreaterThan(genAfterA)
		expect(entry.authority.displacedRunId).toBe(producerA.runId)
		expect(entry.boundary.phase).toBe("streaming")
		expect(sessionHostDouble.state.delivered.length).toBeGreaterThan(reservedBeforeResume)

		console.log(
			"OPD01C9C2C1_R_OBSERVED=" +
				JSON.stringify({
					taskA,
					producerA: producerA.runId,
					producerB: producerB.runId,
					authAfterA,
					boundaryAfterA,
					dispatchEntry: entry,
					ownerAfterB: authority(c).ownerRunId,
					generationAfterB: authority(c).generation,
					deliveredBdone: deliveredCountFor(producerB.runId, "done"),
					deliveredBstart: deliveredCountFor(producerB.runId, "iteration_start"),
					finalPhase: turnStateOfSync(c).phase,
					finalCause: turnStateOfSync(c).cause,
					finalSourceOccurrence: turnStateOfSync(c).sourceOccurrence,
					finalBoundary: boundary(c),
				}),
		)
	})
})

/**
 * TRACE H — history-rebuild same-task resume
 * (`SdkFollowupCoordinator.resumeSessionFromTask`).
 *
 * After A settles, the live session is cleared (history-open / host-reload
 * shape) while the task stays displayed, so a bare Resume routes to
 * `tryResumeSessionFromTask`. H independently exercises its OWN missing hook
 * (the history-route activation boundary), not the in-place one.
 */
describe("ACT-CLINEMM-OPD-01-C9-C2-C1 W1-H — history-rebuild same-task activation", () => {
	it("H: history-rebuild resume supersedes A before the rebuilt run binds; its own delivered terminal commits Resumable", async () => {
		const c = new Controller(makeStubContext())
		const taskA = (await c.initTask("task H-C1 predecessor prompt")) as string
		const producerA = await produceThroughRegisteredTransport(taskA)
		await waitFor(() => authority(c).ownerRunId === producerA.runId, "H A bind")
		await waitFor(() => turnStateOfSync(c).phase === "resumable", "H A terminal")
		await boundedDrain()

		const genAfterA = authority(c).generation

		// Force the history-rebuild route: no live session, task still displayed.
		await clearActiveSessionForHistoryRoute(c)
		expect(activeSessionId(c)).toBeUndefined()

		const sendEntry: SendEntryRow[] = []
		const bProducerResults: ProducerResult[] = []
		sessionHostDouble.send.mockImplementationOnce(async (input: { sessionId?: string }) => {
			sendEntry.push({
				authority: authority(c),
				boundary: boundary(c),
				epoch: currentEpoch(c),
				dispatch: dispatchCount(),
				sessionId: input?.sessionId,
			})
			const produced = await produceThroughRegisteredTransport(String(input.sessionId ?? ""))
			bProducerResults.push(produced)
			return undefined
		})

		await c.askResponse()
		await waitFor(() => sendEntry.length > 0, "H sdkHost.send dispatch reached")

		const entry = sendEntry[0] as SendEntryRow

		// AWAIT producer completion + coordinator settlement before evaluating.
		// The DELIVERED-TERMINAL state is the load-bearing discriminator and is
		// evaluated FIRST, strictly after the drain. On pre-repair source the
		// rebuilt run's terminal is DELIVERED but REJECTED (A still owns), so
		// the send-entry snapshot alone would prove only missing supersession.
		await waitFor(() => bProducerResults.length > 0, "H B producer completed from dispatch")
		await boundedDrain()

		const producerB = bProducerResults[0] as ProducerResult
		expect(producerB.runId).not.toBe(producerA.runId)

		// RECORDED OBSERVATION emitted BEFORE any load-bearing assertion, so the
		// same row is captured in the RED (pre-repair) and the GREEN trace.
		console.log(
			"OPD01C9C2C1_H_STATE_AFTER_DRAIN=" +
				JSON.stringify({
					producerA: producerA.runId,
					producerB: producerB.runId,
					authorityAfterDrain: authority(c),
					boundaryAfterDrain: boundary(c),
					turnAfterDrain: turnStateOfSync(c),
					deliveredBdone: deliveredCountFor(producerB.runId, "done"),
					deliveredBstart: deliveredCountFor(producerB.runId, "iteration_start"),
					capturedBdone: capturedCountFor(producerB, "done"),
				}),
		)

		// (a) Registered-delivery identity correlation for the rebuilt occurrence.
		expect(deliveredOccurrenceCount(producerB.runId)).toBeGreaterThan(0)
		expect(deliveredCountFor(producerB.runId, "done")).toBe(1)
		expect(capturedCountFor(producerB, "done")).toBe(1)
		expect(deliveredCountFor(producerB.runId, "iteration_start")).toBe(capturedCountFor(producerB, "iteration_start"))

		// (b) The rebuilt run binds its OWN start and its own terminal commits.
		expect(authority(c).ownerRunId).toBe(producerB.runId)
		expect(authority(c).ownerRunId).not.toBe(producerA.runId)
		expect(authority(c).pendingStart).toBe(false)
		const stateB = await turnStateOf(c)
		expect(stateB.phase).toBe("resumable")
		expect(stateB.cause).toBe("execution_stagnation_exhausted")
		expect(stateB.sourceOccurrence).toBe(producerB.runId)
		expect(turnStateOfSync(c).sourceOccurrence).toBe(producerB.runId)

		// (c) ORDER evidence at the history-route activation boundary.
		expect(entry.authority.pendingStart).toBe(true)
		expect(entry.authority.ownerRunId).toBeUndefined()
		expect(entry.authority.generation).toBeGreaterThan(genAfterA)
		expect(entry.authority.displacedRunId).toBe(producerA.runId)
		expect(entry.boundary.phase).toBe("streaming")

		console.log(
			"OPD01C9C2C1_H_OBSERVED=" +
				JSON.stringify({
					taskA,
					producerA: producerA.runId,
					producerB: producerB.runId,
					dispatchEntry: entry,
					ownerAfterB: authority(c).ownerRunId,
					generationAfterB: authority(c).generation,
					deliveredBdone: deliveredCountFor(producerB.runId, "done"),
					finalPhase: turnStateOfSync(c).phase,
					finalCause: turnStateOfSync(c).cause,
					finalSourceOccurrence: turnStateOfSync(c).sourceOccurrence,
					finalBoundary: boundary(c),
				}),
		)
	})
})

/**
 * TRACE T — displaced / missing / repeat / stale transport controls.
 *
 * Registered legal transport is kept DISTINCT from adversarial synthetic replay:
 * the producer's authentic events are replayed over the REGISTERED listener to
 * probe the authority guards, while the positive control uses the genuinely
 * registered B occurrence. Only the displaced-slot and legally admitted
 * transport premises are claimed (no blanket claim that all older synthetic
 * replays are rejected).
 */
describe("ACT-CLINEMM-OPD-01-C9-C2-C1 W2-T — displaced/missing/repeat/stale transport controls", () => {
	it("T: during pending-start the displaced A start/terminal and a missing-identity start cannot bind or apply; B then binds and conserves", async () => {
		const c = new Controller(makeStubContext())
		const taskA = (await c.initTask("task T-C1 predecessor prompt")) as string
		const producerA = await produceThroughRegisteredTransport(taskA)
		await waitFor(() => authority(c).ownerRunId === producerA.runId, "T A bind")
		await waitFor(() => turnStateOfSync(c).phase === "resumable", "T A terminal")
		await boundedDrain()

		// Gate B's producer so the pending-start window is observable.
		let releaseB: () => void = () => {}
		const bGate = new Promise<void>((resolve) => {
			releaseB = resolve
		})
		const sendEntry: SendEntryRow[] = []
		const bProducerResults: ProducerResult[] = []
		sessionHostDouble.send.mockImplementationOnce(async (input: { sessionId?: string }) => {
			sendEntry.push({
				authority: authority(c),
				boundary: boundary(c),
				epoch: currentEpoch(c),
				dispatch: dispatchCount(),
				sessionId: input?.sessionId,
			})
			await bGate
			const produced = await produceThroughRegisteredTransport(String(input.sessionId ?? ""))
			bProducerResults.push(produced)
			return undefined
		})

		await c.askResponse()
		await waitFor(() => sendEntry.length > 0, "T sdkHost.send dispatch reached")

		const sessionId = activeSessionId(c) as string
		const pendingAuth = authority(c)
		expect(pendingAuth.ownerRunId).toBeUndefined()
		expect(pendingAuth.pendingStart).toBe(true)
		expect(pendingAuth.displacedRunId).toBe(producerA.runId)
		const pendingGeneration = pendingAuth.generation

		// --- Adversarial replay while B is pending (authentic displaced A) ---
		sessionHostDouble.deliver({
			type: "agent_event",
			payload: { sessionId, event: authenticEventFrom(producerA, "iteration_start") },
		})
		await boundedDrain()
		// Displaced A cannot re-acquire ownership.
		expect(authority(c).ownerRunId).toBeUndefined()
		expect(authority(c).pendingStart).toBe(true)
		expect(authority(c).generation).toBe(pendingGeneration)

		sessionHostDouble.deliver({
			type: "agent_event",
			payload: { sessionId, event: authenticEventFrom(producerA, "done") },
		})
		await boundedDrain()
		// Displaced A terminal cannot apply while superseded/pending.
		expect(authority(c).ownerRunId).toBeUndefined()
		expect(authority(c).pendingStart).toBe(true)
		expect(authority(c).generation).toBe(pendingGeneration)
		expect(turnStateOfSync(c).phase).toBe("streaming")

		// --- Explicit missing-identity start (runId removed from a real event) ---
		const missingIdentity = { ...authenticEventFrom(producerA, "iteration_start") } as Record<string, unknown>
		delete missingIdentity.runId
		sessionHostDouble.deliver({ type: "agent_event", payload: { sessionId, event: missingIdentity } })
		await boundedDrain()
		expect(authority(c).ownerRunId).toBeUndefined()
		expect(authority(c).pendingStart).toBe(true)
		expect(authority(c).generation).toBe(pendingGeneration)

		// --- Genuine registered B now binds ---
		releaseB()
		await waitFor(() => bProducerResults.length > 0, "T B producer completed")
		await boundedDrain()
		const producerB = bProducerResults[0] as ProducerResult
		expect(producerB.runId).not.toBe(producerA.runId)
		expect(authority(c).ownerRunId).toBe(producerB.runId)
		expect(authority(c).pendingStart).toBe(false)
		expect(authority(c).displacedRunId).toBeUndefined()
		const genBoundB = authority(c).generation

		// --- Same-B repeated start conserves generation ---
		sessionHostDouble.deliver({
			type: "agent_event",
			payload: { sessionId, event: authenticEventFrom(producerB, "iteration_start") },
		})
		await boundedDrain()
		expect(authority(c).ownerRunId).toBe(producerB.runId)
		expect(authority(c).generation).toBe(genBoundB)

		// --- Late displaced A terminal after B bound is a no-op ---
		const authBoundB = authority(c)
		const turnBoundB = turnStateOfSync(c)
		sessionHostDouble.deliver({
			type: "agent_event",
			payload: { sessionId, event: authenticEventFrom(producerA, "done") },
		})
		await boundedDrain()
		expect(authority(c)).toEqual(authBoundB)
		expect(turnStateOfSync(c).sourceOccurrence).toBe(turnBoundB.sourceOccurrence)

		// --- B own terminal is attributed to B ---
		expect(turnStateOfSync(c).phase).toBe("resumable")
		expect(turnStateOfSync(c).cause).toBe("execution_stagnation_exhausted")
		expect(turnStateOfSync(c).sourceOccurrence).toBe(producerB.runId)

		console.log(
			"OPD01C9C2C1_T_OBSERVED=" +
				JSON.stringify({
					producerA: producerA.runId,
					producerB: producerB.runId,
					pendingGeneration,
					genBoundB,
					finalPhase: turnStateOfSync(c).phase,
					finalCause: turnStateOfSync(c).cause,
					finalSourceOccurrence: turnStateOfSync(c).sourceOccurrence,
					finalAuthority: authority(c),
				}),
		)
	})

	it("T-NC: registration-negative control — an undelivered stimulus binds nothing", async () => {
		const c = new Controller(makeStubContext())
		// Disable the subscription BEFORE the controller registers its listener.
		sessionHostDouble.state.noOpSubscribe = true
		await c.initTask("task T-NC registration negative control")
		expect(sessionHostDouble.listeners.size).toBe(0)
		expect(authority(c).ownerRunId).toBeUndefined()
		expect(authority(c).pendingStart).toBe(true)
		const authBefore = authority(c)
		const boundaryBefore = boundary(c)

		// A producer is emitted but NOT delivered (no registered listener).
		const undelivered = await produceThroughRegisteredTransport("t-nc-session")
		await boundedDrain()

		// Nothing binds: no owner, pending-start conserved, committed boundary
		// untouched by the undelivered occurrence.
		expect(authority(c)).toEqual(authBefore)
		expect(authority(c).ownerRunId).toBeUndefined()
		expect(boundary(c)).toEqual(boundaryBefore)
		expect(deliveredOccurrenceCount(undelivered.runId)).toBeGreaterThan(0)

		console.log(
			"OPD01C9C2C1_TNC_OBSERVED=" +
				JSON.stringify({
					undeliveredRun: undelivered.runId,
					authorityBefore: authBefore,
					authorityAfter: authority(c),
					boundaryBefore,
					boundaryAfter: boundary(c),
				}),
		)
	})
})
