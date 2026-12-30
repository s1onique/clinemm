// ACT-CLINEMM-ALM-02-C1 (W4) — COMPILED correspondence oracle for the C1 contract.
//
// Emits the typed, keyed PREDICTIONS of the C1 successor contract (module
// Alm02C1) for the occurrence-qualified roster. The runtime capture (the
// real-seam witness child) is produced independently by its own process; the
// comparator compares the two observations and never derives one from the other.
//
// Run: dafny run --target:py tools/formal-verification/verification/alm02c1.correspondence-harness.dfy
//
// Row grammar (one physical line per key):
//   ALM02C1_ROW|<key>|<override>|<binding>|<learn_admitted>|<starts>
//
// Evidence class: STRUCTURAL SEMANTIC CONSERVATION (compiled predictions only).

include "alm02c1.global-learn-activation.dfy"

module Alm02C1Oracle {

  import opened Alm01C1
  import Alm02
  import opened Alm02C1

  function OverrideName(o: Ov): string {
    if o == OvLearn then "all-learn" else if o == OvAll then "all" else "none"
  }

  function Row(key: string, t: Sess, f: Facts, owner: nat, capDigest: nat, tokenGen: nat): string {
    var admitted := AdmitC1(t, f, owner, capDigest, tokenGen);
    "ALM02C1_ROW|" + key + "|" + OverrideName(t.override) + "|" +
      (if t.hasBinding then "true" else "false") + "|" +
      (if admitted then "true" else "false") + "|" +
      (if admitted then "1" else "0")
  }

  function NoBackend(): Facts {
    Facts(Ask, DiscretionaryArgv, NoClass, true, true, true, false, true, true, true, true, true)
  }

  function HardFloor(): Facts {
    Facts(Ask, HardFloorRisk, NoClass, true, true, true, true, true, true, true, true, true)
  }

  function DenyFacts(): Facts {
    Facts(Deny, DiscretionaryArgv, NoClass, true, true, true, true, true, true, true, true, true)
  }

  function NoReservation(): Facts {
    Facts(Ask, DiscretionaryArgv, NoClass, true, true, true, true, true, true, true, true, false)
  }

  method Main() {
    // --- positives (acked ON -> effective Learn on a supported route) ------
    print Row("U01.enabled-task1", RunNormalTaskC1(), EligibleFacts(), 1, 42, 2), "\n";
    print Row("U02.task2", RunTwoTasksC1(), EligibleFacts(), 2, 44, 5), "\n";
    print Row("U03.active-enable", RunActiveEnableC1(), EligibleFacts(), 7, 43, 2), "\n";
    print Row("U04.restart", Promote(BeginTask(RebootFrom(DurableOn()), OvNone, 3), true, 45), EligibleFacts(), 3, 45, 2), "\n";
    print Row("P07.rebind", Promote(RunNormalTaskC1(), true, 43), EligibleFacts(), 1, 43, 3), "\n";
    print Row("F01.global-learn", RunNormalTaskC1(), EligibleFacts(), 1, 42, 2), "\n";

    // --- state rows: preference selected, effective override NOT Learn -----
    print Row("N14.active-enable-not-promoted", EnableOnActive(WithPref(BeginTask(Hydrate(Fresh()), OvAll, 7), Alm02.Enable(Alm02.DefaultPref()))), EligibleFacts(), 7, 43, 1), "\n";
    print Row("P05.disable", Disable(RunActiveEnableC1()), EligibleFacts(), 7, 43, 3), "\n";
    print Row("F01.ordinary-all", Promote(BeginTask(Hydrate(Fresh()), OvAll, 1), true, 42), EligibleFacts(), 1, 42, 2), "\n";
    print Row("N01.default-off", Hydrate(Fresh()), EligibleFacts(), 1, 42, 1), "\n";
    print Row("N02.pending-on", Promote(BeginTask(Hydrate(Stage(Fresh(), Alm02.Enable(Alm02.DefaultPref()))), OvNone, 1), true, 42), EligibleFacts(), 1, 42, 1), "\n";
    print Row("N03.failed-write", Hydrate(FailWrite(Stage(Fresh(), Alm02.Enable(Alm02.DefaultPref())))), EligibleFacts(), 1, 42, 1), "\n";
    print Row("N03.aba-disable", Disable(Promote(BeginTask(Hydrate(DurableOn()), OvNone, 1), true, 42)), EligibleFacts(), 1, 42, 2), "\n";
    print Row("N09.aba-stale-token", Disable(Promote(BeginTask(Hydrate(DurableOn()), OvNone, 1), true, 42)), EligibleFacts(), 1, 42, 2), "\n";
    print Row("N04.foreign-owner", RunNormalTaskC1(), EligibleFacts(), 2, 42, 2), "\n";
    print Row("N05.no-route", Promote(BeginTask(Hydrate(DurableOn()), OvNone, 1), false, 0), EligibleFacts(), 1, 42, 2), "\n";
    print Row("N05.no-backend", Promote(BeginTask(Hydrate(DurableOn()), OvNone, 1), false, 42), NoBackend(), 1, 42, 2), "\n";

    // --- refusals on an effective Learn binding (facts / envelope guards) ---
    print Row("N06.hard-floor", RunNormalTaskC1(), HardFloor(), 1, 42, 2), "\n";
    print Row("N06.deny", RunNormalTaskC1(), DenyFacts(), 1, 42, 2), "\n";
    print Row("N07.no-reservation", RunNormalTaskC1(), NoReservation(), 1, 42, 2), "\n";
    print Row("N10.applicability-supersession", Promote(Promote(BeginTask(Hydrate(DurableOn()), OvNone, 1), true, 42), true, 43), EligibleFacts(), 1, 43, 2), "\n";
    print Row("N13.capability-drift", RunNormalTaskC1(), EligibleFacts(), 1, 99, 2), "\n";
  }
}
