/**
 * ACT-CLINEMM-TWL-TAC-01-C1 (W1c, R03) — APPLIED TWL COMPLETION-HOLD DEAD-END
 * PAUSE CAUSE.
 *
 * THE DEFECT THIS WITNESS MEASURES
 * --------------------------------
 * The host completion gate returned a terminating decision with the canonical
 * TWL completion-hold dead-end reason and the runtime APPLIED it through the
 * completion-gate authority. `classifyPauseCauseFromAppliedStop` returned
 * `unavailable` for that applied tuple because it only recognised the operator
 * abort origin and the two stagnation reasons, so the operator could not be
 * told WHY the run stopped.
 *
 * These witnesses drive the REAL production classifier on the exact applied
 * tuple and its fail-closed negative controls, plus the operator presentation.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM (applied evidence injected;
 * the classifier and the presentation are production code).
 */

import {
	classifyPauseCauseFromAppliedStop,
	PAUSE_COMPLETION_GATE_STOP_AUTHORITY,
	PAUSE_COMPLETION_HOLD_DEAD_END_STOP_REASON_PREFIX,
	PAUSE_RUNTIME_CONTROLLED_STOP_ORIGIN,
	PAUSE_STAGNATION_STOP_AUTHORITY,
	PAUSE_STAGNATION_STOP_REASON,
	pauseReasonPresentation,
} from "@shared/pause-reason"
import { describe, expect, it } from "vitest"

const DEAD_END_REASON = `${PAUSE_COMPLETION_HOLD_DEAD_END_STOP_REASON_PREFIX}root,repository-hygiene,extension-typecheck:blocked`

describe("TWL-TAC-01-C1 R03 — applied completion-hold dead-end pause cause", () => {
	it("classifies the exact applied tuple as completion_hold_dead_end", () => {
		expect(
			classifyPauseCauseFromAppliedStop({
				abortOrigin: PAUSE_RUNTIME_CONTROLLED_STOP_ORIGIN,
				stopAuthority: PAUSE_COMPLETION_GATE_STOP_AUTHORITY,
				stopReason: DEAD_END_REASON,
			}),
		).toBe("completion_hold_dead_end")
	})

	it("projects the bounded completion-blocked label (no blocker prose leak)", () => {
		const presented = pauseReasonPresentation({ cause: "completion_hold_dead_end", seq: 1 })
		expect(presented.label).toBe("Paused — completion blocked")
		expect(presented.detail).toBeUndefined()
	})

	it("preserves the incumbents: operator interruption and both stagnation causes", () => {
		expect(classifyPauseCauseFromAppliedStop({ abortOrigin: "explicit_abort_request" })).toBe("operator_interruption")
		expect(
			classifyPauseCauseFromAppliedStop({
				abortOrigin: PAUSE_RUNTIME_CONTROLLED_STOP_ORIGIN,
				stopAuthority: PAUSE_STAGNATION_STOP_AUTHORITY,
				stopReason: PAUSE_STAGNATION_STOP_REASON,
			}),
		).toBe("execution_stagnation_exhausted")
		expect(
			classifyPauseCauseFromAppliedStop({
				abortOrigin: PAUSE_RUNTIME_CONTROLLED_STOP_ORIGIN,
				stopAuthority: PAUSE_STAGNATION_STOP_AUTHORITY,
				stopReason: "execution_stagnation_reconnaissance_continuation_exhausted",
			}),
		).toBe("execution_stagnation_exhausted")
	})

	it("fails closed: wrong authority, wrong origin, forged reason, missing evidence all unavailable", () => {
		expect(
			classifyPauseCauseFromAppliedStop({
				abortOrigin: PAUSE_RUNTIME_CONTROLLED_STOP_ORIGIN,
				stopAuthority: "terminal_authority",
				stopReason: DEAD_END_REASON,
			}),
		).toBe("unavailable")
		expect(
			classifyPauseCauseFromAppliedStop({
				abortOrigin: "other",
				stopAuthority: PAUSE_COMPLETION_GATE_STOP_AUTHORITY,
				stopReason: DEAD_END_REASON,
			}),
		).toBe("unavailable")
		expect(
			classifyPauseCauseFromAppliedStop({
				abortOrigin: PAUSE_RUNTIME_CONTROLLED_STOP_ORIGIN,
				stopAuthority: PAUSE_COMPLETION_GATE_STOP_AUTHORITY,
				stopReason: "forged-prose-mentioning-dead-end",
			}),
		).toBe("unavailable")
		expect(
			classifyPauseCauseFromAppliedStop({
				abortOrigin: PAUSE_RUNTIME_CONTROLLED_STOP_ORIGIN,
				stopAuthority: PAUSE_COMPLETION_GATE_STOP_AUTHORITY,
			}),
		).toBe("unavailable")
		expect(classifyPauseCauseFromAppliedStop(undefined)).toBe("unavailable")
	})
})
