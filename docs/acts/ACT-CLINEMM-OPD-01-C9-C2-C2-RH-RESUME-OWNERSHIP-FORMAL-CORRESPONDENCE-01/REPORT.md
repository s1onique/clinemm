# ACT-CLINEMM-OPD-01-C9-C2-C2-RH-RESUME-OWNERSHIP-FORMAL-CORRESPONDENCE-01

PRODUCTION_DELTA=NONE. Bounded R/H qualification ACT: (R) in-place same-task
Resume and (H) history-rebuild same-task Resume. Qualification-only successor of
the frozen C9-C2-C1 witness. NO dedicated testbed; no new production state
machine, authority store, runtime field, API, dependency, refactor or repair.

## Disposition

BOUNDED_RH_DISPOSITION = C9C2_C2_RH_RESUME_OWNERSHIP_FORMAL_AND_EXECUTABLE_SOURCE_QUALIFIED (D1).
OVERALL_C9C2_AND_OPD_DISPOSITION = NOT_PROMOTED (this bounded ACT alone).

## Required digest (observed values only)

```
ACT_ID=ACT-CLINEMM-OPD-01-C9-C2-C2-RH-RESUME-OWNERSHIP-FORMAL-CORRESPONDENCE-01
BOUNDED_RH_DISPOSITION=C9C2_C2_RH_RESUME_OWNERSHIP_FORMAL_AND_EXECUTABLE_SOURCE_QUALIFIED
OVERALL_C9C2_AND_OPD_DISPOSITION=NOT_PROMOTED
ENTRY_HEAD_TREE_FROZEN_CUSTODY=entry fffe4e251ad60d9545c5b27e033579b363a4b9bc/3848ed184cc49acbb0176d700630be90b9508221; W0 observed HEAD f3240d1500677b57e01702560816c8d77cd3b337/64ac30ca62f4edd56259106ceb8079466c0bc577 (3 integrated unrelated commits 10c045c49, 3458591c0, f3240d150; load-bearing 12/12 frozen participant SHA-256 byte-identical); zero tracked dirt at W0
FIRST_EXECUTED_MODEL_VS_REAL_R_COMMIT=b3abfe3c74d6bf5047f7374498870e9d4753fb53 (tree 21b9414cef4eb94973d22ac11a0a0b005881c9fb) qualification sources; fresh receipt re-run on those committed bytes requiredComplete=true
R_H_CALLBACK_DELIVERY_AND_IDENTITY_POSITIVE_NEGATIVE=CORRECTED; emission/attempt recorded separately from ACTUAL registered-callback invocation counted inside fan-out; NC control uses the ACTUAL active session ID; observed 2 docs / 12 rows / 180 fields; registration negative proves 0 actual callbacks + unchanged authority, positive same-session registered route binds
R_H_ABLATION_POST_TERMINAL_RAW_RED_RESTORED_GREEN=R ablation(witnessExit=1, 5 failed/20 passed, probe R_POST_TERMINAL_BOUNDARY phase=streaming seq=28 writer=controller-epoch-transition-reseed ownerIsPredecessor=true gen=2 displacedIsPredecessor=false settlements=1); H ablation(witnessExit=1, 3 failed/22 passed, probe H_POST_TERMINAL_BOUNDARY phase=streaming seq=29 ownerIsPredecessor=true gen=2 settlements=1); each restored byte-exact 7039c36aa0e1d05825e7a2f2b8a9f4171c03dfcbfb9b507246242ab2c8de163b MATCH=YES; other route conserved GREEN; baseline 25/25 after each restore
R_H_SOURCE_MAPPED_PROOFS_AND_PREMISES=8 bounded lemmas L1..L8 in the harness; R hook sdk-followup-coordinator.ts:302 (continueIdleSession), H hook sdk-followup-coordinator.ts:470 (resumeSessionFromTask); authority kernel sdk-session-event-coordinator.ts:1308 notifyTrustedTaskActivation -> :1277 supersedeAcceptedOwner
DAFNY_TRANSITIVE_VERIFY_AUDIT_ASSUMPTIONS=11 files (10-module closure + C18 anchor) verify rc=0 0 errors; audit rc=0 0 findings; no assume/axiom/verify-false in ACT files; Dafny 4.11.0 / Z3 4.16.0 / Node v22.22.3
COMPILED_ORACLE_ARTIFACT_AND_RAW_IDENTITY=fresh buildExit=0 nodeExit=0; 12 raw expected rows sha256 aaf9e3ddbd2011b47fc7db82545dbccfe7c414e3757b53f054d8be4d80f15224; JS artifact 181216 bytes sha256 cbc72ab29de524cd6d0ee7e393fa2da48206650b680abb9c3818519e5f2ca74d
STRICT_R_H_REQUIRED_EXECUTED_COMPARED_PASSED_ROWS_FIELDS=required=12 executed=12 compared=180 passed=180 problems=[] mismatches=[]
SEMANTIC_MUTANTS_AND_COMPARATOR_CONTROLS_RESTORE=mutants 4/4 semantically rejected (exit 4, syntaxError=false) baselineClean=true; controls 23/23 allOk=true baselineRestoredGreen=true
RECEIPT_REPLAY_AND_INHERITED_REGRESSIONS=receipt regenerates compiled oracle + real observations from committed bytes; unfiltered combined route 25/25 tests in 4 files (incumbent C18/C9-C2/C9-C2-C1 witnesses unchanged)
LINT_DIFF_HYGIENE_TYPECHECK_HOST_RECEIPTS=biome check --write --staged (pre-commit) rc=0; git diff --check rc=0; repository-hygiene rc=0 and extension-typecheck rc=0 executed LAST on the sealed final subject
SUBJECT_HEAD_TREE_FINAL_HEAD_TREE=source subject b3abfe3c74d6bf5047f7374498870e9d4753fb53/21b9414cef4eb94973d22ac11a0a0b005881c9fb; final evidence-only HEAD/TREE recorded in the closing custody note
COMMITS_REPORT_EVIDENCE_SHA256SUMS=source commit b3abfe3c7 (8 qualification files, 3639 insertions); evidence-only commit adds REPORT.md + SHA256SUMS + evidence/ (24 sealed raw files)
WORK_LEDGER_AND_BOUNDED_ATTESTATION=root attested for this bounded ACT alone via host semantic attestation; host receipts recorded after evidence sealing
PRODUCTION_DELTA=NONE
OUT_OF_SCOPE_P_Q_QA_X_AND_GLOBAL_OPD=NOT_REOPENED
ARTIFACT_QUALIFICATION=NOT_EXECUTED_OPERATOR_OWNED
LIVE_QUALIFICATION=PENDING_OPERATOR
OPERATOR_HANDOFF=operator acceptance of this bounded D1; no VSIX/push/install/dogfood performed
EXACT_REOPEN_CONDITION=none for this bounded ACT; any new production P0 observed later requires separate repair authorization
```

