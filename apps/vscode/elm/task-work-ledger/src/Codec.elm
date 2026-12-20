module Codec exposing
    ( decoder
    , encodeModel
    , modelDecoder
    , encodeEffect
    , encodeProjection
    , violationLabel
    , assuranceVocabulary
    , admissionVocabulary
    )

{-| Wire codec for the Task Work Ledger kernel.

ACT-CLINEMM-R2-TASK-WORK-LEDGER-ELM01.

Two JSON surfaces:

  - **inbound** (`decoder`) — one tagged operation per message. An unknown tag
    is a decode error, which the host treats as a closed failure, never as a
    silent no-op;
  - **outbound** (`encodeModel`, `encodeEffect`, `encodeProjection`) — the
    canonical snapshot, the predicted effect, and a bounded operator
    projection.

`modelDecoder` is the persistence-restore surface. It is strictly versioned by
the snapshot's own `schemaVersion` field; a snapshot that does not decode is a
closed failure on the host side.
-}

import Domain exposing (..)
import Json.Decode as Decode exposing (Decoder)
import Json.Encode as Encode exposing (Value)



-- ---------------------------------------------------------------------------
-- Encode helpers
-- ---------------------------------------------------------------------------


encodeMaybe : (a -> Value) -> Maybe a -> Value
encodeMaybe encoder maybe =
    case maybe of
        Just value ->
            encoder value

        Nothing ->
            Encode.null


encodeStringList : List String -> Value
encodeStringList values =
    Encode.list Encode.string values


encodeState : WorkState -> Value
encodeState state =
    Encode.string (workStateName state)


encodeVerdict : Verdict -> Value
encodeVerdict verdict =
    Encode.string (verdictName verdict)


encodeSource : VerificationSource -> Value
encodeSource source =
    Encode.string (verificationSourceName source)


-- ACT-CLINEMM-VE-BRQ-04-B: the verification CRITERION and the typed relative
-- result/binding. A legacy receipt/obligation carries `absolute` with no
-- relative result/binding; these encoders are additive and never default an
-- absent relative value to success.
encodeCriterion : VerificationCriterion -> Value
encodeCriterion criterion =
    Encode.string (criterionName criterion)


encodeRelativeResult : RelativeVerificationResult -> Value
encodeRelativeResult result =
    Encode.string (relativeResultName result)


encodeRelativeBinding : RelativeVerificationBinding -> Value
encodeRelativeBinding binding =
    Encode.object
        [ ( "taskId", Encode.string binding.taskId )
        , ( "sessionId", Encode.string binding.sessionId )
        , ( "itemId", Encode.string binding.itemId )
        , ( "conditionId", Encode.string binding.conditionId )
        , ( "requestRevision", Encode.int binding.requestRevision )
        , ( "candidateIdentity", Encode.string binding.candidateIdentity )
        , ( "baselineIdentity", Encode.string binding.baselineIdentity )
        , ( "comparisonEpoch", Encode.int binding.comparisonEpoch )
        , ( "comparisonRevision", Encode.int binding.comparisonRevision )
        , ( "evaluationOccurrenceId", Encode.string binding.evaluationOccurrenceId )
        , ( "policyRevision", Encode.string binding.policyRevision )
        , ( "assuranceClass", Encode.string binding.assuranceClass )
        ]


encodeAssurance : AssuranceRequirement -> Value
encodeAssurance requirement =
    Encode.string (assuranceRequirementName requirement)


encodePolicy : CompletionPolicy -> Value
encodePolicy policy =
    Encode.string (completionPolicyName policy)


encodeAttestation : Attestation -> Value
encodeAttestation attestation =
    Encode.object
        [ ( "attestationId", Encode.string attestation.attestationId )
        , ( "itemId", Encode.string attestation.itemId )
        , ( "conditionId", Encode.string attestation.conditionId )
        , ( "evidenceRefs", encodeStringList attestation.evidenceRefs )
        , ( "account", Encode.string attestation.account )
        , ( "limitations", encodeStringList attestation.limitations )
        , ( "requestRevision", Encode.int attestation.requestRevision )
        , ( "revision", Encode.int attestation.revision )
        ]


terminalReasonOf : TerminalDisposition -> String
terminalReasonOf disposition =
    case disposition of
        DispositionCancelled reason ->
            reason

        DispositionPartial reason ->
            reason

        DispositionScopeWithdrawn reason ->
            reason

        DispositionCompleted reason ->
            reason


encodeStatus : LedgerStatus -> Value
encodeStatus status =
    case status of
        Uninitialized ->
            Encode.object [ ( "kind", Encode.string "uninitialized" ) ]

        Initialized ->
            Encode.object [ ( "kind", Encode.string "initialized" ) ]

        Terminal disposition ->
            Encode.object
                [ ( "kind", Encode.string "terminal" )
                , ( "disposition", Encode.string (terminalDispositionName disposition) )
                , ( "reason", Encode.string (terminalReasonOf disposition) )
                ]


encodeCheckpoint : Checkpoint -> Value
encodeCheckpoint checkpoint =
    Encode.object
        [ ( "checkpointId", Encode.string checkpoint.checkpointId )
        , ( "summary", Encode.string checkpoint.summary )
        , ( "evidenceRefs", encodeStringList checkpoint.evidenceRefs )
        , ( "nextAction", encodeMaybe Encode.string checkpoint.nextAction )
        , ( "revision", Encode.int checkpoint.revision )
        ]


encodeReceipt : Receipt -> Value
encodeReceipt receipt =
    Encode.object
        [ ( "receiptId", Encode.string receipt.receiptId )
        , ( "itemId", Encode.string receipt.itemId )
        , ( "source", encodeSource receipt.source )
        , ( "verdict", encodeVerdict receipt.verdict )
        , ( "revision", Encode.int receipt.revision )
        , ( "conditionId", Encode.string receipt.conditionId )
        , ( "requestRevision", Encode.int receipt.requestRevision )
        -- ACT-CLINEMM-VE-BRQ-04-B: the criterion and the relative
        -- result/binding travel with the receipt. Emitted unconditionally (as
        -- `null` when absent) so the host-facing snapshot IS the audit record.
        , ( "criterion", encodeCriterion receipt.criterion )
        , ( "relativeResult", encodeMaybe encodeRelativeResult receipt.relativeResult )
        , ( "relativeBinding", encodeMaybe encodeRelativeBinding receipt.relativeBinding )
        ]


encodeParent : ParentAuthority -> Value
encodeParent parent =
    Encode.object
        [ ( "objective", Encode.string parent.objective )
        , ( "completionCondition", encodeMaybe Encode.string parent.completionCondition )
        ]


encodeQuantum : Quantum -> Value
encodeQuantum quantum =
    Encode.object
        [ ( "roundsUsed", Encode.int quantum.roundsUsed )
        , ( "roundLimit", Encode.int quantum.roundLimit )
        ]


{-| ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-03 (DEV-03, W3): the
CURRENT applicability of an item's settlement.

The encoding is a single string tag so the field stays additive: a snapshot
written before this ACT carries no field at all and decodes as `Applicable`,
which preserves the incumbent behaviour exactly.
-}
encodeApplicability : EvidenceApplicability -> Value
encodeApplicability applicability =
    case applicability of
        Applicable ->
            Encode.string "applicable"

        NotApplicable reason ->
            Encode.string ("not_applicable:" ++ reason)


encodeWorkItem : WorkItem -> Value
encodeWorkItem item =
    Encode.object
        [ ( "itemId", Encode.string item.itemId )
        , ( "parentItemId", encodeMaybe Encode.string item.parentItemId )
        , ( "title", Encode.string item.title )
        , ( "state", encodeState item.state )
        , ( "dependencies", encodeStringList item.dependencies )
        , ( "blockers", encodeStringList item.blockers )
        , ( "evidenceRefs", encodeStringList item.evidenceRefs )
        , ( "checkpoint", encodeMaybe encodeCheckpoint item.checkpoint )
        , ( "nextAction", encodeMaybe Encode.string item.nextAction )
        , ( "verificationCondition", encodeMaybe Encode.string item.verificationCondition )
        , ( "conditionId", Encode.string item.conditionId )
        , ( "pendingRequestRevision", encodeMaybe Encode.int item.pendingRequestRevision )
        , ( "receipts", Encode.list encodeReceipt item.receipts )
        , ( "assuranceRequirement", encodeAssurance item.assuranceRequirement )
        -- ACT-CLINEMM-VE-BRQ-04-B: the item's verification criterion (what must
        -- be established). Emitted unconditionally; a legacy snapshot that
        -- omits it decodes as `absolute`.
        , ( "criterion", encodeCriterion item.criterion )
        , ( "attestations", Encode.list encodeAttestation item.attestations )
        , ( "childItemIds", encodeStringList item.childItemIds )
        , ( "withdrawalReason", encodeMaybe Encode.string item.withdrawalReason )
        , ( "yieldCount", Encode.int item.yieldCount )
        , ( "chargedRoundIds", encodeStringList item.chargedRoundIds )
        , ( "createdRevision", Encode.int item.createdRevision )
        , ( "updatedRevision", Encode.int item.updatedRevision )
        -- ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01: the allocation-boundary
        -- accounting. Additive fields: a snapshot written before this ACT
        -- simply does not carry them, and the decoder falls back to the
        -- defaults below.
        , ( "expiryCount", Encode.int item.expiryCount )
        , ( "renewalCount", Encode.int item.renewalCount )
        , ( "renewalPending", Encode.bool item.renewalPending )
        -- ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-03 (DEV-03, W3):
        -- the CURRENT applicability of this item's settlement. Additive: a
        -- snapshot written before this ACT decodes as `Applicable`.
        , ( "qualificationApplicability", encodeApplicability item.qualificationApplicability )
        ]


-- ACT-CLINEMM-VE-BRQ-04-B-C1: the EFFECTIVE durable schema version of a model.
-- A model carrying ANY baseline-relative state MUST be emitted as the
-- relative-capable schema (v4); an all-absolute model keeps its existing
-- version (v3, or whatever it carried) so ordinary users' legacy records are
-- never gratuitously rewritten into a new schema.
effectiveSchemaVersion : Model -> Int
effectiveSchemaVersion model =
    if relativeStateShouldBeV4 model then
        max model.schemaVersion relativeSchemaVersion

    else
        model.schemaVersion


