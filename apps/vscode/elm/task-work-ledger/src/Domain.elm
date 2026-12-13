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
    , AssuranceRequirement(..)
    , CompletionPolicy(..)
    , QualificationRequirement(..)
    , QualificationStatus(..)
    -- ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03,
    -- W3): the CONDITION-BOUND qualification evidence and its host-to-kernel
    -- transition payload.
    , QualificationEvidence
    , RecordQualificationEvidencePayload
    , InvalidateQualificationEvidencePayload
    , Attestation
    , AttestEvidence
    , ConditionalApplicability
    , ConditionalApplicabilityCondition(..)
    , SettleConditionalPayload
    , conditionalApplicabilityConditionName
    , conditionalSettlementStateFor
    , ConditionalSettlementState(..)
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
    , AttestPayload
    , CancelPayload
    , RoundPayload
    , schemaVersion
    , maxBreakdownFanout
    , emptyModel
    , initialQuantumLimit
    , workStateName
    , verdictName
    , verificationSourceName
    , assuranceRequirementName
    , completionPolicyName
    , qualificationRequirementName
    , qualificationStatusName
    , qualificationStatusFor
    , terminalDispositionName
    , quantumDispositionName
    , transitionIdFor
    , findItem
    , itemExists
    , isDispositioned
    , isOutstanding
    , hasTerminalDisposition
    , canBeAttested
    , outstandingItems
    , verifiedCount
    , attestedCount
    , withdrawnCount
    , decomposedCount
    , blockedCount
    , awaitingVerificationCount
    , mandatoryOutstanding
    , activeObjective
    , workItemCount
    , dependenciesSatisfied
    , unresolvedDependencies
    , wouldCreateCycle
    , reachableFrom
    , descendantIds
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

v3 (ACT-CLINEMM-R2-TWL-SEMANTIC-COMPLETION-AND-LIFECYCLE-01) separates
ENGINEERING DISPOSITION from EVIDENCE ASSURANCE:

  - the ledger carries an explicit `completionPolicy` that the HOST establishes
    before model execution, and the model can never grant itself;
  - every item carries an `assuranceRequirement` decided when it enters the
    ledger (default `RequireHostVerification`);
  - a `semantic_attestation` item is answered by an evidence-backed model
    attestation only when the effective policy authorizes it.

A v1 snapshot is refused. A v2 snapshot is upgraded DETERMINISTICALLY: every v2
item becomes `RequireHostVerification` with no attestations and the ledger
becomes `HostVerificationOnly`, so an existing host-verification requirement is
never silently converted into a semantic attestation.
-}
schemaVersion : Int
schemaVersion =
    3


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
    | Attested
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

        Attested ->
            "attested"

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


{-| How an item's completion is ALLOWED to be established.

This is the assurance class of a condition, decided by the HOST when the item
enters the ledger:

  - `RequireHostVerification` — only a correlated host observation may dispose of
    the item. This is the default and cannot be downgraded by any transition;
  - `AllowSemanticAttestation` — the condition is semantic (no host predicate can
    establish it), so an evidence-backed MODEL ATTESTATION may dispose of it, and
    only while the ledger's effective `completionPolicy` authorizes attestation.

A model attestation is a truthful, bounded account. It is never labelled
host-verified, and it never substitutes for an unmet machine-verifiable
condition.
-}
type AssuranceRequirement
    = RequireHostVerification
    | AllowSemanticAttestation


assuranceRequirementName : AssuranceRequirement -> String
assuranceRequirementName requirement =
    case requirement of
        RequireHostVerification ->
            "host_verification"

        AllowSemanticAttestation ->
            "semantic_attestation"


{-| The EFFECTIVE completion policy of the ledger, established by the HOST before
model execution. The model cannot grant itself either value: no operation accepts
a policy argument, and the policy is only ever read from the committed snapshot.
-}
type CompletionPolicy
    = HostVerificationOnly
    | SemanticAttestationAuthorized


completionPolicyName : CompletionPolicy -> String
completionPolicyName policy =
    case policy of
        HostVerificationOnly ->
            "host_verification_only"

        SemanticAttestationAuthorized ->
            "semantic_attestation_authorized"


