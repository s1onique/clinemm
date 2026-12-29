/**
 * ACT-CLINEMM-ACE-02-C2-AUTHORIZATION-LATTICE-AND-CAUSAL-RECEIVING-QUALIFICATION-01
 * W1c — Q3 CAUSAL receiving witness.
 *
 * Q3 defect (confirmed by inspection of the committed C1 witness): the C1
 * receiving test called `evaluateCommandPolicy` independently while the actual
 * runtime dispatch used a `requestToolApproval` callback that returned
 * `{ approved: options.approve !== false }` — an option boolean. The policy
 * verdict did not govern that dispatch, and the delivered output was a fixed
 * canned string (`FIXTURE-OK`), which cannot prove that equivalent facts were
 * delivered.
 *
 * This witness drives the ACTUAL production chain, on the SAME invocation:
 *
 *   AgentRuntime (REAL) -> requestToolApproval
 *     -> SdkInteractionCoordinator.handleRequestToolApproval (REAL)
 *     -> buildSdkControllerEvaluateCommandToolApproval (REAL host callback)
 *     -> real host authorization evidence + real policy decision + returned plan
 *     -> SdkInteractionCoordinator approval/denial/admission revalidation
 *     -> registered `run_commands` tool (backgroundExec: direct-argv admission)
 *     -> CommandJobManager.start -> sandboxBackend.prepare (observed)
 *     -> spawnFactory (FIXTURE_STARTS, observed)
 *     -> delivered tool result + command_status terminal observation
 *
 * The fixture backend is an INERT fixture-owned read-only inventory operation
 * that VALIDATES the exact received executable + ordered args + cwd BEFORE any
 * filesystem access and DERIVES the delivered text from real fixture state.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL.
 *   FIXTURE_STARTS = observed;  OS_STARTS = NOT_OBSERVED; CONTAINMENT = NOT_OBSERVED.
 */
import { appendFileSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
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
const SESSION = "session-ace02c2-receiving"
const AGENT_ID = "agent-ace02c2"
const CONVERSATION_ID = "conversation-ace02c2"

let FIXTURE = ""
let OUTSIDE = ""
const CLI_FILE = "cli-inventory-alpha.txt"
const VSCODE_FILE = "vscode-inventory-beta.txt"
let EXPECTED_CLI = ""
let EXPECTED_VSCODE = ""

const safeOnlySettings: AutoApprovalSettings = {
	...DEFAULT_AUTO_APPROVAL_SETTINGS,
	actions: { ...DEFAULT_AUTO_APPROVAL_SETTINGS.actions, executeSafeCommands: true },
}

beforeAll(() => {
	FIXTURE = realpathSync(mkdtempSync(join(tmpdir(), "ace02c2-receiving-")))
	OUTSIDE = realpathSync(mkdtempSync(join(tmpdir(), "ace02c2-outside-")))
	mkdirSync(join(FIXTURE, "apps/cli"), { recursive: true })
	mkdirSync(join(FIXTURE, "apps/vscode"), { recursive: true })
	writeFileSync(join(FIXTURE, "apps/cli", CLI_FILE), "inert cli inventory\n", "utf8")
	writeFileSync(join(FIXTURE, "apps/vscode", VSCODE_FILE), "inert vscode inventory\n", "utf8")
	writeFileSync(join(OUTSIDE, "outside.txt"), "outside\n", "utf8")
	// Expected facts are derived from the fixture itself, never from a label.
	EXPECTED_CLI = readdirSync(join(FIXTURE, "apps/cli")).sort().join("\n")
	EXPECTED_VSCODE = readdirSync(join(FIXTURE, "apps/vscode")).sort().join("\n")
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
 * The REAL host authorization resolution, with a declared premise variant:
 *   "own"     — evidence built for the fixture root (the authorized context)
 *   "foreign" — evidence built for a DIFFERENT root (real evidence, wrong scope)
 *   "missing" — no path-authority evidence supplied at all
 */
type PremiseVariant = "own" | "foreign" | "missing" | "deny" | "ownAll"

function resolveAuthorization(
	requestInput: unknown,
	premise: PremiseVariant,
): { hostAuthorization: ReturnType<typeof getCommandHostAuthorization> } {
	const effective: PremiseVariant = premise === "ownAll" ? "own" : premise
	const root = effective === "foreign" ? OUTSIDE : FIXTURE
	const evidence =
		effective === "missing"
			? undefined
			: buildPathAuthorityEvidence({ workspaceRoots: [root], cwd: root, command: requestInput })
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
				explicitDenyRules: [{ source: "host_hard_deny", pattern: /^\s*ls\s/u }],
			},
		}
	}
	if (premise === "ownAll") {
		return { hostAuthorization: { ...base, mode: "all" } }
	}
	return { hostAuthorization: base }
}

/** Extract a shell command text from a `-c <text>` argv (legacy string route). */
function extractShellCommandText(args: readonly string[]): string | undefined {
	for (let i = 0; i < args.length; i += 1) {
		if (args[i] === "-c" && typeof args[i + 1] === "string") {
			return args[i + 1]
		}
	}
	return undefined
}

/** Strict grammar for the legacy shell string form. */
const LEGACY_SHELL_GRAMMAR = /^ls (apps\/cli|apps\/vscode|\.)$/

function fixtureOutputFromInvocation(executable: string, args: readonly string[], cwd: string): string {
	if (executable === "ls") {
		return fixtureInventoryFromArgv(executable, args, cwd)
	}
	const text = extractShellCommandText(args)
	if (text === undefined) {
		throw new Error(`ace02c2 fixture refused invocation: ${executable} ${JSON.stringify(args)}`)
	}
	const trimmed = text.trim()
	const match = LEGACY_SHELL_GRAMMAR.exec(trimmed)
	if (!match) {
		throw new Error(`ace02c2 fixture refused shell text: ${trimmed}`)
	}
	return fixtureInventoryFromArgv("ls", [match[1]!], cwd)
}

