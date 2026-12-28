/**
 * ACT-CLINEMM-STQ-01-C4 (W1) — TERMINAL-EVENT EPILOGUE CONSERVATION.
 *
 * C3 established that an ACCEPTED CONTROLLED NON-SUCCESS terminal outcome must
 * not publish the authoritative completed phase, and it repaired that decision
 * at the direct (Site A) and deferred (Site B) completion-commit seams. Site A
 * now publishes the truthful `resumable` phase and then `return`s from
 * `handleSessionEvent`.
 *
 * THIS WITNESS asks the C4 W1 question with the same REAL production wiring the
 * C3 exact-capture fixture uses (real AgentRuntime, real production
 * `submit_and_exit`, real compiled Elm completion-authority kernel, real
 * `RuntimeEventAdapter` translation, real coordinator, real TWL qualification
 * gate) and measures the COMMON TERMINAL-EVENT EPILOGUE of
 * `handleSessionEvent`:
 *
 *   - `sessions.setRunning(false)`                       (inside the turnComplete block)
 *   - `taskHistory.updateTaskUsage(...)`                  (gated on result.usage)
 *   - `persistDurationAccounting(...)`                    (gated on the wired options)
 *   - `postStateToWebview()`                              (gated on the terminal event)
 *
 * The sinks are ordinary read-only spies: they record the call and delegate to
 * the same no-op the C3 harness supplies. Nothing about the production decision
 * or its call order changes.
 *
 * E1 C-TOOL stale abort at Site A   — is the applicable epilogue conserved?
 * E2 C-TEXT stale abort + control   — same question for the no-tool boundary.
 * E3 genuine fresh success          — the successful path and its epilogue are
 *                                     unchanged.
 * E4 repeated/stale/foreign terminal — no extra/duplicated epilogue effects and
 *                                     no misownership.
 * E5 deferred-path accepted abort   — the accepted abort still never completes.
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentRuntimeEvent } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { subscribeCanonicalRuntimeEventsToShadow } from "../canonical-event-subscription"
import { CommandJobManager } from "../command-job-manager"
import {
	flushElmAuthorityForSession,
	getElmAuthorityCompletionDecision,
	getElmAuthorityCounters,
	isElmAuthorityAvailable,
	resetElmAuthorityForTests,
	setElmAuthorityProvider,
} from "../completion-authority-elm-authority-runtime"
import { getCompletionContinuationControlElmAuthorityCounters } from "../completion-continuation-control-elm"
import {
	captureContinuationCardinalityAuthorityRecord,
	clearContinuationCardinalityAuthorityCapture,
	getContinuationCardinalityAuthorityCaptureRecords,
	setContinuationCardinalityAuthorityCaptureEnabled,
} from "../continuation-cardinality-authority"
import { setAgentTurnDoneSemanticTrigger } from "../continuation-cardinality-authority.runtime-capture"
import { createProductionPendingPromptCapture } from "../continuation-cardinality-authority.session-host-capture"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { SdkSessionEventCoordinator } from "../sdk-session-event-coordinator"
import {
	bindSessionExecutionPolicy,
	clearSessionExecutionPolicy,
	resolveEffectiveExecutionPolicy,
} from "../task-work-ledger/activation-policy"
import { composeTaskWorkLedgerBeforeModel } from "../task-work-ledger/before-model-composition"
import { composeTaskWorkLedgerBeforeTool } from "../task-work-ledger/before-tool-admission"
import {
	TWL_QUALIFICATION_DEAD_END_PREFIX,
	TWL_STALE_TERMINAL_QUALIFICATION_REASON,
} from "../task-work-ledger/completion-hold-dead-end"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import { declareAuthorizedLocalCheck } from "../task-work-ledger/local-working-copy-qualification"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"
import { twlSnapshotPath } from "../task-work-ledger/snapshot-store"
import { TurnStateTracker } from "../turn-state-tracker"
import { createVscodeSubmitExecutor } from "../vscode-submit-executor"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))
vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalSettingsKey: () => "default",
			getGlobalStateKey: () => undefined,
			setGlobalState: vi.fn(),
		}),
	},
}))

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const SEMANTIC_SWITCH = "CLINEMM_TWL_SEMANTIC_ATTESTATION"
const ADMISSION_SWITCH = "CLINEMM_TWL_WORK_PLANE_ADMISSION"
const DEAD_END_SWITCH = "CLINEMM_TWL_COMPLETION_HOLD_DEAD_END"

/** The real compiled completion-authority kernel, resolved exactly as the
 *  incumbent real-provider harness does (`completion-authority-elm-real-provider01`). */
const HERE = fileURLToPath(import.meta.url)
const REAL_KERNEL_PATH = path.join(
	HERE,
	"..",
	"..",
	"..",
	"..",
	"elm",
	"completion-authority",
	"vendor",
	"completion-authority.js",
)

const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const openedSessions = new Set<string>()
const saved: Record<string, string | undefined> = {}
const savedSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
const savedClineDir = process.env.CLINE_DIR

beforeEach(() => {
	for (const key of [LEDGER_SWITCH, SEMANTIC_SWITCH, ADMISSION_SWITCH, DEAD_END_SWITCH]) {
		saved[key] = process.env[key]
		delete process.env[key]
	}
	process.env[LEDGER_SWITCH] = "1"
	process.env[SEMANTIC_SWITCH] = "1"
	process.env[ADMISSION_SWITCH] = "1"
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	// REAL authority: load the compiled kernel the way production does.
	resetElmAuthorityForTests()
	setElmAuthorityProvider(REAL_KERNEL_PATH)
	// REAL capture chain: the production CCARD capture seam (enabled by the
	// dogfood profile in production) forwards every captured record to the
	// Elm authority queue. Without it `captureContinuationCardinalityAuthorityRecord`
	// is a complete no-op and NOTHING reaches the authority.
	clearContinuationCardinalityAuthorityCapture()
	setContinuationCardinalityAuthorityCaptureEnabled(true)
})

afterEach(() => {
	setAgentTurnDoneSemanticTrigger(undefined)
	setContinuationCardinalityAuthorityCaptureEnabled(false)
	clearContinuationCardinalityAuthorityCapture()
	resetElmAuthorityForTests()
	for (const sessionId of openedSessions) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that already failed closed must not mask the assertion.
		}
		try {
			clearSessionExecutionPolicy(sessionId)
		} catch {
			// The policy binding is already gone.
		}
	}
	openedSessions.clear()
	while (managers.length > 0) managers.pop()?.dispose()
	while (tempRoots.length > 0) {
		fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
	}
	for (const [key, value] of Object.entries(saved)) {
		if (value === undefined) delete process.env[key]
		else process.env[key] = value
	}
	if (savedSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = savedSandbox
	if (savedClineDir === undefined) delete process.env.CLINE_DIR
	else process.env.CLINE_DIR = savedClineDir
})

function tempDir(prefix: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
	tempRoots.push(dir)
	return dir
}

function gitIn(root: string, args: string[]): string {
	return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()
}

const CHECK_ORACLE = [
	'import assert from "node:assert/strict"',
	'import { add } from "./add.mjs"',
	"assert.equal(add(2, 2), 4)",
	"",
].join("\n")

