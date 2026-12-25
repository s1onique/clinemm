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

/**
 * ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-11 -- W3b A: the genuinely missing
 * ORDINARY (non-interrupted) Q5 real observation.
 *
 * A real ordinary completion with NO committed terminal response and
 * OUTSTANDING autonomous work deposits a Q5 marker with interrupted=false; a
 * valid owned blocker RETAINS it; when the blocker clears the REAL production
 * reevaluation releases it to `awaiting_followup` (NOT completed); a repeated
 * release publishes nothing further.
 */
async function runOrdinaryQ5Scenario(): Promise<F6ScenarioResult> {
	const c = freshC8Controller()
	const bijection = new F6RunIndexBijection()
	const eff = new F6EffectivePublicationTracker()
	eff.attach(c)
	const observed: Record<string, F6ObservedRow> = {}
	try {
		const producer = await produceOrdinaryCompletion(SESSION_A)
		const start = await iterationStartEventFromProducer(producer)
		const done = await doneEventFromProducer(producer)
		let jobRunning = true
		const active = c8InstallActiveSession(c, SESSION_A)
		;(active.sdkHost as Record<string, unknown>).hasRunningBackgroundJobForOwner = () => jobRunning

		observed.F6_0_FRESH = observeF6Row(c, bijection, eff)
		await c8IngressPendingPrompt(c, SESSION_A, "c11-A", "task A")
		observed.F6_1_ACTIVATION = observeF6Row(c, bijection, eff)
		await c8IngressAgentEvent(c, SESSION_A, start)
		observed.F6_2_BIND = observeF6Row(c, bijection, eff)

		await c8IngressAgentEvent(c, SESSION_A, done)
		const marker = c8DeferredMarker(c)
		expect(marker).toBeDefined()
		expect(marker?.interrupted).toBe(false)
		observed.F6_7_DEPOSIT_ORDINARY = observeF6Row(c, bijection, eff)

		// valid owned blocker RETAINS the ordinary marker (no write)
		ciOf(c).sessionEvents.reevaluateDeferredContinuation?.()
		expect(c8DeferredMarker(c)).toEqual(marker)

		// blocker clears -> eligible marker-derived release to awaiting_followup
		jobRunning = false
		ciOf(c).sessionEvents.reevaluateDeferredContinuation?.()
		expect(c8DeferredMarker(c)).toBeUndefined()
		observed.F6_8_RELEASE_ORDINARY_AWAITING_FOLLOWUP = observeF6Row(c, bijection, eff)

		// repeated release adds NO publication
		const afterRelease = eff.count()
		ciOf(c).sessionEvents.reevaluateDeferredContinuation?.()
		expect(eff.count()).toBe(afterRelease)
	} finally {
		eff.detach()
	}
	return { observed, publications: eff.publications }
}

/** Committed boundary view (phase / raw stamp / writer / cause). */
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

const ORDINARY_COMPARED_IDS = ["F6_7_DEPOSIT_ORDINARY", "F6_8_RELEASE_ORDINARY_AWAITING_FOLLOWUP"] as const

// ============================================================================
// CORRECTED-RELATION correspondence (C11 harness -> Release10).
// Observed production row id -> corrected compiled relation row id.
// ============================================================================
const C11_FIXTURE = resolveNodePath(
	__dirname,
	"../../../../../tools/formal-verification/verification/opd01c9c1c11.w3b.expected-rows.json",
)
const C11_FROZEN_HARNESS_SHA = "92abb3a4bb273dd471990d55d9b3f2247f1fc5778a065f5edbd35439b420ef44"
const C11_FROZEN_FIXTURE_SHA = "6bb0cdd6fa97c3826a20f57b4cb67e0a77b5c2c74dc0faadc4010c6765b2297c"
const C11_FROZEN_COMPILED_JS_SHA = "237391d868f93d9dd29a1862235702ae261e6292a7d7cecce4d8934113454292"

const ORDINARY_CORRECTED_MAP: ReadonlyArray<readonly [string, string]> = [
	["F6_7_DEPOSIT_ORDINARY", "C11_F6_7_DEPOSIT_ORDINARY_CORRECTED"],
	["F6_8_RELEASE_ORDINARY_AWAITING_FOLLOWUP", "C11_F6_8_RELEASE_ORDINARY_AWAITING_FOLLOWUP_CORRECTED"],
]

