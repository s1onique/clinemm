port module L2Witness exposing (main)

{-| ACT-CLINEMM-VTK-10-02 — L2 PURE-DECISION WITNESS (development-only).

Exercises the ACTUAL source-bound Elm eligibility declarations
(`Transition.eligibilityRefusal`, `Transition.isEligible`,
`Domain.unresolvedDependencies`) over the frozen 70-case census, from an
ISOLATED scratch copy: Domain.elm / Transition.elm / Codec.elm are copied
byte-identically, and ONLY the `exposing` header of the scratch Transition.elm
copy is amended to expose the closure declarations for this witness. No
production source, export or runtime is changed.

Output line format matches the L1 expected table:
    caseId|refusalConstructor|isEligible|unresolved(comma-joined)|OBSERVED
-}

import Domain exposing (..)
import Transition exposing (EligibilityRefusal(..), eligibilityRefusal, isEligible)

port out : String -> Cmd msg


type alias Case =
    { id : String
    , m : Model
    , item : WorkItem
    }


mk : String -> WorkState -> List String -> List String -> EvidenceApplicability -> WorkItem
mk id state deps blockers app =
    { itemId = id
    , parentItemId = Nothing
    , title = id
    , state = state
    , dependencies = deps
    , blockers = blockers
    , evidenceRefs = []
    , checkpoint = Nothing
    , nextAction = Nothing
    , verificationCondition = Nothing
    , conditionId = ""
    , pendingRequestRevision = Nothing
    , receipts = []
    , assuranceRequirement = RequireHostVerification
    -- ACT-CLINEMM-VTK-CQ-05-C6: the WorkItem record gained the additive
    -- `criterion` field (VE-BRQ-04-B). The eligibility closure NEVER reads it
    -- (the record projection excludes it and the mechanical projection check
    -- enforces that), so the witness supplies the incumbent absolute default.
    , criterion = AbsoluteCriterion
    , attestations = []
    , childItemIds = []
    , withdrawalReason = Nothing
    , yieldCount = 0
    , chargedRoundIds = []
    , createdRevision = 0
    , updatedRevision = 0
    , expiryCount = 0
    , renewalCount = 0
    , renewalPending = False
    , qualificationApplicability = app
    }


model : Bool -> List WorkItem -> Model
model suspended items =
    { emptyModel | suspended = suspended, items = items }


states : List WorkState
states =
    [ Pending
    , InProgress
    , Blocked
    , AwaitingVerification
    , Verified
    , Attested
    , Decomposed
    , Withdrawn
    ]


stateLabel : WorkState -> String
stateLabel s =
    case s of
        Pending ->
            "Pending"

        InProgress ->
            "InProgress"

        Blocked ->
            "Blocked"

        AwaitingVerification ->
            "AwaitingVerification"

        Verified ->
            "Verified"

        Attested ->
            "Attested"

        Decomposed ->
            "Decomposed"

        Withdrawn ->
            "Withdrawn"


refusalLabel : Maybe EligibilityRefusal -> String
refusalLabel r =
    case r of
        Nothing ->
            "Nothing"

        Just RefusedSuspended ->
            "RefusedSuspended"

        Just RefusedClosedState ->
            "RefusedClosedState"

        Just RefusedBlocked ->
            "RefusedBlocked"

        Just RefusedDependency ->
            "RefusedDependency"


-- S.* (not suspended) and U.* (suspended): every source WorkState.

stateCases : Bool -> List Case
stateCases suspended =
    List.map
        (\s ->
            { id = (if suspended then "U." else "S.") ++ stateLabel s
            , m = model suspended [ mk "a" s [] [] Applicable ]
            , item = mk "a" s [] [] Applicable
            }
        )
        states


-- D.* — dependency resolution by state x applicability.

