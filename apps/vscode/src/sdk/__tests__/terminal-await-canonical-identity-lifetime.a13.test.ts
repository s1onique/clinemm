/**
 * TANC-01-C1 / AMENDMENT A1 (A1.3) — CANONICAL DELIVERY IDENTITY LIFETIME.
 *
 * The predecessor necessity experiment established:
 *
 *   REGISTRY_NECESSARY_FOR_CURRENT_IMPLEMENTATION=true
 *
 * against the PREMATURE-SETTLEMENT architecture. A1.3 requires the assessment
 * to be made again AFTER destructive settlement moved to the committed
 * handoff, and the two conservation targets to hold:
 *
 *   CROSS_OWNER_COALESCENCE_COUNT=0
 *   UNBOUNDED_CANONICAL_IDENTITY_RETENTION=false
 *
 * REAL: `BackgroundNotifyCoordinator` with the real wake-creation authority
 * (`consumeTerminal`), the real owner-checked canonical observation
 * (`resolveObligation`) and the real delivered-observation record. The wake
 * enqueue callback is the only declared double (the host transport contract).
 */
import { describe, expect, it, vi } from "vitest"
import { BackgroundNotifyCoordinator, MAX_DELIVERED_CANONICAL_IDENTITIES } from "../background-notify-coordinator"

vi.mock("@/shared/services/Logger", () => ({
	Logger: {
		error: vi.fn(),
		log: vi.fn(),
		warn: vi.fn(),
		debug: vi.fn(),
		info: vi.fn(),
		trace: vi.fn(),
	},
}))

const OWNER = { sessionId: "sess-a13", taskId: "task-a13" }
const FOREIGN = { sessionId: "sess-foreign", taskId: "task-foreign" }
const JOB = "J-a13"

interface Harness {
	readonly sends: { jobId: string }[]
	readonly decisions: string[]
	readonly coordinator: BackgroundNotifyCoordinator
}

function harness(): Harness {
	const sends: { jobId: string }[] = []
	const decisions: string[] = []
	const coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => OWNER,
		// THIS WITNESS INTENTIONALLY REQUIRES THE OPTIONAL SUPPRESSION ENABLED.
		// Its SUBJECT is the delivered-observation identity and its bounded
		// lifetime, and that record only exists while the optional suppression is
		// on. TANC-01-C1-A2 terminal cleanup made it DEFAULT_OFF, so it is
		// requested explicitly here.
		coalesceCommittedCanonicalObservations: true,
		enqueueTerminalWake: (input: { sessionId: string; prompt: string; jobId?: string }) => {
			sends.push({ jobId: input.jobId ?? "" })
			return Promise.resolve({ kind: "delivered" as const })
		},
		discardQueuedWake: () => ({ kind: "not_found", jobId: JOB }) as never,
		recordNotifyDecision: (record: { decision: string }) => {
			decisions.push(record.decision)
		},
	})
	return { sends, decisions, coordinator }
}

describe("TANC-01-C1/A1.3 — canonical delivery identity lifetime", () => {
	it("CROSS-OWNER: an observation that settled NOTHING must not suppress the true owner's wake", async () => {
		const h = harness()
		// An observation for a job this owner has NO obligation for. The
		// predecessor recorded "delivered" unconditionally here, so the real
		// owner's later obligation was coalesced away.
		h.coordinator.resolveObligation({
			jobId: JOB,
			sessionId: FOREIGN.sessionId,
			taskId: FOREIGN.taskId,
			resolution: "canonical_status_observed",
		})
		// No settlement happened, so no delivery claim may be recorded.
		expect(h.coordinator.diagnosticCanonicalObservationDeliveryCount()).toBe(0)

		// The TRUE owner's obligation is created afterwards.
		h.coordinator.registerMarker({ jobId: JOB, sessionId: OWNER.sessionId, taskId: OWNER.taskId })
		const decision = await h.coordinator.consumeTerminal({
			jobId: JOB,
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		// The wake must be DISPATCHED — not coalesced on a foreign claim.
		expect(decision.kind).toBe("drained")
		expect(h.sends.length).toBe(1)
		expect(h.decisions).not.toContain("wake_coalesced_canonical_observation_delivered")
		h.coordinator.dispose()
	})

	it("LIFECYCLE: the delivered-observation record is released at terminal finalization (no TTL)", async () => {
		const h = harness()
		h.coordinator.registerMarker({ jobId: JOB, sessionId: OWNER.sessionId, taskId: OWNER.taskId })

		// A REAL settlement (the committed canonical handoff).
		const resolved = h.coordinator.resolveObligation({
			jobId: JOB,
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
			resolution: "canonical_status_observed",
		})
		expect(resolved.kind).toBe("resolved")
		expect(h.coordinator.diagnosticCanonicalObservationDeliveryCount()).toBe(1)

		// The terminal publication finalizes this job's wake-creation window:
		// there is no live marker left, so no wake can be created and the
		// record has no remaining consumer.
		const decision = await h.coordinator.consumeTerminal({
			jobId: JOB,
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		expect(decision.kind).toBe("no_marker")
		expect(h.coordinator.diagnosticCanonicalObservationDeliveryCount()).toBe(0)
		// No wake was authorized: the delivered observation already owns it.
		expect(h.sends.length).toBe(0)
		h.coordinator.dispose()
	})

	it("F06 — publication-first settlement retains a BOUNDED delivery identity (capacity, not prediction)", async () => {
		const h = harness()
		h.coordinator.registerMarker({ jobId: JOB, sessionId: OWNER.sessionId, taskId: OWNER.taskId })

		// THE PUBLICATION RUNS FIRST: the wake is created and nothing is held.
		const decision = await h.coordinator.consumeTerminal({
			jobId: JOB,
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		expect(decision.kind).toBe("drained")
		expect(h.sends.length).toBe(1)

		// The committed canonical observation arrives AFTERWARDS. With the marker
		// already consumed, this path takes the incumbent `no_marker` early return,
		// which RELEASES the delivery identity: nothing is retained for a job whose
		// wake-creation window has already closed.
		const resolved = h.coordinator.resolveObligation({
			jobId: JOB,
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
			resolution: "canonical_status_observed",
		})
		expect(resolved.kind).toBe("no_marker")
		expect(h.coordinator.diagnosticCanonicalObservationDeliveryCount()).toBe(0)

		// Where the record IS written (a live obligation settled by the
		// observation), retention is BOUNDED by capacity rather than by predicting
		// whether a later publication will occur.
		for (let i = 0; i < MAX_DELIVERED_CANONICAL_IDENTITIES * 3; i += 1) {
			const jobId = `J-a13-${i}`
			h.coordinator.registerMarker({ jobId, sessionId: OWNER.sessionId, taskId: OWNER.taskId })
			h.coordinator.resolveObligation({
				jobId,
				sessionId: OWNER.sessionId,
				taskId: OWNER.taskId,
				resolution: "canonical_status_observed",
			})
		}
		expect(h.coordinator.diagnosticCanonicalObservationDeliveryCount()).toBeLessThanOrEqual(
			MAX_DELIVERED_CANONICAL_IDENTITIES,
		)
		h.coordinator.dispose()
	})
})