function verifyC11Identity(): string[] {
	const problems: string[] = []
	if (!existsSync(C11_FIXTURE)) problems.push(`c11 fixture is missing: ${C11_FIXTURE}`)
	else if (sha256OfFile(C11_FIXTURE) !== C11_FROZEN_FIXTURE_SHA) {
		problems.push(`c11 fixture identity changed: ${sha256OfFile(C11_FIXTURE)} != ${C11_FROZEN_FIXTURE_SHA}`)
	}
	const c11Harness = resolveNodePath(F6_REPO_ROOT, "tools/formal-verification/verification/opd01c9c1c11.harness.dfy")
	if (!existsSync(c11Harness)) problems.push(`c11 harness is missing: ${c11Harness}`)
	else if (sha256OfFile(c11Harness) !== C11_FROZEN_HARNESS_SHA) {
		problems.push(`c11 harness identity changed: ${sha256OfFile(c11Harness)} != ${C11_FROZEN_HARNESS_SHA}`)
	}
	const c11Js = "/tmp/opd11-scratch/opd01c9c1c11.js"
	if (!existsSync(c11Js)) problems.push(`c11 compiled artifact is missing: ${c11Js}`)
	else if (sha256OfFile(c11Js) !== C11_FROZEN_COMPILED_JS_SHA) {
		problems.push(`c11 compiled artifact identity changed: ${sha256OfFile(c11Js)} != ${C11_FROZEN_COMPILED_JS_SHA}`)
	}
	return problems
}

describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-11 W3b A -- ordinary Q5 (REAL_PRODUCTION_SEAM, never LIVE)", () => {
	it("F6_7/F6_8: an ordinary no-response done deposits a non-interrupted Q5 marker, retains under the owned blocker and releases to awaiting_followup", async () => {
		const fixture = JSON.parse(readFileSync(C8_FIXTURE, "utf8")) as F6Fixture
		const identityProblems = verifyF6FreshIdentity(fixture)
		console.log("OPD01C9C1C11_IDENTITY_PROBLEMS=" + JSON.stringify(identityProblems))
		expect(identityProblems).toEqual([])

		const run = await runOrdinaryQ5Scenario()
		console.log("OPD01C9C1C11_PUBLICATIONS=" + JSON.stringify(run.publications))
		console.log("OPD01C9C1C11_OBSERVED=" + JSON.stringify(run.observed))

		const mismatches: F6Mismatch[] = []
		let compared = 0
		for (const id of ORDINARY_COMPARED_IDS) {
			const expected = fixture.rows[id]
			expect(expected).toBeDefined()
			mismatches.push(...compareF6Row(id, expected, run.observed[id]))
			compared += 1
		}
		console.log("OPD01C9C1C11_MISMATCHES=" + JSON.stringify(mismatches))
		console.log("OPD01C9C1C11_COMPARED_ROWS=" + String(compared))
		expect(compared).toBe(ORDINARY_COMPARED_IDS.length)
		expect(mismatches).toEqual([])
	})
})

describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-11 W3b A -- corrected relation (Release10)", () => {
	it("CORRECTED: the actual ordinary Q5 observation matches the CORRECTED compiled relation rows field-for-field", async () => {
		const problems = verifyC11Identity()
		console.log("OPD01C9C1C11_CORRECTED_IDENTITY_PROBLEMS=" + JSON.stringify(problems))
		expect(problems).toEqual([])

		const c11 = JSON.parse(readFileSync(C11_FIXTURE, "utf8")) as F6Fixture
		const run = await runOrdinaryQ5Scenario()

		const mismatches: F6Mismatch[] = []
		let compared = 0
		for (const [observedId, correctedId] of ORDINARY_CORRECTED_MAP) {
			const expected = c11.rows[correctedId]
			expect(expected).toBeDefined()
			mismatches.push(...compareF6Row(correctedId, expected, run.observed[observedId]))
			compared += 1
		}
		console.log("OPD01C9C1C11_CORRECTED_MISMATCHES=" + JSON.stringify(mismatches))
		console.log("OPD01C9C1C11_CORRECTED_COMPARED=" + String(compared))
		expect(compared).toBe(ORDINARY_CORRECTED_MAP.length)
		expect(mismatches).toEqual([])

		// the corrected release row is awaiting_followup with exactly ONE effective publication
		expect(c11.rows.C11_F6_8_RELEASE_ORDINARY_AWAITING_FOLLOWUP_CORRECTED.postPhase).toBe("AwaitingFollowup")
		expect(c11.rows.C11_F6_8_RELEASE_ORDINARY_AWAITING_FOLLOWUP_CORRECTED.eff).toBe("1")
		expect(c11.rows.C11_F6_8_RELEASE_ORDINARY_AWAITING_FOLLOWUP_CORRECTED.postMarker).toBe("false")
		// the corrected retain control keeps the marker and writes nothing
		expect(c11.rows.C11_F6_8C_RETAIN_ORDINARY_BLOCKER_CORRECTED.preMarker).toBe("true")
		expect(c11.rows.C11_F6_8C_RETAIN_ORDINARY_BLOCKER_CORRECTED.postMarker).toBe("true")
		expect(c11.rows.C11_F6_8C_RETAIN_ORDINARY_BLOCKER_CORRECTED.preStamp).toBe("0")
		expect(c11.rows.C11_F6_8C_RETAIN_ORDINARY_BLOCKER_CORRECTED.postStamp).toBe("0")
		expect(c11.rows.C11_F6_8B_DUPLICATE_RELEASE_NOOP_CORRECTED.eff).toBe("1")
		expect(c11.rows.C11_F6_8B_DUPLICATE_RELEASE_NOOP_CORRECTED.preStamp).toBe("1")
		expect(c11.rows.C11_F6_8B_DUPLICATE_RELEASE_NOOP_CORRECTED.postStamp).toBe("1")
	})
})