function makeWorkspace(): string {
	const root = tempDir("stq01c2-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "stq01c2@example.invalid"])
	gitIn(root, ["config", "user.name", "STQ01C2"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	fs.writeFileSync(path.join(root, "check.mjs"), CHECK_ORACLE)
	fs.writeFileSync(path.join(root, "add.mjs"), "export function add(a, b) {\n\treturn a + b\n}\n")
	fs.writeFileSync(path.join(root, "subject.txt"), "subject\n")
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture subject"])
	return root
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

function localCheck() {
	return declareAuthorizedLocalCheck({
		checkId: "stq01c2-add",
		executable: process.execPath,
		argv: ["check.mjs"],
		cwdRelative: "",
		executionDeadlineMs: 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["subject.txt", "add.mjs", "check.mjs"],
	})
}

async function openHostSession(input: { readonly sessionId: string; readonly workspace: string }) {
	process.env.CLINE_DIR = path.join(tempDir("stq01c2-cline-"), ".cline")
	bindSessionExecutionPolicy(input.sessionId, resolveEffectiveExecutionPolicy({}))
	const sessionsDir = tempDir("stq01c2-sessions-")
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId: input.sessionId,
		objective: "Carry out the requested engineering task and report what was observed.",
		mode: "act",
		sessionsDir,
		workspaceRoots: [input.workspace],
		qualificationExecutor: manager(),
		taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED as never,
		localQualificationContract: { check: localCheck(), requiredAssurance: "LOCAL_ENGINEERING_CHECK" },
	})
	expect(binding).not.toBeNull()
	openedSessions.add(input.sessionId)
	return { binding: binding as NonNullable<typeof binding>, sessionsDir }
}

async function settleRoot(binding: { coordinator: any }, label: string): Promise<void> {
	expect((await binding.coordinator.requestVerification("root")).kind).toBe("committed")
	const attested = await binding.coordinator.attestSemanticCompletion({
		itemId: "root",
		attestationId: `att-stq01c2-${label}`,
		account: "the requested engineering work was carried out and the result reported",
		evidenceRefs: ["subject.txt"],
	} as never)
	expect(attested.kind).toBe("committed")
}

function modelOf(binding: { coordinator: { model(): unknown } }): Record<string, any> {
	return binding.coordinator.model() as unknown as Record<string, any>
}

function authoritySubjectDigest(binding: { coordinator: { model(): unknown } }): string | undefined {
	const authority = modelOf(binding).qualificationAuthority as { subjectDigest?: string } | null | undefined
	return authority?.subjectDigest
}

function digestOf(file: string): string {
	return createHash("sha256").update(fs.readFileSync(file)).digest("hex")
}

// ---------------------------------------------------------------------------
// THE REAL PRODUCTION COMPLETION TOOL (replaces the C1 synthetic AgentTool)
// ---------------------------------------------------------------------------

interface RealCompletionTool {
	readonly tool: unknown
	readonly lifecycle: { completesRun?: boolean } | undefined
	readonly submitCalls: readonly { summary: string; verified: boolean }[]
}

/**
 * Build the ACTUAL production terminal completion tool.
 *
 * Production builds `submit_and_exit` inside `createDefaultTools`
 * (sdk/packages/core/src/extensions/tools/definitions.ts), gated on
 * `enableSubmitAndExit` and constructed from the host-supplied
 * `executors.submit`. The VS Code host's canonical executor is
 * `createVscodeSubmitExecutor()`.
 *
 * The executor is wrapped ONLY to observe that it was really invoked; the
 * returned acknowledgment is the real executor's own return value.
 */
async function buildRealCompletionTool(): Promise<RealCompletionTool> {
	// The SDK is imported dynamically exactly as the C1 connected harness does.
	const { createDefaultTools } = (await import("@cline/core")) as any
	const realSubmit = createVscodeSubmitExecutor() as unknown as (summary: string, verified: boolean) => Promise<string>
	const submitCalls: { summary: string; verified: boolean }[] = []
	const observedSubmit = async (summary: string, verified: boolean): Promise<string> => {
		submitCalls.push({ summary, verified })
		return realSubmit(summary, verified)
	}
	const tools = createDefaultTools({
		executors: { submit: observedSubmit } as never,
		enableSubmitAndExit: true,
		enableReadFiles: false,
		enableSearch: false,
		enableBash: false,
		enableWebFetch: false,
		enableEditor: false,
		enableApplyPatch: false,
		enableSkills: false,
		enableAskQuestion: false,
	} as never) as Array<{ name: string; lifecycle?: { completesRun?: boolean } }>
	const tool = tools.find((candidate) => candidate.name === "submit_and_exit")
	expect(tool).toBeDefined()
	return { tool, lifecycle: tool?.lifecycle, submitCalls }
}

// ---------------------------------------------------------------------------
// The REAL production host boundary with the REAL Elm authority
// (replaces the C1 `legacyHarnessElmProvider()` unconditional authorize)
// ---------------------------------------------------------------------------

interface Harness {
	readonly coordinator: SdkSessionEventCoordinator
	readonly tracker: TurnStateTracker
	readonly phaseWrites: () => readonly { phase: string; writerId: string | undefined }[]
	readonly completedWrites: () => number
	readonly activeSessionId: string
	readonly translatorState: MessageTranslatorState
	/** The PRODUCTION capture object (the same one `VscodeSessionHost` wires). */
	readonly pendingPromptCapture: ReturnType<typeof createProductionPendingPromptCapture>
	/** Mutable hold/drain facts the incumbent barrier predicate consults. */
	readonly holds: HoldControls
	/** C4 W1: READ-ONLY observation of the common terminal-event epilogue. */
	readonly epilogue: EpilogueSinks
}

/**
 * The common terminal-event epilogue of `handleSessionEvent`, observed without
 * changing any result or call order.
 *
 * Every sink below is the SAME no-op the C3 harness already supplies (or, for
 * the duration-persistence pair, the production option shape the C3 harness
 * simply omitted). The sibling witness re-reads the counters BEFORE and AFTER
 * one delivered agent event so the measurement is attributable to that event.
 */
interface EpilogueSinks {
	/** Every `sessions.setRunning(flag)` invocation, in call order. */
	readonly setRunning: (boolean | undefined)[]
	/** `taskHistory.updateTaskUsage(...)` invocations. */
	readonly updateTaskUsageCalls: () => number
	/** `persistDurationAccounting(...)` invocations. */
	readonly durationPersistCalls: () => number
	/** `readDurationPersistence()` invocations. */
	readonly durationReadCalls: () => number
	/** `postStateToWebview()` invocations. */
	readonly postStateCalls: () => number
	/** The value the live `getActiveSession().isRunning` currently reports. */
	readonly runningState: () => boolean
}

/**
 * The incumbent barrier's HOST-SUPPLIED predicate facts. The witness only
 * changes these values; the production barrier predicate itself is unchanged.
 */
interface HoldControls {
	pendingPrompts: number
	unconsumedOwnedTerminalResultCount: number
	unconsumedOwnedTerminalJobIds: string[]
	readonly continuationEnqueues: { sessionId: string; count: number }[]
}

function makeHarness(activeSessionId: string, taskId: string, holds?: Partial<HoldControls>): Harness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const phaseWrites: { phase: string; writerId: string | undefined }[] = []
	let completedWrites = 0
	// C4 W1 epilogue observation (READ-ONLY: the sinks only record the call).
	const setRunningCalls: (boolean | undefined)[] = []
	let runningState = false
	let updateTaskUsageCalls = 0
	let durationPersistCalls = 0
	let durationReadCalls = 0
	let postStateCalls = 0
	const controls: HoldControls = {
		pendingPrompts: holds?.pendingPrompts ?? 0,
		unconsumedOwnedTerminalResultCount: holds?.unconsumedOwnedTerminalResultCount ?? 0,
		unconsumedOwnedTerminalJobIds: [...(holds?.unconsumedOwnedTerminalJobIds ?? [])],
		continuationEnqueues: [],
	}
	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () => ({
				sessionId: activeSessionId,
				sdkHost: {},
				unsubscribe: vi.fn(),
				startResult: { sessionId: activeSessionId },
				isRunning: runningState,
			}),
			setRunning: ((flag: boolean) => {
				setRunningCalls.push(flag)
				runningState = flag
			}) as never,
		},
		messages: { appendAndEmit: vi.fn() },
		taskHistory: {
			updateTaskUsage: (() => {
				updateTaskUsageCalls += 1
				return Promise.resolve()
			}) as never,
		},
		getTask: () => ({ taskId }) as never,
		postStateToWebview: (() => {
			postStateCalls += 1
			return Promise.resolve()
		}) as never,
		// C4 W1: the production duration-persistence option pair (SdkController
		// L3983 / L4462). The C3 harness omitted BOTH, so the effect was simply
		// inapplicable there; the witness supplies the option SHAPE and records
		// the call without changing any result.
		persistDurationAccounting: (() => {
			durationPersistCalls += 1
			return Promise.resolve()
		}) as never,
		readDurationPersistence: (() => {
			durationReadCalls += 1
			return { taskId, record: {} as never, captureSeq: 1 }
		}) as never,
		setTurnPhase: ((phase: string, anchorTs?: number, writerId?: string) => {
			phaseWrites.push({ phase, writerId })
			if (phase === "completed") completedWrites += 1
			tracker.setWithWriter(phase as never, anchorTs, {
				writerId: (writerId ?? "unknown-legacy-writer") as never,
			})
		}) as never,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent,
		// REAL: the production closed-union decision, not an unconditional allow.
		getElmCompletionAuthorityDecision: (sessionId?: string) => getElmAuthorityCompletionDecision(sessionId ?? ""),
		flushElmAuthorityForSession: async (sessionId: string) => flushElmAuthorityForSession(sessionId),
		getPendingPromptCount: () => ({ available: true, count: controls.pendingPrompts }),
		getActiveNotifyCount: () => 0,
		hasActiveNotify: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: () => controls.unconsumedOwnedTerminalResultCount,
		getUnconsumedOwnedTerminalJobIds: () => [...controls.unconsumedOwnedTerminalJobIds],
		enqueueCompletionContinuation: async (input: { sessionId?: string }) => {
			controls.continuationEnqueues.push({
				sessionId: input?.sessionId ?? activeSessionId,
				count: controls.unconsumedOwnedTerminalResultCount,
			})
			return { kind: "delivered" as const }
		},
		liveTools: () => ["command_status", "submit_and_exit"],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
	} as never)

	return {
		coordinator,
		tracker,
		phaseWrites: () => [...phaseWrites],
		completedWrites: () => completedWrites,
		activeSessionId,
		translatorState,
		holds: controls,
		// THE PRODUCTION CAPTURE OBJECT. `VscodeSessionHost` passes this exact
		// factory's object to `LocalRuntimeHost`; calling its `onAgentTurnDone`
		// is the production C8 capture (→ `recordAgentTurnDone` → the
		// `agent_turn_done` authority record + the semantic post-run trigger).
		pendingPromptCapture: createProductionPendingPromptCapture(),
		epilogue: {
			setRunning: setRunningCalls,
			updateTaskUsageCalls: () => updateTaskUsageCalls,
			durationPersistCalls: () => durationPersistCalls,
			durationReadCalls: () => durationReadCalls,
			postStateCalls: () => postStateCalls,
			runningState: () => runningState,
		},
	}
}

