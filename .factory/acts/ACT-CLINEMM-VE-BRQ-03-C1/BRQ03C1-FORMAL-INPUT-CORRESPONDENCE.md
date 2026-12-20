# ACT-CLINEMM-VE-BRQ-03-C1 — C1 Formal-Input Correspondence Delta

Formal model (unchanged): `tools/formal-verification/verification/brq02.baseline-relative-qualification.dfy`
SHA-256 `7ae0539e52e68c453c89c118adbea8c32d5bc7cb0e75687a8e0a0b616a98a1c8`.
Harness (unchanged): `brq02.execution-harness.dfy` SHA-256
`f6b06482bf7b331bb5d90afe060776a21405a050e42f1df15c73415f6bed04a5`.
No model, harness, expected-map oracle, mutation classifier or gate membership was
modified by this ACT.

## 1. Repaired production premise -> C1 declaration group

| Repaired production premise (source seam) | C1 declaration group (declaration names) | What the model establishes | What it does NOT establish |
| --- | --- | --- | --- |
| Canonical capture/owned binding + revalidation at establishment/admission (`resolveCanonicalRecord`, canonical binding handed off; G03/G04/G05) | C1-P01 (`C1_P01_NoCurrentComparisonNoCredit`, `C1_P01_BadEpochOrBaselineNoCredit`, `C1_P01_CreditableReferencesStoredAuthority`); inherited P06/P05 | A creditable comparison references the STORED current authorization/baseline record; no current or mismatched identity/revision yields no credit; absolute credit conserved | Does not prove the TS map/hash/freeze mechanism, I/O integrity, cryptographic authenticity, or that production code equals the model |
| Current authorization superseded/epoch/revision checked; candidate cannot authorize/advance baseline; replacement clears; successor needs own state (G08/G09) | C1-P02 (`C1_P02_EstablishThenAuthorizeDistinctCandidate`, `C1_P02_UnauthorizedAuthorizeRefused`, `C1_P02_ConflictingAuthorizeRefused`, `C1_P02_CandidateVerdictCannotAuthorizeOrAdvance`, `C1_P02_AuthorizedReplaceClearsComparison`, `C1_P02_SupersessionInvalidatesOldAuthorization`, `C1_P02_SupersededAuthorizationRefused`); inherited P07 | Authorized establish/authorize transitions reachable; invalid transitions preserve state; candidate verdict never advances baseline; replacement clears; same-epoch supersession invalidates the old authorization | Does not prove elapsed wall-clock/launch chronology, job correlation, or that a particular OS process ran |
| Authority-owned required inventory; additive only under authorization; currentness at admission (G01/G02/G10) | C1-P03 (`C1_P03_BaselineInventoryAuthoritative`, `C1_P03_CreditRequiresAuthorizedInventory`, `C1_P03_AdditivePassingExtensionAdmitted`, `C1_P03_NewFailingAdditiveCaseRegression`) | Inventory is authority-owned; additive passing extension only under authorization; new failing additive case is regression | Does not prove production extraction of the report or inventory equality with a real runner |
| Terminal/result corroboration; unsupported/contradictory terminal refused (G02/G10/G11) | C1-P04 (`C1_P04_SubjectTerminalContradictionIndeterminate`, `C1_P04_BaselineTerminalContradictionIndeterminate`, `C1_P04_UnsupportedTerminalIndeterminate`, `C1_P04_IncompleteOrDuplicateIndeterminate`, `C1_P04_ExitResultMismatchIndeterminate`, `C1_P04_CleanExitMismatchIndeterminate`, `C1_P04_RelativeRunNeverAbsolutePass`) | Contradictory/incomplete/duplicate/unsupported observations cannot become PASS; relative run never yields absolute pass | Does not prove real CommandJobManager terminal facts or job lifecycle |
| Structural case identity / permutation invariance / nested association (G10) | C1-P05 (`C1_P05_PermutationBothSides` + support predicates); inherited P08 | Unique-case reordering preserves classifier output; duplicates rejected | Does not prove JUnit extraction itself |
| Non-vacuous composition; admission as evidence input only; no credit/settlement from this path (G12) | C1-P06 (`C1_P06_GuardGivesCredit`, `C1_P06_CreditImpliesIndependentSpec`, `C1_P06_AuthorizedFactsGiveCredit`, `C1_P06_AbsoluteNonInterference`, `C1_P06_NoRelativeEvidenceGrantsAbsolute`); inherited P05 | Authorized facts give a classification; credit implies independent semantic spec; no relative evidence grants absolute credit | Does not establish production correspondence or BRQ-04 consumer correctness |

Mapping is by premise class, not a theorem-proof claim. A model theorem cannot prove
real job chronology, runtime immutability, I/O integrity, cryptographic authenticity or
production correspondence.

## 2. Actual incumbent formal gate run (this ACT)

Command:
`~/.bun/bin/bun tools/formal-verification/verification/brq02.formal-verify.ts --out-dir .factory/acts/ACT-CLINEMM-VE-BRQ-03-C1`

Literal receipt (`brq02-formal-verify-receipt.txt`):
`BRQ02_FORMAL_VERIFY=PASS`, model SHA-256 and harness SHA-256 equal the admitted values,
`VERIFIED=127`, `ERRORS=0`, `TIMEOUTS=0`, `AUDIT_FINDINGS=0`,
`NO_BYPASS_STATIC_SCAN=CLEAN`, `DECLARATION_ROSTER=55`, `EXECUTED_ROWS=81`,
`HARNESS_EXPECTED_EQUALITY=EXACT`, `HARNESS_NEGATIVE_CONTROL=DETECTED`,
`DAFNY_VERSION=4.11.0`, `CONSOLE_EXIT=0`. Full log: `brq02-formal-verify.log`.
The full predecessor mutation campaign was not repeated: model and harness are
byte-identical to the C1 predecessor and no model gap was discovered.

## 3. Explicitly unproved premises (carried to BRQ-04)

- Real invocation/job chronology is a host-observed, in-process event counter
  (authorization < launch < capture) and a CommandJobManager job-id correlation; no
  theorem proves it and no cryptographic launch attestation exists.
- Runtime immutability is TypeScript `Object.freeze`/deep-clone in one process; it is not
  a universal concurrency or durable-atomicity guarantee.
- Retained evidence revalidation is endpoint I/O at the checked points only; no
  continuous integrity claim.
- Production correspondence of the TS authority to the Dafny model is NOT established by
  this ACT (`PRODUCTION_FORMAL_CORRESPONDENCE=NOT_ESTABLISHED_BY_THIS_ACT`).