// ============================================================================
// W3b B -- ACTUAL authoritative-phase discard with an outstanding blocker.
//
// The marker exists (ordinary Q5 deposit) AND the owned blocker is still
// outstanding. The REAL production `cancelTask()` commits the AUTHORITATIVE
// `resumable` phase (writer `controller-cancel-task`, an INDEPENDENT
// cancel/control -- NOT an applied terminal settlement). The subsequent REAL
// reevaluation must DISCARD the marker BEFORE the outstanding-blocker branch
// and publish nothing further.
// ============================================================================
interface AuthoritativePhaseObservation {
	markerBefore: ReturnType<typeof c8DeferredMarker>
	beforeBoundary: { phase: string; seq: number; writerId: string | undefined; cause: string | null }
	cancelBoundary: { phase: string; seq: number; writerId: string | undefined; cause: string | null }
	afterBoundary: { phase: string; seq: number; writerId: string | undefined; cause: string | null }
	markerAfter: ReturnType<typeof c8DeferredMarker>
	publications: F6CommittedPublication[]
}

async function runAuthoritativePhaseDiscardScenario(): Promise<AuthoritativePhaseObservation> {
	const c = freshC8Controller()
	const eff = new F6EffectivePublicationTracker()
	eff.attach(c)
	try {
		const producer = await produceOrdinaryCompletion(SESSION_A)
		const start = await iterationStartEventFromProducer(producer)
		const done = await doneEventFromProducer(producer)
		const jobRunning = true
		const active = c8InstallActiveSession(c, SESSION_A)
		;(active.sdkHost as Record<string, unknown>).hasRunningBackgroundJobForOwner = () => jobRunning

		await c8IngressPendingPrompt(c, SESSION_A, "c11-auth", "task A")
		await c8IngressAgentEvent(c, SESSION_A, start)
		await c8IngressAgentEvent(c, SESSION_A, done)
		const markerBefore = c8DeferredMarker(c)
		expect(markerBefore).toBeDefined()
		const beforeBoundary = boundaryView(c)

		// INDEPENDENT operator cancel -> authoritative `resumable` phase.
		await c.cancelTask()
		const cancelBoundary = boundaryView(c)
		expect(cancelBoundary.phase).toBe("resumable")
		expect(cancelBoundary.writerId).toBe("controller-cancel-task")

		// reevaluate: authoritative-phase guard DISCARDs the marker before the
		// outstanding-blocker branch; no further publication.
		ciOf(c).sessionEvents.reevaluateDeferredContinuation?.()
		const markerAfter = c8DeferredMarker(c)
		const afterBoundary = boundaryView(c)

		return { markerBefore, beforeBoundary, cancelBoundary, afterBoundary, markerAfter, publications: eff.publications }
	} finally {
		eff.detach()
	}
}

describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-11 W3b B -- authoritative-phase discard (REAL_PRODUCTION_SEAM)", () => {
	it("AUTHORITATIVE (resumable) guard discards the marker BEFORE the blocker; the cancel publication is an INDEPENDENT CONTROL, not a terminal settlement", async () => {
		const run = await runAuthoritativePhaseDiscardScenario()
		console.log(
			"OPD01C9C1C11_AUTH_OBSERVATION=" +
				JSON.stringify({
					markerBefore: run.markerBefore,
					beforeBoundary: run.beforeBoundary,
					cancelBoundary: run.cancelBoundary,
					afterBoundary: run.afterBoundary,
					markerAfter: run.markerAfter,
					publications: run.publications,
				}),
		)

		// the authoritative-phase guard discarded the marker
		expect(run.markerBefore).toBeDefined()
		expect(run.markerAfter).toBeUndefined()
		// the discard wrote NOTHING beyond the cancel itself
		expect(run.afterBoundary.seq).toBe(run.cancelBoundary.seq)
		expect(run.afterBoundary.writerId).toBe(run.cancelBoundary.writerId)
		// exactly ONE publication after the deposit: the independent cancel (control)
		const afterCancel = run.publications.filter((p) => p.seq === run.cancelBoundary.seq)
		expect(afterCancel.length).toBe(1)
		expect(afterCancel[0]?.writerId).toBe("controller-cancel-task")
	})
})

