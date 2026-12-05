/**
 * ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01-CORRECTION-01 — F4 OUTCOME
 * CLASSIFICATION.
 *
 * WHY THIS MODULE EXISTS
 * ----------------------
 * The predecessor's manifest generator collapsed two INDEPENDENT facts into
 * one terminal label:
 *
 *   accepted = grader.get("accepted")
 *   if accepted is True:   terminal = "VERIFIED_SUCCESS"
 *   elif accepted is False: terminal = "VERIFIED_FAILURE"
 *   else:                   terminal = "HARNESS_FAILURE"
 *
 * That mapping IGNORES the runtime outcome entirely. An ABORTED execution
 * whose artefact happened to satisfy the acceptance condition was recorded as
 * VERIFIED_SUCCESS — an aborted run silently became a success. It also mapped
 * a grader error to HARNESS_FAILURE, conflating an instrument fault with a
 * model-correctness outcome, and it substituted `0` for missing usage
 * measurements, making "unavailable" indistinguishable from "zero".
 *
 * THE CONTRACT
 * ------------
 * 1. RUNTIME OUTCOME and ARTIFACT ACCEPTANCE are SEPARATE facts.
 * 2. An aborted (or resource-exhausted, or provider-failed, or
 *    environment-failed) execution can NEVER become VERIFIED_SUCCESS.
 * 3. Resource exhaustion is RETAINED as its own outcome.
 * 4. Provider failures and environment failures remain DISTINGUISHABLE.
 * 5. A grader error is an INSTRUMENT failure, NOT a model-correctness
 *    failure.
 * 6. Missing measurements remain UNAVAILABLE (null), never 0.
 * 7. Tool executions are counted from ONE authoritative source.
 *
 * This module is EXPERIMENT-SCOPED and REMOVABLE: it is imported only by the
 * ablation harness and the ablation manifest generator.
 */

/** The runtime's own terminal outcome, independent of the artefact. */
export type RuntimeOutcome =
	| "COMPLETED"
	| "RESOURCE_LIMIT_EXCEEDED"
	| "ABORTED"
	| "FAILED"
	| "PROVIDER_FAILURE"
	| "ENVIRONMENT_FAILURE"
	| "HARNESS_FAILURE"
	| "UNKNOWN";

/** Whether the artefact satisfied the acceptance condition. */
export type ArtifactAcceptance = "ACCEPTED" | "REJECTED" | "UNAVAILABLE";

/** The single terminal label reported for a trial. */
export type TerminalResult =
	| "VERIFIED_SUCCESS"
	| "VERIFIED_FAILURE"
	| "RUNTIME_NOT_COMPLETED"
	| "ARTIFACT_NOT_EVALUATED"
	| "INSTRUMENT_FAILURE";

export interface TrialOutcomeInput {
	readonly finishReason?: string | undefined;
	readonly status?: string | undefined;
	readonly errorMessage?: string | undefined;
	readonly graderResult?: unknown;
	readonly graderExitCode?: number | undefined;
	readonly graderStderr?: string | undefined;
}

export interface ClassifiedOutcome {
	readonly runtimeOutcome: RuntimeOutcome;
	readonly artifactAcceptance: ArtifactAcceptance;
	readonly terminalResult: TerminalResult;
	readonly graderError?: string | undefined;
	readonly notes: readonly string[];
}

/**
 * Classify the RUNTIME outcome from the runtime's own facts.
 *
 * The runtime's `finishReason` is the primary authority. A thrown error is
 * classified as a PROVIDER failure or an ENVIRONMENT failure by its own
 * content, and the two remain distinguishable.
 */
