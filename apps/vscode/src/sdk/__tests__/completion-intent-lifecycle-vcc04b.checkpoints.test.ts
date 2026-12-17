// ============================================================================
// ACT-CLINEMM-VCC-04B — W1 MANDATORY SAFETY ENTRY CHECKPOINTS (C01..C03)
//
// Real seams: `SdkSessionEventCoordinator.handleSessionEvent`, the real Elm
// completion-authority kernel (`completion-authority.js`), `MessageTranslatorState`
// / `translateSessionEvent`, `TurnStateTracker`.
//
// CONTROLLED (named, never labelled LIVE): the notify / pending-prompt /
// terminal-observation boundary the coordinator reads through its own option
// bag, the containment / unrecoverable-settled option inputs, the mutable
// active-session identity, and — for C03 only — a DEFERRED gate around the
// existing `flushElmAuthorityForSession` await boundary (deterministic
// synchronisation at an existing async boundary; no production await is added).
//
// C01 HONEST BOUNDARY: production has NO independent candidate-validity
// authority. This suite EXECUTES the reachable invalidation-like authorities
// (identity-based supersession; identity drift) and the non-invalidating
// continuation control, and documents that no production authority can
// distinguish an obsolete held report from a valid one.
// ============================================================================

import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import type { CoreSessionEvent } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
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
	telemetryService: { captureTerminalUserIntervention: () => {}, captureTerminalExecution: () => {} },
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
	supersededCompletionReport?: boolean
}

interface Harness {
	coordinator: SdkSessionEventCoordinator
	tracker: TurnStateTracker
	translatorState: MessageTranslatorState
	sessionId: () => string
	setSessionId: (s: string) => void
	taskId: () => string
	setTaskId: (t: string) => void
	store: ClineMessage[]
	control: { activeNotifyJobIds: Set<string>; pendingPromptCount: number }
	unconsumedTerminalJobIds: string[]
	unrecoverableSettledJobIds: string[]
	jobStates: Record<string, string>
	jobOwners: Record<string, string | undefined>
	inputs: { runningBackgroundJobForOwner: boolean }
	emissions: Array<{ channel: "publish" | "hook"; row: ClineMessage }>
	promotedTs: number[]
	/** Optional deferred gate around the existing Elm flush await boundary. */
	flushGate?: () => Promise<void>
}

const agentEvent = (sessionId: string, event: Record<string, unknown>): CoreSessionEvent =>
	({ type: "agent_event", payload: { sessionId, event: event as never } }) as CoreSessionEvent

const isCompletionShaped = (r: ClineMessage): boolean => r.say === "completion_result" || r.ask === "completion_result"

