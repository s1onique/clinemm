/**
 * ACT-CLINEMM-SDT-01-C2-FINAL-ENVELOPE-AND-TERMINAL-CORRESPONDENCE-CLOSURE-01
 *
 * W3 — PRODUCTION CORRESPONDENCE GATE (successor of the C1 gate).
 *
 * Runs finite event vectors through the REAL production decision relation
 * (`stepGlobDiscovery` / `classifyGlobDiscovery` / `isGlobTerminal` in
 * `glob-discovery-decision.ts`) and asserts each vector's outcome equals the
 * model-derived oracle row emitted by the verified Dafny model
 * (`tools/formal-verification/verification/sdt01c2.final-envelope-and-terminal.dfy`,
 * `Main`, SHA-256 bound in the C2 evidence root). The expected rows below were
 * produced by executing that verified model with `dafny run` — they are the
 * MODEL contract, never copied from a production observation.
 *
 * C2 extends the C1 relation in exactly three places, each covered here:
 *   - exhaustion is an OBSERVED fact (`drained`) and successful exhaustion is a
 *     TERMINAL state (valid exhaustion, unfinished finalize, late events);
 *   - the classification needs the explicit exhaustion (unfinished → incomplete);
 *   - post-await stop observation (deadline/cancel before a returned value).
 */
import { describe, expect, it } from "vitest"
import {
	classifyGlobDiscovery,
	type GlobDecisionCeilings,
	type GlobDiscoveryEvent,
	INITIAL_GLOB_DECISION_STATE,
	isGlobTerminal,
	stepGlobDiscovery,
} from "./glob-discovery-decision"

// Mirror of the Dafny `C0()` and `CSmall()` ceilings (incl. the 10-byte floor).
const C0: GlobDecisionCeilings = {
	entryLimit: 3,
	maxVisitedDirectories: 4,
	maxConsideredEntries: 10,
	maxPendingDirectories: 4,
	maxOutputChars: 100,
	envelopeReserve: 20,
}
const CSMALL: GlobDecisionCeilings = {
	entryLimit: 1,
	maxVisitedDirectories: 2,
	maxConsideredEntries: 2,
	maxPendingDirectories: 1,
	maxOutputChars: 60,
	envelopeReserve: 20,
}

// Abstract event constructors (same vocabulary as the production relation).
const D: GlobDiscoveryEvent = { kind: "directory_attempted" }
const E: GlobDiscoveryEvent = { kind: "entry_attempted" }
const Q: GlobDiscoveryEvent = { kind: "queue_attempted" }
const X: GlobDiscoveryEvent = { kind: "excluded" }
const ERR: GlobDiscoveryEvent = { kind: "enumeration_error" }
const AUTH: GlobDiscoveryEvent = { kind: "authority_loss" }
const CANCEL: GlobDiscoveryEvent = { kind: "cancelled" }
const TIME: GlobDiscoveryEvent = { kind: "time_budget_cut" }
const EXH: GlobDiscoveryEvent = { kind: "exhausted" }
const M = (cost: number): GlobDiscoveryEvent => ({ kind: "match_found", cost })

/**
 * Reproduce production's C2 composition: run the observed events, then apply the
 * OBSERVED exhaustion (`drained`) only when the state is not already terminal.
 * This mirrors the model's `FinalizeObserved(s, drained, c)`.
 */
function productionRow(name: string, events: readonly GlobDiscoveryEvent[], drained: boolean, c: GlobDecisionCeilings): string {
	let state = INITIAL_GLOB_DECISION_STATE
	for (const event of events) {
		state = stepGlobDiscovery(state, event, c).state
	}
	if (drained && !isGlobTerminal(state)) {
		state = stepGlobDiscovery(state, { kind: "exhausted" }, c).state
	}
	const cls = classifyGlobDiscovery(state)
	const truncatedBy = cls.truncatedBy ?? "none"
	return [
		"SDT01C2_ROW",
		name,
		`status=${cls.status}`,
		`truncatedBy=${truncatedBy}`,
		`emitted=${state.emittedEntries}`,
		`considered=${state.consideredEntries}`,
		`visited=${state.visitedDirectories}`,
		`enqueued=${state.enqueuedDirectories}`,
		`matched=${state.matchedCount}`,
		`outputBytes=${state.outputBytes}`,
		`exhausted=${state.exhausted}`,
	].join("|")
}

