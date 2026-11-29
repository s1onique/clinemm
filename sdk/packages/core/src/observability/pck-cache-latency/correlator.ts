/**
 * ACT-CLINEMM-PCK-CORRELATED-CACHE-REUSE-LATENCY-DISCRIMINATOR-01
 *
 * The OFFLINE correlator that joins the EXISTING production capture
 * artifacts into one per-decision correlation receipt.
 *
 * ## What it consumes
 *
 * The observations the EXISTING instrumentation already writes: the
 * PCK prefix capture, the provider usage-observability capture and the
 * Round C latency trace. Nothing new is captured. This module is an
 * ANALYZER, not a capture subsystem, and it is not imported by
 * production code.
 *
 * ## The distinctions it preserves
 *
 *   1. the LOGICAL PARENT request being prepared
 *      (`preparationRequestId`) — NOT automatically the cache donor;
 *   2. the ACTUAL PHYSICAL request executed BEFORE compaction;
 *   3. the PCK LOGICAL request identity and its PHYSICAL attempts;
 *   4. the COMPACTION decision and its execution span;
 *   5. the ORDINARY request dispatched AFTER compaction.
 *
 * ## The refusal discipline
 *
 * A missing measurement is never a zero, an ambiguous join is never
 * resolved by taking the first match, an unavailable ratio is absent
 * rather than defaulted, and the ABSENCE of an observation is never
 * reported as evidence of non-execution.
 */

import {
	type ConflictingPhysicalIdentity,
	compareScope,
	reconcileObservations,
	scopeIsAbsent,
} from "./identity";
import { computeAttemptPopulation } from "./population";
import { attributeCriticalPath } from "./timing";
import { deriveTokenAccounting } from "./token-accounting";
import {
	CAPTURE_INSUFFICIENT,
	type CacheDonorRecord,
	type CompactionCorrelationRecord,
	type CompactionDecisionObservation,
	type CorrelationEvidenceKind,
	type CorrelationReceipt,
	type InputQualification,
	type MissingObservation,
	type PckAttemptRecord,
	type PckExecutionStatus,
	type PckRoute,
	type PhysicalRequestObservation,
	type RequestIdentity,
	UNAVAILABLE_FROM_TRACE,
} from "./types";

/** The correlator's own identity, bound into every receipt. */
export const CORRELATOR_ID = "pck-cache-latency-correlator/2" as const;

/** The receipt schema version. */
export const CORRELATOR_SCHEMA_VERSION = 2 as const;

export { deriveTokenAccounting } from "./token-accounting";

/**
 * Project a physical request into the receipt's identity shape.
 */
