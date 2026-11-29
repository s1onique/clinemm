module Domain exposing
    ( Model
    , Msg(..)
    , Effect(..)
    , Violation(..)
    , HoldReason(..)
    , WorkState(..)
    , WorkItem
    , Checkpoint
    , Receipt
    , Verdict(..)
    , VerificationSource(..)
    , LedgerStatus(..)
    , TerminalDisposition(..)
    , QuantumDisposition(..)
    , Quantum
    , ParentAuthority
    , ItemSpec
    , InitPayload
    , BreakdownPayload
    , SelectPayload
    , ObservePayload
    , CheckpointPayload
    , YieldPayload
    , BlockPayload
    , UnblockPayload
    , RequestVerificationPayload
    , ConsumeVerificationPayload
    , DecomposePayload
    , WithdrawPayload
    , CancelPayload
    , RoundPayload
    , schemaVersion
    , maxBreakdownFanout
    , emptyModel
    , initialQuantumLimit
    , workStateName
    , verdictName
    , verificationSourceName
    , terminalDispositionName
    , quantumDispositionName
    , transitionIdFor
    , findItem
    , itemExists
    , isDispositioned
    , isOutstanding
    , outstandingItems
    , verifiedCount
    , blockedCount
    , awaitingVerificationCount
    , mandatoryOutstanding
    , activeObjective
    , workItemCount
    , dependenciesSatisfied
    , unresolvedDependencies
    , wouldCreateCycle
    , reachableFrom
    , conditionIdFor
    , childrenResolved
    , chargeableRoundsUsed
    )

