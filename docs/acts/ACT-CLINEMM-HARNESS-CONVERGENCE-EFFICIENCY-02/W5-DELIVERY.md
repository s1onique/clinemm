# HCE-02 / W5 — Delivery and operator handoff

## HEADs

| Ref | Value |
| --- | --- |
| ENTRY_HEAD | `0a4a7454df73f2bdb8d1a77a2ea9a0005ad83641` |
| Implementation subject HEAD | `7ea589bc2a82561c694448ede5ef3cc50c89f6a1` (`HCE-02: task-scoped inference resource admission containment`) |
| Final delivery HEAD | the commit that adds this record (immediately follows the implementation commit) |
| Working tree | clean after delivery commit |
| Protected stashes | `stash@{0} twl-wip`, `stash@{1} hep-baseline` — untouched |

## Terminal disposition

**TASK_RESOURCE_CONTAINMENT_PARTIAL_SOURCE_QUALIFIED.**

The minimum bounded contract is satisfied and source-qualified (logical ceiling, elapsed
deadline, physical-attempt ceiling at the agent-owned seam, truthful quota
classification). Physical-attempt containment is partial: SDK-internal transport retries
are opaque (see "Unqualified paths"). Estimated-cost and nested-execution containment are
disclosed as unavailable (see below). Live dogfood qualification remains pending.

## Configured resource-limit mechanism (actual surface)

`AgentRuntimeConfig.resourceLimits?: AgentResourceLimits` (`sdk/packages/shared/src/agent.ts`):

- `maxLogicalRequests?: number` — logical inference ceiling.
- `maxPhysicalAttempts?: number` — provider dispatch-attempt ceiling (agent-owned seam).
- `maxElapsedMs?: number` — task-scoped elapsed admission deadline (monotonic clock).
- `clock?: () => number` — injectable monotonic clock (tests).

and `AgentRuntimeConfig.resourceBudget?: AgentResourceBudget` — the task-authority-owned
envelope (`ResourceAdmissionEnvelope` from `@cline/agents`). When supplied it takes
precedence and is the mechanism for conserving one budget across runtime recreation.

Semantics: field absent → dimension disabled; `0` → no admission authorized; negative or
non-integer → explicit `ResourceLimitConfigError` at construction. New limits are
**DEFAULT OFF**: absent `resourceLimits`/`resourceBudget` ⇒ incumbent behavior identical.

## Exact accounting lifetime

Task-scoped, in-process. The envelope is resolved once per `AgentRuntime` construction and
is NOT reset by run start, `restore()`, epoch increments, TWL yield, same-item renewal,
compaction, autonomous continuation, provider retry, model switch or runtime recreation
**provided the task authority passes the same `resourceBudget` across runtimes**.
Cross-process restart durability is NOT established: a restarted process must reconstruct
the envelope from trustworthy accounting or require explicit operator reauthorization; it
must not silently mint a fresh allowance for an exhausted explicitly-budgeted task.

## Qualified admission paths (enforced)

- Main per-turn logical request (`AgentRuntime` turn loop) — logical ceiling + deadline.
- Agent whole-turn provider retry (`withProviderErrorRetry`) — physical ceiling + deadline.
- Main provider dispatch (`model.stream`) and auxiliary bounded-objective selection
  dispatch — physical ceiling + deadline.
- Autonomous continuation / background continuation / compaction-triggered inference all
  flow through the same main dispatch, bounded per logical admission.

## Unqualified / disclosed-free paths (disclosed)

- SDK-internal transport retries (`maxRetries` / `streamRetries` / `emptyResponseAttempts`)
  are OPAQUE inside the AI SDK and only observable when a caller supplies an explicit
  `requestPolicy`. The physical ceiling binds the dispatches the runtime issues, NOT an
  opaque retry loop inside the SDK. Strict universal physical containment is NOT claimed.
- Subagent / team child sessions issue their own provider requests under their own owners;
  not counted against the parent task (PARTIALLY_OBSERVABLE).
- Auxiliary/verification model calls created directly by the SDK without a uniform seam
  (OBSERVABLE_ONLY/UNAVAILABLE).
- Provider requests launched by arbitrary model-directed shell commands
  (OUTSIDE_RUNTIME_AUTHORITY).
