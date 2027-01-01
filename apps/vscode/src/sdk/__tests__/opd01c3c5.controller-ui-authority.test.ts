/**
 * ACT-CLINEMM-OPD-01-C3-C5 — REAL SdkController AUTHORITY SEAM.
 *
 * EVIDENCE CLASSIFICATION (honest)
 * --------------------------------
 *   - CONTROLLER: the REAL `SdkController` (`Controller`) instance constructed
 *     via `new Controller(stubContext)` with ONLY the external (VSCode host)
 *     boundary mocked — the same proven mock set the incumbent AOC02/AOPC02
 *     c24-c-bridge harness uses. The controller's OWN `sessionEvents`
 *     coordinator, `turnStateTracker` (wired to `resolvePauseCauseForWriter`),
 *     `writerIdentity` and `getStateToPostToWebview()` publication are the
 *     real production objects.
 *   - PRODUCER: the REAL `AgentRuntime` (@cline/agents compiled artifact) runs
 *     the REAL stagnation policy (5 / 2 / 4 + real host classifier + real
 *     terminal decision). The ONLY substituted boundary is the model transport
 *     (deterministic scripted model).
 *   - INGRESS: the `done` event is the REAL `RuntimeEventAdapter` translation
 *     of the producer's own `run-finished` event (never hand-written).
 *   - NOT LIVE: no paid provider, no live UI, no VSIX/dogfood.
 */
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve as resolveNodePath } from "node:path"
import { AgentRuntime } from "@cline/agents"
import {
	_resetSdkAbortCauseRetention,
	createHostExecutionProgressClassifier,
	getSdkAbortCauseSnapshots,
	setSdkAbortCauseRecordProvider,
} from "@cline/core"
import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentRuntimeEvent,
	AgentTool,
	ExecutionStagnationTerminalObservation,
} from "@cline/shared"
import { decideExecutionStagnationTermination } from "@cline/shared"
import { pauseReasonPresentation } from "@shared/pause-reason"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import type { URI } from "vscode-uri"

// ============================================================================
// vi.mock — the SAME proven external-boundary mock set as AOC02/AOPC02.
// ============================================================================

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
		getInstance: vi.fn(() => ({
			getState: vi.fn(() => "logged-out"),
			subscribe: vi.fn(() => () => {}),
		})),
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
		get: vi.fn(() => ({
			getActiveBanners: vi.fn(() => []),
			getWelcomeBanners: vi.fn(() => []),
		})),
		initialize: vi.fn(() => ({
			getActiveBanners: vi.fn(() => []),
			getWelcomeBanners: vi.fn(() => []),
		})),
		reset: vi.fn(),
	},
}))

vi.mock("@core/storage/disk", () => ({
	getMcpSettingsFilePath: vi.fn(() => "/tmp/mock-mcp-settings.json"),
	ensureMcpServersDirectoryExists: vi.fn(() => "/tmp/mock-mcp-servers"),
	ensureSettingsDirectoryExists: vi.fn(() => "/tmp/mock-settings"),
	resolveDefaultMcpSettingsPath: vi.fn(() => "/tmp/mock-mcp-settings.json"),
}))

// Imports placed AFTER vi.mock so the mocked versions resolve.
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

// ACT-CLINEMM-OPD-01-C3-C4: the REAL `RuntimeEventAdapter` (stateless source
// translation only; the compiled package root does not export it). Assembled at
// runtime so the base tsconfig program does not pull an out-of-root file.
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

const SESSION_A = "1797838867001_opdc5A"
const TASK_A = "conv_opd01c3c5_task_A"

/** The PRODUCTION stagnation policy (apps/vscode/src/sdk/cline-session-factory.ts). */
const PRODUCTION_POLICY = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const

// ---------------------------------------------------------------------------
// Deterministic scripted model transport (the ONLY substituted boundary).
// ---------------------------------------------------------------------------
class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []

	constructor(private readonly steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent>>) {}

	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		if (!step) {
			return (async function* () {})()
		}
		return (async function* () {
			for (const event of step(request)) {
				yield event
			}
		})()
	}
}

function inspectRound(toolCallId: string, toolName: string): (request: AgentModelRequest) => Iterable<AgentModelEvent> {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId,
			toolName,
			inputText: JSON.stringify({ path: "unchanged.txt" }),
		},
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
	readonly rounds: readonly ExecutionStagnationTerminalObservation[]
	readonly terminations: readonly string[]
	readonly runtimeEvents: readonly AgentRuntimeEvent[]
}

