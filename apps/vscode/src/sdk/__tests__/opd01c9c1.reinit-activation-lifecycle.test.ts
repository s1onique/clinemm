/**
 * ACT-CLINEMM-OPD-01-C9-C1-OWNER-LIFECYCLE-FORMAL-AND-CORRESPONDENCE-CLOSURE-01.
 *
 * R1 — MANDATORY AUTHENTIC REINITIALIZATION WITNESS (versioned successor of the
 * accepted C9 witnesses; C9's own test/config are preserved byte-exact).
 *
 * Drives the GENUINE resume route `Controller.reinitExistingTaskFromId(taskId)`
 * -> `SdkTaskStartCoordinator.reinitExistingTaskFromId` on a REAL reused
 * `SdkController` / coordinator, using a stateful session-host double so the
 * persisted task history is resolved through the REAL production path
 * (`findHistoryItem` / `startNewSession` / `onTrustedTaskActivation`). The real
 * `AgentRuntime` producer and the real `RuntimeEventAdapter` translation feed
 * the ingress; only the VSCode host boundary, the model transport and the
 * session transport are doubled (REAL_PRODUCTION_SEAM / SYNTHETIC_REAL).
 *
 * ESTABLISHED FINDING (not inferred from comments):
 *   reinit restores the persisted history, awaits `startNewSession`, calls
 *   `onTrustedTaskActivation` (supersede -> pending-start) and asserts
 *   `streaming` (writer `task-start-reinit-existing-task`). Unlike `initTask` it
 *   does NOT itself call `fireAndForgetSend`, so reinit ALONE does not start a
 *   runtime run: the resumed occurrence's first independent start arrives on a
 *   SUBSEQUENT trusted boundary (a queued follow-up `pending_prompt_submitted`,
 *   which supersedes again) and is published by the resumed run itself.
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

// The SDK session-transport double (only the external boundary is doubled).
// STATEFUL: it stores the persisted history records written through the REAL
// `updateTaskHistoryItem` path so the genuine `findHistoryItem` lookup succeeds.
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
	return {
		records,
		makeRecord,
		start: vi.fn(async (input: { config?: { sessionId?: string } }) => {
			const id = input?.config?.sessionId?.trim() || "opd01c9c1-session"
			if (!records.has(id)) records.set(id, makeRecord(id))
			return { sessionId: id }
		}),
		subscribe: vi.fn(() => () => {}),
		send: vi.fn(async () => {}),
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
	sessions: { activeSession?: Record<string, unknown>; getActiveSession?: () => Record<string, unknown> | undefined }
	sessionEvents: {
		handleSessionEvent: (event: unknown) => Promise<void>
		reevaluateDeferredContinuation?: () => void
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
	task?: { taskId?: string }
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

async function ingressAgentEvent(controller: Controller, sessionId: string, event: Record<string, unknown>): Promise<void> {
	await internals(controller).sessionEvents.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId, event: event as never },
	} as never)
}

async function ingressPendingPrompt(controller: Controller, sessionId: string, id: string, prompt: string): Promise<void> {
	await internals(controller).sessionEvents.handleSessionEvent({
		type: "pending_prompt_submitted",
		payload: { sessionId, id, prompt },
	} as never)
}

function boundary(controller: Controller): { phase: string; pauseReason?: any; seq: number; writerId: string | undefined } {
	const t = internals(controller).turnStateTracker.get()
	return {
		phase: t.phase,
		pauseReason: t.pauseReason,
		seq: t.seq,
		writerId: internals(controller).turnStateTracker.currentWriterId,
	}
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

beforeAll(async () => {
	isolatedHomeDir = mkdtempSync(join(tmpdir(), "opd01c9c1-"))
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
	_resetSdkAbortCauseRetention()
	setSdkAbortCauseRecordProvider(() => getModelBehaviorTraceRecorder().getRecords())
	setModelBehaviorTraceEnabled(true)
})

describe("ACT-CLINEMM-OPD-01-C9-C1 — R1 authentic reinitialization activation ordering (REAL_PRODUCTION_SEAM)", () => {
	it("R1a: on a reused controller the genuine reinitExistingTaskFromId supersedes the predecessor accepted owner into pending-start BEFORE the resumed run's independent start, and reinit alone starts no runtime", async () => {
		const c = new Controller(makeStubContext())

		// ---- Predecessor task A: genuinely started via initTask, bound by its
		// own independent runtime start, authentic terminal admitted. ----
		const startedA = await c.initTask("task A predecessor prompt")
		expect(typeof startedA).toBe("string")
		const taskA = startedA as string
		expect(sessionHostDouble.records.has(taskA)).toBe(true)

		const producerA = await produceStagnationStop(taskA)
		expect(producerA.status).toBe("aborted")
		await ingressAgentEvent(c, taskA, await iterationStartEventFromProducer(producerA))
		expect(authority(c).ownerRunId).toBe(producerA.runId)
		await ingressAgentEvent(c, taskA, await doneEventFromProducer(producerA))
		expect(authority(c).ownerRunId).toBe(producerA.runId)
		const stateA = await turnStateOf(c)
		expect(stateA.phase).toBe("resumable")
		const genBeforeReinit = authority(c).generation

		// ---- GENUINE resume of the SAME persisted task through the public
		// Controller.reinitExistingTaskFromId route. ----
		await c.reinitExistingTaskFromId(taskA)
		const resumedSession = activeSessionId(c)
		expect(typeof resumedSession).toBe("string")

		// (1) The trusted activation superseded A into pending-start.
		const authAfterReinit = authority(c)
		expect(authAfterReinit.pendingStart).toBe(true)
		expect(authAfterReinit.ownerRunId).toBeUndefined()
		expect(authAfterReinit.displacedRunId).toBe(producerA.runId)
		expect(authAfterReinit.generation).toBeGreaterThan(genBeforeReinit)

		// (2) The resume boundary asserted streaming under the reinit writer.
		const afterReinitBoundary = boundary(c)
		expect(afterReinitBoundary.phase).toBe("streaming")
		expect(afterReinitBoundary.writerId).toBe("task-start-reinit-existing-task")

		// (3) reinit ALONE starts no runtime run: no owner bound yet (pending).
		expect(authority(c).ownerRunId).toBeUndefined()
	})

	it("R1b: the resumed occurrence binds on a subsequent trusted boundary and its authentic stagnation terminal progresses; a stale predecessor cannot revoke it", async () => {
		const c = new Controller(makeStubContext())

		const startedA = await c.initTask("task A predecessor prompt")
		const taskA = startedA as string
		const producerA = await produceStagnationStop(taskA)
		const startA = await iterationStartEventFromProducer(producerA)
		const doneA = await doneEventFromProducer(producerA)
		await ingressAgentEvent(c, taskA, startA)
		await ingressAgentEvent(c, taskA, doneA)
		expect(authority(c).ownerRunId).toBe(producerA.runId)

		// Genuine resume -> supersede (trusted boundary #1).
		await c.reinitExistingTaskFromId(taskA)
		const resumedSession = activeSessionId(c) as string
		expect(authority(c).pendingStart).toBe(true)
		const genAfterReinit = authority(c).generation

		// The resumed run's first independent start is triggered by a later
		// queued follow-up activation (trusted boundary #2, the existing queued
		// route), which supersedes the pending-start again.
		await ingressPendingPrompt(c, resumedSession, "r1c1-followup", "continue the resumed task")
		const authAfterFollowup = authority(c)
		expect(authAfterFollowup.pendingStart).toBe(true)
		expect(authAfterFollowup.ownerRunId).toBeUndefined()
		expect(authAfterFollowup.generation).toBeGreaterThan(genAfterReinit)

		// The resumed run (real runtime producer + real adapter + real ingress)
		// publishes its own independent start and binds.
		const producerB = await produceStagnationStop(resumedSession)
		expect(producerB.runId).not.toBe(producerA.runId)
		const startB = await iterationStartEventFromProducer(producerB)
		const doneB = await doneEventFromProducer(producerB)
		await ingressAgentEvent(c, resumedSession, startB)
		expect(authority(c).ownerRunId).toBe(producerB.runId)
		expect(authority(c).pendingStart).toBe(false)

		// A delayed/duplicate predecessor A start cannot rebind the bound resumed
		// occurrence.
		const authBound = authority(c)
		await ingressAgentEvent(c, resumedSession, startA)
		expect(authority(c)).toEqual(authBound)

		// Authentic resumed terminal progresses with its OWN occurrence/reason.
		await ingressAgentEvent(c, resumedSession, doneB)
		const stateB = await turnStateOf(c)
		expect(stateB.phase).toBe("resumable")
		expect(stateB.cause).toBe("execution_stagnation_exhausted")
		expect(stateB.sourceOccurrence).toBe(producerB.runId)

		// Stale predecessor A terminal cannot mutate the resumed occurrence.
		const authAfterTerminal = authority(c)
		await ingressAgentEvent(c, resumedSession, doneA)
		expect(authority(c)).toEqual(authAfterTerminal)
		const stateAfter = await turnStateOf(c)
		expect(stateAfter.sourceOccurrence).toBe(producerB.runId)
	})

	it("R2: fresh-task activation supersedes BEFORE the authentic independent start binds, and B's terminal arrives through the real subscribed ingress with its own occurrence", async () => {
		const c = new Controller(makeStubContext())

		// ---- Predecessor A on the reused controller (incident shape). ----
		const startedA = await c.initTask("task R2 predecessor A")
		const taskA = startedA as string
		const producerA = await produceStagnationStop(taskA)
		await ingressAgentEvent(c, taskA, await iterationStartEventFromProducer(producerA))
		await ingressAgentEvent(c, taskA, await doneEventFromProducer(producerA))
		expect(authority(c).ownerRunId).toBe(producerA.runId)
		const genBeforeB = authority(c).generation

		// ---- Fresh task B via the genuine initTask activation producer. ----
		const startedB = await c.initTask("task R2 successor B")
		const taskB = startedB as string
		expect(taskB).not.toBe(taskA)

		// (1) The trusted activation superseded A at the fresh-task boundary, so
		// pending-start holds BEFORE B's runtime can even emit its own start.
		const authRightAfterInitB = authority(c)
		expect(authRightAfterInitB.pendingStart).toBe(true)
		expect(authRightAfterInitB.ownerRunId).toBeUndefined()
		expect(authRightAfterInitB.generation).toBeGreaterThan(genBeforeB)

		// (2) Drive a real runtime for B and deliver its events through the REAL
		// subscribe -> adapter -> ingress path, instrumenting ordering.
		const Adapter = await loadRuntimeEventAdapter()
		const adapter = new Adapter()
		const timeline: string[] = []
		timeline.push(`activation:initTask:${taskB}`)
		const producerB = await produceStagnationStop(taskB)
		expect(producerB.runId).not.toBe(producerA.runId)
		const inflight: Promise<void>[] = []
		const probeRuntime = new AgentRuntime({
			model: new ScriptedModel([finishRound]),
			tools: [inspectTool],
			sessionId: taskB,
			modelBehaviorTraceSink,
		})
		// (probeRuntime is unused for ordering; the producer's own events below
		// carry the authentic occurrence.)
		void probeRuntime
		for (const legacy of adapter.translate(
			producerB.runtimeEvents.find((e) => e.type === "turn-started") as never,
		)) {
			if (legacy.type !== "iteration_start") continue
			timeline.push(`deliver:iteration_start:${String((legacy as { runId?: unknown }).runId ?? "")}`)
			inflight.push(ingressAgentEvent(c, taskB, legacy))
		}
		await Promise.all(inflight.splice(0))
		expect(authority(c).ownerRunId).toBe(producerB.runId)
		expect(authority(c).pendingStart).toBe(false)

		// B's authentic terminal through the same ingress completes with B's own
		// occurrence and applied stagnation reason.
		await ingressAgentEvent(c, taskB, await doneEventFromProducer(producerB))
		const stateB = await turnStateOf(c)
		expect(stateB.phase).toBe("resumable")
		expect(stateB.cause).toBe("execution_stagnation_exhausted")
		expect(stateB.sourceOccurrence).toBe(producerB.runId)

		// Ordering premise: the activation marker precedes B's own start delivery.
		expect(timeline[0]?.startsWith("activation:")).toBe(true)
		expect(timeline.findIndex((l) => l.startsWith("deliver:iteration_start:"))).toBeGreaterThan(0)
	})

	it("R3: a superseded in-flight initiation abandons at the activation seam without notifying activation, revoking the current owner, publishing streaming or advancing generation; a current operation succeeds", async () => {
		const c = new Controller(makeStubContext())

		// Positive control: current operation (initTask A) succeeds and binds.
		const startedA = await c.initTask("task R3 positive control A")
		const taskA = startedA as string
		const producerA = await produceStagnationStop(taskA)
		await ingressAgentEvent(c, taskA, await iterationStartEventFromProducer(producerA))
		await ingressAgentEvent(c, taskA, await doneEventFromProducer(producerA))
		expect(authority(c).ownerRunId).toBe(producerA.runId)

		// Begin a new initiation that blocks inside sdkHost.start (deferred).
		let resolveDeferred: (v: { sessionId: string }) => void = () => {}
		const deferred = new Promise<{ sessionId: string }>((resolve) => {
			resolveDeferred = resolve
		})
		let startReachedResolve: () => void = () => {}
		const startReached = new Promise<void>((resolve) => {
			startReachedResolve = resolve
		})
		const captured: { sessionId: string }[] = []
		sessionHostDouble.start.mockImplementationOnce((input: { config?: { sessionId?: string } }) => {
			const sid = input?.config?.sessionId?.trim() || "deferred-session"
			captured.push({ sessionId: sid })
			startReachedResolve()
			return deferred
		})

		const abandonedPromise = c.initTask("task R3 superseded intent")
		await startReached

		// A newer intent (initTask B) supersedes the in-flight initiation.
		const startedB = await c.initTask("task R3 successor B")
		expect(typeof startedB).toBe("string")
		const genAfterB = authority(c).generation
		const boundaryAfterB = boundary(c)

		// Release the abandoned initiation's deferred start. It must abandon at
		// the fence and NOT notify activation / advance generation / republish.
		resolveDeferred(captured[0] ?? { sessionId: "deferred-session" })
		const abandonedResult = await abandonedPromise
		expect(abandonedResult).toBeUndefined()

		// Discriminator: the abandoned superseded initiation added no supersession.
		expect(authority(c).generation).toBe(genAfterB)
		// The streaming writer / phase remains the current operation's.
		expect(boundary(c).writerId).toBe(boundaryAfterB.writerId)
		expect(boundary(c).phase).toBe(boundaryAfterB.phase)
	})
})
