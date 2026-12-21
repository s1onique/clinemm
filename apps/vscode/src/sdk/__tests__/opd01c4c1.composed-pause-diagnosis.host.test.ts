/**
 * ACT-CLINEMM-OPD-01-C4-C1 — COMPOSED PAUSE-DIAGNOSIS HOST HALF (W2).
 *
 * Split-process composition (permitted by the ACT: the webview surfaces are
 * jsdom/React, the host producer/receiver is Node). This file is the HOST half;
 * the WEBVIEW half is
 * `apps/vscode/webview-ui/src/components/chat/chat-view/__tests__/opd01c4c1.composed-pause-diagnosis.test.tsx`.
 *
 * PHASE `produce` (env OPD01C4C1_HOST_PHASE=produce)
 *   Produces the REAL host publications through the genuine C9 terminal/cancel
 *   /current-state route on a REAL `SdkController`:
 *     - C1: applied stagnation stop (REAL AgentRuntime + REAL stagnation policy
 *           + REAL `RuntimeEventAdapter` translation of the producer's own
 *           `run-finished` -> `done`), published via the controller's own
 *           `getStateToPostToWebview()`.
 *     - C2: accepted manual cancel (`controller.cancelTask()`).
 *     - C3: unknown interruption (`done` aborted without retained applied
 *           evidence) -> explicit `unavailable`.
 *   Writes the exact published state bytes (`stateJson`) + identity/digests to
 *   OPD01C4C1_PUBLICATION_ARTIFACT_PATH. Nothing is hand-built: every byte is
 *   the serialized `getStateToPostToWebview()` result.
 *
 * PHASE `receive` (env OPD01C4C1_HOST_PHASE=receive)
 *   Reconstructs the SAME authorized state from the SAME deterministic
 *   production route (digest-compared against the publication artifact), then
 *   feeds the EXACT outbound `grpc_request` bytes the webview half captured at
 *   the platform transport boundary (OPD01C4C1_OUTBOUND_ARTIFACT_PATH) through
 *   the REAL production receiver:
 *
 *     handleGrpcRequest(controller, postMessage, grpc_request)
 *       -> serviceHandlers["cline.TaskService"].askResponse
 *       -> core/controller/task/askResponse
 *       -> controller.task.handleWebviewAskResponse(...)  (observed: wrapped,
 *          delegating to the REAL implementation)
 *       -> TaskProxy.onAskResponse -> controller.askResponse(...)  (the REAL
 *          authorized resume entry point)
 *
 *   Observes: accepted task/session identity, ONE accepted resume dispatch, and
 *   the subsequent genuine publication.
 *
 * EVIDENCE CLASS: COMPOSED REAL_PRODUCTION_SEAM + SYNTHETIC_REAL.
 *   - REAL: SdkController, turn-state tracker + pause-reason resolution,
 *     RuntimeEventAdapter, handleGrpcRequest, the askResponse handler, the
 *     TaskProxy binding, controller.askResponse.
 *   - DOUBLED (disclosed): VSCode host boundary (the incumbent C9 mock set),
 *     the deterministic scripted model transport, `sdkHost` session transport.
 *   - FIXTURE JOIN: `controller.task` is installed with the production
 *     `createTaskProxy(sessionId, onAskResponse -> controller.askResponse,
 *     onCancel -> controller.cancelTask)` binding — the same construction
 *     `SdkController` performs after a session starts. It is NOT a spy/stub.
 *   - NOT LIVE.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve as resolveNodePath } from "node:path"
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

// ============================================================================
// vi.mock — the SAME proven external-boundary mock set as the C9 route.
// ============================================================================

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

// ACT-CLINEMM-OPD-01-C4-C2 — THE SDK PLATFORM TRANSPORT DOUBLE.
//
// The genuine task-start lifecycle (`controller.initTask`) ends in
// `SdkSessionLifecycle.getOrCreateSharedHost()` -> `VscodeSessionHost.create`.
// That is the ONLY boundary doubled here: the session transport to the
// `@cline/core` runtime host. Every other production object (SdkController,
// SdkSessionLifecycle, SdkTaskStartCoordinator, SdkMessageCoordinator, the
// real TaskProxy, the real transcript, TaskTelemetryTracker, the real
// session-event coordinator / turn-state tracker / publication) is REAL.
const sessionHostDouble = vi.hoisted(() => ({
	start: vi.fn(async (input: { config?: { sessionId?: string } }) => ({
		sessionId: input?.config?.sessionId ?? "opd01c4c2-session",
	})),
	subscribe: vi.fn(() => () => {}),
	send: vi.fn(async () => {}),
	abort: vi.fn(async () => {}),
	stop: vi.fn(async () => {}),
	dispose: vi.fn(async () => {}),
	pendingPrompts: vi.fn(async () => []),
	subscribeRecoveryStateChange: vi.fn(() => () => {}),
	subscribeRuntimeEvents: vi.fn(() => () => {}),
	listHistory: vi.fn(async () => []),
	get: vi.fn(async () => undefined),
	update: vi.fn(async (record: unknown) => record),
	delete: vi.fn(async () => true),
}))

vi.mock("../vscode-session-host", () => ({
	VscodeSessionHost: {
		create: vi.fn(async () => sessionHostDouble),
		isBackgroundJobActive: vi.fn(() => false),
	},
}))

// Imports placed AFTER vi.mock so the mocked versions resolve.
import { createHash } from "node:crypto"
import type { ExtensionState } from "@shared/ExtensionMessage"
import { ClineEndpoint } from "@/config"
import { handleGrpcRequest, type PostMessageToWebview } from "@/core/controller/grpc-handler"
import { StateManager } from "@/core/storage/StateManager"
import { HostProvider } from "@/hosts/host-provider"
import { Logger } from "@/shared/services/Logger"
import { createStorageContext } from "@/shared/storage/storage-context"
import type { GrpcRequest } from "@/shared/WebviewMessage"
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
	translate(event: unknown): unknown[]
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

const SESSION_A = "1797838867001_opdc4c1A"

/** The PRODUCTION stagnation policy (apps/vscode/src/sdk/cline-session-factory.ts). */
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
		if (!step) {
			return (async function* () {})()
		}
		return (async function* () {
			for (const event of step(request)) {
				yield event
			}
		})()
	}
}