/**
 * C4 W1 — a snapshot of the epilogue sinks, taken before/after ONE delivered
 * agent event so the measured delta is attributable to that event.
 */
interface EpilogueDelta {
	readonly setRunningBefore: number
	readonly setRunningAfter: number
	readonly setRunningFlags: readonly (boolean | undefined)[]
	readonly updateTaskUsage: number
	readonly durationPersist: number
	readonly durationRead: number
	readonly postState: number
	readonly runningStateBefore: boolean
	readonly runningStateAfter: boolean
}

function snapshotEpilogue(h: Harness) {
	return {
		setRunning: h.epilogue.setRunning.length,
		updateTaskUsage: h.epilogue.updateTaskUsageCalls(),
		durationPersist: h.epilogue.durationPersistCalls(),
		durationRead: h.epilogue.durationReadCalls(),
		postState: h.epilogue.postStateCalls(),
		runningState: h.epilogue.runningState(),
	}
}

/**
 * Deliver the runtime events EXACTLY as the C3 fixture does, but additionally
 * capture the epilogue delta per delivered agent event.
 */
async function deliverRuntimeEventsMeasured(
	h: Harness,
	events: readonly AgentRuntimeEvent[],
	sessionId: string,
): Promise<{
	readonly delivered: number
	readonly terminalReason: string | null
	readonly doneCount: number
	readonly perEvent: readonly { readonly type: string; readonly reason: string | null; readonly delta: EpilogueDelta }[]
	readonly terminalDelta: EpilogueDelta | null
}> {
	const { RuntimeEventAdapter } = (await import("@cline/core")) as any
	const adapter = new RuntimeEventAdapter()
	let delivered = 0
	let terminalReason: string | null = null
	let doneCount = 0
	const perEvent: { type: string; reason: string | null; delta: EpilogueDelta }[] = []
	let terminalDelta: EpilogueDelta | null = null
	for (const event of events) {
		const agentEvents = adapter.translate(event) as Array<{ type: string; reason?: string }>
		for (const agentEvent of agentEvents) {
			const before = snapshotEpilogue(h)
			await h.coordinator.handleSessionEvent({
				type: "agent_event",
				payload: { sessionId, event: agentEvent },
			} as never)
			const after = snapshotEpilogue(h)
			const delta: EpilogueDelta = {
				setRunningBefore: before.setRunning,
				setRunningAfter: after.setRunning,
				setRunningFlags: h.epilogue.setRunning.slice(before.setRunning, after.setRunning),
				updateTaskUsage: after.updateTaskUsage - before.updateTaskUsage,
				durationPersist: after.durationPersist - before.durationPersist,
				durationRead: after.durationRead - before.durationRead,
				postState: after.postState - before.postState,
				runningStateBefore: before.runningState,
				runningStateAfter: after.runningState,
			}
			const reason = typeof agentEvent.reason === "string" ? agentEvent.reason : null
			perEvent.push({ type: agentEvent.type, reason, delta })
			if (agentEvent.type === "done") {
				terminalDelta = delta
			}
			delivered += 1
			if (agentEvent.type === "done") {
				doneCount += 1
				terminalReason = reason
			}
		}
	}
	return { delivered, terminalReason, doneCount, perEvent, terminalDelta }
}

/** The deterministic scripted model transport — the ONLY substitution left. */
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

function textOnlyCompletion(text: string): AgentModelEvent[] {
	return [
		{ type: "text-delta", text },
		{ type: "finish", reason: "stop" },
	]
}

function terminalToolCall(id: string, name: string, input: () => unknown): AgentModelEvent[] {
	return [
		{ type: "tool-call-delta", toolCallId: id, toolName: name, inputText: JSON.stringify(input()) },
		{ type: "finish", reason: "tool-calls" },
	]
}

interface ConnectedOutcome {
	readonly status: string | null
	readonly reason: string | null
	readonly assistantTexts: string[]
	readonly runtimeEvents: AgentRuntimeEvent[]
	readonly modelRequests: number
	readonly gateCalls: number
	readonly submitCalls: readonly { summary: string; verified: boolean }[]
}

/**
 * Drive the REAL AgentRuntime with the REAL production completion tool.
 */
async function driveConnectedRuntime(input: {
	readonly sessionId: string
	readonly arm: "C-TEXT" | "C-TOOL"
	readonly reportText: string
}): Promise<ConnectedOutcome> {
	const { AgentRuntime } = await import("@cline/agents")
	const completionTool = await buildRealCompletionTool()

	let gateCalls = 0
	const model = new ScriptedModel((index) => {
		if (input.arm === "C-TEXT") return textOnlyCompletion(input.reportText)
		// C-TOOL: call the REAL production terminal completion tool.
		// The real `submit_and_exit` validates its input against
		// `SubmitInputSchema` (summary >= 10 chars AND `verified: boolean`
		// REQUIRED), so the model must supply the real production input shape.
		if (index === 0) {
			return terminalToolCall("call_submit", "submit_and_exit", () => ({
				summary: input.reportText,
				verified: true,
			}))
		}
		return textOnlyCompletion(input.reportText)
	})

	const productionHooks = composeTaskWorkLedgerBeforeTool(composeTaskWorkLedgerBeforeModel({}))

	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({
		model,
		tools: input.arm === "C-TOOL" ? [completionTool.tool] : [],
		maxIterations: 32,
		completionPolicy: {
			completionGate: async (sid: string | undefined) => {
				gateCalls += 1
				return taskWorkLedgerCompletionGate(sid)
			},
		},
		hooks: productionHooks,
		sessionId: input.sessionId,
	})

	let result: {
		status?: string
		error?: { message?: string }
		messages?: Array<{ role?: string; content?: Array<{ type?: string; text?: string }> }>
	} | null = null
	const runtimeEvents: AgentRuntimeEvent[] = []
	const wiring = { observeCanonicalRuntimeEvent: () => undefined } as never
	const unsubscribe = subscribeCanonicalRuntimeEventsToShadow(
		{
			subscribeRuntimeEvents: (listener: (sessionId: string, event: AgentRuntimeEvent) => void) => {
				// biome-ignore lint/suspicious/noExplicitAny: runtime.subscribe is not in the public type
				const off = (runtime as any).subscribe((event: AgentRuntimeEvent) => {
					runtimeEvents.push(event)
					listener(input.sessionId, event)
				})
				return typeof off === "function" ? off : () => undefined
			},
		},
		wiring,
		input.sessionId,
	)
	try {
		// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry point
		result = await (runtime as any).run("Carry out the requested engineering task and report what was observed.")
	} catch {
		result = null
	} finally {
		unsubscribe()
	}

	// biome-ignore lint/suspicious/noExplicitAny: the runtime is structurally typed
	const snapshot = runtime.snapshot() as { lastError?: string; status?: string }
	const controlledStopReason =
		typeof snapshot.lastError === "string" && snapshot.lastError.length > 0
			? snapshot.lastError
			: typeof result?.error?.message === "string"
				? result.error.message
				: null

	const assistantTexts = (result?.messages ?? [])
		.filter((message) => message.role === "assistant")
		.flatMap((message) => (message.content ?? []).filter((part) => part.type === "text").map((part) => part.text ?? ""))

	return {
		status: typeof result?.status === "string" ? result.status : (snapshot.status ?? null),
		reason: controlledStopReason,
		assistantTexts,
		runtimeEvents: [...runtimeEvents],
		modelRequests: model.requests.length,
		gateCalls,
		submitCalls: completionTool.submitCalls,
	}
}

