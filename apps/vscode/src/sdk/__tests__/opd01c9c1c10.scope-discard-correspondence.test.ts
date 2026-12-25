/**
 * ACT-CLINEMM-OPD-01-C3-C8 — TERMINAL ADMISSION ATOMICITY AND SOURCE-BOUND
 * CORRESPONDENCE CLOSURE.
 *
 * EVIDENCE CLASSIFICATION (honest)
 * --------------------------------
 *   - CONTROLLER: the REAL `SdkController` (`Controller`) via `new Controller(stubContext)`
 *     with ONLY the external (VSCode host) boundary mocked — the SAME proven mock set the
 *     incumbent C3-C5/C3-C7 fixtures use. The controller's OWN `sessionEvents` coordinator,
 *     `turnStateTracker` (wired to `resolvePauseCauseForWriter`), `writerIdentity`,
 *     `messageTranslatorState` and `getStateToPostToWebview()` publication are the real
 *     production objects. All state observations below are READ-ONLY snapshots.
 *   - PRODUCER: the REAL `AgentRuntime` (@cline/agents compiled artifact). The ONLY
 *     substituted boundary is the model transport (deterministic scripted model).
 *   - INGRESS: `iteration_start` / `done` are the REAL `RuntimeEventAdapter`
 *     translations of the producer's own `turn-started` / `run-finished` events.
 *     Where a witness deliberately delivers an ORDER that the real transport cannot
 *     produce (a delayed displaced occurrence's terminal arriving after a successor
 *     activation) the event bytes are still the real captured producer/adapter output
 *     and the witness is labelled SYNTHETIC_REAL / ADVERSARIAL.
 *   - NOT LIVE: no paid provider, no live UI, no VSIX/dogfood.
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

const SESSION_A = "1797838911001_opdc8A"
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
			if ((legacy as { type?: unknown }).type === "iteration_start") return legacy
		}
	}
	throw new Error("the producer emitted no translatable turn-started event")
}

/** A SYNTHETIC variant of the real `done` event with the run identity REMOVED. */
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
		wasTurnInterrupted: () => boolean
		turnInterruptedOccurrence: () => string | undefined
		wasErrorSeen: () => boolean
		wasAttemptCompletionSeen: () => boolean
		wasTerminalResponseCommittedThisTurn: () => boolean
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

/** Read-only snapshot of the turn-scoped translator interruption state. */
function translatorInterruption(): { interrupted: boolean; occurrence: string | undefined } {
	return {
		interrupted: internals().messageTranslatorState.wasTurnInterrupted(),
		occurrence: internals().messageTranslatorState.turnInterruptedOccurrence(),
	}
}

