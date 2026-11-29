/**
 * ACT-CLINEMM-PCK-CORRELATED-CACHE-REUSE-LATENCY-DISCRIMINATOR-01
 *
 * The loader that turns the EXISTING capture artifacts into the
 * correlator's normalized input.
 *
 * ## The artifacts it reads
 *
 *   - the PCK prefix capture (`pck-prefix-capture.jsonl`), which is
 *     the only artifact that carries the DECISION identity of a PCK
 *     attempt and the attempt's route;
 *   - the provider usage-observability capture (one JSON file per
 *     observation), which carries the provider's own token accounting;
 *   - the Round C latency trace artifact, which carries the compaction
 *     EXECUTION span.
 *
 * ## What it does NOT do
 *
 * It does not capture anything, does not install a probe, does not
 * modify production behaviour, and does not reach the network. It
 * READS files the operator already has.
 *
 * ## The join the loader establishes
 *
 * The PCK capture carries the DECISION identity and the PHYSICAL
 * attempt identity of a PCK request. The usage-observability capture
 * carries the LOGICAL model-request identity of the same request. The
 * two are joined by the LOGICAL identity the PCK capture also carries,
 * and the physical attempts of one logical request are counted from
 * the observations that share it.
 */

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type {
	CompactionDecisionObservation,
	PhysicalRequestObservation,
	TokenAccountingSemantics,
} from "./types";

/**
 * The PCK prefix capture record, as the production capture writes it.
 *
 * The loader accepts the record SHAPE, not a particular generation
 * of it, so a capture written by an older extension still loads.
 */
interface PckCaptureLine {
	readonly runCohortId?: string;
	readonly capturedAt?: string;
	readonly sessionId?: string;
	readonly decisionId?: string;
	readonly preparationRequestId?: string;
	readonly pckLogicalRequestId?: string;
	readonly pckPhysicalAttemptId?: string;
	readonly route?: "b_prime" | "legacy";
	readonly providerId?: string;
	readonly modelId?: string;
	readonly resolvedInferencePolicyId?: string;
	readonly inputTokens?: number;
	readonly cacheReadTokens?: number;
	readonly durationMs?: number;
	readonly physicalAttemptCount?: number;
	readonly extractionOutcome?: "accepted" | "rejected" | "failed";
	readonly gateAdmittedRecordCount?: number;
	readonly projectedRecordCount?: number;
	readonly committedRecordCount?: number;
}

/**
 * The provider usage-observability record, as the production capture
 * writes it.
 */
interface UsageObservationLine {
	readonly providerId?: string;
	readonly modelId?: string;
	readonly sessionId?: string;
	readonly modelRequestId?: string;
	readonly iteration?: number;
	readonly observedAt?: string;
	readonly sdkUsage?: Record<string, number | undefined>;
	readonly clineUsage?: Record<string, number | undefined>;
	readonly observedAttemptCount?: number;
}

/**
 * The Round C latency trace artifact, as the extension dumps it.
 */
interface LatencyTraceArtifact {
	readonly sessionId?: string;
	readonly events?: readonly {
		readonly boundary?: string;
		readonly phase?: string;
		readonly monotonicMs?: number;
		readonly wallClockIso?: string;
		readonly durationMs?: number;
		readonly metadata?: Record<string, unknown>;
	}[];
}

/**
 * The artifacts the loader read.
 */
export interface LoadedArtifacts {
	readonly decisions: readonly CompactionDecisionObservation[];
	readonly requests: readonly PhysicalRequestObservation[];
	/** The number of capture files that could not be parsed. */
	readonly unreadableFileCount: number;
	/** The reasons the unreadable files could not be parsed. */
	readonly unreadableReasons: readonly string[];
}

/**
 * Read a specific usage number out of a usage object.
 *
 * The FIRST defined value wins, so a provider's own field is
 * preferred over a derived one.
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
 * Read the input-token count out of a usage object.
 */
function readInputTokens(
	...candidates: readonly (Record<string, number | undefined> | undefined)[]
): number | undefined {
	return readUsageField("inputTokens", ...candidates);
}

