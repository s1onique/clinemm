/**
 * ACT-CLINEMM-TDP-03-C6 — W0 RED/GREEN witnesses for R01–R04.
 *
 * EVIDENCE CLASS: SYNTHETIC (isolated core store + adapter with a test-local
 * binding resolver and a controlled monotonic clock; no model call, no provider).
 *
 * These assert the DESIRED post-repair invariants so the pre-repair C5 source
 * fails (RED) and the repaired source passes (GREEN):
 *
 *   R01 (P0): the eligible attempt population is the set of CERTIFIED PHYSICAL
 *             SUBMISSIONS, not receipts with usable values.
 *   R02 (P0): adapter-side observation DROPS survive to emitted evidence and
 *             downgrade coverage.
 *   R03 (P1): byte-envelope truncation that omits metrics downgrades coverage.
 *   R04 (P0): a session-scoped capture consumes a projection ONLY for the
 *             authoritative binding scope; a rebound task/epoch yields absence.
 */

import { afterEach, describe, expect, it } from "vitest"
import {
	type DispatchAttributionProjection,
	type DispatchAttributionScope,
	DispatchAttributionStore,
	exportAttemptEconomicsEvidence,
	knownMetric,
	type LogicalInvocationKey,
	summarizeAttemptAttribution,
	type UsageReceipt,
} from "../task-work-ledger/dispatch-attribution"
import {
	dispatchAttributionAdapterLossForSession,
	dispatchAttributionProjectionForSession,
	exportDispatchAttributionEvidenceForSession,
	observeDispatchFromProviderSubmission,
	observeProviderRequestEndpoint,
	releaseDispatchAttributionForSession,
	setDispatchAttributionBindingResolver,
	setDispatchAttributionMonotonicClock,
} from "../task-work-ledger/dispatch-attribution-runtime"

const SESSION = "SESSION-C6-RED"
const TASK = "task-c6"
let now = 0

afterEach(() => {
	releaseDispatchAttributionForSession(SESSION)
	setDispatchAttributionBindingResolver(undefined)
	setDispatchAttributionMonotonicClock(undefined)
})

function bind(taskId: string, epoch: number, owner: string | null = "owner-A") {
	setDispatchAttributionBindingResolver((sessionId) =>
		sessionId === SESSION
			? {
					taskId,
					observationEpoch: epoch,
					committedLedgerRevision: 7,
					activeItemId: owner,
					bindingReadable: true,
				}
			: null,
	)
	setDispatchAttributionMonotonicClock(() => now)
}

function submission(prep: string, attempt: string) {
	return { sessionId: SESSION, runId: "run-1", iteration: 1, preparationRequestId: prep, modelRequestId: attempt }
}

function completion(prep: string, attempt: string, input: number | null) {
	const usage =
		input === null
			? { usageAvailable: false }
			: { usageAvailable: true, inputTokens: input, outputTokens: 5, cacheReadTokens: 2, cacheWriteTokens: 1 }
	return {
		sessionId: SESSION,
		runId: "run-1",
		iteration: 1,
		preparationRequestId: prep,
		modelRequestId: attempt,
		providerId: "provider-x",
		payload: usage,
	}
}

function inputRow(projection: DispatchAttributionProjection) {
	return summarizeAttemptAttribution(projection).metrics.find((m) => m.metric === "inputTokens")
}

describe("C6-R01 (P0) — certified submissions define the eligible attempt population", () => {
	it("keeps a submitted-but-usage-less attempt in the population as UNKNOWN", () => {
		bind(TASK, 0)
		now = 100
		observeDispatchFromProviderSubmission(submission("prep-1", "attempt-A"))
		now = 140
		expect(observeProviderRequestEndpoint(completion("prep-1", "attempt-A", 10))).toBe(true)
		now = 200
		observeDispatchFromProviderSubmission(submission("prep-1", "attempt-B"))
		now = 240
		expect(observeProviderRequestEndpoint(completion("prep-1", "attempt-B", null))).toBe(true)

		const projection = dispatchAttributionProjectionForSession(SESSION)
		expect(projection).not.toBeNull()
		const row = inputRow(projection as DispatchAttributionProjection)
		expect(row?.eligibleUnique).toBe(2)
		expect(row?.knownCount).toBe(1)
		expect(row?.unknownCount).toBe(1)
		expect(row?.knownSubtotal.value).toBe(10)
		expect(row?.coverage).toBe("partial")
	})
})

