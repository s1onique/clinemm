/**
 * ACT-CLINEMM-VCC-03N — PENDING-PROMPT COMPLETION CONVERGENCE DISCRIMINATOR.
 *
 * CAUSAL REPRODUCTION, not a repair. Zero production semantic delta.
 *
 * THE QUESTION: can the production pending-prompt / continuation admission
 * protocol require a second model-generated completion submission for a task
 * whose first submission and substantive work are already settled, ONLY
 * because a background-result notification for an ALREADY AUTHORITATIVELY
 * OBSERVED terminal job is still queued?
 *
 * REUSED production composition (NOT a new harness): the same boundary as
 * `terminal-await-notification-coalescence01-c1.w2-host-continuation.test.ts`
 * — REAL `LocalRuntimeHost`, REAL `PendingPromptsController` (real enqueue,
 * scheduleDrain microtask, drain, shiftCoalescedTerminalWakes), REAL
 * `AgentRuntime`, REAL `CommandJobManager` background subprocess, REAL
 * `command_status` tool with `deferCanonicalObservationSettlement: true`, REAL
 * `onToolResultCommitted` → `commitDeferredCanonicalObservations` wiring, and
 * the REAL queued-wake discard adapter (`discardQueuedWakeForJobIdOnHost`).
 * Only the MODEL TRANSPORT and the deterministic event ordering are scripted.
 *
 * MATCHED PAIR (one variable: whether the authoritative terminal publication
 * precedes the observation settlement):
 *
 *   N01 publication AFTER settlement  -> the settlement consumes the marker,
 *        so the publication finds no marker and NO wake is created.
 *   N02 publication BEFORE settlement -> the publication delivers an authentic
 *        wake into the host queue while the run is active (the queue cannot
 *        drain while a run is in flight, exactly as in the live incident), and
 *        the observation of that SAME terminal result then settles at the
 *        committed handoff.
 *
 * ORACLE: whether the queued wake survives the acknowledgement, and how many
 * WAKE-DRIVEN provider dispatches follow the settlement. A wake-driven
 * dispatch for an already-observed result with no new substantive work is the
 * redundant-continuation RED.
 *
 * Runs under `apps/vscode/vitest.config.vcc03n.ts`.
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
import { CommandJobManager } from "../command-job-manager"
import { createCommandStatusTool } from "../command-status-tool"
import { discardQueuedWakeForJobIdOnHost } from "../SdkController"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn(), trace: vi.fn() },
}))

const SESSION_ID = "sess-vcc03n"
const TASK_ID = "task-vcc03n"
const TOOL_CALL_ID = "call-vcc03n"

/** THE SCRIPTED PROVIDER: only the model transport is scripted. */
class CountingModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	readonly wakeJobIdsPerRequest: string[][] = []
	scriptedToolCall: { toolCallId: string; toolName: string; input: unknown } | undefined
	scriptedToolCallForDispatch = 0
	/**
	 * A deterministic gate at a REAL asynchronous boundary: it runs inside the
	 * first dispatch, i.e. while the host run is in flight, so a wake enqueued
	 * there cannot be drained (the agent cannot start a run).
	 */
	beforeFirstDispatch: (() => Promise<void>) | undefined

	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		const dispatchIndex = this.requests.length
		if (dispatchIndex === 0 && this.beforeFirstDispatch) {
			const gate = this.beforeFirstDispatch
			this.beforeFirstDispatch = undefined
			await gate()
		}
		this.requests.push(request)
		const wakeJobIds: string[] = []
		for (const message of request.messages) {
			for (const part of message.content) {
				if (
					part.type === "text" &&
					typeof part.text === "string" &&
					part.text.includes(BACKGROUND_TERMINAL_WAKE_PROMPT_PREFIX)
				) {
					const match = /^Job: (.+)$/m.exec(part.text)
					if (match) wakeJobIds.push(match[1].trim())
				}
			}
		}
		this.wakeJobIdsPerRequest.push(wakeJobIds)
		const scripted =
			this.scriptedToolCall && this.scriptedToolCallForDispatch === dispatchIndex ? this.scriptedToolCall : undefined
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

