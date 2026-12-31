// ACT-CLINEMM-IWAD-01-C6 — M1–M7 SEMANTIC MUTANTS of the frozen repaired
// classifier / selector / selection authority. Each mutant is a SINGLE
// semantic change from the verified baseline model
// (`iwad01c6.initial-allocation-correspondence.dfy`). They are ISOLATED
// qualification-only artifacts: they are never the runtime and never replace
// the baseline, which is re-run after the campaign.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
include "iwad01c6.initial-allocation-correspondence.dfy"

module Iwad01C6Mutants {
  import M = Iwad01C6InitAllocation

  predicate Guards(s: M.Snapshot) {
    s.status == M.Initialized && !s.suspended && s.activeItemId == M.Nothing &&
    s.roundsUsed == 0 && |s.sessionId| > 0
  }

  function LastOpIsInitialize(s: M.Snapshot): bool {
    match s.lastTransition
    case Nothing => false
    case Just(t) => t.op == "initialize"
  }

  // M1 — OLD ALL-PENDING predicate (the frozen C4-ablated predecessor).
  predicate M1(s: M.Snapshot) { M.PredecessorInitial(s) }

  // M2 — blanket Pending-or-InProgress: drops revision, identity and
  // yield/expiry/renewal guards.
  predicate M2(s: M.Snapshot) {
    Guards(s) &&
    M.RootCount(s.items) == 1 &&
    (forall i :: 0 <= i < |s.items| ==> s.items[i].itemId == "root" ==>
        s.items[i].parentItemId == M.Nothing && s.items[i].state == M.InProgress) &&
    (forall i :: 0 <= i < |s.items| ==> s.items[i].itemId != "root" ==> M.Continuable(s.items[i].state))
  }

  // M3 — revision-only: drops the exact initialization transition identity.
  predicate M3(s: M.Snapshot) {
    Guards(s) && s.revision == 1 &&
    M.RootCount(s.items) == 1 &&
    (forall i :: 0 <= i < |s.items| ==> s.items[i].itemId == "root" ==>
        s.items[i].parentItemId == M.Nothing && s.items[i].state == M.InProgress) &&
    (forall i :: 0 <= i < |s.items| ==> s.items[i].itemId != "root" ==> s.items[i].state == M.Pending) &&
    (forall i :: 0 <= i < |s.items| ==>
        s.items[i].charged == 0 && s.items[i].yieldCount == 0 &&
        M.ZeroOpt(s.items[i].expiryCount) && M.ZeroOpt(s.items[i].renewalCount))
  }

  // M4 — permissive identity: op == initialize ignoring session/revision binding.
  predicate M4(s: M.Snapshot) {
    Guards(s) && s.revision == 1 &&
    LastOpIsInitialize(s) &&
    M.RootCount(s.items) == 1 &&
    (forall i :: 0 <= i < |s.items| ==> s.items[i].itemId == "root" ==>
        s.items[i].parentItemId == M.Nothing && s.items[i].state == M.InProgress) &&
    (forall i :: 0 <= i < |s.items| ==> s.items[i].itemId != "root" ==> s.items[i].state == M.Pending) &&
    (forall i :: 0 <= i < |s.items| ==>
        s.items[i].charged == 0 && s.items[i].yieldCount == 0 &&
        M.ZeroOpt(s.items[i].expiryCount) && M.ZeroOpt(s.items[i].renewalCount))
  }

  // M5 — remove the material non-root-pending history guard.
  predicate M5(s: M.Snapshot) {
    Guards(s) && s.revision == 1 &&
    s.lastTransition == M.Just(M.InitTransition(s.sessionId)) &&
    M.RootCount(s.items) == 1 &&
    (forall i :: 0 <= i < |s.items| ==> s.items[i].itemId == "root" ==>
        s.items[i].parentItemId == M.Nothing && s.items[i].state == M.InProgress) &&
    (forall i :: 0 <= i < |s.items| ==>
        s.items[i].charged == 0 && s.items[i].yieldCount == 0 &&
        M.ZeroOpt(s.items[i].expiryCount) && M.ZeroOpt(s.items[i].renewalCount))
  }

  function FirstEligible(items: seq<M.Item>, s: M.Snapshot): string
    decreases items
  {
    if |items| == 0 then ""
    else if M.Eligible(s, items[0]) then items[0].itemId
    else FirstEligible(items[1..], s)
  }

  // M6 — choose the FIRST eligible when multiple (or accept none differently).
  function M6Select(s: M.Snapshot): M.Decision {
    var n := M.EligibleCountSeq(s, s.items);
    if n == 0 then M.NoEligible else M.Unique(FirstEligible(s.items, s))
  }

  // M7 — credit the owner on a REFUSED/duplicate outcome (bypass actual commit).
  function M7Ensure(enabled: bool, s: M.Snapshot, st: M.AllocState, o: M.SelectOutcome): M.AllocState {
    if st.attempted then st
    else if !enabled then st
    else if !M.GenuineInitial(s) then st
    else (
      var d := M.SelectUnique(s);
      match d
      case Unique(id) => M.AllocState(true, M.Just(id))
      case NoEligible => M.AllocState(true, st.owner)
      case Ambiguous(_) => M.AllocState(true, st.owner)
    )
  }
}
