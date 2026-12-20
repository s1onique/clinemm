# ACT-CLINEMM-VE-BRQ-04 — W1 Characterization of the Selected Route (before relative credit)

Source-established characterization at ENTRY_HEAD
`5e8dbe5b35e6439b6fe70e6af4778947f680bdba`. Classification: STATIC_INSPECTION of the
selected production seams plus the actual canonical formal gate run (see receipt).

## 1. Genuine failing committed subject stays non-pass; clean subject eligible (incumbent absolute route)

- `settleObligationFromExecutableEvidence` (`obligation-verification-settlement.ts`,
  step (7)) refuses any receipt whose `outcome !== "pass"`:
  `{ kind: "refused", reason: "outcome_not_pass" }`. A completed failing committed
  subject therefore remains non-pass under the incumbent absolute evidence and
  settlement route. (Unchanged incumbent; no relative credit exists on this path.)
- A clean authorized subject whose receipt `outcome === "pass"`, bound subject,
  predicate, workspace and request all match reaches
  `coordinator.consumeVerification(itemId, receiptId, "executed_check",
  "verified", conditionId, requestRevision)` -> kernel `WorkState.Verified`.

## 2. BRQ-03-C1 paired admission is EVIDENCE-ONLY (observed absent capability)

`BroPairedEvidenceAuthority` (`baseline-relative-observation.ts`) exposes
`captureObservation`, `establishBaselineEpoch`, `replaceBaseline`,
`authorizeComparison`, `launchAuthorizedCandidate`, `admitPairedEvidence`,
`snapshot` and `broFailureEquivalence`. There is NO method that:

- computes a `Result` (PASS / BASELINE_PRESERVED / REGRESSION / INDETERMINATE);
- grants relative credit;
- transitions the TWL kernel or writes any ledger receipt.

BRQ-03-C1's own terminal confirms `absoluteCredit=not_issued`,
`settlement=not_performed` on admission. This is an intentional evidence boundary,
not a defect in absolute verification.

## 3. Exact kernel settlement boundary (the moment commitment happens)

- Host side: `settleObligationFromExecutableEvidence` performs identity/evidence/
  applicability checks and then calls `coordinator.consumeVerification(...)`.
- Kernel side: `coordinator.run({ tag: "consume_verification", ... })` applies
  `Transition.consumeVerification`. The transition is COMMITTED when the
  coordinator's serialized commit chain persists the new snapshot
  (`effectRequiresPersistence` / `persist_snapshot` effect). The state evaluated
  there is the committed kernel model (`m.items[...]`, `item.state ==
  AwaitingVerification`, `item.pendingRequestRevision`, `item.conditionId`,
  `item.assuranceRequirement`).
- Intervening async/interruption boundaries: the coordinator serializes mutations
  and has an ambiguous-persistence recovery path (`TWLAmbiguousOutcome`,
  `TWLReconciliationRequiredError`). In-process authority (WeakSet/WeakMap
  capability, `APPLIED_SUBJECTS`, `RECEIPT_BINDINGS`) is lost on restart.

## 4. Enumerated kernel vocabulary (why no relative representation exists)

From `apps/vscode/elm/task-work-ledger/src/Domain.elm`:

- `AssuranceRequirement = RequireHostVerification | RequireExecutableVerification | AllowSemanticAttestation`
- `VerificationSource = VerifiedByHostObservation | VerifiedByExecutedCheck | AssertedByModel | InferredFromCommandExit | InferredFromStructure`
- `Verdict = VerdictVerified | VerdictUnverified | VerdictUnavailable`
- `Receipt = { receiptId, itemId, source, verdict, revision, conditionId, requestRevision }`

There is no `ObligationKind` (absolute vs non-regression), no relative-credit
`VerificationSource`, and no result field on `Receipt`. `verificationSourceAdmissible`
maps `RequireExecutableVerification -> VerifiedByExecutedCheck`,
`RequireHostVerification/AllowSemanticAttestation -> VerifiedByHostObservation`.

## 5. Frozen independent oracle for the correspondence decision

The independent expected map (`EXPECTED_ROWS`, 81 rows) lives in
`tools/formal-verification/verification/brq02.formal-verify.ts`. The canonical
formal gate re-run on this subject produced (receipt
`brq02-formal-verify-receipt.txt`): `BRQ02_FORMAL_VERIFY=PASS`, `VERIFIED=127`,
`ERRORS=0`, `AUDIT_FINDINGS=0`, `EXECUTED_ROWS=81`,
`HARNESS_EXPECTED_EQUALITY=EXACT`, `HARNESS_NEGATIVE_CONTROL=DETECTED`,
`DAFNY_VERSION=4.11.0`. This is the frozen verified executable relation a future
TS classifier/credit must correspond to row-by-row.

## 6. W1 conclusion

There is NO relative settlement route on the selected path, and building one
requires a kernel + codec + durable-schema + bridge change (new assurance class,
new receipt source, result-carrying receipt, host relative obligation binding,
effect-time revalidation inside the serialized commit chain). That is outside the
single bounded cycle. Relative settlement is therefore left **DISABLED** and the
terminal disposition is D2 with an exact reopen condition.
