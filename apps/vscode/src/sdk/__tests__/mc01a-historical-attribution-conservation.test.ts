/**
 * MC-01A (W3) — the CONSERVATION witnesses for the BOUNDED repair.
 *
 * WHAT IS UNDER TEST
 * ------------------
 * `resolveCapturedSession` WITHHOLDS a historical session from the
 * captured session, because the captured session drives LIVE evidence
 * acquisition. The bounded repair binds that historical session as an
 * explicit ATTRIBUTION dimension instead:
 *
 *   `subject.attributionSessionId`
 *     -> `IncidentSealSubject.historicalAttributionSessionId`
 *     -> `EvidenceSubject.historicalAttributionSessionId`
 *     -> `matchesSubjectBySession` (the ALREADY-RETAINED
 *        model-behavior selection ONLY).
 *
 * These witnesses assert the boundary of that repair:
 *
 *   1. the historical attribution SELECTS retained evidence while the
 *      live acquisition seam is handed NO session at all;
 *   2. a genuinely ambiguous and a sentinel-only identity stay
 *      FAIL-CLOSED (nothing is selected, and the reason says why);
 *   3. foreign-session and foreign-task records stay EXCLUDED;
 *   4. the attribution never promotes a task-scoped record to an
 *      epoch-exact one;
 *   5. the LIVE acquisition and export behavior is unchanged.
 *
 * Every assertion drives a REAL production seam:
 *
 *   `recordCompletionIncident`          (the real producer API)
 *     -> `collectRetainedIdentityCandidates`
 *     -> `resolveManualIncidentIdentity`
 *     -> `captureManualIncident`        (capture + seal)
 *     -> `buildAutomaticIncidentExportBundle` (the canonical export)
 *
 * The TWL live-acquisition seam is observed through the REAL module: the
 * spy wraps the actual implementation, so a witness cannot pass by
 * replacing the acquisition itself.
 */

import {
	clearCompletionIncidentRecorder,
	recordCompletionIncident,
	resetCompletionIncidentRecorderForTests,
	setCompletionIncidentFlightRecorderEnabled,
} from "@shared/completion-incident-flight-recorder"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { AutomaticIncident } from "@/sdk/automatic-incident-capture"
import { buildAutomaticIncidentExportBundle } from "@/sdk/automatic-incident-export"
import { captureManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"
import {
	_resetModelBehaviorTrace,
	recordModelBehaviorTrace,
	setModelBehaviorTraceEnabled,
} from "@/sdk/model-behavior-trace-runtime"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

/** The LIVE acquisition seam the historical attribution must never reach. */
const twlCaptureInputs: Array<{ taskId: string | undefined; sessionId: string | undefined }> = []

vi.mock("@/sdk/incident-twl-allocation", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/sdk/incident-twl-allocation")>()
	return {
		...actual,
		captureIncidentTwlAllocation: (input: { taskId: string | undefined; sessionId: string | undefined }) => {
			twlCaptureInputs.push({ taskId: input.taskId, sessionId: input.sessionId })
			return actual.captureIncidentTwlAllocation(input)
		},
	}
})

const TASK = "1796495227222_og6xw"
const SESSION = "session-mc01a-conservation"
const SESSION_UNRELATED = "session-mc01a-conservation-unrelated"
const FOREIGN_TASK = "1796495227222_foreign"
const EPOCH = 11
const SENTINEL = "(none)"

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-mc01a-conservation",
	extensionVersion: "0.0.0-mc01a",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
}

/** The retained flight-recorder archive of ONE concrete execution. */
const seedConcreteExecution = (): void => {
	recordCompletionIncident({
		stage: "completion_attempt",
		outcome: "completion_attempted",
		sessionId: SESSION,
		taskId: TASK,
		epoch: EPOCH,
		barrierId: "barrier-mc01a-conservation",
	})
}

/** The marker-absent reevaluations the producer stamps with the sentinel. */
const seedSentinelRecords = (count = 3): void => {
	for (let i = 0; i < count; i++) {
		recordCompletionIncident({
			stage: "barrier_reevaluation",
			outcome: "marker_missing",
			sessionId: SENTINEL,
			taskId: TASK,
			epoch: EPOCH,
		})
	}
}

/** A PRODUCTION-SHAPED model-behavior record: the SDK stamps no task id. */
const seedModelRecord = (sessionId: string, modelRequestId: string, taskId?: string): void => {
	recordModelBehaviorTrace("model_request_start", {
		sessionId,
		...(taskId !== undefined ? { taskId } : {}),
		runId: `run_${modelRequestId}`,
		iteration: 1,
		modelRequestId,
		providerId: "minimax",
		modelId: "MiniMax-M4",
		payload: { messageCount: 3 },
	})
}

const mbtEntry = (incident: AutomaticIncident | undefined) =>
	incident?.sealedEvidence?.sources.inventory?.entries.find((e) => e.sourceId === "model_behavior_trace")

const cifrEntry = (incident: AutomaticIncident | undefined) =>
	incident?.sealedEvidence?.sources.inventory?.entries.find((e) => e.sourceId === "completion_incident_flight_recorder")

