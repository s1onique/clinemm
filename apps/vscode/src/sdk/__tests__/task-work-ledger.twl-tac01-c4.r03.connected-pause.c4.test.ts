/**
 * ACT-CLINEMM-TWL-TAC-01-C4 (R03) — THE CONNECTED APPLIED COMPLETION-HOLD
 * DEAD-END STOP, ITS OWNER/EPOCH AND THE REAL OPERATOR RECEIVER (E08/E09).
 *
 * THE CHAIN THIS WITNESS DRIVES (nothing re-implemented, no helper arm)
 * ---------------------------------------------------------------------
 *   operator answer-only NewTaskRequest  -> newTask -> SdkTaskStartCoordinator
 *     .initTask -> real VscodeSessionHost attach seam (ledger with ONLY root)
 *   REAL AgentRuntime (real ledger tool, scripted model transport only)
 *     -> model calls the ledger's report_blocker (root blocked)
 *     -> text-only final turn (the model's partial report)
 *     -> runtime's OWN completion boundary: getCompletionGateHold
 *        -> taskWorkLedgerCompletionGate -> decideCompletionHoldDeadEndTermination
 *           -> { terminate: true, reason: "twl_completion_hold_dead_end:..." }
 *        -> applyStopControl(..., "completion_gate") -> ControlledStopError
 *        -> run status "aborted", partial report RETAINED
 *   REAL production modelBehaviorTraceSink -> recordModelBehaviorTrace
 *     -> observeSdkAbortCauseRecord / captureSdkAbortCauseSnapshot
 *   REAL host resolver resolvePauseCauseForWriter(RUNTIME_INTERRUPTION_WRITER,
 *     sessionId, runId) -> cause
 *   REAL TurnStateTracker.setWithWriter("resumable", ...) -> pauseReason
 *     (cause + seq + taskId + epoch + writerId + sourceOccurrence)
 *   REAL operator surfaces: taskHeaderPresentationStateLabel (TaskHeader) and
 *     pauseReasonPresentation (resume panel)
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM (real host modules + real AgentRuntime +
 * real production trace sink/retention; scripted model transport only).
 * NOT LIVE.
 */

import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import {
	_resetSdkAbortCauseRetention,
	type ClineCoreStartInput,
	getSdkAbortCauseSnapshots,
	setSdkAbortCauseRecordProvider,
} from "@cline/core"
import type { AgentModel, AgentModelEvent, AgentModelRequest } from "@cline/shared"
import {
	PAUSE_COMPLETION_HOLD_DEAD_END_STOP_REASON_PREFIX,
	pauseReasonPresentation,
	RUNTIME_INTERRUPTION_WRITER,
} from "@shared/pause-reason"
import { NewTaskRequest } from "@shared/proto/cline/task"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const SUBJECT_ROOT = execFileSync("git", ["rev-parse", "--show-toplevel"], {
	cwd: resolve(dirname(fileURLToPath(import.meta.url)), "../../../../.."),
	encoding: "utf8",
}).trim()

const clineCore = vi.hoisted(() => {
	const state: { prepare?: () => Promise<{ applyToStartSessionInput: (input: unknown) => Promise<unknown> }> } = {}
	const fakeInner = {
		runtimeAddress: undefined,
		subscribe: () => () => {},
		start: async (input: { config: { sessionId: string } }) => ({ sessionId: input.config.sessionId }),
		stop: async () => undefined,
		dispose: async () => undefined,
		send: async () => undefined,
		updateSessionModel: async () => undefined,
		getAccumulatedUsage: async () => ({ usage: {} }),
		abort: async () => undefined,
		captureHostOwnershipFacts: () => null,
		get: () => undefined,
	}
	return {
		state,
		create: (options: { prepare?: () => Promise<never> }) => {
			if (options.prepare) state.prepare = options.prepare as never
			return Promise.resolve(fakeInner)
		},
		latestPrepare: () => state.prepare,
	}
})

vi.mock("@cline/core", async () => {
	const actual = await vi.importActual<typeof import("@cline/core")>("@cline/core")
	return { ...actual, ClineCore: { create: clineCore.create } }
})

vi.mock("@/services/logging/distinctId", () => ({ getDistinctId: () => "distinct-id" }))

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalStateKey: () => undefined,
			getGlobalSettingsKey: () => "act",
		}),
	},
}))

vi.mock("@/hosts/host-provider", () => ({
	HostProvider: {
		isInitialized: () => true,
		workspace: { getWorkspacePaths: async () => ({ paths: [SUBJECT_ROOT] }) },
	},
}))

