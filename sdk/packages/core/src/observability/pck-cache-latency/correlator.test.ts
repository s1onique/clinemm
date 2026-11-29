/**
 * ACT-CLINEMM-PCK-CORRELATED-CACHE-REUSE-LATENCY-DISCRIMINATOR-01
 *
 * The STRUCTURAL qualification of the offline correlator.
 *
 * ## What this file proves, and what it does NOT
 *
 * It proves that the ANALYZER behaves as specified: that it joins
 * correctly, refuses ambiguous joins, and never turns a missing
 * measurement into a zero.
 *
 * It proves NOTHING about live cache residency or live performance.
 * Every fixture here is SYNTHETIC, and every assertion is labelled as
 * such. A synthetic fixture can never establish actual cache
 * residency or actual live performance.
 */

import { describe, expect, it } from "vitest";
import {
	CORRELATOR_ID,
	correlate,
	deriveTokenAccounting,
	findConflictingPhysicalIdentities,
} from "./correlator";
import type {
	CompactionDecisionObservation,
	PhysicalRequestObservation,
} from "./types";

const SESSION = "session-synthetic";
const COHORT = "cohort-synthetic";

/**
 * A compact fixture builder.
 *
 * The default values describe the SHAPE of a compaction with a
 * prefix-preserving PCK attempt; every control overrides exactly the
 * field it exercises.
 */
function fixture(
	overrides: {
		decision?: Partial<CompactionDecisionObservation>;
		requests?: PhysicalRequestObservation[];
	} = {},
): {
	decision: CompactionDecisionObservation;
	requests: PhysicalRequestObservation[];
} {
	const decision: CompactionDecisionObservation = {
		decisionId: "decision-1",
		sessionId: SESSION,
		runCohortId: COHORT,
		preparationRequestId: "prep-parent",
		providerId: "openai-compatible",
		modelId: "model-1",
		observedAt: "2026-11-26T12:00:10.000Z",
		executionStartedAt: "2026-11-26T12:00:10.000Z",
		executionSpanMs: 5_000,
		executionObserved: true,
		...overrides.decision,
	};
	const requests: PhysicalRequestObservation[] = overrides.requests ?? [
		{
			// The PRECEDING ordinary physical request — the cache
			// donor candidate. It shares the PCK attempt's prefix.
			physicalRequestId: "phys-donor",
			logicalRequestId: "logical-donor",
			preparationRequestId: "prep-donor",
			sessionId: SESSION,
			runCohortId: COHORT,
			providerId: "openai-compatible",
			modelId: "model-1",
			startedAt: "2026-11-26T12:00:00.000Z",
			observedAt: "2026-11-26T12:00:00.000Z",
			durationMs: 900,
			inputTokens: 100_000,
			cacheReadTokens: 0,
			accountingSemantics: "input-includes-cache",
			purpose: "ordinary",
			prefixFingerprint: "prefix-shared",
		},
		{
			// The PCK auxiliary attempt.
			physicalRequestId: "phys-pck",
			logicalRequestId: "logical-pck",
			decisionId: "decision-1",
			sessionId: SESSION,
			runCohortId: COHORT,
			providerId: "openai-compatible",
			modelId: "model-1",
			startedAt: "2026-11-26T12:00:10.500Z",
			observedAt: "2026-11-26T12:00:10.500Z",
			durationMs: 1_200,
			inputTokens: 100_000,
			cacheReadTokens: 96_000,
			accountingSemantics: "input-includes-cache",
			purpose: "pck",
			route: "b_prime",
			prefixFingerprint: "prefix-shared",
		},
		{
			// The POST-COMPACTION ordinary request — the logical
			// parent, dispatched for real after the compaction.
			physicalRequestId: "phys-post",
			logicalRequestId: "logical-post",
			preparationRequestId: "prep-parent",
			sessionId: SESSION,
			runCohortId: COHORT,
			providerId: "openai-compatible",
			modelId: "model-1",
			startedAt: "2026-11-26T12:00:15.000Z",
			observedAt: "2026-11-26T12:00:15.000Z",
			durationMs: 800,
			inputTokens: 40_000,
			cacheReadTokens: 30_000,
			accountingSemantics: "input-includes-cache",
			purpose: "ordinary",
		},
	];
	return { decision, requests };
}