/** REAL `AgentRuntime` behind the host — the host's own scheduling is untouched. */
function makeRealAgent(
	model: CountingModel,
	options: {
		tools?: unknown[]
		onToolResultCommitted?: (handoff: { toolCallId: string; toolName: string; isError: boolean; output: unknown }) => void
	} = {},
) {
	const envelope = new ResourceAdmissionEnvelope({ maxLogicalRequests: 50 })
	const completedPrompts: string[] = []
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
		try {
			const result = (await (runtime.run as never as (p: string) => Promise<unknown>)(prompt)) as
				| Record<string, unknown>
				| undefined
			// HARNESS ADAPTATION (declared): the host reads a complete AgentResult
			// projection. The shell only COMPLETES that projection; every
			// scheduling, dispatch and admission decision still comes from the real
			// runtime, and defined runtime fields win over the shell.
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
		getAgentId: () => "agent-vcc03n",
		getConversationId: () => "conv-vcc03n",
		shutdown: async () => {},
		getMessages: () => [],
		envelope,
		completedPrompts: () => [...completedPrompts],
	}
}

/** Bounded settle: wait until provider dispatches stop changing. */
async function settle(model: CountingModel, deadlineMs = 3_000): Promise<void> {
	const deadline = Date.now() + deadlineMs
	let stable = 0
	let last = -1
	while (Date.now() < deadline) {
		await new Promise((resolve) => setTimeout(resolve, 10))
		if (model.requests.length === last) {
			stable += 1
			if (stable >= 3) return
		} else {
			stable = 0
			last = model.requests.length
		}
	}
}

interface ArmResult {
	readonly jobId: string
	/** Queue content measured while the run was active / right after the publication. */
	readonly queueWhileRunActive: readonly string[]
	/** Queue content after the observation settlement and the bounded settle. */
	readonly queueAfterSettlement: readonly string[]
	readonly providerDispatches: number
	/** Completed RUNTIME runs in this arm (the originating run is 1). */
	readonly modelRuns: number
	/** Runs admitted ONLY because a queued wake was drained. */
	readonly wakeDrivenRuns: number
	readonly notifyDecisions: readonly { decision: string; reason: string | undefined }[]
	readonly committedHandoffCount: number
	readonly committedObservationAuthentic: boolean
	readonly markersAfterSettlement: number
	readonly deferredAfterSettlement: number
	readonly completedPrompts: readonly string[]
	/** The production discard adapter's own outcome for this arm (if it ran). */
	readonly discardOutcome: unknown
}

