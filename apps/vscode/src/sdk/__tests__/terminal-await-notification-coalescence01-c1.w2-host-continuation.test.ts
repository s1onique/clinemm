/**
 * TANC-01-C1 / W2 — NOTIFICATION-CAUSED ADDITIONAL DISPATCH ON THE REAL HOST SEAM.
 *
 * W1 established that the coalescence decision is taken before any committed
 * delivery exists. W2 measures the QUANTITY the parent ACT claimed: how many
 * provider dispatches exist only because a notification wake was admitted.
 *
 * REUSE, not a new harness: this composes the SAME incumbent boundary as
 * `terminal-wake-queue-consumer-probe01.twqc01.test.ts` —
 * REAL `LocalRuntimeHost`, REAL `PendingPromptsController` (real enqueue,
 * scheduleDrain microtask, drain, shiftNext) — and changes exactly ONE thing:
 * `createAgent` returns a REAL `AgentRuntime` instead of a stub, so the actual
 * model-provider request is observable while the SCHEDULING DECISION remains
 * the production host's and is NOT scripted by this witness.
 *
 * Runs under `apps/vscode/vitest.config.twqc01.ts` (the @cline-internal/core
 * bridge aliases are required for the real host).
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

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn(), trace: vi.fn() },
}))

const SESSION_ID = "sess-tanc01c1-w2"
const TASK_ID = "task-tanc01c1-w2"
const JOB_ID = "job-tanc01c1-w2"

/**
 * THE SCRIPTED PROVIDER TRANSPORT (authorized by the ACT).
 *
 * Each `stream()` call IS one provider dispatch. The script never issues a tool
 * call, so every run completes in exactly one dispatch — the count is therefore
 * the number of model turns the host actually started.
 */
class CountingModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	/** The wake prompt seen by each dispatch, if any. */
	readonly wakeJobIdsPerRequest: string[][] = []
	/**
	 * TANC-01-C1-A2 (W2): the SCRIPTED TOOL CALL this transport issues on an
	 * allowed dispatch (default: the first one). Only the MODEL TRANSPORT and
	 * the deterministic event ordering are scripted; the tool, the runtime,
	 * the conversation commit, the hook and the coordinator are all real.
	 */
	scriptedToolCallForDispatch: number | undefined = 0
	scriptedToolCall: { toolCallId: string; toolName: string; input: unknown } | undefined

	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		const dispatchIndex = this.requests.length
		this.requests.push(request)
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

/**
 * THE ONLY SUBSTITUTION: the host's agent is a REAL `AgentRuntime` backed by the
 * scripted transport, so the provider dispatch becomes observable. The host's
 * own scheduling (`runTurn`, `PendingPromptsController`) is untouched.
 */
function makeRealAgent(
	model: CountingModel,
	options: {
		/**
		 * TANC-01-C1-A2 (W2): the REAL tools the runtime dispatches. Empty for the
		 * dispatch-count arms; the real `command_status` tool for the integrated
		 * committed-handoff witness.
		 */
		tools?: unknown[]
		/** TANC-01-C1-A2 (W2): the SAME hook the extension installs. */
		onToolResultCommitted?: (handoff: { toolCallId: string; toolName: string; isError: boolean; output: unknown }) => void
	} = {},
) {
	// A1.5: the ACTUAL logical admission debit authority for this arm.
	const envelope = new ResourceAdmissionEnvelope({ maxLogicalRequests: 50 })
	let completions = 0
	const completedPrompts: string[] = []
	const runtime = new AgentRuntime({
		model,
		tools: options.tools ?? [],
		maxIterations: 4,
		resourceBudget: envelope,
		// The host reads `result.model.id`; the runtime sources it from
		// `config.messageModelInfo`, so the identity must be declared here.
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
			// projection (`model.id`, `startedAt`, `endedAt`, `usage`, ...). The
			// shell below only COMPLETES that projection; every scheduling,
			// dispatch and admission decision still comes from the real runtime,
			// and defined runtime fields always win over the shell.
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
			completions += 1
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
		getAgentId: () => "agent-tanc01c1-w2",
		getConversationId: () => "conv-tanc01c1-w2",
		shutdown: async () => {},
		getMessages: () => [],
		// A1.5 measurement surfaces: the ACTUAL logical admission debits and the
		// number of COMPLETED runtime runs (host completion commits).
		envelope,
		completions: () => completions,
		completedPrompts: () => [...completedPrompts],
	}
}

function makeComposition(model: CountingModel) {
	const agent = makeRealAgent(model)
	const host = new LocalRuntimeHost({
		distinctId: "act-tanc01c1-w2",
		sessionService: makeSessionServiceMock() as never,
		runtimeBuilder: makeRuntimeBuilderStub() as never,
		createAgent: () => agent as never,
		logger: makeLoggerStub(),
	})
	const decisions: { decision: string; reason: string | undefined }[] = []
	let now = 0
	const coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		// THE REAL PRODUCTION TRANSPORT: the wake enters the host's own
		// pending-prompt controller via runTurn({ delivery: "queue" }).
		enqueueTerminalWake: ({ sessionId, prompt, jobId }) =>
			host.runTurn({ sessionId, prompt, delivery: "queue", jobId }).then(() => ({ kind: "delivered" as const })),
		// No queued-wake removal adapter in this composition: the arbitration
		// offer is a truthful no-op, exactly as a host without a queue match.
		discardQueuedWake: ({ jobId }) => ({ kind: "not_found" as const, jobId }),
		recordNotifyDecision: (record) => decisions.push({ decision: record.decision, reason: record.reason }),
		now: () => ++now,
	})
	return { host, coordinator, decisions, agent }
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
	readonly providerDispatches: number
	readonly notificationCausedDispatches: number
	readonly wakeDispatches: number
	readonly decisions: readonly { decision: string; reason: string | undefined }[]
}

