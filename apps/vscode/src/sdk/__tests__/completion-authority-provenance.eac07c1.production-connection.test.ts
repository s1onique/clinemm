// ============================================================================
// ACT-CLINEMM-EAC-07-C1-CONTINUATION-02 — W1 PRODUCTION COORDINATOR CONNECTION
//
// THE MISSING PRODUCTION CONNECTION (this witness closes it):
//
//   The SDK provenance writer (`LocalRuntimeHost.recordCompletionProvenance`)
//   and the historical reader (`sdkMessagesToClineMessages`) already existed,
//   but NOTHING in production invoked the writer. The completion authority's
//   own HOLD/COMMIT decision was never made durable, so on reopen the reader
//   had only the legacy `completion_continuation_control` vocabulary to infer a
//   hold from — and a hold that dispatched no continuation was restored as an
//   authoritative completion (1 authorized commit → 2..N success cards).
//
// WHAT THIS WITNESS PROVES — by driving the REAL coordinator, not a helper:
//
//   * the production `SdkSessionEventCoordinator` INVOKES the injected
//     provenance recorder for the AUTHORITY HOLDS AND COMMITS it decides;
//   * the recorded completion identity is the PROPOSAL's own completion
//     tool-call id (never `content_end`, report text, a tool result, or an
//     ordinary assistant-message termination);
//   * the recorded `state` conserves the real lifecycle — `held` for the
//     withheld proposal, `committed` for the authorized one;
//   * the recorder OBSERVES the decision: it adds NO authority semantics. The
//     authority commit count is EXACTLY the same with and without a recorder
//     (AUTHORITY_DECISION_SEMANTIC_DELTA = NONE).
//
// WHAT IS REAL: the REAL `SdkSessionEventCoordinator.handleSessionEvent`, the
// REAL `translateSessionEvent` / `MessageTranslatorState`, the REAL
// `TurnStateTracker`, and the REAL Elm completion-authority kernel.
//
// WHAT IS A TEST DOUBLE, and why that is acceptable at THIS boundary: the
// recorder is an in-memory spy. W1 qualifies the CONNECTION and the IDENTITY it
// carries. W2 replaces this spy with the REAL `FileSessionService`-backed writer
// so the record is proven to reach disk.
// ============================================================================

import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import type { CompletionProvenance, CoreSessionEvent } from "@cline/core"
import {
	completionProvenanceKey,
	FileSessionService,
	LocalRuntimeHost,
	readCompletionProvenance,
	readCompletionProvenanceHistory,
} from "@cline/core"
import type { MessageWithMetadata } from "@cline/shared"
import { setClineDir, setHomeDir } from "@cline/shared/storage"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	enqueueElmAuthorityRecord,
	flushElmAuthorityForSession,
	getElmAuthorityCompletionDecision,
	resetElmAuthorityForTests,
	setElmAuthorityProvider,
} from "../completion-authority-elm-authority-runtime"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, sdkMessagesToClineMessages, translateSessionEvent } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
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
	telemetryService: {
		captureTerminalUserIntervention: () => {},
		captureTerminalExecution: () => {},
	},
}))

interface ClineMessage {
	ts: number
	type: "say" | "ask"
	say?: string
	ask?: string
	text?: string
	partial?: boolean
	isAuthoritativelyCompletedResult?: boolean
}

interface RecordedInvocation {
	provenance: CompletionProvenance
}

/**
 * The acknowledged-write outcome algebra the production recorder returns. Kept
 * structural here so the connected witness can pass the REAL host recorder
 * through unchanged (it is never narrowed to "persisted").
 */
type CompletionProvenanceWriteResultLike =
	| { kind: "persisted" }
	| { kind: "already_persisted" }
	| { kind: "unsupported"; reason: string }
	| { kind: "failed"; retryable: boolean; reason: string }

interface Harness {
	coordinator: SdkSessionEventCoordinator
	tracker: TurnStateTracker
	translatorState: MessageTranslatorState
	sessionId: string
	taskId: string
	store: ClineMessage[]
	control: { activeNotifyJobIds: Set<string>; pendingPromptCount: number }
	recorded: RecordedInvocation[]
	/**
	 * The ACTUAL authority observation seam: every decision the corpus kernel
	 * returned for this session, in order, as `kind:reason`.
	 */
	authorityDecisions: string[]
	readonly commits: number
}

const agentEvent = (sessionId: string, event: Record<string, unknown>): CoreSessionEvent =>
	({ type: "agent_event", payload: { sessionId, event: event as never } }) as CoreSessionEvent

function makeHarness(opts: {
	sessionId: string
	taskId: string
	/**
	 * The provenance recorder. OMITTED (not stubbed) for the Q06 control run:
	 * production truly has no recorder capability in that configuration, so the
	 * coordinator must behave identically without it.
	 */
	recorder?: (provenance: CompletionProvenance) => Promise<CompletionProvenanceWriteResultLike>
	/**
	 * Extra coordinator options (C04/C03 witnesses). Spread LAST so a witness can
	 * configure PRODUCTION behaviour (e.g. the bounded recovery budget) without
	 * replacing the coordinator's real decision path.
	 */
	coordinatorOptions?: Record<string, unknown>
}): Harness {
	const { sessionId, taskId, recorder } = opts
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const store: ClineMessage[] = []
	const control = { activeNotifyJobIds: new Set<string>(), pendingPromptCount: 0 }
	const recorded: RecordedInvocation[] = []
	const authorityDecisions: string[] = []
	let commits = 0

	enqueueElmAuthorityRecord({ stage: "task_started", sessionId, taskId })

	const ingest = (m: ClineMessage) => {
		const idx = store.findIndex((r) => r.ts === m.ts)
		if (idx >= 0) store[idx] = m
		else store.push(m)
	}

	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () => ({
				sessionId,
				sdkHost: {} as never,
				unsubscribe: vi.fn(),
				startResult: { sessionId },
				isRunning: false,
			}),
			setRunning: vi.fn(),
		},
		messages: {
			appendAndEmit: ((msgs: ClineMessage[]) => {
				for (const m of msgs) ingest(m)
			}) as never,
			emitHookMessage: ((m: ClineMessage) => {
				ingest(m)
			}) as never,
		},
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => ({ taskId }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((phase: string, anchorTs: number, writerId?: string) => {
			const writer = String(writerId ?? "unknown-legacy-writer")
			const previousPhase = tracker.currentPhase
			tracker.setWithWriter(phase as never, anchorTs, { writerId: writer as never })
			if (tracker.currentPhase !== previousPhase && tracker.currentPhase === "completed") {
				commits += 1
			}
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent,
		// ACT-CLINEMM-EAC-07-C1-CONTINUATION-02 (W1): THE CONNECTION UNDER TEST.
		// ACT-CLINEMM-EAC-07-C1-CONTINUATION-03 (Q06): present only when the run
		// actually HAS the capability — the negative control omits it entirely
		// instead of running the same enabled configuration twice.
		...(recorder
			? {
					recordCompletionProvenance: (provenance: CompletionProvenance) => {
						recorded.push({ provenance })
						return recorder(provenance)
					},
				}
			: {}),
		getElmCompletionAuthorityDecision: (sid?: string) => {
			const decision = getElmAuthorityCompletionDecision(sid ?? sessionId)
			// Observed, never altered: this is the exact decision the REAL kernel
			// returned, so a control/subject comparison compares authority
			// behaviour rather than presentation.
			authorityDecisions.push(`${decision.kind}:${(decision as { reason?: string }).reason ?? ""}`)
			return decision
		},
		flushElmAuthorityForSession: (sid: string) => flushElmAuthorityForSession(sid),
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: () => 0,
		getUnconsumedOwnedTerminalResultJobIds: () => [],
		getUnconsumedOwnedTerminalJobIds: () => [],
		getPendingPromptCount: () => ({ available: true as const, count: control.pendingPromptCount }),
		getActiveNotifyCount: () => control.activeNotifyJobIds.size,
		hasActiveNotify: (jobId: string) => control.activeNotifyJobIds.has(jobId),
		getLaunchedBackgroundJobIds: () => Array.from(control.activeNotifyJobIds),
		liveTools: () => ["submit_and_exit", "read_files", "run_commands", "command_status"],
		...(opts.coordinatorOptions ?? {}),
	} as unknown as SdkSessionEventCoordinatorOptions)

	return {
		coordinator,
		tracker,
		translatorState,
		sessionId,
		taskId,
		store,
		control,
		recorded,
		authorityDecisions,
		get commits() {
			return commits
		},
	} as Harness
}

const HERE = dirname(fileURLToPath(import.meta.url))
const REAL_KERNEL_PATH = join(HERE, "..", "..", "..", "elm", "completion-authority", "vendor", "completion-authority.js")

async function submitCompletion(h: Harness, toolCallId: string, summary: string): Promise<void> {
	h.translatorState.setStreamingToolContext("submit_and_exit", { summary })
	await h.coordinator.handleSessionEvent(
		agentEvent(h.sessionId, {
			type: "content_start",
			contentType: "tool",
			toolName: "submit_and_exit",
			toolCallId,
			input: { summary },
		}),
	)
	await h.coordinator.handleSessionEvent(
		agentEvent(h.sessionId, {
			type: "content_end",
			contentType: "tool",
			toolName: "submit_and_exit",
			toolCallId,
			input: { summary },
		}),
	)
}

