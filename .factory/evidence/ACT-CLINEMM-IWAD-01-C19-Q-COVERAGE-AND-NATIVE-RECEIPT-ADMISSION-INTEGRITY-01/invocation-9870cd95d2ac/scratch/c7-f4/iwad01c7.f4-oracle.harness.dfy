// ACT-CLINEMM-IWAD-01-C7 — C7 F4 COMMIT-IDENTITY ORACLE HARNESS (executable).
// Declared roster of F4 receiving cases evaluated by the VERIFIED C7 model.
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
include "iwad01c7.commit-identity-binding.dfy"

module Iwad01C7F4OracleHarness {
  import M = Iwad01C6InitAllocation
  import C = Iwad01C7CommitBinding

  function BoolTag(b: bool): string { if b then "true" else "false" }
  function OwnerTag(o: M.Maybe<string>): string {
    match o
    case Nothing => "none"
    case Just(id) => "owner:" + id
  }
  function NatStr(n: nat): string {
    if n < 10 then Digits(n) else NatStr(n / 10) + Digits(n % 10)
  }
  function Digits(d: nat): string {
    if d == 0 then "0" else if d == 1 then "1" else if d == 2 then "2" else if d == 3 then "3"
    else if d == 4 then "4" else if d == 5 then "5" else if d == 6 then "6" else if d == 7 then "7"
    else if d == 8 then "8" else "9"
  }

  // A canonical genuine initial snapshot (revision 1, root InProgress).
  function GenuineSnap(): M.Snapshot {
    M.Snapshot("session-iwad-c7", 1, M.Initialized, false, M.Nothing, 0,
      M.Just(M.TransId("session-iwad-c7", 1, "initialize")),
      [M.Item("root", M.Nothing, M.InProgress, 0, 0, M.Just(0), M.Just(0), M.Nothing, [], [])])
  }
  function Expected(): C.BindId {
    C.ExpectedBind("session-iwad-c7", "task-iwad-c7", 1, "run-1", 1)
  }

  // Row: model outcome for a case, over the ACTUAL (not proposed-only) receipt.
  function Row(
    id: string,
    st: C.AllocState,
    r: C.Receipt
  ): string {
    var res := C.EnsureInitialC7(true, GenuineSnap(), st, Expected(), r);
    "F4ROW|id=" + id +
    "|proposed=" + r.proposed +
    "|outcomeOwner=" + OwnerTag(r.outcomeOwner) +
    "|readbackOwner=" + OwnerTag(r.readbackOwner) +
    "|outcomeRev=" + NatStr(r.outcomeRevision) +
    "|readbackRev=" + NatStr(r.readbackRevision) +
    "|credited=" + OwnerTag(res.owner) +
    "|attempted=" + BoolTag(res.attempted) +
    "|admits=" + BoolTag(C.WorkPlaneAdmitsC7(res.owner))
  }

  method Emit(id: string, st: C.AllocState, r: C.Receipt) {
    print Row(id, st, r), "\n";
  }

  // A matching commit receipt for the selected candidate "root".
  function MatchReceipt(): C.Receipt {
    C.Receipt(Expected(), "root", C.DCommitted(), M.Just("root"), 2, M.Just("root"), 2)
  }
  function RefusedReceipt(): C.Receipt {
    C.Receipt(Expected(), "root", C.DRefused(), M.Nothing, 1, M.Nothing, 1)
  }

  method Main() {
    print "IWAD01C7_F4_ROWS_BEGIN\n";
    var stFresh := C.AllocState(false, M.Nothing);
    var stLatched := C.AllocState(true, M.Nothing);
    print Row("F4A-MATCH", stFresh, MatchReceipt()), "\n";
    print Row("F4B-REFUSED", stFresh, RefusedReceipt()), "\n";
    print Row("F4B-DUPLICATE", stLatched, MatchReceipt()), "\n";
    // Foreign/stale binding controls.
    print Row("F4C-FOREIGN-BIND", stFresh,
      C.Receipt(C.ExpectedBind("other-session", "task-iwad-c7", 1, "run-1", 1),
        "root", C.DCommitted(), M.Just("root"), 2, M.Just("root"), 2)), "\n";
    print Row("F4C-STALE-ACTIVATION", stFresh,
      C.Receipt(C.ExpectedBind("session-iwad-c7", "task-iwad-c7", 9, "run-1", 1),
        "root", C.DCommitted(), M.Just("root"), 2, M.Just("root"), 2)), "\n";
    print Row("F4C-OUTCOME-MISMATCH", stFresh,
      C.Receipt(Expected(), "root", C.DCommitted(), M.Just("spec-a"), 2, M.Just("root"), 2)), "\n";
    print Row("F4C-READBACK-MISMATCH", stFresh,
      C.Receipt(Expected(), "root", C.DCommitted(), M.Just("root"), 2, M.Just("spec-a"), 2)), "\n";
    print Row("F4C-REVISION-MISMATCH", stFresh,
      C.Receipt(Expected(), "root", C.DCommitted(), M.Just("root"), 3, M.Just("root"), 2)), "\n";
    print Row("F4C-WRONG-CANDIDATE", stFresh,
      C.Receipt(Expected(), "spec-a", C.DCommitted(), M.Just("spec-a"), 2, M.Just("spec-a"), 2)), "\n";
    // Duplicate / non-initial / cancellation handling.
    print Row("F4D-ALREADY-OWNED", C.AllocState(false, M.Just("root")), MatchReceipt()), "\n";
    print "IWAD01C7_F4_ROWS_END\n";
  }
}
