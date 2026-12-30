// ACT-CLINEMM-IWAD-01-C7 — BOUNDED REFINEMENT of F4 (commit-identity binding).
//
// Additive successor to iwad01c6.initial-allocation-correspondence.dfy. It closes
// the receiving-identity gap identified by independent review: the C6 EnsureInitial
// substituted the PROPOSED candidate for the committed owner
// (`case SOCommitted(_) => AllocState(true, Just(id))`), so it was an abstract
// proof under an unexpressed commit-binding premise rather than receiving-side
// identity correspondence.
//
// This refinement READS THE ACTUAL outcome owner and the independent committed
// readback, and credits ownership ONLY when a bound receipt matches the proposed
// candidate at one revision. It expresses the incumbent trusted relation as a
// precise, separately-qualified premise (a committed select_item returns the
// owner it committed and the readback agrees) instead of assuming the
// conclusion or discarding the observed owner.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE. No `assume`, no `{:axiom}`, no
// `verify false`. NOT a runtime dependency, NOT a second scheduler.
//
// Retains the C6 original module byte-identically via `include`.
include "iwad01c6.initial-allocation-correspondence.dfy"

module Iwad01C7CommitBinding {
  import M = Iwad01C6InitAllocation

  // Bound attempt identity and the receiving evidence shape.
  datatype BindId = BindId(
    sessionId: string,
    taskId: string,
    activation: nat,
    runId: string,
    round: nat
  )

  datatype Disposition = DCommitted | DRefused

  // The RECEIVING evidence observed at the seam: what was requested, the
  // ACTUAL returned outcome (owner + revision), and the INDEPENDENT committed
  // readback (owner + revision). `outcomeOwner` is whatever the kernel or
  // coordinator returned — never the proposed id by construction.
  datatype Receipt = Receipt(
    bind: BindId,
    proposed: string,
    disposition: Disposition,
    outcomeOwner: M.Maybe<string>,
    outcomeRevision: nat,
    readbackOwner: M.Maybe<string>,
    readbackRevision: nat
  )

  // The expected binding for THIS session's attempt (independent of any
  // receipt). A receipt must carry EXACTLY this binding to be a claim about
  // this attempt: a foreign/stale/session/task/activation/run/round mismatch
  // can never substantiate this session's allocation.
  function ExpectedBind(
    sessionId: string, taskId: string, activation: nat, runId: string, round: nat
  ): BindId {
    BindId(sessionId, taskId, activation, runId, round)
  }

  // Trusted premise (separately qualified, NOT assumed as a conclusion): a
  // receipt is an AUTHORIZED COMMITTED claim only when its binding matches the
  // expected binding, its disposition is a real commit, the ACTUAL returned
  // owner equals the proposed candidate, the INDEPENDENT readback owner equals
  // the proposed candidate, and both revisions agree.
  predicate BoundAndMatching(r: Receipt, expected: BindId) {
    r.bind == expected &&
    r.disposition == DCommitted &&
    r.outcomeOwner == M.Just(r.proposed) &&
    r.readbackOwner == M.Just(r.proposed) &&
    r.outcomeRevision == r.readbackRevision
  }

  // The attempt latch + the CURRENT committed owner observed at the receiving
  // seam. `owner` is the committed readback owner (Nothing until a real commit
  // established one); it is never fabricated from a proposal.
  datatype AllocState = AllocState(attempted: bool, owner: M.Maybe<string>)

  // -------------------------------------------------------------------------
  // C7 EnsureInitial — reads the ACTUAL outcome owner, never substitutes the
  // proposed candidate. The latch is set on the FIRST consideration regardless
  // of outcome (at most once per activation).
  // -------------------------------------------------------------------------
  function EnsureInitialC7(
    enabled: bool,
    m: M.Snapshot,
    st: AllocState,
    expected: BindId,
    r: Receipt
  ): AllocState {
    if st.attempted then st
    else if !enabled then st
    else if !M.GenuineInitial(m) then st
    else (
      var d := M.SelectUnique(m);
      match d
      case Unique(id) =>
        if r.proposed == id && BoundAndMatching(r, expected)
        then AllocState(true, r.outcomeOwner)   // the ACTUAL committed owner
        else AllocState(true, st.owner)         // latch set, NO credit
      case NoEligible => AllocState(true, st.owner)
      case Ambiguous(_) => AllocState(true, st.owner)
    )
  }

  // The work-plane admission consult: admission requires a genuinely committed
  // owner (a Just owner established by a real commit), never a proposal.
  function WorkPlaneAdmitsC7(committedOwner: M.Maybe<string>): bool {
    committedOwner.Just?
  }

