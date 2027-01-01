/**
 * ACT-CLINEMM-OPD-03-C3 — E04, E05 and E17: occurrence binding and fail-closed
 * decoding.
 *
 * E04 (wrong task/session/run): a FOREIGN occurrence's applied stop establishes
 * nothing for the accepted occurrence — no terminal credit, no cause, no pause.
 *
 * E05 (prior epoch / superseded run / conflicting-ambiguous evidence): exact
 * fail-closed rejection; the accepted occurrence's own evidence is never
 * substituted with another occurrence's.
 *
 * E17 (malformed / unavailable / unknown / mismatched kernel output): the closed
 * wire decode fails closed to `kernel_execution_failure` — never a success,
 * never a resume grant, never a forged attribution.
 *
 * WHAT IS REAL
 * ------------
 *   - the REAL production resolver `buildPauseAuthorityFacts`
 *     (`src/sdk/turn-abort-origin.ts`) — the operational applied-stop fact is
 *     the ONLY admissible evidence source (I10 after the C3 repair);
 *   - the REAL compiled Elm `pause-authority` kernel through the REAL bridge
 *     `classifyPauseAuthority`, and its REAL closed-wire decoder
 *     `decodePauseAuthorityOutbound` (`src/sdk/pause-authority-elm.ts`).
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import type { AgentAppliedStopRecord } from "@cline/shared"
import { afterEach, describe, expect, it } from "vitest"
import { classifyPauseAuthority, decodePauseAuthorityOutbound, setPauseAuthorityKernelPath } from "../pause-authority-elm"
import { buildPauseAuthorityFacts } from "../turn-abort-origin"

/** The runtime-interruption writer: the ONLY writer whose cause the applied
 *  evidence decides. */
const INTERRUPTED_WRITER = "session-event-turn-complete-interrupted-resumable"

const SESSION = "SESSION-OPD03-C3-E04-E05"
/** The ACCEPTED occurrence this witness binds its evidence to. */
const OCCURRENCE = "run-opd03-c3-accepted-occurrence"
/** A DIFFERENT (foreign / superseded) occurrence. */
const FOREIGN_OCCURRENCE = "run-opd03-c3-foreign-occurrence"

/** The well-formed applied completion dead end, bound to `runId`. */
const appliedRecord = (runId: string): AgentAppliedStopRecord => ({
	schemaVersion: 1,
	runId,
	terminalStatus: "aborted",
	applicationOutcome: "applied",
	abortOrigin: "runtime_controlled_stop",
	stopAuthority: "completion_gate",
	stopReason: "completion_hold_dead_end",
})

const faultOf = (diagnosis: ReturnType<typeof classifyPauseAuthority>): string | null =>
	diagnosis.kind === "integrity_fault" ? diagnosis.fault : null

afterEach(() => {
	setPauseAuthorityKernelPath(null)
})

