# ACT-CLINEMM-HAA-02-05 — Implementation (W2, bounded production delta)

Subject commit: `6e3c341b0f0f1eb3b3ac69c18e02bf6f7c3e123b` (`ACT-CLINEMM-HAA-02-05: distinguish missing historical
result in presentation`), tree `6adb61618fbd04437b7f4c2b3a75135fff2c5315`.
Production diff = 4 files, 87 insertions / 1 deletion (the deletion is the replaced 1-line flush body).

## Production delta (read-only presentation only)

1. `apps/vscode/src/shared/ExtensionMessage.ts`
   New optional PRESENTATION-ONLY field `ClineMessage.resultNotRecorded?: boolean`, declared in the existing
   presentation-flag block immediately after `supersededCompletionReport`. Same slot/kind as the incumbent
   presentation-only flags (`supersededCompletionReport`, `commandExecutionDisposition`,
   `isAuthoritativelyCompletedResult`). It is NOT a wire/protocol/API/storage field: it is never persisted, never
   part of the SDK transcript or `messages.json`, never sent to a provider/model, and read by exactly one consumer.
2. `apps/vscode/src/sdk/message-translator.ts` — `flushUnmatchedToolUses()` (`:3454-3470`)
   Stamps `row.resultNotRecorded = true` on the emitted `say:"command"` rows of a persisted occurrence that reached
   the end of its pending window with no matching `tool_result` (positive evidence = the real `tool_use_id`
   linkage). Everything else in the projection is unchanged.
3. `apps/vscode/webview-ui/src/components/chat/CommandOutputRow.tsx`
   - new optional prop `isResultNotRecorded?: boolean`;
   - `CommandStatusMap.resultNotRecorded = "No recorded result — outcome unknown"`;
   - `getCommandStatusText(...)` accepts it and returns that status AFTER
     rejected → live terminal projection → backgrounded → executing → pending and BEFORE completed/skipped.
4. `apps/vscode/webview-ui/src/components/chat/ChatRow.tsx`
   Passes `isResultNotRecorded={message.resultNotRecorded === true}` to `CommandOutputRow` (`:913`).

## Operator-visible text and scope
- Text: **"No recorded result — outcome unknown"**, in the row's EXISTING status slot (visible text, not
  color-only). Scope: one persisted `say:"command"` history row whose occurrence has no attributable result.
- The stronger wording "No attributable result was recorded for this operation. Its effect cannot be determined."
  was condensed into the row's status slot while retaining the meaning (missing result, outcome unknown).

## Data / presentation separation (preserved invariants)
- `ClineMessage.text` is byte-identical to baseline in every case: the annotation is a separate boolean field, so
  the copyable command text (`CodeBlock source`), the serialized result, and the model/provider conversation are
  unaffected. Executed: T2/T8 assert `echo delta` and the exact code-block source.
- `commandCompleted`, `partial`, `commandExecutionDisposition`, row order, row kinds and the trailing
  `ask:"completion_result"` row are unchanged (executed T2/T8).
- Persisted transcript bytes are unchanged: `resultNotRecorded` and the wording appear nowhere on disk (executed
  T2/T8 host witness assertion on `persistedFileMessages`).
- Session status read (`getSessionStatus`) and `finalTurnCompleted` gating are unchanged; a `running` persisted
  status yields the same fact-limited marker as `completed` (executed T5).
- No new action: no retry/replay/resume/recover/approval/cancel affordance is created; existing control
  eligibility and handlers (including Start New Task via `BUTTON_CONFIGS.completion_result`) are untouched
  (executed T8 at the renderer; control config source-read, unmodified).
- No new row is emitted: the annotation is not counted as an additional result, tool invocation or terminal
  outcome (executed T2/T7/T8).
- No mutable globals, no permanent diagnostics, no React updater side effects were introduced.
- Live streaming presentation is untouched: the stamp is only reachable from the persisted-history projection
  (`sdkMessagesToClineMessages` → `flushUnmatchedToolUses`); the live translator does not call the flush.

## Explicit exclusions (with reason)
- Non-command `say:"tool"` rows: matched and unmatched occurrences project identically (input JSON only, no result
  surface) — an absent-vs-present distinction is not observable there; the marker is intentionally not stamped.
- MCP rows, completion rows, subagent rows: different representation/lifecycle, out of the selected route.
- `filterVisibleMessages` / `buttonConfig` behaviour: source-read (not modified, not executed here).
- Missing/corrupt AVAILABLE transcript file: the selected readback returns no occurrence rows, so no
  occurrence-specific annotation is invented (T6). A broader "evidence unavailable" banner was NOT added.

## Non-claims
- The annotation is an evidence-quality UX improvement. It adds no effect knowledge, no durable admission, no
  containment enforcement, no retry/replay/continue authority, and no automatic action of any kind.
