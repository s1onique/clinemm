module Codec exposing
    ( requestFromString
    , requestDecoder
    , decisionToOutbound
    , decisionToOutboundObserved
    , encodeLifecycle
    , encodeVerdict
    , encodeReasonCode
    , encodeSuggestionCode
    , decodeLifecycle
    )

{-| Strict JSON wire codec for the prompt-work-scope-admission kernel.
-}
import Domain exposing (..)
import Json.Decode as Decode exposing (Decoder)
import Json.Encode as Encode exposing (Value)
import Policy exposing (Observation)


type alias Envelope =
    { version : Int
    , request : Request
    }


requestDecoder : Decoder Envelope
requestDecoder =
    Decode.map3
        (\version occurrenceId lifecycle ->
            Envelope version { occurrenceId = occurrenceId, lifecycle = lifecycle, prompt = "" }
        )
        (Decode.field "version" versionDecoder)
        (Decode.field "occurrenceId" nonEmptyString)
        (Decode.field "lifecycle" lifecycleDecoder)
        |> Decode.andThen
            (\envelope ->
                Decode.map
                    (\prompt ->
                        { envelope
                            | request =
                                { occurrenceId = envelope.request.occurrenceId
                                , lifecycle = envelope.request.lifecycle
                                , prompt = prompt
                                }
                        }
                    )
                    (Decode.field "prompt" Decode.string)
            )


requestFromString : String -> Result Decode.Error Request
requestFromString jsonString =
    case Decode.decodeString requestDecoder jsonString of
        Ok envelope ->
            Ok envelope.request

        Err err ->
            Err err


versionDecoder : Decoder Int
versionDecoder =
    Decode.int
        |> Decode.andThen
            (\v ->
                if v == 1 then
                    Decode.succeed v

                else
                    Decode.fail "unsupported version (expected 1)"
            )


nonEmptyString : Decoder String
nonEmptyString =
    Decode.string
        |> Decode.andThen
            (\s ->
                if String.length s > 0 then
                    Decode.succeed s

                else
                    Decode.fail "expected non-empty string"
            )


encodeLifecycle : Lifecycle -> String
encodeLifecycle lifecycle =
    case lifecycle of
        FreshLocal ->
            "fresh_local"

        Restore ->
            "restore"

        QueuedFollowUp ->
            "queued_followup"

        AutomaticContinuation ->
            "automatic_continuation"

        OtherLifecycle ->
            "other"


decodeLifecycle : String -> Result () Lifecycle
decodeLifecycle raw =
    case raw of
        "fresh_local" ->
            Ok FreshLocal

        "restore" ->
            Ok Restore

        "queued_followup" ->
            Ok QueuedFollowUp

        "automatic_continuation" ->
            Ok AutomaticContinuation

        "other" ->
            Ok OtherLifecycle

        _ ->
            Err ()


lifecycleDecoder : Decoder Lifecycle
lifecycleDecoder =
    Decode.string
        |> Decode.andThen
            (\raw ->
                case decodeLifecycle raw of
                    Ok lifecycle ->
                        Decode.succeed lifecycle

                    Err () ->
                        Decode.fail ("unknown lifecycle tag: " ++ raw)
            )


-- ---------------------------------------------------------------------------
-- Outbound decision
-- ---------------------------------------------------------------------------


decisionToOutbound : String -> Decision -> Value
decisionToOutbound occurrenceId decision =
    decisionToOutboundObserved occurrenceId decision Nothing


{-| Outbound decision, optionally carrying the bounded NORMALIZED FACT
projection produced by the SAME decision invocation and bound to the SAME
occurrence identity. The projection is evidence-only: it never changes the
verdict and never becomes an inbound field.
-}
decisionToOutboundObserved : String -> Decision -> Maybe Observation -> Value
decisionToOutboundObserved occurrenceId decision maybeObservation =
    case maybeObservation of
        Nothing ->
            baseDecisionOutbound occurrenceId decision

        Just observation ->
            Encode.object
                [ ( "kind", Encode.string "decision" )
                , ( "occurrenceId", Encode.string occurrenceId )
                , ( "verdict", Encode.string (encodeVerdict decision.verdict) )
                , ( "reasonCode", Encode.string (encodeReasonCode decision.reasonCode) )
                , ( "suggestionCode", Encode.string (encodeSuggestionCode decision.suggestionCode) )
                , ( "structured", Encode.bool decision.structured )
                , ( "effects"
                  , Encode.object
                        [ ( "providerTurn", Encode.bool decision.effects.providerTurn )
                        , ( "twlInitialization", Encode.bool decision.effects.twlInitialization )
                        , ( "commandExecution", Encode.bool decision.effects.commandExecution )
                        ]
                  )
                , ( "observed", encodeObservation observation )
                ]


