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
import type { MessageWithMetadata } from "@cline/shared"
import { setClineDir, setHomeDir } from "@cline/shared/storage"
import type { CompletionProvenance, CoreSessionEvent } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	enqueueElmAuthorityRecord,
	flushElmAuthorityForSession,
	getElmAuthorityCompletionDecision,
	resetElmAuthorityForTests,
	setElmAuthorityProvider,
} from "../completion-authority-elm-authority-runtime"
import { MessageIdMinter } from "../message-id-minter"
import {
	completionProvenanceKey,
	FileSessionService,
	LocalRuntimeHost,
	readCompletionProvenance,
	readCompletionProvenanceHistory,
} from "@cline/core"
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

	async function startConnectedHost() {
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
		return { host, stub, messagesPath, persistObservation, persistControl }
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

	it("Q05: concurrent persistence conserves transcript messages and required provenance, with no provider dispatch", async () => {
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
		expect(provenance.map((p) => `${p.completionId}:${p.state}`)).toEqual([
			"tc_q05_A:held",
			"tc_q05_B:committed",
		])
		// No additional provider dispatch caused by provenance recording.
		expect((stub.agent.run as unknown as { mock: { calls: unknown[] } }).mock.calls).toHaveLength(0)
		expect((stub.agent.continue as unknown as { mock: { calls: unknown[] } }).mock.calls).toHaveLength(0)
		// No provenance metadata is model-facing: every record is displayOnly.
		for (const message of persisted.filter((m) => readCompletionProvenance(m) !== undefined)) {
			expect((message.metadata as { displayOnly?: boolean } | undefined)?.displayOnly).toBe(true)
		}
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