- Estimated-cost admission is NOT enforced (retrospective machinery only; no hard
  financial ceiling). Nested-inference accounting is NOT enforced.

## Physical-attempt coverage

Enforced at the agent-owned dispatch seam(s): `model.stream` (main + selection) and each
`withProviderErrorRetry` re-issue. Each dispatched retry the runtime issues counts.
SDK-internal retries: unenforced/opaque (disclosed).

## Deadline definition

Task-scoped elapsed interval measured with a monotonic clock (`performance.now`, or the
injected `clock`) from envelope creation, covering tool execution, retry waits, autonomous
continuation and finalization. On exhaustion: new logical admission and new physical
dispatch are denied; an in-flight request is left to existing cancellation authority (this
is admission containment, not a hard termination guarantee). Operator pauses that keep the
process alive still consume the interval; process restart resets the in-process clock
(disclosed above).

## Provider quota classification

`isProviderQuotaExhaustion` (`sdk/packages/llms/src/providers/error-classification.ts`)
classifies from STRUCTURED facts: HTTP 402, known quota/billing codes (`insufficient_quota`,
`billing_hard_limit_reached`, `quota_exceeded`, …), plus a narrow set of explicit
exhaustion phrases. A bare HTTP 429 or "rate limit" is NOT classified as exhaustion. When
a provider-declared exhaustion is observed, the turn is NOT retried (overriding a transient
`isRetryable` flag) and the envelope records a standing provider-quota blocker denying
further logical/physical admission until explicit operator reauthorization (new envelope).
Unknown/transient errors keep incumbent bounded retry. (Historical error 2056 is treated
only as a candidate fixture; no provider-specific 2056 mapping was added without a
confirmed provider contract.)

## Recovery behavior

Resource denial throws `ResourceAdmissionError`, surfaced as a truthful `failed` run
result via the existing run-failure path (`result.error` set). It never marks the task
completed, never attests/withdraws obligations, never treats exhaustion as user
cancellation, never switches provider, never auto-enlarges limits, and never loops on an
unchanged blocker. Deterministic host cleanup (consuming already-delivered receipts,
persisting evidence, closing local resources, recording terminal outcomes) is untouched —
only NEW model inference is gated.

## DEFAULT_OFF conservation / RED-GREEN / regression

- DEFAULT OFF reproduces prior behavior: agent-runtime.test.ts (152),
  request-budget-authority (3), error-classification (45), recovery-qualification (22),
  output-limit-recovery-accounting (4), HCE-01 drain + CHRP-01 (23) all pass. A
  25-tool-call model reaches 26 admissions/`completed` with no limits.
- RED (captured pre-repair): 26 logical admissions vs ceiling 3; 4 dispatches vs
  authorized 1. GREEN (post-repair): the same `red01` witnesses pass.
- Ablation: DEFAULT OFF keeps the RED (26); enabling the limit yields 3/`failed`.
- Typecheck: `@cline/shared`, `@cline/llms`, `@cline/agents` pass (llms dist rebuilt so its
  `.d.ts` exposes `isProviderQuotaExhaustion`).
- Pre-existing baseline (NOT a regression): `agent-runtime.abort-cause-retention.red01`
  4 failures — a RED file for a DIFFERENT ACT, unchanged at ENTRY_HEAD
  (`git show HEAD:<path>` verified). No VSIX packaging performed.

## Operator enablement (actual existing surface)

The envelope is configured on the `AgentRuntimeConfig` the host already builds in
`apps/vscode/src/sdk/sdk-session-config-builder.ts` / `cline-session-factory.ts`. To
enable, set `resourceLimits` (e.g. `{ maxLogicalRequests: 200, maxPhysicalAttempts: 300,
maxElapsedMs: 3_600_000 }`) on the config used to construct the runtime, OR construct one
`ResourceAdmissionEnvelope` from `@cline/agents` and pass it as `resourceBudget` for the
whole task (recommended, so recreation is conserved). Leave limits undefined for ordinary
sessions. No new environment variables were introduced.

## Live qualification

Pending. During ordinary dogfood, enable explicitly authorized small limits and confirm
admission stops truthfully on exhaustion. DO NOT deliberately exhaust paid provider
quotas to obtain a witness.