describe("C6-R02 (P0) — adapter observation drops survive to emitted evidence", () => {
	it("exposes bounded adapter loss in exported evidence and downgrades coverage", () => {
		bind(TASK, 0)
		for (let i = 0; i < 35; i += 1) {
			now = 100 + i
			observeDispatchFromProviderSubmission(submission("prep-1", `attempt-${i}`))
		}
		now = 300
		expect(observeProviderRequestEndpoint(completion("prep-1", "attempt-0", 10))).toBe(true)
		expect(dispatchAttributionAdapterLossForSession(SESSION).attemptObservationDrops).toBe(3)

		const exported = exportDispatchAttributionEvidenceForSession(SESSION, 8192)
		expect(exported).not.toBeNull()
		expect(exported?.kind).toBe("evidence")
		if (exported?.kind !== "evidence") return
		const parsed = JSON.parse(exported.serialized) as Record<string, unknown>
		const adapterLoss = parsed.adapterLoss as Record<string, unknown> | undefined
		expect(adapterLoss?.attemptObservationDrops).toBe(3)
		const economics = parsed.attemptEconomics as Record<string, unknown>
		expect(economics.coverage).not.toBe("complete_relative_to_retained")
	})
})

describe("C6-R03 (P1) — truncation cannot retain a complete emitted label", () => {
	it("downgrades emitted coverage when the byte budget omits metrics", () => {
		const scope: DispatchAttributionScope = { sessionId: SESSION, taskId: TASK, observationEpoch: 0 }
		const store = new DispatchAttributionStore(scope)
		const key: LogicalInvocationKey = {
			sessionId: SESSION,
			taskId: TASK,
			observationEpoch: 0,
			runId: "run-1",
			iteration: 1,
			preparationRequestId: "prep-1",
		}
		store.captureDispatch({
			key,
			committedLedgerRevision: 7,
			activeItemId: "owner-A",
			bindingReadable: true,
			boundAtMonotonicMs: 100,
		})
		const receipt: UsageReceipt = {
			receiptId: "attempt-usage:attempt-1",
			receiptRevision: "attempt-final-1",
			key,
			providerAttemptId: "attempt-1",
			serviceDurationMs: knownMetric(10),
			finality: "final",
			revisionSemantics: "unsupported",
			metrics: {
				inputTokens: knownMetric(10),
				outputTokens: knownMetric(5),
				cacheReadTokens: knownMetric(2),
				cacheWriteTokens: knownMetric(1),
				cacheBasis: "inclusive",
				basis: "attempt",
				semantics: "provider_reported",
				providerId: "provider-x",
			},
		}
		store.admitReceipt(receipt)
		const projection = store.project()
		const capture = { origin: "live" as const, capturedLedgerRevision: 7, capturedAt: "2026-01-01T00:00:00.000Z" }
		const tiny = exportAttemptEconomicsEvidence(projection, capture, 900)
		expect(tiny.kind).toBe("evidence")
		if (tiny.kind !== "evidence") return
		if (tiny.record.omitted.metrics > 0) {
			expect(tiny.record.coverage).not.toBe("complete_relative_to_retained")
		}
		expect(tiny.record.emitted.metrics + tiny.record.omitted.metrics).toBe(4)
	})
})

describe("C6-R04 (P0) — a capture consumes only the authoritative full scope", () => {
	it("refuses the previous task projection after rebinding to a new epoch/task", () => {
		bind(TASK, 1)
		now = 100
		observeDispatchFromProviderSubmission(submission("prep-1", "attempt-A"))
		now = 140
		expect(observeProviderRequestEndpoint(completion("prep-1", "attempt-A", 10))).toBe(true)
		expect(dispatchAttributionProjectionForSession(SESSION)).not.toBeNull()

		bind("task-B", 2)
		expect(dispatchAttributionProjectionForSession(SESSION)).toBeNull()

		now = 300
		observeDispatchFromProviderSubmission(submission("prep-2", "attempt-B"))
		now = 340
		expect(observeProviderRequestEndpoint(completion("prep-2", "attempt-B", 100))).toBe(true)
		const projectionB = dispatchAttributionProjectionForSession(SESSION)
		expect(projectionB).not.toBeNull()
		expect(projectionB?.scope.taskId).toBe("task-B")
		expect(projectionB?.scope.observationEpoch).toBe(2)
		const row = inputRow(projectionB as DispatchAttributionProjection)
		expect(row?.knownSubtotal.value).toBe(100)
	})
})
