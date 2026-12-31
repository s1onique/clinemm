// ACT-CLINEMM-IWAD-01-C7 — M7a/M7b/M7c MUTANT ORACLE HARNESS. QUALIFICATION-ONLY.
include "iwad01c7.semantic-mutants.dfy"

module Iwad01C7MutantHarness {
  import M = Iwad01C6InitAllocation
  import C = Iwad01C7CommitBinding
  import X = Iwad01C7Mutants

  function BoolTag(b: bool): string { if b then "true" else "false" }
  function OwnerTag(o: M.Maybe<string>): string {
    match o
    case Nothing => "none"
    case Just(id) => "owner:" + id
  }

  function GenuineSnap(): M.Snapshot {
    M.Snapshot("session-iwad-c7", 1, M.Initialized, false, M.Nothing, 0,
      M.Just(M.TransId("session-iwad-c7", 1, "initialize")),
      [M.Item("root", M.Nothing, M.InProgress, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], [])])
  }
  function Expected(): C.BindId {
    C.ExpectedBind("session-iwad-c7", "task-iwad-c7", 1, "run-1", 1)
  }
  function MatchReceipt(): C.Receipt {
    C.Receipt(Expected(), "root", C.DCommitted(), M.Just("root"), 2, M.Just("root"), 2)
  }
  function RefusedReceipt(): C.Receipt {
    C.Receipt(Expected(), "root", C.DRefused(), M.Nothing, 1, M.Nothing, 1)
  }

  function MRow(id: string, st: C.AllocState, r: C.Receipt): string {
    var base := C.EnsureInitialC7(true, GenuineSnap(), st, Expected(), r);
    var a := X.M7aEnsure(true, GenuineSnap(), st, Expected(), r);
    var b := X.M7bEnsure(true, GenuineSnap(), st, Expected(), r);
    var c := X.M7cEnsure(true, GenuineSnap(), st, Expected(), r);
    "MUTROW|id=" + id +
    "|base=" + OwnerTag(base.owner) +
    "|m7a=" + OwnerTag(a.owner) +
    "|m7b=" + OwnerTag(b.owner) +
    "|m7c=" + OwnerTag(c.owner)
  }

  method Main() {
    print "IWAD01C7_MUT_ROWS_BEGIN\n";
    var stFresh := C.AllocState(false, M.Nothing);
    var stLatched := C.AllocState(true, M.Nothing);
    // Valid matching positive (must NOT be discriminated by a correct mutant
    // that only breaks the negative controls; the mutants here all keep the
    // positive intact or break it — so they are non-equivalent to baseline on
    // the NEGATIVE rows).
    print MRow("F4A-MATCH", stFresh, MatchReceipt()), "\n";
    print MRow("F4B-REFUSED", stFresh, RefusedReceipt()), "\n";
    print MRow("F4C-OUTCOME-MISMATCH", stFresh,
      C.Receipt(Expected(), "root", C.DCommitted(), M.Just("spec-a"), 2, M.Just("root"), 2)), "\n";
    print MRow("F4C-READBACK-MISMATCH", stFresh,
      C.Receipt(Expected(), "root", C.DCommitted(), M.Just("root"), 2, M.Just("spec-a"), 2)), "\n";
    print MRow("F4C-FOREIGN-BIND", stFresh,
      C.Receipt(C.ExpectedBind("other-session", "task-iwad-c7", 1, "run-1", 1),
        "root", C.DCommitted(), M.Just("root"), 2, M.Just("root"), 2)), "\n";
    print MRow("F4C-STALE-ACTIVATION", stFresh,
      C.Receipt(C.ExpectedBind("session-iwad-c7", "task-iwad-c7", 9, "run-1", 1),
        "root", C.DCommitted(), M.Just("root"), 2, M.Just("root"), 2)), "\n";
    print "IWAD01C7_MUT_ROWS_END\n";
  }
}
