/**
 * ACT-CLINEMM-PCK-CLOSED-PUBLICATION-IMPLEMENT-01
 *
 * PRODUCTION runtime control for the Pre-Compaction Knowledge Checkpoint (PCK).
 *
 * ============================================================================
 * THE FEATURE IS DEFAULT-OFF
 * ============================================================================
 *
 * The checkpoint is an ADDITIONAL model call. It must never become a reason
 * for the underlying agent to stall, and it must never change ordinary
 * compaction behaviour unless an operator explicitly enables it.
 *
 * The opt-in is a narrowly scoped environment variable, because the ACT
 * forbids introducing a permanent settings/protobuf field solely to support
 * this experiment:
 *
 *   CLINEMM_PCK_CLOSED_ENABLED=1
 *
 * With the flag OFF, the production path is BYTE-IDENTICAL to the
 * pre-ACT behaviour: no additional model call, no additional summary, no
 * changed provider messages, no changed sidecar state, no changed task
 * contract, no changed tool-result pairing, no changed stable prefix, no
 * changed callback cardinality and no new public message.
 *
 * ============================================================================
 * THE DEADLINE
 * ============================================================================
 *
 * The predecessor measured two legitimate checkpoint model costs:
 *
 *   Boundary 1: 178 853 ms
 *   Boundary 2:  73 827 ms
 *
 * A default deadline SMALLER than those would reject legitimate
 * executions, so the default is at least the slower observed cost. The
 * deadline is FINITE and RECORDED, and it is always the MINIMUM of the
 * operator-selected deadline and the time remaining in the task's own
 * budget, so a checkpoint can never starve the subsequent compaction
 * request.
 *
 * ============================================================================
 * NO RETRY LOOP
 * ============================================================================
 *
 * On provider failure, timeout, cancellation, invalid JSON, an unknown
 * atom, an unknown field, an invalid reference, an oversized output or an
 * unsupported assurance, the attempt TERMINATES. The ordinary compaction
 * continues using its existing failure policy. There is no automatic
 * second checkpoint generation.
 */

import type {
	AgentModelFinishReason,
	Message,
	MessageWithMetadata,
	ToolDefinition,
} from "@cline/shared";
import {
	collectObservedCanonicalReferences,
	interpretCanonicalEvidence,
} from "./evidence";
import {
	buildCheckpointInputView,
	buildCheckpointRequest,
	CHECKPOINT_SYSTEM_PROMPT,
	extractCheckpointJson,
	extractCheckpointProposals,
	extractPublicResponseText,
} from "./model-request";
import {
	type PckEffectiveRequestAuthority,
	recordPckPublicResponseSpecimen,
} from "./pck-capture";
import type { PrefixPreservingAuxiliaryRequest } from "./prefix-preserving-request";
import {
	type AdmittedCheckpointRecord,
	gateClosedProposals,
} from "./publication-gate";

/**
 * The environment variable that opts into the closed PCK.
 */
export const PCK_ENABLE_ENV_VAR = "CLINEMM_PCK_CLOSED_ENABLED";

/**
 * The environment variable that overrides the checkpoint deadline.
 */
export const PCK_DEADLINE_ENV_VAR = "CLINEMM_PCK_CLOSED_DEADLINE_MS";

/**
 * The DEFAULT checkpoint deadline, in milliseconds.
 *
 * It is NOT smaller than the slowest legitimate execution the predecessor
 * observed (178 853 ms), so a legitimate checkpoint is not rejected by the
 * clock alone.
 */
export const DEFAULT_PCK_DEADLINE_MS = 180_000;

/**
 * The maximum number of GENERATION attempts for one compaction decision.
 *
 * The budget in the ACT is two attempts, and no automatic retries.
 */
export const MAX_PCK_GENERATION_ATTEMPTS = 2;

/**
 * The maximum characters of a checkpoint model response.
 *
 * An oversized response is a rejection, not a truncation: a truncated
 * response is not a well-formed candidate.
 */
export const MAX_PCK_RESPONSE_CHARS = 64_000;

/**
 * Whether the closed PCK is enabled.
 *
 * The flag is read from the environment. The value must be exactly "1" or
 * "true" (case-insensitive) so an unrelated value cannot enable it
 * accidentally.
 */
export function isPckClosedEnabled(
	env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
	const raw = env[PCK_ENABLE_ENV_VAR];
	if (typeof raw !== "string") {
		return false;
	}
	const normalized = raw.trim().toLowerCase();
	return normalized === "1" || normalized === "true";
}

