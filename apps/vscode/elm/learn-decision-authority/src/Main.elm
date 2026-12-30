port module Main exposing (main)

{-| Headless JS entrypoint for the ALM-03 learn-decision-authority Elm kernel.

ACT-CLINEMM-ALM-03-TOTAL-ELM-LEARN-DECISION-KERNEL-AND-ZERO-APPROVAL-EXECUTION-01.

Mirrors the incumbent private-namespace worker pattern
(`apps/vscode/elm/background-notify-authority/src/Main.elm`): a
`Platform.worker` with two ports, inbound `String` (the TS adapter
pre-serialises through `JSON.stringify`), outbound `Value`.

The outbound `kind` plus its typed payload is the SOLE semantic authority.
The TS adapter fail-closes on every non-`directive` outcome and can never
upgrade a refusal into an approval request.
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
    case Codec.envelopeFromString jsonString of
        Ok envelope ->
            let
                decision =
                    Policy.decide envelope.facts
            in
            ( ()
            , outbound (Codec.envelopeToOutbound envelope.requestId decision)
            )

        Err err ->
            let
                requestId : Maybe String
                requestId =
                    case Decode.decodeString Decode.value jsonString of
                        Ok raw ->
                            case Decode.decodeValue (Decode.field "requestId" Decode.string) raw of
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
                    , ( "requestId"
                      , case requestId of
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
