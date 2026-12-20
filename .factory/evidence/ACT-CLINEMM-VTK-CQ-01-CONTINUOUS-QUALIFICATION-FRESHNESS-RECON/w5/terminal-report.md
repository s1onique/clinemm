# W5 — terminal report

ACT_ID=ACT-CLINEMM-VTK-CQ-01-CONTINUOUS-QUALIFICATION-FRESHNESS-RECON
TERMINAL_DISPOSITION=D1_CQ01_FRESHNESS_CONTRACT_AND_PROBE_ESTABLISHED
ENTRY_HEAD/TREE=657ba02142db4ea1ce2e661227f1cc86a2a92f6f / b671753c8ce8a673ca8e8d2819629b19ec789a07
SUBJECT_HEAD/TREE=657ba02142db4ea1ce2e661227f1cc86a2a92f6f / b671753c8ce8a673ca8e8d2819629b19ec789a07 (evidence-only ACT: no production subject change)
FINAL_HEAD/TREE= see delivery message (this evidence commit)
QUALIFICATION_SUBJECTS_DISCOVERED=21
HISTORICAL_QUALIFIED/PARTIAL/NOT_QUALIFIED/UNKNOWN=14/2/1/4
FRESHNESS_EVALUATED_CURRENT/STALE/UNKNOWN/NOT_QUALIFIED=0/0/20/1 (live committed subject; 8 probe-covered, 12 out of coverage)
DEPENDENCY_COMPLETENESS_ESTABLISHED/PARTIAL/UNKNOWN=PARTIAL (8/21 subjects have a mechanically complete whole-file closure; 13 have none)
REUSABLE_AUTHORITY_AND_SEAM=tools/formal-verification/gate/kernels.ts rosters + gate `baseReceipt` receipts + VTK09_BIND + evidence MANIFEST.txt + factory/scripts/subject-tree.ts
REUSE_DISPOSITION=REUSE_AS_IS for roster+selectors+VTK09_BIND+manifest+subject-tree; REUSE_WITH_BOUNDED_ADAPTATION for gate receipts and sdk-artifact-freshness helpers; NOT_APPLICABLE for hygiene gate and DEV/DVC/VP runtime evidence validity
FROZEN_FRESHNESS_CONTRACT=w2/freshness-contract.md (cq01-freshness-observation-v1 + schema delta of 4 items)
PROBE_CASES_EXPECTED/EXECUTED/PASS/FAIL/NOT_EXECUTED=10/10/10/0/0
PROBE_ELAPSED_MS=1157 (live inventory run; case runs 400–1200 ms each)
AUTOMATIC_REQUALIFICATION=NOT_ACTIVATED
CI_INTEGRATION=NOT_ACTIVATED
PRODUCTION_BEHAVIOR_DELTA=0
DEFAULT_GATE_IMPLEMENTATION_DELTA=0
NEW_RUNTIME_AUTHORITIES=0
NEW_RUNTIME_DEPENDENCIES=0
NEW_VERIFICATION_FRAMEWORKS=0
HISTORICAL_EVIDENCE_MUTATIONS=0
GATES=repository-hygiene PASS (exit 0, 21796 tracked paths, 0 ephemeral root fixtures) / extension typecheck PASS (apps/vscode `bunx tsc --noEmit`, exit 0)
EVIDENCE_ROOT=.factory/evidence/ACT-CLINEMM-VTK-CQ-01-CONTINUOUS-QUALIFICATION-FRESHNESS-RECON
PROTECTED_CUSTODY=stash@{0} SEP01-baseline-vscode preserved; 2 prunable foreign worktrees untouched; tracked+staged tree clean at entry and at gate time; VTK-10-01/02 evidence byte-untouched
WORK_LEDGER_OUTSTANDING=root (attested at closure) + repository-hygiene + extension-typecheck (host-verified)
NEXT_ACT_RECOMMENDATION=ACT-CLINEMM-VTK-CQ-02 — qualification freshness status computation over incumbent registration and receipts (see w4/next-seam.md)
EXACT_REOPEN_CONDITION= n/a (D1)

## Evidence class honesty

- **REAL committed-state observation**: `w3/inventory.json` (evaluated `HEAD` 657ba021 / tree b671753c;
  `trackedWorktreeClean: true`; receipt digests read from the committed files).
- **SYNTHETIC (fixture) control evidence**: `w3/case-receipts/*.json` Q01–Q10. Each fixture pins the
  tool-observation input to the receipt-recorded values and mutates only an in-memory snapshot view;
  no canonical file, protected evidence or installed artifact was modified to create a control.
- **STRUCTURAL evidence**: the frozen contract (`w2`), the reuse matrix (`w1`), the next-seam decision (`w4`).

## What the probe actually observed (live)

1. `vtk10.elm-obligation-eligibility` — **UNKNOWN**, typed reason `INPUT_NOT_COMMIT_BOUND`
   (`apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js`; `.gitignore:13 'vendor/*.js'`;
   `git cat-file -e HEAD:…` fails). Its 16 committed inputs — including both Elm sources
   (`Transition.elm` bf7685a6…, `Domain.elm` d567d748…) and the generated model (ca213b9d…) — MATCH
   the committed manifest exactly. Historical qualification preserved; applicability to the committed
   subject cannot be established because a load-bearing input is not commit-bound.
2. 7 gate kernels — **UNKNOWN**: recorded `z3_path` `/run/current-system/sw/bin/z3` is absent on this
   host and `node` is `v26.0.0` vs recorded `v22.22.3`. Every recorded source / overlay / frozen
   contract / lockfile digest MATCHES, i.e. the SOURCE dimension is fresh and only the recorded
   toolchain identity cannot be re-established here.
3. `vtk05.background-delivery-authority` — **NOT_QUALIFIED** (artifacts exist, no qualification, no roster entry).
4. 12 subjects — **UNKNOWN** (`FRESHNESS_BINDING_NOT_ESTABLISHED_IN_THIS_ACT`, out of probe coverage).
