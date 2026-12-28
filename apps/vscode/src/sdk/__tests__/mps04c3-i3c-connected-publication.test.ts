// ACT-CLINEMM-MPS-04-C3 (I3c) — the CONNECTED terminal publication witness.
//
// The seam under test is the PRODUCTION completion-authorization publication of
// the real SdkSessionEventCoordinator (`promoteCompletionAuthorityMarker`), the
// same seam an incumbent task reaches when its completion row is promoted.
//
// What this witness establishes, and what it deliberately does NOT claim:
//
//   - the promoted row carries the optional `skillExposureReport` section;
//   - the section is the HONEST `unavailable` state with NULL totals, because
//     this ACT has no route-coverage authority yet (no fabricated zero);
//   - the model-authored `text` and the incumbent outcome/identity are
//     byte-unchanged by the observer;
//   - the cut RELEASES the scope, so a late observation cannot alter the
//     published receipt nor resurrect a complete window.
//
// It does NOT claim a populated report: that requires the undispatched
// hub/trusted-slash routes to be instrumented first (a host completeness fact).

import { createHash } from "node:crypto"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { ClineMessage } from "@/shared/ExtensionMessage"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState } from "../message-translator"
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

const SESSION_ID = "SESSION-MPS04-C3-I3C-CONNECTED"
const TASK_ID = "TASK-MPS04-C3-I3C-CONNECTED"
const MODEL_AUTHORED_REPORT = "Shipped the parser.\n\n- rounding is half-up\n- tests pass"
const MATERIAL = "SKILL-MATERIAL::alpha::v1"
const VERSION = { id: "alpha", source: "repository", digest: sha(MATERIAL) }

afterEach(() => {
	releaseSkillExposureScope(SESSION_ID)
})

/** Record one real observed load + matching provider submission on the scope. */
function observeOneExposure(session: string): void {
	const observer = skillExposureObserverForSession(session)
	observer.observedLoad?.({
		loadId: `${session}\u0000call_skill`,
		version: VERSION,
		materialDigest: sha(MATERIAL),
	})
	recordSkillExposureSubmission(session, "attempt-1", [{ toolUseId: "call_skill", contentDigest: sha(MATERIAL) }])
}

function makeCoordinator(
	sink: (message: ClineMessage) => void,
	// `null` is the "no active session" sentinel: passing `undefined` would just
	// trigger this parameter's default and silently keep the real session.
	sessionId: string | null = SESSION_ID,
): SdkSessionEventCoordinator {
	const minter = new MessageIdMinter()
	const translatorState = new MessageTranslatorState(minter)
	const tracker = new TurnStateTracker(minter)
	const options: SdkSessionEventCoordinatorOptions = {
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () =>
				sessionId === null
					? undefined
					: ({
							sessionId,
							sdkHost: {},
							unsubscribe: vi.fn(),
							startResult: { sessionId },
							isRunning: false,
						} as never),
			setRunning: vi.fn(),
		} as never,
		messages: { appendAndEmit: vi.fn(), emitHookMessage: sink } as never,
		taskHistory: { updateTaskUsage: vi.fn() } as never,
		getTask: () => ({ taskId: TASK_ID }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((
			phase: Parameters<TurnStateTracker["setWithWriter"]>[0],
			anchorTs: Parameters<TurnStateTracker["setWithWriter"]>[1],
			writerId: Parameters<TurnStateTracker["setWithWriter"]>[2] extends { writerId?: infer W } ? W : never,
		) => tracker.setWithWriter(phase, anchorTs, { writerId: (writerId ?? "test-writer") as never })) as never,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent: (() => []) as never,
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
	}
	return new SdkSessionEventCoordinator(options)
}

/** Invoke the production promotion seam with a tracked completion row. */
function promote(coordinator: SdkSessionEventCoordinator, row: ClineMessage): void {
	const internal = coordinator as unknown as {
		pendingCompletionAuthorityRow?: ClineMessage
		promoteCompletionAuthorityMarker: (event: unknown) => void
	}
	internal.pendingCompletionAuthorityRow = row
	internal.promoteCompletionAuthorityMarker({ type: "done" })
}

describe("MPS-04-C3 I3c — connected publication of the skill-exposure section", () => {
	it("publishes exactly ONE honest unavailable section on the promoted row with the model text byte-unchanged", () => {
		observeOneExposure(SESSION_ID)

		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))
		const completionRow: ClineMessage = {
			ts: 4242,
			type: "say",
			say: "completion_result",
			text: MODEL_AUTHORED_REPORT,
			partial: false,
		}
		promote(coordinator, completionRow)

		expect(emitted).toHaveLength(1)
		const published = emitted[0]
		// Incumbent identity and outcome are conserved.
		expect(published.ts).toBe(completionRow.ts)
		expect(published.isAuthoritativelyCompletedResult).toBe(true)
		// The model's report is byte-identical: the section is a SIBLING field.
		expect(published.text).toBe(MODEL_AUTHORED_REPORT)
		// The optional section is attached, and it is honest: no fabricated zero.
		const section = published.skillExposureReport
		expect(section).toBeDefined()
		expect(section!.coverage).toBe("unavailable")
		expect(section!.totals).toBeNull()
		expect(section!.scopeId).toBe(SESSION_ID)
		expect(section!.markdown).toContain("NOT zero")
	})

	it("releases the scope at the cut, so a LATE observation cannot alter the published receipt", () => {
		observeOneExposure(SESSION_ID)

		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))
		promote(coordinator, {
			ts: 5150,
			type: "say",
			say: "completion_result",
			text: MODEL_AUTHORED_REPORT,
			partial: false,
		})

		expect(emitted).toHaveLength(1)
		const frozen = JSON.stringify(emitted[0].skillExposureReport)

		// Duplicate and genuine later submissions arrive AFTER the terminal cut.
		recordSkillExposureSubmission(SESSION_ID, "attempt-1", [{ toolUseId: "call_skill", contentDigest: sha(MATERIAL) }])
		recordSkillExposureSubmission(SESSION_ID, "attempt-2", [{ toolUseId: "call_skill", contentDigest: sha(MATERIAL) }])

		expect(JSON.stringify(emitted[0].skillExposureReport)).toBe(frozen)
		// The released scope cannot be silently reconstructed as complete.
		const afterwards = resolveSkillExposureReportForSession(SESSION_ID)
		expect(afterwards.coverage).toBe("unavailable")
		expect(afterwards.totals).toBeNull()
	})

	it("an absent active session still publishes the row with an explicit unavailable receipt and no throw", () => {
		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message), null)
		promote(coordinator, {
			ts: 6161,
			type: "say",
			say: "completion_result",
			text: MODEL_AUTHORED_REPORT,
			partial: false,
		})

		expect(emitted).toHaveLength(1)
		const published = emitted[0]
		expect(published.isAuthoritativelyCompletedResult).toBe(true)
		expect(published.text).toBe(MODEL_AUTHORED_REPORT)
		expect(published.skillExposureReport?.coverage).toBe("unavailable")
		expect(published.skillExposureReport?.totals).toBeNull()
		expect(published.skillExposureReport?.scopeId).toBe("")
	})
})
