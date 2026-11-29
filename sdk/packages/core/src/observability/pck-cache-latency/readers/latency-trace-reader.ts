/**
 * ACT-CLINEMM-PCK-CORRELATED-CACHE-REUSE-LATENCY-DISCRIMINATOR-01
 *
 * The reader of the Round C latency trace.
 *
 * ## The three things the trace establishes here
 *
 *   1. the COMPACTION EXECUTION span, keyed by the DECISION identity
 *      the trace's metadata carries;
 *   2. the COMPACTION DECISION point — an eligibility evaluation that
 *      carries the policy's `shouldCompact` answer, so an ineligible
 *      decision is distinguishable from an unobserved one;
 *   3. the PROVIDER DISPATCH join — the LOGICAL model-request identity
 *      to the PREPARATION identity it was dispatched for, to its
 *      dispatch instant and to the duration measured at its TERMINAL
 *      boundary.
 */

import { readFileSync } from "node:fs";

/** One recorded boundary crossing. */
export interface LatencyTraceEvent {
	readonly boundary?: string;
	readonly phase?: string;
	readonly monotonicMs?: number;
	readonly wallClockIso?: string;
	readonly durationMs?: number;
	readonly metadata?: Record<string, unknown>;
}

/** The Round C latency trace artifact. */
export interface LatencyTraceArtifact {
	readonly sessionId?: string;
	readonly events?: readonly LatencyTraceEvent[];
}

/** The result of reading the latency trace. */
export interface LatencyTraceReadResult {
	readonly trace?: LatencyTraceArtifact;
	readonly failures: readonly string[];
	readonly present: boolean;
}

/** A compaction EXECUTION span recovered from the latency trace. */
export interface CompactionSpan {
	readonly durationMs: number;
	readonly startedAt: string;
}

/** A compaction DECISION point recovered from the latency trace. */
export interface DecisionPoint {
	readonly decisionId: string;
	readonly shouldCompact?: boolean;
	readonly observedAt?: string;
}

/** The provider dispatch join recovered from the latency trace. */
export interface ProviderDispatch {
	readonly logicalRequestId: string;
	readonly preparationRequestId?: string;
	/** The instant the request was DISPATCHED. */
	readonly startedAt?: string;
	/** The instant the provider round trip TERMINATED. */
	readonly completedAt?: string;
	/** The provider round-trip duration, measured at its terminal boundary. */
	readonly durationMs?: number;
}

/**
 * Read the Round C latency trace artifact.
 */
export function readLatencyTrace(
	file: string | undefined,
): LatencyTraceReadResult {
	if (file === undefined) {
		return { failures: [], present: false };
	}
	try {
		return {
			trace: JSON.parse(readFileSync(file, "utf8")) as LatencyTraceArtifact,
			failures: [],
			present: true,
		};
	} catch {
		return {
			failures: [`the latency trace is not readable at ${file}`],
			present: false,
		};
	}
}

/**
 * Read a string out of an event's metadata.
 */
function metadataString(
	event: LatencyTraceEvent,
	field: string,
): string | undefined {
	const value = event.metadata?.[field];
	return typeof value === "string" ? value : undefined;
}

/**
 * Collect the compaction EXECUTION spans.
 *
 * The `compaction` boundary is a SPAN: it is entered when the
 * compaction work starts and left when it terminates. The
 * `compaction_decision` boundary is a POINT observation and carries no
 * duration, so it is never read as one.
 */
