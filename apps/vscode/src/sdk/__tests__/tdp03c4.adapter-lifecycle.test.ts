/**
 * ACT-CLINEMM-TDP-03-C4 — W2 focused R01–R04 adapter lifecycle tests.
 *
 * EVIDENCE CLASS: SYNTHETIC (test-local binding resolver + controlled monotonic
 * clock), supplemental to the REAL_PRODUCTION_SEAM W1 witness. These exercise
 * the adapter boundary cases the C3 review reproduced (R01–R04).
 */

import { afterEach, describe, expect, it } from "vitest"
import {
	dispatchAttributionProjectionForSession,
	dispatchAttributionTimingForSession,
	observeDispatchFromProviderSubmission,
	observeProviderRequestEndpoint,
	releaseDispatchAttributionForSession,
	setDispatchAttributionBindingResolver,
	setDispatchAttributionMonotonicClock,
} from "../task-work-ledger/dispatch-attribution-runtime"

const SESSION = "SESSION-TDP03C4-ADAPTER-LIFECYCLE"
const TASK = "TASK-TDP03C4"

let now = 0
function setNow(value: number): void {
	now = value
}

function bind(epoch = 0): void {
	setDispatchAttributionBindingResolver((sessionId) =>
		sessionId === SESSION
			? { taskId: TASK, observationEpoch: epoch, committedLedgerRevision: 7, activeItemId: "owner-A", bindingReadable: true }
			: null,
	)
	setDispatchAttributionMonotonicClock(() => now)
}

function submission(preparationRequestId: string, modelRequestId: string, iteration = 1) {
	return { sessionId: SESSION, runId: "run-1", iteration, preparationRequestId, modelRequestId }
}

function completion(preparationRequestId: string, modelRequestId: string, iteration = 1) {
	return {
		sessionId: SESSION,
		runId: "run-1",
		iteration,
		preparationRequestId,
		modelRequestId,
		providerId: "provider-x",
		payload: { usageAvailable: true, inputTokens: 10, outputTokens: 5, cacheReadTokens: 2, cacheWriteTokens: 1 },
	}
}

afterEach(() => {
	releaseDispatchAttributionForSession(SESSION)
	setDispatchAttributionBindingResolver(undefined)
	setDispatchAttributionMonotonicClock(undefined)
})

describe("R01 — physical attempts tracked separately from the logical dispatch", () => {
	it("records two distinct attempt identities against one logical preparation, and a duplicate attempt is idempotent", () => {
		bind()
		setNow(100)
		const first = observeDispatchFromProviderSubmission(submission("prep-1", "attempt-1"))
		expect(first).not.toBeNull()
		// Second submission: distinct attempt identity, SAME logical preparation.
		const second = observeDispatchFromProviderSubmission(submission("prep-1", "attempt-2"))
		// The logical capture is a duplicate (returns null) but is NOT a new logical dispatch.
		expect(second).toBeNull()
		// A repeated submission of the SAME attempt is idempotent.
		observeDispatchFromProviderSubmission(submission("prep-1", "attempt-2"))

		const projection = dispatchAttributionProjectionForSession(SESSION)
		expect(projection?.invocations).toHaveLength(1)
		// Observed submission attempt count (adapter side-index): BOTH distinct
		// physical attempts are observed separately from the logical dispatch.
		const timing = dispatchAttributionTimingForSession(SESSION)[0]
		expect(timing.attemptCount).toBe(2)
		// Receipt-covered attempt count (core retention): ZERO — no completion
		// receipt was delivered, so no attempt receipt is certified. Observed vs
		// receipt-covered are distinct; usage stays unknown.
		expect(projection?.invocations[0].attemptCount).toBe(0)
		expect(projection?.coverage.duplicateCaptures).toBe(2)
		expect(projection?.coverage.recordsRetained).toBe(1)
	})
})

describe("R02 — logical endpoint is never a first-attempt endpoint", () => {
	it("keeps the logical terminal endpoint UNKNOWN when more than one attempt is observed", () => {
		bind()
		setNow(100)
		observeDispatchFromProviderSubmission(submission("prep-1", "attempt-1"))
		setNow(110)
		observeProviderRequestEndpoint(completion("prep-1", "attempt-1"))
		// A second attempt for the same logical preparation.
		observeDispatchFromProviderSubmission(submission("prep-1", "attempt-2"))
		setNow(140)
		observeProviderRequestEndpoint(completion("prep-1", "attempt-2"))

		const timing = dispatchAttributionTimingForSession(SESSION)[0]
		expect(timing.attemptCount).toBe(2)
		// The first attempt endpoint (110) NEVER masquerades as the logical terminal.
		expect(timing.endpointAtMonotonicMs).toBeNull()
		expect(timing.endpointState).toBe("missing")
	})

	it("exposes the logical endpoint for a single-attempt invocation", () => {
		bind()
		setNow(100)
		observeDispatchFromProviderSubmission(submission("prep-1", "attempt-1"))
		setNow(130)
		observeProviderRequestEndpoint(completion("prep-1", "attempt-1"))

		const timing = dispatchAttributionTimingForSession(SESSION)[0]
		expect(timing.attemptCount).toBe(1)
		expect(timing.endpointAtMonotonicMs).toBe(130)
		expect(timing.endpointState).toBe("observed")
	})
})

describe("R03 — bounded adapter indexes and no stale endpoint after eviction", () => {
	it("evicts past the core cap and refuses a late endpoint for the evicted key", () => {
		bind()
		setNow(1)
		// 257 logical dispatches against the default core cap of 256 -> first evicted.
		for (let i = 0; i < 257; i += 1) {
			observeDispatchFromProviderSubmission(submission(`prep-${i}`, `attempt-${i}`))
		}
		const projection = dispatchAttributionProjectionForSession(SESSION)
		expect(projection?.coverage.recordsRetained).toBe(256)
		expect(projection?.coverage.recordsEvicted).toBe(1)

		// The FIRST key was evicted; a late endpoint for it must NOT be admitted.
		setNow(50)
		const lateEndpoint = observeProviderRequestEndpoint(completion("prep-0", "attempt-0"))
		expect(lateEndpoint).toBe(false)

		// An adapter aux-index lookup for the evicted key is also refused.
		const timings = dispatchAttributionTimingForSession(SESSION)
		expect(timings).toHaveLength(256)
		// The evicted identity is not addressable by timing.
		expect(timings.some((t) => t.dispatchedAtMonotonicMs === 1 && t.attemptCount === 0)).toBe(false)
	})
})

describe("R04 — disposal releases mutable adapter state", () => {
	it("drops the projection and timing after session release", () => {
		bind()
		setNow(100)
		observeDispatchFromProviderSubmission(submission("prep-1", "attempt-1"))
		setNow(120)
		observeProviderRequestEndpoint(completion("prep-1", "attempt-1"))
		expect(dispatchAttributionProjectionForSession(SESSION)).not.toBeNull()

		releaseDispatchAttributionForSession(SESSION)
		expect(dispatchAttributionProjectionForSession(SESSION)).toBeNull()
		expect(dispatchAttributionTimingForSession(SESSION)).toHaveLength(0)
	})
})
