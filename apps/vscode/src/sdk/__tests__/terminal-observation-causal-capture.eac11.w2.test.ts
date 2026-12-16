/**
 * ACT-CLINEMM-EAC-11 — W2 — MINIMAL DIAGNOSTIC WIRING WITNESSES.
 *
 * These witnesses establish the W2 conservation contract against the REAL
 * `BackgroundNotifyCoordinator` and the REAL deferred-observation lifecycle:
 *
 *   Q01  profile disabled            -> NO ACT-owned records, behavior conserved
 *   Q02  normal drainage             -> correct publication/settlement classes
 *   Q05  fresh canonical observation -> invocationId correlated to jobId
 *   Q06  mismatched commitment       -> rejection recorded, no false settlement
 *   Q08  held then reevaluated       -> membership correlated at both boundaries
 *   Q10  privacy negative controls   -> no raw reason, bounded allowlist only
 *
 * HONEST SCOPE LIMITATION (stated, not hidden): the PUBLICATION record is
 * produced by the production subscriber installed in `SdkController`. These
 * witnesses exercise the two pure classifiers that subscriber uses
 * (`classifyTerminalObservationDecision`, `classifyTerminalObservationOwnerRelation`)
 * plus the ring seam, but they do NOT construct an `SdkController`. End-to-end
 * publication-through-export coverage is the W3 Q09 export gate's obligation.
 *
 * No model is invoked and no paid inference occurs.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
	type BackgroundJobLivenessAuthorityRecord,
	classifyTerminalObservationDecision,
	classifyTerminalObservationOwnerRelation,
	clearBackgroundJobLivenessAuthorityCaptureRecords,
	getBackgroundJobLivenessAuthorityCaptureRecords,
	setBackgroundJobLivenessAuthorityCaptureEnabled,
} from "../background-job-liveness-authority"
import { BackgroundNotifyCoordinator, type DeferredCanonicalObservation } from "../background-notify-coordinator"

const SESSION_ID = "sess-eac11-w2"
const TASK_ID = "task-eac11-w2"
const owner = () => ({ sessionId: SESSION_ID, taskId: TASK_ID })

const ACT_EVENTS = new Set([
	"terminal_observation_publication",
	"terminal_observation_deferred",
	"terminal_observation_commitment",
])

/** Every ACT-owned record currently in the incumbent ring. */
function actRecords(): BackgroundJobLivenessAuthorityRecord[] {
	return getBackgroundJobLivenessAuthorityCaptureRecords().filter((record) =>
		ACT_EVENTS.has((record as { event: string }).event),
	)
}

function makeCoordinator(): BackgroundNotifyCoordinator {
	let now = 0
	return new BackgroundNotifyCoordinator({
		resolveActiveOwner: owner,
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
		now: () => ++now,
	})
}

/** Register the notify marker that IS the outstanding obligation. */
function holdObligation(coordinator: BackgroundNotifyCoordinator, jobId: string): void {
	const registration = coordinator.registerMarker({ jobId, sessionId: SESSION_ID, taskId: TASK_ID })
	expect(registration.kind).toBe("registered")
}

function observation(jobId: string): DeferredCanonicalObservation {
	return {
		jobId,
		sessionId: SESSION_ID,
		taskId: TASK_ID,
		resolution: "canonical_status_observed",
		toolName: "command_status",
		committedJobState: "exited",
		resolveNotifyObligation: true,
		drainNonNotifyObservation: false,
	} as DeferredCanonicalObservation
}

function handoff(toolCallId: string, jobId: string, overrides: Partial<{ toolName: string; isError: boolean }> = {}) {
	return {
		toolCallId,
		toolName: overrides.toolName ?? "command_status",
		isError: overrides.isError ?? false,
		output: [{ ok: true, jobId, state: "exited", stdout: "" }],
	} as never
}

beforeEach(() => {
	clearBackgroundJobLivenessAuthorityCaptureRecords()
	setBackgroundJobLivenessAuthorityCaptureEnabled(false)
})

