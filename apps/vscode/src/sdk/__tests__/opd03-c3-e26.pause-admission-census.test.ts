/**
 * ACT-CLINEMM-OPD-03-C3 — E26: the COMPLETE reachable pause admission census.
 *
 * THE INVARIANT (I05)
 * -------------------
 * Every actual pause/Resume capability requires INDEPENDENT POSITIVE typed
 * authority: what the operator can do, which prerequisite it resolves, and
 * what condition permits resumption of the currently accepted occurrence. A
 * hold reason, generic interruption or exhausted budget on its own authorises
 * nothing.
 *
 * THE CENSUS
 * ----------
 * The reachable `resumable` writer identities are enumerated from the
 * production tree and each is classified by the REAL compiled Elm kernel
 * through the REAL production bridge. The census asserts, per writer:
 *
 *   - a SPECIFIC closed cause (or the genuine legacy restore) is reached —
 *     never a generic phrase and never an integrity fault;
 *   - the cause identity is RETAINED, so the operator surface can state the
 *     specific prerequisite instead of folding every route into one bucket;
 *   - the set is CLOSED: an identity outside it is an integrity fault, so an
 *     unlisted producer can never silently inherit pause authority.
 *
 * WHAT IS REAL
 * ------------
 *   The REAL compiled `pause-authority` Elm kernel behind the REAL bridge
 *   `classifyPauseAuthority` / `buildPauseAuthorityFacts`.
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 *   Nothing — this witness supplies inputs only.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { describe, expect, it } from "vitest"
import { classifyPauseAuthority, type PauseAuthorityDiagnosis } from "../pause-authority-elm"

/** The accepted occurrence every runtime-bound row is anchored to. */
const OCCURRENCE = "run-opd03-c3-e26-accepted-occurrence"

/** The applied completion dead end: the runtime interruption the interrupted
 *  writer may legitimately carry. */
const APPLIED_DEAD_END = {
	state: "unique",
	terminalStatus: "aborted",
	terminalOutcome: "applied",
	abortOrigin: "runtime_controlled_stop",
	stopAuthority: "completion_gate",
	stopReason: "completion_hold_dead_end",
} as const

interface CensusRow {
	/** The committed writer identity, as it appears in the production tree. */
	readonly writerId: string
	/** The specific closed cause (or legacy restore) this route must reach. */
	readonly expected: string
}

/**
 * THE CLOSED CENSUS. Every entry is a writer identity that really commits
 * `resumable` in the production tree; `expected` is the SPECIFIC authority the
 * operator is offered on that route.
 */
const CENSUS: readonly CensusRow[] = [
	// Host-owned operator cancellation: its OWN action authority.
	{ writerId: "controller-cancel-task", expected: "operator_interruption" },
	{ writerId: "task-control-cancel-no-active-session", expected: "operator_interruption" },
	// Host-owned explicit mode switch: its own authority.
	{ writerId: "mode-coordinator-mode-switch-resumable", expected: "mode_switch" },
	// Host-owned containment hold: an independent actionable containment request.
	{ writerId: "session-event-turn-complete-containment-failed-resumable", expected: "containment_hold" },
	// Genuine older history restoration carrying no persisted cause.
	{ writerId: "task-control-resumable-ask", expected: "restored_legacy_interrupted_task" },
]

function diagnose(row: CensusRow): PauseAuthorityDiagnosis {
	return classifyPauseAuthority({
		writerId: row.writerId,
		expectedOccurrence: OCCURRENCE,
		evidence: APPLIED_DEAD_END,
	})
}

const INTERRUPTED = "session-event-turn-complete-interrupted-resumable"
const BCB_HOLD = "session-event-bcb-hold-resumable"

describe("ACT-CLINEMM-OPD-03-C3 / E26 — reachable pause admission census", () => {
	for (const row of CENSUS) {
		it(`${row.writerId} — reaches its OWN specific authority (never a fault)`, () => {
			const diagnosis = diagnose(row)
			expect(diagnosis.kind).not.toBe("integrity_fault")
			if (row.expected === "restored_legacy_interrupted_task") {
				expect(diagnosis.kind).toBe("restored_legacy_interrupted_task")
			} else {
				expect(diagnosis.kind).toBe("caused")
				expect(diagnosis.kind === "caused" ? diagnosis.cause : null).toBe(row.expected)
			}
		})
	}

	it("the runtime-interruption writer reaches its cause from APPLIED evidence — and a fault without it", () => {
		const applied = classifyPauseAuthority({
			writerId: INTERRUPTED,
			expectedOccurrence: OCCURRENCE,
			evidence: APPLIED_DEAD_END,
		})
		expect(applied.kind).toBe("caused")
		expect(applied.kind === "caused" ? applied.cause : null).toBe("completion_hold_dead_end")

		// DISCRIMINATOR: the SAME writer with no applied evidence is a fault, so
		// the cause is established by the applied fact and not by the writer.
		const withoutEvidence = classifyPauseAuthority({
			writerId: INTERRUPTED,
			expectedOccurrence: OCCURRENCE,
			evidence: { state: "none" },
		})
		expect(withoutEvidence.kind).toBe("integrity_fault")
		expect(withoutEvidence.kind === "integrity_fault" ? withoutEvidence.fault : null).toBe("no_matching_applied_terminal")
	})

	it("the completion-barrier hold carries ITS OWN asserted hold reason (never one anonymous bucket)", () => {
		const carry = classifyPauseAuthority({
			writerId: BCB_HOLD,
			holdReason: "owner_still_running",
			evidence: { state: "identity_missing" },
		})
		expect(carry.kind).toBe("caused")
		expect(JSON.stringify(carry)).toContain("owner_still_running")

		const other = classifyPauseAuthority({
			writerId: BCB_HOLD,
			holdReason: "held_obligation",
			evidence: { state: "identity_missing" },
		})
		expect(JSON.stringify(other)).toContain("held_obligation")
		expect(JSON.stringify(other)).not.toContain("owner_still_running")
	})

	it("the census is CLOSED — an identity outside it is an integrity fault, never an inherited pause authority", () => {
		const unknown = classifyPauseAuthority({
			writerId: "some-unlisted-writer-identity",
			expectedOccurrence: OCCURRENCE,
			evidence: APPLIED_DEAD_END,
		})
		expect(unknown.kind).toBe("integrity_fault")
		expect(unknown.kind === "integrity_fault" ? unknown.fault : null).toBe("unrecognized_producer_token")

		// `task-control-resume-ask` commits `completed`, NOT `resumable`, so it
		// is not a pause producer: classifying it as one fails closed.
		const completedRoute = classifyPauseAuthority({
			writerId: "task-control-resume-ask",
			expectedOccurrence: OCCURRENCE,
			evidence: APPLIED_DEAD_END,
		})
		expect(completedRoute.kind).toBe("integrity_fault")
		expect(completedRoute.kind === "integrity_fault" ? completedRoute.fault : null).toBe("unrecognized_producer_token")
	})

	it("the enumerated routes reach DISTINCT specific authorities (the census is not one bucket)", () => {
		const causes = CENSUS.map((row) => {
			const diagnosis = diagnose(row)
			return diagnosis.kind === "caused" ? diagnosis.cause : diagnosis.kind
		})
		expect(new Set(causes).size).toBeGreaterThan(2)
	})
})