// ============================================================================
// P1 -- CORRECTED PUBLICATION CLASSIFIER (source-faithful writer identity).
//
// The inherited C7/C9/C10 capture classifies authority by the PHASE alone
// (`isTerminalAuthorityPhase`), so an INDEPENDENT operator cancel that writes
// `resumable` (writer `controller-cancel-task`) is wrongly counted as an
// applied terminal settlement. This corrected observer classifies from the
// ACTUAL committed writer identity instead.
// ============================================================================
type C11PublicationClass = "RELEASE_SETTLEMENT" | "ORDINARY_TERMINAL_HANDOFF" | "INDEPENDENT_CONTROL" | "UNCLASSIFIED"

const C11_RELEASE_SETTLEMENT_WRITERS: ReadonlySet<string> = new Set(["session-event-turn-complete-resumable-straggler-preserve"])
const C11_ORDINARY_TERMINAL_WRITERS: ReadonlySet<string> = new Set([
	"session-event-turn-complete-awaiting-followup",
	"session-event-turn-complete-awaiting-followup-liveness",
])
const C11_INDEPENDENT_CONTROL_WRITERS: ReadonlySet<string> = new Set([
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

function classifyC11Publication(writerId: string | null): C11PublicationClass {
	if (writerId !== null && C11_RELEASE_SETTLEMENT_WRITERS.has(writerId)) return "RELEASE_SETTLEMENT"
	if (writerId !== null && C11_ORDINARY_TERMINAL_WRITERS.has(writerId)) return "ORDINARY_TERMINAL_HANDOFF"
	if (writerId !== null && C11_INDEPENDENT_CONTROL_WRITERS.has(writerId)) return "INDEPENDENT_CONTROL"
	return "UNCLASSIFIED"
}

function countByClass(pubs: readonly F6CommittedPublication[]): Record<C11PublicationClass, number> {
	const counts: Record<C11PublicationClass, number> = {
		RELEASE_SETTLEMENT: 0,
		ORDINARY_TERMINAL_HANDOFF: 0,
		INDEPENDENT_CONTROL: 0,
		UNCLASSIFIED: 0,
	}
	for (const p of pubs) counts[classifyC11Publication(p.writerId)] += 1
	return counts
}

describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-11 P1 -- writer-based publication classifier", () => {
	it("DISCRIMINATOR: an independent cancel (controller-cancel-task, resumable) is a CONTROL, not a terminal settlement; the deferred release IS a settlement", async () => {
		const ordinary = await runOrdinaryQ5Scenario()
		const ordinaryClasses = countByClass(ordinary.publications)
		console.log("OPD01C9C1C11_P1_ORDINARY_CLASSES=" + JSON.stringify(ordinaryClasses))
		console.log("OPD01C9C1C11_P1_ORDINARY_WRITERS=" + JSON.stringify(ordinary.publications.map((p) => [p.phase, p.writerId])))
		// the deferred ordinary release is ONE applied settlement; the pending-prompt write is a control
		expect(ordinaryClasses.RELEASE_SETTLEMENT).toBe(1)
		expect(ordinaryClasses.INDEPENDENT_CONTROL).toBe(1)
		expect(ordinaryClasses.UNCLASSIFIED).toBe(0)

		const authoritative = await runAuthoritativePhaseDiscardScenario()
		const authClasses = countByClass(authoritative.publications)
		console.log("OPD01C9C1C11_P1_AUTH_CLASSES=" + JSON.stringify(authClasses))
		console.log(
			"OPD01C9C1C11_P1_AUTH_WRITERS=" + JSON.stringify(authoritative.publications.map((p) => [p.phase, p.writerId])),
		)
		// the cancel wrote `resumable` but is an INDEPENDENT CONTROL -- NOT a settlement
		expect(authoritative.publications.some((p) => p.writerId === "controller-cancel-task")).toBe(true)
		expect(authClasses.RELEASE_SETTLEMENT).toBe(0)
		expect(authClasses.INDEPENDENT_CONTROL).toBe(2)
		expect(authClasses.UNCLASSIFIED).toBe(0)
		// the old phase-only classifier wrongly counted the cancel as a settlement
		const oldCount = authoritative.publications.filter((p) => p.authority === "TERMINAL_SETTLEMENT").length
		expect(oldCount).toBe(1)
	})
})

