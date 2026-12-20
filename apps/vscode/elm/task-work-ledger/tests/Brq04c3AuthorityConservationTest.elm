module Brq04c3AuthorityConservationTest exposing (suite)

{-| ACT-CLINEMM-VE-BRQ-04-B-C3 — EXECUTABLE AUTHORITY CONSERVATION (R04, R05).

STRUCTURAL kernel witnesses over the ACTUAL compiled `Transition.apply` — the
same function the bridge and the persisted-snapshot route use. The production
ingress (`Codec.decodeAdmittedCriterion`) stays CLOSED: a baseline-relative
criterion is admitted here ONLY because the test builds the input payload
directly. These witnesses issue NO host-issued BRQ credit and perform NO live
relative settlement.

R04 — finite criterion / result / verdict / assurance / source / identity
matrix, with the independent expected acceptance/refusal relation stated per
case and the before/after model conserved on every refusal.

R05 — alternate-path conservation: attestation, dependency, withdrawal and
terminal completion paths respect their own criterion and the incumbent
completion policy; unrelated legacy evidence cannot produce relative credit and
relative credit is never represented as absolute verification.
-}

import Domain exposing (..)
import Expect
import Test exposing (Test, describe, test)
import Transition


-- ---------------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------------


specOf : String -> AssuranceRequirement -> VerificationCriterion -> List String -> ItemSpec
specOf itemId assurance criterion dependencies =
    { itemId = itemId
    , parentItemId = Nothing
    , title = "work " ++ itemId
    , dependencies = dependencies
    , verificationCondition = Just ("condition for " ++ itemId)
    , nextAction = Nothing
    , assuranceRequirement = assurance
    , criterion = criterion
    }


initWith :
    { items : List ItemSpec
    , completionPolicy : CompletionPolicy
    , qualificationRequirement : QualificationRequirement
    }
    -> Model
initWith config =
    Tuple.first
        (Transition.apply
            (Initialize
                { sessionId = "session-1"
                , taskId = "task-1"
                , objective = "brq04c3 authority conservation"
                , completionCondition = Just "condition for root"
                , roundLimit = 8
                , items = config.items
                , completionPolicy = config.completionPolicy
                , rootAssurance = RequireHostVerification
                , qualificationRequirement = config.qualificationRequirement
                }
            )
            emptyModel
        )


plainInit : List ItemSpec -> Model
plainInit items =
    initWith
        { items = items
        , completionPolicy = HostVerificationOnly
        , qualificationRequirement = NoExecutableQualificationRequired
        }


applyTo : Msg -> Model -> ( Model, Effect )
applyTo msg model =
    Transition.apply msg model


refusalViolation : Effect -> Maybe Violation
refusalViolation effect =
    case effect of
        RefuseTransition violation ->
            Just violation

        _ ->
            Nothing


modelAfter : Msg -> Model -> Model
modelAfter msg model =
    Tuple.first (Transition.apply msg model)


select : String -> Model -> Model
select itemId model =
    modelAfter (SelectItem { expectRevision = model.revision, itemId = itemId }) model


request : String -> Model -> Model
request itemId model =
    modelAfter (RequestVerification { expectRevision = model.revision, itemId = itemId }) model


awaiting : String -> Model -> Model
awaiting itemId model =
    request itemId (select itemId model)


conditionOf : String -> String
conditionOf itemId =
    conditionIdFor (Just ("condition for " ++ itemId))


pendingRev : Model -> String -> Int
pendingRev model itemId =
    case findItem itemId model of
        Just item ->
            Maybe.withDefault 0 item.pendingRequestRevision

        Nothing ->
            0


bindingFor : Model -> String -> RelativeVerificationBinding
bindingFor model itemId =
    { taskId = "task-1"
    , sessionId = "session-1"
    , itemId = itemId
    , conditionId = conditionOf itemId
    , requestRevision = pendingRev model itemId
    , candidateIdentity = "candidate:sha256:aaaa"
    , baselineIdentity = "baseline:sha256:bbbb"
    , comparisonEpoch = 1
    , comparisonRevision = 1
    , evaluationOccurrenceId = "eval-occ-1"
    , policyRevision = "policy:1"
    , assuranceClass = "host_verification"
    }


