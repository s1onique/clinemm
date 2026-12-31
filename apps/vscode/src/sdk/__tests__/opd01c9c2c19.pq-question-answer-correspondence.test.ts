/**
 * ACT-CLINEMM-OPD-01-C9-C2-C19-PQ-IMPLEMENTATION-FIRST-AND-FORMAL-EXECUTABLE-CLOSURE-01
 * — bounded Pq (pending question -> ordinary nonempty TEXT answer -> same-owner
 * continuation -> authentic terminal) read-only witness.
 *
 * PRODUCTION_DELTA=NONE. Qualification-only versioned successor of the FROZEN
 * C16 witness (`opd01c9c2c16.p-minus-decision-terminal-correspondence.test.ts`),
 * preserved byte-exact and NOT edited here. It REUSES the identical route: the
 * real `Controller.initTask` activation, the real subscription, the real
 * `AgentRuntime` + real `RuntimeEventAdapter`, the real production
 * `SdkSessionEventCoordinator.handleSessionEvent` callback, the real
 * `SdkInteractionCoordinator.handleAskQuestion` question publication and
 * `resolvePendingAskQuestion` consumption, the real `SdkController.askResponse`
 * ordinary text entry and the real `TurnStateTracker` committed-write subscriber.
 *
 * The question tool is the REAL COMPILED `createDefaultTools` factory output
 * (`@cline/core` resolves to the compiled `dist/index.js` under the C19 route
 * config), with the executor bound to the SAME host executor production wires
 * (`SdkController.ts:3561` — `askQuestion: (question, options, context) =>
 * this.interactions.handleAskQuestion(question, options, context)`).
 */
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve as resolveNodePath } from "node:path"
import { AgentRuntime } from "@cline/agents"
import { _resetSdkAbortCauseRetention, createDefaultTools, setSdkAbortCauseRecordProvider } from "@cline/core"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentRuntimeEvent } from "@cline/shared"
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
 * posture, unchanged from the C11/C16 witness) PLUS ROLE-ATTRIBUTED FAN-OUT
 * COUNTING.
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
			const id = input?.config?.sessionId?.trim() || "opd01c9c2c19-session"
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
	messages: {
		appendAndEmit: (messages: Array<Record<string, unknown>>, state?: unknown) => void
	}
	sessionEvents: {
		handleSessionEvent: (event: unknown) => Promise<void>
		acceptedOwnerRunId?: string
		acceptedOwnerPendingStart?: boolean
		acceptedOwnerGeneration?: number
		displacedOwnerRunId?: string
	}
	turnStateTracker: {
		get: () => { phase: string; seq: number; anchorTs?: number; pauseReason?: { cause?: string; sourceOccurrence?: string } }
		currentPhase: string
		currentWriterId: string | undefined
	}
	interactions: {
		pendingAskResolve?: unknown
		pendingToolApprovalMessage?: {
			toolCallId: string
			messageTs: number
			toolName: string
			approvalRequestId?: string
		}
		pendingToolApprovalResolve?: unknown
		handleAskQuestion: (question: string, options: string[], context: unknown) => Promise<string>
		handleRequestToolApproval: (request: unknown) => Promise<unknown>
	}
}