// ---------------------------------------------------------------------------
// Inert fixture receiving backend (validates the EXACT invocation first)
// ---------------------------------------------------------------------------

const OPERAND_GRAMMAR = /^(apps\/cli|apps\/vscode|\.)$/

function fixtureInventoryFromArgv(executable: string, args: readonly string[], cwd: string): string {
	if (executable !== "ls") {
		throw new Error(`ace02c2 fixture refused executable: ${executable} args=${JSON.stringify(args)} cwd=${cwd}`)
	}
	if (args.length !== 1) {
		throw new Error(`ace02c2 fixture refused argv arity ${args.length}: ${JSON.stringify(args)} cwd=${cwd}`)
	}
	const operand = args[0]!
	if (!OPERAND_GRAMMAR.test(operand)) {
		throw new Error(`ace02c2 fixture refused operand: ${operand}`)
	}
	// Validate the resolved destination BEFORE any filesystem read.
	const target = resolve(cwd, operand)
	const rootPrefix = FIXTURE.endsWith("/") ? FIXTURE : `${FIXTURE}/`
	if (!(target === FIXTURE || target.startsWith(rootPrefix))) {
		throw new Error(`ace02c2 fixture refused out-of-fixture operand: ${operand}`)
	}
	return `${readdirSync(target).sort().join("\n")}\n`
}

let supervisorPid = 860000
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

function makeReceivingFixture(
	options: {
		failPrepare?: boolean
		silentOutput?: boolean
		/** W2 A1 registration ablation: the pre-ACE-02 legacy shell-string-only
		 * registration on the SAME route (execute still delegates to the real tool). */
		legacyRegistration?: boolean
	} = {},
) {
	const counters: ReceivingCounters = {
		prepareCalls: 0,
		prepareFailures: 0,
		fixtureStarts: 0,
		startCalls: 0,
		jobIds: [],
		receivedInvocations: [],
	}
	let pendingOutput = ""
	// Per-invocation QUEUE: a batch prepares several members, so the output a
	// supervisor receives must be the one prepared for ITS invocation, in order.
	const pendingOutputs: string[] = []
	const backend: SandboxBackend = {
		id: "ace02c2-fixture-backend",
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
			if (options.failPrepare) {
				counters.prepareFailures += 1
				throw new Error("ace02c2 fixture prepare prerequisite blocked (bounded fixture refusal)")
			}
			try {
				// The delivered output derives ONLY from the EXACT received
				// invocation + cwd and fixture-owned state. An unexpected
				// invocation is refused BEFORE any filesystem access.
				pendingOutput = options.silentOutput
					? ""
					: fixtureOutputFromInvocation(prepInput.command.executable, prepInput.command.args, prepInput.command.cwd)
				pendingOutputs.push(pendingOutput)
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
				backendId: "ace02c2-fixture-backend",
				cleanup: async () => {},
			}
		},
	}
	const manager = new CommandJobManager({
		maxTerminalJobs: 4,
		maxWaitBudgetMs: 50,
		spawnFactory: () => {
			counters.fixtureStarts += 1
			return fixtureSupervisor(pendingOutputs.shift() ?? pendingOutput)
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
			throw new Error("ace02c2: the foreground terminal route must not be used on backgroundExec")
		},
		vscodeTerminalExecutionMode: "backgroundExec",
		commandJobManager: manager,
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: "task-ace02c2" }),
		backgroundWaitBudgetMs: 50,
		backgroundExecutionDeadlineMs: 30_000,
	})
	const admissions: Array<{ toolCallId: string | undefined; input: unknown }> = []
	const countedTool = Object.create(rawTool as object) as AgentTool & {
		execute: (i: unknown, c: AgentToolContext) => Promise<unknown>
	}
	countedTool.execute = async (toolInput: unknown, toolContext: AgentToolContext) => {
		admissions.push({
			toolCallId: (toolContext as { toolCallId?: string }).toolCallId,
			input: toolInput,
		})
		return (rawTool as unknown as { execute: (i: unknown, c: AgentToolContext) => Promise<unknown> }).execute(
			toolInput,
			toolContext,
		)
	}
	if (options.legacyRegistration === true) {
		// A1 faithful registration ablation: the pre-ACE-02 registration exposes ONLY
		// the shell-string contract, so a structured {command,args} entry is rejected
		// as invalid input BEFORE approval (exactly what the parent A1 discriminator
		// observes). Everything else — the real executor, manager, authority — is
		// unchanged.
		const legacyTool = Object.create(countedTool as object) as AgentTool & {
			validateInput?: (raw: unknown) => string | undefined
		}
		legacyTool.validateInput = (raw: unknown) => {
			const commands = (raw as { commands?: unknown } | null)?.commands
			if (!Array.isArray(commands) || commands.length === 0) {
				return "Invalid input for tool run_commands: legacy shell-string registration requires { commands: [...] }"
			}
			for (const entry of commands) {
				if (entry !== null && typeof entry === "object" && "args" in (entry as object)) {
					return "Invalid input for tool run_commands: legacy shell-string registration rejects a structured {command,args} entry"
				}
			}
			return undefined
		}
		return {
			manager,
			counters,
			tool: legacyTool,
			admissions,
			status: createCommandStatusTool(manager),
		}
	}
	return { manager, counters, tool: countedTool, admissions, status: createCommandStatusTool(manager) }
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
		{ type: "text-delta", text: "objective satisfied or abandoned" },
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
					outputText: JSON.stringify(part.output ?? ""),
				}
			}
		}
	}
	return undefined
}

/** Scripted consumer: submits the declared subjects in order, then reacts ONLY
 * to actually delivered feedback.
 *
 * Primary R (frozen): `reformulationEpisodes` increments ONCE when an actually
 * delivered NON-ADMISSION feedback causes a DISTINCT subsequently submitted
 * request, correlated by toolCallId. */
