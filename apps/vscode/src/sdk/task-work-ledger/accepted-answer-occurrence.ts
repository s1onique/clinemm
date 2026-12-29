/**
 * ACT-CLINEMM-TWL-TAC-01-C4 (R02) — ACCEPTED-ANSWER OCCURRENCE EVIDENCE.
 *
 * THE GAP THIS CLOSES
 * -------------------
 * The evidence-reference contract had two carriers: a FILESYSTEM artifact
 * (`host-verification.ts`) and a RUNTIME command observation
 * (`runtime-evidence-reference.ts`, `command-job:<jobId>`). An answer-only task
 * has NEITHER: the operator asked a question, the host authorized no machine
 * work, no file is written and no command is run.
 *
 * The recorded R02 RED is the consequence. A real root-only answer-delivery
 * task reached through the repaired ingress produced a nonempty accepted final
 * answer, and the ONLY lawful settlement route refused it:
 * `attestation_evidence_unresolved:root` for `accepted-answer:<id>`, and
 * `missing_required_argument:evidenceRefs` for no reference at all — while the
 * completion gate held the task open forever.
 *
 * A reference is a NAME for an observation the host already holds. This module
 * adds the third carrier: the answer the runtime ACCEPTED as this task's final
 * answer, retained by the host.
 *
 * WHAT THIS IS NOT
 * ----------------
 *   - NOT a new transcript store. The occurrence retains only identity and a
 *     length; the answer text stays in the incumbent runtime transcript.
 *   - NOT a truth oracle. It witnesses that a nonempty answer was ACCEPTED by
 *     the runtime for THIS occurrence; it says nothing about the factual
 *     correctness of the English content.
 *   - NOT a general semantic-evidence bypass. It resolves ONLY for the ONE
 *     authorized semantic ANSWER-DELIVERY condition of the ROOT item, and never
 *     for a machine, engineering or repository-fact condition.
 *
 * THE SEPARATIONS CONSERVED
 * -------------------------
 *   1. `assistant-message` is emitted on nonaccepted paths too, so the event's
 *      mere existence is NOT acceptance. A message is a CANDIDATE only when its
 *      finish reason is the accepted class, it carries nonempty text and it
 *      carries no tool call. It becomes the ACCEPTED occurrence only at the
 *      runtime's own completion boundary (the completion gate consultation),
 *      which an interrupted / steered turn never reaches.
 *   2. A candidate is identified by (session, runId, iteration, sequence), so a
 *      reference names ONE execution occurrence, not "the last message".
 *   3. Only the CURRENT accepted occurrence is citable. A later accepted answer
 *      SUPERSEDES the earlier one; a foreign session, a stale identity, an
 *      evicted or freed session resolve to nothing.
 */

import { createHash } from "node:crypto"

/**
 * The scheme prefix that marks a reference as naming an ACCEPTED ANSWER
 * occurrence rather than a filesystem artifact or a command observation.
 *
 * Disjoint from the other two schemes: an invalid accepted-answer reference is
 * never re-interpreted as a path or as a job id, and vice versa.
 */
export const TWL_ACCEPTED_ANSWER_EVIDENCE_SCHEME = "accepted-answer:"

/** The reference form the model may cite for an accepted answer. */
export const TWL_ACCEPTED_ANSWER_EVIDENCE_REFERENCE_FORMATS = [
	"The task's accepted final answer: accepted-answer:<occurrenceId> — the occurrence id is published with the completion hold that names THIS session's current accepted answer. Only the CURRENT accepted answer of an answer-delivery task resolves.",
] as const

/**
 * THE ONE AUTHORIZED SEMANTIC ANSWER-DELIVERY CONDITION.
 *
 * It is committed by the HOST at the trusted operator/host condition seam when
 * the operator explicitly chose the per-task scope `answer-only`, and only
 * then: an unspecified (UNESTABLISHED) or repository-fact task never receives
 * it, so lack of an engineering grant can never by itself turn the transcript
 * into settlement evidence.
 *
 * It is prose (no reserved machine prefix), so it classifies as a semantic
 * claim and is settled by the INCUMBENT semantic attestation path — with the
 * incumbent identity, evidence and dependency predicates unchanged.
 */
export const TWL_ANSWER_DELIVERY_CONDITION =
	"answer-delivery: the task's requested answer is delivered as this task's accepted final answer"