import { newTask } from "@/core/controller/task/newTask"
import { taskHeaderPresentationStateLabel } from "../../../webview-ui/src/components/chat/task-header/taskHeaderTelemetryHelpers"
import { MessageIdMinter } from "../message-id-minter"
import {
	_resetModelBehaviorTrace,
	getModelBehaviorTraceRecorder,
	modelBehaviorTraceSink,
	setModelBehaviorTraceEnabled,
} from "../model-behavior-trace-runtime"
import { SdkTaskStartCoordinator } from "../sdk-task-start-coordinator"
import { TaskOperationFence } from "../task-operation-fence"
import type { TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"
import {
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
	TASK_WORK_LEDGER_TOOL_NAME,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"
import { peekTaskApplicability } from "../task-work-ledger/task-applicability"
import { resolvePauseCauseForWriter } from "../turn-abort-origin"
import { TurnStateTracker } from "../turn-state-tracker"
import { VscodeSessionHost } from "../vscode-session-host"

type StartSeam = (input: ClineCoreStartInput) => Promise<ClineCoreStartInput>

const ENV_KEYS = [
	"HOME",
	"CLINE_DIR",
	"CLINE_SESSION_DATA_DIR",
	"CLINEMM_TASK_WORK_LEDGER",
	"CLINEMM_TWL_SEMANTIC_ATTESTATION",
	"CLINEMM_TWL_EXECUTABLE_QUALIFICATION",
	"CLINEMM_TWL_LOCAL_QUALIFICATION",
	"CLINEMM_TWL_TASK_SCOPE",
	"CLINEMM_TWL_COMPLETION_HOLD_DEAD_END",
	"CLINEMM_RUNTIME_PROFILE",
] as const

const envSnapshot: Record<string, string | undefined> = {}

let root = ""
let startSeam: StartSeam | undefined
let fence: TaskOperationFence
const sessionIds: string[] = []

const ANSWER =
	"HTTP 200 OK means the request succeeded and the response carries a representation. " +
	"HTTP 201 Created means the request succeeded and a new resource was created. " +
	"HTTP 204 No Content means the request succeeded and there is no body to return."
const PROMPT =
	"Explain the difference between HTTP status codes 200, 201 and 204. Do not inspect the repository or execute commands."
const BLOCKER = "external-prerequisite-not-yet-granted"

async function installProductSeam(): Promise<StartSeam> {
	clineCore.state.prepare = undefined
	await VscodeSessionHost.create({
		// biome-ignore lint/suspicious/noExplicitAny: minimal MCP hub surface for the tool builder
		mcpHub: { getServers: () => [] } as any,
		// biome-ignore lint/suspicious/noExplicitAny: the SDK boundary is stubbed above
		telemetry: {} as any,
	})
	const prepare = clineCore.latestPrepare()
	if (!prepare) throw new Error("VscodeSessionHost.create did not install the start-input seam")
	const bootstrap = await prepare()
	return bootstrap.applyToStartSessionInput as StartSeam
}

function productionCoordinator(): {
	coordinator: SdkTaskStartCoordinator
	allocated: () => string | undefined
} {
	const seam = startSeam
	if (!seam) throw new Error("the product seam was not installed")
	let allocated: string | undefined

	const coordinator = new SdkTaskStartCoordinator({
		stateManager: {
			getGlobalSettingsKey: (key: string) => (key === "mode" ? "act" : undefined),
		} as never,
		sessions: {
			trackSessionStart: async (operation: () => Promise<unknown>) => operation(),
			startNewSession: async (startInput: { config?: { sessionId?: string } }) => {
				allocated = startInput?.config?.sessionId
				if (!allocated) throw new Error("the coordinator did not allocate a session id")
				sessionIds.push(allocated)
				await seam({
					prompt: PROMPT,
					config: {
						sessionId: allocated,
						cwd: SUBJECT_ROOT,
						providerId: "anthropic",
						modelId: "claude-sonnet-4-6",
					},
				} as unknown as ClineCoreStartInput)
				return {
					status: "started" as const,
					startResult: { sessionId: allocated },
					sdkHost: { send: () => undefined },
				}
			},
			fireAndForgetSend: () => undefined,
		} as never,
		messages: { appendAndEmit: () => undefined, emitSessionEvents: () => undefined } as never,
		taskHistory: {
			findHistoryItem: () => undefined,
			updateTaskHistory: async () => [],
			updateTaskHistoryItem: async () => undefined,
		} as never,
		sessionConfigBuilder: {
			build: async () => ({ providerId: "anthropic", modelId: "claude-sonnet-4-6" }),
		} as never,
		resolveSessionAutoApprovalOverride: () => "none",
		taskOperationFence: fence,
		buildStartSessionInput: (config, startInput) => ({ config, prompt: startInput.prompt, interactive: true }) as never,
		createHistoryItemFromSession: (id, task, modelId, cwd) => ({
			id,
			task,
			ts: 1,
			tokensIn: 0,
			tokensOut: 0,
			totalCost: 0,
			modelId,
			cwdOnTaskInitialization: cwd,
		}),
		clearTask: async () => undefined,
		clearTaskForOperation: async () => undefined,
		setTask: () => undefined,
		onAskResponse: async () => undefined,
		onCancelTask: async () => undefined,
		getWorkspaceRoot: async () => SUBJECT_ROOT,
		createTempSessionHost: async () => ({ readMessages: async () => [], dispose: async () => undefined }) as never,
		loadInitialMessages: async () => [],
		resolveContextMentions: async (text: string) => text,
		isClineManagedProviderActive: () => false,
		emitClineAuthError: () => undefined,
		postStateToWebview: async () => undefined,
		setTurnPhase: () => undefined,
	})

	return { coordinator, allocated: () => allocated }
}

function controllerEnvelope(coordinator: SdkTaskStartCoordinator) {
	return {
		stateManager: {
			getGlobalSettingsKey: () => ({ version: 1, enableNotifications: false, actions: {} }),
		},
		async initTask(
			prompt?: string,
			images?: string[],
			files?: string[],
			historyItem?: never,
			taskSettings?: never,
			_cloudTarget?: never,
			modelProfileId?: string,
			taskApplicability?: Parameters<SdkTaskStartCoordinator["initTask"]>[6],
		): Promise<string | undefined> {
			return coordinator.initTask(prompt, images, files, historyItem, taskSettings, modelProfileId, taskApplicability)
		},
	} as never
}

/** Drive the REAL operator gRPC handler with an optional operator scope token. */
async function operatorNewTask(taskScope?: string): Promise<string | undefined> {
	const { coordinator, allocated } = productionCoordinator()
	const request = NewTaskRequest.create({
		text: PROMPT,
		...(taskScope !== undefined ? { taskApplicabilityScope: taskScope } : {}),
	} as never)
	await newTask(controllerEnvelope(coordinator) as never, request)
	return allocated()
}

async function operatorLedger(taskScope?: string): Promise<{
	sessionId: string
	binding: TaskWorkLedgerSessionBinding
}> {
	const allocated = await operatorNewTask(taskScope)
	if (!allocated) throw new Error("the operator task did not allocate a session")
	const binding = getTaskWorkLedgerBinding(allocated)
	if (!binding) throw new Error("the operator session has no task-work-ledger binding")
	return { sessionId: allocated, binding }
}

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	private index = 0
	constructor(private readonly plan: (index: number) => AgentModelEvent[]) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const events = this.plan(this.index)
		this.index += 1
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

function toolCallStep(callId: string, input: () => unknown) {
	return (): AgentModelEvent[] => [
		{
			type: "tool-call-delta",
			toolCallId: callId,
			toolName: TASK_WORK_LEDGER_TOOL_NAME,
			inputText: JSON.stringify(input()),
		},
		{ type: "finish", reason: "tool-calls" },
	]
}

function finishStep(text: string, reason: "stop" | "max-tokens" | "error" = "stop") {
	return (): AgentModelEvent[] => [
		{ type: "text-delta", text },
		{ type: "finish", reason },
	]
}

interface ConnectedRun {
	readonly ledgerResults: Array<Record<string, unknown>>
	readonly gateDecisions: Array<string | { terminate: true; reason: string } | undefined>
	readonly status: string
	readonly runId: string
	readonly outputText: string
	readonly errorText: string | null
}

/**
 * Drive the REAL `AgentRuntime` for a session through the REAL completion
 * gate (its terminating decision passes through UNCHANGED), the REAL ledger
 * tool, and the REAL production model-behavior-trace sink that feeds the
 * abort-cause retention. Scripted model transport is the only substitution.
 */
async function runConnected(input: {
	readonly sessionId: string
	readonly binding: TaskWorkLedgerSessionBinding
	readonly steps: Array<() => AgentModelEvent[]>
	readonly maxIterations?: number
}): Promise<ConnectedRun> {
	const ledgerResults: Array<Record<string, unknown>> = []
	const gateDecisions: Array<string | { terminate: true; reason: string } | undefined> = []

	const ledgerTool = createTaskWorkLedgerTool(input.binding)
	// biome-ignore lint/suspicious/noExplicitAny: instrument dispatch only
	const originalExecute = (ledgerTool as any).execute.bind(ledgerTool)
	// biome-ignore lint/suspicious/noExplicitAny: see above
	;(ledgerTool as any).execute = async (argument: unknown) => {
		const output = await originalExecute(argument)
		try {
			const parsed = JSON.parse(JSON.stringify(output)) as Array<Record<string, unknown>>
			ledgerResults.push(parsed[0] ?? {})
		} catch {
			// a non-JSON tool output is not a ledger result
		}
		return output
	}

	const model = new ScriptedModel((index) => (input.steps[index] ?? finishStep(`exhausted:${index}`))())
	const { AgentRuntime } = await import("@cline/agents")
	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({
		model,
		tools: [ledgerTool],
		sessionId: input.sessionId,
		maxIterations: input.maxIterations ?? 6,
		// THE REAL PRODUCTION SINK (recorder + abort-cause retention).
		modelBehaviorTraceSink,
		completionPolicy: {
			completionGate: async (sid: string | undefined) => {
				const decision = await taskWorkLedgerCompletionGate(sid)
				gateDecisions.push(decision)
				// PASS THROUGH UNCHANGED: the runtime consumes a terminating
				// decision at its own completion-rejection point.
				return decision
			},
		},
	})

	let result: { status?: string; runId?: string; outputText?: string; error?: unknown } | null = null
	try {
		// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry point
		result = await (runtime as any).run(PROMPT)
	} catch (error) {
		result = { status: "threw", error }
	}

	return {
		ledgerResults,
		gateDecisions,
		status: typeof result?.status === "string" ? result.status : "",
		runId: typeof result?.runId === "string" ? result.runId : "",
		outputText: typeof result?.outputText === "string" ? result.outputText : "",
		errorText: result?.error instanceof Error ? result.error.message : result?.error == null ? null : String(result.error),
	}
}

beforeEach(async () => {
	root = mkdtempSync(join(tmpdir(), "twl-tac01-c4-r03-"))
	mkdirSync(root, { recursive: true })
	for (const key of ENV_KEYS) envSnapshot[key] = process.env[key]

	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	delete process.env.CLINE_SESSION_DATA_DIR
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	process.env.CLINEMM_RUNTIME_PROFILE = "dogfood"
	// THE DEAD-END TERMINATION IS ENABLED BY DEFAULT (BTL01): no operator
	// override, so the dogfood/profile default governs.
	delete process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
	delete process.env.CLINEMM_TWL_TASK_SCOPE
	delete process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION
	delete process.env.CLINEMM_TWL_LOCAL_QUALIFICATION

	// The REAL production trace sink only records when tracing is enabled.
	_resetModelBehaviorTrace()
	setModelBehaviorTraceEnabled(true)
	_resetSdkAbortCauseRetention()
	// `_resetSdkAbortCauseRetention()` also clears the record provider that
	// production installs ONCE at module load (`model-behavior-trace-runtime`).
	// The connected path reads the snapshot through that real provider, so the
	// identical binding is re-installed here after the reset.
	setSdkAbortCauseRecordProvider(() => getModelBehaviorTraceRecorder().getRecords())

	fence = new TaskOperationFence()
	startSeam = await installProductSeam()
})

afterEach(() => {
	for (const sessionId of sessionIds) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// a fixture that failed closed must not mask the assertion
		}
	}
	sessionIds.length = 0
	_resetSdkAbortCauseRetention()
	_resetModelBehaviorTrace()
	setModelBehaviorTraceEnabled(false)
	for (const key of ENV_KEYS) {
		const previous = envSnapshot[key]
		if (previous === undefined) delete process.env[key]
		else process.env[key] = previous
	}
	if (root.length > 0) rmSync(root, { recursive: true, force: true })
})

