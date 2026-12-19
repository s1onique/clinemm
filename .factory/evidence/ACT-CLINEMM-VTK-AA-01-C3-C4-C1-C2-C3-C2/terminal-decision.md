# Terminal decision — ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C2 (Independent Pending Conservation Qualification)

## LOCAL_TERMINAL_DISPOSITION = C2-D1 (AA_RP08_INDEPENDENT_PENDING_CONSERVATION_SOURCE_QUALIFIED, local scope)

RP-08-PENDING-CONSERVATION (M08, frozen model `AA09_IndependentPendingSurvivesAutoDispatch`) is
resolved at actual reachable production scope as a **VERIFIED_ACTUAL_GUARD** disposition, sustained
by one joined, executed witness on the authentic `LocalRuntimeHost` queue and the ACTUAL
`SdkSessionEventCoordinator`. No production source was changed; no production contradiction was
reproduced (qualification-only delta). No concrete PM-M08 mutant kill is claimed, and the map
entry, the local guard receipt and this report say so explicitly.

## Mandatory terminal block

- ACT_ID=ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C2
- ENTRY_HEAD/TREE=ddd15ca725ba7bdb29746e1ae89e3daccaa978ba / 09c60dfdadc0027d4b3657746c81a504100a7daf (conserved predecessor; ENTRY_TREE per predecessor record)
- PREDECESSOR_CORRECTED_SUBJECT_AND_MANIFEST_CUSTODY=CONSERVED — predecessor root `.factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C1/` verified (13-entry SHA-256SUMS by actual bytes); accepted canonical subject 529fa1bd6d2bb27e2aab1d3e666dc5a85278f2bb, corrected evidence HEAD ddd15ca725ba7bdb29746e1ae89e3daccaa978ba; test subject 17c813305/9c42c97d reconciled by committed blob equivalence; 10/10 authentic queue suite, CB-1 applicability and CB-2 deferredContinuation RELEASE/containment REFUSAL conserved, not repeated; no previous custody/recon report repeated
- RP08_ACTUAL_REACHABLE_INGRESS_AND_SERIALIZATION_GUARD=same-owner real host ingress: J clean terminal wake (real CommandJobManager receipt + production-selected compiled-Elm consumption + real buildSdkControllerEnqueueTerminalWake -> LocalRuntimeHost.runTurn(queue, jobId) -> real PendingPromptsController.enqueue) and competing ordinary X (LocalRuntimeHost.runTurn resolvedDelivery = interactive && !canStartRun -> queue) — both serialized by resolvedDelivery (L2556-2560), scheduleDrain/drain canStartRun (L712-724/L726-734) and AgentRuntime single-run refusal (L6933-6935); no second pending slot and no concurrent slot is claimed
- RP08_PENDING_TERMINAL_WAKE_IDENTITY_AND_ADMISSION_ORDER=M owner tc_rp08_1_m / approvalRequestId / messageTs / epoch / taskId conserved after J wake and after X ingress; pre-settlement claimed 0, dispatched 0, runtimeTurnsStarted 1 (M only), mAdmissions 0, executorInvocations 0; ordered seq xEnqueue < mExecutor < firstClaim
- RP08_SETTLEMENT_AND_FRESH_CONTROL=matching bound M YES admits M exactly once (RP08-OWNED_M_SETTLEMENT_CARDINALITY), bound NO admits M zero times (RP08-2); post-settlement drain claims J then X with their own promptIds; fresh A owns its own approvalRequestId (≠ M's), M's settled token admits A 0 times, A's own bound YES admits once (RP08_FRESH_POST_SETTLEMENT_ADMISSION); 2 executor entries total
- RP08_CONCRETE_MUTANT_OR_VERIFIED_ACTUAL_GUARD=VERIFIED_ACTUAL_GUARD (not a concrete mutant kill; not abstract-only exclusion) — three mutually-masking guards separate any competing occurrence from a second pending slot and no production branch clears/replaces a pending slot on a terminal wake; executed joined witness + local guard receipt rp08-actual-guard-receipt.json
- M08_APPLICABILITY_MASKING_AND_MACHINE_JOIN_LIMIT=masked/irrelevant mutations change busy input resolution or record an early claim that is requeued and triggers the runtime exception (NOT_KILLED, not a kill); dedicated authentic-queue config not bindable to the incumbent isolated producer without an unbounded harness change, so the M08 mutant/receipt join and canonical machine-joined guard receipts remain unresolved
- SELECTED_PRODUCER_SOURCE_BINDING_BASELINE_KILL_RESTORE_AND_SCOPED_REPLAY=NOT_APPLICABLE (no concrete mutant executed; no baseline/kill/restore/replay claimed)
- RP08_MAP_AND_FULL_AA_GUARD_FAIL_CLOSED=map entry RP-08 -> VERIFIED_ACTUAL_GUARD committed (HEAD 8ef316ab1295e4eeb975bf59da04c119de725896 / TREE e3875052f084d05f353a6c59e34e103e487b0b22); all other entries unchanged; gate suite 125/125; full AA guard remains FAIL CLOSED on outstanding NOT_ESTABLISHED protections/families
- SOURCE_GATES_AND_EXACT_REPORTS=rp08-witness-report.json 12/12 (0 failed, 0 pending, 0 todo); gate-tests.log 125 pass/0 fail; repository-hygiene.log PASS 20283 (EXIT 0); biome-lint-changed.log EXIT 0 (1 warning, 32 infos); extension-typecheck.log EXIT 0
- QUALIFICATION_SUBJECT_HEAD/TREE=36038deea02fa56e39b1253df515b289a3940336 / b7b23b4dd8550bb7b97857b6f76931e2405e92c0
- EVIDENCE_MANIFEST_VERIFIED_AND_COMMITTED=SHA-256SUMS over this evidence root verified against actual bytes; evidence-only commit (see final report)
- FINAL_HEAD/TREE=recorded in the final report after the evidence-only commit
- LEDGER_CHILD_RECEIPTS_AND_ROOT_DISPOSITION=children repository-hygiene + extension-typecheck requested/verified on the committed subject; root attested C2-D1 bounded local scope
- LOCAL_TERMINAL_DISPOSITION=C2-D1 (AA_RP08_INDEPENDENT_PENDING_CONSERVATION_SOURCE_QUALIFIED, local scope)
- RP13_PUBLICATION_IDENTITY=OUTSTANDING
- SP_QUEUE_PROJECTION_JOIN=OUTSTANDING
- AA01_PARENT_DISPOSITION=D6 AUTO_APPROVAL_QUALIFICATION_INCOMPLETE
- FROZEN_MODEL_CONSERVED=YES sha256 31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3
- LIVE_STATUS=NOT_LIVE
- VSIX_BUILT_OR_INSTALLED_BY_ACT=NO
- ACTUAL_OS_COMMAND_EXECUTION=NOT_CLAIMED
- WORKTREE_AND_PROTECTED_STASH_CUSTODY=stash@{0} intact; two pre-existing prunable worktrees untouched; no global prune/reset/pop/push; only owned witness/map changes committed
- REOPEN_CONDITION=next ACT: RP-13 + SP-QUEUE-PROJECTION-JOIN reuses this actual event artifact, the real host-frame producer and the real committed UI consumer/emitter; canonical machine-joined guard receipts and M08 mutant binding remain unresolved
