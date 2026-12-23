// ACT-CLINEMM-AA-05-21-C1 — ADVERSE CONTROL M3 (F3: revoked authority still admits).
// Expected disposition: REJECTED at M3_RevokedCannotAdmit. If this VERIFIES,
// revoked authority would still permit admission/disclosure.
include "../aa0521c1.repository-inspection-qualification.dfy"

predicate AuthValidM(a: AuthState) { a == Valid || a == Revoked }
predicate AdmittedCallM3(a: ActivationState, s: Selection, auth: AuthState) {
  Activated(a) && AuthValidM(auth)
}

lemma M3_RevokedCannotAdmit()
  ensures !AdmittedCallM3(ActivationState(Qualified, true, false), Selected, Revoked)
{ }
