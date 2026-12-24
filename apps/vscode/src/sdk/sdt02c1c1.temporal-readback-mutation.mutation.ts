/**
 * ACT-CLINEMM-SDT-02-C1-C1 — ISOLATED NEGATIVE CONTROL 1 (TEMPORAL BOUNDARY).
 *
 * NOT part of the default GREEN suite: named `*.mutation.ts`, so vitest's
 * `src/**\/*.test.ts` include does NOT run it. Executed explicitly to show the
 * correspondence gate DISCRIMINATES against the exact defect this ACT closes —
 * a classifier that substitutes a post-await READBACK observation for the
 * receiving-side guard acknowledgement.
 *
 * EXPECTED TO FAIL (exit non-zero). A zero exit would mean the control did not
 * discriminate. Pure disposable copy only: no production authority weakened.
 */
import {
	classifyRevisionConditionalOutcome,
	type RevisionConditionalEffectObservation,
	type RevisionConditionalOutcome,
} from "./revision-conditional-editor-mutation"

/** Verified-model oracle row for the ordinary accepted commit (lifecycle: commit). */
const ORACLE_OUTCOME: RevisionConditionalOutcome = "committed"

/** The real production classifier on the accepted-effect observation. */
const ACCEPTED_OBSERVATION: RevisionConditionalEffectObservation = {
	admitted: true,
	cancelledBeforeEffect: false,
	dispatched: true,
	acknowledgement: "accepted",
	receivingGuardRejected: false,
	localRefusal: "none",
	planChange: "proven_change",
}

// The ordinary post-await readback: the accepted effect advanced the version
// from 3 to 4. The MUTANT substitutes this readback movement for the guard.
const EXPECTED_VERSION: number = 3
const READBACK_VERSION_AFTER_AWAIT: number = 4

function mutantSubstitutingReadbackForGuard(observation: RevisionConditionalEffectObservation): RevisionConditionalOutcome {
	const readbackMoved = READBACK_VERSION_AFTER_AWAIT !== EXPECTED_VERSION
	// MUTATION: the "guard" is read from acknowledgement-time readback state.
	if (observation.acknowledgement === "accepted") {
		return readbackMoved ? "rejected_stale" : "committed"
	}
	return classifyRevisionConditionalOutcome(observation)
}

const productionOutcome = classifyRevisionConditionalOutcome(ACCEPTED_OBSERVATION)
const mutantOutcome = mutantSubstitutingReadbackForGuard(ACCEPTED_OBSERVATION)

if (mutantOutcome === ORACLE_OUTCOME) {
	process.stdout.write("NEGATIVE_CONTROL_NOT_DISCRIMINATING\n")
	process.exit(0)
}
process.stderr.write(
	`TEMPORAL_BOUNDARY_MISMATCH_DETECTED oracle=${ORACLE_OUTCOME} mutant=${mutantOutcome} production=${productionOutcome}\n`,
)
process.exit(1)
