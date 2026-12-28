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

/**
 * ACT-CLINEMM-OPD-01-C9-C2-C17 P1.3 — the REQUIRED waits (mint, actual
 * terminal, admission, settlement) FAIL CLOSED with a recorded timeout. The
 * predecessor swallowed them with `.catch(() => undefined)`, so a missing
 * terminal/admission/settlement silently produced a "trace".
 */
class C16RequiredWaitTimeout extends Error {
	constructor(readonly what: string) {
		super(`opd01c9c2c16: REQUIRED WAIT TIMED OUT — ${what}`)
		this.name = "C16RequiredWaitTimeout"
	}
}
async function requiredWait(predicate: () => boolean, what: string, attempts = 800): Promise<void> {
	for (let i = 0; i < attempts; i++) {
		if (predicate()) return
		await sleep(5)
	}
	throw new C16RequiredWaitTimeout(what)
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
	// ---- ACT-CLINEMM-OPD-01-C9-C2-C17 P1.1/P1.3 extensions ----
	deniedConsumer: "none" | "present"
	deniedCorrelated: boolean
	deniedIteration: number
	settledBranch: string
	settledOcc: number
	phaseOnlyTerminalWrites: number
}


interface CaptureContext {
	controller: Controller
	writes: CommittedWrite[]
	occurrenceId: () => string
	mintedApprovalId: () => string | undefined
	executorInvocations: () => number
	resolutions: () => Array<{ approved: boolean }>
	producerOutcomes: () => C16DeniedOutcome[]
	consumerObservations: () => C16DeniedConsumerObservation[]
	mintedRequest?: () => { toolCallId?: string; toolName?: string } | undefined
	admittedOccurrence: () => string | undefined
	terminalAdmissionVerdicts: () => Array<{ incomingOccurrence: string | undefined; authorized: boolean }>
	status?: RowStatus
}

const RUN_OCC_CLASS = RUN_OCC

/**
 * ACT-CLINEMM-OPD-01-C9-C2-C17 P1.1 — the DENIAL RESULT is only ever the
 * PRODUCER observation: the genuine `tool-finished` event. A consumer
 * observation never supplies a row.
 */
function deniedOutcomeOf(producer: C16DeniedOutcome[]): "none" | "present" {
	return producer.length === 0 ? "none" : "present"
}
function deniedToolOf(producer: C16DeniedOutcome[]): "none" | "run_commands" {
	return producer.length === 0 ? "none" : producer.some((d) => d.toolName === "run_commands") ? "run_commands" : "none"
}
function deniedCorrelatedOf(
	producer: C16DeniedOutcome[],
	minted: { toolCallId?: string; toolName?: string } | undefined,
	occurrence: string,
): boolean {
	if (producer.length !== 1) return false
	const only = producer[0]
	if (minted?.toolCallId === undefined || minted.toolName === undefined) return false
	if (only.toolCallId !== minted.toolCallId) return false
	if (only.toolName !== minted.toolName) return false
	if (only.isError !== true) return false
	if (only.messageRole !== "tool") return false
	if (only.toolResultParts !== 1) return false
	if (occurrence === "" || only.runId !== occurrence) return false
	return only.iteration === 1
}

/**
 * ACT-CLINEMM-OPD-01-C9-C2-C17 P1.3 — SOURCE-MAPPED effective terminal
 * authority publication. A committed write is NOT an effective settlement
 * merely because `TERMINAL_PHASES.has(phase)`; it must be published by a real
 * terminal-authority writer branch of the coordinator AND carry the truthful
 * phase for that branch AND be bound to the admitted terminal occurrence.
 *
 * Source map (apps/vscode/src/sdk/sdk-session-event-coordinator.ts):
 *   - `session-event-turn-complete-completed`            → phase `completed`
 *   - `session-event-turn-complete-awaiting-followup`    → phase `awaiting_followup`
 *   - `session-event-turn-complete-resumable-straggler-preserve`
 *        (ordinary-completion branch, "done with no committed terminal
 *         response; yielding turn as awaiting_followup (liveness)")
 *                                                        → phase `awaiting_followup`
 *   - `session-event-turn-complete-interrupted-resumable`→ phase `resumable`
 *   - `session-event-turn-complete-containment-failed-resumable` → `resumable`
 *   - `session-event-turn-complete-error`                → phase `error`
 */