encodeModel : Model -> Value
encodeModel model =
    Encode.object
        [ ( "schemaVersion", Encode.int (effectiveSchemaVersion model) )
        , ( "sessionId", Encode.string model.sessionId )
        , ( "taskId", Encode.string model.taskId )
        , ( "revision", Encode.int model.revision )
        , ( "status", encodeStatus model.status )
        , ( "parent", encodeMaybe encodeParent model.parent )
        , ( "items", Encode.list encodeWorkItem model.items )
        , ( "activeItemId", encodeMaybe Encode.string model.activeItemId )
        , ( "quantum", encodeQuantum model.quantum )
        , ( "suspended", Encode.bool model.suspended )
        , ( "lastTransitionId", encodeMaybe Encode.string model.lastTransitionId )
        , ( "terminalReason", encodeMaybe Encode.string model.terminalReason )
        , ( "completionPolicy", encodePolicy model.completionPolicy )
        -- ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
        -- (EQI-02): the host-owned task-level executable-qualification
        -- requirement. It is durable, so the authority survives persistence and
        -- restoration and can never be lost across a resume.
        --
        -- ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
        -- -CORRECTION-01 (W1): it is emitted UNCONDITIONALLY, because the
        -- authority is a definite value of the model and the host-facing model
        -- projection IS the authority record. Omitting it would drop the
        -- authority from the host's view of the committed state.
        , ( "qualificationRequirement", Encode.string (qualificationRequirementName model.qualificationRequirement) )
        -- ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03,
        -- W3): the CONDITION-BOUND qualification EVIDENCE travels with the
        -- snapshot.
        --
        -- It is emitted UNCONDITIONALLY (as `null` when absent), because the
        -- host-facing model projection IS the authority record: omitting it
        -- would drop the record of what was proven from the host's view.
        , ( "qualificationEvidence", encodeMaybe encodeQualificationEvidence model.qualificationEvidence )
        -- ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1
        -- (EQI-03-C1, W1): the CURRENT qualification AUTHORITY travels with
        -- the snapshot too.
        --
        -- It is emitted UNCONDITIONALLY (as `null` when absent), because the
        -- HOST reads it to decide whether the current proof still applies.
        -- Without it the host could only see the HISTORICAL record, and the
        -- very distinction the correction introduces — history versus
        -- authority — would be invisible across the kernel boundary.
        --
        -- It is deliberately NOT decoded back into a restored model: the
        -- restoration path always establishes `qualificationAuthority =
        -- Nothing`, so a persisted authority can never be revived by a
        -- restore. The field is emitted so the host can OBSERVE the current
        -- authority of a live ledger; the durable sidecar simply carries it
        -- as an observation, and `assembleModel` never trusts it.
        , ( "qualificationAuthority", encodeMaybe encodeQualificationEvidence model.qualificationAuthority )
        -- ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
        -- -CORRECTION-01 (W1): the COVERAGE MARKER travels with the snapshot.
        --
        -- It is what makes a REMOVED authority field distinguishable from a
        -- GENUINE HISTORICAL snapshot that never carried one: a snapshot
        -- carrying this marker belongs to the qualification-aware schema, so
        -- its authority field must be present, and its absence is refused
        -- rather than downgraded to legacy.
        --
        -- It ALSO states whether the snapshot carries qualification authority
        -- AT ALL. A snapshot with the marker FALSE carries NO qualification
        -- coverage, and its authority field is therefore the LEGACY default
        -- (`none`) — never a requirement.
        , ( "qualificationCoverage", Encode.bool model.qualificationCoverage )
        -- ACT-CLINEMM-DEV-02A-C4-C1 (W1/F69): THE ITEM-AUTHORITY COVERAGE MARKER.
        --
        -- `assuranceRequirement` and `qualificationApplicability` are the two
        -- AUTHORITY-BEARING item fields, and BOTH are emitted unconditionally
        -- by `encodeWorkItem`. Until this ACT nothing declared that fact on the
        -- wire, so the decoder could not distinguish a GENUINE HISTORICAL
        -- snapshot (whose omission of the field is legitimate) from a CURRENT
        -- snapshot whose authority field was REMOVED. The measured consequence
        -- (`PROBE_ASSURANCE_OMISSION`) was that deleting one committed
        -- `assuranceRequirement` from a current snapshot silently downgraded a
        -- genuine `executable_verification` obligation to `host_verification`,
        -- and deleting one committed `qualificationApplicability` silently
        -- reactivated settled evidence that had been withdrawn
        -- (`PROBE_APPLICABILITY_OMISSION`).
        --
        -- This marker is the trusted discriminator, on the SAME incumbent
        -- COVERAGE-FLAG pattern as `qualificationCoverage`,
        -- `allocationTracking` and `allocationHistoryComplete`: a snapshot that
        -- CARRIES it declares that it belongs to the item-authority-aware
        -- schema, so every item MUST carry both authority fields and a missing
        -- one is a CORRUPTED snapshot that fails closed; a snapshot that LACKS
        -- it predates this ACT and keeps the incumbent additive behaviour
        -- exactly.
        --
        -- It is emitted UNCONDITIONALLY because the current kernel IS the
        -- item-authority-aware schema. Its absence is therefore evidence of an
        -- older encoder, never of the current one.
        , ( "itemAuthorityCoverage", Encode.bool True )
        -- ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01: the allocation-boundary
        -- accounting coverage. A snapshot written before this ACT does not
        -- carry these fields and decodes them as `False`: its allocation
        -- history is UNKNOWN, never a fabricated zero.
        , ( "allocationTracking", Encode.bool model.allocationTracking )
        , ( "allocationHistoryComplete", Encode.bool model.allocationHistoryComplete )
        ]


holdName : HoldReason -> String
holdName hold =
    case hold of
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


holdCount : HoldReason -> Int
holdCount hold =
    case hold of
        UnfinishedMandatoryItems count ->
            count

        ItemsAwaitingVerification count ->
            count

        BlockedItems count ->
            count

        ItemsAwaitingSemanticAttestation count ->
            count

        ParentCompletionConditionUnverified ->
            0

        NoAuthorizedHostVerifier ->
            0

        -- ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
        -- (EQI-02): the hold is not about a COUNT of items, so it counts zero.
        ExecutableQualificationUnproven ->
            0


encodeEffect : Effect -> Value
encodeEffect effect =
    case effect of
        PersistSnapshot revision transitionId ->
            Encode.object
                [ ( "kind", Encode.string "persist_snapshot" )
                , ( "revision", Encode.int revision )
                , ( "transitionId", Encode.string transitionId )
                ]

        YieldToParent disposition itemId revision ->
            Encode.object
                [ ( "kind", Encode.string "yield_to_parent" )
                , ( "disposition", Encode.string disposition )
                , ( "itemId", Encode.string itemId )
                , ( "revision", Encode.int revision )
                ]

        AuthorizeParentCompletion revision ->
            Encode.object
                [ ( "kind", Encode.string "authorize_parent_completion" )
                , ( "revision", Encode.int revision )
                ]

        HoldParentCompletion reasonText hold ->
            Encode.object
                [ ( "kind", Encode.string "hold_parent_completion" )
                , ( "reason", Encode.string reasonText )
                , ( "hold", Encode.string (holdName hold) )
                , ( "count", Encode.int (holdCount hold) )
                ]

        RefuseTransition violation ->
            Encode.object
                [ ( "kind", Encode.string "refuse_transition" )
                , ( "violation", Encode.string (violationLabel violation) )
                ]

        NoEffect ->
            Encode.object [ ( "kind", Encode.string "no_effect" ) ]

        -- ACT-CLINEMM-DEV-02A-C4-C1 (W3.5/F71): the kernel's OWN declared
        -- authority-semantic capability vocabulary, emitted on the incumbent
        -- outbound channel. It carries NO revision because it is not a
        -- transition: nothing was persisted and nothing advanced.
        DeclaredProtocolCapabilities capabilities ->
            Encode.object
                [ ( "kind", Encode.string "declared_protocol_capabilities" )
                , ( "capabilities", encodeStringList capabilities )
                ]


{-| The violation label is the stable diagnostic name plus the offending
identity, so the host can log an exact refusal without inspecting the model.
-}
violationLabel : Violation -> String
violationLabel violation =
    case violation of
        StaleRevision expected actual ->
            "stale_revision:" ++ String.fromInt expected ++ ":" ++ String.fromInt actual

        UnknownItem itemId ->
            "unknown_item:" ++ itemId

        DuplicateItemId itemId ->
            "duplicate_item_id:" ++ itemId

        DuplicateActiveExecution itemId ->
            "duplicate_active_execution:" ++ itemId

        CyclicDependency itemId ->
            "cyclic_dependency:" ++ itemId

        SelfDependency itemId ->
            "self_dependency:" ++ itemId

        VerificationNotFromHost source ->
            "verification_not_from_host:" ++ source

        VerificationWithoutRequest itemId ->
            "verification_without_request:" ++ itemId

        QuantumExpiryAsCompletion itemId ->
            "quantum_expiry_as_completion:" ++ itemId

        SilentDeletion itemId ->
            "silent_deletion:" ++ itemId

        ImplicitScopeExpansion itemId ->
            "implicit_scope_expansion:" ++ itemId

        ItemNotEligible itemId ->
            "item_not_eligible:" ++ itemId

        UnresolvedBlockers itemId ->
            "unresolved_blockers:" ++ itemId

        DuplicateReceipt receiptId ->
            "duplicate_receipt:" ++ receiptId

        SnapshotSchemaUnsupported version ->
            "snapshot_schema_unsupported:" ++ String.fromInt version

        InactiveItemExecution itemId ->
            "inactive_item_execution:" ++ itemId

        VerificationConditionMismatch itemId ->
            "verification_condition_mismatch:" ++ itemId

        VerificationRequestMismatch itemId ->
            "verification_request_mismatch:" ++ itemId

        QuantumRoundBeforeSelection itemId ->
            "quantum_round_without_identity:" ++ itemId

        AttestationNotAuthorized itemId ->
            "attestation_not_authorized:" ++ itemId

        HostVerificationRequired itemId ->
            "host_verification_required:" ++ itemId

        AttestationWithoutRequest itemId ->
            "attestation_without_request:" ++ itemId

        AttestationConditionMismatch itemId ->
            "attestation_condition_mismatch:" ++ itemId

        AttestationRequestMismatch itemId ->
            "attestation_request_mismatch:" ++ itemId

        AttestationAccountRequired itemId ->
            "attestation_account_required:" ++ itemId

        AttestationEvidenceUnresolved itemId ->
            "attestation_evidence_unresolved:" ++ itemId

        DuplicateAttestation attestationId ->
            "duplicate_attestation:" ++ attestationId

        AssuranceRequirementNotAdmissible itemId ->
            "assurance_requirement_not_admissible:" ++ itemId

        VerificationCriterionMismatch itemId ->
            "verification_criterion_mismatch:" ++ itemId

        RelativeReceiptIneligible itemId ->
            "relative_receipt_ineligible:" ++ itemId

        RelativeBindingInvalid itemId ->
            "relative_binding_invalid:" ++ itemId

        RelativeCriterionNotAdmitted itemId ->
            "relative_criterion_not_admitted:" ++ itemId

        TaskMismatch expected actual ->
            "task_mismatch:" ++ expected ++ ":" ++ actual

        RelativeAdmissionRequiresRelativeCriterion itemId ->
            "relative_admission_requires_relative_criterion:" ++ itemId

        TerminalLedgerFrozen disposition ->
            "terminal_ledger_frozen:" ++ disposition

        SessionMismatch expected actual ->
            "session_mismatch:" ++ expected ++ ":" ++ actual

        BreakdownTooLarge count ->
            "breakdown_too_large:" ++ String.fromInt count

        CompletionFromChildrenOnly itemId ->
            "completion_from_children_only:" ++ itemId

        UninitializedLedger ->
            "uninitialized_ledger"

        AlreadyInitialized ->
            "already_initialized"

        MissingParentAuthority ->
            "missing_parent_authority"

        EmptyObjective ->
            "empty_objective"


{-| Bounded operator projection: the smallest useful visible surface (W9).

No React state machine reads the ledger directly; this projection is what the
host publishes.
-}
encodeProjection : Model -> Value
encodeProjection model =
    let
        current =
            case model.activeItemId of
                Just itemId ->
                    case findItem itemId model of
                        Just item ->
                            Encode.string item.title

                        Nothing ->
                            Encode.null

                Nothing ->
                    Encode.null

        checkpointSummary =
            List.head
                (List.filterMap
                    (\item -> Maybe.map .summary item.checkpoint)
                    (outstandingItems model)
                )
    in
    Encode.object
        [ ( "schemaVersion", Encode.int (effectiveSchemaVersion model) )
        , ( "sessionId", Encode.string model.sessionId )
        , ( "taskId", Encode.string model.taskId )
        , ( "revision", Encode.int model.revision )
        , ( "activeObjective", encodeMaybe Encode.string (activeObjective model) )
        , ( "verifiedCount", Encode.int (verifiedCount model) )
        , ( "attestedCount", Encode.int (attestedCount model) )
        , ( "withdrawnCount", Encode.int (withdrawnCount model) )
        , ( "decomposedCount", Encode.int (decomposedCount model) )
        , ( "totalCount", Encode.int (workItemCount model) )
        -- Scheduling accounting, reported SEPARATELY from engineering
        -- disposition so no consumer can confuse a charged round with
        -- settled work.
        , ( "roundsUsed", Encode.int model.quantum.roundsUsed )
        , ( "roundLimit", Encode.int model.quantum.roundLimit )
        , ( "completionPolicy", encodePolicy model.completionPolicy )
        , ( "outstandingCount", Encode.int (List.length (outstandingItems model)) )
        , ( "blockedCount", Encode.int (blockedCount model) )
        , ( "currentItem", current )
        , ( "currentCheckpoint", encodeMaybe Encode.string checkpointSummary )
        , ( "suspended", Encode.bool model.suspended )
        , ( "terminal"
          , case model.status of
                Terminal disposition ->
                    Encode.string (terminalDispositionName disposition)

                _ ->
                    Encode.null
          )
        , ( "mandatoryOutstanding", encodeStringList (mandatoryOutstanding model) )
        ]