{-| ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
(EQI-02): the TASK-LEVEL EXECUTABLE-QUALIFICATION REQUIREMENT.

This is a SEPARATE proposition from `CompletionPolicy` and from every item's
`AssuranceRequirement`:

  - `CompletionPolicy` says WHICH assurance classes may settle an obligation;
  - `AssuranceRequirement` says how ONE obligation may be disposed of;
  - `QualificationRequirement` says whether the TASK as a whole must be
    qualified by EXECUTED BEHAVIOUR, independently of how any individual
    obligation was settled.

The defect this represents is UPSTREAM of verification. A task whose
instructions demand executable qualification had no runtime representation of
that demand, so the MODEL could discharge it by choosing a weaker
`verificationCondition` for its obligations (e.g. the prose token `semantic`),
settle them by attestation, and drive the ledger to its `completed` terminal
disposition with no executable qualification ever established.

The authority is HOST-OWNED:

  - it is established at task admission, before any model turn;
  - NO operation accepts it, so the model can neither grant nor revoke it;
  - it is TASK-BOUND and travels with the durable snapshot, so it survives
    persistence and restoration.

`Legacy` is the DEFAULT: a task that does not explicitly require executable
qualification behaves exactly as before, and no global default changes.
-}
type QualificationRequirement
    = NoExecutableQualificationRequired
    | ExecutableQualificationRequired


qualificationRequirementName : QualificationRequirement -> String
qualificationRequirementName requirement =
    case requirement of
        NoExecutableQualificationRequired ->
            "none"

        ExecutableQualificationRequired ->
            "executable_qualification_required"


{-| Whether the task's EXECUTABLE qualification requirement has been ESTABLISHED.

This is the CONSUMER of applicable evidence, not a replacement for the
existing receipt model: a `verified` / `unverified` / `unavailable` receipt
keeps its own meaning, and artifact-presence verification is never executable
behavioural qualification.

The states are:

  - `NotRequired`      — the task does not require executable qualification;
  - `Unproven`         — it does require it, and no applicable executable
                         evidence has established it;
  - `Satisfied`        — applicable trusted executable evidence established it.

A `Failed` state is deliberately NOT provided: today there is no executable
evidence producer at all, so "failed" could only ever be a fabricated claim.
Its absence keeps the terminal authority honest until such a producer exists.
-}
type QualificationStatus
    = QualificationNotRequired
    | QualificationUnproven
    | QualificationSatisfied


{-| ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03, W3).

THE QUALIFICATION EVIDENCE — the HOST-OWNED record of ONE trusted executable
observation.

This is the kernel's record of a CONDITION-BOUND result: it names the
predicate that was evaluated, the immutable digest of that predicate's
definition, the subject the observation applied to, the invocation that
produced it and the producer that observed it.

It is NOT a model claim. The model has no operation that creates one; the
HOST creates it only after it has observed a real execution, and only when
every applicability condition holds.
-}
type alias QualificationEvidence =
    { predicateId : String
    , predicateDefinitionDigest : String
    , subjectDigest : String
    , oracleDigest : String
    , invocationId : String
    , producerIdentity : String
    , outcome : String
    }


{-| The host-to-kernel transition payload.

`expectRevision` makes the transition CONCURRENCY-SAFE: a stale observation
is refused rather than applied to a model it does not describe.

`evidence` is the CONDITION-BOUND observation the HOST observed.
-}
type alias RecordQualificationEvidencePayload =
    { expectRevision : Int
    , evidence : QualificationEvidence
    }


{-| ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1 (EQI-03-C1,
W1): THE HOST-TO-KERNEL INVALIDATION PAYLOAD.

Revoking a qualification credit is a HOST decision, not a model claim: the
host observes that the recorded evidence no longer applies to the subject
that is actually under evaluation, and it tells the kernel that the credit is
gone.

It is deliberately NOT reachable through any model-facing operation, exactly
like `RecordQualificationEvidence`: a model turn can neither grant nor
revoke qualification.

`expectRevision` makes it CONCURRENCY-SAFE: a stale invalidation is refused
rather than applied to a model it does not describe.
-}
type alias InvalidateQualificationEvidencePayload =
    { expectRevision : Int
    , reason : String
    }


qualificationStatusName : QualificationStatus -> String
qualificationStatusName status =
    case status of
        QualificationNotRequired ->
            "not_required"

        QualificationUnproven ->
            "unproven"

        QualificationSatisfied ->
            "satisfied"


