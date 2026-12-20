port module Harness exposing (main)

{-| C01 discriminator harness (disposable, synthetic).

Builds a model containing a BASELINE_RELATIVE item and an eligible PASS relative
receipt via the ACTUAL Transition kernel, then emits `encodeModel` JSON through
a port so the exact emitted (relative-shaped) snapshot bytes can be fed to an
older reader and to the current reader.

No production ingress is bypassed: this harness calls `Transition.apply`
directly (exactly like the structural kernel tests). It does NOT create live
authority and does NOT touch any user state.
-}

import Codec exposing (encodeModel)
import Domain exposing (..)
import Json.Decode as Decode
import Json.Encode as Encode exposing (Value)
import Transition


port out : Value -> Cmd msg


relativeSpec : ItemSpec
relativeSpec =
    { itemId = "i1"
    , parentItemId = Nothing
    , title = "work i1"
    , dependencies = []
    , verificationCondition = Just "condition for i1"
    , nextAction = Nothing
    , assuranceRequirement = RequireHostVerification
    , criterion = BaselineRelativeCriterion
    }


condId : String
condId =
    conditionIdFor (Just "condition for i1")


pendingRev : Model -> Int
pendingRev model =
    case findItem "i1" model of
        Just item ->
            Maybe.withDefault 0 item.pendingRequestRevision

        Nothing ->
            0


goodBinding : Model -> RelativeVerificationBinding
goodBinding model =
    { taskId = "task-1"
    , sessionId = "session-1"
    , itemId = "i1"
    , conditionId = condId
    , requestRevision = pendingRev model
    , candidateIdentity = "candidate:sha256:aaaa"
    , baselineIdentity = "baseline:sha256:bbbb"
    , comparisonEpoch = 1
    , policyRevision = "policy:1"
    , assuranceClass = "host_verification"
    }


buildModel : Model
buildModel =
    let
        initialized =
            Tuple.first
                (Transition.apply
                    (Initialize
                        { sessionId = "session-1"
                        , taskId = "task-1"
                        , objective = "brq04b-c1 c01 discriminator"
                        , completionCondition = Just "condition for root"
                        , roundLimit = 8
                        , items = [ relativeSpec ]
                        , completionPolicy = HostVerificationOnly
                        , rootAssurance = RequireHostVerification
                        , qualificationRequirement = NoExecutableQualificationRequired
                        }
                    )
                    emptyModel
                )

        selected =
            Tuple.first (Transition.apply (SelectItem { expectRevision = initialized.revision, itemId = "i1" }) initialized)

        awaiting =
            Tuple.first (Transition.apply (RequestVerification { expectRevision = selected.revision, itemId = "i1" }) selected)

        consumed =
            Tuple.first
                (Transition.apply
                    (ConsumeVerification
                        { expectRevision = awaiting.revision
                        , itemId = "i1"
                        , receiptId = "r-rel"
                        , source = VerifiedByHostObservation
                        , verdict = VerdictVerified
                        , conditionId = condId
                        , requestRevision = pendingRev awaiting
                        , criterion = BaselineRelativeCriterion
                        , relativeResult = Just RelativePass
                        , relativeBinding = Just (goodBinding awaiting)
                        }
                    )
                    awaiting
                )
    in
    consumed


main : Program () () ()
main =
    Platform.worker
        { init = \_ -> ( (), out (encodeModel buildModel) )
        , update = \_ m -> ( m, Cmd.none )
        , subscriptions = \_ -> Sub.none
        }
