// ACT-CLINEMM-IWAD-01-C7 — narrow semantic mutants around the F4 binding gap.
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
//
// M7a — substitute the proposed candidate for the ACTUAL outcome owner / erase
//       outcome-owner equality: credit `Just(proposed)` on disposition committed
//       ignoring outcomeOwner/readback equality.
// M7b — credit an actual REFUSAL (or repeat an attempted activation) even
//       without a commit: credit the proposed candidate on DRefused.
// M7c — ignore the identity BINDING (session/task/activation/run/round): credit
//       a commit whose bind != expected.
include "iwad01c7.commit-identity-binding.dfy"

module Iwad01C7Mutants {
  import M = Iwad01C6InitAllocation
  import C = Iwad01C7CommitBinding

  // M7a: credit proposed on commit, ignoring the actual owner/readback.
  function M7aEnsure(
    enabled: bool, m: M.Snapshot, st: C.AllocState, expected: C.BindId, r: C.Receipt
  ): C.AllocState {
    if st.attempted then st
    else if !enabled then st
    else if !M.GenuineInitial(m) then st
    else (
      var d := M.SelectUnique(m);
      match d
      case Unique(id) =>
        if r.disposition == C.DCommitted()
        then C.AllocState(true, M.Just(id))   // MUTANT: proposed id, owner ignored
        else C.AllocState(true, st.owner)
      case NoEligible => C.AllocState(true, st.owner)
      case Ambiguous(_) => C.AllocState(true, st.owner)
    )
  }

  // M7b: credit proposed even on a REFUSAL (no commit).
  function M7bEnsure(
    enabled: bool, m: M.Snapshot, st: C.AllocState, expected: C.BindId, r: C.Receipt
  ): C.AllocState {
    if st.attempted then st
    else if !enabled then st
    else if !M.GenuineInitial(m) then st
    else (
      var d := M.SelectUnique(m);
      match d
      case Unique(id) =>
        if r.proposed == id && r.disposition == C.DCommitted() && C.BoundAndMatching(r, expected)
        then C.AllocState(true, r.outcomeOwner)
        else C.AllocState(true, M.Just(id))   // MUTANT: credit even on refusal
      case NoEligible => C.AllocState(true, st.owner)
      case Ambiguous(_) => C.AllocState(true, st.owner)
    )
  }

  // M7c: ignore the identity binding (accept a foreign/stale bind).
  function M7cEnsure(
    enabled: bool, m: M.Snapshot, st: C.AllocState, expected: C.BindId, r: C.Receipt
  ): C.AllocState {
    if st.attempted then st
    else if !enabled then st
    else if !M.GenuineInitial(m) then st
    else (
      var d := M.SelectUnique(m);
      match d
      case Unique(id) =>
        if r.proposed == id &&
           r.disposition == C.DCommitted() &&
           r.outcomeOwner == M.Just(r.proposed) &&
           r.readbackOwner == M.Just(r.proposed) &&
           r.outcomeRevision == r.readbackRevision
        then C.AllocState(true, r.outcomeOwner)   // MUTANT: bind NOT checked
        else C.AllocState(true, st.owner)
      case NoEligible => C.AllocState(true, st.owner)
      case Ambiguous(_) => C.AllocState(true, st.owner)
    )
  }
}