/**
 * Resolve the operator-selected checkpoint deadline.
 *
 * The deadline is always FINITE. A non-numeric, negative, zero or
 * non-finite value falls back to the default rather than disabling the
 * bound.
 */
export function resolvePckDeadlineMs(
	env: Readonly<Record<string, string | undefined>> = process.env,
): number {
	const raw = env[PCK_DEADLINE_ENV_VAR];
	if (typeof raw !== "string") {
		return DEFAULT_PCK_DEADLINE_MS;
	}
	const parsed = Number.parseInt(raw.trim(), 10);
	if (!Number.isFinite(parsed) || parsed <= 0) {
		return DEFAULT_PCK_DEADLINE_MS;
	}
	return parsed;
}

/**
 * The identity of ONE compaction decision's checkpoint attempt.
 *
 * The identity binds the attempt to the ACTUAL compaction decision and to
 * the canonical source prefix the checkpoint was generated from. It exists
 * so a re-evaluated `prepareTurn` cannot silently repeat a checkpoint
 * attempt for the same decision.
 */
export interface PckAttemptIdentity {
	/** The compaction decision identity. */
	readonly decisionId: string;
	/** The canonical source-prefix identity. */
	readonly sourcePrefixKey: string;
}

/**
 * The reason a checkpoint attempt ended without an accepted record.
 */
export type PckFailureReason =
	| "disabled"
	| "provider_failure"
	| "timeout"
	| "cancelled"
	| "invalid_json"
	| "no_public_response"
	| "oversized_output"
	| "tool_call_attempted"
	| "gate_rejected"
	| "stale_source_prefix";

/**
 * The outcome of ONE checkpoint attempt.
 */
export interface PckAttemptOutcome {
	/** The accepted records. Empty when the attempt failed. */
	readonly records: readonly AdmittedCheckpointRecord[];
	/** The failure reason, or undefined when the attempt succeeded. */
	readonly failureReason?: PckFailureReason;
	/** The gate's reason codes, when the gate rejected the candidate. */
	readonly gateCodes?: readonly string[];
	/** Whether the attempt was ACCEPTED (at least one admitted record). */
	readonly accepted: boolean;
	/**
	 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 (AMENDMENT-01) —
	 * C6.
	 *
	 * The PHYSICAL attempt identity — the transport's own per-request id.
	 * It is the JOIN key with the provider's own capture.
	 */
	readonly providerRequestId?: string;
	/** The provider-reported usage. ABSENT means UNKNOWN. */
	readonly inputTokens?: number;
	/** The provider-reported CACHE-READ tokens. ABSENT means UNKNOWN. */
	readonly cacheReadTokens?: number;
}

/**
 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 (AMENDMENT-01) — C6.
 *
 * The OBSERVED attempt, as the capture records it.
 *
 * It is DISTINCT from `PckAttemptOutcome`: the outcome is the attempt's
 * DECISION, while this is the observation of what the attempt DID.
 */
