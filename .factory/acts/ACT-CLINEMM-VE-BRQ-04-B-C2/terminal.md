ACT_ID=ACT-CLINEMM-VE-BRQ-04-B-C2

TERMINAL_DISPOSITION=D2_BRQ04_B_C2_REPRESENTATION_OR_QUALIFICATION_PARTIAL

ENTRY_HEAD/TREE=7cb2bde3dfd3b2dbfac8fa91b55f8db6af6bc888 / f45caddd49b7920b9a0bb2dab69f45339e6df6f4
SUBJECT_HEAD/TREE=a213407fe4d395d20586f6c219e29705e0551d18 (then 7aedacb83c45aad29a1f8358b5aabda5a061d187) / 71651b34e7bc87c05a912b469792e36d84f6aa9c
FINAL_HEAD/TREE=FINAL_HEAD_IS_THIS_EVIDENCE_COMMIT (evidence-only successor; reported post-commit)

PREDECESSOR_CUSTODY_AND_MANIFEST_VERIFICATION=
  Entry: clean tracked/staged/untracked tree, no active Git operation, no protected stashes,
  single worktree. All 9 predecessor manifests verified (line counts + shasum -c):
  BRQ-01 9/9, BRQ-02 18/18, BRQ-02-C1 32/32, BRQ-03 11/11, BRQ-03-C1 17/17, BRQ-04 8/8,
  BRQ-04-A 16/16, BRQ-04-B 9/9, BRQ-04-B-C1 17/17 — all OK. Frozen model/harness/decision/
  correspondence-gate SHA-256 verified identical to literals (7ae0539e, f6b06482,
  cc4496ba, 1b10d05e). No predecessor evidence byte modified.

W1_CANONICAL_GATE_REGISTRATION_TARGET_COMMAND_ACTUAL_RESULT=
  CLOSED. Registered VTK_BRQ_TARGET (targetId=brq-baseline-relative-qualification) in
  tools/formal-verification/gate/kernels.ts (BrqExternalGateSpec/BrqTargetSpec; frozen
  model 7ae0539e, harness f6b06482, decision cc4496ba, oracle d3ed6960; two external gates:
  formal-verify + correspondence) and wired into vtk-qualify.ts (brqMain dispatch in the
  ONLY_TARGET router, qualifyBrqTarget, executeBrqExternalGate, validateBrqGateReceipt,
  brqIdentitySnapshot, BRQ_RECEIPT_OUT/BRQ_RUN_OUT). Executed via the CANONICAL ENTRYPOINT:
    bash tools/formal-verification/qualify.sh --target brq-baseline-relative-qualification
  ACTUAL RESULT (final subject 7aedacb8): EXIT=0, BRQ_QUALIFICATION_VERDICT=PASS,
  BRQ_MODEL_IDENTITY 7ae0539e…, BRQ_IDENTITY_BINDING bound, BRQ_EXTERNAL_GATE formal-verify
  executed fresh exit=0 receipt a0be2383817670edd9cd4be8f83a0a3e3b104ba8b4fcf2b0904ea87e6132a027,
  BRQ_EXTERNAL_GATE correspondence executed fresh exit=0 receipt
  3c0b5e91d7af7d50ef1d89bf2bbbaa49a6e54cef3e21a89ab8f189c335bc16e3. The canonical path
  genuinely invokes BOTH relations (Dafny model verify+build+execute, and the production
  pure-decision correspondence against the frozen oracle). Closes the previously missing
  B12 canonical membership (which had been direct-run only).

HISTORICAL_RECEIPT_COMPARISON_REVISION_EVALUATION_ID_AND_OBSERVATION_BINDING=
  CLOSED. Added explicit comparisonRevision (Int >=1) and evaluationOccurrenceId (non-empty
  String) to RelativeVerificationBinding in Elm Domain.elm (type + relativeBindingWellFormed),
  Elm Codec.elm (encodeRelativeBinding + decodeRelativeBinding — required fields, fail-closed
  on missing/malformed new data), TS elm-bridge.ts TWLRelativeBindingJson, and TS
  contracts.ts relativeBindingWellFormed. The kernel event conserves the full binding; the
  decode requires the new fields so an earlier incomplete synthetic v4 shape is refused
  rather than repaired by inventing occurrence identity. Existing baseline/candidate canonical
  observation references, task/session/item/condition/requestRevision, comparisonEpoch,
  policyRevision and assuranceClass are conserved.

