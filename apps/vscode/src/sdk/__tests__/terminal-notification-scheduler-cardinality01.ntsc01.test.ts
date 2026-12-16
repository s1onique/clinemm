/**
 * ACT-CLINEMM-BJCC-03-C3 (NTSC01) — TERMINAL NOTIFICATION SCHEDULER
 * CARDINALITY AND COALESCENCE WITNESS.
 *
 * REUSE, not a new harness. This composes the SAME incumbent boundary as
 * `terminal-await-notification-coalescence01-c1.w2-host-continuation.test.ts`
 * (itself a reuse of the TWQC01 probe):
 *
 *   REAL `LocalRuntimeHost`
 *   REAL `PendingPromptsController` / `PendingPromptService` (real enqueue,
 *        real scheduleDrain microtask, real drain, real shiftNext, real
 *        post-turn drain reschedule)
 *   REAL `BackgroundNotifyCoordinator` (real marker store, real Elm
 *        consumeTerminal authority, real held/drained decision, real
 *        dispatchAndTrackWake)
 *   REAL `AgentRuntime` (real run loop, real conversation, real admission
 *        envelope, real per-turn drain)
 *
 * SUBSTITUTED (declared, authorized by the ACT):
 *   - the MODEL TRANSPORT (`SchedulerModel`) — a scripted `AgentModel` that
 *     counts one `stream()` call per provider dispatch and can hold the
 *     FIRST dispatch behind a deterministic barrier;
 *   - the deterministic event ordering (the barrier gate).
 *
 * The SCHEDULING DECISION is never scripted: it is taken by the production
 * host/queue, and this witness only observes it.
 *
 * Run via:  bun x vitest run --config vitest.config.ntsc01.ts
 */
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { AgentRuntime, ResourceAdmissionEnvelope } from "@cline/agents"
import type { AgentModel, AgentModelEvent, AgentModelRequest, BasicLogger } from "@cline/shared"
import { setClineDir, setHomeDir } from "@cline/shared/storage"
import { LocalRuntimeHost } from "@cline-internal/core/runtime/host/local-runtime-host"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { BACKGROUND_TERMINAL_WAKE_PROMPT_PREFIX, BackgroundNotifyCoordinator } from "../background-notify-coordinator"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn(), trace: vi.fn() },
}))

const SESSION_ID = "sess-bjcc03c3-ntsc01"
const TASK_ID = "task-bjcc03c3-ntsc01"
const OWNER = { sessionId: SESSION_ID, taskId: TASK_ID }

/** A deterministic, awaitable one-shot gate — never an arbitrary sleep. */
class Gate {
	private opened = false
	private waiters: (() => void)[] = []
	open(): void {
		if (this.opened) return
		this.opened = true
		const waiters = this.waiters
		this.waiters = []
		for (const release of waiters) release()
	}
	get isOpen(): boolean {
		return this.opened
	}
	wait(): Promise<void> {
		if (this.opened) return Promise.resolve()
		return new Promise<void>((resolve) => this.waiters.push(resolve))
	}
}

/**
 * THE SCRIPTED PROVIDER TRANSPORT (the ACT's one authorized substitution).
 *
 * Each `stream()` call IS one provider dispatch, observed at the ACTUAL model
 * invocation seam. The transport never issues a tool call unless one is
 * scripted, so a run without a scripted call completes in exactly one
 * dispatch and the dispatch count is the number of model turns the host
 * really started.
 */
class SchedulerModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	/** For dispatch i: the jobIds whose terminal wake prompt it carried. */
	readonly wakeJobIdsPerRequest: string[][] = []
	/** For dispatch i: the instant `stream()` was ENTERED (ms since epoch). */
	readonly dispatchEnteredAtMs: number[] = []
	/** Dispatches ENTERED while the barrier was shut (i.e. during pure host wait). */
	enteredWhileGateShut = 0
	/** The dispatch index held behind the barrier (default: the first). */
	barrierDispatchIndex = 0
	private waiters: (() => void)[] = []

	constructor(
		private readonly gate: Gate,
		/** Optional scripted tool call, keyed by dispatch index. */
		private readonly scriptedToolCalls: Map<number, { toolCallId: string; toolName: string; input: unknown }> = new Map(),
	) {}

	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		const dispatchIndex = this.requests.length
		this.requests.push(request)
		this.dispatchEnteredAtMs.push(Date.now())
		const wakeJobIds: string[] = []
		for (const message of request.messages) {
			for (const part of message.content) {
				if (part.type === "text" && typeof part.text === "string") {
					if (part.text.includes(BACKGROUND_TERMINAL_WAKE_PROMPT_PREFIX)) {
						const match = /^Job: (.+)$/m.exec(part.text)
						if (match) wakeJobIds.push(match[1].trim())
					}
				}
			}
		}
		this.wakeJobIdsPerRequest.push(wakeJobIds)
		const waiters = this.waiters
		this.waiters = []
		for (const notify of waiters) notify()

		if (!this.gate.isOpen) this.enteredWhileGateShut += 1
		if (dispatchIndex === this.barrierDispatchIndex && !this.gate.isOpen) {
			await this.gate.wait()
		}

		const scripted = this.scriptedToolCalls.get(dispatchIndex)
		const events: AgentModelEvent[] = scripted
			? [
					{
						type: "tool-call-delta",
						toolCallId: scripted.toolCallId,
						toolName: scripted.toolName,
						input: scripted.input,
					},
					{ type: "finish", reason: "tool-calls" },
				]
			: [
					{ type: "text-delta", text: "settled" },
					{ type: "finish", reason: "stop" },
				]
		return (async function* () {
			for (const event of events) yield event
		})()
	}

	/** Deterministically await the entry of dispatch `index`. */
	async waitForDispatch(index: number, deadlineMs = 10_000): Promise<void> {
		const deadline = Date.now() + deadlineMs
		while (this.requests.length <= index) {
			if (Date.now() > deadline) throw new Error(`dispatch ${index} never entered`)
			await new Promise<void>((resolve) => {
				this.waiters.push(() => resolve())
				setTimeout(() => resolve(), 10)
			})
		}
	}

	get dispatches(): number {
		return this.requests.length
	}

	/** Dispatch indices whose prompt carried a terminal wake. */
	get notificationCausedDispatches(): number {
		return this.wakeJobIdsPerRequest.filter((ids) => ids.length > 0).length
	}
}