relMsg :
    String
    -> Model
    -> VerificationSource
    -> Verdict
    -> Maybe RelativeVerificationResult
    -> Maybe RelativeVerificationBinding
    -> Msg
relMsg receiptId model source verdict result binding =
    ConsumeVerification
        { expectRevision = model.revision
        , itemId = "i1"
        , receiptId = receiptId
        , source = source
        , verdict = verdict
        , conditionId = conditionOf "i1"
        , requestRevision = pendingRev model "i1"
        , criterion = BaselineRelativeCriterion
        , relativeResult = result
        , relativeBinding = binding
        }


absMsg : String -> Model -> VerificationSource -> Verdict -> Msg
absMsg receiptId model source verdict =
    ConsumeVerification
        { expectRevision = model.revision
        , itemId = "i1"
        , receiptId = receiptId
        , source = source
        , verdict = verdict
        , conditionId = conditionOf "i1"
        , requestRevision = pendingRev model "i1"
        , criterion = AbsoluteCriterion
        , relativeResult = Nothing
        , relativeBinding = Nothing
        }


relPassWith : (RelativeVerificationBinding -> RelativeVerificationBinding) -> Model -> Msg
relPassWith change model =
    relMsg "r-rel" model VerifiedByHostObservation VerdictVerified (Just RelativePass) (Just (change (bindingFor model "i1")))


stateOf : String -> Model -> Maybe WorkState
stateOf itemId model =
    Maybe.map .state (findItem itemId model)


receiptCountOf : String -> Model -> Int
receiptCountOf itemId model =
    case findItem itemId model of
        Just item ->
            List.length item.receipts

        Nothing ->
            0


firstReceiptOf : String -> Model -> Maybe Receipt
firstReceiptOf itemId model =
    Maybe.andThen (\item -> List.head item.receipts) (findItem itemId model)


expectRefusedWith : Violation -> Msg -> Model -> Expect.Expectation
expectRefusedWith violation msg model =
    let
        ( after, effect ) =
            applyTo msg model
    in
    Expect.all
        [ \_ -> Expect.equal (RefuseTransition violation) effect
        -- BEFORE/AFTER CONSERVATION: a refused transition leaves the committed
        -- model byte-identical — no receipt, no state change, no revision bump.
        , \_ -> Expect.equal model after
        ]
        ()


relativeAwaiting : Model
relativeAwaiting =
    awaiting "i1" (plainInit [ specOf "i1" RequireHostVerification BaselineRelativeCriterion [] ])


absoluteAwaiting : Model
absoluteAwaiting =
    awaiting "i1" (plainInit [ specOf "i1" RequireHostVerification AbsoluteCriterion [] ])


executableRelativeAwaiting : Model
executableRelativeAwaiting =
    awaiting "i1"
        (initWith
            { items = [ specOf "i1" RequireExecutableVerification BaselineRelativeCriterion [] ]
            , completionPolicy = HostVerificationOnly
            , qualificationRequirement = ExecutableQualificationRequired
            }
        )


executableAbsoluteAwaiting : Model
executableAbsoluteAwaiting =
    awaiting "i1"
        (initWith
            { items = [ specOf "i1" RequireExecutableVerification AbsoluteCriterion [] ]
            , completionPolicy = HostVerificationOnly
            , qualificationRequirement = ExecutableQualificationRequired
            }
        )


semanticRelativeAwaiting : Model
semanticRelativeAwaiting =
    awaiting "i1"
        (initWith
            { items = [ specOf "i1" AllowSemanticAttestation BaselineRelativeCriterion [] ]
            , completionPolicy = SemanticAttestationAuthorized
            , qualificationRequirement = NoExecutableQualificationRequired
            }
        )


semanticAbsoluteAwaiting : Model
semanticAbsoluteAwaiting =
    awaiting "i1"
        (initWith
            { items = [ specOf "i1" AllowSemanticAttestation AbsoluteCriterion [] ]
            , completionPolicy = SemanticAttestationAuthorized
            , qualificationRequirement = NoExecutableQualificationRequired
            }
        )


