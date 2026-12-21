/**
 * ACT-CLINEMM-OPD-01-C3-C9 — FROZEN-SUBJECT EXECUTABLE CORRESPONDENCE.
 *
 * The two pending executable evidence controls for the frozen C8 subject:
 *
 *   E1  A3 transport and activation premise (P0). Exercises the REAL
 *       subscription -> RuntimeEventAdapter -> controller ingress path with a
 *       single real AgentRuntime driven A->B->C; observes the activation
 *       (pending_prompt_submitted -> supersede) BEFORE the authentic start
 *       binds, records the accepted-owner snapshots across the pending interval,
 *       and shows the producer never emits an occurrence's start after it
 *       finished. The direct coordinator-injection older-start RED (C8 A3) is a
 *       SYNTHETIC adversarial result, transport-excluded on this route.
 *
 *   E2  A2c isolated necessity (P1). A FRESH independently constructed
 *       Controller/session establishes the pending-start precondition without
 *       any prior case state, and observes the stale terminal actually being
 *       delivered while the Q5 deferral condition holds.
 *
 * EVIDENCE CLASSIFICATION (honest):
 *   - CONTROLLER: real `SdkController` (`Controller`); only the VSCode external
 *     boundary is mocked (same proven mock set as C3-C5/C7/C8 fixtures). Fresh
 *     Controller instances are used per witness so the coordinator's accepted
 *     owner / generation / deferred marker start from TRUE default state.
 *   - PRODUCER: real `AgentRuntime`; only the model transport is scripted.
 *   - INGRESS: real `RuntimeEventAdapter` translations of the producer events;
 *     the E1 witness delivers them synchronously from the runtime `subscribe`
 *     callback (the production `onSessionEvent` shape).
 *   - SYNTHETIC_REAL / REAL_PRODUCTION_SEAM; NOT LIVE.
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

const SESSION_A = "1797838912001_opdc9A"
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

async function doneEventFromProducer(producer: ProducerResult): Promise<Record<string, unknown>> {
	const Adapter = await loadRuntimeEventAdapter()
	const adapter = new Adapter()
	let done: Record<string, unknown> | undefined
	for (const event of producer.runtimeEvents) {
		if (event.type !== "run-finished") continue
		for (const legacy of adapter.translate(event as never)) {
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
		for (const legacy of adapter.translate(event as never)) {
			if (legacy.type === "iteration_start") return legacy
		}
	}
	throw new Error("the producer emitted no translatable turn-started event")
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

function ci(controller: Controller): ControllerInternals {
	return controller as unknown as ControllerInternals
}

/** A FRESH, independently constructed Controller with TRUE default coordinator state. */
function freshController(): Controller {
	return new Controller(makeStubContext())
}

function installActiveSession(controller: Controller, sessionId: string): Record<string, unknown> {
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
	ci(controller).sessions.activeSession = activeSession
	return activeSession
}

function publishedState(controller: Controller): Promise<ExtensionState> {
	return controller.getStateToPostToWebview()
}

async function ingressAgentEvent(controller: Controller, sessionId: string, event: Record<string, unknown>): Promise<void> {
	await ci(controller).sessionEvents.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId, event: event as never },
	} as never)
}

async function ingressPendingPrompt(controller: Controller, sessionId: string, id: string, prompt: string): Promise<void> {
	await ci(controller).sessionEvents.handleSessionEvent({
		type: "pending_prompt_submitted",
		payload: { sessionId, id, prompt },
	} as never)
}

function boundary(controller: Controller): { phase: string; pauseReason?: any; seq: number; writerId: string | undefined } {
	const t = ci(controller).turnStateTracker.get() as { phase: string; pauseReason?: unknown; seq: number }
	return {
		phase: t.phase,
		pauseReason: t.pauseReason,
		seq: t.seq,
		writerId: ci(controller).turnStateTracker.currentWriterId,
	}
}

function translatorInterruption(controller: Controller): { interrupted: boolean; occurrence: string | undefined } {
	return {
		interrupted: ci(controller).messageTranslatorState.wasTurnInterrupted(),
		occurrence: ci(controller).messageTranslatorState.turnInterruptedOccurrence(),
	}
}