-- ---------------------------------------------------------------------------
-- Decode helpers
-- ---------------------------------------------------------------------------


decodeState : Decoder WorkState
decodeState =
    Decode.string
        |> Decode.andThen
            (\raw ->
                case raw of
                    "pending" ->
                        Decode.succeed Pending

                    "in_progress" ->
                        Decode.succeed InProgress

                    "blocked" ->
                        Decode.succeed Blocked

                    "awaiting_verification" ->
                        Decode.succeed AwaitingVerification

                    "verified" ->
                        Decode.succeed Verified

                    "attested" ->
                        Decode.succeed Attested

                    "decomposed" ->
                        Decode.succeed Decomposed

                    "withdrawn" ->
                        Decode.succeed Withdrawn

                    other ->
                        Decode.fail ("unknown work state: " ++ other)
            )


decodeVerdict : Decoder Verdict
decodeVerdict =
    Decode.string
        |> Decode.andThen
            (\raw ->
                case raw of
                    "verified" ->
                        Decode.succeed VerdictVerified

                    "unverified" ->
                        Decode.succeed VerdictUnverified

                    "unavailable" ->
                        Decode.succeed VerdictUnavailable

                    other ->
                        Decode.fail ("unknown verdict: " ++ other)
            )


decodeSource : Decoder VerificationSource
decodeSource =
    Decode.string
        |> Decode.andThen
            (\raw ->
                case raw of
                    "host_observation" ->
                        Decode.succeed VerifiedByHostObservation

                    "executed_check" ->
                        Decode.succeed VerifiedByExecutedCheck

                    "model_assertion" ->
                        Decode.succeed AssertedByModel

                    "command_exit" ->
                        Decode.succeed InferredFromCommandExit

                    "structure" ->
                        Decode.succeed InferredFromStructure

                    other ->
                        Decode.fail ("unknown verification source: " ++ other)
            )


{-| ACT-CLINEMM-DEV-02A-C3-C5 (W2/K04/K05): THE STRICT AUTHORITY UNCERTAINTY
GUARD — FIELD PRESENCE IS DECIDED SEPARATELY FROM VALUE VALIDATION.

The predecessor shape was

    Decode.oneOf
        [ Decode.field "assuranceRequirement" decodeAssurance
        , Decode.succeed RequireHostVerification
        ]

`Decode.oneOf` returns the FIRST alternative that succeeds, and the second
alternative is an unconditional `Decode.succeed`, so it succeeds for EVERY
input. An ABSENT field was therefore accepted (correct — legacy snapshots do not
carry it), but so was an INVALID-PRESENT field: an unknown string, `null`, a
number, a boolean, a list or an object all fell through to
`RequireHostVerification`.

That is FAIL-OPEN on an AUTHORITY-BEARING field, and it is exactly the
`AUTHORITY_PROTOCOL_SEMANTIC_DOWNGRADE` class this ACT exists to close: a kernel
that does not recognise an authority vocabulary silently downgrades it to a
weaker one instead of refusing. A fallback intended for an ABSENT field must
never also accept an explicitly supplied unknown or malformed value.

`decodeOptionalField` therefore decides PRESENCE first and validates the VALUE
only when the field is actually present. An absent field yields `Nothing` (the
caller substitutes the legacy default); a present field must carry a recognised
value or the WHOLE decode fails closed; a duplicated field is ambiguous and also
fails closed.
-}
decodeOptionalField : String -> Decoder a -> Decoder (Maybe a)
decodeOptionalField name valueDecoder =
    Decode.keyValuePairs Decode.value
        |> Decode.andThen
            (\fields ->
                case List.filter (\( key, _ ) -> key == name) fields of
                    [] ->
                        Decode.succeed Nothing

                    [ ( _, raw ) ] ->
                        case Decode.decodeValue valueDecoder raw of
                            Ok value ->
                                Decode.succeed (Just value)

                            Err decodeError ->
                                Decode.fail (Decode.errorToString decodeError)

                    _ ->
                        Decode.fail ("duplicate " ++ name ++ " field")
            )


{-| ACT-CLINEMM-DEV-02A-C3-C5 (W2): THE STRICT ASSURANCE-VALUE PARSER.

It parses a PRESENT value and nothing else: an unknown string, `null`, a
number, a boolean, a list or an object is a decode FAILURE. It deliberately
carries NO fallback alternative — presence is decided by `decodeOptionalField`,
so a legitimate legacy omission and a corrupted value can never be confused.
-}
decodeAssurance : Decoder AssuranceRequirement
decodeAssurance =
    Decode.string
        |> Decode.andThen
            (\raw ->
                case raw of
                    "host_verification" ->
                        Decode.succeed RequireHostVerification

                    "executable_verification" ->
                        Decode.succeed RequireExecutableVerification

                    "semantic_attestation" ->
                        Decode.succeed AllowSemanticAttestation

                    other ->
                        Decode.fail ("unknown assurance requirement: " ++ other)
            )


{-| ACT-CLINEMM-DEV-02A-C4-C1 (W3.5/F71): THE KERNEL-OWNED AUTHORITY-SEMANTIC
CAPABILITY DECLARATION.

This REPORTS what the compiled artifact's own `decodeAssurance` actually maps,
by ROUND-TRIPPING each name through that decoder and checking the constructor it
produced. It is therefore a property of the RUNNING ARTIFACT, not of the source
intent: a kernel built from a source tree whose decoder silently downgrades
`executable_verification` to `RequireHostVerification` reports a vocabulary
without `executable_verification`, and the host can refuse it before granting
any real task authority.

It is deliberately NOT a hard-coded list of the three names. A constant would
repeat the host's own metadata back at itself — exactly the insufficiency the
ACT names ("A metadata label repeated by the host is not sufficient").

The probe is side-effect-free: it decodes three JSON string literals in memory
and touches no model, no state and no oracle.
-}
assuranceVocabulary : List String
assuranceVocabulary =
    let
        recognised name expected =
            -- A name is CAPABLE only when the decoder accepts it AND yields the
            -- constructor that name denotes. Yielding a different constructor is
            -- precisely the silent-downgrade incompatibility.
            case Decode.decodeValue decodeAssurance (Encode.string name) of
                Ok actual ->
                    actual == expected

                Err _ ->
                    False

        candidates =
            [ ( "host_verification", RequireHostVerification )
            , ( "executable_verification", RequireExecutableVerification )
            , ( "semantic_attestation", AllowSemanticAttestation )
            ]
    in
    List.filterMap
        (\( name, expected ) ->
            if recognised name expected then
                Just name

            else
                Nothing
        )
        candidates


{-| ACT-CLINEMM-VE-BRQ-04-C2 — THE KERNEL-OWNED RELATIVE-ADMISSION CAPABILITY
DECLARATION.

This is the SECOND half of the authority-semantic probe, and it answers a
DIFFERENT question from `assuranceVocabulary`: can THIS compiled artifact
admit a host-owned baseline-relative obligation AT ALL?

It is derived from the COMPILED DECODER, never from a constant: the probe
round-trips a complete `admit_relative_obligation` operation through the real
inbound `decoder` and reports the capability ONLY when that decoder yields the
`AdmitRelativeObligation` message carrying a `BaselineRelativeCriterion` item.
An artifact built from a source tree whose decoder has no such operation (a
stale or unrelated build) therefore cannot report it, and the host refuses to
treat that artifact as relative-admission capable.

The probe is side-effect-free: it decodes one JSON value in memory and touches
no model, no state and no oracle.
-}
admissionVocabulary : List String
admissionVocabulary =
    let
        probe =
            Encode.object
                [ ( "tag", Encode.string "admit_relative_obligation" )
                , ( "expectRevision", Encode.int 1 )
                , ( "parentItemId", Encode.string "root" )
                , ( "sessionId", Encode.string "capability-probe-session" )
                , ( "taskId", Encode.string "capability-probe-task" )
                , ( "item"
                  , Encode.object
                        [ ( "itemId", Encode.string "capability-probe-item" )
                        , ( "title", Encode.string "capability probe" )
                        , ( "criterion", Encode.string "baseline_relative" )
                        ]
                  )
                ]
    in
    case Decode.decodeValue decoder probe of
        Ok (AdmitRelativeObligation payload) ->
            if payload.item.criterion == BaselineRelativeCriterion then
                [ "baseline_relative_admission" ]

            else
                []

        _ ->
            []


{-| Decode the item's assurance requirement. ABSENT is the LEGACY
`RequireHostVerification` (which is also what a pre-EQI snapshot carries), so a
missing field can never widen the authority a snapshot has. PRESENT must be a
recognised value — an unknown or malformed one fails closed.
-}
decodeOptionalAssurance : Decoder AssuranceRequirement
decodeOptionalAssurance =
    decodeOptionalField "assuranceRequirement" decodeAssurance
        |> Decode.map (Maybe.withDefault RequireHostVerification)


{-| ACT-CLINEMM-DEV-02A-C4-C1 (W1/F69): THE STRICT ITEM ASSURANCE FOR A SNAPSHOT
THAT DECLARES ITEM-AUTHORITY COVERAGE.

`assuranceRequirement` is the authority class of every obligation, and the
current encoder emits it for EVERY item. On a snapshot that declares
`itemAuthorityCoverage`, an ABSENT field can therefore only mean the committed
authority field was REMOVED — and defaulting it to `RequireHostVerification`
silently downgrades a genuine `executable_verification` obligation
(measured as `PROBE_ASSURANCE_OMISSION`). It is refused instead.

The INITIALIZATION input path (`decodeItemSpec`) deliberately keeps the additive
decoder: an omitted optional initialization input is a different fact from a
persisted snapshot that lost a committed authority field, so this strictness is
confined to the durable-restoration surface.
-}
decodeRequiredAssurance : Decoder AssuranceRequirement
decodeRequiredAssurance =
    decodeOptionalField "assuranceRequirement" decodeAssurance
        |> Decode.andThen
            (\maybe ->
                case maybe of
                    Just requirement ->
                        Decode.succeed requirement

                    Nothing ->
                        Decode.fail "the snapshot declares item-authority coverage but assuranceRequirement is absent"
            )


{-| The ROOT obligation's assurance class, supplied by the host at initialize.
ABSENT is the LEGACY `RequireHostVerification`; PRESENT must be recognised.
-}
decodeRootAssurance : Decoder AssuranceRequirement
decodeRootAssurance =
    decodeOptionalField "rootAssurance" decodeAssurance
        |> Decode.map (Maybe.withDefault RequireHostVerification)


{-| ACT-CLINEMM-DEV-02A-C3-C5 (W2/K08): the ledger's effective completion
policy.

ABSENT is the LEGACY `HostVerificationOnly` — an older or ambiguous snapshot can
never authorize attestation by omission. PRESENT must be a recognised value: the
predecessor used `Decode.oneOf [ Decode.string |> ..., Decode.succeed
HostVerificationOnly ]`, whose unconditional second alternative accepted an
unknown policy string, `null`, a number, a boolean, a list or an object and
silently reinterpreted it as `HostVerificationOnly`. The authority consequence is
narrowing rather than widening, but it is still an authority-bearing field
acquiring a value it never carried, so it fails closed as well.
-}
decodePolicy : Decoder CompletionPolicy
decodePolicy =
    Decode.string
        |> Decode.andThen
            (\raw ->
                case raw of
                    "host_verification_only" ->
                        Decode.succeed HostVerificationOnly

                    "semantic_attestation_authorized" ->
                        Decode.succeed SemanticAttestationAuthorized

                    other ->
                        Decode.fail ("unknown completion policy: " ++ other)
            )


decodeOptionalPolicy : Decoder CompletionPolicy
decodeOptionalPolicy =
    decodeOptionalField "completionPolicy" decodePolicy
        |> Decode.map (Maybe.withDefault HostVerificationOnly)


-- ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
-- (EQI-02): the host-owned task-level executable-qualification requirement.
--
-- ABSENT means `NoExecutableQualificationRequired` — the LEGACY default — so a
-- session that never carried the field behaves exactly as before.
--
-- An UNRECOGNISED value FAILS CLOSED: it is not treated as "absent". A
-- corrupted or incompatible qualification-bearing session must never be mistaken
-- for a historical legacy session, and it must never silently fall back to
-- legacy. The decode failure keeps the session un-adoptable, which is the
-- truthful outcome.
decodeQualificationRequirement : Decoder QualificationRequirement
decodeQualificationRequirement =
    Decode.string
        |> Decode.andThen
            (\raw ->
                case raw of
                    "none" ->
                        Decode.succeed NoExecutableQualificationRequired

                    "executable_qualification_required" ->
                        Decode.succeed ExecutableQualificationRequired

                    other ->
                        Decode.fail ("unknown qualification requirement: " ++ other)
            )


{-| ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03, W3).

Encode/decode the CONDITION-BOUND qualification evidence.

The evidence travels with the snapshot so a restoration keeps the RECORD of
what was proven. The CONSUMER still revalidates applicability before granting
credit, so a restored record is never trusted blindly.
-}
encodeQualificationEvidence : QualificationEvidence -> Value
encodeQualificationEvidence evidence =
    Encode.object
        [ ( "predicateId", Encode.string evidence.predicateId )
        , ( "predicateDefinitionDigest", Encode.string evidence.predicateDefinitionDigest )
        , ( "subjectDigest", Encode.string evidence.subjectDigest )
        , ( "oracleDigest", Encode.string evidence.oracleDigest )
        , ( "invocationId", Encode.string evidence.invocationId )
        , ( "producerIdentity", Encode.string evidence.producerIdentity )
        , ( "outcome", Encode.string evidence.outcome )
        ]


decodeQualificationEvidence : Decoder QualificationEvidence
decodeQualificationEvidence =
    Decode.map7 QualificationEvidence
        (Decode.field "predicateId" Decode.string)
        (Decode.field "predicateDefinitionDigest" Decode.string)
        (Decode.field "subjectDigest" Decode.string)
        (Decode.field "oracleDigest" Decode.string)
        (Decode.field "invocationId" Decode.string)
        (Decode.field "producerIdentity" Decode.string)
        (Decode.field "outcome" Decode.string)


{-| The OPTIONAL qualification evidence of a restored snapshot.

A snapshot written before EQI-03 does not carry the field, and such a
snapshot is simply an absent record — the qualification stays UNPROVEN, which
is the honest state for a session with no recorded evidence.
-}
decodeOptionalQualificationEvidence : Decoder (Maybe QualificationEvidence)
decodeOptionalQualificationEvidence =
    Decode.oneOf
        [ Decode.field "qualificationEvidence" (Decode.maybe decodeQualificationEvidence)
        , Decode.succeed Nothing
        ]


{-| ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1 (EQI-03-C1,
W0/W1): the CURRENT authority of a LIVE snapshot.

The encoder emits this field unconditionally so the host can observe the current
authority of a live ledger, and the DECODER must be its exact inverse: a live
snapshot handed back to the kernel for another transition has to carry the
authority it was given, otherwise the kernel can never observe its own current
authority and `qualificationStatusFor` degrades to `Unproven` on every
evaluation.

RESTORATION IS A DIFFERENT QUESTION, and it is answered where restoration
actually happens: `Transition.restoreSnapshot` (the load-time transition) clears
the authority, so a persisted — or fabricated — passing record still cannot
revive authority from durable storage. Decoding fidelity is not restoration
authority.
-}
decodeOptionalQualificationAuthority : Decoder (Maybe QualificationEvidence)
decodeOptionalQualificationAuthority =
    Decode.oneOf
        [ Decode.field "qualificationAuthority" (Decode.maybe decodeQualificationEvidence)
        , Decode.succeed Nothing
        ]




{-| ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03, W3).
-CORRECTION-01 (W1): FIELD PRESENCE IS DECIDED SEPARATELY FROM VALUE
VALIDATION.

The predecessor decoder was:

    Decode.oneOf
        [ Decode.field "qualificationRequirement" decodeQualificationRequirement
        , Decode.succeed NoExecutableQualificationRequired
        ]

`Decode.oneOf` tries its alternatives IN ORDER and returns the FIRST that
SUCCEEDS. Because the second alternative is an unconditional `Decode.succeed`,
it succeeds for EVERY input — so an ABSENT field was accepted (correct), but so
was an INVALID-PRESENT field: an unknown string, `null`, a number, a boolean or
an object all fell through to the legacy default. That is FAIL-OPEN: a
corrupted or incompatible qualification-bearing session was silently
reinterpreted as a historical legacy session, exactly what the authority
invariant forbids.

The corrected decoder therefore decides PRESENCE first, and validates the VALUE
only when the field is actually present. An absent field is legacy; a present
field must carry a recognised value or the whole decode fails closed.
-}
decodeOptionalQualificationRequirement : Decoder QualificationRequirement
decodeOptionalQualificationRequirement =
    Decode.keyValuePairs Decode.value
        |> Decode.andThen
            (\fields ->
                case
                    List.filter
                        (\( key, _ ) ->
                            key == "qualificationRequirement"
                        )
                        fields
                of
                    [] ->
                        -- ABSENT: a snapshot written before this ACT. Legacy.
                        Decode.succeed NoExecutableQualificationRequired

                    [ _ ] ->
                        -- PRESENT: the value must be recognised, or the whole
                        -- decode fails closed.
                        Decode.field "qualificationRequirement" decodeQualificationRequirement

                    _ ->
                        Decode.fail "duplicate qualification requirement field"
            )


{-| ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
-CORRECTION-01 (W1): the ADMISSION-side authority decoder.

Admission may legitimately OMIT the requirement — that is the LEGACY default
and it keeps every incumbent behaviour unchanged. But when the field IS present,
its value must be recognised: an unrecognised authority is corrupt host input
and it fails closed.

PRESENCE IS DECIDED SEPARATELY FROM VALUE VALIDATION. The predecessor used
`Decode.oneOf [Decode.field ..., Decode.succeed ...]`, whose unconditional
`succeed` alternative succeeds for EVERY input — so an invalid-present value
was silently accepted as the legacy default. That is the fail-open defect.
-}
decodeOptionalAdmissionRequirement : Decoder QualificationRequirement
decodeOptionalAdmissionRequirement =
    Decode.keyValuePairs Decode.value
        |> Decode.andThen
            (\fields ->
                case
                    List.filter
                        (\( key, _ ) ->
                            key == "qualificationRequirement"
                        )
                        fields
                of
                    [] ->
                        -- ABSENT: the legacy default.
                        Decode.succeed NoExecutableQualificationRequired

                    [ ( _, raw ) ] ->
                        -- PRESENT: the value must be recognised.
                        case Decode.decodeValue decodeQualificationRequirement raw of
                            Ok requirement ->
                                Decode.succeed requirement

                            Err decodeError ->
                                Decode.fail (Decode.errorToString decodeError)

                    _ ->
                        Decode.fail "duplicate qualification requirement field"
            )


decodeAttestation : Decoder Attestation
decodeAttestation =
    Decode.map8 Attestation
        (Decode.field "attestationId" Decode.string)
        (Decode.field "itemId" Decode.string)
        (Decode.field "conditionId" Decode.string)
        (Decode.field "evidenceRefs" decodeStringList)
        (Decode.field "account" Decode.string)
        (Decode.oneOf
            [ Decode.field "limitations" decodeStringList
            , Decode.succeed []
            ]
        )
        (Decode.field "requestRevision" Decode.int)
        (Decode.field "revision" Decode.int)


terminalDispositionFrom : String -> String -> TerminalDisposition
terminalDispositionFrom disposition reason =
    case disposition of
        "cancelled" ->
            DispositionCancelled reason

        "partial" ->
            DispositionPartial reason

        "scope_withdrawn" ->
            DispositionScopeWithdrawn reason

        _ ->
            DispositionCompleted reason


decodeStatus : Decoder LedgerStatus
decodeStatus =
    Decode.field "kind" Decode.string
        |> Decode.andThen
            (\kind ->
                case kind of
                    "uninitialized" ->
                        Decode.succeed Uninitialized

                    "initialized" ->
                        Decode.succeed Initialized

                    "terminal" ->
                        Decode.map2
                            (\disposition reason -> Terminal (terminalDispositionFrom disposition reason))
                            (Decode.field "disposition" Decode.string)
                            (Decode.field "reason" Decode.string)

                    other ->
                        Decode.fail ("unknown ledger status: " ++ other)
            )


decodeStringList : Decoder (List String)
decodeStringList =
    Decode.list Decode.string


decodeCheckpoint : Decoder Checkpoint
decodeCheckpoint =
    Decode.map5 Checkpoint
        (Decode.field "checkpointId" Decode.string)
        (Decode.field "summary" Decode.string)
        (Decode.field "evidenceRefs" decodeStringList)
        (Decode.maybe (Decode.field "nextAction" Decode.string))
        (Decode.field "revision" Decode.int)


andMap : Decoder a -> Decoder (a -> b) -> Decoder b
andMap valueDecoder funcDecoder =
    Decode.map2 (\value func -> func value) valueDecoder funcDecoder


decodeCriterion : Decoder VerificationCriterion
decodeCriterion =
    Decode.string
        |> Decode.andThen
            (\raw ->
                case raw of
                    "absolute" ->
                        Decode.succeed AbsoluteCriterion

                    "baseline_relative" ->
                        Decode.succeed BaselineRelativeCriterion

                    other ->
                        Decode.fail ("unknown verification criterion: " ++ other)
            )


-- Snapshot/optional criterion: ABSENT is the incumbent `AbsoluteCriterion` so a
-- missing field can never widen an obligation into a relative criterion.
decodeOptionalCriterion : Decoder VerificationCriterion
decodeOptionalCriterion =
    decodeOptionalField "criterion" decodeCriterion
        |> Decode.map (Maybe.withDefault AbsoluteCriterion)


-- Production initialization ingress boundary: the relative variant is refused
-- here so no model-facing initialize/breakdown route can self-authorize it.
decodeAdmittedCriterion : Decoder VerificationCriterion
decodeAdmittedCriterion =
    decodeOptionalField "criterion" decodeCriterion
        |> Decode.andThen
            (\maybe ->
                case maybe of
                    Just BaselineRelativeCriterion ->
                        Decode.fail "a baseline-relative criterion is not admitted through the production initialization path"

                    Just AbsoluteCriterion ->
                        Decode.succeed AbsoluteCriterion

                    Nothing ->
                        Decode.succeed AbsoluteCriterion
            )


decodeRelativeResult : Decoder RelativeVerificationResult
decodeRelativeResult =
    Decode.string
        |> Decode.andThen
            (\raw ->
                case raw of
                    "pass" ->
                        Decode.succeed RelativePass

                    "baseline_preserved" ->
                        Decode.succeed RelativeBaselinePreserved

                    "regression" ->
                        Decode.succeed RelativeRegression

                    "indeterminate" ->
                        Decode.succeed RelativeIndeterminate

                    other ->
                        Decode.fail ("unknown relative verification result: " ++ other)
            )


decodeRelativeBinding : Decoder RelativeVerificationBinding
decodeRelativeBinding =
    Decode.map RelativeVerificationBinding
        (Decode.field "taskId" Decode.string)
        |> andMap (Decode.field "sessionId" Decode.string)
        |> andMap (Decode.field "itemId" Decode.string)
        |> andMap (Decode.field "conditionId" Decode.string)
        |> andMap (Decode.field "requestRevision" Decode.int)
        |> andMap (Decode.field "candidateIdentity" Decode.string)
        |> andMap (Decode.field "baselineIdentity" Decode.string)
        |> andMap (Decode.field "comparisonEpoch" Decode.int)
        |> andMap (Decode.field "comparisonRevision" Decode.int)
        |> andMap (Decode.field "evaluationOccurrenceId" Decode.string)
        |> andMap (Decode.field "policyRevision" Decode.string)
        |> andMap (Decode.field "assuranceClass" Decode.string)


decodeReceipt : Decoder Receipt
decodeReceipt =
    Decode.map Receipt
        (Decode.field "receiptId" Decode.string)
        |> andMap (Decode.field "itemId" Decode.string)
        |> andMap (Decode.field "source" decodeSource)
        |> andMap (Decode.field "verdict" decodeVerdict)
        |> andMap (Decode.field "revision" Decode.int)
        |> andMap (Decode.field "conditionId" Decode.string)
        |> andMap (Decode.field "requestRevision" Decode.int)
        |> andMap decodeOptionalCriterion
        |> andMap decodeNullableRelativeResult
        |> andMap decodeNullableRelativeBinding
        |> Decode.andThen validateReceipt


