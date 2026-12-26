/**
 * ACT-CLINEMM-OPD-01-C9-C2-C8-REGISTERED-TRANSPORT-AND-BOUND-START-CORRESPONDENCE-01
 * — bounded B1/B2 real-seam correspondence witness.
 *
 * PRODUCTION_DELTA=NONE. Qualification-only additive successor.
 *
 * B1 — REGISTERED SESSION TRANSPORT: an authentic runtime occurrence A is
 *      fanned out through the ACTUAL production registration
 *      (`sdk-session-lifecycle.ts:739` `subscribeSessionHost` ->
 *      `sdkHost.subscribe(this.options.onSessionEvent)`) into the SAME
 *      `SdkSessionEventCoordinator` the Controller owns.
 * B2 — BOUND-START OBSERVATION BEFORE APPROVAL PUBLICATION: the accepted
 *      owner bind is captured at the callback boundary (synchronously, before
 *      the handler's later await) and the genuine minted approval from the
 *      SAME occurrence A is observed only AFTER a deterministic producer
 *      barrier is released, demonstrating the ordering.
 *
 * Reuses the incumbent real-seam posture (REAL_PRODUCTION_SEAM /
 * SYNTHETIC_REAL stimulus; NEVER LIVE) of the frozen C2 witness
 * (`opd01c9c2c2.rh-resume-correspondence.test.ts`) for the transport double,
 * authority()/boundary()/activeSessionId() and the real producer adapter
 * pattern, and the C6 genuine approval-producing runtime shape
 * (`opd01c9c2c6.p-ownership-real-seam-correspondence.test.ts`).
 *
 * C6 called `notifyTrustedTaskActivation()` directly; THIS witness NEVER does.
 * The activation is the genuine `Controller.initTask` route, whose trusted
 * activation and committed streaming boundary are OBSERVED, not substituted.
 */
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve as resolveNodePath } from "node:path"
import { AgentRuntime } from "@cline/agents"
import { _resetSdkAbortCauseRetention, setSdkAbortCauseRecordProvider } from "@cline/core"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentRuntimeEvent, AgentTool } from "@cline/shared"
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
		clearToolListChangeCallback = vi.fn()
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

vi.mock("@core/storage/disk", () => ({
	getMcpSettingsFilePath: vi.fn(() => "/tmp/mock-mcp-settings.json"),
	ensureMcpServersDirectoryExists: vi.fn(() => "/tmp/mock-mcp-servers"),
	ensureSettingsDirectoryExists: vi.fn(() => "/tmp/mock-settings"),
	resolveDefaultMcpSettingsPath: vi.fn(() => "/tmp/mock-mcp-settings.json"),
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@/services/banner/BannerService", () => ({
	BannerService: {
		get: vi.fn(() => ({ getActiveBanners: vi.fn(() => []), getWelcomeBanners: vi.fn(() => []) })),
		initialize: vi.fn(() => ({ getActiveBanners: vi.fn(() => []), getWelcomeBanners: vi.fn(() => []) })),
		reset: vi.fn(),
	},
}))