function authority(controller: Controller): {
	ownerRunId: string | undefined
	pendingStart: boolean
	generation: number
	displacedRunId: string | undefined
} {
	const coordinator = ci(controller).sessionEvents as unknown as {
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

function deferredMarker(controller: Controller):
	| {
			sessionId: string
			interrupted: boolean
			interruptionOccurrence: string | undefined
			ownerGeneration: number
			epoch: number
	  }
	| undefined {
	const coordinator = ci(controller).sessionEvents as unknown as {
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

function activeSessionRunning(controller: Controller): boolean {
	return ci(controller).sessions.activeSession?.isRunning === true
}

function currentOwnerSnapshot(controller: Controller): Record<string, unknown> {
	return {
		boundary: boundary(controller),
		translator: translatorInterruption(controller),
		running: activeSessionRunning(controller),
		authority: authority(controller),
		marker: deferredMarker(controller),
	}
}

async function publicationSnapshot(controller: Controller): Promise<{ turnState: unknown; messageCount: number }> {
	const state = await publishedState(controller)
	return { turnState: state.turnState, messageCount: state.clineMessages.length }
}

beforeAll(async () => {
	isolatedHomeDir = mkdtempSync(join(tmpdir(), "opd01c3c9-"))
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
	_resetSdkAbortCauseRetention()
	setSdkAbortCauseRecordProvider(() => getModelBehaviorTraceRecorder().getRecords())
	setModelBehaviorTraceEnabled(true)
})

describe("ACT-CLINEMM-OPD-01-C3-C9 — E1 A3 transport and activation premise (REAL_PRODUCTION_SEAM)", () => {
	it("E1: a single real runtime driven A→B→C through the REAL subscribe→adapter→ingress path: activation (pending_prompt_submitted) supersedes BEFORE the authentic start binds, the accepted owner tracks the producer's live run identity, and the producer never emits an occurrence's start after it finished", async () => {
		const c = freshController()
		installActiveSession(c, SESSION_A)

		// One real runtime, three sequential runs. A and B complete ordinarily; C
		// drives the REAL stagnation authority so its terminal carries C's own
		// occurrence and diagnostic reason.
		const steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent>> = [finishRound, finishRound]
		for (let i = 0; i < 40; i += 1) steps.push(inspectRound(`c9-call-${i}`, "read_files"))
		steps.push(finishRound)
		const runtime = new AgentRuntime({
			model: new ScriptedModel(steps),
			tools: [inspectTool],
			sessionId: SESSION_A,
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

		const liveSnapshotsAtTurnStarted: Array<{ eventRunId: unknown; liveRunId: unknown; liveStatus: unknown }> = []
		const timeline: string[] = []
		const delivered: string[] = []
		const iterationStarts: Record<string, Record<string, unknown>> = {}
		const inflight: Promise<void>[] = []
		const adapter = new (await loadRuntimeEventAdapter())()
		runtime.subscribe((event) => {
			const rt = event as unknown as AgentRuntimeEvent
			if (rt.type === "turn-started") {
				const live = runtime.snapshot() as unknown as { runId?: unknown; status?: unknown }
				const eventRunId = (rt.snapshot as { runId?: unknown }).runId
				liveSnapshotsAtTurnStarted.push({ eventRunId, liveRunId: live.runId, liveStatus: live.status })
				timeline.push(`emit:turn-started:${String(eventRunId)}`)
			}
			for (const legacy of adapter.translate(rt as never)) {
				const type = legacy.type
				if (type === "iteration_start" || type === "done") {
					delivered.push(`${type}:${String((legacy as { runId?: unknown }).runId ?? "<none>")}`)
					if (type === "iteration_start" && typeof (legacy as { runId?: unknown }).runId === "string") {
						iterationStarts[(legacy as { runId: string }).runId] = legacy
					}
					// Production `onSessionEvent` shape: deliver synchronously at emit.
					inflight.push(ingressAgentEvent(c, SESSION_A, legacy))
				}
			}
		})

		const activations = ["c9-A", "c9-B", "c9-C"]
		const interim: Array<ReturnType<typeof authority>> = []
		const bound: Array<ReturnType<typeof authority>> = []
		const runs: Array<{ runId: string }> = []
		const activationTimelineIndex: number[] = []
		for (let i = 0; i < activations.length; i += 1) {
			// Activation is emitted BEFORE the producer starts the run (the
			// production order: queue drain → supersede, then runtime start).
			activationTimelineIndex.push(timeline.push(`activation:${activations[i]}`) - 1)
			await ingressPendingPrompt(c, SESSION_A, activations[i], `task ${activations[i]}`)
			interim.push(authority(c))
			// Decisive interleaving opportunity (SYNTHETIC_ADVERSARIAL delivery):
			// during pending-start of C, the displaced immediate predecessor B's
			// delayed start is rejected by the single-slot displaced guard.
			if (i === 2) {
				const beforeInterleave = authority(c)
				expect(beforeInterleave.displacedRunId).toBe(runs[1].runId)
				await ingressAgentEvent(c, SESSION_A, iterationStarts[runs[1].runId])
				expect(authority(c)).toEqual(beforeInterleave)
			}
			const result = await runtime.run(`task ${activations[i]}`)
			runs.push({ runId: result.runId })
			await Promise.all(inflight.splice(0))
			bound.push(authority(c))
		}

		const [runA, runB, runC] = runs
		expect(new Set([runA.runId, runB.runId, runC.runId]).size).toBe(3)

		// (1) Activation supersedes into pending-start (no accepted owner) BEFORE
		// the authentic start binds.
		for (let i = 0; i < activations.length; i += 1) {
			expect(interim[i].pendingStart).toBe(true)
			expect(interim[i].ownerRunId).toBeUndefined()
		}
		// (2) The authentic start binds the producer's OWN live run identity, and
		// the approved owner snapshot equals the runtime's runId — observed
		// independently of the event claiming ownership.
		expect(bound[0].ownerRunId).toBe(runA.runId)
		expect(bound[1].ownerRunId).toBe(runB.runId)
		expect(bound[2].ownerRunId).toBe(runC.runId)
		for (const b of bound) expect(b.pendingStart).toBe(false)
		// (3) Generation advances monotonically across supersession/bind.
		expect(bound[2].generation).toBeGreaterThan(interim[0].generation)

		// (4) Transport exclusion: the emitter's turn-started order is runA < runB
		// < runC, and each turn-started's snapshot identity equals the producer's
		// live snapshot at emission (status running) — a completed occurrence does
		// not emit a start once a successor started.
		const startIndexOf = (runId: string) => timeline.indexOf(`emit:turn-started:${runId}`)
		expect(startIndexOf(runA.runId)).toBeGreaterThanOrEqual(0)
		expect(startIndexOf(runB.runId)).toBeGreaterThan(startIndexOf(runA.runId))
		expect(startIndexOf(runC.runId)).toBeGreaterThan(startIndexOf(runB.runId))
		// activation i precedes its own run's turn-started emission.
		expect(activationTimelineIndex[0]).toBeLessThan(startIndexOf(runA.runId))
		expect(activationTimelineIndex[1]).toBeLessThan(startIndexOf(runB.runId))
		expect(activationTimelineIndex[2]).toBeLessThan(startIndexOf(runC.runId))
		expect(liveSnapshotsAtTurnStarted.length).toBeGreaterThanOrEqual(3)
		for (const s of liveSnapshotsAtTurnStarted) {
			expect(s.liveRunId).toBe(s.eventRunId)
			expect(s.liveStatus).toBe("running")
		}

		// (5) C's authentic terminal completed with C's OWN occurrence/reason.
		const state = (await publishedState(c)).turnState as unknown as {
			phase: string
			pauseReason?: { cause?: string; sourceOccurrence?: string }
		}
		expect(state.phase).toBe("resumable")
		expect(state.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		expect(state.pauseReason?.sourceOccurrence).toBe(runC.runId)

		// (6) An older occurrence's start delivered AFTER C bound cannot rebind C.
		expect(authority(c).ownerRunId).toBe(runC.runId)
		expect(authority(c).pendingStart).toBe(false)
		await ingressAgentEvent(c, SESSION_A, iterationStarts[runA.runId])
		expect(authority(c).ownerRunId).toBe(runC.runId)
		expect(authority(c).pendingStart).toBe(false)
	})
})

describe("ACT-CLINEMM-OPD-01-C3-C9 — E2 A2c isolated necessity (fresh Controller, no prior case state)", () => {
	it("E2-a isolated pending-start discriminator: fresh Controller with no accepted occurrence; a terminal during pending-start under the Q5 deferral condition deposits NO marker, mutates NO current-owner state, and release stays a no-op", async () => {
		const c = freshController()
		let jobRunning = true
		const active = installActiveSession(c, SESSION_A)
		;(active.sdkHost as Record<string, unknown>).hasRunningBackgroundJobForOwner = () => jobRunning

		const producerA = await produceStagnationStop(SESSION_A)
		const doneA = await doneEventFromProducer(producerA)

		// Activation only — pending-start, no authentic start bound (pending interval).
		await ingressPendingPrompt(c, SESSION_A, "c9-pending", "task pending start")
		// Independent precondition (established via the REAL lifecycle; no private
		// authority/marker field is directly overwritten).
		expect(authority(c).pendingStart).toBe(true)
		expect(authority(c).ownerRunId).toBeUndefined()
		expect(deferredMarker(c)).toBeUndefined()
		expect(boundary(c).phase).toBe("streaming")
		const before = currentOwnerSnapshot(c)

		// ADVERSARIAL (SYNTHETIC_REAL): the stale terminal is ACTUALLY delivered
		// while the Q5 deferral condition holds and no accepted occurrence exists.
		await ingressAgentEvent(c, SESSION_A, doneA)

		// Discriminator: no marker deposited, no current-owner mutation. Under an
		// ablation of the admission gate this very assertion changes (a marker /
		// translate effect appears AFTER delivery).
		expect(deferredMarker(c)).toBeUndefined()
		expect(currentOwnerSnapshot(c)).toEqual(before)

		// Release of the owned job must stay a no-op for the pending-start state.
		jobRunning = false
		ci(c).sessionEvents.reevaluateDeferredContinuation?.()
		const after = boundary(c)
		expect(after.phase).toBe("streaming")
		expect(after.pauseReason).toBeUndefined()
		expect(after.seq).toBe((before.boundary as { seq: number }).seq)
	})

	it("E2-b paired positive control: a legitimate B marker (admitted generation, B occurrence) deposited under the Q5 deferral condition survives a stale A terminal and releases B's own reason/occurrence", async () => {
		const c = freshController()
		let jobRunning = true
		const active = installActiveSession(c, SESSION_A)
		;(active.sdkHost as Record<string, unknown>).hasRunningBackgroundJobForOwner = () => jobRunning

		const producerA = await produceStagnationStop(SESSION_A)
		const producerB = await produceStagnationStop(SESSION_A)
		expect(producerA.runId).not.toBe(producerB.runId)
		const startB = await iterationStartEventFromProducer(producerB)
		const doneA = await doneEventFromProducer(producerA)
		const doneB = await doneEventFromProducer(producerB)

		await ingressPendingPrompt(c, SESSION_A, "c9-B", "task B")
		await ingressAgentEvent(c, SESSION_A, startB)
		expect(authority(c).ownerRunId).toBe(producerB.runId)

		// B's own interrupted terminal is deferred by the running owned job.
		await ingressAgentEvent(c, SESSION_A, doneB)
		const markerAfterB = deferredMarker(c)
		expect(markerAfterB).toBeDefined()
		expect(markerAfterB?.ownerGeneration).toBe(authority(c).generation)
		expect(markerAfterB?.interrupted).toBe(true)
		expect(markerAfterB?.interruptionOccurrence).toBe(producerB.runId)

		// Stale A terminal must not replace or mutate B's legitimate marker.
		await ingressAgentEvent(c, SESSION_A, doneA)
		expect(deferredMarker(c)).toEqual(markerAfterB)

		// Release: B's own interruption publishes B's own reason/occurrence.
		jobRunning = false
		ci(c).sessionEvents.reevaluateDeferredContinuation?.()
		const state = (await publishedState(c)).turnState as unknown as {
			phase: string
			pauseReason?: { cause?: string; sourceOccurrence?: string }
		}
		expect(state.phase).toBe("resumable")
		expect(state.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		expect(state.pauseReason?.sourceOccurrence).toBe(producerB.runId)
	})
})
