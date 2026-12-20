module Transition exposing
    ( apply
    , violationName
    , holdReasonName
    , effectName
    )

{-| The Task Work Ledger transition kernel.

ACT-CLINEMM-R2-TASK-WORK-LEDGER-ELM01. Frozen contract: `TWL-CONTRACT-FREEZE-01`.

This is the SOLE engineering-transition authority for TWL. There is no parallel
TypeScript reducer and no structural fallback: a transition the kernel refuses
leaves the canonical model byte-identical and returns `RefuseTransition`.

`apply` is the only entry point. Each operation is a `Result Violation` step:

  - a refused step returns the UNCHANGED input model (no partial mutation, no
    revision bump) plus `RefuseTransition violation`;
  - an accepted step returns the candidate model plus a predicted effect.

The candidate only becomes durable when the host persists it AND the
acknowledgement matches the candidate's `(sessionId, transitionId, revision)`.
The kernel never assumes that happened — `PersistSnapshot` is a prediction, not
a fact.

Invariants enforced here (each has an explicit `Violation`): no silent item
deletion, no implicit scope expansion, no duplicate active execution, no cyclic
or self dependency, no stale-revision mutation, no verification from model
assertion / command exit / structure, no verification without a request, no
completion merely because children were created, no quantum expiration treated
as completion, and no new execution authority from persisted state.
-}

import Codec exposing (admissionVocabulary, assuranceVocabulary)
import Domain exposing (..)


{-| The single pure transition function.
-}
apply : Msg -> Model -> ( Model, Effect )
apply msg model =
    case step msg model of
        Ok result ->
            result

        Err violation ->
            ( model, RefuseTransition violation )


step : Msg -> Model -> Result Violation ( Model, Effect )
step msg model =
    case msg of
        Initialize payload ->
            initialize payload model

        RestoreSnapshot snapshot ->
            restoreSnapshot snapshot model

        ProposeBreakdown payload ->
            breakdown "propose_breakdown" payload.parentItemId payload.items payload.expectRevision model

        DecomposeItem payload ->
            breakdown "decompose_item" payload.itemId payload.items payload.expectRevision model

        SelectItem payload ->
            selectItem payload model

        ObserveProgress payload ->
            observeProgress payload model

        CheckpointItem payload ->
            checkpointItem payload model

        YieldQuantum payload ->
            yieldQuantum payload model

        BlockItem payload ->
            blockItem payload model

        UnblockItem payload ->
            unblockItem payload model

        RequestVerification payload ->
            requestVerification payload model

        ConsumeVerification payload ->
            consumeVerification payload model

        AttestCompletion payload ->
            attestCompletion payload model

        WithdrawItem payload ->
            withdrawItem payload model

        RecordRound payload ->
            recordRound payload model

        Suspend ->
            withActive "suspend" (\m -> { m | suspended = True }) model

        Resume ->
            withActive "resume" (\m -> { m | suspended = False }) model

        EvaluateCompletion ->
            evaluateCompletion model

        -- ACT-CLINEMM-DEV-02A-C4-C1 (W3.5/F71): THE SIDE-EFFECT-FREE
        -- AUTHORITY-SEMANTIC COMPATIBILITY PROBE.
        --
        -- It performs NO transition: the model is returned unchanged (same
        -- revision, same status, same identity) and the effect merely DECLARES
        -- the vocabulary the compiled decoder implements. It therefore cannot
        -- create a session, execute an oracle, settle anything or acquire any
        -- work-ledger authority — which is exactly what a compatibility probe
        -- must not do.
        DeclareProtocolCapabilities ->
            Ok ( model, DeclaredProtocolCapabilities (assuranceVocabulary ++ admissionVocabulary) )

        Cancel payload ->
            cancel payload model

        -- ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03,
        -- W3): THE HOST-TO-KERNEL QUALIFICATION TRANSITION.
        --
        -- The HOST owns executable observation and applicability validation; the
        -- KERNEL owns the corresponding qualification transition. This is the
        -- only path by which the qualification authority can become
        -- `Satisfied`, and it is deliberately NOT reachable through any
        -- model-facing operation.
        RecordQualificationEvidence payload ->
            recordQualificationEvidence payload model

        -- ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1
        -- (EQI-03-C1, W1): THE HOST-TO-KERNEL QUALIFICATION REVOCATION.
        --
        -- The host observes that a previously granted qualification credit no
        -- longer applies to the subject under evaluation, and revokes it.
        -- This is the only path by which a granted credit can be taken back.
        InvalidateQualificationEvidence payload ->
            invalidateQualificationEvidence payload model

        -- ACT-CLINEMM-VE-BRQ-04-C2 — THE HOST-OWNED BASELINE-RELATIVE OBLIGATION
        -- ADMISSION.
        --
        -- This is the ONE production route by which a baseline-relative
        -- obligation can enter committed ledger state. It is deliberately NOT
        -- reachable through the ordinary initialization / breakdown decoder, and
        -- there is no model-facing operation that maps to it.
        AdmitRelativeObligation payload ->
            admitRelativeObligation payload model



-- ---------------------------------------------------------------------------
-- Guards and helpers
-- ---------------------------------------------------------------------------


requireRevision : Int -> Model -> Result Violation Model
requireRevision expected model =
    if expected == model.revision then
        Ok model

    else
        Err (StaleRevision expected model.revision)


requireInitialized : Model -> Result Violation Model
requireInitialized model =
    case model.status of
        Uninitialized ->
            Err UninitializedLedger

        _ ->
            Ok model


{-| ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03, W3).

RECORD A CONDITION-BOUND QUALIFICATION OBSERVATION.

The HOST owns executable observation and applicability validation; the KERNEL
owns this transition. The host has already established that the observation is
APPLICABLE (the authorized predicate, the authorized definition, the identified
subject, the observed invocation and the trusted producer all match) before it
posts this operation — so the kernel records what the host established and
computes the qualification status from it.

WHAT THE KERNEL REFUSES
------------------------
- a STALE observation (`expectRevision` mismatch) is refused, so a concurrent
  transition cannot be overwritten by an observation that describes an older
  model;
- the ledger must be ACTIVE: a terminal ledger is frozen;
- a LEGACY task's requirement is untouched: an observation for a task that does
  NOT require executable qualification leaves its status `NotRequired`.
-}
recordQualificationEvidence : RecordQualificationEvidencePayload -> Model -> Result Violation ( Model, Effect )
recordQualificationEvidence payload model =
    requireActive model
        |> Result.andThen
            (\m ->
                requireRevision payload.expectRevision m
                    |> Result.map
                        (\current ->
                            advance "record_qualification_evidence"
                                { current
                                    | qualificationEvidence = Just payload.evidence
                                    -- ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-
                                    -- AUTHORITY-01-C1 (EQI-03-C1, W1): the host
                                    -- recorded an APPLICABLE observation in THIS
                                    -- process, so it is also CURRENT AUTHORITY.
                                    -- The historical record alone would never
                                    -- have established qualification.
                                    , qualificationAuthority = Just payload.evidence
                                }
                        )
            )


{-| ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1 (EQI-03-C1,
W1).

REVOKE A QUALIFICATION CREDIT WHOSE APPLICABILITY HAS BEEN LOST.

The HOST observes that a previously granted qualification no longer applies to
the subject under evaluation — because the subject changed, because the
authorized expectation changed, or because the observation's authority is no
longer available — and revokes it.

WHAT IT DOES

The HISTORICAL record is CONSERVED (nothing is rewritten and no evidence is
destroyed), but the CURRENT authority is cleared, so the qualification status
falls back to `Unproven` and the terminal completion decision can no longer
authorize a qualified success on the stale credit.

WHAT THE KERNEL REFUSES

- a STALE invalidation (`expectRevision` mismatch) is refused;
- the ledger must be ACTIVE: a terminal ledger is frozen;
- a LEGACY task's requirement is untouched.
-}
invalidateQualificationEvidence : InvalidateQualificationEvidencePayload -> Model -> Result Violation ( Model, Effect )
invalidateQualificationEvidence payload model =
    requireActive model
        |> Result.andThen
            (\m ->
                requireRevision payload.expectRevision m
                    |> Result.andThen
                        (\current ->
                            case payload.itemId of
                                Nothing ->
                                    Ok { current | qualificationAuthority = Nothing }

                                Just itemId ->
                                    if findItem itemId current == Nothing then
                                        Err (UnknownItem itemId)

                                    else
                                        -- ACT-CLINEMM-DETERMINISTIC-EXECUTION-
                                        -- VERIFICATION-03 (DEV-03, W3): the
                                        -- OBLIGATION-SCOPED form of the same
                                        -- revocation. The historical receipts
                                        -- and the settled state are preserved;
                                        -- only the CURRENT authority is
                                        -- withdrawn, so dependency and
                                        -- completion authority stop resting on
                                        -- evidence that no longer applies. The
                                        -- task-level authority is cleared too,
                                        -- which is the conservative reading: a
                                        -- stale obligation-level settlement is
                                        -- not current qualification either.
                                        Ok
                                            (updateItem itemId
                                                (\target ->
                                                    { target
                                                        | qualificationApplicability = NotApplicable payload.reason
                                                        , updatedRevision = current.revision + 1
                                                    }
                                                )
                                                { current | qualificationAuthority = Nothing }
                                            )
                        )
                    |> Result.map (\next -> advance "invalidate_qualification_evidence" next)
            )


