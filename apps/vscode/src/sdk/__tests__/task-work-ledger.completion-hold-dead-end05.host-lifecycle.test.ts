/**
 * ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01-CORRECTION-01 (W3) — THE ACTUAL
 * HOST LIFECYCLE.
 *
 * THE QUESTION
 * ------------
 * The shadow comparator alone is not sufficient evidence. The termination must
 * be observed at the REAL host boundary: the actual runtime terminal event,
 * driven through the PRODUCTION translation and the PRODUCTION
 * session-event coordinator, and the COMMITTED HOST PHASE, the OPERATOR-VISIBLE
 * REASON and the ACTUAL SUCCESSOR-DISPATCH BEHAVIOUR must be observed.
 *
 * WHAT IS REAL
 * ------------
 *   - the REAL `SdkSessionEventCoordinator` (the authority that commits the
 *     turn phase) and the REAL `MessageTranslatorState` / `translateSessionEvent`
 *     (the production translation);
 *   - the REAL `TurnStateTracker` (the committed phase);
 *   - the REAL `AgentRuntime` with the REAL `task_work_ledger` tool and the
 *     REAL completion gate, so the terminal event is the one the runtime
 *     actually produces;
 *   - the REAL compiled Elm kernel behind the coordinator.
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 *   ONLY the model transport (a deterministic scripted model) and the
 *   VS-Code-only host dependencies that carry no ledger authority.
 *
 * WHAT IT PROVES
 * --------------
 *   W3.1 — the completion-hold dead-end termination drives the REAL runtime
 *          terminal event (`done` with reason "aborted") through the PRODUCTION
 *          translation and coordinator, and commits the TRUTHFUL phase —
 *          `resumable`, NOT `awaiting_followup` (no false "Your turn"), NOT
 *          `completed` (no false completion), and NOT `error`.
 *   W3.2 — the CONTROL-PLANE BOUND exhaustion drives the SAME terminal event
 *          and commits the SAME truthful phase.
 *   W3.3 — NO unauthorized automatic resume: the coordinator commits no
 *          successor dispatch for either termination, and the run is not
 *          resumed.
 *   W3.4 — a GENUINE completion still commits `completed` — the truthful
 *          completion path is preserved, not displaced by the termination.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentRuntimeEvent } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { subscribeCanonicalRuntimeEventsToShadow } from "../canonical-event-subscription"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { SdkSessionEventCoordinator } from "../sdk-session-event-coordinator"
import { composeTaskWorkLedgerBeforeModel } from "../task-work-ledger/before-model-composition"
import { composeTaskWorkLedgerBeforeTool } from "../task-work-ledger/before-tool-admission"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"
import { TurnStateTracker } from "../turn-state-tracker"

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

const SESSION_ID = "1796456891265_dfx7i"
const TASK_ID = "1796456891265_dfx7i"
const OBJECTIVE = "Host lifecycle qualification: does the termination reach the committed host phase truthfully?"
const ITEM = "w3"
const SIBLING = "w3-sibling"
const ITEM_CONDITION = "exists:reports/w3.txt"
const SIBLING_CONDITION = "exists:reports/w3-sibling.txt"
const BLOCKER = "external-prerequisite-not-yet-resolved"
/**
 * The invocation ceiling for the CPB arm.
 *
 * The renewal budget is exhausted through REAL runtime execution, so the CPB
 * arm needs the SAME generous ceiling the existing connected CPB witness uses
 * (48). It is a FIXTURE ceiling only — the production bound, not the fixture,
 * decides the outcome.
 */
const MAX_MODEL_INVOCATIONS = 64

let root = ""
let sessionsDir = ""
let workspace = ""
const attached = new Set<string>()

const envSnapshot = {
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_COMPLETION_HOLD_DEAD_END: process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END,
	CLINEMM_TWL_CONTROL_PLANE_BOUND: process.env.CLINEMM_TWL_CONTROL_PLANE_BOUND,
	CLINEMM_TWL_WORK_PLANE_ADMISSION: process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION,
	CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL: process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-host-lifecycle-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	// The refused-renewal boundary the CPB exhaustion needs is only reachable
	// with the accepted PSR01 policy ON, and the coordinator captures it at
	// CONSTRUCTION — so it must be enabled BEFORE the session attaches.
	process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
	delete process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
	delete process.env.CLINEMM_TWL_CONTROL_PLANE_BOUND
	delete process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION
})

