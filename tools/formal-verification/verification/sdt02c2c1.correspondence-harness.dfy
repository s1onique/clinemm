// ACT-CLINEMM-SDT-02-C2-C1-C1-REGISTERED-COMPOSITION-AND-MANDATORY-FORMAL-CLOSURE-01
//
// SUCCESSOR CORRESPONDENCE ORACLE HARNESS for the REGISTERED formatter
// composition. Compiled + executed with `dafny run --target:py`. Emits the
// model-derived oracle rows that the production correspondence test compares
// against INDEPENDENTLY OBSERVED production rows
// (apps/vscode/src/sdk/sdt02c2c1c1.registered-composition.witness.test.ts).
//
// Row grammar (successor delta; historical 98/117/24/22 rows CONSERVED):
//   SDT02C2C1_GNT|<id>|approved=<bool>
//   SDT02C2C1_ADM|<id>|admitted=<bool>
//   SDT02C2C1_EFF|<id>|effect=<bool>
//   SDT02C2C1_LIFE|<id>|provider=<n>|mutation=<n>|terminal=<bool>|stopped=<bool>
//   SDT02C2C1_ING|<id>|admitted=<bool>
//   SDT02C2C1_OPT|<id>|preserved=<bool>

include "sdt02c2c1.registered-formatter-lifecycle.dfy"

method EmitGnt(id: string, g: Grant, callId: string, path: string) {
  print "SDT02C2C1_GNT|", id, "|approved=", if Approved(g, callId, path) then "true" else "false", "\n";
}

method EmitAdm(id: string, callId: bool, appr: bool, act: bool, tru: bool, sub: bool, can: bool) {
  print "SDT02C2C1_ADM|", id, "|admitted=", if RAdmitted(callId, appr, act, tru, sub, can) then "true" else "false", "\n";
}

method EmitEff(id: string, frozen: nat, live: nat, act: bool, tru: bool, sub: bool, can: bool, budget: bool) {
  print "SDT02C2C1_EFF|", id, "|effect=",
    if REffectAdmitted(frozen, live, act, tru, sub, can, budget) then "true" else "false", "\n";
}

method EmitLife(id: string, life: RLife) {
  print "SDT02C2C1_LIFE|", id, "|provider=", life.providerCalls, "|mutation=", life.mutationCalls,
    "|terminal=", if life.terminal then "true" else "false",
    "|stopped=", if life.stopped then "true" else "false", "\n";
}

method EmitIng(id: string, malformed: bool, oversized: bool) {
  print "SDT02C2C1_ING|", id, "|admitted=", if IngressAdmits(malformed, oversized) then "true" else "false", "\n";
}

method EmitOpt(id: string, o: FmtOptions) {
  print "SDT02C2C1_OPT|", id, "|preserved=", if ForwardOptions(o) == o then "true" else "false", "\n";
}

method Main() {
  // --- GNT: exact approval binding (6 rows) ---
  EmitGnt("exact", SomeGrant("call-1", "a.ts"), "call-1", "a.ts");
  EmitGnt("no-grant", NoGrant, "call-1", "a.ts");
  EmitGnt("wrong-call", SomeGrant("call-2", "a.ts"), "call-1", "a.ts");
  EmitGnt("wrong-path", SomeGrant("call-1", "b.ts"), "call-1", "a.ts");
  EmitGnt("empty-call", SomeGrant("call-1", "a.ts"), "", "a.ts");
  EmitGnt("empty-path", SomeGrant("call-1", "a.ts"), "call-1", "");

  // --- ADM: pre-provider admission gate (7 rows) ---
  EmitAdm("all-ok", true, true, true, true, true, false);
  EmitAdm("no-trusted-id", false, true, true, true, true, false);
  EmitAdm("not-approved", true, false, true, true, true, false);
  EmitAdm("activation-off", true, true, false, true, true, false);
  EmitAdm("untrusted", true, true, true, false, true, false);
  EmitAdm("subject-absent", true, true, true, true, false, false);
  EmitAdm("cancelled", true, true, true, true, true, true);

  // --- EFF: post-await effect admission (6 rows) ---
  EmitEff("unchanged-ok", 3, 3, true, true, true, false, true);
  EmitEff("version-moved", 3, 4, true, true, true, false, true);
  EmitEff("activation-revoked", 3, 3, false, true, true, false, true);
  EmitEff("trust-revoked", 3, 3, true, false, true, false, true);
  EmitEff("cancelled", 3, 3, true, true, true, true, true);
  EmitEff("deadline-exceeded", 3, 3, true, true, true, false, false);

  // --- LIFE: lifecycle cardinality / duplicates / stop (8 rows) ---
  EmitLife("start", RStart());
  EmitLife("reserve", RStep(RStart(), RReserve));
  EmitLife("provider", RStep(RStep(RStart(), RReserve), RProviderCall));
  EmitLife("provider-dup", RStep(RStep(RStep(RStart(), RReserve), RProviderCall), RProviderCall));
  EmitLife("mutation", RStep(RStep(RStep(RStart(), RReserve), RProviderCall), RApplyMutation));
  EmitLife("mutation-dup", RStep(RStep(RStep(RStep(RStart(), RReserve), RProviderCall), RApplyMutation), RApplyMutation));
  EmitLife("terminal-then-provider", RStep(RStep(RStep(RStart(), RReserve), RComplete), RProviderCall));
  EmitLife("stopped-then-provider", RStep(RStep(RStart(), RStop), RProviderCall));

  // --- ING: strict ingress (3 rows) ---
  EmitIng("valid", false, false);
  EmitIng("malformed", true, false);
  EmitIng("oversized", false, true);

  // --- OPT: options conservation (2 rows) ---
  EmitOpt("tab4-notspaces", FmtOptions(4, false));
  EmitOpt("tab2-spaces", FmtOptions(2, true));
}
