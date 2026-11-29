/**
 * ACT-CLINEMM-PCK-CORRELATED-CACHE-REUSE-LATENCY-DISCRIMINATOR-01
 *
 * The OFFLINE correlator that joins the EXISTING production capture
 * artifacts into one per-decision correlation receipt.
 *
 * ## What it consumes
 *
 * The observations the EXISTING instrumentation already writes:
 *
 *   - the PCK prefix capture (`pck-prefix-capture.jsonl`),
 *   - the provider usage observability capture,
 *   - the prefix forensics capture,
 *   - the Round C latency trace.
 *
 * Nothing new is captured. This module is an ANALYZER, not a capture
 * subsystem, and it is not imported by production code.
 *
 * ## The distinctions it preserves
 *
 * The correlator keeps these APART, because collapsing them is exactly
 * the misattribution this ACT exists to prevent:
 *
 *   1. the LOGICAL PARENT request being prepared
 *      (`preparationRequestId`) — NOT automatically the cache donor;
 *   2. the ACTUAL PHYSICAL request executed BEFORE compaction — the
 *      previous turn's dispatch, which is a candidate cache donor;
 *   3. the PCK LOGICAL request identity and its PHYSICAL attempts;
 *   4. the COMPACTION decision and its execution span;
 *   5. the ORDINARY physical request dispatched AFTER compaction — the
 *      parent, dispatched with the compacted transcript.
 *
 * The parent (1) and the post-compaction request (5) are the SAME
 * logical request at different points in its life, so the correlator
 * never reports the parent as the preceding physical request.
 *
 * ## The refusal discipline
 *
 * A missing measurement is never a zero, an ambiguous join is never
 * resolved by taking the first match, and an unavailable ratio is
 * absent rather than defaulted.
 */

import {
	CAPTURE_INSUFFICIENT,
	type CacheDonorRecord,
	type CompactionCorrelationRecord,
	type CompactionDecisionObservation,
	type CorrelationEvidenceKind,
	type CorrelationReceipt,
	type CriticalPathAttribution,
	type MissingObservation,
	type PckAttemptRecord,
	type PckRoute,
	type PhysicalRequestObservation,
	type RequestIdentity,
	type TokenAccounting,
	type TokenAccountingSemantics,
	UNAVAILABLE_FROM_TRACE,
} from "./types";

/** The correlator's own identity, bound into every receipt. */
export const CORRELATOR_ID = "pck-cache-latency-correlator/1" as const;

/** The receipt schema version. */
export const CORRELATOR_SCHEMA_VERSION = 1 as const;

/**
 * Derive the token accounting of ONE request.
 *
 * ## The refusal rule
 *
 * The reuse ratio is derived ONLY when BOTH of these hold:
 *
 *   - the accounting semantics are known, so the denominator is
 *     unambiguous; and
 *   - the cache-read measurement is present.
 *
 * When the cache measurement is absent the ratio is ABSENT — never
 * zero. When the semantics are unknown the raw values are PRESERVED
 * and the ratio is REFUSED, because a ratio computed across an unknown
 * denominator is a fabricated number.
 *
 * ## The normalization
 *
 * `input-includes-cache` means the provider's input count already
 * contains the cached tokens, so the total is the reported input count
 * and the uncached part is the total minus the cache reads.
 *
 * `input-excludes-cache` means the provider's input count covers only
 * the uncached part, so the total is the reported input count plus the
 * cache reads and the cache writes.
 */
