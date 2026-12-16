// ============================================================================
// ACT-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-02A (EAC-02A)
//
// Authoritative completion publication and history consistency.
//
// QUESTION: can ONE task produce more successful-looking completion cards
// after reopen than the number of completion attempts that were actually
// AUTHORIZED live — and can a held attempt become a success card?
//
// WHAT IS REAL (no mock of the boundary under investigation):
//   - the REAL Elm completion-authority kernel
//     (`completion-authority-elm-authority-runtime.ts` + the compiled
//     vendor kernel). Authorization is NOT stubbed: hold/authorize are the
//     kernel's own decisions, driven through the production CCARD stages.
//   - the REAL `SdkSessionEventCoordinator.handleSessionEvent` (message
//     materialization, the message-layer completion filter, publication,
//     the C10 commit and `promoteCompletionAuthorityMarker`).
//   - the REAL `translateSessionEvent` / `MessageTranslatorState`.
//   - the REAL `TurnStateTracker`.
//   - the REAL persistence upsert (by `ts`) and the REAL webview reducer
//     `applyMessage` (apps/vscode/webview-ui/.../messageReducer.ts).
//   - the REAL restoration path `sdkMessagesToClineMessages`.
//
// WHAT IS CONTROLLED:
//   - the transcript handed to the restoration path is constructed from the
//     tool calls this witness drives plus the control messages production
//     actually published during the run (PUBLISHED_RUNTIME_CONTROLS is
//     measured, never assumed).
//   - `appendAndEmit` / `emitHookMessage` replay production store semantics
//     (upsert by `ts`) instead of touching VS Code storage.
//
// METRIC DISCIPLINE: writer calls are NOT commits. A completion effect is
// counted only as a CHANGE of the committed `(phase, writerId)` pair, and a
// success card only from the primary authority the webview framing reads
// (`isAuthoritativelyCompletedResult === true` on a finalized
// `say:"completion_result"` row).
// ============================================================================

import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import type { CompletionProvenance, CoreSessionEvent } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	applyMessage,
	createReplicaState,
	type ReplicaState,
} from "../../../webview-ui/src/components/chat/chat-view/messageReducer"
import {
	enqueueElmAuthorityRecord,
	flushElmAuthorityForSession,
	getElmAuthorityCompletionDecision,
	resetElmAuthorityForTests,
	setElmAuthorityProvider,
} from "../completion-authority-elm-authority-runtime"
import { buildCompletionProvenanceMessage } from "@cline/core"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, sdkMessagesToClineMessages, translateSessionEvent } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { selectTaskHeaderPresentation } from "../task-state-shadow-arbiter-mapper"
import { TurnStateTracker } from "../turn-state-tracker"