async function produceStagnationStop(sessionId: string, maxRounds = 40): Promise<ProducerResult> {
	const steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent>> = []
	for (let index = 0; index < maxRounds; index += 1) {
		steps.push(inspectRound(`call-${index}`, "read_files"))
	}
	steps.push(finishRound)

	const rounds: ExecutionStagnationTerminalObservation[] = []
	const terminations: string[] = []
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
				rounds.push(observation)
				const decision = decideExecutionStagnationTermination(observation, PRODUCTION_POLICY)
				if (decision.kind !== "terminate") {
					return undefined
				}
				terminations.push(decision.reason)
				return { terminate: true as const, reason: decision.reason }
			},
		},
	})
	runtime.subscribe((event) => {
		runtimeEvents.push(event as unknown as AgentRuntimeEvent)
	})
	const result = await runtime.run("Read the file until the stagnation authority stops the run.")
	return {
		status: result.status,
		runId: result.runId,
		rounds,
		terminations,
		runtimeEvents,
	}
}

async function doneEventFromProducer(producer: ProducerResult): Promise<Record<string, unknown>> {
	const Adapter = await loadRuntimeEventAdapter()
	const adapter = new Adapter()
	let done: Record<string, unknown> | undefined
	for (const event of producer.runtimeEvents) {
		if (event.type !== "run-finished") continue
		const translated = adapter.translate(event as never) as unknown as Array<Record<string, unknown>>
		for (const legacy of translated) {
			if (legacy.type === "done") done = legacy
		}
	}
	if (!done) {
		throw new Error("the producer emitted no translatable run-finished event")
	}
	return done
}

/**
 * ACT-CLINEMM-OPD-01-C3-C6 — the producer's INDEPENDENT identity publication:
 * the REAL `RuntimeEventAdapter` translation of the producer's own
 * `turn-started` event, which now carries the run identity
 * (`snapshot.runId` -> `iteration_start.runId`). This reaches the host BEFORE
 * any terminal `done`, so the accepted current owner is bound without relying
 * on the terminal event itself.
 */
async function iterationStartEventFromProducer(producer: ProducerResult): Promise<Record<string, unknown>> {
	const Adapter = await loadRuntimeEventAdapter()
	const adapter = new Adapter()
	for (const event of producer.runtimeEvents) {
		if (event.type !== "turn-started") continue
		const translated = adapter.translate(event as never) as unknown as Array<Record<string, unknown>>
		for (const legacy of translated) {
			if (legacy.type === "iteration_start") return legacy
		}
	}
	throw new Error("the producer emitted no translatable turn-started event")
}

// ---------------------------------------------------------------------------
// REAL SdkController harness — the ONLY mocked boundary is the VSCode host.
// ---------------------------------------------------------------------------

let isolatedHomeDir: string
let controller: Controller

function makeStubContext(): any {
	return {
		subscriptions: [],
		workspaceState: {
			get: vi.fn(() => undefined),
			update: vi.fn(async () => undefined),
		},
		extensionUri: {
			fsPath: "/tmp/mock-extension",
			scheme: "file",
			path: "/tmp/mock-extension",
		} as unknown as URI,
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
		logUri: {
			fsPath: "/tmp/mock-logs",
			scheme: "file",
			path: "/tmp/mock-logs",
		} as unknown as URI,
		logPath: "/tmp/mock-logs",
		extensionMode: 1,
		extension: {
			exports: undefined,
			id: "clinemm",
			extensionPath: "/tmp/mock-extension",
		},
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
	}
}

function internals(): ControllerInternals {
	return controller as unknown as ControllerInternals
}

/**
 * Install a controlled ACTIVE SESSION bound to `sessionId` on the REAL
 * controller. This mirrors what `SdkSessionLifecycle.startNewSession` installs
 * after `sdkHost.start()`. The `sdkHost` surface is the boundary mock.
 */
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

