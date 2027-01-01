/**
 * ACT-CLINEMM-OPD-03-C4 — E01 (required causal/production-path anchor).
 *
 * REQUIRED OUTCOME: "Incident analogue: root blocker, partial report, matching
 * applied completion dead end (separately trace OFF and ON, same operational
 * facts, fresh owner) → C4 GREEN identical typed terminal non-success where no
 * drain, exact retained report, no Resume; root not attested/verified; no
 * required diagnostic record."
 *
 * WHAT IS REAL: the REAL `SdkSessionEventCoordinator` terminal receiving
 * boundary (the accepted-non-success writer), the REAL translator/turn state,
 * the REAL compiled Elm lifecycle decision through the production bridge, and
 * the runtime's OWN committed applied-stop fact.
 *
 * THE DISCRIMINATION: the SAME operational facts under diagnostic tracing OFF
 * and ON must yield the IDENTICAL typed lifecycle decision (I10). The decision
 * comes from the operational applied-stop fact, never from a retained
 * diagnostic record.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import type { AgentAppliedStopRecord } from "@cline/shared"
import { describe, expect, it, vi } from "vitest"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { setModelBehaviorTraceEnabled } from "../model-behavior-trace-runtime"
import { SdkSessionEventCoordinator } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"
import { legacyHarnessElmProvider } from "./completion-authority-elm-test-provider.h03"

const SESSION_ID = "session-opd03-c4-e01"
const TASK_ID = "task-opd03-c4-e01"
const OCCURRENCE = "run-opd03-c4-e01-accepted-owner"

/** The runtime's committed APPLIED completion-dead-end stop. */
function deadEndAppliedStop(): AgentAppliedStopRecord {
	return {
		schemaVersion: 1,
		runId: OCCURRENCE,
		terminalStatus: "aborted",
		applicationOutcome: "applied",
		abortOrigin: "runtime_controlled_stop",
		stopAuthority: "completion_gate",
		stopReason: "completion_hold_dead_end",
	} as AgentAppliedStopRecord
}

interface PhaseWrite {
	readonly phase: string
	readonly terminalOutcome?: import("@shared/ExtensionMessage").TerminalOutcome
}

interface Harness {
	readonly coordinator: SdkSessionEventCoordinator
	readonly phaseWrites: () => readonly PhaseWrite[]
	readonly envelopes: () => readonly string[]
}

function makeHarness(): Harness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const phaseWrites: PhaseWrite[] = []
	const envelopes: string[] = []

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
	} as never)

	return {
		coordinator,
		phaseWrites: () => [...phaseWrites],
		envelopes: () => [...envelopes],
	}
}

async function deliver(h: Harness, event: Record<string, unknown>): Promise<void> {
	await h.coordinator.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId: SESSION_ID, event },
	} as never)
}

/**
 * The incident analogue: partial report committed, then the interrupted end.
 *
 * ACT-CLINEMM-OPD-03-C6 — BC/E21: the applied-stop FACT travels on the SAME
 * terminal `done` event, exactly as the real runtime producer and its adapter
 * emit it. The predecessor witness injected the fact through a test-only
 * `readOwnedOperationalAppliedStop` supplier that NO production caller ever
 * provided; that supplier is removed, so this witness now exercises the REAL
 * owner-correlated carrier (terminal event -> translator slot -> coordinator
 * -> compiled Elm decision).
 */
async function driveIncident(h: Harness, fact: AgentAppliedStopRecord): Promise<void> {
	await deliver(h, { type: "iteration_start", runId: OCCURRENCE })
	await deliver(h, {
		type: "content_start",
		contentType: "tool",
		toolName: "submit_and_exit",
		toolCallId: "call-e01-1",
		input: { summary: "partial delivery D2" },
	})
	await deliver(h, {
		type: "content_end",
		contentType: "tool",
		toolName: "submit_and_exit",
		toolCallId: "call-e01-1",
	})
	await deliver(h, { type: "done", reason: "aborted", runId: OCCURRENCE, appliedStop: fact })
}

/** Run the incident with an explicit diagnostic-tracing mode. */
async function runIncident(traceEnabled: boolean) {
	setModelBehaviorTraceEnabled(traceEnabled)
	const h = makeHarness()
	await driveIncident(h, deadEndAppliedStop())
	await new Promise((resolve) => setTimeout(resolve, 80))
	const writes = h.phaseWrites()
	const terminal = writes.filter((w) => w.phase === "terminal_non_success")
	return { h, writes, terminal }
}

describe("ACT-CLINEMM-OPD-03-C4 / E01 — identical typed terminal with tracing OFF and ON", () => {
	it("E01 — same operational facts, same decision: truthful terminal non-success, report retained, no Resume", async () => {
		const off = await runIncident(false)
		const on = await runIncident(true)

		// eslint-disable-next-line no-console
		console.log(`E01_OFF ${JSON.stringify(off.terminal)}`)
		// eslint-disable-next-line no-console
		console.log(`E01_ON ${JSON.stringify(on.terminal)}`)

		// I10: the SAME operational facts produce the IDENTICAL typed decision in
		// both trace modes — the decision never depends on a diagnostic record.
		expect(off.terminal).toHaveLength(1)
		expect(on.terminal).toHaveLength(1)
		expect(on.terminal[0]?.terminalOutcome).toEqual(off.terminal[0]?.terminalOutcome)
		expect(off.terminal[0]?.terminalOutcome).toMatchObject({
			kind: "terminal_non_success",
			disposition: "blocked",
			cause: "completion_hold_dead_end",
			occurrence: OCCURRENCE,
		})

		// I07: no actionable Resume in either mode.
		expect(off.writes.filter((w) => w.phase === "resumable")).toHaveLength(0)
		expect(on.writes.filter((w) => w.phase === "resumable")).toHaveLength(0)

		// I06: the deterministic completion envelope, once per accepted occurrence,
		// and the partial report is retained (never replaced by a success card).
		for (const mode of [off, on]) {
			const terminalEnvelopes = mode.h
				.envelopes()
				.filter((text) => text.startsWith("Finished — this task did not complete."))
			expect(terminalEnvelopes).toHaveLength(1)
			expect(mode.h.envelopes()).toContain("partial delivery D2")
		}
	})
})