attestablePolicyRelativeAwaiting : Model
attestablePolicyRelativeAwaiting =
    awaiting "i1"
        (initWith
            { items = [ specOf "i1" RequireHostVerification BaselineRelativeCriterion [] ]
            , completionPolicy = SemanticAttestationAuthorized
            , qualificationRequirement = NoExecutableQualificationRequired
            }
        )


executableSemanticPolicyRelativeAwaiting : Model
executableSemanticPolicyRelativeAwaiting =
    awaiting "i1"
        (initWith
            { items = [ specOf "i1" RequireExecutableVerification BaselineRelativeCriterion [] ]
            , completionPolicy = SemanticAttestationAuthorized
            , qualificationRequirement = ExecutableQualificationRequired
            }
        )


relativeIdle : Model
relativeIdle =
    plainInit [ specOf "i1" RequireHostVerification BaselineRelativeCriterion [] ]


absWithRelativeArtifacts : Model -> Msg
absWithRelativeArtifacts model =
    ConsumeVerification
        { expectRevision = model.revision
        , itemId = "i1"
        , receiptId = "r-abs"
        , source = VerifiedByHostObservation
        , verdict = VerdictVerified
        , conditionId = conditionOf "i1"
        , requestRevision = pendingRev model "i1"
        , criterion = AbsoluteCriterion
        , relativeResult = Just RelativePass
        , relativeBinding = Just (bindingFor model "i1")
        }


absWithBindingOnly : Model -> Msg
absWithBindingOnly model =
    ConsumeVerification
        { expectRevision = model.revision
        , itemId = "i1"
        , receiptId = "r-abs"
        , source = VerifiedByHostObservation
        , verdict = VerdictVerified
        , conditionId = conditionOf "i1"
        , requestRevision = pendingRev model "i1"
        , criterion = AbsoluteCriterion
        , relativeResult = Nothing
        , relativeBinding = Just (bindingFor model "i1")
        }


attestMsg : Model -> Msg
attestMsg model =
    AttestCompletion
        { expectRevision = model.revision
        , itemId = "i1"
        , attestationId = "a-1"
        , conditionId = conditionOf "i1"
        , requestRevision = pendingRev model "i1"
        , account = "bounded semantic completion account"
        , evidence = { resolved = [ "evidence/one.md" ], unresolved = [] }
        , limitations = []
        }


relativeSettled : Model -> Model
relativeSettled model =
    let
        requested =
            awaiting "i1" model
    in
    modelAfter
        (relMsg "r-rel" requested VerifiedByHostObservation VerdictVerified (Just RelativePass) (Just (bindingFor requested "i1")))
        requested


settleRootRegardless : Model -> Model
settleRootRegardless model =
    let
        requested =
            model
                |> select "root"
                |> request "root"
    in
    modelAfter
        (ConsumeVerification
            { expectRevision = requested.revision
            , itemId = "root"
            , receiptId = "r-root"
            , source = VerifiedByHostObservation
            , verdict = VerdictVerified
            , conditionId = conditionIdFor (Just "condition for root")
            , requestRevision = pendingRev requested "root"
            , criterion = AbsoluteCriterion
            , relativeResult = Nothing
            , relativeBinding = Nothing
            }
        )
        requested


completedLedger : Model
completedLedger =
    relativeAwaiting |> relativeSettled |> settleRootRegardless


executableCompletedLedger : Model
executableCompletedLedger =
    let
        requested =
            executableRelativeAwaiting

        verified =
            modelAfter
                (relMsg "r-rel" requested VerifiedByExecutedCheck VerdictVerified (Just RelativePass) (Just (bindingFor requested "i1")))
                requested
    in
    settleRootRegardless verified


-- ---------------------------------------------------------------------------
-- R04 — refusals (expected relation stated per case; model conserved)
-- ---------------------------------------------------------------------------


type alias RefusalCase =
    { name : String
    , model : Model
    , msg : Model -> Msg
    , expected : Violation
    }


refusalTests : List RefusalCase -> List Test
refusalTests cases =
    List.map (\c -> test c.name (\_ -> expectRefusedWith c.expected (c.msg c.model) c.model)) cases


