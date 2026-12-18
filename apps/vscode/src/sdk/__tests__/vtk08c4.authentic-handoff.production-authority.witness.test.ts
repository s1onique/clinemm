/**
 * ACT-CLINEMM-VTK-08-C4 — AUTHENTIC HANDOFF AND PRODUCTION AUTHORITY
 * CORRESPONDENCE (W1).
 *
 * WHAT THIS REPLACES
 * ------------------
 * The C3 A05 witness (`vtk08c3.cross-authority.composition.witness.test.ts`)
 * built its "successful terminal event" BY HAND (`emitSubmitAndExit`: a
 * hand-written `content_start` / `content_end` / `done` for a runtime that had
 * been constructed with `tools: []`). That proves nothing about the handoff
 * between the authorities: the test manufactured the very event whose
 * authority was the question. It also selected the LEGACY consumption policy
 * (`consumeTerminalAuthority: legacyConsumeTerminalPolicy`) and left the
 * upstream observation provider unregistered.
 *
 * WHAT THIS WITNESS DOES INSTEAD
 * -------------------------------
 *   the REAL `AgentRuntime` (with the REAL `submit_and_exit` tool, whose
 *   `lifecycle.completesRun === true` makes it the terminal completion tool)
 *     -> the REAL production completion gate (`taskWorkLedgerCompletionGate`
 *        installed at `completionPolicy.completionGate`, the same seam the
 *        production session factory installs)
 *     -> the runtime's OWN emitted `AgentRuntimeEvent`s (captured by
 *        `runtime.subscribe`)
 *     -> the PRODUCTION `RuntimeEventAdapter` translation (`@cline/core`)
 *     -> the PRODUCTION `SdkSessionEventCoordinator.handleSessionEvent`
 *     -> the PRODUCTION commit writer `setTurnPhase("completed", undefined,
 *        "session-event-turn-complete-completed")`.
 *
 * NOTHING in this file constructs a `content_start`, `content_end` or `done`
 * event. The only scripted boundary is the model transport (a deterministic
 * scripted model), exactly as in the incumbent production-seam harness
 * (`task-work-ledger.truthful-qualification-termination02.runtime-consumer`).
 *
 * PRODUCTION AUTHORITY SELECTION
 * ------------------------------
 * `BackgroundNotifyCoordinator` is constructed with NO `consumeTerminalAuthority`
 * override, so the PRODUCTION default (`defaultElmAuthority` ->
 * `invokeElmForConsumeDecision`, the compiled Elm `background-notify-authority`
 * kernel) is the authority that decides consumption. Its real decisions are
 * observed through the incumbent audit sink `recordNotifyDecision`; the
 * authority callback is never replaced to capture a status.
 *
 * SHARED OBSERVATION PROVIDER
 * ---------------------------
 * ONE `BackgroundNotifyCoordinator` instance is the single authoritative
 * registry. The PRODUCTION upstream registration
 * (`setOutstandingTerminalObservationProvider`, the `SdkController.ts:2453`
 * shape) and the PRODUCTION downstream providers
 * (`getUnconsumedOwnedTerminalResultCount` / `getUnconsumedOwnedTerminalJobIds`,
 * the `SdkController.ts:3939-3962` shape) both resolve against THAT instance
 * for the SAME `(sessionId, taskId)` owner triple.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (offline; NOT LIVE).
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import type { AgentMessage, AgentModel, AgentModelEvent, AgentModelRequest, AgentRuntimeEvent } from "@cline/shared"
// The terminal completion tool is constructed with the SAME `createTool`
// primitive and the SAME `lifecycle.completesRun === true` marker the
// production `createSubmitAndExitTool` uses
// (sdk/packages/core/src/extensions/tools/definitions.ts:1412-1444). The
// production factory itself is not imported here because reaching into the SDK
// source from apps/vscode pulls files outside this tsconfig `rootDir`
// (TS6059); the completion-tool CONTRACT the runtime consults
// (`tools.get(name)?.lifecycle?.completesRun === true`,
// agent-runtime.ts:13086) is identical.
import { createTool } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	BackgroundNotifyCoordinator,
	type NotifyDecisionRecord,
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
	setOutstandingTerminalObservationProvider,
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

const SESSION_ID = "SESSION-VTK08C4-HJ"
const TASK_ID = "TASK-VTK08C4-HJ"
const ARTIFACT_REL = "reports/vtk08c4-done.txt"
const SUBMIT_TOOL_CALL_ID = "tc-submit-vtk08c4"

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

const textOf = (message: AgentMessage | undefined): string =>
	(message?.content ?? []).map((part) => (part.type === "text" ? part.text : "")).join("\n")

function toolCall(id: string, name: string, input: () => unknown): AgentModelEvent[] {
	return [
		{ type: "tool-call-delta", toolCallId: id, toolName: name, inputText: JSON.stringify(input()) },
		{ type: "finish", reason: "tool-calls" },
	]
}

function textOnly(text: string): AgentModelEvent[] {
	return [
		{ type: "text-delta", text },
		{ type: "finish", reason: "stop" },
	]
}

interface DownstreamFixture {
	readonly coordinator: SdkSessionEventCoordinator
	readonly tracker: TurnStateTracker
	readonly translatorState: MessageTranslatorState
	readonly notify: BackgroundNotifyCoordinator
	readonly notifyDecisions: NotifyDecisionRecord[]
	readonly phaseWrites: { phase: string; writerId: string | undefined }[]
	readonly completionCommits: () => number
	/** The registered PRODUCTION upstream provider, read directly. */
	readonly upstreamProvider: (sessionId: string) => readonly string[]
	/** Await the drain-triggered deferred re-evaluation (production wiring). */
	readonly awaitDrainReevaluation: () => Promise<void>
	readonly dispose: () => void
}

