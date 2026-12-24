/**
 * ACT-CLINEMM-SDT-05 — ISOLATED NEGATIVE CONTROL 1 (resource/exhaustion).
 *
 * NOT part of the default GREEN suite: named `*.mutation.ts` (not `*.test.ts`),
 * so vitest's `src/**\/*.test.ts` include does NOT run it. Executed explicitly to
 * demonstrate the correspondence gate DISCRIMINATES against the exact defect:
 * MANUFACTURING `complete`/`no_matches` despite an incomplete (read/enumeration/
 * budget-cut) scan.
 *
 * EXPECTED TO FAIL (exit non-zero). A zero exit means the control did not
 * discriminate.
 */
import {
	classifySearchDiscovery,
	INITIAL_SEARCH_DECISION_STATE,
	type SearchDecisionState,
	stepSearchDiscovery,
} from "./exact-content-search-decision"

/** Oracle row for the `read-error` vector (incomplete, must be truncated). */
const ORACLE = "status=truncated|truncatedBy=read_error|emittedRows=0|exhausted=false"

// The real production state after the read-error vector.
let real: SearchDecisionState = INITIAL_SEARCH_DECISION_STATE
real = stepSearchDiscovery(
	real,
	{ kind: "file_opened" },
	{
		matchLimit: 1,
		maxVisitedDirectories: 2,
		maxConsideredEntries: 2,
		maxPendingDirectories: 1,
		maxOpenedFiles: 1,
		maxTotalReadBytes: 100,
		maxOutputChars: 60,
		envelopeReserve: 20,
	},
).state
real = stepSearchDiscovery(
	real,
	{ kind: "read_error" },
	{
		matchLimit: 1,
		maxVisitedDirectories: 2,
		maxConsideredEntries: 2,
		maxPendingDirectories: 1,
		maxOpenedFiles: 1,
		maxTotalReadBytes: 100,
		maxOutputChars: 60,
		envelopeReserve: 20,
	},
).state

function rowOf(s: SearchDecisionState): string {
	const c = classifySearchDiscovery(s)
	return `status=${c.status}|truncatedBy=${c.truncatedBy ?? "none"}|emittedRows=${s.emittedRows}|exhausted=${s.exhausted}`
}

// DISPOSABLE MUTANT: ignores the truncatedBy cut and declares the incomplete
// scan a manufactured `no_matches` with `truncatedBy=none`.
function mutantManufactureSuccess(s: SearchDecisionState): string {
	return `status=no_matches|truncatedBy=none|emittedRows=${s.emittedRows}|exhausted=false`
}

const productionRow = rowOf(real)
const mutantRow = mutantManufactureSuccess(real)

if (mutantRow === ORACLE) {
	process.stdout.write("NEGATIVE_CONTROL_NOT_DISCRIMINATING\n")
	process.exit(0)
}
process.stderr.write(`CORRESPONDENCE_MISMATCH_DETECTED NC1 oracle=${ORACLE} mutant=${mutantRow} production=${productionRow}\n`)
process.exit(1)
