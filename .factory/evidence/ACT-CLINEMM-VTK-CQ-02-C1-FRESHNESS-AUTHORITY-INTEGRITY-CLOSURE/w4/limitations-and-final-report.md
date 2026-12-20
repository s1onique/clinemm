# W4 — Limitations and required final report

## Legacy limitations (preserved, not rewritten)

- Historical receipts keep their meaning and remain `LEGACY_PARTIAL`: they record
  no runner / declaration-closure identities, no observed solver version and no
  pinned environment identity. They are never forced to CURRENT.
- The VTK-10 compiled Elm consumer artifact stays a typed
  `COMPILED_CONSUMER_ARTIFACT` input class: not commit-bound, cannot yield
  compiled-scope CURRENT.
- The two pre-existing `AA01_DETAIL_INTEGRITY` gate failures were NOT repaired
  by this ACT and are NOT claimed green; the genuine witness scope
  (`vtk-kernel.editor-auto-approval`) avoids them.
- Host environment: `nix develop path:./tools/formal-verification` fails here
  because `~/.cache/nix` is read-only (fetcher write denied). The pinned store
  derivations already materialized for this lock were invoked directly; no
  opportunistic tool upgrade or repin.
- `tools/formal-verification/verification/harness_vtk05_correspondence-py/` is
  pre-existing foreign untracked residue; it was never entered, cleaned or
  committed.
- Legacy/incomplete bindings remain UNKNOWN/STALE; only the one genuinely
  qualified scope is CURRENT. This is not an all-green inventory.

## Historical evidence mutations

`0` — CQ-01/CQ-02 evidence byte-identical; historical receipts unchanged; the
genuine receipt sha256 was identical before and after the controls.

## Required final report

