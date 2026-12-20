module DependencySettlementRecovery01Test exposing (suite)

{-| ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01 (W2) — incident-shaped
executable witnesses for the dependency-settlement liveness class.

Every assertion here is made against the REAL transition kernel
(`Transition.apply`) — the same `apply` the production host bridge drives. No
test-owned ledger, no re-declared copy of the rules, no constants.

The incident shape (recovered from the incident archive's committed ledger,
`evidence-twl-allocation.jsonl`):

    root                                     -> BLOCKED     (89 charged rounds)
    mutation-accounting                      -> DECOMPOSED  (63 charged rounds)
      |- probe obligations                    -> VERIFIED
    cross-subnet-isolation                   -> outstanding, depends on mutation-accounting
    central-telemetry-values                 -> outstanding, depends on mutation-accounting
    repair-proposal                          -> outstanding, depends on the two above
    final-report                             -> outstanding, depends on repair-proposal
    mutation-accounting-v2 / -v2 siblings     -> VERIFIED (replacement obligations)

The decisive question this suite answers: after the parent's children settle,
is there a LAWFUL route by which the decomposed parent itself reaches a
terminal disposition, and therefore by which its dependents become eligible?

The suite is written to PASS against correct incumbent semantics. A failing
witness therefore identifies a genuine production defect; a passing witness
refutes the corresponding hypothesis. Every witness asserts the VIOLATED
CONTRACT, not merely an observed state name.
-}

import Codec
import Domain exposing (..)
import Expect
import Json.Decode as Decode
import Json.Encode as Encode
import Test exposing (..)
import Transition exposing (apply)