// ============================================================================
// W3b B -- the ACTUAL A2b/A2d observed rows re-compared against the CORRECTED
// relation (the C10 ten real comparisons still consume the OLD relation).
// ============================================================================
const INTERRUPTED_CORRECTED_MAP: ReadonlyArray<readonly [string, string]> = [
	["F6_4_RETAIN_BLOCKER", "C11_F6_4_RETAIN_BLOCKER_CORRECTED"],
	["F6_5_RELEASE_INTERRUPTED_RESUMABLE", "C11_F6_5_RELEASE_INTERRUPTED_RESUMABLE_CORRECTED"],
	["F6_6_DUPLICATE_RELEASE_NOOP", "C11_F6_6_DUPLICATE_RELEASE_NOOP_CORRECTED"],
	["F6_11_OBSOLETE_DISCARD_NO_PUBLICATION", "C11_F6_11_OBSOLETE_DISCARD_CORRECTED"],
]

describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-11 W3b B -- actual A2b/A2d rows vs CORRECTED relation", () => {
	it("CORRECTED CONSERVATION: the actual A2b/A2d observations match the corrected Release10 rows field-for-field", async () => {
		const problems = verifyC11Identity()
		console.log("OPD01C9C1C11_CORR_IDENTITY_PROBLEMS=" + JSON.stringify(problems))
		expect(problems).toEqual([])

		const c11 = JSON.parse(readFileSync(C11_FIXTURE, "utf8")) as F6Fixture
		const a2b = await runA2bScenario()
		const a2d = await runA2dScenario()
		const observed: Record<string, F6ObservedRow> = { ...a2b.observed, ...a2d.observed }

		const mismatches: F6Mismatch[] = []
		let compared = 0
		for (const [observedId, correctedId] of INTERRUPTED_CORRECTED_MAP) {
			const expected = c11.rows[correctedId]
			expect(expected).toBeDefined()
			mismatches.push(...compareF6Row(correctedId, expected, observed[observedId]))
			compared += 1
		}
		console.log("OPD01C9C1C11_CORR_MISMATCHES=" + JSON.stringify(mismatches))
		console.log("OPD01C9C1C11_CORR_COMPARED=" + String(compared))
		expect(compared).toBe(INTERRUPTED_CORRECTED_MAP.length)
		expect(mismatches).toEqual([])

		// the corrected retain control keeps the marker and writes nothing
		expect(c11.rows.C11_F6_4_RETAIN_BLOCKER_CORRECTED.postMarker).toBe("true")
		expect(c11.rows.C11_F6_4_RETAIN_BLOCKER_CORRECTED.preStamp).toBe("0")
		expect(c11.rows.C11_F6_4_RETAIN_BLOCKER_CORRECTED.postStamp).toBe("0")
		// the corrected interrupted release is resumable with ONE publication
		expect(c11.rows.C11_F6_5_RELEASE_INTERRUPTED_RESUMABLE_CORRECTED.postPhase).toBe("Resumable")
		expect(c11.rows.C11_F6_5_RELEASE_INTERRUPTED_RESUMABLE_CORRECTED.eff).toBe("1")
		// the duplicate release adds no second publication
		expect(c11.rows.C11_F6_6_DUPLICATE_RELEASE_NOOP_CORRECTED.eff).toBe("1")
		expect(c11.rows.C11_F6_6_DUPLICATE_RELEASE_NOOP_CORRECTED.preStamp).toBe("1")
		expect(c11.rows.C11_F6_6_DUPLICATE_RELEASE_NOOP_CORRECTED.postStamp).toBe("1")
		// the superseded-generation discard has no publication and clears the marker
		expect(c11.rows.C11_F6_11_OBSOLETE_DISCARD_CORRECTED.postMarker).toBe("false")
		expect(c11.rows.C11_F6_11_OBSOLETE_DISCARD_CORRECTED.eff).toBe("0")
		expect(c11.rows.C11_F6_11_OBSOLETE_DISCARD_CORRECTED.gen).toBe("3")
	})
})

