/**
 * ACT-CLINEMM-TEL-04-INCIDENT-CAPTURE-INTEGRITY-01 (W1).
 *
 * The IDENTITY AUTHORITY MATRIX witnesses for the manual incident
 * capture.
 *
 * They drive the REAL production seams:
 *
 *   - `captureManualIncident` (the capture + subject resolution), and
 *   - `resolveManualIncidentIdentity` (the single identity authority),
 *
 * with SYNTHETIC records injected into the production collector rings.
 * Every observation is `SYNTHETIC_REAL`.
 *
 * This is NOT a live dogfood UI qualification.
 */

import {
	clearCompletionIncidentRecorder,
	recordCompletionIncident,
	resetCompletionIncidentRecorderForTests,
	setCompletionIncidentFlightRecorderEnabled,
} from "@shared/completion-incident-flight-recorder"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { captureManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"
import { collectRetainedIdentityCandidates, resolveManualIncidentIdentity } from "@/sdk/manual-incident-identity"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const TASK_A = "task-tel04-w1-a"
const TASK_B = "task-tel04-w1-b"
const SESSION_A = "session-tel04-w1-a"
const EPOCH_A = 2

/**
 * Seed the completion-incident flight recorder with ONE causal record.
 *
 * The record names its OWN execution: it is an identity assertion, not
 * a chronological marker.
 */
const seedCausalRecord = (taskId: string, sessionId: string, epoch: number) =>
	recordCompletionIncident({
		stage: "completion_attempt",
		outcome: "completion_attempted",
		sessionId,
		taskId,
		epoch,
		barrierId: `barrier-${taskId}-${epoch}`,
	})

beforeEach(() => {
	// The reset restores a PRISTINE recorder, so the recorder is armed
	// AFTER the reset: a disarmed recorder records nothing at all.
	resetCompletionIncidentRecorderForTests()
	setCompletionIncidentFlightRecorderEnabled(true)
	clearManualIncidents()
})

afterEach(() => {
	clearCompletionIncidentRecorder()
	resetCompletionIncidentRecorderForTests()
	clearManualIncidents()
})

describe("TEL-04 W1 — the identity authority matrix", () => {
	it("A is currently active — the LIVE authority names the current execution", async () => {
		const result = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			liveIdentity: { taskId: TASK_A, sessionId: SESSION_A, epoch: EPOCH_A },
		})
		const resolution = result.subject.identityResolution
		expect(resolution.kind).toBe("live")
		expect(resolution.scope).toBe("CURRENT_EXECUTION")
		expect(resolution.sessionId).toBe(SESSION_A)
		expect(resolution.epoch).toBe(EPOCH_A)
	})

	it("A is cleared — the RETAINED evidence names exactly one historical execution", async () => {
		seedCausalRecord(TASK_A, SESSION_A, EPOCH_A)
		const result = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const resolution = result.subject.identityResolution
		expect(resolution.kind).toBe("historical")
		expect(resolution.scope).toBe("HISTORICAL_EXECUTION")
		expect(resolution.sessionId).toBe(SESSION_A)
		expect(resolution.epoch).toBe(EPOCH_A)
		// The historical binding is NEVER the live coordinator.
		expect(resolution.extensionHostInstanceId).toBeUndefined()
	})

	it("A has MULTIPLE historical epochs — no arbitrary selection is made", async () => {
		seedCausalRecord(TASK_A, SESSION_A, EPOCH_A)
		seedCausalRecord(TASK_A, SESSION_A, EPOCH_A + 1)
		const result = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const resolution = result.subject.identityResolution
		expect(resolution.kind).toBe("ambiguous")
		expect(resolution.scope).toBe("TASK_SCOPED")
		expect(resolution.epoch).toBeUndefined()
		expect(resolution.sessionId).toBeUndefined()
		expect(resolution.reason).toContain("distinct executions")
	})

	it("A is selected while B executes — B's identity is NEVER attributed to A", async () => {
		seedCausalRecord(TASK_B, "session-tel04-w1-b", 9)
		const result = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			liveIdentity: { taskId: TASK_B, sessionId: "session-tel04-w1-b", epoch: 9 },
		})
		const resolution = result.subject.identityResolution
		expect(resolution.kind).toBe("unavailable")
		expect(resolution.scope).toBe("TASK_SCOPED")
		expect(resolution.sessionId).toBeUndefined()
		expect(resolution.epoch).toBeUndefined()
	})

	it("historical identity genuinely missing — the unavailability is CLASSIFIED", async () => {
		const result = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const resolution = result.subject.identityResolution
		expect(resolution.kind).toBe("unavailable")
		expect(resolution.scope).toBe("TASK_SCOPED")
		expect(resolution.reason).toContain("no authoritative evidence")
	})

	it("the retained candidates of a FOREIGN task never enter the subject's candidates", () => {
		seedCausalRecord(TASK_B, "session-tel04-w1-b", 9)
		expect(collectRetainedIdentityCandidates(TASK_A)).toEqual([])
		expect(collectRetainedIdentityCandidates(TASK_B).length).toBeGreaterThan(0)
	})

	it("the barrier id is NEVER bound from historical evidence", () => {
		seedCausalRecord(TASK_A, SESSION_A, EPOCH_A)
		const resolution = resolveManualIncidentIdentity({
			observedTaskId: TASK_A,
			historicalCandidates: collectRetainedIdentityCandidates(TASK_A),
		})
		expect(resolution.kind).toBe("historical")
		expect(resolution.barrierId).toBeUndefined()
	})

	it("no subject at all — the identity is UNBOUND and says so", () => {
		const resolution = resolveManualIncidentIdentity({})
		expect(resolution.kind).toBe("unavailable")
		expect(resolution.scope).toBe("UNBOUND")
		expect(resolution.taskId).toBeUndefined()
	})
})

