# ACT-CLINEMM-CQ-06-C4-C1-VTK03-DUAL-SCOPE-MANDATORY-CQ-ENROLLMENT-01

Disposition: D1 `CQ06_C4_C1_VTK03_DUAL_SCOPE_ACCEPTED_CURRENT_AND_SIX_SUBJECT_COHORT_CLOSED`.
Product: two exact VTK-03 scopes (`vtk-kernel.renewal-classification`,
`vtk-kernel.renewal-decision`) newly accepted CURRENT and made explicitly mandatory
on the same final committed subject as the incumbent four, with the legitimately
staled `vtk-kernel.renewal-budget` restored by genuine incumbent supersession.
Production runtime delta: NONE. No full-family/global proof closure and no hosted
enforcement claim (hosted required-check enforcement is operator handoff).

## 1. W0 — entry custody and baseline

- Checkout `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`,
  origin `git@github.com:s1onique/clinemm.git`, branch `main`.
- Entry HEAD `d75fbbea9ec04789eb0d55605edaf65ff8bf4d4d`, tree
  `1b40a9a71466acae2dac761398f7d89be618d208`; tracked/staged clean, no in-progress
  Git operation, no drift observed at entry.
- Parent manifest (`.factory/evidence/ACT-CLINEMM-CQ-06-C3-C3-C2-C1-.../SHA256SUMS`)
  verified with `shasum -a 256 -c` at entry and again at seal time: all OK.
- Baseline strict four-subject check at entry: 4/4 CURRENT, exit 0
  (`w0/baseline-strict-4-of-4.json`).
- Baseline no-selector `ci-qualification.ts --mode check --ref HEAD`: exit 0,
  stage `REUSE_CURRENT`, policy `cq06-four-family-mandatory-cohort-v1`,
  denominator 4, guard ok, `proofInvocations:0`, `publicationCount:0`,
  `fullCensusOk:false` (`w0/baseline-ci-check.json`).
- Accepted index at entry: 6 rows, SHA256
  `836655371ecff56f8995e0afcef842278841a8883168b29ffc8124623866b671`; no VTK-03 rows.
- VTK-03 baseline observations for both scopes: historical QUALIFIED, selection
  `HISTORICAL_REGISTERED_BINDING` (not ACCEPTED_INDEX_ENTRY), applicability UNKNOWN,
  readiness REGISTERED, reasons `LEGACY_UNRECORDED_REQUIRED_INPUTS`
  (`gate/kernels.ts`, `gate/vtk-qualify.ts`) and `TOOLCHAIN_IDENTITY_INCOMPLETE`
  (`solver`, `pinned_environment`, `pinned_environment_lock`), i.e. already in
  `UNDERSTOOD_UNKNOWN_CODES`; the historical receipt was never promoted.

## 2. W1 — bounded repairs (test health, execution admission, VTK-03 input binding)

| Work | Commit | Tree | Content |
| --- | --- | --- | --- |
| W1a | `583592b3ab44f5cd2dac0605c90fbe5138add8b0` | `4e693b99809c302ccc92aaf0ea2b8fc74c99ed22` | test-only repair of stale SDT-02 discriminator fixtures (`selective-requalify.sdt02.test.ts`) using a controlled `FixtureSnapshot` overlay on a real committed snapshot; the real index and predecessor receipt bytes were never modified |
| W1b | `d83e3f371a5b3caa5cd4d2de01aad27222810be4` | `97f55a5a36991e79bd0a2f73e9cdd0f2cf65dcd2` | bind the executed VTK-03 harness and driver: `gate/vtk-qualify.ts` records `harness_vtk03.dfy` and `vtk03.differential.ts` in `runner_identities`; `status/registrations.ts` requires those exact paths as whole-file inputs for both VTK-03 registrations; binding tests in `selective-requalify.vtk03.binding.test.ts` |
| W1c | `bf981f2a1759cc7942b09f4686c3b86ef21447a9` | `6faaac146e5473d61991a67a4c4d1913102922a5` | add exactly this ACT's evidence root to `SELECTIVE_ALLOWED_EVIDENCE_ROOTS` (no wildcard); destination refusals for traversal, symlink escape, foreign root and overwrite |

W1b is the shared-gate edit that changed the recorded `gate/vtk-qualify.ts` digest
and therefore legitimately staled `vtk-kernel.renewal-budget`; that dependency is
restored in W2b by genuine incumbent supersession (never by freezing hashes or
excluding the changed runner from the required roster).

## 3. Pinned environment and invocation

- Pinned environment: `nix develop --offline path:./tools/formal-verification`;
  `flake.lock` SHA256 `28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8`.