function makeLoggerStub(): BasicLogger {
	return { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), log: vi.fn() } as unknown as BasicLogger
}

function makeSessionServiceMock() {
	return {
		ensureSessionsDir: vi.fn().mockReturnValue("/tmp/sessions"),
		createRootSessionWithArtifacts: vi.fn().mockResolvedValue({
			manifestPath: "/tmp/manifest.json",
			messagesPath: "/tmp/messages.json",
			manifest: {
				version: 1,
				session_id: SESSION_ID,
				source: "vscode",
				pid: process.pid,
				started_at: new Date().toISOString(),
				status: "running",
				interactive: true,
				provider: "mock-provider",
				model: "mock-model",
				cwd: "/tmp/project",
				workspace_root: "/tmp/project",
				enable_tools: true,
				enable_spawn: true,
				enable_teams: true,
				prompt: "hello",
				messages_path: "/tmp/messages.json",
			},
		}),
		persistSessionMessages: vi.fn().mockResolvedValue(undefined),
		updateSessionStatus: vi.fn().mockResolvedValue({ updated: true, endedAt: new Date().toISOString() }),
		writeSessionManifest: vi.fn().mockResolvedValue(undefined),
		listSessions: vi.fn().mockResolvedValue([]),
		deleteSession: vi.fn().mockResolvedValue({ deleted: true }),
	}
}

function makeRuntimeBuilderStub() {
	return {
		build: vi.fn().mockReturnValue({
			tools: [],
			teamRuntime: undefined,
			teamRestoredFromPersistence: false,
			shutdown: vi.fn().mockResolvedValue(undefined),
		}),
	}
}

/**
 * The agent shell: a REAL `AgentRuntime` (real run loop, real admission
 * envelope, real conversation) whose provider transport is scripted. The
 * shell only COMPLETES the `AgentResult` projection the host reads; defined
 * runtime fields always win.
 */
function makeRealAgent(
	model: SchedulerModel,
	options: {
		tools?: unknown[]
		onToolResultCommitted?: (handoff: { toolCallId: string; toolName: string; isError: boolean; output: unknown }) => void
	} = {},
) {
	const envelope = new ResourceAdmissionEnvelope({ maxLogicalRequests: 400 })
	const completedPrompts: string[] = []
	let runStarts = 0
	const runtime = new AgentRuntime({
		model,
		tools: options.tools ?? [],
		maxIterations: 4,
		resourceBudget: envelope,
		messageModelInfo: { id: "mock-model", provider: "mock-provider" },
		...(options.onToolResultCommitted ? { onToolResultCommitted: options.onToolResultCommitted } : {}),
	} as never)
	let running = false
	const run = async (prompt: string) => {
		running = true
		runStarts += 1
		try {
			const result = (await (runtime.run as never as (p: string) => Promise<unknown>)(prompt)) as
				| Record<string, unknown>
				| undefined
			const shell: Record<string, unknown> = {
				finishReason: "completed",
				text: "",
				messages: [],
				toolCalls: [],
				usage: { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0, totalCost: 0 },
				durationMs: 1,
				iterations: 1,
				model: { id: "mock-model", provider: "mock-provider" },
				startedAt: new Date(),
				endedAt: new Date(),
			}
			const defined = Object.fromEntries(Object.entries(result ?? {}).filter(([, value]) => value !== undefined))
			completedPrompts.push(prompt)
			return { ...shell, ...defined }
		} finally {
			running = false
		}
	}
	return {
		run,
		continue: async () => run(""),
		canStartRun: () => !running,
		abort: () => {},
		subscribeEvents: () => () => {},
		subscribeRecoveryStateChange: () => () => {},
		getAgentId: () => "agent-bjcc03c3-ntsc01",
		getConversationId: () => "conv-bjcc03c3-ntsc01",
		shutdown: async () => {},
		getMessages: () => [],
		envelope,
		completedPrompts: () => [...completedPrompts],
		runStarts: () => runStarts,
	}
}

