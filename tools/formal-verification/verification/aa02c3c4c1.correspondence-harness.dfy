// ACT-CLINEMM-AA-02-C3-C4-C1-REFUSAL-DIAGNOSTIC-AND-COMPOSED-LIFECYCLE-CLOSURE-01
//
// EXECUTABLE CORRESPONDENCE HARNESS (executes the verified successor model).
// PROVES NOTHING. Emits PRODUCED diagnostic-attribution rows that the
// production correspondence test compares against the REAL seam classifier.
include "aa02c3c4c1.diagnostic-lifecycle.dfy"

function BoolName(b: bool): string { if b then "true" else "false" }

function LeafList(ls: seq<LeafClass>): string
{
  if |ls| == 0 then "" else
    LeafName(ls[0]) + (if |ls| == 1 then "" else "," + LeafList(ls[1..]))
}

function CwdCode(c: CwdClass): string
{
  match c
  case NoCdTransition => "no-cd"
  case SingleAndChain => "single-and"
  case NotSingleAndChain => "not-single-and"
}

method EmitDiagRow(id: string, ev: Evidence) {
  var cs := ClassifyOpaqueRefusal(ev);
  print "AA02C3C4C1_DIAG|", id,
    "|parserComplete=", BoolName(ev.parserComplete),
    "|pathOk=", BoolName(ev.pathAuthorityOk),
    "|cwd=", CwdCode(ev.cwd),
    "|hasR0=", BoolName(ev.hasR0PathBearingLeaf),
    "|leaves=", LeafList(ev.leaves),
    "|classes=";
  var first := true;
  if CPathUnbound in cs { print "path-authority-unbound"; first := false; }
  if CLeafRefusal in cs {
    if first { first := false; } else { print "+"; }
    print "composition-leaf-refusal";
  }
  if CCwdIneligible in cs {
    if first { first := false; } else { print "+"; }
    print "cwd-composition-ineligible";
  }
  if CIndeterminate in cs {
    if first { first := false; } else { print "+"; }
    print "indeterminate-unknown";
  }
  print "\n";
}

method Main() {
  EmitDiagRow("I2_REDIRECT",
    Evidence(true, true, [LeafRedirectNonNeutral, LeafSafeRule], SingleAndChain, false));
  EmitDiagRow("I1_AGGREGATE",
    Evidence(true, true, [LeafRedirectNonNeutral, LeafSafeRule], NotSingleAndChain, true));
  EmitDiagRow("I1_MULTISTMT",
    Evidence(true, true, [LeafSafeRule, LeafSafeRule], NotSingleAndChain, true));
  EmitDiagRow("PATH_UNBOUND",
    Evidence(true, false, [LeafRedirectNonNeutral, LeafSafeRule], SingleAndChain, false));
  EmitDiagRow("PARSER_INCOMPLETE",
    Evidence(false, true, [LeafNoRuleMatch], NoCdTransition, false));
  EmitDiagRow("PROMOTABLE",
    Evidence(true, true, [LeafSafeRule], SingleAndChain, true));
}
