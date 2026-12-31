module Policy exposing (decide)

{-| ACT-CLINEMM-OPD-02 — Pure, TOTAL classification kernel.

`decide : Facts -> PauseDiagnosis` is exhaustive over the closed writer set
and over the applied-stop evidence state. There is NO default/unknown arm
that can swallow a new constructor: the case expressions are total, so adding
a constructor breaks the build until it is classified.

THE ORDER IS FIXED AND FAIL-CLOSED:
  1. the committed WRITER IDENTITY decides the host-owned routes;
  2. the APPLIED runtime interruption is decided ONLY from argued applied
     evidence bound to the EXPECTED occurrence;
  3. everything else names the specific integrity fault.
-}

import Domain exposing (..)


{-| Classify one committed `resumable` publication. -}
decide : Facts -> PauseDiagnosis
decide facts =
    case facts.writerId of
        -- Host-owned operator interruption
        "controller-cancel-task" ->
            Caused OperatorInterruption

        "task-control-cancel-no-active-session" ->
            Caused OperatorInterruption

        -- Host-owned mode switch
        "mode-coordinator-mode-switch-resumable" ->
            Caused ModeSwitch

        -- Host-owned containment hold
        "session-event-turn-complete-containment-failed-resumable" ->
            Caused ContainmentHold

        -- Host-owned completion-barrier hold, carrying its reason
        "session-event-bcb-hold-resumable" ->
            Caused (CompletionBarrierHold (holdReasonOf facts.holdReason))

        -- Genuine older history restoration, no persisted cause
        "task-control-resumable-ask" ->
            RestoredLegacyInterruptedTask

        -- Accepted RUNTIME interruption: applied evidence decides
        "session-event-turn-complete-interrupted-resumable" ->
            decideRuntime facts

        -- Anything else is NOT a valid producer token
        _ ->
            DiagnosisIntegrityFault UnrecognizedProducerToken


{-| Decode the canonical hold reason the COMMITTING route asserted.

An absent or unrecognized token stays EXPLICIT (`HoldNone` is the route's own
`none`, `HoldUnrecognized` names a token outside the closed vocabulary). It
never silently becomes a different hold.
-}
holdReasonOf : Maybe String -> HoldReason
holdReasonOf maybeToken =
    case maybeToken of
        Nothing ->
            HoldUnrecognized

        Just token ->
            case token of
                "suppress_originating_completion" ->
                    HoldSuppressOriginatingCompletion

                "unresolved_containment_failure" ->
                    HoldUnresolvedContainmentFailure

                "owner_still_running" ->
                    HoldOwnerStillRunning

                "held_obligation" ->
                    HoldHeldObligation

                "outstanding_autonomous_work" ->
                    HoldOutstandingAutonomousWork

                "none" ->
                    HoldNone

                _ ->
                    HoldUnrecognized


{-| Classify the accepted RUNTIME interruption from APPLIED evidence ONLY.

The expected occurrence must have been supplied INDEPENDENTLY by the accepted
transition; without it no evidence can be bound, and that is a specific
integrity fault — never a guessed cause.
-}
decideRuntime : Facts -> PauseDiagnosis
decideRuntime facts =
    case facts.evidence of
        EvidenceIdentityMissing ->
            DiagnosisIntegrityFault MissingExpectedOccurrence

        EvidenceNone ->
            DiagnosisIntegrityFault NoMatchingAppliedTerminal

        EvidenceAmbiguous ->
            DiagnosisIntegrityFault AmbiguousAppliedTerminal

        EvidenceUnique evidence ->
            decideApplied evidence


