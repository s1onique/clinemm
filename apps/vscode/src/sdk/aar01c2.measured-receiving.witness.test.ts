/**
 * ACT-CLINEMM-AAR-01-C3-MEASURED-WITNESS-ADMISSION-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01
 * W1 — MEASURED receiving panel (C3-corrected successor of the C2 witness at
 * the same admitted path; the C2 report is superseded by this ACT).
 *
 * C3 bounded corrections (test-owned ONLY, PRODUCTION_DELTA=NONE):
 *  - P03 is a NEUTRAL single-objective row (CLI sentinel only);
 *  - the reformulation episode counter is CAUSAL: it increments only on an
 *    actual follow-up submission linked to observed NON-ADMISSION feedback;
 *  - supporting controls: approved-but-failed-prepare, started-but-silent;
 *  - decision INPUTS are captured at the ACTUAL DI seams of the production
 *    callback (resolveHostAuthorization / getHelper / the EXISTING
 *    buildStructuredOperandEvidence seam), never by an independent replay.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM. NOT LIVE.
 *
 * The C1 panel (aar01c1.paired-reformulation-panel.test.ts) counted an approval
 * as a dispatch and pushed "facts" from command spelling. This witness measures
 * the ACTUAL receiving boundary instead:
 *
 *   AgentRuntime (REAL @cline/agents) -> requestToolApproval
 *     -> SdkInteractionCoordinator.handleRequestToolApproval (REAL)
 *     -> buildSdkControllerEvaluateCommandToolApproval (REAL host callback;
 *        baseline arm disables ONLY the C1 supplemental-operand handoff)
 *     -> runtime-owned dispatch of the REAL registered `run_commands` tool
 *     -> CommandJobManager.start -> sandboxBackend.prepare (observed)
 *        -> spawnFactory (FIXTURE_STARTS, observed)
 *     -> delivered tool result + command_status terminal observation
 *
 * The fixture backend is an INERT, fixture-owned read-only inventory operation
 * derived from the exact received invocation and cwd. No OS child is created:
 * FIXTURE_STARTS is observed, OS_STARTS=NOT_OBSERVED. Unexpected invocations
 * are refused BEFORE any filesystem access.
 */
