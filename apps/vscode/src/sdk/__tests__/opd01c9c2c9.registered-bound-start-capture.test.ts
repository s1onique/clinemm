/**
 * ACT-CLINEMM-OPD-01-C9-C2-C9-REGISTERED-BOUND-START-FINAL-QUALIFICATION-CLOSURE-01
 * — bounded B1/B2 read-only capture + ordered-roster projection witness.
 *
 * PRODUCTION_DELTA=NONE. Qualification-only additive successor of the FROZEN
 * C8 witness (`opd01c9c2c8.registered-transport-and-bound-start-correspondence.test.ts`),
 * which is preserved byte-exact and is NOT edited here.
 *
 * It REUSES the actual C8 execution route (never a bespoke testbed): the real
 * `Controller.initTask` activation, the real `SdkSessionLifecycle` subscription
 * (`subscribeSessionHost` -> `sdkHost.subscribe(options.onSessionEvent)`), the
 * real `AgentRuntime` + real `RuntimeEventAdapter`, the real production
 * `SdkSessionEventCoordinator.handleSessionEvent` callback, the real
 * `SdkInteractionCoordinator.handleRequestToolApproval` mint and the real
 * `TurnStateTracker` committed-write subscriber.
 *
 * C9 closes ONLY the two P1 source-mapping gaps of C8:
 *   P1a  ordered roster + versioned schema: the witness emits the FULL ordered
 *        C9 roster (4 positive snapshots + 3 NC snapshots + 1 explicit
 *        NOT_REACHED approval-boundary status row), with the normalized
 *        modeled vocabulary (ownerOcc / dispOcc / normalized write ordinal /
 *        explicit phase / status) and the RAW identities preserved separately.
 *   P1b  callback cardinality: the ACTUAL fan-out total and the authority
 *        invocation count of the production session callback are counted
 *        SEPARATELY (role-attributed inside the fan-out by the registration
 *        source mapping), and cross-checked against the actual
 *        `handleSessionEvent` entries observed during the fan-out.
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
 * STATEFUL TRANSPORT DOUBLE WITH A REAL SUBSCRIBER REGISTRY (incumbent C2/C8
 * posture) PLUS ROLE-ATTRIBUTED FAN-OUT COUNTING.
 *
 * `state.emitted` is written BEFORE any fan-out; `state.invocations` is written
 * INSIDE the fan-out, one entry per listener ACTUALLY invoked, carrying the
 * ROLE of the invoked listener as determined by its REGISTRATION SOURCE
 * (`SdkController` wires `onSessionEvent: (event) => this.sessionEvents.handleSessionEvent(event)`,
 * so the production session callback's source contains `handleSessionEvent`).
 * The fan-out total and the authority-role invocation count are therefore two
 * DISTINCT actual observables.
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
	const listenerIds = new Map<(event: any) => void, number>()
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
		 * fan-out, immediately before the listener runs. `slot` is the global
		 * invocation ordinal; `listenerId` is the stable registration identity. */
		invocations: [] as Array<{ sessionId: string; runId: string; eventType: string; listenerId: number; slot: number }>,
		/** The invocation slot currently executing inside a fan-out (null outside). */
		activeSlot: null as number | null,
		/** The invocation ordinals during which the REAL production coordinator
		 * handler (`SdkSessionEventCoordinator.handleSessionEvent`) was ACTUALLY
		 * entered — the source-mapped AUTHORITY ROLE attribution. */
		authorityInvocationSlots: [] as number[],
		/** REGISTRATION SOURCE MAP: bounded source excerpt per registered listener. */
		listenerSources: [] as Array<{ index: number; listenerId: number; source: string }>,
		/** ACTUAL fan-out nesting depth (0 outside any fan-out). */
		fanoutDepth: 0,
		listenerDeliveries: 0,
	}
	const roleOf = (listener: (event: any) => void): "authority" | "other" => {
		const id = listenerIds.get(listener)
		if (id === undefined) return "other"
		return state.authorityInvocationSlots.some((slot) => state.invocations[slot]?.listenerId === id) ? "authority" : "other"
	}
	/** Has this invocation ordinal been confirmed as the authority route? */
	const isAuthoritySlot = (slot: number): boolean => state.authorityInvocationSlots.includes(slot)
	return {
		records,
		makeRecord,
		listeners,
		roleOf,
		isAuthoritySlot,
		state,
		subscribe: vi.fn((listener: (event: any) => void) => {
			if (state.noOpSubscribe) {
				return () => {}
			}
			state.subscribeCount += 1
			listeners.add(listener)
			if (!listenerIds.has(listener)) listenerIds.set(listener, listenerIds.size)
			state.listenerSources.push({
				index: state.listenerSources.length,
				listenerId: listenerIds.get(listener) as number,
				source: Function.prototype.toString.call(listener).slice(0, 200),
			})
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
			state.fanoutDepth += 1
			try {
				for (const listener of [...listeners]) {
					// ACTUAL registered-callback invocation — counted INSIDE the fan-out.
					const slot = state.invocations.length
					state.invocations.push({
						sessionId,
						runId,
						eventType,
						listenerId: listenerIds.get(listener) as number,
						slot,
					})
					state.listenerDeliveries += 1
					state.activeSlot = slot
					try {
						listener(event)
					} finally {
						state.activeSlot = null
					}
				}
			} finally {
				state.fanoutDepth -= 1
			}
		},
		start: vi.fn(async (input: { config?: { sessionId?: string } }) => {
			const id = input?.config?.sessionId?.trim() || "opd01c9c2c9-session"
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

/** The single source of the REAL runtime event translator (the same resolved
 * path the C2/C6/C8 witnesses use). */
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
 * interaction coordinator (the same accessor the C6/C8 seams use). */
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
	throw new Error(`opd01c9c2c9: timed out waiting for ${what}`)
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
function emittedStartFor(runId: string): number {
	return sessionHostDouble.state.emitted.filter(
		(entry) => entry.runId === runId && entry.type === "agent_event" && entry.eventType === "iteration_start",
	).length
}
/** TOTAL fan-out invocation count (every role) for occurrence A's start. */
function fanoutInvocationsFor(runId: string): number {
	return sessionHostDouble.state.invocations.filter((entry) => entry.runId === runId && entry.eventType === "iteration_start")
		.length
}
/** AUTHORITY-ROLE invocation count: the invocations during which the REAL
 * production coordinator handler was ACTUALLY entered (source-mapped role). */
function authorityDeliveriesFor(runId: string): number {
	return sessionHostDouble.state.invocations.filter(
		(entry) =>
			entry.runId === runId && entry.eventType === "iteration_start" && sessionHostDouble.isAuthoritySlot(entry.slot),
	).length
}
function registeredListeners(): number {
	return sessionHostDouble.listeners.size
}
/** DISTINCT registered listeners CONFIRMED to carry the authority route by an
 * actually observed coordinator-handler entry inside their fan-out turn. */
function authorityListeners(): number {
	const ids = new Set<number>()
	for (const entry of sessionHostDouble.state.invocations) {
		if (sessionHostDouble.isAuthoritySlot(entry.slot)) ids.add(entry.listenerId)
	}
	return ids.size
}

/**
 * SCRIPTED MODEL WITH A DETERMINISTIC PRODUCER BARRIER (C8 posture, unchanged).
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
 * seam (identical to the C8 posture). The subscriber fires AFTER the write
 * commits, so `currentWriterId` and `get().seq` are the COMMITTED values. */
function observeCommittedWrites(controller: Controller): { log: CommittedWrite[]; dispose: () => void } {
	const tracker = internals(controller).turnStateTracker as unknown as {
		subscribe: (listener: (phase: string) => void) => () => void
		currentWriterId?: string
		get: () => { phase: string; seq: number }
	}
	const log: CommittedWrite[] = []
	if (typeof tracker.subscribe !== "function") {
		throw new Error("opd01c9c2c9: the production turn-state tracker has no subscriber seam")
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

// =====================================================================
// C9 VERSIONED READ-ONLY PROJECTION + ORDERED ROSTER SCHEMA
// =====================================================================

/** The C9 read-only projection of the ACTUAL identities onto the modeled
 * trace-local namespaces (a declared BIJECTION, re-verified by the strict
 * comparator against the RAW identity block):
 *   the trace's own runtime occurrence A  -> 11   (modeled `RunOccA`)
 *   the trace's own minted approval       -> 1001 (modeled `ApvOccA`)
 * An identity that is NOT the trace's own is projected to `UNEXPECTED_IDENTITY`
 * (999), which can never equal a modeled occurrence: the comparison then fails
 * closed instead of silently aliasing. */
const RUN_OCC = 11
const APV_OCC = 1001
const UNEXPECTED_IDENTITY = 999

type RowStatus = "SNAPSHOT" | "NOT_REACHED" | "REACHED"

interface C9Snapshot {
	status: RowStatus
	ownerBound: boolean
	ownerOcc: number
	pending: boolean
	gen: number
	dispOcc: number
	phase: string
	writer: string
	normWrites: number
	wlog: string
	registered: boolean
	listenersTotal: number
	authorityListeners: number
	emitted: number
	fanoutInvocations: number
	authorityDeliveries: number
	approvalSlot: number
	approvalWriters: number
	executor: number
}

interface CaptureContext {
	controller: Controller
	writes: CommittedWrite[]
	occurrenceId: () => string
	mintedApprovalId: () => string | undefined
	executorInvocations: () => number
	status?: RowStatus
}

/** READ-ONLY capture of ONE actual snapshot. Every field is read from the REAL
 * production state at that exact boundary; NO field is filled from the model. */
function captureSnapshot(ctx: CaptureContext): C9Snapshot {
	const auth = authority(ctx.controller)
	const bound = boundary(ctx.controller)
	const slot = pendingApprovalOwner(ctx.controller)
	const occurrence = ctx.occurrenceId()
	const minted = ctx.mintedApprovalId()
	const occurrenceKnown = occurrence !== ""
	const ownerOcc =
		auth.ownerRunId === undefined ? 0 : occurrenceKnown && auth.ownerRunId === occurrence ? RUN_OCC : UNEXPECTED_IDENTITY
	const dispOcc =
		auth.displacedRunId === undefined
			? 0
			: occurrenceKnown && auth.displacedRunId === occurrence
				? RUN_OCC
				: UNEXPECTED_IDENTITY
	const approvalSlot =
		slot === undefined
			? 0
			: slot.approvalRequestId !== undefined && minted !== undefined && slot.approvalRequestId === minted
				? APV_OCC
				: UNEXPECTED_IDENTITY
	return {
		status: ctx.status ?? "SNAPSHOT",
		ownerBound: auth.ownerRunId !== undefined,
		ownerOcc,
		pending: auth.pendingStart,
		gen: auth.generation,
		dispOcc,
		phase: bound.phase,
		writer: bound.writerId ?? "none",
		normWrites: ctx.writes.length,
		wlog: ctx.writes.map((w) => w.writer).join(","),
		registered: registeredListeners() > 0,
		listenersTotal: registeredListeners(),
		authorityListeners: authorityListeners(),
		emitted: occurrenceKnown ? emittedStartFor(occurrence) : 0,
		fanoutInvocations: occurrenceKnown ? fanoutInvocationsFor(occurrence) : 0,
		authorityDeliveries: occurrenceKnown ? authorityDeliveriesFor(occurrence) : 0,
		approvalSlot,
		approvalWriters: ctx.writes.filter((w) => APPROVAL_WRITER_PATTERN.test(w.writer)).length,
		executor: ctx.executorInvocations(),
	}
}

/** The frozen C9 compared SNAPSHOT field order (versioned schema v1). */
const C9_SNAPSHOT_FIELDS = [
	"status",
	"ownerBound",
	"ownerOcc",
	"pending",
	"gen",
	"dispOcc",
	"phase",
	"writer",
	"normWrites",
	"wlog",
	"registered",
	"listenersTotal",
	"authorityListeners",
	"emitted",
	"fanoutInvocations",
	"authorityDeliveries",
	"approvalSlot",
	"approvalWriters",
	"executor",
] as const

function snapshotRow(id: string, s: C9Snapshot): string {
	const values: Record<string, string> = {
		status: s.status,
		ownerBound: String(s.ownerBound),
		ownerOcc: String(s.ownerOcc),
		pending: String(s.pending),
		gen: String(s.gen),
		dispOcc: String(s.dispOcc),
		phase: s.phase,
		writer: s.writer,
		normWrites: String(s.normWrites),
		wlog: s.wlog,
		registered: String(s.registered),
		listenersTotal: String(s.listenersTotal),
		authorityListeners: String(s.authorityListeners),
		emitted: String(s.emitted),
		fanoutInvocations: String(s.fanoutInvocations),
		authorityDeliveries: String(s.authorityDeliveries),
		approvalSlot: String(s.approvalSlot),
		approvalWriters: String(s.approvalWriters),
		executor: String(s.executor),
	}
	return `opd01c9c2c9:${id}|${C9_SNAPSHOT_FIELDS.map((f) => `${f}=${values[f]}`).join("|")}`
}

/** The explicit NOT_REACHED status discriminator row (never a duplicated
 * snapshot: it carries ONLY the observed status of the unreached boundary). */
function statusRow(id: string, status: RowStatus): string {
	return `opd01c9c2c9:${id}|status=${status}`
}

// =====================================================================
// THE BOUNDED C9 TRACE OVER THE REAL PRODUCTION ROUTE
// =====================================================================

interface C9Trace {
	kind: "positive" | "registration-disabled"
	runId: string
	activeSessionId: string
	approvalRequestId: string | undefined
	preActivation: C9Snapshot
	activated: C9Snapshot
	postEmission: C9Snapshot
	postMint: C9Snapshot | undefined
	/** the explicit, observed approval-boundary status of this trace */
	approvalBoundaryStatus: RowStatus
	executorInvocations: number
	registeredListeners: number
	authorityListenerCount: number
	listenerSources: Array<{ index: number; listenerId: number; source: string }>
	emittedStart: number
	fanoutInvocations: number
	authorityDeliveries: number
	coordinatorAuthorityEntries: number
	coordinatorEntriesOutsideFanout: number
}

/** The ORIGINAL stateful `deliver` (installed before any per-trace observer). */
const ORIGINAL_DELIVER = sessionHostDouble.deliver

async function runC9Trace(registrationEnabled: boolean): Promise<C9Trace> {
	const tag = registrationEnabled ? "positive" : "registration-disabled"
	const sessionSeed = `task-opd01c9c2c9-${tag}`
	sessionHostDouble.state.noOpSubscribe = !registrationEnabled
	const controller = new Controller(makeStubContext())
	const { log: writes, dispose } = observeCommittedWrites(controller)
	// CROSS-CHECK PROXY on the REAL production coordinator handler: counts the
	// entries that occur INSIDE a transport fan-out, and those that do not.
	const coordinator = internals(controller).sessionEvents
	const originalHandler = coordinator.handleSessionEvent
	let coordinatorAuthorityEntries = 0
	let coordinatorEntriesOutsideFanout = 0
	coordinator.handleSessionEvent = (event: unknown) => {
		if (sessionHostDouble.state.fanoutDepth > 0) {
			// ACTUAL authority-route entry INSIDE a transport fan-out: attribute
			// the role to the invocation slot that is executing right now.
			coordinatorAuthorityEntries += 1
			const slot = sessionHostDouble.state.activeSlot
			if (slot !== null && !sessionHostDouble.isAuthoritySlot(slot)) {
				sessionHostDouble.state.authorityInvocationSlots.push(slot)
			}
		} else {
			coordinatorEntriesOutsideFanout += 1
		}
		return originalHandler.call(coordinator, event)
	}
	try {
		const occurrenceRef = { id: "" }
		const mintedRef: { id: string | undefined } = { id: undefined }
		let executorInvocations: () => number = () => 0
		const capture = (status?: RowStatus): C9Snapshot =>
			captureSnapshot({
				controller,
				writes,
				occurrenceId: () => occurrenceRef.id,
				mintedApprovalId: () => mintedRef.id,
				executorInvocations,
				status,
			})

		// (0) PRE-ACTIVATION snapshot — before the genuine initTask route.
		const preActivation = capture()

		// (1) REAL trusted activation through the genuine task-start route.
		//     `notifyTrustedTaskActivation()` is NEVER called directly.
		const taskId = (await controller.initTask(`task C9 ${tag} registered bound-start`)) as string
		expect(typeof taskId).toBe("string")
		const actualSessionId = activeSessionId(controller)
		expect(typeof actualSessionId).toBe("string")

		// (2) ACTIVATED / STREAMING snapshot — after the genuine activation
		//     route (which installs the session-host subscription).
		const activated = capture()

		// (3) AUTHENTIC producer: REAL AgentRuntime translated by the REAL
		//     RuntimeEventAdapter, fanned out through the ACTUAL registered
		//     listeners by the stateful transport double.
		const Adapter = await loadRuntimeEventAdapter()
		const adapter = new Adapter()
		const { tool, invocations } = commandTool()
		executorInvocations = () => invocations.length
		const toolCallId = `tc_c9_${tag}`
		const command = `head -1 ${sessionSeed}.txt`
		let releaseProducer: () => void = () => {}
		const producerGate = new Promise<void>((resolve) => {
			releaseProducer = resolve
		})
		const model = new GatedScriptedModel([commandStep(toolCallId, command)], Promise.resolve())
		const runtime = new AgentRuntime({
			sessionId: actualSessionId as string,
			agentId: "agent-opd01c9c2c9",
			conversationId: `conv-opd01c9c2c9-${tag}`,
			model,
			tools: [tool],
			toolPolicies: { "*": { autoApprove: false } },
			requestToolApproval: async (request: unknown) => {
				await producerGate
				const result = await internals(controller).interactions.handleRequestToolApproval(request)
				return result as never
			},
		})

		// (4) THE EMISSION / CALLBACK-BOUNDARY SNAPSHOT. The bind happens inside
		//     the registered listener's synchronous turn, so observing
		//     immediately after the fan-out returns observes the POST-BIND (or,
		//     with registration disabled, POST-EMISSION-AND-ZERO-DELIVERY)
		//     state without polling. Nothing here writes.
		let postEmission: C9Snapshot | undefined
		sessionHostDouble.deliver = (event: any) => {
			ORIGINAL_DELIVER(event)
			const payload = event?.payload?.event
			if (event?.type !== "agent_event" || payload?.type !== "iteration_start") return
			if (occurrenceRef.id === "") occurrenceRef.id = String(payload.runId ?? "")
			if (postEmission !== undefined) return
			postEmission = capture()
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
		await waitFor(
			() => (registrationEnabled ? authority(controller).ownerRunId !== undefined : occurrenceRef.id !== ""),
			"start delivery",
		)
		if (postEmission === undefined) throw new Error("opd01c9c2c9: the emission boundary snapshot was not captured")

		// (5) POSITIVE ONLY: release the deterministic approval barrier and
		//     observe the genuine approval minted by the SAME occurrence A.
		//     The registration-disabled control STOPS at the emission boundary —
		//     the barrier is NEVER released.
		let postMint: C9Snapshot | undefined
		if (registrationEnabled) {
			releaseProducer()
			await waitFor(() => pendingApprovalOwner(controller) !== undefined, "genuine approval mint", 600).catch(
				() => undefined,
			)
			mintedRef.id = pendingApprovalOwner(controller)?.approvalRequestId
			await boundedDrain()
			postMint = capture()
		} else {
			await boundedDrain()
		}

		// EXPLICIT, OBSERVED approval-boundary status discriminator: the boundary
		// is REACHED only if a genuine pending approval slot and/or an approval
		// publication writer actually exists in the observed state.
		const approvalBoundaryStatus: RowStatus =
			pendingApprovalOwner(controller) === undefined &&
			writes.filter((w) => APPROVAL_WRITER_PATTERN.test(w.writer)).length === 0
				? "NOT_REACHED"
				: "REACHED"

		// the trace STOPS before any decision; bound the pending runtime work so
		// it cannot leak into another test instance.
		sessionHostDouble.deliver = ORIGINAL_DELIVER
		runtime.abort("opd01c9c2c9 qualification trace complete")
		await boundedDrain()
		void runPromise.catch(() => undefined)

		return {
			kind: registrationEnabled ? "positive" : "registration-disabled",
			runId: occurrenceRef.id,
			activeSessionId: actualSessionId as string,
			approvalRequestId: mintedRef.id,
			preActivation,
			activated,
			postEmission,
			postMint,
			approvalBoundaryStatus,
			executorInvocations: executorInvocations(),
			registeredListeners: registeredListeners(),
			authorityListenerCount: authorityListeners(),
			listenerSources: [...sessionHostDouble.state.listenerSources],
			emittedStart: occurrenceRef.id === "" ? 0 : emittedStartFor(occurrenceRef.id),
			fanoutInvocations: occurrenceRef.id === "" ? 0 : fanoutInvocationsFor(occurrenceRef.id),
			authorityDeliveries: occurrenceRef.id === "" ? 0 : authorityDeliveriesFor(occurrenceRef.id),
			coordinatorAuthorityEntries,
			coordinatorEntriesOutsideFanout,
		}
	} finally {
		coordinator.handleSessionEvent = originalHandler
		dispose()
		sessionHostDouble.deliver = ORIGINAL_DELIVER
		sessionHostDouble.state.noOpSubscribe = false
	}
}

let isolatedHomeDir: string

beforeAll(async () => {
	isolatedHomeDir = mkdtempSync(join(tmpdir(), "opd01c9c2c9-"))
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
	sessionHostDouble.state.authorityInvocationSlots = []
	sessionHostDouble.state.activeSlot = null
	sessionHostDouble.state.listenerSources = []
	sessionHostDouble.state.fanoutDepth = 0
	sessionHostDouble.state.listenerDeliveries = 0
	sessionHostDouble.send.mockReset()
	sessionHostDouble.send.mockImplementation(async () => {})
	_resetSdkAbortCauseRetention()
	setSdkAbortCauseRecordProvider(() => [])
})

/** The C9 ordered roster ids (contract-declared before final execution). */
const POSITIVE_IDS = [
	"C9_POS_00_PRE_ACTIVATION",
	"C9_POS_01_ACTIVATED_STREAMING",
	"C9_POS_02_BOUND_ROW00_PRE_APPROVAL",
	"C9_POS_03_APPROVAL_MINTED_AFTER_RELEASE",
] as const
const NC_IDS = [
	"C9_NC_00_PRE_ACTIVATION",
	"C9_NC_01_ACTIVATED_STREAMING",
	"C9_NC_02_EMITTED_NO_DELIVERY",
	"C9_NC_03_APPROVAL_BOUNDARY_NOT_REACHED",
] as const

describe("ACT-CLINEMM-OPD-01-C9-C2-C9 B1/B2 ordered-roster capture + role-attributed cardinality", () => {
	it("POSITIVE: the registered transport binds occurrence A before approval and mints from the SAME occurrence A", async () => {
		const r = await runC9Trace(true)
		const mint = r.postMint
		expect(mint).toBeDefined()
		if (mint === undefined) return

		console.log("OPD01C9C2C9_OBSERVED_ROWS_BEGIN")
		console.log(snapshotRow(POSITIVE_IDS[0], r.preActivation))
		console.log(snapshotRow(POSITIVE_IDS[1], r.activated))
		console.log(snapshotRow(POSITIVE_IDS[2], r.postEmission))
		console.log(snapshotRow(POSITIVE_IDS[3], mint))
		console.log("OPD01C9C2C9_OBSERVED_ROWS_END")

		console.log(
			"OPD01C9C2C9_RAW_OBSERVATIONS|" +
				JSON.stringify({
					trace: r.kind,
					runId: r.runId,
					approvalRequestId: r.approvalRequestId,
					activeSessionId: r.activeSessionId,
					registeredListeners: r.registeredListeners,
					authorityListenerCount: r.authorityListenerCount,
					listenerSources: r.listenerSources,
					emittedStart: r.emittedStart,
					fanoutInvocations: r.fanoutInvocations,
					authorityDeliveries: r.authorityDeliveries,
					coordinatorAuthorityEntries: r.coordinatorAuthorityEntries,
					coordinatorEntriesOutsideFanout: r.coordinatorEntriesOutsideFanout,
					executorInvocations: r.executorInvocations,
					approvalBoundaryStatus: r.approvalBoundaryStatus,
				}),
		)

		// --- the pre-approval boundary is genuine -----------------------------
		expect(r.postEmission.approvalSlot).toBe(0)
		expect(r.postEmission.approvalWriters).toBe(0)
		expect(r.postEmission.ownerBound).toBe(true)
		expect(r.postEmission.ownerOcc).toBe(RUN_OCC)
		expect(r.executorInvocations).toBe(0)
		// --- the genuine approval is minted AFTER the barrier release ---------
		expect(r.approvalBoundaryStatus).toBe("REACHED")
		expect(typeof r.approvalRequestId).toBe("string")
		expect(r.approvalRequestId).not.toBe(r.runId)
		expect(mint.approvalSlot).toBe(APV_OCC)
		expect(mint.ownerOcc).toBe(RUN_OCC)
		// --- fan-out total and authority delivery are DISTINCT observables ----
		expect(r.emittedStart).toBe(1)
		expect(r.registeredListeners).toBeGreaterThan(0)
		expect(r.fanoutInvocations).toBe(r.registeredListeners * r.emittedStart)
		expect(r.authorityDeliveries).toBe(r.authorityListenerCount * r.emittedStart)
		expect(r.authorityDeliveries).toBeLessThan(r.fanoutInvocations)
		expect(r.coordinatorAuthorityEntries).toBe(r.authorityDeliveries)
	})

	it("NC: with registration disabled the authentic emission binds nothing and leaves authority/boundary unchanged", async () => {
		const r = await runC9Trace(false)

		console.log("OPD01C9C2C9_OBSERVED_ROWS_BEGIN")
		console.log(snapshotRow(NC_IDS[0], r.preActivation))
		console.log(snapshotRow(NC_IDS[1], r.activated))
		console.log(snapshotRow(NC_IDS[2], r.postEmission))
		console.log(statusRow(NC_IDS[3], r.approvalBoundaryStatus))
		console.log("OPD01C9C2C9_OBSERVED_ROWS_END")

		console.log(
			"OPD01C9C2C9_RAW_OBSERVATIONS|" +
				JSON.stringify({
					trace: r.kind,
					runId: r.runId,
					approvalRequestId: r.approvalRequestId,
					activeSessionId: r.activeSessionId,
					registeredListeners: r.registeredListeners,
					authorityListenerCount: r.authorityListenerCount,
					listenerSources: r.listenerSources,
					emittedStart: r.emittedStart,
					fanoutInvocations: r.fanoutInvocations,
					authorityDeliveries: r.authorityDeliveries,
					coordinatorAuthorityEntries: r.coordinatorAuthorityEntries,
					coordinatorEntriesOutsideFanout: r.coordinatorEntriesOutsideFanout,
					executorInvocations: r.executorInvocations,
					approvalBoundaryStatus: r.approvalBoundaryStatus,
				}),
		)

		expect(r.registeredListeners).toBe(0)
		expect(r.authorityListenerCount).toBe(0)
		expect(r.emittedStart).toBeGreaterThan(0)
		expect(r.fanoutInvocations).toBe(0)
		expect(r.authorityDeliveries).toBe(0)
		expect(r.coordinatorAuthorityEntries).toBe(0)
		expect(r.postEmission.ownerBound).toBe(false)
		expect(r.postEmission.ownerOcc).toBe(0)
		expect(r.postEmission.pending).toBe(true)
		expect(r.postEmission.gen).toBe(r.activated.gen)
		expect(r.postEmission.phase).toBe(r.activated.phase)
		expect(r.postEmission.writer).toBe(r.activated.writer)
		expect(r.postEmission.normWrites).toBe(r.activated.normWrites)
		expect(r.approvalBoundaryStatus).toBe("NOT_REACHED")
		expect(r.executorInvocations).toBe(0)
	})

	it("CONTROL: authority delivery is role-specific inside the fan-out and a direct coordinator injection is NOT transport delivery", async () => {
		// A SEPARATE, bounded controller instance — never part of the compared
		// roster. It proves the ACTUAL role/count mapping by controls:
		//   (a) a NON-authority registered listener's invocation is counted in the
		//       fan-out total and is NOT an authority delivery;
		//   (b) a direct coordinator injection (outside any fan-out) is NOT a
		//       transport delivery, even when it binds an accepted owner.
		const controller = new Controller(makeStubContext())
		const decoySession = "opd01c9c2c9-control-session"
		const decoyRun = "opd01c9c2c9-control-run"
		const decoyCalls: string[] = []
		const decoy = (event: any) => {
			decoyCalls.push(String(event?.payload?.event?.type ?? ""))
		}
		const unsubscribe = sessionHostDouble.subscribe(decoy)
		try {
			expect(registeredListeners()).toBe(1)
			expect(authorityListeners()).toBe(0)
			sessionHostDouble.deliver({
				type: "agent_event",
				payload: { sessionId: decoySession, event: { type: "iteration_start", runId: decoyRun } },
			})
			// (a) fan-out total counts the decoy invocation; authority deliveries are 0
			expect(emittedStartFor(decoyRun)).toBe(1)
			expect(fanoutInvocationsFor(decoyRun)).toBe(1)
			expect(authorityDeliveriesFor(decoyRun)).toBe(0)
			expect(decoyCalls).toEqual(["iteration_start"])
			// (b) direct coordinator injection: NOT inside a fan-out
			await internals(controller)
				.sessionEvents.handleSessionEvent({
					type: "agent_event",
					payload: { sessionId: decoySession, event: { type: "iteration_start", runId: decoyRun } },
				})
				.catch(() => undefined)
			expect(authorityDeliveriesFor(decoyRun)).toBe(0)
			expect(fanoutInvocationsFor(decoyRun)).toBe(1)
			expect(sessionHostDouble.state.fanoutDepth).toBe(0)
		} finally {
			unsubscribe()
		}
	})
})
