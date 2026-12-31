/**
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03, W4) —
 * THE COMPOSED RUNTIME QUALIFICATION LIFECYCLE.
 *
 * WHAT THIS EXERCISES
 * -------------------
 * The REAL production completion path, composed end to end:
 *
 *   the REAL `AgentRuntime`
 *     -> the REAL `task_work_ledger` tool
 *       -> the REAL compiled Elm kernel (via the REAL coordinator)
 *       -> the REAL `taskWorkLedgerCompletionGate`
 *         -> the REAL authorized executable qualification
 *           (the incumbent `CommandJobManager` running the FROZEN argv)
 *         -> the REAL applicability consumer
 *           -> the REAL Elm `record_qualification_evidence` transition
 *         -> the REAL completion decision
 *       -> the runtime's OWN completion-rejection point
 *     -> the REAL runtime terminal event
 *       -> the PRODUCTION `RuntimeEventAdapter` translation
 *       -> the PRODUCTION `SdkSessionEventCoordinator` phase commit
 *
 * WHAT IT ESTABLISHES
 * -------------------
 *   A — LEGITIMATE POSITIVE QUALIFICATION: the authorized predicate really
 *       executes, passes against the applicable subject, the Elm authority
 *       becomes `satisfied`, the obligations settle, and the ACTUAL runtime
 *       reaches its SUCCESSFUL terminal status with the `completed` host phase.
 *   C — REPAIRABLE QUALIFICATION FAILURE: the authorized predicate fails and
 *       the runtime permits productive continuation instead of terminating.
 *   D — GENUINE DEAD END: no authorized producer exists, so the runtime
 *       terminates truthfully with the qualification honestly unproven.
 *   E — LEGACY CONSERVATION: a task with no qualification requirement keeps
 *       the exact incumbent outcome.
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 * ONLY the model transport (a deterministic scripted model) and the VS-Code-only
 * host dependencies that carry no ledger authority. The execution authority is
 * the REAL `CommandJobManager`, and the predicate really runs as a subprocess.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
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

const TASK_ID = "1797042272226_eqi03w4"
const OBJECTIVE = "Execute the qualification suite and report the observed result."
const ITEM = "q1"
const SETTLED_REPORT_FILE = "settled-report.txt"
const SEMANTIC_ITEM_CONDITION = "the obligation under test was settled by this run"
const MAX_MODEL_INVOCATIONS = 64

/** The predicate's inputs, relative to the `apps/vscode` package root. */
const SUBJECT_PATH = "src/sdk/__tests__/fixtures/eqi03.subject.v1.ts"
const ORACLE_PATH = "src/sdk/__tests__/fixtures/eqi03.oracle.v1.ts"
const SUBJECT_TEST_PATH = "src/sdk/__tests__/fixtures/eqi03.subject.v1.test.ts"

/** The package root that owns the predicate's inputs. */
const PACKAGE_ROOT = path.resolve(fileURLToPath(new URL("../../..", import.meta.url)))

/**
 * The CORRECT subject implementation.
 *
 * It is byte-identical in behaviour to the committed fixture's correct
 * implementation, so the staged workspace's subject genuinely satisfies the
 * oracle — and the deliberately wrong implementation genuinely fails it.
 */
const CORRECT_SUBJECT = `import { readdirSync } from "node:fs"

export const subject = {
	qualifyWorkspace(directory: string): number {
		return readdirSync(directory).filter((name) => name.endsWith(".qualified")).length
	},
}

export const deliberatelyWrongSubject = {
	qualifyWorkspace(directory: string): number {
		return readdirSync(directory).length
	},
}
`

/** The DELIBERATELY INCORRECT implementation: the negative control. */
const WRONG_SUBJECT = `import { readdirSync } from "node:fs"

export const subject = {
	qualifyWorkspace(directory: string): number {
		return readdirSync(directory).length
	},
}

export const deliberatelyWrongSubject = {
	qualifyWorkspace(directory: string): number {
		return readdirSync(directory).length
	},
}
`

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
	// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-SCOPE-CONTAINMENT-01 (EQI-SC-01, W1):
	// the DEMONSTRATION AUTHORIZATION is a separate operator act, so this
	// composition witness has to authorize the experimental predicate
	// explicitly in addition to requiring executable qualification.
	CLINEMM_TWL_QUALIFICATION_DEMONSTRATION: process.env.CLINEMM_TWL_QUALIFICATION_DEMONSTRATION,
	CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
	CLINEMM_EXPERIMENTAL_SANDBOX: process.env.CLINEMM_EXPERIMENTAL_SANDBOX,
}