- Measured effective tool identities recorded by the receipts and gate shell log:
  Dafny `4.11.0`, Z3 `4.16.0` (`/nix/store/...-z3-4.16.0/bin/z3`), Node
  `v22.22.3`, Bun `1.4.4`, LemmaScript `0.6.21`, receipt `lockfile_sha256`
  `2cff087794adce98b917143c84d034c36b2802dc755dbf624f27ce0317dbbf7e`.
- Runner identities in all three receipts: `tools/formal-verification/gate/vtk-qualify.ts`
  `7c10217668306bb59d45ee05adc4e5d87eb337a978a2f828cd24f3e178fa0ebf`,
  `tools/formal-verification/gate/kernels.ts`
  `66858b6ba8ffff1e7138a0b720e6bf6c1cf6bcb1394014eb226e4d8e59de7fb6`,
  `tools/formal-verification/verification/harness_sweep.dfy`
  `40020e6361052371bd9fc847f50f722f62a8e3353f02e4edd0edb62b55f9f153`,
  plus the W1b binding (`harness_vtk03.dfy`, `vtk03.differential.ts`).
- Invocation form (one subject per execution; serialized because the accepted index
  is shared):
  `bun tools/formal-verification/status/selective-requalify.ts --ref <CLEAN_HEAD> --execute --select <subject> --limit 1 --receipt-dir .factory/evidence/$ACT/<dir>`
  with child `bash tools/formal-verification/qualify.sh --kernel <kernel-id>`
  (scoped base mode; no unscoped all-target gate run).

## 4. W2 — genuine scoped qualification and committed acceptance

### 4.1 `vtk-kernel.renewal-classification`

- Qualifying subject commit `bf981f2a1759cc7942b09f4686c3b86ef21447a9`, tree
  `6faaac146e5473d61991a67a4c4d1913102922a5`; one genuine executed attempt, exit 0
  `CANDIDATE_PREPARED` (`w2/classification-qualification.log`).
- Acceptance ID `ACC-CQ03-RENEWAL-CLASSIFICATION-60c2792b97d8`;
  receipt `classification/vtk-kernel.renewal-classification.60c2792b97d8.qualify-receipt.json`,
  SHA256 `757ca0e2f8f890e7453f28d3a056b9077082188209796646caff9681c399b046`,
  inputFingerprint `338ad8b996f652fb1e8bfad65e30bf8c6c58ce247897e3a2a36acb7db1889d4f`.
- Required scopes evidenced in the receipt: `BASE_PROOF_QUALIFICATION`,
  `EXECUTABLE_QUALIFICATION`, `FINAL_COMPOSED_QUALIFICATION`; derived final PASS for
  the selected kernel scope only.
- Base proof: 9 stages PASS (source, contract, regenerate, generated, coverage,
  audit, verify and supporting stages); `verify` = 2 verified / 0 errors / 0
  timeouts; `classifyRenewalProgressCore_ensures=1` (the shared overlay roster also
  reports `decideRenewalCore_ensures=1`).
- Executable differential over the generated model harness `harness_vtk03.dfy` and
  the real production `vtk03.differential.ts`: `#CLASSIFY 32/32` (32 unique keys),
  `#DECISION 40/40`, `#COMPOSE 256/256`.
- Explicit scoped exclusions recorded by the gate:
  `SCOPED_KERNEL_SELECTION_EXCLUDES_OPD`, `..._RID`, `..._TOCA`,
  `..._TOCA_HANDOFF`, `SCOPED_SELECTION_EXCLUDES_COMPOSITION_MEMBERS`.
- `adversarial_settled: false` — base mode does not execute
  `ADVERSARIAL_QUALIFICATION`; no fresh adversarial campaign is claimed. The 256
  composition rows are within-overlay composition, not the VTK-07 cross-kernel campaign.
- Acceptance commit `9754debdc8b6943b9c4d4387410a2b7f546d1db2`, tree
  `4d0d8f6fd24b6440c5d741bdcd6bb4f0fd887e7a` (receipt + generated index committed
  together; index 6 → 7).

### 4.2 `vtk-kernel.renewal-decision`

- Qualifying subject commit `9754debdc8b6943b9c4d4387410a2b7f546d1db2`, tree
  `4d0d8f6fd24b6440c5d741bdcd6bb4f0fd887e7a`; one genuine executed attempt, exit 0
  `CANDIDATE_PREPARED` (`w2/decision-qualification.log`).
- Acceptance ID `ACC-CQ03-RENEWAL-DECISION-2f6a534d0803`;
  receipt `decision/vtk-kernel.renewal-decision.2f6a534d0803.qualify-receipt.json`,
  SHA256 `d77b4460d0780d6d5bff8179a6f37b6176d0a41d511c51be16b0ca5dca2d7523`,
  inputFingerprint `338ad8b996f652fb1e8bfad65e30bf8c6c58ce247897e3a2a36acb7db1889d4f`
  (same input closure bytes as classification: the overlay is shared, but the
  acceptance identities, requested scopes and per-declaration obligations are distinct;
  no receipt was copied or relabelled).
