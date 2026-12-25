# ACT-CLINEMM-OPD-01-A02-DOGFOOD-SOURCE-DRIFT-RECOVERY-01

Bounded current-source admission repair. Recovers the mandatory unscoped
adversarial qualification used by the canonical dogfood VSIX builder. Not OPD
redesign, not a new proof family, not a general inventory/recon campaign.

Date: 2026-12-25

## W0 — admission custody

- root: /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review
- origin: git@github.com:s1onique/clinemm.git
- branch: main
- HEAD: 2e907def28e58202fd1b5aa184220e20cabf6cb4
- tree: bb41b60a07b9f3b92ffbdcd5a7f73a4bba3b2fea
- Entry custody: git status --porcelain --untracked-files=all EMPTY (no tracked,
  staged or untracked dirt); git stash list empty; single worktree (this checkout
  at 2e907def2 [main]); no active git operation markers. Observed entry identity
  matched the ACT record exactly (no reset).
- Observed source digests at entry (matched the ACT record):
  - tools/formal-verification/gate/vtk-qualify.ts = 7c10217668306bb59d45ee05adc4e5d87eb337a978a2f828cd24f3e178fa0ebf
  - apps/vscode/src/sdk/SdkController.ts = df80086f3a8907aaea06612a59039a58fa41da7ff7401309f19c70015f87d7f4
  - tools/formal-verification/verification/opd01c5c5.correspondence.manifest.json = bc8b52c424c008b3b011854dc8b573845b9e0a61a708066eaa098d478967816f

### RED reproduction (real functions, unchanged manifest)

validateOpdSourceManifest + opdUnscopedEarlySourceAdmissionPreflight on the
unchanged committed manifest:
ok=false, checked=56, mismatched=[gate:vtk-qualify, production:SdkController],
nativeOk=false; reasons = exactly two hash mismatches:
- subject 'gate:vtk-qualify' hash mismatch: expected 465821c7081b1296… actual 7c10217668306bb5…
- subject 'production:SdkController' hash mismatch: expected d1ee6d61c286aa0b… actual df80086f3a8907aa…
npm's deprecation warning was not the failure.

### Accepted index / exact nine-member CQ at admission (read-only)

bun tools/formal-verification/status/ci-qualification.ts --mode check --ref HEAD:
- evaluatedCommit 2e907def2…, evaluatedTree bb41b60a0…
- stage REUSE_CURRENT, exit 0, reasonCodes []
- cohort policyVersion cq06-nine-subject-mandatory-cohort-v1, kind
  REQUIRED_MANDATORY_COHORT, denominator 9, resolved true
- 9/9 members CURRENT (renewal-budget, espc02, sdt05, sdt02,
  renewal-classification, renewal-decision, editor-auto-approval,
  local-receipt-gate, local-observed-subject)
- guard.ok = true, gaps = []
- fullCensusOk = false (preserved as stated pending coverage;
  pendingOutOfCohortTypes CQ_ENROLLMENT_MISSING, PROOF_ROUTE_MISSING, ROUTE_UNSUPPORTED)
- proofInvocations = 0, publicationCount = 0
- reportOnly: vtk-target.opd01-canonical-adversarial-gate = NOT_QUALIFIED
  supported=false — OPD is selected by the unscoped route, not by the scoped
  mandatory CQ members. No new drift: 9/9 CURRENT at admission.
- C4-C2 evidence SHA256SUMS verified OK; tools/formal-verification/status/accepted-receipts.index.json
  unmodified at entry (entries=10).

### Causative commits (structural evidence, not a replacement for executable correspondence)

- d83e3f371a5b3caa5cd4d2de01aad27222810be4 — vtk-qualify.ts +12 lines (baseReceipt
  binds executed overlay harness/differential inputs in runner_identities).
- 6b0405a79a8cc5e085a5772f3ace4c490274eeaa — operator-triggered verifyConfiguredToolchain
  pass-through (SdkController delta).
Both are ancestors of entry HEAD. Neither diff touches the OPD terminal-admission
seam by inspection.

## W1 — preserve historical bytes, repair only the active admission declaration

Active path (selected by gate/kernels.ts OPD_MANIFEST, opd01c5.formal-verify.ts,
opd01c5c5.correspondence.ts):
tools/formal-verification/verification/opd01c5c5.correspondence.manifest.json

- Archived byte-exact predecessor:
  .factory/evidence/ACT-CLINEMM-OPD-01-A02-DOGFOOD-SOURCE-DRIFT-RECOVERY-01/predecessor-opd01c5c5.correspondence.manifest.json
  archive sha256 = bc8b52c424c008b3b011854dc8b573845b9e0a61a708066eaa098d478967816f
  (== recorded old SHA and == git show HEAD:… blob)
