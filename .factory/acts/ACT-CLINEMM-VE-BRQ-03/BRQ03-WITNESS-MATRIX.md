# ACT-CLINEMM-VE-BRQ-03 — W3 witness matrix (executed)

Suite: `apps/vscode/src/sdk/__tests__/task-work-ledger.baseline-relative-observation01.brq03.test.ts`
Command: `cd apps/vscode && bun x vitest run --config vitest.config.ts <suite>`
Result: 11 passed / 11, exit 0 (log `brq03-witness-tests.log`).

One disposable Git repository per test (`seedRepository`), real commits, real `git archive`
materialization, real `CommandJobManager`, real Bun 1.4.4 junit reporter, frozen check definition
`brq03.fixture.bun-test.v1` (`test/calc.test.ts`, minimumDiscoveredTests 1).

| Group | What was executed | Observable assertion / result | Evidence class |
| --- | --- | --- | --- |
| P01 clean pair | correct commit vs comment-only successor `cleanTwin`, both complete runs | both observations `completed_all_pass`; pair admitted; incumbent absolute receipt still valid (`valid=true`) | REAL_PRODUCTION_SEAM |
| P02 genuine preserved failure | debt commit (`mul` returns the sum) vs distinct `debtTwin` | both `completed_with_failures`; case `multiplies` fail on BOTH sides with `failureEquivalence=known_equal`; pair admitted as evidence; absolute validator on both manifests → `valid=false`, `cause=outcome_not_pass`; handoff `absoluteCredit=not_issued`, `settlement=not_performed` | REAL_PRODUCTION_SEAM |
| P03 all-fixed debt | debt baseline vs `repaired` candidate | candidate fail set EMPTY; per-case `adds:pass->pass`, `multiplies:fail->pass` | REAL_PRODUCTION_SEAM |
| P04 replaced failure | debt baseline vs `replaced` candidate | EQUAL aggregate failure count, DISTINCT case identity: `adds:pass->fail`, `multiplies:fail->pass` | REAL_PRODUCTION_SEAM |
| P05 signature changed | debt baseline vs `shifted` candidate | same case id `multiplies`, both `known`, `failureEquivalence=known_different` (no fabricated equality) | REAL_PRODUCTION_SEAM |
| P06 scope conservation | baseline correct; candidates `removedCase`, `skippedCase`, `additive` | removed case → `required_case_missing`; skipped case → observation refused `terminal_corroboration_refused/report_contains_unexecuted_case`; additive with closed inventory → `unauthorized_additional_case`; additive with `admitsNewCases=true` → ADMITTED, `inventoryPolicy=authorized_additive`, 3 admitted cases, requiredInventory still 2 | REAL_PRODUCTION_SEAM |
| P07 structure | `nested` (describe → describe → `test.each`) and `duplicateNames` fixtures | structural identity `test/calc.test.ts|[arithmetic > multiplication]|scales 1|pass` and `…|scales 2|pass`; canonical key = sha256 of canonical JSON identity; duplicate logical key refuses the whole report (`report_case_identity_duplicate`) | REAL_PRODUCTION_SEAM |
| P07 structure (controls) | constructed report bytes | truncated / empty / non-XML → `report_not_well_formed`; wrong root → `report_root_unsupported`; unknown element → `report_element_unsupported`; two outcome children → `report_case_outcome_ambiguous`; count mismatch → `report_counts_inconsistent`; unauthorized file → `report_selection_mismatch`; classname≠hierarchy → `report_suite_hierarchy_inconsistent`; over-long case name → `report_case_name_unusable`; zero cases → `report_no_cases` | SYNTHETIC |
| P08 terminal completeness | `importError` fixture (module-level import failure) + constructed terminals | real run: producer outcome `fail`, NO report artifact → capture refused `required_artifact_absent`; absolute validator `outcome_not_pass`. Controls: exit 0 with failures → `terminal_exit_zero_with_failing_cases`; exit 1 without a failing case → `terminal_exit_one_without_test_failure`; exit 2 → `terminal_exit_code_unsupported`; missing exit → `terminal_exit_code_missing`; signal → `terminal_signal_present`; deadline → `terminal_timeout`; cancelled → `terminal_cancelled`; spawn_failed → `terminal_state_not_exited`; no terminal → `terminal_observation_unavailable`; skip case → `report_contains_unexecuted_case`; `<error>` case → `terminal_exit_one_with_runner_error` | REAL_PRODUCTION_SEAM + SYNTHETIC |
| P09 stable policy | TWO real observations of the SAME committed source, distinct invocations/jobs | identical `observationId`, distinct `jobId`/`invocationId`; `establishBaseline([o1,o2])` → `stability=consistent_repeat`; conflicting repeat (different source) → `baseline_observations_inconsistent`; the same observation twice → `baseline_observations_not_distinct` | REAL_PRODUCTION_SEAM |
| P10 evidence identity | honest pair admitted, then single-premise perturbations | forged anchor id → `observation_not_host_bound` (`stale_or_foreign_authority`); substituted observation content → `observation_identity_mismatch`; swapped roles → `observation_role_mismatch`; manifest bytes rewritten after capture → `observation_not_host_bound` (anchor detects; bytes restored); different authorized check identity → `incompatible_check_or_runner` | REAL_PRODUCTION_SEAM |
| P11 current authority | full ordered lifecycle | no baseline → `baseline_not_established`; baseline invocation reuse → `candidate_invocation_not_distinct`; wrong evaluation id → `authorization_unknown`; same-epoch supersession mints fresh evaluation and refuses the old one (`authorization_superseded`); wrong candidate under current authorization → `candidate_source_mismatch`; authorized successor admits its own pair; candidate verdict does not change baseline/epoch; `replaceBaseline` → epoch 2 clears the comparison (`authorization_unknown`); fresh authorization for epoch 2 admits a new pair; stale-epoch baseline binding → `baseline_observation_mismatch` | REAL_PRODUCTION_SEAM |
| P12 assurance / absolute conservation | required assurance mismatch; clean + failing absolute receipts | required assurance other than `LOCAL_HOST_OBSERVED_COMMITTED_SUBJECT_OBSERVATION` refuses `assurance_not_admitted`; clean absolute receipt remains `valid=true`; failing receipt remains `valid=false / outcome_not_pass`; no BRQ settlement or completion effect | REAL_PRODUCTION_SEAM |

Real paired witness artifact: `probe/brq03.paired-witness.json` (bounded, no raw failure text).

## Guard classification (causality / necessity)

- per-case association & uniqueness: independently expected identities asserted (P07) plus duplicate refusal;
- terminal/result corroboration and complete authoritative inventory: contradictory / incomplete evidence refused (P06, P08);
- independent anchor / current authority / ordered occurrence: controlled stale / mismatched inputs refused (P10, P11);
- separate observation vs absolute-credit type boundary: absolute conservation assertions (P01, P02, P12);
- all guards are the ACTUAL production module tests (no shadow implementation); no default test fails.
