module Policy exposing (decide)

{-| Pure, total decision kernel for the ALM-03 Learn decision contract.

ACT-CLINEMM-ALM-03-TOTAL-ELM-LEARN-DECISION-KERNEL-AND-ZERO-APPROVAL-EXECUTION-01.

Precedence (highest first), exhaustive over `ParserCategory` and over the
shadow kind:

  P0  malformed facts                    -> Refuse InvalidPlan
  P1  shadow ALLOW / DENY               -> Ordinary (ordinary path conserved)
  P2  Learn not selected                 -> Ordinary (OFF conserved)
  P3  stale owner                        -> Refuse StaleOwner
  P4  revoked consent / generation drift -> Refuse RevokedConsent
  P5  hard DENY                          -> Refuse HardDeny
  P6  explicit prohibition               -> Refuse ExplicitProhibition
  P7  invalid plan reference             -> Refuse InvalidPlan
  P8  parser category Invalid            -> Reformulate (bounded) | Refuse InvalidRequest
  P9  unsupported route                  -> Refuse UnsupportedRoute
  P10 backend unavailable                -> Refuse BackendUnavailable
  P11 envelope unbound                   -> Refuse EnvelopeUnbound
  P12 authority not independently held   -> Reformulate (bounded) | Refuse AuthorityNotEstablished
  P13 reservation not successfully held  -> Refuse EvidenceNotReserved
  P14 otherwise                          -> Execute planRef shadow

THERE IS NO ASK BRANCH. The function is total: every declared typed category
has a decision, and no path can construct an approval request.
-}

import Domain exposing (..)


decide : Facts -> LearnDecision
decide facts =
    if not (factsIsExpected facts) then
        Refuse InvalidPlan facts.shadow

    else if facts.shadow.kind /= ShadowAsk then
        Ordinary

    else if not facts.mode.learnSelected then
        Ordinary

    else if not facts.identity.ownerCurrent then
        Refuse StaleOwner facts.shadow

    else if (not facts.identity.consentCurrent) || (facts.identity.occurrenceGeneration /= facts.identity.currentGeneration) then
        Refuse RevokedConsent facts.shadow

    else if facts.route.hardDeny then
        Refuse HardDeny facts.shadow

    else if facts.route.explicitProhibition then
        Refuse ExplicitProhibition facts.shadow

    else if not facts.route.planValid then
        Refuse InvalidPlan facts.shadow

    else
        case facts.parserCategory of
            Invalid ->
                reformulateOrRefuse facts InvalidRequest

            _ ->
                if not facts.route.supportedRoute then
                    Refuse UnsupportedRoute facts.shadow

                else if not facts.route.backendAvailable then
                    Refuse BackendUnavailable facts.shadow

                else if not facts.mode.bindingReady then
                    Refuse EnvelopeUnbound facts.shadow

                else if not facts.route.independentAuthority then
                    reformulateOrRefuse facts AuthorityNotEstablished

                else if facts.evidence.reservationState /= Reserved then
                    Refuse EvidenceNotReserved facts.shadow

                else
                    Execute facts.route.planRef facts.shadow


reformulateOrRefuse : Facts -> RefusalReason -> LearnDecision
reformulateOrRefuse facts reason =
    if facts.retry.reformulationEligible && not facts.retry.reformulationAttempted then
        Reformulate (reformulationMessage reason) facts.shadow

    else
        Refuse reason facts.shadow


reformulationMessage : RefusalReason -> String
reformulationMessage reason =
    case reason of
        InvalidRequest ->
            "The request could not be parsed as a well-formed supported operation. Nothing was executed. Re-issue it as a well-formed, single, exact operation; the reformulation budget for this purpose is one attempt."

        AuthorityNotEstablished ->
            "No independently established, currently enforceable authority boundary covers this operation, so it was not executed and no approval card was raised. Narrow the request to an already-authorized exact operation (for example a single command inside the authorized workspace) within the reformulation budget of one attempt."

        _ ->
            "This request was not executed and no approval card was raised."
