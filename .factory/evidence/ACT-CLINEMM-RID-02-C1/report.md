# ACT-CLINEMM-RID-02-C1 — Terminal Report

ACT_ID=ACT-CLINEMM-RID-02-C1-PROJECTION-CORRESPONDENCE-AND-TERMINAL-CONSERVATION-01
DISPOSITION=D2 RID02_C1_SOURCE_QUALIFIED_LIVE_PENDING
ENTRY_HEAD=680a997ee / ENTRY_TREE=9495eb25e20156e963e203d55074dd06fefa39ee
PREDECESSOR_EVIDENCE_PRESERVED=true (.factory/evidence/ACT-CLINEMM-RID-02/report.md sha256 482c8d36a962937e5c4f4b44b6921d0f7ad215002f33805651d65c7650a0e949; gates.json sha256 4edcd62041ecfdf6fe437de02981ac73d1cec357bbddbf196ea909eba46edfaf; unmodified)

F01_RED=RECORDED (W1, before any production change): c1.test.ts 3 tests → 1 PASS (canonical 3-result group [call_a,call_b,call_c], projected length 2), 2 FAIL with attribution loss (ref undefined): "C01 RED: recovery attribution survives a three-result merge group" and "C01 GREEN: a recovery instruction BEFORE the three-result group keeps its ref".
F01_GREEN=c1.test.ts + rid02.test.ts + c1.host.test.ts = 16/16 after W2 correction; post-commit c1.test+matrix+host+runtime+rid02 = 43/43.
CANONICAL_GROUP_SHAPE=toProviderVisibleMessages merges 3 consecutive distinct tool results into ONE user message with 3 tool_result blocks [call_a, call_b, call_c] in source order; projected length 2 (asserted from the canonical projection itself).
ORIGINAL_RID02_CAUSAL_PROOF=CONSERVED (pre-repair content-only ablation reproduces instructionContentMatchCount≥1, authorityMetadataMessageCount 0, attemptRefMatchCount 0, attributableMessageHasText false, prepared_transcript_not_delivered; installed arm reports injected).
CORRESPONDENCE_AUTHORITY=providerMessagesForModelRequest derives grouping from the same rule as toProviderVisibleMessages and verifies ordered contiguous-span consumption with exact group exhaustion; non-head attributed member fails closed; ordinary content equals canonical projection.

F02_ACTUAL_HOOK_AND_COMPACTION=PRODUCTION DEFECT FOUND AND FIXED. MessageBuilder.shouldMergeUserAfterToolResults merged the runtime recovery user message into the preceding tool-result message and dropped its narrow attribution (the predecessor witness skipped prepareProviderMessagesForApi). Fixed: builder refuses to merge a message carrying runtime-owned recovery attribution (canonical projection keeps it separate). Qualified through actual SessionRuntime.createRuntimeHooks().beforeModel + real AgentRuntime. Compaction: incumbent compaction.execution-stagnation-delivery01.test.ts 5/5 (real compaction carry-forward) + C05 host-hook retained/discarded arms.

F03_EXACT_ATTEMPT_REQUEST_CORRELATION=Two authorized episode attempts under 5/2/4; distinct run-unique refs; one disposition per attempt (injected); pendingAttemptCleared=true; authorityMetadataMessageCount and attemptRefMatchCount ≥1; observer.inspectedModelRequestId equals dispatched request.options.metadata[__clineModelBehaviorRequestId]; that request carries the exact ref; no cross-attribution.
F03_TERMINAL_RED_GREEN_OMISSION=GREEN(installed): stopReason execution_stagnation_recovery_exhausted, terminalEvaluation recovery_exhausted, singular applied terminal. RED(pre-repair): execution_stagnation_recovery_undelivered. omission: undelivered, terminalEvaluation unavailable. Application read from emitted terminated payload (stagnationTerminalApplication/outcome).
F04_METADATA_SCOPE_AND_TRUST_BOUNDARY=runtimeOwnedAttributionMetadata narrowed to exactly {runtimeAuthority:"execution_stagnation_recovery", executionStagnationRecoveryAttemptRef:<non-empty string>}. Wrong authority, missing/empty/numeric ref, unrelated metadata and identical text from an unrelated origin acquire none; stale ref preserved as stale. Trust limitation: in-memory metadata bag cannot authenticate origin; only shape + exact authority/ref validated.
WIRE_EQUIVALENCE_AND_NO_LEAKAGE=C11: provider-visible entries carry only {role,content} with no metadata/runtimeAuthority/ref; recovery text and three tool results retained.
ATTEMPT_ACCOUNTING_CONTRACT=Charges count authorized attempts; no refunds; thresholds unchanged. C09 two-episode: episode [1,2,1,2], run conserved [1,2,3,4], terminal exhausted once.
CASE_MATRIX_C01_C12=All mandatory rows witnessed (see case-matrix.md); no N/A required.

SOURCE_SUBJECT_HEAD=86631b6db9840699c36b59c89b814bd1abb3e034
SOURCE_SUBJECT_TREE=34c40f91ab18ff738fd814706b0f036ee38598df
FINAL_HEAD=(evidence-only closure commit; see final-identities.md and terminal response)
FINAL_TREE=(recorded in final-identities.md / terminal response)
SOURCE_EQUALITY_SUBJECT_TO_CLOSURE=source paths identical (evidence-only closure commit changes only .factory/evidence/ACT-CLINEMM-RID-02-C1/)
EXECUTABLE_GATES=core 191/191, agents 47/47, core typecheck matches recorded baseline (56 diagnostics / 20 files, no ACT-owned), vscode check-types exit 0, verify:repository-hygiene PASS, git diff --check 0, biome 6 files exit 0 (see gate-receipts.md)
BASELINE_DIAGNOSTICS=core typecheck baseline exit 2 (pre-existing 56 diagnostics across 20 files); after identical set/count, zero ACT-owned diagnostics (see baseline-diagnostics.md)
EVIDENCE_PATH=.factory/evidence/ACT-CLINEMM-RID-02-C1/
PROTECTED_STASHES=stash@{0} SEP01-baseline-vscode intact (not popped)
WORKTREE_STATUS=clean after source commit 86631b6db; evidence-only closure commit follows
TEMPORARY_DIAGNOSTICS=NONE
LEDGER_OBSERVED_STATE=root in_progress; repository-hygiene and extension-typecheck pending host verification
OPERATOR_ARTIFACT_AND_LIVE_GATES=LIVE_PENDING (operator-owned packaging + LQ01–LQ05)
REOPEN_CONDITION=Any valid canonical projection losing provenance; observer unable to attribute a retained attributable instruction; charge/attempt divergence; terminal reason/application contradicting the qualified contract; new P0.
NEXT_ACTION=Operator builds/installs dogfood artifact from the qualified source and runs LQ01–LQ05.

Evidence labels: STRUCTURAL (initial counterexample), SYNTHETIC_REAL (codec/matrix/runtime fixtures), REAL_PRODUCTION_SEAM (installed beforeModel + MessageBuilder), LIVE_UNOBSERVABLE (provider receipt/comprehension).
Isolated production change: agent-message-codec.ts (correspondence + F04 narrowing + helper export), message-builder.ts (do not merge attributed recovery message). Tests: c1.test.ts, c1.host.test.ts, c1.matrix.test.ts, c1.runtime.test.ts.