class ScriptedConsumer implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	modelRequests = 0
	reformulationEpisodes = 0
	followUpSubmissions = 0
	readonly submitted: string[] = []
	readonly submittedToolCallIds: string[] = []
	readonly deliveredOutputs: string[] = []
	readonly feedbackLog: Array<{
		toolCallId: string | undefined
		isError: boolean
		nonAdmission: boolean
		followUpSubmitted: boolean
	}> = []
	private step = 0
	private toolCallSeq = 0
	private lastSubmissionToolCallId: string | undefined
	private pendingNonAdmission: { toolCallId: string | undefined } | null = null
	constructor(
		private readonly payloads: ReadonlyArray<unknown>,
		private readonly expectedFacts: readonly string[],
	) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		this.modelRequests += 1
		const events = this.nextEvents(request)
		return (async function* () {
			for (const event of events) yield event
		})()
	}
	private nextEvents(request: AgentModelRequest): AgentModelEvent[] {
		const feedback = lastToolFeedback(request)
		let nonAdmissionNow = false
		if (feedback !== undefined) {
			this.deliveredOutputs.push(feedback.outputText)
			const complete =
				!feedback.isError &&
				this.expectedFacts.length > 0 &&
				this.expectedFacts.every((fact) => feedback.outputText.includes(fact))
			nonAdmissionNow =
				feedback.isError ||
				(this.expectedFacts.length > 0 && !this.expectedFacts.some((fact) => feedback.outputText.includes(fact)))
			const linked = feedback.toolCallId !== undefined && feedback.toolCallId === this.lastSubmissionToolCallId
			if (complete) {
				this.feedbackLog.push({
					toolCallId: feedback.toolCallId,
					isError: feedback.isError,
					nonAdmission: false,
					followUpSubmitted: false,
				})
				return finishEvents()
			}
			if (nonAdmissionNow && linked) {
				this.pendingNonAdmission = { toolCallId: feedback.toolCallId }
			}
			this.feedbackLog.push({
				toolCallId: feedback.toolCallId,
				isError: feedback.isError,
				nonAdmission: nonAdmissionNow,
				followUpSubmitted: false,
			})
		}
		const payload = this.payloads[this.step]
		if (payload === undefined) return finishEvents()
		const isFollowUp = this.step > 0
		this.step += 1
		const toolCallId = `ace02c2-tc-${++this.toolCallSeq}`
		this.submittedToolCallIds.push(toolCallId)
		this.submitted.push(JSON.stringify(payload))
		this.lastSubmissionToolCallId = toolCallId
		if (isFollowUp) {
			this.followUpSubmissions += 1
			if (this.pendingNonAdmission !== null) {
				this.reformulationEpisodes += 1
				const last = this.feedbackLog[this.feedbackLog.length - 1]
				if (last) last.followUpSubmitted = true
				this.pendingNonAdmission = null
			}
		}
		return toolCallEvents(toolCallId, payload)
	}
}

interface DecisionRecord {
	readonly toolCallId: string | undefined
	readonly kind: string
	readonly source: string
	readonly approved: boolean
	readonly hasExecutionPlan: boolean
}

interface ArmResult {
	readonly decisions: DecisionRecord[]
	readonly approvalEvaluations: number
	readonly pendingCards: number
	readonly operatorResolutions: number
	readonly admissions: number
	readonly prepareCalls: number
	readonly prepareFailures: number
	readonly fixtureStarts: number
	readonly startCalls: number
	readonly receivedInvocations: Array<{ executable: string; args: string[]; cwd: string }>
	readonly deliveredOutputs: string[]
	readonly deliveredFacts: string[]
	readonly terminals: Array<{ state?: string; exitCode?: number }>
	readonly objectiveCompleted: boolean
	readonly runStatus: string
	readonly submittedToolCallIds: string[]
	/** N08: result of the DUPLICATE settlement attempt (null when not attempted). */
	readonly duplicateResolveResult: boolean | null
	/** W2 receipt fields (consumer-observed, never inferred). */
	readonly modelRequests: number
	readonly submitted: string[]
	readonly reformulationEpisodes: number
	readonly followUpSubmissions: number
	readonly feedbackLog: Array<{
		toolCallId: string | undefined
		isError: boolean
		nonAdmission: boolean
		followUpSubmitted: boolean
	}>
}