{-| One durable model attestation: the bounded completion account for an item, in
the engineering revision it was made against.

It records the exact `conditionId` (the original AUTHORIZED condition), the
evidence references the HOST resolved, and the material limitations the model
declared. It never records a host or an operator authority, because it is
neither.
-}
type alias Attestation =
    { attestationId : String
    , itemId : String
    , conditionId : String
    , evidenceRefs : List String
    , account : String
    , limitations : List String
    , requestRevision : Int
    , revision : Int
    }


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
    , assuranceRequirement : AssuranceRequirement
    , attestations : List Attestation
    , childItemIds : List String
    , withdrawalReason : Maybe String
    , yieldCount : Int
    , chargedRoundIds : List String
    , createdRevision : Int
    , updatedRevision : Int
    -- ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01: the allocation-boundary
    -- accounting. `expiryCount` counts the COMMITTED quantum expirations of
    -- this item's allocations; `renewalCount` counts the committed
    -- same-item renewals that followed them; `renewalPending` is the durable
    -- marker that an allocation of THIS item ended in expiry and has not yet
    -- been re-selected. An explicit yield never arms it.
    , expiryCount : Int
    , renewalCount : Int
    , renewalPending : Bool
    -- ACT-CLINEMM-AUTOMATIC-CONDITIONAL-OBLIGATION-SETTLEMENT-01 (ACOS-01,
    -- W2): the IMMUTABLE conditional-applicability declaration, set at CREATION
    -- and never mutated by any transition. `Nothing` means a MANDATORY
    -- obligation, which the automatic settlement path can never touch.
    , conditionalOn : Maybe ConditionalApplicability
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
    , assuranceRequirement : AssuranceRequirement
    -- ACT-CLINEMM-AUTOMATIC-CONDITIONAL-OBLIGATION-SETTLEMENT-01 (ACOS-01,
    -- W2): conditionality is DECLARED here, at creation. It is the single
    -- machine-readable distinction between a mandatory obligation and a
    -- conditional one, and it is never inferred from a title, a condition
    -- string or any naming convention.
    , conditionalOn : Maybe ConditionalApplicability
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
    | AttestCompletion AttestPayload
    | DecomposeItem DecomposePayload
    | WithdrawItem WithdrawPayload
    | RecordRound RoundPayload
    | Suspend
    | Resume
    | EvaluateCompletion
    | Cancel CancelPayload
    -- ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03,
    -- W3): the HOST-to-KERNEL transition that records a CONDITION-BOUND
    -- executable qualification observation. There is deliberately NO
    -- model-facing operation that maps to it: the model-facing tool surface
    -- (ledger-tool.ts) exposes no such operation, so a model turn can neither
    -- create nor alter qualification evidence.
    | RecordQualificationEvidence RecordQualificationEvidencePayload
    -- ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1 (EQI-03-C1,
    -- W1): the HOST-to-KERNEL transition that REVOKES a qualification credit
    -- whose applicability has been lost. Like `RecordQualificationEvidence`,
    -- there is deliberately NO model-facing operation that maps to it.
    | InvalidateQualificationEvidence InvalidateQualificationEvidencePayload
    -- ACT-CLINEMM-AUTOMATIC-CONDITIONAL-OBLIGATION-SETTLEMENT-01 (ACOS-01,
    -- W3): THE AUTOMATIC CONDITIONAL SETTLEMENT TRANSITION.
    --
    -- It is a PURE kernel decision computed from committed state (the item's
    -- immutable applicability declaration and the prerequisite's committed host
    -- receipts). It needs no model invocation and no operator confirmation, and
    -- it withdraws ONLY an explicitly conditional obligation whose trigger was
    -- conclusively not established — never mandatory work.
    | SettleConditional SettleConditionalPayload


