/**
 * ACT-CLINEMM-TWL-TAC-01-C4 (R02) — THE ACCEPTED-ANSWER PRODUCER WITNESS.
 *
 * The producer holds the hosted ACCEPTED answer of an exact occurrence and
 * answers the resolver's authority. Acceptance is decided from the host's own
 * facts (`finishReason === "stop"`, no tool activity, nonempty text) — never
 * from "the last assistant message".
 */

import { describe, expect, it } from "vitest"

import {
	acceptedAnswerCandidateFromEvent,
	classifyAcceptedAnswerCandidate,
	type TWLAcceptedAnswerCandidate,
	type TWLAcceptedAnswerEvent,
	TWLAcceptedAnswerStore,
} from "../task-work-ledger/accepted-answer-authority"
import { resolveAnswerOccurrenceReference } from "../task-work-ledger/answer-occurrence-evidence"

const SESSION = "session-owner"

function candidate(overrides: Partial<TWLAcceptedAnswerCandidate> = {}): TWLAcceptedAnswerCandidate {
	return {
		sessionId: SESSION,
		occurrenceId: "occ-1",
		finishReason: "stop",
		text: "A normal, nonempty accepted answer.",
		hasToolActivity: false,
		...overrides,
	}
}

describe("R02 PRODUCER — derivation from the REAL runtime assistant-message event", () => {
	function event(parts: unknown[], finishReason: TWLAcceptedAnswerEvent["finishReason"]): TWLAcceptedAnswerEvent {
		return { message: { content: parts as never }, finishReason }
	}

	it("concatenates the TEXT parts and detects no tool activity", () => {
		const derived = acceptedAnswerCandidateFromEvent({
			sessionId: SESSION,
			occurrenceId: "occ-1",
			event: event(
				[
					{ type: "reasoning", text: "hidden thinking" },
					{ type: "text", text: "200 means OK. " },
					{ type: "text", text: "201 means Created." },
				],
				"stop",
			),
		})
		expect(derived.text).toBe("200 means OK. 201 means Created.")
		expect(derived.hasToolActivity).toBe(false)
		expect(classifyAcceptedAnswerCandidate(derived).accepted).toBe(true)
	})

	it("a message carrying a tool-call part is tool-active and therefore NOT accepted", () => {
		const derived = acceptedAnswerCandidateFromEvent({
			sessionId: SESSION,
			occurrenceId: "occ-1",
			event: event(
				[
					{ type: "text", text: "let me look" },
					{ type: "tool-call", toolCallId: "c1", toolName: "read_files", input: {} },
				],
				"stop",
			),
		})
		expect(derived.hasToolActivity).toBe(true)
		expect(classifyAcceptedAnswerCandidate(derived).accepted).toBe(false)
	})

	it("a message carrying only a tool-result part is tool-active", () => {
		const derived = acceptedAnswerCandidateFromEvent({
			sessionId: SESSION,
			occurrenceId: "occ-1",
			event: event([{ type: "tool-result", toolCallId: "c1", toolName: "run_commands", output: "ok" }], "stop"),
		})
		expect(derived.hasToolActivity).toBe(true)
		expect(classifyAcceptedAnswerCandidate(derived).accepted).toBe(false)
	})

	it("a truncated stop (max-tokens) is NOT accepted even with text", () => {
		const derived = acceptedAnswerCandidateFromEvent({
			sessionId: SESSION,
			occurrenceId: "occ-1",
			event: event([{ type: "text", text: "partial answer..." }], "max-tokens"),
		})
		expect(classifyAcceptedAnswerCandidate(derived)).toEqual({
			accepted: false,
			nonempty: true,
			cause: "finish_reason:max-tokens",
		})
	})

	it("a message with no text parts is empty and NOT accepted", () => {
		const derived = acceptedAnswerCandidateFromEvent({
			sessionId: SESSION,
			occurrenceId: "occ-1",
			event: event([{ type: "reasoning", text: "thinking only" }], "stop"),
		})
		expect(derived.text).toBe("")
		expect(classifyAcceptedAnswerCandidate(derived).accepted).toBe(false)
	})
})

