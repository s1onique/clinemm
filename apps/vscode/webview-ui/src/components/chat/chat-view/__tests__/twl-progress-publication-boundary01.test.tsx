/**
 * ACT-CLINEMM-TWL-HEADER-PROGRESS-01-CORRECTION-01 (W3) — the WEBVIEW
 * STATE-APPLICATION seam qualification.
 *
 * WHAT IS EXERCISED HERE. The REAL production webview state-application
 * seam: the REAL `ExtensionStateContextProvider` consumes the REAL gRPC
 * state subscription and applies the incoming `ExtensionState` payload
 * through the production reducer. Only the gRPC TRANSPORT is stubbed (the
 * established convention of the neighbouring state-application witnesses),
 * so the payload-application path under test is the production one.
 *
 * WHAT IS PROVEN.
 *
 *   WEB-01  a RELEVANT COMMITTED REVISION reaches the displayed header: the
 *           committed context carries the published progress, with the
 *           revision the host committed.
 *   WEB-02  SWITCHING TO A NON-TWL TASK removes the previous progress: a
 *           publication for a task without a ledger clears the committed
 *           progress instead of carrying the previous task's value over.
 *   WEB-03  ABSENT AUTHORITY CANNOT RESURRECT STALE CONTEXT VALUES: a stale
 *           publication carrying the PREVIOUS task's progress must not
 *           re-establish it over the committed state.
 */
import type { ExtensionState } from "@shared/ExtensionMessage"
import type { TwlProgress } from "@shared/twl-progress"
import { act, render } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ExtensionStateContextProvider, useExtensionState } from "@/context/ExtensionStateContext"

// ---------------------------------------------------------------------------
// Mock the gRPC streaming surface so the REAL provider can be driven with
// real state payloads (the established convention of the neighbouring
// state-application witnesses).
// ---------------------------------------------------------------------------

let snapshotHandler: ((stateData: ExtensionState) => void) | null = null

function noopStreaming(): () => void {
	return () => {}
}

vi.mock("@/services/grpc-client", () => {
	const makeService = (): Record<string, unknown> => {
		const proxy: Record<string, unknown> = new Proxy(
			{},
			{
				get: (_target, prop) => {
					if (prop === "subscribeToState") {
						return (
							_request: unknown,
							handlers: {
								onResponse: (response: { stateJson?: string }) => void
								onError?: (error: unknown) => void
								onComplete?: () => void
							},
						): (() => void) => {
							snapshotHandler = (stateData) => {
								handlers.onResponse({ stateJson: JSON.stringify(stateData) })
							}
							return () => {
								snapshotHandler = null
							}
						}
					}
					if (typeof prop === "string" && prop.startsWith("subscribe")) {
						return noopStreaming
					}
					return () => Promise.resolve(undefined)
				},
			},
		)
		return proxy
	}
	return {
		StateServiceClient: makeService(),
		UiServiceClient: makeService(),
		TaskServiceClient: makeService(),
		ModelsServiceClient: makeService(),
		McpServiceClient: makeService(),
		AccountServiceClient: makeService(),
		SlashServiceClient: makeService(),
		HookServiceClient: makeService(),
		TerminalServiceClient: makeService(),
		CheckpointsServiceClient: makeService(),
	}
})

/** A published progress value for a given task. */
function progressFor(taskId: string, revision: number): TwlProgress {
	return {
		sessionId: `session-${taskId}`,
		taskId,
		revision,
		schemaVersion: 1,
		authority: "available",
		phase: "active",
		obligations: {
			total: { status: "known", value: 4 },
			settled: { status: "known", value: 2 },
			verified: { status: "known", value: 1 },
			attested: { status: "known", value: 1 },
			withdrawn: { status: "known", value: 0 },
			outstanding: { status: "known", value: 2 },
			blocked: { status: "known", value: 0 },
			decomposed: { status: "known", value: 0 },
		},
		settlement: { status: "known", ratio: 0.5, percent: 50 },
		quantum: { roundsUsed: { status: "known", value: 1 }, roundLimit: { status: "known", value: 8 }, roundsRemaining: 7 },
		currentItem: "child",
		currentCheckpoint: null,
		terminal: null,
		mandatoryOutstanding: ["a", "b"],
		anomalies: [],
	}
}

