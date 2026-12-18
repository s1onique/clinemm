/**
 * ACT-CLINEMM-VTK-08-C6 — ADVERSARIAL CORRESPONDENCE (W1).
 *
 * Real-seam discriminators for the load-bearing gaps C5 left open:
 *
 *   B01  release -> freeze ordering: the gate release happens ONLY after the
 *        committed `authorize_parent_completion` outcome, whose SAME kernel
 *        transition sets `status = Terminal`; every later mutation is refused
 *        with `terminal_ledger_frozen` and the frozen domain/revision is
 *        conserved.
 *   B02  production-accepted identity correlation: the owner triple the real
 *        registry and the real coordinator accept; a foreign owner neither
 *        holds nor settles the local obligation.
 *   B03  commit authorization bound to the PERMITTED writer: the deferred
 *        guards write ZERO completed phases; after genuine settlement the
 *        SINGLE production writer commits exactly once with its writer id,
 *        and a repeated evaluation does not commit twice.
 *   CP04 / CP08 / CP09 residuals: real qualification binding (missing
 *        external artifact -> not qualified; accepted current control),
 *        multiple owned observations with partial/duplicate settlement and an
 *        unrelated foreign owner.
 *
 * The fixture is derived from the accepted C4 witness: REAL TWL attachment
 * (real sidecar under a temp sessions dir), REAL AgentRuntime with the real
 * `submit_and_exit` completion tool, the REAL production completion gate
 * (`taskWorkLedgerCompletionGate`), the runtime's OWN emitted events, the
 * PRODUCTION `RuntimeEventAdapter.translate`, the PRODUCTION
 * `SdkSessionEventCoordinator`, ONE shared `BackgroundNotifyCoordinator`
 * registry via the production closure shapes, and the PRODUCTION-selected
 * compiled Elm consumption authority (no `consumeTerminalAuthority` override).
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (offline; NOT LIVE).
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import type { AgentMessage, AgentModel, AgentModelEvent, AgentModelRequest, AgentRuntimeEvent } from "@cline/shared"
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
	isElmAuthorityAvailable,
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

const SESSION_ID = "SESSION-VTK08C6-W1"
const TASK_ID = "TASK-VTK08C6-W1"
const FOREIGN_SESSION = "SESSION-VTK08C6-FOREIGN"
const FOREIGN_TASK = "TASK-VTK08C6-FOREIGN"
const ARTIFACT_REL = "reports/vtk08c6-done.txt"
const SUBMIT_TOOL_CALL_ID = "tc-submit-vtk08c6"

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

interface DownstreamControls {
	ownerRunning: boolean
	promptRead: { available: boolean; count: number }
	jobStates: Record<string, string>
	jobOwners: Record<string, string | undefined>
	/**
	 * ACT-CLINEMM-VTK-08-C7 W3 (CP11e): the host transport's wake ack outcome.
	 * Omitted = "delivered" (the incumbent behaviour, so every existing case is
	 * unchanged). "pending" makes `enqueueTerminalWake` never resolve — the real
	 * dispatch-requested / ack-pending window.
	 */
	wakeAck?: "delivered" | "rejected" | "pending"
}

function defaultControls(): DownstreamControls {
	return { ownerRunning: false, promptRead: { available: true, count: 0 }, jobStates: {}, jobOwners: {} }
}

interface PublishedCompletionRow {
	readonly ts?: number
	readonly text?: string
	readonly isAuthoritativelyCompletedResult?: boolean
}

interface DownstreamFixture {
	readonly coordinator: SdkSessionEventCoordinator
	/** Every row the coordinator PUBLISHED through the incumbent update-channel spy. */
	readonly publishedRows: readonly PublishedCompletionRow[]
	/** The candidate row the LIVE deferred barrier marker owns (existing test-visible state). */
	readonly deferredMarkerRow: () => PublishedCompletionRow | undefined
	readonly tracker: TurnStateTracker
	readonly notify: BackgroundNotifyCoordinator
	readonly notifyDecisions: NotifyDecisionRecord[]
	readonly phaseWrites: { phase: string; writerId: string | undefined }[]
	readonly completedPhaseWrites: () => number
	readonly completionCommits: () => number
	readonly upstreamProvider: (sessionId: string) => readonly string[]
	readonly awaitDrainReevaluation: () => Promise<void>
	readonly controls: DownstreamControls
	readonly minter: MessageIdMinter
	readonly translatorState: MessageTranslatorState
	readonly dispose: () => void
}

