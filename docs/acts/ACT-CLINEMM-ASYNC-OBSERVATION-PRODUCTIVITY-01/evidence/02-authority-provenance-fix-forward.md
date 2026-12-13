# AOP-01 — W0–W3 authority-provenance and evidence-conservation fix-forward

ACT: `ACT-CLINEMM-ASYNC-OBSERVATION-PRODUCTIVITY-01`
Reference subject (base): `3bc35599aa3581063a93a5831a18e4ac8b7a01a5`
Evidence class: **SYNTHETIC_REAL_PRODUCTION_SEAM** — the model is a deterministic scripted
double, the tools return the REAL production result shapes, and the classifiers, the fold, the
accounting and the decision history under assertion are the REAL production implementation. This is
not a live operator reproduction and no provider request is claimed.

## W0 — the waiting contract is bounded to its actual callers

`AgentRuntime.classifyToolCallProductivity` (`sdk/packages/agents/src/agent-runtime.ts`) has exactly
two production callers:

| Caller | Result supplied | Consequence |
| --- | --- | --- |
| `observeExecutionRoundToolCall` | the real tool result | consumes `kind` and `awaiting` |
| `refuseToolCallOutsideActiveObjectiveScope` | `undefined` | consumes only `kind !== "edit"`; `awaiting` is inert |

Non-command inputs actually reachable:

| Input | Reaches the non-command branch | Qualified delegated wait? |
| --- | --- | --- |
| `command_status { jobId, waitMs }` | yes | **yes** — `CommandJobManager.status` race |
| `command_status { allOutstanding: true }` | yes (batch envelope) | no — the tool forces `waitMs: 0` per identity |
| `cancel_command { jobId }` | yes | no — no budget, and `state` is never `running` |
| `run_commands { commands }` | no (command branch) | launch semantics, unchanged |
| any dynamically registered generic tool (one `AgentTool` per MCP tool, `vscode-runtime-builder.ts:215-241`) | yes | **no** — the runtime does not own its argument names |

Existing effective request-mode information: `observation-eligibility.ts:249`
(`single_read` / `single_wait` / `all_outstanding`). Existing result wait accounting:
`command-job-manager.ts:1188-1189` (`elapsedMs`, `deadlineRemainingMs`).

## W1 — authority provenance (RED reproduced, then corrected)

`positive waitMs + running result = actual delegated waiting` was valid ONLY for the qualified
command-status contract. The accepted correction asserted it for EVERY tool, so a request FIELD could
manufacture an authoritative claim of waiting. RED was reproduced in the existing AOP-01 witness file:

- C14 — a generic `mcp_async_task` accepting `waitMs: 30000` and returning `{ state: "running" }`
  immediately was classified `awaiting`;
- C16 — a positive budget naming `JOB_ID` while the observation returned a DIFFERENT job was
  classified `awaiting`.

Both promote the round to `episode_reset_run_preserved` (`progressAccepted: true`), discharging the
episode allowance without anything having waited.

Correction (no new authority, no public protocol field, no tool-name comparison): the predicate is
narrowed to the **job-identified wait snapshot** — the request names an observation target (`jobId`)
with a positive finite budget, AND the returned observation is that SAME job, still running, carrying
the job lifecycle authority's own wait accounting (`elapsedMs` + `deadlineRemainingMs`).

Conserved: the immediate snapshot remains admitted and truthful (C01/C02), the bounded wait keeps its
protection (C03, C15 round 5), the command-shaped LAUNCH branch is untouched, and loop exemption
(AOL-01) is a separate authority that was not modified.

## W1 terminal — producer provenance (RED reproduced, then corrected)

The job-identified snapshot above is still only a statement about **JSON shapes**. `waitMs` and
`jobId` are model-authored arguments, and `state` / `elapsedMs` / `deadlineRemainingMs` are ordinary
fields that ANY dynamically registered tool can echo verbatim while returning immediately. C14 was
extended to do exactly that: `mcp_async_task` now ACCEPTS the exact legitimate C03 request
(`{ jobId, waitMs: 30000 }`) and returns the exact production running snapshot
(`productionStatusRunning(JOB_ID)`, matching identity + both numeric timing fields). The payload is
held constant against the qualified control; only the producer and its execution contract differ.

RED against the reference subject (before this correction): the generic rounds were classified
`awaiting`, `progressAccepted: true`, `episode_reset_run_preserved` — parsing an echoed payload as an
authority claim.

Correction: the decision is bound to the **producer identity**, via the runtime-owned vocabulary
`TRUSTED_DELEGATED_WAIT_PRODUCERS` (`@cline/shared`) — the host's native job-observation tool
`command_status`, registered by `createCommandStatusTool`. No additional structural discriminator was
added. Exclusivity of that identity is established by incumbent registration:
`defaultMcpToolNameTransform` always emits `${serverName}__${toolName}` (or `<base>_<8hex>`), so no
MCP tool can be named `command_status`, and the SDK's built-in set (`createDefaultTools`) does not
define it. The already-qualified request/result correlation is retained unchanged.