{-| ACT-CLINEMM-VE-BRQ-04-C2 — THE HOST-OWNED BASELINE-RELATIVE OBLIGATION
ADMISSION.

THE ONE PRODUCTION ROUTE by which a baseline-relative obligation can enter
committed ledger state. It is deliberately NOT reachable through the ordinary
production initialization / breakdown decoder (which keeps refusing a
baseline-relative criterion — the previously qualified default-off barrier) and
there is no model-facing operation that maps to it.

WHAT IT DOES

It commits ONE new PENDING obligation under `payload.parentItemId`, with the
`BaselineRelativeCriterion` fixed from the admitted spec and the incumbent
child-parent link conventions (`childItemIds` / `parentItemId`), reusing the
incumbent `breakdown` machinery for every structural validation:

  - duplicate identity (`DuplicateItemId`) — an existing item (in particular an
    ABSOLUTE obligation) is never relabelled, only a NEW identity may be
    admitted;
  - dependency resolution / self-dependency / cycle rules are unchanged;
  - executable-assurance admissibility (`AssuranceRequirementNotAdmissible`) is
    unchanged — admission never reduces assurance;
  - an unknown parent refuses (`UnknownItem`) and a DISPOSED parent refuses
    (`ImplicitScopeExpansion`): out-of-scope admission has no effect.

WHAT IT REFUSES

  - a STALE admission (`expectRevision` mismatch) refuses (`StaleRevision`);
  - a FOREIGN lifecycle identity refuses (`SessionMismatch` / `TaskMismatch`),
    so an admission formed for another ledger can never land here;
  - a non-relative criterion refuses (`RelativeAdmissionRequiresRelativeCriterion`)
    so this route can neither relabel an absolute obligation nor act as a second
    absolute ingress.

WHAT IT CANNOT DO

It creates NO receipt, grants NO relative credit, satisfies NO absolute
requirement and marks NOTHING verified. A `relative` obligation admitted here is
`Pending` with `pendingRequestRevision = Nothing` — the honest absence of a
verification request. Settlement remains a separate authority this ACT does not
grant.
-}
admitRelativeObligation : AdmitRelativeObligationPayload -> Model -> Result Violation ( Model, Effect )
admitRelativeObligation payload model =
    requireActive model
        |> Result.andThen (requireRevision payload.expectRevision)
        |> Result.andThen
            (\m ->
                if payload.sessionId /= m.sessionId then
                    Err (SessionMismatch payload.sessionId m.sessionId)

                else if payload.taskId /= m.taskId then
                    Err (TaskMismatch payload.taskId m.taskId)

                else if payload.item.criterion /= BaselineRelativeCriterion then
                    Err (RelativeAdmissionRequiresRelativeCriterion payload.item.itemId)

                else
                    breakdown "admit_relative_obligation" payload.parentItemId [ payload.item ] payload.expectRevision m
            )


{-| An active ledger: initialized and not terminally disposed.
-}
requireActive : Model -> Result Violation Model
requireActive model =
    case model.status of
        Uninitialized ->
            Err UninitializedLedger

        Terminal disposition ->
            Err (TerminalLedgerFrozen (terminalDispositionName disposition))

        Initialized ->
            Ok model


{-| Commit a candidate: bump the monotonic revision, stamp the deterministic
transition identity, and predict the persistence effect.
-}
advance : String -> Model -> ( Model, Effect )
advance opName model =
    let
        nextRevision =
            model.revision + 1

        transitionId =
            transitionIdFor model.sessionId nextRevision opName

        next =
            { model | revision = nextRevision, lastTransitionId = Just transitionId }
    in
    ( next, PersistSnapshot nextRevision transitionId )


withActive : String -> (Model -> Model) -> Model -> Result Violation ( Model, Effect )
withActive opName transform model =
    requireActive model
        |> Result.map (\m -> advance opName (transform m))


updateItem : String -> (WorkItem -> WorkItem) -> Model -> Model
updateItem itemId transform model =
    { model
        | items =
            List.map
                (\item ->
                    if item.itemId == itemId then
                        transform item

                    else
                        item
                )
                model.items
    }


appendUnique : List String -> List String -> List String
appendUnique existing incoming =
    List.foldl
        (\value acc ->
            if List.member value acc then
                acc

            else
                acc ++ [ value ]
        )
        existing
        incoming


clearActive : String -> Model -> Model
clearActive itemId model =
    case model.activeItemId of
        Just active ->
            if active == itemId then
                { model | activeItemId = Nothing }

            else
                model

        Nothing ->
            model