/**
 * The REAL downstream host boundary.
 *
 * The `BackgroundNotifyCoordinator` is constructed with NO
 * `consumeTerminalAuthority` override: the PRODUCTION default (the compiled
 * Elm `background-notify-authority` kernel via `invokeElmForConsumeDecision`)
 * is therefore the selected consumption authority.
 */
function makeDownstream(): DownstreamFixture {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	let now = 0
	const notifyDecisions: NotifyDecisionRecord[] = []
	let coordinatorRef: SdkSessionEventCoordinator | undefined
	let drainReevaluation: Promise<void> | null = null
	const notify = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: ({ jobId }) => ({ kind: "not_found" as const, jobId }),
		now: () => ++now,
		recordNotifyDecision: (record) => {
			notifyDecisions.push(record)
		},
		// THE PRODUCTION DRAIN TRIGGER (SdkController.ts:2353-2362): draining the
		// owner's last terminal obligation re-enters the SAME public deferred
		// re-evaluation entry point.
		onOwnedTerminalSetDrained: () => {
			const target = coordinatorRef
			if (!target) return
			drainReevaluation = target.reevaluateDeferredCompletionBarrier().catch(() => undefined) as Promise<void>
		},
	})
	const phaseWrites: { phase: string; writerId: string | undefined }[] = []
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
			phaseWrites.push({ phase, writerId })
			const previous = tracker.currentPhase
			tracker.setWithWriter(phase as never, anchorTs, { writerId: (writerId ?? "unknown") as never })
			if (tracker.currentPhase !== previous && tracker.currentPhase === "completed") completionCommits += 1
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent,
		getElmCompletionAuthorityDecision: (sid?: string) => getElmAuthorityCompletionDecision(sid ?? SESSION_ID),
		flushElmAuthorityForSession: (sid: string) => flushElmAuthorityForSession(sid),
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: (sid: string | undefined) =>
			sid === SESSION_ID ? notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID) : 0,
		getUnconsumedOwnedTerminalJobIds: (sid: string | undefined, tid: string | undefined) =>
			sid === SESSION_ID ? notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, tid) : [],
		getPendingPromptCount: () => ({ available: true, count: 0 }),
		getActiveNotifyCount: (sid: string, tid: string | undefined) =>
			sid === SESSION_ID ? notify.activeNotifyCountForOwner(SESSION_ID, tid) : 0,
		hasActiveNotify: (jobId: string) => notify.hasActiveNotify(jobId),
		getLaunchedBackgroundJobIds: () => [...translatorState.getLaunchedBackgroundJobIds()],
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		liveTools: () => ["submit_and_exit", "command_status"],
		enqueueCompletionContinuation: async () => ({ kind: "delivered" as const }),
	} as unknown as SdkSessionEventCoordinatorOptions)
	coordinatorRef = coordinator

	// THE PRODUCTION UPSTREAM REGISTRATION (SdkController.ts:2453-2462 shape).
	const upstreamProvider: (sessionId: string) => readonly string[] = (sessionId) => {
		const active = { sessionId: SESSION_ID }
		if (!active || active.sessionId !== sessionId) return []
		return notify.unconsumedOwnedTerminalJobIdsForOwner(sessionId, TASK_ID)
	}
	setOutstandingTerminalObservationProvider(upstreamProvider)

	return {
		coordinator,
		tracker,
		translatorState,
		notify,
		notifyDecisions,
		phaseWrites,
		completionCommits: () => completionCommits,
		upstreamProvider,
		awaitDrainReevaluation: async () => {
			const pending = drainReevaluation
			if (pending) await pending
		},
		dispose: () => notify.dispose(),
	}
}

