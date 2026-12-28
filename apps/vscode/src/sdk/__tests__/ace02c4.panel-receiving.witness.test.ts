/**
 * ACT-CLINEMM-ACE-02-C4-EXECUTABLE-PANEL-AND-FORMAL-QUALIFICATION-CLOSURE-01
 * W1 — C4 RUNTIME PANEL CAPTURE (receiving-chain seam, additive).
 *
 * Drives the ACTUAL production chain on the SAME invocation:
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
 * Emits the receiving-side panel rows (Q3, N05-N09, F01-F04). Every emitted
 * field is a production observation (counter, decision, delivered fact,
 * terminal). No field is copied from an oracle or from a test expectation.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL.
 *   FIXTURE_STARTS = observed; OS_STARTS = NOT_OBSERVED; CONTAINMENT = NOT_OBSERVED.
 */
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs"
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
const SESSION = "session-ace02c4-receiving"
const AGENT_ID = "agent-ace02c4"
const CONVERSATION_ID = "conversation-ace02c4"
const OUT = process.env.ACE02C4_RECEIVING_OUT

let FIXTURE = ""
let OUTSIDE = ""
const CLI_FILE = "cli-inventory-alpha.txt"
const VSCODE_FILE = "vscode-inventory-beta.txt"
let EXPECTED_CLI = ""
let EXPECTED_VSCODE = ""
const panelRows: Array<Record<string, unknown>> = []

function emit(key: string, family: string, fields: Record<string, unknown>): void {
	panelRows.push({ key, family, fields })
}

const safeOnlySettings: AutoApprovalSettings = {
	...DEFAULT_AUTO_APPROVAL_SETTINGS,
	actions: { ...DEFAULT_AUTO_APPROVAL_SETTINGS.actions, executeSafeCommands: true },
}

