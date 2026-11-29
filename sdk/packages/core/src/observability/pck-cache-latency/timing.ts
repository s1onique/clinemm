/**
 * ACT-CLINEMM-PCK-CORRELATED-CACHE-REUSE-LATENCY-DISCRIMINATOR-01
 *
 * The TIMING attribution of a PCK attempt.
 *
 * ## The conservatism
 *
 * The attribution is deliberately minimal and NEVER exclusive:
 *
 *   - the MEASURED attempt duration is reported as measured;
 *   - the MEASURED compaction execution span is reported as measured;
 *   - the INTERSECTION of the two intervals is reported only when BOTH
 *     boundaries are established, and it is an intersection, not an
 *     attribution;
 *   - an interval OVERLAP never establishes that the shared time
 *     belongs to one participant, so no exclusive contribution is ever
 *     claimed.
 *
 * There is no dependency graph and no critical-path subsystem here:
 * the artifacts do not establish one.
 */

import type {
	CompactionDecisionObservation,
	CriticalPathAttribution,
	PckAttemptRecord,
} from "./types";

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
 * Attribute the PCK attempts' measured durations.
 */
export function attributeCriticalPath(
	decision: CompactionDecisionObservation,
	attempts: readonly PckAttemptRecord[],
): CriticalPathAttribution {
	const measuredDurations = attempts
		.map((attempt) => attempt.durationMs)
		.filter((duration): duration is number => duration !== undefined);

	if (measuredDurations.length === 0) {
		return {
			exclusive: false,
			reason:
				"no PCK attempt duration was measured, so no timing contribution can be attributed",
		};
	}

	// The LARGEST measured single-attempt duration is reported, so the
	// attribution never understates one attempt's own cost.
	const attemptDurationMs = Math.max(...measuredDurations);
	const measuredAttemptCount = measuredDurations.length;
	const compactionExecutionSpanMs = decision.executionSpanMs;

	const decisionStartMs = instantMs(decision.executionStartedAt);
	const spanMs = decision.executionSpanMs;

	// The attempt's DISPATCH instant. It is absent whenever the
	// artifact established only a capture instant, which is NOT a
	// dispatch instant.
	const dispatchCandidates = attempts
		.map((attempt) => instantMs(attempt.startedAt))
		.filter((value) => !Number.isNaN(value));

	if (
		Number.isNaN(decisionStartMs) ||
		spanMs === undefined ||
		dispatchCandidates.length === 0
	) {
		return {
			attemptDurationMs,
			...(compactionExecutionSpanMs !== undefined
				? { compactionExecutionSpanMs }
				: {}),
			exclusive: false,
			reason:
				"the common-clock interval evidence is unavailable (no established dispatch instant for the attempt, or no measured compaction execution span), so the measured attempt duration is reported as a NON-EXCLUSIVE attribution",
		};
	}

	const attemptStartMs = Math.min(...dispatchCandidates);
	const attemptEndMs = attemptStartMs + attemptDurationMs;
	const compactionEndMs = decisionStartMs + spanMs;

	const overlapStartMs = Math.max(attemptStartMs, decisionStartMs);
	const overlapEndMs = Math.min(attemptEndMs, compactionEndMs);
	const intervalOverlapMs = Math.max(0, overlapEndMs - overlapStartMs);

	return {
		attemptDurationMs,
		...(compactionExecutionSpanMs !== undefined
			? { compactionExecutionSpanMs }
			: {}),
		intervalOverlapMs,
		exclusive: false,
		reason: `the PCK attempt's measured duration is ${attemptDurationMs} ms and its interval intersects the compaction's measured execution interval by ${intervalOverlapMs} ms; the intersection is a SHARED measurement and is NOT attributed exclusively to either participant (${measuredAttemptCount} attempt(s) carried a measured duration)`,
	};
}
