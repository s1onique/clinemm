/**
 * ACT-CLINEMM-EAC-TOCA-C5-C3-C1-COMMITTED-HANDOFF-FORMAL-QUALIFICATION-01
 * W1 — THE COMPOSED PRODUCTION WITNESS (R01-C).
 *
 * PURPOSE: compose the accepted committed-result handoff repair through the
 * REAL production authorities in ONE fixture:
 *
 *   LocalRuntimeHost.startSession (real)
 *     -> splitCoreSessionConfig (real)
 *     -> host `agentConfig` literal (real; forwards onToolResultCommitted)
 *     -> createAgentRuntimeConfig (real builder; forwards onToolResultCommitted)
 *     -> AgentRuntime (real; notifyToolResultCommitted at the committed seam)
 *     -> configured host hook (production closure: commitDeferredCanonicalObservations)
 *     -> BackgroundNotifyCoordinator (real obligation store / settlement authority)
 *     -> CommandJobManager (real subprocess job J)
 *     -> createCommandStatusTool (real tool, deferCanonicalObservationSettlement ON)
 *     -> SdkSessionEventCoordinator (real completion admission / publisher)
 *
 * SUBSTITUTIONS (disclosed): the provider transport is a scripted AgentModel;
 * the legacy Elm completion-authority test provider is injected at the
 * established SdkSessionEventCoordinatorOptions seam; the host's session
 * service / runtime builder are the same stubs the incumbent bridge witnesses
 * install at the LocalRuntimeHostOptions seam. Nothing that decides
 * settlement, admission or publication is stubbed.
 *
 * Evidence class: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE).
 */
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { AgentRuntime, createAgentRuntime } from "@cline/agents"
import type { AgentConfig, AgentModel, AgentModelEvent, AgentModelRequest, BasicLogger } from "@cline/shared"
// L05/R06: the PRODUCTION canonical exhausted-recovery stop reason (the value
// the production terminal authority concludes).
import { EXECUTION_STAGNATION_TERMINATION_REASON } from "@cline/shared"
import { setClineDir, setHomeDir } from "@cline/shared/storage"
import { createAgentRuntimeConfig } from "@cline-internal/core/runtime/config/agent-runtime-config-builder"
import { LocalRuntimeHost } from "@cline-internal/core/runtime/host/local-runtime-host"
import { splitCoreSessionConfig } from "@cline-internal/core/runtime/host/runtime-host"
// ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRECTION01: the REAL production
// `SessionRuntime` orchestrator — the exact object production installs as
// `ActiveSession.agent` and the one that clears `activeRuntime` on teardown.
import { SessionRuntime } from "@cline-internal/core/runtime/orchestration/session-runtime-orchestrator"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	MAX_DEFERRED_CANONICAL_INVOCATIONS,
	recordTerminalReceiptFromLifecycle,
} from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { createCommandStatusTool } from "../command-status-tool"
import { MessageIdMinter } from "../message-id-minter"
import { createAuthorizedBoundedObservationEligibility } from "../observation-eligibility"
import { MessageTranslatorState } from "../message-translator"
import { SdkFollowupCoordinator } from "../sdk-followup-coordinator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"
import { legacyHarnessElmProvider } from "./completion-authority-elm-test-provider.h03"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn(), trace: vi.fn() },
}))

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			// L05/R06: the REAL production session-config producer
			// (`buildSessionConfig`) reads the provider/model selection from
			// the host state; the mock supplies the same stub provider/model
			// the fixture session already declares.
			getApiConfiguration: () => ({
				actModeApiProvider: "mock-provider",
				actModeApiModelId: "mock-model",
				planModeApiProvider: "mock-provider",
				planModeApiModelId: "mock-model",
			}),
			// L05/R06: the REAL production session-config producer reads the
			// persisted auto-approval settings; an ABSENT value is a valid
			// production state (the host simply does not enable the terminal
			// completion tool). Every other global setting keeps the incumbent
			// stub value.
			getGlobalSettingsKey: (key: string) => (key === "autoApprovalSettings" ? undefined : "default"),
			getGlobalStateKey: () => undefined,
			setGlobalState: vi.fn(),
		}),
	},
}))

const SESSION_ID = "sess-c5c3c1-composed"
const TASK_ID = "task-c5c3c1-composed"
const FOREIGN_SESSION_ID = "sess-c5c3c1-foreign"
const FOREIGN_TASK_ID = "task-c5c3c1-foreign"
const FOREIGN_JOB_ID = "cmd_c5c3c1_foreign"
const TOOL_CALL_ID = "call-c5c3c1-1"

type CommitHandoff = { toolCallId: string; toolName: string; isError: boolean; output: unknown }

interface ContinuationSend {
	readonly sessionId: string
	readonly taskId?: string | undefined
	readonly prompt: string
	readonly delivery: "queue"
	readonly jobId?: string
}

/**
 * The scripted provider transport. Each `stream()` call is one provider
 * dispatch; the script never decides settlement or admission. When
 * `commandStatusToolCall` is armed and its `dispatchIndex` is reached, the
 * transport emits ONE tool call for the REAL `command_status` tool and
 * finishes the dispatch with reason `tool-calls`; every other dispatch is a
 * plain terminal text turn.
 */