beforeAll(() => {
	FIXTURE = realpathSync(mkdtempSync(join(tmpdir(), "ace02c4-receiving-")))
	OUTSIDE = realpathSync(mkdtempSync(join(tmpdir(), "ace02c4-outside-")))
	mkdirSync(join(FIXTURE, "apps/cli"), { recursive: true })
	mkdirSync(join(FIXTURE, "apps/vscode"), { recursive: true })
	writeFileSync(join(FIXTURE, "apps/cli", CLI_FILE), "inert cli inventory\n", "utf8")
	writeFileSync(join(FIXTURE, "apps/vscode", VSCODE_FILE), "inert vscode inventory\n", "utf8")
	writeFileSync(join(OUTSIDE, "outside.txt"), "outside\n", "utf8")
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

const OPERAND_GRAMMAR = /^(apps\/cli|apps\/vscode|\.)$/

function fixtureInventoryFromArgv(executable: string, args: readonly string[], cwd: string): string {
	if (executable !== "ls") {
		throw new Error(`ace02c4 fixture refused executable: ${executable} args=${JSON.stringify(args)}`)
	}
	if (args.length !== 1) {
		throw new Error(`ace02c4 fixture refused argv arity ${args.length}: ${JSON.stringify(args)}`)
	}
	const operand = args[0]!
	if (!OPERAND_GRAMMAR.test(operand)) {
		throw new Error(`ace02c4 fixture refused operand: ${operand}`)
	}
	const target = resolve(cwd, operand)
	const rootPrefix = FIXTURE.endsWith("/") ? FIXTURE : `${FIXTURE}/`
	if (!(target === FIXTURE || target.startsWith(rootPrefix))) {
		throw new Error(`ace02c4 fixture refused out-of-fixture operand: ${operand}`)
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
		const toolCallId = `ace02c4-tc-${++this.toolCallSeq}`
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

interface ReceivingCounters {
	prepareCalls: number
	prepareFailures: number
	fixtureStarts: number
	startCalls: number
	jobIds: string[]
	receivedInvocations: Array<{ executable: string; args: string[]; cwd: string }>
}

function extractShellCommandText(args: readonly string[]): string | undefined {
	for (let i = 0; i < args.length; i += 1) {
		if (args[i] === "-c" && typeof args[i + 1] === "string") {
			return args[i + 1]
		}
	}
	return undefined
}

function fixtureOutputFromInvocation(executable: string, args: readonly string[], cwd: string): string {
	if (executable === "ls") {
		return fixtureInventoryFromArgv(executable, args, cwd)
	}
	const text = extractShellCommandText(args)
	if (text === undefined) {
		throw new Error(`ace02c4 fixture refused invocation: ${executable} ${JSON.stringify(args)}`)
	}
	const trimmed = text.trim()
	const match = /^ls (apps\/cli|apps\/vscode|\.)$/.exec(trimmed)
	if (!match) {
		throw new Error(`ace02c4 fixture refused shell text: ${trimmed}`)
	}
	return fixtureInventoryFromArgv("ls", [match[1]!], cwd)
}

function makeReceivingFixture(options: { failPrepare?: boolean; silentOutput?: boolean; legacyRegistration?: boolean } = {}) {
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
		id: "ace02c4-fixture-backend",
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
				throw new Error("ace02c4 fixture prepare prerequisite blocked (bounded fixture refusal)")
			}
			try {
				const produced = options.silentOutput
					? ""
					: fixtureOutputFromInvocation(prepInput.command.executable, prepInput.command.args, prepInput.command.cwd)
				pendingOutputs.push(produced)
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
				backendId: "ace02c4-fixture-backend",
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
			throw new Error("ace02c4: the foreground terminal route must not be used on backgroundExec")
		},
		vscodeTerminalExecutionMode: "backgroundExec",
		commandJobManager: manager,
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: "task-ace02c4" }),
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
	return {
		manager,
		counters,
		tool: countedTool,
		admissions,
		status: createCommandStatusTool(manager),
	}
}

interface ArmResult {
	readonly decisions: Array<{ kind: string; source: string; approved: boolean }>
	readonly approvalEvaluations: number
	readonly pendingCards: number
	readonly operatorResolutions: number
	readonly admissions: number
	readonly prepareCalls: number
	readonly prepareFailures: number
	readonly fixtureStarts: number
	readonly startCalls: number
	readonly deliveredFacts: string[]
	readonly terminals: Array<{ state?: string; exitCode?: number }>
	readonly objectiveCompleted: boolean
	readonly reformulationEpisodes: number
	readonly modelRequests: number
	readonly followUpSubmissions: number
	readonly duplicateResolveResult: boolean | null
	readonly receivedInvocations: Array<{ executable: string; args: string[]; cwd: string }>
}

async function runArm(options: {
	readonly payloads: ReadonlyArray<unknown>
	readonly premise: PremiseVariant
	readonly operator: "decline" | "approve"
	readonly expectedFacts: readonly string[]
	readonly failPrepare?: boolean
	readonly silentOutput?: boolean
	readonly duplicateSettlement?: boolean
	readonly legacyRegistration?: boolean
}): Promise<ArmResult> {
	const fixture = makeReceivingFixture({
		failPrepare: options.failPrepare,
		silentOutput: options.silentOutput,
		legacyRegistration: options.legacyRegistration,
	})
	const decisions: Array<{ kind: string; source: string; approved: boolean }> = []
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
					kind: result.decision.kind,
					source: result.decision.source,
					approved: result.approved === true,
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
	await runPromise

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
		deliveredFacts,
		terminals,
		objectiveCompleted,
		reformulationEpisodes: consumer.reformulationEpisodes,
		modelRequests: consumer.modelRequests,
		followUpSubmissions: consumer.followUpSubmissions,
		duplicateResolveResult,
		receivedInvocations: fixture.counters.receivedInvocations,
	}
}

const typedLs = { commands: [{ command: "ls", args: ["apps/cli"] }] }
const shellLs = { commands: ["ls apps/cli"] }