/**
 * STATEFUL TRANSPORT DOUBLE WITH A REAL SUBSCRIBER REGISTRY (incumbent C2
 * posture). `state.emitted` is written BEFORE any fan-out; `state.invocations`
 * is written INSIDE the fan-out, one entry per listener ACTUALLY invoked.
 * A stimulus with no registered listener produces an emission record and ZERO
 * invocations.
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
		/** When true the production `subscribe` returns a no-op unsubscribe and
		 * registers NOTHING — the registration-disabled control. */
		noOpSubscribe: false,
		subscribeCount: 0,
		unsubscribeCount: 0,
		/** EMISSION / ATTEMPT record, written BEFORE the fan-out. `fanout` is
		 * the number of registered listeners the emission WILL invoke. */
		emitted: [] as Array<{ type: string; sessionId: string; runId: string; eventType: string; fanout: number }>,
		/** ACTUAL registered-callback invocation record, written INSIDE the
		 * fan-out, immediately before the listener runs. */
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
			state.emitted.push({ type, sessionId, runId, eventType, fanout: listeners.size })
			for (const listener of [...listeners]) {
				// ACTUAL registered-callback invocation — counted INSIDE the fan-out.
				state.invocations.push({ sessionId, runId, eventType })
				state.listenerDeliveries += 1
				listener(event)
			}
		},
		start: vi.fn(async (input: { config?: { sessionId?: string } }) => {
			const id = input?.config?.sessionId?.trim() || "opd01c9c2c8-session"
			if (!records.has(id)) records.set(id, makeRecord(id))
			return { sessionId: id }
		}),
		send: vi.fn(async (_input: { sessionId?: string; prompt?: string; delivery?: string }) => {}),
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

import { createStorageContext } from "@shared/storage/storage-context"
import { ClineEndpoint } from "@/config"
import { StateManager } from "@/core/storage/StateManager"
import { HostProvider } from "@/hosts/host-provider"
import { Controller } from "../SdkController"

/** The single source of the REAL runtime event translator (same resolved path
 * the C2/C6 witnesses use). */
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
		get: () => { phase: string; seq: number; pauseReason?: { cause?: string; sourceOccurrence?: string } }
		currentPhase: string
		currentWriterId: string | undefined
	}
	interactions: {
		pendingToolApprovalMessage?: {
			toolCallId: string
			messageTs: number
			toolName: string
			approvalRequestId?: string
		}
		pendingToolApprovalResolve?: unknown
		handleRequestToolApproval: (request: unknown) => Promise<unknown>
	}
}

function internals(controller: Controller): ControllerInternals {
	return controller as unknown as ControllerInternals
}
function activeSessionId(controller: Controller): string | undefined {
	return internals(controller).sessions.getActiveSession?.()?.sessionId as string | undefined
}
interface BoundaryRow {
	phase: string
	seq: number
	writerId: string | undefined
}
/** The ACTUAL committed turn-state boundary (real tracker, real writer id). */
function boundary(controller: Controller): BoundaryRow {
	const tracker = internals(controller).turnStateTracker
	const t = tracker.get()
	return { phase: t.phase, seq: t.seq, writerId: tracker.currentWriterId }
}
interface AuthorityRow {
	ownerRunId: string | undefined
	pendingStart: boolean
	generation: number
	displacedRunId: string | undefined
}
/** The ACTUAL accepted-owner authority (the real private coordinator fields). */
function authority(controller: Controller): AuthorityRow {
	const c = internals(controller).sessionEvents
	return {
		ownerRunId: c.acceptedOwnerRunId,
		pendingStart: c.acceptedOwnerPendingStart === true,
		generation: c.acceptedOwnerGeneration ?? 0,
		displacedRunId: c.displacedOwnerRunId,
	}
}
/** The genuine minted pending-approval slot owner, read from the REAL
 * interaction coordinator (the same accessor the C6 seam uses). */
