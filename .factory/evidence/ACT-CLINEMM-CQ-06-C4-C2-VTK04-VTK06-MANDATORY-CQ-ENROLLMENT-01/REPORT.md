# ACT-CLINEMM-CQ-06-C4-C2-VTK04-VTK06-MANDATORY-CQ-ENROLLMENT-01

Disposition: D1 `CQ06_C4_C2_VTK04_VTK06_ACCEPTED_CURRENT_AND_NINE_SUBJECT_MANDATORY_COHORT_CLOSED`.
Product: VTK-04 `vtk-kernel.editor-auto-approval` re-accepted CURRENT by genuine
incumbent supersession (`ACC-CQ03-EDITOR-AUTO-APPROVAL-2f8a9225546a` supersedes
`ACC-CQ02C1-EDITOR-AUTO-APPROVAL-001`) and the two VTK-06 scopes
(`vtk-kernel.local-receipt-gate`, `vtk-kernel.local-observed-subject`) first
accepted CURRENT, followed by the explicit nine-subject mandatory CQ policy
`cq06-nine-subject-mandatory-cohort-v1` activated on a final committed subject.
Production runtime delta: NONE. The gate executed the normal three scopes
(`BASE_PROOF_QUALIFICATION`, `EXECUTABLE_QUALIFICATION`,
`FINAL_COMPOSED_QUALIFICATION`) with `adversarial_settled: false`; no
`ADVERSARIAL_QUALIFICATION`, no unscoped canonical qualification and no
cross-kernel VTK-07 composition is claimed. Hosted required-check enforcement
is operator handoff and NOT claimed.

## 1. W0 — entry custody and baseline

- Checkout `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`,
  origin `git@github.com:s1onique/clinemm.git`, branch `main`
  (`w0/entry-custody.txt`).
- Entry HEAD `d33236f08e758f7e692b4a3d18166046f30ede56`, tree
  `7133a986685e06708f6f71a9572e5217821c3382`; tracked/staged clean, no
  in-progress Git operation, no stashes, single worktree, no drift.
- Parent manifest (`ACT-CLINEMM-CQ-06-C4-C1-VTK03-DUAL-SCOPE-MANDATORY-CQ-ENROLLMENT-01/SHA256SUMS`)
  verified 19/19 committed blobs at entry.
- Entry accepted index (committed blob at entry HEAD) SHA256
  `58d4b9664098b0291ce828fcb9479e045493adbaeca3b4d05e4705ecab705f54`, 8 rows
  (six mandatory + VTK-04 legacy + VTK-10
  `ACC-CQ03-VTK10-ELM-OBLIGATION-ELIGIBILITY-17d47d868d6e` protected).
- Baseline strict six-subject freshness at entry HEAD: exit 0, 6/6 CURRENT
  (`w0/baseline-strict-6-of-6.json`).
- Baseline no-selector `ci-qualification.ts --mode check --ref HEAD`: exit 0,
  stage `REUSE_CURRENT`, policy `cq06-six-subject-mandatory-cohort-v1`,
  denominator 6, guard ok, `proofInvocations: 0`, `publicationCount: 0`,
  `fullCensusOk: false` (`w0/baseline-ci-check.json`).
- VTK-04 legacy row custody (`w0/entry-custody.txt`): acceptance
  `ACC-CQ02C1-EDITOR-AUTO-APPROVAL-001`, receipt
  `.factory/evidence/ACT-CLINEMM-VTK-CQ-02-C1-FRESHNESS-AUTHORITY-INTEGRITY-CLOSURE/w3/qualify-receipt.json`
  SHA256 `b66afb3e1ee0a1d99701f0427df5bcacd8ba372c6bd15d0c60f8b8c7234d43ef`
  (byte-identical at seal time), input fingerprint
  `aad2360292ed390ba0aeba0a7b56f0af953b3547360f088b1af2cf092bfa30b0`,
  qualified subject `56ed97478cfc0a2a56cb1973c44075e720e795a1` / tree
  `6c4c3aa50894448f1a600b86eebb6704207cb3a5`. `git cat-file -t
  56ed97478cfc0a2a56cb1973c44075e720e795a1` failed (exit 128): the historical
  qualifying object is genuinely absent locally and was not substituted,
  reconstructed or fetched.
