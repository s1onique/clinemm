/**
 * ACT-CLINEMM-VTK-08-C3 (W2) — A05 COMPOSED CROSS-AUTHORITY WITNESS.
 *
 * Compose the REAL upstream TWL completion gate (consumed by the REAL
 * AgentRuntime at its completion decision) with the REAL downstream deferred
 * completion barrier (SdkSessionEventCoordinator.reevaluateDeferredCompletionBarrier
 * with real observation authority + real compiled Elm kernel + real
 * setTurnPhase("completed") commit) in ONE fixture sharing session/task
 * identity.
 *
 *   A05-W  mandatory child outstanding + observation outstanding -> upstream
 *          HOLDS through the real runtime; qualify (verifyItem) -> upstream
 *          RELEASES; downstream still holds on observation; settlement +
 *          reevaluation -> committed success.
 *   A05-O  matched sequence, observation settled first while mandatory child
 *          outstanding -> upstream still withholds; after qualification ->
 *          eligible success.
 *   A05-Autonomy  TWL released, inject each outstandingAutonomousWork disjunct
 *          -> downstream refuses; cleared control admits.
 *
 * REAL seams: attachTaskWorkLedgerForStartedSession -> coordinator -> Elm TWL
 * kernel -> taskWorkLedgerCompletionGate; AgentRuntime consuming
 * completionPolicy.completionGate; SdkSessionEventCoordinator deferred barrier
 * + BackgroundNotifyCoordinator observation + compiled Elm completion-authority
 * kernel (setElmAuthorityProvider(REAL_KERNEL)) + setTurnPhase completed.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (offline; NOT LIVE).
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import type { CoreSessionEvent } from "@cline/core"
import type { AgentMessage, AgentModel, AgentModelEvent, AgentModelRequest } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	recordTerminalReceiptFromLifecycle,
} from "../background-notify-coordinator"
import {
	enqueueElmAuthorityRecord,
	flushElmAuthorityForSession,
	getElmAuthorityCompletionDecision,
	resetElmAuthorityForTests,
	setElmAuthorityProvider,
} from "../completion-authority-elm-authority-runtime"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"
import { TurnStateTracker } from "../turn-state-tracker"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn(), trace: vi.fn() },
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

vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: { captureTerminalUserIntervention: () => {}, captureTerminalExecution: () => {} },
}))

const HERE = dirname(fileURLToPath(import.meta.url))
const REAL_KERNEL_PATH = join(HERE, "..", "..", "..", "elm", "completion-authority", "vendor", "completion-authority.js")

const SESSION_ID = "SESSION-VTK08C3-A05"
const TASK_ID = "TASK-VTK08C3-A05"
const ARTIFACT_REL = "reports/vtk08c3-a05-done.txt"

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(private readonly steps: Array<() => AgentModelEvent[]>) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		return (async function* () {
			if (!step) return
			for (const event of step()) yield event
		})()
	}
}

const finishStep = (text: string) => (): AgentModelEvent[] => [
	{ type: "text-delta", text },
	{ type: "finish", reason: "stop" },
]

const textOf = (message: AgentMessage | undefined): string =>
	(message?.content ?? []).map((part) => (part.type === "text" ? part.text : "")).join("\n")

const agentEvent = (sessionId: string, event: Record<string, unknown>): CoreSessionEvent =>
	({ type: "agent_event", payload: { sessionId, event: event as never } }) as CoreSessionEvent

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
	CLINEMM_EXPERIMENTAL_SANDBOX: process.env.CLINEMM_EXPERIMENTAL_SANDBOX,
}

let root = ""
let sessionsDir = ""
let workspace = ""
const attached = new Set<string>()

interface DownstreamFixture {
	coordinator: SdkSessionEventCoordinator
	tracker: TurnStateTracker
	translatorState: MessageTranslatorState
	notify: BackgroundNotifyCoordinator
	control: { pendingPromptAvailable: boolean; pendingPromptCount: number; activeNotifyJobIds: Set<string> }
	completionCommits: () => number
	decisionReasons: string[]
	dispose: () => void
}

function makeDownstream(): DownstreamFixture {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	let now = 0
	const notify = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: ({ jobId }) => ({ kind: "not_found" as const, jobId }),
		now: () => ++now,
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
	})
	const control = { pendingPromptAvailable: true, pendingPromptCount: 0, activeNotifyJobIds: new Set<string>() }
	const decisionReasons: string[] = []
	let completionCommits = 0
	enqueueElmAuthorityRecord({ stage: "task_started", sessionId: SESSION_ID, taskId: TASK_ID })
	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () => ({
				sessionId: SESSION_ID,
				sdkHost: {} as never,
				unsubscribe: vi.fn(),
				startResult: { sessionId: SESSION_ID },
				isRunning: false,
			}),
			setRunning: vi.fn(),
		},
		messages: { appendAndEmit: vi.fn(), emitHookMessage: vi.fn() },
		taskHistory: { updateTaskUsage: vi.fn() } as never,
		getTask: () => ({ taskId: TASK_ID }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((phase: string, anchorTs: number, writerId?: string) => {
			const previous = tracker.currentPhase
			tracker.setWithWriter(phase as never, anchorTs, { writerId: (writerId ?? "unknown") as never })
			if (tracker.currentPhase !== previous && tracker.currentPhase === "completed") completionCommits += 1
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent,
		getElmCompletionAuthorityDecision: (sid?: string) => {
			const decision = getElmAuthorityCompletionDecision(sid ?? SESSION_ID)
			decisionReasons.push(`${decision.kind}:${(decision as { reason?: string }).reason ?? ""}`)
			return decision
		},
		flushElmAuthorityForSession: (sid: string) => flushElmAuthorityForSession(sid),
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: (sid: string | undefined) =>
			sid === SESSION_ID ? notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID) : 0,
		getUnconsumedOwnedTerminalJobIds: (sid: string | undefined, tid: string | undefined) =>
			sid === SESSION_ID ? notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, tid) : [],
		getPendingPromptCount: () => ({ available: control.pendingPromptAvailable, count: control.pendingPromptCount }),
		getActiveNotifyCount: () => control.activeNotifyJobIds.size,
		hasActiveNotify: (jobId: string) => control.activeNotifyJobIds.has(jobId),
		getLaunchedBackgroundJobIds: () => Array.from(control.activeNotifyJobIds),
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		liveTools: () => ["submit_and_exit", "command_status"],
	} as unknown as SdkSessionEventCoordinatorOptions)

	return {
		coordinator,
		tracker,
		translatorState,
		notify,
		control,
		completionCommits: () => completionCommits,
		decisionReasons,
		dispose: () => notify.dispose(),
	}
}

async function attachTWL() {
	const artifact = join(workspace, ARTIFACT_REL)
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId: SESSION_ID,
		objective: "VTK-08-C3 A05 composed witness",
		mode: "act",
		completionCondition: `exists:${artifact}`,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("fixture requires an attached TWL binding")
	attached.add(SESSION_ID)
	return { binding, artifact }
}

function registerObservation(notify: BackgroundNotifyCoordinator, jobId: string): void {
	const recorded = notify.recordNonNotifyTerminalObservation({ jobId, sessionId: SESSION_ID, taskId: TASK_ID })
	expect(recorded.kind).toBe("recorded")
	const receipt = recordTerminalReceiptFromLifecycle(notify, {
		event: "command_job_terminal_committed",
		jobId,
		ownerSessionId: SESSION_ID,
		ownerTaskId: TASK_ID,
		jobState: "completed",
		exitCode: 0,
	})
	expect(receipt.kind).toBe("recorded")
}

async function runtimeAttempt(steps: Array<() => AgentModelEvent[]>, maxIterations: number) {
	const { AgentRuntime } = await import("@cline/agents")
	const model = new ScriptedModel(steps)
	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({
		model,
		tools: [],
		sessionId: SESSION_ID,
		maxIterations,
		completionPolicy: { completionGate: taskWorkLedgerCompletionGate },
	})
	// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry
	const result = (await (runtime as any).run("VTK-08-C3 A05 completion attempt")) as { status: string }
	return { model, result }
}

async function emitSubmitAndExit(fx: DownstreamFixture, summary = "Task completed."): Promise<void> {
	fx.translatorState.setStreamingToolContext("submit_and_exit", { summary })
	await fx.coordinator.handleSessionEvent(
		agentEvent(SESSION_ID, {
			type: "content_start",
			contentType: "tool",
			toolName: "submit_and_exit",
			toolCallId: "tc-submit-a05",
			input: { summary },
		}),
	)
	await fx.coordinator.handleSessionEvent(
		agentEvent(SESSION_ID, {
			type: "content_end",
			contentType: "tool",
			toolName: "submit_and_exit",
			toolCallId: "tc-submit-a05",
			input: { summary },
		}),
	)
	await fx.coordinator.handleSessionEvent(
		agentEvent(SESSION_ID, { type: "done", reason: "completed", text: summary, iterations: 1 }),
	)
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "vtk08c3-a05-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	resetElmAuthorityForTests()
	setElmAuthorityProvider(REAL_KERNEL_PATH)
})

afterEach(() => {
	for (const sessionId of attached) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// a failed-closed fixture must not mask the assertion
		}
	}
	attached.clear()
	resetElmAuthorityForTests()
	if (root.length > 0) rmSync(root, { recursive: true, force: true })
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	if (envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION === undefined) delete process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION
	else process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION
	if (envSnapshot.CLINEMM_EXPERIMENTAL_SANDBOX === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = envSnapshot.CLINEMM_EXPERIMENTAL_SANDBOX
})

describe("ACT-CLINEMM-VTK-08-C3 W2 — A05 composed cross-authority witness", () => {
	it("A05-W — work-first: upstream holds, qualify releases upstream, downstream still holds then commits after settlement", async () => {
		const { binding, artifact } = await attachTWL()
		const breakdown = await binding.coordinator.proposeBreakdown("root", [
			{ itemId: "mandatory-child", title: "a genuinely mandatory obligation", verificationCondition: `exists:${artifact}` },
		])
		expect(breakdown.kind).toBe("committed")
		expect(binding.projection().mandatoryOutstanding).toContain("mandatory-child")

		const fx = makeDownstream()
		registerObservation(fx.notify, "job-a05w")
		expect(fx.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual(["job-a05w"])

		// UPSTREAM through the REAL runtime: gate HOLDS (mandatory child)
		const held = await runtimeAttempt([finishStep("attempt completion"), finishStep("attempt completion")], 2)
		expect(held.result.status).not.toBe("completed")
		expect(textOf(held.model.requests[1]?.messages.at(-1))).toContain("TASK WORK LEDGER")

		// QUALIFY work with a real receipt (artifact + verifyItem)
		mkdirSync(join(workspace, "reports"), { recursive: true })
		writeFileSync(artifact, "done\n")
		expect((await binding.coordinator.verifyItem("mandatory-child")).kind).toBe("committed")
		expect((await binding.coordinator.verifyItem("root")).kind).toBe("committed")

		// UPSTREAM now RELEASES through the REAL runtime
		const released = await runtimeAttempt([finishStep("the work is done")], 1)
		expect(released.result.status).toBe("completed")

		// DOWNSTREAM: observation still outstanding -> submit_and_exit HELD
		await emitSubmitAndExit(fx)
		expect(fx.completionCommits()).toBe(0)
		expect(fx.tracker.currentPhase).not.toBe("completed")

		// authentic settlement of the observation
		fx.notify.consumeNonNotifyTerminalObservation({ jobId: "job-a05w", sessionId: SESSION_ID, taskId: TASK_ID })
		expect(fx.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([])

		// continuation reevaluation -> authoritative success
		await fx.coordinator.notifyAgentTurnDone(SESSION_ID)
		expect(fx.completionCommits()).toBe(1)
		expect(fx.tracker.currentPhase).toBe("completed")
		fx.dispose()
	})

	it("A05-O — observation-first: settle observation while mandatory child outstanding; upstream still withholds; after qualification success", async () => {
		const { binding, artifact } = await attachTWL()
		const breakdown = await binding.coordinator.proposeBreakdown("root", [
			{ itemId: "mandatory-child", title: "a genuinely mandatory obligation", verificationCondition: `exists:${artifact}` },
		])
		expect(breakdown.kind).toBe("committed")

		const fx = makeDownstream()
		registerObservation(fx.notify, "job-a05o")
		expect(fx.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual(["job-a05o"])

		// settle observation FIRST (mandatory child still outstanding)
		fx.notify.consumeNonNotifyTerminalObservation({ jobId: "job-a05o", sessionId: SESSION_ID, taskId: TASK_ID })
		expect(fx.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([])

		// upstream STILL withholds through the real runtime
		const held = await runtimeAttempt([finishStep("attempt completion"), finishStep("attempt completion")], 2)
		expect(held.result.status).not.toBe("completed")
		expect(textOf(held.model.requests[1]?.messages.at(-1))).toContain("TASK WORK LEDGER")

		// qualify work
		mkdirSync(join(workspace, "reports"), { recursive: true })
		writeFileSync(artifact, "done\n")
		expect((await binding.coordinator.verifyItem("mandatory-child")).kind).toBe("committed")
		expect((await binding.coordinator.verifyItem("root")).kind).toBe("committed")

		// upstream releases through the runtime
		const released = await runtimeAttempt([finishStep("the work is done")], 1)
		expect(released.result.status).toBe("completed")

		// downstream observation already settled -> submit_and_exit + reevaluation commits
		await emitSubmitAndExit(fx)
		await fx.coordinator.notifyAgentTurnDone(SESSION_ID)
		expect(fx.completionCommits()).toBe(1)
		expect(fx.tracker.currentPhase).toBe("completed")
		fx.dispose()
	})

	it("A05-Autonomy — each outstandingAutonomousWork disjunct refuses downstream; cleared control admits", async () => {
		// TWL released (no mandatory child): attach and settle root directly
		const { binding, artifact } = await attachTWL()
		mkdirSync(join(workspace, "reports"), { recursive: true })
		writeFileSync(artifact, "done\n")
		expect((await binding.coordinator.verifyItem("root")).kind).toBe("committed")
		expect(binding.projection().mandatoryOutstanding).toEqual([])

		const disjuncts: Array<{ id: string; arm: (fx: DownstreamFixture) => void }> = [
			{
				id: "pendingPromptAuthorityUnknown",
				arm: (fx) => {
					fx.control.pendingPromptAvailable = false
				},
			},
			{
				id: "pendingPromptsKnown",
				arm: (fx) => {
					fx.control.pendingPromptCount = 1
				},
			},
			{
				id: "activeNotifyCount",
				arm: (fx) => {
					fx.control.activeNotifyJobIds.add("job-autonomy")
				},
			},
		]

		for (const disjunct of disjuncts) {
			resetElmAuthorityForTests()
			setElmAuthorityProvider(REAL_KERNEL_PATH)
			const fx = makeDownstream()
			disjunct.arm(fx)
			await emitSubmitAndExit(fx)
			await fx.coordinator.notifyAgentTurnDone(SESSION_ID)
			expect(fx.tracker.currentPhase).not.toBe("completed")
			expect(fx.completionCommits()).toBe(0)
			fx.dispose()
		}

		// cleared matched control admits
		resetElmAuthorityForTests()
		setElmAuthorityProvider(REAL_KERNEL_PATH)
		const control = makeDownstream()
		await emitSubmitAndExit(control)
		await control.coordinator.notifyAgentTurnDone(SESSION_ID)
		expect(control.tracker.currentPhase).toBe("completed")
		expect(control.completionCommits()).toBe(1)
		control.dispose()
	})
})
