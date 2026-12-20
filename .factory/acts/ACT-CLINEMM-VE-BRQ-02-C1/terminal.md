# ACT-CLINEMM-VE-BRQ-02-C1 — terminal report

ACT_ID=ACT-CLINEMM-VE-BRQ-02-C1
TERMINAL_DISPOSITION=D1 — BRQ02_C1_COMPOSED_BASELINE_COMPARISON_AUTHORITY_FORMALLY_QUALIFIED
ENTRY_HEAD/TREE=3c4a4124b16817e3717aad8bb25703fb7d6b4825 / b10ccf652e3c3a1f19058d57caa0cc64a8a88ed2
SUBJECT_HEAD/TREE=782c083b6af66bfdbff3f1266d10966061bc1b8a / fe99b8694ae4613b0a85b58bcf950866849b2047 (development-model change: corrected model, harness, verifier gate, mutation campaign; NOT evidence-only)
FINAL_HEAD/TREE=<evidence commit on top of SUBJECT; see git log + SHA256SUMS>

PARENT_BRQ01_AND_BRQ02_CUSTODY=
- Branch `main`, origin `s1onique/clinemm`, no active git operation; protected stashes and foreign worktrees preserved. ENTRY clean at 3c4a4124 / b10ccf65.
- BRQ-01 `.factory/acts/ACT-CLINEMM-VE-BRQ-01/` SHA256SUMS 9/9 OK; BRQ-02 `.factory/acts/ACT-CLINEMM-VE-BRQ-02/` SHA256SUMS 18/18 OK — both before and after this ACT. Parent directories preserved byte-for-byte.

PARENT_PROOF_INPUT_IDENTITIES_AND_CONSERVED_EVIDENCE=
- Predecessor model brq02.baseline-relative-qualification.dfy at parent FINAL 1183381d…: sha256 145f49038348c795fcc51d2989f7bbab9f529ece4430f6e02da1aa9a82b2ced3 (confirmed).
- Predecessor harness brq02.execution-harness.dfy at parent FINAL: sha256 27f5175d109879be30d6a6ed9fffcf7b91f26843edd6c656c0cbc1a5c032ce5b (confirmed).
- Parent evidence retained; no parent report edited. Predecessor model evolved in place at its current path (single live proof authority); immutable parent commit supplies before/after comparison.

PARENT_REVIEW_DISPOSITION=
- BRQ-01 D1; BRQ-02 review accepted D2 bounded formal qualification pending C1 composition correction. Parent-reported results (84 verified, 59 rows, etc.) are the original model's scope, not C1.

RED_P0_A_LIFECYCLE_AND_CANDIDATE=
- Reproduced against the literal predecessor model bytes (probe/brq02c1.red-harness.dfy via probe/brq02c1.red.ts), log red-predecessor.log, 12/12 predicted rows EXACT: C1A1 = NON_REGRESSION_CREDIT under NoComparisonAuth (weak guard accepts); C1A2 = OpAuthorizeComparison for a distinct candidate REFUSED (parent required candidate==baseline); C1A3 = stored-binding disagreement still yields credit; C1POS = parent credit reachable under forged NoComparisonAuth state.

RED_P0_B_INVENTORY_AUTHORITY=
- Predecessor: C1B1 (candidate omits a required case while the caller-reduced `required` set is supplied and expansion enabled) still yielded credit (conserved against supplied set only); C1B2 (caller flips admitsNewCases) changed classifier input without any authority check. Confirmed P02/P03/P08 only conserved the supplied set, not the admitted baseline inventory.

RED_P1_C_TERMINAL_CONSISTENCY=
- Predecessor: C1C1 = FAIL observation encoded with TermExit(0) and PASS observation with TermExit(1) both accepted (TerminalOk accepted arbitrary TermExit(code); no structural exit/result relation). No contradiction yielded INDETERMINATE.

BOUNDED_FORMAL_REPAIR_AND_CAUSAL_DISCRIMINATORS=
- Corrected model adds opaque `ObservationId`; `BaselineContent` with immutable `obsId` + authoritative `required`; `ComparisonAuth` binding revision/scope/baselineObsId/required/admitsNewCases/requiredAssurance/binding; `ComparisonAuthWellFormed`; `ComparisonBinding` stored in `BaselineState`; `Step` with monotonic supersession; `AuthAuthority(ctx)` single source; `InventoryConserved` against authoritative inventory; bounded `TerminalConsistent` (exit 0 all-pass, exit 1 at least one executed failure, else fail-closed); `HasExecutedFailure`. All six RED groups now exhibit intended behavior. Causal relation = missing binding/coverage/terminal predicate, not a Dafny defect.

CURRENT_COMPARISON_AUTHORIZATION_COMPOSITION=
- `AdmitRelative` consumes ONLY `AuthAuthority(ctx)` (stored current comparison binding). C1A1 (NoComparisonAuth) -> REFUSED (stale_epoch); C1A3 (stored binding disagrees with incoming auth, same epoch) -> REFUSED. `C1_P01_NoCurrentComparisonNoCredit`, `C1_P01_BadEpochOrBaselineNoCredit`, `C1_P01_CreditableReferencesStoredAuthority` verified.