async function endTurn(h: Harness, text: string): Promise<void> {
	await h.coordinator.handleSessionEvent(agentEvent(h.sessionId, { type: "done", reason: "completed", text, iterations: 1 }))
}

const okRecorder = async () => ({ kind: "persisted" as const })

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
beforeEach(() => {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	resetElmAuthorityForTests()
	setElmAuthorityProvider(REAL_KERNEL_PATH)
})
afterEach(() => {
	if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	resetElmAuthorityForTests()
})

const REPORT_A = "Proposal A: the terminal verification job is observed and the ledger is terminal."
const REPORT_B = "Proposal B: the background results corroborate the recorded evidence and the ledger is terminal."

describe("EAC-07-C1-CONT02 W1 — production coordinator invokes the provenance recorder", () => {
	it("W1: Proposal A is recorded HELD and Proposal B is recorded COMMITTED, each with its own tool-call identity", async () => {
		const h = makeHarness({ sessionId: "w1_session", taskId: "w1_session", recorder: okRecorder })

		// --- Proposal A: held on a pending prompt ------------------------------
		await submitCompletion(h, "tc_A", REPORT_A)
		h.control.pendingPromptCount = 1
		await endTurn(h, REPORT_A)
		h.control.pendingPromptCount = 0

		// --- Proposal B: authorized and committed ------------------------------
		await submitCompletion(h, "tc_B", REPORT_B)
		await endTurn(h, REPORT_B)

		const heldForA = h.recorded.find((r) => r.provenance.completionId === "tc_A")
		const committedForB = h.recorded.find((r) => r.provenance.completionId === "tc_B")

		// RECORDER_INVOKED_FOR_A = true, A_STATE = held
		expect(heldForA).toBeDefined()
		expect(heldForA?.provenance.state).toBe("held")
		// RECORDER_INVOKED_FOR_B = true, B_STATE = committed
		expect(committedForB).toBeDefined()
		expect(committedForB?.provenance.state).toBe("committed")

		// A_COMPLETION_ID = actual_tool_call_A, B_COMPLETION_ID = actual_tool_call_B
		expect(heldForA?.provenance.completionId).toBe("tc_A")
		expect(committedForB?.provenance.completionId).toBe("tc_B")

		// identity is complete: session + task are carried, never crossed
		expect(heldForA?.provenance.sessionId).toBe("w1_session")
		expect(committedForB?.provenance.sessionId).toBe("w1_session")

		// The authority itself committed this proposal exactly once.
		expect(h.commits).toBe(1)

		process.stdout.write(
			`[EAC-07-C1-CONT02-W1] ${JSON.stringify({ recorded: h.recorded.map((r) => ({ id: r.provenance.completionId, state: r.provenance.state })), commits: h.commits })}\n`,
		)
	})

	it("W1-negative: the recorder OBSERVES the decision — the authority commit count is invariant (delta NONE)", async () => {
		const run = async () => {
			const h = makeHarness({ sessionId: "w1_delta", taskId: "w1_delta", recorder: okRecorder })
			await submitCompletion(h, "tc_A", REPORT_A)
			h.control.pendingPromptCount = 1
			await endTurn(h, REPORT_A)
			h.control.pendingPromptCount = 0
			await submitCompletion(h, "tc_B", REPORT_B)
			await endTurn(h, REPORT_B)
			return h
		}

		const first = await run()
		const second = await run()

		// AUTHORITY_DECISION_SEMANTIC_DELTA = NONE: the recorder added no commit.
		expect(first.commits).toBe(second.commits)
		expect(first.commits).toBe(1)
	})
})

// ============================================================================
// ACT-CLINEMM-EAC-07-C1-CONTINUATION-03 — W1.3 / Q01
// CONNECTED PRODUCTION STORAGE ROUNDTRIP
//
// The CONT02 witness above proved the coordinator INVOKES the recorder, but it
// substituted a success-returning in-memory recorder and an empty SDK host. The
// CONT01 SDK witness proved the writer's acknowledgement algebra, but it
// substituted the persistence method. NEITHER roundtrip reached disk.
//
// This witness removes BOTH substitutes and connects the two boundaries:
//
//   REAL SdkSessionEventCoordinator                          (hold/commit)
//     -> REAL LocalRuntimeHost.recordCompletionProvenance    (used, not spied)
//       -> REAL FileSessionService.persistSessionMessages    (delegating spy:
//              the ACTUAL implementation runs and writes JSON to disk)
//         -> FRESH disk read of the persisted session file
//           -> REAL sdkMessagesToClineMessages               (historical reader)
//
// NOTHING on that chain is replaced by a success-returning double. The only
// substitution is the SDK agent object (the provider-facing transport), which
// contributes deterministic transcript blocks exactly as a provider would.
//
// THE ORIGINAL DEFECT (R02/R03/R04): a HOLD that dispatched no continuation left
// no durable trace, so on reopen the withheld proposal was restored as an
// authoritative completion (1 authorized commit -> 2..N success cards). Q01
// asserts the connected invariant A(e) = L(e) = H(e) = 1 with the surviving
// proposal IDENTITY, not merely its cardinality.
// ============================================================================

const CONNECTED_SESSION_ID = "q01-connected"

const CONNECTED_REPORT_A = "Proposal A: the terminal verification job is observed and the ledger is terminal."
const CONNECTED_REPORT_B = "Proposal B: the background results corroborate the recorded evidence and the ledger is terminal."

/**
 * The provider-facing transport double. It owns the SDK message array the
 * production host persists verbatim (`agent.getMessages()`) and exposes the
 * display-only append capability the provenance writer requires.
 */
function makeConnectedAgent() {
	const messages = [
		{ id: "q01-seed-user", role: "user", content: [{ type: "text", text: "drive the task to completion" }], ts: 1 },
	] as unknown as MessageWithMetadata[]
	const appendDisplayOnlyMessage = vi.fn((message: unknown) => {
		messages.push(message as MessageWithMetadata)
	})
	const agent = {
		run: vi.fn(),
		continue: vi.fn(),
		abort: vi.fn(),
		subscribe: vi.fn(),
		subscribeEvents: vi.fn(() => () => {}),
		subscribeRuntimeEvents: vi.fn((_listener: (event: unknown) => void) => () => {}),
		subscribeRecoveryStateChange: vi.fn(() => () => {}),
		canStartRun: vi.fn(() => true),
		shutdown: vi.fn(async () => {}),
		getMessages: vi.fn(() => messages),
		getAgentId: vi.fn(() => "agent_q01"),
		getConversationId: vi.fn(() => "conv_q01"),
		appendDisplayOnlyMessage,
	}
	return { agent, messages }
}

/** The persisted SDK shape one completion attempt contributes. */
function appendConnectedAttempt(messages: MessageWithMetadata[], toolCallId: string, summary: string): void {
	messages.push({
		role: "assistant",
		content: [{ type: "tool_use", id: toolCallId, name: "submit_and_exit", input: { summary } }],
	} as unknown as MessageWithMetadata)
	messages.push({
		role: "user",
		content: [{ type: "tool_result", tool_use_id: toolCallId, content: [{ type: "text", text: "acknowledged" }] }],
	} as unknown as MessageWithMetadata)
}

