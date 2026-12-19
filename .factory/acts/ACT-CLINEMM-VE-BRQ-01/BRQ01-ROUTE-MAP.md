# ACT-CLINEMM-VE-BRQ-01 — W1 production authority and evidence route map

Revision: ENTRY_HEAD `dc3c64e826f6139de6e7e1f5020926b7556e012a`,
ENTRY_TREE `a07609d2e9080ab55942ce5f75bd130f51216484` (branch `main`,
origin `git@github.com:s1onique/clinemm.git`).
All line ranges below are read from that exact revision.

## 1. Existing check definitions / identity / absolute-pass refusal

| Seam | Symbol / line | Observed fact |
| --- | --- | --- |
| `apps/vscode/src/sdk/task-work-ledger/verification-pack.ts` | `TWL_VERIFICATION_PACK_SUCCESS_CRITERIA` ~L48 | The ONLY admitted success criterion is the literal `exit_status_zero`. The schema has no predicate mode. |
| `apps/vscode/src/sdk/task-work-ledger/verification-pack.ts` | `TWLVerificationPackPredicate` ~L60–80 | Per-predicate identity = id + description + requiredAssurance + applicability + runtime + argv + cwdRelative + deadline + successCriterion + oracleRelativePath + verificationPolicyFiles + relevantPaths. `successCriterion` is part of the definition identity. |
| `apps/vscode/src/sdk/task-work-ledger/verification-packs/clinemm.verification-pack.json` | 2 predicates | `repository-hygiene` (bun test ./factory/scripts/repository-hygiene.test.ts) and `extension-typecheck` (bun run check-types) — both `exit_status_zero`, both `LOCAL_ENGINEERING_CHECK`. |
| `apps/vscode/src/sdk/task-work-ledger/trusted-verification-catalog.ts` | `TWLTrustedVerificationCatalogEntry`, `resolveVerificationCatalog` | Carries `successCriterion: "exit_status_zero"` as a closed literal; composition is by injected pack VALUES (no workspace/URL discovery). |
| `apps/vscode/src/sdk/task-work-ledger/local-working-copy-qualification.ts` | `classifyLocalTerminalResult` ~L809–826 | maps `exited`+`exitCode===0` → `pass`, any other exit → `fail`, `deadline_exceeded` → `timeout`, `cancelled` → `cancelled`, `spawn_failed`/`containment_failed` → `unavailable`. |
| `apps/vscode/src/sdk/task-work-ledger/local-working-copy-qualification.ts` | `classifyLocalReceiptGate` ~L1319–1353 | requires `receiptOutcome === "pass"` (`outcome_not_pass` refusal otherwise), definition digest match, task/session/workspace/check identity, freshness (`stale_source`). |
| `apps/vscode/src/sdk/task-work-ledger/committed-subject-qualification.ts` | `runCommittedSubjectQualification` decide() ~L1680–1750 | Exit-zero is necessary but NOT sufficient: structured JUnit must exist, parse, agree with its own elements, meet `minimumDiscoveredTests`, and reported suite files must equal the authorized selection. Non-zero exit returns `{outcome:"fail", cause:"check_success_criteria_not_satisfied"}` — no case-level interpretation. |

## 2. Two distinct production routes (must not be conflated)

| Route | Authority | Subject | Evidence | Consumer |
| --- | --- | --- | --- | --- |
| LOCAL WORKING COPY | `local-working-copy-qualification.ts` (`produceLocalWorkingCopyQualification` → `consumeLocalWorkingCopyQualification`) | live working copy (`observeLocalSourceSubject`, subject digest over relevantPaths, index-state refusals) | `TWLLocalQualificationReceipt` (in-process capability WeakSet) | `local-qualification-authority.ts::consumeBoundLocalQualification` → kernel `recordQualificationEvidence`; also `obligation-verification-settlement.ts::settleObligationFromExecutableEvidence` |
| COMMITTED SUBJECT (isolated) | `committed-subject-qualification.ts` (`runCommittedSubjectQualification`) | exact committed git object ids (`resolveCommittedSubject`), materialized via `git archive`, pre/post digest conservation (endpoint scope) | `CommittedSubjectEvidenceManifest` JSON + retained artifacts (JUnit XML, execution log), host-computed SHA-256 | `validateCommittedSubjectQualificationEvidence` (consistency + optional independent `manifestSha256` anchor; `outcome_not_pass` refuses non-pass) |

Assurance boundary: the local route is `LOCAL_ENGINEERING_CHECK`; the committed route declares
`executionIsolation: incumbent-command-job-manager`, `filesystemEnforcement/networkEnforcement:
NOT_ESTABLISHED_BY_PRODUCER`, `continuousIntegrity: NOT_ESTABLISHED`, and
`authoritativeQualificationCreditIssued: false`. Neither route alone produces ledger credit.

## 3. Where structured case-level facts actually exist (verified by W2 probe)

`parseCommittedSubjectCheckResult(xml)` (~L987) currently exposes ONLY aggregates + suite metadata:
`tests`, `assertions`, `failures`, `errors`, `skipped`, `testCaseElements`, `failureElements`,
`errorElements`, `skippedElements`, `suites[{file, tests}]`.