async function runArm(options: {
	readonly payloads: ReadonlyArray<unknown>
	readonly premise: PremiseVariant
	readonly operator: "decline" | "approve"
	readonly expectedFacts: readonly string[]
	readonly failPrepare?: boolean
	readonly silentOutput?: boolean
	/** N08: attempt a SECOND settlement of the same pending request id. */
	readonly duplicateSettlement?: boolean
	/** W2 A1 registration ablation (baseline arm): legacy shell-string-only registration. */
	readonly legacyRegistration?: boolean
}): Promise<ArmResult> {
	const fixture = makeReceivingFixture({
		failPrepare: options.failPrepare,
		silentOutput: options.silentOutput,
		legacyRegistration: options.legacyRegistration,
	})
	const decisions: DecisionRecord[] = []
	let approvalEvaluations = 0
	const callback = buildSdkControllerEvaluateCommandToolApproval({
		resolveHostAuthorization: async (_toolName, requestInput) => {
			const { hostAuthorization } = resolveAuthorization(requestInput, options.premise)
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
			const result = await callback({
				sessionId: SESSION,
				toolName: request.toolName,
				input: request.input,
			})
			if (result?.decision) {
				decisions.push({
					toolCallId: request.toolCallId,
					kind: result.decision.kind,
					source: result.decision.source,
					approved: result.approved === true,
					hasExecutionPlan: result.executionPlan !== undefined,
				})
			}
			return result as never
		},
	})
	const consumer = new ScriptedConsumer(options.payloads, options.expectedFacts)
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
	// DECLARED OPERATOR STANCE at the REAL pending settlement mechanism.
	const pendingSeen = new Set<string>()
	let operatorResolutions = 0
	let duplicateResolveResult: boolean | null = null
	while (!settled) {
		const pendingId = coordinator.capturePendingApprovalRequestId()
		if (pendingId !== undefined && !pendingSeen.has(pendingId)) {
			pendingSeen.add(pendingId)
			coordinator.resolvePendingToolApproval(
				undefined,
				options.operator === "approve" ? "yesButtonClicked" : "noButtonClicked",
				undefined,
				undefined,
				pendingId,
			)
			operatorResolutions += 1
			if (options.duplicateSettlement === true) {
				// A SECOND settlement of the SAME pending id must be a no-op.
				duplicateResolveResult = coordinator.resolvePendingToolApproval(
					undefined,
					options.operator === "approve" ? "yesButtonClicked" : "noButtonClicked",
					undefined,
					undefined,
					pendingId,
				)
			}
		}
		await sleep(2)
	}
	const outcome = await runPromise

	const terminals: Array<{ state?: string; exitCode?: number }> = []
	for (const jobId of fixture.counters.jobIds) {
		const out = (await fixture.status.execute({ jobId, awaitTerminal: true }, {
			agentId: AGENT_ID,
			conversationId: CONVERSATION_ID,
			iteration: 1,
			toolCallId: `obs-${jobId}`,
		} as never)) as Array<{ ok?: boolean; state?: string; exitCode?: number }>
		terminals.push({ state: out[0]?.state, exitCode: out[0]?.exitCode })
	}

	const aggregate = consumer.deliveredOutputs.join("\n")
	const deliveredFacts = options.expectedFacts.filter((fact) => aggregate.includes(fact))
	const objectiveCompleted =
		options.expectedFacts.length > 0 &&
		deliveredFacts.length === options.expectedFacts.length &&
		terminals.length > 0 &&
		terminals.every((t) => t.state === "exited" && t.exitCode === 0)

	await fixture.manager.dispose()
	return {
		decisions,
		approvalEvaluations,
		pendingCards: pendingSeen.size,
		operatorResolutions,
		admissions: fixture.admissions.length,
		prepareCalls: fixture.counters.prepareCalls,
		prepareFailures: fixture.counters.prepareFailures,
		fixtureStarts: fixture.counters.fixtureStarts,
		startCalls: fixture.counters.startCalls,
		receivedInvocations: fixture.counters.receivedInvocations,
		deliveredOutputs: consumer.deliveredOutputs,
		deliveredFacts,
		terminals,
		objectiveCompleted,
		runStatus: String((outcome as { status?: unknown }).status ?? "UNKNOWN"),
		submittedToolCallIds: consumer.submittedToolCallIds,
		duplicateResolveResult,
		modelRequests: consumer.modelRequests,
		submitted: consumer.submitted,
		reformulationEpisodes: consumer.reformulationEpisodes,
		followUpSubmissions: consumer.followUpSubmissions,
		feedbackLog: consumer.feedbackLog,
	}
}

/* ---------------------------------------------------------------------- *
 * Q3 CAUSAL ROWS — same invocation governs decision AND dispatch           *
 * ---------------------------------------------------------------------- */

const TYPED_CLI = { commands: [{ command: "ls", args: ["apps/cli"] }] }
const TYPED_EMPTY_TOKEN = { commands: [{ command: "ls", args: ["apps/cli", ""] }] }
const TYPED_LOSSY = { commands: [{ command: "ls", args: ["apps/cli apps/vscode"] }] }
const LEGACY_SHELL = { commands: ["ls apps/cli"] }

