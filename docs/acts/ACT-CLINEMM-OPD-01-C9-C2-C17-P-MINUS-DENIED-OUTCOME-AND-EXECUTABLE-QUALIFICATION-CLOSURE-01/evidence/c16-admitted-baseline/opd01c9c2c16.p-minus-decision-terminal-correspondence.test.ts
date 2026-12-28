/**
 * ACT-CLINEMM-OPD-01-C9-C2-C16-P-MINUS-DENIAL-AND-TERMINAL-EXECUTABLE-CORRESPONDENCE-01
 * — bounded P− (matched user NO decision -> denial -> same-run continuation ->
 * authentic terminal admission -> effective committed settlement) read-only witness.
 *
 * PRODUCTION_DELTA=NONE. Qualification-only versioned successor of the FROZEN
 * C11 witness (`opd01c9c2c11.p-plus-decision-terminal-correspondence.test.ts`),
 * which is preserved byte-exact and is NOT edited here. It REUSES the identical
 * route: the real `Controller.initTask` activation, the real subscription, the
 * real `AgentRuntime` + real `RuntimeEventAdapter`, the real production
 * `SdkSessionEventCoordinator.handleSessionEvent` callback, the real
 * `SdkInteractionCoordinator.handleRequestToolApproval` mint, the real
 * `SdkController.askResponse` decision entry and the real `TurnStateTracker`
 * committed-write subscriber.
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
 * posture, unchanged from the C11 witness) PLUS ROLE-ATTRIBUTED FAN-OUT COUNTING.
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
		noOpSubscribe: false,
		subscribeCount: 0,
		unsubscribeCount: 0,
		emitted: [] as Array<{ type: string; sessionId: string; runId: string; eventType: string; fanout: number }>,
		invocations: [] as Array<{ sessionId: string; runId: string; eventType: string; listenerId: number; slot: number }>,
		activeSlot: null as number | null,
		authorityInvocationSlots: [] as number[],
		listenerSources: [] as Array<{ index: number; listenerId: number; source: string }>,
		fanoutDepth: 0,
		listenerDeliveries: 0,
	}
	const roleOf = (listener: (event: any) => void): "authority" | "other" => {
		const id = listenerIds.get(listener)
		if (id === undefined) return "other"
		return state.authorityInvocationSlots.some((slot) => state.invocations[slot]?.listenerId === id) ? "authority" : "other"
	}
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
			state.emitted.push({ type, sessionId, runId, eventType, fanout: listeners.size })
			state.fanoutDepth += 1
			try {
				for (const listener of [...listeners]) {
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
			const id = input?.config?.sessionId?.trim() || "opd01c9c2c16-session"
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
function authority(controller: Controller): AuthorityRow {
	const c = internals(controller).sessionEvents
	return {
		ownerRunId: c.acceptedOwnerRunId,
		pendingStart: c.acceptedOwnerPendingStart === true,
		generation: c.acceptedOwnerGeneration ?? 0,
		displacedRunId: c.displacedOwnerRunId,
	}
}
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
	throw new Error(`opd01c9c2c16: timed out waiting for ${what}`)
}
async function boundedDrain(): Promise<void> {
	for (let i = 0; i < 64; i++) await Promise.resolve()
	for (let i = 0; i < 24; i++) await sleep(2)
	for (let i = 0; i < 64; i++) await Promise.resolve()
}

function emittedStartFor(runId: string): number {
	return sessionHostDouble.state.emitted.filter(
		(entry) => entry.runId === runId && entry.type === "agent_event" && entry.eventType === "iteration_start",
	).length
}
function fanoutInvocationsFor(runId: string): number {
	return sessionHostDouble.state.invocations.filter((entry) => entry.runId === runId && entry.eventType === "iteration_start")
		.length
}
function authorityDeliveriesFor(runId: string): number {
	return sessionHostDouble.state.invocations.filter(
		(entry) =>
			entry.runId === runId && entry.eventType === "iteration_start" && sessionHostDouble.isAuthoritySlot(entry.slot),
	).length
}
function registeredListeners(): number {
	return sessionHostDouble.listeners.size
}
function authorityListeners(): number {
	const ids = new Set<number>()
	for (const entry of sessionHostDouble.state.invocations) {
		if (sessionHostDouble.isAuthoritySlot(entry.slot)) ids.add(entry.listenerId)
	}
	return ids.size
}


class GatedScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(
		private readonly steps: Array<() => AgentModelEvent[]>,
		private readonly gate: Promise<void>,
		private readonly onRequest?: (index: number, request: AgentModelRequest) => void,
	) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		const index = this.requests.length
		this.requests.push(request)
		this.onRequest?.(index, request)
		await this.gate
		const step = this.steps.shift()
		const events = step ? step() : []
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

interface ExecutorAdmission {
	input: unknown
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

function finishStep(): () => AgentModelEvent[] {
	return () =>
		[
			{ type: "text-delta", text: "done" },
			{ type: "finish", reason: "stop" },
		] as unknown as AgentModelEvent[]
}

interface CommittedWrite {
	norm: number
	rawSeq: number
	writer: string
	phase: string
	pauseCause?: string
	pauseSourceOccurrence?: string
}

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
		throw new Error("opd01c9c2c16: the production turn-state tracker has no subscriber seam")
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
		onCommit?.(write)
	})
	return { log, dispose }
}

const APPROVAL_WRITER_PATTERN = /approval/i

const RUN_OCC = 11
const APV_OCC = 1001
const UNEXPECTED_IDENTITY = 999

type RowStatus = "SNAPSHOT" | "NOT_REACHED" | "REACHED"

interface C16Snapshot {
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
	approved: "none" | "yes" | "no"
	resolutions: number
	deniedOutcome: "none" | "present"
	deniedTool: "none" | "run_commands"
	admit: string
	settlements: number
	settledWriters: string
	iterationsStarted: number
	dispatchStart: number
	dispatchSend: number
}


interface CaptureContext {
	controller: Controller
	writes: CommittedWrite[]
	occurrenceId: () => string
	mintedApprovalId: () => string | undefined
	executorInvocations: () => number
	resolutions: () => Array<{ approved: boolean }>
	deniedOutcomes: () => Array<{ toolName: string; toolCallId: string }>
	terminalAdmissionVerdicts: () => Array<{ incomingOccurrence: string | undefined; authorized: boolean }>
	status?: RowStatus
}

function captureSnapshot(ctx: CaptureContext): C16Snapshot {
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
	const res = ctx.resolutions()
	const approved: "none" | "yes" | "no" = res.length === 0 ? "none" : res.some((r) => r.approved === true) ? "yes" : "no"
	const denied = ctx.deniedOutcomes()
	const verdicts = ctx.terminalAdmissionVerdicts()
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
		approved,
		resolutions: res.length,
		deniedOutcome: denied.length === 0 ? "none" : "present",
		deniedTool: denied.length === 0 ? "none" : denied.some((d) => d.toolName === "run_commands") ? "run_commands" : "none",
		admit: verdicts.length === 0 ? "none" : verdicts.some((v) => v.authorized) ? "admitted" : "rejected",
		settlements: settlementWrites(ctx.writes).length,
		settledWriters: settlementWrites(ctx.writes)
			.map((w) => w.writer)
			.join(","),
		iterationsStarted: occurrenceKnown ? emittedStartFor(occurrence) : 0,
		dispatchStart: sessionHostDouble.start.mock.calls.length,
		dispatchSend: sessionHostDouble.send.mock.calls.length,
	}
}

const C16_SNAPSHOT_FIELDS = [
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
	"approved",
	"resolutions",
	"deniedOutcome",
	"deniedTool",
	"admit",
	"settlements",
	"settledWriters",
	"iterationsStarted",
	"dispatchStart",
	"dispatchSend",
] as const

function snapshotRow(id: string, s: C16Snapshot): string {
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
		approved: s.approved,
		resolutions: String(s.resolutions),
		deniedOutcome: s.deniedOutcome,
		deniedTool: s.deniedTool,
		admit: s.admit,
		settlements: String(s.settlements),
		settledWriters: s.settledWriters,
		iterationsStarted: String(s.iterationsStarted),
		dispatchStart: String(s.dispatchStart),
		dispatchSend: String(s.dispatchSend),
	}
	return `opd01c9c2c16:${id}|${C16_SNAPSHOT_FIELDS.map((f) => `${f}=${values[f]}`).join("|")}`
}

const TERMINAL_PHASES: ReadonlySet<string> = new Set(["completed", "awaiting_followup", "resumable", "error"])

function settlementWrites(writes: CommittedWrite[]): CommittedWrite[] {
	return writes.filter((w) => TERMINAL_PHASES.has(w.phase))
}

const C16_ROSTER_ORDER = [
	"C16_NEG_00_PRE_ACTIVATION",
	"C16_NEG_01_ACTIVATED",
	"C16_NEG_02_BOUND_A_PRE_APPROVAL",
	"C16_NEG_03_LIVE_APPROVAL_MINTED",
	"C16_NEG_04_NO_RESOLVED_CONSUMED",
	"C16_NEG_05_DENIED_OUTCOME",
	"C16_NEG_06_SAME_RUN_CONTINUATION",
	"C16_NEG_07_TERMINAL_ADMITTED",
	"C16_NEG_08_SETTLED",
] as const

function orderedRoster(rows: Array<{ id: string; snapshot: C16Snapshot }>): Array<{ id: string; snapshot: C16Snapshot }> {
	return C16_ROSTER_ORDER.flatMap((id) => rows.filter((row) => row.id === id))
}


// =====================================================================
// THE BOUNDED C16 P− TRACE OVER THE REAL PRODUCTION ROUTE
// =====================================================================

interface C16ResolvedApproval {
	approved: boolean
	reason?: string
	decisionKind?: string
	decisionReason?: string
	decisionSource?: string
	resolutionCount: number
}

interface C16DeniedOutcome {
	toolCallId: string
	toolName: string
	isError: boolean
	outputError?: string
}

interface C16Trace {
	runId: string
	activeSessionId: string
	approvalRequestId: string | undefined
	preActivation: C16Snapshot
	activated: C16Snapshot
	postEmission: C16Snapshot
	postMint: C16Snapshot | undefined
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
	resolvedApproval: C16ResolvedApproval | undefined
	approvalRejection: string | undefined
	deniedOutcomes: C16DeniedOutcome[]
	boundaryRows: Array<{ id: string; snapshot: C16Snapshot }>
	raw: Record<string, unknown>
	terminalAdmissionVerdicts: Array<{ incomingOccurrence: string | undefined; authorized: boolean }>
	terminalEvents: Array<Record<string, unknown>>
	writes: CommittedWrite[]
	executorAdmissions: ExecutorAdmission[]
	runStatus: string | undefined
	modelRequestCount: number
}

const ORIGINAL_DELIVER = sessionHostDouble.deliver

async function runC16Trace(): Promise<C16Trace> {
	const tag = "pminus"
	const sessionSeed = `task-opd01c9c2c16-${tag}`
	sessionHostDouble.state.noOpSubscribe = false
	const controller = new Controller(makeStubContext())
	let onCommittedWrite: ((write: CommittedWrite) => void) | undefined
	const { log: writes, dispose } = observeCommittedWrites(controller, (write) => {
		onCommittedWrite?.(write)
	})
	const coordinator = internals(controller).sessionEvents
	const originalHandler = coordinator.handleSessionEvent
	let coordinatorAuthorityEntries = 0
	let coordinatorEntriesOutsideFanout = 0
	coordinator.handleSessionEvent = (event: unknown) => {
		if (sessionHostDouble.state.fanoutDepth > 0) {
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
	let restoreTerminalAdmissionObserver: (() => void) | undefined
	try {
		const occurrenceRef = { id: "" }
		const mintedRef: { id: string | undefined } = { id: undefined }
		let executorInvocations: () => number = () => 0
		const approvalResults: C16ResolvedApproval[] = []
		let approvalRejection: string | undefined
		const terminalAdmissionVerdicts: Array<{ incomingOccurrence: string | undefined; authorized: boolean }> = []
		const terminalEvents: Array<Record<string, unknown>> = []
		const deniedOutcomes: C16DeniedOutcome[] = []
		let executorAdmissions: ExecutorAdmission[] = []
		const boundaryRows: Array<{ id: string; snapshot: C16Snapshot }> = []
		const capture = (status?: RowStatus): C16Snapshot =>
			captureSnapshot({
				controller,
				writes,
				occurrenceId: () => occurrenceRef.id,
				mintedApprovalId: () => mintedRef.id,
				executorInvocations,
				resolutions: () => approvalResults,
				deniedOutcomes: () => deniedOutcomes,
				terminalAdmissionVerdicts: () => terminalAdmissionVerdicts,
				status,
			})
		const boundaryRow = (id: string, status?: RowStatus): C16Snapshot => {
			const snapshot = capture(status)
			boundaryRows.push({ id, snapshot })
			return snapshot
		}
		onCommittedWrite = (write) => {
			if (!TERMINAL_PHASES.has(write.phase)) return
			if (boundaryRows.some((row) => row.id === "C16_NEG_08_SETTLED")) return
			boundaryRow("C16_NEG_08_SETTLED")
		}

		boundaryRow("C16_NEG_00_PRE_ACTIVATION")

		const taskId = (await controller.initTask(`task C16 ${tag} matched NO`)) as string
		expect(typeof taskId).toBe("string")
		const actualSessionId = activeSessionId(controller)
		expect(typeof actualSessionId).toBe("string")

		boundaryRow("C16_NEG_01_ACTIVATED")


		const Adapter = await loadRuntimeEventAdapter()
		const adapter = new Adapter()
		const { tool, invocations } = commandTool()
		executorInvocations = () => invocations.length
		executorAdmissions = invocations
		const toolCallId = `tc_c16_${tag}`
		const command = `head -1 ${sessionSeed}.txt`
		let releaseProducer: () => void = () => {}
		const producerGate = new Promise<void>((resolve) => {
			releaseProducer = resolve
		})
		let modelRequestCount = 0
		const captureDeniedOutcome = (request: AgentModelRequest): void => {
			const messages = request.messages as unknown as Array<Record<string, unknown>>
			for (const msg of messages) {
				const parts = (msg.parts ?? []) as Array<Record<string, unknown>>
				for (const part of parts) {
					if (part.type !== "tool-result") continue
					if (part.toolCallId !== toolCallId) continue
					if (part.toolName !== "run_commands") continue
					const out = part.output as { error?: unknown } | undefined
					deniedOutcomes.push({
						toolCallId: String(part.toolCallId),
						toolName: String(part.toolName),
						isError: part.isError === true,
						...(typeof out?.error === "string" ? { outputError: out.error } : {}),
					})
				}
			}
			if (deniedOutcomes.length > 0 && !boundaryRows.some((r) => r.id === "C16_NEG_05_DENIED_OUTCOME")) {
				boundaryRow("C16_NEG_05_DENIED_OUTCOME")
			}
		}
		const model = new GatedScriptedModel(
			[commandStep(toolCallId, command), finishStep()],
			Promise.resolve(),
			(index, request) => {
				modelRequestCount = Math.max(modelRequestCount, index + 1)
				if (index >= 1) captureDeniedOutcome(request)
			},
		)
		const runtime = new AgentRuntime({
			sessionId: actualSessionId as string,
			agentId: "agent-opd01c9c2c16",
			conversationId: `conv-opd01c9c2c16-${tag}`,
			model,
			tools: [tool],
			toolPolicies: { "*": { autoApprove: false } },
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
					boundaryRow("C16_NEG_04_NO_RESOLVED_CONSUMED")
					return result as never
				} catch (error) {
					approvalRejection = error instanceof Error ? error.message : String(error)
					throw error
				}
			},
		})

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
				boundaryRow("C16_NEG_07_TERMINAL_ADMITTED")
				return originalObserveTerminalAdmission.call(coordinator, sessionId, incomingOccurrence, authorized, terminalEvent)
			}
			restoreTerminalAdmissionObserver = () => {
				coordinatorInternals.observeTerminalOccurrenceAdmission = originalObserveTerminalAdmission
			}
		}

		let postEmission: C16Snapshot | undefined
		let deliveredIterationStarts = 0
		let continuationBoundary: C16Snapshot | undefined
		sessionHostDouble.deliver = (event: any) => {
			ORIGINAL_DELIVER(event)
			const payload = event?.payload?.event
			if (event?.type !== "agent_event" || payload?.type !== "iteration_start") return
			if (occurrenceRef.id === "") occurrenceRef.id = String(payload.runId ?? "")
			deliveredIterationStarts += 1
			if (payload.runId !== occurrenceRef.id) return
			if (postEmission === undefined) {
				postEmission = capture()
				boundaryRow("C16_NEG_02_BOUND_A_PRE_APPROVAL")
				return
			}
			if (continuationBoundary === undefined && deliveredIterationStarts >= 2) {
				continuationBoundary = boundaryRow("C16_NEG_06_SAME_RUN_CONTINUATION")
			}
		}

		runtime.subscribe((event: unknown) => {
			const rt = event as unknown as AgentRuntimeEvent
			for (const legacy of adapter.translate(rt as never)) {
				const type = String(legacy.type)
				if (type === "done") terminalEvents.push(legacy as unknown as Record<string, unknown>)
				sessionHostDouble.deliver({ type: "agent_event", payload: { sessionId: actualSessionId, event: legacy } })
			}
		})

		const runPromise = runtime.run(`pending ${toolCallId}`)
		await waitFor(() => authority(controller).ownerRunId !== undefined, "start delivery")
		if (postEmission === undefined) throw new Error("opd01c9c2c16: the emission boundary snapshot was not captured")

		let postMint: C16Snapshot | undefined
		releaseProducer()
		await waitFor(() => pendingApprovalOwner(controller) !== undefined, "genuine approval mint", 600).catch(() => undefined)
		mintedRef.id = pendingApprovalOwner(controller)?.approvalRequestId
		await boundedDrain()
		postMint = capture()
		boundaryRow("C16_NEG_03_LIVE_APPROVAL_MINTED")

		const approvalBoundaryStatus: RowStatus =
			pendingApprovalOwner(controller) === undefined &&
			writes.filter((w) => APPROVAL_WRITER_PATTERN.test(w.writer)).length === 0
				? "NOT_REACHED"
				: "REACHED"

		let resolvedApproval: C16ResolvedApproval | undefined
		let runStatus: string | undefined
		let hostDispatchBefore: { start: number; send: number } | undefined
		let hostDispatchAfter: { start: number; send: number } | undefined
		let boundaryContinuation = false

		const task = internals(controller).task
		if (!task?.taskState) throw new Error("opd01c9c2c16: the activated controller has no task state")
		task.taskState.askResponse = "noButtonClicked"
		hostDispatchBefore = {
			start: sessionHostDouble.start.mock.calls.length,
			send: sessionHostDouble.send.mock.calls.length,
		}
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
		await waitFor(() => terminalAdmissionVerdicts.length > 0, "the terminal admission verdict", 800).catch(() => undefined)
		await waitFor(() => settlementWrites(writes).length > 0, "the EFFECTIVE committed settlement", 800).catch(
			() => undefined,
		)
		await boundedDrain()
		boundaryContinuation = boundaryRows.some((row) => row.id === "C16_NEG_06_SAME_RUN_CONTINUATION")

		sessionHostDouble.deliver = ORIGINAL_DELIVER
		runtime.abort("opd01c9c2c16 qualification trace complete")
		await boundedDrain()
		void runPromise.catch(() => undefined)

		return {
			runId: occurrenceRef.id,
			activeSessionId: actualSessionId as string,
			approvalRequestId: mintedRef.id,
			preActivation: boundaryRows.find((r) => r.id === "C16_NEG_00_PRE_ACTIVATION")!.snapshot,
			activated: boundaryRows.find((r) => r.id === "C16_NEG_01_ACTIVATED")!.snapshot,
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
			resolvedApproval,
			approvalRejection,
			deniedOutcomes: [...deniedOutcomes],
			boundaryRows: orderedRoster(boundaryRows),
			raw: {
				runId: occurrenceRef.id,
				activeSessionId: actualSessionId,
				approvalRequestId: mintedRef.id,
				toolCallId,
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
				deniedOutcomes: [...deniedOutcomes],
				modelRequestCount,
				boundaryIdsCaptured: boundaryRows.map((row) => row.id),
				continuationBoundaryCaptured: boundaryContinuation,
				postSettlementCaptured: settlementWrites(writes).length > 0,
			},
			terminalAdmissionVerdicts: [...terminalAdmissionVerdicts],
			terminalEvents: [...terminalEvents],
			writes: [...writes],
			executorAdmissions: [...executorAdmissions],
			runStatus,
			modelRequestCount,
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

afterAll(async () => {
	await StateManager.get().flushPendingState()
	await StateManager.get().reInitialize()
	rmSync(isolatedHomeDir, { recursive: true, force: true })
})

beforeAll(async () => {
	isolatedHomeDir = mkdtempSync(join(tmpdir(), "opd01c9c2c16-"))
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
	sessionHostDouble.start.mockReset()
	sessionHostDouble.start.mockImplementation(async (input: { config?: { sessionId?: string } }) => {
		const id = input?.config?.sessionId?.trim() || "opd01c9c2c16-session"
		if (!sessionHostDouble.records.has(id)) sessionHostDouble.records.set(id, sessionHostDouble.makeRecord(id))
		return { sessionId: id }
	})
	sessionHostDouble.send.mockReset()
	sessionHostDouble.send.mockImplementation(async () => {})
	_resetSdkAbortCauseRetention()
	setSdkAbortCauseRecordProvider(() => [])
})

describe("ACT-CLINEMM-OPD-01-C9-C2-C16 P− — matched NO to effective terminal settlement over the REAL seam", () => {
	it("P−: one matched NO resolves the live approval, executes ZERO tools, continues the SAME run and settles ONCE", async () => {
		const r = await runC16Trace()

		console.log("OPD01C9C2C16_OBSERVED_ROWS_BEGIN")
		for (const row of r.boundaryRows) console.log(snapshotRow(row.id, row.snapshot))
		console.log("OPD01C9C2C16_OBSERVED_ROWS_END")
		console.log("OPD01C9C2C16_RAW_OBSERVATIONS|" + JSON.stringify(r.raw))

		expect(r.postEmission.ownerBound).toBe(true)
		expect(r.postEmission.ownerOcc).toBe(RUN_OCC)
		expect(r.postEmission.approvalSlot).toBe(0)
		expect(r.approvalBoundaryStatus).toBe("REACHED")
		expect(typeof r.approvalRequestId).toBe("string")
		expect(r.postMint?.approvalSlot).toBe(APV_OCC)

		expect(r.approvalRejection).toBeUndefined()
		expect(r.resolvedApproval).toBeDefined()
		expect(r.resolvedApproval?.approved).toBe(false)
		expect(r.resolvedApproval?.resolutionCount).toBe(1)
		expect(r.raw.approvalResults).toHaveLength(1)

		expect(r.deniedOutcomes.length).toBeGreaterThanOrEqual(1)
		expect(r.executorInvocations).toBe(0)
		expect(r.executorAdmissions).toHaveLength(0)

		expect(r.boundaryRows.some((row) => row.id === "C16_NEG_06_SAME_RUN_CONTINUATION")).toBe(true)

		expect(r.terminalEvents).toHaveLength(1)
		expect(r.terminalAdmissionVerdicts).toHaveLength(1)
		expect(r.terminalAdmissionVerdicts[0].authorized).toBe(true)
		expect(r.terminalAdmissionVerdicts[0].incomingOccurrence).toBe(r.runId)

		expect(settlementWrites(r.writes)).toHaveLength(1)
		expect(r.runStatus).toBe("completed")
	})
})
