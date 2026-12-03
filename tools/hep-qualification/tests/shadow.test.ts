/**
 * ACT-CLINEMM-HEP-FOUNDATION-01 — W6 production-seam shadow witness tests.
 *
 * These tests drive the REAL production compaction seam. They are the
 * executable form of the ACT's W6 acceptance condition: a candidate decision
 * that DIFFERS from the incumbent while the EFFECTIVE decision remains the
 * incumbent.
 *
 * The suite spawns the production seam several times, so it sets an explicit
 * timeout rather than relying on bun's 5000 ms default.
 */
import { describe, expect, it } from "bun:test"
import { DEFAULT_LIMITS } from "../src/adapters/types"
import {
	driveProductionSeam,
	runShadowScenario,
	type ShadowScenario,
} from "../src/shadow-witness"

const SUITE_TIMEOUT_MS = 120_000

const AGREEMENT: ShadowScenario = {
	name: "agreement",
	kind: "agreement",
	policySource: `h.measurementAvailable && h.pressureHigh
  ? (h.experimentActive ? (h.atWorkBoundary ? "COMPACT" : "DEFER") : "COMPACT")
  : "USE_DEFAULT"`,
}

const DISAGREEMENT: ShadowScenario = {
	name: "disagreement",
	kind: "disagreement",
	policySource: `h.measurementAvailable ? "COMPACT" : "USE_DEFAULT"`,
}

describe("HEP production-seam shadow witness", () => {
	it("observes the incumbent decision at the real seam", async () => {
		const seam = await driveProductionSeam({
			messageChars: 600,
			traceEnabled: true,
			sessionId: "session-hep-shadow-test",
		})
		expect(seam.diagnosticsCount).toBe(1)
		const published = seam.published
		expect(published).toBeDefined()
		// The production seam published its OWN decision and its inputs.
		expect(published?.decisionId).toBe("session-hep-shadow-test#1#0")
		expect(published?.decisionOrdinal).toBe(0)
		expect(published?.compactionMode).toBe("auto")
		expect(published?.shouldCompact).toBe(false)
		expect(published?.requestInputTokens).toBeTypeOf("number")
		expect(published?.requestTriggerTokens).toBeTypeOf("number")
		expect(published?.requestInputTokens).toBeLessThan(published?.requestTriggerTokens ?? 0)
		expect(published?.inputBudgetSource).toBe("modelMaxInputTokens")
	}, SUITE_TIMEOUT_MS)

	it("publishes nothing when the observation channel is disarmed", async () => {
		const seam = await driveProductionSeam({
			messageChars: 600,
			traceEnabled: false,
			sessionId: "session-hep-shadow-test-off",
		})
		expect(seam.diagnosticsCount).toBe(0)
		expect(seam.published).toBeUndefined()
		// The disarmed path allocates no decision ordinal at all.
		expect(seam.compactionCompletedCount).toBe(0)
	}, SUITE_TIMEOUT_MS)


	it("keeps the effective decision equal to the incumbent when the candidate DISAGREES", async () => {
		const disabled = await driveProductionSeam({
			messageChars: 600,
			traceEnabled: false,
			sessionId: "session-hep-shadow-test-disagree-off",
		})
		const seam = await driveProductionSeam({
			messageChars: 600,
			traceEnabled: true,
			sessionId: "session-hep-shadow-test-disagree",
		})
		const receipt = await runShadowScenario(DISAGREEMENT, seam, {
			disabledBaseline: {
				compactedContinuation: disabled.compactedContinuation,
				diagnosticsCount: disabled.diagnosticsCount,
			},
		})
		// The candidate DISAGREES with the incumbent.
		expect(receipt.candidateDecision).toBe("COMPACT")
		expect(receipt.incumbentDecision).toBe("USE_DEFAULT")
		expect(receipt.candidateDecision).not.toBe(receipt.incumbentDecision)
		// The EFFECTIVE decision remains the incumbent.
		expect(receipt.effectiveDecision).toBe(receipt.incumbentDecision)
		// The execution is at a REAL production seam.
		expect(receipt.executionMode).toBe("REAL_PRODUCTION_SEAM")
		expect(receipt.invocationIdentity).toBe("session-hep-shadow-test-disagree#1#0")
		// No conservation witness failed.
		expect(receipt.conservation.filter((c) => c.verdict === "FAIL")).toEqual([])
	}, SUITE_TIMEOUT_MS)

	it("keeps the effective decision equal to the incumbent when the candidate AGREES", async () => {
		const disabled = await driveProductionSeam({
			messageChars: 600,
			traceEnabled: false,
			sessionId: "session-hep-shadow-test-agree-off",
		})
		const seam = await driveProductionSeam({
			messageChars: 600,
			traceEnabled: true,
			sessionId: "session-hep-shadow-test-agree",
		})
		const receipt = await runShadowScenario(AGREEMENT, seam, {
			disabledBaseline: {
				compactedContinuation: disabled.compactedContinuation,
				diagnosticsCount: disabled.diagnosticsCount,
			},
		})
		expect(receipt.candidateDecision).toBe(receipt.incumbentDecision)
		expect(receipt.effectiveDecision).toBe(receipt.incumbentDecision)
		// The agreement policy is admitted over the declared finite domain.
		expect(receipt.verificationDisposition).toContain("ADMITTED_OVER_DOMAIN")
		expect(receipt.conservation.filter((c) => c.verdict === "FAIL")).toEqual([])
	}, SUITE_TIMEOUT_MS)

	it("preserves the incumbent for an invalid policy, an evaluator failure and a timeout", async () => {
		const disabled = await driveProductionSeam({
			messageChars: 600,
			traceEnabled: false,
			sessionId: "session-hep-shadow-test-fail-off",
		})
		const context = {
			disabledBaseline: {
				compactedContinuation: disabled.compactedContinuation,
				diagnosticsCount: disabled.diagnosticsCount,
			},
		}
		const cases: ShadowScenario[] = [
			{ name: "invalid", kind: "invalid", policySource: `this is not a valid cel expression ((` },
			{ name: "failure", kind: "failure", policySource: `h.fieldThatDoesNotExist` },
			{
				name: "timeout",
				kind: "timeout",
				policySource: `h.measurementAvailable ? "COMPACT" : "USE_DEFAULT"`,
				limits: { ...DEFAULT_LIMITS, maxEvaluateMs: 0 },
			},
		]
		for (const scenario of cases) {
			const seam = await driveProductionSeam({
				messageChars: 600,
				traceEnabled: true,
				sessionId: `session-hep-shadow-test-${scenario.name}`,
			})
			const receipt = await runShadowScenario(scenario, seam, context)
			expect(receipt.candidateDecision).toBeNull()
			expect(receipt.evaluationFailure).not.toBeNull()
			expect(receipt.effectiveDecision).toBe(receipt.incumbentDecision)
			expect(receipt.conservation.filter((c) => c.verdict === "FAIL")).toEqual([])
		}
	}, SUITE_TIMEOUT_MS)
})
