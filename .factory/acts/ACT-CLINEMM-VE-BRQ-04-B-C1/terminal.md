ACT_ID=ACT-CLINEMM-VE-BRQ-04-B-C1

TERMINAL_DISPOSITION=D2_BRQ04_B_C1_COMPATIBILITY_OR_QUALIFICATION_PARTIAL

ENTRY_HEAD/TREE=6692986c6ed09da28b1e5b64214303ec5f7c74ff / fc749dafa0a289005bcef8a9ce8509088d9069e1
SUBJECT_HEAD/TREE=f58a36bfb3cfbe9682c29fda297a2d951c26a653 / 40cec7befbe93701ff538eabb357cffaf65e921b
FINAL_HEAD/TREE=FINAL_HEAD_IS_THIS_EVIDENCE_COMMIT (evidence-only successor; reported post-commit)

PREDECESSOR_CUSTODY_AND_MANIFEST_VERIFICATION=
  Entry: clean tracked/staged tree, no active Git operation, no protected stashes.
  All 8 predecessor manifests verified at entry (line counts + shasum -c):
  BRQ-01 9/9, BRQ-02 18/18, BRQ-02-C1 32/32, BRQ-03 11/11, BRQ-03-C1 17/17,
  BRQ-04 8/8, BRQ-04-A 16/16, BRQ-04-B 9/9 — all OK. No predecessor evidence
  byte modified. Frozen model/harness/decision/oracle SHA-256 verified identical
  to the literals (7ae0539e…, f6b06482…, cc4496ba…, 1b10d05e…).

OLDER_READER_EXACT_SOURCE_ARTIFACT_AND_PRE_REPAIR_DISCRIMINATOR=
  EXECUTED (not reconstructed). Old reader = pre-B source from Git 2241cab06
  compiled with elm 0.19.2 -> /tmp/brq04bc1/old/task-work-ledger.js
  (sha256 3df8edf81ea4003cd4f9eb6c621a635c6a803904e47304f21280ebd00eb3f15c).
  New reader pre-repair 916e3718… (== predecessor). Synthetic relative-shaped v3
  snapshot emitted by synthetic Harness.elm via real Transition.apply +
  Codec.encodeModel, fed through the actual restore_snapshot (Codec.modelDecoder).
  PRE-REPAIR RESULT: OLD pre-B reader ACCEPTED the v3 relative-shaped record and
  read back item.criterion=<ABSENT>, receipt.criterion/relativeResult/
  relativeBinding=<ABSENT>, verdict=verified source=host_observation — i.e. the
  relative PASS was silently downgraded to an ordinary absolute receipt.
  (c01/c01-old.json, c01/c01-new.json)

COMPATIBILITY_CAUSE_REPAIR_AND_POST_REPAIR_OLDER_READER_RESULT=
  Cause: BRQ-04-B emitted additive criterion/relativeResult/relativeBinding in
  schema v3 while retaining the incumbent verified/host_observation vocabulary;
  a pre-B v3 reader (Decode.map7 receipt decoder, no criterion) accepted and
  dropped the relative fields. Repair: relative-capable schema v4 — a snapshot
  carrying ANY baseline-relative state is emitted as schemaVersion 4
  (effectiveSchemaVersion); a legacy v3/v2 snapshot MUST NOT carry relative state
  (refused at decode: legacyVersionCarriesRelativeState, and at upgradeSnapshot).
  POST-REPAIR RESULT: OLD pre-B reader + v4 relative snapshot -> REFUSED
  (snapshot_schema_unsupported:4); NEW reader + v4 -> ACCEPTED preserving
  baseline_relative/pass/full binding. (c01/c01-old-v4.json, c01/c01-new-v4.json)

