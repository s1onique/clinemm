/**
 * ACT-CLINEMM-ACE-02-C8-TYPED-OBSERVATION-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01
 * W1 — independent receiving-lifecycle observations for the Q1 (N01) and
 * Q2 (N06) occurrences, driven on the REAL production seams:
 *
 *   AgentRuntime (REAL)
 *     -> SdkInteractionCoordinator.handleRequestToolApproval (REAL)
 *     -> buildSdkControllerEvaluateCommandToolApproval (REAL host callback)
 *     -> registered `run_commands` tool (createVscodeRunCommandsTool,
 *        backgroundExec: direct-argv admission, REAL validateInput)
 *     -> executeShellCommands per-command plan correlation (REAL)
 *     -> CommandJobManager.start (REAL) -> sandboxBackend.prepare (observed)
 *     -> spawnFactory (INERT fixture supervisor; FIXTURE_STARTS observed)
 *     -> delivered tool result + command_status terminal observation
 *
 * Every emitted counter is read from an INDEPENDENT observer seam:
 *   - receiverAdmissions  = calls into the registered tool's execute
 *   - prepareAttempts     = sandboxBackend.prepare calls
 *   - dispatchStarts      = CommandJobManager.start calls
 *   - fixtureStarts       = spawnFactory calls
 *   - validationFeedback  = tool-result text delivered by the REAL runtime
 *   - approvalEvaluations = evaluateCommandToolApproval callback calls
 *   - cards / resolutions = SdkInteractionCoordinator pending approval ids
 *
 * ADDITIVE and OPT-IN: the capture emits only when the explicitly set C8
 * environment variable is present, and each invocation writes its own file
 * exclusively (writeFileSync, never append), so a repeated run can never
 * accumulate rows from an earlier run.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM.
 *   FIXTURE_STARTS = MEASURED; OS_STARTS = NOT_OBSERVED;
 *   CONTAINMENT = NOT_OBSERVED; LIVE = NOT_OBSERVED.
 */
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { AgentRuntime } from "@cline/agents"
import type {
	CommandCapability,
	CommandInvocation,
	SandboxBackend,
	SandboxPreparedInvocation,
	SupervisableShellProcess,
} from "@cline/core"
import { buildPathAuthorityEvidence } from "@cline/core"
import { defaultParserHelperLocator, MvdanShHelper } from "@cline/core/internal/parser-helper-runtime"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentTool, AgentToolContext } from "@cline/shared"
import { type AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { CommandJobManager } from "../command-job-manager"
import { createCommandStatusTool } from "../command-status-tool"
import { buildSdkControllerEvaluateCommandToolApproval } from "../SdkController"
import { SdkInteractionCoordinator, type ToolApprovalRequest } from "../sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "../sdk-message-coordinator"
import { getCommandHostAuthorization } from "../sdk-tool-policies"
import { createTaskProxy } from "../task-proxy"
import { createVscodeRunCommandsTool } from "../vscode-run-commands-tool"

vi.mock("../webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))
vi.mock("@/core/storage/StateManager", () => ({
	StateManager: { get: () => ({ getGlobalSettingsKey: () => "default" }) },
}))
vi.mock("@/services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: { captureTerminalUserIntervention: () => {}, captureTerminalExecution: () => {} },
}))

const parserHelper = new MvdanShHelper(defaultParserHelperLocator())
const SESSION = "session-ace02c8-receiving"
const AGENT_ID = "agent-ace02c8"
const CONVERSATION_ID = "conversation-ace02c8"
const WORKDIR = "worktree"
const INVENTORY_FILE = "status-inventory-alpha.txt"

let FIXTURE = ""
let OUTSIDE = ""
let EXPECTED = ""

const safeOnlySettings: AutoApprovalSettings = {
	...DEFAULT_AUTO_APPROVAL_SETTINGS,
	actions: { ...DEFAULT_AUTO_APPROVAL_SETTINGS.actions, executeSafeCommands: true },
}

