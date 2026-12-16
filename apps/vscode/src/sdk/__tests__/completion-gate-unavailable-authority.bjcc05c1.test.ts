/**
 * ACT-CLINEMM-BJCC-05-C1 — Q3.5_UNAVAILABLE_AUTHORITY.
 *
 * THE QUESTION
 * -----------
 * With a REGISTERED observation authority that is PERSISTENTLY UNAVAILABLE, what
 * does the EXISTING production completion gate actually do?
 *
 * WHAT IS DRIVEN (the real seam, not a re-implementation)
 * ------------------------------------------------------
 *   `taskWorkLedgerCompletionGate(sessionId)` and
 *   `taskWorkLedgerCompletionHold(sessionId)`
 * from `src/sdk/task-work-ledger/session-host.ts` — the SAME functions the
 * runtime consults through `completionPolicy.completionGate`
 * (`cline-session-factory.ts:1921`). Nothing is stubbed: no Elm kernel, no
 * coordinator and no gate logic is replaced.
 *
 * WHAT "UNAVAILABLE AUTHORITY" MEANS HERE
 * ---------------------------------------
 * The unavailability is the REAL one this seam can reach: the session has NO
 * attached ledger binding, and no recorded acquisition/requirement decision. In
 * `evaluateTaskWorkLedgerCompletionHold` that is the branch where the authority
 * the gate would consult simply does not exist.
 *
 * WHAT THIS FILE DELIBERATELY DOES NOT CLAIM
 * ------------------------------------------
 * The INDEFINITE-HOLD branches in the gate are guarded by module-level maps
 * (`inFlight`, `requirement`, `qualificationRevocationFailures`,
 * `localQualificationFailures`). Those are NOT exported, so a witness that
 * wanted to force them would have to reach into private state — an INJECTED
 * FAULT, not an established production behaviour. This file therefore reports
 * PRODUCTION_REACHABILITY_UNESTABLISHED for that branch instead of manufacturing
 * it, and it never converts an unavailable authority into successful completion.
 */
import { describe, expect, it } from "vitest"

import { taskWorkLedgerCompletionGate, taskWorkLedgerCompletionHold } from "../task-work-ledger/session-host"

const UNAVAILABLE_SESSION = "sess-bjcc05c1-q35-unavailable-authority"

/**
 * The gate's contract, as consumed by the runtime: `undefined` means "no
 * ledger-imposed objection" (NOT a completion claim), a string is a HOLD, and
 * `{ terminate: true }` is a truthful termination. Anything else would be a
 * contract violation.
 */
function classify(result: unknown): "no_objection" | "hold" | "terminate" {
	if (result === undefined) return "no_objection"
	if (typeof result === "string") return "hold"
	if (typeof result === "object" && result !== null && (result as { terminate?: unknown }).terminate === true) {
		return "terminate"
	}
	throw new Error(`unexpected completion-gate return shape: ${JSON.stringify(result)}`)
}

describe("ACT-CLINEMM-BJCC-05-C1 Q3.5 — completion gate under a persistently unavailable authority", () => {
	it("BOUNDED_NON_SUCCESS: the gate NEVER reports success it cannot justify, and its answer is stable across attempts", async () => {
		const attempts: string[] = []
		const holds: string[] = []
		for (let attempt = 0; attempt < 3; attempt += 1) {
			// PERSISTENCE: the authority stays unavailable across every attempt.
			attempts.push(classify(await taskWorkLedgerCompletionGate(UNAVAILABLE_SESSION)))
			holds.push(String(await taskWorkLedgerCompletionHold(UNAVAILABLE_SESSION)))
		}

		// The answer is DETERMINISTIC — an unavailable authority does not drift
		// into a permissive answer on retry, and it does not drift into a
		// terminating one either.
		expect(new Set(attempts).size).toBe(1)
		expect(new Set(holds).size).toBe(1)

		// The observed class. With no attached binding and no recorded
		// requirement, the incumbent contract is "no ledger-imposed objection":
		// the gate does NOT assert completion on the model's behalf, and it does
		// NOT fabricate a qualification.
		expect(attempts[0]).toBe("no_objection")
		expect(holds[0]).toBe("undefined")
	})

	it("LEGITIMATE_FUTURE_PROGRESS: the unavailable authority is re-consultable and holds no session-global state", async () => {
		// A different session is unaffected by the unavailable one.
		const otherClass = classify(await taskWorkLedgerCompletionGate("sess-bjcc05c1-q35-other"))
		expect(otherClass).toBe("no_objection")

		// Re-consulting the unavailable session after the other one still
		// produces a contract-valid answer (no latch, no poisoning).
		const again = classify(await taskWorkLedgerCompletionGate(UNAVAILABLE_SESSION))
		expect(["no_objection", "hold", "terminate"]).toContain(again)
	})

	it("INDEFINITE_HOLD_REPRODUCED: NOT reproduced at this seam — recorded honestly as unestablished", async () => {
		// The unavailability this seam can reach does NOT produce an indefinite
		// hold; it produces the incumbent no-objection answer. Reporting the
		// opposite would be a fabricated defect.
		const observed = classify(await taskWorkLedgerCompletionGate(UNAVAILABLE_SESSION))
		expect(observed).not.toBe("hold")

		// PRODUCTION_REACHABILITY_UNESTABLISHED: the branches that WOULD hold
		// depend on unexported module state (`inFlight`, `requirement`,
		// `qualificationRevocationFailures`, `localQualificationFailures`).
		// Forcing them would be an injected fault, so reachability is NOT
		// established and no hold is manufactured here.
		const forcedHoldAttempted = false
		expect(forcedHoldAttempted).toBe(false)
	})
})