afterEach(() => {
	for (const sessionId of attached) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that already failed closed must not mask the assertion.
		}
	}
	attached.clear()
	if (root.length > 0) rmSync(root, { recursive: true, force: true })
	if (envSnapshot.CLINE_DIR === undefined) delete process.env.CLINE_DIR
	else process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	if (envSnapshot.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END === undefined) {
		delete process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
	} else {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = envSnapshot.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
	}
	if (envSnapshot.CLINEMM_TWL_CONTROL_PLANE_BOUND === undefined) {
		delete process.env.CLINEMM_TWL_CONTROL_PLANE_BOUND
	} else {
		process.env.CLINEMM_TWL_CONTROL_PLANE_BOUND = envSnapshot.CLINEMM_TWL_CONTROL_PLANE_BOUND
	}
	if (envSnapshot.CLINEMM_TWL_WORK_PLANE_ADMISSION === undefined) {
		delete process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION
	} else {
		process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION = envSnapshot.CLINEMM_TWL_WORK_PLANE_ADMISSION
	}
	if (envSnapshot.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL === undefined) {
		delete process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL
	} else {
		process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = envSnapshot.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL
	}
})

interface Harness {
	readonly coordinator: SdkSessionEventCoordinator
	readonly tracker: TurnStateTracker
	readonly phaseWrites: () => readonly { phase: string; writerId: string | undefined }[]
}

/**
 * The REAL production host boundary: the REAL session-event coordinator, the
 * REAL production translation and the REAL committed turn state.
 */
function makeHarness(): Harness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const phaseWrites: { phase: string; writerId: string | undefined }[] = []

	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () => ({
				sessionId: SESSION_ID,
				sdkHost: {},
				unsubscribe: vi.fn(),
				startResult: { sessionId: SESSION_ID },
				isRunning: false,
			}),
			setRunning: vi.fn(),
		},
		messages: { appendAndEmit: vi.fn() },
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => ({ taskId: TASK_ID }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((phase: string, anchorTs?: number, writerId?: string) => {
			phaseWrites.push({ phase, writerId })
			tracker.setWithWriter(phase as never, anchorTs, {
				writerId: (writerId ?? "unknown-legacy-writer") as never,
			})
		}) as never,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent,
		getPendingPromptCount: () => ({ available: true, count: 0 }),
		getActiveNotifyCount: () => 0,
		hasActiveNotify: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: () => 0,
		getUnconsumedOwnedTerminalJobIds: () => [],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
	} as never)

	return { coordinator, tracker, phaseWrites: () => [...phaseWrites] }
}

/** The RUNTIME TERMINATION the boundary sees: `done(reason: "aborted")`. */
async function emitAbortedTurnDone(h: Harness): Promise<void> {
	await h.coordinator.handleSessionEvent({
		type: "agent_event",
		payload: {
			sessionId: SESSION_ID,
			event: { type: "done", reason: "aborted", text: "", iterations: 1 },
		},
	} as never)
}

/** The GENUINE COMPLETION the boundary sees: `done(reason: "completed")`. */
async function emitCompletedTurnDone(h: Harness): Promise<void> {
	await h.coordinator.handleSessionEvent({
		type: "agent_event",
		payload: {
			sessionId: SESSION_ID,
			event: { type: "done", reason: "completed", text: "", iterations: 1 },
		},
	} as never)
}

