/**
 * ACT-CLINEMM-STQ-01-C3 — COMPLETION-COMMIT ELIGIBILITY (the bounded
 * receiving-seam decision).
 *
 * The SMALLEST pure decision the repaired completion-commit seam makes: an
 * ACCEPTED CONTROLLED NON-SUCCESS terminal outcome withholds the successful
 * completion commit for THIS occurrence; in every other case the incumbent
 * completion predicates keep deciding, untouched.
 *
 * It can only WITHHOLD. It never authorizes a commit, never bypasses an
 * incumbent hold or denial, and never touches the retained report, the
 * terminal ledger or an independent owned-result obligation.
 *
 * The decision is extracted as a pure function ONLY so that the verified
 * bounded model
 * (`tools/formal-verification/verification/stq01c3.completion-commit-eligibility.dfy`)
 * and the production decision can be compared by an EXECUTED correspondence
 * check (`stq01c3.correspondence-check.ts`). Both completion-commit seams —
 * the direct commit and the deferred re-evaluation — reach it through
 * `SdkSessionEventCoordinator.acceptedControlledNonSuccessTerminalOutcome()`.
 */
export type CompletionCommitEligibilityDecision = "withhold_accepted_non_success" | "incumbent"

export interface CompletionCommitEligibilityFacts {
	/**
	 * Whether the ACCEPTED terminal outcome of THIS turn is a controlled
	 * non-success — i.e. the runtime abandoned the run. The fact is the message
	 * translator's `wasTurnInterrupted()`, assigned per accepted aborted `done`
	 * event (never a provider finish reason, never report content, never a UI
	 * label).
	 */
	readonly acceptedControlledNonSuccessTerminalOutcome: boolean
}

/**
 * PURITY: no host state, no mutation, no retry counter — ONE decision from ONE
 * accepted occurrence fact.
 */
export function decideCompletionCommitEligibility(facts: CompletionCommitEligibilityFacts): CompletionCommitEligibilityDecision {
	return facts.acceptedControlledNonSuccessTerminalOutcome ? "withhold_accepted_non_success" : "incumbent"
}
