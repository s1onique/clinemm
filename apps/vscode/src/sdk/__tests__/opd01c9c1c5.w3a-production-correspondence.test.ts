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
import { readFileSync } from "node:fs"

/**
 * ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-05 — W3a DECISIVE PRODUCTION
 * CORRESPONDENCE COMPARATOR (versioned successor; the C3 fixture preamble above
 * is reused verbatim so the SAME real production seam drives the trace).
 *
 * EXPECTED rows come ONLY from the executable-derived fixture
 * `tools/formal-verification/verification/opd01c9c1c5.w3a.expected-rows.json`,
 * produced by EXECUTING the compiled verified Dafny relation
 * (`opd01c9c1c5.expected-rows.gen.ts`). OBSERVED rows come ONLY from the real
 * production seam (Controller + registered `onSessionEvent` callback + real
 * RuntimeEventAdapter + real producer). Classification: REAL_PRODUCTION_SEAM.
 */

const W3A_FIXTURE = resolveNodePath(
	__dirname,
	"../../../../../tools/formal-verification/verification/opd01c9c1c5.w3a.expected-rows.json",
)

interface W3aFixture {
	identity: { modelSha256: string; harnessSha256: string; compiledJsSha256: string }
	rows: Record<string, Record<string, string>>
}

const PHASE_BIJECTION: Record<string, string> = {
	idle: "Idle",
	streaming: "Streaming",
	resumable: "Resumable",
	completed: "Completed",
	awaiting_followup: "AwaitingFollowup",
}

class RunIndexBijection {
	private readonly index = new Map<string, number>()
	of(runId: string | undefined): string {
		if (runId === undefined) return "0"
		if (!this.index.has(runId)) this.index.set(runId, this.index.size + 1)
		return String(this.index.get(runId))
	}
}

interface ObservedRow {
	phase: string
	c8phase: string
	ownerBound: string
	ownerRun: string
	pending: string
	gen: string
	displacedBound: string
	displacedRun: string
	eff: string
}

class EffectiveSettlementTracker {
	private readonly occurred = new Set<string>()
	count(): number {
		return this.occurred.size
	}
	observe(controller: Controller): void {
		const t = turnStateOfSync(controller)
		if (
			(t.phase === "resumable" || t.phase === "completed" || t.phase === "awaiting_followup") &&
			t.sourceOccurrence !== undefined
		) {
			this.occurred.add(String(t.sourceOccurrence))
		}
	}
}

function observeRow(controller: Controller, bijection: RunIndexBijection, eff: EffectiveSettlementTracker): ObservedRow {
	eff.observe(controller)
	const a = authority(controller)
	const committed = boundary(controller).phase
	const modelPhase = PHASE_BIJECTION[committed] ?? committed
	return {
		phase: modelPhase,
		c8phase: modelPhase,
		ownerBound: String(a.ownerRunId !== undefined),
		ownerRun: bijection.of(a.ownerRunId),
		pending: String(a.pendingStart),
		gen: String(a.generation),
		displacedBound: String(a.displacedRunId !== undefined),
		displacedRun: bijection.of(a.displacedRunId),
		eff: String(eff.count()),
	}
}

const W3A_FIELDS = ["phase", "c8phase", "ownerBound", "ownerRun", "pending", "gen", "displacedBound", "displacedRun", "eff"] as const

interface Mismatch {
	id: string
	field: string
	expected: string
	observed: string
}

function compareRow(id: string, expected: Record<string, string>, observed: ObservedRow): Mismatch[] {
	const mismatches: Mismatch[] = []
	const obsRecord = observed as unknown as Record<string, string>
	for (const field of W3A_FIELDS) {
		if (expected[field] !== obsRecord[field]) {
			mismatches.push({ id, field, expected: expected[field], observed: obsRecord[field] })
		}
	}
	return mismatches
}

interface ProducerHandle {
	runId: string
	status: string
}

/**
 * Drive the REAL producer (identical construction to the incumbent
 * `produceThroughRegisteredTransport`) but deliver each authentic
 * `iteration_start`/`done` through the REGISTERED transport and invoke
 * `onFirstStart` after the first start is delivered (the bind is admitted
 * synchronously before the handler's first await).
 */
