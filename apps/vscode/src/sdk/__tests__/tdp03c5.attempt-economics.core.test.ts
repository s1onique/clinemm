/**
 * ACT-CLINEMM-TDP-03-C5 — W1 focused attempt-economics core/adapter witnesses.
 *
 * EVIDENCE CLASS: SYNTHETIC (isolated core store + adapter with a test-local
 * binding resolver and a controlled monotonic clock; no model call, no provider).
 *
 * These cover the review probes R01–R04 on the ACTUAL predecessor seams:
 *   R01 certified attempt numeric usage survives in the attempt population;
 *   R02 an exact replay observed at a different observer instant is IDEMPOTENT;
 *   R03 a completion can never invent an observed dispatch / certified attempt;
 *   R04 the adapter's per-logical attempt indexes are BOUNDED with disclosed loss.
 */

import { afterEach, describe, expect, it } from "vitest"
import {
	type DispatchAttributionScope,
	DispatchAttributionStore,
	exportAttemptEconomicsEvidence,
	knownMetric,
	type LogicalInvocationKey,
	summarizeAttemptAttribution,
	summarizeAttribution,
	type UsageReceipt,
} from "../task-work-ledger/dispatch-attribution"
import {
	dispatchAttributionAdapterLossForSession,
	dispatchAttributionProjectionForSession,
	dispatchAttributionTimingForSession,
	observeDispatchFromProviderSubmission,
	observeProviderRequestEndpoint,
	releaseDispatchAttributionForSession,
	setDispatchAttributionBindingResolver,
	setDispatchAttributionMonotonicClock,
} from "../task-work-ledger/dispatch-attribution-runtime"
import { exactUtf8ByteLength } from "../task-work-ledger/evolution-timeline"

const SCOPE: DispatchAttributionScope = { sessionId: "sess-c5", taskId: "task-c5", observationEpoch: 2 }

function keyOf(overrides: Partial<LogicalInvocationKey> = {}): LogicalInvocationKey {
	return {
		sessionId: "sess-c5",
		taskId: "task-c5",
		observationEpoch: 2,
		runId: "run-1",
		iteration: 1,
		preparationRequestId: "prep-1",
		...overrides,
	}
}

/** An ATTEMPT-basis receipt. `input` is the certified provider-reported prompt. */
function attemptReceipt(input: number, attemptId: string, overrides: Partial<UsageReceipt> = {}): UsageReceipt {
	return {
		receiptId: `attempt-usage:${attemptId}`,
		receiptRevision: "attempt-final-1",
		key: keyOf(),
		providerAttemptId: attemptId,
		serviceDurationMs: knownMetric(10),
		finality: "final",
		revisionSemantics: "unsupported",
		metrics: {
			inputTokens: knownMetric(input),
			outputTokens: knownMetric(5),
			cacheReadTokens: knownMetric(2),
			cacheWriteTokens: knownMetric(1),
			cacheBasis: "inclusive",
			basis: "attempt",
			semantics: "provider_reported",
			providerId: "provider-x",
		},
		...overrides,
	}
}

function capturedStore(itemId: string | null = "owner-A"): DispatchAttributionStore {
	const store = new DispatchAttributionStore(SCOPE)
	store.captureDispatch({
		key: keyOf(),
		committedLedgerRevision: 7,
		activeItemId: itemId,
		bindingReadable: true,
		boundAtMonotonicMs: 100,
	})
	return store
}

/**
 * ACT-CLINEMM-TDP-03-C6 — certify ONE physical attempt at the submission
 * boundary. A receipt can only attach to an already-certified submission.
 */
function certify(store: DispatchAttributionStore, attemptId: string): void {
	expect(store.certifyAttemptSubmission(keyOf(), attemptId).kind).toBe("certified")
}