/**
 * The token-accounting SEMANTICS the normalized usage establishes.
 *
 * The AI SDK's normalized usage reports an input count that INCLUDES
 * the cached tokens for the providers this codebase normalizes, so the
 * semantics are known whenever a normalized usage object is present.
 *
 * When NO normalized usage is present the semantics are UNKNOWN, and
 * the correlator refuses to derive a reuse ratio rather than
 * guessing the denominator.
 */
function deriveSemantics(
	usage: Record<string, number | undefined> | undefined,
): TokenAccountingSemantics {
	if (!usage) {
		return "unavailable";
	}
	return "input-includes-cache";
}

/**
 * Read the PCK prefix capture's JSONL file.
 */
function readPckCapture(
	directory: string | undefined,
	unreadableReasons: string[],
	onUnreadable: () => void,
): PckCaptureLine[] {
	if (directory === undefined) {
		return [];
	}
	let content: string;
	try {
		content = readFileSync(join(directory, "pck-prefix-capture.jsonl"), "utf8");
	} catch {
		onUnreadable();
		unreadableReasons.push(
			`the PCK prefix capture is not readable at ${directory}`,
		);
		return [];
	}
	const lines: PckCaptureLine[] = [];
	for (const raw of content.split("\n")) {
		const trimmed = raw.trim();
		if (trimmed.length === 0) {
			continue;
		}
		try {
			lines.push(JSON.parse(trimmed) as PckCaptureLine);
		} catch {
			onUnreadable();
			unreadableReasons.push("a PCK prefix capture line is not valid JSON");
		}
	}
	return lines;
}

/**
 * Read the usage-observability capture's JSON files.
 */
function readUsageObservability(
	directory: string | undefined,
	unreadableReasons: string[],
	onUnreadable: () => void,
): UsageObservationLine[] {
	if (directory === undefined) {
		return [];
	}
	let names: string[];
	try {
		names = readdirSync(directory);
	} catch {
		onUnreadable();
		unreadableReasons.push(
			`the usage-observability capture is not readable at ${directory}`,
		);
		return [];
	}
	const lines: UsageObservationLine[] = [];
	for (const name of names) {
		if (!name.endsWith(".json")) {
			continue;
		}
		try {
			const content = readFileSync(join(directory, name), "utf8");
			lines.push(JSON.parse(content) as UsageObservationLine);
		} catch {
			onUnreadable();
			unreadableReasons.push(
				`the usage-observability file ${name} is not readable`,
			);
		}
	}
	return lines;
}

/**
 * Read the Round C latency trace artifact.
 */
function readLatencyTrace(
	file: string | undefined,
	unreadableReasons: string[],
	onUnreadable: () => void,
): LatencyTraceArtifact | undefined {
	if (file === undefined) {
		return undefined;
	}
	try {
		return JSON.parse(readFileSync(file, "utf8")) as LatencyTraceArtifact;
	} catch {
		onUnreadable();
		unreadableReasons.push(`the latency trace is not readable at ${file}`);
		return undefined;
	}
}

/**
 * A compaction EXECUTION span recovered from the latency trace.
 */
interface CompactionSpan {
	readonly durationMs: number;
	readonly startedAt: string;
}

/**
 * Collect the compaction EXECUTION spans from the latency trace.
 *
 * The trace records a `compaction` span's start and end. The
 * `compaction_decision` boundary is a POINT observation and carries no
 * duration, so it is never read as one.
 *
 * The spans are keyed by the DECISION identity the trace's metadata
 * carries, so a span is joined to the decision that caused it rather
 * than to whichever span happened to come first.
 */
