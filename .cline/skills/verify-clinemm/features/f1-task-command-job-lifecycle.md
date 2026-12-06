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
- For the model-driven path only: a deterministic model transport (the only boundary a run may
  replace without separate authorization). The bounded pilot does **not** drive a model at all —
  it drives the REAL `CommandJobManager` directly, so this precondition is `NOT_EXECUTED`.

## Implementation authority

| Concern | Owner |
|---|---|
| Command lifetime, wait budget, deadline, cancellation | `CommandJobManager` (`apps/vscode/src/sdk/command-job-manager.ts`) |
| Tool dispatch of `run_commands` | SDK `createShellTool` (`sdk/packages/core/src/extensions/tools/definitions.ts`) + the host executor |
| Agent loop / turns | `AgentRuntime` (`sdk/packages/agents/src/agent-runtime.ts`) |
| Session/task lifecycle | `LocalRuntimeHost` (`sdk/packages/core/src/runtime/host/local-runtime-host/`) and the extension adapter (`apps/vscode/src/sdk/`) |
| Chat-row rendering | webview presentation only — it never re-derives the verdict |

## Driving it (exact recipe)

### Level 1 — direct production-seam probe (fast diagnosis)

1. Redirect `HOME`, `CLINE_DIR`, `CLINE_SESSION_DATA_DIR` into a fresh temp root the run owns;
   create a workspace directory inside it.
2. Build the host executor on top of the **real** `CommandJobManager`
   (`manager.start({command, cwd, waitBudgetMs, executionDeadlineMs}, context)` → `{jobId, state, …}`),
   and pass it to `createShellTool(...)` exactly as production does.
3. Drive a real `AgentRuntime` with a scripted model that emits one `run_commands` tool call, then
   a finishing turn. Only the model transport is replaced.

   **The bounded pilot executes steps 1, 2 and 4 only** — against the REAL `CommandJobManager`
   directly. Step 3 (the model-driven dispatch) and step 5 (the resulting task state) are
   `NOT_EXECUTED`; see the qualification status below.
4. Observe the **authoritative terminal state**: await the job's `terminalPromise`, or poll
   `manager.status({jobId, waitMs})` until `snapshot.state !== "running"`. Record
   `{jobId, terminalState, exitCode, stdout, elapsedMs}`.
5. Record the resulting task state: the runtime snapshot status (`idle` / `running` / `failed`),
   the host session record status, and the dispatch count of `tool-finished` events.
6. Correlate: the `jobId` must belong to *this* run's manager instance and *this* run's session id.

### Level 2 — connected runtime/application journey (the qualified level)

This level proves that ONE task traverses the runtime, the tool dispatch, the command-job
settlement, the ledger verification and the application completion. It replaces only the
model transport.

The driver is `apps/vscode/src/dev/verify-clinemm/connected-journey.ts`
(`runConnectedJourney`), the independent verifier is `verifyConnectedJourneyEvidence` in the
same module, and the witnesses are
`apps/vscode/src/dev/verify-clinemm/__tests__/verify-clinemm.connected-journey.test.ts`.

**The exact command a future agent runs:**

```bash
cd apps/vscode && bunx vitest run --config vitest.config.verify-clinemm.ts \
  src/dev/verify-clinemm/__tests__/verify-clinemm.connected-journey.test.ts
```

The recipe it executes:

1. Allocate the invocation identity and the evidence namespace **before** the drive
   (`allocateInvocation`), so the verifier's criteria are independent of the captured record.
2. Redirect `HOME`, `CLINE_DIR`, `CLINE_SESSION_DATA_DIR` into a run-owned scratch root and
   enable the ledger (`CLINEMM_TASK_WORK_LEDGER=1`, `CLINEMM_TWL_SEMANTIC_ATTESTATION=1`,
   `CLINEMM_EXPERIMENTAL_SANDBOX=off`).
3. Attach the ledger at the ordinary identity boundary
   (`attachTaskWorkLedgerForStartedSession`) — no test-only observation grant.
4. Build the **production** tools: `createVscodeRunCommandsTool` (which owns the production
   shell executor and the real `CommandJobManager`), `createCommandStatusTool` (the deferred
   terminal observation) and `createTaskWorkLedgerTool` (the model-callable ledger protocol).
5. Submit the task through the **real** `AgentRuntime` with a deterministic scripted model
   that drives the ordinary tool protocol: inspect → propose the artifact obligation →
   select it → `run_commands` → `command_status` → request the verification → finish.
