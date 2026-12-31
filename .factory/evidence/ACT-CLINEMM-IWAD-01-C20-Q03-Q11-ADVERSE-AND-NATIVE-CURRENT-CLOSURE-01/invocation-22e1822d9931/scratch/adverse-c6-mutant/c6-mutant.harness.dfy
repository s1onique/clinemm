// ACT-CLINEMM-IWAD-01-C6 — MUTANT ORACLE HARNESS (GENERATED). QUALIFICATION-ONLY.
include "iwad01c6.semantic-mutants.dfy"

module Iwad01C6MutantHarness {
  import M = Iwad01C6InitAllocation
  import X = Iwad01C6Mutants

  function BoolTag(b: bool): string { if b then "true" else "false" }
  function NatStr(n: nat): string { if n < 10 then Digits(n) else NatStr(n / 10) + Digits(n % 10) }
  function Digits(d: nat): string { if d == 0 then "0" else if d == 1 then "1" else if d == 2 then "2" else if d == 3 then "3" else if d == 4 then "4" else if d == 5 then "5" else if d == 6 then "6" else if d == 7 then "7" else if d == 8 then "8" else "9" }
  function OwnerTag(o: M.Maybe<string>): string {
    match o
    case Nothing => "none"
    case Just(id) => "owner:" + id
  }
  function SelTag(d: M.Decision): string {
    match d
    case NoEligible => "no_eligible_candidate"
    case Ambiguous(n) => "ambiguous|eligible=" + NatStr(n)
    case Unique(id) => "unique|item=" + id
  }
  function MutRow(id: string, s: M.Snapshot): string {
    "MUT|id=" + id + "|base=" + BoolTag(M.GenuineInitial(s)) +
    "|baseSel=" + SelTag(M.SelectUnique(s)) +
    "|m1=" + BoolTag(X.M1(s)) + "|m2=" + BoolTag(X.M2(s)) + "|m3=" + BoolTag(X.M3(s)) +
    "|m4=" + BoolTag(X.M4(s)) + "|m5=" + BoolTag(X.M5(s)) + "|m6=" + SelTag(X.M6Select(s))
  }
  function F4Row(id: string, s: M.Snapshot, en: bool, attempted: bool, owner: M.Maybe<string>, out: M.SelectOutcome): string {
    var st := M.AllocState(attempted, owner);
    var b := M.EnsureInitial(en, s, st, out);
    var x := X.M7Ensure(en, s, st, out);
    "F4|id=" + id + "|baseOwner=" + OwnerTag(b.owner) + "|m7Owner=" + OwnerTag(x.owner)
  }
  method Main() {
    print "IWAD01C6_MUT_ROWS_BEGIN\n";
    print MutRow("R1", M.Snapshot("session-iwad-c5", 1, M.Initialized, false, M.Nothing, 0, M.Just(M.TransId("session-iwad-c5", 1, "initialize")), [M.Item("root", M.Nothing, M.InProgress, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], [])])), "\n";
    print MutRow("R2", M.Snapshot("session-iwad-c5", 1, M.Initialized, false, M.Nothing, 0, M.Just(M.TransId("session-iwad-c5", 1, "initialize")), [M.Item("root", M.Nothing, M.InProgress, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], []), M.Item("spec-a", M.Just("root"), M.Pending, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], []), M.Item("spec-b", M.Just("root"), M.Pending, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], [])])), "\n";
    print MutRow("R3", M.Snapshot("session-iwad-c5", 2, M.Initialized, false, M.Just("root"), 0, M.Just(M.TransId("session-iwad-c5", 2, "select_item")), [M.Item("root", M.Nothing, M.InProgress, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], [])])), "\n";
    print MutRow("R4", M.Snapshot("session-iwad-c5", 1, M.Initialized, true, M.Nothing, 0, M.Just(M.TransId("session-iwad-c5", 1, "restore_snapshot")), [M.Item("root", M.Nothing, M.InProgress, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], [])])), "\n";
    print MutRow("R5", M.Snapshot("session-iwad-c5", 2, M.Initialized, false, M.Nothing, 0, M.Just(M.TransId("session-iwad-c5", 2, "resume")), [M.Item("root", M.Nothing, M.InProgress, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], [])])), "\n";
    print MutRow("R6a", M.Snapshot("session-iwad-c5", 3, M.Initialized, false, M.Nothing, 0, M.Just(M.TransId("session-iwad-c5", 3, "quantum_yield")), [M.Item("root", M.Nothing, M.InProgress, 0, 1, M.Just(0), M.Just(0), M.Nothing, [], [])])), "\n";
    print MutRow("R6b", M.Snapshot("session-iwad-c5", 3, M.Initialized, false, M.Just("root"), 1, M.Just(M.TransId("session-iwad-c5", 3, "record_round")), [M.Item("root", M.Nothing, M.InProgress, 1, 0, M.Just(0), M.Just(0), M.Nothing, [], [])])), "\n";
    print MutRow("R6c-expiry", M.Snapshot("session-iwad-c5", 3, M.Initialized, false, M.Nothing, 0, M.Just(M.TransId("session-iwad-c5", 3, "record_round")), [M.Item("root", M.Nothing, M.InProgress, 1, 0, M.Just(1), M.Just(0), M.Nothing, [], [])])), "\n";
    print MutRow("R6c-renewal", M.Snapshot("session-iwad-c5", 4, M.Initialized, false, M.Just("root"), 0, M.Just(M.TransId("session-iwad-c5", 4, "select_item")), [M.Item("root", M.Nothing, M.InProgress, 1, 0, M.Just(1), M.Just(1), M.Nothing, [], [])])), "\n";
    print MutRow("R7a", M.Snapshot("session-iwad-c5", 2, M.Initialized, true, M.Nothing, 0, M.Just(M.TransId("session-iwad-c5", 2, "suspend")), [M.Item("root", M.Nothing, M.InProgress, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], [])])), "\n";
    print MutRow("R7b", M.Snapshot("session-iwad-c5", 2, M.Terminal, false, M.Nothing, 0, M.Just(M.TransId("session-iwad-c5", 2, "cancel")), [M.Item("root", M.Nothing, M.InProgress, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], [])])), "\n";
    print MutRow("R8a", M.Snapshot("session-iwad-c5", 1, M.Initialized, false, M.Nothing, 0, M.Just(M.TransId("session-iwad-c5", 1, "initialize")), [M.Item("root", M.Nothing, M.InProgress, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], []), M.Item("spec-a", M.Just("root"), M.Pending, 0, 0, M.Just(0), M.Just(0), M.Nothing, ["spec-b"], []), M.Item("spec-b", M.Just("root"), M.Pending, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], [])])), "\n";
    print MutRow("R8b", M.Snapshot("session-iwad-c5", 1, M.Initialized, false, M.Nothing, 0, M.Just(M.TransId("session-iwad-c5", 1, "initialize")), [M.Item("root", M.Nothing, M.InProgress, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], []), M.Item("spec-a", M.Just("root"), M.Pending, 0, 0, M.Just(0), M.Just(0), M.Nothing, ["spec-b"], []), M.Item("spec-b", M.Just("root"), M.Pending, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], [])])), "\n";
    print MutRow("R8c", M.Snapshot("session-iwad-c5", 3, M.Initialized, false, M.Nothing, 0, M.Just(M.TransId("session-iwad-c5", 3, "quantum_yield")), [M.Item("root", M.Nothing, M.Blocked, 0, 1, M.Just(0), M.Just(0), M.Nothing, [], ["external-dep"])])), "\n";
    print MutRow("R8d", M.Snapshot("session-iwad-c5", 3, M.Initialized, false, M.Nothing, 0, M.Just(M.TransId("session-iwad-c5", 3, "request_verification")), [M.Item("root", M.Nothing, M.AwaitingVerification, 0, 0, M.Just(0), M.Just(0), M.Just(3), [], [])])), "\n";
    print MutRow("SYN-foreign", M.Snapshot("session-iwad-c6", 1, M.Initialized, false, M.Nothing, 0, M.Just(M.TransId("other-session", 1, "initialize")), [M.Item("root", M.Nothing, M.InProgress, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], [])])), "\n";
    print MutRow("SYN-null", M.Snapshot("session-iwad-c6", 1, M.Initialized, false, M.Nothing, 0, M.Nothing, [M.Item("root", M.Nothing, M.InProgress, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], [])])), "\n";
    print MutRow("SYN-bare", M.Snapshot("session-iwad-c6", 1, M.Initialized, false, M.Nothing, 0, M.Nothing, [M.Item("root", M.Nothing, M.InProgress, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], [])])), "\n";
    print MutRow("SYN-wrongrev", M.Snapshot("session-iwad-c6", 1, M.Initialized, false, M.Nothing, 0, M.Just(M.TransId("session-iwad-c6", 2, "initialize")), [M.Item("root", M.Nothing, M.InProgress, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], [])])), "\n";
    print MutRow("SYN-suffix", M.Snapshot("session-iwad-c6", 1, M.Initialized, false, M.Nothing, 0, M.Nothing, [M.Item("root", M.Nothing, M.InProgress, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], [])])), "\n";
    print MutRow("SYN-restore", M.Snapshot("session-iwad-c6", 1, M.Initialized, false, M.Nothing, 0, M.Just(M.TransId("session-iwad-c6", 1, "restore_snapshot")), [M.Item("root", M.Nothing, M.InProgress, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], [])])), "\n";
    print MutRow("SYN-empty", M.Snapshot("session-iwad-c6", 1, M.Initialized, false, M.Nothing, 0, M.Nothing, [M.Item("root", M.Nothing, M.InProgress, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], [])])), "\n";
    print MutRow("SYN-nonroot-inprogress", M.Snapshot("session-iwad-c6", 1, M.Initialized, false, M.Nothing, 0, M.Just(M.TransId("session-iwad-c6", 1, "initialize")), [M.Item("root", M.Nothing, M.InProgress, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], []), M.Item("spec-x", M.Just("root"), M.InProgress, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], [])])), "\n";
    print MutRow("SYN-duplicate-root", M.Snapshot("session-iwad-c6", 1, M.Initialized, false, M.Nothing, 0, M.Just(M.TransId("session-iwad-c6", 1, "initialize")), [M.Item("root", M.Nothing, M.InProgress, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], []), M.Item("root", M.Nothing, M.InProgress, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], [])])), "\n";
    print MutRow("SYN-tampered-session", M.Snapshot("attacker-session", 1, M.Initialized, false, M.Nothing, 0, M.Just(M.TransId("session-iwad-c6", 1, "initialize")), [M.Item("root", M.Nothing, M.InProgress, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], [])])), "\n";
    print F4Row("F4-REFUSED", M.Snapshot("session-iwad-c5", 1, M.Initialized, false, M.Nothing, 0, M.Just(M.TransId("session-iwad-c5", 1, "initialize")), [M.Item("root", M.Nothing, M.InProgress, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], [])]), true, false, M.Nothing, M.SORefused()), "\n";
    print F4Row("F4-DISABLED", M.Snapshot("session-iwad-c5", 1, M.Initialized, false, M.Nothing, 0, M.Just(M.TransId("session-iwad-c5", 1, "initialize")), [M.Item("root", M.Nothing, M.InProgress, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], [])]), false, false, M.Nothing, M.SOCommitted("root")), "\n";
    print F4Row("F4-DUPLICATE", M.Snapshot("session-iwad-c5", 1, M.Initialized, false, M.Nothing, 0, M.Just(M.TransId("session-iwad-c5", 1, "initialize")), [M.Item("root", M.Nothing, M.InProgress, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], [])]), true, true, M.Nothing, M.SOCommitted("root")), "\n";
    print F4Row("F4-NONUNIQUE", M.Snapshot("session-iwad-c5", 1, M.Initialized, false, M.Nothing, 0, M.Just(M.TransId("session-iwad-c5", 1, "initialize")), [M.Item("root", M.Nothing, M.InProgress, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], []), M.Item("spec-a", M.Just("root"), M.Pending, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], []), M.Item("spec-b", M.Just("root"), M.Pending, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], [])]), true, false, M.Nothing, M.SOCommitted("root")), "\n";
    print F4Row("F4-COMMITTED", M.Snapshot("session-iwad-c5", 1, M.Initialized, false, M.Nothing, 0, M.Just(M.TransId("session-iwad-c5", 1, "initialize")), [M.Item("root", M.Nothing, M.InProgress, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], [])]), true, false, M.Nothing, M.SOCommitted("root")), "\n";
    print "IWAD01C6_MUT_ROWS_END\n";
  }
}
