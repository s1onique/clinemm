/**
 * ACT-CLINEMM-SDT-02-C1 — ISOLATED NEGATIVE MUTATION CONTROL.
 *
 * NOT part of the default GREEN suite: named `*.mutation.ts` (not `*.test.ts`),
 * so vitest's `src/**\/*.test.ts` include does NOT run it. Executed explicitly
 * to demonstrate the correspondence gate is DISCRIMINATING against the exact
 * defect this ACT exists to prevent — a decision that IGNORES the expected
 * revision.
 *
 * It is EXPECTED TO FAIL (exit non-zero). A zero exit would mean the negative
 * control did not discriminate.
 */
import {
	decideRevisionConditionalAdmission,
	type RevisionConditionalAdmission,
	type RevisionConditionalAdmissionObservation,
} from "./revision-conditional-editor-mutation"

/** Verified-model oracle row for the stale admission case (adm:31). */
const ORACLE = "admitted=false|refusal=stale_revision"

/** The real production admission, on the stale observation. */
const STALE_OBSERVATION: RevisionConditionalAdmissionObservation = {
	subjectAvailable: true,
	subjectMatches: true,
	authorityAdmitted: true,
	proposalValid: true,
	versionAtEffect: 4, // expectedVersion is 3 → stale
}

function row(decision: RevisionConditionalAdmission): string {
	if (decision.admitted) return "admitted=true|refusal=none"
	return `admitted=false|refusal=${decision.refusal}`
}

// A DISPOSABLE mutant copy of the pure decision that IGNORES the expected
// revision (drops the versionAtEffect !== expectedVersion refusal).
function mutantDecideIgnoringRevision(
	_expectedVersion: number,
	observation: RevisionConditionalAdmissionObservation,
): RevisionConditionalAdmission {
	if (!observation.subjectAvailable) return { admitted: false, refusal: "subject_unavailable" }
	if (!observation.subjectMatches) return { admitted: false, refusal: "subject_mismatch" }
	if (!observation.authorityAdmitted) return { admitted: false, refusal: "authority_refused" }
	if (!observation.proposalValid) return { admitted: false, refusal: "proposal_invalid" }
	// MUTATION: the stale-revision refusal is omitted here.
	return { admitted: true }
}

const productionRow = row(decideRevisionConditionalAdmission(3, STALE_OBSERVATION))
const mutantRow = row(mutantDecideIgnoringRevision(3, STALE_OBSERVATION))

if (mutantRow === ORACLE) {
	process.stdout.write("NEGATIVE_CONTROL_NOT_DISCRIMINATING\n")
	process.exit(0)
}
process.stderr.write(`CORRESPONDENCE_MISMATCH_DETECTED oracle=${ORACLE} mutant=${mutantRow} production=${productionRow}\n`)
process.exit(1)
