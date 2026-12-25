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

import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"

/**
 * ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-06 -- W3b REAL-SEAM CORRESPONDENCE
 * COMPARATOR (versioned successor of the C5 W3a comparator; the real-seam
 * fixture preamble above is reused VERBATIM so the SAME compiled `@cline/core`
 * Controller + registered `onSessionEvent` callback + real RuntimeEventAdapter
 * + real producer drive the trace).
 *
 * EXPECTED rows come ONLY from the executable-derived fixture
 * `tools/formal-verification/verification/opd01c9c1c6.w3b.expected-rows.json`,
 * produced by EXECUTING the compiled verified Dafny relation
 * (`opd01c9c1c6.expected-rows.gen.ts`). OBSERVED rows come ONLY from the real
 * production seam. Classification: REAL_PRODUCTION_SEAM.
 *
 * This successor closes the four bounded P1 gaps of C5:
 *   P1a  EXACT ROSTER: the expected and observed case/step ID sets are compared
 *        in BOTH directions with REQUIRED CARDINALITY. A duplicate row id, a
 *        duplicate field, a malformed/unknown row, a missing/extra id or field,
 *        a zero-row roster or a type/schema violation is a HARD FAILURE. There
 *        is NO silent skip: the C5 `if (id === "S7_ABANDONED_NOOP") continue`
 *        filter is GONE and S7 is a real compared row.
 *   P1b  ACTUAL EFFECTIVE EFFECTS: the C5 tracker kept a `Set` of
 *        `sourceOccurrence`, which measures DISTINCT OBSERVED OCCURRENCES, not
 *        publication count. The successor counts ACTUAL effective publications
 *        WITH MULTIPLICITY through the production turn-state tracker's own
 *        subscriber seam (a terminal-authority phase COMMIT), and keeps the
 *        C5 distinct-occurrence measure as a SEPARATELY NAMED diagnostic.
 *   P1c  FRESHNESS AND PROVENANCE: every recorded identity (model, harness,
 *        compiled artifact) is RE-VERIFIED against the bytes on disk BEFORE any
 *        row is consumed; a stale source, artifact, roster or receipt FAILS.
 *   P1d  TRUTHFUL PHASE PROJECTION: `c8phase` is NOT presented as an independent
 *        observation. The actual committed production phase is observed once;
 *        `c8phase` is the VERIFIED EXPLICIT PROJECTION of the truthful phase
 *        (identity except AwaitingFollowup -> Streaming), and projection
 *        consistency is asserted separately over the expected rows.
 */

const C6_FIXTURE = resolveNodePath(
	__dirname,
	"../../../../../tools/formal-verification/verification/opd01c9c1c6.w3b.expected-rows.json",
)
const REPO_ROOT = resolveNodePath(__dirname, "../../../../..")
const C6_MODEL = resolveNodePath(REPO_ROOT, "tools/formal-verification/verification/opd01c9c1c6.composed-owner-lifecycle.dfy")
const C6_HARNESS = resolveNodePath(REPO_ROOT, "tools/formal-verification/verification/opd01c9c1c6.harness.dfy")

/** The COMPARED field schema (every one of these is observed at the real seam). */
const COMPARED_FIELDS = [
	"phase",
	"c8phase",
	"ownerBound",
	"ownerRun",
	"pending",
	"gen",
	"displacedBound",
	"displacedRun",
	"eff",
] as const

/** Model-internal diagnostics recorded but NOT comparable at this seam. */
const MODEL_ONLY_FIELDS = ["stamp", "markerBound"] as const

const ALL_ROW_FIELDS = [...COMPARED_FIELDS, ...MODEL_ONLY_FIELDS] as const

interface C6Fixture {
	identity: {
		modelPath: string
		modelSha256: string
		harnessPath: string
		harnessSha256: string
		compiledJsPath: string
		compiledJsSha256: string
		nodeVersion?: string
	}
	run: { argv: string[]; exit: number; rawStdout: string }
	rowOrder: string[]
	comparedRowCount: number
	rows: Record<string, Record<string, string>>
}

const sha256OfFile = (path: string): string => createHash("sha256").update(readFileSync(path)).digest("hex")

/** Truthful-phase bijection: the committed production phase -> model TruthfulPhase. */
const PHASE_BIJECTION: Record<string, string> = {
	idle: "Idle",
	streaming: "Streaming",
	resumable: "Resumable",
	completed: "Completed",
	awaiting_followup: "AwaitingFollowup",
}