-- STRICT NULLABLE RELATIVE DECODERS: JSON `null` is an explicit ABSENCE; a
-- present malformed/unknown value fails closed (no silent fallback).
decodeNullableRelativeResult : Decoder (Maybe RelativeVerificationResult)
decodeNullableRelativeResult =
    Decode.keyValuePairs Decode.value
        |> Decode.andThen
            (\fields ->
                case List.filter (\( key, _ ) -> key == "relativeResult") fields of
                    [] ->
                        Decode.succeed Nothing

                    [ ( _, raw ) ] ->
                        case Decode.decodeValue (Decode.nullable decodeRelativeResult) raw of
                            Ok value ->
                                Decode.succeed value

                            Err decodeError ->
                                Decode.fail (Decode.errorToString decodeError)

                    _ ->
                        Decode.fail "duplicate relativeResult field"
            )


decodeNullableRelativeBinding : Decoder (Maybe RelativeVerificationBinding)
decodeNullableRelativeBinding =
    Decode.keyValuePairs Decode.value
        |> Decode.andThen
            (\fields ->
                case List.filter (\( key, _ ) -> key == "relativeBinding") fields of
                    [] ->
                        Decode.succeed Nothing

                    [ ( _, raw ) ] ->
                        case Decode.decodeValue (Decode.nullable decodeRelativeBinding) raw of
                            Ok value ->
                                Decode.succeed value

                            Err decodeError ->
                                Decode.fail (Decode.errorToString decodeError)

                    _ ->
                        Decode.fail "duplicate relativeBinding field"
            )


-- RECEIPT CONSISTENCY AT DECODE TIME: an absolute receipt carries no relative
-- result/binding; a relative receipt carries an eligible, well-formed pair. An
-- invalid new record is refused instead of passing through a legacy fallback.
validateReceipt : Receipt -> Decoder Receipt
validateReceipt receipt =
    case receipt.criterion of
        AbsoluteCriterion ->
            if receipt.relativeResult == Nothing && receipt.relativeBinding == Nothing then
                Decode.succeed receipt

            else
                Decode.fail ("a receipt with the absolute criterion must not carry a relative result or binding: " ++ receipt.receiptId)

        BaselineRelativeCriterion ->
            case ( receipt.relativeResult, receipt.relativeBinding ) of
                ( Just result, Just binding ) ->
                    if relativeResultEligible result && relativeBindingWellFormed binding then
                        Decode.succeed receipt

                    else
                        Decode.fail ("a baseline-relative receipt must carry an eligible, well-formed result: " ++ receipt.receiptId)

                _ ->
                    Decode.fail ("a baseline-relative receipt requires both a result and a binding: " ++ receipt.receiptId)


type alias ItemHead =
    { itemId : String
    , parentItemId : Maybe String
    , title : String
    , state : WorkState
    , dependencies : List String
    }


type alias ItemBody =
    { blockers : List String
    , evidenceRefs : List String
    , checkpoint : Maybe Checkpoint
    , nextAction : Maybe String
    , verificationCondition : Maybe String
    , pendingRequestRevision : Maybe Int
    , assuranceRequirement : AssuranceRequirement
    , attestations : List Attestation
    }


type alias ItemTail =
    { receipts : List Receipt
    , childItemIds : List String
    , withdrawalReason : Maybe String
    , yieldCount : Int
    , chargedRoundIds : List String
    , createdRevision : Int
    , updatedRevision : Int
    , allocation : ItemAllocation
    }


{-| ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01: the per-item allocation-boundary
accounting. Grouped in its own record because the decoder composes by arity,
and the tail already carries seven fields.
-}
type alias ItemAllocation =
    { expiryCount : Int
    , renewalCount : Int
    , renewalPending : Bool
    }


{-| ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01-CORRECTION-01 (W1).

The per-item allocation-boundary accounting is decoded STRICTLY when the
snapshot declares that it tracks allocation boundaries, and additively
otherwise.

A tracking-enabled snapshot CLAIMS authoritative allocation accounting, so its
COMPLETE field set must be present. Decoding an absent field as a zero would
turn a MISSING MEASUREMENT into a FABRICATED ZERO COUNT, and the adopted
ledger would then report it as committed accounting.

A legacy snapshot (no `allocationTracking` flag) predates the counters
entirely. It stays adoptable, and its allocation history is reported as
UNKNOWN rather than as a measured zero.

-}
decodeItemAllocation : Bool -> Decoder ItemAllocation
decodeItemAllocation tracking =
    if tracking then
        Decode.map3 ItemAllocation
            (Decode.field "expiryCount" Decode.int)
            (Decode.field "renewalCount" Decode.int)
            (Decode.field "renewalPending" Decode.bool)

    else
        Decode.map3 ItemAllocation
            -- Additive fields: a snapshot written before the counters existed
            -- decodes them as zero/false, and the ledger's own
            -- `allocationTracking` flag reports the history as UNKNOWN rather
            -- than as a measured zero.
            (Decode.oneOf
                [ Decode.field "expiryCount" Decode.int
                , Decode.succeed 0
                ]
            )
            (Decode.oneOf
                [ Decode.field "renewalCount" Decode.int
                , Decode.succeed 0
                ]
            )
            (Decode.oneOf
                [ Decode.field "renewalPending" Decode.bool
                , Decode.succeed False
                ]
            )


{-| ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-03 (DEV-03, W3): decode the
CURRENT applicability, defaulting to `Applicable` for snapshots written before
the field existed. A snapshot from an older build therefore keeps exactly its
incumbent semantics rather than being retroactively invalidated.

ACT-CLINEMM-DEV-02A-C3-C5 (W2/K08): this is an ADJACENT AUTHORITY-BEARING FIELD.
`Applicable` is what lets recorded executable evidence keep counting, so a
present-but-unrecognised value must not acquire `Applicable` through the
predecessor's unconditional `Decode.succeed Applicable` alternative. Presence is
now decided by `decodeOptionalField`; a present value must be exactly
`applicable` or a `not_applicable:<reason>` string.
-}
decodeApplicability : Decoder EvidenceApplicability
decodeApplicability =
    decodeOptionalField "qualificationApplicability" decodeApplicabilityValue
        |> Decode.map (Maybe.withDefault Applicable)


decodeApplicabilityValue : Decoder EvidenceApplicability
decodeApplicabilityValue =
    Decode.string
        |> Decode.andThen
            (\raw ->
                if raw == "applicable" then
                    Decode.succeed Applicable

                else if String.startsWith "not_applicable:" raw then
                    Decode.succeed (NotApplicable (String.dropLeft (String.length "not_applicable:") raw))

                else
                    Decode.fail ("unknown evidence applicability: " ++ raw)
            )


{-| ACT-CLINEMM-DEV-02A-C4-C1 (W1/F69): THE STRICT APPLICABILITY FOR A SNAPSHOT
THAT DECLARES ITEM-AUTHORITY COVERAGE.

`QualificationApplicability` is what lets a settled record keep counting, so an
ABSENT field on a CURRENT-schema snapshot is not a legacy omission — it is a
REMOVED authority field, and defaulting it to `Applicable` silently reactivates
evidence that had been withdrawn (`PROBE_APPLICABILITY_OMISSION`).

Presence is decided here and the value is then validated by exactly the same
parser the additive path uses: `decodeOptionalField` returns `Nothing` only when
the key does not exist, and this decoder turns that into a failure.
-}
decodeRequiredApplicability : Decoder EvidenceApplicability
decodeRequiredApplicability =
    decodeOptionalField "qualificationApplicability" decodeApplicabilityValue
        |> Decode.andThen
            (\maybe ->
                case maybe of
                    Just applicability ->
                        Decode.succeed applicability

                    Nothing ->
                        Decode.fail
                            "the snapshot declares item-authority coverage but qualificationApplicability is absent"
            )


decodeItemHead : Decoder ItemHead
decodeItemHead =
    Decode.map5 ItemHead
        (Decode.field "itemId" Decode.string)
        (Decode.maybe (Decode.field "parentItemId" Decode.string))
        (Decode.field "title" Decode.string)
        (Decode.field "state" decodeState)
        (Decode.field "dependencies" decodeStringList)


decodeItemBody : Bool -> Decoder ItemBody
decodeItemBody itemAuthoritiesRequired =
    Decode.map8 ItemBody
        (Decode.field "blockers" decodeStringList)
        (Decode.field "evidenceRefs" decodeStringList)
        (Decode.maybe (Decode.field "checkpoint" decodeCheckpoint))
        (Decode.maybe (Decode.field "nextAction" Decode.string))
        (Decode.maybe (Decode.field "verificationCondition" Decode.string))
        (Decode.oneOf
            [ Decode.maybe (Decode.field "pendingRequestRevision" Decode.int)
            , Decode.succeed Nothing
            ]
        )
        -- ACT-CLINEMM-DEV-02A-C4-C1 (W1/F69): a snapshot that DECLARES
        -- item-authority coverage must carry the committed assurance class for
        -- every item; only a snapshot that predates the marker keeps the
        -- additive legacy default.
        (if itemAuthoritiesRequired then
            decodeRequiredAssurance

         else
            decodeOptionalAssurance
        )
        (Decode.oneOf
            [ Decode.field "attestations" (Decode.list decodeAttestation)
            , Decode.succeed []
            ]
        )


decodeItemTail : Bool -> Decoder ItemTail
decodeItemTail tracking =
    Decode.map8 ItemTail
        (Decode.field "receipts" (Decode.list decodeReceipt))
        (Decode.field "childItemIds" decodeStringList)
        (Decode.maybe (Decode.field "withdrawalReason" Decode.string))
        (Decode.field "yieldCount" Decode.int)
        (Decode.oneOf
            [ Decode.field "chargedRoundIds" decodeStringList
            , Decode.succeed []
            ]
        )
        (Decode.field "createdRevision" Decode.int)
        (Decode.field "updatedRevision" Decode.int)
        (decodeItemAllocation tracking)


assembleItem : ItemHead -> ItemBody -> ItemTail -> EvidenceApplicability -> VerificationCriterion -> WorkItem
assembleItem head body tail applicability criterion =
    { itemId = head.itemId
    , parentItemId = head.parentItemId
    , title = head.title
    , state = head.state
    , dependencies = head.dependencies
    , blockers = body.blockers
    , evidenceRefs = body.evidenceRefs
    , checkpoint = body.checkpoint
    , nextAction = body.nextAction
    , verificationCondition = body.verificationCondition
    , conditionId = conditionIdFor body.verificationCondition
    , pendingRequestRevision = body.pendingRequestRevision
    , receipts = tail.receipts
    , assuranceRequirement = body.assuranceRequirement
    , criterion = criterion
    , attestations = body.attestations
    , childItemIds = tail.childItemIds
    , withdrawalReason = tail.withdrawalReason
    , yieldCount = tail.yieldCount
    , chargedRoundIds = tail.chargedRoundIds
    , createdRevision = tail.createdRevision
    , updatedRevision = tail.updatedRevision
    , expiryCount = tail.allocation.expiryCount
    , renewalCount = tail.allocation.renewalCount
    , renewalPending = tail.allocation.renewalPending
    , qualificationApplicability = applicability
    }


decodeItem : Bool -> Bool -> Decoder WorkItem
decodeItem tracking itemAuthoritiesRequired =
    Decode.map5 assembleItem
        decodeItemHead
        (decodeItemBody itemAuthoritiesRequired)
        (decodeItemTail tracking)
        -- ACT-CLINEMM-DEV-02A-C4-C1 (W1/F69): applicability is the SECOND
        -- authority-bearing item field, and it is held to the same
        -- schema-bound rule as the assurance class.
        (if itemAuthoritiesRequired then
            decodeRequiredApplicability

         else
            decodeApplicability
        )
        -- ACT-CLINEMM-VE-BRQ-04-B: the criterion is ADDITIVE and, when absent in
        -- a legacy snapshot, decodes as the incumbent `absolute` — never widening
        -- an obligation into a relative criterion by omission.
        decodeOptionalCriterion


decodeParent : Decoder ParentAuthority
decodeParent =
    Decode.map2 ParentAuthority
        (Decode.field "objective" Decode.string)
        (Decode.maybe (Decode.field "completionCondition" Decode.string))


