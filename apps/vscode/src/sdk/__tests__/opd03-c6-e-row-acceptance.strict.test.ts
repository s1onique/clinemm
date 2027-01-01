/**
 * ACT-CLINEMM-OPD-03-C6 — STRICT PER-ROW EXECUTED ACCEPTANCE GATE.
 *
 * Rejects an acceptance record that leaves a frozen E-ID uncovered, covers an
 * unknown ID, covers an ID twice, records a row with failures, or records a row
 * that never executed (passed <= 0). Also names the subkey arms that are NOT
 * individually exercised, so file-level green is never read as subkey coverage.
 */
import { describe, expect, it } from "vitest"
import { FROZEN_E_IDS } from "./opd03-c6-e-roster"
import { E19_ORDER, EXECUTED_ROWS, UNEXERCISED_SUBKEY_ARMS, validateAcceptance } from "./opd03-c6-e-row-acceptance"

describe("ACT-CLINEMM-OPD-03-C6 / executed per-row acceptance", () => {
	it("every frozen E-ID has an executed, GREEN outcome and no ID is duplicated or unknown", () => {
		const result = validateAcceptance(EXECUTED_ROWS, FROZEN_E_IDS)
		// eslint-disable-next-line no-console
		console.log(
			"C6_E_ACCEPTANCE " +
				JSON.stringify({
					runRows: EXECUTED_ROWS.length,
					failures: result.failures,
					unexercisedSubkeyArms: UNEXERCISED_SUBKEY_ARMS,
				}),
		)
		expect(result.failures).toEqual([])
		expect(result.ok).toBe(true)
	})

	it("the E19 Path C consumption ORDER is frozen: finalizing before terminal, one owned dispatch, zero foreign dispatch", () => {
		expect(E19_ORDER.ownedFirstPass).toEqual(["finalizing"])
		expect(E19_ORDER.ownedAfterRelease).toEqual(["finalizing", "terminal_non_success"])
		expect(E19_ORDER.ownedDispatches).toBe(1)
		expect(E19_ORDER.foreignDispatches).toBe(0)
		expect(E19_ORDER.foreignRetained).toBe(1)
	})

	it("ADVERSE: an uncovered frozen ID is rejected", () => {
		const rows = EXECUTED_ROWS.filter((r) => !r.ids.includes("E19"))
		const result = validateAcceptance(rows, FROZEN_E_IDS)
		expect(result.ok).toBe(false)
		expect(result.failures).toContain("uncovered-id:E19")
	})

	it("ADVERSE: an unknown/extra ID is rejected", () => {
		const rows = [...EXECUTED_ROWS, { ids: ["E27"], witness: "x", runner: "bun" as const, passed: 1, failed: 0 }]
		const result = validateAcceptance(rows, FROZEN_E_IDS)
		expect(result.ok).toBe(false)
		expect(result.failures).toContain("unknown-id:E27")
	})

	it("ADVERSE: an ID covered twice is rejected", () => {
		const rows = [...EXECUTED_ROWS, EXECUTED_ROWS[0]]
		const result = validateAcceptance(rows, FROZEN_E_IDS)
		expect(result.ok).toBe(false)
		expect(result.failures).toContain("duplicate-coverage:E01")
	})

	it("ADVERSE: a row recording failures is rejected", () => {
		const rows = EXECUTED_ROWS.map((r) => (r.ids.includes("E08") ? { ...r, failed: 1 } : r))
		const result = validateAcceptance(rows, FROZEN_E_IDS)
		expect(result.ok).toBe(false)
		expect(result.failures).toContain("row-has-failures:E08")
	})

	it("ADVERSE: a row that never executed is rejected", () => {
		const rows = EXECUTED_ROWS.map((r) => (r.ids.includes("E08") ? { ...r, passed: 0 } : r))
		const result = validateAcceptance(rows, FROZEN_E_IDS)
		expect(result.ok).toBe(false)
		expect(result.failures).toContain("row-not-executed:E08")
	})
})