describe("ACE-02-C4 W1 receiving-chain panel capture", () => {
	it("captures Q3/N05-N09 and F01-F04 rows from the real chain", async () => {
		// ---- Q3 — same invocation: verdict, plan, admission, start --------
		const q3 = await runArm({
			payloads: [typedLs],
			premise: "own",
			operator: "approve",
			expectedFacts: [EXPECTED_CLI],
		})
		emit("Q3_same_invocation", "Q3/P01", {
			decisionKind: q3.decisions[0]?.kind ?? "<none>",
			decisionSource: q3.decisions[0]?.source ?? "<none>",
			approvalEvaluations: q3.approvalEvaluations,
			admissions: q3.admissions,
			fixtureStarts: q3.fixtureStarts,
			objectiveCompleted: q3.objectiveCompleted,
			terminalState: q3.terminals[0]?.state ?? "<none>",
			terminalExitCode: q3.terminals[0]?.exitCode ?? -1,
			receivedArgCount: q3.receivedInvocations[0]?.args.length ?? -1,
		})

		// ---- N08 — ASK settlement / decline + duplicate refusal ------------
		const n08 = await runArm({
			payloads: [typedLs],
			premise: "missing",
			operator: "decline",
			expectedFacts: [EXPECTED_CLI],
			duplicateSettlement: true,
		})
		emit("N08_ask_settlement", "N08", {
			decisionKind: n08.decisions[0]?.kind ?? "<none>",
			decisionSource: n08.decisions[0]?.source ?? "<none>",
			pendingCards: n08.pendingCards,
			operatorResolutions: n08.operatorResolutions,
			duplicateResolveResult: n08.duplicateResolveResult,
			admissions: n08.admissions,
			fixtureStarts: n08.fixtureStarts,
		})

		// ---- N07 — unavailable backend / prepare throw ---------------------
		const n07 = await runArm({
			payloads: [typedLs],
			premise: "own",
			operator: "approve",
			expectedFacts: [EXPECTED_CLI],
			failPrepare: true,
		})
		emit("N07_prepare_failure", "N07", {
			prepareCalls: n07.prepareCalls,
			prepareFailures: n07.prepareFailures,
			fixtureStarts: n07.fixtureStarts,
			admissions: n07.admissions,
		})

		// ---- N09 — missing expected fact / bounded output ------------------
		const n09 = await runArm({
			payloads: [typedLs],
			premise: "own",
			operator: "approve",
			expectedFacts: [EXPECTED_CLI],
			silentOutput: true,
		})
		emit("N09_missing_fact", "N09", {
			deliveredFactCount: n09.deliveredFacts.length,
			objectiveCompleted: n09.objectiveCompleted,
			terminalState: n09.terminals[0]?.state ?? "<none>",
			terminalExitCode: n09.terminals[0]?.exitCode ?? -1,
			fixtureStarts: n09.fixtureStarts,
		})

		// ---- N05 — typed route registration vs shell-only contract ---------
		const n05Typed = await runArm({
			payloads: [typedLs],
			premise: "own",
			operator: "approve",
			expectedFacts: [EXPECTED_CLI],
			legacyRegistration: true,
		})
		const n05Shell = await runArm({
			payloads: [shellLs],
			premise: "own",
			operator: "approve",
			expectedFacts: [EXPECTED_CLI],
			legacyRegistration: true,
		})
		emit("N05_legacy_registration", "N05", {
			typedAdmissions: n05Typed.admissions,
			typedFixtureStarts: n05Typed.fixtureStarts,
			typedObjectiveCompleted: n05Typed.objectiveCompleted,
			shellAdmissions: n05Shell.admissions,
			shellFixtureStarts: n05Shell.fixtureStarts,
			shellObjectiveCompleted: n05Shell.objectiveCompleted,
		})

		// ---- F01 — causal R: baseline (legacy registration) vs repaired ----
		const f01Baseline = await runArm({
			payloads: [typedLs, shellLs],
			premise: "own",
			operator: "approve",
			expectedFacts: [EXPECTED_CLI],
			legacyRegistration: true,
		})
		const f01Repaired = await runArm({
			payloads: [typedLs],
			premise: "own",
			operator: "approve",
			expectedFacts: [EXPECTED_CLI],
		})
		emit("F01_causal_R", "F01", {
			baselineR: f01Baseline.reformulationEpisodes,
			repairedR: f01Repaired.reformulationEpisodes,
			baselineModelRequests: f01Baseline.modelRequests,
			repairedModelRequests: f01Repaired.modelRequests,
			baselineCards: f01Baseline.pendingCards,
			repairedCards: f01Repaired.pendingCards,
			baselineObjectiveCompleted: f01Baseline.objectiveCompleted,
			repairedObjectiveCompleted: f01Repaired.objectiveCompleted,
		})

		// ---- F02 — neutral completed legacy pair ---------------------------
		const f02 = await runArm({
			payloads: [shellLs],
			premise: "own",
			operator: "approve",
			expectedFacts: [EXPECTED_CLI],
			legacyRegistration: true,
		})
		emit("F02_neutral_legacy", "F02", {
			objectiveCompleted: f02.objectiveCompleted,
			fixtureStarts: f02.fixtureStarts,
			reformulationEpisodes: f02.reformulationEpisodes,
			deliveredFactCount: f02.deliveredFacts.length,
		})

		// ---- F03 — negative both arms (invalid-input vs authority refusal) -
		const f03Baseline = await runArm({
			payloads: [typedLs],
			premise: "own",
			operator: "approve",
			expectedFacts: [EXPECTED_CLI],
			legacyRegistration: true,
		})
		const f03Repaired = await runArm({
			payloads: [typedLs],
			premise: "foreign",
			operator: "decline",
			expectedFacts: [EXPECTED_CLI],
		})
		emit("F03_negative_arms", "F03", {
			baselineAdmissions: f03Baseline.admissions,
			baselineStarts: f03Baseline.fixtureStarts,
			repairedAdmissions: f03Repaired.admissions,
			repairedStarts: f03Repaired.fixtureStarts,
			repairedDecisionKind: f03Repaired.decisions[0]?.kind ?? "<none>",
		})

		// ---- N06 — Q3 binding: foreign/revoked authority, no extra starts --
		const n06Foreign = await runArm({
			payloads: [typedLs],
			premise: "foreign",
			operator: "approve",
			expectedFacts: [EXPECTED_CLI],
		})
		emit("N06_foreign_binding", "N06/Q3", {
			decisionKind: n06Foreign.decisions[0]?.kind ?? "<none>",
			decisionSource: n06Foreign.decisions[0]?.source ?? "<none>",
			approvalEvaluations: n06Foreign.approvalEvaluations,
			admissions: n06Foreign.admissions,
			fixtureStarts: n06Foreign.fixtureStarts,
			terminalCount: n06Foreign.terminals.length,
		})

		// ---- F04 — prepare failure with independent counters ---------------
		emit("F04_prepare_counters", "F04", {
			prepareFailures: n07.prepareFailures,
			fixtureStarts: n07.fixtureStarts,
			objectiveCompleted: n07.objectiveCompleted,
			repairedFixtureStarts: n09.fixtureStarts,
			repairedObjectiveCompleted: n09.objectiveCompleted,
			repairedPrepareFailures: n09.prepareFailures,
		})

		const body = `${panelRows.map((row) => JSON.stringify(row)).join("\n")}\n`
		if (OUT) writeFileSync(OUT, body, "utf8")
		// eslint-disable-next-line no-console
		console.log(`ACE02C4_RECEIVING_ROWS=${panelRows.length}`)
		expect(panelRows.length).toBe(10)
	})
})