{-| Classify one uniquely bound applied-stop record.

An applied stop is established ONLY by the runtime's own terminal application
facts (`aborted` + `applied`). A generic abnormal termination, a `requested`
or `not_applied` outcome is NOT the application of a stop.
-}
decideApplied : AppliedEvidence -> PauseDiagnosis
decideApplied evidence =
    if evidence.terminalStatus /= Just "aborted" then
        DiagnosisIntegrityFault NoMatchingAppliedTerminal

    else if evidence.terminalOutcome /= Just "applied" then
        DiagnosisIntegrityFault NoMatchingAppliedTerminal

    else
        case ( evidence.abortOrigin, evidence.stopAuthority, evidence.stopReason ) of
            ( Just "explicit_abort_request", _, _ ) ->
                Caused OperatorInterruption

            ( Just "runtime_controlled_stop", Just "terminal_authority", Just reason ) ->
                case reason of
                    "execution_stagnation_recovery_exhausted" ->
                        Caused StagnationRecoveryExhausted

                    "execution_stagnation_reconnaissance_continuation_exhausted" ->
                        Caused StagnationReconnaissanceExhausted

                    "execution_stagnation_recovery_undelivered" ->
                        Caused StagnationRecoveryUndelivered

                    "operator_cancellation" ->
                        Caused OperatorCancellation

                    _ ->
                        DiagnosisIntegrityFault UnrecognizedProducerToken

            ( Just "runtime_controlled_stop", Just "bounded_recovery_latch", Just reason ) ->
                if reason == "bounded_recovery_exhausted" then
                    Caused BoundedRecoveryExhausted

                else
                    DiagnosisIntegrityFault UnrecognizedProducerToken

            ( Just "runtime_controlled_stop", Just "observation_capacity", Just reason ) ->
                if reason == "observation_capacity_exhausted" then
                    Caused ObservationCapacityExhausted

                else
                    DiagnosisIntegrityFault UnrecognizedProducerToken

            ( Just "runtime_controlled_stop", Just "completion_gate", Just reason ) ->
                if completionHoldDeadEnd reason then
                    Caused CompletionHoldDeadEnd

                else
                    DiagnosisIntegrityFault UnrecognizedProducerToken

            ( Just "runtime_controlled_stop", Just "runtime_hook", Just reason ) ->
                decideRuntimeHook reason

            _ ->
                DiagnosisIntegrityFault UnrecognizedProducerToken


{-| The TWL hook reasons: the runtime's own typed token AND its exact
`<prefix>:<closed detail>` grammar. A string that merely CONTAINS a known
prefix elsewhere does NOT match.
-}
decideRuntimeHook : String -> PauseDiagnosis
decideRuntimeHook reason =
    if
        reason
            == "twl_work_plane_admission_denied"
            || reason
            == "twl_work_plane_admission_denied:work_plane_admission_denied"
    then
        Caused TwlWorkPlaneAdmissionDenied

    else if
        reason
            == "twl_control_plane_bound_exhausted"
            || reason
            == "twl_control_plane_bound_exhausted:no_item_owns_the_execution_quantum"
            || reason
            == "twl_control_plane_bound_exhausted:no_admissible_successor"
    then
        Caused TwlControlPlaneBoundExhausted

    else if startsWith "twl_completion_hold_dead_end" reason then
        Caused CompletionHoldDeadEnd

    else
        DiagnosisIntegrityFault UnrecognizedProducerToken


{-| The completion-hold dead-end token in its TWO closed forms.

  - the runtime's OWN typed token `completion_hold_dead_end`, recorded on the
    declared stop decision of the same execution occurrence;
  - the HOST completion gate's canonical bounded reason
    `<prefix><itemId>: <bounded prerequisite>` (prefix
    `twl_completion_hold_dead_end:`), which the predecessor TS classifier
    re-expressed into the prefixed form.

Both are the same CLOSED cause. Neither accepts a bare prefix, an embedded
prefix or any other string — those stay an explicit integrity fault.
-}
completionHoldDeadEnd : String -> Bool
completionHoldDeadEnd reason =
    reason == "completion_hold_dead_end"
        || (startsWith "twl_completion_hold_dead_end" reason
                && String.length reason > String.length "twl_completion_hold_dead_end"
           )


startsWith : String -> String -> Bool
startsWith prefix value =
    String.startsWith prefix value
