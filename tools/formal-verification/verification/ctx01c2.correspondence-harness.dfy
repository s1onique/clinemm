// ACT-CLINEMM-CTX-01-C2 — EXECUTABLE CORRESPONDENCE HARNESS (C2 bounded model).
//
// This file PROVES NOTHING. It compiles and EXECUTES the verified C2 model's own
// admission / lifetime / coverage / denominator / projection functions over a
// REGISTERED FINITE case population, so every emitted row is a PRODUCED value of
// the verified contract — never a value restated in TypeScript.
//
// ROWS ARE PRODUCTION-COMMENSURABLE. Each column is a quantity the REAL
// production module (`apps/vscode/src/sdk/context-accounting-report.ts`) can
// observe for the SAME replay through its PUBLIC functions:
//   REG  reportedCount  <- snapshot.logicalRequests (terminal-or-live resolve)
//   REG  liveComplete   <- report.coverage == "complete" && !isRetired(scope)
//   SEQ  reportedAvailable <- report.reportedInput.coverage == "available"
//   RDG  hasPercentage/percentage <- capacity>0 + occupancyPercentage(v, cap)
//   CHK  boolean/numeric cross-checks computed on BOTH sides
// Model-internal counts (authority size, retired/snapshot cache sizes) are NOT
// emitted: production does not export them; they stay model-only invariants.
//
// Translation route (verification ENABLED, never --no-verify):
//   dafny translate js --include-runtime \
//     tools/formal-verification/verification/ctx01c2.correspondence-harness.dfy \
//     -o <dir>/ctx02oracle
//   NODE_PATH=<repo>/tools/formal-verification/node_modules bun <dir>/ctx02oracle.js
//
// CANONICAL ROW GRAMMAR (prefix-disambiguated):
//   REG|<name>|<step>|<reportedCount>|<liveComplete>
//   SEQ|<name>|<len>|<reportedAvailable>
//   RDG|<name>|<hasPercentage>|<percentage>
//   CHK|<name>|<token>|<nat-or-bool>
//
// TRUSTED HOST FACT (declared, not silently assumed): `Authorise` is an OWNER
// action whose only production caller is the accepted turn-start occurrence in
// `SdkSessionEventCoordinator`. This harness only EXERCISES the model.
include "ctx01c2.bounded-lifecycle.dfy"

function BoolToken(b: bool): string {
  if b then "true" else "false"
}

/** Emit ONE registration/lifetime projection row. */
method EmitReg(name: string, step: nat, reg: Registry, s: ScopeId) {
  print "REG|", name, "|", step, "|", ReportedCount(reg, s), "|", BoolToken(Complete(reg, s)), "\n";
}

/** Emit ONE cumulative-expenditure coverage row (C2-F04). */
method EmitSequenceRow(name: string, sequence: seq<nat>, finalKnown: bool, lost: bool) {
  print "SEQ|", name, "|", |sequence|, "|", BoolToken(ReportedAvailable(sequence, finalKnown, lost)), "\n";
}

/** Emit ONE request-bound denominator reading row (C2-F05). */
method EmitReadingRow(name: string, reading: OccupancyReading) {
  print "RDG|", name, "|", BoolToken(HasPercentage(reading)), "|", ReadingPercentage(reading), "\n";
}

/** Emit ONE boolean cross-check row. */
method EmitCheck(name: string, token: string, ok: bool) {
  print "CHK|", name, "|", token, "|", BoolToken(ok), "\n";
}

/** An EMPTY registry (no authority, no caches). */
function EmptyRegistry(): Registry {
  Registry(map[], map[], {}, map[])
}

/**
 * C2-Q01 — D01. Authorise an incarnation, admit, CLOSE it, then FORGET the
 * bounded caches AND the live registry, then submit a late delivery. The
 * reported count is conserved as GONE, and the closed incarnation never becomes
 * complete again.
 */
method EmitClosedAfterCacheEviction(name: string) {
  var s: ScopeId := 7;
  var reg: Registry := EmptyRegistry();
  reg := Authorise(reg, s, false);
  EmitReg(name, 1, reg, s);
  reg := Admit(reg, s);
  EmitReg(name, 2, reg, s);
  reg := Cut(reg, s);
  EmitReg(name, 3, reg, s);
  reg := EvictCaches(reg);
  EmitReg(name, 4, reg, s);
  var before := ReportedCount(reg, s);
  reg := Admit(reg, s);
  EmitReg(name, 5, reg, s);
  EmitCheck(name, "countConserved", ReportedCount(reg, s) == before);
  EmitCheck(name, "neverComplete", !Complete(reg, s));
}

/**
 * C2-Q02 — the LIVE-AUTHORISATION bound. Authorise fresh incarnations until the
 * model's AUTH_BOUND is reached; the count stops exactly at the bound.
 */
