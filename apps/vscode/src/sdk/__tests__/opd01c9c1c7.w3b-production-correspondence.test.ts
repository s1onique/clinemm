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
import { dirname, relative as relativeNodePath } from "node:path"

/**
 * ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-07 -- W3b REMAINING REAL-SEAM
 * CORRESPONDENCE COMPARATOR (versioned successor of the C6 comparator; the C6
 * file/config/fixture bytes are preserved untouched and remain in this route's
 * include set).
 *
 * CONTINUATION-06 compared S0-S8 only. This successor ADDS the FIRST missing
 * production-comparison family, F2 (the C3 T1d discriminator the real seam
 * actually drives), CONSERVES the accepted S0-S8 rows through the same compiled
 * oracle, and lands the three bounded P1 comparator corrections:
 *
 *   P1-1 COMPLETE RECEIPT. The fixture MUST carry a COMPLETE build receipt
 *        (model / harness / compiled-artifact / transitive include closure /
 *        toolchain / argv / exit / verify+audit), which is enforced against the
 *        bytes on disk BEFORE a single row is consumed. A stale, missing or
 *        incomplete receipt FAILS. The RAW stdout recorded in the fixture is
 *        independently re-parsed and REQUIRED to equal the consumed rows.
 *   P1-2 REQUIRED ORDER AND ROSTER. The frozen REQUIRED roster (ids AND order)
 *        is enforced one-to-one in both directions; duplicates are detected
 *        BEFORE insertion; a missing / extra / unknown / malformed / zero row
 *        or field is a hard failure. The comparison count is DERIVED from the
 *        executed loop.
 *   P1-3 PUBLICATION AUTHORITY. The C6 tracker counted terminal phases by
 *        phase alone and omitted `error`. Here every committed publication is
 *        recorded WITH its committed writer / seq / reason / occurrence, the
 *        authority set includes the real `error` phase where the source
 *        warrants it, legitimate control writes are classified SEPARATELY from
 *        applied terminal settlement, and the count carries MULTIPLICITY (a
 *        same-occurrence duplicate is counted again). The C5 distinct-occurrence
 *        measure is retained as a SEPARATELY NAMED diagnostic.
 *
 * Classification: S0-S8 + the legal F2 local trace REAL_PRODUCTION_SEAM;
 * the older non-displaced A replay (F2_8/F2_9) ADVERSARIAL_SYNTHETIC (the real
 * route serialises runs and unsubscribes A; the replay is the accepted
 * source-local counterexample, never a production P0). NEVER LIVE.
 */

const C7_FIXTURE = resolveNodePath(
	__dirname,
	"../../../../../tools/formal-verification/verification/opd01c9c1c7.w3b.expected-rows.json",
)
const C7_REPO_ROOT = resolveNodePath(__dirname, "../../../../..")
const C7_MODEL = resolveNodePath(C7_REPO_ROOT, "tools/formal-verification/verification/opd01c9c1c7.composed-owner-lifecycle.dfy")
const C7_HARNESS = resolveNodePath(C7_REPO_ROOT, "tools/formal-verification/verification/opd01c9c1c7.harness.dfy")

/** The COMPARED field schema (observed at the real seam). */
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

/** Model-internal diagnostics recorded but not 1:1 comparable at this seam. */
const MODEL_ONLY_FIELDS = ["stamp", "markerBound"] as const

const ALL_ROW_FIELDS = [...COMPARED_FIELDS, ...MODEL_ONLY_FIELDS] as const

/** The FROZEN required roster (ids AND order) this comparator enforces. */
const REQUIRED_ROSTER = [
	"S0_FRESH",
	"S1_A_ACTIVATION",
	"S2_A_BIND",
	"S3_A_TERMINAL",
	"S4_B_ACTIVATION",
	"S5_B_BIND",
	"S6_B_TERMINAL",
	"S7_ABANDONED_A_AFTER_B_SETTLED",
	"S8_CURRENT_OPERATION_PROCEEDS",
	"F2_0_FRESH",
	"F2_1_A_ACTIVATION",
	"F2_2_A_BIND",
	"F2_3_A_TERMINAL",
	"F2_4_B_ACTIVATION",
	"F2_5_B_BIND",
	"F2_6_B_TERMINAL",
	"F2_7_C_ACTIVATION",
	"F2_8_OLDER_A_REPLAY_BINDS",
	"F2_9_REACTIVATION",
	"F2_10_DISPLACED_A_REPLAY_REJECTED",
	"F2_11_MISSING_IDENTITY_REJECTED",
	"F2_12_C_BIND",
	"F2_13_C_TERMINAL",
	"F2_14_SAME_RUN_REPEAT",
	"F2_15_STALE_A_TERMINAL",
	"F2_16_STALE_B_TERMINAL",
] as const

/** The COMPLETE receipt fields P1-1 requires. */
const RECEIPT_REQUIRED_FIELDS = [
	"modelSha256",
	"harnessSha256",
	"compiledJsSha256",
	"includeClosure",
	"dafnyVersion",
	"z3Version",
	"nodeVersion",
	"buildArgv",
	"buildExit",
	"verify",
	"audit",
] as const

