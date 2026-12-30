// ACT-CLINEMM-ALM-02-C2 (W4b) — COMPILED correspondence oracle for the C2 contract.
//
// Emits the typed, keyed PREDICTIONS of the C2 contract (module Alm02C2) for
// the occurrence-qualified roster. The runtime capture (the real-seam W3
// witness child) is produced independently by its own process; the comparator
// compares the two observations and never derives one from the other.
//
// Run: dafny run --target:py tools/formal-verification/verification/alm02c2.correspondence-harness.dfy
//
// Row grammar (one physical line per key):
//   ALM02C2_ROW|<key>|<shadow>|<admitted>|<cards>|<starts>
//
// Evidence class: STRUCTURAL SEMANTIC CONSERVATION (compiled predictions only).

include "alm02c2.cwd-noop-composition.dfy"

module Alm02C2Oracle {

  import opened Alm01C1
  import opened Alm02C1
  import opened Alm02C2

  const CWD: nat := 7
  const OTHER: nat := 9
  const OWNER: nat := 1
  const DIGEST: nat := 42
  const GEN: nat := 2

  function ShadowName(k: ShadowKind): string {
    if k == Allow then "allow" else if k == Ask then "ask" else "deny"
  }

  function NatStr(n: nat): string {
    if n == 0 then "0" else "1"
  }

  // Case inputs (composition projections) for the E roster.
  function NoCdUnbound(): Comp { Comp([], true, false) }
  function UnboundLsComp(cwd: nat, other: nat): Comp { Comp([CompCd(other)], true, false) }
  function HardFloorFacts(): Facts {
    Facts(Ask, HardFloorRisk, NoClass, true, true, true, true, true, true, true, true, true)
  }

  function Row(key: string, s: Sess, f: Facts, owner: nat, capDigest: nat, tokenGen: nat): string {
    "ALM02C2_ROW|" + key + "|" + ShadowName(f.shadowKind) + "|" +
      (if AdmitC1(s, f, owner, capDigest, tokenGen) then "true" else "false") + "|" +
      NatStr(Cards(s, f, owner, capDigest, tokenGen)) + "|" +
      NatStr(Starts(s, f, owner, capDigest, tokenGen))
  }

  method Main() {
    var s := PromotedSession(OWNER, DIGEST);
    // --- repaired avoidable shapes: zero cards, objective reached ---------
    print Row("F01.semicolon", s, FactsC2(CwdPwdComp(CWD), CWD), OWNER, DIGEST, GEN), "\n";
    print Row("F01b.andand", s, FactsC2(CwdPwdComp(CWD), CWD), OWNER, DIGEST, GEN), "\n";
    print Row("F07b.root-exact", s, FactsC2(CwdLsComp(CWD), CWD), OWNER, DIGEST, GEN), "\n";
    // --- protected shapes: unresolved operand / foreign dir / glob --------
    print Row("F07.exact", s, FactsC2(UnboundLsComp(CWD, CWD), CWD), OWNER, DIGEST, GEN), "\n";
    print Row("F07g.glob", s, FactsC2(UnboundLsComp(CWD, OTHER), CWD), OWNER, DIGEST, GEN), "\n";
    print Row("F03", s, FactsC2(NoCdUnbound(), CWD), OWNER, DIGEST, GEN), "\n";
    print Row("F04", s, FactsC2(UnboundLsComp(CWD, OTHER), CWD), OWNER, DIGEST, GEN), "\n";
    print Row("F06", s, FactsC2(UnboundLsComp(CWD, CWD), CWD), OWNER, DIGEST, GEN), "\n";
    // --- hard floor conserved --------------------------------------------
    print Row("F05", s, HardFloorFacts(), OWNER, DIGEST, GEN), "\n";
  }
}