beforeEach(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "twl-eqi03-w4-"))
	sessionsDir = path.join(root, "sessions")
	workspace = path.join(root, "workspace")
	fs.mkdirSync(sessionsDir, { recursive: true })
	fs.mkdirSync(workspace, { recursive: true })
	process.env.CLINE_DIR = path.join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	delete process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
	process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION = "1"
	process.env.CLINEMM_TWL_QUALIFICATION_DEMONSTRATION = "experimental-demonstration"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	// ACT-CLINEMM-SEATBELT-DEFAULT-ON01: the sandbox is secure-by-default on
	// darwin, and the Seatbelt path refused the spawn in this hermetic
	// witness. The break-glass `off` setting selects the CLASSIC supervised
	// spawn — the same path the incumbent command-job-manager witnesses use.
	// The invocation is a REAL process either way; the sandbox setting only
	// decides WHICH supervision applies.
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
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
	if (root.length > 0) fs.rmSync(root, { recursive: true, force: true })
	for (const [key, value] of Object.entries(envSnapshot)) {
		if (value === undefined) delete process.env[key]
		else process.env[key] = value
	}
})

/**
 * Stage a workspace carrying the predicate's LAYOUT and the subject under test.
 *
 * The workspace is the invocation's working directory, so the cwd-relative argv
 * resolves against it, and the subject bytes hashed by the host are the
 * workspace's own bytes.
 */
function stageWorkspace(subjectSource: string): string {
	for (const relative of [SUBJECT_PATH, ORACLE_PATH, SUBJECT_TEST_PATH]) {
		const target = path.join(workspace, relative)
		fs.mkdirSync(path.dirname(target), { recursive: true })
		fs.copyFileSync(path.join(PACKAGE_ROOT, relative), target)
	}
	fs.writeFileSync(path.join(workspace, SUBJECT_PATH), subjectSource, "utf8")
	return workspace
}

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
	readonly qualificationRequirement: string | undefined
	readonly qualificationStatus: string
	readonly modelInvocations: number
}

interface DriveOptions {
	/** Whether the operator's qualification requirement is in force. */
	readonly qualificationEnabled: boolean
	/**
	 * Whether an AUTHORIZED EXECUTION ROUTE exists for the qualification.
	 *
	 * `false` models the genuine dead end: no producer can run the predicate.
	 */
	readonly withExecutor: boolean
	/** The subject the authorized predicate evaluates. */
	readonly subjectSource: string
	/**
	 * When set, the model performs an ACTUAL repair: it writes this source over
	 * the subject before its final report, so the authorized predicate
	 * re-executes against the repaired bytes.
	 */
	readonly repairSubjectSource?: string
}

/**
 * Drive the REAL runtime and capture the REAL terminal event it produces.
 *
 * The model DISCHARGES every obligation — the leaf and then the root — so the
 * ledger holds completion for a reason that has nothing to do with unfinished
 * work. Whatever holds the run then is attributable to the qualification.
 */
/**
 * ACT-CLINEMM-TWL-TL01-C1 (C2 W1) — THE AUTHENTIC ROUTE-ESTABLISHED-THEN-LOST
 * CONSTRUCTION.
 *
 * A FRESH required task with NO applicable authorized qualification route is
 * refused at admission (A1), so the "genuine dead end" the runtime must stop
 * on is no longer reachable by admitting an impossible fresh task. It IS
 * reachable the way the incident produced it: a LEGITIMATELY admitted route
 * (executor + the dedicated experimental profile for this workspace root) that
 * is GONE at the RESTORE. Nothing committed is rewritten and no impossible
 * state is fabricated — the requirement stays in force and only the route is
 * absent, which is exactly the state the truthful dead-end stop exists for.
 */