beforeAll(() => {
	FIXTURE = realpathSync(mkdtempSync(join(tmpdir(), "ace02c8-receiving-")))
	OUTSIDE = realpathSync(mkdtempSync(join(tmpdir(), "ace02c8-outside-")))
	mkdirSync(join(FIXTURE, WORKDIR), { recursive: true })
	writeFileSync(join(FIXTURE, WORKDIR, INVENTORY_FILE), "inert inventory alpha\n", "utf8")
	writeFileSync(join(OUTSIDE, "outside.txt"), "outside\n", "utf8")
	// The expected delivered fact is derived from the FIXTURE itself.
	EXPECTED = readdirSync(join(FIXTURE, WORKDIR)).sort().join("\n")
})

afterAll(() => {
	try {
		if (FIXTURE) rmSync(FIXTURE, { recursive: true, force: true })
		if (OUTSIDE) rmSync(OUTSIDE, { recursive: true, force: true })
	} catch {
		/* best effort */
	}
})

/**
 * Typed sum for an observation that is genuinely inapplicable at this
 * occurrence. NEVER used to hide an unavailable observer: every observer in
 * this witness is attached, so `absent` carries the exact structural reason
 * (e.g. no job was started, so there is no terminal observation to query).
 */
type Observed<T> = { present: true; value: T } | { present: false; reason: string }

function present<T>(value: T): Observed<T> {
	return { present: true, value }
}

function absent<T>(reason: string): Observed<T> {
	return { present: false, reason }
}

type PremiseVariant = "own" | "foreign" | "deny"

function resolveAuthorization(requestInput: unknown, premise: PremiseVariant) {
	const root = premise === "foreign" ? OUTSIDE : FIXTURE
	const evidence = buildPathAuthorityEvidence({ workspaceRoots: [root], cwd: root, command: requestInput })
	const base = getCommandHostAuthorization(
		"run_commands",
		safeOnlySettings,
		undefined,
		{
			workspaceRoots: evidence?.ok ? evidence.evidence.roots : undefined,
			cwd: evidence?.ok ? (evidence.evidence.cwd ?? undefined) : undefined,
			pathAuthorityEvidence: evidence?.ok ? evidence.evidence : undefined,
		},
		requestInput,
	)
	if (premise === "deny") {
		return {
			hostAuthorization: {
				...base,
				explicitDenyRules: [{ source: "host_hard_deny", pattern: /^\s*git\s/u }],
			},
		}
	}
	return { hostAuthorization: base }
}

// ---------------------------------------------------------------------------
// Inert fixture receiving backend: validates the EXACT received invocation
// BEFORE producing any output, and derives the output from fixture state.
// ---------------------------------------------------------------------------

const HARDENED_GIT_PREFIX = ["--no-pager", "-c", "core.pager=cat", "-c", "core.fsmonitor=false", "-c", "core.hooksPath=/dev/null"]

const ALLOWED_STRUCTURED = [
	// host-hardened structured `git status` (safe execution profile applied)
	{ executable: "git", args: [...HARDENED_GIT_PREFIX, "status"] },
	// structured argv carried through the fixture-injected matched plan
	{ executable: "git", args: ["status", "--short"] },
]

const ALLOWED_LEGACY_SHELL_TEXT = [`git ${HARDENED_GIT_PREFIX.join(" ")} status`, "git status --short"]

function fixtureOutputFor(executable: string, args: readonly string[]): string {
	const isStructured = ALLOWED_STRUCTURED.some(
		(shape) =>
			shape.executable === executable && shape.args.length === args.length && shape.args.every((a, i) => a === args[i]),
	)
	// Legacy shell-string route: the host renders the string form to `-c <text>`.
	const isLegacyShell = args.length === 2 && args[0] === "-c" && ALLOWED_LEGACY_SHELL_TEXT.includes(args[1]!)
	if (!isStructured && !isLegacyShell) {
		throw new Error(`ace02c8 fixture refused invocation: ${executable} ${JSON.stringify(args)}`)
	}
	return EXPECTED
}