vi.mock("@/shared/services/Logger", () => ({
	Logger: {
		error: vi.fn(),
		log: vi.fn(),
		warn: vi.fn(),
		debug: vi.fn(),
		info: vi.fn(),
	},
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

const HERE = dirname(fileURLToPath(import.meta.url))
const REAL_KERNEL_PATH = join(HERE, "..", "..", "..", "elm", "completion-authority", "vendor", "completion-authority.js")

interface ClineMessage {
	ts: number
	type: "say" | "ask"
	say?: string
	ask?: string
	text?: string
	partial?: boolean
	isAuthoritativelyCompletedResult?: boolean
	epoch?: number
	seq?: number
}

interface TranscriptBlock {
	type: string
	[key: string]: unknown
}

interface TranscriptMessage {
	role: "user" | "assistant"
	content: TranscriptBlock[]
	metadata?: { runtimeAuthority?: string; kind?: string }
}

interface Metrics {
	COMPLETION_ATTEMPTS: number
	HELD_COMPLETION_ATTEMPTS: number
	REJECTED_COMPLETION_ATTEMPTS: number
	AUTHORIZATION_DECISIONS: string[]
	AUTHORIZED_COMPLETION_EFFECTS: number
	TERMINAL_PHASE_COMMITS: string[]
	COMPLETION_MESSAGE_CREATIONS: number
	PERSISTED_COMPLETION_MESSAGES: number
	PUBLISHED_COMPLETION_MESSAGES: number
	RECEIVED_COMPLETION_MESSAGES: number
	COMMITTED_UI_MESSAGES: number
	RENDERED_SUCCESS_CARDS: number
	HYDRATED_SUCCESS_CARDS: number
	PUBLISHED_RUNTIME_CONTROLS: number
}

interface Harness {
	coordinator: SdkSessionEventCoordinator
	tracker: TurnStateTracker
	translatorState: MessageTranslatorState
	sessionId: string
	taskId: string
	store: ClineMessage[]
	uiState: () => ReplicaState
	transcript: TranscriptMessage[]
	metrics: Metrics
	lastDecision: () => string
	decisionReasons: string[]
}

function newMetrics(): Metrics {
	return {
		COMPLETION_ATTEMPTS: 0,
		HELD_COMPLETION_ATTEMPTS: 0,
		REJECTED_COMPLETION_ATTEMPTS: 0,
		AUTHORIZATION_DECISIONS: [],
		AUTHORIZED_COMPLETION_EFFECTS: 0,
		TERMINAL_PHASE_COMMITS: [],
		COMPLETION_MESSAGE_CREATIONS: 0,
		PERSISTED_COMPLETION_MESSAGES: 0,
		PUBLISHED_COMPLETION_MESSAGES: 0,
		RECEIVED_COMPLETION_MESSAGES: 0,
		COMMITTED_UI_MESSAGES: 0,
		RENDERED_SUCCESS_CARDS: 0,
		HYDRATED_SUCCESS_CARDS: 0,
		PUBLISHED_RUNTIME_CONTROLS: 0,
	}
}

const agentEvent = (sessionId: string, event: Record<string, unknown>): CoreSessionEvent =>
	({ type: "agent_event", payload: { sessionId, event: event as never } }) as CoreSessionEvent

const isFinalizedCompletion = (m: ClineMessage): boolean => m.say === "completion_result" && m.partial !== true
const isSuccessCard = (m: ClineMessage): boolean => isFinalizedCompletion(m) && m.isAuthoritativelyCompletedResult === true

function makeHarness(opts: { sessionId?: string; taskId?: string } = {}): Harness {
	const sessionId = opts.sessionId ?? "sess-eac02a"
	const taskId = opts.taskId ?? "task-eac02a"
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const metrics = newMetrics()
	const store: ClineMessage[] = []
	const transcript: TranscriptMessage[] = [{ role: "user", content: [{ type: "text", text: "drive the task to completion" }] }]
	let uiState: ReplicaState = createReplicaState()
	let lastDecision = "none"
	const decisionReasons: string[] = []

	// The REAL Elm authority kernel needs the task identity to own a session.
	// This is a production CCARD stage (the same one the host capture emits),
	// enqueued synchronously; `checkElmCompletionAuthority` flushes it.
	enqueueElmAuthorityRecord({ stage: "task_started", sessionId, taskId })

	// The production "message created + persisted" channel: store upsert by
	// `ts` (MessageStateHandler.addMessages semantics) plus the real webview
	// reducer application (what the UI commits).
	const ingest = (m: ClineMessage) => {
		const idx = store.findIndex((r) => r.ts === m.ts)
		if (idx >= 0) store[idx] = m
		else store.push(m)
		uiState = applyMessage(uiState, m as never)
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
				for (const m of msgs) {
					if (isFinalizedCompletion(m)) metrics.PUBLISHED_COMPLETION_MESSAGES += 1
					if (m.say !== "completion_result" && String(m.text ?? "").includes("runtime-control")) {
						metrics.PUBLISHED_RUNTIME_CONTROLS += 1
					}
					ingest(m)
				}
			}) as never,
			// The C10 commit's "update a message" channel.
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
			// A commit is a CHANGE of the committed (phase, writerId) pair —
			// never a writer call.
			if (tracker.currentPhase !== previousPhase) {
				metrics.TERMINAL_PHASE_COMMITS.push(`${tracker.currentPhase}/${writer}`)
			}
			if (phase === "completed") metrics.AUTHORIZED_COMPLETION_EFFECTS += 1
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent,
		// ACT-CLINEMM-EAC-07-C1-CONTINUATION-03 (Q07): THE PRODUCTION RECORDER
		// CONNECTION.
		//
		// The coordinator observes the HOLD/COMMIT decision IT just made and the
		// production record constructor makes that decision durable in the
		// persisted transcript — which is exactly where production puts it
		// (`LocalRuntimeHost.recordCompletionProvenance` appends the same record
		// to the transcript it persists). Nothing here is hand-injected: the
		// proposal identity and the authority state come from the REAL decision,
		// and the record shape comes from the REAL production writer.
		recordCompletionProvenance: (provenance: CompletionProvenance) => {
			transcript.push(buildCompletionProvenanceMessage(provenance) as never)
			return Promise.resolve({ kind: "persisted" as const })
		},
		getElmCompletionAuthorityDecision: (sid?: string) => {
			const decision = getElmAuthorityCompletionDecision(sid ?? sessionId)
			lastDecision = decision.kind
			decisionReasons.push(`${decision.kind}:${(decision as { reason?: string }).reason ?? ""}`)
			metrics.AUTHORIZATION_DECISIONS.push(decision.kind)
			if (decision.kind === "hold") metrics.HELD_COMPLETION_ATTEMPTS += 1
			if (decision.kind === "failure") metrics.REJECTED_COMPLETION_ATTEMPTS += 1
			return decision
		},
		flushElmAuthorityForSession: (sid: string) => flushElmAuthorityForSession(sid),
		// No background work is introduced: the BCB / pending-prompt boundary is
		// NOT the subject of this witness, and leaving it empty means the
		// message-layer completion filter cannot mask the cardinality question.
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: () => 0,
		getUnconsumedOwnedTerminalJobIds: () => [],
		getPendingPromptCount: () => ({ available: true as const, count: 0 }),
		getActiveNotifyCount: () => 0,
		hasActiveNotify: () => false,
		getLaunchedBackgroundJobIds: () => [],
		liveTools: () => ["submit_and_exit", "read_files", "run_commands"],
	} as unknown as SdkSessionEventCoordinatorOptions)

	return {
		coordinator,
		tracker,
		translatorState,
		sessionId,
		taskId,
		store,
		uiState: () => uiState,
		transcript,
		metrics,
		lastDecision: () => lastDecision,
		decisionReasons,
	}
}
/**
 * One completion ATTEMPT through the canonical seam: `content_start`
 * materializes the partial `say:"completion_result"` row and `content_end`
 * finalizes it (partial:false). Neither step is an authorization.
 */
