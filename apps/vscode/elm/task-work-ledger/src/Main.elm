port module Main exposing (main)

{-| Headless JS entrypoint for the Task Work Ledger (TWL) Elm kernel.

ACT-CLINEMM-R2-TASK-WORK-LEDGER-ELM01.

This module is intentionally tiny and contains NO engineering logic. It exists
only to:

  1. give `elm make` a real `Main` so the kernel compiles to JS;
  2. expose the kernel over the same two-port coarse interop boundary the other
     ClineMM kernels use:

        inbound  : Msg JSON   -> kernel
        outbound : result JSON -> TypeScript host

  3. guarantee purity: the init model is `Domain.emptyModel`, and the only
     `Cmd` is the outbound JSON encoding. No effect is ever executed here; every
     effect is PREDICTED and emitted as JSON for the TypeScript host to perform.

Outbound shapes (closed set):

    { kind: "ready" }
    { kind: "state", model, effect, projection, refused? }
    { kind: "decode_error", error }

`refused` is present (a stable violation label) when the kernel rejected the
operation; in that case `model` is byte-identical to the previous model.
-}

import Codec exposing (decoder, encodeEffect, encodeModel, encodeProjection)
import Domain exposing (Model, emptyModel)
import Json.Decode as Decode
import Json.Encode as Encode exposing (Value)
import Transition exposing (apply)


port inbound : (Value -> msg) -> Sub msg


port outbound : Value -> Cmd msg


type alias Flags =
    Value


type Msg
    = Step Value


main : Program Flags Model Msg
main =
    Platform.worker
        { init = init
        , update = updateMain
        , subscriptions = subscriptions
        }


init : Flags -> ( Model, Cmd Msg )
init _ =
    ( emptyModel
    , outbound (Encode.object [ ( "kind", Encode.string "ready" ) ])
    )


updateMain : Msg -> Model -> ( Model, Cmd Msg )
updateMain (Step value) model =
    case Decode.decodeValue decoder value of
        Ok kernelMsg ->
            let
                ( newModel, effect ) =
                    apply kernelMsg model

                refusal =
                    case effect of
                        Domain.RefuseTransition violation ->
                            [ ( "refused"
                              , Encode.string (Codec.violationLabel violation)
                              )
                            ]

                        _ ->
                            []
            in
            ( newModel
            , outbound
                (Encode.object
                    ([ ( "kind", Encode.string "state" )
                     , ( "model", encodeModel newModel )
                     , ( "effect", encodeEffect effect )
                     , ( "projection", encodeProjection newModel )
                     ]
                        ++ refusal
                    )
                )
            )

        Err err ->
            ( model
            , outbound
                (Encode.object
                    [ ( "kind", Encode.string "decode_error" )
                    , ( "error", Encode.string (Decode.errorToString err) )
                    ]
                )
            )


subscriptions : Model -> Sub Msg
subscriptions _ =
    inbound Step
