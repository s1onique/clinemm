/**
 * ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01 (HOJO-01) — PRINCIPAL H1 WITNESS.
 *
 * OBJECTIVE UNDER TEST
 *
 *   The host already knows which background jobs completed. A default
 *   (non-notify) background job must have its terminal facts DELIVERED to the
 *   model at an incumbent, protocol-valid inference boundary, and the
 *   corresponding host-owned observation obligation must be settled by the
 *   host — WITHOUT the model issuing `command_status`.
 *
 * WHAT THIS WITNESS IS — AND PRECISELY WHAT IT IS NOT
 *
 *   A CONNECTED runtime witness. The actual runtime is the production
 *   `AgentRuntime` from `@cline/agents`; the model is a scripted `AgentModel`
 *   driven by the runtime itself; the execution tool is the production
 *   `createVscodeRunCommandsTool` factory; the job lifecycle is the production
 *   `CommandJobManager` (real jobs); the observation authority is the
 *   production `BackgroundNotifyCoordinator`.
 *
 *   Only two seams are test-owned:
 *     1. the model transport (scripted `AgentModel`), and
 *     2. the child-process settle barrier, which decides WHEN the real child
 *        exits. It never decides how the application observes or resumes.
 *
 *   CLASSIFICATION — THIS IS AN INJECTED-SUPERVISOR WITNESS, NOT A
 *   REAL-SUBPROCESS WITNESS.
 *
 *   Seam 2 above is an INJECTED SUPERVISOR: it substitutes the manager's
 *   `spawnFactory` (`makeSupervisor(controlled)`), so NO real child process
 *   is ever spawned and the terminal facts and outputs are SCRIPTED by the
 *   witness rather than produced by a real command. The job LIFECYCLE
 *   (admission, wait budget, deadline, terminal classification, the
 *   observation authority) is the real production one, but the EXECUTION is
 *   not.
 *
 *   This witness therefore establishes the DELIVERY AND SETTLEMENT CONTRACT
 *   under full determinism — which is exactly what it is for. It is NOT a
 *   real-subprocess qualification. The real-subprocess leg is supplied by
 *   `host-owned-job-observation01.hojo01-real-subprocess.test.ts`, which was
 *   imported from the independent implementation A (the remote-only commit
 *   `ddfbc79df85e689ae1965c773faa4ad6fc3ba710`) and rebound to the LOCAL,
 *   CONVERGED production delivery mechanism.
 *
 *   THE R5 MEASUREMENT IS NARROWER THAN "AUTONOMOUS RESUMPTION".
 *
 *   The R5 measurement below is taken BETWEEN TWO COMPLETED RUNTIME TURNS and
 *   uses an EXPLICIT SUBSEQUENT CONTINUE CALL. It establishes that waiting
 *   over unchanged state produces ZERO additional model invocations and that
 *   both obligations stay held while the jobs run. It does NOT prove
 *   AUTONOMOUS, EVENT-DRIVEN RESUMPTION — that is, it does not prove that
 *   the runtime resumes on its own when a host event arrives, without an
 *   explicit continue call. Autonomous resumption remains a LIVE-validation
 *   obligation and is deliberately NOT claimed here. The implementation was
 *   NOT expanded to close that evidence gap: no concrete safety defect was
 *   reproduced by it, and widening the implementation to manufacture the
 *   evidence would be exactly the kind of expansion this ACT forbids.
 *
 *   The witness NEVER calls `command_status`, never calls
 *   `consumeNonNotifyTerminalObservation`, never synthesizes a terminal receipt
 *   and never fabricates a tool result.
 *
 * WHAT IT ASSERTS (the H1 contract)
 *
 *   A. Two DEFAULT (non-notify) background jobs are launched through the real
 *      execution tool: one exits 0, one exits nonzero with identifiable
 *      bounded output.
 *   B. The scripted model never issues `command_status`.
 *   C. At the NEXT legitimate inference boundary (the follow-up turn), BOTH
 *      terminal facts are present in the ACTUAL model-facing request: both job
 *      identities, the correct exit statuses, and each job's bounded output.
 *   D. The corresponding host-owned observation obligations are settled by the
 *      host (the coordinator holds nothing outstanding).
 *
 *   On unmodified production source, C and D are the RED: the coordinator
 *   retains the facts but no delivery boundary transports them, so only model
 *   polling (`command_status`) could settle them — which this witness forbids.
 *
 * Runs only under `apps/vscode/vitest.config.c2-4-c-bridge.ts` because it uses
 * the `@cline-internal/core/...` deep-relative aliases declared only there.
 */

