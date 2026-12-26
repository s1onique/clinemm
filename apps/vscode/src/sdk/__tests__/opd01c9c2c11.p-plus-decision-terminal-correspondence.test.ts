/**
 * ACT-CLINEMM-OPD-01-C9-C2-C11-P-PLUS-DECISION-TO-TERMINAL-EXECUTABLE-CORRESPONDENCE-01
 * — bounded P+ (affirmative decision -> terminal settlement) read-only witness.
 *
 * PRODUCTION_DELTA=NONE. Qualification-only versioned successor of the FROZEN
 * C9 witness (`opd01c9c2c9.registered-bound-start-capture.test.ts`), which is
 * preserved byte-exact and is NOT edited here. This file is a minimal
 * versioned equivalent of the C9 route, extended past the C9 `postMint`
 * boundary (C9 stops there and aborts).
 *
 * It REUSES the identical route (never a bespoke testbed): the real
 * `Controller.initTask` activation, the real `SdkSessionLifecycle` subscription,
 * the real `AgentRuntime` + real `RuntimeEventAdapter`, the real production
 * `SdkSessionEventCoordinator.handleSessionEvent` callback, the real
 * `SdkInteractionCoordinator.handleRequestToolApproval` mint, the real
 * `SdkController.askResponse` decision entry and the real `TurnStateTracker`
 * committed-write subscriber.
 *
 * C11 W1 extends the SAME positive trace through the ONE causal chain:
 *   bound A before mint -> genuine minted approval -> MATCHED YES consumed by
 *   the production `resolvePendingToolApproval` -> the ACTUAL resolved approval
 *   result returned to the runtime -> ONE genuine executor admission -> ordinary
 *   same-run continuation -> authentic terminal emission / registered delivery /
 *   terminal-owner admission -> effective committed settlement.
 *
 * The P− case, R/H, Q/Qa/X, and every other case are OUT OF SCOPE here.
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
			const id = input?.config?.sessionId?.trim() || "opd01c9c2c11-session"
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
	/** the ACTUAL task proxy created by the genuine initTask route */
	task?: { taskState?: { askResponse?: string } }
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
	throw new Error(`opd01c9c2c11: timed out waiting for ${what}`)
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

/** A command tool whose approval the REAL production path must mint.
 *
 * C11: the ACTUAL `AgentToolContext` the runtime passes to `tool.execute` is
 * recorded verbatim (production-owned runtime identity — never synthesized). */