The RAW JUnit artifact retained by the producer DOES contain per-case identity and failure text:
each `<testcase name="...">` and `<failure message="...">` (probe observed `testcaseNames` and
`failureMessages`; e.g. baseline failure message `Expected: 5\nReceived: 4`).
So the data needed for baseline-relative comparison is available in the raw artifact, but the
incumbent production parser intentionally discards per-case identity and failure signatures.

## 4. What the host observes independently vs what the workload writes

- HOST-OBSERVED: git object ids, materialized pre/post content digests, execution terminal state /
  exit code (via `CommandJobManager`), runner executable digest, definition digest, retained artifact
  byte sizes and SHA-256.
- WORKLOAD-WRITTEN (evidence data, never authority): the JUnit XML report itself, and the test
  outcomes encoded in it. The producer records `workloadCanModifyEvidenceDirectory: true` and
  classifies its own evidence `NON_AUTHORITATIVE_UNBOUND` unless a consumer supplies an independent
  `manifestSha256` anchor (probe observed `validatorAuthority: "authoritative"` only when the anchor
  was supplied).

## 5. Incumbent qualification / settlement sinks

- `obligation-verification-binding.ts::bindObligationVerification` — binds an authorized check to a
  committed obligation + outstanding request; reads `requiredAssurance` from the COMMITTED obligation
  (not the caller); requires `TWL_ASSURANCE_EXECUTABLE_VERIFICATION`; binds workspace root digest and
  subject digest; refusals include item_unknown, condition_absent, no_outstanding_request,
  check_not_authorized, assurance_mismatch, subject_unobservable, subject_unsupported.
- `obligation-verification-settlement.ts::settleObligationFromExecutableEvidence` — refuses unless
  `receipt.outcome === "pass"` (step 7, `outcome_not_pass`), validates binding capability, request
  currency, producer identity, predicate id + definition digest, post-execution subject digest equals
  bound subject, live workspace root digest, live source subject digest, then incumbent consumer,
  then kernel `consumeVerification`.
- `local-qualification-authority.ts::consumeBoundLocalQualification` — consumes a bound local PASS
  receipt into kernel `recordQualificationEvidence`. Refusals leave kernel status unchanged.
- Every incumbent path requires `outcome === "pass"` / exit-zero presence. There is NO
  baseline-relative branch in these sinks (grep for `baseline.relative|baselineRelative|non.regression|BRQ-`
  returned no production source hits; absence alone is not proof, but code reading confirms the closed
  success-criterion vocabulary).

## 6. Formal VTK-06 coverage and gate membership

- `tools/formal-verification/gate/kernels.ts` L657–681: kernel `vtk06.local-receipt-consumption` with
  sections `#RECEIPT_GATE` (16384 cases, `vtk06ReceiptGateCaseKeys`) and `#OBSERVED_SUBJECT` (64 cases,
  `vtk06ObservedSubjectCaseKeys`); productionSource = `local-working-copy-qualification.ts`;
  expectedDeclarations = `TWLLocalReceiptGateFacts`, `TWLLocalReceiptGateDecision`,
  `TWLLocalObservedSubjectFacts`, `TWLLocalObservedSubjectDecision`.
- `tools/formal-verification/gate/kernels.ts` L732–747: kernel entries `local-receipt-gate`
  (`classifyLocalReceiptGate`, expectedEnsures 12) and `local-observed-subject`
  (`classifyObservedLocalSubject`, expectedEnsures 6).
- `tools/formal-verification/gate/kernels.ts` L939–985: VTK-06 mutation campaign (m01..m05) with
  expect REJECT.
- Gate entrypoint: `tools/formal-verification/gate/vtk-qualify.ts`, invoked through
  `tools/formal-verification/qualify.sh` inside the pinned flake
  (`nix develop path:./tools/formal-verification --command bash tools/formal-verification/qualify.sh`).
  `dafny --version` on this host returns 4.11.0. Files under `verification/` are NOT evidence of gate
  membership by themselves (README states this).
- These kernels cover receipt gate / observed subject — NOT baseline-relative comparison. The new
  pure decisions BRQ-02 must prove are the classification relation and the credit-admission relation
  described in BRQ01-COMPARISON-CONTRACT.md.

## 7. Known limitations / UNAVAILABLE_FROM_TRACE

- `parseCommittedSubjectCheckResult` does not expose per-case identity → BRQ-03/04 must extend the
  parser OR read the raw artifact under a new, explicit, validated extraction; no such extension exists
  at this revision.
- No host-anchored anti-flakiness evidence exists; the W2 repeat observation shows identical
  testcase names and failure signature across two runs of the same fixture (SYNTHETIC_REAL only).
- `authoritative` classification requires an independently recorded `manifestSha256`; the producer
  itself cannot create it.
- OS/process isolation, network enforcement, and continuous integrity are explicitly NOT established.
- `factory/scripts/run-verification.ts` and `factory/README.md` describe a detached baseline-measurement
  workflow (execution-identity / baseline-closure). That is a DEVELOPMENT measurement tool, not runtime
  verification authority; not reused for BRQ credit.
