# ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C6-C1 — terminal disposition (C1-D1 local, source qualification only)

## Scope realised
W0 exact-subject SP-MKT receipt fix-forward; W1 RP-03 separate-authority source
inventory + adjacent controls (ABSTRACT_ONLY_EXCLUSION earned); W2 SP-P06-A2-A7-SCOPE
local receipt + validator + negatives; W3 source gates.

## Terminal decision block
```
ACT_ID=ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C6-C1
ENTRY_HEAD/TREE=28a8d55d3021dfc461a57af8e3b9b256a0c088ed / 3aaace2d8a6d53d61c564c0303daef66b9adcaad (C6 final, tracked clean, nothing staged)
PREDECESSOR_C5_C6_MANIFEST_AND_CUSTODY=C5 evidence root present (7 docs + raw/ + SHA-256SUMS, 17/17 OK); C6 evidence root present (MKT/ 13 files + SHA-256SUMS 14/14 OK + terminal-disposition.md). No MANIFEST* file exists in either root; the manifest is named SHA-256SUMS. C6 evidence immutable (untouched). stash@{0} SEP01-baseline-vscode preserved; foreign prunable worktrees untouched.
MKT_HISTORICAL_RECEIPT_SCOPE_AND_BINDING_FIX=C6 receipt recorded the C6 ENTRY subject rather than the W1 commit that ADDED the witness; its runId was derived from the raw report startTime; its validator iterated receipt-provided sources and checked profileRule sidecar strings separately from raw profile bytes. Historical C6 evidence preserved unchanged (never re-subjected or relabelled). Superseded by the successor exact-subject receipt MKT/sp-mkt-root-downstream-receipt.json (sha256 05584c511888ea5a200eb164b9eb8461fb29a8d05bb63927b2c75974442d5ac8).
MKT_FRESH_SUBJECT_RUN_CASES_PROFILE_RAW_JOIN_NEGATIVES=subject a02bd8edd2f01bcea18cd7a16190c8946d55e5f6 / a98aaad8c946c0c37a3f2cbf13f99d2b5df069fb, run c6c1mkt-run2, invocation-supplied subject/run, committed tracked-clean. 4/4 cases zero-skip (MKT-D1..D4). Raw profile bytes digest-joined to evidence sidecar; D1/D2 rule re-extracted from actual profile bytes. 11 incumbent + 8 new negatives: NEGATIVES_ALL_REJECTED=true (19 named rejections incl. absent committed witness, extra/duplicate/missing roster row, extra/duplicate report row, wrong subject/run, unrelated suite, modified+rehashed raw profile rejected SEMANTICALLY: D1_SIDECAR_RULE_NOT_RAW_RULE + D1_CANONICAL_ROOT_NOT_BOUND_IN_RAW_PROFILE).
RP03_REAL_TYPED_AUTHORITY_INGRESS_AND_TRANSITION_MAP=BlockedAsk/ESatisfy appear ZERO times in production (apps/vscode/src, sdk/packages, src); only in the frozen Dafny model (sha256 31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3) and aa01.mutants.ts. Real selected path: sdk-tool-policies.ts evaluateCommandToolApprovalWithPlan (deny execution_plan_invalid/host_hard_deny; allow host_mode_all/host_mode_safe_only_rule/risk_v2_structured_promotion; ask host_mode_manual/risk_hard_floor), sdk-interaction-coordinator.ts resolvePendingToolApproval (mintApprovalRequestId + approvalRequestIdentityMatches occurrence-bound settle; messageResponse never settles), command-job-manager.ts typed obligation refusal. Operator ingress = ordinary webview ClineAskResponse (apps/vscode/src/core/controller/task/askResponse.ts). No distinct nonwaivable separate satisfaction transition reachable; none fabricated.
RP03_M03_M13_M21_DISPOSITION_AND_ADJACENT_CONTROL_REPORTS=ABSTRACT_ONLY_EXCLUSION (contract permits: abstractExclusionPermitted true). Adjacent controls: W1-RP03/c5-execution-constraint-authority.report.json 51/51 zero-skip at subject 046fd405...; re-executed at W2 subject 73b320f7... as W2-SP-P06/a7-execution-constraint.report.json 51/51 zero-skip (covers X04-4/S04a, X04-3a/3b/S04c, S04b/X14-4d, SP-S02-BARRIER/S02/S03a/S03b, X14-4a/b/c, T02/03/04).
P06_ACTUAL_SCOPE_OR_ABSTRACT_ONLY_EXCLUSION=ABSTRACT_ONLY_EXCLUSION for RP-03/P06 covering M03/M13/M21; a permitted frozen-contract scope disposition, NOT a mutant kill and NOT removal of the proof-family obligations.
A2_ACTUAL_LIFECYCLE_NONREUSE_TEARDOWN_AND_EFFECTS=W2-SP-P06/a2-lifecycle.report.json 47/47 zero-skip (4 suites) + W2-SP-P06/a2-sp-identity-sourcebound.report.json 12/12 zero-skip (2 suites under vitest.config.aa01-agents-source.ts). Joins from sp-event-artifact.json: SP-AIO-1 subject executor entries 0, manual-NO executor entries 0, own-YES executor entries 1; SP-AIO-5 distinct toolCallIds 2; SP-AIO-2 and SP-AIO-3 epoch fences 1 each.
A7_ACTUAL_HOST_FACT_BINDING_AND_SCOPE_LIMITS=W2-SP-P06/a7-execution-constraint.report.json 51/51 zero-skip; W0 fresh MKT 4/4; sp-s02-barrier.artifact.json counts sdkAdmissions=1, prepares=0, supervisors=0. Limits: no OS-level TOCTOU immunity, no native Seatbelt enforcement, no globally unique file identity, no arbitrary trusted-host compromise resistance; prepared plan/capability identity is host-controlled.
SP_P06_A2_A7_RECEIPT_SUBJECT_RUN_VALIDATOR_NEGATIVES=W2-SP-P06/sp-p06-a2-a7-receipt.json sha256 f953370aed1dec296c007e4d1e85053031c332413646323d4ad2c4c76eba6793; subject 73b320f71bd3836ed7b47e7a2f95864e99c6f865 / 46a2edefacda3cde333cd966d5572e13fe3e37ee; run c6c1sp-run1; SP_P06_RECEIPT=ACCEPTED; NEG_POSITIVE_CONTROL=ACCEPTED; 18/18 named negatives rejected (NEGATIVES_ALL_REJECTED=true).
LOCAL_RP_COUNT_AND_SP_COUNT=RP dispositions after this ACT: 15 KILLED_CONCRETE_MUTANT + 2 VERIFIED_ACTUAL_GUARD + 1 ABSTRACT_ONLY_EXCLUSION (RP-03) = 18/19 earned; RP-13-PUBLICATION-IDENTITY remains NOT_ESTABLISHED in the contract map (only RP-03 was authorised to be updated; RP-13/M19 local evidence preserved for the next machine join). SP-P06-A2-A7-SCOPE now carries a local accepted receipt; SP-MKT-ROOT-DOWNSTREAM carries a fresh exact-subject accepted receipt.
FULL_AA_GUARD_FAIL_CLOSED=YES — unchanged and fail-closed: canonical gate regression bun test tools/formal-verification/gate/vtk-qualify.test.ts 125 pass / 0 fail; AA target still fails closed on RP-13 and the outstanding machine joins.
FROZEN_MODEL_AND_ACCEPTED_SOURCE_CONSERVED=YES — tools/formal-verification/verification/aa01.auto-approval-authority.dfy sha256 31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3 (unchanged, no edit, no reproof); aa01c3c4c1.required-coverage.ts changed only the RP-03 entry (3 insertions / 2 deletions; nothing else).
SOURCE_GATES_AND_AFFECTED_BASELINE_RESULTS=apps/vscode bun run lint exit 0 (biome 2968 files, proto lint ok); bunx tsc --noEmit exit 0; bun run check-types exit 0 (protos + compat + webview); root bun run verify:repository-hygiene PASS (20644 tracked paths, 0 ephemeral root fixtures); vtk-qualify.test.ts 125 pass/0 fail. No inherited broad-suite failures encountered in the gates actually run.
QUALIFICATION_SUBJECT_HEAD/TREE=73b320f71bd3836ed7b47e7a2f95864e99c6f865 / 46a2edefacda3cde333cd966d5572e13fe3e37ee (W2 receipt subject); MKT receipt subject a02bd8edd2f01bcea18cd7a16190c8946d55e5f6 / a98aaad8c946c0c37a3f2cbf13f99d2b5df069fb (roster blobs conserved to the W2 subject)
EVIDENCE_MANIFEST_VERIFIED_AND_COMMITTED=YES — SHA-256SUMS written for MKT/, W1-RP03/, W2-SP-P06/, GATES/ and verified against the actual bytes; committed in explicit-path commits.
FINAL_HEAD/TREE=evidence-only commit immediately following this document (a commit cannot contain its own OID; exact OID reported in the ledger attestation and submitted terminal block)
OWNED_UNTRACKED_OR_STAGED_FILES_REMAINING=none after the final evidence-only commit
LEDGER_CHILD_RECEIPTS_AND_ROOT_DISPOSITION=repository-hygiene and extension-typecheck host-verification children requested against the committed subject; root attested for the bounded local scope only.
LOCAL_TERMINAL_DISPOSITION=C1-D1 AA_SEPARATE_AUTHORITY_AND_ASSUMPTION_SCOPE_SOURCE_QUALIFIED (local source qualification: RP-03 ABSTRACT_ONLY_EXCLUSION earned, SP-P06-A2-A7-SCOPE local receipt accepted, W0 MKT receipt fixed forward; 18/19 contract dispositions earned with RP-13 NOT_ESTABLISHED out of scope)
AA01_PARENT_DISPOSITION=D6 AUTO_APPROVAL_QUALIFICATION_INCOMPLETE
REMAINING_FINAL_MACHINE_JOINS=wire actual M08/M20b guard records and RP-03 abstract exclusion to independent proof-family coverage; join RP13/M19 paired mutation and six independently verified scope receipts and raw P01–P16 + eight control reports; enforce exact subject/run and reject omission/semantic substitution; execute the fresh four-layer canonical AA target adversarial gate with its negatives, source gates and committed evidence.
HISTORICAL_INCIDENT_ATTRIBUTION=CAPTURE_INSUFFICIENT
LIVE_STATUS=NOT_LIVE
ANALYZED_OS_COMMAND_EXECUTION=NOT_CLAIMED
NATIVE_SEATBELT_ENFORCEMENT=NOT_CLAIMED
VSIX_BUILT_OR_INSTALLED_BY_ACT=NO
WORKTREE_AND_PROTECTED_STASH_CUSTODY=protected stash stash@{0} SEP01-baseline-vscode preserved; foreign prunable worktrees untouched; no worktree created or pruned; no rebase/reset/push/global prune performed.
REOPEN_CONDITION=new demonstrated production contradiction affecting the exercised authority seams, a P0 blocker, or changed source blobs for any receipt roster.
```

## Notes on executed work
- Predecessor SP-AIO / R11-P5 identity-order suites require the source-bound config
  `apps/vscode/vitest.config.aa01-agents-source.ts`; running them under the plain
  `vitest.config.ts` yields 4 spurious failures. The source-bound config run is 12/12
  zero-skip; the wrong-config reports were deleted.
- The RP-03 adjacent-control execution cited in the coverage-map evidence text is the
  W1-RP03 report at subject 046fd405…; the same witness suite was re-executed zero-skip
  (51/51) at the W2 subject 73b320f7… (W2-SP-P06/a7-execution-constraint.report.json).
- STOP after source delivery. No packaging, installation, UI launch or native command
  execution was performed.
