/**
 * ACT-CLINEMM-CTX-01-C1 (C1-BRIDGE / R08) — THE HOST RECEIVING WITNESS.
 *
 * COMPOSED, HONESTLY: the REAL `RuntimeEventAdapter.translate` (sdk/packages/
 * core) translates a runtime `usage-updated` event, and its output (the legacy
 * `usage` AgentEvent) is fed into the REAL
 * `SdkSessionEventCoordinator.handleSessionEvent` intake. The completion is
 * then published through the REAL `promoteCompletionAuthorityMarker` seam and
 * the report is read from the REAL terminal cut.
 *
 * What this proves: the request-bound CMP09 occupancy, effective capacity and
 * model identity that the adapter carries ARE RECEIVED by the host and are the
 * values the operator-visible report renders — 90, not the 170 aggregate.
 * What it does NOT prove: a live provider retry (the runtime-side stamping and
 * the provider-fake retry are witnessed in the SDK package).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { ClineMessage } from "@/shared/ExtensionMessage"
import { RuntimeEventAdapter } from "../../../../../sdk/packages/core/src/runtime/orchestration/runtime-event-adapter"
import { authorizeContextAccountingScope, releaseContextAccountingScope } from "../context-accounting-report"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"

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

vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: { captureTerminalUserIntervention: () => {}, captureTerminalExecution: () => {} },
}))

let seq = 0
let SESSION_ID = ""
let TASK_ID = ""
const MODEL_TEXT = "The completion body the model authored.\n- byte conserved"

function makeCoordinator(sink: (message: ClineMessage) => void): SdkSessionEventCoordinator {
	const minter = new MessageIdMinter()
	const translatorState = new MessageTranslatorState(minter)
	const tracker = new TurnStateTracker(minter)
	const options = {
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
		messages: { appendAndEmit: vi.fn(), emitHookMessage: sink },
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => ({ taskId: TASK_ID }),
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((phase: never, anchorTs: never, writerId: never) =>
			tracker.setWithWriter(phase, anchorTs, { writerId: (writerId ?? "test-writer") as never })) as never,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent,
		getElmCompletionAuthorityDecision: () => ({ kind: "authorize", reason: "ctx-bridge" }),
		flushElmAuthorityForSession: async () => {},
		getPendingPromptCount: () => ({ available: true, count: 0 }) as never,
		getActiveNotifyCount: () => 0,
		hasActiveNotify: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		isWakeAuthoritySettled: () => false,
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: () => 0,
		getUnconsumedOwnedTerminalJobIds: () => [],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
	} as unknown as SdkSessionEventCoordinatorOptions
	return new SdkSessionEventCoordinator(options)
}

function promote(coordinator: SdkSessionEventCoordinator, row: ClineMessage): void {
	const internal = coordinator as unknown as {
		pendingCompletionAuthorityRow?: ClineMessage
		promoteCompletionAuthorityMarker: (event: unknown) => void
	}
	internal.pendingCompletionAuthorityRow = row
	internal.promoteCompletionAuthorityMarker({ type: "done" })
}

/**
 * Drive the REAL adapter over a retried turn's usage-updated event and feed
 * its legacy usage event into the REAL coordinator intake.
 */
async function receiveRetriedTurn(coordinator: SdkSessionEventCoordinator, usage: Record<string, unknown>): Promise<void> {
	const adapter = new RuntimeEventAdapter()
	const legacy = adapter.translate({
		type: "usage-updated",
		snapshot: {
			agentId: "agent",
			runId: "run",
			status: "running",
			iteration: 1,
			messages: [],
			pendingToolCalls: [],
			usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
		},
		usage,
	} as never)
	expect(legacy).toHaveLength(1)
	await coordinator.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId: SESSION_ID, event: legacy[0] },
	} as never)
}

beforeEach(() => {
	seq += 1
	SESSION_ID = `SESSION-CTX-C1-BRIDGE-${seq}`
	TASK_ID = `TASK-CTX-C1-BRIDGE-${seq}`
	// ACT-CLINEMM-CTX-01-C2 (D01/D02): the accepted incarnation's observational
	// scope is AUTHORISED by the owner lifecycle. Each test drives its own fresh
	// accepted subject, exactly as the real receiving seam authorises an
	// accepted turn-start occurrence for it.
	authorizeContextAccountingScope(SESSION_ID, TASK_ID)
})

afterEach(() => {
	releaseContextAccountingScope(SESSION_ID, TASK_ID)
	releaseContextAccountingScope(SESSION_ID)
})

