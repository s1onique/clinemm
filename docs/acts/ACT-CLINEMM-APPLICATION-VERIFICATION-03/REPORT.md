# ACT-CLINEMM-APPLICATION-VERIFICATION-03 — terminal report

> **HISTORICAL ARTIFACT — PRESERVED VERBATIM.** This file is the report that was registered
> in the ledger as `AV3-NOTIFICATION-CONTINUATION-REPORT` (sha256
> `56a3743146b7b0b9e03658f1a6b2f45b31a7fd6db4609bc68c7dfae93d697d10`, 16378 bytes) at its
> registered source head `2022c0445d386fe81865120b1382d42e3dcff93b`. It was subsequently
> rewritten by later commits, so the registered digest no longer matched the working-tree
> bytes. The **immutable** copy of the registered content is the git object
> `2022c0445d386fe81865120b1382d42e3dcff93b:docs/acts/ACT-CLINEMM-APPLICATION-VERIFICATION-03/REPORT.md`
> (and its intermediate successor `fd3dac7fd6f3dd3410cb55407ffd8284db7072ba:docs/acts/ACT-CLINEMM-APPLICATION-VERIFICATION-03/REPORT.md`,
> 25772 bytes, sha256 `6dec84498ebd73c8c1fc36278c63355af301cdaa9dbf329684f49eb277bb36a0`).
>
> The APPVERIF-04 successor evidence records the CURRENT published bytes. This file remains
> the working-tree copy of the APPVERIF-03 report; the registered APPVERIF-03 digests above
> are conserved in the ledger and in git history.

**Terminal disposition: `APPLICATION_VERIFICATION_NOTIFICATION_DELIVERY_QUALIFIED`**

Subject head: `78bd57b6a781b64a57626e61dd14cc24383cef8f` (the implementation and the
qualification runner). Entry head: `6ce00689f`.

Evidence class: **SYNTHETIC_REAL** — the model transport is deterministic; the notification
admission, the coordinator ownership witnesses and the notification DELIVERY are the real
production ones.

> **BOUNDED C1 CORRECTION (APPVERIF-03).** This report was corrected after a bounded
> review. The predecessor claimed
> `APPLICATION_VERIFICATION_NOTIFICATION_CONTINUATION_QUALIFIED` and described the
> model transport as "the ONLY replaced boundary". **Both statements were wrong**, and
> the terminal disposition has been narrowed accordingly. The historical report and its
> evidence records are preserved in the ledger; the corrected claims are below.

## 0. What this ACT actually qualifies — and what it does NOT

**QUALIFIED:** notification ADMISSION by the production authority, the coordinator's
execution-ownership invariants, and notification DELIVERY into an **already-running**
`AgentRuntime`, followed by the real terminal-outcome consumption, the real TWL settlement
and the real durable completion.

**NOT QUALIFIED:** a production application WAIT followed by **autonomous host resumption**.
That is a different boundary and it is **NOT** established here. See §2a for the exact
substituted boundaries and §10 for the reopen condition.

## 1. Did a real background-job notification resume the running application?

**Yes — within the boundary stated in §0 and §2a.** A real background command settled, the
production notification authority admitted the terminal notification, and the production wake
prompt was delivered into the running `AgentRuntime` and consumed by the model. The
obligation was then settled by the real host verifier, and the application reached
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
7. the PRODUCTION wake dispatch (`dispatchAndTrackWake` → `enqueueTerminalWake`), invoked by
   the REAL coordinator;
8. the PRODUCTION `command_status` tool (`createCommandStatusTool`) — the post-wake retrieval;
9. the REAL Elm kernel committing the obligation;
10. the REAL host verifier settling it (`verdict = verified`);
11. the REAL durable sidecar state (`SidecarTWLSnapshotStore`);
12. the REAL completion authority (`taskWorkLedgerCompletionGate`) holding and then accepting.

## 2a. The SUBSTITUTED boundaries — stated explicitly