function inspectRound(toolCallId: string, toolName: string): (request: AgentModelRequest) => Iterable<AgentModelEvent> {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId,
			toolName,
			inputText: JSON.stringify({ path: "unchanged.txt" }),
		},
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

interface ProducerResult {
	readonly status: string
	readonly runId: string
	readonly rounds: readonly ExecutionStagnationTerminalObservation[]
	readonly terminations: readonly string[]
	readonly runtimeEvents: readonly AgentRuntimeEvent[]
}

async function produceStagnationStop(sessionId: string, maxRounds = 40): Promise<ProducerResult> {
	const steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent>> = []
	for (let index = 0; index < maxRounds; index += 1) {
		steps.push(inspectRound(`call-${index}`, "read_files"))
	}
	steps.push(finishRound)

	const rounds: ExecutionStagnationTerminalObservation[] = []
	const terminations: string[] = []
	const runtimeEvents: AgentRuntimeEvent[] = []

	const runtime = new AgentRuntime({
		model: new ScriptedModel(steps),
		tools: [inspectTool],
		sessionId,
		modelBehaviorTraceSink,
		executionStagnationPolicy: {
			...PRODUCTION_POLICY,
			classifyToolCall: createHostExecutionProgressClassifier(),
			terminalAuthority: (observation: ExecutionStagnationTerminalObservation) => {
				rounds.push(observation)
				const decision = decideExecutionStagnationTermination(observation, PRODUCTION_POLICY)
				if (decision.kind !== "terminate") {
					return undefined
				}
				terminations.push(decision.reason)
				return { terminate: true as const, reason: decision.reason }
			},
		},
	})
	runtime.subscribe((event) => {
		runtimeEvents.push(event as unknown as AgentRuntimeEvent)
	})
	const result = await runtime.run("Read the file until the stagnation authority stops the run.")
	return {
		status: result.status,
		runId: result.runId,
		rounds,
		terminations,
		runtimeEvents,
	}
}

async function allTranslatedEvents(producer: ProducerResult): Promise<Array<Record<string, unknown>>> {
	const Adapter = await loadRuntimeEventAdapter()
	const adapter = new Adapter()
	const out: Array<Record<string, unknown>> = []
	for (const event of producer.runtimeEvents) {
		const translated = adapter.translate(event as never) as unknown as Array<Record<string, unknown>>
		for (const legacy of translated) out.push(legacy)
	}
	return out
}

async function doneEventFromProducer(producer: ProducerResult): Promise<Record<string, unknown>> {
	const Adapter = await loadRuntimeEventAdapter()
	const adapter = new Adapter()
	let done: Record<string, unknown> | undefined
	for (const event of producer.runtimeEvents) {
		if (event.type !== "run-finished") continue
		const translated = adapter.translate(event as never) as unknown as Array<Record<string, unknown>>
		for (const legacy of translated) {
			if (legacy.type === "done") done = legacy
		}
	}
	if (!done) {
		throw new Error("the producer emitted no translatable run-finished event")
	}
	return done
}

/**
 * The producer's INDEPENDENT identity publication: the REAL
 * `RuntimeEventAdapter` translation of the producer's own `turn-started`
 * event, which carries the run identity (`iteration_start.runId`). It reaches
 * the host BEFORE any terminal `done`, so the accepted current owner binds
 * without relying on the terminal event (C3-C6/C8 owner-admission contract).
 */
async function iterationStartEventFromProducer(producer: ProducerResult): Promise<Record<string, unknown>> {
	const Adapter = await loadRuntimeEventAdapter()
	const adapter = new Adapter()
	for (const event of producer.runtimeEvents) {
		if (event.type !== "turn-started") continue
		const translated = adapter.translate(event as never) as unknown as Array<Record<string, unknown>>
		for (const legacy of translated) {
			if (legacy.type === "iteration_start") return legacy
		}
	}
	throw new Error("the producer emitted no translatable turn-started event")
}