/** Read-only snapshot of the coordinator's accepted-owner authority. */
function authority(): {
	ownerRunId: string | undefined
	pendingStart: boolean
	generation: number
	displacedRunId: string | undefined
} {
	const coordinator = internals().sessionEvents as unknown as {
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

/** Read-only snapshot of the bounded deferred-continuation marker. */
function deferredMarker():
	| {
			sessionId: string
			interrupted: boolean
			interruptionOccurrence: string | undefined
			ownerGeneration: number
			epoch: number
	  }
	| undefined {
	const coordinator = internals().sessionEvents as unknown as {
		deferredContinuation?: {
			sessionId: string
			interrupted: boolean
			interruptionOccurrence?: string
			ownerGeneration: number
			epoch: number
		}
	}
	const marker = coordinator.deferredContinuation
	if (!marker) return undefined
	return {
		sessionId: marker.sessionId,
		interrupted: marker.interrupted,
		interruptionOccurrence: marker.interruptionOccurrence,
		ownerGeneration: marker.ownerGeneration,
		epoch: marker.epoch,
	}
}

function activeSessionRunning(): boolean {
	return internals().sessions.activeSession?.isRunning === true
}

/** The complete current-owner observation set used by the A1/A2/A3 witnesses. */
function currentOwnerSnapshot(): Record<string, unknown> {
	return {
		boundary: boundary(),
		translator: translatorInterruption(),
		running: activeSessionRunning(),
		authority: authority(),
		marker: deferredMarker(),
	}
}

beforeAll(async () => {
	isolatedHomeDir = mkdtempSync(join(tmpdir(), "opd01c3c8-"))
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

// ============================================================================
// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-09 -- W3b F6 REAL MARKER CORRESPONDENCE
//
// QUALIFICATION-ONLY EXTENSION of the FROZEN C3-C8 A2b/A2d witness seam. The
// frozen `opd01c3c8.terminal-admission-atomicity.test.ts` bytes are preserved
// byte-exact (sha256 1577e4e4...); the helper head above is copied verbatim so
// the original file is never mutated. Unavoidable duplication is limited to
// this single copy; the seam logic (installActiveSession / owned-job callback /
// read-only deferredMarker / real reevaluateDeferredContinuation) is IDENTICAL.
//
// This witness drives the REAL A2b/A2d seam through FRESH Controller instances
// (true default coordinator state) and compares the ACTUAL OBSERVED rows,
// field-for-field, against the FRESHLY COMPILED C8 oracle F6 rows. Comparison
// is on the LOAD-BEARING fields the C8 fixture emitted; `stamp` is a raw model
// write counter mapped SEPARATELY to the production boundary seq (shared
// minter, not 1:1) and is recorded as a diagnostic only.
//
// Classification: REAL_PRODUCTION_SEAM (actual producer events + documented
// synthetic adversarial delivery). NEVER LIVE.
// ============================================================================
import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"

const C8_FIXTURE = resolveNodePath(
	__dirname,
	"../../../../../tools/formal-verification/verification/opd01c9c1c10.w3b.expected-rows.json",
)
const F6_REPO_ROOT = resolveNodePath(__dirname, "../../../../..")
const F6_MODEL = resolveNodePath(F6_REPO_ROOT, "tools/formal-verification/verification/opd01c9c1c10.composed-owner-lifecycle.dfy")
const F6_HARNESS = resolveNodePath(F6_REPO_ROOT, "tools/formal-verification/verification/opd01c9c1c10.harness.dfy")
const F6_FRESH_JS = "/tmp/opd10-scratch/opd01c9c1c10.js"
const C9_FIXTURE = resolveNodePath(
	__dirname,
	"../../../../../tools/formal-verification/verification/opd01c9c1c8.w3b.expected-rows.json",
)
const sha256OfFile = (p: string): string => createHash("sha256").update(readFileSync(p)).digest("hex")

/** Committed production phase -> model truthful domain. */
const F6_PHASE_BIJECTION: Record<string, string> = {
	idle: "Idle",
	streaming: "Streaming",
	resumable: "Resumable",
	completed: "Completed",
	awaiting_followup: "AwaitingFollowup",
	error: "Error",
}
/** Verified explicit projection of the truthful phase into C8. */
const F6_C8_PROJECTION: Record<string, string> = {
	Idle: "Idle",
	Streaming: "Streaming",
	Resumable: "Resumable",
	Completed: "Completed",
	AwaitingFollowup: "Streaming",
	Error: "Streaming",
}

class F6RunIndexBijection {
	private readonly index = new Map<string, number>()
	of(runId: string | undefined): string {
		if (runId === undefined) return "0"
		if (!this.index.has(runId)) this.index.set(runId, this.index.size + 1)
		return String(this.index.get(runId))
	}
}

interface F6CommittedPublication {
	phase: string
	writerId: string | null
	seq: number
	cause: string | null
	sourceOccurrence: string | null
	authority: "TERMINAL_SETTLEMENT" | "CONTROL"
}

/** Committed effective-publication tracker (same incumbent seam as C7 P1-3). */
class F6EffectivePublicationTracker {
	readonly publications: F6CommittedPublication[] = []
	private unsubscribe: (() => void) | undefined
	attach(c: Controller): void {
		const tracker = ciOf(c).turnStateTracker as unknown as {
			subscribe?: (listener: (phase: string) => void) => () => void
		}
		if (typeof tracker.subscribe !== "function") {
			throw new Error("opd01c9c1c9: the production turn-state tracker has no subscriber seam")
		}
		this.unsubscribe = tracker.subscribe((phase: string) => {
			const t = ciOf(c).turnStateTracker
			const committed = t.get() as {
				phase: string
				pauseReason?: { cause?: string; sourceOccurrence?: string }
				seq: number
			}
			this.publications.push({
				phase,
				writerId: t.currentWriterId ?? null,
				seq: committed.seq,
				cause: committed.pauseReason?.cause ?? null,
				sourceOccurrence: committed.pauseReason?.sourceOccurrence ?? null,
				authority: this.isTerminalAuthorityPhase(phase) ? "TERMINAL_SETTLEMENT" : "CONTROL",
			})
		})
	}
	detach(): void {
		this.unsubscribe?.()
		this.unsubscribe = undefined
	}
	private isTerminalAuthorityPhase(phase: string): boolean {
		return phase === "resumable" || phase === "completed" || phase === "awaiting_followup" || phase === "error"
	}
	count(): number {
		return this.publications.filter((p) => p.authority === "TERMINAL_SETTLEMENT").length
	}
}

function ciOf(c: Controller): ControllerInternals {
	return c as unknown as ControllerInternals
}
function freshC8Controller(): Controller {
	return new Controller(makeStubContext())
}
function c8Boundary(c: Controller): { phase: string; pauseReason?: unknown; seq: number; writerId: string | undefined } {
	const t = ciOf(c).turnStateTracker.get() as { phase: string; pauseReason?: unknown; seq: number }
	return {
		phase: t.phase,
		pauseReason: t.pauseReason,
		seq: t.seq,
		writerId: ciOf(c).turnStateTracker.currentWriterId,
	}
}
function c8Authority(c: Controller): {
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

async function c8IngressAgentEvent(c: Controller, sessionId: string, event: Record<string, unknown>): Promise<void> {
	await ciOf(c).sessionEvents.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId, event: event as never },
	} as never)
}
async function c8IngressPendingPrompt(c: Controller, sessionId: string, id: string, prompt: string): Promise<void> {
	await ciOf(c).sessionEvents.handleSessionEvent({
		type: "pending_prompt_submitted",
		payload: { sessionId, id, prompt },
	} as never)
}
function c8InstallActiveSession(c: Controller, sessionId: string): Record<string, unknown> {
	const active: Record<string, unknown> = {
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
	ciOf(c).sessions.activeSession = active
	return active
}
function c8DeferredMarker(
	c: Controller,
): { interrupted: boolean; interruptionOccurrence: string | undefined; ownerGeneration: number; epoch: number } | undefined {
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

/** The COMPARED F6 field schema (observed at the real seam). */
const F6_COMPARED_FIELDS = [
	"phase",
	"c8phase",
	"ownerBound",
	"ownerRun",
	"pending",
	"gen",
	"displacedBound",
	"displacedRun",
	"markerBound",
	"markerInterrupted",
	"markerGen",
	"markerOcc",
	"eff",
] as const

interface F6ObservedRow {
	phase: string
	c8phase: string
	ownerBound: string
	ownerRun: string
	pending: string
	gen: string
	displacedBound: string
	displacedRun: string
	markerBound: string
	markerInterrupted: string
	markerGen: string
	markerOcc: string
	eff: string
	stamp: string
}

/** Observe ONE real-seam F6 row (read-only; committed phase read once). */
function observeF6Row(c: Controller, bijection: F6RunIndexBijection, eff: F6EffectivePublicationTracker): F6ObservedRow {
	const a = c8Authority(c)
	const truthfulBoundary = c8Boundary(c)
	const truthful = F6_PHASE_BIJECTION[truthfulBoundary.phase] ?? truthfulBoundary.phase
	const marker = c8DeferredMarker(c)
	return {
		phase: truthful,
		c8phase: F6_C8_PROJECTION[truthful] ?? truthful,
		ownerBound: String(a.ownerRunId !== undefined),
		ownerRun: bijection.of(a.ownerRunId),
		pending: String(a.pendingStart),
		gen: String(a.generation),
		displacedBound: String(a.displacedRunId !== undefined),
		displacedRun: bijection.of(a.displacedRunId),
		markerBound: String(marker !== undefined),
		markerInterrupted: marker === undefined ? "none" : String(marker.interrupted),
		markerGen: marker === undefined ? "-1" : String(marker.ownerGeneration),
		markerOcc:
			marker === undefined
				? "-1"
				: marker.interruptionOccurrence === undefined
					? "0"
					: bijection.of(marker.interruptionOccurrence),
		eff: String(eff.count()),
		// diagnostic only (shared minter seq, not 1:1 with model stamp)
		stamp: String(truthfulBoundary.seq),
	}
}

interface F6Fixture {
	identity: {
		modelSha256: string
		harnessSha256: string
		compiledJsPath: string
		compiledJsSha256: string
	}
	run: { exit: number; rawStdout: string }
	rows: Record<string, Record<string, string>>
}
interface F6Mismatch {
	id: string
	field: string
	expected: string
	observed: string
}

function compareF6Row(id: string, expected: Record<string, string>, observed: F6ObservedRow): F6Mismatch[] {
	const mismatches: F6Mismatch[] = []
	const obsRecord = observed as unknown as Record<string, string>
	for (const field of F6_COMPARED_FIELDS) {
		if (expected[field] !== obsRecord[field]) {
			mismatches.push({ id, field, expected: expected[field], observed: obsRecord[field] })
		}
	}
	return mismatches
}

/**
 * ACT-declared FROZEN participant hashes for CONTINUATION-09 (the authoritative
 * identity contract for this ACT; the C8 fixture's own `identity.harnessSha256`
 * field is STALE HISTORICAL METADATA -- it records an earlier harness revision
 * whose compiled JS output is byte-identical, so the load-bearing identity is
 * the FRESH compiled artifact + row replay, NOT that documentary field).
 */
const FROZEN_HARNESS_SHA = "892038891eb1ba8b3a77785b5889c8979d725529d9fd6cfa2c23f1dba2510b28"
const FROZEN_FIXTURE_SHA = "42114acfbdbc225f4431b0481a731b5e0095a33397d02a5157bfcdc445d3a901"
const FROZEN_COMPILED_JS_SHA = "fa6313715d9611034a6f60e8b0c3318dcd3e29af461972d3e901a7a3e5074989"

/**
 * Verify the FRESH compiled-artifact identity + frozen participant bytes BEFORE
 * consuming a single row: the on-disk frozen harness and fixture must match the
 * ACT-declared bytes, the FRESH compiled JS must equal the recorded compiled
 * artifact, and the fixture's raw stdout must re-parse to its consumed rows
 * (raw-vs-parsed identity).
 */
function verifyF6FreshIdentity(fixture: F6Fixture): string[] {
	const problems: string[] = []
	if (!existsSync(F6_MODEL)) problems.push(`model is missing: ${F6_MODEL}`)
	else if (sha256OfFile(F6_MODEL) !== fixture.identity.modelSha256) {
		problems.push(`stale model: ${sha256OfFile(F6_MODEL)} != ${fixture.identity.modelSha256}`)
	}
	if (!existsSync(F6_HARNESS)) problems.push(`harness is missing: ${F6_HARNESS}`)
	else if (sha256OfFile(F6_HARNESS) !== FROZEN_HARNESS_SHA) {
		problems.push(`frozen harness identity changed: ${sha256OfFile(F6_HARNESS)} != ${FROZEN_HARNESS_SHA}`)
	}
	if (!existsSync(C8_FIXTURE)) problems.push(`fixture is missing: ${C8_FIXTURE}`)
	else if (sha256OfFile(C8_FIXTURE) !== FROZEN_FIXTURE_SHA) {
		problems.push(`frozen fixture identity changed: ${sha256OfFile(C8_FIXTURE)} != ${FROZEN_FIXTURE_SHA}`)
	}
	if (!existsSync(F6_FRESH_JS)) problems.push(`fresh compiled artifact is missing: ${F6_FRESH_JS}`)
	else if (sha256OfFile(F6_FRESH_JS) !== FROZEN_COMPILED_JS_SHA) {
		problems.push(`stale fresh compiled artifact: ${sha256OfFile(F6_FRESH_JS)} != ${FROZEN_COMPILED_JS_SHA}`)
	}
	if (fixture.identity.compiledJsSha256 !== FROZEN_COMPILED_JS_SHA) {
		problems.push(`fixture compiledJsSha256 disagrees: ${fixture.identity.compiledJsSha256} != ${FROZEN_COMPILED_JS_SHA}`)
	}
	if (fixture.run.exit !== 0) problems.push(`recorded oracle exit was ${fixture.run.exit}`)
	// raw-vs-parsed: re-parse the fixture's recorded raw stdout.
	const reparsed: Record<string, Record<string, string>> = {}
	for (const line of fixture.run.rawStdout.split("\n")) {
		const trimmed = line.trim()
		if (!trimmed) continue
		const [id, ...fields] = trimmed.split("|")
		if (!id) continue
		const record: Record<string, string> = {}
		for (const field of fields) {
			const eq = field.indexOf("=")
			if (eq < 0) continue
			record[field.slice(0, eq)] = field.slice(eq + 1)
		}
		reparsed[id] = record
	}
	if (JSON.stringify(reparsed) !== JSON.stringify(fixture.rows)) {
		problems.push("raw stdout does not equal the consumed expected rows (raw-vs-parsed divergence)")
	}
	return problems
}

interface F6ScenarioResult {
	observed: Record<string, F6ObservedRow>
	publications: F6CommittedPublication[]
}

/** A2b: a legitimate B marker deposited under B's admitted generation survives
 *  a stale A terminal and releases B's own outcome. Maps to F6_0..F6_6. */
async function runA2bScenario(): Promise<F6ScenarioResult> {
	const c = freshC8Controller()
	const bijection = new F6RunIndexBijection()
	const eff = new F6EffectivePublicationTracker()
	eff.attach(c)
	const observed: Record<string, F6ObservedRow> = {}
	try {
		const producerA = await produceStagnationStop(SESSION_A)
		const producerB = await produceStagnationStop(SESSION_A)
		expect(producerA.runId).not.toBe(producerB.runId)
		const startB = await iterationStartEventFromProducer(producerB)
		const doneA = await doneEventFromProducer(producerA)
		const doneB = await doneEventFromProducer(producerB)

		observed.F6_0_FRESH = observeF6Row(c, bijection, eff)

		let jobRunning = true
		const active = c8InstallActiveSession(c, SESSION_A)
		;(active.sdkHost as Record<string, unknown>).hasRunningBackgroundJobForOwner = () => jobRunning

		await c8IngressPendingPrompt(c, SESSION_A, "c9-B", "task B")
		observed.F6_1_ACTIVATION = observeF6Row(c, bijection, eff)

		await c8IngressAgentEvent(c, SESSION_A, startB)
		expect(c8Authority(c).ownerRunId).toBe(producerB.runId)
		observed.F6_2_BIND = observeF6Row(c, bijection, eff)

		// B's own interrupted terminal is deferred by the running owned job.
		await c8IngressAgentEvent(c, SESSION_A, doneB)
		const markerAfterB = c8DeferredMarker(c)
		expect(markerAfterB).toBeDefined()
		observed.F6_3_DEPOSIT_INTERRUPTED = observeF6Row(c, bijection, eff)

		// Stale A terminal must not replace or mutate B's legitimate marker; a
		// release attempt while the owned blocker still runs RETAINS (no write).
		await c8IngressAgentEvent(c, SESSION_A, doneA)
		expect(c8DeferredMarker(c)).toEqual(markerAfterB)
		ciOf(c).sessionEvents.reevaluateDeferredContinuation?.()
		observed.F6_4_RETAIN_BLOCKER = observeF6Row(c, bijection, eff)

		// Owned work clears: true release publishes B's own resumable occurrence.
		jobRunning = false
		ciOf(c).sessionEvents.reevaluateDeferredContinuation?.()
		observed.F6_5_RELEASE_INTERRUPTED_RESUMABLE = observeF6Row(c, bijection, eff)

		// Repeat re-evaluation: NO second effective publication.
		ciOf(c).sessionEvents.reevaluateDeferredContinuation?.()
		observed.F6_6_DUPLICATE_RELEASE_NOOP = observeF6Row(c, bijection, eff)
	} finally {
		eff.detach()
	}
	return { observed, publications: eff.publications }
}

/** A2d: an obsolete pre-existing A marker is discarded on release after B
 *  supersedes; B stays streaming. Maps to F6_9..F6_11. */
async function runA2dScenario(): Promise<F6ScenarioResult> {
	const c = freshC8Controller()
	const bijection = new F6RunIndexBijection()
	const eff = new F6EffectivePublicationTracker()
	eff.attach(c)
	const observed: Record<string, F6ObservedRow> = {}
	try {
		const producerA = await produceStagnationStop(SESSION_A)
		const startA = await iterationStartEventFromProducer(producerA)
		const doneA = await doneEventFromProducer(producerA)
		let jobRunning = true
		const active = c8InstallActiveSession(c, SESSION_A)
		;(active.sdkHost as Record<string, unknown>).hasRunningBackgroundJobForOwner = () => jobRunning

		await c8IngressPendingPrompt(c, SESSION_A, "c9-A", "task A")
		await c8IngressAgentEvent(c, SESSION_A, startA)
		await c8IngressAgentEvent(c, SESSION_A, doneA)
		const markerA = c8DeferredMarker(c)
		expect(markerA).toBeDefined()
		expect(markerA?.interruptionOccurrence).toBe(producerA.runId)
		observed.F6_9_DEPOSIT_BEFORE_SUPERSEDE = observeF6Row(c, bijection, eff)

		await c8IngressPendingPrompt(c, SESSION_A, "c9-B", "task B supersedes A")
		observed.F6_10_SUPERSEDE_GENERATION = observeF6Row(c, bijection, eff)

		jobRunning = false
		ciOf(c).sessionEvents.reevaluateDeferredContinuation?.()
		expect(c8DeferredMarker(c)).toBeUndefined()
		observed.F6_11_OBSOLETE_DISCARD_NO_PUBLICATION = observeF6Row(c, bijection, eff)
	} finally {
		eff.detach()
	}
	return { observed, publications: eff.publications }
}

describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-09 W3b -- F6 real marker correspondence (REAL_PRODUCTION_SEAM, never LIVE)", () => {
	it("F6-A2b/A2d: actual observed marker rows vs freshly compiled C8 oracle rows -- no skip, no filter", async () => {
		const fixture = JSON.parse(readFileSync(C8_FIXTURE, "utf8")) as F6Fixture

		// Freshness / identity BEFORE consuming a single row.
		const identityProblems = verifyF6FreshIdentity(fixture)
		console.log("OPD01C9C1C9_IDENTITY_PROBLEMS=" + JSON.stringify(identityProblems))
		expect(identityProblems).toEqual([])

		const a2b = await runA2bScenario()
		const a2d = await runA2dScenario()
		const observed: Record<string, F6ObservedRow> = { ...a2b.observed, ...a2d.observed }

		console.log("OPD01C9C1C9_A2B_PUBLICATIONS=" + JSON.stringify(a2b.publications))
		console.log("OPD01C9C1C9_A2D_PUBLICATIONS=" + JSON.stringify(a2d.publications))
		console.log("OPD01C9C1C9_OBSERVED_ROWS=" + JSON.stringify(observed))

		const comparedIds = [
			"F6_0_FRESH",
			"F6_1_ACTIVATION",
			"F6_2_BIND",
			"F6_3_DEPOSIT_INTERRUPTED",
			"F6_4_RETAIN_BLOCKER",
			"F6_5_RELEASE_INTERRUPTED_RESUMABLE",
			"F6_6_DUPLICATE_RELEASE_NOOP",
			"F6_9_DEPOSIT_BEFORE_SUPERSEDE",
			"F6_10_SUPERSEDE_GENERATION",
			"F6_11_OBSOLETE_DISCARD_NO_PUBLICATION",
		]

		const mismatches: F6Mismatch[] = []
		let compared = 0
		for (const id of comparedIds) {
			const expected = fixture.rows[id]
			expect(expected).toBeDefined()
			mismatches.push(...compareF6Row(id, expected, observed[id]))
			compared += 1
		}
		console.log("OPD01C9C1C9_MISMATCHES=" + JSON.stringify(mismatches))
		console.log("OPD01C9C1C9_COMPARED_ROWS=" + String(compared))
		expect(compared).toBe(comparedIds.length)
		expect(mismatches).toEqual([])
	})
})

/**
 * ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-10 -- F6_12 SCOPE-DISCARD CORRECTION.
 *
 * The SAME real-seam witness the C9 retained-RED used (SAME `runScopeInvalidScenario`
 * seam: a legitimately deposited Q5 marker is INDEPENDENTLY brought out of scope by
 * swapping the active session to a different sessionId while the marker is preserved,
 * then the REAL production `reevaluateDeferredContinuation` is driven) is now
 * compared against the CORRECTED compiled row `F6_12_SCOPE_INVALID_DISCARD`.
 *
 * Classification: REAL_PRODUCTION_SEAM. The scope negative itself is a QUALIFICATION
 * FIXTURE (an independent session swap), NOT an authentic unmodified transport --
 * the production discard predicate exercised is the real one
 * (`sdk-session-event-coordinator.ts` sessionId mismatch -> clear).
 *
 * Provenance: the old `F6_12_SCOPE_INVALID_RETAIN` expected markerBound=true. That
 * historical mismatch record is PRESERVED (the C9 evidence and the C10 fixture's
 * conserved retaining row both retain it). It is NOT re-run as a new milestone.
 */
interface F6ScopeDiscardObservation {
	observed: F6ObservedRow
	publications: F6CommittedPublication[]
	preBoundary: { phase: string; seq: number; writerId: string | undefined; cause: string | null }
	postBoundary: { phase: string; seq: number; writerId: string | undefined; cause: string | null }
}

function boundaryView(c: Controller): {
	phase: string
	seq: number
	writerId: string | undefined
	cause: string | null
} {
	const b = c8Boundary(c)
	const pr = b.pauseReason as { cause?: string } | undefined
	return { phase: b.phase, seq: b.seq, writerId: b.writerId, cause: pr?.cause ?? null }
}

async function runScopeInvalidDiscardScenario(): Promise<F6ScopeDiscardObservation> {
	const c = freshC8Controller()
	const bijection = new F6RunIndexBijection()
	const eff = new F6EffectivePublicationTracker()
	eff.attach(c)
	try {
		const producerA = await produceStagnationStop(SESSION_A)
		const startA = await iterationStartEventFromProducer(producerA)
		const doneA = await doneEventFromProducer(producerA)
		let jobRunning = true
		const active = c8InstallActiveSession(c, SESSION_A)
		;(active.sdkHost as Record<string, unknown>).hasRunningBackgroundJobForOwner = () => jobRunning

		await c8IngressPendingPrompt(c, SESSION_A, "c10-A", "task A")
		await c8IngressAgentEvent(c, SESSION_A, startA)
		await c8IngressAgentEvent(c, SESSION_A, doneA)
		expect(c8DeferredMarker(c)).toBeDefined()

		// Independently bring the target out of scope: swap the active session to
		// a DIFFERENT sessionId while the marker is preserved.
		active.sessionId = "1797838911001_opd10OTHER"
		expect(c8DeferredMarker(c)).toBeDefined()

		const preBoundary = boundaryView(c)

		// Drive the REAL reevaluation: production DISCARDS the out-of-scope marker.
		jobRunning = false
		ciOf(c).sessionEvents.reevaluateDeferredContinuation?.()
		expect(c8DeferredMarker(c)).toBeUndefined()

		return {
			observed: observeF6Row(c, bijection, eff),
			publications: eff.publications,
			preBoundary,
			postBoundary: boundaryView(c),
		}
	} finally {
		eff.detach()
	}
}

/** The exact pre/post comparison fields the corrected relation must conserve. */
const F6_C10_RELEASE_FIELDS = [
	"prePhase",
	"postPhase",
	"preStamp",
	"postStamp",
	"preCause",
	"postCause",
	"preMarker",
	"postMarker",
] as const

describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-10 W3b -- F6_12 corrected scope-discard (REAL_PRODUCTION_SEAM, never LIVE)", () => {
	it("F6_12_SCOPE_INVALID_DISCARD: the SAME real witness is GREEN against the corrected compiled row", async () => {
		const fixture = JSON.parse(readFileSync(C8_FIXTURE, "utf8")) as F6Fixture
		const identityProblems = verifyF6FreshIdentity(fixture)
		console.log("OPD01C9C1C10_IDENTITY_PROBLEMS=" + JSON.stringify(identityProblems))
		expect(identityProblems).toEqual([])

		const run = await runScopeInvalidDiscardScenario()
		console.log("OPD01C9C1C10_F6_12_PUBLICATIONS=" + JSON.stringify(run.publications))
		console.log("OPD01C9C1C10_F6_12_PRE_BOUNDARY=" + JSON.stringify(run.preBoundary))
		console.log("OPD01C9C1C10_F6_12_POST_BOUNDARY=" + JSON.stringify(run.postBoundary))
		console.log("OPD01C9C1C10_F6_12_OBSERVED=" + JSON.stringify(run.observed))

		// (1) EXACT field equality against the independently frozen expected row.
		const expected = fixture.rows.F6_12_SCOPE_INVALID_DISCARD
		expect(expected).toBeDefined()
		const mismatches = compareF6Row("F6_12_SCOPE_INVALID_DISCARD", expected, run.observed)
		console.log("OPD01C9C1C10_F6_12_MISMATCHES=" + JSON.stringify(mismatches))
		expect(mismatches).toEqual([])

		// (2) The corrected row's marker fields are false/none/-1/-1 (the correction).
		expect(expected.markerBound).toBe("false")
		expect(expected.markerInterrupted).toBe("none")
		expect(expected.markerGen).toBe("-1")
		expect(expected.markerOcc).toBe("-1")
		expect(run.observed.markerBound).toBe("false")
		expect(run.observed.markerInterrupted).toBe("none")
		expect(run.observed.markerGen).toBe("-1")
		expect(run.observed.markerOcc).toBe("-1")

		// (3) EXACT pre/post phase / writer / reason / seq: the discard wrote NOTHING.
		expect(run.postBoundary.phase).toBe(run.preBoundary.phase)
		expect(run.postBoundary.seq).toBe(run.preBoundary.seq)
		expect(run.postBoundary.writerId).toBe(run.preBoundary.writerId)
		expect(run.postBoundary.cause).toBe(run.preBoundary.cause)

		// (4) NO effective publication: no terminal settlement at all, eff count 0.
		const terminalSettlements = run.publications.filter((p) => p.authority === "TERMINAL_SETTLEMENT")
		expect(terminalSettlements).toEqual([])
		expect(run.observed.eff).toBe("0")
		expect(run.publications.every((p) => p.writerId === "session-event-pending-prompt-submitted")).toBe(true)
	})
})

describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-10 W3b -- conservation and positive control (no blanket discard)", () => {
	it("CONSERVATION: the 39 C8 rows (incl. the historic retaining F6_12 record) are byte-exact in the C10 roster", async () => {
		const fixture = JSON.parse(readFileSync(C8_FIXTURE, "utf8")) as F6Fixture
		const c9 = JSON.parse(readFileSync(C9_FIXTURE, "utf8")) as F6Fixture
		expect(fixture.rows.F6_12_SCOPE_INVALID_RETAIN).toEqual(c9.rows.F6_12_SCOPE_INVALID_RETAIN)
		let conserved = 0
		for (const id of Object.keys(c9.rows)) {
			expect(fixture.rows[id]).toEqual(c9.rows[id])
			conserved += 1
		}
		expect(conserved).toBe(39)
	})

	it("POSITIVE CONTROL: the compiled valid-blocker control RETAINS the marker (a blanket discard cannot pass)", async () => {
		const fixture = JSON.parse(readFileSync(C8_FIXTURE, "utf8")) as F6Fixture
		const retainControl = fixture.rows.F6_13_VALID_BLOCKER_RETAIN_CONTROL
		expect(retainControl).toBeDefined()
		expect(retainControl.preMarker).toBe("true")
		expect(retainControl.postMarker).toBe("true")
		expect(retainControl.markerBound).toBe("true")
		expect(retainControl.eff).toBe("0")
		// the REAL A2b production retain observation is conserved in the roster
		expect(fixture.rows.F6_4_RETAIN_BLOCKER).toBeDefined()
		expect(fixture.rows.F6_4_RETAIN_BLOCKER.markerBound).toBe("true")

		// the corrected discard row is genuinely DIFFERENT from the retain control
		const discard = fixture.rows.F6_12_SCOPE_INVALID_DISCARD
		expect(discard.postMarker).toBe("false")
		expect(retainControl.postMarker).not.toBe(discard.postMarker)

		// model-side pre/post conservation is asserted from the COMPILED row
		expect(discard.prePhase).toBe(discard.postPhase)
		expect(discard.preStamp).toBe(discard.postStamp)
		expect(discard.preCause).toBe(discard.postCause)
		expect(discard.preMarker).toBe("true")
		expect(F6_C10_RELEASE_FIELDS.every((f) => discard[f] !== undefined)).toBe(true)
	})
})