type alias InitPayload =
    { sessionId : String
    , taskId : String
    , objective : String
    , completionCondition : Maybe String
    , roundLimit : Int
    , items : List ItemSpec
    , completionPolicy : CompletionPolicy
    , rootAssurance : AssuranceRequirement
    -- ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
    -- (EQI-02): the HOST-OWNED task-level executable-qualification requirement.
    -- Established at task admission, before any model turn; no operation
    -- accepts it, so the model can neither grant nor revoke it.
    , qualificationRequirement : QualificationRequirement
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


{-| The model's ATTESTATION PROPOSAL for one semantic item.

Everything here is a proposal. The HOST supplies the trusted inputs:

  - `evidenceRefs` — the references the HOST resolved (reference validity);
  - `unresolvedEvidenceRefs` — the references the HOST could NOT resolve. Their
    presence makes the attestation inadmissible, so a model cannot claim support
    from evidence that does not resolve;
  - `conditionId` — the item's authorized condition identity, checked by the
    kernel against committed state.

There is no policy field and no authority field: the model cannot grant itself
either.
-}
type alias AttestEvidence =
    { resolved : List String
    , unresolved : List String
    }


type alias AttestPayload =
    { expectRevision : Int
    , itemId : String
    , attestationId : String
    , conditionId : String
    , requestRevision : Int
    , account : String
    , evidence : AttestEvidence
    , limitations : List String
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


{-| ACT-CLINEMM-AUTOMATIC-CONDITIONAL-OBLIGATION-SETTLEMENT-01 (ACOS-01, W2/W3).

THE MACHINE-READABLE CONDITIONAL APPLICABILITY CONTRACT.

An obligation that MUST be committed before its applicability is known carries
`conditionalOn = Just prerequisiteItemId`. That is the ONLY way conditionality
enters the ledger: it is declared on the item SPEC at CREATION, it is immutable
thereafter, and no operation can add, remove or relax it. A model therefore
cannot retrospectively downgrade a mandatory obligation, and no free-text title,
account, prompt or naming convention is ever consulted.

`ConditionalApplicabilityCondition` names the ACCEPTED TRIGGERING OUTCOME — the
authoritative host outcome that decides applicability. It is a closed sum, so
the authority is a machine value, never prose.

Settlement reads the PREREQUISITE's COMMITTED receipts:

  - a host observation with verdict `verified`  => APPLICABLE (the conditional
    work is real work and stays outstanding);
  - a host observation with verdict `unverified` => CONCLUSIVELY INAPPLICABLE
    (the authorized bounded experiment did NOT establish the trigger, so the
    conditional obligation is withdrawn through the existing withdrawal
    semantics — conserving its condition, checkpoint, evidence and receipts);
  - `unavailable`, no receipt, or a prerequisite that is not dispositioned =>
    UNCERTAIN: nothing is withdrawn and the obligation stays outstanding.

`NOT_REPRODUCED` is an authoritative result of a bounded experiment; it is NOT
a universal claim of absence, and it never authorizes production repair. Nothing
here interprets stagnation, execution denial or budget exhaustion as proof of
inapplicability.
-}
type alias ConditionalApplicability =
    { prerequisiteItemId : String
    , condition : ConditionalApplicabilityCondition
    }


{-| The closed set of accepted triggering outcomes. `TriggerReproduced` means
the conditional work applies when the prerequisite's authorized experiment
POSITIVELY established the trigger and does not apply when the experiment
conclusively failed to establish it.
-}
type ConditionalApplicabilityCondition
    = TriggerReproduced


conditionalApplicabilityConditionName : ConditionalApplicabilityCondition -> String
conditionalApplicabilityConditionName condition =
    case condition of
        TriggerReproduced ->
            "reproduced"


{-| The SETTLEMENT DECISION for one conditional obligation, computed purely from
committed state. `NotConditional` is returned for every ordinary obligation, so
the automatic path can never touch mandatory work.
-}
type ConditionalSettlementState
    = NotConditional
    | Applicable
    | ConclusivelyInapplicable
    | Uncertain


{-| THE PURE SETTLEMENT PROJECTION.

This is the whole applicability mechanism. It consults ONLY committed state:
the item's own immutable `conditionalOn` declaration and the prerequisite's
committed receipts. It performs no inference of its own and needs no model turn.
-}
conditionalSettlementStateFor : Model -> WorkItem -> ConditionalSettlementState
conditionalSettlementStateFor model item =
    case item.conditionalOn of
        Nothing ->
            NotConditional

        Just applicability ->
            case findItem applicability.prerequisiteItemId model of
                Nothing ->
                    -- The prerequisite is not a real committed obligation, so
                    -- applicability cannot be established. Preserve uncertainty.
                    Uncertain

                Just prerequisite ->
                    case applicability.condition of
                        TriggerReproduced ->
                            reproducedTriggerState prerequisite


{-| Resolve `TriggerReproduced` from the prerequisite's COMMITTED receipts.

Only a HOST observation carries outcome authority: `AssertedByModel`,
`InferredFromCommandExit` and `InferredFromStructure` are never treated as an
authoritative reproduction result, because none of them is an executable
observation and none of them is trusted.

The most recent host observation decides. Absence of one is UNCERTAIN, which
preserves the obligation exactly as it stands.
-}
reproducedTriggerState : WorkItem -> ConditionalSettlementState
reproducedTriggerState prerequisite =
    case
        List.filter (\receipt -> receipt.source == VerifiedByHostObservation) prerequisite.receipts
            |> List.sortBy .revision
            |> List.reverse
            |> List.head
    of
        Nothing ->
            Uncertain

        Just receipt ->
            case receipt.verdict of
                VerdictVerified ->
                    Applicable

                VerdictUnverified ->
                    ConclusivelyInapplicable

                VerdictUnavailable ->
                    Uncertain


{-| The host-to-kernel settlement request. `expectRevision` makes it
concurrency-safe: a stale settlement is refused rather than applied to a model
it does not describe, so duplicate or foreign processing cannot alias.
-}
type alias SettleConditionalPayload =
    { expectRevision : Int
    , itemId : String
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
    | ItemsAwaitingSemanticAttestation Int
    | ParentCompletionConditionUnverified
    | NoAuthorizedHostVerifier
    -- ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
    -- (EQI-02): the task's EXECUTABLE qualification requirement has not been
    -- established, so a QUALIFIED success may not be authorized.
    --
    -- This hold is about QUALIFICATION, not about lifecycle: it does NOT prevent
    -- the task from TERMINATING. It prevents the `completed` disposition from
    -- being read as a qualified success, and the runtime's own truthful
    -- non-qualified termination route remains available.
    | ExecutableQualificationUnproven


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
    | AttestationNotAuthorized String
    | HostVerificationRequired String
    | AttestationWithoutRequest String
    | AttestationConditionMismatch String
    | AttestationRequestMismatch String
    | AttestationAccountRequired String
    | AttestationEvidenceUnresolved String
    | DuplicateAttestation String
    -- ACT-CLINEMM-AUTOMATIC-CONDITIONAL-OBLIGATION-SETTLEMENT-01 (ACOS-01, W3):
    -- the automatic conditional path was asked to settle an obligation that was
    -- not declared conditional at creation. It is refused, so no mandatory
    -- obligation can ever be withdrawn by automatic settlement.
    | MandatoryObligationNotConditional String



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
    , completionPolicy : CompletionPolicy
    -- ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
    -- (EQI-02): the host-owned task-level executable-qualification
    -- requirement. It is TASK-BOUND: it travels with the durable snapshot, so
    -- it survives persistence and restoration, and a restored session can
    -- never silently fall back to `NoExecutableQualificationRequired`.
    , qualificationRequirement : QualificationRequirement
    -- ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03,
    -- W3): the CONDITION-BOUND qualification EVIDENCE the HOST recorded.
    --
    -- It is `Nothing` until the host records an APPLICABLE trusted passing
    -- observation. It is NOT a model claim: no model-facing operation creates
    -- it, and it travels with the durable snapshot so a restoration keeps the
    -- record of what was proven — while the CONSUMER still revalidates the
    -- applicability before granting credit.
    , qualificationEvidence : Maybe QualificationEvidence
    -- ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1 (EQI-03-C1,
    -- W1): THE CURRENT QUALIFICATION AUTHORITY.
    --
    -- `qualificationEvidence` is the HISTORICAL RECORD: what the host observed
    -- at some point. It is NOT authority. The predecessor derived
    -- `QualificationSatisfied` directly from the restored record's outcome,
    -- so a persisted (or fabricated) passing record became current authority
    -- after a restoration, with no fresh execution.
    --
    -- `qualificationAuthority` is the CURRENT authority: it is `Just` only
    -- while the host's OWN in-process observation is still applicable to the
    -- subject under evaluation. It is:
    --
    --   - `Nothing` for a restored ledger (a restoration carries history, not
    --     authority — a fresh authorized verification is required);
    --   - `Nothing` for a ledger that never observed anything;
    --   - `Just` only after the host recorded an APPLICABLE trusted passing
    --     observation in THIS process;
    --   - `Nothing` again as soon as the host revokes it.
    --
    -- The two are deliberately separate: history survives, authority does not.
    , qualificationAuthority : Maybe QualificationEvidence
    -- ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
    -- -CORRECTION-01 (W1): the QUALIFICATION COVERAGE marker.
    --
    -- `qualificationRequirement` alone cannot distinguish a GENUINE HISTORICAL
    -- snapshot (written before this ACT, so it never carried the field) from a
    -- NEW snapshot whose authority field was REMOVED. `schemaVersion` cannot
    -- help either: it was already 3 before this ACT, so both cases are v3.
    --
    -- This marker is the trusted discriminator, on the incumbent
    -- allocation-telemetry COVERAGE-FLAG pattern: a snapshot that CARRIES the
    -- marker declares that it belongs to the qualification-aware schema, so its
    -- authority field MUST be present and recognised; a snapshot that LACKS the
    -- marker is a genuine historical legacy snapshot and keeps its original
    -- behaviour.
    --
    -- A missing authority field on a marker-carrying snapshot is therefore a
    -- CORRUPTED qualification-bearing session, and it is refused — never
    -- silently downgraded to legacy.
    , qualificationCoverage : Bool
    -- ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01: the allocation-boundary
    -- accounting. `allocationTracking` says the ledger maintains the
    -- allocation-boundary counters at all; `allocationHistoryComplete` says
    -- the counters are COMPLETE from the ledger's initialization. A ledger
    -- restored from a snapshot written before the counters existed decodes
    -- both as `False`: its history is UNKNOWN, never a fabricated zero.
    , allocationTracking : Bool
    , allocationHistoryComplete : Bool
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
    , completionPolicy = HostVerificationOnly
    -- ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
    -- (EQI-02): the DEFAULT is LEGACY. A task that does not explicitly require
    -- executable qualification is not qualified by anything, and no global
    -- default behaviour changes.
    , qualificationRequirement = NoExecutableQualificationRequired
    -- ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03,
    -- W3): NO evidence until the host records an applicable trusted passing
    -- observation.
    , qualificationEvidence = Nothing
    -- ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1 (EQI-03-C1,
    -- W1): NO current authority until the host records an applicable trusted
    -- passing observation IN THIS PROCESS.
    , qualificationAuthority = Nothing
    -- ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
    -- -CORRECTION-01 (W1): the coverage marker is FALSE for the empty model.
    -- It becomes TRUE at initialization, and a restored snapshot carries the
    -- value it was written with.
    , qualificationCoverage = False
    , allocationTracking = False
    , allocationHistoryComplete = False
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


{-| An item is dispositioned only by an explicit terminal engineering outcome:

  - `Verified`     — a correlated HOST observation established the condition;
  - `Attested`     — an evidence-backed MODEL attestation established a semantic
                     condition under an authorizing policy (never host-verified);
  - `Withdrawn`    — the scope was explicitly withdrawn with a reason.

Absence is never a disposition (S3, S10).
-}
isDispositioned : WorkItem -> Bool
isDispositioned item =
    hasTerminalDisposition item.state


{-| The terminal-disposition predicate over a work state, so every consumer
(dependencies, children, outstanding work) agrees on exactly the same set.
-}
hasTerminalDisposition : WorkState -> Bool
hasTerminalDisposition state =
    state == Verified || state == Attested || state == Withdrawn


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


{-| How many items were disposed of by a MODEL ATTESTATION. Kept separate from
`verifiedCount` on purpose: attested work is not host-verified work.
-}
attestedCount : Model -> Int
attestedCount model =
    List.length (List.filter (\item -> item.state == Attested) model.items)


{-| True when `item` may be disposed of by a semantic attestation under the
ledger's EFFECTIVE policy. Used only to make completion holds actionable.
-}
canBeAttested : Model -> WorkItem -> Bool
canBeAttested model item =
    model.completionPolicy
        == SemanticAttestationAuthorized
        && item.assuranceRequirement
        == AllowSemanticAttestation
        && not (isDispositioned item)


{-| ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
(EQI-02): the AUTHORITATIVE qualification status of the task.

This is the CONSUMER of applicable evidence, and it is deliberately SEPARATE
from the settlement counters:

  - `verifiedCount` counts obligations settled by a host observation;
  - `attestedCount` counts obligations settled by a model attestation;
  - this answers a DIFFERENT question — whether the TASK's executable
    qualification requirement has been established.

A semantic attestation settles an OBLIGATION. It never establishes an
executable qualification requirement, and an artifact-presence verification
(`artifact_exists` / `artifact_structure`) is never executable behavioural
qualification either.

Today no trusted executable evidence producer exists, so a task that requires
executable qualification is ALWAYS `QualificationUnproven` until such a
producer is implemented (EQI-03). That is the HONEST state: the absence of a
producer must not be reported as a satisfied requirement, and it must not be
reported as a failed one either.
-}
qualificationStatusFor : Model -> QualificationStatus
qualificationStatusFor model =
    case model.qualificationRequirement of
        NoExecutableQualificationRequired ->
            QualificationNotRequired

        ExecutableQualificationRequired ->
            -- ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1
            -- (EQI-03-C1, W1): THE REQUIREMENT IS SATISFIED BY CURRENT
            -- AUTHORITY, NOT BY HISTORY.
            --
            -- The predecessor derived `QualificationSatisfied` from
            -- `model.qualificationEvidence`, which is the HISTORICAL RECORD.
            -- Because that record is persisted and restored verbatim, a
            -- restored — or fabricated — passing record became current
            -- authority with no fresh execution (F02).
            --
            -- The corrected decision reads `model.qualificationAuthority`:
            -- the host's OWN in-process observation, which is present only
            -- while it remains applicable and is `Nothing` for a restored
            -- ledger.
            --
            -- So:
            --   - a MISSING authority is UNPROVEN;
            --   - a recorded authority whose outcome is not "pass" is
            --     UNPROVEN;
            --   - only a CURRENT, applicable trusted passing observation can
            --     satisfy the requirement.
            --
            -- The historical record is still CONSERVED — it simply no longer
            -- grants authority.
            case model.qualificationAuthority of
                Just authority ->
                    if authority.outcome == "pass" then
                        QualificationSatisfied

                    else
                        QualificationUnproven

                Nothing ->
                    QualificationUnproven


{-| How many items were explicitly WITHDRAWN. A withdrawal is a truthful
terminal disposition, but it is NOT a successful settlement, so it is
counted separately from `verifiedCount`/`attestedCount`.
-}
withdrawnCount : Model -> Int
withdrawnCount model =
    List.length (List.filter (\item -> item.state == Withdrawn) model.items)


{-| How many items were DECOMPOSED into children. A decomposed parent stays
outstanding (`outstandingItems`), so this is the count of containers, not of
dispositions.
-}
decomposedCount : Model -> Int
decomposedCount model =
    List.length (List.filter (\item -> item.state == Decomposed) model.items)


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
                    hasTerminalDisposition item.state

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
                    not (hasTerminalDisposition item.state)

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


{-| Every committed DESCENDANT of `itemId` — the transitive closure over the
`childItemIds` edges the breakdown transition itself maintains.

This is the decomposition graph, walked with the same bounded frontier algorithm
`reachableFrom` uses for the dependency graph: a visit list guards termination on
any graph, including one a restored snapshot made inconsistent.

The distinction matters. `itemId`'s DIRECT children are only the first level of
the decomposition it committed, and a level is not an ownership boundary: a
direct child that is itself a decomposed container cannot take the quantum,
while a grandchild of that same decomposition can. Reading only direct children
therefore asks "can my immediate children execute?" when the question is "can
any of the work I scoped execute?".
-}
descendantIds : String -> Model -> List String
descendantIds itemId model =
    let
        childrenOf next =
            case findItem next model of
                Just item ->
                    item.childItemIds

                Nothing ->
                    []

        step acc frontier =
            case frontier of
                [] ->
                    acc

                next :: rest ->
                    if List.member next acc then
                        step acc rest

                    else
                        step (acc ++ [ next ])
                            (rest
                                ++ List.filter
                                    (\childId -> not (List.member childId acc))
                                    (childrenOf next)
                            )
    in
    step [] (childrenOf itemId)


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
                    hasTerminalDisposition child.state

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