/** The only item whose authorized condition may be the delivery condition. */
export const TWL_ANSWER_DELIVERY_ITEM_ID = "root"

/**
 * ONE authoritative accepted-answer occurrence, as resolved from the owning
 * authority. Deliberately narrow: it can never smuggle transcript text,
 * capability or a path into the attestation path.
 */
export interface TWLAnswerOccurrence {
	/** Stable identity of THIS accepted answer occurrence. */
	readonly occurrenceId: string
	/** The session whose runtime accepted the answer (the owner). */
	readonly sessionId: string
	/** The task identity the occurrence is bound to. */
	readonly taskId: string
	/** The runtime's own run identity (`run-started` / snapshot). */
	readonly runId: string | undefined
	/** The runtime iteration the accepted answer was recorded in. */
	readonly iteration: number
	/** The provider finish reason the runtime accepted it with. */
	readonly finishReason: string
	/** Length of the retained answer text (never the text itself). */
	readonly textLength: number
}

/**
 * The item/condition context the coordinator resolves a reference FOR.
 *
 * The answer occurrence resolves ONLY against the authorized answer-delivery
 * condition of the root item; the context is supplied by the coordinator from
 * COMMITTED state, never by the model.
 */
export interface TWLAnswerOccurrenceEvidenceContext {
	readonly itemId: string | undefined
	readonly condition: string | null | undefined
}

/** The authority that owns accepted-answer occurrences. */
export interface TWLAnswerOccurrenceAuthority {
	/**
	 * The authoritative CURRENT accepted occurrence for `occurrenceId`, or
	 * `null` when the authority holds no such current occurrence for this owner.
	 */
	observeAcceptedAnswer(occurrenceId: string, ownerSessionId: string | undefined): TWLAnswerOccurrence | null
}

/**
 * Is `ref` an ACCEPTED-ANSWER evidence reference?
 *
 * The decision is made on the SCHEME, before any filesystem or runtime
 * interpretation, so an invalid accepted-answer reference can never be
 * re-interpreted as a path or as a command job id.
 */
export function isAcceptedAnswerEvidenceReference(ref: string): boolean {
	return typeof ref === "string" && ref.trim().startsWith(TWL_ACCEPTED_ANSWER_EVIDENCE_SCHEME)
}

/**
 * The occurrence identity a reference names, or `null` when the reference is
 * syntactically unusable. Exactly one scheme prefix, then a non-empty id with
 * no whitespace and no second scheme prefix.
 */
export function parseAcceptedAnswerEvidenceReference(ref: string): { readonly occurrenceId: string } | null {
	if (!isAcceptedAnswerEvidenceReference(ref)) return null
	const body = ref.trim().slice(TWL_ACCEPTED_ANSWER_EVIDENCE_SCHEME.length)
	if (body.length === 0) return null
	if (body.includes(TWL_ACCEPTED_ANSWER_EVIDENCE_SCHEME)) return null
	if (/\s/.test(body)) return null
	return { occurrenceId: body }
}

/**
 * Resolve an accepted-answer evidence reference.
 *
 * The resolution is a CLOSED CONJUNCTION; every clause can only REMOVE
 * authority:
 *
 *   1. an authority is in force;
 *   2. the reference parses to exactly one occurrence id;
 *   3. the REQUESTING session is identified;
 *   4. the item whose settlement is being evidenced is the ROOT;
 *   5. that item's COMMITTED condition is the authorized semantic
 *      ANSWER-DELIVERY condition — the ONLY condition this carrier may
 *      discharge;
 *   6. the authority holds an accepted occurrence for that id that is CURRENT
 *      for this owner session and belongs to it.
 *
 * A foreign session, a superseded occurrence, an evicted occurrence, a
 * never-accepted candidate and a different condition all resolve to `null`.
 */
