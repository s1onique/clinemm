/**
 * ACT-CLINEMM-OPD-03-C5 — GENUINE PRE-REPAIR CAUSAL REDs FOR P0-A / P0-B / P0-C.
 *
 * These witnesses are RED on the UNMODIFIED C4 subject (HEAD a2a26ecf). Each
 * one binds an ACTUAL production fact, not a fixture constant:
 *
 *   C5-A  the production `SdkController` composition supplies NO owner-bound
 *         operational applied-stop provider, so a runtime-committed
 *         applied-stop fact that becomes visible after terminal ingress can
 *         never be observed;
 *   C5-B1 the reservation is a `setGlobalStateBatch` cache write: the real
 *         `StateManager` persists on a 500 ms debounce and returns `void`,
 *         while the coordinator's default reconciliation deadline is 250 ms,
 *         and the coordinator never awaits an acknowledgement;
 *   C5-B2 `hasReconciliationAttempt` returns `retiredCount > 0` for EVERY
 *         absent key, so after >100 occurrences a GENUINELY FRESH,
 *         independently known owner is permanently ineligible;
 *   C5-C  the recovery reservation and scheduling happen in TypeScript BEFORE
 *         the compiled Elm decision, and the Elm `admit_reconciliation`
 *         effect falls through to a no-op.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import type { AgentAppliedStopRecord } from "@cline/shared"
import { describe, expect, it, vi } from "vitest"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { setModelBehaviorTraceEnabled } from "../model-behavior-trace-runtime"
import { SdkSessionEventCoordinator } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"
import { legacyHarnessElmProvider } from "./completion-authority-elm-test-provider.h03"

const REPO_ROOT = resolve(__dirname, "../../../../..")
const CONTROLLER_SOURCE = readFileSync(resolve(REPO_ROOT, "apps/vscode/src/sdk/SdkController.ts"), "utf8")
const COORDINATOR_SOURCE = readFileSync(resolve(REPO_ROOT, "apps/vscode/src/sdk/sdk-session-event-coordinator.ts"), "utf8")
const STATE_MANAGER_SOURCE = readFileSync(resolve(REPO_ROOT, "apps/vscode/src/core/storage/StateManager.ts"), "utf8")

const SESSION_ID = "session-opd03-c5-red"
const TASK_ID = "task-opd03-c5-red"
const OCCURRENCE = "run-opd03-c5-accepted-owner"
const RECONCILIATION_BUDGET_KEY = "clineLifecycleReconciliationAttempts"

/** The runtime's OWN committed applied-stop fact (the incident shape). */
function committedAppliedDeadEnd(occurrence = OCCURRENCE): AgentAppliedStopRecord {
	return {
		schemaVersion: 1,
		runId: occurrence,
		terminalStatus: "aborted",
		applicationOutcome: "applied",
		abortOrigin: "runtime_controlled_stop",
		stopAuthority: "completion_gate",
		stopReason: "completion_hold_dead_end",
	} as AgentAppliedStopRecord
}

interface PhaseWrite {
	readonly phase: string
	readonly writerId: string | undefined
	readonly terminalOutcome?: import("@shared/ExtensionMessage").TerminalOutcome
}

/**
 * A FAITHFUL model of the REAL `StateManager` persistence semantics verified
 * from `apps/vscode/src/core/storage/StateManager.ts`: `setGlobalStateBatch`
 * updates the in-process cache SYNCHRONOUSLY and schedules the durable write
 * on a `PERSISTENCE_DELAY_MS` debounce; it returns `void` — there is no
 * acknowledgement channel the caller can await.
 */
function makeDeferredDurableStore(disk: Map<string, unknown>) {
	const cache = new Map<string, unknown>(disk)
	const pending = new Set<string>()
	let timer: ReturnType<typeof setTimeout> | null = null
	return {
		cache,
		disk,
		getGlobalStateKey: (key: string) => cache.get(key),
		setGlobalStateBatch: (batch: Record<string, unknown>) => {
			for (const [key, value] of Object.entries(batch)) {
				cache.set(key, value)
				pending.add(key)
			}
			if (timer) clearTimeout(timer)
			timer = setTimeout(() => {
				for (const key of pending) disk.set(key, cache.get(key))
				pending.clear()
				timer = null
			}, 500)
		},
		dispose: () => {
			if (timer) clearTimeout(timer)
		},
	}
}

interface Harness {
	readonly coordinator: SdkSessionEventCoordinator
	readonly tracker: TurnStateTracker
	readonly translatorState: MessageTranslatorState
	readonly phaseWrites: () => readonly PhaseWrite[]
}

/**
 * The PRODUCTION-SHAPED composition: exactly the coordinator options the real
 * `SdkController` supplies, with NO `readOwnedOperationalAppliedStop`.
 */
