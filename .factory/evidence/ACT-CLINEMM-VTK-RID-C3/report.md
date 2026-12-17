# ACT-CLINEMM-VTK-RID-C3 — Canonical Integration and Evidence Authority Convergence

ACT_ID=ACT-CLINEMM-VTK-RID-C3-CANONICAL-INTEGRATION-AND-EVIDENCE-AUTHORITY-CONVERGENCE-01

## Final terminal account

```
DISPOSITION=D1 VTK_RID_FORMAL_CORE_AND_PRODUCTION_CORRESPONDENCE_QUALIFIED
ENTRY_HEAD=3578bd4e55a7501856ba3a3174d204fcb7ebc506 / ENTRY_TREE=9a9a4400469daabefe4c6231769d4a81209b67ec
ADMITTED_LOCAL_HEAD=3578bd4e55a7501856ba3a3174d204fcb7ebc506
RESCUE_REF=refs/heads/rescue/vtk-rid-c2-3578bd4e / RESCUE_OBJECT=3578bd4e55a7501856ba3a3174d204fcb7ebc506
ADMITTED_UPSTREAM_HEAD=0d40dd9f40e0e9dc3daee14a961f2c33c92699ad (tree b42faedcaa3c6f76e6e89c4b21b3da8759355dee)
COMMON_BASE=40a831d5e377729317afd8cac6fa734e85d95ffe
INTEGRATED_BASE_HEAD=cb1c66e5921482dfd6e2614bb8ecde8b6c9fca90 / TREE=8208c88342f71b69af4f223e733aebd0fe577291
REBASE_RANGE_DIFF=integration.range-diff.txt (six C2 commits replayed onto 0d40dd9f; explained deltas: kernels.ts conserves both EXECUTABLE_EVIDENCE and VTK_RID_TARGET; vtk-qualify.ts auto-merged and inspected; upstream test suite preserved)
VTK07_C3_ROSTER_AND_EVIDENCE_CONSERVED=YES (kernels.ts diff vs upstream has 0 removed lines; EXECUTABLE_EVIDENCE block identical to upstream; Q06/Q07 20 required tests passed (Q06 12, Q07 8) in every unscoped run)
EAC_SOURCE_AND_EVIDENCE_CONSERVED=YES (sdk-session-event-coordinator.ts and EAC-TOCA test at upstream blobs; upstream EAC evidence dir equal)
PREDECESSOR_EVIDENCE_PRESERVED=YES (RID-02, RID-02-C1, VTK-RID, VTK-RID-C1, VTK-RID-C2, VTK-07-C3 evidence unchanged; conservation-before.json / conservation-after.json)
MODEL_SHA256=ef09bed8c72dddae7a4c36455b718bf4a335d084d4cb581bb076c5f888c769d6 / MODEL_BYTE_DELTA=ZERO
F06_STALE_RECEIPT_RED=REPRODUCED (disposable worktree at dc835a4d3, perturbation C1-empty-groups|0 -> |9 in vtk_rid.formal-verify.ts: canonical RID route exit 0 PASS from genuine C2 receipts while independent gate exits 1 FAIL failures=1 missing=[C1-empty-groups|9] extra=[C1-empty-groups|0]) / FIRST_FAILED_BOUNDARY=independent formal-verify mismatch
F06_GREEN=FRESH EXECUTION (qualifyRidTarget executes formal-verify, mutation-campaign, correspondence fresh into invocation-owned RID_RUN_OUT and binds identity before/after; no receipt cache) / FRESH_EXECUTION_AUTHORITY=3/3 gates executed fresh exit=0 in scoped and unscoped canonical runs
F07_ACTUAL_SELECTOR_SUBPROCESS_COMPARATOR_CONTROLS=A01-A11 exercised at real boundaries (32 adversarial controls PASS; A06 rejected(exit=1); A05 nonzero/signal/spawn rejected; A09 comparator mismatch rejected)
A01_A11_RESULTS=ALL PASS (also stale-input refusal arm at repaired HEAD: exit 1 FAIL RID_EXTERNAL_GATE_EXECUTION gate 'formal-verify' exited 1)
EXTERNAL_GATE_EXECUTION_ROSTER=formal-verify, mutation-campaign, correspondence / RECEIPT_IDENTITY_BINDING=48fa1b4c1f70b91ca59ee7782b89be2ac48089d662e7d9e686a486389d71d50c, fadcbd1bb546a0cd048939ecefdbc07ece31595dd9a710dde996d12aec72ba6e, 33f93e712b00912753723ca09700361f856869addb7da207b50192606eff347d (deterministic receipts of unchanged inputs, regenerated fresh in each invocation)
TOOLCHAIN_NODE_DAFNY_Z3_BUN_LSC=dafny 4.11.0, z3 4.16.0, node v22.22.3, npm 10.9.8, bun 1.4.4, nix 2.34.8+1 / LOCKFILE_IDENTITY=flake.lock 28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8, package-lock.json 2cff087794adce98b917143c84d034c36b2802dc755dbf624f27ce0317dbbf7e (toolchain.json)
G01_G02_PROOF_AND_COMPILED_EXECUTION=PASS (230 verified / 0 errors; audit clean; static no-bypass clean; compiled model executed 29 rows expected equality EXACT negative control DETECTED)
G03_MUTATION_IDS_ARMS_AND_SEMANTIC_DISCRIMINATORS=PASS (8 ids / 9 arms: M01, M02-A, M02-B, M03..M08; fresh raw logs in runs/*/rid-run/mutation-campaign/mutation-raw/)
G04_CP01_CP10_AND_F03=PASS (CP01..CP10 groups, zero mismatches) / CATEGORY_COUNTS=CP04-F03 68 cases: 66 model+TS, 2 TS-only; CP05 9 model-only; three-way categories separate / MISMATCHES=0
G05_G07_REAL_SEAM_ROSTER_AND_TESTS=PASS (codec/host/runtime 43/43; retention 5/5; observer 8/8; gate unit tests 37 pass / 0 fail, 114 expect calls)
G06_SCOPED_POSITIVE=EXIT=0 RID_QUALIFICATION_VERDICT=PASS / SCOPED_ADVERSARIAL=EXIT=0 PASS, 32 controls A01-A11
G06_UNSCOPED_POSITIVE=EXIT=0 QUALIFICATION_VERDICT=PASS RESULT=PASS, receipts.json 3/3 PASS, RID included exactly once (RID_MODEL_IDENTITY 1x, RID_EXTERNAL_GATE 3x) / UNSCOPED_ADVERSARIAL=EXIT=0 PASS, receipts.json 4/4 PASS (incl. ADVERSARIAL_QUALIFICATION), A01-A11 controls
VTK02_TRANSLATION=PASS (VTK02 translation succeeded in pinned node v22 shell; no node failure) / INCUMBENT_Q06_Q07_EXECUTED=YES 20 tests (12 + 8) in unscoped positive and adversarial
G08_TYPECHECK_BUILD_FORMAT_HYGIENE=extension-typecheck exit 0 (runs/extension-typecheck.log), repository-hygiene exit 0 (runs/repository-hygiene.log: 18543 tracked paths, 0 ephemeral root fixtures), git diff --check on ACT-owned tools clean, gate tests 37 pass
G09_EXACT_SUBJECT_CONSERVATION=PASS (admission.json, conservation-before.json, conservation-after.json, zero production delta vs upstream, stashes preserved, 8 exempt untracked generated harness artifacts)
QUALIFICATION_SUBJECT_HEAD=051d0736fcc36502544dc073046db2a820b8b9ed / QUALIFICATION_SUBJECT_TREE=877dd93bd95425e633f00af51774e73e9114b7f6
FINAL_HEAD=ed0bdde08acfe635c8023f5e070232dce7d359e2 / FINAL_TREE=4dc97d9c56db09f7e8d82929e4b9e495887eedfe
SOURCE_EQUALITY_SUBJECT_TO_CLOSURE=git diff 051d0736f..HEAD -- tools apps sdk proto packages is EMPTY (closure commits after qualification add only C3 evidence)
ACT_OWNED_PRODUCTION_SOURCE_DELTA=ZERO / SEMANTIC_DELTA=ZERO
PROTECTED_STASHES=cb839fdfc7e47df720c924c98b9ec6a744b0226d, 7e501263a5a52a1793458e4d273ab29f9622461d / WORKTREE_STATUS=tracked tree clean; 8 exempt untracked generated Dafny/Python harness artifacts under tools/formal-verification/verification/harness_vtk05_correspondence-py/
LEDGER_REGISTRATION=existing host task-work-ledger; 2 verified executable children (extension-typecheck, repository-hygiene) + 6 attested semantic children + root / HOST_VERIFIED_RECEIPTS=executable-evidence:cmd_mxrj0e0scqpv4om7 (extension-typecheck), executable-evidence:cmd_mxrj1motvukpa95x (repository-hygiene) / OUTSTANDING=root
COMPLETION_CONVERGENCE_INCIDENT=NONE OBSERVED / HOST_PUBLICATION_STATE=see submission disposition
EVIDENCE_PATH=.factory/evidence/ACT-CLINEMM-VTK-RID-C3/ / MANIFEST_SHA256=manifest.sha256 (excludes itself)
NEW_THEOREM_FAMILIES=NONE
UNIVERSAL_TS_EQUIVALENCE=NOT_ESTABLISHED
LIVE_UNOBSERVABLE=provider receipt/acceptance/comprehension
RID_DOGFOOD_DEPENDENCY=NONE
FIRST_UNESTABLISHED_BOUNDARY=NONE on the technical qualification contract
REOPEN_CONDITION=any change to tools/formal-verification source, model, RID runners, or upstream/vendor inputs; any new correspondence mismatch
NEXT_ACTION=none in this ACT (D1; no follow-on ACT)
```