r04Refusals : List RefusalCase
r04Refusals =
    [ { name = "R04-N01 a relative receipt cannot satisfy an absolute obligation"
      , model = absoluteAwaiting
      , msg = \m -> relPassWith identity m
      , expected = VerificationCriterionMismatch "i1"
      }
    , { name = "R04-N02 an absolute receipt cannot satisfy a relative obligation"
      , model = relativeAwaiting
      , msg = \m -> absMsg "r-abs" m VerifiedByHostObservation VerdictVerified
      , expected = VerificationCriterionMismatch "i1"
      }
    , { name = "R04-N03 an absolute receipt carrying a relative result is refused"
      , model = absoluteAwaiting
      , msg = absWithRelativeArtifacts
      , expected = RelativeReceiptIneligible "i1"
      }
    , { name = "R04-N04 an absolute receipt carrying a relative binding is refused"
      , model = absoluteAwaiting
      , msg = absWithBindingOnly
      , expected = RelativeReceiptIneligible "i1"
      }
    , { name = "R04-N05 a non-creditable relative result (regression) is refused"
      , model = relativeAwaiting
      , msg = \m -> relMsg "r-rel" m VerifiedByHostObservation VerdictVerified (Just RelativeRegression) (Just (bindingFor m "i1"))
      , expected = RelativeReceiptIneligible "i1"
      }
    , { name = "R04-N06 a non-creditable relative result (indeterminate) is refused"
      , model = relativeAwaiting
      , msg = \m -> relMsg "r-rel" m VerifiedByHostObservation VerdictVerified (Just RelativeIndeterminate) (Just (bindingFor m "i1"))
      , expected = RelativeReceiptIneligible "i1"
      }
    , { name = "R04-N07 a relative receipt with a non-verified verdict (unverified) is refused"
      , model = relativeAwaiting
      , msg = \m -> relMsg "r-rel" m VerifiedByHostObservation VerdictUnverified (Just RelativePass) (Just (bindingFor m "i1"))
      , expected = RelativeReceiptIneligible "i1"
      }
    , { name = "R04-N08 a relative receipt with a non-verified verdict (unavailable) is refused"
      , model = relativeAwaiting
      , msg = \m -> relMsg "r-rel" m VerifiedByHostObservation VerdictUnavailable (Just RelativePass) (Just (bindingFor m "i1"))
      , expected = RelativeReceiptIneligible "i1"
      }
    , { name = "R04-N09 a relative receipt with no typed result is refused"
      , model = relativeAwaiting
      , msg = \m -> relMsg "r-rel" m VerifiedByHostObservation VerdictVerified Nothing (Just (bindingFor m "i1"))
      , expected = RelativeReceiptIneligible "i1"
      }
    , { name = "R04-N10 a relative receipt with no binding is refused"
      , model = relativeAwaiting
      , msg = \m -> relMsg "r-rel" m VerifiedByHostObservation VerdictVerified (Just RelativePass) Nothing
      , expected = RelativeBindingInvalid "i1"
      }
    , { name = "R04-N11 a binding with a non-positive comparisonRevision is refused"
      , model = relativeAwaiting
      , msg = \m -> relPassWith (\b -> { b | comparisonRevision = 0 }) m
      , expected = RelativeBindingInvalid "i1"
      }
    , { name = "R04-N12 a binding with an empty evaluationOccurrenceId is refused"
      , model = relativeAwaiting
      , msg = \m -> relPassWith (\b -> { b | evaluationOccurrenceId = "   " }) m
      , expected = RelativeBindingInvalid "i1"
      }
    , { name = "R04-N13 a binding for another task is refused"
      , model = relativeAwaiting
      , msg = \m -> relPassWith (\b -> { b | taskId = "other-task" }) m
      , expected = RelativeBindingInvalid "i1"
      }
    , { name = "R04-N14 a binding for another session is refused"
      , model = relativeAwaiting
      , msg = \m -> relPassWith (\b -> { b | sessionId = "other-session" }) m
      , expected = RelativeBindingInvalid "i1"
      }
    , { name = "R04-N15 a binding for another item is refused"
      , model = relativeAwaiting
      , msg = \m -> relPassWith (\b -> { b | itemId = "i2" }) m
      , expected = RelativeBindingInvalid "i1"
      }
    , { name = "R04-N16 a binding for another condition is refused"
      , model = relativeAwaiting
      , msg = \m -> relPassWith (\b -> { b | conditionId = "cond:other" }) m
      , expected = RelativeBindingInvalid "i1"
      }
    , { name = "R04-N17 a binding whose request revision disagrees with the receipt is refused"
      , model = relativeAwaiting
      , msg = \m -> relPassWith (\b -> { b | requestRevision = pendingRev m "i1" + 1 }) m
      , expected = RelativeBindingInvalid "i1"
      }
    , { name = "R04-N18 a binding with a zero request revision is refused"
      , model = relativeAwaiting
      , msg = \m -> relPassWith (\b -> { b | requestRevision = 0 }) m
      , expected = RelativeBindingInvalid "i1"
      }
    , { name = "R04-N19 an executable-required relative item refuses a host-observation source"
      , model = executableRelativeAwaiting
      , msg = \m -> relMsg "r-rel" m VerifiedByHostObservation VerdictVerified (Just RelativePass) (Just (bindingFor m "i1"))
      , expected = VerificationNotFromHost "host_observation"
      }
    , { name = "R04-N20 an executable-required absolute item refuses a host-observation source"
      , model = executableAbsoluteAwaiting
      , msg = \m -> absMsg "r-abs" m VerifiedByHostObservation VerdictVerified
      , expected = VerificationNotFromHost "host_observation"
      }
    , { name = "R04-N21 a host-verification relative item refuses an executed-check source"
      , model = relativeAwaiting
      , msg = \m -> relMsg "r-rel" m VerifiedByExecutedCheck VerdictVerified (Just RelativePass) (Just (bindingFor m "i1"))
      , expected = VerificationNotFromHost "executed_check"
      }
    , { name = "R04-N22 a relative receipt answering another condition is refused"
      , model = relativeAwaiting
      , msg =
            \m ->
                ConsumeVerification
                    { expectRevision = m.revision
                    , itemId = "i1"
                    , receiptId = "r-rel"
                    , source = VerifiedByHostObservation
                    , verdict = VerdictVerified
                    , conditionId = "cond:other"
                    , requestRevision = pendingRev m "i1"
                    , criterion = BaselineRelativeCriterion
                    , relativeResult = Just RelativePass
                    , relativeBinding = Just (bindingFor m "i1")
                    }
      , expected = VerificationConditionMismatch "i1"
      }
    , { name = "R04-N23 a relative receipt answering another request revision is refused"
      , model = relativeAwaiting
      , msg =
            \m ->
                let
                    base =
                        bindingFor m "i1"

                    requested =
                        pendingRev m "i1" + 1

                    binding =
                        { base | requestRevision = requested }
                in
                ConsumeVerification
                    { expectRevision = m.revision
                    , itemId = "i1"
                    , receiptId = "r-rel"
                    , source = VerifiedByHostObservation
                    , verdict = VerdictVerified
                    , conditionId = conditionOf "i1"
                    , requestRevision = requested
                    , criterion = BaselineRelativeCriterion
                    , relativeResult = Just RelativePass
                    , relativeBinding = Just binding
                    }
      , expected = VerificationRequestMismatch "i1"
      }
    , { name = "R04-N24 a relative receipt without any verification request is refused"
      , model = relativeIdle
      , msg =
            \m ->
                let
                    base =
                        bindingFor m "i1"

                    binding =
                        { base | requestRevision = 1 }
                in
                ConsumeVerification
                    { expectRevision = m.revision
                    , itemId = "i1"
                    , receiptId = "r-rel"
                    , source = VerifiedByHostObservation
                    , verdict = VerdictVerified
                    , conditionId = conditionOf "i1"
                    , requestRevision = 1
                    , criterion = BaselineRelativeCriterion
                    , relativeResult = Just RelativePass
                    , relativeBinding = Just binding
                    }
      , expected = VerificationWithoutRequest "i1"
      }
    ]


