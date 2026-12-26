# W1 — R23 completeness probe and minimal guarded repair (foreground + managed terminal observation identity)

ACT: `ACT-CLINEMM-ESPC-03-C1-C8-COMPLETENESS-PROBE-AND-FINAL-QUALIFICATION-CLOSURE-01`

## Custody (ENTRY)

| Item | Value |
| --- | --- |
| Repository | `s1onique/clinemm` |
| Branch | `main` |
| Execution root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| ENTRY HEAD | `2ff966de1b20ed061e5c5c2ea5e18d2165e7ef8f` |
| ENTRY tree | `03ec79da575bcb4da5b7aa3cef816e24cfaab48f` |
| Custody | tracked/staged clean (`git status --short` empty); no MERGE_HEAD/REBASE/CHERRY_PICK/BISECT/REVERT; protected stash `SEP01-baseline-vscode` and 4 foreign prunable worktrees preserved |

ENTRY HEAD/tree equal the stated independent C7 review identity.

## Question

Does the production VS Code terminal-observation boundary admit a TRUSTED positive
observation identity for output the host ITSELF dropped or elided?

The identity is what the runtime's stagnation authority consumes as evidence of
novelty. A positive terminal exit (`exitCode: 0`) over PARTIAL delivered bytes is not a
COMPLETE delivered observation, so admitting an identity from it credits novelty to a
view the command never delivered in full.

## Real production seam exercised (no fabricated observation)

* producer: REAL `createShellTool` — REAL `isInspectionCommandInput` read-only
  classification and REAL observation-reporter admission;
* executor: REAL `executeForeground` (real buffered-line cap `MAX_UNRETRIEVED_LINES`,
  real `truncateCommandOutput`, real positive-terminal report) and REAL
  `createVscodeRunCommandsTool` in `backgroundExec` mode;
* consumer: REAL `readVerifiedObservationIdentities` (`sdk/packages/shared/src/agents/execution-stagnation.ts`);
* only injected double: the VS Code terminal process / `CommandJobManager.start` snapshot
  (the external process boundary — fixture input; the reporting and admission are REAL).

Same recognised inspection input for positive and partial cases: `grep -n x src/app.ts`.

### Test-infrastructure prerequisite (non-production)

`apps/vscode/src/test/cline-core-vitest-stub.ts` (the incumbent base-config `@cline/core`
alias) did not re-export the observation-fact channel, so under Vitest the REAL
executor's `readObservationFactReporter` was `undefined` and the real seam could not
execute at all (the command failed with `readObservationFactReporter is not a function`).
The incumbent re-export pattern was extended for `digestObservation`,
`OBSERVATION_REPORTER_METADATA_KEY`, `ObservationFactReporter`,
`readObservationFactReporter`, `reportObservation`, `withObservationReporter` from the
REAL SDK source. No behaviour was re-implemented.

## Executed RED (before any production repair)

Command:

```
cd apps/vscode
bun run test:vitest src/sdk/vscode-run-commands-tool.test.ts \
  src/sdk/vscode-run-commands-telemetry.test.ts -t "R23" --reporter=verbose
```

| Case | Observation | Result |
| --- | --- | --- |
| R23a foreground complete exit+0, two job occurrences | identity == `digestObservation("src/app.ts:1:x marks the spot")` for both; distinct job ids preserved; changed content distinguished | PASS |
| R23b foreground 10,001 lines, char cap 10,000,000, exit+0 | admitted identity `fa9ae48752b0a8f2f4b82f7c4dbb036d5efe77636b5df4f244440128b6b0fe27` expected `[]` | **RED** |
| R23c foreground 20 lines (below line cap), `maxOutputChars: 400`, exit+0 | admitted identity `8b29aef78c164c729158c73617fda81cd5cd3fc13f8985fa1d76732e93bd6df9` expected `[]` | **RED** |
| R23d managed fast path `outputTruncated: false` | 1 admitted identity | PASS |
| R23d managed fast path `outputTruncated: true`, `exited`, `exitCode: 0` | admitted identity `a54d5168cfb1adbd15ba4a71997cf0ce476f6be8ea8246573178a4c32e229a0f` expected `[]` | **RED** |

### Cause

* foreground report condition was only `foregroundTerminalState === "exited" && observedExitCode === 0`
  — `droppedLines > 0` and character elision were ignored;
* managed fast-path report condition was only `start.state === "exited" && start.exitCode === 0`
  — `start.outputTruncated` (the job manager's own authority) was ignored.

Both digested the PARTIAL delivered bytes and the producer admitted the fact because the
command was a recognised inspection and the executor resolved.

## Minimal repair (production delta: exactly one file)

`apps/vscode/src/sdk/vscode-run-commands-tool.ts`

1. foreground: `foregroundObservationComplete = droppedLines === 0 && output === bufferedOutput.trim()`;
   the report is admitted only when it holds. Both conjuncts are INCUMBENT host facts.
2. managed fast path: the report is admitted only when `start.outputTruncated !== true`.
   The guard gates ONLY the report — the positive terminal branch still returns
   `${combinedOutput}\n[command-job-id] ${start.jobId}`, so the delivered bytes, the exit
   classification, the job reference and the command's execution are unchanged.

Not changed: output/display bytes, job ids, exit/terminal status, classification policy,
trace-OFF semantics, approval/resource authority, hash of unseen bytes, no new state,
no new protocol.

## GREEN after repair

```
Test Files  2 passed (2)
Tests       77 passed (77)
```

All 12 R23 cases pass, including the 7 negative/conservation controls (R23e: non-zero exit,
terminal closed mid-command, non-inspection execution command on complete exit+0, cancelled
and non-zero managed snapshots, non-inspection managed command, repeat-occurrence fold
identity and exact job reference).

## Ablation (necessity)

With the two guard conjuncts ablated to `true` in the incumbent file, the targeted run
produced exactly:

```
Tests  3 failed | 9 passed | 65 skipped (77)
```

The three failures are exactly R23b, R23c and R23d-truncated. Restoring the committed
bytes restored `77 passed (77)`.

## Classification

`REAL_PRODUCTION_SEAM` (synthetic terminal-process fixture input only). Not LIVE.
