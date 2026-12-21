// ACT-CLINEMM-AA-02-C3-C4-RESIDUAL-OPAQUE-AUTHORITY-QUALIFICATION-01
//
// EXECUTABLE CORRESPONDENCE HARNESS (executes the verified model).
//
// This file PROVES NOTHING. It compiles and EXECUTES the verified model's own
// `Compose` / `AggregateBatch` / `AggregateSource` / `Admissions` /
// `ContainmentObligations` / `PublishedCards` / `DistinctWaits` over explicit
// evidence rosters, so every emitted row is a PRODUCED model value.
//
// Translation route (verification ENABLED, never --no-verify):
//   dafny translate js --include-runtime \
//     tools/formal-verification/verification/aa02c3c4.correspondence-harness.dfy \
//     -o <clean-disposable-dir>/aa02c3c4witness
//   bun <clean-disposable-dir>/aa02c3c4witness.js
include "aa02c3c4.residual-opaque-authority.dfy"

function BoolName(b: bool): string { if b then "true" else "false" }

function CwdCode(c: CwdClass): string
{
  match c
  case NoCdTransition => "no-cd"
  case SingleAndChain => "single-and"
  case NotSingleAndChain => "not-single-and"
}

function LeafList(ls: seq<LeafClass>): string
{
  if |ls| == 0 then "" else
    LeafName(ls[0]) + (if |ls| == 1 then "" else "," + LeafList(ls[1..]))
}

method EmitReqRow(id: string, r: Request) {
  var o := Compose(r);
  print "AA02C3C4_REQ|", id,
    "|kind=", DecisionName(o.decision),
    "|source=", SourceName(o.source),
    "|parserComplete=", BoolName(r.ev.parserComplete),
    "|pathAuthorityOk=", BoolName(r.ev.pathAuthorityOk),
    "|cwd=", CwdCode(r.ev.cwd),
    "|hasR0=", BoolName(r.ev.hasR0PathBearingLeaf),
    "|leaves=", LeafList(r.ev.leaves),
    "|opaque=", BoolName(r.opaqueRendering),
    "|modeAll=", BoolName(r.modeAll),
    "|mandatoryContainment=", BoolName(r.mandatoryContainment),
    "\n";
}

method EmitBatchRow(id: string, ms: seq<Member>) {
  print "AA02C3C4_BATCH|", id,
    "|kind=", DecisionName(AggregateBatch(ms)),
    "|source=", SourceName(AggregateSource(ms)),
    "\n";
}

method EmitLifeRow(id: string, r: Request, g: Grant, operatorAuthorized: bool) {
  var o := Compose(r);
  var adm := Admissions(o, g, operatorAuthorized);
  print "AA02C3C4_LIFE|", id,
    "|kind=", DecisionName(o.decision),
    "|source=", SourceName(o.source),
    "|operatorAuthorized=", BoolName(operatorAuthorized),
    "|grantLive=", BoolName(g.live),
    "|ownerBound=", BoolName(g.ownerBound),
    "|admitted=", adm,
    "|containment=", ContainmentObligations(r, adm),
    "|published=", PublishedCards(o),
    "|distinctWaits=", DistinctWaits(o),
    "\n";
}

function Req(modeAll: bool, isOpaque: bool, containment: bool, parserComplete: bool,
             pathOk: bool, leaves: seq<LeafClass>, cwd: CwdClass, hasR0: bool): Request
{
  Request(modeAll, isOpaque, containment,
    Evidence(parserComplete, pathOk, leaves, cwd, hasR0), "aa-02-c2")
}

