/**
 * ACT-CLINEMM-RUNTIME-CONTROLLED-STOP-CAUSAL-CLOSURE-01 — W2 WITNESS.
 *
 * WHAT THIS WITNESS PROVES
 * -----------------------
 *
 * The incident's retained evidence said only
 * `{ abortOrigin: "runtime_controlled_stop" }`. That origin is produced by
 * SEVERAL distinct production authorities, all terminating through the same
 * `applyStopControl` sink, so the origin alone could NOT say which authority
 * decided the stop — and the free-form `abortReason` is deliberately dropped
 * by the incident-export boundary, so it could not discriminate either.
 *
 * These witnesses prove the CLOSED, TYPED capture now carries the decision:
 *
 *   G1  The typed STOP REASON and STOP AUTHORITY are closed vocabularies.
 *   G2  The typed fields SURVIVE the incident-export projection (the
 *       property the free-form reason does not have).
 *   G3  An unrecognized reason stays EXPLICITLY unknown ("unclassified"),
 *       never back-filled with a guess.
 *   G4  An out-of-vocabulary value is DROPPED by the export, never coerced.
 *   G5  The distinct authorities remain DISTINGUISHABLE in the export.
 *   G6  An operator cancellation stays distinguishable from a controlled
 *       stop and is never given a runtime stop authority it does not have.
 */
import { describe, expect, it } from "vitest"
import { MBT_STRING_FACT_VOCABULARIES, projectMbtPayload, projectMbtRecord } from "../incident-evidence-mbt-facts"