6. Observe the identities from their authorities: the tool-call id and job id the tool
   returned, the job id and terminal state the `command_status` observation reported, the
   ledger item state, the committed revision, the verification receipt, the durable sidecar
   revision/item state and the application terminal state.
7. Preserve the produced artifact and the durable snapshot into the invocation's evidence
   namespace, so the verifier can re-read their bytes independently of the run.
8. Judge the captured record with `verifyConnectedJourneyEvidence`, whose criteria come from
   the run request — never from the record.

The two levels stay distinguishable: Level 1 is the fast direct-seam probe; Level 2 is the
connected journey and is the only level that may claim "the application journey ran".

### Level 3 — authoritatively completed application journey

Level 2 plus the REAL application completion authority: the outstanding-work hold is
witnessed at the model boundary, the remaining obligation is settled through the authorized
model-callable protocol, and the authority ACCEPTS with a durable terminal disposition
(`completed` / `parent_completion_authorized`).

**The exact command a future agent runs:**

```bash
cd apps/vscode && bunx vitest run --config vitest.config.verify-clinemm.ts \
  src/dev/verify-clinemm/__tests__/verify-clinemm.completion-authority.test.ts
```

### Level 4 — notification-driven autonomous continuation

Level 3 PLUS the **notification** mechanism: the task continues not because the model asked
for another turn, but because a REAL background job's terminal notification was admitted by
the production notification authority and caused an authorized continuation.

**The exact command a future agent runs:**

```bash
cd apps/vscode && bunx vitest run --config vitest.config.verify-clinemm.ts \
  src/dev/verify-clinemm/__tests__/verify-clinemm.notification-journey.test.ts
```

The driver is `apps/vscode/src/dev/verify-clinemm/notification-journey.ts`
(`runNotificationJourney`), the independent verifier is `verifyNotificationJourneyEvidence`
in the same module, and the witnesses are in the file named above.

**Required setup (beyond §Preconditions):**

- `apps/vscode/src/shared/proto/` must exist — it is generated. Run `bun run protos` from
  `apps/vscode` if the `@shared/proto/cline/*` imports fail to resolve.
- The Elm TWL kernel must be built (see `../SKILL.md` §2a); the ledger seam loads it.
- `node` must be on `PATH` (`export PATH="$HOME/.bun/bin:/opt/homebrew/bin:$PATH"`).

**The recipe it executes:**

1. Allocate the invocation identity and the evidence namespace **before** the drive, so the
   verifier's criteria are independent of the captured record.
2. Redirect `HOME`, `CLINE_DIR`, `CLINE_SESSION_DATA_DIR` into a run-owned scratch root and
   enable the ledger (`CLINEMM_TASK_WORK_LEDGER=1`, `CLINEMM_TWL_SEMANTIC_ATTESTATION=1`,
   `CLINEMM_EXPERIMENTAL_SANDBOX=off`). Initialize the real `HostProvider` / `StateManager`
   against that root — the production `run_commands` tool reads the terminal profile through
   them.
3. Attach the ledger at the ordinary identity boundary
   (`attachTaskWorkLedgerForStartedSession`) — no test-only observation grant.
4. Build the **production** tools: `createVscodeRunCommandsTool` with the REAL
   `BackgroundNotifyCoordinator` wired in, `createCommandStatusTool` and
   `createTaskWorkLedgerTool`.
5. The scripted model opts into the notification contract the way a real model does —
   `notifyOnCompletion: true` **in the tool-call input** (the SDK's `run_commands`
   definition reads it there and mirrors it onto the tool metadata; the VS Code tool then
   reads `context.metadata.notifyOnCompletion`). The production path arms the notify marker
   under the LAUNCH-TIME owner triple.
6. The command is a **test-owned release barrier**: a real child process polls for a release
   file and only then produces the artifact and exits. It must cross the wait budget, so the
   tool returns a genuine `RUNNING` envelope. No arbitrary sleeps, no unbounded waits.
7. Observe the **legitimate waiting state at the authority** (before the release): the job is
   still `running`, no notification has been admitted, the task has not falsely completed, and
   the outstanding obligation is conserved. This is the control that proves the continuation
   was not a coincidence.
8. Release the barrier. The driver does **not** wake the application: it only lifts its own
   process-control fixture and then waits.
9. Observe the **notification chain** as six DISTINCT events, never as one: the job settled →
   the coordinator **admitted** the terminal notification (its own verdict) → a continuation was
   **requested** → the transport **accepted** it → the production wake prompt **reached the
   model** → the model received the correlated terminal outcome.