describe("ACT-CLINEMM-CTX-01-C1 (R08) host receiving of the request-bound attribution", () => {
	it("R08: a retried turn's SERVED occupancy (90) reaches the report, not the 170 aggregate", async () => {
		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))

		await receiveRetriedTurn(coordinator, {
			inputTokens: 170,
			outputTokens: 8,
			cacheReadTokens: 0,
			cacheWriteTokens: 0,
			totalCost: 0,
			requestOccupancy: { state: "known", value: 90, attemptCount: 2 },
			modelId: "MiniMax-M3.1-Flash",
			effectiveCapacity: 500,
			occurrenceId: "REQ-OCC-1",
		})

		promote(coordinator, {
			ts: 7001,
			type: "say",
			say: "completion_result",
			text: MODEL_TEXT,
			partial: false,
		})
		expect(emitted).toHaveLength(1)
		const published = emitted[0]
		expect(published.text).toBe(MODEL_TEXT)
		const report = published.contextAccountingReport
		expect(report).toBeDefined()
		if (!report) throw new Error("expected a published context accounting report")
		const snap = report.snapshot
		expect(snap.occupancy.coverage).toBe("available")
		expect(snap.occupancy.finalValue).toBe(90)
		expect(snap.occupancy.finalValue).not.toBe(170)
		expect(snap.occupancy.finalCapacity).toBe(500)
		expect(snap.occupancy.finalModelId).toBe("MiniMax-M3.1-Flash")
		expect(snap.occupancy.peakValue).toBe(90)
		expect(snap.capacity.coverage).toBe("available")
		expect(snap.capacity.value).toBe(500)
		expect(snap.reportedInput.inclusiveTotal).toBe(170)
		expect(snap.logicalRequests).toBe(1)
		expect(snap.logicalRequestsCoverage).toBe("available")
		expect(report.markdown).toContain("- final request occupancy: 90 (18%)")
		expect(report.markdown).not.toContain("- final request occupancy: 170")
	})

	it("R08: an explicit DENIAL stays unavailable — the aggregate is never substituted", async () => {
		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))

		await receiveRetriedTurn(coordinator, {
			inputTokens: 510,
			outputTokens: 8,
			cacheReadTokens: 0,
			cacheWriteTokens: 0,
			totalCost: 0,
			requestOccupancy: { state: "unknown", attemptCount: 3 },
			modelId: "MiniMax-M3.1-Flash",
			occurrenceId: "REQ-OCC-2",
		})

		promote(coordinator, {
			ts: 7002,
			type: "say",
			say: "completion_result",
			text: MODEL_TEXT,
			partial: false,
		})
		const deniedReport = emitted[0].contextAccountingReport
		expect(deniedReport).toBeDefined()
		if (!deniedReport) throw new Error("expected a published context accounting report")
		const snap = deniedReport.snapshot
		expect(snap.occupancy.finalValue).toBeNull()
		expect(snap.occupancy.coverage).not.toBe("available")
		// The aggregate expenditure is still reported as expenditure only.
		expect(snap.reportedInput.inclusiveTotal).toBe(510)
		expect(snap.occupancy.peakValue).toBeNull()
	})

	it("R07: the published row's report survives a persisted/restored transcript byte-identically", async () => {
		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))

		await receiveRetriedTurn(coordinator, {
			inputTokens: 170,
			outputTokens: 8,
			cacheReadTokens: 0,
			cacheWriteTokens: 0,
			totalCost: 0,
			requestOccupancy: { state: "known", value: 90, attemptCount: 2 },
			modelId: "MiniMax-M3.1-Flash",
			effectiveCapacity: 500,
			occurrenceId: "REQ-OCC-3",
		})

		promote(coordinator, {
			ts: 7003,
			type: "say",
			say: "completion_result",
			text: MODEL_TEXT,
			partial: false,
		})
		const published = emitted[0]
		const original = published.contextAccountingReport!
		expect(original).toBeDefined()

		// The message store persists the row through JSON. Round-trip it exactly.
		const restored = JSON.parse(JSON.stringify(published)) as ClineMessage
		expect(restored.ts).toBe(7003)
		expect(restored.text).toBe(MODEL_TEXT)
		expect(restored.isAuthoritativelyCompletedResult).toBe(true)
		const restoredReport = restored.contextAccountingReport!
		expect(restoredReport).toBeDefined()
		// Byte-identical structured snapshot AND markdown: restoration does not
		// recompute against any live registry.
		expect(JSON.stringify(restoredReport)).toBe(JSON.stringify(original))
		expect(restoredReport.markdown).toBe(original.markdown)
		expect(restoredReport.snapshot.occupancy.finalValue).toBe(90)
	})

	it("R07: an unpromoted (held/provisional) candidate carries no report", async () => {
		// The promotion seam is the ONLY publication authority. An observation
		// that never reaches an authorized commit produces no emitted row and
		// therefore no report anywhere — a provisional candidate cannot leak a
		// footer.
		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))

		await coordinator.handleSessionEvent({
			type: "agent_event",
			payload: {
				sessionId: SESSION_ID,
				event: {
					type: "usage",
					inputTokens: 1,
					outputTokens: 1,
					totalInputTokens: 170,
					totalOutputTokens: 1,
				},
			},
		} as never)

		expect(emitted).toHaveLength(0)
	})

	it("R09: replaying the SAME receiving event is idempotent — one logical request, one expenditure", async () => {
		// The coordinator no longer MINTS a delivery-ordinal occurrence key: the
		// key is the SOURCE occurrence identity the runtime stamped. A repeated
		// delivery of the same source occurrence must therefore be idempotent.
		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))

		const usage = {
			inputTokens: 170,
			outputTokens: 8,
			cacheReadTokens: 0,
			cacheWriteTokens: 0,
			totalCost: 0,
			requestOccupancy: { state: "known", value: 90, attemptCount: 2 },
			modelId: "MiniMax-M3.1-Flash",
			effectiveCapacity: 500,
			occurrenceId: "REQ-OCC-REPLAY",
		}
		await receiveRetriedTurn(coordinator, usage)
		await receiveRetriedTurn(coordinator, usage)

		promote(coordinator, {
			ts: 7101,
			type: "say",
			say: "completion_result",
			text: MODEL_TEXT,
			partial: false,
		})
		const duplicateReport = emitted[0].contextAccountingReport
		expect(duplicateReport).toBeDefined()
		if (!duplicateReport) throw new Error("expected a published context accounting report")
		const snap = duplicateReport.snapshot
		expect(snap.logicalRequests).toBe(1)
		expect(snap.logicalRequestsCoverage).toBe("available")
		expect(snap.reportedInput.inclusiveTotal).toBe(170)
		expect(snap.occupancy.finalValue).toBe(90)
	})

	it("R09: two DISTINCT occurrences with identical payload stay two logical requests", async () => {
		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))

		const payload = {
			inputTokens: 60,
			outputTokens: 8,
			cacheReadTokens: 0,
			cacheWriteTokens: 0,
			totalCost: 0,
			requestOccupancy: { state: "single", attemptCount: 1, value: 90 },
			modelId: "MiniMax-M3.1-Flash",
			effectiveCapacity: 500,
		}
		await receiveRetriedTurn(coordinator, { ...payload, occurrenceId: "REQ-OCC-A" })
		await receiveRetriedTurn(coordinator, { ...payload, occurrenceId: "REQ-OCC-B" })

		promote(coordinator, {
			ts: 7102,
			type: "say",
			say: "completion_result",
			text: MODEL_TEXT,
			partial: false,
		})
		const distinctReport = emitted[0].contextAccountingReport
		expect(distinctReport).toBeDefined()
		if (!distinctReport) throw new Error("expected a published context accounting report")
		const snap = distinctReport.snapshot
		expect(snap.logicalRequests).toBe(2)
		expect(snap.occupancy.finalValue).toBe(90)
	})

	it("R11: a presentation-only compaction notice never becomes a measured count or a zero", async () => {
		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))

		await receiveRetriedTurn(coordinator, {
			inputTokens: 170,
			outputTokens: 8,
			cacheReadTokens: 0,
			cacheWriteTokens: 0,
			totalCost: 0,
			requestOccupancy: { state: "known", value: 90, attemptCount: 2 },
			modelId: "MiniMax-M3.1-Flash",
			occurrenceId: "REQ-OCC-COMPACT",
		})
		for (let i = 0; i < 2; i += 1) {
			await coordinator.handleSessionEvent({
				type: "agent_event",
				payload: {
					sessionId: SESSION_ID,
					event: {
						type: "notice",
						noticeType: "status",
						metadata: { compactionStatus: "completed" },
					},
				},
			} as never)
		}

		promote(coordinator, {
			ts: 7103,
			type: "say",
			say: "completion_result",
			text: MODEL_TEXT,
			partial: false,
		})
		const report = emitted[0].contextAccountingReport!
		// A presentation notice carries no committed occurrence identity, so
		// no count is claimed: the metric is explicitly UNAVAILABLE.
		expect(report.snapshot.compaction.coverage).toBe("unavailable")
		expect(report.snapshot.compaction.committedCount).toBeNull()
		expect(report.markdown).toContain("- committed compactions: unavailable")
	})
})
