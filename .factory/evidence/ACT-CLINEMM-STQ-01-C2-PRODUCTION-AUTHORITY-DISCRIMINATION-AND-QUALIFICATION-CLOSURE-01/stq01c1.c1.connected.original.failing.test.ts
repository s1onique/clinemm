/**
 * ACT-CLINEMM-STQ-01-C1 (W1) — CONNECTED RUNTIME GREEN FOR THE TERMINAL-STALE
 * QUALIFICATION DEAD END.
 *
 * Drives the REAL production completion path end to end for the terminal-stale
 * trajectory:
 *
 *   genuine local qualification PASS for subject A (real producer/executor +
 *   consumption) -> committed terminal completion -> real Git advancement with
 *   unchanged relevant file bytes -> the REAL AgentRuntime reaches its OWN
 *   completion rejection -> `taskWorkLedgerCompletionGate` ->
 *   `decideStaleTerminalQualification` -> `{ terminate: true, reason }`
 *   -> `getCompletionGateHold` -> `applyStopControl` -> `ControlledStopError`
 *   -> `aborted` -> production `RuntimeEventAdapter` -> `SdkSessionEventCoordinator`
 *   -> committed `resumable` host turn phase.
 *
 * Two independent completion entries:
 *   C-TEXT: text-only / no-tool completion.
 *   C-TOOL: a configured terminal (`completesRun`) completion tool.
 *
 * REAL: the local qualification producer/executor, the compiled Elm kernel, the
 * coordinator, the durable sidecar, the completion gate, the AgentRuntime, the
 * runtime terminal event, the production RuntimeEventAdapter translation, the
 * SdkSessionEventCoordinator and the committed TurnStateTracker.
 * SUBSTITUTED: only the deterministic scripted model transport and the
 * VS-Code-only host deps that carry no ledger authority.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM.
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentRuntimeEvent } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { CommandJobManager } from "../command-job-manager"
import { subscribeCanonicalRuntimeEventsToShadow } from "../canonical-event-subscription"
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
	TWL_STALE_TERMINAL_QUALIFICATION_REASON,
	TWL_QUALIFICATION_DEAD_END_PREFIX,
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
import { legacyHarnessElmProvider } from "./completion-authority-elm-test-provider.h03"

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
})

afterEach(() => {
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
	const root = tempDir("stq01c1-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "stq01c1@example.invalid"])
	gitIn(root, ["config", "user.name", "STQ01C1"])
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
		checkId: "stq01c1-add",
		executable: process.execPath,
		argv: ["check.mjs"],
		cwdRelative: "",
		executionDeadlineMs: 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["subject.txt", "add.mjs", "check.mjs"],
	})
}

async function openHostSession(input: { readonly sessionId: string; readonly workspace: string }) {
	process.env.CLINE_DIR = path.join(tempDir("stq01c1-cline-"), ".cline")
	bindSessionExecutionPolicy(input.sessionId, resolveEffectiveExecutionPolicy({}))
	const sessionsDir = tempDir("stq01c1-sessions-")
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
		attestationId: `att-stq01c1-${label}`,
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
// The REAL production host boundary (event translation + coordinator + tracker)
// ---------------------------------------------------------------------------

interface Harness {
	readonly coordinator: SdkSessionEventCoordinator
	readonly tracker: TurnStateTracker
	readonly phaseWrites: () => readonly { phase: string; writerId: string | undefined }[]
	readonly activeSessionId: string
	readonly translatorState: MessageTranslatorState
}

function makeHarness(activeSessionId: string, taskId: string): Harness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const phaseWrites: { phase: string; writerId: string | undefined }[] = []
	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () => ({
				sessionId: activeSessionId,
				sdkHost: {},
				unsubscribe: vi.fn(),
				startResult: { sessionId: activeSessionId },
				isRunning: false,
			}),
			setRunning: vi.fn(),
		},
		messages: { appendAndEmit: vi.fn() },
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => ({ taskId }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((phase: string, anchorTs?: number, writerId?: string) => {
			phaseWrites.push({ phase, writerId })
			tracker.setWithWriter(phase as never, anchorTs, {
				writerId: (writerId ?? "unknown-legacy-writer") as never,
			})
		}) as never,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent,
		getElmCompletionAuthorityDecision: legacyHarnessElmProvider(),
		getPendingPromptCount: () => ({ available: true, count: 0 }),
		getActiveNotifyCount: () => 0,
		hasActiveNotify: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: () => 0,
		getUnconsumedOwnedTerminalJobIds: () => [],
		enqueueCompletionContinuation: async () => ({ kind: "delivered" as const }),
		liveTools: () => ["command_status", "submit_and_exit"],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
	} as never)

	return {
		coordinator,
		tracker,
		phaseWrites: () => [...phaseWrites],
		activeSessionId,
		translatorState,
	}
}

async function deliverRuntimeEvents(
	h: Harness,
	events: readonly AgentRuntimeEvent[],
	sessionId: string,
): Promise<{ readonly delivered: number; readonly terminalReason: string | null; readonly doneCount: number }> {
	const { RuntimeEventAdapter } = (await import("@cline/core")) as any
	const adapter = new RuntimeEventAdapter()
	let delivered = 0
	let terminalReason: string | null = null
	let doneCount = 0
	for (const event of events) {
		const agentEvents = adapter.translate(event) as Array<{ type: string; reason?: string }>
		for (const agentEvent of agentEvents) {
			await h.coordinator.handleSessionEvent({
				type: "agent_event",
				payload: { sessionId, event: agentEvent },
			} as never)
			delivered += 1
			if (agentEvent.type === "done") {
				doneCount += 1
				terminalReason = typeof agentEvent.reason === "string" ? agentEvent.reason : null
			}
		}
	}
	return { delivered, terminalReason, doneCount }
}

// ---------------------------------------------------------------------------
// The deterministic scripted model transport (only transport substituted)
// ---------------------------------------------------------------------------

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
	readonly toolExecutions: string[]
}

/**
 * Drive the REAL AgentRuntime to its own completion rejection with the stale
 * terminal ledger already in place.
 */