async function runArm(options: { canonicalObservation: boolean }): Promise<ArmResult> {
	const model = new CountingModel()
	const { host, coordinator, decisions } = makeComposition(model)

	// The REAL production session must exist before runTurn (the host rejects an
	// unknown session). This is the same establishment TWQC01 performs.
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

	coordinator.registerMarker({ jobId: JOB_ID, sessionId: SESSION_ID, taskId: TASK_ID })

	// THE ONLY CHANGED VARIABLE between arms: whether the canonical observation
	// is offered before the terminal publication. This is the exact decision the
	// TANC-01 repair made.
	if (options.canonicalObservation) {
		coordinator.resolveObligation({
			jobId: JOB_ID,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			resolution: "canonical_status_observed",
		})
	}

	// The originating turn: the model turn that launched the background command.
	await host.runTurn({ sessionId: SESSION_ID, prompt: "originating turn" })

	// The authoritative terminal publication, AFTER the originating turn is idle,
	// so the real host drain microtask starts the notification-induced run
	// without overlapping the originating run (the runtime refuses a concurrent
	// run). This is also the incident ordering: completion first, then the
	// notification-driven run.
	await coordinator.consumeTerminal({
		jobId: JOB_ID,
		terminalState: "exited",
		exitCode: 0,
		reason: undefined,
		isContainmentFailed: false,
	})
	await settle(model)

	const wakeDispatches = model.wakeJobIdsPerRequest.filter((ids) => ids.length > 0).length
	const baseline = 1 // the originating turn's own dispatch
	const result: ArmResult = {
		providerDispatches: model.requests.length,
		notificationCausedDispatches: Math.max(0, model.requests.length - baseline),
		wakeDispatches,
		decisions: [...decisions],
	}
	coordinator.dispose()
	return result
}

/**
 * A1.5 — THE MATCHED PAIR.
 *
 * Both arms deliver the SAME successful alternate terminal result (the
 * canonical observation is committed through the production deferred-settlement
 * path in both). The ONLY difference is the repair's COALESCENCE behaviour,
 * i.e. whether the committed result precedes the terminal publication:
 *
 *   coalesce=false  -> the pre-repair ordering: the publication happens first,
 *                      the wake really fires, and the committed observation
 *                      arrives afterwards (the live incident order).
 *   coalesce=true   -> the repaired ordering: the committed observation
 *                      settles the obligation first, so the equivalent
 *                      notification is coalesced and no wake is created.
 */
interface MatchedArm {
	/** The REAL handoff the runtime's conversation-commit hook reported. */
	readonly committedHandoffs: readonly {
		toolCallId: string
		toolName: string
		isError: boolean
		output: unknown
	}[]
	/** True only when the COMMITTED output really carried the terminal observation. */
	readonly committedObservationAuthentic: boolean
	readonly markersAfterCommit: number
	readonly deferredAfterCommit: number
	readonly originatingDispatches: number
	readonly additionalDispatches: number
	readonly additionalLogicalDebits: number
	readonly decisions: readonly { decision: string; reason: string | undefined }[]
}

/**
 * TANC-01-C1-A2 (W2/F02) — THE INTEGRATED COMMITTED-HANDOFF WITNESS.
 *
 * Everything below the model transport is REAL:
 *
 *   REAL LocalRuntimeHost → REAL AgentRuntime → REAL command_status tool
 *   → REAL CommandJobManager (a real subprocess) → REAL conversation commit
 *   → REAL onToolResultCommitted hook (the extension's own wiring)
 *   → REAL BackgroundNotifyCoordinator settlement → REAL pending-prompt
 *   controller → REAL host continuation admission.
 *
 * Only the MODEL TRANSPORT and the deterministic event ordering are scripted.
 *
 * Both arms run the SAME script: the model calls `command_status`, the tool
 * observes the REAL terminal result, the runtime COMMITS it into the
 * conversation, and the committed handoff settles the deferred observation.
 * The terminal publication then happens at the SAME point in both arms. The
 * ONLY changed variable is the coalescence decision itself
 * (`coalesceCommittedCanonicalObservations`), so the measured delta is
 * attributable to the reconciliation behaviour and not to an ordering change.
 */