import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { AgentRuntime } from "@cline/agents"
import type {
	AgentMessage,
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentResult,
	AgentRuntimeEvent,
	AgentRuntimeHooks,
	AgentRuntimeRecoverySnapshot,
	AgentTool,
	ITelemetryService,
	LiveAgentRuntimeStateSnapshot,
} from "@cline/shared"
import { agentMessagesToMessagesWithMetadata } from "@cline-internal/core/runtime/config/agent-message-codec"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { StateManager } from "@/core/storage/StateManager"
import { HostProvider } from "@/hosts/host-provider"
import { createStorageContext } from "@/shared/storage/storage-context"
import { BackgroundNotifyCoordinator, recordTerminalReceiptFromLifecycle } from "../background-notify-coordinator"
import { CommandJobManager, type CommandJobLifecycleEvent } from "../command-job-manager"
import { composeHostOwnedJobObservationDelivery } from "../host-owned-job-observation-delivery"
import { createVscodeRunCommandsTool } from "../vscode-run-commands-tool"

/**
 * Scripted model — the ONLY mocked LLM surface.
 */
type ModelStep = (request: AgentModelRequest) => Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>

class ScriptedModel implements AgentModel {
	public readonly requests: AgentModelRequest[] = []
	/** Every tool NAME the scripted steps asked for, in emission order. */
	public readonly requestedToolNames: string[] = []

	constructor(private readonly steps: ModelStep[]) {}

	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		if (!step) {
			throw new Error("[hojo01] no scripted model step available")
		}
		return toAsyncIterable(step(request))
	}
}

async function* toAsyncIterable(
	events: Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>,
): AsyncIterable<AgentModelEvent> {
	for await (const event of events) {
		yield event
	}
}

function createTelemetryMock(): ITelemetryService {
	return {
		capture: vi.fn(),
		captureRequired: vi.fn(),
		setDistinctId: vi.fn(),
		setMetadata: vi.fn(),
		updateMetadata: vi.fn(),
		setCommonProperties: vi.fn(),
		updateCommonProperties: vi.fn(),
		isEnabled: () => true,
		recordCounter: vi.fn(),
		recordHistogram: vi.fn(),
		recordGauge: vi.fn(),
		flush: vi.fn(async () => undefined),
		dispose: vi.fn(async () => undefined),
	} as unknown as ITelemetryService
}

/**
 * Deterministic child-process supervisor.
 *
 * The REAL `CommandJobManager` owns admission, the wait budget, the deadline,
 * the terminal classification and the terminal fact. The supervisor only
 * decides WHEN the real child's exit promise resolves, so both jobs are
 * genuinely `running` when the tool hands back the RUNNING envelope.
 */
interface ControlledJob {
	release: () => void
	exitCode: number
	output: string
}

function makeSupervisor(jobs: ControlledJob[]) {
	let index = 0
	return (() => {
		const job = jobs[index]
		index += 1
		if (!job) {
			throw new Error("[hojo01] supervisor asked for more jobs than the witness scripted")
		}
		const myIndex = index
		const exit = new Promise<{ exitCode: number; signal: NodeJS.Signals | null }>((resolve) => {
			job.release = () => resolve({ exitCode: job.exitCode, signal: null })
		})
		return {
			exit,
			killTree: vi.fn().mockResolvedValue(undefined),
			terminateTree: vi.fn().mockResolvedValue({
				escalated: false,
				gracefulSignal: "SIGTERM" as NodeJS.Signals,
				signal: null,
			}),
			stdoutSnapshot: () => ({ text: job.output, totalChars: job.output.length, dropped: false }),
			stderrSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
			pid: 5150 + myIndex,
			pgid: 5150 + myIndex,
		}
	}) as never
}

