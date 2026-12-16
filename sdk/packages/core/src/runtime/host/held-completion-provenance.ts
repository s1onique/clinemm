/**
 * ACT-CLINEMM-EAC-07-C1-DURABLE-COMPLETION-PROVENANCE-01
 *
 * Durable, host-owned completion-authority provenance.
 *
 * WHY THIS EXISTS
 * ---------------
 * The completion authority (the Elm completion-authority kernel) withholds
 * ("holds") a completion proposal when a prerequisite is still unresolved.
 * Live, the withheld proposal is correctly published WITHOUT the authoritative
 * completion marker, so the transcript shows exactly one success report.
 *
 * On reopen, the presentation is reconstructed from the PERSISTED transcript
 * alone, and the reconstruction has to re-derive which completion proposals
 * were authorized. Historically the ONLY durable evidence of a hold was the
 * `completion_continuation_control` runtime-control user message — which is a
 * MODEL-FACING continuation prompt. A hold that did not dispatch a
 * continuation therefore left no durable trace, so the held proposal was
 * restored as an authoritative completion (1 authorized commit → 2..N success
 * cards after reopen).
 *
 * The invariant this module serves:
 *
 *     A(e) = L(e) = H(e)          (authorized = live published = restored)
 *
 * WHAT THIS IS NOT
 * ----------------
 *   - NOT a continuation: nothing here dispatches provider work, enqueues a
 *     prompt, allocates a scheduling round, or delivers a background result.
 *   - NOT model-visible: `displayOnly: true` makes the record inert for model
 *     request construction — `messageToAgentMessages` returns `[]` for it, so
 *     the record can never enter a provider prompt.
 *   - NOT a second completion authority, a new event store, or a generic
 *     transcript mutation API. It records ONE bounded fact that the host's own
 *     authority decision already produced.
 *
 * LIFECYCLE SEMANTICS
 * -------------------
 * A hold record supports `PROPOSED → HELD → COMMITTED`: it defers ONE
 * identified proposal, it never permanently suppresses it. A later
 * authorization of the SAME proposal is a legitimate successor state and the
 * reader's nearest-eligible-prior-completion correlation already expresses
 * that (one hold defers exactly one proposal, and a later episode's hold never
 * revokes an earlier episode's committed completion).
 *
 * ABSENCE IS NOT COMMITMENT
 * -------------------------
 * For histories written by this writer, the durable record distinguishes
 * positive commitment from withheld authority. Absence of a hold record on a
 * pre-existing (legacy) history is NOT treated as proof of commitment by the
 * reader; legacy compatibility is qualified separately.
 */

import type { MessageWithMetadata } from "@cline/shared";

/**
 * The structural discriminator the presentation layer already reads to classify
 * a persisted runtime-control record as a completion hold.
 *
 * Reused — not replaced — so the durable record needs no new reader vocabulary
 * and can never be confused with a user-authored message carrying the same
 * words (the reader additionally requires `runtimeAuthority:
 * "host_runtime_control"`, which a user message cannot mint).
 */
export const HELD_COMPLETION_PROVENANCE_KIND = "completion_continuation_control" as const;

/**
 * The authority class of the record's producer. A model/user message cannot
 * carry this value through the supported user-input envelope, so it is the
 * trust boundary that keeps the record host-owned.
 */
export const HELD_COMPLETION_PROVENANCE_AUTHORITY = "host_runtime_control" as const;

/** Metadata key carrying the bounded provenance payload (identity only). */
export const HELD_COMPLETION_PROVENANCE_METADATA_KEY = "heldCompletionProvenance" as const;

/**
 * The stable identity of ONE held completion proposal.
 *
 * `completionId` identifies the proposal (the completion attempt itself), and
 * `episodeEpoch` identifies the completion episode it belongs to. Both are
 * required: deduplicating on `taskId` alone would conflate successive
 * legitimate completions in one session, and deduplicating on report text
 * would conflate distinct proposals that happen to share a summary.
 */
