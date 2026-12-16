# ACT-CLINEMM-EAC-07-C1-DURABLE-COMPLETION-PROVENANCE-01 — Terminal report

```
act: ACT-CLINEMM-EAC-07-C1-DURABLE-COMPLETION-PROVENANCE-01
disposition: D4 DURABLE_COMPLETION_PROVENANCE_REPAIR_INCOMPLETE
```

## Repository

| Field | Value |
| --- | --- |
| entry_head | 53ef2a9ec2a4430342dc5b44df1084fc9fc74577 |
| entry_tree | 07987315c524d39bd158a715a4e4d77795503f31 |
| branch | main |
| entry worktree | clean (`git status --porcelain=v1 --untracked-files=all` empty) |
| protected stashes | conserved: `cb839fdf` (stash@{0} daf01-wip), `7e501263` (stash@{1}) |

## Causality (established by execution in this ACT)

| Field | Value |
| --- | --- |
| existing_red_reconfirmed | YES — eac02a 7/7 pass with pinned RED cardinalities |
| hold_decision_owner | `SdkSessionEventCoordinator.checkElmCompletionAuthority` (`decision.kind === "hold"` branch) |
| durable_persistence_owner | `LocalRuntimeHost` via `invoke("persistSessionMessages", sessionId, session.agent.getMessages(), systemPrompt)` |
| historical_reader | `apps/vscode/src/sdk/message-translator.ts` `sdkMessagesToClineMessages` → `isCompletionToolHeld()` |
| proposal_identity_source | completion `tool_use.id` (reader side); episode epoch (writer side) |
| causal_discriminator | presence/absence of a persisted `completion_continuation_control` runtime-control record between the held attempt's `tool_result` and the next completion `tool_use` (R02-D ablation) |
| production_writer_reader_red | **NOT_EXECUTED** — see "Why incomplete" |

Sole durable hold-provenance writer at entry: `SdkController.enqueueCompletionContinuationIfHeld`
→ `active.sdkHost.send({ runtimeControlKind: "completion_continuation_control", delivery: "queue" })`.
Hold attribution was therefore COUPLED to a model-facing continuation dispatch.

## Repair delivered (SDK production code)

| File | Change |
| --- | --- |
| `sdk/packages/core/src/runtime/host/held-completion-provenance.ts` | NEW. Identity-bound provenance type, structural reader, idempotency key, display-only host-control record factory. |
| `session-runtime-orchestrator.ts` | `appendDisplayOnlyMessage()` — appends to the IN-MEMORY conversation so the incumbent whole-transcript persistence pass carries the record (no lost update). |
| `runtime-host.ts` | `RuntimeHost.recordHeldCompletionProvenance?` — optional, purpose-bound, persist-only contract documenting no-dispatch / idempotency / trust-boundary / fail-safe requirements. |
| `local-runtime-host.ts` | Implementation: dedupe by identity key, append display-only record, persist the full conversation, never manufacture authority on persistence failure. |
| `ClineCore.ts` | Proxy; returns `{ recorded: false }` for hosts that do not own the local transcript. |

Record semantics:

- `metadata.displayOnly === true` ⇒ `messageToAgentMessages()` returns `[]` ⇒ can never enter a model request.
- `metadata.runtimeAuthority === "host_runtime_control"` + `metadata.kind === "completion_continuation_control"` ⇒ the EXISTING reader pre-scan classifies it as a hold for the nearest eligible prior completion proposal. No new reader vocabulary.
- A user/model message cannot mint `runtimeAuthority: "host_runtime_control"`.

## Why the disposition is D4, not D1

The SDK writer exists and typechecks, but the **extension call site is not wired**, so:

- `SdkSessionHost.recordHeldCompletionProvenance` was not added to `apps/vscode/src/sdk/session-host.ts`.
- `VscodeSessionHost` does not forward it.
- `checkElmCompletionAuthority`'s hold branch does not call it.
- Consequently **no witness exercises the real writer→reader path**, and the historical amplification is unchanged.

## Cardinality (measured, not assumed)

| Witness | entry | final |
| --- | --- | --- |
| R01 hydrated | 1 | 1 |
| R02 hydrated | **2** | **2** |
| R03 hydrated | **3** | **3** |
| R04 hydrated | **2** | **2** |
| R02-D hydrated | 1 | 1 |
| EAC-06 E01–E03 | PASS | PASS |

