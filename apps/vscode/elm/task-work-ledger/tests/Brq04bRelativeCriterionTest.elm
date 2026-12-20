module Brq04bRelativeCriterionTest exposing (suite)

{-| ACT-CLINEMM-VE-BRQ-04-B — STRUCTURAL KERNEL WITNESSES (B01, B03, B04, B05).

These exercise the ACTUAL compiled `Transition.apply` (no duplicated predicate):
the same function the bridge and the persisted snapshot route through. They are
SYNTHETIC structural kernel tests — they do NOT represent host-authenticated
BRQ credit or settlement. A relative criterion is admitted here because the Elm
test builds the InitPayload directly; the PRODUCTION initialization decoder
(`Codec.decodeItemSpec`) refuses the relative variant, which is what keeps the
real ingress route closed.
-}

import Domain exposing (..)
import Expect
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


initModel : List ItemSpec -> Model
initModel items =
    Tuple.first
        (Transition.apply
            (Initialize
                { sessionId = "session-1"
                , taskId = "task-1"
                , objective = "brq04b structural kernel witness"
                , completionCondition = Just "condition for root"
                , roundLimit = 8
                , items = items
                , completionPolicy = HostVerificationOnly
                , rootAssurance = RequireHostVerification
                , qualificationRequirement = NoExecutableQualificationRequired
                }
            )
            emptyModel
        )


selectItem : String -> Model -> Model
selectItem itemId model =
    Tuple.first (Transition.apply (SelectItem { expectRevision = model.revision, itemId = itemId }) model)


requestVerification : String -> Model -> Model
requestVerification itemId model =
    Tuple.first (Transition.apply (RequestVerification { expectRevision = model.revision, itemId = itemId }) model)


awaitingModel : ItemSpec -> Model
awaitingModel spec =
    initModel [ spec ] |> selectItem "i1" |> requestVerification "i1"


pendingRev : Model -> Int
pendingRev model =
    case findItem "i1" model of
        Just item ->
            Maybe.withDefault 0 item.pendingRequestRevision

        Nothing ->
            0


condId : String
condId =
    conditionIdFor (Just "condition for i1")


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


relativePayload : Model -> RelativeVerificationResult -> Maybe RelativeVerificationBinding -> Msg
relativePayload model result binding =
    ConsumeVerification
        { expectRevision = model.revision
        , itemId = "i1"
        , receiptId = "r-rel"
        , source = VerifiedByHostObservation
        , verdict = VerdictVerified
        , conditionId = condId
        , requestRevision = pendingRev model
        , criterion = BaselineRelativeCriterion
        , relativeResult = Just result
        , relativeBinding = binding
        }


absolutePayload : Model -> String -> Msg
absolutePayload model receiptId =
    ConsumeVerification
        { expectRevision = model.revision
        , itemId = "i1"
        , receiptId = receiptId
        , source = VerifiedByHostObservation
        , verdict = VerdictVerified
        , conditionId = condId
        , requestRevision = pendingRev model
        , criterion = AbsoluteCriterion
        , relativeResult = Nothing
        , relativeBinding = Nothing
        }


itemState : Model -> Maybe WorkState
itemState model =
    Maybe.map .state (findItem "i1" model)


lastReceipt : Model -> Maybe Receipt
lastReceipt model =
    case findItem "i1" model of
        Just item ->
            List.head (List.reverse item.receipts)

        Nothing ->
            Nothing


effectOf : Msg -> Model -> Effect
effectOf msg model =
    Tuple.second (Transition.apply msg model)

