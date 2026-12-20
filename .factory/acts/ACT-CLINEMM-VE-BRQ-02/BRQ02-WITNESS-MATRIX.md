# ACT-CLINEMM-VE-BRQ-02 — executed formal-model witness matrix

Every row below was printed by the COMPILED verified model
(tools/formal-verification/verification/brq02.baseline-relative-qualification.dfy
through brq02.execution-harness.dfy; `dafny build --target:js`, run under Bun),
not by a hand-written clone of the algorithm.

Expected map is INDEPENDENT (derived from the frozen contract in brq02.formal-verify.ts).
Observed = expected for all 59 rows (EXACT set + length equality).
Classification: EXECUTED_FORMAL_MODEL / SYNTHETIC (not production execution).

| # | Witness | Observed (and expected) verdict | Meaning |
| --- | --- | --- | --- |
| 1 | `W01-clean-pair` | `PASS` | Complete clean pair (all required cases PASS); admissible comparable pair |
| 2 | `W01-clean-pair-relative-credit` | `NON_REGRESSION_CREDIT` | Complete clean pair + committed relative authorization and current epoch |
| 3 | `W02-historical-a-persists` | `BASELINE_PRESERVED` | Historical failure A persists with the same known signature |
| 4 | `W03-historical-ab-to-b` | `BASELINE_PRESERVED` | Historical A,B -> B (lower failure count, no novel failure) |
| 5 | `W04-historical-ab-to-c` | `REGRESSION` | Historical A,B -> C (LOWER total count, novel failure on t/c) |
| 6 | `W05-historical-a-to-b` | `REGRESSION` | Historical A -> B (EQUAL total count, novel failure on t/b) |
| 7 | `W06-same-id-non-equivalent-sig` | `REGRESSION` | Same case ID, known non-equivalent failure signature |
| 8 | `W07-same-id-unknown-equivalence` | `INDETERMINATE` | Same case ID, unknown/ambiguous failure signature (necessary equivalence unresolved) |
| 9 | `W08-all-old-failures-fixed` | `PASS` | All old failures fixed, all required tests executed |
| 10 | `W09a-new-passing-expanded` | `PASS` | New passing case under authorized expanded inventory (base clean) |
| 11 | `W09b-new-passing-expanded-with-debt` | `BASELINE_PRESERVED` | New passing case under authorized expanded inventory with remaining historical debt |
| 12 | `W10-new-failing-expanded` | `REGRESSION` | New failing case under authorized expanded inventory |
| 13 | `W11a-required-removed` | `INDETERMINATE` | Required baseline case removed from the subject observation |
| 14 | `W11b-required-skipped` | `INDETERMINATE` | Required baseline case SKIPPED in the subject observation |
| 15 | `W11c-required-error` | `INDETERMINATE` | Required baseline case ERROR/unexecuted in the subject observation |
| 16 | `W12a-duplicate-subject-key` | `INDETERMINATE` | Duplicate case keys in the subject observation |
| 17 | `W12b-duplicate-baseline-key` | `INDETERMINATE` | Duplicate case keys in the baseline observation |
| 18 | `W12c-ambiguous-id` | `INDETERMINATE` | Ambiguous case ID (same key, two different outcomes) |
| 19 | `W13a-empty-scope` | `INDETERMINATE` | Empty required scope |
| 20 | `W13b-incomplete-report` | `INDETERMINATE` | Incomplete/truncated report |
| 21 | `W13c-terminal-contradiction` | `INDETERMINATE` | Contradictory terminal evidence |
| 22 | `W14a-timeout` | `INDETERMINATE` | Terminal timeout |
| 23 | `W14b-cancelled` | `INDETERMINATE` | Terminal cancellation |
| 24 | `W14c-runner-failure` | `INDETERMINATE` | Runner/setup failure |
| 25 | `W15a-unknown-compat` | `INDETERMINATE` | Unknown runner/check/oracle/environment compatibility |
| 26 | `W15b-unstable` | `INDETERMINATE` | Known-unstable observation (bounded stability policy) |
| 27 | `W16-original-classification` | `BASELINE_PRESERVED` | Original unique-keyed ordering (baseline witness) |
| 28 | `W16-permuted-classification` | `BASELINE_PRESERVED` | Permuted unique-keyed subject ordering (same classification) |
| 29 | `W16-permuted-credit` | `NON_REGRESSION_CREDIT` | Permuted unique-keyed subject ordering (same relative credit) |
| 30 | `W17-pass-no-absolute` | `REFUSED:absolute_evidence_not_valid` | Relative PASS with NO valid absolute evidence (absent absolute) |
| 31 | `W17-baseline-preserved-no-absolute` | `REFUSED:absolute_evidence_not_valid` | BASELINE_PRESERVED with NO valid absolute evidence |
| 32 | `W17-regression-no-absolute` | `REFUSED:absolute_evidence_not_valid` | REGRESSION with NO valid absolute evidence |
| 33 | `W17-indeterminate-no-absolute` | `REFUSED:absolute_evidence_not_valid` | INDETERMINATE with NO valid absolute evidence |
| 34 | `W18a-absolute-varied-no-auth` | `ABSOLUTE_PASS` | Valid incumbent absolute receipt; relative authorization absent -> same absolute credit |
| 35 | `W18b-absolute-varied-wrong-claim` | `ABSOLUTE_PASS` | Valid incumbent absolute receipt; claimed relative result REGRESSION, no baseline state -> same absolute credit |
| 36 | `W18c-absolute-varied-indeterminate-pair` | `ABSOLUTE_PASS` | Valid incumbent absolute receipt; indeterminate paired observation, no authorization -> same absolute credit |
| 37 | `W19a-relative-no-authorization` | `REFUSED:missing_authorization` | Valid relative result, explicit relative authorization NOT present |
| 38 | `W19b-relative-not-committed` | `REFUSED:missing_authorization` | Valid relative result, authorization present but NOT committed |
| 39 | `W20-base-relative-credit` | `NON_REGRESSION_CREDIT` | Valid relative result + committed authorization + current epoch (credit control) |
| 40 | `W20a-stale-epoch` | `REFUSED:stale_epoch` | Valid result, stale epoch (state epoch 1 vs authorized epoch 0) |
| 41 | `W20b-wrong-role` | `REFUSED:result_not_eligible` | Valid result, baseline observation given SUBJECT role |
| 42 | `W20c-wrong-repository` | `REFUSED:binding_mismatch` | Valid result, repository identity mismatch |
| 43 | `W20d-wrong-source` | `REFUSED:binding_mismatch` | Valid result, subject source identity mismatch |
| 44 | `W20e-wrong-check` | `REFUSED:binding_mismatch` | Valid result, check/definition identity mismatch |
| 45 | `W20f-wrong-scope` | `REFUSED:binding_mismatch` | Valid result, scope policy revision mismatch |
| 46 | `W20g-wrong-task` | `REFUSED:binding_mismatch` | Valid result, task identity mismatch |
| 47 | `W20h-wrong-session` | `REFUSED:binding_mismatch` | Valid result, session identity mismatch |
| 48 | `W20i-wrong-item` | `REFUSED:binding_mismatch` | Valid result, obligation identity mismatch |
| 49 | `W20j-wrong-request` | `REFUSED:binding_mismatch` | Valid result, request revision mismatch |
| 50 | `W20k-wrong-invocation` | `REFUSED:binding_mismatch` | Valid result, invocation correlation mismatch |
| 51 | `W21a-missing-anchor` | `REFUSED:result_not_eligible` | Valid result, observation not host-anchored (missing trust anchor) |
| 52 | `W21b-insufficient-assurance` | `REFUSED:assurance_mismatch` | Valid result, provided assurance below required assurance |
| 53 | `W22a-establish` | `ADMITTED(e0,noauth)` | Authorized baseline establishment from NoBaseline |
| 54 | `W22b-replace` | `ADMITTED(e1,noauth)` | Authorized baseline replacement (fresh epoch) |
| 55 | `W22c-prior-admission-stale` | `REFUSED:stale_epoch` | Prior admission under epoch 0 after authorized replacement (epoch 1) |
| 56 | `W23a-unauthorized-establish` | `NO_BASELINE` | Unauthorized establishment attempt from NoBaseline |
| 57 | `W23b-unauthorized-replace` | `ADMITTED(e0,noauth)` | Unauthorized replacement attempt on admitted baseline |
| 58 | `W23c-candidate-pass-no-advance` | `ADMITTED(e0,noauth)` | Candidate PASS evaluation attempting to advance the baseline |
| 59 | `W23d-op-unauthorized-no-change` | `ADMITTED(e0,noauth)` | OpUnauthorized on admitted baseline |
