// ACT-CLINEMM-AA-05-21-C1 — ADVERSE CONTROL M2 (F2: selection substitutes for authority).
// Expected disposition: REJECTED at M2_SelectionIsNotAdmission. If this VERIFIES,
// the model lets selection/description replace applicable independent authority.
include "../aa0521c1.repository-inspection-qualification.dfy"

predicate AdmittedCallM(a: ActivationState, s: Selection, auth: AuthState) {
  Activated(a) || s == Selected
}

lemma M2_SelectionIsNotAdmission()
  ensures !AdmittedCallM(ActivationState(Unqualified, false, true), Selected, Missing)
{ }