suite : Test
suite =
    describe "BRQ-04-B typed relative criterion and receipt"
        [ test "B01 legacy absolute receipt still verifies the item" <|
            \_ ->
                let
                    model =
                        awaitingModel absoluteSpec

                    after =
                        Tuple.first (Transition.apply (absolutePayload model "r-abs") model)

                    receipt =
                        lastReceipt after
                in
                Expect.all
                    [ \_ -> Expect.equal (Just Verified) (itemState after)
                    , \_ -> Expect.equal (Just AbsoluteCriterion) (Maybe.map .criterion receipt)
                    , \_ -> Expect.equal (Just Nothing) (Maybe.map .relativeResult receipt)
                    ]
                    ()
        , test "B03 relative criterion + eligible PASS is separately represented" <|
            \_ ->
                let
                    model =
                        awaitingModel relativeSpec

                    after =
                        Tuple.first (Transition.apply (relativePayload model RelativePass (Just (goodBinding model))) model)

                    receipt =
                        lastReceipt after
                in
                Expect.all
                    [ \_ -> Expect.equal (Just Verified) (itemState after)
                    , \_ -> Expect.equal (Just BaselineRelativeCriterion) (Maybe.map .criterion receipt)
                    , \_ -> Expect.equal (Just (Just RelativePass)) (Maybe.map .relativeResult receipt)
                    ]
                    ()
        , test "B03 relative criterion + eligible BASELINE_PRESERVED is separately represented" <|
            \_ ->
                let
                    model =
                        awaitingModel relativeSpec

                    after =
                        Tuple.first (Transition.apply (relativePayload model RelativeBaselinePreserved (Just (goodBinding model))) model)

                    receipt =
                        lastReceipt after
                in
                Expect.all
                    [ \_ -> Expect.equal (Just Verified) (itemState after)
                    , \_ -> Expect.equal (Just (Just RelativeBaselinePreserved)) (Maybe.map .relativeResult receipt)
                    ]
                    ()

        , test "B04 relative receipt cannot satisfy an absolute obligation" <|
            \_ ->
                let
                    model =
                        awaitingModel absoluteSpec
                in
                Expect.equal
                    (RefuseTransition (VerificationCriterionMismatch "i1"))
                    (effectOf (relativePayload model RelativePass (Just (goodBinding model))) model)
        , test "B04 absolute receipt cannot satisfy a relative obligation" <|
            \_ ->
                let
                    model =
                        awaitingModel relativeSpec
                in
                Expect.equal
                    (RefuseTransition (VerificationCriterionMismatch "i1"))
                    (effectOf (absolutePayload model "r-abs") model)
        , test "B05 ineligible relative result (regression) refuses structurally" <|
            \_ ->
                let
                    model =
                        awaitingModel relativeSpec
                in
                Expect.equal
                    (RefuseTransition (RelativeReceiptIneligible "i1"))
                    (effectOf (relativePayload model RelativeRegression (Just (goodBinding model))) model)
        , test "B05 ineligible relative result (indeterminate) refuses structurally" <|
            \_ ->
                let
                    model =
                        awaitingModel relativeSpec
                in
                Expect.equal
                    (RefuseTransition (RelativeReceiptIneligible "i1"))
                    (effectOf (relativePayload model RelativeIndeterminate (Just (goodBinding model))) model)
        , test "B05 missing relative binding refuses structurally" <|
            \_ ->
                let
                    model =
                        awaitingModel relativeSpec
                in
                Expect.equal
                    (RefuseTransition (RelativeBindingInvalid "i1"))
                    (effectOf (relativePayload model RelativePass Nothing) model)
        , test "B05 binding request-revision mismatch refuses structurally" <|
            \_ ->
                let
                    model =
                        awaitingModel relativeSpec

                    base =
                        goodBinding model

                    staleBinding =
                        { base | requestRevision = pendingRev model + 1 }
                in
                Expect.equal
                    (RefuseTransition (RelativeBindingInvalid "i1"))
                    (effectOf (relativePayload model RelativePass (Just staleBinding)) model)
        , test "B05 binding condition mismatch refuses structurally" <|
            \_ ->
                let
                    model =
                        awaitingModel relativeSpec

                    base =
                        goodBinding model

                    wrongBinding =
                        { base | conditionId = "cond:some other condition" }
                in
                Expect.equal
                    (RefuseTransition (RelativeBindingInvalid "i1"))
                    (effectOf (relativePayload model RelativePass (Just wrongBinding)) model)
        ]

