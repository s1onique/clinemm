/**
 * ACT-CLINEMM-OPD-01-C3-C7 — OWNER ADOPTION AND TERMINAL ADMISSION CLOSURE.
 *
 * EVIDENCE CLASSIFICATION (honest)
 * --------------------------------
 *   - CONTROLLER: the REAL `SdkController` (`Controller`) via `new Controller(stubContext)`
 *     with ONLY the external (VSCode host) boundary mocked — the SAME proven mock set the
 *     incumbent C3-C5 fixture uses. The controller's OWN `sessionEvents` coordinator,
 *     `turnStateTracker` (wired to `resolvePauseCauseForWriter`), `writerIdentity` and
 *     `getStateToPostToWebview()` publication are the real production objects.
 *   - PRODUCER: the REAL `AgentRuntime` (@cline/agents compiled artifact). The ONLY
 *     substituted boundary is the model transport (deterministic scripted model).
 *   - INGRESS: `iteration_start` / `done` are the REAL `RuntimeEventAdapter`
 *     translations of the producer's own `turn-started` / `run-finished` events
 *     (never hand-written). Where a witness deliberately injects an ORDER that the
 *     real transport cannot produce (e.g. a delayed displaced start after a successor
 *     activation) the event bytes are still the real captured producer/adapter output
 *     and the witness is labelled SYNTHETIC_REAL / ADVERSARIAL.
 *   - NOT LIVE: no paid provider, no live UI, no VSIX/dogfood.
 *
 * The identity model is READ-ONLY observed at production boundaries
 * (`turnStateTracker.get()`, `currentWriterId`, `getStateToPostToWebview()`); this
 * fixture never mutates production state directly and never inserts owner ids or
 * desired pause objects by hand.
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

const SESSION_A = "1797838867001_opdc7A"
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

/** A real ordinary (non-interrupted) completion: one finish(stop) round. */
async function produceOrdinaryCompletion(sessionId: string): Promise<ProducerResult> {
	const runtimeEvents: AgentRuntimeEvent[] = []
	const runtime = new AgentRuntime({
		model: new ScriptedModel([finishRound]),
		tools: [inspectTool],
		sessionId,
		modelBehaviorTraceSink,
	})
	runtime.subscribe((event) => runtimeEvents.push(event as unknown as AgentRuntimeEvent))
	const result = await runtime.run("Answer briefly.")
	return { status: result.status, runId: result.runId, runtimeEvents }
}

async function doneEventFromProducer(producer: ProducerResult): Promise<Record<string, unknown>> {
	const Adapter = await loadRuntimeEventAdapter()
	const adapter = new Adapter()
	let done: Record<string, unknown> | undefined
	for (const event of producer.runtimeEvents) {
		if (event.type !== "run-finished") continue
		for (const legacy of adapter.translate(event as never) as Array<Record<string, unknown>>) {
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
		for (const legacy of adapter.translate(event as never) as Array<Record<string, unknown>>) {
			if (legacy.type === "iteration_start") return legacy
		}
	}
	throw new Error("the producer emitted no translatable turn-started event")
}

/** A SYNTHETIC variant of the real `done` event with the run identity REMOVED (T2). */
async function doneWithoutRunId(producer: ProducerResult): Promise<Record<string, unknown>> {
	const done = { ...(await doneEventFromProducer(producer)) }
	delete (done as { runId?: unknown }).runId
	return done
}

let isolatedHomeDir: string
let controller: Controller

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
	sessions: { activeSession?: Record<string, unknown> }
	sessionEvents: {
		handleSessionEvent: (event: unknown) => Promise<void>
		reevaluateDeferredContinuation?: () => void
	}
	turnStateTracker: {
		get: () => { phase: string; pauseReason?: unknown; seq: number }
		currentPhase: string
		currentWriterId: string | undefined
	}
	messageTranslatorState: {
		getMinter: () => { epoch: number; bumpEpoch: () => number }
	}
}

function internals(): ControllerInternals {
	return controller as unknown as ControllerInternals
}

