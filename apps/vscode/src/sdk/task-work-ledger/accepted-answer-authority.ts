/**
 * ACT-CLINEMM-TWL-TAC-01-C4 (R02) — THE ACCEPTED-ANSWER OCCURRENCE PRODUCER.
 *
 * WHAT THIS IS
 * ------------
 * The host-side AUTHORITY that backs the narrow `answer-occurrence:` evidence
 * reference. It holds the ACCEPTED, NONEMPTY, CURRENT final answer of an exact
 * task occurrence, and answers `observeAcceptedAnswer(occurrenceId, sessionId)`
 * for the resolver in `answer-occurrence-evidence.ts`.
 *
 * GROUNDING — HOST-AUTHORITATIVE ACCEPTANCE, NOT "THE LAST MESSAGE"
 * ----------------------------------------------------------------
 * A candidate is recorded from the runtime's OWN `assistant-message` event
 * (`sdk/packages/agents/src/agent-runtime.ts::recordAssistantMessage`), which
 * carries the message, its `finishReason` and the run snapshot, and which the
 * runtime emits BEFORE it consults the completion gate. The host decides
 * ACCEPTANCE from those facts alone:
 *
 *   - `finishReason === "stop"`      — the model finished normally;
 *   - NO tool activity               — a tool-only turn is not a delivered answer;
 *   - NONEMPTY text                  — an empty message is not an answer.
 *
 * Every other finish reason is REFUSED with a distinct cause: `tool-calls`
 * (tool-only), `max-tokens` (truncated), `aborted` (interrupted), `error`,
 * `content-filter` and `unknown`. A retry re-records a candidate, a superseding
 * candidate REPLACES the current one, and a retired occurrence is dropped — so
 * an absent, partial, intermediate, superseded or stale candidate can never be
 * reported as the accepted answer.
 *
 * IT NEVER PICKS A MESSAGE ITSELF. There is no "last assistant message"
 * fallback in this module: an occurrence has an accepted answer only because
 * the host observation said so.
 */

import type { AgentMessage, AgentModelFinishReason } from "@cline/shared"

import type { TWLAnswerOccurrenceAuthority, TWLAnswerOccurrenceObservation } from "./answer-occurrence-evidence"

/**
 * The assistant-message facts the runtime actually emits.
 *
 * This is exactly the `assistant-message` runtime event payload
 * (`sdk/packages/shared/src/agent.ts`), narrowed to what acceptance needs:
 * the message parts and the provider finish reason.
 */
export interface TWLAcceptedAnswerEvent {
	readonly message: Pick<AgentMessage, "content">
	readonly finishReason: AgentModelFinishReason
}

/**
 * Derive a candidate answer from the REAL runtime event.
 *
 * The text is the concatenation of the message's TEXT parts; tool activity is
 * the presence of a tool-call or tool-result part. Nothing is guessed: a
 * message with no text part has empty text, and a message carrying a tool part
 * is tool-active.
 */
export function acceptedAnswerCandidateFromEvent(input: {
	readonly sessionId: string
	readonly occurrenceId: string
	readonly event: TWLAcceptedAnswerEvent
}): TWLAcceptedAnswerCandidate {
	let text = ""
	let hasToolActivity = false
	for (const part of input.event.message.content) {
		if (part.type === "text") {
			text += part.text
		} else if (part.type === "tool-call" || part.type === "tool-result") {
			hasToolActivity = true
		}
	}
	return {
		sessionId: input.sessionId,
		occurrenceId: input.occurrenceId,
		finishReason: input.event.finishReason,
		text,
		hasToolActivity,
	}
}

/** ONE candidate answer as the host observed it at the runtime event. */
export interface TWLAcceptedAnswerCandidate {
	readonly sessionId: string
	readonly occurrenceId: string
	readonly finishReason: AgentModelFinishReason
	readonly text: string
	readonly hasToolActivity: boolean
}

export interface TWLAcceptedAnswerClassification {
	readonly accepted: boolean
	readonly nonempty: boolean
	readonly cause: string
}

/**
 * Decide whether a candidate is an ACCEPTED answer, from the host's own facts.
 *
 * Fail-closed: only a normal stop with text and no tool activity is accepted.
 */