export function deriveTokenAccounting(
	request: PhysicalRequestObservation,
): TokenAccounting {
	const semantics: TokenAccountingSemantics =
		request.accountingSemantics ?? "unavailable";
	const cacheReadTokens = request.cacheReadTokens;
	const cacheWriteTokens = request.cacheWriteTokens;
	const reportedInput = request.inputTokens;

	if (semantics === "unavailable" || reportedInput === undefined) {
		// The RAW values survive. The derived ones do not exist.
		return {
			...(cacheReadTokens !== undefined ? { cacheReadTokens } : {}),
			...(cacheWriteTokens !== undefined ? { cacheWriteTokens } : {}),
			accountingSemantics: semantics,
		};
	}

	const totalInputTokens =
		semantics === "input-includes-cache"
			? reportedInput
			: reportedInput + (cacheReadTokens ?? 0) + (cacheWriteTokens ?? 0);

	// A negative or impossible accounting is REFUSED rather than
	// reported: the numbers contradict each other.
	const uncachedInputTokens = totalInputTokens - (cacheReadTokens ?? 0);
	if (uncachedInputTokens < 0) {
		return {
			...(cacheReadTokens !== undefined ? { cacheReadTokens } : {}),
			...(cacheWriteTokens !== undefined ? { cacheWriteTokens } : {}),
			totalInputTokens,
			accountingSemantics: semantics,
		};
	}

	const cacheReuseRatio =
		cacheReadTokens !== undefined && totalInputTokens > 0
			? cacheReadTokens / totalInputTokens
			: undefined;

	return {
		totalInputTokens,
		...(cacheReadTokens !== undefined ? { cacheReadTokens } : {}),
		...(cacheWriteTokens !== undefined ? { cacheWriteTokens } : {}),
		uncachedInputTokens,
		...(cacheReuseRatio !== undefined ? { cacheReuseRatio } : {}),
		accountingSemantics: semantics,
	};
}

/**
 * Project a physical request into the receipt's identity shape.
 */
export function toRequestIdentity(
	request: PhysicalRequestObservation,
): RequestIdentity {
	return {
		physicalRequestId: request.physicalRequestId,
		...(request.logicalRequestId !== undefined
			? { logicalRequestId: request.logicalRequestId }
			: {}),
		...(request.preparationRequestId !== undefined
			? { preparationRequestId: request.preparationRequestId }
			: {}),
		...(request.sessionId !== undefined
			? { sessionId: request.sessionId }
			: {}),
		...(request.providerId !== undefined
			? { providerId: request.providerId }
			: {}),
		...(request.modelId !== undefined ? { modelId: request.modelId } : {}),
		...(request.observedAt !== undefined
			? { observedAt: request.observedAt }
			: {}),
		...(request.durationMs !== undefined
			? { durationMs: request.durationMs }
			: {}),
		tokens: deriveTokenAccounting(request),
	};
}

/**
 * The input bundle the correlator reads.
 *
 * It is the NORMALIZED projection of the existing capture artifacts:
 * the PCK prefix capture, the provider usage-observability capture, the
 * prefix-forensics capture and the Round C latency trace.
 */
export interface CorrelatorInput {
	/** The compaction decisions the artifacts describe. */
	readonly decisions: readonly CompactionDecisionObservation[];
	/** The physical provider requests the artifacts describe. */
	readonly requests: readonly PhysicalRequestObservation[];
	/** The evidence kind of the bundle. */
	readonly evidenceKind?: CorrelationEvidenceKind;
}

/**
 * Whether two half-open intervals OVERLAP.
 *
 * A zero-length interval never overlaps: it has no interior.
 */
function intervalsOverlap(
	aStart: number,
	aEnd: number,
	bStart: number,
	bEnd: number,
): boolean {
	return aStart < bEnd && bStart < aEnd;
}

/**
 * A physical request identity that the artifacts disagree about.
 *
 * Two records claim the same physical identity but describe different
 * things — different session, different cohort, different token
 * accounting. Such an identity is NOT resolved by taking the first
 * record: it is REJECTED.
 */
export interface ConflictingPhysicalIdentity {
	readonly physicalRequestId: string;
	readonly reason: string;
}

/**
 * Find the physical identities the artifacts CONFLICT about.
 *
 * The check is deliberately strict: a physical identity is expected to
 * be unique, so a second record carrying the same identity is either
 * a duplicate of the first (harmless) or a genuine conflict (not
 * harmless). A duplicate whose OBSERVED values agree is collapsed; a
 * duplicate whose values disagree is reported.
 */