/** REAL downstream boundary: production Elm consumption authority, shared registry. */
function makeDownstream(controls: DownstreamControls = defaultControls()): DownstreamFixture {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	let now = 0
	const notifyDecisions: NotifyDecisionRecord[] = []
	let coordinatorRef: SdkSessionEventCoordinator | undefined
	let drainReevaluation: Promise<void> | null = null
	const notify = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		// ACT-CLINEMM-VTK-08-C7 W3 (CP11e): the wake transport ack. Default is the
		// incumbent immediate "delivered"; controls.wakeAck can make it never
		// resolve (the real dispatch-requested / ack-pending window) or reject.
		enqueueTerminalWake: () => {
			const ack = controls.wakeAck ?? "delivered"
			if (ack === "pending") {
				return new Promise<{ kind: "delivered" | "rejected" | "session_gone" }>(() => {})
			}
			return Promise.resolve({ kind: ack })
		},
		discardQueuedWake: ({ jobId }) => ({ kind: "not_found" as const, jobId }),
		now: () => ++now,
		recordNotifyDecision: (record) => {
			notifyDecisions.push(record)
		},
		onOwnedTerminalSetDrained: () => {
			const target = coordinatorRef
			if (!target) return
			drainReevaluation = target.reevaluateDeferredCompletionBarrier().catch(() => undefined) as Promise<void>
		},
	})
	const phaseWrites: { phase: string; writerId: string | undefined }[] = []
	const publishedRows: PublishedCompletionRow[] = []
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
		messages: {
			appendAndEmit: vi.fn(),
			// ACT-CLINEMM-VTK-08-C7 W2.2: OBSERVATION-ONLY spy over the incumbent
			// update-a-message publication channel (`emitHookMessage`). It records
			// the row the production seam ACTUALLY published and delegates nothing
			// to a substitute: the coordinator's own publication is the authority.
			emitHookMessage: vi.fn((row: PublishedCompletionRow) => {
				publishedRows.push(row)
			}),
		},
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
		hasRunningBackgroundJobForOwner: () => controls.ownerRunning,
		getUnconsumedOwnedTerminalResultCount: (sid: string | undefined) =>
			sid === SESSION_ID ? notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID) : 0,
		getUnconsumedOwnedTerminalJobIds: (sid: string | undefined, tid: string | undefined) =>
			sid === SESSION_ID ? notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, tid) : [],
		getPendingPromptCount: () => controls.promptRead,
		getBackgroundCommandJobStates: () => controls.jobStates,
		getBackgroundCommandJobOwners: () => controls.jobOwners,
		getActiveNotifyCount: (sid: string, tid: string | undefined) =>
			sid === SESSION_ID ? notify.activeNotifyCountForOwner(SESSION_ID, tid) : 0,
		hasActiveNotify: (jobId: string) => notify.hasActiveNotify(jobId),
		getLaunchedBackgroundJobIds: () => [...translatorState.getLaunchedBackgroundJobIds()],
		wasWakeDelivered: (jobId: string) => notify.wasWakeDelivered(jobId),
		wasWakeDispatchRequested: (jobId: string) => notify.wasWakeDispatchRequested(jobId),
		wasWakeDispatchFailed: (jobId: string) => notify.wasWakeDispatchFailed(jobId),
		liveTools: () => ["submit_and_exit", "command_status"],
		enqueueCompletionContinuation: async () => ({ kind: "delivered" as const }),
	} as unknown as SdkSessionEventCoordinatorOptions)
	coordinatorRef = coordinator

	// PRODUCTION upstream registration (SdkController.ts:2453-2462 shape).
	const upstreamProvider: (sessionId: string) => readonly string[] = (sessionId) => {
		const active = { sessionId: SESSION_ID }
		if (!active || active.sessionId !== sessionId) return []
		return notify.unconsumedOwnedTerminalJobIdsForOwner(sessionId, TASK_ID)
	}
	setOutstandingTerminalObservationProvider(upstreamProvider)

	return {
		coordinator,
		publishedRows,
		deferredMarkerRow: () =>
			(
				coordinator as unknown as {
					deferredCompletionBarrier?: { completionAuthorityRow?: PublishedCompletionRow }
				}
			).deferredCompletionBarrier?.completionAuthorityRow,
		tracker,
		notify,
		notifyDecisions,
		phaseWrites,
		completedPhaseWrites: () => phaseWrites.filter((w) => w.phase === "completed").length,
		completionCommits: () => completionCommits,
		upstreamProvider,
		awaitDrainReevaluation: async () => {
			const pending = drainReevaluation
			if (pending) await pending
		},
		controls,
		minter,
		translatorState,
		dispose: () => notify.dispose(),
	}
}

async function attachTWL(sessionId = SESSION_ID, dir = sessionsDir) {
	const artifact = join(workspace, ARTIFACT_REL)
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "VTK-08-C6 adversarial correspondence witness",
		mode: "act",
		completionCondition: `exists:${artifact}`,
		sessionsDir: dir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("fixture requires an attached TWL binding")
	attached.add(sessionId)
	return { binding, artifact }
}

function qualifyArtifact(workspaceRoot: string, artifact: string): void {
	mkdirSync(join(workspaceRoot, "reports"), { recursive: true })
	writeFileSync(artifact, "done\n")
}

/** Register a REAL owned terminal observation + its lifecycle receipt. */
function registerOwnedObservation(
	fx: DownstreamFixture,
	jobId: string,
	owner: { sessionId: string; taskId: string | undefined } = { sessionId: SESSION_ID, taskId: TASK_ID },
): void {
	const recorded = fx.notify.recordNonNotifyTerminalObservation({ jobId, sessionId: owner.sessionId, taskId: owner.taskId })
	expect(recorded.kind).toBe("recorded")
	const receipt = recordTerminalReceiptFromLifecycle(fx.notify, {
		event: "command_job_terminal_committed",
		jobId,
		ownerSessionId: owner.sessionId,
		ownerTaskId: owner.taskId,
		jobState: "completed",
		exitCode: 0,
	})
	expect(receipt.kind).toBe("recorded")
}

interface CompletionAttempt {
	readonly model: ScriptedModel
	readonly runtimeEvents: AgentRuntimeEvent[]
	readonly status: string | null
}

/** Drive the REAL runtime to a completion attempt through the REAL gate. */
async function driveCompletionAttempt(plan: (index: number) => AgentModelEvent[], maxIterations = 4): Promise<CompletionAttempt> {
	const { AgentRuntime } = await import("@cline/agents")
	const model = new ScriptedModel(plan)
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
		result = await (runtime as any).run("VTK-08-C6 completion attempt")
	} catch {
		result = null
	} finally {
		if (typeof off === "function") off()
	}
	// biome-ignore lint/suspicious/noExplicitAny: the runtime is structurally typed
	const snapshot = runtime.snapshot() as { status?: string }
	return { model, runtimeEvents, status: typeof result?.status === "string" ? result.status : (snapshot.status ?? null) }
}

interface DeliveredEvent {
	readonly type: string
	readonly reason?: string
}

/** Route the ACTUAL runtime-emitted events through the PRODUCTION boundary. */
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

function blockWithMandatoryChild(artifact: string, itemId = "mandatory-child") {
	return {
		itemId,
		title: "a genuinely mandatory obligation",
		verificationCondition: `exists:${artifact}`,
	}
}

const plan = (index: number): AgentModelEvent[] =>
	index === 0 ? toolCall(SUBMIT_TOOL_CALL_ID, "submit_and_exit", submitAndExitInput) : textOnly("the work is done")

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "vtk08c6-w1-"))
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