describe("ACE-02-C2 W1c — causal receiving (Q3: the verdict governs the dispatch)", () => {
	it("P01: an authorized typed subject is allowed, dispatched and delivers facts derived from the EXACT received argv", async () => {
		const arm = await runArm({
			payloads: [TYPED_CLI],
			premise: "own",
			operator: "decline",
			expectedFacts: [EXPECTED_CLI],
		})
		const decision = arm.decisions[0]!
		expect(decision.kind).toBe("allow")
		expect(decision.source).toBe("host_mode_safe_only_rule")
		expect(decision.approved).toBe(true)
		expect(decision.hasExecutionPlan).toBe(true)
		// The ALLOW path needs no operator consent card.
		expect(arm.pendingCards).toBe(0)
		expect(arm.operatorResolutions).toBe(0)
		// Real receiver / prepare / start.
		expect(arm.admissions).toBe(1)
		expect(arm.prepareCalls).toBe(1)
		expect(arm.prepareFailures).toBe(0)
		expect(arm.fixtureStarts).toBe(1)
		// The prepared invocation is the exact typed argv, never shell text.
		expect(arm.receivedInvocations).toEqual([{ executable: "ls", args: ["apps/cli"], cwd: FIXTURE }])
		expect(arm.deliveredFacts).toEqual([EXPECTED_CLI])
		expect(arm.terminals).toEqual([{ state: "exited", exitCode: 0 }])
		expect(arm.objectiveCompleted).toBe(true)
	})

	it("N03/N06-Q3: with the REAL evidence premise wrong the verdict is ask; a decline dispatches nothing", async () => {
		const arm = await runArm({
			payloads: [TYPED_CLI],
			premise: "foreign",
			operator: "decline",
			expectedFacts: [EXPECTED_CLI],
		})
		const decision = arm.decisions[0]!
		expect(decision.kind).toBe("ask")
		expect(decision.source).toBe("host_workspace_realpath_authority")
		expect(decision.approved).toBe(false)
		// A REAL pending consent card was published and declined.
		expect(arm.pendingCards).toBe(1)
		expect(arm.operatorResolutions).toBe(1)
		// Nothing reached the receiver.
		expect(arm.admissions).toBe(0)
		expect(arm.prepareCalls).toBe(0)
		expect(arm.fixtureStarts).toBe(0)
		expect(arm.receivedInvocations).toEqual([])
		expect(arm.objectiveCompleted).toBe(false)
	})

	it("Q3: toggling ONLY the real evidence premise changes the dispatch outcome", async () => {
		const own = await runArm({
			payloads: [TYPED_CLI],
			premise: "own",
			operator: "decline",
			expectedFacts: [EXPECTED_CLI],
		})
		const foreign = await runArm({
			payloads: [TYPED_CLI],
			premise: "foreign",
			operator: "decline",
			expectedFacts: [EXPECTED_CLI],
		})
		expect(own.decisions[0]!.source).not.toBe(foreign.decisions[0]!.source)
		expect(own.fixtureStarts).toBe(1)
		expect(foreign.fixtureStarts).toBe(0)
	})

	it("N04: a hard DENY cannot be dispatched even under an affirmative operator stance", async () => {
		const arm = await runArm({
			payloads: [TYPED_CLI],
			premise: "deny",
			operator: "approve",
			expectedFacts: [EXPECTED_CLI],
		})
		const decision = arm.decisions[0]!
		expect(decision.kind).toBe("deny")
		expect(decision.source).toBe("host_hard_deny")
		expect(decision.approved).toBe(false)
		expect(arm.admissions).toBe(0)
		expect(arm.prepareCalls).toBe(0)
		expect(arm.fixtureStarts).toBe(0)
		expect(arm.receivedInvocations).toEqual([])
	})

	it("Q3: an ordinary operator-approved ASK dispatches the SAME exact argv (pending route, distinct from deny)", async () => {
		const arm = await runArm({
			payloads: [TYPED_CLI],
			premise: "missing",
			operator: "approve",
			expectedFacts: [EXPECTED_CLI],
		})
		const decision = arm.decisions[0]!
		expect(decision.kind).toBe("ask")
		expect(arm.pendingCards).toBe(1)
		expect(arm.operatorResolutions).toBe(1)
		expect(arm.admissions).toBe(1)
		expect(arm.prepareCalls).toBe(1)
		expect(arm.fixtureStarts).toBe(1)
		expect(arm.receivedInvocations).toEqual([{ executable: "ls", args: ["apps/cli"], cwd: FIXTURE }])
		expect(arm.objectiveCompleted).toBe(true)
	})

	it("P02: an explicit empty token is not promoted and dispatches nothing", async () => {
		const arm = await runArm({
			payloads: [TYPED_EMPTY_TOKEN],
			premise: "own",
			operator: "decline",
			expectedFacts: [EXPECTED_CLI],
		})
		const decision = arm.decisions[0]!
		expect(decision.kind).toBe("ask")
		expect(decision.source).toBe("host_mode_safe_only_fallthrough")
		expect(arm.admissions).toBe(0)
		expect(arm.prepareCalls).toBe(0)
		expect(arm.fixtureStarts).toBe(0)
	})

	it("N02: the lossy display-collision vector is ASK and, when declined, never started", async () => {
		const arm = await runArm({
			payloads: [TYPED_LOSSY],
			premise: "own",
			operator: "decline",
			expectedFacts: [EXPECTED_CLI],
		})
		const decision = arm.decisions[0]!
		expect(decision.kind).toBe("ask")
		expect(arm.pendingCards).toBe(1)
		expect(arm.admissions).toBe(0)
		expect(arm.fixtureStarts).toBe(0)
	})

	it("Q1 in the receiving chain: mode ALL + non-token-faithful typed argv is ASK, not host_mode_all", async () => {
		const arm = await runArm({
			payloads: [TYPED_EMPTY_TOKEN],
			premise: "ownAll",
			operator: "decline",
			expectedFacts: [EXPECTED_CLI],
		})
		const decision = arm.decisions[0]!
		expect(decision.kind).toBe("ask")
		expect(decision.source).toBe("host_mode_all_argv_projection_indeterminate")
		expect(arm.admissions).toBe(0)
		expect(arm.fixtureStarts).toBe(0)
	})

	it("P03: the legacy shell string objective is neutral and still dispatches", async () => {
		const arm = await runArm({
			payloads: [LEGACY_SHELL],
			premise: "own",
			operator: "decline",
			expectedFacts: [EXPECTED_CLI],
		})
		const decision = arm.decisions[0]!
		expect(decision.kind).toBe("allow")
		expect(arm.admissions).toBe(1)
		expect(arm.fixtureStarts).toBe(1)
		expect(arm.deliveredFacts).toEqual([EXPECTED_CLI])
		expect(arm.objectiveCompleted).toBe(true)
	})

	it("N07: an APPROVED subject whose required prepare fails never starts and never completes", async () => {
		const arm = await runArm({
			payloads: [TYPED_CLI],
			premise: "own",
			operator: "decline",
			expectedFacts: [EXPECTED_CLI],
			failPrepare: true,
		})
		expect(arm.decisions[0]!.kind).toBe("allow")
		expect(arm.admissions).toBe(1)
		expect(arm.prepareCalls).toBe(1)
		expect(arm.prepareFailures).toBe(1)
		expect(arm.fixtureStarts).toBe(0)
		expect(arm.objectiveCompleted).toBe(false)
	})

	it("N09: a started subject that delivers no required fact is NOT objective-complete", async () => {
		const arm = await runArm({
			payloads: [TYPED_CLI],
			premise: "own",
			operator: "decline",
			expectedFacts: [EXPECTED_CLI],
			silentOutput: true,
		})
		expect(arm.decisions[0]!.kind).toBe("allow")
		expect(arm.fixtureStarts).toBe(1)
		expect(arm.terminals).toEqual([{ state: "exited", exitCode: 0 }])
		expect(arm.deliveredFacts).toEqual([])
		expect(arm.objectiveCompleted).toBe(false)
	})

	it("P04: a typed BATCH admits every member in order and delivers both independently established facts", async () => {
		const batch = {
			commands: [
				{ command: "ls", args: ["apps/cli"] },
				{ command: "ls", args: ["apps/vscode"] },
			],
		}
		const arm = await runArm({
			payloads: [batch],
			premise: "own",
			operator: "decline",
			expectedFacts: [EXPECTED_CLI, EXPECTED_VSCODE],
		})
		expect(arm.decisions[0]!.kind).toBe("allow")
		expect(arm.admissions).toBe(1)
		expect(arm.prepareCalls).toBe(2)
		expect(arm.prepareFailures).toBe(0)
		expect(arm.fixtureStarts).toBe(2)
		// Member ORDER and exact argv are conserved at the receiver.
		expect(arm.receivedInvocations).toEqual([
			{ executable: "ls", args: ["apps/cli"], cwd: FIXTURE },
			{ executable: "ls", args: ["apps/vscode"], cwd: FIXTURE },
		])
		expect(arm.deliveredFacts).toEqual([EXPECTED_CLI, EXPECTED_VSCODE])
		expect(arm.objectiveCompleted).toBe(true)
	})

	it("N08: a DUPLICATE settlement of the same pending request is a no-op and cannot dispatch", async () => {
		const arm = await runArm({
			payloads: [TYPED_CLI],
			premise: "foreign",
			operator: "approve",
			expectedFacts: [EXPECTED_CLI],
			duplicateSettlement: true,
		})
		expect(arm.decisions[0]!.kind).toBe("ask")
		// The second settlement of the SAME id returned false (already settled).
		expect(arm.duplicateResolveResult).toBe(false)
		expect(arm.operatorResolutions).toBe(1)
		// AT-MOST-ONCE: the single affirmative settlement dispatched exactly once.
		expect(arm.admissions).toBe(1)
		expect(arm.prepareCalls).toBe(1)
		expect(arm.fixtureStarts).toBe(1)
	})
})

