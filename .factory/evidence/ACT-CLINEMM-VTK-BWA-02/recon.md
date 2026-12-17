# ACT-CLINEMM-VTK-BWA-02 — W0 Reconnaissance and Freeze

**Date:** 2026-12-17
**Status:** W0 freeze recorded (bounded scope; see §5)

## 1. Entry state (observed)

| Item | Value |
| --- | --- |
| Repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| `ENTRY_HEAD` | `22d4b4b44d77b097ba556c1145260daeef2cadd7` |
| `ENTRY_TREE` | `31bafccd3fd2493246cdec73f95fec51a2846bd4` |
| `git status --short` | empty (clean tracked tree) |
| Protected stash | `stash@{0}: On main: SEP01-baseline-vscode` (preserved, untouched) |
| Predecessor evidence | `.factory/evidence/ACT-CLINEMM-VTK-BWA-01/{recon.md,terminal-report.md,SHA-256SUMS}` preserved as-is |

## 2. Boundary table (current source, not historical line numbers)

| # | Boundary | File / symbol | Authority (producer → consumer) | Observed values / behaviour | Unknowns |
| --- | --- | --- | --- | --- | --- |
| 1 | Model-facing launch schema | `sdk/packages/core/src/extensions/tools/schemas.ts:161-215` (`RunCommandsInputSchema`, `RunCommandsInputUnionSchema`), `helpers.ts:420` (`normalizeRunCommandsToolInput`) | model input → strict schema → tool approval → executor | `commands` + optional `notifyOnCompletion` only. No field expresses "join this invocation's terminal outcome". `notifyOnCompletion: true` is the explicit asynchronous opt-in ("the current turn may end before completion"). | none |
| 2 | Tool construction / execution mode | `apps/vscode/src/sdk/vscode-run-commands-tool.ts:953` `createVscodeRunCommandsTool`; `vscode-runtime-builder.ts:247-257` | host → tool instance | Default `vscodeTerminalExecutionMode = "vscodeTerminal"` (`state-keys.ts:86`), clamped to `backgroundExec` on standalone hosts (`vscode-terminal-execution-mode.ts`, `vscode-session-host.ts:521,890`). | actual user-configured mode distribution not measured |
| 3 | Foreground terminal path | `vscode-run-commands-tool.ts:540-900` `executeForeground`; `FOREGROUND_COMMAND_AUTO_PROCEED_MS = 300_000` (line 79); auto timer line 603 → `requestDetach("timeout")` (587-599) → `formatDetachedResult`; explicit detach `foregroundCommands.register` (600-602, "Proceed While Running"); `bashTimeoutMs = 1h` (line 76) | host + user → VscodeTerminalManager | Ordinary foreground command **already joins terminal outcome inline** until the 300 s auto-proceed soft threshold, which auto-detaches and returns partial output + log path; explicit user detach retains concurrency. No production producer for `getForegroundManagedJobId` → foreground terminal has **no** `CommandJobManager` job identity / HOBA terminal promise. | AUTO_PROCEED policy change out of this bounded contract (§5) |
| 4 | Managed background path soft yield | `vscode-run-commands-tool.ts:1160-1190`, `manager.start(...)` at 1344-1360; running envelope 2568-2583; guidance 2548-2567 | host → `CommandJobManager` | `backgroundWaitBudgetMs = DEFAULT_WAIT_BUDGET_MS = 15_000` (soft), `backgroundExecutionDeadlineMs = DEFAULT_EXECUTION_DEADLINE_MS = 600_000` (hard, manager-clamped). If still running at the soft budget, tool returns JSON `{status:"running", jobId, ...}` and admits provider continuation. Running handoff releases abort ownership (`manager.releaseForegroundAbortOwnership`, ~2350) and registers observation obligations (notify marker or non-notify terminal observation). | exact provider admission count / tool-batch scheduling not instrumented in W0 |
| 5 | Job identity / terminal publication | `apps/vscode/src/sdk/command-job-manager.ts`: `start()` 2216; `terminalTransitionPromise` pre-created before `active.set` (~2548-2570); `finalize()` ~3600; deadline watchdog (~2740); abort listener on `context.signal` (~2760-2800); `releaseForegroundAbortOwnership()` 4206; `awaitTerminal()` 3732-3795; `maxTerminalJobs` FIFO ~3616 | manager → tools/UI | Job identity `cmd_*`; terminal deferred resolves exactly once at `finalize()`; `awaitTerminal` races that deferred only against caller abort / optional `maxWaitMs`, bounded by the job's own execution deadline; interrupted await does not cancel the command. | restart/recovery is in-memory only; no durable recovery observed |
| 6 | Explicit terminal await (HOBA-01) | `apps/vscode/src/sdk/command-status-tool.ts`: schema 495-569, `readStatusInput` 202-222, `awaitTerminal` branch 820-847, `timeoutMs: DEFAULT_EXECUTION_DEADLINE_MS + 60_000` (567) | model → `command_status` → `manager.awaitTerminal` | Incumbent explicit host-owned terminal await already works and charges no extra request while pending. | existing HOBA/TANC tests not re-run in W0 |
| 7 | Transport boundary | `sdk/packages/core/src/extensions/tools/definitions.ts:192-425` `executeShellCommands`; `withTimeout(executor(...), timeoutMs)` 421-425; `createShellTool` `timeoutMs = config.bashTimeoutMs ?? 30000` 901; `createTool timeoutMs: timeoutMs * 2` 936; `sdk/packages/shared/src/tools/create.ts:155` | SDK shell wrapper → executor | `backgroundExec` passes `bashTimeoutMs: undefined` (`vscode-runtime-builder.ts:252`) → wrapper ceiling **30 s**. A joined wait longer than 30 s would hit the SDK wrapper `TimeoutError` while the job keeps running. `vscodeTerminal` passes 1 h. | runtime enforcement of `tool.timeoutMs` not independently profiled |
| 8 | Provider admission / TWL | `sdk/packages/agents/src/agent-runtime.ts` (not fully inspected in W0); scripted-provider harnesses `host-owned-background-await01.c1.runtime-continuation.test.ts`, `...authority-composition.test.ts` | runtime → model | Tool result publication ends the tool phase; the next model request carries the results. Incumbent ACA-01 expects the ordinary running envelope + await affordance. | TWL allocation/cancel/user-intervention while a tool invocation is pending not inspected — recorded as unknown |
| 9 | Tests / gates | 33 test files reference `backgroundWaitBudgetMs` (284 `status.*running` assertions); ACA-01, RCNC01/02, HOBA/TANC witnesses; `tools/formal-verification/qualify.sh` → `gate/vtk-qualify.ts` (bun + dafny + node) | — | Toolchain discovered: bun 1.4.4 (`$HOME/.bun/bin/bun`), node in `/nix/store/*nodejs*/bin/node`, dafny 4.11.0 (`/run/current-system/sw/bin/dafny`). Canonical VTK gate not executed in W0. | nix develop cache read-only; direct PATH invocation required |