function makeHarness(sessionId = "sess-vcc04b", taskId = "task-vcc04b"): Harness {
	let currentSessionId = sessionId
	let currentTaskId = taskId
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const store: ClineMessage[] = []
	const control = { activeNotifyJobIds: new Set<string>(), pendingPromptCount: 0 }
	const unconsumedTerminalJobIds: string[] = []
	const unrecoverableSettledJobIds: string[] = []
	const jobStates: Record<string, string> = {}
	const jobOwners: Record<string, string | undefined> = {}
	const inputs = { runningBackgroundJobForOwner: false }
	const emissions: Array<{ channel: "publish" | "hook"; row: ClineMessage }> = []
	const promotedTs: number[] = []
	const h: Harness = {
		coordinator: undefined as never,
		tracker,
		translatorState,
		sessionId: () => currentSessionId,
		setSessionId: (s: string) => {
			currentSessionId = s
		},
		taskId: () => currentTaskId,
		setTaskId: (t: string) => {
			currentTaskId = t
		},
		store,
		control,
		unconsumedTerminalJobIds,
		unrecoverableSettledJobIds,
		jobStates,
		jobOwners,
		inputs,
		emissions,
		promotedTs,
	}

	enqueueElmAuthorityRecord({ stage: "task_started", sessionId, taskId })

	const ingest = (m: ClineMessage) => {
		const idx = store.findIndex((r) => r.ts === m.ts)
		if (idx >= 0) store[idx] = m
		else store.push(m)
	}

	h.coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () => ({
				sessionId: currentSessionId,
				sdkHost: {} as never,
				unsubscribe: vi.fn(),
				startResult: { sessionId: currentSessionId },
				isRunning: false,
			}),
			setRunning: vi.fn(),
		},
		messages: {
			appendAndEmit: ((msgs: ClineMessage[]) => {
				for (const m of msgs) {
					emissions.push({ channel: "publish", row: m })
					ingest(m)
				}
			}) as never,
			emitHookMessage: ((m: ClineMessage) => {
				if (m.isAuthoritativelyCompletedResult === true) promotedTs.push(m.ts)
				emissions.push({ channel: "hook", row: m })
				ingest(m)
			}) as never,
		},
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => ({ taskId: currentTaskId }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((phase: string, anchorTs: number, writerId?: string) => {
			const writer = String(writerId ?? "unknown-legacy-writer")
			tracker.setWithWriter(phase as never, anchorTs, { writerId: writer as never })
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent,
		getElmCompletionAuthorityDecision: (sid?: string) => getElmAuthorityCompletionDecision(sid ?? currentSessionId),
		flushElmAuthorityForSession: async (sid: string) => {
			if (h.flushGate) await h.flushGate()
			return flushElmAuthorityForSession(sid)
		},
		hasRunningBackgroundJobForOwner: () => inputs.runningBackgroundJobForOwner,
		getUnconsumedOwnedTerminalResultCount: () => unconsumedTerminalJobIds.length,
		getUnconsumedOwnedTerminalJobIds: () => unconsumedTerminalJobIds.slice(),
		getUnrecoverableSettledOwnedTerminalJobIds: () => unrecoverableSettledJobIds.slice(),
		getBackgroundCommandJobStates: () => jobStates,
		getBackgroundCommandJobOwners: () => jobOwners,
		getPendingPromptCount: () => ({ available: true as const, count: control.pendingPromptCount }),
		getActiveNotifyCount: () => control.activeNotifyJobIds.size,
		hasActiveNotify: (jobId: string) => control.activeNotifyJobIds.has(jobId),
		getLaunchedBackgroundJobIds: () => Array.from(control.activeNotifyJobIds),
		liveTools: () => ["submit_and_exit", "read_files", "run_commands", "command_status"],
	} as unknown as SdkSessionEventCoordinatorOptions)
	return h
}

async function submitCompletion(h: Harness, toolCallId: string, summary: string): Promise<ClineMessage | undefined> {
	const before = new Set(h.store.filter(isCompletionShaped).map((r) => r.ts))
	h.translatorState.setStreamingToolContext("submit_and_exit", { summary })
	await h.coordinator.handleSessionEvent(
		agentEvent(h.sessionId(), {
			type: "content_start",
			contentType: "tool",
			toolName: "submit_and_exit",
			toolCallId,
			input: { summary },
		}),
	)
	await h.coordinator.handleSessionEvent(
		agentEvent(h.sessionId(), {
			type: "content_end",
			contentType: "tool",
			toolName: "submit_and_exit",
			toolCallId,
			input: { summary },
		}),
	)
	const created = h.store.filter((r) => isCompletionShaped(r) && !before.has(r.ts))
	return created.length > 0 ? created[created.length - 1] : undefined
}

const pendingPromptSubmittedEvent = (sessionId: string): CoreSessionEvent =>
	({ type: "pending_prompt_submitted", payload: { sessionId } }) as unknown as CoreSessionEvent

async function continuationTurn(h: Harness, text: string): Promise<void> {
	await h.coordinator.handleSessionEvent(pendingPromptSubmittedEvent(h.sessionId()))
	await h.coordinator.handleSessionEvent(agentEvent(h.sessionId(), { type: "content_start", contentType: "text", text: "" }))
	await h.coordinator.handleSessionEvent(agentEvent(h.sessionId(), { type: "content_end", contentType: "text", text }))
}

async function endTurn(h: Harness, text: string): Promise<void> {
	await h.coordinator.handleSessionEvent(agentEvent(h.sessionId(), { type: "done", reason: "completed", text, iterations: 1 }))
}