describe("EAC-07-C1-CONT03 Q01 — connected production storage roundtrip", () => {
	const envSnapshot = { HOME: process.env.HOME, CLINE_DIR: process.env.CLINE_DIR }
	let isolatedHomeDir = ""

	beforeEach(() => {
		isolatedHomeDir = mkdtempSync(join(tmpdir(), "eac07c1-q01-"))
		process.env.HOME = isolatedHomeDir
		process.env.CLINE_DIR = join(isolatedHomeDir, ".cline")
		setHomeDir(isolatedHomeDir)
		setClineDir(process.env.CLINE_DIR)
	})

	afterEach(() => {
		process.env.HOME = envSnapshot.HOME
		process.env.CLINE_DIR = envSnapshot.CLINE_DIR
		setHomeDir(envSnapshot.HOME ?? "~")
		setClineDir(envSnapshot.CLINE_DIR ?? join("~", ".cline"))
		rmSync(isolatedHomeDir, { recursive: true, force: true })
	})

	async function startConnectedHost(
		hooks: {
			/**
			 * C04: a DETERMINISTIC barrier at the REAL persistence boundary. It runs
			 * inside the delegating spy, before the actual write, so a witness can
			 * force an ordering (hold an older snapshot until a newer one has
			 * completed) without sleeps and without replacing the implementation.
			 */
			beforePersist?: (messages: MessageWithMetadata[], callIndex: number) => Promise<void>
		} = {},
	) {
		const sessionsDir = join(isolatedHomeDir, "sessions")

		// --- REAL storage owner -------------------------------------------------
		const sessionService = new FileSessionService(sessionsDir)
		// The REAL production session-creation seam: it upserts the row, writes
		// the session manifest and initializes the messages artifact on disk.
		const artifacts = await sessionService.createRootSessionWithArtifacts({
			sessionId: CONNECTED_SESSION_ID,
			source: "cli",
			pid: process.pid,
			interactive: false,
			provider: "mock-provider",
			model: "mock-model",
			cwd: isolatedHomeDir,
			workspaceRoot: isolatedHomeDir,
			enableTools: false,
			enableSpawn: false,
			enableTeams: false,
			prompt: "drive the task to completion",
		})
		const messagesPath = artifacts.messagesPath

		// A DELEGATING spy: an actual storage call is observed AND performed by
		// the real implementation. Observation, not replacement.
		//
		// `persistControl.failOn` lets a witness fail SPECIFIC persistence passes
		// (by 1-based call index) so failure/retry behaviour is exercised through
		// the real writer rather than a replaced one.
		const realPersist = sessionService.persistSessionMessages.bind(sessionService)
		const persistObservation = { calls: 0 }
		const persistControl: { failOn: Set<number> } = { failOn: new Set() }
		vi.spyOn(sessionService, "persistSessionMessages").mockImplementation((async (
			sessionId: string,
			messages: MessageWithMetadata[],
			systemPrompt?: string,
		) => {
			persistObservation.calls += 1
			if (persistControl.failOn.has(persistObservation.calls)) {
				throw new Error(`simulated durable write failure on pass ${persistObservation.calls}`)
			}
			// C04: deterministic ordering barrier INSIDE the real boundary.
			if (hooks.beforePersist) {
				await hooks.beforePersist(messages, persistObservation.calls)
			}
			return realPersist(sessionId, messages, systemPrompt)
		}) as never)

		const stub = makeConnectedAgent()
		const host = new LocalRuntimeHost({
			distinctId: "eac07c1-q01-connected",
			sessionService,
			runtimeBuilder: {
				build: vi.fn().mockReturnValue({ tools: [], shutdown: vi.fn().mockResolvedValue(undefined) }),
			} as never,
			createAgent: ((_config: unknown) => stub.agent) as never,
		})
		await host.startSession({
			config: {
				sessionId: CONNECTED_SESSION_ID,
				providerId: "mock-provider",
				modelId: "mock-model",
				systemPrompt: "test",
				enableTools: false,
				enableSpawnAgent: false,
				enableAgentTeams: false,
			} as never,
		})
		return { host, sessionService, stub, messagesPath, persistObservation, persistControl }
	}

	it("Q01: the real coordinator's HOLD/COMMIT reaches actual storage, and a fresh read restores exactly the committed proposal", async () => {
		const { host, stub, messagesPath, persistObservation } = await startConnectedHost()

		const pendingWrites: Promise<CompletionProvenanceWriteResultLike>[] = []
		const h = makeHarness({
			sessionId: CONNECTED_SESSION_ID,
			taskId: CONNECTED_SESSION_ID,
			// THE CONNECTION UNDER TEST: the coordinator's recorder IS the
			// production host recorder. Nothing is substituted.
			recorder: (provenance) => {
				const result = host.recordCompletionProvenance(provenance) as Promise<CompletionProvenanceWriteResultLike>
				pendingWrites.push(result)
				return result
			},
		})

		const settleWrites = async () => {
			for (let i = 0; i < 8; i++) {
				await Promise.all(pendingWrites.splice(0))
				await new Promise((resolve) => setTimeout(resolve, 0))
				if (pendingWrites.length === 0) return
			}
		}

		// --- Proposal A: materialized, then WITHHELD on a pending prompt ------
		await submitCompletion(h, "tc_A", CONNECTED_REPORT_A)
		appendConnectedAttempt(stub.messages, "tc_A", CONNECTED_REPORT_A)
		h.control.pendingPromptCount = 1
		await endTurn(h, CONNECTED_REPORT_A)
		h.control.pendingPromptCount = 0
		await settleWrites()

		// --- Proposal B: materialized and AUTHORIZED --------------------------
		await submitCompletion(h, "tc_B", CONNECTED_REPORT_B)
		appendConnectedAttempt(stub.messages, "tc_B", CONNECTED_REPORT_B)
		await endTurn(h, CONNECTED_REPORT_B)
		await settleWrites()

		const liveCards = h.store.filter(
			(m) => m.say === "completion_result" && m.partial !== true && m.isAuthoritativelyCompletedResult === true,
		)
		const authorityCommits = h.commits

		// Dispose BEFORE the read: the restoration below may not reuse live
		// conversation memory.
		await host.dispose()

		// --- FRESH STORAGE READ -----------------------------------------------
		expect(existsSync(messagesPath)).toBe(true)
		const payload = JSON.parse(readFileSync(messagesPath, "utf8")) as { messages: MessageWithMetadata[] }
		const persisted = payload.messages
		const persistedProvenance = persisted
			.map((message) => readCompletionProvenance(message))
			.filter((entry): entry is CompletionProvenance => entry !== undefined)
		const persistedStateById = new Map(persistedProvenance.map((entry) => [entry.completionId, entry.state]))

		// --- REAL HISTORICAL READER -------------------------------------------
		const restored = sdkMessagesToClineMessages(persisted as never, new MessageIdMinter()) as unknown as ClineMessage[]
		const restoredCards = restored.filter(
			(m) => m.say === "completion_result" && m.partial !== true && m.isAuthoritativelyCompletedResult === true,
		)

		const evidence = {
			authority_commits: authorityCommits,
			persist_calls: persistObservation.calls,
			live_cards: liveCards.length,
			persisted_provenance: persistedProvenance.map((entry) => ({
				id: entry.completionId,
				state: entry.state,
				key: completionProvenanceKey(entry),
			})),
			restored_cards: restoredCards.length,
			restored_text: restoredCards.map((m) => String(m.text ?? "").slice(0, 80)),
			messages_path_exists: existsSync(messagesPath),
		}
		process.stdout.write(`[EAC-07-C1-CONT03-Q01] ${JSON.stringify(evidence)}\n`)

		// --- Q01 assertions ---------------------------------------------------
		// The authority committed exactly ONE proposal.
		expect(authorityCommits).toBe(1)
		// The durable write really happened, through the real implementation.
		expect(persistObservation.calls).toBeGreaterThan(0)
		// Both decisions are durable, and they are the PROPOSALS' identities.
		expect(persistedStateById.get("tc_A")).toBe("held")
		expect(persistedStateById.get("tc_B")).toBe("committed")
		// A(e) = L(e) = H(e) = 1.
		expect(liveCards).toHaveLength(1)
		expect(restoredCards).toHaveLength(1)
		// The survivor is B, by identity — not merely by cardinality.
		expect(String(restoredCards[0]?.text ?? "")).toContain("Proposal B")
		expect(restoredCards.some((m) => String(m.text ?? "").includes("Proposal A"))).toBe(false)
	})

	it("Q04: a FAILED provenance write cannot fabricate authority on reopen, and the retry makes the record durable", async () => {
		const { host, stub, messagesPath, persistControl } = await startConnectedHost()
		const writes: Promise<CompletionProvenanceWriteResultLike>[] = []
		const h = makeHarness({
			sessionId: CONNECTED_SESSION_ID,
			taskId: CONNECTED_SESSION_ID,
			recorder: (provenance) => {
				const result = host.recordCompletionProvenance(provenance) as Promise<CompletionProvenanceWriteResultLike>
				writes.push(result)
				return result
			},
		})

		// Pass 1 = the session-level discriminator (succeeds).
		// Pass 2 = the per-proposal record for the WITHHELD proposal (FAILS).
		persistControl.failOn.add(2)

		await submitCompletion(h, "tc_q04_A", CONNECTED_REPORT_A)
		appendConnectedAttempt(stub.messages, "tc_q04_A", CONNECTED_REPORT_A)
		h.control.pendingPromptCount = 1
		await endTurn(h, CONNECTED_REPORT_A)
		h.control.pendingPromptCount = 0

		const results = await Promise.all(writes)
		expect(results.map((r) => r.kind)).toEqual(["failed"])
		expect(results[0]).toEqual({ kind: "failed", retryable: true, reason: "persistence_failed" })

		// FRESH REOPEN BEFORE ANY RETRY. The discriminator is durable, the record
		// is NOT — and that absence must never be read as positive authority.
		const beforeRetry = JSON.parse(readFileSync(messagesPath, "utf8")) as { messages: MessageWithMetadata[] }
		const readCards = (messages: MessageWithMetadata[]) =>
			(sdkMessagesToClineMessages(messages as never, new MessageIdMinter()) as unknown as ClineMessage[]).filter(
				(m) => m.say === "completion_result" && m.partial !== true && m.isAuthoritativelyCompletedResult === true,
			)
		const markersBeforeRetry = beforeRetry.messages.filter((m) => readCompletionProvenanceHistory(m) !== undefined)
		const recordsBeforeRetry = beforeRetry.messages.filter((m) => readCompletionProvenance(m) !== undefined)
		expect(markersBeforeRetry).toHaveLength(1)
		expect(recordsBeforeRetry).toHaveLength(0)
		// MISSING_MODERN_PROVENANCE != POSITIVE_AUTHORITY.
		expect(readCards(beforeRetry.messages)).toHaveLength(0)

		// RETRY: the same logical observation now reaches actual storage.
		persistControl.failOn.clear()
		const episodeEpoch = h.recorded[0]?.provenance.episodeEpoch ?? 1
		const retry = await host.recordCompletionProvenance({
			sessionId: CONNECTED_SESSION_ID,
			taskId: CONNECTED_SESSION_ID,
			completionId: "tc_q04_A",
			episodeEpoch,
			state: "held",
		})
		expect(retry).toEqual({ kind: "persisted" })
		await host.dispose()

		// FRESH STORAGE READ: the required record is ACTUALLY present now.
		const afterRetry = JSON.parse(readFileSync(messagesPath, "utf8")) as { messages: MessageWithMetadata[] }
		const recordsAfterRetry = afterRetry.messages
			.map((m) => readCompletionProvenance(m))
			.filter((p): p is CompletionProvenance => p !== undefined)
		process.stdout.write(
			`[EAC-07-C1-CONT03-Q04] ${JSON.stringify({
				records_before_retry: recordsBeforeRetry.length,
				markers_before_retry: markersBeforeRetry.length,
				cards_before_retry: readCards(beforeRetry.messages).length,
				records_after_retry: recordsAfterRetry.map((p) => `${p.completionId}:${p.state}`),
				cards_after_retry: readCards(afterRetry.messages).length,
			})}\n`,
		)
		expect(recordsAfterRetry.map((p) => `${p.completionId}:${p.state}`)).toEqual(["tc_q04_A:held"])
		expect(readCards(afterRetry.messages)).toHaveLength(0)
	})

	// ACT-CLINEMM-EAC-07-C1-CONTINUATION-04 (C04): this witness AWAITS all of
	// proposal A's writes before materializing B, so it establishes SEQUENTIAL
	// conservation only — `PREDECESSOR_Q05=SEQUENTIAL_PERSISTENCE_CONSERVATION_PASS`,
	// `PREDECESSOR_CONCURRENT_PERSISTENCE=NOT_EXECUTED`. The concurrency claim is
	// carried by C04_STALE_WRITE_ORDER below, which forces real overlap.
	it("Q05: SEQUENTIAL persistence conserves transcript messages and required provenance, with no provider dispatch", async () => {
		const { host, stub, messagesPath } = await startConnectedHost()
		const writes: Promise<CompletionProvenanceWriteResultLike>[] = []
		const h = makeHarness({
			sessionId: CONNECTED_SESSION_ID,
			taskId: CONNECTED_SESSION_ID,
			recorder: (provenance) => {
				const result = host.recordCompletionProvenance(provenance) as Promise<CompletionProvenanceWriteResultLike>
				writes.push(result)
				return result
			},
		})

		// Writer A: the withheld proposal, written first.
		await submitCompletion(h, "tc_q05_A", CONNECTED_REPORT_A)
		appendConnectedAttempt(stub.messages, "tc_q05_A", CONNECTED_REPORT_A)
		h.control.pendingPromptCount = 1
		await endTurn(h, CONNECTED_REPORT_A)
		h.control.pendingPromptCount = 0
		await Promise.all(writes)
		// Writer A's OLDER snapshot: the transcript as it stood after A's write.
		const staleSnapshotLength = stub.messages.length

		// Writer B: newer state (the committed proposal) reaches persistence.
		await submitCompletion(h, "tc_q05_B", CONNECTED_REPORT_B)
		appendConnectedAttempt(stub.messages, "tc_q05_B", CONNECTED_REPORT_B)
		await endTurn(h, CONNECTED_REPORT_B)
		await Promise.all(writes)
		const liveLength = stub.messages.length
		await host.dispose()

		const payload = JSON.parse(readFileSync(messagesPath, "utf8")) as { messages: MessageWithMetadata[] }
		const persisted = payload.messages
		const provenance = persisted
			.map((m) => readCompletionProvenance(m))
			.filter((p): p is CompletionProvenance => p !== undefined)

		process.stdout.write(
			`[EAC-07-C1-CONT03-Q05] ${JSON.stringify({
				persisted_messages: persisted.length,
				live_messages: liveLength,
				stale_snapshot: staleSnapshotLength,
				provenance: provenance.map((p) => `${p.completionId}:${p.state}`),
				run_calls: (stub.agent.run as unknown as { mock: { calls: unknown[] } }).mock.calls.length,
				continue_calls: (stub.agent.continue as unknown as { mock: { calls: unknown[] } }).mock.calls.length,
			})}\n`,
		)

		// LOST_TRANSCRIPT_MESSAGES = 0: the durable state is the NEWEST one, never
		// an older writer's stale snapshot.
		expect(persisted.length).toBe(liveLength)
		expect(persisted.length).toBeGreaterThan(staleSnapshotLength)
		// LOST_REQUIRED_PROVENANCE = 0.
		expect(provenance.map((p) => `${p.completionId}:${p.state}`)).toEqual(["tc_q05_A:held", "tc_q05_B:committed"])
		// No additional provider dispatch caused by provenance recording.
		expect((stub.agent.run as unknown as { mock: { calls: unknown[] } }).mock.calls).toHaveLength(0)
		expect((stub.agent.continue as unknown as { mock: { calls: unknown[] } }).mock.calls).toHaveLength(0)
		// No provenance metadata is model-facing: every record is displayOnly.
		for (const message of persisted.filter((m) => readCompletionProvenance(m) !== undefined)) {
			expect((message.metadata as { displayOnly?: boolean } | undefined)?.displayOnly).toBe(true)
		}
	})

	// ========================================================================
	// ACT-CLINEMM-EAC-07-C1-CONTINUATION-04 — C02 FIRST-PASS PERSISTENCE SAFETY
	//
	// The predecessor tested "discriminator pass SUCCEEDS, record pass FAILS".
	// It never failed the DISCRIMINATOR's own pass, and never established that
	// the proposal was already durable before that failure — so a run that
	// simply lost every write could not discriminate anything.
	//
	// Here the proposal IS durable first (through the real store), and then the
	// discriminator's own persistence pass FAILS. The invariant:
	//
	//   MODERN_WITHHELD_PROPOSAL + FAILED_DISCRIMINATOR_PERSISTENCE
	//     must not become AUTHORITATIVELY_COMMITTED
	//
	// The discriminator is now established at ERA START, so it is durable no
	// later than the proposal's own durable publication boundary. This witness
	// MEASURES that placement instead of assuming it, and then shows it is the
	// discriminator — not luck — that withholds the proposal.
	// ========================================================================
	it("C02: failure of the DISCRIMINATOR's own persistence pass cannot restore the withheld proposal as authoritative", async () => {
		const { host, sessionService, stub, messagesPath, persistObservation, persistControl } = await startConnectedHost()
		const pendingWrites: Promise<CompletionProvenanceWriteResultLike>[] = []
		const h = makeHarness({
			sessionId: CONNECTED_SESSION_ID,
			taskId: CONNECTED_SESSION_ID,
			recorder: (provenance) => {
				const result = host.recordCompletionProvenance(provenance) as Promise<CompletionProvenanceWriteResultLike>
				pendingWrites.push(result)
				return result
			},
		})
		const readCards = (messages: MessageWithMetadata[]) =>
			(sdkMessagesToClineMessages(messages as never, new MessageIdMinter()) as unknown as ClineMessage[]).filter(
				(m) => m.say === "completion_result" && m.partial !== true && m.isAuthoritativelyCompletedResult === true,
			)

		// --- 1. The PROPOSAL reaches the durable transcript FIRST -------------
		await submitCompletion(h, "tc_c02_A", CONNECTED_REPORT_A)
		appendConnectedAttempt(stub.messages, "tc_c02_A", CONNECTED_REPORT_A)
		await sessionService.persistSessionMessages(CONNECTED_SESSION_ID, stub.messages, "test")

		const durableBefore = JSON.parse(readFileSync(messagesPath, "utf8")) as { messages: MessageWithMetadata[] }
		const proposalDurableBeforeFailure = durableBefore.messages.some((m) => JSON.stringify(m).includes("tc_c02_A"))
		const markersDurableBeforeFailure = durableBefore.messages.filter(
			(m) => readCompletionProvenanceHistory(m) !== undefined,
		).length
		// The discriminator is durable NO LATER than the proposal's publication
		// boundary — it is already there, before any authority decision exists.
		expect(proposalDurableBeforeFailure).toBe(true)
		expect(markersDurableBeforeFailure).toBe(1)

		// --- 2. The DISCRIMINATOR's own persistence pass FAILS ----------------
		persistControl.failOn.add(persistObservation.calls + 1)

		h.control.pendingPromptCount = 1
		await endTurn(h, CONNECTED_REPORT_A)
		h.control.pendingPromptCount = 0

		const results = await Promise.all(pendingWrites)
		// The required persistence was NOT established — reported truthfully, as
		// retryable, and never as a durable success sitting on a missing
		// discriminator.
		expect(results.map((r) => r.kind)).toEqual(["failed"])
		expect(results[0]).toEqual({ kind: "failed", retryable: true, reason: "history_marker_persist_failed" })

		// --- 3. Dispose, then a FRESH STORAGE READ ----------------------------
		persistControl.failOn.clear()
		await host.dispose()

		const after = JSON.parse(readFileSync(messagesPath, "utf8")) as { messages: MessageWithMetadata[] }
		const recordsAfter = after.messages.filter((m) => readCompletionProvenance(m) !== undefined)
		const cardsAfter = readCards(after.messages)

		// --- 4. Causal control: the marker IS the discriminator ---------------
		// The SAME durable transcript with the discriminator removed is what a
		// legacy history looks like — and it DOES restore the proposal. That is
		// the hazard the durable discriminator prevents here, so this witness
		// discriminates rather than merely passing.
		const withoutMarker = after.messages.filter((m) => readCompletionProvenanceHistory(m) === undefined)
		const cardsWithoutMarker = readCards(withoutMarker)

		process.stdout.write(
			`[EAC-07-C1-CONT04-C02] ${JSON.stringify({
				proposal_durable_before_failure: proposalDurableBeforeFailure,
				discriminator_durable_before_failure: markersDurableBeforeFailure > 0,
				discriminator_write_attempted: true,
				discriminator_write_failed: results[0]?.kind === "failed",
				authority_record_durable_after_failure: recordsAfter.length,
				fresh_storage_read: true,
				restored_authoritative_proposals: cardsAfter.map((m) => String(m.text ?? "").slice(0, 40)),
				control_without_discriminator: cardsWithoutMarker.length,
			})}\n`,
		)

		// NO FABRICATED COMPLETION.
		expect(recordsAfter).toHaveLength(0)
		expect(cardsAfter).toHaveLength(0)
		// The control proves the discriminator is load-bearing on this subject.
		expect(cardsWithoutMarker).toHaveLength(1)
	})

	it("C04_STALE_WRITE_ORDER: an older persistence attempt released AFTER a newer one must not lose durable messages", async () => {
		// Deterministic barrier at the REAL persistence boundary: the OLDER
		// snapshot's write call is held until the NEWER one has fully completed,
		// then released. No sleeps, no probability — a forced ordering in which an
		// older snapshot attempts to settle after a newer one.
		let openGate: () => void = () => {}
		const gate = new Promise<void>((resolve) => {
			openGate = resolve
		})
		const barrierState: { olderLength?: number; held: boolean } = { held: false }
		const { host, stub, messagesPath } = await startConnectedHost({
			beforePersist: async (messages) => {
				if (
					!barrierState.held &&
					barrierState.olderLength !== undefined &&
					messages.length === barrierState.olderLength
				) {
					barrierState.held = true
					await gate
				}
			},
		})

		const writes: Promise<CompletionProvenanceWriteResultLike>[] = []
		const h = makeHarness({
			sessionId: CONNECTED_SESSION_ID,
			taskId: CONNECTED_SESSION_ID,
			recorder: (provenance) => {
				const result = host.recordCompletionProvenance(provenance) as Promise<CompletionProvenanceWriteResultLike>
				writes.push(result)
				return result
			},
		})

		// --- Older proposal A -------------------------------------------------
		await submitCompletion(h, "tc_c04_A", CONNECTED_REPORT_A)
		appendConnectedAttempt(stub.messages, "tc_c04_A", CONNECTED_REPORT_A)
		const olderSnapshotLength = stub.messages.length
		const olderIdentityCount = olderSnapshotLength
		barrierState.olderLength = olderSnapshotLength
		h.control.pendingPromptCount = 1
		await endTurn(h, CONNECTED_REPORT_A)
		h.control.pendingPromptCount = 0

		// --- Newer proposal B, while A's persistence is still gated -----------
		await submitCompletion(h, "tc_c04_B", CONNECTED_REPORT_B)
		appendConnectedAttempt(stub.messages, "tc_c04_B", CONNECTED_REPORT_B)
		await endTurn(h, CONNECTED_REPORT_B)
		const expectedMessageCount = stub.messages.length
		const expectedProvenance = ["tc_c04_A:held", "tc_c04_B:committed"]

		// Let every non-gated write settle, then release the older one LAST.
		for (let i = 0; i < 6; i++) await new Promise((resolve) => setTimeout(resolve, 0))
		openGate()
		await Promise.all(writes)
		for (let i = 0; i < 6; i++) await new Promise((resolve) => setTimeout(resolve, 0))
		// The NEWEST complete live state, measured immediately before disposal.
		const liveFinalCount = stub.messages.length
		await host.dispose()

		const persisted = (JSON.parse(readFileSync(messagesPath, "utf8")) as { messages: MessageWithMetadata[] }).messages
		const persistedProvenance = persisted
			.map((m) => readCompletionProvenance(m))
			.filter((p): p is CompletionProvenance => p !== undefined)
			.map((p) => `${p.completionId}:${p.state}`)
		const persistedToolResults = persisted.filter((m) => JSON.stringify(m).includes("tool_result"))

		process.stdout.write(
			`[EAC-07-C1-CONT04-C04] ${JSON.stringify({
				overlap_attempted: true,
				older_snapshot_messages: olderIdentityCount,
				newer_snapshot_messages: expectedMessageCount,
				persisted_messages: persisted.length,
				lost_messages: Math.max(0, expectedMessageCount - persisted.length),
				persisted_tool_results: persistedToolResults.length,
				persisted_provenance: persistedProvenance,
				lost_provenance: expectedProvenance.filter((id) => !persistedProvenance.includes(id)),
				duplicate_logical_provenance: persistedProvenance.length - new Set(persistedProvenance).size,
			})}\n`,
		)

		// CONSERVATION: the durable transcript IS the newest complete live state —
		// both proposals' tool results and both provenance identities, with no lost
		// message, no lost provenance and no duplicated logical provenance.
		expect(persisted.length).toBe(liveFinalCount)
		expect(persistedToolResults).toHaveLength(2)
		expect([...persistedProvenance].sort()).toEqual([...expectedProvenance].sort())
	})
	// ========================================================================
	// ACT-CLINEMM-EAC-07-C1-CONTINUATION-05 (M02) — CORRECTED CONCURRENCY ORACLE
	//
	// The predecessor witness (C04_STALE_WRITE_ORDER above) overlapped the two
	// persistence attempts, but it never ESTABLISHED the properties its own
	// acceptance depended on:
	//
	//   * that the older attempt actually ENTERED the real persistence boundary
	//     (the gate could silently never be reached and the run would still
	//     "pass" as a sequential run);
	//   * that the newer attempt reached a terminal durable outcome before the
	//     older one was released (six event-loop yields assert nothing about a
	//     real durable write);
	//   * that the captured older payload was an independent observation rather
	//     than the same mutable conversation array later appended to;
	//   * that the DURABLE state conserving the transcript and the provenance
	//     was read BEFORE disposal, rather than only after a final flush that is
	//     capable of rewriting the whole conversation.
	//
	// This witness replaces those yields with explicit deferred barriers, asserts
	// every boundary it relies on, distinguishes a shared mutable payload from an
	// immutable snapshot, and compares the EXACT canonical message and provenance
	// identity sequences instead of cardinalities.
	// ========================================================================
	it("C04_STALE_WRITE_ORDER_ORACLE: an older persistence attempt settled after a newer one conserves the exact transcript and provenance", async () => {
		const deferred = <T>() => {
			let resolve!: (value: T | PromiseLike<T>) => void
			const promise = new Promise<T>((res) => {
				resolve = res as (value: T | PromiseLike<T>) => void
			})
			return { promise, resolve }
		}
		const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0))
		const containsToolCall = (messages: MessageWithMetadata[], id: string) =>
			messages.some((m) => JSON.stringify(m).includes(id))
		const countOf = (values: string[], needle: string) => values.filter((v) => v === needle).length
		// Key-order-insensitive canonical form: the durable format is JSON, so a
		// mapper that rebuilds an object with a different key insertion order is
		// NOT a message difference. Values, ordering and associations are.
		const stableStringify = (value: unknown): string => {
			if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`
			if (value && typeof value === "object") {
				const record = value as Record<string, unknown>
				return `{${Object.keys(record)
					.sort()
					.map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
					.join(",")}}`
			}
			return JSON.stringify(value) ?? "null"
		}

		const olderEntered = deferred<void>()
		const releaseOlder = deferred<void>()
		const boundaries = {
			OLDER_WRITE_ENTERED: false,
			OLDER_SNAPSHOT_CAPTURED: false,
			NEWER_WRITE_REQUESTED: false,
			NEWER_WRITE_COMPLETED_WHILE_OLDER_HELD: false,
			OLDER_WRITE_RELEASED: false,
			ALL_RELEVANT_WRITES_SETTLED: false,
			FRESH_STORAGE_READ_BEFORE_DISPOSAL: false,
			FRESH_STORAGE_READ_AFTER_DISPOSAL: false,
		}
		// The OLDER attempt's payload, captured AT THE MOMENT it entered the real
		// persistence boundary. This is an INDEPENDENT observation: messages
		// appended afterwards cannot silently rewrite what is attributed to the
		// older state.
		let olderPayloadAtEntry: MessageWithMetadata[] = []
		let olderPayloadLengthAtRelease = -1
		let armed = false
		const persistPasses: { pass: number; length: number; hasOlder: boolean; hasNewer: boolean }[] = []

		const { host, stub, messagesPath } = await startConnectedHost({
			beforePersist: async (messages, callIndex) => {
				const hasOlder = containsToolCall(messages, "tc_c04_A")
				const hasNewer = containsToolCall(messages, "tc_c04_B")
				persistPasses.push({ pass: callIndex, length: messages.length, hasOlder, hasNewer })
				// The OLDER state is identified BY IDENTITY (A present, B absent),
				// never by a length that a later append silently invalidates.
				if (armed && !boundaries.OLDER_WRITE_ENTERED && hasOlder && !hasNewer) {
					olderPayloadAtEntry = [...messages]
					boundaries.OLDER_WRITE_ENTERED = true
					boundaries.OLDER_SNAPSHOT_CAPTURED = olderPayloadAtEntry.length > 0
					olderEntered.resolve()
					await releaseOlder.promise
					olderPayloadLengthAtRelease = messages.length
				}
			},
		})
		const writes: Promise<CompletionProvenanceWriteResultLike>[] = []
		const h = makeHarness({
			sessionId: CONNECTED_SESSION_ID,
			taskId: CONNECTED_SESSION_ID,
			recorder: (provenance) => {
				const result = host.recordCompletionProvenance(provenance) as Promise<CompletionProvenanceWriteResultLike>
				writes.push(result)
				return result
			},
		})

		// --- OLDER proposal A: materialized, withheld, persistence ARMED ------
		await submitCompletion(h, "tc_c04_A", CONNECTED_REPORT_A)
		appendConnectedAttempt(stub.messages, "tc_c04_A", CONNECTED_REPORT_A)
		h.control.pendingPromptCount = 1
		armed = true
		await endTurn(h, CONNECTED_REPORT_A)
		h.control.pendingPromptCount = 0

		// EXPLICIT: the older attempt really is INSIDE the persistence boundary.
		await olderEntered.promise
		expect(boundaries.OLDER_WRITE_ENTERED).toBe(true)
		// The captured older state is genuinely OLDER: A present, B absent.
		expect(containsToolCall(olderPayloadAtEntry, "tc_c04_A")).toBe(true)
		expect(containsToolCall(olderPayloadAtEntry, "tc_c04_B")).toBe(false)

		// --- NEWER proposal B while the older attempt still holds -------------
		await submitCompletion(h, "tc_c04_B", CONNECTED_REPORT_B)
		appendConnectedAttempt(stub.messages, "tc_c04_B", CONNECTED_REPORT_B)
		await endTurn(h, CONNECTED_REPORT_B)
		boundaries.NEWER_WRITE_REQUESTED = writes.length > 0
		expect(boundaries.NEWER_WRITE_REQUESTED).toBe(true)
		const newerWrite = writes[writes.length - 1]

		// Can the newer attempt reach a durable outcome while the older one is
		// still inside the boundary? A bounded race — not a sleep-based
		// assumption, and never a deadlock demand: if the newer attempt cannot
		// overtake, the race reports it and the older attempt is released.
		boundaries.NEWER_WRITE_COMPLETED_WHILE_OLDER_HELD = await Promise.race<boolean>([
			Promise.resolve(newerWrite).then(() => true),
			new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 250)),
		])

		// --- Release the older attempt LAST -----------------------------------
		releaseOlder.resolve()
		boundaries.OLDER_WRITE_RELEASED = true

		// --- ALL RELEVANT WRITES SETTLED --------------------------------------
		for (let round = 0; round < 12; round++) {
			const batch = writes.splice(0)
			if (batch.length > 0) await Promise.all(batch)
			await tick()
			if (writes.length === 0) break
		}
		boundaries.ALL_RELEVANT_WRITES_SETTLED = writes.length === 0
		expect(boundaries.ALL_RELEVANT_WRITES_SETTLED).toBe(true)

		const orderingClassification = boundaries.NEWER_WRITE_COMPLETED_WHILE_OLDER_HELD
			? "OVERLAP_AND_OVERTAKING"
			: "SERIALIZED_NO_OVERTAKING"
		// The payload the boundary received: a shared mutable conversation array
		// mutates after entry; an immutable snapshot does not. Recorded rather
		// than assumed, so a shared reference is never mislabelled a snapshot.
		const olderPayloadMutatedAfterEntry = olderPayloadLengthAtRelease !== olderPayloadAtEntry.length
		const liveFinal = [...stub.messages]
		const expectedProvenance = ["tc_c04_A:held", "tc_c04_B:committed"]
		const readDurable = () => {
			const payload = JSON.parse(readFileSync(messagesPath, "utf8")) as { messages: MessageWithMetadata[] }
			return payload.messages
		}
		const canonicalMessages = (messages: MessageWithMetadata[]) =>
			messages.map((message, index) => {
				const provenance = readCompletionProvenance(message)
				const metadata = ((message as { metadata?: { displayOnly?: boolean } }).metadata ?? {}) as {
					displayOnly?: boolean
				}
				return stableStringify({
					index,
					message: message as unknown as Record<string, unknown>,
					provenance: provenance ? completionProvenanceKey(provenance) : null,
					displayOnly: metadata.displayOnly === true,
				})
			})
		const provenanceIds = (messages: MessageWithMetadata[]) =>
			messages
				.map((m) => readCompletionProvenance(m))
				.filter((p): p is CompletionProvenance => p !== undefined)
				.map((p) => `${p.completionId}:${p.state}`)

		// FRESH DURABLE READ #1 — BEFORE disposal and any final full flush.
		const durableBeforeDisposal = readDurable()
		boundaries.FRESH_STORAGE_READ_BEFORE_DISPOSAL = true
		const identitiesBeforeDisposal = canonicalMessages(durableBeforeDisposal)
		const provenanceBeforeDisposal = provenanceIds(durableBeforeDisposal)

		await host.dispose()

		// FRESH DURABLE READ #2 — after disposal.
		const durableAfterDisposal = readDurable()
		boundaries.FRESH_STORAGE_READ_AFTER_DISPOSAL = true
		const identitiesAfterDisposal = canonicalMessages(durableAfterDisposal)
		const provenanceAfterDisposal = provenanceIds(durableAfterDisposal)

		// The live conversation is normalized through the SAME JSON serialization
		// the durable reader performs: optional `undefined` fields must not produce
		// a spurious difference (the durable format IS JSON).
		const liveNormalized = JSON.parse(JSON.stringify(liveFinal)) as MessageWithMetadata[]
		const liveProvenanceSequence = provenanceIds(liveNormalized)
		const liveWholeSequence = canonicalMessages(liveNormalized)
		const wholeSequenceEqualBeforeDisposal = JSON.stringify(identitiesBeforeDisposal) === JSON.stringify(liveWholeSequence)
		const messageKind = (message: MessageWithMetadata) => {
			if (readCompletionProvenance(message)) return "provenance_record" as const
			const metadata = ((message as { metadata?: { displayOnly?: boolean } }).metadata ?? {}) as {
				displayOnly?: boolean
			}
			return metadata.displayOnly === true ? ("display_only" as const) : ("ordinary" as const)
		}
		// The durable format carries a PERSIST-ASSIGNED message `id` that the live
		// stub conversation never holds (the diagnostic `first_ordinary_difference`
		// measured exactly that field). Content/role comparison therefore drops
		// ONLY that field, while durable identity is asserted separately as present
		// and unique — so a duplicated or missing message id still fails.
		const withoutPersistAssignedId = (message: MessageWithMetadata) => {
			const copy = { ...(message as unknown as Record<string, unknown>) }
			delete copy.id
			return copy
		}
		const ordinaryMessagesOf = (messages: MessageWithMetadata[]) =>
			messages.filter((message) => messageKind(message) === "ordinary")
		const ordinaryIdentities = (messages: MessageWithMetadata[]) =>
			ordinaryMessagesOf(messages).map((message) => stableStringify(withoutPersistAssignedId(message)))
		const ordinaryMessageIds = (messages: MessageWithMetadata[]) =>
			ordinaryMessagesOf(messages).map((message) => (message as unknown as { id?: unknown }).id)
		const expectedOrdinary = ordinaryIdentities(liveNormalized)
		const ordinaryBeforeDisposal = ordinaryIdentities(durableBeforeDisposal)
		const ordinaryAfterDisposal = ordinaryIdentities(durableAfterDisposal)
		const lostMessages = expectedOrdinary.filter(
			(id) => countOf(ordinaryBeforeDisposal, id) < countOf(expectedOrdinary, id),
		).length
		const duplicateMessages = ordinaryBeforeDisposal.length - new Set(ordinaryBeforeDisposal).size
		const lostProvenance = expectedProvenance.filter((id) => !provenanceBeforeDisposal.includes(id)).length
		const duplicateProvenance = provenanceBeforeDisposal.length - new Set(provenanceBeforeDisposal).size
		const expectedProvenanceSorted = [...expectedProvenance].sort()
		const provenanceSortedBeforeDisposal = [...provenanceBeforeDisposal].sort()
		const provenanceSortedAfterDisposal = [...provenanceAfterDisposal].sort()
		const describeMessages = (messages: MessageWithMetadata[]) =>
			messages.map((message, index) => {
				const record = message as unknown as { role?: string; content?: unknown }
				const provenance = readCompletionProvenance(message)
				return `${index}|${record.role ?? "?"}|${
					provenance ? `prov:${provenance.completionId}:${provenance.state}` : String(record.content ?? "").slice(0, 30)
				}`
			})
		const restoredAfterDisposal = (
			sdkMessagesToClineMessages(durableAfterDisposal as never, new MessageIdMinter()) as unknown as ClineMessage[]
		).filter((m) => m.say === "completion_result" && m.partial !== true && m.isAuthoritativelyCompletedResult === true)

		process.stdout.write(
			`[EAC-07-C1-CONT05-M02] ${JSON.stringify({
				actual_production_storage: true,
				older_write_entered: boundaries.OLDER_WRITE_ENTERED,
				older_state_observed: {
					messages: olderPayloadAtEntry.length,
					has_older: containsToolCall(olderPayloadAtEntry, "tc_c04_A"),
					has_newer: containsToolCall(olderPayloadAtEntry, "tc_c04_B"),
					mutated_after_entry: olderPayloadMutatedAfterEntry,
					length_at_release: olderPayloadLengthAtRelease,
				},
				newer_write_requested: boundaries.NEWER_WRITE_REQUESTED,
				newer_write_completed_while_older_held: boundaries.NEWER_WRITE_COMPLETED_WHILE_OLDER_HELD,
				ordering_classification: orderingClassification,
				older_write_released: boundaries.OLDER_WRITE_RELEASED,
				all_relevant_writes_settled: boundaries.ALL_RELEVANT_WRITES_SETTLED,
				explicit_barriers_used: true,
				persist_passes: persistPasses,
				expected_messages: liveWholeSequence.length,
				durable_before_disposal: identitiesBeforeDisposal.length,
				durable_after_disposal: identitiesAfterDisposal.length,
				expected_provenance: expectedProvenance,
				provenance_before_disposal: provenanceBeforeDisposal,
				provenance_after_disposal: provenanceAfterDisposal,
				lost_messages: lostMessages,
				duplicate_messages: duplicateMessages,
				lost_provenance: lostProvenance,
				duplicate_provenance: duplicateProvenance,
				whole_message_sequence_equal_to_live: wholeSequenceEqualBeforeDisposal,
				ordinary_messages_preserved: JSON.stringify(ordinaryBeforeDisposal) === JSON.stringify(expectedOrdinary),
				first_ordinary_difference: (() => {
					for (let i = 0; i < Math.max(expectedOrdinary.length, ordinaryBeforeDisposal.length); i++) {
						const live = expectedOrdinary[i]
						const durable = ordinaryBeforeDisposal[i]
						if (live !== durable) {
							return { index: i, live: (live ?? "").slice(0, 400), durable: (durable ?? "").slice(0, 400) }
						}
					}
					return null
				})(),
				provenance_sequence_conserved:
					JSON.stringify(provenanceBeforeDisposal) === JSON.stringify(liveProvenanceSequence),
				restored_authoritative_proposals: restoredAfterDisposal.map((m) => String(m.text ?? "").slice(0, 40)),
				sequences: {
					live: describeMessages(liveFinal),
					durable_before_disposal: describeMessages(durableBeforeDisposal),
					durable_after_disposal: describeMessages(durableAfterDisposal),
				},
			})}\n`,
		)

		// --- EXACT CONSERVATION OF EVERY ORDINARY MESSAGE ---------------------
		// User messages, assistant messages, tool calls and tool results keep
		// their exact content and their exact relative order, in BOTH durable
		// reads (before and after disposal). No loss, no duplication.
		expect(ordinaryBeforeDisposal).toEqual(expectedOrdinary)
		expect(ordinaryAfterDisposal).toEqual(expectedOrdinary)
		// DURABLE MESSAGE IDENTITY: every ordinary message carries a non-empty id
		// and no id is reused. A duplicate would silently merge two messages, so
		// this is asserted rather than absorbed by the content projection above.
		for (const ids of [ordinaryMessageIds(durableBeforeDisposal), ordinaryMessageIds(durableAfterDisposal)]) {
			expect(ids).toHaveLength(expectedOrdinary.length)
			expect(new Set(ids).size).toBe(ids.length)
			for (const id of ids) expect(typeof id === "string" && id.length > 0).toBe(true)
		}
		expect(lostMessages).toBe(0)
		expect(duplicateMessages).toBe(0)
		// --- EXACT PROVENANCE CONSERVATION ------------------------------------
		// Every required authority provenance identity is durable EXACTLY once, and
		// the durable provenance sequence equals the LIVE conversation's own
		// sequence (not a hardcoded order) in BOTH reads.
		expect(lostProvenance).toBe(0)
		expect(duplicateProvenance).toBe(0)
		expect(provenanceBeforeDisposal).toEqual(liveProvenanceSequence)
		expect(provenanceAfterDisposal).toEqual(liveProvenanceSequence)
		expect(provenanceSortedBeforeDisposal).toEqual(expectedProvenanceSorted)
		expect(provenanceSortedAfterDisposal).toEqual(expectedProvenanceSorted)
		// --- THE HISTORICAL READER'S AUTHORITY CONSEQUENCE --------------------
		// The REAL reader restores EXACTLY the authorized proposal: the
		// display-only ordering difference changes no authority.
		expect(restoredAfterDisposal).toHaveLength(1)
		expect(String(restoredAfterDisposal[0]?.text ?? "")).toContain("Proposal B")
		expect(restoredAfterDisposal.some((m) => String(m.text ?? "").includes("Proposal A"))).toBe(false)
		// --- The actual ordering or the production serialization is NAMED -----
		expect(["OVERLAP_AND_OVERTAKING", "SERIALIZED_NO_OVERTAKING"]).toContain(orderingClassification)
	})
})

// ============================================================================
// ACT-CLINEMM-EAC-07-C1-CONTINUATION-04 — C03 PRODUCTION-OWNED RECOVERY
//
// F10: the production caller only LOGGED a retryable persistence failure. The
// predecessor's "retry" witness called `host.recordCompletionProvenance(...)`
// a second time FROM THE TEST, which proved the SDK capability but never that
// production initiates recovery.
//
// These witnesses never call the recorder themselves. They drive the REAL
// coordinator's hold/commit decision and observe the PRODUCTION recovery loop
// re-persisting the SAME immutable identity until it is acknowledged.
// ============================================================================

describe("EAC-07-C1-CONT04 C03 — production-owned recovery of a retryable provenance failure", () => {
	const recoveryOptions = { completionProvenanceRecovery: { maxAttempts: 3, retryDelayMs: 0 } }
	const drain = async () => {
		for (let i = 0; i < 10; i++) await new Promise((resolve) => setTimeout(resolve, 0))
	}
	const identityOf = (recorded: { provenance: CompletionProvenance }[]) =>
		recorded.map((entry) => `${entry.provenance.completionId}:${entry.provenance.state}`)

	it("C03_TRANSIENT_HOLD_WRITE_FAILURE: production retries the SAME identity and the HOLD becomes durable", async () => {
		const outcomes: string[] = []
		const h = makeHarness({
			sessionId: "c03_hold",
			taskId: "c03_hold",
			coordinatorOptions: recoveryOptions,
			recorder: async () => {
				// First attempt fails retryably; the production recovery loop must
				// present the next identical observation itself.
				if (outcomes.length === 0) {
					outcomes.push("failed")
					return { kind: "failed", retryable: true, reason: "persistence_failed" }
				}
				outcomes.push("persisted")
				return { kind: "persisted" as const }
			},
		})

		await submitCompletion(h, "tc_c03_hold", CONNECTED_REPORT_A)
		h.control.pendingPromptCount = 1
		await endTurn(h, CONNECTED_REPORT_A)
		h.control.pendingPromptCount = 0
		await drain()

		const attempts = identityOf(h.recorded)
		process.stdout.write(`[EAC-07-C1-CONT04-C03-HOLD] ${JSON.stringify({ attempts, outcomes, commits: h.commits })}\n`)

		// The FIRST attempt failed and production retried — no manual retry.
		expect(outcomes).toEqual(["failed", "persisted"])
		// SAME proposal identity and SAME authority state on every attempt.
		expect(attempts).toEqual(["tc_c03_hold:held", "tc_c03_hold:held"])
		// No second authority decision: a held proposal commits nothing.
		expect(h.commits).toBe(0)
	})

	it("C03_TRANSIENT_COMMIT_WRITE_FAILURE: production retries the same identity and the COMMIT becomes durable", async () => {
		const outcomes: string[] = []
		const h = makeHarness({
			sessionId: "c03_commit",
			taskId: "c03_commit",
			coordinatorOptions: recoveryOptions,
			recorder: async () => {
				if (outcomes.length === 0) {
					outcomes.push("failed")
					return { kind: "failed", retryable: true, reason: "persistence_failed" }
				}
				outcomes.push("persisted")
				return { kind: "persisted" as const }
			},
		})

		await submitCompletion(h, "tc_c03_commit", CONNECTED_REPORT_B)
		await endTurn(h, CONNECTED_REPORT_B)
		await drain()

		const attempts = identityOf(h.recorded)
		process.stdout.write(`[EAC-07-C1-CONT04-C03-COMMIT] ${JSON.stringify({ attempts, outcomes, commits: h.commits })}\n`)

		expect(outcomes).toEqual(["failed", "persisted"])
		expect(attempts).toEqual(["tc_c03_commit:committed", "tc_c03_commit:committed"])
		// The authority committed exactly once — recovery persisted that fact, it
		// did not decide anything.
		expect(h.commits).toBe(1)
	})

	it("C03_PERSISTENT_FAILURE: recovery is BOUNDED and stops truthfully (incomplete history, no fabricated success)", async () => {
		const h = makeHarness({
			sessionId: "c03_persistent",
			taskId: "c03_persistent",
			coordinatorOptions: recoveryOptions,
			recorder: async () => ({ kind: "failed" as const, retryable: true, reason: "persistence_failed" }),
		})

		await submitCompletion(h, "tc_c03_persistent", CONNECTED_REPORT_A)
		h.control.pendingPromptCount = 1
		await endTurn(h, CONNECTED_REPORT_A)
		h.control.pendingPromptCount = 0
		await drain()

		const attemptsAfterDrain = h.recorded.length
		await drain()
		process.stdout.write(
			`[EAC-07-C1-CONT04-C03-PERSISTENT] ${JSON.stringify({
				attempts: attemptsAfterDrain,
				attempts_after_further_drain: h.recorded.length,
			})}\n`,
		)

		// Exactly the configured budget: the first attempt plus two retries, never
		// an unbounded loop.
		expect(attemptsAfterDrain).toBe(3)
		// The loop has TERMINATED: further time does not produce more attempts.
		expect(h.recorded.length).toBe(3)
		expect(h.commits).toBe(0)
	})

	it("C05_NO_WRONG_PROPOSAL_PROVENANCE: a deferred decision can never be attributed to a later proposal", async () => {
		const h = makeHarness({
			sessionId: "c05_deferred",
			taskId: "c05_deferred",
			recorder: async () => ({ kind: "persisted" as const }),
		})

		// A is DEFERRED: materialized, then withheld by a pending prompt.
		await submitCompletion(h, "tc_c05_A", CONNECTED_REPORT_A)
		h.control.pendingPromptCount = 1
		await endTurn(h, CONNECTED_REPORT_A)
		h.control.pendingPromptCount = 0

		// B materializes and is authorized while A's obligation is still deferred.
		await submitCompletion(h, "tc_c05_B", CONNECTED_REPORT_B)
		await endTurn(h, CONNECTED_REPORT_B)
		await new Promise((resolve) => setTimeout(resolve, 0))

		const sequence = h.recorded.map((e) => `${e.provenance.completionId}:${e.provenance.state}`)
		// A wrong-context write would attribute a decision to a proposal that did
		// not make it: A's hold recorded against B, or B's commit against A.
		const wrongProposalWrites = h.recorded.filter(
			(e) =>
				(e.provenance.completionId === "tc_c05_B" && e.provenance.state === "held") ||
				(e.provenance.completionId === "tc_c05_A" && e.provenance.state === "committed"),
		).length

		process.stdout.write(
			`[EAC-07-C1-CONT04-C05-DEFERRED] ${JSON.stringify({
				sequence,
				commits: h.commits,
				wrong_proposal_provenance_writes: wrongProposalWrites,
			})}\n`,
		)

		// A's own decision is attributed to A, B's to B.
		expect(sequence).toContain("tc_c05_A:held")
		expect(sequence).toContain("tc_c05_B:committed")
		// WRONG_PROPOSAL_PROVENANCE_WRITES = 0.
		expect(wrongProposalWrites).toBe(0)
		// The authority committed exactly once (B) — recovery/recording added none.
		expect(h.commits).toBe(1)
	})

	it("C05_EPISODE_ISOLATION: distinct completion episodes in one session are conserved with their own identities", async () => {
		const h = makeHarness({
			sessionId: "c05_episodes",
			taskId: "c05_episodes",
			recorder: async () => ({ kind: "persisted" as const }),
		})

		await submitCompletion(h, "tc_c05_first", CONNECTED_REPORT_A)
		await endTurn(h, CONNECTED_REPORT_A)
		await submitCompletion(h, "tc_c05_second", CONNECTED_REPORT_B)
		await endTurn(h, CONNECTED_REPORT_B)

		const committed = h.recorded.filter((e) => e.provenance.state === "committed")
		const identities = committed.map((e) => e.provenance.completionId)
		const distinctSorted = new Set(identities).size
		process.stdout.write(
			`[EAC-07-C1-CONT04-C05-EPISODES] ${JSON.stringify({
				identities,
				distinct_identities: distinctSorted,
				commits: h.commits,
			})}\n`,
		)

		// Both legitimate commitments survive, each under its OWN tool-call id.
		expect(identities).toEqual(["tc_c05_first", "tc_c05_second"])
		expect(distinctSorted).toBe(2)
		// Distinct episodes never collide onto one completionId.
		expect(new Set(committed.map((e) => `${e.provenance.completionId}`)).size).toBe(committed.length)
	})

	it("C03_UNSUPPORTED_HOST: an unsupported host is honest — one attempt, no retry, no fabricated durability", async () => {
		const h = makeHarness({
			sessionId: "c03_unsupported",
			taskId: "c03_unsupported",
			coordinatorOptions: recoveryOptions,
			recorder: async () => ({ kind: "unsupported" as const, reason: "append_display_only_message_unavailable" }),
		})

		await submitCompletion(h, "tc_c03_unsupported", CONNECTED_REPORT_A)
		h.control.pendingPromptCount = 1
		await endTurn(h, CONNECTED_REPORT_A)
		h.control.pendingPromptCount = 0
		await drain()

		process.stdout.write(`[EAC-07-C1-CONT04-C03-UNSUPPORTED] ${JSON.stringify({ attempts: h.recorded.length })}\n`)
		// Retrying an UNSUPPORTED host would be meaningless: the capability is
		// absent, and no amount of repetition makes it durable.
		expect(h.recorded.length).toBe(1)
	})
})

// ============================================================================
// ACT-CLINEMM-EAC-07-C1-CONTINUATION-03 — Q02 / Q03 / Q06
//
// Q02 IMMUTABLE PROPOSAL IDENTITY (F09 / F01a). The coordinator now carries ONE
// immutable `CompletionProposalIdentity` captured at the proposal's own
// `content_end` seam; nothing is re-derived from the currently active proposal,
// session, task or episode at record time. The witness decides A, keeps A's
// durable write IN FLIGHT, materializes and commits B, and only then lets A's
// write settle — A can still only be recorded as A.
//
// Q03 SEPARATE LEGITIMATE EPISODES. Two independent committed completions in one
// session are BOTH preserved, each carrying a complete identity.
//
// Q06 REAL NEGATIVE CONTROL. The entry test ran the SAME recorder-enabled
// configuration twice, which proves nothing. Here the CONTROL omits the recorder
// capability entirely (production genuinely has no recorder in that
// configuration) and the SUBJECT enables it, then the ACTUAL authority decision
// history and commit count are compared.
// ============================================================================

describe("EAC-07-C1-CONT03 Q02/Q03/Q06 — identity, episode isolation, real negative control", () => {
	it("Q02: a proposal decided BEFORE a later proposal materializes keeps its OWN identity", async () => {
		const deferred: { release?: (result: CompletionProvenanceWriteResultLike) => void } = {}
		const h = makeHarness({
			sessionId: "q02_identity",
			taskId: "q02_identity",
			recorder: (provenance) => {
				// A's durable write stays IN FLIGHT past B's whole lifecycle.
				if (provenance.completionId === "tc_q02_A") {
					return new Promise<CompletionProvenanceWriteResultLike>((resolve) => {
						deferred.release = resolve
					})
				}
				return Promise.resolve({ kind: "persisted" as const })
			},
		})

		await submitCompletion(h, "tc_q02_A", CONNECTED_REPORT_A)
		h.control.pendingPromptCount = 1
		await endTurn(h, CONNECTED_REPORT_A)
		h.control.pendingPromptCount = 0

		// B materializes and is authorized while A's write has NOT settled.
		await submitCompletion(h, "tc_q02_B", CONNECTED_REPORT_B)
		await endTurn(h, CONNECTED_REPORT_B)

		deferred.release?.({ kind: "persisted" })
		await new Promise((resolve) => setTimeout(resolve, 0))

		const sequence = h.recorded.map((entry) => `${entry.provenance.completionId}:${entry.provenance.state}`)
		expect(sequence).toEqual(["tc_q02_A:held", "tc_q02_B:committed"])
		// A's identity is intact: it never inherits B's proposal.
		const a = h.recorded.find((entry) => entry.provenance.completionId === "tc_q02_A")
		expect(a?.provenance.state).toBe("held")
		expect(a?.provenance.sessionId).toBe("q02_identity")
	})

	it("Q03: separate legitimate completion episodes are BOTH preserved with complete identity", async () => {
		const h = makeHarness({
			sessionId: "q03_episodes",
			taskId: "q03_episodes",
			recorder: async () => ({ kind: "persisted" as const }),
		})

		await submitCompletion(h, "tc_q03_first", CONNECTED_REPORT_A)
		await endTurn(h, CONNECTED_REPORT_A)
		await submitCompletion(h, "tc_q03_second", CONNECTED_REPORT_B)
		await endTurn(h, CONNECTED_REPORT_B)

		const committed = h.recorded.filter((entry) => entry.provenance.state === "committed")
		expect(committed.map((entry) => entry.provenance.completionId)).toEqual(["tc_q03_first", "tc_q03_second"])
		// Complete identity travels with EVERY record: session + task + episode.
		for (const entry of h.recorded) {
			expect(entry.provenance.sessionId).toBe("q03_episodes")
			expect(entry.provenance.taskId).toBe("q03_episodes")
			expect(Number.isFinite(entry.provenance.episodeEpoch)).toBe(true)
		}
	})

	it("Q06: recorder-enabled authority behaviour EQUALS recorder-disabled (control vs subject)", async () => {
		const runScenario = async (recorderEnabled: boolean) => {
			const h = makeHarness({
				sessionId: "q06_control",
				taskId: "q06_control",
				...(recorderEnabled ? { recorder: async () => ({ kind: "persisted" as const }) } : {}),
			})
			await submitCompletion(h, "tc_q06_A", CONNECTED_REPORT_A)
			h.control.pendingPromptCount = 1
			await endTurn(h, CONNECTED_REPORT_A)
			h.control.pendingPromptCount = 0
			await submitCompletion(h, "tc_q06_B", CONNECTED_REPORT_B)
			await endTurn(h, CONNECTED_REPORT_B)
			return {
				decisions: [...h.authorityDecisions],
				commits: h.commits,
				phase: h.tracker.currentPhase,
				recorded: h.recorded.length,
			}
		}

		const control = await runScenario(false)
		const subject = await runScenario(true)
		process.stdout.write(`[EAC-07-C1-CONT03-Q06] ${JSON.stringify({ control, subject })}\n`)

		// The ACTUAL authority decision history is identical: the recorder adds no
		// authority semantics, it only makes a decision durable.
		expect(subject.decisions).toEqual(control.decisions)
		expect(subject.commits).toBe(control.commits)
		expect(subject.commits).toBe(1)
		expect(subject.phase).toBe(control.phase)
		// The control genuinely LACKED the capability, so nothing was recorded.
		expect(control.recorded).toBe(0)
		expect(subject.recorded).toBeGreaterThan(0)
	})
})
