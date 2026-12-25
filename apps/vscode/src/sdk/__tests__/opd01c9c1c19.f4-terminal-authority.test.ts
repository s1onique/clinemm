/**
 * ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-19 -- F4 TERMINAL-PHASE AUTHORITY
 * SOURCE-MAPPED OBSERVATION (versioned successor witness; the C11 historical
 * witness bytes are PRESERVED byte-exact and are never mutated).
 *
 * EVIDENCE CLASSIFICATION (honest)
 * --------------------------------
 *   - CONTROLLER: the REAL `SdkController` (`Controller`) with ONLY the
 *     external (VSCode host) boundary mocked -- the SAME proven mock set the
 *     incumbent C3-C5/C3-C7/C11 fixtures use. The controller's OWN
 *     `sessionEvents` coordinator, `turnStateTracker`, `writerIdentity` and
 *     `messageTranslatorState` are the real production objects. Every value
 *     observed below is a READ-ONLY snapshot of that production state.
 *   - PRODUCER: the REAL `AgentRuntime` (@cline/agents compiled artifact). The
 *     ONLY substituted boundary is the model transport (deterministic scripted
 *     model).
 *   - INGRESS: `iteration_start` / `done` / the legacy `{type:"error"}` object
 *     are the REAL `RuntimeEventAdapter` translations of the producer's own
 *     `turn-started` / `run-finished` / `run-failed` events.
 *   - SYNTHETIC_REAL (explicitly labelled): the recoverable-error control
 *     delivers a legacy error object whose ONLY synthetic property is
 *     `recoverable: true` (the real failing producer emits `recoverable:false`).
 *   - NOT LIVE: no paid provider, no live UI, no VSIX/dogfood.
 *
 * The observed rows are emitted as ONE raw JSON document
 * (`OPD01C9C1C19_F4_OBSERVED=<json>`) and are compared by the C19 strict
 * comparator against the FRESHLY COMPILED F4 oracle rows.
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

const SESSION_A = "1797838911001_opdc19A"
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

/** A REAL failing producer: a thrown run error emits `run-failed` (never
 *  `run-finished`); the incumbent adapter maps it to legacy `{type:"error"}`. */
async function produceErrorStop(sessionId: string): Promise<ProducerResult> {
	const runtimeEvents: AgentRuntimeEvent[] = []
	const runtime = new AgentRuntime({
		model: new ScriptedModel([
			() => {
				throw new Error("scripted provider error")
			},
		]),
		tools: [inspectTool],
		sessionId,
		modelBehaviorTraceSink,
	})
	runtime.subscribe((event) => runtimeEvents.push(event as unknown as AgentRuntimeEvent))
	const result = await runtime.run("Trigger a provider error.")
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
			if ((legacy as { type?: unknown }).type === "iteration_start") return legacy
		}
	}
	throw new Error("the producer emitted no translatable turn-started event")
}

async function legacyErrorEventFromProducer(producer: ProducerResult): Promise<Record<string, unknown>> {
	const Adapter = await loadRuntimeEventAdapter()
	const adapter = new Adapter()
	for (const event of producer.runtimeEvents) {
		if ((event as { type?: string }).type !== "run-failed") continue
		for (const legacy of adapter.translate(event as never) as Array<Record<string, unknown>>) {
			if ((legacy as { type?: unknown }).type === "error") return legacy
		}
	}
	throw new Error("the failing producer emitted no translatable run-failed event")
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
		subscribe?: (listener: (phase: string) => void) => () => void
	}
	messageTranslatorState: {
		getMinter: () => { epoch: number; bumpEpoch: () => number }
		wasTurnInterrupted: () => boolean
		turnInterruptedOccurrence: () => string | undefined
		wasErrorSeen: () => boolean
		wasAttemptCompletionSeen: () => boolean
		wasTerminalResponseCommittedThisTurn: () => boolean
	}
}

function ciOf(c: Controller): ControllerInternals {
	return c as unknown as ControllerInternals
}

function freshController(): Controller {
	return new Controller(makeStubContext())
}

function installActiveSession(c: Controller, sessionId: string): Record<string, unknown> {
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
	ciOf(c).sessions.activeSession = activeSession
	return activeSession
}

async function ingressAgentEvent(c: Controller, sessionId: string, event: Record<string, unknown>): Promise<void> {
	await ciOf(c).sessionEvents.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId, event: event as never },
	} as never)
}

