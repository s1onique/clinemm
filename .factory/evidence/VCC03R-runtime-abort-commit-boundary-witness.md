# ACT-CLINEMM-VCC-03R — Runtime abort/commit boundary witness

ACT_ID=ACT-CLINEMM-VCC-03R-RUNTIME-ABORT-COMMIT-BOUNDARY-WITNESS-01
EPIC=EPIC-CLINEMM-VTK-COMPLETION-CONVERGENCE-01
SHORT_ID=VCC-03R
PRIMARY_PURPOSE=PRODUCTION_RUNTIME_REPRODUCTION (A02)
TERMINAL_DISPOSITION=D3 — VCC03R_ABORT_BEFORE_COMMIT_NOT_REPRODUCED

## 1. Reconciliation (W0)

| Fact | Value |
| --- | --- |
| Branch | `main` |
| ENTRY_HEAD / ENTRY_TREE | `756f4554d707d38c3612207ae82e89c2895a0f29` / `7e1ca95b26e293c3ae3197774cb989fa4816979a` |
| Accepted predecessor | `756f4554…` — present, an **ancestor**, tree **identical** to the accepted tree |
| Intervening commits | none |
| Tracked / index status | clean at entry |
| Protected stashes | `cb839fdfc7e47df720c924c98b9ec6a744b0226d`, `7e501263a5a52a1793458e4d273ab29f9622461d` — both present as commit objects; not popped/applied/dropped/reset/pushed |
| Toolchain | `bun 1.4.4` (`~/.bun/bin`), `node v26.0.0`. The repository targets Bun 1.4.2 — version discrepancy **recorded, not upgraded**. Incumbent Vitest config used (not `bun test`). |

## 2. Source closure (the real seam)

All references are `sdk/packages/agents/src/agent-runtime.ts` (15034 lines) unless stated.

| Boundary | Location |
| --- | --- |
| Abort authority | `abort(reason, origin, stopAuthority)` **3007**; guards 3012/3015; synchronous `state.lastError` mutation **3022**; `observeRunAbortRequested` **3077**; `abortController.abort()` **3085** |
| Result production | `prepared.tool.execute(...)` awaited **13708** (executor receives `signal: this.abortController?.signal` at **13715**) |
| Abort→result conversion | catch **13764**; abort recognised structurally **13781-13789**; result replaced by `{output, isError:true}` **13790-13795** — **never rethrown** |
| Batch driver | `executeToolCalls` **12927-12965**; sequential 12941; parallel `Promise.all` 12994 |
| Cut (real awaited hook) | `await this.notifyToolRuntimeOutcome(...)` **14034** → `onToolRuntimeOutcome` **14047-14054** |
| Return to loop | `const toolMessages = await this.executeToolCalls(toolCalls)` **7371** |
| Message append | `this.state.messages.push(toolMessage)` **7374** |
| Commit callback | `notifyToolResultCommitted(toolMessage)` **7398**; body **12482-12505** |
| Next abort gate | `this.throwIfAborted()` **7081** — top of the **next** loop iteration, strictly **after** the commit |
| Run termination | catch **7564**; `isAborted` 7568; `status="aborted"` 7591 |

**Structural fact the witness confirms:** between `executeToolCalls` returning (7371) and
`notifyToolResultCommitted` (7398) there is **no `await` and no abort/cancellation check**.
The only `await` in the commit loop (7399 `message-added`) runs **after** the commit for that
message. A grep of every `throwIfAborted()` call site (5338, 5896, 5980, 7081, 8677, 9138,
9145, 9365, 9487, 9896, 10161) shows **none** inside `executeToolCalls` (12927-14040) or the
commit loop (7371-7404).


## 7. Gates

Canonical commands actually executed from the discovered working directories, with their
real outcomes recorded in the gate receipts below.

## 8. Reopen condition

A02 becomes reachable **only** if a real production change introduces one of:

1. an abort/cancellation check or `await` **between** `executeToolCalls` returning
   (`agent-runtime.ts:7371`) and `notifyToolResultCommitted` (`7398`); **or**
2. a path where an already-registered delegated observation coexists with a result the
   runtime classifies `isError: true` (currently `commitDeferredCanonicalObservations`
   refuses `isError`, and `command_status` registers only on its success path), so the commit
   **fires but settles nothing**; **or**
3. `executeToolCalls` rejecting after an earlier sibling's result was produced (e.g. a
   throwing `afterTool`/`onToolRuntimeOutcome` hook, or a `ControlledStopError` from
   `applyStopControl`, 13822) — then the produced result never reaches the commit loop.

Until one of those exists, re-running this fixture reproduces D3, not A02.

## 9. Explicit non-claims

A04 / A08 / A11 / A12 / K01-K06 = **NOT_ESTABLISHED**.
HISTORICAL_CANCELLATION_CAUSALITY = **CAPTURE_INSUFFICIENT**.
HISTORICAL_INCIDENT_REPAIR = **NOT_CLAIMED**.
DOUBLE_COMPLETION_COMMIT_ESTABLISHED = **NO**.
FORMAL_PROOF_EXPANSION = **NOT_EXECUTED**.
INSTALLED_ARTIFACT / LIVE_QUALIFICATION = **NOT_EXECUTED**.
D3 does not close VCC-03 and does not qualify the historical incident.
