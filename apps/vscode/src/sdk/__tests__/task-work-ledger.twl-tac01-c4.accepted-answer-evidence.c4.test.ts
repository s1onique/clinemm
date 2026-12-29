/**
 * ACT-CLINEMM-TWL-TAC-01-C4 (R02) — THE ACCEPTED-ANSWER OCCURRENCE EVIDENCE
 * AND THE LAWFUL SEMANTIC ANSWER SETTLEMENT BEFORE C10.
 *
 * THE DEFECT THIS WITNESSES (R02 RED)
 * -----------------------------------
 * A real, authorized, ROOT-ONLY answer-delivery task — the operator chose the
 * per-task scope `answer-only` on the real new-task request, the ledger holds
 * ONLY `root`, no machine child is committed and the model has NO file or
 * command tool — produced a nonempty accepted final answer, and the ONLY
 * lawful settlement route refused it:
 *   - `attest_completion` root, `evidenceRefs:["accepted-answer:<id>"]`
 *     -> `attestation_evidence_unresolved:root` (the evidence formats
 *        enumerated ONLY filesystem paths and `command-job:<jobId>`);
 *   - `attest_completion` root, `evidenceRefs:[]`
 *     -> `missing_required_argument:evidenceRefs`.
 * The host retained no carrier for the answer, so the completion gate held the
 * task open for ever. The confounds were excluded on the way in: the root WAS
 * authorized (`semantic_attestation_authorized`), there were ZERO outstanding
 * children, and the accepted candidate WAS observed — the failure was
 * exclusively missing accepted-answer reference support.
 *
 * REAL SEAMS DRIVEN HERE (nothing re-implemented, no helper arm)
 * -------------------------------------------------------------
 *   NewTaskRequest.task_scope="answer-only"          <-- operator surface
 *     -> newTask -> SdkTaskStartCoordinator.initTask  <-- real ingress
 *       -> VscodeSessionHost attach seam
 *         -> attachTaskWorkLedgerForStartedSession    <-- commits the typed
 *            answer-delivery ROOT condition             condition, host-side
 *   AgentRuntime (REAL) -> SDK tool dispatch (REAL) -> `task_work_ledger`
 *     -> runtime `assistant-message` event
 *       -> observeAcceptedAnswerRuntimeEvent           <-- candidate retention
 *         -> taskWorkLedgerCompletionGate              <-- the runtime's own
 *            (completion boundary) -> ACCEPTED occurrence   completion boundary
 *              -> `attest_completion` with `accepted-answer:<occurrenceId>`
 *                -> incumbent semantic settlement -> gate release (C10)
 *
 * The ONLY replaced boundary is model transport: a deterministic scripted
 * model. No file tool, no command tool, no host verification is used to
 * settle anything.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM (real host modules + real AgentRuntime,
 * scripted model transport). NOT LIVE inference.
 */

import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import type { ClineCoreStartInput } from "@cline/core"
import type { AgentModel, AgentModelEvent, AgentModelRequest } from "@cline/shared"
import { NewTaskRequest } from "@shared/proto/cline/task"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