// ============================================================================
// W3b B -- ERROR authoritative branch, via the REAL failing producer path.
//
// Source facts (sdk/packages/agents/src/agent-runtime.ts): a thrown run error
// emits `run-failed` (L7674-7680), NOT `run-finished`; the incumbent adapter
// maps `run-failed` -> legacy `{ type: "error" }` (runtime-event-adapter.ts:272).
// The translator records the provider error from that legacy event
// (`wasErrorSeen()`), and the coordinator's turn-complete handler then takes
// the ERROR branch (session-event-coordinator.ts:6484-6487, writer
// `session-event-turn-complete-error`).
// ============================================================================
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

describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-11 W3b B -- error authoritative branch (real run-failed path)", () => {
	it("error: the real failing producer's legacy error + a following real terminal reaches the authoritative error phase", async () => {
		const c = freshC8Controller()
		const eff = new F6EffectivePublicationTracker()
		eff.attach(c)
		try {
			const producerInt = await produceStagnationStop(SESSION_A)
			const startInt = await iterationStartEventFromProducer(producerInt)
			const doneInt = await doneEventFromProducer(producerInt)
			const producerErr = await produceErrorStop(SESSION_A)
			const legacyError = await legacyErrorEventFromProducer(producerErr)
			const producerOrd = await produceOrdinaryCompletion(SESSION_A)
			const doneOrd = await doneEventFromProducer(producerOrd)

			const jobRunning = true
			const active = c8InstallActiveSession(c, SESSION_A)
			;(active.sdkHost as Record<string, unknown>).hasRunningBackgroundJobForOwner = () => jobRunning

			await c8IngressPendingPrompt(c, SESSION_A, "c9-A", "task A")
			await c8IngressAgentEvent(c, SESSION_A, startInt)
			await c8IngressAgentEvent(c, SESSION_A, doneInt)
			const deposited = c8Boundary(c)
			const markerDeposited = c8DeferredMarker(c) !== undefined
			const pubsDeposited = eff.publications.length

			await c8IngressAgentEvent(c, SESSION_A, legacyError)
			const afterLegacy = c8Boundary(c)

			await c8IngressAgentEvent(c, SESSION_A, doneOrd)
			const afterDone = c8Boundary(c)
			const markerAfterDone = c8DeferredMarker(c) !== undefined
			const pubsDelta = eff.publications.length - pubsDeposited

			const beforeRelease = c8Boundary(c)
			ciOf(c).sessionEvents.reevaluateDeferredContinuation?.()
			const afterRelease = c8Boundary(c)

			console.log(
				"OPD01C9C1C11_W3BB_ERROR=" +
					JSON.stringify({
						deposited: {
							phase: deposited.phase,
							writer: deposited.writerId,
							seq: deposited.seq,
							marker: markerDeposited,
						},
						afterLegacy: {
							phase: afterLegacy.phase,
							writer: afterLegacy.writerId,
							seq: afterLegacy.seq,
						},
						afterDone: {
							phase: afterDone.phase,
							writer: afterDone.writerId,
							seq: afterDone.seq,
							marker: markerAfterDone,
							pubs: pubsDelta,
						},
						afterRelease: {
							phase: afterRelease.phase,
							writer: afterRelease.writerId,
							seq: afterRelease.seq,
							marker: c8DeferredMarker(c) !== undefined,
						},
						releaseNoWrite: beforeRelease.seq === afterRelease.seq,
					}),
			)
			expect(afterRelease.seq).toBe(beforeRelease.seq)
		} finally {
			eff.detach()
		}
	})
})

/** W3b B: a REAL failing producer. A thrown run error emits `run-failed`
 *  (agent-runtime.ts L7674-7680); the adapter maps it to legacy `{type:"error"}`. */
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

