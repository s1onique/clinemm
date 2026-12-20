module Brq04bc1SchemaBarrierTest exposing (suite)

{-| ACT-CLINEMM-VE-BRQ-04-B-C1 — SCHEMA BARRIER ROUND-TRIP WITNESSES (C02, C03).

Exercises the ACTUAL codec (`Codec.encodeModel` / `Codec.modelDecoder`) through
the real kernel (`Transition.apply`). SYNTHETIC structural tests — NOT
host-authenticated BRQ credit or settlement.

Load-bearing invariant: a legacy all-absolute model keeps schemaVersion 3 and
round-trips unchanged, while ANY baseline-relative state is emitted as the
DISTINCT relative-capable schema (v4) and round-trips with its criterion /
result / binding conserved.
-}

import Codec
import Domain exposing (..)
import Expect
import Json.Decode as Decode
import Test exposing (Test, describe, test)
import Transition


absoluteSpec : ItemSpec
absoluteSpec =
    { itemId = "i1"
    , parentItemId = Nothing
    , title = "work i1"
    , dependencies = []
    , verificationCondition = Just "condition for i1"
    , nextAction = Nothing
    , assuranceRequirement = RequireHostVerification
    , criterion = AbsoluteCriterion
    }


relativeSpec : ItemSpec
relativeSpec =
    { absoluteSpec | criterion = BaselineRelativeCriterion }


condId : String
condId =
    conditionIdFor (Just "condition for i1")


initModel : ItemSpec -> Model
initModel spec =
    Tuple.first
        (Transition.apply
            (Initialize
                { sessionId = "session-1"
                , taskId = "task-1"
                , objective = "brq04bc1 schema barrier"
                , completionCondition = Just "condition for root"
                , roundLimit = 8
                , items = [ spec ]
                , completionPolicy = HostVerificationOnly
                , rootAssurance = RequireHostVerification
                , qualificationRequirement = NoExecutableQualificationRequired
                }
            )
            emptyModel
        )


selectItem : Model -> Model
selectItem model =
    Tuple.first (Transition.apply (SelectItem { expectRevision = model.revision, itemId = "i1" }) model)


requestVerification : Model -> Model
requestVerification model =
    Tuple.first (Transition.apply (RequestVerification { expectRevision = model.revision, itemId = "i1" }) model)


awaitingModel : ItemSpec -> Model
awaitingModel spec =
    initModel spec |> selectItem |> requestVerification


pendingRev : Model -> Int
pendingRev model =
    case findItem "i1" model of
        Just item ->
            Maybe.withDefault 0 item.pendingRequestRevision

        Nothing ->
            0


goodBinding : Model -> RelativeVerificationBinding
goodBinding model =
    { taskId = "task-1"
    , sessionId = "session-1"
    , itemId = "i1"
    , conditionId = condId
    , requestRevision = pendingRev model
    , candidateIdentity = "candidate:sha256:aaaa"
    , baselineIdentity = "baseline:sha256:bbbb"
    , comparisonEpoch = 1
    , comparisonRevision = 1
    , evaluationOccurrenceId = "eval-occ-1"
    , policyRevision = "policy:1"
    , assuranceClass = "host_verification"
    }


absoluteModel : Model
absoluteModel =
    let
        awaiting =
            awaitingModel absoluteSpec
    in
    Tuple.first
        (Transition.apply
            (ConsumeVerification
                { expectRevision = awaiting.revision
                , itemId = "i1"
                , receiptId = "r-abs"
                , source = VerifiedByHostObservation
                , verdict = VerdictVerified
                , conditionId = condId
                , requestRevision = pendingRev awaiting
                , criterion = AbsoluteCriterion
                , relativeResult = Nothing
                , relativeBinding = Nothing
                }
            )
            awaiting
        )


relativeModel : Model
relativeModel =
    let
        awaiting =
            awaitingModel relativeSpec
    in
    Tuple.first
        (Transition.apply
            (ConsumeVerification
                { expectRevision = awaiting.revision
                , itemId = "i1"
                , receiptId = "r-rel"
                , source = VerifiedByHostObservation
                , verdict = VerdictVerified
                , conditionId = condId
                , requestRevision = pendingRev awaiting
                , criterion = BaselineRelativeCriterion
                , relativeResult = Just RelativePass
                , relativeBinding = Just (goodBinding awaiting)
                }
            )
            awaiting
        )


encodeDecode : Model -> Result Decode.Error Model
encodeDecode model =
    Decode.decodeValue Codec.modelDecoder (Codec.encodeModel model)


itemOf : Model -> Maybe WorkItem
itemOf model =
    findItem "i1" model


receiptOf : Model -> Maybe Receipt
receiptOf model =
    Maybe.andThen (\item -> List.head item.receipts) (itemOf model)



suite : Test
suite =
    describe "BRQ-04-B-C1 schema barrier"
        [ test "C02 legacy absolute snapshot keeps schemaVersion 3 and round-trips idempotently" <|
            \_ ->
                let
                    firstEncode =
                        Codec.encodeModel absoluteModel
                in
                case encodeDecode absoluteModel of
                    Ok decoded ->
                        Expect.all
                            [ \_ -> Expect.equal 3 decoded.schemaVersion
                            , \_ -> Expect.equal (Just AbsoluteCriterion) (Maybe.map .criterion (itemOf decoded))
                            , \_ -> Expect.equal (Just AbsoluteCriterion) (Maybe.map .criterion (receiptOf decoded))
                            , \_ -> Expect.equal (Just Nothing) (Maybe.map .relativeResult (receiptOf decoded))
                            , \_ -> Expect.equal (Just Nothing) (Maybe.map .relativeBinding (receiptOf decoded))
                            , \_ -> Expect.equal firstEncode (Codec.encodeModel decoded)
                            ]
                            ()

                    Err err ->
                        Expect.fail ("legacy absolute snapshot must decode: " ++ Decode.errorToString err)
        , test "C03 relative PASS snapshot is emitted as schemaVersion 4 and round-trips with its typed meaning" <|
            \_ ->
                let
                    firstEncode =
                        Codec.encodeModel relativeModel
                in
                case encodeDecode relativeModel of
                    Ok decoded ->
                        Expect.all
                            [ \_ -> Expect.equal 4 decoded.schemaVersion
                            , \_ -> Expect.equal (Just BaselineRelativeCriterion) (Maybe.map .criterion (itemOf decoded))
                            , \_ -> Expect.equal (Just BaselineRelativeCriterion) (Maybe.map .criterion (receiptOf decoded))
                            , \_ -> Expect.equal (Just (Just RelativePass)) (Maybe.map .relativeResult (receiptOf decoded))
                            , \_ -> Expect.equal (Just (Just (goodBinding (awaitingModel relativeSpec)))) (Maybe.map .relativeBinding (receiptOf decoded))
                            , \_ -> Expect.equal firstEncode (Codec.encodeModel decoded)
                            ]
                            ()

                    Err err ->
                        Expect.fail ("relative snapshot must decode: " ++ Decode.errorToString err)
        ]