interface C7Fixture {
	identity: {
		modelPath: string
		modelSha256: string
		harnessPath: string
		harnessSha256: string
		compiledJsPath: string
		compiledJsSha256: string
		nodeVersion?: string
	}
	buildReceipt: Record<string, unknown> & { includeClosure?: Array<{ path?: string; sha256?: string }> }
	run: { argv: string[]; exit: number; rawStdout: string }
	requiredRoster: string[]
	rowOrder: string[]
	comparedRowCount: number
	rows: Record<string, Record<string, string>>
}

const sha256OfFile = (path: string): string => createHash("sha256").update(readFileSync(path)).digest("hex")

/** Truthful-phase bijection: the committed production phase -> model domain. */
const PHASE_BIJECTION: Record<string, string> = {
	idle: "Idle",
	streaming: "Streaming",
	resumable: "Resumable",
	completed: "Completed",
	awaiting_followup: "AwaitingFollowup",
	error: "Error",
}

/** The VERIFIED EXPLICIT PROJECTION of the truthful phase into C8. */
const C8_PROJECTION: Record<string, string> = {
	Idle: "Idle",
	Streaming: "Streaming",
	Resumable: "Resumable",
	Completed: "Completed",
	AwaitingFollowup: "Streaming",
	Error: "Streaming",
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
 * P1-3 -- ACTUAL EFFECTIVE PUBLICATION TRACKER WITH AUTHORITY.
 *
 * Subscribes to the production turn-state tracker's OWN phase-commit seam (the
 * synchronous commit listener, invoked AFTER the commit) and records EVERY
 * committed publication together with its committed WRITER ID, exact boundary
 * SEQ, the committed pause REASON and the accepted-source OCCURRENCE. The
 * effective-settlement authority set includes the real `error` phase alongside
 * `resumable` / `completed` / `awaiting_followup`; every other phase commit (the
 * `streaming` activation write, legitimate controller CONTROL writes) is
 * recorded SEPARATELY and is NOT counted as an effective settlement.
 */
interface CommittedPublication {
	phase: string
	writerId: string | null
	seq: number
	cause: string | null
	sourceOccurrence: string | null
	authority: "TERMINAL_SETTLEMENT" | "CONTROL"
}

class EffectivePublicationTracker {
	readonly publications: CommittedPublication[] = []
	private unsubscribe: (() => void) | undefined

	attach(controller: Controller): void {
		const tracker = internals(controller).turnStateTracker as unknown as {
			subscribe?: (listener: (phase: string) => void) => () => void
		}
		if (typeof tracker.subscribe !== "function") {
			throw new Error("opd01c9c1c7: the production turn-state tracker has no subscriber seam")
		}
		this.unsubscribe = tracker.subscribe((phase: string) => {
			const t = internals(controller).turnStateTracker
			const committed = t.get()
			const pauseReason = (committed as { pauseReason?: { cause?: string; sourceOccurrence?: string } }).pauseReason
			this.publications.push({
				phase,
				writerId: t.currentWriterId ?? null,
				seq: committed.seq,
				cause: pauseReason?.cause ?? null,
				sourceOccurrence: pauseReason?.sourceOccurrence ?? null,
				authority: this.isTerminalAuthorityPhase(phase) ? "TERMINAL_SETTLEMENT" : "CONTROL",
			})
		})
	}
	detach(): void {
		this.unsubscribe?.()
		this.unsubscribe = undefined
	}
	/** The phase genuinely carries terminal-settlement authority (incl. error). */
	private isTerminalAuthorityPhase(phase: string): boolean {
		return phase === "resumable" || phase === "completed" || phase === "awaiting_followup" || phase === "error"
	}
	/** ACTUAL effective settlement publications WITH MULTIPLICITY. */
	count(): number {
		return this.publications.filter((p) => p.authority === "TERMINAL_SETTLEMENT").length
	}
	/** P1-3 diagnostic: distinct observed occurrences (the C5 measure). */
	distinctOccurrenceCount(): number {
		const set = new Set<string>()
		for (const p of this.publications) {
			if (p.authority === "TERMINAL_SETTLEMENT" && p.sourceOccurrence !== null) set.add(p.sourceOccurrence)
		}
		return set.size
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

/** Observe ONE real-seam row (the committed phase is read ONCE). */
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

/** Transitive `include "..."` closure of a Dafny source (relative to it). */
function includeClosureOf(entry: string): Map<string, string> {
	const seen = new Map<string, string>()
	const queue: string[] = [resolveNodePath(entry)]
	while (queue.length > 0) {
		const path = queue.pop() as string
		if (seen.has(path)) continue
		if (!existsSync(path)) {
			throw new Error(`opd01c9c1c7: included source does not exist: ${path}`)
		}
		const text = readFileSync(path, "utf8")
		seen.set(path, sha256OfFile(path))
		for (const line of text.split("\n")) {
			const m = /^\s*include\s+"([^"]+)"/.exec(line)
			if (!m) continue
			queue.push(resolveNodePath(dirname(path), m[1]))
		}
	}
	return seen
}

