// ACT-CLINEMM-ALM-01-C2-EXACT-RECEIVING-CAPABILITY-AND-INFORMED-CONSENT-CLOSURE-01 (W3b)
//
// EXECUTABLE CORRESPONDENCE HARNESS (executes the verified ALM C2 contract).
// PROVES NOTHING. Emits typed keyed rows for the compiled-prediction family (E)
// of the executable correspondence, over the predeclared manifest roster.
// The harness NEVER invents a runtime measurement: runtime-only observations
// (T) come from the real receiving/consent seams.
include "alm01c2.receiving-consent.dfy"

module Alm01C2Harness {

  import opened Alm01C2

  function B(b: bool): string { if b then "true" else "false" }

  // The declared happy receiver for a confirmed digest `d` at generation `g`.
  function Happy(g: nat, d: nat): Receiver {
    Receiver(true, g, d, d, g, true, true, d, true, true, true, true, true, g)
  }

  // A receiver that wants Learn but holds no binding (refused before prepare).
  function Unbound(d: nat): Receiver {
    Receiver(true, 0, 0, d, 0, true, true, d, true, true, false, false, true, 0)
  }

  // A receiver whose observed capability differs from the confirmed envelope.
  function CapabilityDrift(d: nat, cap: nat, prepared: bool): Receiver {
    Receiver(true, 0, d, d, 0, true, true, cap, true, true, prepared, true, true, 0)
  }

  method Emit(key: string, p: ConsentState, afterConfirm: ConsentState, r: Receiver) {
    var previewAuthority := LearnBound(p);
    var confirmAdmitted := LearnBound(afterConfirm);
    var learnAdmission := confirmAdmitted && r.learnAdmission;
    print "ALM01C2_ROW|", key,
      "|previewAuthority=", B(previewAuthority),
      "|confirmAdmitted=", B(confirmAdmitted),
      "|learnAdmission=", B(learnAdmission),
      "|learnStarts=", B(LearnStarts(r)),
      "|cleanupRequired=", B(CleanupRequired(r)),
      "\n";
  }

  method EmitMulti(key: string, p: ConsentState, afterConfirm: ConsentState, r1: Receiver, r2: Receiver) {
    var previewAuthority := LearnBound(p);
    var confirmAdmitted := LearnBound(afterConfirm);
    var learnAdmission := confirmAdmitted && r1.learnAdmission;
    print "ALM01C2_ROW|", key,
      "|previewAuthority=", B(previewAuthority),
      "|confirmAdmitted=", B(confirmAdmitted),
      "|learnAdmission=", B(learnAdmission),
      "|learnStarts=", B(LearnStarts(r1) || LearnStarts(r2)),
      "|cleanupRequired=", B(CleanupRequired(r2)),
      "\n";
  }

  method Main() {
    var d := 42;           // the confirmed effective envelope digest tag
    var drift := 46;       // a different (changed) capability digest tag

    var s0 := Fresh();
    var p := Preview(s0, 7, d);
    var c := Confirm(p, 7, d);

    // ---- E1: preview shown, exact current confirmation, one Learn start
    Emit("E1", p, c, Happy(c.generation, d));

    // ---- E2: paired arms — Enforce (ordinary card path) and Learn
    Emit("E2.enforce", s0, s0, Receiver(false, 0, 0, 0, 0, false, true, 0, true, true, true, true, false, 0));
    Emit("E2.learn", p, c, Happy(c.generation, d));

    // ---- E3: legacy direct / foreign proposal / unconfirmed preview
    var legacy := LegacyDirect(s0);
    Emit("E3.direct", legacy, legacy, Unbound(d));
    Emit("E3.foreign", p, Confirm(p, 8, d), Unbound(d));
    Emit("E3.unconfirmed", p, p, Unbound(d));

    // ---- E4: owner change / generation advance / cancel / ABA before confirm
    var ownerChanged := ReplaceOwner(p, 2);
    Emit("E4.owner", p, Confirm(ownerChanged, 7, d), Unbound(d));
    var advanced := AuthorityWrite(p);
    Emit("E4.generation", p, Confirm(advanced, 7, d), Unbound(d));
    var cancelled := CancelProposal(p);
    Emit("E4.cancel", p, Confirm(cancelled, 7, d), Unbound(d));
    var aba := Aba(p);
    Emit("E4.aba", p, Confirm(aba, 7, d), Unbound(d));

    // ---- E5: receiving capability drift (roots / network / per-entry addition)
    Emit("E5.root", p, c, CapabilityDrift(d, drift, false));
    Emit("E5.network", p, c, CapabilityDrift(d, drift, false));
    Emit("E5.entry", p, c, CapabilityDrift(d, drift, false));

    // ---- E6: consent revoked / ABA during the prepare await
    Emit("E6.revoke", p, c, Receiver(true, 0, d, d, 0, true, true, d, true, true, true, true, false, 0));
    Emit("E6.aba", p, c, Receiver(true, 0, d, d, 0, true, true, d, true, true, true, true, true, 5));

    // ---- E7: authority/capability change during the prepare await
    Emit("E7.change", p, c, Receiver(true, 0, d, d, 0, true, true, d, true, true, true, false, true, 0));

    // ---- E8: backend unavailable / prepared-capability substitution
    Emit("E8.backend", p, c, Receiver(true, 0, d, d, 0, true, true, d, true, false, false, false, true, 0));
    Emit("E8.substitution", p, c, CapabilityDrift(d, drift, true));

    // ---- E9: two-entry plan — first starts, second refused after invalidation
    EmitMulti("E9.multi", p, c, Happy(c.generation, d), CapabilityDrift(d, drift, true));

    // ---- E10: protected negative conserved (no Learn admission reaches the seam)
    Emit("E10.protected", p, c, Receiver(false, 0, d, d, 0, true, true, d, true, true, false, false, true, 0));

    // ---- E11: suppressed/refused occurrence evidence is honest (no start)
    Emit("E11.honest", p, c, Receiver(false, 0, d, d, 0, true, true, d, true, true, false, false, true, 0));
  }
}