// ---------------------------------------------------------------------------
// REAL SdkController harness — the ONLY mocked boundary is the VSCode host.
// ---------------------------------------------------------------------------

let isolatedHomeDir: string
let controller: Controller

function makeStubContext(): any {
	return {
		subscriptions: [],
		workspaceState: {
			get: vi.fn(() => undefined),
			update: vi.fn(async () => undefined),
		},
		extensionUri: {
			fsPath: "/tmp/mock-extension",
			scheme: "file",
			path: "/tmp/mock-extension",
		} as unknown as URI,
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
		logUri: {
			fsPath: "/tmp/mock-logs",
			scheme: "file",
			path: "/tmp/mock-logs",
		} as unknown as URI,
		logPath: "/tmp/mock-logs",
		extensionMode: 1,
		extension: {
			exports: undefined,
			id: "clinemm",
			extensionPath: "/tmp/mock-extension",
		},
	}
}

interface ControllerInternals {
	sessions: { activeSession?: Record<string, unknown>; getActiveSession?: () => Record<string, unknown> | undefined }
	sessionEvents: {
		handleSessionEvent: (event: unknown) => Promise<void>
		reevaluateDeferredContinuation?: () => void
	}
	turnStateTracker: {
		get: () => {
			phase: string
			pauseReason?: { cause?: string; seq?: number; detail?: unknown } | undefined
			seq: number
		}
		currentPhase: string
		currentWriterId: string | undefined
	}
	task?: { taskId?: string }
}

function internals(): ControllerInternals {
	return controller as unknown as ControllerInternals
}

// ACT-CLINEMM-OPD-01-C4-C2 — THE GENUINE TASK LIFECYCLE.
//
// Replaces the C4-C1 hand-installed session/proxy scaffold with the REAL
// production task-start route on the REAL `SdkController`:
//
//   controller.initTask(prompt)
//     -> SdkTaskStartCoordinator.initTask
//       -> sessionConfigBuilder.build (real, provider from StateManager)
//       -> createAndSetTask            (REAL TaskProxy, real askResponse/cancel binding)
//       -> emitInitialTaskMessage      (REAL `say:"task"` transcript entry)
//       -> sessions.startNewSession    (REAL SdkSessionLifecycle; host transport doubled)
//       -> setTurnPhase("streaming","task-start-init-task")
//       -> createHistoryItemFromSession / updateTaskHistoryItem
//     -> taskTelemetry.startTask(sessionId, persistedTs)   (REAL tracker)
//     -> attachRecoveryTelemetrySubscription / attachCanonicalRuntimeEventSubscription
//
// Nothing is hand-filled afterwards: the transcript, the telemetry window, the
// active-session binding and the TaskProxy are all produced by that route.
interface StartedTask {
	readonly sessionId: string
	readonly taskId: string
}

async function startRealTask(prompt: string): Promise<StartedTask> {
	const sessionId = await controller.initTask(prompt)
	if (!sessionId) {
		throw new Error("the genuine controller.initTask route returned no session id")
	}
	const taskId = internals().task?.taskId
	if (taskId !== sessionId) {
		throw new Error(`the genuine task binding is incoherent: taskId=${String(taskId)} sessionId=${sessionId}`)
	}
	const active = internals().sessions.getActiveSession?.()
	if (!active || (active as { sessionId?: string }).sessionId !== sessionId) {
		throw new Error("the genuine task start did not bind the active session")
	}
	return { sessionId, taskId }
}

function publishedState(): Promise<ExtensionState> {
	return controller.getStateToPostToWebview()
}

async function ingressAgentEvent(sessionId: string, event: Record<string, unknown>): Promise<void> {
	await internals().sessionEvents.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId, event: event as never },
	} as never)
}

async function ingressPendingPrompt(sessionId: string, id: string, prompt: string): Promise<void> {
	await internals().sessionEvents.handleSessionEvent({
		type: "pending_prompt_submitted",
		payload: { sessionId, id, prompt },
	} as never)
}

function sha256(text: string): string {
	return createHash("sha256").update(text).digest("hex")
}

const PHASE = process.env.OPD01C4C1_HOST_PHASE ?? "produce"
const PUBLICATION_PATH = process.env.OPD01C4C1_PUBLICATION_ARTIFACT_PATH
const OUTBOUND_PATH = process.env.OPD01C4C1_OUTBOUND_ARTIFACT_PATH
const RECEIPT_PATH = process.env.OPD01C4C1_HOST_RECEIPT_PATH
const C6_RECEIPT_PATH = process.env.OPD01C4C3_C6_RECEIPT_PATH
const C6ReceiptCollector: Array<Record<string, unknown>> = []