decodeQuantum : Decoder Quantum
decodeQuantum =
    Decode.map2 Quantum
        (Decode.field "roundsUsed" Decode.int)
        (Decode.field "roundLimit" Decode.int)


{-| The persistence-restore surface. Strict: an unknown enum member or a
missing required field fails closed.

ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01-CORRECTION-01 (W1).

The ALLOCATION COVERAGE is resolved BEFORE the items are decoded, because the
coverage flags decide whether the allocation counters are decoded STRICTLY
(the complete field set is required) or ADDITIVELY (a legacy snapshot, whose
counters are simply absent).

Three coverage states are accepted:

  - LEGACY: neither coverage flag is present. The snapshot predates the
    counters, stays adoptable, and its allocation history is reported as
    UNKNOWN rather than as a fabricated zero.

  - TRACKED: `allocationTracking` is `true` and `allocationHistoryComplete` is
    present. Every item must then carry the COMPLETE allocation field set.

  - UNTRACKED: both flags are present and `false`.

Everything else fails closed:

  - a malformed flag (present, but not a boolean);
  - a half-declared coverage set (one flag present, the other absent);
  - CONTRADICTORY flags: `allocationHistoryComplete` is `true` while
    `allocationTracking` is not `true`, because a history cannot be complete
    when allocation boundaries are not tracked at all;
  - a tracking-enabled snapshot whose items lack the complete field set.

-}
modelDecoder : Decoder Model
modelDecoder =
    Decode.value
        |> Decode.andThen decodeWholeModel


decodeWholeModel : Value -> Decoder Model
decodeWholeModel whole =
    case
        ( resolveAllocationCoverage whole
        , resolveQualificationAuthority whole
        , resolveItemAuthorityCoverage whole
        )
    of
        ( Err message, _, _ ) ->
            Decode.fail message

        ( _, Err message, _ ) ->
            Decode.fail message

        ( _, _, Err message ) ->
            Decode.fail message

        ( Ok coverage, Ok authority, Ok itemAuthoritiesRequired ) ->
            Decode.decodeValue decodeModelHead whole
                |> Result.mapError Decode.errorToString
                |> Result.andThen
                    (\head ->
                        Decode.decodeValue (decodeModelBody coverage.tracking itemAuthoritiesRequired) whole
                            |> Result.mapError Decode.errorToString
                            |> Result.andThen
                                (\body ->
                                    Decode.decodeValue (decodeModelTail authority) whole
                                        |> Result.mapError Decode.errorToString
                                        |> Result.andThen
                                            (\tail ->
                                                Decode.decodeValue decodeOptionalQualificationEvidence whole
                                                    |> Result.mapError Decode.errorToString
                                                    |> Result.andThen
                                                        (\evidence ->
                                                            Decode.decodeValue decodeOptionalQualificationAuthority whole
                                                                |> Result.mapError Decode.errorToString
                                                                |> Result.map
                                                                    (\currentAuthority ->
                                                                        assembleModel head body tail evidence currentAuthority
                                                                    )
                                                        )
                                            )
                                )
                    )
                |> (\result ->
                    case result of
                        Ok model ->
                            if List.all allocationCoherent model.items then
                                if legacyVersionCarriesRelativeState model then
                                    Decode.fail
                                        ("a legacy schema version ("
                                            ++ String.fromInt model.schemaVersion
                                            ++ ") must not admit baseline-relative criterion/result/binding state; a relative-capable snapshot must be schema version "
                                            ++ String.fromInt relativeSchemaVersion
                                        )

                                else
                                    Decode.succeed model

                            else
                                Decode.fail
                                    ("allocation counters contradict the pending renewal marker for at least one item of session "
                                        ++ model.sessionId
                                    )

                        Err message ->
                            Decode.fail message
                )


{-| ACT-CLINEMM-VE-BRQ-04-B-C1 — LEGACY VERSION MUST NEVER ADMIT RELATIVE STATE.

A snapshot whose `schemaVersion` is BELOW the relative-capable schema (i.e. a
legacy v2/v3 record) must carry NO baseline-relative criterion/result/binding.
If it does, the record is a relative-capable snapshot MISLABELLED with a legacy
version — exactly the shape an older v3 reader accepts while silently dropping
the relative meaning. It is refused at decode, never normalised.

A genuine legacy record simply has no relative fields (they decode as
`AbsoluteCriterion` / `Nothing`), so this check never fires for real legacy data.
-}
legacyVersionCarriesRelativeState : Model -> Bool
legacyVersionCarriesRelativeState model =
    (model.schemaVersion < relativeSchemaVersion) && relativeStateShouldBeV4 model


{-| ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01-CORRECTION-01 (W1).

The counter / pending-marker relationships of ONE item.

A renewal consumes the expiry that armed the pending marker, so renewals can
never outnumber expirations. The pending marker means exactly "an expiration
of THIS item has not been renewed yet", so while it is armed at least one
expiration is still unrenewed, and while it is clear every expiration has been
renewed.

The host-side validator enforces the same rule, so a snapshot that contradicts
itself cannot be adopted even if it reaches the kernel directly.

-}
allocationCoherent : WorkItem -> Bool
allocationCoherent item =
    if item.renewalCount > item.expiryCount then
        False

    else if item.renewalPending then
        item.renewalCount < item.expiryCount

    else
        item.renewalCount == item.expiryCount


type alias AllocationCoverage =
    { tracking : Bool
    , historyComplete : Bool
    }


{-| The tri-state of one coverage flag: absent (legacy), present, or present
but malformed.

ABSENCE and MALFORMEDNESS are distinguished deliberately. An absent flag is a
legacy snapshot that stays adoptable; a malformed flag is corrupt state and
fails closed.

-}
type CoverageFlag
    = CoverageAbsent
    | CoveragePresent Bool
    | CoverageMalformed String


readCoverageFlag : Value -> String -> CoverageFlag
readCoverageFlag whole name =
    case Decode.decodeValue (Decode.field name Decode.value) whole of
        Err _ ->
            -- ABSENT: the field does not exist at all.
            CoverageAbsent

        Ok raw ->
            case Decode.decodeValue Decode.bool raw of
                Ok flag ->
                    CoveragePresent flag

                Err _ ->
                    -- MALFORMED: the field exists but is not a boolean.
                    CoverageMalformed
                        ("allocation coverage flag "
                            ++ name
                            ++ " is present but is not a boolean"
                        )


resolveAllocationCoverage : Value -> Result String AllocationCoverage
resolveAllocationCoverage whole =
    case ( readCoverageFlag whole "allocationTracking"
         , readCoverageFlag whole "allocationHistoryComplete"
         ) of
        ( CoverageMalformed message, _ ) ->
            Err message

        ( _, CoverageMalformed message ) ->
            Err message

        ( trackingFlag, historyFlag ) ->
            validateAllocationCoverage trackingFlag historyFlag


validateAllocationCoverage : CoverageFlag -> CoverageFlag -> Result String AllocationCoverage
validateAllocationCoverage trackingFlag historyFlag =
    case ( trackingFlag, historyFlag ) of
        ( CoverageMalformed message, _ ) ->
            Err message

        ( _, CoverageMalformed message ) ->
            Err message

        ( CoverageAbsent, CoverageAbsent ) ->
            -- LEGACY: a snapshot written before the counters existed.
            Ok
                { tracking = False
                , historyComplete = False
                }

        ( CoveragePresent tracking, CoveragePresent historyComplete ) ->
            if historyComplete && not tracking then
                -- CONTRADICTORY: a complete history without tracking.
                Err
                    ("allocation coverage is contradictory: allocationHistoryComplete is true while allocationTracking is false"
                    )

            else
                Ok
                    { tracking = tracking
                    , historyComplete = historyComplete
                    }

        ( CoverageAbsent, CoveragePresent _ ) ->
            -- HALF-DECLARED: the coverage set is incomplete.
            Err
                ("allocation coverage is half-declared: allocationTracking is absent while allocationHistoryComplete is present"
                )

        ( CoveragePresent _, CoverageAbsent ) ->
            -- HALF-DECLARED: the coverage set is incomplete.
            Err
                ("allocation coverage is half-declared: allocationHistoryComplete is absent while allocationTracking is present"
                )


{-| ACT-CLINEMM-DEV-02A-C4-C1 (W1/F69): THE ITEM-AUTHORITY COVERAGE MARKER.

`assuranceRequirement` and `qualificationApplicability` are the two
AUTHORITY-BEARING item fields. The current encoder emits BOTH for every item,
but until this ACT nothing declared that on the wire, so the decoder could not
tell a GENUINE HISTORICAL snapshot (whose omission is legitimate) apart from a
CURRENT snapshot whose committed authority field was REMOVED. Measured at ENTRY,
deleting one field silently downgraded `executable_verification` to
`host_verification` and silently reactivated a withdrawn applicability.

The marker is read as the SAME tri-state as the incumbent allocation coverage
flags — absent / present / malformed — so ABSENCE and MALFORMEDNESS are
distinguished rather than conflated:

  - ABSENT: the snapshot predates this ACT. The item fields are decoded
    ADDITIVELY, exactly as before, so every genuine historical snapshot keeps
    its incumbent semantics and no new historical default is introduced.

  - PRESENT `false`: the snapshot declares that it carries NO item-authority
    coverage, so the additive behaviour applies — the same reading the
    incumbent `qualificationCoverage = false` marker takes.

  - PRESENT `true`: the snapshot declares that it BELONGS to the
    item-authority-aware schema, so EVERY item MUST carry both authority fields
    and a missing one is a CORRUPTED snapshot that FAILS CLOSED. It is never
    reinterpreted as a legacy omission.

  - MALFORMED or duplicated: corrupt state, refused.

HONEST LIMIT: this discriminator closes the case the ACT's witness contract
names — deletion of a committed authority field from a snapshot that still
declares item-authority coverage. A producer that strips the marker as well is
indistinguishable from a genuine historical snapshot; that is the same residual
the incumbent `qualificationCoverage` marker carries, and closing it would
require an authenticated producer, which is out of this ACT's scope.

-}
resolveItemAuthorityCoverage : Value -> Result String Bool
resolveItemAuthorityCoverage whole =
    case Decode.decodeValue (Decode.keyValuePairs Decode.value) whole of
        Err _ ->
            Err "the ledger snapshot is not a JSON object"

        Ok fields ->
            case List.filter (\( key, _ ) -> key == "itemAuthorityCoverage") fields of
                [] ->
                    -- LEGACY: the snapshot predates this ACT.
                    Ok False

                [ ( _, raw ) ] ->
                    case Decode.decodeValue Decode.bool raw of
                        Ok flag ->
                            Ok flag

                        Err _ ->
                            Err "item-authority coverage marker is present but is not a boolean"

                _ ->
                    Err "duplicate item-authority coverage marker"


type alias ModelHead =
    { schemaVersion : Int
    , sessionId : String
    , taskId : String
    , revision : Int
    , status : LedgerStatus
    }


type alias ModelBody =
    { parent : Maybe ParentAuthority
    , items : List WorkItem
    , activeItemId : Maybe String
    , quantum : Quantum
    }


type alias ModelTail =
    { suspended : Bool
    , lastTransitionId : Maybe String
    , terminalReason : Maybe String
    , completionPolicy : CompletionPolicy
    , qualificationRequirement : QualificationRequirement
    , qualificationCoverage : Bool
    , allocationTracking : Bool
    , allocationHistoryComplete : Bool
    }


decodeModelHead : Decoder ModelHead
decodeModelHead =
    Decode.map5 ModelHead
        (Decode.field "schemaVersion" Decode.int)
        (Decode.field "sessionId" Decode.string)
        (Decode.field "taskId" Decode.string)
        (Decode.field "revision" Decode.int)
        (Decode.field "status" decodeStatus)


decodeModelBody : Bool -> Bool -> Decoder ModelBody
decodeModelBody tracking itemAuthoritiesRequired =
    Decode.map4 ModelBody
        (Decode.maybe (Decode.field "parent" decodeParent))
        (Decode.field "items" (Decode.list (decodeItem tracking itemAuthoritiesRequired)))
        (Decode.maybe (Decode.field "activeItemId" Decode.string))
        (Decode.field "quantum" decodeQuantum)