function makeProductionShapedHarness(stateManager: unknown, deadlineMs?: number): Harness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const phaseWrites: PhaseWrite[] = []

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
		stateManager: stateManager as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((
			phase: string,
			anchorTs?: number,
			writerId?: string,
			interruptionOccurrence?: string,
			holdReason?: string,
			terminalOutcome?: PhaseWrite["terminalOutcome"],
		) => {
			phaseWrites.push(terminalOutcome !== undefined ? { phase, writerId, terminalOutcome } : { phase, writerId })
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
		liveTools: () => ["command_status", "submit_and_exit"],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
		// NO `readOwnedOperationalAppliedStop`: this is what production supplies.
		...(deadlineMs !== undefined ? { lifecycleReconciliationDeadlineMs: deadlineMs } : {}),
	} as never)

	return { coordinator, tracker, translatorState, phaseWrites: () => [...phaseWrites] }
}

async function deliver(h: Harness, event: Record<string, unknown>): Promise<void> {
	await h.coordinator.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId: SESSION_ID, event },
	} as never)
}

/**
 * The REAL interrupted-terminal-with-committed-report route, where the
 * terminal `done` event carries the accepted run identity but NOT the
 * applied-stop fact (the runtime had not yet committed it at ingress).
 */
async function driveInterruptedTerminalWithoutFact(h: Harness, occurrence = OCCURRENCE): Promise<void> {
	await deliver(h, { type: "iteration_start", runId: occurrence })
	await deliver(h, {
		type: "content_start",
		contentType: "tool",
		toolName: "submit_and_exit",
		toolCallId: `call-c5-${occurrence}`,
		input: { summary: "partial delivery" },
	})
	await deliver(h, {
		type: "content_end",
		contentType: "tool",
		toolName: "submit_and_exit",
		toolCallId: `call-c5-${occurrence}`,
	})
	await deliver(h, { type: "done", reason: "aborted", runId: occurrence })
}

/** The coordinator options block the REAL production controller constructs. */
function productionCoordinatorOptionsBlock(): string {
	const start = CONTROLLER_SOURCE.indexOf("this.sessionEvents = new SdkSessionEventCoordinator({")
	expect(start).toBeGreaterThan(-1)
	return CONTROLLER_SOURCE.slice(start, start + 12000)
}