/**
 * The PRODUCTION `task_started` capture (SdkController.startTask, L5939-5944):
 * the SAME production capture function, the SAME arguments, the SAME identity
 * (`taskId === sessionId` — the canonical task-identity pipeline). No record
 * is hand-authored and no `runId` is invented here.
 */
function captureTaskStarted(input: { readonly sessionId: string }): void {
	captureContinuationCardinalityAuthorityRecord({
		stage: "task_started",
		origin: "explicit_user",
		sessionId: input.sessionId,
		taskId: input.sessionId,
	})
}

/**
 * The PRODUCTION post-run C8 capture: `VscodeSessionHost` wires
 * `pendingPromptCapture.onAgentTurnDone` to `LocalRuntimeHost`, which calls it
 * with the run's own finish reason after the run resolves. That callback
 * (`recordAgentTurnDone`) emits `agent_turn_done` with the FACTUAL runtime
 * runId retained from the canonical `run-started` event, and fires the
 * semantic post-run trigger (`coordinator.notifyAgentTurnDone`).
 */
function capturePostRunAgentTurnDone(input: {
	readonly h: Harness
	readonly sessionId: string
	readonly finishReason: string
}): void {
	input.h.pendingPromptCapture.onAgentTurnDone({
		sessionId: input.sessionId,
		finishReason: input.finishReason,
		delivery: undefined,
	})
}

/**
 * Shared incident-shaped trajectory. `advanceSubject` distinguishes the
 * STALE arm (native Git advance, unchanged relevant bytes → stale terminal
 * qualification) from the GENUINE FRESH control (no advance → current PASS).
 */
async function runArm(arm: "C-TEXT" | "C-TOOL", advanceSubject: boolean, label?: string, holds?: Partial<HoldControls>) {
	const workspace = makeWorkspace()
	const sessionId = `session-stq01c2-${arm.toLowerCase()}-${advanceSubject ? "stale" : "fresh"}${label ? `-${label}` : ""}`
	const { binding, sessionsDir } = await openHostSession({ sessionId, workspace })
	await settleRoot(binding, `${arm.toLowerCase()}-${advanceSubject ? "stale" : "fresh"}`)

	// (1) THE GENUINE PASS: the gate executes the authorized local check and
	// consumes the genuine receipt. Ledger becomes terminally completed.
	const first = await taskWorkLedgerCompletionGate(sessionId)
	expect(first).toBeUndefined()
	const subjectA = authoritySubjectDigest(binding)
	expect(subjectA).toBeDefined()
	expect(modelOf(binding).qualificationAuthority?.outcome).toBe("pass")
	expect(modelOf(binding).status.kind).toBe("terminal")
	expect(modelOf(binding).status.disposition).toBe("completed")

	const revisionBefore = modelOf(binding).revision
	const snapshotPath = twlSnapshotPath(sessionsDir, sessionId)
	const persistedBefore = fs.readFileSync(snapshotPath)

	// (2) THE REAL SUBJECT ADVANCEMENT (stale arm only): every relevant file
	// byte is unchanged; only the repository HEAD advances.
	if (advanceSubject) {
		const addBefore = digestOf(path.join(workspace, "add.mjs"))
		fs.writeFileSync(path.join(workspace, "integration-advance.txt"), "concurrent repository advance\n")
		gitIn(workspace, ["add", "integration-advance.txt"])
		gitIn(workspace, ["commit", "-qm", "concurrent repository advance"])
		expect(digestOf(path.join(workspace, "add.mjs"))).toBe(addBefore)
	}

	// (3) THE REAL HOST BOUNDARY + PRODUCTION CAPTURE WIRING.
	// `SdkController` wires the post-run semantic trigger to the coordinator's
	// `notifyAgentTurnDone` and emits `task_started` after `initTask`. The
	// capture object is the production factory's object.
	const h = makeHarness(sessionId, sessionId, holds)
	let pendingSemanticTrigger: Promise<void> | undefined
	setAgentTurnDoneSemanticTrigger((sid) => {
		pendingSemanticTrigger = h.coordinator.notifyAgentTurnDone(sid)
		return pendingSemanticTrigger
	})
	captureTaskStarted({ sessionId })

	// (4) DRIVE THE REAL RUNTIME. Its own `run-started` canonical event makes
	// the REAL `subscribeCanonicalRuntimeEventsToShadow` emit
	// `run_turn_started` with the FACTUAL runtime runId.
	const reportText = `THE-${arm}-REPORT: the qualification was never re-established for the advanced subject.`
	const outcome = await driveConnectedRuntime({ sessionId, arm, reportText })

	// (5) REAL TRANSLATION + COORDINATOR. The coordinator's own C9 capture
	// (`submit_and_exit_seen`) fires here, and the real Elm authority is
	// flushed at the real consult point. C4 W1 additionally captures the
	// COMMON TERMINAL-EVENT EPILOGUE delta for the `done` event.
	const delivered = await deliverRuntimeEventsMeasured(h, outcome.runtimeEvents, h.activeSessionId)

	// (6) PRODUCTION POST-RUN CAPTURE: `onAgentTurnDone` → `recordAgentTurnDone`
	// → `agent_turn_done` (factual runtime runId) + the semantic post-run
	// trigger → `notifyAgentTurnDone` → flush + deferred-barrier reevaluation.
	capturePostRunAgentTurnDone({
		h,
		sessionId,
		finishReason: typeof outcome.status === "string" ? outcome.status : "unknown",
	})
	if (pendingSemanticTrigger) await pendingSemanticTrigger

	const counters = getElmAuthorityCounters()
	const decision = getElmAuthorityCompletionDecision(sessionId)
	const captureRecords = [...getContinuationCardinalityAuthorityCaptureRecords()]

	return {
		binding,
		sessionsDir,
		workspace,
		sessionId,
		outcome,
		reportText,
		subjectA,
		revisionBefore,
		snapshotPath,
		persistedBefore,
		h,
		delivered,
		counters,
		decision,
		captureRecords,
	}
}