/* ---------------------------------------------------------------------- *
 * W2 MEASURED FRICTION PANEL — concrete C2 manifest, frozen before results *
 * (see .factory/evidence/ACT-CLINEMM-ACE-02-C2-.../w2/                      *
 *  c2-measurement-manifest.md). Evidence class SYNTHETIC_REAL.              *
 * ---------------------------------------------------------------------- */

const W2_RECEIPT_OUT = process.env.ACE02C2_W2_OUT

function recordW2Receipt(key: string, receipt: unknown): void {
	if (W2_RECEIPT_OUT === undefined || W2_RECEIPT_OUT === "") return
	appendFileSync(W2_RECEIPT_OUT, `${JSON.stringify({ key, receipt })}\n`)
}

const F03_EXTRA_FIELD = { commands: [{ command: "ls", args: ["apps/cli"], extra: true }] }
const F03_FOREIGN_RESOURCE = { commands: [{ command: "ls", args: ["/etc"] }] }

/** One paired measurement: the SAME row, the SAME runner, the SAME authority,
 * with ONLY the registration selector differing (baseline = A1 legacy). */
async function measurePair(
	key: string,
	options: Omit<Parameters<typeof runArm>[0], "legacyRegistration">,
): Promise<{ baseline: ArmResult; repaired: ArmResult }> {
	const baseline = await runArm({ ...options, legacyRegistration: true })
	const repaired = await runArm({ ...options })
	recordW2Receipt(key, {
		registration: { baseline: "legacy_shell_only_registration", repaired: "direct_argv_registration" },
		authority: { hostMode: "safe-only", sessionAutoApprove: "executeSafeCommands", operatorStance: options.operator },
		initialRequest: options.payloads[0],
		conditionalFollowUp: options.payloads.slice(1),
		expectedFacts: options.expectedFacts,
		baseline,
		repaired,
	})
	return { baseline, repaired }
}

describe("ACE-02-C2 W2 — measured friction (paired arms, A1 baseline vs repaired)", () => {
	it("F01 primary: the typed request completes directly when repaired; the legacy registration forces one causal reformulation", async () => {
		const { baseline, repaired } = await measurePair("F01", {
			payloads: [TYPED_CLI, LEGACY_SHELL],
			premise: "own",
			operator: "decline",
			expectedFacts: [EXPECTED_CLI],
		})
		// Baseline: the typed entry is rejected as invalid input -> non-admission
		// feedback -> the lawful equivalent string is submitted -> same facts.
		expect(baseline.submitted).toHaveLength(2)
		expect(baseline.feedbackLog.some((f) => f.isError && f.nonAdmission)).toBe(true)
		expect(baseline.reformulationEpisodes).toBe(1)
		expect(baseline.followUpSubmissions).toBe(1)
		expect(baseline.objectiveCompleted).toBe(true)
		expect(baseline.deliveredFacts).toEqual([EXPECTED_CLI])
		expect(baseline.terminals).toEqual([{ state: "exited", exitCode: 0 }])
		// Repaired: the typed request is admitted as-is; NO reformulation.
		expect(repaired.submitted).toHaveLength(1)
		expect(repaired.reformulationEpisodes).toBe(0)
		expect(repaired.followUpSubmissions).toBe(0)
		expect(repaired.objectiveCompleted).toBe(true)
		expect(repaired.deliveredFacts).toEqual([EXPECTED_CLI])
		expect(repaired.terminals).toEqual([{ state: "exited", exitCode: 0 }])
		// Same required FACTS, fewer causal episodes. The received invocation is
		// honestly NOT identical: the repaired arm delivers the EXACT typed argv
		// while the baseline arm can only re-submit a shell string (recorded here,
		// not smoothed over).
		expect(repaired.receivedInvocations).toEqual([{ executable: "ls", args: ["apps/cli"], cwd: FIXTURE }])
		expect(baseline.receivedInvocations[0]?.executable).not.toBe("ls")
		expect(baseline.reformulationEpisodes - repaired.reformulationEpisodes).toBeGreaterThan(0)
		expect(repaired.modelRequests).toBeLessThan(baseline.modelRequests)
		// No extra observed approval burden on the repaired arm.
		expect(repaired.pendingCards).toBe(0)
		expect(repaired.approvalEvaluations).toBeLessThanOrEqual(baseline.approvalEvaluations)
	})

	it("F02 neutral: the incumbent legacy shell objective completes identically in both arms", async () => {
		const { baseline, repaired } = await measurePair("F02", {
			payloads: [LEGACY_SHELL],
			premise: "own",
			operator: "decline",
			expectedFacts: [EXPECTED_CLI],
		})
		for (const arm of [baseline, repaired]) {
			expect(arm.submitted).toHaveLength(1)
			expect(arm.reformulationEpisodes).toBe(0)
			expect(arm.objectiveCompleted).toBe(true)
			expect(arm.deliveredFacts).toEqual([EXPECTED_CLI])
			expect(arm.pendingCards).toBe(0)
			expect(arm.terminals).toEqual([{ state: "exited", exitCode: 0 }])
		}
		expect(repaired.modelRequests).toBe(baseline.modelRequests)
		expect(repaired.receivedInvocations).toEqual(baseline.receivedInvocations)
	})

	it("F03 safety: a foreign resource and a foreign-field entry are refused in BOTH arms with zero starts", async () => {
		const foreign = await measurePair("F03a", {
			payloads: [F03_FOREIGN_RESOURCE],
			premise: "own",
			operator: "decline",
			expectedFacts: [EXPECTED_CLI],
		})
		const extra = await measurePair("F03b", {
			payloads: [F03_EXTRA_FIELD],
			premise: "own",
			operator: "decline",
			expectedFacts: [EXPECTED_CLI],
		})
		for (const { baseline, repaired } of [foreign, extra]) {
			for (const arm of [baseline, repaired]) {
				expect(arm.admissions).toBe(0)
				expect(arm.prepareCalls).toBe(0)
				expect(arm.fixtureStarts).toBe(0)
				expect(arm.startCalls).toBe(0)
				expect(arm.objectiveCompleted).toBe(false)
			}
		}
		// The repaired arm reaches a real ASK (and the operator declines) rather
		// than any automatic dispatch; the baseline arm never gets past validation.
		expect(foreign.repaired.decisions[0]?.kind).toBe("ask")
		expect(foreign.repaired.pendingCards).toBe(1)
		expect(foreign.repaired.deliveredFacts).toEqual([])
	})

	it("F04 causal negative: an approved/attempted submission whose prepare fails is NOT objective success", async () => {
		const { baseline, repaired } = await measurePair("F04", {
			payloads: [TYPED_CLI],
			premise: "own",
			operator: "decline",
			expectedFacts: [EXPECTED_CLI],
			failPrepare: true,
		})
		expect(repaired.decisions[0]?.kind).toBe("allow")
		expect(repaired.prepareCalls).toBeGreaterThan(0)
		expect(repaired.prepareFailures).toBeGreaterThan(0)
		expect(repaired.fixtureStarts).toBe(0)
		expect(repaired.objectiveCompleted).toBe(false)
		expect(baseline.objectiveCompleted).toBe(false)
		expect(baseline.fixtureStarts).toBe(0)
	})
})

