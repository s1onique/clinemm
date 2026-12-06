# ACT-CLINEMM-APPLICATION-VERIFICATION-03 — terminal report

**Terminal disposition: `APPLICATION_VERIFICATION_NOTIFICATION_CONTINUATION_QUALIFIED`**

Subject head: `78bd57b6a781b64a57626e61dd14cc24383cef8f` (the implementation and the
qualification runner). Entry head: `6ce00689f`.

Evidence class: **SYNTHETIC_REAL** — the model transport is deterministic; every other
boundary is the real production one.

## 1. Did a real background-job notification autonomously wake the application?

**Yes.** A real background command settled while the application was legitimately waiting,
the production notification authority admitted the terminal notification, and the production
wake resumed the same logical application task. The continuation was then consumed by the
model, the obligation was settled by the real host verifier, and the application reached
authoritative durable completion.

The positive receipt, read back from the authorities:

| Fact | Observed value |
|---|---|
| Command-job identity | `cmd_mxbe26zx0qgtdzo3` |
| Envelope returned to the model | `initialState = "running"` (a genuine RUNNING envelope) |
| Waiting state (observed **before** the release) | `commandStillActive = true`, `notificationAdmitted = false`, `taskCompleted = false`, `outstandingObligation = "root"`, `modelRequestsWhileWaiting = 4` |
| Terminal settlement (read from the REAL `CommandJobManager`) | `state = "exited"`, `exitCode = 0` |
| Notification admission verdict | `"drained"` — the REAL `BackgroundNotifyCoordinator`'s own Elm-policy verdict |
| Owner triple the notification was admitted under | this task's own session id / task id |
| Continuation requested / accepted | `true` / `true` (delivery read from the coordinator's own `wasWakeDelivered` authority) |
| Production wake prompt | captured verbatim; names the same job — `"A background command you asked to be notified about has reached a terminal state. … Job: cmd_mxbe26zx0qgtdzo3 … State: exited … ExitCode: 0"` |
| Model-visible terminal outcome | the model issued `command_status` for the SAME job id and received `state = "exited"`, `exitCode = 0`; the tool-call id is in `modelVisibleToolResults` |
| TWL settlement | `verdict = "verified"`, `itemState = "verified"`, `receiptCount = 1`, durable `revision = 9` == `committedRevision = 9` |
| Authoritative application completion | `runtimeStatus = "completed"`, `completionHeld = false`, `completionAccepted = true`, `terminalDisposition = "completed"`, `terminalReason = "parent_completion_authorized"` |
| Artifact | the preserved artifact contains exactly `AV3-<invocationId>-ENTRY` / `AV3-<invocationId>-EXIT` (derived from the invocation identity ALONE, so knowable before the drive) |
| Cleanup | `cleanupErrors = []`; scratch root removed; environment restored |

## 2. Which production components actually executed?

In production order, all REAL:

1. the REAL TWL identity boundary (`attachTaskWorkLedgerForStartedSession`, no test-only grant);
2. the REAL `AgentRuntime` dispatching the REAL tools;
3. the model-callable ledger protocol (`createTaskWorkLedgerTool`): inspect → propose → select;
4. the PRODUCTION `run_commands` tool (`createVscodeRunCommandsTool`) with
   `notifyOnCompletion: true`, owning the production shell executor and the REAL
   `CommandJobManager`;
5. the REAL `CommandJobManager` running a REAL child process that settled only when the
   test-owned release barrier was lifted;
6. the REAL `BackgroundNotifyCoordinator` with the REAL Elm `background-notify-authority`
   policy kernel, admitting the terminal notification;
7. the production wake dispatch (`dispatchAndTrackWake` → `enqueueTerminalWake`) into the
   runtime's real pending-prompt queue;
8. the runtime's own `consumePendingUserMessage` seam, read at the top of each agent loop
   iteration (`sdk/packages/agents/src/agent-runtime.ts:6616`);
9. the PRODUCTION `command_status` tool (`createCommandStatusTool`) — the post-wake retrieval;
10. the REAL Elm kernel committing the obligation;
11. the REAL host verifier settling it (`verdict = verified`);
12. the REAL durable sidecar state (`SidecarTWLSnapshotStore`);
13. the REAL completion authority (`taskWorkLedgerCompletionGate`) holding and then accepting.

The ONLY replaced boundary is the **model transport** — a deterministic scripted model, which
controls the model's DECISIONS and never the runtime lifecycle outcomes.

## 3. What established that the notification caused continuation?

Not chronology — a **controlled contrast** plus the observation of six distinct events.

**The control run (N2).** The wake **delivery** was withheld; everything else was unchanged.
The background command still SETTLED (`exited`, exit code 0), the notification was STILL
ADMITTED (verdict `"drained"`, this task's owner triple), and the continuation was STILL
REQUESTED — but the delivery was never acknowledged, the production wake prompt never reached
the model, the model never issued the post-wake `command_status`, and the application could
not complete (`completionAccepted = false`, `terminalDisposition = null`, TWL verdict not
`verified`). The difference between the two runs is therefore attributable to the delivery,
not to the settlement.

**The six distinct events**, observed separately and never conflated:

| Event | How it was observed |
|---|---|
| Notification emitted | the job settled in the REAL manager |
| Notification admitted | the coordinator's own audit verdict (`drained`) |
| Continuation requested | the production dispatch callback was invoked |
| Continuation accepted | the coordinator's own `wasWakeDelivered(jobId)` authority |
| Execution actually resumed | the production wake prompt observed **inside** the model's request, matched by the coordinator's own formatter prefix |
| Result delivered to the model | the `command_status` tool result present in `modelVisibleToolResults` |

The driver never called `resume()`, `continue()`, `run()` or `submitTask()` after the waiting
condition was established, and never injected an artificial user message. It only lifted its
own process-control barrier and awaited the runtime's own result.

## 4. Was execution ownership correctly conserved?

**Yes.** The ownership witnesses exercise the REAL `BackgroundNotifyCoordinator` — the same
class and the same `consumeTerminal` admission entry point the positive journey uses — with
REAL markers, REAL owner triples and the REAL Elm policy.

- **O1 duplicate delivery:** the same terminal fact delivered twice through the REAL
  admission entry. First: `"drained"`, exactly ONE wake. Second: `"no_marker"` (the marker
  was consumed) and NO additional wake — the wake count stays 1. The exactly-once invariant
  holds at the exercised seam.
- **O2 foreign / stale ownership:** a marker registered under ANOTHER isolated session's
  owner triple, consumed while this task is the active owner. Verdict `"owner_mismatch"`; the
  marker is RESTORED, not consumed; NO wake dispatched; the foreign obligation remains
  recoverable under its own owner while this task's unconsumed count stays 0. The production
  ownership key is `ownerKey(sessionId, taskId)` and carries **no epoch field** — so "stale"
  is expressed exactly the way production expresses it. No epoch field was invented.
- **O3 cancellation boundary:** the user-equivalent cancellation is modelled by the production
  transport reporting `session_gone`. The wake was LOST — the coordinator recorded
  `wake_dispatch_session_gone` and `wasWakeDelivered` is false. Explicit cancellation is NOT
  reinterpreted as permission for autonomous continuation. The terminal fact survives the lost
  wake as a **receipt** (`consumeTerminalReceipt` → `"resolved"`, `terminalState = "exited"`,
  `exitCode = 0`), so it remains recoverable through the canonical `command_status` route and
  no new recovery policy was introduced.
- **O4 settlement race:** the terminal fact published twice CONCURRENTLY. Exactly ONE racing
  delivery was admitted; the other observed the marker ABSENT. Exactly ONE wake was dispatched
  and the terminal progress was NOT lost (the wake carries `State: exited` / `ExitCode: 0`).

The scope rule was honoured: where an existing production witness already proves an invariant
at the identical seam (BCNT-08 for exactly-once; BCNT-05 and BCNT-WIRE-02 for owner mismatch),
its evidence is reused and only the composition is established here.

## 5. Did the model receive the correlated terminal outcome?

**Yes.** After the wake, the model issued the ordinary `command_status` observation for the
SAME job id and received `state = "exited"`, `exitCode = 0`; that tool-call id appears in
`modelVisibleToolResults`. This is the **post-wake** retrieval — explicitly distinguished from
polling-driven continuation: the notification was admitted and the continuation requested
before any model-issued status lookup.

## 6. Did TWL authorize durable application completion?

**Yes.** The REAL host verifier settled the child obligation (`verdict = verified`,
`itemState = verified`, `receiptCount = 1`). The remaining semantic root obligation was
settled by explicit attestation through the authorized model-callable protocol. The REAL
completion gate then ACCEPTED, and the ledger durably committed the terminal disposition
`completed` with reason `parent_completion_authorized`. The verifier independently re-read
the preserved durable snapshot and required the verdict, the item state, the revision and the
receipt to agree with it.

## 7. What happened under duplicate, stale and cancelled ownership conditions?

Covered in §4: duplicate → refused at admission, no second wake; foreign/stale owner →
`owner_mismatch`, marker restored, no wake; cancelled owner → wake LOST, no autonomous
continuation, terminal fact retained as a receipt; concurrent settlement → admitted once,
progress not lost.

## 8. Could the journey be repeated without operator intervention?

**Yes.** The recipe is documented in the existing `verify-clinemm` skill
(`.cline/skills/verify-clinemm/features/f1-task-command-job-lifecycle.md`, "Level 4") with
one exact executable command:

```bash
cd apps/vscode && bunx vitest run --config vitest.config.verify-clinemm.ts \
  src/dev/verify-clinemm/__tests__/verify-clinemm.notification-journey.test.ts
```

The only prerequisites beyond the documented ones are the generated
`apps/vscode/src/shared/proto/` tree (`bun run protos`), the built Elm TWL kernel, and `node`
on `PATH`. No operator action is required at any point of the drive.

## 9. Which existing Control Glass primitives were reused?

Invocation identity and exclusive per-invocation evidence namespaces; canonical filesystem
containment (`isCanonicallyInsideRoot`); source/build identity (`repositoryHead`,
`extensionVersion`, `twlKernelDigest`, `sdkBuildDigest`); artifact markers and digests
(`sha256OfFile`); command outcome consistency; durable-state parsing (`parseDurableSnapshot`,
now exported for reuse); completion authorization; cleanup and environment conservation; the
REAL `AgentRuntime` dispatch, the REAL `run_commands` tool, the REAL `CommandJobManager`, the
REAL TWL session-host binding and the REAL completion gate.

The verifier was extended **narrowly**: `verifyNotificationJourneyEvidence` reuses the
qualified primitives rather than copying them, and no new verifier, evidence framework,
runtime driver architecture or skill-discovery mechanism was created.

## 10. What remains unqualified?

Stated explicitly, not implied:

- **The live `sdkHost.send` leg.** The wake transport is the coordinator's real dispatch
  boundary feeding the runtime's real pending-prompt queue
  (`consumePendingUserMessage`). A live `sdkHost.send` into a running VS Code extension
  host is **not** exercised.
- **GUI / webview presentation** — `NOT_EXECUTED` (no GUI session in this workspace).
- **Live-provider decision quality** — `NOT_EXECUTED` (the model transport is deterministic).
- **A live user cancel click.** The cancellation witness models cancellation as the
  transport's `session_gone` acknowledgement — the production contract's own signal — not as a
  user gesture.
- **The pre-existing `AGCONT-CTL-03` failure** in
  `background-command-agent-continuation01.agcont01.test.ts` (expects phase `"streaming"`,
  observes `"resumable"`). Verified **pre-existing**: it fails identically at the predecessor
  commit `6ce00689f` with this ACT's changes reverted. This ACT does not reopen it and does
  not claim a regression.
- **The `BCNT` suite's 8 failures on this substrate** (including the core `BCNT-01`). Its
  wake-path cases use a FAKE supervisor — never a real child process — so they cannot
  exercise the real terminal path here; this ACT's positive journey exercises the REAL path
  and passes. Recorded, not claimed as a regression.

## 11. Executable qualification gates (direct receipts)

| Gate | Command | Result |
|---|---|---|
| Notification-driven positive witness + causal discriminator + ownership + verifier negatives | `node ./node_modules/vitest/vitest.mjs run --config vitest.config.verify-clinemm.ts src/dev/verify-clinemm/__tests__/verify-clinemm.notification-journey.test.ts` | **13/13 passed** (N1, N2, O1–O4, V-N1…V-N7), 14175 ms |
| Existing verify-clinemm suite (all six files) | `node ./node_modules/vitest/vitest.mjs run --config vitest.config.verify-clinemm.ts` | **79/79 passed**, 6 files, 19.16 s |
| Canonical TypeScript typecheck | `cd apps/vscode && bunx tsc --noEmit` | **exit 0** (after the fix below) |
| Feature-map consistency check | `bun .cline/skills/verify-clinemm/scripts/check-feature-map.ts` | **OK (3 features, 3 ids)**, exit 0 |
| Git diff check | `git status --short` | **clean** at the committed subject |
| Canonical Leamas validation | `leamas ledger validate` | **PASSED** |
| Notification/continuation production bridge witnesses | `terminal-wake-queue-consumer-probe01.twqc01.test.ts` | **7/7 passed** (the same file as AGCONT01; the single failure is the pre-existing AGCONT-CTL-03, verified identical at the predecessor commit) |
| Execution-ownership / abort regression witnesses | `background-command-agent-continuation01.agcont01.test.ts` | **6/7 passed**; AGCONT-CTL-03 fails identically at `6ce00689f` with this ACT's changes reverted → **pre-existing**, not a regression |

**One real defect was found and fixed by the typecheck gate** (not by inspection): the
notification application record did not carry the completion-hold observation, so the record
could not distinguish "the completion authority held" from "no hold was ever consulted". The
fix (`78bd57b6a`) carries the hold observed at the model boundary, exactly as the connected
journey does.

## 12. Timings actually measured

Monotonic wall clock, with observation boundaries that genuinely existed:

| Interval | Observed |
|---|---|
| Drive time (whole journey) | 178 ms |
| Settlement → notification admission | 44 ms |
| Notification admission → resume (whole remaining drive) | 178 ms |
| Ownership witnesses (O1–O4) | 59 ms total |
| N1 positive witness | 200–450 ms per journey |
| N2 control witness | 10116 ms (dominated by its bounded 2 s park) |
| Full verify-clinemm suite | 19.16 s |
| Manual interventions | **0** — no driver-issued continuation requests, no model polls before the authorized wake |
| Driver-issued continuation requests after the waiting condition | **0** |

No performance threshold is asserted: the ACT's target is causal correctness, and no existing
product requirement establishes one.

## 13. Publication and canonical ledger state

- **Local publication:** the implementation and this report are committed on `main` at
  `78bd57b6a781b64a57626e61dd14cc24383cef8f`. No force-push was used and no qualified
  historical commit was rebased. The protected stash and preservation branches were left
  untouched.
- **Remote publication:** not attempted by this ACT — no remote credential was exercised. Local
  qualification and remote publication are reported as separate facts.
- **Canonical Leamas disposition:** the ledger validates (`leamas ledger validate` → PASSED).
  The successor evidence for this ACT is registered through the canonical `leamas` CLI against
  the existing ACT item; no new ledger was created and the legacy board was not touched.
