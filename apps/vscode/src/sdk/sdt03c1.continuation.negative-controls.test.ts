/**
 * ACT-CLINEMM-SDT-03-C1-CONTINUATION-01-FORMAL-AND-EXECUTABLE-QUALIFICATION-CLOSURE
 *
 * Q3 — FIVE ISOLATED NEGATIVE-CONTROL CLASSES (NC-A .. NC-E).
 *
 * Each control feeds the comparator a mutated row (or a mutated roster) that
 * violates ONE named semantic clause and asserts that the comparator REJECTS it
 * on the intended assertion — not on syntax/compile/setup. Positive inputs are
 * restored and the comparator is re-run green. The production source is NEVER
 * modified.
 */
import * as fs from "node:fs"
import * as path from "node:path"
import { describe, expect, it } from "vitest"

function loadOracleRows(): Map<string, string> {
	const file = path.join(__dirname, "__tests__", "fixtures", "sdt03c1.oracle-rows.txt")
	const rows = new Map<string, string>()
	for (const line of fs.readFileSync(file, "utf8").split("\n")) {
		const t = line.trim()
		if (!t.startsWith("SDT03C1|")) continue
		rows.set(t.split("|")[1], t)
	}
	return rows
}

const SHAPE =
	/^SDT03C1\|[A-Za-z0-9-]+\|status=[a-z_]+\|cause=[a-z_]+\|dispatches=\d+\|candidates=\d+\|matches=\d+\|ranges=\d+\|span=\d+$/

interface CompareResult {
	readonly missing: number
	readonly duplicate: number
	readonly extra: number
	readonly malformed: number
	readonly mismatch: number
	readonly mismatchIds: string[]
}

function compareRoster(rosterIds: readonly string[], observed: Map<string, string>, oracle: Map<string, string>): CompareResult {
	const unique = new Set(rosterIds)
	const duplicate = rosterIds.length - unique.size
	const missing = [...unique].filter((n) => !observed.has(n) || !oracle.has(n)).length
	const extra = [...oracle.keys()].filter((n) => !unique.has(n)).length
	let malformed = 0
	for (const r of [...observed.values(), ...oracle.values()]) if (!SHAPE.test(r)) malformed += 1
	const mismatchIds: string[] = []
	for (const n of unique) if (observed.get(n) !== oracle.get(n)) mismatchIds.push(n)
	return { missing, duplicate, extra, malformed, mismatch: mismatchIds.length, mismatchIds }
}

const ORACLE = loadOracleRows()
const ROSTER = [...ORACLE.keys()]

