// ACT-CLINEMM-HAA-02-08 — ADVERSE CONTROL M06 (LEGACY COMPATIBILITY).
//
// Expected disposition: REJECTED at M06_LegacyNotUpgraded. The mutation silently
// UPGRADES a legacy observation (HAA-02-07, no admission discriminator) into a
// recorded admission. If this control VERIFIES, older indistinguishable records
// are misreported and qualification fails.
//
// Proves nothing. It exists to be REJECTED.
include "../haa0208.admission-evidence-contract.dfy"

// THE MUTATION: a legacy observation counts as a positive admission.
ghost function ClassifyDecisionM(rs: seq<EvidenceRecord>): DecisionClass {
  var posA := HasPositiveDecision(rs, ClaimAdmission)
    || HasPositiveDecision(rs, ClaimLegacyObservation);
  var posD := HasPositiveDecision(rs, ClaimDenial);
  if (posA && posD) then DecisionConflicting
  else if posA then DecisionRecordedAdmission
  else if posD then DecisionRecordedDenial
  else DecisionNotRecorded
}

// The required property: a legacy observation stays unclassified, not upgraded.
lemma M06_LegacyNotUpgraded()
  ensures ClassifyDecisionM([R_Legacy()]) == DecisionNotRecorded
{ }