export interface PckObservedAttempt extends PckAttemptOutcome {
	/**
	 * The OBSERVED PHYSICAL attempt cardinality — how many physical
	 * provider requests this attempt issued.
	 *
	 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 (AMENDMENT-01)
	 * — F2.
	 *
	 * It is the PROVIDER'S OWN physical-request occupancy authority
	 * cardinality, so it is an OBSERVED fact and never a hardcoded
	 * constant.
	 *
	 * It is ABSENT when the provider established no cardinality. An
	 * absent cardinality is UNKNOWN, and it is never replaced by a
	 * guess: a capture that read it as "one attempt" would assert a
	 * physical-request count nobody observed.
	 */
	readonly physicalAttemptCount?: number;
	/**
	 * The request DURATION, in milliseconds, as observed by the runtime
	 * around the provider call.
	 *
	 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 (AMENDMENT-01)
	 * — F2. It is MEASURED at the attempt's own boundary, so it
	 * covers the provider call itself.
	 */
	readonly durationMs?: number;
	/**
	 * ACT-CLINEMM-PCK-OUTPUT-BUDGET-QUALIFICATION-01 — W2.
	 *
	 * The transport's NORMALIZED terminal finish reason, when it reported
	 * one. It is the EXISTING `AgentModelFinishReason` vocabulary, carried
	 * verbatim.
	 *
	 * It is an OBSERVATION of how the GENERATION terminated. It is NOT the
	 * extraction outcome: the extraction outcome is decided independently by
	 * parsing the public text, so a `max-tokens` termination whose text still
	 * parses is `accepted`, and a `stop` termination whose text does not parse
	 * is `failed`.
	 *
	 * ABSENT when the transport reported none — an absent reason is UNKNOWN
	 * and is never replaced by `stop` or by any other value.
	 */
	readonly finishReason?: AgentModelFinishReason;
	/**
	 * ACT-CLINEMM-PCK-OUTPUT-BUDGET-QUALIFICATION-01 — W2.
	 *
	 * The transport's own INCOMPLETE reason (for example
	 * `max_output_tokens`), when it reported one.
	 *
	 * It is DISTINCT from the provider's RAW `finish_reason`: the existing
	 * transport seam does not expose the raw provider string, so the raw
	 * finish reason is recorded as UNAVAILABLE rather than substituted by
	 * this value.
	 */
	readonly incompleteReason?: string;
	/**
	 * ACT-CLINEMM-PCK-OUTPUT-BUDGET-QUALIFICATION-01 — W2.
	 *
	 * The provider-reported OUTPUT tokens. ABSENT means UNKNOWN.
	 */
	readonly outputTokens?: number;
	/**
	 * ACT-CLINEMM-PCK-OUTPUT-BUDGET-QUALIFICATION-01 — W2.
	 *
	 * The provider-reported REASONING tokens, when the provider reported the
	 * reasoning counter at all. ABSENT means UNKNOWN — the reasoning-token
	 * consumption of the first physical B′ inference is UNKNOWN, and it stays
	 * UNKNOWN rather than being reported as zero.
	 */
	readonly reasoningTokenCount?: number;
	/**
	 * ACT-CLINEMM-PCK-OUTPUT-BUDGET-QUALIFICATION-01 — W2.
	 *
	 * The byte size of the PUBLIC text the attempt received, measured at the
	 * attempt boundary.
	 *
	 * The public-text TOKEN count is NOT available: no token count for the
	 * public text is exposed by the existing seam and none is derived here
	 * from a character count. It is recorded as unavailable.
	 */
	readonly publicTextByteSize?: number;
	/** The ROUTE the attempt took. */
	readonly route: "b_prime" | "legacy";
}

/**
 * The provider call the checkpoint attempt makes.
 *
 * The implementation is injected so the production seam can use the
 * existing `generateSummary` transport, and so the qualification tests can
 * drive the SAME seam with a deterministic provider.
 */
export type PckGenerate = (input: {
	readonly systemPrompt: string;
	readonly request: string;
	readonly signal: AbortSignal;
	/**
	 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01.
	 *
	 * The EXPLICIT message array for the request.
	 *
	 * When it is ABSENT the transport sends the single user message carrying
	 * `request`, which is the LEGACY route's shape and stays byte-identical.
	 *
	 * When it is PRESENT the transport sends EXACTLY these messages. The
	 * `request` string is then IGNORED, so the request body is the parent's
	 * messages plus the appended extraction suffix.
	 */
	readonly messages?: readonly Message[];
	/**
	 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01.
	 *
	 * The VISIBLE tool schema for the request.
	 *
	 * It is advertised so the rendered request matches the parent's, but the
	 * transport NEVER invokes an executor: a tool call in the response
	 * stream is reported as `usedTools` and the attempt is REJECTED.
	 */
	readonly tools?: readonly ToolDefinition[];
}) => Promise<{
	readonly text: string;
	readonly reasoningChars: number;
	readonly usedTools: boolean;
	readonly failed: boolean;
	/**
	 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 — C8.
	 *
	 * The PHYSICAL provider request identity, when the transport reported
	 * one. It is the JOIN key with the provider's own capture.
	 */
	readonly providerRequestId?: string;
	/**
	 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 — C8.
	 *
	 * The provider-reported usage, when the transport observed it.
	 */
	readonly usage?: {
		readonly inputTokens?: number;
		readonly cacheReadTokens?: number;
	};
	/**
	 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 (AMENDMENT-01)
	 * — F2.
	 *
	 * The OBSERVED PHYSICAL attempt count.
	 *
	 * It is the provider's own physical-request occupancy authority
	 * cardinality: the number of physical `doStream()` calls the turn
	 * actually made. It is ABSENT when the provider established no
	 * cardinality, and it is NEVER a hardcoded constant.
	 */
	readonly physicalAttemptCount?: number;
	/**
	 * ACT-CLINEMM-PCK-OUTPUT-BUDGET-QUALIFICATION-01 — W2.
	 *
	 * The EXISTING terminal observations of the generation, forwarded by the
	 * production transport (`generateSummary`) without being altered.
	 *
	 * Every field is OPTIONAL and carried by PRESENCE: a value the transport
	 * did not report stays ABSENT.
	 */
	readonly finishReason?: AgentModelFinishReason;
	readonly incompleteReason?: string;
	readonly outputTokens?: number;
	readonly reasoningTokenCount?: number;
	/**
	 * ACT-CLINEMM-PCK-SELECTIVE-EXTRACTION-EXPERIMENT-01 (TERMINAL
	 * CORRECTION-01) — W1.
	 *
	 * THE EFFECTIVE REQUEST AUTHORITY the transport actually dispatched with:
	 * the policy identifier the host APPLIED at its resolution boundary, plus
	 * the effective provider id, model id and base URL.
	 *
	 * It is reported by the SAME closure that resolves and applies the policy,
	 * so a REQUESTED policy the resolver refused can never be mistaken for an
	 * applied one. It is observation only: no decision in the attempt reads it.
	 */
	readonly effectivePckAuthority?: PckEffectiveRequestAuthority;
}>;

