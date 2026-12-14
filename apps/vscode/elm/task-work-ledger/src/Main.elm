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

import Codec exposing (decoder, encodeEffect, encodeModel, encodeProjection, modelDecoder)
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


{-| One inbound operation: the committed snapshot it must be evaluated against,
plus the operation itself.

The kernel is deliberately NOT a stateful reducer. Every operation is applied to
the snapshot the HOST supplies, which is by construction the last durably
committed revision. The worker's own stored model is only ever the base it was
handed, so it can never advance ahead of the durable ledger — a transition that
failed to persist therefore cannot poison the next one.
-}
type alias Inbound =
    { base : Model
    , msg : Domain.Msg
    , opId : Maybe String
    }


inboundEnvelope : Decode.Decoder Inbound
inboundEnvelope =
    Decode.field "tag" Decode.string
        |> Decode.andThen
            (\tag ->
                let
                    base =
                        -- `initialize` and `restore_snapshot` are the two
                        -- operations whose input state is the empty ledger; every
                        -- other operation MUST carry the committed snapshot.
                        --
                        -- ACT-CLINEMM-DEV-02A-C4-C1 (W3.5/F71): the bounded
                        -- authority-semantic compatibility probe carries no
                        -- snapshot either — it declares a property of the
                        -- COMPILED ARTIFACT, so it is answered against the empty
                        -- model before any session exists.
                        if tag == "initialize" || tag == "restore_snapshot" || tag == "declare_protocol_capabilities" then
                            Decode.succeed emptyModel

                        else
                            Decode.field "snapshot" modelDecoder
                in
                Decode.map3 Inbound
                    base
                    decoder
                    (Decode.oneOf
                        [ Decode.maybe (Decode.field "opId" Decode.string)
                        , Decode.succeed Nothing
                        ]
                    )
            )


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
updateMain (Step value) storedModel =
    case Decode.decodeValue inboundEnvelope value of
        Ok envelope ->
            let
                ( candidate, effect ) =
                    apply envelope.msg envelope.base

                refusal =
                    case effect of
                        Domain.RefuseTransition violation ->
                            [ ( "refused"
                              , Encode.string (Codec.violationLabel violation)
                              )
                            ]

                        _ ->
                            []

                opIdField =
                    case envelope.opId of
                        Just opId ->
                            [ ( "opId", Encode.string opId ) ]

                        Nothing ->
                            []
            in
            -- The worker keeps the BASE it was handed, never the candidate. The
            -- candidate becomes authoritative only when the host reports that it
            -- was durably acknowledged.
            ( envelope.base
            , outbound
                (Encode.object
                    ([ ( "kind", Encode.string "state" )
                     , ( "model", encodeModel candidate )
                     , ( "effect", encodeEffect effect )
                     , ( "projection", encodeProjection candidate )
                     ]
                        ++ refusal
                        ++ opIdField
                    )
                )
            )

        Err err ->
            ( storedModel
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
