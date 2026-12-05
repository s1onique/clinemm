/**
 * MC-01A — BOUNDED HISTORICAL IDENTITY SELECTION CHECK (W1/W2).
 *
 * THE OBSERVED SHAPE
 * ------------------
 * The historical archive for one task holds 124 completion-flight-recorder
 * records at epoch 11:
 *
 *   - 77 name the CONCRETE session that owned the execution, and
 *   - 47 name the session string "(none)" and carry
 *     `outcome: "marker_missing"`.
 *
 * The 47 incomplete-identity records are produced by
 * `SdkSessionEventCoordinator.reevaluateDeferredCompletionBarrier()` when
 * the deferred marker is ABSENT: it records the ABSENCE as the fact and
 * stamps `sessionId: "(none)"` — a MISSING-IDENTITY SENTINEL, not an
 * authoritative session identity.
 *
 * THE DEFECT
 * ----------
 * `collectRetainedIdentityCandidates()` accepts any non-empty string
 * `sessionId`, so the sentinel becomes an AUTHORITATIVE candidate.
 * `distinctExecutions()` keys on `sessionId|epoch`, so `(none)|11` is a
 * SECOND concrete execution of the same task, and the resolver classifies
 * the subject as AMBIGUOUS — suppressing model-record selection with
 * `no_session_identity`.
 *
 * THE WITNESS
 * -----------
 * Every assertion drives a REAL production seam:
 *
 *   `recordCompletionIncident`       (the real producer API)
 *     -> `collectRetainedIdentityCandidates` (the real candidate collector)
 *     -> `resolveManualIncidentIdentity`     (the single identity authority)
 *     -> `captureManualIncident`             (the integrated capture seam)
 *     -> `buildAutomaticIncidentExportBundle`(the canonical export seam)
 *
 * NEGATIVE WITNESSES preserve GENUINE multi-session and multi-epoch
 * ambiguity: two real sessions, and two real epochs, must stay ambiguous.
 */

import {
	clearCompletionIncidentRecorder,
	getCompletionIncidentCapsuleForTask,
	recordCompletionIncident,
	resetCompletionIncidentRecorderForTests,
	setCompletionIncidentFlightRecorderEnabled,
} from "@shared/completion-incident-flight-recorder"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { buildAutomaticIncidentExportBundle } from "@/sdk/automatic-incident-export"
import { captureManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"
import { collectRetainedIdentityCandidates, resolveManualIncidentIdentity } from "@/sdk/manual-incident-identity"
import {
	_resetModelBehaviorTrace,
	recordModelBehaviorTrace,
	setModelBehaviorTraceEnabled,
} from "@/sdk/model-behavior-trace-runtime"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const TASK = "1796495227222_og6xw"
const SESSION = "session-mc01a-concrete"
const SESSION_UNRELATED = "session-mc01a-unrelated"
const EPOCH = 11
const SENTINEL = "(none)"

const CONCRETE_RECORDS = 77
const INCOMPLETE_RECORDS = 47

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-mc01a",
	extensionVersion: "0.0.0-mc01a",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
}

/** Seed the 124-record archive EXACTLY as the producers shaped it. */
const seedHistoricalArchive = (): void => {
	for (let i = 0; i < CONCRETE_RECORDS; i++) {
		recordCompletionIncident({
			stage: "completion_attempt",
			outcome: "completion_attempted",
			sessionId: SESSION,
			taskId: TASK,
			epoch: EPOCH,
			barrierId: `barrier-mc01a-${i % 3}`,
		})
	}
	// The marker-absent reevaluations: the producer stamps the sentinel.
	for (let i = 0; i < INCOMPLETE_RECORDS; i++) {
		recordCompletionIncident({
			stage: "barrier_reevaluation",
			outcome: "marker_missing",
			sessionId: SENTINEL,
			taskId: TASK,
			epoch: EPOCH,
		})
	}
}

const resolveForTask = () =>
	resolveManualIncidentIdentity({
		observedTaskId: TASK,
		historicalCandidates: collectRetainedIdentityCandidates(TASK),
	})

beforeEach(() => {
	resetCompletionIncidentRecorderForTests()
	setCompletionIncidentFlightRecorderEnabled(true)
	_resetModelBehaviorTrace()
	setModelBehaviorTraceEnabled(true)
	clearManualIncidents()
})

describe("MC-01A W1 — the sentinel is a MISSING identity, not an execution", () => {
	it("RED — 47 sentinel records must not manufacture a second concrete execution", () => {
		seedHistoricalArchive()

		const capsule = getCompletionIncidentCapsuleForTask(TASK)
		// The incomplete-identity records are CONSERVED as contextual evidence.
		expect(capsule?.records).toHaveLength(CONCRETE_RECORDS + INCOMPLETE_RECORDS)

		// ...but they never become AUTHORITATIVE execution candidates.
		const candidates = collectRetainedIdentityCandidates(TASK)
		expect(candidates).toHaveLength(CONCRETE_RECORDS)
		expect(candidates.every((c) => c.sessionId === SESSION)).toBe(true)

		const resolution = resolveForTask()
		// The retained authoritative evidence names EXACTLY ONE execution.
		expect(resolution.kind).toBe("historical")
		expect(resolution.scope).toBe("HISTORICAL_EXECUTION")
		expect(resolution.sessionId).toBe(SESSION)
		expect(resolution.epoch).toBe(EPOCH)
		expect(resolution.candidateEpochs).toEqual([EPOCH])
	})

	it("the sentinel is never bound as a session identity", () => {
		seedHistoricalArchive()
		const resolution = resolveForTask()
		expect(resolution.sessionId).not.toBe(SENTINEL)
	})
})

