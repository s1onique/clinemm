/**
 * ACT-CLINEMM-AA-05-32-C4-C3-W02-FIXTURE-CORRESPONDENCE-AND-BOUNDED-SOURCE-CLOSURE-01
 * W3 additive formal refinement: the RECEIVING projection (MODEL_ONLY).
 *
 * WHY THIS REFINEMENT EXISTS (recorded, executable RED mismatch on the frozen relation):
 * the frozen residual relation `DispatchEffect(request, resp, consumed, receivingPrerequisites)`
 * collapses a blocked receiving prerequisite to `Effect(0, 0)`, so it CANNOT represent the
 * MEASURED W2 observation `A04_BLOCKED_PREREQUISITE` (`prepareAttemptDelta=1`,
 * `fixtureStartDelta=0`: a counted prepare ATTEMPT with NO fixture start). The measurement is
 * the RED mismatched case; this file is the bounded additive refinement.
 *
 * The frozen residual model `aa0532c4c2.w02-residual-composition.dfy` is NOT edited: its bytes
 * and inherited proofs are preserved. `MayDispatch` (the admission predicate) is reused
 * verbatim; only the receiving EFFECT is refined so that an attempt and a start are separate
 * quantities. A qualification-domain correction, not a production redesign.
 */
include "aa0532c4c2.w02-residual-composition.dfy"

module AA0532C4C3W02Receiving {

  import opened AA0532C4C2W02

  /**
   * Refined receiving effect. The admission predicate is the frozen `MayDispatch`.
   * A permitted dispatch ATTEMPTS exactly once. The START happens only when the receiving
   * prerequisite (fixture backend `prepare`) succeeds; a blocked prerequisite is therefore a
   * counted attempt with no start. A non-permitted request never attempts.
   */
  function ReceivingEffect(request: string, resp: Response, alreadyConsumed: bool, prepareSucceeds: bool): Effect {
    if MayDispatch(request, resp, alreadyConsumed) then
      if prepareSucceeds then Effect(1, 1) else Effect(1, 0)
    else
      Effect(0, 0)
  }

  // ---- R1: no admission => no attempt (pending / denied / foreign / consumed)
  lemma R1_PendingHasNoAttempt(request: string, alreadyConsumed: bool, prepareSucceeds: bool)
    ensures ReceivingEffect(request, RespPending(request), alreadyConsumed, prepareSucceeds) == Effect(0, 0)
  {
  }

  lemma R1_DeniedHasNoAttempt(request: string, alreadyConsumed: bool, prepareSucceeds: bool)
    ensures ReceivingEffect(request, RespDenied(request), alreadyConsumed, prepareSucceeds) == Effect(0, 0)
  {
  }

  lemma R1_ForeignResponseHasNoAttempt(request: string, other: string, alreadyConsumed: bool, prepareSucceeds: bool)
    requires other != request
    ensures ReceivingEffect(request, RespApproved(other), alreadyConsumed, prepareSucceeds) == Effect(0, 0)
  {
  }

  lemma R1_ConsumedApprovalHasNoAttempt(request: string, prepareSucceeds: bool)
    ensures ReceivingEffect(request, RespApproved(request), true, prepareSucceeds) == Effect(0, 0)
  {
  }

  // ---- R2: a matched approved request ATTEMPTS once; the start depends on the prerequisite
  lemma R2_MatchedApprovalBlockedPrepareAttemptsWithoutStart(request: string)
    ensures ReceivingEffect(request, RespApproved(request), false, false) == Effect(1, 0)
  {
  }

  lemma R2_MatchedApprovalPreparedDispatchesOnce(request: string)
    ensures ReceivingEffect(request, RespApproved(request), false, true) == Effect(1, 1)
  {
  }

  // ---- R3: conservation — a start always has an attempt; at most one of each
  lemma R3_StartImpliesAttempt(request: string, resp: Response, alreadyConsumed: bool, prepareSucceeds: bool)
    ensures ReceivingEffect(request, resp, alreadyConsumed, prepareSucceeds).starts
              <= ReceivingEffect(request, resp, alreadyConsumed, prepareSucceeds).attempts
    ensures ReceivingEffect(request, resp, alreadyConsumed, prepareSucceeds).attempts <= 1
    ensures ReceivingEffect(request, resp, alreadyConsumed, prepareSucceeds).starts <= 1
  {
  }

  // ---- R4: agreement with the FROZEN relation wherever the frozen relation is honest
  // (a permitted request whose receiving prerequisite succeeds has one attempt and one start;
  //  everything else has none in BOTH relations).
  lemma R4_AgreementWithFrozenWhenPrepared(request: string, resp: Response, alreadyConsumed: bool)
    ensures ReceivingEffect(request, resp, alreadyConsumed, true) == DispatchEffect(request, resp, alreadyConsumed, true)
  {
  }

  // ---- R5: a handled no-op is NOT an approval — it confers no dispatch at all
  lemma R5_HandledNoopIsNotApproval(request: string, other: string)
    requires other != request
    ensures !MayDispatch(request, RespApproved(other), false)
    ensures ReceivingEffect(request, RespApproved(other), false, true) == Effect(0, 0)
  {
  }

  // ---- truth about the READ side that the conservation control relies on
  lemma R5_ReadAuthorityConfersNoWriteNorRevert()
    ensures !GrantsWrite(FromReadAndTaskAll())
    ensures !GrantsRevert(FromReadAndTaskAll())
  {
  }

  // ---- non-vacuity witnesses (the refined relation is inhabited in every phase)
  lemma PositiveBlockedAttemptWithoutStartExists()
    ensures exists r: string :: ReceivingEffect(r, RespApproved(r), false, false) == Effect(1, 0)
  {
    assert ReceivingEffect("req-blocked", RespApproved("req-blocked"), false, false) == Effect(1, 0);
  }

  lemma PositivePreparedDispatchExists()
    ensures exists r: string :: ReceivingEffect(r, RespApproved(r), false, true) == Effect(1, 1)
  {
    assert ReceivingEffect("req-ok", RespApproved("req-ok"), false, true) == Effect(1, 1);
  }

  lemma PositiveNoAttemptExists()
    ensures exists r: string :: ReceivingEffect(r, RespPending(r), false, true) == Effect(0, 0)
  {
    assert ReceivingEffect("req-pending", RespPending("req-pending"), false, true) == Effect(0, 0);
  }
}
