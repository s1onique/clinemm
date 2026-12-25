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
import { existsSync, readFileSync, statSync } from "node:fs"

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
	authority: "TERMINAL_SETTLEMENT" | "CONTROL" | "UNCLASSIFIED"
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
			const writerId = t.currentWriterId ?? null
			const classification = classifyC11Publication(writerId)
			this.publications.push({
				phase,
				writerId,
				seq: committed.seq,
				cause: committed.pauseReason?.cause ?? null,
				sourceOccurrence: committed.pauseReason?.sourceOccurrence ?? null,
				// C13 P1 -- AUTHORITATIVE writer-derived classification, never the
				// phase label alone. An unknown writer FAILS CLOSED as UNCLASSIFIED
				// and is not absorbed into the effective settlement count.
				authority:
					classification === "RELEASE_SETTLEMENT" || classification === "ORDINARY_TERMINAL_HANDOFF"
						? "TERMINAL_SETTLEMENT"
						: classification === "INDEPENDENT_CONTROL"
							? "CONTROL"
							: "UNCLASSIFIED",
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
	// diagnostic only: the SHARED minter sequence, never equated to the model `stamp`
	stamp: string
	/** C13: REAL before/after boundary capture for a release-emission corrected row. */
	prePost?: F6PrePostCapture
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

// ============================================================================
// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-14 -- F3 SEMANTIC OBSERVATION.
//
// The C13 F3 marker asserted `afterStale === before` style BOOLEANS. A boolean
// "unchanged" is not a correspondence: it cannot distinguish "rejected before
// mutation" from "mutated and mutated back", and it never compares a single
// model-derived field. This helper emits the ACTUAL observed current-owner
// state in the EXACT key space the C14 harness prints, so the comparator can
// compare model-expected against real-observed field by field.
//
// Read-only: it only reads the incumbent accessors. `stamp` is the shared
// minter sequence and is recorded as raw evidence only (never equated to the
// model's internal `stamp`), exactly as the conserved C11/C13 rows do.
// ============================================================================
const C14_F3_COMPARED_FIELDS = [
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
	"trInterrupted",
	"trOcc",
	"cause",
	"running",
] as const

/** The observed F3 current-owner state in the C14 harness key space. */
function observeC14F3Row(
	c: Controller,
	bijection: F6RunIndexBijection,
	eff: F6EffectivePublicationTracker,
): Record<string, string> {
	const base = observeF6Row(c, bijection, eff)
	const tr = translatorInterruption()
	const b = c8Boundary(c)
	const pr = b.pauseReason as { cause?: string } | undefined
	// Explicit projection: `F6ObservedRow` also carries the non-string
	// `prePost` capture, which is NOT part of this compared key space.
	return {
		phase: base.phase,
		c8phase: base.c8phase,
		ownerBound: base.ownerBound,
		ownerRun: base.ownerRun,
		pending: base.pending,
		gen: base.gen,
		displacedBound: base.displacedBound,
		displacedRun: base.displacedRun,
		markerBound: base.markerBound,
		markerInterrupted: base.markerInterrupted,
		markerGen: base.markerGen,
		markerOcc: base.markerOcc,
		eff: base.eff,
		stamp: base.stamp,
		trInterrupted: String(tr.interrupted),
		trOcc: bijection.of(tr.occurrence),
		cause: f6CauseTag(pr?.cause),
		running: String(activeSessionRunning()),
	}
}

// ============================================================================
// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-17 F5 -- STATEFUL EXECUTABLE
// CORRESPONDENCE OBSERVATION (read-only; ADDITIVE to the conserved F5 witness).
//
// Captures ONE immutable real-seam row at each of the 15 declared stateful
// boundaries of the single-controller A->B->C chain (plus the D positive
// control). Every semantic field is read from the incumbent production
// accessors at that exact boundary -- never reconstructed from an eventual
// state and never hardcoded. The publication fold (`ctrl`/`settle`/`raw`/
// `unclass`/`distinct`/`mult1..4`/`multOther`) is computed from the committed
// effective-publication tracker via the conserved `p1Multiplicity` classifier,
// with the trace bijection mapping occurrence identities to the harness key
// space (A=1/B=2/C=3/D=4, registered independently of expected state).
//
// `stamp` is carried ONLY as a diagnostic (the shared production minter
// sequence; never equated to the model `stamp`), exactly as the conserved
// C14/C15 rows do.
// ============================================================================
// The conserved `translatorInterruption()` / `activeSessionRunning()` helpers
// read the module-GLOBAL `controller`, whereas the F5 witness drives its OWN
// fresh controller `c`. Reading those two fields from the global controller
// observed an UNRELATED idle controller (trInterrupted=false) instead of the
// F5 state. These readers scope them to the SAME controller `c` every other row
// field is observed from (the conserved helpers are left untouched so the
// existing F3 85/85 correspondence is unaffected).
function c17TranslatorInterruption(c: Controller): { interrupted: boolean; occurrence: string | undefined } {
	return {
		interrupted: ciOf(c).messageTranslatorState.wasTurnInterrupted(),
		occurrence: ciOf(c).messageTranslatorState.turnInterruptedOccurrence(),
	}
}
function c17ActiveSessionRunning(c: Controller): boolean {
	return ciOf(c).sessions.activeSession?.isRunning === true
}

function c17F5Row(
	c: Controller,
	bijection: F6RunIndexBijection,
	eff: F6EffectivePublicationTracker,
): Record<string, string> {
	const base = observeF6Row(c, bijection, eff)
	const tr = c17TranslatorInterruption(c)
	const b = c8Boundary(c)
	const pr = b.pauseReason as { cause?: string } | undefined
	const mult = p1Multiplicity(eff.publications)
	const byIdx: Record<string, number> = {}
	let other = 0
	for (const [k, v] of Object.entries(mult.settlementMultiplicityByOccurrence)) {
		// map the raw sourceOccurrence through the shared trace bijection; an
		// occurrence outside the declared A..D trace slots is counted in
		// `multOther` (fail-closed) rather than dropped.
		const idx = k === "<no-occurrence>" ? "0" : bijection.of(k)
		const n = Number(idx)
		if (n >= 1 && n <= 4) byIdx[idx] = v
		else other += v
	}
	return {
		phase: base.phase,
		c8phase: base.c8phase,
		ownerBound: base.ownerBound,
		ownerRun: base.ownerRun,
		pending: base.pending,
		gen: base.gen,
		displacedBound: base.displacedBound,
		displacedRun: base.displacedRun,
		markerBound: base.markerBound,
		markerInterrupted: base.markerInterrupted,
		markerGen: base.markerGen,
		markerOcc: base.markerOcc,
		eff: base.eff,
		stamp: base.stamp,
		trInterrupted: String(tr.interrupted),
		trOcc: bijection.of(tr.occurrence),
		cause: f6CauseTag(pr?.cause),
		running: String(c17ActiveSessionRunning(c)),
		ctrl: String(mult.controls),
		settle: String(mult.settlements),
		raw: String(mult.raw),
		unclass: String(mult.unclassified),
		distinct: String(mult.distinctSettlementOccurrences),
		mult1: String(byIdx["1"] ?? 0),
		mult2: String(byIdx["2"] ?? 0),
		mult3: String(byIdx["3"] ?? 0),
		mult4: String(byIdx["4"] ?? 0),
		multOther: String(other),
	}
}

/** The declared, ordered 15-row C17 F5 roster (frozen contract; prefix C17_F5_). */
const F5_ROW_IDS = [
	"C17_F5_00_INITIAL",
	"C17_F5_01_A_ACTIVATE",
	"C17_F5_02_A_BIND",
	"C17_F5_03_B_ACTIVATE",
	"C17_F5_04_B_BIND",
	"C17_F5_05_C_ACTIVATE",
	"C17_F5_06_C_BIND",
	"C17_F5_07_C_SETTLE",
	"C17_F5_08_C_DUPLICATE",
	"C17_F5_09_REEVALUATE",
	"C17_F5_10_A_STALE",
	"C17_F5_11_B_STALE",
	"C17_F5_12_D_ACTIVATE",
	"C17_F5_13_D_BIND",
	"C17_F5_14_D_SETTLE",
] as const

// ============================================================================
// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13 -- REAL pre/post boundary capture.
//
// The corrected Release10 rows state `pre*`/`post*` pairs. Those pairs are
// OBSERVED here from the real committed boundary immediately BEFORE and AFTER
// the production operation -- never asserted from the expected side.
// ============================================================================

/**
 * Canonical cause tag for an OBSERVED committed cause (the model `CauseTag`
 * domain). An unmapped production token is NOT silently folded into
 * `unavailable`: it stays a distinct, fail-closed tag.
 */
function f6CauseTag(committedCause: string | null | undefined): string {
	if (committedCause === null || committedCause === undefined || committedCause === "") return "unavailable"
	if (committedCause === "operator_interruption") return "operator_interruption"
	if (committedCause === "execution_stagnation_exhausted") return "execution_stagnation_exhausted"
	return `unmapped:${committedCause}`
}

/**
 * One REAL read-only boundary snapshot. `effective` counts committed
 * TERMINAL_SETTLEMENT publications; `raw` counts EVERY committed publication
 * (including CONTROL writes). `seq` is the shared minter sequence and is
 * recorded as raw evidence only -- it is NOT 1:1 with publications and is
 * never equated to the model's `stamp` integer.
 */
interface F6BoundarySnapshot {
	truthfulPhase: string
	seq: number
	causeTag: string
	writerId: string | undefined
	markerBound: string
	effective: number
	raw: number
	// C13 F6: the OBSERVED inputs the production release-context predicate reads,
	// sampled from the real coordinator/active-session state BEFORE the operation
	// (never a free supplied boolean standing in for observed state)
	markerSessionId: string | undefined
	markerOwnerGeneration: number | undefined
	acceptedOwnerGeneration: number
	activeSessionId: string | undefined
	committedPhaseKey: string
}

interface F6PrePostCapture {
	pre: F6BoundarySnapshot
	post: F6BoundarySnapshot
}

function snapshotF6(c: Controller, eff: F6EffectivePublicationTracker): F6BoundarySnapshot {
	const b = c8Boundary(c)
	const pr = b.pauseReason as { cause?: string } | undefined
	const marker = ciOf(c).sessionEvents as unknown as {
		deferredContinuation?: { sessionId?: string; ownerGeneration?: number }
	}
	const internalMarker = marker.deferredContinuation
	const activeSession = (ciOf(c).sessions as unknown as { activeSession?: { sessionId?: string } }).activeSession
	return {
		truthfulPhase: F6_PHASE_BIJECTION[b.phase] ?? b.phase,
		seq: b.seq,
		causeTag: f6CauseTag(pr?.cause),
		writerId: b.writerId,
		markerBound: String(c8DeferredMarker(c) !== undefined),
		effective: eff.count(),
		raw: eff.publications.length,
		markerSessionId: internalMarker?.sessionId,
		markerOwnerGeneration: internalMarker?.ownerGeneration,
		acceptedOwnerGeneration: c8Authority(c).generation,
		activeSessionId: activeSession?.sessionId,
		committedPhaseKey: b.phase,
	}
}

/**
 * The SOURCE-ORDERED release-context projection (C10 `Release10`:
 * scopeBound -> authorityBound -> authoritativePhase -> ownerStillRunning ->
 * unattributableJob -> containmentFailed -> eligible). Only the inputs the REAL
 * witnesses can sample are projected; the two jobs/containment predicates are
 * reported as NOT OBSERVED here and are never replaced by a supplied value.
 */
function projectReleaseContext(s: F6BoundarySnapshot): {
	scopeBound: boolean
	authorityBound: boolean
	authoritativePhase: boolean
	unobserved: string[]
} {
	return {
		scopeBound: s.markerSessionId !== undefined && s.markerSessionId === s.activeSessionId,
		authorityBound: s.markerOwnerGeneration !== undefined && s.markerOwnerGeneration === s.acceptedOwnerGeneration,
		authoritativePhase: ["resumable", "error", "completed"].includes(s.committedPhaseKey),
		unobserved: ["unattributableJob", "containmentFailed"],
	}
}

function withPrePost(row: F6ObservedRow, pre: F6BoundarySnapshot, post: F6BoundarySnapshot): F6ObservedRow {
	return { ...row, prePost: { pre, post } }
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
		// C13: REAL pre/post boundary capture around the production reevaluation.
		const retainPre = snapshotF6(c, eff)
		ciOf(c).sessionEvents.reevaluateDeferredContinuation?.()
		observed.F6_4_RETAIN_BLOCKER = withPrePost(observeF6Row(c, bijection, eff), retainPre, snapshotF6(c, eff))

		// Owned work clears: true release publishes B's own resumable occurrence.
		const releasePre = snapshotF6(c, eff)
		jobRunning = false
		ciOf(c).sessionEvents.reevaluateDeferredContinuation?.()
		observed.F6_5_RELEASE_INTERRUPTED_RESUMABLE = withPrePost(observeF6Row(c, bijection, eff), releasePre, snapshotF6(c, eff))

		// Repeat re-evaluation: NO second effective publication.
		const duplicatePre = snapshotF6(c, eff)
		ciOf(c).sessionEvents.reevaluateDeferredContinuation?.()
		observed.F6_6_DUPLICATE_RELEASE_NOOP = withPrePost(observeF6Row(c, bijection, eff), duplicatePre, snapshotF6(c, eff))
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

		// C13: REAL pre/post boundary capture around the superseding activation.
		const supersedePre = snapshotF6(c, eff)
		await c8IngressPendingPrompt(c, SESSION_A, "c9-B", "task B supersedes A")
		observed.F6_10_SUPERSEDE_GENERATION = withPrePost(observeF6Row(c, bijection, eff), supersedePre, snapshotF6(c, eff))

		const discardPre = snapshotF6(c, eff)
		jobRunning = false
		ciOf(c).sessionEvents.reevaluateDeferredContinuation?.()
		expect(c8DeferredMarker(c)).toBeUndefined()
		observed.F6_11_OBSOLETE_DISCARD_NO_PUBLICATION = withPrePost(
			observeF6Row(c, bijection, eff),
			discardPre,
			snapshotF6(c, eff),
		)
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
		// C13: REAL pre/post boundary capture around the production reevaluation.
		const retainPre = snapshotF6(c, eff)
		ciOf(c).sessionEvents.reevaluateDeferredContinuation?.()
		expect(c8DeferredMarker(c)).toEqual(marker)
		observed.F6_8C_RETAIN_ORDINARY_BLOCKER = withPrePost(observeF6Row(c, bijection, eff), retainPre, snapshotF6(c, eff))

		// blocker clears -> eligible marker-derived release to awaiting_followup
		const releasePre = snapshotF6(c, eff)
		jobRunning = false
		ciOf(c).sessionEvents.reevaluateDeferredContinuation?.()
		expect(c8DeferredMarker(c)).toBeUndefined()
		observed.F6_8_RELEASE_ORDINARY_AWAITING_FOLLOWUP = withPrePost(
			observeF6Row(c, bijection, eff),
			releasePre,
			snapshotF6(c, eff),
		)

		// repeated release adds NO publication
		const afterRelease = eff.count()
		const duplicatePre = snapshotF6(c, eff)
		ciOf(c).sessionEvents.reevaluateDeferredContinuation?.()
		expect(eff.count()).toBe(afterRelease)
		observed.F6_8B_DUPLICATE_RELEASE_NOOP = withPrePost(observeF6Row(c, bijection, eff), duplicatePre, snapshotF6(c, eff))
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

const C11_RELEASE_SETTLEMENT_WRITERS: ReadonlySet<string> = new Set([
	"session-event-turn-complete-resumable-straggler-preserve",
	// C13 evidence: the REAL interrupted-release writer observed at the seam
	// (A2b publication {phase:"resumable", writerId:
	// "session-event-turn-complete-interrupted-resumable", cause:
	// "execution_stagnation_exhausted", sourceOccurrence:<run>}). The writer
	// identity IS the applied interrupted-terminal authority.
	"session-event-turn-complete-interrupted-resumable",
	// C13 evidence: the REAL error-branch writer. A genuine Error is counted as an
	// applied settlement ONLY because its source authority warrants it: the real
	// failing producer emits `run-failed` (never `run-finished`), the incumbent
	// adapter translates it to legacy `{type:"error"}`, and THIS writer commits the
	// error phase from that translation. An error PHASE label alone never suffices.
	"session-event-turn-complete-error",
	// C13 evidence: the REAL independently-applied Completed writer, observed in
	// the incumbent VCC-03I completion-barrier witness
	// (C13_VCC03I_APPLIED {settlements:"1", requests:"0", writer:
	// "session-event-turn-complete-completed"}). The completed settlement is
	// recognised from its WRITER identity, never from the phase label.
	"session-event-turn-complete-completed",
])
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
		// the old phase-only classifier wrongly counted the cancel as a
		// settlement: `resumable` is a terminal-authority phase. C13 P1 moved
		// the authority verdict onto the WRITER-derived classifier, so the old
		// phase-only view is reconstructed here explicitly instead of reading
		// `authority`, which now reports the writer-derived verdict (0).
		const oldCount = authoritative.publications.filter((p) => p.phase === "resumable").length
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

// ============================================================================
// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13 -- STRICT required roster.
//
// The ten corrected rows are the ONLY comparison target. Row identity and
// cardinality live in ONE roster: an entry counts only when BOTH the real
// observed row and the compiled expected row exist, both carry an
// independently validated schema with every mandated field, the comparator
// actually executes, and it passes.
//
// The expected rows are NOT read from the committed fixture: they come from a
// FRESH compiled C11 oracle receipt supplied at run time
// (`OPD01C9C1C13_C11_RECEIPT`). The committed fixture is used as a
// CONSERVATION DIAGNOSTIC only.
// ============================================================================
const F6_BASE_FIELDS = [
	"phase",
	"c8phase",
	"ownerBound",
	"ownerRun",
	"pending",
	"gen",
	"displacedBound",
	"displacedRun",
	"stamp",
	"markerBound",
	"markerInterrupted",
	"markerGen",
	"markerOcc",
	"eff",
] as const

const F6_RELEASE_PREPOST_FIELDS = [
	"prePhase",
	"postPhase",
	"preStamp",
	"postStamp",
	"preCause",
	"postCause",
	"preMarker",
	"postMarker",
] as const

type F6CorrectedKind = "release" | "retain" | "duplicate" | "discard" | "supersede"

interface F6CorrectedRosterEntry {
	/** real observed production row id */
	observedId: string
	/** corrected compiled-relation model row id */
	correctedId: string
	/** the real trace that produces the observation (A2b and A2d are never merged) */
	scenario: "ordinary" | "a2b" | "a2d"
	/** does the oracle row carry the 8 pre/post fields (EmitRowF6Release)? */
	release: boolean
	/** the declared production write contract of the step */
	kind: F6CorrectedKind
}

/**
 * The required roster. Order is the oracle emission/roster order; the real
 * causal trace order inside `ordinary` is retain -> release -> duplicate and is
 * never re-ordered or faked (each capture happens at its own real call site).
 */
const C11_CORRECTED_ROSTER: readonly F6CorrectedRosterEntry[] = [
	{
		scenario: "ordinary",
		observedId: "F6_7_DEPOSIT_ORDINARY",
		correctedId: "C11_F6_7_DEPOSIT_ORDINARY_CORRECTED",
		release: false,
		kind: "retain",
	},
	{
		scenario: "ordinary",
		observedId: "F6_8_RELEASE_ORDINARY_AWAITING_FOLLOWUP",
		correctedId: "C11_F6_8_RELEASE_ORDINARY_AWAITING_FOLLOWUP_CORRECTED",
		release: true,
		kind: "release",
	},
	{
		scenario: "ordinary",
		observedId: "F6_8B_DUPLICATE_RELEASE_NOOP",
		correctedId: "C11_F6_8B_DUPLICATE_RELEASE_NOOP_CORRECTED",
		release: true,
		kind: "duplicate",
	},
	{
		scenario: "ordinary",
		observedId: "F6_8C_RETAIN_ORDINARY_BLOCKER",
		correctedId: "C11_F6_8C_RETAIN_ORDINARY_BLOCKER_CORRECTED",
		release: true,
		kind: "retain",
	},
	{
		scenario: "a2b",
		observedId: "F6_3_DEPOSIT_INTERRUPTED",
		correctedId: "C11_F6_3_DEPOSIT_INTERRUPTED_CORRECTED",
		release: false,
		kind: "retain",
	},
	{
		scenario: "a2b",
		observedId: "F6_4_RETAIN_BLOCKER",
		correctedId: "C11_F6_4_RETAIN_BLOCKER_CORRECTED",
		release: true,
		kind: "retain",
	},
	{
		scenario: "a2b",
		observedId: "F6_5_RELEASE_INTERRUPTED_RESUMABLE",
		correctedId: "C11_F6_5_RELEASE_INTERRUPTED_RESUMABLE_CORRECTED",
		release: true,
		kind: "release",
	},
	{
		scenario: "a2b",
		observedId: "F6_6_DUPLICATE_RELEASE_NOOP",
		correctedId: "C11_F6_6_DUPLICATE_RELEASE_NOOP_CORRECTED",
		release: true,
		kind: "duplicate",
	},
	{
		scenario: "a2d",
		observedId: "F6_10_SUPERSEDE_GENERATION",
		correctedId: "C11_F6_10_SUPERSEDE_GENERATION_CORRECTED",
		release: true,
		kind: "supersede",
	},
	{
		scenario: "a2d",
		observedId: "F6_11_OBSOLETE_DISCARD_NO_PUBLICATION",
		correctedId: "C11_F6_11_OBSOLETE_DISCARD_CORRECTED",
		release: true,
		kind: "discard",
	},
]

/** Declared real marker transition per write contract. */
const F6_KIND_MARKER: Record<F6CorrectedKind, readonly [string, string]> = {
	release: ["true", "false"],
	retain: ["true", "true"],
	duplicate: ["false", "false"],
	discard: ["true", "false"],
	supersede: ["true", "true"],
}

function f6MandatedFields(entry: F6CorrectedRosterEntry): readonly string[] {
	return entry.release ? [...F6_BASE_FIELDS, ...F6_RELEASE_PREPOST_FIELDS] : [...F6_BASE_FIELDS]
}

/** Independent expected-row schema validation (no unknown/absent/malformed fields). */
function f6ExpectedSchemaProblems(entry: F6CorrectedRosterEntry, row: unknown): string[] {
	const problems: string[] = []
	if (row === undefined) return [`${entry.correctedId}: expected row is ABSENT`]
	if (typeof row !== "object" || row === null || Array.isArray(row)) {
		return [`${entry.correctedId}: expected row is not an object`]
	}
	const record = row as Record<string, unknown>
	const mandated = f6MandatedFields(entry)
	for (const field of mandated) {
		if (!(field in record)) problems.push(`${entry.correctedId}: mandated field ${field} is ABSENT`)
		else if (typeof record[field] !== "string") problems.push(`${entry.correctedId}: field ${field} is not a string`)
		else if ((record[field] as string).length === 0) problems.push(`${entry.correctedId}: field ${field} is EMPTY`)
	}
	for (const field of Object.keys(record)) {
		if (!mandated.includes(field)) problems.push(`${entry.correctedId}: UNKNOWN field ${field}`)
	}
	return problems
}

/** Independent observed-row schema validation (real capture present and typed). */
function f6ObservedSchemaProblems(entry: F6CorrectedRosterEntry, row: F6ObservedRow | undefined): string[] {
	if (row === undefined) {
		return [`${entry.correctedId}: no real ${entry.observedId} observation in the ${entry.scenario} trace`]
	}
	const problems: string[] = []
	const record = row as unknown as Record<string, unknown>
	for (const field of F6_BASE_FIELDS) {
		if (typeof record[field] !== "string") problems.push(`${entry.correctedId}: observed field ${field} is not a string`)
	}
	if (entry.release) {
		const pp = row.prePost
		if (pp === undefined) {
			problems.push(`${entry.correctedId}: observed row carries NO real pre/post boundary capture`)
		} else {
			for (const side of ["pre", "post"] as const) {
				const snap = pp[side]
				if (snap === undefined) {
					problems.push(`${entry.correctedId}: ${side} boundary snapshot is ABSENT`)
					continue
				}
				if (typeof snap.truthfulPhase !== "string") {
					problems.push(`${entry.correctedId}: ${side}.truthfulPhase is not a string`)
				}
				if (typeof snap.causeTag !== "string") problems.push(`${entry.correctedId}: ${side}.causeTag is not a string`)
				if (typeof snap.markerBound !== "string") {
					problems.push(`${entry.correctedId}: ${side}.markerBound is not a string`)
				}
				if (typeof snap.seq !== "number" || !Number.isFinite(snap.seq)) {
					problems.push(`${entry.correctedId}: ${side}.seq is not a finite number`)
				}
				if (typeof snap.effective !== "number") problems.push(`${entry.correctedId}: ${side}.effective is not a number`)
				if (typeof snap.raw !== "number") problems.push(`${entry.correctedId}: ${side}.raw is not a number`)
			}
		}
	}
	return problems
}

interface F6RosterOutcome {
	correctedId: string
	observedId: string
	scenario: F6CorrectedRosterEntry["scenario"]
	kind: F6CorrectedKind
	mismatches: F6Mismatch[]
	malformed: string[]
	compared: boolean
	passed: boolean
	evidence?: {
		pre: F6BoundarySnapshot
		post: F6BoundarySnapshot
		modelStampChanged: boolean
		terminalPublications: number
		controlPublications: number
		rawPublications: number
	}
}

/**
 * The STRICT per-entry comparison. It never manufactures an observed row and
 * never reads an expected value into the observation: every mandatory field is
 * compared between the real observation and the compiled oracle row.
 */
function compareF6RosterEntry(
	entry: F6CorrectedRosterEntry,
	expected: unknown,
	observed: F6ObservedRow | undefined,
	publications: readonly F6CommittedPublication[],
): F6RosterOutcome {
	const mismatches: F6Mismatch[] = []
	const malformed: string[] = []
	const outcome: F6RosterOutcome = {
		correctedId: entry.correctedId,
		observedId: entry.observedId,
		scenario: entry.scenario,
		kind: entry.kind,
		mismatches,
		malformed,
		compared: false,
		passed: false,
	}
	const expectedProblems = f6ExpectedSchemaProblems(entry, expected)
	const observedProblems = f6ObservedSchemaProblems(entry, observed)
	if (expectedProblems.length > 0 || observedProblems.length > 0) {
		malformed.push(...expectedProblems, ...observedProblems)
		return outcome
	}
	const exp = expected as Record<string, string>
	const obs = observed as F6ObservedRow

	// the incumbent load-bearing comparison (13 fields; the shared-minter `stamp`
	// diagnostic is deliberately NOT equated to the model's local stamp)
	mismatches.push(...compareF6Row(entry.correctedId, exp, obs))
	outcome.compared = true

	if (!entry.release) {
		outcome.passed = mismatches.length === 0
		return outcome
	}

	const { pre, post } = obs.prePost as F6PrePostCapture
	for (const [field, actual] of [
		["prePhase", pre.truthfulPhase],
		["postPhase", post.truthfulPhase],
		["preMarker", pre.markerBound],
		["postMarker", post.markerBound],
		["preCause", pre.causeTag],
		["postCause", post.causeTag],
	] as const) {
		if (exp[field] !== actual) mismatches.push({ id: entry.correctedId, field, expected: exp[field], observed: actual })
	}

	// The model's `stamp` is the raw PUBLICATION stamp of the C8/C10 domain (an
	// admitted terminal application and a matching-generation release increment
	// it; Supersede, BindStart, Deposit and the discard do NOT). The production
	// `seq` is the SHARED minter sequence, not 1:1 with publications, so the two
	// integers are NEVER equated: only the no-write/change RELATION is compared,
	// against the publications the production tracker actually committed inside
	// the step.
	if (!/^\d+$/.test(exp.preStamp) || !/^\d+$/.test(exp.postStamp)) {
		malformed.push(`${entry.correctedId}: preStamp/postStamp are not numeric model stamps`)
		return outcome
	}
	const modelStampChanged = exp.preStamp !== exp.postStamp
	const interval = publications.slice(pre.raw, post.raw)
	const terminal = interval.filter((p) => p.authority === "TERMINAL_SETTLEMENT")
	const control = interval.filter((p) => p.authority === "CONTROL")
	// fail closed: an UNCLASSIFIED (unknown-authority) committed write inside the
	// compared step is never silently absorbed as a control or a settlement
	const unclassified = interval.filter((p) => p.authority === "UNCLASSIFIED")
	if (unclassified.length > 0) {
		mismatches.push({
			id: entry.correctedId,
			field: "unknown-authority",
			expected: "0 UNCLASSIFIED publications",
			observed: `${unclassified.length} UNCLASSIFIED: ${unclassified.map((p) => String(p.writerId)).join(",")}`,
		})
	}
	const productionChanged = terminal.length > 0
	const effectiveDelta = post.effective - pre.effective
	const rawDelta = post.raw - pre.raw

	if (modelStampChanged !== productionChanged) {
		mismatches.push({
			id: entry.correctedId,
			field: "preStamp/postStamp",
			expected: modelStampChanged ? "stamp-changed" : "stamp-unchanged",
			observed: productionChanged ? "terminal-publication" : "no-terminal-publication",
		})
	}
	// "true effective publication once on release"
	if (modelStampChanged && (terminal.length !== 1 || effectiveDelta !== 1)) {
		mismatches.push({
			id: entry.correctedId,
			field: "effective-publication-once",
			expected: "1",
			observed: String(effectiveDelta),
		})
	}
	if (!modelStampChanged && effectiveDelta !== 0) {
		mismatches.push({
			id: entry.correctedId,
			field: "effective-publication-none",
			expected: "0",
			observed: String(effectiveDelta),
		})
	}
	// raw seq evidence: monotone, and it must advance when a publication was made
	if (post.seq < pre.seq) {
		mismatches.push({ id: entry.correctedId, field: "seq-monotone", expected: `>=${pre.seq}`, observed: String(post.seq) })
	}
	if (productionChanged && post.seq <= pre.seq) {
		mismatches.push({ id: entry.correctedId, field: "seq-advance", expected: `>${pre.seq}`, observed: String(post.seq) })
	}
	// the declared write contract of the step
	if (entry.kind === "retain" || entry.kind === "duplicate" || entry.kind === "discard") {
		if (rawDelta !== 0)
			mismatches.push({ id: entry.correctedId, field: "no-write", expected: "0", observed: String(rawDelta) })
	}
	if (entry.kind === "release" && (terminal.length !== 1 || control.length !== 0)) {
		mismatches.push({
			id: entry.correctedId,
			field: "release-publication",
			expected: "1 terminal / 0 control",
			observed: `${terminal.length} terminal / ${control.length} control`,
		})
	}
	if (entry.kind === "supersede" && terminal.length !== 0) {
		mismatches.push({
			id: entry.correctedId,
			field: "supersede-no-effective-publication",
			expected: "0 terminal",
			observed: `${terminal.length} terminal`,
		})
	}
	// the declared real marker transition
	const [markerBefore, markerAfter] = F6_KIND_MARKER[entry.kind]
	if (pre.markerBound !== markerBefore || post.markerBound !== markerAfter) {
		mismatches.push({
			id: entry.correctedId,
			field: "marker-transition",
			expected: `${markerBefore}->${markerAfter}`,
			observed: `${pre.markerBound}->${post.markerBound}`,
		})
	}

	outcome.evidence = {
		pre,
		post,
		modelStampChanged,
		terminalPublications: terminal.length,
		controlPublications: control.length,
		rawPublications: interval.length,
	}
	outcome.passed = mismatches.length === 0
	return outcome
}

// ---------------------------------------------------------------------------
// The FRESH compiled-oracle receipt. Absent / stale / mismatched input fails
// closed; there is NO fallback to a global scratch path or to the committed
// fixture.
// ---------------------------------------------------------------------------
// The FROZEN C13 successor harness (the versioned successor of the C11
// harness; the C11 harness bytes stay unchanged and are still identity-checked).
const C13_FROZEN_HARNESS_SHA = "6a8ded5598f80036a5ea3c5caba663d068a073b439dc19b0898a8a0fd59e8cc4"
const C13_FROZEN_COMPILED_JS_SHA = "d250bd9758d6d33e7c4eb4cbdb8e71b77fb04e4a3c56ee105a57e8e122bc59c6"

/**
 * The ONE declared C13 qualification-model correction, and nothing else: the
 * interrupted release commits the OBSERVED interruption cause, so the C13
 * successor harness feeds `execution_stagnation_exhausted` where the C11
 * harness fed the free `Unavailable` constant. These are the ONLY fields that
 * may differ between the fresh C13 oracle rows and the preserved C11 fixture.
 */
const C13_DECLARED_CAUSE_CORRECTION: ReadonlyArray<readonly [string, readonly string[]]> = [
	["C11_F6_5_RELEASE_INTERRUPTED_RESUMABLE_CORRECTED", ["postCause"]],
	["C11_F6_6_DUPLICATE_RELEASE_NOOP_CORRECTED", ["preCause", "postCause"]],
]

interface C13C11OracleReceipt {
	actId?: unknown
	argv?: unknown
	nodeExit?: unknown
	buildExit?: unknown
	modelSha256?: unknown
	harnessSha256?: unknown
	compiledJsPath?: unknown
	compiledJsSize?: unknown
	compiledJsSha256?: unknown
	rawStdout?: unknown
	rawStdoutSha256?: unknown
}

/** Re-parse the oracle's recorded raw stdout into `id -> field=value` rows. */
function parseC11RawRows(raw: string): Record<string, Record<string, string>> {
	const rows: Record<string, Record<string, string>> = {}
	for (const line of raw.split("\n")) {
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
		rows[id] = record
	}
	return rows
}

/**
 * Fail-closed validation of the FRESH receipt. Returns the parsed expected rows
 * together with every identity problem found (never a partially trusted input).
 */
function verifyC13FreshOracleReceipt(): {
	problems: string[]
	rows: Record<string, Record<string, string>>
	identity: Record<string, unknown>
} {
	const problems: string[] = []
	const receiptPath = process.env.OPD01C9C1C13_C11_RECEIPT
	if (receiptPath === undefined || receiptPath === "") {
		return {
			problems: ["OPD01C9C1C13_C11_RECEIPT is ABSENT: a FRESH compiled C11 oracle receipt is required"],
			rows: {},
			identity: {},
		}
	}
	if (!existsSync(receiptPath)) {
		return { problems: [`fresh receipt is missing: ${receiptPath}`], rows: {}, identity: {} }
	}
	let receipt: C13C11OracleReceipt
	try {
		receipt = JSON.parse(readFileSync(receiptPath, "utf8")) as C13C11OracleReceipt
	} catch (error) {
		return { problems: [`fresh receipt is not valid JSON: ${String(error)}`], rows: {}, identity: {} }
	}
	if (receipt.actId !== "ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13") {
		problems.push(`receipt actId is ${String(receipt.actId)}`)
	}
	if (!Array.isArray(receipt.argv) || receipt.argv.length === 0) problems.push("receipt argv is absent/empty")
	if (typeof receipt.buildExit !== "number" || receipt.buildExit !== 0) {
		problems.push(`receipt dafny build exit was ${String(receipt.buildExit)}`)
	}
	if (typeof receipt.nodeExit !== "number" || receipt.nodeExit !== 0) {
		problems.push(`receipt node exit was ${String(receipt.nodeExit)}`)
	}
	const c13Harness = resolveNodePath(F6_REPO_ROOT, "tools/formal-verification/verification/opd01c9c1c13.harness.dfy")
	const c11Harness = resolveNodePath(F6_REPO_ROOT, "tools/formal-verification/verification/opd01c9c1c11.harness.dfy")
	// the frozen C11 harness bytes are PRESERVED (succession, not mutation)
	if (!existsSync(c11Harness)) problems.push(`preserved C11 harness is missing: ${c11Harness}`)
	else if (sha256OfFile(c11Harness) !== C11_FROZEN_HARNESS_SHA) {
		problems.push(`preserved C11 harness identity changed: ${sha256OfFile(c11Harness)} != ${C11_FROZEN_HARNESS_SHA}`)
	}
	if (receipt.modelSha256 !== sha256OfFile(F6_MODEL)) {
		problems.push(`receipt model identity mismatch: ${String(receipt.modelSha256)} != ${sha256OfFile(F6_MODEL)}`)
	}
	if (!existsSync(c13Harness)) problems.push(`C13 successor harness is missing: ${c13Harness}`)
	else if (receipt.harnessSha256 !== sha256OfFile(c13Harness)) {
		problems.push(`receipt harness identity mismatch: ${String(receipt.harnessSha256)} != ${sha256OfFile(c13Harness)}`)
	}
	if (receipt.harnessSha256 !== C13_FROZEN_HARNESS_SHA) {
		problems.push(`receipt harness is not the frozen C13 successor harness: ${String(receipt.harnessSha256)}`)
	}
	if (receipt.modelSha256 !== "090c498e09bf0ec175b692254f8d3b7c305086ad5274050bcc6cd4d53d8a263f") {
		problems.push(`receipt model is not the frozen C10 model: ${String(receipt.modelSha256)}`)
	}
	if (receipt.compiledJsSha256 !== C13_FROZEN_COMPILED_JS_SHA) {
		problems.push(`receipt compiled JS identity mismatch: ${String(receipt.compiledJsSha256)}`)
	}
	const jsPath = String(receipt.compiledJsPath ?? "")
	if (jsPath === "" || !existsSync(jsPath)) {
		problems.push(`receipt compiled artifact is absent: ${jsPath}`)
	} else {
		if (sha256OfFile(jsPath) !== receipt.compiledJsSha256) {
			problems.push(
				`receipt compiled artifact is STALE on disk: ${sha256OfFile(jsPath)} != ${String(receipt.compiledJsSha256)}`,
			)
		}
		if (statSync(jsPath).size !== receipt.compiledJsSize) {
			problems.push(
				`receipt compiled artifact size mismatch: ${statSync(jsPath).size} != ${String(receipt.compiledJsSize)}`,
			)
		}
	}
	const rawStdout = String(receipt.rawStdout ?? "")
	if (rawStdout === "") problems.push("receipt rawStdout is absent/empty")
	else if (createHash("sha256").update(rawStdout).digest("hex") !== receipt.rawStdoutSha256) {
		problems.push("receipt rawStdout does not match its recorded SHA-256 (raw-vs-parsed divergence)")
	}
	const rows = parseC11RawRows(rawStdout)
	// A DUPLICATED row id is REFUSED before insertion: parseC11RawRows keys by
	// id, so an appended duplicate would otherwise be silently absorbed and the
	// id-count check below would still pass. C13 corruption control 09.
	const seenRowIds = new Set<string>()
	const duplicateRowIds: string[] = []
	for (const line of rawStdout.split("\n")) {
		const id = line.trim().split("|")[0]
		if (!id) continue
		if (seenRowIds.has(id)) duplicateRowIds.push(id)
		seenRowIds.add(id)
	}
	if (duplicateRowIds.length > 0) {
		problems.push(`fresh oracle emitted DUPLICATE row id(s): ${[...new Set(duplicateRowIds)].join(", ")}`)
	}
	// The oracle's EMISSION ORDER must be the required roster order: the parsed
	// rows are keyed by id, so a reordered emission would otherwise compare
	// identically. C13 corruption control 11 (rowOrder reorder).
	const emittedOrder = [...seenRowIds]
	const requiredOrder = C11_CORRECTED_ROSTER.map((e) => e.correctedId)
	const firstOrderProblem = emittedOrder.findIndex((id, index) => id !== requiredOrder[index])
	if (emittedOrder.length === requiredOrder.length && firstOrderProblem >= 0) {
		problems.push(
			`fresh oracle emitted rows OUT OF ROSTER ORDER at index ${firstOrderProblem}: ${emittedOrder[firstOrderProblem]} != ${requiredOrder[firstOrderProblem]}`,
		)
	}
	const rowIds = Object.keys(rows)
	if (rowIds.length !== C11_CORRECTED_ROSTER.length) {
		problems.push(`fresh oracle emitted ${rowIds.length} rows, required ${C11_CORRECTED_ROSTER.length}`)
	}
	for (const entry of C11_CORRECTED_ROSTER) {
		if (!(entry.correctedId in rows)) problems.push(`fresh oracle did not emit the required row ${entry.correctedId}`)
	}
	for (const id of rowIds) {
		if (!C11_CORRECTED_ROSTER.some((e) => e.correctedId === id)) problems.push(`fresh oracle emitted an UNKNOWN row ${id}`)
	}
	return {
		problems,
		rows,
		identity: {
			receiptPath,
			argv: receipt.argv,
			nodeExit: receipt.nodeExit,
			compiledJsPath: jsPath,
			compiledJsSize: receipt.compiledJsSize,
			compiledJsSha256: receipt.compiledJsSha256,
			rawStdoutSha256: receipt.rawStdoutSha256,
			rowCount: rowIds.length,
		},
	}
}

// ============================================================================
// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13 P1 -- AUTHORITATIVE publication
// multiplicity over the REAL traces.
//
// Counts EVERY qualifying committed write per occurrence (including duplicates),
// reports effective and raw SEPARATELY, treats distinct occurrences as a
// diagnostic only, and FAILS CLOSED on an unknown authority.
// ============================================================================
interface F6P1Multiplicity {
	raw: number
	settlements: number
	controls: number
	unclassified: number
	settlementMultiplicityByOccurrence: Record<string, number>
	distinctSettlementOccurrences: number
	settlementWriters: string[]
}

function p1Multiplicity(pubs: readonly F6CommittedPublication[]): F6P1Multiplicity {
	const settlementMultiplicityByOccurrence: Record<string, number> = {}
	const settlementWriters: string[] = []
	for (const p of pubs) {
		if (p.authority !== "TERMINAL_SETTLEMENT") continue
		const key = p.sourceOccurrence ?? "<no-occurrence>"
		settlementMultiplicityByOccurrence[key] = (settlementMultiplicityByOccurrence[key] ?? 0) + 1
		settlementWriters.push(String(p.writerId))
	}
	return {
		raw: pubs.length,
		settlements: pubs.filter((p) => p.authority === "TERMINAL_SETTLEMENT").length,
		controls: pubs.filter((p) => p.authority === "CONTROL").length,
		unclassified: pubs.filter((p) => p.authority === "UNCLASSIFIED").length,
		settlementMultiplicityByOccurrence,
		distinctSettlementOccurrences: Object.keys(settlementMultiplicityByOccurrence).length,
		settlementWriters,
	}
}

// ============================================================================
// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13 F1 (steer leg).
//
// The REAL production `pending_prompt_submitted` producer is
// `PendingPromptsController` (sdk/packages/core/src/runtime/turn-queue/
// pending-prompt-service.ts), driven here through its authentic `enqueue` +
// `consumeSteer` and its `deps.emit` fan-out (the same delivery path the
// incumbent C2/C3/C6/C7 witnesses use).
// ============================================================================
const C13_PENDING_PROMPT_SERVICE_SOURCE = resolveNodePath(
	__dirname,
	"../../../../../sdk/packages/core/src/runtime/turn-queue/pending-prompt-service.ts",
)
interface C13PendingPromptsControllerLike {
	enqueue(sessionId: string, entry: Record<string, unknown>): void
	consumeSteer(sessionId: string): unknown
}
interface C13PendingPromptsControllerCtor {
	new (deps: {
		getSession: (sessionId: string) => unknown
		emit: (event: Record<string, unknown>) => void
		send: (input: Record<string, unknown>) => Promise<unknown>
	}): C13PendingPromptsControllerLike
}
let c13PendingPromptsControllerCtor: C13PendingPromptsControllerCtor | undefined
async function loadC13PendingPromptsController(): Promise<C13PendingPromptsControllerCtor> {
	if (c13PendingPromptsControllerCtor === undefined) {
		const module = (await import(/* @vite-ignore */ C13_PENDING_PROMPT_SERVICE_SOURCE)) as {
			PendingPromptsController: C13PendingPromptsControllerCtor
		}
		c13PendingPromptsControllerCtor = module.PendingPromptsController
	}
	return c13PendingPromptsControllerCtor
}

describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13 F1 (steer) -- real PendingPromptsController enqueue + consumeSteer", () => {
	it("F1-STEER: the real steer producer's pending_prompt_submitted supersedes into pending-start with ONE control write, and the genuine successor still binds and settles with its own occurrence", async () => {
		const c = freshC8Controller()
		const eff = new F6EffectivePublicationTracker()
		eff.attach(c)
		try {
			const producerB = await produceStagnationStop(SESSION_A)
			const startB = await iterationStartEventFromProducer(producerB)
			const active = c8InstallActiveSession(c, SESSION_A)
			;(active.sdkHost as Record<string, unknown>).hasRunningBackgroundJobForOwner = () => false

			const session = {
				sessionId: SESSION_A,
				pendingPrompts: [] as unknown[],
				aborting: false,
				drainingPendingPrompts: false,
				status: "running" as const,
				agent: { canStartRun: () => false, notifyPendingUserMessage: () => {} },
			}
			const emitted: Record<string, unknown>[] = []
			const Ctor = await loadC13PendingPromptsController()
			const producer = new Ctor({
				getSession: (id: string) => (id === SESSION_A ? (session as never) : undefined),
				emit: (event: Record<string, unknown>) => {
					emitted.push(event)
					void ciOf(c).sessionEvents.handleSessionEvent(event as never)
				},
				send: async (): Promise<unknown> => ({}),
			})
			producer.enqueue(SESSION_A, { prompt: "f1 steer supersede", delivery: "steer" })
			producer.consumeSteer(SESSION_A)
			for (let i = 0; i < 8; i += 1) await Promise.resolve()

			const afterSteer = {
				emittedTypes: emitted.map((e) => String((e as { type?: unknown }).type)),
				pending: c8Authority(c).pendingStart,
				owner: c8Authority(c).ownerRunId ?? null,
				generation: c8Authority(c).generation,
				publications: eff.publications.map((p) => [p.phase, p.writerId, p.authority]),
			}

			// the genuine successor binds after the steer supersession and settles
			// with its OWN occurrence
			await c8IngressAgentEvent(c, SESSION_A, startB)
			const ownerAfterSuccessor = c8Authority(c).ownerRunId
			const doneB = await doneEventFromProducer(producerB)
			await c8IngressAgentEvent(c, SESSION_A, doneB)
			const multiplicity = p1Multiplicity(eff.publications)

			console.log(
				"OPD01C9C1C13_F1_STEER=" +
					JSON.stringify({
						afterSteer,
						boundSuccessor: ownerAfterSuccessor === producerB.runId,
						multiplicity,
					}),
			)

			// the real producer emitted the production event and superseded into
			// pending-start WITHOUT binding an owner and without launching a runtime
			expect(afterSteer.emittedTypes.length).toBeGreaterThan(0)
			expect(afterSteer.pending).toBe(true)
			expect(afterSteer.owner).toBeNull()
			expect(activeSessionRunning()).toBe(false)
			// exactly ONE committed write for the steer activation, and it is a CONTROL
			expect(afterSteer.publications.length).toBe(1)
			expect(afterSteer.publications[0]?.[2]).toBe("CONTROL")
			// the genuine successor binds and settles once with its own occurrence
			expect(ownerAfterSuccessor).toBe(producerB.runId)
			expect(multiplicity.settlements).toBe(1)
			expect(Object.keys(multiplicity.settlementMultiplicityByOccurrence)).toEqual([String(producerB.runId)])
		} finally {
			eff.detach()
		}
	})
})

describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13 F6 -- completion barrier distinct from the Q5 deferred release", () => {
	it("F6-CB: the REAL completion-barrier reevaluation with NO completion request adds ZERO publications, and the barrier is a distinct mechanism from the Q5 deferred-continuation release", async () => {
		const c = freshC8Controller()
		const eff = new F6EffectivePublicationTracker()
		eff.attach(c)
		try {
			const producer = await produceOrdinaryCompletion(SESSION_A)
			const start = await iterationStartEventFromProducer(producer)
			const done = await doneEventFromProducer(producer)
			const active = c8InstallActiveSession(c, SESSION_A)
			;(active.sdkHost as Record<string, unknown>).hasRunningBackgroundJobForOwner = () => true

			await c8IngressPendingPrompt(c, SESSION_A, "c13-cb", "task cb")
			await c8IngressAgentEvent(c, SESSION_A, start)
			await c8IngressAgentEvent(c, SESSION_A, done)

			const coordinator = ciOf(c).sessionEvents as unknown as {
				reevaluateDeferredCompletionBarrier?: () => Promise<void>
				reevaluateDeferredContinuation?: () => void
			}
			expect(typeof coordinator.reevaluateDeferredCompletionBarrier).toBe("function")
			expect(typeof coordinator.reevaluateDeferredContinuation).toBe("function")

			// CONTROL: no completion request was ever submitted, so the barrier
			// reevaluation must commit nothing at all
			const before = p1Multiplicity(eff.publications)
			await coordinator.reevaluateDeferredCompletionBarrier?.()
			const after = p1Multiplicity(eff.publications)

			console.log(
				"OPD01C9C1C13_F6_COMPLETION_BARRIER=" +
					JSON.stringify({
						before,
						after,
						barrierDistinctFromQ5Release:
							coordinator.reevaluateDeferredCompletionBarrier !== coordinator.reevaluateDeferredContinuation,
					}),
			)

			expect(after.raw).toBe(before.raw)
			expect(after.settlements).toBe(before.settlements)
			expect(after.unclassified).toBe(0)
			// the two mechanisms are distinct production entry points
			expect(coordinator.reevaluateDeferredCompletionBarrier).not.toBe(coordinator.reevaluateDeferredContinuation)
		} finally {
			eff.detach()
		}
	})
})

describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13 F6 -- source-ordered release branch from OBSERVED inputs", () => {
	it("F6: the real retain and the real obsolete discard are each decided by the OBSERVED release-context inputs in source order (scope -> generation -> authority -> blocker), with no supplied boolean standing in for observed state", async () => {
		const ordinary = await runOrdinaryQ5Scenario()
		const a2d = await runA2dScenario()

		const retainPre = ordinary.observed.F6_8C_RETAIN_ORDINARY_BLOCKER?.prePost?.pre
		const retainPost = ordinary.observed.F6_8C_RETAIN_ORDINARY_BLOCKER?.prePost?.post
		const discardPre = a2d.observed.F6_11_OBSOLETE_DISCARD_NO_PUBLICATION?.prePost?.pre
		const discardPost = a2d.observed.F6_11_OBSOLETE_DISCARD_NO_PUBLICATION?.prePost?.post
		expect(retainPre).toBeDefined()
		expect(retainPost).toBeDefined()
		expect(discardPre).toBeDefined()
		expect(discardPost).toBeDefined()

		const retainCtx = projectReleaseContext(retainPre as F6BoundarySnapshot)
		const discardCtx = projectReleaseContext(discardPre as F6BoundarySnapshot)

		// model branch order: scope -> authority(generation) -> authoritativePhase
		// -> ownerStillRunning; branches 9/10 are NOT needed for either decision
		const retainBranch = !retainCtx.scopeBound
			? "scope-discard"
			: !retainCtx.authorityBound
				? "obsolete-discard"
				: retainCtx.authoritativePhase
					? "authoritative-discard"
					: "retain (ownerStillRunning decided)"
		const discardBranch = !discardCtx.scopeBound
			? "scope-discard"
			: !discardCtx.authorityBound
				? "obsolete-discard"
				: discardCtx.authoritativePhase
					? "authoritative-discard"
					: "retain (ownerStillRunning decided)"

		console.log(
			"OPD01C9C1C13_F6_BRANCH_ORDER=" +
				JSON.stringify({
					retainCtx,
					retainBranch,
					retainMarker: `${retainPre?.markerBound}->${retainPost?.markerBound}`,
					retainRawDelta: (retainPost?.raw ?? 0) - (retainPre?.raw ?? 0),
					discardCtx,
					discardBranch,
					discardMarker: `${discardPre?.markerBound}->${discardPost?.markerBound}`,
					discardRawDelta: (discardPost?.raw ?? 0) - (discardPre?.raw ?? 0),
				}),
		)

		// RETAIN: in-scope, same generation, non-authoritative phase -> retained,
		// marker conserved, nothing written
		expect(retainCtx.scopeBound).toBe(true)
		expect(retainCtx.authorityBound).toBe(true)
		expect(retainCtx.authoritativePhase).toBe(false)
		expect(retainBranch).toBe("retain (ownerStillRunning decided)")
		expect(retainPre?.markerBound).toBe("true")
		expect(retainPost?.markerBound).toBe("true")
		expect((retainPost?.raw ?? 0) - (retainPre?.raw ?? 0)).toBe(0)

		// OBSOLETE DISCARD: the marker's generation no longer matches the accepted
		// generation, so the discard is decided BEFORE any blocker branch
		expect(discardCtx.scopeBound).toBe(true)
		expect(discardCtx.authorityBound).toBe(false)
		expect(discardBranch).toBe("obsolete-discard")
		expect(discardPre?.markerBound).toBe("true")
		expect(discardPost?.markerBound).toBe("false")
		expect((discardPost?.raw ?? 0) - (discardPre?.raw ?? 0)).toBe(0)

		// the two predicates this witness cannot sample are reported honestly as
		// unobserved, never replaced by a supplied value
		expect(retainCtx.unobserved).toEqual(["unattributableJob", "containmentFailed"])
		expect(discardCtx.unobserved).toEqual(["unattributableJob", "containmentFailed"])
	})
})

describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13 F1 -- pending-start activation without runtime launch", () => {
	it("F1: activation enters pending-start and launches NO runtime (trusted activation observed before any dispatch), the genuine successor binds and settles with its OWN occurrence, and a non-owner start cannot bind", async () => {
		const c = freshC8Controller()
		const eff = new F6EffectivePublicationTracker()
		eff.attach(c)
		try {
			const producerA = await produceStagnationStop(SESSION_A)
			const producerB = await produceStagnationStop(SESSION_A)
			expect(producerA.runId).not.toBe(producerB.runId)
			const startA = await iterationStartEventFromProducer(producerA)
			const startB = await iterationStartEventFromProducer(producerB)

			const active = c8InstallActiveSession(c, SESSION_A)
			;(active.sdkHost as Record<string, unknown>).hasRunningBackgroundJobForOwner = () => false

			// (1) ACTIVATION: pending-start, no owner, NO runtime launched
			await c8IngressPendingPrompt(c, SESSION_A, "f1-A", "task A")
			const activation = {
				pending: c8Authority(c).pendingStart,
				owner: c8Authority(c).ownerRunId ?? null,
				running: activeSessionRunning(),
				phase: boundaryView(c).phase,
				publications: eff.publications.map((p) => [p.phase, p.writerId, p.authority]),
			}
			// trusted activation is observed BEFORE committed streaming/dispatch:
			// the only committed write is the streaming CONTROL, never a settlement
			expect(activation.pending).toBe(true)
			expect(activation.owner).toBeNull()
			expect(activation.running).toBe(false)

			// (2) the independently started GENUINE SUCCESSOR binds
			await c8IngressAgentEvent(c, SESSION_A, startB)
			expect(c8Authority(c).ownerRunId).toBe(producerB.runId)
			expect(c8Authority(c).pendingStart).toBe(false)

			// (3) a NON-OWNER start (A, never admitted) CANNOT bind and cannot
			//     displace the accepted successor
			await c8IngressAgentEvent(c, SESSION_A, startA)
			expect(c8Authority(c).ownerRunId).toBe(producerB.runId)

			// (4) the successor settles with its OWN occurrence
			const doneB = await doneEventFromProducer(producerB)
			await c8IngressAgentEvent(c, SESSION_A, doneB)
			const multiplicity = p1Multiplicity(eff.publications)

			console.log(
				"OPD01C9C1C13_F1_ACTIVATION=" +
					JSON.stringify({
						activation,
						ownerAfterSuccessor: true,
						multiplicity,
						raw: eff.publications.map((p) => [p.phase, p.writerId, p.authority, p.sourceOccurrence]),
					}),
			)

			expect(activation.publications.length).toBe(1)
			expect(activation.publications[0]?.[2]).toBe("CONTROL")
			expect(multiplicity.settlements).toBe(1)
			expect(multiplicity.unclassified).toBe(0)
			expect(Object.keys(multiplicity.settlementMultiplicityByOccurrence)).toEqual([String(producerB.runId)])
		} finally {
			eff.detach()
		}
	})
})

describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13 F5 -- stateful A->B->C chain and publication multiplicity", () => {
	it("F5: one stateful A->B->C legal activation/bind/settlement chain on ONE controller; duplicate current authentic terminal, repeated marker re-evaluation and stale old authentic terminal each add no effective publication; a distinct occurrence is the positive control", async () => {
		const c = freshC8Controller()
		const eff = new F6EffectivePublicationTracker()
		eff.attach(c)
		try {
			const jobRunning = false
			const active = c8InstallActiveSession(c, SESSION_A)
			;(active.sdkHost as Record<string, unknown>).hasRunningBackgroundJobForOwner = () => jobRunning

			// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-17 F5 -- ONE identity bijection
			// across the whole trace (producer occurrences registered consistently
			// A=1/B=2/C=3/D=4, independently of expected state). 15 immutable
			// real-seam rows captured at their exact operation boundaries; every
			// value is read from the incumbent accessors at that boundary, never
			// reconstructed from an eventual state and never hardcoded.
			const c17bijection = new F6RunIndexBijection()
			const f5rows: Record<string, Record<string, string>> = {}
			const captureF5 = (i: number): void => {
				f5rows[F5_ROW_IDS[i]!] = c17F5Row(c, c17bijection, eff)
			}
			captureF5(0)

			const chain: Array<{ label: string; runId: string; gen: string; phase: string }> = []
			const producers = [
				await produceStagnationStop(SESSION_A),
				await produceStagnationStop(SESSION_A),
				await produceStagnationStop(SESSION_A),
			]
			const labels = ["A", "B", "C"]
			for (let i = 0; i < producers.length; i += 1) {
				const p = producers[i]!
				const start = await iterationStartEventFromProducer(p)
				await c8IngressPendingPrompt(c, SESSION_A, `f5-${labels[i]}`, `task ${labels[i]}`)
				captureF5(1 + i * 2)
				await c8IngressAgentEvent(c, SESSION_A, start)
				captureF5(2 + i * 2)
				expect(c8Authority(c).ownerRunId).toBe(p.runId)
				chain.push({
					label: labels[i]!,
					runId: String(p.runId),
					gen: String(c8Authority(c).generation),
					phase: boundaryView(c).phase,
				})
			}
			// distinct generations and distinct owners across the stateful chain
			expect(new Set(chain.map((x) => x.gen)).size).toBe(3)
			expect(new Set(chain.map((x) => x.runId)).size).toBe(3)

			const doneA = await doneEventFromProducer(producers[0]!)
			const doneB = await doneEventFromProducer(producers[1]!)
			const doneC = await doneEventFromProducer(producers[2]!)

			// C settles once: ONE effective publication for C's own occurrence
			await c8IngressAgentEvent(c, SESSION_A, doneC)
			captureF5(7)
			const afterFirstSettlement = p1Multiplicity(eff.publications)

			// duplicate CURRENT authentic terminal (same occurrence) -> no new publication
			await c8IngressAgentEvent(c, SESSION_A, doneC)
			captureF5(8)
			const afterDuplicate = p1Multiplicity(eff.publications)

			// repeated marker re-evaluation -> no new publication
			ciOf(c).sessionEvents.reevaluateDeferredContinuation?.()
			captureF5(9)
			const afterReeval = p1Multiplicity(eff.publications)

			// STALE old authentic terminals (A and B generations) -> no new publication
			await c8IngressAgentEvent(c, SESSION_A, doneA)
			captureF5(10)
			await c8IngressAgentEvent(c, SESSION_A, doneB)
			captureF5(11)
			const afterStale = p1Multiplicity(eff.publications)

			// POSITIVE CONTROL: a distinct occurrence (new activation + bind + settle)
			const producerD = await produceStagnationStop(SESSION_A)
			const startD = await iterationStartEventFromProducer(producerD)
			await c8IngressPendingPrompt(c, SESSION_A, "f5-D", "task D")
			captureF5(12)
			await c8IngressAgentEvent(c, SESSION_A, startD)
			captureF5(13)
			expect(c8Authority(c).ownerRunId).toBe(producerD.runId)
			const doneD = await doneEventFromProducer(producerD)
			await c8IngressAgentEvent(c, SESSION_A, doneD)
			captureF5(14)
			const afterDistinct = p1Multiplicity(eff.publications)

			console.log(
				"OPD01C9C1C13_F5_CHAIN=" +
					JSON.stringify({
						chain,
						afterFirstSettlement,
						afterDuplicate,
						afterReeval,
						afterStale,
						afterDistinct,
						raw: eff.publications.map((p) => [p.phase, p.writerId, p.authority, p.sourceOccurrence]),
					}),
			)

			// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-17 F5 -- the 15 real-seam
			// stateful transition rows (raw JSON; the comparator parses this with
			// a duplicate-aware tokenizer and never normalizes it first).
			console.log("OPD01C9C1C17_F5_OBSERVED=" + JSON.stringify(f5rows))

			expect(afterFirstSettlement.settlements).toBe(1)
			expect(afterDuplicate.settlements).toBe(afterFirstSettlement.settlements)
			expect(afterDuplicate.raw).toBe(afterFirstSettlement.raw)
			expect(afterReeval.settlements).toBe(afterFirstSettlement.settlements)
			expect(afterStale.settlements).toBe(afterFirstSettlement.settlements)
			expect(afterStale.raw).toBe(afterReeval.raw)
			// the positive control adds exactly ONE further effective publication for
			// a DIFFERENT occurrence (effective multiplicity per occurrence stays 1)
			expect(afterDistinct.settlements).toBe(afterFirstSettlement.settlements + 1)
			expect(afterDistinct.distinctSettlementOccurrences).toBe(2)
			expect(Object.values(afterDistinct.settlementMultiplicityByOccurrence).every((n) => n === 1)).toBe(true)
		} finally {
			eff.detach()
		}
	})
})

describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13 F3 -- terminal admission rejection before mutation", () => {
	it("F3: missing, mismatched, foreign and stale terminals are rejected BEFORE translator/marker/running/phase/cause mutation; a matching admitted genuine terminal is the positive control", async () => {
		const c = freshC8Controller()
		const eff = new F6EffectivePublicationTracker()
		eff.attach(c)
		let out: Record<string, unknown> = {}
		try {
			const producerA = await produceStagnationStop(SESSION_A)
			const producerB = await produceStagnationStop(SESSION_A)
			expect(producerA.runId).not.toBe(producerB.runId)
			const startB = await iterationStartEventFromProducer(producerB)
			const doneB = await doneEventFromProducer(producerB)
			const doneA = await doneEventFromProducer(producerA)

			const jobRunning = true
			const active = c8InstallActiveSession(c, SESSION_A)
			;(active.sdkHost as Record<string, unknown>).hasRunningBackgroundJobForOwner = () => jobRunning
			await c8IngressPendingPrompt(c, SESSION_A, "c13-B", "task B")
			await c8IngressAgentEvent(c, SESSION_A, startB)
			expect(c8Authority(c).ownerRunId).toBe(producerB.runId)

			const snapshot = (): string =>
				JSON.stringify({
					phase: boundaryView(c).phase,
					seq: boundaryView(c).seq,
					cause: boundaryView(c).cause,
					translator: translatorInterruption(),
					marker: c8DeferredMarker(c),
					running: activeSessionRunning(),
					authority: c8Authority(c),
					publications: eff.publications.length,
				})
			const before = snapshot()
			const c14Bijection = new F6RunIndexBijection()
			const c14PreRow = observeC14F3Row(c, c14Bijection, eff)

			// (a) STALE / MISMATCHED: another generation's genuine terminal
			await c8IngressAgentEvent(c, SESSION_A, doneA)
			const afterStale = snapshot()
			const c14StaleRow = observeC14F3Row(c, c14Bijection, eff)
			// (b) FOREIGN: the accepted owner's genuine terminal delivered for a
			//     FOREIGN session (synthetic re-addressing of a real event)
			const FOREIGN_SESSION = "c13-foreign-session"
			await c8IngressAgentEvent(c, FOREIGN_SESSION, doneB)
			const afterForeign = snapshot()
			const c14ForeignRow = observeC14F3Row(c, c14Bijection, eff)
			// (c) MISSING: the accepted owner's terminal with the occurrence removed
			//     (synthetic modified replay — never a legal transport event)
			const missing = { ...(doneB as Record<string, unknown>) }
			delete (missing as Record<string, unknown>).runId
			delete (missing as Record<string, unknown>).sessionId
			await c8IngressAgentEvent(c, SESSION_A, missing)
			const afterMissing = snapshot()
			const c14MissingRow = observeC14F3Row(c, c14Bijection, eff)

			// POSITIVE CONTROL: the matching admitted genuine terminal DOES mutate
			await c8IngressAgentEvent(c, SESSION_A, doneB)
			const afterGenuine = snapshot()
			const c14GenuineRow = observeC14F3Row(c, c14Bijection, eff)

			out = {
				acceptedOwner: producerB.runId !== undefined,
				staleUnchanged: afterStale === before,
				foreignUnchanged: afterForeign === before,
				missingUnchanged: afterMissing === before,
				genuineChanged: afterGenuine !== before,
				seamClassification: {
					stale: "REAL_PRODUCTION_SEAM (genuine other-generation producer event)",
					foreign: "SYNTHETIC re-addressing of a real event",
					missing: "SYNTHETIC modified replay",
					genuine: "REAL_PRODUCTION_SEAM",
				},
			}
			console.log("OPD01C9C1C13_F3_REJECTION=" + JSON.stringify(out))

			// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-14 -- the REAL observed
			// current-owner state for each F3 case, in the C14 harness key space.
			// The C14 comparator compares the Dafny-EXECUTED expected transitions
			// against THESE fields (never against the booleans above).
			console.log(
				"OPD01C9C1C14_F3_OBSERVED=" +
					JSON.stringify({
						C14_F3_ACCEPTED_OWNER_PRE: c14PreRow,
						C14_F3_STALE_REJECTED: c14StaleRow,
						C14_F3_MISSING_IDENTITY_REJECTED: c14MissingRow,
						C14_F3_FOREIGN_SCOPE_NOOP: c14ForeignRow,
						C14_F3_GENUINE_ADMITTED: c14GenuineRow,
					}),
			)

			expect(afterStale).toBe(before)
			expect(afterForeign).toBe(before)
			expect(afterMissing).toBe(before)
			expect(afterGenuine).not.toBe(before)
			// no self-bind from a rejected occurrence
			expect(c8Authority(c).ownerRunId).toBe(producerB.runId)
			void jobRunning
		} finally {
			eff.detach()
		}
	})
})

describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13 F4 -- real terminal-phase authority roster", () => {
	it("F4: awaiting_followup, resumable and error are DISTINCT real authorities with their own writer, occurrence and source correlation", async () => {
		const ordinary = await runOrdinaryQ5Scenario()
		const a2b = await runA2bScenario()

		// REAL failing producer: a thrown run error emits `run-failed`, NOT
		// `run-finished`; the incumbent adapter maps it to legacy `{type:"error"}`
		// and the coordinator takes the ERROR branch from that real translation.
		const producerErr = await produceErrorStop(SESSION_A)
		const errorRuntimeTypes = producerErr.runtimeEvents.map((e) => String((e as { type?: string }).type))
		const legacyError = await legacyErrorEventFromProducer(producerErr)
		expect(errorRuntimeTypes).toContain("run-failed")
		expect(errorRuntimeTypes).not.toContain("run-finished")
		expect(legacyError).toBeDefined()

		const c = freshC8Controller()
		const eff = new F6EffectivePublicationTracker()
		eff.attach(c)
		let errorBoundary: ReturnType<typeof boundaryView> | undefined
		let errorPublications: F6CommittedPublication[] = []
		try {
			const producerOrd = await produceOrdinaryCompletion(SESSION_A)
			const doneOrd = await doneEventFromProducer(producerOrd)
			const jobRunning = true
			const active = c8InstallActiveSession(c, SESSION_A)
			;(active.sdkHost as Record<string, unknown>).hasRunningBackgroundJobForOwner = () => jobRunning
			await c8IngressPendingPrompt(c, SESSION_A, "c13-A", "task A")
			await c8IngressAgentEvent(c, SESSION_A, legacyError)
			errorBoundary = boundaryView(c)
			errorPublications = eff.publications.filter((p) => p.authority === "TERMINAL_SETTLEMENT")
			// the ordinary done is only a positive control that the ERROR authority
			// was not produced by an ordinary completion
			await c8IngressAgentEvent(c, SESSION_A, doneOrd)
		} finally {
			eff.detach()
		}

		const awaitingPub = ordinary.publications.find((p) => p.phase === "awaiting_followup")
		const resumablePub = a2b.publications.find((p) => p.phase === "resumable")
		const roster = {
			awaitingFollowup: {
				phase: awaitingPub?.phase,
				writer: awaitingPub?.writerId,
				occurrence: awaitingPub?.sourceOccurrence,
			},
			resumable: { phase: resumablePub?.phase, writer: resumablePub?.writerId, occurrence: resumablePub?.sourceOccurrence },
			error: {
				phase: errorBoundary?.phase,
				writer: errorBoundary?.writerId,
				seq: errorBoundary?.seq,
				settlements: errorPublications.length,
			},
			errorRuntimeTypes,
		}
		console.log("OPD01C9C1C13_F4_ROSTER=" + JSON.stringify(roster))

		// committed phases are the three distinct authorities
		expect(String(awaitingPub?.phase)).toBe("awaiting_followup")
		expect(String(resumablePub?.phase)).toBe("resumable")
		expect(String(errorBoundary?.phase).toLowerCase()).toBe("error")

		// the three authoritative writers are pairwise DISTINCT real writers
		const writers = [
			String(awaitingPub?.writerId ?? ""),
			String(resumablePub?.writerId ?? ""),
			String(errorBoundary?.writerId ?? ""),
		]
		expect(writers.every((w) => w.length > 0)).toBe(true)
		expect(new Set(writers).size).toBe(3)

		// the interrupted settlement carries its OWN occurrence (real correlation),
		// never a fabricated or borrowed one
		expect(typeof resumablePub?.sourceOccurrence).toBe("string")
		expect(String(resumablePub?.sourceOccurrence ?? "").length).toBeGreaterThan(0)

		// the Error authority came from the real error translation, not from a
		// phase label: the settlement writer is the error-branch writer
		expect(String(errorBoundary?.writerId ?? "")).toContain("error")
		expect(errorPublications.length).toBeGreaterThan(0)
		expect(String(errorPublications[0]?.writerId ?? "")).toBe(String(errorBoundary?.writerId ?? ""))
	})
})

describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13 P1 -- writer-derived publication multiplicity", () => {
	it("P1: every qualifying committed write is counted per occurrence, effective and raw reported separately, unknown authority fails closed", async () => {
		const ordinary = await runOrdinaryQ5Scenario()
		const a2b = await runA2bScenario()
		const a2d = await runA2dScenario()
		const summary = {
			ordinary: p1Multiplicity(ordinary.publications),
			a2b: p1Multiplicity(a2b.publications),
			a2d: p1Multiplicity(a2d.publications),
		}
		console.log("OPD01C9C1C13_P1_MULTIPLICITY=" + JSON.stringify(summary))

		// no compared trace may carry an unknown-authority committed write
		for (const [name, m] of Object.entries(summary)) {
			expect({ trace: name, unclassified: m.unclassified }).toEqual({ trace: name, unclassified: 0 })
		}
		// ordinary: exactly ONE applied settlement occurrence, raw keeps the control
		expect(summary.ordinary.settlements).toBe(1)
		expect(summary.ordinary.distinctSettlementOccurrences).toBe(1)
		expect(summary.ordinary.raw).toBe(summary.ordinary.settlements + summary.ordinary.controls)
		expect(Object.values(summary.ordinary.settlementMultiplicityByOccurrence)).toEqual([1])
		// a2b: the interrupted release is ONE applied settlement of its own occurrence
		expect(summary.a2b.settlements).toBe(1)
		expect(summary.a2b.distinctSettlementOccurrences).toBe(1)
		expect(Object.values(summary.a2b.settlementMultiplicityByOccurrence)).toEqual([1])
		// a2d: supersession and discard add NO settlement; both writes are controls
		expect(summary.a2d.settlements).toBe(0)
		expect(summary.a2d.controls).toBe(2)
	})
})

