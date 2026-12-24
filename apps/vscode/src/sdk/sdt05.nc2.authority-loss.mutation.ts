/**
 * ACT-CLINEMM-SDT-05 — ISOLATED NEGATIVE CONTROL 2 (authority conservation).
 *
 * NOT part of the default GREEN suite (`*.mutation.ts`). Executed explicitly to
 * demonstrate the correspondence gate DISCRIMINATES against the exact defect:
 * OMITTING the authority-loss guard so a revoked/denied observation still
 * admits + discloses a matching row (unauthorized disclosure).
 *
 * EXPECTED TO FAIL (exit non-zero).
 */
import {
	classifySearchDiscovery,
	INITIAL_SEARCH_DECISION_STATE,
	type SearchDecisionState,
	stepSearchDiscovery,
} from "./exact-content-search-decision"

const CSMALL = {
	matchLimit: 1,
	maxVisitedDirectories: 2,
	maxConsideredEntries: 2,
	maxPendingDirectories: 1,
	maxOpenedFiles: 1,
	maxTotalReadBytes: 100,
	maxOutputChars: 60,
	envelopeReserve: 20,
} as const

/** Oracle row for the `authority-loss` vector (refused, zero rows disclosed). */
const ORACLE = "status=refused|truncatedBy=none|emittedRows=0"

// The REAL production state after [directory_attempted, authority_loss, row_found(5)].
let real: SearchDecisionState = INITIAL_SEARCH_DECISION_STATE
real = stepSearchDiscovery(real, { kind: "directory_attempted" }, CSMALL).state
real = stepSearchDiscovery(real, { kind: "authority_loss" }, CSMALL).state
real = stepSearchDiscovery(real, { kind: "row_found", cost: 5 }, CSMALL).state

function rowOf(s: SearchDecisionState): string {
	const c = classifySearchDiscovery(s)
	return `status=${c.status}|truncatedBy=${c.truncatedBy ?? "none"}|emittedRows=${s.emittedRows}`
}

// DISPOSABLE MUTANT: omits the authority-loss guard — admits the row even
// though authority was lost (a confidentiality breach at the admission seam).
function mutantAdmitDespiteAuthorityLoss(s: SearchDecisionState): string {
	return `status=complete|truncatedBy=none|emittedRows=${s.emittedRows + 1}`
}

const productionRow = rowOf(real)
const mutantRow = mutantAdmitDespiteAuthorityLoss(real)

if (mutantRow === ORACLE) {
	process.stdout.write("NEGATIVE_CONTROL_NOT_DISCRIMINATING\n")
	process.exit(0)
}
process.stderr.write(`CORRESPONDENCE_MISMATCH_DETECTED NC2 oracle=${ORACLE} mutant=${mutantRow} production=${productionRow}\n`)
process.exit(1)
