# ACT-CLINEMM-VE-BRQ-02-C1 — theorem map and formal audit

Model: `tools/formal-verification/verification/brq02.baseline-relative-qualification.dfy`
sha256 `7ae0539e52e68c453c89c118adbea8c32d5bc7cb0e75687a8e0a0b616a98a1c8`.
Harness: `tools/formal-verification/verification/brq02.execution-harness.dfy`
sha256 `f6b06482bf7b331bb5d90afe060776a21405a050e42f1df15c73415f6bed04a5`.
Toolchain: Dafny 4.11.0 (`/run/current-system/sw/bin/dafny`).

Verification result (pinned): `dafny verify --verification-time-limit:120 <model>` ->
**127 verified, 0 errors**. `dafny audit` -> **0 findings**. Static no-bypass scan of the
model and harness (comment-stripped) for `assume` / `axiom` / `{:verify false}` / `{:axiom}` /
`decreases *` / `extern` -> **CLEAN**. Declaration roster: **55 required names present**
(167 total declarations). No bodyless proof declarations, no `{:verify false}`, no skipped
obligations.

## Inherited BRQ-P01..P08 status (all still relevant; all VERIFIED)

| Family | Corrected declarations | Status |
| --- | --- | --- |
| P01 (classification partition/correspondence) | `BRQ_P01_ClassificationPartition`, `BRQ_P01_ClassificationCorrespondence` | VERIFIED |
| P02 (PASS characterisation) | `BRQ_P02_PassCharacterisation` | VERIFIED |
| P03 (BASELINE_PRESERVED characterisation) | `BRQ_P03_BaselinePreservedCharacterisation` | VERIFIED |
| P04 (novel failure regression) | `BRQ_P04_NovelFailureRegression` | VERIFIED |
| P05 (absolute non-interference) | `BRQ_P05_AbsoluteCreditConservation`, `BRQ_P05_ValidAbsoluteReceiptSufficient`, `BRQ_P05_RelativeResultNeverGrantsAbsoluteCredit` | VERIFIED |
| P06 (relative credit characterisation) | `BRQ_P06_RelativeCreditCharacterisation`, `BRQ_P06_RelativeCreditNecessaryPremises`, `BRQ_P06_UnboundClaimRefused`, `BRQ_P06_RegressionNoCredit`, `BRQ_P06_IndeterminateNoCredit` | VERIFIED |
| P07 (baseline lifecycle) | `BRQ_P07_CandidateVerdictCannotChangeState`, `BRQ_P07_UnauthorizedOperationNoChange`, `BRQ_P07_EstablishAuthorized`, `BRQ_P07_EstablishUnauthorized`, `BRQ_P07_ReplaceAuthorizedAdvancesEpoch`, `BRQ_P07_ReplaceUnauthorizedNoChange`, `BRQ_P07_EstablishDoesNotReplaceAdmitted`, `BRQ_P07_EpochProgress`, `BRQ_P07_ComparisonAuthorizationBoundToEpoch`, `BRQ_P07_StaleEpochPrecludesRelativeCredit`, `BRQ_P07_EpochAdvanceInvalidatesPriorAdmission` | VERIFIED |
| P08 (permutation / duplicates) | `BRQ_P08_PermutationInvariance`, `BRQ_P08_DuplicateRejectedSubject`, `BRQ_P08_DuplicateRejectedBaseline`, `BRQ_P08_NewFailureNotPreserved` | VERIFIED |

Notes on claim narrowing: the P06/P07 claims now refer to the CORRECTED guard/lifecycle
(see below); the inherited names are retained but the statements were strengthened by the
C1 composition (current stored comparison correspondence, immutable baseline observation
identity, authority-owned inventory). `BRQ_P07_ComparisonAuthorizationBoundToEpoch` now
records authorization bound to the exact current baseline with NO constraint that the
candidate identity equal the baseline identity.

## C1 theorem families (new; all VERIFIED)

| Family | Declarations |
| --- | --- |
| C1-P01 (no current comparison / mismatched identity / revision => no credit; credit references stored authority) | `C1_P01_NoCurrentComparisonNoCredit`, `C1_P01_BadEpochOrBaselineNoCredit`, `C1_P01_CreditableReferencesStoredAuthority` |
| C1-P02 (authorized establish -> authorize distinct candidate reachable; invalid transition preserves state; candidate cannot advance; replacement clears; supersession invalidates old) | `C1_P02_EstablishThenAuthorizeDistinctCandidate`, `C1_P02_UnauthorizedAuthorizeRefused`, `C1_P02_ConflictingAuthorizeRefused`, `C1_P02_CandidateVerdictCannotAuthorizeOrAdvance`, `C1_P02_AuthorizedReplaceClearsComparison`, `C1_P02_SupersessionInvalidatesOldAuthorization`, `C1_P02_SupersededAuthorizationRefused` |
| C1-P03 (inventory authority; additive extension; new failing case regression) | `C1_P03_BaselineInventoryAuthoritative`, `C1_P03_CreditRequiresAuthorizedInventory`, `C1_P03_AdditivePassingExtensionAdmitted`, `C1_P03_NewFailingAdditiveCaseRegression` |
| C1-P04 (terminal/result contradictions, incomplete/duplicate/unsupported => INDETERMINATE; relative run never absolute) | `C1_P04_SubjectTerminalContradictionIndeterminate`, `C1_P04_BaselineTerminalContradictionIndeterminate`, `C1_P04_UnsupportedTerminalIndeterminate`, `C1_P04_IncompleteOrDuplicateIndeterminate`, `C1_P04_ExitResultMismatchIndeterminate`, `C1_P04_CleanExitMismatchIndeterminate`, `C1_P04_RelativeRunNeverAbsolutePass` |
| C1-P05 (reordering either/both unique case sequences preserves classifier output) | `C1_P05_PermutationBothSides` (+ support `PermutationInvarianceBaseline`, `PermUnknownRel`, `PermBaselineHasUnknownEquivalence`, `PermBaselineHasNovelFailure`, `InventoryConservedBaselineInvariant`, `PermTerminalConsistent`) |
| C1-P06 (non-vacuous composition; independent spec; absolute non-interference) | `C1_P06_GuardGivesCredit`, `C1_P06_CreditImpliesIndependentSpec`, `C1_P06_AuthorizedFactsGiveCredit`, `C1_P06_AbsoluteNonInterference`, `C1_P06_NoRelativeEvidenceGrantsAbsolute` |

`C1_P06_CreditImpliesIndependentSpec` ties relative credit to the INDEPENDENT R1 semantic
specification (`SpecPass` / `SpecBaselinePreserved`), not only to the guard predicate.

## Development-only scope (unproved external premises)

The proof is a pure in-memory mathematical model. It does NOT establish real event
chronology, cryptographic authenticity of opaque identities (`ObservationId`,
`SubjectId`, `DefinitionId`, `RunnerId`), trusted-anchor correspondence, persistence,
atomicity, or runtime implementation correspondence. Those are BRQ-03/BRQ-04 premises.