decodeModelTail : QualificationAuthority -> Decoder ModelTail
decodeModelTail authority =
    Decode.map8 ModelTail
        (Decode.field "suspended" Decode.bool)
        (Decode.maybe (Decode.field "lastTransitionId" Decode.string))
        (Decode.maybe (Decode.field "terminalReason" Decode.string))
        decodeOptionalPolicy
        -- ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
        -- -CORRECTION-01 (W1): the qualification authority and its coverage
        -- marker are resolved TOGETHER, because the invariant couples them, and
        -- they are supplied to the tail already RESOLVED.
        (Decode.succeed authority.requirement)
        (Decode.succeed authority.coverage)
        -- ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01: additive fields. A snapshot
        -- written before the counters existed decodes them as `False`, so its
        -- allocation history is reported as UNKNOWN and never as a zero.
        (Decode.oneOf
            [ Decode.field "allocationTracking" Decode.bool
            , Decode.succeed False
            ]
        )
        (Decode.oneOf
            [ Decode.field "allocationHistoryComplete" Decode.bool
            , Decode.succeed False
            ]
        )


{-| ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
-CORRECTION-01 (W1): THE QUALIFICATION AUTHORITY AND ITS COVERAGE MARKER,
resolved together.

The authority field and the coverage marker are COUPLED, so they cannot be
decoded independently:

  - MARKER ABSENT: the snapshot predates this ACT. The authority field is
    absent too, and the session is LEGACY — it keeps its original behaviour.

    MARKER ABSENT BUT THE AUTHORITY FIELD PRESENT: this is a TRANSITIONAL
    snapshot — written by EQI-02 BEFORE the coverage marker existed, so it
    carries a REAL, recognised authority but no marker. It is NOT legacy: it
    carries qualification authority, so the resolved coverage is TRUE and the
    authority is preserved verbatim. The transitional snapshot therefore stays
    adoptable AND keeps its authority across any number of restorations.

  - MARKER PRESENT: the snapshot belongs to the qualification-aware schema, so
    the authority field MUST be present. An absent authority field is a
    CORRUPTED qualification-bearing session and the decode FAILS CLOSED, so it
    can never be silently downgraded to legacy.

  - MARKER PRESENT with an unrecognised authority value: also FAILS CLOSED.

The marker is read as a tri-state (absent / present / malformed), exactly like
the incumbent allocation coverage flags, so a malformed marker is corrupt state
rather than an absent one.

THE COVERAGE MARKER MEANS "THIS SNAPSHOT CARRIES QUALIFICATION AUTHORITY".

That is the only reading that makes the encoder and the decoder inverses of each
other, and it is what keeps the transitional EQI-02 snapshot adoptable. The
predecessor reported `coverage = False` for a transitional snapshot, which
conflated two genuinely different states — a LEGACY snapshot (no authority at
all) and a TRANSITIONAL one (a real, recognised authority that simply predates
the marker). Conflating them made the authority disappear on the next persist,
because the encoder omits the authority field whenever the coverage is not
declared.
-}
type alias QualificationAuthority =
    { requirement : QualificationRequirement
    , coverage : Bool
    }


resolveQualificationAuthority : Value -> Result String QualificationAuthority
resolveQualificationAuthority whole =
    case Decode.decodeValue (Decode.keyValuePairs Decode.value) whole of
        Err _ ->
            Err "the ledger snapshot is not a JSON object"

        Ok fields ->
            let
                marker =
                    case
                        List.filter
                            (\( key, _ ) ->
                                key == "qualificationCoverage"
                            )
                            fields
                    of
                        [] ->
                            CoverageAbsent

                        [ ( _, raw ) ] ->
                            case Decode.decodeValue Decode.bool raw of
                                Ok flag ->
                                    CoveragePresent flag

                                Err _ ->
                                    CoverageMalformed "qualification coverage marker is present but is not a boolean"

                        _ ->
                            CoverageMalformed "duplicate qualification coverage marker"

                authorityFields =
                    List.filter
                        (\( key, _ ) ->
                            key == "qualificationRequirement"
                        )
                        fields
            in
            case marker of
                CoverageMalformed message ->
                    Err message

                CoverageAbsent ->
                    -- A snapshot written before this ACT. It may carry no
                    -- authority field at all (legacy) — and if it DOES carry
                    -- one, it is still VALIDATED, so a corrupted value never
                    -- slips through on the historical path either.
                    case authorityFields of
                        [] ->
                            -- LEGACY: no authority at all. The snapshot does not
                            -- carry qualification coverage, so its authority is
                            -- the legacy default and the round trip is stable.
                            Ok
                                { requirement = NoExecutableQualificationRequired
                                , coverage = False
                                }

                        [ ( _, raw ) ] ->
                            case Decode.decodeValue decodeQualificationRequirement raw of
                                Ok requirement ->
                                    -- TRANSITIONAL: the snapshot carries a REAL,
                                    -- recognised authority but predates the
                                    -- coverage marker. It DOES carry
                                    -- qualification coverage, so the coverage is
                                    -- TRUE and the authority is preserved
                                    -- verbatim: the encoder then re-emits the
                                    -- authority field, and the next restoration
                                    -- resolves it again. The transitional
                                    -- snapshot therefore survives ANY number of
                                    -- consecutive restorations with its
                                    -- authority intact.
                                    Ok
                                        { requirement = requirement
                                        , coverage = True
                                        }

                                Err decodeError ->
                                    Err (Decode.errorToString decodeError)

                        _ ->
                            Err "duplicate qualification requirement field"

                CoveragePresent False ->
                    -- The marker is present and says the snapshot does NOT carry
                    -- qualification authority AT ALL.
                    --
                    -- The authority field may still be PRESENT, because the
                    -- authority is a definite value of the model and the
                    -- encoder emits it unconditionally: the host-facing model
                    -- projection IS the authority record. What the marker
                    -- declares is that the snapshot carries NO qualification
                    -- coverage, so the authority MUST then be the LEGACY
                    -- DEFAULT (`none`) — a REQUIREMENT alongside the marker
                    -- would be a genuine contradiction, and a contradiction
                    -- fails closed.
                    case authorityFields of
                        [] ->
                            Ok
                                { requirement = NoExecutableQualificationRequired
                                , coverage = False
                                }

                        [ ( _, raw ) ] ->
                            case Decode.decodeValue decodeQualificationRequirement raw of
                                Ok requirement ->
                                    case requirement of
                                        NoExecutableQualificationRequired ->
                                            Ok
                                                { requirement = requirement
                                                , coverage = False
                                                }

                                        ExecutableQualificationRequired ->
                                            Err
                                                "qualification authority is present while the coverage marker declares no coverage"

                                Err decodeError ->
                                    Err (Decode.errorToString decodeError)

                        _ ->
                            Err "duplicate qualification requirement field"

                CoveragePresent True ->
                    -- The snapshot claims qualification coverage, so the
                    -- authority field MUST be present and recognised.
                    case authorityFields of
                        [] ->
                            Err
                                "qualification coverage is declared but the qualification authority field is absent"

                        [ ( _, raw ) ] ->
                            case Decode.decodeValue decodeQualificationRequirement raw of
                                Ok requirement ->
                                    Ok
                                        { requirement = requirement
                                        , coverage = True
                                        }

                                Err decodeError ->
                                    Err (Decode.errorToString decodeError)

                        _ ->
                            Err "duplicate qualification requirement field"


assembleModel : ModelHead -> ModelBody -> ModelTail -> Maybe QualificationEvidence -> Maybe QualificationEvidence -> Model
assembleModel head body tail evidence authority =
    { schemaVersion = head.schemaVersion
    , sessionId = head.sessionId
    , taskId = head.taskId
    , revision = head.revision
    , status = head.status
    , parent = body.parent
    , items = body.items
    , activeItemId = body.activeItemId
    , quantum = body.quantum
    , suspended = tail.suspended
    , lastTransitionId = tail.lastTransitionId
    , terminalReason = tail.terminalReason
    , completionPolicy = tail.completionPolicy
    , qualificationRequirement = tail.qualificationRequirement
    -- ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03,
    -- W3): the CONDITION-BOUND qualification evidence of a restored snapshot.
    -- An ABSENT field means the snapshot predates EQI-03, so there is simply
    -- no recorded evidence and the qualification stays UNPROVEN.
    , qualificationEvidence = evidence
    -- ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1
    -- (EQI-03-C1, W1): A RESTORATION CARRIES HISTORY, NOT AUTHORITY.
    --
    -- The predecessor derived the qualification status from the restored
    -- `qualificationEvidence`, so a persisted — or fabricated — passing record
    -- became CURRENT authority after a restore, with no fresh authorized
    -- verification (F02).
    --
    -- The corrected restore keeps the historical record (nothing is
    -- rewritten) but establishes NO current authority: the qualification is
    -- UNPROVEN until the host runs the authorized predicate again in THIS
    -- process and records an applicable passing observation.
    --
    -- The REQUIREMENT is conserved (it is `tail.qualificationRequirement`), so
    -- a restored qualification-required task still requires qualification.
    --
    -- ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1 (EQI-03-C1,
    -- W0/W1, conservation): the authority DECODES faithfully from a live
    -- snapshot, so the kernel can observe its own current authority during a
    -- transition. The "history, not authority" policy is therefore enforced
    -- HERE, at the load-time transition, and not in the decoder. Enforcing it
    -- in the decoder made the authority unobservable to the kernel's own
    -- `evaluate_completion`, so a genuinely satisfied qualification was
    -- evaluated as unproven and the run terminated as a qualification dead end.
    , qualificationAuthority = authority
    , qualificationCoverage = tail.qualificationCoverage
    , allocationTracking = tail.allocationTracking
    , allocationHistoryComplete = tail.allocationHistoryComplete
    }



-- ---------------------------------------------------------------------------
-- Inbound message decoder
-- ---------------------------------------------------------------------------


decodeItemSpec : Decoder ItemSpec
decodeItemSpec =
    Decode.map8 ItemSpec
        (Decode.field "itemId" Decode.string)
        (Decode.maybe (Decode.field "parentItemId" Decode.string))
        (Decode.field "title" Decode.string)
        (Decode.oneOf
            [ Decode.field "dependencies" decodeStringList
            , Decode.succeed []
            ]
        )
        (Decode.maybe (Decode.field "verificationCondition" Decode.string))
        (Decode.maybe (Decode.field "nextAction" Decode.string))
        decodeOptionalAssurance
        -- ACT-CLINEMM-VE-BRQ-04-B: the production initialization path admits
        -- ONLY the incumbent absolute criterion; a baseline-relative criterion
        -- fails closed here so no model-facing route can self-authorize it.
        decodeAdmittedCriterion


{-| ACT-CLINEMM-VE-BRQ-04-C2 — THE HOST-OWNED RELATIVE ADMISSION ITEM DECODER.

This is the ONLY decoder that admits a `baseline_relative` criterion, and it is
reachable ONLY through the host-owned `admit_relative_obligation` operation
below. The ordinary production initialization/breakdown path keeps using
`decodeItemSpec` (through `decodeAdmittedCriterion`), so the previously
qualified refusal of a relative criterion there is unchanged.

Presence and value are decided separately: an ABSENT criterion decodes as the
incumbent `AbsoluteCriterion` and the transition refuses it on this route
(`RelativeAdmissionRequiresRelativeCriterion`), while a PRESENT but unknown
value fails the whole decode closed.
-}
decodeRelativeAdmissionItemSpec : Decoder ItemSpec
decodeRelativeAdmissionItemSpec =
    Decode.map8 ItemSpec
        (Decode.field "itemId" Decode.string)
        (Decode.maybe (Decode.field "parentItemId" Decode.string))
        (Decode.field "title" Decode.string)
        (Decode.oneOf
            [ Decode.field "dependencies" decodeStringList
            , Decode.succeed []
            ]
        )
        (Decode.maybe (Decode.field "verificationCondition" Decode.string))
        (Decode.maybe (Decode.field "nextAction" Decode.string))
        decodeOptionalAssurance
        decodeOptionalCriterion


