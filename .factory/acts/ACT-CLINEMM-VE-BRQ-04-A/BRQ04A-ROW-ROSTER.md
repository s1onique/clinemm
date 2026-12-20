# ACT-CLINEMM-VE-BRQ-04-A — 81-row executable correspondence roster

Generated from the ACTUAL production-module outputs in `brq04a-correspondence.log` and cross-checked against the unchanged frozen oracle `tools/formal-verification/verification/brq02.formal-verify.ts` (`EXPECTED_ROWS`, 81 rows). No expected value was produced by the TS module.

| # | Row id | Relation | Actual (production) | Expected (frozen oracle) | Match |
| --- | --- | --- | --- | --- | --- |
| 1 | `W01-clean-pair` | classification | `PASS` | `PASS` | MATCH |
| 2 | `W02-historical-a-persists` | classification | `BASELINE_PRESERVED` | `BASELINE_PRESERVED` | MATCH |
| 3 | `W03-historical-ab-to-b` | classification | `BASELINE_PRESERVED` | `BASELINE_PRESERVED` | MATCH |
| 4 | `W04-historical-ab-to-c` | classification | `REGRESSION` | `REGRESSION` | MATCH |
| 5 | `W05-historical-a-to-b` | classification | `REGRESSION` | `REGRESSION` | MATCH |
| 6 | `W06-same-id-non-equivalent-sig` | classification | `REGRESSION` | `REGRESSION` | MATCH |
| 7 | `W07-same-id-unknown-equivalence` | classification | `INDETERMINATE` | `INDETERMINATE` | MATCH |
| 8 | `W08-all-old-failures-fixed` | classification | `PASS` | `PASS` | MATCH |
| 9 | `W09a-new-passing-expanded` | classification | `PASS` | `PASS` | MATCH |
| 10 | `W09b-new-passing-expanded-with-debt` | classification | `BASELINE_PRESERVED` | `BASELINE_PRESERVED` | MATCH |
| 11 | `W10-new-failing-expanded` | classification | `REGRESSION` | `REGRESSION` | MATCH |
| 12 | `W11a-required-removed` | classification | `INDETERMINATE` | `INDETERMINATE` | MATCH |
| 13 | `W11b-required-skipped` | classification | `INDETERMINATE` | `INDETERMINATE` | MATCH |
| 14 | `W11c-required-error` | classification | `INDETERMINATE` | `INDETERMINATE` | MATCH |
| 15 | `W12a-duplicate-subject-key` | classification | `INDETERMINATE` | `INDETERMINATE` | MATCH |
| 16 | `W12b-duplicate-baseline-key` | classification | `INDETERMINATE` | `INDETERMINATE` | MATCH |
| 17 | `W12c-ambiguous-id` | classification | `INDETERMINATE` | `INDETERMINATE` | MATCH |
| 18 | `W13a-empty-scope` | classification | `INDETERMINATE` | `INDETERMINATE` | MATCH |
| 19 | `W13b-incomplete-report` | classification | `INDETERMINATE` | `INDETERMINATE` | MATCH |
| 20 | `W13c-terminal-contradiction` | classification | `INDETERMINATE` | `INDETERMINATE` | MATCH |
| 21 | `W14a-timeout` | classification | `INDETERMINATE` | `INDETERMINATE` | MATCH |
| 22 | `W14b-cancelled` | classification | `INDETERMINATE` | `INDETERMINATE` | MATCH |
| 23 | `W14c-runner-failure` | classification | `INDETERMINATE` | `INDETERMINATE` | MATCH |
| 24 | `W15a-unknown-compat` | classification | `INDETERMINATE` | `INDETERMINATE` | MATCH |
| 25 | `W15b-unstable` | classification | `INDETERMINATE` | `INDETERMINATE` | MATCH |
| 26 | `W16-original-classification` | classification | `BASELINE_PRESERVED` | `BASELINE_PRESERVED` | MATCH |
| 27 | `W16-permuted-classification` | classification | `BASELINE_PRESERVED` | `BASELINE_PRESERVED` | MATCH |
| 28 | `W16-clean-permuted-classification` | classification | `PASS` | `PASS` | MATCH |
| 29 | `W17-pass-no-absolute` | credit | `REFUSED:absolute_evidence_not_valid` | `REFUSED:absolute_evidence_not_valid` | MATCH |
| 30 | `W17-baseline-preserved-no-absolute` | credit | `REFUSED:absolute_evidence_not_valid` | `REFUSED:absolute_evidence_not_valid` | MATCH |
| 31 | `W17-regression-no-absolute` | credit | `REFUSED:absolute_evidence_not_valid` | `REFUSED:absolute_evidence_not_valid` | MATCH |
| 32 | `W17-indeterminate-no-absolute` | credit | `REFUSED:absolute_evidence_not_valid` | `REFUSED:absolute_evidence_not_valid` | MATCH |
| 33 | `W18a-absolute-varied-no-auth` | credit | `ABSOLUTE_PASS` | `ABSOLUTE_PASS` | MATCH |
| 34 | `W18b-absolute-varied-wrong-claim` | credit | `ABSOLUTE_PASS` | `ABSOLUTE_PASS` | MATCH |
| 35 | `W18c-absolute-varied-indeterminate-pair` | credit | `ABSOLUTE_PASS` | `ABSOLUTE_PASS` | MATCH |
| 36 | `W19a-relative-no-authorization` | credit | `REFUSED:missing_authorization` | `REFUSED:missing_authorization` | MATCH |
| 37 | `W19b-relative-not-committed` | credit | `REFUSED:missing_authorization` | `REFUSED:missing_authorization` | MATCH |
| 38 | `W20a-stale-epoch` | credit | `REFUSED:stale_epoch` | `REFUSED:stale_epoch` | MATCH |
| 39 | `W20b-wrong-role` | credit | `REFUSED:result_not_eligible` | `REFUSED:result_not_eligible` | MATCH |
| 40 | `W20c-wrong-repository` | credit | `REFUSED:binding_mismatch` | `REFUSED:binding_mismatch` | MATCH |
| 41 | `W20d-wrong-source` | credit | `REFUSED:binding_mismatch` | `REFUSED:binding_mismatch` | MATCH |
| 42 | `W20e-wrong-check` | credit | `REFUSED:binding_mismatch` | `REFUSED:binding_mismatch` | MATCH |
| 43 | `W20f-wrong-scope` | credit | `REFUSED:binding_mismatch` | `REFUSED:binding_mismatch` | MATCH |
| 44 | `W20g-wrong-task` | credit | `REFUSED:binding_mismatch` | `REFUSED:binding_mismatch` | MATCH |
| 45 | `W20h-wrong-session` | credit | `REFUSED:binding_mismatch` | `REFUSED:binding_mismatch` | MATCH |
| 46 | `W20i-wrong-item` | credit | `REFUSED:binding_mismatch` | `REFUSED:binding_mismatch` | MATCH |
| 47 | `W20j-wrong-request` | credit | `REFUSED:binding_mismatch` | `REFUSED:binding_mismatch` | MATCH |
| 48 | `W20k-wrong-invocation` | credit | `REFUSED:binding_mismatch` | `REFUSED:binding_mismatch` | MATCH |
| 49 | `W21a-missing-anchor` | credit | `REFUSED:result_not_eligible` | `REFUSED:result_not_eligible` | MATCH |
| 50 | `W21b-insufficient-assurance` | credit | `REFUSED:assurance_mismatch` | `REFUSED:assurance_mismatch` | MATCH |
| 51 | `W22a-establish` | lifecycle | `ADMITTED(e0,noauth)` | `ADMITTED(e0,noauth)` | MATCH |
| 52 | `W22b-replace` | lifecycle | `ADMITTED(e1,noauth)` | `ADMITTED(e1,noauth)` | MATCH |
| 53 | `W22c-prior-admission-stale` | credit | `REFUSED:stale_epoch` | `REFUSED:stale_epoch` | MATCH |
| 54 | `W23a-unauthorized-establish` | lifecycle | `NO_BASELINE` | `NO_BASELINE` | MATCH |
| 55 | `W23b-unauthorized-replace` | lifecycle | `ADMITTED(e0,noauth)` | `ADMITTED(e0,noauth)` | MATCH |
| 56 | `W23c-candidate-pass-no-advance` | lifecycle | `ADMITTED(e0,noauth)` | `ADMITTED(e0,noauth)` | MATCH |
| 57 | `W23d-op-unauthorized-no-change` | lifecycle | `ADMITTED(e0,noauth)` | `ADMITTED(e0,noauth)` | MATCH |
| 58 | `C1A1-no-current-comparison-refused` | credit | `REFUSED:stale_epoch` | `REFUSED:stale_epoch` | MATCH |
| 59 | `C1A2-authorize-distinct-candidate` | lifecycle | `ADMITTED(e0,bound)` | `ADMITTED(e0,bound)` | MATCH |
| 60 | `C1A3-stored-binding-disagrees` | credit | `REFUSED:stale_epoch` | `REFUSED:stale_epoch` | MATCH |
| 61 | `C1B1a-reduced-required-expanded-omitted-B` | classification | `INDETERMINATE` | `INDETERMINATE` | MATCH |
| 62 | `C1B1b-closed-reduced-required-omitted-B` | classification | `INDETERMINATE` | `INDETERMINATE` | MATCH |
| 63 | `C1B2a-expansion-true-new-pass` | classification | `PASS` | `PASS` | MATCH |
| 64 | `C1B2b-expansion-false-new-pass` | classification | `INDETERMINATE` | `INDETERMINATE` | MATCH |
| 65 | `C1B2c-policy-change-not-in-authority` | credit | `REFUSED:derived_result_mismatch` | `REFUSED:derived_result_mismatch` | MATCH |
| 66 | `C1C1a-fail-with-success-exit` | classification | `INDETERMINATE` | `INDETERMINATE` | MATCH |
| 67 | `C1C1b-clean-with-fail-exit` | classification | `INDETERMINATE` | `INDETERMINATE` | MATCH |
| 68 | `C1C1c-terminal-contradiction-no-credit` | credit | `REFUSED:result_not_eligible` | `REFUSED:result_not_eligible` | MATCH |
| 69 | `C1POS-pass-credit-authorized-lifecycle` | credit | `NON_REGRESSION_CREDIT` | `NON_REGRESSION_CREDIT` | MATCH |
| 70 | `C1POS-baseline-preserved-credit-authorized-lifecycle` | credit | `NON_REGRESSION_CREDIT` | `NON_REGRESSION_CREDIT` | MATCH |
| 71 | `C1REP-replace-clears-comparison` | lifecycle | `ADMITTED(e1,noauth)` | `ADMITTED(e1,noauth)` | MATCH |
| 72 | `C1REP-prior-auth-stale-after-replace` | credit | `REFUSED:stale_epoch` | `REFUSED:stale_epoch` | MATCH |
| 73 | `C1REP-reauthorized-state` | lifecycle | `ADMITTED(e1,bound)` | `ADMITTED(e1,bound)` | MATCH |
| 74 | `C1REP-requalified-after-replace` | credit | `NON_REGRESSION_CREDIT` | `NON_REGRESSION_CREDIT` | MATCH |
| 75 | `C1SUP-supersession-state` | lifecycle | `ADMITTED(e0,bound)` | `ADMITTED(e0,bound)` | MATCH |
| 76 | `C1SUP-old-authorization-refused-same-epoch` | credit | `REFUSED:stale_epoch` | `REFUSED:stale_epoch` | MATCH |
| 77 | `C1SUP-successor-authorization-credit` | credit | `NON_REGRESSION_CREDIT` | `NON_REGRESSION_CREDIT` | MATCH |
| 78 | `C1OBS-same-source-wrong-observation-identity` | credit | `REFUSED:binding_mismatch` | `REFUSED:binding_mismatch` | MATCH |
| 79 | `C1PERM-baseline-permuted-classification` | classification | `BASELINE_PRESERVED` | `BASELINE_PRESERVED` | MATCH |
| 80 | `C1PERM-credit-subject-permuted` | credit | `NON_REGRESSION_CREDIT` | `NON_REGRESSION_CREDIT` | MATCH |
| 81 | `C1PERM-credit-both-permuted` | credit | `NON_REGRESSION_CREDIT` | `NON_REGRESSION_CREDIT` | MATCH |

## Totals

- classification executed: 35
- credit executed: 36
- lifecycle executed: 10
- nonrepresentable: 0
- TOTAL: 81
- matched: 81
- mismatches: 0