- Two-value replacement only (every other byte preserved, incl. provenance metadata):
  - gate:vtk-qualify: 465821c7081b1296e21fa59a0a2bcea5f38f8e4020ed14a02c632760787628b6
      -> 7c10217668306bb59d45ee05adc4e5d87eb337a978a2f828cd24f3e178fa0ebf
  - production:SdkController: d1ee6d61c286aa0b81618680c0de9154a9ca5511a043f9219ac7b66287438c7d
      -> df80086f3a8907aaea06612a59039a58fa41da7ff7401309f19c70015f87d7f4
- New active digest: b79afedd3c4b22672739d700c71205b7df3d337897478a68d8ff7607cedff7ca
  (matches the ACT anchor)
- git diff: 2 insertions / 2 deletions, only those two lines. 56 subjects, keys
  preserved. No blanket generator regeneration; approved mismatch set not expanded.

### New binding identity / archived origin

The active manifest is NOT its predecessor's historical receipt. Its two bound
digests (gate:vtk-qualify, production:SdkController) are rebound to exact current
source under THIS ACT (ACT-CLINEMM-OPD-01-A02-DOGFOOD-SOURCE-DRIFT-RECOVERY-01),
giving new binding identity b79afedd3c4b22672739d700c71205b7df3d337897478a68d8ff7607cedff7ca.
The predecessor bytes (digest bc8b52c424c008b3b011854dc8b573845b9e0a61a708066eaa098d478967816f)
are archived byte-exact at predecessor-opd01c5c5.correspondence.manifest.json.
The active manifest's internal provenance metadata (_act/_note) still names the
predecessor ACT and was preserved byte-exact per instruction.

### RED/GREEN/ablation executable seam (real functions, in-memory variants)

seam-red-green-ablation.log:
- RED (unchanged predecessor): ok=false, checked=56, mismatched both, nativeOk=false.
- gate-only replacement: ok=false, mismatched [production:SdkController], nativeOk=false.
- controller-only replacement: ok=false, mismatched [gate:vtk-qualify], nativeOk=false.
- GREEN (both replacements = active manifest): ok=true, checked=56, reasons=[], nativeOk=true.
Native (opdUnscopedEarlySourceAdmissionPreflight) and child (validateOpdSourceManifest)
admit the same exact manifest digest. This is admission only, not a qualification
receipt, and not a complete composed qualification.

### Focused regression tests (incumbent Bun runner)

tools/formal-verification/gate/opd01c5-gate-integration.test.ts (56 tests):
- At HEAD (unchanged manifest): 46 pass / 10 fail.
- After repair: 53 pass / 3 fail.

Remaining 3 failures after repair — all stale hardcoded digest literals, not a
production-seam defect; fail-closed controls still pass:
1. E6 "preserved C5-C3 manifest … rejects the AA-05-09 drifted subject": expects
   reason "actual d1ee6d61c286aa0b…", real current SdkController digest is
   df80086f3a8907aa…. Pre-existing at HEAD (SdkController drift).
2. F1 incident: expects "actual d1ee6d61c286aa0b…", real actual df80086f3a8907aa….
   Pre-existing at HEAD.
3. C5-C5 "binds 56 subjects: 4 changed digests…": compares canonical vs C5-C4;
   after the authorized replacement the canonical also differs from C5-C4 in
   gate:vtk-qualify and production:SdkController (6 changed, not 4). Core
   invariants still hold: 56 subjects, no subject removed, 16 added.

Test file was NOT modified or weakened; hash literals were NOT blanket-rebound.
Fail-closed controls after repair all pass: missing/malformed/stale manifest =>
OPD_A02_SOURCE_ADMISSION with zero costly calls; native/child manifest equality
controls (C5-C2) pass.

## Scope of the committed change

- tools/formal-verification/verification/opd01c5c5.correspondence.manifest.json
  (two changed digests)
- .factory/evidence/ACT-CLINEMM-OPD-01-A02-DOGFOOD-SOURCE-DRIFT-RECOVERY-01/
  predecessor + seam/focused logs + REPORT.md + SHA256SUMS

PRODUCTION_RUNTIME_DELTA = NONE (no gate source, controller or runtime delta).
No changes to index, policy, route roster, existing accepted receipts or
protected evidence.

## W2 — source-ready gate (executed on the committed subject)

See the ACT return contract for ci-qualification --mode check --ref HEAD (9/9
CURRENT, guard.ok true, proofInvocations 0, publicationCount 0), repository
hygiene and extension typecheck results on the committed subject.