async function attemptCompletion(h: Harness, toolCallId: string, summary: string): Promise<void> {
	h.metrics.COMPLETION_ATTEMPTS += 1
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
	h.metrics.COMPLETION_MESSAGE_CREATIONS += 1
	// The persisted SDK transcript shape for this attempt (what the session
	// store persists and `sdkMessagesToClineMessages` reads back).
	h.transcript.push({
		role: "assistant",
		content: [{ type: "tool_use", id: toolCallId, name: "submit_and_exit", input: { summary } }],
	})
	h.transcript.push({
		role: "user",
		content: [{ type: "tool_result", tool_use_id: toolCallId, content: [{ type: "text", text: "acknowledged" }] }],
	})
}

/** Turn end: where the C10 completion commit is decided. */
async function endTurn(h: Harness, text: string): Promise<void> {
	await h.coordinator.handleSessionEvent(agentEvent(h.sessionId, { type: "done", reason: "completed", text, iterations: 1 }))
}

/** REAL Elm authority: an active run holds completion. */
async function elmStartRun(h: Harness, runId: string): Promise<void> {
	enqueueElmAuthorityRecord({ stage: "run_turn_started", sessionId: h.sessionId, runId })
	await flushElmAuthorityForSession(h.sessionId)
}

/** REAL Elm authority: the run finished, so the ActiveRun hold is released. */
async function elmEndRun(h: Harness, runId: string): Promise<void> {
	enqueueElmAuthorityRecord({ stage: "agent_turn_done", sessionId: h.sessionId, runId })
	await flushElmAuthorityForSession(h.sessionId)
}