{-| Pure data layer for the Task Work Ledger (TWL) transition kernel.

ACT-CLINEMM-R2-TASK-WORK-LEDGER-ELM01.

This module holds *only* types, constructors and pure projections. It never
imports `Transition` or `Codec`; the dependency direction is

    Domain  <-  Transition  <-  Main
       ^
       +--------  Codec

Frozen contract: `TWL-CONTRACT-FREEZE-01` (reconnaissance REPORT.md W4-W6).

The load-bearing semantic decision — the whole point of the ledger — is that
**execution-quantum expiry is a scheduling/checkpoint event, not an
engineering verdict**. `WorkState` therefore has no constructor an expiry can
reach: `YieldQuantum` may only keep an item `InProgress`, `Pending` or
`Blocked`, never `Verified` / `Withdrawn` / `Decomposed`.

Engineering state (this ledger) is deliberately separate from execution state
(the runtime's round accounting): the ledger stores rounds only as a bounded
scheduling quantum, never as engineering authority.
-}


{-| Snapshot schema version. Bumped only with a migration.

v2 binds every verification receipt to the item's authorized condition identity
and to the exact verification request it answers, records the durable
initialization authority in the item set, and conserves per-item round charges.
A v1 snapshot is refused rather than silently reinterpreted.
-}
schemaVersion : Int
schemaVersion =
    2


{-| A breakdown may not fan out without bound (S4 bounded decomposition).
-}
maxBreakdownFanout : Int
maxBreakdownFanout =
    12


{-| The initial execution quantum. Eight rounds is the R2 parity value; it is a
*scheduling* bound here, not a completion bound.
-}
initialQuantumLimit : Int
initialQuantumLimit =
    8


{-| The immutable parent authority: the original user task objective plus its
original completion condition. Never rewritten by any transition (S2).
-}
type alias ParentAuthority =
    { objective : String
    , completionCondition : Maybe String
    }


type LedgerStatus
    = Uninitialized
    | Initialized
    | Terminal TerminalDisposition


{-| An explicit terminal disposition. Termination is always explicit and always
carries a reason; it never implies that outstanding work was satisfied.
-}
type TerminalDisposition
    = DispositionCancelled String
    | DispositionPartial String
    | DispositionScopeWithdrawn String
    | DispositionCompleted String


terminalDispositionName : TerminalDisposition -> String
terminalDispositionName disposition =
    case disposition of
        DispositionCancelled _ ->
            "cancelled"

        DispositionPartial _ ->
            "partial"

        DispositionScopeWithdrawn _ ->
            "scope_withdrawn"

        DispositionCompleted _ ->
            "completed"



-- ---------------------------------------------------------------------------
-- Work items
-- ---------------------------------------------------------------------------


type WorkState
    = Pending
    | InProgress
    | Blocked
    | AwaitingVerification
    | Verified
    | Decomposed
    | Withdrawn


workStateName : WorkState -> String
workStateName state =
    case state of
        Pending ->
            "pending"

        InProgress ->
            "in_progress"

        Blocked ->
            "blocked"

        AwaitingVerification ->
            "awaiting_verification"

        Verified ->
            "verified"

        Decomposed ->
            "decomposed"

        Withdrawn ->
            "withdrawn"


type alias Checkpoint =
    { checkpointId : String
    , summary : String
    , evidenceRefs : List String
    , nextAction : Maybe String
    , revision : Int
    }


type VerificationSource
    = VerifiedByHostObservation
    | AssertedByModel
    | InferredFromCommandExit
    | InferredFromStructure


verificationSourceName : VerificationSource -> String
verificationSourceName source =
    case source of
        VerifiedByHostObservation ->
            "host_observation"

        AssertedByModel ->
            "model_assertion"

        InferredFromCommandExit ->
            "command_exit"

        InferredFromStructure ->
            "structure"


type Verdict
    = VerdictVerified
    | VerdictUnverified
    | VerdictUnavailable


verdictName : Verdict -> String
verdictName verdict =
    case verdict of
        VerdictVerified ->
            "verified"

        VerdictUnverified ->
            "unverified"

        VerdictUnavailable ->
            "unavailable"


type alias Receipt =
    { receiptId : String
    , itemId : String
    , source : VerificationSource
    , verdict : Verdict
    , revision : Int
    , conditionId : String
    , requestRevision : Int
    }


type alias WorkItem =
    { itemId : String
    , parentItemId : Maybe String
    , title : String
    , state : WorkState
    , dependencies : List String
    , blockers : List String
    , evidenceRefs : List String
    , checkpoint : Maybe Checkpoint
    , nextAction : Maybe String
    , verificationCondition : Maybe String
    , conditionId : String
    , pendingRequestRevision : Maybe Int
    , receipts : List Receipt
    , childItemIds : List String
    , withdrawalReason : Maybe String
    , yieldCount : Int
    , chargedRoundIds : List String
    , createdRevision : Int
    , updatedRevision : Int
    }


{-| The model-facing (and host-supplied) proposal for one work item. The model
may propose these; it may not propose a verdict, a receipt or a terminal state.
-}
type alias ItemSpec =
    { itemId : String
    , parentItemId : Maybe String
    , title : String
    , dependencies : List String
    , verificationCondition : Maybe String
    , nextAction : Maybe String
    }


-- ---------------------------------------------------------------------------
-- Execution quantum (scheduling only)
-- ---------------------------------------------------------------------------


type alias Quantum =
    { roundsUsed : Int
    , roundLimit : Int
    }


type QuantumDisposition
    = QuantumContinue
    | QuantumYield
    | QuantumBlock String
    | QuantumRefine


quantumDispositionName : QuantumDisposition -> String
quantumDispositionName disposition =
    case disposition of
        QuantumContinue ->
            "continue"

        QuantumYield ->
            "yield"

        QuantumBlock _ ->
            "block"

        QuantumRefine ->
            "refine"



-- ---------------------------------------------------------------------------
-- Messages (operations)
-- ---------------------------------------------------------------------------


type Msg
    = Initialize InitPayload
    | RestoreSnapshot Model
    | ProposeBreakdown BreakdownPayload
    | SelectItem SelectPayload
    | ObserveProgress ObservePayload
    | CheckpointItem CheckpointPayload
    | YieldQuantum YieldPayload
    | BlockItem BlockPayload
    | UnblockItem UnblockPayload
    | RequestVerification RequestVerificationPayload
    | ConsumeVerification ConsumeVerificationPayload
    | DecomposeItem DecomposePayload
    | WithdrawItem WithdrawPayload
    | RecordRound RoundPayload
    | Suspend
    | Resume
    | EvaluateCompletion
    | Cancel CancelPayload


type alias InitPayload =
    { sessionId : String
    , taskId : String
    , objective : String
    , completionCondition : Maybe String
    , roundLimit : Int
    , items : List ItemSpec
    }


type alias BreakdownPayload =
    { expectRevision : Int
    , parentItemId : String
    , items : List ItemSpec
    }


type alias SelectPayload =
    { expectRevision : Int
    , itemId : String
    }


type alias ObservePayload =
    { expectRevision : Int
    , itemId : String
    , evidenceRefs : List String
    , evidenceBearing : Bool
    }


type alias CheckpointPayload =
    { expectRevision : Int
    , itemId : String
    , checkpointId : String
    , summary : String
    , evidenceRefs : List String
    , nextAction : Maybe String
    }


type alias YieldPayload =
    { expectRevision : Int
    , itemId : String
    , disposition : QuantumDisposition
    }


type alias BlockPayload =
    { expectRevision : Int
    , itemId : String
    , blockers : List String
    }


type alias UnblockPayload =
    { expectRevision : Int
    , itemId : String
    , resolved : List String
    }


type alias RequestVerificationPayload =
    { expectRevision : Int
    , itemId : String
    }


type alias ConsumeVerificationPayload =
    { expectRevision : Int
    , itemId : String
    , receiptId : String
    , source : VerificationSource
    , verdict : Verdict
    , conditionId : String
    , requestRevision : Int
    }


type alias DecomposePayload =
    { expectRevision : Int
    , itemId : String
    , items : List ItemSpec
    }


type alias WithdrawPayload =
    { expectRevision : Int
    , itemId : String
    , reason : String
    }


{-| One chargeable runtime round, bound to an exact session/item/quantum
identity by `roundId`. Replaying the same `roundId` is not a second charge.
-}
type alias RoundPayload =
    { expectRevision : Int
    , itemId : String
    , roundId : String
    }


type alias CancelPayload =
    { expectRevision : Int
    , reason : String
    }



-- ---------------------------------------------------------------------------
-- Predicted effects (never executed by the kernel)
-- ---------------------------------------------------------------------------


{-| Every effect is a *prediction*: the TypeScript host performs it and binds
the acknowledgement to `transitionId`/revision. `PersistSnapshot` never
authorizes dependent work on its own — the host must confirm the write first.
-}
type Effect
    = PersistSnapshot Int String
    | YieldToParent String String Int
    | AuthorizeParentCompletion Int
    | HoldParentCompletion String HoldReason
    | RefuseTransition Violation
    | NoEffect


type HoldReason
    = UnfinishedMandatoryItems Int
    | ItemsAwaitingVerification Int
    | BlockedItems Int
    | ParentCompletionConditionUnverified
    | NoAuthorizedHostVerifier


type Violation
    = UninitializedLedger
    | AlreadyInitialized
    | TerminalLedgerFrozen String
    | StaleRevision Int Int
    | SessionMismatch String String
    | UnknownItem String
    | DuplicateItemId String
    | BreakdownTooLarge Int
    | DuplicateActiveExecution String
    | CyclicDependency String
    | SelfDependency String
    | VerificationNotFromHost String
    | VerificationWithoutRequest String
    | CompletionFromChildrenOnly String
    | QuantumExpiryAsCompletion String
    | SilentDeletion String
    | ImplicitScopeExpansion String
    | ItemNotEligible String
    | MissingParentAuthority
    | EmptyObjective
    | UnresolvedBlockers String
    | DuplicateReceipt String
    | SnapshotSchemaUnsupported Int
    | InactiveItemExecution String
    | VerificationConditionMismatch String
    | VerificationRequestMismatch String
    | QuantumRoundBeforeSelection String



-- ---------------------------------------------------------------------------
-- Model (the canonical snapshot)
-- ---------------------------------------------------------------------------


type alias Model =
    { schemaVersion : Int
    , sessionId : String
    , taskId : String
    , revision : Int
    , status : LedgerStatus
    , parent : Maybe ParentAuthority
    , items : List WorkItem
    , activeItemId : Maybe String
    , quantum : Quantum
    , suspended : Bool
    , lastTransitionId : Maybe String
    , terminalReason : Maybe String
    }


emptyModel : Model
emptyModel =
    { schemaVersion = schemaVersion
    , sessionId = ""
    , taskId = ""
    , revision = 0
    , status = Uninitialized
    , parent = Nothing
    , items = []
    , activeItemId = Nothing
    , quantum = { roundsUsed = 0, roundLimit = initialQuantumLimit }
    , suspended = False
    , lastTransitionId = Nothing
    , terminalReason = Nothing
    }


{-| Deterministic transition identity: the same ordered inputs over the same
initial state always produce the same identity, so replay is byte-stable and a
persistence acknowledgement can be bound to an exact candidate.
-}
transitionIdFor : String -> Int -> String -> String
transitionIdFor sessionId revision opName =
    sessionId ++ ":" ++ String.fromInt revision ++ ":" ++ opName




-- ---------------------------------------------------------------------------
-- Pure projections
-- ---------------------------------------------------------------------------


findItem : String -> Model -> Maybe WorkItem
findItem itemId model =
    List.head (List.filter (\item -> item.itemId == itemId) model.items)


itemExists : String -> Model -> Bool
itemExists itemId model =
    case findItem itemId model of
        Just _ ->
            True

        Nothing ->
            False


{-| An item is dispositioned only by an explicit terminal engineering outcome
(verified by the host, or explicitly withdrawn with a reason). Absence is never
a disposition (S3, S10).
-}
isDispositioned : WorkItem -> Bool
isDispositioned item =
    item.state == Verified || item.state == Withdrawn


{-| Outstanding means "still mandatory work". A decomposed parent stays
outstanding: creating children never satisfies the parent (S4).
-}
isOutstanding : WorkItem -> Bool
isOutstanding item =
    not (isDispositioned item)


outstandingItems : Model -> List WorkItem
outstandingItems model =
    List.filter isOutstanding model.items


verifiedCount : Model -> Int
verifiedCount model =
    List.length (List.filter (\item -> item.state == Verified) model.items)


blockedCount : Model -> Int
blockedCount model =
    List.length (List.filter (\item -> item.state == Blocked) model.items)


awaitingVerificationCount : Model -> Int
awaitingVerificationCount model =
    List.length (List.filter (\item -> item.state == AwaitingVerification) model.items)


{-| The remaining mandatory work, as stable identities. This is what a parent
completion claim must consult (W6 / T9).
-}
mandatoryOutstanding : Model -> List String
mandatoryOutstanding model =
    List.map .itemId (outstandingItems model)


activeObjective : Model -> Maybe String
activeObjective model =
    case model.parent of
        Just parent ->
            Just parent.objective

        Nothing ->
            Nothing


workItemCount : Model -> Int
workItemCount model =
    List.length model.items


{-| A dependency is satisfied only by host verification or explicit withdrawal.
`Decomposed` is NOT satisfied: children do not resolve a dependency.
-}
dependenciesSatisfied : Model -> List String -> Bool
dependenciesSatisfied model dependencyIds =
    List.all
        (\itemId ->
            case findItem itemId model of
                Just item ->
                    item.state == Verified || item.state == Withdrawn

                Nothing ->
                    False
        )
        dependencyIds


unresolvedDependencies : Model -> List String -> List String
unresolvedDependencies model dependencyIds =
    List.filter
        (\itemId ->
            case findItem itemId model of
                Just item ->
                    not (item.state == Verified || item.state == Withdrawn)

                Nothing ->
                    True
        )
        dependencyIds


{-| Transitive reachability over `dependencies`, used for cycle detection. The
walk is bounded by the item set, so it terminates on any graph.
-}
reachableFrom : Model -> List String -> List String
reachableFrom model roots =
    let
        step acc frontier =
            case frontier of
                [] ->
                    acc

                next :: rest ->
                    if List.member next acc then
                        step acc rest

                    else
                        let
                            children =
                                case findItem next model of
                                    Just item ->
                                        item.dependencies

                                    Nothing ->
                                        []
                        in
                        step (acc ++ [ next ])
                            (rest ++ List.filter (\dep -> not (List.member dep acc)) children)
    in
    step [] roots


{-| True when adding the edge `itemId -> dependencyId` would close a cycle. The
edge is illegal when `itemId` is already reachable from `dependencyId`.
-}
wouldCreateCycle : Model -> String -> String -> Bool
wouldCreateCycle model itemId dependencyId =
    if itemId == dependencyId then
        True

    else
        List.member itemId (reachableFrom model [ dependencyId ])


{-| The STABLE identity of an item's authorized verification condition.

This is what a verification receipt is bound to. It is derived from the
condition the item was created with and is never rewritten by a transition, by
attaching evidence references, or by any host observation. Two different
conditions therefore never share an identity, and evidence attached to an item
cannot stand in for the condition's identity.
-}
conditionIdFor : Maybe String -> String
conditionIdFor condition =
    case condition of
        Just text ->
            "cond:" ++ String.trim text

        Nothing ->
            "cond:none"


{-| True when every child of a decomposed parent has been dispositioned by an
explicit terminal engineering outcome.

This ENABLES parent verification; it never verifies the parent. The parent keeps
its own original condition and must still be host-verified against exactly that
condition.
-}
childrenResolved : Model -> WorkItem -> Bool
childrenResolved model parent =
    List.all
        (\childId ->
            case findItem childId model of
                Just child ->
                    child.state == Verified || child.state == Withdrawn

                Nothing ->
                    False
        )
        parent.childItemIds


{-| How many distinct rounds have actually been charged to the ledger's current
quantum. Derived, never stored twice: the per-item `chargedRoundIds` are the
conserved facts.
-}
chargeableRoundsUsed : Model -> Int
chargeableRoundsUsed model =
    List.foldl (\item acc -> acc + List.length item.chargedRoundIds) 0 model.items

