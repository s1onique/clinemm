/**
 * ACT-CLINEMM-PCK-CORRELATED-CACHE-REUSE-LATENCY-DISCRIMINATOR-01
 *
 * The ATTEMPT POPULATION, conserved.
 *
 * Three quantities are kept apart, because collapsing them is how a
 * partial capture becomes an invented fact:
 *
 *   1. the cardinality the capture DECLARED;
 *   2. the number of UNIQUE attempts actually OBSERVED;
 *   3. the coverage the observation does NOT establish.
 *
 * A missing attempt is never invented: the gap is reported as a gap.
 */

import type { AttemptPopulation } from "./types";

/** The attempt facts the population is computed from. */
export interface AttemptPopulationInput {
	/** The attempt's identity. */
	readonly physicalRequestId: string;
	/** The cardinality the capture declared for the request, if any. */
	readonly declaredAttemptCount?: number;
}

/**
 * Compute the attempt population.
 */
export function computeAttemptPopulation(
	attempts: readonly AttemptPopulationInput[],
): AttemptPopulation {
	const observedUniqueAttemptCount = new Set(
		attempts.map((attempt) => attempt.physicalRequestId),
	).size;

	const declared = attempts
		.map((attempt) => attempt.declaredAttemptCount)
		.filter((count): count is number => count !== undefined);
	const declaredAttemptCount =
		declared.length > 0 ? Math.max(...declared) : undefined;

	if (declaredAttemptCount === undefined) {
		return {
			observedUniqueAttemptCount,
			coverageComplete: true,
			note: `the artifacts declared no attempt cardinality, so ${observedUniqueAttemptCount} unique attempt(s) were observed and no coverage gap is established`,
		};
	}

	const missingAttemptCount = Math.max(
		0,
		declaredAttemptCount - observedUniqueAttemptCount,
	);
	const coverageComplete = missingAttemptCount === 0;
	return {
		declaredAttemptCount,
		observedUniqueAttemptCount,
		missingAttemptCount,
		coverageComplete,
		note: coverageComplete
			? `the declared cardinality (${declaredAttemptCount}) is covered by the ${observedUniqueAttemptCount} observed unique attempt(s)`
			: `the capture DECLARED ${declaredAttemptCount} physical attempt(s) but only ${observedUniqueAttemptCount} unique attempt(s) were observed; ${missingAttemptCount} attempt(s) are unobserved and were not invented`,
	};
}