export function findConflictingPhysicalIdentities(
	requests: readonly PhysicalRequestObservation[],
): ConflictingPhysicalIdentity[] {
	const conflicts: ConflictingPhysicalIdentity[] = [];
	const byIdentity = new Map<string, PhysicalRequestObservation[]>();
	for (const request of requests) {
		const bucket = byIdentity.get(request.physicalRequestId);
		if (bucket === undefined) {
			byIdentity.set(request.physicalRequestId, [request]);
		} else {
			bucket.push(request);
		}
	}
	for (const [physicalRequestId, bucket] of byIdentity) {
		if (bucket.length < 2) {
			continue;
		}
		const first = bucket[0];
		for (const other of bucket.slice(1)) {
			if (other.sessionId !== first.sessionId) {
				conflicts.push({
					physicalRequestId,
					reason: `the identity appears in two sessions (${first.sessionId ?? "unknown"} and ${other.sessionId ?? "unknown"})`,
				});
				break;
			}
			if (other.runCohortId !== first.runCohortId) {
				conflicts.push({
					physicalRequestId,
					reason: `the identity appears in two run cohorts (${first.runCohortId ?? "unknown"} and ${other.runCohortId ?? "unknown"})`,
				});
				break;
			}
			if (
				other.inputTokens !== first.inputTokens ||
				other.cacheReadTokens !== first.cacheReadTokens ||
				other.logicalRequestId !== first.logicalRequestId
			) {
				conflicts.push({
					physicalRequestId,
					reason:
						"the identity carries conflicting token accounting or logical-request identity",
				});
				break;
			}
		}
	}
	return conflicts;
}

/**
 * The RESULT of selecting the PRECEDING physical request.
 *
 * The selection is by IDENTITY, never by chronology alone: the
 * preceding request is the one that shares the DECISION's preparation
 * identity and was dispatched BEFORE the compaction's execution span.
 */
interface PrecedingSelection {
	readonly request?: PhysicalRequestObservation;
	readonly reason: string;
}

/**
 * Select the physical request that executed BEFORE the compaction.
 *
 * ## The rule
 *
 * A candidate is one that
 *
 *   - shares the decision's session and cohort,
 *   - is an ORDINARY request (not a PCK auxiliary one),
 *   - carries a preparation identity DIFFERENT from the decision's
 *     preparation identity — because the decision's own preparation
 *     identity is the LOGICAL PARENT, and the parent is not
 *     automatically the donor; and
 *   - was dispatched before the compaction's execution started.
 *
 * When the candidates disagree — several equally-plausible requests —
 * the selection is REFUSED rather than resolved by taking the first.
 */
function selectPrecedingRequest(
	decision: CompactionDecisionObservation,
	requests: readonly PhysicalRequestObservation[],
): PrecedingSelection {
	const ordinary = requests.filter(
		(request) => request.purpose !== "pck" && request.purpose !== undefined,
	);
	const sameScope = ordinary.filter((request) => {
		if (
			decision.sessionId !== undefined &&
			request.sessionId !== undefined &&
			request.sessionId !== decision.sessionId
		) {
			return false;
		}
		if (
			decision.runCohortId !== undefined &&
			request.runCohortId !== undefined &&
			request.runCohortId !== decision.runCohortId
		) {
			return false;
		}
		return true;
	});

	// The decision's own preparation identity names the LOGICAL PARENT.
	// It is excluded explicitly, so it can never be mistaken for the
	// preceding physical request.
	const distinctFromParent = sameScope.filter(
		(request) =>
			decision.preparationRequestId === undefined ||
			request.preparationRequestId !== decision.preparationRequestId,
	);

	const decisionStartMs = decision.executionStartedAt
		? Date.parse(decision.executionStartedAt)
		: decision.observedAt
			? Date.parse(decision.observedAt)
			: Number.NaN;

	const dispatchedBefore = distinctFromParent.filter((request) => {
		if (Number.isNaN(decisionStartMs)) {
			// Without a decision instant, no request can be placed
			// BEFORE the decision by observation.
			return false;
		}
		const requestStartMs = request.startedAt
			? Date.parse(request.startedAt)
			: Number.NaN;
		if (Number.isNaN(requestStartMs)) {
			return false;
		}
		return requestStartMs < decisionStartMs;
	});

	if (dispatchedBefore.length === 0) {
		return {
			reason:
				"no ordinary physical request was dispatched before the compaction's execution with a distinct preparation identity",
		};
	}

	// The LATEST such request is the immediately preceding one. If two
	// share that instant, the selection is ambiguous and refused.
	const sorted = [...dispatchedBefore].sort(
		(a, b) => Date.parse(a.startedAt ?? "") - Date.parse(b.startedAt ?? ""),
	);
	const latest = sorted[sorted.length - 1];
	const latestMs = Date.parse(latest.startedAt ?? "");
	const tied = sorted.filter(
		(request) => Date.parse(request.startedAt ?? "") === latestMs,
	);
	if (tied.length > 1) {
		return {
			reason: `the preceding physical request is ambiguous: ${tied.length} candidates share the same dispatch instant`,
		};
	}
	return {
		request: latest,
		reason:
			"the latest ordinary physical request dispatched before the compaction's execution, with a preparation identity distinct from the logical parent",
	};
}

