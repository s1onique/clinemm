# HOBA-01 — W2 executable RED and causal discriminator

Witness file: `apps/vscode/src/sdk/command-status-tool.terminal-await.hoba01.test.ts`
Run: `bun x vitest run src/sdk/command-status-tool.terminal-await.hoba01.test.ts` (from `apps/vscode`)

The witness uses the REAL `CommandJobManager` (real detached subprocess
lifecycle) and the REAL `createCommandStatusTool`. Only the model is scripted.
A test that merely mocked `command_status` was rejected as insufficient.

## Cardinality boundary

`waitInducedInferenceAdmissions` increments ONLY when the PREVIOUS invocation
resolved with a non-terminal (`running`) snapshot — i.e. at the same decision
point where the production tool result ends the tool phase and the runtime
would admit the next request.

**Observation-boundary correction (HOBA-01-C1):** the increment is performed by
the test-local driver immediately around its own `tool.execute()` call. It
therefore counts **scripted wait renewals at the command-tool boundary**. It
does **not** observe the production agent runtime's inference admission,
provider dispatch or logical budget authority, and those three boundaries are
recorded as `NOT_EXECUTED` in this evidence.

## RED-01 — incumbent amplification (reproduced)

```
HOBA01_RED_01 {"command_launch_count":1,"wait_tool_invocation_count":5,
               "scripted_wait_renewals":4,
               "command_terminal_result_observed":true}
```

Required incumbent witness satisfied:
`COMMAND_LAUNCH_COUNT=1`, `WAIT_TOOL_INVOCATION_COUNT=5 (>=2)`,
`SCRIPTED_WAIT_RENEWALS_INCUMBENT=4 (>=1)`,
`COMMAND_TERMINAL_RESULT_OBSERVED=true`.

Amplification is NOT caused by relaunching: exactly one command was launched.

## Causal discriminator (matched scenarios)

| Witness | Command behaviour | Wait behaviour | Observed |
| --- | --- | --- | --- |
| RED-01 | outlives several intervals | incumbent bounded wait | 5 invocations / 4 renewals |
| RED-02 | completes inside first interval | incumbent bounded wait | 1 invocation / 0 renewals |
| RED-03 | remains running | immediate status (`waitMs: 0`) | snapshot `state=running` in <1s, no suspension |
| RED-04 | cancelled during waiting | incumbent cancellation | authoritative `state="cancelled"`, no fabricated exit |

Holding command identity, provider script, task scope and configuration
constant, the only changed variable is the observation affordance, so the
renewals in RED-01 are attributable to wait expiry rather than to command
behaviour or cancellation.

## Frozen causal boundary

```
WAIT_TIMEOUT_IS_MODEL_VISIBLE=true
MODEL_VISIBLE_RUNNING_RESULT_RESUMES_CONTINUATION=true
RENEWAL_REQUIRES_NEW_INFERENCE=true
```

RED was established BEFORE any repair was written (`HALT_RED_NOT_REPRODUCED`
not triggered).

## Honest classification

This is `SYNTHETIC_REAL`, not LIVE. The scripted provider means this is NOT a
claim of autonomous model adherence; the operator live canary remains pending.
No genuine provider token usage was measured.