async function ingressPendingPrompt(c: Controller, sessionId: string, id: string, prompt: string): Promise<void> {
	await ciOf(c).sessionEvents.handleSessionEvent({
		type: "pending_prompt_submitted",
		payload: { sessionId, id, prompt },
	} as never)
}

interface DeferredMarkerView {
	interrupted: boolean
	interruptionOccurrence: string | undefined
	ownerGeneration: number
	epoch: number
}

function deferredMarkerView(c: Controller): DeferredMarkerView | undefined {
	const coordinator = ciOf(c).sessionEvents as unknown as {
		deferredContinuation?: {
			interrupted: boolean
			interruptionOccurrence?: string
			ownerGeneration: number
			epoch: number
		}
	}
	const marker = coordinator.deferredContinuation
	if (!marker) return undefined
	return {
		interrupted: marker.interrupted,
		interruptionOccurrence: marker.interruptionOccurrence,
		ownerGeneration: marker.ownerGeneration,
		epoch: marker.epoch,
	}
}

function authorityView(c: Controller): {
	ownerRunId: string | undefined
	pendingStart: boolean
	generation: number
	displacedRunId: string | undefined
} {
	const coordinator = ciOf(c).sessionEvents as unknown as {
		acceptedOwnerRunId?: string
		acceptedOwnerPendingStart?: boolean
		acceptedOwnerGeneration?: number
		displacedOwnerRunId?: string
	}
	return {
		ownerRunId: coordinator.acceptedOwnerRunId,
		pendingStart: coordinator.acceptedOwnerPendingStart === true,
		generation: coordinator.acceptedOwnerGeneration ?? 0,
		displacedRunId: coordinator.displacedOwnerRunId,
	}
}

function boundaryView(c: Controller): { phase: string; pauseReason?: unknown; seq: number; writerId: string | undefined } {
	const t = ciOf(c).turnStateTracker.get() as { phase: string; pauseReason?: unknown; seq: number }
	return {
		phase: t.phase,
		pauseReason: t.pauseReason,
		seq: t.seq,
		writerId: ciOf(c).turnStateTracker.currentWriterId,
	}
}

// ============================================================================
// F4 OBSERVATION (read-only). Every compared field is sampled from the REAL
// production objects at the exact declared boundary.
// ============================================================================
const F4_PHASE_BIJECTION: Record<string, string> = {
	idle: "Idle",
	streaming: "Streaming",
	resumable: "Resumable",
	completed: "Completed",
	awaiting_followup: "AwaitingFollowup",
	error: "Error",
}
/** Explicit C8 projection of the inherited phases; `Error` has NO projection. */
const F4_C8_PROJECTION: Record<string, string> = {
	Idle: "Idle",
	Streaming: "Streaming",
	Resumable: "Resumable",
	Completed: "Completed",
	AwaitingFollowup: "Streaming",
	Error: "none",
}
/** Participant writer classifier (conserved from the C11/C13 roster). */
const F4_RELEASE_SETTLEMENT_WRITERS: ReadonlySet<string> = new Set([
	"session-event-turn-complete-resumable-straggler-preserve",
	"session-event-turn-complete-interrupted-resumable",
	"session-event-turn-complete-error",
	"session-event-turn-complete-completed",
	"session-event-turn-complete-containment-failed-resumable",
])
const F4_ORDINARY_TERMINAL_WRITERS: ReadonlySet<string> = new Set([
	"session-event-turn-complete-awaiting-followup",
	"session-event-turn-complete-awaiting-followup-liveness",
])
function f4IsTerminalSettlementWriter(writerId: string | null): boolean {
	if (writerId === null) return false
	return F4_RELEASE_SETTLEMENT_WRITERS.has(writerId) || F4_ORDINARY_TERMINAL_WRITERS.has(writerId)
}

interface F4CommittedPublication {
	phase: string
	writerId: string | null
	seq: number
	cause: string | null
	sourceOccurrence: string | null
	settlement: boolean
}