async function driveConnectedRuntime(input: {
	readonly sessionId: string
	readonly arm: "C-TEXT" | "C-TOOL"
	readonly reportText: string
}): Promise<ConnectedOutcome> {
	const { AgentRuntime } = await import("@cline/agents")
	const terminalReports: string[] = []
	const terminalTool: import("@cline/shared").AgentTool<{ summary: string }, string> = {
		name: "submit_and_exit",
		description: "Submit the final report for this run",
		inputSchema: { type: "object" },
		lifecycle: { completesRun: true },
		async execute(toolInput: { summary: string }) {
			terminalReports.push(toolInput.summary)
			return `submitted: ${toolInput.summary}`
		},
	} as never

	let gateCalls = 0
	const model = new ScriptedModel((index) => {
		if (input.arm === "C-TEXT") {
			return textOnlyCompletion(input.reportText)
		}
		// C-TOOL: call the configured terminal completion tool on the first turn.
		if (index === 0) {
			return terminalToolCall("call_submit", "submit_and_exit", () => ({ summary: input.reportText }))
		}
		return textOnlyCompletion(input.reportText)
	})

	const productionHooks = composeTaskWorkLedgerBeforeTool(composeTaskWorkLedgerBeforeModel({}))

	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({
		model,
		tools: input.arm === "C-TOOL" ? [terminalTool] : [],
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
		.flatMap((message) =>
			(message.content ?? []).filter((part) => part.type === "text").map((part) => part.text ?? ""),
		)

	return {
		status: typeof result?.status === "string" ? result.status : (snapshot.status ?? null),
		reason: controlledStopReason,
		assistantTexts,
		runtimeEvents: [...runtimeEvents],
		modelRequests: model.requests.length,
		gateCalls,
		toolExecutions: terminalReports,
	}
}

/**
 * Shared incident-shaped trajectory for one completion arm.
 */
async function runArm(arm: "C-TEXT" | "C-TOOL") {
	const workspace = makeWorkspace()
	const sessionId = `session-stq01c1-${arm.toLowerCase()}`
	const { binding, sessionsDir } = await openHostSession({ sessionId, workspace })
	await settleRoot(binding, arm.toLowerCase())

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

	// (2) THE REAL SUBJECT ADVANCEMENT: every relevant file byte is unchanged;
	// only the repository HEAD advances.
	const addBefore = digestOf(path.join(workspace, "add.mjs"))
	fs.writeFileSync(path.join(workspace, "integration-advance.txt"), "concurrent repository advance\n")
	gitIn(workspace, ["add", "integration-advance.txt"])
	gitIn(workspace, ["commit", "-qm", "concurrent repository advance"])
	expect(digestOf(path.join(workspace, "add.mjs"))).toBe(addBefore)

	// (3) DRIVE THE REAL RUNTIME TO ITS OWN COMPLETION REJECTION.
	const reportText = `THE-${arm}-REPORT: the qualification was never re-established for the advanced subject.`
	const outcome = await driveConnectedRuntime({ sessionId, arm, reportText })

	return { binding, sessionsDir, workspace, sessionId, outcome, reportText, subjectA, revisionBefore, snapshotPath, persistedBefore }
}

describe("STQ-01-C1 W1 — connected runtime terminal-stale qualification", () => {
	it("C-TEXT: text-only completion consumes the terminating gate decision and aborts", async () => {
		const r = await runArm("C-TEXT")

		// The runtime CONSUMED the stale-terminal termination.
		expect(r.outcome.status).toBe("aborted")
		expect(r.outcome.reason ?? "").toContain(TWL_STALE_TERMINAL_QUALIFICATION_REASON)
		expect(r.outcome.reason ?? "").toContain(TWL_QUALIFICATION_DEAD_END_PREFIX)

		// The final assistant report SURVIVED the termination.
		expect(r.outcome.assistantTexts.join("\n")).toContain(r.reportText)

		// No additional model dispatch after the eligible termination decision.
		expect(r.outcome.modelRequests).toBe(1)
		expect(r.outcome.gateCalls).toBeGreaterThanOrEqual(1)

		// Real terminal event -> production translation -> committed resumable phase.
		const h = makeHarness(r.sessionId, r.sessionId)
		const delivered = await deliverRuntimeEvents(h, r.outcome.runtimeEvents, h.activeSessionId)
		expect(delivered.delivered).toBeGreaterThan(0)
		expect(delivered.terminalReason).toBe("aborted")
		expect(delivered.doneCount).toBe(1)
		expect(h.tracker.currentPhase).toBe("resumable")
		expect(h.phaseWrites().map((w) => w.phase)).toEqual(["resumable"])

		// Ledger conservation: frozen terminal snapshot unchanged, no new PASS.
		expect(modelOf(r.binding).status.kind).toBe("terminal")
		expect(modelOf(r.binding).revision).toBe(r.revisionBefore)
		expect(fs.readFileSync(r.snapshotPath).equals(r.persistedBefore)).toBe(true)
		expect(authoritySubjectDigest(r.binding)).toBe(r.subjectA)
	})

	it("C-TOOL: the configured terminal completion tool reaches the same terminating gate decision", async () => {
		const r = await runArm("C-TOOL")

		// The terminal tool ACTUALLY executed with the distinctive report.
		expect(r.outcome.toolExecutions).toEqual([r.reportText])

		expect(r.outcome.status).toBe("aborted")
		expect(r.outcome.reason ?? "").toContain(TWL_STALE_TERMINAL_QUALIFICATION_REASON)
		expect(r.outcome.reason ?? "").toContain(TWL_QUALIFICATION_DEAD_END_PREFIX)

		// No additional model dispatch after the terminal-tool gate rejection.
		expect(r.outcome.modelRequests).toBe(1)
		expect(r.outcome.gateCalls).toBeGreaterThanOrEqual(1)

		const h = makeHarness(r.sessionId, r.sessionId)
		const delivered = await deliverRuntimeEvents(h, r.outcome.runtimeEvents, h.activeSessionId)
		expect(delivered.delivered).toBeGreaterThan(0)
		expect(delivered.terminalReason).toBe("aborted")
		expect(delivered.doneCount).toBe(1)
		expect(h.tracker.currentPhase).toBe("resumable")
		expect(h.phaseWrites().map((w) => w.phase)).toEqual(["resumable"])

		// Ledger conservation: frozen terminal snapshot unchanged, no new PASS.
		expect(modelOf(r.binding).status.kind).toBe("terminal")
		expect(modelOf(r.binding).revision).toBe(r.revisionBefore)
		expect(fs.readFileSync(r.snapshotPath).equals(r.persistedBefore)).toBe(true)
		expect(authoritySubjectDigest(r.binding)).toBe(r.subjectA)
	})
})