## W0 custody

- Entry accepted: HEAD `fffe4e251ad60d9545c5b27e033579b363a4b9bc` / TREE
  `3848ed184cc49acbb0176d700630be90b9508221`.
- Observed at W0: HEAD `f3240d1500677b57e01702560816c8d77cd3b337` / TREE
  `64ac30ca62f4edd56259106ceb8079466c0bc577`, branch `main`, zero tracked dirt.
- Delta = three integrated UNRELATED commits (`10c045c49` ESPC-03,
  `3458591c0` ACT-CLINEMM-AA-05-30-C2, `f3240d150` ESPC-03-C1). None touched a
  frozen participant; `sdk/packages/agents/src/agent-runtime.ts` gained 8
  additive lines (`exhaustedContinuationRounds`), unrelated to R/H owner
  authority.
- All twelve frozen participant SHA-256 values verified byte-identical,
  including the predecessor REPORT.md
  `2621659bd71ae69a75e5cce99cca9cf678c2ca770d94bcbf7659cb734c8c0b94`. The witness
  tests live under `apps/vscode/src/sdk/__tests__/` (the roster prose path
  `src/sdk/tests/` does not exist); the hashes are byte-identical.

## W1 executed model-vs-real R/H comparison

- Model `opd01c9c2c2.rh-resume.dfy` (219 lines) + harness `.harness.dfy` (340
  lines) sharing ONE `RhObs` projection for both traces; `EmitRow` emits raw
  `ID|k=v|...` rows; expected rows are produced by EXECUTING the composed C10
  transitions — no handwritten expected state table.
- The RESUME ORDERING is modelled as production expresses it (committed
  streaming -> epoch reseed -> current-operation fence -> supersession hook ->
  dispatch), explicitly NOT the C18 `initTask` order.