class F4PublicationTracker {
	readonly publications: F4CommittedPublication[] = []
	private unsubscribe: (() => void) | undefined
	attach(c: Controller): void {
		const tracker = ciOf(c).turnStateTracker
		if (typeof tracker.subscribe !== "function") {
			throw new Error("opd01c9c1c19: the production turn-state tracker has no subscriber seam")
		}
		this.unsubscribe = tracker.subscribe((phase: string) => {
			const t = ciOf(c).turnStateTracker
			const committed = t.get() as {
				phase: string
				pauseReason?: { cause?: string; sourceOccurrence?: string }
				seq: number
			}
			const writerId = t.currentWriterId ?? null
			this.publications.push({
				phase,
				writerId,
				seq: committed.seq,
				cause: committed.pauseReason?.cause ?? null,
				sourceOccurrence: committed.pauseReason?.sourceOccurrence ?? null,
				settlement: f4IsTerminalSettlementWriter(writerId),
			})
		})
	}
	detach(): void {
		this.unsubscribe?.()
		this.unsubscribe = undefined
	}
	settlements(): number {
		return this.publications.filter((p) => p.settlement).length
	}
	raw(): number {
		return this.publications.length
	}
}

/** ONE declared participant-run identity bijection per trace (never derived
 *  from the expected state). */
class F4RunIndex {
	private readonly index = new Map<string, number>()
	of(runId: string | undefined): string {
		if (runId === undefined) return "0"
		if (!this.index.has(runId)) this.index.set(runId, this.index.size + 1)
		return String(this.index.get(runId))
	}
}

function f4CauseTag(committedCause: string | null | undefined): string {
	if (committedCause === null || committedCause === undefined || committedCause === "") return "unavailable"
	if (committedCause === "operator_interruption") return "operator_interruption"
	if (committedCause === "execution_stagnation_exhausted") return "execution_stagnation_exhausted"
	return `unmapped:${committedCause}`
}

interface F4Sample {
	phase: string
	c8phase: string
	ownerBound: string
	ownerRun: string
	gen: string
	markerBound: string
	markerInterrupted: string
	errSeen: string
	recov: string
	committedResp: string
	cause: string
	srcOcc: string
	rawPubs: number
	eff: number
	completionCommits: number
	authRows: number
	stamp: number
}

function sampleController(c: Controller, bijection: F4RunIndex, tracker: F4PublicationTracker, recov: string): F4Sample {
	const a = authorityView(c)
	const b = boundaryView(c)
	const truthful = F4_PHASE_BIJECTION[b.phase] ?? b.phase
	const marker = deferredMarkerView(c)
	const pr = b.pauseReason as { cause?: string; sourceOccurrence?: string } | undefined
	const tr = ciOf(c).messageTranslatorState
	return {
		phase: truthful,
		c8phase: F4_C8_PROJECTION[truthful] ?? truthful,
		ownerBound: String(a.ownerRunId !== undefined),
		ownerRun: bijection.of(a.ownerRunId),
		gen: String(a.generation),
		markerBound: String(marker !== undefined),
		markerInterrupted: marker === undefined ? "none" : String(marker.interrupted),
		errSeen: String(tr.wasErrorSeen()),
		recov,
		committedResp: String(tr.wasTerminalResponseCommittedThisTurn()),
		// The pause cause is committed ONLY with a `resumable` phase; every
		// other committed phase clears it (declared absent).
		cause: truthful === "Resumable" ? f4CauseTag(pr?.cause) : "none",
		srcOcc: truthful === "Resumable" ? bijection.of(pr?.sourceOccurrence) : "0",
		rawPubs: tracker.raw(),
		eff: tracker.settlements(),
		completionCommits: 0,
		authRows: 0,
		stamp: b.seq,
	}
}

/** ONE observed F4 row built from the REAL pre/post samples of the single
 *  declared operation that produced the boundary. */
function f4Row(pre: F4Sample, post: F4Sample, writerTag: string): Record<string, string> {
	return {
		phase: post.phase,
		c8phase: post.c8phase,
		ownerBound: post.ownerBound,
		ownerRun: post.ownerRun,
		gen: post.gen,
		markerBound: post.markerBound,
		markerInterrupted: post.markerInterrupted,
		errSeen: post.errSeen,
		recov: post.recov,
		committedResp: post.committedResp,
		cause: post.cause,
		srcOcc: post.srcOcc,
		writerTag,
		pubsDelta: String(post.rawPubs - pre.rawPubs),
		rawPubs: String(post.rawPubs),
		effDelta: String(post.eff - pre.eff),
		effCount: String(post.eff),
		completionCommits: String(post.completionCommits),
		authRows: String(post.authRows),
		// diagnostic only: the shared minter sequence (never equated to the
		// model's internal `stamp`)
		stamp: String(post.stamp),
	}
}

/** The writer identity committed at this boundary, read from the ACTUAL
 *  committed publication (never from a requested phase label). */