## 3. Existing policy vs desired policy

**Existing policy (observed):**
- `vscodeTerminal` (default): ordinary foreground commands join terminal outcome inline; at 300 s they auto-proceed (detach), returning partial output + log path; explicit user "Proceed While Running" detach retains concurrency.
- `backgroundExec`: every ordinary invocation waits only the soft `waitBudgetMs` (15 s) then returns a running envelope with a `command_status` await affordance; the model is admitted again while the command is still running. `notifyOnCompletion: true` is the explicit asynchronous opt-in.

**Desired policy (ACT §0 preferred candidate):** an admitted bounded ordinary invocation retains terminal-join semantics across the current automatic background/yield threshold using the existing HOBA terminal-await machinery; explicit detached/background invocation keeps concurrency.

## 4. Arm evaluation

- **A** (existing foreground contract violated at automatic yield): **not** established. The 300 s auto-proceed and the 15 s wait budget are both documented, deliberate policies with incumbent tests.
- **B** (deliberate soft auto-yield → policy change): **applicable**. The managed-job `backgroundExec` invocation auto-yields at `waitBudgetMs` and returns a running envelope; the same job already owns a `terminalTransitionPromise` and `awaitTerminal` machinery (HOBA). For `vscodeTerminal`, ordinary foreground invocations already join until 300 s and have no managed job identity in production.
- **C** (no applicable seam): not applicable — the managed-job path has an applicable seam with existing terminal publication.

**Compatibility finding:** changing the *default* for ordinary `backgroundExec` invocations would break the incumbent ACA-01 running-envelope contract, 33 test files / 284 assertions, the non-notify observation-obligation machinery established at the running handoff, and host running-projection semantics. Per ACT §2 ("If changing default is unsafe or incompatible, use a real host-authorized scoped foreground mode and report default-path residual explicitly") the freeze is **scoped**.

## 5. Frozen contract (Arm B, scoped host-authorized foreground join)

**Scope authority:** new optional host tool option `backgroundJoinMode?: "yield" | "join"` on `VscodeRunCommandsToolOptions` (default `"yield"` = unchanged incumbent policy; `"join"` = host-authorized scoped foreground join). Default-path residual (both the `backgroundExec` yield at the soft budget and the `vscodeTerminal` 300 s auto-proceed) is preserved and reported; no default change.

**Contract when `backgroundJoinMode === "join"` (managed-job path):**
1. An ordinary invocation (`notifyOnCompletion !== true`) that is still running at the soft wait budget **joins its own job's terminal outcome** using the incumbent HOBA machinery (`CommandJobManager.awaitTerminal` / `terminalTransitionPromise`), bounded by the job's **original** execution deadline (no extension, no relaunch). It returns the incumbent terminal result shape inline (success stdout / `CommandExitError` for non-zero / cancelled / deadline_exceeded / spawn_failed); it does not return a running envelope and admits no provider continuation before the terminal outcome or an authorized interruption.
2. One authoritative command identity (`start.jobId`); no second launch. Abort ownership is **retained** for a joined invocation (caller abort cancels the running command via the incumbent manager listener) — unlike the running handoff, which releases it.
3. Explicit detached/background invocation: `notifyOnCompletion: true` retains the incumbent running envelope + notification semantics exactly. No shell-text / token heuristics decide eligibility or detachment.
4. Terminal/cancel/deadline races: the existing `finalize()` single-settlement deferred and terminal-outcome authority are reused; a missing terminal record is never promoted to success.
5. Transport: a joined wait can exceed the 30 s SDK wrapper default. When the join mode is host-wired, the host must supply `bashTimeoutMs` covering the execution deadline (as the foreground path supplies 1 h, and `command_status` supplies deadline + 60 s). The wrapper ceiling is a transport ceiling; the command's own execution deadline remains authoritative (no hidden deadline extension).

**Explicit non-goals / limits:** foreground `vscodeTerminal` 300 s auto-proceed unchanged; default (`yield`) path unchanged; no global scheduler, no durable store, no polling-elimination claim (a detached model may still poll); crash durability not claimed (manager is in-memory); TWL/provider-admission behaviour while pending is not altered by this contract.

## 6. W1 requirement

One real production-seam failing witness on the unchanged subject (real `createVscodeRunCommandsTool` + real `CommandJobManager` + controlled supervisor exit crossing the soft wait budget; host option `backgroundJoinMode: "join"` ignored by the unchanged subject → running envelope returned) with positive controls R02–R06. RED is the new-policy assertion only; it is not historical incident causality.