export function classifyRuntimeOutcome(input: TrialOutcomeInput): {
	outcome: RuntimeOutcome;
	notes: string[];
} {
	const notes: string[] = [];
	const finishReason = (input.finishReason ?? "").trim();
	const errorMessage = (input.errorMessage ?? "").trim();

	if (finishReason === "completed") {
		return { outcome: "COMPLETED", notes };
	}
	if (finishReason === "max_iterations") {
		notes.push(
			"the runtime reported max_iterations: the resource bound was reached and the trial is RETAINED as RESOURCE_LIMIT_EXCEEDED",
		);
		return { outcome: "RESOURCE_LIMIT_EXCEEDED", notes };
	}
	if (finishReason === "aborted") {
		notes.push(
			"the runtime reported aborted: the execution was cut short and can NEVER be a verified success",
		);
		return { outcome: "ABORTED", notes };
	}
	if (finishReason === "mistake_limit" || finishReason === "failed") {
		return { outcome: "FAILED", notes };
	}
	if (finishReason) {
		notes.push(`unrecognised finishReason: ${finishReason}`);
		return { outcome: "UNKNOWN", notes };
	}

	if (errorMessage) {
		const lowered = errorMessage.toLowerCase();
		const providerSignals = [
			"provider",
			"rate limit",
			"ratelimit",
			"429",
			"401",
			"403",
			"500",
			"502",
			"503",
			"api key",
			"unauthorized",
			"overloaded",
			"model not found",
		];
		const environmentSignals = [
			"enoent",
			"eacces",
			"eperm",
			"eisdir",
			"enospc",
			"spawn",
			"no such file",
			"permission denied",
			"not found",
			"cannot find module",
		];
		if (providerSignals.some((signal) => lowered.includes(signal))) {
			notes.push(
				"the failure carries provider-side signals: it is classified as a PROVIDER failure, not a model-correctness outcome",
			);
			return { outcome: "PROVIDER_FAILURE", notes };
		}
		if (environmentSignals.some((signal) => lowered.includes(signal))) {
			notes.push(
				"the failure carries environment-side signals: it is classified as an ENVIRONMENT failure, not a model-correctness outcome",
			);
			return { outcome: "ENVIRONMENT_FAILURE", notes };
		}
		notes.push(
			"the failure carries neither provider-side nor environment-side signals: it is classified as a HARNESS failure",
		);
		return { outcome: "HARNESS_FAILURE", notes };
	}

	notes.push("no finishReason and no error message were recorded");
	return { outcome: "UNKNOWN", notes };
}

/**
 * Classify ARTIFACT ACCEPTANCE from the grader's result alone.
 *
 * A grader that produced no usable verdict is UNAVAILABLE — an instrument
 * fault, NOT a model-correctness outcome.
 */
export function classifyArtifactAcceptance(input: TrialOutcomeInput): {
	acceptance: ArtifactAcceptance;
	graderError?: string;
	notes: string[];
} {
	const notes: string[] = [];
	const grader = input.graderResult;
	if (grader === undefined || grader === null) {
		notes.push("the grader produced no result at all");
		return { acceptance: "UNAVAILABLE", graderError: "grader produced no result", notes };
	}
	if (typeof grader !== "object") {
		notes.push("the grader result is not an object");
		return {
			acceptance: "UNAVAILABLE",
			graderError: "grader result is not an object",
			notes,
		};
	}
	const record = grader as Record<string, unknown>;
	if (typeof record.error === "string" && record.error.length > 0) {
		notes.push(
			`the grader reported an error: ${record.error}. This is an INSTRUMENT failure, not a model-correctness failure.`,
		);
		return { acceptance: "UNAVAILABLE", graderError: record.error, notes };
	}
	if (typeof record.accepted !== "boolean") {
		const stderr = (input.graderStderr ?? "").trim();
		notes.push(
			`the grader produced no boolean verdict${stderr ? `: ${stderr}` : ""}. This is an INSTRUMENT failure, not a model-correctness failure.`,
		);
		return {
			acceptance: "UNAVAILABLE",
			graderError: "grader produced no boolean verdict",
			notes,
		};
	}
	return { acceptance: record.accepted ? "ACCEPTED" : "REJECTED", notes };
}

/**
 * Combine the two independent facts into the single reported terminal label.
 *
 * The precedence is load-bearing:
 *   - a non-COMPLETED runtime outcome NEVER yields VERIFIED_SUCCESS;
 *   - a COMPLETED runtime outcome with an UNAVAILABLE grader verdict is an
 *     ARTEFACT_NOT_EVALUATED outcome, never a model-correctness failure.
 */
export function classifyTrialOutcome(input: TrialOutcomeInput): ClassifiedOutcome {
	const runtime = classifyRuntimeOutcome(input);
	const artifact = classifyArtifactAcceptance(input);
	const notes = [...runtime.notes, ...artifact.notes];

	let terminalResult: TerminalResult;
	if (runtime.outcome !== "COMPLETED") {
		terminalResult =
			runtime.outcome === "UNKNOWN" || runtime.outcome === "HARNESS_FAILURE"
				? "INSTRUMENT_FAILURE"
				: "RUNTIME_NOT_COMPLETED";
		notes.push(
			`the runtime outcome is ${runtime.outcome}: the trial is reported as ${terminalResult} and NEVER as a verified success`,
		);
	} else if (artifact.acceptance === "ACCEPTED") {
		terminalResult = "VERIFIED_SUCCESS";
	} else if (artifact.acceptance === "REJECTED") {
		terminalResult = "VERIFIED_FAILURE";
	} else {
		terminalResult = "ARTIFACT_NOT_EVALUATED";
		notes.push(
			"the artefact was never evaluated: the trial is reported as ARTIFACT_NOT_EVALUATED, which is neither success nor a model-correctness failure",
		);
	}

	return {
		runtimeOutcome: runtime.outcome,
		artifactAcceptance: artifact.acceptance,
		terminalResult,
		graderError: artifact.graderError,
		notes,
	};
}

