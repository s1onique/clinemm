// ACT-CLINEMM-AA-05-33-C2 -- W3/R6 COMPILED CORRESPONDENCE ORACLE HARNESS, F2.
//
// ADDITIVE qualification-only harness. Emits one `AA0533C2_W4|<key>|...` line
// per MODEL-DERIVED row, computed by the frozen `ReceivingEffect` relation of
// aa0532c4c3 (its admission predicate is the frozen `MayDispatch`) from a
// DECLARED premise. No observed value is copied here.
// Panel keys: A01, A02, A03, A04, A05_BLOCKED_PREPARE, A06.
// Modeled fields: attempts, starts.

include "aa0532c4c3.w02-receiving-projection.dfy"

method EmitF2(key: string, e: AA0532C4C2W02.Effect) {
  print "AA0533C2_W4|", key,
    "|attempts=", e.attempts,
    "|starts=", e.starts, "\n";
}

method Main() {
  // A01: pending approval request.
  EmitF2("A01", AA0532C4C3W02Receiving.ReceivingEffect("req-a01",
    AA0532C4C2W02.RespPending("req-a01"), false, true));
  // A02: denied / refused request.
  EmitF2("A02", AA0532C4C3W02Receiving.ReceivingEffect("req-a02",
    AA0532C4C2W02.RespDenied("req-a02"), false, true));
  // A03: foreign (unmatched) approval response.
  EmitF2("A03", AA0532C4C3W02Receiving.ReceivingEffect("req-a03",
    AA0532C4C2W02.RespApproved("req-a03-foreign"), false, true));
  // A04: matched approval, receiving prerequisite succeeds.
  EmitF2("A04", AA0532C4C3W02Receiving.ReceivingEffect("req-a04",
    AA0532C4C2W02.RespApproved("req-a04"), false, true));
  // A05_BLOCKED_PREPARE: matched approval, prepare requirement fails.
  EmitF2("A05_BLOCKED_PREPARE", AA0532C4C3W02Receiving.ReceivingEffect("req-a05",
    AA0532C4C2W02.RespApproved("req-a05"), false, false));
  // A06: NEW distinct invocation after a prior settlement -> pending again.
  EmitF2("A06", AA0532C4C3W02Receiving.ReceivingEffect("req-a06-second",
    AA0532C4C2W02.RespPending("req-a06-second"), false, true));
}
