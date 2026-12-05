# F1 — Task and command-job lifecycle

## Purpose

The user starts a task, the agent runs a shell command, and the user must be able to trust that the
command **finished**, with an authoritative terminal state and exit code, and that the task then
continues (or stops) on that fact. This is the feature that turns "the agent said it ran it" into
"the host observed it settle".

## How the user reaches it

In the extension: type a task in the ClineMM chat panel; the agent calls `run_commands`; the chat
row shows a command card that settles into a terminal pill (`Completed` / `Cancelled` /
`Deadline exceeded` / `Failed`). In the CLI: `cline -y "<task>"` drives the same runtime.

The authority behind that pill is `apps/vscode/src/sdk/command-job-manager.ts` — the single owner
of background-command lifetime. The UI only renders what the host publishes.

## Preconditions

- `bun run build:sdk` done (SDK packages resolve through `dist/`).
- For the headless seam: the dedicated Vitest config that aliases the **real** `@cline/core`
  (the base config aliases `@cline/core` to a stub — that is *not* the real runtime).
- `CLINEMM_EXPERIMENTAL_SANDBOX=off` in this harness context, so the real shell is not blocked by
  the macOS Seatbelt sandbox.
- An isolated `HOME` / `CLINE_DIR` / `CLINE_SESSION_DATA_DIR` the run owns.
- A deterministic model transport (the only replaced boundary): an in-repo `ScriptedModel`
  implementing `AgentModel`.

## Implementation authority

| Concern | Owner |
|---|---|
| Command lifetime, wait budget, deadline, cancellation | `CommandJobManager` (`apps/vscode/src/sdk/command-job-manager.ts`) |
| Tool dispatch of `run_commands` | SDK `createShellTool` (`sdk/packages/core/src/extensions/tools/definitions.ts`) + the host executor |
| Agent loop / turns | `AgentRuntime` (`sdk/packages/agents/src/agent-runtime.ts`) |
| Session/task lifecycle | `LocalRuntimeHost` (`sdk/packages/core/src/runtime/host/local-runtime-host/`) and the extension adapter (`apps/vscode/src/sdk/`) |
| Chat-row rendering | webview presentation only — it never re-derives the verdict |

## Driving it (exact recipe)

1. Redirect `HOME`, `CLINE_DIR`, `CLINE_SESSION_DATA_DIR` into a fresh temp root the run owns;
   create a workspace directory inside it.
2. Build the host executor on top of the **real** `CommandJobManager`
   (`manager.start({command, cwd, waitBudgetMs, executionDeadlineMs}, context)` → `{jobId, state, …}`),
   and pass it to `createShellTool(...)` exactly as production does.
3. Drive a real `AgentRuntime` with a scripted model that emits one `run_commands` tool call, then
   a finishing turn. Only the model transport is replaced.
4. Observe the **authoritative terminal state**: await the job's `terminalPromise`, or poll
   `manager.status({jobId, waitMs})` until `snapshot.state !== "running"`. Record
   `{jobId, terminalState, exitCode, stdout, elapsedMs}`.
5. Record the resulting task state: the runtime snapshot status (`idle` / `running` / `failed`),
   the host session record status, and the dispatch count of `tool-finished` events.
6. Correlate: the `jobId` must belong to *this* run's manager instance and *this* run's session id.

## Expected observable behavior

- The command produces its effect on the filesystem (or a real exit code) inside the run workspace.
- The job reaches exactly one terminal state, and the terminal state matches what the process did.
- A `RUNNING` result is **not** a failure: the wait budget may expire while the command continues;
  the host still owns the job and still settles it.
- After the command settles, the task can continue (a further turn executes) or stop, and the host
  state agrees with the runtime state.

## Invariants

1. `RUNNING` is not a failure.
2. The host may stop waiting without stopping the command, but it never stops owning it.
3. Cancellation is idempotent.
4. The execution deadline is host-authoritative; a caller cannot extend it.
5. The terminal outcome reflects **why the host initiated termination**, not what the child did.
6. A successful exit code alone does not establish the intended application behavior — the
   terminal state, the side effect, and the resulting task state must all agree.

## Evidence sources

- `CommandJobManager.status(...)` snapshot: `jobId`, `state`, `exitCode`, `stdout`, `elapsedMs`.
- The file/dir the command actually produced, plus its digest.
- `AgentRuntime` snapshot + `tool-finished` event count.
- Host session record status.

## Known limitations

- The headless seam exercises the **host** boundary, not the chat row: the rendered terminal pill
  is presentation and is not proven by this feature.
- The macOS sandbox must be disabled in this harness context, so the command is not sandboxed here.
- The model boundary is deterministic; nothing here proves model behavior.

## Qualification status

`PRODUCTION_SEAM_QUALIFIED` — **command-job boundary only** (the pilot of
`ACT-CLINEMM-APPLICATION-VERIFICATION-01`, evidence `docs/acts/ACT-CLINEMM-APPLICATION-VERIFICATION-01/evidence/`).

**Covered by the recorded run:** the REAL `CommandJobManager.start(...)` ran a real child process;
the **authoritative** terminal settlement was observed (`terminalState=exited`, `exitCode=0`, a
stable `jobId`), the produced artifact exists on disk with a matching digest, and the independent
verifier (`apps/vscode/src/dev/verify-clinemm/evidence.ts`) returned PASS.

**NOT covered (unqualified):**
- the **model-driven task submission** through `AgentRuntime` → `run_commands` (the pilot drove
  the command manager directly, not through the model's tool dispatch);
- the **chat-row terminal pill** (presentation — a screenshot would not establish host state
  anyway);
- the **live-provider** boundary.

**Reopen condition for the remaining boundary:** a GUI-capable session (to launch the debug
harness) or an authorized deterministic provider fixture wired at the model boundary.