/**
 * Normalise provider-reported usage.
 *
 * A missing measurement stays UNAVAILABLE (`null`). It is NEVER converted to
 * 0, because 0 is a measurement and "unavailable" is not.
 */
export function normalizeUsage(usage: unknown): {
	inputTokens: number | null;
	outputTokens: number | null;
	cacheReadTokens: number | null;
	cacheWriteTokens: number | null;
	totalCost: number | null;
} {
	const empty = {
		inputTokens: null,
		outputTokens: null,
		cacheReadTokens: null,
		cacheWriteTokens: null,
		totalCost: null,
	};
	if (!usage || typeof usage !== "object") {
		return empty;
	}
	const record = usage as Record<string, unknown>;
	const inner =
		record.usage && typeof record.usage === "object"
			? (record.usage as Record<string, unknown>)
			: record;
	const read = (value: unknown): number | null =>
		typeof value === "number" && Number.isFinite(value) ? value : null;
	return {
		inputTokens: read(inner.inputTokens),
		outputTokens: read(inner.outputTokens),
		cacheReadTokens: read(inner.cacheReadTokens),
		cacheWriteTokens: read(inner.cacheWriteTokens),
		totalCost: read(inner.totalCost),
	};
}

/**
 * Count tool EXECUTIONS from ONE authoritative source.
 *
 * The harness observes tool executions twice: once as published events and
 * once in the runtime's terminal summary. Those are two observations of the
 * SAME executions, not two sets of executions.
 *
 * The terminal summary is authoritative when it is present (the runtime
 * reports the executions it actually performed). The published events are the
 * fallback. The two counts are returned SEPARATELY so a discrepancy is
 * visible rather than silently summed.
 */
export function countToolExecutions(input: {
	terminalToolCalls?: readonly string[] | undefined;
	publishedToolEvents?: readonly string[] | undefined;
}): {
	executionCount: number;
	source: "terminal_summary" | "published_events" | "none";
	terminalSummaryCount: number | null;
	publishedEventCount: number | null;
} {
	const terminal = input.terminalToolCalls;
	const published = input.publishedToolEvents;
	const terminalCount = Array.isArray(terminal) ? terminal.length : null;
	const publishedCount = Array.isArray(published) ? published.length : null;
	if (terminalCount !== null) {
		return {
			executionCount: terminalCount,
			source: "terminal_summary",
			terminalSummaryCount: terminalCount,
			publishedEventCount: publishedCount,
		};
	}
	if (publishedCount !== null) {
		return {
			executionCount: publishedCount,
			source: "published_events",
			terminalSummaryCount: null,
			publishedEventCount: publishedCount,
		};
	}
	return {
		executionCount: 0,
		source: "none",
		terminalSummaryCount: null,
		publishedEventCount: null,
	};
}

/** Why a trial record cannot enter the valid matrix. */
export type RecordRejectionReason =
	| "MALFORMED_RECORD"
	| "MISSING_TRIAL_RECORD"
	| "DUPLICATE_TRIAL_ID"
	| "MISSING_IDENTITY"
	| "MISSING_RUNTIME_OUTCOME";

export interface TrialRecordAdmission {
	readonly admitted: boolean;
	readonly reasons: readonly RecordRejectionReason[];
}

/**
 * Decide whether a trial record may enter the VALID matrix.
 *
 * A record is admitted only when it is well-formed, carries its trial
 * identity, carries a runtime outcome, and is not a duplicate of an
 * already-admitted record. Everything else is REJECTED WITH A REASON — never
 * silently admitted and never silently dropped.
 */
export function admitTrialRecord(
	record: unknown,
	seenTrialIds: ReadonlySet<string>,
): TrialRecordAdmission {
	const reasons: RecordRejectionReason[] = [];
	if (!record || typeof record !== "object") {
		return { admitted: false, reasons: ["MALFORMED_RECORD"] };
	}
	const entry = record as Record<string, unknown>;
	const trialId =
		typeof entry.trialId === "string"
			? entry.trialId
			: typeof entry.workload === "string" && typeof entry.treatment === "string"
				? `${entry.workload}__${entry.treatment}__${String(entry.repetition ?? "?")}`
				: undefined;
	if (!trialId) {
		reasons.push("MISSING_IDENTITY");
	}
	if (typeof entry.workload !== "string" || typeof entry.treatment !== "string") {
		reasons.push("MALFORMED_RECORD");
	}
	if (
		entry.finishReason === undefined &&
		entry.runtimeOutcome === undefined &&
		entry.errorMessage === undefined
	) {
		reasons.push("MISSING_RUNTIME_OUTCOME");
	}
	if (trialId && seenTrialIds.has(trialId)) {
		reasons.push("DUPLICATE_TRIAL_ID");
	}
	return { admitted: reasons.length === 0, reasons };
}
