port module Main exposing (main)

{-| Headless JS entrypoint for the prompt-work-scope-admission Elm kernel
(ACT-CLINEMM-PAG-01-DETERMINISTIC-PROMPT-ADMISSION-01).

Closed wire contract:

Inbound (a JSON STRING — strict typing, never a JS object):

    {
      "version": 1,
      "occurrenceId": String,
      "lifecycle": "fresh_local" | "restore" | "queued_followup" |
                   "automatic_continuation" | "other",
      "prompt": String
    }

Outbound (a JSON object):

    {
      "kind": "decision",
      "occurrenceId": String,
      "verdict": "ADMIT_INCUMBENT" | "ADMIT_ATOMIC" |
                 "REJECT_OVERSCOPED" | "REJECT_INVALID_ACT",
      "reasonCode": String,
      "suggestionCode": String,
      "structured": Bool,
      "effects": { "providerTurn": Bool, "twlInitialization": Bool,
                   "commandExecution": Bool }
    }

  or a correlated decode failure:

    { "kind": "decode_error", "error": String, "occurrenceId": String|null }

The occurrence identity is echoed, never consulted for policy. The TS
adapter MUST reject a response whose echoed occurrence does not match the
one it dispatched (occurrence non-transfer).
-}
import Codec
import Json.Decode as Decode
import Json.Encode as Encode exposing (Value)
import Policy


port inbound : (String -> msg) -> Sub msg


port outbound : Value -> Cmd msg


type alias Flags =
    Value


type Msg
    = Step String


type alias Model =
    ()


main : Program Flags Model Msg
main =
    Platform.worker
        { init = init
        , update = updateMain
        , subscriptions = subscriptions
        }


init : Flags -> ( Model, Cmd Msg )
init _ =
    ( (), outbound (Encode.object [ ( "kind", Encode.string "ready" ) ]) )


updateMain : Msg -> Model -> ( Model, Cmd Msg )
updateMain (Step jsonString) _ =
    case Codec.requestFromString jsonString of
        Ok request ->
            let
                ( decision, observation ) =
                    Policy.decideObserved request
            in
            ( (), outbound (Codec.decisionToOutboundObserved request.occurrenceId decision (Just observation)) )

        Err err ->
            let
                occurrenceId : Maybe String
                occurrenceId =
                    case Decode.decodeString Decode.value jsonString of
                        Ok raw ->
                            case Decode.decodeValue (Decode.field "occurrenceId" Decode.string) raw of
                                Ok rid ->
                                    Just rid

                                Err _ ->
                                    Nothing

                        Err _ ->
                            Nothing
            in
            ( ()
            , outbound
                (Encode.object
                    [ ( "kind", Encode.string "decode_error" )
                    , ( "error", Encode.string (Decode.errorToString err) )
                    , ( "occurrenceId"
                      , case occurrenceId of
                            Just rid ->
                                Encode.string rid

                            Nothing ->
                                Encode.null
                      )
                    ]
                )
            )


subscriptions : Model -> Sub Msg
subscriptions _ =
    inbound Step
