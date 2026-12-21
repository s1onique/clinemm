/**
 * ACT-CLINEMM-TDP-03-C5 — W4 executable CORRESPONDENCE between the abstract
 * attempt-economics contract (A1–A5, tools/formal-verification/verification/
 * tdp03.dispatch-attribution.dfy) and the ACTUAL TypeScript store, projection
 * and exported subrecord.
 *
 * EVIDENCE CLASS: SYNTHETIC (isolated store + pure projection) — an executable
 * correspondence witness, NOT a proof of the deployed TypeScript.
 */

import { describe, expect, it } from "vitest"
import {
	type DispatchAttributionScope,
	DispatchAttributionStore,
	exportAttemptEconomicsEvidence,
	knownMetric,
	type LogicalInvocationKey,
	summarizeAttemptAttribution,
	type UsageReceipt,
} from "../task-work-ledger/dispatch-attribution"

const SCOPE: DispatchAttributionScope = { sessionId: "sess-corr", taskId: "task-corr", observationEpoch: 1 }

function keyOf(): LogicalInvocationKey {
	return {
		sessionId: "sess-corr",
		taskId: "task-corr",
		observationEpoch: 1,
		runId: "run-1",
		iteration: 1,
		preparationRequestId: "prep-1",
	}
}

function receipt(input: number, attemptId: string /*, owner? */): UsageReceipt {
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
			cacheReadTokens: knownMetric(0),
			cacheWriteTokens: knownMetric(0),
			cacheBasis: "inclusive",
			basis: "attempt",
			semantics: "provider_reported",
			providerId: "provider-x",
		},
	}
}

function store(owner: string | null = "owner-A"): DispatchAttributionStore {
	const s = new DispatchAttributionStore(SCOPE)
	s.captureDispatch({
		key: keyOf(),
		committedLedgerRevision: 7,
		activeItemId: owner,
		bindingReadable: true,
		boundAtMonotonicMs: 100,
	})
	return s
}

/** ACT-CLINEMM-TDP-03-C6 — certify a physical attempt at the submission boundary. */
function certify(s: DispatchAttributionStore, attemptId: string): void {
	expect(s.certifyAttemptSubmission(keyOf(), attemptId).kind).toBe("certified")
}

describe("C5 correspondence — abstract A1–A5 mapped to the real store/projection/export", () => {
	it("A2 idempotence: the same attempt identity replay leaves population and values unchanged", () => {
		const s = store()
		certify(s, "at-1")
		expect(s.admitReceipt(receipt(10, "at-1")).kind).toBe("applied")
		const before = summarizeAttemptAttribution(s.project())
		expect(s.admitReceipt(receipt(10, "at-1")).kind).toBe("duplicate")
		const after = summarizeAttemptAttribution(s.project())
		expect(after.eligibleAttempts).toBe(before.eligibleAttempts)
		expect(after.metrics[0]?.knownSubtotal.value).toBe(before.metrics[0]?.knownSubtotal.value)
		// A new certified attempt identity adds exactly one
		certify(s, "at-2")
		expect(s.admitReceipt(receipt(5, "at-2")).kind).toBe("applied")
		expect(summarizeAttemptAttribution(s.project()).eligibleAttempts).toBe(2)
	})

	it("A3/A4: known+unknown partition the population and buckets conserve the subtotal", () => {
		const s = store()
		certify(s, "at-1")
		certify(s, "at-2")
		s.admitReceipt(receipt(10, "at-1"))
		s.admitReceipt(receipt(40, "at-2"))
		const report = summarizeAttemptAttribution(s.project())
		for (const metric of report.metrics) {
			expect(metric.knownCount + metric.unknownCount).toBe(metric.eligibleUnique)
			expect(metric.eligibleUnique).toBe(2)
			for (const partition of metric.partitions) {
				const bucketSum =
					partition.owned.reduce((sum, b) => sum + (b.subtotal.value ?? 0), 0) +
					(partition.ownerlessKnown.value ?? 0) +
					(partition.unattributedKnown.value ?? 0)
				expect(bucketSum).toBe(partition.populationSubtotal.value)
			}
		}
		const input = report.metrics.find((m) => m.metric === "inputTokens")
		expect(input?.knownSubtotal.value).toBe(50)
	})

	it("A5 non-vacuity: equal receipt counts do not imply equal economics (10 vs 100)", () => {
		const ten = store()
		certify(ten, "at-1")
		ten.admitReceipt(receipt(10, "at-1"))
		const hundred = store()
		certify(hundred, "at-1")
		hundred.admitReceipt(receipt(100, "at-1"))
		const tenReport = summarizeAttemptAttribution(ten.project())
		const hundredReport = summarizeAttemptAttribution(hundred.project())
		expect(tenReport.eligibleAttempts).toBe(hundredReport.eligibleAttempts)
		expect(tenReport.metrics[0]?.knownCount).toBe(hundredReport.metrics[0]?.knownCount)
		expect(tenReport.metrics[0]?.knownSubtotal.value).not.toBe(hundredReport.metrics[0]?.knownSubtotal.value)
		expect(tenReport.metrics[0]?.knownSubtotal.value).toBe(10)
		expect(hundredReport.metrics[0]?.knownSubtotal.value).toBe(100)
	})

	it("A5 removable authority: a disputed attempt REMOVES the known amount", () => {
		const s = store()
		certify(s, "at-1")
		s.admitReceipt(receipt(10, "at-1"))
		expect(summarizeAttemptAttribution(s.project()).metrics[0]?.knownSubtotal.value).toBe(10)
		expect(s.admitReceipt(receipt(100, "at-1")).kind).toBe("conflict")
		const report = summarizeAttemptAttribution(s.project())
		// C6 — the disputed submission STAYS in P (eligible=1) but its value is
		// removed from the known subtotal and counted unknown.
		expect(report.eligibleAttempts).toBe(1)
		expect(report.metrics[0]?.knownCount).toBe(0)
		expect(report.metrics[0]?.unknownCount).toBe(1)
	})

	it("A1/A3 export mapping: the exported subrecord carries the same predicates", () => {
		const s = store()
		certify(s, "at-1")
		s.admitReceipt(receipt(10, "at-1"))
		const exported = exportAttemptEconomicsEvidence(
			s.project(),
			{ origin: "live", capturedLedgerRevision: 7, capturedAt: "2026-01-01T00:00:00.000Z" },
			8192,
		)
		expect(exported.kind).toBe("evidence")
		if (exported.kind !== "evidence") return
		const input = exported.record.metrics.find((m) => m.metric === "inputTokens")
		expect((input?.knownCount ?? 0) + (input?.unknownCount ?? 0)).toBe(input?.eligibleUnique)
		expect(input?.eligibleUnique).toBe(exported.record.eligibleAttempts)
		const partition = input?.partitions[0]
		const bucketSum =
			(partition?.owned.reduce((sum, b) => sum + (b.subtotal ?? 0), 0) ?? 0) +
			(partition?.ownerlessKnown ?? 0) +
			(partition?.unattributedKnown ?? 0)
		expect(bucketSum).toBe(partition?.populationSubtotal)
		expect(input?.knownSubtotal).toBe(10)
		expect(exported.record.usageBasis).toBe("physical_attempt")
		expect(exported.record.logicalBasisIncluded).toBe(false)
	})
})
