# HCE-02 / W0 — Reconnaissance and frozen bounded-implementation contract

Status: W0 complete (source-qualified; no provider inference).

## W0.1 — Repository containment

| Item | Value |
| --- | --- |
| ENTRY_HEAD | `0a4a7454df73f2bdb8d1a77a2ea9a0005ad83641` |
| Branch | `main` |
| Working tree | clean (no tracked dirt) |
| Protected stashes | `stash@{0}` `twl-wip` (On main), `stash@{1}` `hep-baseline` (On main) — preserved, untouched |
| Toolchain | Bun (package manager/task runner) + Node runtime; per-file test runner selected by import: `bun:test` XOR `mocha`; SDK unit suites also run under vitest in `apps/vscode` |

Predecessor ancestry: HCE-01 (`ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-01`) and CHRP-01 are treated as frozen. Their causal investigations are NOT reopened. No MC-02 resume. No provider requests.

## W0.2 — Authoritative production seams (actual source)

The whole-task inference loop is the SDK **`AgentRuntime`** (`sdk/packages/agents/src/agent-runtime.ts`), driven by the VSCode/host adapter (`apps/vscode/src/sdk/*`) and configured through `AgentRuntimeConfig` (`sdk/packages/shared/src/agent.ts`).

- **Logical inference admission / turn loop.** `AgentRuntime.run()` iterates a `while` loop bounded ONLY by `config.maxIterations` (`agent-runtime.ts:4803-4806`); when `maxIterations` is undefined the loop is unbounded. Each iteration calls `generateAssistantMessageWithProviderRetry()` (line 4824), which calls `generateAssistantMessageWithOverflowRecovery()` → `this.config.model.stream(...)` — the single provider-dispatch entry.
- **Existing iteration ceiling.** `config.maxIterations` (`shared/src/agent.ts:1344`). In production the VSCode factory sets it to `undefined` (`apps/vscode/src/sdk/cline-session-factory.ts:2022`) — i.e. **no ceiling in ordinary production sessions**. Test harnesses set small values.
- **Provider client / transport dispatch.** The model adapter is `ApihandlerAgentModelAdapter` (`sdk/packages/core/src/services/llms/apihandler-agent-model-adapter.ts`) → `@cline/llms` gateway (`sdk/packages/shared/src/llms/gateway.ts`, `sdk/packages/llms/src/providers/ai-sdk.ts`). Physical dispatch happens inside the AI SDK `streamText` call.
- **Physical attempt / retry handling.** Three layers:
  1. AI SDK transport retries — `GatewayRequestRetryPolicy` counts `maxRetries` (request-initiation), `streamRetries` (post-stream-start), `emptyResponseAttempts` (`shared/src/llms/gateway.ts:345-379`). **Opaque inside the SDK** unless an explicit `requestPolicy` is supplied.
  2. Agent-level whole-turn retry — `withProviderErrorRetry()` re-issues the whole prepared turn up to `PROVIDER_ERROR_MAX_RETRIES = 3` with exponential backoff (`agent-runtime.ts:6123-6161`).
  3. Empty-response middleware (`llms/src/providers/middleware/retry-empty-response.ts`).
- **Provider error normalization.** `classifyProviderError` / `isRetryableProviderError` / `isRetryableBeyondSdkRetries` (`llms/src/providers/error-classification.ts`). Typed AI SDK errors defer to `APICallError.isRetryable`; structural walk uses HTTP status (`RETRYABLE_STATUSES` incl. 429/5xx); `RetryError` is terminal at the agent layer to avoid stacking retries. There is **no distinct class** for "provider-declared account/credit/plan exhaustion": a quota error arrives as a 4xx (usually 429 or provider-specific code) differentiated only by status; 429 is treated as transient/retryable. Error class union is `ProviderErrorClass` (`sdk/packages/agents/src/runtime/state/task-state/model.ts`).
- **Elapsed-time deadline / cancellation.** No task-scoped elapsed deadline exists in the agent runtime. `this.throwIfAborted()` / `AbortController` provide run cancellation; `abortableDelay()` rejects during backoff. A `timeoutSeconds` concept exists only for cron/agenda task specs (`sdk/packages/core/src/tasks/specs/task-spec-parser.ts`) — not an inference admission deadline.
- **Session / task ownership, resumption, epoch.** Host adapter (`apps/vscode/src/sdk/sdk-task-start-coordinator.ts` mints task identity; `sdk-followup-coordinator.ts` continuation; `task-work-ledger/session-host.ts` ledger). Runtime instances are recreated on epoch transitions/resumption.
- **Compaction-triggered inference.** Runs through the same `model.stream` via the compaction pipeline hook, inside a turn.
- **Auxiliary / subagent / SDK child sessions.** `enableSpawnAgent` / team multi-agent (`sdk/packages/core/src/extensions/tools/team/*`) create child sessions that issue their **own** provider requests.
- **Background-notification continuation.** `apps/vscode/src/sdk/background-notify-coordinator.ts` drains terminal command results and can trigger follow-up model turns; `sdk-followup-coordinator.ts` drives autonomous continuation.
- **TWL allocation/renewal, completion continuation.** `apps/vscode/src/sdk/task-work-ledger/*`; completion gate via `completionPolicy.completionGate`.

## W0.3 — Authority coverage inventory

Classification: ENFORCEABLE / OBSERVABLE_ONLY / PARTIALLY_OBSERVABLE / UNAVAILABLE / OUTSIDE_RUNTIME_AUTHORITY.