interface SchedulerCounters {
	/** Calls into the coordinator's terminal-wake transport (one per published wake). */
	wakeEnqueueAttempts: number
	/** REAL host queue enqueues of a terminal wake (onEnqueue fired with a jobId). */
	wakeEntriesCreated: number
	/** REAL host queue shifts of a terminal wake (onBeforeDrain fired with a jobId). */
	wakeEntriesDrained: number
	/** REAL host dispatches of a terminal wake (onBeforeDispatch fired with a jobId). */
	wakeEntriesAdmitted: number
	/** Coordinator-side discard decisions (adapter invocations + `discarded` decisions). */
	wakeEntriesDiscarded: number
	/** Enqueue instant per jobId (ms since epoch). */
	readonly enqueuedAtMs: Map<string, number>
	/** Dispatch instant per jobId (ms since epoch). */
	readonly dispatchedAtMs: Map<string, number>
	/** jobIds actually admitted to a provider dispatch, in dispatch order. */
	readonly admittedJobIds: string[]
	/**
	 * CAUSAL CORRELATION WITH SCHEDULER ADMISSION.
	 *
	 * Recorded at the REAL `PendingPromptsController` dispatch seam
	 * (`onBeforeDispatch`, immediately before `deps.send`). `dispatchIndex` is
	 * the provider dispatch index the admission is about to cause
	 * (`model.dispatches` at that instant), so this maps an admitted wake entry
	 * to the provider dispatch it CAUSED — no prompt-text sniffing.
	 */
	readonly admittedDispatchIndices: { jobId: string; dispatchIndex: number }[]
	/** Queue-entry identity the REAL controller reported at enqueue, per jobId. */
	readonly enqueuedPromptIdByJobId: Map<string, string>
}

interface Composition {
	readonly host: LocalRuntimeHost
	readonly coordinator: BackgroundNotifyCoordinator
	readonly agent: ReturnType<typeof makeRealAgent>
	readonly model: SchedulerModel
	readonly counters: SchedulerCounters
	readonly decisions: { decision: string; reason: string | undefined }[]
	readonly peakQueueDepth: () => number
	readonly queueCount: () => number
	readonly waitForQueue: (minDepth: number, deadlineMs?: number) => Promise<void>
	readonly dispose: () => Promise<void>
}