export interface HeldCompletionProvenance {
	/** Session that owns the proposal. Never crosses a session boundary. */
	sessionId: string;
	/** Task that owns the proposal (may equal the session id). */
	taskId: string;
	/** Stable identity of the withheld completion proposal. */
	completionId: string;
	/** Completion episode boundary the proposal belongs to. */
	episodeEpoch: number;
	/**
	 * The authority's own hold reason, when it reported one. Recorded for
	 * diagnosis only — the reader's classification depends on identity, never
	 * on this string.
	 */
	reason?: string;
	/**
	 * Monotonic observation counter for the SAME proposal, so a duplicate hold
	 * observation is idempotent (same `(completionId, episodeEpoch,
	 * observationSeq)` triple ⇒ same logical state).
	 */
	observationSeq?: number;
}

/** True when `value` is a well-formed provenance payload. */
export function isHeldCompletionProvenance(value: unknown): value is HeldCompletionProvenance {
	if (!value || typeof value !== "object") return false;
	const candidate = value as Record<string, unknown>;
	return (
		typeof candidate.sessionId === "string" &&
		candidate.sessionId.length > 0 &&
		typeof candidate.taskId === "string" &&
		typeof candidate.completionId === "string" &&
		candidate.completionId.length > 0 &&
		typeof candidate.episodeEpoch === "number" &&
		Number.isFinite(candidate.episodeEpoch)
	);
}

/**
 * Extract the provenance payload from a persisted message, if it carries one.
 * Structural — never text-based.
 */
export function readHeldCompletionProvenance(
	message: unknown,
): HeldCompletionProvenance | undefined {
	if (!message || typeof message !== "object") return undefined;
	const metadata = (message as { metadata?: Record<string, unknown> }).metadata;
	if (!metadata) return undefined;
	if (metadata.runtimeAuthority !== HELD_COMPLETION_PROVENANCE_AUTHORITY) return undefined;
	if (metadata.kind !== HELD_COMPLETION_PROVENANCE_KIND) return undefined;
	const payload = metadata[HELD_COMPLETION_PROVENANCE_METADATA_KEY];
	return isHeldCompletionProvenance(payload) ? payload : undefined;
}

/**
 * Stable deduplication key for one provenance observation.
 *
 * Identity-bound: two records are the same logical state iff they name the same
 * session, the same task, the same proposal, the same episode and the same
 * observation counter.
 */
export function heldCompletionProvenanceKey(provenance: HeldCompletionProvenance): string {
	return [
		provenance.sessionId,
		provenance.taskId,
		provenance.completionId,
		String(provenance.episodeEpoch),
		String(provenance.observationSeq ?? 0),
	].join("\u0000");
}

/**
 * Build the durable, host-owned, display-only transcript record for a held
 * completion proposal.
 *
 * The record is a `displayOnly` user-role message so that:
 *   - `messageToAgentMessages` drops it (never enters model-facing messages);
 *   - the presentation layer's existing runtime-control pre-scan classifies it
 *     as a hold for the nearest eligible prior completion proposal.
 */
export function buildHeldCompletionProvenanceMessage(
	provenance: HeldCompletionProvenance,
	now: number = Date.now(),
): MessageWithMetadata {
	return {
		id: `held-completion-${provenance.completionId}-${provenance.episodeEpoch}-${provenance.observationSeq ?? 0}`,
		role: "user",
		content: [
			{
				type: "text",
				text: `[runtime-control: ${HELD_COMPLETION_PROVENANCE_KIND}] held completion proposal ${provenance.completionId} (episode ${provenance.episodeEpoch})`,
			},
		],
		ts: now,
		metadata: {
			// Inert for model input construction — see the module docblock.
			displayOnly: true,
			// The host-authority trust boundary the reader requires.
			runtimeAuthority: HELD_COMPLETION_PROVENANCE_AUTHORITY,
			kind: HELD_COMPLETION_PROVENANCE_KIND,
			[HELD_COMPLETION_PROVENANCE_METADATA_KEY]: provenance,
		},
	} as MessageWithMetadata;
}