| Inference-producing path | Initiator | Logical id | Phys. dispatch observable | Admission preventable | Attributed to parent | Survives epoch | Opaque SDK retries | Cancellable | Class |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ordinary turn loop (`AgentRuntime.run` iteration) | `AgentRuntime` | yes (turn) | yes — `model.stream` seam | **yes** (pre-dispatch) | yes | n/a (single run) | inside model adapter | yes | ENFORCEABLE |
| Agent whole-turn retry (`withProviderErrorRetry`) | `AgentRuntime` | yes | yes | **yes** | yes | n/a | no | yes | ENFORCEABLE |
| AI SDK transport retries (`maxRetries`/`streamRetries`/empty-response) | `@cline/llms`/SDK | internal | only if `requestPolicy` supplied | only via explicit `requestPolicy` | yes | n/a | **yes** | partial | PARTIALLY_OBSERVABLE (opaque unless policy supplied) |
| Compaction inference | compaction hook (inside turn) | yes (shares turn) | via `model.stream` | yes | yes | n/a | as above | yes | ENFORCEABLE (per logical admission) |
| Autonomous continuation / follow-up | `sdk-followup-coordinator` | yes (new run/turn) | via `model.stream` | yes (new logical admission at run entry) | yes | new run | as above | yes | ENFORCEABLE at run-entry admission |
| Background-notification continuation | `background-notify-coordinator` | yes (new run/turn) | via `model.stream` | yes | yes | new run | as above | yes | ENFORCEABLE at run-entry admission |
| Subagent / team child session | team multi-agent tools | own session | own `model.stream` | only where child owner wired | **no** (child attribution) | child session | as above | yes | PARTIALLY_OBSERVABLE — disclosed; NOT counted to parent in HCE-02 |
| Auxiliary/verification model calls (SDK-created) | various | varies | varies | no uniform seam | no | varies | varies | varies | OBSERVABLE_ONLY / UNAVAILABLE — disclosed |
| Provider calls via arbitrary shell command | model-directed `run_commands` | none | no | no | no | yes (subprocess) | n/a | no | OUTSIDE_RUNTIME_AUTHORITY |
| Estimated-cost threshold | usage receipts (late) | per request | n/a | retrospective only | yes | n/a | n/a | n/a | OBSERVABLE_ONLY (retrospective; not a hard ceiling) |

Key conclusion: the **only** universally reachable, admission-preventable seam for runtime-initiated inference is `AgentRuntime`'s pre-dispatch point around `this.config.model.stream(...)` (and the run/turn entry that precedes it). Everything else either flows through that seam (compaction, continuation, background) or is outside runtime authority (shell commands) / child-owned (subagents).

## W0.4 — Frozen bounded-implementation contract

Following the actual architecture (not speculative component names):

- **Logical-request admission seam.** The `AgentRuntime` turn loop (`agent-runtime.ts:4803-4824`) + the whole-turn retry re-issue (`withProviderErrorRetry`). A guard at the pre-dispatch boundary of `generateAssistantMessageWithOverflowRecovery`/`model.stream` counts each admitted logical request. Accounting lives on a runtime-owned accounting object, **not** reset by `resetRecoveryEpisode()`/`resetExecutionRoundFacts()`.
- **Physical-attempt admission seam.** No first-class controllable seam exists below `model.stream` inside the agent runtime. Where an explicit `requestPolicy` is supplied, physical counts are known to the SDK; otherwise SDK-internal retries are opaque. HCE-02 enforces the physical-attempt ceiling at the **agent-level retry boundary it owns** (`withProviderErrorRetry`, precisely countable) and DISCLOSES that SDK-internal transport retries are opaque and only observable when a caller supplies `requestPolicy`. It does NOT claim universal physical containment.
- **Resource-accounting ownership lifetime.** Task-scoped: envelope resolved from an explicitly-configured, task-owned resource budget. Must survive TWL yield, same-item renewal, compaction, autonomous continuation, provider retry, model switch, runtime recreation, same-task resumption. NOT identified by epoch increment alone. Restart durability not cheaply establishable → disclose in-process/run-time lifetime and fail closed on exhausted explicitly-budgeted tasks rather than silently granting a fresh allowance.
- **Existing blocked/recovery disposition to reuse.** Runtime already surfaces terminal failure via the run result (`status: "failed"`, `error` on `AgentRunResult`); host projects it through existing recovery/error authority. Resource-denial reuses that channel with a concise reason, never marking completion.
- **Existing configuration mechanism.** `AgentRuntimeConfig` (extend with an OPTIONAL resource envelope). Operator surface: SDK session config builder (`apps/vscode/src/sdk/sdk-session-config-builder.ts` / `cline-session-factory.ts`). New fields optional and DEFAULT OFF.
- **Existing evidence receipts.** `modelBehaviorTraceSink`, `ProviderUsage`/usage-observability receipts, and the `status-notice` event surface for retry notices.

### Chosen dimensions to enforce (minimum bounded implementation)

1. **Logical-request admission ceiling** — task-scoped, opt-in, DEFAULT OFF.
2. **Elapsed-time admission deadline** — monotonic clock, task-scoped, opt-in.
3. **Physical-attempt ceiling at the agent-owned retry boundary** — opt-in; disclose SDK-opaque transport retries as unenforced for those routes.
4. **Truthful quota-exhaustion classification** — distinguish provider-declared exhaustion from temporary throttling from structured facts where the provider adapter offers them; do NOT blanket-block 429.

Estimated cost and nested inference: reconnaissance-only / disclosed (ACT §4). Not enforced.

Mismatch guard vs the ACT body: the ACT's illustrative component names are not imported; scope follows the real seams. No new persistence subsystem, no reasoning governor, no router, no pricing engine.