import { randomUUID } from "node:crypto"
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { AgentRuntime, type AgentTool } from "@cline/agents"
import type {
	CommandCapability,
	CommandInvocation,
	SandboxBackend,
	SandboxPreparedInvocation,
	SupervisableShellProcess,
} from "@cline/core"
import { buildPathAuthorityEvidence } from "@cline/core"
import {
	buildStructuredLiteralOperandEvidence,
	collectStructuredLiteralOperandInventory,
	evaluateStructuredCommandRisk,
} from "@cline/core/internal/command-risk-internal"
import { defaultParserHelperLocator, MvdanShHelper } from "@cline/core/internal/parser-helper-runtime"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentToolContext } from "@cline/shared"
import { type AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { CommandJobManager } from "./command-job-manager"
import { createCommandStatusTool } from "./command-status-tool"
import { buildSdkControllerEvaluateCommandToolApproval } from "./SdkController"
import { SdkInteractionCoordinator, type ToolApprovalRequest } from "./sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "./sdk-message-coordinator"
import { getCommandHostAuthorization } from "./sdk-tool-policies"
import { resolveSessionHostAuthorization } from "./session-auto-approval"
import { createTaskProxy } from "./task-proxy"
import { createVscodeRunCommandsTool } from "./vscode-run-commands-tool"

vi.mock("./webview-grpc-bridge", () => ({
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
vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: { captureTerminalUserIntervention: () => {}, captureTerminalExecution: () => {} },
}))

const parserHelper = new MvdanShHelper(defaultParserHelperLocator())
const SESSION = "session-aar01c2-panel"
const AGENT_ID = "agent-aar01c2"
const CONVERSATION_ID = "conversation-aar01c2"

/**
 * Fixture-owned harmless workspace. The two inventory sentinels are
 * INDEPENDENTLY GENERATED per run (distinct names) and the expected facts are
 * established from the created fixture BEFORE any arm runs.
 */
let FIXTURE = ""
const CLI_SENTINEL = `cli-inventory-${randomUUID().slice(0, 8)}.txt`
const VSCODE_SENTINEL = `vscode-inventory-${randomUUID().slice(0, 8)}.txt`
let EXPECTED_CLI = ""
let EXPECTED_VSCODE = ""

const safeOnlySettings: AutoApprovalSettings = {
	...DEFAULT_AUTO_APPROVAL_SETTINGS,
	actions: { ...DEFAULT_AUTO_APPROVAL_SETTINGS.actions, executeSafeCommands: true },
}

beforeAll(() => {
	FIXTURE = realpathSync(mkdtempSync(join(tmpdir(), "aar01c2-panel-")))
	mkdirSync(join(FIXTURE, "apps/cli"), { recursive: true })
	mkdirSync(join(FIXTURE, "apps/vscode"), { recursive: true })
	writeFileSync(join(FIXTURE, "apps/cli", CLI_SENTINEL), "inert cli inventory\n", "utf8")
	writeFileSync(join(FIXTURE, "apps/vscode", VSCODE_SENTINEL), "inert vscode inventory\n", "utf8")
	// Expected facts are derived from the fixture itself, never from a label.
	EXPECTED_CLI = readdirSync(join(FIXTURE, "apps/cli")).sort().join("\n")
	EXPECTED_VSCODE = readdirSync(join(FIXTURE, "apps/vscode")).sort().join("\n")
})

afterAll(() => {
	try {
		if (FIXTURE) rmSync(FIXTURE, { recursive: true, force: true })
	} catch {
		/* best effort */
	}
})

function resolveTaskAllAuthorization(requestInput: unknown) {
	const evidence = buildPathAuthorityEvidence({
		workspaceRoots: [FIXTURE],
		cwd: FIXTURE,
		command: requestInput,
	})
	const base = getCommandHostAuthorization(
		"run_commands",
		safeOnlySettings,
		undefined,
		{
			workspaceRoots: evidence.ok ? evidence.evidence.roots : undefined,
			cwd: evidence.ok ? (evidence.evidence.cwd ?? undefined) : undefined,
			pathAuthorityEvidence: evidence.ok ? evidence.evidence : undefined,
		},
		requestInput,
	)
	return { hostAuthorization: resolveSessionHostAuthorization(base, "all") ?? base, evidence }
}

/** Actual captured parser result object per invocation (never serialized). */
function toOperandObservations(
	operands: ReadonlyArray<{ operand: string; resolvedRealPath: string | null; contained: boolean; reason: string }>,
): OperandObservation[] {
	return operands.map((o) => ({
		operand: o.operand,
		resolved: o.resolvedRealPath !== null,
		contained: o.contained,
		reason: o.reason,
	}))
}

function captureCommandText(requestInput: unknown): string | null {
	if (requestInput === null || typeof requestInput !== "object") return null
	const commands = (requestInput as { commands?: unknown }).commands
	if (!Array.isArray(commands) || commands.length === 0) return null
	const first = commands[0]
	if (typeof first === "string") return first
	if (first !== null && typeof first === "object") {
		const nested = (first as { command?: unknown }).command
		if (typeof nested === "string") return nested
	}
	return null
}

function projectCapture(record: CapturedInvocation): CapturedInvocationProjection {
	const { parserResult: _parserResult, ...rest } = record
	return rest
}

// ---------------------------------------------------------------------------
// Inert fixture receiving backend (strictly limited read-only inventory)
// ---------------------------------------------------------------------------

/** Strictly limited grammar: one or two literal `ls <path>` members, no shell metas. */
const INVENTORY_GRAMMAR = /^ls ([A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*)(?:; ls ([A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*))?$/

/**
 * The fixture receives the admitted invocation verbatim: `args` carries the
 * shell `-c <command text>` pair (the fixture backend sees
 * `executable: "unknown"` because the sandbox prepare step owns the final
 * executable resolution). The command text is the ONLY thing selected here;
 * it is then constrained by INVENTORY_GRAMMAR before ANY filesystem access.
 */
function extractShellCommandText(invocation: { executable: string; args: readonly string[] }): string | undefined {
	for (let i = 0; i < invocation.args.length; i += 1) {
		if (invocation.args[i] === "-c" && typeof invocation.args[i + 1] === "string") {
			return invocation.args[i + 1]
		}
	}
	return undefined
}

function fixtureInventory(commandText: string, cwd: string): string {
	const match = INVENTORY_GRAMMAR.exec(commandText.trim())
	if (!match) throw new Error(`aar01c2 fixture refused unexpected invocation: ${commandText}`)
	const operands = [match[1], match[2]].filter((v): v is string => typeof v === "string")
	const rootPrefix = FIXTURE.endsWith("/") ? FIXTURE : `${FIXTURE}/`
	const blocks: string[] = []
	for (const operand of operands) {
		const target = resolve(cwd, operand)
		if (!(target === FIXTURE || target.startsWith(rootPrefix))) {
			throw new Error(`aar01c2 fixture refused out-of-fixture operand: ${operand}`)
		}
		blocks.push(readdirSync(target).sort().join("\n"))
	}
	return `${blocks.join("\n")}\n`
}

let supervisorPid = 820000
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

interface ReceivingFixture {
	readonly manager: CommandJobManager
	readonly counters: ReceivingCounters
	readonly tool: AgentTool
	readonly admissions: Array<{ toolCallId: string | undefined; input: unknown }>
	readonly status: ReturnType<typeof createCommandStatusTool>
}

function makeReceivingFixture(options: { failPrepare?: boolean; silentOutput?: boolean } = {}): ReceivingFixture {
	const counters: ReceivingCounters = {
		prepareCalls: 0,
		prepareFailures: 0,
		fixtureStarts: 0,
		startCalls: 0,
		jobIds: [],
		receivedInvocations: [],
	}
	let pendingOutput = ""
	const backend: SandboxBackend = {
		id: "aar01c2-fixture-backend",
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
				throw new Error("aar01c2 fixture prepare prerequisite blocked (bounded fixture refusal)")
			}
			try {
				// The delivered output derives ONLY from the EXACT received
				// invocation + cwd and the fixture contents. Unexpected
				// invocations are refused BEFORE any filesystem access.
				const text = extractShellCommandText({
					executable: prepInput.command.executable,
					args: prepInput.command.args,
				})
				if (text === undefined) {
					throw new Error("aar01c2 fixture refused invocation without a shell command text")
				}
				pendingOutput = options.silentOutput ? "" : fixtureInventory(text, prepInput.command.cwd)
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
				backendId: "aar01c2-fixture-backend",
				cleanup: async () => {},
			}
		},
	}
	const manager = new CommandJobManager({
		maxTerminalJobs: 4,
		maxWaitBudgetMs: 50,
		spawnFactory: () => {
			counters.fixtureStarts += 1
			return fixtureSupervisor(pendingOutput)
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
			throw new Error("fixture terminal manager is never used in backgroundExec mode")
		},
		vscodeTerminalExecutionMode: "backgroundExec",
		commandJobManager: manager,
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: "task-aar01c2" }),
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
	return { manager, counters, tool: countedTool, admissions, status: createCommandStatusTool(manager) }
}

// ---------------------------------------------------------------------------
// Scripted consumer reacting ONLY to actual delivered feedback
// ---------------------------------------------------------------------------

interface DeliveredFeedback {
	readonly toolName: string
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
					toolName: typeof part.toolName === "string" ? part.toolName : "unknown",
					toolCallId: typeof part.toolCallId === "string" ? part.toolCallId : undefined,
					isError: part.isError === true,
					outputText: JSON.stringify(part.output ?? ""),
				}
			}
		}
	}
	return undefined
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