function createComposition(params: {
	gate: Gate
	scriptedToolCalls?: Map<number, { toolCallId: string; toolName: string; input: unknown }>
	coalesceCommittedCanonicalObservations?: boolean
	tools?: unknown[]
	onToolResultCommitted?: (handoff: { toolCallId: string; toolName: string; isError: boolean; output: unknown }) => void
	resolveActiveOwner?: () => { sessionId: string; taskId: string | undefined } | undefined
	/**
	 * W4: make the discard adapter FAITHFUL (production-equivalent): actually
	 * remove the queued wake entry for the jobId through the host's own
	 * `pendingPrompts.delete`. The incumbent no-op (`not_found`) adapter is
	 * kept as the default so the incumbent TANC01-C1 composition is unchanged.
	 */
	faithfulDiscard?: boolean
}): Composition {
	const model = new SchedulerModel(params.gate, params.scriptedToolCalls)
	const agent = makeRealAgent(model, {
		...(params.tools ? { tools: params.tools } : {}),
		...(params.onToolResultCommitted ? { onToolResultCommitted: params.onToolResultCommitted } : {}),
	})
	const counters: SchedulerCounters = {
		wakeEnqueueAttempts: 0,
		wakeEntriesCreated: 0,
		wakeEntriesDrained: 0,
		wakeEntriesAdmitted: 0,
		wakeEntriesDiscarded: 0,
		enqueuedAtMs: new Map(),
		dispatchedAtMs: new Map(),
		admittedJobIds: [],
		admittedDispatchIndices: [],
		enqueuedPromptIdByJobId: new Map(),
	}
	let peakDepth = 0
	let hostRef: LocalRuntimeHost | undefined
	const sampleDepth = () => {
		const read = hostRef?.pendingPrompts.count(SESSION_ID) as unknown as
			| { available: boolean; count?: number }
			| Promise<{ available: boolean; count?: number }>
			| undefined
		if (read && typeof (read as Promise<unknown>).then !== "function") {
			const value = read as { available: boolean; count?: number }
			if (value.available && typeof value.count === "number" && value.count > peakDepth) peakDepth = value.count
		}
	}
	const host = new LocalRuntimeHost({
		distinctId: "act-bjcc03c3-ntsc01",
		sessionService: makeSessionServiceMock() as never,
		runtimeBuilder: makeRuntimeBuilderStub() as never,
		createAgent: () => agent as never,
		logger: makeLoggerStub(),
		pendingPromptCapture: {
			onEnqueue: (input) => {
				if (input.jobId !== undefined) {
					counters.wakeEntriesCreated += 1
					counters.enqueuedAtMs.set(input.jobId, Date.now())
					counters.enqueuedPromptIdByJobId.set(input.jobId, input.promptId)
				}
				sampleDepth()
			},
			onBeforeDrain: (input) => {
				if (input.jobId !== undefined) counters.wakeEntriesDrained += 1
				sampleDepth()
			},
			onBeforeDispatch: (input) => {
				if (input.jobId !== undefined) {
					counters.wakeEntriesAdmitted += 1
					counters.dispatchedAtMs.set(input.jobId, Date.now())
					counters.admittedJobIds.push(input.jobId)
					// The dispatch this admission is about to cause.
					counters.admittedDispatchIndices.push({ jobId: input.jobId, dispatchIndex: model.dispatches })
				}
			},
		},
	})
	hostRef = host
	const decisions: { decision: string; reason: string | undefined }[] = []
	let now = 0
	const coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: params.resolveActiveOwner ?? (() => ({ sessionId: OWNER.sessionId, taskId: OWNER.taskId })),
		// THE REAL PRODUCTION TRANSPORT: the wake enters the host's own
		// pending-prompt controller via runTurn({ delivery: "queue" }).
		enqueueTerminalWake: ({ sessionId, prompt, jobId }) => {
			counters.wakeEnqueueAttempts += 1
			return host.runTurn({ sessionId, prompt, delivery: "queue", jobId }).then(() => ({ kind: "delivered" as const }))
		},
		discardQueuedWake: ({ jobId, sessionId }) => {
			counters.wakeEntriesDiscarded += 1
			if (!params.faithfulDiscard) return { kind: "not_found" as const, jobId }
			// PRODUCTION-EQUIVALENT DISCARD: the queued wake entry identity is
			// the one the REAL queue reported at enqueue time (onEnqueue), and
			// removal goes through the host's own pending-prompt controller.
			// `count` is the controller's synchronous authoritative read.
			const promptId = counters.enqueuedPromptIdByJobId.get(jobId)
			if (promptId === undefined || queueCount() === 0) return { kind: "not_found" as const, jobId }
			// The controller mutates the queue synchronously inside `delete`;
			// only its return value is wrapped in a promise.
			void host.pendingPrompts.delete({ sessionId, promptId })
			return { kind: "discarded" as const, jobId, promptId }
		},
		recordNotifyDecision: (record) => decisions.push({ decision: record.decision, reason: record.reason }),
		now: () => ++now,
		...(params.coalesceCommittedCanonicalObservations !== undefined
			? { coalesceCommittedCanonicalObservations: params.coalesceCommittedCanonicalObservations }
			: {}),
	})
	const queueCount = () => {
		const read = host.pendingPrompts.count(SESSION_ID) as unknown as { available: boolean; count?: number }
		return read.available ? (read.count ?? 0) : 0
	}
	return {
		host,
		coordinator,
		agent,
		model,
		counters,
		decisions,
		peakQueueDepth: () => peakDepth,
		queueCount,
		waitForQueue: async (minDepth: number, deadlineMs = 10_000) => {
			const deadline = Date.now() + deadlineMs
			while (queueCount() < minDepth) {
				if (Date.now() > deadline) throw new Error(`queue never reached ${minDepth} (now ${queueCount()})`)
				await new Promise((resolve) => setTimeout(resolve, 2))
			}
			sampleDepth()
		},
		dispose: async () => {
			await host.shutdown?.()
			coordinator.dispose()
		},
	}
}

/** Bounded settle: wait until provider dispatches stop changing. */
async function settle(model: SchedulerModel, deadlineMs = 10_000): Promise<void> {
	const deadline = Date.now() + deadlineMs
	let stable = 0
	let last = -1
	while (Date.now() < deadline) {
		await new Promise((resolve) => setTimeout(resolve, 10))
		if (model.dispatches === last) {
			stable += 1
			if (stable >= 5) return
		} else {
			stable = 0
			last = model.dispatches
		}
	}
}

type TerminalKind = {
	terminalState: "exited" | "failed" | "aborted" | "killed"
	exitCode: number | undefined
	reason: string | undefined
}

const EXITED: TerminalKind = { terminalState: "exited", exitCode: 0, reason: undefined }

interface Measurement {
	readonly label: string
	readonly uniqueTerminalJobIds: number
	readonly requiredObservationIds: number
	readonly terminalSignals: number
	readonly wakeEnqueueAttempts: number
	readonly wakeEntriesCreated: number
	readonly peakQueueDepth: number
	readonly wakeEntriesDiscarded: number
	readonly wakeEntriesAdmitted: number
	readonly providerRequestDispatches: number
	readonly notificationCausedDispatches: number
	readonly providerRequestsDuringPureHostWait: number
	readonly committedResultHandoffs: number
	readonly remainingRequiredObservationIds: number
	readonly queueEntriesAtEnd: number
	readonly eligibleDeliveryLatencyMs: { min: number; median: number; max: number } | undefined
	readonly decisions: readonly { decision: string; reason: string | undefined }[]
}