depCases : List Case
depCases =
    List.concatMap
        (\s ->
            [ { id = "D." ++ stateLabel s ++ ".Applicable"
              , m = model False [ mk "a" Pending [ "b" ] [] Applicable, mk "b" s [] [] Applicable ]
              , item = mk "a" Pending [ "b" ] [] Applicable
              }
            , { id = "D." ++ stateLabel s ++ ".NotApplicable"
              , m = model False [ mk "a" Pending [ "b" ] [] Applicable, mk "b" s [] [] (NotApplicable "r") ]
              , item = mk "a" Pending [ "b" ] [] Applicable
              }
            ]
        )
        states


-- B.* — blocker semantics and blocker/dependency precedence overlaps.

bCases : List Case
bCases =
    [ { id = "B.blocked.nonempty"
      , m = model False [ mk "a" Blocked [] [ "w" ] Applicable ]
      , item = mk "a" Blocked [] [ "w" ] Applicable
      }
    , { id = "B.pending.nonempty"
      , m = model False [ mk "a" Pending [] [ "w" ] Applicable ]
      , item = mk "a" Pending [] [ "w" ] Applicable
      }
    , { id = "B.closed.nonempty"
      , m = model False [ mk "a" Verified [] [ "w" ] Applicable ]
      , item = mk "a" Verified [] [ "w" ] Applicable
      }
    , { id = "B.blocked.nonempty.dep"
      , m = model False [ mk "a" Blocked [ "b" ] [ "w" ] Applicable, mk "b" Verified [] [] Applicable ]
      , item = mk "a" Blocked [ "b" ] [ "w" ] Applicable
      }
    , { id = "B.blocked.empty.dep"
      , m = model False [ mk "a" Blocked [ "b" ] [] Applicable, mk "b" Verified [] [] Applicable ]
      , item = mk "a" Blocked [ "b" ] [] Applicable
      }
    , { id = "B.blocked.nonempty.missingdep"
      , m = model False [ mk "a" Blocked [ "missing" ] [ "w" ] Applicable ]
      , item = mk "a" Blocked [ "missing" ] [ "w" ] Applicable
      }
    ]


-- T.* — two distinct referenced identities / multiple dependency collections.

tCases : List Case
tCases =
    [ { id = "T.two.resolved"
      , m = model False [ mk "a" Pending [ "b", "c" ] [] Applicable, mk "b" Verified [] [] Applicable, mk "c" Attested [] [] Applicable ]
      , item = mk "a" Pending [ "b", "c" ] [] Applicable
      }
    , { id = "T.two.first_unresolved"
      , m = model False [ mk "a" Pending [ "b", "c" ] [] Applicable, mk "b" Pending [] [] Applicable, mk "c" Verified [] [] Applicable ]
      , item = mk "a" Pending [ "b", "c" ] [] Applicable
      }
    , { id = "T.two.second_unresolved"
      , m = model False [ mk "a" Pending [ "b", "c" ] [] Applicable, mk "b" Verified [] [] Applicable, mk "c" Decomposed [] [] Applicable ]
      , item = mk "a" Pending [ "b", "c" ] [] Applicable
      }
    , { id = "T.two.both_unresolved"
      , m = model False [ mk "a" Pending [ "b", "c" ] [] Applicable, mk "b" Pending [] [] Applicable, mk "c" Decomposed [] [] Applicable ]
      , item = mk "a" Pending [ "b", "c" ] [] Applicable
      }
    , { id = "T.two.both_unresolved.reversed"
      , m = model False [ mk "a" Pending [ "b", "c" ] [] Applicable, mk "b" Pending [] [] Applicable, mk "c" Decomposed [] [] Applicable ]
      , item = mk "a" Pending [ "c", "b" ] [] Applicable
      }
    , { id = "T.two.second_inapplicable"
      , m = model False [ mk "a" Pending [ "b", "c" ] [] Applicable, mk "b" Verified [] [] Applicable, mk "c" Verified [] [] (NotApplicable "r") ]
      , item = mk "a" Pending [ "b", "c" ] [] Applicable
      }
    , { id = "T.two.first_inapplicable"
      , m = model False [ mk "a" Pending [ "b", "c" ] [] Applicable, mk "b" Verified [] [] (NotApplicable "r"), mk "c" Verified [] [] Applicable ]
      , item = mk "a" Pending [ "b", "c" ] [] Applicable
      }
    ]