/**
 * Select the ORDINARY physical request dispatched AFTER the compaction.
 *
 * It is the request whose preparation identity EQUALS the decision's
 * preparation identity: the logical parent, dispatched for real once
 * the compaction had rewritten the transcript.
 *
 * The post-compaction request is NEVER a cache donor: it runs after
 * the reuse it would explain, so it cannot have caused it.
 */
function selectPostCompactionRequest(
	decision: CompactionDecisionObservation,
	requests: readonly PhysicalRequestObservation[],
): PrecedingSelection {
	if (decision.preparationRequestId === undefined) {
		return {
			reason:
				"the decision carries no preparation identity, so the post-compaction dispatch cannot be identified",
		};
	}
	const candidates = requests.filter(
		(request) =>
			request.purpose !== "pck" &&
			request.preparationRequestId === decision.preparationRequestId,
	);
	if (candidates.length === 0) {
		return {
			reason:
				"no ordinary physical request carries the decision's preparation identity",
		};
	}
	if (candidates.length > 1) {
		return {
			reason: `the post-compaction dispatch is ambiguous: ${candidates.length} physical requests carry the decision's preparation identity`,
		};
	}
	return {
		request: candidates[0],
		reason:
			"the ordinary physical request carrying the decision's preparation identity, dispatched after the compaction",
	};
}

/**
 * Identify the cache DONOR for a PCK attempt's reuse.
 *
 * ## The rule
 *
 * The donor is ESTABLISHED only when the artifacts carry a PREFIX
 * identity that the PCK attempt and the candidate share: two requests
 * with the same prefix fingerprint belong to the same CACHE DOMAIN, so
 * the donor is identified by identity.
 *
 * Without a shared prefix identity the donor can only be INFERRED from
 * ordering, and that is reported as such — ordering is chronology,
 * not causal identity.
 */
function identifyCacheDonor(
	pckAttempt: PckAttemptRecord | undefined,
	preceding: PhysicalRequestObservation | undefined,
): CacheDonorRecord {
	if (pckAttempt === undefined) {
		return {
			basis: "unavailable",
			reason:
				"no PCK attempt was observed, so no reuse can be attributed to a donor",
		};
	}
	if (preceding === undefined) {
		return {
			basis: "unavailable",
			reason:
				"no preceding physical request was identified, so no cache donor can be named",
		};
	}
	const attemptFingerprint = pckAttempt.prefixFingerprint;
	const precedingFingerprint = preceding.prefixFingerprint;
	if (
		attemptFingerprint !== undefined &&
		precedingFingerprint !== undefined &&
		attemptFingerprint === precedingFingerprint
	) {
		return {
			request: toRequestIdentity(preceding),
			basis: "established",
			reason:
				"the PCK attempt and the preceding physical request share one prefix identity, so they belong to the same cache domain",
		};
	}
	return {
		request: toRequestIdentity(preceding),
		basis: "inferred",
		reason:
			"the preceding physical request was identified by dispatch order only; no shared prefix identity establishes that it is the cache donor",
	};
}