export function collectCompactionSpans(
	trace: LatencyTraceArtifact | undefined,
): Map<string, CompactionSpan> {
	const spans = new Map<string, CompactionSpan>();
	if (trace?.events === undefined) {
		return spans;
	}
	const open = new Map<string, { startedAt: string }>();
	for (const event of trace.events) {
		if (event.boundary !== "compaction") {
			continue;
		}
		const decisionId = metadataString(event, "decisionId");
		if (decisionId === undefined) {
			continue;
		}
		if (event.phase === "start") {
			if (event.wallClockIso !== undefined) {
				open.set(decisionId, { startedAt: event.wallClockIso });
			}
			continue;
		}
		const started = open.get(decisionId);
		if (started === undefined) {
			continue;
		}
		open.delete(decisionId);
		const durationMs =
			event.durationMs ??
			(typeof event.metadata?.durationMs === "number"
				? event.metadata.durationMs
				: undefined);
		if (durationMs === undefined) {
			continue;
		}
		spans.set(decisionId, { durationMs, startedAt: started.startedAt });
	}
	return spans;
}

/**
 * Collect the compaction DECISION points.
 *
 * The decision point is recorded for EVERY eligibility evaluation, so
 * its presence with `shouldCompact === false` establishes that the
 * policy evaluated the decision and did not compact — which is
 * materially different from having no observation at all.
 */
export function collectDecisionPoints(
	trace: LatencyTraceArtifact | undefined,
): Map<string, DecisionPoint> {
	const points = new Map<string, DecisionPoint>();
	if (trace?.events === undefined) {
		return points;
	}
	for (const event of trace.events) {
		if (event.boundary !== "compaction_decision") {
			continue;
		}
		const decisionId = metadataString(event, "decisionId");
		if (decisionId === undefined) {
			continue;
		}
		const shouldCompact =
			typeof event.metadata?.shouldCompact === "boolean"
				? event.metadata.shouldCompact
				: undefined;
		points.set(decisionId, {
			decisionId,
			...(shouldCompact !== undefined ? { shouldCompact } : {}),
			...(event.wallClockIso !== undefined
				? { observedAt: event.wallClockIso }
				: {}),
		});
	}
	return points;
}

/**
 * Collect the provider dispatch joins.
 *
 * The key is the LOGICAL model-request identity. The dispatch instant
 * comes from the `provider_submitted` START event — the instant the
 * provider's `stream()` was invoked — and the duration comes from the
 * provider span's TERMINAL event, corroborated by the
 * `provider_completed` boundary.
 */
export function collectProviderDispatches(
	trace: LatencyTraceArtifact | undefined,
): Map<string, ProviderDispatch> {
	const dispatches = new Map<string, ProviderDispatch>();
	if (trace?.events === undefined) {
		return dispatches;
	}
	for (const event of trace.events) {
		if (
			event.boundary !== "provider_submitted" &&
			event.boundary !== "provider_completed"
		) {
			continue;
		}
		const logicalRequestId = metadataString(event, "modelRequestId");
		if (logicalRequestId === undefined) {
			continue;
		}
		const preparationRequestId = metadataString(event, "preparationRequestId");
		const existing = dispatches.get(logicalRequestId) ?? {
			logicalRequestId,
		};
		let startedAt = existing.startedAt;
		let completedAt = existing.completedAt;
		let durationMs = existing.durationMs;

		if (event.boundary === "provider_submitted") {
			if (event.phase === "start") {
				startedAt = event.wallClockIso ?? startedAt;
			} else {
				durationMs = event.durationMs ?? durationMs;
				completedAt = event.wallClockIso ?? completedAt;
			}
		} else if (event.phase === "end") {
			completedAt = event.wallClockIso ?? completedAt;
			// The terminal boundary's own measurement wins when it is a
			// real measurement; the provider span's end duration is the
			// fallback.
			if (
				event.durationMs !== undefined &&
				event.durationMs > 0 &&
				durationMs === undefined
			) {
				durationMs = event.durationMs;
			}
		}

		dispatches.set(logicalRequestId, {
			logicalRequestId,
			...(preparationRequestId !== undefined
				? { preparationRequestId }
				: existing.preparationRequestId !== undefined
					? { preparationRequestId: existing.preparationRequestId }
					: {}),
			...(startedAt !== undefined ? { startedAt } : {}),
			...(completedAt !== undefined ? { completedAt } : {}),
			...(durationMs !== undefined ? { durationMs } : {}),
		});
	}
	return dispatches;
}