/**
 * P1d -- the VERIFIED EXPLICIT PROJECTION of the truthful phase into the
 * frozen C8 representation (identity everywhere except AwaitingFollowup, whose
 * open follow-up is NOT a settled completion and therefore projects to
 * Streaming). This is a PROJECTION of an observed value, NOT a second
 * independent observation. It matches the verified `ToC8Phase` in the model.
 */
const C8_PROJECTION: Record<string, string> = {
	Idle: "Idle",
	Streaming: "Streaming",
	Resumable: "Resumable",
	Completed: "Completed",
	AwaitingFollowup: "Streaming",
}

class RunIndexBijection {
	private readonly index = new Map<string, number>()
	of(runId: string | undefined): string {
		if (runId === undefined) return "0"
		if (!this.index.has(runId)) this.index.set(runId, this.index.size + 1)
		return String(this.index.get(runId))
	}
}

/**
 * P1b -- ACTUAL EFFECTIVE PUBLICATION TRACKER.
 *
 * The predecessor counted a `Set` of `sourceOccurrence` (distinct observed
 * occurrences). That is a DIFFERENT quantity from the number of effective
 * publications: a same-occurrence duplicate that publishes again does not grow
 * the set. This successor subscribes to the production turn-state tracker's own
 * phase-commit seam and counts EVERY committed publication whose new phase
 * carries terminal authority (resumable / completed / awaiting_followup),
 * WITH MULTIPLICITY. Control writes that are not terminal settlement (e.g. the
 * `streaming` activation write) are NOT counted. The C5 distinct-occurrence
 * measure is retained, SEPARATELY NAMED, as a diagnostic.
 */
class EffectivePublicationTracker {
	readonly publications: Array<{ phase: string; sourceOccurrence: string | null }> = []
	private readonly distinctOccurrences = new Set<string>()
	private unsubscribe: (() => void) | undefined

