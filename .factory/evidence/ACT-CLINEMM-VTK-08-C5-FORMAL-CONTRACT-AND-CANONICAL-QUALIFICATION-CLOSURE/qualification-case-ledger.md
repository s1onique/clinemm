# ACT vtk-08-c5 — qualification case ledger

QUALIFICATION_SUBJECT_HEAD=f5e175575bf568e1b5078b6eb9bcbffe4fe47301
QUALIFICATION_SUBJECT_TREE=93721b7392ec559187ca85279f3d468f1e1b1f46
EVIDENCE_CLASS=SYNTHETIC_REAL/REAL_PRODUCTION_SEAM + FORMAL/STRUCTURAL (offline; NOT LIVE)

## Formal obligations T01–T08 (successor model, dafny 4.11.0)

Command: dafny verify --warn-contradictory-assumptions --warn-redundant-assumptions \
  tools/formal-verification/verification/vtk08c5.completion-admission-qualification.dfy
RESULT: exit 0 — "Dafny program verifier finished with 67 verified, 0 errors"
(logs/w1-dafny-verify-successor-model.log). No axioms, no `assume`, no disabled proof bodies,
no contradictory or redundant assumption warnings.

| ID | Theorems in the model | Status |
| --- | --- | --- |
| T01 | `T01_gate_holds_on_mandatory_outstanding`, `T01_release_excludes_mandatory`, `T01_mandatory_child_witness_holds`, `T01_reachable_hold_and_legitimate_release` | PROVED |
| T02 | `T02_missing_record_blocks`, `T02_invalid_record_not_qualifying`, `T02_wrong_subject_oracle_contract_or_dependency_blocks`, `T02_stale_external_refuses_new_qualification`, `T02_current_external_qualification_accepted`, `T02_stale_rejected_then_current_accepted_then_released`, `T02_external_change_does_not_retract_record` | PROVED |
| T03 | `T03_receipt_is_not_settlement`, `T03_settlement_is_authoritative`, `T03_unsettled_observation_holds`, `T03_foreign_settlement_clears_nothing`, `T03_unavailable_observation_holds`, `CountListProducerCoherent` | PROVED |
| T04 | `T04_both_clearing_orders_release`, `T04_clearing_one_domain_preserves_the_other`, `T04_partial_and_duplicate_settlement` | PROVED |
| T05 | `T05_nonmandatory_never_blocks`, `T05_optional_and_unrelated_do_not_invent_local_blockers`, `T05_reachable_matched_positive_commit` | PROVED |
| T06 | `T06_reregistration_does_not_clear_a_blocker`, `T06_reregistration_conserves_the_held_candidate`, `T06_stale_envelope_cannot_borrow_the_candidate`, `T06_later_legitimate_admission_remains_possible`, `T06_invalid_identity_cannot_borrow_the_candidate` | PROVED |
| T07 | `T07_reason_reachability`, `T07_each_autonomous_disjunct_blocks_independently`, `T07_precedence_is_source_order` | PROVED |
| T08 | `T08_release_conserves_domain_to_commit`, `T08_mandatory_exclusion_at_permitted_commit`, `T08_freeze_refuses_terminal_mutation_with_nonterminal_control`, `T08_mismatched_target_cannot_commit_matched_target`, `T08_honesty_barrier_alone_admits`, `T08_release_without_freeze_permits_reblocking`, `FrozenTraceConservesLedger` (inductive), `StepConservesFrozenLedger` (step frame), `TraceConservesBindingIdentity` | PROVED |

Non-vacuity: explicit constructed witness states (`Clean`, `L_RELEASED`, `L_BLOCKED`, `BothBlocked`,
`Frozen`); reachable hold and release; BOTH clearing orders reach a release; a matched positive
commit exists; the per-job disjunct blocks alone with the other three false and clearing it admits;
the freeze is shown LOAD-BEARING by `T08_release_without_freeze_permits_reblocking`.

C4 residuals closed in the model: R2 (freeze is now a transition relation; conservation proved by
induction — the C3 T08 premises are gone), R1 (correlation is an explicit source-derived relation
and the binding identity is proved invariant across every allowed transition).
