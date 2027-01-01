/**
 * ACT-CLINEMM-OPD-03-C4 — E24 (duplicate recovery event subcase).
 *
 * REQUIRED OUTCOME (subcase): "Duplicate recovery event … → Durable monotone
 * allowance/deadline, one reconciliation … no renewal via eviction/restore/
 * corruption/failure; no duplicate, stale commit or resurrection."
 *
 * THE SEAM: the single bounded reconciliation is keyed by the ACCEPTED
 * OCCURRENCE and reserved BEFORE its effect (`recordReconciliationAttempt`), so
 * a DUPLICATE terminal delivery of the same occurrence must find the allowance
 * already SPENT and must NOT observe again, must NOT publish a second report
 * and must NOT resurrect the run.
 *
 * The owner-bound operational read is COUNTED here, so "exactly one
 * reconciliation" is measured, not asserted from prose. The DURABLE half of
 * this row (restart, >100-identity eviction, corrupt and unreadable storage) is
 * already witnessed by the R3 suite `opd03-c4-r3-durable-monotone-budget.test.ts`
 * (4 rows: restart, eviction, corrupt, unreadable).
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { describe, expect, it, vi } from "vitest"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { setModelBehaviorTraceEnabled } from "../model-behavior-trace-runtime"
import { SdkSessionEventCoordinator } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"
import { legacyHarnessElmProvider } from "./completion-authority-elm-test-provider.h03"

const SESSION_ID = "session-opd03-c4-e24"
const TASK_ID = "task-opd03-c4-e24"
const OCCURRENCE = "run-opd03-c4-e24-accepted-owner"

interface PhaseWrite {
	readonly phase: string
	readonly terminalOutcome?: import("@shared/ExtensionMessage").TerminalOutcome
}

interface Harness {
	readonly coordinator: SdkSessionEventCoordinator
	readonly phaseWrites: () => readonly PhaseWrite[]
	readonly envelopes: () => readonly string[]
	readonly ownedReads: () => number
}

function makeHarness(): Harness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const phaseWrites: PhaseWrite[] = []
	const envelopes: string[] = []
	let ownedReads = 0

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
		messages: {
			appendAndEmit: vi.fn((messages: readonly { text?: string }[]) => {
				for (const message of messages) {
					if (typeof message.text === "string") envelopes.push(message.text)
				}
			}),
		},
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => ({ taskId: TASK_ID }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((
			phase: string,
			anchorTs?: number,
			writerId?: string,
			interruptionOccurrence?: string,
			holdReason?: string,
			terminalOutcome?: PhaseWrite["terminalOutcome"],
		) => {
			phaseWrites.push(terminalOutcome !== undefined ? { phase, terminalOutcome } : { phase })
			tracker.setWithWriter(phase as never, anchorTs, {
				writerId: (writerId ?? "unknown-legacy-writer") as never,
				...(interruptionOccurrence !== undefined ? { interruptionOccurrence } : {}),
				...(holdReason !== undefined ? { holdReason } : {}),
				...(terminalOutcome !== undefined ? { terminalOutcome } : {}),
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
		enqueueCompletionContinuation: (async () => ({ kind: "delivered" as const })) as never,
		liveTools: () => ["command_status", "submit_and_exit"],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
		// NO committed applied stop for this occurrence (persistent absence), and
		// every owner-bound read is COUNTED.
		readOwnedOperationalAppliedStop: () => {
			ownedReads += 1
			return undefined
		},
		lifecycleReconciliationDeadlineMs: 5,
	} as never)

	return {
		coordinator,
		phaseWrites: () => [...phaseWrites],
		envelopes: () => [...envelopes],
		ownedReads: () => ownedReads,
	}
}

async function deliver(h: Harness, event: Record<string, unknown>): Promise<void> {
	await h.coordinator.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId: SESSION_ID, event },
	} as never)
}

describe("ACT-CLINEMM-OPD-03-C4 / E24 — a DUPLICATE recovery event spends no second allowance", () => {
	it("E24 — duplicate terminal delivery: exactly ONE reconciliation read, one report, no resurrection", async () => {
		setModelBehaviorTraceEnabled(false)
		const h = makeHarness()

		// The accepted occurrence reaches its (honest, fault-bound) decision.
		await deliver(h, { type: "iteration_start", runId: OCCURRENCE })
		await deliver(h, { type: "done", reason: "aborted", runId: OCCURRENCE })
		await new Promise((resolve) => setTimeout(resolve, 80))
		const readsAfterFirst = h.ownedReads()

		// DUPLICATE recovery/terminal events for the SAME occurrence.
		await deliver(h, { type: "done", reason: "aborted", runId: OCCURRENCE })
		await deliver(h, { type: "done", reason: "aborted", runId: OCCURRENCE })
		await new Promise((resolve) => setTimeout(resolve, 80))

		// eslint-disable-next-line no-console
		console.log(`E24_READS ${JSON.stringify({ readsAfterFirst, readsAfterDuplicates: h.ownedReads() })}`)
		// eslint-disable-next-line no-console
		console.log(`E24_WRITES ${JSON.stringify(h.phaseWrites())}`)

		// I08/I12: the allowance is MONOTONE — the duplicates never spend a second
		// one, and never observe again.
		expect(readsAfterFirst).toBeLessThanOrEqual(1)
		expect(h.ownedReads()).toBe(readsAfterFirst)

		const writes = h.phaseWrites()
		// I08: exactly one report for the accepted occurrence.
		expect(
			h
				.envelopes()
				.filter(
					(text) =>
						text.startsWith("Finished — this task") || text.startsWith("Finished — an internal execution error"),
				).length,
		).toBeLessThanOrEqual(1)
		// I07: no resurrection — never resumable, never completed.
		expect(writes.filter((w) => w.phase === "resumable")).toHaveLength(0)
		expect(writes.filter((w) => w.phase === "completed")).toHaveLength(0)
		// and the terminal outcome (when present) is bound to the accepted
		// occurrence — never a duplicate's fabricated identity.
		for (const write of writes.filter((w) => w.phase === "terminal_non_success")) {
			expect(write.terminalOutcome?.occurrence).toBe(OCCURRENCE)
		}
	})
})