/** A production-shaped state payload. */
function stateData(options: { epoch: number; stateVersion: number; twlProgress?: TwlProgress }): ExtensionState {
	return {
		version: "test",
		apiConfiguration: {},
		autoApprovalSettings: { version: 1 } as ExtensionState["autoApprovalSettings"],
		clineMessages: [],
		stateVersion: options.stateVersion,
		epoch: options.epoch,
		twlProgress: options.twlProgress,
	} as unknown as ExtensionState
}

// A real consumer that re-renders on every state change, so the COMMITTED
// context value is observed (not an intermediate one).
let committedProgress: TwlProgress | undefined
function CommittedConsumer() {
	const ctx = useExtensionState()
	committedProgress = ctx.twlProgress
	return null
}

beforeEach(() => {
	snapshotHandler = null
	committedProgress = undefined
})

describe("ACT-CLINEMM-TWL-HEADER-PROGRESS-01-CORRECTION-01 (W3) / webview state application", () => {
	it("WEB-01: a RELEVANT COMMITTED REVISION reaches the displayed header", async () => {
		const result = render(
			<ExtensionStateContextProvider>
				<CommittedConsumer />
			</ExtensionStateContextProvider>,
		)
		await act(async () => {
			if (!snapshotHandler) throw new Error("snapshotHandler not wired")
			snapshotHandler(stateData({ epoch: 1, stateVersion: 10, twlProgress: progressFor("task-a", 7) }))
		})
		// The committed context carries the published progress, with the
		// revision the host committed.
		expect(committedProgress).toBeDefined()
		expect(committedProgress?.taskId).toBe("task-a")
		expect(committedProgress?.revision).toBe(7)
		result.unmount()
	})

	it("WEB-02: SWITCHING TO A NON-TWL TASK removes the previous progress", async () => {
		const result = render(
			<ExtensionStateContextProvider>
				<CommittedConsumer />
			</ExtensionStateContextProvider>,
		)
		await act(async () => {
			if (!snapshotHandler) throw new Error("snapshotHandler not wired")
			// Task A: a ledger is bound, so its progress is published.
			snapshotHandler(stateData({ epoch: 1, stateVersion: 10, twlProgress: progressFor("task-a", 7) }))
		})
		expect(committedProgress?.taskId).toBe("task-a")
		await act(async () => {
			if (!snapshotHandler) throw new Error("snapshotHandler not wired")
			// Task B: NO ledger is bound, so the publication carries NO
			// progress at all. The committed progress must be CLEARED — the
			// previous task's value must not be carried over.
			snapshotHandler(stateData({ epoch: 2, stateVersion: 20 }))
		})
		expect(committedProgress).toBeUndefined()
		result.unmount()
	})

	it("WEB-03: ABSENT AUTHORITY CANNOT RESURRECT STALE CONTEXT VALUES", async () => {
		const result = render(
			<ExtensionStateContextProvider>
				<CommittedConsumer />
			</ExtensionStateContextProvider>,
		)
		await act(async () => {
			if (!snapshotHandler) throw new Error("snapshotHandler not wired")
			snapshotHandler(stateData({ epoch: 1, stateVersion: 10, twlProgress: progressFor("task-a", 7) }))
		})
		expect(committedProgress?.taskId).toBe("task-a")
		await act(async () => {
			if (!snapshotHandler) throw new Error("snapshotHandler not wired")
			// The NEWER publication (task B, no ledger) commits first.
			snapshotHandler(stateData({ epoch: 2, stateVersion: 20 }))
		})
		expect(committedProgress).toBeUndefined()
		await act(async () => {
			if (!snapshotHandler) throw new Error("snapshotHandler not wired")
			// A STALE publication arrives late, still carrying task A's
			// progress. It must NOT resurrect the value over the committed
			// state.
			snapshotHandler(stateData({ epoch: 2, stateVersion: 15, twlProgress: progressFor("task-a", 7) }))
		})
		expect(committedProgress).toBeUndefined()
		result.unmount()
	})
})