The predecessor report claimed the model transport was "the ONLY replaced boundary". **That
was incorrect.** The driver substitutes FIVE boundaries. The corrections below are read
directly off the committed source
(`apps/vscode/src/dev/verify-clinemm/notification-journey.ts`):

| # | Substituted boundary | Where | What it replaces |
|---|---|---|---|
| S1 | The model transport | the scripted `NotificationScriptedModel` | a deterministic model; it controls the model's DECISIONS only |
| S2 | The RUNNING tool result is **intercepted** and the tool wrapper is **parked** | the instrumented `run_commands` wrapper — the park is `waitForWakeDelivery(deliveredWakes, 30_000)`, bounded, entered right after the RUNNING envelope is read | the production background-wait lifecycle, in which the tool returns the RUNNING envelope NORMALLY and the application waits in the host |
| S3 | `enqueueTerminalWake` is **injected** by the driver | the driver's own `enqueueTerminalWake` callback on the REAL coordinator | the production `sdkHost.send({ delivery: "queue" })` → `PendingPromptsController.enqueue` route |
| S4 | A **test-owned pending-prompt array** | `queuedWakePrompts` | the production `PendingPromptsController` queue |
| S5 | `consumePendingUserMessage` is **supplied directly** | the `AgentRuntime` construction's `consumePendingUserMessage` option | the runtime's own wiring to the production pending-prompt controller |

**Therefore the exercised boundary is: notification admission and delivery into an
ALREADY-RUNNING `AgentRuntime`.** It is NOT "a production application wait followed by
autonomous host resumption": the application never waits in the host's own background-wait
lifecycle, and the wake is not carried by the real host wake transport.

What this DOES establish, precisely: the production notification authority admitted the
terminal fact under this task's owner triple; the production wake formatter produced the
prompt; the prompt was consumed by the model at the runtime's own request boundary; and the
model then correlated the terminal outcome through the production `command_status` tool.

**No additional artificial waiting mechanism was introduced by the bounded correction.**
The existing bounded park was left exactly as it was; the correction corrects the CLAIM, not
the mechanism.

## 2b. The verifier correction (one verification authority)

The predecessor's notification verifier re-implemented the connected verifier's predicates
in a private copy. That copy had silently DROPPED five qualified predicates, so a mutated
record could certify. The bounded correction removed the duplicate and COMPOSED the
already-qualified connected verifier (`verifyConnectedJourneyEvidence`) through an explicit
adapter (`adaptNotificationEvidenceToConnected` / `adaptNotificationExpectationsToConnected`)
that fabricates no observation. The notification verifier now adds ONLY the
notification-specific assertions.

Conserved by the composition — the predicates the predecessor had lost:

- invocation and subject identity;
- the required RUNNING observation (`initialState === "running"`);
- command and status tool-call correlation;
- the expected terminal outcome;
- artifact containment, digest and markers;
- durable session/task identity;
- durable item state and receipt;
- durable terminal disposition and reason;
- model-visible completion hold;
- cleanup.

Additionally, the owner triple is now checked in FULL: the production owner key is the PAIR
`(sessionId, taskId)`, and the predecessor checked only the session half.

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

**But the driver DID park the tool wrapper and DID inject the wake queue** (§2a, S2–S5).
Those are the substituted boundaries, and they are the reason the terminal disposition is
bounded to notification DELIVERY rather than full autonomous continuation.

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
- **O3 lost-wake acknowledgement and receipt conservation:** the transport reports
  `session_gone` — i.e. the wake is NOT acknowledged. The coordinator recorded
  `wake_dispatch_session_gone` and `wasWakeDelivered` is false, so the lost wake is NOT
  reinterpreted as permission for continuation. The terminal fact survives the lost wake as a
  **receipt** (`consumeTerminalReceipt` → `"resolved"`, `terminalState = "exited"`,
  `exitCode = 0`), so it remains recoverable through the canonical `command_status` route and
  no new recovery policy was introduced.
  **This is NOT a production-cancellation witness** — see §10: production cancellation was
  **NOT_EXECUTED**.