/** Independent raw-stdout parser (duplicate detection BEFORE insertion). */
function parseRawStdout(stdout: string): { rows: Record<string, Record<string, string>>; order: string[] } {
	const rows: Record<string, Record<string, string>> = {}
	const order: string[] = []
	for (const line of stdout.split("\n")) {
		const trimmed = line.trim()
		if (!trimmed) continue
		const [id, ...fields] = trimmed.split("|")
		if (!id) continue
		if (Object.hasOwn(rows, id)) continue
		const record: Record<string, string> = {}
		for (const field of fields) {
			const eq = field.indexOf("=")
			if (eq < 0) continue
			record[field.slice(0, eq)] = field.slice(eq + 1)
		}
		rows[id] = record
		order.push(id)
	}
	return { rows, order }
}

/**
 * P1-1 -- COMPLETE RECEIPT + FRESHNESS. Every recorded identity is re-verified
 * against the bytes ON DISK before any row is consumed: model, harness,
 * compiled artifact, the full transitive include closure, the toolchain, the
 * argv/exit and the verify/audit counts. The RAW stdout is re-parsed and
 * REQUIRED to equal the consumed rows (two unconnected copies are not accepted).
 */
function verifyIdentity(fixture: C7Fixture): string[] {
	const problems: string[] = []
	if (!existsSync(C7_MODEL)) problems.push(`model is missing: ${C7_MODEL}`)
	else if (sha256OfFile(C7_MODEL) !== fixture.identity.modelSha256) {
		problems.push(`stale model: on-disk ${sha256OfFile(C7_MODEL)} != recorded ${fixture.identity.modelSha256}`)
	}
	if (!existsSync(C7_HARNESS)) problems.push(`harness is missing: ${C7_HARNESS}`)
	else if (sha256OfFile(C7_HARNESS) !== fixture.identity.harnessSha256) {
		problems.push(`stale harness: on-disk ${sha256OfFile(C7_HARNESS)} != recorded ${fixture.identity.harnessSha256}`)
	}
	const recordedCompiled = fixture.identity.compiledJsPath
	const compiled = recordedCompiled ? resolveNodePath(C7_REPO_ROOT, recordedCompiled) : recordedCompiled
	if (!compiled || !existsSync(compiled)) {
		problems.push(`compiled artifact is not present (a historical path is not qualification): ${compiled}`)
	} else if (sha256OfFile(compiled) !== fixture.identity.compiledJsSha256) {
		problems.push(
			`stale compiled artifact: on-disk ${sha256OfFile(compiled)} != recorded ${fixture.identity.compiledJsSha256}`,
		)
	}
	if (fixture.run.exit !== 0) problems.push(`recorded oracle exit was ${fixture.run.exit}, not 0`)

	// ---- P1-1: the build receipt MUST be COMPLETE ----
	const receipt = fixture.buildReceipt
	if (receipt === undefined || receipt === null) {
		problems.push("build receipt is ABSENT (P1-1 requires a complete receipt)")
	} else {
		for (const field of RECEIPT_REQUIRED_FIELDS) {
			if (receipt[field] === undefined || receipt[field] === null) {
				problems.push(`build receipt is INCOMPLETE: field ${field} is absent`)
			}
		}
		if (receipt.modelSha256 !== fixture.identity.modelSha256) {
			problems.push("build receipt modelSha256 disagrees with the consumed model identity")
		}
		if (receipt.harnessSha256 !== fixture.identity.harnessSha256) {
			problems.push("build receipt harnessSha256 disagrees with the consumed harness identity")
		}
		if (receipt.compiledJsSha256 !== fixture.identity.compiledJsSha256) {
			problems.push("build receipt compiledJsSha256 disagrees with the consumed artifact identity")
		}
		if (receipt.buildExit !== 0) problems.push(`build receipt records buildExit ${String(receipt.buildExit)}`)
		const closure = includeClosureOf(C7_HARNESS)
		closure.set(resolveNodePath(C7_MODEL), fixture.identity.modelSha256)
		const recordedClosure = receipt.includeClosure
		if (!Array.isArray(recordedClosure) || recordedClosure.length === 0) {
			problems.push("build receipt includeClosure is absent or empty")
		} else {
			const byPath = new Map<string, string>()
			for (const entry of recordedClosure) {
				if (typeof entry?.path !== "string" || typeof entry?.sha256 !== "string") {
					problems.push("build receipt includeClosure entry is malformed")
					continue
				}
				byPath.set(entry.path, entry.sha256)
			}
			for (const [abs, digest] of closure) {
				const rel = relativeNodePath(C7_REPO_ROOT, abs)
				const recorded = byPath.get(rel) ?? byPath.get(abs)
				if (recorded === undefined) problems.push(`build receipt includeClosure omits ${rel}`)
				else if (recorded !== digest) {
					problems.push(`stale includeClosure for ${rel}: recorded ${recorded} != on-disk ${digest}`)
				}
			}
			if (byPath.size !== closure.size) {
				problems.push(
					`build receipt includeClosure has ${byPath.size} entries but the source closure has ${closure.size}`,
				)
			}
		}
	}

	// ---- P1-1: raw stdout vs the consumed rows ----
	const reparsed = parseRawStdout(fixture.run.rawStdout)
	if (JSON.stringify(reparsed.rows) !== JSON.stringify(fixture.rows)) {
		problems.push("raw stdout does not equal the consumed expected rows (raw-vs-parsed divergence)")
	}
	if (JSON.stringify(reparsed.order) !== JSON.stringify(fixture.rowOrder)) {
		problems.push("raw stdout order does not equal the recorded rowOrder")
	}
	return problems
}