-- -------------------------------------------------------------------
-- Fixtures and helpers (mirroring the incumbent suite's conventions)
-- -------------------------------------------------------------------


itemSpec : String -> List String -> ItemSpec
itemSpec itemId dependencies =
    { itemId = itemId
    , parentItemId = Nothing
    , title = "work " ++ itemId
    , dependencies = dependencies
    , verificationCondition = Just ("exists:evidence/" ++ itemId ++ ".md")
    , nextAction = Nothing
    , assuranceRequirement = RequireHostVerification
    , criterion = AbsoluteCriterion
    }


childSpec : String -> String -> ItemSpec
childSpec itemId parentItemId =
    { itemId = itemId
    , parentItemId = Just parentItemId
    , title = "child " ++ itemId
    , dependencies = []
    , verificationCondition = Just ("exists:evidence/" ++ itemId ++ ".md")
    , nextAction = Nothing
    , assuranceRequirement = RequireHostVerification
    , criterion = AbsoluteCriterion
    }


initMsg : List ItemSpec -> Msg
initMsg items =
    Initialize
        { sessionId = "session-1"
        , taskId = "task-1"
        , objective = "incident-shaped dependency settlement"
        , completionCondition = Just "exists:evidence/final-report.md"
        , roundLimit = 8
        , items = items
        , completionPolicy = HostVerificationOnly
        , rootAssurance = RequireHostVerification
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


step : (Int -> Msg) -> Model -> Model
step build model =
    firstModel (apply (build model.revision) model)


selectStep : String -> Model -> Model
selectStep itemId =
    step (\revision -> SelectItem { expectRevision = revision, itemId = itemId })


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


unblockStep : String -> List String -> Model -> Model
unblockStep itemId resolved =
    step (\revision -> UnblockItem { expectRevision = revision, itemId = itemId, resolved = resolved })


decomposeStep : String -> List ItemSpec -> Model -> Model
decomposeStep itemId specs =
    step (\revision -> DecomposeItem { expectRevision = revision, itemId = itemId, items = specs })


verifiedModel : String -> Model -> Model
verifiedModel itemId model =
    model
        |> selectStep itemId
        |> requestVerificationStep itemId
        |> verifyStep itemId VerifiedByHostObservation VerdictVerified ("receipt-" ++ itemId)


expectItem : String -> Model -> (WorkItem -> Expect.Expectation) -> Expect.Expectation
expectItem itemId model assert =
    case findItem itemId model of
        Just item ->
            assert item

        Nothing ->
            Expect.fail ("item not found: " ++ itemId)


{-| The incident-shaped graph, before any decomposition:

    root
     |- mutation-accounting
     |- cross-subnet-isolation      (depends on mutation-accounting)
     |- central-telemetry-values    (depends on mutation-accounting)
     |- repair-proposal             (depends on the two above)
     |- final-report                (depends on repair-proposal)
-}
incidentGraph : Model
incidentGraph =
    startWith
        [ itemSpec "mutation-accounting" []
        , itemSpec "cross-subnet-isolation" [ "mutation-accounting" ]
        , itemSpec "central-telemetry-values" [ "mutation-accounting" ]
        , itemSpec "repair-proposal" [ "cross-subnet-isolation", "central-telemetry-values" ]
        , itemSpec "final-report" [ "repair-proposal" ]
        ]


{-| The incident-shaped graph after `mutation-accounting` is decomposed into
two probe obligations and those probes reach a terminal disposition through the
legitimate host-verification path.
-}
incidentAfterProbesSettled : Model
incidentAfterProbesSettled =
    incidentGraph
        |> decomposeStep "mutation-accounting"
            [ childSpec "probe-new-file-existing-dir" "mutation-accounting"
            , childSpec "probe-new-file-new-dir" "mutation-accounting"
            ]
        |> verifiedModel "probe-new-file-existing-dir"
        |> verifiedModel "probe-new-file-new-dir"


-- -------------------------------------------------------------------
-- Suite
-- -------------------------------------------------------------------


suite : Test
suite =
    describe "ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01 incident-shaped witnesses"
        [ r2_dependencyStaysRefusedWhileParentIsDecomposed
        , r1_decomposedParentReachesItsOwnVerification
        , r3_parentVerificationRestoresDependentEligibility
        , r4_blockerRemovalDoesNotSatisfyADependency
        , r5_blockerResolutionNeedsNoWorkPlaneOwnership
        , r6_replacementVerificationDoesNotSettleTheOriginal
        , r7_rootCompletionIsRefusedWhileMandatoryWorkIsOutstanding
        ]


{-| R2 (core) — WHILE the decomposed parent has NOT settled, its dependents must
stay ineligible. This is the incident's refusal, and it is CORRECT under the
incumbent contract: a decomposed parent is not a terminal disposition.
-}
r2_dependencyStaysRefusedWhileParentIsDecomposed : Test
r2_dependencyStaysRefusedWhileParentIsDecomposed =
    test "R2 a decomposed parent keeps its dependents ineligible" <|
        \_ ->
            let
                decomposed =
                    incidentGraph
                        |> decomposeStep "mutation-accounting"
                            [ childSpec "probe-new-file-existing-dir" "mutation-accounting"
                            , childSpec "probe-new-file-new-dir" "mutation-accounting"
                            ]
            in
            Expect.all
                [ \_ -> expectItem "mutation-accounting" decomposed (\i -> Expect.equal Decomposed i.state)
                , \_ ->
                    expectItem "cross-subnet-isolation" decomposed
                        (\i -> Expect.equal [ "mutation-accounting" ] i.dependencies)
                , \_ ->
                    case
                        effectOf
                            (SelectItem { expectRevision = decomposed.revision, itemId = "cross-subnet-isolation" })
                            decomposed
                    of
                        RefuseTransition (UnresolvedBlockers "cross-subnet-isolation") ->
                            Expect.pass

                        other ->
                            Expect.fail ("expected unresolved dependency refusal, got " ++ Debug.toString other)
                , \_ ->
                    expectItem "cross-subnet-isolation" decomposed (\i -> Expect.equal Pending i.state)
                ]
                ()


{-| R1 (core) — AFTER the parent's children have settled, the decomposed parent
MUST be able to reach its OWN verification through the legitimate path.

This is the contract the incident class turns on: `childrenResolved` ENABLES
the parent's own `request_verification` against the parent's OWN unchanged
condition. If this is refused, the incident's trap is a production defect.
-}
r1_decomposedParentReachesItsOwnVerification : Test
r1_decomposedParentReachesItsOwnVerification =
    test "R1 a decomposed parent reaches its own verification once children settle" <|
        \_ ->
            let
                settled =
                    incidentAfterProbesSettled

                earlyRefusal =
                    effectOf
                        (RequestVerification
                            { expectRevision = settled.revision
                            , itemId = "mutation-accounting"
                            }
                        )
                        settled

                afterRequest =
                    requestVerificationStep "mutation-accounting" settled

                verified =
                    verifyStep "mutation-accounting" VerifiedByHostObservation VerdictVerified "r-parent" afterRequest
            in
            Expect.all
                [ \_ -> expectItem "mutation-accounting" settled (\i -> Expect.equal Decomposed i.state)
                , \_ ->
                    expectItem "mutation-accounting" settled
                        (\i -> Expect.equal [ "probe-new-file-existing-dir", "probe-new-file-new-dir" ] i.childItemIds)
                , \_ ->
                    case earlyRefusal of
                        RefuseTransition (ItemNotEligible "mutation-accounting") ->
                            Expect.fail "the parent must be admissible for verification once its children are settled"

                        _ ->
                            Expect.pass
                , \_ -> expectItem "mutation-accounting" afterRequest (\i -> Expect.equal AwaitingVerification i.state)
                , \_ -> expectItem "mutation-accounting" verified (\i -> Expect.equal Verified i.state)
                ]
                ()


{-| R3 (core) — the CONSEQUENCE the incident needed and did not reach: once the
decomposed parent is host-verified against its own condition, its dependents
MUST become eligible again.

If this is refused, the incident's settlement trap is a production defect and
the repair target is the dependency-satisfaction evaluation.
-}
r3_parentVerificationRestoresDependentEligibility : Test
r3_parentVerificationRestoresDependentEligibility =
    test "R3 verifying the decomposed parent restores dependent eligibility" <|
        \_ ->
            let
                settled =
                    incidentAfterProbesSettled

                parentVerified =
                    settled
                        |> requestVerificationStep "mutation-accounting"
                        |> verifyStep "mutation-accounting" VerifiedByHostObservation VerdictVerified "r-parent"

                dependentSelected =
                    firstModel
                        (apply
                            (SelectItem
                                { expectRevision = parentVerified.revision
                                , itemId = "cross-subnet-isolation"
                                }
                            )
                            parentVerified
                        )
            in
            Expect.all
                [ \_ -> expectItem "mutation-accounting" parentVerified (\i -> Expect.equal Verified i.state)
                , \_ ->
                    case
                        effectOf
                            (SelectItem
                                { expectRevision = parentVerified.revision
                                , itemId = "cross-subnet-isolation"
                                }
                            )
                            parentVerified
                    of
                        RefuseTransition _ ->
                            Expect.fail "the dependent must become eligible once the decomposed parent is verified"

                        _ ->
                            Expect.pass
                , \_ -> expectItem "cross-subnet-isolation" dependentSelected (\i -> Expect.equal InProgress i.state)
                ]
                ()


{-| R4 — a RECORDED blocker removal must NOT satisfy an unsatisfied
dependency. This is the conservation invariant behind the incident's "repeated
blocker resolution did not restore eligibility": the refusal is CORRECT.
-}
r4_blockerRemovalDoesNotSatisfyADependency : Test
r4_blockerRemovalDoesNotSatisfyADependency =
    test "R4 removing a recorded blocker does not satisfy a dependency" <|
        \_ ->
            let
                blocked =
                    incidentGraph |> blockStep "cross-subnet-isolation" [ "waiting on mutation-accounting" ]

                unblocked =
                    blocked |> unblockStep "cross-subnet-isolation" [ "waiting on mutation-accounting" ]
            in
            Expect.all
                [ \_ -> expectItem "cross-subnet-isolation" blocked (\i -> Expect.equal Blocked i.state)
                , \_ -> expectItem "cross-subnet-isolation" unblocked (\i -> Expect.equal [] i.blockers)
                , \_ -> expectItem "cross-subnet-isolation" unblocked (\i -> Expect.equal Pending i.state)
                , \_ ->
                    case
                        effectOf
                            (SelectItem { expectRevision = unblocked.revision, itemId = "cross-subnet-isolation" })
                            unblocked
                    of
                        RefuseTransition (UnresolvedBlockers "cross-subnet-isolation") ->
                            Expect.pass

                        other ->
                            Expect.fail ("expected the dependency refusal to survive the blocker removal, got " ++ Debug.toString other)
                ]
                ()


{-| R5 — blocker resolution must NOT require work-plane ownership of the target
item (no circular prerequisite). `unblockItem` needs an active ledger only.
-}
r5_blockerResolutionNeedsNoWorkPlaneOwnership : Test
r5_blockerResolutionNeedsNoWorkPlaneOwnership =
    test "R5 blocker resolution needs no work-plane ownership" <|
        \_ ->
            let
                blocked =
                    incidentGraph |> blockStep "cross-subnet-isolation" [ "external precondition" ]

                ownership =
                    case blocked.activeItemId of
                        Just owner ->
                            Expect.fail ("the blocked item must not hold the execution quantum, got " ++ owner)

                        Nothing ->
                            Expect.pass

                unblocked =
                    blocked |> unblockStep "cross-subnet-isolation" [ "external precondition" ]
            in
            Expect.all
                [ \_ -> ownership
                , \_ -> expectItem "cross-subnet-isolation" unblocked (\i -> Expect.equal Pending i.state)
                , \_ -> Expect.equal Nothing unblocked.activeItemId
                ]
                ()


{-| R6 — a verified REPLACEMENT obligation must NOT settle the original, and
must NOT make the original's dependents eligible. There is no supersession
protocol; replacements are additional obligations.

ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01-CORRECTION-02 (R6): the
EXPECTED mandatory-outstanding set was WRONG here, and the kernel was right.

The original expectation listed only the two engineering obligations
(`mutation-accounting`, `cross-subnet-isolation`) and silently EXCLUDED the
ledger's own `root` obligation. That exclusion is not the kernel's semantics:
`mandatoryOutstanding` is `List.map .itemId (outstandingItems model)`, and
`outstandingItems` is `List.filter isOutstanding model.items` over EVERY item
in the ledger, where `isOutstanding` is "not yet dispositioned" (`Verified`,
`Attested` or `Withdrawn`). The `root` item is a first-class work item in that
list, and in this fixture it has NOT been dispositioned — it is still `Pending`.
So the kernel's mandatory-outstanding set legitimately contains `root`.

This is the SAME accounting the completion authority uses: `evaluateCompletion`
counts `List.length (outstandingItems m)` and holds parent completion while
`outstanding > 0`, and the root is only settled by its own host verification or
attestation (`rootDisposed`). Excluding `root` from the mandatory set would have
asserted a completion-accounting fiction in which the root obligation could
never hold the completion claim — which is the opposite of the kernel's rule.

The witness's CONTRACT is preserved unchanged and is what it always was: the
verified REPLACEMENT must not settle the ORIGINAL, and the original's dependent
must stay ineligible. Only the incorrect expectation changed; the kernel
semantics were NOT touched.
-}
r6_replacementVerificationDoesNotSettleTheOriginal : Test
r6_replacementVerificationDoesNotSettleTheOriginal =
    test "R6 a verified replacement does not settle the original obligation" <|
        \_ ->
            let
                withReplacement =
                    startWith
                        [ itemSpec "mutation-accounting" []
                        , itemSpec "cross-subnet-isolation" [ "mutation-accounting" ]
                        , itemSpec "mutation-accounting-v2" []
                        ]

                replacementVerified =
                    withReplacement |> verifiedModel "mutation-accounting-v2"
            in
            Expect.all
                [ \_ -> expectItem "mutation-accounting-v2" replacementVerified (\i -> Expect.equal Verified i.state)
                , \_ -> expectItem "mutation-accounting" replacementVerified (\i -> Expect.equal Pending i.state)
                , \_ ->
                    -- The replacement's verification did NOT discharge the
                    -- original: the original is still outstanding, and so is the
                    -- dependent that waits on it. The ledger's own `root`
                    -- obligation is outstanding too, and the kernel counts it.
                    Expect.equal
                        [ "root", "mutation-accounting", "cross-subnet-isolation" ]
                        (mandatoryOutstanding replacementVerified)
                , \_ ->
                    case
                        effectOf
                            (SelectItem
                                { expectRevision = replacementVerified.revision
                                , itemId = "cross-subnet-isolation"
                                }
                            )
                            replacementVerified
                    of
                        RefuseTransition (UnresolvedBlockers "cross-subnet-isolation") ->
                            Expect.pass

                        other ->
                            Expect.fail ("expected the dependent to stay ineligible, got " ++ Debug.toString other)
                ]
                ()


{-| R7 — completion integrity: while any mandatory obligation is outstanding,
the root must NOT complete. The incident's `successfulCompletion: false` is
the CORRECT incumbent behaviour.
-}
r7_rootCompletionIsRefusedWhileMandatoryWorkIsOutstanding : Test
r7_rootCompletionIsRefusedWhileMandatoryWorkIsOutstanding =
    test "R7 root completion is refused while mandatory work is outstanding" <|
        \_ ->
            let
                settled =
                    incidentAfterProbesSettled
            in
            Expect.all
                [ \_ ->
                    case effectOf EvaluateCompletion settled of
                        HoldParentCompletion _ (UnfinishedMandatoryItems count) ->
                            Expect.equal 6 count

                        other ->
                            Expect.fail ("expected an unfinished-items hold, got " ++ Debug.toString other)
                , \_ -> expectItem "root" settled (\i -> Expect.notEqual Verified i.state)
                ]
                ()