describe("R01 — certified attempt numeric usage survives in the attempt population", () => {
	it("distinguishes provider input 10 vs 100 in the attempt-basis known subtotal", () => {
		const ten = capturedStore()
		certify(ten, "attempt-1")
		expect(ten.admitReceipt(attemptReceipt(10, "attempt-1")).kind).toBe("applied")
		const hundred = capturedStore()
		certify(hundred, "attempt-1")
		expect(hundred.admitReceipt(attemptReceipt(100, "attempt-1")).kind).toBe("applied")

		const tenReport = summarizeAttemptAttribution(ten.project())
		const hundredReport = summarizeAttemptAttribution(hundred.project())
		const tenInput = tenReport.metrics.find((m) => m.metric === "inputTokens")
		const hundredInput = hundredReport.metrics.find((m) => m.metric === "inputTokens")

		// The CERTIFIED attempt values are retained and distinguishable.
		expect(tenInput?.knownSubtotal.value).toBe(10)
		expect(hundredInput?.knownSubtotal.value).toBe(100)
		expect(tenInput?.knownCount).toBe(1)
		expect(hundredInput?.knownCount).toBe(1)
		expect(tenInput?.eligibleUnique).toBe(1)
		expect(tenInput?.basis).toBe("attempt")
		expect(tenInput?.logicalBasisIncluded).toBe(false)

		// The output metric is known and identical in both paired fixtures.
		expect(tenReport.metrics.find((m) => m.metric === "outputTokens")?.knownSubtotal.value).toBe(5)
		// The inclusive cache subset is reported SEPARATELY and never added to input.
		expect(tenReport.metrics.find((m) => m.metric === "cacheReadTokens")?.normalization).toBe(
			"cache_read_tokens_inclusive_subset_of_input",
		)
		expect(tenReport.metrics.find((m) => m.metric === "inputTokens")?.normalization).toBe(
			"complete_prompt_tokens_including_cache_read_subset",
		)

		// The LOGICAL basis stays NULL: attempt usage is never fabricated into a
		// logical total.
		for (const report of summarizeAttribution(ten.project())) {
			expect(report.basis).toBe("logical")
			expect(report.attemptBasisIncluded).toBe(false)
			expect(report.knownCount).toBe(0)
		}
		expect(ten.project().invocations[0]?.effective).toBeNull()
	})

	it("conserves the per-owner bucket subtotal against the independent global subtotal", () => {
		const store = capturedStore("owner-A")
		certify(store, "attempt-1")
		certify(store, "attempt-2")
		store.admitReceipt(attemptReceipt(10, "attempt-1"))
		store.admitReceipt(attemptReceipt(40, "attempt-2"))
		const report = summarizeAttemptAttribution(store.project())
		const input = report.metrics.find((m) => m.metric === "inputTokens")
		const partition = input?.partitions[0]
		expect(input?.knownSubtotal.value).toBe(50)
		expect(partition?.populationSubtotal.value).toBe(50)
		expect(partition?.owned.reduce((sum, bucket) => sum + (bucket.subtotal.value ?? 0), 0)).toBe(50)
		expect(partition?.owned[0]?.dispatchRevisions).toEqual([7])
		expect(partition?.owned[0]?.revisionUnknownCount).toBe(0)
		expect(report.eligibleAttempts).toBe(2)
	})

	it("keeps a true zero distinct from an unknown metric", () => {
		const store = capturedStore()
		certify(store, "attempt-zero")
		store.admitReceipt(
			attemptReceipt(0, "attempt-zero", {
				metrics: {
					inputTokens: knownMetric(0),
					outputTokens: knownMetric(5),
					cacheReadTokens: { known: false },
					cacheWriteTokens: { known: false },
					cacheBasis: "inclusive",
					basis: "attempt",
					semantics: "provider_reported",
					providerId: "provider-x",
				},
			}),
		)
		const report = summarizeAttemptAttribution(store.project())
		const input = report.metrics.find((m) => m.metric === "inputTokens")
		const cacheRead = report.metrics.find((m) => m.metric === "cacheReadTokens")
		// A known ZERO is a value.
		expect(input?.knownSubtotal.value).toBe(0)
		expect(input?.knownCount).toBe(1)
		// An UNKNOWN metric is not zero: it is counted unknown and excluded from
		// the known subtotal, while staying in the eligible population.
		expect(cacheRead?.knownCount).toBe(0)
		expect(cacheRead?.unknownCount).toBe(1)
		expect(cacheRead?.eligibleUnique).toBe(1)
		expect(cacheRead?.knownSubtotal.value).toBe(0)
		expect(cacheRead?.unknownReason).toBe("attempt_metric_unknown")
	})
})

