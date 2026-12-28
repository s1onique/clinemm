// ACT-CLINEMM-MPS-04-C3 (I4f) — the FAILED terminal receiving witness.
//
// The seam under test is the REAL abnormal terminal publication: a provider
// error event is fed through the coordinator with the PRODUCTION translator,
// which produces the host's own `ask:"api_req_failed"` row. That incumbent row
// must carry the optional host-generated skill-exposure section — honest
// `unavailable` with NULL totals (no route-coverage authority exists yet) —
// while the host's own failure text and the outcome stay untouched.

import { createHash } from "node:crypto"
import { describe, expect, it, vi } from "vitest"
import type { ClineMessage } from "@/shared/ExtensionMessage"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import {
	recordSkillExposureSubmission,
	releaseSkillExposureScope,
	resolveSkillExposureReportForSession,
	skillExposureObserverForSession,
} from "../skill-exposure-report"
import { TurnStateTracker } from "../turn-state-tracker"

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

const sha = (value: string): string => createHash("sha256").update(value, "utf8").digest("hex")

const SESSION_ID = "SESSION-MPS04-C3-I4F-FAILED"
const TASK_ID = "TASK-MPS04-C3-I4F-FAILED"
const MATERIAL = "SKILL-MATERIAL::gamma::v1"
const VERSION = { id: "gamma", source: "repository", digest: sha(MATERIAL) }

function makeEventCoordinator(emitted: ClineMessage[]): SdkSessionEventCoordinator {
	const minter = new MessageIdMinter()
	const translatorState = new MessageTranslatorState(minter)
	const tracker = new TurnStateTracker(minter)
	const options: SdkSessionEventCoordinatorOptions = {
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () => ({
				sessionId: SESSION_ID,
				sdkHost: {},
				unsubscribe: vi.fn(),
				startResult: { sessionId: SESSION_ID },
				isRunning: true,
			}),
			setRunning: vi.fn(),
		} as never,
		messages: {
			appendAndEmit: (messages: ClineMessage[]) => {
				emitted.push(...messages)
			},
			emitHookMessage: (message: ClineMessage) => {
				emitted.push(message)
			},
		} as never,
		taskHistory: { updateTaskUsage: vi.fn() } as never,
		getTask: () => ({ taskId: TASK_ID }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((phase: never, anchorTs?: number, writerId?: never) =>
			tracker.setWithWriter(phase, anchorTs, { writerId: (writerId ?? "test-writer") as never })) as never,
		getTurnPhase: () => tracker.currentPhase,
		// The REAL production translator: the failure rows below are the host's own
		// abnormal terminal report, not a hand-built fixture.
		translateSessionEvent: translateSessionEvent as never,
		getElmCompletionAuthorityDecision: () => ({ kind: "authorize", reason: "integration-witness" }),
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
		// DELIBERATELY OMITTED: the production telemetry resolver.
	}
	return new SdkSessionEventCoordinator(options)
}

/** Drive the real provider-error event that produces the host's abnormal terminal row. */
async function failTheTurn(emitted: ClineMessage[]): Promise<ClineMessage> {
	const coordinator = makeEventCoordinator(emitted)
	await coordinator.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId: SESSION_ID, event: { type: "error", error: new Error("provider exploded") } },
	} as never)
	const failureRow = emitted.find((message) => message.type === "ask" && message.ask === "api_req_failed")
	expect(failureRow).toBeDefined()
	return failureRow!
}

describe("MPS-04-C3 I4f — the FAILED terminal row carries the optional skill-exposure section", () => {
	it("stamps the host's own api_req_failed row with an honest unavailable section, text untouched", async () => {
		const observer = skillExposureObserverForSession(SESSION_ID)
		observer.observedLoad?.({
			loadId: `${SESSION_ID}\u0000call_skill`,
			version: VERSION,
			materialDigest: sha(MATERIAL),
		})
		recordSkillExposureSubmission(SESSION_ID, "attempt-1", [{ toolUseId: "call_skill", contentDigest: sha(MATERIAL) }])

		const emitted: ClineMessage[] = []
		const failureRow = await failTheTurn(emitted)

		// The section is a SIBLING field: the host's own failure text is untouched.
		expect((failureRow.text ?? "").length).toBeGreaterThan(0)
		expect(failureRow.text).not.toContain("NOT zero")
		const section = failureRow.skillExposureReport
		expect(section).toBeDefined()
		expect(section!.coverage).toBe("unavailable")
		expect(section!.totals).toBeNull()
		expect(section!.scopeId).toBe(SESSION_ID)
		expect(section!.markdown).toContain("NOT zero")

		// A failed run must never be presented as an authoritative completion.
		expect(failureRow.isAuthoritativelyCompletedResult).toBeUndefined()
		expect(emitted.some((message) => message.say === "completion_result")).toBe(false)
		// At most ONE row in the batch carries the section.
		expect(emitted.filter((message) => message.skillExposureReport !== undefined)).toHaveLength(1)

		releaseSkillExposureScope(SESSION_ID)
	})

	it("releases the scope at the failure cut: a LATE observation cannot alter the row", async () => {
		const observer = skillExposureObserverForSession(SESSION_ID)
		observer.observedLoad?.({
			loadId: `${SESSION_ID}\u0000call_skill`,
			version: VERSION,
			materialDigest: sha(MATERIAL),
		})

		const emitted: ClineMessage[] = []
		const failureRow = await failTheTurn(emitted)
		const frozen = JSON.stringify(failureRow.skillExposureReport)

		recordSkillExposureSubmission(SESSION_ID, "attempt-7", [{ toolUseId: "call_skill", contentDigest: sha(MATERIAL) }])

		expect(JSON.stringify(failureRow.skillExposureReport)).toBe(frozen)
		const afterwards = resolveSkillExposureReportForSession(SESSION_ID)
		expect(afterwards.coverage).toBe("unavailable")
		expect(afterwards.totals).toBeNull()

		releaseSkillExposureScope(SESSION_ID)
	})

	it("an unobserved scope still stamps the failure row with an explicit unavailable section", async () => {
		const emitted: ClineMessage[] = []
		const failureRow = await failTheTurn(emitted)
		expect((failureRow.text ?? "").length).toBeGreaterThan(0)
		expect(failureRow.skillExposureReport?.coverage).toBe("unavailable")
		expect(failureRow.skillExposureReport?.totals).toBeNull()
	})
})
