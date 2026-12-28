/**
 * ACT-CLINEMM-TWL-TAC-01-C4 (R02) — THE AUTHORIZED ANSWER-DELIVERY CONDITION.
 *
 * WHY THIS EXISTS
 * ---------------
 * The accepted-answer occurrence reference is a NARROW witness: the host
 * accepted a nonempty current answer for an exact task occurrence. It is NOT a
 * discharge of an arbitrary completion condition — it says nothing about
 * repository facts, an artifact, a build, a test run or an engineering
 * obligation.
 *
 * So the reference is admissible ONLY for the ONE completion condition that is
 * genuinely answer-shaped: the AUTHORIZED SEMANTIC ANSWER-DELIVERY condition.
 * For every other committed condition — a machine-checkable `exists:`/
 * `structure:` condition, a repository fact claim, an engineering obligation, or
 * an item with no authorized condition — an accepted-answer reference resolves
 * to NOTHING. A transcript can therefore never discharge a machine, engineering
 * or artifact obligation, whatever the model cites.
 *
 * THE TYPED CONDITION
 * -------------------
 * `answer-delivery` is a reserved, typed condition an authorized originator may
 * commit as an item's `verificationCondition`. It stays a SEMANTIC condition
 * (no host authority establishes the factual correctness of English prose), so
 * the incumbent assurance/policy rules are unchanged; what this module adds is
 * the narrow IDENTITY that lets the accepted-answer reference resolve for it
 * and only for it.
 *
 * Fail-closed: an absent, blank or unrecognised condition is NOT the authorized
 * answer-delivery condition.
 */

/** The reserved typed condition text of an authorized answer-delivery item. */
export const TWL_ANSWER_DELIVERY_CONDITION = "answer-delivery"

/**
 * Is `condition` the AUTHORIZED SEMANTIC ANSWER-DELIVERY condition?
 *
 * Exact match on the typed token after trimming. Prose that merely mentions or
 * describes answer delivery is NOT the typed condition: there is deliberately no
 * heuristic interpretation, so a model cannot talk its way into admitting an
 * accepted-answer reference by writing about delivery in a free-text claim.
 */
export function isAuthorizedAnswerDeliveryCondition(condition: string | null | undefined): boolean {
	if (typeof condition !== "string") return false
	return condition.trim() === TWL_ANSWER_DELIVERY_CONDITION
}