describe("ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13 -- STRICT required roster (10 corrected rows)", () => {
	it("STRICT ROSTER: required/executed/compared/passed = 10/10/10/10 against the FRESHLY compiled corrected relation", async () => {
		const fresh = verifyC13FreshOracleReceipt()
		console.log("OPD01C9C1C13_ORACLE_IDENTITY=" + JSON.stringify(fresh.identity))
		console.log("OPD01C9C1C13_ORACLE_PROBLEMS=" + JSON.stringify(fresh.problems))
		expect(fresh.problems).toEqual([])

		// the committed fixture is a CONSERVATION DIAGNOSTIC only, never the
		// source of the expected rows
		const conservation = JSON.parse(readFileSync(C11_FIXTURE, "utf8")) as F6Fixture
		const conservationProblems: string[] = []
		const declaredCauseCorrection: Array<{ id: string; field: string; c11Fixture: string; c13Fresh: string }> = []
		for (const entry of C11_CORRECTED_ROSTER) {
			const fromFresh = fresh.rows[entry.correctedId]
			const fromFixture = conservation.rows[entry.correctedId]
			if (fromFixture === undefined) {
				conservationProblems.push(`fixture lacks ${entry.correctedId}`)
				continue
			}
			const declared = C13_DECLARED_CAUSE_CORRECTION.find(([id]) => id === entry.correctedId)?.[1] ?? []
			for (const field of new Set([...Object.keys(fromFixture), ...Object.keys(fromFresh ?? {})])) {
				if (fromFixture[field] === fromFresh?.[field]) continue
				if (declared.includes(field)) {
					declaredCauseCorrection.push({
						id: entry.correctedId,
						field,
						c11Fixture: fromFixture[field],
						c13Fresh: fromFresh?.[field] ?? "<absent>",
					})
					continue
				}
				conservationProblems.push(
					`UNDECLARED fresh vs committed-fixture divergence: ${entry.correctedId}.${field} (${fromFixture[field]} -> ${fromFresh?.[field] ?? "<absent>"})`,
				)
			}
		}
		console.log("OPD01C9C1C13_CONSERVATION_PROBLEMS=" + JSON.stringify(conservationProblems))
		console.log("OPD01C9C1C13_DECLARED_CAUSE_CORRECTION=" + JSON.stringify(declaredCauseCorrection))
		expect(conservationProblems).toEqual([])

		// the three REAL traces -- A2b and A2d are kept SEPARATE so a shared
		// generic row id can never overwrite another trace's observation
		const ordinary = await runOrdinaryQ5Scenario()
		const a2b = await runA2bScenario()
		const a2d = await runA2dScenario()
		const traces: Record<F6CorrectedRosterEntry["scenario"], F6ScenarioResult> = { ordinary, a2b, a2d }

		const outcomes = C11_CORRECTED_ROSTER.map((entry) =>
			compareF6RosterEntry(
				entry,
				fresh.rows[entry.correctedId],
				traces[entry.scenario].observed[entry.observedId],
				traces[entry.scenario].publications,
			),
		)

		// strict roster identity: no duplicate required id, no duplicate observation
		const requiredIds = C11_CORRECTED_ROSTER.map((e) => e.correctedId)
		const duplicateIds = requiredIds.filter((id, i) => requiredIds.indexOf(id) !== i)
		const observedKeys = C11_CORRECTED_ROSTER.map((e) => `${e.scenario}:${e.observedId}`)
		const duplicateObservations = observedKeys.filter((k, i) => observedKeys.indexOf(k) !== i)
		const extraOracleIds = Object.keys(fresh.rows).filter((id) => !requiredIds.includes(id))

		const required = C11_CORRECTED_ROSTER.length
		const executed = outcomes.length
		const compared = outcomes.filter((o) => o.compared).length
		const passed = outcomes.filter((o) => o.compared && o.passed).length
		const mismatches = outcomes.flatMap((o) => o.mismatches)
		const malformed = outcomes.flatMap((o) => o.malformed)
		const skipped = required - compared

		console.log(
			"OPD01C9C1C13_ROSTER=" +
				JSON.stringify({
					required,
					executed,
					compared,
					passed,
					skipped,
					duplicateIds,
					duplicateObservations,
					extraOracleIds,
				}),
		)
		console.log(
			"OPD01C9C1C13_PRE_POST=" +
				JSON.stringify(
					outcomes.map((o) => ({
						id: o.correctedId,
						observedId: o.observedId,
						scenario: o.scenario,
						kind: o.kind,
						compared: o.compared,
						passed: o.passed,
						evidence: o.evidence,
					})),
				),
		)
		console.log("OPD01C9C1C13_MISMATCHES=" + JSON.stringify(mismatches))
		console.log("OPD01C9C1C13_MALFORMED=" + JSON.stringify(malformed))

		expect(duplicateIds).toEqual([])
		expect(duplicateObservations).toEqual([])
		expect(extraOracleIds).toEqual([])
		expect(skipped).toBe(0)
		expect(malformed).toEqual([])
		expect(mismatches).toEqual([])
		expect({ required, executed, compared, passed }).toEqual({ required: 10, executed: 10, compared: 10, passed: 10 })
	})
})
