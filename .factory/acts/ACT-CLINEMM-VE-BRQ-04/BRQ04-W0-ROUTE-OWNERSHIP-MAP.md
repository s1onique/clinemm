# ACT-CLINEMM-VE-BRQ-04 — W0 Route / Ownership / Settlement Linearity Map

Discovered from the ACTUAL production source at ENTRY_HEAD
`5e8dbe5b35e6439b6fe70e6af4778947f680bdba` / tree `1bd6e899c87855208ae7eb2f84e7fe188b3aa8f9`
on branch `main` (clean tracked state). Every claim below cites the source seam.

## 1. Selected production producer and evidence authority (incumbent)

| Concern | Actual source | Notes |
| --- | --- | --- |
| Committed-subject producer | `apps/vscode/src/sdk/task-work-ledger/committed-subject-qualification.ts` (`runCommittedSubjectQualification`, `validateCommittedSubjectQualificationEvidence`) | Real Bun junit reporter through `CommandJobManager`. Unmodified by BRQ-03-C1. |
| Paired-evidence authority (BRQ-03-C1) | `apps/vscode/src/sdk/task-work-ledger/baseline-relative-observation.ts` (`BroPairedEvidenceAuthority`) | `admitPairedEvidence` returns a typed `BroPairedAdmission` handoff. EVIDENCE-ONLY. |
| Canonical capture / occurrence / anchor | `BroPairedEvidenceAuthority.captureObservation`, `launchAuthorizedCandidate`, `resolveCanonicalRecord`, private `canonicalRecords` / `occurrences` / `baseline` / `authorization` maps | Host-owned, frozen/copied views, in-process only. |

**Assurance class carried everywhere:** `BRO_ASSURANCE_CLASS =
"LOCAL_HOST_OBSERVED_COMMITTED_SUBJECT_OBSERVATION"`. `reportProvenance`,
`osIsolation`, `continuousIntegrity`, `durableCrossRestartIntegrity` remain
`NOT_ESTABLISHED` (BRQ-03-C1 work-order item 6).

## 2. Incumbent TWL obligation / settlement model (the selected consumer)

Source: `apps/vscode/elm/task-work-ledger/src/{Domain,Transition,Codec}.elm` and
`apps/vscode/src/sdk/task-work-ledger/{coordinator,contracts,obligation-verification-binding,obligation-verification-settlement}.ts`.

- **Obligation kind representation:** there is NO explicit "absolute vs
  non-regression" `ObligationKind` in the kernel. An item is characterised by its
  `assuranceRequirement` (`Domain.AssuranceRequirement`):
  `RequireHostVerification` (`host_verification`),
  `RequireExecutableVerification` (`executable_verification`),
  `AllowSemanticAttestation` (`semantic_attestation`).
- **Receipt model:** `Domain.Receipt` carries `source : VerificationSource`
  (`host_observation`, `executed_check`, `model_assertion`, `command_exit`,
  `structure`), `verdict` (`verified | unverified | unavailable`), `conditionId`,
  `requestRevision`, `revision`. There is NO result field (PASS /
  BASELINE_PRESERVED / REGRESSION / INDETERMINATE) and NO distinct relative
  credit source.
- **Only settlement path:** `Transition.consumeVerification` is the ONLY path to
  `WorkState.Verified`. It requires (a) `verificationSourceAdmissible item
  payload.source` — `RequireExecutableVerification -> executed_check`,
  `RequireHostVerification/AllowSemanticAttestation -> host_observation`;
  (b) `item.state == AwaitingVerification`; (c) matching `conditionId`;
  (d) no replayed `receiptId`; (e) matching `pendingRequestRevision`.
- **Host-side executable settlement:** `settleObligationFromExecutableEvidence`
  (`obligation-verification-settlement.ts`) authenticates a
  `TWLObligationVerificationBinding` (task/session/item/condition/request/
  predicate+definitionDigest/subject/workspace/assurance, WeakSet+WeakMap
  object-identity capability) and a `TWLLocalQualificationReceipt`, then calls
  the incumbent kernel transition `coordinator.consumeVerification(...,
  "executed_check", "verified", conditionId, requestRevision)`.

## 3. Discovered authority gap (the BRQ-04 seam)

1. **No non-regression obligation kind.** The kernel can represent absolute
   success (`Verified` + a pass receipt) but cannot express "relative
   non-regression credit" as a distinct, separately authorized obligation.