- VTK-04 read-only refusal plan (`w0/vtk04-plan-refusal.json`) reproduced the
  typed provenance refusal; the plan-only evaluation executed nothing.
- VTK-06 baselines: both scopes readiness REGISTERED, historical QUALIFIED,
  legacy binding only, `LEGACY_UNRECORDED_REQUIRED_INPUTS` +
  `TOOLCHAIN_IDENTITY_INCOMPLETE`, already understood by incumbent
  `diagnosisUnderstood`; no admission change was made (`w0/plan-all.json`).

## 2. W1 — narrow VTK-04 supersession admission and exact evidence destination

Commit `38e459e039789e9c58e97eef9a7a5292c88c7080`, tree
`23bc97675dbcdac0bcc460b62988866eea5855fe`.

- `status/selective-requalify.ts`: `EDITOR_AUTO_APPROVAL_SUPERSESSION_ADMISSION`,
  `sameRequiredScopeSet`, `admitsEditorAutoApprovalProvenanceSupersession`
  (scope-local, exact audited incumbent tuple read from the authoritative
  evaluated committed index; selection still `REFUSED` with only
  `ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE` naming `56ed9747…`; exact
  four legacy-unrecorded inputs; no changed/missing/unobservable inputs).
  `SelectivePlanOptions.acceptedIndex` threaded from `runCli` through the
  incumbent `loadAcceptedReceiptIndex(snapshot)`; absent context refuses.
  `SELECTIVE_CQ06_C4_C2_EVIDENCE_ROOT` added to
  `SELECTIVE_ALLOWED_EVIDENCE_ROOTS` (exact root only, no wildcard).
- New `selective-requalify.vtk04.admission.test.ts` (ADM-01..ADM-09): positive
  exact tuple → `RUN_CANDIDATE`; plan-only zero execution; missing context,
  altered identity/path/hash/fingerprint/subject/scope/phase set/commit/tree,
  malformed or duplicate index, wrong selector, unrecognized reason, unrelated
  input drift and foreign subject all refuse; the old baseline stays
  UNKNOWN/REFUSED and a fresh candidate never becomes CURRENT before the
  committed accepted index (9 pass / 0 fail, `w1/vtk04-admission-tests.log`).
- No change to `gate/kernels.ts`, `gate/vtk-qualify.ts`, the theorems, the
  oracle, the harnesses, the differentials or production source.

## 3. Pinned environment and invocation

- `nix develop --offline path:./tools/formal-verification` with explicit
  `$HOME/.bun/bin` on PATH and an invocation-owned writable `XDG_CACHE_HOME`;
  `flake.lock` SHA256
  `28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8`.
- Receipt-recorded effective tool identities in all three receipts: Dafny
  `4.11.0`, Z3 `4.16.0` (`…-z3-4.16.0/bin/z3`), Node `v22.22.3`, Bun `1.4.4`,
  LemmaScript `0.6.21`, `lockfile_sha256`
  `2cff087794adce98b917143c84d034c36b2802dc755dbf624f27ce0317dbbf7e`.
- Incumbent child argv observed for each run: `nix develop --offline
  path:./tools/formal-verification --command bash
  tools/formal-verification/qualify.sh --kernel <kernel-id>`.
- Exactly one execution invocation per target (1/1/1); no retries, no
  all-target run, no re-execution of an unchanged CURRENT member.

## 4. W2a — VTK-04 genuine supersession

- Qualifying HEAD `38e459e039789e9c58e97eef9a7a5292c88c7080`, tree
  `23bc97675dbcdac0bcc460b62988866eea5855fe`; 1 invocation; exit 0
  (`w2/editor-auto-approval-qualification.log`, `w2/editor-auto-approval-run.meta`).
- Receipt `editor-auto-approval/vtk-kernel.editor-auto-approval.2f8a9225546a.qualify-receipt.json`
  SHA256 `555c2382860558d72c7f1dffa130f4af617dfeb71cc5f0df0f1c30c8fb0e0530`.
