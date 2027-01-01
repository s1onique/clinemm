module Codec exposing
    ( envelopeFromString
    , envelopeToOutbound
    , PauseEnvelope
    , LifecycleEnvelope
    , lifecycleEnvelopeFromString
    , lifecycleToOutbound
    )

{-| ACT-CLINEMM-OPD-02 — Strict wire codec for the pause-authority kernel.

The INBOUND decode is FAIL-CLOSED: an unknown evidence-state tag, a
wrong-typed field or a missing required field is a decode ERROR, never a
coerced default. The TS adapter turns such an error into the explicit
`KernelExecutionFailure` integrity fault.

The OUTBOUND encode is CLOSED: every diagnosis constructor has one wire
shape and there is no generic arm.
-}

import Domain exposing (..)
import Json.Decode as Decode
import Json.Encode as Encode exposing (Value)


type alias PauseEnvelope =
    { requestId : String
    , facts : Facts
    }


{-| Decode one inbound envelope from the JSON STRING the host sent. -}
envelopeFromString : String -> Result Decode.Error PauseEnvelope
envelopeFromString jsonString =
    Decode.decodeString envelopeDecoder jsonString


envelopeDecoder : Decode.Decoder PauseEnvelope
envelopeDecoder =
    Decode.map2 PauseEnvelope
        (Decode.field "requestId" Decode.string)
        (Decode.field "facts" factsDecoder)


factsDecoder : Decode.Decoder Facts
factsDecoder =
    Decode.map4 Facts
        (Decode.field "writerId" Decode.string)
        (Decode.field "expectedOccurrence" (Decode.nullable Decode.string))
        (Decode.field "holdReason" (Decode.nullable Decode.string))
        (Decode.field "evidence" evidenceDecoder)


evidenceDecoder : Decode.Decoder EvidenceState
evidenceDecoder =
    Decode.field "state" Decode.string
        |> Decode.andThen
            (\state ->
                case state of
                    "identity_missing" ->
                        Decode.succeed EvidenceIdentityMissing

                    "none" ->
                        Decode.succeed EvidenceNone

                    "ambiguous" ->
                        Decode.succeed EvidenceAmbiguous

                    "unique" ->
                        Decode.map EvidenceUnique appliedEvidenceDecoder

                    other ->
                        Decode.fail ("unknown evidence state tag: " ++ other)
            )


appliedEvidenceDecoder : Decode.Decoder AppliedEvidence
appliedEvidenceDecoder =
    Decode.map5 AppliedEvidence
        (Decode.field "terminalStatus" (Decode.nullable Decode.string))
        (Decode.field "terminalOutcome" (Decode.nullable Decode.string))
        (Decode.field "abortOrigin" (Decode.nullable Decode.string))
        (Decode.field "stopAuthority" (Decode.nullable Decode.string))
        (Decode.field "stopReason" (Decode.nullable Decode.string))


{-| Encode the closed diagnosis for one request. -}
envelopeToOutbound : String -> PauseDiagnosis -> Value
envelopeToOutbound requestId diagnosis =
    Encode.object
        [ ( "kind", Encode.string "diagnosis" )
        , ( "requestId", Encode.string requestId )
        , ( "diagnosis", encodeDiagnosis diagnosis )
        ]


encodeDiagnosis : PauseDiagnosis -> Value
encodeDiagnosis diagnosis =
    case diagnosis of
        Caused cause ->
            Encode.object
                [ ( "kind", Encode.string "caused" )
                , ( "cause", encodeCause cause )
                ]

        RestoredLegacyInterruptedTask ->
            Encode.object [ ( "kind", Encode.string "restored_legacy_interrupted_task" ) ]

        DiagnosisIntegrityFault fault ->
            Encode.object
                [ ( "kind", Encode.string "integrity_fault" )
                , ( "fault", Encode.string (encodeFault fault) )
                ]


encodeCause : PauseCause -> Value
encodeCause cause =
    case cause of
        OperatorInterruption ->
            Encode.string "operator_interruption"

        ModeSwitch ->
            Encode.string "mode_switch"

        ContainmentHold ->
            Encode.string "containment_hold"

        CompletionBarrierHold reason ->
            Encode.object
                [ ( "cause", Encode.string "completion_barrier_hold" )
                , ( "holdReason", Encode.string (encodeHoldReason reason) )
                ]

        StagnationRecoveryExhausted ->
            Encode.string "execution_stagnation_exhausted"

        StagnationReconnaissanceExhausted ->
            -- ACT-CLINEMM-OPD-02 — CONSERVE the closed ESPC-03-C1-C2 decision:
            -- the independent reconnaissance cause stays in the incumbent
            -- stagnation CATEGORY, and the precise limit is carried in the
            -- bounded `detail.stopReasonCode` (which the presentation reads to
            -- select the truthful reconnaissance label). The Elm-side
            -- distinction is retained; the WIRE category is the incumbent one.
            Encode.string "execution_stagnation_exhausted"

        StagnationRecoveryUndelivered ->
            Encode.string "execution_stagnation_undelivered"

        BoundedRecoveryExhausted ->
            Encode.string "bounded_recovery_exhausted"

        ObservationCapacityExhausted ->
            Encode.string "observation_capacity_exhausted"

        CompletionHoldDeadEnd ->
            Encode.string "completion_hold_dead_end"

        TwlControlPlaneBoundExhausted ->
            Encode.string "twl_control_plane_bound_exhausted"

        TwlWorkPlaneAdmissionDenied ->
            Encode.string "twl_work_plane_admission_denied"

        OperatorCancellation ->
            Encode.string "operator_cancellation"