const EFFECTIVE_TERMINAL_BRANCHES: ReadonlyMap<string, { phase: string; branch: string }> = new Map([
	["session-event-turn-complete-completed", { phase: "completed", branch: "completed" }],
	["session-event-turn-complete-awaiting-followup", { phase: "awaiting_followup", branch: "awaiting-followup" }],
	[
		"session-event-turn-complete-resumable-straggler-preserve",
		{ phase: "awaiting_followup", branch: "ordinary-awaiting-followup" },
	],
	["session-event-turn-complete-interrupted-resumable", { phase: "resumable", branch: "interrupted-resumable" }],
	[
		"session-event-turn-complete-containment-failed-resumable",
		{ phase: "resumable", branch: "containment-failed-resumable" },
	],
	["session-event-turn-complete-error", { phase: "error", branch: "error" }],
])

function effectiveSettlements(
	writes: CommittedWrite[],
	occurrence: string,
	admittedOccurrence: string | undefined,
): C16EffectiveSettlement[] {
	const out: C16EffectiveSettlement[] = []
	for (const w of writes) {
		const mapped = EFFECTIVE_TERMINAL_BRANCHES.get(w.writer)
		if (mapped === undefined) continue
		if (w.phase !== mapped.phase) continue
		// The terminal-authority writer must be bound to the admitted
		// occurrence, never to a foreign/absent one.
		if (admittedOccurrence === undefined || occurrence === "" || admittedOccurrence !== occurrence) continue
		out.push({
			norm: w.norm,
			rawSeq: w.rawSeq,
			writer: w.writer,
			phase: w.phase,
			branch: mapped.branch,
			occurrenceClass: RUN_OCC_CLASS,
			// An ordinary awaiting_followup publication carries NO pauseReason.
			// Its absence is recorded EXPLICITLY and never invented.
			pauseReasonAbsent: w.pauseCause === undefined && w.pauseSourceOccurrence === undefined,
		})
	}
	return out
}

