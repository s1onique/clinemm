# ACT-CLINEMM-OPD-01-C8-ERROR-TERMINAL-LIFECYCLE-RECON-01 — W0 INCIDENT ENVELOPE + W1 BOUNDARY MAP

Status: bounded incident investigation / RED reproduction only. No production repair.

## W0 — custody

- ACTUAL_REPOSITORY_ROOT: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
  (the ACT's expected path `.../clinemm` is a SIBLING clone whose HEAD is the
  recon-hint commit `5ce9e3bb952caee12b673f77bc5d19e222beb541`; that commit IS an
  ancestor of this working repository's HEAD — verified with
  `git merge-base --is-ancestor`).
- ENTRY_HEAD: `be2a21334eb325578427774eeccce516e8181839`
- ENTRY_TREE: `1a5e08e9d77bba3d8ed518d8cc903ae9db82e496`
- branch: `main`; `git status --short` EMPTY at admission (clean).
- protected stash preserved untouched: `stash@{0}` "On main: SEP01-baseline-vscode".
- 4 prunable foreign worktrees under `/private/tmp/*` left untouched.
- no active incompatible Git operation observed.

## W0 — incident evidence (read-only, bytes unchanged)

Original incident session/run (LIVE observations from local persisted data):

| Field | Value |
| --- | --- |
| Session | `1798024910265_094ti` |
| Session start | 2026-12-23T11:21:51.386Z |
| Source / pid | vscode / 99133 |
| Provider / model | openai-compatible / deepseek-v4.1-flash |
| cwd / workspace_root | `/Volumes/.../clinemm` |
| Extension version | `4.1.26-a558ba9bd` |
| Checkpoint ref | `5ce9e3bb952caee12b673f77bc5d19e222beb541` |
| Run id | `run_IGj_hbZF` |
| last provider request | iteration 28, attempt 1 |
| persisted status | `running` (exit_code null) |

Work-ledger at FIRST inspection: revision 34, status in_progress, 0/3 items
settled, `terminalReason=null`. The ledger file NOW reads revision **68**,
`status={kind: initialized}`, `terminalReason=null`, 3 items still
outstanding — because the task was RESUMED at 11:44:11Z ("askResponse:
Resuming task ...", "[TWL] resume established a new execution activation ...
committedRevision=34"). Original incident state and later mutable state are
distinct and must not be conflated.

### Log chronology (source: `user-data/logs/20261223T132003/window1/exthost/
output_logging_20261223T132004/1-Cline.log`, lines 34584-34596)

| UTC | Event |
| --- | --- |
| 11:23:12.425Z | `Session status: pending` (+ `session_snapshot` unhandled) |
| 11:23:12.431Z | `Composition reformulation short-circuit for tool=run_commands` |
| 11:23:12.439Z | `Auto-approving tool execution: tool=run_commands` |
| 11:23:12.445Z | `Executing command in backgroundExec mode` |
| 11:23:12.506Z | `task.terminal_execution {success:true, exitCode:0}` |
| **11:23:12.606Z** | **`LOG Agent loop caught error`** |
| **11:23:12.635Z** | **`WARN stale/unidentified terminal rejected at the admission boundary before translation; preserving current lifecycle (C8 admission atomicity)`** |
| 11:23:12.681Z | `Session status: idle` |
| 11:23:12.681Z | `[VscodeSessionHost] send() completed` |
| 11:23:12.681Z | `[SdkController] Agent turn completed for session: 1798024910265_094ti` |
| 11:36:48.690Z | `[TEL02] manual incident capture: partial_capture` |

DECISIVE NUANCE: an `idle` session status **was** published by MessageTranslator
at 11:23:12.681Z and `Agent turn completed` was logged the same millisecond.
The discrepancy is therefore NOT a wholly missing idle publication at the
MessageTranslator layer.

The incident ZIP `clinemm-incident-manual-incident-my02553s-1-wkq9r1.zip` was
NOT located on disk (the only trace is the `partial_capture` log line). Treated
as UNAVAILABLE.

## W1 — boundary table

| # | Boundary | Source | Identity in | Classification | Identity out | Verdict | Writer authority | Observable |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| B1 | tool batch | agent-runtime `executeToolCalls` | n/a | mixed success + policy-rejected | 32 results paired | n/a | runtime | persisted results |
| B2 | runtime catch | `agent-runtime.ts` ~7565-7692 | thrown error | controlled stop/abort vs failure | `result.runId = state.runId ?? createUID("run")` (7625); `run-finished` (7683) or `run-failed` (7676) | n/a | runtime | `Agent loop caught error` |
| B3 | runtime->legacy adapter | `runtime-event-adapter.ts` | `run-finished.result.runId` | terminal translation | legacy `done.runId` ONLY if non-empty string (487-525); `run-failed` -> legacy `error` (272-281) | n/a | core adapter | legacy `done` |
| B4 | coordinator C8 admission | `sdk-session-event-coordinator.ts` 5755-5762 | `done.runId` vs `acceptedOwnerRunId` (bound from `iteration_start.runId`, 5753-5754) | terminal admission | strict no-op `return` on reject | REJECTED in incident | C8 | warning + unchanged lifecycle |
| B5 | SDK/host settlement | `send()`/turn-complete | session turn end | settlement | phase/publication | admitted path NOT reached for the rejected terminal | coordinator writers | `Agent turn completed` |
| B6 | projection/UI | `postStateToWebview` -> webview | projection | receipt/commit | React commit | NOT OBSERVED from trace | webview | `Working` + Cancel |

`isTerminalOccurrenceAuthorized` (1327-1344): TRUE when
`getTurnPhase()==="idle"`; when an accepted owner is bound requires
`occurrence !== undefined && occurrence === acceptedOwnerRunId`; when a
supersession is pending returns FALSE; else legacy-compatible TRUE.
`terminalEventOccurrence` (1351-1357) reads `runId` ONLY off the terminal
`done` event itself -> undefined when absent (missing provenance is not
lifecycle authority).

### Competing hypotheses after W1

1. The host ABORT settlement (`completeAbortedInteractiveTurn`,
   `local-runtime-host.ts:3990`) dispatches legacy `done` reason `aborted` with
   **no** `runId` -> C8 rejects an unidentified terminal that IS the current
   owner's.
2. The runtime catch path emitted `run-finished` WITH `runId` (admitted) and
   the rejected terminal was a genuinely foreign/stale/duplicate -> C8 correct,
   missing settlement elsewhere.
3. C8 correctly rejected an unrelated terminal while the authoritative
   settlement signal was lost/never published downstream.
4. Authoritative phase published correctly but presentation remained stale
   (React commit not observable from this trace).

Hypothesis 1 is the only one with a structural identity-loss seam discovered.
Hypotheses 2/3/4 need the missing per-event payload capture.

