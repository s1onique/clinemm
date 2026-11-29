/**
 * ACT-CLINEMM-PCK-CORRELATED-CACHE-REUSE-LATENCY-DISCRIMINATOR-01
 *
 * The IDENTITY discipline of the correlator.
 *
 * ## The rules
 *
 * 1. A join is scoped by the identities that are POSITIVELY
 *    ESTABLISHED. A missing scope is NOT a wildcard: an observation
 *    that does not carry the decision's session is not silently
 *    accepted as being in it.
 * 2. Two observations that claim the same identity are either
 *    IDENTICAL (and collapse into one) or CONFLICTING (and the
 *    identity is rejected). A conflict is never resolved by taking the
 *    first record.
 * 3. A physical attempt identity is never synthesized from a logical
 *    identity and an attempt count.
 */

import type { PhysicalRequestObservation } from "./types";

/** The scope facts an observation carries. */
export interface ScopeFacts {
	readonly sessionId?: string;
	readonly runCohortId?: string;
}

/**
 * The verdict of comparing two scopes.
 *
 * `match` — every dimension established on both sides agrees.
 * `conflict` — a dimension established on both sides disagrees.
 * `unscoped` — a dimension is established on one side only, so the
 * join is not positively scoped.
 */
export type ScopeVerdict = "match" | "conflict" | "unscoped";

/**
 * Compare two scopes.
 *
 * A CONFLICT wins over an UNSCOPED verdict: a disagreement is a
 * stronger statement than an absence.
 */
export function compareScope(a: ScopeFacts, b: ScopeFacts): ScopeVerdict {
	const dimensions = ["sessionId", "runCohortId"] as const;
	let sharedAgreement = false;
	for (const dimension of dimensions) {
		const left = a[dimension];
		const right = b[dimension];
		if (left !== undefined && right !== undefined) {
			if (left !== right) {
				// The scopes DISAGREE: the join is refused.
				return "conflict";
			}
			// The scopes agree on a dimension both of them establish.
			sharedAgreement = true;
			continue;
		}
		if (right !== undefined && left === undefined) {
			// The observation establishes a dimension the decision does
			// not, so the join is not positively scoped.
			return "unscoped";
		}
	}
	// A join needs at least one dimension that BOTH sides establish: an
	// observation that shares no established scope with the decision is
	// not positively scoped, and a missing scope is not a wildcard.
	return sharedAgreement ? "match" : "unscoped";
}

/**
 * Whether the scope is entirely ABSENT.
 */
export function scopeIsAbsent(scope: ScopeFacts): boolean {
	return scope.sessionId === undefined && scope.runCohortId === undefined;
}

/**
 * A physical request identity that the artifacts disagree about.
 */
export interface ConflictingPhysicalIdentity {
	readonly physicalRequestId: string;
	readonly reason: string;
}

/**
 * The canonical signature of an observation.
 *
 * Two observations with the SAME signature are the SAME observation:
 * they collapse into one. Two observations with the same identity and
 * DIFFERENT signatures conflict.
 */
function observationSignature(request: PhysicalRequestObservation): string {
	return JSON.stringify([
		request.identityBoundary,
		request.logicalRequestId ?? null,
		request.preparationRequestId ?? null,
		request.sessionId ?? null,
		request.runCohortId ?? null,
		request.providerId ?? null,
		request.modelId ?? null,
		request.decisionId ?? null,
		request.route ?? null,
		request.startedAt ?? null,
		request.capturedAt ?? null,
		request.observedAt ?? null,
		request.durationMs ?? null,
		request.inputTokens ?? null,
		request.cacheReadTokens ?? null,
		request.cacheWriteTokens ?? null,
		request.physicalAttemptCount ?? null,
	]);
}

/**
 * Describe WHY two observations of one identity disagree.
 */
function describeConflict(
	bucket: readonly PhysicalRequestObservation[],
): string {
	const first = bucket[0];
	for (const other of bucket.slice(1)) {
		if (other.sessionId !== first.sessionId) {
			return `the identity appears in two sessions (${first.sessionId ?? "unknown"} and ${other.sessionId ?? "unknown"})`;
		}
		if (other.runCohortId !== first.runCohortId) {
			return `the identity appears in two run cohorts (${first.runCohortId ?? "unknown"} and ${other.runCohortId ?? "unknown"})`;
		}
	}
	return "the same identity is described by observations that disagree about its token accounting, timing or logical-request identity";
}

/**
 * Collapse IDENTICAL observations and report the CONFLICTING ones.
 *
 * The result carries the surviving observations and the identities
 * that were rejected because the artifacts disagreed about them.
 */
export function reconcileObservations(
	requests: readonly PhysicalRequestObservation[],
): {
	readonly observations: PhysicalRequestObservation[];
	readonly conflicts: ConflictingPhysicalIdentity[];
	readonly collapsedDuplicateCount: number;
} {
	const byIdentity = new Map<string, PhysicalRequestObservation[]>();
	for (const request of requests) {
		const bucket = byIdentity.get(request.physicalRequestId);
		if (bucket === undefined) {
			byIdentity.set(request.physicalRequestId, [request]);
		} else {
			bucket.push(request);
		}
	}

	const observations: PhysicalRequestObservation[] = [];
	const conflicts: ConflictingPhysicalIdentity[] = [];
	let collapsedDuplicateCount = 0;

	for (const [physicalRequestId, bucket] of byIdentity) {
		if (bucket.length === 1) {
			observations.push(bucket[0]);
			continue;
		}
		const signatures = new Set(bucket.map(observationSignature));
		if (signatures.size === 1) {
			// The observations are IDENTICAL: they are one observation
			// seen twice, not two attempts.
			observations.push(bucket[0]);
			collapsedDuplicateCount += bucket.length - 1;
			continue;
		}
		conflicts.push({
			physicalRequestId,
			reason: describeConflict(bucket),
		});
	}

	return { observations, conflicts, collapsedDuplicateCount };
}

/**
 * Find the physical identities the artifacts CONFLICT about.
 *
 * Kept as a separate entry point because the qualification suite
 * exercises it directly.
 */
export function findConflictingPhysicalIdentities(
	requests: readonly PhysicalRequestObservation[],
): ConflictingPhysicalIdentity[] {
	return reconcileObservations(requests).conflicts;
}