/**
 * ACT-CLINEMM-PCK-OUTPUT-BUDGET-QUALIFICATION-01 (CORRECTION-01) — P1.
 *
 * THE PRODUCTION ADAPTER'S TERMINAL-OBSERVATION FORWARDING.
 *
 * The summarizer reports the provider's OUTPUT and REASONING counters INSIDE
 * `usage` (`SummaryUsage.outputTokens`, `SummaryUsage.reasoningTokenCount`),
 * while the PCK attempt reads them as TOP-LEVEL terminal observations of the
 * received generation. Without this mapping the two counters are DROPPED at
 * the adapter boundary: the attempt observes them as absent even though the
 * provider reported them, and the capture can then only record UNKNOWN.
 *
 * It is a pure FORWARDING step: nothing is derived, re-normalized, or
 * synthesized. A counter the provider did not report stays ABSENT — an absent
 * counter is UNKNOWN, and it is never replaced by zero.
 *
 * The function is exported so the production adapter and its witness use the
 * SAME code: the witness cannot prove a mapping the adapter does not run.
 */
export function forwardPckTerminalObservations<
	T extends {
		readonly usage?: {
			readonly outputTokens?: number;
			readonly reasoningTokenCount?: number;
		};
	},
>(summary: T): T & { outputTokens?: number; reasoningTokenCount?: number } {
	const outputTokens = summary.usage?.outputTokens;
	const reasoningTokenCount = summary.usage?.reasoningTokenCount;
	return {
		...summary,
		...(outputTokens !== undefined ? { outputTokens } : {}),
		...(reasoningTokenCount !== undefined ? { reasoningTokenCount } : {}),
	};
}

/**
 * Combine the task's abort signal with the checkpoint's own deadline.
 *
 * The combined signal fires when EITHER source fires, so a cancellation of
 * the originating task cancels the checkpoint attempt and the deadline
 * bounds an attempt that never completes.
 *
 * The returned handle also exposes whether the DEADLINE (rather than the
 * task's cancellation) fired, so the caller can record the right reason.
 */
export function createPckAbortHandle(input: {
	readonly taskSignal: AbortSignal;
	readonly deadlineMs: number;
}): {
	readonly signal: AbortSignal;
	readonly dispose: () => void;
	readonly timedOut: () => boolean;
} {
	const controller = new AbortController();
	let timedOut = false;
	const onTaskAbort = () => controller.abort(input.taskSignal.reason);
	if (input.taskSignal.aborted) {
		controller.abort(input.taskSignal.reason);
	} else {
		input.taskSignal.addEventListener("abort", onTaskAbort, { once: true });
	}
	const timer = setTimeout(() => {
		timedOut = true;
		controller.abort(new Error("PCK deadline exceeded"));
	}, input.deadlineMs);
	// The timer must not hold the process open.
	if (typeof timer.unref === "function") {
		timer.unref();
	}
	return {
		signal: controller.signal,
		dispose: () => {
			clearTimeout(timer);
			input.taskSignal.removeEventListener("abort", onTaskAbort);
		},
		timedOut: () => timedOut,
	};
}