function internals(controller: Controller): ControllerInternals {
	return controller as unknown as ControllerInternals
}
function activeSessionId(controller: any): string | undefined {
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
/** The live question slot: the REAL installed resolver reference, never a copy. */
function questionSlotOccupied(controller: Controller): boolean {
	return internals(controller).interactions.pendingAskResolve !== undefined
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
async function waitFor(predicate: () => boolean, what: string, attempts = 800): Promise<void> {
	for (let i = 0; i < attempts; i++) {
		if (predicate()) return
		await sleep(5)
	}
	throw new Error(`opd01c9c2c19: timed out waiting for ${what}`)
}

class C19RequiredWaitTimeout extends Error {
	constructor(readonly what: string) {
		super(`opd01c9c2c19: REQUIRED WAIT TIMED OUT — ${what}`)
		this.name = "C19RequiredWaitTimeout"
	}
}
async function requiredWait(predicate: () => boolean, what: string, attempts = 800): Promise<void> {
	for (let i = 0; i < attempts; i++) {
		if (predicate()) return
		await sleep(5)
	}
	throw new C19RequiredWaitTimeout(what)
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
		throw new Error("opd01c9c2c19: the production turn-state tracker has no subscriber seam")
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

const TERMINAL_PHASES: ReadonlySet<string> = new Set(["completed", "awaiting_followup", "resumable", "error"])

/**
 * SOURCE-MAPPED effective terminal-authority publication (unchanged C16/C17
 * classifier, reused verbatim).
 */
const EFFECTIVE_TERMINAL_BRANCHES: ReadonlyMap<string, { phase: string; branch: string }> = new Map([
	["session-event-turn-complete-completed", { phase: "completed", branch: "completed" }],
	["session-event-turn-complete-awaiting-followup", { phase: "awaiting_followup", branch: "awaiting-followup" }],
	[
		"session-event-turn-complete-resumable-straggler-preserve",
		{ phase: "awaiting_followup", branch: "ordinary-awaiting-followup" },
	],
	["session-event-turn-complete-interrupted-resumable", { phase: "resumable", branch: "interrupted-resumable" }],
	["session-event-turn-complete-containment-failed-resumable", { phase: "resumable", branch: "containment-failed-resumable" }],
	["session-event-turn-complete-error", { phase: "error", branch: "error" }],
])

interface C19EffectiveSettlement {
	norm: number
	rawSeq: number
	writer: string
	phase: string
	branch: string
	occurrenceClass: number
	pauseReasonAbsent: boolean
}

function effectiveSettlements(
	writes: CommittedWrite[],
	occurrence: string,
	admittedOccurrence: string | undefined,
): C19EffectiveSettlement[] {
	const out: C19EffectiveSettlement[] = []
	for (const w of writes) {
		const mapped = EFFECTIVE_TERMINAL_BRANCHES.get(w.writer)
		if (mapped === undefined) continue
		if (w.phase !== mapped.phase) continue
		if (admittedOccurrence === undefined || occurrence === "" || admittedOccurrence !== occurrence) continue
		out.push({
			norm: w.norm,
			rawSeq: w.rawSeq,
			writer: w.writer,
			phase: w.phase,
			branch: mapped.branch,
			occurrenceClass: RUN_OCC,
			pauseReasonAbsent: w.pauseCause === undefined && w.pauseSourceOccurrence === undefined,
		})
	}
	return out
}

function settledBranchOf(effective: C19EffectiveSettlement[]): string {
	if (effective.length === 0) return "none"
	const branches = [...new Set(effective.map((e) => e.branch))]
	return branches.length === 1 ? branches[0] : "mixed"
}

function settledOccOf(effective: C19EffectiveSettlement[]): number {
	if (effective.length === 0) return 0
	if (effective.length > 1) return UNEXPECTED_IDENTITY
	return effective[0].occurrenceClass
}

/**
 * ACT-CLINEMM-OPD-01-C9-C2-C19 — the frozen per-boundary projection. Every
 * field is a REAL observed quantity of the production seam; nothing is
 * backfilled from a later boundary and nothing is derived from the stimulus.
 */
interface C19Snapshot {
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
	anchorTsPresent: boolean
	/** live question resolver occupancy (1 = installed, 0 = clear) */
	askSlot: number
	/** genuine ask/followup question messages published through appendAndEmit */
	askPublished: number
	/** genuine `user_feedback` messages published by the resolver */
	feedbackPublished: number
	/** actual question answer resolutions observed at the real resolver return */
	askResolutions: number
	/** actual command-approval slot occupancy */
	approvalSlot: number
	/** runtime requestToolApproval invocations (must remain zero for Pq) */
	approvalRequests: number
	/** live command approval resolutions */
	approvalResolutions: number
	/** command executor admissions (must remain zero for Pq) */
	executor: number
	/** ask_question tool executor invocations admitted by the runtime */
	askToolCalls: number
	/** genuine runtime tool-finished outcomes for the ask_question tool */
	askToolOutcomes: number
	/** the resolved answer actually returned by the real resolver */
	answerClass: "none" | "matches-actual-resolved" | "mismatch"
	/** independent next-request consumption of the correlated tool result */
	consumerMatch: "none" | "correlated" | "mismatch"
	registered: boolean
	listenersTotal: number
	authorityListeners: number
	emitted: number
	fanoutInvocations: number
	authorityDeliveries: number
	admit: string
	settlements: number
	settledWriters: string
	settledBranch: string
	phaseOnlyTerminalWrites: number
	iterationsStarted: number
	dispatchStart: number
	dispatchSend: number
}

const C19_SNAPSHOT_FIELDS = [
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
	"anchorTsPresent",
	"askSlot",
	"askPublished",
	"feedbackPublished",
	"askResolutions",
	"approvalSlot",
	"approvalRequests",
	"approvalResolutions",
	"executor",
	"askToolCalls",
	"askToolOutcomes",
	"answerClass",
	"consumerMatch",
	"registered",
	"listenersTotal",
	"authorityListeners",
	"emitted",
	"fanoutInvocations",
	"authorityDeliveries",
	"admit",
	"settlements",
	"settledWriters",
	"settledBranch",
	"phaseOnlyTerminalWrites",
	"iterationsStarted",
	"dispatchStart",
	"dispatchSend",
] as const

function snapshotRow(id: string, s: C19Snapshot): string {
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
		anchorTsPresent: String(s.anchorTsPresent),
		askSlot: String(s.askSlot),
		askPublished: String(s.askPublished),
		feedbackPublished: String(s.feedbackPublished),
		askResolutions: String(s.askResolutions),
		approvalSlot: String(s.approvalSlot),
		approvalRequests: String(s.approvalRequests),
		approvalResolutions: String(s.approvalResolutions),
		executor: String(s.executor),
		askToolCalls: String(s.askToolCalls),
		askToolOutcomes: String(s.askToolOutcomes),
		answerClass: s.answerClass,
		consumerMatch: s.consumerMatch,
		registered: String(s.registered),
		listenersTotal: String(s.listenersTotal),
		authorityListeners: String(s.authorityListeners),
		emitted: String(s.emitted),
		fanoutInvocations: String(s.fanoutInvocations),
		authorityDeliveries: String(s.authorityDeliveries),
		admit: s.admit,
		settlements: String(s.settlements),
		settledWriters: s.settledWriters,
		settledBranch: s.settledBranch,
		phaseOnlyTerminalWrites: String(s.phaseOnlyTerminalWrites),
		iterationsStarted: String(s.iterationsStarted),
		dispatchStart: String(s.dispatchStart),
		dispatchSend: String(s.dispatchSend),
	}
	return `opd01c9c2c19:${id}|${C19_SNAPSHOT_FIELDS.map((f) => `${f}=${values[f]}`).join("|")}`
}

const C19_ROSTER_ORDER = [
	"PQ_00_INITIAL",
	"PQ_01_ACTIVATED",
	"PQ_02_BOUND",
	"PQ_03_QUESTION_PENDING",
	"PQ_04_WAIT",
	"PQ_05_RESPONSE_PRELUDE",
	"PQ_06_QUESTION_CONSUMED",
	"PQ_07_ANSWER_PRODUCED",
	"PQ_08_ANSWER_CONSUMED",
	"PQ_09_TERMINAL_ADMITTED",
	"PQ_10_SETTLED",
] as const

interface RosterValidation {
	ok: boolean
	problem?: string
	rows: Array<{ id: string; snapshot: C19Snapshot }>
}

/**
 * CHRONOLOGICAL, DUPLICATE-AWARE roster validation (identical discipline to the
 * incumbent C17 P1.3 validator): exact cardinality and order over the RAW
 * chronological capture, emitting the VERY SAME rows unchanged.
 */
function validateChronologicalRoster(raw: {
	rows: Array<{ id: string; snapshot: C19Snapshot }>
	rawOrdinals: number[]
}): RosterValidation {
	const rows = raw.rows
	if (rows.length === 0) return { ok: false, problem: "zero rows captured", rows: [] }
	if (raw.rawOrdinals.length !== rows.length) {
		return { ok: false, problem: "raw capture ordinal arity mismatch", rows: [...rows] }
	}
	for (let i = 1; i < raw.rawOrdinals.length; i++) {
		if (!(raw.rawOrdinals[i] > raw.rawOrdinals[i - 1])) {
			return { ok: false, problem: "raw capture ordinals are not strictly increasing", rows: [...rows] }
		}
	}
	const expected: readonly string[] = C19_ROSTER_ORDER
	const seen = new Map<string, number>()
	for (const row of rows) {
		if (!expected.includes(row.id)) return { ok: false, problem: `unknown row id ${row.id}`, rows: [...rows] }
		const count = (seen.get(row.id) ?? 0) + 1
		seen.set(row.id, count)
		if (count > 1) return { ok: false, problem: `duplicate row id ${row.id}`, rows: [...rows] }
	}
	const missing = expected.filter((id) => !seen.has(id))
	if (missing.length > 0) {
		return { ok: false, problem: `missing row ids ${missing.join(",")}`, rows: [...rows] }
	}
	const extra = rows.length - expected.length
	if (extra !== 0) return { ok: false, problem: `extra rows present (${rows.length} captured)`, rows: [...rows] }
	for (let i = 0; i < expected.length; i++) {
		if (rows[i].id !== expected[i]) {
			return {
				ok: false,
				problem: `chronological order violated at ${i}: captured ${rows[i].id}, required ${expected[i]}`,
				rows: [...rows],
			}
		}
	}
	return { ok: true, rows: [...rows] }
}

// =====================================================================
// THE BOUNDED C19 Pq TRACE OVER THE REAL PRODUCTION ROUTE
// =====================================================================

/** The stimulus the REAL Controller route is asked to deliver (never asserted as observed). */
const SUBMITTED_ANSWER_TEXT = "blue — the cobalt one (nonempty ordinary text answer)"
const QUESTION_TEXT = "Which colour should the scope use?"
const QUESTION_OPTIONS = ["red", "blue"]
const ASK_TOOL_CALL_ID = "tc_c19_pq_ask_question"

interface QuestionInvocation {
	question: string
	options: string[]
	contextKeys: string[]
	seq: number
	/** identity of the returned promise: the ACTUAL pending resolver lineage. */
	promiseRef: object
}

interface ResolvedAnswerObservation {
	/** the ACTUAL resolved value returned by the real resolver promise */
	answer: unknown
	answerType: string
	nonEmptyText: boolean
	/** identity of the installed pendingAskResolve at the moment of resolution */
	slotClearedAtReturn: boolean
	seq: number
}

interface AskToolCallObservation {
	input: unknown
	runId?: string
	sessionId?: string
	iteration?: number
	seq: number
}

interface AskToolOutcomeObservation {
	toolCallId?: string
	toolName?: string
	isError: boolean
	outputText?: string
	runId?: string
	iteration?: number
	messageId?: string
	messageRole?: string
	toolResultParts: number
	correlated: boolean
	seq: number
}

interface AskConsumerObservation {
	toolCallId?: string
	toolName?: string
	outputText?: string
	messageId?: string
	messageRole?: string
	matchingParts: number
	requestIndex: number
	correlation: "correlated" | "mismatch"
	seq: number
}

function answerTextOf(output: unknown): string | undefined {
	if (typeof output === "string") return output
	if (output && typeof output === "object") {
		const record = output as Record<string, unknown>
		if (typeof record.answer === "string") return record.answer
		if (typeof record.text === "string") return record.text
		if (typeof record.value === "string") return record.value
	}
	return undefined
}

function askQuestionStep(toolCallId: string, question: string, options: string[]): () => AgentModelEvent[] {
	return () =>
		[
			{
				type: "tool-call-delta",
				toolCallId,
				toolName: "ask_question",
				input: JSON.stringify({ question, options }),
			},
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

interface CaptureContext {
	controller: Controller
	writes: CommittedWrite[]
	occurrenceId: () => string
	executorInvocations: () => number
	questionInvocations: () => QuestionInvocation[]
	questionResolutions: () => ResolvedAnswerObservation[]
	askToolCalls: () => AskToolCallObservation[]
	askToolOutcomes: () => AskToolOutcomeObservation[]
	consumerObservations: () => AskConsumerObservation[]
	approvalRequests: () => number
	approvalResolutions: () => number
	terminalAdmissionVerdicts: () => Array<{ incomingOccurrence: string | undefined; authorized: boolean }>
	admittedOccurrence: () => string | undefined
	askPublished: () => number
	feedbackPublished: () => number
	status?: RowStatus
}

function captureSnapshot(ctx: CaptureContext): C19Snapshot {
	const auth = authority(ctx.controller)
	const bound = boundary(ctx.controller)
	const slot = pendingApprovalOwner(ctx.controller)
	const occurrence = ctx.occurrenceId()
	const occurrenceKnown = occurrence !== ""
	const ownerOcc =
		auth.ownerRunId === undefined ? 0 : occurrenceKnown && auth.ownerRunId === occurrence ? RUN_OCC : UNEXPECTED_IDENTITY
	const dispOcc =
		auth.displacedRunId === undefined
			? 0
			: occurrenceKnown && auth.displacedRunId === occurrence
				? RUN_OCC
				: UNEXPECTED_IDENTITY
	const approvalSlot = slot === undefined ? 0 : UNEXPECTED_IDENTITY
	const resolutions = ctx.questionResolutions()
	const outcomes = ctx.askToolOutcomes()
	const consumers = ctx.consumerObservations()
	const admittedOccurrence = ctx.admittedOccurrence()
	const effective = effectiveSettlements(ctx.writes, occurrence, admittedOccurrence)
	const verdicts = ctx.terminalAdmissionVerdicts()
	const resolvedAnswer = resolutions.length > 0 ? resolutions[0].answer : undefined
	const answerClass: C19Snapshot["answerClass"] =
		resolutions.length === 0
			? "none"
			: typeof resolvedAnswer === "string" && resolvedAnswer.length > 0 && resolvedAnswer === SUBMITTED_ANSWER_TEXT
				? "matches-actual-resolved"
				: "mismatch"
	const consumerMatch: C19Snapshot["consumerMatch"] =
		consumers.length === 0 ? "none" : consumers.some((c) => c.correlation === "correlated") ? "correlated" : "mismatch"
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
		anchorTsPresent: typeof internals(ctx.controller).turnStateTracker.get().anchorTs === "number",
		askSlot: questionSlotOccupied(ctx.controller) ? 1 : 0,
		askPublished: ctx.askPublished(),
		feedbackPublished: ctx.feedbackPublished(),
		askResolutions: resolutions.length,
		approvalSlot,
		approvalRequests: ctx.approvalRequests(),
		approvalResolutions: ctx.approvalResolutions(),
		executor: ctx.executorInvocations(),
		askToolCalls: ctx.askToolCalls().length,
		askToolOutcomes: outcomes.length,
		answerClass,
		consumerMatch,
		registered: registeredListeners() > 0,
		listenersTotal: registeredListeners(),
		authorityListeners: authorityListeners(),
		emitted: occurrenceKnown ? emittedStartFor(occurrence) : 0,
		fanoutInvocations: occurrenceKnown ? fanoutInvocationsFor(occurrence) : 0,
		authorityDeliveries: occurrenceKnown ? authorityDeliveriesFor(occurrence) : 0,
		admit: verdicts.length === 0 ? "none" : verdicts.some((v) => v.authorized) ? "admitted" : "rejected",
		settlements: effective.length,
		settledWriters: effective.map((w) => w.writer).join(","),
		settledBranch: settledBranchOf(effective),
		phaseOnlyTerminalWrites: ctx.writes.filter((w) => TERMINAL_PHASES.has(w.phase)).length,
		iterationsStarted: occurrenceKnown ? emittedStartFor(occurrence) : 0,
		dispatchStart: sessionHostDouble.start.mock.calls.length,
		dispatchSend: sessionHostDouble.send.mock.calls.length,
	}
}

interface C19Trace {
	runId: string
	activeSessionId: string
	boundaryRows: Array<{ id: string; snapshot: C19Snapshot }>
	roster: RosterValidation
	rawOrdinals: number[]
	timeouts: string[]
	completed: boolean
	writes: CommittedWrite[]
	raw: Record<string, unknown>
}

const ORIGINAL_DELIVER = sessionHostDouble.deliver

async function runC19Trace(): Promise<C19Trace> {
	const tag = "pq"
	const timeouts: string[] = []
	const sessionSeed = `task-opd01c9c2c19-${tag}`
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
	// ---- TRANSPARENT OBSERVATION WRAPPERS (delegate the original ONCE) ----
	const interactions = internals(controller).interactions
	const originalHandleAskQuestion = interactions.handleAskQuestion
	const askMessagePublication = { count: 0, messageTs: [] as number[] }
	const feedbackPublication = { count: 0, messageTs: [] as number[], texts: [] as string[] }
	let captureSeq = 0
	const questionInvocations: QuestionInvocation[] = []
	const questionResolutions: ResolvedAnswerObservation[] = []
	const askToolCalls: AskToolCallObservation[] = []
	const askToolOutcomes: AskToolOutcomeObservation[] = []
	const consumerObservations: AskConsumerObservation[] = []
	let restoreMessagesObserver: (() => void) | undefined
	let restoreQuestionObserver: (() => void) | undefined
	let restoreTerminalAdmissionObserver: (() => void) | undefined
	try {
		const occurrenceRef = { id: "" }
		const admittedOccurrenceRef: { value: string | undefined } = { value: undefined }
		const terminalAdmissionVerdicts: Array<{ incomingOccurrence: string | undefined; authorized: boolean }> = []
		const terminalEvents: Array<Record<string, unknown>> = []
		let approvalRequests = 0
		const approvalResolutions = 0
		const executorAdmissions = 0
		const boundaryRows: Array<{ id: string; snapshot: C19Snapshot }> = []
		const boundaryRowOrdinals: number[] = []
		const capture = (status?: RowStatus): C19Snapshot =>
			captureSnapshot({
				controller,
				writes,
				occurrenceId: () => occurrenceRef.id,
				executorInvocations: () => executorAdmissions,
				questionInvocations: () => questionInvocations,
				questionResolutions: () => questionResolutions,
				askToolCalls: () => askToolCalls,
				askToolOutcomes: () => askToolOutcomes,
				consumerObservations: () => consumerObservations,
				approvalRequests: () => approvalRequests,
				approvalResolutions: () => approvalResolutions,
				terminalAdmissionVerdicts: () => terminalAdmissionVerdicts,
				admittedOccurrence: () => admittedOccurrenceRef.value,
				askPublished: () => askMessagePublication.count,
				feedbackPublished: () => feedbackPublication.count,
				status,
			})
		const boundaryRow = (id: string, status?: RowStatus): C19Snapshot => {
			const snapshot = capture(status)
			boundaryRows.push({ id, snapshot })
			boundaryRowOrdinals.push(++captureSeq)
			return snapshot
		}
		// The REAL ask_question host executor, observed transparently (delegate
		// the original call ONCE; the returned promise is the actual resolver
		// lineage and is handed back unchanged).
		interactions.handleAskQuestion = (question: string, options: string[], context: unknown) => {
			const promise = originalHandleAskQuestion.call(interactions, question, options, context)
			questionInvocations.push({
				question,
				options: [...(options ?? [])],
				contextKeys: context && typeof context === "object" ? Object.keys(context as object) : [],
				seq: ++captureSeq,
				promiseRef: promise as unknown as object,
			})
			void Promise.resolve(promise).then(
				(answer) => {
					questionResolutions.push({
						answer,
						answerType: typeof answer,
						nonEmptyText: typeof answer === "string" && answer.trim().length > 0,
						slotClearedAtReturn: !questionSlotOccupied(controller),
						seq: ++captureSeq,
					})
				},
				(error) => {
					questionResolutions.push({
						answer: error instanceof Error ? `rejected:${error.message}` : String(error),
						answerType: "rejection",
						nonEmptyText: false,
						slotClearedAtReturn: !questionSlotOccupied(controller),
						seq: ++captureSeq,
					})
				},
			)
			return promise
		}
		restoreQuestionObserver = () => {
			interactions.handleAskQuestion = originalHandleAskQuestion
		}
		// The REAL message publication, observed transparently.
		const messages = internals(controller).messages
		const originalAppendAndEmit = messages.appendAndEmit
		messages.appendAndEmit = (appended: Array<Record<string, unknown>>, state?: unknown) => {
			const result = originalAppendAndEmit.call(messages, appended, state)
			for (const message of appended ?? []) {
				if (message?.type === "ask" && message?.ask === "followup") {
					const parsedTs = typeof message.ts === "number" ? message.ts : undefined
					askMessagePublication.count += 1
					if (parsedTs !== undefined) askMessagePublication.messageTs.push(parsedTs)
				}
				if (message?.type === "say" && message?.say === "user_feedback") {
					feedbackPublication.count += 1
					if (typeof message.ts === "number") feedbackPublication.messageTs.push(message.ts)
					feedbackPublication.texts.push(String(message.text ?? ""))
				}
			}
			return result
		}
		restoreMessagesObserver = () => {
			messages.appendAndEmit = originalAppendAndEmit
		}
		// The REAL terminal-admission gate, observed transparently.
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
				if (authorized) admittedOccurrenceRef.value = incomingOccurrence
				if (!boundaryRows.some((r) => r.id === "PQ_09_TERMINAL_ADMITTED")) {
					boundaryRow("PQ_09_TERMINAL_ADMITTED")
				}
				return originalObserveTerminalAdmission.call(
					coordinator,
					sessionId,
					incomingOccurrence,
					authorized,
					terminalEvent,
				)
			}
			restoreTerminalAdmissionObserver = () => {
				coordinatorInternals.observeTerminalOccurrenceAdmission = originalObserveTerminalAdmission
			}
		}

		// The REAL committed-settlement publication, observed at commit.
		onCommittedWrite = (_write) => {
			const effective = effectiveSettlements(writes, occurrenceRef.id, admittedOccurrenceRef.value)
			if (effective.length === 0) return
			if (boundaryRows.some((row) => row.id === "PQ_10_SETTLED")) return
			boundaryRow("PQ_10_SETTLED")
		}

		boundaryRow("PQ_00_INITIAL")

		const taskId = (await controller.initTask(`task C19 ${tag} pending question`)) as string
		expect(typeof taskId).toBe("string")
		const actualSessionId = activeSessionId(controller)
		expect(typeof actualSessionId).toBe("string")

		boundaryRow("PQ_01_ACTIVATED")

		const Adapter = await loadRuntimeEventAdapter()
		const adapter = new Adapter()
		// The REAL COMPILED tool factory, with the executor bound to the SAME
		// host executor production wires (SdkController.ts:3561).
		const tools = createDefaultTools({
			executors: {
				askQuestion: (question: string, options: string[], context: unknown) =>
					internals(controller).interactions.handleAskQuestion(question, options, context),
			},
			enableReadFiles: false,
			enableSearch: false,
			enableBash: false,
			enableWebFetch: false,
			enableEditor: false,
			enableApplyPatch: false,
			enableSkills: false,
			enableAskQuestion: true,
			enableSubmitAndExit: false,
		})
		const askQuestionTool = (tools as unknown as Array<{ name?: string }>).find((t) => t.name === "ask_question")
		if (askQuestionTool === undefined) {
			throw new Error("opd01c9c2c19: the compiled tool factory did not register ask_question")
		}
		// Observed at the REAL registered tool executor boundary (the compiled
		// `createAskQuestionTool.execute` -> executor call chain), transparently.
		const observedTools = (tools as unknown as Array<Record<string, any>>).map((tool) => {
			if (tool.name !== "ask_question") return tool
			const originalExecute = tool.execute as (input: unknown, context: unknown) => Promise<unknown>
			return {
				...tool,
				execute: async (input: unknown, context: unknown) => {
					const ctx = (context ?? {}) as { runId?: unknown; sessionId?: unknown; iteration?: unknown }
					askToolCalls.push({
						input,
						...(typeof ctx.runId === "string" ? { runId: ctx.runId } : {}),
						...(typeof ctx.sessionId === "string" ? { sessionId: ctx.sessionId } : {}),
						...(typeof ctx.iteration === "number" ? { iteration: ctx.iteration } : {}),
						seq: ++captureSeq,
					})
					return originalExecute.call(tool, input, context)
				},
			}
		})

		// The planned-answer barrier: the answer is delivered ONLY after the
		// deterministic pre-answer hold row has been captured.
		let releaseAnswer: () => void = () => {}
		const answerBarrier = new Promise<void>((resolve) => {
			releaseAnswer = resolve
		})

		let modelRequestCount = 0
		const captureConsumerObservation = (request: AgentModelRequest, requestIndex: number): void => {
			const messages = request.messages as unknown as Array<Record<string, unknown>>
			for (const msg of messages) {
				const content = (msg.content ?? []) as Array<Record<string, unknown>>
				if (!Array.isArray(content)) continue
				let matching = 0
				let last: Record<string, unknown> | undefined
				for (const part of content) {
					if (part.type !== "tool-result") continue
					if (part.toolCallId !== ASK_TOOL_CALL_ID) continue
					if (part.toolName !== "ask_question") continue
					matching += 1
					last = part
				}
				if (matching === 0 || last === undefined) continue
				const resolved = questionResolutions[0]?.answer
				const outputText = answerTextOf(last.output)
				const matchesResolved =
					typeof resolved === "string" && typeof outputText === "string" && outputText.includes(resolved)
				consumerObservations.push({
					toolCallId: typeof last.toolCallId === "string" ? last.toolCallId : undefined,
					toolName: typeof last.toolName === "string" ? last.toolName : undefined,
					...(outputText !== undefined ? { outputText } : {}),
					...(typeof msg.id === "string" ? { messageId: msg.id } : {}),
					...(typeof msg.role === "string" ? { messageRole: msg.role } : {}),
					matchingParts: matching,
					requestIndex,
					correlation: matchesResolved ? "correlated" : "mismatch",
					seq: ++captureSeq,
				})
			}
			if (!boundaryRows.some((row) => row.id === "PQ_08_ANSWER_CONSUMED")) {
				boundaryRow("PQ_08_ANSWER_CONSUMED")
			}
		}
		const model = new GatedScriptedModel(
			[askQuestionStep(ASK_TOOL_CALL_ID, QUESTION_TEXT, QUESTION_OPTIONS), finishStep()],
			Promise.resolve(),
			(index, request) => {
				modelRequestCount = Math.max(modelRequestCount, index + 1)
				if (index >= 1) captureConsumerObservation(request, index)
			},
		)
		const runtime = new AgentRuntime({
			sessionId: actualSessionId as string,
			agentId: "agent-opd01c9c2c19",
			conversationId: `conv-opd01c9c2c19-${tag}`,
			model,
			tools: observedTools as never,
			toolPolicies: { "*": { autoApprove: true } },
			requestToolApproval: async () => {
				// FAIL CLOSED: a question is NEVER an approval-gated command. If the
				// runtime ever asks for approval here, that is a recorded admission.
				approvalRequests += 1
				return { approved: false, reason: "opd01c9c2c19: approval gate must not be reached by Pq" } as never
			},
		})

		let postEmission: C19Snapshot | undefined
		let deliveredIterationStarts = 0
		sessionHostDouble.deliver = (event: any) => {
			ORIGINAL_DELIVER(event)
			const payload = event?.payload?.event
			if (event?.type !== "agent_event" || payload?.type !== "iteration_start") return
			if (occurrenceRef.id === "") occurrenceRef.id = String(payload.runId ?? "")
			deliveredIterationStarts += 1
			if (payload.runId !== occurrenceRef.id) return
			if (postEmission === undefined) {
				postEmission = capture()
				boundaryRow("PQ_02_BOUND")
			}
		}

		runtime.subscribe((event: unknown) => {
			const rt = event as unknown as AgentRuntimeEvent
			// The REAL PRODUCER boundary: the runtime's own `tool-finished` event
			// for the ask_question tool call. Forwarded UNCHANGED below.
			if (rt?.type === "tool-finished") {
				const finished = rt as unknown as {
					snapshot?: { runId?: unknown }
					iteration?: unknown
					toolCall?: { toolCallId?: unknown; toolName?: unknown }
					message?: { id?: unknown; role?: unknown; content?: unknown }
				}
				const eventRunId = typeof finished.snapshot?.runId === "string" ? finished.snapshot.runId : undefined
				const eventIteration = typeof finished.iteration === "number" ? finished.iteration : -1
				const eventToolCallId =
					typeof finished.toolCall?.toolCallId === "string" ? finished.toolCall.toolCallId : undefined
				const eventToolName = typeof finished.toolCall?.toolName === "string" ? finished.toolCall.toolName : undefined
				if (eventToolName === "ask_question") {
					const message = finished.message
					const content = Array.isArray(message?.content) ? (message?.content as Array<Record<string, unknown>>) : []
					const toolResultParts = content.filter(
						(part) =>
							part?.type === "tool-result" &&
							part?.toolCallId === eventToolCallId &&
							part?.toolName === eventToolName,
					)
					const resolved = questionResolutions[0]?.answer
					const only = toolResultParts[0]
					const outputText = only ? answerTextOf(only.output) : undefined
					const correlated =
						eventToolCallId === ASK_TOOL_CALL_ID &&
						eventToolName === "ask_question" &&
						message?.role === "tool" &&
						toolResultParts.length === 1 &&
						eventRunId !== undefined &&
						eventRunId === occurrenceRef.id &&
						typeof resolved === "string" &&
						typeof outputText === "string" &&
						outputText.includes(resolved)
					askToolOutcomes.push({
						toolCallId: eventToolCallId,
						toolName: eventToolName,
						isError: only?.isError === true,
						...(outputText !== undefined ? { outputText } : {}),
						...(eventRunId !== undefined ? { runId: eventRunId } : {}),
						iteration: eventIteration,
						...(typeof message?.id === "string" ? { messageId: message.id } : {}),
						...(typeof message?.role === "string" ? { messageRole: message.role } : {}),
						toolResultParts: toolResultParts.length,
						correlated,
						seq: ++captureSeq,
					})
					if (!boundaryRows.some((r) => r.id === "PQ_07_ANSWER_PRODUCED")) {
						boundaryRow("PQ_07_ANSWER_PRODUCED")
					}
				}
			}
			for (const legacy of adapter.translate(rt as never)) {
				const type = String(legacy.type)
				if (type === "done") terminalEvents.push(legacy as unknown as Record<string, unknown>)
				sessionHostDouble.deliver({
					type: "agent_event",
					payload: { sessionId: actualSessionId, event: legacy },
				})
			}
		})

		const runPromise = runtime.run(`pending ${ASK_TOOL_CALL_ID}`)
		await waitFor(() => authority(controller).ownerRunId !== undefined, "start delivery")
		if (postEmission === undefined) throw new Error("opd01c9c2c19: the emission boundary snapshot was not captured")

		// ---- PQ_03: the live question is pending, the ask is published and the
		// awaiting_followup writer/anchor is committed; NOT a terminal settlement.
		await requiredWait(
			() => questionSlotOccupied(controller) && askMessagePublication.count > 0,
			"the genuine pending ask_question publication",
			800,
		)
		await boundedDrain()
		boundaryRow("PQ_03_QUESTION_PENDING")

		// ---- PQ_04: deterministic PRE-ANSWER HOLD (explicit barrier; no timer
		// success). Nothing may advance while the answer is held back.
		await boundedDrain()
		boundaryRow("PQ_04_WAIT")

		// ---- PRELUDE / CONSUMPTION observation at the REAL commit boundaries.
		onCommittedWrite = (write) => {
			if (
				write.writer === "controller-ask-response" &&
				write.phase === "streaming" &&
				questionSlotOccupied(controller) &&
				questionResolutions.length === 0 &&
				!boundaryRows.some((row) => row.id === "PQ_05_RESPONSE_PRELUDE")
			) {
				boundaryRow("PQ_05_RESPONSE_PRELUDE")
				return
			}
			if (
				write.writer === "interaction-resolve-ask-question" &&
				!boundaryRows.some((row) => row.id === "PQ_06_QUESTION_CONSUMED")
			) {
				boundaryRow("PQ_06_QUESTION_CONSUMED")
				return
			}
			const effective = effectiveSettlements(writes, occurrenceRef.id, admittedOccurrenceRef.value)
			if (effective.length === 0) return
			if (boundaryRows.some((row) => row.id === "PQ_10_SETTLED")) return
			boundaryRow("PQ_10_SETTLED")
		}

		// ---- DELIVER THE ORDINARY TEXT ANSWER through the REAL Controller route
		// (no attachments, no approval identity).
		const task = internals(controller).task
		if (!task?.taskState) throw new Error("opd01c9c2c19: the activated controller has no task state")
		task.taskState.askResponse = "messageResponse"
		releaseAnswer()
		await answerBarrier
		const hostDispatchBeforeAnswer = {
			start: sessionHostDouble.start.mock.calls.length,
			send: sessionHostDouble.send.mock.calls.length,
		}
		await controller.askResponse(SUBMITTED_ANSWER_TEXT)

		await requiredWait(() => questionResolutions.length > 0, "the ACTUAL resolved question answer", 800)
		await boundedDrain()

		await requiredWait(() => askToolOutcomes.length > 0, "the genuine ask_question tool-finished outcome", 800)
		await boundedDrain()

		const runOutcome = await Promise.race([
			runPromise.then(
				(result) => ({ kind: "settled" as const, result: result as unknown }),
				(error) => ({ kind: "rejected" as const, error }),
			),
			sleep(15000).then(() => ({ kind: "timeout" as const })),
		])
		const runStatus =
			runOutcome.kind === "settled"
				? String((runOutcome.result as { status?: unknown })?.status ?? "settled")
				: runOutcome.kind === "rejected"
					? `rejected:${runOutcome.error instanceof Error ? runOutcome.error.message : String(runOutcome.error)}`
					: "timeout"

		await requiredWait(() => terminalEvents.length > 0, "the ACTUAL terminal legacy event", 800)
		await requiredWait(() => terminalAdmissionVerdicts.length > 0, "the terminal admission verdict", 800)
		await requiredWait(
			() => effectiveSettlements(writes, occurrenceRef.id, admittedOccurrenceRef.value).length > 0,
			"the EFFECTIVE committed settlement",
			800,
		)
		await boundedDrain()

		// ---- MEASURED WINDOW CLOSES HERE. Raw evidence is FROZEN before cleanup.
		const frozenWrites = writes.map((w) => ({ ...w }))
		const frozenRows = boundaryRows.map((r) => ({ id: r.id, snapshot: r.snapshot }))
		const frozenOrdinals = [...boundaryRowOrdinals]
		const frozenQuestionInvocations = questionInvocations.map((q) => ({ ...q }))
		const frozenQuestionResolutions = questionResolutions.map((q) => ({ ...q }))
		const frozenAskToolCalls = askToolCalls.map((q) => ({ ...q }))
		const frozenAskToolOutcomes = askToolOutcomes.map((q) => ({ ...q }))
		const frozenConsumers = consumerObservations.map((q) => ({ ...q }))
		const frozenVerdicts = terminalAdmissionVerdicts.map((v) => ({ ...v }))
		const frozenTerminalEvents = terminalEvents.map((e) => ({ ...e }))
		const frozenAuthority = authority(controller)
		const frozenDispatch = {
			start: sessionHostDouble.start.mock.calls.length,
			send: sessionHostDouble.send.mock.calls.length,
		}
		const frozenOccurrence = occurrenceRef.id
		const frozenAdmittedOccurrence = admittedOccurrenceRef.value
		const frozenEffective = effectiveSettlements(frozenWrites, frozenOccurrence, frozenAdmittedOccurrence)
		const frozenRoster = { rows: frozenRows, rawOrdinals: frozenOrdinals }
		const frozenQuestionPublications = { ...askMessagePublication, messageTs: [...askMessagePublication.messageTs] }
		const frozenFeedbackPublications = {
			...feedbackPublication,
			messageTs: [...feedbackPublication.messageTs],
			texts: [...feedbackPublication.texts],
		}

		// ---- CLEANUP (outside the measured window) ----
		sessionHostDouble.deliver = ORIGINAL_DELIVER
		runtime.abort("opd01c9c2c19 qualification trace complete")
		await boundedDrain()
		void runPromise.catch(() => undefined)

		return {
			runId: frozenOccurrence,
			activeSessionId: actualSessionId as string,
			boundaryRows: frozenRows,
			roster: validateChronologicalRoster(frozenRoster),
			rawOrdinals: frozenOrdinals,
			timeouts: [...timeouts],
			completed: timeouts.length === 0,
			writes: frozenWrites,
			raw: {
				runId: frozenOccurrence,
				activeSessionId: actualSessionId,
				toolCallId: ASK_TOOL_CALL_ID,
				submittedAnswerText: SUBMITTED_ANSWER_TEXT,
				questionText: QUESTION_TEXT,
				questionOptions: QUESTION_OPTIONS,
				questionInvocations: frozenQuestionInvocations,
				questionResolutions: frozenQuestionResolutions,
				askMessagePublication: frozenQuestionPublications,
				feedbackPublication: frozenFeedbackPublications,
				askToolCalls: frozenAskToolCalls,
				askToolOutcomes: frozenAskToolOutcomes,
				consumerObservations: frozenConsumers,
				finalSessionDispatch: frozenDispatch,
				hostDispatchBeforeAnswer,
				runStatus,
				terminalEvents: frozenTerminalEvents,
				terminalAdmissionVerdicts: frozenVerdicts,
				effectiveSettlements: frozenEffective,
				settlementWrites: frozenWrites.filter((w) => TERMINAL_PHASES.has(w.phase)),
				committedWrites: frozenWrites,
				modelRequestCount,
				boundaryIdsCaptured: frozenRows.map((row) => row.id),
				postSettlementCaptured: frozenEffective.length > 0,
				conservedOwnerRunId: frozenAuthority.ownerRunId,
				conservedGeneration: frozenAuthority.generation,
				conservedPendingStart: frozenAuthority.pendingStart,
				admittedTerminalOccurrence: frozenAdmittedOccurrence,
				approvalRequests,
				approvalResolutions,
				executorAdmissions,
				registeredListeners: registeredListeners(),
				authorityListenerCount: authorityListeners(),
				coordinatorAuthorityEntries,
				coordinatorEntriesOutsideFanout,
				timeouts: [...timeouts],
			},
		}
	} catch (error) {
		if (error instanceof C19RequiredWaitTimeout) {
			timeouts.push(error.what)
			throw error
		}
		throw error
	} finally {
		coordinator.handleSessionEvent = originalHandler
		restoreTerminalAdmissionObserver?.()
		restoreQuestionObserver?.()
		restoreMessagesObserver?.()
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
	isolatedHomeDir = mkdtempSync(join(tmpdir(), "opd01c9c2c19-"))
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
		const id = input?.config?.sessionId?.trim() || "opd01c9c2c19-session"
		if (!sessionHostDouble.records.has(id)) sessionHostDouble.records.set(id, sessionHostDouble.makeRecord(id))
		return { sessionId: id }
	})
	sessionHostDouble.send.mockReset()
	sessionHostDouble.send.mockImplementation(async () => {})
	_resetSdkAbortCauseRetention()
	setSdkAbortCauseRecordProvider(() => [])
})