describe("PCK / cache-reuse / compaction-latency correlator — POSITIVE controls (SYNTHETIC)", () => {
	it("establishes the A0 attribution: PCK did not execute and no attempt was observed", () => {
		const { decision, requests } = fixture();
		const withoutPck = requests.filter((request) => request.purpose !== "pck");
		const receipt = correlate({
			decisions: [decision],
			requests: withoutPck,
			evidenceKind: "SYNTHETIC",
		});
		const record = receipt.records[0];
		expect(receipt.correlatorId).toBe(CORRELATOR_ID);
		expect(record.pckExecuted).toBe(false);
		expect(record.pckAttempts).toHaveLength(0);
		expect(
			record.missingObservations.some(
				(missing) => missing.observation === "PCK auxiliary request",
			),
		).toBe(true);
	});

	it("establishes the LEGACY A attribution: the attempt took the legacy route", () => {
		const { decision, requests } = fixture();
		const legacy = requests.map((request) =>
			request.purpose === "pck"
				? { ...request, route: "legacy" as const }
				: request,
		);
		const receipt = correlate({
			decisions: [decision],
			requests: legacy,
			evidenceKind: "SYNTHETIC",
		});
		const record = receipt.records[0];
		expect(record.pckExecuted).toBe(true);
		expect(record.selectedRoute).toBe("legacy");
		expect(record.pckAttempts).toHaveLength(1);
	});

	it("establishes the B' attribution: the attempt took the prefix-preserving route", () => {
		const { decision, requests } = fixture();
		const receipt = correlate({
			decisions: [decision],
			requests,
			evidenceKind: "SYNTHETIC",
		});
		const record = receipt.records[0];
		expect(record.pckExecuted).toBe(true);
		expect(record.selectedRoute).toBe("b_prime");
		expect(record.pckLogicalRequestId).toBe("logical-pck");
		expect(record.pckAttempts[0].physicalRequestId).toBe("phys-pck");
	});

	it("establishes the RETRY population: every physical attempt is reported", () => {
		const { decision, requests } = fixture();
		const withRetry: PhysicalRequestObservation[] = [
			...requests,
			{
				physicalRequestId: "phys-pck-retry",
				logicalRequestId: "logical-pck",
				decisionId: "decision-1",
				sessionId: SESSION,
				runCohortId: COHORT,
				startedAt: "2026-11-26T12:00:12.000Z",
				observedAt: "2026-11-26T12:00:12.000Z",
				durationMs: 700,
				inputTokens: 100_000,
				cacheReadTokens: 95_000,
				accountingSemantics: "input-includes-cache",
				purpose: "pck",
				route: "b_prime",
				prefixFingerprint: "prefix-shared",
			},
		];
		const receipt = correlate({
			decisions: [decision],
			requests: withRetry,
			evidenceKind: "SYNTHETIC",
		});
		const record = receipt.records[0];
		expect(record.pckAttempts).toHaveLength(2);
		expect(
			record.pckAttempts.map((attempt) => attempt.physicalRequestId),
		).toEqual(["phys-pck", "phys-pck-retry"]);
		// Both attempts share ONE logical request identity.
		expect(
			new Set(record.pckAttempts.map((attempt) => attempt.logicalRequestId))
				.size,
		).toBe(1);
	});

	it("establishes the NORMALIZED cache-reuse calculation", () => {
		const { decision, requests } = fixture();
		const receipt = correlate({
			decisions: [decision],
			requests,
			evidenceKind: "SYNTHETIC",
		});
		const tokens = receipt.records[0].pckAttempts[0].tokens;
		expect(tokens.totalInputTokens).toBe(100_000);
		expect(tokens.cacheReadTokens).toBe(96_000);
		expect(tokens.uncachedInputTokens).toBe(4_000);
		expect(tokens.cacheReuseRatio).toBeCloseTo(0.96, 6);
		expect(tokens.accountingSemantics).toBe("input-includes-cache");
	});

	it("establishes the CLASSIFICATION of an unavailable native prefill timing", () => {
		const { decision, requests } = fixture();
		const receipt = correlate({
			decisions: [decision],
			requests,
			evidenceKind: "SYNTHETIC",
		});
		const record = receipt.records[0];
		expect(record.pckAttempts[0].enginePrefillDurationMs).toBeUndefined();
		const missing = record.missingObservations.find(
			(item) => item.observation === "engine prefill duration",
		);
		expect(missing).toBeDefined();
		expect(missing?.classification).toBe("UNAVAILABLE_FROM_TRACE");
		// The total attempt duration is NOT promoted to a prefill time.
		expect(record.criticalPath.attemptDurationMs).toBe(1_200);
		expect(record.pckAttempts[0].enginePrefillDurationMs).toBeUndefined();
	});

	it("establishes the cache-donor identity when the prefix identities match", () => {
		const { decision, requests } = fixture();
		const receipt = correlate({
			decisions: [decision],
			requests,
			evidenceKind: "SYNTHETIC",
		});
		const record = receipt.records[0];
		expect(record.cacheDonor.basis).toBe("established");
		expect(record.cacheDonor.request?.physicalRequestId).toBe("phys-donor");
		expect(record.precedingPhysicalRequest?.physicalRequestId).toBe(
			"phys-donor",
		);
		expect(record.postCompactionRequest?.physicalRequestId).toBe("phys-post");
	});
});