- Base proof: 9 stages PASS; `verify` = 2 verified / 0 errors / 0 timeouts;
  `decideRenewalCore_ensures=1`.
- Differential: `#CLASSIFY 32/32`, `#DECISION 40/40`, `#COMPOSE 256/256`; same
  `SCOPED_*` exclusions; `adversarial_settled: false`.
- Acceptance commit `b249ce46e8ef5ad6dc576f7ff3836100cc758466`, tree
  `023c433eef817a410bfb1155c24408dbdb07ac9e` (index 7 → 8).

Index conservation: only the two new rows were appended; the protected rows
(`vtk-kernel.editor-auto-approval`, `vtk10.elm-obligation-eligibility`,
`espc02.epistemic-progress-authority`, `sdt02.revision-safe-formatter`,
`sdt05.exact-content-search`) and their receipt digests were unchanged. The
historical legacy receipt bytes (`.../ACT-CLINEMM-VTK-07-C3-CANONICAL-EVIDENCE-INTEGRATION-01/raw/canonical-normal-receipt.json`)
were left untouched.

## 5. W2b — necessary renewal-budget supersession

- Cause: W1b's necessary shared-gate edit changed the recorded
  `tools/formal-verification/gate/vtk-qualify.ts` digest, producing typed
  `INPUT_CHANGED` for the established `vtk-kernel.renewal-budget` acceptance
  `ACC-CQ03-RENEWAL-BUDGET-7be2bb5113f1`; the old row/receipt were retained as a
  valid baseline STALE before supersession.
- Narrow admission: `f208dc421ba5cf18878db83f9b32855e0fb28cdc`
  (tree `99c77748db19bf8ec9e556c17177ecc7f2aa0caf`) adds
  `admitsBindingRepairSupersession` / `RENEWAL_BUDGET_BINDING_REPAIR_SUPERSESSION`
  confined to exact subject/scope/incumbent ID, a single
  `ACCEPTED_RECEIPT_INPUT_CLOSURE_INCOMPLETE` reason, the only changed input
  `gate/vtk-qualify.ts`, and exactly the two unrecorded executable inputs
  (`vtk03.differential.ts`, `harness_sweep.dfy`). The policy was not widened to
  forgive drift.
- Genuine incumbent supersession run at `f208dc421ba5cf18878db83f9b32855e0fb28cdc`:
  exit 0, `ACC-CQ03-RENEWAL-BUDGET-963bb58f0d3c` superseding
  `ACC-CQ03-RENEWAL-BUDGET-7be2bb5113f1`; receipt
  `renewal-budget/vtk-kernel.renewal-budget.963bb58f0d3c.qualify-receipt.json`,
  SHA256 `8bff185aa3e22bf0ce1832dbf865351969eb63a1eb99a653c7ae3062a3abd65f`,
  inputFingerprint `05c4913cc5160a6b19ae8a08145d30b91c9f1cd7d2ac4470c5ac50f0c323b992`.
- Measured results: base proof PASS (`renewalBudget_ensures=1`, `verify` = 1 verified /
  0 errors), differential `(flat) 504/504` (504 unique keys, unique-key digest
  `2b40cbc275ff448a1992caf746da806e8002106229f3925afa940828fde4036a`).
- Acceptance commit `5969be5a706440c46ee8cd73c0eb8f0bf1e5c55b`, tree
  `f122fe8ea518cb4d26a08eb70bbefd994b8a4d9b`; index cardinality unchanged (8).
  The predecessor receipt bytes were preserved.

## 6. W3 — explicit six-subject mandatory cohort policy

- Commit `591527566b9749d78faab6f3f5ec7bc48fdd5cb1`, tree
  `28756cbe964919e39e393ffadbbde4617d6fe46f`; policy version
  `cq06-six-subject-mandatory-cohort-v1`, six declared subject/scope pairs in
  conserved order (incumbent four first, then `vtk-kernel.renewal-classification` and
  `vtk-kernel.renewal-decision`).
- Registration identities are derived from the incumbent `KERNELS`/`OVERLAYS` via
  `incumbentGateKernelIdentity()` (`VTK03_*_SUBJECT_ID`, `VTK03_*_CANONICAL_SCOPE`) —
  no second registry. The shared `harness_vtk03.dfy` support path is allowed without
  duplicate proof-path cardinality and without scope ambiguity.
