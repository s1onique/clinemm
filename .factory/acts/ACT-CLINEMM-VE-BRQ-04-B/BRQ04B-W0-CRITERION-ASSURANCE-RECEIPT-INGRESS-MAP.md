# ACT-CLINEMM-VE-BRQ-04-B — W0 map: criterion / assurance / receipt / ingress

Frozen at ENTRY_HEAD `37d66558dbde29c09593dc1c5587af700aec8945` / tree
`e46f428c0c9ecf0a3c759f5d5dce8f9ae7cf8793`.

## 1. Selected representation (actual source)

- Kernel: `apps/vscode/elm/task-work-ledger/src/{Domain,Transition,Codec,Main}.elm`
  compiled to `vendor/task-work-ledger.js` by `scripts/build-elm.sh` (elm 0.19.2).
- TS boundary (unchanged this ACT): `apps/vscode/src/sdk/task-work-ledger/{contracts,elm-bridge,coordinator,obligation-verification-binding,obligation-verification-settlement}.ts`.

## 2. Incumbent dimensions (preserved exactly)

- `AssuranceRequirement {RequireHostVerification, RequireExecutableVerification,
  AllowSemanticAttestation}` — WHICH evidence authority may establish a condition.
- `VerificationSource {VerifiedByHostObservation, VerifiedByExecutedCheck,
  AssertedByModel, InferredFromCommandExit, InferredFromStructure}`.
- `Verdict {VerdictVerified, VerdictUnverified, VerdictUnavailable}`.
- `Receipt {receiptId,itemId,source,verdict,revision,conditionId,requestRevision}`.
- `Transition.consumeVerification` gate order: admissible source (`verificationSourceAdmissible`),
  item `AwaitingVerification`, `conditionId`, duplicate receiptId, pending request revision.

## 3. New typed dimension — VERIFICATION CRITERION (distinct from assurance)

- `VerificationCriterion = AbsoluteCriterion | BaselineRelativeCriterion` (Domain.elm).
  `AbsoluteCriterion` is the incumbent meaning and the DEFAULT for every legacy
  snapshot / item / receipt (absent field => absolute, NEVER widened to relative).
- `RelativeVerificationResult = RelativePass | RelativeBaselinePreserved |
  RelativeRegression | RelativeIndeterminate`; `relativeResultEligible` is True only
  for PASS and BASELINE_PRESERVED. REGRESSION/INDETERMINATE are non-creditable and
  refused structurally (never encoded as an eligible verified receipt).
- `RelativeVerificationBinding {taskId,sessionId,itemId,conditionId,requestRevision,
  candidateIdentity,baselineIdentity,comparisonEpoch,policyRevision,assuranceClass}`
  — the minimum auditable relative binding shape frozen for BRQ-04-C.
- `Receipt` extended with `criterion`, `relativeResult : Maybe`, `relativeBinding : Maybe`.
- `ItemSpec` / `WorkItem` extended with `criterion`.
- `ConsumeVerificationPayload` extended with `criterion`, `relativeResult`,
  `relativeBinding`.

## 4. Kernel admission (Transition.criterionGuard — before the incumbent checks)

- `payload.criterion /= item.criterion` => `VerificationCriterionMismatch` (both
  directions: relative cannot satisfy absolute, absolute cannot satisfy relative).
- Absolute: relative result/binding MUST be absent (`RelativeReceiptIneligible`).
- BaselineRelative: result must be Just + eligible, verdict must be Verified, binding
  must be Just + well-formed AND match committed task/session/item/condition/request
  (`RelativeReceiptIneligible` / `RelativeBindingInvalid`).
- The incumbent `verificationSourceAdmissible` assurance gate still runs afterwards
  — criterion is enforced INDEPENDENTLY of assurance.

## 5. Codec and persistence compatibility

- Encode: item `criterion`; receipt `criterion`,`relativeResult`,`relativeBinding`
  (emitted unconditionally, `null` when absent).
- Decode: `criterion` optional (absent => absolute); `relativeResult` /
  `relativeBinding` strict-nullable (absent/null => Nothing; invalid => fail closed).
- `validateReceipt`: absolute must carry no relative pair; relative must carry an
  eligible, well-formed pair — an invalid new record cannot pass through a legacy fallback.
- Schema stays v3: additive optional fields with a fail-safe (absolute/Nothing) default.
  v2 => v3 upgrade path unchanged.

## 6. Production ingress boundary (closed)

- `Codec.decodeAdmittedCriterion` (used only by `decodeItemSpec`, the production
  initialize/breakdown path) REFUSES `BaselineRelativeCriterion`. A model-facing or
  caller-selectable route cannot self-authorize a relative criterion. The variant is
  reachable only through structural kernel tests and symbolic snapshot restoration.
- No host authentication, BRQ-03-C1 mapping or effect-time revalidation is added
  (BRQ-04-C). No default-on setting, no settlement approach, no credit issuance.

## 7. Not established / BRQ-04-C handoff (exact reopen)

- TS `contracts.snapshotValid` + `elm-bridge` wire mapping for the new fields
  (NOT modified this ACT).
- Canonical VTK gate registration of the BRQ formal/correspondence gate (NOT done
  this ACT).
- Stability policy, host-owned full obligation binding, numeric assurance, current
  comparison authority, effect-time revalidation — all remain BRQ-04-C premises.