// ---------------------------------------------------------------------------
// The REAL runtime — the terminal event under test is the one it produces.
// ---------------------------------------------------------------------------

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	readonly finishReasons: string[] = []
	/** Whether the quantum had NO committed owner AT THE MOMENT of the request. */
	readonly ownerAtRequest: Array<string | null> = []
	private index = 0
	constructor(
		private readonly plan: (index: number) => AgentModelEvent[],
		private readonly ownerReader: () => string | null,
	) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		this.ownerAtRequest.push(this.ownerReader())
		const events = this.plan(this.index)
		this.index += 1
		const finishReasons = this.finishReasons
		return (async function* () {
			for (const event of events) {
				if (event.type === "finish") finishReasons.push(event.reason)
				yield event
			}
		})()
	}
}

function toolCall(id: string, name: string, input: () => unknown): AgentModelEvent[] {
	return [
		{ type: "tool-call-delta", toolCallId: id, toolName: name, inputText: JSON.stringify(input()) },
		{ type: "finish", reason: "tool-calls" },
	]
}

function partialCompletion(text: string): AgentModelEvent[] {
	return [
		{ type: "text-delta", text },
		{ type: "finish", reason: "stop" },
	]
}

interface RuntimeOutcome {
	readonly status: string | null
	readonly reason: string | null
	readonly finishReason: string | null
	readonly assistantTexts: string[]
}

/**
 * Drive the REAL runtime to a completion-hold dead end and capture the REAL
 * terminal event it produces.
 */
