/**
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1).
 *
 * THE DECISION-HISTORY EXPORT PRIVACY WITNESS.
 *
 * The predecessor accepted ANY non-empty `stopReason` string up to 128
 * characters, which let an arbitrary sensitive-text sentinel ride into the
 * exported incident archive. This witness proves the nested projection now
 * restricts the stop reason to the RUNTIME's own canonical stop-reason
 * vocabulary and drops everything else.
 *
 * It also proves that the causal identities and the effective policy
 * fields survive the projection, and that no raw prompt, tool payload,
 * private reasoning or file content can enter the export.
 */
import { describe, expect, it } from "vitest"

import { projectStagnationDecisionHistory } from "@/sdk/incident-evidence-mbt-facts"

/**
 * A SHORT ARBITRARY SENSITIVE-TEXT SENTINEL.
 *
 * It is deliberately short and deliberately NOT a canonical token, so it
 * would have passed the predecessor's "non-empty and at most 128
 * characters" rule.
 */
const SENSITIVE_SENTINEL = "secret-token-abc123"

describe("ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1) — decision-history export privacy", () => {
	it("Witness I: an arbitrary sensitive-text stop reason is DROPPED, never exported", () => {
		const projected = projectStagnationDecisionHistory([
			{
				kind: "terminal_evaluation",
				seq: 1,
				iteration: 3,
				stopReason: SENSITIVE_SENTINEL,
				terminalEvaluation: "recovery_exhausted",
			},
		])

		expect(projected).toHaveLength(1)
		const record = projected[0] as Record<string, unknown>
		// THE SENTINEL DID NOT REACH THE EXPORT.
		expect(record.stopReason).toBeUndefined()
		// The whole archive payload carries no trace of it.
		expect(JSON.stringify(projected)).not.toContain(SENSITIVE_SENTINEL)
		// The record is not emptied either: the ALLOWED fields survive.
		expect(record.kind).toBe("terminal_evaluation")
		expect(record.terminalEvaluation).toBe("recovery_exhausted")
		expect(record.seq).toBe(1)
		expect(record.iteration).toBe(3)
	})

	it("Witness I2: a CANONICAL stop reason survives, and only canonical ones do", () => {
		const canonical = [
			"execution_stagnation_recovery_exhausted",
			"bounded_recovery_exhausted",
			"observation_capacity_exhausted",
			"completion_hold_dead_end",
			"twl_control_plane_bound_exhausted",
			"twl_work_plane_admission_denied",
			"operator_cancellation",
			"unclassified",
		]
		for (const reason of canonical) {
			const projected = projectStagnationDecisionHistory([
				{ kind: "terminal_evaluation", seq: 1, iteration: 1, stopReason: reason },
			])
			expect((projected[0] as Record<string, unknown>).stopReason).toBe(reason)
		}
		// A NEAR-MISS token is dropped: it is not a member of the
		// vocabulary, even though it is nearly one.
		const nearMiss = projectStagnationDecisionHistory([
			{
				kind: "terminal_evaluation",
				seq: 1,
				iteration: 1,
				stopReason: "execution_stagnation_recovery_exhausted ",
			},
		])
		expect((nearMiss[0] as Record<string, unknown>).stopReason).toBeUndefined()
	})

	it("Witness I3: the causal identities and the effective policy survive the export", () => {
		const projected = projectStagnationDecisionHistory([
			{
				kind: "recovery_charge",
				seq: 7,
				iteration: 2,
				roundSeq: 5,
				nextRoundSeq: 6,
				chargeSeq: 7,
				terminalEvaluationSeq: 9,
				recoveryAttemptRef: "recovery_attempt_run_1",
				modelRequestId: "model_request_abc123",
				attempt: 1,
				transition: "episode_charged",
				effectiveUnproductiveRoundThreshold: 5,
				effectiveMaxRecoveryInstructions: 2,
				effectiveMaxTotalRecoveryInstructions: 4,
				terminalEvaluation: "recovery_exhausted",
				terminalOutcome: "applied",
				injectionOutcome: "injected",
				evaluationReason: "available",
				productivity: "edited",
				progressAccepted: true,
			},
		])
		expect(projected).toHaveLength(1)
		const record = projected[0] as Record<string, unknown>
		// THE CAUSAL PREDECESSOR REFERENCES SURVIVE.
		expect(record.roundSeq).toBe(5)
		expect(record.nextRoundSeq).toBe(6)
		expect(record.chargeSeq).toBe(7)
		expect(record.terminalEvaluationSeq).toBe(9)
		// THE RUN-UNIQUE ATTEMPT REFERENCE SURVIVES.
		expect(record.recoveryAttemptRef).toBe("recovery_attempt_run_1")
		// THE ACTUAL REQUEST IDENTITY SURVIVES.
		expect(record.modelRequestId).toBe("model_request_abc123")
		// THE EFFECTIVE POLICY FIELDS SURVIVE.
		expect(record.effectiveUnproductiveRoundThreshold).toBe(5)
		expect(record.effectiveMaxRecoveryInstructions).toBe(2)
		expect(record.effectiveMaxTotalRecoveryInstructions).toBe(4)
		// AND THE CLOSED-VOCABULARY VERDICTS SURVIVE.
		expect(record.kind).toBe("recovery_charge")
		expect(record.transition).toBe("episode_charged")
		expect(record.terminalEvaluation).toBe("recovery_exhausted")
		expect(record.terminalOutcome).toBe("applied")
		expect(record.injectionOutcome).toBe("injected")
		expect(record.evaluationReason).toBe("available")
		expect(record.productivity).toBe("edited")
		expect(record.progressAccepted).toBe(true)
	})

	it("Witness I4: no raw prompt, tool payload, private reasoning or file content can enter the export", () => {
		const projected = projectStagnationDecisionHistory([
			{
				kind: "round_observation",
				seq: 1,
				iteration: 1,
				// EVERY ONE of these is a plausible carrier of private text.
				prompt: "please refactor the authentication module",
				toolInput: { path: "/Users/someone/secrets.txt", content: "hunter2" },
				toolOutput: "the file contained an API key",
				reasoning: "the model considered the user's private note",
				fileContents: "private file body",
				message: "the user said something private",
				stopReason: SENSITIVE_SENTINEL,
				productivity: "private productivity text",
				transition: "private transition text",
				evaluationReason: "private reason text",
				injectionOutcome: "private outcome text",
				terminalOutcome: "private terminal outcome",
				terminalEvaluation: "private evaluation",
				recoveryAttemptRef: "not a valid identity with spaces",
				modelRequestId: "not a valid identity with spaces",
			},
		])
		expect(projected).toHaveLength(1)
		const record = projected[0] as Record<string, unknown>
		const serialized = JSON.stringify(projected)
		for (const forbidden of [
			"please refactor",
			"secrets.txt",
			"hunter2",
			"API key",
			"private note",
			"private file body",
			"something private",
			SENSITIVE_SENTINEL,
			"private productivity text",
			"private transition text",
			"private reason text",
			"private outcome text",
			"private terminal outcome",
			"private evaluation",
		]) {
			expect(serialized).not.toContain(forbidden)
		}
		// The ONLY fields that survive are the allowlisted ones.
		expect(Object.keys(record).sort()).toEqual(["iteration", "kind", "seq"])
	})

	it("Witness I5: an absent fact stays ABSENT — never zeroed, never defaulted", () => {
		const projected = projectStagnationDecisionHistory([{ kind: "round_observation", seq: 1, iteration: 1 }])
		const record = projected[0] as Record<string, unknown>
		// A field that was never produced is NOT exported as zero/false.
		expect("attempt" in record).toBe(false)
		expect("roundSeq" in record).toBe(false)
		expect("progressAccepted" in record).toBe(false)
		expect("stopReason" in record).toBe(false)
		expect("terminalOutcome" in record).toBe(false)
		expect(record.seq).toBe(1)
		expect(record.iteration).toBe(1)
		expect(record.kind).toBe("round_observation")
	})
})