```
ACT_ID=ACT-CLINEMM-VTK-CQ-02-C1-FRESHNESS-AUTHORITY-INTEGRITY-CLOSURE
TERMINAL_DISPOSITION=D1
ENTRY_HEAD=3c4a4124b16817e3717aad8bb25703fb7d6b4825
ENTRY_TREE=b10ccf652e3c3a1f19058d57caa0cc64a8a88ed2
SUBJECT_HEAD=56ed97478cfc0a2a56cb1973c44075e720e795a1
SUBJECT_TREE=6c4c3aa50894448f1a600b86eebb6704207cb3a5
EVIDENCE_ONLY_PUBLICATION_HEAD=e6226d64dcd3988bc95c1b291a566afadeb26ad3
EVIDENCE_ONLY_PUBLICATION_TREE=33a4d4f6174fb3a2b315d80de1528d714075e802
FINAL_HEAD=see closure commit (evidence-only)
FINAL_TREE=see closure commit (evidence-only)
PREDECESSOR_CUSTODY=CQ-01/CQ-02 evidence byte-identical; untouched
CANONICAL_ROOT_AND_TARGET_CUSTODY=canonical root (no symlink), origin s1onique/clinemm, branch main, no active git op, stash@{0} untouched, foreign residue untouched
F1_EFFECTIVE_TOOLCHAIN_AND_ENVIRONMENT_IDENTITY=CLOSED (observed solver by executing the binary; declared pins vs observed execution vs selected env vs historical path kept distinct; unestablished identity INCOMPLETE)
F2_ACCEPTED_RECEIPT_EVIDENCE_INTEGRITY=CLOSED (strict scope/schema/fingerprint/act-id-token/digest/required-results parsing; manifest binds acceptance report + verification log; SCOPED_ composition exclusion recorded, unexplained skip rejected)
F3_IMMUTABLE_REGISTRATION_SUBJECT_CORRESPONDENCE=CLOSED (live policy source digests vs evaluated snapshot; mismatch declines all claims)
F4_READINESS_SEMANTICS=CLOSED (REGISTERED/BLOCKED/UNKNOWN over committed prerequisites; executionReadiness always NOT_ESTABLISHED)
F5_DETERMINISTIC_ACCEPTANCE_RECEIPT_SELECTION=CLOSED (repository-owned accepted-receipts.index.json; binds subject, scope, requiredScopes, receipt sha256, input fingerprint, acceptance state)
REGRESSION_AND_ADVERSE_CASES_EXPECTED=37
REGRESSION_AND_ADVERSE_CASES_EXECUTED=37
REGRESSION_AND_ADVERSE_CASES_PASS=37
REGRESSION_AND_ADVERSE_CASES_FAIL=0
REGRESSION_AND_ADVERSE_CASES_NOT_EXECUTED=0
GENUINE_WITNESS_SUBJECT_AND_SCOPE=vtk-kernel.editor-auto-approval / EDITOR_AUTO_APPROVAL_PROOF_RECEIPT
GENUINE_WITNESS_TOOLCHAIN=dafny 4.11.0; z3 4.16.0 (observed); node v22.22.3; bun 1.4.4; lemmascript 0.6.21; nixpkgs rev 8c91a71d; flake.lock sha 28f6276b
GENUINE_REQUIRED_GATE_RESULTS=BASE_PROOF_QUALIFICATION PASS; EXECUTABLE_QUALIFICATION PASS (differential 12/12, domain_rejections 7, conservation mismatches=0, normalization not_rejected=0, correspondence 12/12, bwa 32/32); FINAL_COMPOSED_QUALIFICATION PASS with composition SCOPED_-excluded (not claimed); RESULT=PASS EXIT=0
GENUINE_ACCEPTED_RECEIPT_IDENTITY=sha256 b66afb3e1ee0a1d99701f0427df5bcacd8ba372c6bd15d0c60f8b8c7234d43ef; acceptanceId ACC-CQ02C1-EDITOR-AUTO-APPROVAL-001; inputFingerprint aad2360292ed390ba0aeba0a7b56f0af953b3547360f088b1af2cf092bfa30b0
GENUINE_CURRENT_STATUS_OBSERVATION=CURRENT (selection ACCEPTED_INDEX_ENTRY; sourceFreshness MATCHED/COMPLETE_WHOLE_FILE; toolchain MATCHED; readiness REGISTERED/NOT_ESTABLISHED; scopeExclusions recorded; action REUSE)
CHANGED_INPUT_NEGATIVE_CONTROL=isolated fixture changed a required input -> STALE (INPUT_CHANGED), receipt sha256 unchanged
UNRELATED_INPUT_REUSE_CONTROL=isolated fixture unrelated change -> CURRENT; real evidence-only commit e6226d64 -> CURRENT (required inputs agree)
INVENTORY_CURRENT/STALE/UNKNOWN/NOT_QUALIFIED=1/6/13/1
LEGACY_LIMITATIONS=legacy receipts LEGACY_PARTIAL not CURRENT; VTK-10 compiled artifact not commit-bound; AA01_DETAIL_INTEGRITY pre-existing failures not repaired/claimed; nix develop blocked by read-only ~/.cache/nix
CQ03_ADMISSION=GO
AUTOMATIC_REQUALIFICATION=NOT_ACTIVATED
CI_INTEGRATION=NOT_ACTIVATED
PRODUCTION_BEHAVIOR_DELTA=0
DEFAULT_GATE_SEMANTIC_DELTA=0
NEW_RUNTIME_AUTHORITIES=0
NEW_RUNTIME_DEPENDENCIES=0
NEW_VERIFICATION_FRAMEWORKS=0
HISTORICAL_EVIDENCE_MUTATIONS=0
GATES=status tests 37/37 PASS; verify:repository-hygiene PASS; apps/vscode check-types PASS (EXIT=0)
EVIDENCE_ROOT=.factory/evidence/ACT-CLINEMM-VTK-CQ-02-C1-FRESHNESS-AUTHORITY-INTEGRITY-CLOSURE
PROTECTED_CUSTODY=intact (stash@{0}, foreign worktree/residue, historical evidence)
WORK_LEDGER_OUTSTANDING=root attestation (host verifies repository-hygiene/extension-typecheck children)
NEXT_ACT_RECOMMENDATION=ACT-CLINEMM-VTK-CQ-03 — proceed only for supported registered scopes with independently established readiness and applicability semantics
EXACT_REOPEN_CONDITION=none (D1)
```
