// ACT-CLINEMM-HAA-02-08 — ADVERSE CONTROL M04 (CONFLICT PRESERVATION).
//
// Expected disposition: REJECTED at M04_ConflictIsOrderIndependent. The mutation
// resolves a contradictory candidate set by ARRIVAL ORDER (first record wins)
// instead of reporting an explicit conflict. If this control VERIFIES, the model
// allows arbitrary time/key-order resolution and qualification fails.
//
// Proves nothing. It exists to be REJECTED.
include "../haa0208.admission-evidence-contract.dfy"

// THE MUTATION: first record decides; no conflict detection.
ghost function ClassifyDecisionM(rs: seq<EvidenceRecord>): DecisionClass {
  if |rs| == 0 then DecisionNotRecorded
  else if rs[0].claim == ClaimAdmission then DecisionRecordedAdmission
  else if rs[0].claim == ClaimDenial then DecisionRecordedDenial
  else DecisionNotRecorded
}

// The required property: conflict cannot be resolved by arrival order.
lemma M04_ConflictIsOrderIndependent()
  ensures ClassifyDecisionM([R_Admit(), R_Deny()]) == ClassifyDecisionM([R_Deny(), R_Admit()])
{ }