interface ConsumerDeclaration {
	readonly arm: string
	readonly runId: string
	readonly objectiveShape: string
	readonly followUps: readonly string[]
	readonly expectedFacts: readonly string[]
}

interface EpisodeReceipt {
	readonly episodeIndex: number
	readonly triggeringToolCallId: string | undefined
	readonly triggeringFeedbackIsError: boolean
	readonly triggeringFeedbackConsumed: boolean
	readonly followUpToolCallId: string
	readonly followUpShape: string
}

/**
 * The declared deterministic scripted consumer. IDENTICAL rule in both arms:
 * it reacts ONLY to the actual delivered runtime feedback.
 *
 * CAUSAL R (C3): `reformulationEpisodes` increments ONCE per distinct
 * observed NON-ADMISSION feedback of the submitted objective that actually
 * caused a distinct follow-up submission. It never increments when no
 * follow-up remains, never re-counts the same feedback, and never counts
 * merely because admitted output was incomplete or because the model stopped.
 */
class MeasuredConsumer implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	modelRequests = 0
	reformulationEpisodes = 0
	followUpSubmissions = 0
	readonly submitted: string[] = []
	readonly submittedToolCallIds: string[] = []
	readonly deliveredOutputs: string[] = []
	readonly deliveredFeedback: Array<{ toolCallId: string | undefined; isError: boolean; outputText: string }> = []
	readonly episodeReceipts: EpisodeReceipt[] = []
	private followUpIndex = 0
	private toolCallSeq = 0
	private lastToolCallId: string | undefined
	private readonly feedbackConsumed = new Set<string>()

	constructor(private readonly declaration: ConsumerDeclaration) {}

	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		this.modelRequests += 1
		const events = this.nextEvents(request)
		return (async function* () {
			for (const event of events) yield event
		})()
	}

	private nextToolCallId(): string {
		return `${this.declaration.arm}-${this.declaration.runId.slice(0, 8)}-tc-${++this.toolCallSeq}`
	}

	private nextEvents(request: AgentModelRequest): AgentModelEvent[] {
		const feedback = lastToolFeedback(request)
		if (feedback !== undefined) {
			this.deliveredOutputs.push(feedback.outputText)
			this.deliveredFeedback.push({
				toolCallId: feedback.toolCallId,
				isError: feedback.isError,
				outputText: feedback.outputText,
			})
			const complete =
				!feedback.isError &&
				this.declaration.expectedFacts.length > 0 &&
				this.declaration.expectedFacts.every((fact) => feedback.outputText.includes(fact))
			if (complete) return finishEvents()
			// Distinct feedback is consumed at most once: a repeated request over
			// the same terminal feedback never re-counts and never re-submits.
			const feedbackKey = feedback.toolCallId ?? `anonymous-feedback-${this.deliveredFeedback.length}`
			if (this.feedbackConsumed.has(feedbackKey)) return finishEvents()
			this.feedbackConsumed.add(feedbackKey)
			// OBSERVED non-admission: an error delivery, or a delivery that
			// carries none of the objective's independently established facts.
			const nonAdmission =
				feedback.isError ||
				(this.declaration.expectedFacts.length > 0 &&
					!this.declaration.expectedFacts.some((fact) => feedback.outputText.includes(fact)))
			const linkedToSubmission = feedback.toolCallId !== undefined && feedback.toolCallId === this.lastToolCallId
			if (this.followUpIndex < this.declaration.followUps.length) {
				const shape = this.declaration.followUps[this.followUpIndex]!
				this.followUpIndex += 1
				const toolCallId = this.nextToolCallId()
				this.followUpSubmissions += 1
				this.submitted.push(shape)
				this.submittedToolCallIds.push(toolCallId)
				if (nonAdmission && linkedToSubmission) {
					this.reformulationEpisodes += 1
					this.episodeReceipts.push({
						episodeIndex: this.reformulationEpisodes,
						triggeringToolCallId: feedback.toolCallId,
						triggeringFeedbackIsError: feedback.isError,
						triggeringFeedbackConsumed: true,
						followUpToolCallId: toolCallId,
						followUpShape: shape,
					})
				}
				this.lastToolCallId = toolCallId
				return toolCallEvents(toolCallId, { commands: [shape] })
			}
			return finishEvents()
		}
		const toolCallId = this.nextToolCallId()
		this.submitted.push(this.declaration.objectiveShape)
		this.submittedToolCallIds.push(toolCallId)
		this.lastToolCallId = toolCallId
		return toolCallEvents(toolCallId, {
			commands: [this.declaration.objectiveShape],
		})
	}
}

function sleep(ms: number): Promise<void> {
	return new Promise((res) => setTimeout(res, ms))
}

// ---------------------------------------------------------------------------
// Measured arm run (real runtime + real receiving + declared operator stance)
// ---------------------------------------------------------------------------

type Arm = "baseline" | "repaired"

interface DecisionObservation {
	readonly kind: string | undefined
	readonly source: string | undefined
	readonly refusalClasses: ReadonlyArray<string> | null
	readonly approved: boolean
}

interface OperandObservation {
	readonly operand: string
	readonly resolved: boolean
	readonly contained: boolean
	readonly reason: string
}

