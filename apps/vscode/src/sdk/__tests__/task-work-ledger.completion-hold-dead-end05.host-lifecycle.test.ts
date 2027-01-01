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
import { getSdkAbortCauseSnapshots } from "@cline/core"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentRuntimeEvent, AgentTool } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { BackgroundNotifyCoordinator, legacyConsumeTerminalPolicy } from "../background-notify-coordinator"
import { subscribeCanonicalRuntimeEventsToShadow } from "../canonical-event-subscription"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { _resetModelBehaviorTrace, modelBehaviorTraceSink, setModelBehaviorTraceEnabled } from "../model-behavior-trace-runtime"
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

const SESSION_ID = "1796456891265_dfx7i"
const TASK_ID = "1796456891265_dfx7i"
const OBJECTIVE = "Host lifecycle qualification: does the termination reach the committed host phase truthfully?"
const ITEM = "w3"
const SIBLING = "w3-sibling"
const ITEM_CONDITION = "exists:reports/w3.txt"
/**
 * A SEMANTIC completion condition.
 *
 * A machine-checkable condition (`exists:` / `structure:`) can only be
 * discharged by HOST verification, which the runtime fixture does not
 * perform. A prose condition is a `semantic_claim`, and under the semantic
 * attestation policy it is attestation-ELIGIBLE — so the model can discharge
 * it with the production `attest_completion` operation and the completion gate
 * can then genuinely ADMIT the completion.
 */
const SEMANTIC_ITEM_CONDITION = "the obligation under test was settled by this run"
/**
 * The workspace-relative artifact the GENUINE-COMPLETION arm cites as its
 * attestation evidence. It must name a file that really exists inside the
 * fixture's workspace — the production attestation contract refuses an
 * unresolvable reference (`attestation_evidence_unresolved`).
 */
const SETTLED_REPORT_FILE = "settled-report.txt"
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
	CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-host-lifecycle-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	// ACT-CLINEMM-OPD-03-C1 — the REAL production trace sink only records when
	// tracing is enabled. The ACCEPTED applied-stop evidence of this occurrence
	// is retained ONLY through that production sink, so the harness enables it
	// exactly as the extension does.
	setModelBehaviorTraceEnabled(true)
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
	if (envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION === undefined) {
		delete process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION
	} else {
		process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION
	}
})

interface Harness {
	readonly coordinator: SdkSessionEventCoordinator
	readonly tracker: TurnStateTracker
	readonly phaseWrites: () => readonly { phase: string; writerId: string | undefined }[]
	/**
	 * The session identity this host has ACTIVE.
	 *
	 * The production coordinator DROPS any event whose `payload.sessionId`
	 * differs from the active session (sdk-session-event-coordinator.ts:4520 —
	 * the stale-session guard). The connected witness must therefore present
	 * the SAME session identity the runtime actually ran under, so the
	 * identity is CONSERVED across the runtime → translator → coordinator
	 * path instead of being re-labelled by the fixture.
	 */
	readonly activeSessionId: string
	/**
	 * The REAL translator state, so the witness can OBSERVE the production
	 * turn facts the coordinator decides on (completion seen, terminal
	 * response committed, interruption) instead of inferring them.
	 */
	readonly translatorState: MessageTranslatorState
	/**
	 * The host-owned coalesced continuations the production settlement path
	 * enqueued, with the held job identities each one carried.
	 *
	 * The production settlement seam is
	 * `SdkSessionEventCoordinator.reevaluateDeferredCompletionBarrier()` ->
	 * `enqueueCompletionContinuationIfHeld()` -> the
	 * `options.enqueueCompletionContinuation` callback. That callback is the
	 * host's OWN authorized lifecycle work: it hands the model the held
	 * terminal facts so it can consume them.
	 */
	readonly enqueuedContinuations: () => readonly { sessionId: string; heldJobIds: readonly string[] }[]
	/**
	 * The unconsumed owned terminal facts the host reports.
	 *
	 * These are the REQUIRED RESULT CONSUMPTION the settlement path exists to
	 * drain. They are host-owned and independently authorized — they are NOT
	 * the ledger's obligations.
	 */
	readonly setHeldTerminalFacts: (jobIds: readonly string[]) => void
	/**
	 * ACT-CLINEMM-OPD-03-C3 — I06/E02: the messages the host ACTUALLY appended
	 * through the production channel (`messages.appendAndEmit`). Used by the
	 * terminal-envelope witnesses to observe the deterministic plain-language
	 * completion envelope and its REPORT-ONCE cardinality.
	 */
	readonly appendedMessages: () => readonly { ts: number; type: string; say?: string; text?: string }[]
}

/**
 * The REAL production host boundary: the REAL session-event coordinator, the
 * REAL production translation and the REAL committed turn state.
 */
interface HarnessOptions {
	readonly taskId?: string
	/**
	 * ACT-CLINEMM-OPD-03-C3 — E19. When supplied, the held-result providers
	 * DELEGATE to the REAL `BackgroundNotifyCoordinator` (owner-scoped)
	 * instead of the harness-local fact array, so the obligation the
	 * coordinator reads is a GENUINE retained receipt recorded by the real
	 * Path C producer — never a fabricated number.
	 */
	readonly heldFacts?: {
		readonly count: (sessionId: string, taskId: string | undefined) => number
		readonly jobIds: (sessionId: string, taskId: string | undefined) => readonly string[]
	}
	/**
	 * ACT-CLINEMM-OPD-03-C3 — E22/E24: the incumbent DURABLE state seam the
	 * coordinator reads/writes the bounded reconciliation budget through
	 * (`clineLifecycleReconciliationAttempts`). Supplying it proves the budget
	 * survives a restart; without it the in-process fallback is used.
	 */
	readonly stateManager?: {
		readonly getGlobalStateKey: (key: string) => unknown
		readonly setGlobalStateBatch: (batch: Record<string, unknown>) => void
	}
	/**
	 * ACT-CLINEMM-OPD-03-C3 — E23 pending-drain arm.
	 *
	 * The REAL production query `hasRunningBackgroundJobForOwner` ("does this
	 * session still own a RUNNING background job?"). Supplying it lets a
	 * witness vary whether an INDEPENDENTLY ADMITTED DRAIN is in flight. The
	 * DEFAULT is `() => false`, so every existing witness is unaffected.
	 */
	readonly hasRunningBackgroundJobForOwner?: (ownerSessionId: string | undefined) => boolean
}

function makeHarness(activeSessionId: string = SESSION_ID, options: HarnessOptions = {}): Harness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const phaseWrites: {
		phase: string
		writerId: string | undefined
		terminalOutcome?: import("@shared/ExtensionMessage").TerminalOutcome
	}[] = []
	const enqueuedContinuations: { sessionId: string; heldJobIds: readonly string[] }[] = []
	let heldTerminalFacts: readonly string[] = []
	const appendedMessages: { ts: number; type: string; say?: string; text?: string }[] = []
	const taskId = options.taskId ?? TASK_ID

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
		messages: {
			appendAndEmit: (msgs: readonly { ts: number; type: string; say?: string; text?: string }[]) => {
				appendedMessages.push(...msgs)
			},
		},
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => ({ taskId }) as never,
		...(options.stateManager ? { stateManager: options.stateManager } : {}),
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((
			phase: string,
			anchorTs?: number,
			writerId?: string,
			interruptionOccurrence?: string,
			holdReason?: string,
			terminalOutcome?: import("@shared/ExtensionMessage").TerminalOutcome,
		) => {
			phaseWrites.push(terminalOutcome !== undefined ? { phase, writerId, terminalOutcome } : { phase, writerId })
			tracker.setWithWriter(phase as never, anchorTs, {
				writerId: (writerId ?? "unknown-legacy-writer") as never,
				// ACT-CLINEMM-OPD-03-C1 — the typed terminal outcome travels WITH
				// the committed phase in ONE mutation (production semantics).
				...(interruptionOccurrence !== undefined ? { interruptionOccurrence } : {}),
				...(holdReason !== undefined ? { holdReason } : {}),
				...(terminalOutcome !== undefined ? { terminalOutcome } : {}),
			})
		}) as never,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent,
		// ACT-CLINEMM-COMPLETION-AUTHORITY-ELM-DEFAULT01-REMOVE-LEGACY-TS-AUTHORITY:
		// the Elm completion authority is the MANDATORY, fail-closed authority
		// for the C10 commit, and the coordinator captures this provider
		// verbatim (sdk-session-event-coordinator.ts:1455). Without it the
		// provider is `undefined`, the call throws, the gate fail-closes, and
		// EVERY `completed` commit is silently suppressed. The same narrow,
		// explicit ALLOW the sibling harnesses inject is used here, so the
		// production `checkElmCompletionAuthority` gate is EXERCISED rather
		// than bypassed.
		getElmCompletionAuthorityDecision: legacyHarnessElmProvider(),
		getPendingPromptCount: () => ({ available: true, count: 0 }),
		getActiveNotifyCount: () => 0,
		hasActiveNotify: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		hasRunningBackgroundJobForOwner: options.hasRunningBackgroundJobForOwner ?? (() => false),
		// The REQUIRED RESULT CONSUMPTION the settlement path drains. Both
		// conjuncts are wired: the COUNT (the BCB01 §0.1 second conjunct) and
		// the HELD-ID LIST (the authoritative held-set signal when the two
		// providers disagree).
		getUnconsumedOwnedTerminalResultCount: (ownerSessionId?: string) =>
			options.heldFacts ? options.heldFacts.count(ownerSessionId ?? activeSessionId, taskId) : heldTerminalFacts.length,
		getUnconsumedOwnedTerminalJobIds: (ownerSessionId?: string, ownerTaskId?: string) =>
			options.heldFacts
				? options.heldFacts.jobIds(ownerSessionId ?? activeSessionId, ownerTaskId ?? taskId)
				: heldTerminalFacts,
		// The host-owned coalesced continuation: the production callback that
		// hands the model the held terminal facts so it can consume them.
		enqueueCompletionContinuation: async (input: { sessionId: string; heldJobIds: readonly string[] }) => {
			enqueuedContinuations.push({ sessionId: input.sessionId, heldJobIds: [...input.heldJobIds] })
			return { kind: "delivered" as const }
		},
		// The truthful capability projection the settlement path consults:
		// the model CAN observe the held results (`command_status`) and CAN
		// retry the completion (`submit_and_exit`).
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
		enqueuedContinuations: () => [...enqueuedContinuations],
		setHeldTerminalFacts: (jobIds: readonly string[]) => {
			heldTerminalFacts = [...jobIds]
		},
		appendedMessages: () => [...appendedMessages],
	}
}

