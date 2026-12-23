// ACT-CLINEMM-AA-05-21-C1 — ADVERSE CONTROL M5 (F5: unavailable facts hidden).
// Expected disposition: REJECTED at M5_UnavailableYieldsPartial. If this VERIFIES,
// unavailable custody facts could be reported as a complete result.
include "../aa0521c1.repository-inspection-qualification.dfy"

function CustodyStatusOfM(c: Custody): CustodyStatus { CustodyComplete }

lemma M5_UnavailableYieldsPartial()
  ensures CustodyStatusOfM(Custody({"head"}, {"stashCount"}, {})) == CustodyPartial
{ }