afterEach(() => {
	setBackgroundJobLivenessAuthorityCaptureEnabled(false)
	clearBackgroundJobLivenessAuthorityCaptureRecords()
})

describe("Q01 — diagnostic profile disabled", () => {
	it("emits no ACT-owned records and conserves settlement behavior", () => {
		const coordinator = makeCoordinator()
		holdObligation(coordinator, "job-q01")
		coordinator.recordDeferredCanonicalObservation("call-q01", observation("job-q01"))

		// The production outcome is UNCHANGED while the profile is off.
		expect(coordinator.commitDeferredCanonicalObservations(handoff("call-q01", "job-q01"))).toBe(1)
		expect(actRecords()).toHaveLength(0)
	})
})

describe("Q02/Q05/Q08 — registration and settlement correlation", () => {
	it("binds invocationId to the exact jobId and records the settlement outcome", () => {
		setBackgroundJobLivenessAuthorityCaptureEnabled(true)
		const coordinator = makeCoordinator()
		holdObligation(coordinator, "job-q05")
		coordinator.recordDeferredCanonicalObservation("call-q05", observation("job-q05"))

		expect(coordinator.commitDeferredCanonicalObservations(handoff("call-q05", "job-q05"))).toBe(1)

		const registration = actRecords().find(
			(r) =>
				(r as { event: string }).event === "terminal_observation_deferred" &&
				(r as { phase: string }).phase === "registered",
		) as { invocationId: string; jobId: string; ownerSessionId: string | null } | undefined
		expect(registration?.invocationId).toBe("call-q05")
		expect(registration?.jobId).toBe("job-q05")
		expect(registration?.ownerSessionId).toBe(SESSION_ID)

		const commitment = actRecords().find((r) => (r as { event: string }).event === "terminal_observation_commitment") as
			| {
					phase: string
					jobId: string
					invocationId: string
					settlementOutcome: string | null
					heldAtCommitmentBoundary: boolean | null
			  }
			| undefined
		expect(commitment?.phase).toBe("settled")
		expect(commitment?.invocationId).toBe("call-q05")
		// The EXACT obligation is correlated across both boundaries.
		expect(commitment?.jobId).toBe(registration?.jobId)
		// Authoritative settlement happened, and the obligation left the held set.
		expect(commitment?.settlementOutcome).toBe("resolved")
		expect(commitment?.heldAtCommitmentBoundary).toBe(false)
	})
})

describe("Q06 — mismatched commitment", () => {
	it("records a rejection class and performs no false settlement", () => {
		setBackgroundJobLivenessAuthorityCaptureEnabled(true)
		const coordinator = makeCoordinator()
		holdObligation(coordinator, "job-q06")
		coordinator.recordDeferredCanonicalObservation("call-q06", observation("job-q06"))

		// The committed result does NOT carry this exact observation.
		expect(coordinator.commitDeferredCanonicalObservations(handoff("call-q06", "a-different-job"))).toBe(0)

		const commitment = actRecords().find((r) => (r as { event: string }).event === "terminal_observation_commitment") as
			| { phase: string; settlementOutcome: string | null; heldAtCommitmentBoundary: boolean | null }
			| undefined
		expect(commitment?.phase).toBe("rejected_result_mismatch")
		// No settlement was attempted, and the obligation is STILL held.
		expect(commitment?.settlementOutcome).toBeNull()
		expect(commitment?.heldAtCommitmentBoundary).toBe(true)
	})

	it("records a foreign-tool rejection distinctly", () => {
		setBackgroundJobLivenessAuthorityCaptureEnabled(true)
		const coordinator = makeCoordinator()
		holdObligation(coordinator, "job-q06b")
		coordinator.recordDeferredCanonicalObservation("call-q06b", observation("job-q06b"))

		expect(
			coordinator.commitDeferredCanonicalObservations(handoff("call-q06b", "job-q06b", { toolName: "run_commands" })),
		).toBe(0)
		const commitment = actRecords().find((r) => (r as { event: string }).event === "terminal_observation_commitment") as
			| { phase: string }
			| undefined
		expect(commitment?.phase).toBe("rejected_tool_mismatch")
	})

	it("distinguishes 'never registered' from a rejected commit", () => {
		setBackgroundJobLivenessAuthorityCaptureEnabled(true)
		const coordinator = makeCoordinator()
		expect(coordinator.commitDeferredCanonicalObservations(handoff("call-never-registered", "job-x"))).toBe(0)
		const commitment = actRecords().find((r) => (r as { event: string }).event === "terminal_observation_commitment") as
			| { phase: string; jobId: string }
			| undefined
		expect(commitment?.phase).toBe("no_pending")
		expect(commitment?.jobId).toBe("")
	})
})

