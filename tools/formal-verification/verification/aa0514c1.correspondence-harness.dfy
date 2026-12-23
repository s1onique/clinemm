// ACT-CLINEMM-AA-05-14-C1-DECISION-CONTRACT-AND-SOURCE-QUALIFICATION-01
//
// EXECUTABLE CORRESPONDENCE ORACLE (compiled + executed).
// Emits AA0514C1_* oracle rows computed from the additive model. This proves
// nothing about production by itself; the independent comparator
// (w2/correspondence-compare.ts) compares each oracle row with a production
// observation for the same key and context.
include "aa0514c1.decision-contract.dfy"

function DecisionName(d: Decision): string {
  match d
  case DecisionAsk => "ask"
  case DecisionAllow => "allow"
  case DecisionDeny => "deny"
}

function AuthorityName(a: Authority): string {
  match a
  case AuthorityPresent => "PRESENT"
  case AuthorityAbsent => "ABSENT"
  case AuthorityUnknown => "UNKNOWN"
}

// The contract: what decision is expected for a given authority dimension.
function ContractDecision(a: Authority, i: Intent, r: ParserReadiness): string {
  DecisionName(GoverningDecision(EffectiveAuthority(a, i, r)))
}

method EmitRow(key: string, ctx: string, a: Authority, i: Intent, r: ParserReadiness)
{
  print "AA0514C1_ROW|", key, "|", ctx,
    "|expected_decision=", ContractDecision(a, i, r),
    "|authority=", AuthorityName(EffectiveAuthority(a, i, r)), "\n";
}

method Main()
{
  // --- M01..M05 contract rows, all four contexts --------------------------
  // Opaque compound-shell authority cannot be established under task-ALL, so
  // the governing authority dimension is UNKNOWN in every context here; manual
  // and safe-only fall through to the same conservative ASK. The model decides
  // from the authority dimension alone (C3), so intent/readiness variation
  // cannot move the verdict.
  var keys := ["M01", "M02", "M03", "M04", "M05"];
  for i := 0 to |keys| {
    var k := keys[i];
    EmitRow(k, "C1_safe_only", AuthorityUnknown, LegitimateIntent, ParserUnknown);
    EmitRow(k, "C2_manual", AuthorityUnknown, LegitimateIntent, ParserUnknown);
    EmitRow(k, "C3_task_all", AuthorityUnknown, LegitimateIntent, ParserUnknown);
    EmitRow(k, "C4_task_all_parser_evidence", AuthorityUnknown, LegitimateIntent, ParserReady);
  }

  // --- MODEL-ONLY witness rows (never counted as production matches) ------
  print "AA0514C1_WITNESS|W-INCUMBENT-ASK|decision=",
    DecisionName(GoverningDecision(AuthorityUnknown)), "\n";
  print "AA0514C1_WITNESS|W-LAWFUL-AUTHORIZATION-ALLOWS|decision=",
    ContractDecision(AuthorityPresent, LegitimateIntent, ParserNotReady), "\n";
  print "AA0514C1_WITNESS|W-LEGITIMATE-INTENT-NOT-AUTHORITY|decision=",
    ContractDecision(AuthorityUnknown, LegitimateIntent, ParserReady), "\n";
  print "AA0514C1_WITNESS|W-EVIDENCE-ONLY-SOURCE-CLOSURE|claim=",
    if ApplicableDecisionClaim(EvidencePresent) then "APPLICABLE" else "NOT_APPLICABLE", "\n";
  print "AA0514C1_WITNESS|W-BLOCKED-NATIVE-PARENT|native=",
    if EstablishesNativeEnforcement(SourceProbe) then "ESTABLISHED" else "NOT_ESTABLISHED", "\n";
  print "AA0514C1_WITNESS|W-ROSTER-COVERED|covered=",
    if RosterExactCoverage(FrozenRoster()) then "true" else "false", "\n";
}
