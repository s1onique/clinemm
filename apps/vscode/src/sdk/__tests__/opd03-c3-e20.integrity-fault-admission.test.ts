/**
 * ACT-CLINEMM-OPD-03-C3 — E20: EVERY integrity-fault constructor through its
 * REAL producer.
 *
 * THE INVARIANT (I11)
 * -------------------
 * A diagnosis integrity fault means the diagnosis is NOT ESTABLISHED. It is
 * never a stop cause and it never authorises a lifecycle transition:
 *
 *   - no fault establishes an applied stop,
 *   - no fault establishes terminality or success,
 *   - no fault selects the actionable `resumable` pause or grants Resume,
 *   - no fault attributes a stop to a FOREIGN occurrence.
 *
 * The exact technical fault identity is nevertheless RETAINED for structured
 * diagnostics (never hidden, never renamed), and it is diagnostic-ONLY: it must
 * not leak into a primary operator surface.
 *
 * WHAT IS REAL
 * ------------
 *   - the REAL compiled Elm `pause-authority` kernel, invoked synchronously
 *     through the REAL production bridge `classifyPauseAuthority`
 *     (`src/sdk/pause-authority-elm.ts`), which decodes the closed wire
 *     fail-closed;
 *   - the REAL selection-level producer of `publication_identity_mismatch`
 *     (`webview-ui/src/components/chat/pause-reason-selection.ts`) — the only
 *     producer of that fault; the pause-authority `Policy.decide` NEVER emits
 *     it, so it is exercised at its own real seam.
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 *   Nothing. This witness supplies inputs only; every decision is the compiled
 *   Elm kernel's or the real selection function's.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { afterEach, describe, expect, it } from "vitest"
import { selectSelectedPauseReason } from "../../../webview-ui/src/components/chat/pause-reason-selection"
import {
	classifyPauseAuthority,
	KERNEL_EXECUTION_FAILURE_DIAGNOSIS,
	type PauseAuthorityDiagnosis,
	type PauseAuthorityFacts,
	setPauseAuthorityKernelPath,
} from "../pause-authority-elm"
import { buildPauseAuthorityFacts } from "../turn-abort-origin"

/** The runtime-interruption writer: the ONLY writer whose cause the applied
 *  evidence decides. */
const INTERRUPTED_WRITER = "session-event-turn-complete-interrupted-resumable"

/** The accepted occurrence this witness binds its evidence to. */
const OCCURRENCE = "run-opd03-c3-e20-accepted-occurrence"

/** The well-formed applied completion dead end. This is the CONTROL: the same
 *  facts WITHOUT the adverse input produce a specific CAUSE, so each fault
 *  below is caused by the adverse input and not by a broken harness. */
const APPLIED_DEAD_END: PauseAuthorityFacts = {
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
}

const facts = (overrides: Partial<PauseAuthorityFacts>): PauseAuthorityFacts => ({ ...APPLIED_DEAD_END, ...overrides })

/** One driven fault constructor, with its exact expected closed token. */
interface FaultRow {
	readonly constructor: string
	readonly token: string
	readonly decision: () => PauseAuthorityDiagnosis
}

const FAULT_ROWS: readonly FaultRow[] = [
	{
		constructor: "MissingExpectedOccurrence",
		token: "missing_expected_occurrence",
		decision: () => classifyPauseAuthority(facts({ evidence: { state: "identity_missing" } })),
	},
	{
		constructor: "NoMatchingAppliedTerminal",
		token: "no_matching_applied_terminal",
		decision: () => classifyPauseAuthority(facts({ evidence: { state: "none" } })),
	},
	{
		constructor: "AmbiguousAppliedTerminal",
		token: "ambiguous_applied_terminal",
		decision: () => classifyPauseAuthority(facts({ evidence: { state: "ambiguous" } })),
	},
	{
		constructor: "UnrecognizedProducerToken",
		token: "unrecognized_producer_token",
		decision: () => classifyPauseAuthority(facts({ writerId: "not-a-closed-producer-token" })),
	},
	{
		constructor: "PublicationIdentityMismatch",
		token: "publication_identity_mismatch",
		decision: () => {
			const selected = selectSelectedPauseReason({ seq: 36, pauseReason: { cause: "unavailable", seq: 36 } }, { seq: 37 })
			const diagnosis = selected?.diagnosis
			if (diagnosis === undefined) throw new Error("the selection producer must publish a typed diagnosis")
			return diagnosis as PauseAuthorityDiagnosis
		},
	},
	{
		constructor: "KernelExecutionFailure",
		token: "kernel_execution_failure",
		decision: () => {
			setPauseAuthorityKernelPath("/nonexistent-opd03-c3-e20/pause-authority.js")
			try {
				return classifyPauseAuthority(APPLIED_DEAD_END)
			} finally {
				setPauseAuthorityKernelPath(null)
			}
		},
	},
]

afterEach(() => {
	setPauseAuthorityKernelPath(null)
})