10. The model then issues the ordinary `command_status` observation for the SAME job id — the
    post-wake retrieval, not the cause of the wake.
11. The REAL host verifier settles the obligation, the completion gate holds and then accepts,
    and the durable terminal disposition is committed.
12. Judge the captured record with `verifyNotificationJourneyEvidence`, whose criteria come
    from the run request — never from the record.

**Behavioural assertions (the ones that carry the qualification):**

- The command returned a genuine `RUNNING` envelope and later an authoritative terminal
  settlement (`exited`, exit code 0) read from the REAL `CommandJobManager`.
- While waiting: the command was still active, NO notification was admitted yet, and the
  outstanding obligation was conserved.
- The notification was admitted under THIS task's owner triple with the coordinator's own
  verdict, a continuation was requested and accepted, and the production wake prompt
  actually reached the model.
- The model received the correlated terminal outcome through `command_status`.
- The TWL verdict is `verified`, the durable committed state agrees with the receipt, and the
  durable terminal disposition is `completed` / `parent_completion_authorized`.
- Cleanup discharged with no errors; the evidence namespace survives cleanup.

**Evidence location:** the invocation's evidence namespace (inside the declared evidence root)
holds `notification.<invocationId>.evidence.json`, the preserved artifact and the preserved
durable TWL snapshot. Set `VERIFY_CLINEMM_EVIDENCE_DIR=<dir>` to pin a durable destination.

**Applicable ownership constraints:** the ownership key is `ownerKey(sessionId, taskId)` and
carries **no epoch field** — a stale notification is expressed as a marker under a DIFFERENT
owner triple, never as an epoch. The admission is exactly-once (the marker read/delete is
synchronous), so a duplicate terminal event cannot grant a second continuation. A lost wake
does not authorize a release and does not make the originator a woken turn.

**Actual exercised boundaries:** the real `AgentRuntime` dispatch; the real
`createVscodeRunCommandsTool` factory; the real `CommandJobManager` and a real child process;
the real `BackgroundNotifyCoordinator` with the real Elm `background-notify-authority` policy;
the real wake dispatch into the runtime's real pending-prompt queue
(`consumePendingUserMessage`); the real TWL host verifier; the real sidecar durable snapshot;
the real completion gate.

**Unqualified boundaries:** the wake transport is the coordinator's real dispatch boundary
feeding the runtime's real pending-prompt queue — a live `sdkHost.send` into a running
extension host is **not** exercised; the GUI/webview presentation is **not** exercised; the
live-provider decision quality is **not** exercised (the model transport is deterministic);
and the cancellation witness models cancellation as the transport's `session_gone`
acknowledgement rather than a live user cancel click.

**Cleanup procedure:** the driver disposes the ledger binding, disposes the `CommandJobManager`,
restores every modified environment variable and removes its own scratch root. The evidence
namespace is outside the scratch root and survives. Only resources this run created are
removed.

**One fact worth knowing before writing a new driver:** the wake reaches the model through the
runtime's own pending-prompt seam, which is read at the top of each agent loop iteration. A
driver that parks inside the model's `stream()` will **deadlock** — the iteration can never
complete, so the loop never reaches the boundary that consumes the wake. Park inside the
TOOL call instead, so the iteration completes and the runtime picks the wake up.

### Level 5 — application-host background-wait continuation

Level 4 PLUS the **host wait boundary**. Level 4 proves that a notification was admitted and
delivered; it does not prove that an application task which was **parked** in the production
background-wait condition was resumed by the production notification path ALONE.

**The exact command a future agent runs:**

```bash
cd apps/vscode && bunx vitest run --config vitest.config.c2-4-c-bridge.ts \
  src/sdk/__tests__/application-host-continuation01.avhc01.c24-c-bridge.test.ts
```

This stream is the C2.4-C bridge (not `vitest.config.verify-clinemm.ts`): the witness drives
the REAL `LocalRuntimeHost` from the SDK, which the bridge config reaches through its
`@cline-internal/core/runtime/host/local-runtime-host` alias.

**The recipe it executes:**

1. Start a REAL `LocalRuntimeHost` session and submit the task through the real production
   entry point (`host.runTurn(...)`).
2. The model issues the REAL `run_commands` tool — the production
   `createVscodeRunCommandsTool` factory, `backgroundExec` mode, with the REAL
   `CommandJobManager` and the REAL `BackgroundNotifyCoordinator` wired in — and opts in with
   `notifyOnCompletion: true` **in the tool-call input**.