async function attachTWL() {
	const artifact = join(workspace, ARTIFACT_REL)
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId: SESSION_ID,
		objective: "VTK-08-C4 authentic handoff witness",
		mode: "act",
		completionCondition: `exists:${artifact}`,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("fixture requires an attached TWL binding")
	attached.add(SESSION_ID)
	return { binding, artifact }
}

function qualifyArtifact(workspaceRoot: string, artifact: string): void {
	mkdirSync(join(workspaceRoot, "reports"), { recursive: true })
	writeFileSync(artifact, "done\n")
}

/** Register a REAL owned terminal observation + its lifecycle receipt. */
function registerOwnedObservation(fx: DownstreamFixture, jobId: string): void {
	const recorded = fx.notify.recordNonNotifyTerminalObservation({ jobId, sessionId: SESSION_ID, taskId: TASK_ID })
	expect(recorded.kind).toBe("recorded")
	const receipt = recordTerminalReceiptFromLifecycle(fx.notify, {
		event: "command_job_terminal_committed",
		jobId,
		ownerSessionId: SESSION_ID,
		ownerTaskId: TASK_ID,
		jobState: "completed",
		exitCode: 0,
	})
	expect(receipt.kind).toBe("recorded")
}

interface CompletionAttempt {
	readonly model: ScriptedModel
	readonly runtimeEvents: AgentRuntimeEvent[]
	readonly status: string | null
	readonly reason: string | null
}

/**
 * Drive the REAL runtime to a completion attempt with the REAL terminal
 * completion tool and the REAL production completion gate.
 *
 * The runtime's own events are captured from `runtime.subscribe` — they are
 * NOT manufactured by this harness.
 */
async function driveCompletionAttempt(plan: (index: number) => AgentModelEvent[], maxIterations = 4): Promise<CompletionAttempt> {
	const { AgentRuntime } = await import("@cline/agents")
	const model = new ScriptedModel(plan)
	// THE TERMINAL COMPLETION TOOL: `lifecycle.completesRun === true` is the
	// contract the runtime consults (agent-runtime.ts:13086) — the same marker
	// the production `createSubmitAndExitTool` carries.
	const submitTool = createTool<{ summary?: string; verified?: boolean }, string>({
		name: "submit_and_exit",
		description: "Submit the final answer and exit the conversation.",
		inputSchema: {
			type: "object",
			properties: { summary: { type: "string" }, verified: { type: "boolean" } },
		},
		lifecycle: { completesRun: true },
		execute: async () => "submitted",
	})
	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({
		model,
		tools: [submitTool],
		sessionId: SESSION_ID,
		maxIterations,
		// THE PRODUCTION COMPLETION GATE — the seam `cline-session-factory.ts`
		// installs into the runtime's completion decision.
		completionPolicy: { completionGate: taskWorkLedgerCompletionGate },
	})
	const runtimeEvents: AgentRuntimeEvent[] = []
	// biome-ignore lint/suspicious/noExplicitAny: runtime.subscribe is the runtime's own event surface
	const off = (runtime as any).subscribe((event: AgentRuntimeEvent) => {
		runtimeEvents.push(event)
	})
	let result: { status?: string } | null = null
	try {
		// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry point
		result = await (runtime as any).run("VTK-08-C4 authentic completion attempt")
	} catch {
		result = null
	} finally {
		if (typeof off === "function") off()
	}
	// biome-ignore lint/suspicious/noExplicitAny: the runtime is structurally typed
	const snapshot = runtime.snapshot() as { lastError?: string; status?: string }
	const reason = typeof snapshot.lastError === "string" && snapshot.lastError.length > 0 ? snapshot.lastError : null
	return {
		model,
		runtimeEvents,
		status: typeof result?.status === "string" ? result.status : (snapshot.status ?? null),
		reason,
	}
}

interface DeliveredEvent {
	readonly type: string
	readonly contentType?: string
	readonly toolName?: string
	readonly reason?: string
}

/**
 * Route the ACTUAL runtime-emitted events through the PRODUCTION boundary:
 * the production `RuntimeEventAdapter` translation, then the production
 * coordinator. The events are passed through UNCHANGED.
 */
async function deliverThroughProductionBridge(
	fx: DownstreamFixture,
	events: readonly AgentRuntimeEvent[],
	sessionId = SESSION_ID,
): Promise<DeliveredEvent[]> {
	const core = (await import("@cline/core")) as unknown as {
		RuntimeEventAdapter: new () => { translate: (event: AgentRuntimeEvent) => DeliveredEvent[] }
	}
	const adapter = new core.RuntimeEventAdapter()
	const delivered: DeliveredEvent[] = []
	for (const event of events) {
		const agentEvents = adapter.translate(event)
		for (const agentEvent of agentEvents) {
			delivered.push(agentEvent)
			await fx.coordinator.handleSessionEvent({
				type: "agent_event",
				payload: { sessionId, event: agentEvent },
			} as never)
		}
	}
	return delivered
}