describe("ACT-CLINEMM-RUNTIME-CONTROLLED-STOP-CAUSAL-CLOSURE-01 — W2", () => {
	it("G1: the typed stop reason and authority are CLOSED vocabularies", () => {
		// The authority vocabulary names the production seams that can
		// request a controlled stop. A value outside it is not a member.
		const authority = MBT_STRING_FACT_VOCABULARIES.stopAuthority
		expect(authority).toBeDefined()
		expect(authority.has("completion_gate")).toBe(true)
		expect(authority.has("terminal_authority")).toBe(true)
		expect(authority.has("bounded_recovery_latch")).toBe(true)
		expect(authority.has("observation_capacity")).toBe(true)
		expect(authority.has("runtime_hook")).toBe(true)
		expect(authority.has("unclassified")).toBe(true)
		// A seam that does not exist is NOT a member.
		expect(authority.has("a_seam_that_does_not_exist")).toBe(false)

		const reason = MBT_STRING_FACT_VOCABULARIES.stopReason
		expect(reason).toBeDefined()
		expect(reason.has("execution_stagnation_recovery_exhausted")).toBe(true)
		expect(reason.has("bounded_recovery_exhausted")).toBe(true)
		expect(reason.has("observation_capacity_exhausted")).toBe(true)
		expect(reason.has("twl_control_plane_bound_exhausted")).toBe(true)
		expect(reason.has("twl_work_plane_admission_denied")).toBe(true)
		expect(reason.has("unclassified")).toBe(true)
		expect(reason.has("a_reason_that_does_not_exist")).toBe(false)
	})

	it("G2: the typed fields SURVIVE the incident-export projection", () => {
		// This is the property the free-form reason does NOT have: the
		// exported incident can now say WHICH authority decided the stop
		// and WHY, in typed terms.
		const projected = projectMbtPayload({
			abortOrigin: "runtime_controlled_stop",
			stopAuthority: "terminal_authority",
			stopReason: "execution_stagnation_recovery_exhausted",
			terminalPath: "controlled_stop",
			status: "aborted",
		})

		expect(projected.abortOrigin).toBe("runtime_controlled_stop")
		expect(projected.stopAuthority).toBe("terminal_authority")
		expect(projected.stopReason).toBe("execution_stagnation_recovery_exhausted")
	})

	it("G2b: the typed fields survive the WHOLE-RECORD projection", () => {
		const projected = projectMbtRecord({
			seq: 150,
			event: "run_abort_requested",
			evidenceBoundary: "observed",
			sessionId: "session-rcsc-01",
			runId: "run_rcsc_01",
			payload: {
				abortOrigin: "runtime_controlled_stop",
				stopAuthority: "runtime_hook",
				stopReason: "twl_control_plane_bound_exhausted",
				terminalPath: "controlled_stop",
				status: "aborted",
			},
		})

		expect(projected.event).toBe("run_abort_requested")
		const payload = projected.payload as Record<string, unknown>
		expect(payload.stopAuthority).toBe("runtime_hook")
		expect(payload.stopReason).toBe("twl_control_plane_bound_exhausted")
	})

	it("G3: an unknown stop reason stays EXPLICITLY unknown, never a guess", () => {
		// The `unclassified` member is a FIRST-CLASS value: the capture says
		// "the cause is NOT known" instead of leaving the fact absent or
		// inventing one.
		const projected = projectMbtPayload({
			abortOrigin: "runtime_controlled_stop",
			stopAuthority: "unclassified",
			stopReason: "unclassified",
		})
		expect(projected.stopReason).toBe("unclassified")
		expect(projected.stopAuthority).toBe("unclassified")
	})

	it("G3b: an EXPLICITLY unclassified authority survives the export", () => {
		// A runtime-controlled stop whose producer declared NO authority now
		// carries the CLOSED, TYPED value `"unclassified"` — an explicit
		// statement that the deciding seam is NOT KNOWN, rather than the
		// field's silent absence (which is indistinguishable from a producer
		// that never ran).
		//
		// The export boundary must carry that value UNCHANGED: an explicit
		// "not known" is a fact an incident can use.
		const projected = projectMbtPayload({
			abortOrigin: "runtime_controlled_stop",
			stopAuthority: "unclassified",
			stopReason: "unclassified",
			terminalPath: "controlled_stop",
			status: "aborted",
		})
		expect(projected.stopAuthority).toBe("unclassified")
		expect(projected.stopReason).toBe("unclassified")
	})

	it("G4: an out-of-vocabulary value is DROPPED, never coerced", () => {
		const projected = projectMbtPayload({
			abortOrigin: "runtime_controlled_stop",
			stopAuthority: "an_authority_the_runtime_never_declares",
			stopReason: "a_reason_the_runtime_never_declares",
		})
		expect(projected.stopAuthority).toBeUndefined()
		expect(projected.stopReason).toBeUndefined()
		// The FREE-FORM reason stays out, exactly as before: a free-form
		// string is the one shape that can carry content.
		expect(projected.abortReason).toBeUndefined()
	})

	it("G5: the distinct authorities remain DISTINGUISHABLE in the export", () => {
		const completionGate = projectMbtPayload({
			abortOrigin: "runtime_controlled_stop",
			stopAuthority: "completion_gate",
			stopReason: "completion_hold_dead_end",
		})
		const terminal = projectMbtPayload({
			abortOrigin: "runtime_controlled_stop",
			stopAuthority: "terminal_authority",
			stopReason: "execution_stagnation_recovery_exhausted",
		})
		const latch = projectMbtPayload({
			abortOrigin: "runtime_controlled_stop",
			stopAuthority: "bounded_recovery_latch",
			stopReason: "bounded_recovery_exhausted",
		})
		const capacity = projectMbtPayload({
			abortOrigin: "runtime_controlled_stop",
			stopAuthority: "observation_capacity",
			stopReason: "observation_capacity_exhausted",
		})
		const hook = projectMbtPayload({
			abortOrigin: "runtime_controlled_stop",
			stopAuthority: "runtime_hook",
			stopReason: "twl_work_plane_admission_denied",
		})

		// SAME origin, DIFFERENT authority: this is precisely the fact the
		// incident could NOT express, because every one of these stops was
		// reported as the same `runtime_controlled_stop` origin.
		const authorities = new Set([
			completionGate.stopAuthority,
			terminal.stopAuthority,
			latch.stopAuthority,
			capacity.stopAuthority,
			hook.stopAuthority,
		])
		expect(authorities.size).toBe(5)

		// And each one keeps its own reason.
		expect(completionGate.stopReason).toBe("completion_hold_dead_end")
		expect(terminal.stopReason).toBe("execution_stagnation_recovery_exhausted")
		expect(latch.stopReason).toBe("bounded_recovery_exhausted")
		expect(capacity.stopReason).toBe("observation_capacity_exhausted")
		expect(hook.stopReason).toBe("twl_work_plane_admission_denied")
	})

	it("G6: an operator cancellation stays DISTINGUISHABLE from a controlled stop", () => {
		// CONSERVATION: the operator's cancellation is not reclassified as
		// a runtime-initiated stop by the new fields.
		const operator = projectMbtPayload({
			abortOrigin: "explicit_abort_request",
			terminalPath: "observed_cancellation",
			status: "aborted",
		})
		const runtime = projectMbtPayload({
			abortOrigin: "runtime_controlled_stop",
			stopAuthority: "terminal_authority",
			stopReason: "execution_stagnation_recovery_exhausted",
			terminalPath: "controlled_stop",
			status: "aborted",
		})

		expect(operator.abortOrigin).toBe("explicit_abort_request")
		expect(runtime.abortOrigin).toBe("runtime_controlled_stop")
		expect(operator.abortOrigin).not.toBe(runtime.abortOrigin)
		// The operator cancellation carries NO runtime stop authority: the
		// capture never invents one.
		expect(operator.stopAuthority).toBeUndefined()
	})

	it("G7: RUNTIME-PRODUCED typed facts survive the incident-export boundary", () => {
		// These are the EXACT payloads the runtime's `run_abort_requested`
		// observation carries (see the producer inventory in
		// `sdk/packages/agents/src/agent-runtime.runtime-controlled-stop-probe.probe01.test.ts`).
		// The export boundary must carry every one of them UNCHANGED —
		// a typed fact that the export drops is a fact the incident cannot
		// use.
		const runtimeProduced: Array<{
			readonly authority: string
			readonly reason: string
		}> = [
			{ authority: "completion_gate", reason: "completion_hold_dead_end" },
			{
				authority: "terminal_authority",
				reason: "execution_stagnation_recovery_exhausted",
			},
			{ authority: "bounded_recovery_latch", reason: "bounded_recovery_exhausted" },
			{
				authority: "observation_capacity",
				reason: "observation_capacity_exhausted",
			},
			{ authority: "runtime_hook", reason: "twl_control_plane_bound_exhausted" },
			{
				authority: "mistake_tracker",
				reason: "twl_work_plane_admission_denied",
			},
			{ authority: "unclassified", reason: "unclassified" },
		]

		// CARDINALITY FIRST: an assertion over an empty collection proves
		// nothing.
		expect(runtimeProduced.length).toBeGreaterThan(0)

		for (const entry of runtimeProduced) {
			const projected = projectMbtPayload({
				abortOrigin: "runtime_controlled_stop",
				stopAuthority: entry.authority,
				stopReason: entry.reason,
				terminalPath: "controlled_stop",
				status: "aborted",
			})
			expect(projected.stopAuthority).toBe(entry.authority)
			expect(projected.stopReason).toBe(entry.reason)
		}
	})

	it("G8: the operator cancellation's typed reason survives the export", () => {
		// The runtime emits `stopReason: "operator_cancellation"` for an
		// explicit operator cancellation and NO `stopAuthority`. Both
		// facts must survive the export: the reason survives, and the
		// absent authority stays ABSENT (never back-filled with a
		// fabricated runtime authority).
		const projected = projectMbtPayload({
			abortOrigin: "explicit_abort_request",
			stopReason: "operator_cancellation",
			terminalPath: "observed_cancellation",
			status: "aborted",
		})
		expect(projected.stopReason).toBe("operator_cancellation")
		expect(projected.stopAuthority).toBeUndefined()
	})
})