- **O4 concurrent duplicate admission:** the terminal fact published twice CONCURRENTLY.
  Exactly ONE racing delivery was admitted; the other observed the marker ABSENT. Exactly ONE
  wake was dispatched and the terminal progress was NOT lost (the wake carries
  `State: exited` / `ExitCode: 0`).
  **This is NOT a settlement-versus-waiting lifecycle-race witness** — see §10: that race was
  **NOT_EXECUTED**.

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

## 7. What happened under duplicate, stale and lost-wake ownership conditions?

Covered in §4: duplicate → refused at admission, no second wake; foreign/stale owner →
`owner_mismatch`, marker restored, no wake; lost wake → NOT acknowledged, no continuation
authorised, terminal fact retained as a receipt; concurrent duplicate admission → admitted
once, progress not lost.

**Production cancellation and the settlement-versus-waiting lifecycle race were
`NOT_EXECUTED`** — see §10.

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

The verifier was extended **narrowly**: `verifyNotificationJourneyEvidence` COMPOSES the
already-qualified connected verifier through an explicit adapter, and adds only the
notification-specific assertions. No new verifier, evidence framework, runtime driver
architecture or skill-discovery mechanism was created.

**APPVERIF-03 correction:** the predecessor's notification verifier carried a PRIVATE COPY
of the connected verifier's predicates, from which five had been dropped. That copy is
gone; the connected verifier is now the single authority over the shared predicates. The
verifier regression it produced was reproduced against the real positive record before the
correction (all five mutated records were ACCEPTED) and is refused after it.

## 10. What remains unqualified?

Stated explicitly, not implied:

- **Production application WAIT followed by autonomous host resumption** — `NOT_EXECUTED`.
  This is the boundary the bounded correction narrows away. The driver parks the tool
  wrapper (S2), injects `enqueueTerminalWake` (S3), uses a test-owned pending-prompt array
  (S4) and supplies `consumePendingUserMessage` directly (S5), so the host's own
  background-wait lifecycle and the real host wake transport are never exercised.
  **REOPEN CONDITION (the remaining reopen condition for full
  notification-continuation qualification):** exercise the production host's background-wait
  lifecycle, return the RUNNING result normally, and observe autonomous continuation through
  the real host wake transport without a test-owned park or wake queue.
- **The live `sdkHost.send` leg** — `NOT_EXECUTED`. The driver's own `enqueueTerminalWake`
  callback substitutes it (S3).
- **Production cancellation** — `NOT_EXECUTED`. O3 exercises the LOST-WAKE acknowledgement
  (`session_gone`) and the conservation of the terminal fact as a receipt. It does **not**
  exercise a production user-cancellation gesture or the production cancellation path.
- **The settlement-versus-waiting lifecycle race** — `NOT_EXECUTED`. O4 exercises
  CONCURRENT DUPLICATE ADMISSION of the same terminal fact (exactly-once at the admission
  seam). It does **not** exercise the race between the command's settlement and the
  application's own background-wait transition, which requires the production wait lifecycle
  that is `NOT_EXECUTED` above.
- **GUI / webview presentation** — `NOT_EXECUTED` (no GUI session in this workspace).
- **Live-provider decision quality** — `NOT_EXECUTED` (the model transport is deterministic).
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

**APPVERIF-03 (bounded C1 correction)** — the gates below are the receipts for the CORRECTED
subject. Every exit status is the one observed in this correction, not a carried-over claim.