class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	commandStatusToolCall:
		| {
				dispatchIndex: number
				toolCallId: string
				jobId: string
				/**
				 * D01: the exact argument object the scripted model supplies for
				 * the armed `command_status` call. Absent ⇒ the incumbent
				 * `{ jobId, awaitTerminal: true }`. A RUNNING job is observed
				 * with an immediate snapshot (`waitMs: 0`), the shape the real
				 * tool reserves for a job it must NOT wait on.
				 */
				input?: Record<string, unknown>
		  }
		| undefined
	/**
	 * L05/R06 NO-PROGRESS BURST: every dispatch in the CONTIGUOUS range
	 * [firstDispatchIndex, firstDispatchIndex + rounds) emits ONE authentic
	 * `command_status` observation of the SAME job J. Every dispatch outside
	 * the range is the incumbent plain terminal text turn. The script decides
	 * neither settlement, admission, stagnation accounting nor termination: it
	 * only supplies the tool call the model elected to make.
	 */
	commandStatusBurst:
		| {
				firstDispatchIndex: number
				rounds: number
				jobId: string
				toolCallIdPrefix: string
				/**
				 * ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRECTION01 W1: the exact
				 * argument object the scripted model supplies for the burst's
				 * `command_status` call. Absent ⇒ the incumbent
				 * `{ jobId, awaitTerminal: true }` (terminal jobs). The REAL
				 * SessionRuntime witness observes a genuinely RUNNING job with
				 * an immediate snapshot (`waitMs: 0`), which is the shape the
				 * production observation-eligibility predicate authorizes.
				 */
				input?: Record<string, unknown>
		  }
		| undefined
	/**
	 * D06: MULTIPLE tool calls within ONE actual provider dispatch. At
	 * `dispatchIndex` the transport emits one `tool-call-delta` per entry, in
	 * the given order, and finishes the dispatch with reason `tool-calls`. The
	 * transport decides neither how the batch executes (the real runtime owns
	 * tool-group execution) nor in which order the results commit (the real
	 * runtime's commitment boundary owns that).
	 */
	commandStatusBatch:
		| {
				dispatchIndex: number
				calls: readonly {
					toolCallId: string
					jobId: string
					input?: Record<string, unknown>
				}[]
		  }
		| undefined
	/**
	 * L05/L06/R05-queued: an observation-only callback invoked WHILE a provider
	 * dispatch is in flight, so a witness can queue a production continuation
	 * deterministically during the run (before the recovery authority is
	 * exhausted). It decides no admission, no settlement and no dispatch.
	 */
	onDispatch: ((dispatchIndex: number) => void) | undefined

	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		const dispatchIndex = this.requests.length
		this.requests.push(request)
		this.onDispatch?.(dispatchIndex)
		const armed = this.commandStatusToolCall
		const burst = this.commandStatusBurst
		const batch = this.commandStatusBatch
		const burstOffset = burst ? dispatchIndex - burst.firstDispatchIndex : -1
		const toolCallFor = (
			toolCallId: string,
			jobId: string,
			inputOverride?: Record<string, unknown>,
		): AgentModelEvent[] => [
			{
				type: "tool-call-delta",
				toolCallId,
				toolName: "command_status",
				input: inputOverride ?? { jobId, awaitTerminal: true },
			},
			{ type: "finish", reason: "tool-calls" },
		]
		// D06: several tool calls in ONE provider dispatch — one event per
		// call, in the declared order, then the `tool-calls` finish.
		const batchCallEvents = (calls: NonNullable<ScriptedModel["commandStatusBatch"]>["calls"]): AgentModelEvent[] => {
			const list: AgentModelEvent[] = []
			for (const call of calls) {
				list.push({
					type: "tool-call-delta",
					toolCallId: call.toolCallId,
					toolName: "command_status",
					input: call.input ?? { jobId: call.jobId, awaitTerminal: true },
				})
			}
			list.push({ type: "finish", reason: "tool-calls" })
			return list
		}
		const events: AgentModelEvent[] =
			armed && armed.dispatchIndex === dispatchIndex
				? toolCallFor(armed.toolCallId, armed.jobId, armed.input)
				: batch && batch.dispatchIndex === dispatchIndex
					? batchCallEvents(batch.calls)
					: burst && burstOffset >= 0 && burstOffset < burst.rounds
						? toolCallFor(
								`${burst.toolCallIdPrefix}-${String(burstOffset).padStart(2, "0")}`,
								burst.jobId,
								burst.input,
							)
						: [
								{ type: "text-delta", text: "turn complete" },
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

/**
 * ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRECTION01 / L07/R07 bounded discriminator.
 *
 * Faults ONLY the runtime's diagnostic observation-collection READ at its real
 * capture boundary. The runtime itself is the REAL `AgentRuntime` produced by
 * the production factory; its run, its terminal recovery decision and its
 * applied outcome are the REAL production behaviour. The faulted read is the
 * exact condition the discriminator names:
 *
 *   - "unavailable"    → the read returns `undefined` (no observation to
 *                        collect);
 *   - "capture_failed" → the read returns the runtime's own fail-closed
 *                        `capture_failed` snapshot;
 *   - "throws"         → the read throws.
 *
 * Nothing else on the runtime is replaced.
 */
function applyDecisionSnapshotReadFault(
	runtime: AgentRuntime,
	fault: "unavailable" | "capture_failed" | "throws" | undefined,
	onCall?: () => void,
): void {
	if (fault === undefined) return
	const target = runtime as unknown as {
		executionStagnationDecisionSnapshot: () => unknown
	}
	const intactRead = target.executionStagnationDecisionSnapshot.bind(runtime)
	// Identity observation: assert that the REAL read is intact before faulting
	// it, so the witness cannot pass against a runtime that never had one.
	if (typeof intactRead !== "function") {
		throw new Error("the REAL AgentRuntime must publish its decision-snapshot read")
	}
	target.executionStagnationDecisionSnapshot = () => {
		onCall?.()
		if (fault === "throws") {
			throw new Error("observation collection failed at the diagnostic capture boundary")
		}
		if (fault === "unavailable") {
			return undefined
		}
		return {
			availability: "capture_failed",
			observedAt: new Date().toISOString(),
			records: [],
			retainedCount: 0,
			maxRecords: 0,
			maxBytes: 0,
		}
	}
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
				prompt: "",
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

/**
 * The host expects an `AgentRuntime`-shaped agent. This adapter exposes the
 * REAL runtime and only completes the `AgentResult` projection the host reads
 * (every defined runtime field wins). No scheduling, dispatch or admission
 * decision is taken by the adapter.
 */
function makeHostAgent(runtime: AgentRuntime) {
	let running = false
	const run = async (prompt: string) => {
		running = true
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
			return { ...shell, ...defined }
		} finally {
			running = false
		}
	}
	return {
		run,
		// L05/L06/R05: the host supplies the operator's prompt to `continue`;
		// forward it so the resumed run's provider request carries it.
		continue: async (input?: unknown) => run(typeof input === "string" ? input : ""),
		canStartRun: () => !running,
		abort: () => {},
		subscribeEvents: () => () => {},
		subscribeRecoveryStateChange: () => () => {},
		getAgentId: () => "agent-c5c3c1",
		getConversationId: () => "conv-c5c3c1",
		shutdown: async () => {},
		getMessages: () => runtime.snapshot().messages,
		// ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRECTION01: the production
		// `ActiveSession.agent` (a `SessionRuntime`) publishes the ACTIVE
		// `AgentRuntime`'s own read-only snapshot and decision snapshot. This
		// adapter only OBSERVES them through the REAL runtime's own methods —
		// it takes no decision and substitutes no value.
		snapshot: () => runtime.snapshot(),
		executionStagnationDecisionSnapshot: () => runtime.executionStagnationDecisionSnapshot(),
	}
}

const agentEvent = (sessionId: string, event: Record<string, unknown>): never =>
	({
		type: "agent_event",
		payload: { sessionId, event },
	}) as never

async function drainContinuationTrigger(): Promise<void> {
	for (let i = 0; i < 20; i += 1) {
		await new Promise((r) => setImmediate(r))
	}
	await new Promise((r) => setTimeout(r, 25))
}

type SetTurnPhaseFn = NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>
type PhaseValue = Parameters<SetTurnPhaseFn>[0]
type PhaseWriter = Parameters<SetTurnPhaseFn>[2]

interface PreCommitObservation {
	outstandingBeforeCommit: readonly string[] | undefined
	deferredCountBeforeCommit: number | undefined
	transcriptHasToolResult: boolean | undefined
}

interface ComposedFixture {
	readonly host: LocalRuntimeHost
	readonly manager: CommandJobManager
	readonly notify: BackgroundNotifyCoordinator
	readonly events: SdkSessionEventCoordinator
	readonly model: ScriptedModel
	readonly translatorState: MessageTranslatorState
	readonly tracker: TurnStateTracker
	readonly seam: {
		hostHook: unknown
		runtimeHook: unknown
		agentConfig: AgentConfig | undefined
		runtimeStagnationPolicy: unknown
	}
	readonly runtimeEvents: Array<Record<string, unknown>>
	readonly runtime: () => AgentRuntime | undefined
	readonly observedHandoffs: CommitHandoff[]
	/**
	 * R06-late identity observation: the production return value of every
	 * `commitDeferredCanonicalObservations` call the hook closure made. The
	 * fixture never alters it — it only records what the real authority
	 * returned, so settlement cardinality is observable without substituting
	 * the authority.
	 */
	readonly commitSettledCounts: number[]
	setAutoCommit: (enabled: boolean) => void
	/**
	 * Deliver a handoff through the EXACT production `onToolResultCommitted`
	 * closure the session config forwards to the runtime config
	 * (`hostHook === runtimeHook`). Used only where the runtime cannot commit
	 * another tool result itself (an aborted run); it is the same call the
	 * runtime makes at its committed seam.
	 */
	deliverCommittedHandoffThroughProductionHook: (handoff: CommitHandoff) => void
	readonly preCommit: PreCommitObservation
	readonly continuationSends: ContinuationSend[]
	readonly incidents: Array<Record<string, unknown>>
	readonly authoritativePublications: Array<Record<string, unknown>>
	readonly completedPhaseWrites: () => number
	readonly completionCommits: () => number
	readonly currentPhase: () => PhaseValue
	readonly currentWriter: () => PhaseWriter | undefined
	armCommandStatus: (
		jobId: string,
		toolCallId: string,
		dispatchIndex: number,
		input?: Record<string, unknown>,
	) => void
	emitSubmitAndExit: () => Promise<void>
	ownedOutstanding: () => string[]
	/**
	 * L07/R07 bounded discriminator: how many times the (possibly faulted)
	 * diagnostic observation-collection READ was invoked. Proves the fault was
	 * genuinely exercised at its real capture boundary.
	 */
	readonly decisionSnapshotReadFaultCalls: () => number
}

describe("ACT-CLINEMM-EAC-TOCA-C5-C3-C1 — composed committed-handoff witness (R01-C)", () => {
	const envSnapshot = {
		HOME: process.env.HOME,
		CLINE_DIR: process.env.CLINE_DIR,
		CLINE_DATA_DIR: process.env.CLINE_DATA_DIR,
	}
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	let workdir = ""
	let isolatedHomeDir = ""
	let fixture: ComposedFixture | undefined

	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		workdir = mkdtempSync(join(tmpdir(), "c5c3c1-composed-"))
		isolatedHomeDir = mkdtempSync(join(tmpdir(), "c5c3c1-home-"))
		process.env.HOME = isolatedHomeDir
		process.env.CLINE_DIR = join(isolatedHomeDir, ".cline")
		delete process.env.CLINE_DATA_DIR
		setHomeDir(isolatedHomeDir)
		setClineDir(process.env.CLINE_DIR)
	})

	afterEach(async () => {
		try {
			await fixture?.host.dispose()
		} catch {
			// disposing an already-disposed host must not mask assertions
		}
		try {
			fixture?.notify.dispose()
		} catch {
			// best effort
		}
		try {
			await fixture?.manager.dispose()
		} catch {
			// best effort
		}
		fixture = undefined
		if (workdir.length > 0) rmSync(workdir, { recursive: true, force: true })
		if (isolatedHomeDir.length > 0) rmSync(isolatedHomeDir, { recursive: true, force: true })
		if (envSnapshot.HOME !== undefined) process.env.HOME = envSnapshot.HOME
		if (envSnapshot.CLINE_DIR !== undefined) process.env.CLINE_DIR = envSnapshot.CLINE_DIR
		if (envSnapshot.CLINE_DATA_DIR !== undefined) process.env.CLINE_DATA_DIR = envSnapshot.CLINE_DATA_DIR
		if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	})

	async function composeFixture(
		model: ScriptedModel,
		options?: {
			autoCommit?: boolean
			/**
			 * L05/R06: the REAL production execution-stagnation policy object
			 * (the exact object the host installs on the session config for
			 * ACT mode), forwarded VERBATIM at the session-config seam. The
			 * fixture never constructs, relaxes or substitutes a policy.
			 */
			executionStagnationPolicy?: unknown
			/**
			 * ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRECTION01 W1: install the REAL
			 * production `SessionRuntime` orchestrator as `ActiveSession.agent`
			 * instead of the retained-runtime `makeHostAgent` adapter. The
			 * orchestrator is the production object that clears `activeRuntime`
			 * on run teardown; only its OWN runtime factory is overridden to
			 * inject the scripted provider transport.
			 */
			realSessionRuntime?: boolean
			/**
			 * ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRECTION01 / L07/R07 bounded
			 * discriminator: fault ONLY the runtime's diagnostic
			 * observation-collection READ at its real capture boundary
			 * (`AgentRuntime.executionStagnationDecisionSnapshot`). The run,
			 * its terminal decision and everything else on the runtime are
			 * the REAL production behaviour; the faulted read is the exact
			 * condition named by the discriminator (unavailable,
			 * capture_failed, throws).
			 */
			decisionSnapshotReadFault?: "unavailable" | "capture_failed" | "throws"
			/**
			 * D01: the manager's OWN injectable terminal-retention bound
			 * (`CommandJobManagerOptions.maxTerminalJobs`, the real bounded FIFO
			 * eviction). Absent ⇒ the production default. Supplying a small bound
			 * lets the witness prove a REAL evicted/unretained terminal job.
			 */
			maxTerminalJobs?: number
			/**
			 * D06: the REAL `AgentConfig.maxParallelToolCalls` input, forwarded
			 * to the production `resolveToolExecution` authority. Absent ⇒ the
			 * host's own value (the host literal does not set it, so the runtime
			 * default `"sequential"` applies). A value ≥ 2 makes the REAL
			 * runtime tool-batch executor run the batch as ONE overlapping
			 * parallel group (`executeParallelGroup` / `Promise.all`). The
			 * batch's results still commit at the runtime's own commitment
			 * boundary, in the batch's own order.
			 */
			maxParallelToolCalls?: number
		},
	): Promise<ComposedFixture> {
		const minter = new MessageIdMinter()
		const tracker = new TurnStateTracker(minter)
		const translatorState = new MessageTranslatorState(minter)
		const manager = new CommandJobManager(
			options?.maxTerminalJobs !== undefined ? { maxTerminalJobs: options.maxTerminalJobs } : {},
		)
		let now = 0
		const notify = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
			discardQueuedWake: ({ jobId }) => ({ kind: "not_found" as const, jobId }),
			now: () => ++now,
			consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		})
		const statusTool = createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: notify,
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			// The PRODUCTION wiring (vscode-runtime-builder.ts): settlement is
			// deferred to the committed tool-result handoff.
			deferCanonicalObservationSettlement: true,
		})

		const seam: ComposedFixture["seam"] = {
			hostHook: undefined,
			runtimeHook: undefined,
			agentConfig: undefined,
			runtimeStagnationPolicy: undefined,
		}
		let runtimeRef: AgentRuntime | undefined
		let decisionSnapshotReadFaultCalls = 0
		const runtimeEvents: Array<Record<string, unknown>> = []
		const observedHandoffs: CommitHandoff[] = []
		const commitSettledCounts: number[] = []
		// R06-late: commitment delivery can be withheld during a bounded burst
		// and enabled afterwards, so a LATE handoff is delivered through the
		// EXACT production hook closure after the recovery authority exhausted.
		let autoCommit = options?.autoCommit !== false
		const preCommit: PreCommitObservation = {
			outstandingBeforeCommit: undefined,
			deferredCountBeforeCommit: undefined,
			transcriptHasToolResult: undefined,
		}

		// The EXACT production host callback closure: it forwards the committed
		// handoff to the settlement authority. The fixture only OBSERVES the
		// authoritative state immediately before the real call (identity
		// observation), then calls the real authority.
		const configuredHook = (handoff: CommitHandoff): void => {
			observedHandoffs.push({ ...handoff })
			preCommit.outstandingBeforeCommit = notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
			preCommit.deferredCountBeforeCommit = notify.diagnosticDeferredCanonicalObservationCount()
			const transcript = runtimeRef?.snapshot().messages ?? []
			preCommit.transcriptHasToolResult = transcript.some((message) =>
				(message.content as readonly { type?: string; toolCallId?: string }[]).some(
					(part) => part.type === "tool-result" && part.toolCallId === handoff.toolCallId,
				),
			)
			if (autoCommit) {
				commitSettledCounts.push(notify.commitDeferredCanonicalObservations(handoff))
			}
		}

		const host = new LocalRuntimeHost({
			distinctId: "act-c5c3c1-composed",
			sessionService: makeSessionServiceMock() as never,
			runtimeBuilder: {
				build: vi.fn().mockReturnValue({
					tools: [statusTool],
					teamRuntime: undefined,
					teamRestoredFromPersistence: false,
					shutdown: vi.fn().mockResolvedValue(undefined),
				}),
			} as never,
			createAgent: ((agentConfig: AgentConfig) => {
				// D06: the host AgentConfig, with the fixture's disclosed
				// `maxParallelToolCalls` input installed when the witness asks
				// for the real runtime's parallel tool group. Absent ⇒ the host
				// config is forwarded verbatim.
				const runtimeAgentConfig =
					options?.maxParallelToolCalls !== undefined
						? { ...agentConfig, maxParallelToolCalls: options.maxParallelToolCalls }
						: agentConfig
				seam.agentConfig = runtimeAgentConfig
				seam.hostHook = (runtimeAgentConfig as unknown as Record<string, unknown>).onToolResultCommitted
				if (options?.realSessionRuntime === true) {
					// ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRECTION01 W1: the REAL
					// production `SessionRuntime` orchestrator. Only its OWN
					// runtime factory is overridden to inject the scripted
					// provider transport (the same seam the incumbent
					// `session-runtime-orchestrator.test.ts` "real AgentRuntime
					// smoke" suite uses). The production activeRuntime
					// set/clear lifecycle is untouched.
					const sessionRuntime = new SessionRuntime(runtimeAgentConfig, {
						createAgentRuntimeImpl: (runtimeConfig) => {
							seam.runtimeHook = (runtimeConfig as unknown as Record<string, unknown>).onToolResultCommitted
							seam.runtimeStagnationPolicy = (
								runtimeConfig as unknown as Record<string, unknown>
							).executionStagnationPolicy
							const runtime = createAgentRuntime({
								...(runtimeConfig as unknown as Record<string, unknown>),
								model,
							} as never)
							applyDecisionSnapshotReadFault(
								runtime,
								options?.decisionSnapshotReadFault,
								() => {
									decisionSnapshotReadFaultCalls += 1
								},
							)
							runtimeRef = runtime
							// Identity observation only: the runtime's OWN emitted events.
							runtime.subscribe((event) => {
								runtimeEvents.push(event as unknown as Record<string, unknown>)
							})
							return runtime
						},
					})
					return sessionRuntime as never
				}
				const runtimeConfig = createAgentRuntimeConfig({
					agentConfig: runtimeAgentConfig,
					agentId: "agent-c5c3c1",
					model,
					tools: ((runtimeAgentConfig as unknown as { tools?: unknown[] }).tools ?? []) as never,
				})
				seam.runtimeHook = (runtimeConfig as unknown as Record<string, unknown>).onToolResultCommitted
				seam.runtimeStagnationPolicy = (
					runtimeConfig as unknown as Record<string, unknown>
				).executionStagnationPolicy
				const runtime = new AgentRuntime(runtimeConfig)
				runtimeRef = runtime
				// Identity observation only: the runtime's OWN emitted events.
				runtime.subscribe((event) => {
					runtimeEvents.push(event as unknown as Record<string, unknown>)
				})
				return makeHostAgent(runtime) as never
			}) as never,
			logger: makeLoggerStub(),
		})

		let completionCommits = 0
		let completedPhaseWrites = 0
		let submitProposalCounter = 0
		let phase: PhaseValue = "idle"
		let phaseWriter: PhaseWriter | undefined
		const continuationSends: ContinuationSend[] = []
		const incidents: Array<Record<string, unknown>> = []
		const authoritativePublications: Array<Record<string, unknown>> = []

		const events = new SdkSessionEventCoordinator({
			messageTranslatorState: translatorState,
			persistIncident: (incident: never) => {
				incidents.push(incident as unknown as Record<string, unknown>)
			},
			sessions: {
				getActiveSession: () => ({
					sessionId: SESSION_ID,
					sdkHost: {
						send: (input: { sessionId: string; prompt: string; delivery: "queue"; jobId?: string }) => {
							continuationSends.push({ ...input })
							return Promise.resolve()
						},
					},
					unsubscribe: vi.fn(),
					startResult: { sessionId: SESSION_ID },
					isRunning: false,
				}),
				setRunning: vi.fn(),
			},
			messages: {
				appendAndEmit: vi.fn(),
				// The authoritative completion publication channel: the real
				// coordinator calls emitHookMessage with the promoted row.
				emitHookMessage: (row: { isAuthoritativelyCompletedResult?: boolean }) => {
					if (row?.isAuthoritativelyCompletedResult === true) {
						authoritativePublications.push(row as unknown as Record<string, unknown>)
					}
				},
			},
			taskHistory: { updateTaskUsage: vi.fn() },
			getTask: () => ({ taskId: TASK_ID }) as never,
			postStateToWebview: vi.fn().mockResolvedValue(undefined),
			setTurnPhase: ((nextPhase, anchorTs, writerId) => {
				if (nextPhase === "completed") {
					completedPhaseWrites += 1
					if (phase !== "completed") completionCommits += 1
				}
				phase = nextPhase
				phaseWriter = writerId
				tracker.setWithWriter(nextPhase, anchorTs, {
					writerId: (writerId ?? "unknown-legacy-writer") as never,
				})
			}) as SetTurnPhaseFn,
			getTurnPhase: () => phase,
			getTurnPhaseWriterId: () => phaseWriter,
			pendingPromptsController: {
				enqueue: () => ({ id: "fake" }),
				getPendingPromptCountRead: () => 0,
				hasPendingPrompts: () => false,
				discardByPredicate: () => true,
			},
			pendingPromptAuthorityAvailable: true,
			getPendingPromptCount: () => ({ available: true as const, count: 0 }),
			getActiveNotifyCount: () => 0,
			hasRunningBackgroundJobForOwner: (sid: string | undefined) =>
				sid === SESSION_ID && manager.hasRunningBackgroundJobForOwner(SESSION_ID),
			getUnconsumedOwnedTerminalResultCount: (sid: string | undefined) =>
				sid === SESSION_ID ? notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID) : 0,
			getUnconsumedOwnedTerminalJobIds: (sid: string | undefined, tid: string | undefined) =>
				sid === SESSION_ID ? notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, tid) : [],
			hasActiveNotify: () => false,
			wasWakeDelivered: () => false,
			wasWakeDispatchRequested: () => false,
			wasWakeDispatchFailed: () => false,
			isWakeAuthoritySettled: () => false,
			// H03 seam: the legacy Elm provider authorizes the completion; the
			// Elm authority itself is qualified separately.
			getElmCompletionAuthorityDecision: legacyHarnessElmProvider(),
			liveTools: () => ["command_status", "submit_and_exit"],
			getLaunchedBackgroundJobIds: () => translatorState.getLaunchedBackgroundJobIds(),
			enqueueCompletionContinuation: (input: {
				sessionId: string
				taskId: string | undefined
				heldJobIds: readonly string[]
			}) => {
				if (input.heldJobIds.length === 0) {
					return Promise.resolve({ kind: "no_held_job_ids" as const })
				}
				continuationSends.push({
					sessionId: input.sessionId,
					taskId: input.taskId,
					prompt: `COALESCED continuation for jobIds=${input.heldJobIds.join(",")}`,
					delivery: "queue",
				})
				return Promise.resolve({ kind: "delivered" as const })
			},
		} as unknown as SdkSessionEventCoordinatorOptions)

		// The REAL production session config, split by the REAL splitter, with
		// the host-configurable committed-result hook declared on it exactly as
		// vscode-session-host declares it.
		const split = splitCoreSessionConfig({
			sessionId: SESSION_ID,
			providerId: "mock-provider",
			modelId: "mock-model",
			cwd: workdir,
			workspaceRoot: workdir,
			systemPrompt: "test",
			mode: "act",
			enableTools: true,
			enableSpawnAgent: false,
			enableAgentTeams: false,
			onToolResultCommitted: configuredHook,
			// L05/R06: the REAL production recovery policy object, forwarded
			// VERBATIM at the session-config seam (the same field the host
			// installs for ACT mode).
			...(options?.executionStagnationPolicy !== undefined
				? { executionStagnationPolicy: options.executionStagnationPolicy }
				: {}),
			// ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRECTION01 W1: the production
			// host attaches the REAL observation-eligibility predicate to the
			// session `execution` block (`vscode-session-host.ts:1045`). The
			// REAL SessionRuntime consults it at its loop-adjudication
			// boundary; without it, repeated identical `command_status`
			// observations of the SAME terminal job trip the ordinary loop
			// detector instead of reaching the recovery authority under test.
			// Attached VERBATIM from the production factory (the same
			// predicate the host installs; no re-implementation).
			...(options?.realSessionRuntime === true
				? {
						execution: {
							...createAuthorizedBoundedObservationEligibility({
								commandJobManager: manager,
								sessionId: SESSION_ID,
							}),
						},
					}
				: {}),
		} as never)
		await host.startSession({
			source: "vscode",
			interactive: true,
			config: split.config,
			...(split.localRuntime ? { localRuntime: split.localRuntime } : {}),
		} as never)

		return {
			host,
			manager,
			notify,
			events,
			model,
			translatorState,
			tracker,
			seam,
			runtimeEvents,
			runtime: () => runtimeRef,
			observedHandoffs,
			commitSettledCounts,
			setAutoCommit: (enabled) => {
				autoCommit = enabled
			},
			deliverCommittedHandoffThroughProductionHook: (handoff) => {
				// The EXACT production closure the host installed on the session
				// config and the runtime config (hostHook === runtimeHook). It
				// is the same call the runtime makes at its committed seam; no
				// settlement decision is taken here.
				const hook = seam.hostHook as ((h: CommitHandoff) => void) | undefined
				if (typeof hook !== "function") {
					throw new Error("the production onToolResultCommitted closure must be installed")
				}
				hook(handoff)
			},
			preCommit,
			continuationSends,
			incidents,
			authoritativePublications,
			completedPhaseWrites: () => completedPhaseWrites,
			completionCommits: () => completionCommits,
			currentPhase: () => phase,
			currentWriter: () => phaseWriter,
			armCommandStatus: (jobId, toolCallId, dispatchIndex, input) => {
				model.commandStatusToolCall = {
					dispatchIndex,
					toolCallId,
					jobId,
					...(input !== undefined ? { input } : {}),
				}
			},
			emitSubmitAndExit: async () => {
				// The REAL submit_and_exit completion proposal: content_start +
				// content_end tool events translated by the coordinator's real
				// translateSessionEvent, followed by the turn-complete `done`.
				const toolCallId = `tc-submit-${++submitProposalCounter}`
				const summary = "Task completed."
				translatorState.setStreamingToolContext("submit_and_exit", { summary })
				await events.handleSessionEvent(
					agentEvent(SESSION_ID, {
						type: "content_start",
						contentType: "tool",
						toolName: "submit_and_exit",
						toolCallId,
						input: { summary },
					}),
				)
				await events.handleSessionEvent(
					agentEvent(SESSION_ID, {
						type: "content_end",
						contentType: "tool",
						toolName: "submit_and_exit",
						toolCallId,
						input: { summary },
					}),
				)
				await events.handleSessionEvent(
					agentEvent(SESSION_ID, { type: "done", reason: "completed", text: summary, iterations: 1 }),
				)
			},
			ownedOutstanding: () => notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID),
			decisionSnapshotReadFaultCalls: () => decisionSnapshotReadFaultCalls,
		}
	}

	it("C01-C07: same-run composed witness — commit delivers the handoff, discharges J and admits exactly one completion", async () => {
		const model = new ScriptedModel()
		const f = await composeFixture(model)
		fixture = f

		// ---- C01: real owned J transitions to terminal with a retained valid fact
		// Ownership is stamped from the REAL AgentToolContext (the same slot the
		// real run_commands tool supplies); the manager never fabricates one.
		const started = await f.manager.start(
			{
				command: "printf 'c5c3c1-same-run\\n'",
				cwd: workdir,
				waitBudgetMs: 5_000,
				executionDeadlineMs: 10_000,
			},
			{ sessionId: SESSION_ID } as never,
		)
		// The production launch coupling: the message translator records the
		// launched job id for the owning turn (run_commands does this at launch).
		f.translatorState.recordLaunchedBackgroundJob(started.jobId)
		await started.terminalPromise
		const status = await f.manager.status({ jobId: started.jobId, waitMs: 0 })
		expect(status.ok).toBe(true)
		if (!status.ok) throw new Error("fixture requires a readable terminal snapshot")
		expect(status.snapshot.state).toBe("exited")
		expect(status.snapshot.exitCode).toBe(0)
		expect(f.manager.observeTerminalJob(started.jobId)?.ownerSessionId).toBe(SESSION_ID)

		const recorded = f.notify.recordNonNotifyTerminalObservation({
			jobId: started.jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(recorded.kind).toBe("recorded")
		const receipt = recordTerminalReceiptFromLifecycle(f.notify, {
			event: "command_job_terminal_committed",
			jobId: started.jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: status.snapshot.state,
			exitCode: status.snapshot.exitCode,
		})
		expect(receipt.kind).toBe("recorded")
		// Unrelated foreign-owned obligation for conservation assertions.
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: FOREIGN_JOB_ID,
				sessionId: FOREIGN_SESSION_ID,
				taskId: FOREIGN_TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		// ---- C02: valid completion request BEFORE J is consumed is held -------
		await f.emitSubmitAndExit()
		expect(f.completionCommits()).toBe(0)
		expect(f.currentPhase()).not.toBe("completed")
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		// ---- C03: the REAL status tool executes through the REAL runtime ------
		f.armCommandStatus(started.jobId, TOOL_CALL_ID, 0)
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe the finished job" })

		// The per-boundary identity: host AgentConfig -> builder -> runtime config.
		expect(f.seam.agentConfig).toBeDefined()
		expect(f.seam.hostHook).toBeDefined()
		expect(f.seam.runtimeHook).toBe(f.seam.hostHook)

		// One real provider turn with one tool call + one closing dispatch.
		expect(model.requests.length).toBe(2)

		// Pre-commit boundary: the deferred observation was REGISTERED but J is
		// still unconsumed — a valid result alone is not sufficient.
		expect(f.preCommit.deferredCountBeforeCommit).toBe(1)
		expect(f.preCommit.outstandingBeforeCommit).toEqual([started.jobId])

		// ---- C04: the committed tool-message precedes the callback -----------
		expect(f.preCommit.transcriptHasToolResult).toBe(true)
		expect(f.observedHandoffs).toHaveLength(1)
		const handoff = f.observedHandoffs[0]
		if (!handoff) throw new Error("the runtime must deliver the committed handoff")
		expect(handoff.toolCallId).toBe(TOOL_CALL_ID)
		expect(handoff.toolName).toBe("command_status")
		expect(handoff.isError).toBe(false)
		const outputRecords = (
			Array.isArray(handoff.output) ? handoff.output : [handoff.output]
		) as Array<Record<string, unknown>>
		expect(outputRecords[0]?.ok).toBe(true)
		expect(outputRecords[0]?.jobId).toBe(started.jobId)
		expect(outputRecords[0]?.state).toBe(status.snapshot.state)

		// ---- C05: real settlement consumes exactly J; foreign conserved ------
		expect(f.ownedOutstanding()).toEqual([])
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])

		// ---- C06: a valid final completion is now admitted exactly once ------
		await f.emitSubmitAndExit()
		expect(f.completionCommits()).toBe(1)
		expect(f.completedPhaseWrites()).toBe(1)
		expect(f.authoritativePublications).toHaveLength(1)
		expect(f.currentPhase()).toBe("completed")

		// ---- C07: late duplicate turn-complete + repeated re-evaluation --------
		// The SAME publication identity: the completion attempt is NOT re-armed.
		// A late/duplicate `done` and a repeated barrier re-evaluation must not
		// publish a second logical completion, and no runtime relaunch occurs.
		await f.events.handleSessionEvent(
			agentEvent(SESSION_ID, { type: "done", reason: "completed", text: "Task completed.", iterations: 1 }),
		)
		await f.events.reevaluateDeferredCompletionBarrier()
		await drainContinuationTrigger()
		expect(f.completionCommits()).toBe(1)
		// The logical completion publication is singular: the authoritative
		// completion row is promoted ONCE (the commit consumed the promotion
		// target, so a late duplicate cannot publish a second one).
		expect(f.authoritativePublications).toHaveLength(1)
		expect(f.currentPhase()).toBe("completed")
		expect(model.requests.length).toBe(2)
		expect(f.manager.hasRunningBackgroundJobForOwner(SESSION_ID)).toBe(false)
		// the unrelated foreign obligation is still outstanding (never discharged)
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])
	})

	it("incident-shaped continuation: hold -> delivered continuation -> status commit -> settlement -> one completion", async () => {
		const model = new ScriptedModel()
		const f = await composeFixture(model)
		fixture = f

		// C01: the real owned terminal job.
		const started = await f.manager.start(
			{
				command: "printf 'c5c3c1-continuation\\n'",
				cwd: workdir,
				waitBudgetMs: 5_000,
				executionDeadlineMs: 10_000,
			},
			{ sessionId: SESSION_ID } as never,
		)
		f.translatorState.recordLaunchedBackgroundJob(started.jobId)
		await started.terminalPromise
		const status = await f.manager.status({ jobId: started.jobId, waitMs: 0 })
		if (!status.ok) throw new Error("fixture requires a readable terminal snapshot")
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: started.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(
			recordTerminalReceiptFromLifecycle(f.notify, {
				event: "command_job_terminal_committed",
				jobId: started.jobId,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: status.snapshot.state,
				exitCode: status.snapshot.exitCode,
			}).kind,
		).toBe("recorded")
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		// C02: the completion request is held — J is the blocking predicate.
		await f.emitSubmitAndExit()
		expect(f.completionCommits()).toBe(0)
		expect(f.currentPhase()).not.toBe("completed")
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		// Delivered continuation: the terminal-idle re-evaluation asks the host
		// to deliver a continuation referencing the held job.
		await f.events.reevaluateDeferredCompletionBarrier()
		await drainContinuationTrigger()
		const delivered = f.continuationSends.filter((send) => send.delivery === "queue")
		expect(delivered.length).toBe(1)
		expect(delivered[0]?.prompt).toContain(started.jobId)
		expect(f.completionCommits()).toBe(0)

		// The model receives the continuation and calls the REAL command_status
		// through the REAL runtime: the tool result is committed and the host
		// callback settles J through the REAL coordinator.
		f.armCommandStatus(started.jobId, "call-c5c3c1-continuation", 0)
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: delivered[0]?.prompt ?? "" })
		expect(f.observedHandoffs).toHaveLength(1)
		expect(f.observedHandoffs[0]?.toolName).toBe("command_status")
		expect(f.observedHandoffs[0]?.toolCallId).toBe("call-c5c3c1-continuation")
		expect(f.ownedOutstanding()).toEqual([])

		// The barrier re-evaluates and publishes the completion exactly once.
		await f.events.reevaluateDeferredCompletionBarrier()
		await drainContinuationTrigger()
		expect(f.completionCommits()).toBe(1)
		expect(f.currentPhase()).toBe("completed")

		// Repeated re-evaluation does not publish a second completion.
		await f.events.reevaluateDeferredCompletionBarrier()
		await drainContinuationTrigger()
		expect(f.completionCommits()).toBe(1)
	})

	it("C08-C12: negative handoff authentication — wrong tool/error/foreign payload cannot discharge J; a re-observed valid commit settles J exactly once", async () => {
		const model = new ScriptedModel()
		const f = await composeFixture(model, { autoCommit: false })
		fixture = f

		// Real owned terminal J + retained obligation; unrelated foreign K.
		const started = await f.manager.start(
			{
				command: "printf 'c5c3c1-negative\\n'",
				cwd: workdir,
				waitBudgetMs: 5_000,
				executionDeadlineMs: 10_000,
			},
			{ sessionId: SESSION_ID } as never,
		)
		f.translatorState.recordLaunchedBackgroundJob(started.jobId)
		await started.terminalPromise
		const status = await f.manager.status({ jobId: started.jobId, waitMs: 0 })
		if (!status.ok) throw new Error("fixture requires a readable terminal snapshot")
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: started.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(
			recordTerminalReceiptFromLifecycle(f.notify, {
				event: "command_job_terminal_committed",
				jobId: started.jobId,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: status.snapshot.state,
				exitCode: status.snapshot.exitCode,
			}).kind,
		).toBe("recorded")
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: FOREIGN_JOB_ID,
				sessionId: FOREIGN_SESSION_ID,
				taskId: FOREIGN_TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		const commit = (handoff: CommitHandoff): number => f.notify.commitDeferredCanonicalObservations(handoff)

		// C08: wrong toolName is rejected by the REAL authority; J is not discharged.
		f.armCommandStatus(started.jobId, "call-c5c3c1-neg-1", 0)
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe 1" })
		expect(f.observedHandoffs).toHaveLength(1)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		expect(commit({ ...f.observedHandoffs[0]!, toolName: "run_commands" })).toBe(0)
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		// C09: isError payload is rejected; J is not discharged.
		f.armCommandStatus(started.jobId, "call-c5c3c1-neg-2", 2)
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe 2" })
		expect(f.observedHandoffs).toHaveLength(2)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		expect(commit({ ...f.observedHandoffs[1]!, isError: true })).toBe(0)
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		// C10: a payload carrying a FOREIGN/other job identity is rejected.
		f.armCommandStatus(started.jobId, "call-c5c3c1-neg-3", 4)
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe 3" })
		expect(f.observedHandoffs).toHaveLength(3)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		const h3 = f.observedHandoffs[2]!
		const records3 = (Array.isArray(h3.output) ? h3.output : [h3.output]) as Array<Record<string, unknown>>
		expect(commit({ ...h3, output: [{ ...records3[0], jobId: FOREIGN_JOB_ID }] })).toBe(0)
		expect(f.ownedOutstanding()).toEqual([started.jobId])
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])

		// C11: re-observation registers, and the valid committed payload settles J ONCE.
		f.armCommandStatus(started.jobId, "call-c5c3c1-neg-4", 6)
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe 4" })
		expect(f.observedHandoffs).toHaveLength(4)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		const valid = f.observedHandoffs[3]!
		expect(valid.toolName).toBe("command_status")
		expect(valid.isError).toBe(false)
		expect(commit(valid)).toBe(1)
		expect(f.ownedOutstanding()).toEqual([])
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)

		// C12: a duplicate commit of the same identity cannot discharge twice.
		expect(commit(valid)).toBe(0)
		expect(f.ownedOutstanding()).toEqual([])
		// The unrelated foreign obligation is conserved (never discharged by this owner).
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])
	})

	/**
	 * L04 / R01 — SUCCESSOR-RUN FENCING AND PROGRESS (production correspondence).
	 *
	 * Model rows established (tools/formal-verification/verification/
	 * vtk_toca.committed-handoff-settlement.dfy):
	 *   L04_SuccessorRunChangeConserves / L04_StalePredecessorCannotDischarge /
	 *   L04_StalePredecessorCommitDoesNotDischarge / L04_RegistrationNeverDischarges /
	 *   L04_RequestIsNotProgress — a run handover within the SAME stable owner
	 *   conserves the owed obligation J; a stale predecessor commitment settles
	 *   nothing; neither registration nor a completion request is progress.
	 *   R01_SuccessorSettlesStalePredecessorRejected — the authorized successor
	 *   settles J while the stale predecessor is rejected, and exactly ONE
	 *   authoritative completion is published.
	 *
	 * DECLARED MODEL -> PRODUCTION MAPPING (REAL_PRODUCTION_SEAM):
	 *   owner        -> the stable owner triple (SESSION_ID, TASK_ID) the
	 *                   coordinator resolves; UNCHANGED across the handover.
	 *   inv/Deferred -> the runtime invocation identity the deferred canonical
	 *                   observation is keyed by (recordDeferredCanonicalObservation),
	 *                   carried by the committed handoff's `toolCallId`.
	 *   run authority-> the invoking runtime run. The PREDECESSOR run's uncommitted
	 *                   deferred registration loses commit authority at the run
	 *                   boundary through the production owner-scoped supersession
	 *                   authority (`discardDeferredCanonicalObservationsForOwner`,
	 *                   the same call the production abort/supersession lifecycle
	 *                   makes); the SUCCESSOR run observes J under its OWN
	 *                   invocation identity.
	 *   tool/job/terminal/isError -> the runtime's committed tool-result handoff.
	 *   owed/settled -> the coordinator's owner-scoped unconsumed terminal
	 *                   obligation projection.
	 *   publications -> the SdkSessionEventCoordinator's authoritative completion
	 *                   publication (`isAuthoritativelyCompletedResult`).
	 *
	 * HONEST MAPPING LIMIT: the model CONSERVES the predecessor's pending record
	 * across the run change and rejects the stale handoff on its `run` field;
	 * production carries no `run` field on the committed handoff (its identity is
	 * the invocation identity), so the SAME observable invariants are produced by
	 * the supersession release: the owed obligation is conserved, the stale
	 * predecessor handoff — a perfectly authentic payload — settles NOTHING, the
	 * authorized successor settles J exactly once, and exactly one authoritative
	 * completion is published.
	 */
	it("L04/R01: authorized successor run settles the predecessor-owned terminal job J while a stale predecessor commitment cannot, and exactly one authoritative completion is published", async () => {
		const model = new ScriptedModel()
		// autoCommit OFF: each commitment is delivered through the REAL settlement
		// authority explicitly, so the stale/authorized contrast is controlled.
		const f = await composeFixture(model, { autoCommit: false })
		fixture = f

		const PREDECESSOR_CALL_ID = "call-c5c3c1-predecessor-run"
		const SUCCESSOR_CALL_ID = "call-c5c3c1-successor-run"

		// ---- R01-a: the real owned terminal job J + its retained obligation ----
		const started = await f.manager.start(
			{
				command: "printf 'c5c3c1-successor\\\\n'",
				cwd: workdir,
				waitBudgetMs: 5_000,
				executionDeadlineMs: 10_000,
			},
			{ sessionId: SESSION_ID } as never,
		)
		f.translatorState.recordLaunchedBackgroundJob(started.jobId)
		await started.terminalPromise
		const status = await f.manager.status({ jobId: started.jobId, waitMs: 0 })
		expect(status.ok).toBe(true)
		if (!status.ok) throw new Error("fixture requires a readable terminal snapshot")
		expect(status.snapshot.state).toBe("exited")
		expect(status.snapshot.exitCode).toBe(0)
		expect(f.manager.observeTerminalJob(started.jobId)?.ownerSessionId).toBe(SESSION_ID)
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: started.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(
			recordTerminalReceiptFromLifecycle(f.notify, {
				event: "command_job_terminal_committed",
				jobId: started.jobId,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: status.snapshot.state,
				exitCode: status.snapshot.exitCode,
			}).kind,
		).toBe("recorded")
		// Unrelated foreign obligation for conservation assertions.
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: FOREIGN_JOB_ID,
				sessionId: FOREIGN_SESSION_ID,
				taskId: FOREIGN_TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		// ---- L04: a completion REQUEST is not progress ------------------------
		await f.emitSubmitAndExit()
		expect(f.completionCommits()).toBe(0)
		expect(f.currentPhase()).not.toBe("completed")
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		// ---- R01-b: the PREDECESSOR run observes J through the REAL tool ------
		f.armCommandStatus(started.jobId, PREDECESSOR_CALL_ID, 0)
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "predecessor run observes the predecessor-owned job" })
		expect(f.observedHandoffs).toHaveLength(1)
		const predecessorHandoff = f.observedHandoffs[0]
		if (!predecessorHandoff) throw new Error("the predecessor run must deliver its committed handoff")
		expect(predecessorHandoff.toolCallId).toBe(PREDECESSOR_CALL_ID)
		expect(predecessorHandoff.toolName).toBe("command_status")
		expect(predecessorHandoff.isError).toBe(false)
		const predecessorOutput = (
			Array.isArray(predecessorHandoff.output) ? predecessorHandoff.output : [predecessorHandoff.output]
		) as Array<Record<string, unknown>>
		expect(predecessorOutput[0]?.ok).toBe(true)
		expect(predecessorOutput[0]?.jobId).toBe(started.jobId)
		expect(predecessorOutput[0]?.state).toBe(status.snapshot.state)
		// Registration NEVER discharges (L04_RegistrationNeverDischarges).
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		expect(f.ownedOutstanding()).toEqual([started.jobId])
		expect(f.completionCommits()).toBe(0)

		// ---- R01-c: the run boundary supersedes the predecessor run -----------
		// The successor run belongs to the SAME stable owner (SESSION_ID, TASK_ID).
		// The production supersession authority releases the predecessor's
		// uncommitted deferred registration WITHOUT settlement; the owed
		// obligation J is CONSERVED (fail-safe direction).
		const released = f.notify.discardDeferredCanonicalObservationsForOwner({ sessionId: SESSION_ID })
		expect(released).toBe(1)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		const commit = (handoff: CommitHandoff): number => f.notify.commitDeferredCanonicalObservations(handoff)

		// ---- R01-d: the STALE PREDECESSOR commitment cannot settle J ----------
		// The predecessor handoff is the runtime's OWN authentic result (declared
		// tool, no error, ok/jobId/state payload) — only its superseded authority
		// is gone, and that alone refuses settlement.
		expect(commit(predecessorHandoff)).toBe(0)
		expect(f.ownedOutstanding()).toEqual([started.jobId])
		expect(f.completionCommits()).toBe(0)
		expect(f.currentPhase()).not.toBe("completed")

		// ---- R01-e: the AUTHORIZED SUCCESSOR run observes J -------------------
		f.armCommandStatus(started.jobId, SUCCESSOR_CALL_ID, 2)
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "successor run observes the predecessor-owned job" })
		// Two provider runs: predecessor (2 dispatches) + successor (2 dispatches).
		expect(model.requests.length).toBe(4)
		expect(f.observedHandoffs).toHaveLength(2)
		const successorHandoff = f.observedHandoffs[1]
		if (!successorHandoff) throw new Error("the successor run must deliver its committed handoff")
		expect(successorHandoff.toolCallId).toBe(SUCCESSOR_CALL_ID)
		expect(successorHandoff.toolName).toBe("command_status")
		expect(successorHandoff.isError).toBe(false)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		// ---- R01-f: the successor committed handoff settles J EXACTLY ONCE ----
		expect(commit(successorHandoff)).toBe(1)
		expect(f.ownedOutstanding()).toEqual([])
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		// A duplicate successor commitment cannot discharge twice.
		expect(commit(successorHandoff)).toBe(0)
		// The stale predecessor commitment STILL cannot settle anything.
		expect(commit(predecessorHandoff)).toBe(0)
		expect(f.ownedOutstanding()).toEqual([])
		// The unrelated foreign obligation is conserved (never discharged).
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])

		// ---- L07/Q03: exactly ONE authoritative completion is published -------
		await f.emitSubmitAndExit()
		expect(f.completionCommits()).toBe(1)
		expect(f.completedPhaseWrites()).toBe(1)
		expect(f.authoritativePublications).toHaveLength(1)
		expect(f.currentPhase()).toBe("completed")

		// ---- late duplicate + repeated re-evaluation: no second publication ----
		await f.events.handleSessionEvent(
			agentEvent(SESSION_ID, { type: "done", reason: "completed", text: "Task completed.", iterations: 1 }),
		)
		await f.events.reevaluateDeferredCompletionBarrier()
		await drainContinuationTrigger()
		expect(f.completionCommits()).toBe(1)
		expect(f.authoritativePublications).toHaveLength(1)
		expect(f.currentPhase()).toBe("completed")
		expect(model.requests.length).toBe(4)
		expect(f.manager.hasRunningBackgroundJobForOwner(SESSION_ID)).toBe(false)
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])
	})

	/**
	 * L02 / R04 — BOUNDED DEFERRED-INVOCATION CAPACITY, EVICTION AND
	 * RE-OBSERVATION (production correspondence).
	 *
	 * Model rows established (tools/formal-verification/verification/
	 * vtk_toca.committed-handoff-settlement.dfy):
	 *   L02_EvictNeverDischarges / L02_EvictConservesObligation — bounded
	 *   eviction of a pending invocation settles NOTHING and conserves the owed
	 *   obligation; L02_RegisterAtCapacityEvictsOldest — at/above the real
	 *   capacity a NEW distinct invocation evicts EXACTLY the OLDEST one and
	 *   keeps the retained invocation set bounded; R04_CapacityEvictsOldestAnd-
	 *   ReobservationSettles — the evicted identity can no longer authenticate a
	 *   commitment, while a LATER valid re-observation of the evicted job under
	 *   a new invocation settles it.
	 *
	 * DECLARED MODEL -> PRODUCTION MAPPING (REAL_PRODUCTION_SEAM):
	 *   MAX_DEFERRED_INVOCATIONS -> `MAX_DEFERRED_CANONICAL_INVOCATIONS` (12),
	 *                    the real bound `recordDeferredCanonicalObservation`
	 *                    enforces.
	 *   RegisterStep    -> one REAL `command_status` tool call executed by the
	 *                    REAL runtime; the REAL tool records the deferred
	 *                    canonical observation
	 *                    (`deferCanonicalObservationSettlement`) and the REAL
	 *                    coordinator registers it under the runtime's own
	 *                    invocation identity (`toolCallId`).
	 *   inv / Deferred  -> the invocation identity the registration is keyed by
	 *                    and the observation record the tool produced.
	 *   EvictOldestStep -> the coordinator's OWN bounded-eviction branch inside
	 *                    `recordDeferredCanonicalObservation` (no test-side
	 *                    eviction, no clock manipulation, no direct map access).
	 *   owed / settled  -> `unconsumedOwnedTerminalJobIdsForOwner` (owner-scoped
	 *                    unconsumed terminal obligation projection) and
	 *                    `commitDeferredCanonicalObservations` return value.
	 *   publications    -> the real SdkSessionEventCoordinator authoritative
	 *                    completion publication (`isAuthoritativelyCompletedResult`).
	 *
	 * SUBSTITUTED LIFECYCLE / SCHEDULING BOUNDARY (disclosed): the provider
	 * transport is the incumbent scripted `AgentModel`; each DISTINCT invocation
	 * is produced by ONE separate real `LocalRuntimeHost.runTurn` over the REAL
	 * `command_status` tool, and commitment is delivered EXPLICITLY through the
	 * real `commitDeferredCanonicalObservations` authority (`autoCommit: false`,
	 * the same controlled delivery the incumbent L04/R01 witness uses) instead
	 * of being triggered from inside the turn callback. No settlement,
	 * admission, eviction or publication decision is stubbed or reimplemented.
	 */
	it("L02/R04: bounded deferred-invocation eviction releases exactly the oldest registration without consuming J, and a real re-observation under a new invocation settles J exactly once", async () => {
		const model = new ScriptedModel()
		// autoCommit OFF: each commitment is delivered through the REAL
		// settlement authority explicitly, so eviction/staleness are controlled.
		const f = await composeFixture(model, { autoCommit: false })
		fixture = f

		const INVOCATION_A = "call-c5c3c1-capacity-a"
		const INVOCATION_B = "call-c5c3c1-capacity-b"
		const EVICTING_INVOCATION = "call-c5c3c1-capacity-filler-12"
		// The capacity under test is the REAL production bound (12).
		expect(MAX_DEFERRED_CANONICAL_INVOCATIONS).toBe(12)
		expect(MAX_DEFERRED_CANONICAL_INVOCATIONS).toBe(12)

		// ---- 1: the real owned terminal job J + its retained obligation -----
		const started = await f.manager.start(
			{
				command: "printf 'c5c3c1-capacity\\\\n'",
				cwd: workdir,
				waitBudgetMs: 5_000,
				executionDeadlineMs: 10_000,
			},
			{ sessionId: SESSION_ID } as never,
		)
		f.translatorState.recordLaunchedBackgroundJob(started.jobId)
		await started.terminalPromise
		const status = await f.manager.status({ jobId: started.jobId, waitMs: 0 })
		expect(status.ok).toBe(true)
		if (!status.ok) throw new Error("fixture requires a readable terminal snapshot")
		expect(status.snapshot.state).toBe("exited")
		expect(status.snapshot.exitCode).toBe(0)
		expect(f.manager.observeTerminalJob(started.jobId)?.ownerSessionId).toBe(SESSION_ID)
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: started.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(
			recordTerminalReceiptFromLifecycle(f.notify, {
				event: "command_job_terminal_committed",
				jobId: started.jobId,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: status.snapshot.state,
				exitCode: status.snapshot.exitCode,
			}).kind,
		).toBe("recorded")
		// Unrelated foreign obligation for conservation assertions.
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: FOREIGN_JOB_ID,
				sessionId: FOREIGN_SESSION_ID,
				taskId: FOREIGN_TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		// A completion request while J is owed is HELD (request is not progress).
		await f.emitSubmitAndExit()
		expect(f.completionCommits()).toBe(0)
		expect(f.currentPhase()).not.toBe("completed")
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		const commit = (handoff: CommitHandoff): number => f.notify.commitDeferredCanonicalObservations(handoff)

		/**
		 * One REAL registration: a distinct `command_status` invocation executed
		 * by the REAL runtime against the REAL manager, producing the runtime's
		 * own committed handoff (proved authentic here) and the REAL tool's
		 * deferred canonical observation registered under that invocation id.
		 */
		const observeThroughRealTool = async (toolCallId: string): Promise<CommitHandoff> => {
			const before = f.observedHandoffs.length
			f.armCommandStatus(started.jobId, toolCallId, model.requests.length)
			await f.host.runTurn({ sessionId: SESSION_ID, prompt: `observe J under ${toolCallId}` })
			expect(f.observedHandoffs).toHaveLength(before + 1)
			const handoff = f.observedHandoffs[before]
			if (!handoff) throw new Error(`invocation ${toolCallId} must deliver its committed handoff`)
			expect(handoff.toolCallId).toBe(toolCallId)
			expect(handoff.toolName).toBe("command_status")
			expect(handoff.isError).toBe(false)
			const records = (Array.isArray(handoff.output) ? handoff.output : [handoff.output]) as Array<
				Record<string, unknown>
			>
			expect(records[0]?.ok).toBe(true)
			expect(records[0]?.jobId).toBe(started.jobId)
			expect(records[0]?.state).toBe(status.snapshot.state)
			return handoff
		}

		// ---- 2: invocation A — authentic deferred canonical observation -----
		const handoffA = await observeThroughRealTool(INVOCATION_A)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		// Registration alone NEVER consumes J (L04/L02 conservation).
		expect(f.ownedOutstanding()).toEqual([started.jobId])
		expect(f.completionCommits()).toBe(0)

		// ---- 3: distinct valid registrations REACH the actual capacity ------
		const fillerHandoffs: CommitHandoff[] = []
		for (let i = 1; i < MAX_DEFERRED_CANONICAL_INVOCATIONS; i += 1) {
			const id = `call-c5c3c1-capacity-filler-${String(i).padStart(2, "0")}`
			fillerHandoffs.push(await observeThroughRealTool(id))
			// Cardinality grows by exactly one per distinct invocation.
			expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(i + 1)
		}
		expect(fillerHandoffs).toHaveLength(MAX_DEFERRED_CANONICAL_INVOCATIONS - 1)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(MAX_DEFERRED_CANONICAL_INVOCATIONS)
		expect(f.ownedOutstanding()).toEqual([started.jobId])
		expect(f.completionCommits()).toBe(0)

		// ---- 4/5: EXCEED capacity — bounded eviction releases EXACTLY A -----
		// A is the OLDEST owned invocation; registering the 13th distinct
		// invocation must release it and hold the retained set at the capacity.
		const evictingHandoff = await observeThroughRealTool(EVICTING_INVOCATION)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(MAX_DEFERRED_CANONICAL_INVOCATIONS)
		// Eviction never discharges (L02_EvictNeverDischarges): J is conserved.
		expect(f.ownedOutstanding()).toEqual([started.jobId])
		expect(f.completionCommits()).toBe(0)
		expect(f.currentPhase()).not.toBe("completed")
		// The AUTHENTIC evicted commitment cannot settle J
		// (L02_EvictConservesObligation): A's registration is gone.
		expect(commit(handoffA)).toBe(0)
		expect(f.ownedOutstanding()).toEqual([started.jobId])
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(MAX_DEFERRED_CANONICAL_INVOCATIONS)

		// ---- 6: J is RE-OBSERVED through the real tool under invocation B ---
		const handoffB = await observeThroughRealTool(INVOCATION_B)
		// B entered AT capacity: the oldest RETAINED invocation (filler-01) is
		// released, so the retained set stays bounded at exactly the capacity.
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(MAX_DEFERRED_CANONICAL_INVOCATIONS)
		// ---- 7: registration alone does not consume J -----------------------
		expect(f.ownedOutstanding()).toEqual([started.jobId])
		expect(f.completionCommits()).toBe(0)
		expect(f.currentPhase()).not.toBe("completed")

		// ---- 8: B's authentic committed handoff settles J EXACTLY ONCE -----
		expect(commit(handoffB)).toBe(1)
		expect(f.ownedOutstanding()).toEqual([])
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(MAX_DEFERRED_CANONICAL_INVOCATIONS - 1)

		// ---- 9: duplicate B and late A commitments settle NOTHING -----------
		expect(commit(handoffB)).toBe(0)
		expect(commit(handoffA)).toBe(0)
		expect(f.ownedOutstanding()).toEqual([])
		// ---- 10: unrelated obligations remain conserved ---------------------
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])

		// ---- 11: exactly ONE authoritative completion is published ----------
		await f.emitSubmitAndExit()
		expect(f.completionCommits()).toBe(1)
		expect(f.completedPhaseWrites()).toBe(1)
		expect(f.authoritativePublications).toHaveLength(1)
		expect(f.currentPhase()).toBe("completed")
		// A late duplicate `done` + a repeated barrier re-evaluation publish
		// nothing more: the publication cardinality stays exactly one.
		await f.events.handleSessionEvent(
			agentEvent(SESSION_ID, { type: "done", reason: "completed", text: "Task completed.", iterations: 1 }),
		)
		await f.events.reevaluateDeferredCompletionBarrier()
		await drainContinuationTrigger()
		expect(f.completionCommits()).toBe(1)
		expect(f.authoritativePublications).toHaveLength(1)
		expect(f.currentPhase()).toBe("completed")

		// ---- EXACT evicted / retained identity -------------------------------
		// J is consumed, so an authenticated commitment can no longer settle it
		// but STILL reports 1 iff its invocation is registered. This discriminates
		// membership exactly: A (evicted at the capacity boundary) and filler-01
		// (evicted by B's registration) report 0; the eleven retained
		// registrations report 1; then the retained set is empty.
		expect(commit(fillerHandoffs[0]!)).toBe(0)
		for (const retained of fillerHandoffs.slice(1)) {
			expect(commit(retained)).toBe(1)
		}
		expect(commit(evictingHandoff)).toBe(1)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		expect(commit(handoffA)).toBe(0)
		expect(commit(handoffB)).toBe(0)

		// The obligation set and the unrelated foreign obligation are untouched.
		expect(f.ownedOutstanding()).toEqual([])
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])
		expect(f.completionCommits()).toBe(1)
		expect(f.authoritativePublications).toHaveLength(1)
		// 14 distinct invocations (A + the 12 fillers that exceed the capacity +
		// B), each one real provider turn (tool call + closing dispatch): no
		// extra provider work was substituted.
		expect(model.requests.length).toBe(28)
		expect(f.manager.hasRunningBackgroundJobForOwner(SESSION_ID)).toBe(false)
	})

	/**
	 * L05 / R06 — BOUNDED NO-PROGRESS EXHAUSTION (production correspondence).
	 *
	 * Model rows established (tools/formal-verification/verification/
	 * vtk_toca.committed-handoff-settlement.dfy, admitted at commit c7e68b88e):
	 *   L05_RegisterConservesExhaustion / L05_CommitConservesExhaustion /
	 *   L05_EvictConservesExhaustion / L05_NoProgressNeverErasesExhaustion /
	 *   L05_OnlyAuthorizedInterventionClearsExhaustion — the exhaustion reason
	 *   is CONSERVED by every production step; ONLY an authorized intervention
	 *   clears it.
	 *   L06_NoProgressDecreasesBudget / L06_BudgetZeroBecomesExhausted /
	 *   L06_RegistrationDoesNotReplenishBudget /
	 *   L06_AutonomousStepNeverIncreasesBudget / L06_ExhaustedStopsAutonomy /
	 *   L06_BoundedAutonomousNoProgress — the no-progress budget is FINITE and
	 *   only ever decreases.
	 *   R05_AutonomyExhaustsNoResetAuthorizedIntervention /
	 *   R06_PauseRetainsExhaustionLateFactAndIntervention — autonomy exhausts
	 *   with no reset; further no-progress cycles are no-ops; the owed
	 *   obligation J is conserved; no false completion is published.
	 *
	 * DECLARED MODEL -> PRODUCTION MAPPING (REAL_PRODUCTION_SEAM):
	 *   RECOVERY_BUDGET     -> the REAL production policy object the host
	 *                          installs for ACT mode, taken from the REAL
	 *                          producer `buildSessionConfig({ mode: "act" })`:
	 *                          threshold 5, `maxRecoveryInstructions` 2 (the
	 *                          RECOVERY_BUDGET counterpart), run ceiling 4 —
	 *                          with the production host progress classifier and
	 *                          the production terminal-authority hook attached.
	 *                          Forwarded VERBATIM at the session-config seam.
	 *   NoProgressCycle     -> ONE real provider round whose tool call is the
	 *                          REAL `command_status` observation of terminal
	 *                          job J. The runtime's own round classification is
	 *                          `inspected` (no edit, no executed command, no new
	 *                          observation identity), so the round is charged to
	 *                          the consecutive unproductive streak.
	 *   RecoveryInstruction -> the runtime's OWN `decideExecutionStagnation` +
	 *                          `applyExecutionStagnationDecision` boundary: the
	 *                          instruction is injected into the NEXT dispatched
	 *                          request and announced by a runtime status-notice.
	 *   Budget exhaustion   -> the runtime's OWN `allowance_exhausted`
	 *                          evaluation; the production terminal-authority
	 *                          hook then concludes the bounded stop.
	 *   DispatchAdmitted    -> the runtime's next model request; AFTER the stop
	 *                          no further provider request is dispatched.
	 *   owed / settled      -> `unconsumedOwnedTerminalJobIdsForOwner` and the
	 *                          registered-but-undelivered deferred canonical
	 *                          observations (`commitDeferredCanonicalObservations`
	 *                          is never called by this witness).
	 *   publications        -> the SdkSessionEventCoordinator authoritative
	 *                          completion publication
	 *                          (`isAuthoritativelyCompletedResult`).
	 *
	 * COUNT DISTINCTIONS: provider requests = `ScriptedModel.requests.length`
	 * (one per `stream()` dispatch); scheduler rounds = the runtime's own
	 * iteration/round boundary (one logical-round fold per iteration);
	 * recovery-authority decisions = the runtime's own `status-notice`
	 * injections and the terminal stop.
	 *
	 * SUBSTITUTED BOUNDARY (disclosed): the provider transport is the incumbent
	 * scripted `AgentModel`; commitment delivery is EXPLICITLY withheld
	 * (`autoCommit: false`, the same controlled delivery the incumbent L04/R01
	 * and L02/R04 witnesses use). No stagnation accounting, recovery decision,
	 * settlement, admission, eviction or publication decision is stubbed,
	 * re-implemented or synthesized by the test.
	 */
	it("L05/R06: bounded no-progress exhaustion — the real production recovery authority spends its budget over redundant terminal observations, reaches its bounded exhaustion condition and publishes no completion", async () => {
		const model = new ScriptedModel()
		// THE REAL PRODUCTION RECOVERY POLICY: the exact object the VS Code host
		// installs on the session config for ACT mode, produced by the REAL
		// production producer (never re-stated in the test).
		const { buildSessionConfig } = await import("../cline-session-factory")
		const productionConfig = await buildSessionConfig({
			cwd: join(workdir, "workspace"),
			mode: "act",
		})
		const productionPolicy = productionConfig.executionStagnationPolicy
		expect(productionPolicy).toBeDefined()
		if (!productionPolicy) {
			throw new Error("the production session producer must supply the ACT recovery policy")
		}
		// THE ACTUAL PRODUCTION RECOVERY BOUND AND ITS THRESHOLD.
		expect(productionPolicy.unproductiveRoundThreshold).toBe(5)
		expect(productionPolicy.maxRecoveryInstructions).toBe(2)
		expect(productionPolicy.maxTotalRecoveryInstructions).toBe(4)
		expect(productionPolicy.enabled).toBe(true)
		// The production-selected host progress classifier and the production
		// terminal authority are part of the SAME object.
		expect(typeof productionPolicy.classifyToolCall).toBe("function")
		expect(typeof productionPolicy.terminalAuthority).toBe("function")

		const f = await composeFixture(model, {
			// Commitment delivery is WITHHELD: every observation registers and
			// registers only. The recovery authority must exhaust on
			// REGISTRATION alone.
			autoCommit: false,
			executionStagnationPolicy: productionPolicy,
		})
		fixture = f

		// The policy reached the runtime VERBATIM through the real forwarding
		// seam: session config -> host AgentConfig -> runtime config.
		expect(f.seam.agentConfig?.executionStagnationPolicy).toBe(productionPolicy)
		expect(f.seam.runtimeStagnationPolicy).toBe(productionPolicy)

		// ---- 1: a REAL owned terminal job J remains an outstanding obligation
		const started = await f.manager.start(
			{
				command: "printf 'c5c3c1-l05r06\\n'",
				cwd: workdir,
				waitBudgetMs: 5_000,
				executionDeadlineMs: 10_000,
			},
			{ sessionId: SESSION_ID } as never,
		)
		f.translatorState.recordLaunchedBackgroundJob(started.jobId)
		await started.terminalPromise
		const status = await f.manager.status({ jobId: started.jobId, waitMs: 0 })
		expect(status.ok).toBe(true)
		if (!status.ok) throw new Error("fixture requires a readable terminal snapshot")
		expect(status.snapshot.state).toBe("exited")
		expect(status.snapshot.exitCode).toBe(0)
		expect(f.manager.observeTerminalJob(started.jobId)?.ownerSessionId).toBe(SESSION_ID)
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: started.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(
			recordTerminalReceiptFromLifecycle(f.notify, {
				event: "command_job_terminal_committed",
				jobId: started.jobId,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: status.snapshot.state,
				exitCode: status.snapshot.exitCode,
			}).kind,
		).toBe("recorded")
		// Unrelated foreign obligation for conservation assertions.
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: FOREIGN_JOB_ID,
				sessionId: FOREIGN_SESSION_ID,
				taskId: FOREIGN_TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		// ---- 2: completion is REQUESTED but HELD because J is outstanding ----
		await f.emitSubmitAndExit()
		expect(f.completionCommits()).toBe(0)
		expect(f.completedPhaseWrites()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)
		expect(f.currentPhase()).not.toBe("completed")
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		// ---- 3-6: the bounded no-progress burst ------------------------------
		// The numbers are DERIVED from the real production policy, never
		// hard-coded: the runtime spends the episode allowance of corrective
		// instructions (one full unproductive streak each), and then reaches the
		// SAME threshold once more with the allowance spent — the exhaustion
		// boundary.
		const unproductiveThreshold = productionPolicy.unproductiveRoundThreshold
		const episodeAllowance = productionPolicy.maxRecoveryInstructions
		const EXHAUSTION_ROUNDS = unproductiveThreshold * (episodeAllowance + 1)
		// The script OFFERS more no-progress rounds than the authority can ever
		// admit: the surplus is itself the bound's evidence (they are never
		// dispatched).
		const SCRIPTED_ROUNDS = EXHAUSTION_ROUNDS + 5
		model.commandStatusBurst = {
			firstDispatchIndex: 0,
			rounds: SCRIPTED_ROUNDS,
			jobId: started.jobId,
			toolCallIdPrefix: "call-c5c3c1-l05r06",
		}

		const runResult = (await f.host.runTurn({
			sessionId: SESSION_ID,
			prompt: "observe the finished job until the recovery authority is exhausted",
		})) as Record<string, unknown> | undefined

		// ---- 3: every authentic observation registered, NONE delivered ------
		expect(f.observedHandoffs).toHaveLength(EXHAUSTION_ROUNDS)
		for (const [index, handoff] of f.observedHandoffs.entries()) {
			expect(handoff.toolName).toBe("command_status")
			expect(handoff.toolCallId).toBe(`call-c5c3c1-l05r06-${String(index).padStart(2, "0")}`)
			expect(handoff.isError).toBe(false)
			const records = (
				Array.isArray(handoff.output) ? handoff.output : [handoff.output]
			) as Array<Record<string, unknown>>
			expect(records[0]?.ok).toBe(true)
			expect(records[0]?.jobId).toBe(started.jobId)
			expect(records[0]?.state).toBe(status.snapshot.state)
		}
		// The deferred canonical observations were REGISTERED (bounded by the
		// incumbent capacity) and their commitments were NEVER delivered here.
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(
			Math.min(EXHAUSTION_ROUNDS, MAX_DEFERRED_CANONICAL_INVOCATIONS),
		)

		// ---- 4: redundant observations neither discharge J nor count as progress
		expect(f.ownedOutstanding()).toEqual([started.jobId])
		// The rounds WERE charged to the consecutive unproductive streak: the
		// runtime's own status-notices name the REAL unproductive round count.
		const injections = f.runtimeEvents
			.filter(
				(event) =>
					event.type === "status-notice" &&
					String(event.message).includes("execution stagnation detected"),
			)
			.map((event) => String(event.message))
		expect(injections).toHaveLength(episodeAllowance)
		expect(injections[0]).toContain(`after ${unproductiveThreshold} unproductive round(s)`)
		expect(injections[0]).toContain(`(attempt 1/${episodeAllowance})`)
		expect(injections[1]).toContain(`after ${unproductiveThreshold} unproductive round(s)`)
		expect(injections[1]).toContain(`(attempt ${episodeAllowance}/${episodeAllowance})`)

		// The corrective instruction reached the NEXT dispatched provider request
		// (the runtime's own injection boundary), and NEVER an earlier one.
		const requestTexts = (request: AgentModelRequest | undefined): string[] => {
			const texts: string[] = []
			for (const message of request?.messages ?? []) {
				if (typeof message.content === "string") {
					texts.push(message.content)
					continue
				}
				if (Array.isArray(message.content)) {
					for (const part of message.content) {
						if (
							part &&
							typeof part === "object" &&
							"text" in part &&
							typeof (part as { text: unknown }).text === "string"
						) {
							texts.push((part as { text: string }).text)
						}
					}
				}
			}
			return texts
		}
		const stagnationInstructionCount = (request: AgentModelRequest | undefined): number =>
			requestTexts(request).filter((text) => text.startsWith("[SYSTEM] Execution has stalled:")).length
		expect(stagnationInstructionCount(model.requests[0])).toBe(0)
		expect(stagnationInstructionCount(model.requests[unproductiveThreshold - 1])).toBe(0)
		expect(model.requests[unproductiveThreshold]?.messages.length).toBeGreaterThan(0)
		expect(stagnationInstructionCount(model.requests[unproductiveThreshold])).toBe(1)
		expect(stagnationInstructionCount(model.requests[unproductiveThreshold * 2])).toBe(2)
		// NO third instruction is EVER injected: the real budget was never replenished.
		for (const request of model.requests.slice(unproductiveThreshold * 2)) {
			expect(stagnationInstructionCount(request)).toBe(2)
		}

		// ---- 5/6: the budget decreased and the REAL bounded exhaustion condition
		// was reached: the production terminal authority concluded the stop.
		// Provider requests and runtime iterations are DISTINCT but agree by
		// construction here (one dispatch per logical round).
		expect(model.requests.length).toBe(EXHAUSTION_ROUNDS)
		expect(runResult?.status).toBe("aborted")
		expect(runResult?.iterations).toBe(EXHAUSTION_ROUNDS)
		expect(f.runtime()?.snapshot().status).toBe("aborted")
		expect(f.runtime()?.snapshot().lastError).toBe(EXECUTION_STAGNATION_TERMINATION_REASON)

		// ---- 7: further no-progress offers neither replenish nor restart -----
		// The script offered SCRIPTED_ROUNDS - EXHAUSTION_ROUNDS further
		// no-progress rounds; the authority dispatched NONE of them.
		expect(SCRIPTED_ROUNDS).toBeGreaterThan(EXHAUSTION_ROUNDS)
		expect(model.requests.length).toBe(EXHAUSTION_ROUNDS)
		// Another completion request is STILL held (J is still owed) and no
		// authoritative completion is published.
		await f.emitSubmitAndExit()
		await f.events.reevaluateDeferredCompletionBarrier()
		await drainContinuationTrigger()
		expect(f.completionCommits()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)
		expect(f.currentPhase()).not.toBe("completed")
		expect(model.requests.length).toBe(EXHAUSTION_ROUNDS)
		expect(
			f.runtimeEvents.filter(
				(event) =>
					event.type === "status-notice" &&
					String(event.message).includes("execution stagnation detected"),
			),
		).toHaveLength(episodeAllowance)

		// ---- 8: J remains owed; the unrelated foreign obligation is conserved
		expect(f.ownedOutstanding()).toEqual([started.jobId])
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(
			Math.min(EXHAUSTION_ROUNDS, MAX_DEFERRED_CANONICAL_INVOCATIONS),
		)
		expect(f.manager.hasRunningBackgroundJobForOwner(SESSION_ID)).toBe(false)

		// ---- 9: NO authoritative completion is published ---------------------
		expect(f.completionCommits()).toBe(0)
		expect(f.completedPhaseWrites()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)
		expect(f.currentPhase()).not.toBe("completed")
	})

	/**
	 * L05 / R06 — LATE TERMINAL-FACT SETTLEMENT AFTER BOUNDED RECOVERY
	 * EXHAUSTION (production correspondence).
	 *
	 * Model rows (tools/formal-verification/verification/
	 * vtk_toca.committed-handoff-settlement.dfy):
	 *   R06_PauseRetainsExhaustionLateFactAndIntervention — bounded autonomy
	 *   exhaustion with no reset; the owed obligation J is conserved across
	 *   exhaustion; the late terminal fact is admissible AFTER exhaustion;
	 *   L05_CommitConservesExhaustion — a commitment CONSERVES the exhaustion
	 *   reason and never clears it; L06_RegistrationDoesNotReplenishBudget /
	 *   L06_ExhaustedStopsAutonomy — settlement replenishes nothing and
	 *   restarts no autonomous dispatch.
	 *
	 * PRODUCTION LIFECYCLE BOUNDARIES INSPECTED AND EXERCISED:
	 *   1. RUNTIME ABORT (stagnation stop): the AgentRuntime catch concludes
	 *      `status: "aborted"` with `lastError:
	 *      execution_stagnation_recovery_exhausted`. It ends the RUN only; it
	 *      does NOT invoke the host abort lifecycle, so the owner's deferred
	 *      registrations SURVIVE exhaustion (observed: the retained set is at
	 *      the real capacity bound).
	 *   2. DEFERRED-OBSERVATION DISCARD: the production ABORT lifecycle
	 *      (`VscodeSessionHost.abort` ->
	 *      `discardDeferredCanonicalObservationsForOwner`) is an OPERATOR /
	 *      session boundary distinct from the runtime's internal stagnation
	 *      stop. This witness does NOT exercise it and therefore makes NO
	 *      claim about late delivery after a host abort; the incumbent L04/R01
	 *      witness already exercises that owner-scoped supersession authority.
	 *   3. LATE COMMIT: the production `onToolResultCommitted` closure
	 *      (session config -> host AgentConfig -> runtime config; hostHook ===
	 *      runtimeHook) -> the REAL `commitDeferredCanonicalObservations`
	 *      authority. Because the aborted run commits no further tool result,
	 *      the late delivery is exercised through THAT SAME closure with
	 *      auto-commit re-enabled (delivery was withheld during the burst).
	 *   4. RUNTIME ABORTED vs HOST PAUSED vs USER-RESUMABLE: the runtime state
	 *      is `aborted` (the runtime's own snapshot). The completion request is
	 *      independently HELD by the production completion barrier; whatever
	 *      phase/writer that hold actually published is reported verbatim and
	 *      is NOT claimed as a UI-pause correspondence unless the real BCB-hold
	 *      writer wrote it.
	 *
	 * SUBSTITUTED BOUNDARY (disclosed): the provider transport is the
	 * incumbent scripted AgentModel; commitment delivery is withheld during the
	 * burst (`autoCommit: false`, the same controlled delivery the incumbent
	 * L04/R01, L02/R04 and L05/R06 witnesses declare) so the late delivery is
	 * a controlled, observable event. No stagnation accounting, recovery
	 * decision, settlement, admission, eviction, discarding or publication
	 * decision is stubbed or re-implemented.
	 *
	 * Evidence class: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE).
	 */
	it("L05/R06-late: an authentic terminal-fact handoff retained at bounded recovery exhaustion is settled late through the real production commit boundary exactly once, without replenishing recovery authority or restarting autonomous provider dispatch", async () => {
		const model = new ScriptedModel()
		// THE REAL PRODUCTION RECOVERY POLICY (same producer as the incumbent
		// L05/R06 witness; forwarded VERBATIM at the session-config seam).
		const { buildSessionConfig } = await import("../cline-session-factory")
		const productionConfig = await buildSessionConfig({
			cwd: join(workdir, "workspace"),
			mode: "act",
		})
		const productionPolicy = productionConfig.executionStagnationPolicy
		expect(productionPolicy).toBeDefined()
		if (!productionPolicy) {
			throw new Error("the production session producer must supply the ACT recovery policy")
		}
		expect(productionPolicy.unproductiveRoundThreshold).toBe(5)
		expect(productionPolicy.maxRecoveryInstructions).toBe(2)
		expect(productionPolicy.maxTotalRecoveryInstructions).toBe(4)
		expect(productionPolicy.enabled).toBe(true)

		// autoCommit OFF during the burst: every observation REGISTERS and its
		// commitment is WITHHELD. Delivery is enabled only AFTER exhaustion.
		const f = await composeFixture(model, {
			autoCommit: false,
			executionStagnationPolicy: productionPolicy,
		})
		fixture = f

		expect(f.seam.agentConfig?.executionStagnationPolicy).toBe(productionPolicy)
		expect(f.seam.runtimeStagnationPolicy).toBe(productionPolicy)

		// ---- 1: a REAL owned terminal job J remains an outstanding obligation
		const started = await f.manager.start(
			{
				command: "printf 'c5c3c1-l05r06late\\\\n'",
				cwd: workdir,
				waitBudgetMs: 5_000,
				executionDeadlineMs: 10_000,
			},
			{ sessionId: SESSION_ID } as never,
		)
		f.translatorState.recordLaunchedBackgroundJob(started.jobId)
		await started.terminalPromise
		const status = await f.manager.status({ jobId: started.jobId, waitMs: 0 })
		expect(status.ok).toBe(true)
		if (!status.ok) throw new Error("fixture requires a readable terminal snapshot")
		expect(status.snapshot.state).toBe("exited")
		expect(status.snapshot.exitCode).toBe(0)
		expect(f.manager.observeTerminalJob(started.jobId)?.ownerSessionId).toBe(SESSION_ID)
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: started.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(
			recordTerminalReceiptFromLifecycle(f.notify, {
				event: "command_job_terminal_committed",
				jobId: started.jobId,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: status.snapshot.state,
				exitCode: status.snapshot.exitCode,
			}).kind,
		).toBe("recorded")
		// Unrelated foreign obligation for conservation assertions.
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: FOREIGN_JOB_ID,
				sessionId: FOREIGN_SESSION_ID,
				taskId: FOREIGN_TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		// ---- 2: completion is REQUESTED but HELD because J is owed ----------
		await f.emitSubmitAndExit()
		expect(f.completionCommits()).toBe(0)
		expect(f.completedPhaseWrites()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)
		expect(f.currentPhase()).not.toBe("completed")
		expect(f.ownedOutstanding()).toEqual([started.jobId])
		// HONEST STATE OBSERVATION: whichever phase the production completion
		// hold actually published is reported verbatim. `resumable` is ONLY
		// attributed to the real BCB-hold writer when that writer wrote it —
		// no UI-pause correspondence is claimed from an untouched phase.
		const heldPhase = f.currentPhase()
		const heldWriter = f.currentWriter()
		// The ACTUAL production boundary observed: the completion barrier's
		// BCB-hold writer published the established `resumable` phase (the
		// production affordance the webview renders as "Paused"). The RUNTIME
		// is separately `aborted`; the two states are distinct and both are
		// taken from their own authorities.
		expect(heldPhase).toBe("resumable")
		expect(heldWriter).toBe("session-event-bcb-hold-resumable")

		// ---- 3-4: the bounded no-progress burst reaches the REAL recovery
		// authority's exhaustion condition (numbers derived from the policy).
		const unproductiveThreshold = productionPolicy.unproductiveRoundThreshold
		const episodeAllowance = productionPolicy.maxRecoveryInstructions
		const EXHAUSTION_ROUNDS = unproductiveThreshold * (episodeAllowance + 1)
		const SCRIPTED_ROUNDS = EXHAUSTION_ROUNDS + 5
		const BURST_PREFIX = "call-c5c3c1-r06late"
		model.commandStatusBurst = {
			firstDispatchIndex: 0,
			rounds: SCRIPTED_ROUNDS,
			jobId: started.jobId,
			toolCallIdPrefix: BURST_PREFIX,
		}
		const runResult = (await f.host.runTurn({
			sessionId: SESSION_ID,
			prompt: "observe the finished job until the recovery authority is exhausted",
		})) as Record<string, unknown> | undefined

		const requestTexts = (request: AgentModelRequest | undefined): string[] => {
			const texts: string[] = []
			for (const message of request?.messages ?? []) {
				if (typeof message.content === "string") {
					texts.push(message.content)
					continue
				}
				if (Array.isArray(message.content)) {
					for (const part of message.content) {
						if (
							part &&
							typeof part === "object" &&
							"text" in part &&
							typeof (part as { text: unknown }).text === "string"
						) {
							texts.push((part as { text: string }).text)
						}
					}
				}
			}
			return texts
		}
		const stagnationInstructionCount = (request: AgentModelRequest | undefined): number =>
			requestTexts(request).filter((text) => text.startsWith("[SYSTEM] Execution has stalled:")).length
		const stagnationNotices = (): string[] =>
			f.runtimeEvents
				.filter(
					(event) =>
						event.type === "status-notice" && String(event.message).includes("execution stagnation detected"),
				)
				.map((event) => String(event.message))

		// Every authentic observation committed by the runtime during the burst,
		// and NONE of their commitments delivered yet.
		expect(f.observedHandoffs).toHaveLength(EXHAUSTION_ROUNDS)
		for (const [index, handoff] of f.observedHandoffs.entries()) {
			expect(handoff.toolName).toBe("command_status")
			expect(handoff.toolCallId).toBe(`${BURST_PREFIX}-${String(index).padStart(2, "0")}`)
			expect(handoff.isError).toBe(false)
			const records = (
				Array.isArray(handoff.output) ? handoff.output : [handoff.output]
			) as Array<Record<string, unknown>>
			expect(records[0]?.ok).toBe(true)
			expect(records[0]?.jobId).toBe(started.jobId)
			expect(records[0]?.state).toBe(status.snapshot.state)
		}
		expect(f.commitSettledCounts).toHaveLength(0)

		// The retained deferred registration set sits at the REAL capacity
		// bound: the registrations SURVIVED the runtime's exhaustion stop.
		const retainedAtExhaustion = Math.min(EXHAUSTION_ROUNDS, MAX_DEFERRED_CANONICAL_INVOCATIONS)
		expect(retainedAtExhaustion).toBe(MAX_DEFERRED_CANONICAL_INVOCATIONS)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(retainedAtExhaustion)
		// The surplus scripted rounds were never dispatched.
		expect(model.requests.length).toBe(EXHAUSTION_ROUNDS)
		expect(SCRIPTED_ROUNDS).toBeGreaterThan(EXHAUSTION_ROUNDS)

	// ---- 2 (RUNTIME ABORT): the real production recovery authority reached
	// its bounded exhaustion condition and the run is truthfully ABORTED.
	expect(runResult?.status).toBe("aborted")
	expect(f.runtime()?.snapshot().status).toBe("aborted")
	expect(f.runtime()?.snapshot().lastError).toBe(EXECUTION_STAGNATION_TERMINATION_REASON)
	const instructionsAtExhaustion = stagnationNotices()
	expect(instructionsAtExhaustion).toHaveLength(episodeAllowance)
	expect(stagnationInstructionCount(model.requests[EXHAUSTION_ROUNDS - 1])).toBe(episodeAllowance)

	// ---- 3: no false authoritative completion is published; J stays owed
	expect(f.ownedOutstanding()).toEqual([started.jobId])
	expect(f.completionCommits()).toBe(0)
	expect(f.completedPhaseWrites()).toBe(0)
	expect(f.authoritativePublications).toHaveLength(0)
	expect(f.currentPhase()).not.toBe("completed")
	expect(f.manager.hasRunningBackgroundJobForOwner(SESSION_ID)).toBe(false)

	// ---- 4: identify the authentic committed handoff for J that REMAINED
	// REGISTERED at exhaustion, and contrast it with an authentic handoff
	// whose registration was EVICTED at the capacity bound.
	const evictedHandoff = f.observedHandoffs[0]
	const retainedHandoff = f.observedHandoffs[EXHAUSTION_ROUNDS - 1]
	if (!evictedHandoff || !retainedHandoff) {
		throw new Error("the burst must have committed authentic handoffs")
	}
	expect(retainedHandoff.toolCallId).toBe(
		`${BURST_PREFIX}-${String(EXHAUSTION_ROUNDS - 1).padStart(2, "0")}`,
	)
	expect(retainedHandoff.toolName).toBe("command_status")
	expect(retainedHandoff.isError).toBe(false)
	// STALE/LOST commitment: the authentic but EVICTED handoff cannot
	// settle anything, and J remains owed. (Registration loss is NOT the
	// same outcome as an authenticated settlement.)
	expect(f.notify.commitDeferredCanonicalObservations(evictedHandoff)).toBe(0)
	expect(f.ownedOutstanding()).toEqual([started.jobId])
	expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(retainedAtExhaustion)
	expect(f.authoritativePublications).toHaveLength(0)

	// ---- 5: EXERCISE THE ACTUAL PRODUCTION LIFECYCLE BOUNDARY governing
	// late delivery: the exact `onToolResultCommitted` closure forwarded
	// session config -> host AgentConfig -> runtime config. The registration
	// remained admissible after exhaustion (the runtime stop did not run the
	// host abort discard), so the authentic late handoff is DELIVERED.
	expect(f.seam.hostHook).toBeDefined()
	expect(f.seam.runtimeHook).toBe(f.seam.hostHook)
	f.setAutoCommit(true)
	f.deliverCommittedHandoffThroughProductionHook(retainedHandoff)

	// The REAL commit boundary observed the obligation owed immediately
	// before the settlement authority ran, and the committed tool-result
	// was already in the runtime transcript at that boundary.
	expect(f.preCommit.outstandingBeforeCommit).toEqual([started.jobId])
	expect(f.preCommit.transcriptHasToolResult).toBe(true)

	// ---- 6: exactly-once settlement of J through the real authority
	expect(f.commitSettledCounts).toEqual([1])
	expect(f.ownedOutstanding()).toEqual([])
	expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(retainedAtExhaustion - 1)

	// ---- 8: a duplicate commitment of the SAME identity changes nothing
	f.deliverCommittedHandoffThroughProductionHook(retainedHandoff)
	expect(f.commitSettledCounts).toEqual([1, 0])
	expect(f.notify.commitDeferredCanonicalObservations(retainedHandoff)).toBe(0)
	expect(f.ownedOutstanding()).toEqual([])
	expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(retainedAtExhaustion - 1)
	expect(f.authoritativePublications).toHaveLength(0)
	expect(f.completionCommits()).toBe(0)


		// ---- 7: settlement does NOT replenish recovery instructions, clear
		// the exhaustion authority or restart autonomous provider dispatch.
		expect(model.requests.length).toBe(EXHAUSTION_ROUNDS)
		expect(f.runtime()?.snapshot().status).toBe("aborted")
		expect(f.runtime()?.snapshot().lastError).toBe(EXECUTION_STAGNATION_TERMINATION_REASON)
		expect(runResult?.status).toBe("aborted")
		expect(stagnationNotices()).toEqual(instructionsAtExhaustion)
		expect(stagnationInstructionCount(model.requests[EXHAUSTION_ROUNDS - 1])).toBe(episodeAllowance)

		// ---- 9: the unrelated foreign obligation is CONSERVED ----------------
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])

		// ---- 10: the completion disposition and publication cardinality are
		// observed through the production completion authority (the
		// SdkSessionEventCoordinator), independently of the recovery authority.
		await f.emitSubmitAndExit()
		expect(f.completionCommits()).toBe(1)
		expect(f.authoritativePublications).toHaveLength(1)
		expect(f.currentPhase()).toBe("completed")
		// Logical completion cardinality (the commit transition) and the
		// authoritative publication cardinality are both exactly one at the
		// commit boundary.
		const completedWritesAtCommit = f.completedPhaseWrites()
		expect(completedWritesAtCommit).toBe(1)
		await f.events.reevaluateDeferredCompletionBarrier()
		await drainContinuationTrigger()
		expect(f.completionCommits()).toBe(1)
		expect(f.authoritativePublications).toHaveLength(1)
		expect(f.currentPhase()).toBe("completed")
		// HONEST CARDINALITY: a repeated barrier re-evaluation re-asserts the
		// SAME terminal phase (`completedPhaseWrites` counts the physical phase
		// writes, not logical commits); it publishes no second completion.
		const completedWritesAfterReevaluation = f.completedPhaseWrites()
		expect(completedWritesAfterReevaluation).toBeGreaterThanOrEqual(completedWritesAtCommit)
		// The completion was admitted WITHOUT any new provider dispatch and
		// while the recovery authority remains exhausted.
		expect(model.requests.length).toBe(EXHAUSTION_ROUNDS)
		expect(f.runtime()?.snapshot().status).toBe("aborted")
		expect(f.runtime()?.snapshot().lastError).toBe(EXECUTION_STAGNATION_TERMINATION_REASON)
		expect(stagnationNotices()).toEqual(instructionsAtExhaustion)

		// A late duplicate `done` + a repeated barrier re-evaluation publish
		// NOTHING more: publication cardinality stays exactly one.
		await f.events.handleSessionEvent(
			agentEvent(SESSION_ID, { type: "done", reason: "completed", text: "Task completed.", iterations: 1 }),
		)
		await f.events.reevaluateDeferredCompletionBarrier()
		await drainContinuationTrigger()
		expect(f.completionCommits()).toBe(1)
		expect(f.authoritativePublications).toHaveLength(1)
		expect(f.currentPhase()).toBe("completed")
		expect(model.requests.length).toBe(EXHAUSTION_ROUNDS)
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])
	})

	/**
	 * L05 / L06 / R05 — AUTHORIZED OPERATOR INTERVENTION AFTER BOUNDED
	 * RECOVERY EXHAUSTION (production correspondence).
	 *
	 * Model rows (tools/formal-verification/verification/
	 * vtk_toca.committed-handoff-settlement.dfy): L05 (bounded recovery
	 * exhaustion with J conserved and no completion published), L06 (the
	 * exhaustion retains its real reason; redundant events replenish
	 * nothing), R05 (recovery authority is re-established at an authentic
	 * authorized operator intervention without fabricating settlement or
	 * completion).
	 *
	 * PRODUCTION BOUNDARIES EXERCISED (all real, none stubbed):
	 *   - the ACT recovery policy from `buildSessionConfig({ mode: "act" })`,
	 *     forwarded verbatim session config -> host AgentConfig -> runtime;
	 *   - AgentRuntime stagnation accounting, its read-only decision snapshot
	 *     and its terminal evaluation;
	 *   - the REAL host turn queue (`LocalRuntimeHost.runTurn` with
	 *     `delivery: "queue"` plus the structural `runtimeControlKind:
	 *     "completion_continuation_control"` discriminator the production
	 *     continuation factory stamps) — the ORDINARY AUTONOMOUS CONTINUATION;
	 *   - the REAL operator Resume boundary: `SdkFollowupCoordinator
	 *     .askResponse` -> `continueIdleSession` ->
	 *     `establishResumedActivationBaseline` -> `fireAndForgetSend` ->
	 *     `sdkHost.send` -> `LocalRuntimeHost.runTurn`.
	 *
	 * DISCLOSED SUBSTITUTIONS / LIMITS:
	 *   - the provider transport is the incumbent scripted AgentModel;
	 *   - the coordinator's host-facing callbacks are thin adapters over the
	 *     real LocalRuntimeHost; its UI/transcript ports are inert no-ops.
	 *     `establishResumedActivationBaseline` is the REAL production function
	 *     but returns early here (the fixture installs no TWL registry
	 *     binding), so no ledger-side effect of that function is claimed;
	 *   - commitment delivery is withheld during the bursts (`autoCommit:
	 *     false`, the incumbent controlled delivery).
	 *
	 * HONEST OUTCOME: the ordinary autonomous continuation is NOT refused
	 * after recovery exhaustion. The counterexample is PRESERVED (phase 5)
	 * and the first failed authoritative boundary is named: host turn
	 * admission (`LocalRuntimeHost.runTurn` -> pending-prompt drain ->
	 * `AgentRuntime.execute`) carries no exhaustion gate, and
	 * `AgentRuntime.execute` unconditionally re-creates the run-scoped
	 * stagnation accounting at run start. The authorized operator resume
	 * boundary (phase 7) is shown to re-establish fresh recovery authority —
	 * but it is NOT the only production path that does.
	 *
	 * Evidence class: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE).
	 */
	it("L05/L06/R05: authorized operator intervention after bounded recovery exhaustion — exhaustion preserves the owed obligation, redundant internal events change nothing, an ordinary autonomous continuation is REFUSED with zero dispatches and conserved recovery authority (converted counterexample), and the real operator Resume boundary re-establishes fresh recovery authority and permitted dispatch", async () => {
		const model = new ScriptedModel()
		// THE REAL PRODUCTION RECOVERY POLICY (same producer the incumbent
		// L05/R06 witnesses use; never re-stated in the test).
		const { buildSessionConfig } = await import("../cline-session-factory")
		const productionConfig = await buildSessionConfig({
			cwd: join(workdir, "workspace"),
			mode: "act",
		})
		const productionPolicy = productionConfig.executionStagnationPolicy
		expect(productionPolicy).toBeDefined()
		if (!productionPolicy) {
			throw new Error("the production session producer must supply the ACT recovery policy")
		}
		expect(productionPolicy.unproductiveRoundThreshold).toBe(5)
		expect(productionPolicy.maxRecoveryInstructions).toBe(2)
		expect(productionPolicy.maxTotalRecoveryInstructions).toBe(4)
		expect(productionPolicy.enabled).toBe(true)

		const f = await composeFixture(model, {
			autoCommit: false,
			executionStagnationPolicy: productionPolicy,
		})
		fixture = f
		expect(f.seam.agentConfig?.executionStagnationPolicy).toBe(productionPolicy)
		expect(f.seam.runtimeStagnationPolicy).toBe(productionPolicy)
		// ---- 1: a REAL owned terminal job J remains an owed obligation ------
		const started = await f.manager.start(
			{
				command: "printf 'c5c3c1-l05r05\\n'",
				cwd: workdir,
				waitBudgetMs: 5_000,
				executionDeadlineMs: 10_000,
			},
			{ sessionId: SESSION_ID } as never,
		)
		f.translatorState.recordLaunchedBackgroundJob(started.jobId)
		await started.terminalPromise
		const status = await f.manager.status({ jobId: started.jobId, waitMs: 0 })
		expect(status.ok).toBe(true)
		if (!status.ok) throw new Error("fixture requires a readable terminal snapshot")
		expect(status.snapshot.state).toBe("exited")
		expect(status.snapshot.exitCode).toBe(0)
		expect(f.manager.observeTerminalJob(started.jobId)?.ownerSessionId).toBe(SESSION_ID)
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: started.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(
			recordTerminalReceiptFromLifecycle(f.notify, {
				event: "command_job_terminal_committed",
				jobId: started.jobId,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: status.snapshot.state,
				exitCode: status.snapshot.exitCode,
			}).kind,
		).toBe("recorded")
		// Unrelated foreign obligation for conservation assertions.
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: FOREIGN_JOB_ID,
				sessionId: FOREIGN_SESSION_ID,
				taskId: FOREIGN_TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		// ---- 2: completion is REQUESTED but HELD because J is owed ----------
		await f.emitSubmitAndExit()
		expect(f.completionCommits()).toBe(0)
		expect(f.completedPhaseWrites()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)
		expect(f.currentPhase()).not.toBe("completed")
		expect(f.ownedOutstanding()).toEqual([started.jobId])
		expect(f.currentPhase()).toBe("resumable")
		expect(f.currentWriter()).toBe("session-event-bcb-hold-resumable")

		// Local projections of the runtime's OWN read-only outputs.
		const requestTexts = (request: AgentModelRequest | undefined): string[] => {
			const texts: string[] = []
			for (const message of request?.messages ?? []) {
				if (typeof message.content === "string") {
					texts.push(message.content)
					continue
				}
				if (Array.isArray(message.content)) {
					for (const part of message.content) {
						if (
							part &&
							typeof part === "object" &&
							"text" in part &&
							typeof (part as { text: unknown }).text === "string"
						) {
							texts.push((part as { text: string }).text)
						}
					}
				}
			}
			return texts
		}
		const stagnationInstructionCount = (request: AgentModelRequest | undefined): number =>
			requestTexts(request).filter((text) => text.startsWith("[SYSTEM] Execution has stalled:")).length
		const stagnationNotices = (): string[] =>
			f.runtimeEvents
				.filter(
					(event) =>
						event.type === "status-notice" &&
						String(event.message).includes("execution stagnation detected"),
				)
				.map((event) => String(event.message))
		const settleUntil = async (predicate: () => boolean, timeoutMs = 5_000): Promise<boolean> => {
			const deadline = Date.now() + timeoutMs
			while (Date.now() < deadline) {
				if (predicate()) return true
				await new Promise((resolve) => setTimeout(resolve, 10))
			}
			return predicate()
		}

		// ---- 3: bounded no-progress burst -> REAL recovery exhaustion -------
		// The numbers are DERIVED from the real production policy.
		const unproductiveThreshold = productionPolicy.unproductiveRoundThreshold
		const episodeAllowance = productionPolicy.maxRecoveryInstructions
		const absoluteCeiling = productionPolicy.maxTotalRecoveryInstructions
		const EXHAUSTION_ROUNDS = unproductiveThreshold * (episodeAllowance + 1)
		const BURST_PREFIX = "call-c5c3c1-l05r05"
		model.commandStatusBurst = {
			firstDispatchIndex: 0,
			rounds: EXHAUSTION_ROUNDS + 5,
			jobId: started.jobId,
			toolCallIdPrefix: BURST_PREFIX,
		}
		const exhaustedRunResult = (await f.host.runTurn({
			sessionId: SESSION_ID,
			prompt: "observe the finished job until the recovery authority is exhausted",
		})) as Record<string, unknown> | undefined

		expect(model.requests.length).toBe(EXHAUSTION_ROUNDS)
		expect(exhaustedRunResult?.status).toBe("aborted")
		expect(f.runtime()?.snapshot().status).toBe("aborted")
		expect(f.runtime()?.snapshot().lastError).toBe(EXECUTION_STAGNATION_TERMINATION_REASON)
		const runIdAtExhaustion = f.runtime()?.snapshot().runId

		// 2: exhaustion RETAINS its real production reason, no false
		// completion is published, and J is still owed.
		const snapshotAtExhaustion = f.runtime()?.executionStagnationDecisionSnapshot()
		expect(snapshotAtExhaustion).toBeDefined()
		if (!snapshotAtExhaustion) {
			throw new Error("the runtime must publish its stagnation decision snapshot")
		}
		expect(snapshotAtExhaustion.effectiveUnproductiveRoundThreshold).toBe(unproductiveThreshold)
		expect(snapshotAtExhaustion.effectiveMaxRecoveryInstructions).toBe(episodeAllowance)
		expect(snapshotAtExhaustion.effectiveMaxTotalRecoveryInstructions).toBe(absoluteCeiling)
		// The episode-local allowance was spent; the run-scoped ceiling was NOT.
		expect(snapshotAtExhaustion.episodeRecoveryInstructions).toBe(episodeAllowance)
		expect(snapshotAtExhaustion.runRecoveryInstructions).toBe(episodeAllowance)
		const exhaustionRecords = (snapshotAtExhaustion.records ?? []) as unknown as Array<
			Record<string, unknown>
		>
		expect(exhaustionRecords.some((record) => record.evaluationReason === "episode_allowance_exhausted")).toBe(true)
		expect(
			exhaustionRecords.some(
				(record) =>
					record.terminalEvaluation === "recovery_exhausted" &&
					record.stopReason === EXECUTION_STAGNATION_TERMINATION_REASON,
			),
		).toBe(true)
		const noticesAtExhaustion = stagnationNotices()
		expect(noticesAtExhaustion).toHaveLength(episodeAllowance)
		expect(noticesAtExhaustion[0]).toContain(`(attempt 1/${episodeAllowance})`)
		expect(noticesAtExhaustion[1]).toContain(`(attempt ${episodeAllowance}/${episodeAllowance})`)
		expect(f.ownedOutstanding()).toEqual([started.jobId])
		expect(f.completionCommits()).toBe(0)
		expect(f.completedPhaseWrites()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)
		expect(f.currentPhase()).not.toBe("completed")

		// ---- 4: redundant internal events cannot clear exhaustion -----------
		await f.emitSubmitAndExit()
		await f.events.reevaluateDeferredCompletionBarrier()
		await drainContinuationTrigger()
		await f.events.handleSessionEvent(
			agentEvent(SESSION_ID, {
				type: "done",
				reason: "completed",
				text: "Task completed.",
				iterations: 1,
			}),
		)
		await drainContinuationTrigger()
		expect(model.requests.length).toBe(EXHAUSTION_ROUNDS)
		expect(f.runtime()?.snapshot().status).toBe("aborted")
		expect(f.runtime()?.snapshot().lastError).toBe(EXECUTION_STAGNATION_TERMINATION_REASON)
		expect(f.runtime()?.snapshot().runId).toBe(runIdAtExhaustion)
		expect(stagnationNotices()).toEqual(noticesAtExhaustion)
		expect(f.completionCommits()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		// ---- 5: ORDINARY AUTONOMOUS CONTINUATION IS REFUSED ----------------
		// (CONVERTED COUNTEREXAMPLE — the P0 defect repaired.)
		// The exact send the production continuation factory makes: queue
		// delivery plus the structural `runtimeControlKind` discriminator. An
		// exhausted recovery authority must NOT be renewed by it: the host
		// admission boundary refuses the request BEFORE it is queued or
		// dispatched, so no provider request is issued at all.
		model.commandStatusBurst = undefined
		const queuedContinuation = await f.host.runTurn({
			sessionId: SESSION_ID,
			prompt: "Continue: observe the held jobIds and finish.",
			delivery: "queue",
			runtimeControlKind: "completion_continuation_control",
		})
		// The refusal returns no result (nothing was dispatched, nothing was
		// enqueued) and yields ZERO additional provider dispatches.
		expect(queuedContinuation).toBeUndefined()
		await settleUntil(() => model.requests.length > EXHAUSTION_ROUNDS, 300)
		expect(model.requests.length).toBe(EXHAUSTION_ROUNDS)
		// NO new run: the run identity, the terminal status, the exhaustion
		// reason and the spent recovery accounting are all CONSERVED.
		expect(f.runtime()?.snapshot().runId).toBe(runIdAtExhaustion)
		expect(f.runtime()?.snapshot().status).toBe("aborted")
		expect(f.runtime()?.snapshot().lastError).toBe(EXECUTION_STAGNATION_TERMINATION_REASON)
		const snapshotAfterAutonomous = f.runtime()?.executionStagnationDecisionSnapshot()
		expect(snapshotAfterAutonomous?.episodeRecoveryInstructions).toBe(episodeAllowance)
		expect(snapshotAfterAutonomous?.runRecoveryInstructions).toBe(episodeAllowance)
		expect(stagnationNotices()).toEqual(noticesAtExhaustion)
		// The refusal fabricates NOTHING: J is still owed, no completion was
		// published, the committed phase is unchanged, and the unrelated
		// foreign obligation is conserved.
		expect(f.ownedOutstanding()).toEqual([started.jobId])
		expect(f.completionCommits()).toBe(0)
		expect(f.completedPhaseWrites()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)
		expect(f.currentPhase()).not.toBe("completed")
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])

		// ---- 6: re-exhaust from the post-counterexample dispatch index -------
		const RE_EXHAUSTION_START = model.requests.length
		// The refused autonomous continuation contributed ZERO dispatches, so
		// re-exhaustion starts from exactly the exhausted-run cardinality.
		expect(RE_EXHAUSTION_START).toBe(EXHAUSTION_ROUNDS)
		model.commandStatusBurst = {
			firstDispatchIndex: RE_EXHAUSTION_START,
			rounds: EXHAUSTION_ROUNDS + 5,
			jobId: started.jobId,
			toolCallIdPrefix: "call-c5c3c1-l05r05-re",
		}
		const reExhaustedResult = (await f.host.runTurn({
			sessionId: SESSION_ID,
			prompt: "observe the finished job until the recovery authority is exhausted again",
		})) as Record<string, unknown> | undefined
		const DISPATCHES_AT_RE_EXHAUSTION = RE_EXHAUSTION_START + EXHAUSTION_ROUNDS
		expect(model.requests.length).toBe(DISPATCHES_AT_RE_EXHAUSTION)
		expect(reExhaustedResult?.status).toBe("aborted")
		expect(f.runtime()?.snapshot().status).toBe("aborted")
		expect(f.runtime()?.snapshot().lastError).toBe(EXECUTION_STAGNATION_TERMINATION_REASON)
		const runIdAtReExhaustion = f.runtime()?.snapshot().runId
		const snapshotAtReExhaustion = f.runtime()?.executionStagnationDecisionSnapshot()
		expect(snapshotAtReExhaustion?.episodeRecoveryInstructions).toBe(episodeAllowance)
		expect(snapshotAtReExhaustion?.runRecoveryInstructions).toBe(episodeAllowance)
		expect(stagnationNotices()).toHaveLength(episodeAllowance * 2)
		expect(f.ownedOutstanding()).toEqual([started.jobId])
		expect(f.completionCommits()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)

		// ---- 7: THE REAL AUTHORIZED OPERATOR RESUME BOUNDARY -----------------
		// `SdkFollowupCoordinator.askResponse` is the production entry point of
		// the operator Resume gesture; it continues the live IDLE session in
		// place (`continueIdleSession` -> `establishResumedActivationBaseline`
		// -> `fireAndForgetSend` -> `sdkHost.send` -> the real
		// `LocalRuntimeHost.runTurn`). Nothing in this path is a test-side
		// `runTurn` call: the resume authority dispatches it.
		const OPERATOR_PROMPT = "Operator resume: observe the finished job and complete the task."
		let resumedSendPromise: Promise<unknown> | undefined
		const resumedHost = {
			send: (input: never): Promise<unknown> => f.host.runTurn(input) as Promise<unknown>,
		}
		// ACT-CLINEMM-EAC-TOCA-C5-C3-C8 — the REAL retained active-session
		// object. `SdkSessionLifecycle.getActiveSession()` returns
		// `this.activeSession`, whose identity persists until a real
		// replacement. The coordinator's current-operation identity fence
		// (`liveSession !== activeSession`) therefore compares this same
		// object with itself. A fresh object literal per accessor read would
		// model a replacement that never happened.
		const resumedActiveSession = {
			sessionId: SESSION_ID,
			sdkHost: resumedHost,
			isRunning: false,
			unsubscribe: () => {},
		}
		const operatorResume = new SdkFollowupCoordinator({
			stateManager: {} as never,
			interactions: {
				resolvePendingToolApproval: () => false,
				resolvePendingAskQuestion: () => false,
			} as never,
			sessions: {
				getActiveSession: () => resumedActiveSession,
				setRunning: () => {},
				fireAndForgetSend: (
					sdkHost: { send: (input: never) => Promise<unknown> },
					sessionId: string,
					prompt: string,
				) => {
					resumedSendPromise = sdkHost.send({ sessionId, prompt } as never)
				},
			} as never,
			messages: { appendAndEmit: () => {}, emitSessionEvents: () => {} } as never,
			taskHistory: { findHistoryItem: async () => undefined } as never,
			sessionConfigBuilder: {} as never,
			getTask: () => undefined,
			createTempSessionHost: async () => {
				throw new Error("the operator resume boundary must continue the live idle session")
			},
			getWorkspaceRoot: async () => workdir,
			loadInitialMessages: async () => undefined,
			buildStartSessionInput: () => {
				throw new Error("the operator resume boundary must not build a new session")
			},
			resolveContextMentions: async (text: string) => text,
			isClineManagedProviderActive: () => false,
			emitClineAuthError: () => {},
			resetMessageTranslator: () => {},
			postStateToWebview: async () => {},
			runExclusive: async (operation: () => Promise<void>) => {
				await operation()
			},
			onResumeFailed: () => {},
			onFollowUpAbandoned: () => {},
		} as never)

		// The resumed run's own bounded probe: 5 no-progress rounds, then a
		// plain closing turn. The probe is what DISCRIMINATES the recovered
		// allowance from a carried-over one.
		const OPERATOR_BURST_PREFIX = "call-c5c3c1-l05r05-op"
		model.commandStatusBurst = {
			firstDispatchIndex: DISPATCHES_AT_RE_EXHAUSTION,
			rounds: unproductiveThreshold,
			jobId: started.jobId,
			toolCallIdPrefix: OPERATOR_BURST_PREFIX,
		}
		const noticesBeforeResume = stagnationNotices()
		const dispatchesBeforeResume = model.requests.length
		expect(dispatchesBeforeResume).toBe(DISPATCHES_AT_RE_EXHAUSTION)

		await operatorResume.askResponse(OPERATOR_PROMPT)
		expect(resumedSendPromise).toBeDefined()
		if (!resumedSendPromise) {
			throw new Error("the operator resume boundary must dispatch a send to the host")
		}
		await resumedSendPromise

		// ---- 7 (outcome): what the AUTHORIZED intervention actually did ------
		// Provider-dispatch cardinality, exactly: ONE resumed run of
		// (unproductiveThreshold + 1) dispatches — its bounded probe rounds plus
		// its plain closing turn.
		const RESUMED_RUN_DISPATCHES = unproductiveThreshold + 1
		expect(model.requests.length).toBe(dispatchesBeforeResume + RESUMED_RUN_DISPATCHES)
		expect(f.runtime()?.snapshot().runId).not.toBe(runIdAtReExhaustion)
		expect(f.runtime()?.snapshot().status).toBe("completed")
		expect(f.runtime()?.snapshot().lastError).toBeUndefined()
		// The resumed run's FIRST request carries the operator's own prompt.
		expect(requestTexts(model.requests[dispatchesBeforeResume]).join("\n")).toContain(OPERATOR_PROMPT)
		// FRESH RECOVERY AUTHORITY: the episode allowance was re-established —
		// a NEW corrective instruction (attempt 1/2) was injected after the
		// resumed run's own unproductive streak.
		const noticesAfterResume = stagnationNotices()
		expect(noticesAfterResume).toHaveLength(noticesBeforeResume.length + 1)
		expect(noticesAfterResume[noticesAfterResume.length - 1]).toContain(
			`after ${unproductiveThreshold} unproductive round(s)`,
		)
		expect(noticesAfterResume[noticesAfterResume.length - 1]).toContain(`(attempt 1/${episodeAllowance})`)
		// HONEST CARDINALITY: the runtime's transcript PERSISTS across runs, so
		// the corrective instructions inherited from the two exhausted runs are
		// still present in the resumed run's requests (2 per exhausted run).
		// The resumed run's OWN fresh authority is visible as an INCREMENT: its
		// requests up to and including its fifth unproductive round carry the
		// inherited baseline, and its NEXT dispatched request carries exactly
		// ONE more.
		const inheritedInstructions = stagnationInstructionCount(model.requests[dispatchesBeforeResume - 1])
		expect(inheritedInstructions).toBe(episodeAllowance * 2)
		expect(stagnationInstructionCount(model.requests[dispatchesBeforeResume])).toBe(inheritedInstructions)
		expect(
			stagnationInstructionCount(model.requests[dispatchesBeforeResume + unproductiveThreshold - 1]),
		).toBe(inheritedInstructions)
		expect(stagnationInstructionCount(model.requests[dispatchesBeforeResume + unproductiveThreshold])).toBe(
			inheritedInstructions + 1,
		)
		// DISCRIMINATION (episode-local allowance vs run-scoped ceiling): BOTH
		// counters of the resumed run restarted at ZERO. After its own single
		// instruction they read 1/2 and 1/4 — not 2/2 (a carried-over episode
		// allowance) and not 3/4 (a carried-over run ceiling).
		const snapshotAfterResume = f.runtime()?.executionStagnationDecisionSnapshot()
		expect(snapshotAfterResume).toBeDefined()
		expect(snapshotAfterResume?.effectiveUnproductiveRoundThreshold).toBe(unproductiveThreshold)
		expect(snapshotAfterResume?.effectiveMaxRecoveryInstructions).toBe(episodeAllowance)
		expect(snapshotAfterResume?.effectiveMaxTotalRecoveryInstructions).toBe(absoluteCeiling)
		expect(snapshotAfterResume?.episodeRecoveryInstructions).toBe(1)
		expect(snapshotAfterResume?.runRecoveryInstructions).toBe(1)

		// ---- 8: the intervention alone publishes NO false completion ---------
		expect(f.ownedOutstanding()).toEqual([started.jobId])
		expect(f.completionCommits()).toBe(0)
		expect(f.completedPhaseWrites()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)
		expect(f.currentPhase()).not.toBe("completed")
		const dispatchesAfterIntervention = model.requests.length

		// ---- 9: an AUTHENTIC commitment of J discharges it exactly once ------
		const handoffsBeforeSettlement = f.observedHandoffs.length
		expect(handoffsBeforeSettlement).toBe(EXHAUSTION_ROUNDS * 2 + unproductiveThreshold)
		const settlementHandoff = f.observedHandoffs[handoffsBeforeSettlement - 1]
		if (!settlementHandoff) throw new Error("the resumed run must have committed authentic handoffs")
		expect(settlementHandoff.toolCallId).toBe(`${OPERATOR_BURST_PREFIX}-04`)
		expect(settlementHandoff.toolName).toBe("command_status")
		expect(settlementHandoff.isError).toBe(false)
		expect(f.commitSettledCounts).toHaveLength(0)
		f.setAutoCommit(true)
		f.deliverCommittedHandoffThroughProductionHook(settlementHandoff)
		expect(f.preCommit.outstandingBeforeCommit).toEqual([started.jobId])
		expect(f.commitSettledCounts).toEqual([1])
		expect(f.ownedOutstanding()).toEqual([])
		// A duplicate commitment of the SAME identity changes nothing.
		f.deliverCommittedHandoffThroughProductionHook(settlementHandoff)
		expect(f.commitSettledCounts).toEqual([1, 0])
		expect(f.ownedOutstanding()).toEqual([])
		expect(f.authoritativePublications).toHaveLength(0)
		expect(f.completionCommits()).toBe(0)

		// ---- 10: the completion is admitted exactly once, with NO new dispatch
		await f.emitSubmitAndExit()
		expect(f.completionCommits()).toBe(1)
		expect(f.authoritativePublications).toHaveLength(1)
		expect(f.currentPhase()).toBe("completed")
		expect(model.requests.length).toBe(dispatchesAfterIntervention)
		// The unrelated foreign obligation is CONSERVED throughout.
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])
		// A repeated barrier re-evaluation publishes no second completion.
		await f.events.reevaluateDeferredCompletionBarrier()
		await drainContinuationTrigger()
		expect(f.completionCommits()).toBe(1)
		expect(f.authoritativePublications).toHaveLength(1)
		expect(model.requests.length).toBe(dispatchesAfterIntervention)
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])
	})
	it("L05/L06/R05-queued: an autonomous continuation QUEUED BEFORE exhaustion and replayed by the host's own drain AFTER exhaustion is refused at admission with zero provider dispatches and conserved recovery authority", async () => {
		const model = new ScriptedModel()
		const { buildSessionConfig } = await import("../cline-session-factory")
		const productionConfig = await buildSessionConfig({
			cwd: join(workdir, "workspace"),
			mode: "act",
		})
		const productionPolicy = productionConfig.executionStagnationPolicy
		expect(productionPolicy).toBeDefined()
		if (!productionPolicy) {
			throw new Error("the production session producer must supply the ACT recovery policy")
		}
		const f = await composeFixture(model, {
			autoCommit: false,
			executionStagnationPolicy: productionPolicy,
		})
		fixture = f

		// ---- 1: a REAL owned terminal job J remains an owed obligation ------
		const started = await f.manager.start(
			{
				command: "printf 'c5c3c1-l05r05q\\n'",
				cwd: workdir,
				waitBudgetMs: 5_000,
				executionDeadlineMs: 10_000,
			},
			{ sessionId: SESSION_ID } as never,
		)
		f.translatorState.recordLaunchedBackgroundJob(started.jobId)
		await started.terminalPromise
		const status = await f.manager.status({ jobId: started.jobId, waitMs: 0 })
		expect(status.ok).toBe(true)
		if (!status.ok) throw new Error("fixture requires a readable terminal snapshot")
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: started.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(
			recordTerminalReceiptFromLifecycle(f.notify, {
				event: "command_job_terminal_committed",
				jobId: started.jobId,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: status.snapshot.state,
				exitCode: status.snapshot.exitCode,
			}).kind,
		).toBe("recorded")
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		// ---- 2: queue the autonomous continuation BEFORE exhaustion --------
		const unproductiveThreshold = productionPolicy.unproductiveRoundThreshold
		const episodeAllowance = productionPolicy.maxRecoveryInstructions
		const EXHAUSTION_ROUNDS = unproductiveThreshold * (episodeAllowance + 1)
		const settleUntil = async (predicate: () => boolean, timeoutMs = 5_000): Promise<boolean> => {
			const deadline = Date.now() + timeoutMs
			while (Date.now() < deadline) {
				if (predicate()) return true
				await new Promise((resolve) => setTimeout(resolve, 10))
			}
			return predicate()
		}
		model.commandStatusBurst = {
			firstDispatchIndex: 0,
			rounds: EXHAUSTION_ROUNDS + 5,
			jobId: started.jobId,
			toolCallIdPrefix: "call-c5c3c1-l05r05q",
		}
		// The production continuation send lands WHILE a provider dispatch of
		// the exhausting run is in flight — i.e. it is QUEUED BEFORE the
		// recovery authority is exhausted (the runtime's own exhaustion reason
		// is not yet published at that instant).
		let queuedContinuationPromise: Promise<unknown> | undefined
		let lastErrorAtQueueTime: string | undefined
		model.onDispatch = (dispatchIndex) => {
			if (dispatchIndex !== 2) return
			lastErrorAtQueueTime = f.runtime()?.snapshot().lastError
			queuedContinuationPromise = f.host.runTurn({
				sessionId: SESSION_ID,
				prompt: "Continue: observe the held jobIds and finish.",
				delivery: "queue",
				runtimeControlKind: "completion_continuation_control",
			})
		}
		const exhaustedRunResult = (await f.host.runTurn({
			sessionId: SESSION_ID,
			prompt: "observe the finished job until the recovery authority is exhausted",
		})) as Record<string, unknown> | undefined
		model.onDispatch = undefined
		// The queue round-trip: the entry WAS queued while the run was in
		// flight (before exhaustion), through the host's own queue.
		expect(lastErrorAtQueueTime).toBeUndefined()
		expect(queuedContinuationPromise).toBeDefined()
		await queuedContinuationPromise

		// ---- 3: the run exhausts the REAL recovery authority ---------------
		expect(model.requests.length).toBe(EXHAUSTION_ROUNDS)
		expect(exhaustedRunResult?.status).toBe("aborted")
		expect(f.runtime()?.snapshot().status).toBe("aborted")
		expect(f.runtime()?.snapshot().lastError).toBe(EXECUTION_STAGNATION_TERMINATION_REASON)
		const runIdAtExhaustion = f.runtime()?.snapshot().runId

		// ---- 4: the post-run drain replays the queued continuation ----------
		// The replay crosses the SAME host admission boundary with its queue
		// provenance (`runtimeControlKind`) intact, and is REFUSED: no provider
		// request is issued.
		expect(await settleUntil(() => model.requests.length > EXHAUSTION_ROUNDS, 300)).toBe(false)
		expect(model.requests.length).toBe(EXHAUSTION_ROUNDS)
		expect(f.runtime()?.snapshot().runId).toBe(runIdAtExhaustion)
		expect(f.runtime()?.snapshot().status).toBe("aborted")
		expect(f.runtime()?.snapshot().lastError).toBe(EXECUTION_STAGNATION_TERMINATION_REASON)
		const snapshotAfterDrain = f.runtime()?.executionStagnationDecisionSnapshot()
		expect(snapshotAfterDrain?.episodeRecoveryInstructions).toBe(episodeAllowance)
		expect(snapshotAfterDrain?.runRecoveryInstructions).toBe(episodeAllowance)

		// ---- 5: nothing was fabricated or lost ------------------------------
		expect(f.ownedOutstanding()).toEqual([started.jobId])
		expect(f.completionCommits()).toBe(0)
		expect(f.completedPhaseWrites()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)
		expect(f.currentPhase()).not.toBe("completed")
	})

	/**
	 * ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRECTION01 — W1/W3 RECOVERY-AUTHORITY
	 * CONSERVATION THROUGH THE REAL `SessionRuntime` LIFECYCLE.
	 *
	 * THE DEFECT (P0). The host admission gate
	 * (`LocalRuntimeHost.refusesExhaustedRecoveryContinuation`) reads the
	 * runtime's terminal exhaustion observation through
	 * `session.agent.snapshot()?.lastError`. In PRODUCTION
	 * `ActiveSession.agent` is the REAL `SessionRuntime` orchestrator, whose
	 * `snapshot()` delegates to `activeRuntime` — and `activeRuntime` is
	 * cleared (`this.activeRuntime = null`) in `executeRunInternal`'s finally
	 * block when the run terminates. The exhaustion observation therefore
	 * becomes UNAVAILABLE before any subsequent autonomous admission, so the
	 * gate opens and an already-exhausted recovery authority is renewed by an
	 * autonomous continuation.
	 *
	 * WHY THE INCUMBENT WITNESSES COULD NOT SEE IT. They installed
	 * `makeHostAgent(runtime)` as `ActiveSession.agent` — a RETAINED-runtime
	 * adapter whose `snapshot` always forwards to the same `AgentRuntime`
	 * instance and therefore never becomes unavailable after teardown.
	 *
	 * WHAT THIS WITNESS IS. The REAL `SessionRuntime` orchestrator (only its
	 * OWN runtime factory is overridden to inject the scripted provider
	 * transport — the same seam the incumbent
	 * `session-runtime-orchestrator.test.ts` "real AgentRuntime smoke" suite
	 * uses), driven through: a real bounded stagnation-exhaustion sequence;
	 * normal runtime termination and `activeRuntime` release; an autonomous
	 * completion continuation submitted AFTER release; an autonomous
	 * continuation QUEUED BEFORE exhaustion and replayed by the host's own
	 * drain AFTER release.
	 *
	 * Evidence class: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE).
	 */
	it("W1/W3 REAL SessionRuntime lifecycle: exhaustion stays authoritative after activeRuntime release — autonomous continuations yield zero provider dispatches, queued replay is refused, repeated refusals conserve authority, operator Resume and authorized activation remain functional", async () => {
		const model = new ScriptedModel()
		const { buildSessionConfig } = await import("../cline-session-factory")
		const productionConfig = await buildSessionConfig({
			cwd: join(workdir, "workspace"),
			mode: "act",
		})
		const productionPolicy = productionConfig.executionStagnationPolicy
		expect(productionPolicy).toBeDefined()
		if (!productionPolicy) {
			throw new Error("the production session producer must supply the ACT recovery policy")
		}
		const f = await composeFixture(model, {
			autoCommit: false,
			executionStagnationPolicy: productionPolicy,
			realSessionRuntime: true,
		})
		fixture = f
		const settleUntil = async (predicate: () => boolean, timeoutMs = 5_000): Promise<boolean> => {
			const deadline = Date.now() + timeoutMs
			while (Date.now() < deadline) {
				if (predicate()) return true
				await new Promise((resolve) => setTimeout(resolve, 10))
			}
			return predicate()
		}
		const requestTexts = (request: AgentModelRequest | undefined): string[] => {
			const texts: string[] = []
			for (const message of request?.messages ?? []) {
				if (typeof message.content === "string") {
					texts.push(message.content)
					continue
				}
				if (Array.isArray(message.content)) {
					for (const part of message.content) {
						if (
							part &&
							typeof part === "object" &&
							"text" in part &&
							typeof (part as { text: unknown }).text === "string"
						) {
							texts.push((part as { text: string }).text)
						}
					}
				}
			}
			return texts
		}
		const stagnationNotices = (): string[] =>
			f.runtimeEvents
				.filter(
					(event) =>
						event.type === "status-notice" &&
						String(event.message).includes("execution stagnation detected"),
				)
				.map((event) => String(event.message))

		// ---- 1: a REAL owned, RUNNING job J is the observed target ----------
		// The production observation-eligibility authority grants loop
		// treatment ONLY to a genuinely running, owned, in-budget job. A
		// running job is therefore the shape in which repeated
		// `command_status` observations reach the recovery authority through
		// the REAL SessionRuntime instead of tripping the ordinary loop
		// detector (which is the incumbent behaviour for repeated reads of an
		// already-consumed terminal result).
		const started = await f.manager.start(
			{
				command: "sleep 6",
				cwd: workdir,
				waitBudgetMs: 5_000,
				executionDeadlineMs: 30_000,
			},
			{ sessionId: SESSION_ID } as never,
		)
		f.translatorState.recordLaunchedBackgroundJob(started.jobId)
		const runningStatus = await f.manager.status({ jobId: started.jobId, waitMs: 0 })
		expect(runningStatus.ok).toBe(true)
		if (!runningStatus.ok) throw new Error("fixture requires a readable running snapshot")
		expect(runningStatus.snapshot.state).toBe("running")
		expect(f.manager.isAuthorizedBoundedObservationTarget(started.jobId, SESSION_ID)).toBe(true)
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: FOREIGN_JOB_ID,
				sessionId: FOREIGN_SESSION_ID,
				taskId: FOREIGN_TASK_ID,
			}).kind,
		).toBe("recorded")

		// ---- 2: the bounded no-progress burst exhausts the REAL authority ---
		const unproductiveThreshold = productionPolicy.unproductiveRoundThreshold
		const episodeAllowance = productionPolicy.maxRecoveryInstructions
		const EXHAUSTION_ROUNDS = unproductiveThreshold * (episodeAllowance + 1)
		const runningObservationInput = { jobId: started.jobId, waitMs: 0 }
		model.commandStatusBurst = {
			firstDispatchIndex: 0,
			rounds: EXHAUSTION_ROUNDS + 5,
			jobId: started.jobId,
			toolCallIdPrefix: "call-c5c3c1-w1real",
			input: runningObservationInput,
		}
		const exhaustedRunResult = (await f.host.runTurn({
			sessionId: SESSION_ID,
			prompt: "observe the running job until the recovery authority is exhausted",
		})) as Record<string, unknown> | undefined

		expect(model.requests.length).toBe(EXHAUSTION_ROUNDS)
		// With the REAL `SessionRuntime` the host's `runTurn` returns the
		// legacy `AgentResult` projection (`finishReason`), whose `aborted`
		// value is derived from the runtime's own `status: "aborted"` result.
		expect(exhaustedRunResult?.finishReason).toBe("aborted")
		// The production policy reached the runtime VERBATIM through the real
		// SessionRuntime forwarding seam (session config -> AgentConfig ->
		// SessionRuntime runtime config).
		expect(f.seam.agentConfig?.executionStagnationPolicy).toBe(productionPolicy)
		expect(f.seam.runtimeStagnationPolicy).toBe(productionPolicy)
		// The runtime's OWN terminal decision.
		expect(f.runtime()?.snapshot().status).toBe("aborted")
		expect(f.runtime()?.snapshot().lastError).toBe(EXECUTION_STAGNATION_TERMINATION_REASON)
		// Every authentic observation was committed; the consecutive
		// unproductive streak was charged by the runtime's own authority and
		// the recovery allowance was spent.
		expect(f.observedHandoffs).toHaveLength(EXHAUSTION_ROUNDS)
		expect(stagnationNotices()).toHaveLength(episodeAllowance)
		const runIdAtExhaustion = f.runtime()?.snapshot().runId
		// ---- 3: normal termination + activeRuntime release -------------------
		// The REAL SessionRuntime cleared `activeRuntime` in its teardown
		// finally block, so the production observation seam is now UNAVAILABLE.
		expect(f.host.getActiveRuntimeSnapshot(SESSION_ID)).toBeUndefined()
		expect(f.host.getActiveRuntimeDecisionSnapshot(SESSION_ID)).toBeUndefined()
		const dispatchesAtExhaustion = model.requests.length

		// ---- 4: autonomous completion continuation submitted AFTER release ---
		// The exact send the production continuation factory makes: queue
		// delivery plus the structural `runtimeControlKind` discriminator.
		model.commandStatusBurst = undefined
		const autonomousAfterRelease = await f.host.runTurn({
			sessionId: SESSION_ID,
			prompt: "Continue: observe the held jobIds and finish.",
			delivery: "queue",
			runtimeControlKind: "completion_continuation_control",
		})
		// FAILED BOUNDARY (against the pre-correction production subject): if
		// the exhaustion observation did not survive teardown, the gate opens,
		// the entry is queued, the host's own drain replays it and ONE
		// provider dispatch is issued. The authoritative expectation is ZERO.
		const dispatchedAfterRelease = await settleUntil(
			() => model.requests.length > dispatchesAtExhaustion,
			300,
		)
		expect(dispatchedAfterRelease).toBe(false)
		expect(model.requests.length).toBe(dispatchesAtExhaustion)
		expect(autonomousAfterRelease).toBeUndefined()

		// ---- 5: repeated rejected continuations do not renew authority ------
		for (let attempt = 0; attempt < 3; attempt += 1) {
			await f.host.runTurn({
				sessionId: SESSION_ID,
				prompt: "Continue: observe the held jobIds and finish.",
				delivery: "queue",
				runtimeControlKind: "completion_continuation_control",
			})
		}
		expect(
			await settleUntil(() => model.requests.length > dispatchesAtExhaustion, 200),
		).toBe(false)
		expect(model.requests.length).toBe(dispatchesAtExhaustion)
		// No new run: run identity, terminal status, exhaustion reason and
		// spent recovery accounting are all CONSERVED. The refusal is
		// idempotent and creates no retry loop.
		expect(f.runtime()?.snapshot().runId).toBe(runIdAtExhaustion)
		expect(f.runtime()?.snapshot().status).toBe("aborted")
		expect(f.runtime()?.snapshot().lastError).toBe(EXECUTION_STAGNATION_TERMINATION_REASON)
		const snapshotAfterRefusals = f.runtime()?.executionStagnationDecisionSnapshot()
		expect(snapshotAfterRefusals?.episodeRecoveryInstructions).toBe(episodeAllowance)
		expect(snapshotAfterRefusals?.runRecoveryInstructions).toBe(episodeAllowance)
		expect(stagnationNotices()).toHaveLength(episodeAllowance)
		// Nothing fabricated: no completion, foreign obligation conserved.
		expect(f.manager.hasRunningBackgroundJobForOwner(SESSION_ID)).toBe(true)
		expect(f.completionCommits()).toBe(0)
		expect(f.completedPhaseWrites()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)
		expect(f.currentPhase()).not.toBe("completed")
		expect(
			f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID),
		).toEqual([FOREIGN_JOB_ID])

		// ---- 6: a GENUINE AUTHORIZED ACTIVATION is NOT blocked --------------
		// A plain operator host send (no runtime-control discriminator)
		// starts a NEW run: exhaustion is superseded only by a legitimate,
		// explicitly authorized authority transition, never by an autonomous
		// continuation. The scripted turn is a plain closing turn.
		const dispatchesBeforeActivation = model.requests.length
		expect(dispatchesBeforeActivation).toBe(EXHAUSTION_ROUNDS)
		const activatedResult = (await f.host.runTurn({
			sessionId: SESSION_ID,
			prompt: "Operator activation: continue the task.",
		})) as Record<string, unknown> | undefined
		expect(model.requests.length).toBe(dispatchesBeforeActivation + 1)
		expect(activatedResult?.finishReason).toBe("completed")
		expect(f.runtime()?.snapshot().runId).not.toBe(runIdAtExhaustion)
		expect(f.runtime()?.snapshot().status).toBe("completed")
		expect(f.runtime()?.snapshot().lastError).toBeUndefined()

		// ---- 6b: a NON-EXHAUSTION terminal outcome preserves incumbent
		// behavior: an autonomous continuation after a cleanly COMPLETED run
		// is NOT refused (the conservation gate is scoped to the exhausted
		// recovery authority only).
		const dispatchesAfterActivation = model.requests.length
		const autonomousAfterCompletion = await f.host.runTurn({
			sessionId: SESSION_ID,
			prompt: "Continue: finish the task.",
			delivery: "queue",
			runtimeControlKind: "completion_continuation_control",
		})
		expect(autonomousAfterCompletion).toBeUndefined()
		const dispatchedAfterCompletion = await settleUntil(
			() => model.requests.length > dispatchesAfterActivation,
			1_000,
		)
		expect(dispatchedAfterCompletion).toBe(true)
		expect(model.requests.length).toBe(dispatchesAfterActivation + 1)
		expect(f.runtime()?.snapshot().status).toBe("completed")
		expect(f.runtime()?.snapshot().lastError).toBeUndefined()

		// ---- 7: the job reaches its terminal state; its owed obligation is
		// established through the REAL production lifecycle writers ----------
		await started.terminalPromise
		const status = await f.manager.status({ jobId: started.jobId, waitMs: 0 })
		expect(status.ok).toBe(true)
		if (!status.ok) throw new Error("fixture requires a readable terminal snapshot")
		expect(status.snapshot.state).toBe("exited")
		expect(status.snapshot.exitCode).toBe(0)
		expect(f.manager.observeTerminalJob(started.jobId)?.ownerSessionId).toBe(SESSION_ID)
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: started.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(
			recordTerminalReceiptFromLifecycle(f.notify, {
				event: "command_job_terminal_committed",
				jobId: started.jobId,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: status.snapshot.state,
				exitCode: status.snapshot.exitCode,
			}).kind,
		).toBe("recorded")
		expect(f.ownedOutstanding()).toEqual([started.jobId])

		// ---- 7b: the REAL AUTHORIZED OPERATOR RESUME boundary --------------
		const OPERATOR_PROMPT = "Operator resume: observe the finished job and complete the task."
		let resumedSendPromise: Promise<unknown> | undefined
		const resumedHost = {
			send: (input: never): Promise<unknown> => f.host.runTurn(input) as Promise<unknown>,
		}
		// ACT-CLINEMM-EAC-TOCA-C5-C3-C8 — the REAL retained active-session
		// object. `SdkSessionLifecycle.getActiveSession()` returns
		// `this.activeSession`, whose identity persists until a real
		// replacement. The coordinator's current-operation identity fence
		// (`liveSession !== activeSession`) therefore compares this same
		// object with itself. A fresh object literal per accessor read would
		// model a replacement that never happened.
		const resumedActiveSession = {
			sessionId: SESSION_ID,
			sdkHost: resumedHost,
			isRunning: false,
			unsubscribe: () => {},
		}
		const operatorResume = new SdkFollowupCoordinator({
			stateManager: {} as never,
			interactions: {
				resolvePendingToolApproval: () => false,
				resolvePendingAskQuestion: () => false,
			} as never,
			sessions: {
				getActiveSession: () => resumedActiveSession,
				setRunning: () => {},
				fireAndForgetSend: (
					sdkHost: { send: (input: never) => Promise<unknown> },
					sessionId: string,
					prompt: string,
				) => {
					resumedSendPromise = sdkHost.send({ sessionId, prompt } as never)
				},
			} as never,
			messages: { appendAndEmit: () => {}, emitSessionEvents: () => {} } as never,
			taskHistory: { findHistoryItem: async () => undefined } as never,
			sessionConfigBuilder: {} as never,
			getTask: () => undefined,
			createTempSessionHost: async () => {
				throw new Error("the operator resume boundary must continue the live idle session")
			},
			getWorkspaceRoot: async () => workdir,
			loadInitialMessages: async () => undefined,
			buildStartSessionInput: () => {
				throw new Error("the operator resume boundary must not build a new session")
			},
			resolveContextMentions: async (text: string) => text,
			isClineManagedProviderActive: () => false,
			emitClineAuthError: () => {},
			resetMessageTranslator: () => {},
			postStateToWebview: async () => {},
			runExclusive: async (operation: () => Promise<void>) => {
				await operation()
			},
			onResumeFailed: () => {},
			onFollowUpAbandoned: () => {},
		} as never)

		// The resumed run observes the NOW-TERMINAL job exactly once through
		// the REAL `command_status` tool (one terminal observation registers
		// the deferred canonical observation), then closes with a plain turn.
		const OPERATOR_TERMINAL_TOOL_CALL_ID = "call-c5c3c1-w1real-terminal"
		const noticesBeforeResume = stagnationNotices()
		const dispatchesBeforeResume = model.requests.length
		model.commandStatusToolCall = {
			dispatchIndex: dispatchesBeforeResume,
			toolCallId: OPERATOR_TERMINAL_TOOL_CALL_ID,
			jobId: started.jobId,
		}
		const runIdBeforeResume = f.runtime()?.snapshot().runId

		await operatorResume.askResponse(OPERATOR_PROMPT)
		expect(resumedSendPromise).toBeDefined()
		if (!resumedSendPromise) {
			throw new Error("the operator resume boundary must dispatch a send to the host")
		}
		await resumedSendPromise

		// Genuine authorized operator Resume remains functional: ONE resumed
		// run (the terminal observation round plus its plain closing turn), a
		// NEW run identity, a completed terminal outcome, and the operator's
		// own prompt in the first resumed request. The authorized transition
		// supersedes the conserved exhaustion, and it fabricates no recovery
		// accounting of its own.
		const RESUMED_RUN_DISPATCHES = 2
		expect(model.requests.length).toBe(dispatchesBeforeResume + RESUMED_RUN_DISPATCHES)
		expect(f.runtime()?.snapshot().runId).not.toBe(runIdBeforeResume)
		expect(f.runtime()?.snapshot().status).toBe("completed")
		expect(f.runtime()?.snapshot().lastError).toBeUndefined()
		expect(requestTexts(model.requests[dispatchesBeforeResume]).join("\n")).toContain(OPERATOR_PROMPT)
		// The authorized transition supersedes the exhaustion: the resumed
		// run is a genuinely new activation with its own (unspent) recovery
		// authority, and no stagnation instruction was injected.
		expect(stagnationNotices()).toEqual(noticesBeforeResume)
		const snapshotAfterResume = f.runtime()?.executionStagnationDecisionSnapshot()
		expect(snapshotAfterResume?.episodeRecoveryInstructions).toBe(0)
		expect(snapshotAfterResume?.runRecoveryInstructions).toBe(0)
		// ---- 8: late authenticated settlement remains possible ---------------
		const dispatchesAfterIntervention = model.requests.length
		const handoffsBeforeSettlement = f.observedHandoffs.length
		const settlementHandoff = f.observedHandoffs[handoffsBeforeSettlement - 1]
		if (!settlementHandoff) throw new Error("the resumed run must have committed authentic handoffs")
		expect(settlementHandoff.toolCallId).toBe(OPERATOR_TERMINAL_TOOL_CALL_ID)
		expect(settlementHandoff.toolName).toBe("command_status")
		expect(settlementHandoff.isError).toBe(false)
		expect(f.commitSettledCounts).toHaveLength(0)
		f.setAutoCommit(true)
		f.deliverCommittedHandoffThroughProductionHook(settlementHandoff)
		expect(f.commitSettledCounts).toEqual([1])
		expect(f.ownedOutstanding()).toEqual([])
		// duplicate delivery settles nothing and fabricates no completion.
		f.deliverCommittedHandoffThroughProductionHook(settlementHandoff)
		expect(f.commitSettledCounts).toEqual([1, 0])
		expect(f.authoritativePublications).toHaveLength(0)
		expect(f.completionCommits()).toBe(0)

		// ---- 9: no false or duplicate authoritative completion ---------------
		await f.emitSubmitAndExit()
		expect(f.completionCommits()).toBe(1)
		expect(f.authoritativePublications).toHaveLength(1)
		expect(f.currentPhase()).toBe("completed")
		expect(model.requests.length).toBe(dispatchesAfterIntervention)
		expect(
			f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID),
		).toEqual([FOREIGN_JOB_ID])
		await f.events.reevaluateDeferredCompletionBarrier()
		await drainContinuationTrigger()
		expect(f.completionCommits()).toBe(1)
		expect(f.authoritativePublications).toHaveLength(1)
		expect(model.requests.length).toBe(dispatchesAfterIntervention)
	})

	/**
	 * ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRECTION01 — W1/W3 QUEUED-THEN-REPLAYED
	 * THROUGH THE REAL `SessionRuntime` LIFECYCLE.
	 *
	 * An autonomous completion continuation QUEUED while the exhausting run is
	 * still in flight (BEFORE exhaustion, when no terminal observation exists)
	 * is replayed by the host's OWN pending-prompt drain AFTER the run ended
	 * and the real `SessionRuntime` released `activeRuntime`. The replay
	 * crosses the SAME host admission boundary with its queue provenance
	 * (`runtimeControlKind`) intact and must be REFUSED: zero provider
	 * dispatches, conserved exhaustion authority (= the queue does not become
	 * a renewal path around the admission gate).
	 *
	 * Evidence class: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE).
	 */
	it("W1/W3 REAL SessionRuntime queued-before-exhaustion replay: a continuation queued before exhaustion and replayed by the host drain after activeRuntime release is refused with zero provider dispatches and conserved recovery authority", async () => {
		const model = new ScriptedModel()
		const { buildSessionConfig } = await import("../cline-session-factory")
		const productionConfig = await buildSessionConfig({
			cwd: join(workdir, "workspace"),
			mode: "act",
		})
		const productionPolicy = productionConfig.executionStagnationPolicy
		expect(productionPolicy).toBeDefined()
		if (!productionPolicy) {
			throw new Error("the production session producer must supply the ACT recovery policy")
		}
		const f = await composeFixture(model, {
			autoCommit: false,
			executionStagnationPolicy: productionPolicy,
			realSessionRuntime: true,
		})
		fixture = f
		const settleUntil = async (predicate: () => boolean, timeoutMs = 5_000): Promise<boolean> => {
			const deadline = Date.now() + timeoutMs
			while (Date.now() < deadline) {
				if (predicate()) return true
				await new Promise((resolve) => setTimeout(resolve, 10))
			}
			return predicate()
		}
		const stagnationNotices = (): string[] =>
			f.runtimeEvents
				.filter(
					(event) =>
						event.type === "status-notice" &&
						String(event.message).includes("execution stagnation detected"),
				)
				.map((event) => String(event.message))

		// ---- 1: a REAL owned, RUNNING job J is the observed target ----------
		const started = await f.manager.start(
			{
				command: "sleep 6",
				cwd: workdir,
				waitBudgetMs: 5_000,
				executionDeadlineMs: 30_000,
			},
			{ sessionId: SESSION_ID } as never,
		)
		f.translatorState.recordLaunchedBackgroundJob(started.jobId)
		expect(f.manager.isAuthorizedBoundedObservationTarget(started.jobId, SESSION_ID)).toBe(true)
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: FOREIGN_JOB_ID,
				sessionId: FOREIGN_SESSION_ID,
				taskId: FOREIGN_TASK_ID,
			}).kind,
		).toBe("recorded")

		// ---- 2: queue the autonomous continuation BEFORE exhaustion --------
		const unproductiveThreshold = productionPolicy.unproductiveRoundThreshold
		const episodeAllowance = productionPolicy.maxRecoveryInstructions
		const EXHAUSTION_ROUNDS = unproductiveThreshold * (episodeAllowance + 1)
		model.commandStatusBurst = {
			firstDispatchIndex: 0,
			rounds: EXHAUSTION_ROUNDS + 5,
			jobId: started.jobId,
			toolCallIdPrefix: "call-c5c3c1-w1queued",
			input: { jobId: started.jobId, waitMs: 0 },
		}
		// The production continuation send lands WHILE a provider dispatch of
		// the exhausting run is in flight — BEFORE the recovery authority is
		// exhausted (no terminal observation exists yet).
		let queuedContinuationPromise: Promise<unknown> | undefined
		let lastErrorAtQueueTime: string | undefined
		let dispositionAtQueueTime: unknown
		model.onDispatch = (dispatchIndex) => {
			if (dispatchIndex !== 2) return
			lastErrorAtQueueTime = f.runtime()?.snapshot().lastError
			dispositionAtQueueTime = f.host.getActiveRuntimeSnapshot(SESSION_ID)?.lastError
			queuedContinuationPromise = f.host.runTurn({
				sessionId: SESSION_ID,
				prompt: "Continue: observe the held jobIds and finish.",
				delivery: "queue",
				runtimeControlKind: "completion_continuation_control",
			})
		}
		const exhaustedRunResult = (await f.host.runTurn({
			sessionId: SESSION_ID,
			prompt: "observe the running job until the recovery authority is exhausted",
		})) as Record<string, unknown> | undefined
		model.onDispatch = undefined
		// The queue round-trip: the entry WAS queued while the run was in
		// flight, before any exhaustion observation existed.
		expect(lastErrorAtQueueTime).toBeUndefined()
		expect(dispositionAtQueueTime).toBeUndefined()
		expect(queuedContinuationPromise).toBeDefined()
		await queuedContinuationPromise

		// ---- 3: the run exhausts the REAL recovery authority ---------------
		expect(model.requests.length).toBe(EXHAUSTION_ROUNDS)
		expect(exhaustedRunResult?.finishReason).toBe("aborted")
		expect(f.runtime()?.snapshot().status).toBe("aborted")
		expect(f.runtime()?.snapshot().lastError).toBe(EXECUTION_STAGNATION_TERMINATION_REASON)
		const runIdAtExhaustion = f.runtime()?.snapshot().runId
		// activeRuntime was released by the REAL SessionRuntime.
		expect(f.host.getActiveRuntimeSnapshot(SESSION_ID)).toBeUndefined()

		// ---- 4: the post-run drain replays the queued continuation ----------
		// The replay crosses the SAME host admission boundary with its queue
		// provenance (`runtimeControlKind`) intact, and is REFUSED: no provider
		// request is issued.
		expect(await settleUntil(() => model.requests.length > EXHAUSTION_ROUNDS, 300)).toBe(false)
		expect(model.requests.length).toBe(EXHAUSTION_ROUNDS)
		expect(f.runtime()?.snapshot().runId).toBe(runIdAtExhaustion)
		expect(f.runtime()?.snapshot().status).toBe("aborted")
		expect(f.runtime()?.snapshot().lastError).toBe(EXECUTION_STAGNATION_TERMINATION_REASON)
		const snapshotAfterDrain = f.runtime()?.executionStagnationDecisionSnapshot()
		expect(snapshotAfterDrain?.episodeRecoveryInstructions).toBe(episodeAllowance)
		expect(snapshotAfterDrain?.runRecoveryInstructions).toBe(episodeAllowance)
		expect(stagnationNotices()).toHaveLength(episodeAllowance)

		// ---- 5: nothing was fabricated or lost ------------------------------
		expect(f.completionCommits()).toBe(0)
		expect(f.completedPhaseWrites()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)
		expect(f.currentPhase()).not.toBe("completed")
		expect(
			f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID),
		).toEqual([FOREIGN_JOB_ID])
	})

	/**
	 * ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRECTION01 / L07-R07 PRODUCTION
	 * LIFETIME-ISOLATION QUALIFICATION.
	 *
	 * ONE composed production fixture (the REAL `SessionRuntime` lifecycle
	 * fixture, the REAL production recovery policy, a REAL owned running job,
	 * the REAL owner-scoped obligation / deferred-registration authorities)
	 * establishes, across the exercised lifetime boundaries:
	 *
	 *   1. retained exhaustion SURVIVES runtime teardown and repeated
	 *      autonomous admission attempts within the SAME task activation;
	 *   2. an AUTHORIZED successor activation legitimately supersedes the
	 *      retained exhaustion disposition;
	 *   3. an UNRELATED session on the SAME host cannot inherit the exhausted
	 *      recovery authority (and its own activation does not renew it);
	 *   5. owner-scoped terminal obligations and deferred registrations remain
	 *      ISOLATED across those lifetime boundaries;
	 *   6. LATE STALE events fabricate neither settlement nor authoritative
	 *      completion.
	 *
	 * Condition 4 (a stale continuation of an OLDER activation) is qualified by
	 * the companion witness that follows this one.
	 *
	 * Evidence class: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE).
	 */
	it("L07/R07 lifetime isolation: retained exhaustion survives teardown and repeated autonomous admission attempts, is superseded only by an authorized successor activation, is NOT inherited by an unrelated session on the same host, owner-scoped obligations and deferred registrations stay isolated, and late stale events fabricate neither settlement nor completion", async () => {
		const model = new ScriptedModel()
		const { buildSessionConfig } = await import("../cline-session-factory")
		const productionConfig = await buildSessionConfig({
			cwd: join(workdir, "workspace"),
			mode: "act",
		})
		const productionPolicy = productionConfig.executionStagnationPolicy
		expect(productionPolicy).toBeDefined()
		if (!productionPolicy) {
			throw new Error("the production session producer must supply the ACT recovery policy")
		}
		const f = await composeFixture(model, {
			autoCommit: false,
			executionStagnationPolicy: productionPolicy,
			realSessionRuntime: true,
		})
		fixture = f
		// The primary session's EXACT production `onToolResultCommitted`
		// closure. Captured BEFORE the unrelated SECONDARY session is started
		// on the same host (which installs its own closure), so the late stale
		// handoffs below reach the primary session's own authority.
		const primaryCommittedHook = f.seam.hostHook as (handoff: CommitHandoff) => void
		expect(typeof primaryCommittedHook).toBe("function")

		const settleUntil = async (predicate: () => boolean, timeoutMs = 5_000): Promise<boolean> => {
			const deadline = Date.now() + timeoutMs
			while (Date.now() < deadline) {
				if (predicate()) return true
				await new Promise((resolve) => setTimeout(resolve, 10))
			}
			return predicate()
		}
		const requestTexts = (request: AgentModelRequest | undefined): string[] => {
			const texts: string[] = []
			for (const message of request?.messages ?? []) {
				if (typeof message.content === "string") {
					texts.push(message.content)
					continue
				}
				if (Array.isArray(message.content)) {
					for (const part of message.content) {
						if (
							part &&
							typeof part === "object" &&
							"text" in part &&
							typeof (part as { text: unknown }).text === "string"
						) {
							texts.push((part as { text: string }).text)
						}
					}
				}
			}
			return texts
		}
		// ---- 1: a REAL owned, RUNNING job J and a FOREIGN owner's obligation --
		const started = await f.manager.start(
			{
				command: "sleep 8",
				cwd: workdir,
				waitBudgetMs: 5_000,
				executionDeadlineMs: 30_000,
			},
			{ sessionId: SESSION_ID } as never,
		)
		f.translatorState.recordLaunchedBackgroundJob(started.jobId)
		expect(f.manager.isAuthorizedBoundedObservationTarget(started.jobId, SESSION_ID)).toBe(true)
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: FOREIGN_JOB_ID,
				sessionId: FOREIGN_SESSION_ID,
				taskId: FOREIGN_TASK_ID,
			}).kind,
		).toBe("recorded")
		const foreignObligation = (): string[] =>
			f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)
		expect(foreignObligation()).toEqual([FOREIGN_JOB_ID])
		// A FOREIGN owner's deferred registration is made through the REAL
		// owner-scoped registration authority.
		f.notify.recordDeferredCanonicalObservation("inv-l07r07-foreign-0", {
			jobId: FOREIGN_JOB_ID,
			sessionId: FOREIGN_SESSION_ID,
			taskId: FOREIGN_TASK_ID,
			resolution: "terminal_observed",
			toolName: "command_status",
			committedJobState: "exited",
			resolveNotifyObligation: false,
			drainNonNotifyObservation: true,
		} as never)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		// The PRIMARY owner's own deferred registration. The incumbent
		// owner-change rule releases the FOREIGN registration (its turn is
		// over), so exactly the primary's registration is retained from here on.
		f.notify.recordDeferredCanonicalObservation("inv-l07r07-primary-0", {
			jobId: started.jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			resolution: "terminal_observed",
			toolName: "command_status",
			committedJobState: "running",
			resolveNotifyObligation: false,
			drainNonNotifyObservation: true,
		} as never)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)

		// ---- 2: the bounded no-progress burst exhausts the REAL authority ---
		const unproductiveThreshold = productionPolicy.unproductiveRoundThreshold
		const episodeAllowance = productionPolicy.maxRecoveryInstructions
		const EXHAUSTION_ROUNDS = unproductiveThreshold * (episodeAllowance + 1)
		model.commandStatusBurst = {
			firstDispatchIndex: 0,
			rounds: EXHAUSTION_ROUNDS + 5,
			jobId: started.jobId,
			toolCallIdPrefix: "call-c5c3c1-l07r07",
			input: { jobId: started.jobId, waitMs: 0 },
		}
		const exhaustedRunResult = (await f.host.runTurn({
			sessionId: SESSION_ID,
			prompt: "observe the running job until the recovery authority is exhausted",
		})) as Record<string, unknown> | undefined
		const primaryRuntime = f.runtime()
		expect(model.requests.length).toBe(EXHAUSTION_ROUNDS)
		expect(exhaustedRunResult?.finishReason).toBe("aborted")
		expect(f.seam.agentConfig?.executionStagnationPolicy).toBe(productionPolicy)
		expect(primaryRuntime?.snapshot().status).toBe("aborted")
		expect(primaryRuntime?.snapshot().lastError).toBe(EXECUTION_STAGNATION_TERMINATION_REASON)
		const runIdAtExhaustion = primaryRuntime?.snapshot().runId

		// ---- 3: CONDITION 1 — teardown; exhaustion survives -----------------
		expect(f.host.getActiveRuntimeSnapshot(SESSION_ID)).toBeUndefined()
		expect(f.host.getActiveRuntimeDecisionSnapshot(SESSION_ID)).toBeUndefined()
		const dispatchesAtExhaustion = model.requests.length
		model.commandStatusBurst = undefined
		const autonomousAttempts: Array<Record<string, unknown> | undefined> = []
		for (let attempt = 0; attempt < 4; attempt += 1) {
			autonomousAttempts.push(
				(await f.host.runTurn({
					sessionId: SESSION_ID,
					prompt: "Continue: observe the held jobIds and finish.",
					delivery: "queue",
					runtimeControlKind: "completion_continuation_control",
				})) as Record<string, unknown> | undefined,
			)
		}
		expect(autonomousAttempts.every((attempt) => attempt === undefined)).toBe(true)
		expect(await settleUntil(() => model.requests.length > dispatchesAtExhaustion, 250)).toBe(false)
		expect(model.requests.length).toBe(dispatchesAtExhaustion)
		expect(primaryRuntime?.snapshot().runId).toBe(runIdAtExhaustion)
		expect(primaryRuntime?.snapshot().status).toBe("aborted")
		expect(primaryRuntime?.snapshot().lastError).toBe(EXECUTION_STAGNATION_TERMINATION_REASON)
		const snapshotAfterRefusals = primaryRuntime?.executionStagnationDecisionSnapshot()
		expect(snapshotAfterRefusals?.episodeRecoveryInstructions).toBe(episodeAllowance)
		expect(snapshotAfterRefusals?.runRecoveryInstructions).toBe(episodeAllowance)
		// ---- CONDITION 5 (I): owner-scoped obligations + deferred registrations
		// The primary owner's deferred registrations survive the exhaustion and
		// the teardown, and an UNRELATED owner's discard/settlement attempt
		// touches none of them and settles nothing.
		const deferredAfterExhaustion = f.notify.diagnosticDeferredCanonicalObservationCount()
		expect(deferredAfterExhaustion).toBeGreaterThan(0)
		expect(
			f.notify.discardDeferredCanonicalObservationsForOwner({
				sessionId: FOREIGN_SESSION_ID,
				taskId: FOREIGN_TASK_ID,
			}),
		).toBe(0)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(deferredAfterExhaustion)
		expect(
			f.notify.commitDeferredCanonicalObservations({
				toolCallId: "call-c5c3c1-l07r07-stale-foreign",
				toolName: "command_status",
				isError: false,
				output: { ok: true, jobId: started.jobId, state: "running" },
			}),
		).toBe(0)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(deferredAfterExhaustion)
		expect(f.manager.hasRunningBackgroundJobForOwner(SESSION_ID)).toBe(true)
		expect(foreignObligation()).toEqual([FOREIGN_JOB_ID])
		expect(f.completionCommits()).toBe(0)
		expect(f.completedPhaseWrites()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)
		expect(f.currentPhase()).not.toBe("completed")
		// ---- CONDITION 3: an UNRELATED session on the SAME host --------------
		// The exhaustion authority is retained by the SESSION's own
		// `SessionRuntime`. A second, unrelated session started on the SAME host
		// has no exhausted authority of its own: its autonomous continuation is
		// admitted, and its activity does NOT renew the primary session's
		// exhausted authority.
		const SECONDARY_SESSION_ID = "sess-c5c3c1-l07r07-secondary"
		const secondarySplit = splitCoreSessionConfig({
			sessionId: SECONDARY_SESSION_ID,
			providerId: "mock-provider",
			modelId: "mock-model",
			cwd: workdir,
			workspaceRoot: workdir,
			systemPrompt: "test",
			mode: "act",
			enableTools: true,
			enableSpawnAgent: false,
			enableAgentTeams: false,
			onToolResultCommitted: () => {},
			executionStagnationPolicy: productionPolicy,
		} as never)
		await f.host.startSession({
			source: "vscode",
			interactive: true,
			config: secondarySplit.config,
			...(secondarySplit.localRuntime ? { localRuntime: secondarySplit.localRuntime } : {}),
		} as never)
		expect(f.host.getActiveRuntimeSnapshot(SECONDARY_SESSION_ID)).toBeUndefined()
		const dispatchesBeforeSecondary = model.requests.length
		await f.host.runTurn({
			sessionId: SECONDARY_SESSION_ID,
			prompt: "Continue: unrelated session autonomous continuation.",
			delivery: "queue",
			runtimeControlKind: "completion_continuation_control",
		})
		expect(await settleUntil(() => model.requests.length > dispatchesBeforeSecondary, 1_000)).toBe(
			true,
		)
		expect(model.requests.length).toBe(dispatchesBeforeSecondary + 1)
		expect(requestTexts(model.requests[dispatchesBeforeSecondary]).join("\n")).toContain(
			"unrelated session autonomous continuation",
		)
		// The primary session's exhausted authority is untouched by the
		// unrelated session's admitted autonomous turn.
		expect(primaryRuntime?.snapshot().runId).toBe(runIdAtExhaustion)
		expect(primaryRuntime?.snapshot().status).toBe("aborted")
		expect(primaryRuntime?.snapshot().lastError).toBe(EXECUTION_STAGNATION_TERMINATION_REASON)
		const dispatchesBeforePrimaryRecheck = model.requests.length
		await f.host.runTurn({
			sessionId: SESSION_ID,
			prompt: "Continue: observe the held jobIds and finish.",
			delivery: "queue",
			runtimeControlKind: "completion_continuation_control",
		})
		expect(
			await settleUntil(() => model.requests.length > dispatchesBeforePrimaryRecheck, 300),
		).toBe(false)
		expect(model.requests.length).toBe(dispatchesBeforePrimaryRecheck)
		// ---- CONDITION 2: an AUTHORIZED successor activation supersedes -----
		const dispatchesBeforeActivation = model.requests.length
		const activatedResult = (await f.host.runTurn({
			sessionId: SESSION_ID,
			prompt: "Operator activation: continue the task.",
		})) as Record<string, unknown> | undefined
		expect(model.requests.length).toBe(dispatchesBeforeActivation + 1)
		expect(activatedResult?.finishReason).toBe("completed")
		const primaryRuntimeAfterActivation = f.runtime()
		expect(primaryRuntimeAfterActivation).toBeDefined()
		expect(primaryRuntimeAfterActivation?.snapshot().runId).not.toBe(runIdAtExhaustion)
		expect(primaryRuntimeAfterActivation?.snapshot().status).toBe("completed")
		expect(primaryRuntimeAfterActivation?.snapshot().lastError).toBeUndefined()
		// The successor activation legitimately supersedes the retained
		// exhaustion disposition: the new activation holds a FRESH, unspent
		// recovery authority of its own.
		expect(
			primaryRuntimeAfterActivation?.executionStagnationDecisionSnapshot()
				?.episodeRecoveryInstructions,
		).toBe(0)
		// Owner-scoped obligations/deferred registrations survive the authorized
		// activation unchanged.
		expect(foreignObligation()).toEqual([FOREIGN_JOB_ID])
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(deferredAfterExhaustion)

		// ---- Owner-scoped TERMINAL obligation for the PRIMARY owner ----------
		// The job reaches its terminal state and the primary owner's terminal
		// obligation is established through the REAL production lifecycle
		// writers, so both owners hold a live owner-scoped obligation across the
		// late-stale-event boundary.
		await started.terminalPromise
		const terminalStatus = await f.manager.status({ jobId: started.jobId, waitMs: 0 })
		expect(terminalStatus.ok).toBe(true)
		if (!terminalStatus.ok) throw new Error("fixture requires a readable terminal snapshot")
		expect(terminalStatus.snapshot.state).toBe("exited")
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: started.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(
			recordTerminalReceiptFromLifecycle(f.notify, {
				event: "command_job_terminal_committed",
				jobId: started.jobId,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: terminalStatus.snapshot.state,
				exitCode: terminalStatus.snapshot.exitCode,
			}).kind,
		).toBe("recorded")
		expect(f.ownedOutstanding()).toEqual([started.jobId])
		expect(foreignObligation()).toEqual([FOREIGN_JOB_ID])

		// ---- CONDITION 6: late stale events fabricate nothing ----------------
		f.setAutoCommit(true)
		const settledCountsBeforeStale = f.commitSettledCounts.length
		const publicationsBeforeStale = f.authoritativePublications.length
		primaryCommittedHook({
			toolCallId: "call-c5c3c1-l07r07-stale-old-activation",
			toolName: "command_status",
			isError: false,
			output: { ok: true, jobId: started.jobId, state: "running" },
		})
		primaryCommittedHook({
			toolCallId: "call-c5c3c1-l07r07-stale-old-activation",
			toolName: "command_status",
			isError: true,
			output: { message: "stale failure" },
		})
		expect(f.commitSettledCounts.slice(settledCountsBeforeStale)).toEqual([0, 0])
		expect(f.authoritativePublications).toHaveLength(publicationsBeforeStale)
		expect(f.completionCommits()).toBe(0)
		expect(f.ownedOutstanding()).toEqual([started.jobId])
		await f.events.reevaluateDeferredCompletionBarrier()
		await drainContinuationTrigger()
		expect(f.completionCommits()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)
		expect(f.currentPhase()).not.toBe("completed")
		expect(foreignObligation()).toEqual([FOREIGN_JOB_ID])
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([
			started.jobId,
		])
		// ---- CONDITION 5 (II): owner-scoped discard isolation, BOTH ways -----
		// A FOREIGN owner's new deferred registration releases the primary's
		// record (the incumbent owner-change rule) without touching either
		// owner's terminal obligation.
		f.notify.recordDeferredCanonicalObservation("inv-l07r07-foreign-1", {
			jobId: FOREIGN_JOB_ID,
			sessionId: FOREIGN_SESSION_ID,
			taskId: FOREIGN_TASK_ID,
			resolution: "terminal_observed",
			toolName: "command_status",
			committedJobState: "exited",
			resolveNotifyObligation: false,
			drainNonNotifyObservation: true,
		} as never)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		// The PRIMARY owner's discard cannot touch the FOREIGN owner's record.
		expect(
			f.notify.discardDeferredCanonicalObservationsForOwner({
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}),
		).toBe(0)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		// The FOREIGN owner's discard releases exactly its own record.
		expect(
			f.notify.discardDeferredCanonicalObservationsForOwner({
				sessionId: FOREIGN_SESSION_ID,
				taskId: FOREIGN_TASK_ID,
			}),
		).toBe(1)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		// Neither owner's terminal obligation was settled, consumed or fabricated.
		expect(foreignObligation()).toEqual([FOREIGN_JOB_ID])
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([
			started.jobId,
		])
		expect(f.completionCommits()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)
	})

	/**
	 * ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRECTION01 / L07-R07 CONDITION 4.
	 *
	 * A STALE CONTINUATION associated with an OLDER activation (a continuation
	 * request built at activation A's exhaustion boundary, and a copy of it
	 * queued while the AUTHORIZED successor activation B was in flight) can
	 * neither renew recovery authority nor acquire the successor activation's
	 * authorization:
	 *
	 *   - before B, the stale continuation of A is refused (zero dispatches);
	 *   - B is a legitimate, explicitly authorized successor activation with its
	 *     own FRESH recovery authority, which it spends on its OWN bounded
	 *     no-progress episode and exhausts;
	 *   - the stale A-continuation queued during B is replayed by the host's own
	 *     drain AFTER B released `activeRuntime` and is REFUSED;
	 *   - re-submitting the stale A-continuation after B's exhaustion is
	 *     REFUSED again, with B's exhaustion, B's run identity and B's spent
	 *     recovery accounting conserved.
	 *
	 * Evidence class: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE).
	 */
	it("L07/R07 stale continuation of an older activation: a stale A-continuation cannot renew B's exhausted recovery authority or acquire B's authorization — queued-during-B replay and post-B resubmission are both refused with zero provider dispatches and conserved accounting", async () => {
		const model = new ScriptedModel()
		const { buildSessionConfig } = await import("../cline-session-factory")
		const productionConfig = await buildSessionConfig({
			cwd: join(workdir, "workspace"),
			mode: "act",
		})
		const productionPolicy = productionConfig.executionStagnationPolicy
		expect(productionPolicy).toBeDefined()
		if (!productionPolicy) {
			throw new Error("the production session producer must supply the ACT recovery policy")
		}
		const f = await composeFixture(model, {
			autoCommit: false,
			executionStagnationPolicy: productionPolicy,
			realSessionRuntime: true,
		})
		fixture = f
		const settleUntil = async (predicate: () => boolean, timeoutMs = 5_000): Promise<boolean> => {
			const deadline = Date.now() + timeoutMs
			while (Date.now() < deadline) {
				if (predicate()) return true
				await new Promise((resolve) => setTimeout(resolve, 10))
			}
			return predicate()
		}
		const unproductiveThreshold = productionPolicy.unproductiveRoundThreshold
		const episodeAllowance = productionPolicy.maxRecoveryInstructions
		const EXHAUSTION_ROUNDS = unproductiveThreshold * (episodeAllowance + 1)
		// ---- Activation A: the production recovery authority exhausts ------
		const jobA = await f.manager.start(
			{
				command: "sleep 8",
				cwd: workdir,
				waitBudgetMs: 5_000,
				executionDeadlineMs: 30_000,
			},
			{ sessionId: SESSION_ID } as never,
		)
		f.translatorState.recordLaunchedBackgroundJob(jobA.jobId)
		expect(f.manager.isAuthorizedBoundedObservationTarget(jobA.jobId, SESSION_ID)).toBe(true)
		model.commandStatusBurst = {
			firstDispatchIndex: 0,
			rounds: EXHAUSTION_ROUNDS + 5,
			jobId: jobA.jobId,
			toolCallIdPrefix: "call-c5c3c1-l07r07b-a",
			input: { jobId: jobA.jobId, waitMs: 0 },
		}
		await f.host.runTurn({
			sessionId: SESSION_ID,
			prompt: "observe the running job until activation A is exhausted",
		})
		const runtimeA = f.runtime()
		expect(model.requests.length).toBe(EXHAUSTION_ROUNDS)
		expect(runtimeA?.snapshot().status).toBe("aborted")
		expect(runtimeA?.snapshot().lastError).toBe(EXECUTION_STAGNATION_TERMINATION_REASON)
		const runIdA = runtimeA?.snapshot().runId
		expect(f.host.getActiveRuntimeSnapshot(SESSION_ID)).toBeUndefined()
		model.commandStatusBurst = undefined

		// ---- The STALE continuation built at activation A's exhaustion ------
		const staleContinuationFromA = {
			sessionId: SESSION_ID,
			prompt: "Continue: observe the held jobIds and finish.",
			delivery: "queue" as const,
			runtimeControlKind: "completion_continuation_control" as const,
		}
		const dispatchesAfterA = model.requests.length
		expect(await f.host.runTurn(staleContinuationFromA)).toBeUndefined()
		expect(await settleUntil(() => model.requests.length > dispatchesAfterA, 250)).toBe(false)
		expect(model.requests.length).toBe(dispatchesAfterA)
		expect(runtimeA?.snapshot().runId).toBe(runIdA)
		expect(runtimeA?.snapshot().status).toBe("aborted")

		// ---- Activation B: an AUTHORIZED successor activation ----------------
		// Its own fresh recovery authority is spent on its OWN bounded
		// no-progress episode and exhausted. A copy of the STALE A-continuation
		// is queued while B is in flight (BEFORE B is exhausted).
		const jobB = await f.manager.start(
			{
				command: "sleep 8",
				cwd: workdir,
				waitBudgetMs: 5_000,
				executionDeadlineMs: 30_000,
			},
			{ sessionId: SESSION_ID } as never,
		)
		f.translatorState.recordLaunchedBackgroundJob(jobB.jobId)
		const dispatchesBeforeB = model.requests.length
		model.commandStatusBurst = {
			firstDispatchIndex: dispatchesBeforeB,
			rounds: EXHAUSTION_ROUNDS + 5,
			jobId: jobB.jobId,
			toolCallIdPrefix: "call-c5c3c1-l07r07b-b",
			input: { jobId: jobB.jobId, waitMs: 0 },
		}
		let staleQueuedPromise: Promise<unknown> | undefined
		let lastErrorAtStaleQueueTime: string | undefined
		model.onDispatch = (dispatchIndex) => {
			if (dispatchIndex !== dispatchesBeforeB + 2) return
			lastErrorAtStaleQueueTime = f.runtime()?.snapshot().lastError
			staleQueuedPromise = f.host.runTurn(staleContinuationFromA)
		}
		const activatedB = (await f.host.runTurn({
			sessionId: SESSION_ID,
			prompt: "Operator activation B: continue the task.",
		})) as Record<string, unknown> | undefined
		model.onDispatch = undefined
		expect(lastErrorAtStaleQueueTime).toBeUndefined()
		expect(staleQueuedPromise).toBeDefined()
		if (staleQueuedPromise) await staleQueuedPromise
		const runtimeB = f.runtime()
		expect(model.requests.length).toBe(dispatchesBeforeB + EXHAUSTION_ROUNDS)
		expect(activatedB?.finishReason).toBe("aborted")
		expect(runtimeB?.snapshot().runId).not.toBe(runIdA)
		expect(runtimeB?.snapshot().status).toBe("aborted")
		expect(runtimeB?.snapshot().lastError).toBe(EXECUTION_STAGNATION_TERMINATION_REASON)
		const runIdB = runtimeB?.snapshot().runId
		// ---- B released activeRuntime; the host's own drain replays the
		// STALE A-continuation queued during B — and it is REFUSED.
		expect(f.host.getActiveRuntimeSnapshot(SESSION_ID)).toBeUndefined()
		const dispatchesAtBExhaustion = model.requests.length
		expect(
			await settleUntil(() => model.requests.length > dispatchesAtBExhaustion, 300),
		).toBe(false)
		expect(model.requests.length).toBe(dispatchesAtBExhaustion)
		const snapshotAfterStaleReplay = runtimeB?.executionStagnationDecisionSnapshot()
		expect(snapshotAfterStaleReplay?.episodeRecoveryInstructions).toBe(episodeAllowance)
		expect(snapshotAfterStaleReplay?.runRecoveryInstructions).toBe(episodeAllowance)

		// ---- The stale A-continuation resubmitted AFTER B's exhaustion -------
		// It neither renews B's exhausted recovery authority nor acquires B's
		// authorization: zero dispatches, B's run identity, status, exhaustion
		// reason and spent accounting are all CONSERVED.
		const repeatedStaleAttempts: Array<Record<string, unknown> | undefined> = []
		for (let attempt = 0; attempt < 2; attempt += 1) {
			repeatedStaleAttempts.push(
				(await f.host.runTurn(staleContinuationFromA)) as
					| Record<string, unknown>
					| undefined,
			)
		}
		expect(repeatedStaleAttempts.every((attempt) => attempt === undefined)).toBe(true)
		expect(
			await settleUntil(() => model.requests.length > dispatchesAtBExhaustion, 250),
		).toBe(false)
		expect(model.requests.length).toBe(dispatchesAtBExhaustion)
		expect(runtimeB?.snapshot().runId).toBe(runIdB)
		expect(runtimeB?.snapshot().status).toBe("aborted")
		expect(runtimeB?.snapshot().lastError).toBe(EXECUTION_STAGNATION_TERMINATION_REASON)
		const snapshotAfterStaleResubmission = runtimeB?.executionStagnationDecisionSnapshot()
		expect(snapshotAfterStaleResubmission?.episodeRecoveryInstructions).toBe(episodeAllowance)
		expect(snapshotAfterStaleResubmission?.runRecoveryInstructions).toBe(episodeAllowance)
		expect(snapshotAfterStaleResubmission?.runId).toBe(runIdB)

		// ---- Nothing fabricated, obligations conserved -----------------------
		expect(f.ownedOutstanding()).toEqual([])
		expect(f.completionCommits()).toBe(0)
		expect(f.completedPhaseWrites()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)
		expect(f.currentPhase()).not.toBe("completed")
	})

	/**
	 * ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRECTION01 / L07-R07 BOUNDED
	 * DISCRIMINATOR — THE CAPTURE BOUNDARY.
	 *
	 * QUESTION: can the runtime GENUINELY APPLY a terminal exhaustion decision
	 * while `executionStagnationDecisionSnapshot()` is unavailable,
	 * `capture_failed` or throws — and if so, is the applied exhaustion LOST
	 * solely because observation collection failed?
	 *
	 * WHAT IS EXERCISED. The REAL `AgentRuntime` produced by the production
	 * factory runs the REAL bounded no-progress exhaustion sequence and reaches
	 * the REAL terminal decision. ONLY the diagnostic observation-collection
	 * READ is faulted at its real capture boundary
	 * (`applyDecisionSnapshotReadFault`), in each of the three named classes.
	 * Nothing that decides exhaustion, admission or conservation is replaced.
	 *
	 * THE AUTHORITATIVE TERMINAL OUTCOME (the runtime's own applied terminal
	 * state) is asserted FIRST, so the witness cannot be satisfied by a run
	 * that never exhausted. The conservation expectation is then asserted
	 * ACROSS the teardown: APPLIED exhaustion must not be lost because
	 * observation collection failed.
	 *
	 * Evidence class: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE).
	 */
	const CAPTURE_BOUNDARY_CASES: ReadonlyArray<{
		readonly fault: "unavailable" | "capture_failed" | "throws"
		readonly title: string
	}> = [
		{
			fault: "unavailable",
			title: "L07/R07 capture boundary (unavailable): an APPLIED terminal exhaustion decision stays conserved across runtime teardown even when executionStagnationDecisionSnapshot() is unavailable / capture_failed / throws",
		},
		{
			fault: "capture_failed",
			title: "L07/R07 capture boundary (capture_failed): an APPLIED terminal exhaustion decision stays conserved across runtime teardown even when executionStagnationDecisionSnapshot() is unavailable / capture_failed / throws",
		},
		{
			fault: "throws",
			title: "L07/R07 capture boundary (throws): an APPLIED terminal exhaustion decision stays conserved across runtime teardown even when executionStagnationDecisionSnapshot() is unavailable / capture_failed / throws",
		},
	]
	for (const { fault, title } of CAPTURE_BOUNDARY_CASES) {
		it(title, async () => {
			const model = new ScriptedModel()
			const { buildSessionConfig } = await import("../cline-session-factory")
			const productionConfig = await buildSessionConfig({
				cwd: join(workdir, "workspace"),
				mode: "act",
			})
			const productionPolicy = productionConfig.executionStagnationPolicy
			expect(productionPolicy).toBeDefined()
			if (!productionPolicy) {
				throw new Error("the production session producer must supply the ACT recovery policy")
			}
			const f = await composeFixture(model, {
				autoCommit: false,
				executionStagnationPolicy: productionPolicy,
				realSessionRuntime: true,
				decisionSnapshotReadFault: fault,
			})
			fixture = f
			const settleUntil = async (
				predicate: () => boolean,
				timeoutMs = 5_000,
			): Promise<boolean> => {
				const deadline = Date.now() + timeoutMs
				while (Date.now() < deadline) {
					if (predicate()) return true
					await new Promise((resolve) => setTimeout(resolve, 10))
				}
				return predicate()
			}

			// ---- a REAL owned, RUNNING job + the REAL exhaustion sequence ----
			const started = await f.manager.start(
				{
					command: "sleep 8",
					cwd: workdir,
					waitBudgetMs: 5_000,
					executionDeadlineMs: 30_000,
				},
				{ sessionId: SESSION_ID } as never,
			)
			f.translatorState.recordLaunchedBackgroundJob(started.jobId)
			expect(f.manager.isAuthorizedBoundedObservationTarget(started.jobId, SESSION_ID)).toBe(
				true,
			)
			const unproductiveThreshold = productionPolicy.unproductiveRoundThreshold
			const episodeAllowance = productionPolicy.maxRecoveryInstructions
			const EXHAUSTION_ROUNDS = unproductiveThreshold * (episodeAllowance + 1)
			model.commandStatusBurst = {
				firstDispatchIndex: 0,
				rounds: EXHAUSTION_ROUNDS + 5,
				jobId: started.jobId,
				toolCallIdPrefix: "call-c5c3c1-l07r07cap",
				input: { jobId: started.jobId, waitMs: 0 },
			}
			const exhaustedRunResult = (await f.host.runTurn({
				sessionId: SESSION_ID,
				prompt: "observe the running job until the recovery authority is exhausted",
			})) as Record<string, unknown> | undefined
			const runtime = f.runtime()

			// ---- THE AUTHORITATIVE TERMINAL OUTCOME IS APPLIED ---------------
			expect(model.requests.length).toBe(EXHAUSTION_ROUNDS)
			expect(exhaustedRunResult?.finishReason).toBe("aborted")
			expect(runtime?.snapshot().status).toBe("aborted")
			expect(runtime?.snapshot().lastError).toBe(EXECUTION_STAGNATION_TERMINATION_REASON)
			const runIdAtExhaustion = runtime?.snapshot().runId

			// ---- THE FAULT IS GENUINELY IN EFFECT AT THE CAPTURE BOUNDARY ----
			// The REAL teardown boundary invoked the faulted diagnostic read at
			// least once (the disposition derivation at the runtime release).
			expect(f.decisionSnapshotReadFaultCalls()).toBeGreaterThan(0)
			if (fault === "throws") {
				expect(() => runtime?.executionStagnationDecisionSnapshot()).toThrow()
			} else if (fault === "unavailable") {
				expect(runtime?.executionStagnationDecisionSnapshot()).toBeUndefined()
			} else {
				expect(runtime?.executionStagnationDecisionSnapshot()?.availability).toBe(
					"capture_failed",
				)
			}

			// ---- TEARDOWN + AUTONOMOUS CONTINUATION --------------------------
			expect(f.host.getActiveRuntimeSnapshot(SESSION_ID)).toBeUndefined()
			const dispatchesAtExhaustion = model.requests.length
			model.commandStatusBurst = undefined
			await f.host.runTurn({
				sessionId: SESSION_ID,
				prompt: "Continue: observe the held jobIds and finish.",
				delivery: "queue",
				runtimeControlKind: "completion_continuation_control",
			})
			expect(
				await settleUntil(() => model.requests.length > dispatchesAtExhaustion, 300),
			).toBe(false)
			expect(model.requests.length).toBe(dispatchesAtExhaustion)
			expect(runtime?.snapshot().runId).toBe(runIdAtExhaustion)
			expect(runtime?.snapshot().status).toBe("aborted")
			expect(runtime?.snapshot().lastError).toBe(EXECUTION_STAGNATION_TERMINATION_REASON)
			expect(f.completionCommits()).toBe(0)
			expect(f.authoritativePublications).toHaveLength(0)
		})
	}

	/**
	 * D01 — TERMINAL TAXONOMY (production correspondence closure).
	 *
	 * OBLIGATION: "owned terminal vs running/unknown/unretained, nonzero and
	 * cancelled". Every classification below is read from the REAL authorities
	 * (the CommandJobManager lifecycle, the REAL `command_status` tool, the REAL
	 * BackgroundNotifyCoordinator obligation projection). Nothing is stubbed:
	 *
	 *   - running job        -> state `running` (NOT a terminal fact)
	 *   - cancellation       -> state `cancelled`
	 *   - successful exit    -> state `exited`, exitCode 0
	 *   - nonzero exit       -> state `exited`, exitCode 3
	 *   - unretained job     -> the manager's REAL bounded FIFO evicted the heavy
	 *                           snapshot; the REAL tool returns the compact
	 *                           receipt's canonical classification with
	 *                           `outputRetained: false` / `observation:
	 *                           "evicted_receipt"`
	 *   - unknown identity   -> truthful `unknown_job`, no fact fabricated
	 *
	 * INVARIANTS ASSERTED:
	 *   - every classification is truthful;
	 *   - the exact affected obligation set changes ONLY by the addressed job an
	 *     eligible committed observation settles (the unrelated foreign
	 *     obligation is conserved throughout);
	 *   - an INELIGIBLE observation (running / unknown) cannot fabricate a
	 *     discharge, and the remaining owed obligation holds the completion so
	 *     no authoritative completion is published.
	 *
	 * Evidence class: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE).
	 */
	it("D01 terminal taxonomy: real command-job lifecycle outcomes — successful exit, nonzero exit, cancellation, running job, unknown job identity and unretained terminal job are classified truthfully, and only an eligible owned terminal observation discharges the owed obligation", async () => {
		const model = new ScriptedModel()
		// `maxTerminalJobs: 1` is the manager's OWN injectable retention bound
		// (the real bounded FIFO, `CommandJobManagerOptions.maxTerminalJobs`), so
		// the eviction below is genuine production eviction.
		const f = await composeFixture(model, { autoCommit: false, maxTerminalJobs: 1 })
		fixture = f
		const UNKNOWN_JOB_ID = "cmd_c5c3c1_d01_unknown"

		const startOwned = async (command: string) => {
			const started = await f.manager.start(
				{
					command,
					cwd: workdir,
					waitBudgetMs: 5_000,
					executionDeadlineMs: 30_000,
				},
				{ sessionId: SESSION_ID } as never,
			)
			f.translatorState.recordLaunchedBackgroundJob(started.jobId)
			return started
		}
		// The production launch-time obligation + terminal-fact receipt, exactly
		// the calls the incumbent composed witnesses make.
		const recordOwnedTerminalFact = async (jobId: string) => {
			const status = await f.manager.status({ jobId, waitMs: 0 })
			if (!status.ok) throw new Error(`fixture requires a readable terminal snapshot for ${jobId}`)
			expect(
				f.notify.recordNonNotifyTerminalObservation({ jobId, sessionId: SESSION_ID, taskId: TASK_ID }).kind,
			).toBe("recorded")
			expect(
				recordTerminalReceiptFromLifecycle(f.notify, {
					event: "command_job_terminal_committed",
					jobId,
					ownerSessionId: SESSION_ID,
					ownerTaskId: TASK_ID,
					jobState: status.snapshot.state,
					exitCode: status.snapshot.exitCode,
				}).kind,
			).toBe("recorded")
			return status
		}
		const sorted = (ids: readonly string[]): string[] => [...ids].sort()
		const handoffAt = (index: number): CommitHandoff => {
			const handoff = f.observedHandoffs[index]
			if (!handoff) throw new Error(`the runtime must deliver committed handoff #${index + 1}`)
			return handoff
		}
		const recordsOf = (handoff: CommitHandoff): Array<Record<string, unknown>> =>
			(Array.isArray(handoff.output) ? handoff.output : [handoff.output]) as Array<Record<string, unknown>>
		const commit = (handoff: CommitHandoff): number => f.notify.commitDeferredCanonicalObservations(handoff)

		// An unrelated foreign obligation: conserved throughout.
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: FOREIGN_JOB_ID,
				sessionId: FOREIGN_SESSION_ID,
				taskId: FOREIGN_TASK_ID,
			}).kind,
		).toBe("recorded")

		// ---- 1: RUNNING job — the taxonomy must not invent a terminal fact ---
		const running = await startOwned("sleep 20")
		expect(f.manager.hasRunningBackgroundJobForOwner(SESSION_ID)).toBe(true)
		const runningStatus = await f.manager.status({ jobId: running.jobId, waitMs: 0 })
		expect(runningStatus.ok).toBe(true)
		if (!runningStatus.ok) throw new Error("fixture requires a readable running snapshot")
		expect(runningStatus.snapshot.state).toBe("running")
		// The manager's own observation read reports the same truthful state.
		expect(f.manager.observeTerminalJob(running.jobId)?.state).toBe("running")
		expect(f.manager.observeTerminalJob(running.jobId)?.ownerSessionId).toBe(SESSION_ID)
		// The REAL command_status tool reports the same truthful classification.
		f.armCommandStatus(running.jobId, "call-c5c3c1-d01-running", 0, {
			jobId: running.jobId,
			waitMs: 0,
		})
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe the running job" })
		expect(f.observedHandoffs).toHaveLength(1)
		const runningRecord = recordsOf(handoffAt(0))[0]
		expect(runningRecord?.ok).toBe(true)
		expect(runningRecord?.jobId).toBe(running.jobId)
		expect(runningRecord?.state).toBe("running")
		// A RUNNING observation is NOT a terminal fact: nothing is owed, nothing
		// is discharged, no completion can be fabricated.
		expect(f.ownedOutstanding()).toEqual([])
		expect(f.completionCommits()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)

		// ---- 2: CANCELLATION — a truthful terminal classification ------------
		const cancelled = await f.manager.cancel({ jobId: running.jobId })
		expect(cancelled.ok).toBe(true)
		if (!cancelled.ok) throw new Error("the owned running job must be cancellable")
		expect(cancelled.state).toBe("cancelled")
		await running.terminalPromise
		const cancelledStatus = await recordOwnedTerminalFact(running.jobId)
		expect(cancelledStatus.snapshot.state).toBe("cancelled")
		expect(f.manager.hasRunningBackgroundJobForOwner(SESSION_ID)).toBe(false)
		expect(sorted(f.ownedOutstanding())).toEqual(sorted([running.jobId]))

		// ---- 3: SUCCESSFUL EXIT — an eligible owned terminal observation -----
		const success = await startOwned("printf 'c5c3c1-d01-success\\n'")
		await success.terminalPromise
		const successStatus = await recordOwnedTerminalFact(success.jobId)
		expect(successStatus.snapshot.state).toBe("exited")
		expect(successStatus.snapshot.exitCode).toBe(0)
		// The exact affected set is the two addressed owned obligations.
		expect(sorted(f.ownedOutstanding())).toEqual(sorted([running.jobId, success.jobId]))
		f.armCommandStatus(success.jobId, "call-c5c3c1-d01-success", 2)
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe the successful job" })
		expect(f.observedHandoffs).toHaveLength(2)
		const successHandoff = handoffAt(1)
		const successRecord = recordsOf(successHandoff)[0]
		expect(successRecord?.ok).toBe(true)
		expect(successRecord?.jobId).toBe(success.jobId)
		expect(successRecord?.state).toBe("exited")
		expect(successRecord?.exitCode).toBe(0)
		// The REAL committed handoff settles ONLY the addressed job.
		expect(commit(successHandoff)).toBe(1)
		expect(sorted(f.ownedOutstanding())).toEqual(sorted([running.jobId]))

		// ---- 4: NONZERO EXIT — the same truthful taxonomy ---------------------
		const nonzero = await startOwned("exit 3")
		await nonzero.terminalPromise
		const nonzeroStatus = await recordOwnedTerminalFact(nonzero.jobId)
		expect(nonzeroStatus.snapshot.state).toBe("exited")
		expect(nonzeroStatus.snapshot.exitCode).toBe(3)
		expect(sorted(f.ownedOutstanding())).toEqual(sorted([running.jobId, nonzero.jobId]))
		f.armCommandStatus(nonzero.jobId, "call-c5c3c1-d01-nonzero", 4)
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe the nonzero-exit job" })
		expect(f.observedHandoffs).toHaveLength(3)
		const nonzeroHandoff = handoffAt(2)
		const nonzeroRecord = recordsOf(nonzeroHandoff)[0]
		expect(nonzeroRecord?.ok).toBe(true)
		expect(nonzeroRecord?.jobId).toBe(nonzero.jobId)
		expect(nonzeroRecord?.state).toBe("exited")
		expect(nonzeroRecord?.exitCode).toBe(3)
		expect(commit(nonzeroHandoff)).toBe(1)
		expect(sorted(f.ownedOutstanding())).toEqual(sorted([running.jobId]))

		// ---- 5: UNRETAINED TERMINAL job (real bounded FIFO eviction) ---------
		const unretained = await startOwned("printf 'c5c3c1-d01-unretained\\n'")
		await unretained.terminalPromise
		const unretainedStatus = await recordOwnedTerminalFact(unretained.jobId)
		expect(unretainedStatus.snapshot.state).toBe("exited")
		expect(unretainedStatus.snapshot.exitCode).toBe(0)
		expect(sorted(f.ownedOutstanding())).toEqual(sorted([running.jobId, unretained.jobId]))
		// One more terminal job evicts the oldest heavy snapshot at the real
		// retention bound (`maxTerminalJobs: 1`).
		const evictor = await startOwned("printf 'c5c3c1-d01-evictor\\n'")
		await evictor.terminalPromise
		const evicted = await f.manager.status({ jobId: unretained.jobId, waitMs: 0 })
		expect(evicted.ok).toBe(false)
		if (evicted.ok) throw new Error("the retention bound must have evicted the heavy snapshot")
		expect(evicted.code).toBe("unknown_job")
		expect(f.manager.observeTerminalJob(unretained.jobId)).toBeNull()
		// The REAL tool falls back to the compact receipt and classifies the
		// evicted terminal job TRUTHFULLY (and says the output is not retained).
		f.armCommandStatus(unretained.jobId, "call-c5c3c1-d01-unretained", 6)
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe the unretained job" })
		expect(f.observedHandoffs).toHaveLength(4)
		const unretainedRecord = recordsOf(handoffAt(3))[0]
		expect(unretainedRecord?.ok).toBe(true)
		expect(unretainedRecord?.jobId).toBe(unretained.jobId)
		expect(unretainedRecord?.state).toBe("exited")
		expect(unretainedRecord?.exitCode).toBe(0)
		expect(unretainedRecord?.outputRetained).toBe(false)
		expect(unretainedRecord?.observation).toBe("evicted_receipt")
		// The canonical receipt observation drained exactly the addressed job.
		expect(sorted(f.ownedOutstanding())).toEqual(sorted([running.jobId]))

		// ---- 6: UNKNOWN job identity — truthful refusal, no fabricated fact ---
		const unknownStatus = await f.manager.status({ jobId: UNKNOWN_JOB_ID, waitMs: 0 })
		expect(unknownStatus.ok).toBe(false)
		if (unknownStatus.ok) throw new Error("an unknown job identity must not produce a snapshot")
		expect(unknownStatus.code).toBe("unknown_job")
		const unknownCancel = await f.manager.cancel({ jobId: UNKNOWN_JOB_ID })
		expect(unknownCancel).toEqual({ ok: false, code: "unknown_job" })
		expect(f.manager.observeTerminalJob(UNKNOWN_JOB_ID)).toBeNull()
		f.armCommandStatus(UNKNOWN_JOB_ID, "call-c5c3c1-d01-unknown", 8)
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe an unknown job identity" })
		expect(f.observedHandoffs).toHaveLength(5)
		const unknownHandoff = handoffAt(4)
		const unknownRecord = recordsOf(unknownHandoff)[0]
		expect(unknownRecord?.ok).toBe(false)
		expect(unknownRecord?.error).toBe(`unknown_job: ${UNKNOWN_JOB_ID}`)
		expect(unknownRecord?.state).toBeUndefined()
		// An unknown-identity payload cannot discharge anything.
		expect(commit(unknownHandoff)).toBe(0)
		expect(sorted(f.ownedOutstanding())).toEqual(sorted([running.jobId]))

		// ---- 7: NOTHING fabricated — the owed obligation still holds ----------
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])
		await f.emitSubmitAndExit()
		expect(f.completionCommits()).toBe(0)
		expect(f.completedPhaseWrites()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)
		expect(sorted(f.ownedOutstanding())).toEqual(sorted([running.jobId]))
	})

	/**
	 * D03 — NEGATIVE AUTHENTICATION (production correspondence closure).
	 *
	 * OBLIGATION: "dropped callback (admitted ablation) + C08-C12 negative cases
	 * + missing fact/wrong invocation/aborted". The C08-C12 negative cases are
	 * the incumbent NEGATIVE witness; this witness adds the four remaining
	 * discriminators, each driven through the REAL production authorities:
	 *
	 *   1. MISSING TERMINAL FACT — the committed payload carries no terminal
	 *      fact for the registered observation (`state` absent).
	 *   2. WRONG INVOCATION IDENTITY — the authentic payload is offered under an
	 *      invocation identity that was never registered; the authentic
	 *      registration is conserved (the attempt consumes nothing).
	 *   3. ABORTED HANDOFF — the run boundary INVALIDATES the deferred
	 *      observation before commit (the production host discard path,
	 *      `discardDeferredCanonicalObservations`); the late authentic handoff
	 *      then settles nothing.
	 *   4. DROPPED COMMITTED-RESULT CALLBACK ABLATION — the callback is withheld
	 *      (auto-commit OFF): the observation is REGISTERED but J stays owed and
	 *      nothing is published. Delivering the SAME authentic handoff through
	 *      the EXACT production `onToolResultCommitted` closure then settles J
	 *      exactly once (the preserved positive control), and a duplicate
	 *      settles nothing.
	 *
	 * Every negative case asserts J remains owed, the deferred registration is
	 * accounted for truthfully, and NO authoritative completion is published.
	 *
	 * Evidence class: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE).
	 */
	it("D03 negative authentication: a missing terminal fact, a wrong invocation identity, an aborted handoff and a dropped committed-result callback cannot discharge J or publish an authoritative completion, while the valid authenticated commitment remains a positive control settling J exactly once", async () => {
		const model = new ScriptedModel()
		const f = await composeFixture(model, { autoCommit: false })
		fixture = f

		// Real owned terminal job J + retained obligation; unrelated foreign K.
		const started = await f.manager.start(
			{
				command: "printf 'c5c3c1-d03-negative\\\\n'",
				cwd: workdir,
				waitBudgetMs: 5_000,
				executionDeadlineMs: 10_000,
			},
			{ sessionId: SESSION_ID } as never,
		)
		f.translatorState.recordLaunchedBackgroundJob(started.jobId)
		await started.terminalPromise
		const status = await f.manager.status({ jobId: started.jobId, waitMs: 0 })
		if (!status.ok) throw new Error("fixture requires a readable terminal snapshot")
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: started.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(
			recordTerminalReceiptFromLifecycle(f.notify, {
				event: "command_job_terminal_committed",
				jobId: started.jobId,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: status.snapshot.state,
				exitCode: status.snapshot.exitCode,
			}).kind,
		).toBe("recorded")
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: FOREIGN_JOB_ID,
				sessionId: FOREIGN_SESSION_ID,
				taskId: FOREIGN_TASK_ID,
			}).kind,
		).toBe("recorded")
		const J = started.jobId
		expect(f.ownedOutstanding()).toEqual([J])

		const handoffAt = (index: number): CommitHandoff => {
			const handoff = f.observedHandoffs[index]
			if (!handoff) throw new Error(`the runtime must deliver committed handoff #${index + 1}`)
			return handoff
		}
		const recordsOf = (handoff: CommitHandoff): Array<Record<string, unknown>> =>
			(Array.isArray(handoff.output) ? handoff.output : [handoff.output]) as Array<Record<string, unknown>>
		const commit = (handoff: CommitHandoff): number => f.notify.commitDeferredCanonicalObservations(handoff)
		const assertJStillOwedAndNothingPublished = (): void => {
			expect(f.ownedOutstanding()).toEqual([J])
			expect(f.completionCommits()).toBe(0)
			expect(f.completedPhaseWrites()).toBe(0)
			expect(f.authoritativePublications).toHaveLength(0)
		}

		// ---- 1: MISSING TERMINAL FACT ----------------------------------------
		f.armCommandStatus(J, "call-c5c3c1-d03-missing-fact", 0)
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe J (missing-fact case)" })
		expect(f.observedHandoffs).toHaveLength(1)
		const hMissing = handoffAt(0)
		expect(hMissing.toolName).toBe("command_status")
		expect(hMissing.isError).toBe(false)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		const missingFactPayload = recordsOf(hMissing).map((record) => {
			const copy: Record<string, unknown> = { ...record }
			delete copy.state
			return copy
		})
		expect(missingFactPayload[0]?.ok).toBe(true)
		expect(missingFactPayload[0]?.jobId).toBe(J)
		expect(missingFactPayload[0]?.state).toBeUndefined()
		expect(commit({ ...hMissing, output: missingFactPayload })).toBe(0)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		assertJStillOwedAndNothingPublished()

		// ---- 2: WRONG INVOCATION IDENTITY -------------------------------------
		f.armCommandStatus(J, "call-c5c3c1-d03-wrong-invocation", 2)
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe J (wrong-invocation case)" })
		expect(f.observedHandoffs).toHaveLength(2)
		const hWrongInvocation = handoffAt(1)
		expect(hWrongInvocation.toolCallId).toBe("call-c5c3c1-d03-wrong-invocation")
		expect(hWrongInvocation.toolName).toBe("command_status")
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		// The authentic payload offered under a NEVER-REGISTERED invocation.
		expect(commit({ ...hWrongInvocation, toolCallId: "call-c5c3c1-d03-never-registered" })).toBe(0)
		// The authentic registration is conserved — the attempt consumed nothing.
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		assertJStillOwedAndNothingPublished()

		// ---- 3: ABORTED HANDOFF ------------------------------------------------
		f.armCommandStatus(J, "call-c5c3c1-d03-aborted", 4)
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe J (aborted case)" })
		expect(f.observedHandoffs).toHaveLength(3)
		const hAborted = handoffAt(2)
		expect(hAborted.toolCallId).toBe("call-c5c3c1-d03-aborted")
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(2)
		// The run boundary invalidates the observation BEFORE commit: the
		// production host discard path drops it without any settlement.
		expect(f.notify.discardDeferredCanonicalObservations("call-c5c3c1-d03-aborted")).toBe(1)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		// The late AUTHENTIC handoff now settles nothing.
		expect(commit(hAborted)).toBe(0)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		assertJStillOwedAndNothingPublished()
		// The conserved wrong-invocation registration is released through the
		// same production discard authority, so the positive control starts clean.
		expect(f.notify.discardDeferredCanonicalObservations("call-c5c3c1-d03-wrong-invocation")).toBe(1)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)

		// ---- 4: DROPPED COMMITTED-RESULT CALLBACK ABLATION -------------------
		f.armCommandStatus(J, "call-c5c3c1-d03-valid", 6)
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe J (callback ablation)" })
		expect(f.observedHandoffs).toHaveLength(4)
		const hValid = handoffAt(3)
		expect(hValid.toolCallId).toBe("call-c5c3c1-d03-valid")
		expect(hValid.toolName).toBe("command_status")
		expect(hValid.isError).toBe(false)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		// The callback was WITHHELD: registered, J still owed, nothing published.
		assertJStillOwedAndNothingPublished()

		// ---- POSITIVE CONTROL: the valid authenticated commitment -------------
		// Delivered through the EXACT production onToolResultCommitted closure.
		f.setAutoCommit(true)
		f.deliverCommittedHandoffThroughProductionHook(hValid)
		expect(f.commitSettledCounts).toEqual([1])
		expect(f.ownedOutstanding()).toEqual([])
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		// Exactly-once: a duplicate delivery settles nothing.
		f.deliverCommittedHandoffThroughProductionHook(hValid)
		expect(f.commitSettledCounts).toEqual([1, 0])
		expect(f.ownedOutstanding()).toEqual([])
		// The unrelated foreign obligation is conserved.
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])
		// One authoritative completion; repeated barrier re-evaluation does not
		// publish a second one.
		await f.emitSubmitAndExit()
		expect(f.completionCommits()).toBe(1)
		expect(f.authoritativePublications).toHaveLength(1)
		expect(f.currentPhase()).toBe("completed")
		await f.events.reevaluateDeferredCompletionBarrier()
		await drainContinuationTrigger()
		expect(f.completionCommits()).toBe(1)
		expect(f.authoritativePublications).toHaveLength(1)
	})

	/**
	 * Q08 — PRODUCTION PREDICATES (production correspondence closure).
	 *
	 * OBLIGATION: "truthful terminal success/nonzero/cancel/running/unknown/
	 * unretained; notify, outstanding, unknown, containment predicates".
	 *
	 * Every predicate exercised here is the REAL production predicate of the
	 * composed authorities — the `BackgroundNotifyCoordinator`'s own notify /
	 * wake / outstanding-obligation / containment predicates and the
	 * `CommandJobManager`'s own unknown-job predicate. No fixture stub is
	 * asserted and no legacy consume policy is substituted for the
	 * production-selected Elm authority: the witness never invokes the consume
	 * decision at all, so nothing here depends on a policy stand-in.
	 *
	 * Evidence class: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE).
	 */
	it("Q08 production predicates: the real notify, wake-dispatch, outstanding-obligation, unknown-job and containment predicates of the composed authorities classify the terminal taxonomy truthfully and conserve every obligation", async () => {
		const model = new ScriptedModel()
		const f = await composeFixture(model, { autoCommit: false })
		fixture = f
		const UNKNOWN_JOB_ID = "cmd_c5c3c1_q08_unknown"
		const NOTIFY_JOB_ID = "cmd_c5c3c1_q08_notify"
		const CONTAINMENT_JOB_ID = "cmd_c5c3c1_q08_containment"
		const CONTAINMENT_PGID = 4711

		// ---- NOTIFY predicate: a registered marker is an active notify -------
		expect(
			f.notify.registerMarker({ jobId: NOTIFY_JOB_ID, sessionId: SESSION_ID, taskId: TASK_ID }).kind,
		).toBe("registered")
		expect(f.notify.hasActiveNotify(NOTIFY_JOB_ID)).toBe(true)
		expect(f.notify.activeNotifyCountForOwner(SESSION_ID, TASK_ID)).toBe(1)
		// ... and a job with no marker is NOT notify-owned.
		expect(f.notify.hasActiveNotify(UNKNOWN_JOB_ID)).toBe(false)
		expect(f.notify.activeNotifyCountForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toBe(0)

		// ---- OUTSTANDING-OBLIGATION predicate: exact owner-scoped set --------
		const started = await f.manager.start(
			{
				command: "printf 'c5c3c1-q08\\n'",
				cwd: workdir,
				waitBudgetMs: 5_000,
				executionDeadlineMs: 10_000,
			},
			{ sessionId: SESSION_ID } as never,
		)
		f.translatorState.recordLaunchedBackgroundJob(started.jobId)
		await started.terminalPromise
		const status = await f.manager.status({ jobId: started.jobId, waitMs: 0 })
		if (!status.ok) throw new Error("fixture requires a readable terminal snapshot")
		expect(status.snapshot.state).toBe("exited")
		expect(status.snapshot.exitCode).toBe(0)
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: started.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(
			recordTerminalReceiptFromLifecycle(f.notify, {
				event: "command_job_terminal_committed",
				jobId: started.jobId,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: status.snapshot.state,
				exitCode: status.snapshot.exitCode,
			}).kind,
		).toBe("recorded")
		// Exact affected set: the live notify marker AND the terminal observation.
		expect([...f.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)].sort()).toEqual(
			[started.jobId, NOTIFY_JOB_ID].sort(),
		)
		expect(f.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(2)
		// A DIFFERENT owner sees NOTHING of this owner's obligations.
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([])
		expect(f.notify.unconsumedTerminalCountForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toBe(0)

		// ---- WAKE predicates: truthful for a job that was never dispatched ---
		expect(f.notify.wasWakeDispatchRequested(NOTIFY_JOB_ID)).toBe(false)
		expect(f.notify.wasWakeDelivered(NOTIFY_JOB_ID)).toBe(false)
		expect(f.notify.wasWakeDispatchFailed(NOTIFY_JOB_ID)).toBe(false)
		expect(f.notify.isWakeAuthoritySettled(NOTIFY_JOB_ID)).toBe(false)
		// The host-driven mutators refuse to promote a job that was never
		// dispatch-requested (no fabricated wake authority).
		expect(f.notify.markWakeDelivered(NOTIFY_JOB_ID)).toBe(false)
		expect(f.notify.markWakeDispatchFailed(NOTIFY_JOB_ID)).toBe(false)
		expect(f.notify.wasWakeDelivered(NOTIFY_JOB_ID)).toBe(false)
		expect(f.notify.wasWakeDispatchFailed(NOTIFY_JOB_ID)).toBe(false)
		expect(f.notify.isWakeAuthoritySettled(NOTIFY_JOB_ID)).toBe(false)
		// An UNKNOWN identity has no wake authority of any kind.
		expect(f.notify.wasWakeDispatchRequested(UNKNOWN_JOB_ID)).toBe(false)
		expect(f.notify.wasWakeDelivered(UNKNOWN_JOB_ID)).toBe(false)
		expect(f.notify.wasWakeDispatchFailed(UNKNOWN_JOB_ID)).toBe(false)
		expect(f.notify.isWakeAuthoritySettled(UNKNOWN_JOB_ID)).toBe(false)
		expect(f.notify.markWakeDelivered(UNKNOWN_JOB_ID)).toBe(false)
		expect(f.notify.markWakeDispatchFailed(UNKNOWN_JOB_ID)).toBe(false)

		// ---- UNKNOWN-JOB predicate: truthful `unknown_job` -------------------
		const unknownStatus = await f.manager.status({ jobId: UNKNOWN_JOB_ID, waitMs: 0 })
		expect(unknownStatus.ok).toBe(false)
		if (unknownStatus.ok) throw new Error("an unknown job identity must not produce a snapshot")
		expect(unknownStatus.code).toBe("unknown_job")
		expect(f.manager.observeTerminalJob(UNKNOWN_JOB_ID)).toBeNull()
		const unknownCancel = await f.manager.cancel({ jobId: UNKNOWN_JOB_ID })
		expect(unknownCancel).toEqual({ ok: false, code: "unknown_job" })
		expect(f.manager.hasRunningBackgroundJobForOwner(SESSION_ID)).toBe(false)

		// ---- CONTAINMENT predicate: the requirement is job-specific ----------
		// The containment job FIRST carries a live observation obligation, so the
		// containment guard can be observed holding it.
		expect(
			f.notify.registerMarker({
				jobId: CONTAINMENT_JOB_ID,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("registered")
		// The containment failure is recorded at the real terminalization seam.
		expect(
			recordTerminalReceiptFromLifecycle(f.notify, {
				event: "command_job_containment_failed",
				jobId: CONTAINMENT_JOB_ID,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: "containment_failed",
				exitCode: null,
				containmentFailed: "substrate_alive",
				pgid: CONTAINMENT_PGID,
			}).kind,
		).toBe("ignored")
		const disposition = f.notify.terminalDispositionFor(CONTAINMENT_JOB_ID)
		expect(disposition?.kind).toBe("containment_failed")
		if (disposition?.kind !== "containment_failed") {
			throw new Error("the containment disposition must be retained job-specifically")
		}
		expect(disposition.sessionId).toBe(SESSION_ID)
		expect(disposition.taskId).toBe(TASK_ID)
		expect(disposition.pgid).toBe(CONTAINMENT_PGID)
		expect(disposition.containmentFailed).toBe("substrate_alive")
		// THE CONTAINMENT GUARD: the unproven postcondition keeps the observation
		// obligation OUTSTANDING — nothing was fabricated and nothing was released.
		expect(f.notify.hasActiveNotify(CONTAINMENT_JOB_ID)).toBe(true)
		expect([...f.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)].sort()).toEqual(
			[started.jobId, NOTIFY_JOB_ID, CONTAINMENT_JOB_ID].sort(),
		)
		expect(f.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(3)
		// The predicate refuses foreign, insufficient and stale evidence.
		expect(
			f.notify.resolveContainmentRequirement({
				jobId: CONTAINMENT_JOB_ID,
				sessionId: FOREIGN_SESSION_ID,
				taskId: FOREIGN_TASK_ID,
				pgid: CONTAINMENT_PGID,
			}).kind,
		).toBe("owner_mismatch")
		expect(
			f.notify.resolveContainmentRequirement({
				jobId: CONTAINMENT_JOB_ID,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("insufficient_evidence")
		expect(
			f.notify.resolveContainmentRequirement({
				jobId: CONTAINMENT_JOB_ID,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
				pgid: CONTAINMENT_PGID + 1,
			}).kind,
		).toBe("stale_evidence")
		// The requirement is job-specific: an ordinary terminal job has none.
		expect(
			f.notify.resolveContainmentRequirement({
				jobId: started.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("no_matching_requirement")
		// Every refusal above was NON-MUTATING: the requirement is still retained.
		expect(f.notify.terminalDispositionFor(CONTAINMENT_JOB_ID)?.kind).toBe("containment_failed")
		// The exact authoritative evidence retires it, exactly once.
		expect(
			f.notify.resolveContainmentRequirement({
				jobId: CONTAINMENT_JOB_ID,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
				pgid: CONTAINMENT_PGID,
			}).kind,
		).toBe("resolved")
		expect(f.notify.terminalDispositionFor(CONTAINMENT_JOB_ID)).toBeUndefined()
		expect(
			f.notify.resolveContainmentRequirement({
				jobId: CONTAINMENT_JOB_ID,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
				pgid: CONTAINMENT_PGID,
			}).kind,
		).toBe("no_matching_requirement")
		// Retiring the containment requirement does NOT consume the observation
		// obligation (containment recovery is not an observation).
		expect(f.notify.hasActiveNotify(CONTAINMENT_JOB_ID)).toBe(true)

		// ---- NOTHING fabricated: no completion, obligations conserved --------
		await f.emitSubmitAndExit()
		expect(f.completionCommits()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)
		expect([...f.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)].sort()).toEqual(
			[started.jobId, NOTIFY_JOB_ID, CONTAINMENT_JOB_ID].sort(),
		)
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([])
	})

	/**
	 * D05/D06/Q07 shared helper — establish ONE REAL owned terminal job whose
	 * terminal observation is the incumbent non-notify obligation shape: the
	 * REAL `CommandJobManager` subprocess reaches terminal state, the REAL
	 * `AgentToolContext` ownership stamp is present, and the obligation is
	 * recorded through the REAL coordinator lifecycle seam.
	 */
	async function establishOwnedTerminalJob(f: ComposedFixture, label: string): Promise<string> {
		const started = await f.manager.start(
			{
				command: `printf 'c5c3c1-${label}\\n'`,
				cwd: workdir,
				waitBudgetMs: 5_000,
				executionDeadlineMs: 10_000,
			},
			{ sessionId: SESSION_ID } as never,
		)
		f.translatorState.recordLaunchedBackgroundJob(started.jobId)
		await started.terminalPromise
		const status = await f.manager.status({ jobId: started.jobId, waitMs: 0 })
		if (!status.ok) throw new Error("fixture requires a readable terminal snapshot")
		expect(status.snapshot.state).toBe("exited")
		expect(status.snapshot.exitCode).toBe(0)
		expect(f.manager.observeTerminalJob(started.jobId)?.ownerSessionId).toBe(SESSION_ID)
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: started.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(
			recordTerminalReceiptFromLifecycle(f.notify, {
				event: "command_job_terminal_committed",
				jobId: started.jobId,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: status.snapshot.state,
				exitCode: status.snapshot.exitCode,
			}).kind,
		).toBe("recorded")
		return started.jobId
	}

	/** The unrelated FOREIGN obligation F of the D05/D06/Q07 witnesses. */
	function establishForeignObligation(f: ComposedFixture): void {
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: FOREIGN_JOB_ID,
				sessionId: FOREIGN_SESSION_ID,
				taskId: FOREIGN_TASK_ID,
			}).kind,
		).toBe("recorded")
	}

	/**
	 * D05 — DUPLICATE REGISTRATION AND MIXED JOBS (production correspondence
	 * closure).
	 *
	 * OBLIGATION: "capacity, duplicates, mixed jobs, eviction/re-observation".
	 *
	 * Two REAL owned terminal jobs J and K plus an unrelated FOREIGN obligation
	 * F. Duplicate deferred registration is exercised under the SAME invocation
	 * identity through the REAL registration authority: the REAL
	 * `command_status` tool executed by the REAL `AgentRuntime` records each
	 * observation with the REAL
	 * `BackgroundNotifyCoordinator.recordDeferredCanonicalObservation` under the
	 * runtime's own invocation identity, and a model re-supplying the SAME
	 * `toolCallId` is the established duplicate-identity shape. The witness
	 * asserts the ACTUAL accumulation behaviour, the exact invocation
	 * cardinality, that nothing is evicted, that nothing is discharged before an
	 * admissible committed handoff, and that committing an authenticated
	 * observation for J leaves K and F owed.
	 *
	 * Evidence class: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE).
	 */
	it("D05 duplicate registration and mixed jobs: two real owned terminal jobs J and K plus a foreign obligation F — duplicate deferred registration under the SAME invocation identity accumulates through the real registration authority, the invocation cardinality and bounded retention are exact, no obligation is discharged before an admissible commitment, and committing an authenticated observation for J leaves K and F owed", async () => {
		const model = new ScriptedModel()
		const f = await composeFixture(model, { autoCommit: false })
		fixture = f

		// ---- two REAL owned terminal jobs J and K ---------------------------
		const J = await establishOwnedTerminalJob(f, "d05-j")
		const K = await establishOwnedTerminalJob(f, "d05-k")
		expect(J).not.toBe(K)
		// ---- plus the unrelated FOREIGN obligation F ------------------------
		establishForeignObligation(f)

		// Exact affected obligation sets before any registration.
		expect([...f.ownedOutstanding()].sort()).toEqual([J, K].sort())
		expect(f.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(2)
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)

		const handoffAt = (index: number): CommitHandoff => {
			const handoff = f.observedHandoffs[index]
			if (!handoff) throw new Error(`the runtime must deliver committed handoff #${index + 1}`)
			return handoff
		}

		// ---- DUPLICATE deferred registration under the SAME invocation
		// identity, through the REAL tool + REAL registration authority ------
		const DUPLICATE_INVOCATION = "call-c5c3c1-d05-duplicate"
		f.armCommandStatus(J, DUPLICATE_INVOCATION, 0)
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe J (first registration)" })
		expect(f.observedHandoffs).toHaveLength(1)
		const firstRegistration = handoffAt(0)
		expect(firstRegistration.toolCallId).toBe(DUPLICATE_INVOCATION)
		expect(firstRegistration.toolName).toBe("command_status")
		expect(firstRegistration.isError).toBe(false)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)

		// The model re-supplies the SAME `toolCallId`: the REAL runtime executes
		// the REAL tool under that SAME invocation identity a second time.
		f.armCommandStatus(J, DUPLICATE_INVOCATION, 2)
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe J (duplicate registration)" })
		expect(f.observedHandoffs).toHaveLength(2)
		const duplicateRegistration = handoffAt(1)
		expect(duplicateRegistration.toolCallId).toBe(DUPLICATE_INVOCATION)
		expect(duplicateRegistration.toolName).toBe("command_status")
		expect(duplicateRegistration.isError).toBe(false)
		// ACTUAL ACCUMULATION BEHAVIOUR: the duplicate is APPENDED under the SAME
		// invocation identity — no deduplication by jobId and no second
		// invocation key.
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(2)

		// ---- MIXED JOBS: K registers under its OWN invocation identity ------
		const K_INVOCATION = "call-c5c3c1-d05-k"
		f.armCommandStatus(K, K_INVOCATION, 4)
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe K (mixed jobs)" })
		expect(f.observedHandoffs).toHaveLength(3)
		const kRegistration = handoffAt(2)
		expect(kRegistration.toolCallId).toBe(K_INVOCATION)
		expect(kRegistration.toolName).toBe("command_status")
		expect(kRegistration.isError).toBe(false)
		// EXACT INVOCATION CARDINALITY: TWO pending invocation identities holding
		// THREE accumulated observations (2 for the duplicate identity + 1).
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(3)

		// ---- no discharge before admissible commitment, no eviction ---------
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBeLessThan(
			MAX_DEFERRED_CANONICAL_INVOCATIONS,
		)
		expect([...f.ownedOutstanding()].sort()).toEqual([J, K].sort())
		expect(f.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(2)
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])
		expect(f.completionCommits()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)
		// An observation offered under an identity that NEVER registered is NOT
		// an admissible commitment: it discharges nothing and consumes nothing.
		expect(
			f.notify.commitDeferredCanonicalObservations({
				...firstRegistration,
				toolCallId: "call-c5c3c1-d05-never-registered",
			}),
		).toBe(0)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(3)
		expect([...f.ownedOutstanding()].sort()).toEqual([J, K].sort())

		// ---- COMMIT an authenticated observation for J ----------------------
		f.setAutoCommit(true)
		f.deliverCommittedHandoffThroughProductionHook(firstRegistration)
		// The ONE invocation identity carried TWO accumulated observations: the
		// single authenticated commitment settles BOTH accumulated records (the
		// authority reports 2 authenticated settlements) while the obligation J
		// itself is discharged exactly once. This is the ACTUAL behaviour.
		expect(f.commitSettledCounts).toEqual([2])
		expect(f.ownedOutstanding()).toEqual([K])
		// K's OTHER invocation identity was NOT evicted by J's commitment.
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		// A duplicate re-delivery of the same invocation settles nothing.
		f.deliverCommittedHandoffThroughProductionHook(duplicateRegistration)
		expect(f.commitSettledCounts).toEqual([2, 0])
		expect(f.ownedOutstanding()).toEqual([K])
		// K and F REMAIN OWED.
		expect(f.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(1)
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])
		// Completion is HELD while K remains owed; nothing is published.
		await f.emitSubmitAndExit()
		expect(f.completionCommits()).toBe(0)
		expect(f.completedPhaseWrites()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)
		expect(f.currentPhase()).not.toBe("completed")
		expect(f.ownedOutstanding()).toEqual([K])
	})

	/**
	 * D06 — PARALLEL/BATCH ORDERING (production correspondence closure).
	 *
	 * OBLIGATION: "sequential status->completion admitted; parallel/batch
	 * ordering remaining".
	 *
	 * The scripted provider transport emits MULTIPLE `command_status` tool
	 * calls within ONE actual provider dispatch. The REAL `AgentRuntime`
	 * executes that tool batch (`executeParallelGroup` / `Promise.all` — the
	 * fixture supplies the REAL `AgentConfig.maxParallelToolCalls` input the
	 * production `resolveToolExecution` authority consumes) and commits each
	 * result at its OWN commitment boundary (one `notifyToolResultCommitted`
	 * per delivered tool result, in the batch's own order). Both relevant
	 * commitment orders are discriminated (J-then-K and K-then-J, including
	 * reversed manual delivery of a registered batch), together with duplicate
	 * and invalid commitment delivery and a completion proposal while an owned
	 * obligation remains. Parallel execution of Vitest test cases is NOT used
	 * as evidence for anything here: the batch is one real production dispatch.
	 *
	 * Evidence class: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE).
	 */
	it("D06 parallel/batch ordering: one real provider dispatch emits a multi-call tool batch that the real runtime executes and commits at its own commitment boundary — both commitment orders, duplicate and invalid delivery, and a held completion proposal are discriminated", async () => {
		const model = new ScriptedModel()
		// `maxParallelToolCalls: 2` ⇒ the REAL production `resolveToolExecution`
		// resolves `"parallel"`, so the runtime's tool-batch executor runs the
		// batch as ONE overlapping parallel group.
		const f = await composeFixture(model, { autoCommit: true, maxParallelToolCalls: 2 })
		fixture = f
		expect((f.seam.agentConfig as unknown as { maxParallelToolCalls?: number })?.maxParallelToolCalls).toBe(2)

		const toolResultIdsOf = (request: AgentModelRequest | undefined): string[] => {
			const ids: string[] = []
			for (const message of request?.messages ?? []) {
				if (!Array.isArray(message.content)) continue
				for (const part of message.content) {
					if (!part || typeof part !== "object") continue
					if ((part as { type?: string }).type !== "tool-result") continue
					const id = (part as { toolCallId?: string }).toolCallId
					if (typeof id === "string") ids.push(id)
				}
			}
			return [...new Set(ids)].sort()
		}

		const handoffAt = (index: number): CommitHandoff => {
			const handoff = f.observedHandoffs[index]
			if (!handoff) throw new Error(`the runtime must deliver committed handoff #${index + 1}`)
			return handoff
		}
		const commit = (handoff: CommitHandoff): number => f.notify.commitDeferredCanonicalObservations(handoff)

		// ---- BATCH 1: the runtime executes + commits the batch itself -------
		const J1 = await establishOwnedTerminalJob(f, "d06-j1")
		const K1 = await establishOwnedTerminalJob(f, "d06-k1")
		establishForeignObligation(f)
		expect([...f.ownedOutstanding()].sort()).toEqual([J1, K1].sort())

		model.commandStatusBatch = {
			dispatchIndex: 0,
			calls: [
				{ toolCallId: "call-c5c3c1-d06-a1", jobId: J1 },
				{ toolCallId: "call-c5c3c1-d06-b1", jobId: K1 },
			],
		}
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe J1 and K1 in ONE provider dispatch" })

		// ONE provider dispatch carried BOTH tool calls (plus the single closing
		// dispatch), the runtime executed BOTH, and each result committed at the
		// runtime's OWN commitment boundary, in the batch's own order.
		expect(model.requests.length).toBe(2)
		expect(f.observedHandoffs).toHaveLength(2)
		expect(f.observedHandoffs.map((handoff) => handoff.toolCallId)).toEqual([
			"call-c5c3c1-d06-a1",
			"call-c5c3c1-d06-b1",
		])
		expect(toolResultIdsOf(model.requests[1])).toEqual(["call-c5c3c1-d06-a1", "call-c5c3c1-d06-b1"].sort())
		expect(f.commitSettledCounts).toEqual([1, 1])
		// Exact affected obligation sets after the batch: both local identities
		// discharged, the FOREIGN obligation conserved.
		expect(f.ownedOutstanding()).toEqual([])
		expect(f.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)

		// ---- BATCH 2: commitment order J -> K --------------------------------
		f.setAutoCommit(false)
		const J2 = await establishOwnedTerminalJob(f, "d06-j2")
		const K2 = await establishOwnedTerminalJob(f, "d06-k2")
		model.commandStatusBatch = {
			dispatchIndex: 2,
			calls: [
				{ toolCallId: "call-c5c3c1-d06-a2", jobId: J2 },
				{ toolCallId: "call-c5c3c1-d06-b2", jobId: K2 },
			],
		}
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe J2 and K2 in ONE provider dispatch" })
		expect(model.requests.length).toBe(4)
		expect(f.observedHandoffs).toHaveLength(4)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(2)
		expect([...f.ownedOutstanding()].sort()).toEqual([J2, K2].sort())
		const hA2 = handoffAt(2)
		const hB2 = handoffAt(3)
		expect(hA2.toolCallId).toBe("call-c5c3c1-d06-a2")
		expect(hB2.toolCallId).toBe("call-c5c3c1-d06-b2")

		expect(commit(hA2)).toBe(1)
		// Exact affected obligation set after the FIRST settlement.
		expect(f.ownedOutstanding()).toEqual([K2])
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		// A DUPLICATE commitment delivery settles nothing.
		expect(commit(hA2)).toBe(0)
		expect(f.ownedOutstanding()).toEqual([K2])
		// A completion proposal while an OWNED OBLIGATION REMAINS is HELD.
		await f.emitSubmitAndExit()
		expect(f.completionCommits()).toBe(0)
		expect(f.completedPhaseWrites()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)
		expect(f.currentPhase()).not.toBe("completed")
		// The second (last) commitment discharges the final local obligation.
		expect(commit(hB2)).toBe(1)
		expect(f.ownedOutstanding()).toEqual([])
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])

		// ---- BATCH 3: commitment order K -> J (the OTHER commitment order) ---
		const K3 = await establishOwnedTerminalJob(f, "d06-k3")
		const J3 = await establishOwnedTerminalJob(f, "d06-j3")
		model.commandStatusBatch = {
			dispatchIndex: 4,
			calls: [
				{ toolCallId: "call-c5c3c1-d06-b3", jobId: K3 },
				{ toolCallId: "call-c5c3c1-d06-a3", jobId: J3 },
			],
		}
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe K3 and J3 in ONE provider dispatch" })
		expect(model.requests.length).toBe(6)
		expect(f.observedHandoffs).toHaveLength(6)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(2)
		expect([...f.ownedOutstanding()].sort()).toEqual([J3, K3].sort())
		const hB3 = handoffAt(4)
		const hA3 = handoffAt(5)
		expect(hB3.toolCallId).toBe("call-c5c3c1-d06-b3")
		expect(hA3.toolCallId).toBe("call-c5c3c1-d06-a3")

		expect(commit(hB3)).toBe(1)
		// Exact affected obligation set after the FIRST settlement of THIS order.
		expect(f.ownedOutstanding()).toEqual([J3])
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		expect(commit(hA3)).toBe(1)
		expect(f.ownedOutstanding()).toEqual([])
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		// A duplicate re-delivery of the first identity of this order settles
		// nothing and can never re-discharge the obligation.
		expect(commit(hB3)).toBe(0)
		expect(f.ownedOutstanding()).toEqual([])
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])

		// ---- INVALID commitment delivery ------------------------------------
		const J4 = await establishOwnedTerminalJob(f, "d06-j4")
		f.armCommandStatus(J4, "call-c5c3c1-d06-invalid", 6)
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe J4 (invalid commitment next)" })
		expect(model.requests.length).toBe(8)
		expect(f.observedHandoffs).toHaveLength(7)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		expect(f.ownedOutstanding()).toEqual([J4])
		const hInvalid = handoffAt(6)
		expect(hInvalid.toolCallId).toBe("call-c5c3c1-d06-invalid")
		expect(hInvalid.isError).toBe(false)
		// An ERROR-classified commitment cannot discharge the obligation; the
		// invocation's registration is released WITHOUT settlement and the
		// obligation stays owed.
		expect(commit({ ...hInvalid, isError: true })).toBe(0)
		expect(f.ownedOutstanding()).toEqual([J4])
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		// A REAL re-observation under a fresh invocation settles it exactly once.
		f.armCommandStatus(J4, "call-c5c3c1-d06-valid", 8)
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe J4 (authentic commitment next)" })
		expect(model.requests.length).toBe(10)
		expect(f.observedHandoffs).toHaveLength(8)
		const hValid = handoffAt(7)
		expect(hValid.toolCallId).toBe("call-c5c3c1-d06-valid")
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		expect(commit(hValid)).toBe(1)
		expect(f.ownedOutstanding()).toEqual([])
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)

		// ---- ONE authoritative completion, and the three counts are DISTINCT
		await f.emitSubmitAndExit()
		expect(f.completionCommits()).toBe(1)
		expect(f.authoritativePublications).toHaveLength(1)
		expect(f.currentPhase()).toBe("completed")
		await f.events.reevaluateDeferredCompletionBarrier()
		await drainContinuationTrigger()
		expect(f.completionCommits()).toBe(1)
		expect(f.authoritativePublications).toHaveLength(1)
		// Provider dispatch count (10) ≠ tool-call count (8) ≠ committed
		// settlement count (7): one tool result was committed as an INVALID
		// delivery (0 settlements), its obligation was then settled by a fresh
		// observation, and every turn contributed one closing dispatch.
		expect(model.requests.length).toBe(10)
		expect(f.observedHandoffs).toHaveLength(8)
		expect(f.commitSettledCounts).toEqual([1, 1])
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])
	})

	/**
	 * Q07 — COMPOSED CONSERVATION (production correspondence closure).
	 *
	 * OBLIGATION: "actual multi-job/mixed owner and parallel-batch conservation;
	 * no foreign discharge or relaunch".
	 *
	 * The composed fixture conserves, at every settlement: the EXACT affected
	 * obligation set, the unrelated FOREIGN obligation, the completion barrier
	 * (held while any eligible local obligation is outstanding), exactly ONE
	 * authoritative completion publication, and the runtime / recovery authority
	 * (no relaunch, no renewed recovery authority). Provider dispatch count is
	 * asserted separately from the tool-call count and from the committed
	 * settlement count.
	 *
	 * Evidence class: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE).
	 */
	it("Q07 composed conservation: exact affected obligation sets after every settlement, foreign obligation conservation, completion held until every eligible local obligation is discharged, exactly one authoritative completion publication, no runtime relaunch or recovery-authority renewal, and dispatch/tool-call/settlement counts distinguished", async () => {
		const model = new ScriptedModel()
		const f = await composeFixture(model, { autoCommit: true, maxParallelToolCalls: 2 })
		fixture = f
		const runtimeBefore = f.runtime()
		const agentConfigBefore = f.seam.agentConfig
		expect(runtimeBefore).toBeDefined()

		const handoffAt = (index: number): CommitHandoff => {
			const handoff = f.observedHandoffs[index]
			if (!handoff) throw new Error(`the runtime must deliver committed handoff #${index + 1}`)
			return handoff
		}
		const commit = (handoff: CommitHandoff): number => f.notify.commitDeferredCanonicalObservations(handoff)

		// ---- one tool-free turn: ONE dispatch, ZERO tool calls, ZERO commits -
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "acknowledge before work" })
		expect(model.requests.length).toBe(1)
		expect(f.observedHandoffs).toHaveLength(0)
		expect(f.commitSettledCounts).toEqual([])

		// ---- two REAL owned terminal jobs + the FOREIGN obligation -----------
		const J1 = await establishOwnedTerminalJob(f, "q07-j1")
		const K1 = await establishOwnedTerminalJob(f, "q07-k1")
		establishForeignObligation(f)
		expect([...f.ownedOutstanding()].sort()).toEqual([J1, K1].sort())
		expect(f.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(2)
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])

		// ---- completion HELD while eligible local obligations remain ---------
		await f.emitSubmitAndExit()
		expect(f.completionCommits()).toBe(0)
		expect(f.completedPhaseWrites()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)
		expect(f.currentPhase()).not.toBe("completed")
		expect([...f.ownedOutstanding()].sort()).toEqual([J1, K1].sort())

		// ---- BATCH 1 (ONE provider dispatch, TWO tool calls, committed by the
		// REAL runtime at its own commitment boundary) -------------------------
		model.commandStatusBatch = {
			dispatchIndex: 1,
			calls: [
				{ toolCallId: "call-c5c3c1-q07-a1", jobId: J1 },
				{ toolCallId: "call-c5c3c1-q07-b1", jobId: K1 },
			],
		}
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe J1 and K1 in ONE provider dispatch" })
		expect(model.requests.length).toBe(3)
		expect(f.observedHandoffs.map((handoff) => handoff.toolCallId)).toEqual([
			"call-c5c3c1-q07-a1",
			"call-c5c3c1-q07-b1",
		])
		expect(f.commitSettledCounts).toEqual([1, 1])
		// The commitment boundary's OWN pre-commit identity observation: right
		// before the SECOND commitment, exactly K1 remained owed (J1's
		// settlement had already taken its exact set).
		expect(f.preCommit.outstandingBeforeCommit).toEqual([K1])
		expect(f.preCommit.deferredCountBeforeCommit).toBe(1)
		// Exact affected obligation set after BOTH settlements: nothing local
		// owed; the FOREIGN obligation CONSERVED.
		expect(f.ownedOutstanding()).toEqual([])
		expect(f.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		expect(f.completionCommits()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)

		// ---- BATCH 2: per-settlement exact sets, held completion, duplicate --
		f.setAutoCommit(false)
		const J2 = await establishOwnedTerminalJob(f, "q07-j2")
		const K2 = await establishOwnedTerminalJob(f, "q07-k2")
		model.commandStatusBatch = {
			dispatchIndex: 3,
			calls: [
				{ toolCallId: "call-c5c3c1-q07-a2", jobId: J2 },
				{ toolCallId: "call-c5c3c1-q07-b2", jobId: K2 },
			],
		}
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe J2 and K2 in ONE provider dispatch" })
		expect(model.requests.length).toBe(5)
		expect(f.observedHandoffs).toHaveLength(4)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(2)
		expect([...f.ownedOutstanding()].sort()).toEqual([J2, K2].sort())
		const hA2 = handoffAt(2)
		const hB2 = handoffAt(3)
		expect(hA2.toolCallId).toBe("call-c5c3c1-q07-a2")
		expect(hB2.toolCallId).toBe("call-c5c3c1-q07-b2")

		expect(commit(hA2)).toBe(1)
		// EXACT affected set after the FIRST settlement: only K2 remains owed.
		expect(f.ownedOutstanding()).toEqual([K2])
		expect(f.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(1)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])
		// A DUPLICATE commitment delivery settles nothing and conserves the set.
		expect(commit(hA2)).toBe(0)
		expect(f.ownedOutstanding()).toEqual([K2])
		// Completion is STILL HELD: one eligible local obligation remains.
		await f.emitSubmitAndExit()
		expect(f.completionCommits()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)
		expect(f.currentPhase()).not.toBe("completed")

		expect(commit(hB2)).toBe(1)
		// EXACT affected set after the LAST local settlement: nothing owed.
		expect(f.ownedOutstanding()).toEqual([])
		expect(f.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])

		// ---- exactly ONE authoritative completion publication ----------------
		await f.emitSubmitAndExit()
		expect(f.completionCommits()).toBe(1)
		expect(f.authoritativePublications).toHaveLength(1)
		expect(f.currentPhase()).toBe("completed")
		await f.events.reevaluateDeferredCompletionBarrier()
		await drainContinuationTrigger()
		expect(f.completionCommits()).toBe(1)
		expect(f.authoritativePublications).toHaveLength(1)

		// ---- no runtime relaunch, no recovery-authority renewal --------------
		expect(f.runtime()).toBe(runtimeBefore)
		expect(f.seam.agentConfig).toBe(agentConfigBefore)
		expect(
			f.runtimeEvents.filter(
				(event) =>
					event.type === "status-notice" &&
					String(event.message).includes("execution stagnation detected"),
			),
		).toHaveLength(0)
		const stagnationInstructionCount = (request: AgentModelRequest | undefined): number => {
			const texts: string[] = []
			for (const message of request?.messages ?? []) {
				if (typeof message.content === "string") {
					texts.push(message.content)
					continue
				}
				if (Array.isArray(message.content)) {
					for (const part of message.content) {
						if (
							part &&
							typeof part === "object" &&
							"text" in part &&
							typeof (part as { text: unknown }).text === "string"
						) {
							texts.push((part as { text: string }).text)
						}
					}
				}
			}
			return texts.filter((text) => text.startsWith("[SYSTEM] Execution has stalled:")).length
		}
		for (const request of model.requests) {
			expect(stagnationInstructionCount(request)).toBe(0)
		}
		expect(f.manager.hasRunningBackgroundJobForOwner(SESSION_ID)).toBe(false)

		// ---- the three counts are DISTINCT quantities ------------------------
		// Provider dispatches: 5 (one tool-free turn; two turns whose FIRST
		// dispatch carried a two-call tool batch, each followed by one closing
		// dispatch).
		expect(model.requests.length).toBe(5)
		// Tool calls: 4 (2 per batch dispatch).
		expect(f.observedHandoffs).toHaveLength(4)
		// Committed settlement DELIVERIES: 5 (2 by the runtime + 3 manual, one of
		// which was a duplicate that settled 0). Settlements actually effected:
		// 4 — exactly the number of outstanding local obligations.
		expect(f.commitSettledCounts).toEqual([1, 1])
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])
	})
	/**
	 * R06 — PAUSE RETAINS EXHAUSTION, LATE FACT AND INTERVENTION (production
	 * correspondence closure).
	 *
	 * OBLIGATION: "pause retains exhaustion, late fact and intervention".
	 *
	 * W1 — THE ACTUAL PAUSE AUTHORITY (inspected, not assumed):
	 *   The user-visible "Paused" state is the `resumable` TURN PHASE
	 *   (`apps/vscode/src/shared/task-header-state-label.ts` maps `resumable`
	 *   → "Paused"). It is NOT one transition:
	 *     - runtime abortion: `AgentRuntime.snapshot().status === "aborted"`
	 *       with `lastError === EXECUTION_STAGNATION_TERMINATION_REASON`; it
	 *       writes NO phase;
	 *     - completion-barrier hold: writer `session-event-bcb-hold-resumable`
	 *       (completion requested while an owed obligation stays held);
	 *     - explicit operator abort: writer `controller-cancel-task`;
	 *     - UI pause: NO production mechanism exists;
	 *     - authorized Resume: `SdkFollowupCoordinator.askResponse` →
	 *       `continueIdleSession` → host `runTurn` (a NEW activation).
	 *   AFTER RECOVERY EXHAUSTION the production transition that generates the
	 *   Paused state is the INTERRUPTED-RUN turn-complete write: the runtime
	 *   aborted the run (`done` reason `aborted`, `wasTurnInterrupted()` true)
	 *   with no committed terminal response, so the coordinator publishes
	 *   `resumable` through `session-event-turn-complete-interrupted-resumable`
	 *   (`sdk-session-event-coordinator.ts:7563-7602`). The formal `PauseStep`
	 *   (`vtk_toca.committed-handoff-settlement.dfy:205` — `phase :=
	 *   PhaseResumable` unless already Completed, EXHAUSTION RETAINED)
	 *   corresponds to that publication; the witness ASSERTS the exact writer
	 *   identity so the BCB hold and the cancel path cannot be mistaken for it.
	 *
	 * W2 — EXECUTED THROUGH THE REAL `SessionRuntime` AND HOST LIFECYCLE:
	 *   real `LocalRuntimeHost` → real `SessionRuntime` → real `AgentRuntime`
	 *   → real ACT recovery policy (`buildSessionConfig({ mode: "act" })`,
	 *   forwarded verbatim) → real `BackgroundNotifyCoordinator` /
	 *   `CommandJobManager` / `command_status` tool → real
	 *   `SdkSessionEventCoordinator` (completion admission / phase writers).
	 *
	 * Evidence class: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE).
	 */
	it("R06 pause lifecycle: through the real SessionRuntime an owned outstanding terminal obligation J survives genuine bounded recovery exhaustion, the actual production pause transition (interrupted-run resumable writer) conserves the exhaustion reason and recovery authority, deferred registrations stay retained across the pause boundary, an admissible late terminal commitment settles J exactly once without renewing exhausted recovery authority, genuine authorized Resume remains functional, and no false or duplicate authoritative completion is published", async () => {
		const model = new ScriptedModel()
		// THE REAL PRODUCTION RECOVERY POLICY (same producer as the incumbent
		// L05/R06 witnesses; forwarded VERBATIM at the session-config seam).
		const { buildSessionConfig } = await import("../cline-session-factory")
		const productionConfig = await buildSessionConfig({
			cwd: join(workdir, "workspace"),
			mode: "act",
		})
		const productionPolicy = productionConfig.executionStagnationPolicy
		expect(productionPolicy).toBeDefined()
		if (!productionPolicy) {
			throw new Error("the production session producer must supply the ACT recovery policy")
		}
		expect(productionPolicy.unproductiveRoundThreshold).toBe(5)
		expect(productionPolicy.maxRecoveryInstructions).toBe(2)
		expect(productionPolicy.maxTotalRecoveryInstructions).toBe(4)
		expect(productionPolicy.enabled).toBe(true)

		// REAL `SessionRuntime` orchestrator as `ActiveSession.agent`: the
		// production object that clears `activeRuntime` on teardown.
		const f = await composeFixture(model, {
			autoCommit: false,
			executionStagnationPolicy: productionPolicy,
			realSessionRuntime: true,
		})
		fixture = f
		expect(f.seam.agentConfig?.executionStagnationPolicy).toBe(productionPolicy)
		const unproductiveThreshold = productionPolicy.unproductiveRoundThreshold
		const episodeAllowance = productionPolicy.maxRecoveryInstructions
		const EXHAUSTION_ROUNDS = unproductiveThreshold * (episodeAllowance + 1)
		const settleUntil = async (predicate: () => boolean, timeoutMs = 5_000): Promise<boolean> => {
			const deadline = Date.now() + timeoutMs
			while (Date.now() < deadline) {
				if (predicate()) return true
				await new Promise((resolve) => setTimeout(resolve, 10))
			}
			return predicate()
		}
		const requestTexts = (request: AgentModelRequest | undefined): string[] => {
			const texts: string[] = []
			for (const message of request?.messages ?? []) {
				if (typeof message.content === "string") {
					texts.push(message.content)
					continue
				}
				if (Array.isArray(message.content)) {
					for (const part of message.content) {
						if (
							part &&
							typeof part === "object" &&
							"text" in part &&
							typeof (part as { text: unknown }).text === "string"
						) {
							texts.push((part as { text: string }).text)
						}
					}
				}
			}
			return texts
		}
		const stagnationNotices = (): string[] =>
			f.runtimeEvents
				.filter(
					(event) =>
						event.type === "status-notice" &&
						String(event.message).includes("execution stagnation detected"),
				)
				.map((event) => String(event.message))

		// ---- 1: an OWNED OUTSTANDING TERMINAL obligation J ------------------
		const startedJ = await f.manager.start(
			{
				command: "printf 'c5c3c1-r06-j\\n'",
				cwd: workdir,
				waitBudgetMs: 5_000,
				executionDeadlineMs: 10_000,
			},
			{ sessionId: SESSION_ID } as never,
		)
		f.translatorState.recordLaunchedBackgroundJob(startedJ.jobId)
		await startedJ.terminalPromise
		const statusJ = await f.manager.status({ jobId: startedJ.jobId, waitMs: 0 })
		expect(statusJ.ok).toBe(true)
		if (!statusJ.ok) throw new Error("fixture requires a readable terminal snapshot")
		expect(statusJ.snapshot.state).toBe("exited")
		expect(statusJ.snapshot.exitCode).toBe(0)
		expect(f.manager.observeTerminalJob(startedJ.jobId)?.ownerSessionId).toBe(SESSION_ID)
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: startedJ.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(
			recordTerminalReceiptFromLifecycle(f.notify, {
				event: "command_job_terminal_committed",
				jobId: startedJ.jobId,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: statusJ.snapshot.state,
				exitCode: statusJ.snapshot.exitCode,
			}).kind,
		).toBe("recorded")
		// Unrelated FOREIGN obligation for conservation assertions.
		expect(
			f.notify.recordNonNotifyTerminalObservation({
				jobId: FOREIGN_JOB_ID,
				sessionId: FOREIGN_SESSION_ID,
				taskId: FOREIGN_TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(f.ownedOutstanding()).toEqual([startedJ.jobId])
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		// ---- 1b: a DEFERRED REGISTRATION for J, created through the REAL
		// `command_status` tool executed by the REAL runtime ----------------
		// autoCommit is OFF: the runtime commits the tool result, the EXACT
		// production `onToolResultCommitted` closure observes the handoff, and
		// the settlement is WITHHELD — so the deferred canonical observation
		// stays registered (not yet discharged).
		const J_OBSERVATION_CALL = "call-c5c3c1-r06-j-01"
		model.commandStatusToolCall = {
			dispatchIndex: 0,
			toolCallId: J_OBSERVATION_CALL,
			jobId: startedJ.jobId,
		}
		await f.host.runTurn({ sessionId: SESSION_ID, prompt: "observe the finished job J once" })
		model.commandStatusToolCall = undefined
		expect(f.observedHandoffs).toHaveLength(1)
		const jHandoff = f.observedHandoffs[0]
		if (!jHandoff) throw new Error("the runtime must have committed the terminal observation handoff")
		expect(jHandoff.toolCallId).toBe(J_OBSERVATION_CALL)
		expect(jHandoff.toolName).toBe("command_status")
		expect(jHandoff.isError).toBe(false)
		expect(f.commitSettledCounts).toHaveLength(0)
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		expect(f.ownedOutstanding()).toEqual([startedJ.jobId])

		// ---- 1c: a genuine RUNNING job K drives the REAL recovery authority -
		// The production observation-eligibility authority grants loop
		// treatment ONLY to a genuinely running, owned, in-budget job; K is
		// therefore the shape in which repeated `command_status` observations
		// reach the recovery authority through the REAL SessionRuntime.
		const startedK = await f.manager.start(
			{
				// waitBudgetMs (5s) elapses BEFORE the 6s sleep ends, so the
				// real manager returns while the job is still RUNNING — the
				// shape the production observation-eligibility authority
				// authorizes for repeated bounded observations.
				command: "sleep 6",
				cwd: workdir,
				waitBudgetMs: 5_000,
				executionDeadlineMs: 30_000,
			},
			{ sessionId: SESSION_ID } as never,
		)
		f.translatorState.recordLaunchedBackgroundJob(startedK.jobId)
		const runningStatusK = await f.manager.status({ jobId: startedK.jobId, waitMs: 0 })
		expect(runningStatusK.ok).toBe(true)
		if (!runningStatusK.ok) throw new Error("fixture requires a readable running snapshot")
		expect(runningStatusK.snapshot.state).toBe("running")
		expect(f.manager.isAuthorizedBoundedObservationTarget(startedK.jobId, SESSION_ID)).toBe(true)

		// ---- 2: GENUINE BOUNDED RECOVERY EXHAUSTION through the REAL
		// `SessionRuntime` ---------------------------------------------------
		const BURST_START = model.requests.length
		expect(BURST_START).toBe(2)
		const RUNNING_OBSERVATION_INPUT = { jobId: startedK.jobId, waitMs: 0 }
		model.commandStatusBurst = {
			firstDispatchIndex: BURST_START,
			rounds: EXHAUSTION_ROUNDS + 5,
			jobId: startedK.jobId,
			toolCallIdPrefix: "call-c5c3c1-r06-k",
			input: RUNNING_OBSERVATION_INPUT,
		}
		const exhaustedRunResult = (await f.host.runTurn({
			sessionId: SESSION_ID,
			prompt: "observe the running job until the recovery authority is exhausted",
		})) as Record<string, unknown> | undefined
		const DISPATCHES_AT_EXHAUSTION = BURST_START + EXHAUSTION_ROUNDS
		expect(model.requests.length).toBe(DISPATCHES_AT_EXHAUSTION)
		// The burst script is DISARMED: the surplus scripted rounds were never
		// dispatched, and no later dispatch may inherit the burst shape.
		model.commandStatusBurst = undefined
		expect(exhaustedRunResult?.finishReason).toBe("aborted")
		expect(f.runtime()?.snapshot().status).toBe("aborted")
		expect(f.runtime()?.snapshot().lastError).toBe(EXECUTION_STAGNATION_TERMINATION_REASON)
		// The production policy reached the runtime VERBATIM through the real
		// SessionRuntime forwarding seam (session config -> AgentConfig ->
		// SessionRuntime runtime config).
		expect(f.seam.runtimeStagnationPolicy).toBe(productionPolicy)
		// The REAL SessionRuntime released `activeRuntime` in its teardown.
		expect(f.host.getActiveRuntimeSnapshot(SESSION_ID)).toBeUndefined()
		expect(f.host.getActiveRuntimeDecisionSnapshot(SESSION_ID)).toBeUndefined()
		const runIdAtExhaustion = f.runtime()?.snapshot().runId
		const noticesAtExhaustion = stagnationNotices()
		expect(noticesAtExhaustion).toHaveLength(episodeAllowance)
		const snapshotAtExhaustion = f.runtime()?.executionStagnationDecisionSnapshot()
		expect(snapshotAtExhaustion?.episodeRecoveryInstructions).toBe(episodeAllowance)
		expect(snapshotAtExhaustion?.runRecoveryInstructions).toBe(episodeAllowance)
		// Nothing fabricated at exhaustion: J still owed, its deferred
		// registration retained, no completion published.
		expect(f.ownedOutstanding()).toEqual([startedJ.jobId])
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		expect(f.completionCommits()).toBe(0)
		expect(f.completedPhaseWrites()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)
		expect(f.currentPhase()).not.toBe("completed")
		// ---- 3: THE ACTUAL PRODUCTION PAUSE / SUSPEND TRANSITION ------------
		// The runtime ABORTED the run (recovery exhaustion). Its authentic
		// terminal event is `done` reason `aborted` (the adapter maps the
		// aborted finish status to that reason; the translator records
		// `wasTurnInterrupted() === true`). No owning job may be RUNNING at
		// the pause boundary, so K is awaited to its terminal state first.
		await startedK.terminalPromise
		expect(f.manager.hasRunningBackgroundJobForOwner(SESSION_ID)).toBe(false)
		await f.events.handleSessionEvent(
			agentEvent(SESSION_ID, {
				type: "done",
				reason: "aborted",
				text: "",
				iterations: EXHAUSTION_ROUNDS,
			}),
		)
		await drainContinuationTrigger()
		// THE user-visible Paused state: phase `resumable`, published by the
		// INTERRUPTED-RUN turn-complete writer — NOT the BCB hold writer and
		// NOT the operator-cancel writer.
		expect(f.currentPhase()).toBe("resumable")
		expect(f.currentWriter()).toBe("session-event-turn-complete-interrupted-resumable")
		expect(f.completionCommits()).toBe(0)
		expect(f.completedPhaseWrites()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)

		// ---- 4: the pause CONSERVES the exhaustion reason + recovery
		// authority -----------------------------------------------------------
		expect(model.requests.length).toBe(DISPATCHES_AT_EXHAUSTION)
		expect(f.runtime()?.snapshot().status).toBe("aborted")
		expect(f.runtime()?.snapshot().lastError).toBe(EXECUTION_STAGNATION_TERMINATION_REASON)
		expect(f.runtime()?.snapshot().runId).toBe(runIdAtExhaustion)
		expect(stagnationNotices()).toEqual(noticesAtExhaustion)
		const snapshotAfterPause = f.runtime()?.executionStagnationDecisionSnapshot()
		expect(snapshotAfterPause?.episodeRecoveryInstructions).toBe(episodeAllowance)
		expect(snapshotAfterPause?.runRecoveryInstructions).toBe(episodeAllowance)

		// ---- 5: ZERO unauthorized autonomous provider dispatches -----------
		const autonomousAfterPause = await f.host.runTurn({
			sessionId: SESSION_ID,
			prompt: "Continue: observe the held jobIds and finish.",
			delivery: "queue",
			runtimeControlKind: "completion_continuation_control",
		})
		expect(autonomousAfterPause).toBeUndefined()
		expect(await settleUntil(() => model.requests.length > DISPATCHES_AT_EXHAUSTION, 300)).toBe(false)
		expect(model.requests.length).toBe(DISPATCHES_AT_EXHAUSTION)
		expect(f.runtime()?.snapshot().status).toBe("aborted")
		expect(f.runtime()?.snapshot().lastError).toBe(EXECUTION_STAGNATION_TERMINATION_REASON)
		expect(f.runtime()?.snapshot().runId).toBe(runIdAtExhaustion)
		expect(stagnationNotices()).toEqual(noticesAtExhaustion)

		// ---- 6: DISPOSITION OF DEFERRED REGISTRATIONS ACROSS THE PAUSE
		// BOUNDARY -------------------------------------------------------------
		// The pause transition writes ONLY the phase: J's deferred canonical
		// observation registration is RETAINED across the pause boundary, J is
		// still owed, and nothing was discharged or fabricated.
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		expect(f.ownedOutstanding()).toEqual([startedJ.jobId])
		expect(f.completionCommits()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)
		// ---- 7: an ADMISSIBLE LATE TERMINAL COMMITMENT ----------------------
		// J's terminal observation was committed by the runtime BEFORE the
		// pause (its registration was retained across the pause boundary). The
		// settlement is now delivered through the EXACT production
		// `onToolResultCommitted` closure (hostHook === runtimeHook).
		expect(f.seam.hostHook).toBeDefined()
		expect(f.seam.runtimeHook).toBe(f.seam.hostHook)
		f.setAutoCommit(true)
		f.deliverCommittedHandoffThroughProductionHook(jHandoff)
		expect(f.preCommit.outstandingBeforeCommit).toEqual([startedJ.jobId])
		expect(f.preCommit.transcriptHasToolResult).toBe(true)
		// EXACTLY-ONCE settlement of J through the real authority.
		expect(f.commitSettledCounts).toEqual([1])
		expect(f.ownedOutstanding()).toEqual([])
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		// A duplicate delivery of the SAME identity changes nothing.
		f.deliverCommittedHandoffThroughProductionHook(jHandoff)
		expect(f.commitSettledCounts).toEqual([1, 0])
		expect(f.ownedOutstanding()).toEqual([])
		expect(f.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		// ... and NO false or duplicate authoritative completion was published
		// by the settlement.
		expect(f.completionCommits()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)
		// SETTLEMENT DOES NOT RENEW THE EXHAUSTED RECOVERY AUTHORITY: no new
		// provider dispatch, same run identity, same terminal exhaustion
		// reason, unchanged recovery accounting, no new corrective instruction.
		expect(model.requests.length).toBe(DISPATCHES_AT_EXHAUSTION)
		expect(f.runtime()?.snapshot().runId).toBe(runIdAtExhaustion)
		expect(f.runtime()?.snapshot().status).toBe("aborted")
		expect(f.runtime()?.snapshot().lastError).toBe(EXECUTION_STAGNATION_TERMINATION_REASON)
		expect(stagnationNotices()).toEqual(noticesAtExhaustion)
		const snapshotAfterSettlement = f.runtime()?.executionStagnationDecisionSnapshot()
		expect(snapshotAfterSettlement?.episodeRecoveryInstructions).toBe(episodeAllowance)
		expect(snapshotAfterSettlement?.runRecoveryInstructions).toBe(episodeAllowance)
		// ---- 8: GENUINE AUTHORIZED RESUME (separate branch) -----------------
		// Settlement has discharged the last owed obligation. The real operator
		// Resume boundary is exercised as its own branch: it is the ONLY path
		// that supersedes the conserved exhaustion with fresh recovery authority.
		const OPERATOR_PROMPT = "Operator resume: continue the task after the late settlement."
		let resumedSendPromise: Promise<unknown> | undefined
		const resumedHost = {
			send: (input: never): Promise<unknown> => f.host.runTurn(input) as Promise<unknown>,
		}
		// ACT-CLINEMM-EAC-TOCA-C5-C3-C8 — the REAL retained active-session
		// object. `SdkSessionLifecycle.getActiveSession()` returns
		// `this.activeSession`, whose identity persists until a real
		// replacement. The coordinator's current-operation identity fence
		// (`liveSession !== activeSession`) therefore compares this same
		// object with itself. A fresh object literal per accessor read would
		// model a replacement that never happened.
		const resumedActiveSession = {
			sessionId: SESSION_ID,
			sdkHost: resumedHost,
			isRunning: false,
			unsubscribe: () => {},
		}
		const operatorResume = new SdkFollowupCoordinator({
			stateManager: {} as never,
			interactions: {
				resolvePendingToolApproval: () => false,
				resolvePendingAskQuestion: () => false,
			} as never,
			sessions: {
				getActiveSession: () => resumedActiveSession,
				setRunning: () => {},
				fireAndForgetSend: (
					sdkHost: { send: (input: never) => Promise<unknown> },
					sessionId: string,
					prompt: string,
				) => {
					resumedSendPromise = sdkHost.send({ sessionId, prompt } as never)
				},
			} as never,
			messages: { appendAndEmit: () => {}, emitSessionEvents: () => {} } as never,
			taskHistory: { findHistoryItem: async () => undefined } as never,
			sessionConfigBuilder: {} as never,
			getTask: () => undefined,
			createTempSessionHost: async () => {
				throw new Error("the operator resume boundary must continue the live idle session")
			},
			getWorkspaceRoot: async () => workdir,
			loadInitialMessages: async () => undefined,
			buildStartSessionInput: () => {
				throw new Error("the operator resume boundary must not build a new session")
			},
			resolveContextMentions: async (text: string) => text,
			isClineManagedProviderActive: () => false,
			emitClineAuthError: () => {},
			resetMessageTranslator: () => {},
			postStateToWebview: async () => {},
			runExclusive: async (operation: () => Promise<void>) => {
				await operation()
			},
			onResumeFailed: () => {},
			onFollowUpAbandoned: () => {},
		} as never)

		const dispatchesBeforeResume = model.requests.length
		expect(dispatchesBeforeResume).toBe(DISPATCHES_AT_EXHAUSTION)
		await operatorResume.askResponse(OPERATOR_PROMPT)
		expect(resumedSendPromise).toBeDefined()
		if (!resumedSendPromise) {
			throw new Error("the operator resume boundary must dispatch a send to the host")
		}
		await resumedSendPromise
		// ONE resumed run (a plain closing turn): a NEW run identity, a
		// completed terminal outcome, the operator's own prompt in its request,
		// and a FRESH recovery authority (episode/run counters back to ZERO).
		expect(model.requests.length).toBe(dispatchesBeforeResume + 1)
		expect(f.runtime()?.snapshot().runId).not.toBe(runIdAtExhaustion)
		expect(f.runtime()?.snapshot().status).toBe("completed")
		expect(f.runtime()?.snapshot().lastError).toBeUndefined()
		expect(requestTexts(model.requests[dispatchesBeforeResume]).join("\n")).toContain(OPERATOR_PROMPT)
		expect(stagnationNotices()).toEqual(noticesAtExhaustion)
		const snapshotAfterResume = f.runtime()?.executionStagnationDecisionSnapshot()
		expect(snapshotAfterResume?.episodeRecoveryInstructions).toBe(0)
		expect(snapshotAfterResume?.runRecoveryInstructions).toBe(0)
		// ---- 9: FOREIGN OBLIGATION CONSERVED + NO FALSE / DUPLICATE
		// AUTHORITATIVE COMPLETION -------------------------------------------
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])
		expect(f.completionCommits()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)
		// A completion proposal arriving AFTER the interrupted-run pause is a
		// STRAGGLER: the committed `resumable` phase is AUTHORITATIVE, so the
		// turn-complete guard preserves it and NO authoritative completion is
		// fabricated. A repeated barrier re-evaluation publishes nothing.
		await f.emitSubmitAndExit()
		await f.events.reevaluateDeferredCompletionBarrier()
		await drainContinuationTrigger()
		expect(f.completionCommits()).toBe(0)
		expect(f.authoritativePublications).toHaveLength(0)
		expect(f.currentPhase()).toBe("resumable")
		expect(f.currentWriter()).toBe("session-event-turn-complete-interrupted-resumable")
		expect(f.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION_ID, FOREIGN_TASK_ID)).toEqual([
			FOREIGN_JOB_ID,
		])
	})







})
