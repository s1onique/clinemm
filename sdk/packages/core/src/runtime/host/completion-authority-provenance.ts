/**
 * ACT-CLINEMM-EAC-07-C1-CONTINUATION-01
 *
 * Durable, host-owned COMPLETION-AUTHORITY provenance.
 *
 * WHY THIS EXISTS
 * ---------------
 * The completion authority withholds ("holds") a completion proposal when a
 * prerequisite is still unresolved. Live, the withheld proposal is published
 * WITHOUT the authoritative completion marker, so the transcript shows exactly
 * one success report. On reopen the presentation is reconstructed from the
 * PERSISTED transcript alone, and historically the only durable evidence of a
 * hold was the `completion_continuation_control` runtime-control user message —
 * which is a MODEL-FACING continuation prompt. A hold that dispatched no
 * continuation therefore left no durable trace and the withheld proposal was
 * restored as an authoritative completion (1 authorized commit → 2..N success
 * cards). The invariant served here:
 *
 *     A(e) = L(e) = H(e)          (authorized = live published = restored)
 *
 * WHAT THIS IS NOT
 * ----------------
 *   - NOT a continuation: nothing here dispatches provider work, enqueues a
 *     prompt, allocates a scheduling round or delivers a background result.
 *   - NOT model-visible: the record is `displayOnly`, so `messageToAgentMessages`
 *     returns `[]` for it and it can never enter a provider prompt.
 *   - NOT a second completion authority, a new event store, or a generic
 *     transcript mutation API. It records ONE bounded fact that the host's own
 *     authority decision already produced.
 *
 * TWO DESIGN CORRECTIONS AGAINST THE PREDECESSOR SCAFFOLD
 * ------------------------------------------------------
 *  1. DISTINCT RECORD KIND. The predecessor overloaded
 *     `completion_continuation_control` — the vocabulary of a GENUINE
 *     model-facing continuation. A display-only provenance record sharing that
 *     kind is indistinguishable from a real continuation, so a held proposal
 *     carrying both a provenance record and a genuine continuation would be
 *     attributed as two distinct held proposals. This module has its own kind.
 *  2. HOLD **AND** COMMIT. A hold is not a permanent tombstone: a held proposal
 *     may legitimately be authorized later. Recording only HOLD cannot express
 *     `PROPOSED → HELD → COMMITTED`, so the reader could not tell "never held"
 *     from "held then committed". `state` conserves the real lifecycle.
 */

/**
 * The structural discriminator the reader uses to classify a persisted
 * runtime-control record as completion-authority provenance.
 *
 * Deliberately NOT `completion_continuation_control`: a genuine continuation is
 * a model-facing prompt with different semantics, and conflating the two would
 * double-attribute one held proposal.
 */

import type { MessageWithMetadata } from "@cline/shared";

export const COMPLETION_PROVENANCE_KIND = "completion_authority_provenance" as const;

/**
 * The authority class of the record's producer. A model/user message cannot
 * carry this value through the supported user-input envelope, so it is the
 * trust boundary that keeps the record host-owned.
 */
export const COMPLETION_PROVENANCE_AUTHORITY = "host_runtime_control" as const;

/** Metadata key carrying the bounded provenance payload (identity only). */
export const COMPLETION_PROVENANCE_METADATA_KEY = "completionAuthorityProvenance" as const;

/**
 * The lifecycle state the authority actually reached for one proposal.
 * `held` = withheld; `committed` = authorized. They are distinct durable facts
 * about the SAME `completionId`, never two proposals.
 */
export type CompletionProvenanceState = "held" | "committed";

/**
 * The stable identity of ONE completion proposal plus the authority state
 * observed for it.
 *
 * `completionId` identifies the proposal (the completion tool-call id) and
 * `episodeEpoch` the completion episode it belongs to. Both are required:
 * deduplicating on `taskId` alone would conflate successive legitimate
 * completions in one session, and deduplicating on report text would conflate
 * distinct proposals sharing a summary.
 */
export interface CompletionProvenance {
	/** Session that owns the proposal. Never crosses a session boundary. */
	sessionId: string;
	/** Task that owns the proposal (may equal the session id). */
	taskId: string;
	/** Stable identity of the completion proposal (the completion tool-call id). */
	completionId: string;
	/** Completion episode boundary the proposal belongs to. */
	episodeEpoch: number;
	/** Which authority state was reached. */
	state: CompletionProvenanceState;
	/**
	 * The authority's own reason text, when it reported one. Diagnosis only —
	 * classification depends on identity and `state`, never on this string.
	 */
	reason?: string;
	/**
	 * Monotonic observation counter for the SAME `(completionId, episodeEpoch,
	 * state)`, so a duplicate observation is idempotent.
	 */
	observationSeq?: number;
}