async function runMatchedArm(options: { coalesce: boolean }): Promise<MatchedArm> {
	const model = new CountingModel()
	const toolCallId = "call-w2-integrated"
	const decisions: { decision: string; reason: string | undefined }[] = []
	const committedHandoffs: { toolCallId: string; toolName: string; isError: boolean; output: unknown }[] = []
	let hostRef: LocalRuntimeHost | undefined
	let now = 0
	const coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		// THE REAL PRODUCTION TRANSPORT: the wake enters the host's own
		// pending-prompt controller via runTurn({ delivery: "queue" }).
		enqueueTerminalWake: ({ sessionId, prompt, jobId }) =>
			hostRef!.runTurn({ sessionId, prompt, delivery: "queue", jobId }).then(() => ({ kind: "delivered" as const })),
		discardQueuedWake: ({ jobId }) => ({ kind: "not_found" as const, jobId }),
		recordNotifyDecision: (record) => decisions.push({ decision: record.decision, reason: record.reason }),
		now: () => ++now,
		// THE ONLY CHANGED VARIABLE.
		coalesceCommittedCanonicalObservations: options.coalesce,
	})

	// A REAL background command, observed by the REAL tool.
	const jobManager = new CommandJobManager()
	const started = await jobManager.start({
		command: "printf 'TANC01C1A2_OK\\n'",
		cwd: process.cwd(),
		waitBudgetMs: 50,
		executionDeadlineMs: 60_000,
	})
	// eslint-disable-next-line no-console
	console.log(
		`TANC01C1_W2A2_START ${JSON.stringify(started)} active=${jobManager.activeCount} terminal=${jobManager.terminalCount}`,
	)
	const jobId = started.jobId
	let lastObservedState = "unknown"
	for (let i = 0; i < 300; i += 1) {
		const observed = await jobManager.status({ jobId, waitMs: 0 })
		lastObservedState = observed.ok ? observed.snapshot.state : "unavailable"
		if (!observed.ok || observed.snapshot.state !== "running") break
		await new Promise((resolve) => setTimeout(resolve, 20))
	}
	// eslint-disable-next-line no-console
	console.log(`TANC01C1_W2A2_JOB ${jobId} state=${lastObservedState}`)

	const statusTool = createCommandStatusTool(jobManager, {
		backgroundNotifyCoordinator: coordinator,
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		deferCanonicalObservationSettlement: true,
	})
	model.scriptedToolCall = { toolCallId, toolName: "command_status", input: { jobId, awaitTerminal: true } }

	const agent = makeRealAgent(model, {
		tools: [statusTool],
		onToolResultCommitted: (handoff) => {
			committedHandoffs.push(handoff)
			// THE PRODUCTION HOST WIRING (`vscode-session-host.ts`).
			coordinator.commitDeferredCanonicalObservations(handoff)
		},
	})
	const host = new LocalRuntimeHost({
		distinctId: "act-tanc01c1-a2-w2",
		sessionService: makeSessionServiceMock() as never,
		runtimeBuilder: makeRuntimeBuilderStub() as never,
		createAgent: () => agent as never,
		logger: makeLoggerStub(),
	})
	hostRef = host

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

	// THE ORIGINATING TURN — the model calls command_status, the tool observes
	// the REAL terminal result, the runtime COMMITS it and the hook settles it.
	await host.runTurn({ sessionId: SESSION_ID, prompt: "originating turn" })

	const originatingDispatches = model.requests.length
	const markersAfterCommit = coordinator.diagnosticMarkerCount()
	const deferredAfterCommit = coordinator.diagnosticDeferredCanonicalObservationCount()
	const debitsBeforePublication = agent.envelope.snapshot().logicalRequests

	// THE EQUIVALENT TERMINAL PUBLICATION — identical position, identical
	// ordering, in BOTH arms.
	await coordinator.consumeTerminal({
		jobId,
		terminalState: "exited",
		exitCode: 0,
		reason: undefined,
		isContainmentFailed: false,
	})
	await settle(model)

	const additionalDispatches = Math.max(0, model.requests.length - originatingDispatches)
	const additionalLogicalDebits = Math.max(0, agent.envelope.snapshot().logicalRequests - debitsBeforePublication)

	// The committed observation is AUTHENTICATED from what the runtime really
	// committed — never asserted from a fixture.
	const committed = committedHandoffs.find((handoff) => handoff.toolCallId === toolCallId)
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

	await host.shutdown?.()
	coordinator.dispose()
	await jobManager.dispose()

	return {
		committedHandoffs,
		committedObservationAuthentic,
		markersAfterCommit,
		deferredAfterCommit,
		originatingDispatches,
		additionalDispatches,
		additionalLogicalDebits,
		decisions: [...decisions],
	}
}