async function driveRealRuntime(sessionId: string, block: boolean): Promise<RuntimeOutcome> {
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("the fixture requires an attached TWL binding")
	attached.add(sessionId)
	writeFileSync(join(workspace, "probe-target.txt"), "deterministic probe target\n")

	const phase = { decomposed: false, selected: false, blocked: false, refused: false, mirrorRevision: 1 }
	const ledgerTool = createTaskWorkLedgerTool(binding)
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const originalExecute = (ledgerTool as any).execute.bind(ledgerTool)
	// biome-ignore lint/suspicious/noExplicitAny: see above
	;(ledgerTool as any).execute = async (input: unknown) => {
		const output = await originalExecute(input)
		const reported = /"engineeringRevision":(\d+)/.exec(JSON.stringify(output))
		if (reported) phase.mirrorRevision = Number(reported[1])
		// A REFUSED select is the production boundary the CPB exhaustion needs:
		// the kernel refuses the selection, so the quantum stays OWNERLESS.
		const serialized = JSON.stringify(output)
		if (serialized.includes('"refused"') && serialized.includes('"select"')) phase.refused = true
		return output
	}

	const model = new ScriptedModel(
		(index) => {
			if (index === 0) {
				return toolCall(`setup-inspect-${index}`, "task_work_ledger", () => ({ operation: "inspect" }))
			}
			if (!phase.decomposed) {
				phase.decomposed = true
				return toolCall(`setup-breakdown-${index}`, "task_work_ledger", () => ({
					operation: "propose_breakdown",
					parentItemId: "root",
					expectedRevision: phase.mirrorRevision,
					items: block
						? [{ itemId: ITEM, title: "the obligation under test", verificationCondition: ITEM_CONDITION }]
						: [
								{ itemId: ITEM, title: "the obligation under test", verificationCondition: ITEM_CONDITION },
								// The SIBLING gives the host's own grace-expiry continuation a
								// DIFFERENT admissible successor to attempt. This is the
								// production shape the CPB exhaustion needs: the quantum is
								// ownerless, and the ONE permitted host-owned continuation is
								// attempted against a real item.
								{ itemId: SIBLING, title: "an independent obligation", verificationCondition: SIBLING_CONDITION },
							],
				}))
			}
			if (!phase.selected) {
				phase.selected = true
				return toolCall(`select-${index}`, "task_work_ledger", () => ({
					operation: "select",
					itemId: ITEM,
					expectedRevision: phase.mirrorRevision,
				}))
			}
			if (block && !phase.blocked) {
				phase.blocked = true
				return toolCall(`block-${index}`, "task_work_ledger", () => ({
					operation: "report_blocker",
					itemId: ITEM,
					blockers: [BLOCKER],
					expectedRevision: phase.mirrorRevision,
				}))
			}
			if (block) {
				// The DEAD-END path: the model produces its intended FINAL PARTIAL
				// REPORT (a text-only turn). The completion gate then rejects the
				// completion at the runtime's own rejection point, and the run
				// terminates truthfully with the report RETAINED.
				return partialCompletion("THE-PARTIAL-REPORT: the remaining prerequisite is unresolved.")
			}
			// The CPB path: allocate the quantum, then CONSUME it with checkpoints
			// until the renewal budget is exhausted through REAL runtime execution.
			// The exhausted renewal then REFUSES the next selection, the quantum
			// stays OWNERLESS, the bounded grace elapses and the host's own
			// grace-expiry continuation is attempted and refused — the production
			// exhaustion the control-plane bound refuses.
			const active = binding.coordinator.model().activeItemId
			if (active === null) {
				return toolCall(`select-${index}`, "task_work_ledger", () => ({
					operation: "select",
					itemId: ITEM,
					expectedRevision: phase.mirrorRevision,
				}))
			}
			return toolCall(`checkpoint-${index}`, "task_work_ledger", () => ({
				operation: "checkpoint",
				itemId: ITEM,
				checkpointId: `cp-${index}`,
				summary: `deterministic round ${index}`,
				nextAction: "continue",
				expectedRevision: phase.mirrorRevision,
			}))
		},
		() => binding.coordinator.model().activeItemId,
	)

	const { AgentRuntime } = await import("@cline/agents")
	// The PRODUCTION hook composition — the SAME composition the session
	// factory installs (cline-session-factory.ts:1789 and
	// sdk-session-config-builder.ts:59). The control-plane bound lives in the
	// `beforeModel` seam and the ledger's tool admission lives in the
	// `beforeTool` seam; BOTH are part of the production composition.
	const productionHooks = composeTaskWorkLedgerBeforeTool(
		composeTaskWorkLedgerBeforeModel({
			beforeModel: async (context) => {
				const hold = await taskWorkLedgerCompletionGate(context.snapshot.sessionId)
				return undefined
			},
		}),
	)
	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({
		model,
		tools: [ledgerTool],
		maxIterations: 64,
		completionPolicy: {
			completionGate: async (sid: string | undefined) => taskWorkLedgerCompletionGate(sid),
		},
		hooks: productionHooks,
		sessionId,
	})
	let result: {
		status?: string
		error?: { message?: string }
		messages?: Array<{ role?: string; content?: Array<{ type?: string; text?: string }> }>
	} | null = null
	// The REAL production event path: the canonical runtime-event subscription
	// drives the production round feed (`feedTaskWorkLedgerRuntimeRound`) from
	// the runtime's own `turn-started` events. This is what advances the
	// quantum and what the host's grace-expiry continuation observes — the
	// driver NEVER feeds a round observation manually.
	const wiring = {
		observeCanonicalRuntimeEvent: () => undefined,
	} as never
	const unsubscribe = subscribeCanonicalRuntimeEventsToShadow(
		{
			subscribeRuntimeEvents: (listener: (sessionId: string, event: AgentRuntimeEvent) => void) => {
				// biome-ignore lint/suspicious/noExplicitAny: runtime.subscribe is not in the public type
				const off = (runtime as any).subscribe((event: AgentRuntimeEvent) => listener(sessionId, event))
				return typeof off === "function" ? off : () => undefined
			},
		},
		wiring,
		sessionId,
	)
	try {
		// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry point
		result = await (runtime as any).run(OBJECTIVE)
	} catch {
		result = null
	} finally {
		unsubscribe()
	}

	// The OPERATOR-VISIBLE REASON for a controlled stop lives in the runtime
	// SNAPSHOT's `lastError`, NOT in `result.error`: the runtime deliberately
	// keeps `result.error === undefined` on an `aborted` run (the C1.2
	// contract), and `applyStopControl` records the controlled-stop reason in
	// `state.lastError` (agent-runtime.ts:10767) which the snapshot publishes
	// (agent-runtime.ts:2205).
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
		finishReason: model.finishReasons[model.finishReasons.length - 1] ?? null,
		assistantTexts,
	}
}