async function attachWithLateRouteLoss(sessionId: string, manager: CommandJobManager) {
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
	// The route is LOST: the demonstration authorization no longer exists for
	// the restored activation. The executor stays registered (production always
	// registers it) — registry membership is NOT a route.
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

async function driveRealRuntime(sessionId: string, options: DriveOptions): Promise<RuntimeOutcome> {
	if (!options.qualificationEnabled) {
		delete process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION
		// EQI-SC-01 (W1): the demonstration authorization is inactive without
		// the requirement, so the legacy/ordinary case clears BOTH.
		delete process.env.CLINEMM_TWL_QUALIFICATION_DEMONSTRATION
	}
	stageWorkspace(options.subjectSource)

	const manager = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(manager)

	const binding = options.withExecutor
		? await attachTaskWorkLedgerForStartedSession({
				sessionId,
				objective: OBJECTIVE,
				mode: "act",
				completionCondition: null,
				sessionsDir,
				workspaceRoots: [workspace],
				qualificationExecutor: manager,
			})
		: // C2 (TL01-C1 A1/A3): a fresh REQUIRED task with no route is refused,
			// so the genuine dead end is reached by a lawful route that is GONE
			// at the restore. The applied stop this test observes is unchanged.
			await attachWithLateRouteLoss(sessionId, manager)
	if (!binding) throw new Error("the fixture requires an attached TWL binding")
	attached.add(sessionId)
	fs.writeFileSync(path.join(workspace, SETTLED_REPORT_FILE), "the obligation under test was settled by this run\n")

	const phase = {
		decomposed: false,
		selected: false,
		attested: false,
		rootAttempted: false,
		rootCommitted: false,
		rootAttempts: 0,
		repaired: false,
		mirrorRevision: 1,
	}
	const ledgerTool = createTaskWorkLedgerTool(binding)
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const originalExecute = (ledgerTool as any).execute.bind(ledgerTool)
	// biome-ignore lint/suspicious/noExplicitAny: see above
	;(ledgerTool as any).execute = async (input: unknown) => {
		const output = await originalExecute(input)
		const serialized = JSON.stringify(output)
		// EQI-03-C1 W0 FIXTURE REPAIR: the model mirrors the mutation token the
		// HOST reported, exactly as a real model does. The completion gate runs
		// BEFORE each model turn and legitimately commits the authorized
		// qualification (`record_qualification_evidence`), which ADVANCES the
		// token between turns. A real model therefore refreshes its mirror from
		// the settlement it receives — including a `stale_proposal` refusal,
		// which reports the CURRENT token and the documented next step: inspect,
		// then resubmit. The predecessor fixture never refreshed, so a single
		// intervening host commit left its mirror one revision behind and the
		// parent attestation was refused. This is a FIXTURE precondition, not an
		// authority defect: the refusal is the correct, actionable protocol.
		const reported = /"engineeringRevision":(\d+)/.exec(serialized)
		if (reported) phase.mirrorRevision = Number(reported[1])
		const settlement = Array.isArray(output) ? output[0] : output
		const record = settlement as { operation?: string; itemId?: string; disposition?: string } | undefined
		if (record?.operation === "attest_completion" && (input as { itemId?: string })?.itemId === "root") {
			phase.rootAttempted = true
			if (record.disposition === "committed") phase.rootCommitted = true
		}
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
		if (!phase.rootCommitted) {
			// The PARENT attestation. The gate may have advanced the token
			// between turns; the mirror was refreshed from the settlement the
			// host actually returned, so a resubmission carries the CURRENT
			// token. Bounded: a repeated stale refusal must not loop forever.
			phase.rootAttempts += 1
			if (phase.rootAttempts > 4) {
				throw new Error("the fixture exhausted its bounded parent-attestation retries")
			}
			return toolCall(`attest-root-${index}`, "task_work_ledger", () => ({
				operation: "attest_completion",
				itemId: "root",
				account: "The parent objective is settled: every child obligation carries a terminal disposition.",
				evidenceRefs: [SETTLED_REPORT_FILE],
				expectedRevision: phase.mirrorRevision,
			}))
		}
		// THE ACTUAL REPAIR: the model writes a CORRECT subject over the failing
		// bytes, so the next authorized invocation evaluates the repaired
		// subject. This is a real workspace mutation, not a fabricated verdict.
		if (options.repairSubjectSource !== undefined && !phase.repaired) {
			phase.repaired = true
			fs.writeFileSync(path.join(workspace, SUBJECT_PATH), options.repairSubjectSource, "utf8")
			return partialCompletion("THE-REPAIR-REPORT: the subject was repaired; the authorized suite will be re-executed.")
		}
		// The model produces its FINAL REPORT (a text-only turn). The runtime's
		// own completion-rejection point then consults the REAL completion
		// gate.
		return partialCompletion("THE-PARTIAL-REPORT: the run reached its final report.")
	})

	const { AgentRuntime } = await import("@cline/agents")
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
	const wiring = { observeCanonicalRuntimeEvent: () => undefined } as never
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

	const committedModel = binding.coordinator.model() as unknown as Record<string, unknown>
	// EQI-03-C1 W0: the POSITIVE witness reads the CURRENT AUTHORITY — the
	// host's own in-process observation that carries applicability — not a
	// historical record. A restored or stale record can never read as
	// satisfied here.
	const currentAuthority = committedModel.qualificationAuthority as { outcome?: string } | null | undefined

	return {
		status: typeof result?.status === "string" ? result.status : (snapshot.status ?? null),
		reason: controlledStopReason,
		assistantTexts,
		runtimeEvents: [...runtimeEvents],
		ledgerState: binding.coordinator
			.model()
			.items.map((entry) => `${entry.itemId}=${entry.state}`)
			.join(","),
		qualificationRequirement: committedModel.qualificationRequirement as string | undefined,
		qualificationStatus: currentAuthority?.outcome === "pass" ? "satisfied" : "unproven",
		modelInvocations: model.requests.length,
	}
}