- Three scopes PASS; `evaluateEditAutoApproval_ensures` verified count 2;
  differential vs `verification/vtk04.differential.ts` flat 12/12 (12 unique
  keys, 0 mismatches/duplicates/missing/extra); domain/conservation/
  normalization/formal and BWA correspondence phases settled; derived FINAL
  PASS. `adversarial_settled: false` (no fresh adversarial claim).
- Acceptance `ACC-CQ03-EDITOR-AUTO-APPROVAL-2f8a9225546a`, input fingerprint
  `b221dcdba59cc989232b6acbba47acfd4347719062c851de86273bdc82df5d88`,
  `supersedesAcceptanceId: ACC-CQ02C1-EDITOR-AUTO-APPROVAL-001`; committed
  atomically with the generated index at `f0cf4518996f7e32ec1627ffab1cbd6437b57c6e`.
  Index 8→8; the seven other rows untouched; the old predecessor receipt bytes
  are conserved (digest above). Post-run strict evaluation 7/7 CURRENT
  (`w2/post-vtk04-strict-7-of-7.json`).

## 5. W2b/W2c — VTK-06 first acceptances (two distinct scopes, shared overlay)

- `vtk-kernel.local-receipt-gate` qualified at HEAD
  `f0cf4518996f7e32ec1627ffab1cbd6437b57c6e` (1 invocation, exit 0;
  `w2b/local-receipt-gate-qualification.log`). Receipt
  `local-receipt-gate/vtk-kernel.local-receipt-gate.301b27e8fd26.qualify-receipt.json`
  SHA256 `3c79e03101891ff666c6e17d1beb6a7524f8908c4bed858b8aa63b03759adf87`;
  acceptance `ACC-CQ03-LOCAL-RECEIPT-GATE-301b27e8fd26`, fingerprint
  `e4d0fbe076830380c00452e3cd5e9b6cad28d07f2ff8dcb05f6034cc5b0ec95f`, first
  acceptance (no superseded id). Committed at
  `788c89dde011154eb44d40010ee00d84e9b82426`; index 8→9.
- `vtk-kernel.local-observed-subject` qualified at HEAD
  `788c89dde011154eb44d40010ee00d84e9b82426` (1 invocation, exit 0;
  `w2c/local-observed-subject-qualification.log`). Receipt
  `local-observed-subject/vtk-kernel.local-observed-subject.ed89bdf62958.qualify-receipt.json`
  SHA256 `7d269073147c44f0cff3061b6129df52c6720207520e529003e1c7c0a82a367f`;
  acceptance `ACC-CQ03-LOCAL-OBSERVED-SUBJECT-ed89bdf62958`, fingerprint
  `e4d0fbe076830380c00452e3cd5e9b6cad28d07f2ff8dcb05f6034cc5b0ec95f` (same
  bytes, shared overlay closure — expected), first acceptance. Committed at
  `05c3f031dcc5876db65af777b1bcc0fbf5371afc`, tree
  `48df5ee9fb79badaba1e020921658fda7713f973`; index 9→10.
- Per-scope evidence: `classifyLocalReceiptGate_ensures` (12 frozen ensures)
  and `classifyObservedLocalSubject_ensures` (6 frozen ensures); differential
  `verification/vtk06.differential.ts` executed the complete finite populations
  `#RECEIPT_GATE` 16,384 unique keys and `#OBSERVED_SUBJECT` 64 unique keys
  (16,448 total) with 0 mismatches; shared `harness_vtk06.dfy` and the
  `vtk06.local-receipt-consumption` overlay are counted once as shared support.
  Neither receipt claims the other scope's symbol.
- Preactivation: strict 9/9 at `05c3f031d` exit 0 with all nine CURRENT and the
  three new scopes resolved via `ACCEPTED_INDEX_ENTRY` /
  `COMPLETE_WHOLE_FILE` (`w2b/preactivation-strict-9-of-9.json`); the incumbent
  six-member aggregate check still PASS at policy
  `cq06-six-subject-mandatory-cohort-v1` (`w2b/preactivation-ci-6-member-check.json`).
