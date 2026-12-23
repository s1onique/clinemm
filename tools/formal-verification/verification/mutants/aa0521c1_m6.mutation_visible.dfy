// ACT-CLINEMM-AA-05-21-C1 — ADVERSE CONTROL M6 (F6: inspection mutates state).
// Expected disposition: REJECTED at M6_ReadOnlyConservation. If this VERIFIES,
// read-only state conservation is not enforced.
include "../aa0521c1.repository-inspection-qualification.dfy"

function ApplyInspectionM(st: RepoState, op: Operation): RepoState {
  RepoState(st.head + "!", st.indexStamp, st.worktree)
}

lemma M6_ReadOnlyConservation(st: RepoState, op: Operation)
  ensures ApplyInspectionM(st, op) == st
{ }