- The receipt runner rebuilds the JS oracle inside the pinned nix shell, runs
  Node, re-runs the real-seam witness (fresh Vitest), then the strict comparator,
  the corruption controls and the Dafny transition mutants on those fresh bytes.
- Observed on committed subject `b3abfe3c7`: buildExit=0, nodeExit=0, 12 raw
  model rows, 2 observed documents, witnessExit=0, green=true, 12/12 rows,
  180/180 fields, 0 problems, 0 mismatches, controls 23/23, mutants 4/4,
  requiredComplete=true.

## W2 causal negatives and semantic proof

- Real single-hook ablations (reversible; exact bytes saved and restored on
  every exit; never committed): R removes only line 302, H removes only line
  470 of `apps/vscode/src/sdk/sdk-followup-coordinator.ts`.
  - R ablation: witnessExit=1, 5 failed / 20 passed; RAW probe
    `R_POST_TERMINAL_BOUNDARY`: phase=streaming, seq=28,
    writer=controller-epoch-transition-reseed, ownerBound=true,
    ownerIsPredecessor=true, pendingStart=false, generation=2,
    displacedIsPredecessor=false, turnPhase=streaming, cause=null,
    sourceOccurrenceDefined=false, admitted=1, settlements=1, dispatch=2.
  - H ablation: witnessExit=1, 3 failed / 22 passed; RAW probe
    `H_POST_TERMINAL_BOUNDARY`: phase=streaming, seq=29,
    ownerIsPredecessor=true, generation=2, settlements=1.
  - In BOTH cases the OTHER route stayed GREEN (resumable, generation 4); both
    restored to `7039c36a...` MATCH=YES with baseline 25/25 GREEN after restore.
- Bounded transition invariants proved (8 lemmas L1..L8): resume-ordering
  separation of activation vs phase write; conditional current-operation
  direct-send admission and H rebind premise; no owner before authentic start;
  exact supersession/bind generation effects; displaced/stale terminal cannot
  apply; missing hook leaves A and rejects independent B; same-run conservation;
  authoritative Resumable/cause/occurrence and publication multiplicity.
- Semantic discrimination: both real hook ablations plus 4 actual Dafny
  transition mutants (bind-without-activation, displaced/foreign terminal
  acceptance, wrong B attribution, duplicated effective settlement) — all 4
  semantically rejected (exit 4, `syntaxError=false`) by the intended lemma;
  unmutated baseline clean; repository model/harness bytes verified unchanged.

## W3 final executable qualification and evidence

- Fresh `dafny verify` and `dafny audit` over every file in the actual transitive
  include closure (10 modules) plus the C18 anchor = 11 files, all rc=0, 0
  errors, 0 audit findings. No new assume/axiom/verify-false in the ACT files; no
  weakened inherited proof.
- Fresh `dafny build --target:js` + Node execution with the approved incumbent
  NODE_PATH; both exit 0. Receipt binds subject HEAD/TREE, runtime/model/include/
  witness/config/runner/control hashes, compiled artifact size/hash, raw streams
  and every gate exit.
- Corruption controls (23) cover duplicate model field/row, duplicate JSON field/
  row, missing/extra/order/type/enum/malformed/zero, stale source/closure/
  artifact and valid-shaped wrong owner/gen/phase/occurrence/count; all rejected
  and baseline restored GREEN.
- Unfiltered C1 combined route + new R/H successor + matched registration
  control: 25/25 tests across 4 files; incumbent tests preserved unchanged.

## Evidence manifest

`SHA256SUMS` binds REPORT.md, the 8 qualification sources and the 24 sealed raw
evidence files under `evidence/` (receipt, comparison receipt, mutants summary,
controls summary + log, raw model rows, raw observed documents, witness log,
build log, toolchain versions, formal verify/audit results, ablation record,
probes and witness logs).

## Limitations (honest classification)

- This is a BOUNDED CONDITIONAL proof for the two direct-send Resume routes R and
  H. It is NOT a theorem about arbitrary concurrent replacements, queue/approval
  consumption, or the entire transport (all explicitly out of scope).
- No global C18 oracle rebinding/requalification was performed; incumbent C18
  witness regressions are included and passed here, but the 20-row/360-field C18
  compiled conservation is NOT claimed.
- Artifact and live qualification remain operator-owned / pending; no VSIX,
  push, install or live dogfood was executed.
- PRODUCTION_DELTA=NONE. No production file was modified in this ACT; the two
  hook ablations were temporary and restored byte-exact (hash MATCH=YES).