// [name, events, drained, ceilings, model-derived oracle row]
const VECTORS: Array<[string, GlobDiscoveryEvent[], boolean, GlobDecisionCeilings, string]> = [
	[
		"complete",
		[D, E, M(10)],
		true,
		C0,
		"SDT01C2_ROW|complete|status=complete|truncatedBy=none|emitted=1|considered=1|visited=1|enqueued=0|matched=1|outputBytes=10|exhausted=true",
	],
	[
		"no-matches",
		[D, E, X],
		true,
		C0,
		"SDT01C2_ROW|no-matches|status=no_matches|truncatedBy=none|emitted=0|considered=1|visited=1|enqueued=0|matched=0|outputBytes=0|exhausted=true",
	],
	[
		"excluded-complete",
		[D, E, M(5), X],
		true,
		C0,
		"SDT01C2_ROW|excluded-complete|status=complete|truncatedBy=none|emitted=1|considered=1|visited=1|enqueued=0|matched=1|outputBytes=5|exhausted=true",
	],
	[
		"unfinished-initial",
		[],
		false,
		C0,
		"SDT01C2_ROW|unfinished-initial|status=truncated|truncatedBy=incomplete|emitted=0|considered=0|visited=0|enqueued=0|matched=0|outputBytes=0|exhausted=false",
	],
	[
		"unfinished-after-match",
		[D, E, M(10)],
		false,
		C0,
		"SDT01C2_ROW|unfinished-after-match|status=truncated|truncatedBy=incomplete|emitted=1|considered=1|visited=1|enqueued=0|matched=1|outputBytes=10|exhausted=false",
	],
	[
		"enum-error-before",
		[D, E, ERR],
		true,
		C0,
		"SDT01C2_ROW|enum-error-before|status=truncated|truncatedBy=enumeration_error|emitted=0|considered=1|visited=1|enqueued=0|matched=0|outputBytes=0|exhausted=false",
	],
	[
		"enum-error-after",
		[D, E, M(5), ERR],
		true,
		C0,
		"SDT01C2_ROW|enum-error-after|status=truncated|truncatedBy=enumeration_error|emitted=1|considered=1|visited=1|enqueued=0|matched=1|outputBytes=5|exhausted=false",
	],
	[
		"entry-budget",
		[E, E, E],
		true,
		CSMALL,
		"SDT01C2_ROW|entry-budget|status=truncated|truncatedBy=entry_budget|emitted=0|considered=2|visited=0|enqueued=0|matched=0|outputBytes=0|exhausted=false",
	],
	[
		"queue-budget",
		[Q, Q],
		true,
		CSMALL,
		"SDT01C2_ROW|queue-budget|status=truncated|truncatedBy=queue_budget|emitted=0|considered=0|visited=0|enqueued=1|matched=0|outputBytes=0|exhausted=false",
	],
	[
		"scan-budget",
		[D, D, D],
		true,
		CSMALL,
		"SDT01C2_ROW|scan-budget|status=truncated|truncatedBy=scan_budget|emitted=0|considered=0|visited=2|enqueued=0|matched=0|outputBytes=0|exhausted=false",
	],
	[
		"limit-cut",
		[M(5), M(5)],
		true,
		CSMALL,
		"SDT01C2_ROW|limit-cut|status=truncated|truncatedBy=limit|emitted=1|considered=0|visited=0|enqueued=0|matched=2|outputBytes=5|exhausted=false",
	],
	[
		"output-budget-unfit-envelope",
		[M(45)],
		true,
		CSMALL,
		"SDT01C2_ROW|output-budget-unfit-envelope|status=truncated|truncatedBy=output_budget|emitted=0|considered=0|visited=0|enqueued=0|matched=1|outputBytes=0|exhausted=false",
	],
	[
		"feasible-exact-envelope",
		[M(40)],
		true,
		CSMALL,
		"SDT01C2_ROW|feasible-exact-envelope|status=complete|truncatedBy=none|emitted=1|considered=0|visited=0|enqueued=0|matched=1|outputBytes=40|exhausted=true",
	],
	[
		"time-budget",
		[D, TIME, M(5)],
		true,
		CSMALL,
		"SDT01C2_ROW|time-budget|status=truncated|truncatedBy=time_budget|emitted=0|considered=0|visited=1|enqueued=0|matched=0|outputBytes=0|exhausted=false",
	],
	[
		"time-budget-before-eof",
		[D, TIME, EXH],
		true,
		CSMALL,
		"SDT01C2_ROW|time-budget-before-eof|status=truncated|truncatedBy=time_budget|emitted=0|considered=0|visited=1|enqueued=0|matched=0|outputBytes=0|exhausted=false",
	],
	[
		"cancelled",
		[D, CANCEL, M(5)],
		true,
		CSMALL,
		"SDT01C2_ROW|cancelled|status=cancelled|truncatedBy=none|emitted=0|considered=0|visited=1|enqueued=0|matched=0|outputBytes=0|exhausted=false",
	],
	[
		"authority-loss",
		[D, AUTH, M(5)],
		true,
		CSMALL,
		"SDT01C2_ROW|authority-loss|status=refused|truncatedBy=none|emitted=0|considered=0|visited=1|enqueued=0|matched=0|outputBytes=0|exhausted=false",
	],
	[
		"late-event-after-success",
		[D, E, M(10), EXH, ERR],
		true,
		CSMALL,
		"SDT01C2_ROW|late-event-after-success|status=complete|truncatedBy=none|emitted=1|considered=1|visited=1|enqueued=0|matched=1|outputBytes=10|exhausted=true",
	],
	[
		"late-event-after-failure",
		[AUTH, M(5), M(5)],
		true,
		CSMALL,
		"SDT01C2_ROW|late-event-after-failure|status=refused|truncatedBy=none|emitted=0|considered=0|visited=0|enqueued=0|matched=0|outputBytes=0|exhausted=false",
	],
	[
		"multi-match-complete",
		[D, E, M(10), E, M(10)],
		true,
		C0,
		"SDT01C2_ROW|multi-match-complete|status=complete|truncatedBy=none|emitted=2|considered=2|visited=1|enqueued=0|matched=2|outputBytes=20|exhausted=true",
	],
]