ACTUAL_ELM_TS_READBACK_CROSS_RECORD_PARITY=
  TS snapshotValid (the durable adoption boundary) now also enforces criterion AGREEMENT
  (receiptCriterion === itemCriterion, both directions) and a VERIFIED verdict for relative
  receipts (new TWL_VERDICT_VERIFIED constant), matching the Elm kernel criterionGuard and
  decode validateReceipt. New vitest witness 15/15 PASS covers R01–R03.

SCHEMA_BARRIER_FINAL_ARTIFACT_COMPATIBILITY_CONSERVATION=
  Conserved B-C1 policy: v2 legacy→v3 upgrade unchanged; v3 legacy absolute-only; v4
  relative-capable; older reader refuses v4 (B-C1 C01, unchanged). No gratuitous migration of
  all-absolute v3 state; no relative semantics encoded as legacy. Earlier incomplete
  synthetic v4 fixtures (pre-C2, no occurrence identity) are REFUSED (witness R03 incl. the
  preserved predecessor relative-snapshot-v4.json). Elm kernel rebuilt from committed source:
  vendor/task-work-ledger.js sha256 427aa9c1fa57fd93bd7bfb6b1b5c525d06557ad04af6ebaa0b3dd57ac16be4e4,
  build input digest 4425a26a…; src .sha256 sidecars updated. Elm suite 39/39 PASS.

KERNEL_ALTERNATE_TRANSITION_AND_ASSURANCE_CONSERVATION=
  PARTIAL (R04/R05 open). Conserved predecessor BRQ-04-B kernel witnesses and the unchanged
  Transition.criterionGuard cross-kind refusal; 28/28 incumbent BRQ-03-C1/BRQ-04-A tests
  green. The finite assurance/source matrix extension (R04) and the alternate
  attestation/dependency/completion/verification path matrix (R05) were NOT extended this ACT.

ABSOLUTE_RECEIPT_PROJECTION_COMPLETION_NON_INTERFERENCE=
  NOT DELIVERED (R06 open). Structural boundary conserved (relative state lives only in v4;
  a legacy absolute consumer cannot see it; pre-B reader refuses v4), but dedicated
  progress/receipt/audit/terminal/completion projection counting re-audit was NOT executed.

ACTUAL_RECOVERY_HISTORICAL_READ_NO_NEW_AUTHORITY=
  NOT DELIVERED (R07 open). Structural: restoreSnapshot still clears qualificationAuthority;
  a preserved/relative binding is historical data and mints no credit; dedicated C08 witness
  not added this ACT.

DEFAULT_OFF_ACTUAL_HOST_INGRESS_REFUSAL=
  CONSERVED (R08). Codec.decodeAdmittedCriterion (production initialize/breakdown) still
  refuses BaselineRelativeCriterion; no host authentication / BRQ-03-C1 mapping / effect-time
  revalidation added; NO credit / settlement. FEATURE_DEFAULT=OFF. A dedicated post-repair
  C09 host-ingress witness was not separately added this ACT.

R01_R09_AND_PARENT_OUTSTANDING_CONTROL_CLOSURE=
  R01 CLOSED, R02 CLOSED(TS)/PARTIAL(Elm), R03 CLOSED, R09 CLOSED. R04 PARTIAL/NOT EXTENDED,
  R05 NOT EXECUTED, R06 NOT EXECUTED, R07 NOT DELIVERED, R08 CONSERVED. See CLOSURE-MATRIX.md.
  Outstanding B-C1 controls now closed: W2.B binding (comparisonRevision + evaluationOccurrenceId)
  and B12 canonical VTK registration. Still outstanding: R04-R08 (and C05/C06/C07/C08/C09).

FINAL_COMPILED_ARTIFACT_SOURCE_BINDING=
  vendor/task-work-ledger.js sha256 427aa9c1… rebuilt by scripts/build-elm.sh (elm 0.19.2)
  from committed source; input digest before==build 4425a26a…; src .sha256 sidecars consistent
  (Domain/Codec updated).

FINAL_CANONICAL_GATE_TARGET_COMMAND_RECEIPT=
  bash tools/formal-verification/qualify.sh --target brq-baseline-relative-qualification →
  EXIT=0 PASS on final subject 7aedacb8. Receipt: canonical/brq-target-receipt-final.txt
  (BRQ_QUALIFICATION_VERDICT=PASS). Formal gate receipt sha a0be2383…, correspondence receipt
  sha 3c0b5e91… (both executed fresh into canonical/run-final/).