function pendingApprovalOwner(
	controller: Controller,
): { toolCallId: string; messageTs: number; toolName: string; approvalRequestId?: string } | undefined {
	const c = internals(controller).interactions
	if (!c.pendingToolApprovalResolve || !c.pendingToolApprovalMessage) return undefined
	return {
		toolCallId: c.pendingToolApprovalMessage.toolCallId,
		messageTs: c.pendingToolApprovalMessage.messageTs,
		toolName: c.pendingToolApprovalMessage.toolName,
		approvalRequestId: c.pendingToolApprovalMessage.approvalRequestId,
	}
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
async function waitFor(predicate: () => boolean, what: string, attempts = 800): Promise<void> {
	for (let i = 0; i < attempts; i++) {
		if (predicate()) return
		await sleep(5)
	}
	throw new Error(`opd01c9c2c8: timed out waiting for ${what}`)
}
/** DETERMINISTICALLY BOUNDED DRAIN — decides nothing; awaits a fixed number of
 * microtask/macrotask turns so the registered listener, ingress handler and
 * commit boundary run to quiescence. */
async function boundedDrain(): Promise<void> {
	for (let i = 0; i < 64; i++) await Promise.resolve()
	for (let i = 0; i < 24; i++) await sleep(2)
	for (let i = 0; i < 64; i++) await Promise.resolve()
}

/** EMISSION / ATTEMPT count — recorded BEFORE the callback fan-out. */
function emittedCountFor(runId: string, type: "iteration_start" | "done"): number {
	return sessionHostDouble.state.emitted.filter(
		(entry) => entry.runId === runId && entry.type === "agent_event" && entry.eventType === type,
	).length
}
/** TOTAL fan-out size the emissions for (runId,type) were expected to invoke. */
function fanoutTotalFor(runId: string, type: "iteration_start" | "done"): number {
	return sessionHostDouble.state.emitted
		.filter((entry) => entry.runId === runId && entry.type === "agent_event" && entry.eventType === type)
		.reduce((sum, entry) => sum + entry.fanout, 0)
}
/** ACTUAL registered-callback invocation count — counted INSIDE the fan-out. */
function invocationCountFor(runId: string, type: "iteration_start" | "done"): number {
	return sessionHostDouble.state.invocations.filter((entry) => entry.runId === runId && entry.eventType === type).length
}
/** The session ids the ACTUAL registered-callback invocations were correlated to. */
function invokedSessionsFor(runId: string, type: "iteration_start" | "done"): string[] {
	return sessionHostDouble.state.invocations
		.filter((entry) => entry.runId === runId && entry.eventType === type)
		.map((entry) => entry.sessionId)
}

/**
 * SCRIPTED MODEL WITH A DETERMINISTIC PRODUCER BARRIER.
 *
 * `stream()` awaits `gate` BEFORE yielding any step, so the producer cannot
 * reach the tool-call step (and therefore cannot request the approval) until
 * the witness releases the barrier. The barrier is at the START boundary —
 * the same gate is used for the positive and the registration-disabled traces.
 */
class GatedScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(
		private readonly steps: Array<() => AgentModelEvent[]>,
		private readonly gate: Promise<void>,
	) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		await this.gate
		const step = this.steps.shift()
		const events = step ? step() : []
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

/** A command tool whose approval the REAL production path must mint. */
function commandTool(): { tool: AgentTool; invocations: unknown[] } {
	const invocations: unknown[] = []
	const tool = {
		name: "run_commands",
		description: "Run shell commands",
		inputSchema: { type: "object" },
		execute: async (input: unknown) => {
			invocations.push(input)
			return { output: "executed" }
		},
	} as unknown as AgentTool
	return { tool, invocations }
}

function commandStep(toolCallId: string, command: string): () => AgentModelEvent[] {
	return () =>
		[
			{ type: "tool-call-delta", toolCallId, toolName: "run_commands", input: JSON.stringify({ command }) },
			{ type: "finish", reason: "tool-calls" },
		] as unknown as AgentModelEvent[]
}

interface CommittedWrite {
	/** NORMALIZED sequence = position in the ordered actual commit log. */
	norm: number
	/** RAW production tracker sequence, preserved verbatim. */
	rawSeq: number
	writer: string
	phase: string
}

/** Install a transparent observer on the REAL production tracker subscriber
 * seam. The subscriber fires AFTER the write commits, so `currentWriterId` and
 * `get().seq` are the COMMITTED values. */
function observeCommittedWrites(controller: Controller): { log: CommittedWrite[]; dispose: () => void } {
	const tracker = internals(controller).turnStateTracker as unknown as {
		subscribe: (listener: (phase: string) => void) => () => void
		currentWriterId?: string
		get: () => { phase: string; seq: number }
	}
	const log: CommittedWrite[] = []
	if (typeof tracker.subscribe !== "function") {
		throw new Error("opd01c9c2c8: the production turn-state tracker has no subscriber seam")
	}
	const dispose = tracker.subscribe(() => {
		const committed = tracker.get()
		log.push({
			norm: log.length,
			rawSeq: committed.seq,
			writer: tracker.currentWriterId ?? "unknown-legacy-writer",
			phase: committed.phase,
		})
	})
	return { log, dispose }
}

/** The PUBLICATION writers that constitute an approval publication. */
const APPROVAL_WRITER_PATTERN = /approval/i

interface RegistrationTrace {
	/** the observed committed-write log */
	writes: CommittedWrite[]
	/** authority/boundary BEFORE activation */
	authorityBefore: AuthorityRow
	boundaryBefore: BoundaryRow
	/** authority/boundary AFTER the genuine initTask activation */
	authorityAfterActivation: AuthorityRow
	boundaryAfterActivation: BoundaryRow
	/** the ACTUAL active session id the registration is correlated to */
	activeSessionId: string
	/** registered listeners at the moment delivery is attempted */
	registeredListeners: number
	/** attempted emissions vs actual callback invocations for occurrence A */
	emittedStart: number
	emittedDone: number
	invocationsStart: number
	invocationsDone: number
	fanoutStart: number
	invokedSessionsStart: string[]
	/** the producer occurrence id A */
	runId: string
	/** the row-00 observation taken at the callback boundary, BEFORE approval */
	row00: Record<string, string>
	/** the same-A genuine minted approval observed AFTER the barrier release */
	genuineApprovalRequestId: string | undefined
	genuineApprovalPendingAfterRelease: boolean
	/** approval slot state captured at row-00 (must be absent) */
	approvalSlotAtRow00: string
	/** approval writers present in the committed log at row-00 (must be none) */
	approvalWritersAtRow00: number
	/** tool executor invocations (the trace stops before any decision) */
	executorInvocations: number
}

/** The ORIGINAL stateful `deliver` (installed before any per-trace observer). */
const ORIGINAL_DELIVER = sessionHostDouble.deliver

/**
 * ONE bounded trace over the REAL production route.
 *
 * `registrationEnabled = true` is the positive B1/B2 trace; `false` is the
 * registration-disabled control, which disables registration BEFORE the real
 * `initTask` and uses the SAME actual active session id and an equivalent
 * authentic producer stimulus gated at the start boundary.
 *
 * The trace STOPS before any decision is submitted: no approval response and
 * no terminal claim is made.
 */
async function runRegistrationTrace(registrationEnabled: boolean): Promise<RegistrationTrace> {
	const tag = registrationEnabled ? "positive" : "registration-disabled"
	const sessionSeed = `task-opd01c9c2c8-${tag}`
	// The registration-disabled control disables the subscription BEFORE the
	// controller registers its listener.
	sessionHostDouble.state.noOpSubscribe = !registrationEnabled
	const controller = new Controller(makeStubContext())
	const { log: writes, dispose } = observeCommittedWrites(controller)
	try {
		const authorityBefore = authority(controller)
		const boundaryBefore = boundary(controller)

		// (1) REAL trusted activation through the genuine task-start route.
		//     `notifyTrustedTaskActivation()` is NEVER called directly.
		const taskId = (await controller.initTask(`task C8 ${tag} registered bound-start`)) as string
		expect(typeof taskId).toBe("string")
		const authorityAfterActivation = authority(controller)
		const boundaryAfterActivation = boundary(controller)
		const actualSessionId = activeSessionId(controller)
		expect(typeof actualSessionId).toBe("string")
		const registeredListeners = sessionHostDouble.listeners.size

		// (2) AUTHENTIC producer: a REAL AgentRuntime translated by the REAL
		//     RuntimeEventAdapter, fanned out through the ACTUAL registered
		//     listener by the stateful transport double.
		const Adapter = await loadRuntimeEventAdapter()
		const adapter = new Adapter()
		const { tool, invocations } = commandTool()
		const toolCallId = `tc_c8_${tag}`
		const command = `head -1 ${sessionSeed}.txt`
		let releaseProducer: () => void = () => {}
		const producerGate = new Promise<void>((resolve) => {
			releaseProducer = resolve
		})
		const model = new GatedScriptedModel([commandStep(toolCallId, command)], Promise.resolve())
		const runtime = new AgentRuntime({
			sessionId: actualSessionId as string,
			agentId: "agent-opd01c9c2c8",
			conversationId: `conv-opd01c9c2c8-${tag}`,
			model,
			tools: [tool],
			toolPolicies: { "*": { autoApprove: false } },
			// The REAL production interaction coordinator performs the minting.
			// The deterministic producer barrier is installed HERE, at the
			// APPROVAL boundary: the authentic start is NOT blocked (so the bind
			// is observable), but the approval is held until released.
			requestToolApproval: async (request: unknown) => {
				await producerGate
				const result = await internals(controller).interactions.handleRequestToolApproval(request)
				// The REAL production coordinator produces the ToolApprovalResult;
				// this witness is READ-ONLY and never submits a decision, so the
				// produced value is surfaced unchanged.
				return result as never
			},
		})

		// (3) ROW-00 at the CALLBACK BOUNDARY, synchronously, BEFORE approval.
		//     The bind happens inside the registered listener's synchronous
		//     turn, so observing immediately after `deliver` returns observes
		//     the POST-BIND state without polling. Nothing here writes.
		let row00: Record<string, string> | undefined
		let approvalSlotAtRow00 = "unobserved"
		let approvalWritersAtRow00 = -1
		let boundRunId: string | undefined
		sessionHostDouble.deliver = (event: any) => {
			ORIGINAL_DELIVER(event)
			const payload = event?.payload?.event
			if (event?.type !== "agent_event" || payload?.type !== "iteration_start") return
			if (boundRunId !== undefined) return
			boundRunId = String(payload.runId ?? "")
			const auth = authority(controller)
			const bound = boundary(controller)
			const slot = pendingApprovalOwner(controller)
			approvalSlotAtRow00 = slot === undefined ? "absent" : `present:${slot.approvalRequestId ?? "unnamed"}`
			approvalWritersAtRow00 = writes.filter((w) => APPROVAL_WRITER_PATTERN.test(w.writer)).length
			row00 = {
				ownerBound: String(auth.ownerRunId !== undefined),
				ownerIsA: String(auth.ownerRunId !== undefined && auth.ownerRunId === boundRunId),
				pending: String(auth.pendingStart),
				gen: String(auth.generation),
				dispBound: String(auth.displacedRunId !== undefined),
				phase: bound.phase,
				writer: bound.writerId ?? "none",
				seq: String(bound.seq),
				approvalSlot: approvalSlotAtRow00,
				executor: String(invocations.length),
			}
		}

		runtime.subscribe((event: unknown) => {
			const rt = event as unknown as AgentRuntimeEvent
			for (const legacy of adapter.translate(rt as never)) {
				const type = String(legacy.type)
				if (type === "iteration_start" || type === "done") {
					sessionHostDouble.deliver({ type: "agent_event", payload: { sessionId: actualSessionId, event: legacy } })
				}
			}
		})

		const runPromise = runtime.run(`pending ${toolCallId}`)
		// In the positive trace the owner binds at the callback boundary; in the
		// registration-disabled trace NOTHING binds, so bound on the actual
		// emission instead (the stimulus IS produced).
		await waitFor(
			() => (registrationEnabled ? authority(controller).ownerRunId !== undefined : emittedStartSeen()),
			"start delivery",
		)

		// (4) POSITIVE ONLY: release the deterministic approval barrier and
		//     observe the genuine approval minted by the SAME occurrence A.
		//     The registration-disabled control STOPS at the start boundary —
		//     the barrier is NEVER released, so no later approval write can
		//     contaminate the comparison.
		let genuine: ReturnType<typeof pendingApprovalOwner>
		if (registrationEnabled) {
			releaseProducer()
			await waitFor(() => pendingApprovalOwner(controller) !== undefined, "genuine approval mint", 600).catch(
				() => undefined,
			)
			await boundedDrain()
			genuine = pendingApprovalOwner(controller)
		}
		// The trace STOPS before the decision, so `runtime.run()` is deliberately
		// left pending (no approval response is submitted). Its occurrence id is
		// observed from the authentic delivered/emitted start instead.
		const emittedRunId = sessionHostDouble.state.emitted.find(
			(entry) => entry.type === "agent_event" && entry.eventType === "iteration_start",
		)?.runId
		const runId = String(boundRunId ?? emittedRunId ?? "")
		void runPromise

		sessionHostDouble.deliver = ORIGINAL_DELIVER

		return {
			writes,
			authorityBefore,
			boundaryBefore,
			authorityAfterActivation,
			boundaryAfterActivation,
			activeSessionId: actualSessionId as string,
			registeredListeners,
			emittedStart: emittedCountFor(runId, "iteration_start"),
			emittedDone: emittedCountFor(runId, "done"),
			invocationsStart: invocationCountFor(runId, "iteration_start"),
			invocationsDone: invocationCountFor(runId, "done"),
			fanoutStart: fanoutTotalFor(runId, "iteration_start"),
			invokedSessionsStart: invokedSessionsFor(runId, "iteration_start"),
			runId,
			row00: row00 ?? {},
			genuineApprovalRequestId: genuine?.approvalRequestId,
			genuineApprovalPendingAfterRelease: genuine !== undefined,
			approvalSlotAtRow00,
			approvalWritersAtRow00,
			executorInvocations: invocations.length,
		}
	} finally {
		dispose()
		sessionHostDouble.deliver = ORIGINAL_DELIVER
		sessionHostDouble.state.noOpSubscribe = false
	}
}

/** Has the authentic start been EMITTED for any occurrence (registration-free)? */
function emittedStartSeen(): boolean {
	return sessionHostDouble.state.emitted.some((entry) => entry.type === "agent_event" && entry.eventType === "iteration_start")
}

/** The frozen C8 compared fields, in the frozen order. */
const ROW00_FIELDS = [
	"ownerBound",
	"ownerIsA",
	"pending",
	"gen",
	"dispBound",
	"phase",
	"writer",
	"seq",
	"approvalSlot",
	"executor",
] as const

function emitRow(id: string, row: Record<string, string>): string {
	return `${id}|${ROW00_FIELDS.map((f) => `${f}=${row[f] ?? "<missing>"}`).join("|")}`
}

let isolatedHomeDir: string

beforeAll(async () => {
	isolatedHomeDir = mkdtempSync(join(tmpdir(), "opd01c9c2c8-"))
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
	sessionHostDouble.state.emitted = []
	sessionHostDouble.state.invocations = []
	sessionHostDouble.state.listenerDeliveries = 0
	sessionHostDouble.send.mockReset()
	sessionHostDouble.send.mockImplementation(async () => {})
	_resetSdkAbortCauseRetention()
	setSdkAbortCauseRecordProvider(() => [])
})

describe("ACT-CLINEMM-OPD-01-C9-C2-C8 B1/B2 registered transport and bound-start", () => {
	it("B1/B2: the registered transport binds occurrence A at the callback boundary BEFORE the approval is published", async () => {
		const r = await runRegistrationTrace(true)

		console.log("OPD01C9C2C8_OBSERVED_ROWS_BEGIN")
		console.log(emitRow("C8_00_BOUND_START_BEFORE_APPROVAL", r.row00))
		console.log("OPD01C9C2C8_OBSERVED_ROWS_END")

		// --- activation is the genuine initTask route -----------------------
		expect(r.authorityBefore.ownerRunId).toBeUndefined()
		expect(r.authorityAfterActivation.pendingStart).toBe(true)
		expect(r.authorityAfterActivation.ownerRunId).toBeUndefined()
		expect(r.authorityAfterActivation.generation).toBeGreaterThan(r.authorityBefore.generation)
		expect(r.boundaryAfterActivation.phase).toBe("streaming")
		expect(r.boundaryAfterActivation.writerId).toBe("task-start-init-task")

		// --- B1: registered transport actually delivered ----------------- --
		expect(r.registeredListeners).toBeGreaterThan(0)
		expect(r.invocationsStart).toBeGreaterThan(0)
		expect(r.invocationsStart).toBe(r.fanoutStart)
		expect(r.invokedSessionsStart.every((s) => s === r.activeSessionId)).toBe(true)

		// --- B2: bound before approval --------------------------------------
		expect(r.row00.ownerBound).toBe("true")
		expect(r.row00.ownerIsA).toBe("true")
		expect(r.row00.pending).toBe("false")
		expect(r.approvalSlotAtRow00).toBe("absent")
		expect(r.approvalWritersAtRow00).toBe(0)
		expect(r.executorInvocations).toBe(0)

		// --- genuine approval from the SAME occurrence A, after release -----
		expect(r.genuineApprovalPendingAfterRelease).toBe(true)
		expect(typeof r.genuineApprovalRequestId).toBe("string")

		console.log(
			"OPD01C9C2C8_DIAGNOSTICS|" +
				JSON.stringify({
					runId: r.runId,
					activeSessionId: r.activeSessionId,
					registeredListeners: r.registeredListeners,
					emittedStart: r.emittedStart,
					invocationsStart: r.invocationsStart,
					fanoutStart: r.fanoutStart,
					genuineApprovalRequestId: r.genuineApprovalRequestId,
					approvalSlotAtRow00: r.approvalSlotAtRow00,
					approvalWritersAtRow00: r.approvalWritersAtRow00,
					writes: r.writes,
				}),
		)
	})

	it("NC: with registration disabled the authentic emission binds nothing and leaves authority/boundary unchanged", async () => {
		const r = await runRegistrationTrace(false)

		expect(r.registeredListeners).toBe(0)
		expect(r.emittedStart).toBeGreaterThan(0)
		expect(r.invocationsStart).toBe(0)
		expect(r.invocationsDone).toBe(0)
		expect(r.authorityAfterActivation.ownerRunId).toBeUndefined()
		// The emission IS attempted, so the boundary row is captured — and it
		// shows NO accepted-owner bind and the authority/committed boundary
		// unchanged relative to immediately before delivery.
		expect(r.row00.ownerBound).toBe("false")
		expect(r.row00.ownerIsA).toBe("false")
		expect(r.row00.pending).toBe("true")
		expect(r.row00.phase).toBe(r.boundaryAfterActivation.phase)
		expect(r.row00.writer).toBe(r.boundaryAfterActivation.writerId)
		expect(r.approvalSlotAtRow00).toBe("absent")
		expect(r.genuineApprovalPendingAfterRelease).toBe(false)
		expect(r.executorInvocations).toBe(0)
		console.log("OPD01C9C2C8_NC_OBSERVED_ROWS_BEGIN")
		console.log(emitRow("C8_NC_00_DISABLED_DELIVERY", r.row00))
		console.log("OPD01C9C2C8_NC_OBSERVED_ROWS_END")
		console.log("OPD01C9C2C8_NC_DIAGNOSTICS|" + JSON.stringify({ runId: r.runId, activeSessionId: r.activeSessionId }))
	})
})