function hydratedRows(h: Harness): ClineMessage[] {
	return sdkMessagesToClineMessages(h.transcript as never, new MessageIdMinter()) as unknown as ClineMessage[]
}

function liveRows(h: Harness): ClineMessage[] {
	return h.uiState().messages as unknown as ClineMessage[]
}

function measure(h: Harness): Metrics {
	const m = h.metrics
	m.PERSISTED_COMPLETION_MESSAGES = h.store.filter(isFinalizedCompletion).length
	m.RECEIVED_COMPLETION_MESSAGES = liveRows(h).filter(isFinalizedCompletion).length
	m.COMMITTED_UI_MESSAGES = liveRows(h).filter(isFinalizedCompletion).length
	m.RENDERED_SUCCESS_CARDS = liveRows(h).filter(isSuccessCard).length
	m.HYDRATED_SUCCESS_CARDS = hydratedRows(h).filter(isSuccessCard).length
	return m
}

function report(name: string, m: Metrics, extra: Record<string, unknown>): void {
	// Evidence is emitted, not inferred: the discriminator document quotes
	// this line verbatim.
	process.stdout.write(`[EAC-02A] ${name} ${JSON.stringify({ ...m, ...extra })}\n`)
}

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

// ---------------------------------------------------------------------------
// R01 — one task, one attempt, one authoritative authorization.
// ---------------------------------------------------------------------------
describe("R01 — ordinary completion", () => {
	it("R01: one attempt, one authorize → one completion row, one success card live and on reopen", async () => {
		const h = makeHarness({ sessionId: "sess-r01", taskId: "task-r01" })
		await attemptCompletion(h, "tc-r01-a", "R01 summary")
		await endTurn(h, "R01 summary")

		const m = measure(h)
		report("R01", m, {
			phase: h.tracker.currentPhase,
			decisionReasons: h.decisionReasons,
			persistedTs: h.store.filter(isFinalizedCompletion).map((r) => r.ts),
		})
		expect(h.lastDecision()).toBe("authorize")

		expect(m.COMPLETION_ATTEMPTS).toBe(1)
		expect(m.AUTHORIZED_COMPLETION_EFFECTS).toBe(1)
		expect(m.COMPLETION_MESSAGE_CREATIONS).toBe(1)
		expect(m.PERSISTED_COMPLETION_MESSAGES).toBe(1)
		expect(m.PUBLISHED_COMPLETION_MESSAGES).toBe(1)
		expect(m.RENDERED_SUCCESS_CARDS).toBe(1)
		// Live/reopened equivalence for the ordinary case.
		expect(m.HYDRATED_SUCCESS_CARDS).toBe(1)
		expect(h.tracker.currentPhase).toBe("completed")
	})
})

