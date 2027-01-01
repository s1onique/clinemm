module Policy exposing (decide, decideLifecycle)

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


{-| ACT-CLINEMM-OPD-03-C4 (I01/I05/I10 C4 refinement) — decide the CLOSED
lifecycle and its EXPLICIT permitted effect from the diagnosis PLUS the
independently produced host facts.

This is the lifecycle authority. It is NOT a second diagnosis: the diagnosis
remains separate typed data, and a diagnosis fault never becomes an actionable
pause or a terminal claim.

Conservation rules encoded here:
  - only an independently ACTIONABLE cause reaches `LifecycleActionablePause`
    (I05): an operator interruption, an operator cancellation, or an explicit
    mode switch. A hold reason, an exhausted budget, a missing result or a
    diagnosis fault NEVER does;
  - an owned, retained, consumable result keeps its ordered nonterminal
    finalization (I09/I12) — no premature terminalization;
  - an applied, attributed completion dead end with no eligible continuation
    ends as `TerminalBlocked` (I04), never as an actionable pause;
  - exhausted recovery authority ends honestly as
    `TerminalInternalExecutionError` (I12).
-}
decideLifecycle : Facts -> LifecycleFacts -> LifecycleDecision
decideLifecycle facts lifecycleFacts =
    case decide facts of
        DiagnosisIntegrityFault fault ->
            if lifecycleFacts.reconciliationAvailable then
                if lifecycleFacts.ownerStillActive then
                    { lifecycle = LifecycleRecovering
                    , effect = EffectNoOp
                    }

                else
                    { lifecycle = LifecycleRecovering
                    , effect = EffectAdmitReconciliation
                    }

            else
                -- I12/I08: the bounded reconciliation authority is SPENT (or
                -- durably unknown). The fault establishes no applied stop and
                -- no cause, so it cannot become a pause, a resume or a
                -- fabricated dead end — the accepted owner ends honestly.
                exhausted lifecycleFacts (faultCode fault)

        RestoredLegacyInterruptedTask ->
            { lifecycle = LifecycleRecovering
            , effect = EffectNoOp
            }

        Caused cause ->
            decideCausedLifecycle cause lifecycleFacts


decideCausedLifecycle : PauseCause -> LifecycleFacts -> LifecycleDecision
decideCausedLifecycle cause lifecycleFacts =
    case cause of
        OperatorInterruption ->
            actionablePause OperatorInterruption

        OperatorCancellation ->
            actionablePause OperatorCancellation

        ModeSwitch ->
            actionablePause ModeSwitch

        ContainmentHold ->
            holdOrRecover lifecycleFacts

        CompletionBarrierHold _ ->
            holdOrRecover lifecycleFacts

        CompletionHoldDeadEnd ->
            if lifecycleFacts.heldOwnerResultConsumable then
                { lifecycle = LifecycleFinalizing
                , effect = EffectHoldFinalization
                }

            else
                terminalBlocked "completion_hold_dead_end"

        -- CONSERVED incumbent stagnation/observation policy (OPD-02 W3):
        -- these controlled stops are OPERATOR-VISIBLE with their exact
        -- stagnation cause, and the operator's own decision to continue is a
        -- legitimate independent action. Terminalising them would destroy a
        -- lawful operator action and break the conserved policy (I05, E16).
        StagnationRecoveryExhausted ->
            actionablePause StagnationRecoveryExhausted

        StagnationReconnaissanceExhausted ->
            actionablePause StagnationReconnaissanceExhausted

        StagnationRecoveryUndelivered ->
            actionablePause StagnationRecoveryUndelivered

        -- The OPD-03 bounded-recovery budget is NOT an actionable authority:
        -- it ends honestly as terminal (I05/I12).
        BoundedRecoveryExhausted ->
            exhausted lifecycleFacts "bounded_recovery_exhausted"

        ObservationCapacityExhausted ->
            actionablePause ObservationCapacityExhausted

        -- The TWL admission causes are INDEPENDENTLY ACTIONABLE operator
        -- authorities: the operator can allocate/admit the work that the
        -- prerequisite names (the incumbent OPD-02 conservation matrix shows
        -- the specific operator action and its plain-language prerequisite).
        -- Terminalising them would destroy a lawful operator action (I05, E26).
        TwlControlPlaneBoundExhausted ->
            actionablePause TwlControlPlaneBoundExhausted

        TwlWorkPlaneAdmissionDenied ->
            actionablePause TwlWorkPlaneAdmissionDenied


{-| An independently actionable operator authority: what the operator can do is
their own explicit decision, and the prerequisite it resolves is that decision.
-}
actionablePause : PauseCause -> LifecycleDecision
actionablePause cause =
    { lifecycle = LifecycleActionablePause cause
    , effect = EffectAdmitActionablePause cause
    }


{-| A recoverable hold is NOT a dead end (I09) and NOT operator-actionable
(I05: a hold reason alone authorises nothing). A consumable owned result keeps
its ordered finalization; otherwise the hold stays autonomous.
-}
holdOrRecover : LifecycleFacts -> LifecycleDecision
holdOrRecover lifecycleFacts =
    if lifecycleFacts.heldOwnerResultConsumable then
        { lifecycle = LifecycleFinalizing
        , effect = EffectHoldFinalization
        }

    else
        { lifecycle = LifecycleRecovering
        , effect = EffectNoOp
        }


{-| Exhausted recovery authority is NOT an actionable pause. A consumable owned
result still finalizes; otherwise the accepted owner ends honestly.
-}
exhausted : LifecycleFacts -> String -> LifecycleDecision
exhausted lifecycleFacts code =
    if lifecycleFacts.heldOwnerResultConsumable then
        { lifecycle = LifecycleFinalizing
        , effect = EffectHoldFinalization
        }

    else
        { lifecycle = LifecycleTerminal (TerminalInternalExecutionError code)
        , effect = EffectPublishTerminal (TerminalInternalExecutionError code)
        }


terminalBlocked : String -> LifecycleDecision
terminalBlocked code =
    { lifecycle = LifecycleTerminal (TerminalBlocked code)
    , effect = EffectPublishTerminal (TerminalBlocked code)
    }


{-| The exact closed code of a diagnosis integrity fault, carried into the
honest non-success so the retained diagnostic detail is never lost or renamed.
-}
faultCode : PauseIntegrityFault -> String
faultCode fault =
    case fault of
        MissingExpectedOccurrence ->
            "missing_expected_occurrence"

        NoMatchingAppliedTerminal ->
            "no_matching_applied_terminal"

        AmbiguousAppliedTerminal ->
            "ambiguous_applied_terminal"

        UnrecognizedProducerToken ->
            "unrecognized_producer_token"

        PublicationIdentityMismatch ->
            "publication_identity_mismatch"

        KernelExecutionFailure ->
            "kernel_execution_failure"
