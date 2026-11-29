/**
 * ACT-CLINEMM-PCK-CORRELATED-CACHE-REUSE-LATENCY-DISCRIMINATOR-01
 *
 * The loader that turns the EXISTING capture artifacts into the
 * correlator's normalized input.
 *
 * ## What it reads
 *
 *   - the PCK prefix capture (`pck-prefix-capture.jsonl`), which carries
 *     the DECISION identity of a PCK attempt and the attempt's route;
 *   - the provider usage-observability capture (one JSON file per
 *     observation), which carries the provider's own token accounting;
 *   - the Round C latency trace artifact, which carries the compaction
 *     EXECUTION span, the DECISION point and the provider dispatch
 *     join.
 *
 * ## What it does NOT do
 *
 * It captures nothing, installs no probe, modifies no production
 * behaviour and reaches no network. It READS files the operator already
 * has, and it PRESERVES every read and parse failure so the receipt
 * can report an incomplete bundle instead of a quiet one.
 *
 * ## The population it builds
 *
 * The decision population comes from the artifacts that actually
 * describe a decision: the latency trace's EXECUTION spans and its
 * DECISION points, plus the PCK capture's decision identities. A
 * compaction that ran is a decision even when no PCK observation
 * exists for it.
 */

import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
	type ConflictingPhysicalIdentity,
	reconcileObservations,
} from "./identity";
import {
	collectCompactionSpans,
	collectDecisionPoints,
	collectProviderDispatches,
	readLatencyTrace,
} from "./readers/latency-trace-reader";
import { readPckCapture } from "./readers/pck-capture-reader";
import { readUsageObservability } from "./readers/usage-capture-reader";
import type {
	CompactionDecisionObservation,
	CompactionExecutionStatus,
	PhysicalRequestObservation,
	TokenAccountingScope,
} from "./types";

/**
 * The token-accounting SEMANTICS the normalized usage establishes.
 *
 * The AI SDK's normalized usage and ClineMM's final normalized usage
 * report an input count that INCLUDES the cached counters: the
 * Anthropic adapter sums the disjoint counters
 * (`inputTokens.total = input_tokens + cacheCreation + cacheRead`), and
 * the OpenAI-compatible shape reports `prompt_tokens` with the cached
 * part as a breakdown of it. The production formula for the uncached
 * part is therefore `inputTokens - cacheReadTokens - cacheWriteTokens`.
 *
 * The semantics are established by the NORMALIZED usage contract, not
 * by the presence of an arbitrary usage object: a RAW provider payload
 * establishes nothing.
 */
const NORMALIZED_INPUT_SEMANTICS = "input-includes-cache" as const;

/** The artifacts the loader read. */
export interface LoadedArtifacts {
	readonly decisions: readonly CompactionDecisionObservation[];
	readonly requests: readonly PhysicalRequestObservation[];
	/** The number of capture files that could not be parsed. */
	readonly unreadableFileCount: number;
	/** The reasons the unreadable files could not be parsed. */
	readonly unreadableReasons: readonly string[];
	/** The capture slots whose artifact was requested but absent. */
	readonly absentCaptures: readonly string[];
	/** The identities the artifacts CONFLICT about. */
	readonly identityConflicts: readonly ConflictingPhysicalIdentity[];
	/** The number of identical duplicate observations that collapsed. */
	readonly collapsedDuplicateCount: number;
}

/**
 * Read a usage number out of a usage object.
 *
 * The FIRST defined value wins, so ClineMM's final normalized usage is
 * preferred over the AI SDK's.
 */
function readUsageField(
	field: string,
	...candidates: readonly (Record<string, number | undefined> | undefined)[]
): number | undefined {
	for (const candidate of candidates) {
		if (!candidate) {
			continue;
		}
		const value = candidate[field];
		if (typeof value === "number" && Number.isFinite(value)) {
			return value;
		}
	}
	return undefined;
}

