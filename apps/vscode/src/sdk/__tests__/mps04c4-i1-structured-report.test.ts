// ACT-CLINEMM-MPS-04-C4 (I1, R2) — the FULL bounded structured report survives
// the REAL terminal publication seam end-to-end.
//
// C3's reportFromSnapshot dropped per-version identity, outcome partition,
// availability and source. This witness drives the SAME production helpers and
// promotion seam the C3 complete-window witness uses, and asserts that the
// published `skillExposureReport` now carries the FULL structured record (full
// instruction SHA-256, outcome partition, availability, route coverage) — so a
// consumer never has to re-parse the rendered Markdown.

import { createHash } from "node:crypto"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { ClineMessage } from "@/shared/ExtensionMessage"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { releaseSkillExposureCoverage, skillExposureWindowFacts } from "../skill-exposure-coverage"
import {
	beginSessionSkillExposureObservation,
	beginUserExpansionSkillExposureObservation,
	cutHostSkillExposureReportForSession,
	recordSkillExposureDiscovery,
	recordSkillExposureSubmission,
	releaseSkillExposureScope,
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

const SESSION_ID = "SESSION-MPS04-C4-I1-STRUCTURED-REPORT"
const TASK_ID = "TASK-MPS04-C4-I1-STRUCTURED-REPORT"
const MODEL_AUTHORED_REPORT = "Shipped the parser.\n\n- rounding is half-up"
const MATERIAL = "SKILL-MATERIAL::alpha::v1"
const MATERIAL_DIGEST = sha(MATERIAL)
const VERSION_DIGEST = sha("SKILL-BODY::alpha::v1")
const VERSION = { id: "alpha", source: "repository", digest: VERSION_DIGEST }

afterEach(() => {
	releaseSkillExposureScope(SESSION_ID)
	releaseSkillExposureCoverage(SESSION_ID)
})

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
		getElmCompletionAuthorityDecision: () => ({ kind: "authorize", reason: "c4-i1-structured-report" }),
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

function promote(coordinator: SdkSessionEventCoordinator, row: ClineMessage): void {
	const internal = coordinator as unknown as {
		pendingCompletionAuthorityRow?: ClineMessage
		promoteCompletionAuthorityMarker: (event: unknown) => void
	}
	internal.pendingCompletionAuthorityRow = row
	internal.promoteCompletionAuthorityMarker({ type: "done" })
}

describe("MPS-04-C4 I1 — full bounded structured report survives the real terminal publication seam", () => {
	it("publishes the full per-version record, outcome partition, availability and route coverage", () => {
		recordSkillExposureDiscovery(SESSION_ID, { modelAddressable: ["alpha", "beta"], userOnly: ["gamma"] }, "direct")
		recordSkillExposureDiscovery(SESSION_ID, { modelAddressable: [], userOnly: ["gamma"] }, "user-expansion")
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
		expect(beginUserExpansionSkillExposureObservation(SESSION_ID)).toBeDefined()
		// ACT-CLINEMM-MPS-04-C5 (W1a): attachment of every applicable route is NOT
		// completeness. The trusted-user route's submitted-exposure metric is
		// structurally unobservable in V1, so the window is NOT complete — but
		// the observable window WAS fully covered, so the structured record is
		// still published as an explicitly-labelled observed SUBSET.
		expect(skillExposureWindowFacts(SESSION_ID).windowComplete).toBe(false)

		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))
		promote(coordinator, {
			ts: 9001,
			type: "say",
			say: "completion_result",
			text: MODEL_AUTHORED_REPORT,
			partial: false,
		})

		expect(emitted).toHaveLength(1)
		const published = emitted[0]
		expect(published.ts).toBe(9001)
		expect(published.isAuthoritativelyCompletedResult).toBe(true)
		expect(published.text).toBe(MODEL_AUTHORED_REPORT)

		const section = published.skillExposureReport
		expect(section).toBeDefined()
		// ACT-CLINEMM-MPS-04-C5 (W1a): the observed SUBSET (not a claimed-complete
		// aggregate) — the trusted-user submitted-exposure metric is
		// structurally unobservable in V1.
		expect(section!.coverage).toBe("observed-subset")
		expect(section!.scopeId).toBe(SESSION_ID)
		expect(section!.totals).toEqual({
			attempts: 1,
			selected: 1,
			loaded: 1,
			distinctExposedVersions: 1,
			uniqueRequestsWithSkillMaterial: 1,
		})
		expect(section!.distinctLoadedVersions).toBe(1)
		expect(section!.available).toEqual({ modelAddressable: 2, userOnly: 1 })
		expect(section!.attemptsByOutcome).toEqual({ selected: 1 })
		expect(section!.versions).toHaveLength(1)
		expect(section!.versions[0]).toEqual({
			id: "alpha",
			source: "repository",
			digest: VERSION_DIGEST,
			calls: 1,
			loads: 1,
			requestsExposed: 1,
		})
		expect(section!.versions[0].digest).toHaveLength(64)
		expect(section!.markdown).toContain(VERSION_DIGEST.slice(0, 12))
		expect(section!.routeCoverage).toEqual({
			applicable: ["direct", "user-expansion"],
			attached: ["direct", "user-expansion"],
			missing: [],
		})
	})

	it("publishes a KNOWN-EMPTY structured record (zero, not unavailable) on the same seam", () => {
		beginSessionSkillExposureObservation(SESSION_ID)
		beginUserExpansionSkillExposureObservation(SESSION_ID)
		// ACT-CLINEMM-MPS-05 (R01): a known-empty window is POSITIVELY observed
		// empty on each route (an empty discovery snapshot is evidence; merely
		// attaching the observer is not).
		recordSkillExposureDiscovery(SESSION_ID, { modelAddressable: [], userOnly: [] }, "direct")
		recordSkillExposureDiscovery(SESSION_ID, { modelAddressable: [], userOnly: [] }, "user-expansion")
		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))
		promote(coordinator, {
			ts: 9002,
			type: "say",
			say: "completion_result",
			text: MODEL_AUTHORED_REPORT,
			partial: false,
		})
		const section = emitted[0].skillExposureReport
		// ACT-CLINEMM-MPS-04-C5 (W1a): a known-empty OBSERVED SUBSET (zero, not
		// unavailable) — the aggregate exposure is not claimed exact while the
		// trusted-user submitted-exposure metric is unobservable in V1.
		expect(section!.coverage).toBe("observed-subset")
		expect(section!.distinctLoadedVersions).toBe(0)
		expect(section!.available).toEqual({ modelAddressable: 0, userOnly: 0 })
		expect(section!.attemptsByOutcome).toEqual({})
		expect(section!.versions).toEqual([])
		expect(section!.routeCoverage.missing).toEqual([])
	})

	it("keeps the structured record honestly NULL/empty when coverage is unavailable", () => {
		const receipt = cutHostSkillExposureReportForSession(SESSION_ID)
		expect(receipt.coverage).toBe("unavailable")
		expect(receipt.totals).toBeNull()
		expect(receipt.distinctLoadedVersions).toBeNull()
		expect(receipt.available).toBeNull()
		expect(receipt.attemptsByOutcome).toEqual({})
		expect(receipt.versions).toEqual([])
		expect(receipt.routeCoverage).toEqual({ applicable: [], attached: [], missing: [] })
	})
})