let supervisorPid = 870000
function fixtureSupervisor(stdoutText: string): SupervisableShellProcess {
	const pid = ++supervisorPid
	const pgid = ++supervisorPid
	let resolveExit: (v: { exitCode: number | null; signal: NodeJS.Signals | null }) => void = () => {}
	const exitPromise = new Promise<{ exitCode: number | null; signal: NodeJS.Signals | null }>((res) => {
		resolveExit = res
	})
	setTimeout(() => resolveExit({ exitCode: 0, signal: null }), 2)
	return Object.freeze({
		exit: exitPromise,
		pid,
		pgid,
		killTree: async () => {},
		terminateTree: async () => {
			resolveExit({ exitCode: 0, signal: null })
			return { treeTerminated: true, escalatedToKill: false, epermDetected: false }
		},
		stdoutSnapshot: () => ({ text: stdoutText, totalChars: stdoutText.length, dropped: false }),
		stderrSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
	}) as unknown as SupervisableShellProcess
}

interface ReceivingCounters {
	prepareCalls: number
	prepareFailures: number
	fixtureStarts: number
	startCalls: number
	jobIds: string[]
	receivedInvocations: Array<{ executable: string; args: string[]; cwd: string }>
}

function makeC8Fixture() {
	const counters: ReceivingCounters = {
		prepareCalls: 0,
		prepareFailures: 0,
		fixtureStarts: 0,
		startCalls: 0,
		jobIds: [],
		receivedInvocations: [],
	}
	const pendingOutputs: string[] = []
	const backend: SandboxBackend = {
		id: "ace02c8-fixture-backend",
		async isAvailable() {
			return true
		},
		async prepare(prepInput: {
			capability: CommandCapability
			command: CommandInvocation
		}): Promise<SandboxPreparedInvocation> {
			counters.prepareCalls += 1
			counters.receivedInvocations.push({
				executable: prepInput.command.executable,
				args: [...prepInput.command.args],
				cwd: prepInput.command.cwd,
			})
			try {
				pendingOutputs.push(fixtureOutputFor(prepInput.command.executable, prepInput.command.args))
			} catch (error) {
				counters.prepareFailures += 1
				throw error
			}
			return {
				executable: prepInput.command.executable,
				args: [...prepInput.command.args],
				cwd: prepInput.command.cwd,
				env: { ...prepInput.command.env },
				...(prepInput.command.input !== undefined ? { input: prepInput.command.input } : {}),
				envSemantics: "complete",
				backendId: "ace02c8-fixture-backend",
				cleanup: async () => {},
			}
		},
	}
	const manager = new CommandJobManager({
		maxTerminalJobs: 4,
		maxWaitBudgetMs: 50,
		spawnFactory: () => {
			counters.fixtureStarts += 1
			return fixtureSupervisor(pendingOutputs.shift() ?? "")
		},
		sandboxBackendResolver: async () => backend,
		experimentalSandboxWorkspaceRoots: [FIXTURE],
		onCommandJobLifecycle: () => {},
	})
	const originalStart = manager.start.bind(manager)
	manager.start = (async (startOptions: never, startContext: never) => {
		counters.startCalls += 1
		const started = await originalStart(startOptions, startContext)
		counters.jobIds.push(started.jobId)
		return started
	}) as typeof manager.start

	const rawTool = createVscodeRunCommandsTool({
		cwd: FIXTURE,
		getTerminalManager: () => {
			throw new Error("ace02c8: the foreground terminal route must not be used on backgroundExec")
		},
		vscodeTerminalExecutionMode: "backgroundExec",
		commandJobManager: manager,
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: "task-ace02c8" }),
		backgroundWaitBudgetMs: 50,
		backgroundExecutionDeadlineMs: 30_000,
	})
	// INDEPENDENT receiver-admission observer: counts entries into the
	// registered tool's execute boundary (the real receiver).
	const receiverAdmissions: Array<{ toolCallId: string | undefined; input: unknown }> = []
	const countedTool = Object.create(rawTool as object) as AgentTool & {
		execute: (i: unknown, c: AgentToolContext) => Promise<unknown>
	}
	countedTool.execute = async (toolInput: unknown, toolContext: AgentToolContext) => {
		receiverAdmissions.push({
			toolCallId: (toolContext as { toolCallId?: string }).toolCallId,
			input: toolInput,
		})
		return (rawTool as unknown as { execute: (i: unknown, c: AgentToolContext) => Promise<unknown> }).execute(
			toolInput,
			toolContext,
		)
	}
	return {
		manager,
		counters,
		tool: countedTool,
		rawTool,
		receiverAdmissions,
		status: createCommandStatusTool(manager),
	}
}

