ACT_ID=ACT-CLINEMM-VE-BRQ-04-B

TERMINAL_DISPOSITION=D2_BRQ04_B_REPRESENTATION_OR_COMPATIBILITY_PARTIAL

ENTRY_HEAD/TREE=37d66558dbde29c09593dc1c5587af700aec8945 / e46f428c0c9ecf0a3c759f5d5dce8f9ae7cf8793
SUBJECT_HEAD/TREE=ec24fafa2792d4a3432b2472e5bdca3e440bb5d9 / c071175eafaae1b970719cf9efc02309e7dae7ff
FINAL_HEAD/TREE=FINAL_HEAD_IS_THIS_EVIDENCE_COMMIT (evidence-only successor; reported post-commit)

PREDECESSOR_CUSTODY_AND_MANIFEST_VERIFICATION=
  All 7 predecessor manifests verified at entry (predecessor-manifest-verification.txt):
  BRQ-01 9/9, BRQ-02 18/18, BRQ-02-C1 32/32, BRQ-03 11/11, BRQ-03-C1 17/17, BRQ-04 8/8,
  BRQ-04-A 16/16 OK. No predecessor evidence byte modified. Tree clean at entry and after SUBJECT.

ACTUAL_SELECTED_ELM_KERNEL_CODEC_BRIDGE_AND_PERSISTENCE_SEAM=
  Elm kernel apps/vscode/elm/task-work-ledger/src/{Domain,Transition,Codec,Main}.elm compiled by
  scripts/build-elm.sh (elm 0.19.2) to vendor/task-work-ledger.js (gitignored generated artifact).
  Tests: tests/TaskWorkLedgerTest.elm, tests/DependencySettlementRecovery01Test.elm, new
  tests/Brq04bRelativeCriterionTest.elm. Canonical scripts/test-elm.sh runs incumbent + new suite.
  TS boundary (contracts/elm-bridge/coordinator) NOT modified (partial gap).

CRITERION_ASSURANCE_SEPARATION_AND_TYPED_RECEIPT_CONTRACT=
  VerificationCriterion = AbsoluteCriterion | BaselineRelativeCriterion (Domain.elm), independent
  of AssuranceRequirement. RelativeVerificationResult = RelativePass | RelativeBaselinePreserved |
  RelativeRegression | RelativeIndeterminate; relativeResultEligible True only for PASS and
  BASELINE_PRESERVED. RelativeVerificationBinding (task/session/item/condition/requestRevision,
  candidateIdentity, baselineIdentity, comparisonEpoch, policyRevision, assuranceClass).
  Receipt + ItemSpec + WorkItem + ConsumeVerificationPayload extended; absent legacy fields decode
  as absolute/Nothing (fail-safe, never widened).

ACTUAL_KERNEL_TRANSITION_RELATIVE_ABSOLUTE_CROSS_KIND_MATRIX=
  Transition.criterionGuard runs before incumbent checks: criterion mismatch => both-direction
  refusal; absolute forbids relative pair; relative requires eligible result + Verified verdict +
  well-formed binding matching committed identity; incumbent verificationSourceAdmissible gate
  still runs afterwards (assurance independence conserved).

LEGACY_SCHEMA_VERSIONS_MIGRATION_ROUNDTRIP_AND_DOWNGRADE_POLICY=
  schemaVersion stays 3; additive optional fields default absolute/Nothing; v2=>v3 upgrade path
  unchanged. Existing 27 incumbent tests + DependencySettlementRecovery01Test pass unchanged. No
  destructive migration. (Full v3 fixture decode round-trip witness NOT delivered — gap.)

NEW_RECEIPT_STATE_ROUNDTRIP_AND_TYPED_REJECTION=
  Elm Codec encode/decode with strict-nullable relative fields + validateReceipt (absolute forbids
  pair; relative requires eligible well-formed pair; invalid fails closed). DELIVERED at Elm layer;
  TS snapshotValid/bridge round-trip NOT delivered (gap).

PERSISTENCE_RECOVERY_AND_HISTORICAL_RECEIPT_CONSERVATION=
  No new authority on decode/restore: restoreSnapshot clears qualificationAuthority as before; a
  relative receipt is historical data. Incumbent recovery test green.

DISABLED_HOST_INGRESS_AND_NO_ACTUAL_CREDIT=
  Codec.decodeAdmittedCriterion (only decodeItemSpec, the production initialize/breakdown path)
  refuses BaselineRelativeCriterion. No model-facing route self-authorizes relative criterion. NO
  host authentication, BRQ-03-C1 mapping or effect-time revalidation added. NO credit/settlement.

ABSOLUTE_ROUTE_AND_COMPLETION_POLICY_NON_INTERFERENCE=
  Legacy absolute executed_check/host/semantic receipts and completion policy unchanged (27/27
  incumbent suite). Relative Verified carries criterion/result on the receipt so it is
  distinguishable. (Audit/projection consumers not separately re-audited — gap.)

