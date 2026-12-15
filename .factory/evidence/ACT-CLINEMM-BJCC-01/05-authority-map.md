# 05 — Production authority map (audited subject `6b4aa5e5`)

Every location below was read in this ACT. Paths are repository-relative to
`/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`.

| Concern | Authoritative owner | Production file · function | State representation | Transition boundary | Readers | Gate | Tests | Observable evidence |
|---|---|---|---|---|---|---|---|---|
| Execution lifecycle | `CommandJobManager` | `apps/vscode/src/sdk/command-job-manager.ts` · `start`, `status`, `awaitTerminal`, `MAX_STATUS_WAIT_MS` | per-job record + exit-transition promise | process exit / cancellation / deadline | tool layer, coordinator | none | `command-job-manager.test.ts` | terminal snapshot, `exitCode`, `signal` |
| Terminal result storage | manager terminal snapshot + compact receipt | `command-job-manager.ts`; receipt retention via `retainNonNotifyTerminalOutput` | retained output tail + receipt | terminalization; capacity reclaim | tool layer | none | hoba01, a2w0w1 | `observation: "evicted_receipt" \| "capacity_drop"` |
| Observation ownership | `BackgroundNotifyCoordinator` | `apps/vscode/src/sdk/background-notify-coordinator.ts` · `notificationMarkers`, `heldTerminalResults`, `nonNotifyTerminalObservations`, accessor `unconsumedOwnedTerminalJobIdsForOwner` (L3655-3675) | **three** mutable collections + owner key | terminal publication → marker/held/non-notify record; settlement on observation | tool layer, TWL hold, BCB conjunct | none | hce01-w5, hots01 | returned identity lists |
| Explicit await | `createCommandStatusTool` | `apps/vscode/src/sdk/command-status-tool.ts` · `awaitTerminal` branch (~L736-770) → `manager.awaitTerminal` | delegated-wait observation store | invocation admission → terminal transition or refusal | runtime tool layer | explicit argument | hoba01 | one invocation, no `running` re-wake |
| Notification scheduling | coordinator + Elm decision authority | `background-notify-authority-elm.ts`; coordinator `containment_no_wake`/`held`/`no_marker` (L6390-6440) | markers, reserved markers, held queue | terminal publication → admit/reserve/hold | coordinator, delivery hook | coalescence gate | coordinator/Elm suites | enqueue + decision record |
| Provider handoff | `composeHostOwnedJobObservationDelivery` (non-notify) / wake prompt (notify) | `apps/vscode/src/sdk/host-owned-job-observation-delivery.ts` · `beforeModel` claim, `afterModel` settle | pending claim keyed by attempt/session/task | request construction → dispatch → acknowledgement | agent runtime | coordinator presence | hojo01 suites | appended user message, settlement call |
| Logical settlement | coordinator Path B (`resolveObligation`) / Path C (`consumeNonNotifyTerminalObservation`) / `settleDeliveredNonNotifyObservations` | `command-status-tool.ts` L394-430; delivery L323-327 | per-collection deletion | observation of a terminal snapshot | tool layer, delivery hook | none | a2w0w1, hots01 | identity absent from next `unconsumed…` read |
| Continuation authority | agent runtime turn machinery; TWL hold refuses completion | `sdk/packages/agents` runtime; `task-work-ledger/session-host.ts` · `taskWorkLedgerCompletionHold` (L2517), `evaluateTaskWorkLedgerCompletionHold` (L2531) | ledger + provider registration | completion attempt → hold or release | submit/completion path | TWL attached | `agent-runtime.completion-authority-composition.test.ts` | hold text |
| Completion barrier | TWL terminal short-circuit consulting the host | `session-host.ts` L2468-2505 (`setOutstandingTerminalObservationProvider`, `ownedOutstandingTerminalObservations`), L2589-2614; wired `SdkController.ts:2344-2353` | registered provider closure | terminal ledger + outstanding set → hold | completion path | coordinator presence | tcd01 c24-c-bridge | "* background terminal results have not been observed yet" |
| Queue reconciliation | coordinator settlement + `discardQueuedWake` | `background-notify-coordinator.ts` | queue entries, reserved markers | wake superseded by Path B; settlement | delivery hook | none | coordinator suites | queue shrinkage |
| UI projection | tool-result projection | `command-status-tool.ts` background launch result `{status:"running", jobId, await:{...}}` | projection only | invocation completion | webview | none | `vscode-run-commands-tool.background-state.test.ts` | card label vs payload state |
| Restoration | not established | — | — | — | — | — | EAC suites (not run) | NOT_EXECUTED |

## Load-bearing finding of the map

`unconsumedOwnedTerminalJobIdsForOwner` is the **single** read authority used by
**both** the batch drain identity source (`command-status-tool.ts:555`) and the
TWL completion hold (`session-host.ts:2352`). A terminal observation therefore
cannot "satisfy" the hold by returning a terminal payload alone: the identity
must leave that accessor. The accessor reads three separate collections and
concatenates them **without de-duplication**, so the invariant
"one logical observation ↔ one live entry" is not structurally guaranteed.

`ownedOutstandingTerminalObservations` also answers **empty** on any provider
failure (`session-host.ts:2501-2504`) — a fail-open for a *barrier*.