/**
 * AgentRuntime-backed adapter — the SessionRuntime-shaped surface.
 *
 * Each `run()` creates a fresh REAL `AgentRuntime` sharing the scripted model
 * and the real execution tool (mirroring how the production `SessionRuntime`
 * executes a run). `continue()` reuses that runtime, so the follow-up turn is a
 * continuation of the SAME conversation — a legitimate incumbent inference
 * boundary rather than a synthetic new session.
 */
const SESSION_ID = "sess-hojo01"
const TASK_ID = "task-hojo01"

class AgentRuntimeBackedAdapter {
	private readonly listeners = new Set<(event: AgentRuntimeEvent) => void>()
	private readonly recoveryListeners = new Set<(sessionId: string, recovery: AgentRuntimeRecoverySnapshot) => void>()
	private activeRuntime: AgentRuntime | null = null
	private persistedRuntime: AgentRuntime | null = null

	constructor(private readonly createRuntime: () => AgentRuntime) {}

	canStartRun(): boolean {
		return this.activeRuntime === null
	}

	subscribeRuntimeEvents(listener: (event: AgentRuntimeEvent) => void): () => void {
		this.listeners.add(listener)
		return () => {
			this.listeners.delete(listener)
		}
	}

	subscribeEvents(listener: (event: AgentRuntimeEvent) => void): () => void {
		return this.subscribeRuntimeEvents(listener)
	}

	subscribeRecoveryStateChange(
		listener: (sessionId: string, recovery: AgentRuntimeRecoverySnapshot) => void,
	): () => void {
		this.recoveryListeners.add(listener)
		return () => {
			this.recoveryListeners.delete(listener)
		}
	}

	getMessages(): readonly AgentMessage[] {
		const rt = this.activeRuntime ?? this.persistedRuntime
		return rt?.snapshot()?.messages ?? []
	}

	getAgentId(): string {
		return (this.activeRuntime ?? this.persistedRuntime)?.snapshot()?.agentId ?? "agent-hojo01"
	}

	getConversationId(): string {
		return "conv-hojo01"
	}

	async run(userMessage: string): Promise<AgentResult> {
		const runtime = this.createRuntime()
		this.activeRuntime = runtime
		const unsubscribe = runtime.subscribe((event: AgentRuntimeEvent) => {
			for (const listener of this.listeners) {
				listener(event)
			}
		})
		try {
			const startedAt = new Date()
			return this.toAgentResult(await runtime.run(userMessage), startedAt)
		} finally {
			unsubscribe()
			this.activeRuntime = null
			this.persistedRuntime = runtime
		}
	}

	async continue(userMessage?: string): Promise<AgentResult> {
		const runtime = this.persistedRuntime
		if (!runtime) {
			throw new Error("[hojo01] continue() before run()")
		}
		this.activeRuntime = runtime
		const unsubscribe = runtime.subscribe((event: AgentRuntimeEvent) => {
			for (const listener of this.listeners) {
				listener(event)
			}
		})
		try {
			const startedAt = new Date()
			return this.toAgentResult(await runtime.continue(userMessage ?? ""), startedAt)
		} finally {
			unsubscribe()
			this.activeRuntime = null
		}
	}

	abort(): void {
		this.activeRuntime?.abort()
	}

	async shutdown(): Promise<void> {
		this.activeRuntime = null
		this.persistedRuntime = null
	}

	snapshot(): LiveAgentRuntimeStateSnapshot | undefined {
		return (this.activeRuntime ?? this.persistedRuntime)?.snapshot() as LiveAgentRuntimeStateSnapshot | undefined
	}