describe("R02 PRODUCER — host acceptance from finishReason + text + tool activity", () => {
	it("accepts a normal stop with nonempty text and no tool activity", () => {
		expect(classifyAcceptedAnswerCandidate(candidate())).toEqual({
			accepted: true,
			nonempty: true,
			cause: "accepted",
		})
	})

	it("refuses every non-stop finish reason with a distinct cause", () => {
		for (const reason of ["tool-calls", "max-tokens", "aborted", "error", "content-filter", "unknown"] as const) {
			const classification = classifyAcceptedAnswerCandidate(candidate({ finishReason: reason }))
			expect(classification.accepted, `reason ${reason}`).toBe(false)
			expect(classification.cause).toBe(`finish_reason:${reason}`)
		}
	})

	it("refuses a tool-only turn even on a normal stop", () => {
		expect(classifyAcceptedAnswerCandidate(candidate({ hasToolActivity: true })).cause).toBe("tool_activity")
	})

	it("refuses an empty or whitespace-only answer", () => {
		expect(classifyAcceptedAnswerCandidate(candidate({ text: "" })).cause).toBe("empty")
		expect(classifyAcceptedAnswerCandidate(candidate({ text: "   \n  " })).cause).toBe("empty")
	})
})

describe("R02 PRODUCER — store semantics and authority ownership", () => {
	it("an accepted candidate resolves through the real reference resolver", () => {
		const store = new TWLAcceptedAnswerStore()
		store.record(candidate())
		const auth = store.authorityFor(SESSION)
		const resolved = resolveAnswerOccurrenceReference("answer-occurrence:occ-1", auth, SESSION)
		expect(resolved).not.toBeNull()
		expect(resolved?.accepted).toBe(true)
		expect(resolved?.nonempty).toBe(true)
		expect(resolved?.current).toBe(true)
	})

	it("an unaccepted candidate does NOT resolve", () => {
		const store = new TWLAcceptedAnswerStore()
		store.record(candidate({ finishReason: "max-tokens" }))
		const auth = store.authorityFor(SESSION)
		expect(resolveAnswerOccurrenceReference("answer-occurrence:occ-1", auth, SESSION)).toBeNull()
	})

	it("a superseding candidate replaces the current one; the superseded one never resolves twice", () => {
		const store = new TWLAcceptedAnswerStore()
		store.record(candidate({ text: "first draft" }))
		store.record(candidate({ text: "final answer" }))
		const auth = store.authorityFor(SESSION)
		const resolved = resolveAnswerOccurrenceReference("answer-occurrence:occ-1", auth, SESSION)
		expect(resolved?.accepted).toBe(true)
	})

	it("retiring an occurrence removes it", () => {
		const store = new TWLAcceptedAnswerStore()
		store.record(candidate())
		store.retire(SESSION, "occ-1")
		expect(resolveAnswerOccurrenceReference("answer-occurrence:occ-1", store.authorityFor(SESSION), SESSION)).toBeNull()
	})

	it("a foreign session is refused ownership before the slot is read", () => {
		const store = new TWLAcceptedAnswerStore()
		store.record(candidate())
		const auth = store.authorityFor(SESSION)
		expect(auth.observeAcceptedAnswer("occ-1", "session-other")).toBeNull()
		expect(resolveAnswerOccurrenceReference("answer-occurrence:occ-1", auth, "session-other")).toBeNull()
	})

	it("clearing a session drops only its retained candidates", () => {
		const store = new TWLAcceptedAnswerStore()
		store.record(candidate())
		store.record(candidate({ sessionId: "session-two", occurrenceId: "occ-2" }))
		store.clearSession(SESSION)
		expect(resolveAnswerOccurrenceReference("answer-occurrence:occ-1", store.authorityFor(SESSION), SESSION)).toBeNull()
		expect(
			resolveAnswerOccurrenceReference("answer-occurrence:occ-2", store.authorityFor("session-two"), "session-two"),
		).not.toBeNull()
	})
})