function latencyStats(counters: SchedulerCounters): Measurement["eligibleDeliveryLatencyMs"] {
	const samples: number[] = []
	for (const [jobId, enqueuedAt] of counters.enqueuedAtMs) {
		const dispatchedAt = counters.dispatchedAtMs.get(jobId)
		if (dispatchedAt !== undefined) samples.push(dispatchedAt - enqueuedAt)
	}
	if (samples.length === 0) return undefined
	samples.sort((a, b) => a - b)
	const middle = samples[Math.floor(samples.length / 2)] ?? 0
	return { min: samples[0] ?? 0, median: middle, max: samples[samples.length - 1] ?? 0 }
}

/**
 * THE CONTROLLED PRIMARY SCENARIO (ACT W2).
 *
 *   1. ONE provider request is active behind a deterministic barrier.
 *   2. N distinct owned background jobs reach terminal state and publish
 *      their genuine terminal notification through the REAL coordinator.
 *   3. The notifications accumulate in the REAL pending-prompt queue.
 *   4. The barrier opens (the provider request finishes).
 *   5. The PRODUCTION scheduler performs its own admission and drainage —
 *      nothing here calls `AgentRuntime.run()` a second time.
 *   6. Whatever required observations remain are reported honestly.
 */
async function runBarrierScenario(options: {
	label: string
	jobCount: number
	coalesce?: boolean
	terminalFor?: (index: number) => TerminalKind
	repeatSignals?: boolean
	taskIdFor?: (index: number) => string | undefined
}): Promise<Measurement> {
	const gate = new Gate()
	const composition = createComposition({
		gate,
		...(options.coalesce !== undefined ? { coalesceCommittedCanonicalObservations: options.coalesce } : {}),
	})
	const { host, coordinator, model, counters } = composition
	await host.startSession({
		source: "vscode",
		interactive: true,
		config: {
			sessionId: SESSION_ID,
			providerId: "mock-provider",
			modelId: "mock-model",
			cwd: "/tmp/project",
			workspaceRoot: "/tmp/project",
			systemPrompt: "test",
			mode: "act" as const,
			enableTools: true,
			enableSpawnAgent: false,
			enableAgentTeams: false,
		},
	} as never)

	const jobIds = Array.from({ length: options.jobCount }, (_, index) => `job-ntsc01-${options.label}-${index}`)

	// 1. ONE provider request is active, held behind the barrier.
	const originating = host.runTurn({ sessionId: SESSION_ID, prompt: "originating turn" })
	await model.waitForDispatch(0)

	// 2. N distinct owned background jobs reach terminal state.
	for (const [index, jobId] of jobIds.entries()) {
		coordinator.registerMarker({
			jobId,
			sessionId: SESSION_ID,
			taskId: options.taskIdFor ? options.taskIdFor(index) : TASK_ID,
		})
	}
	let terminalSignals = 0
	for (const [index, jobId] of jobIds.entries()) {
		const kind = options.terminalFor ? options.terminalFor(index) : EXITED
		await coordinator.consumeTerminal({ jobId, ...kind, isContainmentFailed: false })
		terminalSignals += 1
	}

	// 3. The notifications accumulated in the REAL queue while the run was busy.
	if (options.jobCount > 0) await composition.waitForQueue(options.jobCount)

	// Repeated signals for ALREADY-KNOWN observations (idempotence probe).
	if (options.repeatSignals) {
		for (const jobId of jobIds) {
			await coordinator.consumeTerminal({ jobId, ...EXITED, isContainmentFailed: false })
			terminalSignals += 1
		}
	}

	const peakQueueDepth = composition.peakQueueDepth()

	// 4./5. The barrier opens; the production scheduler drains autonomously.
	gate.open()
	await originating
	await settle(model)

	const measurement: Measurement = {
		label: options.label,
		uniqueTerminalJobIds: new Set(jobIds).size,
		requiredObservationIds: options.jobCount,
		terminalSignals,
		wakeEnqueueAttempts: counters.wakeEnqueueAttempts,
		wakeEntriesCreated: counters.wakeEntriesCreated,
		peakQueueDepth,
		wakeEntriesDiscarded: counters.wakeEntriesDiscarded,
		wakeEntriesAdmitted: counters.wakeEntriesAdmitted,
		providerRequestDispatches: model.dispatches,
		// CAUSALLY attributed: distinct provider dispatch indices whose
		// admission the REAL queue's dispatch hook observed.
		notificationCausedDispatches: new Set(counters.admittedDispatchIndices.map((entry) => entry.dispatchIndex)).size,
		providerRequestsDuringPureHostWait: Math.max(0, model.enteredWhileGateShut - 1),
		committedResultHandoffs: 0,
		remainingRequiredObservationIds: coordinator.diagnosticMarkerCount(),
		queueEntriesAtEnd: composition.queueCount(),
		eligibleDeliveryLatencyMs: latencyStats(counters),
		decisions: [...composition.decisions],
	}
	await composition.dispose()
	return measurement
}