describe("PCK / cache-reuse / compaction-latency correlator — NEGATIVE controls (SYNTHETIC)", () => {
	it("refuses a MISSING PARENT CORRELATION", () => {
		const { decision, requests } = fixture();
		const receipt = correlate({
			decisions: [{ ...decision, preparationRequestId: undefined }],
			requests,
			evidenceKind: "SYNTHETIC",
		});
		const record = receipt.records[0];
		expect(record.preparationRequestId).toBeUndefined();
		const missing = record.missingObservations.find(
			(item) => item.observation === "post-compaction ordinary request",
		);
		expect(missing?.classification).toBe("CAPTURE_INSUFFICIENT");
	});

	it("rejects a DUPLICATE physical attempt identity with conflicting accounting", () => {
		const { decision, requests } = fixture();
		const duplicated: PhysicalRequestObservation[] = [
			...requests,
			{
				...requests[0],
				cacheReadTokens: 999,
			},
		];
		const conflicts = findConflictingPhysicalIdentities(duplicated);
		expect(conflicts).toHaveLength(1);
		expect(conflicts[0].physicalRequestId).toBe("phys-donor");

		const receipt = correlate({
			decisions: [decision],
			requests: duplicated,
			evidenceKind: "SYNTHETIC",
		});
		const record = receipt.records[0];
		// The conflicting identity is REJECTED, not resolved by taking
		// the first record.
		expect(record.precedingPhysicalRequest).toBeUndefined();
		expect(
			record.missingObservations.some(
				(item) => item.observation === "physical attempt identity phys-donor",
			),
		).toBe(true);
	});

	it("rejects a CROSS-SESSION collision", () => {
		const { requests } = fixture();
		const crossed: PhysicalRequestObservation[] = [
			...requests,
			{ ...requests[0], sessionId: "session-other" },
		];
		const conflicts = findConflictingPhysicalIdentities(crossed);
		expect(conflicts).toHaveLength(1);
		expect(conflicts[0].reason).toContain("two sessions");
	});

	it("rejects a CROSS-COHORT collision", () => {
		const { requests } = fixture();
		const crossed: PhysicalRequestObservation[] = [
			...requests,
			{ ...requests[0], runCohortId: "cohort-other" },
		];
		const conflicts = findConflictingPhysicalIdentities(crossed);
		expect(conflicts).toHaveLength(1);
		expect(conflicts[0].reason).toContain("two run cohorts");
	});

	it("never treats a MISSING cache usage as a zero", () => {
		const { decision, requests } = fixture();
		const withoutCache = requests.map((request) =>
			request.purpose === "pck"
				? { ...request, cacheReadTokens: undefined }
				: request,
		);
		const receipt = correlate({
			decisions: [decision],
			requests: withoutCache,
			evidenceKind: "SYNTHETIC",
		});
		const tokens = receipt.records[0].pckAttempts[0].tokens;
		expect(tokens.cacheReadTokens).toBeUndefined();
		expect(tokens.cacheReuseRatio).toBeUndefined();
		expect(tokens.uncachedInputTokens).toBe(100_000);
	});

	it("refuses an INVALID token accounting rather than reporting a negative count", () => {
		const accounting = deriveTokenAccounting({
			physicalRequestId: "phys-invalid",
			inputTokens: 100,
			cacheReadTokens: 500,
			accountingSemantics: "input-includes-cache",
		});
		expect(accounting.uncachedInputTokens).toBeUndefined();
		expect(accounting.cacheReuseRatio).toBeUndefined();
		expect(accounting.cacheReadTokens).toBe(500);
	});

	it("refuses a derived reuse ratio when the accounting semantics are unknown", () => {
		const accounting = deriveTokenAccounting({
			physicalRequestId: "phys-unknown-semantics",
			inputTokens: 100,
			cacheReadTokens: 50,
		});
		expect(accounting.accountingSemantics).toBe("unavailable");
		expect(accounting.totalInputTokens).toBeUndefined();
		expect(accounting.cacheReuseRatio).toBeUndefined();
		// The RAW values survive.
		expect(accounting.cacheReadTokens).toBe(50);
	});

	it("never mistakes the LOGICAL PARENT for the preceding physical request", () => {
		const { decision, requests } = fixture();
		// The logical parent itself, dispatched BEFORE the compaction.
		const parentAsPreceding: PhysicalRequestObservation[] = [
			{
				physicalRequestId: "phys-parent",
				logicalRequestId: "logical-parent",
				preparationRequestId: "prep-parent",
				sessionId: SESSION,
				runCohortId: COHORT,
				startedAt: "2026-11-26T12:00:05.000Z",
				observedAt: "2026-11-26T12:00:05.000Z",
				durationMs: 500,
				purpose: "ordinary",
			},
			...requests,
		];
		const receipt = correlate({
			decisions: [decision],
			requests: parentAsPreceding,
			evidenceKind: "SYNTHETIC",
		});
		const record = receipt.records[0];
		expect(record.precedingPhysicalRequest?.physicalRequestId).toBe(
			"phys-donor",
		);
		expect(record.precedingPhysicalRequest?.physicalRequestId).not.toBe(
			"phys-parent",
		);
	});

	it("never mistakes the POST-COMPACTION request for the cache donor", () => {
		const { decision, requests } = fixture();
		const receipt = correlate({
			decisions: [decision],
			requests,
			evidenceKind: "SYNTHETIC",
		});
		const record = receipt.records[0];
		expect(record.cacheDonor.request?.physicalRequestId).toBe("phys-donor");
		expect(record.cacheDonor.request?.physicalRequestId).not.toBe("phys-post");
	});

	it("refuses an AMBIGUOUS route selection", () => {
		const { decision, requests } = fixture();
		const conflicting: PhysicalRequestObservation[] = [
			...requests,
			{
				physicalRequestId: "phys-pck-legacy",
				logicalRequestId: "logical-pck",
				decisionId: "decision-1",
				sessionId: SESSION,
				runCohortId: COHORT,
				startedAt: "2026-11-26T12:00:13.000Z",
				durationMs: 400,
				purpose: "pck",
				route: "legacy",
			},
		];
		const receipt = correlate({
			decisions: [decision],
			requests: conflicting,
			evidenceKind: "SYNTHETIC",
		});
		const record = receipt.records[0];
		expect(record.selectedRoute).toBeUndefined();
		const missing = record.missingObservations.find(
			(item) => item.observation === "selected route",
		);
		expect(missing?.classification).toBe("CAPTURE_INSUFFICIENT");
	});

	it("classifies a MISSING compaction span instead of manufacturing one", () => {
		const { decision, requests } = fixture();
		const receipt = correlate({
			decisions: [
				{
					...decision,
					executionSpanMs: undefined,
					executionStartedAt: undefined,
				},
			],
			requests,
			evidenceKind: "SYNTHETIC",
		});
		const record = receipt.records[0];
		expect(record.compactionExecutionSpanMs).toBeUndefined();
		const missing = record.missingObservations.find(
			(item) => item.observation === "compaction execution span",
		);
		expect(missing?.classification).toBe("UNAVAILABLE_FROM_TRACE");
		// Without the common clock, the attribution is NON-EXCLUSIVE.
		expect(record.criticalPath.exclusive).toBe(false);
		expect(record.criticalPath.exclusiveCriticalPathMs).toBeUndefined();
	});

	it("refuses an exclusive attribution when the intervals OVERLAP", () => {
		const { decision, requests } = fixture();
		// An ordinary request whose interval overlaps the PCK attempt's.
		const overlapping: PhysicalRequestObservation[] = [
			...requests,
			{
				physicalRequestId: "phys-overlapping",
				sessionId: SESSION,
				runCohortId: COHORT,
				startedAt: "2026-11-26T12:00:11.000Z",
				durationMs: 900,
				purpose: "ordinary",
			},
		];
		const receipt = correlate({
			decisions: [decision],
			requests: overlapping,
			evidenceKind: "SYNTHETIC",
		});
		const record = receipt.records[0];
		expect(record.criticalPath.exclusive).toBe(false);
		expect(record.criticalPath.exclusiveCriticalPathMs).toBeUndefined();
		expect(record.criticalPath.attemptDurationMs).toBe(1_200);
		expect(record.criticalPath.reason).toContain("overlaps");
	});

	it("reports PCK as NOT EXECUTED when the feature was disabled", () => {
		const { decision, requests } = fixture();
		const receipt = correlate({
			decisions: [decision],
			requests: requests.filter((request) => request.purpose !== "pck"),
			evidenceKind: "SYNTHETIC",
		});
		const record = receipt.records[0];
		expect(record.pckExecuted).toBe(false);
		expect(record.selectedRoute).toBeUndefined();
		expect(record.cacheDonor.basis).toBe("unavailable");
	});

	it("reports the LEGACY FALLBACK when B' was ineligible", () => {
		const { decision, requests } = fixture();
		const legacy = requests.map((request) =>
			request.purpose === "pck"
				? { ...request, route: "legacy" as const }
				: request,
		);
		const receipt = correlate({
			decisions: [
				{
					...decision,
					selectedRoute: "legacy",
					eligibilityReason: "the prefix-preserving route was not eligible",
				},
			],
			requests: legacy,
			evidenceKind: "SYNTHETIC",
		});
		const record = receipt.records[0];
		expect(record.selectedRoute).toBe("legacy");
		expect(record.eligibilityReason).toBe(
			"the prefix-preserving route was not eligible",
		);
	});

	it("refuses an AMBIGUOUS join rather than selecting the first matching record", () => {
		const { decision, requests } = fixture();
		const tied: PhysicalRequestObservation[] = [
			...requests,
			{
				physicalRequestId: "phys-tied",
				sessionId: SESSION,
				runCohortId: COHORT,
				startedAt: "2026-11-26T12:00:00.000Z",
				durationMs: 700,
				purpose: "ordinary",
			},
		];
		const receipt = correlate({
			decisions: [decision],
			requests: tied,
			evidenceKind: "SYNTHETIC",
		});
		const record = receipt.records[0];
		expect(record.precedingPhysicalRequest).toBeUndefined();
		const missing = record.missingObservations.find(
			(item) => item.observation === "preceding physical request",
		);
		expect(missing?.classification).toBe("CAPTURE_INSUFFICIENT");
	});
});