	/**
	 * Wrap the REAL `AgentRunResult` into `AgentResult` the way the production
	 * `SessionRuntime.buildLegacyResult` does, including the REAL
	 * `agentMessagesToMessagesWithMetadata` conversion the host's
	 * `withLatestAssistantTurnMetadata` requires.
	 */
	private toAgentResult(runResult: Awaited<ReturnType<AgentRuntime["run"]>>, startedAt: Date): AgentResult {
		const endedAt = new Date()
		const finishReason: AgentResult["finishReason"] =
			runResult.status === "failed" ? "error" : runResult.status === "aborted" ? "aborted" : "completed"
		return {
			text:
				(runResult.status === "failed" ? runResult.error?.message : undefined) || runResult.outputText || "",
			usage: {
				inputTokens: runResult.usage.inputTokens,
				outputTokens: runResult.usage.outputTokens,
				cacheReadTokens: runResult.usage.cacheReadTokens,
				cacheWriteTokens: runResult.usage.cacheWriteTokens,
				totalCost: runResult.usage.totalCost,
			},
			messages: agentMessagesToMessagesWithMetadata(runResult.messages),
			toolCalls: [],
			iterations: runResult.iterations,
			finishReason,
			model: { id: "mock-model", provider: "mock-provider" },
			startedAt,
			endedAt,
			durationMs: endedAt.getTime() - startedAt.getTime(),
		}
	}
}

/**
 * Poll a test-side predicate. Observation only — it never drives production.
 */
async function waitUntil(predicate: () => boolean, timeoutMs = 10_000, label = "condition"): Promise<void> {
	const deadline = Date.now() + timeoutMs
	while (Date.now() < deadline) {
		if (predicate()) return
		await new Promise((resolve) => setTimeout(resolve, 25))
	}
	throw new Error(`[hojo01] timed out waiting for ${label}`)
}

async function settleMicrotasks(times = 10): Promise<void> {
	for (let i = 0; i < times; i += 1) {
		await new Promise((resolve) => setImmediate(resolve))
	}
}

/** Concatenate every string part the model ACTUALLY received in this request. */
function requestText(request: AgentModelRequest): string {
	const parts: string[] = []
	for (const message of request.messages) {
		for (const content of message.content as unknown as Array<Record<string, unknown>>) {
			for (const value of Object.values(content)) {
				if (typeof value === "string") {
					parts.push(value)
				}
			}
		}
	}
	return parts.join("\n")
}

const JOB_ONE_OUTPUT = "HOJO01_JOB_ONE_SUCCESS_OUTPUT"
const JOB_TWO_OUTPUT = "HOJO01_JOB_TWO_FAILURE_OUTPUT"
const JOB_TWO_EXIT = 7