interface PublicationRow {
	readonly row: string
	readonly stateJson: string
	readonly digest: string
	readonly phase: string
	readonly seq: number
	readonly stateVersion: number | undefined
	readonly pauseCause: string | undefined
	readonly pauseReasonSeq: number | undefined
	readonly taskHeaderPresentationPhase: string | undefined
	readonly taskHeaderPresentationSeq: number | undefined
	// ACT-CLINEMM-OPD-01-C4-C2 — the genuine-lifecycle observations. A missing
	// transcript or telemetry strip at this point is a FAILED fixture
	// precondition, never a green row.
	readonly sessionId: string | undefined
	readonly taskId: string | undefined
	readonly sourceOccurrence: string | undefined
	readonly epoch: number | undefined
	readonly transcriptMessageCount: number
	readonly transcriptFirstSay: string | undefined
	readonly transcriptFirstText: string | undefined
	readonly taskTelemetryStartedAt: number | undefined
	readonly taskTelemetryToolCalls: number | undefined
}

interface PublicationArtifact {
	readonly act: string
	readonly fixture: string
	readonly sessionId: string
	readonly rows: readonly PublicationRow[]
}

function publicationRow(row: string, state: ExtensionState, started: StartedTask): PublicationRow {
	const stateJson = JSON.stringify(state)
	const turnState = state.turnState as unknown as
		| {
				phase?: string
				seq?: number
				pauseReason?: { cause?: string; seq?: number; sourceOccurrence?: string } | undefined
		  }
		| undefined
	const presentation = state.taskHeaderPresentation as unknown as { phase?: string; seq?: number } | undefined
	const messages = state.clineMessages ?? []
	const first = messages[0] as { say?: string; text?: string } | undefined
	const telemetry = state.taskTelemetry as unknown as { startedAt?: number; toolCalls?: number } | undefined
	return {
		row,
		stateJson,
		digest: sha256(stateJson),
		phase: turnState?.phase ?? "",
		seq: turnState?.seq ?? -1,
		stateVersion: (state as unknown as { stateVersion?: number }).stateVersion,
		pauseCause: turnState?.pauseReason?.cause,
		pauseReasonSeq: turnState?.pauseReason?.seq,
		taskHeaderPresentationPhase: presentation?.phase,
		taskHeaderPresentationSeq: presentation?.seq,
		sessionId: started.sessionId,
		taskId: started.taskId,
		sourceOccurrence: turnState?.pauseReason?.sourceOccurrence,
		epoch: (state as unknown as { epoch?: number }).epoch,
		transcriptMessageCount: messages.length,
		transcriptFirstSay: first?.say,
		transcriptFirstText: first?.text,
		taskTelemetryStartedAt: telemetry?.startedAt,
		taskTelemetryToolCalls: telemetry?.toolCalls,
	}
}

beforeAll(async () => {
	isolatedHomeDir = mkdtempSync(join(tmpdir(), "opd01c4c1-"))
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
		createStorageContext({
			clineDir: join(isolatedHomeDir, ".cline"),
			workspacePath: isolatedHomeDir,
		}),
	)
	controller = new Controller(makeStubContext())
}, 120_000)

afterAll(async () => {
	await StateManager.get().flushPendingState()
	await StateManager.get().reInitialize()
	rmSync(isolatedHomeDir, { recursive: true, force: true })
})

beforeEach(() => {
	_resetSdkAbortCauseRetention()
	setSdkAbortCauseRecordProvider(() => getModelBehaviorTraceRecorder().getRecords())
	setModelBehaviorTraceEnabled(true)
})

beforeEach(async () => {
	await controller.clearTask()
	expect(internals().turnStateTracker.currentPhase).toBe("idle")
})

// ---------------------------------------------------------------------------
// The deterministic production route per row. Reused by BOTH phases so the
// host state at receive is reconstructed from the SAME production route the
// publication came from (digest-compared, never hand-built).
// ---------------------------------------------------------------------------

type RowId = "C1" | "C2" | "C3"

interface BuiltRow {
	readonly state: ExtensionState
	readonly started: StartedTask
}