interface ExecutorAdmission {
	/** the actual tool input the runtime admitted */
	input: unknown
	/** production-owned context identity read from the real AgentToolContext */
	runId?: string
	sessionId?: string
	iteration?: number
}
function commandTool(onAdmit?: (admission: ExecutorAdmission) => void): {
	tool: AgentTool
	invocations: ExecutorAdmission[]
} {
	const invocations: ExecutorAdmission[] = []
	const tool = {
		name: "run_commands",
		description: "Run shell commands",
		inputSchema: { type: "object" },
		execute: async (input: unknown, context: unknown) => {
			const ctx = (context ?? {}) as { runId?: unknown; sessionId?: unknown; iteration?: unknown }
			const admission: ExecutorAdmission = {
				input,
				...(typeof ctx.runId === "string" ? { runId: ctx.runId } : {}),
				...(typeof ctx.sessionId === "string" ? { sessionId: ctx.sessionId } : {}),
				...(typeof ctx.iteration === "number" ? { iteration: ctx.iteration } : {}),
			}
			invocations.push(admission)
			// the ACTUAL executor-entry boundary (production-owned moment)
			onAdmit?.(admission)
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

/** The ACTUAL ordinary continuation step: the same run yields its final answer
 * and finishes with `reason: "stop"` (mirrors the incumbent C6 fixture
 * `finishStep` in ./fixtures/aa01-c3-c3-c2-host-response-seam.ts). This is the
 * ORDINARY completion stimulus — NOT a cleanup abort. */
function finishStep(): () => AgentModelEvent[] {
	return () =>
		[
			{ type: "text-delta", text: "done" },
			{ type: "finish", reason: "stop" },
		] as unknown as AgentModelEvent[]
}

interface CommittedWrite {
	/** NORMALIZED sequence = position in the ordered actual commit log. */
	norm: number
	/** RAW production tracker sequence, preserved verbatim. */
	rawSeq: number
	writer: string
	phase: string
	/** the COMMITTED pause-cause projection when the writer produced one */
	pauseCause?: string
	/** the committed interruption occurrence identity, when present */
	pauseSourceOccurrence?: string
}

/** Install a transparent observer on the REAL production tracker subscriber
 * seam (identical to the C8 posture). The subscriber fires AFTER the write
 * commits, so `currentWriterId` and `get().seq` are the COMMITTED values. */
function observeCommittedWrites(
	controller: Controller,
	onCommit?: (write: CommittedWrite) => void,
): { log: CommittedWrite[]; dispose: () => void } {
	const tracker = internals(controller).turnStateTracker as unknown as {
		subscribe: (listener: (phase: string) => void) => () => void
		currentWriterId?: string
		get: () => {
			phase: string
			seq: number
			pauseReason?: { cause?: string; sourceOccurrence?: string }
		}
	}
	const log: CommittedWrite[] = []
	if (typeof tracker.subscribe !== "function") {
		throw new Error("opd01c9c2c11: the production turn-state tracker has no subscriber seam")
	}
	const dispose = tracker.subscribe(() => {
		const committed = tracker.get()
		const pause = committed.pauseReason
		const write: CommittedWrite = {
			norm: log.length,
			rawSeq: committed.seq,
			writer: tracker.currentWriterId ?? "unknown-legacy-writer",
			phase: committed.phase,
			...(typeof pause?.cause === "string" ? { pauseCause: pause.cause } : {}),
			...(typeof pause?.sourceOccurrence === "string" ? { pauseSourceOccurrence: pause.sourceOccurrence } : {}),
		}
		log.push(write)
		// the ACTUAL commit boundary, observed AFTER the write committed
		onCommit?.(write)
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

interface C11Snapshot {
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
function captureSnapshot(ctx: CaptureContext): C11Snapshot {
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
const C11_SNAPSHOT_FIELDS = [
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

function snapshotRow(id: string, s: C11Snapshot): string {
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
	return `opd01c9c2c11:${id}|${C11_SNAPSHOT_FIELDS.map((f) => `${f}=${values[f]}`).join("|")}`
}

/** The explicit NOT_REACHED status discriminator row (never a duplicated
 * snapshot: it carries ONLY the observed status of the unreached boundary). */
function statusRow(id: string, status: RowStatus): string {
	return `opd01c9c2c11:${id}|status=${status}`
}

// =====================================================================
// C11 P+ EXTENSION OF THE SAME SNAPSHOT (versioned schema v2)
// =====================================================================

/** The terminal phases the REAL production coordinator can commit at turn end. */
const TERMINAL_PHASES: ReadonlySet<string> = new Set(["completed", "awaiting_followup", "resumable", "error"])

/** EFFECTIVE terminal settlements = COMMITTED terminal-phase writes actually
 * observed on the REAL production tracker (never a raw delivery, never a
 * deferral deposit). */
function settlementWrites(writes: CommittedWrite[]): CommittedWrite[] {
	return writes.filter((w) => TERMINAL_PHASES.has(w.phase))
}

interface C11PlusSnapshot extends C11Snapshot {
	/** the ACTUAL resolved approval decision returned to the runtime */
	approved: string
	/** the ACTUAL terminal-owner admission verdict observed at source */
	admit: string
	/** number of EFFECTIVE terminal settlements actually committed */
	settlements: number
	/** the writers of those settlements, in commit order */
	settledWriters: string
	/** actual iteration_start emissions for occurrence A (same-run continuation) */
	iterationsStarted: number
}

/** The versioned C11 P+ row: the C9 snapshot row plus the P+ boundary fields. */
function plusRow(id: string, s: C11PlusSnapshot): string {
	return `${snapshotRow(id, s)}|approved=${s.approved}|admit=${s.admit}|settlements=${s.settlements}|settledWriters=${s.settledWriters}|iterationsStarted=${s.iterationsStarted}`
}

/** The FROZEN canonical order of the C11 P+ boundary roster. Each boundary is
 * captured at its OWN physical moment (approval resolve / executor entry /
 * second iteration_start / admission verdict / terminal commit), never by a
 * polling order; the roster is emitted in this declared causal order. */
const C11_ROSTER_ORDER = [
	"C11_POS_00_PRE_ACTIVATION",
	"C11_POS_01_ACTIVATED_STREAMING",
	"C11_POS_02_BOUND_A_PRE_APPROVAL",
	"C11_POS_03_LIVE_APPROVAL_MINTED",
	"C11_POS_04_APPROVAL_RESOLVED_YES_CONSUMED",
	"C11_POS_05_EXECUTOR_ADMITTED",
	"C11_POS_06_SAME_RUN_CONTINUATION",
	"C11_POS_07_TERMINAL_DELIVERED_ADMITTED",
	"C11_POS_08_EFFECTIVE_COMMITTED_SETTLEMENT",
] as const

function orderedRoster(
	rows: Array<{ id: string; snapshot: C11PlusSnapshot }>,
): Array<{ id: string; snapshot: C11PlusSnapshot }> {
	return C11_ROSTER_ORDER.flatMap((id) => rows.filter((row) => row.id === id))
}

// =====================================================================
// THE BOUNDED C9 TRACE OVER THE REAL PRODUCTION ROUTE
// =====================================================================

interface C11ResolvedApproval {
	/** the ACTUAL `approved` value the production resolver returned */
	approved: boolean
	/** the denial reason, when the resolver supplied one */
	reason?: string
	/** the decision kind/reason/source, when the resolver supplied a decision */
	decisionKind?: string
	decisionReason?: string
	decisionSource?: string
	/** how many times the wrapped production callback returned a result */
	resolutionCount: number
}

interface C11Trace {
	kind: "positive" | "registration-disabled"
	runId: string
	activeSessionId: string
	approvalRequestId: string | undefined
	preActivation: C11Snapshot
	activated: C11Snapshot
	postEmission: C11Snapshot
	postMint: C11Snapshot | undefined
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
	// ---- C11 P+ extension (positive leg only) ----
	/** the ACTUAL approval result the production resolver returned, if any */
	resolvedApproval: C11ResolvedApproval | undefined
	/** rejection of the wrapped production callback, if it rejected */
	approvalRejection: string | undefined
	/** P+ boundary snapshots (ordered) */
	boundaryRows: Array<{ id: string; snapshot: C11PlusSnapshot }>
	/** the RAW identity block of this bounded trace */
	raw: Record<string, unknown>
	/** the actual terminal admission verdicts received at source */
	terminalAdmissionVerdicts: Array<{ incomingOccurrence: string | undefined; authorized: boolean }>
	/** the ACTUAL legacy terminal event(s) the adapter produced for occurrence A */
	terminalEvents: Array<Record<string, unknown>>
	/** the committed write log (raw) */
	writes: CommittedWrite[]
	/** the actual executor admissions recorded from the real AgentToolContext */
	executorAdmissions: ExecutorAdmission[]
	/** the actual runtime run outcome identity */
	runStatus: string | undefined
}

/** The ORIGINAL stateful `deliver` (installed before any per-trace observer). */
const ORIGINAL_DELIVER = sessionHostDouble.deliver

async function runC11Trace(registrationEnabled: boolean): Promise<C11Trace> {
	const tag = registrationEnabled ? "positive" : "registration-disabled"
	const sessionSeed = `task-opd01c9c2c11-${tag}`
	sessionHostDouble.state.noOpSubscribe = !registrationEnabled
	const controller = new Controller(makeStubContext())
	/** function-scoped handle so the observer callback can reach the per-trace
	 * boundary capture once it exists (it is registered before the try block). */
	let onCommittedWrite: ((write: CommittedWrite) => void) | undefined
	const { log: writes, dispose } = observeCommittedWrites(controller, (write) => {
		onCommittedWrite?.(write)
	})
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
	/** restore handle for the transparent terminal-admission observer (set only
	 * when the production method exists); function-scoped so the finally sees it. */
	let restoreTerminalAdmissionObserver: (() => void) | undefined
	try {
		const occurrenceRef = { id: "" }
		const mintedRef: { id: string | undefined } = { id: undefined }
		let executorInvocations: () => number = () => 0
		// C11 P+ ACTUALS captured transparently through the identical route.
		const approvalResults: C11ResolvedApproval[] = []
		let approvalRejection: string | undefined
		const terminalAdmissionVerdicts: Array<{ incomingOccurrence: string | undefined; authorized: boolean }> = []
		const terminalEvents: Array<Record<string, unknown>> = []
		let executorAdmissions: ExecutorAdmission[] = []
		const boundaryRows: Array<{ id: string; snapshot: C11PlusSnapshot }> = []
		const capture = (status?: RowStatus): C11Snapshot =>
			captureSnapshot({
				controller,
				writes,
				occurrenceId: () => occurrenceRef.id,
				mintedApprovalId: () => mintedRef.id,
				executorInvocations,
				status,
			})
		const capturePlus = (status?: RowStatus): C11PlusSnapshot => ({
			...capture(status),
			approved:
				approvalResults.length === 0 ? "none" : approvalResults.some((r) => r.approved === true) ? "yes" : "no",
			admit:
				terminalAdmissionVerdicts.length === 0
					? "none"
					: terminalAdmissionVerdicts.some((v) => v.authorized)
						? "admitted"
						: "rejected",
			settlements: settlementWrites(writes).length,
			settledWriters: settlementWrites(writes)
				.map((w) => w.writer)
				.join(","),
			iterationsStarted: occurrenceRef.id === "" ? 0 : emittedStartFor(occurrenceRef.id),
		})
		const boundaryRow = (id: string, status?: RowStatus): C11PlusSnapshot => {
			const snapshot = capturePlus(status)
			boundaryRows.push({ id, snapshot })
			return snapshot
		}
		// the ACTUAL terminal-commit boundary: the production tracker subscriber
		// fires AFTER the write committed, so the settlement snapshot is taken at
		// the committed write itself (never from a later poll).
		onCommittedWrite = (write) => {
			if (!TERMINAL_PHASES.has(write.phase)) return
			if (boundaryRows.some((row) => row.id === "C11_POS_08_EFFECTIVE_COMMITTED_SETTLEMENT")) return
			boundaryRow("C11_POS_08_EFFECTIVE_COMMITTED_SETTLEMENT")
		}

		// (0) PRE-ACTIVATION snapshot — before the genuine initTask route.
		const preActivation = capture()
		boundaryRow("C11_POS_00_PRE_ACTIVATION")

		// (1) REAL trusted activation through the genuine task-start route.
		//     `notifyTrustedTaskActivation()` is NEVER called directly.
		const taskId = (await controller.initTask(`task C9 ${tag} registered bound-start`)) as string
		expect(typeof taskId).toBe("string")
		const actualSessionId = activeSessionId(controller)
		expect(typeof actualSessionId).toBe("string")

		// (2) ACTIVATED / STREAMING snapshot — after the genuine activation
		//     route (which installs the session-host subscription).
		const activated = capture()
		boundaryRow("C11_POS_01_ACTIVATED_STREAMING")

		// (3) AUTHENTIC producer: REAL AgentRuntime translated by the REAL
		//     RuntimeEventAdapter, fanned out through the ACTUAL registered
		//     listeners by the stateful transport double.
		const Adapter = await loadRuntimeEventAdapter()
		const adapter = new Adapter()
		const { tool, invocations } = commandTool(() => {
			// the ACTUAL executor-entry boundary: captured at the production
			// runtime's own tool admission, before the tool result is returned
			boundaryRow("C11_POS_05_EXECUTOR_ADMITTED")
		})
		executorInvocations = () => invocations.length
		executorAdmissions = invocations
		const toolCallId = `tc_c9_${tag}`
		const command = `head -1 ${sessionSeed}.txt`
		let releaseProducer: () => void = () => {}
		const producerGate = new Promise<void>((resolve) => {
			releaseProducer = resolve
		})
		const model = new GatedScriptedModel([commandStep(toolCallId, command), finishStep()], Promise.resolve())
		const runtime = new AgentRuntime({
			sessionId: actualSessionId as string,
			agentId: "agent-opd01c9c2c11",
			conversationId: `conv-opd01c9c2c11-${tag}`,
			model,
			tools: [tool],
			toolPolicies: { "*": { autoApprove: false } },
			// C11: the C9 callback is wrapped TRANSPARENTLY — the production
			// `handleRequestToolApproval` is still called EXACTLY ONCE and its
			// value (or rejection) is preserved verbatim; only the ACTUAL
			// returned approval result is recorded here.
			requestToolApproval: async (request: unknown) => {
				await producerGate
				try {
					const result = (await internals(controller).interactions.handleRequestToolApproval(request)) as {
						approved?: unknown
						reason?: unknown
						decision?: { kind?: unknown; reason?: unknown; source?: unknown }
					}
					approvalResults.push({
						approved: result?.approved === true,
						...(typeof result?.reason === "string" ? { reason: result.reason } : {}),
						...(typeof result?.decision?.kind === "string" ? { decisionKind: result.decision.kind } : {}),
						...(typeof result?.decision?.reason === "string" ? { decisionReason: result.decision.reason } : {}),
						...(typeof result?.decision?.source === "string" ? { decisionSource: result.decision.source } : {}),
						resolutionCount: approvalResults.length + 1,
					})
					// the ACTUAL consume/resolve boundary: the production
					// resolver has consumed the matching slot and returned this
					// result to the runtime
					boundaryRow("C11_POS_04_APPROVAL_RESOLVED_YES_CONSUMED")
					return result as never
				} catch (error) {
					approvalRejection = error instanceof Error ? error.message : String(error)
					throw error
				}
			},
		})

		// C11: TRANSPARENT observation of the ACTUAL terminal-owner admission
		// verdict. The production coordinator computes ONE verdict and calls
		// `observeTerminalOccurrenceAdmission` exactly once with it; the wrapper
		// records the verdict it was GIVEN and forwards the SAME call (no second
		// authority call, no mutation, no fabricated value).
		const coordinatorInternals = coordinator as unknown as {
			observeTerminalOccurrenceAdmission?: (
				sessionId: string,
				incomingOccurrence: string | undefined,
				authorized: boolean,
				terminalEvent: unknown,
			) => void
		}
		const originalObserveTerminalAdmission = coordinatorInternals.observeTerminalOccurrenceAdmission
		if (typeof originalObserveTerminalAdmission === "function") {
			coordinatorInternals.observeTerminalOccurrenceAdmission = (
				sessionId: string,
				incomingOccurrence: string | undefined,
				authorized: boolean,
				terminalEvent: unknown,
			) => {
				terminalAdmissionVerdicts.push({ incomingOccurrence, authorized })
				// the ACTUAL terminal-owner admission boundary: the production
				// coordinator has just computed this ONE verdict
				boundaryRow("C11_POS_07_TERMINAL_DELIVERED_ADMITTED")
				return originalObserveTerminalAdmission.call(coordinator, sessionId, incomingOccurrence, authorized, terminalEvent)
			}
			restoreTerminalAdmissionObserver = () => {
				coordinatorInternals.observeTerminalOccurrenceAdmission = originalObserveTerminalAdmission
			}
		}

		// (4) THE EMISSION / CALLBACK-BOUNDARY SNAPSHOT. The bind happens inside
		//     the registered listener's synchronous turn, so observing
		//     immediately after the fan-out returns observes the POST-BIND (or,
		//     with registration disabled, POST-EMISSION-AND-ZERO-DELIVERY)
		//     state without polling. Nothing here writes.
		let postEmission: C11Snapshot | undefined
		let deliveredIterationStarts = 0
		let continuationBoundary: C11PlusSnapshot | undefined
		sessionHostDouble.deliver = (event: any) => {
			ORIGINAL_DELIVER(event)
			const payload = event?.payload?.event
			if (event?.type !== "agent_event" || payload?.type !== "iteration_start") return
			if (occurrenceRef.id === "") occurrenceRef.id = String(payload.runId ?? "")
			deliveredIterationStarts += 1
			if (payload.runId !== occurrenceRef.id) return
			if (postEmission === undefined) {
				postEmission = capture()
				boundaryRow("C11_POS_02_BOUND_A_PRE_APPROVAL")
				return
			}
			// C11: the SECOND delivered iteration_start for the SAME run identity is
			// the ACTUAL same-run continuation boundary (no new run, no new owner).
			if (continuationBoundary === undefined && deliveredIterationStarts >= 2) {
				continuationBoundary = boundaryRow("C11_POS_06_SAME_RUN_CONTINUATION")
			}
		}

		runtime.subscribe((event: unknown) => {
			const rt = event as unknown as AgentRuntimeEvent
			for (const legacy of adapter.translate(rt as never)) {
				const type = String(legacy.type)
				// C11: forward ALL the ACTUAL adapter events the source needs for
				// settlement (the C9 start/done-only filter is NOT retained). The
				// registration-disabled control keeps the C9 emission-only shape.
				if (!registrationEnabled && type !== "iteration_start" && type !== "done") continue
				if (type === "done") terminalEvents.push(legacy as unknown as Record<string, unknown>)
				sessionHostDouble.deliver({ type: "agent_event", payload: { sessionId: actualSessionId, event: legacy } })
			}
		})

		const runPromise = runtime.run(`pending ${toolCallId}`)
		await waitFor(
			() => (registrationEnabled ? authority(controller).ownerRunId !== undefined : occurrenceRef.id !== ""),
			"start delivery",
		)
		if (postEmission === undefined) throw new Error("opd01c9c2c11: the emission boundary snapshot was not captured")

		// (5) POSITIVE ONLY: release the deterministic approval barrier and
		//     observe the genuine approval minted by the SAME occurrence A.
		//     The registration-disabled control STOPS at the emission boundary —
		//     the barrier is NEVER released.
		let postMint: C11Snapshot | undefined
		if (registrationEnabled) {
			releaseProducer()
			await waitFor(() => pendingApprovalOwner(controller) !== undefined, "genuine approval mint", 600).catch(
				() => undefined,
			)
			mintedRef.id = pendingApprovalOwner(controller)?.approvalRequestId
			await boundedDrain()
			postMint = capture()
			boundaryRow("C11_POS_03_LIVE_APPROVAL_MINTED")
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

		// ================================================================
		// C11 P+ EXTENSION: matched YES -> ACTUAL resolved approval -> ONE
		// genuine executor admission -> same-run continuation -> authentic
		// terminal emission/delivery/admission -> effective committed settlement.
		// (The C9 route stopped here; nothing below existed in C9.)
		// ================================================================
		let resolvedApproval: C11ResolvedApproval | undefined
		let postDecision: C11PlusSnapshot | undefined
		let postExecutor: C11PlusSnapshot | undefined
		let postTerminal: C11PlusSnapshot | undefined
		let postSettlement: C11PlusSnapshot | undefined
		let runStatus: string | undefined
		let hostDispatchBefore: { start: number; send: number } | undefined
		let hostDispatchAfter: { start: number; send: number } | undefined
		let boundaryContinuation = false
		if (registrationEnabled) {
			const task = internals(controller).task
			if (!task?.taskState) throw new Error("opd01c9c2c11: the activated controller has no task state")
			// The ACTUAL UI-equivalent decision input: the persisted webview
			// response type the real emitter writes before its bound delivery.
			task.taskState.askResponse = "yesButtonClicked"
			hostDispatchBefore = {
				start: sessionHostDouble.start.mock.calls.length,
				send: sessionHostDouble.send.mock.calls.length,
			}
			// The ACTUAL public decision entry — the SAME Controller.askResponse
			// an operator YES takes. Exact approval identity is passed.
			await controller.askResponse(undefined, undefined, undefined, mintedRef.id)
			await waitFor(
				() => approvalResults.length > 0 || approvalRejection !== undefined,
				"the ACTUAL resolved approval result",
			)
			await boundedDrain()
			hostDispatchAfter = {
				start: sessionHostDouble.start.mock.calls.length,
				send: sessionHostDouble.send.mock.calls.length,
			}
			resolvedApproval = approvalResults[0]
			await waitFor(() => invocations.length > 0, "the genuine executor admission")
			await boundedDrain()

			// The runtime continues NORMALLY and finishes (ordinary completion).
			const runOutcome = await Promise.race([
				runPromise.then(
					(result) => ({ kind: "settled" as const, result: result as unknown }),
					(error) => ({ kind: "rejected" as const, error }),
				),
				sleep(15000).then(() => ({ kind: "timeout" as const })),
			])
			runStatus =
				runOutcome.kind === "settled"
					? String((runOutcome.result as { status?: unknown })?.status ?? "settled")
					: runOutcome.kind === "rejected"
						? `rejected:${runOutcome.error instanceof Error ? runOutcome.error.message : String(runOutcome.error)}`
						: "timeout"

			await waitFor(() => terminalEvents.length > 0, "the ACTUAL terminal legacy event", 800).catch(() => undefined)
			await waitFor(() => terminalAdmissionVerdicts.length > 0, "the terminal admission verdict", 800).catch(
				() => undefined,
			)
			await waitFor(() => settlementWrites(writes).length > 0, "the EFFECTIVE committed settlement", 800).catch(
				() => undefined,
			)
			await boundedDrain()
			boundaryContinuation = boundaryRows.some((row) => row.id === "C11_POS_06_SAME_RUN_CONTINUATION")
		}

		// the trace's own cleanup abort — NEVER a terminal stimulus. It runs ONLY
		// after the P+ chain above completed (or immediately in the NC control,
		// which stops at the emission boundary).
		sessionHostDouble.deliver = ORIGINAL_DELIVER
		if (!registrationEnabled || postSettlement !== undefined) {
			runtime.abort("opd01c9c2c11 qualification trace complete")
			await boundedDrain()
		}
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
			// ---- C11 P+ extension ----
			resolvedApproval,
			approvalRejection,
			boundaryRows: orderedRoster(boundaryRows),
			raw: {
				runId: occurrenceRef.id,
				activeSessionId: actualSessionId,
				approvalRequestId: mintedRef.id,
				initialSessionDispatch: hostDispatchBefore,
				postDecisionSessionDispatch: hostDispatchAfter,
				runStatus,
				terminalEvents,
				settlementWrites: settlementWrites(writes),
				committedWrites: [...writes],
				executorAdmissions: [...executorAdmissions],
				terminalAdmissionVerdicts: [...terminalAdmissionVerdicts],
				approvalResults: [...approvalResults],
				approvalRejection,
				boundaryIdsCaptured: boundaryRows.map((row) => row.id),
				continuationBoundaryCaptured: boundaryContinuation,
				postSettlementCaptured: settlementWrites(writes).length > 0,
			},
			terminalAdmissionVerdicts: [...terminalAdmissionVerdicts],
			terminalEvents: [...terminalEvents],
			writes: [...writes],
			executorAdmissions: [...executorAdmissions],
			runStatus,
		}
	} finally {
		coordinator.handleSessionEvent = originalHandler
		restoreTerminalAdmissionObserver?.()
		dispose()
		sessionHostDouble.deliver = ORIGINAL_DELIVER
		sessionHostDouble.state.noOpSubscribe = false
	}
}

let isolatedHomeDir: string

beforeAll(async () => {
	isolatedHomeDir = mkdtempSync(join(tmpdir(), "opd01c9c2c11-"))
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

describe("ACT-CLINEMM-OPD-01-C9-C2-C11 P+ — matched YES to effective terminal settlement over the REAL seam", () => {
	it("P+: one matched YES resolves the live approval, admits ONE executor, continues the SAME run and settles ONCE", async () => {
		const r = await runC11Trace(true)

		console.log("OPD01C9C2C11_OBSERVED_ROWS_BEGIN")
		for (const row of r.boundaryRows) console.log(plusRow(row.id, row.snapshot))
		console.log("OPD01C9C2C11_OBSERVED_ROWS_END")
		console.log("OPD01C9C2C11_RAW_OBSERVATIONS|" + JSON.stringify(r.raw))

		// --- the C9 inherited boundaries remain genuine -----------------------
		expect(r.postEmission.ownerBound).toBe(true)
		expect(r.postEmission.ownerOcc).toBe(RUN_OCC)
		expect(r.postEmission.approvalSlot).toBe(0)
		expect(r.approvalBoundaryStatus).toBe("REACHED")
		expect(typeof r.approvalRequestId).toBe("string")
		expect(r.postMint?.approvalSlot).toBe(APV_OCC)

		// --- the ACTUAL resolved approval returned to the runtime -------------
		expect(r.approvalRejection).toBeUndefined()
		expect(r.resolvedApproval).toBeDefined()
		expect(r.resolvedApproval?.approved).toBe(true)
		expect(r.resolvedApproval?.resolutionCount).toBe(1)
		expect(r.raw.approvalResults).toHaveLength(1)

		// --- ONE genuine executor admission, correlated to the real runtime ---
		expect(r.executorInvocations).toBe(1)
		expect(r.executorAdmissions).toHaveLength(1)
		expect(r.executorAdmissions[0].sessionId).toBe(r.activeSessionId)
		expect(r.executorAdmissions[0].runId).toBe(r.runId)

		// --- same-run continuation (a SECOND iteration of the SAME run) -------
		expect(r.boundaryRows.some((row) => row.id === "C11_POS_06_SAME_RUN_CONTINUATION")).toBe(true)

		// --- authentic terminal delivery + admission -------------------------
		expect(r.terminalEvents).toHaveLength(1)
		expect(r.terminalAdmissionVerdicts).toHaveLength(1)
		expect(r.terminalAdmissionVerdicts[0].authorized).toBe(true)
		expect(r.terminalAdmissionVerdicts[0].incomingOccurrence).toBe(r.runId)

		// --- exactly ONE effective committed settlement ----------------------
		expect(settlementWrites(r.writes)).toHaveLength(1)
		expect(r.runStatus).toBe("completed")
	})
})