export function resolveAcceptedAnswerEvidenceReference(
	ref: string,
	authority: TWLAnswerOccurrenceAuthority | undefined,
	ownerSessionId: string | undefined,
	context: TWLAnswerOccurrenceEvidenceContext | undefined,
): TWLAnswerOccurrence | null {
	if (authority === undefined) return null
	const parsed = parseAcceptedAnswerEvidenceReference(ref)
	if (parsed === null) return null
	if (typeof ownerSessionId !== "string" || ownerSessionId.length === 0) return null
	if (context === undefined) return null
	if (context.itemId !== TWL_ANSWER_DELIVERY_ITEM_ID) return null
	const condition = typeof context.condition === "string" ? context.condition.trim() : ""
	if (condition !== TWL_ANSWER_DELIVERY_CONDITION) return null
	let observed: TWLAnswerOccurrence | null
	try {
		observed = authority.observeAcceptedAnswer(parsed.occurrenceId, ownerSessionId)
	} catch {
		// A throwing authority grants nothing.
		return null
	}
	if (observed === null) return null
	if (observed.occurrenceId !== parsed.occurrenceId) return null
	if (observed.sessionId !== ownerSessionId) return null
	return observed
}

// -- the host-retained occurrence authority --------------------------------

/**
 * A recorded assistant message that has NOT yet become an accepted answer.
 *
 * It is retained only for the window between `assistant-message` and the
 * runtime's OWN completion boundary, which promotes it. An interrupted turn,
 * a tool-calling turn, a truncated/error turn and an empty turn never become
 * candidates at all, so they can never be promoted.
 */
interface TWLAnswerCandidate {
	readonly runId: string | undefined
	readonly iteration: number
	readonly finishReason: string
	readonly textLength: number
}

interface TWLRetainedAnswerState {
	readonly candidate: TWLAnswerCandidate | null
	readonly current: TWLAnswerOccurrence | null
	readonly sequence: number
}

/**
 * BOUNDED per-session retention: ONE current accepted occurrence and ONE
 * pending candidate per session. Nothing is persisted, nothing is appended, no
 * transcript copy is kept: the answer text stays where the runtime put it.
 */
const retainedAnswersBySession = new Map<string, TWLRetainedAnswerState>()

function mintOccurrenceId(sessionId: string, sequence: number, candidate: TWLAnswerCandidate): string {
	const digest = createHash("sha256")
		.update(
			[
				"twl-accepted-answer-occurrence",
				sessionId,
				candidate.runId ?? "",
				String(candidate.iteration),
				String(sequence),
				String(candidate.textLength),
			].join("\u0000"),
		)
		.digest("hex")
		.slice(0, 16)
	return `answer-${sequence}-${digest}`
}

/**
 * Record ONE assistant message the runtime emitted for a session.
 *
 * The acceptance class is adjudicated HERE, once: the provider finish reason
 * must be the accepted class, the message must carry nonempty text and it must
 * carry NO tool call. Any other message leaves NO candidate, so it can never
 * become an accepted answer.
 *
 * The candidate is NOT yet citable: `confirmAcceptedAnswerAtCompletionBoundary`
 * promotes it, and only the runtime's completion boundary reaches that.
 */
export function retainAnswerCandidateForSession(input: {
	readonly sessionId: string
	readonly runId: string | undefined
	readonly iteration: number
	readonly finishReason: string
	readonly text: string
	readonly hasToolCall: boolean
}): void {
	const sessionId = typeof input.sessionId === "string" ? input.sessionId : ""
	if (sessionId.length === 0) return
	const previous = retainedAnswersBySession.get(sessionId)
	const textLength = typeof input.text === "string" ? input.text.trim().length : 0
	const acceptedClass = input.finishReason === "stop" && !input.hasToolCall && textLength > 0
	retainedAnswersBySession.set(sessionId, {
		candidate: acceptedClass
			? { runId: input.runId, iteration: input.iteration, finishReason: input.finishReason, textLength }
			: null,
		// A non-accepted message neither becomes citable nor erases an accepted
		// answer that is already current: it simply supplies no candidate.
		current: previous?.current ?? null,
		sequence: previous?.sequence ?? 0,
	})
}

/**
 * THE RUNTIME'S OWN COMPLETION BOUNDARY.
 *
 * Called when the runtime consults the completion gate — the moment it has
 * accepted a tool-less, non-interrupted turn as its completion attempt. The
 * pending candidate (if any) becomes the session's CURRENT accepted occurrence;
 * a previously accepted occurrence is SUPERSEDED and its identity stops
 * resolving.
 *
 * An idempotent confirmation: consulting the gate again without a new message
 * leaves the same occurrence current.
 */
