/**
 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
 * -CORRECTION-01 (W2) — THE COMPOSED PRODUCTION-PATH RUNTIME TERMINATION.
 *
 * WHAT THIS EXERCISES
 * -------------------
 * The REAL production completion path, composed end to end:
 *
 *   the REAL `AgentRuntime`
 *     -> the REAL `task_work_ledger` tool
 *       -> the REAL compiled Elm kernel (via the REAL coordinator)
 *     -> the REAL `taskWorkLedgerCompletionGate`
 *       -> `decideCompletionHoldDeadEndTermination()` (the REAL decision)
 *         -> `taskWorkLedgerCompletionHoldReason()` (the REAL kernel hold identity)
 *     -> the runtime's OWN completion-rejection point
 *       (`getCompletionGateHold` -> `applyStopControl` -> `ControlledStopError`)
 *     -> the REAL runtime terminal event
 *       -> the PRODUCTION `RuntimeEventAdapter` translation
 *       -> the PRODUCTION `SdkSessionEventCoordinator`
 *       -> the COMMITTED host turn phase
 *
 * WHY THE PREDECESSOR WITNESS WAS NOT SUFFICIENT
 * ----------------------------------------------
 * The predecessor witness (`task-work-ledger.truthful-qualification-termination01`)
 * proved that `taskWorkLedgerCompletionGate` RETURNS `terminate: true`. That is
 * the DECISION, not the CONSUMPTION: it never established that the enclosing
 * runtime reads that decision and actually ends the run.
 *
 * This witness closes that boundary. It observes the ACTUAL runtime terminal
 * event, the APPLIED terminal reason and the TRUTHFUL nonqualified operator
 * outcome.
 *
 * WHAT IS REAL
 * ------------
 *   - the REAL `AgentRuntime` from `@cline/agents`;
 *   - the REAL `task_work_ledger` tool and the REAL compiled Elm kernel;
 *   - the REAL completion gate and the REAL dead-end decision;
 *   - the REAL production hook composition (`composeTaskWorkLedgerBeforeModel`
 *     / `composeTaskWorkLedgerBeforeTool`), the same composition the session
 *     factory installs;
 *   - the REAL production `RuntimeEventAdapter` translation and the REAL
 *     `SdkSessionEventCoordinator` phase commit.
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 * ONLY the model transport (a deterministic scripted model) and the VS-Code-only
 * host dependencies that carry no ledger authority.
 *
 * THE OPERATOR-FACING ACTIVATION
 * ------------------------------
 * The qualification authority is established through the PRODUCTION activation
 * channel — the operator-facing `CLINEMM_TWL_EXECUTABLE_QUALIFICATION` switch,
 * resolved by the activation policy and consumed by the authoritative identity
 * boundary (`attachTaskWorkLedgerForStartedSession`). It is NOT a test-only
 * constructor parameter, so the witness exercises the real operator path.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentRuntimeEvent } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { subscribeCanonicalRuntimeEventsToShadow } from "../canonical-event-subscription"
import { CommandJobManager } from "../command-job-manager"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { SdkSessionEventCoordinator } from "../sdk-session-event-coordinator"
import { composeTaskWorkLedgerBeforeModel } from "../task-work-ledger/before-model-composition"
import { composeTaskWorkLedgerBeforeTool } from "../task-work-ledger/before-tool-admission"
import { TWL_QUALIFICATION_DEAD_END_PREFIX, TWL_QUALIFICATION_HOLD_MARKER } from "../task-work-ledger/completion-hold-dead-end"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	hasApplicableAuthorizedQualificationRoute,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"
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

const SESSION_ID = "1797042272226_eqi02c1"
const TASK_ID = "1797042272226_eqi02c1"
const OBJECTIVE = "Execute the qualification suite and report the observed result."
const ITEM = "q1"
const SETTLED_REPORT_FILE = "settled-report.txt"
/**
 * A SEMANTIC completion condition: a machine-checkable condition can only be
 * discharged by HOST verification, which this fixture does not perform. A prose
 * condition is attestation-ELIGIBLE, so the model can discharge it with the
 * production `attest_completion` operation and the completion gate can then
 * genuinely reach its own decision.
 */
