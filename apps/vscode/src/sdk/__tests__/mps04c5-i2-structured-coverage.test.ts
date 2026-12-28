// ACT-CLINEMM-MPS-04-C5 (W1b) — the truthful V1 route/metric coverage survives
// the REAL terminal publication seam, and the rendered section states the
// observed-DIRECT exposure explicitly while reporting trusted-user submitted
// exposure as UNKNOWN (never zero).
//
// This witness drives the SAME production helpers and promotion seam the C4
// structured-report witness uses. It asserts that the published
// `skillExposureReport` now carries a per-(route, metric) `metricCoverage`, that
// an unobservable metric is UNAVAILABLE with its bounded reason, and that the
// rendered Markdown never presents the trusted-user submitted exposure as zero.

import { createHash } from "node:crypto"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { ClineMessage } from "@/shared/ExtensionMessage"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import {
	recordSkillExposureMetricLoss,
	releaseSkillExposureCoverage,
	skillExposureMetricCoverage,
	skillExposureWindowFacts,
} from "../skill-exposure-coverage"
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

const SESSION_ID = "SESSION-MPS04-C5-I2-STRUCTURED-COVERAGE"
const TASK_ID = "TASK-MPS04-C5-I2-STRUCTURED-COVERAGE"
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
		getElmCompletionAuthorityDecision: () => ({ kind: "authorize", reason: "c5-i2-structured-coverage" }),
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

describe("MPS-04-C5 I2 — truthful V1 route/metric coverage in the structured receipt", () => {
	it("carries per-(route, metric) coverage; trusted-user submitted exposure is UNAVAILABLE, never zero", () => {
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
		expect(skillExposureWindowFacts(SESSION_ID).windowComplete).toBe(false)

		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))
		promote(coordinator, {
			ts: 9101,
			type: "say",
			say: "completion_result",
			text: MODEL_AUTHORED_REPORT,
			partial: false,
		})

		expect(emitted).toHaveLength(1)
		const published = emitted[0]
		expect(published.text).toBe(MODEL_AUTHORED_REPORT)
		const section = published.skillExposureReport
		expect(section).toBeDefined()
		expect(section!.coverage).toBe("observed-subset")
		expect(section!.totals?.uniqueRequestsWithSkillMaterial).toBe(1)

		const rows = section!.metricCoverage
		expect(rows.length).toBeGreaterThan(0)
		const at = (route: string, metric: string) => rows.find((r) => r.route === route && r.metric === metric)
		expect(at("direct", "submitted-exposure")).toEqual({
			route: "direct",
			metric: "submitted-exposure",
			coverage: "EXACT",
			reason: "OBSERVED_COMPLETE",
		})
		expect(at("user-expansion", "submitted-exposure")).toEqual({
			route: "user-expansion",
			metric: "submitted-exposure",
			coverage: "UNAVAILABLE",
			reason: "NO_USER_MESSAGE_HANDOFF_PROVENANCE",
		})
		expect(at("user-expansion", "invocation")).toEqual({
			route: "user-expansion",
			metric: "invocation",
			coverage: "EXACT",
			reason: "OBSERVED_COMPLETE",
		})

		expect(section!.markdown).toContain("observed direct submitted exposure: 1 request(s)")
		expect(section!.markdown).toContain("trusted-user submitted exposure: unavailable in V1")
		expect(section!.markdown).toContain("UNKNOWN, NOT zero")
		expect(section!.markdown).toContain("coverage user-expansion/submitted-exposure: UNAVAILABLE")
		expect(section!.versions[0].digest).toBe(VERSION_DIGEST)
		expect(section!.versions[0].digest).toHaveLength(64)
	})

	it("degrades honestly on recorded loss: no complete window and no exact direct claim", () => {
		beginSessionSkillExposureObservation(SESSION_ID)
		expect(beginUserExpansionSkillExposureObservation(SESSION_ID)).toBeDefined()
		recordSkillExposureMetricLoss(SESSION_ID, "direct", "submitted-exposure", "SUBMISSION_DIGEST_LOSS")

		// Metric-level coverage authority marks the direct exposure as a valid
		// LOWER BOUND with the bounded reason — never EXACT.
		const direct = skillExposureMetricCoverage(SESSION_ID).find(
			(row) => row.route === "direct" && row.metric === "submitted-exposure",
		)
		expect(direct).toEqual({
			route: "direct",
			metric: "submitted-exposure",
			coverage: "OBSERVED_LOWER_BOUND",
			reason: "SUBMISSION_DIGEST_LOSS",
		})

		const facts = skillExposureWindowFacts(SESSION_ID)
		expect(facts.windowComplete).toBe(false)
		expect(facts.observedWindowExact).toBe(false)

		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))
		promote(coordinator, {
			ts: 9102,
			type: "say",
			say: "completion_result",
			text: MODEL_AUTHORED_REPORT,
			partial: false,
		})
		const section = emitted[0].skillExposureReport!
		// ACT-CLINEMM-MPS-04-C6 (W1/R01): a loss-downgraded window is NOT erased.
		// The lost metric is downgraded to a valid LOWER BOUND with its bounded
		// reason, the unaffected metrics survive, and the aggregate is still
		// NEVER claimed exact, complete or zero.
		expect(section.coverage).toBe("observed-partial")
		expect(section.coverage).not.toBe("complete")
		expect(section.coverage).not.toBe("observed-subset")
		const lost = section.metricCoverage.find((row) => row.route === "direct" && row.metric === "submitted-exposure")
		expect(lost).toEqual({
			route: "direct",
			metric: "submitted-exposure",
			coverage: "OBSERVED_LOWER_BOUND",
			reason: "SUBMISSION_DIGEST_LOSS",
		})
		// The bounded reason survives into the rendered section.
		expect(section.markdown).toContain("SUBMISSION_DIGEST_LOSS")
		expect(section.markdown).toContain("observation: partial observation")
		expect(section.markdown).not.toContain("observation: complete observed window")
	})

	it("keeps metricCoverage empty when coverage is unavailable", () => {
		const receipt = cutHostSkillExposureReportForSession(SESSION_ID)
		expect(receipt.coverage).toBe("unavailable")
		expect(receipt.metricCoverage).toEqual([])
	})
})