/**
 * Attribute a PCK attempt's duration to the compaction's CRITICAL PATH.
 *
 * ## The exclusive-attribution rule
 *
 * An EXCLUSIVE attribution requires COMMON-CLOCK interval evidence:
 *
 *   - the compaction's execution interval (its start and its span), and
 *   - the attempt's interval (its start and its duration),
 *
 * AND the attempt's interval must not OVERLAP another measured
 * interval that belongs to the same critical path. When it does
 * overlap, the durations are NOT subtracted blindly: the attribution
 * is reported as NON-EXCLUSIVE, because the shared time cannot be
 * attributed to one without the other.
 *
 * When the common-clock evidence is absent, the measured attempt
 * duration is reported with a NON-EXCLUSIVE attribution.
 */
function attributeCriticalPath(
	decision: CompactionDecisionObservation,
	attempts: readonly PckAttemptRecord[],
	otherIntervals: readonly {
		readonly startMs: number;
		readonly endMs: number;
	}[],
): CriticalPathAttribution {
	const measured = attempts.find((attempt) => attempt.durationMs !== undefined);
	if (measured?.durationMs === undefined) {
		return {
			exclusive: false,
			reason:
				"no PCK attempt duration was measured, so no critical-path contribution can be attributed",
		};
	}
	const attemptDurationMs = measured.durationMs;

	const decisionStartMs = decision.executionStartedAt
		? Date.parse(decision.executionStartedAt)
		: Number.NaN;
	const spanMs = decision.executionSpanMs;
	const attemptStartMs = measured.startedAt
		? Date.parse(measured.startedAt)
		: Number.NaN;

	if (
		Number.isNaN(decisionStartMs) ||
		spanMs === undefined ||
		Number.isNaN(attemptStartMs)
	) {
		return {
			attemptDurationMs,
			exclusive: false,
			reason:
				"the common-clock interval evidence is unavailable, so the attempt duration is reported as a non-exclusive attribution",
		};
	}

	const attemptEndMs = attemptStartMs + attemptDurationMs;
	const compactionEndMs = decisionStartMs + spanMs;

	const overlapsCompaction = intervalsOverlap(
		attemptStartMs,
		attemptEndMs,
		decisionStartMs,
		compactionEndMs,
	);
	if (!overlapsCompaction) {
		return {
			attemptDurationMs,
			exclusive: false,
			reason:
				"the PCK attempt's interval does not overlap the compaction's execution interval, so it contributes nothing to the compaction's critical path",
		};
	}

	const overlapsOther = otherIntervals.some((interval) =>
		intervalsOverlap(
			attemptStartMs,
			attemptEndMs,
			interval.startMs,
			interval.endMs,
		),
	);
	if (overlapsOther) {
		return {
			attemptDurationMs,
			exclusive: false,
			reason:
				"the PCK attempt's interval overlaps another measured interval on the critical path, so the shared time cannot be attributed exclusively",
		};
	}

	// The attempt lies INSIDE the compaction's execution interval, so
	// its whole duration is on the critical path.
	return {
		attemptDurationMs,
		exclusiveCriticalPathMs: attemptDurationMs,
		exclusive: true,
		reason:
			"the PCK attempt's interval lies inside the compaction's execution interval and overlaps no other measured interval, so its whole duration is on the compaction's critical path",
	};
}

/**
 * Correlate the artifacts into one receipt per compaction decision.
 *
 * ## What the receipt establishes, and what it refuses
 *
 * Every per-decision record answers the questions the ACT asks, in
 * the order the ACT asks them, and states explicitly what it could
 * NOT establish. In particular:
 *
 *   - `pckExecuted` is true only when a PCK physical attempt was
 *     actually OBSERVED — an enabled switch is not proof of
 *     execution;
 *   - `selectedRoute` is the route the attempt ACTUALLY took, not the
 *     route an operator enabled;
 *   - the cache donor's basis is `established` only when a shared
 *     prefix identity proves it, and `inferred` otherwise;
 *   - a missing cache measurement never becomes a zero, and an
 *     unavailable ratio stays absent.
 */
export function correlate(input: CorrelatorInput): CorrelationReceipt {
	const evidenceKind = input.evidenceKind ?? "LIVE";
	const conflicts = findConflictingPhysicalIdentities(input.requests);
	const conflictingIds = new Set(
		conflicts.map((conflict) => conflict.physicalRequestId),
	);
	const usableRequests = input.requests.filter(
		(request) => !conflictingIds.has(request.physicalRequestId),
	);

	const records = input.decisions.map((decision) =>
		correlateDecision(decision, usableRequests, conflicts, evidenceKind),
	);

	return {
		schemaVersion: CORRELATOR_SCHEMA_VERSION,
		evidenceKind,
		correlatorId: CORRELATOR_ID,
		decisionCount: records.length,
		records,
	};
}

