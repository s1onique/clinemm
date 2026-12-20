module TaskWorkLedgerTest exposing (suite)

{-| Elm-native tests for the Task Work Ledger transition kernel.

ACT-CLINEMM-R2-TASK-WORK-LEDGER-ELM01 (W8).

These tests exercise the REAL transition kernel (`Transition.apply`) — not a
copy of its rules, and not constants re-declared by the test. Each assertion is
made against the kernel's returned model or its returned predicted effect.

Test ids (T*) match the frozen qualification matrix in the reconnaissance
report §W6 supplemented by the ACT's additional load-bearing controls.
-}

import Codec
import Domain exposing (..)
import Expect
import Json.Decode as Decode
import Json.Encode as Encode
import Test exposing (..)
import Transition exposing (apply)



-- ---------------------------------------------------------------------------
-- Fixtures and helpers
-- ---------------------------------------------------------------------------


itemSpec : String -> List String -> ItemSpec
itemSpec itemId dependencies =
    { itemId = itemId
    , parentItemId = Nothing
    , title = "work " ++ itemId
    , dependencies = dependencies
    , verificationCondition = Just ("condition for " ++ itemId)
    , nextAction = Nothing
    -- Schema v3: every item spec carries an assurance requirement. The fixture
    -- keeps the STRICT default (`RequireHostVerification`) so no pre-existing
    -- witness is silently widened to semantic attestation.
    , assuranceRequirement = RequireHostVerification
    , criterion = AbsoluteCriterion
    }