3. The real manager spawns the child. The command does not settle yet: the test owns only the
   **child-process settle barrier**, and decides nothing about how the application waits.
4. The tool returns a genuine `RUNNING` envelope to its caller. It is **asserted, never
   intercepted or delayed**.
5. The application is now PARKED. Observe that condition at its authoritative boundary: the
   REAL manager's own `status()` projection says `running`, the job is still in the manager's
   active set, and the coordinator holds the notification obligation. The RUNNING handoff must
   be observed **before** the marker is asserted — the marker is registered inside the tool's
   RUNNING branch, which only runs after the tool's own `await manager.start(...)` returns.
6. Release the barrier. The real command settles and the real manager emits its canonical
   `command_job_terminal_committed` terminal fact.
7. The **production** consumer — the run_commands tool's own terminal listener — calls
   `consumeTerminal`. The witness must NOT call it: a second call legitimately sees
   `no_marker` and would double-consume the obligation.
8. The production wake callback (the real `buildSdkControllerEnqueueTerminalWake` factory)
   delivers the correlated wake into the real host transport; the real queue admits it and the
   host's own drain authorizes the continuation. **No driver-issued resume, continue, run or
   submit happens here.**
9. The model receives the correlated wake prompt and consumes the original terminal outcome
   (the job id, the terminal state and the exit code).

**The discriminator (the applicable negative control):** the same sequence with ONLY the
notification **delivery route** withheld. The job still settles and the notification is still
admitted under the same owner triple, but no continuation occurs and the application stays
parked. This attributes the continuation to the delivery, not to the settlement.

**Causality by production identity:** one job id links the minted job, the wake delivery, the
owner triple the coordinator admitted under (read from the coordinator's own audit sink) and
the continuation capture seams; the admission verdict, the transport acknowledgement, the
continuation authorization, the runtime execution and the model consumption are five DISTINCT
observations.

**Actual exercised boundaries:** the REAL `LocalRuntimeHost`; the REAL
`PendingPromptsController` and its drain; the REAL `BackgroundNotifyCoordinator` with the
real Elm policy; the REAL `CommandJobManager`; the REAL `createVscodeRunCommandsTool`; the
REAL `buildSdkControllerEnqueueTerminalWake`; the production pending-prompt capture ring
(C4–C8); the real agent seam.

**Unqualified boundaries:** the child process is a deterministic double at the manager's
`spawnFactory` seam (the manager's own admission, wait budget, deadline, terminal
classification and lifecycle emission all run, but no OS process is spawned); the macOS
Seatbelt sandbox is bypassed with the break-glass `CLINEMM_EXPERIMENTAL_SANDBOX=off`, so the
sandboxed spawn path is **not** exercised; the model transport is scripted, so live-provider
decision quality is **not** exercised; the GUI/webview presentation and the live-provider
boundary are **not** exercised; and a live `sdkHost.send` into a running extension host is
**not** exercised.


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

`REAL_PRODUCTION_SEAM` — **command-job boundary only**. Evidence class: `REAL_PRODUCTION_SEAM`
(the recorded production-seam run) plus `SYNTHETIC` (the verifier counterexamples). The
predecessor run is recorded under `docs/acts/ACT-CLINEMM-APPLICATION-VERIFICATION-01/evidence/`;
the corrected run is recorded under
`docs/acts/ACT-CLINEMM-APPLICATION-VERIFICATION-01-CORRECTION-01/evidence/`.

**Covered by the recorded run (REAL_PRODUCTION_SEAM):** the REAL `CommandJobManager.start(...)`
ran a real child process; the **authoritative** terminal settlement was observed
(`terminalState=exited`, `exitCode=0`, a stable `jobId`); the produced artifact exists on disk
with a matching digest AND the declared content markers; and the independent verifier
(`apps/vscode/src/dev/verify-clinemm/evidence.ts`) returned PASS — with expectations derived
from the run request and the authoritative build identities, **not** from the evidence record.

**NOT covered (`NOT_EXECUTED`):**
- the **model-driven task submission** through `AgentRuntime` → `run_commands` (the pilot drove
  the command manager directly, and no model was driven at all);
- the **causally connected application task journey** — the pilot composes observations across
  independently driven seams rather than running one task end to end;
- the **chat-row terminal pill** (presentation — a screenshot would not establish host state
  anyway);
- the **live-provider** boundary.

**Reopen condition for the remaining boundary:** a deterministic provider fixture wired at the
model boundary and driven through the real `AgentRuntime`.