method Main() {
  // --- REQ rows (single-occurrence decisions) --------------------------------
  // I2 member[0] shape: `cd <ws>/evidence && shasum -a 256 -c SHA256SUMS 2>&1 | tail -15`
  EmitReqRow("I2_REDIRECT_EXACT",
    Req(true, true, true, true, true, [LeafRedirectNonNeutral, LeafSafeRule], SingleAndChain, false));
  // ablation: the same leaf without the non-neutral redirect
  EmitReqRow("I2_NO_REDIRECT",
    Req(true, true, true, true, true, [LeafNoRuleMatch, LeafSafeRule], SingleAndChain, false));
  // I1 member[1] shape: `cd <ws> && ls ... 2>/dev/null | head; echo; ls | grep`
  EmitReqRow("I1_MULTISTMT_EXACT",
    Req(true, true, true, true, true, [LeafSafeRule, LeafSafeRule], NotSingleAndChain, true));
  // ablation: single && chain with the same cd transition and R0 leaves
  EmitReqRow("I1_SINGLE_AND_CHAIN",
    Req(true, true, true, true, true, [LeafSafeRule, LeafSafeRule], SingleAndChain, true));
  // I1 member[2]/[3] shape: no cd composition problem, all leaves authorized
  EmitReqRow("I1_PROMOTED_MEMBER",
    Req(true, true, true, true, true, [LeafSafeRule, LeafNoRuleMatch], SingleAndChain, true));
  // conservative negatives
  EmitReqRow("HARD_FLOOR",
    Req(true, true, true, true, true, [LeafHardFloor], NoCdTransition, false));
  EmitReqRow("MANUAL_MODE",
    Req(false, true, true, true, true, [LeafSafeRule], NoCdTransition, false));
  EmitReqRow("ALL_NON_OPAQUE",
    Req(true, false, true, true, true, [LeafSafeRule], NoCdTransition, false));
  EmitReqRow("PARSE_INCOMPLETE",
    Req(true, true, true, false, true, [LeafNoRuleMatch], NoCdTransition, false));
  EmitReqRow("WRAPPER",
    Req(true, true, true, true, true, [LeafWrapper], NoCdTransition, false));

  // --- BATCH rows (incident batches + composition negatives) -----------------
  EmitBatchRow("I1_BATCH",
    [Member(Compose(Req(true, true, true, true, true, [LeafRedirectNonNeutral, LeafSafeRule], NotSingleAndChain, true))),
     Member(Compose(Req(true, true, true, true, true, [LeafSafeRule], NotSingleAndChain, true))),
     Member(Compose(Req(true, true, true, true, true, [LeafSafeRule, LeafNoRuleMatch], SingleAndChain, true))),
     Member(Compose(Req(true, true, true, true, true, [LeafSafeRule, LeafNoRuleMatch], SingleAndChain, true)))]);
  EmitBatchRow("I2_BATCH",
    [Member(Compose(Req(true, true, true, true, true, [LeafRedirectNonNeutral, LeafSafeRule], SingleAndChain, false))),
     Member(Compose(Req(true, true, true, true, true, [LeafRedirectNonNeutral, LeafSafeRule], SingleAndChain, false))),
     Member(Compose(Req(true, true, true, true, true, [LeafSafeRule, LeafNoRuleMatch], SingleAndChain, true))),
     Member(Compose(Req(true, true, true, true, true, [LeafSafeRule, LeafNoRuleMatch], SingleAndChain, true))),
     Member(Compose(Req(true, true, true, true, true, [LeafSafeRule, LeafNoRuleMatch], NotSingleAndChain, true)))]);
  EmitBatchRow("ALLOW_ONLY_BATCH",
    [Member(Compose(Req(true, true, true, true, true, [LeafSafeRule], SingleAndChain, true))),
     Member(Compose(Req(true, true, true, true, true, [LeafSafeRule], SingleAndChain, true)))]);
  EmitBatchRow("DENY_MIXED_BATCH",
    [Member(Compose(Req(true, true, true, true, true, [LeafSafeRule], SingleAndChain, true))),
     Member(Outcome(Deny, SrcHardDeny)),
     Member(Compose(Req(true, true, true, true, true, [LeafRedirectNonNeutral], SingleAndChain, false)))]);

  // --- LIFE rows (lifecycle conservation) -----------------------------------
  var askReq := Req(true, true, true, true, true, [LeafRedirectNonNeutral, LeafSafeRule], SingleAndChain, false);
  var allowReq := Req(true, true, true, true, true, [LeafSafeRule], SingleAndChain, true);
  EmitLifeRow("ASK_NO_OPERATOR_AUTH", askReq, Grant(true, true), false);
  EmitLifeRow("ASK_OPERATOR_AUTHORIZED", askReq, Grant(true, true), true);
  EmitLifeRow("ASK_REVOKED_GRANT", askReq, Grant(false, true), true);
  EmitLifeRow("ASK_OWNER_INVALID", askReq, Grant(true, false), true);
  EmitLifeRow("ALLOW_AUTO", allowReq, Grant(true, true), false);
  EmitLifeRow("ASK_RELABELLED_PRESENTATION", Relabel(askReq, "diagnostic-clarified"), Grant(true, true), false);

  // --- NC rows (negative controls / non-vacuity) -----------------------------
  var nc := Req(true, true, true, true, true, [LeafRedirectNonNeutral, LeafSafeRule], SingleAndChain, false);
  print "AA02C3C4_NC|PARSE_COMPLETENESS_FALLACY",
    "|compose=", DecisionName(Compose(nc).decision),
    "|brokenFallacy=", DecisionName(BrokenParseFallacy(nc).decision),
    "|distinct=", BoolName(Compose(nc).decision != BrokenParseFallacy(nc).decision),
    "\n";
  var dc := Compose(Req(true, true, true, true, true, [LeafSafeRule], SingleAndChain, true));
  print "AA02C3C4_NC|ALLOW_LABEL_NOT_FROM_ASK_MEMBER",
    "|aggregateKind=", DecisionName(AggregateBatch([Member(dc), Member(Compose(nc))])),
    "\n";
}