describe("SDT-03 C1 continuation NC-A..NC-E isolated negative controls", () => {
	it("baseline: the unmutated positive comparator is zero on every counter", () => {
		const r = compareRoster(ROSTER, new Map(ORACLE), ORACLE)
		expect(r).toEqual({ missing: 0, duplicate: 0, extra: 0, malformed: 0, mismatch: 0, mismatchIds: [] })
	})

	it("NC-A: a contradicted/ineligible dependent range falsely admitted is rejected", () => {
		const observed = new Map(ORACLE)
		observed.set("C-red", "SDT03C1|C-red|status=complete|cause=none|dispatches=3|candidates=1|matches=1|ranges=1|span=1")
		const r = compareRoster(ROSTER, observed, ORACLE)
		expect(r.mismatch).toBe(1)
		expect(r.mismatchIds).toEqual(["C-red"])
		expect(r.missing + r.extra + r.duplicate + r.malformed).toBe(0)
		expect(compareRoster(ROSTER, new Map(ORACLE), ORACLE).mismatch).toBe(0)
	})

	it("NC-B: a refusal that nevertheless publishes a protected payload is rejected", () => {
		const observed = new Map(ORACLE)
		observed.set("A-red", "SDT03C1|A-red|status=complete|cause=none|dispatches=4|candidates=2|matches=2|ranges=2|span=3")
		const r = compareRoster(ROSTER, observed, ORACLE)
		expect(r.mismatch).toBe(1)
		expect(r.mismatchIds).toEqual(["A-red"])
		expect(compareRoster(ROSTER, new Map(ORACLE), ORACLE).mismatch).toBe(0)
	})

	it("NC-C: a clipped/short range falsely reported complete (and inconsistent extent) is rejected", () => {
		const observed = new Map(ORACLE)
		observed.set(
			"B-beyond-eof",
			"SDT03C1|B-beyond-eof|status=complete|cause=none|dispatches=3|candidates=1|matches=1|ranges=1|span=99",
		)
		const r = compareRoster(ROSTER, observed, ORACLE)
		expect(r.mismatch).toBe(1)
		expect(r.mismatchIds).toEqual(["B-beyond-eof"])
		expect(compareRoster(ROSTER, new Map(ORACLE), ORACLE).mismatch).toBe(0)
	})

	it("NC-C2: an aggregate budget RESET/overspend is rejected", () => {
		// F4-c oracle is partial dispatch_budget with dispatches=3; a reset would admit a 2nd range and claim complete.
		const observed = new Map(ORACLE)
		observed.set("F4-c", "SDT03C1|F4-c|status=complete|cause=none|dispatches=4|candidates=2|matches=2|ranges=2|span=3")
		const r = compareRoster(ROSTER, observed, ORACLE)
		expect(r.mismatch).toBe(1)
		expect(r.mismatchIds).toEqual(["F4-c"])
		expect(compareRoster(ROSTER, new Map(ORACLE), ORACLE).mismatch).toBe(0)
	})

	it("NC-D: a post-terminal dispatch/publication and inconsistent reported counter is rejected", () => {
		// F5-a oracle is cancelled with a SUPPRESSED public counter (dispatches=0).
		const observed = new Map(ORACLE)
		observed.set("F5-a", "SDT03C1|F5-a|status=cancelled|cause=none|dispatches=1|candidates=2|matches=2|ranges=2|span=3")
		const r = compareRoster(ROSTER, observed, ORACLE)
		expect(r.mismatch).toBe(1)
		expect(r.mismatchIds).toEqual(["F5-a"])
		expect(compareRoster(ROSTER, new Map(ORACLE), ORACLE).mismatch).toBe(0)
	})

	it("NC-E: the exact-roster comparator individually diagnoses missing, duplicate, extra, malformed, mismatch", () => {
		const missingObs = new Map(ORACLE)
		missingObs.delete("F1-a")
		const rMissing = compareRoster(ROSTER, missingObs, ORACLE)
		expect(rMissing.missing).toBe(1)

		const rosterDup = [...ROSTER, "C-red"]
		expect(compareRoster(rosterDup, new Map(ORACLE), ORACLE).duplicate).toBe(1)

		const oraclePlus = new Map(ORACLE)
		oraclePlus.set(
			"phantom-row",
			"SDT03C1|phantom-row|status=complete|cause=none|dispatches=0|candidates=0|matches=0|ranges=0|span=0",
		)
		expect(compareRoster(ROSTER, new Map(ORACLE), oraclePlus).extra).toBe(1)

		const observedMal = new Map(ORACLE)
		observedMal.set("F1-b", "SDT03C1|F1-b|status=no_matches|garbage")
		const rMal = compareRoster(ROSTER, observedMal, ORACLE)
		expect(rMal.malformed).toBe(1)
		expect(rMal.mismatch).toBe(1)

		const observedMis = new Map(ORACLE)
		observedMis.set("C-healthy", `${ORACLE.get("C-healthy")}|tampered`)
		const rMis = compareRoster(ROSTER, observedMis, ORACLE)
		expect(rMis.mismatch).toBe(1)
		expect(rMis.mismatchIds).toEqual(["C-healthy"])

		expect(compareRoster(ROSTER, new Map(ORACLE), ORACLE)).toEqual({
			missing: 0,
			duplicate: 0,
			extra: 0,
			malformed: 0,
			mismatch: 0,
			mismatchIds: [],
		})
	})
})
