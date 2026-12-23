/**
 * ACT-CLINEMM-SDT-01-C1 — NEGATIVE CORRESPONDENCE CONTROL (mutation witness).
 *
 * NOT part of the default GREEN suite: this file is named `*.mutation.ts` (not
 * `*.test.ts`), so vitest's `src/**\/*.test.ts` include does NOT run it. It is
 * executed explicitly to demonstrate that a deliberately mutated discovery
 * scenario (an enumeration error silently treated as an intentional exclusion)
 * does NOT reproduce the model-derived oracle row — i.e. the correspondence
 * gate is discriminating and would catch a "swallow enumeration error" mutant.
 *
 * It is EXPECTED TO FAIL (exit non-zero). A zero exit would mean the negative
 * control did not discriminate.
 */
import {
	classifyGlobDiscovery,
	type GlobDecisionCeilings,
	type GlobDiscoveryEvent,
	INITIAL_GLOB_DECISION_STATE,
	isGlobTerminal,
	stepGlobDiscovery,
} from "./glob-discovery-decision"

const C0: GlobDecisionCeilings = {
	entryLimit: 3,
	maxVisitedDirectories: 4,
	maxConsideredEntries: 10,
	maxPendingDirectories: 4,
	maxOutputChars: 100,
	envelopeReserve: 20,
}

function productionRow(events: readonly GlobDiscoveryEvent[]): string {
	let state = INITIAL_GLOB_DECISION_STATE
	for (const event of events) state = stepGlobDiscovery(state, event, C0).state
	if (!isGlobTerminal(state)) state = stepGlobDiscovery(state, { kind: "exhausted" }, C0).state
	const cls = classifyGlobDiscovery(state)
	return `status=${cls.status}|truncatedBy=${cls.truncatedBy ?? "none"}|emitted=${state.emittedEntries}`
}

// The VERIFIED oracle row for the enumeration-error-before vector.
const ORACLE = "status=truncated|truncatedBy=enumeration_error|emitted=0"

// The MUTANT scenario: the same failure is silently swallowed as an exclusion.
const MUTANT: GlobDiscoveryEvent[] = [
	{ kind: "directory_attempted" },
	{ kind: "entry_attempted" },
	{ kind: "excluded" },
	{ kind: "exhausted" },
]

const mutantRow = productionRow(MUTANT)
if (mutantRow === ORACLE) {
	process.stdout.write("NEGATIVE_CONTROL_NOT_DISCRIMINATING\n")
	process.exit(0)
}
process.stderr.write(`CORRESPONDENCE_MISMATCH_DETECTED oracle=${ORACLE} mutant=${mutantRow}\n`)
process.exit(1)