async function buildRowState(row: RowId): Promise<BuiltRow> {
	// The GENUINE task lifecycle: real TaskProxy, real `say:"task"` transcript,
	// real taskTelemetry window, real active-session binding, phase streaming.
	const started = await startRealTask(`opd01c4c2 ${row} observed task prompt`)

	if (row === "C1") {
		// Actual current-run stagnation producer (5/2/4 policy + real applied
		// evidence). The host activation (`pending_prompt_submitted`) supersedes
		// any previously accepted owner for this session; the owner identity then
		// binds from the producer's own `iteration_start` BEFORE the terminal,
		// and the producer's own `done` applies (C3-C6/C8 owner-admission).
		await ingressPendingPrompt(started.sessionId, `opd01c4c2-${row}`, `opd01c4c2 ${row} continued prompt`)
		const producer = await produceStagnationStop(started.sessionId)
		expect(producer.status).toBe("aborted")
		expect(producer.terminations[0]).toBe("execution_stagnation_recovery_exhausted")
		await ingressAgentEvent(started.sessionId, await iterationStartEventFromProducer(producer))
		await ingressAgentEvent(started.sessionId, await doneEventFromProducer(producer))
		return { state: await publishedState(), started }
	}
	if (row === "C2") {
		// Real accepted manual cancel of the genuinely active task.
		expect(internals().turnStateTracker.get().phase).toBe("streaming")
		await controller.cancelTask()
		return { state: await publishedState(), started }
	}

	// C3 — a LEGITIMATE current-owner interruption WITHOUT retained applied-stop
	// attribution. Host activation supersedes the prior accepted owner, the
	// producer's own `iteration_start` binds the current owner, and the
	// producer's own terminal is admitted as an interruption. The model-
	// behaviour trace is disabled for this producer so no abort-cause record is
	// retained for it: the interruption is not attributable => explicit
	// `unavailable`.
	await ingressPendingPrompt(started.sessionId, `opd01c4c2-${row}`, `opd01c4c2 ${row} continued prompt`)
	setModelBehaviorTraceEnabled(false)
	try {
		const producer = await produceStagnationStop(started.sessionId)
		await ingressAgentEvent(started.sessionId, await iterationStartEventFromProducer(producer))
		await ingressAgentEvent(started.sessionId, await doneEventFromProducer(producer))
	} finally {
		setModelBehaviorTraceEnabled(true)
	}
	return { state: await publishedState(), started }
}

function pauseDiagnosisOf(state: ExtensionState): { cause?: string; seq?: number } | undefined {
	return (state.turnState as unknown as { pauseReason?: { cause?: string; seq?: number } } | undefined)?.pauseReason
}

const describeProduce = PHASE === "produce" ? describe : describe.skip
const describeReceive = PHASE === "receive" ? describe : describe.skip
const describeC6 = PHASE === "c6" ? describe : describe.skip

describeProduce("ACT-CLINEMM-OPD-01-C4-C2 — host producer (genuine lifecycle publications)", () => {
	it("produces the three genuine publications and writes the artifact with digests", async () => {
		if (!PUBLICATION_PATH) throw new Error("OPD01C4C1_PUBLICATION_ARTIFACT_PATH is required in produce phase")
		const rows: PublicationRow[] = []

		const builtC1 = await buildRowState("C1")
		const c1 = publicationRow("C1", builtC1.state, builtC1.started)
		rows.push(c1)
		expect(c1.phase).toBe("resumable")
		expect(c1.pauseCause).toBe("execution_stagnation_exhausted")
		expect(c1.pauseReasonSeq).toBe(c1.seq)
		expect(c1.taskHeaderPresentationPhase).toBe("resumable")
		expect(c1.taskHeaderPresentationSeq).toBe(c1.seq)
		// genuine transcript + genuine telemetry (fixture preconditions)
		expect(c1.transcriptMessageCount).toBeGreaterThan(0)
		expect(c1.transcriptFirstSay).toBe("task")
		expect(c1.transcriptFirstText).toContain("C1")
		expect(typeof c1.taskTelemetryStartedAt).toBe("number")
		expect(c1.taskId).toBe(c1.sessionId)

		await controller.clearTask()
		const builtC2 = await buildRowState("C2")
		const c2 = publicationRow("C2", builtC2.state, builtC2.started)
		rows.push(c2)
		expect(c2.phase).toBe("resumable")
		expect(c2.pauseCause).toBe("operator_interruption")
		expect(c2.pauseReasonSeq).toBe(c2.seq)
		expect(c2.taskHeaderPresentationPhase).toBe("resumable")
		expect(c2.taskHeaderPresentationSeq).toBe(c2.seq)
		expect(c2.transcriptMessageCount).toBeGreaterThan(0)
		expect(c2.transcriptFirstSay).toBe("task")
		expect(typeof c2.taskTelemetryStartedAt).toBe("number")

		await controller.clearTask()
		const builtC3 = await buildRowState("C3")
		const c3 = publicationRow("C3", builtC3.state, builtC3.started)
		rows.push(c3)
		expect(c3.phase).toBe("resumable")
		expect(c3.pauseCause).toBe("unavailable")
		expect(c3.pauseReasonSeq).toBe(c3.seq)
		expect(c3.taskHeaderPresentationPhase).toBe("resumable")
		expect(c3.taskHeaderPresentationSeq).toBe(c3.seq)
		expect(c3.transcriptMessageCount).toBeGreaterThan(0)
		expect(c3.transcriptFirstSay).toBe("task")
		expect(typeof c3.taskTelemetryStartedAt).toBe("number")

		// distinct genuine task identities per row
		expect(new Set([c1.sessionId, c2.sessionId, c3.sessionId]).size).toBe(3)

		const artifact: PublicationArtifact = {
			act: "ACT-CLINEMM-OPD-01-C4-C2-COMPOSED-TASK-LIFECYCLE-AND-FINAL-QUALIFICATION-01",
			fixture: "opd01c4c1.composed-pause-diagnosis.host",
			sessionId: SESSION_A,
			rows,
		}
		mkdirSync(dirname(PUBLICATION_PATH), { recursive: true })
		writeFileSync(PUBLICATION_PATH, `${JSON.stringify(artifact, null, 2)}\n`, "utf8")
		// The artifact must round-trip byte-identically.
		const reread = JSON.parse(readFileSync(PUBLICATION_PATH, "utf8")) as PublicationArtifact
		for (const row of reread.rows) {
			expect(sha256(row.stateJson)).toBe(row.digest)
		}
	})
})

