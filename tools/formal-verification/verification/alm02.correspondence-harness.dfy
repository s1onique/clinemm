// ACT-CLINEMM-ALM-02 (W3c) — COMPILED correspondence oracle.
//
// Emits the typed, keyed PREDICTIONS of the ALM-02 contract for the
// predeclared lifecycle/refusal roster. The runtime capture (the real-seam
// panel) is produced independently by its own child process; the comparator
// compares the two observations and never derives one from the other.
//
// Run: dafny run --target:py tools/formal-verification/verification/alm02.correspondence-harness.dfy
//
// Row grammar (one physical line per key):
//   ALM02_ROW|<key>|<override>|<binding>|<confirmations>|<learn_admitted>|<starts>
//
// Evidence class: STRUCTURAL SEMANTIC CONSERVATION (compiled predictions only).

include "alm02.global-learn-lifecycle.dfy"

module Alm02Oracle {

  import opened Alm01C1
  import opened Alm02

  function OverrideName(o: Override): string {
    if o == OLearn then "all-learn" else if o == OAll then "all" else "none"
  }

  function Row(
    key: string,
    t: Task,
    f: Facts,
    owner: nat,
    capDigest: nat,
    tokenGen: nat
  ): string {
    var admitted := Admit(t, f, owner, capDigest, tokenGen);
    "ALM02_ROW|" + key + "|" + OverrideName(t.override) + "|" + (if t.hasBinding then "true" else "false") +
      "|" + (if t.confirmations == 0 then "0" else "1") + "|" + (if admitted then "true" else "false") +
      "|" + (if admitted then "1" else "0")
  }

  // The declared eligible discretionary facts (C1 EligibleCase + Environment +
  // Binding + EvidenceReady).
  function Good(): Facts {
    Facts(Ask, DiscretionaryArgv, NoClass, true, true, true, true, true, true, true, true, true)
  }

  function NoRoute(): Facts {
    Facts(Ask, DiscretionaryArgv, NoClass, true, true, false, true, true, true, true, true, true)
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
    // --- positive lifecycle predictions -----------------------------------
    // P01: enable BEFORE any task, first eligible command of the first task.
    print Row("P01", RunNormalTask(), Good(), 1, 42, 1), "\n";
    // P02: the second task under the SAME single enable.
    print Row("P02", RunTwoTasks(), Good(), 2, 43, 3), "\n";
    // P03: restart keeps the preference and admits a fresh task.
    print Row("P03", Bind(BeginTask(Reboot(RunNormalTask()), 3), 44), Good(), 3, 44, 3), "\n";
    // F01 reprised: the same discretionary ASK under global Learn.
    print Row("F01.global-learn", RunNormalTask(), Good(), 1, 42, 1), "\n";
    // Re-bind: the FRESH token after the re-bind is admitted.
    print Row("P07.rebind", Rebind(RunNormalTask(), 43), Good(), 1, 43, 2), "\n";

    // --- negative / refusal predictions ------------------------------------
    // P05: operator disable with an active task.
    print Row("P05", Bind(BeginTask(TurnOff(RunNormalTask()), 2), 42), Good(), 2, 42, 2), "\n";
    // N01: default preference is OFF.
    print Row("N01", Bind(BeginTask(Hydrate(DefaultPref()), 1), 42), Good(), 1, 42, 1), "\n";
    // N09: a failed durable write leaves the PRIOR (OFF) preference in place.
    print Row("N09", Bind(BeginTask(Hydrate(FailedWrite(DefaultPref())), 1), 42), Good(), 1, 42, 1), "\n";
    // N03: stale generation captured before a disable/re-enable.
    print Row("N03.aba", Aba(RunNormalTask(), 1), Good(), 1, 42, 1), "\n";
    // N03 (panel arm): the operator disables while resolution is in flight.
    print Row("N03.off-during-resolution", Bind(BeginTask(TurnOff(RunNormalTask()), 2), 42), Good(), 2, 42, 2), "\n";
    // N05: unsupported route and missing backend.
    print Row("N05.no-route", RunNormalTask(), NoRoute(), 1, 42, 1), "\n";
    print Row("N05.no-backend", RunNormalTask(), NoBackend(), 1, 42, 1), "\n";
    // N06: hard floor and explicit deny are never promoted. An explicit DENY
    // short-circuits BEFORE any binding is derived, so the deny row carries no
    // binding (BeginTask without Bind).
    print Row("N06.hard-floor", RunNormalTask(), HardFloor(), 1, 42, 1), "\n";
    print Row("N06.deny", BeginTask(Hydrate(Enable(DefaultPref())), 1), DenyFacts(), 1, 42, 1), "\n";
    // N07: unavailable evidence reservation.
    print Row("N07", RunNormalTask(), NoReservation(), 1, 42, 1), "\n";
    // N10: capability drift (the receiver observes a different digest).
    print Row("N10", RunNormalTask(), Good(), 1, 99, 1), "\n";
    // F01 baseline: ordinary ALL (Learn OFF) never admits a Learn start. The
    // operator holds an ordinary task-ALL override, NOT the Learn override.
    print Row("F01.ordinary-all", Task(DefaultPref(), 1, 1, OAll, 1, false, 0, 0), Good(), 1, 42, 1), "\n";
  }
}