describe("ACT-CLINEMM-OPD-03-C5 — genuine pre-repair production REDs (P0-A/B/C)", () => {
	it("C5-A RED: the PRODUCTION SdkController composition supplies NO owner-bound operational applied-stop provider", () => {
		setModelBehaviorTraceEnabled(false)
		const block = productionCoordinatorOptionsBlock()
		// eslint-disable-next-line no-console
		console.log(
			`C5_A_PRODUCTION_COMPOSITION ${JSON.stringify({
				productionSuppliesProvider: block.includes("readOwnedOperationalAppliedStop"),
				coordinatorDeclaresOption: COORDINATOR_SOURCE.includes("readOwnedOperationalAppliedStop?:"),
			})}`,
		)
		expect(block.includes("readOwnedOperationalAppliedStop")).toBe(true)
	})

	it("C5-A RED: with the production-shaped composition a committed runtime applied-stop fact is never observed", async () => {
		setModelBehaviorTraceEnabled(false)
		const disk = new Map<string, unknown>()
		const store = makeDeferredDurableStore(disk)
		const h = makeProductionShapedHarness(store, 25)

		await driveInterruptedTerminalWithoutFact(h)
		// The runtime COMMITS its applied-stop fact for the accepted occurrence
		// after terminal ingress, exactly as `AgentRuntime` does at its own
		// committing boundary.
		h.translatorState.setTurnInterrupted(true, OCCURRENCE, committedAppliedDeadEnd())

		await new Promise((resolveTimer) => setTimeout(resolveTimer, 60))
		store.dispose()

		// eslint-disable-next-line no-console
		console.log(
			`C5_A_UNOBSERVED ${JSON.stringify({
				turnAppliedStopRetained: h.translatorState.turnAppliedStopRecord() !== undefined,
				acceptedOccurrence: h.translatorState.turnInterruptedOccurrence(),
				phaseWrites: h.phaseWrites(),
				finalPhase: h.tracker.currentPhase,
				reservationWrites: store.cache.get(RECONCILIATION_BUDGET_KEY) ?? null,
			})}`,
		)

		// RED: the accepted owner HAS an APPLIED completion-hold dead end whose
		// fact is genuinely retained, yet no observation boundary ever consults
		// it, so the published terminal is the fail-closed
		// `internal_execution_error` / `no_matching_applied_terminal` — NOT the
		// true `blocked` / `completion_hold_dead_end` the fact establishes.
		const terminal = h.phaseWrites().filter((w) => w.phase === "terminal_non_success")
		expect(terminal.length).toBe(1)
		expect(terminal[0]?.terminalOutcome?.disposition).toBe("blocked")
		expect(terminal[0]?.terminalOutcome?.cause).toBe("completion_hold_dead_end")
	})

	it("C5-B1 RED: the reservation is an unacknowledged cache write (500 ms debounce) that outruns the effect", async () => {
		setModelBehaviorTraceEnabled(false)
		// The REAL production semantics, read from the actual sources.
		expect(STATE_MANAGER_SOURCE).toContain("PERSISTENCE_DELAY_MS = 500")
		expect(STATE_MANAGER_SOURCE).toContain("setGlobalStateBatch(updates: Partial<GlobalStateAndSettings>): void {")
		expect(COORDINATOR_SOURCE).toContain("RECONCILIATION_DEADLINE_MS = 250")

		const disk = new Map<string, unknown>()
		const store = makeDeferredDurableStore(disk)
		const h = makeProductionShapedHarness(store, 25)
		await driveInterruptedTerminalWithoutFact(h)
		// eslint-disable-next-line no-console
		console.log(
			`C5_B1_DEBOUNCE ${JSON.stringify({
				stateManagerDebounceMs: 500,
				coordinatorDeadlineMs: 250,
				cacheUpdated: store.cache.has(RECONCILIATION_BUDGET_KEY),
				durableAfterDeadline: disk.has(RECONCILIATION_BUDGET_KEY),
			})}`,
		)
		store.dispose()
		// RED: the durable record is NOT on disk at the effect boundary.
		expect(disk.has(RECONCILIATION_BUDGET_KEY)).toBe(true)
	})

	it("C5-B2 RED: after >100 occurrences `retiredCount > 0` poisons a GENUINELY FRESH independent owner", async () => {
		setModelBehaviorTraceEnabled(false)
		const freshOwner = "run-opd03-c5-fresh-independent-owner"
		const disk = new Map<string, unknown>()
		disk.set(RECONCILIATION_BUDGET_KEY, {
			v: 2,
			retained: Array.from({ length: 100 }, (_, i) => `run-opd03-c5-old-${i}`),
			retiredCount: 3,
		})
		const store = makeDeferredDurableStore(disk)
		const h = makeProductionShapedHarness(store, 25)

		await driveInterruptedTerminalWithoutFact(h, freshOwner)
		await new Promise((resolveTimer) => setTimeout(resolveTimer, 60))
		store.dispose()

		// eslint-disable-next-line no-console
		console.log(
			`C5_B2_POISON ${JSON.stringify({
				freshOwner,
				phaseWrites: h.phaseWrites(),
				finalPhase: h.tracker.currentPhase,
				cacheAfter: store.cache.get(RECONCILIATION_BUDGET_KEY) ?? null,
			})}`,
		)
		// RED: the fresh, independently known owner is refused by global denial —
		// `hasReconciliationAttempt` returns `retiredCount > 0` for EVERY absent
		// key, so the genuinely fresh owner never gets its own allowance recorded.
		const recorded = store.cache.get(RECONCILIATION_BUDGET_KEY) as { retained?: string[] } | undefined
		expect(recorded?.retained?.includes(freshOwner)).toBe(true)
	})

	it("C5-C RED: TS reserves and schedules BEFORE the compiled Elm decision, and Elm `admit_reconciliation` is a no-op", () => {
		setModelBehaviorTraceEnabled(false)
		const commitSite = COORDINATOR_SOURCE.slice(
			COORDINATOR_SOURCE.indexOf("const commitAppliedStopDecision"),
			COORDINATOR_SOURCE.indexOf("this.resolveAcceptedAppliedStop(interruptedOccurrence, undefined, commitAppliedStopDecision)"),
		)
		expect(commitSite).toContain("reconciliationAvailable: !(")
		expect(COORDINATOR_SOURCE).toContain('case "admit_reconciliation":')

		const resolveBody = COORDINATOR_SOURCE.slice(
			COORDINATOR_SOURCE.indexOf("private resolveAcceptedAppliedStop("),
			COORDINATOR_SOURCE.indexOf("private readOwnedOperationalAppliedStop(occurrence: string)"),
		)
		// eslint-disable-next-line no-console
		console.log(
			`C5_C_ORDER ${JSON.stringify({
				reservesInTs: resolveBody.includes("this.recordReconciliationAttempt(expectedOccurrence)"),
				schedulesInTs: resolveBody.includes("setTimeout(() => {"),
				consultsElmBeforeReserving: resolveBody.indexOf("resolveLifecycleDecisionForWriter") !== -1,
			})}`,
		)
		// RED: the reservation and the scheduling happen in TypeScript with NO
		// compiled Elm lifecycle decision consulted first.
		expect(resolveBody.indexOf("resolveLifecycleDecisionForWriter")).toBeGreaterThan(-1)
		expect(resolveBody).toContain("this.recordReconciliationAttempt(expectedOccurrence)")
		expect(resolveBody).toContain("setTimeout(() => {")
	})
})
