# ACT-CLINEMM-VTK-03-VERIFIED-RENEWAL-DECISION-CORE - terminal report

## A. Identity

ACT_ID=ACT-CLINEMM-VTK-03-VERIFIED-RENEWAL-DECISION-CORE
TERMINAL_DISPOSITION=D1_VTK_RENEWAL_DECISION_CORE_V3_SOURCE_QUALIFIED
ENTRY_HEAD=ee0e97d2a961d7ac7e6d5bb0428ca35026994a3c
ENTRY_TREE=dcfbe26b98b8b552fa5b7184cd486c217316c0ec
FINAL_HEAD=see identity.json / git log after closure commit
PROTECTED_STATE_CONSERVED=yes (stash@{0} and stash@{1} untouched)

## B. Gate correction

GATE_RED_COUNTEREXAMPLES_REPRODUCED=3/3 (GRED-01, GRED-02, GRED-03 against the unmodified incumbent gate)
ZERO_VERIFICATION_REJECTED=yes (exit 1, VERIFICATION_COVERAGE)
MISSING_MUTATION_REJECTED=yes (exit 1, CAMPAIGN_COMPLETENESS)
FROZEN_CONTRACT_WEAKENING_REJECTED=yes (exit 1, CONTRACT_INTEGRITY)
ACTUAL_INTEGRITY_GATE_CHALLENGES=7 exercised, 7 rejected at the named boundary
FINAL_RECEIPT_AUTHORIZATION=composed PASS only after the adversarial campaign settles
QUALIFICATION_GATE_DISPOSITION=QUALIFICATION_GATE_FAIL_CLOSED_WITHIN_TESTED_SCOPE

## C. Production extraction

PRODUCTION_CORE_SOURCE_PATH=apps/vscode/src/sdk/task-work-ledger/renewal-policy.ts
CLASSIFICATION_CORE_SYMBOL=classifyRenewalProgressCore
DECISION_CORE_SYMBOL=decideRenewalCore
PRODUCTION_CALLER_BINDING=classifyRenewalProgress -> classifyRenewalProgressCore; decideTwlRenewal -> classifyRenewalProgress + decideRenewalCore; coordinator -> decideTwlRenewal
NEW_RUNTIME_AUTHORITIES=0
INTENDED_BEHAVIORAL_DELTA=0 (5000-event numeric corpus: 0 mismatches against the frozen entry-source oracle)

## D. Formal verification

renewal-budget: 1 verified, 0 errors, per-declaration renewalBudget_ensures=1
renewal-classification: 5/5 biconditional postconditions verified (classification core)
renewal-decision: 9/9 postconditions verified (complete ordered decision relation)
UNAPPROVED_ASSUMPTIONS=0 (dafny audit evaluated on every regenerated model)
FORMAL_PROOF_ERRORS=0
FORMAL_PROOF_TIMEOUTS=0

## E. Finite correspondence (EXHAUSTIVE_OVER_DECLARED_FINITE_DOMAIN)

CLASSIFICATION 32 expected / 32 executed / 0 mismatches (sha 393aa2bcd20e6c16)
DECISION 40 expected / 40 executed / 0 mismatches (sha 90f12252a9d8becb)
COMPOSITION 256 expected / 256 executed / 0 mismatches (sha 84a5e3b02f94643f)
Case-KEY sets compared, not row counts; every section had a fully unique key set.
BUDGET (incumbent kernel) 504/504, sha 2b40cbc275ff448a

## F. Normalization and conservation

FROZEN_ORACLE_SOURCE_IDENTITY=tools/formal-verification/verification/vtk03.oracle.ts (mechanically extracted from the entry source)
RAW_INPUT_CASES_EXECUTED=9000
EXACT_RESULT_MATCHES=all
EXACT_RESULT_MISMATCHES=0
EVALUATION_BOUNDARY_CONSERVATION=the adapter performs no numeric normalization for a disabled policy or a preserved observation
EXISTING_TEST_RESULT=25/25 incumbent progress-sensitive-renewal assertions pass after the extraction
ACT_OWNED_REGRESSIONS=0

## G. Adversarial results

FORMAL_SEMANTIC_MUTATIONS_REJECTED=13/13 (M01-M10 plus B01-B03)
EXPECTED_ACCEPTANCE_CONTROL=B-CTRL-OVERALLOC-V1 accepted under its own v1 contract (evidence about contract strength, not about production code)
NORMALIZATION_MUTATIONS_REJECTED=3/3 (N01 47, N02 308, N03 8 divergent cases; unique-anchor rule enforced)
INTEGRITY_MUTATIONS_REJECTED=7/7
WRONG_REJECTION_BOUNDARIES=0
REQUIRED_MUTATIONS_NOT_EXECUTED=0

## H. Assurance

RENEWAL_BUDGET_ASSURANCE_LEVEL=V2 (preserved, not promoted)
CLASSIFICATION_CORE_ASSURANCE_LEVEL=V3 (finite decision core, conditional on the documented TCB)
RENEWAL_DECISION_CORE_ASSURANCE_LEVEL=V3 (finite decision core, conditional on the documented TCB)
NORMALIZATION_ASSURANCE=EXECUTABLY_QUALIFIED
PRODUCTION_COMPOSITION_ASSURANCE=VERIFIED_FINITE_DECISION_CORE + EXECUTABLY_QUALIFIED_NORMALIZATION + EXECUTABLY_QUALIFIED_PRODUCTION_CONSUMER
TRUSTED_COMPUTING_BASE=the gate, its committed frozen contract references, the committed reference fixtures, lsc 0.6.21, Dafny 4.11.0, Boogie and Z3 4.16.0
UNESTABLISHED_PROPERTIES=GENERAL_TYPESCRIPT_TRANSLATOR_SOUNDNESS, UNRESTRICTED_JS_NUMERIC_EQUIVALENCE, LEDGER_COUNTER_OVERFLOW_IMPOSSIBILITY, TEMPORAL_SCHEDULER_CORRECTNESS, END_TO_END_EXECUTION_LIVENESS, LIVE_EXTENSION_HOST_QUALIFICATION, V4_IMPLEMENTATION_REFINEMENT, V5_SYSTEM_COMPOSITION

## I. Tooling and practical value

LOCKED_NIX_ENVIRONMENT_EXECUTED=true (with a writable XDG_CACHE_HOME; the default fetcher database is read-only on this host)
Bun is NOT in flake.nix; the gate resolves it from the host and records that identity in every receipt.
Reproducibility: base-mode executions reported identical model, budget-differential and 32/40/256 digests across repeated runs, and the adversarial run reproduced the same digests.

## J. Limitations (consequential)

1. SEVEN of ELEVEN declared integrity challenge families are exercised.
2. The adapter normalization campaign uses THREE mutants, not an exhaustive family. Its first version silently produced an INERT mutant because the anchor also occurred in a comment; the driver now requires a unique anchor, and that finding is recorded rather than discarded.
3. The gate was corrected in response to its own diagnostics; no independent review validated the corrected gate.
4. The two-run reproducibility requirement WAS satisfied as a formal identical-input double run of the whole gate on an earlier committed subject (byte-identical normalized receipts, both exit 0); it has not been re-executed after the final adapter-campaign commit.