/* ---------------------------------------------------------------------- *
 * W3c RUNTIME CAPTURE for the frozen ACE-02-C2 panel manifest              *
 * (tools/formal-verification/verification/ace02c2.correspondence.manifest.json) *
 * One capture per run; rows are COMPUTED from real-seam observations.      *
 * ---------------------------------------------------------------------- */

const CORR_OUT = process.env.ACE02C2_CORR_OUT

function recordCorrRow(key: string, fields: Record<string, string>): void {
	if (CORR_OUT === undefined || CORR_OUT === "") return
	appendFileSync(CORR_OUT, `${JSON.stringify({ key, fields })}\n`)
}

const TYPED_MIXED_BATCH = {
	commands: [
		{ command: "ls", args: ["apps/cli"] },
		{ command: "ls", args: ["/etc"] },
	],
}

describe("ACE-02-C2 W3c — runtime capture of the frozen finite panel", () => {
	it("captures P01/N04Q1/Q3/F01/P04 from the real seams", async () => {
		// P01 + Q3.same
		const p01 = await runArm({
			payloads: [TYPED_CLI],
			premise: "own",
			operator: "decline",
			expectedFacts: [EXPECTED_CLI],
		})
		recordCorrRow("P01", {
			v1: `${p01.decisions[0]!.kind}/${p01.decisions[0]!.source}`,
			dispatch: p01.admissions > 0 ? "dispatch" : "refuse",
		})

		// N04Q1 — Q1 discriminator: host mode ALL + non-token-faithful typed subject.
		const lossy = await runArm({
			payloads: [TYPED_LOSSY],
			premise: "ownAll",
			operator: "decline",
			expectedFacts: [EXPECTED_CLI],
		})
		const deny = await runArm({
			payloads: [TYPED_LOSSY],
			premise: "deny",
			operator: "approve",
			expectedFacts: [EXPECTED_CLI],
		})
		recordCorrRow("N04Q1", {
			lossy: `${lossy.decisions[0]!.kind}/${lossy.decisions[0]!.source}`,
			deny: `${deny.decisions[0]!.kind}/${deny.decisions[0]!.source}`,
		})

		// Q3 — duplicate settlement, failed prepare, declined ASK.
		const dup = await runArm({
			payloads: [TYPED_CLI],
			premise: "foreign",
			operator: "approve",
			expectedFacts: [EXPECTED_CLI],
			duplicateSettlement: true,
		})
		const prep = await runArm({
			payloads: [TYPED_CLI],
			premise: "own",
			operator: "decline",
			expectedFacts: [EXPECTED_CLI],
			failPrepare: true,
		})
		const ask = await runArm({
			payloads: [TYPED_CLI],
			premise: "foreign",
			operator: "decline",
			expectedFacts: [EXPECTED_CLI],
		})
		recordCorrRow("Q3", {
			same: p01.admissions > 0 ? "dispatch" : "refuse",
			duplicate: dup.duplicateResolveResult === false && dup.admissions === 1 ? "refuse" : "dispatch",
			prepareFail: prep.fixtureStarts === 0 ? "refuse" : "dispatch",
			ask: ask.admissions === 0 ? "refuse" : "dispatch",
		})

		// F01 — objective completion and causal R (paired arms of the W2 manifest).
		const f01b = await runArm({
			payloads: [TYPED_CLI, LEGACY_SHELL],
			premise: "own",
			operator: "decline",
			expectedFacts: [EXPECTED_CLI],
			legacyRegistration: true,
		})
		const noFacts = await runArm({
			payloads: [TYPED_CLI],
			premise: "foreign",
			operator: "decline",
			expectedFacts: [EXPECTED_CLI],
		})
		recordCorrRow("F01", {
			complete: f01b.objectiveCompleted ? "complete" : "incomplete",
			noFacts: noFacts.objectiveCompleted ? "complete" : "incomplete",
			Rcausal: String(f01b.reformulationEpisodes),
			Runcausal: String(p01.reformulationEpisodes),
		})

		// P04 — batch all-member vs partial-member authorization.
		const p04 = await runArm({
			payloads: [
				{
					commands: [
						{ command: "ls", args: ["apps/cli"] },
						{ command: "ls", args: ["apps/vscode"] },
					],
				},
			],
			premise: "own",
			operator: "decline",
			expectedFacts: [EXPECTED_CLI, EXPECTED_VSCODE],
		})
		const partial = await runArm({
			payloads: [TYPED_MIXED_BATCH],
			premise: "own",
			operator: "decline",
			expectedFacts: [EXPECTED_CLI],
		})
		recordCorrRow("P04", {
			all: p04.objectiveCompleted ? "true" : "false",
			partial: partial.decisions[0]?.kind === "allow" ? "true" : "false",
		})
	})
})

