module Domain exposing
    ( PauseCause(..)
    , HoldReason(..)
    , PauseIntegrityFault(..)
    , PauseDiagnosis(..)
    , AppliedEvidence
    , Facts
    , EvidenceState(..)
    , TerminalOutcome(..)
    , Lifecycle(..)
    , LifecycleEffect(..)
    , LifecycleFacts
    , LifecycleDecision
    )

{-| ACT-CLINEMM-OPD-02 — Pure data layer for the pause-authority Elm kernel.

This module holds ONLY closed types. It imports nothing from `Policy` or
`Codec`. The vocabulary is FROZEN by the ACT.

WHY THIS KERNEL EXISTS
----------------------
Seven production writers can commit the `resumable` phase, and the runtime
can APPLY a stop under a closed set of (origin, authority, reason) tuples.
The predecessor TS taxonomy (`@shared/pause-reason`) recognised two writer
identities and three applied-stop tuples; every other reachable producer
degraded to the generic `unavailable` phrase on BOTH operator surfaces.

This kernel is the EXHAUSTIVE classification authority over those facts. It
returns a TOTAL diagnosis:

  - `Caused cause`                    — a specific, closed cause
  - `RestoredLegacyInterruptedTask`   — genuine older history with no cause
  - `DiagnosisIntegrityFault fault`   — a specific data-integrity failure

There is NO generic `unknown`/`unavailable` constructor: a valid producer can
never select one, and a malformed input must name its fault.
-}


{-| Why the resumable phase was committed.

The closed cause taxonomy. Adding a constructor is a deliberate act; the
`Policy.decide` case expression is exhaustive, so a new constructor breaks
the build until it is classified.
-}
type PauseCause
    = OperatorInterruption
    | ModeSwitch
    | ContainmentHold
    | CompletionBarrierHold HoldReason
    | StagnationRecoveryExhausted
    | StagnationReconnaissanceExhausted
    | StagnationRecoveryUndelivered
    | BoundedRecoveryExhausted
    | ObservationCapacityExhausted
    | CompletionHoldDeadEnd
    | TwlControlPlaneBoundExhausted
    | TwlWorkPlaneAdmissionDenied
    | OperatorCancellation


{-| The canonical completion-barrier hold reason the COMMITTING route asserted.

Mirrors the coordinator's own `c10HoldReason` closed vocabulary — the hold is
never folded into one anonymous bucket.
-}
type HoldReason
    = HoldSuppressOriginatingCompletion
    | HoldUnresolvedContainmentFailure
    | HoldOwnerStillRunning
    | HoldHeldObligation
    | HoldOutstandingAutonomousWork
    | HoldNone
    | HoldUnrecognized


{-| The specific data-integrity fault of a malformed/adverse input.

These are NOT stop causes. They say the diagnosis could not be established,
and each names HOW. None of them authorises a resume.
-}
type PauseIntegrityFault
    = MissingExpectedOccurrence
    | NoMatchingAppliedTerminal
    | AmbiguousAppliedTerminal
    | UnrecognizedProducerToken
    | PublicationIdentityMismatch
    | KernelExecutionFailure


{-| The closed, total diagnosis of one committed `resumable` publication. -}
type PauseDiagnosis
    = Caused PauseCause
    | RestoredLegacyInterruptedTask
    | DiagnosisIntegrityFault PauseIntegrityFault


{-| The applied-stop evidence the host acquired for the EXACT expected
occurrence. Every field is a closed-vocabulary token or absent.
-}
type alias AppliedEvidence =
    { terminalStatus : Maybe String
    , terminalOutcome : Maybe String
    , abortOrigin : Maybe String
    , stopAuthority : Maybe String
    , stopReason : Maybe String
    }


{-| What the identity-bound evidence acquisition produced.

  - `EvidenceIdentityMissing` — the accepted transition supplied no expected
    occurrence, so no evidence can be bound.
  - `EvidenceNone`            — no retained record for that exact occurrence.
  - `EvidenceAmbiguous`       — two retained records claim that occurrence.
  - `EvidenceUnique evidence` — exactly one record for that occurrence.
-}
type EvidenceState
    = EvidenceIdentityMissing
    | EvidenceNone
    | EvidenceAmbiguous
    | EvidenceUnique AppliedEvidence


{-| The complete normalized input of the kernel.

`writerId` is the COMMITTED writer identity (a closed TS union member).
`expectedOccurrence` is the execution occurrence the ACCEPTED transition
supplied INDEPENDENTLY. `holdReason` is the canonical hold reason the
committing route asserted, when there is one.
-}
type alias Facts =
    { writerId : String
    , expectedOccurrence : Maybe String
    , holdReason : Maybe String
    , evidence : EvidenceState
    }


{-| ACT-CLINEMM-OPD-03-C4 (I01/I10 C4 refinement) — the CLOSED terminal outcome.

Terminal is NOT synonymous with success: there is NO success constructor here.
Success remains owned by the incumbent completion authority (TWL attestation,
verification, qualification freshness, owner-scope and completion-authority
gates), never by this decision.

`TerminalInternalExecutionError` is the honest non-success outcome of an
accepted owner whose recovery authority is exhausted or cannot be established.
`TerminalBlocked` names an applied, attributed completion dead end with no
eligible continuation.
-}
type TerminalOutcome
    = TerminalBlocked String
    | TerminalInternalExecutionError String


{-| ACT-CLINEMM-OPD-03-C4 — the CLOSED lifecycle the compiled authority owns.

`LifecycleActionablePause` is ONLY constructible from an independently
actionable cause; a diagnosis fault, an exhausted budget, a missing result or a
hold reason alone cannot reach it. `LifecycleRecovering` is the bounded
autonomous state (no operator action offered); `LifecycleFinalizing` is the
ordered nonterminal state while an authorized continuation consumes an owned
result.
-}
type Lifecycle
    = LifecycleRecovering
    | LifecycleFinalizing
    | LifecycleActionablePause PauseCause
    | LifecycleTerminal TerminalOutcome


{-| ACT-CLINEMM-OPD-03-C4 — the EXPLICIT permitted effect of one decision.

TypeScript validates correlation/shape/current authority, durably commits the
admitted state and executes EXACTLY the permitted effect (or a fail-closed
technical envelope). It can reject an effect; it cannot create authority or
choose a competing lifecycle disposition.
-}
type LifecycleEffect
    = EffectFailClosed
    | EffectNoOp
    | EffectAdmitReconciliation
    | EffectHoldFinalization
    | EffectAdmitActionablePause PauseCause
    | EffectPublishTerminal TerminalOutcome


{-| The INDEPENDENTLY PRODUCED host facts the lifecycle decision needs.

Neither field is a precomputed disposition: `heldOwnerResultConsumable` is the
incumbent host fact "an owned terminal result is retained and consumable by an
authorized continuation now"; `ownerStillActive` is the incumbent liveness fact
that the accepted owner is still executing. Both come from real host
authorities, never from diagnostics.
-}
type alias LifecycleFacts =
    { heldOwnerResultConsumable : Bool
    , ownerStillActive : Bool
    , reconciliationAvailable : Bool
    }


{-| The complete closed lifecycle decision: state AND permitted effect. -}
type alias LifecycleDecision =
    { lifecycle : Lifecycle
    , effect : LifecycleEffect
    }