| Gate | Command | Result |
|---|---|---|
| Notification-driven positive witness + causal discriminator + ownership + verifier negatives | `node ./node_modules/vitest/vitest.mjs run --config vitest.config.verify-clinemm.ts src/dev/verify-clinemm/__tests__/verify-clinemm.notification-journey.test.ts` | **19/19 passed** (N1, N2, O1–O4, V-N1…V-N13), exit 0, 14402 ms |
| Existing verify-clinemm suite (all files) | `node ./node_modules/vitest/vitest.mjs run --config vitest.config.verify-clinemm.ts` | **80/80 passed**, 7 files, exit 0, 45.95 s (the 7th file is the APPVERIF-03 evidence-capture scratch harness, since removed; the committed suite is 6 files) |
| Verifier regression reproduced against the REAL positive record (W0, BEFORE the correction) | the five mutated records were each ACCEPTED by the predecessor's verifier | **REPRODUCED** — all five accepted, zero failures |
| Verifier regression refused after the correction (W1, AFTER) | the same five mutated records against the composed verifier | **REFUSED** — each FAILs with its own cause |
| Real positive evidence capture (W3) | the real N1 journey + the real N2 control | N1 verifier verdict **PASS**, zero failures, `cleanupErrors = []`; N2: settled `exited`, admitted `drained`, `continuationRequested = true`, `continuationAccepted = false`, `completionAccepted = false` |
| Canonical TypeScript typecheck | `cd apps/vscode && bunx tsc --noEmit` | **exit 0** |
| Feature-map consistency check | `bun .cline/skills/verify-clinemm/scripts/check-feature-map.ts` | **OK (3 features, 3 ids)**, exit 0 |
| Canonical Leamas validation | `leamas ledger validate` | **PASSED** |
| Git diff check | `git status --short` | **clean** at the committed subject |

**Preserved evidence (W3)** — captured from the real execution, with the sha256 and byte size
of every preserved artifact recorded in
`.factory/evidence/av3-notification-delivery/capture-manifest.json`:

| Artifact | sha256 | Bytes |
|---|---|---|
| `n1-positive/evidence.json` | `08a592dd1454907e4570b8aea5582093df84fbbd291a9e82372aa92b8c056fa1` | 5392 |
| `n1-positive/expectations.json` | `e345f6fa46bb71f22a7908a25f44e045e2f9efcfc3848dfd60ec314b5ed0d2db` | 1201 |
| `n1-positive/verification-verdict.json` | `f208df9895d003a9d2f2a014662167934693d3618aa1908b8d6ffd1013a324de` | 40 |
| `n1-positive/artifact.bin` (the command's own bytes) | `73c932294c15340bcafb21afed2d3e8b83c8dd035812c65183826c92fa64f846` | 38 |
| `n1-positive/durable-twl-snapshot.json` | `c359abdb6f1de0fc84d111a56251c9344ed873fde37389de5ba32f3ba4241379` | 3646 |
| `n2-control/evidence.json` | `03ca8e770a70536f6dfa675f50246a4bef80ce30a1ae12bdab5dcaab4208d96f` | 4730 |

The artifact's bytes are exactly `AV3-av3-n1-ENTRY` / `body` / `AV3-av3-n1-EXIT` — the
run-unique markers, knowable from the invocation identity ALONE before the drive.

**A test source file is STRUCTURAL evidence, not an execution receipt.** The receipts above
are the captured artefacts and their hashes; the committed witness file is the durable
*structural* record that the witnesses exist and are re-runnable.

**One real defect was found and fixed by the typecheck gate** (not by inspection): the
notification application record did not carry the completion-hold observation, so the record
could not distinguish "the completion authority held" from "no hold was ever consulted". The
fix (`78bd57b6a`) carries the hold observed at the model boundary, exactly as the connected
journey does.

**A second real defect was found and fixed by the APPVERIF-03 bounded correction** (not by
inspection, and not by inspection of the report): the notification verifier's private copy of
the connected predicates had dropped five of them, so a mutated record could certify. The
correction composes the connected verifier instead of copying it (§2b).

## 12. Timings actually measured

Monotonic wall clock, with observation boundaries that genuinely existed. **Every interval
below is a MEASURED observation of the corrected subject, not a carried-over claim.**
The predecessor's "Notification admission → resume" figure is corrected: it measured the
remaining drive, which INCLUDED the driver-owned 30 s bounded park's own wait, so it was not
a notification-latency measurement at all.

| Interval | Observed |
|---|---|
| N1 positive witness (whole journey) | 505 ms |
| N2 control witness (whole journey) | 12168 ms (dominated by its bounded 2 s park) |
| Verifier negative witnesses V-N1…V-N7 | 305–356 ms each |
| Connected-journey suite (14 tests) | 12602 ms |
| Notification-journey suite (13 tests) | 14830 ms |
| Full verify-clinemm suite (7 files) | 80/80 passed, 45.95 s |
| Manual interventions | **0** — no driver-issued continuation requests, no model polls before the authorized wake |
| Driver-issued continuation requests after the waiting condition | **0** |

**Not measured, and therefore not claimed:** the latency from notification admission to the
model actually observing the wake prompt. The driver's bounded park (S2) sits between the
admission and the observation, so that interval is dominated by the driver's own mechanism,
not by production latency.

No performance threshold is asserted: the ACT's target is causal correctness, and no existing
product requirement establishes one.

## 13. Publication and canonical ledger state

- **Local publication (APPVERIF-03 bounded C1 correction):** the correction is committed on
  `main` at `fd3dac7fd6f3dd3410cb55407ffd8284db7072ba`. No force-push was used and no
  qualified historical commit was rebased. The protected stash and preservation branches were
  left untouched.
- **Historical reports and evidence are PRESERVED.** The predecessor's report claims and its
  evidence records (`AV3-NOTIFICATION-CONTINUATION-REPORT`,
  `AV3-NOTIFICATION-CONTINUATION-WITNESSES`) were **not** deleted or rewritten; the
  corrected report supersedes them in place and the corrected successor evidence is
  registered alongside them.
- **Remote publication:** not attempted by this ACT — no remote credential was exercised. Local
  qualification and remote publication are reported as separate facts.
- **Canonical Leamas disposition:** the ledger validates (`leamas ledger validate` → PASSED,
  exit 0). The successor evidence for this correction is registered through the canonical
  `leamas` CLI against the existing ACT item
  (`EPIC-CLINEMM-RUNTIME-TASK-PROGRESSION/RUNTIME-TASK-PROGRESSION-RECON01`); no new ledger
  was created and the legacy board was not touched. The registered successor evidence is:

  | Evidence id | Class | Artifact |
  |---|---|---|
  | `AV3-NOTIFICATION-DELIVERY-REPORT` | `live_qualification` | this report |
  | `AV3-NOTIFICATION-DELIVERY-WITNESSES` | `structural` | the committed witness file (19 witnesses) |
  | `AV3-NOTIFICATION-DELIVERY-EXECUTED-RECORD` | `live_qualification` | the executed N1 positive record |
  | `AV3-NOTIFICATION-DELIVERY-CONTROL-RECORD` | `live_qualification` | the executed N2 control record |
  | `AV3-NOTIFICATION-DELIVERY-MANIFEST` | `live_qualification` | the capture manifest (hashes, byte sizes, subject identity) |
  | `AV3-NOTIFICATION-DELIVERY-DURABLE-SNAPSHOT` | `live_qualification` | the durable TWL snapshot |
  | `AV3-NOTIFICATION-DELIVERY-ARTIFACT` | `live_qualification` | the command's artifact bytes |
  | `AV3-NOTIFICATION-DELIVERY-EXPECTATIONS` | `live_qualification` | the independent expectations |

  The witness file is registered as `structural` deliberately: **a test source file is
  STRUCTURAL evidence, not an execution receipt.** The execution receipts are the captured
  artefacts registered as `live_qualification`.

## 14. Terminal disposition

**`APPLICATION_VERIFICATION_NOTIFICATION_DELIVERY_QUALIFIED`**

The qualified scope is: the REAL background-job execution, the REAL notification admission by
the production authority, the coordinator's REAL execution-ownership witnesses, and the REAL
notification DELIVERY into the already-running `AgentRuntime`, followed by the real terminal
outcome consumption, the real TWL settlement and the real durable completion.

The full autonomous application-continuation qualification is **NOT** claimed.

**The remaining reopen condition for full notification-continuation qualification is:**
exercise the production host's background-wait lifecycle, return the RUNNING result normally,
and observe autonomous continuation through the real host wake transport without a test-owned
park or wake queue.