2. **No relative credit receipt source.** `VerificationSource` has no
   `relative_credit` / `non_regression` variant; the receipt vocabulary
   (`verified`) is the absolute-success vocabulary the ACT forbids reusing for
   relative success.
3. **No production classification decision.** The Dafny executable relation
   (`Classify`, `AdmitRelative`, `AdmitAbsolute`, `AdmitCredit`,
   `RelativeCreditGuard`, `DerivedResult`) exists ONLY in
   `tools/formal-verification/verification/brq02.baseline-relative-qualification.dfy`.
   There is no TS production counterpart. `BroPairedEvidenceAuthority` issues no
   classification, no credit and no settlement.
4. **BRQ-03-C1 obligation binding is task-identity only** (v1); the model's
   `ObligationBinding(taskId, sessionId, obligationId, requestRevision)` and
   `BindingMatches` premise are not yet enforced by a host-owned relative
   obligation binding.

Therefore **there is NO relative settlement on the selected path today** — an
observed absent capability (W1 requirement 2), not a bug in absolute
verification.

## 4. Why a real D1 relative settlement is not reachable in one bounded cycle

A distinct relative settlement route in the selected consumer requires, at
minimum:

- a new `AssuranceRequirement` variant (non-regression obligation) and a new
  `VerificationSource` variant (relative credit) in `Domain.elm`;
- `verificationSourceAdmissible` + `consumeVerification` handling plus a
  distinct result-carrying receipt shape (PASS vs BASELINE_PRESERVED) — which
  changes `Receipt` in `Domain.elm`, `Codec.elm` encode/decode, the durable
  snapshot schema (currently v3) and `contracts.snapshotValid`, and the TS
  `elm-bridge` wire mapping;
- a host-owned relative obligation binding (task/session/item/request) and an
  effect-time revalidation/settlement transition inside the coordinator's
  serialized commit chain.

That is a multi-module kernel + persistence-schema + bridge change. It cannot be
delivered safely within the single bounded cycle without risking the incumbent
absolute kernel and durable snapshot codec. Per the ACT's own D2/D4 clauses the
correct response is to qualify the decision correspondence that IS reachable in
production TS, keep relative settlement **DISABLED**, and report the exact kernel
blocker and reopen condition.

## 5. Bounded domain frozen for this ACT

- **Committed-subject Bun family:** the incumbent `clinemm.commit-subject.bun-test.v1`
  junit reporter produced by `runCommittedSubjectQualification`; pinned Bun
  runtime; bounded junit signature policy already enforced by
  `extractBunJunitObservation` / `corroborateBroTerminalObservation`.
- **Approved oracle/environment:** `BRO_OBSERVATION_POLICY_REVISION`
  `clinemm.baseline-relative-observation.policy.v1`; `BRO_OBSERVATION_SCHEMA`
  `clinemm.baseline-relative-observation.v1`.
- **Assurance domain:** executed-check local evidence only
  (`executable_verification` / `LOCAL_HOST_OBSERVED_COMMITTED_SUBJECT_OBSERVATION`).
- **Formal semantic source of truth:** model SHA-256
  `7ae0539e52e68c453c89c118adbea8c32d5bc7cb0e75687a8e0a0b616a98a1c8`,
  harness SHA-256
  `f6b06482bf7b331bb5d90afe060776a21405a050e42f1df15c73415f6bed04a5`,
  independent oracle `EXPECTED_ROWS` (81 rows) in
  `tools/formal-verification/verification/brq02.formal-verify.ts`.

## 6. Linearity (effect order discovered from source)

```
launchAuthorizedCandidate
  -> authorization (revision, evaluationId)
  -> CommandJobManager job (jobId)
  -> candidate observation capture (occurrence-bound)
  -> admitPairedEvidence (evidence-only)
  -> [ABSENT: production Classify]
  -> [ABSENT: AdmitRelative / typed relative credit]
  -> [ABSENT: relative obligation binding + kernel receipt source]
  -> [ABSENT: effect-time revalidation + relative settlement transition]
absolute settlement (incumbent, unchanged):
  bindObligationVerification -> runBoundObligationQualification (real child)
  -> settleObligationFromExecutableEvidence -> coordinator.consumeVerification
     (executed_check / verified) -> kernel WorkState.Verified
```