- Final index (`tools/formal-verification/status/accepted-receipts.index.json`)
  SHA256 `e757de9c22cf4fe2e7ec7599aa3f56fb1766c757c113130e7f2ed20a4b9a5b82`,
  10 rows: the six incumbent rows and VTK-10 conserved; VTK-04 row carried the
  successor identity; two VTK-06 rows appended.

## 6. W3 — explicit nine-subject mandatory activation

Commits `8488c3767107577c610e32f3284d900bdfb2bc0` (policy) and
`bffdebc40c77b740cd296d187d932dd357aacfb5` (state-dependent test alignment).

- `status/registrations.ts`: VTK-04 and VTK-06 policy identities derived from the
  incumbent `incumbentGateKernelIdentity()`/`KERNELS` (no second roster).
- `status/ci-qualification.ts`: `CI_MANDATORY_COHORT_POLICY_VERSION` bumped to
  `cq06-nine-subject-mandatory-cohort-v1`; the three new member/scope pairs
  appended after the conserved six; `buildReportOnlyRoster` suppresses the
  stale non-gating `conservationControl` labelling for mandatory members (the
  legacy VTK-04 control can no longer suggest an exemption).
- Focused tests: `ci-qualification.test.ts` 37 pass / 0 fail including
  COHORT-18 (check-only: 0 invocations, 0 publications, index bytes conserved),
  COHORT-19 (each new member load-bearing: missing accepted-index entry
  refuses), COHORT-20 (one VTK-06 receipt cannot cover both scopes), COHORT-21
  (legacy VTK-04 conservation control cannot exempt its mandatory scope),
  COHORT-22 (scope mismatch / unsupported route / ambiguous registration
  refuses). `selective-requalify.sdt02.test.ts` cardinality assertion aligned
  causally to the real nine-member policy (9 pass / 0 fail).

## 7. W4 — final gates, census, host gates

- Strict nine-subject freshness: exit 0, applicability CURRENT 9 / STALE 7 /
  UNKNOWN 7 / NOT_QUALIFIED 2 (`w4/final-strict-9-of-9.json`). Only the nine
  mandatory subjects are CURRENT; the wider roster is NOT all-CURRENT.
- `ci-qualification.ts --mode check --ref HEAD`: exit 0, policy
  `cq06-nine-subject-mandatory-cohort-v1`, denominator 9, resolved `true`,
  `guard.ok: true`, `gaps: []`, verdict PASS CURRENT, stage `REUSE_CURRENT`,
  `proofInvocations: 0`, `publicationCount: 0`, `fullCensusOk: false`
  (`w4/final-ci-nine-member-check.json`).
- Census (`w4/census.json`, probe `w4/census-probe.ts`): 406 tracked `.dfy`
  (191 ACTIVE_MODEL, 111 NEGATIVE_CONTROL, 104 FROZEN_HISTORICAL, 0
  UNCLASSIFIED); 11 supported routes / 14 refused; 165 unrouted active paths
  pending; `cohortOk: true`, `fullCensusOk: false` with gaps
  `CQ_ENROLLMENT_MISSING`, `PROOF_ROUTE_MISSING`, `ROUTE_UNSUPPORTED`; unique
  mandatory `.dfy` inputs 20→22 (VTK-04 harness once + shared VTK-06 harness
  once); all nine members supported with 0 missing inputs. VTK-07 and VTK-10
  supported routes remain pending enrollment; `harness_classify.dfy` remains
  pending.
- Focused suites (7 files): 149 pass / 0 fail (`w4/focused-suites.log`).
- Host gates on the committed subject: `bun run verify:repository-hygiene`
  exit 0 (`w4/repository-hygiene.log`); `cd apps/vscode && bun run check-types`
  exit 0 (`w4/extension-typecheck.log`).

## 8. Seal

`SHA256SUMS` records the digest of every evidence file except itself and was
verified from committed bytes. External predecessor receipts, parent evidence
and the frozen historical objects were never modified.
