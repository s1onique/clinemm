// ACT-CLINEMM-VCC-04A — EXECUTABLE CORRESPONDENCE HARNESS.
//
// This file PROVES NOTHING. It EXECUTES the verified reclamation kernel in
// `vcc04a.reclamation-kernel.dfy` over a finite protective-pattern domain and
// prints one line per case in the incumbent `inputs|outputs` form, so the
// production-side driver can be compared case-key by case-key.
//
// The functions it executes (`Reclaim`, `SelectFirstUnprotected`, `DeleteAt`)
// are the SAME functions the kernel lemmas constrain — the executed reference is
// therefore the verified reference, not a second model.
//
// THE OBSERVABLE OUTPUT IS DELIBERATELY COARSE. It reports the DISPOSITION
// (`reclaim` vs `none`), the selected INDEX, the resulting store LENGTH and the
// protected-identity conservation. Index and disposition are model-side facts;
// the production comparison can only observe disposition, count and
// conservation, and the evidence record states that boundary explicitly.
//
// Run with:
//   dafny run --no-verify tools/formal-verification/verification/harness_vcc04a_correspondence.dfy

include "vcc04a.reclamation-kernel.dfy"

/** Render a protection pattern as a stable case key: `p` = protected. */
function PatternName(r: seq<Receipt>): string {
  if |r| == 0 then "e" else
    (if r[0].isProtected then "p" else "u") + PatternName(r[1..])
}

/** n copies of one identity-protected receipt, with distinct ids. */
function Fill(n: nat, protectedFlag: bool, prefix: string): seq<Receipt>
  decreases n
{
  if n == 0 then [] else [Receipt(prefix + "x", protectedFlag)] + Fill(n - 1, protectedFlag, prefix + "x")
}

/** Execute ONE case and emit its correspondence line. */
method PrintCase(caseId: string, r: seq<Receipt>, disposed: bool) {
  var s := State(r, [], disposed);
  var k := Reclaim(s);
  if !disposed {
    SelectBound(r, 0);
    assert -1 <= k < |r|;
  }
  var selected := if k < 0 then "none" else r[k].jobId;
  var disposition := if k < 0 then "none" else "reclaim";
  var afterLen := if k < 0 then |r| else |r| - 1;
  // Protected-identity conservation: every protected identity must survive.
  var protectedConserved := true;
  if k >= 0 {
    var after := DeleteAt(r, k);
    var j := 0;
    while j < |r|
      invariant 0 <= j <= |r|
    {
      if r[j].isProtected {
        var found := false;
        var m := 0;
        while m < afterLen
          invariant 0 <= m <= afterLen
        {
          if after[m].jobId == r[j].jobId { found := true; }
          m := m + 1;
        }
        if !found { protectedConserved := false; }
      }
      j := j + 1;
    }
  }
  print caseId, "|", disposition, ",", selected, ",", afterLen, ",", protectedConserved, "\n";
}

method Main() {
  // ---- A: the small discriminating domain (ordering / safety / completeness)
  PrintCase("A-empty", [], false);
  PrintCase("A-singleU", [Receipt("a", false)], false);
  PrintCase("A-singleP", [Receipt("a", true)], false);
  PrintCase("A-firstEligible", [Receipt("a", false), Receipt("b", true), Receipt("c", true)], false);
  PrintCase("A-lastEligible", [Receipt("a", true), Receipt("b", true), Receipt("c", false)], false);
  PrintCase("A-middleEligible", [Receipt("a", true), Receipt("b", false), Receipt("c", true)], false);
  PrintCase("A-allProtected", [Receipt("a", true), Receipt("b", true), Receipt("c", true)], false);
  PrintCase("A-allEligible", [Receipt("a", false), Receipt("b", false), Receipt("c", false)], false);
  PrintCase("A-mixed", [Receipt("a", true), Receipt("b", false), Receipt("c", false), Receipt("d", true)], false);
  PrintCase("A-disposed", [Receipt("a", false), Receipt("b", true), Receipt("c", true)], true);

  // ---- B: the PRODUCTION LIMIT (MAX_PRIMARY = 128) shapes ----------------
  // Saturation at the real capacity is not reachable from the small domain, and
  // a small-domain enumeration cannot cover the real bound.
  PrintCase("B-allEligible128", Fill(MAX_PRIMARY, false, "b"), false);
  PrintCase("B-allProtected128", Fill(MAX_PRIMARY, true, "b"), false);
  PrintCase("B-firstEligible128",
    [Receipt("b0", false)] + Fill(MAX_PRIMARY - 1, true, "b"), false);
  PrintCase("B-lastEligible128",
    Fill(MAX_PRIMARY - 1, true, "b") + [Receipt("bz", false)], false);
  PrintCase("B-oneEligible128",
    [Receipt("b0", true)] + [Receipt("b1", false)] + Fill(MAX_PRIMARY - 2, true, "b"), false);
}

