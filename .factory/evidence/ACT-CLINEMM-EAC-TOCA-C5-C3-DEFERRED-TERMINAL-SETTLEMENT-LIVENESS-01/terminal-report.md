# ACT-CLINEMM-EAC-TOCA-C5-C3 — Terminal Report

Evidence root: `.factory/evidence/ACT-CLINEMM-EAC-TOCA-C5-C3-DEFERRED-TERMINAL-SETTLEMENT-LIVENESS-01/`
Disposition: **D2 — DEFERRED_TERMINAL_SETTLEMENT_LIVENESS_PARTIAL** (causal defect proven, REPAIRED and
GREEN; W3 formal proof/correspondence and broader Q-matrix NOT EXECUTED).

## What was established

1. Both incident archives verified against the ACT SHA-256; identical build identity (b5aaed658 /
   a661dbd2), same runtime and task.
2. LIVE_SOURCE_HEAD b5aaed658 IS an ancestor of ENTRY_HEAD 985efeb0b. C5-C2 subject 448ee6f2 is not
   present; C5-C2 was D2 partial with no production repair.
3. Live symptom pinned: for ONE owned non-notify terminal job J, 10/12 distinct deferred-observation
   registrations, bounded eviction at 12, ZERO `terminal_observation_commitment` records, one
   unconsumed owned terminal job holding completion (`unconsumedOwnedTerminalJobIdsCount=1`).
4. FIRST FAILED PRODUCTION BOUNDARY: the runtime never receives the committed-handoff hook.
   `onToolResultCommitted` is configured by the host (`vscode-session-host.ts`) and declared on
   `CoreSessionConfig` and `AgentRuntimeConfig`, but is DROPPED by (a) the `LocalRuntimeHost`
   `agentConfig` literal and (b) `createAgentRuntimeConfig` (field-by-field build), and was absent
   from the `AgentConfig` type. So `AgentRuntime.config.onToolResultCommitted === undefined`,
   `notifyToolResultCommitted` returns early, `commitDeferredCanonicalObservations` is never called,
   and deferred observations can never settle.
5. RED on entry (3/4 assertions fail), bounded repair in 3 files, GREEN 4/4 + 16/16 builder regression.
6. Gates on the committed subject: extension typecheck EXIT=0; repository hygiene exit 0 (18779 tracked paths).

## Not executed / honest limits

- W3 Dafny/VTK model extension + correspondence: NOT EXECUTED. No formal proof or correspondence
  receipt exists for this repair; D1 cannot be claimed.
- D01–D09 discriminator matrix beyond the three witnesses above: NOT EXECUTED.
- Q04–Q09 broad suites (multi-job, parallel batches, cancellation, regression corpus): NOT EXECUTED
  this pass; only the core builder suite was re-run.
- Q14 operator dogfood / live qualification: NOT_EXECUTED_OPERATOR_ONLY.
- Temporary diagnostics: NONE added (none to remove).
- VSIX packaging/installation: NOT_EXECUTED_OPERATOR_ONLY. Push: NOT_EXECUTED.

## Decision block

