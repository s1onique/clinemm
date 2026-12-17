# ACT-CLINEMM-RID-02 — Recovery Delivery Authority and Allowance Conservation

Terminal report (W5 exact-head source closure). Evidence class for all
witnesses below: **SYNTHETIC_REAL** (real production code paths; scripted
model transport and synthetic tool handlers — not live provider inference).

```
ACT_ID=ACT-CLINEMM-RID-02-RECOVERY-DELIVERY-AUTHORITY-AND-ALLOWANCE-CONSERVATION-01
DISPOSITION=D2 RECOVERY_DELIVERY_AUTHORITY_SOURCE_QUALIFIED_LIVE_PENDING
ENTRY_HEAD=fe06378f5e292d3ce96dbd2409ec4927b6a0612e
ENTRY_TREE=478c789707f2fd5349b5bc022609eabce899d374
INCIDENT_ARCHIVE_SHA256=bfee9ff1f45105bd0da949df1786c7764a401e5b127712ef9c22e38e09dcfb76
INCIDENT_SOURCE_HEAD=f48407a95a848d1bba621901dca01a37c99f5e6a
FIRST_FAILED_AUTHORITY_BOUNDARY=SessionRuntimeOrchestrator.prepareMessagesForModelRequest
  (sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts, installed
  unconditionally as the host `beforeModel` hook in createRuntimeHooks) projected the request
  through agentMessagesToMessages -> toProviderVisibleMessages -> messagesToAgentMessages,
  which DROPS the agent-message envelope (id/createdAt/metadata). The runtime's own
  attribution stamp (metadata.runtimeAuthority='execution_stagnation_recovery' +
  metadata.executionStagnationRecoveryAttemptRef) was destroyed BEFORE
  AgentRuntime.observeExecutionStagnationInjection inspected the post-hook request.
CAUSE_DISCRIMINATOR=D-IDENTITY — content survives, attributable provenance is lost.
  Incident: contentMatch=1, authorityMetadata=0, attemptRefMatch=0, attributableMessageHasText=false.
  Reproduced on current source (source drift check: git diff f48407a95..ENTRY_HEAD empty for
  agent-runtime.ts, execution-stagnation.ts, execution-stagnation-decision-history.ts,
  model-behavior-trace.ts, session-runtime-orchestrator.ts, agent-message-codec.ts,
  request-budget.ts).
RED=PASS (reproduced pre-repair; see ABLATION, which restores the identical RED on the same
  witness after the repair): injectionOutcome=prepared_transcript_not_delivered, content>=1,
  metadata 0, attemptRef 0, attributableMessageHasText=false, terminal stop
  execution_stagnation_recovery_undelivered, allowances 5/2/4 unchanged.
GREEN=PASS (repaired production seam, same witness/trajectory/policy):
  injectionOutcome=injected, content>=1, authorityMetadata>=1, attemptRefMatch>=1,
  attributableMessageHasText=true, dispatched request carries the attempt's own ref.
ABLATION=PASS (pre-repair content-only round-trip restores the RED on the same witness).
ATTEMPT_ACCOUNTING_CONTRACT=The runtime counter counts CHARGED RECOVERY ATTEMPTS (the
  intervention is charged when authorised), not delivered interventions. A failed delivery
  legitimately consumes attempt budget; RID-02 does NOT rename the attempt counter and adds
  no refund. Delivery is reported separately via the observer disposition
  (`injected` vs `prepared_transcript_not_delivered`). Finite attempts terminate the run
  (I4/I6 preserved).
DELIVERY_OBSERVATION_BOUNDARY=AgentRuntime.observeExecutionStagnationInjection over
  request.messages AFTER preparation, after every beforeModel hook and after budget
  enforcement (agent-runtime.ts ~11631), with the observed instruction digest computed from
  the text actually found (~11860).
UNOBSERVABLE_BOUNDARIES=Provider receipt, provider acceptance/response and model
  comprehension are LIVE_UNOBSERVABLE (no live run was performed by the source agent).
  Local construction / final request content / transport invocation are within the
  SYNTHETIC_REAL witness scope.
SOURCE_SUBJECT_HEAD=ac9142ad4aa9dae709a5c155d2281ccfbac64e5d
SOURCE_SUBJECT_TREE=c3340f5329de7bef251f4743c0fa9000d1a66ff6
FINAL_HEAD=(see closure commit; source subject above is the qualified source identity)
FINAL_TREE=(see closure commit)
EXECUTABLE_GATES=see gates.json in this directory (targeted suites, core typecheck,
  extension-typecheck, biome, repository hygiene).
EVIDENCE_PATH=.factory/evidence/ACT-CLINEMM-RID-02/
PROTECTED_STASHES=stash@{0} 2419b000f533af247bce3457bbfa29118e96eb35 (main: SEP01-baseline-vscode) — untouched
WORKTREE_STATUS=clean at source subject ac9142ad4 (verified before evidence commit)
TEMPORARY_DIAGNOSTICS=NONE (no forensic capture was added by this ACT)
OPERATOR_ARTIFACT_AND_LIVE_GATES=NOT_EXECUTED (operator-owned): dogfood build/install,
  LQ01-LQ05 live qualification.
LEDGER_OBSERVED_STATE=reported as observed at closure; no forced completion.
REOPEN_CONDITION=A live run (LQ03/LQ04) that still records
  `execution_stagnation_recovery_undelivered` with attributable metadata present at the
  observer boundary, or any NEW boundary that drops the attribution stamp between
  beforeModel preparation and the observer.
NEXT_ACTION=Operator: build/install the exact source subject through the canonical dogfood
  path and execute LQ01-LQ05; report live observation separately from source-test guarantees.
```