initMsg : List ItemSpec -> Msg
initMsg items =
    Initialize
        { sessionId = "session-1"
        , taskId = "task-1"
        , objective = "produce a falsification report"
        , completionCondition = Just "report exists with a 10-row matrix"
        , roundLimit = 8
        , items = items
        -- Schema v3 host-supplied authority. These reproduce EXACTLY what the
        -- codec yields when the fields are absent (see Codec.decodePolicy /
        -- Codec.decodeRootAssurance): the strictest possible values, so the
        -- native suite never silently widens a witness into attestation.
        , completionPolicy = HostVerificationOnly
        , rootAssurance = RequireHostVerification
        -- ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
        -- (EQI-02): the HOST-OWNED task-level executable-qualification
        -- REQUIREMENT is part of the initialization payload. It is established
        -- at task admission, before any model turn, and no operation accepts
        -- it — so the model can neither grant nor revoke it.
        --
        -- The native fixture reproduces EXACTLY what the codec yields when the
        -- field is absent (see Codec.decodeOptionalQualificationRequirement):
        -- the LEGACY default, so the native suite keeps exercising the
        -- legacy behaviour and never silently widens a witness into an
        -- executable-qualification requirement.
        --
        -- ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1
        -- (EQI-03-C1, W4.3): this fixture was STALE — it predated the EQI-02
        -- field and no longer compiled ("the qualificationRequirement field is
        -- missing"). It is repaired here, on the same authority surface.
        , qualificationRequirement = NoExecutableQualificationRequired
        }


startWith : List ItemSpec -> Model
startWith items =
    firstModel (apply (initMsg items) emptyModel)


firstModel : ( Model, Effect ) -> Model
firstModel ( model, _ ) =
    model


effectOf : Msg -> Model -> Effect
effectOf msg model =
    Tuple.second (apply msg model)


{-| Apply an operation whose revision field is derived from the current model.
Keeps fixtures honest: a stale revision can never be sent by accident.
-}
step : (Int -> Msg) -> Model -> Model
step build model =
    firstModel (apply (build model.revision) model)


selectStep : String -> Model -> Model
selectStep itemId =
    step (\revision -> SelectItem { expectRevision = revision, itemId = itemId })


checkpointStep : String -> Model -> Model
checkpointStep itemId =
    step
        (\revision ->
            CheckpointItem
                { expectRevision = revision
                , itemId = itemId
                , checkpointId = "cp-1"
                , summary = "matrix assembled"
                , evidenceRefs = [ "evidence:matrix" ]
                , nextAction = Just "verify the matrix"
                }
        )


observeStep : String -> List String -> Bool -> Model -> Model
observeStep itemId refs evidenceBearing =
    step
        (\revision ->
            ObserveProgress
                { expectRevision = revision
                , itemId = itemId
                , evidenceRefs = refs
                , evidenceBearing = evidenceBearing
                }
        )


yieldStep : String -> QuantumDisposition -> Model -> Model
yieldStep itemId disposition =
    step
        (\revision ->
            YieldQuantum
                { expectRevision = revision
                , itemId = itemId
                , disposition = disposition
                }
        )


requestVerificationStep : String -> Model -> Model
requestVerificationStep itemId =
    step (\revision -> RequestVerification { expectRevision = revision, itemId = itemId })


verifyStep : String -> VerificationSource -> Verdict -> String -> Model -> Model
verifyStep itemId source verdict receiptId model =
    let
        bound =
            case findItem itemId model of
                Just item ->
                    ( item.conditionId, Maybe.withDefault 0 item.pendingRequestRevision )

                Nothing ->
                    ( "", 0 )
    in
    step
        (\revision ->
            ConsumeVerification
                { expectRevision = revision
                , itemId = itemId
                , receiptId = receiptId
                , source = source
                , verdict = verdict
                , conditionId = Tuple.first bound
                , requestRevision = Tuple.second bound
                
                    , criterion = AbsoluteCriterion
                    , relativeResult = Nothing
                    , relativeBinding = Nothing
                }
        )
        model


blockStep : String -> List String -> Model -> Model
blockStep itemId blockers =
    step (\revision -> BlockItem { expectRevision = revision, itemId = itemId, blockers = blockers })


withdrawStep : String -> String -> Model -> Model
withdrawStep itemId reason =
    step (\revision -> WithdrawItem { expectRevision = revision, itemId = itemId, reason = reason })


decomposeStep : String -> List ItemSpec -> Model -> Model
decomposeStep itemId specs =
    step (\revision -> DecomposeItem { expectRevision = revision, itemId = itemId, items = specs })


expectItem : String -> Model -> (WorkItem -> Expect.Expectation) -> Expect.Expectation
expectItem itemId model assert =
    case findItem itemId model of
        Just item ->
            assert item

        Nothing ->
            Expect.fail ("item not found: " ++ itemId)


{-| A verified item, produced only through the host-verification path.
-}
verifiedModel : String -> Model -> Model
verifiedModel itemId model =
    model
        |> selectStep itemId
        |> requestVerificationStep itemId
        |> verifyStep itemId VerifiedByHostObservation VerdictVerified "receipt-1"


-- ---------------------------------------------------------------------------
-- Suite
-- ---------------------------------------------------------------------------


-- NOTE: `decomposeStep` is declared ONCE, above (its single definition is the
-- semantic witness T3 relies on). ACT-CLINEMM-R2-TWL-FINAL-PRODUCTION-CLOSURE-01-
-- AMENDMENT-01 removed a byte-identical duplicate declaration that shadowed it and
-- made the whole test module fail to compile with "NAME CLASH ... multiple
-- `decomposeStep` declarations". No witness was deleted or weakened.
recordRoundStep : String -> String -> Model -> Model
recordRoundStep itemId roundId =
    step (\revision -> RecordRound { expectRevision = revision, itemId = itemId, roundId = roundId })


childSpec : String -> String -> ItemSpec
childSpec itemId parentItemId =
    { itemId = itemId
    , parentItemId = Just parentItemId
    , title = "child " ++ itemId
    , dependencies = []
    , verificationCondition = Just ("condition for " ++ itemId)
    , nextAction = Nothing
    -- Same strict default as `itemSpec` (schema v3 assurance requirement).
    , assuranceRequirement = RequireHostVerification
    , criterion = AbsoluteCriterion
    }


{-| ACT-CLINEMM-TWL-DECOMPOSITION-HANDOFF-01 CORRECTION-01 (W2) — a child spec
that depends on an existing obligation, so it is NOT immediately eligible until
that obligation is dispositioned.
-}
dependentChildSpec : String -> String -> String -> ItemSpec
dependentChildSpec itemId parentItemId dependencyId =
    let
        base =
            childSpec itemId parentItemId
    in
    { base | dependencies = [ dependencyId ] }


{-| ACT-CLINEMM-TWL-DECOMPOSITION-HANDOFF-01 — the model-facing breakdown
operation (`ProposeBreakdown`), revision derived from the current model.
-}
breakdownStep : String -> List ItemSpec -> Model -> Model
breakdownStep parentItemId specs =
    step (\revision -> ProposeBreakdown { expectRevision = revision, parentItemId = parentItemId, items = specs })


{-| Small projections used by the decomposition-handoff witnesses so a conserved
fact can be compared before/after without restating the record shape.
-}
conditionIdOf : String -> Model -> String
conditionIdOf itemId model =
    case findItem itemId model of
        Just item ->
            item.conditionId

        Nothing ->
            ""


assuranceOf : String -> Model -> String
assuranceOf itemId model =
    case findItem itemId model of
        Just item ->
            assuranceRequirementName item.assuranceRequirement

        Nothing ->
            ""


chargedOf : String -> Model -> List String
chargedOf itemId model =
    case findItem itemId model of
        Just item ->
            item.chargedRoundIds

        Nothing ->
            []


yieldCountOf : String -> Model -> Int
yieldCountOf itemId model =
    case findItem itemId model of
        Just item ->
            item.yieldCount

        Nothing ->
            -1


stateOf : String -> Model -> String
stateOf itemId model =
    case findItem itemId model of
        Just item ->
            workStateName item.state

        Nothing ->
            "missing"


childIdsOf : String -> Model -> List String
childIdsOf itemId model =
    case findItem itemId model of
        Just item ->
            item.childItemIds

        Nothing ->
            []


childParentOf : String -> Model -> Maybe String
childParentOf itemId model =
    case findItem itemId model of
        Just item ->
            item.parentItemId

        Nothing ->
            Nothing


suite : Test
suite =
    describe "Task Work Ledger transition kernel"
        [ t1_quantumExpiryConservesWork
        , t2_yieldAndResumeConserveProgress
        , t3_decompositionCannotSatisfyParent
        , t4_missingPrerequisitesStayExplicit
        , t5_repeatedStagnationIsNotProgress
        , t6_evidenceBearingInvestigationIsProgress
        , t7_restoreConservesOutstandingWork
        , t8_restartRestoresCommittedRevision
        , t9_parentCompletionCannotDiscardWork
        , t10_cancellationConservesItems
        , t13_verificationAuthorityNotWeakened
        , t14_staleRevisionRejected
        , t15_crossSessionMutationRejected
        , t18_modelAssertionCannotManufactureReceipt
        , t20_deterministicSnapshots
        , t21_decomposedParentReachesVerification
        , t22_inactiveItemYieldIsRefused
        , t23_eightRoundsDriveSchedulingBoundary
        , t24_roundReplayIsNotDoubleCharged
        , t25_receiptMustAnswerTheAuthorizedCondition
        , t26_decompositionHandoffReleasesOwnership
        , t26b_handoffProducesNoSchedulingEvent
        , t26c_handoffConsidersEligibleDescendants
        , t27_nestedDecompositionHandoff
        , t28_breakdownOfInactiveItemPreservesOwner
        , t29_emptyAndIneligibleBreakdownPreserveOwnership
        , t30_refusedBreakdownIsInert
        ]


{-| T1 — an execution-quantum expiry conserves the unfinished item: identity,
evidence, checkpoint and next action survive; the item is NOT verified,
withdrawn, decomposed or deleted.
-}
t1_quantumExpiryConservesWork : Test
t1_quantumExpiryConservesWork =
    test "T1 quantum expiry conserves unfinished work" <|
        \_ ->
            let
                before =
                    startWith [ itemSpec "i1" [] ]
                        |> selectStep "i1"
                        |> observeStep "i1" [ "evidence:matrix" ] True
                        |> checkpointStep "i1"

                effect =
                    effectOf
                        (YieldQuantum
                            { expectRevision = before.revision
                            , itemId = "i1"
                            , disposition = QuantumYield
                            }
                        )
                        before

                after =
                    yieldStep "i1" QuantumYield before
            in
            Expect.all
                [ \_ -> Expect.equal (YieldToParent "quantum_yield" "i1" after.revision) effect
                , \_ ->
                    expectItem "i1" after
                        (\item ->
                            Expect.all
                                [ \i -> Expect.equal InProgress i.state
                                , \i -> Expect.equal [ "evidence:matrix" ] i.evidenceRefs
                                , \i -> Expect.equal (Just "cp-1") (Maybe.map .checkpointId i.checkpoint)
                                , \i -> Expect.equal (Just "verify the matrix") i.nextAction
                                , \i -> Expect.equal 1 i.yieldCount
                                ]
                                item
                        )
                , \_ -> Expect.equal Nothing after.activeItemId
                , \_ -> Expect.equal 2 (workItemCount after)
                ]
                ()


{-| T2 — yield then resume: the same items at the same identities, with the
checkpoint and continuation condition intact, and the revision monotonic.
-}
t2_yieldAndResumeConserveProgress : Test
t2_yieldAndResumeConserveProgress =
    test "T2 yield and resume conserve progress and continuation" <|
        \_ ->
            let
                yielded =
                    startWith [ itemSpec "i1" [] ]
                        |> selectStep "i1"
                        |> checkpointStep "i1"
                        |> yieldStep "i1" QuantumYield

                resumed =
                    selectStep "i1" yielded
            in
            Expect.all
                [ \_ -> Expect.equal [ "root", "i1" ] (List.map .itemId resumed.items)
                , \_ -> Expect.equal (Just "i1") resumed.activeItemId
                , \_ ->
                    expectItem "i1" resumed
                        (\item ->
                            Expect.all
                                [ \i -> Expect.equal InProgress i.state
                                , \i -> Expect.equal (Just "cp-1") (Maybe.map .checkpointId i.checkpoint)
                                , \i -> Expect.equal (Just "verify the matrix") i.nextAction
                                , \i -> Expect.equal 1 i.yieldCount
                                ]
                                item
                        )
                , \_ -> Expect.equal 0 resumed.quantum.roundsUsed
                , \_ -> Expect.equal 8 resumed.quantum.roundLimit
                , \_ -> Expect.atLeast (yielded.revision + 1) resumed.revision
                ]
                ()


{-| T3 — creating children never satisfies the parent. After a full breakdown of
every item the parent is still outstanding and completion is still held.
-}
t3_decompositionCannotSatisfyParent : Test
t3_decompositionCannotSatisfyParent =
    test "T3 decomposition cannot silently satisfy the parent" <|
        \_ ->
            let
                decomposed =
                    startWith [ itemSpec "i1" [] ]
                        |> decomposeStep "i1" [ itemSpec "i1-a" [], itemSpec "i1-b" [] ]

                childrenVerified =
                    decomposed
                        |> verifiedModel "i1-a"
                        |> verifiedModel "i1-b"
            in
            Expect.all
                [ \_ -> expectItem "i1" childrenVerified (\item -> Expect.equal Decomposed item.state)
                , \_ ->
                    expectItem "i1" childrenVerified
                        (\item -> Expect.equal [ "i1-a", "i1-b" ] item.childItemIds)
                , \_ -> Expect.equal [ "root", "i1" ] (mandatoryOutstanding childrenVerified)
                , \_ ->
                    case effectOf EvaluateCompletion childrenVerified of
                        HoldParentCompletion _ (UnfinishedMandatoryItems count) ->
                            Expect.equal 2 count

                        other ->
                            Expect.fail ("expected an unfinished-items hold, got " ++ Debug.toString other)
                ]
                ()


{-| T4 — missing prerequisites remain explicit: a dependency that is not
verified keeps the dependent item ineligible, and blocked work stays blocked.
-}
t4_missingPrerequisitesStayExplicit : Test
t4_missingPrerequisitesStayExplicit =
    test "T4 missing prerequisites remain explicit" <|
        \_ ->
            let
                base =
                    startWith [ itemSpec "a" [], itemSpec "b" [ "a" ] ]

                blockedModel =
                    base |> blockStep "b" [ "needs external spec" ]
            in
            Expect.all
                [ \_ ->
                    case effectOf (SelectItem { expectRevision = base.revision, itemId = "b" }) base of
                        RefuseTransition (UnresolvedBlockers "b") ->
                            Expect.pass

                        other ->
                            Expect.fail ("expected unresolved blockers, got " ++ Debug.toString other)
                , \_ ->
                    expectItem "b" blockedModel
                        (\item -> Expect.equal [ "needs external spec" ] item.blockers)
                , \_ -> expectItem "b" blockedModel (\item -> Expect.equal Blocked item.state)
                , \_ ->
                    case
                        effectOf
                            (SelectItem { expectRevision = blockedModel.revision, itemId = "b" })
                            blockedModel
                    of
                        RefuseTransition (UnresolvedBlockers "b") ->
                            Expect.pass

                        other ->
                            Expect.fail ("expected unresolved blockers, got " ++ Debug.toString other)
                ]
                ()


{-| T5 — repeated identical inspection is not progress and grants no extra
execution: the second observation with the same evidence leaves the ledger
byte-identical (no revision bump), so stagnation accounting keeps seeing it.
-}
t5_repeatedStagnationIsNotProgress : Test
t5_repeatedStagnationIsNotProgress =
    test "T5 repeated stagnation does not authorize progress or retries" <|
        \_ ->
            let
                once =
                    startWith [ itemSpec "i1" [] ]
                        |> selectStep "i1"
                        |> observeStep "i1" [ "evidence:same" ] True

                twice =
                    observeStep "i1" [ "evidence:same" ] True once

                activityOnly =
                    observeStep "i1" [] False twice
            in
            Expect.all
                [ \_ -> Expect.equal NoEffect (effectOf (ObserveProgress { expectRevision = once.revision, itemId = "i1", evidenceRefs = [ "evidence:same" ], evidenceBearing = True }) once)
                , \_ -> Expect.equal once.revision twice.revision
                , \_ -> Expect.equal twice.revision activityOnly.revision
                , \_ -> expectItem "i1" twice (\item -> Expect.equal [ "evidence:same" ] item.evidenceRefs)
                , \_ ->
                    case effectOf EvaluateCompletion twice of
                        HoldParentCompletion _ _ ->
                            Expect.pass

                        other ->
                            Expect.fail ("completion must stay held, got " ++ Debug.toString other)
                ]
                ()


{-| T6 — evidence-bearing read-only investigation is representable as progress,
while tool activity that carries no evidence reference is not.
-}
t6_evidenceBearingInvestigationIsProgress : Test
t6_evidenceBearingInvestigationIsProgress =
    test "T6 evidence-bearing read-only investigation is progress" <|
        \_ ->
            let
                selected =
                    startWith [ itemSpec "i1" [] ] |> selectStep "i1"

                withEvidence =
                    observeStep "i1" [ "grep:matrix-rows=10" ] True selected
            in
            Expect.all
                [ \_ -> Expect.equal (selected.revision + 1) withEvidence.revision
                , \_ ->
                    expectItem "i1" withEvidence
                        (\item -> Expect.equal [ "grep:matrix-rows=10" ] item.evidenceRefs)
                , \_ -> expectItem "i1" withEvidence (\item -> Expect.equal InProgress item.state)
                , \_ -> Expect.equal selected.revision (observeStep "i1" [] False selected).revision
                ]
                ()


encodeToString : Model -> String
encodeToString model =
    Encode.encode 0 (Codec.encodeModel model)


{-| T7 — a committed snapshot conserves outstanding work across a round-trip
through the wire codec, and restoring it grants no authority: no active
execution, ledger suspended, nothing promoted to verified.
-}
t7_restoreConservesOutstandingWork : Test
t7_restoreConservesOutstandingWork =
    test "T7 compaction/restore cannot erase outstanding work" <|
        \_ ->
            let
                committed =
                    startWith [ itemSpec "i1" [] ]
                        |> selectStep "i1"
                        |> observeStep "i1" [ "evidence:matrix" ] True
                        |> checkpointStep "i1"
                        |> yieldStep "i1" QuantumYield

                decoded =
                    Decode.decodeString Codec.modelDecoder (encodeToString committed)

                restored =
                    case decoded of
                        Ok snapshot ->
                            firstModel (apply (RestoreSnapshot snapshot) emptyModel)

                        Err _ ->
                            emptyModel
            in
            Expect.all
                [ \_ -> Expect.equal (Ok committed) decoded
                , \_ -> Expect.equal [ "root", "i1" ] (List.map .itemId restored.items)
                , \_ -> Expect.equal [ "root", "i1" ] (mandatoryOutstanding restored)
                , \_ -> Expect.equal Nothing restored.activeItemId
                , \_ -> Expect.equal True restored.suspended
                , \_ ->
                    expectItem "i1" restored
                        (\item ->
                            Expect.all
                                [ \i -> Expect.equal InProgress i.state
                                , \i -> Expect.equal (Just "cp-1") (Maybe.map .checkpointId i.checkpoint)
                                , \i -> Expect.equal (Just "verify the matrix") i.nextAction
                                ]
                                item
                        )
                ]
                ()



restoreInto : Model -> Model -> Model
restoreInto snapshot target =
    firstModel (apply (RestoreSnapshot snapshot) target)


{-| T8 — a restart restores the EXACT committed revision, and a stale
pre-restart update cannot overwrite the restored state.
-}
t8_restartRestoresCommittedRevision : Test
t8_restartRestoresCommittedRevision =
    test "T8 restart restores the committed revision" <|
        \_ ->
            let
                committed =
                    startWith [ itemSpec "i1" [] ]
                        |> selectStep "i1"
                        |> checkpointStep "i1"
                        |> yieldStep "i1" QuantumYield

                restored =
                    restoreInto committed emptyModel

                resumed =
                    step (\_ -> Resume) restored

                staleAttempt =
                    effectOf (SelectItem { expectRevision = 1, itemId = "i1" }) resumed
            in
            Expect.all
                [ \_ -> Expect.equal committed.revision restored.revision
                , \_ -> Expect.equal committed.items restored.items
                , \_ ->
                    Expect.equal
                        (Just (transitionIdFor restored.sessionId restored.revision "restore_snapshot"))
                        restored.lastTransitionId
                , \_ ->
                    case staleAttempt of
                        RefuseTransition (StaleRevision 1 _) ->
                            Expect.pass

                        other ->
                            Expect.fail ("expected a stale-revision refusal, got " ++ Debug.toString other)
                ]
                ()


{-| T9 — a parent completion claim consults the committed ledger: any unfinished
mandatory item holds it, and only a host-verified root authorizes it.
-}
t9_parentCompletionCannotDiscardWork : Test
t9_parentCompletionCannotDiscardWork =
    test "T9 parent completion cannot discard mandatory unfinished work" <|
        \_ ->
            let
                rootOnlyVerified =
                    startWith [ itemSpec "i1" [] ] |> verifiedModel "root"

                everythingVerified =
                    rootOnlyVerified |> verifiedModel "i1"
            in
            Expect.all
                [ \_ -> Expect.equal [ "i1" ] (mandatoryOutstanding rootOnlyVerified)
                , \_ ->
                    case effectOf EvaluateCompletion rootOnlyVerified of
                        HoldParentCompletion "unfinished" (UnfinishedMandatoryItems 1) ->
                            Expect.pass

                        other ->
                            Expect.fail ("expected an unfinished work hold, got " ++ Debug.toString other)
                , \_ -> Expect.equal [] (mandatoryOutstanding everythingVerified)
                , \_ ->
                    case effectOf EvaluateCompletion everythingVerified of
                        AuthorizeParentCompletion _ ->
                            Expect.pass

                        other ->
                            Expect.fail ("expected completion authorization, got " ++ Debug.toString other)
                ]
                ()


{-| T10 — cancellation preserves every item and its exact disposition, records
the reason, and freezes engineering transitions.
-}
t10_cancellationConservesItems : Test
t10_cancellationConservesItems =
    test "T10 cancellation conserves items and authority" <|
        \_ ->
            let
                before =
                    startWith [ itemSpec "i1" [], itemSpec "i2" [] ]
                        |> verifiedModel "i1"

                cancelled =
                    step (\revision -> Cancel { expectRevision = revision, reason = "operator stop" }) before
            in
            Expect.all
                [ \_ -> Expect.equal (Terminal (DispositionCancelled "operator stop")) cancelled.status
                , \_ -> Expect.equal (Just "operator stop") cancelled.terminalReason
                , \_ -> Expect.equal before.items cancelled.items
                , \_ -> Expect.equal [ "root", "i2" ] (mandatoryOutstanding cancelled)
                , \_ ->
                    case effectOf (SelectItem { expectRevision = cancelled.revision, itemId = "i2" }) cancelled of
                        RefuseTransition (TerminalLedgerFrozen _) ->
                            Expect.pass

                        other ->
                            Expect.fail ("expected a frozen-ledger refusal, got " ++ Debug.toString other)
                ]
                ()


{-| T13 — the existing verification authority is not weakened: only a host
observation may verify, and `unavailable` never promotes an item.
-}
t13_verificationAuthorityNotWeakened : Test
t13_verificationAuthorityNotWeakened =
    test "T13 verification authority is not weakened" <|
        \_ ->
            let
                awaiting =
                    startWith [ itemSpec "i1" [] ]
                        |> selectStep "i1"
                        |> requestVerificationStep "i1"

                refusedByCommandExit =
                    effectOf
                        (ConsumeVerification
                            { expectRevision = awaiting.revision
                            , itemId = "i1"
                            , receiptId = "r-exit"
                            , source = InferredFromCommandExit
                            , verdict = VerdictVerified
                            , conditionId = "cond:condition for i1"
                            , requestRevision = awaiting.revision
                            
                                , criterion = AbsoluteCriterion
                                , relativeResult = Nothing
                                , relativeBinding = Nothing
                            }
                        )
                        awaiting

                afterUnavailable =
                    verifyStep "i1" VerifiedByHostObservation VerdictUnavailable "r-unavailable" awaiting
            in
            Expect.all
                [ \_ ->
                    case refusedByCommandExit of
                        RefuseTransition (VerificationNotFromHost "command_exit") ->
                            Expect.pass

                        other ->
                            Expect.fail ("expected a host-only refusal, got " ++ Debug.toString other)
                , \_ -> expectItem "i1" awaiting (\item -> Expect.equal AwaitingVerification item.state)
                , \_ -> expectItem "i1" awaiting (\item -> Expect.equal [] item.receipts)
                , \_ -> expectItem "i1" afterUnavailable (\item -> Expect.equal AwaitingVerification item.state)
                , \_ -> expectItem "i1" afterUnavailable (\item -> Expect.equal 1 (List.length item.receipts))
                , \_ -> Expect.equal [ "root", "i1" ] (mandatoryOutstanding afterUnavailable)
                ]
                ()


{-| T14 — a stale revision is refused and leaves the model byte-identical.
-}
t14_staleRevisionRejected : Test
t14_staleRevisionRejected =
    test "T14 stale revision mutation is rejected" <|
        \_ ->
            let
                model =
                    startWith [ itemSpec "i1" [] ]

                ( after, effect ) =
                    apply (SelectItem { expectRevision = model.revision + 7, itemId = "i1" }) model
            in
            Expect.all
                [ \_ -> Expect.equal (RefuseTransition (StaleRevision (model.revision + 7) model.revision)) effect
                , \_ -> Expect.equal model after
                , \_ -> Expect.equal Nothing after.activeItemId
                ]
                ()


{-| T15 — cross-session and cross-lifecycle mutation is rejected: a snapshot may
not be restored over a live ledger, a snapshot without session identity is
refused, and an unsupported schema version fails closed.
-}
t15_crossSessionMutationRejected : Test
t15_crossSessionMutationRejected =
    test "T15 cross-session mutation is rejected" <|
        \_ ->
            let
                live =
                    startWith [ itemSpec "i1" [] ]

                snapshot =
                    { live | revision = 4 }

                wrongSchema =
                    { snapshot | schemaVersion = 99 }

                noSession =
                    { snapshot | sessionId = "" }
            in
            Expect.all
                [ \_ -> Expect.equal (RefuseTransition AlreadyInitialized) (effectOf (RestoreSnapshot snapshot) live)
                , \_ ->
                    Expect.equal
                        (RefuseTransition (SnapshotSchemaUnsupported 99))
                        (effectOf (RestoreSnapshot wrongSchema) emptyModel)
                , \_ ->
                    case effectOf (RestoreSnapshot noSession) emptyModel of
                        RefuseTransition (SessionMismatch "" _) ->
                            Expect.pass

                        other ->
                            Expect.fail ("expected a session-mismatch refusal, got " ++ Debug.toString other)
                ]
                ()


{-| T18 — a model-authored completion claim cannot manufacture a host receipt.
-}
t18_modelAssertionCannotManufactureReceipt : Test
t18_modelAssertionCannotManufactureReceipt =
    test "T18 a model completion claim is not a verification receipt" <|
        \_ ->
            let
                awaiting =
                    startWith [ itemSpec "i1" [] ]
                        |> selectStep "i1"
                        |> requestVerificationStep "i1"

                claimed =
                    effectOf
                        (ConsumeVerification
                            { expectRevision = awaiting.revision
                            , itemId = "i1"
                            , receiptId = "model-says-done"
                            , source = AssertedByModel
                            , verdict = VerdictVerified
                            , conditionId = "cond:condition for i1"
                            , requestRevision = awaiting.revision
                            
                                , criterion = AbsoluteCriterion
                                , relativeResult = Nothing
                                , relativeBinding = Nothing
                            }
                        )
                        awaiting

                structural =
                    effectOf
                        (ConsumeVerification
                            { expectRevision = awaiting.revision
                            , itemId = "i1"
                            , receiptId = "children-all-verified"
                            , source = InferredFromStructure
                            , verdict = VerdictVerified
                            , conditionId = "cond:condition for i1"
                            , requestRevision = awaiting.revision
                            
                                , criterion = AbsoluteCriterion
                                , relativeResult = Nothing
                                , relativeBinding = Nothing
                            }
                        )
                        awaiting
            in
            Expect.all
                [ \_ ->
                    case claimed of
                        RefuseTransition (VerificationNotFromHost "model_assertion") ->
                            Expect.pass

                        other ->
                            Expect.fail ("expected a model-assertion refusal, got " ++ Debug.toString other)
                , \_ ->
                    case structural of
                        RefuseTransition (VerificationNotFromHost "structure") ->
                            Expect.pass

                        other ->
                            Expect.fail ("expected a structural refusal, got " ++ Debug.toString other)
                , \_ -> expectItem "i1" awaiting (\item -> Expect.equal AwaitingVerification item.state)
                , \_ -> expectItem "i1" awaiting (\item -> Expect.equal [] item.receipts)
                ]
                ()


{-| T20 — determinism: the same initial state and the same ordered input events
yield an identical canonical snapshot (structural equality AND identical wire
bytes), including when a refused operation is interleaved.
-}
t20_deterministicSnapshots : Test
t20_deterministicSnapshots =
    test "T20 identical inputs yield identical canonical snapshots" <|
        \_ ->
            let
                sequence =
                    [ \model -> selectStep "i1" model
                    , \model -> checkpointStep "i1" model
                    , \model -> step (\_ -> SelectItem { expectRevision = 99, itemId = "i1" }) model
                    , \model -> yieldStep "i1" QuantumYield model
                    , \model -> observeStep "i1" [ "evidence:x" ] True model
                    ]

                run =
                    List.foldl (\next model -> next model)
                        (startWith [ itemSpec "i1" [] ])

                first =
                    run sequence

                second =
                    run sequence
            in
            Expect.all
                [ \_ -> Expect.equal first second
                , \_ -> Expect.equal (encodeToString first) (encodeToString second)
                ]
                ()


{-| D3 — a non-root decomposed item retires its ORIGINAL condition by having it
verified. Resolving every child enables the parent's own verification; it never
verifies the parent.
-}
t21_decomposedParentReachesVerification : Test
t21_decomposedParentReachesVerification =
    test "D3 a decomposed non-root parent reaches legitimate verification" <|
        \_ ->
            let
                decomposed =
                    startWith [ itemSpec "i1" [] ]
                        |> decomposeStep "i1" [ childSpec "i1a" "i1", childSpec "i1b" "i1" ]

                earlyRefusal =
                    effectOf
                        (RequestVerification { expectRevision = decomposed.revision, itemId = "i1" })
                        decomposed

                childrenVerified =
                    -- Children reach a TERMINAL disposition only through the
                    -- legitimate path: select -> request verification -> consume
                    -- a host receipt. A bare receipt is refused (no outstanding
                    -- request), so using `verifiedModel` here is what actually
                    -- resolves them; without it the parent's request stays
                    -- ineligible and the witness would pass vacuously.
                    decomposed
                        |> verifiedModel "i1a"
                        |> verifiedModel "i1b"

                afterRequest =
                    requestVerificationStep "i1" childrenVerified

                verified =
                    verifyStep "i1" VerifiedByHostObservation VerdictVerified "r-parent" afterRequest
            in
            Expect.all
                [ \_ -> expectItem "i1" decomposed (\i -> Expect.equal Decomposed i.state)
                , \_ ->
                    case earlyRefusal of
                        RefuseTransition (ItemNotEligible "i1") ->
                            Expect.pass

                        other ->
                            Expect.fail ("expected the unresolved-children refusal, got " ++ Debug.toString other)
                , \_ -> expectItem "i1" childrenVerified (\i -> Expect.equal Decomposed i.state)
                , \_ -> expectItem "i1" afterRequest (\i -> Expect.equal AwaitingVerification i.state)
                , \_ -> expectItem "i1" verified (\i -> Expect.equal Verified i.state)
                ]
                ()


{-| D5 — a quantum boundary belongs to the item that owns the active execution.
-}
t22_inactiveItemYieldIsRefused : Test
t22_inactiveItemYieldIsRefused =
    test "D5 a yield for an inactive item is refused" <|
        \_ ->
            let
                active =
                    startWith [ itemSpec "i1" [], itemSpec "i2" [] ] |> selectStep "i1"

                refused =
                    effectOf
                        (YieldQuantum
                            { expectRevision = active.revision
                            , itemId = "i2"
                            , disposition = QuantumYield
                            }
                        )
                        active

                after =
                    yieldStep "i2" QuantumYield active
            in
            Expect.all
                [ \_ ->
                    case refused of
                        RefuseTransition (InactiveItemExecution "i2") ->
                            Expect.pass

                        other ->
                            Expect.fail ("expected inactive-item refusal, got " ++ Debug.toString other)
                , \_ -> Expect.equal (Just "i1") after.activeItemId
                , \_ -> Expect.equal active.revision after.revision
                ]
                ()



{-| D6 / D13 — eight REAL recorded rounds perform the scheduling boundary
themselves, and a replayed round identity is not charged twice.
-}
t23_eightRoundsDriveSchedulingBoundary : Test
t23_eightRoundsDriveSchedulingBoundary =
    test "D6 eight recorded rounds produce a conserved quantum boundary" <|
        \_ ->
            let
                start =
                    startWith [ itemSpec "i1" [] ]
                        |> selectStep "i1"
                        |> observeStep "i1" [ "evidence:matrix" ] True
                        |> checkpointStep "i1"

                play n model =
                    recordRoundStep "i1" ("round-" ++ String.fromInt n) model

                seventh =
                    List.foldl play start (List.range 1 7)

                final =
                    play 8 seventh

                boundaryEffect =
                    Tuple.second
                        (apply
                            (RecordRound { expectRevision = seventh.revision, itemId = "i1", roundId = "round-8" })
                            seventh
                        )
            in
            Expect.all
                [ \_ -> Expect.equal (YieldToParent "quantum_expired" "i1" final.revision) boundaryEffect
                , \_ -> expectItem "i1" final (\i -> Expect.equal InProgress i.state)
                , \_ -> expectItem "i1" final (\i -> Expect.equal (Just "cp-1") (Maybe.map .checkpointId i.checkpoint))
                , \_ -> expectItem "i1" final (\i -> Expect.equal [ "evidence:matrix" ] i.evidenceRefs)
                , \_ -> Expect.equal Nothing final.activeItemId
                , \_ ->
                    Expect.equal
                        8
                        (List.length (Maybe.withDefault [] (Maybe.map .chargedRoundIds (findItem "i1" final))))
                ]
                ()


t24_roundReplayIsNotDoubleCharged : Test
t24_roundReplayIsNotDoubleCharged =
    test "D13 a duplicated round observation does not double-charge" <|
        \_ ->
            let
                once =
                    startWith [ itemSpec "i1" [] ] |> selectStep "i1" |> recordRoundStep "i1" "round-1"

                twice =
                    recordRoundStep "i1" "round-1" once
            in
            Expect.all
                [ \_ -> Expect.equal once.revision twice.revision
                , \_ ->
                    Expect.equal
                        1
                        (List.length (Maybe.withDefault [] (Maybe.map .chargedRoundIds (findItem "i1" twice))))
                ]
                ()


{-| W2 — a receipt must answer the item's AUTHORIZED condition and the exact
outstanding verification request.
-}
t25_receiptMustAnswerTheAuthorizedCondition : Test
t25_receiptMustAnswerTheAuthorizedCondition =
    test "W2 wrong-condition and wrong-request receipts are refused" <|
        \_ ->
            let
                awaiting =
                    startWith [ itemSpec "i1" [] ]
                        |> selectStep "i1"
                        |> requestVerificationStep "i1"

                wrongCondition =
                    effectOf
                        (ConsumeVerification
                            { expectRevision = awaiting.revision
                            , itemId = "i1"
                            , receiptId = "r-wrong"
                            , source = VerifiedByHostObservation
                            , verdict = VerdictVerified
                            , conditionId = "cond:some other condition"
                            , requestRevision = awaiting.revision
                            
                                , criterion = AbsoluteCriterion
                                , relativeResult = Nothing
                                , relativeBinding = Nothing
                            }
                        )
                        awaiting

                wrongRequest =
                    effectOf
                        (ConsumeVerification
                            { expectRevision = awaiting.revision
                            , itemId = "i1"
                            , receiptId = "r-wrong-request"
                            , source = VerifiedByHostObservation
                            , verdict = VerdictVerified
                            , conditionId = "cond:condition for i1"
                            , requestRevision = awaiting.revision + 5
                            
                                , criterion = AbsoluteCriterion
                                , relativeResult = Nothing
                                , relativeBinding = Nothing
                            }
                        )
                        awaiting
            in
            Expect.all
                [ \_ ->
                    case wrongCondition of
                        RefuseTransition (VerificationConditionMismatch "i1") ->
                            Expect.pass

                        other ->
                            Expect.fail ("expected a condition mismatch refusal, got " ++ Debug.toString other)
                , \_ ->
                    case wrongRequest of
                        RefuseTransition (VerificationRequestMismatch "i1") ->
                            Expect.pass

                        other ->
                            Expect.fail ("expected a request mismatch refusal, got " ++ Debug.toString other)
                ]
                ()



-- ---------------------------------------------------------------------------
-- ACT-CLINEMM-TWL-DECOMPOSITION-HANDOFF-01 (W2 / W4) — ownership handoff
-- ---------------------------------------------------------------------------


{-| T26 (W4-A) — a successful breakdown of the CURRENTLY ACTIVE root establishes
the decomposition handoff: the root stops owning the execution quantum and the
quantum is reset, while the parent obligation, its condition identity, its
assurance class, its state and every charged round identity are conserved.
-}
t26_decompositionHandoffReleasesOwnership : Test
t26_decompositionHandoffReleasesOwnership =
    test "T26 active root breakdown releases execution ownership" <|
        \_ ->
            let
                before =
                    startWith [ itemSpec "i1" [] ]
                        |> selectStep "root"
                        |> recordRoundStep "root" "r-1"
                        |> recordRoundStep "root" "r-2"
                        |> recordRoundStep "root" "r-3"

                after =
                    before
                        |> breakdownStep "root" [ childSpec "c1" "root", childSpec "c2" "root" ]
            in
            Expect.all
                [ \_ -> Expect.equal (Just "root") before.activeItemId
                , \_ -> Expect.equal 3 before.quantum.roundsUsed
                -- THE HANDOFF: ownership released, quantum reset.
                , \_ -> Expect.equal Nothing after.activeItemId
                , \_ -> Expect.equal 0 after.quantum.roundsUsed
                , \_ -> Expect.equal before.quantum.roundLimit after.quantum.roundLimit
                -- The parent still owes everything it owed.
                , \_ -> Expect.equal "in_progress" (stateOf "root" after)
                , \_ -> Expect.equal (conditionIdOf "root" before) (conditionIdOf "root" after)
                , \_ -> Expect.equal (assuranceOf "root" before) (assuranceOf "root" after)
                , \_ -> Expect.equal [ "r-1", "r-2", "r-3" ] (chargedOf "root" after)
                , \_ -> Expect.equal (chargedOf "root" before) (chargedOf "root" after)
                -- No fabricated quantum event: a release is not a yield.
                , \_ -> Expect.equal (yieldCountOf "root" before) (yieldCountOf "root" after)
                , \_ -> Expect.equal 0 (yieldCountOf "root" after)
                -- The children were committed under the released parent.
                , \_ -> Expect.equal [ "c1", "c2" ] (childIdsOf "root" after)
                , \_ -> Expect.equal [ "root", "i1", "c1", "c2" ] (mandatoryOutstanding after)
                -- A release is not completion.
                , \_ ->
                    case effectOf EvaluateCompletion after of
                        HoldParentCompletion _ (UnfinishedMandatoryItems _) ->
                            Expect.pass

                        other ->
                            Expect.fail ("expected a completion hold, got " ++ Debug.toString other)
                ]
                ()


{-| T26b — the committed effect of the handoff is an ordinary persistence
prediction (NOT a scheduling event), the released parent can no longer be
charged, and the scoped child can take the quantum starting from zero.
-}
t26b_handoffProducesNoSchedulingEvent : Test
t26b_handoffProducesNoSchedulingEvent =
    test "T26b the handoff is a persistence prediction, not a scheduling event" <|
        \_ ->
            let
                before =
                    startWith [ itemSpec "i1" [] ]
                        |> selectStep "root"
                        |> recordRoundStep "root" "r-1"

                after =
                    before |> breakdownStep "root" [ childSpec "c1" "root" ]

                selected =
                    after |> selectStep "c1"
            in
            Expect.all
                [ \_ ->
                    case
                        effectOf
                            (ProposeBreakdown
                                { expectRevision = before.revision
                                , parentItemId = "root"
                                , items = [ childSpec "c1" "root" ]
                                }
                            )
                            before
                    of
                        PersistSnapshot revision _ ->
                            Expect.equal (before.revision + 1) revision

                        other ->
                            Expect.fail ("expected a persist prediction, got " ++ Debug.toString other)
                , \_ ->
                    case
                        effectOf
                            (RecordRound { expectRevision = after.revision, itemId = "root", roundId = "r-2" })
                            after
                    of
                        RefuseTransition (InactiveItemExecution "root") ->
                            Expect.pass

                        other ->
                            Expect.fail ("expected an inactive-execution refusal, got " ++ Debug.toString other)
                , \_ -> Expect.equal (Just "c1") selected.activeItemId
                , \_ -> Expect.equal "in_progress" (stateOf "c1" selected)
                , \_ -> Expect.equal 0 selected.quantum.roundsUsed
                , \_ -> Expect.equal [ "r-1" ] (chargedOf "root" selected)
                ]
                ()


{-| T26c (CORRECTION-01, W2) — the handoff consults the DESCENDANT closure, not
only the direct children of the decomposition.

An ADDITIVE breakdown of the root can commit children that are ALL ineligible —
a pre-existing child that is itself a decomposed container, and new children
that wait on an undispositioned prerequisite — while a DEEPER descendant of the
same decomposition is immediately eligible. The contract asks whether any
descendant of the decomposition can take the quantum, so the container must hand
it off: otherwise it keeps absorbing rounds that eligible scoped work could do,
which is exactly the shape dogfood 07 exhibited.

T26c also proves the walk is transitive (the eligible item is a grandchild) and
that no direct child was eligible, so the release cannot be explained by a
first-level reading.
-}
t26c_handoffConsidersEligibleDescendants : Test
t26c_handoffConsidersEligibleDescendants =
    test "T26c an eligible deeper descendant carries the handoff" <|
        \_ ->
            let
                -- root -> c1 -> c1a, then the root is re-taken as the active owner.
                before =
                    startWith [ itemSpec "i1" [] ]
                        |> selectStep "root"
                        |> breakdownStep "root" [ childSpec "c1" "root" ]
                        |> breakdownStep "c1" [ childSpec "c1a" "c1" ]
                        |> selectStep "root"

                after =
                    before
                        |> breakdownStep "root"
                            [ dependentChildSpec "d1" "root" "i1"
                            , dependentChildSpec "d2" "root" "i1"
                            ]

                -- c1a is the only descendant that could take the quantum; the
                -- kernel agrees, so the release is legitimate.
                selected =
                    after |> selectStep "c1a"

                -- No DIRECT child of the root was eligible at handoff time.
                directChildSelection =
                    after |> selectStep "d1"
            in
            Expect.all
                [ \_ -> Expect.equal (Just "root") before.activeItemId
                , \_ -> Expect.equal "decomposed" (stateOf "c1" before)
                , \_ -> Expect.equal "pending" (stateOf "c1a" before)
                -- THE HANDOFF: released on a DEEPER descendant's eligibility.
                , \_ -> Expect.equal Nothing after.activeItemId
                , \_ -> Expect.equal 0 after.quantum.roundsUsed
                -- Additive conservation: the pre-existing child is kept.
                , \_ -> Expect.equal [ "c1", "d1", "d2" ] (childIdsOf "root" after)
                , \_ -> Expect.equal "in_progress" (stateOf "root" after)
                , \_ ->
                    Expect.equal
                        (conditionIdOf "root" before)
                        (conditionIdOf "root" after)
                -- A release is not a yield.
                , \_ -> Expect.equal (yieldCountOf "root" before) (yieldCountOf "root" after)
                -- The eligible deeper descendant really can take it ...
                , \_ -> Expect.equal (Just "c1a") selected.activeItemId
                , \_ -> Expect.equal "in_progress" (stateOf "c1a" selected)
                -- ... while a single-level reading would have found nothing.
                , \_ -> Expect.equal Nothing directChildSelection.activeItemId
                ]
                ()


{-| T27 (W4-B) — the same principle for an ACTIVE NESTED item, whose nested
decomposition state is preserved.
-}
t27_nestedDecompositionHandoff : Test
t27_nestedDecompositionHandoff =
    test "T27 active nested item releases ownership on decomposition" <|
        \_ ->
            let
                before =
                    startWith [ itemSpec "i1" [] ]
                        |> selectStep "root"
                        |> breakdownStep "root" [ childSpec "c1" "root" ]
                        |> selectStep "c1"
                        |> recordRoundStep "c1" "n-1"
                        |> recordRoundStep "c1" "n-2"

                after =
                    before |> breakdownStep "c1" [ childSpec "c1a" "c1", childSpec "c1b" "c1" ]
            in
            Expect.all
                [ \_ -> Expect.equal (Just "c1") before.activeItemId
                -- Same release principle, and the nested state is preserved.
                , \_ -> Expect.equal Nothing after.activeItemId
                , \_ -> Expect.equal 0 after.quantum.roundsUsed
                , \_ -> Expect.equal "decomposed" (stateOf "c1" after)
                , \_ -> Expect.equal [ "c1a", "c1b" ] (childIdsOf "c1" after)
                , \_ -> Expect.equal (conditionIdOf "c1" before) (conditionIdOf "c1" after)
                , \_ -> Expect.equal [ "n-1", "n-2" ] (chargedOf "c1" after)
                , \_ -> Expect.equal (yieldCountOf "c1" before) (yieldCountOf "c1" after)
                , \_ -> Expect.equal (Just "root") (childParentOf "c1" after)
                , \_ -> Expect.equal (Just "c1") (childParentOf "c1a" after)
                ]
                ()


{-| T28 (W4-C) — decomposing a NON-ACTIVE item leaves the unrelated active owner
and its quantum exactly as they were.
-}
t28_breakdownOfInactiveItemPreservesOwner : Test
t28_breakdownOfInactiveItemPreservesOwner =
    test "T28 a non-active breakdown preserves the active owner and quantum" <|
        \_ ->
            let
                before =
                    startWith [ itemSpec "i1" [] ]
                        |> selectStep "root"
                        |> breakdownStep "root" [ childSpec "c1" "root", childSpec "c2" "root" ]
                        |> selectStep "c1"
                        |> recordRoundStep "c1" "c-1"

                after =
                    before |> breakdownStep "c2" [ childSpec "c2a" "c2" ]
            in
            Expect.all
                [ \_ -> Expect.equal (Just "c1") before.activeItemId
                , \_ -> Expect.equal (Just "c1") after.activeItemId
                , \_ -> Expect.equal before.quantum.roundsUsed after.quantum.roundsUsed
                , \_ -> Expect.equal 1 after.quantum.roundsUsed
                , \_ -> Expect.equal before.quantum.roundLimit after.quantum.roundLimit
                , \_ -> Expect.equal [ "c-1" ] (chargedOf "c1" after)
                , \_ -> Expect.equal "decomposed" (stateOf "c2" after)
                ]
                ()


{-| T29 (W4-E / W4-F) — two controls that must NOT release ownership:

  - an EMPTY breakdown has no scoped work to hand off to;
  - a breakdown whose every descendant waits on an undispositioned prerequisite
    has nothing that could take the quantum, so releasing it would leave the
    ledger permanently ownerless. Legitimate parent coordination is preserved.
-}
t29_emptyAndIneligibleBreakdownPreserveOwnership : Test
t29_emptyAndIneligibleBreakdownPreserveOwnership =
    test "T29 empty and ineligible breakdowns preserve parent ownership" <|
        \_ ->
            let
                beforeEmpty =
                    startWith [ itemSpec "i1" [] ]
                        |> selectStep "root"
                        |> recordRoundStep "root" "e-1"

                afterEmpty =
                    beforeEmpty |> breakdownStep "root" []

                beforeIneligible =
                    startWith [ itemSpec "g" [] ]
                        |> selectStep "root"
                        |> recordRoundStep "root" "f-1"

                afterIneligible =
                    beforeIneligible
                        |> breakdownStep "root" [ itemSpec "q1" [ "g" ], itemSpec "q2" [ "g" ] ]
            in
            Expect.all
                [ \_ -> Expect.equal (Just "root") afterEmpty.activeItemId
                , \_ -> Expect.equal 1 afterEmpty.quantum.roundsUsed
                , \_ -> Expect.equal [] (childIdsOf "root" afterEmpty)
                , \_ -> Expect.equal (Just "root") afterIneligible.activeItemId
                , \_ -> Expect.equal 1 afterIneligible.quantum.roundsUsed
                , \_ -> Expect.equal [ "q1", "q2" ] (childIdsOf "root" afterIneligible)
                -- The kernel itself refuses both children: none was eligible.
                , \_ ->
                    case
                        effectOf
                            (SelectItem { expectRevision = afterIneligible.revision, itemId = "q1" })
                            afterIneligible
                    of
                        RefuseTransition (UnresolvedBlockers "q1") ->
                            Expect.pass

                        other ->
                            Expect.fail ("expected unresolved blockers, got " ++ Debug.toString other)
                ]
                ()


{-| T30 (W4-D) — a REFUSED breakdown changes nothing at all: the committed model
is the input model and no ownership release is invented.
-}
t30_refusedBreakdownIsInert : Test
t30_refusedBreakdownIsInert =
    test "T30 a refused breakdown leaves the model byte-identical" <|
        \_ ->
            let
                before =
                    startWith [ itemSpec "i1" [] ]
                        |> selectStep "root"
                        |> recordRoundStep "root" "x-1"

                attempt parentId specs =
                    firstModel
                        (apply
                            (ProposeBreakdown
                                { expectRevision = before.revision
                                , parentItemId = parentId
                                , items = specs
                                }
                            )
                            before
                        )

                unknownParent =
                    attempt "nope" [ childSpec "z1" "nope" ]

                cyclic =
                    attempt "root" [ itemSpec "z1" [ "z2" ], itemSpec "z2" [ "z1" ] ]

                oversized =
                    attempt "root"
                        (List.map (\n -> childSpec ("b" ++ String.fromInt n) "root") (List.range 1 13))
            in
            Expect.all
                [ \_ -> Expect.equal before unknownParent
                , \_ -> Expect.equal before cyclic
                , \_ -> Expect.equal before oversized
                , \_ -> Expect.equal (Just "root") unknownParent.activeItemId
                , \_ -> Expect.equal (Just "root") cyclic.activeItemId
                , \_ -> Expect.equal (Just "root") oversized.activeItemId
                , \_ -> Expect.equal [ "x-1" ] (chargedOf "root" unknownParent)
                ]
                ()