/**
 * RUN ONE checkpoint attempt for ONE compaction decision.
 *
 * The order of operations is load-bearing:
 *
 *   1. The controlled input is built from the CANONICAL history.
 *   2. The MODEL CALL happens under the combined deadline/cancellation.
 *   3. The response is parsed and the PROPOSALS are extracted. A response
 *      with no public content, or that attempted a tool call, is rejected.
 *   4. The source prefix is RE-VERIFIED after the model call: a checkpoint
 *      generated from a prefix that has since changed is STALE and is
 *      rejected rather than published against a newer prefix.
 *   5. The PUBLICATION GATE runs BEFORE any destination receives the
 *      candidate.
 *
 * There is NO retry loop inside this function. The caller may invoke it
 * again for the same decision ONLY when the first attempt produced no
 * public response at all, which the ACT's budget bounds at two attempts.
 */
/**
 * RUN ONE checkpoint attempt for ONE compaction decision.
 *
 * The order of operations is load-bearing:
 *
 *   1. The controlled input is built from the CANONICAL history.
 *   2. The MODEL CALL happens under the combined deadline/cancellation.
 *   3. The response is parsed and the PROPOSALS are extracted. A response
 *      with no public content, or that attempted a tool call, is rejected.
 *   4. The source prefix is RE-VERIFIED after the model call: a checkpoint
 *      generated from a prefix that has since changed is STALE and is
 *      rejected rather than published against a newer prefix.
 *   5. The PUBLICATION GATE runs BEFORE any destination receives the
 *      candidate.
 *
 * There is NO retry loop inside this function. The caller may invoke it
 * again for the same decision ONLY when the first attempt produced no
 * public response at all, which the ACT's budget bounds at two attempts.
 *
 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 — C8.
 *
 * The function is a thin WRAPPER around the attempt itself, so the capture
 * observes EVERY outcome — the accepted one and every failure — through a
 * single call site. The capture is DEFAULT-OFF and has NO semantic effect.
 */
export async function runPckAttempt(input: {
	readonly generate: PckGenerate;
	readonly canonicalMessages: readonly MessageWithMetadata[];
	readonly identity: PckAttemptIdentity;
	readonly taskSignal: AbortSignal;
	readonly deadlineMs: number;
	/**
	 * Re-read the canonical source-prefix identity at publication time.
	 *
	 * The runtime supplies it so a checkpoint cannot claim it was acquired
	 * earlier than it actually was.
	 */
	readonly currentSourcePrefixKey: () => string;
	/**
	 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 — C8.
	 *
	 * The ROUTE the attempt took, for the capture.
	 */
	readonly route?: "b_prime" | "legacy";
	/**
	 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 — C8.
	 *
	 * The identities the host holds for the capture.
	 */
	readonly captureContext?: {
		readonly sessionId?: string;
		readonly parentRequestId?: string;
		readonly providerId?: string;
		readonly modelId?: string;
		readonly inferencePolicyId?: string;
	};
	/**
	 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 — C2.
	 *
	 * The PREFIX-PRESERVING route's request, when it was selected.
	 *
	 * When it is ABSENT the LEGACY independent request is dispatched, byte
	 * for byte as before. When it is PRESENT the transport receives the
	 * parent's provider-visible messages plus the appended extraction
	 * suffix, and the `request` string is not sent.
	 */
	readonly prefixPreservingRequest?: PrefixPreservingAuxiliaryRequest;
	/**
	 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 (AMENDMENT-01) —
	 * P0.
	 *
	 * The EFFECTIVE citation authority of the B' route.
	 *
	 * It is carried into the PUBLICATION ENFORCEMENT BOUNDARY — not
	 * relied upon as a prompt instruction. When it is ABSENT the LEGACY
	 * authority is used unchanged, so the legacy A route is preserved
	 * exactly.
	 */
	readonly prefixPreservingAuthority?: {
		readonly authorizedReferences: readonly string[];
		readonly authorizedCanonicalMessages: readonly MessageWithMetadata[];
	};
}): Promise<PckObservedAttempt> {
	const observed: {
		providerRequestId?: string;
		inputTokens?: number;
		cacheReadTokens?: number;
		physicalAttemptCount?: number;
		durationMs?: number;
		finishReason?: AgentModelFinishReason;
		incompleteReason?: string;
		outputTokens?: number;
		reasoningTokenCount?: number;
		publicTextByteSize?: number;
	} = {};
	const outcome = await executePckAttempt(input, observed);
	return {
		...outcome,
		providerRequestId: observed.providerRequestId,
		inputTokens: observed.inputTokens,
		cacheReadTokens: observed.cacheReadTokens,
		// ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01
		// (AMENDMENT-01) — F2.
		//
		// The PHYSICAL attempt cardinality is the PROVIDER'S OWN
		// observed cardinality. It is carried by PRESENCE: an
		// authority that established none leaves the field ABSENT,
		// and an absent cardinality is UNKNOWN rather than one.
		...(observed.physicalAttemptCount !== undefined
			? { physicalAttemptCount: observed.physicalAttemptCount }
			: {}),
		// The MEASURED request duration.
		...(observed.durationMs !== undefined
			? { durationMs: observed.durationMs }
			: {}),
		// ACT-CLINEMM-PCK-OUTPUT-BUDGET-QUALIFICATION-01 — W2.
		//
		// The EXISTING terminal observations of the generation are carried
		// by PRESENCE. A value the transport did not report stays ABSENT,
		// so it is recorded as UNKNOWN rather than fabricated as zero.
		...(observed.finishReason !== undefined
			? { finishReason: observed.finishReason }
			: {}),
		...(observed.incompleteReason !== undefined
			? { incompleteReason: observed.incompleteReason }
			: {}),
		...(observed.outputTokens !== undefined
			? { outputTokens: observed.outputTokens }
			: {}),
		...(observed.reasoningTokenCount !== undefined
			? { reasoningTokenCount: observed.reasoningTokenCount }
			: {}),
		...(observed.publicTextByteSize !== undefined
			? { publicTextByteSize: observed.publicTextByteSize }
			: {}),
		route: input.route ?? "legacy",
	};
}

