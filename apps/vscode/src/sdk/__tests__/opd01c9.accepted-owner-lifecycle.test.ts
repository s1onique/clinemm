/**
 * ACT-CLINEMM-OPD-01-C9-ACCEPTED-OWNER-LIFECYCLE-AND-TERMINAL-LIVENESS-01.
 *
 * RED-first causal witness for the incident:
 *
 *   A real SDK execution occurrence ended with applied stagnation termination,
 *   but the coordinator REJECTED its exact-identity terminal event because its
 *   accepted owner was ANOTHER occurrence (a predecessor). The task stayed
 *   Working (stale `streaming`) despite an idle inference server.
 *
 * The causal route is the GENUINE new-task activation producer
 * `SdkTaskStartCoordinator.initTask` (writer `task-start-init-task`), which
 * sets the turn phase to `streaming` and sends the first prompt directly
 * (`fireAndForgetSend`) — it NEVER emits `pending_prompt_submitted`, the ONLY
 * site that calls the coordinator's `supersedeAcceptedOwner`. On a reused
 * `SdkController`/coordinator the predecessor task's `acceptedOwnerRunId`
 * therefore survives into the successor task. The successor's own independent
 * `iteration_start` cannot rebind (a bound owner rejects a differing run), and
 * the successor's authentic terminal is rejected by the admission fence
 * (`isTerminalOccurrenceAuthorized`), leaving the lifecycle stuck in
 * `streaming`.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM + SYNTHETIC_REAL (NOT LIVE).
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

// ============================================================================
// vi.mock — the SAME proven external-boundary mock set as the C9/C4-C1 routes.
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

// The SDK session-transport double (only external boundary doubled).
const sessionHostDouble = vi.hoisted(() => ({
	start: vi.fn(async (input: { config?: { sessionId?: string } }) => ({
		sessionId: input?.config?.sessionId ?? "opd01c9-session",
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
	hasRunningBackgroundJobForOwner: vi.fn(() => false),
	readMessages: vi.fn(async () => []),
}))

vi.mock("../vscode-session-host", () => ({
	VscodeSessionHost: {
		create: vi.fn(async () => sessionHostDouble),
		isBackgroundJobActive: vi.fn(() => false),
	},
}))

// ============================================================================
// Imports placed AFTER vi.mock so the mocked versions resolve.
// ============================================================================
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

interface ProducerResult {
	readonly status: string
	readonly runId: string
	readonly runtimeEvents: readonly AgentRuntimeEvent[]
}

async function produceStagnationStop(sessionId: string, maxRounds = 40): Promise<ProducerResult> {
	const steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent>> = []
	for (let index = 0; index < maxRounds; index += 1) steps.push(inspectRound(`call-${index}`, "read_files"))
	steps.push(finishRound)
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
				const decision = decideExecutionStagnationTermination(observation, PRODUCTION_POLICY)
				return decision.kind === "terminate" ? { terminate: true as const, reason: decision.reason } : undefined
			},
		},
	})
	runtime.subscribe((event) => runtimeEvents.push(event as unknown as AgentRuntimeEvent))
	const result = await runtime.run("Read the file until the stagnation authority stops the run.")
	return { status: result.status, runId: result.runId, runtimeEvents }
}

async function doneEventFromProducer(producer: ProducerResult): Promise<Record<string, unknown>> {
	const Adapter = await loadRuntimeEventAdapter()
	const adapter = new Adapter()
	let done: Record<string, unknown> | undefined
	for (const event of producer.runtimeEvents) {
		if (event.type !== "run-finished") continue
		for (const legacy of adapter.translate(event as never)) {
			if (legacy.type === "done") done = legacy
		}
	}
	if (!done) throw new Error("the producer emitted no translatable run-finished event")
	return done
}

async function iterationStartEventFromProducer(producer: ProducerResult): Promise<Record<string, unknown>> {
	const Adapter = await loadRuntimeEventAdapter()
	const adapter = new Adapter()
	for (const event of producer.runtimeEvents) {
		if (event.type !== "turn-started") continue
		for (const legacy of adapter.translate(event as never)) {
			if (legacy.type === "iteration_start") return legacy
		}
	}
	throw new Error("the producer emitted no translatable turn-started event")
}

// ---------------------------------------------------------------------------
// REAL SdkController harness — the ONLY mocked boundary is the VSCode host.
// ---------------------------------------------------------------------------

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
		reevaluateDeferredContinuation?: () => void
		reevaluateDeferredCompletionBarrier?: () => Promise<void>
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
	messageTranslatorState: {
		getMinter: () => { epoch: number }
		wasTurnInterrupted: () => boolean
		turnInterruptedOccurrence: () => string | undefined
	}
	task?: { taskId?: string }
}

function internals(controller: Controller): ControllerInternals {
	return controller as unknown as ControllerInternals
}

interface StartedTask {
	readonly sessionId: string
	readonly taskId: string
}

async function startRealTask(controller: Controller, prompt: string): Promise<StartedTask> {
	const sessionId = await controller.initTask(prompt)
	if (!sessionId) throw new Error("the genuine controller.initTask route returned no session id")
	const taskId = internals(controller).task?.taskId
	if (taskId !== sessionId) {
		throw new Error(`the genuine task binding is incoherent: taskId=${String(taskId)} sessionId=${sessionId}`)
	}
	const active = internals(controller).sessions.getActiveSession?.()
	if (!active || (active as { sessionId?: string }).sessionId !== sessionId) {
		throw new Error("the genuine task start did not bind the active session")
	}
	return { sessionId, taskId }
}

function publishedState(controller: Controller): Promise<ExtensionState> {
	return controller.getStateToPostToWebview()
}

async function ingressAgentEvent(controller: Controller, sessionId: string, event: Record<string, unknown>): Promise<void> {
	await internals(controller).sessionEvents.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId, event: event as never },
	} as never)
}

function boundary(controller: Controller): { phase: string; pauseReason?: any; seq: number; writerId: string | undefined } {
	const t = internals(controller).turnStateTracker.get()
	return {
		phase: t.phase,
		pauseReason: t.pauseReason,
		seq: t.seq,
		writerId: internals(controller).turnStateTracker.currentWriterId,
	}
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

beforeAll(async () => {
	isolatedHomeDir = mkdtempSync(join(tmpdir(), "opd01c9-"))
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
	_resetSdkAbortCauseRetention()
	setSdkAbortCauseRecordProvider(() => getModelBehaviorTraceRecorder().getRecords())
	setModelBehaviorTraceEnabled(true)
})

describe("ACT-CLINEMM-OPD-01-C9 — L1 incident-shaped activation A→B on the reused controller (REAL_PRODUCTION_SEAM)", () => {
	it("L1: a legitimately activated current occurrence B (real initTask) with an authentic delivered stagnation terminal publishes its own terminal disposition instead of staying stranded in streaming", async () => {
		// ONE reused Controller/coordinator across two tasks (the incident shape).
		const c = new Controller(makeStubContext())

		// ---- Predecessor task A: genuinely started via initTask, bound by its
		// own independent runtime start identity. ----
		const startedA = await startRealTask(c, "task A predecessor prompt")
		const producerA = await produceStagnationStop(startedA.sessionId)
		expect(producerA.status).toBe("aborted")
		await ingressAgentEvent(c, startedA.sessionId, await iterationStartEventFromProducer(producerA))
		expect(authority(c).ownerRunId).toBe(producerA.runId)
		// Generation is monotonically advanced (activation supersession + bind);
		// its exact count is not part of the contract, only that it advanced.
		expect(authority(c).generation).toBeGreaterThan(0)
		// A's authentic terminal is admitted (owner matches A).
		await ingressAgentEvent(c, startedA.sessionId, await doneEventFromProducer(producerA))
		// A completed; the accepted owner persists as the incumbent predecessor.
		expect(authority(c).ownerRunId).toBe(producerA.runId)

		// ---- Successor task B: a FRESH task on the SAME reused controller via
		// the genuine initTask activation producer (writer task-start-init-task).
		// No pending_prompt_submitted is emitted by this route. ----
		const startedB = await startRealTask(c, "task B successor prompt")
		expect(startedB.sessionId).not.toBe(startedA.sessionId)

		// B is legitimately current at its activation boundary (phase streaming).
		expect(boundary(c).phase).toBe("streaming")
		expect(boundary(c).writerId).toBe("task-start-init-task")

		// B's own independent runtime start + authentic applied stagnation stop.
		const producerB = await produceStagnationStop(startedB.sessionId)
		expect(producerB.status).toBe("aborted")
		expect(producerB.runId).not.toBe(producerA.runId)
		await ingressAgentEvent(c, startedB.sessionId, await iterationStartEventFromProducer(producerB))

		// OBSERVE (do not assert yet — the RED must fail AFTER terminal delivery)
		// the state at the ACTUAL admission seam: which owner is accepted when B
		// is legitimately current, and what B tries to bind.
		const authorityAtBStart = authority(c)
		const boundaryBeforeTerminal = boundary(c)

		// B's authentic terminal (exact occurrence, applied stagnation stop):
		// the real formatter/terminal adapter translation of B's own run-finished.
		const doneB = await doneEventFromProducer(producerB)
		expect(doneB.type).toBe("done")
		expect(doneB.runId).toBe(producerB.runId)
		await ingressAgentEvent(c, startedB.sessionId, doneB)

		// ----- LOAD-BEARING ASSERTION AFTER TERMINAL DELIVERY -----
		// A legitimately activated current occurrence B, with an authentic
		// delivered stagnation terminal, MUST publish its own truthful terminal
		// disposition. Under the defect the terminal is rejected at admission and
		// the lifecycle stays stranded in `streaming` (stale Working).
		const state = await turnStateOf(c)
		expect(state.phase).toBe("resumable")
		expect(state.cause).toBe("execution_stagnation_exhausted")
		expect(state.sourceOccurrence).toBe(producerB.runId)

		// Successor integrity: the accepted owner is now B, and B's own start
		// bound (not the predecessor). These are observed at the seam; the
		// load-bearing RED assertion above fails first under the defect.
		const authorityAfterTerminal = authority(c)
		expect(authorityAfterTerminal.ownerRunId).toBe(producerB.runId)
		// Evidence-only: the pre-terminal discriminator observations (which
		// owner was accepted when B started, and the streaming phase writer).
		expect(authorityAtBStart.ownerRunId).toBe(producerB.runId)
		expect(boundaryBeforeTerminal.writerId).toBe("task-start-init-task")
	})

	it("L2: a same-run repeated iteration (mid-run) does not spuriously supersede/advance authority or rebind the accepted owner", async () => {
		const c = new Controller(makeStubContext())
		const started = await startRealTask(c, "task L2 repeated iterations prompt")
		const producer = await produceStagnationStop(started.sessionId)
		const startEvent = await iterationStartEventFromProducer(producer)
		await ingressAgentEvent(c, started.sessionId, startEvent)
		const afterFirst = authority(c)
		expect(afterFirst.ownerRunId).toBe(producer.runId)
		expect(afterFirst.pendingStart).toBe(false)
		// A repeated SAME-run iteration (mid-run) must not advance generation or
		// clear/rebind the incumbent accepted owner.
		await ingressAgentEvent(c, started.sessionId, startEvent)
		const afterRepeat = authority(c)
		expect(afterRepeat.ownerRunId).toBe(producer.runId)
		expect(afterRepeat.generation).toBe(afterFirst.generation)
		expect(afterRepeat.pendingStart).toBe(false)
	})

	it("S3 (SYNTHETIC_REAL adversarial): after a legitimate B terminal, a delayed predecessor A start/terminal replay cannot revoke B's accepted owner or lifecycle", async () => {
		const c = new Controller(makeStubContext())
		const startedA = await startRealTask(c, "task S3 predecessor A prompt")
		const producerA = await produceStagnationStop(startedA.sessionId)
		const startA = await iterationStartEventFromProducer(producerA)
		const doneA = await doneEventFromProducer(producerA)
		await ingressAgentEvent(c, startedA.sessionId, startA)
		await ingressAgentEvent(c, startedA.sessionId, doneA)

		const startedB = await startRealTask(c, "task S3 successor B prompt")
		const producerB = await produceStagnationStop(startedB.sessionId)
		await ingressAgentEvent(c, startedB.sessionId, await iterationStartEventFromProducer(producerB))
		await ingressAgentEvent(c, startedB.sessionId, await doneEventFromProducer(producerB))
		expect(authority(c).ownerRunId).toBe(producerB.runId)
		const stateB = await turnStateOf(c)
		expect(stateB.phase).toBe("resumable")
		expect(stateB.sourceOccurrence).toBe(producerB.runId)

		// Delayed/duplicate predecessor A start + terminal replay on B's session.
		await ingressAgentEvent(c, startedB.sessionId, startA)
		await ingressAgentEvent(c, startedB.sessionId, doneA)
		expect(authority(c).ownerRunId).toBe(producerB.runId)
		const stateAfter = await turnStateOf(c)
		expect(stateAfter.phase).toBe("resumable")
		expect(stateAfter.sourceOccurrence).toBe(producerB.runId)
	})
})