function collectCompactionSpans(
	trace: LatencyTraceArtifact | undefined,
): Map<string, CompactionSpan> {
	const spans = new Map<string, CompactionSpan>();
	if (trace?.events === undefined) {
		return spans;
	}
	const open = new Map<string, { startedAt: string; decisionId?: string }>();
	for (const event of trace.events) {
		if (event.boundary !== "compaction") {
			continue;
		}
		const decisionId =
			typeof event.metadata?.decisionId === "string"
				? event.metadata.decisionId
				: undefined;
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
			(typeof event.monotonicMs === "number" &&
			typeof event.metadata?.durationMs === "number"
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
 * The join the latency trace provides.
 *
 * The usage-observability capture carries the LOGICAL model-request
 * identity but NOT the preparation identity. The latency trace's
 * provider boundaries carry BOTH, so the trace is the bridge that
 * lets an ordinary request be attributed to the preparation it was
 * dispatched for.
 */
interface ProviderDispatchJoin {
	readonly preparationRequestId?: string;
	readonly startedAt?: string;
	readonly durationMs?: number;
}

/**
 * Collect the provider dispatch joins from the latency trace.
 *
 * The key is the LOGICAL model-request identity, which every provider
 * boundary of one request shares.
 */
function collectProviderDispatchJoins(
	trace: LatencyTraceArtifact | undefined,
): Map<string, ProviderDispatchJoin> {
	const joins = new Map<string, ProviderDispatchJoin>();
	if (trace?.events === undefined) {
		return joins;
	}
	const started = new Map<string, string>();
	for (const event of trace.events) {
		if (event.boundary !== "provider_submitted") {
			continue;
		}
		const modelRequestId =
			typeof event.metadata?.modelRequestId === "string"
				? event.metadata.modelRequestId
				: undefined;
		if (modelRequestId === undefined) {
			continue;
		}
		const preparationRequestId =
			typeof event.metadata?.preparationRequestId === "string"
				? event.metadata.preparationRequestId
				: undefined;
		const existing = joins.get(modelRequestId) ?? {};
		joins.set(modelRequestId, {
			...(existing.preparationRequestId !== undefined
				? { preparationRequestId: existing.preparationRequestId }
				: {}),
			...(preparationRequestId !== undefined ? { preparationRequestId } : {}),
			...(existing.startedAt !== undefined
				? { startedAt: existing.startedAt }
				: {}),
			...(event.wallClockIso !== undefined
				? { startedAt: event.wallClockIso }
				: {}),
			...(existing.durationMs !== undefined
				? { durationMs: existing.durationMs }
				: {}),
			...(typeof event.durationMs === "number"
				? { durationMs: event.durationMs }
				: {}),
		});
		if (event.wallClockIso !== undefined) {
			started.set(modelRequestId, event.wallClockIso);
		}
	}
	return joins;
}

/**
 * Load the artifacts from the operator's capture directories.
 *
 * Every directory is optional: a missing directory contributes no
 * observations, and the receipt then says which observations are
 * unavailable.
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
	let unreadableFileCount = 0;
	const onUnreadable = (): void => {
		unreadableFileCount += 1;
	};

	const pckLines = readPckCapture(
		input.pckCaptureDir,
		unreadableReasons,
		onUnreadable,
	);
	const usageLines = readUsageObservability(
		input.usageObservabilityDir,
		unreadableReasons,
		onUnreadable,
	);
	const trace = readLatencyTrace(
		input.latencyTraceFile,
		unreadableReasons,
		onUnreadable,
	);
	const spans = collectCompactionSpans(trace);
	const dispatchJoins = collectProviderDispatchJoins(trace);

	// The decisions come from the PCK capture: it is the only artifact
	// that carries the decision identity together with the PCK attempt.
	const decisions: CompactionDecisionObservation[] = [];
	const seenDecisions = new Set<string>();
	for (const line of pckLines) {
		if (line.decisionId === undefined || seenDecisions.has(line.decisionId)) {
			continue;
		}
		seenDecisions.add(line.decisionId);
		const span = spans.get(line.decisionId);
		decisions.push({
			decisionId: line.decisionId,
			...(line.sessionId !== undefined ? { sessionId: line.sessionId } : {}),
			...(line.runCohortId !== undefined
				? { runCohortId: line.runCohortId }
				: {}),
			...(line.preparationRequestId !== undefined
				? { preparationRequestId: line.preparationRequestId }
				: {}),
			...(line.providerId !== undefined ? { providerId: line.providerId } : {}),
			...(line.modelId !== undefined ? { modelId: line.modelId } : {}),
			...(line.resolvedInferencePolicyId !== undefined
				? { inferencePolicyId: line.resolvedInferencePolicyId }
				: {}),
			...(line.capturedAt !== undefined ? { observedAt: line.capturedAt } : {}),
			...(line.pckLogicalRequestId !== undefined
				? { pckLogicalRequestId: line.pckLogicalRequestId }
				: {}),
			...(line.route !== undefined ? { selectedRoute: line.route } : {}),
			...(line.extractionOutcome !== undefined
				? { extractionOutcome: line.extractionOutcome }
				: {}),
			...(line.gateAdmittedRecordCount !== undefined
				? { gateAdmittedRecordCount: line.gateAdmittedRecordCount }
				: {}),
			...(line.projectedRecordCount !== undefined
				? { projectedRecordCount: line.projectedRecordCount }
				: {}),
			...(line.committedRecordCount !== undefined
				? { committedRecordCount: line.committedRecordCount }
				: {}),
			...(span !== undefined
				? {
						executionSpanMs: span.durationMs,
						executionStartedAt: span.startedAt,
						executionObserved: true,
					}
				: {}),
		});
	}

	// The PCK attempts themselves.
	const requests: PhysicalRequestObservation[] = pckLines
		.filter((line) => line.pckPhysicalAttemptId !== undefined)
		.map((line) => ({
			physicalRequestId: line.pckPhysicalAttemptId as string,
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
			...(line.capturedAt !== undefined ? { startedAt: line.capturedAt } : {}),
			...(line.capturedAt !== undefined ? { observedAt: line.capturedAt } : {}),
			...(line.durationMs !== undefined ? { durationMs: line.durationMs } : {}),
			...(line.inputTokens !== undefined
				? { inputTokens: line.inputTokens }
				: {}),
			...(line.cacheReadTokens !== undefined
				? { cacheReadTokens: line.cacheReadTokens }
				: {}),
			accountingSemantics: "input-includes-cache" as const,
			purpose: "pck" as const,
			...(line.route !== undefined ? { route: line.route } : {}),
			...(line.physicalAttemptCount !== undefined
				? { physicalAttemptCount: line.physicalAttemptCount }
				: {}),
		}));

	// The ORDINARY physical requests, from the usage-observability
	// capture. Their physical attempt identity is the provider's own
	// logical request identity plus the observation's attempt ordinal,
	// because the capture does not mint per-attempt identities.
	for (const usage of usageLines) {
		if (usage.modelRequestId === undefined) {
			continue;
		}
		const inputTokens = readInputTokens(usage.clineUsage, usage.sdkUsage);
		const cacheReadTokens = readUsageField(
			"cacheReadTokens",
			usage.clineUsage,
			usage.sdkUsage,
		);
		const cacheWriteTokens = readUsageField(
			"cacheWriteTokens",
			usage.clineUsage,
			usage.sdkUsage,
		);
		// The latency trace bridges the logical model-request identity
		// to the preparation it was dispatched for, and to the
		// dispatch instant. Without it, the ordinary request cannot be
		// placed relative to the compaction.
		const join = dispatchJoins.get(usage.modelRequestId);
		requests.push({
			physicalRequestId: `${usage.modelRequestId}#${usage.observedAttemptCount ?? 1}`,
			logicalRequestId: usage.modelRequestId,
			...(join?.preparationRequestId !== undefined
				? { preparationRequestId: join.preparationRequestId }
				: {}),
			...(usage.sessionId !== undefined ? { sessionId: usage.sessionId } : {}),
			...(usage.providerId !== undefined
				? { providerId: usage.providerId }
				: {}),
			...(usage.modelId !== undefined ? { modelId: usage.modelId } : {}),
			...(usage.iteration !== undefined ? { iteration: usage.iteration } : {}),
			...(join?.startedAt !== undefined ? { startedAt: join.startedAt } : {}),
			...(usage.observedAt !== undefined
				? { observedAt: usage.observedAt }
				: {}),
			...(join?.durationMs !== undefined
				? { durationMs: join.durationMs }
				: {}),
			...(inputTokens !== undefined ? { inputTokens } : {}),
			...(cacheReadTokens !== undefined ? { cacheReadTokens } : {}),
			...(cacheWriteTokens !== undefined ? { cacheWriteTokens } : {}),
			accountingSemantics: deriveSemantics(usage.clineUsage ?? usage.sdkUsage),
			purpose: "ordinary",
			...(usage.observedAttemptCount !== undefined
				? { physicalAttemptCount: usage.observedAttemptCount }
				: {}),
		});
	}

	return {
		decisions,
		requests,
		unreadableFileCount,
		unreadableReasons,
	};
}