	attach(controller: Controller): void {
		const tracker = internals(controller).turnStateTracker as unknown as {
			subscribe?: (listener: (phase: string) => void) => () => void
		}
		if (typeof tracker.subscribe !== "function") {
			throw new Error("opd01c9c1c6: the production turn-state tracker has no subscriber seam")
		}
		this.unsubscribe = tracker.subscribe((phase: string) => {
			if (phase === "resumable" || phase === "completed" || phase === "awaiting_followup") {
				const t = turnStateOfSync(controller)
				this.publications.push({ phase, sourceOccurrence: t.sourceOccurrence ?? null })
			}
		})
	}
	detach(): void {
		this.unsubscribe?.()
		this.unsubscribe = undefined
	}
	/** ACTUAL effective publications WITH MULTIPLICITY. */
	count(): number {
		return this.publications.length
	}
	/** P1b diagnostic: distinct observed occurrences (the C5 measure). */
	distinctOccurrenceCount(): number {
		this.distinctOccurrences.clear()
		for (const publication of this.publications) {
			if (publication.sourceOccurrence !== null) this.distinctOccurrences.add(publication.sourceOccurrence)
		}
		return this.distinctOccurrences.size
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

/**
 * Observe ONE real-seam row. P1d: the actual committed production phase is read
 * ONCE; `phase` is the truthful bijection of that observation and `c8phase` is
 * the VERIFIED EXPLICIT PROJECTION of `phase` (never a second independent read).
 */
function observeRow(controller: Controller, bijection: RunIndexBijection, eff: EffectivePublicationTracker): ObservedRow {
	const a = authority(controller)
	const committed = boundary(controller).phase
	const truthful = PHASE_BIJECTION[committed] ?? committed
	return {
		phase: truthful,
		c8phase: C8_PROJECTION[truthful] ?? truthful,
		ownerBound: String(a.ownerRunId !== undefined),
		ownerRun: bijection.of(a.ownerRunId),
		pending: String(a.pendingStart),
		gen: String(a.generation),
		displacedBound: String(a.displacedRunId !== undefined),
		displacedRun: bijection.of(a.displacedRunId),
		eff: String(eff.count()),
	}
}

interface Mismatch {
	id: string
	field: string
	expected: string
	observed: string
}

interface RosterProblem {
	kind: string
	detail: string
}

function compareRow(id: string, expected: Record<string, string>, observed: ObservedRow): Mismatch[] {
	const mismatches: Mismatch[] = []
	const obsRecord = observed as unknown as Record<string, string>
	for (const field of COMPARED_FIELDS) {
		if (expected[field] !== obsRecord[field]) {
			mismatches.push({ id, field, expected: expected[field], observed: obsRecord[field] })
		}
	}
	return mismatches
}

/**
 * P1a -- STRICT ROSTER VALIDATION. Every structural defect is collected as an
 * explicit problem (never silently skipped, never repaired by filtering):
 * duplicate row ids in the recorded RAW stdout (a duplicate JSON.parse would
 * have collapsed), duplicate fields, malformed/unknown rows, missing/extra ids
 * and fields, zero rows, cardinality mismatch and type/schema violations. Both
 * set directions are compared. P1d projection consistency is asserted here too.
 */
function validateRoster(fixture: C6Fixture, observed: Record<string, ObservedRow>): RosterProblem[] {
	const problems: RosterProblem[] = []
	const expectedIds = Object.keys(fixture.rows)
	const observedIds = Object.keys(observed)

	if (expectedIds.length === 0) problems.push({ kind: "zero_rows_expected", detail: "expected roster is empty" })
	if (observedIds.length === 0) problems.push({ kind: "zero_rows_observed", detail: "observed roster is empty" })

	const rawSeenIds = new Set<string>()
	for (const line of fixture.run.rawStdout.split("\n")) {
		const trimmed = line.trim()
		if (!trimmed) continue
		const [id, ...fields] = trimmed.split("|")
		if (!id) problems.push({ kind: "malformed_row", detail: `empty id in: ${trimmed}` })
		if (rawSeenIds.has(id)) problems.push({ kind: "duplicate_row_id", detail: id })
		rawSeenIds.add(id)
		const seenFields = new Set<string>()
		for (const field of fields) {
			const eq = field.indexOf("=")
			if (eq < 0) {
				problems.push({ kind: "malformed_field", detail: `${id}: ${field}` })
				continue
			}
			const key = field.slice(0, eq)
			if (seenFields.has(key)) problems.push({ kind: "duplicate_field", detail: `${id}.${key}` })
			seenFields.add(key)
		}
		if (id !== "F2_LEGALITY_PREMISE") {
			for (const required of ALL_ROW_FIELDS) {
				if (!seenFields.has(required)) problems.push({ kind: "missing_field", detail: `${id}.${required}` })
			}
			for (const key of seenFields) {
				if (!(ALL_ROW_FIELDS as readonly string[]).includes(key)) {
					problems.push({ kind: "unknown_field", detail: `${id}.${key}` })
				}
			}
		}
	}

	for (const id of expectedIds) {
		if (!Object.hasOwn(observed, id)) {
			problems.push({ kind: "missing_observed_row", detail: id })
		}
		const expected = fixture.rows[id]
		if (id === "F2_LEGALITY_PREMISE") continue
		for (const field of ALL_ROW_FIELDS) {
			if (typeof expected[field] !== "string") {
				problems.push({ kind: "schema_violation", detail: `${id}.${field} is not a string` })
			}
		}
		if (!/^(Idle|Streaming|AwaitingFollowup|Resumable|Completed)$/.test(expected.phase)) {
			problems.push({ kind: "enum_violation", detail: `${id}.phase=${expected.phase}` })
		}
		if (!/^(true|false)$/.test(expected.ownerBound) || !/^(true|false)$/.test(expected.pending)) {
			problems.push({ kind: "type_violation", detail: `${id}: boolean field is not true|false` })
		}
		if (!/^\d+$/.test(expected.gen) || !/^\d+$/.test(expected.eff) || !/^\d+$/.test(expected.ownerRun)) {
			problems.push({ kind: "type_violation", detail: `${id}: numeric field is not a nat` })
		}
	}
	for (const id of observedIds) {
		if (!Object.hasOwn(fixture.rows, id)) {
			problems.push({ kind: "extra_observed_row", detail: id })
		}
	}

	const comparedExpected = expectedIds.filter((id) => id !== "F2_LEGALITY_PREMISE")
	if (comparedExpected.length !== fixture.comparedRowCount) {
		problems.push({
			kind: "cardinality_mismatch",
			detail: `fixture.comparedRowCount=${fixture.comparedRowCount} but ${comparedExpected.length} compared rows are present`,
		})
	}
	if (observedIds.length !== comparedExpected.length) {
		problems.push({
			kind: "cardinality_mismatch",
			detail: `observed ${observedIds.length} rows but ${comparedExpected.length} were required`,
		})
	}

	// P1d PROJECTION CONSISTENCY (separately asserted, never assumed).
	for (const id of comparedExpected) {
		const row = fixture.rows[id]
		const projected = C8_PROJECTION[row.phase]
		if (projected === undefined) {
			problems.push({ kind: "projection_unknown_phase", detail: `${id}.phase=${row.phase}` })
		} else if (row.c8phase !== projected) {
			problems.push({
				kind: "projection_inconsistent",
				detail: `${id}: c8phase=${row.c8phase} but projection(${row.phase})=${projected}`,
			})
		}
	}

	return problems
}

/**
 * P1c -- FRESHNESS AND PROVENANCE. Re-verify EVERY recorded identity against the
 * bytes on disk BEFORE any row is consumed. A stale model, harness, compiled
 * artifact, roster or receipt FAILS here (a historical /tmp path or a cached
 * JSON is not qualification).
 */
function verifyIdentity(fixture: C6Fixture): string[] {
	const problems: string[] = []
	if (!existsSync(C6_MODEL)) problems.push(`model is missing: ${C6_MODEL}`)
	else if (sha256OfFile(C6_MODEL) !== fixture.identity.modelSha256) {
		problems.push(`stale model: on-disk ${sha256OfFile(C6_MODEL)} != recorded ${fixture.identity.modelSha256}`)
	}
	if (!existsSync(C6_HARNESS)) problems.push(`harness is missing: ${C6_HARNESS}`)
	else if (sha256OfFile(C6_HARNESS) !== fixture.identity.harnessSha256) {
		problems.push(`stale harness: on-disk ${sha256OfFile(C6_HARNESS)} != recorded ${fixture.identity.harnessSha256}`)
	}
	const recordedCompiled = fixture.identity.compiledJsPath
	// A repo-relative recorded path is resolved against the REPOSITORY ROOT (the
	// comparator runs with the extension package as its cwd).
	const compiled = recordedCompiled ? resolveNodePath(REPO_ROOT, recordedCompiled) : recordedCompiled
	if (!compiled || !existsSync(compiled)) {
		problems.push(`compiled artifact is not present (a historical path is not qualification): ${compiled}`)
	} else if (sha256OfFile(compiled) !== fixture.identity.compiledJsSha256) {
		problems.push(
			`stale compiled artifact: on-disk ${sha256OfFile(compiled)} != recorded ${fixture.identity.compiledJsSha256}`,
		)
	}
	if (fixture.run.exit !== 0) problems.push(`recorded oracle exit was ${fixture.run.exit}, not 0`)
	return problems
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

describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-06 W3b -- real-seam correspondence comparator (REAL_PRODUCTION_SEAM)", () => {
	it("W3b-1: S0..S8 (S7 abandoned fence INCLUDED, skipped=0) -- observed vs executable-model expected rows", async () => {
		const fixture = JSON.parse(readFileSync(C6_FIXTURE, "utf8")) as C6Fixture

		// P1c -- verify EVERY identity BEFORE consuming a single row.
		const identityProblems = verifyIdentity(fixture)
		console.log("OPD01C9C1C6_IDENTITY_PROBLEMS=" + JSON.stringify(identityProblems))
		expect(identityProblems).toEqual([])

		const c = new Controller(makeStubContext())
		const bijection = new RunIndexBijection()
		const eff = new EffectivePublicationTracker()
		eff.attach(c)
		const observed: Record<string, ObservedRow> = {}

		try {
			// S0_FRESH
			observed.S0_FRESH = observeRow(c, bijection, eff)

			// S1_A_ACTIVATION: genuine initTask trusted activation (hook + streaming)
			sessionHostDouble.send.mockImplementationOnce(async (input: { sessionId?: string }) => {
				await produceWithStartHook(String(input.sessionId ?? ""), () => {
					observed.S2_A_BIND = observeRow(c, bijection, eff)
				})
				return undefined
			})
			const taskA = (await c.initTask("task C6 A")) as string
			expect(typeof taskA).toBe("string")
			observed.S1_A_ACTIVATION = observeRow(c, bijection, eff)

			await waitFor(() => observed.S2_A_BIND !== undefined, "A first start snapshot")
			await waitFor(() => authority(c).ownerRunId !== undefined, "A owner bind")
			await waitFor(() => turnStateOfSync(c).phase === "resumable", "A terminal -> resumable")
			observed.S3_A_TERMINAL = observeRow(c, bijection, eff)

			// ---- The abandoned IN-FLIGHT operation (real deferred start seam) ----
			let resolveDeferred: (value: { sessionId: string }) => void = () => {}
			const deferred = new Promise<{ sessionId: string }>((resolve) => {
				resolveDeferred = resolve
			})
			let startReachedResolve: () => void = () => {}
			const startReached = new Promise<void>((resolve) => {
				startReachedResolve = resolve
			})
			const captured: Array<{ sessionId: string }> = []
			sessionHostDouble.start.mockImplementationOnce((input: { config?: { sessionId?: string } }) => {
				const sid = input?.config?.sessionId?.trim() || "c6-deferred-session"
				captured.push({ sessionId: sid })
				startReachedResolve()
				return deferred
			})
			const abandonedPromise = c.initTask("task C6 superseded intent")
			await startReached

			// S4_B_ACTIVATION: genuine FRESH activation on the REUSED controller.
			// (This also supersedes the abandoned operation's fence.)
			sessionHostDouble.send.mockImplementationOnce(async (input: { sessionId?: string }) => {
				await produceWithStartHook(String(input.sessionId ?? ""), () => {
					observed.S5_B_BIND = observeRow(c, bijection, eff)
				})
				return undefined
			})
			const taskB = (await c.initTask("task C6 B")) as string
			expect(taskB).not.toBe(taskA)
			observed.S4_B_ACTIVATION = observeRow(c, bijection, eff)

			await waitFor(() => observed.S5_B_BIND !== undefined, "B first start snapshot")
			await waitFor(() => authority(c).ownerRunId !== undefined, "B owner bind")
			await waitFor(() => turnStateOfSync(c).phase === "resumable", "B terminal -> resumable")
			observed.S6_B_TERMINAL = observeRow(c, bijection, eff)

			// Snapshot the settled B authority + exact boundary (writer/seq) and
			// the dispatch count BEFORE releasing the abandoned operation.
			const authorityAtS7 = authority(c)
			const boundaryAtS7 = boundary(c)
			const occurrenceAtS7 = turnStateOfSync(c).sourceOccurrence
			const sendCountAtS7 = sessionHostDouble.send.mock.calls.length

			// S7 -- release the abandoned operation AFTER B settled. It must
			// abandon at the fence: NOTHING attributable to it moves.
			resolveDeferred(captured[0] ?? { sessionId: "c6-deferred-session" })
			const abandonedResult = await abandonedPromise
			expect(abandonedResult).toBeUndefined()
			await settle()
			observed.S7_ABANDONED_A_AFTER_B_SETTLED = observeRow(c, bijection, eff)

			// The S7 INVARIANCE the ACT requires, observed directly: exact
			// unchanged accepted owner / pending / displaced / generation / phase /
			// writer / seq / occurrence, and NO dispatch attributable to abandoned A.
			expect(authority(c)).toEqual(authorityAtS7)
			expect(boundary(c).phase).toBe(boundaryAtS7.phase)
			expect(boundary(c).writerId).toBe(boundaryAtS7.writerId)
			expect(boundary(c).seq).toBe(boundaryAtS7.seq)
			expect(turnStateOfSync(c).sourceOccurrence).toBe(occurrenceAtS7)
			expect(sessionHostDouble.send.mock.calls.length).toBe(sendCountAtS7)

			// S8 -- POSITIVE CONTROL: a CURRENT permitted operation still proceeds.
			sessionHostDouble.send.mockImplementationOnce(async () => undefined)
			const taskC = (await c.initTask("task C6 positive control")) as string
			expect(typeof taskC).toBe("string")
			observed.S8_CURRENT_OPERATION_PROCEEDS = observeRow(c, bijection, eff)

			// P1a -- strict roster validation (both directions + cardinality).
			const rosterProblems = validateRoster(fixture, observed)
			console.log("OPD01C9C1C6_ROSTER_PROBLEMS=" + JSON.stringify(rosterProblems))
			expect(rosterProblems).toEqual([])

			// Compare EVERY required row. NO skip, NO filter.
			const mismatches: Mismatch[] = []
			for (const id of fixture.rowOrder) {
				if (id === "F2_LEGALITY_PREMISE") continue
				mismatches.push(...compareRow(id, fixture.rows[id], observed[id]))
			}
			console.log("OPD01C9C1C6_W3B_MISMATCHES=" + JSON.stringify(mismatches))

			// P1b -- record the ACTUAL effective publications and the distinct
			// occurrence diagnostic separately.
			console.log("OPD01C9C1C6_EFFECTIVE_PUBLICATIONS=" + JSON.stringify(eff.publications))
			console.log("OPD01C9C1C6_DISTINCT_OCCURRENCES=" + String(eff.distinctOccurrenceCount()))

			expect(mismatches).toEqual([])
		} finally {
			eff.detach()
		}
	})
})