describe("ACT-CLINEMM-OPD-01-C9-C2-C19 Pq — pending question to ordinary text answer over the REAL seam", () => {
	it("Pq: one genuine ask_question is answered once by ordinary text, consumed ONCE, and settles the SAME owner", async () => {
		const r = await runC19Trace()

		console.log("OPD01C9C2C19_OBSERVED_ROWS_BEGIN")
		for (const row of r.boundaryRows) console.log(snapshotRow(row.id, row.snapshot))
		console.log("OPD01C9C2C19_OBSERVED_ROWS_END")
		console.log("OPD01C9C2C19_RAW_OBSERVATIONS|" + JSON.stringify(r.raw))

		expect(r.timeouts).toEqual([])
		expect(r.completed).toBe(true)
		expect(r.roster.problem).toBeUndefined()
		expect(r.roster.ok).toBe(true)
		expect(r.boundaryRows.map((row) => row.id)).toEqual([...C19_ROSTER_ORDER])
		expect(r.boundaryRows).toHaveLength(C19_ROSTER_ORDER.length)
		expect(new Set(r.boundaryRows.map((row) => row.id)).size).toBe(C19_ROSTER_ORDER.length)

		const row = (id: string): C19Snapshot => r.boundaryRows.find((x) => x.id === id)!.snapshot

		// ---- PQ_00 / PQ_01 / PQ_02: no question, no approval, no dispatch before start
		expect(row("PQ_00_INITIAL").ownerBound).toBe(false)
		expect(row("PQ_00_INITIAL").askSlot).toBe(0)
		expect(row("PQ_00_INITIAL").askPublished).toBe(0)
		expect(row("PQ_01_ACTIVATED").registered).toBe(true)
		expect(row("PQ_02_BOUND").ownerBound).toBe(true)
		expect(row("PQ_02_BOUND").ownerOcc).toBe(RUN_OCC)
		expect(row("PQ_02_BOUND").askSlot).toBe(0)
		expect(row("PQ_02_BOUND").askPublished).toBe(0)

		// ---- PQ_03: genuine pending question published, NOT a terminal settlement
		expect(row("PQ_03_QUESTION_PENDING").askSlot).toBe(1)
		expect(row("PQ_03_QUESTION_PENDING").askPublished).toBe(1)
		expect(row("PQ_03_QUESTION_PENDING").phase).toBe("awaiting_followup")
		expect(row("PQ_03_QUESTION_PENDING").settlements).toBe(0)
		expect(row("PQ_03_QUESTION_PENDING").admit).toBe("none")
		expect(row("PQ_03_QUESTION_PENDING").askResolutions).toBe(0)

		// ---- PQ_04: deterministic pre-answer hold — nothing advanced
		expect(row("PQ_04_WAIT").askSlot).toBe(1)
		expect(row("PQ_04_WAIT").askResolutions).toBe(0)
		expect(row("PQ_04_WAIT").askToolOutcomes).toBe(0)
		expect(row("PQ_04_WAIT").consumerMatch).toBe("none")
		expect(row("PQ_04_WAIT").settlements).toBe(0)
		expect(row("PQ_04_WAIT").normWrites).toBe(row("PQ_03_QUESTION_PENDING").normWrites)
		expect(row("PQ_04_WAIT").dispatchStart).toBe(row("PQ_03_QUESTION_PENDING").dispatchStart)
		expect(row("PQ_04_WAIT").dispatchSend).toBe(row("PQ_03_QUESTION_PENDING").dispatchSend)

		// ---- PQ_05: canonical prelude write, question STILL pending
		expect(row("PQ_05_RESPONSE_PRELUDE").askSlot).toBe(1)
		expect(row("PQ_05_RESPONSE_PRELUDE").askResolutions).toBe(0)
		expect(row("PQ_05_RESPONSE_PRELUDE").writer).toBe("controller-ask-response")

		// ---- PQ_06: question consumed exactly once, feedback published, same owner
		// SOURCE MAP (sdk-interaction-coordinator.ts:1529-1579): the slot is
		// cleared (1535), the `user_feedback` message is appended (1550), the
		// `streaming` write is committed at 1557, and ONLY THEN is
		// `resolve(responseText)` called (1559). The committed write therefore
		// PRECEDES the resolved-promise delivery, so the resolution is genuinely
		// NOT yet observable at the PQ_06 commit instant.
		expect(row("PQ_06_QUESTION_CONSUMED").askSlot).toBe(0)
		expect(row("PQ_06_QUESTION_CONSUMED").askPublished).toBe(1)
		expect(row("PQ_06_QUESTION_CONSUMED").feedbackPublished).toBe(1)
		expect(row("PQ_06_QUESTION_CONSUMED").askResolutions).toBe(0)
		expect(row("PQ_06_QUESTION_CONSUMED").answerClass).toBe("none")
		expect(row("PQ_06_QUESTION_CONSUMED").ownerOcc).toBe(RUN_OCC)
		expect(row("PQ_06_QUESTION_CONSUMED").writer).toBe("interaction-resolve-ask-question")

		// ---- PQ_07: genuine runtime tool-finished for ask_question, carrying the
		// ACTUAL resolved answer (the resolution is now observable).
		expect(row("PQ_07_ANSWER_PRODUCED").askResolutions).toBe(1)
		expect(row("PQ_07_ANSWER_PRODUCED").answerClass).toBe("matches-actual-resolved")
		expect(row("PQ_07_ANSWER_PRODUCED").askToolOutcomes).toBe(1)
		expect(row("PQ_07_ANSWER_PRODUCED").askToolCalls).toBe(1)

		// ---- PQ_08: independent next-request consumption of the SAME answer
		expect(row("PQ_08_ANSWER_CONSUMED").consumerMatch).toBe("correlated")
		expect(row("PQ_08_ANSWER_CONSUMED").askResolutions).toBe(1)

		// ---- zero approval / executor / extra dispatch authority for the whole trace
		for (const captured of r.boundaryRows) {
			expect(captured.snapshot.approvalSlot).toBe(0)
			expect(captured.snapshot.approvalRequests).toBe(0)
			expect(captured.snapshot.approvalResolutions).toBe(0)
			expect(captured.snapshot.executor).toBe(0)
		}
		expect(r.raw.approvalRequests).toBe(0)
		expect(r.raw.approvalResolutions).toBe(0)
		expect(r.raw.executorAdmissions).toBe(0)

		// ---- PQ_09 / PQ_10: authentic admission of the SAME occurrence, one settlement
		expect(row("PQ_09_TERMINAL_ADMITTED").admit).toBe("admitted")
		expect(row("PQ_10_SETTLED").settlements).toBe(1)
		expect(row("PQ_10_SETTLED").ownerOcc).toBe(RUN_OCC)

		// ---- raw identity correlations
		const resolutions = r.raw.questionResolutions as Array<Record<string, unknown>>
		expect(resolutions).toHaveLength(1)
		expect(resolutions[0].answer).toBe(SUBMITTED_ANSWER_TEXT)
		expect(resolutions[0].slotClearedAtReturn).toBe(true)
		expect(r.raw.finalSessionDispatch).toEqual(r.raw.hostDispatchBeforeAnswer)
		expect(r.raw.conservedOwnerRunId).toBe(r.runId)
		expect(r.raw.conservedPendingStart).toBe(false)
	})
})
