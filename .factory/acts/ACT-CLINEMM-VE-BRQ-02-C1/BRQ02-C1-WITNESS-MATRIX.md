# ACT-CLINEMM-VE-BRQ-02-C1 — executed GREEN witness matrix (81 rows)

Compiled artifact sha256 `edb570476ed2c662b9e5b712600ddf6001c26d8c3410d73e46678a77df85384a`
from the verified model (127 verified, 0 errors). Expected-result map equality: EXACT
(81/81). Negative control: DETECTED. Distinct verdict values: 18.

| Row | Observed verdict |
| --- | --- |
| W01-clean-pair | PASS |
| W02-historical-a-persists | BASELINE_PRESERVED |
| W03-historical-ab-to-b | BASELINE_PRESERVED |
| W04-historical-ab-to-c | REGRESSION |
| W05-historical-a-to-b | REGRESSION |
| W06-same-id-non-equivalent-sig | REGRESSION |
| W07-same-id-unknown-equivalence | INDETERMINATE |
| W08-all-old-failures-fixed | PASS |
| W09a-new-passing-expanded | PASS |
| W09b-new-passing-expanded-with-debt | BASELINE_PRESERVED |
| W10-new-failing-expanded | REGRESSION |
| W11a-required-removed | INDETERMINATE |
| W11b-required-skipped | INDETERMINATE |
| W11c-required-error | INDETERMINATE |
| W12a-duplicate-subject-key | INDETERMINATE |
| W12b-duplicate-baseline-key | INDETERMINATE |
| W12c-ambiguous-id | INDETERMINATE |
| W13a-empty-scope | INDETERMINATE |
| W13b-incomplete-report | INDETERMINATE |
| W13c-terminal-contradiction | INDETERMINATE |
| W14a-timeout | INDETERMINATE |
| W14b-cancelled | INDETERMINATE |
| W14c-runner-failure | INDETERMINATE |
| W15a-unknown-compat | INDETERMINATE |
| W15b-unstable | INDETERMINATE |
| W16-original-classification | BASELINE_PRESERVED |
| W16-permuted-classification | BASELINE_PRESERVED |
| W16-clean-permuted-classification | PASS |
| W17-pass-no-absolute | REFUSED:absolute_evidence_not_valid |
| W17-baseline-preserved-no-absolute | REFUSED:absolute_evidence_not_valid |
| W17-regression-no-absolute | REFUSED:absolute_evidence_not_valid |
| W17-indeterminate-no-absolute | REFUSED:absolute_evidence_not_valid |
| W18a-absolute-varied-no-auth | ABSOLUTE_PASS |
| W18b-absolute-varied-wrong-claim | ABSOLUTE_PASS |
| W18c-absolute-varied-indeterminate-pair | ABSOLUTE_PASS |
| W19a-relative-no-authorization | REFUSED:missing_authorization |
| W19b-relative-not-committed | REFUSED:missing_authorization |
| W20a-stale-epoch | REFUSED:stale_epoch |
| W20b-wrong-role | REFUSED:result_not_eligible |
| W20c-wrong-repository | REFUSED:binding_mismatch |
| W20d-wrong-source | REFUSED:binding_mismatch |
| W20e-wrong-check | REFUSED:binding_mismatch |
| W20f-wrong-scope | REFUSED:binding_mismatch |
| W20g-wrong-task | REFUSED:binding_mismatch |
| W20h-wrong-session | REFUSED:binding_mismatch |
| W20i-wrong-item | REFUSED:binding_mismatch |
| W20j-wrong-request | REFUSED:binding_mismatch |
| W20k-wrong-invocation | REFUSED:binding_mismatch |
| W21a-missing-anchor | REFUSED:result_not_eligible |
| W21b-insufficient-assurance | REFUSED:assurance_mismatch |
| W22a-establish | ADMITTED(e0,noauth) |
| W22b-replace | ADMITTED(e1,noauth) |
| W22c-prior-admission-stale | REFUSED:stale_epoch |
| W23a-unauthorized-establish | NO_BASELINE |
| W23b-unauthorized-replace | ADMITTED(e0,noauth) |
| W23c-candidate-pass-no-advance | ADMITTED(e0,noauth) |
| W23d-op-unauthorized-no-change | ADMITTED(e0,noauth) |
| C1A1-no-current-comparison-refused | REFUSED:stale_epoch |
| C1A2-authorize-distinct-candidate | ADMITTED(e0,bound) |
| C1A3-stored-binding-disagrees | REFUSED:stale_epoch |
| C1B1a-reduced-required-expanded-omitted-B | INDETERMINATE |
| C1B1b-closed-reduced-required-omitted-B | INDETERMINATE |
| C1B2a-expansion-true-new-pass | PASS |
| C1B2b-expansion-false-new-pass | INDETERMINATE |
| C1B2c-policy-change-not-in-authority | REFUSED:derived_result_mismatch |
| C1C1a-fail-with-success-exit | INDETERMINATE |
| C1C1b-clean-with-fail-exit | INDETERMINATE |
| C1C1c-terminal-contradiction-no-credit | REFUSED:result_not_eligible |
| C1POS-pass-credit-authorized-lifecycle | NON_REGRESSION_CREDIT |
| C1POS-baseline-preserved-credit-authorized-lifecycle | NON_REGRESSION_CREDIT |
| C1REP-replace-clears-comparison | ADMITTED(e1,noauth) |
| C1REP-prior-auth-stale-after-replace | REFUSED:stale_epoch |
| C1REP-reauthorized-state | ADMITTED(e1,bound) |
| C1REP-requalified-after-replace | NON_REGRESSION_CREDIT |
| C1SUP-supersession-state | ADMITTED(e0,bound) |
| C1SUP-old-authorization-refused-same-epoch | REFUSED:stale_epoch |
| C1SUP-successor-authorization-credit | NON_REGRESSION_CREDIT |
| C1OBS-same-source-wrong-observation-identity | REFUSED:binding_mismatch |
| C1PERM-baseline-permuted-classification | BASELINE_PRESERVED |
| C1PERM-credit-subject-permuted | NON_REGRESSION_CREDIT |
| C1PERM-credit-both-permuted | NON_REGRESSION_CREDIT |

Expectation corrections vs BRQ-02: the original positive rows using NoComparisonAuth
(`W01_clean_pair_relative_credit`, `W20_base_relative_credit`) are now REFUSED absent a
current stored comparison binding; valid pos/neg credit is rebuilt through real Step transitions
(establish -> authorize distinct candidate -> derive/consume).