describe("Q10 — privacy and bounded allowlist", () => {
	it("never exports the raw coordinator reason string", () => {
		const raw = "orphaned_observation_authority:containment_unproven:true:owner=sess-secret-PAYLOAD"
		expect(classifyTerminalObservationDecision("wake_dispatch_rejected", raw)).toBe("evidence_unavailable")
		expect(classifyTerminalObservationDecision("wake_dispatch_rejected", "terminal_receipts_at_capacity:cap=128")).toBe(
			"capacity_refused",
		)
		// An unknown producer class is never guessed and never echoed.
		expect(classifyTerminalObservationDecision("some_future_kind", "SECRET-COMMAND-TEXT")).toBe("unclassified")
	})

	it("captured ACT records carry no reason, command or payload field", () => {
		setBackgroundJobLivenessAuthorityCaptureEnabled(true)
		const coordinator = makeCoordinator()
		holdObligation(coordinator, "job-q10")
		coordinator.recordDeferredCanonicalObservation("call-q10", observation("job-q10"))
		coordinator.commitDeferredCanonicalObservations(handoff("call-q10", "job-q10"))

		const records = actRecords()
		expect(records.length).toBeGreaterThan(0)
		const serialized = JSON.stringify(records)
		expect(serialized).not.toContain("reason")
		expect(serialized).not.toContain("SECRET")
		expect(serialized).not.toContain("printf")
		for (const record of records) {
			const keys = Object.keys(record)
			expect(keys).not.toContain("reason")
			expect(keys).not.toContain("output")
			expect(keys).not.toContain("command")
		}
	})
})

describe("owner relation classification (publication boundary)", () => {
	it("discriminates matching, mismatching, absent and unavailable", () => {
		const base = {
			publishedSessionId: SESSION_ID,
			publishedTaskId: TASK_ID,
			activeSessionId: SESSION_ID,
			activeTaskId: TASK_ID,
			activeOwnerAvailable: true,
		}
		expect(classifyTerminalObservationOwnerRelation(base)).toBe("matching")
		expect(classifyTerminalObservationOwnerRelation({ ...base, activeSessionId: "other" })).toBe("mismatching")
		expect(classifyTerminalObservationOwnerRelation({ ...base, activeTaskId: "other-task" })).toBe("mismatching")
		expect(classifyTerminalObservationOwnerRelation({ ...base, activeSessionId: null })).toBe("absent")
		// No authoritative active owner => explicitly unavailable, never a guess.
		expect(classifyTerminalObservationOwnerRelation({ ...base, activeOwnerAvailable: false })).toBe("unavailable")
	})
})

