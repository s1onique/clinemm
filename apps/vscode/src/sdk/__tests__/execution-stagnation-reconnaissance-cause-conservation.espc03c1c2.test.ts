/**
 * ACT-CLINEMM-ESPC-03-C1-C2 — R22a/R22b (F02) CAUSE-CONSERVATION WITNESS.
 *
 * THE DEFECT THIS WITNESS MEASURES (C2-F02)
 * -----------------------------------------
 * The runtime's own authority records the distinct independent cause
 * `execution_stagnation_reconnaissance_continuation_exhausted` (and the
 * evaluation reason `reconnaissance_continuation_exhausted`), but the closed
 * vocabularies at the receiving seams DROPPED it, and the operator
 * presentation collapsed it into the stagnation/recovery explanation.
 *
 * These witnesses drive the REAL production receivers on the new cause and
 * assert it survives, while the incumbent causes and the unknown / malformed
 * / not-applied / operator controls are conserved.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM (the applied evidence
 * records are injected; every receiver they flow through is production code).
 */

import {
	classifyPauseCauseFromAppliedTerminalOutcome,
	PAUSE_RECONNAISSANCE_EXHAUSTED_LABEL,
	PAUSE_RECONNAISSANCE_EXHAUSTED_STOP_REASON,
	PAUSE_STAGNATION_STOP_REASON,
	pauseReasonPresentation,
} from "@shared/pause-reason"
import { describe, expect, it } from "vitest"
import { projectMbtPayload, projectStagnationDecisionHistory } from "../incident-evidence-mbt-facts"
import { RUNTIME_STOP_REASON_CLASSES } from "../terminal-occurrence-attribution"

const RECON = "execution_stagnation_reconnaissance_continuation_exhausted" as const
const RECON_EVAL = "reconnaissance_continuation_exhausted" as const
const OLD = "execution_stagnation_recovery_exhausted" as const
const UNDELIVERED = "execution_stagnation_recovery_undelivered" as const

describe("ESPC-03 C1-C2 R22a — the independent reconnaissance cause survives the closed receiving seams", () => {
	it("projectMbtPayload retains the new stopReason and stagnationStopReason (never drops to {})", () => {
		const projected = projectMbtPayload({
			abortOrigin: "runtime_controlled_stop",
			stopReason: RECON,
			stagnationStopReason: RECON,
			stopAuthority: "terminal_authority",
		})
		expect(projected.stopReason).toBe(RECON)
		expect(projected.stagnationStopReason).toBe(RECON)
	})

	it("projectStagnationDecisionHistory retains the new stopReason and evaluationReason", () => {
		const projected = projectStagnationDecisionHistory([
			{ kind: "recovery_evaluation", evaluationReason: RECON_EVAL },
			{ kind: "terminal_evaluation", stopReason: RECON, terminalEvaluation: "unavailable" },
			{ kind: "terminal_application", stopReason: RECON, terminalOutcome: "applied" },
		])
		expect(projected).toHaveLength(3)
		expect(projected[0].evaluationReason).toBe(RECON_EVAL)
		expect(projected[1].stopReason).toBe(RECON)
		expect(projected[2].stopReason).toBe(RECON)
	})

	it("RUNTIME_STOP_REASON_CLASSES admits the reconnaissance token (no UNKNOWN degradation)", () => {
		expect((RUNTIME_STOP_REASON_CLASSES as readonly string[]).includes(RECON)).toBe(true)
	})

	it("controls: the incumbent causes are conserved and an out-of-vocabulary value is DROPPED", () => {
		const oldProjected = projectMbtPayload({ stopReason: OLD, stagnationStopReason: OLD })
		expect(oldProjected.stopReason).toBe(OLD)
		expect(oldProjected.stagnationStopReason).toBe(OLD)
		const undeliveredProjected = projectMbtPayload({ stopReason: UNDELIVERED })
		expect(undeliveredProjected.stopReason).toBe(UNDELIVERED)
		// An unrecognized value is dropped (never coerced to a known cause).
		const malformed = projectMbtPayload({ stopReason: "execution_stagnation_made_up_reason" })
		expect(malformed.stopReason).toBeUndefined()
	})
})

describe("ESPC-03 C1-C2 R22b — truthful operator presentation for the applied reconnaissance cause", () => {
	it("classifies an APPLIED reconnaissance stop into the stagnation category (taxonomy unchanged)", () => {
		expect(
			classifyPauseCauseFromAppliedTerminalOutcome({
				terminalStatus: "aborted",
				stagnationTerminalOutcome: "applied",
				stopReason: PAUSE_RECONNAISSANCE_EXHAUSTED_STOP_REASON,
			}),
		).toBe("execution_stagnation_exhausted")
	})

	it("renders a distinct, truthful label and detail — NOT 'consecutive unproductive rounds' as the cause", () => {
		const presentation = pauseReasonPresentation({
			cause: "execution_stagnation_exhausted",
			seq: 12,
			detail: {
				stopReasonCode: PAUSE_RECONNAISSANCE_EXHAUSTED_STOP_REASON,
				finalUnproductiveRounds: 0,
				unproductiveRoundThreshold: 5,
				episodeRecoveryCharged: 0,
				episodeRecoveryLimit: 2,
				runRecoveryCharged: 0,
				runRecoveryLimit: 4,
			},
		})
		expect(presentation.label).toBe(PAUSE_RECONNAISSANCE_EXHAUSTED_LABEL)
		expect(presentation.label).toContain("reconnaissance")
		// The detail names the ACTUAL limit; the measured counters stay factual.
		expect(presentation.detail).toContain("reconnaissance continuation limit reached")
		expect(presentation.detail).toContain("0/2 episode recovery charges")
		expect(presentation.detail).toContain("0/4 run recovery budget")
		// It must NOT assert non-advancement / recovery failure caused the pause.
		expect(presentation.detail).not.toContain("consecutive unproductive rounds")
	})

	it("conserves the OLD stagnation presentation and the not-applied / operator / unknown controls", () => {
		// The canonical old cause keeps its incumbent label and detail.
		const oldPresentation = pauseReasonPresentation({
			cause: "execution_stagnation_exhausted",
			seq: 13,
			detail: {
				stopReasonCode: PAUSE_STAGNATION_STOP_REASON,
				finalUnproductiveRounds: 5,
				unproductiveRoundThreshold: 5,
			},
		})
		expect(oldPresentation.label).toBe("Paused due to stagnation")
		expect(oldPresentation.detail).toContain("5 consecutive unproductive rounds (threshold 5)")

		// A not-applied reconnaissance outcome is not an application -> unavailable.
		expect(
			classifyPauseCauseFromAppliedTerminalOutcome({
				terminalStatus: "aborted",
				stagnationTerminalOutcome: "requested",
				stopReason: PAUSE_RECONNAISSANCE_EXHAUSTED_STOP_REASON,
			}),
		).toBe("unavailable")
		// An explicit operator abort is not the runtime's reconnaissance stop.
		expect(
			classifyPauseCauseFromAppliedTerminalOutcome({
				stagnationTerminalOutcome: "applied",
				stopReason: PAUSE_RECONNAISSANCE_EXHAUSTED_STOP_REASON,
			}),
		).toBe("unavailable")
	})
})