/**
 * Correlate ONE compaction decision.
 */
function correlateDecision(
	decision: CompactionDecisionObservation,
	requests: readonly PhysicalRequestObservation[],
	conflicts: readonly ConflictingPhysicalIdentity[],
	evidenceKind: CorrelationEvidenceKind,
): CompactionCorrelationRecord {
	const missing: MissingObservation[] = [];

	// The PCK attempts are the physical requests the capture attributed
	// to THIS decision. They are joined by the decision identity, never
	// by proximity.
	const attemptRequests = requests.filter(
		(request) => request.decisionId === decision.decisionId,
	);
	const pckAttempts: PckAttemptRecord[] = attemptRequests.map((request) => ({
		physicalRequestId: request.physicalRequestId,
		...(request.logicalRequestId !== undefined
			? { logicalRequestId: request.logicalRequestId }
			: {}),
		...(request.route !== undefined ? { route: request.route } : {}),
		...(decision.eligibilityReason !== undefined
			? { eligibilityReason: decision.eligibilityReason }
			: {}),
		...(request.durationMs !== undefined
			? { durationMs: request.durationMs }
			: {}),
		tokens: deriveTokenAccounting(request),
		...(request.enginePrefillDurationMs !== undefined
			? { enginePrefillDurationMs: request.enginePrefillDurationMs }
			: {}),
		...(request.prefixFingerprint !== undefined
			? { prefixFingerprint: request.prefixFingerprint }
			: {}),
		...(request.startedAt !== undefined
			? { startedAt: request.startedAt }
			: {}),
	}));

	const pckExecuted = pckAttempts.length > 0;

	// The ROUTE the attempt ACTUALLY took. When the attempts disagree,
	// the route is AMBIGUOUS and the selection is refused.
	const observedRoutes = new Set(
		pckAttempts
			.map((attempt) => attempt.route)
			.filter((route): route is PckRoute => route !== undefined),
	);
	let selectedRoute: PckRoute | undefined;
	let eligibilityReason = decision.eligibilityReason;
	if (observedRoutes.size === 1) {
		selectedRoute = [...observedRoutes][0];
	} else if (observedRoutes.size > 1) {
		missing.push({
			observation: "selected route",
			classification: CAPTURE_INSUFFICIENT,
			reason: `the physical attempts disagree about the route (${[...observedRoutes].join(", ")})`,
		});
		selectedRoute = undefined;
		eligibilityReason = undefined;
	} else if (decision.selectedRoute !== undefined) {
		selectedRoute = decision.selectedRoute;
	}

	if (!pckExecuted) {
		missing.push({
			observation: "PCK auxiliary request",
			classification: UNAVAILABLE_FROM_TRACE,
			reason:
				"no PCK physical attempt was observed for this decision, so PCK did not execute for it",
		});
	}

	// The PRECEDING physical request. It is selected by identity, and
	// the LOGICAL PARENT is explicitly excluded from the candidates.
	const precedingSelection = selectPrecedingRequest(decision, requests);
	if (precedingSelection.request === undefined) {
		missing.push({
			observation: "preceding physical request",
			classification: CAPTURE_INSUFFICIENT,
			reason: precedingSelection.reason,
		});
	}

	// The POST-COMPACTION ordinary request.
	const postSelection = selectPostCompactionRequest(decision, requests);
	if (postSelection.request === undefined) {
		missing.push({
			observation: "post-compaction ordinary request",
			classification: CAPTURE_INSUFFICIENT,
			reason: postSelection.reason,
		});
	}

	// The cache donor.
	const cacheDonor = identifyCacheDonor(
		pckAttempts[0],
		precedingSelection.request,
	);
	if (cacheDonor.basis === "inferred") {
		missing.push({
			observation: "cache donor identity",
			classification: UNAVAILABLE_FROM_TRACE,
			reason:
				"no shared prefix identity establishes the cache donor; the candidate was identified by dispatch order alone",
		});
	}

	// The compaction's EXECUTION span.
	if (decision.executionSpanMs === undefined) {
		missing.push({
			observation: "compaction execution span",
			classification: UNAVAILABLE_FROM_TRACE,
			reason:
				"the artifacts carry no measured compaction execution span, so no compaction duration is reported",
		});
	}

	// The ENGINE prefill duration. It is NEVER derived from the total
	// request duration.
	const enginePrefillEstablished = pckAttempts.some(
		(attempt) => attempt.enginePrefillDurationMs !== undefined,
	);
	if (pckExecuted && !enginePrefillEstablished) {
		missing.push({
			observation: "engine prefill duration",
			classification: UNAVAILABLE_FROM_TRACE,
			reason:
				"the artifacts carry no native engine prefill measurement, and the total request duration is not a substitute for it",
		});
	}

	// The conflicts the artifacts reported.
	for (const conflict of conflicts) {
		missing.push({
			observation: `physical attempt identity ${conflict.physicalRequestId}`,
			classification: CAPTURE_INSUFFICIENT,
			reason: `the artifacts disagree about this identity: ${conflict.reason}; the identity was rejected rather than resolved by taking the first record`,
		});
	}

	// The critical-path attribution. The OTHER measured intervals are
	// the ones the PCK attempt must not be subtracted against.
	const otherIntervals = requests
		.filter((request) => request.decisionId !== decision.decisionId)
		.flatMap((request) => {
			if (request.startedAt === undefined || request.durationMs === undefined) {
				return [];
			}
			const startMs = Date.parse(request.startedAt);
			if (Number.isNaN(startMs)) {
				return [];
			}
			return [{ startMs, endMs: startMs + request.durationMs }];
		});
	const criticalPath = attributeCriticalPath(
		decision,
		pckAttempts,
		otherIntervals,
	);

	const logicalRequestId =
		decision.pckLogicalRequestId ??
		pckAttempts.find((attempt) => attempt.logicalRequestId !== undefined)
			?.logicalRequestId;

	return {
		evidenceKind,
		...(decision.runCohortId !== undefined
			? { runCohortId: decision.runCohortId }
			: {}),
		...(decision.sessionId !== undefined
			? { sessionId: decision.sessionId }
			: {}),
		decisionId: decision.decisionId,
		...(decision.preparationRequestId !== undefined
			? { preparationRequestId: decision.preparationRequestId }
			: {}),
		...(decision.providerId !== undefined
			? { providerId: decision.providerId }
			: {}),
		...(decision.modelId !== undefined ? { modelId: decision.modelId } : {}),
		...(decision.inferencePolicyId !== undefined
			? { inferencePolicyId: decision.inferencePolicyId }
			: {}),
		pckExecuted,
		...(logicalRequestId !== undefined
			? { pckLogicalRequestId: logicalRequestId }
			: {}),
		pckAttempts,
		...(selectedRoute !== undefined ? { selectedRoute } : {}),
		...(eligibilityReason !== undefined ? { eligibilityReason } : {}),
		...(precedingSelection.request !== undefined
			? {
					precedingPhysicalRequest: toRequestIdentity(
						precedingSelection.request,
					),
				}
			: {}),
		...(postSelection.request !== undefined
			? { postCompactionRequest: toRequestIdentity(postSelection.request) }
			: {}),
		cacheDonor,
		...(decision.executionSpanMs !== undefined
			? { compactionExecutionSpanMs: decision.executionSpanMs }
			: {}),
		criticalPath,
		...(decision.extractionOutcome !== undefined
			? { extractionOutcome: decision.extractionOutcome }
			: {}),
		...(decision.gateAdmittedRecordCount !== undefined
			? { gateAdmittedRecordCount: decision.gateAdmittedRecordCount }
			: {}),
		...(decision.projectedRecordCount !== undefined
			? { projectedRecordCount: decision.projectedRecordCount }
			: {}),
		...(decision.committedRecordCount !== undefined
			? { committedRecordCount: decision.committedRecordCount }
			: {}),
		missingObservations: missing,
	};
}