export function toRequestIdentity(
	request: PhysicalRequestObservation,
): RequestIdentity {
	return {
		physicalRequestId: request.physicalRequestId,
		identityBoundary: request.identityBoundary,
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
 */
export interface CorrelatorInput {
	/** The compaction decisions the artifacts describe. */
	readonly decisions: readonly CompactionDecisionObservation[];
	/** The physical provider requests the artifacts describe. */
	readonly requests: readonly PhysicalRequestObservation[];
	/**
	 * The evidence kind of the bundle.
	 *
	 * The SAFE DEFAULT is UNVERIFIED: a bundle is LIVE only when the
	 * operator established a source-bound capture receipt for it.
	 */
	readonly evidenceKind?: CorrelationEvidenceKind;
	/** The qualification of the input bundle. */
	readonly qualification?: InputQualification;
}

/**
 * The DEFAULT qualification of a bundle that carried no provenance.
 */
function defaultQualification(
	evidenceKind: CorrelationEvidenceKind,
): InputQualification {
	return {
		evidenceKind,
		complete: false,
		provenance: "none",
		reasons: [
			"no operator input manifest was supplied, so the bundle's provenance is not established and the bundle is not classified LIVE",
		],
		loaderFailureCount: 0,
		loaderFailureReasons: [],
	};
}

/**
 * Parse an instant into milliseconds, or return NaN.
 */
function instantMs(value: string | undefined): number {
	if (value === undefined) {
		return Number.NaN;
	}
	const parsed = Date.parse(value);
	return Number.isNaN(parsed) ? Number.NaN : parsed;
}

/**
 * The RESULT of selecting a related ordinary request.
 */
interface Selection {
	readonly request?: PhysicalRequestObservation;
	readonly reason: string;
}

/**
 * Whether an observation is in the decision's POSITIVELY ESTABLISHED
 * scope.
 *
 * A missing scope is NOT a wildcard: an observation that does not
 * carry the decision's session is not silently accepted as being in
 * it.
 */
function scopeVerdict(
	decision: CompactionDecisionObservation,
	request: PhysicalRequestObservation,
): "match" | "conflict" | "unscoped" {
	return compareScope(
		{
			...(decision.sessionId !== undefined
				? { sessionId: decision.sessionId }
				: {}),
			...(decision.runCohortId !== undefined
				? { runCohortId: decision.runCohortId }
				: {}),
		},
		{
			...(request.sessionId !== undefined
				? { sessionId: request.sessionId }
				: {}),
			...(request.runCohortId !== undefined
				? { runCohortId: request.runCohortId }
				: {}),
		},
	);
}

/**
 * Select the ordinary request that executed BEFORE the compaction.
 *
 * A candidate must
 *
 *   - be an ORDINARY request;
 *   - be in the decision's positively established scope;
 *   - carry a preparation identity DIFFERENT from the decision's own
 *     preparation identity — that identity is the LOGICAL PARENT, and
 *     the parent is not automatically the donor; and
 *   - have been DISPATCHED before the compaction's execution started.
 *
 * When the candidates disagree — several equally-plausible requests —
 * the selection is REFUSED rather than resolved by taking the first.
 */
function selectPrecedingRequest(
	decision: CompactionDecisionObservation,
	requests: readonly PhysicalRequestObservation[],
): Selection {
	const ordinary = requests.filter(
		(request) =>
			request.purpose === "ordinary" && request.purpose !== undefined,
	);
	const scoped = ordinary.filter(
		(request) => scopeVerdict(decision, request) === "match",
	);
	const distinctFromParent = scoped.filter(
		(request) =>
			decision.preparationRequestId === undefined ||
			request.preparationRequestId !== decision.preparationRequestId,
	);

	const decisionStartMs = instantMs(
		decision.executionStartedAt ?? decision.observedAt,
	);
	if (Number.isNaN(decisionStartMs)) {
		return {
			reason:
				"the decision carries no established instant, so no request can be placed before it",
		};
	}

	const dispatchedBefore = distinctFromParent.filter((request) => {
		const requestStartMs = instantMs(request.startedAt);
		if (Number.isNaN(requestStartMs)) {
			return false;
		}
		return requestStartMs < decisionStartMs;
	});

	if (dispatchedBefore.length === 0) {
		return {
			reason:
				"no ordinary physical request in the decision's scope was dispatched before the compaction's execution with a distinct preparation identity",
		};
	}

	const sorted = [...dispatchedBefore].sort(
		(a, b) => instantMs(a.startedAt) - instantMs(b.startedAt),
	);
	const latest = sorted[sorted.length - 1];
	const latestMs = instantMs(latest.startedAt);
	const tied = sorted.filter(
		(request) => instantMs(request.startedAt) === latestMs,
	);
	if (tied.length > 1) {
		return {
			reason: `the preceding physical request is ambiguous: ${tied.length} candidates share the same dispatch instant`,
		};
	}
	return {
		request: latest,
		reason:
			"the latest ordinary physical request in the decision's scope dispatched before the compaction's execution, with a preparation identity distinct from the logical parent",
	};
}

/**
 * Select the ORDINARY request dispatched AFTER the compaction.
 *
 * It must carry the decision's preparation identity — the logical
 * parent, dispatched for real once the compaction had rewritten the
 * transcript — AND it must have been dispatched AFTER the compaction's
 * execution ENDED. The preparation association alone is not enough: a
 * parent dispatched BEFORE the compaction is not a post-compaction
 * dispatch.
 *
 * The post-compaction request is NEVER a cache donor: it runs after
 * the reuse it would explain.
 */
function selectPostCompactionRequest(
	decision: CompactionDecisionObservation,
	requests: readonly PhysicalRequestObservation[],
): Selection {
	if (decision.preparationRequestId === undefined) {
		return {
			reason:
				"the decision carries no preparation identity, so the post-compaction dispatch cannot be identified",
		};
	}
	const candidates = requests.filter(
		(request) =>
			request.purpose === "ordinary" &&
			scopeVerdict(decision, request) === "match" &&
			request.preparationRequestId === decision.preparationRequestId,
	);
	if (candidates.length === 0) {
		return {
			reason:
				"no ordinary physical request in the decision's scope carries the decision's preparation identity",
		};
	}
	const decisionStartMs = instantMs(decision.executionStartedAt);
	const spanMs = decision.executionSpanMs;
	if (Number.isNaN(decisionStartMs) || spanMs === undefined) {
		return {
			reason:
				"the compaction's execution interval is unavailable, so the post-compaction CHRONOLOGY cannot be established and the preparation association alone is not accepted",
		};
	}
	const compactionEndMs = decisionStartMs + spanMs;
	const dispatchedAfter = candidates.filter((request) => {
		const requestStartMs = instantMs(request.startedAt);
		if (Number.isNaN(requestStartMs)) {
			return false;
		}
		return requestStartMs >= compactionEndMs;
	});
	if (dispatchedAfter.length === 0) {
		return {
			reason:
				"no ordinary physical request carrying the decision's preparation identity was dispatched after the compaction's execution ended",
		};
	}
	if (dispatchedAfter.length > 1) {
		return {
			reason: `the post-compaction dispatch is ambiguous: ${dispatchedAfter.length} physical requests carry the decision's preparation identity after the compaction`,
		};
	}
	return {
		request: dispatchedAfter[0],
		reason:
			"the ordinary physical request carrying the decision's preparation identity and dispatched after the compaction's execution ended",
	};
}

/**
 * Identify the cache DONOR for a PCK attempt's reuse.
 *
 * ## The rule
 *
 * A matching PREFIX fingerprint establishes PREFIX COMPATIBILITY only:
 * it says that two requests belong to the same cache domain, not that
 * one of them populated the other's cache. The donor is therefore only
 * ever INFERRED (by dispatch order) or UNAVAILABLE here, unless
 * native engine evidence establishes it — which no artifact in this
 * bundle provides.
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
			basis: "inferred",
			reason:
				"the PCK attempt and the preceding physical request share one prefix fingerprint, which establishes PREFIX COMPATIBILITY only; no native engine evidence establishes the cache donor",
		};
	}
	return {
		request: toRequestIdentity(preceding),
		basis: "inferred",
		reason:
			"the preceding physical request was identified by dispatch order only; no native engine evidence establishes that it is the cache donor",
	};
}

/**
 * Correlate the artifacts into one receipt per compaction decision.
 *
 * ## What the receipt establishes, and what it refuses
 *
 * Every per-decision record states explicitly what it could NOT
 * establish. In particular:
 *
 *   - `pckExecutionStatus` is `observed` only when a PCK physical
 *     attempt was actually OBSERVED — an enabled switch is not proof
 *     of execution, and the absence of an observation is not proof of
 *     non-execution;
 *   - `selectedRoute` is the route the attempt ACTUALLY took;
 *   - the cache donor's basis is never `established` without native
 *     engine evidence;
 *   - a missing cache measurement never becomes a zero, and an
 *     unavailable ratio stays absent.
 */
export function correlate(input: CorrelatorInput): CorrelationReceipt {
	const evidenceKind: CorrelationEvidenceKind =
		input.evidenceKind ?? "UNVERIFIED";

	const reconciled = reconcileObservations(input.requests);
	const conflicts: ConflictingPhysicalIdentity[] = [...reconciled.conflicts];

	// The DECISION identities are reconciled too: two observations of
	// one decision that disagree about its scope are a conflict, not a
	// silent merge.
	const decisionsById = new Map<string, CompactionDecisionObservation[]>();
	for (const decision of input.decisions) {
		const bucket = decisionsById.get(decision.decisionId);
		if (bucket === undefined) {
			decisionsById.set(decision.decisionId, [decision]);
		} else {
			bucket.push(decision);
		}
	}
	const decisions: CompactionDecisionObservation[] = [];
	for (const [decisionId, bucket] of decisionsById) {
		const first = bucket[0];
		const conflicting = bucket.some(
			(other) =>
				other.sessionId !== first.sessionId ||
				other.runCohortId !== first.runCohortId,
		);
		if (conflicting) {
			conflicts.push({
				physicalRequestId: decisionId,
				reason:
					"the same decision identity is described by observations that disagree about its session or run cohort",
			});
			continue;
		}
		decisions.push(first);
	}

	const records = decisions.map((decision) =>
		correlateDecision(
			decision,
			reconciled.observations,
			conflicts,
			evidenceKind,
		),
	);

	const qualification =
		input.qualification ?? defaultQualification(evidenceKind);

	return {
		schemaVersion: CORRELATOR_SCHEMA_VERSION,
		evidenceKind,
		correlatorId: CORRELATOR_ID,
		decisionCount: records.length,
		inputQualification: qualification,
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
	// to THIS decision. They are joined by the decision identity and
	// scoped by the identities that are POSITIVELY established.
	const attemptCandidates = requests.filter(
		(request) => request.decisionId === decision.decisionId,
	);
	const attemptRequests: PhysicalRequestObservation[] = [];
	for (const candidate of attemptCandidates) {
		const verdict = scopeVerdict(decision, candidate);
		if (verdict === "conflict") {
			missing.push({
				observation: `PCK physical attempt ${candidate.physicalRequestId}`,
				classification: CAPTURE_INSUFFICIENT,
				reason:
					"the attempt's session or run cohort contradicts the decision's scope, so it was not associated with this decision",
			});
			continue;
		}
		if (
			verdict === "unscoped" &&
			!scopeIsAbsent({
				...(decision.sessionId !== undefined
					? { sessionId: decision.sessionId }
					: {}),
				...(decision.runCohortId !== undefined
					? { runCohortId: decision.runCohortId }
					: {}),
			})
		) {
			missing.push({
				observation: `PCK physical attempt ${candidate.physicalRequestId}`,
				classification: CAPTURE_INSUFFICIENT,
				reason:
					"the attempt does not carry the decision's established scope, so the join is not positively scoped and a missing scope is not treated as a wildcard",
			});
			continue;
		}
		attemptRequests.push(candidate);
	}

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

	const pckExecutionStatus: PckExecutionStatus =
		pckAttempts.length > 0 ? "observed" : "unavailable";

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

	if (pckExecutionStatus === "unavailable") {
		missing.push({
			observation: "PCK auxiliary request",
			classification: UNAVAILABLE_FROM_TRACE,
			reason:
				"no PCK physical attempt was OBSERVED for this decision; the absence of an observation is not evidence that PCK did not execute",
		});
	}

	// The ATTEMPT POPULATION, conserved.
	const attemptPopulation = computeAttemptPopulation(
		pckAttempts.map((attempt) => {
			const source = attemptRequests.find(
				(request) => request.physicalRequestId === attempt.physicalRequestId,
			);
			return {
				physicalRequestId: attempt.physicalRequestId,
				...(source?.physicalAttemptCount !== undefined
					? { declaredAttemptCount: source.physicalAttemptCount }
					: {}),
			};
		}),
	);
	if (!attemptPopulation.coverageComplete) {
		missing.push({
			observation: "PCK physical attempt coverage",
			classification: CAPTURE_INSUFFICIENT,
			reason: attemptPopulation.note,
		});
	}

	// The PRECEDING physical request.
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
	if (cacheDonor.basis !== "established") {
		missing.push({
			observation: "cache donor identity",
			classification: UNAVAILABLE_FROM_TRACE,
			reason:
				"no native engine evidence establishes the cache donor; a matching prefix fingerprint establishes prefix compatibility only",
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
	if (pckExecutionStatus === "observed" && !enginePrefillEstablished) {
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
			observation: `identity ${conflict.physicalRequestId}`,
			classification: CAPTURE_INSUFFICIENT,
			reason: `the artifacts disagree about this identity: ${conflict.reason}; the identity was rejected rather than resolved by taking the first record`,
		});
	}

	const criticalPath = attributeCriticalPath(decision, pckAttempts);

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
		compactionExecutionStatus: decision.executionStatus,
		pckExecutionStatus,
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
		attemptPopulation,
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