describe("SDT-01-C2 W3 production ↔ Dafny-model correspondence", () => {
	for (const [name, events, drained, ceilings, oracleRow] of VECTORS) {
		it(`production relation matches the verified model row: ${name}`, () => {
			expect(productionRow(name, events, drained, ceilings)).toBe(oracleRow)
		})
	}

	it("covers every frozen terminal status and every truncation cause incl. incomplete", () => {
		const rows = VECTORS.map(([name, events, drained, ceilings]) => productionRow(name, events, drained, ceilings))
		const statuses = new Set(rows.map((r) => /status=([a-z_]+)/.exec(r)?.[1]))
		expect(statuses).toEqual(new Set(["complete", "no_matches", "truncated", "refused", "cancelled"]))
		const causes = new Set(rows.map((r) => /truncatedBy=([a-z_]+)/.exec(r)?.[1]).filter((c) => c !== "none"))
		expect(causes).toEqual(
			new Set([
				"enumeration_error",
				"entry_budget",
				"queue_budget",
				"scan_budget",
				"limit",
				"output_budget",
				"time_budget",
				"incomplete",
			]),
		)
	})

	it("an unfinished state is never classified as success in production", () => {
		const row = productionRow("unfinished-initial", [], false, C0)
		expect(row).toContain("status=truncated")
		expect(row).toContain("truncatedBy=incomplete")
		expect(row).not.toContain("status=complete")
		expect(row).not.toContain("status=no_matches")
	})

	it("successful exhaustion is terminal and absorbs late events (production)", () => {
		const committed = productionRow("late-event-after-success", [D, E, M(10), EXH], true, CSMALL)
		const withLate = productionRow("late-event-after-success", [D, E, M(10), EXH, ERR], true, CSMALL)
		expect(withLate).toBe(committed)
	})
})
