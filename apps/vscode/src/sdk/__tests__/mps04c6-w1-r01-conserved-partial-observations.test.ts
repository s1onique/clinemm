// ACT-CLINEMM-MPS-04-C6 (W1) — R01: TRUSTWORTHY INDEPENDENTLY OBSERVED METRICS
// ARE CONSERVED AT THE REAL TERMINAL CUT AND RECEIVED STRUCTURED PAYLOAD.
//
// On the entry source this file is the executable RED. The host's own route/
// metric coverage authority computes `observedSubsetAvailable` from facts it
// has positively established (an attached route whose metric is EXACT or a
// valid OBSERVED_LOWER_BOUND), but the terminal cut only ever honours
// `windowComplete` / `observedWindowExact`, and the report projection empties
// metricCoverage / routeCoverage / versions / totals whenever the window label
// is `unavailable`. Independently observed facts therefore disappear merely
// because an UNRELATED route or metric was not observed — a loss of knowledge
// that is NOT honesty:
//
//   P01 direct observed, user-expansion route NOT attached
//   P02 trusted-user expansion + direct observations, direct submission LOSS
//   P03 one positively EXACT (zero) metric beside an unknown / disabled metric
//   P04 duplicate identities + an unattached route; no inflation
//   P05 fresh / never-observed scope (no synthetic counts)
//   P06 healthy direct + trusted window (the C5 observed-subset result stays)
//
// Every witness drives the REAL production observation ingress
// (beginSessionSkillExposureObservation / recordSkillExposureSubmission) and
// the REAL coordinator terminal cut, and asserts on the RECEIVED structured
// payload. SYNTHETIC_REAL: scripted model/adapter behaviour over real seams.

