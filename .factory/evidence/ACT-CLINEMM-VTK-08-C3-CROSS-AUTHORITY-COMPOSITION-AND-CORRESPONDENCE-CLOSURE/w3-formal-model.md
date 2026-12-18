# VTK-08-C3 — W3 corrected formal model (verified)

ACT_ID=ACT-CLINEMM-VTK-08-C3-CROSS-AUTHORITY-COMPOSITION-AND-CORRESPONDENCE-CLOSURE
Subject: HEAD abdea57bef8b8e1bd8f3975eacd68e936ad3d2b7, tree
ebbaf457000f5e488510e04251818c478af96702

Model: `tools/formal-verification/verification/vtk08c3.cross-authority-composition.dfy`
(C1 `vtk08c1.terminal-success-admission.dfy` and C2
`vtk08c2.mandatory-work-authority.dfy` preserved immutable.)

Command (cwd tools/formal-verification/verification):
`dafny verify vtk08c3.cross-authority-composition.dfy`
Result: **Dafny program verifier finished with 72 verified, 0 errors**.
Raw log: `logs/c3-model-verify.log`.
No `assume`, no axiom, no bodyless trust, no skipped verification, no timeout.

## C2 corrections addressed

| C2 issue | C3 modelling |
| --- | --- |
| P0 omitted outstandingAutonomousWork | `Autonomous` carries all 4 source disjuncts; `AutonomousOutstanding` = OR; T07_autonomous_* each independently holds |
| P1 observation guard duplicated into TWL by fiat | observation state at BOTH actual authorities, modelled independently: `Upstream.obs*` (terminal-ledger gate) and `Downstream.obs*` (deferred barrier) |
| P0 Admission conflated snapshots | two distinct snapshot types `Upstream`(s_u) and `Downstream`(s_d), linked by `Handoff`(k_u,k_d) + source freeze conservation (`ComposedCommit`) |
| P1 M vs Q ambiguous | M = kernel required set; Q = per-obligation current evidence; `B_TWL = M \ Q` |
| P1 count/list | `HeldObs` = count>0 OR unavailable OR list non-empty (T03 count-only/list-only/unavailable each hold) |

## T01–T08 status (all proved)

- T01 genuine mandatory work holds the upstream gate; release excludes it;
  reachable hold + eligible control (`T01_*`).
- T02 qualification validity: wrong subject / wrong oracle / stale contract
  cannot qualify; current evidence qualifies (`T02_*`).
- T03 observation settlement vs receipt; count/list/unavailable guard;
  conservation (`T03_*`).
- T04 blocker-domain independence; settlement/clearing preserves the other
  domain (`T04_*`).
- T05 optional/unrelated ignored; success reachable (`T05_*`).
- T06 candidate identity preserved on re-registration; invalid candidate
  rejected; later authorize admits (`T06_*`).
- T07 precedence and nonsuccess; autonomous-work disjuncts; Elm hold/failure;
  containment revalidation at commit; admission implies zero count + empty list
  (`T07_*`).
- T08 bounded cross-time composition: `T08_cross_time_commit_safe`,
  `T08_freeze_conserves_B_TWL`, `T08_barrier_alone_does_not_exclude_mandatory`
  (honesty), `T08_conditional_composition`, `T08_sufficiency`, both clearing
  orders (`T08_*`). Premises: release + correlation + freeze conservation +
  CommitSuccess — discharged at source (freeze: Transition.elm) and at the A05
  real-seam witness.

## Explicit limits

- Abstract model; premises are discharged by source + A05, not by the model.
- Deferred path only; immediate `turn_complete` path classified separately.
- Cross-time premise is the SOURCE freeze invariant; if the ledger were not
  frozen after release the theorem would be conditional.