LEGACY_SCHEMA_AND_RELATIVE_CAPABLE_SCHEMA_WRITE_READ_ROLLBACK_POLICY=
  v2 legacy -> deterministic upgrade to v3 (unchanged). v3 = LEGACY absolute-only
  (all-absolute models keep v3; no gratuitous rewrite). v4 = RELATIVE-CAPABLE
  (emitted iff relative state present; adopted verbatim). Other version ->
  explicit SnapshotSchemaUnsupported / snapshotValid=false. Forward: current
  reader understands v2/v3/v4. Backward: old v2/v3-only reader refuses v4.
  Rollback: v4 never downgraded to v3 (would be refused at decode on reintro).
  Missing criterion on genuine legacy = incumbent absolute semantics.

EXACT_ELM_TS_BRIDGE_SNAPSHOT_ROUNDTRIP_AND_TYPED_REJECTIONS=
  PARTIAL. DELIVERED: Elm Codec effectiveSchemaVersion + legacy-relative decode
  refusal; codec round-trip witnesses C02 (legacy v3 idempotent) and C03
  (relative PASS -> v4 round-trip) in Brq04bc1SchemaBarrierTest.elm (2 tests, suite
  39/39 PASS). TS: TWL_SUPPORTED_SCHEMA_VERSIONS=[2,3,4], criterion/relative
  constants, snapshotValid relative-state validation (v3/v2 reject relative;
  v4 validates criterion/result/binding consistency, eligibility, well-formed
  binding, item/receipt identity) + TWLRelativeBindingJson and optional
  criterion/relativeResult/relativeBinding bridge types. NOT DELIVERED: a
  dedicated TS vitest witness exercising snapshotValid on the new relative
  fixtures (implemented + type-checked, not repo-test-witnessed); full typed
  rejection matrix (C04) at Elm-test level beyond executed C01 v4-refusal and
  the codec validateReceipt.

HISTORICAL_RECEIPT_CRITERION_BINDING_COMPARISON_REVISION_EVALUATION_ID_CONSERVATION=
  NOT COMPLETED (gap). RelativeVerificationBinding STILL lacks explicit comparison
  revision and evaluation-occurrence identity (the ACT W2.B requirement). The
  existing binding (task/session/item/condition/requestRevision, candidate/
  baseline identity, comparisonEpoch, policyRevision, assuranceClass) is
  unchanged. This is a required reopen item.

STRUCTURAL_KERNEL_AND_ALTERNATE_TRANSITION_CONSERVATION=
  PARTIAL. Conserved without regression: BRQ-04-B structural kernel witnesses
  (B01/B03/B04/B05, 10 tests) still pass; 27 incumbent tests pass. Existing
  Transition.criterionGuard separation unchanged. NOT COMPLETED: full witness
  matrix for alternate attestation/completion/dependency/verification paths (C06)
  and the finite assurance/source matrix extension beyond
  RequireHostVerification+VerifiedByHostObservation (C05).

ABSOLUTE_RECEIPT_AUDIT_COMPLETION_PROJECTION_NON_INTERFERENCE=
  PARTIAL. Relative PASS now lives only in v4, so a legacy absolute consumer
  reading a v3 snapshot cannot see a relative record at all (the pre-B reader
  refuses v4). encodeProjection emits effectiveSchemaVersion. NOT COMPLETED:
  a dedicated re-audit of progress-projection / terminal-telemetry-report
  absolute-vs-relative counting (C07) — argued structurally (relative cannot
  reach a v3/absolute reader) but not separately witnessed.

PERSISTENCE_RECOVERY_AND_HISTORICAL_READ_NO_NEW_AUTHORITY=
  Conserved: restoreSnapshot still clears qualificationAuthority; a relative
  receipt is historical data; incumbent DependencySettlementRecovery01Test green.
  No new authority path introduced. NOT DELIVERED: a dedicated C08 witness that a
  historical relative-shaped v4 read creates no live authority/settlement.