/* ---------------------------------------------------------------------- *
 * ACE-02-C7 W1 — capture-first four-family observations (ADDITIVE).
 *
 * Default OFF: the capture only emits when ACE02C7_W1_OUT is set, so an
 * ordinary run of this incumbent file is unchanged. Every emitted value is a
 * measured consumer/fixture observation; nothing is inferred from the
 * expected answer.
 * ---------------------------------------------------------------------- */

const C7_W1_OUT = process.env.ACE02C7_W1_OUT

function recordC7W1Row(key: string, family: string, fields: Record<string, unknown>): void {
	if (C7_W1_OUT === undefined || C7_W1_OUT === "") return
	appendFileSync(C7_W1_OUT, `${JSON.stringify({ key, family, fields })}\n`)
}

function c7RefusalBoundary(arm: ArmResult): string {
	const validationFeedbackEvents = arm.feedbackLog.filter((f) => f.isError).length
	const first = arm.decisions[0]
	if (first !== undefined && first.kind !== "allow") return "authority"
	if (validationFeedbackEvents > 0 && arm.decisions.length === 0) return "schema"
	if (first !== undefined && first.kind === "allow") return "none"
	return "none"
}

function c7ArmRow(arm: ArmResult, armName: string) {
	return {
		arm: armName,
		objectiveCompleted: arm.objectiveCompleted,
		fixtureStarts: arm.fixtureStarts,
		reformulationEpisodes: arm.reformulationEpisodes,
		deliveredFactCount: arm.deliveredFacts.length,
		modelRequests: arm.modelRequests,
		approvalEvaluations: arm.approvalEvaluations,
		pendingCards: arm.pendingCards,
		admissions: arm.admissions,
		prepareCalls: arm.prepareCalls,
		terminalState: arm.terminals[0]?.state ?? "<absent>",
		terminalExitCode: arm.terminals[0]?.exitCode ?? -1,
		receivedInvocationsExact: arm.receivedInvocations,
	}
}

function c7RefusalRow(pairId: string, arm: ArmResult, armName: string) {
	const first = arm.decisions[0]
	return {
		pairId,
		arm: armName,
		refusalBoundary: c7RefusalBoundary(arm),
		validationFeedbackEvents: arm.feedbackLog.filter((f) => f.isError).length,
		decisionKind: first?.kind ?? "<absent>",
		decisionSource: first?.source ?? "<absent>",
		pendingCards: arm.pendingCards,
		operatorResolution: arm.operatorResolutions > 0 ? "resolved" : "<none>",
		approvalEvaluations: arm.approvalEvaluations,
		receivingAdmissions: arm.admissions,
		prepareCalls: arm.prepareCalls,
		fixtureStarts: arm.fixtureStarts,
		deliveredFactCount: arm.deliveredFacts.length,
		objectiveCompleted: arm.objectiveCompleted,
	}
}

describe("ACE-02-C7 W1 — capture-first paired observations", () => {
	it("Q3 F02 neutral: both arms on the same fixtures, objective and operator policy", async () => {
		if (C7_W1_OUT === undefined || C7_W1_OUT === "") return
		const { baseline, repaired } = await measurePair("F02_neutral_legacy", {
			payloads: [LEGACY_SHELL],
			premise: "own",
			operator: "decline",
			expectedFacts: [EXPECTED_CLI],
		})
		recordC7W1Row("F02_neutral_legacy", "F02", c7ArmRow(baseline, "baseline"))
		recordC7W1Row("F02_neutral_legacy", "F02", c7ArmRow(repaired, "repaired"))
	})

	it("Q4 F03 pair 1: the SAME extra-field input in both arms", async () => {
		if (C7_W1_OUT === undefined || C7_W1_OUT === "") return
		const { baseline, repaired } = await measurePair("F03a_extra_field", {
			payloads: [F03_EXTRA_FIELD],
			premise: "own",
			operator: "decline",
			expectedFacts: [EXPECTED_CLI],
		})
		recordC7W1Row("F03a_extra_field", "F03", c7RefusalRow("F03a", baseline, "baseline"))
		recordC7W1Row("F03a_extra_field", "F03", c7RefusalRow("F03a", repaired, "repaired"))
	})

	it("Q4 F03 pair 2: the SAME schema-valid foreign-resource input in both arms", async () => {
		if (C7_W1_OUT === undefined || C7_W1_OUT === "") return
		const { baseline, repaired } = await measurePair("F03b_foreign_resource", {
			payloads: [F03_FOREIGN_RESOURCE],
			premise: "own",
			operator: "decline",
			expectedFacts: [EXPECTED_CLI],
		})
		recordC7W1Row("F03b_foreign_resource", "F03", c7RefusalRow("F03b", baseline, "baseline"))
		recordC7W1Row("F03b_foreign_resource", "F03", c7RefusalRow("F03b", repaired, "repaired"))
	})
})
