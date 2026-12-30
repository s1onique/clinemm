module Domain exposing
    ( Lifecycle(..)
    , WorkFact(..)
    , Obligation(..)
    , ScopeFacts
    , Obligations
    , Verdict(..)
    , ReasonCode(..)
    , SuggestionCode(..)
    , EffectAdmission
    , Decision
    , Request
    , maxPromptChars
    , emptyFacts
    , emptyObligations
    , noEffects
    , allEffects
    )

{-| Pure data layer for the prompt-work-scope-admission Elm kernel
(ACT-CLINEMM-PAG-01-DETERMINISTIC-PROMPT-ADMISSION-01).

This kernel is the SINGLE authority for the deterministic-first
Prompt Admission Gate (PAG) that runs at fresh LOCAL task ingress,
before task replacement, TWL initialization/decomposition and host
verification-child injection.

The vocabulary is CLOSED. Adding a constructor is a breaking change
for the wire codec, the Dafny finite model and the frozen witness
roster. The kernel is a pure projection `Request -> Decision`; it has
no model, no clock, no I/O and no side effects.
-}


-- ---------------------------------------------------------------------------
-- Typed lifecycle context (supplied by the host at the real seam)
-- ---------------------------------------------------------------------------

{-| The lifecycle of the occurrence that submitted the prompt.

Only `FreshLocal` is a new ACT-like submission. Restore/rebuild/resume,
queued follow-ups, terminal wakes, automatic continuation and preexisting
committed ledger items are NOT reclassified as new ACTs: for every other
lifecycle the gate makes no decision and the incumbent path is preserved.
-}
type Lifecycle
    = FreshLocal
    | Restore
    | QueuedFollowUp
    | AutomaticContinuation
    | OtherLifecycle


{-| Closed vocabulary of descriptive work-scope facts.

  - `GitRefAlignment` — explicit ref-to-ref alignment/discard-only
    operation with a concrete Git postcondition and no intended
    product/proof changes.
  - `ReadOnlyRecon` — recognizable bounded read-only / mechanical
    operation, only for supported explicit forms.
  - `SourceChange` — explicit substantive target change.
  - `FormalOrExplicitQualification` — qualification stated as an
    independent task deliverable.
  - `Unclassified` — arbitrary prose or missing/unsupported evidence.
-}
type WorkFact
    = GitRefAlignment
    | ReadOnlyRecon
    | SourceChange
    | FormalOrExplicitQualification
    | Unclassified


{-| The affirmative obligations the prompt DECLARES.
-}
type Obligation
    = ObligationGitIdentity
    | ObligationTargetedExecCheck
    | ObligationBroadBuildCohort
    | ObligationFormalQualification
    | ObligationMandatoryLedgerDecomposition
    | ObligationUnknown


{-| Boolean encoding of the closed fact vocabulary.
-}
type alias ScopeFacts =
    { gitRefAlignment : Bool
    , readOnlyRecon : Bool
    , sourceChange : Bool
    , formalQualification : Bool
    , unclassified : Bool
    }


type alias Obligations =
    { gitIdentity : Bool
    , targetedExecCheck : Bool
    , broadBuildCohort : Bool
    , formalQualification : Bool
    , mandatoryLedgerDecomposition : Bool
    , unknown : Bool
    }


emptyFacts : ScopeFacts
emptyFacts =
    { gitRefAlignment = False
    , readOnlyRecon = False
    , sourceChange = False
    , formalQualification = False
    , unclassified = False
    }


emptyObligations : Obligations
emptyObligations =
    { gitIdentity = False
    , targetedExecCheck = False
    , broadBuildCohort = False
    , formalQualification = False
    , mandatoryLedgerDecomposition = False
    , unknown = False
    }


-- ---------------------------------------------------------------------------
-- Closed verdict vocabulary
-- ---------------------------------------------------------------------------

{-| The single authoritative discriminated result of the gate.
-}
type Verdict
    = AdmitIncumbent
    | AdmitAtomic
    | RejectOverscoped
    | RejectInvalidAct


{-| Stable bounded reason codes. No raw prompt text ever leaves the
kernel; the reason code is the whole explanation the host publishes.
-}
type ReasonCode
    = ReasonIncumbentUnstructured
    | ReasonIncumbentUnclassified
    | ReasonIncumbentSourceChange
    | ReasonIncumbentQualification
    | ReasonIncumbentLifecycleNotFreshLocal
    | ReasonAtomicGitRefAlignment
    | ReasonAtomicReadOnlyRecon
    | ReasonOverscopedFormalCampaign
    | ReasonOverscopedBroadBuildCohort
    | ReasonOverscopedMandatoryLedger
    | ReasonOverscopedUnknownObligation
    | ReasonInvalidMissingPurpose
    | ReasonInvalidMissingDeltaDeclaration
    | ReasonInvalidDuplicateField
    | ReasonInvalidConflictingDeclaration
    | ReasonInvalidUnknownField
    | ReasonInvalidInvalidDisposition
    | ReasonInvalidInputTooLarge
    | ReasonInvalidMalformedObligationRow


{-| Minimal bounded suggestion. The host renders it; the kernel never
emits a rewritten prompt and never auto-admits.
-}
type SuggestionCode
    = NoSuggestion
    | SuggestAlignmentOnlyOrSeparateQualification
    | SuggestCorrectActFields
    | SuggestShrinkInput


{-| What the gate ADMITS to proceed. Never a grant of authority.
-}
type alias EffectAdmission =
    { providerTurn : Bool
    , twlInitialization : Bool
    , commandExecution : Bool
    }


noEffects : EffectAdmission
noEffects =
    { providerTurn = False
    , twlInitialization = False
    , commandExecution = False
    }


allEffects : EffectAdmission
allEffects =
    { providerTurn = True
    , twlInitialization = True
    , commandExecution = True
    }


type alias Decision =
    { verdict : Verdict
    , reasonCode : ReasonCode
    , suggestionCode : SuggestionCode
    , structured : Bool
    , effects : EffectAdmission
    }


{-| The typed inbound request: exact prompt text, typed lifecycle
context and the host-owned occurrence identity.
-}
type alias Request =
    { occurrenceId : String
    , lifecycle : Lifecycle
    , prompt : String
    }


{-| Bounded scan over the prompt (CHARACTERS; Elm strings are UTF-16
code units). A structured ACT beyond this bound is refused as a bounded
input failure; ordinary prose beyond it is not reclassified.
-}
maxPromptChars : Int
maxPromptChars =
    65536
