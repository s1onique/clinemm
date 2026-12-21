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

async function publicationSnapshot(): Promise<{ turnState: unknown; messageCount: number }> {
	const state = await publishedState()
	return {
		turnState: state.turnState,
		messageCount: state.clineMessages.length,
	}
}

describe("ACT-CLINEMM-OPD-01-C3-C8 — A1 admission before current-owner mutation", () => {
	it("A1a: stale identified aborted + ordinary + unidentified terminals leave a BOUND successor's translator/running/phase/seq/writer/publication untouched; duplicate delivery cannot alter that; genuine B completes with its own occurrence", async () => {
		const producerA = await produceStagnationStop(SESSION_A)
		const producerAOrdinary = await produceOrdinaryCompletion(SESSION_A)
		const producerB = await produceStagnationStop(SESSION_A)
		expect(producerA.runId).not.toBe(producerB.runId)
		expect(producerAOrdinary.runId).not.toBe(producerB.runId)
		const startB = await iterationStartEventFromProducer(producerB)
		const doneA = await doneEventFromProducer(producerA)
		const doneAOrdinary = await doneEventFromProducer(producerAOrdinary)
		const doneBNoId = await doneWithoutRunId(producerB)
		const doneB = await doneEventFromProducer(producerB)

		installActiveSession(SESSION_A)
		await ingressPendingPrompt(SESSION_A, "c8-B", "task B")
		await ingressAgentEvent(SESSION_A, startB)
		expect(boundary().phase).toBe("streaming")
		expect(authority().ownerRunId).toBe(producerB.runId)

		const before = currentOwnerSnapshot()
		const beforePublication = await publicationSnapshot()

		// ADVERSARIAL (SYNTHETIC_REAL): stale A aborted terminal while B is bound.
		await ingressAgentEvent(SESSION_A, doneA)
		expect(translatorInterruption()).toEqual({ interrupted: false, occurrence: undefined })
		expect(currentOwnerSnapshot()).toEqual(before)
		expect(await publicationSnapshot()).toEqual(beforePublication)

		// Duplicate/stale delivery remains a no-op.
		await ingressAgentEvent(SESSION_A, doneA)
		expect(currentOwnerSnapshot()).toEqual(before)
		expect(await publicationSnapshot()).toEqual(beforePublication)

		// Stale A ordinary completion while B is bound.
		await ingressAgentEvent(SESSION_A, doneAOrdinary)
		expect(currentOwnerSnapshot()).toEqual(before)
		expect(await publicationSnapshot()).toEqual(beforePublication)

		// Unidentified terminal while B is bound.
		await ingressAgentEvent(SESSION_A, doneBNoId)
		expect(currentOwnerSnapshot()).toEqual(before)

		// Genuine B terminal still completes with B's own reason and occurrence.
		await ingressAgentEvent(SESSION_A, doneB)
		const finalState = (await publishedState()).turnState as unknown as {
			phase: string
			pauseReason?: { cause?: string; sourceOccurrence?: string }
		}
		expect(finalState.phase).toBe("resumable")
		expect(finalState.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		expect(finalState.pauseReason?.sourceOccurrence).toBe(producerB.runId)
	})

	it("A1b positive control: a valid identified current terminal without own diagnostic evidence still completes with `unavailable`", async () => {
		setModelBehaviorTraceEnabled(false)
		const producerB = await produceStagnationStop(SESSION_A)
		const startB = await iterationStartEventFromProducer(producerB)
		const doneB = await doneEventFromProducer(producerB)
		installActiveSession(SESSION_A)
		await ingressPendingPrompt(SESSION_A, "c8-B", "task B")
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
})

describe("ACT-CLINEMM-OPD-01-C3-C8 — A2 deferred admission before generation stamping", () => {
	it("A2a: a stale A terminal delivered while the Q5 deferral condition holds around a BOUND B must NOT deposit/replace a marker or publish interruption state on release", async () => {
		const producerA = await produceStagnationStop(SESSION_A)
		const producerB = await produceStagnationStop(SESSION_A)
		expect(producerA.runId).not.toBe(producerB.runId)
		const startB = await iterationStartEventFromProducer(producerB)
		const doneA = await doneEventFromProducer(producerA)
		let jobRunning = true
		const active = installActiveSession(SESSION_A)
		;(active.sdkHost as Record<string, unknown>).hasRunningBackgroundJobForOwner = () => jobRunning

		await ingressPendingPrompt(SESSION_A, "c8-B", "task B")
		await ingressAgentEvent(SESSION_A, startB)
		expect(boundary().phase).toBe("streaming")
		expect(authority().ownerRunId).toBe(producerB.runId)

		const before = currentOwnerSnapshot()
		expect(before.marker).toBeUndefined()

		// ADVERSARIAL (SYNTHETIC_REAL): stale A terminal while B is bound and the
		// Q5 deferral condition (owned background job running) is TRUE.
		await ingressAgentEvent(SESSION_A, doneA)
		expect(deferredMarker()).toBeUndefined()
		expect(currentOwnerSnapshot()).toEqual(before)

		// The owned job settles: the obsolete input must not publish on release.
		jobRunning = false
		internals().sessionEvents.reevaluateDeferredContinuation?.()
		const after = boundary()
		expect(after.phase).toBe("streaming")
		expect(after.pauseReason).toBeUndefined()
		expect(after.seq).toBe((before.boundary as { seq: number }).seq)
		expect(currentOwnerSnapshot()).toEqual(before)
	})

	it("A2b positive control: a legitimate B marker deposited under B's admitted generation survives a stale A terminal and releases B's own outcome", async () => {
		const producerA = await produceStagnationStop(SESSION_A)
		const producerB = await produceStagnationStop(SESSION_A)
		const startB = await iterationStartEventFromProducer(producerB)
		const doneA = await doneEventFromProducer(producerA)
		const doneB = await doneEventFromProducer(producerB)
		let jobRunning = true
		const active = installActiveSession(SESSION_A)
		;(active.sdkHost as Record<string, unknown>).hasRunningBackgroundJobForOwner = () => jobRunning

		await ingressPendingPrompt(SESSION_A, "c8-B", "task B")
		await ingressAgentEvent(SESSION_A, startB)
		// B's own interrupted terminal is deferred by the running owned job.
		await ingressAgentEvent(SESSION_A, doneB)
		const markerAfterB = deferredMarker()
		expect(markerAfterB).toBeDefined()
		expect(markerAfterB?.ownerGeneration).toBe(authority().generation)
		expect(markerAfterB?.interrupted).toBe(true)
		expect(markerAfterB?.interruptionOccurrence).toBe(producerB.runId)

		// Stale A terminal must not replace or mutate B's legitimate marker.
		await ingressAgentEvent(SESSION_A, doneA)
		expect(deferredMarker()).toEqual(markerAfterB)

		// Release: B's own interruption publishes B's own reason/occurrence.
		jobRunning = false
		internals().sessionEvents.reevaluateDeferredContinuation?.()
		const state = (await publishedState()).turnState as unknown as {
			phase: string
			pauseReason?: { cause?: string; sourceOccurrence?: string }
		}
		expect(state.phase).toBe("resumable")
		expect(state.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		expect(state.pauseReason?.sourceOccurrence).toBe(producerB.runId)
	})

	it("A2c: during a pending-start interval (no accepted occurrence) a terminal under the deferral condition deposits no marker that could later adopt that generation; release stays a no-op", async () => {
		const producerA = await produceStagnationStop(SESSION_A)
		const doneA = await doneEventFromProducer(producerA)
		let jobRunning = true
		const active = installActiveSession(SESSION_A)
		;(active.sdkHost as Record<string, unknown>).hasRunningBackgroundJobForOwner = () => jobRunning

		await ingressPendingPrompt(SESSION_A, "c8-B", "task B pending start")
		expect(authority().pendingStart).toBe(true)
		expect(authority().ownerRunId).toBeUndefined()
		const before = currentOwnerSnapshot()
		expect(before.marker).toBeUndefined()

		// ADVERSARIAL (SYNTHETIC_REAL): terminal during pending-start under the deferral condition.
		await ingressAgentEvent(SESSION_A, doneA)
		expect(deferredMarker()).toBeUndefined()
		expect(currentOwnerSnapshot()).toEqual(before)

		jobRunning = false
		internals().sessionEvents.reevaluateDeferredContinuation?.()
		const after = boundary()
		expect(after.phase).toBe("streaming")
		expect(after.pauseReason).toBeUndefined()
		expect(after.seq).toBe((before.boundary as { seq: number }).seq)
	})

	it("A2d carried-forward C7 T3: an obsolete pre-existing A marker is discarded on release after B supersedes; B stays streaming", async () => {
		const producerA = await produceStagnationStop(SESSION_A)
		const startA = await iterationStartEventFromProducer(producerA)
		const doneA = await doneEventFromProducer(producerA)
		let jobRunning = true
		const active = installActiveSession(SESSION_A)
		;(active.sdkHost as Record<string, unknown>).hasRunningBackgroundJobForOwner = () => jobRunning

		await ingressPendingPrompt(SESSION_A, "c8-A", "task A")
		await ingressAgentEvent(SESSION_A, startA)
		await ingressAgentEvent(SESSION_A, doneA)
		const markerA = deferredMarker()
		expect(markerA).toBeDefined()
		expect(markerA?.interruptionOccurrence).toBe(producerA.runId)

		await ingressPendingPrompt(SESSION_A, "c8-B", "task B supersedes A")
		const beforeRelease = boundary()
		expect(beforeRelease.phase).toBe("streaming")

		jobRunning = false
		internals().sessionEvents.reevaluateDeferredContinuation?.()
		const afterObsoleteRelease = boundary()
		expect(afterObsoleteRelease.phase).toBe("streaming")
		expect(afterObsoleteRelease.pauseReason).toBeUndefined()
		expect(afterObsoleteRelease.seq).toBe(beforeRelease.seq)
		expect(deferredMarker()).toBeUndefined()
	})
})

describe("ACT-CLINEMM-OPD-01-C3-C8 — A3 multi-occurrence owner adoption", () => {
	it("A3a genuine-order control: A→B→pending C — the displaced immediate predecessor B cannot acquire C's pending authority; authentic C start binds and completes with C's own outcome", async () => {
		const producerA = await produceStagnationStop(SESSION_A)
		const producerB = await produceStagnationStop(SESSION_A)
		const producerC = await produceStagnationStop(SESSION_A)
		expect(new Set([producerA.runId, producerB.runId, producerC.runId]).size).toBe(3)
		const startA = await iterationStartEventFromProducer(producerA)
		const startB = await iterationStartEventFromProducer(producerB)
		const startC = await iterationStartEventFromProducer(producerC)
		const doneB = await doneEventFromProducer(producerB)
		const doneC = await doneEventFromProducer(producerC)

		installActiveSession(SESSION_A)
		// A accepted and bound.
		await ingressPendingPrompt(SESSION_A, "c8-A", "task A")
		await ingressAgentEvent(SESSION_A, startA)
		expect(authority().ownerRunId).toBe(producerA.runId)
		// B supersedes and binds.
		await ingressPendingPrompt(SESSION_A, "c8-B", "task B supersedes A")
		await ingressAgentEvent(SESSION_A, startB)
		expect(authority().ownerRunId).toBe(producerB.runId)
		// C supersedes into pending-start.
		await ingressPendingPrompt(SESSION_A, "c8-C", "task C supersedes B")
		expect(authority().pendingStart).toBe(true)
		expect(authority().ownerRunId).toBeUndefined()
		const before = currentOwnerSnapshot()

		// Displaced immediate predecessor B (delayed start + terminal) is rejected.
		await ingressAgentEvent(SESSION_A, startB)
		expect(authority()).toEqual(before.authority)
		await ingressAgentEvent(SESSION_A, doneB)
		expect(currentOwnerSnapshot()).toEqual(before)

		// Authentic C start + terminal completes with C's own outcome.
		await ingressAgentEvent(SESSION_A, startC)
		expect(authority().ownerRunId).toBe(producerC.runId)
		await ingressAgentEvent(SESSION_A, doneC)
		const state = (await publishedState()).turnState as unknown as {
			phase: string
			pauseReason?: { cause?: string; sourceOccurrence?: string }
		}
		expect(state.phase).toBe("resumable")
		expect(state.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		expect(state.pauseReason?.sourceOccurrence).toBe(producerC.runId)
	})

	it("A3b genuine-order control: two successive supersessions before ANY start binds — authentic C start binds and completes", async () => {
		const producerC = await produceStagnationStop(SESSION_A)
		const startC = await iterationStartEventFromProducer(producerC)
		const doneC = await doneEventFromProducer(producerC)

		installActiveSession(SESSION_A)
		await ingressPendingPrompt(SESSION_A, "c8-A", "task A")
		await ingressPendingPrompt(SESSION_A, "c8-B", "task B")
		await ingressPendingPrompt(SESSION_A, "c8-C", "task C")
		expect(authority().pendingStart).toBe(true)
		expect(authority().ownerRunId).toBeUndefined()

		// Authentic C start binds and its terminal completes.
		await ingressAgentEvent(SESSION_A, startC)
		expect(authority().ownerRunId).toBe(producerC.runId)
		await ingressAgentEvent(SESSION_A, doneC)
		const state = (await publishedState()).turnState as unknown as {
			phase: string
			pauseReason?: { cause?: string; sourceOccurrence?: string }
		}
		expect(state.phase).toBe("resumable")
		expect(state.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		expect(state.pauseReason?.sourceOccurrence).toBe(producerC.runId)
	})

	it("A3-excl executed control at the genuine producer boundary: a real runtime emits an occurrence's iteration_start ONLY while that occurrence is its current run; a successor's turn-started is emitted only after the predecessor's run finished; the event snapshot identity equals the producer's live snapshot identity", async () => {
		const sessionId = SESSION_A
		const runtimeEvents: AgentRuntimeEvent[] = []
		const liveSnapshotsAtTurnStarted: Array<{ eventRunId: unknown; liveRunId: unknown; liveStatus: unknown }> = []
		const runtime = new AgentRuntime({
			model: new ScriptedModel([finishRound, finishRound]),
			tools: [inspectTool],
			sessionId,
			modelBehaviorTraceSink,
		})
		runtime.subscribe((event) => {
			const runtimeEvent = event as unknown as AgentRuntimeEvent
			runtimeEvents.push(runtimeEvent)
			if (runtimeEvent.type === "turn-started") {
				const live = runtime.snapshot() as unknown as { runId?: unknown; status?: unknown }
				liveSnapshotsAtTurnStarted.push({
					eventRunId: (runtimeEvent.snapshot as { runId?: unknown }).runId,
					liveRunId: live.runId,
					liveStatus: live.status,
				})
			}
		})
		// Two sequential runs on ONE runtime (the production shape: one active run).
		const runA = await runtime.run("first run")
		const runB = await runtime.run("second run")
		expect(runA.runId).not.toBe(runB.runId)
		const runIdA = runA.runId
		const runIdB = runB.runId

		// Translate with the REAL adapter to the coordinator's ingress vocabulary.
		const Adapter = await loadRuntimeEventAdapter()
		const adapter = new Adapter()
		const translated = runtimeEvents.flatMap((runtimeEvent) =>
			(adapter.translate(runtimeEvent as never) as Array<Record<string, unknown>>).map((legacy) => ({
				runtimeType: runtimeEvent.type as string,
				legacy,
			})),
		)
		const startIndexes = translated
			.map((entry, index) => ({ entry, index }))
			.filter(({ entry }) => entry.legacy.type === "iteration_start")
		const runAStartIndexes = startIndexes.filter(({ entry }) => entry.legacy.runId === runIdA)
		const runBStartIndexes = startIndexes.filter(({ entry }) => entry.legacy.runId === runIdB)
		expect(runAStartIndexes.length).toBeGreaterThan(0)
		expect(runBStartIndexes.length).toBeGreaterThan(0)
		// (1) The producer never emits run A's iteration_start after run B started.
		const firstRunBStart = translated.findIndex(
			(entry) => entry.runtimeType === "turn-started" && (entry.legacy as { runId?: unknown }).runId === runIdB,
		)
		const lastRunAStart = runAStartIndexes[runAStartIndexes.length - 1].index
		expect(firstRunBStart).toBeGreaterThan(lastRunAStart)
		// (2) Every iteration_start carries the producer's OWN live run identity at
		// emission time (status running) — the identity is not inferred.
		expect(liveSnapshotsAtTurnStarted.length).toBeGreaterThanOrEqual(2)
		for (const snapshotAtStart of liveSnapshotsAtTurnStarted) {
			expect(snapshotAtStart.liveRunId).toBe(snapshotAtStart.eventRunId)
			expect(snapshotAtStart.liveStatus).toBe("running")
		}
	})

	it("A3c positive control: a legitimate repeated iteration_start for the SAME bound run stays valid; its terminal applies", async () => {
		const producerB = await produceStagnationStop(SESSION_A)
		const startB = await iterationStartEventFromProducer(producerB)
		const doneB = await doneEventFromProducer(producerB)
		installActiveSession(SESSION_A)
		await ingressPendingPrompt(SESSION_A, "c8-B", "task B")
		await ingressAgentEvent(SESSION_A, startB)
		await ingressAgentEvent(SESSION_A, startB)
		expect(boundary().phase).toBe("streaming")
		expect(authority().ownerRunId).toBe(producerB.runId)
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