decodeItemSpecs : Decoder (List ItemSpec)
decodeItemSpecs =
    -- ACT-CLINEMM-VE-BRQ-04-B-C3 (R08 — RED/GREEN): PRESENCE IS NOT VALIDITY.
    --
    -- `Decode.oneOf [ field "items" (list decodeItemSpec), succeed [] ]` conflated
    -- an ABSENT optional field with a PRESENT but REFUSED item spec: when
    -- `decodeItemSpec` failed (e.g. the production ingress refusal of a
    -- `baseline_relative` criterion in `decodeAdmittedCriterion`), `oneOf` fell
    -- through to `succeed []`, so the host-facing initialize/breakdown
    -- SILENTLY SUCCEEDED with an empty item list instead of failing closed —
    -- the refused proposal was dropped and the transition was committed.
    --
    -- `decodeOptionalField` decides PRESENCE first and validates the VALUE only
    -- when the field is present (the incumbent pattern used for every other
    -- optional-but-validated field): an absent field still yields `[]`, while a
    -- present, refused or malformed spec now fails the WHOLE decode closed.
    decodeOptionalField "items" (Decode.list decodeItemSpec)
        |> Decode.map (Maybe.withDefault [])


decodeDisposition : Decoder QuantumDisposition
decodeDisposition =
    Decode.field "disposition" Decode.string
        |> Decode.andThen
            (\raw ->
                case raw of
                    "continue" ->
                        Decode.succeed QuantumContinue

                    "yield" ->
                        Decode.succeed QuantumYield

                    "block" ->
                        Decode.oneOf
                            [ Decode.map QuantumBlock (Decode.field "reason" Decode.string)
                            , Decode.succeed (QuantumBlock "unspecified")
                            ]

                    "refine" ->
                        Decode.succeed QuantumRefine

                    other ->
                        Decode.fail ("unknown quantum disposition: " ++ other)
            )


{-| Inbound operations. Each tag maps to exactly one kernel operation.
Unknown tags fail closed.
-}
decoder : Decoder Msg
decoder =
    Decode.field "tag" Decode.string
        |> Decode.andThen
            (\tag ->
                case tag of
                    "initialize" ->
                        -- ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-
                        -- CONSERVATION-01 (EQI-02): the ninth field is the
                        -- host-owned qualification requirement.
                        --
                        -- Elm 0.19.2 has no `Decode.map9`, so the payload is
                        -- assembled from a `map8` and the ninth field through a
                        -- nested `map2`.
                        --
                        -- ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-
                        -- CONSERVATION-01-CORRECTION-01 (W1): the requirement is
                        -- decoded by `decodeQualificationRequirement`, which
                        -- validates the VALUE and fails closed on an
                        -- unrecognised one. An ABSENT requirement is the legacy
                        -- default, because admission may legitimately omit it.
                        --
                        -- PRESENCE IS DECIDED SEPARATELY FROM VALUE VALIDATION:
                        -- `Decode.oneOf [Decode.field ..., Decode.succeed ...]`
                        -- would accept an INVALID-PRESENT value, because the
                        -- unconditional `succeed` alternative succeeds for
                        -- every input — the very fail-open defect this ACT
                        -- corrects. `decodeOptionalAdmissionRequirement`
                        -- therefore accepts ONLY an absent field.
                        Decode.map2
                            (\base qualificationRequirement ->
                                { base | qualificationRequirement = qualificationRequirement }
                            )
                            (Decode.map8
                                (\sessionId taskId objective completionCondition roundLimit items completionPolicy rootAssurance ->
                                    InitPayload sessionId taskId objective completionCondition roundLimit items completionPolicy rootAssurance NoExecutableQualificationRequired
                                )
                                (Decode.field "sessionId" Decode.string)
                                (Decode.field "taskId" Decode.string)
                                (Decode.field "objective" Decode.string)
                                (Decode.maybe (Decode.field "completionCondition" Decode.string))
                                (Decode.oneOf
                                    [ Decode.field "roundLimit" Decode.int
                                    , Decode.succeed initialQuantumLimit
                                    ]
                                )
                                decodeItemSpecs
                                decodeOptionalPolicy
                                decodeRootAssurance
                            )
                            decodeOptionalAdmissionRequirement
                            |> Decode.map Initialize

                    "restore_snapshot" ->
                        Decode.field "snapshot" modelDecoder
                            |> Decode.map RestoreSnapshot

                    "propose_breakdown" ->
                        Decode.map3 BreakdownPayload
                            (Decode.field "expectRevision" Decode.int)
                            (Decode.field "parentItemId" Decode.string)
                            decodeItemSpecs
                            |> Decode.map ProposeBreakdown

                    "decompose_item" ->
                        Decode.map3 DecomposePayload
                            (Decode.field "expectRevision" Decode.int)
                            (Decode.field "itemId" Decode.string)
                            decodeItemSpecs
                            |> Decode.map DecomposeItem

                    "select_item" ->
                        Decode.map2 SelectPayload
                            (Decode.field "expectRevision" Decode.int)
                            (Decode.field "itemId" Decode.string)
                            |> Decode.map SelectItem

                    "observe_progress" ->
                        Decode.map4 ObservePayload
                            (Decode.field "expectRevision" Decode.int)
                            (Decode.field "itemId" Decode.string)
                            (Decode.oneOf
                                [ Decode.field "evidenceRefs" decodeStringList
                                , Decode.succeed []
                                ]
                            )
                            (Decode.oneOf
                                [ Decode.field "evidenceBearing" Decode.bool
                                , Decode.succeed False
                                ]
                            )
                            |> Decode.map ObserveProgress

                    "checkpoint_item" ->
                        Decode.map6 CheckpointPayload
                            (Decode.field "expectRevision" Decode.int)
                            (Decode.field "itemId" Decode.string)
                            (Decode.field "checkpointId" Decode.string)
                            (Decode.field "summary" Decode.string)
                            (Decode.oneOf
                                [ Decode.field "evidenceRefs" decodeStringList
                                , Decode.succeed []
                                ]
                            )
                            (Decode.maybe (Decode.field "nextAction" Decode.string))
                            |> Decode.map CheckpointItem

                    "yield_quantum" ->
                        Decode.map3 YieldPayload
                            (Decode.field "expectRevision" Decode.int)
                            (Decode.field "itemId" Decode.string)
                            decodeDisposition
                            |> Decode.map YieldQuantum

                    "block_item" ->
                        Decode.map3 BlockPayload
                            (Decode.field "expectRevision" Decode.int)
                            (Decode.field "itemId" Decode.string)
                            (Decode.oneOf
                                [ Decode.field "blockers" decodeStringList
                                , Decode.succeed []
                                ]
                            )
                            |> Decode.map BlockItem

                    "unblock_item" ->
                        Decode.map3 UnblockPayload
                            (Decode.field "expectRevision" Decode.int)
                            (Decode.field "itemId" Decode.string)
                            (Decode.oneOf
                                [ Decode.field "resolved" decodeStringList
                                , Decode.succeed []
                                ]
                            )
                            |> Decode.map UnblockItem

                    "request_verification" ->
                        Decode.map2 RequestVerificationPayload
                            (Decode.field "expectRevision" Decode.int)
                            (Decode.field "itemId" Decode.string)
                            |> Decode.map RequestVerification

                    -- ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01
                    -- (EQI-03, W3): the HOST-to-KERNEL qualification transition.
                    --
                    -- It is decoded from the SAME operation channel as every
                    -- other kernel operation, but NO model-facing tool exposes
                    -- it, so a model turn cannot post one.
                    "record_qualification_evidence" ->
                        Decode.map2 RecordQualificationEvidencePayload
                            (Decode.field "expectRevision" Decode.int)
                            (Decode.field "evidence" decodeQualificationEvidence)
                            |> Decode.map RecordQualificationEvidence

                    -- ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1
                    -- (EQI-03-C1, W1): the HOST-to-KERNEL qualification
                    -- REVOCATION.
                    --
                    -- It is decoded from the SAME operation channel as every
                    -- other kernel operation, but NO model-facing tool exposes
                    -- it, so a model turn can neither grant nor revoke
                    -- qualification.
                    "invalidate_qualification_evidence" ->
                        Decode.map3 InvalidateQualificationEvidencePayload
                            (Decode.field "expectRevision" Decode.int)
                            (Decode.field "reason" Decode.string)
                            -- DEV-03 W3: absent means the incumbent task-level
                            -- revocation, so every existing caller keeps its
                            -- exact behaviour.
                            (Decode.maybe (Decode.field "itemId" Decode.string))
                            |> Decode.map InvalidateQualificationEvidence

                    "consume_verification" ->
                        Decode.map ConsumeVerificationPayload
                            (Decode.field "expectRevision" Decode.int)
                            |> andMap (Decode.field "itemId" Decode.string)
                            |> andMap (Decode.field "receiptId" Decode.string)
                            |> andMap (Decode.field "source" decodeSource)
                            |> andMap (Decode.field "verdict" decodeVerdict)
                            |> andMap (Decode.field "conditionId" Decode.string)
                            |> andMap (Decode.field "requestRevision" Decode.int)
                            |> andMap decodeOptionalCriterion
                            |> andMap decodeNullableRelativeResult
                            |> andMap decodeNullableRelativeBinding
                            |> Decode.map ConsumeVerification

                    "attest_semantic_completion" ->
                        Decode.map8 AttestPayload
                            (Decode.field "expectRevision" Decode.int)
                            (Decode.field "itemId" Decode.string)
                            (Decode.field "attestationId" Decode.string)
                            (Decode.field "conditionId" Decode.string)
                            (Decode.field "requestRevision" Decode.int)
                            (Decode.field "account" Decode.string)
                            (Decode.field "evidence"
                                (Decode.map2 AttestEvidence
                                    (Decode.oneOf
                                        [ Decode.field "resolved" decodeStringList
                                        , Decode.succeed []
                                        ]
                                    )
                                    (Decode.oneOf
                                        [ Decode.field "unresolved" decodeStringList
                                        , Decode.succeed []
                                        ]
                                    )
                                )
                            )
                            (Decode.oneOf
                                [ Decode.field "limitations" decodeStringList
                                , Decode.succeed []
                                ]
                            )
                            |> Decode.map AttestCompletion

                    "record_round" ->
                        Decode.map3 RoundPayload
                            (Decode.field "expectRevision" Decode.int)
                            (Decode.field "itemId" Decode.string)
                            (Decode.field "roundId" Decode.string)
                            |> Decode.map RecordRound

                    "withdraw_item" ->
                        Decode.map3 WithdrawPayload
                            (Decode.field "expectRevision" Decode.int)
                            (Decode.field "itemId" Decode.string)
                            (Decode.field "reason" Decode.string)
                            |> Decode.map WithdrawItem

                    "cancel" ->
                        Decode.map2 CancelPayload
                            (Decode.field "expectRevision" Decode.int)
                            (Decode.field "reason" Decode.string)
                            |> Decode.map Cancel

                    "suspend" ->
                        Decode.succeed Suspend

                    "resume" ->
                        Decode.succeed Resume

                    "evaluate_completion" ->
                        Decode.succeed EvaluateCompletion

                    -- ACT-CLINEMM-DEV-02A-C4-C1 (W3.5/F71): the bounded,
                    -- side-effect-free compatibility probe. It takes no payload
                    -- because it declares nothing about the ledger.
                    "declare_protocol_capabilities" ->
                        Decode.succeed DeclareProtocolCapabilities

                    -- ACT-CLINEMM-VE-BRQ-04-C2 — THE HOST-OWNED BASELINE-RELATIVE
                    -- OBLIGATION ADMISSION.
                    --
                    -- Deliberately a SEPARATE operation from initialize /
                    -- propose_breakdown / decompose_item: those keep refusing a
                    -- baseline-relative criterion (`decodeAdmittedCriterion`), so the
                    -- previously qualified default-off ingress barrier is unchanged.
                    -- This operation is posted only by the host coordinator.
                    "admit_relative_obligation" ->
                        Decode.map5 AdmitRelativeObligationPayload
                            (Decode.field "expectRevision" Decode.int)
                            (Decode.field "parentItemId" Decode.string)
                            (Decode.field "sessionId" Decode.string)
                            (Decode.field "taskId" Decode.string)
                            (Decode.field "item" decodeRelativeAdmissionItemSpec)
                            |> Decode.map AdmitRelativeObligation

                    other ->
                        Decode.fail ("unknown task work ledger operation: " ++ other)
            )