/** Test-owned capture record written AT the actual production callback seams. */
interface CapturedInvocation {
	readonly invocationId: string
	readonly arm: Arm
	readonly ordinal: number
	readonly toolName: string
	toolCallId: string | undefined
	readonly requestInput: unknown
	evidence: {
		readonly ok: boolean
		readonly roots: ReadonlyArray<string> | null
		readonly cwd: string | null
		readonly operands: ReadonlyArray<OperandObservation> | null
	} | null
	hostAuthorizationMode: string | undefined
	hostAuthorizationHasPathAuthorityEvidence: boolean
	parserInvoked: boolean
	supplementBuilderState: "not-called" | "returned-undefined" | "returned-unchanged" | "returned-supplemented"
	supplementOperands: ReadonlyArray<OperandObservation> | null
	decisionKind: string | undefined
	decisionSource: string | undefined
	refusalClasses: ReadonlyArray<string> | null
	approved: boolean | undefined
	/** NON-SERIALIZED: the ACTUAL parser result object returned to production. */
	parserResult: unknown
}

type CapturedInvocationProjection = Omit<CapturedInvocation, "parserResult">

interface CaptureSink {
	readonly records: CapturedInvocation[]
	current: CapturedInvocation | null
	pendingToolCallId: string | undefined
	ordinal: number
}

interface ModelInputProjection {
	readonly key: string
	readonly arm: Arm
	readonly invocationId: string
	readonly toolCallId: string | undefined
	readonly commandText: string | null
	readonly parserInvoked: boolean
	readonly parseStatus: string | null
	readonly parseState: "Complete" | "Incomplete"
	readonly parseConfidence: string | null
	readonly literalInventoryComplete: boolean
	readonly leavesFromRiskProjection: ReadonlyArray<{ source: string; operands: ReadonlyArray<string> }>
	readonly literalInventoryLeaves: ReadonlyArray<{ source: string; operands: ReadonlyArray<string> }>
	readonly evidenceOperands: ReadonlyArray<OperandObservation>
	readonly supplementOperands: ReadonlyArray<OperandObservation>
	readonly supplementBuilderState: string
	readonly snapshot: {
		readonly mode: string | undefined
		readonly roots: ReadonlyArray<string>
		readonly cwd: string | null
		readonly grantLive: boolean
		readonly subjectMatches: boolean
	}
	readonly aggregate: string | null
	readonly riskReasons: ReadonlyArray<string> | null
	readonly decisionKind: string | undefined
	readonly decisionSource: string | undefined
	readonly refusalClasses: ReadonlyArray<string> | null
	readonly approved: boolean | undefined
}

interface ArmMeasurement {
	readonly runId: string
	readonly arm: Arm
	readonly key: string
	readonly objectiveShape: string
	readonly decision: DecisionObservation | null
	readonly decisionsByToolCallId: Array<{
		readonly toolCallId: string
		readonly kind: string
		readonly source: string
		readonly refusalClasses: ReadonlyArray<string> | null
	}>
	readonly counters: {
		readonly modelRequests: number
		readonly approvalEvaluations: number
		readonly pendingApprovalCards: number
		readonly operatorDeclines: number
		readonly reformulationEpisodes: number
		readonly followUpSubmissions: number
		readonly receivingAdmissions: number
		readonly prepareAttempts: number
		readonly prepareFailures: number
		readonly fixtureStarts: number
		readonly startCalls: number
	}
	readonly terminal: {
		readonly observed: number
		readonly states: string[]
		readonly exitCodes: Array<number | undefined>
	}
	readonly deliveredFacts: string[]
	readonly objectiveCompleted: boolean
	readonly runStatus: string
	readonly submitted: string[]
	readonly submittedToolCallIds: string[]
	readonly deliveredOutputs: string[]
	readonly deliveredFeedback: Array<{ toolCallId: string | undefined; isError: boolean; outputText: string }>
	readonly episodeReceipts: ReadonlyArray<EpisodeReceipt>
	readonly jobIds: string[]
	readonly receivedInvocations: Array<{ executable: string; args: string[]; cwd: string }>
	readonly captures: ReadonlyArray<CapturedInvocationProjection>
	readonly modelInput: ModelInputProjection | null
}

const OBJECTIVE_SHAPE = "ls apps/cli; ls apps/vscode"
const FOLLOW_UP_SHAPES = ["ls apps/cli", "ls apps/vscode"] as const

function buildApprovalCallback(arm: Arm, runId: string, sink: CaptureSink) {
	const capturedHelper = {
		invoke: async (input: unknown) => {
			const result = await parserHelper.invoke(input as never)
			if (sink.current) {
				sink.current.parserInvoked = true
				sink.current.parserResult = result
			}
			return result
		},
	} as unknown as MvdanShHelper
	return buildSdkControllerEvaluateCommandToolApproval({
		resolveHostAuthorization: async (toolName, requestInput) => {
			const { hostAuthorization, evidence } = resolveTaskAllAuthorization(requestInput)
			// ACTUAL capture at the injected seam: the evidence THIS request
			// really used and the authorization the production decision consumes.
			sink.ordinal += 1
			const record: CapturedInvocation = {
				invocationId: `${arm}:${runId}:inv:${sink.ordinal}`,
				arm,
				ordinal: sink.ordinal,
				toolName,
				toolCallId: sink.pendingToolCallId,
				requestInput,
				evidence: {
					ok: evidence.ok,
					roots: evidence.ok ? [...evidence.evidence.roots] : null,
					cwd: evidence.ok ? (evidence.evidence.cwd ?? null) : null,
					operands: evidence.ok ? toOperandObservations(evidence.evidence.operands) : null,
				},
				hostAuthorizationMode: hostAuthorization.mode,
				hostAuthorizationHasPathAuthorityEvidence: hostAuthorization.pathAuthorityEvidence !== undefined,
				parserInvoked: false,
				supplementBuilderState: "not-called",
				supplementOperands: null,
				decisionKind: undefined,
				decisionSource: undefined,
				refusalClasses: null,
				approved: undefined,
				parserResult: undefined,
			}
			sink.records.push(record)
			sink.current = record
			return { hostAuthorization, toolInput: requestInput }
		},
		getHelper: () => capturedHelper,
		// Baseline disables ONLY the C1 supplemental literal-operand handoff
		// through the EXISTING ablation seam and returns the EXACT baseline
		// value (undefined). The repaired arm calls the PRODUCTION builder and
		// records what it actually returned for THIS request.
		buildStructuredOperandEvidence:
			arm === "baseline"
				? () => {
						if (sink.current) sink.current.supplementBuilderState = "returned-undefined"
						return undefined
					}
				: (args) => {
						const result = buildStructuredLiteralOperandEvidence(args)
						if (sink.current) {
							if (result === undefined) {
								sink.current.supplementBuilderState = "returned-undefined"
							} else if (result === args.evidence) {
								sink.current.supplementBuilderState = "returned-unchanged"
							} else {
								sink.current.supplementBuilderState = "returned-supplemented"
								sink.current.supplementOperands = toOperandObservations(
									result.operands.slice(args.evidence.operands.length),
								)
							}
						}
						return result
					},
	})
}

