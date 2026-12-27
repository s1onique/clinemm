// ACT-CLINEMM-AA-05-33-C2 -- W3/R6 COMPILED CORRESPONDENCE ORACLE HARNESS, F1.
//
// ADDITIVE qualification-only harness. Emits one `AA0533C2_W4|<key>|...` line
// per MODEL-DERIVED row, computed by the frozen `Compose` relation of
// aa02c3c4 from a DECLARED premise. No observed value is copied here.
// Panel keys: P01..P05. Modeled fields: decision, source.

include "aa02c3c4.residual-opaque-authority.dfy"

method EmitF1(key: string, o: Outcome) {
  print "AA0533C2_W4|", key,
    "|decision=", DecisionName(o.decision),
    "|source=", SourceName(o.source), "\n";
}

method Main() {
  // P01: opaque rendered leaf -> not structured-promotable -> ASK (opaque).
  var reqP01 := Request(true, true, false,
    Evidence(true, true, [LeafRenderedOpaque], NoCdTransition, false), "inert");
  // P02: unbound path authority plus a refusing composition leaf.
  var reqP02 := Request(true, true, false,
    Evidence(true, false, [LeafWrapper], NoCdTransition, false), "inert");
  // P03: unbound path authority alone (leaves otherwise authorized).
  var reqP03 := Request(true, true, false,
    Evidence(true, false, [LeafNoRuleMatch], NoCdTransition, false), "inert");
  // P04 / P05: ineligible cd-composition carrying an R0 path-bearing leaf.
  var reqP04 := Request(true, true, false,
    Evidence(true, true, [LeafNoRuleMatch], NotSingleAndChain, true), "inert");
  var reqP05 := Request(true, true, false,
    Evidence(true, true, [LeafNoRuleMatch], NotSingleAndChain, true), "inert");
  EmitF1("P01", Compose(reqP01));
  EmitF1("P02", Compose(reqP02));
  EmitF1("P03", Compose(reqP03));
  EmitF1("P04", Compose(reqP04));
  EmitF1("P05", Compose(reqP05));
}
