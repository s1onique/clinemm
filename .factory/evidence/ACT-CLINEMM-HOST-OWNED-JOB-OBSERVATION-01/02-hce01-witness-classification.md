# HOJO-01 §7 — HCE-01 batch-drain witness classification

ACT: `ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01`
Item: `hce01-compatibility`
ENTRY_HEAD: `4b2574273d482b2450929dc7bc8929b69289dfc1`
Date: 2026-08-12

## Method

Every HCE-01 / terminal-completion-drain witness was EXECUTED at the current
HEAD (with the HOJO production delta in place), and the failing contract was
independently attributed by STASHING the four HOJO production files and
re-running it — so a failure is classified by whether the repair caused it.

Executed set (7 files, 36 tests):

| File | Tests | Result |
| --- | --- | --- |
| `completion-drain-batch-drain01.hce01-w4-green.test.ts` | 8 | PASS |
| `completion-drain-batch-preference.hce01-w7.green.test.ts` | 2 | PASS |
| `completion-drain-discriminator01.hce01-w2.test.ts` | 4 | PASS |
| `completion-drain-model-boundary.hce01-w5.green.test.ts` | 6 | PASS |
| `completion-drain-owner-interrupt.hce01-w6.green.test.ts` | 2 | PASS |
| `completion-drain-scalability01.hce01-w1-red.test.ts` | 6 | PASS |
| `terminal-completion-drain01.tcd01.c24-c-bridge.test.ts` | 8 | 7 PASS, 1 FAIL (`TCD01-05`) |

Attribution: with the four HOJO production files stashed
(`background-notify-coordinator.ts`, `SdkController.ts`,
`sdk-session-config-builder.ts`, `vscode-run-commands-tool.ts`), `TCD01-05`
failed with the IDENTICAL assertion
(`expected '[TASK WORK LEDGER] Completion is HELD…' to contain 'cmd_tcd01_success'`).
`git diff --stat apps/vscode/src/sdk/task-work-ledger/session-host.ts` is EMPTY —
the failing renderer is untouched by this ACT. Therefore `TCD01-05` is a
PRE-EXISTING class-B mismatch, not a regression of the HOJO repair.

## Classification

### Class A — genuine invariants, PRESERVED (never weakened)

Every assertion in the six HCE-01 witnesses, and every class-A assertion in
`TCD01-05`:

- the completion hold EXISTS while owned observations are outstanding
  (`TCD01-05`, `TCD01-01`, `TCD01-02`);
- the hold is OWNER-SCOPED: the foreign job is never named or drained
  (`TCD01-05`, `W6` owner-change/interruption);
- the owned held set is EXACTLY the owned jobs, duplicate deliveries collapse
  (`TCD01-05`, `W4`);
- capacity is consumed by owned obligations only and is RECLAIMED on drain
  (`TCD01-05`, `W6`, `W1`);
- one batch `command_status({ allOutstanding: true })` settles N identities,
  one result per identity, with the failed/cancelled identity preserved at the
  model-visible boundary (`W1`, `W2`, `W4`, `W5`, `W7`);
- exactly ONE logical completion; the terminal ledger stays immutable
  (`TCD01-05`, `TCD01-06`, `TCD01-07`);
- explicit `command_status` remains a valid, independent inspection operation
  (`TCD01-03`).

All of these pass unchanged. No class-A assertion was removed, weakened or
skipped.

### Class B — historical "polling-only settlement" expectation, UPDATED

`TCD01-05` asserted that the multi-result hold prompt NAMES each held jobId
(`hold` contains `cmd_tcd01_success`, `cmd_tcd01_nonzero`,
`cmd_tcd01_duplicate`). That is not a conservation invariant: it encodes the
historical expectation that the only way a non-notify terminal fact can be
settled is the model polling ids that the prompt enumerated.

It is also already contrary to the INCUMBENT HCE-01/W7 repair, which
deliberately replaced the inline id list with ONE bounded batch directive
(`session-host.ts`: "PREFER the single bounded batch observation for a
MULTIPLE-result hold … We also stop enumerating every id inline: that inline
list was the tail that truncation cut off").

UPDATE APPLIED (only this contract, and only because replacement behaviour is
established by connected executable evidence):

```ts
expect(hold).toContain("Completion is HELD")
expect(hold).toContain("3 background")   // true outstanding COUNT, preserved
expect(hold).toContain("allOutstanding") // the incumbent batch directive
expect(hold).not.toContain(FOREIGN_JOB)  // class-A owner isolation, preserved
```

Class-A parts of the same test (owned-set equality, capacity reclaim, duplicate
collapse, single completion, foreign owner untouched) are untouched.

## Evidence that the replacement behaviour exists (required by the ACT)

- `apps/vscode/src/sdk/__tests__/host-owned-job-observation01.hojo01-principal-h1-red.c24-c-bridge.test.ts`
  — CONNECTED witness: real `AgentRuntime` + scripted model + real
  `createVscodeRunCommandsTool` + real `CommandJobManager` + real
  `BackgroundNotifyCoordinator`; both terminal facts (identities, exit codes,
  bounded output) reach the actual model request, ZERO model-originated
  `command_status` calls, obligations settle, completion admitted truthfully.
- HOJO Q2/Q3/Q5 witnesses: completion-first continuation carries the facts;
  conservation (concurrency, bounded retention, duplicates, explicit-inspection
  race, owner isolation, capacity pressure + credit reclamation); waiting and
  containment safety.

## Preserved explicit inspection

`command_status` remains an OPTIONAL inspection operation, including racing
automatic settlement: HOJO Q3-4 proves an explicit `{ allOutstanding: true }`
call wins the race, settles first, and the later automatic delivery claim is a
no-op (no double release).

## What was NOT done

- No assertion was removed merely because the implementation violated it.
- No class-A invariant was relaxed.
- The failing renderer (`task-work-ledger/session-host.ts`) was NOT modified.
- No baseline was refreshed.
