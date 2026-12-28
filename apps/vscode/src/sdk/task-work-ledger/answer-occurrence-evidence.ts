/**
 * ACT-CLINEMM-TWL-TAC-01-C4 (R02) — THE ACCEPTED-ANSWER OCCURRENCE REFERENCE.
 *
 * THE DEFECT THIS CLOSES (RED at C4 entry, HEAD c37eb596d)
 * -------------------------------------------------------
 * An authorized ROOT-ONLY ANSWER-DELIVERY task has no file artifact and runs no
 * command, by construction. The incumbent `resolveEvidenceRef` admitted exactly
 * two disjoint kinds (`command-job:<jobId>` and a filesystem artifact inside the
 * authorized root), so an ACCEPTED NONEMPTY FINAL ANSWER could not be cited at
 * all and the semantic root could never settle before C10.
 *
 * WHAT THIS IS — AND WHAT IT IS NOT
 * ---------------------------------
 * A NARROW, typed reference that names ONE accepted-answer occurrence held by
 * the HOST authority. It is a THIRD disjoint kind:
 *
 *   - it is resolved ONLY against the host's accepted-answer authority;
 *   - it never falls back to filesystem or command-job interpretation, and those
 *     two kinds never fall back to it;
 *   - it witnesses that the host ACCEPTED a nonempty current answer for THIS
 *     occurrence — NOT the factual correctness of the English content;
 *   - it grants nothing by itself: the host decides whether an accepted-answer
 *     authority exists at all for the session/condition being settled.
 *
 * FAIL-CLOSED CONJUNCTION (each clause can only REMOVE authority):
 *   1. an authority is supplied;
 *   2. the reference is syntactically an answer-occurrence reference;
 *   3. it parses to exactly one occurrence id;
 *   4. the authority holds an observation for it;
 *   5. the observation is ACCEPTED (an unaccepted candidate is not evidence);
 *   6. the accepted answer is NONEMPTY;
 *   7. the observation is CURRENT (a superseded candidate is not evidence);
 *   8. the requesting session is identified AND is the observation's owner.
 */

export const TWL_ANSWER_OCCURRENCE_EVIDENCE_SCHEME = "answer-occurrence:"

/** The one reference form the model may cite for an accepted answer. */
export const TWL_ANSWER_OCCURRENCE_REFERENCE_FORMATS = [
	"accepted answer occurrence: answer-occurrence:<occurrenceId> (the host-accepted nonempty final answer of this task occurrence)",
] as const

/** ONE accepted-answer occurrence as the HOST authority reports it. */
export interface TWLAnswerOccurrenceObservation {
	/** The identity the authority holds for this occurrence. */
	readonly occurrenceId: string
	/** Whether the host ACCEPTED this candidate. Only an accepted one is admissible. */
	readonly accepted: boolean
	/** Whether the accepted answer is nonempty. */
	readonly nonempty: boolean
	/** Whether this is the CURRENT retained candidate for the occurrence. */
	readonly current: boolean
	/** The session that owns the occurrence. */
	readonly ownerSessionId: string | undefined
}

/**
 * The authority that owns accepted-answer observations.
 *
 * Deliberately narrow: it can report an observation, and nothing else. The host
 * supplies it ONLY when an authorized semantic answer-delivery condition is
 * being settled; with no authority supplied the reference resolves to nothing.
 */
export interface TWLAnswerOccurrenceAuthority {
	observeAcceptedAnswer(occurrenceId: string, ownerSessionId: string | undefined): TWLAnswerOccurrenceObservation | null
}

/** Is `ref` an accepted-answer occurrence reference? */
export function isAnswerOccurrenceEvidenceReference(ref: string): boolean {
	return typeof ref === "string" && ref.trim().startsWith(TWL_ANSWER_OCCURRENCE_EVIDENCE_SCHEME)
}

/**
 * The occurrence id an answer reference names, or `null` when unusable.
 *
 * Exactly one scheme prefix, a non-empty id, no whitespace and no doubled scheme
 * — the same syntax discipline the runtime reference uses.
 */
export function parseAnswerOccurrenceEvidenceReference(ref: string): { readonly occurrenceId: string } | null {
	if (!isAnswerOccurrenceEvidenceReference(ref)) return null
	const body = ref.trim().slice(TWL_ANSWER_OCCURRENCE_EVIDENCE_SCHEME.length)
	if (body.length === 0) return null
	if (body.includes(TWL_ANSWER_OCCURRENCE_EVIDENCE_SCHEME)) return null
	if (/\s/.test(body)) return null
	return { occurrenceId: body }
}

/**
 * Resolve an accepted-answer occurrence reference against the owning authority.
 *
 * Every failure resolves to `null` — never to a fabricated observation and never
 * to a partially-authorized one.
 */
export function resolveAnswerOccurrenceReference(
	ref: string,
	authority: TWLAnswerOccurrenceAuthority | undefined,
	ownerSessionId: string | undefined,
): TWLAnswerOccurrenceObservation | null {
	if (authority === undefined) return null
	const parsed = parseAnswerOccurrenceEvidenceReference(ref)
	if (parsed === null) return null
	let observed: TWLAnswerOccurrenceObservation | null
	try {
		observed = authority.observeAcceptedAnswer(parsed.occurrenceId, ownerSessionId)
	} catch {
		// A throwing authority grants nothing.
		return null
	}
	if (observed === null) return null
	if (observed.occurrenceId !== parsed.occurrenceId) return null
	// An unaccepted candidate is NOT evidence.
	if (observed.accepted !== true) return null
	// An accepted EMPTY answer is not an answer.
	if (observed.nonempty !== true) return null
	// A superseded candidate is not the current occurrence's answer.
	if (observed.current !== true) return null
	// Ownership fails closed: the requester must be identified and be the owner.
	if (typeof ownerSessionId !== "string" || ownerSessionId.length === 0) return null
	if (observed.ownerSessionId === undefined || observed.ownerSessionId.length === 0) return null
	if (observed.ownerSessionId !== ownerSessionId) return null
	return observed
}
