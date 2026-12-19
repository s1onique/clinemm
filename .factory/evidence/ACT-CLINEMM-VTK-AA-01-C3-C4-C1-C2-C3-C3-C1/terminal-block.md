# ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C3-C1 — terminal block

ACT_ID=ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C3-C1
ENTRY_HEAD/TREE=418b0ce9fe05b0da26435bee4cf269e2926e8053/58c306ffbeb64d8784fe7f1c9e8426098eb56ed7 (W0 admission; predecessor evidence-only successor)
PREDECESSOR_HOST_CHECKPOINT_CUSTODY=preserved untouched (.factory/evidence/ACT-...-C3-C3 SHA-256SUMS 10/10 OK)
QP1_QP5_REAL_COMMITTED_STATE_AND_ACTIONABILITY=PASS QP-1..QP-5 zero skips: historical replay 5/5 (W1) and fresh_pair 5/5 (run rp13-1797672490486-78112)
PRE_NO_FRAME_AND_DECODED_BYTE_INGRESS=RP08-2 own pre-NO F1_M_pending frame (own ask/apv1.task-...rp08-2.0.1.tc_rp08_2_m, v9 seq6) added before bound NO; deliverBoundWithCapture decodes captured AskResponseRequest bytes with the authoritative generated codec and delivers the decoded request through the real ingress (byte-to-handler join, NOT live IPC)
FRESH_SOURCE_BOUND_PAIR_AND_FIVE_NEGATIVES_EACH=subject aba01b3a7af860278e4f8430748b5993d32e44e8/7ca0ee440e6dba666debb36f2c122c902b1a71b4 tracked clean; host 12/12; artifact independently validated; consumer 5/5; five negatives rejected (missing, wrong-subject-head, wrong-subject-tree, altered-bytes, wrong-run-id)
ACTUAL_RESPONSE_BYTES_IDENTITY_ADMISSION_JOIN=5 response byte-join pairs equal at AskResponseRequest boundary (M_YES, M_YES_AFTER_UNRELATED_F2, A_YES, M_delayed_after_F5<->M_stale_after_settle, M_NO); host admissions M YES=1, stale donor=0, A YES=1, RP08-2 NO=0; split phases executed separately, live IPC not claimed
SP_QUEUE_PROJECTION_JOIN_LOCAL_RECEIPT_AND_NEGATIVE_VALIDATION=PASS SP_QUEUE_PROJECTION_JOIN_LOCAL_RECEIPT_VALID (scope=LOCAL_SCOPE_HOST_AND_COMMITTED_WEBVIEW_JOIN, not_global_machine_join=true); SELF_CONTROLS PASS 9/9
RP13_M19_GOVERNING_PREDICATE_AND_DISPOSITION=governing receiver revision guard apps/vscode/webview-ui/src/components/chat/chat-view/messageReducer.ts applyStateSnapshot (sha256 15d860abed1e99bd152eb134685a659ff1dce02183e71b20721a7edc9eef8e73); disposition KILLED_CONCRETE_MUTANT (PM-M19)
M19_BASELINE_KILL_RESTORATION_OR_VERIFIED_ACTUAL_GUARD=baseline 5/5 PASS; mutant (sha256 dc08baa8334255c7f69071024115a51a24ae2a38a657f425b68ea740e7271fff) exit 1 QP-2/QP-3/QP-4 failed, designated QP-3 named assertion 'stale F1_M_pending: settled revision conserved: expected 8 to be 13'; restore 5/5 PASS; owned detached worktree removed; authoritative source/node_modules/dist untouched
SCOPED_VALIDATOR_REPLAY=baseline exit 0 LOCAL_RECEIPT_VALID; restore exit 0 LOCAL_RECEIPT_VALID; mutant exit 1 SP_QUEUE_PROJECTION_JOIN_INVALID (CONSUMER_REPORT_NON_PASSED QP-2/QP-3/QP-4, excluded from acceptance)
RP13_MAP_AND_FULL_AA_GUARD_FAIL_CLOSED=RP-13 earns KILLED_CONCRETE_MUTANT only; required-coverage map, Dafny model and family/SP roster unchanged; full independent AA gate still fails closed
RP08_RP14_CANONICAL_GUARD_MACHINE_JOIN=OUTSTANDING
FROZEN_MODEL_CONSERVED=31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3 (expected 31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3)
SOURCE_GATES_AND_BASELINES=tsc --noEmit -p apps/vscode exit 0 on subject; biome check on changed files no errors; fresh pair + validator + self-controls PASS; PM-M19 baseline/mutant/restore executed; FULL repo-wide apps/vscode lint (incl. proto) and check-types NOT executed in this window (limitation)
QUALIFICATION_SUBJECT_HEAD/TREE=aba01b3a7af860278e4f8430748b5993d32e44e8/7ca0ee440e6dba666debb36f2c122c902b1a71b4
EVIDENCE_MANIFEST_VERIFIED_AND_COMMITTED=this evidence directory committed after SHA-256SUMS verification
FINAL_HEAD/TREE=see git rev-parse after the evidence commit
LEDGER_CHILD_RECEIPTS_AND_ROOT_DISPOSITION=recorded in task ledger
LOCAL_TERMINAL_DISPOSITION=C1-D6 partial: executed checkpoint preserved (QP-1..5, fresh pair+negatives, byte join, local SP receipt+controls, PM-M19 kill, scoped replay); missing boundary: full apps/vscode lint/proto + check-types gates not run and canonical RP08/RP14 machine joins outstanding; no success claim beyond earned RP-13 concrete kill
AA01_PARENT_DISPOSITION=D6 AUTO_APPROVAL_QUALIFICATION_INCOMPLETE
REMAINING_PARENT_PROTECTIONS=RP-03/10/15/16/17/18/19 (plus incomplete local items)
REMAINING_OTHER_SP=SP-X14-3D-REAL-PARSER/SP-S02-BARRIER/SP-MKT-ROOT-DOWNSTREAM/SP-P06-A2-A7-SCOPE; final machine joins
HISTORICAL_INCIDENT_ATTRIBUTION=CAPTURE_INSUFFICIENT
LIVE_STATUS=NOT_LIVE
ACTUAL_OS_COMMAND_EXECUTION=NOT_CLAIMED
NATIVE_SEATBELT_ENFORCEMENT=NOT_CLAIMED
VSIX_BUILT_OR_INSTALLED_BY_ACT=NO
WORKTREE_AND_PROTECTED_STASH_CUSTODY=only owned worktrees created and removed; no global prune/reset/pop/push; preexisting foreign worktrees and protected stash preserved
REOPEN_CONDITION=run full apps/vscode lint (incl. proto) and check-types on the frozen subject and attach canonical RP08/RP14 machine joins at final AA scope
STOP at source qualification.