import { createHash } from "node:crypto"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { ClineMessage } from "@/shared/ExtensionMessage"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { disableSkillExposureMetric, releaseSkillExposureCoverage, skillExposureWindowFacts } from "../skill-exposure-coverage"
import {
	beginSessionSkillExposureObservation,
	beginUserExpansionSkillExposureObservation,
	cutHostSkillExposureReportForSession,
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

const SESSION_ID = "SESSION-MPS04-C6-W1-R01-CONSERVATION"
const TASK_ID = "TASK-MPS04-C6-W1-R01-CONSERVATION"
const MODEL_AUTHORED_REPORT = "Shipped the parser.\n\n- rounding is half-up"
const MATERIAL = "SKILL-MATERIAL::alpha::v1"
const MATERIAL_DIGEST = sha(MATERIAL)
const VERSION_DIGEST = sha("SKILL-BODY::alpha::v1")
const VERSION = { id: "alpha", source: "repository", digest: VERSION_DIGEST }
const SKILL_CALL_ID = "call_skill"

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
		getElmCompletionAuthorityDecision: () => ({ kind: "authorize", reason: "c6-w1-r01-conservation" }),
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

/** The REAL terminal publication seam: promote ONE completion row. */
function promoteOnce(ts: number): ClineMessage {
	const emitted: ClineMessage[] = []
	const coordinator = makeCoordinator((message) => emitted.push(message))
	const internal = coordinator as unknown as {
		pendingCompletionAuthorityRow?: ClineMessage
		promoteCompletionAuthorityMarker: (event: unknown) => void
	}
	internal.pendingCompletionAuthorityRow = {
		ts,
		type: "say",
		say: "completion_result",
		text: MODEL_AUTHORED_REPORT,
		partial: false,
	}
	internal.promoteCompletionAuthorityMarker({ type: "done" })
	expect(emitted).toHaveLength(1)
	return emitted[0]
}

/** REAL direct-route observation: one selected attempt, one load, one submission. */
function observeDirectOn(observer: ReturnType<typeof beginSessionSkillExposureObservation>): void {
	observer?.observedAttempt?.({
		attemptId: `${SESSION_ID}\u0000${SKILL_CALL_ID}`,
		origin: "model",
		route: "direct",
		outcome: "selected",
		version: VERSION,
	})
	observer?.observedLoad?.({
		loadId: `${SESSION_ID}\u0000${SKILL_CALL_ID}`,
		version: VERSION,
		materialDigest: MATERIAL_DIGEST,
	})
	recordSkillExposureSubmission(SESSION_ID, "attempt-1", [{ toolUseId: SKILL_CALL_ID, contentDigest: MATERIAL_DIGEST }])
}

const rowAt = (
	rows: ReadonlyArray<{ route: string; metric: string; coverage: string; reason: string }>,
	route: string,
	metric: string,
): { route: string; metric: string; coverage: string; reason: string } | undefined =>
	rows.find((row) => row.route === route && row.metric === metric)

describe("MPS-04-C6 W1/R01 — independently observed metrics survive the real cut", () => {
	it("P01 — direct observations survive when the user-expansion route is NOT attached", () => {
		const observer = beginSessionSkillExposureObservation(SESSION_ID)
		expect(observer).toBeDefined()
		observeDirectOn(observer)
		// The trusted-user route is DECLARED applicable but NEVER attached.
		const facts = skillExposureWindowFacts(SESSION_ID)
		expect(facts.attachedRoutes).toEqual(["direct"])
		expect(facts.missingRoutes).toEqual(["user-expansion"])
		expect(facts.windowComplete).toBe(false)
		expect(facts.observedWindowExact).toBe(false)
		// The host's own authority knows a trustworthy subset survived.
		expect(facts.observedSubsetAvailable).toBe(true)

		const published = promoteOnce(9001)
		expect(published.text).toBe(MODEL_AUTHORED_REPORT)
		const section = published.skillExposureReport
		expect(section).toBeDefined()

		// The window is NEVER claimed all-route exact.
		expect(section!.coverage).not.toBe("complete")

		// KNOWN DIRECT METRICS ARE CONSERVED.
		const rows = section!.metricCoverage
		expect(rows.length).toBeGreaterThan(0)
		expect(rowAt(rows, "direct", "submitted-exposure")).toEqual({
			route: "direct",
			metric: "submitted-exposure",
			coverage: "EXACT",
			reason: "OBSERVED_COMPLETE",
		})
		expect(rowAt(rows, "direct", "invocation")).toEqual({
			route: "direct",
			metric: "invocation",
			coverage: "EXACT",
			reason: "OBSERVED_COMPLETE",
		})

		// USER METRICS ARE NOT INFERRED FROM THE UNATTACHED ROUTE.
		expect(rowAt(rows, "user-expansion", "submitted-exposure")).toEqual({
			route: "user-expansion",
			metric: "submitted-exposure",
			coverage: "UNAVAILABLE",
			reason: "ROUTE_OBSERVER_NOT_ATTACHED",
		})
		expect(rowAt(rows, "user-expansion", "invocation")).toEqual({
			route: "user-expansion",
			metric: "invocation",
			coverage: "UNAVAILABLE",
			reason: "ROUTE_OBSERVER_NOT_ATTACHED",
		})

		// THE ROUTE FACTS THEMSELVES SURVIVE.
		expect(section!.routeCoverage.applicable).toEqual(["direct", "user-expansion"])
		expect(section!.routeCoverage.attached).toEqual(["direct"])
		expect(section!.routeCoverage.missing).toEqual(["user-expansion"])

		// FULL VERSION / SOURCE / DIGEST IDENTITY SURVIVES.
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

		// Independently supported counts survive, clearly labelled as a subset.
		expect(section!.totals?.uniqueRequestsWithSkillMaterial).toBe(1)

		// The persisted/restored structured receipt is byte-identical.
		const restored = JSON.parse(JSON.stringify(published)) as ClineMessage
		expect(JSON.stringify(restored.skillExposureReport)).toBe(JSON.stringify(section))
		// Display/copy carry the host section exactly once.
		const heading = section!.markdown.split("\n").find((line) => line.includes("**")) ?? ""
		expect(heading.length).toBeGreaterThan(0)
		expect(section!.markdown.split(heading).length - 1).toBe(1)
		expect(`${MODEL_AUTHORED_REPORT}\n\n${section!.markdown}`.split(heading).length - 1).toBe(1)
	})

	it("P02 — a direct submission LOSS downgrades only that metric; the rest survives with its reason", () => {
		const observer = beginSessionSkillExposureObservation(SESSION_ID)
		observeDirectOn(observer)
		expect(beginUserExpansionSkillExposureObservation(SESSION_ID)).toBeDefined()
		// The runtime reported digest loss with NO tool result surviving the cap.
		recordSkillExposureSubmission(SESSION_ID, "attempt-loss", [], { digestTruncatedCount: 2 })

		const facts = skillExposureWindowFacts(SESSION_ID)
		expect(facts.windowComplete).toBe(false)
		expect(facts.observedWindowExact).toBe(false)
		expect(facts.observedSubsetAvailable).toBe(true)

		const published = promoteOnce(9002)
		const section = published.skillExposureReport!
		expect(section.coverage).not.toBe("complete")
		const rows = section.metricCoverage
		expect(rows.length).toBeGreaterThan(0)

		// THE LOST DIRECT METRIC IS DOWNGRADED, WITH THE BOUNDED REASON.
		expect(rowAt(rows, "direct", "submitted-exposure")).toEqual({
			route: "direct",
			metric: "submitted-exposure",
			coverage: "OBSERVED_LOWER_BOUND",
			reason: "SUBMISSION_DIGEST_LOSS",
		})
		// THE UNAFFECTED DIRECT METRICS SURVIVE AS EXACT.
		expect(rowAt(rows, "direct", "invocation")?.coverage).toBe("EXACT")
		expect(rowAt(rows, "direct", "load")?.coverage).toBe("EXACT")
		// THE TRUSTED-USER CONSTRUCTION SURVIVES; its submitted exposure is
		// structurally unobservable in V1, never zero.
		expect(rowAt(rows, "user-expansion", "load")?.coverage).toBe("EXACT")
		expect(rowAt(rows, "user-expansion", "submitted-exposure")).toEqual({
			route: "user-expansion",
			metric: "submitted-exposure",
			coverage: "UNAVAILABLE",
			reason: "NO_USER_MESSAGE_HANDOFF_PROVENANCE",
		})
		// Identity/digest still conserved.
		expect(section.versions[0]?.digest).toBe(VERSION_DIGEST)
		// The bounded reason survives reception and rendering.
		expect(section.markdown).toContain("SUBMISSION_DIGEST_LOSS")
	})

	it("P03 — an exact zero is asserted only where the metric is EXACT; unknown/disabled is never zero", () => {
		const observer = beginSessionSkillExposureObservation(SESSION_ID)
		// A LOAD without any invocation attempt: invocation is EXACTLY zero on
		// the attached direct route.
		observer?.observedLoad?.({
			loadId: `${SESSION_ID}\u0000${SKILL_CALL_ID}`,
			version: VERSION,
			materialDigest: MATERIAL_DIGEST,
		})
		recordSkillExposureSubmission(SESSION_ID, "attempt-1", [{ toolUseId: SKILL_CALL_ID, contentDigest: MATERIAL_DIGEST }])
		// One metric is POSITIVELY DISABLED.
		disableSkillExposureMetric(SESSION_ID, "direct", "discovery")

		const published = promoteOnce(9003)
		const section = published.skillExposureReport!
		expect(section.coverage).not.toBe("complete")
		const rows = section.metricCoverage
		expect(rows.length).toBeGreaterThan(0)

		// Positively EXACT zero metric carries its own evidence.
		expect(rowAt(rows, "direct", "invocation")).toEqual({
			route: "direct",
			metric: "invocation",
			coverage: "EXACT",
			reason: "OBSERVED_COMPLETE",
		})
		// A disabled metric is DISABLED, never zero/exact.
		expect(rowAt(rows, "direct", "discovery")).toEqual({
			route: "direct",
			metric: "discovery",
			coverage: "DISABLED",
			reason: "ROUTE_OBSERVER_POSITIVELY_DISABLED",
		})
		// An unknown (unattached) metric is never zero.
		expect(rowAt(rows, "user-expansion", "load")?.coverage).toBe("UNAVAILABLE")

		// The other trustworthy, NONZERO observation is preserved.
		expect(rowAt(rows, "direct", "submitted-exposure")?.coverage).toBe("EXACT")
		expect(section.versions[0]?.requestsExposed).toBe(1)
		expect(section.versions[0]?.loads).toBe(1)
	})

	it("P04 — duplicate identities never inflate; unobserved routes stay unknown", () => {
		const observer = beginSessionSkillExposureObservation(SESSION_ID)
		observeDirectOn(observer)
		// The SAME attempt identity is re-delivered by the incumbent wrapper.
		observer?.observedAttempt?.({
			attemptId: `${SESSION_ID}\u0000${SKILL_CALL_ID}`,
			origin: "model",
			route: "direct",
			outcome: "selected",
			version: VERSION,
		})
		// The SAME request identity is re-delivered.
		recordSkillExposureSubmission(SESSION_ID, "attempt-1", [{ toolUseId: SKILL_CALL_ID, contentDigest: MATERIAL_DIGEST }])

		const published = promoteOnce(9004)
		const section = published.skillExposureReport!
		// No inflation from the duplicate identities.
		expect(section.totals?.uniqueRequestsWithSkillMaterial).toBe(1)
		expect(section.versions[0]?.requestsExposed).toBe(1)
		expect(section.versions[0]?.calls).toBe(1)
		// Conserved facts are still there; the unknown route is still unknown.
		const rows = section.metricCoverage
		expect(rows.length).toBeGreaterThan(0)
		expect(rowAt(rows, "direct", "submitted-exposure")?.coverage).toBe("EXACT")
		expect(rowAt(rows, "user-expansion", "invocation")?.coverage).toBe("UNAVAILABLE")
	})

	it("P05 — a never-observed scope reports honest unavailability, never synthetic counts", () => {
		// No accumulator at all for this scope.
		const receipt = cutHostSkillExposureReportForSession(SESSION_ID)
		expect(receipt.coverage).toBe("unavailable")
		expect(receipt.totals).toBeNull()
		expect(receipt.metricCoverage).toEqual([])
		expect(receipt.versions).toEqual([])
		expect(receipt.markdown).toContain("NOT zero")

		// A scope opened and fully attached: a legitimate known-empty window is
		// DISTINCT from unavailability.
		const observer = beginSessionSkillExposureObservation(SESSION_ID)
		expect(observer).toBeDefined()
		expect(beginUserExpansionSkillExposureObservation(SESSION_ID)).toBeDefined()
		const attached = cutHostSkillExposureReportForSession(SESSION_ID)
		expect(attached.coverage).not.toBe("unavailable")
		expect(attached.totals?.attempts).toBe(0)
	})

	it("P06 — the healthy direct + trusted window keeps the C5 observed-subset result", () => {
		const observer = beginSessionSkillExposureObservation(SESSION_ID)
		observeDirectOn(observer)
		expect(beginUserExpansionSkillExposureObservation(SESSION_ID)).toBeDefined()
		// ACT-CLINEMM-MPS-05 (R01): a healthy window observes DISCOVERY on each
		// route; attachment alone is not discovery evidence.
		observer?.observedDiscovery?.({ route: "direct", modelAddressable: ["alpha"], userOnly: [] })
		beginUserExpansionSkillExposureObservation(SESSION_ID)?.observedDiscovery?.({
			route: "user-expansion",
			modelAddressable: [],
			userOnly: [],
		})

		const facts = skillExposureWindowFacts(SESSION_ID)
		expect(facts.observedWindowExact).toBe(true)
		expect(facts.windowComplete).toBe(false)

		const published = promoteOnce(9006)
		const section = published.skillExposureReport!
		expect(section.coverage).toBe("observed-subset")
		expect(section.totals?.uniqueRequestsWithSkillMaterial).toBe(1)
		expect(section.versions[0]?.digest).toBe(VERSION_DIGEST)
		const rows = section.metricCoverage
		expect(rowAt(rows, "direct", "submitted-exposure")?.coverage).toBe("EXACT")
		expect(rowAt(rows, "user-expansion", "submitted-exposure")).toEqual({
			route: "user-expansion",
			metric: "submitted-exposure",
			coverage: "UNAVAILABLE",
			reason: "NO_USER_MESSAGE_HANDOFF_PROVENANCE",
		})
		expect(section.markdown).toContain("observed direct submitted exposure: 1 request(s)")
		expect(section.markdown).toContain("UNKNOWN, NOT zero")
	})
})
