# Terminal decision — ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3-C1

## LOCAL_TERMINAL_DISPOSITION = C1-D1 AA_REVOCATION_LINEARIZATION_AND_AUTOMATIC_IDENTITY_ORDER_SOURCE_QUALIFIED (LOCAL SCOPE ONLY)

Bounded local source qualification achieved on committed source: W1 scope probe GREEN (no new RED,
no new production delta), SP-AUTO-IDENTITY-ORDER scope-local executed receipt produced and
validated, isolated PM-M06 + PM-M06-ADMISSION + PM-M06-ABA campaign KILLED 3/3 with
baseline/restore PASS and scoped canonical replay ACCEPTED, RP-06 map updated, source gates green,
evidence manifest committed. The parent AA01 guard remains fail closed and RP-14 M20b machine-joined
guard integration remains OUTSTANDING; this is a LOCAL disposition only.

## Mandatory terminal block (actual values only)

- ACT_ID=ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3-C1
- ENTRY_HEAD/TREE=5806e574d644a86b61d22e54c4c7520124af859b / ea6a743d3e46d390665c03f823c532f393939b01
- PREDECESSOR_W1_REPAIR_AND_MANIFEST_CUSTODY=accepted repair conserved (no production source change in this ACT); predecessor evidence root SHA-256SUMS 4/4 OK; accepted source 599faab6a60eb570a9a4b34ce404f2da4740862f / 34a6e8d54ed5e3451177bd252112507ca47dad89 and evidence commit 5806e574... / ea6a743d... admitted; protected stash@{0} intact; two pre-existing prunable /private/tmp worktrees untouched
- BASE_AUTO_OWNER_CANCELLATION_SCOPE_PROBE=GREEN R11-P5f (SP-AIO-6, source-bound): persisted safe-only base ALLOW with boundOverride()=="none", real ingress host cancel via queueMicrotask commits the epoch fence before counted executor entry -> stale A admissions 0 (token RP06_BASE_AUTO_OWNER_INVALIDATED_ADMISSION), lawful no-invalidation control admits 1; hypothesized conditional-composition defect excluded; no speculative repair
- MANUAL_AND_HARD_DENY_CONSERVATION=GREEN: R11-P5 6/6, R11-P 8/8, approval-lifecycle 12/12; hard DENY and manual matched YES/NO/pending controls conserved
- GENERATION_WRITE_SITE_ABA_AND_GUARD_PROVENANCE=fixture observation seam extended transparently (ExecutorAdmission runId/sessionId/iteration from real AgentToolContext, DecisionRecord.inputDigest, authorityWriteObserver op/generation incl clearActiveOverride, setEpochFenceObserver, authorityGeneration()); ABA actual writes/generation recorded in SP-AIO-3 (R11-P5d) from the original store write observer (nonterminal unchanged epoch, terminal epoch advance); admissionRevalidation remains in-process host-owned typed approval result, no wire change, source-bound runtime loaded
- LATE_GUARD_FALSE_STRUCTURAL_DENIAL_AND_NO_EXECUTOR=GREEN: R11-P5a/P5d/P5f assert zero executor entry; mutant kills show exactly 1 vs 0 stale admission with named tokens
- RP06_ACTUAL_RED_GREEN_OR_GUARD_EXCLUSION=GREEN incumbent guard: no new RED in this ACT; causal discrimination delivered by isolated mutants PM-M06 (re-designated to R11-P5f), PM-M06-ADMISSION (agent-runtime admissionRevalidation consumption bypass) and PM-M06-ABA (coordinator generation equality bypass)
- SP_AUTO_IDENTITY_ORDER_SOURCE_OWNED_JOIN=EXECUTED scope-local: SP-AIO-1..6 witness suite 6/6 zero-skip PASS on subject a79237825a9a636580e60af5d1f601365625f64c / 15c570eae5be93f21717ff9fc9c9adca8f39f93b, run c3c4c1run1; ordered event artifact sp-event-artifact.json; observer sequence numbers identify observation order only
- SP_AUTO_IDENTITY_ORDER_RECEIPT_AND_MACHINE_JOIN_LIMIT=receipt sp-auto-identity-order-receipt.json sha256 96f2f74874b410ea34975573e51b6b547b3fd91e156a3886c642ace4885605a4 validated by local validator validate-sp-receipt.ts (SP_RECEIPT_VALIDATED, cases SP-AIO-1..6); NO claim of full six-SP or canonical full-gate machine join; automatic grant has no approvalRequestId
- PM_M06_INCUMBENT_AND_RESIDUAL_VARIANTS_BASELINE_KILL_RESTORE=run c3c4run2 3/3 KILLED: PM-M06 at R11-P5f (RP06_BASE_AUTO_OWNER_INVALIDATED_ADMISSION 1 vs 0), PM-M06-ADMISSION at R11-P5a (RP06_LATE_REVOKE_STALE_ADMISSION 1 vs 0), PM-M06-ABA at R11-P5d (RP06_ABA_STALE_ADMISSION 1 vs 0); baseline and restore R11-P5 suite 6/6 zero-skip PASS; PM-M06-ADMISSION mutant digest independently recomputed (8dde0c30...), SOURCE_CONSERVED rows after restore; PM-M06 masking on historic R11-P4b conserved in w3-mutation-run1-masked-predecessor-subject
- ABA_DISCRIMINATOR_SCOPE=coordinator owner generation equality comparison; R11-P5d discriminates loss/re-enable despite unchanged owner/epoch via committed actual writes
- ISOLATED_SOURCE_BINDING_AND_AUTHORITATIVE_CUSTODY=suite config apps/vscode/vitest.config.aa01-agents-source.ts sha256 d14e7b0e91ce1b9e6f7cdc47c739e1f9134e980598cac14daee6485df63d25ba in AA01C3C4_SOURCE_BOUND_SUITES; owned detached worktree .worktrees/aa01c3c4-pm-c3c4run2 removed; declared deep-import exception sdk/packages/agents/dist/internal-w-trace.js only; no authoritative checkout/dist mutation, no VSIX
- SCOPED_VALIDATOR_REPLAY_SUBJECT_RUN_AND_RESULT=REPLAY_SCOPED_SUBSET_ACCEPTED=3b8b4614920f9f6694a9d69ba45fb7cbba1f1ecd39009442c5cd5ab21fda4504 for subject a792378/15c570ea, run c3c4run2, selected PM-M06,PM-M06-ADMISSION,PM-M06-ABA; DETAIL_RUN_ID_MATCH=true, DETAIL_VARIANT_IDS_MATCH=true; vtk-qualify gate suite 125 pass / 0 fail
- RP06_MAP_AND_FULL_AA_GUARD_FAIL_CLOSED=RP-06 map updated in commit 336b5066adea3af9a8251effcb850a69b3ba54fe (variants PM-M06,PM-M06-ADMISSION,PM-M06-ABA; historic R11-P4b conserved); full AA guard fails closed: AA01_REQUIRED_COVERAGE_MISSING_PROOF_FAMILY; NOT_ESTABLISHED: RP-03, RP-08, RP-10, RP-13, RP-15, RP-16, RP-17, RP-18, RP-19; RP-14 remains VERIFIED_ACTUAL_GUARD
- FROZEN_MODEL_CONSERVED=YES sha256 31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3 unchanged; no model edit, no proof rerun
- SOURCE_GATES_AND_BASELINES=on final committed subject: verify:repository-hygiene PASS (20185 tracked paths, 0 ephemeral root fixtures); apps/vscode bun run lint EXIT 0 (biome + proto-lint); bun x tsc --noEmit EXIT 0; bun run check-types EXIT 0; bun test vtk-qualify.test.ts 125 pass/0 fail; source-bound suites 33 pass (R11-P 8, R11-P5 6, P09 13, SP 6); approval-lifecycle 12 pass; toolchain bun 1.4.4, vitest 4.1.10 darwin-arm64 (node v26.3.0 via vitest), see gates/toolchain.txt
- QUALIFICATION_SUBJECT_HEAD/TREE=a79237825a9a636580e60af5d1f601365625f64c / 15c570eae5be93f21717ff9fc9c9adca8f39f93b
- EVIDENCE_MANIFEST_VERIFIED_AND_COMMITTED=SHA-256SUMS over this evidence root verified with sha256sum -c; evidence-only commit recorded in final report
- FINAL_HEAD/TREE=recorded in the final report (map commit 336b5066adea3af9a8251effcb850a69b3ba54fe then evidence-only commit)
- LEDGER_CHILD_RECEIPTS_AND_ROOT_DISPOSITION=recorded via task work ledger (children repository-hygiene / extension-typecheck verified; root attested C1-D1 local)
- LOCAL_TERMINAL_DISPOSITION=C1-D1 LOCAL_SCOPE_ONLY
- IDENTITY_COHORT_REMAINING=SP-AUTO-IDENTITY-ORDER scope-local receipt produced; remaining SPs outstanding: SP-X14-3D-REAL-PARSER, SP-S02-BARRIER, SP-MKT-ROOT-DOWNSTREAM, SP-QUEUE-PROJECTION-JOIN, SP-P06-A2-A7-SCOPE
- AA01_PARENT_DISPOSITION=D6 AUTO_APPROVAL_QUALIFICATION_INCOMPLETE
- OTHER_PARENT_PROTECTIONS_AND_SCOPE_IDS_REMAINING=RP-03, RP-08, RP-10, RP-13, RP-15, RP-16, RP-17, RP-18, RP-19 NOT_ESTABLISHED; families M03, M08, M10, M13, M18, M19, M21 not yet discharged
- RP14_M20B_GUARD_MACHINE_JOIN=OUTSTANDING
- HISTORICAL_INCIDENT_ATTRIBUTION=CAPTURE_INSUFFICIENT
- ACTUAL_OS_COMMAND_EXECUTION=NOT_CLAIMED
- NATIVE_SEATBELT_ENFORCEMENT=NOT_CLAIMED
- LIVE_STATUS=NOT_LIVE
- VSIX_BUILT_OR_INSTALLED_BY_ACT=NO
- WORKTREE_AND_PROTECTED_STASH_CUSTODY=protected stash@{0} intact; two pre-existing prunable /private/tmp worktrees untouched; owned run worktree removed; main checkout contains only the qualification commits and evidence
- REOPEN_CONDITION=new source delta touching sdk/packages/agents/src/agent-runtime.ts, apps/vscode/src/sdk/sdk-interaction-coordinator.ts, session-auto-approval.ts, SdkController.ts, the witness/seam/roster/config bytes, or any evidence root subject/hash mismatch
- STOP at source qualification. Proceed next to the remaining actual protection batches and final strict machine-joined scope/guard plus four-layer canonical qualification. No new proof-model cycle, packaging, UI or live operations in this ACT.
