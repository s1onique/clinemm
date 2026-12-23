/**
 * ACT-CLINEMM-SDT-01-C2 — NEGATIVE CORRESPONDENCE CONTROL (mutation witness).
 *
 * NOT part of the default GREEN suite: this file is named `*.mutation.ts` (not
 * `*.test.ts`), so vitest's `src/**\/*.test.ts` include does NOT run it. It is
 * executed explicitly to demonstrate that the C2 correspondence gate is
 * discriminating: a mutant that treats an UNFINISHED state as a successful
 * `complete` (the exact defect C2 closes — finalizing without an observed
 * exhaustion) does NOT reproduce the verified model's oracle row.
 *
 * Expected to FAIL (exit non-zero). A zero exit means the negative control did
 * not discriminate.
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

// The VERIFIED model oracle row for the "unfinished-after-match" vector: an
// unfinished state (no observed drain) classifies as truncated/incomplete.
const ORACLE =
	"SDT01C2_ROW|unfinished-after-match|status=truncated|truncatedBy=incomplete|emitted=1|considered=1|visited=1|enqueued=0|matched=1|outputBytes=10|exhausted=false"

// The MUTANT: DROPS the observed-exhaustion requirement by always asserting
// `exhausted` before classification — exactly the "finalizer manufactures
// exhaustion" bug (C2-F3 negative). It must diverge from the model oracle.
const MUTANT_EVENTS: GlobDiscoveryEvent[] = [
	{ kind: "directory_attempted" },
	{ kind: "entry_attempted" },
	{ kind: "match_found", cost: 10 },
]

function mutantRow(): string {
	let state = INITIAL_GLOB_DECISION_STATE
	for (const event of MUTANT_EVENTS) state = stepGlobDiscovery(state, event, C0).state
	// MUTATION: unconditionally assert exhaustion even when not observed.
	if (!isGlobTerminal(state)) state = stepGlobDiscovery(state, { kind: "exhausted" }, C0).state
	const cls = classifyGlobDiscovery(state)
	return [
		"SDT01C2_ROW",
		"unfinished-after-match",
		`status=${cls.status}`,
		`truncatedBy=${cls.truncatedBy ?? "none"}`,
		`emitted=${state.emittedEntries}`,
		`considered=${state.consideredEntries}`,
		`visited=${state.visitedDirectories}`,
		`enqueued=${state.enqueuedDirectories}`,
		`matched=${state.matchedCount}`,
		`outputBytes=${state.outputBytes}`,
		`exhausted=${state.exhausted}`,
	].join("|")
}

const row = mutantRow()
if (row === ORACLE) {
	process.stdout.write("NEGATIVE_CONTROL_NOT_DISCRIMINATING\n")
	process.exit(0)
}
process.stderr.write(`CORRESPONDENCE_MISMATCH_DETECTED oracle=${ORACLE} mutant=${row}\n`)
process.exit(1)