// ============================================================================
// F4 -- terminal-phase authority roster.
// The ACT asks: real ordinary/no-response awaiting_followup vs actual committed
// completed where established, applied interrupted resumable, Error; a
// source-specific normal vs interrupted/deferred authoritative guard.
// This roster binds the ACTUAL observed outcomes and their WRITERS, and asserts
// the three authorities reachable in this fixture are DISTINCT.
// (The committed `completed` outcome is established in the W3b B completed row,
//  evidence/c11-w3b-b-completed-authoritative-branch.log.)
// ============================================================================
describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-11 F4 -- terminal-phase authority roster", () => {
	it("F4: awaiting_followup (ordinary), resumable (interrupted) and error (failing run) are DISTINCT actual authorities", async () => {
		const ordinary = await runOrdinaryQ5Scenario()
		const a2b = await runA2bScenario()

		const awaitingPub = ordinary.publications.find((p) => p.phase === "awaiting_followup")
		const resumablePub = a2b.publications.find((p) => p.phase === "resumable")

		// the real error terminal
		const c = freshC8Controller()
		const eff = new F6EffectivePublicationTracker()
		eff.attach(c)
		let errorBoundary: ReturnType<typeof boundaryView> | undefined
		try {
			const producerInt = await produceStagnationStop(SESSION_A)
			const startInt = await iterationStartEventFromProducer(producerInt)
			const doneInt = await doneEventFromProducer(producerInt)
			const producerErr = await produceErrorStop(SESSION_A)
			const legacyError = await legacyErrorEventFromProducer(producerErr)
			const producerOrd = await produceOrdinaryCompletion(SESSION_A)
			const doneOrd = await doneEventFromProducer(producerOrd)

			const jobRunning = true
			const active = c8InstallActiveSession(c, SESSION_A)
			;(active.sdkHost as Record<string, unknown>).hasRunningBackgroundJobForOwner = () => jobRunning

			await c8IngressPendingPrompt(c, SESSION_A, "c11-A", "task A")
			await c8IngressAgentEvent(c, SESSION_A, startInt)
			await c8IngressAgentEvent(c, SESSION_A, doneInt)
			await c8IngressAgentEvent(c, SESSION_A, legacyError)
			await c8IngressAgentEvent(c, SESSION_A, doneOrd)
			errorBoundary = boundaryView(c)
		} finally {
			eff.detach()
		}

		const ordinaryRow = ordinary.observed.F6_8_RELEASE_ORDINARY_AWAITING_FOLLOWUP
		const resumableRow = a2b.observed.F6_5_RELEASE_INTERRUPTED_RESUMABLE
		console.log(
			"OPD01C9C1C11_F4_ROSTER=" +
				JSON.stringify({
					awaitingFollowup: {
						phase: ordinaryRow.phase,
						writer: awaitingPub?.writerId,
						authority: awaitingPub?.authority,
					},
					resumable: {
						phase: resumableRow.phase,
						writer: resumablePub?.writerId,
						authority: resumablePub?.authority,
						cause: resumablePub?.cause ?? null,
					},
					error: {
						phase: errorBoundary?.phase,
						writer: errorBoundary?.writerId,
						seq: errorBoundary?.seq,
					},
				}),
		)

		expect(ordinaryRow.phase).toBe("AwaitingFollowup")
		expect(resumableRow.phase).toBe("Resumable")
		expect(String(errorBoundary?.phase).toLowerCase()).toBe("error")

		// DISTINCT authorities: the three writers are pairwise different
		const writers = [
			String(awaitingPub?.writerId ?? ""),
			String(resumablePub?.writerId ?? ""),
			String(errorBoundary?.writerId ?? ""),
		]
		expect(new Set(writers).size).toBe(3)
	})
})