beforeEach(() => {
	resetCompletionIncidentRecorderForTests()
	setCompletionIncidentFlightRecorderEnabled(true)
	_resetModelBehaviorTrace()
	setModelBehaviorTraceEnabled(true)
	clearManualIncidents()
	twlCaptureInputs.length = 0
})

afterEach(() => {
	clearCompletionIncidentRecorder()
	resetCompletionIncidentRecorderForTests()
	_resetModelBehaviorTrace()
	setModelBehaviorTraceEnabled(false)
	clearManualIncidents()
	twlCaptureInputs.length = 0
})

describe("MC-01A W3.1 — historical attribution selects retained evidence WITHOUT acquiring live state", () => {
	it("the historical identity reaches the retained selection and NEVER the live acquisition seam", async () => {
		seedConcreteExecution()
		seedSentinelRecords()
		seedModelRecord(SESSION, "model_request_mc01a_conservation_expected")

		const result = await captureManualIncident({ operatorObservedTaskId: TASK })

		// The identity is HISTORICAL, and the captured session stays
		// WITHHELD: no live execution state is claimed.
		expect(result.subject.identityResolution.kind).toBe("historical")
		expect(result.subject.identityResolution.sessionId).toBe(SESSION)
		expect(result.subject.capturedSessionId).toBeUndefined()
		expect(result.subject.sessionProvenance).toBe("HISTORICAL_WITHHELD")
		expect(result.incident?.identity.sessionId).toBe("UNOBSERVED")

		// The LIVE acquisition seam was handed the subject task and NO
		// session: the historical identity acquired nothing.
		expect(twlCaptureInputs).toHaveLength(1)
		expect(twlCaptureInputs[0]?.taskId).toBe(TASK)
		expect(twlCaptureInputs[0]?.sessionId).toBeUndefined()

		// ...and yet the ALREADY-RETAINED evidence of that execution was
		// selected.
		const entry = mbtEntry(result.incident)
		expect(entry?.selectedRecordCount).toBe(1)
		expect(entry?.excludedRecordCount).toBe(0)
		const selected = entry?.records?.[0] as Record<string, unknown> | undefined
		expect(selected?.sessionId).toBe(SESSION)
		expect(selected?.modelRequestId).toBe("model_request_mc01a_conservation_expected")
	})
})

describe("MC-01A W3.2 — genuine ambiguity and sentinel-only identities stay FAIL-CLOSED", () => {
	it("a GENUINE two-session ambiguity selects NO retained evidence", async () => {
		recordCompletionIncident({
			stage: "completion_attempt",
			outcome: "completion_attempted",
			sessionId: SESSION,
			taskId: TASK,
			epoch: EPOCH,
		})
		recordCompletionIncident({
			stage: "completion_attempt",
			outcome: "completion_attempted",
			sessionId: SESSION_UNRELATED,
			taskId: TASK,
			epoch: EPOCH,
		})
		seedSentinelRecords()
		seedModelRecord(SESSION, "model_request_mc01a_ambiguous_a")
		seedModelRecord(SESSION_UNRELATED, "model_request_mc01a_ambiguous_b")

		const result = await captureManualIncident({ operatorObservedTaskId: TASK })

		expect(result.subject.identityResolution.kind).toBe("ambiguous")
		expect(result.subject.attributionSessionId).toBeUndefined()

		const entry = mbtEntry(result.incident)
		expect(entry?.selectedRecordCount).toBe(0)
		expect(entry?.excludedRecordCount).toBe(2)
		// The reason names the IDENTITY LIMITATION, not an absence of
		// evidence: an ambiguous subject attributes nothing on a guess.
		expect(entry?.reason).toBe("no_session_identity")
	})

	it("a SENTINEL-ONLY archive selects NO retained evidence", async () => {
		seedSentinelRecords(4)
		seedModelRecord(SESSION, "model_request_mc01a_sentinel_only")

		const result = await captureManualIncident({ operatorObservedTaskId: TASK })

		expect(result.subject.identityResolution.kind).toBe("unavailable")
		expect(result.subject.identityResolution.sessionId).toBeUndefined()
		expect(result.subject.attributionSessionId).toBeUndefined()
		expect(result.subject.capturedSessionId).toBeUndefined()

		const entry = mbtEntry(result.incident)
		expect(entry?.selectedRecordCount).toBe(0)
		expect(entry?.excludedRecordCount).toBe(1)
		expect(entry?.reason).toBe("no_session_identity")
	})
})

