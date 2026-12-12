# ACT-CLINEMM-ASYNC-COMMAND-AFFORDANCE-01 (ACA-01)

## 00 — Source-bound result contract

**Mode:** BOUNDED_MODEL_FACING_IMPLEMENTATION
**Short ID:** ACA-01
**ENTRY_HEAD:** `309086b52a4b0c7f78598ccb918625875a096a8a`
**REFERENCE_SUBJECT:** `5e1788c68f76affd966c8088ba367dc7cfc93fcf` (EAW-01-C1 engineering anchor)

---

## 1. Repository identity (W0.1)

```text
REPOSITORY=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth
BRANCH=main
ENTRY_HEAD=309086b52a4b0c7f78598ccb918625875a096a8a
WORKTREE_STATUS=CLEAN (git status --short empty at entry)
PROTECTED_STASHES=PRESERVED (stash@{0}: "On main: SEP01-baseline-vscode" — never popped, applied or mutated)
REFERENCE_SUBJECT_RELATIONSHIP=CLEAN DESCENDANT (5e1788c6 is 3 commits behind ENTRY_HEAD;
  git merge-base --is-ancestor 5e1788c6 HEAD => FALSE, i.e. HEAD is a descendant that does
  not contain 5e1788c6 as an ancestor — the intervening commits are the independent
  workstreams EQI-01, EQI-02 and EQI-02-C1, which do not touch the ACA-01 production seam)
```

The three intervening commits are the independent qualification-authority workstreams:

```text
309086b52  ACT-CLINEMM-ASYNC-COMMAND-CONTINUATION-RECON-01-CORRECTION-01 (EAW-01-C1)
1ef6d7a02  ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01-CORRECTION-01 (EQI-02-C1)
97f6c2826  ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01 (EQI-02)
```

None of them modify the ACA-01 production seam
(`apps/vscode/src/sdk/vscode-run-commands-tool.ts`,
`sdk/packages/core/src/extensions/tools/definitions.ts`), so the load-bearing
predecessor findings remain valid against this entry head.

No `HALT_UNEXPECTED_TRACKED_DIRT` condition applies.

## 2. The actual model-facing result carrier (W0.2 / W0.3)

### 2.1 The carrier

The `run_commands` tool's background path produces the running result in
`apps/vscode/src/sdk/vscode-run-commands-tool.ts` (entry `:2468-2476`):

```ts
const runningPayload = {
    status: "running" as const,
    jobId: start.jobId,
    elapsedMs: start.elapsedMs,
    deadlineRemainingMs: start.deadlineRemainingMs,
    outputTruncated: start.outputTruncated,
    stdout: start.stdout,
}
return JSON.stringify(runningPayload)
```

The result reaches the model as **one JSON string**. The call chain is:

```text
COMMAND_JOB_RESULT (CommandJobManager.start -> StartResult)
    -> RUN_COMMANDS_RESULT_PROJECTION (runningPayload in vscode-run-commands-tool.ts)
    -> MODEL_FACING_TOOL_RESULT (JSON.stringify(runningPayload))
    -> PROVIDER_REQUEST_CONTENT (the tool-result content block the model receives)
```

### 2.2 Compatibility consumers (the binding constraint)

The **complete** result string is parsed with `JSON.parse` by incumbent consumers:

| Consumer | Site | Consequence |
|---|---|---|
| `run-commands-nonterminal-classification01.rcnc01.test.ts` | `:190` `JSON.parse(first?.result ?? "{}")` | the whole string must remain one JSON object |
| `run-commands-nonterminal-original-tool-result-discriminator01.rcnc02.test.ts` | `:322` `JSON.parse(arr[0]?.result ?? "{}")` + byte-equivalent `SCREENSHOT_ENVELOPE_KEYS` assertion | existing keys must keep their names, types and values |

Therefore:

- prose **cannot** be appended outside the JSON;
- a new key may be **added** (it does not break `JSON.parse` and does not
  change any incumbent key), but no incumbent key may be renamed, removed or
  re-typed;
- no new JSON property may be introduced "merely because it is convenient" —
  the added key must carry the load-bearing affordance.

### 2.3 The other model-facing surfaces inspected

| Surface | Site | Finding |
|---|---|---|
| `command_status` result | `apps/vscode/src/sdk/command-status-tool.ts:33-120` | a **structured** `CommandStatusOutput` object with existing host-generated fields (`notification:"pending"`, `observation`, `allOutstanding`, `results`) — the incumbent convention for host-generated structured facts |
| `command_status` description | `command-status-tool.ts:272-289` | already truthfully explains bounded waiting, that a wait may return `running`, and the `notifyOnCompletion` / `notification=pending` contract → **W2.3 COMMAND_STATUS_CHANGE_REQUIRED=NO** |
| `run_commands` description | `sdk/packages/core/src/extensions/tools/definitions.ts:807-856` (`buildRunCommandsDescription`), shared constant `RUN_COMMANDS_SHARED_INSTRUCTIONS` at `:773-784` | the narrowest incumbent model-facing command surface — the placement for the W2.4 external-condition instruction |
| terminal result | `vscode-run-commands-tool.ts:2526-2560` | success returns bare stdout + `"\n[command-job-id] <jobId>"`; failure/deadline/cancelled take the incumbent `CommandExitError` path. **Terminal results must not receive running-job guidance** (ACA §4.5) |

### 2.4 Notification-variant authority

```text
notifyRequested = context.metadata?.notifyOnCompletion === true   (vscode-run-commands-tool.ts:1261)
fail-closed admission when a notify-enabled launch lacks BCB authority (:1270-1281)
notifyOwned = coordinator.hasActiveNotify(jobId)                    (command-status-tool.ts:491-492)
notification:"pending" is carried ONLY from that authority            (command-status-tool.ts)
```

The ordinary (fire-and-forget) running path has **no** notification authority,
so the ACA-01 guidance must not claim a pending completion notification for it.

## 3. Frozen technical facts reconciled against current source

```text
DEFAULT_WAIT_BUDGET_MS=15000        command-job-manager.ts:1108   (entry)
MAX_STATUS_WAIT_MS=30000            command-job-manager.ts:1138   (entry)
DEFAULT_EXECUTION_DEADLINE_MS=600000 command-job-manager.ts (imported at vscode-run-commands-tool.ts:53)
```

All three are **unchanged** by ACA-01. The recommended bounded wait reuses
`MAX_STATUS_WAIT_MS` — the same constant `command_status` clamps to
(`command-status-tool.ts:376`, `command-job-manager.ts:3587`) — so ACA-01
introduces **no second timeout authority** (ACA §I3).

## 4. Selected implementation shape

The smallest compatible change, per the ACT's preference for ONE local
production change over multiple instruction layers:

1. **The running result itself** carries the await affordance, so the pointer
   arrives exactly when the model receives the outstanding job identity
   (ACA §4.1). This is the load-bearing change.
2. **The `run_commands` description** gains ONE sentence about external
   conditions (ACA §4.6), because the running-result affordance alone cannot
   address the "repeated successful short queries" pattern.

`command_status` is **unchanged**: its incumbent description and its
bounded-wait semantics are already truthful.

## 5. Scope conservation

Nothing in the diff touches the command manager, the coordinator, job
identity, ownership, deadlines, cancellation, the terminal receipt
lifecycle, notification arbitration, the observation-eligibility rule, loop
adjudication, stagnation thresholds, recovery accounting, TWL admission, or
completion authority. See `01-red-green-and-conservation.md` for the
executed conservation matrix.