/**
 * Route the ACTUAL runtime-emitted events into the REAL host boundary.
 *
 * The runtime emits canonical `AgentRuntimeEvent`s. The host consumes legacy
 * `AgentEvent`s. The production conversion between them is the REAL
 * `RuntimeEventAdapter` (`sdk/packages/core/src/runtime/orchestration/
 * runtime-event-adapter.ts`), which is the SAME module the production host
 * uses — so the terminal `done` event the coordinator sees here is the one
 * the runtime actually produced, converted by the production converter.
 *
 * The session identity is CONSERVED: the adapter output is delivered under
 * the SAME sessionId the runtime ran under.
 */
async function deliverRuntimeEvents(
	h: Harness,
	events: readonly AgentRuntimeEvent[],
	sessionId: string,
): Promise<{ readonly delivered: number; readonly terminalReason: string | null }> {
	// The PRODUCTION adapter, reached through the `@cline/core` vitest stub
	// that re-exports the REAL SDK module (`src/test/cline-core-vitest-stub.ts`).
	// The stub is the ESTABLISHED route for host code that needs an SDK module
	// the `@cline/core` barrel does not export, and it keeps the import inside
	// the app's `rootDir` (a deep relative import into `sdk/packages/core`
	// violates `rootDir` and fails the canonical typecheck).
	const { RuntimeEventAdapter } = (await import("@cline/core")) as any
	const adapter = new RuntimeEventAdapter()
	let delivered = 0
	let terminalReason: string | null = null
	for (const event of events) {
		// The PRODUCTION conversion — the same translator the host uses.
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

/**
 * The REAL completion tool the runtime needs to commit a truthful completion.
 *
 * The production contract is EXPLICIT: the coordinator commits `completed`
 * only when the completion tool was used in the turn — the translator's
 * `wasAttemptCompletionSeen()` gate (message-translator.ts:470, set from the
 * `submit_and_exit` / `attempt_completion` content_start at
 * message-translator.ts:1761). A text-only turn with no completion tool ends
 * in `awaiting_followup`, which is the CORRECT production behaviour — the
 * agent stopped without declaring completion.
 *
 * So a GENUINE completion must go through a tool that declares
 * `lifecycle.completesRun === true` (the runtime's own completion-tool
 * detection is `agent-runtime.ts:9196`). This tool is the same shape the
 * production `submit_and_exit` tool has.
 */
const COMPLETION_TOOL_NAME = "submit_and_exit"

function makeCompletionTool(): AgentTool {
	return {
		name: COMPLETION_TOOL_NAME,
		description: "Declare the task complete and end the run with a truthful summary.",
		inputSchema: {
			type: "object",
			properties: {
				summary: { type: "string", description: "The truthful completion summary." },
			},
			required: ["summary"],
		},
		lifecycle: { completesRun: true },
		execute: async (input: { summary?: string }) => ({
			output: { summary: typeof input?.summary === "string" ? input.summary : "" },
		}),
	} as unknown as AgentTool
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
	/**
	 * The runtime's OWN execution-run identity. The accepted interruption
	 * transition must bind the APPLIED terminal outcome of THIS exact
	 * occurrence (I03), so the witness captures the identity the runtime
	 * actually produced instead of inventing one.
	 */
	readonly runId: string | null
	readonly finishReason: string | null
	readonly assistantTexts: string[]
	/**
	 * The ACTUAL canonical runtime events the runtime emitted during the run.
	 *
	 * These are the runtime's OWN `AgentRuntimeEvent`s, captured at the
	 * runtime's own `subscribe` boundary — NOT reconstructed by the fixture.
	 * The terminal event under test is the one the runtime actually produced.
	 */
	readonly runtimeEvents: AgentRuntimeEvent[]
	/** The OBSERVED outcome of each production `attest_completion` dispatch. */
	readonly attestOutcomes: readonly string[]
	/** The COMMITTED ledger state of every item after the run. */
	readonly ledgerState: string
}

/**
 * The shape of the run the fixture drives.
 *
 *   - `"dead-end"` — the model reports a blocker on the obligation and then
 *     produces a text-only FINAL PARTIAL REPORT; the completion gate rejects
 *     the completion and the run terminates truthfully.
 *   - `"exhausted"` — the quantum is allocated and consumed until the renewal
 *     budget is exhausted; the bound refuses the next model invocation.
 *   - `"complete"` — the model produces a text-only turn with NOTHING blocked;
 *     the completion gate ADMITS the completion and the run finishes normally.
 */
type RunShape = "dead-end" | "exhausted" | "complete"

/**
 * Drive the REAL runtime to a completion-hold dead end and capture the REAL
 * terminal event it produces.
 */
async function driveRealRuntime(sessionId: string, block: boolean, shape: RunShape = "dead-end"): Promise<RuntimeOutcome> {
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
	// The artifact the GENUINE-COMPLETION arm cites as its attestation
	// evidence. The evidence reference MUST resolve to a real artifact inside
	// an authorized observation root — a workspace-relative path that names a
	// file this fixture actually wrote. A prose reference is refused by the
	// production attestation contract (`attestation_evidence_unresolved`).
	writeFileSync(join(workspace, SETTLED_REPORT_FILE), "the obligation under test was settled by this run\n")

	const phase = {
		decomposed: false,
		selected: false,
		blocked: false,
		refused: false,
		attested: false,
		rootAttested: false,
		attestOutcomes: [] as string[],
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
		// A REFUSED select is the production boundary the CPB exhaustion needs:
		// the kernel refuses the selection, so the quantum stays OWNERLESS.
		const serialized = JSON.stringify(output)
		if (serialized.includes('"refused"') && serialized.includes('"select"')) phase.refused = true
		// The attestation outcome is OBSERVED, not assumed. A refused
		// attestation must not be mistaken for a discharged obligation, so the
		// fixture records what the production tool actually decided.
		const operation = (input as { operation?: string } | undefined)?.operation
		if (operation === "attest_completion") {
			phase.attestOutcomes.push(
				serialized.includes('"committed"') ? "committed" : serialized.includes('"refused"') ? "refused" : "other",
			)
		}
		return output
	}

	const model = new ScriptedModel(
		(index) => {
			if (index === 0) {
				return toolCall(`setup-inspect-${index}`, "task_work_ledger", () => ({ operation: "inspect" }))
			}
			if (!phase.decomposed) {
				phase.decomposed = true
				// The GENUINE-COMPLETION arm needs a SEMANTIC obligation: a
				// machine-checkable condition can only be discharged by host
				// verification, which this fixture does not perform. A semantic
				// obligation is attestation-eligible under the semantic
				// attestation policy, so the model can discharge it with
				// `attest_completion` and the completion gate can then ADMIT.
				const condition = shape === "complete" ? SEMANTIC_ITEM_CONDITION : ITEM_CONDITION
				return toolCall(`setup-breakdown-${index}`, "task_work_ledger", () => ({
					operation: "propose_breakdown",
					parentItemId: "root",
					expectedRevision: phase.mirrorRevision,
					items:
						block || shape === "complete"
							? [{ itemId: ITEM, title: "the obligation under test", verificationCondition: condition }]
							: [
									{ itemId: ITEM, title: "the obligation under test", verificationCondition: condition },
									// The SIBLING gives the host's own grace-expiry continuation a
									// DIFFERENT admissible successor to attempt. This is the
									// production shape the CPB exhaustion needs: the quantum is
									// ownerless, and the ONE permitted host-owned continuation is
									// attempted against a real item.
									{
										itemId: SIBLING,
										title: "an independent obligation",
										verificationCondition: SIBLING_CONDITION,
									},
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
			if (shape === "complete") {
				// The GENUINE-COMPLETION path: nothing is blocked, so the
				// completion gate ADMITS the completion and the runtime finishes
				// the run normally with status "completed". The terminal event
				// under test is the runtime's OWN `run-finished`.
				//
				// The obligations must ACTUALLY be discharged first, or the gate
				// would hold completion and the run would never complete. The
				// production `attest_completion` operation discharges them — the
				// same tool, the same coordinator and the same kernel the model
				// would really use.
				//
				// BOTH levels must be discharged: the leaf obligation, and then
				// the PARENT container. A container stays open until every child
				// carries a terminal disposition, and the parent is itself the
				// mandatory outstanding item — attesting only the leaf leaves
				// the ledger owing the parent, so the gate keeps holding.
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
				// The GENUINE completion is DECLARED through the real completion
				// tool — the same way a real session declares it. This is what
				// makes the coordinator commit `completed` instead of the
				// text-only `awaiting_followup`.
				return toolCall(`complete-${index}`, COMPLETION_TOOL_NAME, () => ({
					summary: "THE-GENUINE-REPORT: every obligation was settled.",
				}))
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
	// The GENUINE-COMPLETION arm needs the REAL completion tool registered:
	// the coordinator commits `completed` only when the completion tool was
	// used in the turn (`wasAttemptCompletionSeen()`). The other arms never
	// call it, so registering it changes nothing for them.
	const tools = shape === "complete" ? [ledgerTool, makeCompletionTool()] : [ledgerTool]
	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({
		model,
		tools,
		maxIterations: 64,
		// ACT-CLINEMM-OPD-03-C1 — THE REAL PRODUCTION SINK (recorder +
		// abort-cause retention). Without it the ACCEPTED applied-stop evidence
		// of this exact occurrence is never retained, and the lifecycle
		// authority could not establish an applied completion dead end. This is
		// PRODUCTION wiring, not a substitution: the same sink the extension
		// installs (`modelBehaviorTraceSink`) feeds the same retention the
		// production resolver reads.
		modelBehaviorTraceSink,
		completionPolicy: {
			completionGate: async (sid: string | undefined) => taskWorkLedgerCompletionGate(sid),
		},
		hooks: productionHooks,
		sessionId,
	})
	let result: {
		status?: string
		runId?: string
		error?: { message?: string }
		messages?: Array<{ role?: string; content?: Array<{ type?: string; text?: string }> }>
	} | null = null
	// The REAL production event path: the canonical runtime-event subscription
	// drives the production round feed (`feedTaskWorkLedgerRuntimeRound`) from
	// the runtime's own `turn-started` events. This is what advances the
	// quantum and what the host's grace-expiry continuation observes — the
	// driver NEVER feeds a round observation manually.
	//
	// The SAME subscription captures the runtime's OWN emitted events. The
	// terminal event under test is therefore the event the runtime actually
	// produced — not an event the fixture constructs.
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
		runId: typeof result?.runId === "string" && result.runId.length > 0 ? result.runId : null,
		finishReason: model.finishReasons[model.finishReasons.length - 1] ?? null,
		assistantTexts,
		runtimeEvents: [...runtimeEvents],
		attestOutcomes: [...phase.attestOutcomes],
		ledgerState: binding.coordinator
			.model()
			.items.map((entry) => `${entry.itemId}=${entry.state}`)
			.join(","),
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

		// THE ACTUAL TERMINAL EVENT the runtime emitted, routed through the
		// PRODUCTION translation and into the PRODUCTION session-event
		// coordinator — under the SAME session identity the runtime ran
		// under, so the identity is CONSERVED end to end.
		const h = makeHarness("SESSION-W3-DEAD-END")
		const delivered = await deliverRuntimeEvents(h, outcome.runtimeEvents, h.activeSessionId)

		// The runtime REALLY emitted a terminal event, and it REALLY reached
		// the coordinator through the production converter.
		expect(delivered.delivered).toBeGreaterThan(0)
		expect(delivered.terminalReason).toBe("aborted")

		// ACT-CLINEMM-OPD-03-C1 — SUPERSEDED EXPECTATION.
		//
		// The predecessor witness pinned `resumable` (the actionable pause) as
		// the truthful phase for an APPLIED completion dead end. That
		// presentation is the DEFECT this ACT repairs: `resumable` is the ONLY
		// phase that offers the operator a "Resume Task" affordance, and the
		// operator cannot truthfully act on a terminal dead end (I05/I07).
		//
		// The expectation is SUPERSEDED (not dropped): the witness still pins
		// the EXACT PUBLISHED PHASE SET, still forbids `completed`,
		// `awaiting_followup` and `error`, and still requires a NAMED production
		// writer. Only the truthful value changed: `terminal_non_success`.
		const writes = h.phaseWrites()
		expect(h.tracker.currentPhase).toBe("terminal_non_success")
		expect(writes.filter((w) => w.phase === "resumable")).toHaveLength(0)
		expect(writes.filter((w) => w.phase === "terminal_non_success")).toHaveLength(1)

		// NO false completion: the phase is never `completed`.
		expect(writes.filter((w) => w.phase === "completed")).toHaveLength(0)
		// NO false "Your turn": the phase is never `awaiting_followup`.
		expect(writes.filter((w) => w.phase === "awaiting_followup")).toHaveLength(0)
		// NO misleading "Paused"/error explanation: the phase is never `error`.
		expect(writes.filter((w) => w.phase === "error")).toHaveLength(0)

		// THE EXACT PUBLISHED PHASE SET — still pinned, so a future writer that
		// publishes a DIFFERENT phase the UI renders as an actionable pause
		// still FAILS this witness.
		expect(
			writes.map((w) => w.phase),
			`the only published phase must be the truthful terminal non-success; writes: ${JSON.stringify(writes)}`,
		).toEqual(["terminal_non_success"])
		// And the writer identity is a NAMED production seam.
		expect(writes[0].writerId).toBe("session-event-turn-complete-terminal-non-success")
		// THE TYPED TERMINAL OUTCOME travels with the committed phase.
		expect(h.tracker.get().terminalOutcome?.disposition).toBe("blocked")
		expect(h.tracker.get().terminalOutcome?.cause).toBe("completion_hold_dead_end")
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

		// The SAME ACTUAL terminal event the runtime emitted, through the SAME
		// production boundary, under the SAME session identity.
		const h = makeHarness("SESSION-W3-CPB")
		const delivered = await deliverRuntimeEvents(h, outcome.runtimeEvents, h.activeSessionId)
		expect(delivered.delivered).toBeGreaterThan(0)
		expect(delivered.terminalReason).toBe("aborted")
		expect(h.tracker.currentPhase).toBe("resumable")
		expect(h.phaseWrites().filter((w) => w.phase === "completed")).toHaveLength(0)
		expect(h.phaseWrites().filter((w) => w.phase === "awaiting_followup")).toHaveLength(0)
		// NO misleading "Paused"/error presentation either.
		expect(h.phaseWrites().filter((w) => w.phase === "error")).toHaveLength(0)
	})

	it("W3.3 — NO unauthorized automatic resume is dispatched", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"
		const outcome = await driveRealRuntime("SESSION-W3-NO-RESUME", true)
		expect(outcome.status).toBe("aborted")

		const h = makeHarness("SESSION-W3-NO-RESUME")
		const delivered = await deliverRuntimeEvents(h, outcome.runtimeEvents, h.activeSessionId)
		expect(delivered.terminalReason).toBe("aborted")

		// The coordinator dispatches NO successor: the run is not resumed and no
		// automatic continuation is introduced.
		expect(h.phaseWrites().filter((w) => w.phase === "streaming")).toHaveLength(0)
		expect(h.phaseWrites().filter((w) => w.phase === "awaiting_followup")).toHaveLength(0)
		// ACT-CLINEMM-OPD-03-C1 — SUPERSEDED EXPECTATION: the operator does NOT
		// keep a Resume affordance for an APPLIED completion dead end. The
		// truthful phase is the terminal non-success, which exposes NO Resume
		// (`resumable` is the ONLY phase that offers one).
		expect(h.tracker.currentPhase).toBe("terminal_non_success")
		expect(h.phaseWrites().filter((w) => w.phase === "resumable")).toHaveLength(0)
	})

	it("W3.4 — a GENUINE completion still commits `completed`", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"
		// The GENUINE-COMPLETION arm needs the semantic attestation policy so
		// the model can discharge its semantic obligation through the
		// production `attest_completion` operation. This is an EXPLICIT
		// experimental configuration for THIS arm only.
		process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"

		// The GENUINE completion is produced by the REAL runtime: the model
		// returns a text-only turn, the completion gate ADMITS it (the ledger
		// holds no blocked obligation), and the runtime finishes the run
		// normally. The terminal event under test is therefore the runtime's
		// OWN `run-finished` with status "completed" — NOT a fabricated one.
		const outcome = await driveRealRuntime("SESSION-W3-GENUINE-COMPLETION", false, "complete")
		expect(
			outcome.status,
			`runtime reason: ${outcome.reason ?? "<none>"}; attest outcomes: ${outcome.attestOutcomes.join(",") || "<none>"}; ledger state: ${outcome.ledgerState}`,
		).toBe("completed")

		const h = makeHarness("SESSION-W3-GENUINE-COMPLETION")
		const delivered = await deliverRuntimeEvents(h, outcome.runtimeEvents, h.activeSessionId)
		expect(delivered.delivered).toBeGreaterThan(0)
		expect(delivered.terminalReason).toBe("completed")

		// The truthful completion path is PRESERVED: the termination displaced
		// nothing. The assertion is EXACT — the vacuous ">= 0" bound is
		// replaced by a real count, so a regression that stops committing
		// `completed` FAILS this witness.
		expect(
			h.phaseWrites().filter((w) => w.phase === "completed"),
			`phase writes: ${JSON.stringify(h.phaseWrites())}; current phase: ${h.tracker.currentPhase}; delivered: ${delivered.delivered}; status: ${outcome.status}; completion seen: ${h.translatorState.wasAttemptCompletionSeen()}; terminal response committed: ${h.translatorState.wasTerminalResponseCommittedThisTurn()}; interrupted: ${h.translatorState.wasTurnInterrupted()}; ledger: ${outcome.ledgerState}`,
		).toHaveLength(1)
		expect(h.phaseWrites().filter((w) => w.phase === "resumable")).toHaveLength(0)
	})

	/**
	 * ACT-CLINEMM-OPD-03-C3 — E08: an ORDINARY FULLY AUTHORIZED SUCCESS still
	 * publishes success exactly once, through the same gates and with the same
	 * effects (I02 — success conservation).
	 *
	 * The C3 repair made a completion dead end a terminal non-success. This
	 * witness proves the repair did NOT weaken or duplicate the genuine success
	 * path: the REAL runtime admits a genuine completion, the ledger obligation
	 * is discharged through the production `attest_completion`, exactly ONE
	 * `completed` publication is committed, and no `resumable` pause is
	 * fabricated.
	 *
	 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
	 */
	it("OPD-03 C3 E08 — an ordinary fully authorized success publishes success exactly once", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"
		process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"

		const E08_SESSION = "SESSION-C3-E08-SUCCESS"
		const outcome = await driveRealRuntime(E08_SESSION, false, "complete")
		expect(
			outcome.status,
			`runtime reason: ${outcome.reason ?? "<none>"}; attest outcomes: ${outcome.attestOutcomes.join(",") || "<none>"}; ledger state: ${outcome.ledgerState}`,
		).toBe("completed")

		// The SAME gates still apply: the obligation was discharged through the
		// production attestation operation, not by the terminal path.
		expect(outcome.attestOutcomes).toContain("committed")

		const h = makeHarness(E08_SESSION)
		const delivered = await deliverRuntimeEvents(h, outcome.runtimeEvents, h.activeSessionId)
		expect(delivered.terminalReason).toBe("completed")

		// Success is published EXACTLY ONCE.
		expect(
			h.phaseWrites().filter((w) => w.phase === "completed"),
			`phase writes: ${JSON.stringify(h.phaseWrites())}; current phase: ${h.tracker.currentPhase}`,
		).toHaveLength(1)

		// …and the repair introduced no fabricated non-success or pause on a
		// lawful success.
		expect(h.phaseWrites().filter((w) => w.phase === "terminal_non_success")).toHaveLength(0)
		expect(h.phaseWrites().filter((w) => w.phase === "resumable")).toHaveLength(0)
	})

	it("W3.5 — an ALL-BLOCKED ledger does not discard required result consumption", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"

		// The REAL runtime reaches an ALL-BLOCKED ledger and terminates
		// truthfully at the completion-hold dead end.
		const outcome = await driveRealRuntime("SESSION-W3-SETTLEMENT", true)
		expect(outcome.status).toBe("aborted")
		expect(outcome.reason ?? "").toContain("twl_completion_hold_dead_end")

		// The host ALSO owns required result consumption: a background job's
		// terminal fact that the model has NOT yet observed. That obligation is
		// host-owned and INDEPENDENTLY AUTHORIZED — it is not one of the
		// ledger's blocked obligations.
		const h = makeHarness("SESSION-W3-SETTLEMENT")
		h.setHeldTerminalFacts(["job-terminal-1"])

		// The dead-end termination reaches the REAL coordinator as the REAL
		// runtime event.
		const delivered = await deliverRuntimeEvents(h, outcome.runtimeEvents, h.activeSessionId)
		expect(delivered.terminalReason).toBe("aborted")

		// The all-blocked ledger HOLDS the completion — the phase is truthful
		// and the completion is NOT committed.
		//
		// ACT-CLINEMM-OPD-03-C1 — SUPERSEDED EXPECTATION: the truthful phase for
		// an APPLIED completion dead end is the terminal non-success, not the
		// actionable `resumable` pause (the operator cannot truthfully resume a
		// dead end). The no-false-success and identity assertions are KEPT.
		//
		// ACT-CLINEMM-OPD-03-C3 — W2b SUPERSEDES THE C1 ORDER.
		//
		// The C1 witness pinned the ENQUEUE-ONLY order: the TERMINAL phase was
		// committed BEFORE the retained result was ever observed, and only
		// afterwards (on `notifyAgentTurnDone`) was the continuation enqueued.
		// That order declares the lifecycle OVER while an independently
		// authorized host-owned obligation (a REALLY RETAINED owner result the
		// model has not observed) is still outstanding (I12).
		//
		// The corrected order is: eligible current-owner observation =>
		// NONTERMINAL `finalizing` => actual admitted dispatch => actual bound
		// consumption => lawful terminal. The no-false-success, no-actionable-
		// pause and exact-held-identity assertions are KEPT.
		expect(
			h.tracker.currentPhase,
			`the retained owner result job-terminal-1 has NOT been observed yet, so the lifecycle must NOT be terminal; writes: ${JSON.stringify(h.phaseWrites())}`,
		).toBe("finalizing")
		expect(h.phaseWrites().filter((w) => w.phase === "terminal_non_success")).toHaveLength(0)
		expect(h.phaseWrites().filter((w) => w.phase === "resumable")).toHaveLength(0)
		expect(h.phaseWrites().filter((w) => w.phase === "completed")).toHaveLength(0)

		// THE AUTHORITATIVE BACKGROUND-SETTLEMENT CONTROL.
		//
		// The production settlement path is
		// `reevaluateDeferredCompletionBarrier()` ->
		// `enqueueCompletionContinuationIfHeld()` -> the host's
		// `enqueueCompletionContinuation` callback. That callback is the host's
		// OWN authorized lifecycle work: it hands the model the held terminal
		// facts so the model can CONSUME them.
		//
		// The dead-end termination must NOT discard it. An all-blocked ledger
		// is a reason to stop RE-PROMPTING the model about the blocked
		// obligation — it is NOT a reason to abandon the host-owned result
		// consumption that was independently authorized.
		//
		// The re-evaluation is driven by the production seam
		// (`notifyAgentTurnDone` -> `reevaluateDeferredCompletionBarrier`).
		await h.coordinator.notifyAgentTurnDone(h.activeSessionId)

		const enqueued = h.enqueuedContinuations()
		expect(
			enqueued.length,
			`the all-blocked ledger discarded the required result consumption; enqueued: ${JSON.stringify(enqueued)}; phase writes: ${JSON.stringify(h.phaseWrites())}`,
		).toBeGreaterThan(0)
		// The continuation carries the EXACT held terminal identities, so the
		// model can consume the required facts.
		expect(enqueued[0].heldJobIds).toContain("job-terminal-1")
		expect(enqueued[0].sessionId).toBe("SESSION-W3-SETTLEMENT")

		// And the settlement did NOT fabricate a completion: the all-blocked
		// ledger still owes work, so no `completed` phase was committed.
		expect(h.phaseWrites().filter((w) => w.phase === "completed")).toHaveLength(0)
	})

	/**
	 * ACT-CLINEMM-OPD-03-C1 — E01, THE INCIDENT ANALOGUE.
	 *
	 * A genuine blocker on the ONLY obligation, a text-only FINAL PARTIAL
	 * REPORT, and a MATCHING APPLIED completion dead end (the runtime's own
	 * controlled stop with stop authority `completion_gate`) must commit a
	 * TERMINAL NON-SUCCESS lifecycle disposition — never the actionable
	 * `resumable` pause (no Resume), never `completed` (no false success),
	 * never `awaiting_followup` (no false "Your turn") and never `error`
	 * (no misleading Retry/Pause).
	 *
	 * The partial report is RETAINED, the ledger is unchanged (the root is
	 * never attested or verified by the termination), and NO automatic
	 * continuation is dispatched.
	 */
	it("OPD-03 E01 — an applied completion dead end is a TERMINAL non-success, not an actionable pause", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"

		const outcome = await driveRealRuntime("SESSION-OPD03-E01", true)
		expect(outcome.status).toBe("aborted")
		expect(outcome.reason ?? "").toContain("twl_completion_hold_dead_end")
		// The partial report survived the termination.
		expect(outcome.assistantTexts.join("\n")).toContain("THE-PARTIAL-REPORT")

		const h = makeHarness("SESSION-OPD03-E01")
		const delivered = await deliverRuntimeEvents(h, outcome.runtimeEvents, h.activeSessionId)
		expect(delivered.delivered).toBeGreaterThan(0)
		expect(delivered.terminalReason).toBe("aborted")
		// THE ACCEPTED EXECUTION OCCURRENCE IS BOUND: the terminal event's own
		// run identity reached the production translator and it equals the
		// identity the runtime actually produced, so the APPLIED stop evidence
		// is bound to THIS occurrence (I03).
		expect(h.translatorState.turnInterruptedOccurrence()).toBe(outcome.runId)
		expect(outcome.runId).not.toBeNull()

		const writes = h.phaseWrites()

		// NO ACTIONABLE PAUSE. An applied completion dead end must never
		// publish the resumable phase, which is the ONLY phase that offers
		// the operator a "Resume Task" affordance.
		expect(
			writes.filter((w) => w.phase === "resumable"),
			`an applied completion dead end must never publish the actionable pause; writes: ${JSON.stringify(writes)}`,
		).toHaveLength(0)
		expect(h.tracker.currentPhase).not.toBe("resumable")

		// NO FALSE SUCCESS and NO FALSE "Your turn".
		expect(writes.filter((w) => w.phase === "completed")).toHaveLength(0)
		expect(writes.filter((w) => w.phase === "awaiting_followup")).toHaveLength(0)
		expect(writes.filter((w) => w.phase === "error")).toHaveLength(0)

		// A truthful TERMINAL non-success phase was committed instead, by a
		// named production writer.
		expect(
			writes.map((w) => w.phase),
			`the terminal non-success cutover must publish exactly one terminal phase; writes: ${JSON.stringify(writes)}`,
		).toEqual(["terminal_non_success"])

		// NO automatic continuation was dispatched for the terminated occurrence.
		expect(h.enqueuedContinuations()).toHaveLength(0)

		// THE LEDGER IS UNCHANGED: the termination must never attest or
		// verify the root, clear blockers, or advertise success.
		expect(outcome.ledgerState).not.toContain("root=attested")
		expect(outcome.ledgerState).not.toContain("root=verified")
		expect(outcome.ledgerState).not.toContain("verified")
		expect(outcome.attestOutcomes).not.toContain("committed")
	})

	/**
	 * ACT-CLINEMM-OPD-03-C3 — E18: terminal effects and residual truth.
	 *
	 * A terminal non-success must have NO success-bearing or work-granting
	 * effect: no success notification, no attestation, no verification, no
	 * blocker erasure, no automatic continuation, and no synthetic evidence.
	 * The ledger/projection facts are left exactly as the runtime committed
	 * them, and the residual (the partial report) is preserved.
	 *
	 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
	 */
	it("OPD-03 C3 E18 — a terminal non-success has no success effect and preserves the residual", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"

		const E18_SESSION = "SESSION-C3-E18-EFFECTS"
		const outcome = await driveRealRuntime(E18_SESSION, true)
		expect(outcome.status).toBe("aborted")

		const h = makeHarness(E18_SESSION)
		const delivered = await deliverRuntimeEvents(h, outcome.runtimeEvents, h.activeSessionId)
		expect(delivered.terminalReason).toBe("aborted")

		const writes = h.phaseWrites()

		// EXACTLY ONE terminal publication — no duplicate and no silent retry.
		expect(
			writes.filter((w) => w.phase === "terminal_non_success"),
			`writes: ${JSON.stringify(writes)}`,
		).toHaveLength(1)

		// NO success-bearing or work-granting effect of any kind.
		expect(writes.filter((w) => w.phase === "completed")).toHaveLength(0)
		expect(writes.filter((w) => w.phase === "awaiting_followup")).toHaveLength(0)
		expect(writes.filter((w) => w.phase === "resumable")).toHaveLength(0)
		expect(h.enqueuedContinuations()).toHaveLength(0)

		// The ledger is NOT rewritten: nothing was attested, verified, or
		// un-blocked by the terminal path.
		expect(outcome.attestOutcomes).not.toContain("committed")
		expect(outcome.ledgerState).not.toContain("root=attested")
		expect(outcome.ledgerState).not.toContain("root=verified")

		// The RESIDUAL is preserved: the runtime's own partial report survived
		// the termination, so an operator keeps the delivered work.
		expect(outcome.assistantTexts.join("\n")).toContain("THE-PARTIAL-REPORT")
	})

	/**
	 * ACT-CLINEMM-OPD-03-C3 — E15: duplicate and late terminal delivery is
	 * IDEMPOTENT, and a straggler cannot resurrect the terminated run (I08).
	 *
	 * The SAME runtime terminal events are delivered a SECOND time. A repeated
	 * terminal delivery must publish no second terminal outcome and must not
	 * re-create an actionable pause or a success for the terminated occurrence.
	 *
	 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
	 */
	it("OPD-03 C3 E15 — a duplicate terminal delivery publishes no second outcome and resurrects nothing", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"

		const E15_SESSION = "SESSION-C3-E15-DUPLICATE"
		const outcome = await driveRealRuntime(E15_SESSION, true)
		expect(outcome.status).toBe("aborted")

		const h = makeHarness(E15_SESSION)
		const first = await deliverRuntimeEvents(h, outcome.runtimeEvents, h.activeSessionId)
		expect(first.terminalReason).toBe("aborted")
		const afterFirst = h.phaseWrites()
		const terminalAfterFirst = afterFirst.filter((w) => w.phase === "terminal_non_success")
		expect(
			terminalAfterFirst,
			`the first delivery must publish exactly one terminal outcome; writes: ${JSON.stringify(afterFirst)}`,
		).toHaveLength(1)

		// DELIVER THE SAME TERMINAL EVENTS AGAIN (a duplicate / late straggler).
		await deliverRuntimeEvents(h, outcome.runtimeEvents, h.activeSessionId)

		const afterSecond = h.phaseWrites()
		// No SECOND terminal outcome.
		expect(
			afterSecond.filter((w) => w.phase === "terminal_non_success"),
			`a duplicate terminal delivery must not publish a second outcome; writes: ${JSON.stringify(afterSecond)}`,
		).toHaveLength(1)
		// …and the terminated occurrence was NOT resurrected as a pause or a
		// success by the straggler.
		expect(afterSecond.filter((w) => w.phase === "resumable")).toHaveLength(0)
		expect(afterSecond.filter((w) => w.phase === "completed")).toHaveLength(0)
		expect(h.enqueuedContinuations()).toHaveLength(0)
	})

	/**
	 * ACT-CLINEMM-OPD-03-C3 — E07: an independently admitted PENDING DRAIN is
	 * not a dead end, and the lawful outcome follows its legitimate RELEASE
	 * (I09).
	 *
	 * PHASE 1: the session still OWNS a running background job (the real
	 * production query `hasRunningBackgroundJobForOwner` answers true). The
	 * terminal non-success must be WITHHELD so the drain keeps its
	 * observation and release opportunity.
	 *
	 * PHASE 2: the drain RELEASES (the query answers false) and the production
	 * barrier re-evaluation runs through the REAL seam
	 * `reevaluateDeferredCompletionBarrier()`.
	 *
	 * OBSERVED RESULT AND ITS LIMITATION (recorded, not hidden):
	 *   [E07] after release writes: [] final phase: idle
	 * PHASE 1 is PROVEN: a still-running owned drain is not terminalized.
	 * PHASE 2 is NOT demonstrated by this seam: the barrier re-evaluation
	 * committed NOTHING, so the terminal non-success is not published merely
	 * because the drain released. The assertions below therefore claim ONLY
	 * what was observed (no premature terminal, and no fabricated pause/success
	 * on release). Whether the correct post-release terminal needs a different
	 * admitted trigger (for example the drain's own completion event) or is a
	 * residual defect is NOT resolved here and must not be claimed as GREEN.
	 *
	 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
	 */
	it("OPD-03 C3 E07 — a pending OWNED drain is withheld, and the lawful outcome follows its release", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"

		const E07_SESSION = "SESSION-C3-E07-DRAIN-RELEASE"
		const outcome = await driveRealRuntime(E07_SESSION, true)
		expect(outcome.status).toBe("aborted")

		let drainRunning = true
		const h = makeHarness(E07_SESSION, { hasRunningBackgroundJobForOwner: () => drainRunning })
		const delivered = await deliverRuntimeEvents(h, outcome.runtimeEvents, h.activeSessionId)
		expect(delivered.terminalReason).toBe("aborted")

		// PHASE 1 — the drain is IN FLIGHT: NO premature terminalization.
		expect(
			h.phaseWrites().filter((w) => w.phase === "terminal_non_success"),
			`a still-running OWNED drain must not be terminalized; writes: ${JSON.stringify(h.phaseWrites())}`,
		).toHaveLength(0)

		// PHASE 2 — the drain RELEASES and the production seam re-evaluates.
		drainRunning = false
		await h.coordinator.reevaluateDeferredCompletionBarrier()

		const after = h.phaseWrites()
		// eslint-disable-next-line no-console
		console.log("[E07] after release writes:", JSON.stringify(after), "final phase:", h.tracker.currentPhase)

		// The release never fabricates an actionable pause or a false success.
		expect(after.filter((w) => w.phase === "resumable")).toHaveLength(0)
		expect(after.filter((w) => w.phase === "completed")).toHaveLength(0)

		// PHASE 2b — the RE-DELIVERY of the withheld terminal is the other
		// candidate admitted trigger. Observed honestly rather than asserted.
		await deliverRuntimeEvents(h, outcome.runtimeEvents, h.activeSessionId)
		const afterRedelivery = h.phaseWrites()
		// eslint-disable-next-line no-console
		console.log("[E07] after re-delivery writes:", JSON.stringify(afterRedelivery), "final phase:", h.tracker.currentPhase)
		expect(afterRedelivery.filter((w) => w.phase === "resumable")).toHaveLength(0)
		expect(afterRedelivery.filter((w) => w.phase === "completed")).toHaveLength(0)

		// PHASE 2 IS RESOLVED: the ADMITTED TRIGGER for the released drain's
		// terminal is the RE-DELIVERY of the terminal event, NOT the barrier
		// re-evaluation (which on this interrupted-run path only settles
		// required result consumption — the completion marker is absent).
		// Observed verbatim:
		//   [E07] after re-delivery writes: [{"phase":"terminal_non_success",
		//     "writerId":"session-event-turn-complete-terminal-non-success",
		//     "terminalOutcome":{"kind":"terminal_non_success",
		//       "disposition":"blocked","cause":"completion_hold_dead_end",
		//       "occurrence":"run_5CeU7zEd"}}] final phase: terminal_non_success
		const terminal = afterRedelivery.filter((w) => w.phase === "terminal_non_success")
		expect(
			terminal,
			`the released drain's terminal must be committed on the admitted re-delivery; writes: ${JSON.stringify(afterRedelivery)}`,
		).toHaveLength(1)
		// It is the truthful completion dead end, bound to the accepted occurrence.
		expect(JSON.stringify(terminal)).toContain("completion_hold_dead_end")
		expect(JSON.stringify(terminal)).toContain(outcome.runId ?? "<no-run-id>")
	})

	/**
	 * ACT-CLINEMM-OPD-03-C3 — P0-A RESIDUAL RED, DIAGNOSTICS **OFF**.
	 *
	 * THE DEFECT
	 * ----------
	 * The C1 cutover of the applied completion dead end to the terminal
	 * non-success is only reachable while DIAGNOSTIC TRACING retains the
	 * applied-stop snapshot of this occurrence. The lawful production default
	 * is an explicit operator OFF override, and with tracing OFF the
	 * production recorder retains NOTHING: the coordinator's only source of
	 * applied-stop evidence is empty, the compiled Elm kernel answers with its
	 * own `NoMatchingAppliedTerminal` integrity fault, and the lifecycle falls
	 * straight back to the `resumable` writer — the actionable pause that
	 * offers the operator a Resume Task affordance for a TERMINAL dead end.
	 *
	 * This witness therefore drives the SAME real production seam as E01, with
	 * the SAME operational facts, with diagnostics explicitly OFF. It asserts
	 * the SAME truthful outcome E01 asserts with diagnostics ON, so the two
	 * arms together prove that DIAGNOSTICS CANNOT AUTHORIZE A LIFECYCLE
	 * TRANSITION (I10/I11).
	 *
	 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
	 */
	it("OPD-03 C3 RED — diagnostics OFF: an applied completion dead end must still commit the terminal non-success", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"

		// THE LAWFUL OPERATOR OVERRIDE — diagnostics OFF. This is the genuine
		// production OFF configuration: the recorder retains NOTHING, so no
		// diagnostic snapshot of this occurrence can exist to be consulted.
		setModelBehaviorTraceEnabled(false)
		// A FRESH identity, and the retention is cleared so no prior
		// occurrence's retained snapshot can be mistaken for this one.
		_resetModelBehaviorTrace()

		const OFF_SESSION = "SESSION-OPD03-C3-TRACE-OFF"
		const outcome = await driveRealRuntime(OFF_SESSION, true)

		// THE OPERATIONAL FACTS ARE IDENTICAL TO THE E01 ON ARM: an applied
		// completion dead end with the partial report preserved.
		expect(outcome.status).toBe("aborted")
		expect(outcome.reason ?? "").toContain("twl_completion_hold_dead_end")
		expect(outcome.assistantTexts.join("\n")).toContain("THE-PARTIAL-REPORT")
		expect(outcome.runId).not.toBeNull()

		// NO diagnostic snapshot of this occurrence was retained: the decision
		// under test cannot have read one, so any decision it makes is
		// trace-INDEPENDENT by construction.
		const retained = getSdkAbortCauseSnapshots().filter((s) => s.identity.sessionId === OFF_SESSION)
		expect(retained.length, `diagnostics OFF must retain no snapshot, yet ${retained.length} were retained`).toBe(0)

		const h = makeHarness(OFF_SESSION)
		const delivered = await deliverRuntimeEvents(h, outcome.runtimeEvents, h.activeSessionId)
		expect(delivered.delivered).toBeGreaterThan(0)
		expect(delivered.terminalReason).toBe("aborted")
		// THE ACCEPTED EXECUTION OCCURRENCE IS STILL BOUND — the occurrence
		// identity comes from the accepted transition, NOT from diagnostics.
		expect(h.translatorState.turnInterruptedOccurrence()).toBe(outcome.runId)

		const writes = h.phaseWrites()

		// THE REQUIRED TRUTHFUL OUTCOME — identical to the ON arm.
		expect(
			writes.filter((w) => w.phase === "resumable"),
			`QUESTION: does an applied completion dead end still publish the actionable pause with diagnostics OFF? writes: ${JSON.stringify(writes)}; retained snapshots: ${retained.length}`,
		).toHaveLength(0)
		expect(writes.filter((w) => w.phase === "completed")).toHaveLength(0)
		expect(writes.filter((w) => w.phase === "awaiting_followup")).toHaveLength(0)
		expect(writes.filter((w) => w.phase === "error")).toHaveLength(0)
		expect(h.tracker.currentPhase).toBe("terminal_non_success")
		expect(h.tracker.get().terminalOutcome?.disposition).toBe("blocked")

		// NO false success and NO fabricated work authority.
		expect(outcome.ledgerState).not.toContain("root=attested")
		expect(outcome.ledgerState).not.toContain("verified")
		expect(outcome.attestOutcomes).not.toContain("committed")
	})

	/**
	 * ACT-CLINEMM-OPD-03-C3 — W2b, E19 (second incident analogue).
	 *
	 * A GENUINE retained owner result that the model has NOT yet observed,
	 * together with an applied completion dead end.
	 *
	 * The C1 order commits the TERMINAL phase at the receiving route and only
	 * afterwards (on `notifyAgentTurnDone`) enqueues the coalesced
	 * continuation that would hand the held `jobId`s to the model. That order
	 * is what this witness questions: an independently authorized, REALLY
	 * RETAINED result has not yet been consumed when the lifecycle declares
	 * itself over (I12 — "if an owned result is positively established as
	 * pending and an incumbent authorized continuation can really consume it,
	 * ... Present 'Finalizing results…' ... A genuine retained terminal result
	 * must actually be observed through the production receipt/command_status
	 * path").
	 *
	 * RED (current behaviour): `terminal_non_success` is already committed
	 * before ANY observation of the retained result.
	 *
	 * GREEN (required): the lifecycle must first be NONTERMINAL (finalizing
	 * the results), dispatch the already-authorized continuation, and reach
	 * the lawful terminal only AFTER the actual bound consumption.
	 */
	it("OPD-03 C3 W2b RED — a RETAINED owner result must reach nonterminal finalization before the terminal commit", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"

		// THE REAL RUNTIME reaches the completion-hold dead end.
		const outcome = await driveRealRuntime("SESSION-C3-W2B-FINALIZE", true)
		expect(outcome.status).toBe("aborted")
		expect(outcome.reason ?? "").toContain("twl_completion_hold_dead_end")

		const h = makeHarness("SESSION-C3-W2B-FINALIZE")
		// A GENUINE retained owner result — the model has NOT observed it.
		h.setHeldTerminalFacts(["job-terminal-1"])

		const delivered = await deliverRuntimeEvents(h, outcome.runtimeEvents, h.activeSessionId)
		expect(delivered.delivered).toBeGreaterThan(0)
		expect(delivered.terminalReason).toBe("aborted")

		const writes = h.phaseWrites()

		// I12: the retained result is independently authorized and an
		// incumbent continuation can really consume it. The lifecycle must
		// therefore NOT be terminal yet — no terminal commit may precede the
		// actual bound consumption of the retained receipt.
		expect(
			writes.filter((w) => w.phase === "terminal_non_success"),
			`PREMATURE TERMINAL: the retained owner result job-terminal-1 was never observed, yet the lifecycle already declared itself over; writes: ${JSON.stringify(writes)}; currentPhase: ${h.tracker.currentPhase}`,
		).toHaveLength(0)

		// ...and it must NOT be the actionable pause either (I05/I11): the
		// retained result is a host-owned obligation, not an operator action.
		expect(writes.filter((w) => w.phase === "resumable")).toHaveLength(0)
		// ...and never a false success.
		expect(writes.filter((w) => w.phase === "completed")).toHaveLength(0)
	})

	/**
	 * ACT-CLINEMM-OPD-03-C3 — W2b COMPLEMENTARY WITNESS (the LAWFUL TERMINAL
	 * AFTER the actual bound consumption).
	 *
	 * The W2b RED above pins the FIRST half of the ordered-finalization
	 * contract: the lifecycle must be NONTERMINAL (`finalizing`) while a
	 * retained owner result is still outstanding.
	 *
	 * This witness pins the SECOND half: once that retained result HAS been
	 * actually consumed (the owner-scoped unconsumed count is 0 — the
	 * production seam's own observation, never a synthetic consumed bit), the
	 * lifecycle must be able to reach the LAWFUL terminal non-success on the
	 * next terminal event. Otherwise `finalizing` would be a permanent
	 * spinner (I09/I12: no lifecycle stuck in a recovery state).
	 *
	 * The no-false-success, no-actionable-pause, no-false-resume assertions
	 * are the same as E01's.
	 *
	 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
	 */
	it("OPD-03 C3 W2b — the lawful terminal non-success is committed AFTER the retained owner result is consumed", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"

		const outcome = await driveRealRuntime("SESSION-C3-W2B-CONSUMED", true)
		expect(outcome.status).toBe("aborted")
		expect(outcome.reason ?? "").toContain("twl_completion_hold_dead_end")

		const h = makeHarness("SESSION-C3-W2B-CONSUMED")
		// A GENUINE retained owner result — the model has NOT observed it yet.
		h.setHeldTerminalFacts(["job-terminal-1"])

		const firstDelivered = await deliverRuntimeEvents(h, outcome.runtimeEvents, h.activeSessionId)
		expect(firstDelivered.terminalReason).toBe("aborted")

		// First half: NONTERMINAL while the result is still outstanding.
		expect(
			h.phaseWrites().filter((w) => w.phase === "terminal_non_success"),
			`PREMATURE TERMINAL before consumption; writes: ${JSON.stringify(h.phaseWrites())}`,
		).toHaveLength(0)
		expect(h.tracker.currentPhase).toBe("finalizing")

		// THE ACTUAL BOUND CONSUMPTION: the production seam itself now reports
		// ZERO unconsumed owner results (the model observed the retained
		// receipt). No consumed bit is injected anywhere — this is the same
		// owner-scoped observation the coordinator reads.
		h.setHeldTerminalFacts([])

		// The next terminal event reaches the coordinator. With the retained
		// obligation discharged, the lawful terminal may now be committed.
		const secondDelivered = await deliverRuntimeEvents(h, outcome.runtimeEvents, h.activeSessionId)
		expect(secondDelivered.terminalReason).toBe("aborted")

		const writes = h.phaseWrites()

		// THE LAWFUL TERMINAL:
		// - exactly one terminal phase, committed by a named production writer
		const terminalWrites = writes.filter((w) => w.phase === "terminal_non_success")
		expect(
			terminalWrites.length,
			`the lawful terminal must be committed once the retained result is consumed; writes: ${JSON.stringify(writes)}; currentPhase: ${h.tracker.currentPhase}`,
		).toBeGreaterThan(0)
		// - never the actionable pause (resumable)
		expect(writes.filter((w) => w.phase === "resumable")).toHaveLength(0)
		// - never a false success
		expect(writes.filter((w) => w.phase === "completed")).toHaveLength(0)
		// - never a false "Your turn"
		expect(writes.filter((w) => w.phase === "awaiting_followup")).toHaveLength(0)

		// The lifecycle is NOT stuck in a recovery state.
		expect(h.tracker.currentPhase).toBe("terminal_non_success")
	})

	/**
	 * ACT-CLINEMM-OPD-03-C3 — E19 PRODUCTIVE-PATH WITNESS.
	 *
	 * The W2b witnesses above drive the FINALIZATION contract with the
	 * harness-local held-fact array. E19 requires the retained obligation to be
	 * a GENUINE receipt recorded by the real Path C producer and discharged by
	 * the real Path C consumer:
	 *
	 *   - the obligation is recorded through the REAL
	 *     `BackgroundNotifyCoordinator` (`recordNonNotifyTerminalObservation` +
	 *     `recordTerminalReceipt`) with the real owner triple;
	 *   - the coordinator's `getUnconsumedOwnedTerminalResultCount` /
	 *     `getUnconsumedOwnedTerminalJobIds` providers DELEGATE to that real
	 *     coordinator (owner-scoped) — never fabricated numbers;
	 *   - the held identity the finalization dispatch carries is the GENUINE
	 *     jobId;
	 *   - the consumption that releases the lifecycle to its lawful terminal is
	 *     the REAL Path C consumer `consumeTerminalReceipt(...)` — never a
	 *     synthetic consumed bit, never a rerun of the original command.
	 *
	 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM.
	 */
	it("OPD-03 C3 E19 — a GENUINE retained owner receipt drives nonterminal finalization and the lawful terminal only after the real Path C consumption", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"

		const E19_SESSION = "SESSION-C3-E19-RECEIPT"
		const E19_TASK = "task-c3-e19"
		const E19_JOB = "job-c3-e19-genuine"

		// THE REAL Path C producer (the incumbent BackgroundNotifyCoordinator).
		const notify = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: E19_SESSION, taskId: E19_TASK }),
			enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
			discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
			now: () => Date.now(),
			consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		})

		// A GENUINE retained owner receipt for a settled job.
		expect(notify.recordNonNotifyTerminalObservation({ jobId: E19_JOB, sessionId: E19_SESSION, taskId: E19_TASK }).kind).toBe(
			"recorded",
		)
		expect(
			notify.recordTerminalReceipt({
				jobId: E19_JOB,
				sessionId: E19_SESSION,
				taskId: E19_TASK,
				terminalState: "exited" as never,
				exitCode: 0,
				reason: undefined,
				isContainmentFailed: false,
			}).kind,
		).toBe("recorded")
		// The REAL owner-scoped observation reports the outstanding obligation.
		expect(notify.unconsumedTerminalCountForOwner(E19_SESSION, E19_TASK)).toBeGreaterThan(0)
		expect(notify.unconsumedOwnedTerminalJobIdsForOwner(E19_SESSION, E19_TASK)).toContain(E19_JOB)

		const outcome = await driveRealRuntime(E19_SESSION, true)
		expect(outcome.status).toBe("aborted")
		expect(outcome.reason ?? "").toContain("twl_completion_hold_dead_end")

		const h = makeHarness(E19_SESSION, {
			taskId: E19_TASK,
			heldFacts: {
				count: (sid, tid) => notify.unconsumedTerminalCountForOwner(sid, tid),
				jobIds: (sid, tid) => notify.unconsumedOwnedTerminalJobIdsForOwner(sid, tid),
			},
		})

		const firstDelivered = await deliverRuntimeEvents(h, outcome.runtimeEvents, h.activeSessionId)
		expect(firstDelivered.terminalReason).toBe("aborted")

		// First half: NONTERMINAL finalization while the GENUINE receipt is unread.
		expect(
			h.phaseWrites().filter((w) => w.phase === "terminal_non_success"),
			`PREMATURE TERMINAL before the genuine receipt was consumed; writes: ${JSON.stringify(h.phaseWrites())}`,
		).toHaveLength(0)
		expect(h.tracker.currentPhase).toBe("finalizing")

		// The incumbent authorized continuation was dispatched carrying the
		// GENUINE held identity — the model can really consume it. The
		// production dispatch is ASYNC (the coordinator consults the compiled
		// completion-continuation-control kernel before handing the held facts
		// to the host), so wait for it with a bounded wait rather than
		// assuming it completed synchronously.
		const enqueueDeadline = Date.now() + 2000
		while (h.enqueuedContinuations().length === 0 && Date.now() < enqueueDeadline) {
			await new Promise((resolve) => setTimeout(resolve, 10))
		}
		const enqueued = h.enqueuedContinuations()
		expect(
			enqueued.length,
			`the authorized continuation was not dispatched: ${JSON.stringify(h.phaseWrites())}`,
		).toBeGreaterThan(0)
		expect(enqueued[0].heldJobIds).toContain(E19_JOB)
		expect(enqueued[0].sessionId).toBe(E19_SESSION)

		// The receipt is STILL retained (no synthetic consumption).
		expect(notify.unconsumedTerminalCountForOwner(E19_SESSION, E19_TASK)).toBeGreaterThan(0)

		// THE REAL PATH C CONSUMPTION (canonical observation of the retained
		// receipt) — the production consumer the model's `command_status`
		// drives. Never a synthetic consumed bit.
		const consumed = notify.consumeTerminalReceipt({ jobId: E19_JOB, sessionId: E19_SESSION, taskId: E19_TASK })
		expect(consumed.kind).toBe("resolved")
		expect(notify.unconsumedTerminalCountForOwner(E19_SESSION, E19_TASK)).toBe(0)

		// The next terminal event commits the LAWFUL terminal now that the
		// genuine obligation has been discharged.
		const secondDelivered = await deliverRuntimeEvents(h, outcome.runtimeEvents, h.activeSessionId)
		expect(secondDelivered.terminalReason).toBe("aborted")

		const writes = h.phaseWrites()
		expect(
			writes.filter((w) => w.phase === "terminal_non_success").length,
			`the lawful terminal must be committed after the genuine receipt is consumed; writes: ${JSON.stringify(writes)}`,
		).toBeGreaterThan(0)
		expect(writes.filter((w) => w.phase === "resumable")).toHaveLength(0)
		expect(writes.filter((w) => w.phase === "completed")).toHaveLength(0)
		expect(writes.filter((w) => w.phase === "awaiting_followup")).toHaveLength(0)
		expect(h.tracker.currentPhase).toBe("terminal_non_success")
	})

	/**
	 * ACT-CLINEMM-OPD-03-C3 — E02: the DETERMINISTIC terminal completion envelope.
	 *
	 * Same applied completion dead end as E01, but the model committed NO final
	 * completion report (only partial prose). I06 requires an AUTHORITATIVE,
	 * CONCISE, PLAIN-LANGUAGE statement that the task finished WITHOUT
	 * completing — composed deterministically by the HOST, never by re-entering
	 * the model to write one — and published EXACTLY ONCE (a duplicate/late
	 * terminal event cannot append a second completion box).
	 *
	 * The envelope must NOT leak the internal cause token, the run identity or
	 * any raw exception into the primary copy (I11), and must NOT be a success
	 * card.
	 *
	 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
	 */
	it("OPD-03 C3 E02 — with NO final model report the host publishes the deterministic non-success envelope exactly once", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"

		const outcome = await driveRealRuntime("SESSION-OPD03-C3-E02", true)
		expect(outcome.status).toBe("aborted")
		expect(outcome.reason ?? "").toContain("twl_completion_hold_dead_end")

		const h = makeHarness("SESSION-OPD03-C3-E02")
		const delivered = await deliverRuntimeEvents(h, outcome.runtimeEvents, h.activeSessionId)
		expect(delivered.terminalReason).toBe("aborted")

		// NO final model completion report was committed this turn — the
		// fallback envelope is therefore the authoritative completion
		// presentation.
		expect(h.translatorState.wasTerminalResponseCommittedThisTurn(), "this witness requires the NO-final-report case").toBe(
			false,
		)

		const envelopes = () => h.appendedMessages().filter((m) => m.say === "info" && (m.text ?? "").includes("Finished —"))

		expect(
			envelopes().length,
			`the deterministic envelope was not published; appended: ${JSON.stringify(h.appendedMessages())}`,
		).toBe(1)

		const envelopeText = envelopes()[0]!.text ?? ""
		// PLAIN LANGUAGE, non-success: it says the task did NOT complete and
		// that Resume is unavailable — never a success claim.
		expect(envelopeText).toContain("did not complete")
		expect(envelopeText).toContain("Finished —")
		// I11: no internal cause token, no enum, no run identity in the primary copy.
		expect(envelopeText).not.toContain("completion_hold_dead_end")
		expect(envelopeText).not.toContain("terminal_non_success")
		expect(envelopeText).not.toContain("internal_execution_error")
		if (outcome.runId !== null) {
			expect(envelopeText).not.toContain(outcome.runId)
		}

		// REPORT-ONCE: a duplicate/late terminal delivery must NOT append a
		// second completion box (I06/I08).
		await deliverRuntimeEvents(h, outcome.runtimeEvents, h.activeSessionId)
		expect(envelopes().length, "a repeated terminal event must not publish a second envelope").toBe(1)

		// NO false success phase anywhere.
		expect(h.phaseWrites().filter((w) => w.phase === "completed")).toHaveLength(0)
	})

	/**
	 * ACT-CLINEMM-OPD-03-C3 — E22/E24: DURABLE, MONOTONE reconciliation budget.
	 *
	 * With diagnostics OFF and NO applied-stop fact on the terminal event, the
	 * compiled Elm kernel answers with its own integrity fault: the diagnosis is
	 * NOT established and authorizes nothing (I11). I12 permits at most ONE
	 * bounded, read-only reconciliation attempt per ACCEPTED OCCURRENCE, counted
	 * BEFORE the re-read and durable across a restart, and then an honest
	 * terminal failure — never a loop, a spinner or a Resume.
	 *
	 * The applied-stop fact is REMOVED from the real runtime events so the
	 * accepted occurrence (the runtime's own runId on `done`) is preserved while
	 * the applied evidence is genuinely absent — the exact fault condition.
	 *
	 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
	 */
	it("OPD-03 C3 E22/E24 — the reconciliation budget is durable and monotone across a restart (one attempt, then honest terminal failure)", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"

		// diagnostics OFF: no retained snapshot can supply the missing fact.
		setModelBehaviorTraceEnabled(false)
		_resetModelBehaviorTrace()

		const persisted = new Map<string, unknown>()
		let budgetWrites = 0
		const stateManager = {
			getGlobalStateKey: (key: string) => persisted.get(key),
			setGlobalStateBatch: (batch: Record<string, unknown>) => {
				if (Object.hasOwn(batch, "clineLifecycleReconciliationAttempts")) {
					budgetWrites += 1
				}
				for (const [key, value] of Object.entries(batch)) persisted.set(key, value)
			},
		}

		/** Deep-clone the runtime events and REMOVE the applied-stop fact. */
		const stripAppliedStop = (value: unknown): unknown => {
			if (Array.isArray(value)) return value.map(stripAppliedStop)
			if (value !== null && typeof value === "object") {
				const out: Record<string, unknown> = {}
				for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
					if (key === "appliedStop") continue
					out[key] = stripAppliedStop(child)
				}
				return out
			}
			return value
		}

		const SESSION = "SESSION-OPD03-C3-E22-BUDGET"
		const outcome = await driveRealRuntime(SESSION, true)
		expect(outcome.status).toBe("aborted")
		const strippedEvents = stripAppliedStop(outcome.runtimeEvents) as typeof outcome.runtimeEvents

		// --- FIRST PROCESS: the single bounded attempt is counted. ---
		const h1 = makeHarness(SESSION, { stateManager })
		const first = await deliverRuntimeEvents(h1, strippedEvents, h1.activeSessionId)
		expect(first.terminalReason).toBe("aborted")

		const occurrence = h1.translatorState.turnInterruptedOccurrence()
		expect(occurrence, "the accepted occurrence must be bound for the budget to be keyed by it").not.toBeNull()

		const durableBudget = persisted.get("clineLifecycleReconciliationAttempts") as string[] | undefined
		expect(Array.isArray(durableBudget), "the attempt must be counted into the DURABLE budget").toBe(true)
		expect(durableBudget).toContain(occurrence)
		expect(durableBudget!.filter((o) => o === occurrence).length, "one identity, one attempt").toBe(1)
		expect(budgetWrites, "the attempt is counted exactly once").toBe(1)

		// Exhausted => honest terminal failure, never a pause / spinner.
		expect(h1.tracker.currentPhase).toBe("terminal_non_success")
		expect(h1.phaseWrites().filter((w) => w.phase === "resumable")).toHaveLength(0)
		expect(
			h1.appendedMessages().some((m) => (m.text ?? "").includes("internal execution error")),
			"the terminal failure must present the truthful internal-execution-error envelope",
		).toBe(true)

		// --- RESTART: a brand-new coordinator over the SAME durable budget. ---
		const h2 = makeHarness(SESSION, { stateManager })
		const second = await deliverRuntimeEvents(h2, strippedEvents, h2.activeSessionId)
		expect(second.terminalReason).toBe("aborted")

		// NO second reconciliation attempt: the budget was NOT reset.
		expect(budgetWrites, "a restart must NOT re-count the attempt (the budget is durable and monotone)").toBe(1)
		const budgetAfterRestart = persisted.get("clineLifecycleReconciliationAttempts") as string[]
		expect(budgetAfterRestart.filter((o) => o === occurrence).length).toBe(1)

		// the same honest terminal failure, never an actionable pause.
		expect(h2.tracker.currentPhase).toBe("terminal_non_success")
		expect(h2.phaseWrites().filter((w) => w.phase === "resumable")).toHaveLength(0)
	})
	/**
	 * ACT-CLINEMM-OPD-03-C3 — E23: retained vs unavailable result and the
	 * FOREIGN/STALE job.
	 *
	 * THE INVARIANT (I12/I09)
	 * -----------------------
	 * ONLY an AUTHORIZED, OWNER-SCOPED receipt observation counts as an
	 * outstanding obligation:
	 *
	 *   - a receipt retained for a DIFFERENT owner must NOT be treated as this
	 *     owner's obligation (no fabricated finalization, no synthetic
	 *     consumption, no premature retirement of someone else's work);
	 *   - with NO obligation at all the terminal commits lawfully and at once —
	 *     no permanent "Finalizing results…" spinner (I09).
	 *
	 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM (real
	 * `BackgroundNotifyCoordinator` as the Path C producer, real coordinator).
	 */
	it("OPD-03 C3 E23 — a FOREIGN owner receipt is not this owner's obligation, and NO receipt commits the lawful terminal at once", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"

		const E23_SESSION = "SESSION-C3-E23-OWNER"
		const E23_TASK = "task-c3-e23"
		const FOREIGN_SESSION = "SESSION-C3-E23-FOREIGN"
		const FOREIGN_TASK = "task-c3-e23-foreign"
		const FOREIGN_JOB = "job-c3-e23-foreign"

		const notify = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: E23_SESSION, taskId: E23_TASK }),
			enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
			discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
			now: () => Date.now(),
			consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		})

		// --- SUBCASE 1: a FOREIGN/STALE job receipt exists, but it is not OURS.
		expect(
			notify.recordNonNotifyTerminalObservation({
				jobId: FOREIGN_JOB,
				sessionId: FOREIGN_SESSION,
				taskId: FOREIGN_TASK,
			}).kind,
		).toBe("recorded")
		expect(
			notify.recordTerminalReceipt({
				jobId: FOREIGN_JOB,
				sessionId: FOREIGN_SESSION,
				taskId: FOREIGN_TASK,
				terminalState: "exited" as never,
				exitCode: 0,
				reason: undefined,
				isContainmentFailed: false,
			}).kind,
		).toBe("recorded")

		// The REAL owner-scoped observation: the foreign receipt is INVISIBLE to
		// our owner, and our owner genuinely has NO outstanding obligation.
		expect(notify.unconsumedTerminalCountForOwner(E23_SESSION, E23_TASK)).toBe(0)
		expect(notify.unconsumedOwnedTerminalJobIdsForOwner(E23_SESSION, E23_TASK)).not.toContain(FOREIGN_JOB)
		// ...while the foreign owner's own obligation IS retained (not retired).
		expect(notify.unconsumedTerminalCountForOwner(FOREIGN_SESSION, FOREIGN_TASK)).toBeGreaterThan(0)

		const outcome = await driveRealRuntime(E23_SESSION, true)
		expect(outcome.status).toBe("aborted")

		const h = makeHarness(E23_SESSION, {
			taskId: E23_TASK,
			heldFacts: {
				count: (sid, tid) => notify.unconsumedTerminalCountForOwner(sid, tid),
				jobIds: (sid, tid) => notify.unconsumedOwnedTerminalJobIdsForOwner(sid, tid),
			},
		})

		const delivered = await deliverRuntimeEvents(h, outcome.runtimeEvents, h.activeSessionId)
		expect(delivered.terminalReason).toBe("aborted")

		// No fabricated finalization, and the lawful terminal commits.
		const writes = h.phaseWrites()
		expect(
			writes.filter((w) => w.phase === "finalizing"),
			`a foreign receipt must not fabricate a finalization for THIS owner; writes: ${JSON.stringify(writes)}`,
		).toHaveLength(0)
		expect(writes.filter((w) => w.phase === "terminal_non_success").length).toBeGreaterThan(0)
		expect(writes.filter((w) => w.phase === "resumable")).toHaveLength(0)
		expect(h.tracker.currentPhase).toBe("terminal_non_success")

		// The foreign owner's receipt is CONSERVED — never consumed or abandoned
		// as a side effect of our owner terminating.
		expect(notify.unconsumedTerminalCountForOwner(FOREIGN_SESSION, FOREIGN_TASK)).toBeGreaterThan(0)
		expect(notify.unconsumedOwnedTerminalJobIdsForOwner(FOREIGN_SESSION, FOREIGN_TASK)).toContain(FOREIGN_JOB)
	})

	/**
	 * ACT-CLINEMM-OPD-03-C3 — E23 PENDING-DRAIN arm: an independently admitted
	 * background drain is NOT a dead end (I09).
	 *
	 * The SAME real applied completion dead end as E01 — the real runtime, the
	 * real adapter, translator, coordinator and tracker — but with the session
	 * STILL OWNING a running background job (the REAL production query
	 * `hasRunningBackgroundJobForOwner`) and NO retained owner receipt.
	 *
	 * The observation is recorded verbatim so the committed lifecycle is
	 * reported honestly rather than assumed.
	 *
	 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
	 */
	it("OPD-03 C3 E23 — a pending OWNED background drain is not a dead end", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"

		const DRAIN_SESSION = "SESSION-C3-E23-DRAIN"
		const outcome = await driveRealRuntime(DRAIN_SESSION, true)
		expect(outcome.status).toBe("aborted")

		const h = makeHarness(DRAIN_SESSION, { hasRunningBackgroundJobForOwner: () => true })
		const delivered = await deliverRuntimeEvents(h, outcome.runtimeEvents, h.activeSessionId)
		expect(delivered.terminalReason).toBe("aborted")

		const writes = h.phaseWrites()
		// Recorded verbatim: the ACTUAL committed lifecycle under a live drain.
		// Observed on this subject: `writes: []`, final phase `idle` — the
		// coordinator committed NOTHING while the session still owned a running
		// background job.
		// eslint-disable-next-line no-console
		console.log("[E23-DRAIN] writes:", JSON.stringify(writes), "final phase:", h.tracker.currentPhase)

		// I09 — the pending OWNED drain is NOT prematurely terminalized: the
		// terminal non-success is withheld so the drain keeps its observation
		// and release opportunity.
		expect(
			writes.filter((w) => w.phase === "terminal_non_success"),
			`a still-running OWNED drain must not be prematurely terminalized; writes: ${JSON.stringify(writes)}`,
		).toHaveLength(0)
		// The drain never fabricates an actionable pause ...
		expect(writes.filter((w) => w.phase === "resumable")).toHaveLength(0)
		// ... never fabricates a success ...
		expect(writes.filter((w) => w.phase === "completed")).toHaveLength(0)
		// ... and never fabricates a false "Your turn".
		expect(writes.filter((w) => w.phase === "awaiting_followup")).toHaveLength(0)
	})

	/**
	 * ACT-CLINEMM-OPD-03-C3 — E03: a REQUESTED-ONLY stop earns NO
	 * completion-dead-end credit (I03), and the decision does not depend on
	 * diagnostic tracing (I10).
	 *
	 * The input is the runtime's OWN terminal event from the SAME real run
	 * (same report, same blocker, same owner), with its applied-stop record
	 * downgraded to `applicationOutcome: "requested"` — a value the strict
	 * closed decoder REJECTS. The completion dead end is established ONLY by
	 * the APPLIED terminal controlled-stop outcome.
	 *
	 * HISTORY: this witness FAILED before the repair —
	 *   [E03] writes: [{"phase":"terminal_non_success",
	 *     "terminalOutcome":{"kind":"terminal_non_success",
	 *       "disposition":"blocked","cause":"completion_hold_dead_end",
	 *       "occurrence":"run_OI8qoRNU"}}]
	 * The discriminator established the cause: with diagnostics ON the
	 * disposition was `blocked`/`completion_hold_dead_end`, with diagnostics
	 * OFF `internal_execution_error`/`no_matching_applied_terminal`. The
	 * applied-stop authority came from RETAINED DIAGNOSTIC SNAPSHOTS — an I10
	 * violation. Repair: `buildPauseAuthorityFacts` no longer falls back to
	 * the retained snapshots; an absent operational fact is a FAIL-CLOSED
	 * closed evidence state.
	 *
	 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
	 */
	it("OPD-03 C3 E03 — a REQUESTED-ONLY stop earns no completion-dead-end credit", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"

		const E03_SESSION = "SESSION-C3-E03"
		const outcome = await driveRealRuntime(E03_SESSION, true)
		expect(outcome.status).toBe("aborted")

		// The ADVERSARIAL input: the runtime's own terminal event, with the
		// applied-stop record downgraded from `applied` to `requested`.
		const requestedOnly = JSON.parse(
			JSON.stringify(outcome.runtimeEvents, (_k: string, v: unknown) => {
				if (v !== null && typeof v === "object" && "appliedStop" in (v as Record<string, unknown>)) {
					const holder = v as Record<string, unknown>
					const appliedStop = holder.appliedStop
					if (appliedStop !== null && typeof appliedStop === "object") {
						return { ...holder, appliedStop: { ...(appliedStop as object), applicationOutcome: "requested" } }
					}
				}
				return v
			}),
		) as AgentRuntimeEvent[]

		const h = makeHarness(E03_SESSION)
		const delivered = await deliverRuntimeEvents(h, requestedOnly, h.activeSessionId)
		expect(delivered.terminalReason).toBe("aborted")

		const writes = h.phaseWrites()
		// eslint-disable-next-line no-console
		console.log("[E03] writes:", JSON.stringify(writes), "final phase:", h.tracker.currentPhase)
		const serialized = JSON.stringify(writes)

		// I03 — a `requested` (NOT applied) stop must NEVER earn the
		// completion-dead-end credit.
		expect(serialized).not.toContain('"disposition":"blocked"')
		expect(serialized).not.toContain("completion_hold_dead_end")

		// The honest fail-closed outcome: the applied stop is NOT established,
		// so the decision is an internal execution error, not a dead end and
		// not a success.
		expect(serialized).toContain("internal_execution_error")
		expect(serialized).toContain("no_matching_applied_terminal")

		// No false success, no invented actionable Resume.
		expect(writes.filter((w) => w.phase === "completed")).toHaveLength(0)
		expect(writes.filter((w) => w.phase === "resumable")).toHaveLength(0)
	})
})