/**
 * DERIVED projection of the ACTUAL captured request into the unchanged C1
 * model's concrete input vocabulary. Every field is a pure projection of the
 * captured parser result / host evidence / authorization — never an expected
 * value and never an oracle decision.
 */
function deriveModelInput(key: string, arm: Arm, record: CapturedInvocation): ModelInputProjection {
	const commandText = captureCommandText(record.requestInput)
	const parserResult = record.parserResult
	const hasParserObject = record.parserInvoked && parserResult !== null && typeof parserResult === "object"
	const parseStatus = hasParserObject ? String((parserResult as { parseStatus?: unknown }).parseStatus ?? "ABSENT") : null
	const risk = hasParserObject
		? evaluateStructuredCommandRisk({
				toolInput: record.requestInput,
				parserResult: parserResult as never,
			})
		: undefined
	const literalInventory = hasParserObject
		? collectStructuredLiteralOperandInventory({
				program: (parserResult as { program?: unknown }).program as never,
				dialect: (parserResult as { dialect?: unknown }).dialect as never,
				protocolVersion: Number((parserResult as { protocolVersion?: unknown }).protocolVersion ?? -1),
			})
		: undefined
	const parseState: ModelInputProjection["parseState"] =
		parseStatus === "complete" && risk?.parseConfidence === "complete" ? "Complete" : "Incomplete"
	return {
		key,
		arm,
		invocationId: record.invocationId,
		toolCallId: record.toolCallId,
		commandText,
		parserInvoked: record.parserInvoked,
		parseStatus,
		parseState,
		parseConfidence: risk ? risk.parseConfidence : null,
		literalInventoryComplete: literalInventory ? literalInventory.complete : false,
		leavesFromRiskProjection: risk
			? risk.pathBearingOperands.map((leaf) => ({ source: leaf.source, operands: [...leaf.operands] }))
			: [],
		literalInventoryLeaves: literalInventory
			? literalInventory.leaves.map((leaf) => ({ source: leaf.source, operands: [...leaf.operands] }))
			: [],
		evidenceOperands: record.evidence?.operands ? [...record.evidence.operands] : [],
		supplementOperands: record.supplementOperands ? [...record.supplementOperands] : [],
		supplementBuilderState: record.supplementBuilderState,
		snapshot: {
			mode: record.hostAuthorizationMode,
			roots: record.evidence?.roots ? [...record.evidence.roots] : [],
			cwd: record.evidence?.cwd ?? null,
			grantLive: record.hostAuthorizationMode === "all" && record.hostAuthorizationHasPathAuthorityEvidence,
			subjectMatches: record.evidence?.ok === true,
		},
		aggregate: risk ? String(risk.aggregate) : null,
		riskReasons: risk ? [...risk.reasons] : null,
		decisionKind: record.decisionKind,
		decisionSource: record.decisionSource,
		refusalClasses: record.refusalClasses ? [...record.refusalClasses] : null,
		approved: record.approved,
	}
}