DISTINCT_CANDIDATE_POSITIVE_TRANSITION_AND_CREDIT=
- `C1_P02_EstablishThenAuthorizeDistinctCandidate` verified: actual Step establish baseline -> OpAuthorizeComparison for DISTINCT candidate is reachable, preserves baseline/epoch, yields relative credit with good paired evidence. Witness C1A2 = ADMITTED(e0, bound) (distinct candidate authorized). Positive PASS and BASELINE_PRESERVED credit rebuilt only through real Step transitions (C1POS, C1PERM).

IMMUTABLE_BASELINE_OBSERVATION_AND_AUTHORIZATION_SUPERSESSION=
- `BaselineContent.obsId` is an opaque ObservationId; source-revision equality alone does not identify an observation. `C1_P02_AuthorizedReplaceClearsComparison`, `C1_P02_SupersessionInvalidatesOldAuthorization`, `C1_P02_SupersededAuthorizationRefused`, `C1_P02_ConflictingAuthorizeRefused`, `C1_P02_UnauthorizedAuthorizeRefused`, `C1_P02_CandidateVerdictCannotAuthorizeOrAdvance` verified. Same-epoch monotonic supersession: old authorization refused, successor credits. Witness C1REP (replacement invalidates + requalifies), C1SUP (same-epoch supersession refuses old + credits successor), C1OBS (wrong observation identity refused).

INVENTORY_AND_EXPANSION_AUTHORITY=
- `InventoryConserved` requires the authorized required universe to equal the COMPLETE validated baseline inventory, all required cases executed both sides, `AllExecuted` both sides; closed inventory rejects unapproved candidate cases; authorized additive extension adds only (never removes required). `C1_P03_BaselineInventoryAuthoritative`, `C1_P03_CreditRequiresAuthorizedInventory`, `C1_P03_AdditivePassingExtensionAdmitted`, `C1_P03_NewFailingAdditiveCaseRegression` verified. Witness C1B1 = INDETERMINATE; C1B2 = derived_result_mismatch.

TERMINAL_RESULT_CONSISTENCY=
- Bounded Bun-family `TerminalConsistent`: exit 0 iff no executed failure, exit 1 iff at least one executed failure; other code/non-exit fails closed. `C1_P04_SubjectTerminalContradictionIndeterminate`, `C1_P04_BaselineTerminalContradictionIndeterminate`, `C1_P04_UnsupportedTerminalIndeterminate`, `C1_P04_IncompleteOrDuplicateIndeterminate`, `C1_P04_ExitResultMismatchIndeterminate`, `C1_P04_CleanExitMismatchIndeterminate`, `C1_P04_RelativeRunNeverAbsolutePass` verified. Witness C1C1 = INDETERMINATE. A completed failing run supports relative comparison only, never absolute pass.

FORMAL_MODEL_SOURCE_DIGEST_AND_RECEIPT=
- Model sha256 7ae0539e52e68c453c89c118adbea8c32d5bc7cb0e75687a8e0a0b616a98a1c8 (127 verified, 0 errors, audit 0 findings, 167 declarations, roster 55 required names, static no-bypass scan CLEAN).
- Harness sha256 f6b06482bf7b331bb5d90afe060776a21405a050e42f1df15c73415f6bed04a5 (81 rows).
- Gate: tools/formal-verification/verification/brq02.formal-verify.ts; receipt brq02-formal-verify-receipt.txt (BRQ02_FORMAL_VERIFY=PASS).
- Verifier command: `dafny verify --verification-time-limit:120 <model>`; toolchain Dafny 4.11.0; exit 0; VERIFIED=127 ERRORS=0; compiled artifact sha256 edb570476ed2c662b9e5b712600ddf6001c26d8c3410d73e46678a77df85384a; executed 81 rows, HARNESS_EXPECTED_EQUALITY=EXACT, NEGATIVE_CONTROL=DETECTED, DISTINCT_VERDICTS=18.

FORMAL_AUDIT_AND_DECLARATION_COVERAGE=
- `dafny audit` 0 findings; no `assume`/`axiom`/`{:verify false}`/`{:axiom}`/`decreases *`/`extern` (comment-stripped scan CLEAN); no bodyless proof declarations; DECLARATION_ROSTER_OK=true REQUIRED=55 TOTAL_DECLARATIONS=167.

INHERITED_BRQ_P01_THROUGH_P08_STATUS=
- All 28 inherited P01–P08 declarations still relevant and VERIFIED under the corrected composition (see BRQ02-C1-THEOREM-MAP.md). P06/P07 strengthened: relative credit references the current stored comparison; lifecycle requires exact baseline observation identity and permits a distinct candidate.

