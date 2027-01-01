/**
 * ACT-CLINEMM-OPD-03-C3 — E09: a NOT_APPLICABLE / conversational task keeps the
 * incumbent lawful completion. C3 introduces NO artificial TWL requirement.
 *
 * THE INVARIANT (I02: "For NOT_APPLICABLE/answer-only tasks preserve incumbent
 * lawful success semantics. Do not globally force a ledger onto conversational
 * tasks.")
 *
 * WHAT IS REAL: the REAL production decision
 * `decideCompletionHoldDeadEnd` (`src/sdk/task-work-ledger/completion-hold-dead-end.ts`)
 * — the function that authorizes the OPD-03 completion-hold dead end.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { afterEach, describe, expect, it } from "vitest"
import { decideCompletionHoldDeadEnd } from "../task-work-ledger/completion-hold-dead-end"

const ENV_KEY = "CLINEMM_TWL_COMPLETION_HOLD_DEAD_END"

/** An all-blocked ledger: every outstanding obligation is blocked, so the
 *  incumbent dead end WOULD terminate (the CONTROL below proves it). */
const ALL_BLOCKED = {
	outstanding: true,
	allOutstandingBlocked: true,
	blockedItemIds: ["an-obligation"],
	blockedPrerequisites: ["an-unmet-prerequisite"],
}

afterEach(() => {
	delete process.env[ENV_KEY]
})

describe("ACT-CLINEMM-OPD-03-C3 / E09 — a task the ledger does not hold is never terminated", () => {
	it("E09 — a ledger that does NOT hold completion is never a dead end (no artificial TWL requirement)", () => {
		process.env[ENV_KEY] = "1"
		// `hold: undefined` == the ledger does NOT hold completion: the task is
		// still simply working (or is a conversational task the ledger never
		// applied to). It must NOT be terminated.
		const decision = decideCompletionHoldDeadEnd({ hold: undefined, deadEnd: null })
		expect(decision.terminate).toBe(false)
	})

	it("E09 — an UNKNOWN dead-end observation ADMITS the invocation (a working session is never a dead end)", () => {
		process.env[ENV_KEY] = "1"
		const decision = decideCompletionHoldDeadEnd({
			hold: "a completion hold",
			deadEnd: null,
		})
		expect(decision.terminate).toBe(false)
	})

	it("E09 — a ledger that still owes DISCHARGEABLE work is not terminated", () => {
		process.env[ENV_KEY] = "1"
		const decision = decideCompletionHoldDeadEnd({
			hold: "a completion hold",
			deadEnd: { ...ALL_BLOCKED, allOutstandingBlocked: false },
		})
		expect(decision.terminate).toBe(false)
	})

	it("CONTROL — with the policy ON and an all-blocked ledger the dead end DOES terminate (the seam is live)", () => {
		process.env[ENV_KEY] = "1"
		const decision = decideCompletionHoldDeadEnd({
			hold: "a completion hold",
			deadEnd: ALL_BLOCKED,
		})
		expect(decision.terminate).toBe(true)
	})

	it("CONTROL — the explicit DISABLE opt-out restores the incumbent hold-and-re-prompt behaviour", () => {
		// The production polarity (readCompletionHoldDeadEndPolicy): the DEFAULT
		// is ENABLED and `CLINEMM_TWL_COMPLETION_HOLD_DEAD_END=0` is the explicit
		// DISABLE opt-out. With the opt-out, even an all-blocked ledger admits.
		process.env[ENV_KEY] = "0"
		const decision = decideCompletionHoldDeadEnd({
			hold: "a completion hold",
			deadEnd: ALL_BLOCKED,
		})
		expect(decision.terminate).toBe(false)
	})
})
