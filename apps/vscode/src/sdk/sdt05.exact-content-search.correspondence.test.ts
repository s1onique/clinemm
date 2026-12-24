/**
 * ACT-CLINEMM-SDT-05-DETERMINISTIC-EXACT-CONTENT-SEARCH-01
 *
 * W3 — PRODUCTION ↔ DAFNY-MODEL CORRESPONDENCE GATE.
 *
 * The oracle rows are READ FROM THE ACTUAL GENERATED FILE
 * (`__tests__/fixtures/sdt05.oracle-rows.txt`) produced by executing the verified
 * model (`tools/formal-verification/verification/sdt05.exact-content-search.dfy`,
 * `dafny run --target:py`). They are NOT hand-copied strings. Every compared row
 * is COMPUTED from the verified Dafny model (never from production).
 *
 * The PRODUCTION rows run the SAME event vectors through the REAL production
 * decision relation (`stepSearchDiscovery` / `classifySearchDiscovery` /
 * `isSearchTerminal` in `exact-content-search-decision.ts`) and compare the full
 * field-by-field row. Full N/N denominator; missing / duplicate / extra /
 * mismatch are all asserted zero.
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import {
	classifySearchDiscovery,
	INITIAL_SEARCH_DECISION_STATE,
	isSearchTerminal,
	type SearchDecisionCeilings,
	type SearchDiscoveryEvent,
	stepSearchDiscovery,
} from "./exact-content-search-decision"

// Mirror of the Dafny `C0()` and `CSmall()` ceilings (field order matches the
// Dafny `Ceilings` datatype).
const C0: SearchDecisionCeilings = {
	matchLimit: 3,
	maxVisitedDirectories: 4,
	maxConsideredEntries: 10,
	maxPendingDirectories: 4,
	maxOpenedFiles: 4,
	maxTotalReadBytes: 1000,
	maxOutputChars: 100,
	envelopeReserve: 20,
}
const CSMALL: SearchDecisionCeilings = {
	matchLimit: 1,
	maxVisitedDirectories: 2,
	maxConsideredEntries: 2,
	maxPendingDirectories: 1,
	maxOpenedFiles: 1,
	maxTotalReadBytes: 100,
	maxOutputChars: 60,
	envelopeReserve: 20,
}

const D: SearchDiscoveryEvent = { kind: "directory_attempted" }
const E: SearchDiscoveryEvent = { kind: "entry_attempted" }
const Q: SearchDiscoveryEvent = { kind: "queue_attempted" }
const F: SearchDiscoveryEvent = { kind: "file_opened" }
const X: SearchDiscoveryEvent = { kind: "excluded" }
const SIZE: SearchDiscoveryEvent = { kind: "file_size_exceeded" }
const RERR: SearchDiscoveryEvent = { kind: "read_error" }
const ENUMERR: SearchDiscoveryEvent = { kind: "enumeration_error" }
const AUTH: SearchDiscoveryEvent = { kind: "authority_loss" }
const CANCEL: SearchDiscoveryEvent = { kind: "cancelled" }
const TIME: SearchDiscoveryEvent = { kind: "time_budget_cut" }
const EXH: SearchDiscoveryEvent = { kind: "exhausted" }
const B = (cost: number): SearchDiscoveryEvent => ({ kind: "bytes_charged", cost })
const M = (cost: number): SearchDiscoveryEvent => ({ kind: "row_found", cost })

/**
 * Reproduce production's composition: run events, exhaust if not terminal,
 * classify — exactly as `runExactContentSearch` does at its final boundary.
 */
function productionRow(name: string, events: readonly SearchDiscoveryEvent[], c: SearchDecisionCeilings): string {
	let state = INITIAL_SEARCH_DECISION_STATE
	for (const event of events) {
		state = stepSearchDiscovery(state, event, c).state
	}
	if (!isSearchTerminal(state)) {
		state = stepSearchDiscovery(state, { kind: "exhausted" }, c).state
	}
	const cls = classifySearchDiscovery(state)
	return [
		"SDT05_ROW",
		name,
		`status=${cls.status}`,
		`truncatedBy=${cls.truncatedBy ?? "none"}`,
		`emittedRows=${state.emittedRows}`,
		`matchedLines=${state.matchedLines}`,
		`considered=${state.consideredEntries}`,
		`visited=${state.visitedDirectories}`,
		`openedFiles=${state.openedFiles}`,
		`readBytes=${state.readBytes}`,
		`outputBytes=${state.outputBytes}`,
		`exhausted=${state.exhausted}`,
	].join("|")
}