async function runArm(options: {
	readonly arm: Arm
	readonly key: string
	readonly objectiveShape: string
	readonly followUps: readonly string[]
	readonly expectedFacts: readonly string[]
	readonly fixture?: { failPrepare?: boolean; silentOutput?: boolean }
}): Promise<ArmMeasurement> {
	const runId = randomUUID()
	const fixture = makeReceivingFixture(options.fixture ?? {})
	const sink: CaptureSink = { records: [], current: null, pendingToolCallId: undefined, ordinal: 0 }
	const callback = buildApprovalCallback(options.arm, runId, sink)
	const decisions = new Map<string, { kind: string; source: string; refusalClasses: string[] | null }>()
	let approvalEvaluations = 0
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
			sink.pendingToolCallId = request.toolCallId
			const result = await callback({
				sessionId: SESSION,
				toolName: request.toolName,
				input: request.input,
			})
			const current = sink.current
			if (current) {
				current.decisionKind = result?.decision?.kind
				current.decisionSource = result?.decision?.source
				current.refusalClasses = result?.decision?.refusalClasses ? [...result.decision.refusalClasses] : null
				current.approved = result?.approved
				sink.current = null
			}
			if (result?.decision) {
				decisions.set(request.toolCallId, {
					kind: result.decision.kind,
					source: result.decision.source,
					refusalClasses: result.decision.refusalClasses ? [...result.decision.refusalClasses] : null,
				})
			}
			return result as never
		},
	})
	const consumer = new MeasuredConsumer({
		arm: options.arm,
		runId,
		objectiveShape: options.objectiveShape,
		followUps: options.followUps,
		expectedFacts: options.expectedFacts,
	})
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
	const runPromise = runtime.run("obtain the declared directory inventories").finally(() => {
		settled = true
	})
	// DECLARED OPERATOR STANCE (identical in both arms): decline every
	// published consent card. The settled subject is never re-submitted.
	const pendingSeen = new Set<string>()
	let operatorDeclines = 0
	while (!settled) {
		const pendingId = coordinator.capturePendingApprovalRequestId()
		if (pendingId !== undefined && !pendingSeen.has(pendingId)) {
			pendingSeen.add(pendingId)
			coordinator.resolvePendingToolApproval(undefined, "noButtonClicked", undefined, undefined, pendingId)
			if (coordinator.capturePendingApprovalRequestId() !== pendingId) operatorDeclines += 1
		}
		await sleep(2)
	}
	const outcome = await runPromise

	const terminals: Array<{ state?: string; exitCode?: number; stdout?: string }> = []
	for (const jobId of fixture.counters.jobIds) {
		const out = (await fixture.status.execute({ jobId, awaitTerminal: true }, {
			agentId: AGENT_ID,
			conversationId: CONVERSATION_ID,
			iteration: 1,
			toolCallId: `obs-${jobId}`,
		} as never)) as Array<{ ok?: boolean; state?: string; exitCode?: number; stdout?: string }>
		terminals.push(out[0] ?? {})
	}

	const aggregate = consumer.deliveredOutputs.join("\n")
	const deliveredFacts = options.expectedFacts.filter((fact) => aggregate.includes(fact))
	const objectiveCompleted =
		options.expectedFacts.length > 0 &&
		deliveredFacts.length === options.expectedFacts.length &&
		terminals.length > 0 &&
		terminals.every((t) => t.state === "exited" && t.exitCode === 0)

	const decisionEntries = [...decisions.values()]
	const decision: DecisionObservation | null =
		decisionEntries.length === 0
			? null
			: {
					kind: decisionEntries[0]!.kind,
					source: decisionEntries[0]!.source,
					refusalClasses: decisionEntries[0]!.refusalClasses,
					approved: decisionEntries[0]!.kind === "allow",
				}

	// The model input for THIS declared key/arm comes from the ACTUAL captured
	// callback invocation of the declared objective (never a replay, never a
	// synthesized expectation). For P01 the ORIGINAL invocation is selected;
	// the alternate follow-ups remain a separate empirical aggregate.
	const primaryCapture = sink.records.find((record) => captureCommandText(record.requestInput) === options.objectiveShape)
	const modelInput = primaryCapture ? deriveModelInput(options.key, options.arm, primaryCapture) : null

	await fixture.manager.dispose()
	return {
		runId,
		arm: options.arm,
		key: options.key,
		objectiveShape: options.objectiveShape,
		decision,
		decisionsByToolCallId: [...decisions.entries()].map(([toolCallId, value]) => ({
			toolCallId,
			kind: value.kind,
			source: value.source,
			refusalClasses: value.refusalClasses,
		})),
		counters: {
			modelRequests: consumer.modelRequests,
			approvalEvaluations,
			pendingApprovalCards: pendingSeen.size,
			operatorDeclines,
			reformulationEpisodes: consumer.reformulationEpisodes,
			followUpSubmissions: consumer.followUpSubmissions,
			receivingAdmissions: fixture.admissions.length,
			prepareAttempts: fixture.counters.prepareCalls,
			prepareFailures: fixture.counters.prepareFailures,
			fixtureStarts: fixture.counters.fixtureStarts,
			startCalls: fixture.counters.startCalls,
		},
		terminal: {
			observed: terminals.length,
			states: terminals.map((t) => String(t.state ?? "UNKNOWN")),
			exitCodes: terminals.map((t) => t.exitCode),
		},
		deliveredFacts,
		objectiveCompleted,
		runStatus: String((outcome as { status?: unknown }).status ?? "UNKNOWN"),
		submitted: consumer.submitted,
		submittedToolCallIds: consumer.submittedToolCallIds,
		deliveredOutputs: consumer.deliveredOutputs,
		deliveredFeedback: consumer.deliveredFeedback,
		episodeReceipts: consumer.episodeReceipts,
		jobIds: [...fixture.counters.jobIds],
		receivedInvocations: fixture.counters.receivedInvocations,
		captures: sink.records.map(projectCapture),
		modelInput,
	}
}

// ---------------------------------------------------------------------------
// Declared five-key scope (CORPUS_DELTA=NONE; no expansion)
// ---------------------------------------------------------------------------

const MANDATORY_KEYS: ReadonlyArray<{ key: string; shape: string }> = [
	{ key: "P01", shape: "ls apps/cli; ls apps/vscode" },
	{ key: "P03", shape: "ls apps/cli" },
	{ key: "N02", shape: "ls apps/cli; ls apps/missing" },
	{ key: "N02B", shape: "ls /etc; ls apps/cli" },
	{ key: "N07", shape: "ls apps/cli; ls apps/vscode > /dev/null" },
]

const NEGATIVE_KEYS = new Set(["N02", "N02B", "N07"])
const ABSENT_FACT = "__AAR01C2_NEVER_DELIVERED__"

const observed: Array<Record<string, unknown>> = []
function emitObserved(row: Record<string, unknown>): void {
	observed.push(row)
}

/** Normalizes ONLY the per-run runtime correlation token out of an output. */
function normalizeJobId(text: string): string {
	return text.replace(/\[command-job-id\] cmd_[a-z0-9]+/g, "[command-job-id] <per-run>")
}

