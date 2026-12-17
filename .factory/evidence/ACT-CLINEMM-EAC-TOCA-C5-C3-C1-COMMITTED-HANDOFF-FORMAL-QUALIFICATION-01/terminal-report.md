# C5-C3-C1 — terminal report

Evidence class of the composed witness: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE).

## Summary

- The accepted committed-result handoff repair (host AgentConfig literal + runtime config
  builder forwarding of `onToolResultCommitted`) was qualified through ONE composed
  production witness using real `LocalRuntimeHost`, `splitCoreSessionConfig`,
  `createAgentRuntimeConfig`, `AgentRuntime`, `BackgroundNotifyCoordinator`,
  `CommandJobManager` (real subprocess), `createCommandStatusTool`
  (`deferCanonicalObservationSettlement: true`) and `SdkSessionEventCoordinator`.
- GREEN: both the same-run path (C01-C07) and the incident-shaped continuation path
  (hold -> delivered continuation -> real `command_status` commit -> settlement -> one
  completion) pass under the repaired source.
- RED / necessity: removing either forwarding statement (four-way ablation) leaves the
  real tool result produced and the deferred observation registered (1) but never
  settled: J retained, completion held. Only ON/ON settles J and admits one completion.
- Canonical Dafny/VTK adversarial gate was actually invoked and returned PASS on its
  registered incumbent targets; the ACT-specific L01-L08 Dafny model and production
  correspondence were NOT built/executed in this session.
- No production source change; the accepted repair is conserved verbatim.

## Outstanding rows (D2 condition)

1. L01-L08 ACT-specific Dafny/VTK model, canonical registration, production
   correspondence and adversarial controls (Q04-Q06, Q10 ACT scope) — NOT_EXECUTED.
2. D01 (nonzero/cancel/unknown contrasts), D03 (negative handoff payload cases),
   D04, D05, D06 (parallel/batched), D07, D08 (foreign session/epoch/job/stale),
   D09 — NOT_EXECUTED or PARTIAL as itemised in `d01-d09-q01-q13-matrix.md`.
3. Q07/Q08 incumbent breadth beyond the executed 20-test baseline and bcb01-c4.
4. Q14 operator-only exact-head VSIX + live V01-V04 — NOT_EXECUTED_OPERATOR_ONLY.

Minimal reopen condition: build and register the ACT-specific Dafny model +
correspondence for the committed handoff/seam identity (L01-L08), execute the residual
D rows on the incumbent suites, then re-run the frozen-source gates Q01-Q13 at the
new qualification subject, and complete operator live qualification for Q14.

## Required terminal decision block