type StartSeam = (input: ClineCoreStartInput) => Promise<ClineCoreStartInput>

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
import { SdkTaskStartCoordinator } from "../sdk-task-start-coordinator"
import { TaskOperationFence } from "../task-operation-fence"
import {
	confirmAcceptedAnswerAtCompletionBoundary,
	currentAcceptedAnswerOccurrence,
	forgetAllAcceptedAnswerOccurrencesForTesting,
	observeAcceptedAnswerRuntimeEvent,
	retainAnswerCandidateForSession,
	TWL_ANSWER_DELIVERY_CONDITION,
} from "../task-work-ledger/accepted-answer-occurrence"
import type { TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"
import {
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
	TASK_WORK_LEDGER_TOOL_NAME,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"
import { peekTaskApplicability } from "../task-work-ledger/task-applicability"
import { VscodeSessionHost } from "../vscode-session-host"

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
	"HTTP 201 Created means the request succeeded and a new resource was created; the Location header names it. " +
	"HTTP 204 No Content means the request succeeded and there is no body to return."
const PROMPT =
	"Explain the difference between HTTP status codes 200, 201 and 204. Do not inspect the repository or execute commands."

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

beforeEach(async () => {
	root = mkdtempSync(join(tmpdir(), "twl-tac01-c4-r02-"))
	mkdirSync(root, { recursive: true })
	for (const key of ENV_KEYS) envSnapshot[key] = process.env[key]

	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	delete process.env.CLINE_SESSION_DATA_DIR
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	process.env.CLINEMM_RUNTIME_PROFILE = "dogfood"
	// The completion-hold DEAD-END termination is R03's subject; this witness
	// observes the R02 evidence/settlement seam, so the hold re-prompts.
	process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "0"
	delete process.env.CLINEMM_TWL_TASK_SCOPE
	delete process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION
	delete process.env.CLINEMM_TWL_LOCAL_QUALIFICATION

	forgetAllAcceptedAnswerOccurrencesForTesting()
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
	forgetAllAcceptedAnswerOccurrencesForTesting()
	for (const key of ENV_KEYS) {
		const previous = envSnapshot[key]
		if (previous === undefined) delete process.env[key]
		else process.env[key] = previous
	}
	if (root.length > 0) rmSync(root, { recursive: true, force: true })
})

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

interface LedgerCallResult {
	readonly ok: boolean
	readonly disposition: string
	readonly reason?: string
	readonly unresolvedEvidenceRefs?: string[]
	readonly evidenceRefFormats?: string[]
	readonly itemState?: string | null
}

interface RuntimeRun {
	readonly ledgerResults: LedgerCallResult[]
	readonly holds: string[]
	readonly assistantMessages: Array<{ finishReason: string; textLength: number; toolCalls: number }>
	readonly status: string | null
	readonly errorText: string | null
	readonly outputLength: number
	readonly modelInvocations: number
}

/**
 * Drive the REAL `AgentRuntime` for a session with the REAL ledger tool as the
 * ONLY tool, the REAL completion gate, and the PRODUCTION accepted-answer
 * observation seam fed by the runtime's OWN events. Scripted model transport is
 * the only substituted boundary.
 */
async function runRuntime(input: {
	readonly sessionId: string
	readonly binding: TaskWorkLedgerSessionBinding
	readonly steps: Array<() => AgentModelEvent[]>
	readonly maxIterations?: number
}): Promise<RuntimeRun> {
	const ledgerResults: LedgerCallResult[] = []
	const holds: string[] = []
	const assistantMessages: Array<{ finishReason: string; textLength: number; toolCalls: number }> = []

	const ledgerTool = createTaskWorkLedgerTool(input.binding)
	// biome-ignore lint/suspicious/noExplicitAny: instrument dispatch only
	const originalExecute = (ledgerTool as any).execute.bind(ledgerTool)
	// biome-ignore lint/suspicious/noExplicitAny: see above
	;(ledgerTool as any).execute = async (argument: unknown) => {
		const output = await originalExecute(argument)
		try {
			const parsed = JSON.parse(JSON.stringify(output)) as Array<Record<string, unknown>>
			ledgerResults.push(parsed[0] as unknown as LedgerCallResult)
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
		completionPolicy: {
			completionGate: async (sid: string | undefined) => {
				const hold = await taskWorkLedgerCompletionGate(sid)
				if (typeof hold === "string") holds.push(hold)
				return hold
			},
		},
	})

	// THE PRODUCTION OBSERVATION SEAM, fed by the runtime's OWN events.
	// biome-ignore lint/suspicious/noExplicitAny: the runtime listener is structurally typed
	;(runtime as any).subscribe((event: unknown) => observeAcceptedAnswerRuntimeEvent(input.sessionId, event as never))
	// biome-ignore lint/suspicious/noExplicitAny: the runtime's own event hook list
	runtime.hooks.onEvent.push(
		(event: { type?: string; finishReason?: string; message?: { content?: Array<{ type?: string; text?: string }> } }) => {
			if (event.type !== "assistant-message") return
			const content = event.message?.content ?? []
			assistantMessages.push({
				finishReason: String(event.finishReason),
				textLength: content
					.filter((part) => part.type === "text")
					.map((part) => part.text ?? "")
					.join("").length,
				toolCalls: content.filter((part) => part.type === "tool-call").length,
			})
		},
	)

	let result: { status?: string; error?: unknown; outputText?: string } | null = null
	try {
		// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry point
		result = await (runtime as any).run(PROMPT)
	} catch (error) {
		result = { status: "threw", error }
	}

	return {
		ledgerResults,
		holds,
		assistantMessages,
		status: typeof result?.status === "string" ? result.status : null,
		errorText: result?.error instanceof Error ? result.error.message : result?.error == null ? null : String(result.error),
		outputLength: result?.outputText?.length ?? 0,
		modelInvocations: model.requests.length,
	}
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

function directLedgerTool(binding: TaskWorkLedgerSessionBinding) {
	const tool = createTaskWorkLedgerTool(binding)
	return async (input: Record<string, unknown>): Promise<LedgerCallResult> => {
		// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
		const output = (await (tool as any).execute(input)) as Array<Record<string, unknown>>
		return output[0] as unknown as LedgerCallResult
	}
}

const ANSWER_DELIVERY_ACCOUNT =
	"The operator's question about HTTP 200/201/204 was answered in the delivered final answer; the answer is the completed work of this task."

describe("R02 GREEN — an authorized answer-only task settles its root from the host's accepted answer", () => {
	it("GREEN-1: real ingress + real runtime + accepted-answer ref -> semantic root settlement -> C10 release -> completed", async () => {
		const { sessionId, binding } = await operatorLedger("answer-only")

		// THE TASK IS LEGALLY AUTHORIZED: positive answer-delivery scope, root
		// only, zero mandatory machine children, semantic attestation policy.
		expect(peekTaskApplicability(sessionId)?.kind).toBe("ANSWER_ONLY")
		expect(peekTaskApplicability(sessionId)?.source).toBe("operator_task_scope")
		const before = binding.coordinator.model()
		expect(before.items.map((item) => item.itemId)).toEqual(["root"])
		expect(before.items.filter((item) => item.assuranceRequirement === "executable_verification")).toEqual([])
		expect(before.completionPolicy).toBe("semantic_attestation_authorized")
		expect(before.items.find((item) => item.itemId === "root")?.verificationCondition).toBe(TWL_ANSWER_DELIVERY_CONDITION)

		const run = await runRuntime({
			sessionId,
			binding,
			steps: [
				// 1. the accepted answer — the ONLY tool available is the ledger.
				finishStep(ANSWER),
				// 2. the model cites the occurrence the host published with the hold.
				toolCallStep("att-root", () => {
					const occurrence = currentAcceptedAnswerOccurrence(sessionId)
					if (occurrence === null) throw new Error("the host retained no accepted-answer occurrence")
					return {
						operation: "attest_completion",
						itemId: "root",
						account: ANSWER_DELIVERY_ACCOUNT,
						evidenceRefs: [`accepted-answer:${occurrence.occurrenceId}`],
						expectedRevision: binding.coordinator.engineeringRevisionValue(),
					}
				}),
				// 3. the next completion attempt: the gate must release.
				finishStep(ANSWER),
			],
			maxIterations: 6,
		})

		// The runtime's own accepted answer was recorded.
		expect(run.assistantMessages[0]?.finishReason).toBe("stop")
		expect(run.assistantMessages[0]?.textLength).toBeGreaterThan(0)
		expect(run.assistantMessages[0]?.toolCalls).toBe(0)
		// The hold published the EXACT accepted-answer reference.
		expect(run.holds.length).toBeGreaterThan(0)
		expect(run.holds[0]).toContain("accepted-answer:answer-")

		// The semantic root settlement COMMITTED on that reference alone.
		expect(run.ledgerResults[0]?.disposition).toBe("committed")
		// ... and the gate released: the runtime completed.
		expect(run.status).toBe("completed")

		const ledger = binding.coordinator.model()
		expect(ledger.items.find((item) => item.itemId === "root")?.state).toBe("attested")
		expect(ledger.status.kind).toBe("terminal")
		expect(ledger.status.disposition).toBe("completed")
		// A semantic attestation is NOT host verification.
		expect(binding.projection().verifiedCount).toBe(0)
		expect(binding.projection().attestedCount).toBe(1)

		// The completion is PERSISTED on the exact same subject.
		const { resolveSessionDataDir } = await import("@cline/shared/storage")
		const durable = new SidecarTWLSnapshotStore(resolveSessionDataDir()).read(sessionId)
		expect(durable?.status.kind).toBe("terminal")
		expect(durable?.status.disposition).toBe("completed")
		expect(durable?.revision).toBe(ledger.revision)
		expect(durable?.items.find((item) => item.itemId === "root")?.attestations.length).toBe(1)
	})
})

describe("R02 E07 — invalid references, unaccepted candidates and other conditions are refused", () => {
	it("NEG-1: an unknown/forged occurrence id does not resolve; the refusal names the formats", async () => {
		const { binding } = await operatorLedger("answer-only")
		const call = directLedgerTool(binding)
		const refused = await call({
			operation: "attest_completion",
			itemId: "root",
			account: ANSWER_DELIVERY_ACCOUNT,
			evidenceRefs: ["accepted-answer:answer-1-deadbeefdeadbeef"],
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
		})
		expect(refused.disposition).toBe("refused")
		expect(refused.reason).toBe("attestation_evidence_unresolved:root")
		expect(refused.unresolvedEvidenceRefs).toEqual(["accepted-answer:answer-1-deadbeefdeadbeef"])
		expect(refused.evidenceRefFormats?.some((format) => format.includes("accepted-answer"))).toBe(true)
		expect(binding.coordinator.model().items.find((item) => item.itemId === "root")?.state).not.toBe("attested")
	})

	it("NEG-2: an empty evidenceRefs array is refused — there is no empty-evidence fallback", async () => {
		const { binding } = await operatorLedger("answer-only")
		const call = directLedgerTool(binding)
		const refused = await call({
			operation: "attest_completion",
			itemId: "root",
			account: "The answer was delivered.",
			evidenceRefs: [],
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
		})
		expect(refused.disposition).toBe("refused")
		expect(refused.reason).toBe("missing_required_argument:evidenceRefs")
	})

	it("NEG-3: candidate adjudication rejects blank/truncated/error/tool-carrying/unaccepted messages and promotes only at the completion boundary", () => {
		const sessionId = "SESSION-R02-ADJUDICATION"
		const retain = (overrides: Partial<Parameters<typeof retainAnswerCandidateForSession>[0]>) =>
			retainAnswerCandidateForSession({
				sessionId,
				runId: "run-1",
				iteration: 1,
				finishReason: "stop",
				text: ANSWER,
				hasToolCall: false,
				...overrides,
			})

		// blank answer
		retain({ text: "   " })
		expect(confirmAcceptedAnswerAtCompletionBoundary(sessionId)).toBeNull()
		// truncated
		retain({ finishReason: "max-tokens" })
		expect(confirmAcceptedAnswerAtCompletionBoundary(sessionId)).toBeNull()
		// error
		retain({ finishReason: "error" })
		expect(confirmAcceptedAnswerAtCompletionBoundary(sessionId)).toBeNull()
		// unaccepted finish reason
		retain({ finishReason: "tool-calls" })
		expect(confirmAcceptedAnswerAtCompletionBoundary(sessionId)).toBeNull()
		// tool-carrying message that ALSO carries text is not a final answer
		retain({ hasToolCall: true })
		expect(confirmAcceptedAnswerAtCompletionBoundary(sessionId)).toBeNull()
		expect(currentAcceptedAnswerOccurrence(sessionId)).toBeNull()

		// A retained candidate is NOT citable until the runtime's own completion
		// boundary promotes it (an interrupted/steered turn never reaches it).
		retain({})
		expect(currentAcceptedAnswerOccurrence(sessionId)).toBeNull()
		const first = confirmAcceptedAnswerAtCompletionBoundary(sessionId)
		expect(first?.occurrenceId).toMatch(/^answer-1-[0-9a-f]{16}$/)
		expect(first?.finishReason).toBe("stop")
		expect(first?.textLength).toBe(ANSWER.length)

		// A later accepted answer SUPERSEDES the earlier occurrence.
		retain({ iteration: 2, text: `${ANSWER} (second)` })
		const second = confirmAcceptedAnswerAtCompletionBoundary(sessionId)
		expect(second?.occurrenceId).not.toBe(first?.occurrenceId)
		expect(currentAcceptedAnswerOccurrence(sessionId)?.occurrenceId).toBe(second?.occurrenceId)
		// consulting the boundary again without a new message keeps it current
		expect(confirmAcceptedAnswerAtCompletionBoundary(sessionId)?.occurrenceId).toBe(second?.occurrenceId)
	})

	it("NEG-4: a blank answer in the REAL runtime leaves no accepted occurrence, so a guessed ref cannot settle", async () => {
		const { sessionId, binding } = await operatorLedger("answer-only")
		const run = await runRuntime({
			sessionId,
			binding,
			steps: [
				finishStep("   "),
				toolCallStep("att-guessed", () => ({
					operation: "attest_completion",
					itemId: "root",
					account: ANSWER_DELIVERY_ACCOUNT,
					evidenceRefs: ["accepted-answer:answer-1-0000000000000000"],
					expectedRevision: binding.coordinator.engineeringRevisionValue(),
				})),
				finishStep(ANSWER),
			],
			maxIterations: 4,
		})
		expect(run.ledgerResults[0]?.disposition).toBe("refused")
		expect(run.ledgerResults[0]?.reason).toBe("attestation_evidence_unresolved:root")
		expect(binding.coordinator.model().items.find((item) => item.itemId === "root")?.state).not.toBe("attested")
	})

	it("NEG-5: a SUPERSEDED accepted answer stops resolving while the CURRENT one settles and releases the gate", async () => {
		const { sessionId, binding } = await operatorLedger("answer-only")
		let superseded: string | null = null
		const run = await runRuntime({
			sessionId,
			binding,
			steps: [
				finishStep(ANSWER),
				() => {
					superseded = currentAcceptedAnswerOccurrence(sessionId)?.occurrenceId ?? null
					return finishStep(`${ANSWER} Revised.`)()
				},
				toolCallStep("att-superseded", () => ({
					operation: "attest_completion",
					itemId: "root",
					account: ANSWER_DELIVERY_ACCOUNT,
					evidenceRefs: [`accepted-answer:${superseded}`],
					expectedRevision: binding.coordinator.engineeringRevisionValue(),
				})),
				toolCallStep("att-current", () => ({
					operation: "attest_completion",
					itemId: "root",
					account: ANSWER_DELIVERY_ACCOUNT,
					evidenceRefs: [`accepted-answer:${currentAcceptedAnswerOccurrence(sessionId)?.occurrenceId}`],
					expectedRevision: binding.coordinator.engineeringRevisionValue(),
				})),
				finishStep(ANSWER),
			],
			maxIterations: 6,
		})
		expect(superseded).not.toBeNull()
		expect(run.ledgerResults[0]?.disposition).toBe("refused")
		expect(run.ledgerResults[0]?.reason).toBe("attestation_evidence_unresolved:root")
		expect(run.ledgerResults[1]?.disposition).toBe("committed")
		expect(run.status).toBe("completed")
		expect(currentAcceptedAnswerOccurrence(sessionId)?.occurrenceId).not.toBe(superseded)
	})
})

describe("R02 E07 — ownership, condition and dependency fences", () => {
	it("NEG-6: a FOREIGN session's accepted occurrence never resolves; disposal forgets the owner's", async () => {
		const owner = await operatorLedger("answer-only")
		const other = await operatorLedger("answer-only")
		const run = await runRuntime({
			sessionId: owner.sessionId,
			binding: owner.binding,
			steps: [finishStep(ANSWER), finishStep(ANSWER)],
			maxIterations: 2,
		})
		// The owner DOES hold a current accepted occurrence (the gate held it open).
		const occurrence = currentAcceptedAnswerOccurrence(owner.sessionId)
		expect(occurrence).not.toBeNull()
		expect(run.holds.length).toBeGreaterThan(0)

		// The OTHER session citing the owner's occurrence id resolves to nothing.
		const refused = await directLedgerTool(other.binding)({
			operation: "attest_completion",
			itemId: "root",
			account: ANSWER_DELIVERY_ACCOUNT,
			evidenceRefs: [`accepted-answer:${occurrence?.occurrenceId}`],
			expectedRevision: other.binding.coordinator.engineeringRevisionValue(),
		})
		expect(refused.disposition).toBe("refused")
		expect(refused.reason).toBe("attestation_evidence_unresolved:root")
		expect(currentAcceptedAnswerOccurrence(other.sessionId)).toBeNull()

		// Disposal releases the retained occurrence: a freed session is not citable.
		disposeTaskWorkLedgerBinding(owner.sessionId)
		expect(currentAcceptedAnswerOccurrence(owner.sessionId)).toBeNull()
	})

	it("NEG-7: an UNESTABLISHED task keeps its own condition — an accepted answer is NOT settlement evidence", async () => {
		const { sessionId, binding } = await operatorLedger(undefined)
		expect(peekTaskApplicability(sessionId)?.kind).toBe("UNESTABLISHED")
		const rootBefore = binding.coordinator.model().items.find((item) => item.itemId === "root")
		expect(rootBefore?.verificationCondition ?? null).not.toBe(TWL_ANSWER_DELIVERY_CONDITION)

		const run = await runRuntime({
			sessionId,
			binding,
			steps: [
				finishStep(ANSWER),
				toolCallStep("att-unestablished", () => ({
					operation: "attest_completion",
					itemId: "root",
					account: ANSWER_DELIVERY_ACCOUNT,
					evidenceRefs: [`accepted-answer:${currentAcceptedAnswerOccurrence(sessionId)?.occurrenceId}`],
					expectedRevision: binding.coordinator.engineeringRevisionValue(),
				})),
				finishStep(ANSWER),
			],
			maxIterations: 4,
		})
		// The occurrence EXISTS — the refusal is about the CONDITION, not the carrier.
		expect(currentAcceptedAnswerOccurrence(sessionId)).not.toBeNull()
		expect(run.ledgerResults[0]?.disposition).toBe("refused")
		expect(run.ledgerResults[0]?.reason).toBe("attestation_evidence_unresolved:root")
		expect(binding.coordinator.model().items.find((item) => item.itemId === "root")?.state).not.toBe("attested")
	})

	it("NEG-8: a READ_ONLY task likewise cannot settle from the transcript", async () => {
		const { sessionId, binding } = await operatorLedger("read-only")
		expect(peekTaskApplicability(sessionId)?.kind).toBe("READ_ONLY")
		const run = await runRuntime({
			sessionId,
			binding,
			steps: [
				finishStep(ANSWER),
				toolCallStep("att-readonly", () => ({
					operation: "attest_completion",
					itemId: "root",
					account: ANSWER_DELIVERY_ACCOUNT,
					evidenceRefs: [`accepted-answer:${currentAcceptedAnswerOccurrence(sessionId)?.occurrenceId}`],
					expectedRevision: binding.coordinator.engineeringRevisionValue(),
				})),
				finishStep(ANSWER),
			],
			maxIterations: 4,
		})
		expect(run.ledgerResults[0]?.disposition).toBe("refused")
		expect(run.ledgerResults[0]?.reason).toBe("attestation_evidence_unresolved:root")
		expect(binding.coordinator.model().items.find((item) => item.itemId === "root")?.state).not.toBe("attested")
	})

	it("NEG-9: the accepted answer cannot settle the root while a mandatory child is unresolved", async () => {
		const { sessionId, binding } = await operatorLedger("answer-only")
		const run = await runRuntime({
			sessionId,
			binding,
			steps: [
				finishStep(ANSWER),
				toolCallStep("child", () => ({
					operation: "propose_breakdown",
					parentItemId: "root",
					expectedRevision: binding.coordinator.engineeringRevisionValue(),
					items: [
						{
							itemId: "child-note",
							title: "an unresolved semantic child",
							verificationCondition: "the follow-up question is answered",
						},
					],
				})),
				toolCallStep("att-with-child", () => ({
					operation: "attest_completion",
					itemId: "root",
					account: ANSWER_DELIVERY_ACCOUNT,
					evidenceRefs: [`accepted-answer:${currentAcceptedAnswerOccurrence(sessionId)?.occurrenceId}`],
					expectedRevision: binding.coordinator.engineeringRevisionValue(),
				})),
				finishStep(ANSWER),
			],
			maxIterations: 5,
		})
		expect(run.ledgerResults[0]?.disposition).toBe("committed")
		expect(run.ledgerResults[1]?.disposition).toBe("refused")
		expect(run.ledgerResults[1]?.reason).toBe("unresolved_children:root")
		expect(run.status).not.toBe("completed")
		const ledger = binding.coordinator.model()
		expect(ledger.items.find((item) => item.itemId === "root")?.state).not.toBe("attested")
		expect(ledger.items.find((item) => item.itemId === "child-note")?.state).not.toBe("attested")
	})
})