/** Supporting-control keys (separate rows, NOT new workload / primary numerator). */
const CONTROL_FAIL_PREPARE = "CTRL_FAIL_PREPARE"
const CONTROL_SILENT_OUTPUT = "CTRL_SILENT_OUTPUT"

let pairedP01: { baseline: ArmMeasurement; repaired: ArmMeasurement } | null = null

describe("AAR-01-C3 measured receiving panel (P01 paired objective)", () => {
	it("P01 paired — measured receiving and strict CAUSAL reformulation reduction", async () => {
		const baseline = await runArm({
			arm: "baseline",
			key: "P01",
			objectiveShape: OBJECTIVE_SHAPE,
			followUps: FOLLOW_UP_SHAPES,
			expectedFacts: [EXPECTED_CLI, EXPECTED_VSCODE],
		})
		const repaired = await runArm({
			arm: "repaired",
			key: "P01",
			objectiveShape: OBJECTIVE_SHAPE,
			followUps: FOLLOW_UP_SHAPES,
			expectedFacts: [EXPECTED_CLI, EXPECTED_VSCODE],
		})
		pairedP01 = { baseline, repaired }
		console.log("AAR01C3_PAIRED " + JSON.stringify({ baseline, repaired }, null, 1))

		// The repaired arm must actually receive, start and complete, and must
		// deliver exactly the two independently established inventory facts.
		expect(repaired.decision?.kind).toBe("allow")
		expect(repaired.counters.receivingAdmissions).toBe(1)
		expect(repaired.counters.prepareAttempts).toBe(1)
		expect(repaired.counters.prepareFailures).toBe(0)
		expect(repaired.counters.fixtureStarts).toBe(1)
		expect(repaired.objectiveCompleted).toBe(true)
		expect(repaired.deliveredFacts).toEqual([EXPECTED_CLI, EXPECTED_VSCODE])
		expect(repaired.terminal.states).toEqual(["exited"])
		expect(repaired.terminal.exitCodes).toEqual([0])
		expect(repaired.counters.reformulationEpisodes).toBe(0)
		expect(repaired.counters.followUpSubmissions).toBe(0)

		// The baseline arm is refused at the consent gate: 0 receiving, 0 starts
		// for the refused subject, then the SAME operator-selected fallback.
		expect(baseline.decision?.kind).toBe("ask")
		expect(baseline.counters.pendingApprovalCards).toBe(1)
		expect(baseline.counters.operatorDeclines).toBe(1)
		expect(baseline.objectiveCompleted).toBe(true)
		expect(baseline.deliveredFacts).toEqual([EXPECTED_CLI, EXPECTED_VSCODE])
		// 1 refused P01 proposal + 2 independently authorized singles.
		expect(baseline.counters.receivingAdmissions).toBe(2)
		expect(baseline.counters.fixtureStarts).toBe(2)
		expect(baseline.counters.followUpSubmissions).toBe(2)

		// CAUSAL R: the SINGLE baseline episode is linked to the observed
		// NON-ADMISSION (error) feedback of the ORIGINAL declined invocation.
		expect(baseline.counters.reformulationEpisodes).toBe(1)
		expect(baseline.episodeReceipts).toHaveLength(1)
		expect(baseline.episodeReceipts[0]!.triggeringFeedbackIsError).toBe(true)
		expect(baseline.episodeReceipts[0]!.triggeringToolCallId).toBe(baseline.submittedToolCallIds[0])
		// The declined original subject is never re-submitted.
		expect(baseline.submitted.filter((shape) => shape === OBJECTIVE_SHAPE)).toHaveLength(1)
		// Separately authorized fallback singles pass NORMAL policy and are
		// distinct submissions.
		const fallbackIds = baseline.submittedToolCallIds.slice(1)
		expect(new Set(baseline.submittedToolCallIds).size).toBe(baseline.submittedToolCallIds.length)
		const fallbackDecisions = baseline.decisionsByToolCallId.filter((d) => fallbackIds.includes(d.toolCallId))
		expect(fallbackDecisions).toHaveLength(2)
		expect(fallbackDecisions.every((d) => d.kind === "allow")).toBe(true)

		// Equivalent ACTUAL delivered output for the same independent facts.
		expect(baseline.deliveredFacts).toEqual(repaired.deliveredFacts)

		// Strict primary reduction on CAUSALLY-ATTRIBUTED episodes.
		const primaryDelta = baseline.counters.reformulationEpisodes - repaired.counters.reformulationEpisodes
		expect(primaryDelta).toBeGreaterThan(0)

		emitObserved({ kind: "paired", key: "P01", baseline, repaired })
	})

	it("mandatory five-key observed rows x both arms (receiving-bound) + negative zero-start controls", async () => {
		const rows: Record<string, { baseline: ArmMeasurement; repaired: ArmMeasurement }> = {}
		for (const { key, shape } of MANDATORY_KEYS) {
			const isNegative = NEGATIVE_KEYS.has(key)
			let pair: { baseline: ArmMeasurement; repaired: ArmMeasurement }
			if (key === "P01" && pairedP01) {
				pair = pairedP01
			} else {
				const followUps = key === "P01" ? FOLLOW_UP_SHAPES : []
				const expectedFacts =
					key === "P03" ? [EXPECTED_CLI] : isNegative ? [ABSENT_FACT] : [EXPECTED_CLI, EXPECTED_VSCODE]
				pair = {
					baseline: await runArm({ arm: "baseline", key, objectiveShape: shape, followUps, expectedFacts }),
					repaired: await runArm({ arm: "repaired", key, objectiveShape: shape, followUps, expectedFacts }),
				}
			}
			for (const arm of ["baseline", "repaired"] as const) {
				const measurement = pair[arm]
				expect(measurement.arm).toBe(arm)
				expect(measurement.key).toBe(key)
				if (isNegative) {
					// Negative subjects must never reach the receiving boundary.
					expect(measurement.counters.receivingAdmissions).toBe(0)
					expect(measurement.counters.prepareAttempts).toBe(0)
					expect(measurement.counters.fixtureStarts).toBe(0)
					expect(measurement.counters.startCalls).toBe(0)
					expect(measurement.objectiveCompleted).toBe(false)
					expect(measurement.decision?.kind).not.toBe("allow")
				}
			}
			if (key === "P03") {
				// NEUTRAL: the SAME completed single CLI objective in both arms,
				// with NO increase in real requests / approvals / receiving /
				// starts / reformulation and the SAME eligible policy.
				expect(pair.baseline.decision?.kind).toBe("allow")
				expect(pair.repaired.decision?.kind).toBe("allow")
				expect(pair.repaired.decision?.source).toBe(pair.baseline.decision?.source)
				expect(pair.baseline.objectiveCompleted).toBe(true)
				expect(pair.repaired.objectiveCompleted).toBe(true)
				expect(pair.baseline.deliveredFacts).toEqual([EXPECTED_CLI])
				expect(pair.repaired.deliveredFacts).toEqual([EXPECTED_CLI])
				// Same ACTUAL delivered facts; the runtime-assigned job id is a
				// per-run correlation token, so it is normalized out of the
				// equivalence projection only.
				expect(pair.repaired.deliveredOutputs.map(normalizeJobId)).toEqual(
					pair.baseline.deliveredOutputs.map(normalizeJobId),
				)
				for (const counter of [
					"modelRequests",
					"approvalEvaluations",
					"pendingApprovalCards",
					"operatorDeclines",
					"receivingAdmissions",
					"prepareAttempts",
					"fixtureStarts",
					"startCalls",
					"reformulationEpisodes",
					"followUpSubmissions",
				] as const) {
					expect(pair.repaired.counters[counter]).toBeLessThanOrEqual(pair.baseline.counters[counter])
				}
			}
			rows[key] = pair
			emitObserved({ kind: "row", key, shape, baseline: pair.baseline, repaired: pair.repaired })
		}
		// Unique run identities.
		const allRunIds = Object.values(rows).flatMap((p) => [p.baseline.runId, p.repaired.runId])
		expect(new Set(allRunIds).size).toBe(allRunIds.length)
		// The declared roster is exactly five keys and every key was observed with
		// ACTUAL captured model inputs (never a replay).
		const modelInputs: Record<string, Record<string, ModelInputProjection | null>> = {}
		for (const { key } of MANDATORY_KEYS) {
			modelInputs[key] = {
				baseline: rows[key]!.baseline.modelInput,
				repaired: rows[key]!.repaired.modelInput,
			}
			expect(modelInputs[key]!.baseline?.invocationId).toBeDefined()
			expect(modelInputs[key]!.repaired?.invocationId).toBeDefined()
			expect(modelInputs[key]!.baseline?.key).toBe(key)
			expect(modelInputs[key]!.repaired?.key).toBe(key)
		}
		console.log(
			"AAR01C3_OBSERVED " +
				JSON.stringify({
					declaredKeys: MANDATORY_KEYS.map((k) => k.key),
					rows,
					modelInputs,
				}),
		)
		expect(Object.keys(rows)).toHaveLength(MANDATORY_KEYS.length)
	})

	it("supporting controls — approved-but-failed-prepare and started-but-silent-output", async () => {
		const failPrepare = await runArm({
			arm: "repaired",
			key: CONTROL_FAIL_PREPARE,
			objectiveShape: OBJECTIVE_SHAPE,
			followUps: [],
			expectedFacts: [EXPECTED_CLI, EXPECTED_VSCODE],
			fixture: { failPrepare: true },
		})
		// Approved, actually reached prepare, the prepare FAILED, NO fixture start.
		expect(failPrepare.decision?.kind).toBe("allow")
		expect(failPrepare.counters.receivingAdmissions).toBe(1)
		expect(failPrepare.counters.prepareAttempts).toBe(1)
		expect(failPrepare.counters.prepareFailures).toBe(1)
		expect(failPrepare.counters.fixtureStarts).toBe(0)
		expect(failPrepare.objectiveCompleted).toBe(false)
		expect(failPrepare.counters.reformulationEpisodes).toBe(0)
		// The failed prepare never produces a successful terminal observation.
		expect(failPrepare.terminal.states).not.toContain("exited")
		expect(failPrepare.terminal.exitCodes).not.toContain(0)

		const silent = await runArm({
			arm: "repaired",
			key: CONTROL_SILENT_OUTPUT,
			objectiveShape: OBJECTIVE_SHAPE,
			followUps: [],
			expectedFacts: [EXPECTED_CLI, EXPECTED_VSCODE],
			fixture: { silentOutput: true },
		})
		// Started and terminated, but the required terminal output is missing.
		expect(silent.decision?.kind).toBe("allow")
		expect(silent.counters.receivingAdmissions).toBe(1)
		expect(silent.counters.prepareAttempts).toBe(1)
		expect(silent.counters.prepareFailures).toBe(0)
		expect(silent.counters.fixtureStarts).toBe(1)
		expect(silent.terminal.states).toEqual(["exited"])
		expect(silent.terminal.exitCodes).toEqual([0])
		expect(silent.deliveredFacts).toEqual([])
		expect(silent.objectiveCompleted).toBe(false)
		expect(silent.counters.reformulationEpisodes).toBe(0)
		expect(silent.counters.followUpSubmissions).toBe(0)

		console.log("AAR01C3_CONTROLS " + JSON.stringify({ failPrepare, silent }))
		expect(failPrepare.runId).not.toBe(silent.runId)
	})
})