describe("R02 — an exact replay at a different observer instant is idempotent", () => {
	it("treats a repeat with a different observer duration as a DUPLICATE, not a conflict", () => {
		const store = capturedStore()
		certify(store, "attempt-1")
		expect(store.admitReceipt(attemptReceipt(10, "attempt-1", { serviceDurationMs: knownMetric(10) })).kind).toBe("applied")
		// Byte-identical SOURCE content, observed 20ms later: the observer-derived
		// service duration differs, the source content does not.
		const replay = store.admitReceipt(attemptReceipt(10, "attempt-1", { serviceDurationMs: knownMetric(30) }))
		expect(replay.kind).toBe("duplicate")
		const projection = store.project()
		expect(projection.coverage.appliedReceipts).toBe(1)
		expect(projection.coverage.receiptConflicts).toBe(0)
		expect(projection.coverage.attemptsDisputed).toBe(0)
		expect(projection.invocations[0]?.attemptCount).toBe(1)
		expect(summarizeAttemptAttribution(projection).metrics[0]?.knownSubtotal.value).toBe(10)
	})

	it("still DISPUTES genuinely different authoritative content for the same receipt/revision", () => {
		const store = capturedStore()
		certify(store, "attempt-1")
		expect(store.admitReceipt(attemptReceipt(10, "attempt-1")).kind).toBe("applied")
		const conflict = store.admitReceipt(attemptReceipt(100, "attempt-1"))
		expect(conflict.kind).toBe("conflict")
		const projection = store.project()
		expect(projection.coverage.attemptsDisputed).toBe(1)
		// C6 — the disputed attempt STAYS a certified observed submission in the
		// population, but its contended value is removed from the known subtotal
		// and counted UNKNOWN (dispute separately observable).
		expect(projection.invocations[0]?.attemptCount).toBe(1)
		const report = summarizeAttemptAttribution(projection)
		expect(report.eligibleAttempts).toBe(1)
		expect(report.metrics[0]?.knownCount).toBe(0)
		expect(report.metrics[0]?.unknownCount).toBe(1)
		expect(report.metrics[0]?.unknownReasons.attempt_disputed).toBe(1)
		expect(report.coverage).toBe("partial")
		expect(report.omitted.attemptsDisputed).toBe(1)
	})
})

