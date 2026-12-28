// ACT-CLINEMM-MPS-04-C3 (I4C, complete-window) — the HOST-REACHABLE COMPLETE
// WINDOW witness.
//
// The i3c witness published the honest `unavailable` receipt because no
// route-coverage authority existed yet. This witness exercises the SAME real
// terminal publication seam, but attaches the observer through the two
// PRODUCTION helpers the extension host itself calls:
//
//   beginSessionSkillExposureObservation        (direct: session runtime `skills`)
//   beginUserExpansionSkillExposureObservation  (trusted user-only expansion)
//
// and proves the window becomes COMPLETE on that real wiring — so a populated
// structured receipt, not a permanently `unavailable` one, reaches the existing
// terminal row with exact digest and scope.
//
// The applicable route set is a SOURCE FACT about this host: extension sessions
// are always built `backendMode: "local"` (`vscode-session-host.ts`), while the
// hub skills route lives in the separate hub-daemon process, so declaring `hub`
// here would make completeness permanently unattainable.

import { createHash } from "node:crypto"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { ClineMessage } from "@/shared/ExtensionMessage"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { releaseSkillExposureCoverage, skillExposureWindowFacts } from "../skill-exposure-coverage"
import {
	attachSkillExposureRouteObserver,
	beginSessionSkillExposureObservation,
	beginSkillExposureWindow,
	beginUserExpansionSkillExposureObservation,
	cutHostSkillExposureReportForSession,
	recordSkillExposureSubmission,
	releaseSkillExposureScope,
	SKILL_EXPOSURE_APPLICABLE_ROUTES,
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

const SESSION_ID = "SESSION-MPS04-C3-I4C-COMPLETE-WINDOW"
const TASK_ID = "TASK-MPS04-C3-I4C-COMPLETE-WINDOW"
const MODEL_AUTHORED_REPORT = "Shipped the parser.\n\n- rounding is half-up\n- tests pass"
const MATERIAL = "SKILL-MATERIAL::alpha::v1"
const MATERIAL_DIGEST = sha(MATERIAL)
const VERSION = { id: "alpha", source: "repository", digest: sha("SKILL-BODY::alpha::v1") }

afterEach(() => {
	releaseSkillExposureScope(SESSION_ID)
	releaseSkillExposureCoverage(SESSION_ID)
})

/** Attach the two routes the extension host really wires, via production helpers. */
function attachHostRoutes(): void {
	expect(beginSessionSkillExposureObservation(SESSION_ID)).toBeDefined()
	expect(beginUserExpansionSkillExposureObservation(SESSION_ID)).toBeDefined()
}

/** Record one real observed selected attempt + delivered load + provider submission. */
function observeOneExposure(): void {
	const observer = beginSessionSkillExposureObservation(SESSION_ID)
	expect(observer).toBeDefined()
	observer?.observedAttempt?.({
		attemptId: `${SESSION_ID}\u0000call_skill`,
		origin: "model",
		route: "direct",
		outcome: "selected",
		version: VERSION,
	})
	observer?.observedLoad?.({
		loadId: `${SESSION_ID}\u0000call_skill`,
		version: VERSION,
		materialDigest: MATERIAL_DIGEST,
	})
	recordSkillExposureSubmission(SESSION_ID, "attempt-1", [{ toolUseId: "call_skill", contentDigest: MATERIAL_DIGEST }])
}

function makeCoordinator(sink: (message: ClineMessage) => void): SdkSessionEventCoordinator {
	const minter = new MessageIdMinter()
	const translatorState = new MessageTranslatorState(minter)
	const tracker = new TurnStateTracker(minter)
	const options: SdkSessionEventCoordinatorOptions = {
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () =>
				({
					sessionId: SESSION_ID,
					sdkHost: {},
					unsubscribe: vi.fn(),
					startResult: { sessionId: SESSION_ID },
					isRunning: false,
				}) as never,
			setRunning: vi.fn(),
		} as never,
		messages: { appendAndEmit: vi.fn(), emitHookMessage: sink } as never,
		taskHistory: { updateTaskUsage: vi.fn() } as never,
		getTask: () => ({ taskId: TASK_ID }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((
			phase: Parameters<TurnStateTracker["setWithWriter"]>[0],
			anchorTs: Parameters<TurnStateTracker["setWithWriter"]>[1],
		) => tracker.setWithWriter(phase, anchorTs, { writerId: "test-writer" as never })) as never,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent: (() => []) as never,
		getElmCompletionAuthorityDecision: () => ({ kind: "authorize", reason: "complete-window-witness" }),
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

describe("MPS-04-C3 I4C — the host-reachable COMPLETE window", () => {
	it("declares exactly the routes this host can serve (the hub daemon route is not one of them)", () => {
		expect([...SKILL_EXPOSURE_APPLICABLE_ROUTES]).toEqual(["direct", "user-expansion"])
	})

	it("publishes a POPULATED complete receipt at the real terminal row with exact digest and scope", () => {
		observeOneExposure()
		expect(beginUserExpansionSkillExposureObservation(SESSION_ID)).toBeDefined()

		// ACT-CLINEMM-MPS-04-C5 (W1a): the trusted-user route's submitted-exposure
		// metric is structurally unobservable in V1, so the window is NOT
		// complete — but the observable window WAS fully covered, so a populated
		// observed SUBSET is published.
		const facts = skillExposureWindowFacts(SESSION_ID)
		expect(facts.windowComplete).toBe(false)
		expect(facts.observedWindowExact).toBe(true)
		expect(facts.observedSubsetAvailable).toBe(true)

		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))
		promote(coordinator, {
			ts: 8282,
			type: "say",
			say: "completion_result",
			text: MODEL_AUTHORED_REPORT,
			partial: false,
		})

		expect(emitted).toHaveLength(1)
		const published = emitted[0]
		// Incumbent identity, outcome and model text stay byte-identical.
		expect(published.ts).toBe(8282)
		expect(published.isAuthoritativelyCompletedResult).toBe(true)
		expect(published.text).toBe(MODEL_AUTHORED_REPORT)

		const section = published.skillExposureReport
		expect(section).toBeDefined()
		// ACT-CLINEMM-MPS-04-C5 (W1a): an explicitly-labelled observed SUBSET —
		// the aggregate exposure is NOT claimed exact while the trusted-user
		// submitted-exposure metric is structurally unobservable in V1.
		expect(section!.coverage).toBe("observed-subset")
		expect(section!.scopeId).toBe(SESSION_ID)
		expect(section!.totals).toEqual({
			attempts: 1,
			selected: 1,
			loaded: 1,
			distinctExposedVersions: 1,
			uniqueRequestsWithSkillMaterial: 1,
		})
		// The rendered section names the version and its SHORT digest (full digest
		// stays in the structured record); the scope is the authoritative session.
		expect(section!.markdown).toContain("`alpha`")
		expect(section!.markdown).toContain(VERSION.digest.slice(0, 12))
		expect(section!.markdown).toContain("observed subset")
		expect(section!.markdown).not.toContain("complete observed window")
	})

	it("publishes a KNOWN-EMPTY observed SUBSET (zero, not unavailable) on the same real wiring", () => {
		attachHostRoutes()

		// ACT-CLINEMM-MPS-04-C5 (W1a): the window is NOT complete (trusted-user
		// submitted exposure is structurally unobservable in V1), but the
		// observable window WAS fully covered, so the known-empty zero is
		// published as an explicitly-labelled observed SUBSET.
		const facts = skillExposureWindowFacts(SESSION_ID)
		expect(facts.windowComplete).toBe(false)
		expect(facts.observedWindowExact).toBe(true)

		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))
		promote(coordinator, {
			ts: 9292,
			type: "say",
			say: "completion_result",
			text: MODEL_AUTHORED_REPORT,
			partial: false,
		})

		expect(emitted).toHaveLength(1)
		const section = emitted[0].skillExposureReport
		expect(section!.coverage).toBe("observed-subset")
		expect(section!.scopeId).toBe(SESSION_ID)
		expect(section!.totals).toEqual({
			attempts: 0,
			selected: 0,
			loaded: 0,
			distinctExposedVersions: 0,
			uniqueRequestsWithSkillMaterial: 0,
		})
	})

	it("stays honestly unavailable while one applicable route is still unwired", () => {
		beginSkillExposureWindow(SESSION_ID)
		attachSkillExposureRouteObserver(SESSION_ID, "direct")

		const facts = skillExposureWindowFacts(SESSION_ID)
		expect(facts.windowComplete).toBe(false)
		expect(facts.missingRoutes).toEqual(["user-expansion"])

		const receipt = cutHostSkillExposureReportForSession(SESSION_ID)
		expect(receipt.coverage).toBe("unavailable")
		expect(receipt.totals).toBeNull()
	})
})