encodeHoldReason : HoldReason -> String
encodeHoldReason reason =
    case reason of
        HoldSuppressOriginatingCompletion ->
            "suppress_originating_completion"

        HoldUnresolvedContainmentFailure ->
            "unresolved_containment_failure"

        HoldOwnerStillRunning ->
            "owner_still_running"

        HoldHeldObligation ->
            "held_obligation"

        HoldOutstandingAutonomousWork ->
            "outstanding_autonomous_work"

        HoldNone ->
            "none"

        HoldUnrecognized ->
            "unrecognized"


encodeFault : PauseIntegrityFault -> String
encodeFault fault =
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


{-| ACT-CLINEMM-OPD-03-C4 — the lifecycle envelope: the diagnosis facts PLUS the
INDEPENDENTLY PRODUCED host facts the lifecycle decision needs. Decoding is
fail-closed exactly like the diagnosis envelope: a missing or wrong-typed host
fact is a decode ERROR, never a defaulted `False`.
-}
type alias LifecycleEnvelope =
    { requestId : String
    , facts : Facts
    , lifecycleFacts : LifecycleFacts
    }


lifecycleEnvelopeFromString : String -> Result Decode.Error LifecycleEnvelope
lifecycleEnvelopeFromString jsonString =
    Decode.decodeString lifecycleEnvelopeDecoder jsonString


lifecycleEnvelopeDecoder : Decode.Decoder LifecycleEnvelope
lifecycleEnvelopeDecoder =
    Decode.map3 LifecycleEnvelope
        (Decode.field "requestId" Decode.string)
        (Decode.field "facts" factsDecoder)
        (Decode.field "lifecycle" lifecycleFactsDecoder)


lifecycleFactsDecoder : Decode.Decoder LifecycleFacts
lifecycleFactsDecoder =
    Decode.map3 LifecycleFacts
        (Decode.field "heldOwnerResultConsumable" Decode.bool)
        (Decode.field "ownerStillActive" Decode.bool)
        (Decode.field "reconciliationAvailable" Decode.bool)


{-| Encode the closed lifecycle decision. `kind` and its payload are the sole
semantic authority; the TS adapter decodes them fail-closed.
-}
lifecycleToOutbound : String -> PauseDiagnosis -> LifecycleDecision -> Value
lifecycleToOutbound requestId diagnosis decision =
    Encode.object
        [ ( "kind", Encode.string "lifecycle" )
        , ( "requestId", Encode.string requestId )
        , ( "diagnosis", encodeDiagnosis diagnosis )
        , ( "lifecycle", encodeLifecycle decision.lifecycle )
        , ( "effect", encodeEffect decision.effect )
        ]


encodeLifecycle : Lifecycle -> Value
encodeLifecycle lifecycle =
    case lifecycle of
        LifecycleRecovering ->
            Encode.object [ ( "kind", Encode.string "recovering" ) ]

        LifecycleFinalizing ->
            Encode.object [ ( "kind", Encode.string "finalizing" ) ]

        LifecycleActionablePause cause ->
            Encode.object
                [ ( "kind", Encode.string "actionable_pause" )
                , ( "cause", encodeCause cause )
                ]

        LifecycleTerminal outcome ->
            Encode.object
                [ ( "kind", Encode.string "terminal" )
                , ( "outcome", encodeTerminalOutcome outcome )
                ]


encodeTerminalOutcome : TerminalOutcome -> Value
encodeTerminalOutcome outcome =
    case outcome of
        TerminalBlocked detail ->
            Encode.object
                [ ( "kind", Encode.string "blocked" )
                , ( "detail", Encode.string detail )
                ]

        TerminalInternalExecutionError detail ->
            Encode.object
                [ ( "kind", Encode.string "internal_execution_error" )
                , ( "detail", Encode.string detail )
                ]


encodeEffect : LifecycleEffect -> Value
encodeEffect effect =
    case effect of
        EffectFailClosed ->
            Encode.object [ ( "kind", Encode.string "fail_closed" ) ]

        EffectNoOp ->
            Encode.object [ ( "kind", Encode.string "no_op" ) ]

        EffectAdmitReconciliation ->
            Encode.object [ ( "kind", Encode.string "admit_reconciliation" ) ]

        EffectHoldFinalization ->
            Encode.object [ ( "kind", Encode.string "hold_finalization" ) ]

        EffectAdmitActionablePause cause ->
            Encode.object
                [ ( "kind", Encode.string "admit_actionable_pause" )
                , ( "cause", encodeCause cause )
                ]

        EffectPublishTerminal outcome ->
            Encode.object
                [ ( "kind", Encode.string "publish_terminal" )
                , ( "outcome", encodeTerminalOutcome outcome )
                ]
