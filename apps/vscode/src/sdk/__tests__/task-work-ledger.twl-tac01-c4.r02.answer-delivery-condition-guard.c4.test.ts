/**
 * ACT-CLINEMM-TWL-TAC-01-C4 (R02) — THE ANSWER-DELIVERY CONDITION GUARD.
 *
 * The accepted-answer reference is admissible ONLY for the authorized semantic
 * answer-delivery condition. This witness pins the fail-closed identity that
 * the coordinator guard (coordinator.ts, attestSemanticCompletion) relies on:
 * the typed token `answer-delivery` and NOTHING that merely talks about it.
 */

import { describe, expect, it } from "vitest"

import { isAuthorizedAnswerDeliveryCondition, TWL_ANSWER_DELIVERY_CONDITION } from "../task-work-ledger/answer-delivery-condition"
import { isAnswerOccurrenceEvidenceReference } from "../task-work-ledger/answer-occurrence-evidence"

describe("R02 CONDITION GUARD — only the typed answer-delivery condition admits an answer reference", () => {
	it("admits the typed condition (trimmed)", () => {
		expect(TWL_ANSWER_DELIVERY_CONDITION).toBe("answer-delivery")
		expect(isAuthorizedAnswerDeliveryCondition("answer-delivery")).toBe(true)
		expect(isAuthorizedAnswerDeliveryCondition("  answer-delivery  ")).toBe(true)
	})

	it("refuses prose that merely talks about answer delivery", () => {
		for (const prose of [
			"answer delivery",
			"answer-delivery of the final message",
			"the assistant delivers an accepted answer",
			"Deliver the answer to the user",
			"answer-delivery: anything",
			"ANSWER-DELIVERY",
		]) {
			expect(isAuthorizedAnswerDeliveryCondition(prose), `must refuse: ${prose}`).toBe(false)
		}
	})

	it("refuses absent, blank and machine-shaped conditions", () => {
		for (const condition of [null, undefined, "", "   ", "exists:artifact.txt", "structure:a.md:M"]) {
			expect(isAuthorizedAnswerDeliveryCondition(condition)).toBe(false)
		}
	})

	it("a machine-shaped condition can never be the answer-delivery condition", () => {
		// The two identities are disjoint: an answer reference can never be
		// admitted for a host-verified artifact condition.
		expect(isAuthorizedAnswerDeliveryCondition("exists:report.txt")).toBe(false)
		expect(isAnswerOccurrenceEvidenceReference("answer-occurrence:occ-1")).toBe(true)
	})
})
