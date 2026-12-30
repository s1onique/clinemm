# ACT-CLINEMM-ALM-02-C4 — W4 executable correspondence receipt

Runner: tools/formal-verification/verification/alm02c4.correspondence-runner.ts
(committed 88acf2ea…; control-guard repair committed 41200cbbc01ba5c43555438feb34adf5ea80f471,
tree 9e97ab0fa6a59978023737f366ff9c13afda5f0b — the qualifying run below is on 41200cbb).

## Children and subject binding

- Subject: HEAD 41200cbbc01ba5c43555438feb34adf5ea80f471, tree 9e97ab0fa6a59978023737f366ff9c13afda5f0b;
  14 load-bearing members resolved to committed Git blobs with worktree-readback equality
  (subjectBound true).
- E child: COMPILED C2 oracle `dafny run --target:py alm02c2.correspondence-harness.dfy`
  (invocation id, argv, cwd, exit, signal, timeout, stdout sha256, line count recorded).
- V child: COMPILED verified C4 relation (`dafny run --target:py <generated trace.dfy>`),
  generated only from the admitted rows, input sha256 recorded.
- E roster reconciliation: 8 autonomous exact keys compared field-by-field
  (shadow/admitted/cards/starts). F07.exact is reconciled explicitly: the oracle predicts
  0 autonomous starts while the observed start is 1 through operator approval; the runner
  requires explicitApprovals>=1 and the compiled relation's human=true, never equating the
  autonomous prediction with the actual start.

## Normal run

normal ok=true, cause=null, 24 checks passed (16 parent rows + 3 declared extra controls,
T roster exact, identity/policy binding, typed-projection fidelity, E oracle match,
V relation total with TraceInBound=true and observed=permitted=8).

## Sensitivity controls through the SAME runner (12/12 rejected by intended cause)

| control | intended cause | actual |
| --- | --- | --- |
| X01_decline_forged_start | compiled V within-bound | V_within_bound:C3-AP2.decline |
| X02_string_count | T type | T_type |
| X03_duplicate_decoded_key | decoded duplicate key | T_duplicate_or_decode |
| X04_extra_oracle_row | E roster | E_extra_oracle_row |
| C4_wrong_projected_prepare_count | projection fidelity | T_projection_fidelity |
| C4_synthetic_reserve_true | projection fidelity | T_projection_fidelity |
| C4_subject_blob_drift | subject/blob binding | subject_blob_drift |
| C4_child_substitution | child argv | child_substitution |
| C4_child_nonzero | child receipt | child_receipt_invalid |
| C4_child_partial_emission | V totality | V_missing_or_extra_relation_row |
| C4_foreign_owner_approval | occurrence identity | T_occurrence_identity |
| C4_missing_learn_reserve | compiled V within-bound | V_within_bound:C4-EX2.learn-reserve-refused |

Corroborating compiled relation negatives (W2, separate script): 7/7 rejected by the compiled
evaluator (compiled-relation-controls.json).

Two control guards were REPAIRED after the first run honestly failed them:
- X03: the decoded-key scanner did not decode \uXXXX escapes (survived → fixed, re-run rejects).
- C4_synthetic_reserve_true: the typed override was re-derived by projection (survived → the
  override now applies to the projected typed input; re-run rejects).

## Honest residual (not claimed as executed)

Not separately executed in this run: the predeclared input-digest-drift, output-digest-tamper
and stale-invocation receipt controls; single-guard ablations of the new guards; and the
ten C2 / seven C3 structural controls beyond X01–X04 (the decoded-key, approval, roster and
type guard families are conserved by the unchanged frozen C3 comparator bytes and were
demonstrated on this runner's path via X02/X03/X04/C4_foreign_owner_approval).