const SEMANTIC_ITEM_CONDITION = "the obligation under test was settled by this run"
const MAX_MODEL_INVOCATIONS = 64

let root = ""
let sessionsDir = ""
let workspace = ""
const attached = new Set<string>()
const managers: CommandJobManager[] = []

const envSnapshot = {
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_COMPLETION_HOLD_DEAD_END: process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END,
	CLINEMM_TWL_EXECUTABLE_QUALIFICATION: process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION,
	CLINEMM_TWL_QUALIFICATION_DEMONSTRATION: process.env.CLINEMM_TWL_QUALIFICATION_DEMONSTRATION,
	CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-eqi02c1-runtime-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	// The qualification dead end is INDEPENDENT of the incumbent
	// blocked-obligation dead-end policy, so that switch is deliberately NOT
	// enabled: the qualification route must work on its own authority.
	delete process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
	// The OPERATOR-FACING activation of the qualification requirement, through
	// the production activation policy — not a test-only constructor.
	process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION = "1"
	// The semantic attestation policy the model's `attest_completion` needs.
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	delete process.env.CLINEMM_TWL_QUALIFICATION_DEMONSTRATION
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
	for (const manager of managers.splice(0)) {
		try {
			manager.dispose()
		} catch {
			// The manager is already gone.
		}
	}
	if (root.length > 0) rmSync(root, { recursive: true, force: true })
	for (const [key, value] of Object.entries(envSnapshot)) {
		if (value === undefined) delete process.env[key]
		else process.env[key] = value
	}
})

interface Harness {
	readonly coordinator: SdkSessionEventCoordinator
	readonly tracker: TurnStateTracker
	readonly phaseWrites: () => readonly { phase: string; writerId: string | undefined }[]
	readonly activeSessionId: string
	readonly translatorState: MessageTranslatorState
}

/** The REAL production host boundary. */
function makeHarness(activeSessionId: string): Harness {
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

/** Route the ACTUAL runtime-emitted events through the PRODUCTION boundary. */
async function deliverRuntimeEvents(
	h: Harness,
	events: readonly AgentRuntimeEvent[],
	sessionId: string,
): Promise<{ readonly delivered: number; readonly terminalReason: string | null }> {
	const { RuntimeEventAdapter } = (await import("@cline/core")) as any
	const adapter = new RuntimeEventAdapter()
	let delivered = 0
	let terminalReason: string | null = null
	for (const event of events) {
		const agentEvents = adapter.translate(event) as Array<{ type: string; reason?: string }>
		for (const agentEvent of agentEvents) {
			await h.coordinator.handleSessionEvent({
				type: "agent_event",
				payload: { sessionId, event: agentEvent },
			} as never)
			delivered += 1
			if (agentEvent.type === "done") {
				terminalReason = typeof agentEvent.reason === "string" ? agentEvent.reason : null
			}
		}
	}
	return { delivered, terminalReason }
}

// ---------------------------------------------------------------------------
// The REAL runtime — the terminal event under test is the one it produces.
// ---------------------------------------------------------------------------

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	readonly finishReasons: string[] = []
	private index = 0
	constructor(private readonly plan: (index: number) => AgentModelEvent[]) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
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
	readonly assistantTexts: string[]
	readonly runtimeEvents: AgentRuntimeEvent[]
	readonly ledgerState: string
	/** The AUTHORITY the operator established, read from the COMMITTED model. */
	readonly qualificationRequirement: string | undefined
}

/**
 * Drive the REAL runtime to a QUALIFICATION dead end and capture the REAL
 * terminal event it produces.
 *
 * The model DISCHARGES every obligation — the leaf and then the root — so the
 * ledger holds completion for a reason that has nothing to do with unfinished
 * work. The qualification is the ONLY outstanding fact, and it can never be
 * discharged, because only trusted executable evidence could establish it and
 * no such producer exists.
 */
/**
 * ACT-CLINEMM-TWL-TL01-C1 (C2 W1) — THE AUTHENTIC ROUTE-ESTABLISHED-THEN-LOST
 * CONSTRUCTION.
 *
 * A FRESH required task with NO applicable authorized qualification route is
 * refused at admission (A1), so the truthful-dead-end state the terminal
 * decision consumes is reached the way the incident produced it: a LAWFULLY
 * admitted route (executor + the dedicated experimental profile for this
 * workspace root) that is GONE at the RESTORE. Nothing committed is rewritten
 * and no impossible state is fabricated.
 */