C1_P01_THROUGH_P06_THEOREM_MAP_AND_STATUS=
- All C1-P01..P06 (and helper lemmas) VERIFIED (see BRQ02-C1-THEOREM-MAP.md). Includes `C1_P06_GuardGivesCredit`, `C1_P06_CreditImpliesIndependentSpec`, `C1_P06_AuthorizedFactsGiveCredit`, `C1_P06_AbsoluteNonInterference`, `C1_P06_NoRelativeEvidenceGrantsAbsolute`, `C1_P05_PermutationBothSides`.

EXECUTED_GREEN_AND_CONSERVATION_WITNESSES=
- 81 executed rows (BRQ02-C1-WITNESS-MATRIX.md), exact expected-map equality (81/81). Expectation corrections: original `W01_clean_pair_relative_credit` / `W20_base_relative_credit` (NoComparisonAuth positives) are now REFUSED; valid positives rebuilt through real Step transitions. All six RED groups show intended behavior; replacement/supersession/observation-identity/permutation and absolute non-interference witnesses included.

SEMANTIC_MUTATION_RESULTS_AND_DISCRIMINATORS=
- 19 mutation arms (retained M01–M09 requalified + C1-M01..C1-M06 incl. C1-M03B/M04B/M06B/M06C) on the actual repaired executable model (no shadow implementation); positive controls clean (127/0) before and after. Result PASS 19/19, each killed by intended named theorem/witness (mutation-campaign-receipt.txt / mutation-campaign.log); canonical source unmodified by mutants.

ABSOLUTE_AUTHORITY_NON_INTERFERENCE_SCOPE=
- `BRQ_P05_AbsoluteCreditConservation`, `BRQ_P05_ValidAbsoluteReceiptSufficient`, `BRQ_P05_RelativeResultNeverGrantsAbsoluteCredit`, `C1_P06_AbsoluteNonInterference`, `C1_P06_NoRelativeEvidenceGrantsAbsolute` verified; absolute branch depends only on the abstract authorized/current/bound absolute receipt; positive absolute receipt behavior unchanged; no relative result grants absolute credit.

ACT_LOCAL_OR_CANONICAL_GATE_MEMBERSHIP=
- ACT-local focused gate brq02.formal-verify.ts and ACT-local mutation campaign brq02.mutants.ts (incumbent diagnostic-classifier brq02.mutation-classifier.ts). No canonical roster/packaging change asserted.

EVIDENCE_PATH_AND_MANIFEST_VERIFICATION=
- Evidence dir `.factory/acts/ACT-CLINEMM-VE-BRQ-02-C1/` (terminal, theorem map, witness matrix, correspondence/handoff, formal-verify receipt+log, mutation-campaign receipt+log+raw, red-predecessor.log, probe/, both repo gates, SHA256SUMS). SHA256SUMS binds all files.

EXECUTABLE_GATES_ACTUALLY_RUN=
- `bun factory/scripts/check-repository-hygiene.ts` -> exit 0 (gate-repository-hygiene.txt: PASS, 21909 tracked paths, 0 ephemeral root fixtures).
- `(apps/vscode) bun run protos && bunx tsc --noEmit && bun run check-types:compat && bun run check-types:webview` -> exit 0 (gate-extension-typecheck.txt).
- `bun tools/formal-verification/verification/brq02.formal-verify.ts` -> PASS (receipt); mutation campaign -> PASS 19/19.

LEDGER_DISPOSITION_AND_OUTSTANDING=
- ACT terminal disposition D1; TWL root settled by attest_completion after child host-verification obligations (repository-hygiene, extension-typecheck). No successor work initiated; BRQ-03/04 remain on HOLD pending separate authorization.

UNPROVED_EXTERNAL_PREMISES=
- Pure in-memory model; does NOT establish real event chronology/ordering, persistence, atomicity, cryptographic authenticity of opaque ids (`ObservationId`, `SubjectId`, `DefinitionId`, `RunnerId`), trusted-anchor correspondence, or production implementation correspondence. Bounded Bun terminal rule is not a universal runner law.

BRQ03_CORRECTED_EVIDENCE_AUTHORITY_WORK_ORDER=
- See BRQ02-C1-CORRESPONDENCE.md §2: host must establish canonical case association/completeness, bounded Bun reporter/terminal policy (0 all-pass / 1 executed failure), trusted evidence anchor + immutable observation identity, immutable scope/epoch + one current authorized ComparisonAuth with distinct candidate evaluation binding, authority-owned inventory/expansion policy (additive only), independently validated failing observations without absolute credit, assurance/applicability; identify host-established premises rather than assume.

BRQ04_PRODUCTION_CORRESPONDENCE_REQUIREMENTS=
- See BRQ02-C1-CORRESPONDENCE.md §3: real production-route correspondence using the composed relations (not a shadow), actual settlement conservation, current authority revalidation; no runtime credit from this model-only ACT; production correspondence NOT_ESTABLISHED.

PRODUCTION_SEMANTIC_DELTA=NONE
PRODUCTION_CORRESPONDENCE=NOT_ESTABLISHED
LIVE_QUALIFICATION=NOT_EXECUTED
PUSH_RELEASE_VSIX_INSTALL=NOT_AUTHORIZED