describe("W2 subrecord — the attempt economics is budgeted and truthful", () => {
	it("emits the versioned subrecord with the certified subtotal and discloses budget degradation", () => {
		const store = capturedStore("owner-A")
		certify(store, "attempt-1")
		store.admitReceipt(attemptReceipt(10, "attempt-1"))
		const projection = store.project()
		const capture = { origin: "live" as const, capturedLedgerRevision: 7, capturedAt: "2026-01-01T00:00:00.000Z" }
		const full = exportAttemptEconomicsEvidence(projection, capture, 8192)
		expect(full.kind).toBe("evidence")
		if (full.kind !== "evidence") return
		expect(full.record.attributionBasis).toBe("original_logical_dispatch_owner")
		expect(full.record.usageBasis).toBe("physical_attempt")
		expect(full.record.capture.origin).toBe("live")
		expect(full.record.capture.capturedLedgerRevision).toBe(7)
		expect(full.record.omitted.metrics).toBe(0)
		const input = full.record.metrics.find((m) => m.metric === "inputTokens")
		expect(input?.knownSubtotal).toBe(10)
		expect(input?.partitions[0]?.owned[0]?.subtotal).toBe(10)
		expect(input?.partitions[0]?.owned[0]?.ownerRef).toBe("owner-1")
		expect(input?.partitions[0]?.owned[0]?.dispatchRevisions).toEqual([7])
		// No raw item identity or raw attempt id is emitted.
		expect(JSON.stringify(full.record)).not.toContain("owner-A")
		expect(JSON.stringify(full.record)).not.toContain("attempt-1")

		// A budget below the minimum envelope is a typed ABSENCE, never an
		// over-budget subrecord. The typed result carries the measured MINIMUM
		// ENVELOPE size, which is the discriminator's lower bound.
		const tiny = exportAttemptEconomicsEvidence(projection, capture, 10)
		expect(tiny.kind).toBe("unavailable")
		if (tiny.kind === "unavailable") {
			expect(tiny.reason).toBe("export_budget_exceeds_minimum_envelope")
		}
		const minimumEnvelopeBytes = tiny.bytes
		// ACT-CLINEMM-TDP-03-C9 (P1 repair): the C5/C8 tight-budget branch was
		// VACUOUS — a fixed budget of 700 sat BELOW the minimum envelope for this
		// fixture, so the conditional `if (tight.kind === "evidence")` never
		// exercised omission. The tight budget is now DERIVED from the measured
		// minimum envelope and the measured FULL record size, so it lies strictly
		// between them and the omission is DEMANDED, never conditional.
		const fullBytes = full.bytes
		expect(minimumEnvelopeBytes).toBeGreaterThan(0)
		expect(fullBytes).toBeGreaterThan(minimumEnvelopeBytes + 1)
		const tightBudget = fullBytes - 1
		expect(tightBudget).toBeGreaterThan(minimumEnvelopeBytes)
		expect(tightBudget).toBeLessThan(fullBytes)
		const tight = exportAttemptEconomicsEvidence(projection, capture, tightBudget)
		expect(tight.kind).toBe("evidence")
		if (tight.kind === "evidence") {
			const total = full.record.emitted.metrics + full.record.omitted.metrics
			// The whole subrecord byte count is the INDEPENDENTLY measured UTF-8
			// size of the returned record, and it is within the budget.
			expect(tight.bytes).toBe(exactUtf8ByteLength(tight.record))
			expect(tight.bytes).toBeLessThanOrEqual(tightBudget)
			// Real omission: emitted + omitted = the actual total metric count,
			// omitted > 0, and the emitted coverage is NOT complete.
			expect(total).toBe(4)
			expect(tight.record.emitted.metrics + tight.record.omitted.metrics).toBe(total)
			expect(tight.record.omitted.metrics).toBeGreaterThan(0)
			expect(tight.record.emitted.metrics).toBeLessThan(total)
			expect(tight.record.coverage).not.toBe("complete_relative_to_retained")
			// Every RETAINED metric keeps the exact value/denominator of the full
			// record: omission is never mistaken for zero or complete usage.
			for (const emitted of tight.record.metrics) {
				const reference = full.record.metrics.find((m) => m.metric === emitted.metric)
				expect(reference).toBeDefined()
				expect(emitted.knownSubtotal).toBe(reference?.knownSubtotal)
				expect(emitted.knownCount).toBe(reference?.knownCount)
				expect(emitted.unknownCount).toBe(reference?.unknownCount)
				expect(emitted.eligibleUnique).toBe(reference?.eligibleUnique)
				expect(emitted.partitions).toEqual(reference?.partitions)
			}
		}
		expect(exportAttemptEconomicsEvidence(projection, capture, Number.NaN).kind).toBe("unavailable")
	})
})

