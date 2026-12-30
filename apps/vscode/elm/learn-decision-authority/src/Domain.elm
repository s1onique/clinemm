module Domain exposing
    ( EvidenceFacts
    , Facts
    , IdentityFacts
    , LearnDecision(..)
    , ModeFacts
    , ParserCategory(..)
    , RefusalReason(..)
    , ReservationState(..)
    , RetryFacts
    , RouteFacts
    , ShadowKind(..)
    , ShadowVerdict
    , factsIsExpected
    , refusalReasonTag
    )

{-| Pure data layer for the ALM-03 learn-decision-authority kernel.

ACT-CLINEMM-ALM-03-TOTAL-ELM-LEARN-DECISION-KERNEL-AND-ZERO-APPROVAL-EXECUTION-01.

The kernel owns the EFFECTIVE Learn decision. It is a total pure
projection `Facts -> LearnDecision` over host-owned facts.

The closed `LearnDecision` sum deliberately has NO `Ask` and NO
`PendingApproval` constructor: interaction under Learn is
unrepresentable, not merely discouraged.
-}

-- ---------------------------------------------------------------------------
-- Closed enums
-- ---------------------------------------------------------------------------


{-| The production parser/classifier's TOTAL result boundary. Every input the
incumbent classifier can produce lands in exactly one of these four
categories. This is a boundary vocabulary; the kernel does NOT re-parse and
does NOT claim parser semantics.
-}
type ParserCategory
    = Structured
    | Opaque
    | Invalid
    | Unavailable


-- ---------------------------------------------------------------------------
-- Shadow (ordinary) verdict — preserved verbatim, never rewritten
-- ---------------------------------------------------------------------------


type ShadowKind
    = ShadowAllow
    | ShadowAsk
    | ShadowDeny


type alias ShadowVerdict =
    { kind : ShadowKind
    , source : String
    , reason : String
    , refusalClasses : List String
    }


{-| Evidence reservation state. Admission requires a successfully reserved
record; a failed or absent reservation is an explicit refusal, never an
unrecorded execution.
-}
type ReservationState
    = Reserved
    | ReservationFailed
    | ReservationAbsent


{-| Closed refusal vocabulary. Every refusal is a typed, non-interactive
reason; none of them is an approval request.
-}
type RefusalReason
    = StaleOwner
    | RevokedConsent
    | HardDeny
    | ExplicitProhibition
    | InvalidPlan
    | UnsupportedRoute
    | BackendUnavailable
    | EnvelopeUnbound
    | InvalidRequest
    | AuthorityNotEstablished
    | EvidenceNotReserved


refusalReasonTag : RefusalReason -> String
refusalReasonTag reason =
    case reason of
        StaleOwner ->
            "stale_owner"

        RevokedConsent ->
            "revoked_consent"

        HardDeny ->
            "hard_deny"

        ExplicitProhibition ->
            "explicit_prohibition"

        InvalidPlan ->
            "invalid_plan"

        UnsupportedRoute ->
            "unsupported_route"

        BackendUnavailable ->
            "backend_unavailable"

        EnvelopeUnbound ->
            "envelope_unbound"

        InvalidRequest ->
            "invalid_request"

        AuthorityNotEstablished ->
            "authority_not_established"

        EvidenceNotReserved ->
            "evidence_not_reserved"


{-| The total, closed decision.

  - `Ordinary` — Learn is not selected for this occurrence, or the ordinary
    verdict is ALLOW/DENY. The incumbent ordinary path is conserved
    byte-identically. This is NOT an ask: it delegates, it does not prompt.

  - `Execute planRef shadow` — independently authorized and enforceable exact
    plan; the shadow verdict is carried verbatim for recording.

  - `Refuse reason shadow` — typed non-interactive refusal.

  - `Reformulate message shadow` — bounded, actionable, non-interactive
    reformulation (at most one per unresolved purpose).
-}
type LearnDecision
    = Execute String ShadowVerdict
    | Refuse RefusalReason ShadowVerdict
    | Reformulate String ShadowVerdict
    | Ordinary


{-| Host-owned facts the decision boundary projects into the kernel. Every
field is REQUIRED at the wire boundary: there are no truthy defaults and no
arbitrary JSON tool arguments can assert authority or consent.
-}
type alias ModeFacts =
    { learnSelected : Bool
    , bindingReady : Bool
    }


type alias IdentityFacts =
    { ownerCurrent : Bool
    , consentCurrent : Bool
    , occurrenceGeneration : Int
    , currentGeneration : Int
    }


type alias RouteFacts =
    { planValid : Bool
    , planRef : String
    , hardDeny : Bool
    , explicitProhibition : Bool
    , supportedRoute : Bool
    , backendAvailable : Bool
    , independentAuthority : Bool
    }


type alias EvidenceFacts =
    { reservationState : ReservationState }


type alias RetryFacts =
    { reformulationAttempted : Bool
    , reformulationEligible : Bool
    }


type alias Facts =
    { mode : ModeFacts
    , identity : IdentityFacts
    , route : RouteFacts
    , parserCategory : ParserCategory
    , shadow : ShadowVerdict
    , evidence : EvidenceFacts
    , retry : RetryFacts
    }


{-| Boundary well-formedness. A `planRef` is required for an executable
plan; generations must be non-negative. This is a defense-in-depth check
that runs BEFORE `Policy.decide`.
-}
factsIsExpected : Facts -> Bool
factsIsExpected facts =
    facts.identity.occurrenceGeneration >= 0
        && facts.identity.currentGeneration >= 0
        && (facts.mode.learnSelected == False || String.length facts.route.planRef > 0)
