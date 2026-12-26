/**
 * ACT-CLINEMM-OPD-01-C9-C2-C2-RH-RESUME-OWNERSHIP-FORMAL-CORRESPONDENCE-01
 * — W1/W2 QUALIFICATION SUCCESSOR witness for the R (in-place same-task Resume)
 * and H (history-rebuild same-task Resume) accepted-owner supersession routes.
 *
 * PRODUCTION_DELTA=NONE. Qualification-only successor of the frozen C9-C2-C1
 * witness (`opd01c9c2c1.resume-owner-correspondence.test.ts`, byte-preserved).
 *
 * The three recorded C1 P1 evidence defects corrected HERE (qualification-only):
 *   (1) `deliveredCountFor` counted ATTEMPTED events recorded BEFORE listener
 *       invocation. This witness records emission/attempt and the ACTUAL
 *       registered-callback invocation INDEPENDENTLY and counts the invocation
 *       INSIDE the callback fan-out (never before it), correlated by
 *       session / occurrence / event type.
 *   (2) The registration-negative control used the literal "t-nc-session"
 *       rather than the ACTUAL active session/task id, confounding
 *       no-registration with wrong-session rejection. This witness uses the
 *       ACTUAL active session id and adds the positive same-session registered
 *       control.
 *   (3) No formal successor existed. This witness emits the raw OBSERVED rows
 *       that are compared against the freshly compiled C10-composed model
 *       oracle (`tools/formal-verification/verification/opd01c9c2c2.*`).
 *
 * Harness posture is the incumbent real-seam one (REAL_PRODUCTION_SEAM /
 * SYNTHETIC_REAL stimulus; NEVER LIVE):
 *  - real `Controller.askResponse` (same-task bare Resume) entry,
 *  - real `SdkFollowupCoordinator` + `SdkSessionLifecycle` routing,
 *  - the production-REGISTERED `onSessionEvent` listener receives producer
 *    events fanned out through a stateful transport double with a REAL
 *    subscriber registry,
 *  - real compiled `@cline/core` + real `AgentRuntime` + `RuntimeEventAdapter`
 *    producer, real stagnation authority,
 *  - independent ACTUAL producer occurrence ids (never aliased).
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

/**
 * Stateful transport double with a REAL subscriber registry so the
 * production-registered `onSessionEvent` receives producer-emitted events
 * exactly as `RuntimeHostEventBus` fans out.
 *
 * CORRECTED DELIVERY ACCOUNTING (C1 P1 #1):
 *  - `state.emitted`      an EMISSION / ATTEMPT record written BEFORE fan-out
 *  - `state.invocations`  the ACTUAL registered-callback invocations, counted
 *                         INSIDE the fan-out loop, one per listener actually
 *                         invoked, correlated by session / occurrence / type.
 * The two are INDEPENDENT: a stimulus with no registered listener produces an
 * emission record and ZERO invocations.
 */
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
		/** EMISSION / ATTEMPT records (written BEFORE the fan-out). `fanout` is the number of registered listeners that the emission will actually invoke. */
		delivered: [] as Array<{ type: string; sessionId: string; runId: string; eventType: string; fanout: number }>,
		/** ACTUAL registered-callback invocation records (written INSIDE the fan-out). */
		invocations: [] as Array<{ sessionId: string; runId: string; eventType: string }>,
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
			// EMISSION / ATTEMPT — recorded BEFORE any listener runs.
			// `fanout` is the number of registered listeners this emission WILL
			// actually invoke (0 when nothing is registered).
			state.delivered.push({ type, sessionId, runId, eventType, fanout: listeners.size })
			for (const listener of [...listeners]) {
				// ACTUAL registered-callback invocation — counted INSIDE the
				// fan-out, immediately before the listener is invoked.
				state.invocations.push({ sessionId, runId, eventType })
				state.listenerDeliveries += 1
				listener(event)
			}
		},
		start: vi.fn(async (input: { config?: { sessionId?: string } }) => {
			const id = input?.config?.sessionId?.trim() || "opd01c9c2c2-session"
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
	if (!found) throw new Error(`opd01c9c2c2: authentic producer ${kind} event was not captured`)
	return found.legacy
}

/** EMISSION / ATTEMPT count — recorded BEFORE the callback fan-out. */
function emittedCountFor(runId: string, type: "iteration_start" | "done"): number {
	return sessionHostDouble.state.delivered.filter(
		(entry) => entry.runId === runId && entry.type === "agent_event" && entry.eventType === type,
	).length
}
/** TOTAL fan-out size that the emissions for (runId,type) were expected to invoke. */
function fanoutTotalFor(runId: string, type: "iteration_start" | "done"): number {
	return sessionHostDouble.state.delivered
		.filter((entry) => entry.runId === runId && entry.type === "agent_event" && entry.eventType === type)
		.reduce((sum, entry) => sum + entry.fanout, 0)
}
/** ACTUAL registered-callback invocation count — counted INSIDE the fan-out. */
function invocationCountFor(runId: string, type: "iteration_start" | "done"): number {
	return sessionHostDouble.state.invocations.filter((entry) => entry.runId === runId && entry.eventType === type).length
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
function currentEpoch(controller: Controller): number {
	return internals(controller).messageTranslatorState.getMinter().epoch
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
async function waitFor(predicate: () => boolean, what: string, attempts = 800): Promise<void> {
	for (let i = 0; i < attempts; i++) {
		if (predicate()) return
		await sleep(5)
	}
	throw new Error(`opd01c9c2c2: timed out waiting for ${what}`)
}

/**
 * DETERMINISTICALLY BOUNDED DRAIN.
 *
 * Awaits a FIXED number of microtask turns and macrotask ticks so the
 * registered listener, the ingress handler and the commit boundary run to
 * quiescence. It DECIDES NOTHING: `boundedDrain()` is never evidence that a
 * terminal was applied. Every load-bearing assertion below is evaluated
 * against observed COMMITTED state (phase/cause/occurrence/writer), and where
 * an actual handler completion is observable it is awaited explicitly.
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
		throw new Error("opd01c9c2c2: sessions.clearActiveSession unavailable")
	}
	await sessions.clearActiveSession("opd01c9c2c2-history-route")
}

/** Source-mapped truthful-phase projection of an OBSERVED committed phase key. */
const RH_TRUTHFUL_BY_COMMITTED: Record<string, string> = {
	idle: "Idle",
	streaming: "Streaming",
	resumable: "Resumable",
	completed: "Completed",
	awaiting_followup: "AwaitingFollowup",
}
const RH_C8_BY_COMMITTED: Record<string, string> = {
	idle: "Idle",
	streaming: "Streaming",
	resumable: "Resumable",
	completed: "Completed",
	awaiting_followup: "Streaming",
}

/** Writer-derived publication class (the incumbent C11 classifier, unchanged). */
type RhPublicationClass = "RELEASE_SETTLEMENT" | "ORDINARY_TERMINAL_HANDOFF" | "INDEPENDENT_CONTROL" | "UNCLASSIFIED"
const RH_RELEASE_SETTLEMENT_WRITERS: ReadonlySet<string> = new Set([
	"session-event-turn-complete-resumable-straggler-preserve",
	"session-event-turn-complete-interrupted-resumable",
	"session-event-turn-complete-error",
	"session-event-turn-complete-completed",
])
const RH_ORDINARY_TERMINAL_WRITERS: ReadonlySet<string> = new Set([
	"session-event-turn-complete-awaiting-followup",
	"session-event-turn-complete-awaiting-followup-liveness",
])
const RH_INDEPENDENT_CONTROL_WRITERS: ReadonlySet<string> = new Set([
	"controller-cancel-task",
	"controller-clear-task",
	"controller-restore-checkpoint",
	"controller-edit-message-and-regenerate",
	"controller-epoch-transition-reseed",
	"controller-on-send-error",
	"session-event-pending-prompt-submitted",
	"followup-auto-continue-starting",
	"followup-on-follow-up-abandoned",
	"unknown-legacy-writer",
])
function rhClassifyPublication(writerId: string | null): RhPublicationClass {
	if (writerId !== null && RH_RELEASE_SETTLEMENT_WRITERS.has(writerId)) return "RELEASE_SETTLEMENT"
	if (writerId !== null && RH_ORDINARY_TERMINAL_WRITERS.has(writerId)) return "ORDINARY_TERMINAL_HANDOFF"
	if (writerId !== null && RH_INDEPENDENT_CONTROL_WRITERS.has(writerId)) return "INDEPENDENT_CONTROL"
	return "UNCLASSIFIED"
}

interface RhCommittedPublication {
	phase: string
	writerId: string | null
	seq: number
	cause: string | null
	sourceOccurrence: string | null
	authority: "TERMINAL_SETTLEMENT" | "CONTROL" | "UNCLASSIFIED"
}

/**
 * READ-ONLY publication observer over the PRODUCTION turn-state tracker
 * subscriber seam (the incumbent C13/F6 mechanism). It records every committed
 * publication with its writer identity and authoritatively derived class.
 */
class RhPublicationTracker {
	readonly publications: RhCommittedPublication[] = []
	/** Optional synchronous observer invoked for each committed publication. */
	onPublication: ((pub: RhCommittedPublication) => void) | undefined
	private unsubscribe: (() => void) | undefined
	attach(c: Controller): void {
		const tracker = internals(c).turnStateTracker as unknown as {
			subscribe?: (listener: (phase: string) => void) => () => void
		}
		if (typeof tracker.subscribe !== "function") {
			throw new Error("opd01c9c2c2: the production turn-state tracker has no subscriber seam")
		}
		this.unsubscribe = tracker.subscribe((phase: string) => {
			const t = internals(c).turnStateTracker
			const committed = t.get() as {
				phase: string
				pauseReason?: { cause?: string; sourceOccurrence?: string }
				seq: number
			}
			const writerId = t.currentWriterId ?? null
			const classification = rhClassifyPublication(writerId)
			const pub: RhCommittedPublication = {
				phase,
				writerId,
				seq: committed.seq,
				cause: committed.pauseReason?.cause ?? null,
				sourceOccurrence: committed.pauseReason?.sourceOccurrence ?? null,
				authority:
					classification === "RELEASE_SETTLEMENT" || classification === "ORDINARY_TERMINAL_HANDOFF"
						? "TERMINAL_SETTLEMENT"
						: classification === "INDEPENDENT_CONTROL"
							? "CONTROL"
							: "UNCLASSIFIED",
			}
			this.publications.push(pub)
			this.onPublication?.(pub)
		})
	}
	detach(): void {
		this.unsubscribe?.()
		this.unsubscribe = undefined
	}
	settlements(): number {
		return this.publications.filter((p) => p.authority === "TERMINAL_SETTLEMENT").length
	}
}

/**
 * ADMITTED-CALLBACK counter: a registered-callback invocation that CHANGED the
 * accepted-owner authority snapshot. The invocation is counted ONLY when a
 * registered listener was actually invoked (the corrected C1 P1 #1 measure);
 * an undelivered stimulus (NC) is never counted. Wraps the existing deliver
 * and invokes the original UNCHANGED.
 */
interface RhAdmittedDeliveryCounter {
	readonly admitted: number
	stop: () => void
}
function rhTrackAdmittedCallbacks(c: Controller): RhAdmittedDeliveryCounter {
	const original = sessionHostDouble.deliver
	let admitted = 0
	const snapshot = () => {
		const a = authority(c)
		return `${a.ownerRunId ?? ""}|${a.pendingStart}|${a.generation}|${a.displacedRunId ?? ""}`
	}
	sessionHostDouble.deliver = (event: any) => {
		const invocationsBefore = sessionHostDouble.state.invocations.length
		const before = snapshot()
		original(event)
		// Only a delivery that ACTUALLY invoked a registered listener can count.
		if (sessionHostDouble.state.invocations.length > invocationsBefore && snapshot() !== before) admitted += 1
	}
	return {
		get admitted() {
			return admitted
		},
		stop: () => {
			sessionHostDouble.deliver = original
		},
	}
}

/**
 * INDEPENDENTLY NORMALIZED occurrence identity: the trace declares ONE
 * occurrence map (the real producer run ids this trace produced); every row
 * field carrying an occurrence is normalized through it. `0` is the model's
 * "no occurrence" value and is never a valid index.
 */
class RhOccurrences {
	private readonly byRunId = new Map<string, number>()
	declare(runId: string): number {
		if (!runId) throw new Error("opd01c9c2c2: cannot declare an empty occurrence")
		const existing = this.byRunId.get(runId)
		if (existing !== undefined) return existing
		const index = this.byRunId.size + 1
		this.byRunId.set(runId, index)
		return index
	}
	indexOf(runId: string | undefined | null): number {
		if (runId === undefined || runId === null || runId === "") return 0
		const index = this.byRunId.get(runId)
		if (index === undefined) {
			throw new Error(`opd01c9c2c2: undeclared occurrence ${runId}`)
		}
		return index
	}
}

interface RhCaptureContext {
	occurrences: RhOccurrences
	tracker: RhPublicationTracker
	deliveries: RhAdmittedDeliveryCounter
}

/**
 * Capture ONE committed boundary row. Only fields valid at the committed
 * boundary are read; the model-only `stamp` is NOT produced here (declared
 * diagnostic-only by the comparator).
 */
function rhCaptureRow(id: string, c: Controller, ctx: RhCaptureContext): Record<string, string> {
	const b = boundary(c)
	const a = authority(c)
	const state = turnStateOfSync(c)
	const truthful = RH_TRUTHFUL_BY_COMMITTED[b.phase]
	const c8 = RH_C8_BY_COMMITTED[b.phase]
	if (truthful === undefined || c8 === undefined) {
		throw new Error(`opd01c9c2c2: unmapped committed phase key at ${id}: ${b.phase}`)
	}
	const terminalPhase = state.phase === "resumable"
	return {
		id,
		phase: truthful,
		c8phase: c8,
		ownerBound: String(a.ownerRunId !== undefined),
		ownerRun: String(ctx.occurrences.indexOf(a.ownerRunId)),
		pending: String(a.pendingStart),
		gen: String(a.generation),
		displacedBound: String(a.displacedRunId !== undefined),
		displacedRun: String(ctx.occurrences.indexOf(a.displacedRunId)),
		writer: b.writerId === undefined ? "none" : b.writerId,
		dispatch: String(dispatchCount()),
		// INVOCATION-CORRELATED delivery: admitted INVOKED callbacks + settlements.
		delivery: String(ctx.deliveries.admitted + ctx.tracker.settlements()),
		eff: String(ctx.tracker.settlements()),
		reg: String(sessionHostDouble.listeners.size > 0),
		srcOcc: String(terminalPhase ? ctx.occurrences.indexOf(state.sourceOccurrence) : 0),
		cause: terminalPhase ? (state.cause ?? "unavailable") : "unavailable",
	}
}

/** Emit the raw observed rows with the ACT marker (no lossy round-trip). */
function rhEmitObserved(rows: Array<Record<string, string>>): void {
	const payload: Record<string, Record<string, string>> = {}
	for (const row of rows) {
		const { id, ...fields } = row
		payload[String(id)] = fields
	}
	console.log("OPD01C9C2C2_RH_OBSERVED=" + JSON.stringify(payload))
}

/**
 * TERMINAL-BOUNDARY PROBE — emitted BEFORE any assertion so that a REVERSIBLE
 * NEGATIVE CONTROL (single-hook ablation) still yields RAW evidence of what the
 * committed phase / accepted-owner authority actually were at the rejected
 * terminal boundary. Qualification-only observation; it changes nothing.
 */
function rhEmitAblationProbe(probe: string, c: Controller, ctx: RhCaptureContext, predecessorRunId: string): void {
	const a = authority(c)
	const b = boundary(c)
	const st = turnStateOfSync(c)
	console.log(
		"OPD01C9C2C2_RH_TERMINAL_BOUNDARY_PROBE=" +
			JSON.stringify({
				probe,
				committedBoundary: { phase: b.phase, seq: b.seq, writer: b.writerId ?? "none" },
				authority: {
					ownerBound: a.ownerRunId !== undefined,
					ownerIsPredecessor: a.ownerRunId !== undefined && a.ownerRunId === predecessorRunId,
					pendingStart: a.pendingStart,
					generation: a.generation,
					displacedIsPredecessor: a.displacedRunId !== undefined && a.displacedRunId === predecessorRunId,
				},
				terminalBoundary: {
					turnPhase: st.phase,
					cause: st.cause ?? null,
					sourceOccurrenceDefined: st.sourceOccurrence !== undefined,
					sourceOccurrenceIsPredecessor: st.sourceOccurrence !== undefined && st.sourceOccurrence === predecessorRunId,
				},
				deliveries: { admitted: ctx.deliveries.admitted, settlements: ctx.tracker.settlements() },
				dispatch: dispatchCount(),
			}),
	)
}

beforeAll(async () => {
	isolatedHomeDir = mkdtempSync(join(tmpdir(), "opd01c9c2c2-"))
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
	sessionHostDouble.state.invocations = []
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
 * TRACE R — in-place bare same-task Resume (`continueIdleSession`).
 *
 * Roster (mandatory, pinned BEFORE comparison):
 *   RH_R_00_A_SETTLED       authentic A start owns A; its own terminal commits
 *                           Resumable with cause/occurrence A; owner not cleared
 *   RH_R_01_RESUME_PRELUDE  earlier streaming/epoch reseed distinguished from
 *                           the activation hook: no bind, no dispatch
 *   RH_R_02_SEND_ENTRY      exactly one trusted supersession at the current
 *                           operation: pendingStart, owner cleared, displaced=A,
 *                           generation delta +1, phase already streaming
 *   RH_R_03_B_START         independently identified B binds; pending/displaced
 *                           cleared; generation delta +1 from pending
 *   RH_R_04_B_TERMINAL      B's own terminal commits Resumable with B occurrence
 *   RH_R_05_SEND_COMPLETION final owner / committed phase / writer AFTER send
 *                           settlement (send held until the terminal boundary)
 */
describe("ACT-CLINEMM-OPD-01-C9-C2-C2 W1 — R in-place same-task Resume (REAL_PRODUCTION_SEAM)", () => {
	it("R: in-place Resume supersedes A before B binds; B own terminal commits Resumable (rows RH_R_*)", async () => {
		const c = new Controller(makeStubContext())
		const tracker = new RhPublicationTracker()
		tracker.attach(c)
		const occurrences = new RhOccurrences()
		const deliveries = rhTrackAdmittedCallbacks(c)
		const ctx: RhCaptureContext = { occurrences, tracker, deliveries }
		const rows: Array<Record<string, string>> = []
		const genDeltas: number[] = []
		let prevGen = 0

		const pushRow = (id: string) => {
			const row = rhCaptureRow(id, c, ctx)
			genDeltas.push(Number(row.gen) - prevGen)
			prevGen = Number(row.gen)
			rows.push(row)
		}

		// --- Step 1: A starts via trusted initTask; authentic A start binds A ---
		const taskA = (await c.initTask("task R-C2 predecessor prompt")) as string
		expect(typeof taskA).toBe("string")
		expect(sessionHostDouble.state.subscribeCount).toBeGreaterThan(0)
		expect(sessionHostDouble.listeners.size).toBeGreaterThan(0)

		const producerA = await produceThroughRegisteredTransport(taskA)
		occurrences.declare(producerA.runId)
		expect(producerA.status).toBe("aborted")
		await waitFor(() => authority(c).ownerRunId === producerA.runId, "R A iteration_start binds owner")
		await waitFor(() => turnStateOfSync(c).phase === "resumable", "R A terminal -> resumable")
		await boundedDrain()

		pushRow("RH_R_00_A_SETTLED")

		// --- Step 2: resume prelude — capture at the EPOCH RESEED publication ---
		// The epoch reseed (`controller-epoch-transition-reseed`) is the resume
		// PRELUDE write. It is committed BEFORE the activation hook: at this
		// boundary the accepted owner is STILL A, nothing has bound, and no
		// successor dispatch has occurred.
		let preludeCaptured = false
		tracker.onPublication = (pub) => {
			if (!preludeCaptured && pub.writerId === "controller-epoch-transition-reseed") {
				preludeCaptured = true
				pushRow("RH_R_01_RESUME_PRELUDE")
			}
		}

		const sendEntry: SendEntryRow[] = []
		const bProducerResults: ProducerResult[] = []
		let releaseSend: () => void = () => {}
		const sendGate = new Promise<void>((resolve) => {
			releaseSend = resolve
		})
		let sendCompleted = false

		// Capture the B-START row at the actual BIND boundary via the existing
		// registered-callback fan-out (the wrapper invokes the original unchanged).
		let bStartRow: Record<string, string> | undefined
		const originalDeliver = sessionHostDouble.deliver
		sessionHostDouble.deliver = (event: any) => {
			originalDeliver(event)
			if (bStartRow === undefined) {
				const owner = authority(c).ownerRunId
				if (owner !== undefined && owner !== producerA.runId) {
					occurrences.declare(owner)
					bStartRow = rhCaptureRow("RH_R_03_B_START", c, ctx)
				}
			}
		}

		sessionHostDouble.send.mockImplementationOnce(async (input: { sessionId?: string }) => {
			sendEntry.push({
				authority: authority(c),
				boundary: boundary(c),
				epoch: currentEpoch(c),
				dispatch: dispatchCount(),
				sessionId: input?.sessionId,
			})
			pushRow("RH_R_02_SEND_ENTRY")
			const produced = await produceThroughRegisteredTransport(String(input.sessionId ?? ""))
			bProducerResults.push(produced)
			await sendGate
			sendCompleted = true
			return undefined
		})

		await c.askResponse()
		await waitFor(() => sendEntry.length > 0, "R sdkHost.send dispatch boundary reached")
		expect(activeSessionId(c)).toBe(taskA)

		await waitFor(() => bProducerResults.length > 0, "R B producer completed from dispatch")
		await boundedDrain()

		const producerB = bProducerResults[0] as ProducerResult
		occurrences.declare(producerB.runId)
		// RAW evidence at the terminal boundary, emitted BEFORE any assertion so a
		// reversible single-hook ablation still produces it.
		rhEmitAblationProbe("R_POST_TERMINAL_BOUNDARY", c, ctx, producerA.runId)
		expect(producerB.runId).not.toBe(producerA.runId)

		// (a) CORRECTED DELIVERY: emission/attempt AND actual registered-callback
		// invocation are recorded INDEPENDENTLY and correlated by
		// session/occurrence/event-type. The invocation is counted INSIDE the
		// fan-out, not before it.
		expect(capturedCountFor(producerB, "done")).toBe(1)
		expect(emittedCountFor(producerB.runId, "done")).toBe(1)
		// The ACTUAL registered-callback invocations equal the fan-out total (one
		// invocation per registered listener per emission) — counted INSIDE the
		// fan-out; the emission/attempt record is NOT the invocation record.
		expect(fanoutTotalFor(producerB.runId, "done")).toBeGreaterThan(0)
		expect(invocationCountFor(producerB.runId, "done")).toBe(fanoutTotalFor(producerB.runId, "done"))
		expect(invocationCountFor(producerB.runId, "iteration_start")).toBe(fanoutTotalFor(producerB.runId, "iteration_start"))
		expect(invocationCountFor(producerB.runId, "iteration_start")).toBeGreaterThan(0)

		// (b) B binds its OWN occurrence and its own terminal commits.
		expect(authority(c).ownerRunId).toBe(producerB.runId)
		expect(authority(c).ownerRunId).not.toBe(producerA.runId)
		expect(authority(c).pendingStart).toBe(false)
		expect(authority(c).displacedRunId).toBeUndefined()
		const stateB = turnStateOfSync(c)
		expect(stateB.phase).toBe("resumable")
		expect(stateB.cause).toBe("execution_stagnation_exhausted")
		expect(stateB.sourceOccurrence).toBe(producerB.runId)

		// (c) Order evidence at the dispatch boundary (captured BEFORE any B start).
		const entry = sendEntry[0] as SendEntryRow
		expect(entry.authority.pendingStart).toBe(true)
		expect(entry.authority.ownerRunId).toBeUndefined()
		expect(entry.authority.displacedRunId).toBe(producerA.runId)
		expect(entry.authority.generation).toBe(3)
		expect(entry.boundary.phase).toBe("streaming")
		expect(preludeCaptured).toBe(true)

		// B_START was captured at the actual BIND boundary.
		expect(bStartRow).toBeDefined()
		if (bStartRow) {
			genDeltas.push(Number(bStartRow.gen) - prevGen)
			prevGen = Number(bStartRow.gen)
			rows.push(bStartRow)
		}
		pushRow("RH_R_04_B_TERMINAL")

		// (d) Repeated same-B start does NOT advance the generation.
		const genBoundB = authority(c).generation
		sessionHostDouble.deliver({
			type: "agent_event",
			payload: { sessionId: taskA, event: authenticEventFrom(producerB, "iteration_start") },
		})
		await boundedDrain()
		expect(authority(c).generation).toBe(genBoundB)
		expect(authority(c).ownerRunId).toBe(producerB.runId)

		// (e) Hold the send promise until the terminal boundary was observed, then
		// release it and capture the SEND COMPLETION row.
		releaseSend()
		await waitFor(() => sendCompleted, "R sdkHost.send promise settled")
		await boundedDrain()
		pushRow("RH_R_05_SEND_COMPLETION")
		expect(turnStateOfSync(c).phase).toBe("resumable")
		expect(turnStateOfSync(c).sourceOccurrence).toBe(producerB.runId)

		sessionHostDouble.deliver = originalDeliver

		// Exact generation DELTAS (never merely greater-than).
		expect(genDeltas).toEqual([2, 0, 1, 1, 0, 0])

		rhEmitObserved(rows)
	})
})

/**
 * TRACE H — history-rebuild same-task resume (`resumeSessionFromTask`).
 *
 * After A settles, the live session is cleared (history-open / host-reload
 * shape) while the task stays displayed, so a bare Resume routes to
 * `tryResumeSessionFromTask`. H exercises its OWN history-rebuild hook and the
 * REBOUND subscription of the rebuilt session.
 *
 * Roster: RH_H_00..RH_H_05 — same schema and authority projections as R.
 */
describe("ACT-CLINEMM-OPD-01-C9-C2-C2 W1-H — history-rebuild same-task resume (REAL_PRODUCTION_SEAM)", () => {
	it("H: history-rebuild resume supersedes A before the rebuilt run binds; its own terminal commits Resumable (rows RH_H_*)", async () => {
		const c = new Controller(makeStubContext())
		const tracker = new RhPublicationTracker()
		tracker.attach(c)
		const occurrences = new RhOccurrences()
		const deliveries = rhTrackAdmittedCallbacks(c)
		const ctx: RhCaptureContext = { occurrences, tracker, deliveries }
		const rows: Array<Record<string, string>> = []
		const genDeltas: number[] = []
		let prevGen = 0

		const pushRow = (id: string) => {
			const row = rhCaptureRow(id, c, ctx)
			genDeltas.push(Number(row.gen) - prevGen)
			prevGen = Number(row.gen)
			rows.push(row)
		}

		const taskA = (await c.initTask("task H-C2 predecessor prompt")) as string
		const producerA = await produceThroughRegisteredTransport(taskA)
		occurrences.declare(producerA.runId)
		await waitFor(() => authority(c).ownerRunId === producerA.runId, "H A bind")
		await waitFor(() => turnStateOfSync(c).phase === "resumable", "H A terminal")
		await boundedDrain()
		pushRow("RH_H_00_A_SETTLED")

		// Force the history-rebuild route: no live session, task still displayed.
		await clearActiveSessionForHistoryRoute(c)
		expect(activeSessionId(c)).toBeUndefined()

		let preludeCaptured = false
		tracker.onPublication = (pub) => {
			if (!preludeCaptured && pub.writerId === "controller-epoch-transition-reseed") {
				preludeCaptured = true
				pushRow("RH_H_01_RESUME_PRELUDE")
			}
		}

		const sendEntry: SendEntryRow[] = []
		const bProducerResults: ProducerResult[] = []
		let releaseSend: () => void = () => {}
		const sendGate = new Promise<void>((resolve) => {
			releaseSend = resolve
		})
		let sendCompleted = false

		let bStartRow: Record<string, string> | undefined
		const originalDeliver = sessionHostDouble.deliver
		sessionHostDouble.deliver = (event: any) => {
			originalDeliver(event)
			if (bStartRow === undefined) {
				const owner = authority(c).ownerRunId
				if (owner !== undefined && owner !== producerA.runId) {
					occurrences.declare(owner)
					bStartRow = rhCaptureRow("RH_H_03_B_START", c, ctx)
				}
			}
		}

		sessionHostDouble.send.mockImplementationOnce(async (input: { sessionId?: string }) => {
			sendEntry.push({
				authority: authority(c),
				boundary: boundary(c),
				epoch: currentEpoch(c),
				dispatch: dispatchCount(),
				sessionId: input?.sessionId,
			})
			pushRow("RH_H_02_SEND_ENTRY")
			const produced = await produceThroughRegisteredTransport(String(input.sessionId ?? ""))
			bProducerResults.push(produced)
			await sendGate
			sendCompleted = true
			return undefined
		})

		await c.askResponse()
		await waitFor(() => sendEntry.length > 0, "H sdkHost.send dispatch reached")
		await waitFor(() => bProducerResults.length > 0, "H B producer completed from dispatch")
		await boundedDrain()

		const producerB = bProducerResults[0] as ProducerResult
		occurrences.declare(producerB.runId)
		// RAW evidence at the terminal boundary, emitted BEFORE any assertion so a
		// reversible single-hook ablation still produces it.
		rhEmitAblationProbe("H_POST_TERMINAL_BOUNDARY", c, ctx, producerA.runId)
		expect(producerB.runId).not.toBe(producerA.runId)

		// (a) corrected delivery identity correlation (invocation INSIDE fan-out).
		expect(capturedCountFor(producerB, "done")).toBe(1)
		expect(emittedCountFor(producerB.runId, "done")).toBe(1)
		expect(fanoutTotalFor(producerB.runId, "done")).toBeGreaterThan(0)
		expect(invocationCountFor(producerB.runId, "done")).toBe(fanoutTotalFor(producerB.runId, "done"))
		expect(invocationCountFor(producerB.runId, "iteration_start")).toBe(fanoutTotalFor(producerB.runId, "iteration_start"))

		// (b) the rebuilt run binds its OWN start and its own terminal commits.
		expect(authority(c).ownerRunId).toBe(producerB.runId)
		expect(authority(c).ownerRunId).not.toBe(producerA.runId)
		expect(authority(c).pendingStart).toBe(false)
		const stateB = turnStateOfSync(c)
		expect(stateB.phase).toBe("resumable")
		expect(stateB.cause).toBe("execution_stagnation_exhausted")
		expect(stateB.sourceOccurrence).toBe(producerB.runId)

		// (c) ORDER evidence at the history-route activation boundary.
		const entry = sendEntry[0] as SendEntryRow
		expect(entry.authority.pendingStart).toBe(true)
		expect(entry.authority.ownerRunId).toBeUndefined()
		expect(entry.authority.displacedRunId).toBe(producerA.runId)
		expect(entry.authority.generation).toBe(3)
		expect(entry.boundary.phase).toBe("streaming")
		expect(preludeCaptured).toBe(true)

		expect(bStartRow).toBeDefined()
		if (bStartRow) {
			genDeltas.push(Number(bStartRow.gen) - prevGen)
			prevGen = Number(bStartRow.gen)
			rows.push(bStartRow)
		}
		pushRow("RH_H_04_B_TERMINAL")

		const genBoundB = authority(c).generation
		sessionHostDouble.deliver({
			type: "agent_event",
			payload: { sessionId: activeSessionId(c) as string, event: authenticEventFrom(producerB, "iteration_start") },
		})
		await boundedDrain()
		expect(authority(c).generation).toBe(genBoundB)

		releaseSend()
		await waitFor(() => sendCompleted, "H sdkHost.send promise settled")
		await boundedDrain()
		pushRow("RH_H_05_SEND_COMPLETION")
		expect(turnStateOfSync(c).phase).toBe("resumable")
		expect(turnStateOfSync(c).sourceOccurrence).toBe(producerB.runId)

		sessionHostDouble.deliver = originalDeliver
		expect(genDeltas).toEqual([2, 0, 1, 1, 0, 0])

		rhEmitObserved(rows)
	})
})

/**
 * REGISTRATION NEGATIVE CONTROL (corrected C1 P1 #2) — bounded adjunct.
 *
 * The incumbent C1 control produced for the LITERAL "t-nc-session" rather than
 * the ACTUAL active session id, confounding "no registration" with
 * "wrong-session rejection". This control uses the ACTUAL active session id of
 * the controller under test, with a genuine independent producer, and proves:
 *   - ZERO actual registered-callback invocations (counted inside fan-out),
 *   - emissions/attempts DID occur (the stimulus was produced and delivered),
 *   - NO bind, authority and committed boundary unchanged,
 * and the POSITIVE same-session REGISTERED route DOES bind.
 */
describe("ACT-CLINEMM-OPD-01-C9-C2-C2 W2-NC — registration negative control (actual active session id)", () => {
	it("NC: with no registered subscription the actual-session stimulus is emitted but binds nothing; the same session binds when registered", async () => {
		const c = new Controller(makeStubContext())
		// Disable the subscription BEFORE the controller registers its listener.
		sessionHostDouble.state.noOpSubscribe = true
		const taskNc = (await c.initTask("task NC-C2 registration negative control")) as string
		expect(typeof taskNc).toBe("string")
		expect(sessionHostDouble.listeners.size).toBe(0)

		// The ACTUAL active session id (not a literal).
		const actualSessionId = activeSessionId(c)
		expect(typeof actualSessionId).toBe("string")

		const authBefore = authority(c)
		const boundaryBefore = boundary(c)
		const invocationsBefore = sessionHostDouble.state.invocations.length

		const undelivered = await produceThroughRegisteredTransport(actualSessionId as string)
		await boundedDrain()

		// (1) ZERO actual registered-callback invocations.
		expect(sessionHostDouble.state.invocations.length).toBe(invocationsBefore)
		expect(invocationCountFor(undelivered.runId, "iteration_start")).toBe(0)
		expect(invocationCountFor(undelivered.runId, "done")).toBe(0)
		// (2) the stimulus WAS emitted/attempted.
		expect(emittedCountFor(undelivered.runId, "iteration_start")).toBeGreaterThan(0)
		expect(emittedCountFor(undelivered.runId, "done")).toBe(1)
		// (3) NO bind; authority and committed boundary unchanged.
		expect(authority(c)).toEqual(authBefore)
		expect(authority(c).ownerRunId).toBeUndefined()
		expect(authority(c).pendingStart).toBe(true)
		expect(boundary(c)).toEqual(boundaryBefore)

		console.log(
			"OPD01C9C2C2_NC_OBSERVED=" +
				JSON.stringify({
					taskNc,
					actualSessionId,
					undeliveredRun: undelivered.runId,
					invocationsBefore,
					invocationsAfter: sessionHostDouble.state.invocations.length,
					emittedStart: emittedCountFor(undelivered.runId, "iteration_start"),
					emittedDone: emittedCountFor(undelivered.runId, "done"),
					authorityBefore: authBefore,
					authorityAfter: authority(c),
					boundaryBefore,
					boundaryAfter: boundary(c),
				}),
		)
	})

	it("NC-P: the SAME active-session stimulus binds when a registered subscription is present", async () => {
		const c = new Controller(makeStubContext())
		const taskP = (await c.initTask("task NC-P positive registered route")) as string
		expect(sessionHostDouble.listeners.size).toBeGreaterThan(0)
		const actualSessionId = activeSessionId(c)
		expect(typeof actualSessionId).toBe("string")
		const producer = await produceThroughRegisteredTransport(actualSessionId as string)
		await waitFor(() => authority(c).ownerRunId === producer.runId, "NC-P positive route binds")
		await boundedDrain()
		expect(authority(c).ownerRunId).toBe(producer.runId)
		expect(invocationCountFor(producer.runId, "iteration_start")).toBeGreaterThan(0)
		console.log(
			"OPD01C9C2C2_NCP_OBSERVED=" +
				JSON.stringify({
					taskP,
					actualSessionId,
					producerRun: producer.runId,
					ownerAfter: authority(c).ownerRunId,
					invocationsStart: invocationCountFor(producer.runId, "iteration_start"),
				}),
		)
	})
})