/**
 * The attempt itself. It is separated from the wrapper so the wrapper
 * observes EVERY outcome through ONE call site.
 */
async function executePckAttempt(
	input: {
		readonly generate: PckGenerate;
		readonly canonicalMessages: readonly MessageWithMetadata[];
		readonly identity: PckAttemptIdentity;
		readonly taskSignal: AbortSignal;
		readonly deadlineMs: number;
		readonly currentSourcePrefixKey: () => string;
		/**
		 * ACT-CLINEMM-PCK-SELECTIVE-EXTRACTION-EXPERIMENT-01 — W2.
		 *
		 * The ROUTE the attempt took. It is read by the bounded
		 * public-response specimen, which refuses any route other than the
		 * authorized B' one. It has NO semantic effect on the attempt.
		 */
		readonly route?: "b_prime" | "legacy";
		/**
		 * ACT-CLINEMM-PCK-SELECTIVE-EXTRACTION-EXPERIMENT-01 — W2.
		 *
		 * The host identities the bounded public-response specimen may
		 * record. Only the session identity is read; nothing else about the
		 * capture context reaches the specimen.
		 */
		readonly captureContext?: {
			readonly sessionId?: string;
		};
		readonly prefixPreservingRequest?: PrefixPreservingAuxiliaryRequest;
		readonly prefixPreservingAuthority?: {
			readonly authorizedReferences: readonly string[];
			readonly authorizedCanonicalMessages: readonly MessageWithMetadata[];
		};
	},
	observed: {
		providerRequestId?: string;
		inputTokens?: number;
		cacheReadTokens?: number;
		physicalAttemptCount?: number;
		durationMs?: number;
		finishReason?: AgentModelFinishReason;
		incompleteReason?: string;
		outputTokens?: number;
		reasoningTokenCount?: number;
		publicTextByteSize?: number;
	},
): Promise<PckAttemptOutcome> {
	const observedReferences = collectObservedCanonicalReferences(
		input.canonicalMessages,
	);
	// ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 (AMENDMENT-01) —
	// P0.
	//
	// The EFFECTIVE citation authority.
	//
	// On the LEGACY route it is the CANONICAL authority, unchanged.
	//
	// On the B' route it is the INTERSECTION of the canonical authority and
	// the B' visible-and-unambiguous source authority, so it can only ever
	// be NARROWER. The intersection is recomputed here against the SAME
	// canonical authority, so a reference the binding resolved but the
	// canonical history does not contain is NOT granted authority.
	const canonicalAuthority = new Set(observedReferences);
	const effectiveReferences = input.prefixPreservingAuthority
		? input.prefixPreservingAuthority.authorizedReferences.filter((reference) =>
				canonicalAuthority.has(reference),
			)
		: observedReferences;
	// The interpreter's INPUT. On the B' route it is the canonical history
	// NARROWED to the authorized, visible sources, so the EXISTING
	// interpreter — which is not weakened — cannot establish an event whose
	// result the model cannot see.
	const effectiveCanonicalMessages = input.prefixPreservingAuthority
		? input.prefixPreservingAuthority.authorizedCanonicalMessages
		: input.canonicalMessages;
	const inputView = buildCheckpointInputView(input.canonicalMessages);
	const request = buildCheckpointRequest(inputView, observedReferences);
	const handle = createPckAbortHandle({
		taskSignal: input.taskSignal,
		deadlineMs: input.deadlineMs,
	});
	// ACT-CLINEMM-PCK-OUTPUT-BUDGET-QUALIFICATION-01 — W2.
	//
	// The received generation is typed by the transport's OWN return
	// contract, so the terminal observations (finish reason, incomplete
	// reason, output tokens, reasoning tokens) are the transport's fields and
	// cannot drift from a second, hand-copied shape.
	let response: Awaited<ReturnType<PckGenerate>> | undefined;
	// ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 (AMENDMENT-01)
	// — F2: the request DURATION is MEASURED here, at the attempt's
	// own boundary, so it covers the provider call itself.
	const attemptStartedAt = Date.now();
	try {
		response = await input.generate({
			systemPrompt: input.prefixPreservingRequest
				? input.prefixPreservingRequest.systemPrompt
				: CHECKPOINT_SYSTEM_PROMPT,
			request,
			...(input.prefixPreservingRequest
				? {
						messages: input.prefixPreservingRequest
							.messages as readonly Message[],
						tools: input.prefixPreservingRequest
							.tools as readonly ToolDefinition[],
					}
				: {}),
			signal: handle.signal,
		});
		observed.providerRequestId = response.providerRequestId;
		observed.inputTokens = response.usage?.inputTokens;
		observed.cacheReadTokens = response.usage?.cacheReadTokens;
		// ACT-CLINEMM-PCK-OUTPUT-BUDGET-QUALIFICATION-01 — W2.
		//
		// The EXISTING terminal observations of the generation are forwarded
		// VERBATIM: the transport already reports them, so nothing here
		// re-derives or re-normalizes them. Each is carried by PRESENCE — a
		// value the transport did not report stays ABSENT.
		//
		// The PUBLIC-TEXT byte size is MEASURED here, at the attempt's own
		// boundary, because the attempt is the only place that holds the
		// received public text. It is a byte count, NOT a token count: the
		// public-text token count is not exposed by the existing seam.
		if (response.finishReason !== undefined) {
			observed.finishReason = response.finishReason;
		}
		if (response.incompleteReason !== undefined) {
			observed.incompleteReason = response.incompleteReason;
		}
		if (response.outputTokens !== undefined) {
			observed.outputTokens = response.outputTokens;
		}
		if (response.reasoningTokenCount !== undefined) {
			observed.reasoningTokenCount = response.reasoningTokenCount;
		}
		observed.publicTextByteSize = Buffer.byteLength(response.text, "utf8");
		// ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01
		// (AMENDMENT-01) — F2.
		//
		// The OBSERVED physical attempt count. It is the provider's
		// own physical-request occupancy authority cardinality,
		// carried by PRESENCE. It is NEVER synthesized from the
		// attempt count or from any constant.
		if (response.physicalAttemptCount !== undefined) {
			observed.physicalAttemptCount = response.physicalAttemptCount;
		}
	} catch {
		// ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01
		// (AMENDMENT-01) — F2: the duration is recorded on EVERY
		// exit, so a failed attempt still reports how long it took.
		observed.durationMs = Date.now() - attemptStartedAt;
		const failureReason = handle.timedOut()
			? "timeout"
			: input.taskSignal.aborted
				? "cancelled"
				: "provider_failure";
		return {
			records: [],
			failureReason,
			accepted: false,
		};
	} finally {
		// ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01
		// (AMENDMENT-01) — F2: the duration is recorded on EVERY
		// exit, including the successful one.
		observed.durationMs = Date.now() - attemptStartedAt;
		handle.dispose();
	}
	if (handle.timedOut()) {
		return {
			records: [],
			failureReason: "timeout",
			accepted: false,
		};
	}
	if (input.taskSignal.aborted) {
		return {
			records: [],
			failureReason: "cancelled",
			accepted: false,
		};
	}
	// A model request that attempts a tool call is NOT an accepted
	// checkpoint: the checkpoint request has no execution tools at all.
	if (response.usedTools) {
		return {
			records: [],
			failureReason: "tool_call_attempted",
			accepted: false,
		};
	}
	if (response.failed) {
		return {
			records: [],
			failureReason: "provider_failure",
			accepted: false,
		};
	}
	if (response.text.length > MAX_PCK_RESPONSE_CHARS) {
		return {
			records: [],
			failureReason: "oversized_output",
			accepted: false,
		};
	}
	const publicText = response.text.trim();
	if (publicText.length === 0) {
		// A thinking-only response carries no public checkpoint content, so
		// it is rejected rather than mined for reasoning.
		return {
			records: [],
			failureReason: "no_public_response",
			accepted: false,
		};
	}
	const parsed = extractCheckpointJson(publicText);
	// ACT-CLINEMM-PCK-SELECTIVE-EXTRACTION-EXPERIMENT-01 — W2.
	//
	// THE BOUNDED PUBLIC-RESPONSE SPECIMEN.
	//
	// It is called AFTER the attempt's own size, emptiness and parse
	// checks, so it can never describe a response the attempt rejected as
	// oversized or empty, and the parse result it reports is the attempt's
	// OWN result — nothing is re-parsed.
	//
	// It is DEFAULT-OFF, at-most-once, restricted to the authorized local
	// Strata B' route, failure-isolated and returns `void`: it cannot
	// change the extraction outcome, the publication outcome or any caller
	// state, and no decision reads it.
	recordPckPublicResponseSpecimen({
		publicResponse: extractPublicResponseText(response.text),
		jsonParsed: parsed !== undefined,
		capturedAt: new Date().toISOString(),
		route: input.route ?? "legacy",
		// THE EFFECTIVE AUTHORITY, reported by the transport closure that
		// resolved and applied the policy. A requested-but-not-applied policy
		// arrives here as an absent or different `policyId`, so it cannot
		// authorize a specimen.
		effective: response.effectivePckAuthority,
		...(input.captureContext?.sessionId !== undefined
			? { sessionId: input.captureContext.sessionId }
			: {}),
		...(input.identity.decisionId !== undefined
			? { decisionId: input.identity.decisionId }
			: {}),
		...(response.providerRequestId !== undefined
			? { providerRequestId: response.providerRequestId }
			: {}),
	});
	if (parsed === undefined) {
		return {
			records: [],
			failureReason: "invalid_json",
			accepted: false,
		};
	}
	const proposals = extractCheckpointProposals(parsed);
	// The source prefix is RE-VERIFIED here: a checkpoint generated from a
	// prefix that has since changed is stale.
	if (input.currentSourcePrefixKey() !== input.identity.sourcePrefixKey) {
		return {
			records: [],
			failureReason: "stale_source_prefix",
			accepted: false,
		};
	}
	const gate = gateClosedProposals({
		proposals,
		sourcePrefixKey: input.identity.sourcePrefixKey,
		evidence: {
			// ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01
			// (AMENDMENT-01) — P0.
			//
			// The gate's MEMBERSHIP authority is the EFFECTIVE authority: the
			// canonical authority on the legacy route, and the narrowed
			// authority on the B' route. A reference the B' source authority
			// excludes is NOT canonical for this gate, so it is rejected with
			// REFERENCE_NOT_CANONICAL.
			canonicalReferences: effectiveReferences,
			// ACT-CLINEMM-PCK-CLOSED-PUBLICATION-IMPLEMENT-01-CORRECTION02:
			// the SELECTED ARGUMENT is passed to the interpreter, because
			// the rendered proposition is the atom's label joined with the
			// argument's label. Without it the interpreter could not compare
			// the rendered argument with the observed operation.
			maximumAssuranceFor: (references, atom, argument) =>
				interpretCanonicalEvidence({
					canonicalMessages: effectiveCanonicalMessages,
					references,
					atom,
					argument,
				}),
		},
	});
	if (gate.records.length === 0) {
		return {
			records: [],
			failureReason: "gate_rejected",
			gateCodes: gate.codes,
			accepted: false,
		};
	}
	return {
		records: gate.records,
		accepted: true,
		providerRequestId: response.providerRequestId,
	};
}