describe("ACT-CLINEMM-VTK-08-C6 W1 — adversarial correspondence (B01-B03, CP04/CP08/CP09, CP10/CP11)", () => {
	it("B01 — release freezes in the authorizing transition: post-release registration, qualification, invalidation and re-evaluation are REFUSED and the frozen domain/revision is conserved", async () => {
		const { binding, artifact } = await attachTWL()
		expect((await binding.coordinator.proposeBreakdown("root", [blockWithMandatoryChild(artifact)])).kind).toBe("committed")
		const notYet = binding.coordinator.model()
		expect(notYet.status.kind).toBe("initialized")

		qualifyArtifact(workspace, artifact)
		expect((await binding.coordinator.verifyItem("mandatory-child")).kind).toBe("committed")
		expect((await binding.coordinator.verifyItem("root")).kind).toBe("committed")
		expect(binding.projection().mandatoryOutstanding).toEqual([])

		// THE RELEASE. The gate authorizes ONLY after the kernel committed the
		// `authorize_parent_completion` effect, whose SAME transition froze the
		// ledger.
		expect(await taskWorkLedgerCompletionGate(SESSION_ID)).toBeUndefined()

		const released = binding.coordinator.model()
		expect(released.status.kind).not.toBe("initialized")
		const revisionAtRelease = released.revision
		const frozenDomain = binding.projection().mandatoryOutstanding
		const frozenItems = released.items.map((item) => item.itemId)
		const frozenVerified = binding.projection().verifiedCount

		// (1) REGISTRATION attempt on the released (frozen) ledger.
		const lateRegistration = await binding.coordinator.proposeBreakdown("root", [
			{ itemId: "late-child", title: "post-release obligation", verificationCondition: `exists:${artifact}` },
		])
		expect(lateRegistration.kind).toBe("refused")
		expect(lateRegistration.kind === "refused" ? lateRegistration.violation : "").toContain("terminal_ledger_frozen")

		// (2) QUALIFICATION attempt on the released ledger.
		const lateVerify = await binding.coordinator.verifyItem("mandatory-child")
		expect(lateVerify.kind).toBe("refused")
		expect(lateVerify.kind === "refused" ? lateVerify.violation : "").toContain("terminal_ledger_frozen")

		// (3) INVALIDATION attempt on the released ledger.
		const lateInvalidation = await binding.coordinator.invalidateItemQualificationEvidence(
			"mandatory-child",
			"vtk08c6-b01-attempt",
		)
		expect(lateInvalidation.kind).toBe("refused")
		expect(lateInvalidation.kind === "refused" ? lateInvalidation.violation : "").toContain("terminal_ledger_frozen")

		// (4) TERMINAL RE-EVALUATION through the real transition API.
		const reEvaluation = await binding.coordinator.evaluateCompletion()
		expect(reEvaluation.kind).toBe("refused")
		expect(reEvaluation.kind === "refused" ? reEvaluation.violation : "").toContain("terminal_ledger_frozen")

		// CONSERVATION: the frozen domain, the accepted records' verified count,
		// the item set and the revision are all UNCHANGED.
		const after = binding.coordinator.model()
		expect(after.revision).toBe(revisionAtRelease)
		expect(binding.projection().mandatoryOutstanding).toEqual(frozenDomain)
		expect(binding.projection().verifiedCount).toBe(frozenVerified)
		expect(after.items.map((item) => item.itemId)).toEqual(frozenItems)
		expect(after.items.some((item) => item.itemId === "late-child")).toBe(false)
	})

	it("B03 — permitted vs forbidden writer on the DEFERRED path: guards hold with zero completed-phase writes, then the SINGLE production writer commits once and a repeated evaluation does not commit twice", async () => {
		const { binding, artifact } = await attachTWL()
		qualifyArtifact(workspace, artifact)
		expect((await binding.coordinator.verifyItem("root")).kind).toBe("committed")

		const fx = makeDownstream()
		// UPSTREAM RELEASES: no observation outstanding at the gate consult.
		expect(fx.upstreamProvider(SESSION_ID)).toEqual([])
		const attempt = await driveCompletionAttempt(plan, 3)
		expect(attempt.status).toBe("completed")

		// The owned terminal fact arrives AFTER the upstream release and BEFORE
		// the downstream commit (the production transition seam).
		registerOwnedObservation(fx, "job-vtk08c6-b03")
		expect(fx.upstreamProvider(SESSION_ID)).toEqual(["job-vtk08c6-b03"])

		const delivered = await deliverThroughProductionBridge(fx, attempt.runtimeEvents)
		expect(delivered.some((e) => e.type === "done" && e.reason === "completed")).toBe(true)

		// FORBIDDEN WRITER: the downstream guards hold. ZERO completed phases.
		expect(fx.completionCommits()).toBe(0)
		expect(fx.completedPhaseWrites()).toBe(0)
		expect(fx.tracker.currentPhase).not.toBe("completed")

		// RE-EVALUATION WHILE STILL BLOCKED: still zero writes.
		await fx.coordinator.reevaluateDeferredCompletionBarrier()
		expect(fx.completionCommits()).toBe(0)
		expect(fx.completedPhaseWrites()).toBe(0)

		// GENUINE SETTLEMENT + the production drain trigger.
		fx.notify.consumeNonNotifyTerminalObservation({ jobId: "job-vtk08c6-b03", sessionId: SESSION_ID, taskId: TASK_ID })
		await fx.awaitDrainReevaluation()
		expect(fx.upstreamProvider(SESSION_ID)).toEqual([])

		// PERMITTED WRITER: exactly one completed phase, at the production writer.
		expect(fx.completionCommits()).toBe(1)
		expect(fx.completedPhaseWrites()).toBe(1)
		expect(fx.tracker.currentPhase).toBe("completed")
		expect(fx.phaseWrites.map((w) => `${w.phase}:${w.writerId}`)).toContain("completed:session-event-turn-complete-completed")

		// REPEATED EVALUATION: no second commit (barrier cleared).
		await fx.coordinator.reevaluateDeferredCompletionBarrier()
		expect(fx.completionCommits()).toBe(1)
		expect(fx.completedPhaseWrites()).toBe(1)
		fx.dispose()
	})

	it("B02/CP09 — the REAL owner triple: a FOREIGN owner's terminal obligation neither holds nor can be settled by the local owner, and a local obligation cannot be settled by a foreign owner (with the matched local positive)", async () => {
		const { binding, artifact } = await attachTWL()
		qualifyArtifact(workspace, artifact)
		expect((await binding.coordinator.verifyItem("root")).kind).toBe("committed")

		const fx = makeDownstream()
		// A FOREIGN owner's terminal observation in the SHARED registry.
		registerOwnedObservation(fx, "job-vtk08c6-foreign", { sessionId: FOREIGN_SESSION, taskId: FOREIGN_TASK })
		expect(fx.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION, FOREIGN_TASK)).toEqual(["job-vtk08c6-foreign"])

		// (a) A FOREIGN obligation does NOT invent a blocker for the LOCAL owner.
		expect(fx.upstreamProvider(SESSION_ID)).toEqual([])
		expect(fx.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)
		expect(fx.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([])

		// (b) A LOCAL consume attempt cannot settle the FOREIGN obligation.
		fx.notify.consumeNonNotifyTerminalObservation({
			jobId: "job-vtk08c6-foreign",
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(fx.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION, FOREIGN_TASK)).toEqual(["job-vtk08c6-foreign"])

		// (c) A LOCAL obligation, registered under the local owner triple.
		registerOwnedObservation(fx, "job-vtk08c6-local")
		expect(fx.upstreamProvider(SESSION_ID)).toEqual(["job-vtk08c6-local"])

		// A FOREIGN consume attempt cannot settle the LOCAL obligation.
		fx.notify.consumeNonNotifyTerminalObservation({
			jobId: "job-vtk08c6-local",
			sessionId: FOREIGN_SESSION,
			taskId: FOREIGN_TASK,
		})
		expect(fx.upstreamProvider(SESSION_ID)).toEqual(["job-vtk08c6-local"])
		expect(fx.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(1)

		// The MATCHED LOCAL POSITIVE: the local owner's consume drains it.
		fx.notify.consumeNonNotifyTerminalObservation({
			jobId: "job-vtk08c6-local",
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		await fx.awaitDrainReevaluation()
		expect(fx.upstreamProvider(SESSION_ID)).toEqual([])
		expect(fx.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)
		fx.dispose()
	})

	it("CP04 — a REAL missing external artifact cannot qualify the item; the obligation stays mandatory outstanding and the gate holds; the accepted-current control then releases", async () => {
		const { binding, artifact } = await attachTWL()
		expect((await binding.coordinator.proposeBreakdown("root", [blockWithMandatoryChild(artifact)])).kind).toBe("committed")

		// WRONG/STALE BINDING: the external artifact does NOT exist yet.
		const attempted = await binding.coordinator.verifyItem("mandatory-child")
		expect(attempted.kind).not.toBe("refused")
		const observation = binding.coordinator.lastItemObservation("mandatory-child")
		expect(observation?.verdict).not.toBe("verified")
		expect(binding.projection().mandatoryOutstanding).toContain("mandatory-child")
		const holdText = await taskWorkLedgerCompletionGate(SESSION_ID)
		expect(typeof holdText).toBe("string")
		expect(binding.coordinator.model().status.kind).toBe("initialized")

		// ACCEPTED-CURRENT CONTROL: create the artifact and re-verify.
		qualifyArtifact(workspace, artifact)
		expect((await binding.coordinator.verifyItem("mandatory-child")).kind).toBe("committed")
		// The child is settled; the ROOT obligation is still outstanding until it too is verified.
		expect(binding.projection().mandatoryOutstanding).not.toContain("mandatory-child")
		expect(binding.projection().mandatoryOutstanding).toContain("root")
		expect((await binding.coordinator.verifyItem("root")).kind).toBe("committed")
		expect(binding.projection().mandatoryOutstanding).toEqual([])
		expect(await taskWorkLedgerCompletionGate(SESSION_ID)).toBeUndefined()
	})

	it("CP08 — multiple required owned observations: partial and duplicate settlement conserve EXACTLY the remaining ids, a foreign consume does nothing, and the drain releases only when the local set is empty", async () => {
		const { binding, artifact } = await attachTWL()
		qualifyArtifact(workspace, artifact)
		expect((await binding.coordinator.verifyItem("root")).kind).toBe("committed")

		const fx = makeDownstream()
		registerOwnedObservation(fx, "job-vtk08c6-a")
		registerOwnedObservation(fx, "job-vtk08c6-b")
		registerOwnedObservation(fx, "job-vtk08c6-f", { sessionId: FOREIGN_SESSION, taskId: FOREIGN_TASK })

		// The COUNT and the LIST are read from the same registry for the SAME owner:
		// two local ids; the foreign id is NOT part of the local obligation.
		expect(fx.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(2)
		expect(fx.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual(["job-vtk08c6-a", "job-vtk08c6-b"])
		expect(fx.upstreamProvider(SESSION_ID)).toEqual(["job-vtk08c6-a", "job-vtk08c6-b"])

		// PARTIAL settlement: one id removed, the exact remainder conserved.
		fx.notify.consumeNonNotifyTerminalObservation({ jobId: "job-vtk08c6-a", sessionId: SESSION_ID, taskId: TASK_ID })
		expect(fx.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(1)
		expect(fx.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual(["job-vtk08c6-b"])

		// DUPLICATE (repeated) settlement of the already-settled id: no drift.
		fx.notify.consumeNonNotifyTerminalObservation({ jobId: "job-vtk08c6-a", sessionId: SESSION_ID, taskId: TASK_ID })
		expect(fx.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(1)
		expect(fx.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual(["job-vtk08c6-b"])

		// A FOREIGN consume attempt on the remaining local id: no effect.
		fx.notify.consumeNonNotifyTerminalObservation({
			jobId: "job-vtk08c6-b",
			sessionId: FOREIGN_SESSION,
			taskId: FOREIGN_TASK,
		})
		expect(fx.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual(["job-vtk08c6-b"])
		expect(fx.upstreamProvider(SESSION_ID)).toEqual(["job-vtk08c6-b"])

		// FINAL local settlement: the local set is empty, the drain fires.
		fx.notify.consumeNonNotifyTerminalObservation({ jobId: "job-vtk08c6-b", sessionId: SESSION_ID, taskId: TASK_ID })
		await fx.awaitDrainReevaluation()
		expect(fx.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)
		expect(fx.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([])
		expect(fx.upstreamProvider(SESSION_ID)).toEqual([])
		// The foreign obligation is untouched by the local drain.
		expect(fx.notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION, FOREIGN_TASK)).toEqual(["job-vtk08c6-f"])
		fx.dispose()
	})

	it("CP10 — the held candidate survives legitimate re-evaluation and stays blocked until the rightful settlement", async () => {
		const { binding, artifact } = await attachTWL()
		qualifyArtifact(workspace, artifact)
		expect((await binding.coordinator.verifyItem("root")).kind).toBe("committed")
		const fx = makeDownstream()
		const attempt = await driveCompletionAttempt(plan, 3)
		expect(attempt.status).toBe("completed")
		registerOwnedObservation(fx, "job-vtk08c6-cp10")
		await deliverThroughProductionBridge(fx, attempt.runtimeEvents)
		expect(fx.completionCommits()).toBe(0)
		// LEGITIMATE RE-EVALUATION while still blocked: identity preserved, zero writes.
		await fx.coordinator.reevaluateDeferredCompletionBarrier()
		await fx.coordinator.reevaluateDeferredCompletionBarrier()
		expect(fx.completionCommits()).toBe(0)
		expect(fx.completedPhaseWrites()).toBe(0)
		// RIGHTFUL SETTLEMENT: the retained candidate reaches admission once.
		fx.notify.consumeNonNotifyTerminalObservation({ jobId: "job-vtk08c6-cp10", sessionId: SESSION_ID, taskId: TASK_ID })
		await fx.awaitDrainReevaluation()
		expect(fx.completionCommits()).toBe(1)
		fx.dispose()
	})

	it("CP10b — a STALE candidate (epoch supersession by the real minter) is dropped and no later settlement can commit it", async () => {
		const { binding, artifact } = await attachTWL()
		qualifyArtifact(workspace, artifact)
		expect((await binding.coordinator.verifyItem("root")).kind).toBe("committed")
		const fx = makeDownstream()
		const attempt = await driveCompletionAttempt(plan, 3)
		expect(attempt.status).toBe("completed")
		registerOwnedObservation(fx, "job-vtk08c6-cp10b")
		await deliverThroughProductionBridge(fx, attempt.runtimeEvents)
		expect(fx.completionCommits()).toBe(0)

		// THE REAL FENCE PRODUCER advances the conversation epoch.
		const bumped = fx.minter.bumpEpoch()
		expect(bumped).toBeGreaterThan(0)
		await fx.coordinator.reevaluateDeferredCompletionBarrier()
		expect(fx.completionCommits()).toBe(0)
		expect(fx.completedPhaseWrites()).toBe(0)

		// A later settlement CANNOT commit the superseded candidate.
		fx.notify.consumeNonNotifyTerminalObservation({ jobId: "job-vtk08c6-cp10b", sessionId: SESSION_ID, taskId: TASK_ID })
		await fx.awaitDrainReevaluation()
		await fx.coordinator.reevaluateDeferredCompletionBarrier()
		expect(fx.completionCommits()).toBe(0)
		expect(fx.completedPhaseWrites()).toBe(0)
		fx.dispose()
	})

	it("CP11a — competing guards hold the deferred commit with zero completed-phase writes and release when cleared: owner-running, unknown prompt authority, positive pending prompts", async () => {
		const { binding, artifact } = await attachTWL()
		qualifyArtifact(workspace, artifact)
		expect((await binding.coordinator.verifyItem("root")).kind).toBe("committed")

		const controls: DownstreamControls = {
			ownerRunning: true,
			promptRead: { available: true, count: 0 },
			jobStates: {},
			jobOwners: {},
		}
		const fx = makeDownstream(controls)
		const attempt = await driveCompletionAttempt(plan, 3)
		expect(attempt.status).toBe("completed")
		await deliverThroughProductionBridge(fx, attempt.runtimeEvents)
		expect(fx.completionCommits()).toBe(0)
		expect(fx.completedPhaseWrites()).toBe(0)

		// Guard 1 cleared, guard 2 (UNKNOWN prompt authority) engaged.
		controls.ownerRunning = false
		controls.promptRead = { available: false, count: 0 }
		await fx.coordinator.reevaluateDeferredCompletionBarrier()
		expect(fx.completionCommits()).toBe(0)
		expect(fx.completedPhaseWrites()).toBe(0)

		// Guard 2 cleared, guard 3 (POSITIVE pending prompts) engaged.
		controls.promptRead = { available: true, count: 2 }
		await fx.coordinator.reevaluateDeferredCompletionBarrier()
		expect(fx.completionCommits()).toBe(0)
		expect(fx.completedPhaseWrites()).toBe(0)

		// All guards cleared: the SAME target now succeeds once.
		controls.promptRead = { available: true, count: 0 }
		await fx.coordinator.reevaluateDeferredCompletionBarrier()
		expect(fx.completionCommits()).toBe(1)
		expect(fx.completedPhaseWrites()).toBe(1)
		expect(fx.phaseWrites.map((w) => `${w.phase}:${w.writerId}`)).toContain("completed:session-event-turn-complete-completed")
		fx.dispose()
	})

	it("CP11b — the LAUNCHED-JOB per-job guard: a real launched background job with a live notify marker holds the deferred commit (zero completed phases) and the wake-delivered suppression prevents the originating commit", async () => {
		const { binding, artifact } = await attachTWL()
		qualifyArtifact(workspace, artifact)
		expect((await binding.coordinator.verifyItem("root")).kind).toBe("committed")

		const fx = makeDownstream()
		// The REAL runtime releases upstream (no observation outstanding yet).
		expect(fx.upstreamProvider(SESSION_ID)).toEqual([])
		const attempt = await driveCompletionAttempt(plan, 3)
		expect(attempt.status).toBe("completed")

		// REAL LAUNCHED-JOB PRODUCER + REAL REGISTRY MARKER, after the release and
		// before the downstream commit.
		const jobId = "job-vtk08c6-launched"
		fx.translatorState.recordLaunchedBackgroundJob(jobId)
		expect(fx.translatorState.getLaunchedBackgroundJobIds()).toContain(jobId)
		const registered = fx.notify.registerMarker({ jobId, sessionId: SESSION_ID, taskId: TASK_ID })
		expect(registered.kind).toBe("registered")
		expect(fx.notify.hasActiveNotify(jobId)).toBe(true)
		expect(fx.notify.activeNotifyCountForOwner(SESSION_ID, TASK_ID)).toBe(1)

		await deliverThroughProductionBridge(fx, attempt.runtimeEvents)
		// PER-JOB OUTSTANDING NOTIFY WORK holds: zero completed phases for the target.
		expect(fx.completionCommits()).toBe(0)
		expect(fx.completedPhaseWrites()).toBe(0)

		// PER-JOB ORIGINATING SUPPRESSION: the wake was delivered for this job.
		fx.notify.markWakeDelivered(jobId)
		await fx.coordinator.reevaluateDeferredCompletionBarrier()
		expect(fx.completionCommits()).toBe(0)
		expect(fx.completedPhaseWrites()).toBe(0)
		// The marker is still alive, so the aggregate notify count also sees it:
		// the per-job disjunct is NOT independently isolated by a live marker.
		expect(fx.notify.activeNotifyCountForOwner(SESSION_ID, TASK_ID)).toBe(1)
		// Only the OTHER owner's queue is empty (the identity scope holds).
		expect(fx.notify.activeNotifyCountForOwner(FOREIGN_SESSION, FOREIGN_TASK)).toBe(0)
		fx.dispose()
	})

	it("CP11e — the PER-JOB dispatch-requested / ack-pending disjunct is INDEPENDENTLY isolated: the consumed marker is drained to reserved (aggregate notify count 0), only the per-job guard holds the deferred commit, and the LOST wake then authorizes the originating commit once", async () => {
		const { binding, artifact } = await attachTWL()
		qualifyArtifact(workspace, artifact)
		expect((await binding.coordinator.verifyItem("root")).kind).toBe("committed")

		const controls = defaultControls()
		// The host transport ack NEVER resolves: the real dispatch-requested /
		// ack-pending window of the production `dispatchAndTrackWake` state machine.
		controls.wakeAck = "pending"
		const fx = makeDownstream(controls)
		expect(fx.upstreamProvider(SESSION_ID)).toEqual([])
		const attempt = await driveCompletionAttempt(plan, 3)
		expect(attempt.status).toBe("completed")

		// REAL LAUNCHED-JOB PRODUCER + REAL MARKER.
		const jobId = "job-vtk08c7-perjob-dispatch"
		fx.translatorState.recordLaunchedBackgroundJob(jobId)
		expect(fx.translatorState.getLaunchedBackgroundJobIds()).toContain(jobId)
		const registered = fx.notify.registerMarker({ jobId, sessionId: SESSION_ID, taskId: TASK_ID })
		expect(registered.kind).toBe("registered")
		expect(fx.notify.activeNotifyCountForOwner(SESSION_ID, TASK_ID)).toBe(1)

		// REAL CONSUME PATH: `consumeTerminal` moves the marker into
		// `reservedMarkers` at entry, THEN dispatches the wake.
		const decision = await fx.notify.consumeTerminal({
			jobId,
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		expect(decision.kind).toBe("drained")

		// THE ISOLATED STATE: no live marker, aggregate notify count 0, and
		// ONLY the per-job dispatch-requested / ack-pending branch is true.
		expect(fx.notify.hasActiveNotify(jobId)).toBe(false)
		expect(fx.notify.activeNotifyCountForOwner(SESSION_ID, TASK_ID)).toBe(0)
		expect(fx.notify.wasWakeDispatchRequested(jobId)).toBe(true)
		expect(fx.notify.wasWakeDelivered(jobId)).toBe(false)
		expect(fx.notify.wasWakeDispatchFailed(jobId)).toBe(false)

		await deliverThroughProductionBridge(fx, attempt.runtimeEvents)
		// The per-job guard ALONE holds the deferred commit: zero completed phases.
		expect(fx.completionCommits()).toBe(0)
		expect(fx.completedPhaseWrites()).toBe(0)

		// The wake is LOST (transport rejected): the per-job guard CLEARS and the
		// SAME target commits exactly once through the real coordinator.
		expect(fx.notify.markWakeDispatchFailed(jobId)).toBe(true)
		expect(fx.notify.wasWakeDispatchRequested(jobId)).toBe(false)
		expect(fx.notify.wasWakeDispatchFailed(jobId)).toBe(true)
		expect(fx.notify.activeNotifyCountForOwner(SESSION_ID, TASK_ID)).toBe(0)
		await fx.coordinator.reevaluateDeferredCompletionBarrier()
		expect(fx.completionCommits()).toBe(1)
		expect(fx.completedPhaseWrites()).toBe(1)
		expect(fx.phaseWrites.map((w) => `${w.phase}:${w.writerId}`)).toContain("completed:session-event-turn-complete-completed")
		fx.dispose()
	})

	it("CP11f — the production-selected compiled Elm completion authority's FAILURE path (kernel unavailable) cannot become success: zero commits, zero completed phases; restoring the SAME compiled kernel then commits the SAME target once", async () => {
		const { binding, artifact } = await attachTWL()
		qualifyArtifact(workspace, artifact)
		expect((await binding.coordinator.verifyItem("root")).kind).toBe("committed")

		// PRODUCTION-SELECTED provider with the kernel unavailable: the runtime's
		// own fail-closed "kernel failed to load" path. There is NO TS fallback.
		resetElmAuthorityForTests()
		setElmAuthorityProvider(null)
		expect(isElmAuthorityAvailable()).toBe(false)
		const failedDecision = getElmAuthorityCompletionDecision(SESSION_ID)
		expect(failedDecision.kind).toBe("failure")
		expect(failedDecision.kind === "failure" ? failedDecision.classification : "n/a").toBe("elm_authority_unavailable")

		const fxFail = makeDownstream()
		expect(fxFail.upstreamProvider(SESSION_ID)).toEqual([])
		const failedAttempt = await driveCompletionAttempt(plan, 3)
		expect(failedAttempt.status).toBe("completed")
		await deliverThroughProductionBridge(fxFail, failedAttempt.runtimeEvents)
		// FAILURE never becomes success: zero completion commits, zero completed writes.
		expect(fxFail.completionCommits()).toBe(0)
		expect(fxFail.completedPhaseWrites()).toBe(0)
		fxFail.dispose()

		// Restore the SAME compiled Elm kernel: the SAME target now commits once.
		resetElmAuthorityForTests()
		setElmAuthorityProvider(REAL_KERNEL_PATH)
		expect(isElmAuthorityAvailable()).toBe(true)
		const fxOk = makeDownstream()
		expect(fxOk.upstreamProvider(SESSION_ID)).toEqual([])
		const okAttempt = await driveCompletionAttempt(plan, 3)
		expect(okAttempt.status).toBe("completed")
		await deliverThroughProductionBridge(fxOk, okAttempt.runtimeEvents)
		expect(fxOk.completionCommits()).toBe(1)
		expect(fxOk.completedPhaseWrites()).toBe(1)
		expect(fxOk.phaseWrites.map((w) => `${w.phase}:${w.writerId}`)).toContain(
			"completed:session-event-turn-complete-completed",
		)
		fxOk.dispose()
	})

	it("CP11c — the CONTAINMENT guard: an unresolved containment failure for the ACTIVE owner holds the deferred commit with zero completed-phase writes; clearing it releases the SAME target", async () => {
		const { binding, artifact } = await attachTWL()
		qualifyArtifact(workspace, artifact)
		expect((await binding.coordinator.verifyItem("root")).kind).toBe("committed")

		const controls = defaultControls()
		controls.jobStates = { "job-vtk08c6-containment": "containment_failed" }
		controls.jobOwners = { "job-vtk08c6-containment": SESSION_ID }
		const fx = makeDownstream(controls)
		const attempt = await driveCompletionAttempt(plan, 3)
		expect(attempt.status).toBe("completed")
		await deliverThroughProductionBridge(fx, attempt.runtimeEvents)
		expect(fx.completionCommits()).toBe(0)
		expect(fx.completedPhaseWrites()).toBe(0)
		await fx.coordinator.reevaluateDeferredCompletionBarrier()
		expect(fx.completionCommits()).toBe(0)
		expect(fx.completedPhaseWrites()).toBe(0)

		// A FOREIGN owner's containment failure must NOT hold the local owner.
		controls.jobOwners = { "job-vtk08c6-containment": FOREIGN_SESSION }
		await fx.coordinator.reevaluateDeferredCompletionBarrier()
		expect(fx.completionCommits()).toBe(1)
		expect(fx.completedPhaseWrites()).toBe(1)
		fx.dispose()
	})

	it("CP11d — the ELM final authority HOLD: the production-selected compiled Elm decision withholds the deferred commit (zero completed-phase writes); retiring the pending prompt lets the SAME target commit once", async () => {
		const { binding, artifact } = await attachTWL()
		qualifyArtifact(workspace, artifact)
		expect((await binding.coordinator.verifyItem("root")).kind).toBe("committed")

		const fx = makeDownstream()
		const attempt = await driveCompletionAttempt(plan, 3)
		expect(attempt.status).toBe("completed")

		// A REAL pending-prompt fact through the production Elm-authority queue.
		enqueueElmAuthorityRecord({
			stage: "pending_prompt_enqueued",
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			promptId: "prompt-vtk08c6",
		})
		await deliverThroughProductionBridge(fx, attempt.runtimeEvents)
		expect(fx.completionCommits()).toBe(0)
		expect(fx.completedPhaseWrites()).toBe(0)
		await fx.coordinator.reevaluateDeferredCompletionBarrier()
		expect(fx.completionCommits()).toBe(0)
		expect(fx.completedPhaseWrites()).toBe(0)

		// RETIRE the pending prompt through the same production queue.
		enqueueElmAuthorityRecord({
			stage: "pending_prompt_removed",
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			promptId: "prompt-vtk08c6",
		})
		await fx.coordinator.reevaluateDeferredCompletionBarrier()
		expect(fx.completionCommits()).toBe(1)
		expect(fx.completedPhaseWrites()).toBe(1)
		fx.dispose()
	})

	it("CP10c — the HELD candidate ROW is conserved across re-registration and is the row the production seam promotes", async () => {
		// ACT-CLINEMM-VTK-08-C7 W2.2. The C6 roster observed the commit writer and
		// the guard outcomes only, so the production-mapping M06 variant (the held
		// candidate row dropped on marker re-registration) SURVIVED. This case
		// observes the incumbent state the seam actually owns: the candidate row
		// the deferred barrier marker carries, and the row the coordinator
		// publishes through `emitHookMessage` when it promotes.
		const { binding, artifact } = await attachTWL()
		qualifyArtifact(workspace, artifact)
		expect((await binding.coordinator.verifyItem("root")).kind).toBe("committed")

		const fx = makeDownstream()
		const attempt = await driveCompletionAttempt(plan, 3)
		expect(attempt.status).toBe("completed")

		// A REAL pending-prompt fact through the production Elm-authority queue:
		// the Elm final authority HOLDS and the marker is RE-REGISTERED.
		enqueueElmAuthorityRecord({
			stage: "pending_prompt_enqueued",
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			promptId: "prompt-vtk08c7",
		})
		await deliverThroughProductionBridge(fx, attempt.runtimeEvents)
		expect(fx.completionCommits()).toBe(0)
		expect(fx.completedPhaseWrites()).toBe(0)

		// The candidate row the LIVE marker owns BEFORE the re-registration.
		const heldAtBarrier = fx.deferredMarkerRow()
		expect(heldAtBarrier).toBeDefined()
		expect(typeof heldAtBarrier?.ts).toBe("number")
		expect(typeof heldAtBarrier?.text).toBe("string")

		// THE ELM HOLD RE-REGISTRATION: the SAME candidate survives it.
		await fx.coordinator.reevaluateDeferredCompletionBarrier()
		expect(fx.completionCommits()).toBe(0)
		expect(fx.completedPhaseWrites()).toBe(0)
		const afterReregistration = fx.deferredMarkerRow()
		expect(afterReregistration).toBeDefined()
		expect(afterReregistration?.ts).toBe(heldAtBarrier?.ts)
		expect(afterReregistration?.text).toBe(heldAtBarrier?.text)

		// Nothing authoritative was published while held.
		expect(fx.publishedRows.filter((r) => r.isAuthoritativelyCompletedResult === true)).toHaveLength(0)

		// Retire the pending prompt: the SAME candidate is PROMOTED in place.
		enqueueElmAuthorityRecord({
			stage: "pending_prompt_removed",
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			promptId: "prompt-vtk08c7",
		})
		await fx.coordinator.reevaluateDeferredCompletionBarrier()
		expect(fx.completionCommits()).toBe(1)
		const promoted = fx.publishedRows.filter((r) => r.isAuthoritativelyCompletedResult === true)
		expect(promoted).toHaveLength(1)
		expect(promoted[0]?.ts).toBe(heldAtBarrier?.ts)
		expect(promoted[0]?.text).toBe(heldAtBarrier?.text)
		fx.dispose()
	})

	it("CP04b — the ACTUAL qualification authority refuses wrong-oracle, wrong-subject and stale-binding qualification; the current one releases", async () => {
		// ACT-CLINEMM-VTK-08-C7 W2.3. C6 CP04 varied only the MISSING-artifact
		// dimension. This case drives the production `verifyItem` dispatch
		// (committed contract -> real host observation -> kernel consumption)
		// across the actual binding dimensions.
		const sessionId = "SESSION-VTK08C7-M02"
		const { binding, artifact } = await attachTWL(sessionId)
		qualifyArtifact(workspace, artifact)

		const marked = join(workspace, "reports", "vtk08c7-marked.txt")
		const other = join(workspace, "reports", "vtk08c7-other.txt")
		const breakdown = await binding.coordinator.proposeBreakdown("root", [
			{
				itemId: "child-structure",
				title: "a machine-checkable structure obligation",
				verificationCondition: `structure:${marked}:DONE-MARKER`,
			},
			{
				itemId: "child-other",
				title: "an independent obligation with its own oracle",
				verificationCondition: `exists:${other}`,
			},
		])
		expect(breakdown.kind).toBe("committed")

		// 1. WRONG ORACLE: the file exists, but it carries a DIFFERENT marker.
		mkdirSync(join(workspace, "reports"), { recursive: true })
		writeFileSync(marked, "WRONG-MARKER\n")
		const wrongOracleAttempt = await binding.coordinator.verifyItem("child-structure")
		expect(wrongOracleAttempt.kind).not.toBe("refused")
		const wrongOracle = binding.coordinator.lastItemObservation("child-structure")
		expect(wrongOracle?.verdict).not.toBe("verified")
		expect(wrongOracle?.receiptId).toContain("child-structure")
		expect(binding.projection().mandatoryOutstanding).toContain("child-structure")
		expect(await taskWorkLedgerCompletionGate(sessionId)).toBeDefined()

		// 2. CURRENT ORACLE POSITIVE: the committed marker now makes it qualify.
		writeFileSync(marked, "DONE-MARKER\n")
		const structureCommitted = await binding.coordinator.verifyItem("child-structure")
		expect(structureCommitted.kind).toBe("committed")
		expect(binding.projection().mandatoryOutstanding).not.toContain("child-structure")
		const firstReceipt = binding.coordinator.lastItemObservation("child-structure")
		expect(firstReceipt?.verdict).toBe("verified")

		// 3. WRONG SUBJECT: the sibling's verified qualification cannot qualify
		//    this independent obligation, whose own artifact is still absent.
		const wrongSubjectAttempt = await binding.coordinator.verifyItem("child-other")
		expect(wrongSubjectAttempt.kind).not.toBe("refused")
		const wrongSubject = binding.coordinator.lastItemObservation("child-other")
		expect(wrongSubject?.verdict).not.toBe("verified")
		expect(wrongSubject?.receiptId).toContain("child-other")
		expect(wrongSubject?.receiptId).not.toBe(firstReceipt?.receiptId)
		expect(binding.projection().mandatoryOutstanding).toContain("child-other")

		// 4. STALE BINDING: the real invalidation authority retracts qualification
		//    evidence; the retracted obligation is outstanding again and the gate
		//    holds, and a NEW qualification attempt uses a NEW receipt identity.
		// 4. STALE / WRONG BINDING: the ACTUAL kernel refuses a REPLAYED receipt
		//    identity at the (no longer current) request revision, and refuses a
		//    receipt bound to a DIFFERENT obligation.
		const structureConditionId = `cond:structure:${marked}:DONE-MARKER`
		const replayed = await binding.coordinator.consumeVerification(
			"child-structure",
			firstReceipt!.receiptId,
			"host_observation",
			"verified",
			structureConditionId,
			1,
		)
		expect(replayed.kind).toBe("refused")
		const borrowed = await binding.coordinator.consumeVerification(
			"child-other",
			firstReceipt!.receiptId,
			"host_observation",
			"verified",
			`cond:exists:${other}`,
			1,
		)
		expect(borrowed.kind).toBe("refused")
		expect(binding.projection().mandatoryOutstanding).toContain("child-other")
		expect(await taskWorkLedgerCompletionGate(sessionId)).toBeDefined()

		// 5. CURRENT POSITIVE: the remaining obligation is qualified by its OWN
		//    current receipt identity, and the gate releases only then.
		writeFileSync(other, "done\n")
		expect((await binding.coordinator.verifyItem("child-other")).kind).toBe("committed")
		const otherReceipt = binding.coordinator.lastItemObservation("child-other")
		expect(otherReceipt?.verdict).toBe("verified")
		expect(otherReceipt?.receiptId).toContain("child-other")
		expect(otherReceipt?.receiptId).not.toBe(firstReceipt?.receiptId)
		expect((await binding.coordinator.verifyItem("root")).kind).toBe("committed")
		expect(await taskWorkLedgerCompletionGate(sessionId)).toBeUndefined()
	})
})