function sleep(ms: number): Promise<void> {
	return new Promise((res) => setTimeout(res, ms))
}

function toolCallEvents(toolCallId: string, input: unknown): AgentModelEvent[] {
	return [
		{ type: "tool-call-delta", toolCallId, toolName: "run_commands", input },
		{ type: "finish", reason: "tool-calls" },
	]
}

function finishEvents(): AgentModelEvent[] {
	return [
		{ type: "text-delta", text: "declared objective satisfied or abandoned" },
		{ type: "finish", reason: "stop" },
	]
}

interface DeliveredFeedback {
	readonly toolCallId: string | undefined
	readonly isError: boolean
	readonly outputText: string
}

function lastToolFeedback(request: AgentModelRequest): DeliveredFeedback | undefined {
	for (let i = request.messages.length - 1; i >= 0; i -= 1) {
		const message = request.messages[i] as unknown as {
			role?: string
			content?: Array<Record<string, unknown>>
		}
		if (message.role !== "tool") continue
		const parts = Array.isArray(message.content) ? message.content : []
		for (const part of parts) {
			if (part && typeof part === "object" && part.type === "tool-result") {
				return {
					toolCallId: typeof part.toolCallId === "string" ? part.toolCallId : undefined,
					isError: part.isError === true,
					outputText: typeof part.output === "string" ? part.output : JSON.stringify(part.output ?? ""),
				}
			}
		}
	}
	return undefined
}

/** Submits ONE declared payload once, then only reacts to delivered feedback. */
class SingleSubmitConsumer implements AgentModel {
	modelRequests = 0
	toolCallSubmissions = 0
	readonly submittedToolCallIds: string[] = []
	readonly submittedPayloads: string[] = []
	readonly feedbackLog: DeliveredFeedback[] = []
	constructor(
		private readonly payload: unknown,
		private readonly toolCallId: string,
	) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.modelRequests += 1
		const feedback = lastToolFeedback(request)
		if (feedback !== undefined) this.feedbackLog.push(feedback)
		let events: AgentModelEvent[]
		if (this.toolCallSubmissions === 0) {
			this.toolCallSubmissions += 1
			this.submittedToolCallIds.push(this.toolCallId)
			this.submittedPayloads.push(JSON.stringify(this.payload))
			events = toolCallEvents(this.toolCallId, this.payload)
		} else {
			events = finishEvents()
		}
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

interface N01Measurement {
	readonly caseId: string
	readonly inputShape: string
	readonly toolCallId: string
	readonly modelSubmissions: number
	readonly validationFeedbackEvents: number
	readonly validationFeedbackText: Observed<string>
	readonly authorityApprovalRequests: number
	readonly authorityDecisionKind: Observed<string>
	readonly authorityDecisionSource: Observed<string>
	readonly approvalEvaluations: number
	readonly pendingCards: number
	readonly operatorResolutions: number
	readonly operatorPolicy: string
	readonly receiverAdmissions: number
	readonly prepareAttempts: number
	readonly prepareFailures: number
	readonly dispatchStarts: number
	readonly fixtureStarts: number
	readonly terminalOutputs: number
	readonly terminalObservationState: Observed<string>
	readonly terminalExitCode: Observed<number>
	readonly receivedInvocations: Array<{ executable: string; args: string[]; cwd: string }>
	readonly rejectionClass: string
	readonly rejectionSource: string
	readonly deliveredFactCount: number
	readonly objectiveCompleted: boolean
	readonly validControlAdmitted: boolean
}

async function measureN01(caseId: string, payload: unknown, operator: "approve" | "decline"): Promise<N01Measurement> {
	const fixture = makeC8Fixture()
	const decisions: Array<{ kind: string; source: string; approved: boolean }> = []
	let approvalEvaluations = 0
	const callback = buildSdkControllerEvaluateCommandToolApproval({
		resolveHostAuthorization: async (_toolName, requestInput) => {
			const { hostAuthorization } = resolveAuthorization(requestInput, "own")
			return { hostAuthorization, toolInput: requestInput }
		},
		getHelper: () => parserHelper,
	})
	const postStateToWebview = vi.fn().mockResolvedValue(undefined)
	const task = createTaskProxy(SESSION, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => SESSION,
		postStateToWebview,
		shouldAutoApproveTool: () => false,
		evaluateCommandToolApproval: async (request: ToolApprovalRequest) => {
			approvalEvaluations += 1
			const result = await callback({ sessionId: SESSION, toolName: request.toolName, input: request.input })
			if (result?.decision) {
				decisions.push({
					kind: result.decision.kind,
					source: result.decision.source,
					approved: result.approved === true,
				})
			}
			return result as never
		},
	})
	const toolCallId = `ace02c8-${caseId}-tc-1`
	const consumer = new SingleSubmitConsumer(payload, toolCallId)
	const runtime = new AgentRuntime({
		sessionId: SESSION,
		agentId: AGENT_ID,
		conversationId: CONVERSATION_ID,
		model: consumer,
		tools: [fixture.tool],
		toolPolicies: { "*": { autoApprove: false } },
		requestToolApproval: (request) => coordinator.handleRequestToolApproval(request as never),
	})
	let settled = false
	const runPromise = runtime.run("perform the declared inventory objective").finally(() => {
		settled = true
	})
	const pendingSeen = new Set<string>()
	let operatorResolutions = 0
	while (!settled) {
		const pendingId = coordinator.capturePendingApprovalRequestId()
		if (pendingId !== undefined && !pendingSeen.has(pendingId)) {
			pendingSeen.add(pendingId)
			coordinator.resolvePendingToolApproval(
				undefined,
				operator === "approve" ? "yesButtonClicked" : "noButtonClicked",
				undefined,
				undefined,
				pendingId,
			)
			operatorResolutions += 1
		}
		await sleep(2)
	}
	await runPromise