describe("ACT-CLINEMM-OPD-03-C3 / E04, E05, E17 — occurrence binding and fail-closed decode", () => {
	it("E04 — a FOREIGN occurrence's applied stop establishes NOTHING (no terminal credit, no cause)", () => {
		const foreign = buildPauseAuthorityFacts(
			INTERRUPTED_WRITER,
			SESSION,
			OCCURRENCE,
			undefined,
			appliedRecord(FOREIGN_OCCURRENCE),
		)
		// The resolver refuses to bind another occurrence's evidence to this one.
		expect(foreign.evidence.state).toBe("none")

		const diagnosis = classifyPauseAuthority(foreign)
		expect(diagnosis.kind).toBe("integrity_fault")
		expect(faultOf(diagnosis)).toBe("no_matching_applied_terminal")
		// Never a cause, never a genuine legacy restoration, never a success.
		expect(diagnosis.kind).not.toBe("caused")
		expect(diagnosis.kind).not.toBe("restored_legacy_interrupted_task")

		// CONTROL: the SAME record bound to the ACCEPTED occurrence yields the
		// specific cause. This proves the fault above is caused by the foreign
		// occurrence and not by a broken harness.
		const control = buildPauseAuthorityFacts(INTERRUPTED_WRITER, SESSION, OCCURRENCE, undefined, appliedRecord(OCCURRENCE))
		expect(control.evidence.state).toBe("unique")
		const controlDiagnosis = classifyPauseAuthority(control)
		expect(controlDiagnosis.kind).toBe("caused")
		expect(controlDiagnosis.kind === "caused" ? controlDiagnosis.cause : null).toBe("completion_hold_dead_end")
	})

	it("E04 — with NO accepted occurrence there is no evidence at all (identity_missing, never a substituted one)", () => {
		const noOccurrence = buildPauseAuthorityFacts(
			INTERRUPTED_WRITER,
			SESSION,
			undefined,
			undefined,
			appliedRecord(OCCURRENCE),
		)
		expect(noOccurrence.evidence.state).toBe("identity_missing")

		const diagnosis = classifyPauseAuthority(noOccurrence)
		expect(diagnosis.kind).toBe("integrity_fault")
		expect(faultOf(diagnosis)).toBe("missing_expected_occurrence")
		expect(diagnosis.kind).not.toBe("caused")
	})

	it("E05 — a SUPERSEDED run's applied stop cannot be read as this occurrence's terminal", () => {
		const superseded = buildPauseAuthorityFacts(
			INTERRUPTED_WRITER,
			SESSION,
			OCCURRENCE,
			undefined,
			appliedRecord(`${OCCURRENCE}-superseded`),
		)
		expect(superseded.evidence.state).toBe("none")
		const diagnosis = classifyPauseAuthority(superseded)
		expect(diagnosis.kind).toBe("integrity_fault")
		expect(faultOf(diagnosis)).toBe("no_matching_applied_terminal")
	})

	it("E05 — AMBIGUOUS evidence fails closed (never a guessed cause, never a pause)", () => {
		const diagnosis = classifyPauseAuthority({
			writerId: INTERRUPTED_WRITER,
			expectedOccurrence: OCCURRENCE,
			evidence: { state: "ambiguous" },
		})
		expect(diagnosis.kind).toBe("integrity_fault")
		expect(faultOf(diagnosis)).toBe("ambiguous_applied_terminal")
		expect(diagnosis.kind).not.toBe("caused")
		expect(diagnosis.kind).not.toBe("restored_legacy_interrupted_task")
	})

	it("E17 — the closed wire decode fails closed for every malformed / unknown / mismatched outbound", () => {
		const requestId = "pause-opd03-c3-e17"
		const malformed: unknown[] = [
			null,
			"not-an-object",
			42,
			{},
			{ kind: "not-a-diagnosis", requestId, diagnosis: { kind: "caused", cause: "completion_hold_dead_end" } },
			// correct shape, WRONG request id (mismatched correlation)
			{
				kind: "diagnosis",
				requestId: "pause-some-other-request",
				diagnosis: { kind: "caused", cause: "completion_hold_dead_end" },
			},
			// missing / non-object diagnosis
			{ kind: "diagnosis", requestId, diagnosis: null },
			// empty cause detail
			{ kind: "diagnosis", requestId, diagnosis: { kind: "caused", cause: "" } },
			// nested cause with no code
			{ kind: "diagnosis", requestId, diagnosis: { kind: "caused", cause: { holdReason: "whatever" } } },
			// integrity fault with no fault identity
			{ kind: "diagnosis", requestId, diagnosis: { kind: "integrity_fault" } },
			// UNKNOWN diagnosis variant outside the closed vocabulary
			{ kind: "diagnosis", requestId, diagnosis: { kind: "something_new_from_a_future_kernel" } },
		]

		for (const out of malformed) {
			const diagnosis = decodePauseAuthorityOutbound(out, requestId)
			// Every malformed document fails closed to the infrastructure fault.
			expect(diagnosis.kind).toBe("integrity_fault")
			expect(faultOf(diagnosis)).toBe("kernel_execution_failure")
			// A failed decode can never admit a cause, a success or a resume.
			expect(diagnosis.kind).not.toBe("caused")
			expect(diagnosis.kind).not.toBe("restored_legacy_interrupted_task")
		}

		// CONTROL: a well-formed document round-trips, so the decoder is not
		// simply rejecting everything.
		const good = decodePauseAuthorityOutbound(
			{ kind: "diagnosis", requestId, diagnosis: { kind: "caused", cause: "completion_hold_dead_end" } },
			requestId,
		)
		expect(good.kind).toBe("caused")
		expect(good.kind === "caused" ? good.cause : null).toBe("completion_hold_dead_end")
	})

	it("E17 — an UNAVAILABLE kernel fails closed (no success, no resume grant, no forged attribution)", () => {
		setPauseAuthorityKernelPath("/nonexistent-opd03-c3-e17/pause-authority.js")
		try {
			const diagnosis = classifyPauseAuthority({
				writerId: INTERRUPTED_WRITER,
				expectedOccurrence: OCCURRENCE,
				evidence: {
					state: "unique",
					terminalStatus: "aborted",
					terminalOutcome: "applied",
					abortOrigin: "runtime_controlled_stop",
					stopAuthority: "completion_gate",
					stopReason: "completion_hold_dead_end",
				},
			})
			expect(diagnosis.kind).toBe("integrity_fault")
			expect(faultOf(diagnosis)).toBe("kernel_execution_failure")
			expect(diagnosis.kind).not.toBe("caused")
		} finally {
			setPauseAuthorityKernelPath(null)
		}
	})
})