ACT_ID=ACT-CLINEMM-EAC-TOCA-C5-C3-DEFERRED-TERMINAL-SETTLEMENT-LIVENESS-01
ENTRY_HEAD=985efeb0b28ba2ef7b17e9d6fe563038431f97db
ENTRY_TREE=658e8a0858c56d4d79e0bb2e32f55e005b4fd8c4
LIVE_SOURCE_HEAD=b5aaed65878527a45645ffc21e5b3a4a1fa21f0a
LIVE_ANCESTRY=ANCESTOR_OF_ENTRY (merge-base exit 0)
INCIDENT_HASHES=8871990cc033bdb28468d6d9e6c510288100ba2680b0e05342b2cca6a10a1a2d,51867e12478b59725682e7e460e26a8319b3004d6bf389db22090ee34b4d4df2 (MATCH)
FIRST_FAILED_PRODUCTION_BOUNDARY=AgentRuntime.config.onToolResultCommitted undefined: hook dropped by local-runtime-host agentConfig literal and createAgentRuntimeConfig
RED_SUBJECT=985efeb0b28ba2ef7b17e9d6fe563038431f97db
RED=3 failed / 1 passed (4) receipt-c5c3-red-vitest.log
CAUSAL_DISCRIMINATOR=C5C3-A host literal drop and C5C3-B builder drop fail independently; C5C3-C real runtime never invokes hook on entry
NECESSITY_ABLATION=ENTRY_BASELINE_RED -> three forwarding edits -> SAME witness 4/4 GREEN
SETTLEMENT_DEFECT=deferred canonical observation never committed (zero terminal_observation_commitment) -> obligation never discharged
EVICTION_ROLE=AMPLIFIER_ONLY (bounded eviction at 12 releases oldest registration without settlement; cannot complete disarm the path)
RECOVERY_AUTHORITY_ROLE=UNCHANGED (repeated registration not progress; hold persists because obligation stays unconsumed)
PRODUCTION_REPAIR=forward onToolResultCommitted in sdk/packages/core/src/runtime/host/local-runtime-host.ts (agentConfig literal), sdk/packages/core/src/runtime/config/agent-runtime-config-builder.ts (createAgentRuntimeConfig), declare field on AgentConfig in sdk/packages/shared/src/agents/types.ts
GREEN=4/4 witness + 16/16 builder suite
L01_L08=NOT_EXECUTED (formal model not extended)
FORMAL_TOOLCHAIN=NOT_EXECUTED (nix develop tools/formal-verification not run in this pass)
FORMAL_AND_CORRESPONDENCE=NOT_EXECUTED
PROGRESS_ASSUMPTIONS=NOT_ESTABLISHED (no formal proof)
Q01=MATCH (archive hashes + ancestry)
Q02=RED/causal contrast established (receipt-c5c3-red-vitest.log)
Q03=GREEN (receipt-c5c3-green-vitest.log)
Q04_Q09=NOT_EXECUTED
Q10=NOT_EXECUTED
Q11=extension typecheck EXIT=0 includes new witness (sdk package compiled by apps/vscode check-types via built SDK; witness ran under sdk/packages/core vitest)
Q12=repository hygiene exit 0; no new diagnostics
Q13=subject bound to 960ec34f; no temporary diagnostics
Q14=NOT_EXECUTED_OPERATOR_ONLY
Q01_Q13=PARTIAL (Q04-Q10 not executed)
QUALIFICATION_SUBJECT_HEAD=960ec34f5da5956fba1c5c2213065d849e4f130b
QUALIFICATION_SUBJECT_TREE=61e7956b3c650eb5e27d262c0f85fc58012cfff9
FINAL_HEAD=recorded in manifest.md at evidence closure commit (evidence-only delta after 960ec34f)
FINAL_TREE=recorded in manifest.md at evidence closure commit
SOURCE_DELTA_AFTER_QUALIFICATION=EVIDENCE_ONLY (manifest/SHA-256SUMS/doc)
EVIDENCE_ROOT=.factory/evidence/ACT-CLINEMM-EAC-TOCA-C5-C3-DEFERRED-TERMINAL-SETTLEMENT-LIVENESS-01/
MANIFEST_VERIFICATION=manifest.md + SHA-256SUMS in evidence root
PROTECTED_STASHES=NONE_PRESENT (git stash list empty at entry)
TEMPORARY_DIAGNOSTICS=NONE
WORKTREE=PRIMARY_CHECKOUT (no disposable worktree used)
PUSH=NOT_EXECUTED
VSIX_PACKAGING=NOT_EXECUTED_OPERATOR_ONLY
LIVE_QUALIFICATION=NOT_EXECUTED_OPERATOR_ONLY
TERMINAL_DISPOSITION=D2 DEFERRED_TERMINAL_SETTLEMENT_LIVENESS_PARTIAL
PARENT_TOCA_LIVE_CLOSURE=BLOCKED_PENDING_LIVE_QUALIFICATION
REOPEN_CONDITION=execute W3 formal VTK model/correspondence and Q04-Q09 broad suites; then operator dogfood V01-V04