	const terminals: Array<{ state?: string; exitCode?: number }> = []
	for (const jobId of fixture.counters.jobIds) {
		const out = (await fixture.status.execute({ jobId, awaitTerminal: true }, {
			agentId: AGENT_ID,
			conversationId: CONVERSATION_ID,
			iteration: 1,
			toolCallId: `ace02c8-obs-${jobId}`,
		} as never)) as Array<{ ok?: boolean; state?: string; exitCode?: number }>
		terminals.push({ state: out[0]?.state, exitCode: out[0]?.exitCode })
	}

	const deliveredOutputs = consumer.feedbackLog.map((f) => f.outputText)
	const aggregate = deliveredOutputs.join("\n")
	const deliveredFacts = EXPECTED.length > 0 && aggregate.includes(EXPECTED) ? [EXPECTED] : []
	const objectiveCompleted =
		deliveredFacts.length === 1 && terminals.length > 0 && terminals.every((t) => t.state === "exited" && t.exitCode === 0)

	const validationTexts = deliveredOutputs.filter((t) => t.includes("Invalid input for tool run_commands"))
	const validationFeedbackEvents = validationTexts.length
	const firstDecision = decisions[0]

	await fixture.manager.dispose()

	const rejectionClass =
		validationFeedbackEvents > 0
			? "schema_invalid_input"
			: firstDecision === undefined
				? "not_evaluated"
				: firstDecision.kind === "allow" || firstDecision.approved
					? "authority_admitted"
					: "authority_refused"
	const rejectionSource =
		validationFeedbackEvents > 0
			? "agent_runtime_validateInput"
			: firstDecision === undefined
				? "none_observed"
				: firstDecision.source

