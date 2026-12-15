# 02 — Incumbent background-job mechanisms (source-verified inventory)

Verified by reading the audited subject (`6b4aa5e5`) in this repository. Ledger
initiative names (DJO, TANC, BCB, BCTL, TODC, TCPUB, EAC, HOJO, HOBA, TCD01,
HCE-01, AOL01, LDC-01, AAW-01) are reconnaissance leads; only source-verified
presence is claimed, and live qualification only where a witness actually ran.

| Mechanism | Production owner | Source seam | Default | Effective | Existing witnesses | Live qualification |
|---|---|---|---|---|---|---|
| Execution lifecycle | `CommandJobManager` | `apps/vscode/src/sdk/command-job-manager.ts` (`start`/`status`/`awaitTerminal`/`MAX_STATUS_WAIT_MS`) | on | on | `command-job-manager.test.ts`, hoba01 | PASS |
| Host-owned terminal await (HOBA-01) | `createCommandStatusTool` + manager | `command-status-tool.ts` awaitTerminal branch (~L736-770) | on (explicit arg) | on | `command-status-tool.terminal-await.hoba01.test.ts` | PASS |
| Delegated bounded-wait authentication (A2) | `createCommandStatusTool` | `command-status-tool.ts` `delegatedWaitObservations` | on | on | `command-status-tool.delegated-wait-authentication.a2.test.ts` | PASS |
| Terminal inline conservation (A2W0W1) | tool + coordinator | `command-status-tool.ts` Path B/C drainage | on | on | `command-status-tool.terminal-inline-conservation.a2w0w1.test.ts` | PASS |
| Observation ownership + settlement | `BackgroundNotifyCoordinator` | `background-notify-coordinator.ts`: `notificationMarkers`, `heldTerminalResults`, `nonNotifyTerminalObservations`; read accessor `unconsumedOwnedTerminalJobIdsForOwner` L3655-3675 | on | on | `completion-drain-model-boundary.hce01-w5.green.test.ts`, `host-owned-terminal-settlement01.*` | PASS (batch drain) |
| Notification admission / coalescence decision (Elm) | `background-notify-authority-elm.ts` | coordinator decisions `containment_no_wake`/`held`/`no_marker` (L6390-6440) | present | gate at `SdkController.ts:2324` | coordinator + Elm suites | NOT_EXECUTED |
| Committed-observation coalescence (TANC) | `SdkController` + coordinator | `coalesceCommittedCanonicalObservations` (`SdkController.ts:2324`), deferred observation store | SDK OFF / dogfood ON (ledger lead; unchanged by this ACT) | repo default via resolver | deferred-coalescence suites | NOT_EXECUTED |
| Non-notify host-owned delivery (HOJO-01) | `composeHostOwnedJobObservationDelivery` | `host-owned-job-observation-delivery.ts` (claim `beforeModel`, settle `afterModel`) | composed with coordinator | on | `host-owned-job-observation01.hojo01-*` | NOT_EXECUTED |
| Completion barrier conjunct (BCB01/TCD01) | TWL consults host provider | `task-work-ledger/session-host.ts` L2468-2505, L2589-2614; wired `SdkController.ts:2344-2353` | on | on | `terminal-completion-drain01.tcd01.c24-c-bridge.test.ts` | BLOCKED_BY_EXISTING_DEFECT |
| Logical settlement | coordinator Path B/C + `settleDeliveredNonNotifyObservations` | `command-status-tool.ts` L394-430; delivery L323-327 | on | on | a2w0w1, hots01, hce01-w5 | PARTIAL |
| Continuation authority | agent runtime + TWL hold | `sdk/packages/agents` runtime; `taskWorkLedgerCompletionHold` (`session-host.ts:2517`) | on | on | `agent-runtime.completion-authority-composition.test.ts` | NOT_EXECUTED |
| Queue reconciliation | coordinator settlement + `discardQueuedWake` | `background-notify-coordinator.ts` | on | on | coordinator suites | NOT_EXECUTED |
| UI projection | tool-result projection | `CommandStatusOutput` for a background launch: invocation complete, job running | n/a | on | `vscode-run-commands-tool.background-state.test.ts` | STRUCTURAL only |
| Restoration / epoch fencing | not established here | — | — | — | EAC suites | NOT_EXECUTED |