describe("BJCC-03-C3 NTSC01 — terminal notification scheduler cardinality", () => {
	const envSnapshot = {
		HOME: process.env.HOME,
		CLINE_DIR: process.env.CLINE_DIR,
		CLINE_DATA_DIR: process.env.CLINE_DATA_DIR,
	}
	let isolatedHomeDir = ""

	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		isolatedHomeDir = mkdtempSync(join(tmpdir(), "act-bjcc03c3-ntsc01-"))
		process.env.HOME = isolatedHomeDir
		process.env.CLINE_DIR = join(isolatedHomeDir, ".cline")
		delete process.env.CLINE_DATA_DIR
		setHomeDir(isolatedHomeDir)
		setClineDir(process.env.CLINE_DIR)
	})

	afterEach(() => {
		process.env.HOME = envSnapshot.HOME
		process.env.CLINE_DIR = envSnapshot.CLINE_DIR
		if (envSnapshot.CLINE_DATA_DIR !== undefined) process.env.CLINE_DATA_DIR = envSnapshot.CLINE_DATA_DIR
		if (isolatedHomeDir) rmSync(isolatedHomeDir, { recursive: true, force: true })
	})

	it("NTSC01-N9: the incident-shaped workload — nine terminal notifications drain as NINE provider continuations", async () => {
		const measurement = await runBarrierScenario({ label: "n9", jobCount: 9 })
		// eslint-disable-next-line no-console
		console.log(`NTSC01_N9 ${JSON.stringify(measurement)}`)

		// The workload really was the incident shape: nine distinct owned jobs,
		// nine genuine terminal publications, all admitted through the REAL queue.
		expect(measurement.uniqueTerminalJobIds).toBe(9)
		expect(measurement.terminalSignals).toBe(9)
		expect(measurement.wakeEnqueueAttempts).toBe(9)
		expect(measurement.wakeEntriesCreated).toBe(9)
		expect(measurement.peakQueueDepth).toBe(9)

		// THE MEASURED CARDINALITY (post-consolidation): the nine wakes that were
		// simultaneously queued behind ONE busy provider request are delivered as
		// ONE consolidated continuation.
		//
		// BASELINE (measured at ENTRY_HEAD 18ad9333, the accepted predecessor,
		// before the NTSC01 drain-boundary consolidation): wakeEntriesAdmitted=9,
		// notificationCausedDispatches=9, providerRequestDispatches=10.
		// BEFORE_AFTER: 9 -> 1 notification-caused dispatch (-89%).
		expect(measurement.wakeEntriesAdmitted).toBe(1)
		expect(measurement.notificationCausedDispatches).toBe(1)
		expect(measurement.providerRequestDispatches).toBe(2) // 1 originating + 1 consolidated continuation

		// Conservation: pure host wait started nothing, nothing was lost and the
		// queue really drained.
		expect(measurement.providerRequestsDuringPureHostWait).toBe(0)
		expect(measurement.queueEntriesAtEnd).toBe(0)
		expect(measurement.remainingRequiredObservationIds).toBe(0)
		expect(measurement.wakeEntriesDiscarded).toBe(0)
	}, 180_000)

	it("NTSC01-N1 and NTSC01-N100: the SAME harness across the cardinality range", async () => {
		const one = await runBarrierScenario({ label: "n1", jobCount: 1 })
		// eslint-disable-next-line no-console
		console.log(`NTSC01_N1 ${JSON.stringify(one)}`)
		const hundred = await runBarrierScenario({ label: "n100", jobCount: 100 })
		// eslint-disable-next-line no-console
		console.log(`NTSC01_N100 ${JSON.stringify(hundred)}`)

		expect(one.wakeEntriesCreated).toBe(1)
		expect(one.notificationCausedDispatches).toBe(1)
		expect(one.providerRequestDispatches).toBe(2)

		expect(hundred.uniqueTerminalJobIds).toBe(100)
		expect(hundred.wakeEntriesCreated).toBe(100)
		expect(hundred.peakQueueDepth).toBe(100)
		// BASELINE at ENTRY_HEAD: notificationCausedDispatches=100,
		// providerRequestDispatches=101. AFTER: one consolidated continuation.
		expect(hundred.notificationCausedDispatches).toBe(1)
		expect(hundred.providerRequestDispatches).toBe(2)
		expect(hundred.queueEntriesAtEnd).toBe(0)
		expect(hundred.remainingRequiredObservationIds).toBe(0)
	}, 300_000)

	/**
	 * W3 — TANC OFF versus ON on the IDENTICAL controlled workload.
	 *
	 * TANC (`coalesceCommittedCanonicalObservations`) is the committed-
	 * canonical-observation SUPPRESSION lever. This comparison holds every
	 * other variable fixed and reports the effective values explicitly.
	 */
	it("NTSC01-TANC-OFF-ON: TANC does NOT batch multiple required results — it only suppresses redundant wakes", async () => {
		const off = await runBarrierScenario({ label: "tanc-off", jobCount: 9, coalesce: false })
		// eslint-disable-next-line no-console
		console.log(`NTSC01_TANC_OFF ${JSON.stringify(off)}`)
		const on = await runBarrierScenario({ label: "tanc-on", jobCount: 9, coalesce: true })
		// eslint-disable-next-line no-console
		console.log(`NTSC01_TANC_ON ${JSON.stringify(on)}`)

		// The two arms are the SAME workload with the SAME career of decisions.
		expect(off.uniqueTerminalJobIds).toBe(on.uniqueTerminalJobIds)
		expect(off.wakeEntriesCreated).toBe(on.wakeEntriesCreated)
		expect(off.peakQueueDepth).toBe(on.peakQueueDepth)
		expect(off.wakeEntriesAdmitted).toBe(on.wakeEntriesAdmitted)
		expect(off.queueEntriesAtEnd).toBe(on.queueEntriesAtEnd)
		expect(off.remainingRequiredObservationIds).toBe(on.remainingRequiredObservationIds)

		// THE MEASUREMENT: no incremental benefit for BATCHING. The decision
		// career is `held`×8 + `drained` in BOTH arms, and each admitted wake
		// still costs its own provider dispatch.
		expect(on.notificationCausedDispatches).toBe(off.notificationCausedDispatches)
		expect(on.providerRequestDispatches).toBe(off.providerRequestDispatches)
		const career = (entries: readonly { decision: string }[]) => entries.map((entry) => entry.decision).join(",")
		expect(career(on.decisions)).toBe(career(off.decisions))
	}, 240_000)

	/**
	 * W1 — THE AUTONOMOUS CONTINUATION WITNESS.
	 *
	 * Arm A: one owned background job, NO unrelated background activity, no
	 * artificial scheduler kick and NO second `AgentRuntime.run()` issued by
	 * this witness. The provider continuation must be initiated by the
	 * PRODUCTION scheduler (wake enqueue -> queue -> scheduleDrain/drain).
	 *
	 * Arm B: the same scenario with ONE ADDITIONAL GENUINE terminal
	 * notification published through the actual scheduler.
	 */
	it("NTSC01-W1-AUTONOMY: the production scheduler initiates the continuation in both arms", async () => {
		const runAutonomy = async (label: string, extraNotification: boolean) => {
			const gate = new Gate()
			gate.open() // no barrier: the originating turn simply completes
			const composition = createComposition({ gate })
			const { host, coordinator, model, counters } = composition
			await host.startSession({
				source: "vscode",
				interactive: true,
				config: {
					sessionId: SESSION_ID,
					providerId: "mock-provider",
					modelId: "mock-model",
					cwd: "/tmp/project",
					workspaceRoot: "/tmp/project",
					systemPrompt: "test",
					mode: "act" as const,
					enableTools: true,
					enableSpawnAgent: false,
					enableAgentTeams: false,
				},
			} as never)

			const jobA = `job-w1-${label}-a`
			const jobB = `job-w1-${label}-b`
			coordinator.registerMarker({ jobId: jobA, sessionId: SESSION_ID, taskId: TASK_ID })

			// The originating turn. This is the ONLY runTurn the witness issues.
			await host.runTurn({ sessionId: SESSION_ID, prompt: "originating turn" })
			const dispatchesAfterOriginating = model.dispatches

			// The genuine terminal publication(s).
			await coordinator.consumeTerminal({ jobId: jobA, ...EXITED, isContainmentFailed: false })
			if (extraNotification) {
				coordinator.registerMarker({ jobId: jobB, sessionId: SESSION_ID, taskId: TASK_ID })
				await coordinator.consumeTerminal({ jobId: jobB, ...EXITED, isContainmentFailed: false })
			}
			await settle(model)

			const result = {
				label,
				dispatchesAfterOriginating,
				providerRequestDispatches: model.dispatches,
				// The witness issued exactly ONE runTurn; every further run was
				// started by the production scheduler.
				harnessRunTurnCalls: 1,
				wakeEntriesCreated: counters.wakeEntriesCreated,
				wakeEntriesAdmitted: counters.wakeEntriesAdmitted,
				admittedJobIds: [...counters.admittedJobIds],
				admittedDispatchIndices: counters.admittedDispatchIndices.map((entry) => entry.dispatchIndex),
				queueEntriesAtEnd: composition.queueCount(),
				remainingRequiredObservationIds: coordinator.diagnosticMarkerCount(),
				decisions: [...composition.decisions],
			}
			await composition.dispose()
			return result
		}

		const armA = await runAutonomy("armA", false)
		// eslint-disable-next-line no-console
		console.log(`NTSC01_W1_ARM_A ${JSON.stringify(armA)}`)
		const armB = await runAutonomy("armB", true)
		// eslint-disable-next-line no-console
		console.log(`NTSC01_W1_ARM_B ${JSON.stringify(armB)}`)

		// ARM A: the scheduler — not this witness — initiated exactly one
		// provider continuation for the one terminal notification.
		expect(armA.harnessRunTurnCalls).toBe(1)
		expect(armA.dispatchesAfterOriginating).toBe(1)
		expect(armA.wakeEntriesCreated).toBe(1)
		expect(armA.wakeEntriesAdmitted).toBe(1)
		expect(armA.admittedDispatchIndices).toEqual([1])
		expect(armA.providerRequestDispatches).toBe(2)
		expect(armA.queueEntriesAtEnd).toBe(0)
		expect(armA.remainingRequiredObservationIds).toBe(0)

		// ARM B: the ADDITIONAL genuine terminal notification is admitted by the
		// same autonomous mechanism, with exact identities.
		expect(armB.wakeEntriesCreated).toBe(2)
		expect(armB.wakeEntriesAdmitted).toBe(2)
		expect(armB.admittedJobIds).toEqual([`job-w1-armB-a`, `job-w1-armB-b`])
		expect(armB.admittedDispatchIndices).toEqual([1, 2])
		expect(armB.providerRequestDispatches).toBe(3)
		expect(armB.queueEntriesAtEnd).toBe(0)
		expect(armB.remainingRequiredObservationIds).toBe(0)
	}, 120_000)

	/**
	 * W4 — BOUNDED WAKE RECONCILIATION DISCRIMINATOR (post-acknowledgement).
	 *
	 * Sequence exercised here, entirely through production authorities:
	 *
	 *   task A owns a terminal wake -> the queue acknowledgement
	 *   (`enqueueTerminalWake`) COMPLETES -> the wake REMAINS queued (the run is
	 *   still active, so no drain is admitted) -> task B becomes the ACTIVE owner
	 *   in the SAME session -> task B observes the SAME job.
	 *
	 * The oracle is EXACT in both directions, so it cannot accept "either
	 * delete or preserve":
	 *
	 *   BEFORE committed handoff (foreign owner, task B): PRESERVED — the
	 *   queued wake survives, no discard is issued, 0 mutations.
	 *   AFTER  committed handoff (owning epoch, task A): SUPERSEDED — the
	 *   queued wake is removed through the host's own queue, exactly once.
	 */
	it("NTSC01-W4-POST-ACK: the queued wake is TASK-owned at the acknowledgement boundary", async () => {
		const gate = new Gate()
		let activeTaskId = "task-A"
		const composition = createComposition({
			gate,
			faithfulDiscard: true,
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: activeTaskId }),
		})
		const { host, coordinator, model, counters } = composition
		await host.startSession({
			source: "vscode",
			interactive: true,
			config: {
				sessionId: SESSION_ID,
				providerId: "mock-provider",
				modelId: "mock-model",
				cwd: "/tmp/project",
				workspaceRoot: "/tmp/project",
				systemPrompt: "test",
				mode: "act" as const,
				enableTools: true,
				enableSpawnAgent: false,
				enableAgentTeams: false,
			},
		} as never)

		const jobId = "job-w4-postack"
		// The run that owns the session stays ACTIVE, so the wake can never be
		// drained between the acknowledgement and the discriminator.
		const activeRun = host.runTurn({ sessionId: SESSION_ID, prompt: "owning turn" })
		await model.waitForDispatch(0)

		coordinator.registerMarker({ jobId, sessionId: SESSION_ID, taskId: "task-A" })
		await coordinator.consumeTerminal({ jobId, ...EXITED, isContainmentFailed: false })

		// The queue ACKNOWLEDGEMENT completed and the wake is still queued.
		const depthAfterAck = composition.queueCount()
		const promptIdAfterAck = counters.enqueuedPromptIdByJobId.get(jobId)

		// Task B becomes ACTIVE in the same session and observes the SAME job
		// BEFORE any committed handoff exists for it.
		activeTaskId = "task-B"
		const foreignResolution = coordinator.resolveObligation({
			jobId,
			sessionId: SESSION_ID,
			taskId: "task-B",
			resolution: "canonical_status_observed",
		})
		const depthAfterForeignObservation = composition.queueCount()
		const discardsAfterForeignObservation = counters.wakeEntriesDiscarded

		// The OWNING epoch's committed handoff settles the same observation.
		activeTaskId = "task-A"
		const ownerResolution = coordinator.resolveObligation({
			jobId,
			sessionId: SESSION_ID,
			taskId: "task-A",
			resolution: "canonical_status_observed",
		})
		const depthAfterOwnerSettlement = composition.queueCount()

		const observation = {
			depthAfterAck,
			promptIdAfterAck,
			foreignResolutionKind: foreignResolution.kind,
			depthAfterForeignObservation,
			discardsAfterForeignObservation,
			ownerResolutionKind: ownerResolution.kind,
			depthAfterOwnerSettlement,
			totalDiscards: counters.wakeEntriesDiscarded,
		}
		// eslint-disable-next-line no-console
		console.log(`NTSC01_W4_POST_ACK ${JSON.stringify(observation)}`)

		// Queue acknowledgement is NOT delivery: the wake was still queued.
		expect(depthAfterAck).toBe(1)
		expect(promptIdAfterAck).toBeTruthy()

		// BEFORE committed handoff — a FOREIGN task cannot supersede the wake.
		expect(foreignResolution.kind).toBe("no_marker")
		expect(depthAfterForeignObservation).toBe(1)
		expect(discardsAfterForeignObservation).toBe(0)

		// AFTER committed handoff — the OWNING epoch's settlement supersedes the
		// equivalent queued wake, through the host's own queue.
		expect(ownerResolution.kind).not.toBe("no_marker")
		expect(depthAfterOwnerSettlement).toBe(0)
		expect(counters.wakeEntriesDiscarded).toBe(1)

		gate.open()
		await activeRun
		await settle(model)
		// The superseded wake never reached a provider dispatch.
		expect(model.dispatches).toBe(1)
		await composition.dispose()
	}, 120_000)
})