{-| Release the EXECUTION OWNERSHIP held by `itemId`, if it holds it.

This is the one pure ownership-release helper: it clears the active slot and
resets the scheduling quantum, and it does nothing at all when `itemId` is not
the owner (so a caller can never clear somebody else's execution).

What it deliberately does NOT do:

  - it never touches the item's engineering state, so the item stays
    outstanding exactly as it was;
  - it never bumps `yieldCount`, because this is not a quantum yield — no
    expiry, no block and no refine was recorded, and inventing one would corrupt
    the meaning of the count;
  - it reassigns nothing: every `chargedRoundIds` entry stays where it was;
  - it produces no `YieldToParent` effect, so no scheduling event is fabricated
    merely to satisfy accounting.
-}
releaseExecutionOwnership : String -> Model -> Model
releaseExecutionOwnership itemId model =
    let
        released =
            clearActive itemId model
    in
    if released.activeItemId == model.activeItemId then
        -- `itemId` did not hold the quantum: there is no ownership to release.
        model

    else
        { released
            | quantum = { roundsUsed = 0, roundLimit = model.quantum.roundLimit }
        }


{-| The only states from which a work item may be engineered further.
-}
isOpen : WorkState -> Bool
isOpen state =
    state == Pending || state == InProgress || state == Blocked || state == AwaitingVerification


{-| A disposed item carries a terminal engineering disposition. Delegates to the
domain predicate so `Verified`, `Attested` and `Withdrawn` are treated
identically everywhere.
-}
isDisposed : WorkState -> Bool
isDisposed state =
    hasTerminalDisposition state


{-| Why an item may not take the execution quantum right now.

The constructors exist so the two consumers can report the SAME decision in
their own vocabulary without either one re-deriving it.
-}
type EligibilityRefusal
    = RefusedSuspended
    | RefusedClosedState
    | RefusedBlocked
    | RefusedDependency


{-| THE eligibility predicate over committed state.

`selectItem` and the decomposition ownership handoff both consult exactly this
function, so "immediately eligible" cannot mean one thing when an item is
selected and something else when a decomposition decides whether scoped work can
take over. There is deliberately no second eligibility authority — in this
kernel or in the TypeScript host.

It answers the question "could this item take the quantum", NOT "is this item
the current owner": the active-slot conflict is a separate, later check in
`selectItem`, because a release is exactly the act that removes it.
-}
eligibilityRefusal : Model -> WorkItem -> Maybe EligibilityRefusal
eligibilityRefusal m item =
    if m.suspended then
        Just RefusedSuspended

    else if not (isOpen item.state) then
        Just RefusedClosedState

    else if item.state == Blocked && not (List.isEmpty item.blockers) then
        Just RefusedBlocked

    else if not (List.isEmpty (unresolvedDependencies m item.dependencies)) then
        Just RefusedDependency

    else
        Nothing


{-| True when `item` could take the execution quantum in `m`. -}
isEligible : Model -> WorkItem -> Bool
isEligible m item =
    eligibilityRefusal m item == Nothing



-- ---------------------------------------------------------------------------
-- Initialize / restore
-- ---------------------------------------------------------------------------


{-| The root work item carries the immutable parent obligation. It is a normal
work item so that its completion condition must be host-verified exactly like
any other item: verifying every child never verifies the root.
-}
rootItem : ParentAuthority -> Int -> AssuranceRequirement -> WorkItem
rootItem parent revision assurance =
    { itemId = "root"
    , parentItemId = Nothing
    , title = parent.objective
    , state = InProgress
    , dependencies = []
    , blockers = []
    , evidenceRefs = []
    , checkpoint = Nothing
    , nextAction = Nothing
    , verificationCondition = parent.completionCondition
    , conditionId = conditionIdFor parent.completionCondition
    , pendingRequestRevision = Nothing
    , receipts = []
    , assuranceRequirement = assurance
    -- ACT-CLINEMM-VE-BRQ-04-B: the root obligation keeps the incumbent
    -- absolute criterion; a relative criterion is never the default.
    , criterion = AbsoluteCriterion
    , attestations = []
    , childItemIds = []
    , withdrawalReason = Nothing
    , yieldCount = 0
    , chargedRoundIds = []
    , createdRevision = revision
    , updatedRevision = revision
    , expiryCount = 0
    , renewalCount = 0
    , renewalPending = False
    -- ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-03 (DEV-03, W3): a new
    -- item has no settlement at all, so its applicability is trivially current.
    , qualificationApplicability = Applicable
    }


buildItem : Int -> ItemSpec -> WorkItem
buildItem revision spec =
    { itemId = spec.itemId
    , parentItemId = spec.parentItemId
    , title = spec.title
    , state = Pending
    , dependencies = spec.dependencies
    , blockers = []
    , evidenceRefs = []
    , checkpoint = Nothing
    , nextAction = spec.nextAction
    , verificationCondition = spec.verificationCondition
    , conditionId = conditionIdFor spec.verificationCondition
    , pendingRequestRevision = Nothing
    , receipts = []
    , assuranceRequirement = spec.assuranceRequirement
    -- ACT-CLINEMM-VE-BRQ-04-B: the item's criterion is fixed at admission from
    -- its spec; production initialization only ever produces `AbsoluteCriterion`.
    , criterion = spec.criterion
    , attestations = []
    , childItemIds = []
    , withdrawalReason = Nothing
    , yieldCount = 0
    , chargedRoundIds = []
    , createdRevision = revision
    , updatedRevision = revision
    , expiryCount = 0
    , renewalCount = 0
    , renewalPending = False
    , qualificationApplicability = Applicable
    }


{-| A child created by a breakdown BELONGS to the item the breakdown was
requested on.

The recorded `childItemIds` and the child's `parentItemId` must agree, or the
committed ledger cannot be restored (the host's snapshot invariants require the
link to be consistent). The operation's `parentItemId` is therefore authoritative
and is stamped on the child; a spec that omits it can never produce a
structurally unrestorable ledger.
-}
buildChild : Int -> String -> ItemSpec -> WorkItem
buildChild revision parentItemId spec =
    let
        item =
            buildItem revision spec
    in
    { item | parentItemId = Just parentItemId }


{-| An executable-required item spec is admissible only under a task whose
HOST-OWNED contract requires executable qualification.
-}
executableAssuranceViolation : Model -> ItemSpec -> Maybe Violation
executableAssuranceViolation model spec =
    if spec.assuranceRequirement /= RequireExecutableVerification then
        Nothing

    else if model.qualificationRequirement == ExecutableQualificationRequired then
        Nothing

    else
        Just (AssuranceRequirementNotAdmissible spec.itemId)


{-| Validate a batch of proposed items against an existing item set: unique
identities, resolvable dependencies, no self dependency, no cycle.
-}
validateSpecs : Model -> List ItemSpec -> Result Violation ()
validateSpecs model specs =
    let
        existingIds =
            List.map .itemId model.items

        specIds =
            List.map .itemId specs

        duplicates =
            List.filter (\itemId -> List.member itemId existingIds) specIds

        selfDupes =
            duplicatesSelf specIds

        allIds =
            existingIds ++ specIds

        dependencyProblem =
            List.filterMap (dependencyViolation allIds) specs

        cycleProblem =
            case List.filterMap identity (List.map (cycleViolation model specs) specs) of
                first :: _ ->
                    Just first

                [] ->
                    Nothing

        -- ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1 (DEV-02-C1, W3).
        --
        -- AN EXECUTABLE-REQUIRED OBLIGATION IS NOT A FREE STRENGTHENING.
        --
        -- `RequireExecutableVerification` can only be admitted when the TASK's
        -- own host-owned requirement demands executable qualification. Without
        -- that guard the distinction `capability available` / `task requires
        -- executable qualification` / `THIS obligation requires executable
        -- verification` would collapse: any item could declare itself
        -- un-settleable, and a task that never demanded executable evidence
        -- could still end up carrying obligations the host cannot dispose of.
        assuranceProblem =
            List.filterMap (executableAssuranceViolation model) specs
    in
    case List.head duplicates of
        Just duplicate ->
            Err (DuplicateItemId duplicate)

        Nothing ->
            case List.head selfDupes of
                Just duplicate ->
                    Err (DuplicateItemId duplicate)

                Nothing ->
                    case List.head dependencyProblem of
                        Just problem ->
                            Err problem

                        Nothing ->
                            case cycleProblem of
                                Just problem ->
                                    Err problem

                                Nothing ->
                                    case List.head assuranceProblem of
                                        Just problem ->
                                            Err problem

                                        Nothing ->
                                            Ok ()


duplicatesSelf : List String -> List String
duplicatesSelf ids =
    let
        count value =
            List.length (List.filter (\candidate -> candidate == value) ids)
    in
    List.filter (\itemId -> count itemId > 1) ids


dependencyViolation : List String -> ItemSpec -> Maybe Violation
dependencyViolation allIds spec =
    List.filterMap
        (\dependency ->
            if dependency == spec.itemId then
                Just (SelfDependency spec.itemId)

            else if List.member dependency allIds then
                Nothing

            else
                Just (UnknownItem dependency)
        )
        spec.dependencies
        |> List.head


{-| A proposed item may not depend on something that transitively depends on
it. Checked over the candidate graph: every proposed dependency chain must not
reach the item itself.
-}
cycleViolation : Model -> List ItemSpec -> ItemSpec -> Maybe Violation
cycleViolation model specs spec =
    let
        candidate =
            { model | items = model.items ++ List.map (buildItem 0) specs }
    in
    if List.member spec.itemId (reachableFrom candidate spec.dependencies) then
        Just (CyclicDependency spec.itemId)

    else
        Nothing


initialize : InitPayload -> Model -> Result Violation ( Model, Effect )
initialize payload model =
    if model.status /= Uninitialized then
        Err AlreadyInitialized

    else if String.trim payload.objective == "" then
        Err EmptyObjective

    else
        let
            parent =
                { objective = payload.objective, completionCondition = payload.completionCondition }

            root =
                rootItem parent 1 payload.rootAssurance

            seeded =
                { model
                    | sessionId = payload.sessionId
                    , taskId = payload.taskId
                    , revision = 1
                    , status = Initialized
                    , parent = Just parent
                    , items = root :: List.map (buildItem 1) payload.items
                    , activeItemId = Nothing
                    , completionPolicy = payload.completionPolicy
                    -- ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-
                    -- CONSERVATION-01 (EQI-02): the HOST-OWNED task-level
                    -- executable-qualification requirement is established here,
                    -- at task admission, and ONLY here. No operation accepts it,
                    -- so no model turn can grant it, revoke it or weaken it.
                    , qualificationRequirement = payload.qualificationRequirement
                    -- ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-
                    -- CONSERVATION-01-CORRECTION-01 (W1): the COVERAGE MARKER
                    -- becomes TRUE at initialization. A ledger initialized here
                    -- belongs to the qualification-aware schema, so every
                    -- snapshot it writes carries the marker, and the authority
                    -- field is then REQUIRED on restoration. A snapshot that
                    -- predates this ACT carries no marker and stays legacy.
                    , qualificationCoverage = True
                    , quantum =
                        { roundsUsed = 0
                        , roundLimit =
                            if payload.roundLimit > 0 then
                                payload.roundLimit

                            else
                                initialQuantumLimit
                        }
                    , suspended = False
                    , terminalReason = Nothing
                    , lastTransitionId = Just (transitionIdFor payload.sessionId 1 "initialize")
                    -- The allocation-boundary accounting starts COMPLETE at
                    -- initialization: every expiry and every renewal from
                    -- this point on is counted exactly once.
                    , allocationTracking = True
                    , allocationHistoryComplete = True
                }
        in
        validateSpecs
            { model
                | items = [ root ]
                -- ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1 (DEV-02-C1,
                -- W3): the task-level requirement is IN FORCE while the initial
                -- specs are admitted. Without it the admission guard would judge
                -- a spec against the un-initialized default and refuse a legal
                -- executable-required obligation.
                , qualificationRequirement = payload.qualificationRequirement
            }
            payload.items
            |> Result.map
                (\_ ->
                    ( seeded, PersistSnapshot 1 (transitionIdFor payload.sessionId 1 "initialize") )
                )


{-| Restore a previously committed snapshot.

Deliberately INERT with respect to execution authority:

  - accepted only into an uninitialized ledger, so it can never overwrite live
    engineering state;
  - the schema version must match exactly;
  - any interrupted active execution is cleared to `Nothing`, so the item
    becomes resumable unfinished work — never promoted to `Verified`, and no
    uncertain side effect is re-executed;
  - the ledger is marked `suspended`, so resumption needs an explicit `Resume`;
  - the effect is `NoEffect`: restoring grants no completion authority.
-}
restoreSnapshot : Model -> Model -> Result Violation ( Model, Effect )
restoreSnapshot snapshot model =
    if model.status /= Uninitialized then
        Err AlreadyInitialized

    else if String.trim snapshot.sessionId == "" then
        Err (SessionMismatch snapshot.sessionId "")

    else
        case upgradeSnapshot snapshot of
            Nothing ->
                Err (SnapshotSchemaUnsupported snapshot.schemaVersion)

            Just upgraded ->
                Ok
                    ( { upgraded
                        | activeItemId = Nothing
                        , suspended = True
                        -- ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1
                        -- (EQI-03-C1, W0/W1): A RESTORATION CARRIES HISTORY, NOT
                        -- AUTHORITY — and THIS load-time transition is where that
                        -- policy is enforced.
                        --
                        -- The historical record (`qualificationEvidence`) is
                        -- conserved exactly as the snapshot carried it, so
                        -- nothing is rewritten. The CURRENT authority is cleared,
                        -- so a persisted — or fabricated — passing record can
                        -- never revive authority from durable storage: the
                        -- qualification stays UNPROVEN until the host runs the
                        -- authorized predicate again in THIS process and records
                        -- an applicable passing observation.
                        --
                        -- It is enforced HERE rather than in the snapshot
                        -- decoder because the decoder must stay the exact
                        -- inverse of the encoder: a LIVE snapshot handed back to
                        -- the kernel for another transition has to carry its
                        -- authority, otherwise the kernel can never observe its
                        -- own current authority and `qualificationStatusFor`
                        -- degrades to Unproven on every evaluation.
                        , qualificationAuthority = Nothing
                        -- ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01: from this
                        -- restore onward the allocation-boundary counters ARE
                        -- maintained. `allocationHistoryComplete` is left as
                        -- the snapshot carried it: a snapshot written before
                        -- the counters existed decodes it as `False`, so the
                        -- ledger reports its allocation history as PARTIAL
                        -- (unknown before the restore) and never as a
                        -- fabricated zero.
                        , allocationTracking = True
                        -- ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-
                        -- CONSERVATION-01-CORRECTION-01 (W1): the QUALIFICATION
                        -- COVERAGE marker is CONSERVED exactly as the snapshot
                        -- carried it.
                        --
                        -- It is deliberately NOT forced to True here, the way
                        -- `allocationTracking` is. A snapshot written before
                        -- this ACT has no marker and must stay LEGACY: forcing
                        -- it on would retroactively require an authority field
                        -- that a historical snapshot never had, and would fail
                        -- closed on a genuine historical ledger. A snapshot that
                        -- DOES carry the marker keeps it, so its authority field
                        -- remains required from here on.
                        , lastTransitionId =
                            Just (transitionIdFor upgraded.sessionId upgraded.revision "restore_snapshot")
                      }
                    , NoEffect
                    )


{-| Deterministic predecessor-snapshot compatibility.

v3 (legacy, absolute criterion only) and v4 (relative-capable) are the current
schemas and are adopted verbatim. A v2 snapshot is upgraded without changing any
engineering fact that the ledger already conserved:

  - every item keeps its state, receipts, evidence references, checkpoints,
    charged rounds and revision identities;
  - every item becomes `RequireHostVerification`, so an existing
    host-verification requirement is NEVER silently converted into a semantic
    attestation;
  - no item gains an attestation;
  - the ledger becomes `HostVerificationOnly`, so attestation is unavailable
    until the HOST establishes a policy that authorizes it.

ACT-CLINEMM-VE-BRQ-04-B-C1: v4 is the relative-capable schema (a snapshot that
carries any baseline-relative criterion/result/binding). It is adopted verbatim.
A v2/v3 (legacy) snapshot is NOT allowed to smuggle relative state — the Codec
already refuses that at decode, and this transition does not widen it.

Any other version is unsupported and fails closed — an ambiguous snapshot is
never reinterpreted. This is what makes an older v2/v3-only reader refuse a
newly-emitted v4 relative-capable snapshot (`SnapshotSchemaUnsupported`) instead
of accepting it and silently dropping the relative meaning.
-}
upgradeSnapshot : Model -> Maybe Model
upgradeSnapshot snapshot =
    if snapshot.schemaVersion == relativeSchemaVersion then
        Just snapshot

    else if snapshot.schemaVersion == schemaVersion then
        -- ACT-CLINEMM-VE-BRQ-04-B-C1: a LEGACY (v3) snapshot must never carry
        -- baseline-relative state. Such a record is a relative-capable snapshot
        -- mislabelled with the legacy version; it is refused rather than
        -- accepted with the relative meaning silently dropped.
        if relativeStateShouldBeV4 snapshot then
            Nothing

        else
            Just snapshot

    else if snapshot.schemaVersion == 2 then
        Just
            { snapshot
                | schemaVersion = schemaVersion
                , completionPolicy = HostVerificationOnly
                , items =
                    List.map
                        (\item ->
                            { item
                                | assuranceRequirement = RequireHostVerification
                                , attestations = []
                            }
                        )
                        snapshot.items
            }

    else
        Nothing



-- ---------------------------------------------------------------------------
-- Decomposition
-- ---------------------------------------------------------------------------


{-| Propose a breakdown (S4): bounded, acyclic, additive only.

Creating children NEVER satisfies the parent. A decomposed parent stays
outstanding and keeps its own completion condition.

DECOMPOSITION HANDOFF (ACT-CLINEMM-TWL-DECOMPOSITION-HANDOFF-01, W2).

Succeeding at a decomposition is the parent discharging its own COORDINATION
role: the work it just scoped is what the objective now owes, and continuing to
hold the execution quantum would charge the container instead of the work the
model decomposed (the frozen dogfood 07 session charged the root after its
committed breakdown).

So a successful, NON-EMPTY breakdown of the CURRENTLY ACTIVE parent releases its
execution ownership — atomically, inside this one transition — when at least one
DESCENDANT of that parent is immediately eligible to take the quantum. The
release is exactly `releaseExecutionOwnership`:

  - the parent stays OUTSTANDING and keeps its completion condition, condition
    identity, assurance policy, evidence, checkpoint, next action, children,
    dependencies, blockers and every charged round identity;
  - the quantum is reset, so the next owner starts from zero;
  - NO round is reassigned, and no yield, expiry, checkpoint or evidence event
    is fabricated: `yieldCount` is untouched because this is not a yield, and the
    predicted effect stays `PersistSnapshot`.

Three deliberate bounds:

  - a non-active parent is untouched, so an unrelated active owner and its
    quantum survive a breakdown of somebody else's item exactly as they were;
  - an empty breakdown changes nothing about ownership (there is no scoped work
    for it to hand off to), and a refused breakdown changes nothing at all;
  - when no descendant is immediately eligible, ownership is PRESERVED, because
    releasing it would leave the ledger ownerless with nothing legitimately able
    to take it — legitimate parent coordination stays possible.

Eligibility is `isEligible`, the same pure predicate `selectItem` uses, so there
is no second authority deciding what "immediately eligible" means.
-}
breakdown : String -> String -> List ItemSpec -> Int -> Model -> Result Violation ( Model, Effect )
breakdown opName parentItemId specs expectRevision model =
    requireActive model
        |> Result.andThen (requireRevision expectRevision)
        |> Result.andThen
            (\m ->
                if List.length specs > maxBreakdownFanout then
                    Err (BreakdownTooLarge (List.length specs))

                else
                    case findItem parentItemId m of
                        Nothing ->
                            Err (UnknownItem parentItemId)

                        Just parent ->
                            if isDisposed parent.state then
                                Err (ImplicitScopeExpansion parentItemId)

                            else
                                validateSpecs m specs
                                    |> Result.map
                                        (\_ ->
                                            let
                                                revision =
                                                    m.revision + 1

                                                parentState =
                                                    if parentItemId == "root" then
                                                        InProgress

                                                    else
                                                        Decomposed

                                                childIds =
                                                    List.map .itemId specs

                                                withParent =
                                                    updateItem parentItemId
                                                        (\item ->
                                                            { item
                                                                | state = parentState
                                                                , childItemIds = appendUnique item.childItemIds childIds
                                                                -- AOF-01 (final fix-forward): `parentState` is
                                                                -- NEVER `AwaitingVerification` (a root stays
                                                                -- `InProgress`, any other container becomes
                                                                -- `Decomposed`), so this transition always leaves
                                                                -- the awaiting window and consumes the request
                                                                -- identity with it — exactly as select / block /
                                                                -- unblock / withdraw already do. A surviving
                                                                -- identity made a legitimately authorized parent
                                                                -- settlement unsatisfiable, because the host
                                                                -- composes a fresh request only when none is
                                                                -- present.
                                                                , pendingRequestRevision = Nothing
                                                                , updatedRevision = revision
                                                            }
                                                        )
                                                        m

                                                withChildren =
                                                    { withParent
                                                        | items =
                                                            withParent.items
                                                                ++ List.map (buildChild revision parentItemId) specs
                                                    }

                                                {- The parent's committed DESCENDANTS, read back from the
                                                   candidate so pre-existing children and the new ones are
                                                   considered identically. This is the transitive closure over
                                                   the decomposition graph (`descendantIds`), not only the first
                                                   level: a direct child that is itself a container cannot take
                                                   the quantum, while a deeper descendant of the same
                                                   decomposition can.
                                                -}
                                                descendants =
                                                    descendantIds parentItemId withChildren

                                                handoff =
                                                    not (List.isEmpty specs)
                                                        && m.activeItemId
                                                        == Just parentItemId
                                                        && List.any
                                                            (\childId ->
                                                                case findItem childId withChildren of
                                                                    Just child ->
                                                                        isEligible withChildren child

                                                                    Nothing ->
                                                                        False
                                                            )
                                                            descendants
                                            in
                                            advance opName
                                                (if handoff then
                                                    releaseExecutionOwnership parentItemId withChildren

                                                 else
                                                    withChildren
                                                )
                                        )
            )



-- ---------------------------------------------------------------------------
-- Selection and progress
-- ---------------------------------------------------------------------------


{-| Select an eligible work item for execution.

Eligible: open state, no unresolved blockers, every dependency resolved by host
verification or explicit withdrawal, ledger not suspended, and no OTHER item
already active (no duplicate active execution).
-}
selectItem : SelectPayload -> Model -> Result Violation ( Model, Effect )
selectItem payload model =
    requireActive model
        |> Result.andThen (requireRevision payload.expectRevision)
        |> Result.andThen
            (\m ->
                case findItem payload.itemId m of
                    Nothing ->
                        Err (UnknownItem payload.itemId)

                    Just item ->
                        case eligibilityRefusal m item of
                            Just RefusedBlocked ->
                                Err (UnresolvedBlockers payload.itemId)

                            Just RefusedDependency ->
                                Err (UnresolvedBlockers payload.itemId)

                            Just _ ->
                                Err (ItemNotEligible payload.itemId)

                            Nothing ->
                                    case m.activeItemId of
                                        Just active ->
                                            if active == payload.itemId then
                                                Ok ( m, NoEffect )

                                            else
                                                Err (DuplicateActiveExecution active)

                                        Nothing ->
                                            Ok
                                                ( updateItem payload.itemId
                                                    (\target ->
                                                        { target
                                                            | state = InProgress
                                                            -- AOF-01 (W3): taking the quantum ends
                                                            -- the waiting window, so any request
                                                            -- identity is consumed with it.
                                                            , pendingRequestRevision = Nothing
                                                            , updatedRevision = m.revision + 1
                                                            -- ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01:
                                                            -- this allocation
                                                            -- CONSUMES the
                                                            -- durable marker left
                                                            -- by this item's own
                                                            -- expiry, so it is a
                                                            -- SAME-ITEM RENEWAL
                                                            -- after an expiration.
                                                            -- An allocation of
                                                            -- any other item never
                                                            -- consumes this item's
                                                            -- marker, and an
                                                            -- explicit yield never
                                                            -- arms it.
                                                            , renewalCount =
                                                                if target.renewalPending then
                                                                    target.renewalCount + 1

                                                                else
                                                                    target.renewalCount
                                                            , renewalPending = False
                                                        }
                                                    )
                                                    { m
                                                        | activeItemId = Just payload.itemId
                                                        , quantum =
                                                            { roundsUsed = 0
                                                            , roundLimit = m.quantum.roundLimit
                                                            }
                                                    }
                                                , NoEffect
                                                )
                                                |> Result.map (\( next, _ ) -> advance "select_item" next)
            )


{-| Record observed evidence references.

Evidence-bearing observation is representable as progress. Tool ACTIVITY that
carries no new evidence reference is NOT progress: the ledger is left
byte-identical and returns `NoEffect`, so repeated identical inspection remains
eligible for stagnation detection (REC-02). Semantic novelty that cannot be
determined deterministically is therefore never invented.
-}
observeProgress : ObservePayload -> Model -> Result Violation ( Model, Effect )
observeProgress payload model =
    requireActive model
        |> Result.andThen (requireRevision payload.expectRevision)
        |> Result.andThen
            (\m ->
                case findItem payload.itemId m of
                    Nothing ->
                        Err (UnknownItem payload.itemId)

                    Just item ->
                        if not (isOpen item.state) then
                            Err (ItemNotEligible payload.itemId)

                        else
                            let
                                novel =
                                    if payload.evidenceBearing then
                                        List.filter
                                            (\ref -> not (List.member ref item.evidenceRefs))
                                            payload.evidenceRefs

                                    else
                                        []
                            in
                            if List.isEmpty novel then
                                Ok ( m, NoEffect )

                            else
                                Ok
                                    ( updateItem payload.itemId
                                        (\target ->
                                            { target
                                                | evidenceRefs = appendUnique target.evidenceRefs novel
                                                , state =
                                                    if target.state == Pending then
                                                        InProgress

                                                    else
                                                        target.state
                                                , updatedRevision = m.revision + 1
                                            }
                                        )
                                        m
                                    , NoEffect
                                    )
                                    |> Result.map (\( next, _ ) -> advance "observe_progress" next)
            )


{-| Persist an admissible checkpoint and the continuation condition.

An empty summary is refused: a checkpoint must be SUPPLIED, never fabricated.
When no next action is supplied the field stays `Nothing`, which is the explicit
"next action unavailable" record — the kernel never invents one.
-}
checkpointItem : CheckpointPayload -> Model -> Result Violation ( Model, Effect )
checkpointItem payload model =
    requireActive model
        |> Result.andThen (requireRevision payload.expectRevision)
        |> Result.andThen
            (\m ->
                case findItem payload.itemId m of
                    Nothing ->
                        Err (UnknownItem payload.itemId)

                    Just item ->
                        if isDisposed item.state then
                            Err (ItemNotEligible payload.itemId)

                        else if String.trim payload.summary == "" then
                            Err (ItemNotEligible payload.itemId)

                        else
                            let
                                checkpoint =
                                    { checkpointId = payload.checkpointId
                                    , summary = payload.summary
                                    , evidenceRefs = payload.evidenceRefs
                                    , nextAction = payload.nextAction
                                    , revision = m.revision + 1
                                    }
                            in
                            Ok
                                ( updateItem payload.itemId
                                    (\target ->
                                        { target
                                            | checkpoint = Just checkpoint
                                            , nextAction = payload.nextAction
                                            , evidenceRefs = appendUnique target.evidenceRefs payload.evidenceRefs
                                            , updatedRevision = m.revision + 1
                                        }
                                    )
                                    m
                                , NoEffect
                                )
                                |> Result.map (\( next, _ ) -> advance "checkpoint_item" next)
            )



-- ---------------------------------------------------------------------------
-- Execution-quantum disposition
-- ---------------------------------------------------------------------------


{-| Disposition at an execution-quantum boundary.

This is THE semantic repair. A quantum expiry is a scheduling event:

  - `QuantumContinue` restarts the quantum and keeps the item active;
  - `QuantumYield` returns the intact item to the parent as unfinished work;
  - `QuantumBlock` records an explicit blocker;
  - `QuantumRefine` hands the item back for decomposition.

No branch can reach `Verified`, `Withdrawn` or `Decomposed`, and no branch
fabricates a checkpoint or a next action. Expiry is never a verdict.
-}
yieldQuantum : YieldPayload -> Model -> Result Violation ( Model, Effect )
yieldQuantum payload model =
    requireActive model
        |> Result.andThen (requireRevision payload.expectRevision)
        |> Result.andThen
            (\m ->
                case findItem payload.itemId m of
                    Nothing ->
                        Err (UnknownItem payload.itemId)

                    Just item ->
                        if isDisposed item.state then
                            Err (QuantumExpiryAsCompletion payload.itemId)

                        else if m.activeItemId /= Just payload.itemId then
                            -- A quantum boundary belongs to the item that owns
                            -- the active execution. Yielding a non-active item
                            -- would clear somebody else's active execution, so
                            -- it is refused outright rather than applied to the
                            -- ledger-global quantum slot.
                            Err (InactiveItemExecution payload.itemId)

                        else
                            let
                                bumped =
                                    { item
                                        | yieldCount = item.yieldCount + 1
                                        , updatedRevision = m.revision + 1
                                    }

                                resetQuantum =
                                    { roundsUsed = 0, roundLimit = m.quantum.roundLimit }

                                outcome =
                                    case payload.disposition of
                                        QuantumContinue ->
                                            Ok ( { m | items = replaceItem bumped m.items, quantum = resetQuantum }, Nothing )

                                        QuantumYield ->
                                            Ok
                                                ( { m
                                                    | items =
                                                        replaceItem
                                                            { bumped | state = unfinishedState item.state }
                                                            m.items
                                                    , activeItemId = Nothing
                                                    , quantum = resetQuantum
                                                  }
                                                , Just "quantum_yield"
                                                )

                                        QuantumBlock reason ->
                                            Ok
                                                ( { m
                                                    | items =
                                                        replaceItem
                                                            { bumped
                                                                | state = Blocked
                                                                , blockers = appendUnique item.blockers [ reason ]
                                                            }
                                                            m.items
                                                    , activeItemId = Nothing
                                                    , quantum = resetQuantum
                                                  }
                                                , Just "quantum_block"
                                                )

                                        QuantumRefine ->
                                            Ok
                                                ( { m
                                                    | items =
                                                        replaceItem
                                                            { bumped | state = unfinishedState item.state }
                                                            m.items
                                                    , activeItemId = Nothing
                                                    , quantum = resetQuantum
                                                  }
                                                , Just "quantum_refine"
                                                )
                            in
                            outcome
                                |> Result.map
                                    (\( next, mDisposition ) ->
                                        let
                                            ( advanced, persistEffect ) =
                                                advance "quantum_yield" next
                                        in
                                        ( advanced
                                        , case mDisposition of
                                            Just name ->
                                                YieldToParent name payload.itemId advanced.revision

                                            Nothing ->
                                                persistEffect
                                        )
                                    )
            )


replaceItem : WorkItem -> List WorkItem -> List WorkItem
replaceItem replacement items =
    List.map
        (\item ->
            if item.itemId == replacement.itemId then
                replacement

            else
                item
        )
        items


{- A verification-request identity is meaningful ONLY while the item is
   `AwaitingVerification`.

   ACT-CLINEMM-ASSURANCE-OBLIGATION-FEASIBILITY-01 (AOF-01, W3).

   `pendingRequestRevision` binds an attestation to the EXACT request the item
   issued, so it must not outlive the waiting window it identifies. Before this
   correction the identity was cleared only when a VERDICT was applied
   (`consumeVerification`) or an attestation committed, so any other transition
   that returned the item to engineering (`select_item` -> `InProgress`,
   `block_item` -> `Blocked`, `unblock_item` -> `Pending`, `withdraw_item` ->
   `Withdrawn`) left a STALE identity behind.

   That stale identity was not inert: it made semantic settlement UNSATISFIABLE.
   `attest_completion` opens a fresh request only when no identity is present,
   and the kernel admits an attestation only from `AwaitingVerification`; with a
   stale identity and a non-awaiting state BOTH were refused, so a legitimately
   authorized semantic obligation could never settle and its refusal prescribed
   an impossible retry. It also produced a DURABLE contradiction — an item that
   owns the quantum while carrying an outstanding request — which the host's own
   `snapshotValid` refuses, so such a ledger could not even be restored.

   Leaving the awaiting window therefore CONSUMES the request: every transition
   below clears `pendingRequestRevision` when it moves the item out of
   `AwaitingVerification`. Nothing is granted — a fresh request, and its own
   evidence-backed attestation, are still required.
-}


{-| The only states a quantum boundary may leave an item in. `AwaitingVerification`
survives a yield (the request stands); everything else is unfinished work.
-}
unfinishedState : WorkState -> WorkState
unfinishedState state =
    if state == AwaitingVerification then
        AwaitingVerification

    else
        InProgress


{-| Charge one REAL runtime round to the item that owns the active execution.

Boundaries this function enforces:

  - only the active item may be charged (a round observed for any other item is
    refused, never silently attributed);
  - every charge carries an exact `roundId`, and a `roundId` already present
    ANYWHERE in the ledger is not charged again — a duplicated, replayed or
    retried observation cannot double-charge;
  - reaching the quantum limit performs the SCHEDULING boundary itself: the item
    is returned to the parent as unfinished work (`quantum_expired`), exactly
    like an explicit yield. The objective, evidence references, the admissible
    checkpoint and the remaining work are all conserved, and no branch can reach
    `Verified`, `Withdrawn` or `Decomposed`. Expiry is never a verdict.
-}
recordRound : RoundPayload -> Model -> Result Violation ( Model, Effect )
recordRound payload model =
    requireActive model
        |> Result.andThen (requireRevision payload.expectRevision)
        |> Result.andThen
            (\m ->
                case findItem payload.itemId m of
                    Nothing ->
                        Err (UnknownItem payload.itemId)

                    Just item ->
                        if isDisposed item.state then
                            Err (QuantumExpiryAsCompletion payload.itemId)

                        else if m.activeItemId /= Just payload.itemId then
                            Err (InactiveItemExecution payload.itemId)

                        else if String.trim payload.roundId == "" then
                            Err (QuantumRoundBeforeSelection payload.itemId)

                        else if List.any (\candidate -> List.member payload.roundId candidate.chargedRoundIds) m.items then
                            -- Already charged under the exact same identity.
                            Ok ( m, NoEffect )

                        else
                            let
                                roundsUsed =
                                    m.quantum.roundsUsed + 1

                                charged =
                                    { item
                                        | chargedRoundIds = item.chargedRoundIds ++ [ payload.roundId ]
                                        , updatedRevision = m.revision + 1
                                    }

                                exhausted =
                                    roundsUsed >= m.quantum.roundLimit
                            in
                            if exhausted then
                                let
                                    ( advanced, _ ) =
                                        advance "record_round"
                                            { m
                                                | items =
                                                    replaceItem
                                                        { charged
                                                            | state = unfinishedState item.state
                                                            -- ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01:
                                                            -- this is the ONE
                                                            -- place a quantum
                                                            -- expiry is created,
                                                            -- so this is the ONE
                                                            -- place the committed
                                                            -- expiry is counted.
                                                            -- `yieldCount` stays
                                                            -- untouched: an expiry
                                                            -- is not an explicit
                                                            -- yield.
                                                            , expiryCount = charged.expiryCount + 1
                                                            -- The durable marker
                                                            -- that THIS item's
                                                            -- allocation ended in
                                                            -- expiry. The next
                                                            -- `select_item` of this
                                                            -- SAME item consumes it
                                                            -- and is a renewal.
                                                            , renewalPending = True
                                                        }
                                                        m.items
                                                , activeItemId = Nothing
                                                , quantum = { roundsUsed = 0, roundLimit = m.quantum.roundLimit }
                                            }
                                in
                                Ok ( advanced, YieldToParent "quantum_expired" payload.itemId advanced.revision )

                            else
                                let
                                    ( advanced, persistEffect ) =
                                        advance "record_round"
                                            { m
                                                | items = replaceItem charged m.items
                                                , quantum = { roundsUsed = roundsUsed, roundLimit = m.quantum.roundLimit }
                                            }
                                in
                                -- The charge itself is durable state: it must be
                                -- persisted before anything else happens.
                                Ok ( advanced, persistEffect )
            )



-- ---------------------------------------------------------------------------
-- Blocking
-- ---------------------------------------------------------------------------


{-| Block an item on explicit prerequisites. A block must name what it waits on:
"blocked because nothing" is not a recordable prerequisite.
-}
blockItem : BlockPayload -> Model -> Result Violation ( Model, Effect )
blockItem payload model =
    requireActive model
        |> Result.andThen (requireRevision payload.expectRevision)
        |> Result.andThen
            (\m ->
                case findItem payload.itemId m of
                    Nothing ->
                        Err (UnknownItem payload.itemId)

                    Just item ->
                        if List.isEmpty payload.blockers then
                            Err (UnresolvedBlockers payload.itemId)

                        else if isDisposed item.state then
                            Err (ItemNotEligible payload.itemId)

                        else
                            Ok
                                ( updateItem payload.itemId
                                    (\target ->
                                        { target
                                            | state = Blocked
                                            , blockers = appendUnique target.blockers payload.blockers
                                            -- AOF-01 (W3): a blocked item is not awaiting a
                                            -- host verdict, so the request identity is consumed.
                                            , pendingRequestRevision = Nothing
                                            , updatedRevision = m.revision + 1
                                        }
                                    )
                                    (clearActive payload.itemId m)
                                , NoEffect
                                )
                                |> Result.map (\( next, _ ) -> advance "block_item" next)
            )


{-| Resolve blockers by identity. A partial unblock leaves the item `Blocked`
with the remaining prerequisites explicit — never silently dropped.
-}
unblockItem : UnblockPayload -> Model -> Result Violation ( Model, Effect )
unblockItem payload model =
    requireActive model
        |> Result.andThen (requireRevision payload.expectRevision)
        |> Result.andThen
            (\m ->
                case findItem payload.itemId m of
                    Nothing ->
                        Err (UnknownItem payload.itemId)

                    Just item ->
                        if item.state /= Blocked then
                            Err (ItemNotEligible payload.itemId)

                        else
                            let
                                remaining =
                                    List.filter
                                        (\blocker -> not (List.member blocker payload.resolved))
                                        item.blockers
                            in
                            Ok
                                ( updateItem payload.itemId
                                    (\target ->
                                        { target
                                            | blockers = remaining
                                            -- AOF-01 (W3): an unblocked item is no longer
                                            -- awaiting a host verdict. This also conserves the
                                            -- invariant for an ALREADY-COMMITTED snapshot that
                                            -- carries a blocked item with a stale request
                                            -- identity (the durable record is never rewritten).
                                            , pendingRequestRevision = Nothing
                                            , state =
                                                if List.isEmpty remaining then
                                                    Pending

                                                else
                                                    Blocked
                                            , updatedRevision = m.revision + 1
                                        }
                                    )
                                    m
                                , NoEffect
                                )
                                |> Result.map (\( next, _ ) -> advance "unblock_item" next)
            )



-- ---------------------------------------------------------------------------
-- Verification (host authority only)
-- ---------------------------------------------------------------------------


{-| Request verification of an item's completion condition.

The request clears the active slot: the item is now waiting for the host, not
being executed. Nothing is verified by the request itself.

The request also binds the EXACT request identity (`pendingRequestRevision`) and
the item's authorized condition identity, and neither can be supplied by the
caller — both come from the committed model. A later receipt must match them.
-}
requestVerification : RequestVerificationPayload -> Model -> Result Violation ( Model, Effect )
requestVerification payload model =
    requireActive model
        |> Result.andThen (requireRevision payload.expectRevision)
        |> Result.andThen
            (\m ->
                case findItem payload.itemId m of
                    Nothing ->
                        Err (UnknownItem payload.itemId)

                    Just item ->
                        if not (mayRequestVerification m item) then
                            Err (ItemNotEligible payload.itemId)

                        else
                            Ok
                                ( updateItem payload.itemId
                                    (\target ->
                                        { target
                                            | state = AwaitingVerification
                                            , pendingRequestRevision = Just (m.revision + 1)
                                            , updatedRevision = m.revision + 1
                                        }
                                    )
                                    (clearActive payload.itemId m)
                                , NoEffect
                                )
                                |> Result.map (\( next, _ ) -> advance "request_verification" next)
            )


{-| Which states may issue a verification request.

`Decomposed` is eligible ONLY once every child has been dispositioned.
Resolving the children is exactly what makes the parent's ORIGINAL condition
verifiable again — and it never verifies the parent. Without this, a decomposed
non-root item has no legitimate path back to verification of its own condition.
-}
mayRequestVerification : Model -> WorkItem -> Bool
mayRequestVerification m item =
    if item.state == Pending || item.state == InProgress then
        True

    else if item.state == Verified && not (applicabilityApplies item) then
        -- ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-03 (DEV-03, W4):
        -- REQUALIFICATION IS A PRODUCTIVE RECOVERY PATH.
        --
        -- A settled obligation whose evidence no longer applies is NOT reopened:
        -- its state and receipts are history. But it must be able to ask for a
        -- NEW observation, otherwise the only truthful verdict the host could
        -- ever report ("your evidence is stale") would be a dead end. Admitting
        -- the request grants nothing: the item still has to pass a fresh,
        -- independently authorized execution before it counts again.
        True

    else if item.state == Decomposed then
        childrenResolved m item

    else
        False


{-| Consume a correlated host verification verdict.

This is the ONLY path to `Verified`. Three independent guards:

  1. the receipt source must be a host observation — a model assertion, a
     command exit status or a structural inference is refused outright;
  2. a receipt is admissible only against an item that requested verification;
  3. a receipt identity may not be replayed.

`unverified` and `unavailable` are recorded truthfully and leave the item
outstanding. A missing verifier is never replaced by a structural fallback.
-}
{-
Which OBSERVED EVIDENCE CLASS may dispose of THIS item's assurance class.

This is the kernel's single settlement policy, and it is the reason the host does
not need a second one. An executable-required obligation can only be disposed of
by an executed check; a host-observation obligation can only be disposed of by a
host observation of its authorized condition. A semantic obligation keeps the
incumbent behaviour (a host observation of a semantic claim is `unavailable`, and
the attestation path is the only way it settles).
-}
verificationSourceAdmissible : WorkItem -> VerificationSource -> Bool
verificationSourceAdmissible item source =
    case item.assuranceRequirement of
        RequireExecutableVerification ->
            source == VerifiedByExecutedCheck

        RequireHostVerification ->
            source == VerifiedByHostObservation

        AllowSemanticAttestation ->
            source == VerifiedByHostObservation


{-| ACT-CLINEMM-VE-BRQ-04-B — THE CRITERION / CROSS-KIND / RELATIVE-ADMISSION
GUARD.

A LEGACY receipt carries `AbsoluteCriterion` with no relative result or binding,
so this guard is a NO-OP for it: the incumbent executed-check / host-observation
/ semantic transitions are byte-for-byte unchanged.

For a `BaselineRelativeCriterion` obligation the receipt MUST carry:

  - an ELIGIBLE typed result (`pass` or `baseline_preserved`); `regression` and
    `indeterminate` are NON-creditable and refuse structurally;
  - a `verified` verdict (a relative credit is only ever a satisfied result);
  - a WELL-FORMED binding whose task/session/item/condition/request identity
    matches the COMMITTED obligation — a duplicated identity cannot disagree.

CRITERION IS ENFORCED INDEPENDENTLY OF ASSURANCE: the incumbent
`verificationSourceAdmissible` gate still runs afterwards and is never weakened
by a criterion change. Cross-kind receipts refuse in BOTH directions: a relative
result can never satisfy an absolute obligation, and a legacy absolute receipt
can never satisfy a relative obligation.
-}
criterionGuard : Model -> WorkItem -> ConsumeVerificationPayload -> Maybe Violation
criterionGuard m item payload =
    if payload.criterion /= item.criterion then
        Just (VerificationCriterionMismatch item.itemId)

    else
        case payload.criterion of
            AbsoluteCriterion ->
                if payload.relativeResult /= Nothing || payload.relativeBinding /= Nothing then
                    Just (RelativeReceiptIneligible item.itemId)

                else
                    Nothing

            BaselineRelativeCriterion ->
                case payload.relativeResult of
                    Nothing ->
                        Just (RelativeReceiptIneligible item.itemId)

                    Just result ->
                        if not (relativeResultEligible result) then
                            Just (RelativeReceiptIneligible item.itemId)

                        else if payload.verdict /= VerdictVerified then
                            Just (RelativeReceiptIneligible item.itemId)

                        else
                            case payload.relativeBinding of
                                Nothing ->
                                    Just (RelativeBindingInvalid item.itemId)

                                Just binding ->
                                    if not (relativeBindingWellFormed binding) then
                                        Just (RelativeBindingInvalid item.itemId)

                                    else if
                                        binding.taskId
                                            /= m.taskId
                                            || binding.sessionId
                                            /= m.sessionId
                                            || binding.itemId
                                            /= item.itemId
                                            || binding.conditionId
                                            /= item.conditionId
                                            || binding.requestRevision
                                            /= payload.requestRevision
                                    then
                                        Just (RelativeBindingInvalid item.itemId)

                                    else
                                        Nothing


consumeVerification : ConsumeVerificationPayload -> Model -> Result Violation ( Model, Effect )
consumeVerification payload model =
    requireActive model
        |> Result.andThen (requireRevision payload.expectRevision)
        |> Result.andThen
            (\m ->
                case findItem payload.itemId m of
                    Nothing ->
                        Err (UnknownItem payload.itemId)

                    Just item ->
                        if criterionGuard m item payload /= Nothing then
                            Err (Maybe.withDefault (RelativeReceiptIneligible payload.itemId) (criterionGuard m item payload))

                        else if not (verificationSourceAdmissible item payload.source) then
                            Err (VerificationNotFromHost (verificationSourceName payload.source))

                        else if item.state /= AwaitingVerification then
                            Err (VerificationWithoutRequest payload.itemId)

                        else if payload.conditionId /= item.conditionId then
                            -- The receipt answers a DIFFERENT condition than the
                            -- one this item is authorized against. Evidence that
                            -- resolves cannot substitute for the contract.
                            Err (VerificationConditionMismatch payload.itemId)

                        else if List.any (\receipt -> receipt.receiptId == payload.receiptId) item.receipts then
                            Err (DuplicateReceipt payload.receiptId)

                        else
                            case item.pendingRequestRevision of
                                Nothing ->
                                    Err (VerificationWithoutRequest payload.itemId)

                                Just requested ->
                                    if payload.requestRevision /= requested then
                                        -- A receipt issued against another
                                        -- verification request (older, newer, or
                                        -- someone else's) may not authorize this
                                        -- one.
                                        Err (VerificationRequestMismatch payload.itemId)

                                    else
                                        let
                                            receipt =
                                                { receiptId = payload.receiptId
                                                , itemId = payload.itemId
                                                , source = payload.source
                                                , verdict = payload.verdict
                                                , revision = m.revision + 1
                                                , conditionId = payload.conditionId
                                                , requestRevision = payload.requestRevision
                                                , criterion = payload.criterion
                                                , relativeResult = payload.relativeResult
                                                , relativeBinding = payload.relativeBinding
                                                }

                                            nextState =
                                                case payload.verdict of
                                                    VerdictVerified ->
                                                        Verified

                                                    VerdictUnverified ->
                                                        InProgress

                                                    VerdictUnavailable ->
                                                        AwaitingVerification
                                        in
                                        Ok
                                            ( updateItem payload.itemId
                                                (\target ->
                                                    { target
                                                        | state = nextState
                                                        , pendingRequestRevision =
                                                            if nextState == AwaitingVerification then
                                                                target.pendingRequestRevision

                                                            else
                                                                Nothing
                                                        , receipts = target.receipts ++ [ receipt ]
                                                        -- ACT-CLINEMM-DETERMINISTIC-
                                                        -- EXECUTION-VERIFICATION-03
                                                        -- (DEV-03, W4): A NEW
                                                        -- GENUINE PASS RESTORES
                                                        -- CURRENT APPLICABILITY.
                                                        -- Requalification is a
                                                        -- new settlement, not a
                                                        -- relabelled old one:
                                                        -- the receipt is fresh
                                                        -- and its identity is the
                                                        -- new one. A FAIL leaves
                                                        -- the item as it was.
                                                        , qualificationApplicability =
                                                            if payload.verdict == VerdictVerified then
                                                                Applicable

                                                            else
                                                                target.qualificationApplicability
                                                        , updatedRevision = m.revision + 1
                                                    }
                                                )
                                                m
                                            , NoEffect
                                            )
                                            |> Result.map (\( next, _ ) -> advance "consume_verification" next)
            )


{-| Consume an evidence-backed MODEL ATTESTATION for a semantic item.

This is the ONLY path to `Attested`, and every guard below is load-bearing:

  1. the effective `completionPolicy` must authorize semantic attestation — the
     HOST establishes it before model execution, and the model cannot grant it
     to itself;
  2. the item's own `assuranceRequirement` must be `AllowSemanticAttestation`:
     a host-verification requirement can NEVER be downgraded to an attestation;
  3. the item must be awaiting verification (it asked the host first), so
     attestation answers the SEMANTIC RESIDUE, never a skipped host check;
  4. the attested condition identity and the exact request identity must match
     the committed item;
  5. the bounded completion account must be non-empty;
  6. at least one evidence reference must be supplied and NONE may be
     unresolved. Evidence-reference resolution establishes reference validity,
     not semantic correctness — that is why the disposition is `Attested` and
     not `Verified`;
  7. an attestation identity may not be replayed.

Root attestation does NOT discharge unresolved children: children stay
outstanding, and `evaluateCompletion` keeps holding while any remain.
-}
attestCompletion : AttestPayload -> Model -> Result Violation ( Model, Effect )
attestCompletion payload model =
    requireActive model
        |> Result.andThen (requireRevision payload.expectRevision)
        |> Result.andThen
            (\m ->
                case findItem payload.itemId m of
                    Nothing ->
                        Err (UnknownItem payload.itemId)

                    Just item ->
                        if m.completionPolicy /= SemanticAttestationAuthorized then
                            Err (AttestationNotAuthorized payload.itemId)

                        else if item.assuranceRequirement /= AllowSemanticAttestation then
                            -- A machine-verifiable obligation cannot be answered
                            -- by a model attestation.
                            Err (HostVerificationRequired payload.itemId)

                        else if item.state /= AwaitingVerification then
                            Err (AttestationWithoutRequest payload.itemId)

                        else if payload.conditionId /= item.conditionId then
                            Err (AttestationConditionMismatch payload.itemId)

                        else if not (List.isEmpty payload.evidence.unresolved) then
                            Err (AttestationEvidenceUnresolved payload.itemId)

                        else if List.isEmpty (List.filter (\ref -> String.trim ref /= "") payload.evidence.resolved) then
                            Err (AttestationEvidenceUnresolved payload.itemId)

                        else if String.trim payload.account == "" then
                            Err (AttestationAccountRequired payload.itemId)

                        else if List.any (\attestation -> attestation.attestationId == payload.attestationId) item.attestations then
                            Err (DuplicateAttestation payload.attestationId)

                        else
                            case item.pendingRequestRevision of
                                Nothing ->
                                    Err (AttestationWithoutRequest payload.itemId)

                                Just requested ->
                                    if payload.requestRevision /= requested then
                                        Err (AttestationRequestMismatch payload.itemId)

                                    else
                                        let
                                            attestation =
                                                { attestationId = payload.attestationId
                                                , itemId = payload.itemId
                                                , conditionId = payload.conditionId
                                                , evidenceRefs = payload.evidence.resolved
                                                , account = payload.account
                                                , limitations = payload.limitations
                                                , requestRevision = payload.requestRevision
                                                , revision = m.revision + 1
                                                }
                                        in
                                        Ok
                                            ( updateItem payload.itemId
                                                (\target ->
                                                    { target
                                                        | state = Attested
                                                        , pendingRequestRevision = Nothing
                                                        , attestations = target.attestations ++ [ attestation ]
                                                        , evidenceRefs = appendUnique target.evidenceRefs payload.evidence.resolved
                                                        , updatedRevision = m.revision + 1
                                                    }
                                                )
                                                m
                                            , NoEffect
                                            )
                                            |> Result.map (\( next, _ ) -> advance "attest_completion" next)
            )



-- ---------------------------------------------------------------------------
-- Explicit withdrawal / termination
-- ---------------------------------------------------------------------------


{-| Withdraw an item explicitly. Removal always requires a reason, and a
verified item may not be withdrawn (verification is the stronger outcome).
-}
withdrawItem : WithdrawPayload -> Model -> Result Violation ( Model, Effect )
withdrawItem payload model =
    requireActive model
        |> Result.andThen (requireRevision payload.expectRevision)
        |> Result.andThen
            (\m ->
                case findItem payload.itemId m of
                    Nothing ->
                        Err (UnknownItem payload.itemId)

                    Just item ->
                        if String.trim payload.reason == "" then
                            Err (SilentDeletion payload.itemId)

                        else if item.state == Verified || item.state == Withdrawn then
                            Err (ItemNotEligible payload.itemId)

                        else
                            Ok
                                ( updateItem payload.itemId
                                    (\target ->
                                        { target
                                            | state = Withdrawn
                                            , withdrawalReason = Just payload.reason
                                            -- AOF-01 (W3): a withdrawn item will never receive a
                                            -- host verdict, so the request identity is consumed.
                                            , pendingRequestRevision = Nothing
                                            , updatedRevision = m.revision + 1
                                        }
                                    )
                                    (clearActive payload.itemId m)
                                , NoEffect
                                )
                                |> Result.map (\( next, _ ) -> advance "withdraw_item" next)
            )


{-| Terminate execution under existing authority.

Cancellation preserves EVERY item and its exact disposition: nothing is
satisfied and nothing is deleted, and the terminal reason is recorded. The
ledger then refuses further engineering transitions.
-}
cancel : CancelPayload -> Model -> Result Violation ( Model, Effect )
cancel payload model =
    requireActive model
        |> Result.andThen (requireRevision payload.expectRevision)
        |> Result.map
            (\m ->
                advance "cancel"
                    { m
                        | status = Terminal (DispositionCancelled payload.reason)
                        , activeItemId = Nothing
                        , suspended = False
                        , terminalReason = Just payload.reason
                    }
            )



-- ---------------------------------------------------------------------------
-- Completion authorization
-- ---------------------------------------------------------------------------


{-| Evaluate whether the parent may claim completion.

The answer consults the COMMITTED ledger state only:

  - awaiting-verification items hold the claim (verification is not implicit);
  - blocked items hold the claim;
  - any other outstanding mandatory item holds the claim;
  - all items dispositioned but the root obligation not host-verified holds the
    claim (`ParentCompletionConditionUnverified`): children never verify a
    parent, and an explicitly withdrawn root is a scope withdrawal, not
    completion.

Only when the root item is host-verified is completion authorized; the ledger is
then disposed terminally so its items remain inspectable.
-}
evaluateCompletion : Model -> Result Violation ( Model, Effect )
evaluateCompletion model =
    requireActive model
        |> Result.andThen
            (\m ->
                let
                    awaiting =
                        awaitingVerificationCount m

                    blocked =
                        blockedCount m

                    outstanding =
                        List.length (outstandingItems m)

                    remaining =
                        outstandingItems m

                    attestable =
                        List.length (List.filter (canBeAttested m) remaining)

                    rootDisposed =
                        case findItem "root" m of
                            Just root ->
                                -- A HOST-verified or MODEL-attested root
                                -- establishes the parent obligation. An
                                -- explicitly WITHDRAWN root does NOT: a scope
                                -- withdrawal is the opposite of completion.
                                root.state == Verified || root.state == Attested

                            Nothing ->
                                False
                in
                if awaiting > 0 then
                    Ok ( m, HoldParentCompletion "awaiting_verification" (ItemsAwaitingVerification awaiting) )

                else if blocked > 0 then
                    Ok ( m, HoldParentCompletion "blocked" (BlockedItems blocked) )

                else if attestable > 0 && attestable == outstanding then
                    -- Actionable hold: every remaining obligation is a SEMANTIC
                    -- one that the effective policy lets an evidence-backed
                    -- attestation answer. Telling the model to run a host
                    -- verifier that cannot establish semantic correctness would
                    -- be a demand for an unavailable mechanism.
                    Ok
                        ( m
                        , HoldParentCompletion "semantic_attestation_required"
                            (ItemsAwaitingSemanticAttestation attestable)
                        )

                else if outstanding > 0 then
                    Ok ( m, HoldParentCompletion "unfinished" (UnfinishedMandatoryItems outstanding) )

                else if not rootDisposed then
                    -- Unreachable while `outstanding` is zero, kept as an
                    -- explicit guard so "no root obligation" can never authorize
                    -- completion.
                    Ok ( m, HoldParentCompletion "parent_condition_unverified" ParentCompletionConditionUnverified )

                else if qualificationStatusFor m == QualificationUnproven then
                    -- ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-
                    -- CONSERVATION-01 (EQI-02): THE LOAD-BEARING HOLD.
                    --
                    -- Every obligation is settled, but the task's EXECUTABLE
                    -- qualification requirement — established by the HOST at task
                    -- admission, not by the model — has NOT been established. The
                    -- `completed` disposition may therefore not be authorized: a
                    -- settled ledger is not a QUALIFIED ledger.
                    --
                    -- This hold is about QUALIFICATION, not about LIFECYCLE. It does
                    -- not make the task un-terminable: the runtime's own truthful
                    -- non-qualified termination route (the completion-hold dead end)
                    -- remains available, and the terminal projection reports the
                    -- requirement as unproven rather than as satisfied.
                    Ok ( m, HoldParentCompletion "executable_qualification_unproven" ExecutableQualificationUnproven )

                else
                    let
                        ( advanced, _ ) =
                            advance "evaluate_completion"
                                { m | status = Terminal (DispositionCompleted "parent_completion_authorized") }
                    in
                    Ok ( advanced, AuthorizeParentCompletion advanced.revision )
            )



-- ---------------------------------------------------------------------------
-- Diagnostic names (stable strings for the host / tests)
-- ---------------------------------------------------------------------------


violationName : Violation -> String
violationName violation =
    case violation of
        UninitializedLedger ->
            "uninitialized_ledger"

        AlreadyInitialized ->
            "already_initialized"

        TerminalLedgerFrozen _ ->
            "terminal_ledger_frozen"

        StaleRevision _ _ ->
            "stale_revision"

        SessionMismatch _ _ ->
            "session_mismatch"

        UnknownItem _ ->
            "unknown_item"

        DuplicateItemId _ ->
            "duplicate_item_id"

        BreakdownTooLarge _ ->
            "breakdown_too_large"

        DuplicateActiveExecution _ ->
            "duplicate_active_execution"

        CyclicDependency _ ->
            "cyclic_dependency"

        SelfDependency _ ->
            "self_dependency"

        VerificationNotFromHost _ ->
            "verification_not_from_host"

        VerificationWithoutRequest _ ->
            "verification_without_request"

        CompletionFromChildrenOnly _ ->
            "completion_from_children_only"

        QuantumExpiryAsCompletion _ ->
            "quantum_expiry_as_completion"

        SilentDeletion _ ->
            "silent_deletion"

        ImplicitScopeExpansion _ ->
            "implicit_scope_expansion"

        ItemNotEligible _ ->
            "item_not_eligible"

        MissingParentAuthority ->
            "missing_parent_authority"

        EmptyObjective ->
            "empty_objective"

        UnresolvedBlockers _ ->
            "unresolved_blockers"

        DuplicateReceipt _ ->
            "duplicate_receipt"

        SnapshotSchemaUnsupported _ ->
            "snapshot_schema_unsupported"

        InactiveItemExecution _ ->
            "inactive_item_execution"

        VerificationConditionMismatch _ ->
            "verification_condition_mismatch"

        VerificationRequestMismatch _ ->
            "verification_request_mismatch"

        QuantumRoundBeforeSelection _ ->
            "quantum_round_without_identity"

        AttestationNotAuthorized _ ->
            "attestation_not_authorized"

        HostVerificationRequired _ ->
            "host_verification_required"

        AttestationWithoutRequest _ ->
            "attestation_without_request"

        AttestationConditionMismatch _ ->
            "attestation_condition_mismatch"

        AttestationRequestMismatch _ ->
            "attestation_request_mismatch"

        AttestationAccountRequired _ ->
            "attestation_account_required"

        AttestationEvidenceUnresolved _ ->
            "attestation_evidence_unresolved"

        DuplicateAttestation _ ->
            "duplicate_attestation"

        AssuranceRequirementNotAdmissible _ ->
            "assurance_requirement_not_admissible"

        VerificationCriterionMismatch _ ->
            "verification_criterion_mismatch"

        RelativeReceiptIneligible _ ->
            "relative_receipt_ineligible"

        RelativeBindingInvalid _ ->
            "relative_binding_invalid"

        RelativeCriterionNotAdmitted _ ->
            "relative_criterion_not_admitted"

        TaskMismatch _ _ ->
            "task_mismatch"

        RelativeAdmissionRequiresRelativeCriterion _ ->
            "relative_admission_requires_relative_criterion"


holdReasonName : HoldReason -> String
holdReasonName reason =
    case reason of
        UnfinishedMandatoryItems _ ->
            "unfinished_mandatory_items"

        ItemsAwaitingVerification _ ->
            "items_awaiting_verification"

        BlockedItems _ ->
            "blocked_items"

        ItemsAwaitingSemanticAttestation _ ->
            "items_awaiting_semantic_attestation"

        ParentCompletionConditionUnverified ->
            "parent_completion_condition_unverified"

        NoAuthorizedHostVerifier ->
            "no_authorized_host_verifier"

        -- ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
        -- (EQI-02)
        ExecutableQualificationUnproven ->
            "executable_qualification_unproven"


effectName : Effect -> String
effectName effect =
    case effect of
        PersistSnapshot _ _ ->
            "persist_snapshot"

        YieldToParent _ _ _ ->
            "yield_to_parent"

        AuthorizeParentCompletion _ ->
            "authorize_parent_completion"

        HoldParentCompletion _ _ ->
            "hold_parent_completion"

        RefuseTransition _ ->
            "refuse_transition"

        NoEffect ->
            "no_effect"

        -- ACT-CLINEMM-DEV-02A-C4-C1 (W3.5/F71): the side-effect-free capability
        -- declaration. It is NOT a transition and is named as such.
        DeclaredProtocolCapabilities _ ->
            "declared_protocol_capabilities"