FORMAL_MODEL_HARNESS_DECISION_MODULE_IDENTITIES_AND_RESULTS=
  model 7ae0539e… (127 verified / 0 errors, 81 executed model rows, negative control DETECTED,
  harness equality EXACT), harness f6b06482…, decision cc4496ba… (81/81 correspondence,
  negative control DETECTED), oracle d3ed6960…, correspondence gate 1b10d05e…. Executed fresh
  through the registered canonical target (both relations). Frozen bytes UNCHANGED.

EXECUTABLE_GATES_ACTUALLY_RUN=
  1. Canonical BRQ target: qualify.sh --target brq-baseline-relative-qualification — EXIT=0 PASS
     (formal-verify fresh exit=0; correspondence fresh exit=0). [final subject]
  2. Elm suite scripts/test-elm.sh — 39/39 PASS (gate-elm-suite.txt). [final subject]
  3. New TS witness task-work-ledger.brq04bc2.relative-readback.test.ts — 15/15 PASS. [final subject]
  4. Incumbent BRQ-03-C1 + BRQ-04-A tests — 28/28 PASS.
  5. bun run check-types (extension-typecheck) — EXIT=0 (gate-extension-typecheck.txt).
  6. bun factory/scripts/check-repository-hygiene.ts — PASS 22336 tracked paths
     (gate-repository-hygiene.txt).
  7. Elm build scripts/build-elm.sh — artifact 427aa9c1…, digest 4425a26a….

EVIDENCE_PATH_AND_SHA256SUMS=
  .factory/acts/ACT-CLINEMM-VE-BRQ-04-B-C2/ — terminal.md, CLOSURE-MATRIX.md,
  subject-identity.txt, gate-elm-suite.txt, gate-extension-typecheck.txt,
  gate-repository-hygiene.txt, canonical/ (brq-target-first.log, brq-target-receipt-first.txt,
  run-first/, brq-target-final.log, brq-target-receipt-final.txt, run-final/), SHA256SUMS.

LEDGER_DISPOSITION_AND_OUTSTANDING=
  repository-hygiene PASS and extension-typecheck PASS on committed subject (host-verifiable
  children). Root settled by semantic attestation stating D2 REPRESENTATION_OR_QUALIFICATION_PARTIAL
  with the exact reopen below.

PRODUCTION_SEMANTIC_DELTA=BOUNDED_RECEIPT_READBACK_AND_CANONICAL_QUALIFICATION_CLOSURE
HOST_ISSUED_BRQ_CREDIT_AND_SETTLEMENT=NOT_AUTHORIZED
FULL_LIVE_HOST_BINDING_STABILITY_ASSURANCE_EFFECT_TIME_AUTHORITY=BRQ04_C_PENDING
FEATURE_DEFAULT=OFF
LIVE_QUALIFICATION=NOT_EXECUTED
PUSH_RELEASE_VSIX_INSTALL=NOT_AUTHORIZED

BRQ04_C_READINESS_AND_EXACT_REOPEN_CONDITION=
  CLOSED for BRQ-04-C: the typed historical relative receipt now carries explicit
  comparisonRevision + evaluationOccurrenceId through Elm codec/transition and TS
  contracts/bridge/snapshot, criterion-agreement and verified-verdict are enforced at the
  adoption boundary, and the BRQ formal + correspondence relations are canonically registered
  and executed via the VTK gate entrypoint. Actual host ingress remains CLOSED; no live
  relative credit/settlement.
  REOPEN (D2 -> D1) — required items still open this ACT:
   (1) R04: extend the finite criterion/source/result/assurance + transition matrix (both
       cross-kind refusals, replay/request/receipt identity) beyond the incumbent set.
   (2) R05: dedicated alternate attestation/dependency/completion/verification path witnesses.
   (3) R06: dedicated progress/receipt/audit/terminal/completion projection non-interference
       re-audit (relative Verified never counted as absolute pass / mandatory absolute-gate).
   (4) R07: dedicated witness that a historical relative-shaped v4 read mints no live
       authority/new credit/settlement (legacy recovery controls already green).
   (5) R08: dedicated post-repair default-off host-ingress refusal witness (currently conserved).
  BRQ-04-C premises still pending: full host ObligationBinding, authority-owned bounded
  stability policy (baseline+candidate), numeric assurance mapping, current epoch/evaluation +
  effect-time revalidation, Q01-Q12 settlement witnesses. A persisted receipt cannot recover
  live authority. Provenance / OS isolation / continuous integrity / durable cross-restart BRQ
  evidence authority remain NOT_ESTABLISHED. BRQ-05 HOLD; default OFF.