COMPILED_ELM_ARTIFACT_SOURCE_IDENTITY_AND_FRESHNESS=
  build-elm.sh elm 0.19.2; build input digest sha256:a1f93d4bc4469560a34414a9ede382652020adf8f5da53a36f7083959c6d7add
  (before==after); vendor/task-work-ledger.js sha256 916e3718c09dee383d9f9c180cf55de815244ef8e47b1d4824e2307c65f25d2b.
  Freshly compiled on committed source; src .sha256 sidecars updated and committed.

B01_B12_WITNESSES_AND_NECESSITY_DISCRIMINATORS=
  Elm suite 37/37 PASS (27 incumbent + 10 BRQ-04-B structural: B01 absolute, B03 PASS +
  BASELINE_PRESERVED positive, B04 both-direction refusals, B05 regression/indeterminate/
  missing-binding/stale-revision/wrong-condition refusals). See BRQ04B-B01-B12-WITNESS-MATRIX.md.
  B06/B07/B08/B11/B12 are PARTIAL.

BRQ04A_CANONICAL_GATE_MEMBERSHIP_TARGET_COMMAND_ACTUAL_RESULT=
  NOT CLOSED. BRQ-04-A correspondence gate re-executed directly (81/81, negative control DETECTED,
  exit 0) — brq04a-correspondence.log. Canonical VTK target registration NOT added this ACT
  (partial canonical membership remains, unchanged from BRQ-04-A).

FORMAL_MODEL_HARNESS_DECISION_MODULE_IDENTITIES_AND_GATE_RESULTS=
  Frozen model/harness/decision/oracle bytes UNCHANGED from BRQ-04-A. Dafny formal gate NOT
  re-executed this ACT (no formal source changed). Decision module + 81/81 correspondence re-run
  and PASS.

EXECUTABLE_GATES_ACTUALLY_RUN=
  1. scripts/build-elm.sh (elm make Main.elm) — exit 0, reproducible digest.
  2. scripts/test-elm.sh (27 incumbent + 10 BRQ-04-B = 37/37) — exit 0 (brq04b-elm-tests.log).
  3. elm-test tests/Brq04bRelativeCriterionTest.elm (10/10) — exit 0 (structural-kernel-witness).
  4. bun tools/formal-verification/verification/brq04a.correspondence.ts (81/81) — exit 0.
  5. bun factory/scripts/check-repository-hygiene.ts — exit 0 (22242 tracked paths).
  6. apps/vscode extension-typecheck (bun run check-types) — exit 0.

EVIDENCE_PATH_AND_SHA256SUMS=
  .factory/acts/ACT-CLINEMM-VE-BRQ-04-B/ — terminal.md, BRQ04B-W0-CRITERION-ASSURANCE-RECEIPT-
  INGRESS-MAP.md, BRQ04B-B01-B12-WITNESS-MATRIX.md, predecessor-manifest-verification.txt,
  brq04b-elm-tests.log, brq04b-structural-kernel-witness.log, brq04a-correspondence.log,
  gate-repository-hygiene.txt, gate-extension-typecheck.txt, SHA256SUMS.

LEDGER_DISPOSITION_AND_OUTSTANDING=
  repository-hygiene PASS and extension-typecheck PASS on committed subject (host-verifiable
  children). Root settled by semantic attestation stating D2 PARTIAL with explicit reopen.

PRODUCTION_SEMANTIC_DELTA=BOUNDED_TYPED_KERNEL_CODEC_REPRESENTATION
PRODUCTION_BRQ_CREDIT_ISSUANCE_AND_SETTLEMENT=NOT_AUTHORIZED
FULL_HOST_BINDING_STABILITY_ASSURANCE_EFFECT_TIME_AUTHORITY=BRQ04_C_PENDING
FEATURE_DEFAULT=OFF
LIVE_QUALIFICATION=NOT_EXECUTED
PUSH_RELEASE_VSIX_INSTALL=NOT_AUTHORIZED

BRQ04_C_HANDOFF_AND_EXACT_REOPEN_CONDITION=
  Kernel types delivered: Domain.VerificationCriterion (AbsoluteCriterion|BaselineRelativeCriterion),
  Domain.RelativeVerificationResult (pass|baseline_preserved|regression|indeterminate),
  Domain.RelativeVerificationBinding. Serialization: additive optional fields, absent=absolute/
  Nothing (schema v3 unchanged). Host admission + commit-chain owner: BRQ-04-C.
  REOPEN (D2 => D1): (1) TS contracts.snapshotValid + elm-bridge round-trip (B07/B08); (2) canonical
  VTK target registration of the BRQ formal/correspondence gate (B12: 127 verified / 0 errors +
  81/81); (3) v3 fixture decode round-trip + older-reader characterization (B06/B08); (4) audit/
  projection absolute-vs-relative conservation re-audit (B11); (5) Dafny re-run on committed
  subject. Unresolved C premises: full host ObligationBinding, authority-owned stability policy,
  numeric assurance mapping, current epoch/evaluation + effect-time revalidation, Q01-Q12
  settlement witnesses. BRQ-05 stays ON HOLD; default OFF.