baseDecisionOutbound : String -> Decision -> Value
baseDecisionOutbound occurrenceId decision =
    Encode.object
        [ ( "kind", Encode.string "decision" )
        , ( "occurrenceId", Encode.string occurrenceId )
        , ( "verdict", Encode.string (encodeVerdict decision.verdict) )
        , ( "reasonCode", Encode.string (encodeReasonCode decision.reasonCode) )
        , ( "suggestionCode", Encode.string (encodeSuggestionCode decision.suggestionCode) )
        , ( "structured", Encode.bool decision.structured )
        , ( "effects"
          , Encode.object
                [ ( "providerTurn", Encode.bool decision.effects.providerTurn )
                , ( "twlInitialization", Encode.bool decision.effects.twlInitialization )
                , ( "commandExecution", Encode.bool decision.effects.commandExecution )
                ]
          )
        ]


{-| Bounded observed-fact projection. `facts` and `obligations` are `null`
when the classification produced no well-formed fact vector.
-}
encodeObservation : Observation -> Value
encodeObservation observation =
    Encode.object
        [ ( "classification", Encode.string observation.classification )
        , ( "dialect", Encode.string observation.dialect )
        , ( "lifecycle", Encode.string observation.lifecycle )
        , ( "facts", encodeFacts observation.facts )
        , ( "obligations", encodeObligations observation.obligations )
        , ( "malformedReason", encodeOptionalReason observation.malformedReason )
        ]


encodeFacts : Maybe ScopeFacts -> Value
encodeFacts maybeFacts =
    case maybeFacts of
        Nothing ->
            Encode.null

        Just facts ->
            Encode.object
                [ ( "gitRefAlignment", Encode.bool facts.gitRefAlignment )
                , ( "readOnlyRecon", Encode.bool facts.readOnlyRecon )
                , ( "sourceChange", Encode.bool facts.sourceChange )
                , ( "formalQualification", Encode.bool facts.formalQualification )
                , ( "unclassified", Encode.bool facts.unclassified )
                ]


encodeObligations : Maybe Obligations -> Value
encodeObligations maybeObligations =
    case maybeObligations of
        Nothing ->
            Encode.null

        Just obligations ->
            Encode.object
                [ ( "gitIdentity", Encode.bool obligations.gitIdentity )
                , ( "targetedExecCheck", Encode.bool obligations.targetedExecCheck )
                , ( "broadBuildCohort", Encode.bool obligations.broadBuildCohort )
                , ( "formalQualification", Encode.bool obligations.formalQualification )
                , ( "mandatoryLedgerDecomposition", Encode.bool obligations.mandatoryLedgerDecomposition )
                , ( "unknown", Encode.bool obligations.unknown )
                ]


encodeOptionalReason : Maybe ReasonCode -> Value
encodeOptionalReason maybeReason =
    case maybeReason of
        Nothing ->
            Encode.null

        Just reason ->
            Encode.string (encodeReasonCode reason)


encodeVerdict : Verdict -> String
encodeVerdict verdict =
    case verdict of
        AdmitIncumbent ->
            "ADMIT_INCUMBENT"

        AdmitAtomic ->
            "ADMIT_ATOMIC"

        RejectOverscoped ->
            "REJECT_OVERSCOPED"

        RejectInvalidAct ->
            "REJECT_INVALID_ACT"


encodeReasonCode : ReasonCode -> String
encodeReasonCode reason =
    case reason of
        ReasonIncumbentUnstructured ->
            "incumbent_unstructured"

        ReasonIncumbentUnclassified ->
            "incumbent_unclassified"

        ReasonIncumbentSourceChange ->
            "incumbent_source_change"

        ReasonIncumbentQualification ->
            "incumbent_qualification"

        ReasonIncumbentLifecycleNotFreshLocal ->
            "incumbent_lifecycle_not_fresh_local"

        ReasonAtomicGitRefAlignment ->
            "atomic_git_ref_alignment"

        ReasonAtomicReadOnlyRecon ->
            "atomic_read_only_recon"

        ReasonOverscopedFormalCampaign ->
            "overscoped_formal_campaign"

        ReasonOverscopedBroadBuildCohort ->
            "overscoped_broad_build_cohort"

        ReasonOverscopedMandatoryLedger ->
            "overscoped_mandatory_ledger"

        ReasonOverscopedUnknownObligation ->
            "overscoped_unknown_obligation"

        ReasonInvalidMissingPurpose ->
            "invalid_missing_purpose"

        ReasonInvalidMissingDeltaDeclaration ->
            "invalid_missing_delta_declaration"

        ReasonInvalidDuplicateField ->
            "invalid_duplicate_field"

        ReasonInvalidConflictingDeclaration ->
            "invalid_conflicting_declaration"

        ReasonInvalidUnknownField ->
            "invalid_unknown_field"

        ReasonInvalidInvalidDisposition ->
            "invalid_invalid_disposition"

        ReasonInvalidInputTooLarge ->
            "invalid_input_too_large"

        ReasonInvalidMalformedObligationRow ->
            "invalid_malformed_obligation_row"


encodeSuggestionCode : SuggestionCode -> String
encodeSuggestionCode suggestion =
    case suggestion of
        NoSuggestion ->
            "none"

        SuggestAlignmentOnlyOrSeparateQualification ->
            "alignment_only_or_separate_qualification"

        SuggestCorrectActFields ->
            "correct_act_fields"

        SuggestShrinkInput ->
            "shrink_input"