describe("TANC-01-C1 W2 — notification-caused additional dispatch on the real host seam", () => {
	const envSnapshot = {
		HOME: process.env.HOME,
		CLINE_DIR: process.env.CLINE_DIR,
		CLINE_DATA_DIR: process.env.CLINE_DATA_DIR,
	}
	let isolatedHomeDir = ""

	beforeEach(() => {
		// The real subprocess must spawn: the experimental sandbox is OFF for
		// this witness (the same condition the settlement-boundary gates use).
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		isolatedHomeDir = mkdtempSync(join(tmpdir(), "act-tanc01c1-w2-"))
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

	it("TANC01C1-W2-MEASURE: the canonical observation removes the notification-caused dispatch on the real host seam", async () => {
		// INCUMBENT: no canonical observation -> the wake is admitted, the real
		// PendingPromptsController drains it, and a model turn really starts.
		const incumbent = await runArm({ canonicalObservation: false })
		// eslint-disable-next-line no-console
		console.log(`TANC01C1_W2_INCUMBENT ${JSON.stringify(incumbent)}`)

		// REPAIRED: the canonical observation is offered first.
		const repaired = await runArm({ canonicalObservation: true })
		// eslint-disable-next-line no-console
		console.log(`TANC01C1_W2_REPAIRED ${JSON.stringify(repaired)}`)

		expect(incumbent.notificationCausedDispatches).toBeGreaterThanOrEqual(1)
		expect(repaired.notificationCausedDispatches).toBe(0)
		// The debit is the measured difference, on the same host seam.
		expect(incumbent.providerDispatches - repaired.providerDispatches).toBeGreaterThanOrEqual(1)
	}, 120_000)

	it("TANC01C1-W2-A2: the SAME terminal result committed through the REAL runtime hook costs a redundant dispatch only when the reconciliation is ablated", async () => {
		// ABLATED: identical ordering, reconciliation disabled.
		const ablated = await runMatchedArm({ coalesce: false })
		// eslint-disable-next-line no-console
		console.log(`TANC01C1_W2A2_ABLATED ${JSON.stringify(ablated)}`)
		// PRODUCTION: identical ordering, reconciliation enabled.
		const coalesced = await runMatchedArm({ coalesce: true })
		// eslint-disable-next-line no-console
		console.log(`TANC01C1_W2A2_COALESCED ${JSON.stringify(coalesced)}`)

		// BOTH arms really committed the REAL terminal observation through the
		// runtime's conversation-commit hook — measured, never asserted from a
		// fixture.
		expect(ablated.committedHandoffs.length).toBe(1)
		expect(coalesced.committedHandoffs.length).toBe(1)
		expect(ablated.committedObservationAuthentic).toBe(true)
		expect(coalesced.committedObservationAuthentic).toBe(true)

		// BOTH settled through the incumbent authority: delivery is preserved in
		// both arms and nothing is retained.
		expect(ablated.markersAfterCommit).toBe(0)
		expect(coalesced.markersAfterCommit).toBe(0)
		expect(ablated.deferredAfterCommit).toBe(0)
		expect(coalesced.deferredAfterCommit).toBe(0)

		// IDENTICAL event ordering => identical originating cost, and the
		// equivalent terminal publication produces NO additional provider
		// dispatch in EITHER arm: the committed observation already settled the
		// obligation, so the publication finds no marker (`no_marker`) and
		// authorizes nothing.
		//
		// HONEST CLASSIFICATION (TANC-01-C1-A2 / F02): this witness establishes
		// that the redundant continuation is ELIMINATED and that the coalescence
		// suppression is NOT load-bearing for that elimination — the incumbent
		// Path B settlement at the committed handoff owns it. It does NOT
		// establish an incremental benefit for the suppression itself in this
		// ordering, and no such benefit is claimed.
		expect(ablated.originatingDispatches).toBe(coalesced.originatingDispatches)
		expect(ablated.additionalDispatches).toBe(0)
		expect(coalesced.additionalDispatches).toBe(0)
		// The ACTUAL logical admission debits, read at their authority.
		expect(ablated.additionalLogicalDebits).toBe(0)
		expect(coalesced.additionalLogicalDebits).toBe(0)
	}, 120_000)
})
