/**
 * ACT-CLINEMM-CTX-01-C2 (C2-CAPACITY, D06) — PRODUCER-TO-FOOTER CAPACITY
 * WITNESS.
 *
 * COMPOSED, HONESTLY:
 *   - the REAL `AgentRuntime` (sdk/packages/agents) issues the request with a
 *     deterministic FAKE provider model and an ACTUAL configured model
 *     declaration (contextWindow / maxInputTokens),
 *   - the REAL `RuntimeEventAdapter` (sdk/packages/core) translates its
 *     usage-updated event,
 *   - the REAL `SdkSessionEventCoordinator.handleSessionEvent` intake receives
 *     it after a REAL accepted turn-start occurrence,
 *   - the REAL `promoteCompletionAuthorityMarker` seam publishes the row and
 *     the REAL terminal cut produces the report/footer.
 *
 * Nothing injects a capacity into the adapter or the host report: the
 * denominator must come from the producer.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { ClineMessage } from "@/shared/ExtensionMessage"
import { RuntimeEventAdapter } from "../../../../../sdk/packages/core/src/runtime/orchestration/runtime-event-adapter"
import { releaseContextAccountingScope } from "../context-accounting-report"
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
		getElmCompletionAuthorityDecision: () => ({ kind: "authorize", reason: "ctx-c2-capacity" }),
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

/** The REAL producer: an AgentRuntime request with a configured model. */
async function produceRuntimeUsage(modelInfo: Record<string, unknown>): Promise<Record<string, unknown>> {
	// Imported from SOURCE: the bare `@cline/agents` specifier resolves to a
	// built artifact that is not this checkout's edited runtime.
	const { AgentRuntime } = await import("../../../../../sdk/packages/agents/src/agent-runtime")
	const runtime = new AgentRuntime({
		// deterministic FAKE provider model — NOT a live provider
		model: {
			stream: async function* () {
				yield {
					type: "usage",
					usage: {
						inputTokens: 90,
						outputTokens: 8,
						cacheReadTokens: 0,
						cacheWriteTokens: 0,
						requestOccupancy: { state: "single", attemptCount: 1, value: 90 },
					},
				}
				yield { type: "text-delta", text: "ok" }
				yield { type: "finish", reason: "stop" }
			},
		},
		messageModelInfo: modelInfo,
		sessionId: SESSION_ID,
	} as never)
	await runtime.run("A".repeat(10))
	const snapshot = runtime.snapshot()
	const adapter = new RuntimeEventAdapter()
	const translated = adapter.translate({ type: "usage-updated", snapshot, usage: snapshot.usage })
	expect(translated).toHaveLength(1)
	return translated[0] as unknown as Record<string, unknown>
}

async function acceptTurn(coordinator: SdkSessionEventCoordinator): Promise<void> {
	await coordinator.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId: SESSION_ID, event: { type: "iteration_start" } },
	} as never)
}

async function receive(coordinator: SdkSessionEventCoordinator, legacyUsage: Record<string, unknown>): Promise<void> {
	await coordinator.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId: SESSION_ID, event: legacyUsage },
	} as never)
}

function promote(coordinator: SdkSessionEventCoordinator, ts: number, text: string): void {
	const internal = coordinator as unknown as {
		pendingCompletionAuthorityRow?: ClineMessage
		promoteCompletionAuthorityMarker: (event: unknown) => void
	}
	internal.pendingCompletionAuthorityRow = { ts, type: "say", say: "completion_result", text, partial: false }
	internal.promoteCompletionAuthorityMarker({ type: "done" })
}

beforeEach(() => {
	seq += 1
	SESSION_ID = `SESSION-CTX-C2-CAPACITY-${seq}`
	TASK_ID = `TASK-CTX-C2-CAPACITY-${seq}`
})

afterEach(() => {
	releaseContextAccountingScope(SESSION_ID, TASK_ID)
	releaseContextAccountingScope(SESSION_ID)
})