DEFAULT_OFF_ACTUAL_HOST_INGRESS_REFUSAL=
  Conserved unchanged: Codec.decodeAdmittedCriterion (production initialize/
  breakdown) still refuses BaselineRelativeCriterion; no host authentication /
  BRQ-03-C1 mapping / effect-time revalidation added; NO credit/settlement.
  A dedicated post-repair C09 host-ingress witness was NOT separately added
  (conserved from BRQ-04-B and re-verified by the 39/39 suite).

C01_C10_AND_B06_B07_B08_B11_B12_CLOSURE_MATRIX=
  C01 DONE (executed RED + post-repair). C02 DONE (Elm round-trip w/ v3).
  C03 DONE (Elm round-trip w/ v4). C04 PARTIAL (v4-refusal executed; TS
  snapshotValid implemented not vitest-witnessed; full Elm rejection matrix
  partial). C05 PARTIAL. C06 PARTIAL. C07 PARTIAL. C08 PARTIAL. C09 CONSERVED
  (not re-witnessed). C10 PARTIAL (artifact rebuilt + formal/correspondence
  executed; canonical VTK target registration NOT done).
  B06 DONE. B07 PARTIAL. B08 PARTIAL (Elm fails closed + older-reader executed
  and characterized). B11 PARTIAL. B12 PARTIAL (canonical registration NOT
  closed).

COMPILED_ELM_ARTIFACT_SOURCE_BINDING_AND_FRESHNESS=
  scripts/build-elm.sh (elm 0.19.2) rebuilt from committed SUBJECT source:
  vendor/task-work-ledger.js sha256 ad15e26d1c9b6271bb37ae1eb2f8d4f5a9b1d8e68a35e9c1dda68a7513a12497;
  build input digest (before==after) sha256:84b71088033add40d42d2580948b16172bf1f23542cf79cc382812b4ce4d0acb;
  src .sha256 sidecars match current src (Domain f6a074f0…, Codec 71cccd08…,
  Transition 80a210b7…, Main 4f1954dc…).


CANONICAL_BRQ_GATE_MEMBERSHIP_TARGET_COMMAND_ACTUAL_RESULT=
  NOT CLOSED (gap). The BRQ-04-A formal and correspondence targets were executed
  DIRECTLY on the committed subject (see receipts), but the canonical VTK gate
  registry membership (B12) was NOT added this ACT. Direct-run is not canonical
  membership. This is a required reopen item.

FORMAL_MODEL_HARNESS_DECISION_MODULE_IDENTITIES_AND_EXECUTED_RECEIPTS=
  Frozen bytes UNCHANGED. Executed on committed subject:
  - Dafny formal gate: tools/formal-verification/verification/brq02.formal-verify.ts
    --out-dir .../formal → BRQ02_FORMAL_VERIFY PASS: VERIFIED=127 ERRORS=0,
    DAFNY_VERSION=4.11.0, EXECUTED_ROWS=81, HARNESS_EXPECTED_EQUALITY=EXACT,
    HARNESS_NEGATIVE_CONTROL=DETECTED, artifact edb57047…, model 7ae0539e…,
    harness f6b06482….
  - BRQ-04-A correspondence:
    tools/formal-verification/verification/brq04a.correspondence.ts →
    PRODUCTION_SHA256=cc4496ba…, ORACLE_SHA256=d3ed6960…, ROWS_TOTAL=81
    ROWS_MATCHED=81, NEGATIVE_CONTROL=DETECTED, PASS failures=0.

EXECUTABLE_GATES_ACTUALLY_RUN=
  1. Elm suite scripts/test-elm.sh (elm-test 0.19.x, elm 0.19.2) —
     39/39 PASS (27 incumbent + 10 BRQ-04-B + 2 new C02/C03 barrier).
  2. bun tools/formal-verification/verification/brq04a.correspondence.ts —
     81/81 PASS, negative control DETECTED (brq04a-correspondence.log).
  3. bun tools/formal-verification/verification/brq02.formal-verify.ts —
     127 verified / 0 errors PASS (formal/).
  4. bun factory/scripts/check-repository-hygiene.ts — PASS (22306 tracked paths).
  5. apps/vscode bun run check-types — EXIT=0 (gate-extension-typecheck.txt).
  6. scripts/build-elm.sh — rebuilt artifact ad15e26d…, input digest 84b71088….
  7. C01 older-reader discriminator (bun, disposable /tmp fixtures) —
     PRE-REPAIR erasure reproduced; POST-REPAIR old reader refuses v4.

