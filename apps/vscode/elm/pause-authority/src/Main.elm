port module Main exposing (main)

{-| ACT-CLINEMM-OPD-02 — Headless JS entrypoint for the pause-authority
Elm kernel.

C15 strict-typing invariant: the inbound port takes `String`, NOT `Value`.
The TS adapter MUST pre-serialize the facts through `JSON.stringify` and pass
the resulting JSON STRING to the kernel. The kernel then calls
`Decode.decodeString` (which invokes `JSON.parse`), so the schema sees real
JSON literals.

The outbound message carries the CLOSED diagnosis. `kind` and its payload are
the sole semantic authority; the TS adapter decodes them fail-closed.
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
    if requestKindIs "lifecycle" jsonString then
        -- ACT-CLINEMM-OPD-03-C4 — the CLOSED lifecycle decision (I01/I05/I10
        -- C4 refinement). The kernel owns the lifecycle AND the permitted
        -- effect; the diagnosis travels with it as separate typed data.
        case Codec.lifecycleEnvelopeFromString jsonString of
            Ok envelope ->
                ( ()
                , outbound
                    (Codec.lifecycleToOutbound envelope.requestId
                        (Policy.decide envelope.facts)
                        (Policy.decideLifecycle envelope.facts envelope.lifecycleFacts)
                    )
                )

            Err err ->
                ( (), decodeErrorOutbound jsonString err )

    else
        case Codec.envelopeFromString jsonString of
            Ok envelope ->
                let
                    diagnosis =
                        Policy.decide envelope.facts
                in
                ( ()
                , outbound (Codec.envelopeToOutbound envelope.requestId diagnosis)
                )

            Err err ->
                ( (), decodeErrorOutbound jsonString err )


requestKindIs : String -> String -> Bool
requestKindIs expected jsonString =
    case Decode.decodeString Decode.value jsonString of
        Ok raw ->
            case Decode.decodeValue (Decode.field "kind" Decode.string) raw of
                Ok kind ->
                    kind == expected

                Err _ ->
                    False

        Err _ ->
            False


{-| Decode errors stay EXPLICIT. The TS adapter maps this to the
`KernelExecutionFailure` integrity fault — never a guessed cause.
-}
decodeErrorOutbound : String -> Decode.Error -> Cmd Msg
decodeErrorOutbound jsonString err =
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
    outbound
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


subscriptions : Model -> Sub Msg
subscriptions _ =
    inbound Step