afterEach(() => {
	clearCompletionIncidentRecorder()
	resetCompletionIncidentRecorderForTests()
	_resetModelBehaviorTrace()
	setModelBehaviorTraceEnabled(false)
	clearManualIncidents()
})

describe("MC-01A W1 — the canonical export seam", () => {
	it("RED — the export no longer reports a manufactured ambiguity", async () => {
		seedHistoricalArchive()
		recordModelBehaviorTrace("model_request_start", {
			sessionId: SESSION,
			runId: "run_mc01a",
			iteration: 1,
			modelRequestId: "model_request_mc01a",
			providerId: "minimax",
			modelId: "minimax-M4",
			payload: { messageCount: 3 },
		})

		const result = await captureManualIncident({ operatorObservedTaskId: TASK })
		expect(result.subject.identityResolution.kind).toBe("historical")
		expect(result.subject.identityResolution.sessionId).toBe(SESSION)

		const incident = result.incident
		expect(incident).toBeDefined()
		if (!incident) return

		const inventory = incident.sealedEvidence?.sources.inventory
		const cifr = inventory?.entries.find((e) => e.sourceId === "completion_incident_flight_recorder")
		// The incomplete-identity records are PRESERVED as contextual evidence.
		expect(cifr?.recordCount).toBe(CONCRETE_RECORDS + INCOMPLETE_RECORDS)

		const bundle = buildAutomaticIncidentExportBundle({
			incident,
			buildIdentity: BUILD_IDENTITY,
			evidenceInventory: inventory,
		})
		const index = JSON.parse(bundle.files.find((f) => f.path === "evidence-index.json")!.contents) as {
			present: boolean
			entries: Array<{ sourceId: string; recordCount: number }>
		}
		expect(index.present).toBe(true)
		expect(index.entries.find((e) => e.sourceId === "completion_incident_flight_recorder")?.recordCount).toBe(
			CONCRETE_RECORDS + INCOMPLETE_RECORDS,
		)
	})
})

describe("MC-01A W2 — genuine ambiguity is preserved", () => {
	it("NEGATIVE — two genuinely distinct concrete sessions stay AMBIGUOUS", () => {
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
			sessionId: "session-mc01a-other",
			taskId: TASK,
			epoch: EPOCH,
		})
		// A sentinel alongside them must not collapse the genuine ambiguity.
		recordCompletionIncident({
			stage: "barrier_reevaluation",
			outcome: "marker_missing",
			sessionId: SENTINEL,
			taskId: TASK,
			epoch: EPOCH,
		})

		const resolution = resolveForTask()
		expect(resolution.kind).toBe("ambiguous")
		expect(resolution.scope).toBe("TASK_SCOPED")
		expect(resolution.sessionId).toBeUndefined()
		expect(resolution.epoch).toBeUndefined()
	})

	it("NEGATIVE — two genuinely distinct epochs of one session stay AMBIGUOUS", () => {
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
			sessionId: SESSION,
			taskId: TASK,
			epoch: EPOCH + 1,
		})
		recordCompletionIncident({
			stage: "barrier_reevaluation",
			outcome: "marker_missing",
			sessionId: SENTINEL,
			taskId: TASK,
			epoch: EPOCH,
		})

		const resolution = resolveForTask()
		expect(resolution.kind).toBe("ambiguous")
		expect(resolution.sessionId).toBeUndefined()
		expect(resolution.candidateEpochs).toEqual([EPOCH, EPOCH + 1])
	})

	it("NEGATIVE — a sentinel-only archive establishes NO execution identity", () => {
		for (let i = 0; i < INCOMPLETE_RECORDS; i++) {
			recordCompletionIncident({
				stage: "barrier_reevaluation",
				outcome: "marker_missing",
				sessionId: SENTINEL,
				taskId: TASK,
				epoch: EPOCH,
			})
		}

		const resolution = resolveForTask()
		expect(resolution.kind).toBe("unavailable")
		expect(resolution.scope).toBe("TASK_SCOPED")
		expect(resolution.sessionId).toBeUndefined()
		expect(resolution.epoch).toBeUndefined()
	})

	it("NEGATIVE — an empty session id is never an identity", () => {
		const resolution = resolveManualIncidentIdentity({
			observedTaskId: TASK,
			historicalCandidates: [{ sessionId: "", epoch: EPOCH }],
		})
		expect(resolution.kind).toBe("unavailable")
		expect(resolution.sessionId).toBeUndefined()
	})
})

