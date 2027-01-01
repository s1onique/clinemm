# C8 W1 / R1 — replay idempotence at the actual receiving/settlement owner

ACT: ACT-CLINEMM-ALM-05-C8-REPLAY-IDEMPOTENCE-NATIVE-REGISTRATION-AND-EXECUTABLE-CLOSURE-01
Evidence class: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT (scripted model, inert executor,
no OS process, no live provider call).

## R1a — bind the seam and reproduce BEFORE editing

### Seam (real, unmodified)

`runtime tool-finished` → REAL `RuntimeEventAdapter.translate` (content_end) →
REAL `SdkSessionEventCoordinator.handleSessionEvent` → REAL
`translateSessionEvent(event, messageTranslatorState)` → REAL
`SdkMessageCoordinator.appendAndEmit` → REAL `MessageStateHandler.addMessages`.

The C7 witness (alm05c7.q08-terminal-replay-receiving.test.ts) was re-run at the
entry subject and reproduced its exact measurement:

```
Q08 RECEIVING REPLAY {"afterFirstCommandRows":1,"afterSecondCommandRows":2,
"distinctCommandTs":2,"executorStarted":0,"approvalCallbacks":1,
"toolFinishedEmitted":1}
```

- ONE delivery → 1 committed `say:"command"` row.
- Re-delivery of the SAME terminal → 2 rows, distinct `ts`.
- Upstream cardinality: 1 `tool-finished`, 1 approval callback, 0 executor
  starts. The duplicate is therefore a DOWNSTREAM receiving artefact, NOT a
  repeated upstream producer dispatch and NOT a duplicate callback.

### Causal mechanism located (message-translator.ts)

The command terminal path (content_end, run_commands/execute_command) did:
`const ts = state.clearStreamingTool()`. `clearStreamingTool()` returns
`this.streamingToolTs ?? this.nextTs()` and clears the streaming tool state.
On the SECOND delivery the streaming state is already cleared, so
`isMismatchedStreamingCommand(...)` returns false (no output tracker) and
`clearStreamingTool()` mints a NEW ts via `nextTs()`, pushing a second
`say:"command"` row. The receiving owner held NO per-occurrence terminal
settlement memory.

## R1b — minimal causal correction, GREEN and necessity

Production delta (committed 47e0dbcb5, message-translator.ts, +45 lines):
- new `settledCommandTerminalByCallId` Map keyed by the TRUSTED occurrence
  identity `event.toolCallId` (never command text, never chronology);
- `markCommandTerminalSettled(toolCallId)` at the point the terminal row is
  committed; `isCommandTerminalSettled(toolCallId)` guard at the top of the
  command terminal branch (skip + break on a same-occurrence re-delivery);
- cleared in `reset()` (per-iteration) and `clearTurnOutcome()` (turn
  boundary), matching existing `deniedToolApprovalsByCallId`/`approvedToolMessageTsByCallId`
  lifecycle cleanup — bounded and scoped, not a new unbounded cache.

### New exact-idempotence witness (committed 47e0dbcb5)

`apps/vscode/src/sdk/__tests__/alm05c8.q08-replay-idempotence.test.ts` asserts
`afterFirst === 1` AND `afterSecond === 1` at the real owner plus controls.

RED on unmodified consumer (before fix):
```
AssertionError: expected 2 to be 1   (afterSecond at line 305)
CONTROL (new occurrence)              ✓
CONTROL (identical text, distinct)    ✓
CONTROL (partial -> terminal)         ✓
```
GREEN after the guard:
```
Test Files  1 passed (1)  |  Tests  4 passed (4)
```
C7 witness still green alongside: 2 files, 9 tests passed.

### Independent one-change ablation

Removed ONLY the `isCommandTerminalSettled` guard check; re-ran:
```
AssertionError: expected 2 to be 1   (afterSecond)
CONTROL (new occurrence)              ✓
CONTROL (identical text, distinct)    ✓
CONTROL (partial -> terminal)         ✓
```
Then restored the baseline file byte-identically
(sha256 10fae4d348ddb071acc420923a91f1a4b79f6a773ea8956ae318fb411d0efdf6,
`diff -q` IDENTICAL) and re-ran GREEN (9/9).

## Distinct upstream outcome (captured separately)

The upstream approval callback executes exactly once per genuine refusal
(approvalCallbacks=1, executorStarted=0, toolFinishedEmitted=1) — a single
genuine refusal does not exhibit duplicate callback behaviour. No upstream
replay was invented; the guard is downstream-only and does not alter runtime
execution policy.

## Limitations

- SYNTHETIC_INERT: scripted model and inert executor; no live provider call.
- The guard is keyed by trusted `toolCallId` within the translator state
  (per-session scope), cleared per-iteration/turn; it suppresses ONLY
  same-occurrence re-delivery and does not merge distinct occurrences
  (identical-text control proves non-suppression).
- Q09 unproven equivalence remains UNKNOWN; no classifier added.
