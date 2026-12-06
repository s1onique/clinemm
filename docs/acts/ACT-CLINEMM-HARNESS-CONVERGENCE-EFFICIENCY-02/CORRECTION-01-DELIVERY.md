# HCE-02 — TASK RESOURCE AUTHORITY CORRECTION-01 (delivery)

**Subject (entry):** `2c59e40b5e1ca35f969a512e7af28c55845693a8`
**Authorization:** C1 — bounded correction. Experimental provider calls: **ZERO**.
**Disposition:** **TASK_RESOURCE_CONTAINMENT_PARTIAL_SOURCE_QUALIFIED.**

The qualified `ResourceAdmissionEnvelope` and the existing production admission
guards are preserved. No new resource-governance subsystem was introduced: the
correction adds a task-OWNERSHIP boundary, cumulative reauthorization and a
policy separation at the existing seams.

## Implemented configuration names (operator surface)

Read from the operator's process environment by
`apps/vscode/src/sdk/operator-resource-limits.ts` and applied in
`SdkSessionConfigBuilder.build()` — no source edit is required to activate, and
no task/model content can supply or raise them:

| Name | Meaning |
| --- | --- |
| `CLINE_RESOURCE_MAX_LOGICAL_REQUESTS` | Task logical inference ceiling |
| `CLINE_RESOURCE_MAX_PHYSICAL_ATTEMPTS` | Provider dispatch-attempt ceiling |
| `CLINE_RESOURCE_MAX_ELAPSED_MS` | Task-scoped elapsed admission deadline |
| `CLINE_RESOURCE_AUTHORIZE_RESTART_ACCOUNTING_LOSS` | `1` = explicitly re-authorize a previously budgeted task whose accounting did not survive a restart |

Unset ⇒ **DEFAULT OFF**: no envelope exists, no admission is denied, and the
runtime config is byte-identical to the pre-ACT behaviour. Invalid values throw
`OperatorResourceLimitConfigError` (non-negative integers only).

Programmatic equivalent (unchanged types): `CoreSessionConfig.resourceLimits`
→ `AgentConfig.resourceLimits`; the task-owner-supplied envelope is
`AgentConfig.resourceBudget` / `AgentRuntimeConfig.resourceBudget`.

## Ownership lifetime (actual task owner)

`TaskResourceBudgetAuthority`
(`sdk/packages/core/src/runtime/host/task-resource-budget-authority.ts`) is the
task owner of exactly ONE `ResourceAdmissionEnvelope` per host-owned session id
(a session id IS the task lifetime in this host):

- first construction for a task id → the task's **independent** envelope;
- recreation for the **same** task id (provider/mode/compaction/mode-switch
  rebuild, autonomous continuation, ordinary retry, stop/start in-process) →
  the **SAME** envelope object, so consumed logical requests, consumed physical
  attempts, the elapsed origin and standing blockers are conserved;
- resumed task with **no** in-process accounting (detected from persisted
  artifacts, an existing session manifest, or a requested session id resumed
  with a prior transcript) → an envelope that DENIES with
  `RESOURCE_ACCOUNTING_UNAVAILABLE` until the operator explicitly re-authorizes
  (`authorizeAfterRestartAccountingLoss`, or the env flag above). It never
  silently mints a fresh allowance.

`LocalRuntimeHost` owns that authority and passes the envelope into the real
`AgentConfig` literal on the production `startSession` /
`startResolvedSession` path (`local-runtime-host.ts`). The configuration is
forwarded through the real builder chain:
`AgentConfig` → `createAgentRuntimeConfig` → `AgentRuntimeConfig.resourceBudget`
→ `AgentRuntime`.

### Cumulative authorization (operator-owned boundary)

`ResourceAdmissionEnvelope` now exposes operator-only authorization:
`authorizeOperatorLimits(limits)` (mutates ONLY the named numeric limits; keeps
consumed counts, elapsed origin, unrelated limits and unrelated blockers),
`clearProviderQuotaBlocker()` and `authorizeAfterRestartAccountingLoss()`.
None of these are part of the runtime-facing `AgentResourceBudget` surface
(compile-time witness), so authorization cannot come from the model: extending
a limit for a task that already consumed N raises the ceiling to the extended
CUMULATIVE value and grants only the remainder (1 consumed + extension to 3 ⇒ 2
additional dispatches, 3 total).

## Qualified admission paths (enforced)

- **Logical inference admission** — the main turn loop charges one logical
  request BEFORE request preparation (`enforceLogicalAdmission` at the top of
  each turn); denial throws `ResourceAdmissionError` before any provider call,
  so a denied dispatch is never recorded as a submitted request.
- **Physical dispatch admission** — at the real dispatch seam, immediately
  before `config.model.stream(request)` (`enforcePhysicalAdmission`); every
  retry that reaches the seam counts again.
- **Whole-turn provider retry** — `withProviderErrorRetry` re-issues through the
  same dispatch seam, so the physical ceiling and the deadline bind retries.
