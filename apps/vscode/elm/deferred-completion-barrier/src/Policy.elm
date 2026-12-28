module Policy exposing
    ( decide
    )


{-| Pure decision kernel for the E3.1 post-await transition.

ACT-CLINEMM-ELM-SEAM08-DEFERRED-COMPLETION-BARRIER-AUTHORITY-MIGRATION (C2 / C5 / C6):

  This module owns the BOUNDED E3.1 decision in
  `SdkSessionEventCoordinator.enqueueCompletionContinuationIfHeld`.
  The full TS predecessor decision was a single conditional
  cascade (sdk-session-event-coordinator.ts:1633-1685):

    P0  (always applied) factsIsExpected check (in Domain)
    P1  identity mismatch  -> RejectStaleIdentity
    P2  marker absent      -> RejectStaleIdentity MarkerAbsent
    P3  REARM dedupe pinned -> SuppressDuplicate
    P4  held set is empty   -> PreserveBarrier
    P5  otherwise           -> PermitEnqueue { mustClearRearm = (prior != null) }

  Every precedence below corresponds to one production branch
  in the TS predecessor. The closed `BarrierDirective` sum is
  the SOLE output. The TS adapter routes the directive to the
  existing host effects (no new effects, no new fields).

  C6 invariant: the kernel is a pure projection
  `Facts -> BarrierDirective`. It does NOT mutate the host's
  REARM dedupe slot, the marker, the held-set store, or the
  continuation-callback outcome. The TS adapter performs the
  effect AFTER commit-time identity revalidation (C5).
-}
import Domain exposing (..)


{-| E3.1 decision. See module docs for the full precedence.
-}
decide : Facts -> BarrierDirective
decide facts =
    case facts.authoritySource of
        MarkerBound ->
            decideMarkerBound facts

        IndependentResultDrain ->
            decideIndependentResultDrain facts


{-| ACT-CLINEMM-STQ-01-C5: the incumbent marker-bound decision, unchanged
(P1–P6). No ordering, reason or payload was relaxed.
-}
decideMarkerBound : Facts -> BarrierDirective
decideMarkerBound facts =
    -- P1: identity must match between the live session/task and
    -- the marker's session/task.
    if facts.sessionId /= facts.markerSessionId then
        RejectStaleIdentity { reason = SessionIdentityMismatch }

    else if not (sameTaskIdentity facts.taskId facts.markerTaskId) then
        RejectStaleIdentity { reason = TaskIdentityMismatch }

    -- P2: marker must be present at the consult point.
    else if not facts.liveMarkerPresent then
        RejectStaleIdentity { reason = MarkerAbsent }

    -- P3: epoch must match.
    else if facts.markerEpoch /= facts.currentEpoch then
        RejectStaleIdentity { reason = EpochMismatch }

    -- P4: REARM dedupe is pinned to the current dedupe key.
    else if facts.lastContinuationSessionEpoch == Just facts.continuationSessionEpoch then
        SuppressDuplicate

    -- P5: held set is empty.
    else if facts.heldJobCount <= 0 then
        PreserveBarrier

    -- P6: permit.
    else
        PermitEnqueue
            { mustClearRearm =
                case facts.priorHeldSetSorted of
                    Just _ ->
                        True

                    Nothing ->
                        False
            }


{-| ACT-CLINEMM-STQ-01-C5: the independent result-drain decision.

A successful-completion marker is NOT required for the host's OWN required
result-observation obligation. Its absence is NOT entitlement either: the
drain is admitted ONLY when the host positively established
`entitlementEvidence == EntitlementPositive` (owner-scoped unconsumed
terminal result count AND non-empty owned job roster for the CURRENT owner).
All other incumbent fences are conserved: the REARM dedupe (P4) and the
non-empty held set (P5) still apply, and the payload shape is unchanged.

Fail-closed: a missing/unknown entitlement fact rejects (EntitlementAbsent).
The drain path never authorizes a successful completion — the completion
commit is gated by the marker, which is absent here.
-}
decideIndependentResultDrain : Facts -> BarrierDirective
decideIndependentResultDrain facts =
    if facts.entitlementEvidence /= EntitlementPositive then
        RejectStaleIdentity { reason = EntitlementAbsent }

    else if facts.lastContinuationSessionEpoch == Just facts.continuationSessionEpoch then
        SuppressDuplicate

    else if facts.heldJobCount <= 0 then
        PreserveBarrier

    else
        PermitEnqueue
            { mustClearRearm =
                case facts.priorHeldSetSorted of
                    Just _ ->
                        True

                    Nothing ->
                        False
            }



{-| Task-identity match. Both `Nothing` (no task yet) and
matching `Just taskId` count as a match; a partial mismatch
(e.g. one side Nothing and the other Just) is a mismatch.
-}
sameTaskIdentity : Maybe String -> Maybe String -> Bool
sameTaskIdentity live marker =
    case ( live, marker ) of
        ( Nothing, Nothing ) ->
            True

        ( Just a, Just b ) ->
            a == b

        ( Nothing, Just _ ) ->
            False

        ( Just _, Nothing ) ->
            False