const submitAndExitInput = () => ({ summary: "Task completed.", verified: true })

function blockWithMandatoryChild(artifact: string) {
	return {
		itemId: "mandatory-child",
		title: "a genuinely mandatory obligation",
		verificationCondition: `exists:${artifact}`,
	}
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "vtk08c4-hj-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	setOutstandingTerminalObservationProvider(undefined)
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
	setOutstandingTerminalObservationProvider(undefined)
	resetElmAuthorityForTests()
	if (root.length > 0) rmSync(root, { recursive: true, force: true })
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	for (const key of ["CLINEMM_TASK_WORK_LEDGER", "CLINEMM_TWL_SEMANTIC_ATTESTATION", "CLINEMM_EXPERIMENTAL_SANDBOX"] as const) {
		const value = envSnapshot[key]
		if (value === undefined) delete process.env[key]
		else process.env[key] = value
	}
})

describe("ACT-CLINEMM-VTK-08-C4 W1 — authentic handoff and production authority", () => {
	it("HJ01 — blocked: the REAL runtime gate HOLDS, the runtime continues, and no successful terminal authorization commits", async () => {
		const { binding, artifact } = await attachTWL()
		const breakdown = await binding.coordinator.proposeBreakdown("root", [blockWithMandatoryChild(artifact)])
		expect(breakdown.kind).toBe("committed")
		expect(binding.projection().mandatoryOutstanding).toContain("mandatory-child")

		const fx = makeDownstream()
		const attempt = await driveCompletionAttempt(
			(index) =>
				index === 0 ? toolCall(SUBMIT_TOOL_CALL_ID, "submit_and_exit", submitAndExitInput) : textOnly("the work is done"),
			4,
		)

		// THE ACTUAL GATE DECISION, CONSUMED BY THE RUNTIME.
		expect(attempt.status).not.toBe("completed")
		// THE RUNTIME'S OWN CONTINUATION: the hold was delivered to the model.
		const continuation = textOf(attempt.model.requests[1]?.messages.at(-1))
		expect(continuation).toContain("TASK WORK LEDGER")

		// THE RUNTIME'S OWN EMITTED EVENTS, routed through the production bridge.
		const delivered = await deliverThroughProductionBridge(fx, attempt.runtimeEvents)
		expect(delivered.length).toBeGreaterThan(0)
		// The runtime's OWN terminal event for the held completion is the
		// non-success terminal disposition (`run-failed` -> `error`), NOT a
		// successful `done:completed`.
		expect(delivered.some((e) => e.type === "error")).toBe(true)
		expect(delivered.some((e) => e.type === "done" && e.reason === "completed")).toBe(false)

		// NO successful terminal authorization/commit for this correlated session.
		expect(fx.completionCommits()).toBe(0)
		expect(fx.tracker.currentPhase).not.toBe("completed")
		fx.dispose()
	})

	it("HJ02 — eligible: the REAL runtime emits the terminal events, the production bridge transmits them, and the coordinator commits at the production writer", async () => {
		const { binding, artifact } = await attachTWL()
		const breakdown = await binding.coordinator.proposeBreakdown("root", [blockWithMandatoryChild(artifact)])
		expect(breakdown.kind).toBe("committed")

		// REAL qualification of the mandatory child and the root.
		qualifyArtifact(workspace, artifact)
		expect((await binding.coordinator.verifyItem("mandatory-child")).kind).toBe("committed")
		expect((await binding.coordinator.verifyItem("root")).kind).toBe("committed")
		expect(binding.projection().mandatoryOutstanding).toEqual([])

		const fx = makeDownstream()
		const attempt = await driveCompletionAttempt(
			(index) =>
				index === 0 ? toolCall(SUBMIT_TOOL_CALL_ID, "submit_and_exit", submitAndExitInput) : textOnly("the work is done"),
			3,
		)

		// THE GATE RELEASED and the runtime reached its own terminal disposition.
		expect(attempt.status).toBe("completed")

		const delivered = await deliverThroughProductionBridge(fx, attempt.runtimeEvents)
		// The completion tool events are the RUNTIME's, not the fixture's.
		expect(delivered.some((e) => e.type === "content_start" && e.toolName === "submit_and_exit")).toBe(true)
		expect(delivered.some((e) => e.type === "content_end" && e.toolName === "submit_and_exit")).toBe(true)
		expect(delivered.some((e) => e.type === "done" && e.reason === "completed")).toBe(true)

		// THE COORDINATOR COMMITTED at the intended production writer.
		expect(fx.completionCommits()).toBe(1)
		expect(fx.tracker.currentPhase).toBe("completed")
		expect(fx.phaseWrites.map((w) => `${w.phase}:${w.writerId}`)).toContain("completed:session-event-turn-complete-completed")
		fx.dispose()
	})

	it("HJ03 — causal negative: the SAME authentic events with a MISMATCHED session identity cannot commit as this session's completion", async () => {
		const { binding, artifact } = await attachTWL()
		const breakdown = await binding.coordinator.proposeBreakdown("root", [blockWithMandatoryChild(artifact)])
		expect(breakdown.kind).toBe("committed")
		qualifyArtifact(workspace, artifact)
		expect((await binding.coordinator.verifyItem("mandatory-child")).kind).toBe("committed")
		expect((await binding.coordinator.verifyItem("root")).kind).toBe("committed")

		const fx = makeDownstream()
		const attempt = await driveCompletionAttempt(
			(index) =>
				index === 0 ? toolCall(SUBMIT_TOOL_CALL_ID, "submit_and_exit", submitAndExitInput) : textOnly("the work is done"),
			3,
		)
		expect(attempt.status).toBe("completed")

		// THE CORRELATION IS CHALLENGED AT THE REAL INGRESS: the runtime's own
		// events are delivered under a DIFFERENT session identity.
		const delivered = await deliverThroughProductionBridge(fx, attempt.runtimeEvents, `${SESSION_ID}-MISMATCH`)
		expect(delivered.some((e) => e.type === "done" && e.reason === "completed")).toBe(true)

		// The wrong-target delivery cannot authorize THIS session's completion.
		expect(fx.completionCommits()).toBe(0)
		expect(fx.tracker.currentPhase).not.toBe("completed")
		fx.dispose()
	})

	it("OP04 — the PRODUCTION-SELECTED consumption authority decides, over the SHARED observation registry", async () => {
		const fx = makeDownstream()
		const recorded = fx.notify.recordNonNotifyTerminalObservation({
			jobId: "job-vtk08c4-op04",
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(recorded.kind).toBe("recorded")
		const receipt = recordTerminalReceiptFromLifecycle(fx.notify, {
			event: "command_job_terminal_committed",
			jobId: "job-vtk08c4-op04",
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: "completed",
			exitCode: 0,
		})
		expect(receipt.kind).toBe("recorded")

		// A RESULT RECEIPT ALONE DOES NOT SETTLE THE REQUIRED OBSERVATION: the
		// receipt was recorded (above) and the obligation is still outstanding.
		expect(fx.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual(["job-vtk08c4-op04"])
		expect(fx.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(1)

		// The upstream PROVIDER (the production registration) sees the same fact.
		expect(fx.upstreamProvider(SESSION_ID)).toEqual(["job-vtk08c4-op04"])

		// A MATCHED WRONG-IDENTITY settlement clears nothing.
		fx.notify.consumeNonNotifyTerminalObservation({
			jobId: "job-vtk08c4-op04",
			sessionId: `${SESSION_ID}-OTHER`,
			taskId: TASK_ID,
		})
		expect(fx.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual(["job-vtk08c4-op04"])

		// THE MATCHED ELIGIBLE SETTLEMENT clears exactly the outstanding identity.
		fx.notify.consumeNonNotifyTerminalObservation({
			jobId: "job-vtk08c4-op04",
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(fx.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([])
		expect(fx.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)
		fx.dispose()
	})

	it("OP04b — the PRODUCTION-SELECTED (Elm) authority's REAL decision is recorded through the incumbent audit sink", async () => {
		const fx = makeDownstream()
		// A real notify marker + a real terminal event: the coordinator delegates
		// the decision to the DEFAULT authority (compiled Elm kernel).
		const registered = fx.notify.registerMarker({ jobId: "job-vtk08c4-elm", sessionId: SESSION_ID, taskId: TASK_ID })
		expect(registered.kind).toBe("registered")
		const decision = await fx.notify.consumeTerminal({
			jobId: "job-vtk08c4-elm",
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		// THE AUTHORITY DECIDED (nothing was replaced to obtain this outcome).
		expect(decision.kind).toBe("drained")
		// THE REAL DECISION RECORD is in the incumbent audit sink.
		const record = fx.notifyDecisions.find((r) => r.jobId === "job-vtk08c4-elm")
		expect(record).toBeDefined()
		expect(record?.decision).toBe(decision.kind)
		expect(record?.sessionId).toBe(SESSION_ID)
		expect(record?.taskId).toBe(TASK_ID)

		// A terminal event for a job with NO marker is the authority's own
		// `no_marker` decision — no settlement is manufactured.
		const unmatched = await fx.notify.consumeTerminal({
			jobId: "job-vtk08c4-absent",
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		expect(unmatched.kind).toBe("no_marker")
		fx.dispose()
	})

	it("OP01 — work-first: upstream holds on mandatory work; after qualification the SAME upstream provider still holds on the outstanding observation; settlement then admits authentic completion", async () => {
		const { binding, artifact } = await attachTWL()
		const breakdown = await binding.coordinator.proposeBreakdown("root", [blockWithMandatoryChild(artifact)])
		expect(breakdown.kind).toBe("committed")

		const fx = makeDownstream()
		registerOwnedObservation(fx, "job-vtk08c4-op01")
		expect(fx.upstreamProvider(SESSION_ID)).toEqual(["job-vtk08c4-op01"])

		// MANDATORY WORK OUTSTANDING -> the real runtime gate HOLDS.
		const held = await driveCompletionAttempt(
			(index) =>
				index === 0 ? toolCall(SUBMIT_TOOL_CALL_ID, "submit_and_exit", submitAndExitInput) : textOnly("the work is done"),
			4,
		)
		expect(held.status).not.toBe("completed")

		// QUALIFY THE WORK (the mandatory child and the root).
		qualifyArtifact(workspace, artifact)
		expect((await binding.coordinator.verifyItem("mandatory-child")).kind).toBe("committed")
		expect((await binding.coordinator.verifyItem("root")).kind).toBe("committed")
		expect(binding.projection().mandatoryOutstanding).toEqual([])

		// THE UPSTREAM PROVIDER (the SAME registered authority) still holds on
		// the outstanding observation.
		const upstreamHold = await taskWorkLedgerCompletionGate(SESSION_ID)
		expect(typeof upstreamHold).toBe("string")
		expect(String(upstreamHold)).toContain("TASK WORK LEDGER")
		expect(String(upstreamHold)).toContain("job-vtk08c4-op01")

		// REAL settlement through the production-selected authority.
		fx.notify.consumeNonNotifyTerminalObservation({ jobId: "job-vtk08c4-op01", sessionId: SESSION_ID, taskId: TASK_ID })
		await fx.awaitDrainReevaluation()
		expect(fx.upstreamProvider(SESSION_ID)).toEqual([])

		// ELIGIBLE AUTHENTIC COMPLETION.
		const eligible = await driveCompletionAttempt(
			(index) =>
				index === 0 ? toolCall(SUBMIT_TOOL_CALL_ID, "submit_and_exit", submitAndExitInput) : textOnly("the work is done"),
			3,
		)
		expect(eligible.status).toBe("completed")
		const delivered = await deliverThroughProductionBridge(fx, eligible.runtimeEvents)
		expect(delivered.some((e) => e.type === "done" && e.reason === "completed")).toBe(true)
		expect(fx.completionCommits()).toBe(1)
		expect(fx.tracker.currentPhase).toBe("completed")
		fx.dispose()
	})

	it("OP02 — observation-first: settling the observation while mandatory work is outstanding still refuses; after qualification the authentic completion commits", async () => {
		const { binding, artifact } = await attachTWL()
		const breakdown = await binding.coordinator.proposeBreakdown("root", [blockWithMandatoryChild(artifact)])
		expect(breakdown.kind).toBe("committed")

		const fx = makeDownstream()
		registerOwnedObservation(fx, "job-vtk08c4-op02")

		// SETTLE THE OBSERVATION FIRST, while the mandatory child is outstanding.
		fx.notify.consumeNonNotifyTerminalObservation({ jobId: "job-vtk08c4-op02", sessionId: SESSION_ID, taskId: TASK_ID })
		await fx.awaitDrainReevaluation()
		expect(fx.upstreamProvider(SESSION_ID)).toEqual([])

		// UPSTREAM STILL REFUSES through the real runtime.
		const held = await driveCompletionAttempt(
			(index) =>
				index === 0 ? toolCall(SUBMIT_TOOL_CALL_ID, "submit_and_exit", submitAndExitInput) : textOnly("the work is done"),
			4,
		)
		expect(held.status).not.toBe("completed")
		expect(textOf(held.model.requests[1]?.messages.at(-1))).toContain("TASK WORK LEDGER")

		// QUALIFY -> eligible authentic completion reaches the commit.
		qualifyArtifact(workspace, artifact)
		expect((await binding.coordinator.verifyItem("mandatory-child")).kind).toBe("committed")
		expect((await binding.coordinator.verifyItem("root")).kind).toBe("committed")

		const eligible = await driveCompletionAttempt(
			(index) =>
				index === 0 ? toolCall(SUBMIT_TOOL_CALL_ID, "submit_and_exit", submitAndExitInput) : textOnly("the work is done"),
			3,
		)
		expect(eligible.status).toBe("completed")
		await deliverThroughProductionBridge(fx, eligible.runtimeEvents)
		expect(fx.completionCommits()).toBe(1)
		expect(fx.tracker.currentPhase).toBe("completed")
		fx.dispose()
	})

	it("OP03 — genuine DOWNSTREAM deferral: upstream is released, the coordinator HOLDS on the real owned observation, and only settlement + the production drain trigger commits", async () => {
		const { binding, artifact } = await attachTWL()
		qualifyArtifact(workspace, artifact)
		expect((await binding.coordinator.verifyItem("root")).kind).toBe("committed")
		expect(binding.projection().mandatoryOutstanding).toEqual([])

		const fx = makeDownstream()

		// THE REAL RUNTIME: upstream RELEASES (no observation is outstanding at
		// the gate consult), so the runtime reaches its own completion.
		expect(fx.upstreamProvider(SESSION_ID)).toEqual([])
		const attempt = await driveCompletionAttempt(
			(index) =>
				index === 0 ? toolCall(SUBMIT_TOOL_CALL_ID, "submit_and_exit", submitAndExitInput) : textOnly("the work is done"),
			3,
		)
		expect(attempt.status).toBe("completed")

		// THE OBSERVATION BECOMES OUTSTANDING AFTER the real upstream release and
		// BEFORE the downstream commit (the production transition seam: an owned
		// background job's terminal fact arrives in the gap).
		registerOwnedObservation(fx, "job-vtk08c4-op03")
		expect(fx.upstreamProvider(SESSION_ID)).toEqual(["job-vtk08c4-op03"])

		// THE DOWNSTREAM GUARD HOLDS the completion on the observation: the
		// completion is DEFERRED, not committed.
		const delivered = await deliverThroughProductionBridge(fx, attempt.runtimeEvents)
		expect(delivered.some((e) => e.type === "done" && e.reason === "completed")).toBe(true)
		expect(fx.completionCommits()).toBe(0)
		expect(fx.tracker.currentPhase).not.toBe("completed")

		// REAL settlement + the PRODUCTION drain trigger re-enter the deferred
		// re-evaluation, which commits at the production writer.
		fx.notify.consumeNonNotifyTerminalObservation({ jobId: "job-vtk08c4-op03", sessionId: SESSION_ID, taskId: TASK_ID })
		await fx.awaitDrainReevaluation()
		expect(fx.completionCommits()).toBe(1)
		expect(fx.tracker.currentPhase).toBe("completed")
		expect(fx.phaseWrites.map((w) => `${w.phase}:${w.writerId}`)).toContain("completed:session-event-turn-complete-completed")
		fx.dispose()
	})
	it("F01 — terminal-ledger freeze: a legitimate new mandatory registration on a TERMINAL ledger is REFUSED by the real transition authority, with a nonterminal positive control", async () => {
		// POSITIVE CONTROL: a NONTERMINAL ledger (its own session + sessions dir)
		// accepts the corresponding operation.
		const controlSessions = join(root, "sessions-f01-control")
		mkdirSync(controlSessions, { recursive: true })
		const controlArtifact = join(workspace, ARTIFACT_REL)
		const controlBinding = await attachTaskWorkLedgerForStartedSession({
			sessionId: "SESSION-VTK08C4-F01-CONTROL",
			objective: "VTK-08-C4 F01 nonterminal positive control",
			mode: "act",
			completionCondition: `exists:${controlArtifact}`,
			sessionsDir: controlSessions,
			workspaceRoots: [workspace],
		})
		if (!controlBinding) throw new Error("positive control requires an attached TWL binding")
		attached.add("SESSION-VTK08C4-F01-CONTROL")
		expect(controlBinding.coordinator.model().status.kind).toBe("initialized")
		const controlBreakdown = await controlBinding.coordinator.proposeBreakdown("root", [
			blockWithMandatoryChild(controlArtifact),
		])
		expect(controlBreakdown.kind).toBe("committed")
		expect(controlBinding.projection().mandatoryOutstanding).toContain("mandatory-child")

		// THE TERMINAL LEDGER.
		const { binding, artifact } = await attachTWL()
		expect((await binding.coordinator.proposeBreakdown("root", [blockWithMandatoryChild(artifact)])).kind).toBe("committed")
		qualifyArtifact(workspace, artifact)
		expect((await binding.coordinator.verifyItem("mandatory-child")).kind).toBe("committed")
		expect((await binding.coordinator.verifyItem("root")).kind).toBe("committed")
		// REACH THE TERMINAL DISPOSITION through the PRODUCTION completion gate
		// (the gate evaluates completion and the kernel records the terminal
		// disposition).
		expect(await taskWorkLedgerCompletionGate(SESSION_ID)).toBeUndefined()

		const before = binding.coordinator.model()
		expect(before.status.kind).not.toBe("initialized")
		const revisionBefore = before.revision
		const mandatoryBefore = binding.projection().mandatoryOutstanding

		// THE LEGITIMATE MUTATION ATTEMPT through the real transition API.
		const refused = await binding.coordinator.proposeBreakdown("root", [
			{
				itemId: "late-child",
				title: "a new mandatory obligation proposed after the terminal disposition",
				verificationCondition: `exists:${artifact}`,
			},
		])
		expect(refused.kind).toBe("refused")
		expect(refused.kind === "refused" ? refused.violation : "").toContain("terminal_ledger_frozen")

		// THE LEDGER IS UNCHANGED: same revision, same mandatory set, no new item.
		const after = binding.coordinator.model()
		expect(after.revision).toBe(revisionBefore)
		expect(binding.projection().mandatoryOutstanding).toEqual(mandatoryBefore)
		expect(after.items.some((item) => item.itemId === "late-child")).toBe(false)
	})

	it("F02 — freeze is a LEDGER-RECORD freeze: qualification mutation/invalidation is refused, while the external artifact may change without touching the frozen record", async () => {
		const { binding, artifact } = await attachTWL()
		expect((await binding.coordinator.proposeBreakdown("root", [blockWithMandatoryChild(artifact)])).kind).toBe("committed")
		qualifyArtifact(workspace, artifact)
		expect((await binding.coordinator.verifyItem("mandatory-child")).kind).toBe("committed")
		expect((await binding.coordinator.verifyItem("root")).kind).toBe("committed")
		// REACH THE TERMINAL DISPOSITION through the PRODUCTION completion gate.
		expect(await taskWorkLedgerCompletionGate(SESSION_ID)).toBeUndefined()

		const frozen = binding.coordinator.model()
		expect(frozen.status.kind).not.toBe("initialized")
		const revisionFrozen = frozen.revision

		// A supported QUALIFICATION MUTATION on the terminal ledger.
		const invalidation = await binding.coordinator.invalidateItemQualificationEvidence(
			"mandatory-child",
			"vtk08c4-f02-attempt",
		)
		expect(invalidation.kind).toBe("refused")
		expect(invalidation.kind === "refused" ? invalidation.violation : "").toContain("terminal_ledger_frozen")

		// A supported VERIFICATION attempt on the terminal ledger.
		const reverify = await binding.coordinator.verifyItem("mandatory-child")
		expect(reverify.kind).toBe("refused")
		expect(reverify.kind === "refused" ? reverify.violation : "").toContain("terminal_ledger_frozen")

		expect(binding.coordinator.model().revision).toBe(revisionFrozen)

		// THE EXTERNAL ARTIFACT IS NOT THE RECORD: removing it does not mutate
		// the frozen ledger (and does not re-open it).
		rmSync(artifact, { force: true })
		expect(binding.coordinator.model().revision).toBe(revisionFrozen)
		expect(binding.projection().mandatoryOutstanding).toEqual([])
		expect((await binding.coordinator.verifyItem("root")).kind).toBe("refused")
	})

	it("F03 — the frozen ledger and the subsequent authentic completion commit are bound to the SAME session/task/attempt identity", async () => {
		const { binding, artifact } = await attachTWL()
		expect((await binding.coordinator.proposeBreakdown("root", [blockWithMandatoryChild(artifact)])).kind).toBe("committed")
		qualifyArtifact(workspace, artifact)
		expect((await binding.coordinator.verifyItem("mandatory-child")).kind).toBe("committed")
		expect((await binding.coordinator.verifyItem("root")).kind).toBe("committed")

		const ledgerIdentity = {
			sessionId: binding.coordinator.model().sessionId,
			taskId: binding.coordinator.model().taskId,
		}
		expect(ledgerIdentity.sessionId).toBe(SESSION_ID)

		const fx = makeDownstream()
		const attempt = await driveCompletionAttempt(
			(index) =>
				index === 0 ? toolCall(SUBMIT_TOOL_CALL_ID, "submit_and_exit", submitAndExitInput) : textOnly("the work is done"),
			3,
		)
		expect(attempt.status).toBe("completed")
		await deliverThroughProductionBridge(fx, attempt.runtimeEvents)

		// THE SAME IDENTITY: the coordinator's active session, the frozen
		// ledger's session, and the committing session are the same triple.
		expect(fx.tracker.currentPhase).toBe("completed")
		expect(fx.completionCommits()).toBe(1)
		expect(ledgerIdentity.sessionId).toBe(SESSION_ID)
		expect(fx.phaseWrites.map((w) => `${w.phase}:${w.writerId}`)).toContain("completed:session-event-turn-complete-completed")
		fx.dispose()
	})
})