describe("ACT-CLINEMM-OPD-03-C3 / E20 — an integrity fault never authorises a lifecycle transition", () => {
	it("CONTROL — the well-formed applied completion dead end yields a specific CAUSE (the harness is sound)", () => {
		const control = classifyPauseAuthority(APPLIED_DEAD_END)
		expect(control.kind).toBe("caused")
		expect(control.kind === "caused" ? control.cause : null).toBe("completion_hold_dead_end")
	})

	for (const row of FAULT_ROWS) {
		it(`${row.constructor} — the exact technical fault is RETAINED, and it is neither a cause nor a legacy restore`, () => {
			const diagnosis = row.decision()

			// The exact closed technical identity is retained (I11: never hidden).
			expect(diagnosis.kind).toBe("integrity_fault")
			expect(diagnosis.kind === "integrity_fault" ? diagnosis.fault : null).toBe(row.token)

			// A fault establishes NO stop cause: it cannot be read as an applied
			// completion dead end or any other closed cause.
			expect(diagnosis.kind).not.toBe("caused")
			// Nor is it a genuine legacy restoration.
			expect(diagnosis.kind).not.toBe("restored_legacy_interrupted_task")
		})
	}

	it("requested-only and non-aborted outcomes are NOT an applied terminal (fault, never a cause)", () => {
		// requested-only: the stop was REQUESTED, never applied.
		const requested = classifyPauseAuthority(
			facts({
				evidence: {
					state: "unique",
					terminalStatus: "aborted",
					terminalOutcome: "requested",
					abortOrigin: "runtime_controlled_stop",
					stopAuthority: "completion_gate",
					stopReason: "completion_hold_dead_end",
				},
			}),
		)
		expect(requested.kind).toBe("integrity_fault")
		expect(requested.kind === "integrity_fault" ? requested.fault : null).toBe("no_matching_applied_terminal")

		// a non-aborted terminal status is not the application of a stop.
		const notAborted = classifyPauseAuthority(
			facts({
				evidence: {
					state: "unique",
					terminalStatus: "completed",
					terminalOutcome: "applied",
					abortOrigin: "runtime_controlled_stop",
					stopAuthority: "completion_gate",
					stopReason: "completion_hold_dead_end",
				},
			}),
		)
		expect(notAborted.kind).toBe("integrity_fault")
		expect(notAborted.kind === "integrity_fault" ? notAborted.fault : null).toBe("no_matching_applied_terminal")
	})

	it("an unrecognized applied-stop token is a fault, not a guessed cause (I03)", () => {
		const unknownReason = classifyPauseAuthority(
			facts({
				evidence: {
					state: "unique",
					terminalStatus: "aborted",
					terminalOutcome: "applied",
					abortOrigin: "runtime_controlled_stop",
					stopAuthority: "completion_gate",
					stopReason: "some_reason_outside_the_closed_vocabulary",
				},
			}),
		)
		expect(unknownReason.kind).toBe("integrity_fault")
		expect(unknownReason.kind === "integrity_fault" ? unknownReason.fault : null).toBe("unrecognized_producer_token")

		// A bare prefix with NO detail does not establish a completion dead end.
		const barePrefix = classifyPauseAuthority(
			facts({
				evidence: {
					state: "unique",
					terminalStatus: "aborted",
					terminalOutcome: "applied",
					abortOrigin: "runtime_controlled_stop",
					stopAuthority: "completion_gate",
					stopReason: "twl_completion_hold_dead_end",
				},
			}),
		)
		expect(barePrefix.kind).toBe("integrity_fault")
		expect(barePrefix.kind === "integrity_fault" ? barePrefix.fault : null).toBe("unrecognized_producer_token")
	})

	it("the PRODUCTION resolver binds NO evidence without an accepted occurrence — and the kernel then faults", () => {
		// The kernel classifies the evidence state it is GIVEN; the production
		// resolver is what refuses to bind evidence without an accepted
		// occurrence. Both halves are exercised here, so the fault is established
		// at the real seam rather than assumed of the kernel.
		const withoutOccurrence = buildPauseAuthorityFacts(INTERRUPTED_WRITER, "session-opd03-c3-e20", undefined, undefined)
		expect(withoutOccurrence.evidence).toEqual({ state: "identity_missing" })

		const diagnosis = classifyPauseAuthority(withoutOccurrence)
		expect(diagnosis.kind).toBe("integrity_fault")
		expect(diagnosis.kind === "integrity_fault" ? diagnosis.fault : null).toBe("missing_expected_occurrence")

		// A FOREIGN occurrence: the operational applied-stop fact belongs to a
		// DIFFERENT run, so no evidence is bound to the accepted one — the
		// foreign fact is never borrowed.
		const foreignFact = {
			schemaVersion: 1 as const,
			runId: "run-opd03-c3-e20-FOREIGN",
			terminalStatus: "aborted" as const,
			applicationOutcome: "applied" as const,
			abortOrigin: "runtime_controlled_stop",
			stopAuthority: "completion_gate",
			stopReason: "completion_hold_dead_end",
		}
		const foreignBind = buildPauseAuthorityFacts(
			INTERRUPTED_WRITER,
			"session-opd03-c3-e20",
			OCCURRENCE,
			undefined,
			foreignFact as never,
		)
		expect(foreignBind.evidence, "a foreign applied-stop fact must never be bound to the accepted occurrence").toEqual({
			state: "none",
		})
		const foreignDiagnosis = classifyPauseAuthority(foreignBind)
		expect(foreignDiagnosis.kind).toBe("integrity_fault")
		expect(foreignDiagnosis.kind === "integrity_fault" ? foreignDiagnosis.fault : null).toBe("no_matching_applied_terminal")
	})

	it("the fail-closed infrastructure diagnosis is the kernel_execution_failure fault, never a cause or a success", () => {
		expect(KERNEL_EXECUTION_FAILURE_DIAGNOSIS.kind).toBe("integrity_fault")
		expect(
			KERNEL_EXECUTION_FAILURE_DIAGNOSIS.kind === "integrity_fault" ? KERNEL_EXECUTION_FAILURE_DIAGNOSIS.fault : null,
		).toBe("kernel_execution_failure")
	})
})