describe("deferred release paths are no longer silent", () => {
	describe("Q03/Q04 — producer classes are distinguishable without reason leakage", () => {
		// Q03 and Q04 qualify the DIAGNOSTIC's discriminating power. They do NOT
		// establish which producer caused the historical incident.
		it("Q03: absent-owner restoration retains the exact job identity and owner relation", () => {
			// The incumbent restored/retention producer, with NO free-form reason.
			const decisionClass = classifyTerminalObservationDecision("owner_mismatch", undefined)
			const ownerRelation = classifyTerminalObservationOwnerRelation({
				publishedSessionId: SESSION_ID,
				publishedTaskId: TASK_ID,
				activeSessionId: null,
				activeTaskId: null,
				activeOwnerAvailable: true,
			})
			expect(decisionClass).toBe("retained")
			expect(ownerRelation).toBe("absent")
		})

		it("Q04: an injected classified authority failure is a DIFFERENT class from Q03", () => {
			// The classified authority-failure producer, driven by an INJECTED
			// classification (EAC-10 W3.1b correction: this is not a spontaneously
			// failing Elm kernel).
			const raw = "orphaned_observation_authority:containment_unproven:true:owner=sess-abc"
			const q04Class = classifyTerminalObservationDecision("wake_dispatch_rejected", raw)
			const q03Class = classifyTerminalObservationDecision("owner_mismatch", undefined)

			expect(q04Class).toBe("evidence_unavailable")
			// DISCRIMINATION: the two producer classes are never conflated.
			expect(q04Class).not.toBe(q03Class)
			// And the discriminator survives WITHOUT the raw reason.
			expect(JSON.stringify({ q03Class, q04Class })).not.toContain("containment_unproven")
			expect(JSON.stringify({ q03Class, q04Class })).not.toContain("sess-abc")
		})

		it("Q04: an unavailable active owner is explicit, never inferred", () => {
			expect(
				classifyTerminalObservationOwnerRelation({
					publishedSessionId: SESSION_ID,
					publishedTaskId: TASK_ID,
					activeSessionId: null,
					activeTaskId: null,
					activeOwnerAvailable: false,
				}),
			).toBe("unavailable")
		})
	})

	describe("Q07 — successful authoritative settlement changes exact membership", () => {
		it("establishes the exact obligation leaving the held set", () => {
			setBackgroundJobLivenessAuthorityCaptureEnabled(true)
			const coordinator = makeCoordinator()
			holdObligation(coordinator, "job-q07")
			coordinator.recordDeferredCanonicalObservation("call-q07", observation("job-q07"))

			// BEFORE: the obligation is held (the marker IS the obligation).
			expect(coordinator.diagnosticMarkerCount()).toBe(1)
			expect(coordinator.commitDeferredCanonicalObservations(handoff("call-q07", "job-q07"))).toBe(1)
			// AFTER: the exact obligation is gone.
			expect(coordinator.diagnosticMarkerCount()).toBe(0)

			const commitment = actRecords().find((r) => (r as { event: string }).event === "terminal_observation_commitment") as
				| { jobId: string; phase: string; settlementOutcome: string | null; heldAtCommitmentBoundary: boolean | null }
				| undefined
			expect(commitment?.phase).toBe("settled")
			expect(commitment?.jobId).toBe("job-q07")
			expect(commitment?.settlementOutcome).toBe("resolved")
			// The captured membership observation agrees with the live held set.
			expect(commitment?.heldAtCommitmentBoundary).toBe(false)
		})
	})

	it("records an owner-change release of a superseded owner's observation", () => {
		setBackgroundJobLivenessAuthorityCaptureEnabled(true)
		const coordinator = makeCoordinator()
		holdObligation(coordinator, "job-release")
		coordinator.recordDeferredCanonicalObservation("call-old-owner", observation("job-release"))
		// A different owner observes => the previous owner's records are abandoned.
		coordinator.recordDeferredCanonicalObservation("call-new-owner", {
			...observation("job-release"),
			sessionId: "sess-other-owner",
			taskId: "task-other-owner",
		} as DeferredCanonicalObservation)

		const release = actRecords().find(
			(r) =>
				(r as { event: string }).event === "terminal_observation_deferred" &&
				(r as { phase: string }).phase === "released_owner_change",
		) as { invocationId: string; jobId: string; ownerSessionId: string | null } | undefined
		expect(release?.invocationId).toBe("call-old-owner")
		expect(release?.jobId).toBe("job-release")
		expect(release?.ownerSessionId).toBe(SESSION_ID)
	})
})