EVIDENCE_PATH_AND_SHA256SUMS=
  .factory/acts/ACT-CLINEMM-VE-BRQ-04-B-C1/ — terminal.md,
  COMPATIBILITY-MATRIX.md, subject-identity.txt, brq04a-correspondence.log,
  gate-repository-hygiene.txt, gate-extension-typecheck.txt, formal/,
  c01/ (c01-old.json, c01-new.json, c01-old-v4.json, c01-new-v4.json,
  relative-snapshot.json, relative-snapshot-v4.json, discriminator.mjs,
  Harness.elm, reader-identities.txt), SHA256SUMS.

LEDGER_DISPOSITION_AND_OUTSTANDING=
  repository-hygiene PASS and extension-typecheck PASS on committed SUBJECT
  (host-verifiable children). Root settled by semantic attestation stating D2
  COMPATIBILITY_OR_QUALIFICATION_PARTIAL with explicit reopen below.

PRODUCTION_SEMANTIC_DELTA=BOUNDED_RELATIVE_REPRESENTATION_COMPATIBILITY_CLOSURE
HOST_ISSUED_BRQ_CREDIT_AND_SETTLEMENT=NOT_AUTHORIZED
FULL_LIVE_HOST_BINDING_STABILITY_ASSURANCE_EFFECT_TIME_AUTHORITY=BRQ04_C_PENDING
FEATURE_DEFAULT=OFF
LIVE_QUALIFICATION=NOT_EXECUTED
PUSH_RELEASE_VSIX_INSTALL=NOT_AUTHORIZED

BRQ04_C_READINESS_AND_EXACT_REOPEN_CONDITION=
  DELIVERED for BRQ-04-C: explicit relative-capable schema v4 barrier (Elm
  codec/transition + TS contracts/bridge), executed older-reader discrimination
  (pre-B reader refuses v4; silent v3 erasure closed), legacy v3 preserved,
  codec round-trip witnesses C02/C03 green. Actual host ingress remains CLOSED;
  no live relative credit/settlement.
  REOPEN (D2 -> D1) — required items still open:
   (1) W2.B typed historical binding extension: add explicit comparison revision
       and evaluation-occurrence identity to RelativeVerificationBinding (Elm
       Domain/Codec + TS bridge + decode validation), preserving audit refs and
       full obligation identity, without minting host capability.
   (2) B12: register the BRQ formal + correspondence target in the canonical VTK
       gate registry with source/dependency identities and execute via the
       canonical route.
   (3) C04/B07: a TS vitest witness exercising contracts.snapshotValid on new
       relative + malformed/ambiguous fixtures, plus the full Elm typed-rejection
       matrix; TS elm-bridge round-trip witness.
   (4) C05/C06: finite assurance/source matrix extension beyond
       RequireHostVerification+VerifiedByHostObservation; alternate
       attestation/completion/dependency/verification path witnesses.
   (5) C07/C08/C09: projection non-interference re-audit (progress-projection /
       terminal-telemetry-report), historical v4 read creates no authority, and
       post-repair default-off host-ingress refusal witness.
  BRQ-04-C premises still pending: full host ObligationBinding, authority-owned
  bounded stability policy (baseline+candidate), numeric assurance mapping,
  current epoch/evaluation + effect-time revalidation, Q01-Q12 settlement
  witnesses. A persisted receipt cannot recover live authority. Provenance / OS
  isolation / continuous integrity / durable cross-restart BRQ evidence authority
  remain NOT_ESTABLISHED. BRQ-05 HOLD; default OFF.