describe("ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01 / HOJO01 — principal H1 witness", () => {
	const envSnapshot = {
		HOME: process.env.HOME,
		CLINE_DIR: process.env.CLINE_DIR,
		CLINEMM_EXPERIMENTAL_SANDBOX: process.env.CLINEMM_EXPERIMENTAL_SANDBOX,
	}
	let isolatedHomeDir = ""
	let manager: CommandJobManager | undefined

	beforeAll(async () => {
		// `HostProvider.initialize` is called once at extension activation. The
		// REAL `StateManager.initialize` path resolves the telemetry environment
		// through it, so it must be present first. The clients are inert stubs —
		// only their SHAPE is needed and no host API is exercised by this
		// witness.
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
			"/tmp/hojo01-mock-extension",
			join(tmpdir(), "hojo01-global-storage"),
		)
		// The production `createVscodeRunCommandsTool` factory reads the
		// terminal-profile setting through the REAL StateManager
		// (`takeShellSnapshot` -> `StateManager.get().getGlobalSettingsKey`).
		// Initialize it ONCE against an isolated clineDir so the factory
		// exercises the real settings path rather than a stub. It is
		// initialized once because `StateManager.initialize` refuses to run
		// twice.
		await StateManager.initialize(
			createStorageContext({
				clineDir: mkdtempSync(join(tmpdir(), "hojo01-state-")),
				workspacePath: tmpdir(),
			}),
		)
	})

	beforeEach(() => {
		// HOST-SUBSTRATE workaround only: the darwin experimental seatbelt is
		// unavailable in the vitest worker, so the REAL manager takes the
		// classic spawn path — which is the path the supervisor seam below
		// substitutes. This changes WHICH spawn path runs, never the job
		// lifecycle, admission, wait budget, terminal classification or the
		// observation authority under test.
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		isolatedHomeDir = mkdtempSync(join(tmpdir(), "hojo01-"))
		process.env.HOME = isolatedHomeDir
		process.env.CLINE_DIR = join(isolatedHomeDir, ".cline")
	})

	afterEach(async () => {
		await manager?.dispose()
		manager = undefined
		process.env.HOME = envSnapshot.HOME
		process.env.CLINE_DIR = envSnapshot.CLINE_DIR
		if (envSnapshot.CLINEMM_EXPERIMENTAL_SANDBOX === undefined) {
			delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		} else {
			process.env.CLINEMM_EXPERIMENTAL_SANDBOX = envSnapshot.CLINEMM_EXPERIMENTAL_SANDBOX
		}
		rmSync(isolatedHomeDir, { recursive: true, force: true })
		vi.restoreAllMocks()
	})

	it("HOJO01-H1: both default non-notify terminal facts reach the actual model request and the host settles them", async () => {
		// ------------------------------------------------------------------
		// REAL observation authority (production coordinator).
		// ------------------------------------------------------------------
		const immediateWakes: string[] = []
		const coordinator = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			// Notify-enabled jobs deliver through this seam. A default
			// (non-notify) job must NOT depend on an immediate interruption, so
			// any delivery here is recorded and asserted empty.
			enqueueTerminalWake: async ({ jobId }) => {
				immediateWakes.push(String(jobId ?? ""))
				return { kind: "delivered" as const }
			},
			now: () => Date.now(),
		})

		// ------------------------------------------------------------------
		// REAL job manager with a witness-controlled settle barrier.
		// ------------------------------------------------------------------
		const controlled: ControlledJob[] = [
			{ release: () => {}, exitCode: 0, output: JOB_ONE_OUTPUT },
			{ release: () => {}, exitCode: JOB_TWO_EXIT, output: JOB_TWO_OUTPUT },
		]
		const lifecycleEvents: CommandJobLifecycleEvent[] = []
		manager = new CommandJobManager({
			spawnFactory: makeSupervisor(controlled),
			onCommandJobLifecycle: (event) => {
				lifecycleEvents.push(event)
				// Production wiring: the host records the compact terminal
				// receipt at the manager's terminal-fact seam (the same call
				// `SdkController.handleCommandJobLifecycle` makes).
				recordTerminalReceiptFromLifecycle(coordinator, event)
			},
		})
		const jobManager = manager

		// ------------------------------------------------------------------
		// REAL production execution tool — DEFAULT (non-notify) path.
		// ------------------------------------------------------------------
		const runCommands: AgentTool<unknown, unknown> = createVscodeRunCommandsTool({
			cwd: isolatedHomeDir,
			getTerminalManager: () => {
				throw new Error("[hojo01] backgroundExec must not touch the terminal manager")
			},
			vscodeTerminalExecutionMode: "backgroundExec",
			commandJobManager: jobManager,
			backgroundWaitBudgetMs: 50,
			backgroundExecutionDeadlineMs: 60_000,
			backgroundNotifyCoordinator: coordinator,
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		})

		// ------------------------------------------------------------------
		// Scripted model: turn 1 launches BOTH jobs WITHOUT
		// `notifyOnCompletion`; the follow-up turn is the next legitimate
		// inference boundary.
		// ------------------------------------------------------------------
		const model = new ScriptedModel([
			() => {
				model.requestedToolNames.push("run_commands", "run_commands")
				return [
					{
						type: "tool-call-delta" as const,
						toolCallId: "hojo01_call_one",
						toolName: "run_commands",
						inputText: JSON.stringify({ commands: ["echo HOJO01_JOB_ONE"] }),
					},
					{
						type: "tool-call-delta" as const,
						toolCallId: "hojo01_call_two",
						toolName: "run_commands",
						inputText: JSON.stringify({ commands: ["echo HOJO01_JOB_TWO"] }),
					},
					{ type: "finish" as const, reason: "tool-calls" as const },
				]
			},
			// After seeing the two RUNNING envelopes the model ends its turn.
			() => [
				{ type: "text-delta" as const, text: "both jobs launched" },
				{ type: "finish" as const, reason: "stop" as const },
			],
			// The follow-up turn: subsequent semantic work over the finished jobs.
			() => [
				{ type: "text-delta" as const, text: "continuing" },
				{ type: "finish" as const, reason: "stop" as const },
			],
			// The COMPLETION ATTEMPT: the model proposes completion after the
			// host delivered both terminal facts.
			() => [
				{ type: "text-delta" as const, text: "completing the task" },
				{ type: "finish" as const, reason: "stop" as const },
			],
		])

		const adapter = new AgentRuntimeBackedAdapter(
			() =>
				new AgentRuntime({
					// The host-owned session id the runtime publishes on
					// `snapshot.sessionId`. Production sources this from
					// `CoreSessionConfig.sessionId`; the delivery composition
					// resolves the observation owner from it.
					sessionId: SESSION_ID,
					model,
					tools: [runCommands],
					telemetry: createTelemetryMock(),
					// ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01 (HOJO-01): the
					// PRODUCTION delivery composition. This is the same function
					// the production session-config seams install, so the
					// witness exercises the real transport rather than a
					// mirrored one.
					hooks: composeHostOwnedJobObservationDelivery({} as AgentRuntimeHooks, {
						coordinator,
						resolveTaskId: () => TASK_ID,
					}),
				}),
		)

		// ------------------------------------------------------------------
		// TURN 1 — launch both DEFAULT (non-notify) background jobs.
		// ------------------------------------------------------------------
		const firstTurn = await adapter.run("launch two background jobs")
		expect(firstTurn.finishReason).toBe("completed")

		await waitUntil(() => jobManager.getActiveJobIds().length === 2, 10_000, "two active jobs")
		const jobIds = jobManager.getActiveJobIds()
		expect(jobIds).toHaveLength(2)

		// The host owns an observation obligation for BOTH jobs.
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(2)

		// Default non-notify must NOT cause an unnecessary immediate interruption.
		expect(immediateWakes).toHaveLength(0)

		// ------------------------------------------------------------------
		// R5 — WAITING & CONTEXT CONSERVATION, measured on MODEL INVOCATIONS.
		//
		// While the job is still RUNNING there is no productive work remaining, so
		// the wait must use the incumbent event-driven path: the wait window must
		// produce ZERO additional MODEL invocations (a hook-call count would not
		// prove this), deliver nothing, and keep both obligations held.
		// ------------------------------------------------------------------
		const invocationsAtWaitStart = model.requests.length
		const heldDuringWait = coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)
		await settleMicrotasks(20)
		await new Promise((resolve) => setTimeout(resolve, 150))
		const waitingModelInvocations = model.requests.length - invocationsAtWaitStart
		expect(waitingModelInvocations, "waiting over unchanged state makes NO model invocation").toBe(0)
		expect(heldDuringWait, "both obligations are held while the jobs run").toBe(2)
		const lastWaitingRequest = requestText(model.requests[model.requests.length - 1] as AgentModelRequest)
		expect(lastWaitingRequest.includes("Finished jobs:"), "a RUNNING job is never delivered").toBe(false)
		expect(model.requestedToolNames).not.toContain("command_status")

		// ------------------------------------------------------------------
		// Both jobs reach terminal state for real.
		// ------------------------------------------------------------------
		for (const job of controlled) {
			job.release()
		}
		await waitUntil(() => jobManager.activeCount === 0, 20_000, "both jobs terminal")
		await settleMicrotasks()

		// R5 (continued): TERMINALIZATION DOES NOT ITSELF INVOKE THE MODEL.
		// The host resumes the runtime through the incumbent event-driven path;
		// it must not manufacture an inference to announce the fact, and the
		// fact must not be missed either (turn 2 below delivers it).
		expect(
			model.requests.length - invocationsAtWaitStart,
			"terminalization adds no model invocation of its own",
		).toBe(0)

		// The host KNOWS both jobs completed: it still owns both obligations.
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(2)
		expect(lifecycleEvents.some((e) => e.event === "command_job_terminal_committed")).toBe(true)

		// ------------------------------------------------------------------
		// TURN 2 — the next legitimate inference boundary.
		// ------------------------------------------------------------------
		const secondTurn = await adapter.continue("summarize the finished jobs")
		expect(secondTurn.finishReason).toBe("completed")

		// No model-originated observation draining anywhere in this witness.
		expect(model.requestedToolNames).not.toContain("command_status")

		// ------------------------------------------------------------------
		// H1 CONTRACT — the ACTUAL follow-up request must carry BOTH terminal
		// facts: identities, exit status and bounded output.
		// ------------------------------------------------------------------
		const followUpRequest = model.requests[model.requests.length - 1]
		expect(followUpRequest).toBeDefined()
		const delivered = requestText(followUpRequest as AgentModelRequest)

		const evidence = {
			jobIds,
			jobOneDelivered: jobIds[0] ? delivered.includes(jobIds[0]) : false,
			jobTwoDelivered: jobIds[1] ? delivered.includes(jobIds[1]) : false,
			jobOneOutputDelivered: delivered.includes(JOB_ONE_OUTPUT),
			jobTwoOutputDelivered: delivered.includes(JOB_TWO_OUTPUT),
			jobTwoExitStatusDelivered: new RegExp(
				`(exit[_ ]?code\\D{0,4}|exit\\D{0,4})${JOB_TWO_EXIT}`,
				"i",
			).test(delivered),
			unsettledAfterFollowUp: coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID),
			immediateWakes,
			// R5: MODEL invocations observed during the waiting window, and the
			// total invocation count across the whole connected journey.
			waitingModelInvocations,
			modelInvocationsAtWaitStart: invocationsAtWaitStart,
			modelRequestCount: model.requests.length,
			requestedToolNames: model.requestedToolNames,
		}
		console.log("\n[HOJO01-H1 EVIDENCE]\n" + JSON.stringify(evidence, null, 2))

		expect(evidence.jobOneDelivered, "successful job identity reached the model").toBe(true)
		expect(evidence.jobTwoDelivered, "failed job identity reached the model").toBe(true)
		expect(evidence.jobOneOutputDelivered, "successful job bounded output reached the model").toBe(true)
		expect(evidence.jobTwoOutputDelivered, "failed job bounded output reached the model").toBe(true)
		expect(evidence.jobTwoExitStatusDelivered, "failed job exit status reached the model").toBe(true)
		expect(evidence.unsettledAfterFollowUp, "host settled both observation obligations").toBe(0)

		// ------------------------------------------------------------------
		// TURN 3 — the COMPLETION ATTEMPT.
		//
		// Q1's fourth conjunct: task completion is evaluated TRUTHFULLY. The
		// model saw the failed job's nonzero exit status, so it can neither
		// claim an unqualified success nor be blocked by an obligation the host
		// already settled. The host held NOTHING at this boundary, so the
		// completion is admitted without any model-generated observation drain.
		// ------------------------------------------------------------------
		const heldAtCompletion = coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)
		expect(heldAtCompletion, "no observation obligation blocks the completion attempt").toBe(0)

		const completionTurn = await adapter.continue("the failed job must be reported; completing now")
		expect(completionTurn.finishReason).toBe("completed")

		// The completion request did NOT re-deliver the same facts (the claim is
		// one-shot), so no repeated inference over unchanged observation state.
		const completionRequest = requestText(model.requests[model.requests.length - 1] as AgentModelRequest)
		expect(
			completionRequest.includes("Finished jobs:"),
			"unchanged terminal facts are not re-delivered on a later request",
		).toBe(false)

		// Still zero model-originated status calls, across every turn.
		expect(model.requestedToolNames).not.toContain("command_status")
		console.log(
			"[HOJO01-H1 COMPLETION] heldAtCompletion=" +
				String(heldAtCompletion) +
				" reDelivered=" +
				String(completionRequest.includes("Finished jobs:")) +
				" modelRequestCount=" +
				String(model.requests.length),
		)
	})
})