-- E.* — duplicate-edge and reorder controls (decision invariant; output ordered).

eCases : List Case
eCases =
    [ { id = "E.dup.one"
      , m = model False [ mk "a" Pending [ "b" ] [] Applicable, mk "b" Verified [] [] Applicable ]
      , item = mk "a" Pending [ "b" ] [] Applicable
      }
    , { id = "E.dup.two"
      , m = model False [ mk "a" Pending [ "b" ] [] Applicable, mk "b" Verified [] [] Applicable ]
      , item = mk "a" Pending [ "b", "b" ] [] Applicable
      }
    , { id = "E.dup.three"
      , m = model False [ mk "a" Pending [ "b" ] [] Applicable, mk "b" Verified [] [] Applicable ]
      , item = mk "a" Pending [ "b", "b", "b" ] [] Applicable
      }
    , { id = "E.dup.unresolved.two"
      , m = model False [ mk "a" Pending [ "b" ] [] Applicable, mk "b" Pending [] [] Applicable ]
      , item = mk "a" Pending [ "b", "b" ] [] Applicable
      }
    , { id = "E.dup.mixed"
      , m = model False [ mk "a" Pending [ "b" ] [] Applicable, mk "b" Verified [] [] Applicable, mk "c" Pending [] [] Applicable ]
      , item = mk "a" Pending [ "b", "c", "b" ] [] Applicable
      }
    , { id = "E.reorder.equivalent.first"
      , m = model False [ mk "a" Pending [ "b" ] [] Applicable, mk "b" Attested [] [] Applicable, mk "c" Withdrawn [] [] Applicable ]
      , item = mk "a" Pending [ "b", "c", "b", "c" ] [] Applicable
      }
    , { id = "E.reorder.equivalent.second"
      , m = model False [ mk "a" Pending [ "b" ] [] Applicable, mk "b" Attested [] [] Applicable, mk "c" Withdrawn [] [] Applicable ]
      , item = mk "a" Pending [ "c", "b" ] [] Applicable
      }
    ]


-- X.* — refusal precedence overlaps (suspension, closed state, blockers, deps).

xCases : List Case
xCases =
    [ { id = "X.susp.blocked.dep"
      , m = model True [ mk "a" Blocked [ "missing" ] [ "w" ] Applicable ]
      , item = mk "a" Blocked [ "missing" ] [ "w" ] Applicable
      }
    , { id = "X.susp.closed.dep"
      , m = model True [ mk "a" Verified [ "missing" ] [ "w" ] Applicable ]
      , item = mk "a" Verified [ "missing" ] [ "w" ] Applicable
      }
    , { id = "X.closed.dep"
      , m = model False [ mk "a" Verified [ "missing" ] [] Applicable ]
      , item = mk "a" Verified [ "missing" ] [] Applicable
      }
    , { id = "X.pending.blockers.dep"
      , m = model False [ mk "a" Pending [ "missing" ] [ "w" ] Applicable ]
      , item = mk "a" Pending [ "missing" ] [ "w" ] Applicable
      }
    , { id = "X.inprogress.dep"
      , m = model False [ mk "a" InProgress [ "missing" ] [] Applicable ]
      , item = mk "a" InProgress [ "missing" ] [] Applicable
      }
    , { id = "X.awaiting.dep"
      , m = model False [ mk "a" AwaitingVerification [ "missing" ] [] Applicable ]
      , item = mk "a" AwaitingVerification [ "missing" ] [] Applicable
      }
    , { id = "X.attested.dep"
      , m = model False [ mk "a" Attested [ "missing" ] [] Applicable ]
      , item = mk "a" Attested [ "missing" ] [] Applicable
      }
    ]


-- M.* — missing dependency references (D-KERNEL defensive branch).