/**
 * Load the artifacts from the operator's capture directories.
 *
 * Every directory is optional: a missing directory contributes no
 * observations, and the receipt then says which observations are
 * unavailable and which capture was absent.
 */
export function loadArtifacts(input: {
	/** The directory holding `pck-prefix-capture.jsonl`. */
	readonly pckCaptureDir?: string;
	/** The directory holding the usage-observability JSON files. */
	readonly usageObservabilityDir?: string;
	/** The Round C latency trace artifact. */
	readonly latencyTraceFile?: string;
}): LoadedArtifacts {
	const unreadableReasons: string[] = [];
	const absentCaptures: string[] = [];

	const pck = readPckCapture(input.pckCaptureDir);
	unreadableReasons.push(...pck.failures);
	if (input.pckCaptureDir !== undefined && !pck.present) {
		absentCaptures.push("pckPrefixCapture");
	}

	const usage = readUsageObservability(input.usageObservabilityDir);
	unreadableReasons.push(...usage.failures);
	if (input.usageObservabilityDir !== undefined && !usage.present) {
		absentCaptures.push("usageObservability");
	}

	const trace = readLatencyTrace(input.latencyTraceFile);
	unreadableReasons.push(...trace.failures);
	if (input.latencyTraceFile !== undefined && !trace.present) {
		absentCaptures.push("latencyTrace");
	}

	const spans = collectCompactionSpans(trace.trace);
	const decisionPoints = collectDecisionPoints(trace.trace);
	const dispatches = collectProviderDispatches(trace.trace);

	// ------------------------------------------------------------------
	// The DECISION population.
	//
	// It is built from the artifacts that actually describe a decision:
	// the trace's execution spans and decision points, and the PCK
	// capture's decision identities. A compaction that RAN is a decision
	// even when no PCK observation exists for it.
	// ------------------------------------------------------------------
	const decisionIds = new Set<string>();
	for (const line of pck.lines) {
		if (line.decisionId !== undefined) {
			decisionIds.add(line.decisionId);
		}
	}
	for (const decisionId of spans.keys()) {
		decisionIds.add(decisionId);
	}
	for (const decisionId of decisionPoints.keys()) {
		decisionIds.add(decisionId);
	}

	const pckByDecision = new Map<string, (typeof pck.lines)[number]>();
	for (const line of pck.lines) {
		if (line.decisionId === undefined) {
			continue;
		}
		const existing = pckByDecision.get(line.decisionId);
		if (existing === undefined) {
			pckByDecision.set(line.decisionId, line);
			continue;
		}
		// Two PCK records for ONE decision are merged only when they
		// agree on the decision's own facts; a disagreement is reported
		// as an identity conflict rather than silently resolved.
		if (
			existing.sessionId !== line.sessionId ||
			existing.runCohortId !== line.runCohortId ||
			existing.preparationRequestId !== line.preparationRequestId
		) {
			unreadableReasons.push(
				`the PCK capture describes the decision ${line.decisionId} with conflicting session, cohort or preparation identities`,
			);
		}
	}

	const decisions: CompactionDecisionObservation[] = [];
	for (const decisionId of decisionIds) {
		const line = pckByDecision.get(decisionId);
		const span = spans.get(decisionId);
		const point = decisionPoints.get(decisionId);

		let executionStatus: CompactionExecutionStatus;
		if (span !== undefined) {
			executionStatus = "observed";
		} else if (point?.shouldCompact === false) {
			executionStatus = "ineligible";
		} else {
			executionStatus = "unavailable";
		}

		const spanMetadata = trace.trace?.events?.find(
			(event) =>
				event.boundary === "compaction" &&
				typeof event.metadata?.decisionId === "string" &&
				event.metadata.decisionId === decisionId,
		)?.metadata;
		const decisionPreparationId =
			line?.preparationRequestId ??
			(typeof spanMetadata?.preparationRequestId === "string"
				? spanMetadata.preparationRequestId
				: undefined);

		decisions.push({
			decisionId,
			...(line?.sessionId !== undefined
				? { sessionId: line.sessionId }
				: trace.trace?.sessionId !== undefined
					? { sessionId: trace.trace.sessionId }
					: {}),
			...(line?.runCohortId !== undefined
				? { runCohortId: line.runCohortId }
				: {}),
			...(decisionPreparationId !== undefined
				? { preparationRequestId: decisionPreparationId }
				: {}),
			...(line?.providerId !== undefined
				? { providerId: line.providerId }
				: {}),
			...(line?.modelId !== undefined ? { modelId: line.modelId } : {}),
			...(line?.resolvedInferencePolicyId !== undefined
				? { inferencePolicyId: line.resolvedInferencePolicyId }
				: {}),
			...(point?.observedAt !== undefined
				? { observedAt: point.observedAt }
				: {}),
			...(span !== undefined
				? {
						executionSpanMs: span.durationMs,
						executionStartedAt: span.startedAt,
						executionObserved: true,
					}
				: {}),
			executionStatus,
			...(line?.pckLogicalRequestId !== undefined
				? { pckLogicalRequestId: line.pckLogicalRequestId }
				: {}),
			...(line?.route !== undefined ? { selectedRoute: line.route } : {}),
			...(line?.extractionOutcome !== undefined
				? { extractionOutcome: line.extractionOutcome }
				: {}),
			...(line?.gateAdmittedRecordCount !== undefined
				? { gateAdmittedRecordCount: line.gateAdmittedRecordCount }
				: {}),
			...(line?.projectedRecordCount !== undefined
				? { projectedRecordCount: line.projectedRecordCount }
				: {}),
			...(line?.committedRecordCount !== undefined
				? { committedRecordCount: line.committedRecordCount }
				: {}),
		});
	}

	// ------------------------------------------------------------------
	// The REQUESTS.
	// ------------------------------------------------------------------
	const observations: PhysicalRequestObservation[] = [];

	// The PCK attempts. They carry the transport's own per-attempt
	// identity, so the identity boundary is the transport's.
	for (const line of pck.lines) {
		if (line.pckPhysicalAttemptId === undefined) {
			continue;
		}
		observations.push({
			physicalRequestId: line.pckPhysicalAttemptId,
			identityBoundary: "transport-attempt",
			...(line.pckLogicalRequestId !== undefined
				? { logicalRequestId: line.pckLogicalRequestId }
				: {}),
			...(line.decisionId !== undefined ? { decisionId: line.decisionId } : {}),
			...(line.sessionId !== undefined ? { sessionId: line.sessionId } : {}),
			...(line.runCohortId !== undefined
				? { runCohortId: line.runCohortId }
				: {}),
			...(line.providerId !== undefined ? { providerId: line.providerId } : {}),
			...(line.modelId !== undefined ? { modelId: line.modelId } : {}),
			// The capture instant is the instant the record was WRITTEN.
			// It is NOT the attempt's dispatch instant, so it never
			// becomes `startedAt`.
			...(line.capturedAt !== undefined ? { capturedAt: line.capturedAt } : {}),
			...(line.durationMs !== undefined ? { durationMs: line.durationMs } : {}),
			...(line.inputTokens !== undefined
				? { inputTokens: line.inputTokens }
				: {}),
			...(line.cacheReadTokens !== undefined
				? { cacheReadTokens: line.cacheReadTokens }
				: {}),
			...(line.cacheWriteTokens !== undefined
				? { cacheWriteTokens: line.cacheWriteTokens }
				: {}),
			accountingSemantics: NORMALIZED_INPUT_SEMANTICS,
			usageScope: "physical-attempt",
			purpose: "pck",
			...(line.route !== undefined ? { route: line.route } : {}),
			...(line.physicalAttemptCount !== undefined
				? { physicalAttemptCount: line.physicalAttemptCount }
				: {}),
		});
	}

	// The ORDINARY requests, from the usage-observability capture.
	for (const observation of usage.lines) {
		if (observation.modelRequestId === undefined) {
			continue;
		}
		const inputTokens = readUsageField(
			"inputTokens",
			observation.clineUsage,
			observation.sdkUsage,
		);
		const cacheReadTokens = readUsageField(
			"cacheReadTokens",
			observation.clineUsage,
			observation.sdkUsage,
		);
		const cacheWriteTokens = readUsageField(
			"cacheWriteTokens",
			observation.clineUsage,
			observation.sdkUsage,
		);
		// The latency trace bridges the logical model-request identity
		// to the preparation it was dispatched for, to the dispatch
		// instant and to the duration measured at the provider round
		// trip's terminal boundary.
		const dispatch = dispatches.get(observation.modelRequestId);
		const scope: TokenAccountingScope =
			observation.usageScope ??
			(observation.clineUsage !== undefined ||
			observation.sdkUsage !== undefined
				? "normalized"
				: "unknown");
		observations.push({
			physicalRequestId:
				observation.physicalAttemptId ?? observation.modelRequestId,
			identityBoundary:
				observation.physicalAttemptId !== undefined
					? "transport-attempt"
					: "logical-request",
			logicalRequestId: observation.modelRequestId,
			...(dispatch?.preparationRequestId !== undefined
				? { preparationRequestId: dispatch.preparationRequestId }
				: {}),
			...(observation.sessionId !== undefined
				? { sessionId: observation.sessionId }
				: {}),
			...(observation.providerId !== undefined
				? { providerId: observation.providerId }
				: {}),
			...(observation.modelId !== undefined
				? { modelId: observation.modelId }
				: {}),
			...(observation.iteration !== undefined
				? { iteration: observation.iteration }
				: {}),
			...(dispatch?.startedAt !== undefined
				? { startedAt: dispatch.startedAt }
				: {}),
			...(observation.observedAt !== undefined
				? { observedAt: observation.observedAt }
				: {}),
			...(dispatch?.durationMs !== undefined
				? { durationMs: dispatch.durationMs }
				: {}),
			...(inputTokens !== undefined ? { inputTokens } : {}),
			...(cacheReadTokens !== undefined ? { cacheReadTokens } : {}),
			...(cacheWriteTokens !== undefined ? { cacheWriteTokens } : {}),
			accountingSemantics: NORMALIZED_INPUT_SEMANTICS,
			usageScope: scope,
			purpose: "ordinary",
			...(observation.observedAttemptCount !== undefined
				? { physicalAttemptCount: observation.observedAttemptCount }
				: {}),
		});
	}

	const reconciled = reconcileObservations(observations);

	return {
		decisions,
		requests: reconciled.observations,
		unreadableFileCount: unreadableReasons.length,
		unreadableReasons,
		absentCaptures,
		identityConflicts: reconciled.conflicts,
		collapsedDuplicateCount: reconciled.collapsedDuplicateCount,
	};
}

/**
 * The digest of a directory's contents.
 *
 * The digest covers the sorted listing of every file's own digest, so
 * an operator can establish the identity of a capture DIRECTORY in a
 * manifest without hashing a file that does not exist yet.
 */
export function digestDirectory(directory: string): string | undefined {
	try {
		const names = readdirSync(directory).sort();
		const hash = createHash("sha256");
		for (const name of names) {
			const content = readFileSync(join(directory, name));
			hash.update(name);
			hash.update("\0");
			hash.update(createHash("sha256").update(content).digest("hex"));
			hash.update("\n");
		}
		return hash.digest("hex");
	} catch {
		return undefined;
	}
}

/**
 * The digest of a file.
 */
export function digestFile(path: string): string | undefined {
	try {
		return createHash("sha256").update(readFileSync(path)).digest("hex");
	} catch {
		return undefined;
	}
}