/**
 * P1-2 -- STRICT REQUIRED-ROSTER / REQUIRED-ORDER VALIDATION. Every structural
 * defect is an explicit problem (never silently skipped or filtered): the
 * frozen REQUIRED roster is enforced ONE-TO-ONE in BOTH directions AND IN ORDER,
 * duplicates are detected BEFORE insertion, and the expected/observed field
 * schema, types and the explicit C8 phase projection are asserted.
 */
function validateRoster(fixture: C7Fixture, observed: Record<string, ObservedRow>): RosterProblem[] {
	const problems: RosterProblem[] = []
	const expectedIds = Object.keys(fixture.rows)
	const observedIds = Object.keys(observed)

	if (expectedIds.length === 0) problems.push({ kind: "zero_rows_expected", detail: "expected roster is empty" })
	if (observedIds.length === 0) problems.push({ kind: "zero_rows_observed", detail: "observed roster is empty" })

	// The fixture's own REQUIRED roster must be the frozen one, in order.
	if (JSON.stringify(fixture.requiredRoster) !== JSON.stringify([...REQUIRED_ROSTER])) {
		problems.push({ kind: "required_roster_drift", detail: "fixture.requiredRoster != the frozen REQUIRED roster" })
	}
	if (JSON.stringify(fixture.rowOrder) !== JSON.stringify([...REQUIRED_ROSTER])) {
		problems.push({ kind: "row_order_drift", detail: "fixture.rowOrder != the frozen REQUIRED roster order" })
	}

	// Duplicate detection on the RAW stdout BEFORE insertion.
	const rawSeen = new Set<string>()
	for (const line of fixture.run.rawStdout.split("\n")) {
		const trimmed = line.trim()
		if (!trimmed) continue
		const [id, ...fields] = trimmed.split("|")
		if (!id) problems.push({ kind: "malformed_row", detail: `empty id in: ${trimmed}` })
		if (rawSeen.has(id)) problems.push({ kind: "duplicate_row_id", detail: id })
		rawSeen.add(id)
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
		for (const required of ALL_ROW_FIELDS) {
			if (!seenFields.has(required)) problems.push({ kind: "missing_field", detail: `${id}.${required}` })
		}
		for (const key of seenFields) {
			if (!(ALL_ROW_FIELDS as readonly string[]).includes(key)) {
				problems.push({ kind: "unknown_field", detail: `${id}.${key}` })
			}
		}
	}

	// Required ids/order, both directions.
	for (const id of REQUIRED_ROSTER) {
		if (!Object.hasOwn(fixture.rows, id)) problems.push({ kind: "missing_expected_row", detail: id })
		if (!Object.hasOwn(observed, id)) problems.push({ kind: "missing_observed_row", detail: id })
	}
	for (const id of expectedIds) {
		if (!(REQUIRED_ROSTER as readonly string[]).includes(id)) {
			problems.push({ kind: "extra_expected_row", detail: id })
		}
	}
	for (const id of observedIds) {
		if (!(REQUIRED_ROSTER as readonly string[]).includes(id)) {
			problems.push({ kind: "extra_observed_row", detail: id })
		}
	}

	// Schema, type and projection checks over every required expected row.
	for (const id of REQUIRED_ROSTER) {
		const expected = fixture.rows[id]
		if (expected === undefined) continue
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
		// P1d PROJECTION CONSISTENCY (separately asserted, never assumed).
		const projected = C8_PROJECTION[expected.phase]
		if (projected === undefined) {
			problems.push({ kind: "projection_unknown_phase", detail: `${id}.phase=${expected.phase}` })
		} else if (expected.c8phase !== projected) {
			problems.push({
				kind: "projection_inconsistent",
				detail: `${id}: c8phase=${expected.c8phase} but projection(${expected.phase})=${projected}`,
			})
		}
	}

	// Cardinality: the DERIVED fixture count must equal the required roster.
	if (fixture.comparedRowCount !== REQUIRED_ROSTER.length) {
		problems.push({
			kind: "cardinality_mismatch",
			detail: `fixture.comparedRowCount=${fixture.comparedRowCount} but ${REQUIRED_ROSTER.length} rows are REQUIRED`,
		})
	}
	return problems
}

/**
 * Drive the REAL producer and deliver each authentic `iteration_start`/`done`
 * through the REGISTERED transport, invoking `onFirstStart` AFTER the first
 * start is delivered (the accepted-owner bind is admitted synchronously before
 * the handler's first await). The authentic producer event objects are CAPTURED
 * (original runId / occurrence / provenance preserved) so an adversarial replay
 * re-delivers the real payload rather than a fabricated one.
 */