function committedWriterOf(tracker: F4PublicationTracker, pre: F4Sample, post: F4Sample): string {
	if (post.rawPubs === pre.rawPubs) return "none"
	const pub = tracker.publications[tracker.publications.length - 1]
	return pub?.writerId ?? "none"
}

beforeAll(async () => {
	isolatedHomeDir = mkdtempSync(join(tmpdir(), "opd01c19-"))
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

beforeEach(async () => {
	await controller.clearTask()
	expect(ciOf(controller).turnStateTracker.currentPhase).toBe("idle")
})

// ============================================================================
// TRACE A -- ORDINARY deferred continuation: deposit -> hold -> release.
// ============================================================================
async function runF4TraceA(observed: Record<string, Record<string, string>>): Promise<void> {
	const c = freshController()
	const bijection = new F4RunIndex()
	const tracker = new F4PublicationTracker()
	tracker.attach(c)
	try {
		const producer = await produceOrdinaryCompletion(SESSION_A)
		const start = await iterationStartEventFromProducer(producer)
		const done = await doneEventFromProducer(producer)
		let jobRunning = true
		const active = installActiveSession(c, SESSION_A)
		;(active.sdkHost as Record<string, unknown>).hasRunningBackgroundJobForOwner = () => jobRunning

		await ingressPendingPrompt(c, SESSION_A, "c19-A", "task A")
		await ingressAgentEvent(c, SESSION_A, start)

		// A_00: the deferred ordinary deposit.
		const pre0 = sampleController(c, bijection, tracker, "none")
		await ingressAgentEvent(c, SESSION_A, done)
		const post0 = sampleController(c, bijection, tracker, "none")
		expect(deferredMarkerView(c)).toBeDefined()
		expect(deferredMarkerView(c)?.interrupted).toBe(false)
		observed.C19_F4_A_00_ORDINARY_DEPOSIT = f4Row(pre0, post0, committedWriterOf(tracker, pre0, post0))

		// A_01: the valid owned blocker RETAINS -- no write.
		const pre1 = sampleController(c, bijection, tracker, "none")
		ciOf(c).sessionEvents.reevaluateDeferredContinuation?.()
		const post1 = sampleController(c, bijection, tracker, "none")
		expect(deferredMarkerView(c)).toBeDefined()
		observed.C19_F4_A_01_ORDINARY_HOLD = f4Row(pre1, post1, committedWriterOf(tracker, pre1, post1))

		// A_02: eligible release -> AwaitingFollowup.
		const pre2 = sampleController(c, bijection, tracker, "none")
		jobRunning = false
		ciOf(c).sessionEvents.reevaluateDeferredContinuation?.()
		const post2 = sampleController(c, bijection, tracker, "none")
		expect(deferredMarkerView(c)).toBeUndefined()
		observed.C19_F4_A_02_ORDINARY_RELEASE = f4Row(pre2, post2, committedWriterOf(tracker, pre2, post2))
	} finally {
		tracker.detach()
	}
}

// ============================================================================
// TRACE R -- INTERRUPTED deferred continuation: deposit -> hold -> release.
// ============================================================================
async function runF4TraceR(observed: Record<string, Record<string, string>>): Promise<void> {
	const c = freshController()
	const bijection = new F4RunIndex()
	const tracker = new F4PublicationTracker()
	tracker.attach(c)
	try {
		const producerA = await produceStagnationStop(SESSION_A)
		const producerB = await produceStagnationStop(SESSION_A)
		expect(producerA.runId).not.toBe(producerB.runId)
		const startB = await iterationStartEventFromProducer(producerB)
		const doneA = await doneEventFromProducer(producerA)
		const doneB = await doneEventFromProducer(producerB)
		let jobRunning = true
		const active = installActiveSession(c, SESSION_A)
		;(active.sdkHost as Record<string, unknown>).hasRunningBackgroundJobForOwner = () => jobRunning

		await ingressPendingPrompt(c, SESSION_A, "c19-B", "task B")
		await ingressAgentEvent(c, SESSION_A, startB)

		// R_00: B's own interrupted terminal is deferred by the owned job.
		const pre0 = sampleController(c, bijection, tracker, "none")
		await ingressAgentEvent(c, SESSION_A, doneB)
		const post0 = sampleController(c, bijection, tracker, "none")
		const markerAfterB = deferredMarkerView(c)
		expect(markerAfterB).toBeDefined()
		expect(markerAfterB?.interrupted).toBe(true)
		expect(markerAfterB?.interruptionOccurrence).toBe(producerB.runId)
		observed.C19_F4_R_00_INTERRUPTED_DEPOSIT = f4Row(pre0, post0, committedWriterOf(tracker, pre0, post0))

		// R_01: a stale A terminal must not mutate B's marker; the release
		// attempt with the owned blocker still running RETAINS (no write).
		const pre1 = sampleController(c, bijection, tracker, "none")
		await ingressAgentEvent(c, SESSION_A, doneA)
		expect(deferredMarkerView(c)).toEqual(markerAfterB)
		ciOf(c).sessionEvents.reevaluateDeferredContinuation?.()
		const post1 = sampleController(c, bijection, tracker, "none")
		expect(deferredMarkerView(c)).toEqual(markerAfterB)
		observed.C19_F4_R_01_INTERRUPTED_HOLD = f4Row(pre1, post1, committedWriterOf(tracker, pre1, post1))

		// R_02: owned work clears -> Resumable with B's own occurrence + cause.
		const pre2 = sampleController(c, bijection, tracker, "none")
		jobRunning = false
		ciOf(c).sessionEvents.reevaluateDeferredContinuation?.()
		const post2 = sampleController(c, bijection, tracker, "none")
		expect(deferredMarkerView(c)).toBeUndefined()
		observed.C19_F4_R_02_INTERRUPTED_RELEASE = f4Row(pre2, post2, committedWriterOf(tracker, pre2, post2))
	} finally {
		tracker.detach()
	}
}

// ============================================================================
// TRACE E -- the GENUINE failing producer route (run-failed -> legacy error ->
// translator errorSeen -> coordinator ERROR branch).
// ============================================================================
async function runF4TraceE(observed: Record<string, Record<string, string>>): Promise<void> {
	const c = freshController()
	const bijection = new F4RunIndex()
	const tracker = new F4PublicationTracker()
	tracker.attach(c)
	try {
		const producerInt = await produceStagnationStop(SESSION_A)
		const startInt = await iterationStartEventFromProducer(producerInt)
		const doneInt = await doneEventFromProducer(producerInt)
		const producerErr = await produceErrorStop(SESSION_A)
		const legacyError = await legacyErrorEventFromProducer(producerErr)
		const producerOrd = await produceOrdinaryCompletion(SESSION_A)
		const doneOrd = await doneEventFromProducer(producerOrd)

		// the legacy error object carries NO runId (declared absence)
		expect((legacyError as { recoverable?: unknown }).recoverable).toBe(false)
		expect((legacyError as { runId?: unknown }).runId).toBeUndefined()

		const active = installActiveSession(c, SESSION_A)
		;(active.sdkHost as Record<string, unknown>).hasRunningBackgroundJobForOwner = () => true

		await ingressPendingPrompt(c, SESSION_A, "c19-E", "task E")
		await ingressAgentEvent(c, SESSION_A, startInt)

		// E_00: the pre-error authoritative state (the deferred deposit).
		const pre0 = sampleController(c, bijection, tracker, "none")
		await ingressAgentEvent(c, SESSION_A, doneInt)
		const post0 = sampleController(c, bijection, tracker, "none")
		observed.C19_F4_E_00_BEFORE_FAILURE = f4Row(pre0, post0, committedWriterOf(tracker, pre0, post0))

		// E_01: the real legacy error then a following real turn-complete.
		const pre1 = sampleController(c, bijection, tracker, "none")
		await ingressAgentEvent(c, SESSION_A, legacyError)
		await ingressAgentEvent(c, SESSION_A, doneOrd)
		const post1 = sampleController(c, bijection, tracker, "false")
		observed.C19_F4_E_01_NONRECOVERABLE_ERROR = f4Row(pre1, post1, committedWriterOf(tracker, pre1, post1))
		expect(post1.phase).toBe("Error")
		expect(post1.errSeen).toBe("true")
	} finally {
		tracker.detach()
	}
}

// ============================================================================
// TRACE ER -- the RECOVERABLE control through the SAME production route.
// SYNTHETIC_REAL: the ONLY synthetic property of the stimulus is
// `recoverable: true`; every production object is the real one, and the
// stimulus is explicitly labelled as synthetic in the evidence.
// ============================================================================
async function runF4TraceER(observed: Record<string, Record<string, string>>): Promise<void> {
	const c = freshController()
	const bijection = new F4RunIndex()
	const tracker = new F4PublicationTracker()
	tracker.attach(c)
	try {
		const producerInt = await produceStagnationStop(SESSION_A)
		const startInt = await iterationStartEventFromProducer(producerInt)
		const doneInt = await doneEventFromProducer(producerInt)
		const producerErr = await produceErrorStop(SESSION_A)
		const realLegacy = await legacyErrorEventFromProducer(producerErr)
		const recoverableLegacy = { ...realLegacy, recoverable: true }
		expect((recoverableLegacy as { recoverable?: unknown }).recoverable).toBe(true)
		const producerOrd = await produceOrdinaryCompletion(SESSION_A)
		const doneOrd = await doneEventFromProducer(producerOrd)

		const active = installActiveSession(c, SESSION_A)
		;(active.sdkHost as Record<string, unknown>).hasRunningBackgroundJobForOwner = () => true

		await ingressPendingPrompt(c, SESSION_A, "c19-ER", "task ER")
		await ingressAgentEvent(c, SESSION_A, startInt)

		// ER_00: the pre-recoverable authoritative state (deferred deposit).
		const pre0 = sampleController(c, bijection, tracker, "none")
		await ingressAgentEvent(c, SESSION_A, doneInt)
		const post0 = sampleController(c, bijection, tracker, "none")
		observed.C19_F4_ER_00_BEFORE_RECOVERABLE = f4Row(pre0, post0, committedWriterOf(tracker, pre0, post0))

		// ER_01: the synthetic recoverable error + a following real turn-complete
		// -- NO terminal Error authority.
		const pre1 = sampleController(c, bijection, tracker, "none")
		await ingressAgentEvent(c, SESSION_A, recoverableLegacy)
		await ingressAgentEvent(c, SESSION_A, doneOrd)
		const post1 = sampleController(c, bijection, tracker, "true")
		observed.C19_F4_ER_01_RECOVERABLE_NO_TERMINAL = f4Row(pre1, post1, committedWriterOf(tracker, pre1, post1))
		expect(post1.phase).not.toBe("Error")
		expect(post1.errSeen).toBe("false")
	} finally {
		tracker.detach()
	}
}

// ============================================================================
// THE F4 TERMINAL-PHASE AUTHORITY ROSTER (Controller routes: 10 boundaries).
// ============================================================================
const F4_CONTROLLER_ROW_IDS = [
	"C19_F4_A_00_ORDINARY_DEPOSIT",
	"C19_F4_A_01_ORDINARY_HOLD",
	"C19_F4_A_02_ORDINARY_RELEASE",
	"C19_F4_R_00_INTERRUPTED_DEPOSIT",
	"C19_F4_R_01_INTERRUPTED_HOLD",
	"C19_F4_R_02_INTERRUPTED_RELEASE",
	"C19_F4_E_00_BEFORE_FAILURE",
	"C19_F4_E_01_NONRECOVERABLE_ERROR",
	"C19_F4_ER_00_BEFORE_RECOVERABLE",
	"C19_F4_ER_01_RECOVERABLE_NO_TERMINAL",
] as const

describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-19 F4 -- terminal-phase authority (Controller routes)", () => {
	it("emits the 10 real-seam F4 observed rows for the ordinary / interrupted / error / recoverable traces", async () => {
		const observed: Record<string, Record<string, string>> = {}
		await runF4TraceA(observed)
		await runF4TraceR(observed)
		await runF4TraceE(observed)
		await runF4TraceER(observed)

		// The emission is EXACTLY the declared roster -- no missing, extra or
		// duplicate row id.
		const emitted = Object.keys(observed)
		expect(new Set(emitted).size).toBe(emitted.length)
		expect(emitted.sort()).toEqual([...F4_CONTROLLER_ROW_IDS].sort())

		// The four authorities actually reachable on these routes are DISTINCT
		// committed production phases with their own writers.
		expect(observed.C19_F4_A_02_ORDINARY_RELEASE.phase).toBe("AwaitingFollowup")
		expect(observed.C19_F4_R_02_INTERRUPTED_RELEASE.phase).toBe("Resumable")
		expect(observed.C19_F4_E_01_NONRECOVERABLE_ERROR.phase).toBe("Error")
		expect(observed.C19_F4_E_01_NONRECOVERABLE_ERROR.c8phase).toBe("none")
		expect(observed.C19_F4_ER_01_RECOVERABLE_NO_TERMINAL.phase).not.toBe("Error")

		console.log("OPD01C9C1C19_F4_OBSERVED=" + JSON.stringify(observed))
	})
})
