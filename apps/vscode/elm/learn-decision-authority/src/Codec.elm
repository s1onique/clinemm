module Codec exposing
    ( Envelope
    , envelopeFromString
    , envelopeToOutbound
    )

{-| Closed wire codec for the ALM-03 learn-decision-authority kernel.

The decoder is CLOSED: every tag is an exact literal, every field is
required, and there is no truthy default. An unknown parser category,
reservation state or shadow kind is a DECODE ERROR, which the host adapter
maps to a typed non-interactive refusal -- never to an approval request.
-}

import Domain exposing (..)
import Json.Decode as Decode exposing (Decoder)
import Json.Encode as Encode exposing (Value)


type alias Envelope =
    { requestId : String
    , facts : Facts
    }


envelopeFromString : String -> Result Decode.Error Envelope
envelopeFromString raw =
    Decode.decodeString envelopeDecoder raw


envelopeDecoder : Decoder Envelope
envelopeDecoder =
    Decode.map2 Envelope
        (Decode.field "requestId" Decode.string)
        (Decode.field "facts" factsDecoder)


factsDecoder : Decoder Facts
factsDecoder =
    Decode.map7 Facts
        modeDecoder
        identityDecoder
        routeDecoder
        (Decode.field "parserCategory" parserCategoryDecoder)
        (Decode.field "shadow" shadowDecoder)
        evidenceDecoder
        retryDecoder


modeDecoder : Decoder ModeFacts
modeDecoder =
    Decode.map2 ModeFacts
        (Decode.field "learnSelected" Decode.bool)
        (Decode.field "bindingReady" Decode.bool)


identityDecoder : Decoder IdentityFacts
identityDecoder =
    Decode.map4 IdentityFacts
        (Decode.field "ownerCurrent" Decode.bool)
        (Decode.field "consentCurrent" Decode.bool)
        (Decode.field "occurrenceGeneration" Decode.int)
        (Decode.field "currentGeneration" Decode.int)


routeDecoder : Decoder RouteFacts
routeDecoder =
    Decode.map7 RouteFacts
        (Decode.field "planValid" Decode.bool)
        (Decode.field "planRef" Decode.string)
        (Decode.field "hardDeny" Decode.bool)
        (Decode.field "explicitProhibition" Decode.bool)
        (Decode.field "supportedRoute" Decode.bool)
        (Decode.field "backendAvailable" Decode.bool)
        (Decode.field "independentAuthority" Decode.bool)


evidenceDecoder : Decoder EvidenceFacts
evidenceDecoder =
    Decode.map EvidenceFacts (Decode.field "reservationState" reservationStateDecoder)


retryDecoder =
    Decode.map2 RetryFacts
        (Decode.field "reformulationAttempted" Decode.bool)
        (Decode.field "reformulationEligible" Decode.bool)


parserCategoryDecoder : Decoder ParserCategory
parserCategoryDecoder =
    Decode.string
        |> Decode.andThen
            (\tag ->
                case tag of
                    "structured" ->
                        Decode.succeed Structured

                    "opaque" ->
                        Decode.succeed Opaque

                    "invalid" ->
                        Decode.succeed Invalid

                    "unavailable" ->
                        Decode.succeed Unavailable

                    other ->
                        Decode.fail ("unknown parserCategory tag: " ++ other)
            )


reservationStateDecoder : Decoder ReservationState
reservationStateDecoder =
    Decode.string
        |> Decode.andThen
            (\tag ->
                case tag of
                    "reserved" ->
                        Decode.succeed Reserved

                    "failed" ->
                        Decode.succeed ReservationFailed

                    "absent" ->
                        Decode.succeed ReservationAbsent

                    other ->
                        Decode.fail ("unknown reservationState tag: " ++ other)
            )


shadowKindDecoder : Decoder ShadowKind
shadowKindDecoder =
    Decode.string
        |> Decode.andThen
            (\tag ->
                case tag of
                    "allow" ->
                        Decode.succeed ShadowAllow

                    "ask" ->
                        Decode.succeed ShadowAsk

                    "deny" ->
                        Decode.succeed ShadowDeny

                    other ->
                        Decode.fail ("unknown shadow kind tag: " ++ other)
            )


shadowDecoder : Decoder ShadowVerdict
shadowDecoder =
    Decode.map4 ShadowVerdict
        (Decode.field "kind" shadowKindDecoder)
        (Decode.field "source" Decode.string)
        (Decode.field "reason" Decode.string)
        (Decode.field "refusalClasses" (Decode.list Decode.string))


envelopeToOutbound : String -> LearnDecision -> Value
envelopeToOutbound requestId decision =
    Encode.object
        [ ( "kind", Encode.string "directive" )
        , ( "requestId", Encode.string requestId )
        , ( "decision", decisionToJson decision )
        , ( "summary", Encode.string (decisionSummary decision) )
        ]


shadowToJson : ShadowVerdict -> Value
shadowToJson shadow =
    Encode.object
        [ ( "kind", Encode.string (shadowKindTag shadow.kind) )
        , ( "source", Encode.string shadow.source )
        , ( "reason", Encode.string shadow.reason )
        , ( "refusalClasses", Encode.list Encode.string shadow.refusalClasses )
        ]


shadowKindTag : ShadowKind -> String
shadowKindTag kind =
    case kind of
        ShadowAllow ->
            "allow"

        ShadowAsk ->
            "ask"

        ShadowDeny ->
            "deny"


decisionToJson : LearnDecision -> Value
decisionToJson decision =
    case decision of
        Execute planRef shadow ->
            Encode.object
                [ ( "kind", Encode.string "execute" )
                , ( "planRef", Encode.string planRef )
                , ( "shadow", shadowToJson shadow )
                ]

        Refuse reason shadow ->
            Encode.object
                [ ( "kind", Encode.string "refuse" )
                , ( "reason", Encode.string (refusalReasonTag reason) )
                , ( "shadow", shadowToJson shadow )
                ]

        Reformulate message shadow ->
            Encode.object
                [ ( "kind", Encode.string "reformulate" )
                , ( "message", Encode.string message )
                , ( "shadow", shadowToJson shadow )
                ]

        Ordinary ->
            Encode.object [ ( "kind", Encode.string "ordinary" ) ]


decisionSummary : LearnDecision -> String
decisionSummary decision =
    case decision of
        Execute planRef _ ->
            "execute:" ++ planRef

        Refuse reason _ ->
            "refuse:" ++ refusalReasonTag reason

        Reformulate _ _ ->
            "reformulate"

        Ordinary ->
            "ordinary"