- Load-bearing tests added (COHORT-15..18) and incumbent cardinality assertions
  aligned (CI01, COHORT-01/03/09/12/14, SDT02-W1-07): per-member absent / STALE /
  missing provenance / duplicate registration / wrong scope / unsupported route all
  fail the mandatory cohort; a single VTK-03 receipt never stands in for both scopes;
  check-only purity verified (0 invocations, 0 publications, index bytes conserved);
  out-of-cohort pending gaps remain pending and `fullCensusOk=false` is retained.
- A pre-existing latent COHORT-13 drift-target defect was corrected to the real roster
  input `apps/vscode/src/sdk/native-document-formatter.ts` (verified to yield SDT-02
  STALE / INPUT_CHANGED).
- No automatic enrollment, no workflow/job/trigger change, no authorization variable
  change; the policy is a check-only consumer of accepted CURRENT.

## 7. W4 — final exact-subject gates and census

- Preactivation (before the W3 policy commit): strict 6/6 CURRENT
  (`w2/preactivation-strict-6-of-6.json`), and the no-selector check still resolved
  the incumbent four-member denominator (`w2/preactivation-ci-4-member-check.json`).
- Final strict six-subject check: exit 0; applicability `CURRENT: 6` (both VTK-03
  scopes ACCEPTED_INDEX_ENTRY, MATCHED / COMPLETE_WHOLE_FILE); summary
  `subjectCount 25`, `STALE 7`, `UNKNOWN 10`, `NOT_QUALIFIED 2`,
  `inspectedInputs 1334` (`w4/final-strict-6-of-6.json`).
- Final no-selector `ci-qualification.ts --mode check --ref HEAD`: exit 0,
  `REUSE_CURRENT`, cohort policy `cq06-six-subject-mandatory-cohort-v1`,
  denominator 6, all six resolved, guard ok / gaps [], `proofInvocations: 0`,
  `publicationCount: 0`, `fullCensusOk: false` (`w4/final-ci-six-member-check.json`).
- Focused suites: `ci-qualification.test.ts` 33/33,
  `selective-requalify.sdt02.test.ts` 9/9, `freshness-status.test.ts` 45/45,
  `selective-requalify.test.ts` 20/20, `selective-requalify.vtk03.binding.test.ts`
  10/10, `proof-coverage.ts` exit 0 (`w4/focused-suites.log`,
  `w4/sdt02-focused-tests.log`, `w3/ci-qualification-focused-tests.log`).
- Host gates: `bun run verify:repository-hygiene` exit 0;
  `cd apps/vscode && bun run check-types` exit 0 (`w4/repository-hygiene.log`,
  `w4/extension-typecheck.log`).
- Whole-tree census (incumbent `evaluateProofCoverage`/`evaluateCohortCoverage`,
  `w4/census.json`): tracked `.dfy` 406 (ACTIVE_MODEL 191, NEGATIVE_CONTROL 111,
  FROZEN_HISTORICAL 104, UNCLASSIFIED 0); unroutedActive / unenrolledActive /
  pendingOutOfCohort 165; gap codes `CQ_ENROLLMENT_MISSING`,
  `PROOF_ROUTE_MISSING`, `ROUTE_UNSUPPORTED`; supported routes 11, refused 14;
  cohort ok, gaps [], `fullCensusOk: false`.
- Census delta: mandatory unique consumed proof inputs 19 → 20 `.dfy` — the two
  VTK-03 subjects share the single canonical `harness_vtk03.dfy`
  (inputDigest `b51381f2d3690c4f34e1afdc807e6970e8327ee2a6a5aabb2962463ada5b5823`,
  consumedBy both scopes), counted once. No role correction was required.
- `harness_classify.dfy` lineage disposition: it remains an active tracked proof
  input with role ACTIVE_MODEL, `consumedBy: []`, `inputDigest: null` and reasons
  `PROOF_ROUTE_MISSING` + `CQ_ENROLLMENT_MISSING` — i.e. still pending. It was not
  enrolled, not deleted, not artificially excluded, and no fake consumption edge was
  introduced; lineage reconciliation (W5.1 classifier-only 32-row harness vs the
  combined `harness_vtk03.dfy`) stays a transparent pending item.

## 8. Custody

- Evidence root confined to this ACT: `classification/`, `decision/`,
  `renewal-budget/` receipts plus `w0/`, `w2/`, `w2b/`, `w3/`, `w4/` observations;
  `SHA256SUMS` (this manifest excludes itself) covers every scoped evidence file.
- Protected custody: parent ACT manifest verified OK; accepted-index predecessor bytes
  and the protected rows unchanged; historical receipts untouched; no remote writes,
  no branch/ruleset mutation, no VSIX packaging, no GUI/VM/dogfood activation.
- Accepted index after this ACT: 8 rows, SHA256
  `58d4b9664098b0291ce828fcb9479e045493adbaeca3b4d05e4705ecab705f54`.