async function produceWithStartHook(sessionId: string, onFirstStart: () => void): Promise<ProducerHandle> {
	const Adapter = await loadRuntimeEventAdapter()
	const adapter = new Adapter()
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
	let startSnapshotted = false
	runtime.subscribe((event) => {
		const rt = event as unknown as AgentRuntimeEvent
		for (const legacy of adapter.translate(rt as never)) {
			const type = String(legacy.type)
			if (type === "iteration_start" || type === "done") {
				sessionHostDouble.deliver({ type: "agent_event", payload: { sessionId, event: legacy } })
				if (type === "iteration_start" && !startSnapshotted) {
					startSnapshotted = true
					onFirstStart()
				}
			}
		}
	})
	const result = await runtime.run("Read the file until the stagnation authority stops the run.")
	return { runId: result.runId, status: result.status }
}

describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-05 W3a — decisive production correspondence comparator (REAL_PRODUCTION_SEAM)", () => {
	it("W3a-1: A activation/bind/terminal then B activation/bind/terminal — observed vs executable-model expected rows", async () => {
		const fixture = JSON.parse(readFileSync(W3A_FIXTURE, "utf8")) as W3aFixture
		expect(Object.keys(fixture.rows).length).toBeGreaterThan(0)

		const c = new Controller(makeStubContext())
		const bijection = new RunIndexBijection()
		const eff = new EffectiveSettlementTracker()
		const observed: Record<string, ObservedRow> = {}

		// S0_FRESH
		observed.S0_FRESH = observeRow(c, bijection, eff)

		// S1_A_ACTIVATION: genuine initTask trusted activation (hook + streaming)
		sessionHostDouble.send.mockImplementationOnce(async (input: { sessionId?: string }) => {
			const sid = String(input.sessionId ?? "")
			await produceWithStartHook(sid, () => {
				observed.S2_A_BIND = observeRow(c, bijection, eff)
			})
			return undefined
		})
		const taskA = (await c.initTask("task W3a A")) as string
		expect(typeof taskA).toBe("string")
		observed.S1_A_ACTIVATION = observeRow(c, bijection, eff)

		await waitFor(() => observed.S2_A_BIND !== undefined, "A first start snapshot")
		await waitFor(() => authority(c).ownerRunId !== undefined, "A owner bind")
		await waitFor(() => turnStateOfSync(c).phase === "resumable", "A terminal -> resumable")
		observed.S3_A_TERMINAL = observeRow(c, bijection, eff)

		// S4_B_ACTIVATION: genuine FRESH activation on the REUSED controller
		sessionHostDouble.send.mockImplementationOnce(async (input: { sessionId?: string }) => {
			const sid = String(input.sessionId ?? "")
			await produceWithStartHook(sid, () => {
				observed.S5_B_BIND = observeRow(c, bijection, eff)
			})
			return undefined
		})
		const taskB = (await c.initTask("task W3a B")) as string
		expect(taskB).not.toBe(taskA)
		observed.S4_B_ACTIVATION = observeRow(c, bijection, eff)

		await waitFor(() => observed.S5_B_BIND !== undefined, "B first start snapshot")
		await waitFor(() => authority(c).ownerRunId !== undefined, "B owner bind")
		await waitFor(() => turnStateOfSync(c).phase === "resumable", "B terminal -> resumable")
		observed.S6_B_TERMINAL = observeRow(c, bijection, eff)

		const mismatches: Mismatch[] = []
		for (const id of Object.keys(fixture.rows)) {
			if (id === "S7_ABANDONED_NOOP") continue
			const obs = observed[id]
			expect(obs, `observed row ${id} was produced`).toBeDefined()
			mismatches.push(...compareRow(id, fixture.rows[id], obs))
		}

		console.log("OPD01C9C1C5_W3A_MISMATCHES=" + JSON.stringify(mismatches))
		expect(mismatches).toEqual([])
	})
})