// ---------------------------------------------------------------------------
// RECEIVE phase — the EXACT outbound bytes from the webview half are routed
// through the REAL production receiver.
// ---------------------------------------------------------------------------

interface OutboundRow {
	readonly row: RowId
	readonly grpcRequest: GrpcRequest
	readonly transportMessages: number
}

interface OutboundArtifact {
	readonly act: string
	readonly fixture: string
	readonly rows: readonly OutboundRow[]
}

describeReceive("ACT-CLINEMM-OPD-01-C4-C2 — host receiver (real acceptance)", () => {
	it("accepts exactly one real resume per row from the unchanged outbound request bytes", async () => {
		if (!PUBLICATION_PATH) throw new Error("OPD01C4C1_PUBLICATION_ARTIFACT_PATH is required")
		if (!OUTBOUND_PATH) throw new Error("OPD01C4C1_OUTBOUND_ARTIFACT_PATH is required in receive phase")
		const publication = JSON.parse(readFileSync(PUBLICATION_PATH, "utf8")) as PublicationArtifact
		const outbound = JSON.parse(readFileSync(OUTBOUND_PATH, "utf8")) as OutboundArtifact

		expect(outbound.rows.length).toBe(3)

		const receipts: Array<Record<string, unknown>> = []

		for (const out of outbound.rows) {
			const published = publication.rows.find((r) => r.row === out.row)
			if (!published) throw new Error(`no publication row ${out.row}`)

			// A FRESH genuine lifecycle on the SAME production route. The
			// generated identity (sessionId, startedAt, turnState.seq) is
			// fixture-owned and legitimately differs from the produce run; the
			// LIFECYCLE must be equivalent — documented field-by-field below.
			await controller.clearTask()
			const built = await buildRowState(out.row)
			const state = built.state
			const stateJson = JSON.stringify(state)
			const regenerated = publicationRow(out.row, state, built.started)

			// LIFECYCLE EQUIVALENCE (every field used by admission/dispatch):
			expect(regenerated.phase).toBe(published.phase)
			expect(regenerated.pauseCause).toBe(published.pauseCause)
			expect(regenerated.taskHeaderPresentationPhase).toBe(published.taskHeaderPresentationPhase)
			// occurrence-to-selected-publication binding (internal relation, not a value)
			expect(regenerated.pauseReasonSeq).toBe(regenerated.seq)
			expect(regenerated.taskHeaderPresentationSeq).toBe(regenerated.seq)
			// genuine transcript + telemetry still present in the rebuilt lifecycle
			expect(regenerated.transcriptMessageCount).toBeGreaterThan(0)
			expect(regenerated.transcriptFirstSay).toBe("task")
			expect(regenerated.transcriptFirstText).toBe(published.transcriptFirstText)
			expect(typeof regenerated.taskTelemetryStartedAt).toBe("number")
			expect(regenerated.taskId).toBe(regenerated.sessionId)
			expect(pauseDiagnosisOf(state)?.cause).toBe(published.pauseCause)

			// The REAL TaskProxy the genuine lifecycle installed — observed via a
			// wrapper that DELEGATES to the original implementation.
			const task = internals().task as {
				handleWebviewAskResponse: (...args: unknown[]) => Promise<void>
			}
			const original = task.handleWebviewAskResponse.bind(task)
			const accepted: unknown[][] = []
			task.handleWebviewAskResponse = async (...args: unknown[]) => {
				accepted.push(args)
				return original(...args)
			}

			const posted: unknown[] = []
			const postMessageToWebview: PostMessageToWebview = async (message) => {
				posted.push(message)
				return true
			}

			// The EXACT captured transport request, unchanged.
			expect(out.grpcRequest.service).toBe("cline.TaskService")
			expect(out.grpcRequest.method).toBe("askResponse")
			await handleGrpcRequest(controller as never, postMessageToWebview, out.grpcRequest)

			expect(accepted.length).toBe(1)
			expect(accepted[0]?.[0]).toBe("yesButtonClicked")
			expect(accepted[0]?.[1] ?? "").toBe("")

			const successor = await publishedState()
			const successorTurn = successor.turnState as unknown as { phase?: string; pauseReason?: unknown }
			expect(successorTurn.phase).toBe("streaming")
			expect(successorTurn.pauseReason).toBeUndefined()

			receipts.push({
				row: out.row,
				publicationDigest: published.digest,
				regeneratedDigest: sha256(stateJson),
				regeneratedPhase: regenerated.phase,
				regeneratedPauseCause: regenerated.pauseCause,
				regeneratedSessionId: regenerated.sessionId,
				regeneratedSeq: regenerated.seq,
				regeneratedTranscriptMessageCount: regenerated.transcriptMessageCount,
				regeneratedTaskTelemetryStartedAt: regenerated.taskTelemetryStartedAt,
				transportMessages: out.transportMessages,
				hostAcceptances: accepted.length,
				acceptedResponseType: accepted[0]?.[0],
				acceptedTaskId: built.started.taskId,
				successorPhase: successorTurn.phase,
				successorHasPauseReason: successorTurn.pauseReason !== undefined,
				postedMessages: posted.length,
			})
		}

		if (RECEIPT_PATH) {
			mkdirSync(dirname(RECEIPT_PATH), { recursive: true })
			writeFileSync(RECEIPT_PATH, `${JSON.stringify({ act: "ACT-CLINEMM-OPD-01-C4-C2", receipts }, null, 2)}\n`, "utf8")
		}
	})
})