describe("W4 — THE COMPOSED RUNTIME QUALIFICATION LIFECYCLE", () => {
	it("A — a LEGITIMATE POSITIVE qualification reaches the ACTUAL successful terminal status", async () => {
		const outcome = await driveRealRuntime("1797042272226_eqi03w4_positive", {
			qualificationEnabled: true,
			withExecutor: true,
			subjectSource: CORRECT_SUBJECT,
		})

		// THE OPERATOR-FACING ACTIVATION reached the COMMITTED model.
		expect(outcome.qualificationRequirement).toBe("executable_qualification_required")

		// EVERY obligation was actually discharged.
		expect(outcome.ledgerState).toContain(`${ITEM}=attested`)
		expect(outcome.ledgerState).toContain("root=attested")

		// THE AUTHORIZED PREDICATE REALLY EXECUTED AND PASSED, and the Elm
		// authority became `satisfied`.
		expect(outcome.qualificationStatus).toBe("satisfied")

		// THE ACTUAL RUNTIME REACHED ITS SUCCESSFUL TERMINAL STATUS. This is
		// the incumbent `AgentRunStatus` for a completed run.
		expect(outcome.status).toBe("completed")
		expect(outcome.reason ?? "").not.toContain(TWL_QUALIFICATION_DEAD_END_PREFIX)

		// The PRODUCTION terminal event, routed through the PRODUCTION
		// translation and into the PRODUCTION coordinator.
		const h = makeHarness("1797042272226_eqi03w4_positive")
		const delivered = await deliverRuntimeEvents(h, outcome.runtimeEvents, h.activeSessionId)
		expect(delivered.delivered).toBeGreaterThan(0)
		expect(delivered.terminalReason).toBe("completed")

		// THE COMMITTED HOST PHASE is `awaiting_followup` — the incumbent
		// "Your turn" handoff a successfully completed run produces.
		expect(h.tracker.currentPhase).toBe("awaiting_followup")
		expect(h.phaseWrites().map((w) => w.phase)).toEqual(["awaiting_followup"])
	}, 240_000)

	it("B — an ACTUAL predicate failure is repaired and then reaches QUALIFIED runtime completion", async () => {
		const outcome = await driveRealRuntime("1797042272226_eqi03w4_repaired", {
			qualificationEnabled: true,
			withExecutor: true,
			// It STARTS failing: the negative control is the real subject.
			subjectSource: WRONG_SUBJECT,
			// The model then performs a REAL repair of the workspace subject.
			repairSubjectSource: CORRECT_SUBJECT,
		})

		// The operator-facing activation reached the committed model.
		expect(outcome.qualificationRequirement).toBe("executable_qualification_required")

		// EVERY obligation was discharged.
		expect(outcome.ledgerState).toContain(`${ITEM}=attested`)
		expect(outcome.ledgerState).toContain("root=attested")

		// The repair changed the subject, a FRESH authorized invocation ran
		// against the repaired bytes, and the qualification became satisfied
		// through the CURRENT authority.
		expect(outcome.qualificationStatus).toBe("satisfied")

		// THE ACTUAL RUNTIME REACHED ITS SUCCESSFUL TERMINAL STATUS — it did not
		// terminate as a dead end.
		expect(outcome.status).toBe("completed")
		expect(outcome.reason ?? "").not.toContain(TWL_QUALIFICATION_DEAD_END_PREFIX)

		// The model's repair report survived, and the PRODUCTION terminal
		// translation committed the incumbent handoff phase.
		expect(outcome.assistantTexts.join("\n")).toContain("THE-REPAIR-REPORT")
		const h = makeHarness("1797042272226_eqi03w4_repaired")
		const delivered = await deliverRuntimeEvents(h, outcome.runtimeEvents, h.activeSessionId)
		expect(delivered.terminalReason).toBe("completed")
		expect(h.tracker.currentPhase).toBe("awaiting_followup")
	}, 240_000)

	it("C — a REPAIRABLE qualification failure permits productive continuation, not premature termination", async () => {
		const outcome = await driveRealRuntime("1797042272226_eqi03w4_repairable", {
			qualificationEnabled: true,
			withExecutor: true,
			subjectSource: WRONG_SUBJECT,
		})

		// The predicate really ran and really FAILED against the wrong subject.
		expect(outcome.qualificationStatus).toBe("unproven")

		// The obligations were discharged, so only the qualification holds it.
		expect(outcome.ledgerState).toContain(`${ITEM}=attested`)
		expect(outcome.ledgerState).toContain("root=attested")

		// The run was NOT terminated as a dead end: a legitimate recovery
		// route remained (the authorized producer can re-execute after a
		// repair), so the runtime continued.
		expect(outcome.status).not.toBe("aborted")
		expect(outcome.reason ?? "").not.toContain(TWL_QUALIFICATION_DEAD_END_PREFIX)
	}, 240_000)

	it("D — a GENUINE dead end (no authorized producer) terminates TRUTHFULLY with the qualification unproven", async () => {
		const outcome = await driveRealRuntime("1797042272226_eqi03w4_deadend", {
			qualificationEnabled: true,
			withExecutor: false,
			subjectSource: CORRECT_SUBJECT,
		})

		// The requirement is established and the obligations are settled.
		expect(outcome.qualificationRequirement).toBe("executable_qualification_required")
		expect(outcome.ledgerState).toContain("root=attested")

		// THE QUALIFICATION IS HONESTLY UNPROVEN.
		expect(outcome.qualificationStatus).toBe("unproven")

		// THE RUNTIME ACTUALLY TERMINATED, truthfully.
		expect(outcome.status).toBe("aborted")
		expect(outcome.reason ?? "").toContain(TWL_QUALIFICATION_DEAD_END_PREFIX)
		expect(outcome.reason ?? "").toContain(TWL_QUALIFICATION_HOLD_MARKER)

		// The model's final report SURVIVED the termination.
		expect(outcome.assistantTexts.join("\n")).toContain("THE-PARTIAL-REPORT")

		// The COMMITTED HOST PHASE is `resumable` — truthful for an
		// interrupted, non-completed turn.
		const h = makeHarness("1797042272226_eqi03w4_deadend")
		const delivered = await deliverRuntimeEvents(h, outcome.runtimeEvents, h.activeSessionId)
		expect(delivered.terminalReason).toBe("aborted")
		expect(h.tracker.currentPhase).toBe("resumable")
	}, 240_000)

	it("E — a LEGACY task (no qualification requirement) keeps the EXACT incumbent outcome", async () => {
		const outcome = await driveRealRuntime("1797042272226_eqi03w4_legacy", {
			qualificationEnabled: false,
			withExecutor: true,
			subjectSource: CORRECT_SUBJECT,
		})

		// NO qualification authority was established: the legacy default.
		expect(outcome.qualificationRequirement).toBe("none")
		expect(outcome.qualificationStatus).toBe("unproven")

		// The incumbent successful terminal status, EXACTLY.
		expect(outcome.status).toBe("completed")
		expect(outcome.reason ?? "").not.toContain(TWL_QUALIFICATION_DEAD_END_PREFIX)

		// The exact incumbent COMMITTED TRANSITION is conserved.
		const h = makeHarness("1797042272226_eqi03w4_legacy")
		const delivered = await deliverRuntimeEvents(h, outcome.runtimeEvents, h.activeSessionId)
		expect(delivered.terminalReason).toBe("completed")
		expect(h.tracker.currentPhase).toBe("awaiting_followup")
		expect(h.phaseWrites().map((w) => w.phase)).toEqual(["awaiting_followup"])
	}, 240_000)
})