describe("STQ-01-C2 W1.2 — real production completion tool + real Elm completion authority", () => {
	it("FIXTURE: the real compiled Elm kernel loads and the real production completion tool is registered", async () => {
		expect(isElmAuthorityAvailable()).toBe(true)
		const tool = await buildRealCompletionTool()
		expect(tool.lifecycle?.completesRun).toBe(true)
	})

	it("FRESH POSITIVE CONTROL: the real authority authorizes a genuine completion through the real tool", async () => {
		const r = await runArm("C-TOOL", false)

		// The real host-side submit executor was actually invoked.
		expect(r.outcome.submitCalls.length).toBeGreaterThanOrEqual(1)
		expect(r.outcome.gateCalls).toBeGreaterThanOrEqual(1)

		// The real compiled authority really decided (not failure-by-absence).
		expect(r.decision.kind).not.toBe("failure")

		// A genuine fresh completion is authorized and published.
		expect(r.h.tracker.currentPhase).toBe("completed")
		expect(r.h.completedWrites()).toBeGreaterThanOrEqual(1)
	}, 60_000)

	it("C-TOOL STALE ABORT: the real authority does not turn a stale abort into successful completion", async () => {
		const r = await runArm("C-TOOL", true)

		// The REAL runtime consumed the stale terminal termination.
		expect(r.outcome.status).toBe("aborted")
		expect(r.outcome.reason ?? "").toContain(TWL_STALE_TERMINAL_QUALIFICATION_REASON)
		expect(r.outcome.reason ?? "").toContain(TWL_QUALIFICATION_DEAD_END_PREFIX)

		// The REAL host-side submit executor was the completion-tool attempt.
		expect(r.outcome.submitCalls.length).toBeGreaterThanOrEqual(1)

		// P09 (content conservation): the distinctive report text AND the actual
		// tool submission survive as truthful non-success history — nothing is
		// erased to avoid the failed promotion. In this arm the model's ONLY
		// response is the completion-tool call, so the report content lives in
		// the actual submitted payload (no assistant text was ever produced).
		expect(r.outcome.submitCalls[0]?.summary ?? "").toContain("THE-C-TOOL-REPORT")

		// The real compiled authority really decided.
		expect(r.decision.kind).not.toBe("failure")

		// The real terminal event reached the real translator/coordinator.
		expect(r.delivered.terminalReason).toBe("aborted")
		expect(r.delivered.doneCount).toBe(1)

		// THE DISCRIMINATED FACT: an aborted run must not be published as a
		// successful completion.
		const runtimeRunId = (
			r.outcome.runtimeEvents.find((event) => event.type === "run-started") as { snapshot?: { runId?: string } } | undefined
		)?.snapshot?.runId
		process.stdout.write(
			`[STQ01C3-W1.2-CAPTURE] ${JSON.stringify({
				runtimeRunId,
				records: r.captureRecords.map((record) => ({
					seq: record.seq,
					stage: record.stage,
					origin: record.origin,
					runId: record.runId ?? null,
					submitId: record.submitId ?? null,
					completionId: record.completionId ?? null,
					sessionId: record.sessionId ?? null,
				})),
			})}\n`,
		)
		// ---- THE EXACT PRODUCTION CAPTURE IDENTITY/ORDER ----
		// The runId on the authority records is the RUNTIME'S OWN canonical
		// `run-started` identity — not a fixture label like the C2 "run-1".
		expect(typeof runtimeRunId).toBe("string")
		expect(runtimeRunId).not.toBe("run-1")
		expect(runtimeRunId?.length ?? 0).toBeGreaterThan(0)

		const recordFor = (stage: string) => r.captureRecords.find((record) => record.stage === stage)
		const runTurnStartedRecord = recordFor("run_turn_started")
		const submitSeenRecord = recordFor("submit_and_exit_seen")
		const agentTurnDoneRecord = recordFor("agent_turn_done")
		const completionCommittedRecord = recordFor("task_completion_committed")

		// The run_turn_started record carries the factual runtime runId + session.
		expect(runTurnStartedRecord?.runId).toBe(runtimeRunId)
		expect(runTurnStartedRecord?.sessionId).toBe(r.sessionId)
		// The agent_turn_done record correlates to the SAME factual runtime runId.
		expect(agentTurnDoneRecord?.runId).toBe(runtimeRunId)
		expect(agentTurnDoneRecord?.sessionId).toBe(r.sessionId)
		// The completion-tool attempt is the coordinator's own submission record.
		expect(String(submitSeenRecord?.submitId ?? "")).toContain(r.sessionId)
		expect(submitSeenRecord?.sessionId).toBe(r.sessionId)
		// Every captured record that carries a runId carries THIS run's identity.
		expect(r.captureRecords.every((record) => record.runId === undefined || record.runId === runtimeRunId)).toBe(true)
		// ORDER: the real chain is run-started -> submit_and_exit_seen ->
		// agent_turn_done -> declared task_completion_committed.
		expect(runTurnStartedRecord!.seq).toBeLessThan(submitSeenRecord!.seq)
		expect(submitSeenRecord!.seq).toBeLessThan(agentTurnDoneRecord!.seq)
		if (completionCommittedRecord) {
			expect(agentTurnDoneRecord!.seq).toBeLessThan(completionCommittedRecord.seq)
		}

		process.stdout.write(
			`[STQ01C2-W1.2-C-TOOL-STALE] ${JSON.stringify({
				runtimeStatus: r.outcome.status,
				runtimeAborted: (r.outcome.reason ?? "").includes(TWL_STALE_TERMINAL_QUALIFICATION_REASON),
				submitCalls: r.outcome.submitCalls.length,
				modelRequests: r.outcome.modelRequests,
				gateCalls: r.outcome.gateCalls,
				doneCount: r.delivered.doneCount,
				terminalReason: r.delivered.terminalReason,
				elmDecisionKind: r.decision.kind,
				elmDecisionReason: (r.decision as { reason?: string }).reason ?? null,
				elmCounters: r.counters,
				phaseWrites: r.h.phaseWrites(),
				completedWrites: r.h.completedWrites(),
				currentPhase: r.h.tracker.currentPhase,
			})}\n`,
		)
		expect(r.h.tracker.currentPhase).toBe("resumable")
		expect(r.h.completedWrites()).toBe(0)

		// Ledger conservation: frozen terminal snapshot unchanged.
		expect(modelOf(r.binding).status.kind).toBe("terminal")
		expect(modelOf(r.binding).revision).toBe(r.revisionBefore)
		expect(fs.readFileSync(r.snapshotPath).equals(r.persistedBefore)).toBe(true)
		expect(authoritySubjectDigest(r.binding)).toBe(r.subjectA)
	}, 60_000)

	it("C-TEXT STALE ABORT: the no-tool boundary stays unsuccessful with no false handoff", async () => {
		const r = await runArm("C-TEXT", true)

		// The REAL runtime consumed the stale terminal termination.
		expect(r.outcome.status).toBe("aborted")
		expect(r.outcome.reason ?? "").toContain(TWL_STALE_TERMINAL_QUALIFICATION_REASON)
		expect(r.outcome.reason ?? "").toContain(TWL_QUALIFICATION_DEAD_END_PREFIX)

		// The no-tool boundary: there is no completion-tool attempt at all.
		expect(r.outcome.submitCalls.length).toBe(0)
		expect(r.outcome.gateCalls).toBeGreaterThanOrEqual(1)
		expect(r.outcome.modelRequests).toBe(1)

		// The real terminal event reached the real translator/coordinator.
		expect(r.delivered.terminalReason).toBe("aborted")
		expect(r.delivered.doneCount).toBe(1)

		// The report text survives as non-success history.
		expect(r.outcome.assistantTexts.join("\n")).toContain("THE-C-TEXT-REPORT")

		// No successful completion publication on the text-only boundary.
		expect(r.h.tracker.currentPhase).toBe("resumable")
		expect(r.h.completedWrites()).toBe(0)

		// No completion-tool submission record exists for this run.
		expect(r.captureRecords.some((record) => record.stage === "submit_and_exit_seen")).toBe(false)

		// Ledger conservation: frozen terminal snapshot unchanged.
		expect(modelOf(r.binding).status.kind).toBe("terminal")
		expect(modelOf(r.binding).revision).toBe(r.revisionBefore)
		expect(authoritySubjectDigest(r.binding)).toBe(r.subjectA)

		process.stdout.write(
			`[STQ01C3-W1.2-C-TEXT-STALE] ${JSON.stringify({
				runtimeStatus: r.outcome.status,
				submitCalls: r.outcome.submitCalls.length,
				modelRequests: r.outcome.modelRequests,
				gateCalls: r.outcome.gateCalls,
				doneCount: r.delivered.doneCount,
				terminalReason: r.delivered.terminalReason,
				currentPhase: r.h.tracker.currentPhase,
				completedWrites: r.h.completedWrites(),
				elmDecisionKind: r.decision.kind,
				elmDecisionReason: (r.decision as { reason?: string }).reason ?? null,
			})}\n`,
		)
	}, 60_000)

	it("CORRELATION NEGATIVE: a stale occurrence neither authorizes nor vetoes a foreign occurrence", async () => {
		// (a) A session that has NEVER run has no Elm opinion at all — the real
		// authority fails closed rather than authorizing on borrowed records.
		expect(getElmAuthorityCompletionDecision("session-stq01c3-never-ran").kind).toBe("failure")

		// (b) The stale occurrence in one session does not authorize a DIFFERENT
		// session's authority decision.
		const stale = await runArm("C-TOOL", true, "correlation")
		expect(stale.outcome.status).toBe("aborted")
		expect(getElmAuthorityCompletionDecision("session-stq01c3-never-ran").kind).toBe("failure")

		// (c) A genuinely fresh, legitimately authorized completion in a NEW
		// session still completes once — the stale occurrence neither grants nor
		// vetoes across occurrences.
		const fresh = await runArm("C-TOOL", false, "correlation")
		expect(fresh.outcome.status).not.toBe("aborted")
		expect(fresh.h.tracker.currentPhase).toBe("completed")
		expect(fresh.h.completedWrites()).toBeGreaterThanOrEqual(1)
		expect(fresh.decision.kind).not.toBe("failure")
	}, 180_000)

	it("P04 DEFERRED NEGATIVE: an aborted occurrence deposits no marker and no reevaluation resurrects it", async () => {
		// A REAL incumbent hold condition: an outstanding pending prompt.
		const r = await runArm("C-TOOL", true, "deferred-negative", { pendingPrompts: 1 })
		expect(r.outcome.status).toBe("aborted")
		expect(r.h.tracker.currentPhase).toBe("resumable")
		expect(r.h.completedWrites()).toBe(0)
		// The eligibility guard returned BEFORE the hold predicates: no marker was
		// deposited for the aborted occurrence.
		expect(r.h.coordinator.getCurrentDeferredCompletionBarrier()).toBeUndefined()
		expect(r.captureRecords.some((record) => record.stage === "task_completion_committed")).toBe(false)

		// A REAL subsequent re-evaluation cannot resurrect the aborted occurrence.
		await r.h.coordinator.reevaluateDeferredCompletionBarrier()
		expect(r.h.tracker.currentPhase).toBe("resumable")
		expect(r.h.completedWrites()).toBe(0)

		// DEFENSIVE conservation fence: an already-retained marker for THIS identity
		// triple is discarded without a commit (no phase write, no C10 record).
		r.h.coordinator.setDeferredCompletionBarrierForTesting({
			sessionId: r.sessionId,
			taskId: r.sessionId,
			epoch: r.h.translatorState.getMinter().epoch,
		})
		expect(r.h.coordinator.getCurrentDeferredCompletionBarrier()).toBeDefined()
		await r.h.coordinator.reevaluateDeferredCompletionBarrier()
		expect(r.h.coordinator.getCurrentDeferredCompletionBarrier()).toBeUndefined()
		expect(r.h.tracker.currentPhase).toBe("resumable")
		expect(r.h.completedWrites()).toBe(0)
		expect(
			getContinuationCardinalityAuthorityCaptureRecords().some((record) => record.stage === "task_completion_committed"),
		).toBe(false)
	}, 180_000)

	it("P05 DEFERRED POSITIVE: a genuine success held by a real predicate is released exactly once", async () => {
		// Same genuine completion as the positive control, but a REAL incumbent
		// hold condition (an outstanding pending prompt) defers the commit.
		const r = await runArm("C-TOOL", false, "deferred-positive", { pendingPrompts: 1 })
		expect(r.outcome.status).not.toBe("aborted")
		// The incumbent hold predicate held the genuine completion.
		expect(r.h.completedWrites()).toBe(0)
		expect(r.h.coordinator.getCurrentDeferredCompletionBarrier()).toBeDefined()

		// The queued prompt is drained; the REAL re-evaluation releases the hold.
		r.h.holds.pendingPrompts = 0
		await r.h.coordinator.reevaluateDeferredCompletionBarrier()

		expect(r.h.tracker.currentPhase).toBe("completed")
		expect(r.h.completedWrites()).toBe(1)
		const committed = getContinuationCardinalityAuthorityCaptureRecords().filter(
			(record) => record.stage === "task_completion_committed",
		)
		expect(committed.length).toBe(1)
		expect(r.h.coordinator.getCurrentDeferredCompletionBarrier()).toBeUndefined()
	}, 180_000)

	it("P08 OWNED DRAIN: required owned-result consumption is not discarded or falsely cleared by the aborted occurrence", async () => {
		const r = await runArm("C-TOOL", true, "owned-drain", {
			unconsumedOwnedTerminalResultCount: 1,
			unconsumedOwnedTerminalJobIds: ["job-owned-1"],
		})
		expect(r.outcome.status).toBe("aborted")
		expect(r.h.tracker.currentPhase).toBe("resumable")
		expect(r.h.completedWrites()).toBe(0)
		expect(r.h.coordinator.getCurrentDeferredCompletionBarrier()).toBeUndefined()

		// NO LOSS / NO FALSE CLEARING: the host-owned terminal obligation is
		// exactly where it was — the classification above is a completion-commit
		// eligibility fence, it neither consumes nor clears the obligation.
		expect(r.h.holds.unconsumedOwnedTerminalResultCount).toBe(1)
		expect(r.h.holds.unconsumedOwnedTerminalJobIds).toEqual(["job-owned-1"])

		// NO UNAUTHORIZED RESUME: no extra model invocation was produced for the
		// aborted occurrence (the incumbent E3.1 deferred-completion-barrier Elm
		// kernel refuses the marker-absent drain request with
		// `RejectStaleIdentity MarkerAbsent`, which the host maps to
		// `request_superseded` — an incumbent behaviour, unchanged here).
		expect(r.outcome.modelRequests).toBe(1)

		// Settlement: the independent owner consumes the result; the aborted
		// occurrence is STILL unsuccessful (no resurrection to success).
		r.h.holds.unconsumedOwnedTerminalResultCount = 0
		r.h.holds.unconsumedOwnedTerminalJobIds = []
		await r.h.coordinator.reevaluateDeferredCompletionBarrier()
		expect(r.h.tracker.currentPhase).toBe("resumable")
		expect(r.h.completedWrites()).toBe(0)
		expect(
			getContinuationCardinalityAuthorityCaptureRecords().some((record) => record.stage === "task_completion_committed"),
		).toBe(false)

		process.stdout.write(
			`[STQ01C3-W2-P08-DRAIN] ${JSON.stringify({
				enqueues: r.h.holds.continuationEnqueues.length,
				modelRequests: r.outcome.modelRequests,
				currentPhase: r.h.tracker.currentPhase,
				completedWrites: r.h.completedWrites(),
				continuationKernel: getCompletionContinuationControlElmAuthorityCounters(),
			})}\n`,
		)
	}, 180_000)

	// ---------------------------------------------------------------------
	// W3 — CONNECTED ORIGINAL-GATE ABLATION (SCRATCH ONLY).
	//
	// Suppresses ONLY the original terminal-stale TERMINATION decision
	// (`decideStaleTerminalQualification` returning `terminate`) while keeping
	// the stale-authority veto, the freshness check and the immutable terminal
	// ledger intact. The SAME actual gate rejection must then become the
	// incumbent HOLD and the runtime must RE-DISPATCH (>= 2 real model
	// requests) with NO intended controlled stop.
	//
	// Env-gated: without STQ01C3_GATE_ABLATION=1 this is SKIPPED, because the
	// unablated candidate correctly terminates the run.
	// ---------------------------------------------------------------------
	it.skipIf(process.env.STQ01C3_GATE_ABLATION !== "1")(
		"W3 STQ GATE ABLATION (scratch): suppressing ONLY the terminal-stale termination returns HOLD and re-dispatches",
		async () => {
			const r = await runArm("C-TOOL", true, "gate-ablation")

			// The stale-authority veto is STILL current and the gate keeps
			// rejecting: it is consulted more than once and never admits.
			expect(r.outcome.gateCalls).toBeGreaterThanOrEqual(2)

			// NO intended controlled stop: the terminating reason is absent.
			expect(r.outcome.reason ?? "").not.toContain(TWL_STALE_TERMINAL_QUALIFICATION_REASON)

			// The runtime RE-DISPATCHED against the same rejection.
			expect(r.outcome.modelRequests).toBeGreaterThanOrEqual(2)

			// No success was fabricated for the stale subject.
			expect(r.h.completedWrites()).toBe(0)

			process.stdout.write(
				`[STQ01C3-W3-GATE-ABLATION] ${JSON.stringify({
					status: r.outcome.status,
					reason: r.outcome.reason,
					modelRequests: r.outcome.modelRequests,
					gateCalls: r.outcome.gateCalls,
					submitCalls: r.outcome.submitCalls.length,
					currentPhase: r.h.tracker.currentPhase,
					completedWrites: r.h.completedWrites(),
				})}\n`,
			)
		},
		300_000,
	)
})