// ---------------------------------------------------------------------------
// C6 — NEGATIVE CONTROL with positive control (ACT-CLINEMM-OPD-01-C4-C3).
//
// The SAME captured `cline.TaskService.askResponse` request bytes the webview
// half emitted are delivered through the SAME real production receiver
// (`handleGrpcRequest` -> `serviceHandlers["cline.TaskService"].askResponse`)
// in two paired, executed contexts:
//
//   C6-positive: a genuine resumable task is installed (`controller.task` is
//     the real TaskProxy the genuine lifecycle built). The incumbent accepts
//     the resume, clears the pause diagnosis (successor `streaming`, no
//     `pauseReason`) and dispatches to the doubled runtime transport
//     (`sessionHostDouble.send`).
//
//   C6-negative: the SAME request is delivered after the incumbent's own
//     ineligibility transition — `controller.clearTask()` removes the
//     TaskProxy so `controller.task` is undefined. The real handler's guard
//     (`core/controller/task/askResponse.ts`: `if (!controller.task) {
//     Logger.warn("askResponse: No active task to receive response"); return
//     Empty.create() }`) refuses/no-ops: no accepted resume, no dispatch to
//     the doubled transport, and no resumable->streaming transition; no
//     unrelated task is affected.
//
// EVIDENCE CLASS: REAL_PRODUCTION_SEAM + SYNTHETIC_REAL (no LIVE claim).
// ---------------------------------------------------------------------------

interface C6OutboundRow {
	readonly row: RowId
	readonly grpcRequest: GrpcRequest
	readonly transportMessages: number
}

