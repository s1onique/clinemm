# ACT-CLINEMM-HAA-02-05 — Seam map (W1, U1–U5)

Citations are repository-relative `path:lines` read at `SUBJECT_HEAD 6e3c341b0f0f1eb3b3ac69c18e02bf6f7c3e123b`
(= `ENTRY_HEAD 5dbde20dba1745bf0143f5eebff046fa8d57ec82` + this ACT's production/test commit).
Classes: **SELECTED / CONDITIONAL / ALTERNATE / TEST_ONLY / NOT_ESTABLISHED**.

## U1 — persisted occurrence: where a call is matched to a result

| Fact | Source | Class |
| --- | --- | --- |
| Pending occurrence registry keyed by REAL occurrence identity (`tool_use.id`) | `apps/vscode/src/sdk/message-translator.ts:3440`; populated at `:3918` | SELECTED (REAL_SOURCE) |
| Matching by real occurrence linkage | `message-translator.ts:3986-3991` `pendingToolUses.get(block.tool_use_id)` → `delete(block.tool_use_id)` | SELECTED (REAL_SOURCE) |
| Matched finalization carries the recorded result | `message-translator.ts:4003-4009` → `finalizePersistedToolUse(...)`; command branch `text: outputStr ? \`${commandText}\nOutput:\n${outputStr}\` : commandText` (`:2555`), `commandCompleted: !isBackgroundedEnvelope` (`:2564`) | SELECTED (REAL_SOURCE) |
| Missing result (unmatched occurrence) | `message-translator.ts:3454-3470` `flushUnmatchedToolUses()` → `finalizePersistedToolUse(toolUse, state)` with no `output`/`isError`; called at `:3879`, `:3890`, `:4085` | SELECTED (executed T2/T7) |
| Observed EMPTY result vs absent result | empty `tool_result.content` takes the MATCHED branch (`outputStr === ""` → `text = commandText`); the unmatched occurrence takes the flush branch. Text is identical; presence/absence is decided only by the `tool_use_id` match | SELECTED (executed T2 vs T3) |
| Reported error | matched branch with `is_error: true` → `outputStr = \`Error: ${event.error}\`` (`message-translator.ts:2504`) | SELECTED (executed T4) |
| Unavailable record | unknown session → no transcript rows, only the trailing `ask:"completion_result"` row; no occurrence exists to annotate | SELECTED (executed T6) |

## U2 — history projection: last safe read-only boundary

**Selected boundary = `flushUnmatchedToolUses()` in `apps/vscode/src/sdk/message-translator.ts:3454-3470`.**

- It is the LAST read-only point where presence/absence of an attributable result is positively established
  (real `tool_use_id` linkage) and still available.
- Evidence lost after this boundary (unchanged): `toolCallId`/`tool_use_id`, structured `is_error`,
  admission/invocation facts (never persisted). `ClineMessage` carries no occurrence id.
- Consumer entry: `SdkTaskHistory.getClineMessages` (`apps/vscode/src/sdk/sdk-task-history.ts:614-649`) →
  `sdkMessagesToClineMessages` (`message-translator.ts:3409+`); status read separately by
  `getSessionStatus` (`sdk-task-history.ts:685-691`).
- Status-driven projection effect unchanged: `finalTurnCompleted: sdkRecord?.status === "completed"`
  (`sdk-task-history.ts:640`) only gates the completion retag (`message-translator.ts:4033-4034`); the trailing
  `ask:"completion_result"` row is still emitted whenever no error row was recorded (`:4043-4050`).
- This ACT adds exactly ONE presentation-only boolean, `ClineMessage.resultNotRecorded`
  (`apps/vscode/src/shared/ExtensionMessage.ts`, declared after `supersededCompletionReport`), stamped only by
  that flush on emitted `say:"command"` rows. It is not persisted, not sent to the model, not part of
  `messages.json`, and not consumed by any control.

## U3 — actual renderer

| Fact | Source | Class |
| --- | --- | --- |
| Row mount | `apps/vscode/webview-ui/src/components/chat/ChatRow.tsx:904-922` (`case command` → `<CommandOutputRow …/>`) | SELECTED (executed) |
| Actual status slot | `CommandOutputRow.tsx:270-278` status pill; vocabulary `CommandStatusMap` (`:352-410`) | SELECTED (executed) |
| New status entry | `CommandStatusMap.resultNotRecorded = "No recorded result — outcome unknown"` (`CommandOutputRow.tsx:401-406`) | SELECTED (executed) |
| Precedence | `getCommandStatusText` (`CommandOutputRow.tsx:423-485`): rejected → live terminal projection → backgrounded → executing → pending → **resultNotRecorded** → completed → skipped. Live/pending/backgrounded states keep their own truthful presentation | SELECTED (executed T5) |
| Input / output separation | `CommandOutputRow.splitMessage` splits `message.text` on `COMMAND_OUTPUT_STRING`; copyable command = `CodeBlock` `source=\`\`\`shell\n${command}\n\`\`\``. The annotation is NOT in `text`, so copied/displayed command text is byte-identical to baseline | SELECTED (executed T2/T8) |
| Output section | rendered only when `output.length > 0` (`CommandOutputRow.tsx:315-323`) | SELECTED (executed T2: exactly one code block) |
| Accessibility scope | plain visible text in the existing status span (not color-only). Observation scope is rendered DOM text only — NOT a visual or screen-reader audit | SELECTED (executed, limited scope) |

## U4 — lifecycle context (active/pending vs historical)

| Fact | Source | Class |
| --- | --- | --- |
| Live streaming command row | `message-translator.ts:2104-2118`: `partial: true`, `text: \`${commandText}\n${COMMAND_OUTPUT_STRING}\``, no `resultNotRecorded` | SELECTED (executed T5 at renderer: pill "Pending", no unknown-outcome text) |
| Historical pending/executing predicates | `ChatRow.tsx:337-340` `isCommandExecuting` / `isCommandPending` (require `!message.commandCompleted`, `isLast`) | SELECTED (REAL_SOURCE) |
| Persisted status as activity signal | `sdk-task-history.ts:626-641` invariant comment: at rest, `idle`/`running`/`pending` mean the process died without recording an outcome; a missing record is likewise an unknown outcome | SELECTED (REAL_SOURCE) |
| Consequence | history cannot confirm live work; the marker is identical for `completed` and `running` persisted status (executed T5 host witness) and states only the evidence fact, never a terminal failure | SELECTED (executed T5) |
| Not observable here | whether the tool was admitted/invoked, and whether any external effect occurred | NOT_ESTABLISHED |

## U5 — control separation

| Fact | Source | Class |
| --- | --- | --- |
| `ask:"completion_result"` row | emitted whenever `!state.wasErrorSeen()` (`message-translator.ts:4081-4088`), unchanged; filtered from rendered rows (`webview-ui/src/components/chat/chat-view/utils/messageUtils.ts:123-130`, source-read only) | SELECTED (row presence executed in T8 host witness; filter source-read) |
| Start New Task | `webview-ui/src/components/chat/chat-view/shared/buttonConfig.ts` `BUTTON_CONFIGS.completion_result = { primaryText: "Start New Task", primaryAction: "new_task" }` — depends on the ask row/phase, NOT on `resultNotRecorded`; unmodified | SELECTED (REAL_SOURCE; not executed, not modified) |
| Resume vs Start New Task on reopen | `apps/vscode/src/sdk/sdk-task-control-coordinator.ts` uses `getSessionStatus` — unchanged | SELECTED (REAL_SOURCE) |
| New actions | NONE. The field is read by exactly one expression: `ChatRow.tsx:913` `isResultNotRecorded={message.resultNotRecorded === true}`, consumed only by `getCommandStatusText` | SELECTED (executed T8: no retry/replay/resume/recover button; cancel affordance unchanged) |
| Annotation counted as result/invocation? | No: same row count, same row kinds, no added row | SELECTED (executed T2/T8 host witness) |

## Scope exclusions (justified)
- `say:"tool"` (non-command tools): the projected row carries only its input JSON — matched and unmatched occurrences
  project identically and there is no result surface on that row (`message-translator.ts:2660-2685`). No
  absent-vs-present distinction is observable there, so the marker is intentionally NOT stamped on it.
- MCP (`use_mcp_server` / `mcp_server_response`), completion tools (`completion_result`), subagent rows: different
  representation and lifecycle; outside the selected historical command-row route.
- Live streaming presentation is untouched (the flush is only reached from the persisted-history projection
  `sdkMessagesToClineMessages`).

