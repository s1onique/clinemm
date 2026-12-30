// ACT-CLINEMM-ALM-02-C3 (W4) — COMPILED relation harness for the C3 approval relation.
//
// Emits the C3 model PREDICTIONS for the observed C3 occurrences. The runtime
// observation is produced independently by the real-seam witness child; this
// harness never derives its rows from the observed rows.
//
// Run: dafny run --target:py tools/formal-verification/verification/alm02c3.correspondence-harness.dfy
//
// Row grammar: ALM02C3_ROW|<key>|<interactions>|<explicitApprovals>|<starts>|<cards>

include "alm02c3.approval-relation.dfy"


  function NatStr(n: nat): string {
    if n == 0 then "0" else if n == 1 then "1" else if n == 2 then "2" else "9"
  }

  function Row(key: string, o: Occurrence): string {
    "ALM02C3_ROW|" + key + "|" + NatStr(Interactions([o])) + "|" +
      NatStr(ExplicitApprovals([o])) + "|" + NatStr(PermittedStarts(o)) + "|" +
      NatStr(CardOf(o))
  }

  // The observed C3 occurrences, projected onto the model's typed inputs:
  //   card      — a real ask:command card was published (observed cards == 1)
  //   outcome   — the operator's resolution (observed explicitApprovals / tagged resolution)
  //   prepares  — the receiving boundary prepared (observed prepares >= 1)
  //   ordinaryAllow — independently authorized ordinary ALLOW/Learn (false: carded ASK)
  //   learnOn   — global Learn ON in the seam (observed decisionSource/seam state)
  //   reserved  — the record-before-suppression reservation is present
  function AP1Approve(): Occurrence { Occurrence(true, Approved, 1, false, true, true) }
  function AP2Decline(): Occurrence { Occurrence(true, Declined, 1, false, true, true) }
  function AP3Foreign(): Occurrence { Occurrence(true, ForeignIdentity, 1, false, true, true) }

  method Main() {
    print Row("C3-AP1.approve", AP1Approve()), "\n";
    print Row("C3-AP2.decline", AP2Decline()), "\n";
    print Row("C3-AP3.foreign", AP3Foreign()), "\n";
  }
