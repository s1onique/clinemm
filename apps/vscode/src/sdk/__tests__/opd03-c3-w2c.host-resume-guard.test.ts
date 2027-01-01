/**
 * ACT-CLINEMM-OPD-03-C3 — W2c: HOST RESUME GUARD (E12).
 *
 * THE DEFECT
 * ----------
 * The committed turn phase lives in the process-local `TurnStateTracker`. A
 * host Resume (`SdkTaskStartCoordinator.reinitExistingTaskFromId`) runs after a
 * restart / history reopen, so it could not consult that phase and would
 * happily LAUNCH a new execution quantum for an occurrence whose lifecycle is
 * already TERMINAL. A stale frontend button or a direct control request would
 * therefore resurrect the terminated occurrence (I07/I08).
 *
 * THE REPAIR
 * ----------
 * The terminal non-success commit also records a DURABLE
 * `terminalDisposition` on the task's history record, and the host resume
 * entry point rejects a same-occurrence resume BEFORE it takes the operation
 * token and BEFORE `clearTaskForOperation` — so a rejected resume performs no
 * launch, no tool dispatch and no shared-state mutation.
 *
 * The guard is deliberately NARROW: a task with NO terminal disposition
 * (lawful success, a genuinely actionable pause, a legacy record) keeps its
 * incumbent resume semantics, and a separately authorized new task/occurrence
 * with a fresh identity is not blocked by this record.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM (the real
 * SdkTaskStartCoordinator resume entry point with a controlled history record).
 */

import type { HistoryItem } from "@shared/HistoryItem"
import { describe, expect, it, vi } from "vitest"
import type { StateManager } from "@/core/storage/StateManager"
import { SdkTaskStartCoordinator } from "@/sdk/sdk-task-start-coordinator"
import { TaskOperationFence } from "@/sdk/task-operation-fence"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))

const TASK_ID = "task-opd03-c3-host-guard"

function baseHistoryItem(overrides: Partial<HistoryItem> = {}): HistoryItem {
	return {
		id: TASK_ID,
		ts: 1,
		task: "a terminal task",
		tokensIn: 0,
		tokensOut: 0,
		totalCost: 0,
		...overrides,
	} as HistoryItem
}

function makeCoordinator(historyItem: HistoryItem | undefined) {
	const calls = {
		build: 0,
		clearTaskForOperation: 0,
		createTempSessionHost: 0,
		loadInitialMessages: 0,
		startNewSession: 0,
	}
	const coordinator = new SdkTaskStartCoordinator({
		stateManager: { getGlobalSettingsKey: () => undefined } as unknown as StateManager,
		sessions: {
			startNewSession: async () => {
				calls.startNewSession += 1
				return { status: "started" as const, startResult: { sessionId: TASK_ID } }
			},
			fireAndForgetSend: () => {},
			trackSessionStart: (operation: () => Promise<unknown>) => operation(),
		} as never,
		messages: { appendAndEmit: () => {} } as never,
		taskHistory: { findHistoryItem: async () => historyItem } as never,
		sessionConfigBuilder: {
			build: async () => {
				calls.build += 1
				return { providerId: "stub", modelId: "stub", apiKey: "stub" } as never
			},
		} as never,
		resolveSessionAutoApprovalOverride: () => "none",
		taskOperationFence: new TaskOperationFence(),
		buildStartSessionInput: () => ({}) as never,
		createHistoryItemFromSession: () => baseHistoryItem(),
		clearTask: async () => {},
		clearTaskForOperation: async () => {
			calls.clearTaskForOperation += 1
		},
		setTask: () => {},
		onAskResponse: async () => {},
		onCancelTask: async () => {},
		getWorkspaceRoot: async () => "/workspace",
		createTempSessionHost: async () => {
			calls.createTempSessionHost += 1
			return { readMessages: async () => [], dispose: async () => undefined } as never
		},
		loadInitialMessages: async () => {
			calls.loadInitialMessages += 1
			return undefined
		},
		resolveContextMentions: async (t: string) => t,
		isClineManagedProviderActive: () => false,
		emitClineAuthError: () => {},
		postStateToWebview: async () => {},
		setTurnPhase: () => {},
	} as never)
	return { coordinator, calls }
}

describe("OPD-03 C3 W2c — HOST RESUME GUARD (E12)", () => {
	it("REJECTS a same-occurrence Resume for a TERMINAL NON-SUCCESS before any launch or mutation", async () => {
		const { coordinator, calls } = makeCoordinator(
			baseHistoryItem({
				terminalDisposition: {
					kind: "terminal_non_success",
					disposition: "blocked",
					cause: "completion_hold_dead_end",
					occurrence: "run-opd03-terminal",
					recordedAt: 1,
				},
			}),
		)

		await coordinator.reinitExistingTaskFromId(TASK_ID)

		expect(calls.clearTaskForOperation, "a rejected resume must not mutate shared state").toBe(0)
		expect(calls.build, "a rejected resume must not build a session config").toBe(0)
		expect(calls.createTempSessionHost, "a rejected resume must not allocate a session host").toBe(0)
		expect(calls.loadInitialMessages, "a rejected resume must not load work").toBe(0)
		expect(calls.startNewSession, "a rejected resume must not launch an execution quantum").toBe(0)
	})

	it("CONSERVES the lawful resume of a task with NO terminal disposition (actionable pause / success / legacy)", async () => {
		const { coordinator, calls } = makeCoordinator(baseHistoryItem())

		await coordinator.reinitExistingTaskFromId(TASK_ID).catch(() => undefined)

		expect(calls.clearTaskForOperation, "a lawful resume still clears the active task").toBeGreaterThan(0)
		expect(calls.startNewSession, "a lawful resume still launches").toBeGreaterThan(0)
	})
})
