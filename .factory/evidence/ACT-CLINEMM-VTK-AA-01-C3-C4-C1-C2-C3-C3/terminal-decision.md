# LOCAL TERMINAL DISPOSITION — C3-D6 AA_QUEUE_PUBLICATION_CORRESPONDENCE_INCOMPLETE

## What was executed and verified (W1 host checkpoint, on committed subject)

- Subject: HEAD 23994f209cd7c6ff995059d4972b610d29d20f04 / TREE b851fd6c63bf28155e1d62cd3b734808b2bd21f5 (clean tracked tree).
- Extended the authentic RP08 witness (dedicated real-core config) to capture ACTUAL host publication frames F1-F6 via a controlled flush of the REAL production serializer and raw AskResponseRequest protobuf bytes at the real host ingress.
- Raw report: 12 total / 12 passed / 0 failed / 0 pending / 0 todo (rp13-host-witness-report.json).
- Frames (RP08-1): F1/F2/F3 keep M's own approvalRequestId actionable (anchorTs=1, awaiting_approval); F4 M settled (streaming, actionable=null, M admitted once); F5 fresh A distinct identity actionable (anchorTs=2); F6 settled (actionable=null, no phantom).
- Responses: M YES reachedPending=true admAfter=1; stale M token reachedPending=false admAfter=0; A YES reachedPending=true admAfter=1; RP08-2 NO reachedPending=true admAfter=0.
- Scope-local validator PASSED on the committed subject bytes.
- Gates: repository-hygiene HYG_EXIT=0 (20298 tracked paths); apps/vscode tsc --noEmit EXIT=0; biome lint EXIT=0.

## Exact missing boundary (why C3-D6, NOT C3-D1)

- W2 committed-webview correspondence QP-1..QP-5 (real ExtensionStateContext committed state + getButtonConfigFromState + real useMessageHandlers emission) NOT executed.
- Fresh source-bound paired runner extension + five negative controls each NOT executed.
- W3 M19 discriminating mutant at the real publication boundary / justified actual guard NOT executed.
- RP-13 map disposition NOT updated (no earned scope); full AA guard remains fail closed.

## Narrow reopen condition

Implement the committed-webview QP-1..QP-5 consumer correspondence, the fresh paired runner negatives, and the M19 discriminator on committed subject 23994f20/b851fd6c (or successor), then rerun the joined host+UI witness.

## Mandatory terminal block

ACT_ID=ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C3
ENTRY_HEAD/TREE=257fd624d99e352ccbacaaf15517ee750c7413b1 / fcd45eda8f5bbb4cf833c27376c30cb4598827c4
PREDECESSOR_RP08_GUARD_RECEIPT_AND_MANIFEST_CUSTODY=VERIFIED_14_OF_14_SHA256SUMS_UNMODIFIED
RP08_REAL_CORE_QUEUE_BARRIER_AND_SETTLEMENT_CONSERVED=YES (12/12 rp13run1)
LOADED_AGENTS_CORE_AND_REAL_WEBVIEW_SEAM=REAL_CORE_CONFIG_PRESERVED; WEBVIEW_SEAM_NOT_DRIVEN_IN_THIS_CHECKPOINT
F1_F6_ACTUAL_SOURCE_BOUND_HOST_FRAMES=YES (controlled flush of real serializer; RP08-1 F1..F6, RP08-2 F4_no)
QP1_QP5_COMMITTED_ACTIONABILITY_AND_STALE_PUBLICATION=NOT_ESTABLISHED
EXACT_MATCHED_RESPONSE_BYTES_AND_HOST_ADMISSION=HOST_SIDE_YES (M/A YES, stale M, NO); WEBVIEW_EMITTED_BYTES_JOIN_NOT_ESTABLISHED
SP_QUEUE_PROJECTION_JOIN_IDENTITIES_AND_ORDER=HOST_SIDE_YES; COMMITTED_UI_JOIN_NOT_ESTABLISHED
SP_QUEUE_PROJECTION_JOIN_LOCAL_RECEIPT_AND_VALIDATION=rp13-sp-queue-projection-join-receipt.json + validate-sp-queue-projection-join.ts PASS (HOST CHECKPOINT ONLY)
FRESH_PAIRED_POSITIVES_AND_FIVE_NEGATIVES_EACH=NOT_RUN
RP13_M19_GOVERNING_PROTECTION_AND_DISPOSITION=NOT_ESTABLISHED (unchanged)
PM_M19_BASELINE_KILL_RESTORATION_OR_ACTUAL_GUARD=NOT_PERFORMED
MUTANT_SOURCE_BINDING_AND_SCOPED_VALIDATOR_REPLAY=NOT_RUN
RP13_MAP_AND_FULL_AA_GUARD_FAIL_CLOSED=UNCHANGED_FAIL_CLOSED
RP08_M08_AND_RP14_M20B_GUARD_MACHINE_JOIN=OUTSTANDING
FROZEN_MODEL_CONSERVED=YES sha256 31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3
SOURCE_GATES_AND_BASELINES=hygiene EXIT=0; tsc --noEmit EXIT=0; biome lint EXIT=0; RP08 suite 12/12
QUALIFICATION_SUBJECT_HEAD/TREE=23994f209cd7c6ff995059d4972b610d29d20f04 / b851fd6c63bf28155e1d62cd3b734808b2bd21f5
EVIDENCE_MANIFEST_VERIFIED_AND_COMMITTED=SEE SHA-256SUMS COMMIT
FINAL_HEAD/TREE=SEE EVIDENCE COMMIT (successor of 23994f20/b851fd6c)
LEDGER_CHILD_RECEIPTS_AND_ROOT_DISPOSITION=REPORTED
LOCAL_TERMINAL_DISPOSITION=C3-D6 AA_QUEUE_PUBLICATION_CORRESPONDENCE_INCOMPLETE
AA01_PARENT_DISPOSITION=D6 AUTO_APPROVAL_QUALIFICATION_INCOMPLETE
OTHER_PARENT_PROTECTIONS_REMAINING=RP-03/10/15/16/17/18/19
OTHER_SCOPE_IDS_REMAINING=SP-X14-3D-REAL-PARSER/SP-S02-BARRIER/SP-MKT-ROOT-DOWNSTREAM/SP-P06-A2-A7-SCOPE
SP_AUTO_IDENTITY_ORDER=PREDECESSOR_LOCAL_RECEIPT; FINAL_CANONICAL_JOIN_OUTSTANDING
HISTORICAL_INCIDENT_ATTRIBUTION=CAPTURE_INSUFFICIENT
ACTUAL_OS_COMMAND_EXECUTION=NOT_CLAIMED
NATIVE_SEATBELT_ENFORCEMENT=NOT_CLAIMED
LIVE_STATUS=NOT_LIVE
VSIX_BUILT_OR_INSTALLED_BY_ACT=NO
WORKTREE_AND_PROTECTED_STASH_CUSTODY=stash@{0} preserved; foreign worktrees /private/tmp/acos-base-0f9 and /private/tmp/wt-bjcc04c1 untouched
REOPEN_CONDITION=Implement committed-webview QP-1..QP-5 + fresh paired negatives + M19 discriminator on committed subject, then rerun joined host+UI witness.