-- ---------------------------------------------------------------------------
-- R04 — positive controls (independent expected acceptance per case)
-- ---------------------------------------------------------------------------


expectSettled : String -> Model -> Msg -> (Model -> Expect.Expectation) -> Expect.Expectation
expectSettled itemId model msg check =
    let
        ( after, effect ) =
            applyTo msg model
    in
    case refusalViolation effect of
        Just violation ->
            Expect.fail ("expected acceptance, got refusal: " ++ Transition.violationName violation)

        Nothing ->
            Expect.all
                [ \_ -> Expect.equal (Just Verified) (stateOf itemId after)
                , \_ -> Expect.equal 1 (receiptCountOf itemId after)
                , check
                ]
                after


r04Positives : List Test
r04Positives =
    [ test "R04-P01 legacy absolute receipt with the absolute criterion still verifies the item" <|
        \_ ->
            expectSettled "i1"
                absoluteAwaiting
                (absMsg "r-abs" absoluteAwaiting VerifiedByHostObservation VerdictVerified)
                (\after ->
                    let
                        receipt =
                            firstReceiptOf "i1" after
                    in
                    Expect.all
                        [ \_ -> Expect.equal (Just AbsoluteCriterion) (Maybe.map .criterion receipt)
                        , \_ -> Expect.equal (Just Nothing) (Maybe.map .relativeResult receipt)
                        , \_ -> Expect.equal (Just Nothing) (Maybe.map .relativeBinding receipt)
                        ]
                        ()
                )
    , test "R04-P02 relative PASS with a full binding verifies the item under its own criterion" <|
        \_ ->
            expectSettled "i1"
                relativeAwaiting
                (relMsg "r-rel" relativeAwaiting VerifiedByHostObservation VerdictVerified (Just RelativePass) (Just (bindingFor relativeAwaiting "i1")))
                (\after ->
                    let
                        receipt =
                            firstReceiptOf "i1" after
                    in
                    Expect.all
                        [ \_ -> Expect.equal (Just BaselineRelativeCriterion) (Maybe.map .criterion receipt)
                        , \_ -> Expect.equal (Just (Just RelativePass)) (Maybe.map .relativeResult receipt)
                        , \_ -> Expect.equal (Just (Just (bindingFor relativeAwaiting "i1"))) (Maybe.map .relativeBinding receipt)
                        ]
                        ()
                )
    , test "R04-P03 relative BASELINE_PRESERVED with a full binding verifies the item" <|
        \_ ->
            expectSettled "i1"
                relativeAwaiting
                (relMsg "r-rel" relativeAwaiting VerifiedByHostObservation VerdictVerified (Just RelativeBaselinePreserved) (Just (bindingFor relativeAwaiting "i1")))
                (\after ->
                    Expect.equal
                        (Just (Just RelativeBaselinePreserved))
                        (Maybe.map .relativeResult (firstReceiptOf "i1" after))
                )
    , test "R04-P04 relative verification mints no absolute qualification authority" <|
        \_ ->
            expectSettled "i1"
                relativeAwaiting
                (relMsg "r-rel" relativeAwaiting VerifiedByHostObservation VerdictVerified (Just RelativePass) (Just (bindingFor relativeAwaiting "i1")))
                (\after ->
                    Expect.all
                        [ \_ -> Expect.equal Nothing after.qualificationAuthority
                        , \_ -> Expect.equal QualificationNotRequired (qualificationStatusFor after)
                        ]
                        ()
                )
    , test "R04-P05 executable-required relative item settles on an executed check and stays relative" <|
        \_ ->
            expectSettled "i1"
                executableRelativeAwaiting
                (relMsg "r-rel" executableRelativeAwaiting VerifiedByExecutedCheck VerdictVerified (Just RelativePass) (Just (bindingFor executableRelativeAwaiting "i1")))
                (\after ->
                    let
                        receipt =
                            firstReceiptOf "i1" after
                    in
                    Expect.all
                        [ \_ -> Expect.equal (Just BaselineRelativeCriterion) (Maybe.map .criterion receipt)
                        , \_ -> Expect.equal (Just (Just RelativePass)) (Maybe.map .relativeResult receipt)
                        , \_ -> Expect.equal Nothing after.qualificationAuthority
                        , \_ -> Expect.equal QualificationUnproven (qualificationStatusFor after)
                        ]
                        ()
                )
    , test "R04-P06 executable-required absolute item settles on an executed check" <|
        \_ ->
            expectSettled "i1"
                executableAbsoluteAwaiting
                (absMsg "r-abs" executableAbsoluteAwaiting VerifiedByExecutedCheck VerdictVerified)
                (\after ->
                    Expect.all
                        [ \_ -> Expect.equal (Just AbsoluteCriterion) (Maybe.map .criterion (firstReceiptOf "i1" after))
                        , \_ -> Expect.equal Nothing after.qualificationAuthority
                        ]
                        ()
                )
    , test "R04-P07 semantic-eligible relative item settles on a host observation under its criterion" <|
        \_ ->
            expectSettled "i1"
                semanticRelativeAwaiting
                (relMsg "r-rel" semanticRelativeAwaiting VerifiedByHostObservation VerdictVerified (Just RelativePass) (Just (bindingFor semanticRelativeAwaiting "i1")))
                (\after ->
                    Expect.all
                        [ \_ -> Expect.equal (Just BaselineRelativeCriterion) (Maybe.map .criterion (firstReceiptOf "i1" after))
                        , \_ -> Expect.equal Nothing after.qualificationAuthority
                        ]
                        ()
                )
    ]