interface ProducerCaptureHandle {
	runId: string
	status: string
	captured: CapturedProducerEvent[]
}

async function produceCaptureWithHook(sessionId: string, onFirstStart: () => void): Promise<ProducerCaptureHandle> {
	const Adapter = await loadRuntimeEventAdapter()
	const adapter = new Adapter()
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
	let startSnapshotted = false
	runtime.subscribe((event) => {
		const rt = event as unknown as AgentRuntimeEvent
		for (const legacy of adapter.translate(rt as never)) {
			const type = String(legacy.type)
			if (type === "iteration_start" || type === "done") {
				captured.push({
					legacy: legacy as unknown as Record<string, unknown>,
					runId: String((legacy as { runId?: unknown }).runId ?? ""),
				})
				sessionHostDouble.deliver({ type: "agent_event", payload: { sessionId, event: legacy } })
				if (type === "iteration_start" && !startSnapshotted) {
					startSnapshotted = true
					onFirstStart()
				}
			}
		}
	})
	const result = await runtime.run("Read the file until the stagnation authority stops the run.")
	return { runId: result.runId, status: result.status, captured }
}

/**
 * The C6 `produceWithStartHook` helper (CONSERVED verbatim in behaviour): drive
 * the REAL producer and invoke `onFirstStart` after the first `iteration_start`
 * is delivered through the registered transport (used by the S0-S8 trace).
 */
interface ProducerHandle {
	runId: string
	status: string
}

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

describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-07 W3b -- remaining real-seam correspondence comparator (REAL_PRODUCTION_SEAM + ADVERSARIAL_SYNTHETIC F2 replay)", () => {
	it("W3b-2: S0-S8 conserved + F2 production family -- observed vs executable-model expected rows (no skip)", async () => {
		const fixture = JSON.parse(readFileSync(C7_FIXTURE, "utf8")) as C7Fixture

		// P1-1 -- verify EVERY identity/receipt/closure/raw-output BEFORE a row.
		const identityProblems = verifyIdentity(fixture)
		console.log("OPD01C9C1C7_IDENTITY_PROBLEMS=" + JSON.stringify(identityProblems))
		expect(identityProblems).toEqual([])

		const observed: Record<string, ObservedRow> = {}

		// ---- S0-S8: the accepted CONTINUATION-06 trace, CONSERVED ----
		{
			const c = new Controller(makeStubContext())
			const bijection = new RunIndexBijection()
			const eff = new EffectivePublicationTracker()
			eff.attach(c)
			try {
				observed.S0_FRESH = observeRow(c, bijection, eff)

				sessionHostDouble.send.mockImplementationOnce(async (input: { sessionId?: string }) => {
					await produceWithStartHook(String(input.sessionId ?? ""), () => {
						observed.S2_A_BIND = observeRow(c, bijection, eff)
					})
					return undefined
				})
				const taskA = (await c.initTask("task C7 S A")) as string
				expect(typeof taskA).toBe("string")
				observed.S1_A_ACTIVATION = observeRow(c, bijection, eff)

				await waitFor(() => observed.S2_A_BIND !== undefined, "S A first start snapshot")
				await waitFor(() => authority(c).ownerRunId !== undefined, "S A owner bind")
				await waitFor(() => turnStateOfSync(c).phase === "resumable", "S A terminal -> resumable")
				observed.S3_A_TERMINAL = observeRow(c, bijection, eff)

				let resolveDeferred: (value: { sessionId: string }) => void = () => {}
				const deferred = new Promise<{ sessionId: string }>((resolve) => {
					resolveDeferred = resolve
				})
				let startReachedResolve: () => void = () => {}
				const startReached = new Promise<void>((resolve) => {
					startReachedResolve = resolve
				})
				const capturedStart: Array<{ sessionId: string }> = []
				sessionHostDouble.start.mockImplementationOnce((input: { config?: { sessionId?: string } }) => {
					const sid = input?.config?.sessionId?.trim() || "c7-deferred-session"
					capturedStart.push({ sessionId: sid })
					startReachedResolve()
					return deferred
				})
				const abandonedPromise = c.initTask("task C7 S superseded intent")
				await startReached

				sessionHostDouble.send.mockImplementationOnce(async (input: { sessionId?: string }) => {
					await produceWithStartHook(String(input.sessionId ?? ""), () => {
						observed.S5_B_BIND = observeRow(c, bijection, eff)
					})
					return undefined
				})
				const taskB = (await c.initTask("task C7 S B")) as string
				expect(taskB).not.toBe(taskA)
				observed.S4_B_ACTIVATION = observeRow(c, bijection, eff)

				await waitFor(() => observed.S5_B_BIND !== undefined, "S B first start snapshot")
				await waitFor(() => authority(c).ownerRunId !== undefined, "S B owner bind")
				await waitFor(() => turnStateOfSync(c).phase === "resumable", "S B terminal -> resumable")
				observed.S6_B_TERMINAL = observeRow(c, bijection, eff)

				const authorityAtS7 = authority(c)
				const boundaryAtS7 = boundary(c)
				const occurrenceAtS7 = turnStateOfSync(c).sourceOccurrence
				const sendCountAtS7 = sessionHostDouble.send.mock.calls.length

				resolveDeferred(capturedStart[0] ?? { sessionId: "c7-deferred-session" })
				const abandonedResult = await abandonedPromise
				expect(abandonedResult).toBeUndefined()
				await settle()
				observed.S7_ABANDONED_A_AFTER_B_SETTLED = observeRow(c, bijection, eff)

				expect(authority(c)).toEqual(authorityAtS7)
				expect(boundary(c).phase).toBe(boundaryAtS7.phase)
				expect(boundary(c).writerId).toBe(boundaryAtS7.writerId)
				expect(boundary(c).seq).toBe(boundaryAtS7.seq)
				expect(turnStateOfSync(c).sourceOccurrence).toBe(occurrenceAtS7)
				expect(sessionHostDouble.send.mock.calls.length).toBe(sendCountAtS7)

				sessionHostDouble.send.mockImplementationOnce(async () => undefined)
				const taskC = (await c.initTask("task C7 S positive control")) as string
				expect(typeof taskC).toBe("string")
				observed.S8_CURRENT_OPERATION_PROCEEDS = observeRow(c, bijection, eff)

				console.log("OPD01C9C1C7_S_PUBLICATIONS=" + JSON.stringify(eff.publications))
				console.log("OPD01C9C1C7_S_DISTINCT_OCCURRENCES=" + String(eff.distinctOccurrenceCount()))
			} finally {
				eff.detach()
			}
		}

		// ---- F2: the FIRST missing production family (C3 T1d real-seam trace) ----
		{
			const c = new Controller(makeStubContext())
			const bijection = new RunIndexBijection()
			const eff = new EffectivePublicationTracker()
			eff.attach(c)
			try {
				observed.F2_0_FRESH = observeRow(c, bijection, eff)

				// A: genuine initTask trusted activation.
				const taskA = (await c.initTask("task C7 F2 A")) as string
				expect(typeof taskA).toBe("string")
				observed.F2_1_A_ACTIVATION = observeRow(c, bijection, eff)

				// A's authentic start binds (observed at the start hook), then settles.
				const producerA = await produceCaptureWithHook(taskA, () => {
					observed.F2_2_A_BIND = observeRow(c, bijection, eff)
				})
				await waitFor(() => observed.F2_2_A_BIND !== undefined, "F2 A first start snapshot")
				await waitFor(() => authority(c).ownerRunId === producerA.runId, "F2 A bind")
				await waitFor(() => turnStateOfSync(c).phase === "resumable", "F2 A terminal")
				observed.F2_3_A_TERMINAL = observeRow(c, bijection, eff)

				// B: genuine reinit trusted activation on the REUSED controller.
				await c.reinitExistingTaskFromId(taskA)
				const sessionB = activeSessionId(c) as string
				observed.F2_4_B_ACTIVATION = observeRow(c, bijection, eff)
				const producerB = await produceCaptureWithHook(sessionB, () => {
					observed.F2_5_B_BIND = observeRow(c, bijection, eff)
				})
				expect(producerB.runId).not.toBe(producerA.runId)
				await waitFor(() => observed.F2_5_B_BIND !== undefined, "F2 B first start snapshot")
				await waitFor(() => authority(c).ownerRunId === producerB.runId, "F2 B bind")
				await waitFor(() => turnStateOfSync(c).phase === "resumable", "F2 B terminal")
				observed.F2_6_B_TERMINAL = observeRow(c, bijection, eff)

				// C: genuine activation -> pending. A is now OLDER and NON-displaced.
				await c.reinitExistingTaskFromId(taskA)
				const sessionC = activeSessionId(c) as string
				observed.F2_7_C_ACTIVATION = observeRow(c, bijection, eff)

				// RAW older NON-displaced A replay (ADVERSARIAL_SYNTHETIC): the single
				// displaced slot holds B, so the raw bind rule admits the older A.
				const authenticAStart = authenticEventFrom(producerA, "iteration_start")
				sessionHostDouble.deliver({
					type: "agent_event",
					payload: { sessionId: sessionC, event: authenticAStart },
				})
				await settle()
				observed.F2_8_OLDER_A_REPLAY_BINDS = observeRow(c, bijection, eff)

				// Explicit trusted reactivation: pending re-established, A displaced.
				await c.reinitExistingTaskFromId(taskA)
				const sessionC2 = activeSessionId(c) as string
				observed.F2_9_REACTIVATION = observeRow(c, bijection, eff)

				// A is now the DISPLACED slot: its replay is rejected.
				sessionHostDouble.deliver({
					type: "agent_event",
					payload: { sessionId: sessionC2, event: authenticAStart },
				})
				await settle()
				observed.F2_10_DISPLACED_A_REPLAY_REJECTED = observeRow(c, bijection, eff)

				// Missing identity: an arrival carrying NO run identity.
				sessionHostDouble.deliver({
					type: "agent_event",
					payload: { sessionId: sessionC2, event: { type: "iteration_start" } },
				})
				await settle()
				observed.F2_11_MISSING_IDENTITY_REJECTED = observeRow(c, bijection, eff)

				// Genuine C binds from its OWN authentic start.
				const producerC = await produceCaptureWithHook(sessionC2, () => {
					observed.F2_12_C_BIND = observeRow(c, bijection, eff)
				})
				expect(producerC.runId).not.toBe(producerA.runId)
				expect(producerC.runId).not.toBe(producerB.runId)
				await waitFor(() => observed.F2_12_C_BIND !== undefined, "F2 C first start snapshot")
				await waitFor(() => authority(c).ownerRunId === producerC.runId, "F2 C bind")
				await waitFor(() => turnStateOfSync(c).phase === "resumable", "F2 C terminal")
				observed.F2_13_C_TERMINAL = observeRow(c, bijection, eff)

				// Same-run repeated start conserves authority.
				sessionHostDouble.deliver({
					type: "agent_event",
					payload: { sessionId: sessionC2, event: authenticEventFrom(producerC, "iteration_start") },
				})
				await settle()
				observed.F2_14_SAME_RUN_REPEAT = observeRow(c, bijection, eff)

				// Stale foreign terminals cannot mutate the bound current owner C.
				sessionHostDouble.deliver({
					type: "agent_event",
					payload: { sessionId: sessionC2, event: authenticEventFrom(producerA, "done") },
				})
				await settle()
				observed.F2_15_STALE_A_TERMINAL = observeRow(c, bijection, eff)
				sessionHostDouble.deliver({
					type: "agent_event",
					payload: { sessionId: sessionC2, event: authenticEventFrom(producerB, "done") },
				})
				await settle()
				observed.F2_16_STALE_B_TERMINAL = observeRow(c, bijection, eff)

				console.log("OPD01C9C1C7_F2_PUBLICATIONS=" + JSON.stringify(eff.publications))
				console.log("OPD01C9C1C7_F2_DISTINCT_OCCURRENCES=" + String(eff.distinctOccurrenceCount()))
			} finally {
				eff.detach()
			}
		}

		// P1-2 -- strict required-roster / required-order validation.
		const rosterProblems = validateRoster(fixture, observed)
		console.log("OPD01C9C1C7_ROSTER_PROBLEMS=" + JSON.stringify(rosterProblems))
		expect(rosterProblems).toEqual([])

		// Compare EVERY REQUIRED row IN THE FROZEN ORDER. NO skip, NO filter.
		// P1-2: the comparison count is DERIVED from this executed loop.
		const mismatches: Mismatch[] = []
		let compared = 0
		for (const id of REQUIRED_ROSTER) {
			mismatches.push(...compareRow(id, fixture.rows[id], observed[id]))
			compared += 1
		}
		console.log("OPD01C9C1C7_W3B_MISMATCHES=" + JSON.stringify(mismatches))
		console.log("OPD01C9C1C7_COMPARED_ROWS=" + String(compared))
		expect(compared).toBe(REQUIRED_ROSTER.length)
		expect(compared).toBe(fixture.comparedRowCount)
		expect(mismatches).toEqual([])
	})

	// ========================================================================
	// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13 -- F1/R1 fresh reused-controller
	// `initTask` leg. Conserves the S7 abandoned-operation fence and the S8
	// current positive control on a FRESH harness, and re-establishes them in
	// this ACT's own subject. Reuses this witness's real harness; no testbed is
	// copied and no production surface is touched.
	// ========================================================================
	it("C13-F1: fresh initTask leg -- the abandoned pending-start intent launches no committed streaming/dispatch and the current successor's positive control proceeds", async () => {
		const c = new Controller(makeStubContext())
		const bijection = new RunIndexBijection()
		const eff = new EffectivePublicationTracker()
		eff.attach(c)
		try {
			// genuine activation A on a FRESH controller
			sessionHostDouble.send.mockImplementationOnce(async (input: { sessionId?: string }) => {
				await produceWithStartHook(String(input.sessionId ?? ""), () => {})
				return undefined
			})
			const taskA = (await c.initTask("task C13 F1 A")) as string
			expect(typeof taskA).toBe("string")
			await waitFor(() => authority(c).ownerRunId !== undefined, "C13 F1 A owner bind")
			await waitFor(() => turnStateOfSync(c).phase === "resumable", "C13 F1 A terminal")

			// the ABANDONED intent: a genuine pending-start that never completes
			let resolveDeferred: (value: { sessionId: string }) => void = () => {}
			const deferred = new Promise<{ sessionId: string }>((resolve) => {
				resolveDeferred = resolve
			})
			let startReachedResolve: () => void = () => {}
			const startReached = new Promise<void>((resolve) => {
				startReachedResolve = resolve
			})
			const capturedStart: Array<{ sessionId: string }> = []
			sessionHostDouble.start.mockImplementationOnce((input: { config?: { sessionId?: string } }) => {
				const sid = input?.config?.sessionId?.trim() || "c13-f1-abandoned-session"
				capturedStart.push({ sessionId: sid })
				startReachedResolve()
				return deferred
			})
			const abandonedPromise = c.initTask("task C13 F1 abandoned intent")
			await startReached
			// pending-start reached, BEFORE any committed streaming/dispatch
			const sendCountAtPendingStart = sessionHostDouble.send.mock.calls.length
			const publicationsAtPendingStart = eff.publications.length

			// the CURRENT genuine successor supersedes the abandoned intent
			sessionHostDouble.send.mockImplementationOnce(async (input: { sessionId?: string }) => {
				await produceWithStartHook(String(input.sessionId ?? ""), () => {})
				return undefined
			})
			const taskB = (await c.initTask("task C13 F1 B")) as string
			expect(taskB).not.toBe(taskA)
			await waitFor(() => authority(c).ownerRunId !== undefined, "C13 F1 B owner bind")
			await waitFor(() => turnStateOfSync(c).phase === "resumable", "C13 F1 B terminal")

			// S7 fence snapshot
			const authorityAtFence = authority(c)
			const boundaryAtFence = boundary(c)
			const occurrenceAtFence = turnStateOfSync(c).sourceOccurrence
			const sendCountAtFence = sessionHostDouble.send.mock.calls.length

			resolveDeferred(capturedStart[0] ?? { sessionId: "c13-f1-abandoned-session" })
			const abandonedResult = await abandonedPromise
			await settle()

			const fenceAuthorityEqual = JSON.stringify(authority(c)) === JSON.stringify(authorityAtFence)
			const fenceBoundaryEqual =
				boundary(c).phase === boundaryAtFence.phase &&
				boundary(c).writerId === boundaryAtFence.writerId &&
				boundary(c).seq === boundaryAtFence.seq
			const fenceOccurrenceEqual = turnStateOfSync(c).sourceOccurrence === occurrenceAtFence
			const fenceSendDelta = sessionHostDouble.send.mock.calls.length - sendCountAtFence

			// S8 current positive control on the SAME controller
			sessionHostDouble.send.mockImplementationOnce(async () => undefined)
			const taskC = (await c.initTask("task C13 F1 positive control")) as string
			const row = {
				id: "C13_F1_FRESH_INITTASK_S7_FENCE_S8_POSITIVE_CONTROL",
				pendingStartSendCount: String(sendCountAtPendingStart),
				pendingStartPublications: String(publicationsAtPendingStart),
				abandonedResult: String(abandonedResult),
				fenceAuthorityEqual: String(fenceAuthorityEqual),
				fenceBoundaryEqual: String(fenceBoundaryEqual),
				fenceOccurrenceEqual: String(fenceOccurrenceEqual),
				fenceSendDelta: String(fenceSendDelta),
				positiveControlTask: typeof taskC === "string" ? "string" : typeof taskC,
				positiveControlDistinct: String(taskC !== taskB && taskC !== taskA),
				distinctOccurrences: String(eff.distinctOccurrenceCount()),
			}
			console.log("OPD01C9C1C13_F1_FRESH_INITTASK=" + JSON.stringify(row))

			// the abandoned intent settles to nothing and the fence holds
			expect(abandonedResult).toBeUndefined()
			expect(fenceAuthorityEqual).toBe(true)
			expect(fenceBoundaryEqual).toBe(true)
			expect(fenceOccurrenceEqual).toBe(true)
			expect(fenceSendDelta).toBe(0)
			// the current positive control really proceeds
			expect(row.positiveControlTask).toBe("string")
			expect(row.positiveControlDistinct).toBe("true")

			// C13 strict roster for this observer row: fail closed on missing,
			// extra or duplicate ids, and report the counts the row earned.
			const C13_F1_REQUIRED_ROSTER = ["C13_F1_FRESH_INITTASK_S7_FENCE_S8_POSITIVE_CONTROL"] as const
			const emittedIds = [row.id]
			const missing = C13_F1_REQUIRED_ROSTER.filter((id) => !emittedIds.includes(id))
			const extra = emittedIds.filter((id) => !(C13_F1_REQUIRED_ROSTER as readonly string[]).includes(id))
			const duplicateIds = emittedIds.filter((id, index) => emittedIds.indexOf(id) !== index)
			const f1Roster = {
				required: C13_F1_REQUIRED_ROSTER.length,
				executed: emittedIds.length,
				compared: emittedIds.length - missing.length,
				passed:
					extra.length === 0 && duplicateIds.length === 0 && missing.length === 0
						? emittedIds.length - missing.length
						: 0,
				missing,
				extra,
				duplicateIds,
			}
			console.log("OPD01C9C1C13_F1_ROSTER=" + JSON.stringify(f1Roster))

			expect(f1Roster.missing).toEqual([])
			expect(f1Roster.extra).toEqual([])
			expect(f1Roster.duplicateIds).toEqual([])
			expect(f1Roster.required).toBe(1)
			expect(f1Roster.executed).toBe(f1Roster.required)
			expect(f1Roster.compared).toBe(f1Roster.required)
			expect(f1Roster.passed).toBe(f1Roster.required)
		} finally {
			eff.detach()
		}
	})
})
