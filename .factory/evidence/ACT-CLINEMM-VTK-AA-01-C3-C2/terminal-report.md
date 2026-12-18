# ACT-CLINEMM-VTK-AA-01-C3-C2 — Terminal Report

Evidence root: `.factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C2/`

## Terminal decision block

ACT_ID=ACT-CLINEMM-VTK-AA-01-C3-C2 — Production Correspondence and Canonical Qualification Closure
ENTRY_HEAD/TREE=eb58ade237367dee38025b255385e287317af22f / 5a9c0a3e6358656e0c87bb8f3a56a77c5ebc040a
PREDECESSOR_RECEIPTS_VERIFIED=YES (C3-C1 qualification subject 909495c6 and C3 subject 79eedb1d present; C3-C1 witness blob 0837566f byte-identical at subject and HEAD; terminal-report.md added only in the later evidence commit; main branch is rebased relative to C3-C1's subject line, blob identity proven)
ACCEPTED_REPAIR_CONSERVED=YES — apps/vscode/src/sdk/sdk-tool-policies.ts sha256 60f5a3656545ac4d47bc5bdb39b723cb4ab8e7e247a31d1b12617a568b284656, unchanged after isolated M-CAUSAL restore
FROZEN_MODEL_SHA256 / NEW_MODEL_DELTA=31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3 / 0 (model untouched)
QUALIFICATION_SUBJECT_HEAD/TREE=acec08dd267c9d6c3da92b47027a86099fa53722 / b7b426d0b0e440591f614d5919076be9bbc491ce (source+tests+evidence-checkpoint; evidence-only commit follows)
FINAL_HEAD/TREE=evidence-only commit follows this report (the source/test subject is acec08dd2 above); full tree identity recorded in the committed manifest context, not self-referentially
TERMINAL_DISPOSITION=D6 AUTO_APPROVAL_QUALIFICATION_INCOMPLETE (NOT D2)
E01_AUTHENTIC_PRODUCTION_AUTHORIZATION=PASS at REAL_PRODUCTION_SEAM (buildSdkControllerResolveHostAuthorization registered by the Controller constructor; extracted closure exercised end to end; NOT LIVE)
SDK_EXECUTOR_DISPATCH_CORRESPONDENCE=PASS at the SDK dispatch-admission boundary (prepared.tool.execute bound to context.toolCallId; one dispatch per eligible occurrence)
ACTUAL_OS_PROCESS_EXECUTION=NOT_CLAIMED
PRODUCTION_M_CAUSAL_BASELINE_MUTANT_RESTORE=KILLED (sdk-tool-policies.ts manual-base context loss; 5 ALL-path tests failed named UNEXPECTED_MANUAL_PENDING source=host_workspace_realpath_authority; 10 controls passed; restored sha256 60f5a365; baseline 15/15 PASS)
P01_P16_AND_AUX_MATRIX=ESTABLISHED at seam: P01,P02,P03,P05,P08,P09,P10,P11,P16, C-MANUAL-NO-OVERRIDE, C-SAFE-ONLY, C-DENY, C-SEATBELT, C-PATH-MISSING, C-PATH-OUTSIDE, C-BASELINE. PARTIAL: P04 (no hardened-plan refusal), P07 (seam store, not host ingress), P14 (no parser/plan faults, no positive temp-root grant), C-MKTEMP-EVIDENCE-SCOPE. NOT_ESTABLISHED: P12, P13, P15. P06 declared ABSTRACT_ONLY_EXCLUSION with adjacent hard-refusal control. See w2-p01-p16-matrix.md
A2_IDENTITY_NONREUSE_TEARDOWN=PARTIAL at the seam (epoch switch + clearActiveOverride teardown; no full host task switch/resume transition driven)
A7_FACT_BINDING=PARTIAL at the seam (real operand/root/cwd evidence binding + expired persisted temp root dropped; no adversarially substituted favorable evidence injection through production)
COMMITTED_PROJECTION=NOT_ESTABLISHED (P15; no committed host→view state/projection path driven)
ABSTRACT_ONLY_EXCLUSIONS=BlockedAsk / ESatisfy (separate independently required operator authority) — no production ingress discovered; declared exclusion consistent with C3, not a positive correspondence claim; adjacent hard DENY + ordinary YES inert control executed
AA01_AA10_THEOREMS_AND_NONVACUITY=PASS (fresh): 73 required lemmas present, 18 witnesses present, 75 lemma declarations, 18 witness methods; no model delta
PROOF_VERIFY_AUDIT_NO_BYPASS=PASS (fresh Dafny 4.11.0): 106 verified, 0 errors, 0 timeouts; audit exit 0, 0 findings; static no-bypass scan CLEAN; receipt receipts/aa01-formal-receipt.json
PROOF_MUTANTS=PASS (fresh): M01–M20 + M20b + M21 = 22/22 KILLED with named lemma failures; baseline and restoration verified 106/0, model sha256 unchanged; receipt receipts/aa01-mutants-receipt.json
PRODUCTION_MUTANTS_APPLICABLE_KILLED_EXCLUDED_UNRESOLVED=KILLED: M-CAUSAL. UNEXECUTED: proof-mutant family → production-branch mapping and production mutations. EXCLUDED: none claimed. (proof vs production matrices kept distinct)
CANONICAL_VTK_REGISTRATION=NOT_ESTABLISHED (AA not registered in tools/formal-verification/gate/kernels.ts; vtk-qualify.ts unmodified)
CANONICAL_NEGATIVE_CONTROLS=NOT_EXECUTED
FRESH_CANONICAL_ADVERSARIAL_GATE=NOT_RUN for AA (qualify.sh --adversarial does not select AA)
SOURCE_GATES=typecheck EXIT=0 (w-final-typecheck.log); repository-hygiene PASS 19296 tracked paths EXIT=0 (w-final-hygiene.log); affected AA suites 6 files / 79 tests PASS EXIT=0 (w-final-aa-suite.log)
BASELINE_DIAGNOSTICS=none observed in affected suites (pre-extension baseline 69/69 PASS; post-extension 79/79 PASS); prior edit-only VTK-04 timeout not re-evaluated (out of scope, no VTK change)
LEDGER_EXECUTABLE_OBLIGATIONS=repository-hygiene and extension-typecheck executed and passing on the committed subject; requested for host verification
FRESH_RECEIPT_AND_MANIFEST_VERIFICATION=SHA-256SUMS generated over final evidence bytes (excluding the manifest) and verified before commit
HISTORICAL_INCIDENT_ATTRIBUTION=CAPTURE_INSUFFICIENT
LIVE_STATUS=NOT_LIVE
OPERATOR_HANDOFF=NOT READY — D6, not D2; no VSIX built/installed; no operator UI commands; no LQ01–LQ06
PROTECTED_STASHES_CONSERVED=YES — cb839fdfc7e47df720c924c98b9ec6a744b0226d and 7e501263a5a52a1793458e4d273ab29f9622461d untouched (no reset/pop/push)
WORKTREE_STATUS=tracked source/tests committed clean at acec08dd2; evidence-only commit follows; no temporary mutants or diagnostics remain
REOPEN_CONDITION=see "Smallest remaining mandatory obligations" below

## Smallest remaining mandatory obligations (first missing authoritative seam)

1. P15 committed projection: no committed host→view approval state/reducer path driven — the
   first missing authoritative seam.
2. P12: background terminal observation/completion ingress followed by an ordinary command
   not driven.
3. P13: independent lawful pending conservation through unrelated authority/response/publication
   (single-slot coordinator guard) not driven.
4. P04 hardened-plan (`execution_plan_invalid`) refusal under ALL; P07 full host settings/task-mode
   ingress; P14 parser/plan failure faults and positive temporary-root transfer (C-MKTEMP-EVIDENCE-SCOPE).
5. A2/A7: host task switch/resume transition and an adversarially substituted-evidence case.
6. W3: production-layer mutation matrix mapping the proof-mutant families to production branches
   (only M-CAUSAL executed).
7. W4: canonical VTK registration of AA (kernels.ts / vtk-qualify.ts), canonical AA negative
   controls, and a fresh `tools/formal-verification/qualify.sh --adversarial` run that actually
   selects AA.

## Conserved green checkpoints in this ACT

- `61a3a949c` (W1): production-owned authorization closure extraction; authentic E01-A witness
  (15 tests); actual production M-CAUSAL killed; baseline 69/69; typecheck EXIT=0.
- `acec08dd2` (W2): authentic-seam rows P04-B/C, P08-B/A2, P09-B, P11-B, P14-B/C, C-SEATBELT,
  C-MKTEMP-EVIDENCE-SCOPE, A7-B; 25/25 PASS (79/79 across affected AA suites).
- Fresh producers: `aa01.formal-verify.ts` PASS (106 verified, 0 errors/timeouts, audit 0,
  no-bypass CLEAN, rosters present) and `aa01.mutants.ts` PASS (22/22 KILLED, restoration PASS).

## Evidence file index

- `w1-e01a-checkpoint.md`, `w1-e01a-baseline.log`, `w1-aa-suite-baseline.log`,
  `w1-mcausal.patch`, `w1-mcausal-mutant.log`, `w1-mcausal-restored.log`, `w1-typecheck.log`
  — W1 authentic E01-A + actual production M-CAUSAL baseline/mutant/restore.
- `w2-rows.log`, `w2-p01-p16-matrix.md` — W2 rows + reconciled matrix.
- `fresh-formal-verify.log`, `fresh-proof-mutants.log`, `receipts/aa01-formal-receipt.json`,
  `receipts/aa01-mutants-receipt.json` — fresh formal + proof-mutant producers.
- `w3-w4-status.md` — W3/W4 honest status.
- `w-final-aa-suite.log`, `w-final-typecheck.log`, `w-final-hygiene.log` — frozen-subject gates.
- `SHA-256SUMS` — manifest over the evidence bytes (excluding the manifest itself).