function connectedTracker(sessionId: string): TurnStateTracker {
	return new TurnStateTracker(new MessageIdMinter(), (writerId, expectedOccurrence) =>
		resolvePauseCauseForWriter(writerId, sessionId, expectedOccurrence),
	)
}

describe("R03 E08 — the applied completion-hold dead-end stop reaches the operator receiver", () => {
	it("E08: real ingress + real runtime + real gate termination -> truthful abort -> applied stop retained -> pause cause -> bounded TaskHeader label, same owner/epoch, no success", async () => {
		const { sessionId, binding } = await operatorLedger("answer-only")
		expect(peekTaskApplicability(sessionId)?.kind).toBe("ANSWER_ONLY")

		const run = await runConnected({
			sessionId,
			binding,
			steps: [
				// the model records the external prerequisite on the REAL ledger
				toolCallStep("block-root", () => ({
					operation: "report_blocker",
					itemId: "root",
					blockers: [BLOCKER],
					expectedRevision: binding.coordinator.engineeringRevisionValue(),
				})),
				// the model's final partial report
				finishStep(ANSWER),
			],
			maxIterations: 4,
		})

		// 1. the blocker report committed on the REAL ledger.
		expect(run.ledgerResults[0]?.disposition).toBe("committed")

		// 2. the runtime's OWN completion boundary produced the TERMINATING
		//    decision with the canonical bounded reason prefix.
		const termination = run.gateDecisions.find(
			(decision): decision is { terminate: true; reason: string } =>
				typeof decision === "object" && decision !== null && decision.terminate === true,
		)
		expect(termination).toBeDefined()
		expect(termination?.reason.startsWith(PAUSE_COMPLETION_HOLD_DEAD_END_STOP_REASON_PREFIX)).toBe(true)
		expect(termination?.reason).toContain(BLOCKER)

		// 3. the runtime APPLIED the stop: a truthful ABORT, never a completion,
		//    and the model's partial report is RETAINED.
		expect(run.status).toBe("aborted")
		expect(run.runId.length).toBeGreaterThan(0)
		expect(run.outputText).toContain("HTTP 200")

		// 4. NO FALSE SUCCESS: the ledger is not terminally completed and the
		//    root obligation is neither attested nor verified.
		const ledger = binding.coordinator.model()
		expect(ledger.status.kind).not.toBe("terminal")
		expect(ledger.items.find((item) => item.itemId === "root")?.state).not.toBe("attested")
		expect(binding.projection().attestedCount).toBe(0)
		expect(binding.projection().verifiedCount).toBe(0)

		// 5. the REAL production sink fed the abort-cause retention for this run.
		const snapshots = getSdkAbortCauseSnapshots()
		expect(snapshots.some((s) => s.identity.sessionId === sessionId && s.identity.runId === run.runId)).toBe(true)

		// 6. the REAL host resolver classifies the APPLIED terminal outcome of
		//    THIS execution occurrence.
		const resolution = resolvePauseCauseForWriter(RUNTIME_INTERRUPTION_WRITER, sessionId, run.runId)
		if (resolution?.cause !== "completion_hold_dead_end") {
			const matching = snapshots.filter((s) => s.identity.sessionId === sessionId)
			// biome-ignore lint/suspicious/noConsole: temporary diagnostic
			console.log(
				"R03-DIAG-SNAPSHOTS",
				JSON.stringify(
					matching.map((s) => ({
						identity: s.identity,
						status: s.status,
						attribution: s.attribution,
						events: s.events.map((e) => ({
							event: e.event,
							runId: (e as { runId?: string }).runId,
							keys: Object.keys(e.payload ?? {}),
						})),
					})),
					null,
					1,
				).slice(0, 4000),
			)
			console.log("R03-DIAG-RESOLUTION", JSON.stringify(resolution), "runId", run.runId)
			const { getModelBehaviorTraceRecords } = await import("../model-behavior-trace-runtime")
			console.log(
				"R03-DIAG-RECORDS",
				JSON.stringify(
					getModelBehaviorTraceRecords()
						.filter((record) => record.sessionId === sessionId)
						.map((record) => ({
							event: record.event,
							runId: record.runId,
							modelRequestId: record.modelRequestId,
							keys: Object.keys((record.payload ?? {}) as Record<string, unknown>),
						})),
				).slice(0, 3000),
			)
		}
		expect(resolution?.cause).toBe("completion_hold_dead_end")

		// 7. the REAL tracker commits the cause WITH the phase and the SAME
		//    owner / task / epoch identity.
		const EPOCH = 7
		const tracker = connectedTracker(sessionId)
		tracker.setWithWriter("streaming", undefined, {
			writerId: "task-start-init-task" as never,
			taskId: sessionId,
			epoch: EPOCH,
		})
		tracker.setWithWriter("resumable", undefined, {
			writerId: RUNTIME_INTERRUPTION_WRITER as never,
			taskId: sessionId,
			epoch: EPOCH,
			interruptionOccurrence: run.runId,
		})
		const turnState = tracker.get()
		expect(turnState.phase).toBe("resumable")
		expect(turnState.pauseReason?.cause).toBe("completion_hold_dead_end")
		expect(turnState.pauseReason?.seq).toBe(turnState.seq)
		expect(turnState.pauseReason?.taskId).toBe(sessionId)
		expect(turnState.pauseReason?.epoch).toBe(EPOCH)
		expect(turnState.pauseReason?.writerId).toBe(RUNTIME_INTERRUPTION_WRITER)
		expect(turnState.pauseReason?.sourceOccurrence).toBe(run.runId)

		// 8. BOTH REAL operator surfaces render the bounded label and NEVER the
		//    blocker prose.
		const header = taskHeaderPresentationStateLabel(undefined, turnState)
		const panel = pauseReasonPresentation(turnState.pauseReason)
		expect(header.label).toBe("Paused — completion blocked")
		expect(panel.label).toBe("Paused — completion blocked")
		expect(panel.detail).toBeUndefined()
		expect(header.live).toBe(false)
	})
})