- **Deadline** — monotonic and task-scoped: a deadline reached during a failed
  attempt refuses the RETRY dispatch (witness: exactly one dispatch,
  `physicalAttempts = 1`).
- **Auxiliary bounded-objective SELECTION inference** — classified accurately:
  it IS a charged PHYSICAL dispatch attempt (`enforcePhysicalAdmission` before
  its own `config.model.stream`), bounded by `maxPhysicalAttempts` and the
  deadline; it is NOT a task LOGICAL-request admission (the logical charge
  happens only in the main turn loop), and it is additionally bounded by its
  own per-activation policy allowance (`maxSelectionInferences` /
  `maxActivations`), which counts ATTEMPTS, not dispatches.
- **Failure path** — resource denial surfaces as a truthful `failed` run result
  through the existing run-failure path. It never marks the task completed,
  never attests/withdraws obligations, never treats exhaustion as user
  cancellation, never switches provider, never auto-enlarges limits and never
  loops on an unchanged blocker.

## Quota policy (retry suppression vs standing containment)

Separate decisions at the existing error-normalization seam
(`event.errorQuota ?? isProviderQuotaExhaustion(event.error)`):

- **Retry suppression (always).** A provider-DECLARED quota/credit/plan
  exhaustion is never blindly re-issued — including with limits DISABLED.
- **Standing admission containment (only when containment is configured).** The
  same fact becomes a standing blocker denying further logical/physical
  admission until an explicit operator clearance. With limits DISABLED the
  incumbent behaviour is preserved (no silent denial of a later continuation).
- Classification is STRUCTURED-first (HTTP 402, known quota/billing codes); a
  visible non-402 HTTP status means the REQUEST was rejected, so a temporary
  per-request/per-minute quota (429) is temporary, not account exhaustion. No
  second classifier was added and the raw provider error body is never stored:
  the envelope records the fixed token `provider_declared_quota_exhaustion`.
  No MiniMax 2056 mapping and no quota polling were added.

## Executed qualification (zero provider calls)

| Witness | File | Result |
| --- | --- | --- |
| W3.1 owner conservation across real runtime recreation | `sdk/packages/core/src/runtime/host/local-runtime-host.task-resource-budget-owner.hce02.test.ts` (R1–R6) | 3/3 pass |
| Owner envelope + real config/runtime factory | `sdk/packages/core/src/runtime/host/task-resource-budget-authority.hce02.test.ts` | 3/3 pass |
| W3.2 cumulative reauthorization | `sdk/packages/agents/src/agent-runtime.resource-admission.reauthorization.hce02.test.ts` | 5/5 pass |
| W3.3 deadline before retry, W3.4 structured quota, W3.5 host continuation | `sdk/packages/agents/src/agent-runtime.resource-admission.connected.hce02.test.ts` | 3/3 pass |
| W2 quota policy / DEFAULT OFF | `sdk/packages/agents/src/agent-runtime.resource-admission.quota-policy.hce02.test.ts` | 5/5 pass |
| Structured quota classification | `provider-quota-classification.hce02.test.ts` + `error-classification.test.ts` | 7/7 + 45/45 pass |

Regression / gates: agents focused HCE-02 suites 38/38; agents recovery suites
(execution-stagnation-recovery01, output-limit-recovery-accounting,
bounded-objective-recovery02) 28/28; core host suites (`local-runtime-host.test.ts`
103 + both HCE-02 host witnesses 6) 109/109; typechecks `@cline/shared`,
`@cline/llms`, `@cline/agents` exit 0 (including the `@ts-expect-error`
authorization-surface assertions). `@cline/core` `typecheck` exits 2 from 48
PRE-EXISTING unrelated test-file diagnostics (session-runtime-orchestrator
tool-outcome/model-behavior-trace, recovery-output-override-wire, shared
prefix-forensics-analyzer); no diagnostic references an HCE-02 file. The full
existing scaling matrix was NOT re-run.

## Unresolved coverage limitations (disclosed)

- **SDK-internal transport retries** (`maxRetries` / `streamRetries` /
  `emptyResponseAttempts`) remain opaque; the physical ceiling binds the
  dispatches the runtime issues, not an opaque retry loop inside the SDK.
- **External shell inference** launched by model-directed commands is outside
  runtime authority (OUTSIDE_RUNTIME_AUTHORITY).
- **Estimated cost** is not a hard admission dimension (retrospective machinery
  only).
- **Nested execution**: subagent/team child sessions and auxiliary model calls
  without a uniform seam are not counted against the parent task.
- **Restart accounting is conservative**: accounting is in-process only. A
  resumed task with prior transcript whose accounting was never persisted
  requires explicit operator authorization when limits are enabled (fail
  closed), even if it was not previously budgeted. No cross-process accounting
  persistence subsystem was added.
- **Live qualification pending**: admission stops truthfully on exhaustion in
  controlled runs; paid provider quotas must NOT be deliberately exhausted.

## Delivery constraints honoured

No packaging, no provider replay, no MC-02 trials.