describe("MC-01A W3.3 — foreign-session and foreign-task evidence stays EXCLUDED", () => {
	it("only the subject execution's own retained record is selected", async () => {
		seedConcreteExecution()
		seedModelRecord(SESSION, "model_request_mc01a_own")
		// A FOREIGN session's record: a different execution.
		seedModelRecord(SESSION_UNRELATED, "model_request_mc01a_foreign_session")
		// A record that names the SAME session but a FOREIGN task.
		seedModelRecord(SESSION, "model_request_mc01a_foreign_task", FOREIGN_TASK)

		const result = await captureManualIncident({ operatorObservedTaskId: TASK })
		expect(result.subject.identityResolution.kind).toBe("historical")

		const entry = mbtEntry(result.incident)
		expect(entry?.selectedRecordCount).toBe(1)
		expect(entry?.excludedRecordCount).toBe(2)
		const selected = entry?.records?.[0] as Record<string, unknown> | undefined
		expect(selected?.modelRequestId).toBe("model_request_mc01a_own")
		expect(JSON.stringify(entry?.records)).not.toContain("model_request_mc01a_foreign_session")
		expect(JSON.stringify(entry?.records)).not.toContain("model_request_mc01a_foreign_task")
	})
})

describe("MC-01A W3.4 — historical attribution does NOT upgrade the evidence scope", () => {
	it("a session-scoped record stays TASK_SCOPED even though the historical epoch is known", async () => {
		seedConcreteExecution()
		seedModelRecord(SESSION, "model_request_mc01a_scope")

		const result = await captureManualIncident({ operatorObservedTaskId: TASK })
		// The historical resolution DOES know an epoch...
		expect(result.subject.identityResolution.epoch).toBe(EPOCH)

		const entry = mbtEntry(result.incident)
		expect(entry?.selectedRecordCount).toBe(1)
		// ...but the selected evidence is never promoted to epoch-exact.
		expect(entry?.identityScope).toBe("TASK_SCOPED")
		expect(entry?.identityScope).not.toBe("EXACT_SUBJECT")

		// The incident-exact sources are NOT given the historical epoch
		// either: the capture still reports the truthful task scope.
		expect(cifrEntry(result.incident)?.identityScope).toBe("TASK_SCOPED")
	})
})

describe("MC-01A W3.5 — live acquisition and export behavior is UNCHANGED", () => {
	it("a validated LIVE identity still acquires the live session and exports the selected member", async () => {
		seedConcreteExecution()
		seedModelRecord(SESSION, "model_request_mc01a_live_expected")
		seedModelRecord(SESSION_UNRELATED, "model_request_mc01a_live_foreign")

		const result = await captureManualIncident({
			operatorObservedTaskId: TASK,
			liveIdentity: { taskId: TASK, sessionId: SESSION, epoch: EPOCH },
		})

		// The LIVE path is untouched: the captured session IS the live
		// session, no attribution binding is invented, and the live
		// acquisition seam receives it.
		expect(result.subject.identityResolution.kind).toBe("live")
		expect(result.subject.capturedSessionId).toBe(SESSION)
		expect(result.subject.sessionProvenance).toBe("CURRENT_EXECUTION")
		expect(result.subject.attributionSessionId).toBeUndefined()
		expect(result.incident?.identity.sessionId).toBe(SESSION)
		expect(twlCaptureInputs).toHaveLength(1)
		expect(twlCaptureInputs[0]?.sessionId).toBe(SESSION)

		const incident = result.incident
		expect(incident).toBeDefined()
		if (!incident) return

		const entry = mbtEntry(incident)
		expect(entry?.selectedRecordCount).toBe(1)
		expect(entry?.excludedRecordCount).toBe(1)

		const bundle = buildAutomaticIncidentExportBundle({
			incident,
			buildIdentity: BUILD_IDENTITY,
			evidenceInventory: incident.sealedEvidence?.sources.inventory,
		})
		const member = bundle.files.find((f) => f.path === "evidence-model-behavior-trace.jsonl")
		expect(member).toBeDefined()
		const lines = (member?.contents ?? "").trim().split("\n").filter(Boolean)
		expect(lines).toHaveLength(1)
		const exported = JSON.parse(lines[0]) as Record<string, unknown>
		expect(exported.sessionId).toBe(SESSION)
		expect(exported.modelRequestId).toBe("model_request_mc01a_live_expected")
	})

	it("a LIVE identity of a FOREIGN task is withheld, so no live state is attributed", async () => {
		seedConcreteExecution()
		seedModelRecord(SESSION, "model_request_mc01a_foreign_live")

		const result = await captureManualIncident({
			operatorObservedTaskId: TASK,
			liveIdentity: { taskId: FOREIGN_TASK, sessionId: SESSION_UNRELATED, epoch: EPOCH },
		})

		// The live authority of ANOTHER task is never attributed to the
		// subject: its session reaches neither the capture nor the live
		// acquisition seam.
		expect(result.subject.identityResolution.kind).toBe("historical")
		expect(result.subject.capturedSessionId).toBeUndefined()
		expect(result.subject.sessionProvenance).toBe("HISTORICAL_WITHHELD")
		expect(twlCaptureInputs[0]?.sessionId).toBeUndefined()

		// The subject's OWN retained record is still attributable.
		const entry = mbtEntry(result.incident)
		expect(entry?.selectedRecordCount).toBe(1)
		const selected = entry?.records?.[0] as Record<string, unknown> | undefined
		expect(selected?.sessionId).toBe(SESSION)
	})
})