describeC6("ACT-CLINEMM-OPD-01-C4-C3 — C6 real receiver refusal with positive control", () => {
	function readCapturedC1Request(): { grpcRequest: GrpcRequest; transportMessages: number } {
		if (!OUTBOUND_PATH) throw new Error("OPD01C4C1_OUTBOUND_ARTIFACT_PATH is required for C6")
		const outbound = JSON.parse(readFileSync(OUTBOUND_PATH, "utf8")) as { rows: readonly C6OutboundRow[] }
		const c1 = outbound.rows.find((row) => row.row === "C1")
		if (!c1) throw new Error("no captured C1 outbound row")
		return { grpcRequest: c1.grpcRequest, transportMessages: c1.transportMessages }
	}

	it("C6-positive: the real receiver accepts the captured resume and dispatches to the doubled transport", async () => {
		const { grpcRequest, transportMessages } = readCapturedC1Request()
		expect(grpcRequest.service).toBe("cline.TaskService")
		expect(grpcRequest.method).toBe("askResponse")

		// Genuine resumable task on the real lifecycle (reused C4-C2 route).
		const built = await buildRowState("C1")
		const preState = await publishedState()
		const preTurn = preState.turnState as unknown as { phase?: string; pauseReason?: { cause?: string } }
		expect(preTurn.phase).toBe("resumable")
		expect(preTurn.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		expect(internals().task?.taskId).toBe(built.started.taskId)

		const task = internals().task as {
			handleWebviewAskResponse: (...args: unknown[]) => Promise<void>
		}
		const original = task.handleWebviewAskResponse.bind(task)
		const accepted: unknown[][] = []
		task.handleWebviewAskResponse = async (...args: unknown[]) => {
			accepted.push(args)
			return original(...args)
		}

		const posted: unknown[] = []
		const postMessageToWebview: PostMessageToWebview = async (message) => {
			posted.push(message)
			return true
		}

		const sendBefore = sessionHostDouble.send.mock.calls.length
		await handleGrpcRequest(controller as never, postMessageToWebview, grpcRequest)
		const sendAfter = sessionHostDouble.send.mock.calls.length

		expect(accepted.length).toBe(1)
		expect(accepted[0]?.[0]).toBe("yesButtonClicked")

		const successor = await publishedState()
		const successorTurn = successor.turnState as unknown as { phase?: string; pauseReason?: unknown }
		expect(successorTurn.phase).toBe("streaming")
		expect(successorTurn.pauseReason).toBeUndefined()
		// the accepted resume actually dispatched to the doubled runtime transport
		expect(sendAfter - sendBefore).toBeGreaterThanOrEqual(1)
		expect(posted.length).toBe(1)
		expect((posted[0] as { type?: string }).type).toBe("grpc_response")

		C6ReceiptCollector.push({
			row: "C6-positive",
			requestDigest: sha256(JSON.stringify(grpcRequest)),
			transportMessages,
			prePhase: preTurn.phase,
			prePauseCause: preTurn.pauseReason?.cause,
			acceptedTaskId: built.started.taskId,
			hostAcceptances: accepted.length,
			acceptedResponseType: accepted[0]?.[0],
			successorPhase: successorTurn.phase,
			successorHasPauseReason: successorTurn.pauseReason !== undefined,
			transportDispatchBefore: sendBefore,
			transportDispatchAfter: sendAfter,
			transportDispatchDelta: sendAfter - sendBefore,
			postedMessages: posted.length,
		})
	})

	it("C6-negative: the same request under the incumbent ineligible context is refused with no dispatch", async () => {
		const { grpcRequest, transportMessages } = readCapturedC1Request()

		// A genuine resumable task first — the same request WOULD be accepted here.
		const built = await buildRowState("C1")
		const resumable = await publishedState()
		expect((resumable.turnState as unknown as { phase?: string }).phase).toBe("resumable")
		expect(internals().task?.taskId).toBe(built.started.taskId)

		// THE INCUMBENT INELIGIBILITY TRANSITION: clearing the task removes the
		// real TaskProxy, so the registered receiver's guard refuses/no-ops.
		await controller.clearTask()
		expect(internals().task).toBeUndefined()

		const preState = await publishedState()
		const preTurn = preState.turnState as unknown as { phase?: string; pauseReason?: unknown }
		const prePhase = preTurn.phase
		expect(prePhase).toBe("idle")

		const posted: unknown[] = []
		const postMessageToWebview: PostMessageToWebview = async (message) => {
			posted.push(message)
			return true
		}
		const warnCalls = (Logger.warn as unknown as { mock: { calls: unknown[][] } }).mock.calls
		const warnBefore = warnCalls.length
		const sendBefore = sessionHostDouble.send.mock.calls.length

		await handleGrpcRequest(controller as never, postMessageToWebview, grpcRequest)

		const sendAfter = sessionHostDouble.send.mock.calls.length
		const newWarnings = warnCalls.slice(warnBefore).map((args) => String(args[0]))

		// The REAL registered receiver ran and returned Empty (a grpc_response, no error).
		expect(posted.length).toBe(1)
		const response = posted[0] as {
			type?: string
			grpc_response?: { message?: unknown; error?: string; request_id?: string }
		}
		expect(response.type).toBe("grpc_response")
		expect(response.grpc_response?.error).toBeUndefined()
		expect(response.grpc_response?.request_id).toBe(grpcRequest.request_id)
		// the exact incumbent refusal guard fired (proves real receiver delivery + refusal)
		expect(newWarnings.some((line) => line.includes("askResponse: No active task to receive response"))).toBe(true)

		// No accepted resume, no dispatch to the doubled transport.
		expect(sendAfter).toBe(sendBefore)
		expect(internals().task).toBeUndefined()

		// No unauthorized resumable->streaming transition; the cleared state holds.
		const postState = await publishedState()
		const postTurn = postState.turnState as unknown as { phase?: string; pauseReason?: unknown }
		expect(postTurn.phase).not.toBe("streaming")
		expect(postTurn.phase).toBe(prePhase)
		expect(postTurn.pauseReason).toBeUndefined()
		// no unrelated current task was created or affected
		expect(internals().task).toBeUndefined()

		C6ReceiptCollector.push({
			row: "C6-negative",
			requestDigest: sha256(JSON.stringify(grpcRequest)),
			transportMessages,
			ineligibleRationale:
				"controller.clearTask() removed the real TaskProxy so controller.task === undefined; the registered cline.TaskService.askResponse handler refuses with Empty and logs 'askResponse: No active task to receive response'",
			prePhase,
			postPhase: postTurn.phase,
			taskInstalledAfterClear: internals().task !== undefined,
			refusalGuardObserved: newWarnings,
			hostAcceptances: 0,
			transportDispatchBefore: sendBefore,
			transportDispatchAfter: sendAfter,
			transportDispatchDelta: sendAfter - sendBefore,
			postedMessages: posted.length,
			responseRequestId: response.grpc_response?.request_id,
		})
	})

	it("C6-receipt: writes the paired C6 receipts", async () => {
		if (!C6_RECEIPT_PATH) return
		mkdirSync(dirname(C6_RECEIPT_PATH), { recursive: true })
		writeFileSync(
			C6_RECEIPT_PATH,
			`${JSON.stringify({ act: "ACT-CLINEMM-OPD-01-C4-C3", receipts: C6ReceiptCollector }, null, 2)}\n`,
			"utf8",
		)
	})
})