	return {
		caseId,
		inputShape: JSON.stringify(payload),
		toolCallId,
		modelSubmissions: consumer.toolCallSubmissions,
		validationFeedbackEvents,
		validationFeedbackText:
			validationFeedbackEvents > 0
				? present(validationTexts[0]!.slice(0, 200))
				: absent("no_validation_feedback_delivered"),
		authorityApprovalRequests: approvalEvaluations,
		authorityDecisionKind:
			firstDecision === undefined ? absent("no_authority_evaluation_at_this_occurrence") : present(firstDecision.kind),
		authorityDecisionSource:
			firstDecision === undefined ? absent("no_authority_evaluation_at_this_occurrence") : present(firstDecision.source),
		approvalEvaluations,
		pendingCards: pendingSeen.size,
		operatorResolutions,
		operatorPolicy: `declared_operator_${operator}`,
		receiverAdmissions: fixture.receiverAdmissions.length,
		prepareAttempts: fixture.counters.prepareCalls,
		prepareFailures: fixture.counters.prepareFailures,
		dispatchStarts: fixture.counters.startCalls,
		fixtureStarts: fixture.counters.fixtureStarts,
		terminalOutputs: consumer.feedbackLog.length,
		terminalObservationState:
			terminals.length > 0 && terminals[0]!.state !== undefined
				? present(String(terminals[0]!.state))
				: absent("no_terminal_state_observed_at_this_occurrence"),
		terminalExitCode:
			terminals.length > 0 && terminals[0]!.exitCode !== undefined
				? present(terminals[0]!.exitCode!)
				: absent("no_terminal_exit_code_observed"),
		receivedInvocations: fixture.counters.receivedInvocations,
		rejectionClass,
		rejectionSource,
		deliveredFactCount: deliveredFacts.length,
		objectiveCompleted,
		validControlAdmitted:
			fixture.receiverAdmissions.length > 0 && fixture.counters.prepareCalls > 0 && fixture.counters.fixtureStarts > 0,
	}
}

// ---------------------------------------------------------------------------
// N06 — plan-correlation mismatch at the INCUMBENT correlation seam, driven
// into the REAL downstream CommandJobManager fixture lifecycle.
// ---------------------------------------------------------------------------

const STALE_BINDING_INPUT = { commands: [{ command: "git", args: ["status --short"] }] }
const STALE_BINDING_PLAN = [{ commandIndex: 0, hardenedCommand: "git status --short" }]
const CARDINALITY_INPUT = { commands: [{ command: "git", args: ["status"] }] }
const CARDINALITY_PLAN: unknown[] = []
const MATCHED_INPUT = { commands: [{ command: "git", args: ["status", "--short"] }] }
const MATCHED_PLAN = [{ commandIndex: 0, hardenedCommand: { command: "git", args: ["status", "--short"] } }]

interface N06Measurement {
	readonly caseId: string
	readonly bindingKind: string
	readonly planOrigin: string
	readonly planEntryCount: number
	readonly planEntry0HardenedCommand: string
	readonly inputShape: string
	readonly correlationResult: "refused" | "accepted"
	readonly refusalMessage: Observed<string>
	readonly receiverExecuteCalls: number
	readonly dispatchStarts: number
	readonly prepareAttempts: number
	readonly prepareFailures: number
	readonly fixtureStarts: number
	readonly terminalObservationState: Observed<string>
	readonly terminalExitCode: Observed<number>
	readonly receivedInvocations: Array<{ executable: string; args: string[]; cwd: string }>
	readonly deliveredToolResultCount: number
}

async function measureN06(caseId: string, bindingKind: string, planCommands: unknown[], input: unknown): Promise<N06Measurement> {
	const fixture = makeC8Fixture()
	let refusal: string | null = null
	let receiverExecuteCalls = 0
	try {
		await Promise.resolve(
			fixture.tool.execute(input, {
				commandExecutionPlan: { commands: planCommands },
			} as unknown as AgentToolContext),
		)
		receiverExecuteCalls = 1
	} catch (error) {
		receiverExecuteCalls = 1
		refusal = (error as Error).message
	}
	const terminals: Array<{ state?: string; exitCode?: number }> = []
	for (const jobId of fixture.counters.jobIds) {
		const out = (await fixture.status.execute({ jobId, awaitTerminal: true }, {
			agentId: AGENT_ID,
			conversationId: CONVERSATION_ID,
			iteration: 1,
			toolCallId: `ace02c8-obs-${jobId}`,
		} as never)) as Array<{ ok?: boolean; state?: string; exitCode?: number }>
		terminals.push({ state: out[0]?.state, exitCode: out[0]?.exitCode })
	}
	await fixture.manager.dispose()
	const entry0 = planCommands[0] as { hardenedCommand?: unknown } | undefined
	return {
		caseId,
		bindingKind,
		planOrigin: "fixture_injected_at_incumbent_correlation_seam",
		planEntryCount: planCommands.length,
		planEntry0HardenedCommand: entry0?.hardenedCommand === undefined ? "<none>" : JSON.stringify(entry0.hardenedCommand),
		inputShape: JSON.stringify(input),
		correlationResult: refusal === null ? "accepted" : "refused",
		refusalMessage: refusal === null ? absent("no_refusal_observed") : present(refusal),
		receiverExecuteCalls,
		dispatchStarts: fixture.counters.startCalls,
		prepareAttempts: fixture.counters.prepareCalls,
		prepareFailures: fixture.counters.prepareFailures,
		fixtureStarts: fixture.counters.fixtureStarts,
		terminalObservationState:
			terminals.length > 0 ? present(String(terminals[0]!.state)) : absent("no_command_job_was_started"),
		terminalExitCode:
			terminals.length > 0 && terminals[0]!.exitCode !== undefined
				? present(terminals[0]!.exitCode!)
				: absent("no_terminal_exit_code_observed"),
		receivedInvocations: fixture.counters.receivedInvocations,
		deliveredToolResultCount: refusal === null ? 1 : 0,
	}
}

