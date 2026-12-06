/**
 * ACT-CLINEMM-TWL-CONTROL-PLANE-BOUND-01 (W6) — FOCUSED CONSERVATION TESTS.
 *
 * The conservation matrix is a CONTRACT INVENTORY, not a requirement for a
 * new file per row. This file covers every row that is decided at the
 * CONTROL-PLANE BOUNDARY; the rows that are decided by the runtime itself
 * are covered by the connected fixture
 * (`task-work-ledger.control-plane-bound01.test.ts`).
 *
 * WHAT IS REAL: the production decision function and the production policy
 * switch. WHAT IS SUBSTITUTED: the OBSERVED STATE, which is supplied as
 * data — the decision is a pure function over it.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { afterEach, describe, expect, it } from "vitest"
import {
	decideControlPlaneBound,
	readControlPlaneBoundEnvironmentOverride,
	resolveControlPlaneBoundPolicy,
	TWL_CONTROL_PLANE_BOUND_EXHAUSTED_PREFIX,
	type TWLControlPlaneBoundInput,
} from "../task-work-ledger/control-plane-bound"

const ENV_KEY = "CLINEMM_TWL_CONTROL_PLANE_BOUND"
const priorEnv = process.env[ENV_KEY]

afterEach(() => {
	if (priorEnv === undefined) delete process.env[ENV_KEY]
	else process.env[ENV_KEY] = priorEnv
})

/** The exhausted observation: ownerless, grace elapsed, continuation attempted. */
const EXHAUSTED = {
	activeItemId: null,
	continuationAttempted: true,
	graceElapsed: true,
	noContinuationTarget: false,
	suspended: false,
	terminal: false,
}

function input(exhaustion: TWLControlPlaneBoundInput["exhaustion"]): TWLControlPlaneBoundInput {
	return { sessionId: "SESSION-POLICY", exhaustion }
}

describe("ACT-CLINEMM-TWL-CONTROL-PLANE-BOUND-01 / W6 focused conservation", () => {
	it("S10 — DEFAULT OFF: with the switch absent the bound never denies", () => {
		delete process.env[ENV_KEY]
		expect(resolveControlPlaneBoundPolicy().enabled).toBe(false)
		const decision = decideControlPlaneBound(input(EXHAUSTED))
		expect(decision.admit).toBe(true)
		expect(decision.reason).toBe("policy_disabled")
	})

	it("the switch reads exactly like the existing TWL switches", () => {
		process.env[ENV_KEY] = "1"
		expect(readControlPlaneBoundEnvironmentOverride()).toBe(true)
		process.env[ENV_KEY] = "true"
		expect(readControlPlaneBoundEnvironmentOverride()).toBe(true)
		process.env[ENV_KEY] = "0"
		expect(readControlPlaneBoundEnvironmentOverride()).toBe(false)
		process.env[ENV_KEY] = ""
		expect(readControlPlaneBoundEnvironmentOverride()).toBeUndefined()
		delete process.env[ENV_KEY]
		expect(readControlPlaneBoundEnvironmentOverride()).toBeUndefined()
	})

	it("L11 — the exhaustion denial is produced ONLY on a fully established ownerless-and-exhausted state", () => {
		process.env[ENV_KEY] = "1"

		// L11 / unknown state: an unreadable ledger is NOT an established
		// ownerless state, so it admits.
		expect(decideControlPlaneBound(input(null)).admit).toBe(true)

		// P03 / a valid committed allocation always admits — a model that
		// establishes ownership is never denied.
		const owned = decideControlPlaneBound(input({ ...EXHAUSTED, activeItemId: "w1" }))
		expect(owned.admit).toBe(true)
		expect(owned.reason).toBe("allocation_present")

		// S01 / the grace has not elapsed yet: the model still has its
		// scheduling authority.
		const notElapsed = decideControlPlaneBound(input({ ...EXHAUSTED, graceElapsed: false }))
		expect(notElapsed.admit).toBe(true)
		expect(notElapsed.reason).toBe("grace_not_elapsed")

		// S01 / the continuation has not been attempted yet.
		const notAttempted = decideControlPlaneBound(input({ ...EXHAUSTED, continuationAttempted: false }))
		expect(notAttempted.admit).toBe(true)
		expect(notAttempted.reason).toBe("continuation_not_attempted")

		// A suspended ledger admits: an explicit resume is required.
		expect(decideControlPlaneBound(input({ ...EXHAUSTED, suspended: true })).admit).toBe(true)
		// A terminal ledger admits: the completion authority owns the outcome.
		expect(decideControlPlaneBound(input({ ...EXHAUSTED, terminal: true })).admit).toBe(true)

		// The fully established state denies, with a DISTINGUISHABLE reason.
		const denied = decideControlPlaneBound(input(EXHAUSTED))
		expect(denied.admit).toBe(false)
		expect(denied.reason.startsWith(TWL_CONTROL_PLANE_BOUND_EXHAUSTED_PREFIX)).toBe(true)

		// W3.2 / CORRECTION-01 — the NO-SUCCESSOR cause denies too, and its
		// reason names the DIFFERENT cause: no continuation was attempted because
		// there was nothing the kernel would accept.
		const noSuccessor = decideControlPlaneBound(
			input({ ...EXHAUSTED, continuationAttempted: false, noContinuationTarget: true }),
		)
		expect(noSuccessor.admit).toBe(false)
		expect(noSuccessor.reason).toBe(`${TWL_CONTROL_PLANE_BOUND_EXHAUSTED_PREFIX}no_admissible_successor`)
		// The attempted-and-refused cause keeps its own wording.
		expect(denied.reason).toBe(`${TWL_CONTROL_PLANE_BOUND_EXHAUSTED_PREFIX}no_item_owns_the_execution_quantum`)
		// Neither a continuation-attempted NOR a no-successor fact still admits.
		expect(
			decideControlPlaneBound(input({ ...EXHAUSTED, continuationAttempted: false, noContinuationTarget: false })).admit,
		).toBe(true)
	})

	it("the denial reason never claims completion, cancellation or a user handoff", () => {
		process.env[ENV_KEY] = "1"
		const reason = decideControlPlaneBound(input(EXHAUSTED)).reason
		expect(reason).not.toContain("complete")
		expect(reason).not.toContain("cancel")
		expect(reason).not.toContain("awaiting")
		expect(reason).not.toContain("your turn")
	})
})