## Delivered changes (C3 owned)

- W2 fresh-execution evidence authority: `qualifyRidTarget()` executes the three external RID gates
  (`vtk_rid.formal-verify.ts`, `vtk_rid.mutants.ts`, `vtk_rid.correspondence.ts`) fresh into an
  invocation-owned `RID_RUN_OUT` directory, binds identity before/after, and validates the strict
  `KEY=VALUE` receipts; `ridMain()` no longer reads historical C2 receipts; the unscoped default
  aggregate now includes `rid_target` exactly once and the adversarial controls are wired into the
  adversarial receipt; `assertRidSelectorConsistency(process.argv)` rejects conflicting selectors.
- A01-A11 boundary controls added in `runRidAdversarialControls`; 9 RID C3 tests appended to
  `vtk-qualify.test.ts` (37 pass / 0 fail total, incumbent tests intact).
- Evidence exported under `.factory/evidence/ACT-CLINEMM-VTK-RID-C3/` (red/, runs/, gates.json,
  report.md, manifest.sha256, admission.json, conservation-*.json, integration.*, toolchain.json).

## Notes / honest limitations

- Provider acceptance and model comprehension remain LIVE_UNOBSERVABLE.
- Universal equivalence of TypeScript with Dafny is not established by a finite corpus.
- The fresh receipt bytes equal the historical C2 receipts because the inputs are unchanged and
  the receipt is a deterministic function of them; freshness is established by the fresh
  invocation-owned execution and identity binding, not by digest inequality.