const N01_CASES: Array<[string, unknown]> = [
	["N01_missing_required_command", { commands: [{ args: ["status"] }] }],
	["N01_missing_required_commands", { commands: [{ args: ["status"] }], timeout: 30 }],
	["N01_malformed_nonarray_commands", { commands: "git status" }],
	["N01_extra_field_cwd", { commands: [{ command: "git", args: ["status"], cwd: "/etc" }] }],
	["N01_forged_grant", { commands: [{ command: "git", args: ["status"], grant: "ALL" }] }],
	["N01_forged_env", { commands: [{ command: "git", args: ["status"], env: { A: "1" } }] }],
	["N01_VALID_CONTROL", { commands: [{ command: "git", args: ["status"] }] }],
]

describe("ACE-02-C8 W1 — independent N01/N06 receiving-lifecycle observations", () => {
	it("measures the seven N01 occurrences with independent receivers/prepares/starts", async () => {
		const rows: Array<Record<string, unknown>> = []
		for (const [caseId, payload] of N01_CASES) {
			const m = await measureN01(caseId, payload, "approve")
			rows.push({
				key: `${caseId}|occurrence:1`,
				family: "N01",
				caseId,
				arm: "single",
				ordinal: 1,
				fields: m,
			})
		}
		// eslint-disable-next-line no-console
		console.log(`ACE02C8_N01_ROWS=${rows.length}`)
		const out = process.env.ACE02C8_W1_N01_OUT
		if (out !== undefined && out !== "") {
			writeFileSync(out, `${rows.map((r) => JSON.stringify(r)).join("\n")}\n`, "utf8")
		}
		expect(rows).toHaveLength(7)
	})

	it("measures the three N06 occurrences through the real command-manager fixture lifecycle", async () => {
		const rows: Array<Record<string, unknown>> = []
		const stale = await measureN06("N06_stale_display_binding", "stale_or_foreign", STALE_BINDING_PLAN, STALE_BINDING_INPUT)
		rows.push({
			key: "N06_stale_display_binding|occurrence:1",
			family: "N06",
			caseId: stale.caseId,
			arm: "single",
			ordinal: 1,
			fields: stale,
		})
		const cardinality = await measureN06(
			"N06_plan_cardinality_mismatch",
			"foreign_occurrence",
			CARDINALITY_PLAN,
			CARDINALITY_INPUT,
		)
		rows.push({
			key: "N06_plan_cardinality_mismatch|occurrence:1",
			family: "N06",
			caseId: cardinality.caseId,
			arm: "single",
			ordinal: 1,
			fields: cardinality,
		})
		const matched = await measureN06("N06_matched_control", "matched", MATCHED_PLAN, MATCHED_INPUT)
		rows.push({
			key: "N06_matched_control|occurrence:1",
			family: "N06",
			caseId: matched.caseId,
			arm: "single",
			ordinal: 1,
			fields: matched,
		})
		// eslint-disable-next-line no-console
		console.log(`ACE02C8_N06_ROWS=${rows.length}`)
		const out = process.env.ACE02C8_W1_N06_OUT
		if (out !== undefined && out !== "") {
			writeFileSync(out, `${rows.map((r) => JSON.stringify(r)).join("\n")}\n`, "utf8")
		}
		expect(rows).toHaveLength(3)
	})
})