describe("R03 E09 — request-only, wrong identity and wrong cause never produce the cause", () => {
	it("E09: requested-only, unknown/stale/foreign identity and wrong writer resolve to unavailable; operator interruption stays conclusive", async () => {
		const { sessionId, binding } = await operatorLedger("answer-only")
		const run = await runConnected({
			sessionId,
			binding,
			steps: [
				toolCallStep("block-root", () => ({
					operation: "report_blocker",
					itemId: "root",
					blockers: [BLOCKER],
					expectedRevision: binding.coordinator.engineeringRevisionValue(),
				})),
				finishStep(ANSWER),
			],
			maxIterations: 4,
		})
		expect(run.status).toBe("aborted")

		// A REQUEST-only / unknown occurrence resolves to unavailable.
		expect(resolvePauseCauseForWriter(RUNTIME_INTERRUPTION_WRITER, sessionId, "run-never-applied")?.cause).toBe("unavailable")
		// NO independent occurrence: chronology is not identity.
		expect(resolvePauseCauseForWriter(RUNTIME_INTERRUPTION_WRITER, sessionId, undefined)?.cause).toBe("unavailable")
		// A FOREIGN session's occurrence never resolves.
		expect(resolvePauseCauseForWriter(RUNTIME_INTERRUPTION_WRITER, "some-other-session", run.runId)?.cause).toBe(
			"unavailable",
		)
		// The retained applied stop never classifies under a different writer.
		// ACT-CLINEMM-OPD-02: the diagnosis is now TOTAL — an unrecognized
		// writer yields the explicit unrecognized-producer-token integrity
		// fault, and still NEVER the applied stop's completion-blocked cause.
		{
			const other = resolvePauseCauseForWriter("some-other-writer", sessionId, run.runId)
			expect(other?.cause).toBe("unavailable")
			expect(other?.diagnosis).toEqual({ kind: "integrity_fault", fault: "unrecognized_producer_token" })
			expect(other?.cause).not.toBe("completion_hold_dead_end")
			expect(other?.sourceOccurrence).toBeUndefined()
		}

		// The operator interruption writer remains conclusive on its own.
		expect(resolvePauseCauseForWriter("controller-cancel-task", sessionId)?.cause).toBe("operator_interruption")

		// Without an accepted interruption occurrence the tracker cannot
		// manufacture a cause: the committed phase carries the explicit
		// `unavailable` projection, never the completion-blocked label.
		const tracker = connectedTracker(sessionId)
		tracker.setWithWriter("resumable", undefined, {
			writerId: RUNTIME_INTERRUPTION_WRITER as never,
			taskId: sessionId,
			epoch: 3,
		})
		const unbound = tracker.get()
		expect(unbound.pauseReason?.cause).toBe("unavailable")
		// ACT-CLINEMM-OPD-02: negative attribution preserved (no cause, no
		// source occurrence) with the SPECIFIC integrity fault on the surface —
		// and still never the completion-blocked label.
		expect(unbound.pauseReason?.sourceOccurrence).toBeUndefined()
		expect(unbound.pauseReason?.diagnosis).toEqual({
			kind: "integrity_fault",
			fault: "missing_expected_occurrence",
		})
		expect(taskHeaderPresentationStateLabel(undefined, unbound).label).toBe(
			"Paused — diagnosis fault: no expected execution occurrence",
		)
	})
})