  // -------------------------------------------------------------------------
  // F4a — matching authorized commit: the ACTUAL bound owner substantiates the
  // selected candidate/credit. No proposed-only authority.
  // -------------------------------------------------------------------------
  lemma F4a_MatchingCommitCreditsActualOwner(
    enabled: bool, m: M.Snapshot, st: AllocState, expected: BindId, r: Receipt
  )
    requires !st.attempted && enabled && M.GenuineInitial(m)
    requires M.SelectUnique(m) == M.Unique(r.proposed)
    requires BoundAndMatching(r, expected)
    ensures EnsureInitialC7(enabled, m, st, expected, r).owner == r.outcomeOwner
    ensures EnsureInitialC7(enabled, m, st, expected, r).owner == M.Just(r.proposed)
    ensures EnsureInitialC7(enabled, m, st, expected, r).attempted
  { }

  // F4a corollary: an owner change is ONLY ever a bound-and-matching commit of
  // the selected candidate — never the proposed id alone.
  lemma F4a_OwnerOnlyOnBoundMatchingCommit(
    enabled: bool, m: M.Snapshot, st: AllocState, expected: BindId, r: Receipt
  )
    requires EnsureInitialC7(enabled, m, st, expected, r).owner != st.owner
    ensures enabled && M.GenuineInitial(m) && !st.attempted
    ensures M.SelectUnique(m).Unique?
    ensures r.proposed == M.SelectUnique(m).itemId
    ensures BoundAndMatching(r, expected)
    ensures EnsureInitialC7(enabled, m, st, expected, r).owner == r.outcomeOwner
    ensures EnsureInitialC7(enabled, m, st, expected, r).owner == M.Just(r.proposed)
  { }

  // -------------------------------------------------------------------------
  // F4b — refusal: no new owner/charge under anticipated ownership; the bound
  // attempt latch prevents a repeat.
  // -------------------------------------------------------------------------
  lemma F4b_RefusalNoCredit(
    enabled: bool, m: M.Snapshot, st: AllocState, expected: BindId, r: Receipt
  )
    requires r.disposition == DRefused
    ensures EnsureInitialC7(enabled, m, st, expected, r).owner == st.owner
  { }

  lemma F4b_RefusalLatchPreventsRepeat(
    enabled: bool, m: M.Snapshot, st: AllocState, expected: BindId, r: Receipt
  )
    requires !st.attempted && enabled && M.GenuineInitial(m)
    requires r.disposition == DRefused
    ensures EnsureInitialC7(enabled, m, st, expected, r).attempted
    ensures EnsureInitialC7(enabled, m, st, expected, r).owner == st.owner
  { }

  lemma F4b_RepeatAfterRefusalNoChange(
    enabled: bool, m: M.Snapshot, st: AllocState, expected: BindId, r: Receipt
  )
    requires st.attempted
    ensures EnsureInitialC7(enabled, m, st, expected, r) == st
  { }

  // -------------------------------------------------------------------------
  // F4c — foreign/stale/mismatched identity binding, or missing/wrong receipt:
  // cannot substantiate this session's committed allocation.
  // -------------------------------------------------------------------------
  lemma F4c_ForeignBindNoCredit(
    enabled: bool, m: M.Snapshot, st: AllocState, expected: BindId, r: Receipt
  )
    requires r.bind != expected
    ensures EnsureInitialC7(enabled, m, st, expected, r).owner == st.owner
  { }

  lemma F4c_SessionMismatchNoCredit(
    enabled: bool, m: M.Snapshot, st: AllocState, expected: BindId, r: Receipt
  )
    requires r.bind.sessionId != expected.sessionId
    ensures EnsureInitialC7(enabled, m, st, expected, r).owner == st.owner
  { }

  lemma F4c_MismatchedOutcomeOwnerNoCredit(
    enabled: bool, m: M.Snapshot, st: AllocState, expected: BindId, r: Receipt
  )
    requires r.outcomeOwner != M.Just(r.proposed)
    ensures EnsureInitialC7(enabled, m, st, expected, r).owner == st.owner
  { }

  lemma F4c_MismatchedReadbackNoCredit(
    enabled: bool, m: M.Snapshot, st: AllocState, expected: BindId, r: Receipt
  )
    requires r.readbackOwner != M.Just(r.proposed)
    ensures EnsureInitialC7(enabled, m, st, expected, r).owner == st.owner
  { }