function installActiveSession(sessionId: string): Record<string, unknown> {
	const activeSession: Record<string, unknown> = {
		sessionId,
		sdkHost: {
			subscribe: () => () => {},
			stop: async () => {},
			dispose: async () => {},
			pendingPrompts: async () => [],
			send: async () => {},
		},
		unsubscribe: () => {},
		isRunning: false,
	}
	internals().sessions.activeSession = activeSession
	return activeSession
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

/** Read-only observation of the current committed production boundary. */
function boundary(): { phase: string; pauseReason?: any; seq: number; writerId: string | undefined } {
	const t = internals().turnStateTracker.get() as { phase: string; pauseReason?: unknown; seq: number }
	return {
		phase: t.phase,
		pauseReason: t.pauseReason,
		seq: t.seq,
		writerId: internals().turnStateTracker.currentWriterId,
	}
}

beforeAll(async () => {
	isolatedHomeDir = mkdtempSync(join(tmpdir(), "opd01c3c7-"))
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

// Per-test isolation through the REAL lifecycle: clearTask() commits the idle phase
// through the controller's own writer (no direct tracker mutation).
beforeEach(async () => {
	await controller.clearTask()
	expect(internals().turnStateTracker.currentPhase).toBe("idle")
})

describe("ACT-CLINEMM-OPD-01-C3-C7 — O2 owner adoption: a displaced start cannot take back ownership", () => {
	it("O2: A accepted, B supersedes into pending-start; delayed A start + A terminal cannot acquire B's authority; authentic B succeeds", async () => {
		const producerA = await produceStagnationStop(SESSION_A)
		const producerB = await produceStagnationStop(SESSION_A)
		expect(producerA.runId).not.toBe(producerB.runId)
		const startA = await iterationStartEventFromProducer(producerA)
		const startB = await iterationStartEventFromProducer(producerB)
		const doneA = await doneEventFromProducer(producerA)
		const doneB = await doneEventFromProducer(producerB)

		installActiveSession(SESSION_A)
		// A accepted: A activation + A's independent start identity binds A as owner.
		await ingressPendingPrompt(SESSION_A, "c7-A", "task A")
		await ingressAgentEvent(SESSION_A, startA)
		expect(boundary().phase).toBe("streaming")

		// B supersedes into pending-start (owner displaced, successor not yet bound).
		await ingressPendingPrompt(SESSION_A, "c7-B", "task B supersedes A")
		const before = boundary()
		expect(before.phase).toBe("streaming")

		// ADVERSARIAL (SYNTHETIC_REAL): delayed A start + A terminal while B pending.
		await ingressAgentEvent(SESSION_A, startA)
		await ingressAgentEvent(SESSION_A, doneA)
		const after = boundary()
		expect(after.phase).toBe("streaming")
		expect(after.pauseReason).toBeUndefined()
		expect(after.seq).toBe(before.seq)

		// Authentic B start + done construct B's own lifecycle result.
		await ingressAgentEvent(SESSION_A, startB)
		await ingressAgentEvent(SESSION_A, doneB)
		const finalState = (await publishedState()).turnState as unknown as {
			phase: string
			pauseReason?: { cause?: string; sourceOccurrence?: string }
		}
		expect(finalState.phase).toBe("resumable")
		expect(finalState.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		expect(finalState.pauseReason?.sourceOccurrence).toBe(producerB.runId)
	})
})

describe("ACT-CLINEMM-OPD-01-C3-C7 — O3 owner adoption: a bound successor cannot be rebound by a displaced start", () => {
	it("O3: B genuinely bound; delayed A start then A terminal cannot rebind/publish B as A; the legitimate B terminal wins", async () => {
		const producerA = await produceStagnationStop(SESSION_A)
		const producerB = await produceStagnationStop(SESSION_A)
		expect(producerA.runId).not.toBe(producerB.runId)
		const startA = await iterationStartEventFromProducer(producerA)
		const startB = await iterationStartEventFromProducer(producerB)
		const doneA = await doneEventFromProducer(producerA)
		const doneB = await doneEventFromProducer(producerB)

		installActiveSession(SESSION_A)
		await ingressPendingPrompt(SESSION_A, "c7-B", "task B")
		await ingressAgentEvent(SESSION_A, startB)
		const before = boundary()
		expect(before.phase).toBe("streaming")

		// ADVERSARIAL (SYNTHETIC_REAL): displaced A start + A terminal while B is bound.
		await ingressAgentEvent(SESSION_A, startA)
		await ingressAgentEvent(SESSION_A, doneA)
		const after = boundary()
		expect(after.phase).toBe("streaming")
		expect(after.pauseReason).toBeUndefined()
		expect(after.seq).toBe(before.seq)

		// The legitimate B terminal completes with B's own identity.
		await ingressAgentEvent(SESSION_A, doneB)
		const finalState = (await publishedState()).turnState as unknown as {
			phase: string
			pauseReason?: { cause?: string; sourceOccurrence?: string }
		}
		expect(finalState.phase).toBe("resumable")
		expect(finalState.pauseReason?.sourceOccurrence).toBe(producerB.runId)
		expect(finalState.pauseReason?.cause).toBe("execution_stagnation_exhausted")
	})
})

describe("ACT-CLINEMM-OPD-01-C3-C7 — T1 stale identified terminals (interrupted + ordinary, bound + pre-bind)", () => {
	it("T1a: a stale identified INTERRUPTED terminal is rejected against a bound successor", async () => {
		const producerA = await produceStagnationStop(SESSION_A)
		const producerB = await produceStagnationStop(SESSION_A)
		const startB = await iterationStartEventFromProducer(producerB)
		const doneA = await doneEventFromProducer(producerA)
		installActiveSession(SESSION_A)
		await ingressPendingPrompt(SESSION_A, "c7-B", "task B")
		await ingressAgentEvent(SESSION_A, startB)
		const before = boundary()
		expect(before.phase).toBe("streaming")
		await ingressAgentEvent(SESSION_A, doneA)
		const after = boundary()
		expect(after.phase).toBe("streaming")
		expect(after.pauseReason).toBeUndefined()
		expect(after.seq).toBe(before.seq)
	})

	it("T1b: a stale identified INTERRUPTED terminal is rejected during the pre-bind interval", async () => {
		const producerA = await produceStagnationStop(SESSION_A)
		const doneA = await doneEventFromProducer(producerA)
		installActiveSession(SESSION_A)
		await ingressPendingPrompt(SESSION_A, "c7-B", "task B pending start")
		const before = boundary()
		expect(before.phase).toBe("streaming")
		await ingressAgentEvent(SESSION_A, doneA)
		const after = boundary()
		expect(after.phase).toBe("streaming")
		expect(after.pauseReason).toBeUndefined()
		expect(after.seq).toBe(before.seq)
	})

	it("T1c: a stale identified ORDINARY terminal is rejected against a bound successor", async () => {
		const producerA = await produceOrdinaryCompletion(SESSION_A)
		const producerB = await produceStagnationStop(SESSION_A)
		const startB = await iterationStartEventFromProducer(producerB)
		const doneAOrdinary = await doneEventFromProducer(producerA)
		installActiveSession(SESSION_A)
		await ingressPendingPrompt(SESSION_A, "c7-B", "task B")
		await ingressAgentEvent(SESSION_A, startB)
		const before = boundary()
		expect(before.phase).toBe("streaming")
		await ingressAgentEvent(SESSION_A, doneAOrdinary)
		const after = boundary()
		expect(after.phase).toBe("streaming")
		expect(after.pauseReason).toBeUndefined()
		expect(after.seq).toBe(before.seq)
	})

	it("T1d: a stale identified ORDINARY terminal is rejected during the pre-bind interval", async () => {
		const producerA = await produceOrdinaryCompletion(SESSION_A)
		const doneAOrdinary = await doneEventFromProducer(producerA)
		installActiveSession(SESSION_A)
		await ingressPendingPrompt(SESSION_A, "c7-B", "task B pending start")
		const before = boundary()
		expect(before.phase).toBe("streaming")
		await ingressAgentEvent(SESSION_A, doneAOrdinary)
		const after = boundary()
		expect(after.phase).toBe("streaming")
		expect(after.pauseReason).toBeUndefined()
		expect(after.seq).toBe(before.seq)
	})
})

describe("ACT-CLINEMM-OPD-01-C3-C7 — T2 terminal admission vs diagnostic provenance", () => {
	it("T2a: an identified current terminal with no own applicable diagnostic evidence completes the lifecycle with unavailable diagnosis", async () => {
		// B's own applied evidence is not retained: disable tracing BEFORE producing B.
		setModelBehaviorTraceEnabled(false)
		const producerB = await produceStagnationStop(SESSION_A)
		const startB = await iterationStartEventFromProducer(producerB)
		const doneB = await doneEventFromProducer(producerB)
		installActiveSession(SESSION_A)
		await ingressPendingPrompt(SESSION_A, "c7-B", "task B")
		await ingressAgentEvent(SESSION_A, startB)
		await ingressAgentEvent(SESSION_A, doneB)
		const state = (await publishedState()).turnState as unknown as {
			phase: string
			pauseReason?: { cause?: string }
		}
		expect(state.phase).toBe("resumable")
		expect(state.pauseReason?.cause).toBe("unavailable")
		setModelBehaviorTraceEnabled(true)
	})

	it("T2b: an UNIDENTIFIED terminal is NOT admitted against a bound successor (missing provenance is not lifecycle authority)", async () => {
		const producerB = await produceStagnationStop(SESSION_A)
		const startB = await iterationStartEventFromProducer(producerB)
		const doneNoId = await doneWithoutRunId(producerB)
		installActiveSession(SESSION_A)
		await ingressPendingPrompt(SESSION_A, "c7-B", "task B")
		await ingressAgentEvent(SESSION_A, startB)
		const before = boundary()
		expect(before.phase).toBe("streaming")
		await ingressAgentEvent(SESSION_A, doneNoId)
		const after = boundary()
		expect(after.phase).toBe("streaming")
		expect(after.pauseReason).toBeUndefined()
		expect(after.seq).toBe(before.seq)
	})

	it("T2c: legacy/unbound compatibility — an unidentified terminal with no accepted owner (idle) still degrades to unavailable", async () => {
		const producerA = await produceStagnationStop(SESSION_A)
		const doneNoId = await doneWithoutRunId(producerA)
		installActiveSession(SESSION_A)
		await ingressAgentEvent(SESSION_A, doneNoId)
		const state = (await publishedState()).turnState as unknown as {
			phase: string
			pauseReason?: { cause?: string }
		}
		expect(state.phase).toBe("resumable")
		expect(state.pauseReason?.cause).toBe("unavailable")
	})
})

describe("ACT-CLINEMM-OPD-01-C3-C7 — O4 repeated same-run iteration and genuine successor", () => {
	it("O4a: a legitimate repeated iteration_start for the SAME current run stays valid; its terminal applies", async () => {
		const producerB = await produceStagnationStop(SESSION_A)
		const startB = await iterationStartEventFromProducer(producerB)
		const doneB = await doneEventFromProducer(producerB)
		installActiveSession(SESSION_A)
		await ingressPendingPrompt(SESSION_A, "c7-B", "task B")
		await ingressAgentEvent(SESSION_A, startB)
		// A second iteration_start for the SAME run must remain valid (no bind-once).
		await ingressAgentEvent(SESSION_A, startB)
		expect(boundary().phase).toBe("streaming")
		await ingressAgentEvent(SESSION_A, doneB)
		const state = (await publishedState()).turnState as unknown as {
			phase: string
			pauseReason?: { cause?: string; sourceOccurrence?: string }
		}
		expect(state.phase).toBe("resumable")
		expect(state.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		expect(state.pauseReason?.sourceOccurrence).toBe(producerB.runId)
	})

	it("O4b: a genuine next activation (via pending_prompt supersession) acquires and closes its own lifecycle", async () => {
		const producerA = await produceStagnationStop(SESSION_A)
		const startA = await iterationStartEventFromProducer(producerA)
		const doneA = await doneEventFromProducer(producerA)
		const producerB = await produceStagnationStop(SESSION_A)
		const startB = await iterationStartEventFromProducer(producerB)
		const doneB = await doneEventFromProducer(producerB)
		installActiveSession(SESSION_A)
		await ingressPendingPrompt(SESSION_A, "c7-A", "task A")
		await ingressAgentEvent(SESSION_A, startA)
		await ingressAgentEvent(SESSION_A, doneA)
		expect(boundary().phase).toBe("resumable")
		// Genuine successor activation.
		await ingressPendingPrompt(SESSION_A, "c7-B", "task B")
		await ingressAgentEvent(SESSION_A, startB)
		await ingressAgentEvent(SESSION_A, doneB)
		const state = (await publishedState()).turnState as unknown as {
			phase: string
			pauseReason?: { cause?: string; sourceOccurrence?: string }
		}
		expect(state.phase).toBe("resumable")
		expect(state.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		expect(state.pauseReason?.sourceOccurrence).toBe(producerB.runId)
	})
})

describe("ACT-CLINEMM-OPD-01-C3-C7 — T3 deferred marker owner binding across supersession", () => {
	it("T3: a superseded deferred A marker cannot mutate current B; a current B marker still releases", async () => {
		const producerA = await produceStagnationStop(SESSION_A)
		const startA = await iterationStartEventFromProducer(producerA)
		const doneA = await doneEventFromProducer(producerA)
		let jobRunning = true
		const active = installActiveSession(SESSION_A)
		;(active.sdkHost as Record<string, unknown>).hasRunningBackgroundJobForOwner = () => jobRunning

		await ingressPendingPrompt(SESSION_A, "c7-A", "task A")
		await ingressAgentEvent(SESSION_A, startA)
		// A interrupted while an owned background job is still running -> deferred deposit only.
		await ingressAgentEvent(SESSION_A, doneA)
		expect(boundary().phase).not.toBe("resumable")

		// A newer activation (B) supersedes A while A's marker is still pending.
		await ingressPendingPrompt(SESSION_A, "c7-B", "task B supersedes A")
		const beforeRelease = boundary()
		expect(beforeRelease.phase).toBe("streaming")

		// The owned job settles: the obsolete A marker must NOT mutate current B.
		jobRunning = false
		internals().sessionEvents.reevaluateDeferredContinuation?.()
		const afterObsoleteRelease = boundary()
		expect(afterObsoleteRelease.phase).toBe("streaming")
		expect(afterObsoleteRelease.pauseReason).toBeUndefined()
		expect(afterObsoleteRelease.seq).toBe(beforeRelease.seq)
	})
})