beforeAll(async () => {
	isolatedHomeDir = mkdtempSync(join(tmpdir(), "opd01c3c5-"))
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
		createStorageContext({
			clineDir: join(isolatedHomeDir, ".cline"),
			workspacePath: isolatedHomeDir,
		}),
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

// Per-test isolation through the REAL lifecycle: clearTask() commits the idle
// phase through the controller's own writer (no direct tracker mutation).
beforeEach(async () => {
	await controller.clearTask()
	expect(internals().turnStateTracker.currentPhase).toBe("idle")
})

describe("ACT-CLINEMM-OPD-01-C3-C5 — W1 C1 positive terminal application through the REAL SdkController", () => {
	it("C1: the REAL producer's applied stagnation stop reaches the published controller state with the exact valid detail", async () => {
		const producer = await produceStagnationStop(SESSION_A)
		expect(producer.status).toBe("aborted")
		expect(producer.terminations[0]).toBe("execution_stagnation_recovery_exhausted")
		const done = await doneEventFromProducer(producer)
		expect(done.runId).toBe(producer.runId)

		installActiveSession(SESSION_A)
		await ingressAgentEvent(SESSION_A, done)

		const state = await publishedState()
		const turnState = state.turnState as unknown as {
			phase: string
			seq: number
			pauseReason?: {
				cause?: string
				sourceOccurrence?: string
				detail?: { stopReasonCode?: string; finalUnproductiveRounds?: number } | undefined
			}
		}
		expect(turnState).toBeDefined()
		expect(turnState.phase).toBe("resumable")
		expect(turnState.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		expect(turnState.pauseReason?.sourceOccurrence).toBe(producer.runId)
		expect(turnState.pauseReason?.detail?.stopReasonCode).toBe("execution_stagnation_recovery_exhausted")
		expect(typeof turnState.pauseReason?.detail?.finalUnproductiveRounds).toBe("number")
		expect(pauseReasonPresentation(turnState.pauseReason as never).label).toBe("Paused due to stagnation")
		// The committed writer identity is the accepted interrupted-transition writer.
		expect(internals().turnStateTracker.currentWriterId).toBe("session-event-turn-complete-interrupted-resumable")
		expect(internals().turnStateTracker.currentPhase).toBe("resumable")
		// The retained application evidence is the producer's own run.
		const snapshotRunIds = getSdkAbortCauseSnapshots().map((s) => s.identity.runId)
		expect(snapshotRunIds).toContain(producer.runId)
	})
})

describe("ACT-CLINEMM-OPD-01-C3-C5 — W1 C2 owner switch at the REAL SdkController", () => {
	it("C2: a late A terminal event cannot stop or mislabel current B streaming in the same session", async () => {
		const producerA = await produceStagnationStop(SESSION_A)
		const doneA = await doneEventFromProducer(producerA)
		installActiveSession(SESSION_A)
		await ingressAgentEvent(SESSION_A, doneA)
		expect(internals().turnStateTracker.get().phase).toBe("resumable")

		// B is a NEW run in the SAME session: the real lifecycle activates it.
		await ingressPendingPrompt(SESSION_A, "opdc5-turn-B", "continue with the next task")
		const stateB = await publishedState()
		const turnStateB = stateB.turnState as unknown as { phase: string; pauseReason?: unknown }
		expect(turnStateB.phase).toBe("streaming")

		// LATE A terminal event arrives while B is streaming.
		await ingressAgentEvent(SESSION_A, doneA)

		const after = await publishedState()
		const turnStateAfter = after.turnState as unknown as { phase: string; pauseReason?: unknown }
		// B must keep ownership: not stopped by A's late event, and no A reason published under B.
		expect(turnStateAfter.phase).toBe("streaming")
		expect(turnStateAfter.pauseReason).toBeUndefined()
	})
})

describe("ACT-CLINEMM-OPD-01-C3-C6 — W1 R2 positive current-owner authority at the REAL SdkController", () => {
	it("R2: independent identity binds B's runId; stale A is rejected; B's own terminal completes with B's cause and occurrence", async () => {
		const producerA = await produceStagnationStop(SESSION_A)
		const doneA = await doneEventFromProducer(producerA)
		installActiveSession(SESSION_A)
		await ingressAgentEvent(SESSION_A, doneA)
		expect(internals().turnStateTracker.get().phase).toBe("resumable")

		// B is a GENUINELY DISTINCT run in the same session.
		const producerB = await produceStagnationStop(SESSION_A)
		expect(producerB.runId).not.toBe(producerA.runId)
		const iterationStartB = await iterationStartEventFromProducer(producerB)
		// The transported independent identity names B's own run.
		expect(iterationStartB.runId).toBe(producerB.runId)

		// Activation: B's pending prompt supersedes A's ownership (pending-start).
		await ingressPendingPrompt(SESSION_A, "opdc6-turn-B", "continue with the next task")
		expect(internals().turnStateTracker.get().phase).toBe("streaming")

		// Independent identity binding: B's own runId arrives BEFORE any terminal.
		await ingressAgentEvent(SESSION_A, iterationStartB)

		// STALE A terminal arrives while B owns the lifecycle -> NO-OP.
		const seqBeforeStaleA = internals().turnStateTracker.get().seq
		await ingressAgentEvent(SESSION_A, doneA)
		const afterStaleA = internals().turnStateTracker.get()
		expect(afterStaleA.phase).toBe("streaming")
		expect(afterStaleA.pauseReason).toBeUndefined()
		expect(afterStaleA.seq).toBe(seqBeforeStaleA)

		// B's OWN authentic terminal completes with B's cause/occurrence.
		const doneB = await doneEventFromProducer(producerB)
		await ingressAgentEvent(SESSION_A, doneB)
		const stateB = await publishedState()
		const turnStateB = stateB.turnState as unknown as {
			phase: string
			pauseReason?: { cause?: string; sourceOccurrence?: string; detail?: { stopReasonCode?: string } }
		}
		expect(turnStateB.phase).toBe("resumable")
		expect(turnStateB.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		expect(turnStateB.pauseReason?.sourceOccurrence).toBe(producerB.runId)
		expect(turnStateB.pauseReason?.detail?.stopReasonCode).toBe("execution_stagnation_recovery_exhausted")
	})
})

describe("ACT-CLINEMM-OPD-01-C3-C5 — W1 C3 deferred continuation at the REAL SdkController", () => {
	it("C3: a deferred marker commits no phase; the policy release commits the known reason; an obsolete marker cannot claim the current reason", async () => {
		const producerA = await produceStagnationStop(SESSION_A)
		const doneA = await doneEventFromProducer(producerA)
		let jobRunning = true
		const active = installActiveSession(SESSION_A)
		;(active.sdkHost as Record<string, unknown>).hasRunningBackgroundJobForOwner = () => jobRunning

		await ingressAgentEvent(SESSION_A, doneA)
		// DEPOSIT ONLY: the owned background job is still running, so no terminal phase commits.
		expect(internals().turnStateTracker.get().phase).not.toBe("resumable")
		expect(internals().turnStateTracker.get().pauseReason).toBeUndefined()

		// The owned job settles: release per policy.
		jobRunning = false
		internals().sessionEvents.reevaluateDeferredContinuation?.()

		const released = await publishedState()
		const turnState = released.turnState as unknown as {
			phase: string
			pauseReason?: { cause?: string; sourceOccurrence?: string; detail?: { stopReasonCode?: string } }
		}
		expect(turnState.phase).toBe("resumable")
		expect(turnState.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		expect(turnState.pauseReason?.sourceOccurrence).toBe(producerA.runId)
		expect(turnState.pauseReason?.detail?.stopReasonCode).toBe("execution_stagnation_recovery_exhausted")
	})

	it("C3 obsolete marker: a newer epoch discards the deferred marker — it cannot claim the current reason or alter the phase", async () => {
		const producerA = await produceStagnationStop(SESSION_A)
		const doneA = await doneEventFromProducer(producerA)
		let jobRunning = true
		const active = installActiveSession(SESSION_A)
		;(active.sdkHost as Record<string, unknown>).hasRunningBackgroundJobForOwner = () => jobRunning

		await ingressAgentEvent(SESSION_A, doneA)
		expect(internals().turnStateTracker.get().phase).not.toBe("resumable")

		// Owner/generation switch: bump the shared conversation epoch fence.
		const minter = internals().messageTranslatorState.getMinter()
		const beforeEpoch = minter.epoch
		minter.bumpEpoch()
		expect(minter.epoch).toBeGreaterThan(beforeEpoch)
		const seqBefore = internals().turnStateTracker.get().seq

		jobRunning = false
		internals().sessionEvents.reevaluateDeferredContinuation?.()

		const afterDiscard = await publishedState()
		const turnState = afterDiscard.turnState as unknown as { phase: string; pauseReason?: unknown; seq: number }
		// The obsolete marker is discarded: no phase write, no reason, no seq advance.
		expect(turnState.phase).not.toBe("resumable")
		expect(turnState.pauseReason).toBeUndefined()
		expect(turnState.seq).toBe(seqBefore)
	})
})

describe("ACT-CLINEMM-OPD-01-C3-C5 — W1 C4 accepted manual cancel through the REAL SdkController", () => {
	it("C4: controller.cancelTask() commits operator_interruption and replaces a prior stagnation reason", async () => {
		const producerA = await produceStagnationStop(SESSION_A)
		const doneA = await doneEventFromProducer(producerA)
		installActiveSession(SESSION_A)
		await ingressAgentEvent(SESSION_A, doneA)
		expect((internals().turnStateTracker.get() as { pauseReason?: { cause?: string } }).pauseReason?.cause).toBe(
			"execution_stagnation_exhausted",
		)

		// The ACTUAL controller cancel ingress.
		await controller.cancelTask()

		const state = await publishedState()
		const turnState = state.turnState as unknown as {
			phase: string
			pauseReason?: { cause?: string; sourceOccurrence?: string }
		}
		expect(turnState.phase).toBe("resumable")
		expect(turnState.pauseReason?.cause).toBe("operator_interruption")
		expect(turnState.pauseReason?.sourceOccurrence).toBeUndefined()
		expect(pauseReasonPresentation(turnState.pauseReason as never).label).toBe("Paused manually")
		expect(internals().turnStateTracker.currentWriterId).toBe("controller-cancel-task")
	})

	it("C4 negative: a FOREIGN session event cannot manufacture a diagnosis or change the active phase", async () => {
		installActiveSession(SESSION_A)
		await ingressAgentEvent("1797838867001_opdc5FOREIGN", {
			type: "done",
			reason: "aborted",
			text: "",
			iterations: 0,
			runId: "run_foreign_session",
		})
		const state = await publishedState()
		const turnState = state.turnState as unknown as { phase: string; pauseReason?: unknown }
		expect(turnState.phase).not.toBe("resumable")
		expect(turnState.pauseReason).toBeUndefined()
	})

	// ACT-CLINEMM-OPD-03-C4 (R2) — this row is RE-BOUND to the I05/I11
	// semantics. It is retained, never removed.
	//
	// SUPERSEDED EXPECTATION (kept here as the record of what changed): the row
	// previously asserted `phase === "resumable"` with
	// `pauseReason.cause === "unavailable"` and the operator-facing label
	// "Paused — reason unavailable". That is a FAULT-BASED ACTIONABLE PAUSE: an
	// interrupted `done` carrying NO retained applied-stop evidence was
	// published as a resumable pause whose stated reason was that the reason
	// could not be established.
	//
	// I05 forbids exactly that — "No terminal dead end, diagnostic fault,
	// generic interruption, unknown producer, exhausted budget, missing result
	// or hold reason alone authorizes Pause/Resume" — and I11 forbids a fault
	// from selecting an actionable pause "directly or via coarse phase, legacy
	// label or restore". The compiled Elm lifecycle authority therefore decides
	// this occurrence as a typed TERMINAL NON-SUCCESS, and the published
	// surface carries the typed outcome with no actionable pause reason.
	//
	// The genuinely actionable sibling rows above are UNCHANGED and still pass
	// (`controller.cancelTask()` -> `resumable` + `operator_interruption` +
	// "Paused manually"): an explicit operator action keeps its own authority.
	it("C4 unknown interruption: an interrupted done with no retained applied evidence yields the typed terminal non-success, not an actionable pause", async () => {
		installActiveSession(SESSION_A)
		await ingressAgentEvent(SESSION_A, {
			type: "done",
			reason: "aborted",
			text: "",
			iterations: 0,
			runId: "run_unretained_occurrence",
		})
		const state = await publishedState()
		const turnState = state.turnState as unknown as {
			phase: string
			pauseReason?: { cause?: string }
			terminalOutcome?: { kind?: string; disposition?: string; cause?: string }
		}
		// I11: no fault authorises an actionable Pause/Resume.
		expect(turnState.phase).toBe("terminal_non_success")
		expect(turnState.phase).not.toBe("resumable")
		// No actionable pause reason travels with the terminal outcome, so no
		// "Paused — reason unavailable" operator surface can be derived from it.
		expect(turnState.pauseReason).toBeUndefined()
		// I01/I04: the disposition is explicit, typed and NON-success.
		expect(turnState.terminalOutcome?.kind).toBe("terminal_non_success")
		expect(turnState.terminalOutcome?.disposition).toBe("internal_execution_error")
		// I11: the exact diagnostic code is retained in structured form rather
		// than being flattened into an operator-actionable pause label.
		expect(turnState.terminalOutcome?.cause).toBe("no_matching_applied_terminal")
		// The committing writer is the named production terminal seam.
		expect(internals().turnStateTracker.currentWriterId).toBe("session-event-turn-complete-terminal-non-success")
	})
})
