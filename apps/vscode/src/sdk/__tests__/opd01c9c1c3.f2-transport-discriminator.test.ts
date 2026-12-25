/**
 * ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-03-F2-AND-EXACT-EXECUTABLE-QUALIFICATION-CLOSURE
 * — W1-F2 REAL-TRANSPORT DISCRIMINATOR (versioned successor of the admitted
 * `opd01c9c1c2.real-transport-activation.test.ts`; that file and its config are
 * preserved byte-exact and remain in this route's include set).
 *
 * This file CONSERVES the five corrected T1/NC1 witnesses and applies the two
 * batched P1 fixes required by CONTINUATION-03:
 *   - R1b: the stale-start / stale-terminal injection no longer constructs
 *     hand-crafted legacy payloads. It replays the AUTHENTIC producer event
 *     objects captured from the run that actually produced them (preserving
 *     original sessionId / runId / occurrence / provenance) and is classified
 *     as an ADVERSARIAL SYNTHETIC delivery — never a legal producer re-emission.
 *   - T1c/R3: after the abandoned initiation resolves and processing settles,
 *     the exact UNCHANGED boundary seq is asserted alongside phase/writer and
 *     owner/pending/displaced/generation, and no send/activation attributable to
 *     abandoned A is admitted.
 *
 * It ADDS the F2 discriminator (T1d): the single displaced slot is NOT a
 * stale-run history. At C pending with displaced B it probes the older
 * NON-displaced A, the displaced B, and a foreign/missing identity, recording
 * the actual observed effect of each and whether it is legally reachable on
 * this source-established route.
 *
 * (The predecessor CONTINUATION-02 annotation follows verbatim below:)
 *
 * WHAT THE PREDECESSOR GOT WRONG (all corrected here):
 *   1. `sessionHostDouble.subscribe` was a no-op `() => () => {}`, so the
 *      Controller's registered `onSessionEvent` was DISCARDED and the test later
 *      called `sessionEvents.handleSessionEvent` directly. This file installs a
 *      REAL subscriber: `sessionHostDouble` captures the production-registered
 *      `onSessionEvent` listener and fans producer-emitted `CoreSessionEvent`s out
 *      to it (the `RuntimeHostEventBus` shape), so ingress runs through the
 *      production-registered callback.
 *   2. `pending_prompt_submitted` was fabricated (`ingressPendingPrompt`). This
 *      file drives the REAL production producer — `PendingPromptsController`
 *      (`sdk/packages/core/src/runtime/turn-queue/pending-prompt-service.ts`),
 *      whose `deps.emit` is the same fan-out — via `enqueue` + `consumeSteer`.
 *   3. R2 launched a SEPARATE runtime after `initTask` returned and asserted an
 *      ordering it pushed itself. Here the runtime emission is driven from the
 *      EXTERNAL `sdkHost.send` boundary (what production's `fireAndForgetSend`
 *      invokes AFTER activation + streaming), so order is a property of the
 *      production route.
 *
 * Classification: REAL_PRODUCTION_SEAM. Doubled external boundaries: VSCode
 * session host (stateful), model transport, session transport (bus shape). Never LIVE.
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

// The session-transport double. STATEFUL history store (real `findHistoryItem`)
// AND a REAL subscriber registry so the production-registered `onSessionEvent`
// receives producer-emitted events exactly as `RuntimeHostEventBus` fans out.
// `noOpSubscribe` is a qualification-harness-only flag used by the negative
// control to demonstrate that GREEN depends on the real registration.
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
	}
	return {
		records,
		makeRecord,
		listeners,
		state,
		// REAL subscriber registry (models RuntimeHostEventBus.subscribe).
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
		// Fan-out (models RuntimeHostEventBus.emit): synchronous delivery to every
		// registered listener — the production `onSessionEvent` handler.
		deliver(event: any) {
			state.delivered.push({ type: String(event?.type ?? ""), sessionId: String(event?.payload?.sessionId ?? "") })
			for (const listener of [...listeners]) listener(event)
		},
		start: vi.fn(async (input: { config?: { sessionId?: string } }) => {
			const id = input?.config?.sessionId?.trim() || "opd01c9c1c2-session"
			if (!records.has(id)) records.set(id, makeRecord(id))
			return { sessionId: id }
		}),
		send: vi.fn(async (_input: { sessionId?: string; prompt?: string }) => {}),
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

// Real production `pending_prompt_submitted` producer, loaded from source via the
// SAME dynamic-import precedent used for `RuntimeEventAdapter` (no
// `@cline-internal` module resolution needed in the type layer).
const PENDING_PROMPT_SERVICE_SOURCE = resolveNodePath(
	__dirname,
	"../../../../../sdk/packages/core/src/runtime/turn-queue/pending-prompt-service.ts",
)
interface PendingPromptsControllerLike {
	enqueue(sessionId: string, entry: Record<string, unknown>): void
	consumeSteer(sessionId: string): unknown
}
interface PendingPromptsControllerCtor {
	new (deps: {
		getSession: (sessionId: string) => unknown
		emit: (event: Record<string, unknown>) => void
		send: (input: Record<string, unknown>) => Promise<unknown>
	}): PendingPromptsControllerLike
}
let pendingPromptsControllerCtor: PendingPromptsControllerCtor | undefined
async function loadPendingPromptsController(): Promise<PendingPromptsControllerCtor> {
	if (pendingPromptsControllerCtor === undefined) {
		const module = (await import(/* @vite-ignore */ PENDING_PROMPT_SERVICE_SOURCE)) as {
			PendingPromptsController: PendingPromptsControllerCtor
		}
		pendingPromptsControllerCtor = module.PendingPromptsController
	}
	return pendingPromptsControllerCtor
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

