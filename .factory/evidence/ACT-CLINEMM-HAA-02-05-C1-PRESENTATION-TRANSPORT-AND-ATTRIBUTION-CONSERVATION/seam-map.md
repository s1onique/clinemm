# ACT-CLINEMM-HAA-02-05-C1 — Seam map (W1 transport T0–T4, W2 attribution)

Citations are repository-relative `path:lines` read at
`SUBJECT_HEAD fb73e8682d6d79865716c5d21647fbff4a550a10`
(= `ENTRY_HEAD 38fca852…` + this ACT's production/test commit).
Classes: **SELECTED / CONDITIONAL / ALTERNATE / TEST_ONLY / NOT_ESTABLISHED**.

## T0 — projection (source-established + executed)

| Fact | Source | Class |
| --- | --- | --- |
| Persisted-history projection | `apps/vscode/src/sdk/message-translator.ts:3423` `sdkMessagesToClineMessages` | SELECTED (executed) |
| Pending occurrence registry keyed by real occurrence identity | `message-translator.ts:3440`; populated at `:3966` | SELECTED (executed) |
| Display corpus materialised once | `message-translator.ts:3449` `displayMessages = projectSessionMessagesForDisplay(messages)` | SELECTED (executed) |
| Complete-transcript attributable-result set (C1 correction) | `message-translator.ts:3450-3458` `recordedResultIds` from `tool_result.tool_use_id` | SELECTED (executed) |
| Unmatched flush + annotation stamp | `message-translator.ts:3484-3495` (`:3488` `!recordedResultIds.has(toolUse.id)` guard) | SELECTED (executed) |
| Flush callers | `:3876` (error-role message), `:3887` (start of every assistant message), `:4100` (end of transcript) | SELECTED (executed via Y3) |
| Matched branch (result consumed, id deleted) | `:4034-4039` | SELECTED (executed Y1/Y5) |

## T1 — host publication (source-established + executed at the serialization boundary)

| Fact | Source | Class |
| --- | --- | --- |
| History rows into the task message state before publication | `apps/vscode/src/sdk/sdk-task-control-coordinator.ts:598` `getClineMessages` → `:602` `finalizeMessagesForSave` → `:608` `appendFreshResumeMessage` → `:616` `addMessages` | SELECTED (REAL_SOURCE) |
| `finalizeMessagesForSave` preserves extra row fields (spread) | `apps/vscode/src/sdk/sdk-message-coordinator.ts:113-138` `const updated = { ...msg }` | SELECTED (REAL_SOURCE) |
| Publication snapshot composition | `apps/vscode/src/core/controller/state/getStateToPostToWebview.ts:178` `clineMessages = [...task.messageStateHandler.getClineMessages()]`; returned at `:296` | SELECTED (REAL_SOURCE) |
| Serialization | `apps/vscode/src/core/controller/state/subscribeToState.ts:74` `stateJson = JSON.stringify(state)`; frame `{ stateJson }` at `:86-90` | SELECTED (executed) |
| Initial-state frame for a new subscription | `subscribeToState.ts:39-50` | SELECTED (executed) |

## T2 — transport contract (selected codec)

| Fact | Source | Class |
| --- | --- | --- |
| Selected host→webview frame | gRPC `State` message with a single opaque string field `stateJson` — `apps/vscode/proto/cline/state.proto:376`, generated `State.encode/decode` (`apps/vscode/src/shared/proto/cline/state.ts:6164`) | SELECTED (executed codec round-trip) |
| Webview ingress parse | `apps/vscode/webview-ui/src/context/ExtensionStateContext.tsx:624-626` `if (response.stateJson) JSON.parse(response.stateJson)` | SELECTED (executed) |
| Does the optional annotation survive? | YES — it is a JSON property of the state payload, carried verbatim through the string field | SELECTED (executed X1–X4) |
| Any validation/whitelist that drops it? | NONE on the selected state route: no proto field mapping touches the payload; the only field-level converter for `ClineMessage` is the LIVE partial-message route (`apps/vscode/src/sdk/webview-grpc-bridge.ts:95/157` → `convertClineMessageToProto`), which enumerates fields and does NOT carry `resultNotRecorded` | SELECTED (source + executed X4b) |
| Compatibility for older/missing fields | ABSENT property ⇒ `message.resultNotRecorded === true` is `false` (`ChatRow.tsx:914`), i.e. unclassified | SELECTED (executed X3) |
| ALTERNATE (NOT the historical route) | Live partial-message stream `sendPartialMessageEvent` with proto `ClineMessage` (`ui.proto:206`) is used for LIVE streaming rows only; the marker is never stamped on a live row | ALTERNATE (source) |

## T3 — UI ingress and selection

| Fact | Source | Class |
| --- | --- | --- |
| Committed webview state | `ExtensionStateContext.tsx:688+` functional updater → convergent replica → `clineMessages` | SELECTED (executed) |
| Row consumption | `webview-ui/src/components/chat/ChatView.tsx:57` (`clineMessages: messages`) | SELECTED (REAL_SOURCE) |
| Row selection/props | `webview-ui/src/components/chat/ChatRow.tsx:904-922` `case "command"` → `CommandOutputRow` with `:914` `isResultNotRecorded={message.resultNotRecorded === true}` | SELECTED (executed at the real component) |
| Status slot | `webview-ui/src/components/chat/CommandOutputRow.tsx:407` `CommandStatusMap.resultNotRecorded = "No recorded result — outcome unknown"`; precedence resolution at `:480` | SELECTED (executed) |

## T4 — scope classification

| Fact | Source | Class |
| --- | --- | --- |
| The field is an INTERNAL presentation property of the TypeScript `ClineMessage` shared by extension and webview | `apps/vscode/src/shared/ExtensionMessage.ts:1899` (`resultNotRecorded?: boolean`) | SELECTED (REAL_SOURCE) |
| It is NOT a public protocol field | `proto/cline/ui.proto` `message ClineMessage` has no such field; `proto/cline/state.proto` has no such field; the proto converter does not mention it | SELECTED (executed X4b) |
| It is NOT persisted | persisted transcript is the SDK `messages.json`; this ACT re-observed the persisted transcript containing only `tool_use`/`tool_result` (no marker key) and the parent asserted absence in the persisted bytes | SELECTED (executed parent + re-observed Y3) |
| It is NOT sent to a model/provider, nor used for command arguments/approval/completion/accounting | provider conversation is the SDK message array; the field is read by exactly ONE expression (`ChatRow.tsx:914`) | SELECTED (REAL_SOURCE) |
| It DOES cross a host–webview transport | inside the opaque `stateJson` JSON payload of the gRPC `State` frame | SELECTED (executed) |
| No consumer derives an action from it | executed: no retry/replay/resume/recover/start-new-task/cancel affordance rendered (X4) | SELECTED (executed) |

## W2 — attribution window and supported transcript scope

| Fact | Source | Class |
| --- | --- | --- |
| Pending window opens when an assistant `tool_use` block is replayed | `message-translator.ts:3966` `pendingToolUses.set(block.id, block)` | SELECTED |
| Window closes (matched) when a `tool_result` with that `tool_use_id` is replayed | `:4034-4039` (`:4039` delete) | SELECTED |
| Window closes (flushed) at: error-role message `:3876`; START of EVERY assistant message `:3887`; end of transcript `:4100` | as cited | SELECTED (executed Y3) |
| Consequently an occurrence can be flushed BEFORE a later record of the SAME transcript | executed Y3: `assistant(tool_use)` → `assistant(text)` → `user(tool_result)` | SELECTED (executed) |
| Is that record admissible under the selected persisted contract? | WRITER acceptance: `FileSessionService.persistSessionMessages` writes the array as supplied and the reader returns it (observed on disk in Y3). LIVE producer reachability of an assistant message between a tool_use and its result is NOT ESTABLISHED by this ACT | SELECTED (writer) / NOT_ESTABLISHED (live producer) |
| Attribution across the boundary | by real occurrence identity `tool_result.tool_use_id`, never by command text, row order or timestamp | SELECTED (executed Y4) |
| Strongest truthful scope of the wording | "No recorded result — outcome unknown" now means: NO `tool_result` attributable to this exact occurrence identity exists anywhere in the AVAILABLE selected transcript (the array handed to the projection) | SELECTED (executed Y2/Y3/Y4) |
| Bound of that scope | a result recorded outside the available transcript (not handed to the projection) is still not observable; absence there remains unobserved | NOT_ESTABLISHED (honest bound) |

## Conservation (source-read vs executed)
- `ask:"completion_result"` row emission unchanged (`message-translator.ts:4093-4099`);
  executed X4 asserts it exists once and carries no marker.
- `CommandOutputRow` precedence unchanged (rejected → live terminal projection →
  backgrounded → executing → pending → resultNotRecorded → completed → skipped).
  X1/X2/X3 execute the rendered status text for the selected cases only; the other
  precedence branches are inherited parent qualification + REAL_SOURCE.
- Start New Task / `buttonConfig` / status read: NOT executed by this ACT (inherited
  parent source-read scope).