-- ---------------------------------------------------------------------------
-- R05 — alternate-path conservation
-- ---------------------------------------------------------------------------


attestationCountOf : String -> Model -> Int
attestationCountOf itemId model =
    case findItem itemId model of
        Just item ->
            List.length item.attestations

        Nothing ->
            0


dependencyIdle : Model
dependencyIdle =
    plainInit
        [ specOf "i1" RequireHostVerification BaselineRelativeCriterion []
        , specOf "i2" RequireHostVerification BaselineRelativeCriterion [ "i1" ]
        ]


r05Tests : List Test
r05Tests =
    [ test "R05-A01 a relative host-verification obligation refuses a model attestation" <|
        \_ ->
            expectRefusedWith
                (HostVerificationRequired "i1")
                (attestMsg attestablePolicyRelativeAwaiting)
                attestablePolicyRelativeAwaiting
    , test "R05-A02 a relative executable-verification obligation refuses a model attestation" <|
        \_ ->
            expectRefusedWith
                (HostVerificationRequired "i1")
                (attestMsg executableSemanticPolicyRelativeAwaiting)
                executableSemanticPolicyRelativeAwaiting
    , test "R05-A03 an absolute semantic obligation still attests under the incumbent policy" <|
        \_ ->
            let
                ( after, effect ) =
                    applyTo (attestMsg semanticAbsoluteAwaiting) semanticAbsoluteAwaiting
            in
            Expect.all
                [ \_ -> Expect.equal Nothing (refusalViolation effect)
                , \_ -> Expect.equal (Just Attested) (stateOf "i1" after)
                , \_ -> Expect.equal 1 (attestationCountOf "i1" after)
                , \_ -> Expect.equal 0 (receiptCountOf "i1" after)
                ]
                ()
    , test "R05-A04 a relative semantic obligation attests without minting relative credit" <|
        \_ ->
            let
                ( after, effect ) =
                    applyTo (attestMsg semanticRelativeAwaiting) semanticRelativeAwaiting
            in
            Expect.all
                [ \_ -> Expect.equal Nothing (refusalViolation effect)
                , \_ -> Expect.equal (Just Attested) (stateOf "i1" after)
                , \_ -> Expect.equal 1 (attestationCountOf "i1" after)
                -- An attestation mints NO relative receipt and NO relative credit.
                , \_ -> Expect.equal 0 (receiptCountOf "i1" after)
                , \_ -> Expect.equal Nothing after.qualificationAuthority
                ]
                ()
    , test "R05-D01 a dependent remains blocked while its relative prerequisite is unsettled" <|
        \_ ->
            expectRefusedWith
                (UnresolvedBlockers "i2")
                (SelectItem { expectRevision = dependencyIdle.revision, itemId = "i2" })
                dependencyIdle
    , test "R05-D02 a relative-settled prerequisite releases its dependent" <|
        \_ ->
            let
                settled =
                    relativeSettled dependencyIdle

                ( after, effect ) =
                    applyTo (SelectItem { expectRevision = settled.revision, itemId = "i2" }) settled
            in
            Expect.all
                [ \_ -> Expect.equal Nothing (refusalViolation effect)
                , \_ -> Expect.equal (Just "i2") after.activeItemId
                , \_ -> Expect.equal (Just InProgress) (stateOf "i2" after)
                , \_ -> Expect.equal (Just BaselineRelativeCriterion) (Maybe.map .criterion (firstReceiptOf "i1" after))
                ]
                ()
    , test "R05-D03 a refused relative receipt leaves the dependent blocked" <|
        \_ ->
            let
                requested =
                    awaiting "i1" dependencyIdle

                ( tried, effect ) =
                    applyTo (relMsg "r-rel" requested VerifiedByHostObservation VerdictVerified (Just RelativeRegression) (Just (bindingFor requested "i1"))) requested
            in
            Expect.all
                [ \_ -> Expect.equal (Just (RelativeReceiptIneligible "i1")) (refusalViolation effect)
                , \_ -> Expect.equal (Just AwaitingVerification) (stateOf "i1" tried)
                , \_ -> Expect.equal 0 (receiptCountOf "i1" tried)
                , \_ ->
                    Expect.equal
                        (RefuseTransition (UnresolvedBlockers "i2"))
                        (Tuple.second (applyTo (SelectItem { expectRevision = tried.revision, itemId = "i2" }) tried))
                ]
                ()
    , test "R05-W01 withdrawing a relative obligation mints no relative credit" <|
        \_ ->
            let
                ( after, effect ) =
                    applyTo (WithdrawItem { expectRevision = relativeAwaiting.revision, itemId = "i1", reason = "scope removed" }) relativeAwaiting
            in
            Expect.all
                [ \_ -> Expect.equal Nothing (refusalViolation effect)
                , \_ -> Expect.equal (Just Withdrawn) (stateOf "i1" after)
                , \_ -> Expect.equal 0 (receiptCountOf "i1" after)
                ]
                ()
    , test "R05-W02 a relative-verified obligation cannot be withdrawn" <|
        \_ ->
            let
                verified =
                    relativeSettled relativeAwaiting
            in
            expectRefusedWith
                (ItemNotEligible "i1")
                (WithdrawItem { expectRevision = verified.revision, itemId = "i1", reason = "late removal" })
                verified
    , test "R05-C01 a relative-verified child plus an absolute-verified root authorizes parent completion" <|
        \_ ->
            let
                ( after, effect ) =
                    applyTo EvaluateCompletion completedLedger
            in
            Expect.all
                [ \_ -> Expect.equal Nothing (refusalViolation effect)
                , \_ -> Expect.equal (Terminal (DispositionCompleted "parent_completion_authorized")) after.status
                , \_ ->
                    case effect of
                        AuthorizeParentCompletion revision ->
                            Expect.equal after.revision revision

                        _ ->
                            Expect.fail "expected AuthorizeParentCompletion"
                ]
                ()
    , test "R05-C02 a relative-verified child alone does not satisfy the parent obligation" <|
        \_ ->
            let
                childOnly =
                    relativeSettled relativeAwaiting

                ( after, effect ) =
                    applyTo EvaluateCompletion childOnly
            in
            Expect.all
                [ \_ -> Expect.equal (HoldParentCompletion "unfinished" (UnfinishedMandatoryItems 1)) effect
                , \_ -> Expect.equal (Just InProgress) (stateOf "root" after)
                ]
                ()
    , test "R05-C03 relative credit does not satisfy an absolute executable qualification requirement" <|
        \_ ->
            let
                ( _, effect ) =
                    applyTo EvaluateCompletion executableCompletedLedger
            in
            Expect.equal
                (HoldParentCompletion "executable_qualification_unproven" ExecutableQualificationUnproven)
                effect
    , test "R05-C04 an unsettled relative obligation holds parent completion as awaiting verification" <|
        \_ ->
            let
                ( _, effect ) =
                    applyTo EvaluateCompletion relativeAwaiting
            in
            Expect.equal (HoldParentCompletion "awaiting_verification" (ItemsAwaitingVerification 1)) effect
    ]


suite : Test
suite =
    describe "BRQ-04-B-C3 executable authority conservation (R04, R05)"
        (List.concat
            [ refusalTests r04Refusals
            , r04Positives
            , r05Tests
            ]
        )