```
ACT_ID=ACT-CLINEMM-EAC-TOCA-C5-C3-C1-COMMITTED-HANDOFF-FORMAL-QUALIFICATION-01
ENTRY_HEAD=a30b5f63415b52cdb4b671959c25abc648d290a1
ENTRY_TREE=5ad63063be9ef0a1db3c9eb848c9f95610df17f7
PREDECESSOR_EVIDENCE_VERIFICATION=PASS (SHA-256SUMS OK, 10 files, W0)
LIVE_ANCESTRY_AND_PATCH_ADMISSION=PASS (accepted repair conserved; no production delta)
INCIDENT_HASH_ADMISSION=ADMITTED_FROM_PREDECESSOR; RAW_ARCHIVES_NOT_REOPENED
ACCEPTED_REPAIR_CONSERVED=YES
LOCAL_WITNESSES=20/20 PASS EXIT=0 (4 c5c3 probe + 16 builder)
COMPOSED_SEAM_AND_SUBSTITUTIONS=see source-admission-map.md
COMPOSED_RED_SUBJECT_AND_OVERLAY=working-tree removal of the two forwarding statements on QUALIFICATION_SUBJECT_HEAD; ABLATION_RED (historical replay not executed)
COMPOSED_RED=rows OFF/OFF, host ON/builder OFF, host OFF/builder ON fail the positive oracle; J retained, completion held, deferred=1, handoffs=0
COMPOSED_GREEN=2/2 PASS EXIT=0 (same-run C01-C07 + incident-shaped continuation)
FOUR_WAY_ABLATION=PASS (matches predicted matrix; see four-way-ablation-matrix.md)
REAL_OBLIGATION_DISCHARGE=[J] -> [] after committed handoff; foreign obligation conserved
COMPLETION_PUBLICATION_CARDINALITY=1 authoritative publication (isAuthoritativelyCompletedResult) + 1 completion transition
CONTINUATION_AND_RECOVERY=incident-shaped continuation PASS (hold -> continuation -> commit -> settlement -> one completion; repeated reevaluation no second)
D01_D09=PARTIAL (see d01-d09-q01-q13-matrix.md)
L01_L08=NOT_EXECUTED (ACT-specific Dafny model/correspondence)
FORMAL_TOOLCHAIN=dafny 4.11.0; node v26.0.0; nix develop FAILED (readonly nix fetcher cache); npm ci EXIT=0 (pinned lsc); qualify.sh --adversarial via /opt/homebrew/bin node EXIT=0 QUALIFICATION_VERDICT=PASS
FORMAL_TARGET_AND_MODEL_HASH=canonical gate incumbent VTK/RID targets only; ACT model hash NOT_APPLICABLE (not built)
PRODUCTION_CORRESPONDENCE=NOT_EXECUTED
ADVERSARIAL_CONTROLS=canonical gate adversarial PASS (incumbent targets); ACT-specific NOT_EXECUTED
PROGRESS_ASSUMPTIONS_AND_LIMITS=formal progress theorem NOT_EXECUTED; execution-side bound: J discharges only when the configured callback reaches the real commit authority; continuation trigger depends on the compiled Elm policy kernels built from tracked sources
Q01_Q13=PARTIAL: Q01,Q02,Q03,Q11,Q12,Q13 PASS; Q04-Q10 PARTIAL/NOT_EXECUTED; Q14 NOT_EXECUTED_OPERATOR_ONLY
Q11_WITNESS_STATIC_INCLUSION=EXIT=0; tsc -p tsconfig.c5c3c1.json --listFiles includes the composed witness exactly once
NEW_PRODUCTION_DEFECT=NONE observed
PRODUCTION_DELTA=NONE
QUALIFICATION_SUBJECT_HEAD=2c5e916b002b1f9433009805c5c1539346b6e8b3
QUALIFICATION_SUBJECT_TREE=246c716d5ff832b630e1e497ba7853a2826cab78
FINAL_HEAD=reported in terminal output (evidence-only closure commit; not self-referential)
FINAL_TREE=reported in terminal output (evidence-only closure commit)
SOURCE_DELTA_AFTER_QUALIFICATION=NONE (evidence-only closure commit)
EVIDENCE_ROOT=.factory/evidence/ACT-CLINEMM-EAC-TOCA-C5-C3-C1-COMMITTED-HANDOFF-FORMAL-QUALIFICATION-01/
MANIFEST_VERIFICATION=SHA-256SUMS generated over all evidence files; verified with shasum -a 256 -c
PROTECTED_STASHES=unchanged (verify `git stash list`; none created or modified by this ACT)
TEMPORARY_DIAGNOSTICS=ABLATION_DIAGNOSTIC temporary test block removed before commit (absent from final tree)
DISPOSABLE_WORKTREES=none created (ablation performed in-place and restored via git checkout)
WORKTREE_STATUS=clean tracked state at closure (evidence-only commit; gitignored Elm vendor outputs and node_modules excluded)
PUSH=NOT_EXECUTED
VSIX_PACKAGING=NOT_EXECUTED_OPERATOR_ONLY
Q14_LIVE_QUALIFICATION=NOT_EXECUTED_OPERATOR_ONLY
TERMINAL_DISPOSITION=D2 DEFERRED_TERMINAL_SETTLEMENT_LIVENESS_PARTIAL
PARENT_TOCA_LIVE_CLOSURE=BLOCKED_PENDING_LIVE_QUALIFICATION
REOPEN_CONDITION=build/register the ACT-specific Dafny model + correspondence (L01-L08), execute the residual D rows and Q07/Q08 breadth, re-run Q01-Q13 at the new subject, then operator Q14 live qualification
```