## Smallest before/after causal witness (changed-file scope)

Changed files (source subject `ac9142ad4`):

| File | Change |
| --- | --- |
| `sdk/packages/core/src/runtime/config/agent-message-codec.ts` | NEW `providerMessagesForModelRequest(messages)`: same canonical content projection (`toProviderVisibleMessages`), restores ONLY verified runtime-owned attribution metadata (`metadata.runtimeAuthority` string present). Correspondence is VERIFIED (1:1 byte-identical isolated projection, or verified consecutive-tool-result merge by containment); any unverified correspondence FAILS CLOSED (no attribution restored anywhere). |
| `sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts` | `prepareMessagesForModelRequest` now uses `providerMessagesForModelRequest(messages)` instead of `agentMessagesToMessages(messages)`. Nothing else touched. |
| `sdk/packages/core/src/runtime/orchestration/recovery-delivery-authority.rid02.test.ts` | NEW witness: real `createAgentRuntime` (@cline/agents), incident policy 5/2/4, scripted transport, real codec round-trip in the `beforeModel` hook; arms R01 (GREEN), ABLATION (RED returns), R02, R03 omission, CONTROL identity, R04/R05/Q09 codec-level contract arms. |

Wire safety: restored metadata is never provider-visible — the dispatch path re-projects
through `toProviderVisibleMessages` (agent-runtime.ts:10599/12529), which strips the
envelope. No provider payload/schema/protocol field changed (I7).

## Matched arms and adversarial coverage actually executed

- R01 (repaired production seam, incident-shaped 5/2/4): injectionOutcome `injected`,
  authorityMetadata>=1, attemptRefMatch>=1, attributableMessageHasText=true — GREEN.
- ABLATION (pre-repair content-only round-trip): `prepared_transcript_not_delivered`,
  content>=1, metadata 0, refs 0 — RED restored.
- R02 (preserve-arm) and CONTROL (identity projection): `injected`.
- R03/R04 (genuine omission; identical text from an unrelated origin; plain user message):
  never classified as delivered / never acquires attribution.
- R05 (each attempt keeps its own ref; stale ref stays stale): no cross-attribution.
- Q09 (ordinary projection byte-identical to canonical projection; merged consecutive tool
  results keep verified correspondence): unchanged ordinary behaviour.

## Remaining uncertainty

- Live observability of provider receipt / model comprehension: LIVE_UNOBSERVABLE.
- An ordinary live run with no recovery attempt is a smoke test only, not a live
  discriminator (per contract).
- Compaction-path interaction was not separately witnessed beyond the ordinary projection
  equivalence arm (Q05 partial): the repair restores the stamp only at the host projection
  and does not change compaction, which operates on `MessageWithMetadata`.