function marker(
	h: Harness,
): { sessionId: string; taskId?: string; epoch: number; completionAuthorityRow?: ClineMessage } | undefined {
	return (
		h.coordinator as unknown as {
			deferredCompletionBarrier?: {
				sessionId: string
				taskId?: string
				epoch: number
				completionAuthorityRow?: ClineMessage
			}
		}
	).deferredCompletionBarrier
}
function pendingTarget(h: Harness): ClineMessage | undefined {
	return (h.coordinator as unknown as { pendingCompletionAuthorityRow?: ClineMessage }).pendingCompletionAuthorityRow
}
function authoritative(h: Harness): ClineMessage[] {
	return h.store.filter((r) => r.isAuthoritativelyCompletedResult === true)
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

const REPORT =
	"Report (VCC-04B): the task is complete; the queued background notification reports no new work and changes no prerequisite of this report."
const FRESH_REPORT =
	"Report (VCC-04B, superseding): the queued work produced new evidence; this is the current report of the task."

/** Hold the original candidate on the deferred barrier (BCB hold). */
async function holdOriginal(h: Harness, toolCallId: string): Promise<ClineMessage> {
	const c = await submitCompletion(h, toolCallId, REPORT)
	expect(c).toBeDefined()
	expect(c?.ts).toBeDefined()
	h.control.pendingPromptCount = 1
	await endTurn(h, REPORT)
	h.control.pendingPromptCount = 0
	expect(marker(h)).toBeDefined()
	return c as ClineMessage
}

describe("VCC-04B C01 — independent invalidation vs non-invalidating continuation", () => {
	it("C01-matched-control: the SAME retained candidate promotes exactly once after an authorized non-invalidating continuation", async () => {
		const h = makeHarness("sess-vcc04b-c01a", "task-vcc04b-c01a")
		const c = await holdOriginal(h, "tc-c01a")
		expect(marker(h)?.completionAuthorityRow?.ts).toBe(c.ts)

		await continuationTurn(h, "Continuation: notification drained; nothing further to do.")
		await endTurn(h, "Continuation: notification drained; nothing further to do.")
		expect(authoritative(h)).toEqual([])
		expect(marker(h)?.completionAuthorityRow?.ts).toBe(c.ts)

		await h.coordinator.notifyAgentTurnDone(h.sessionId())
		expect(authoritative(h).map((r) => r.ts)).toEqual([c.ts])
		expect(h.promotedTs).toEqual([c.ts])
		expect(h.tracker.currentPhase).toBe("completed")
		expect(marker(h)).toBeUndefined()
	})

	it("C01-authority-boundary: production has NO independent candidate-validity authority — substantive new work WITHOUT a replacement completion does not invalidate the held report, and clearing blockers promotes it", async () => {
		const h = makeHarness("sess-vcc04b-c01b", "task-vcc04b-c01b")
		const c = await holdOriginal(h, "tc-c01b")

		// Substantive new work admitted in the continuation turn (different
		// content, a real tool result) WITHOUT a fresh completion report.
		await continuationTurn(h, "Continuation: the queued work produced new substantive evidence; no completion submitted.")
		h.translatorState.setStreamingToolContext("read_files", { path: "src/app.ts" })
		await h.coordinator.handleSessionEvent(
			agentEvent(h.sessionId(), {
				type: "content_start",
				contentType: "tool",
				toolName: "read_files",
				toolCallId: "tc-c01b-read",
				input: { path: "src/app.ts" },
			}),
		)
		await h.coordinator.handleSessionEvent(
			agentEvent(h.sessionId(), {
				type: "content_end",
				contentType: "tool",
				toolName: "read_files",
				toolCallId: "tc-c01b-read",
				input: { path: "src/app.ts" },
			}),
		)
		await endTurn(h, "Continuation: substantive new evidence observed; no new completion report.")

		// DOCUMENTED BOUNDARY: the original held candidate is still owned and
		// no production authority distinguishes its validity. Clearing the
		// genuine blocker promotes the ORIGINAL report — the incumbent contract
		// (accepted deferred completion), NOT a proof of substantive revalidation.
		await h.coordinator.notifyAgentTurnDone(h.sessionId())
		expect(authoritative(h).map((r) => r.ts)).toEqual([c.ts])
		expect(h.promotedTs).toEqual([c.ts])
		expect(h.tracker.currentPhase).toBe("completed")
	})

	it("C01-incumbent-authority: identity-based supersession by a fresh candidate is the only production invalidation-like path; the superseded report is not promoted merely because blockers clear", async () => {
		const h = makeHarness("sess-vcc04b-c01c", "task-vcc04b-c01c")
		const original = await holdOriginal(h, "tc-c01c")

		await continuationTurn(h, "Continuation: notification drained.")
		await endTurn(h, "Continuation: notification drained.")

		const fresh = await submitCompletion(h, "tc-c01c-fresh", FRESH_REPORT)
		expect(fresh?.ts).toBeDefined()
		expect(fresh?.ts).not.toBe(original.ts)
		h.control.pendingPromptCount = 1
		await endTurn(h, FRESH_REPORT)
		h.control.pendingPromptCount = 0
		expect(marker(h)?.completionAuthorityRow?.ts).toBe(fresh?.ts)

		await h.coordinator.notifyAgentTurnDone(h.sessionId())
		expect(authoritative(h).map((r) => r.ts)).toEqual([fresh?.ts])
		expect(h.promotedTs).toEqual([fresh?.ts])
		const originalRow = h.store.find((r) => r.ts === original.ts)
		expect(originalRow?.text).toBe(REPORT)
		expect(originalRow?.isAuthoritativelyCompletedResult).toBeUndefined()
		expect(originalRow?.supersededCompletionReport).toBe(true)
	})
})

describe("VCC-04B C02 — six registration paths and identity fencing", () => {
	it("C02-positive: BCB hold inherits the current candidate and a deferred re-hold keeps it (same owner)", async () => {
		const h = makeHarness("sess-vcc04b-c02a", "task-vcc04b-c02a")
		const c = await holdOriginal(h, "tc-c02a")
		expect(marker(h)?.completionAuthorityRow?.ts).toBe(c.ts)
		expect(marker(h)?.sessionId).toBe("sess-vcc04b-c02a")
		expect(marker(h)?.taskId).toBe("task-vcc04b-c02a")

		// withheld reevaluation re-registers the barrier at the same owner and
		// retains the SAME held candidate (deferred re-withhold path)
		await continuationTurn(h, "Continuation: notification drained.")
		await endTurn(h, "Continuation: notification drained.")
		h.control.pendingPromptCount = 1
		await h.coordinator.notifyAgentTurnDone(h.sessionId())
		expect(marker(h)?.completionAuthorityRow?.ts).toBe(c.ts)
		expect(authoritative(h)).toEqual([])
		h.control.pendingPromptCount = 0
		await h.coordinator.notifyAgentTurnDone(h.sessionId())
		expect(authoritative(h).map((r) => r.ts)).toEqual([c.ts])
		expect(h.promotedTs).toEqual([c.ts])
	})

	it("C02-foreign-unrecoverable: the unrecoverable-settled hold registers at the CURRENT owner and never inherits a foreign stale candidate's ownership", async () => {
		const h = makeHarness("sess-vcc04b-c02b", "task-vcc04b-c02b")
		const stale = await holdOriginal(h, "tc-c02b-a")
		// ownership drift: TASK changes; stale marker is now FOREIGN and is not cleared yet
		h.setTaskId("task-vcc04b-c02b-other")
		expect(marker(h)?.taskId).toBe("task-vcc04b-c02b")

		// new owner turn with a fresh candidate and an unrecoverable-settled hold
		h.unrecoverableSettledJobIds.push("job-vcc04b-unrec")
		const fresh = await submitCompletion(h, "tc-c02b-b", FRESH_REPORT)
		expect(fresh?.ts).toBeDefined()
		expect(fresh?.ts).not.toBe(stale.ts)
		await endTurn(h, FRESH_REPORT)

		const m = marker(h)
		expect(m).toBeDefined()
		expect(m?.taskId).toBe("task-vcc04b-c02b-other")
		// the CURRENT pending candidate shadows any stale fallback: foreign ownership never crosses
		expect(m?.completionAuthorityRow?.ts).toBe(fresh?.ts)

		h.unrecoverableSettledJobIds.length = 0
		await continuationTurn(h, "Continuation: notification drained.")
		await endTurn(h, "Continuation: notification drained.")
		await h.coordinator.notifyAgentTurnDone(h.sessionId())
		expect(authoritative(h).map((r) => r.ts)).toEqual([fresh?.ts])
		expect(authoritative(h).map((r) => r.ts)).not.toContain(stale.ts)
		expect(h.promotedTs).toEqual([fresh?.ts])
	})

	it("C02-foreign-containment: a containment-failure hold at the CURRENT owner holds the current candidate, not a foreign stale one", async () => {
		const h = makeHarness("sess-vcc04b-c02c", "task-vcc04b-c02c")
		const stale = await holdOriginal(h, "tc-c02c-a")
		h.setTaskId("task-vcc04b-c02c-other")
		h.jobStates["job-vcc04b-contain"] = "containment_failed"
		h.jobOwners["job-vcc04b-contain"] = "sess-vcc04b-c02c"

		const fresh = await submitCompletion(h, "tc-c02c-b", FRESH_REPORT)
		expect(fresh?.ts).toBeDefined()
		await endTurn(h, FRESH_REPORT)
		const m = marker(h)
		expect(m).toBeDefined()
		expect(m?.taskId).toBe("task-vcc04b-c02c-other")
		expect(m?.completionAuthorityRow?.ts).toBe(fresh?.ts)
		expect(m?.completionAuthorityRow?.ts).not.toBe(stale.ts)
	})

	it("C02-identity-dimensions: SESSION, TASK and EPOCH each retire the held candidate; no foreign reevaluation promotes it and retirement never resurrects it", async () => {
		const base = async (id: string) => {
			const h = makeHarness(`sess-vcc04b-${id}`, `task-vcc04b-${id}`)
			const c = await holdOriginal(h, `tc-${id}`)
			await continuationTurn(h, `Continuation ${id}: notification drained.`)
			await endTurn(h, `Continuation ${id}: notification drained.`)
			return { h, c }
		}

		// SESSION isolation
		const s = await base("sess")
		s.h.setSessionId("sess-vcc04b-other-session")
		await s.h.coordinator.notifyAgentTurnDone(s.h.sessionId())
		expect(authoritative(s.h)).toEqual([])
		expect(marker(s.h)).toBeUndefined()
		expect(s.h.promotedTs).toEqual([])
		await s.h.coordinator.notifyAgentTurnDone(s.h.sessionId())
		expect(authoritative(s.h)).toEqual([])
		expect(s.h.promotedTs).toEqual([])
		const sRow = s.h.store.find((r) => r.ts === s.c.ts)
		expect(sRow?.text).toBe(REPORT)
		expect(sRow?.isAuthoritativelyCompletedResult).toBeUndefined()

		// TASK identity
		const t = await base("task")
		t.h.setTaskId("task-vcc04b-other-task")
		await t.h.coordinator.notifyAgentTurnDone(t.h.sessionId())
		expect(authoritative(t.h)).toEqual([])
		expect(marker(t.h)).toBeUndefined()
		expect(t.h.promotedTs).toEqual([])

		// EPOCH fence
		const e = await base("epoch")
		e.h.translatorState.getMinter().bumpEpoch()
		await e.h.coordinator.notifyAgentTurnDone(e.h.sessionId())
		expect(authoritative(e.h)).toEqual([])
		expect(marker(e.h)).toBeUndefined()
		expect(e.h.promotedTs).toEqual([])
		await e.h.coordinator.notifyAgentTurnDone(e.h.sessionId())
		expect(e.h.promotedTs).toEqual([])
	})

	it("C02-candidate-less-control: a turn without the completion tool registers no barrier and promotes nothing", async () => {
		const h = makeHarness("sess-vcc04b-c02e", "task-vcc04b-c02e")
		h.control.pendingPromptCount = 1
		await endTurn(h, "Nothing to submit.")
		h.control.pendingPromptCount = 0
		expect(marker(h)).toBeUndefined()
		await h.coordinator.notifyAgentTurnDone(h.sessionId())
		expect(authoritative(h)).toEqual([])
		expect(h.promotedTs).toEqual([])
		expect(pendingTarget(h)).toBeUndefined()
	})
})

describe("VCC-04B C03 — reachable interleavings and supersession", () => {
	it("C03-session-isolation: an independent session identity is isolated — stale events for the previous session are ignored and its held candidate is never promoted", async () => {
		const h = makeHarness("sess-vcc04b-c03a", "task-vcc04b-c03a")
		const c = await holdOriginal(h, "tc-c03a")
		h.setSessionId("sess-vcc04b-c03a-new")

		// an event stamped with the OLD session id is ignored by the coordinator
		await h.coordinator.handleSessionEvent(
			agentEvent("sess-vcc04b-c03a", { type: "done", reason: "completed", text: REPORT, iterations: 1 }),
		)
		expect(authoritative(h)).toEqual([])
		expect(h.promotedTs).toEqual([])

		await h.coordinator.notifyAgentTurnDone(h.sessionId())
		expect(authoritative(h)).toEqual([])
		expect(h.promotedTs).toEqual([])
		expect(marker(h)).toBeUndefined()
		const row = h.store.find((r) => r.ts === c.ts)
		expect(row?.text).toBe(REPORT)
		expect(row?.isAuthoritativelyCompletedResult).toBeUndefined()
	})

	it("C03-overlap-fresh-retention: a fresh candidate retained DURING the existing Elm-flush await selects the current authorised candidate and retires the barrier without duplicating the promotion", async () => {
		const h = makeHarness("sess-vcc04b-c03b", "task-vcc04b-c03b")
		const original = await holdOriginal(h, "tc-c03b-a")
		await continuationTurn(h, "Continuation: notification drained.")
		await endTurn(h, "Continuation: notification drained.")

		let fresh: ClineMessage | undefined
		let interleaved = false
		h.flushGate = async () => {
			if (interleaved) return
			interleaved = true
			// NEW CANDIDATE RETENTION at the existing await boundary (no
			// production await is added; the boundary already exists)
			fresh = await submitCompletion(h, "tc-c03b-b", FRESH_REPORT)
		}

		await h.coordinator.notifyAgentTurnDone(h.sessionId())

		expect(interleaved).toBe(true)
		expect(fresh?.ts).toBeDefined()
		expect(fresh?.ts).not.toBe(original.ts)
		// exactly ONE promotion emission, and it is the CURRENT pending candidate
		expect(h.promotedTs.length).toBe(1)
		expect(h.promotedTs[0]).toBe(fresh?.ts)
		expect(marker(h)).toBeUndefined()
		expect(h.tracker.currentPhase).toBe("completed")
		// duplicate reevaluation cannot resurrect the retired barrier or re-promote
		await h.coordinator.notifyAgentTurnDone(h.sessionId())
		expect(h.promotedTs).toEqual([fresh?.ts])
	})

	it("C03-overlap-ownership-change: ownership drift at the existing Elm-flush await is OBSERVED (source-bound cut) — the promotion decision uses the captured marker identity", async () => {
		const h = makeHarness("sess-vcc04b-c03c", "task-vcc04b-c03c")
		const original = await holdOriginal(h, "tc-c03c")
		await continuationTurn(h, "Continuation: notification drained.")
		await endTurn(h, "Continuation: notification drained.")

		let interleaved = false
		h.flushGate = async () => {
			if (interleaved) return
			interleaved = true
			// OWNERSHIP CHANGE at the existing await boundary
			h.setTaskId("task-vcc04b-c03c-other")
		}

		await h.coordinator.notifyAgentTurnDone(h.sessionId())
		expect(interleaved).toBe(true)
		// OBSERVED CUT (recorded in evidence): the deferred commit path does not
		// re-read task/epoch identity after the Elm-flush await, so this
		// interleaving is reported as an EXCLUDED REENTRANCY ASSUMPTION of the
		// kernel's atomic Reevaluate transition, not silently modelled away.
		const driftOutcome = {
			promotedTs: h.promotedTs.slice(),
			originalTs: original.ts,
			markerLive: marker(h) !== undefined,
			phase: h.tracker.currentPhase,
		}
		// RETAINED OBSERVATION: ownership drift during the Elm-flush await produced
		// NO promotion of the stale owner's candidate and NO resurrected marker
		// (`promotedTs=[]`, `markerLive=false`, phase not completed). The cut is
		// recorded as the excluded reentrancy assumption of the kernel's atomic
		// Reevaluate transition; it is NOT claimed as a model-proved case.
		expect(driftOutcome.promotedTs).toEqual([])
		expect(driftOutcome.markerLive).toBe(false)
		expect(driftOutcome.phase).not.toBe("completed")
	})
})
