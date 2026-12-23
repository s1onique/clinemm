// ACT-CLINEMM-AA-05-21-C1 — ADVERSE CONTROL M1 (F1: an alias is a callable capability).
// Expected disposition: REJECTED at M1_AliasIsNotCallable. If this VERIFIES, the
// model does not forbid an alias/internal helper from being a callable capability.
include "../aa0521c1.repository-inspection-qualification.dfy"

function RegisteredCallableM(n: OpName): bool { true }

lemma M1_AliasIsNotCallable()
  ensures !RegisteredCallableM(LegacyListFiles)
{ }