export function classifyAcceptedAnswerCandidate(candidate: TWLAcceptedAnswerCandidate): TWLAcceptedAnswerClassification {
	const nonempty = candidate.text.trim().length > 0
	if (candidate.finishReason !== "stop") {
		return { accepted: false, nonempty, cause: `finish_reason:${candidate.finishReason}` }
	}
	if (candidate.hasToolActivity) {
		return { accepted: false, nonempty, cause: "tool_activity" }
	}
	if (!nonempty) {
		return { accepted: false, nonempty: false, cause: "empty" }
	}
	return { accepted: true, nonempty: true, cause: "accepted" }
}

interface RetainedCandidate {
	readonly sessionId: string
	readonly observation: TWLAnswerOccurrenceObservation
}

/**
 * Bounded, in-memory per-session store of retained answer candidates.
 *
 * One slot per occurrence, so a superseding candidate replaces the current one
 * and the superseded candidate can no longer resolve. Retiring an occurrence or
 * a session drops its slot. Nothing is persisted and nothing is consulted by
 * the kernel — this is an OBSERVATION authority only.
 */
export class TWLAcceptedAnswerStore {
	private readonly slots = new Map<string, RetainedCandidate>()

	private static key(sessionId: string, occurrenceId: string): string {
		return `${sessionId}\u0000${occurrenceId}`
	}

	/** Record a host-observed candidate; returns its classification. */
	record(candidate: TWLAcceptedAnswerCandidate): TWLAcceptedAnswerClassification {
		const classification = classifyAcceptedAnswerCandidate(candidate)
		this.slots.set(TWLAcceptedAnswerStore.key(candidate.sessionId, candidate.occurrenceId), {
			sessionId: candidate.sessionId,
			observation: {
				occurrenceId: candidate.occurrenceId,
				accepted: classification.accepted,
				nonempty: classification.nonempty,
				current: true,
				ownerSessionId: candidate.sessionId,
			},
		})
		return classification
	}

	/** Retire one occurrence (e.g. the occurrence ended or was superseded wholesale). */
	retire(sessionId: string, occurrenceId: string): void {
		this.slots.delete(TWLAcceptedAnswerStore.key(sessionId, occurrenceId))
	}

	/** Drop every retained candidate of a session (session disposal / restore). */
	clearSession(sessionId: string): void {
		for (const [key, retained] of this.slots) {
			if (retained.sessionId === sessionId) this.slots.delete(key)
		}
	}

	/** The acceptance authority the resolver consults, bound to one session. */
	authorityFor(sessionId: string): TWLAnswerOccurrenceAuthority {
		return {
			observeAcceptedAnswer: (occurrenceId, ownerSessionId) => {
				// Ownership fails closed BEFORE the slot is read: a requester that
				// is not the owning session learns nothing.
				if (typeof ownerSessionId !== "string" || ownerSessionId !== sessionId) return null
				const retained = this.slots.get(TWLAcceptedAnswerStore.key(sessionId, occurrenceId))
				return retained === undefined ? null : retained.observation
			},
		}
	}
}

/**
 * Per-session store registry — ONE store per session identity, in memory only.
 *
 * This is the production registry the runtime event seam writes into and the
 * binding's evidence authority reads from. It holds no durable state and is
 * consulted by nothing but the resolver.
 */
const storesBySession = new Map<string, TWLAcceptedAnswerStore>()

function storeFor(sessionId: string): TWLAcceptedAnswerStore {
	let store = storesBySession.get(sessionId)
	if (store === undefined) {
		store = new TWLAcceptedAnswerStore()
		storesBySession.set(sessionId, store)
	}
	return store
}

/** The acceptance authority for a session (never null; empty until recorded). */
export function acceptedAnswerAuthorityForSession(sessionId: string): TWLAnswerOccurrenceAuthority {
	return storeFor(sessionId).authorityFor(sessionId)
}

/**
 * Record a host-observed candidate for a session from the REAL runtime event.
 *
 * Returns the classification so a caller can log/diagnose; it never throws and
 * never guesses a message.
 */
export function recordAcceptedAnswerFromEvent(input: {
	readonly sessionId: string
	readonly occurrenceId: string
	readonly event: TWLAcceptedAnswerEvent
}): TWLAcceptedAnswerClassification {
	return storeFor(input.sessionId).record(
		acceptedAnswerCandidateFromEvent({
			sessionId: input.sessionId,
			occurrenceId: input.occurrenceId,
			event: input.event,
		}),
	)
}

/** Drop a session's retained candidates (session disposal / restore boundary). */
export function clearAcceptedAnswersForSession(sessionId: string): void {
	const store = storesBySession.get(sessionId)
	if (store !== undefined) {
		store.clearSession(sessionId)
		storesBySession.delete(sessionId)
	}
}