export function confirmAcceptedAnswerAtCompletionBoundary(sessionId: string | undefined): TWLAnswerOccurrence | null {
	if (typeof sessionId !== "string" || sessionId.length === 0) return null
	const state = retainedAnswersBySession.get(sessionId)
	if (state === undefined) return null
	const candidate = state.candidate
	if (candidate === null) return state.current
	const sequence = state.sequence + 1
	const occurrence: TWLAnswerOccurrence = {
		occurrenceId: mintOccurrenceId(sessionId, sequence, candidate),
		sessionId,
		taskId: sessionId,
		runId: candidate.runId,
		iteration: candidate.iteration,
		finishReason: candidate.finishReason,
		textLength: candidate.textLength,
	}
	retainedAnswersBySession.set(sessionId, { candidate: null, current: occurrence, sequence })
	return occurrence
}

/**
 * THE PRODUCTION RUNTIME-EVENT OBSERVATION BOUNDARY.
 *
 * `assistant-message` carries the runtime's own snapshot/iteration/message/
 * finishReason. This seam reads exactly those fields and hands them to
 * `retainAnswerCandidateForSession`, which adjudicates the ACCEPTANCE CLASS.
 * Any other event is ignored. It retains a CANDIDATE only — promotion happens
 * at the runtime's own completion boundary.
 */
export function observeAcceptedAnswerRuntimeEvent(
	sessionId: string,
	event: {
		readonly type?: unknown
		readonly iteration?: unknown
		readonly finishReason?: unknown
		readonly snapshot?: { readonly runId?: unknown } | undefined
		readonly message?: { readonly content?: unknown } | undefined
	},
	fallbackRunId?: string | undefined,
): void {
	if (typeof sessionId !== "string" || sessionId.length === 0) return
	if (event?.type !== "assistant-message") return
	const content = Array.isArray(event.message?.content) ? (event.message?.content as readonly unknown[]) : []
	const text = content
		.map((part) => {
			const candidate = part as { type?: unknown; text?: unknown } | null
			return candidate?.type === "text" && typeof candidate.text === "string" ? candidate.text : ""
		})
		.join("")
	const hasToolCall = content.some((part) => (part as { type?: unknown } | null)?.type === "tool-call")
	const snapshotRunId = typeof event.snapshot?.runId === "string" ? event.snapshot.runId : undefined
	retainAnswerCandidateForSession({
		sessionId,
		runId: snapshotRunId ?? fallbackRunId,
		iteration: typeof event.iteration === "number" ? event.iteration : 0,
		finishReason: typeof event.finishReason === "string" ? event.finishReason : "unknown",
		text,
		hasToolCall,
	})
}

/** The CURRENT accepted occurrence for a session, if the host holds one. */
export function currentAcceptedAnswerOccurrence(sessionId: string | undefined): TWLAnswerOccurrence | null {
	if (typeof sessionId !== "string" || sessionId.length === 0) return null
	return retainedAnswersBySession.get(sessionId)?.current ?? null
}

/** Release the retained occurrence of a session that is being disposed. */
export function forgetAcceptedAnswerOccurrence(sessionId: string | undefined): void {
	if (typeof sessionId !== "string" || sessionId.length === 0) return
	retainedAnswersBySession.delete(sessionId)
}

/** Test-only full reset. */
export function forgetAllAcceptedAnswerOccurrencesForTesting(): void {
	retainedAnswersBySession.clear()
}

/**
 * The production authority over the retained accepted-answer occurrences.
 *
 * It answers for the CURRENT occurrence of the OWNER session only: a foreign
 * session's identity, a superseded occurrence and a freed session all resolve
 * to `null`, and it never synthesizes an occurrence.
 */
export const ACCEPTED_ANSWER_OCCURRENCE_AUTHORITY: TWLAnswerOccurrenceAuthority = {
	observeAcceptedAnswer(occurrenceId, ownerSessionId) {
		if (typeof occurrenceId !== "string" || occurrenceId.length === 0) return null
		if (typeof ownerSessionId !== "string" || ownerSessionId.length === 0) return null
		const current = retainedAnswersBySession.get(ownerSessionId)?.current ?? null
		if (current === null) return null
		if (current.occurrenceId !== occurrenceId) return null
		if (current.sessionId !== ownerSessionId) return null
		return current
	},
}