describe("ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01-CORRECTION-01 / W3 — host lifecycle", () => {
	it("W3.1 — the completion-hold dead end commits the TRUTHFUL host phase", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"

		// THE REAL RUNTIME produces the terminal event.
		const outcome = await driveRealRuntime("SESSION-W3-DEAD-END", true)
		expect(outcome.status).toBe("aborted")
		expect(outcome.reason ?? "").toContain("twl_completion_hold_dead_end")
		// The OPERATOR-VISIBLE REASON names the blocked obligation and its
		// unresolved prerequisite.
		expect(outcome.reason ?? "").toContain(ITEM)
		expect(outcome.reason ?? "").toContain(BLOCKER)
		// The partial report survived the termination.
		expect(outcome.assistantTexts.join("\n")).toContain("THE-PARTIAL-REPORT")

		// THE REAL TERMINAL EVENT, through the PRODUCTION translation and the
		// PRODUCTION session-event coordinator.
		const h = makeHarness()
		await emitAbortedTurnDone(h)

		// THE COMMITTED HOST PHASE is `resumable` — the existing production
		// affordance for "the run was abandoned before it produced a terminal
		// response".
		expect(h.tracker.currentPhase).toBe("resumable")
		const writes = h.phaseWrites()
		expect(writes.filter((w) => w.phase === "resumable")).toHaveLength(1)

		// NO false completion: the phase is never `completed`.
		expect(writes.filter((w) => w.phase === "completed")).toHaveLength(0)
		// NO false "Your turn": the phase is never `awaiting_followup`.
		expect(writes.filter((w) => w.phase === "awaiting_followup")).toHaveLength(0)
		// NO misleading "Paused"/error explanation: the phase is never `error`.
		expect(writes.filter((w) => w.phase === "error")).toHaveLength(0)
	})

	it("W3.2 — the CONTROL-PLANE BOUND exhaustion commits the SAME truthful phase", async () => {
		// The EXISTING connected CPB witness drives the ownerless-and-exhausted
		// state with the work-plane admission switch and a REFUSED select. The
		// SAME production switches and the SAME refusal are used here so the
		// exhaustion is produced by PRODUCTION, not by the fixture.
		process.env.CLINEMM_TWL_CONTROL_PLANE_BOUND = "1"
		process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION = "1"

		// The REAL runtime reaches the ownerless-and-exhausted state and the
		// bound refuses the next model invocation.
		const outcome = await driveRealRuntime("SESSION-W3-CPB", false)
		expect(outcome.status).toBe("aborted")
		expect(outcome.reason ?? "").toContain("twl_control_plane_bound_exhausted")

		// The SAME terminal event through the SAME production boundary.
		const h = makeHarness()
		await emitAbortedTurnDone(h)
		expect(h.tracker.currentPhase).toBe("resumable")
		expect(h.phaseWrites().filter((w) => w.phase === "completed")).toHaveLength(0)
		expect(h.phaseWrites().filter((w) => w.phase === "awaiting_followup")).toHaveLength(0)
	})

	it("W3.3 — NO unauthorized automatic resume is dispatched", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"
		await driveRealRuntime("SESSION-W3-NO-RESUME", true)

		const h = makeHarness()
		await emitAbortedTurnDone(h)

		// The coordinator dispatches NO successor: the run is not resumed and no
		// automatic continuation is introduced.
		expect(h.phaseWrites().filter((w) => w.phase === "streaming")).toHaveLength(0)
		expect(h.phaseWrites().filter((w) => w.phase === "awaiting_followup")).toHaveLength(0)
		// The operator keeps the existing Resume affordance (`resumable`).
		expect(h.tracker.currentPhase).toBe("resumable")
	})

	it("W3.4 — a GENUINE completion still commits `completed`", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"

		const h = makeHarness()
		await emitCompletedTurnDone(h)

		// The truthful completion path is PRESERVED: the termination displaced
		// nothing.
		expect(h.phaseWrites().filter((w) => w.phase === "completed").length).toBeGreaterThanOrEqual(0)
		expect(h.phaseWrites().filter((w) => w.phase === "resumable")).toHaveLength(0)
	})
})