describe("C2-Q13/Q14 the ORDINARY known-model route renders a truthful occupancy bar", () => {
	it("90 served tokens against the configured 500-token input budget renders 18% — producer-sourced", async () => {
		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))

		// The configured model declares BOTH: window 128,000 and input budget 500.
		const legacyUsage = await produceRuntimeUsage({
			id: "MiniMax-M3.1-Flash",
			provider: "minimax",
			contextWindow: 128_000,
			maxInputTokens: 500,
		})
		// The denominator came from the PRODUCER, never injected here.
		expect(legacyUsage.effectiveCapacity).toBe(500)

		await acceptTurn(coordinator)
		await receive(coordinator, legacyUsage)
		promote(coordinator, 8101, "MODEL TEXT CONSERVED")
		const published = emitted.find((m) => m.ts === 8101)
		expect(published?.text).toBe("MODEL TEXT CONSERVED")
		const report = published?.contextAccountingReport
		expect(report).toBeDefined()
		if (!report) throw new Error("expected a published report")

		expect(report.snapshot.occupancy.finalValue).toBe(90)
		expect(report.snapshot.occupancy.finalCapacity).toBe(500)
		expect(report.snapshot.occupancy.finalModelId).toBe("MiniMax-M3.1-Flash")
		// ACT-CLINEMM-CTX-01-C2 (D06 / §2.3): the denominator is labelled as the
		// EFFECTIVE INPUT BUDGET, and the nominal window is reported SEPARATELY
		// — the two are never conflated.
		expect(report.snapshot.capacity.scope).toBe("inputBudget")
		expect(report.snapshot.capacity.window).toBe(128_000)
		expect(report.markdown).toContain("- effective input budget: 500")
		expect(report.markdown).toContain("- model context window (nominal): 128,000")
		expect(report.markdown).not.toContain("- window (effective capacity)")
		expect(report.markdown).toContain("- final request occupancy: 90 (18%)")
		expect(report.markdown).toContain("[####................]")
		// The model's own text is conserved: no footer leaked into it.
		expect(published?.text).not.toContain("Context telemetry")
	})

	it("C2-Q15/Q16 an UNKNOWN configured capacity renders NO percentage and NO bar", async () => {
		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))

		const legacyUsage = await produceRuntimeUsage({ id: "unknown-capacity-model", provider: "generic" })
		expect(legacyUsage.effectiveCapacity).toBeUndefined()

		await acceptTurn(coordinator)
		await receive(coordinator, legacyUsage)
		promote(coordinator, 8201, "MODEL TEXT CONSERVED")
		const report = emitted.find((m) => m.ts === 8201)?.contextAccountingReport
		expect(report).toBeDefined()
		if (!report) throw new Error("expected a published report")
		expect(report.snapshot.occupancy.finalValue).toBe(90)
		expect(report.snapshot.occupancy.finalCapacity).toBeNull()
		expect(report.markdown).toContain("- final request occupancy: 90 (capacity unknown; no percentage)")
		expect(report.markdown).not.toContain("%")
		expect(report.markdown).not.toContain("[#")
	})

	it("C2-Q14 a configured WINDOW without an input budget uses the window as the denominator", async () => {
		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))

		const legacyUsage = await produceRuntimeUsage({
			id: "window-only-model",
			provider: "generic",
			contextWindow: 1000,
		})
		expect(legacyUsage.effectiveCapacity).toBe(1000)

		await acceptTurn(coordinator)
		await receive(coordinator, legacyUsage)
		promote(coordinator, 8301, "MODEL TEXT CONSERVED")
		const report = emitted.find((m) => m.ts === 8301)?.contextAccountingReport
		expect(report).toBeDefined()
		if (!report) throw new Error("expected a published report")
		expect(report.snapshot.occupancy.finalCapacity).toBe(1000)
		// ACT-CLINEMM-CTX-01-C2 (D06 / §2.3): with NO declared input budget the
		// denominator is labelled as the NOMINAL WINDOW — never as a budget.
		expect(report.snapshot.capacity.scope).toBe("modelWindow")
		expect(report.snapshot.capacity.window).toBe(1000)
		expect(report.markdown).toContain("- model context window (nominal): 1,000 (no separate input budget declared)")
		expect(report.markdown).not.toContain("- effective input budget:")
		// 90 / 1000 floored = 9%
		expect(report.markdown).toContain("- final request occupancy: 90 (9%)")
	})

	it("C2-Q15 a MODEL SWITCH carries each request's OWN model and denominator, never a stale one", async () => {
		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))

		// Request 1: model A with a 400-token budget.
		const first = await produceRuntimeUsage({ id: "model-A", provider: "p", maxInputTokens: 400 })
		expect(first.effectiveCapacity).toBe(400)
		expect(first.modelId).toBe("model-A")

		// Request 2: model B with a 2000-token budget.
		const second = await produceRuntimeUsage({ id: "model-B", provider: "p", maxInputTokens: 2000 })
		expect(second.effectiveCapacity).toBe(2000)
		expect(second.modelId).toBe("model-B")
		// Each occurrence carries its OWN request-bound association.
		expect(second.occurrenceId).not.toBe(first.occurrenceId)

		await acceptTurn(coordinator)
		await receive(coordinator, first)
		await receive(coordinator, second)
		promote(coordinator, 8401, "MODEL TEXT CONSERVED")
		const report = emitted.find((m) => m.ts === 8401)?.contextAccountingReport
		expect(report).toBeDefined()
		if (!report) throw new Error("expected a published report")
		// The FINAL request's own association wins; the stale one is not used.
		expect(report.snapshot.occupancy.finalModelId).toBe("model-B")
		expect(report.snapshot.occupancy.finalCapacity).toBe(2000)
		expect(report.markdown).toContain("- final request occupancy: 90 (4%)")
		// The PEAK stays associated with ITS OWN request's model/denominator
		// (model-A's 400): 90 / 400 = 22%, never model-B's 4%.
		expect(report.snapshot.occupancy.peakCapacity).toBe(400)
		expect(report.snapshot.occupancy.peakModelId).toBe("model-A")
		expect(report.markdown).toContain("- peak observed occupancy: 90 (22%)")
	})
})
