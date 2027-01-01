/**
 * ACT-CLINEMM-OPD-03-C6 — STRICT E01-E26 ROSTER GATE (amended E21).
 *
 * The roster is FROZEN independent of results. This gate rejects (never
 * repairs) a roster that is missing an ID, duplicates one, carries an
 * unknown/extra ID, is out of frozen order, contradicts its own status, or
 * binds a witness file that does not exist on disk.
 *
 * It also reports the EXPLICIT GAPS: rows with NO executed witness are named,
 * so an absent arm can never be mistaken for a passing one.
 */
import { existsSync } from "node:fs"
import { resolve as resolvePath } from "node:path"
import { describe, expect, it } from "vitest"
import { E_ROSTER, FROZEN_E_IDS, type RosterRow, validateRoster } from "./opd03-c6-e-roster"

const here = __dirname
const witnessExists = (w: string) => existsSync(resolvePath(here, w))

describe("ACT-CLINEMM-OPD-03-C6 / E01-E26 frozen roster", () => {
	it("the frozen roster is COMPLETE, ORDERED and DISTINCT and every bound witness file exists", () => {
		const result = validateRoster(E_ROSTER, witnessExists)
		const gaps = E_ROSTER.filter((r) => r.status === "NO_WITNESS").map((r) => r.id)
		// eslint-disable-next-line no-console
		console.log("C6_E_ROSTER " + JSON.stringify({ rows: E_ROSTER.length, failures: result.failures, gaps }))

		expect(result.failures).toEqual([])
		expect(result.ok).toBe(true)
		// 26 frozen IDs, in contract order.
		expect(E_ROSTER.map((r) => r.id)).toEqual([...FROZEN_E_IDS])
		expect(new Set(E_ROSTER.map((r) => r.id)).size).toBe(26)
		// Every frozen ID now binds a witness on this subject. The E11 and E25
		// rendered-presentation arms are bound to the real webview render
		// witnesses (opd03-c3-e11.terminal-surface / opd03-c3-e25.activity-status);
		// an earlier roster revision wrongly recorded them as NO_WITNESS.
		expect(gaps).toEqual([])
	})

	it("ADVERSE: a MISSING row is rejected", () => {
		const rows = E_ROSTER.filter((r) => r.id !== "E19")
		const result = validateRoster(rows, witnessExists)
		expect(result.ok).toBe(false)
		expect(result.failures).toContain("missing:E19")
	})

	it("ADVERSE: a DUPLICATED row is rejected", () => {
		const rows: RosterRow[] = [...E_ROSTER, E_ROSTER[0]]
		const result = validateRoster(rows, witnessExists)
		expect(result.ok).toBe(false)
		expect(result.failures).toContain("duplicate:E01")
	})

	it("ADVERSE: an UNKNOWN/EXTRA row is rejected", () => {
		const rows: RosterRow[] = [...E_ROSTER, { id: "E27", subkeys: ["invented"], witness: null, status: "NO_WITNESS" }]
		const result = validateRoster(rows, witnessExists)
		expect(result.ok).toBe(false)
		expect(result.failures).toContain("unknown:E27")
	})

	it("ADVERSE: a bound witness file that does not exist on disk is rejected", () => {
		const result = validateRoster(E_ROSTER, () => false)
		expect(result.ok).toBe(false)
		expect(result.failures.some((f) => f.startsWith("missing-witness-file:"))).toBe(true)
	})

	it("ADVERSE: a status that contradicts its witness binding is rejected", () => {
		const rows: RosterRow[] = E_ROSTER.map((r) =>
			r.id === "E01" ? { ...r, witness: null, status: "WITNESS_BOUND" as const } : r,
		)
		const result = validateRoster(rows, witnessExists)
		expect(result.ok).toBe(false)
		expect(result.failures).toContain("status-contradiction:E01")
	})
})