function settledBranchOf(effective: C16EffectiveSettlement[]): string {
	if (effective.length === 0) return "none"
	const branches = [...new Set(effective.map((e) => e.branch))]
	return branches.length === 1 ? branches[0] : "mixed"
}
function settledOccOf(effective: C16EffectiveSettlement[]): number {
	if (effective.length === 0) return 0
	if (effective.length > 1) return UNEXPECTED_IDENTITY
	return effective[0].occurrenceClass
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
	const producer = ctx.producerOutcomes()
	const consumers = ctx.consumerObservations()
	const admittedOccurrence = ctx.admittedOccurrence()
	const effective = effectiveSettlements(ctx.writes, occurrence, admittedOccurrence)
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
		deniedOutcome: deniedOutcomeOf(producer),
		deniedTool: deniedToolOf(producer),
		admit: verdicts.length === 0 ? "none" : verdicts.some((v) => v.authorized) ? "admitted" : "rejected",
		settlements: effective.length,
		settledWriters: effective
			.map((w) => w.writer)
			.join(","),
		iterationsStarted: occurrenceKnown ? emittedStartFor(occurrence) : 0,
		dispatchStart: sessionHostDouble.start.mock.calls.length,
		dispatchSend: sessionHostDouble.send.mock.calls.length,
		// ---- ACT-CLINEMM-OPD-01-C9-C2-C17 P1.1/P1.3 extensions ----
		deniedConsumer: consumers.length === 0 ? "none" : "present",
		deniedCorrelated: deniedCorrelatedOf(producer, ctx.mintedRequest?.(), occurrence),
		deniedIteration: producer.length === 0 ? 0 : producer[0].iteration,
		settledBranch: settledBranchOf(effective),
		settledOcc: settledOccOf(effective),
		phaseOnlyTerminalWrites: ctx.writes.filter((w) => TERMINAL_PHASES.has(w.phase)).length,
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
	// ---- ACT-CLINEMM-OPD-01-C9-C2-C17 P1.1/P1.3 extensions ----
	"deniedConsumer",
	"deniedCorrelated",
	"deniedIteration",
	"settledBranch",
	"settledOcc",
	"phaseOnlyTerminalWrites",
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
		// ---- ACT-CLINEMM-OPD-01-C9-C2-C17 P1.1/P1.3 extensions ----
		deniedConsumer: s.deniedConsumer,
		deniedCorrelated: String(s.deniedCorrelated),
		deniedIteration: String(s.deniedIteration),
		settledBranch: s.settledBranch,
		settledOcc: String(s.settledOcc),
		phaseOnlyTerminalWrites: String(s.phaseOnlyTerminalWrites),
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

/**
 * ACT-CLINEMM-OPD-01-C9-C2-C17 P1.3 — CHRONOLOGICAL, DUPLICATE-AWARE roster
 * validation. The predecessor `orderedRoster` used `flatMap`+`filter`, which
 * silently DROPPED unknown ids, silently REORDERED out-of-order captures and
 * silently KEPT duplicates. This validator performs exact cardinality and order
 * validation over the RAW chronological capture and then emits the VERY SAME
 * rows, unchanged and unfiltered.
 */
interface RosterValidation {
	ok: boolean
	problem?: string
	rows: Array<{ id: string; snapshot: C16Snapshot }>
}

function validateChronologicalRoster(raw: {
	rows: Array<{ id: string; snapshot: C16Snapshot }>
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
	const expected: readonly string[] = C16_ROSTER_ORDER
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
	// Emit the VERY SAME rows — no reordering, no filtering, no reconstruction.
	return { ok: true, rows: [...rows] }
}


// =====================================================================
// THE BOUNDED C16 P− TRACE OVER THE REAL PRODUCTION ROUTE
// =====================================================================

interface C16ResolvedApproval {
	/** ACTUAL typed boolean returned by the real resolver — never inferred. */
	approved: boolean
	approvedType: "boolean"
	reason?: string
	decisionKind?: string
	decisionReason?: string
	decisionSource?: string
	resolutionCount: number
	/** Correlation to the minted approval + tool identity. */
	approvalRequestId?: string
	toolCallId?: string
	resolutionSeq: number
}

/** A resolver return whose `approved` was NOT an actual boolean (fail closed). */
interface C16MalformedApproval {
	approvedType: string
	approvedRaw?: string
	resolutionSeq: number
}

/**
 * ACT-CLINEMM-OPD-01-C9-C2-C17 (P1.1) — the DENIED OUTCOME as observed at the
 * REAL PRODUCER boundary: the runtime's own `tool-finished` event for the
 * denied tool call. Never reconstructed from a later model request.
 */
interface C16DeniedOutcome {
	toolCallId: string
	toolName: string
	isError: boolean
	outputError?: string
	/** `event.snapshot.runId` of the genuine runtime event. */
	runId?: string
	/** `event.iteration` of the genuine runtime event. */
	iteration: number
	/** `event.message.id` — the real tool-role message the runtime created. */
	messageId?: string
	messageRole?: string
	toolResultParts: number
	/** The runtime APPENDED rejection suffix is present on the real reason. */
	rejectionSuffixPresent: boolean
	captureSeq: number
}

/**
 * ACT-CLINEMM-OPD-01-C9-C2-C17 (P1.1) — the SAME denied result as carried into
 * the NEXT model request's `message.content` (the production field; NOT
 * `request.messages[].parts`). An INDEPENDENT observation at the real consumer
 * boundary; it never backfills the producer row.
 */
interface C16DeniedConsumerObservation {
	toolCallId: string
	toolName: string
	isError: boolean
	outputError?: string
	messageId?: string
	messageRole?: string
	matchingParts: number
	requestIndex: number
	captureSeq: number
}

/** Source-mapped effective terminal-authority publication (P1.3). */
interface C16EffectiveSettlement {
	norm: number
	rawSeq: number
	writer: string
	phase: string
	branch: string
	occurrenceClass: number
	pauseReasonAbsent: boolean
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
	consumerObservations: C16DeniedConsumerObservation[]
	boundaryRows: Array<{ id: string; snapshot: C16Snapshot }>
	roster: RosterValidation
	rawOrdinals: number[]
	timeouts: string[]
	completed: boolean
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
	/** P1.3 — recorded REQUIRED-WAIT timeouts. Non-empty ⇒ partial evidence. */
	const timeouts: string[] = []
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
		const malformedApprovals: C16MalformedApproval[] = []
		let approvalRejection: string | undefined
		const terminalAdmissionVerdicts: Array<{ incomingOccurrence: string | undefined; authorized: boolean }> = []
		const terminalEvents: Array<Record<string, unknown>> = []
		/** P1.1 PRODUCER observations (real `tool-finished` events). */
		const producerOutcomes: C16DeniedOutcome[] = []
		/** P1.1 CONSUMER observations (real second-request `message.content`). */
		const consumerObservations: C16DeniedConsumerObservation[] = []
		/** The tool identity the runtime ACTUALLY asked approval for. */
		const mintedRequestRef: { value: { toolCallId?: string; toolName?: string } | undefined } = {
			value: undefined,
		}
		/** The occurrence the coordinator ACTUALLY admitted as the terminal. */
		const admittedOccurrenceRef: { value: string | undefined } = { value: undefined }
		let executorAdmissions: ExecutorAdmission[] = []
		const boundaryRows: Array<{ id: string; snapshot: C16Snapshot }> = []
		/** Raw chronological capture ordinal per emitted row (P1.3). */
		const boundaryRowOrdinals: number[] = []
		let captureSeq = 0
		const capture = (status?: RowStatus): C16Snapshot =>
			captureSnapshot({
				controller,
				writes,
				occurrenceId: () => occurrenceRef.id,
				mintedApprovalId: () => mintedRef.id,
				executorInvocations,
				resolutions: () => approvalResults,
				producerOutcomes: () => producerOutcomes,
				consumerObservations: () => consumerObservations,
				mintedRequest: () => mintedRequestRef.value,
				admittedOccurrence: () => admittedOccurrenceRef.value,
				terminalAdmissionVerdicts: () => terminalAdmissionVerdicts,
				status,
			})
		const boundaryRow = (id: string, status?: RowStatus): C16Snapshot => {
			const snapshot = capture(status)
			boundaryRows.push({ id, snapshot })
			boundaryRowOrdinals.push(++captureSeq)
			return snapshot
		}
		onCommittedWrite = (write) => {
			// P1.3: NOT `TERMINAL_PHASES.has(phase)`. A settlement row is emitted
			// only for a SOURCE-MAPPED effective terminal-authority publication
			// that is bound to the occurrence the coordinator ACTUALLY admitted.
			const effective = effectiveSettlements(writes, occurrenceRef.id, admittedOccurrenceRef.value)
			if (effective.length === 0) return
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
		/**
		 * ACT-CLINEMM-OPD-01-C9-C2-C17 P1.1 CONSUMER: the SAME denied result as
		 * it is actually carried into the SECOND model request. The production
		 * field of `AgentMessage` is `content` (sdk/packages/shared/src/agent.ts
		 * :215-218), NOT `parts`. This observation is INDEPENDENT of the
		 * producer and NEVER creates/reorders the producer row.
		 */
		const captureConsumerObservation = (request: AgentModelRequest, requestIndex: number): void => {
			const messages = request.messages as unknown as Array<Record<string, unknown>>
			for (const msg of messages) {
				const content = (msg.content ?? []) as Array<Record<string, unknown>>
				if (!Array.isArray(content)) continue
				let matching = 0
				let last: Record<string, unknown> | undefined
				for (const part of content) {
					if (part.type !== "tool-result") continue
					if (part.toolCallId !== toolCallId) continue
					if (part.toolName !== "run_commands") continue
					matching += 1
					last = part
				}
				if (matching === 0 || last === undefined) continue
				const out = last.output as { error?: unknown } | undefined
				consumerObservations.push({
					toolCallId: String(last.toolCallId),
					toolName: String(last.toolName),
					isError: last.isError === true,
					...(typeof out?.error === "string" ? { outputError: out.error } : {}),
					...(typeof msg.id === "string" ? { messageId: msg.id } : {}),
					...(typeof msg.role === "string" ? { messageRole: msg.role } : {}),
					matchingParts: matching,
					requestIndex,
					captureSeq: ++captureSeq,
				})
			}
		}
		const model = new GatedScriptedModel(
			[commandStep(toolCallId, command), finishStep()],
			Promise.resolve(),
			(index, request) => {
				modelRequestCount = Math.max(modelRequestCount, index + 1)
				if (index >= 1) captureConsumerObservation(request, index)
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
				// P1.1: the tool identity the runtime ACTUALLY requested approval
				// for — the producer observation is correlated against THIS.
				const requestRecord = (request ?? {}) as {
					toolCallId?: unknown
					toolName?: unknown
					sessionId?: unknown
					iteration?: unknown
				}
				mintedRequestRef.value = {
					...(typeof requestRecord.toolCallId === "string" ? { toolCallId: requestRecord.toolCallId } : {}),
					...(typeof requestRecord.toolName === "string" ? { toolName: requestRecord.toolName } : {}),
				}
				try {
					const result = (await internals(controller).interactions.handleRequestToolApproval(request)) as {
						approved?: unknown
						reason?: unknown
						decision?: { kind?: unknown; reason?: unknown; source?: unknown }
					}
					// P1.2 FAIL-CLOSED: `result?.approved === true` mapped ABSENCE
					// and MALFORMED data to `false`. Require an ACTUAL boolean.
					if (typeof result?.approved !== "boolean") {
						malformedApprovals.push({
							approvedType: result?.approved === null ? "null" : typeof result?.approved,
							...(result?.approved === undefined ? {} : { approvedRaw: String(result?.approved) }),
							resolutionSeq: ++captureSeq,
						})
					} else {
						approvalResults.push({
							approved: result.approved,
							approvedType: "boolean",
							...(typeof result?.reason === "string" ? { reason: result.reason } : {}),
							...(typeof result?.decision?.kind === "string" ? { decisionKind: result.decision.kind } : {}),
							...(typeof result?.decision?.reason === "string"
								? { decisionReason: result.decision.reason }
								: {}),
							...(typeof result?.decision?.source === "string"
								? { decisionSource: result.decision.source }
								: {}),
							resolutionCount: approvalResults.length + 1,
							...(mintedRef.id !== undefined ? { approvalRequestId: mintedRef.id } : {}),
							...(typeof requestRecord.toolCallId === "string" ? { toolCallId: requestRecord.toolCallId } : {}),
							resolutionSeq: ++captureSeq,
						})
						boundaryRow("C16_NEG_04_NO_RESOLVED_CONSUMED")
					}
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
				// P1.3: the occurrence the coordinator ACTUALLY admitted. Only an
				// AUTHORIZED verdict binds the effective-settlement classifier;
				// an unauthorized terminal binds nothing.
				if (authorized) admittedOccurrenceRef.value = incomingOccurrence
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
			// ---------------------------------------------------------------
			// ACT-CLINEMM-OPD-01-C9-C2-C17 P1.1 — DENIED OUTCOME AT THE REAL
			// PRODUCER. Observed at the genuine `tool-finished` runtime event
			// BEFORE translation and BEFORE the unchanged fan-out below:
			//   sdk/packages/agents/src/agent-runtime.ts:14399-14427 —
			//   createMessage("tool", [{ type: "tool-result", toolCallId,
			//   toolName, output, isError }]) then `emit({ type:
			//   "tool-finished", snapshot, iteration, toolCall, message })`.
			// The event is forwarded UNCHANGED; nothing is manufactured,
			// mutated or reordered.
			// ---------------------------------------------------------------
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
				const eventToolName =
					typeof finished.toolCall?.toolName === "string" ? finished.toolCall.toolName : undefined
				const message = finished.message
				const content = Array.isArray(message?.content)
					? (message?.content as Array<Record<string, unknown>>)
					: []
				const toolResultParts = content.filter(
					(part) =>
						part?.type === "tool-result" &&
						part?.toolCallId === eventToolCallId &&
						part?.toolName === eventToolName,
				)
				// Correlate against the tool identity the runtime ACTUALLY asked
				// approval for (never the literal name alone), and against the
				// genuine run occurrence.
				const mintedTool = mintedRequestRef.value
				const correlated =
					mintedTool !== undefined &&
					eventToolCallId !== undefined &&
					eventToolName !== undefined &&
					eventToolCallId === mintedTool.toolCallId &&
					eventToolName === mintedTool.toolName &&
					message?.role === "tool" &&
					toolResultParts.length === 1 &&
					eventIteration === 1 &&
					eventRunId !== undefined &&
					eventRunId === occurrenceRef.id
				if (correlated) {
					const only = toolResultParts[0]
					const out = only.output as { error?: unknown } | undefined
					const rawReason = typeof out?.error === "string" ? out.error : undefined
					producerOutcomes.push({
						toolCallId: String(only.toolCallId),
						toolName: String(only.toolName),
						isError: only.isError === true,
						...(rawReason !== undefined ? { outputError: rawReason } : {}),
						...(eventRunId !== undefined ? { runId: eventRunId } : {}),
						iteration: eventIteration,
						...(typeof message?.id === "string" ? { messageId: message.id } : {}),
						...(typeof message?.role === "string" ? { messageRole: message.role } : {}),
						toolResultParts: toolResultParts.length,
						// sdk/packages/agents/src/agent-runtime.ts:13822 appends the
						// production TOOL_REJECTION_SUFFIX to the real reason.
						rejectionSuffixPresent: rawReason?.includes("NOT a tool or system failure.") === true,
						captureSeq: ++captureSeq,
					})
					if (!boundaryRows.some((r) => r.id === "C16_NEG_05_DENIED_OUTCOME")) {
						boundaryRow("C16_NEG_05_DENIED_OUTCOME")
					}
				}
			}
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
		// P1.3: the mint wait is REQUIRED and FAILS CLOSED.
		await requiredWait(() => pendingApprovalOwner(controller) !== undefined, "genuine approval mint", 600)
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

		// P1.3: these three waits are REQUIRED and FAIL CLOSED (recorded timeout).
		await requiredWait(() => terminalEvents.length > 0, "the ACTUAL terminal legacy event", 800)
		await requiredWait(() => terminalAdmissionVerdicts.length > 0, "the terminal admission verdict", 800)
		await requiredWait(
			() => effectiveSettlements(writes, occurrenceRef.id, admittedOccurrenceRef.value).length > 0,
			"the EFFECTIVE committed settlement",
			800,
		)
		await boundedDrain()
		boundaryContinuation = boundaryRows.some((row) => row.id === "C16_NEG_06_SAME_RUN_CONTINUATION")
		// ---------------------------------------------------------------
		// ACT-CLINEMM-OPD-01-C9-C2-C17 P1.3 — MEASURED WINDOW CLOSES HERE.
		// Raw evidence is FROZEN before cleanup so that cleanup (restoring the
		// delivery seam + `runtime.abort`) can never contribute a write, an
		// event or a terminal to the measured window.
		// ---------------------------------------------------------------
		const frozenWrites = writes.map((w) => ({ ...w }))
		const frozenTerminalEvents = terminalEvents.map((e) => ({ ...e }))
		const frozenVerdicts = terminalAdmissionVerdicts.map((v) => ({ ...v }))
		const frozenProducer = producerOutcomes.map((p) => ({ ...p }))
		const frozenConsumers = consumerObservations.map((c) => ({ ...c }))
		const frozenApprovals = approvalResults.map((a) => ({ ...a }))
		const frozenMalformed = malformedApprovals.map((m) => ({ ...m }))
		const frozenAdmissions = executorAdmissions.map((a) => ({ ...a }))
		const frozenExecutorCount = executorInvocations()
		const frozenDispatch = {
			start: sessionHostDouble.start.mock.calls.length,
			send: sessionHostDouble.send.mock.calls.length,
		}
		const frozenAuthority = authority(controller)
		const frozenOccurrence = occurrenceRef.id
		const frozenAdmittedOccurrence = admittedOccurrenceRef.value
		const frozenRunId = occurrenceRef.id
		const frozenEffective = effectiveSettlements(frozenWrites, frozenRunId, frozenAdmittedOccurrence)
		const frozenRoster = { rows: boundaryRows.map((r) => ({ id: r.id, snapshot: r.snapshot })), rawOrdinals: [...boundaryRowOrdinals] }

		// ---- CLEANUP (outside the measured window) ----
		sessionHostDouble.deliver = ORIGINAL_DELIVER
		runtime.abort("opd01c9c2c16 qualification trace complete")
		await boundedDrain()
		void runPromise.catch(() => undefined)

		return {
			runId: frozenRunId,
			activeSessionId: actualSessionId as string,
			approvalRequestId: mintedRef.id,
			preActivation: frozenRoster.rows.find((r) => r.id === "C16_NEG_00_PRE_ACTIVATION")!.snapshot,
			activated: frozenRoster.rows.find((r) => r.id === "C16_NEG_01_ACTIVATED")!.snapshot,
			postEmission,
			postMint,
			approvalBoundaryStatus,
			executorInvocations: frozenExecutorCount,
			registeredListeners: registeredListeners(),
			authorityListenerCount: authorityListeners(),
			listenerSources: [...sessionHostDouble.state.listenerSources],
			emittedStart: frozenRunId === "" ? 0 : emittedStartFor(frozenRunId),
			fanoutInvocations: frozenRunId === "" ? 0 : fanoutInvocationsFor(frozenRunId),
			authorityDeliveries: frozenRunId === "" ? 0 : authorityDeliveriesFor(frozenRunId),
			coordinatorAuthorityEntries,
			coordinatorEntriesOutsideFanout,
			resolvedApproval,
			approvalRejection,
			deniedOutcomes: frozenProducer,
			consumerObservations: frozenConsumers,
			boundaryRows: frozenRoster.rows,
			roster: validateChronologicalRoster(frozenRoster),
			rawOrdinals: [...frozenRoster.rawOrdinals],
			timeouts: [...timeouts],
			completed: timeouts.length === 0,
			raw: {
				runId: frozenRunId,
				activeSessionId: actualSessionId,
				approvalRequestId: mintedRef.id,
				toolCallId,
				initialSessionDispatch: hostDispatchBefore,
				postDecisionSessionDispatch: hostDispatchAfter,
				finalSessionDispatch: frozenDispatch,
				runStatus,
				terminalEvents: frozenTerminalEvents,
				settlementWrites: frozenWrites.filter((w) => TERMINAL_PHASES.has(w.phase)),
				effectiveSettlements: frozenEffective,
				committedWrites: frozenWrites,
				executorAdmissions: frozenAdmissions,
				terminalAdmissionVerdicts: frozenVerdicts,
				approvalResults: frozenApprovals,
				malformedApprovals: frozenMalformed,
				approvalRejection,
				producerOutcomes: frozenProducer,
				consumerObservations: frozenConsumers,
				modelRequestCount,
				boundaryIdsCaptured: frozenRoster.rows.map((row) => row.id),
				continuationBoundaryCaptured: boundaryContinuation,
				postSettlementCaptured: frozenEffective.length > 0,
				conservedOwnerRunId: frozenAuthority.ownerRunId,
				conservedGeneration: frozenAuthority.generation,
				conservedPendingStart: frozenAuthority.pendingStart,
				admittedTerminalOccurrence: frozenAdmittedOccurrence,
				timeouts: [...timeouts],
			},
			terminalAdmissionVerdicts: frozenVerdicts,
			terminalEvents: frozenTerminalEvents,
			writes: frozenWrites,
			executorAdmissions: frozenAdmissions,
			runStatus,
			modelRequestCount,
		}
	} catch (error) {
		if (error instanceof C16RequiredWaitTimeout) {
			// P1.3 FAIL CLOSED: record the timeout and surface a clearly
			// incomplete trace rather than continuing as if the wait passed.
			timeouts.push(error.what)
			throw error
		}
		throw error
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

		// ---- P1.3 FAIL CLOSED: no required wait may have timed out. ----
		expect(r.timeouts).toEqual([])
		expect(r.completed).toBe(true)

		// ---- P1.3 CHRONOLOGICAL, DUPLICATE-AWARE ROSTER ----
		expect(r.roster.problem).toBeUndefined()
		expect(r.roster.ok).toBe(true)
		expect(r.boundaryRows.map((row) => row.id)).toEqual([...C16_ROSTER_ORDER])
		expect(r.boundaryRows).toHaveLength(C16_ROSTER_ORDER.length)
		expect(new Set(r.boundaryRows.map((row) => row.id)).size).toBe(C16_ROSTER_ORDER.length)

		expect(r.postEmission.ownerBound).toBe(true)
		expect(r.postEmission.ownerOcc).toBe(RUN_OCC)
		expect(r.postEmission.approvalSlot).toBe(0)
		expect(r.approvalBoundaryStatus).toBe("REACHED")
		expect(typeof r.approvalRequestId).toBe("string")
		expect(r.postMint?.approvalSlot).toBe(APV_OCC)

		// ---- P1.2 EXPLICIT BOOLEAN RESOLUTION (never truthiness) ----
		expect(r.approvalRejection).toBeUndefined()
		expect(r.resolvedApproval).toBeDefined()
		expect(r.resolvedApproval?.approvedType).toBe("boolean")
		expect(r.resolvedApproval?.approved).toBe(false)
		expect(r.resolvedApproval?.resolutionCount).toBe(1)
		expect(r.raw.approvalResults).toHaveLength(1)
		expect(r.raw.malformedApprovals).toHaveLength(0)
		// the real, source-mapped denial reason, correlated to the live slot
		expect(typeof r.resolvedApproval?.reason).toBe("string")
		expect(r.resolvedApproval?.approvalRequestId).toBe(r.approvalRequestId)
		expect(r.resolvedApproval?.toolCallId).toBe(r.raw.toolCallId)

		// ---- P1.1 PRODUCER: genuine tool-finished denied outcome ----
		expect(r.deniedOutcomes).toHaveLength(1)
		const producer = r.deniedOutcomes[0]
		expect(producer.toolCallId).toBe(r.raw.toolCallId)
		expect(producer.toolName).toBe("run_commands")
		expect(producer.isError).toBe(true)
		expect(producer.iteration).toBe(1)
		expect(producer.runId).toBe(r.runId)
		expect(producer.messageRole).toBe("tool")
		expect(producer.toolResultParts).toBe(1)
		expect(producer.rejectionSuffixPresent).toBe(true)
		expect(typeof producer.outputError).toBe("string")
		expect(producer.outputError).toContain(r.resolvedApproval?.reason as string)

		// ---- P1.1 CONSUMER: the SAME result in the NEXT request's content ----
		expect(r.consumerObservations).toHaveLength(1)
		const consumer = r.consumerObservations[0]
		expect(consumer.toolCallId).toBe(producer.toolCallId)
		expect(consumer.toolName).toBe(producer.toolName)
		expect(consumer.isError).toBe(true)
		expect(consumer.messageRole).toBe("tool")
		expect(consumer.messageId).toBe(producer.messageId)
		expect(consumer.matchingParts).toBe(1)
		expect(consumer.requestIndex).toBe(1)
		expect(consumer.outputError).toBe(producer.outputError)
		// ORDER: producer before the row-06 continuation callback, consumer after.
		const seqOfRow = (id: string): number => r.rawOrdinals[r.boundaryRows.findIndex((row) => row.id === id)]
		expect(producer.captureSeq).toBeLessThan(seqOfRow("C16_NEG_06_SAME_RUN_CONTINUATION"))
		expect(seqOfRow("C16_NEG_06_SAME_RUN_CONTINUATION")).toBeLessThan(consumer.captureSeq)

		// ---- zero execution, conserved authority/dispatch ----
		expect(r.executorInvocations).toBe(0)
		expect(r.executorAdmissions).toHaveLength(0)
		expect(r.raw.executorAdmissions).toHaveLength(0)
		expect(r.raw.finalSessionDispatch).toEqual(r.raw.initialSessionDispatch)
		expect(r.raw.conservedOwnerRunId).toBe(r.runId)
		expect(r.raw.conservedGeneration).toBe(2)
		expect(r.raw.conservedPendingStart).toBe(false)

		expect(r.boundaryRows.some((row) => row.id === "C16_NEG_06_SAME_RUN_CONTINUATION")).toBe(true)

		expect(r.terminalEvents).toHaveLength(1)
		expect(r.terminalAdmissionVerdicts).toHaveLength(1)
		expect(r.terminalAdmissionVerdicts[0].authorized).toBe(true)
		expect(r.terminalAdmissionVerdicts[0].incomingOccurrence).toBe(r.runId)

		// ---- P1.3 SOURCE-MAPPED EFFECTIVE SETTLEMENT (not phase-only) ----
		const effective = effectiveSettlements(r.writes, r.runId, r.raw.admittedTerminalOccurrence as string)
		expect(effective).toHaveLength(1)
		expect(effective[0].branch).toBe("ordinary-awaiting-followup")
		expect(effective[0].writer).toBe("session-event-turn-complete-resumable-straggler-preserve")
		expect(effective[0].phase).toBe("awaiting_followup")
		// An ordinary awaiting_followup publication carries NO pauseReason; its
		// absence is recorded explicitly and never invented.
		expect(effective[0].pauseReasonAbsent).toBe(true)
		expect(settlementWrites(r.writes)).toHaveLength(1)
		expect(r.runStatus).toBe("completed")
	})
})