/**
 * The outcome of a durable recording attempt.
 *
 * This exists so a caller can never mistake one outcome for another:
 *
 *   persisted          — the required provenance reached the acknowledged
 *                        persistence boundary;
 *   already_persisted  — equivalent provenance is KNOWN to have reached it;
 *   unsupported        — the host does not have the required capability;
 *   failed             — the required persistence was NOT established.
 *
 * In particular an idempotent no-op is `already_persisted` (never `failed`), and
 * an `unsupported` host is never reported as a durable write.
 */
export type CompletionProvenanceWriteResult =
	| { kind: "persisted" }
	| { kind: "already_persisted" }
	| { kind: "unsupported"; reason: string }
	| { kind: "failed"; retryable: boolean; reason: string };

/** True when `value` is a well-formed provenance payload. */
export function isCompletionProvenance(value: unknown): value is CompletionProvenance {
	if (!value || typeof value !== "object") return false;
	const candidate = value as Record<string, unknown>;
	return (
		typeof candidate.sessionId === "string" &&
		candidate.sessionId.length > 0 &&
		typeof candidate.taskId === "string" &&
		typeof candidate.completionId === "string" &&
		candidate.completionId.length > 0 &&
		typeof candidate.episodeEpoch === "number" &&
		Number.isFinite(candidate.episodeEpoch) &&
		(candidate.state === "held" || candidate.state === "committed")
	);
}

/**
 * Extract the provenance payload from a persisted message, if it carries one.
 * Structural — never text-based.
 */
export function readCompletionProvenance(message: unknown): CompletionProvenance | undefined {
	if (!message || typeof message !== "object") return undefined;
	const metadata = (message as { metadata?: Record<string, unknown> }).metadata;
	if (!metadata) return undefined;
	if (metadata.runtimeAuthority !== COMPLETION_PROVENANCE_AUTHORITY) return undefined;
	if (metadata.kind !== COMPLETION_PROVENANCE_KIND) return undefined;
	const payload = metadata[COMPLETION_PROVENANCE_METADATA_KEY];
	return isCompletionProvenance(payload) ? payload : undefined;
}

/**
 * Stable deduplication key for one provenance observation.
 *
 * Identity-bound: two records are the same logical state iff they name the same
 * session, task, proposal, episode, AUTHORITY STATE and observation counter. The
 * state is part of the key on purpose — `held` and `committed` for one proposal
 * are two legitimate durable facts, not a duplicate.
 */
export function completionProvenanceKey(provenance: CompletionProvenance): string {
	return [
		provenance.sessionId,
		provenance.taskId,
		provenance.completionId,
		String(provenance.episodeEpoch),
		provenance.state,
		String(provenance.observationSeq ?? 0),
	].join("\u0000");
}

/**
 * Build the durable, host-owned, display-only transcript record for one
 * completion-authority observation.
 *
 * The record is a `displayOnly` user-role message so that:
 *   - `messageToAgentMessages` drops it (never enters model-facing messages);
 *   - the reader's runtime-control pre-scan can classify it by identity rather
 *     than by position.
 */
export function buildCompletionProvenanceMessage(
	provenance: CompletionProvenance,
	now: number = Date.now(),
): MessageWithMetadata {
	return {
		id: `completion-provenance-${provenance.completionId}-${provenance.episodeEpoch}-${provenance.state}-${provenance.observationSeq ?? 0}`,
		role: "user",
		content: [
			{
				type: "text",
				text: `[runtime-control: ${COMPLETION_PROVENANCE_KIND}] completion proposal ${provenance.completionId} (episode ${provenance.episodeEpoch}) was ${provenance.state.toUpperCase()}`,
			},
		],
		ts: now,
		metadata: {
			// Inert for model input construction — see the module docblock.
			displayOnly: true,
			// Incumbent synthetic-message mechanism: a host-only record must never
			// render as a user row in restored history.
			displayRole: "system",
			// The host-authority trust boundary the reader requires.
			runtimeAuthority: COMPLETION_PROVENANCE_AUTHORITY,
			kind: COMPLETION_PROVENANCE_KIND,
			[COMPLETION_PROVENANCE_METADATA_KEY]: provenance,
		},
	} as MessageWithMetadata;
}