// ---------------------------------------------------------------------------
// R02 — held attempt, prerequisite resolved, second attempt authorized.
// ---------------------------------------------------------------------------
describe("R02 — held then authorized completion", () => {
	it("R02: the HELD attempt must NOT become a success card, live or after reopen", async () => {
		const h = makeHarness({ sessionId: "sess-r02", taskId: "task-r02" })
		// Legitimate prerequisite: the run is active, so the REAL Elm kernel holds.
		await elmStartRun(h, "run-r02-1")

		await attemptCompletion(h, "tc-r02-held", "HELD summary")
		await endTurn(h, "HELD summary")
		expect(h.lastDecision()).toBe("hold")

		// The prerequisite resolves (the run finished), then the agent re-issues.
		await elmEndRun(h, "run-r02-1")
		await attemptCompletion(h, "tc-r02-authorized", "AUTHORIZED summary")
		await endTurn(h, "AUTHORIZED summary")
		expect(h.lastDecision()).toBe("authorize")

		const m = measure(h)
		report("R02", m, {
			phase: h.tracker.currentPhase,
			liveRows: liveRows(h)
				.filter(isFinalizedCompletion)
				.map((r) => ({ ts: r.ts, marker: r.isAuthoritativelyCompletedResult === true, text: r.text })),
			hydrated: hydratedRows(h)
				.filter(isFinalizedCompletion)
				.map((r) => ({ marker: r.isAuthoritativelyCompletedResult === true, text: r.text })),
		})

		expect(m.COMPLETION_ATTEMPTS).toBe(2)
		expect(m.HELD_COMPLETION_ATTEMPTS).toBe(1)
		expect(m.AUTHORIZATION_DECISIONS).toEqual(["hold", "authorize"])
		// Exactly ONE authoritative completion effect.
		expect(m.AUTHORIZED_COMPLETION_EFFECTS).toBe(1)
		expect(m.RENDERED_SUCCESS_CARDS).toBe(1)
		// CORRECTED INVARIANT (ACT-CLINEMM-EAC-07-C1-CONTINUATION-03, Q07).
		//
		// ENTRY (RED, preserved in .factory/evidence/.../qualification.json):
		// HYDRATED_SUCCESS_CARDS was 2, because a hold that dispatched no
		// continuation left NO durable trace and the withheld attempt was
		// restored as an authoritative completion.
		//
		// With the production recorder connected, the HOLD is durable and keyed
		// by the proposal's own identity, so the restoration conserves the
		// authority: A(e) = L(e) = H(e) = 1.
		expect(m.HYDRATED_SUCCESS_CARDS).toBe(1)
		expect(m.HYDRATED_SUCCESS_CARDS).toBe(m.RENDERED_SUCCESS_CARDS)
		// The held attempt left no runtime-control marker in the persisted
		// transcript, which is the classification input the restoration path
		// reads (see R02-D for the isolated ablation).
		expect(m.PUBLISHED_RUNTIME_CONTROLS).toBe(0)
	})
})

// ---------------------------------------------------------------------------
// R03 — repeated HELD attempts followed by authorization.
// ---------------------------------------------------------------------------
describe("R03 — repeated completion attempts", () => {
	it("R03: three held attempts then one authorized → success cards must equal authorized effects", async () => {
		const h = makeHarness({ sessionId: "sess-r03", taskId: "task-r03" })
		await elmStartRun(h, "run-r03-1")

		await attemptCompletion(h, "tc-r03-h1", "HELD one")
		await endTurn(h, "HELD one")
		await attemptCompletion(h, "tc-r03-h2", "HELD two")
		await endTurn(h, "HELD two")

		await elmEndRun(h, "run-r03-1")
		await attemptCompletion(h, "tc-r03-ok", "AUTHORIZED")
		await endTurn(h, "AUTHORIZED")

		const m = measure(h)
		report("R03", m, {
			phase: h.tracker.currentPhase,
			decisions: m.AUTHORIZATION_DECISIONS,
			liveRows: liveRows(h)
				.filter(isFinalizedCompletion)
				.map((r) => ({ ts: r.ts, marker: r.isAuthoritativelyCompletedResult === true, text: r.text })),
			hydrated: hydratedRows(h)
				.filter(isFinalizedCompletion)
				.map((r) => ({ marker: r.isAuthoritativelyCompletedResult === true, text: r.text })),
		})

		expect(m.COMPLETION_ATTEMPTS).toBe(3)
		expect(m.AUTHORIZED_COMPLETION_EFFECTS).toBe(1)
		expect(m.HELD_COMPLETION_ATTEMPTS).toBe(2)
		// One authorized effect → one live success card.
		expect(m.RENDERED_SUCCESS_CARDS).toBe(1)
		// CORRECTED INVARIANT (EAC-07-C1-CONT03 Q07). ENTRY (RED, preserved in
		// evidence): three hydrated cards for one authorized effect — the
		// EAC-02 incident shape. Each held attempt now carries its own durable,
		// identity-bound hold provenance, so repeated holds stay withheld.
		expect(m.HYDRATED_SUCCESS_CARDS).toBe(1)
	})
})