method EmitAuthBound(name: string) {
  var reg: Registry := EmptyRegistry();
  var i: nat := 0;
  while |reg.auth| < AUTH_BOUND
    invariant |reg.auth| <= AUTH_BOUND
    invariant |reg.auth| == i
    invariant forall j :: j in reg.auth <==> 0 <= j < i
  {
    assert i !in reg.auth;
    reg := Authorise(reg, i, false);
    i := i + 1;
  }
  print "CHK|", name, "|authCount|", |reg.auth|, "\n";
  EmitCheck(name, "atBound", |reg.auth| == AUTH_BOUND);
}

/**
 * C2-Q05 — D02. An evidence-LOST incarnation never becomes complete, the loss
 * marker survives the eviction of the bounded caches and live registry, and a
 * later sample re-admits into the LOST scope without restoring completeness.
 */
method EmitLostEvidence(name: string) {
  var s: ScopeId := 5;
  var reg: Registry := EmptyRegistry();
  reg := Authorise(reg, s, true);
  EmitReg(name, 1, reg, s);
  reg := Admit(reg, s);
  EmitReg(name, 2, reg, s);
  reg := EvictCaches(reg);
  EmitReg(name, 3, reg, s);
  reg := Admit(reg, s);
  EmitReg(name, 4, reg, s);
  EmitCheck(name, "lossNeverComplete", !Complete(reg, s));
  EmitCheck(name, "lossSurvivesEviction", LostEvidence(EvictCaches(reg), s));
}

/**
 * C2-Q06 — a FRESH, independently authorised incarnation admits and completes,
 * and never inherits a foreign incarnation's count.
 */
method EmitFreshIncarnation(name: string) {
  var s: ScopeId := 11;
  var freshScope: ScopeId := 12;
  var reg: Registry := EmptyRegistry();
  reg := Authorise(reg, s, false);
  reg := Admit(reg, s);
  reg := Admit(reg, s);
  EmitReg(name, 1, reg, s);
  reg := Authorise(reg, freshScope, false);
  reg := Admit(reg, freshScope);
  EmitReg(name, 2, reg, freshScope);
  print "CHK|", name, "|freshCount|", ReadCount(reg, freshScope), "\n";
  EmitCheck(name, "foreignPreserved", ReadCount(reg, s) == 2);
  EmitCheck(name, "freshComplete", Complete(reg, freshScope));
}

/**
 * C2-Q07 — D03. A scope with NO authority is REFUSED: admission is the identity
 * and the scope is never complete, so no request count can be manufactured.
 */
method EmitUnauthorised(name: string) {
  var s: ScopeId := 9;
  var reg: Registry := EmptyRegistry();
  EmitReg(name, 1, reg, s);
  reg := Admit(reg, s);
  EmitReg(name, 2, reg, s);
  EmitCheck(name, "admitIsIdentity", ReadCount(reg, s) == 0);
  EmitCheck(name, "neverComplete", !Complete(reg, s));
}

method Main() {
  // ---- C2-F01 / C2-Q01, C2-Q02 -------------------------------------------
  EmitClosedAfterCacheEviction("C2Q01");
  EmitAuthBound("C2Q02");

  // ---- C2-F02 / C2-Q05, C2-Q06 -------------------------------------------
  EmitLostEvidence("C2Q05");
  EmitFreshIncarnation("C2Q06");

  // ---- C2-F03 / C2-Q07 ----------------------------------------------------
  EmitUnauthorised("C2Q07");

  // ---- C2-F04 / C2-Q09..C2-Q12 -------------------------------------------
  // Q09 — a MISSING final cumulative observation is never an exact total.
  EmitSequenceRow("C2Q09", [100], false, false);
  // Q10 — positive measured ZERO is a real value; a monotone sequence with a
  // known final stays exact; a missing final does not.
  EmitSequenceRow("C2Q10", [0], true, false);
  EmitSequenceRow("C2Q10", [100, 250], true, false);
  EmitSequenceRow("C2Q10", [100, 250], false, false);
  // Q11 — a DECREASING / reset cumulative sequence is never exact.
  EmitSequenceRow("C2Q11", [5000, 10], true, false);
  // Q12 — an ordered sequence with an EQUAL repeat stays exact; an out-of-order
  // decrease does not.
  EmitSequenceRow("C2Q12", [100, 100, 250], true, false);
  EmitSequenceRow("C2Q12", [100, 250, 100], true, false);

  // ---- C2-F05 / C2-Q13..C2-Q16 -------------------------------------------
  // Q13 — 90 served of a 500 window is 18%.
  EmitReadingRow("C2Q13", OccupancyKnown(90, 7, 500));
  // Q14 — the SAME reading under a different denominator differs (18% vs 9%):
  // the percentage is bound to the reading's OWN denominator.
  EmitReadingRow("C2Q14", OccupancyKnown(90, 7, 500));
  EmitReadingRow("C2Q14", OccupancyKnown(90, 7, 1000));
  // Q15 — an ABSENT denominator and an UNKNOWN reading render NO percentage.
  EmitReadingRow("C2Q15", OccupancyKnown(90, 7, 0));
  EmitReadingRow("C2Q15", OccupancyUnknown);
  // Q16 — an over-window reading is bounded by the same floored arithmetic.
  EmitReadingRow("C2Q16", OccupancyKnown(600, 7, 500));
}