`ENTRY_R02_HYDRATED_CARDS=2`, `FINAL_R02_HYDRATED_CARDS=2` — the target `FINAL=1` was **not** reached.

## Conservation (honest classification)

| Claim | Value |
| --- | --- |
| additional_model_dispatches | 0 by construction (`displayOnly`; no `send`, no enqueue, no scheduling round) — STRUCTURAL, not measured |
| lost_transcript_messages | not measured |
| actual_persistence_roundtrip | NOT_EXECUTED |
| same_proposal_later_authorization | NOT_EXECUTED |
| persistence_failure_safety | implemented, NOT_EXECUTED as a witness |
| model_facing_prompt_exclusion | STRUCTURAL (`messageToAgentMessages` returns `[]` for `displayOnly`) |
| legacy_compatibility | unchanged — the reader was not modified |

## Qualification

| Gate | Result |
| --- | --- |
| eac02a pinned RED reconfirmed | PASS (7 tests) |
| eac06 E01–E03 | PASS (3 tests) |
| SDK core typecheck, touched non-test files | PASS — zero errors in `held-completion-provenance.ts`, `local-runtime-host.ts`, `ClineCore.ts`, `runtime-host.ts`, `session-runtime-orchestrator.ts` |
| SDK core typecheck, whole package | FAIL at HEAD **pre-existing** (unrelated `.test.ts` errors; not introduced here) |
| extension typecheck | NOT_EXECUTED |
| production writer-to-reader RED/GREEN | **NOT_EXECUTED** |

## Editor incident (bounded recon)

```
requested_file: .factory/evidence/ACT-CLINEMM-EAC-07-HELD-HOLD-RECORD-PERSISTENCE-01/identity.json
operator_file_absent: true            (direct filesystem test)
unchanged_head: true
admission_refusal: REPORTED
tool_request_identity: UNAVAILABLE_FROM_TRACE
admission_refusal_correlated: NOT_ESTABLISHED
execution_invoked: NOT_ESTABLISHED
temporary_mutation: NOT_ESTABLISHED  (file absence != proof no mutation ever occurred)
terminal_presentation: REQUIRES_CLASSIFICATION
classification: CAPTURE_INSUFFICIENT
production_repair_performed: false
successor_required: ACT-CLINEMM-EDITOR-OPERATION-DISPOSITION-CONSERVATION-01 (candidate)
```

The prior task's session identity was not recovered, so the request -> refusal -> presentation chain could not be correlated structurally. The screenshot alone cannot discriminate "expected historical proposal", "refusal not propagated", "presentation reducer defect", "historical restoration defect", or "temporary mutation rollback".

## Terminal ledger incident (bounded recon)

```
observed_ledger_revision: 46
observed_root_blocked: true
observed children: 3 obligations, 2 verified, 1 blocked, root blocked
exact_completion_ledger_revision: UNAVAILABLE_FROM_TRACE
actual_task_terminal_disposition: UNAVAILABLE_FROM_TRACE
success_framing: UNRESOLVED
classification: CAPTURE_INSUFFICIENT
production_repair_performed: false
successor_required: ACT-CLINEMM-TWL-TERMINAL-DISPOSITION-CONSERVATION-01 (candidate)
```

`Start New Task` being offered is NOT evidence of premature completion authorization: a legitimately unsuccessful task may terminate. The model's "every recorded obligation was settled" statement is inconsistent with the reported snapshot (2 verified of 3, root blocked); that inconsistency is recorded, not repaired.

## Remaining work to reach D1

1. `apps/vscode/src/sdk/session-host.ts` — add optional `recordHeldCompletionProvenance`.
2. `apps/vscode/src/sdk/vscode-session-host.ts` — forward to `this.inner`.
3. `sdk-session-event-coordinator.ts` hold branch — call it with a STABLE `completionId` (one per held proposal; `turnSeq` alone must be verified to differ per held attempt, otherwise R03 would collapse to one record) plus `episodeEpoch`.
4. Producer/writer→reader witness with real persist + reopen.
5. R01–R04 must reach 1/1/1/1/1; P01–P20 matrix.
6. Extension typecheck + repository hygiene + evidence manifest.

## Residue

- P0: none.
- P1: extension call site unwired (the list above).
- P2: predecessor evidence directory lost (historical finding, not a blocker).