// ---------------------------------------------------------------------------
// R04 — live versus reopened history for the SAME committed task history.
// ---------------------------------------------------------------------------
describe("R04 — live versus reopened history", () => {
	it("R04: the semantic completion-card inventory must agree between live and reopen", async () => {
		const h = makeHarness({ sessionId: "sess-r04", taskId: "task-r04" })
		await elmStartRun(h, "run-r04-1")
		await attemptCompletion(h, "tc-r04-held", "HELD")
		await endTurn(h, "HELD")
		await elmEndRun(h, "run-r04-1")
		await attemptCompletion(h, "tc-r04-ok", "AUTHORIZED")
		await endTurn(h, "AUTHORIZED")

		const m = measure(h)
		// Compare SETS, not just counts.
		const liveSet = liveRows(h)
			.filter(isSuccessCard)
			.map((r) => String(r.text))
			.sort()
		const hydratedSet = hydratedRows(h)
			.filter(isSuccessCard)
			.map((r) => String(r.text))
			.sort()
		report("R04", m, {
			liveSuccessTexts: liveSet,
			hydratedSuccessTexts: hydratedSet,
			publishedRuntimeControls: m.PUBLISHED_RUNTIME_CONTROLS,
		})

		expect(liveSet).toEqual(["AUTHORIZED"])
		// CORRECTED INVARIANT (EAC-07-C1-CONT03 Q07). ENTRY (RED, preserved in
		// evidence): reopened history exposed ["AUTHORIZED","HELD"] for the SAME
		// committed history. The held attempt's durable provenance now withholds
		// it, so the reopened card inventory EQUALS the live inventory.
		expect(hydratedSet).toEqual(["AUTHORIZED"])
		expect(hydratedSet).toEqual(liveSet)
	})
})

// ---------------------------------------------------------------------------
// R02-D — CAUSAL DISCRIMINATOR (isolated perturbation).
//
// Same lifecycle, same attempts, same decisions, same live publication. The
// ONLY difference: the persisted transcript carries the production
// runtime-control `completion_continuation_control` marker between the held
// attempt's tool_result and the next completion tool_use. That is precisely
// the input `sdkMessagesToClineMessages` reads to decide held-vs-committed.
// ---------------------------------------------------------------------------
describe("R02-D — classification-input discriminator", () => {
	it("R02-D: adding ONLY the persisted held marker collapses hydrated success cards to the authorized count", async () => {
		const h = makeHarness({ sessionId: "sess-r02d", taskId: "task-r02d" })
		await elmStartRun(h, "run-r02d-1")
		await attemptCompletion(h, "tc-r02d-held", "HELD summary")
		await endTurn(h, "HELD summary")
		expect(h.lastDecision()).toBe("hold")

		// PERTURBATION — the single varied condition.
		h.transcript.push({
			role: "user",
			metadata: { runtimeAuthority: "host_runtime_control", kind: "completion_continuation_control" },
			content: [{ type: "text", text: "[runtime-control: completion_continuation_control]" }],
		})

		await elmEndRun(h, "run-r02d-1")
		await attemptCompletion(h, "tc-r02d-ok", "AUTHORIZED summary")
		await endTurn(h, "AUTHORIZED summary")
		expect(h.lastDecision()).toBe("authorize")

		const m = measure(h)
		report("R02-D", m, {
			liveSuccessTexts: liveRows(h)
				.filter(isSuccessCard)
				.map((r) => String(r.text)),
			hydratedSuccessTexts: hydratedRows(h)
				.filter(isSuccessCard)
				.map((r) => String(r.text)),
		})

		// ACT-CLINEMM-EAC-07-C1-CONTINUATION-03: the baseline is now 1 because the
		// REAL hold decision is durably recorded by the production writer. The
		// isolated perturbation still holds (the LEGACY runtime-control vocabulary
		// withholds too), so both classification inputs agree — no regression of
		// the historical compatibility path. ENTRY (RED, preserved in evidence):
		// the unperturbed baseline was 2.
		expect(m.RENDERED_SUCCESS_CARDS).toBe(1)
		expect(m.HYDRATED_SUCCESS_CARDS).toBe(1)
	})
})