describe("MC-01A FINALIZATION — the exported model-behavior member carries the expected record", () => {
	it("the selected JSONL member contains the privacy-qualified model and request identity", async () => {
		seedHistoricalArchive()
		// The EXPECTED record for the subject's own session.
		recordModelBehaviorTrace("model_request_start", {
			sessionId: SESSION,
			runId: "run_mc01a-final",
			iteration: 7,
			modelRequestId: "model_request_mc01a_expected",
			providerId: "minimax",
			modelId: "MiniMax-M4",
			payload: { messageCount: 3, toolCount: 5 },
		})
		// An UNRELATED session's record: it must never be presented as the
		// subject's evidence.
		recordModelBehaviorTrace("model_request_start", {
			sessionId: SESSION_UNRELATED,
			runId: "run_mc01a-foreign",
			iteration: 1,
			modelRequestId: "model_request_mc01a_foreign",
			providerId: "minimax",
			modelId: "MiniMax-M4",
			payload: { messageCount: 9 },
		})

		// NO live execution authority is supplied: the subject's identity is
		// recovered from the RETAINED HISTORICAL evidence alone, so this
		// witness exercises the REPAIRED HISTORICAL identity path end to end.
		const result = await captureManualIncident({ operatorObservedTaskId: TASK })
		expect(result.subject.identityResolution.kind).toBe("historical")
		expect(result.subject.identityResolution.scope).toBe("HISTORICAL_EXECUTION")
		expect(result.subject.identityResolution.sessionId).toBe(SESSION)
		expect(result.subject.identityResolution.epoch).toBe(EPOCH)

		const incident = result.incident
		expect(incident).toBeDefined()
		if (!incident) return

		const inventory = incident.sealedEvidence?.sources.inventory
		const entry = inventory?.entries.find((e) => e.sourceId === "model_behavior_trace")
		// The subject's record is selected; the unrelated session's is EXCLUDED.
		expect(entry?.selectedRecordCount).toBe(1)
		expect(entry?.excludedRecordCount).toBe(1)

		const bundle = buildAutomaticIncidentExportBundle({
			incident,
			buildIdentity: BUILD_IDENTITY,
			evidenceInventory: inventory,
		})
		const member = bundle.files.find((f) => f.path === "evidence-model-behavior-trace.jsonl")
		expect(member).toBeDefined()

		const lines = (member?.contents ?? "").trim().split("\n").filter(Boolean)
		expect(lines).toHaveLength(1)
		const exported = JSON.parse(lines[0]) as Record<string, unknown>
		// The record actually present in the member carries its own
		// producer-stamped, privacy-qualified model and request identity.
		expect(exported.sessionId).toBe(SESSION)
		expect(exported.modelRequestId).toBe("model_request_mc01a_expected")
		expect(exported.providerId).toBe("minimax")
		expect(exported.modelId).toBe("MiniMax-M4")
		expect(exported.iteration).toBe(7)
		// The unrelated session's record never reaches the member.
		expect(JSON.stringify(exported)).not.toContain(SESSION_UNRELATED)
		expect(JSON.stringify(exported)).not.toContain("model_request_mc01a_foreign")
	})
})

describe("MC-01A FINALIZATION — the public resolver, exercised directly", () => {
	it("a concrete candidate alongside a sentinel candidate binds the CONCRETE execution", () => {
		const resolution = resolveManualIncidentIdentity({
			observedTaskId: TASK,
			historicalCandidates: [
				{ sessionId: SESSION, epoch: EPOCH },
				{ sessionId: SENTINEL, epoch: EPOCH },
			],
		})
		expect(resolution.kind).toBe("historical")
		expect(resolution.scope).toBe("HISTORICAL_EXECUTION")
		expect(resolution.sessionId).toBe(SESSION)
		expect(resolution.epoch).toBe(EPOCH)
		expect(resolution.candidateEpochs).toEqual([EPOCH])
	})

	it("a sentinel-only candidate set establishes NO execution identity", () => {
		const resolution = resolveManualIncidentIdentity({
			observedTaskId: TASK,
			historicalCandidates: [
				{ sessionId: SENTINEL, epoch: EPOCH },
				{ sessionId: SENTINEL, epoch: EPOCH + 1 },
			],
		})
		expect(resolution.kind).toBe("unavailable")
		expect(resolution.scope).toBe("TASK_SCOPED")
		expect(resolution.sessionId).toBeUndefined()
		expect(resolution.epoch).toBeUndefined()
	})

	it("a sentinel candidate cannot suppress a genuine two-session ambiguity", () => {
		const resolution = resolveManualIncidentIdentity({
			observedTaskId: TASK,
			historicalCandidates: [
				{ sessionId: SESSION, epoch: EPOCH },
				{ sessionId: SESSION_UNRELATED, epoch: EPOCH },
				{ sessionId: SENTINEL, epoch: EPOCH },
			],
		})
		expect(resolution.kind).toBe("ambiguous")
		expect(resolution.sessionId).toBeUndefined()
	})
})