describe("R03 — a completion can never invent an observed dispatch or certified attempt", () => {
	const SESSION = "SESSION-C5-R03"
	let now = 0

	afterEach(() => {
		releaseDispatchAttributionForSession(SESSION)
		setDispatchAttributionBindingResolver(undefined)
		setDispatchAttributionMonotonicClock(undefined)
	})

	function submission(prep: string, attempt: string) {
		return { sessionId: SESSION, runId: "run-1", iteration: 1, preparationRequestId: prep, modelRequestId: attempt }
	}
	function completion(prep: string, attempt: string, input = 10) {
		return {
			sessionId: SESSION,
			runId: "run-1",
			iteration: 1,
			preparationRequestId: prep,
			modelRequestId: attempt,
			providerId: "provider-x",
			payload: { usageAvailable: true, inputTokens: input, outputTokens: 5, cacheReadTokens: 2, cacheWriteTokens: 1 },
		}
	}
	function bindEpoch(get: () => number) {
		setDispatchAttributionBindingResolver((sessionId) =>
			sessionId === SESSION
				? {
						taskId: "task-c5",
						observationEpoch: get(),
						committedLedgerRevision: 7,
						activeItemId: "owner-A",
						bindingReadable: true,
					}
				: null,
		)
		setDispatchAttributionMonotonicClock(() => now)
	}

	it("refuses a completion for an attempt that was never observed at submission", () => {
		bindEpoch(() => 0)
		now = 100
		// The logical dispatch IS observed, but attempt-9 was never submitted.
		expect(observeDispatchFromProviderSubmission(submission("prep-1", "attempt-1"))).not.toBeNull()
		now = 130
		const accepted = observeProviderRequestEndpoint(completion("prep-1", "attempt-9"))
		expect(accepted).toBe(false)
		const projection = dispatchAttributionProjectionForSession(SESSION)
		// C6 — attempt-1 was CERTIFIED at submission (in the population), while
		// the never-submitted attempt-9 added NOTHING: no admitted receipt.
		expect(projection?.invocations[0]?.attemptCount).toBe(1)
		expect(projection?.coverage.attemptsAdmitted).toBe(0)
		expect(dispatchAttributionAdapterLossForSession(SESSION).unsubmittedCompletions).toBe(1)
		// The refused completion admitted NO numeric usage.
		expect(summarizeAttemptAttribution(projection!).metrics[0]?.knownCount).toBe(0)

		// The SUBMITTED attempt's own completion is accepted and admits its usage.
		now = 140
		expect(observeProviderRequestEndpoint(completion("prep-1", "attempt-1", 10))).toBe(true)
		const after = dispatchAttributionProjectionForSession(SESSION)
		expect(after?.invocations[0]?.attemptCount).toBe(1)
		expect(summarizeAttemptAttribution(after!).metrics[0]?.knownSubtotal.value).toBe(10)
	})

	it("refuses a completion whose logical dispatch match is ambiguous across epochs", () => {
		let epoch = 0
		bindEpoch(() => epoch)
		now = 100
		observeDispatchFromProviderSubmission(submission("prep-1", "attempt-1"))
		// A second activation epoch re-issues the SAME tuple: two retained
		// dispatches now match the logical tuple, so a completion is ambiguous.
		epoch = 1
		now = 200
		observeDispatchFromProviderSubmission(submission("prep-1", "attempt-1"))
		now = 260
		expect(observeProviderRequestEndpoint(completion("prep-1", "attempt-1"))).toBe(false)
		expect(dispatchAttributionAdapterLossForSession(SESSION).ambiguousCompletions).toBeGreaterThan(0)
	})
})

describe("R04 — the adapter's per-logical attempt indexes are BOUNDED with disclosed loss", () => {
	const SESSION = "SESSION-C5-R04"
	let now = 0

	afterEach(() => {
		releaseDispatchAttributionForSession(SESSION)
		setDispatchAttributionBindingResolver(undefined)
		setDispatchAttributionMonotonicClock(undefined)
	})

	it("caps the per-logical adapter attempt index and discloses the dropped observations", () => {
		setDispatchAttributionBindingResolver((sessionId) =>
			sessionId === SESSION
				? {
						taskId: "task-c5",
						observationEpoch: 0,
						committedLedgerRevision: 7,
						activeItemId: "owner-A",
						bindingReadable: true,
					}
				: null,
		)
		setDispatchAttributionMonotonicClock(() => now)
		now = 100
		observeDispatchFromProviderSubmission({
			sessionId: SESSION,
			runId: "run-1",
			iteration: 1,
			preparationRequestId: "prep-1",
			modelRequestId: "attempt-0",
		})
		// 40 more attempts against one logical preparation: the adapter index is
		// capped at 32 (the core's per-invocation attempt capacity) and the loss
		// is COUNTED, never retained in an unbounded map.
		for (let i = 1; i <= 40; i += 1) {
			observeDispatchFromProviderSubmission({
				sessionId: SESSION,
				runId: "run-1",
				iteration: 1,
				preparationRequestId: "prep-1",
				modelRequestId: `attempt-${i}`,
			})
		}
		const loss = dispatchAttributionAdapterLossForSession(SESSION)
		expect(loss.attemptObservationDrops).toBe(9)
		// The timing index reflects the bounded retained attempt index (32), not 41.
		expect(dispatchAttributionTimingForSession(SESSION)[0]?.attemptCount).toBe(32)
	})
})