/**
 * ACT-CLINEMM-TEL-04 (W1) — WHERE the resolved identity may be used.
 *
 * The resolution is worthless if it is never exposed, but it is
 * ILLEGAL to write a HISTORICAL binding into `incident.identity`:
 * that structure carries no scope qualifier, so an epoch taken from a
 * historical reconstruction would be read downstream (export manifest,
 * evidence joins) as the incident's OWN execution and would promote
 * weaker evidence to incident-exact (I02, I04).
 *
 * So the invariant is:
 *
 *   LIVE      -> the incident identity carries the live execution.
 *   HISTORICAL-> the binding lives ONLY on `identityResolution`, where
 *                it is explicitly labelled `HISTORICAL_EXECUTION`.
 *   AMBIGUOUS -> no selection anywhere.
 *   MISSING   -> unavailable, classified.
 *
 * These witnesses assert BOTH halves.
 */
describe("TEL-04 W1 — the historical binding never becomes the incident's own execution", () => {
	it("a cleared task with ONE retained execution resolves it, and does NOT claim it as the incident's epoch", async () => {
		seedCausalRecord(TASK_A, SESSION_A, EPOCH_A)
		const result = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		expect(result.incident).toBeDefined()

		// The historical execution IS recovered and named...
		const resolution = result.subject.identityResolution
		expect(resolution.kind).toBe("historical")
		expect(resolution.scope).toBe("HISTORICAL_EXECUTION")
		expect(resolution.epoch).toBe(EPOCH_A)
		expect(resolution.sessionId).toBe(SESSION_A)

		// ...but it is NOT promoted into the incident's own identity.
		const identity = result.incident!.identity
		expect(identity.epoch).toBe("UNOBSERVED")
		expect(identity.coordinatorInstanceId).toBe("UNOBSERVED")
		expect(identity.barrierId).toBe("UNOBSERVED")
		// The task identity is still established: the subject is not lost.
		expect(identity.taskId).toBe(TASK_A)
	})

	it("ambiguous epochs leave the incident identity epoch UNOBSERVED", async () => {
		seedCausalRecord(TASK_A, SESSION_A, EPOCH_A)
		seedCausalRecord(TASK_A, SESSION_A, EPOCH_A + 1)
		const result = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		expect(result.subject.identityResolution.kind).toBe("ambiguous")
		const identity = result.incident!.identity
		expect(identity.epoch).toBe("UNOBSERVED")
		expect(identity.taskId).toBe(TASK_A)
	})

	it("genuinely missing historical identity leaves the epoch UNOBSERVED", async () => {
		const result = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		expect(result.subject.identityResolution.kind).toBe("unavailable")
		const identity = result.incident!.identity
		expect(identity.epoch).toBe("UNOBSERVED")
		expect(identity.coordinatorInstanceId).toBe("UNOBSERVED")
		expect(identity.taskId).toBe(TASK_A)
	})

	it("the LIVE authority binds the current execution including its barrier", async () => {
		const result = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			liveIdentity: {
				taskId: TASK_A,
				sessionId: SESSION_A,
				epoch: EPOCH_A,
				coordinatorInstanceId: "coord-tel04-a",
				barrierId: "barrier-tel04-a",
			},
		})
		const identity = result.incident!.identity
		expect(identity.epoch).toBe(EPOCH_A)
		expect(identity.coordinatorInstanceId).toBe("coord-tel04-a")
		expect(identity.barrierId).toBe("barrier-tel04-a")
	})

	it("a live authority of ANOTHER task never reaches the subject's incident identity", async () => {
		const result = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			liveIdentity: { taskId: TASK_B, sessionId: "session-tel04-w1-b", epoch: 9 },
		})
		const identity = result.incident!.identity
		expect(identity.epoch).toBe("UNOBSERVED")
		expect(identity.sessionId).toBe("UNOBSERVED")
		// The subject task is still the reported one.
		expect(identity.taskId).toBe(TASK_A)
	})

	it("a HISTORICAL session is never used to SEAL the evidence", async () => {
		// The session selects which evidence is sealed. Sealing a
		// reconstructed session's records would present them as this
		// incident's own evidence, so the seal uses only the
		// observed/host-resolved session.
		seedCausalRecord(TASK_A, SESSION_A, EPOCH_A)
		const result = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		expect(result.subject.capturedSessionId).toBeUndefined()
	})
})
