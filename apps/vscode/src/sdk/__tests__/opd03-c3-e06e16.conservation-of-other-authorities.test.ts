/**
 * ACT-CLINEMM-OPD-03-C3 — E16 (family) and E06 conservation: the C3 repair must
 * NOT reclassify every interruption or every gate hold.
 *
 * THE INVARIANT (I05 / I09, "conserve underlying stop/approval/drain policies")
 * The repair removed diagnostic-derived applied-stop authority and made the
 * completion dead end a terminal non-success. It must NOT thereby terminalize
 * the OTHER close-lifecycle authorities. Each independently actionable authority
 * keeps its OWN cause, and an unknown writer still fails closed.
 *
 * WHAT IS REAL: the REAL compiled Elm `pause-authority` kernel through the REAL
 * production bridge `classifyPauseAuthority`. Only inputs are supplied here.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { describe, expect, it } from "vitest"
import { classifyPauseAuthority, type PauseAuthorityFacts } from "../pause-authority-elm"

const INTERRUPTED_WRITER = "session-event-turn-complete-interrupted-resumable"

/** The causes the kernel may emit for the well-formed applied completion dead
 *  end. No OTHER authority may be collapsed into it. */
const DEAD_END_CAUSE = "completion_hold_dead_end"

const factsFor = (writerId: string, holdReason?: string): PauseAuthorityFacts => ({
	writerId,
	...(holdReason !== undefined ? { holdReason } : {}),
	evidence: { state: "identity_missing" },
})

const causeOf = (diagnosis: ReturnType<typeof classifyPauseAuthority>): string | null =>
	diagnosis.kind === "caused" ? diagnosis.cause : null

describe("ACT-CLINEMM-OPD-03-C3 / E16 + E06 — other close-lifecycle authorities are conserved", () => {
	it("E16 — every other closed writer keeps its OWN cause and is never collapsed into the completion dead end", () => {
		// The closed writer vocabulary of the compiled kernel's `Policy.decide`.
		const OTHER_WRITERS = [
			"controller-cancel-task",
			"task-control-cancel-no-active-session",
			"mode-coordinator-mode-switch-resumable",
			"session-event-turn-complete-containment-failed-resumable",
			"session-event-bcb-hold-resumable",
		] as const

		const causes: string[] = []
		for (const writerId of OTHER_WRITERS) {
			const diagnosis = classifyPauseAuthority(factsFor(writerId))
			// Each writer still yields a specific CAUSE (it is not terminalized by
			// this repair, and it is not turned into a diagnosis fault).
			expect(diagnosis.kind, `writer ${writerId} must still yield a cause`).toBe("caused")
			const cause = causeOf(diagnosis)
			expect(cause, `writer ${writerId} must carry a cause token`).toBeTruthy()
			// …and it is NOT the completion dead end.
			expect(cause, `writer ${writerId} must not be collapsed into the dead end`).not.toBe(DEAD_END_CAUSE)
			causes.push(cause as string)
		}

		// The authorities are genuinely DISTINCT, not one anonymous bucket.
		expect(new Set(causes).size).toBeGreaterThan(1)
	})

	it("E06 — every BCB hold reason is retained as its own authority (a recoverable hold is not a dead end)", () => {
		const HOLD_REASONS = [
			"suppress_originating_completion",
			"unresolved_containment_failure",
			"owner_still_running",
			"held_obligation",
			"outstanding_autonomous_work",
		] as const

		for (const holdReason of HOLD_REASONS) {
			const diagnosis = classifyPauseAuthority(factsFor("session-event-bcb-hold-resumable", holdReason))
			expect(diagnosis.kind, `hold ${holdReason} must still yield a cause`).toBe("caused")
			const cause = causeOf(diagnosis)
			expect(cause).not.toBe(DEAD_END_CAUSE)
			// The hold reason travels with the cause so the surfaces can name it.
			const published = diagnosis as { holdReason?: string }
			expect(published.holdReason, `hold ${holdReason} must be retained`).toBe(holdReason)
		}
	})

	it("E10 — the operator cancellation writers keep an independent operator authority", () => {
		for (const writerId of ["controller-cancel-task", "task-control-cancel-no-active-session"] as const) {
			const diagnosis = classifyPauseAuthority(factsFor(writerId))
			expect(diagnosis.kind).toBe("caused")
			expect(causeOf(diagnosis)).not.toBe(DEAD_END_CAUSE)
			// An explicit operator cancellation is its own authority; it is not an
			// integrity fault and not a fabricated completion dead end.
			expect(diagnosis.kind).not.toBe("integrity_fault")
		}
	})

	it("E16 — an UNKNOWN writer still fails closed (a new token can never inherit a pause authority)", () => {
		const diagnosis = classifyPauseAuthority(factsFor("some-writer-outside-the-closed-census"))
		expect(diagnosis.kind).toBe("integrity_fault")
		expect(diagnosis.kind === "integrity_fault" ? diagnosis.fault : null).toBe("unrecognized_producer_token")
		expect(diagnosis.kind).not.toBe("caused")
	})

	it("E16 — the interrupted writer is the ONLY one whose cause the applied evidence decides", () => {
		// Without applied evidence the interrupted writer fails closed (not a cause).
		const withoutEvidence = classifyPauseAuthority(factsFor(INTERRUPTED_WRITER))
		expect(withoutEvidence.kind).toBe("integrity_fault")
		expect(withoutEvidence.kind === "integrity_fault" ? withoutEvidence.fault : null).toBe("missing_expected_occurrence")
	})
})