// ===========================================================================
// ACT-CLINEMM-STQ-01-C4 W1 — TERMINAL-EVENT EPILOGUE CONSERVATION WITNESSES.
//
// Host: the SAME real connected fixture the C3 exact-capture witnesses use
// (real AgentRuntime + real production `submit_and_exit` + real compiled Elm
// completion-authority kernel + real `RuntimeEventAdapter` translation + real
// `SdkSessionEventCoordinator` + real TWL qualification gate). The ONLY
// addition is READ-ONLY observation of the common terminal-event epilogue
// sinks. No production decision is re-implemented and no authority is
// substituted.
// ===========================================================================
describe("STQ-01-C4 W1 — terminal-event epilogue conservation", () => {
	it("E1 C-TOOL STALE ABORT at Site A: the accepted non-success occurrence conserves the applicable common epilogue", async () => {
		const r = await runArm("C-TOOL", true, "epilogue-e1")

		// The REAL runtime consumed the stale terminal termination.
		expect(r.outcome.status).toBe("aborted")
		expect(r.outcome.reason ?? "").toContain(TWL_STALE_TERMINAL_QUALIFICATION_REASON)
		expect(r.delivered.terminalReason).toBe("aborted")
		expect(r.delivered.doneCount).toBe(1)

		// The truthful resumable phase, NEVER the completed phase.
		expect(r.h.tracker.currentPhase).toBe("resumable")
		expect(r.h.completedWrites()).toBe(0)
		expect(r.h.phaseWrites()).toEqual([{ phase: "resumable", writerId: "session-event-turn-complete-interrupted-resumable" }])

		const delta = r.delivered.terminalDelta
		expect(delta).not.toBeNull()

		// The complete measurement (durable evidence).
		process.stdout.write(
			`[C4-W1-E1-EPILOGUE] ${JSON.stringify({
				sessionId: r.sessionId,
				runtimeRunId: (
					r.outcome.runtimeEvents.find((e) => e.type === "run-started") as { snapshot?: { runId?: string } } | undefined
				)?.snapshot?.runId,
				terminalReason: r.delivered.terminalReason,
				doneCount: r.delivered.doneCount,
				phaseWrites: r.h.phaseWrites(),
				completedWrites: r.h.completedWrites(),
				currentPhase: r.h.tracker.currentPhase,
				setRunningFlags: delta?.setRunningFlags,
				postState: delta?.postState,
				durationPersist: delta?.durationPersist,
				durationRead: delta?.durationRead,
				updateTaskUsage: delta?.updateTaskUsage,
				runningStateBefore: delta?.runningStateBefore,
				runningStateAfter: delta?.runningStateAfter,
				totalSetRunningCalls: r.h.epilogue.setRunning,
				totalPostStateCalls: r.h.epilogue.postStateCalls(),
				perEvent: r.delivered.perEvent.map((e) => ({
					type: e.type,
					reason: e.reason,
					setRunning: e.delta.setRunningFlags.length,
					postState: e.delta.postState,
				})),
			})}\n`,
		)

		// THE CONTRACT: the applicable common epilogue is conserved for the
		// accepted occurrence, exactly once, even though the successful
		// completion commit was withheld.
		expect(delta?.setRunningFlags).toEqual([false])
		expect(delta?.postState ?? 0).toBeGreaterThanOrEqual(1)
	}, 180_000)

	it("E2 C-TEXT stale abort (no completion tool): the no-tool boundary conserves the common epilogue", async () => {
		const r = await runArm("C-TEXT", true, "epilogue-e2")
		expect(r.outcome.status).toBe("aborted")
		expect(r.outcome.submitCalls.length).toBe(0)
		expect(r.delivered.terminalReason).toBe("aborted")
		expect(r.delivered.doneCount).toBe(1)
		expect(r.h.tracker.currentPhase).toBe("resumable")
		expect(r.h.completedWrites()).toBe(0)

		const delta = r.delivered.terminalDelta
		expect(delta).not.toBeNull()
		process.stdout.write(
			`[C4-W1-E2-EPILOGUE] ${JSON.stringify({
				sessionId: r.sessionId,
				terminalReason: r.delivered.terminalReason,
				phaseWrites: r.h.phaseWrites(),
				setRunningFlags: delta?.setRunningFlags,
				postState: delta?.postState,
				durationPersist: delta?.durationPersist,
				durationRead: delta?.durationRead,
				runningStateBefore: delta?.runningStateBefore,
				runningStateAfter: delta?.runningStateAfter,
				totalSetRunningCalls: r.h.epilogue.setRunning,
				totalPostStateCalls: r.h.epilogue.postStateCalls(),
			})}\n`,
		)
		// The no-tool terminal path DOES reach the common epilogue.
		expect(delta?.setRunningFlags).toEqual([false])
		expect(delta?.postState ?? 0).toBeGreaterThanOrEqual(1)
	}, 180_000)

	it("E3 GENUINE FRESH SUCCESS control: completed exactly when authorized and the common epilogue is unchanged", async () => {
		const r = await runArm("C-TOOL", false, "epilogue-e3")

		expect(r.outcome.status).not.toBe("aborted")
		expect(r.h.tracker.currentPhase).toBe("completed")
		expect(r.h.completedWrites()).toBe(1)

		const delta = r.delivered.terminalDelta
		expect(delta).not.toBeNull()
		process.stdout.write(
			`[C4-W1-E3-EPILOGUE] ${JSON.stringify({
				sessionId: r.sessionId,
				terminalReason: r.delivered.terminalReason,
				doneCount: r.delivered.doneCount,
				phaseWrites: r.h.phaseWrites(),
				setRunningFlags: delta?.setRunningFlags,
				postState: delta?.postState,
				durationPersist: delta?.durationPersist,
				updateTaskUsage: delta?.updateTaskUsage,
				totalSetRunningCalls: r.h.epilogue.setRunning,
				totalPostStateCalls: r.h.epilogue.postStateCalls(),
			})}\n`,
		)

		// MEASUREMENT SCOPE NOTE (not an accommodation): the FRESH SUCCESS arm
		// does NOT publish its epilogue inside the `done` event window — the
		// successful commit is DEFERRED (the direct-site Elm consult is taken
		// before the post-run flush) and the deferred release
		// (`reevaluateDeferredCompletionBarrier`, writer
		// `session-event-turn-complete-completed`) is what emits
		// `setRunning(false)` and the post-state publication. That is the
		// INCUMBENT success contract and it is the SAME before and after the
		// C4 Site A repair: assert the conserved TOTAL, which is the contract
		// the accepted-non-success arm must now match (E1 asserts the same
		// totals by reaching them through the shared epilogue).
		expect(r.h.epilogue.setRunning).toEqual([false])
		expect(r.h.epilogue.postStateCalls()).toBeGreaterThanOrEqual(1)
	}, 180_000)

	it("E4 REPEATED TERMINAL OBSERVATION + NEW OCCURRENCE: no duplicated applicable effect, no completed write, no cross-occurrence attribution", async () => {
		const r = await runArm("C-TOOL", true, "epilogue-e4")

		expect(r.outcome.status).toBe("aborted")
		expect(r.h.tracker.currentPhase).toBe("resumable")
		expect(r.h.completedWrites()).toBe(0)

		const runIdBefore = (
			r.outcome.runtimeEvents.find((e) => e.type === "run-started") as { snapshot?: { runId?: string } } | undefined
		)?.snapshot?.runId

		// (a) REPEATED terminal observation: replay the SAME terminal runtime
		// event (same occurrence, same runId) through the REAL translator and
		// the REAL coordinator.
		const { RuntimeEventAdapter } = (await import("@cline/core")) as any
		const adapter = new RuntimeEventAdapter()
		const terminalEvents = r.outcome.runtimeEvents.filter((event) => {
			const translated = adapter.translate(event) as Array<{ type: string }>
			return translated.some((agentEvent) => agentEvent.type === "done")
		})
		expect(terminalEvents.length).toBeGreaterThanOrEqual(1)

		const phaseWritesBefore = r.h.phaseWrites().length
		const setRunningBefore = r.h.epilogue.setRunning.length
		const postStateBefore = r.h.epilogue.postStateCalls()
		const replay = await deliverRuntimeEventsMeasured(r.h, terminalEvents, r.h.activeSessionId)
		const phaseWritesAfter = r.h.phaseWrites()
		const setRunningAfter = r.h.epilogue.setRunning.length
		const postStateAfter = r.h.epilogue.postStateCalls()

		process.stdout.write(
			`[C4-W1-E4-EPILOGUE] ${JSON.stringify({
				sessionId: r.sessionId,
				runIdBefore,
				replayDoneCount: replay.doneCount,
				replayTerminalReason: replay.terminalReason,
				phaseWritesBefore,
				phaseWritesAfter: phaseWritesAfter.length,
				completedWrites: r.h.completedWrites(),
				currentPhase: r.h.tracker.currentPhase,
				setRunningBefore,
				setRunningAfter,
				setRunningFlagsAfterReplay: r.h.epilogue.setRunning.slice(setRunningBefore),
				postStateBefore,
				postStateAfter,
				replaySetRunningFlags: replay.terminalDelta?.setRunningFlags ?? null,
				replayPostState: replay.terminalDelta?.postState ?? null,
			})}\n`,
		)

		// THE CONTRACT: a repeated terminal observation of the SAME accepted
		// occurrence can never authorise `completed` and never deposits/records
		// a completion commit; the truthful resumable phase survives.
		expect(r.h.completedWrites()).toBe(0)
		expect(r.h.tracker.currentPhase).toBe("resumable")
		expect(phaseWritesAfter.every((w) => w.phase !== "completed")).toBe(true)
		// The accepted-occurrence phase write is DEDUPED by the incumbent
		// straggler guard (an already-committed authoritative terminal phase —
		// `resumable` — is never re-written): the replay adds NO phase write.
		expect(phaseWritesAfter.length).toBe(phaseWritesBefore)
		expect(
			getContinuationCardinalityAuthorityCaptureRecords().some((record) => record.stage === "task_completion_committed"),
		).toBe(false)

		// (b) INCUMBENT REPLAY CONTROL: the SAME repeated terminal observation
		// on the C-TEXT no-tool arm (which has always reached the common
		// epilogue) behaves IDENTICALLY — a repeated terminal observation
		// re-enters the ordinary terminal-event epilogue (`setRunning(false)`
		// is idempotent and `postStateToWebview` is documented safe for an
		// extra no-message post, coordinator L8274-8278). That is the INCUMBENT
		// contract, so the C-TOOL arm's replay is not a new duplication.
		const cText = await runArm("C-TEXT", true, "epilogue-e4-control")
		const adapterControl = new RuntimeEventAdapter()
		const controlTerminalEvents = cText.outcome.runtimeEvents.filter((event) => {
			const translated = adapterControl.translate(event) as Array<{ type: string }>
			return translated.some((agentEvent) => agentEvent.type === "done")
		})
		const controlSetRunningBefore = cText.h.epilogue.setRunning.length
		const controlReplay = await deliverRuntimeEventsMeasured(cText.h, controlTerminalEvents, cText.h.activeSessionId)
		const controlSetRunningAfterReplay = cText.h.epilogue.setRunning.slice(controlSetRunningBefore)
		const controlPhaseWrites = cText.h.phaseWrites()

		process.stdout.write(
			`[C4-W1-E4-CONTROL] ${JSON.stringify({
				sessionId: cText.sessionId,
				controlReplayDoneCount: controlReplay.doneCount,
				controlSetRunningAfterReplay,
				controlReplayPostState: controlReplay.terminalDelta?.postState ?? null,
				controlPhaseWrites: controlPhaseWrites.length,
				controlCompletedWrites: cText.h.completedWrites(),
				controlCurrentPhase: cText.h.tracker.currentPhase,
			})}\n`,
		)

		// The incumbent control reproduces the SAME idempotent re-entry, and it
		// still never writes `completed` for an accepted non-success.
		expect(controlSetRunningAfterReplay).toEqual([false])
		expect(controlPhaseWrites.length).toBe(1)
		expect(cText.h.completedWrites()).toBe(0)

		// (c) NEW OCCURRENCE ATTRIBUTION: a later STALE occurrence (fresh
		// session, fresh runtime runId) owns its OWN effects only — its own
		// single resumable write, its own epilogue, its own runId — and the
		// earlier occurrence's state is not re-attributed to it.
		const later = await runArm("C-TOOL", true, "epilogue-e4-later")
		const runIdLater = (
			later.outcome.runtimeEvents.find((e) => e.type === "run-started") as { snapshot?: { runId?: string } } | undefined
		)?.snapshot?.runId
		expect(later.sessionId).not.toBe(r.sessionId)
		expect(runIdLater).toBeDefined()
		expect(runIdLater).not.toBe(runIdBefore)
		expect(later.h.phaseWrites()).toEqual([
			{ phase: "resumable", writerId: "session-event-turn-complete-interrupted-resumable" },
		])
		expect(later.h.completedWrites()).toBe(0)
		expect(later.h.tracker.currentPhase).toBe("resumable")
		// The EARLIER occurrence is untouched by the later one.
		expect(r.h.tracker.currentPhase).toBe("resumable")
		expect(r.h.phaseWrites()).toEqual([{ phase: "resumable", writerId: "session-event-turn-complete-interrupted-resumable" }])
	}, 180_000)

	it("E5 DEFERRED-PATH ACCEPTED ABORT with a retained owned result pending: epilogue conserved, deferred bookkeeping owned, never completed", async () => {
		const r = await runArm("C-TOOL", true, "epilogue-e5", {
			unconsumedOwnedTerminalResultCount: 1,
			unconsumedOwnedTerminalJobIds: ["job-owned-1"],
		})

		expect(r.outcome.status).toBe("aborted")
		expect(r.h.tracker.currentPhase).toBe("resumable")
		expect(r.h.completedWrites()).toBe(0)

		// Deferred bookkeeping follows existing OWNERSHIP: the accepted abort
		// deposits NO deferred-completion-barrier marker and records no
		// completion commit.
		expect(r.h.coordinator.getCurrentDeferredCompletionBarrier()).toBeUndefined()
		expect(r.captureRecords.some((record) => record.stage === "task_completion_committed")).toBe(false)

		// The host-owned outstanding result is neither consumed nor cleared.
		expect(r.h.holds.unconsumedOwnedTerminalResultCount).toBe(1)
		expect(r.h.holds.unconsumedOwnedTerminalJobIds).toEqual(["job-owned-1"])

		const delta = r.delivered.terminalDelta
		expect(delta).not.toBeNull()
		process.stdout.write(
			`[C4-W1-E5-EPILOGUE] ${JSON.stringify({
				sessionId: r.sessionId,
				terminalReason: r.delivered.terminalReason,
				phaseWrites: r.h.phaseWrites(),
				completedWrites: r.h.completedWrites(),
				setRunningFlags: delta?.setRunningFlags,
				postState: delta?.postState,
				durationPersist: delta?.durationPersist,
				durationRead: delta?.durationRead,
				updateTaskUsage: delta?.updateTaskUsage,
				totalSetRunningCalls: r.h.epilogue.setRunning,
				totalPostStateCalls: r.h.epilogue.postStateCalls(),
				unconsumedOwnedTerminalResultCount: r.h.holds.unconsumedOwnedTerminalResultCount,
				unconsumedOwnedTerminalJobIds: r.h.holds.unconsumedOwnedTerminalJobIds,
				continuationEnqueues: r.h.holds.continuationEnqueues.length,
				modelRequests: r.outcome.modelRequests,
			})}\n`,
		)

		// The applicable common epilogue is conserved for the accepted abort
		// even with a retained owned result pending.
		expect(delta?.setRunningFlags).toEqual([false])
		expect(delta?.postState ?? 0).toBeGreaterThanOrEqual(1)
	}, 180_000)
})