mCases : List Case
mCases =
    [ { id = "M.single"
      , m = model False [ mk "a" Pending [ "missing" ] [] Applicable ]
      , item = mk "a" Pending [ "missing" ] [] Applicable
      }
    , { id = "M.two.one_missing"
      , m = model False [ mk "a" Pending [ "b", "missing" ] [] Applicable, mk "b" Verified [] [] Applicable ]
      , item = mk "a" Pending [ "b", "missing" ] [] Applicable
      }
    , { id = "M.dup.missing"
      , m = model False [ mk "a" Pending [ "missing", "missing" ] [] Applicable ]
      , item = mk "a" Pending [ "missing", "missing" ] [] Applicable
      }
    ]


-- I.* — identity integrity (duplicate ids: FIRST match wins; candidate absence).

iCases : List Case
iCases =
    [ { id = "I.dup_id.first_pending"
      , m = model False [ mk "a" Pending [ "b" ] [] Applicable, mk "b" Pending [] [] Applicable, mk "b" Verified [] [] Applicable ]
      , item = mk "a" Pending [ "b" ] [] Applicable
      }
    , { id = "I.dup_id.first_verified"
      , m = model False [ mk "a" Pending [ "b" ] [] Applicable, mk "b" Verified [] [] Applicable, mk "b" Pending [] [] Applicable ]
      , item = mk "a" Pending [ "b" ] [] Applicable
      }
    , { id = "I.dup_id.first_inapplicable"
      , m = model False [ mk "a" Pending [ "b" ] [] Applicable, mk "b" Verified [] [] (NotApplicable "r"), mk "b" Verified [] [] Applicable ]
      , item = mk "a" Pending [ "b" ] [] Applicable
      }
    , { id = "I.candidate_absent"
      , m = model False [ mk "b" Verified [] [] Applicable ]
      , item = mk "a" Pending [ "b" ] [] Applicable
      }
    ]


-- C.* — irrelevant-state conservation controls.

cCases : List Case
cCases =
    [ { id = "C.base"
      , m = model False [ mk "a" Pending [ "b" ] [] Applicable, mk "b" Verified [] [] Applicable ]
      , item = mk "a" Pending [ "b" ] [] Applicable
      }
    , { id = "C.extra_unrelated"
      , m = model False [ mk "a" Pending [ "b" ] [] Applicable, mk "b" Verified [] [] Applicable, mk "x" Decomposed [] [] Applicable, mk "y" Blocked [ "missing" ] [ "w" ] (NotApplicable "r") ]
      , item = mk "a" Pending [ "b" ] [] Applicable
      }
    , { id = "C.candidate_id_irrelevant"
      , m = model False [ mk "a" Pending [ "b" ] [] Applicable, mk "b" Verified [] [] Applicable ]
      , item = mk "zzz" Pending [ "b" ] [] Applicable
      }
    , { id = "C.candidate_applicability_irrelevant"
      , m = model False [ mk "a" Pending [ "b" ] [] Applicable, mk "b" Verified [] [] Applicable ]
      , item = mk "a" Pending [ "b" ] [] (NotApplicable "r")
      }
    ]


allCases : List Case
allCases =
    stateCases False
        ++ stateCases True
        ++ bCases
        ++ depCases
        ++ tCases
        ++ eCases
        ++ xCases
        ++ mCases
        ++ iCases
        ++ cCases


renderCase : Case -> String
renderCase c =
    let
        refusal =
            eligibilityRefusal c.m c.item

        eligible =
            isEligible c.m c.item

        unresolved =
            unresolvedDependencies c.m c.item.dependencies
    in
    c.id
        ++ "|"
        ++ refusalLabel refusal
        ++ "|"
        ++ (if eligible then "true" else "false")
        ++ "|"
        ++ String.join "," unresolved
        ++ "|OBSERVED"


main : Program () () ()
main =
    Platform.worker
        { init =
            \_ ->
                ( ()
                , out
                    (String.join "\n" (List.map renderCase allCases)
                        ++ "\nL2_TOTAL="
                        ++ String.fromInt (List.length allCases)
                    )
                )
        , update = \_ m -> ( m, Cmd.none )
        , subscriptions = \_ -> Sub.none
        }