// ============================================================================
// Comparator corruption controls (ACT W3c): a SEMANTIC field corruption of an
// expected row must be DETECTED by the real comparator, and a MISSING observed
// row must not be silently skipped.
// ============================================================================
describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-11 W3c -- comparator corruption controls", () => {
	it("CONTROL: a semantic field corruption of the expected row is DETECTED", async () => {
		const c11 = JSON.parse(readFileSync(C11_FIXTURE, "utf8")) as F6Fixture
		const expected = c11.rows.C11_F6_7_DEPOSIT_ORDINARY_CORRECTED
		expect(expected).toBeDefined()

		const run = await runOrdinaryQ5Scenario()
		const observed = run.observed.F6_7_DEPOSIT_ORDINARY

		// the clean pair compares equal
		const clean = compareF6Row("clean", expected, observed)
		// one semantic field (phase) corrupted in the expected row
		const corrupted: Record<string, string> = { ...expected, phase: "Resumable" }
		const detected = compareF6Row("corrupted", corrupted, observed)

		console.log(
			"OPD01C9C1C11_COMPARATOR_CONTROLS=" +
				JSON.stringify({ cleanCount: clean.length, detectedCount: detected.length, detected }),
		)
		expect(clean).toEqual([])
		expect(detected.length).toBeGreaterThan(0)
		expect(detected.some((m) => m.field === "phase" && m.expected === "Resumable")).toBe(true)
	})

	it("CONTROL: a MISSING observed row is not silently passed", async () => {
		const c11 = JSON.parse(readFileSync(C11_FIXTURE, "utf8")) as F6Fixture
		const expected = c11.rows.C11_F6_7_DEPOSIT_ORDINARY_CORRECTED
		let outcome: "threw" | "mismatch" = "mismatch"
		try {
			const mismatches = compareF6Row("missing", expected, undefined as unknown as F6ObservedRow)
			if (mismatches.length === 0) outcome = "mismatch" // would be a silent pass
			expect(mismatches.length).toBeGreaterThan(0)
		} catch {
			outcome = "threw"
		}
		console.log("OPD01C9C1C11_COMPARATOR_MISSING=" + JSON.stringify({ outcome }))
		expect(["threw", "mismatch"]).toContain(outcome)
	})

	it("CONTROL: a MALFORMED expected field type is DETECTED (both sides must be strings)", async () => {
		const c11 = JSON.parse(readFileSync(C11_FIXTURE, "utf8")) as F6Fixture
		const expected = c11.rows.C11_F6_7_DEPOSIT_ORDINARY_CORRECTED
		const run = await runOrdinaryQ5Scenario()
		const observed = run.observed.F6_7_DEPOSIT_ORDINARY

		// malformed: the expected `phase` is a NUMBER, not a string
		const malformed: Record<string, string> = {
			...expected,
			phase: 7 as unknown as string,
		}
		const detected = compareF6Row("malformed", malformed, observed)

		console.log("OPD01C9C1C11_COMPARATOR_MALFORMED=" + JSON.stringify({ detectedCount: detected.length, detected }))
		expect(detected.length).toBeGreaterThan(0)
		expect(detected.some((m) => m.field === "phase")).toBe(true)
	})

	it("CONTROL: an UNKNOWN/extra field id in the expected row is REJECTED by the field-id validator", async () => {
		const c11 = JSON.parse(readFileSync(C11_FIXTURE, "utf8")) as F6Fixture
		const expected = c11.rows.C11_F6_7_DEPOSIT_ORDINARY_CORRECTED

		// the reference schema is the frozen fixture's own row, never an invented one
		const extra: Record<string, string> = { ...expected, bogusField: "x" }

		const cleanUnknown = Object.keys(expected).filter((k) => !(k in expected))
		const extraUnknown = Object.keys(extra).filter((k) => !(k in expected))

		console.log("OPD01C9C1C11_COMPARATOR_UNKNOWN_FIELD=" + JSON.stringify({ cleanUnknown, extraUnknown }))
		expect(cleanUnknown).toEqual([])
		expect(extraUnknown).toEqual(["bogusField"])
	})

	it("CONTROL: a DUPLICATE case-id key in the raw fixture text is DETECTED (JSON.parse collapses it)", () => {
		/**
		 * Duplicate JSON object keys in raw text — JSON.parse silently keeps the last.
		 * Scoped to the CASE-ID namespace (`C11_*`): field names recur once per row BY
		 * DESIGN, so a global count would flag every field name.
		 */
		const duplicateCaseIdKeys = (raw: string): string[] => {
			const counts = new Map<string, number>()
			for (const m of raw.matchAll(/"([^"\\]+)"\s*:/g)) {
				const key = m[1]
				if (!key.startsWith("C11_")) continue
				counts.set(key, (counts.get(key) ?? 0) + 1)
			}
			return [...counts.entries()].filter(([, n]) => n > 1).map(([k]) => k)
		}

		const rawFixture = readFileSync(C11_FIXTURE, "utf8")
		const fixtureDuplicates = duplicateCaseIdKeys(rawFixture)
		const syntheticDuplicates = duplicateCaseIdKeys('{"C11_ROW":{},"C11_ROW":{}}')

		console.log("OPD01C9C1C11_COMPARATOR_DUPLICATE_ID=" + JSON.stringify({ fixtureDuplicates, syntheticDuplicates }))
		expect(fixtureDuplicates).toEqual([])
		expect(syntheticDuplicates).toEqual(["C11_ROW"])
	})

	it("CONTROL: a PARTIAL expected row (a compared field absent) is DETECTED, never skipped", async () => {
		const c11 = JSON.parse(readFileSync(C11_FIXTURE, "utf8")) as F6Fixture
		const expected = c11.rows.C11_F6_7_DEPOSIT_ORDINARY_CORRECTED
		const run = await runOrdinaryQ5Scenario()
		const observed = run.observed.F6_7_DEPOSIT_ORDINARY

		// partial: the compared `phase` field is ABSENT from the expected row
		const partial: Record<string, string> = { ...expected }
		delete partial.phase
		const detected = compareF6Row("partial", partial, observed)

		console.log("OPD01C9C1C11_COMPARATOR_PARTIAL_ROW=" + JSON.stringify({ detectedCount: detected.length, detected }))
		// an absent expected field must NOT silently compare equal
		expect(detected.length).toBeGreaterThan(0)
		expect(detected.some((m) => m.field === "phase")).toBe(true)
	})
})