async function attachWithLateRouteLoss(sessionId: string, manager: CommandJobManager) {
	// The LAWFUL route: the dedicated experimental profile for this workspace
	// root, which is exactly the authorization the isolated producer requires.
	process.env.CLINEMM_TWL_QUALIFICATION_DEMONSTRATION = "experimental-demonstration"
	const admitted = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
		qualificationExecutor: manager,
	})
	if (!admitted) throw new Error("the fixture could not establish the lawful qualification route")
	expect(hasApplicableAuthorizedQualificationRoute(sessionId)).toBe(true)
	disposeTaskWorkLedgerBinding(sessionId)
	// The route is LOST: the demonstration authorization is gone for the
	// restored activation while the executor stays registered — registry
	// membership is NOT a route.
	delete process.env.CLINEMM_TWL_QUALIFICATION_DEMONSTRATION
	const restored = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
		qualificationExecutor: manager,
	})
	if (!restored) throw new Error("the fixture requires an attached TWL binding")
	expect(hasApplicableAuthorizedQualificationRoute(sessionId)).toBe(false)
	return restored
}

async function driveRealRuntime(sessionId: string, options: { readonly qualificationEnabled: boolean }): Promise<RuntimeOutcome> {
	if (!options.qualificationEnabled) {
		delete process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION
	}
	const manager = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(manager)
	const binding = options.qualificationEnabled
		? await attachWithLateRouteLoss(sessionId, manager)
		: // LEGACY arm: NO qualification requirement is in force, so no route is
			// needed and the incumbent admission is unchanged.
			await attachTaskWorkLedgerForStartedSession({
				sessionId,
				objective: OBJECTIVE,
				mode: "act",
				completionCondition: null,
				sessionsDir,
				workspaceRoots: [workspace],
			})
	if (!binding) throw new Error("the fixture requires an attached TWL binding")
	attached.add(sessionId)
	// The artifact the attestation cites as its evidence. The evidence
	// reference MUST resolve to a real artifact inside an authorized
	// observation root.
	writeFileSync(join(workspace, SETTLED_REPORT_FILE), "the obligation under test was settled by this run\n")

	const phase = {
		decomposed: false,
		selected: false,
		attested: false,
		rootAttested: false,
		mirrorRevision: 1,
	}
	const ledgerTool = createTaskWorkLedgerTool(binding)
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const originalExecute = (ledgerTool as any).execute.bind(ledgerTool)
	// biome-ignore lint/suspicious/noExplicitAny: see above
	;(ledgerTool as any).execute = async (input: unknown) => {
		const output = await originalExecute(input)
		const reported = /"engineeringRevision":(\d+)/.exec(JSON.stringify(output))
		if (reported) phase.mirrorRevision = Number(reported[1])
		return output
	}

	const model = new ScriptedModel((index) => {
		if (index === 0) {
			return toolCall(`setup-inspect-${index}`, "task_work_ledger", () => ({ operation: "inspect" }))
		}
		if (!phase.decomposed) {
			phase.decomposed = true
			return toolCall(`setup-breakdown-${index}`, "task_work_ledger", () => ({
				operation: "propose_breakdown",
				parentItemId: "root",
				expectedRevision: phase.mirrorRevision,
				items: [{ itemId: ITEM, title: "the obligation under test", verificationCondition: SEMANTIC_ITEM_CONDITION }],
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
		if (!phase.attested) {
			phase.attested = true
			return toolCall(`attest-${index}`, "task_work_ledger", () => ({
				operation: "attest_completion",
				itemId: ITEM,
				account: "The obligation under test was settled by this run; the report is retained in the transcript.",
				evidenceRefs: [SETTLED_REPORT_FILE],
				expectedRevision: phase.mirrorRevision,
			}))
		}
		if (!phase.rootAttested) {
			phase.rootAttested = true
			return toolCall(`attest-root-${index}`, "task_work_ledger", () => ({
				operation: "attest_completion",
				itemId: "root",
				account: "The parent objective is settled: every child obligation carries a terminal disposition.",
				evidenceRefs: [SETTLED_REPORT_FILE],
				expectedRevision: phase.mirrorRevision,
			}))
		}
		// The model produces its FINAL REPORT (a text-only turn). The runtime's
		// own completion-rejection point then consults the REAL completion
		// gate, which answers a TERMINATING decision.
		return partialCompletion("THE-PARTIAL-REPORT: the qualification requirement was never established.")
	})

	const { AgentRuntime } = await import("@cline/agents")
	// The PRODUCTION hook composition — the SAME composition the session
	// factory installs.
	const productionHooks = composeTaskWorkLedgerBeforeTool(
		composeTaskWorkLedgerBeforeModel({
			beforeModel: async (context) => {
				await taskWorkLedgerCompletionGate(context.snapshot.sessionId)
				return undefined
			},
		}),
	)
	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({
		model,
		tools: [ledgerTool],
		maxIterations: MAX_MODEL_INVOCATIONS,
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
	const runtimeEvents: AgentRuntimeEvent[] = []
	const wiring = {
		observeCanonicalRuntimeEvent: () => undefined,
	} as never
	const unsubscribe = subscribeCanonicalRuntimeEventsToShadow(
		{
			subscribeRuntimeEvents: (listener: (sessionId: string, event: AgentRuntimeEvent) => void) => {
				// biome-ignore lint/suspicious/noExplicitAny: runtime.subscribe is not in the public type
				const off = (runtime as any).subscribe((event: AgentRuntimeEvent) => {
					runtimeEvents.push(event)
					listener(sessionId, event)
				})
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
	// keeps `result.error === undefined` on an `aborted` run.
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
		ledgerState: binding.coordinator
			.model()
			.items.map((entry) => `${entry.itemId}=${entry.state}`)
			.join(","),
		qualificationRequirement: binding.coordinator.model().qualificationRequirement,
	}
}

describe("W2 — THE COMPOSED PRODUCTION-PATH QUALIFICATION TERMINATION", () => {
	it("the REAL runtime CONSUMES the gate decision and ACTUALLY terminates", async () => {
		const outcome = await driveRealRuntime(SESSION_ID, { qualificationEnabled: true })

		// THE OPERATOR-FACING ACTIVATION reached the COMMITTED model: the
		// authority is real and it is host-owned.
		expect(outcome.qualificationRequirement).toBe("executable_qualification_required")

		// EVERY obligation was actually discharged, so the hold is
		// attributable to the qualification authority and to nothing else.
		expect(outcome.ledgerState).toContain(`${ITEM}=attested`)
		expect(outcome.ledgerState).toContain("root=attested")

		// THE RUNTIME ACTUALLY TERMINATED. This is the observation the
		// predecessor witness never made: the gate's decision was CONSUMED.
		expect(outcome.status).toBe("aborted")

		// THE APPLIED TERMINAL REASON is the truthful qualification dead end.
		// The PRODUCTION constants are used, so the witness tracks the real
		// reason vocabulary instead of a copied literal.
		expect(outcome.reason ?? "").toContain(TWL_QUALIFICATION_DEAD_END_PREFIX)
		expect(outcome.reason ?? "").toContain(TWL_QUALIFICATION_HOLD_MARKER)

		// The TRUTHFUL NONQUALIFIED OPERATOR OUTCOME: the run did NOT claim a
		// qualified success, and the model's final report SURVIVED the
		// termination (this is the seam that retains it).
		expect(outcome.assistantTexts.join("\n")).toContain("THE-PARTIAL-REPORT")
		expect(outcome.reason ?? "").not.toContain("qualified_success")

		// THE ACTUAL TERMINAL EVENT the runtime emitted, routed through the
		// PRODUCTION translation and into the PRODUCTION coordinator, under
		// the SAME session identity the runtime ran under.
		const h = makeHarness(SESSION_ID)
		const delivered = await deliverRuntimeEvents(h, outcome.runtimeEvents, h.activeSessionId)
		expect(delivered.delivered).toBeGreaterThan(0)
		expect(delivered.terminalReason).toBe("aborted")

		// The COMMITTED HOST PHASE is `resumable` — the truthful production
		// phase for an interrupted, non-completed, non-handed-off turn. NOT
		// `completed` (no false completion), NOT `awaiting_followup` (no false
		// "Your turn"), NOT `error` (no misleading "Paused").
		expect(h.tracker.currentPhase).toBe("resumable")
		expect(h.phaseWrites().map((w) => w.phase)).toEqual(["resumable"])
	})

	it("a LEGACY session (no qualification authority) is UNCHANGED: no unintended completion transition", async () => {
		// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
		// -CORRECTION-01 (W2): the new hold-reason observation must introduce
		// NO unintended completion transition in a legacy session.
		//
		// The predecessor implementation observed the hold through the RENDERED
		// hold text, and the new implementation observes the kernel's own hold
		// IDENTITY. Both are new observations on the completion path, so a
		// legacy session — one that never carried a qualification authority —
		// must still complete exactly as it did before.
		const outcome = await driveRealRuntime("1797042272226_eqi02c1_legacy", { qualificationEnabled: false })

		// NO qualification authority was established: the legacy default.
		expect(outcome.qualificationRequirement).toBe("none")

		// The legacy session reached its own completion outcome and was NOT
		// terminated by the qualification dead end.
		//
		// ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03, W0):
		// the assertion is now EXACT rather than merely negative.
		//
		// `expect(outcome.status).not.toBe("aborted")` also passed for
		// "failed", for "idle" and for "running" — it could not distinguish a
		// genuine legacy COMPLETION from a runtime that never finished at all.
		// The incumbent successful terminal status is `completed`
		// (`AgentRunStatus`, sdk/packages/shared/src/agent.ts), so the legacy
		// conservation claim is now asserted positively: the run genuinely
		// COMPLETED.
		expect(outcome.status).toBe("completed")
		expect(outcome.reason ?? "").not.toContain(TWL_QUALIFICATION_DEAD_END_PREFIX)

		// The exact incumbent COMMITTED TRANSITION is conserved: the terminal
		// event reason is `completed` and the COMMITTED host phase is
		// `awaiting_followup` — the incumbent "Your turn" handoff that a
		// successfully completed run produces.
		//
		// This is the "applicable transition conservation" discriminator: the
		// new hold-reason observation must not introduce an ADDITIONAL or
		// DIFFERENT committed transition in a legacy session. The predecessor's
		// negative-only assertion could not see a spurious extra phase write at
		// all; the exact phase sequence does.
		//
		// (The phase is `awaiting_followup`, NOT `completed`: a completed run
		// hands the turn back to the operator. The aborted qualification run
		// above commits `resumable` instead — a genuinely different phase, and
		// the two are not interchangeable.)
		const h = makeHarness("1797042272226_eqi02c1_legacy")
		const delivered = await deliverRuntimeEvents(h, outcome.runtimeEvents, h.activeSessionId)
		expect(delivered.delivered).toBeGreaterThan(0)
		expect(delivered.terminalReason).toBe("completed")
		expect(h.tracker.currentPhase).toBe("awaiting_followup")
		expect(h.phaseWrites().map((w) => w.phase)).toEqual(["awaiting_followup"])
	})

	it("an EXPLICIT qualification activation is NOT silently dropped when TWL is DISABLED", async () => {
		// The operator asked for a qualification requirement. The ledger
		// enablement switch is a SEPARATE authority: disabling the ledger must
		// not silently DROP the requested qualification authority, and it must
		// not silently GRANT it either.
		//
		// The requested authority is READ BACK from the resolved effective
		// policy, so the operator can see exactly what was established.
		const { resolveEffectiveExecutionPolicy } = await import("../task-work-ledger/activation-policy")

		process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION = "1"
		delete process.env.CLINEMM_TASK_WORK_LEDGER

		const policy = resolveEffectiveExecutionPolicy({ providerId: null, modelId: null })
		// The EXPLICIT request is preserved: it was not dropped.
		expect(policy.executableQualification.enabled).toBe(true)
		// And the LEDGER's own enablement is a separate authority that the
		// operator did not grant — so the qualification request cannot be
		// satisfied by a ledger that does not exist, and the two switches
		// remain independent.
		expect(policy.taskWorkLedger.enabled).toBe(false)
	})
})