// ---------------------------------------------------------------------------
// R06 — the UNBOUND shadow selector input combination.
//
// ACT-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-03A inverted this observation.
// At EAC-02A the pinned expectation recorded the INCUMBENT selector output
// (`resumable/shadow`) because that combination matched neither UNBOUND guard.
// The EAC-03A ownership guard now refuses an UNBOUND shadow's terminal
// projection against a committed `completed` host phase, so the assertion
// pins the INTENDED presentation decision instead.
// ---------------------------------------------------------------------------
describe("R06 — UNBOUND shadow selection", () => {
	it("R06: committed host phase=completed vs UNBOUND shadow=resumable — the committed host phase wins", async () => {
		const out = selectTaskHeaderPresentation({
			canonicalShadowPhase: "resumable",
			currentLegacyPhase: "completed",
			seq: 93,
			// UNBOUND: the sampled shadow carries no TurnState-domain stamp.
		})
		process.stdout.write(`[EAC-02A] R06 ${JSON.stringify(out)}\n`)
		expect(out.phase).toBe("completed")
		expect(out.source).toBe("legacy")
		expect(out.seq).toBe(93)
		// The selector is a pure projection of the header; it consumes no
		// message input, so it cannot by itself change message visibility.
		expect(Object.keys(out).sort()).toEqual(["phase", "seq", "source"])
	})
})

// ---------------------------------------------------------------------------
// R07 — stale publication after an epoch replacement.
// The message application seam is the REAL webview reducer: an epoch fence
// travels on every message, so an obsolete-ownership publication must be
// rejected rather than applied.
// ---------------------------------------------------------------------------
describe("R07 — stale publication rejection", () => {
	it("R07: a completion row published under an older epoch or an older seq is not applied", () => {
		let state = createReplicaState()
		state = applyMessage(state, {
			ts: 10,
			type: "say",
			say: "completion_result",
			text: "epoch-2 completion",
			epoch: 2,
			seq: 5,
		} as never)
		expect(state.messages.filter((m) => m.say === "completion_result")).toHaveLength(1)

		// Stale epoch (obsolete ownership): rejected outright.
		const afterStaleEpoch = applyMessage(state, {
			ts: 11,
			type: "say",
			say: "completion_result",
			text: "epoch-1 straggler",
			epoch: 1,
			seq: 99,
		} as never)
		expect(afterStaleEpoch).toBe(state)
		expect(afterStaleEpoch.messages.filter((m) => m.say === "completion_result")).toHaveLength(1)

		// Older copy of the SAME identity: rejected (freshness gate).
		const afterStaleSeq = applyMessage(state, {
			ts: 10,
			type: "say",
			say: "completion_result",
			text: "stale duplicate",
			epoch: 2,
			seq: 4,
		} as never)
		expect(afterStaleSeq.messages.find((m) => m.ts === 10)?.text).toBe("epoch-2 completion")
	})
})