| Control | Result under the correction |
| --- | --- |
| C14 (full-shape generic immediate observation) | not awaiting, no accepted progress, no episode discharge; the charged episode is conserved across all three observations |
| C03 / C15 round 5 (legitimate native bounded wait) | awaiting conserved |
| C02/C10/C17/C18/C19/C20 (immediate native observation, terminal, metadata-only, duplicate) | no unconditional awaiting credit; conservation unchanged |

## W2 — material evidence and recovery conservation

| Control | Observation | Consequence asserted |
| --- | --- | --- |
| C17 | same job, immediate snapshots, materially changed stdout | no advancement, no productivity, no episode discharge; charged to the streak |
| C18 | unchanged output, `elapsedMs`/`deadlineRemainingMs` advancing | conservation: episode and run consumption never move backwards |
| C19 | first terminal result, then an identical terminal observation | duplicate earns no reset and no advance; episode never discharged |
| C20 | `waitMs: 30000`, immediately returned terminal result | not awaiting, charged to the streak, no discharge |

Material evidence advancement is **not** independently defective: the advancement authority is the
TRUSTED observation identity (`TRUSTED_OBSERVATION_PRODUCERS` = `read_files` / `search_codebase`),
which a status snapshot never carries. Changed output is therefore correctly not an advancement
channel, and no comparison authority was changed. This is labelled STRUCTURAL conservation.

Every control begins with two unproductive inspection rounds and asserts `episodeInstructions > 0`
before the observations, so no conservation claim is asserted over a vacuous zero. C02/C10 now read
the charge state immediately before and after each observation; C11 establishes nonzero run-global
consumption before asserting monotonicity.

Discrimination probe (bounded, reverted immediately): with the pre-correction marker-only predicate
7/12 controls fail (C02/C10, C11, C14, C15, C16, C17, C18). C19/C20 pass under the probe as well —
recorded honestly as structural conservation, because a terminal observation never reports `running`.

## W3 — qualification

Focused suites: AOP-01 12/12 and the amended PC1
(`agent-runtime.execution-stagnation-progress-controls01.test.ts`) 6/6. Shared accounting controls
(`execution-stagnation.progress-conservation.espc01`, `...-espc01-c1`) 19/19. Task-global
resource-admission controls (`resource-admission.red01`, `quota-policy.hce02`,
`reauthorization.hce02`) 12/12. Canonical SDK build `bun run build:sdk` exit 0. Biome and `tsc`
clean on the changed files (zero ACT-owned diagnostics).

External failures, classified by actual baseline evidence: the 10 failing files in the `@cline/agents`
package (41 tests) fail with the SAME per-file counts when `agent-runtime.ts` is restored to the
reference subject, so none is attributable to this fix-forward. The
`stagnation-authority-semantics01` failure is a source-string assertion
(`if (operatorResourceLimits)`) whose literal is absent from the committed
`apps/vscode/src/sdk/vscode-runtime-builder.ts` at the base commit (count 0).

## Terminal values

```text
WAIT_CONTRACT_PROVENANCE=QUALIFIED_NATIVE_PRODUCER_AND_JOB_IDENTIFIED_WAIT_SNAPSHOT
GENERIC_TOOL_WAIT_FALSE_POSITIVE=REPRODUCED_RED_THEN_CORRECTED
OTHER_ASYNC_CALLER_CONSERVATION=PRESERVED

MATERIAL_RUNNING_OUTPUT_ADVANCEMENT=NO_ADVANCEMENT_NO_PRODUCTIVITY
METADATA_ONLY_CHANGE_CONSERVATION=CONSERVED
DUPLICATE_TERMINAL_CONSERVATION=CONSERVED
IMMEDIATE_TERMINAL_WAIT_CONSERVATION=CONSERVED

EPISODE_ACCOUNTING_CONSERVATION=CONSERVED
RUN_GLOBAL_ACCOUNTING_NONVACUOUS=ESTABLISHED
TASK_GLOBAL_AUTHORITY_CONSERVATION=CONSERVED

PRODUCTION_SOURCE_DELTA=agent-runtime.ts:classifyToolCallProductivity+observationCameFromNativeDelegatedWaitProducer; shared:execution-stagnation.ts:TRUSTED_DELEGATED_WAIT_PRODUCERS
FOCUSED_TEST_RESULTS=12/12 AOP-01; 6/6 PC1; 19/19 shared conservation; 12/12 task-global admission
SDK_BUILD_EXIT=0
ACT_OWNED_DIAGNOSTICS=0
DISPOSITION=ASYNC_OBSERVATION_PRODUCTIVITY_SOURCE_QUALIFIED
SUBJECT_HEAD=the commit that lands this document with the corrected source
```