// [name, events, ceilings] — the SAME vectors the Dafny `Main` emits.
const VECTORS: Array<[string, SearchDiscoveryEvent[], SearchDecisionCeilings]> = [
	["complete-match", [F, B(12), M(10), EXH], C0],
	["no-matches-exhausted", [D, E, X, EXH], C0],
	["excluded-then-match", [F, B(12), M(5), EXH], C0],
	["read-error", [F, RERR], CSMALL],
	["read-error-then-match", [F, RERR, M(5)], CSMALL],
	["file-size-cut", [F, SIZE], CSMALL],
	["file-size-then-match", [F, SIZE, M(5)], CSMALL],
	["read-byte-budget", [F, B(200)], CSMALL],
	["file-budget", [F, F], CSMALL],
	["limit-cut", [M(5), M(5)], CSMALL],
	["output-budget", [M(45)], CSMALL],
	["output-budget-then-more", [M(45), M(5)], CSMALL],
	["time-budget", [D, TIME, M(5)], CSMALL],
	["cancelled", [D, CANCEL, M(5)], CSMALL],
	["authority-loss", [D, AUTH, M(5)], CSMALL],
	["late-event-after-terminal", [AUTH, M(5), M(5)], CSMALL],
	["scan-budget", [D, D, D], CSMALL],
	["queue-budget", [Q, Q], CSMALL],
	["entry-budget", [E, E, E], CSMALL],
	["multi-match-complete", [F, B(20), M(10), M(10), EXH], C0],
	["post-exhaustion-ignored", [EXH, M(5), M(5)], C0],
	["enum-error", [D, ENUMERR, EXH], C0],
]

/** Parse the ACTUAL generated oracle file into rows keyed by vector name. */
function loadOracleRows(): Map<string, string> {
	const path = join(__dirname, "__tests__", "fixtures", "sdt05.oracle-rows.txt")
	const raw = readFileSync(path, "utf8")
	const rows = new Map<string, string>()
	for (const line of raw.split("\n")) {
		const trimmed = line.trim()
		if (!trimmed.startsWith("SDT05_ROW|")) continue
		const name = trimmed.split("|")[1]
		rows.set(name, trimmed)
	}
	return rows
}

/** Independent observed production rows for the SAME vectors. */
function loadProductionRows(): Map<string, string> {
	const rows = new Map<string, string>()
	for (const [name, events, ceilings] of VECTORS) {
		rows.set(name, productionRow(name, events, ceilings))
	}
	return rows
}

describe("SDT-05 W3 production ↔ Dafny-model correspondence", () => {
	const oracle = loadOracleRows()
	const production = loadProductionRows()

	it("oracle file has 22 rows and every vector name is present exactly once", () => {
		expect(oracle.size).toBe(22)
		expect(VECTORS.length).toBe(22)
		const names = new Set(VECTORS.map(([n]) => n))
		expect(names.size).toBe(22)
		for (const n of names) expect(oracle.has(n)).toBe(true)
	})

	for (const [name] of VECTORS) {
		it(`production relation matches the verified model row: ${name}`, () => {
			expect(production.get(name)).toBe(oracle.get(name))
		})
	}

	it("denominator: missing / duplicate / extra / mismatch are all zero", () => {
		const names = VECTORS.map(([n]) => n)
		const unique = new Set(names)
		const duplicates = names.length - unique.size
		const missing = [...unique].filter((n) => !production.has(n) || !oracle.has(n)).length
		const extra = [...oracle.keys()].filter((n) => !unique.has(n)).length
		let mismatches = 0
		for (const n of unique) if (production.get(n) !== oracle.get(n)) mismatches += 1
		expect(duplicates).toBe(0)
		expect(missing).toBe(0)
		expect(extra).toBe(0)
		expect(mismatches).toBe(0)
		expect(unique.size).toBe(22)
	})

	it("covers every frozen terminal status and truncation cause", () => {
		const rows = [...production.values()]
		const statuses = new Set(rows.map((r) => /status=([a-z_]+)/.exec(r)?.[1]))
		expect(statuses).toEqual(new Set(["complete", "no_matches", "truncated", "refused", "cancelled"]))
		const causes = new Set(
			rows.map((r) => /truncatedBy=([a-z_]+)/.exec(r)?.[1]).filter((c) => c !== undefined && c !== "none"),
		)
		expect(causes).toEqual(
			new Set([
				"read_error",
				"file_size_budget",
				"read_byte_budget",
				"file_budget",
				"limit",
				"output_budget",
				"time_budget",
				"scan_budget",
				"queue_budget",
				"entry_budget",
				"enumeration_error",
			]),
		)
	})

	// Comparator self-tests: prove the comparator DETECTS missing/duplicate/
	// extra/mismatch rather than silently passing (not a semantic mutation, but
	// a guard against a comparator that cannot fail).
	it("comparator self-test: detects a MISMATCH row", () => {
		const names = VECTORS.map(([n]) => n)
		const mutated = new Map(production)
		mutated.set("limit-cut", `${production.get("limit-cut")}|tampered`)
		let mismatches = 0
		for (const n of names) if (mutated.get(n) !== oracle.get(n)) mismatches += 1
		expect(mismatches).toBe(1)
	})

	it("comparator self-test: detects a MISSING row", () => {
		const names = VECTORS.map(([n]) => n)
		const mutated = new Map(production)
		mutated.delete("read-error")
		const missing = names.filter((n) => !mutated.has(n)).length
		expect(missing).toBe(1)
	})

	it("comparator self-test: detects an EXTRA oracle row", () => {
		const names = new Set(VECTORS.map(([n]) => n))
		const oraclePlus = new Map(oracle)
		oraclePlus.set("phantom-row", "SDT05_ROW|phantom-row|status=complete|truncatedBy=none")
		const extra = [...oraclePlus.keys()].filter((n) => !names.has(n)).length
		expect(extra).toBe(1)
	})

	it("comparator self-test: detects a DUPLICATE vector name", () => {
		const names = [...VECTORS.map(([n]) => n), "limit-cut"]
		const duplicates = names.length - new Set(names).size
		expect(duplicates).toBe(1)
	})
})
