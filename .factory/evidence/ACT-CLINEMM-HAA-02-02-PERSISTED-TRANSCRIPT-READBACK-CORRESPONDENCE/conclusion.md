# ACT-CLINEMM-HAA-02-02 — Conclusion

## Disposition
`D1 HAA02_02_PERSISTED_TRANSCRIPT_READBACK_SOURCE_QUALIFIED`

Readback correspondence is established for the selected production seam, on real
storage-backed readback and real projection, with source-to-artifact correspondence
(`FRESH_AFTER_REBUILD`). Storage evidence class: **WRITER_READER_ROUNDTRIP** for the tested
fixtures (the production writer produced the persisted bytes; the production reader read
them back). No live runtime producer→writer handoff is claimed.

## Strongest established property
For a persisted transcript written by the production writer (`FileSessionService`) and read
back through `LocalRuntimeHost.getSession / readSessionMessages → SdkTaskHistory.getClineMessages`
→ `sdkMessagesToClineMessages`:

1. Occurrence-level result attribution is preserved where the representation permits:
   a matched `tool_use`/`tool_result` pair yields the result payload inside the same
   projected row as its tool input (`echo alpha` + `ALPHA-OBSERVED`); two distinct
   occurrences remain distinguishable and non-crossed; an explicit `is_error` result is
   represented (as `say:"error"` text for a generic tool; as `Error: <text>` for
   `run_commands`).
2. Session completion and result presence are **orthogonal** in the projection:
   changing only the persisted status (completed vs running) leaves the projected rows
   identical; the trailing `ask:"completion_result"` row is emitted whenever no error row
   was recorded and is independent of status and of result presence; a completed record
   lacking a particular result is accepted by writer and reader and still reports
   `getSessionStatus → "completed"`.
3. A missing matching result invents nothing: the unmatched call is projected with its
   command text only (no `Output:` section, no error row), flushed after the trailing ask
   row. Missing result is unobserved at this boundary — not no-effect.
4. The readback is genuinely storage-backed: deleting the persisted `messages.json` on
   disk removes the projected transcript rows while the persisted session status remains
   readable.

## Representation losses (observed, not defects)
- `ClineMessage` carries no `toolCallId`/`tool_use_id`; correlation survives as row order
  and in-row tool input text.
- `is_error` survives only as text (`say:"error"` row text or `Error:` inline), not as a
  structured boolean.
- Session status does not surface on rows; it is observable through
  `getSessionStatus` only. `finalTurnCompleted` (status === "completed") gates only
  `endFinalTurn`, whose `done`/completed branch emits no rows in this source; the parent's
  P1 correction is confirmed: a completed record with a missing result still yields the
  same row projection and reports completed status. No defect is declared.

## First remaining gap
The live runtime producer→writer handoff (actual runtime messages being written through
`persistSessionMessages`), process-restart/crash durability, per-effect outcome knowledge,
durable admission and any recovery/retry authority remain unqualified. The separate
restoration path (`SdkSessionHistoryLoader.loadInitialMessages`, which prefers live
in-memory messages) was not exercised.

## HAA-01 I3 closure scope
**Readback-only** (storage writer→reader roundtrip on the selected fixtures). I3 is NOT
closed end-to-end: no runtime producer handoff, no restart/crash durability, no effect
cardinality claim.

## A4 disposition
A4 readback correspondence at the selected boundary is qualified as above (D1);
A1/A2/A3 and durable missing-effect recovery remain deferred.

## Non-claims
- No live qualification, no formal verification execution, no crash-consistency or
  cross-process durability claim.
- No external effect was executed; a reported error is an observation, not proof of no
  effect; a completed session is not proof every effect succeeded or can be safely
  repeated.
- `EXTERNAL_EFFECT_STATUS=NOT_ESTABLISHED`; `RETRY_AUTHORITY=NOT_ESTABLISHED_OR_OUT_OF_SCOPE`;
  `DURABLE_ADMISSION=NOT_ESTABLISHED`.

## Residual review status
P0: none. P1: none. P2 (non-blocking): the projection's absence of a structured
`toolCallId`/`is_error` is recorded as a representation limit; exposing them would require
a production change outside this test-only ACT.

## Reopen condition
Reopen readback correspondence only if the selected readback/projection source changes
(status predicate, row projection, or persistence file format), or when a separate ACT
authorizes live producer→writer or restart-durability qualification.

## Next decision
Operator decision only. This ACT does not authorize production changes, recovery policy,
replay, release, VSIX or live work.