  lemma F4c_RevisionMismatchNoCredit(
    enabled: bool, m: M.Snapshot, st: AllocState, expected: BindId, r: Receipt
  )
    requires r.outcomeRevision != r.readbackRevision
    ensures EnsureInitialC7(enabled, m, st, expected, r).owner == st.owner
  { }

  // F4c: an otherwise-bound commit for a DIFFERENT candidate than the one
  // selected cannot credit this attempt.
  lemma F4c_WrongCandidateNoCredit(
    enabled: bool, m: M.Snapshot, st: AllocState, expected: BindId, r: Receipt
  )
    requires M.SelectUnique(m).Unique?
    requires r.proposed != M.SelectUnique(m).itemId
    ensures EnsureInitialC7(enabled, m, st, expected, r).owner == st.owner
  { }

  // -------------------------------------------------------------------------
  // F4d — duplicate/replay, cancellation and non-initial handling: conserved
  // attempt latch and readback, no duplicate selection/charge, no leakage.
  // -------------------------------------------------------------------------
  lemma F4d_DuplicateNoChange(
    enabled: bool, m: M.Snapshot, st: AllocState, expected: BindId, r: Receipt
  )
    requires st.attempted
    ensures EnsureInitialC7(enabled, m, st, expected, r) == st
  { }

  lemma F4d_CancelledNotGenuineNoAttempt(
    enabled: bool, m: M.Snapshot, st: AllocState, expected: BindId, r: Receipt
  )
    requires !M.GenuineInitial(m)
    ensures EnsureInitialC7(enabled, m, st, expected, r) == st
  { }

  lemma F4d_TerminalNotGenuineNoCredit(
    enabled: bool, m: M.Snapshot, st: AllocState, expected: BindId, r: Receipt
  )
    requires m.status != M.Initialized
    ensures EnsureInitialC7(enabled, m, st, expected, r) == st
  { }

  lemma F4d_SuspendedNotGenuineNoCredit(
    enabled: bool, m: M.Snapshot, st: AllocState, expected: BindId, r: Receipt
  )
    requires m.suspended
    ensures EnsureInitialC7(enabled, m, st, expected, r) == st
  { }

  lemma F4d_NoCreditWhenAlreadyOwned(
    enabled: bool, m: M.Snapshot, st: AllocState, expected: BindId, r: Receipt
  )
    requires m.activeItemId != M.Nothing
    ensures EnsureInitialC7(enabled, m, st, expected, r) == st
  { }

  // -------------------------------------------------------------------------
  // F4e — genuine owner at provider/admission: the owner consulted for
  // admission is the committed readback owner, never the proposal. Admission
  // and the credited allocation agree on the SAME owner.
  // -------------------------------------------------------------------------
  lemma F4e_AdmissionOwnerIsCommittedOwner(
    enabled: bool, m: M.Snapshot, st: AllocState, expected: BindId, r: Receipt
  )
    requires !st.attempted && enabled && M.GenuineInitial(m)
    requires M.SelectUnique(m) == M.Unique(r.proposed)
    requires BoundAndMatching(r, expected)
    ensures WorkPlaneAdmitsC7(EnsureInitialC7(enabled, m, st, expected, r).owner)
    ensures EnsureInitialC7(enabled, m, st, expected, r).owner == r.readbackOwner
  { }

  lemma F4e_NoAdmissionWithoutOwner(committedOwner: M.Maybe<string>)
    requires committedOwner == M.Nothing
    ensures !WorkPlaneAdmitsC7(committedOwner)
  { }

  lemma F4e_NoAdmissionUnderRefusal(
    enabled: bool, m: M.Snapshot, st: AllocState, expected: BindId, r: Receipt
  )
    requires r.disposition == DRefused
    requires st.owner == M.Nothing
    ensures EnsureInitialC7(enabled, m, st, expected, r).owner == M.Nothing
    ensures !WorkPlaneAdmitsC7(EnsureInitialC7(enabled, m, st, expected, r).owner)
  { }

  // -------------------------------------------------------------------------
  // Contrast: the C6 predecessor substituted the PROPOSED candidate for the
  // committed owner. A MODEL-LEVEL statement (the gap), not a production claim.
  // -------------------------------------------------------------------------
  lemma C6_SubstitutesProposed(
    s: M.Snapshot, st: AllocState, r: Receipt
  )
    requires M.GenuineInitial(s) && M.SelectUnique(s) == M.Unique(r.proposed)
    requires !st.attempted
    ensures M.EnsureInitial(true, s, M.AllocState(st.attempted, st.owner),
          M.SOCommitted("unrelated-owner")).owner == M.Just(r.proposed)
  { }
}