/**
 * Run a REAL {@link AgentRuntime} producer that stops via the REAL stagnation
 * authority, translating each runtime event with the REAL
 * {@link RuntimeEventAdapter} and delivering every `iteration_start`/`done`
 * through the REGISTERED session transport (`sessionHostDouble.deliver`) at
 * emit time — the production `onSessionEvent -> handleSessionEvent` path.
 */
interface CapturedProducerEvent {
	/** The AUTHENTIC adapted legacy event object the producer emitted. */
	legacy: Record<string, unknown>
	/** The producer run identity that emitted it (its original provenance). */
	runId: string
}

async function produceThroughRegisteredTransport(sessionId: string): Promise<{
	runId: string
	status: string
	emittedTypes: string[]
	/** Authentic captured producer event objects (original identity preserved). */
	captured: CapturedProducerEvent[]
}> {
	const Adapter = await loadRuntimeEventAdapter()
	const adapter = new Adapter()
	const runtimeEvents: AgentRuntimeEvent[] = []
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
		runtimeEvents.push(rt)
		for (const legacy of adapter.translate(rt as never)) {
			const type = String(legacy.type)
			if (type === "iteration_start" || type === "done") {
				emittedTypes.push(type)
				// Capture the AUTHENTIC legacy object (and its runId provenance)
				// BEFORE delivery so a later replay preserves original identity.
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

/**
 * Replay one AUTHENTIC captured producer event object (original runId /
 * occurrence / provenance preserved). Deliberately re-delivering it is an
 * ADVERSARIAL SYNTHETIC delivery: the producing runtime is already unsubscribed
 * after its run resolved, so there is no legal schedule in which the producer
 * re-emits it. The envelope sessionId targets the CURRENT active session so the
 * event reaches the accepted-owner admission check rather than being filtered as
 * a foreign-session event.
 */
function authenticEventFrom(
	producer: { captured: CapturedProducerEvent[] },
	kind: "iteration_start" | "done",
): Record<string, unknown> {
	const found = producer.captured.find((entry) => String(entry.legacy.type) === kind)
	if (!found) throw new Error(`opd01c9c1c3: authentic producer ${kind} event was not captured`)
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

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
async function waitFor(predicate: () => boolean, what: string, attempts = 800): Promise<void> {
	for (let i = 0; i < attempts; i++) {
		if (predicate()) return
		await sleep(5)
	}
	throw new Error(`opd01c9c1c2: timed out waiting for ${what}`)
}
/** Bounded settle for negative assertions (await fire-and-forget handler). */
async function settle(): Promise<void> {
	for (let i = 0; i < 8; i++) await sleep(2)
}

/**
 * Drive the REAL production `pending_prompt_submitted` producer
 * (`PendingPromptsController`). Its `deps.emit` is the SAME registered-transport
 * fan-out, so the authentic payload reaches the production listener.
 */
async function driveRealPendingPromptProducer(sessionId: string, prompt: string): Promise<void> {
	const Ctor = await loadPendingPromptsController()
	const session = {
		sessionId,
		pendingPrompts: [] as unknown[],
		aborting: false,
		drainingPendingPrompts: false,
		status: "running" as const,
		agent: { canStartRun: () => false, notifyPendingUserMessage: () => {} },
	}
	const producer = new Ctor({
		getSession: (id: string) => (id === sessionId ? (session as never) : undefined),
		emit: (event: Record<string, unknown>) => sessionHostDouble.deliver(event),
		send: async (): Promise<unknown> => ({}),
	})
	// Ordinary user follow-up: `runtimeControlKind` undefined (host control only).
	producer.enqueue(sessionId, { prompt, delivery: "steer" })
	producer.consumeSteer(sessionId)
}

beforeAll(async () => {
	isolatedHomeDir = mkdtempSync(join(tmpdir(), "opd01c9c1c2-"))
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
	sessionHostDouble.send.mockReset()
	sessionHostDouble.send.mockImplementation(async () => {})
	_resetSdkAbortCauseRetention()
	setSdkAbortCauseRecordProvider(() => getModelBehaviorTraceRecorder().getRecords())
	setModelBehaviorTraceEnabled(true)
})

describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-02 W1 — real-transport activation witnesses (REAL_PRODUCTION_SEAM)", () => {
	it("T1a/R1a: reinit supersedes the predecessor accepted owner into pending-start BEFORE the resumed run's independent start, and reinit alone starts no runtime", async () => {
		const c = new Controller(makeStubContext())

		// Predecessor task A via the genuine initTask activation producer.
		const taskA = (await c.initTask("task A predecessor prompt")) as string
		expect(typeof taskA).toBe("string")
		expect(sessionHostDouble.records.has(taskA)).toBe(true)
		// The production-controlled subscription is now installed (real registration).
		expect(sessionHostDouble.state.subscribeCount).toBeGreaterThan(0)
		expect(sessionHostDouble.listeners.size).toBeGreaterThan(0)

		// Authentic A producer delivered through the REGISTERED transport.
		const producerA = await produceThroughRegisteredTransport(taskA)
		expect(producerA.status).toBe("aborted")
		await waitFor(() => authority(c).ownerRunId === producerA.runId, "A iteration_start to bind owner")
		await waitFor(() => turnStateOfSync(c).phase === "resumable", "A terminal -> resumable")
		const genBeforeReinit = authority(c).generation

		const sendCountBeforeReinit = sessionHostDouble.send.mock.calls.length

		// GENUINE resume through the public Controller route.
		await c.reinitExistingTaskFromId(taskA)
		const resumedSession = activeSessionId(c)
		expect(typeof resumedSession).toBe("string")

		// (1) Trusted activation superseded A into pending-start.
		const authAfterReinit = authority(c)
		expect(authAfterReinit.pendingStart).toBe(true)
		expect(authAfterReinit.ownerRunId).toBeUndefined()
		expect(authAfterReinit.displacedRunId).toBe(producerA.runId)
		expect(authAfterReinit.generation).toBeGreaterThan(genBeforeReinit)

		// (2) The resume boundary committed streaming under the reinit writer.
		const afterReinitBoundary = boundary(c)
		expect(afterReinitBoundary.phase).toBe("streaming")
		expect(afterReinitBoundary.writerId).toBe("task-start-reinit-existing-task")

		// (3) reinit ALONE starts no independent runtime: no owner bound yet and no
		// new dispatch was issued through the session host.send boundary.
		expect(authority(c).ownerRunId).toBeUndefined()
		expect(sessionHostDouble.send.mock.calls.length).toBe(sendCountBeforeReinit)
	})

	it("T1a/R1b: the resumed occurrence binds on an authentic queued follow-up (REAL pending_prompt_submitted producer) and its own stagnation terminal progresses; stale predecessor cannot revoke it", async () => {
		const c = new Controller(makeStubContext())

		const taskA = (await c.initTask("task A predecessor prompt")) as string
		const producerA = await produceThroughRegisteredTransport(taskA)
		await waitFor(() => authority(c).ownerRunId === producerA.runId, "A owner bind")
		await waitFor(() => turnStateOfSync(c).phase === "resumable", "A terminal")

		// Genuine resume -> trusted supersession #1.
		await c.reinitExistingTaskFromId(taskA)
		const resumedSession = activeSessionId(c) as string
		expect(authority(c).pendingStart).toBe(true)
		const genAfterReinit = authority(c).generation

		// The resumed run's first independent start is triggered by a later queued
		// follow-up — the REAL pending_prompt_submitted producer drives supersession
		// #2 through the REGISTERED transport.
		const deliveredBefore = sessionHostDouble.state.delivered.length
		await driveRealPendingPromptProducer(resumedSession, "continue the resumed task")
		await waitFor(
			() => sessionHostDouble.state.delivered.slice(deliveredBefore).some((d) => d.type === "pending_prompt_submitted"),
			"authentic pending_prompt_submitted delivered",
		)
		await waitFor(
			() => authority(c).generation > genAfterReinit,
			"pending_prompt_submitted to supersede (generation advance)",
		)
		const authAfterFollowup = authority(c)
		expect(authAfterFollowup.pendingStart).toBe(true)
		expect(authAfterFollowup.ownerRunId).toBeUndefined()
		expect(authAfterFollowup.generation).toBeGreaterThan(genAfterReinit)

		// The resumed run (real producer through the registered transport) binds.
		const producerB = await produceThroughRegisteredTransport(resumedSession)
		expect(producerB.runId).not.toBe(producerA.runId)
		await waitFor(() => authority(c).ownerRunId === producerB.runId, "B owner bind")
		expect(authority(c).pendingStart).toBe(false)

		// (P1 FIX) Replay A's AUTHENTIC captured iteration_start object (original
		// runId/occurrence preserved) as an ADVERSARIAL SYNTHETIC delivery — the
		// real producer is unsubscribed so this re-emission is not a legal schedule.
		// It must NOT rebind the bound resumed occurrence.
		const authenticAStart = authenticEventFrom(producerA, "iteration_start")
		expect(authenticAStart.runId).toBe(producerA.runId)
		const authBound = authority(c)
		sessionHostDouble.deliver({
			type: "agent_event",
			payload: { sessionId: resumedSession, event: authenticAStart },
		})
		await settle()
		expect(authority(c)).toEqual(authBound)

		// B's authentic terminal progresses with B's own occurrence/reason.
		await waitFor(() => turnStateOfSync(c).phase === "resumable", "B terminal -> resumable")
		const stateB = await turnStateOf(c)
		expect(stateB.phase).toBe("resumable")
		expect(stateB.cause).toBe("execution_stagnation_exhausted")
		expect(stateB.sourceOccurrence).toBe(producerB.runId)

		// (P1 FIX) Replay A's AUTHENTIC captured terminal object (adversarial
		// synthetic delivery). It cannot mutate the resumed occurrence.
		const authenticADone = authenticEventFrom(producerA, "done")
		expect(authenticADone.runId).toBe(producerA.runId)
		const authAfterTerminal = authority(c)
		sessionHostDouble.deliver({
			type: "agent_event",
			payload: { sessionId: resumedSession, event: authenticADone },
		})
		await settle()
		expect(authority(c)).toEqual(authAfterTerminal)
		expect(turnStateOfSync(c).sourceOccurrence).toBe(producerB.runId)
	})

	it("T1b/R2: a fresh initTask's trusted activation + committed streaming precede the runtime emission DISPATCHED FROM sdkHost.send (no separate runtime launched after initTask returns, no test-imposed timeline)", async () => {
		const c = new Controller(makeStubContext())

		// Predecessor A bound through the registered transport.
		const taskA = (await c.initTask("task R2 predecessor A")) as string
		const producerA = await produceThroughRegisteredTransport(taskA)
		await waitFor(() => authority(c).ownerRunId === producerA.runId, "A bind")
		await waitFor(() => turnStateOfSync(c).phase === "resumable", "A terminal")
		const genBeforeB = authority(c).generation

		// EXTERNAL BOUNDARY: production's `fireAndForgetSend` invokes `sdkHost.send`
		// AFTER activation + streaming commit. We capture the authority state AT the
		// moment the send boundary is invoked (before any emission), then let the
		// producer emit through the registered transport.
		const authorityAtSend: Array<ReturnType<typeof authority>> = []
		const boundaryAtSend: Array<ReturnType<typeof boundary>> = []
		sessionHostDouble.send.mockImplementationOnce(async (input: { sessionId?: string }) => {
			authorityAtSend.push(authority(c))
			boundaryAtSend.push(boundary(c))
			await produceThroughRegisteredTransport(String(input.sessionId ?? ""))
			return undefined
		})

		// Fresh task B via the genuine initTask activation producer.
		const taskB = (await c.initTask("task R2 successor B")) as string
		expect(taskB).not.toBe(taskA)

		// (1) At the send boundary (after activation, before any B emission), the
		// trusted activation had ALREADY superseded A into pending-start.
		await waitFor(() => authorityAtSend.length > 0, "sdkHost.send boundary invoked")
		expect(authorityAtSend[0]?.pendingStart).toBe(true)
		expect(authorityAtSend[0]?.ownerRunId).toBeUndefined()
		expect(authorityAtSend[0]?.generation).toBeGreaterThan(genBeforeB)
		// ...and the committed streaming write preceded the emission.
		expect(boundaryAtSend[0]?.phase).toBe("streaming")
		expect(boundaryAtSend[0]?.writerId).toBe("task-start-init-task")

		// (2) B's authentic start/done arrived through the registered transport and
		// binds its own occurrence + terminal.
		await waitFor(() => authority(c).ownerRunId !== undefined, "B owner bind")
		const boundB = authority(c).ownerRunId
		expect(boundB).not.toBe(producerA.runId)
		expect(authority(c).pendingStart).toBe(false)
		await waitFor(() => turnStateOfSync(c).phase === "resumable", "B terminal -> resumable")
		const stateB = await turnStateOf(c)
		expect(stateB.phase).toBe("resumable")
		expect(stateB.cause).toBe("execution_stagnation_exhausted")
		expect(stateB.sourceOccurrence).toBe(boundB)
	})

	it("T1c/R3: a superseded in-flight initiation abandons at the activation seam; a current operation succeeds and B's positive route binds through the registered transport", async () => {
		const c = new Controller(makeStubContext())

		// Positive control: initTask A binds and terminates.
		const taskA = (await c.initTask("task R3 positive control A")) as string
		const producerA = await produceThroughRegisteredTransport(taskA)
		await waitFor(() => authority(c).ownerRunId === producerA.runId, "A bind")
		await waitFor(() => turnStateOfSync(c).phase === "resumable", "A terminal")

		// Begin a new initiation that blocks inside sdkHost.start (controlled async seam).
		let resolveDeferred: (v: { sessionId: string }) => void = () => {}
		const deferred = new Promise<{ sessionId: string }>((resolve) => {
			resolveDeferred = resolve
		})
		let startReachedResolve: () => void = () => {}
		const startReached = new Promise<void>((resolve) => {
			startReachedResolve = resolve
		})
		const captured: { sessionId: string }[] = []
		sessionHostDouble.start.mockImplementationOnce((input: { config?: { sessionId?: string } }) => {
			const sid = input?.config?.sessionId?.trim() || "deferred-session"
			captured.push({ sessionId: sid })
			startReachedResolve()
			return deferred
		})
		// B's send boundary drives its real producer (so B's positive route binds).
		sessionHostDouble.send.mockImplementationOnce(async (input: { sessionId?: string }) => {
			await produceThroughRegisteredTransport(String(input.sessionId ?? ""))
			return undefined
		})

		const abandonedPromise = c.initTask("task R3 superseded intent")
		await startReached

		// A newer intent (initTask B) supersedes the in-flight initiation and binds.
		const taskB = (await c.initTask("task R3 successor B")) as string
		expect(typeof taskB).toBe("string")

		// B's legitimate positive route binds and terminates through the transport
		// (its own bind is expected and is NOT attributable to the abandoned A).
		await waitFor(() => authority(c).ownerRunId !== undefined, "B positive route binds")
		expect(authority(c).ownerRunId).not.toBe(producerA.runId)
		await waitFor(() => turnStateOfSync(c).phase === "resumable", "B terminal -> resumable")

		// Snapshot the settled B authority BEFORE releasing the abandoned A,
		// including the EXACT boundary seq (P1 FIX).
		const genAfterB = authority(c).generation
		const authAfterB = authority(c)
		const boundaryAfterB = boundary(c)
		const seqAfterB = boundaryAfterB.seq
		const sendCountAtB = sessionHostDouble.send.mock.calls.length

		// Release the abandoned initiation's deferred start. It must abandon at the
		// fence: no late trusted activation, no generation/pending/owner/phase/seq
		// delta attributable to it.
		sessionHostDouble.start.mockImplementation(async (input: { config?: { sessionId?: string } }) => {
			const id = input?.config?.sessionId?.trim() || "opd01c9c1c2-session"
			if (!sessionHostDouble.records.has(id)) sessionHostDouble.records.set(id, sessionHostDouble.makeRecord(id))
			return { sessionId: id }
		})
		resolveDeferred(captured[0] ?? { sessionId: "deferred-session" })
		const abandonedResult = await abandonedPromise
		expect(abandonedResult).toBeUndefined()
		await settle()

		// No supersession/authority/phase/SEQ delta from the abandoned A after it
		// returns. (P1 FIX) assert the EXACT unchanged boundary seq alongside
		// phase/writer and owner/pending/displaced/generation, and that no send/
		// activation attributable to abandoned A was admitted.
		expect(authority(c)).toEqual(authAfterB)
		expect(authority(c).generation).toBe(genAfterB)
		expect(boundary(c).writerId).toBe(boundaryAfterB.writerId)
		expect(boundary(c).phase).toBe(boundaryAfterB.phase)
		expect(boundary(c).seq).toBe(seqAfterB)
		// No dispatch issued by the abandoned initiation (its send boundary never fire-and-forget-sent).
		expect(sessionHostDouble.send.mock.calls.length).toBe(sendCountAtB)
	})

	it("T1d/F2: at C pending (displaced B) the single displaced slot rejects only B; the older NON-displaced A is probed and its actual observed effect recorded (older-A replay is ADVERSARIAL SYNTHETIC — the real route serializes runs and unsubscribes A)", async () => {
		const c = new Controller(makeStubContext())

		// --- A: activation -> bind -> terminal ---
		const taskA = (await c.initTask("task F2 A")) as string
		const producerA = await produceThroughRegisteredTransport(taskA)
		await waitFor(() => authority(c).ownerRunId === producerA.runId, "A bind")
		await waitFor(() => turnStateOfSync(c).phase === "resumable", "A terminal")
		const genAfterA = authority(c).generation

		// --- B: genuine activation (same session reinit) -> bind -> terminal ---
		await c.reinitExistingTaskFromId(taskA)
		const sessionB = activeSessionId(c) as string
		expect(authority(c).pendingStart).toBe(true)
		expect(authority(c).displacedRunId).toBe(producerA.runId)
		const producerB = await produceThroughRegisteredTransport(sessionB)
		expect(producerB.runId).not.toBe(producerA.runId)
		await waitFor(() => authority(c).ownerRunId === producerB.runId, "B bind")
		await waitFor(() => turnStateOfSync(c).phase === "resumable", "B terminal")
		const genAfterB = authority(c).generation

		// --- C: genuine activation -> pending. A is now OLDER and NON-displaced. ---
		await c.reinitExistingTaskFromId(taskA)
		const sessionC = activeSessionId(c) as string
		const authAtCPending = authority(c)
		expect(authAtCPending.pendingStart).toBe(true)
		expect(authAtCPending.ownerRunId).toBeUndefined()
		// SINGLE-SLOT displacement: only the most recent owner (B) is remembered.
		expect(authAtCPending.displacedRunId).toBe(producerB.runId)
		expect(authAtCPending.displacedRunId).not.toBe(producerA.runId)

		// Probe 1 (older NON-displaced A): replay A's AUTHENTIC captured
		// iteration_start as ADVERSARIAL SYNTHETIC delivery. The single-slot guard
		// rejects ONLY the displaced slot, so A BINDS as current — recorded as the
		// actual observed effect of an artificially-scheduled arrival.
		const authenticAStart = authenticEventFrom(producerA, "iteration_start")
		expect(authenticAStart.runId).toBe(producerA.runId)
		sessionHostDouble.deliver({
			type: "agent_event",
			payload: { sessionId: sessionC, event: authenticAStart },
		})
		await settle()
		expect(authority(c).ownerRunId).toBe(producerA.runId)
		expect(authority(c).pendingStart).toBe(false)
		expect(authority(c).generation).toBeGreaterThan(authAtCPending.generation)

		// Re-establish pending via a genuine trusted activation. The adversarially
		// bound A now becomes the single DISPLACED slot.
		await c.reinitExistingTaskFromId(taskA)
		const sessionC2 = activeSessionId(c) as string
		const authPending2 = authority(c)
		expect(authPending2.pendingStart).toBe(true)
		expect(authPending2.ownerRunId).toBeUndefined()
		expect(authPending2.displacedRunId).toBe(producerA.runId)
		const genPending2 = authPending2.generation

		// Probe 2 (DISPLACED slot): authentic A start is rejected (strict no-op).
		sessionHostDouble.deliver({
			type: "agent_event",
			payload: { sessionId: sessionC2, event: authenticAStart },
		})
		await settle()
		expect(authority(c).ownerRunId).toBeUndefined()
		expect(authority(c).pendingStart).toBe(true)
		expect(authority(c).generation).toBe(genPending2)

		// Probe 3 (missing identity): an iteration_start without a runId cannot bind.
		sessionHostDouble.deliver({
			type: "agent_event",
			payload: { sessionId: sessionC2, event: { type: "iteration_start" } },
		})
		await settle()
		expect(authority(c).ownerRunId).toBeUndefined()
		expect(authority(c).pendingStart).toBe(true)

		// --- Genuine C binds from its OWN authentic producer start ---
		const producerC = await produceThroughRegisteredTransport(sessionC2)
		expect(producerC.runId).not.toBe(producerA.runId)
		expect(producerC.runId).not.toBe(producerB.runId)
		await waitFor(() => authority(c).ownerRunId === producerC.runId, "C bind")
		expect(authority(c).pendingStart).toBe(false)
		await waitFor(() => turnStateOfSync(c).phase === "resumable", "C terminal")
		const genAfterC = authority(c).generation

		// Same-run repeated start conserves authority (no generation advance).
		const authBoundC = authority(c)
		sessionHostDouble.deliver({
			type: "agent_event",
			payload: { sessionId: sessionC2, event: authenticEventFrom(producerC, "iteration_start") },
		})
		await settle()
		expect(authority(c).ownerRunId).toBe(producerC.runId)
		expect(authority(c).generation).toBe(genAfterC)

		// Stale terminals (A and B) cannot mutate the bound current owner C.
		sessionHostDouble.deliver({
			type: "agent_event",
			payload: { sessionId: sessionC2, event: authenticEventFrom(producerA, "done") },
		})
		await settle()
		expect(authority(c)).toEqual(authBoundC)
		sessionHostDouble.deliver({
			type: "agent_event",
			payload: { sessionId: sessionC2, event: authenticEventFrom(producerB, "done") },
		})
		await settle()
		expect(authority(c)).toEqual(authBoundC)
		expect(turnStateOfSync(c).sourceOccurrence).toBe(producerC.runId)

		// Conservation of the observed progression.
		expect(genAfterC).toBeGreaterThan(genAfterB)
		expect(genAfterB).toBeGreaterThan(genAfterA)
	})

	it("NC1 (negative control, harness only): with a no-op subscription the transport-delivered events do NOT bind — GREEN depends on the real registered callback", async () => {
		const c = new Controller(makeStubContext())
		// Simulate the predecessor defect: production subscription becomes a no-op.
		sessionHostDouble.state.noOpSubscribe = true
		sessionHostDouble.listeners.clear()

		const taskN = (await c.initTask("task NC1 negative control")) as string
		expect(typeof taskN).toBe("string")
		// The trusted activation still superseded into pending-start (initTask path).
		expect(authority(c).pendingStart).toBe(true)

		// Deliver the authentic producer events; with no registered listener nothing
		// reaches `handleSessionEvent`, so no owner binds.
		sessionHostDouble.deliver({
			type: "agent_event",
			payload: { sessionId: taskN, event: { type: "iteration_start", runId: "nc1-run" } },
		})
		await settle()
		expect(authority(c).ownerRunId).toBeUndefined()
		expect(authority(c).pendingStart).toBe(true)
	})
})