async function runArm(options: { publicationBeforeObservation: boolean; observe: boolean }): Promise<ArmResult> {
	const model = new CountingModel()
	const decisions: { decision: string; reason: string | undefined }[] = []
	const committedHandoffs: { toolCallId: string; toolName: string; isError: boolean; output: unknown }[] = []
	let discardOutcome: unknown

	// A REAL background command, observed by the REAL tool.
	const jobManager = new CommandJobManager()
	const started = await jobManager.start({
		command: "printf 'VCC03N_OK\\n'",
		cwd: process.cwd(),
		waitBudgetMs: 50,
		executionDeadlineMs: 60_000,
	})
	const jobId = started.jobId
	for (let i = 0; i < 300; i += 1) {
		const observed = await jobManager.status({ jobId, waitMs: 0 })
		if (!observed.ok || observed.snapshot.state !== "running") break
		await new Promise((resolve) => setTimeout(resolve, 20))
	}

	let hostRef: LocalRuntimeHost | undefined
	let hostPendingPrompts:
		| { pendingPrompts: (action: "list" | "delete", input: { sessionId: string; promptId?: string }) => unknown }
		| undefined
	let now = 0
	const coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		// THE REAL PRODUCTION TRANSPORT: the wake enters the host's own
		// pending-prompt controller via runTurn({ delivery: "queue" }).
		enqueueTerminalWake: ({ sessionId, prompt, jobId: wakeJobId }) =>
			hostRef!
				.runTurn({ sessionId, prompt, delivery: "queue", jobId: wakeJobId })
				.then(() => ({ kind: "delivered" as const })),
		// THE REAL PRODUCTION DISCARD ADAPTER (`SdkController.ts`) over the
		// host's own pending-prompt service.
		discardQueuedWake: ({ sessionId, jobId: discardingJobId }) => {
			const decision = discardQueuedWakeForJobIdOnHost(hostPendingPrompts, sessionId, discardingJobId, { warn: () => {} })
			if (decision && typeof (decision as PromiseLike<unknown>).then === "function") {
				return (decision as Promise<unknown>).then((resolved) => {
					discardOutcome = resolved
					return resolved
				}) as never
			}
			discardOutcome = decision
			return decision as never
		},
		// The stable-profile default: no wake-creation-time coalescence. The
		// wake is CREATED; the question is what settles it afterwards.
		coalesceCommittedCanonicalObservations: false,
		recordNotifyDecision: (record) => decisions.push({ decision: record.decision, reason: record.reason }),
		now: () => ++now,
	})

	const statusTool = createCommandStatusTool(jobManager, {
		backgroundNotifyCoordinator: coordinator,
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		deferCanonicalObservationSettlement: true,
	})
	model.scriptedToolCall = options.observe
		? { toolCallId: TOOL_CALL_ID, toolName: "command_status", input: { jobId, awaitTerminal: true } }
		: undefined

	const agent = makeRealAgent(model, {
		tools: [statusTool],
		onToolResultCommitted: (handoff) => {
			committedHandoffs.push(handoff)
			// THE PRODUCTION HOST WIRING (`vscode-session-host.ts`).
			coordinator.commitDeferredCanonicalObservations(handoff)
		},
	})
	const host = new LocalRuntimeHost({
		distinctId: "act-vcc03n",
		sessionService: makeSessionServiceMock() as never,
		runtimeBuilder: makeRuntimeBuilderStub() as never,
		createAgent: () => agent as never,
		logger: makeLoggerStub(),
	})
	hostRef = host
	hostPendingPrompts = {
		pendingPrompts: (action, input) =>
			action === "list"
				? host.pendingPrompts.list({ sessionId: input.sessionId })
				: host.pendingPrompts.delete({ sessionId: input.sessionId, promptId: input.promptId ?? "" }),
	}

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

	coordinator.registerMarker({ jobId, sessionId: SESSION_ID, taskId: TASK_ID })

	const publish = async () => {
		await coordinator.consumeTerminal({
			jobId,
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
	}

	let queueWhileRunActive: string[] = []
	if (options.publicationBeforeObservation) {
		// N02: the authoritative terminal publication happens while the run is
		// IN FLIGHT, so the delivered wake is queued but cannot be drained
		// (the agent cannot start a run) — the live incident ordering.
		model.beforeFirstDispatch = async () => {
			await publish()
			queueWhileRunActive = (await host.pendingPrompts.list({ sessionId: SESSION_ID })).map((entry) => entry.prompt)
		}
	}

	await host.runTurn({ sessionId: SESSION_ID, prompt: "originating turn" })

	if (!options.publicationBeforeObservation) {
		// N01: the observation ALREADY settled; the publication therefore finds
		// no marker and creates no wake.
		await publish()
		queueWhileRunActive = (await host.pendingPrompts.list({ sessionId: SESSION_ID })).map((entry) => entry.prompt)
	}

	await settle(model)
	const queueAfterSettlement = (await host.pendingPrompts.list({ sessionId: SESSION_ID })).map((entry) => entry.prompt)

	const committed = committedHandoffs.find((handoff) => handoff.toolCallId === TOOL_CALL_ID)
	const committedOutput = committed?.output
	const committedObservationAuthentic =
		committed !== undefined &&
		committed.isError === false &&
		committed.toolName === "command_status" &&
		Array.isArray(committedOutput) &&
		committedOutput.some((entry) => {
			if (!entry || typeof entry !== "object") return false
			const record = entry as Record<string, unknown>
			return record.ok === true && record.jobId === jobId && record.state === "exited"
		})

	const result: ArmResult = {
		jobId,
		queueWhileRunActive,
		queueAfterSettlement,
		providerDispatches: model.requests.length,
		modelRuns: agent.completedPrompts().length,
		wakeDrivenRuns: Math.max(0, agent.completedPrompts().length - 1),
		notifyDecisions: [...decisions],
		committedHandoffCount: committedHandoffs.length,
		committedObservationAuthentic,
		markersAfterSettlement: coordinator.diagnosticMarkerCount(),
		deferredAfterSettlement: coordinator.diagnosticDeferredCanonicalObservationCount(),
		completedPrompts: agent.completedPrompts(),
		discardOutcome,
	}

	await host.shutdown?.()
	coordinator.dispose()
	await jobManager.dispose()
	return result
}

describe("VCC-03N — pending-prompt completion convergence discriminator", () => {
	const envSnapshot = {
		HOME: process.env.HOME,
		CLINE_DIR: process.env.CLINE_DIR,
		CLINE_DATA_DIR: process.env.CLINE_DATA_DIR,
	}
	let isolatedHomeDir = ""

	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		isolatedHomeDir = mkdtempSync(join(tmpdir(), "act-vcc03n-"))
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

	it("VCC03N-N01/N02/N03: the already-observed terminal result and the queued wake", async () => {
		// N01 — publication AFTER the observation settled: no notification is
		// outstanding at the completion decision.
		const n01 = await runArm({ publicationBeforeObservation: false, observe: true })
		// eslint-disable-next-line no-console
		console.log(`VCC03N_N01 ${JSON.stringify(n01)}`)
		// N02 — publication BEFORE the observation settled: an authentic wake is
		// queued for the SAME terminal result the model then authoritatively
		// observes and commits.
		const n02 = await runArm({ publicationBeforeObservation: true, observe: true })
		// eslint-disable-next-line no-console
		console.log(`VCC03N_N02 ${JSON.stringify(n02)}`)
		// N03 — the safety control: publication during the run, but the terminal
		// result is NEVER observed. The notification obligation is genuine.
		const n03 = await runArm({ publicationBeforeObservation: true, observe: false })
		// eslint-disable-next-line no-console
		console.log(`VCC03N_N03 ${JSON.stringify(n03)}`)

		// N01/N02 really committed the REAL terminal observation through the
		// runtime's conversation-commit hook.
		expect(n01.committedObservationAuthentic).toBe(true)
		expect(n02.committedObservationAuthentic).toBe(true)
		expect(n01.committedHandoffCount).toBe(1)
		expect(n02.committedHandoffCount).toBe(1)
		// Both settled the deferred observation at the committed handoff.
		expect(n01.markersAfterSettlement).toBe(0)
		expect(n02.markersAfterSettlement).toBe(0)
		expect(n01.deferredAfterSettlement).toBe(0)
		expect(n02.deferredAfterSettlement).toBe(0)

		// N02 really created an AUTHENTIC queued wake while the run was active.
		expect(n02.queueWhileRunActive).toHaveLength(1)
		expect(n02.queueWhileRunActive[0].startsWith(BACKGROUND_TERMINAL_WAKE_PROMPT_PREFIX)).toBe(true)
		expect(n02.queueWhileRunActive[0]).toContain(n02.jobId)
		// N01 created none.
		expect(n01.queueWhileRunActive).toHaveLength(0)
		// N03 created the same authentic queued wake, and NEVER observed it.
		expect(n03.queueWhileRunActive).toHaveLength(1)
		expect(n03.committedHandoffCount).toBe(0)

		// ── THE ORACLE ────────────────────────────────────────────────────────
		//
		// NOT_REPRODUCED (D3): the queued wake for an ALREADY AUTHORITATIVELY
		// OBSERVED terminal result does not survive the observation settlement
		// and does not start a wake-driven model run. The matched ablation is
		// the notification-CONSERVATION control: the SAME queued wake, left
		// UNOBSERVED (N03), is delivered and DOES start its own run.
		//
		// N01: no notification debt, no wake, no additional run.
		expect(n01.queueAfterSettlement).toHaveLength(0)
		expect(n01.modelRuns).toBe(1)
		expect(n01.wakeDrivenRuns).toBe(0)
		// N02: the queued wake is RETIRED by the acknowledgement; no additional
		// model run is admitted for the already-observed result.
		expect(n02.queueAfterSettlement).toHaveLength(0)
		expect(n02.modelRuns).toBe(1)
		expect(n02.wakeDrivenRuns).toBe(0)
		expect(n02.discardOutcome).toEqual({ kind: "discarded", jobId: n02.jobId, promptId: expect.any(String) })
		// N03: a GENUINE unobserved terminal result is NOT discarded: the wake
		// is delivered and starts exactly one continuation run.
		expect(n03.modelRuns).toBe(2)
		expect(n03.wakeDrivenRuns).toBe(1)
		expect(n03.queueAfterSettlement).toHaveLength(0)
	}, 120_000)
})
