# F3 — TWL progress and verification

## Purpose

A long task must show the user what is still owed, and the host must be able to decide — with
evidence — whether an obligation is actually satisfied. The Task Work Ledger (TWL) is that
authority: the user sees a progress projection, and the **host** (not the UI, not the model)
verifies items and holds completion when work is unfinished.

## How the user reaches it

In the extension: the task header's progress row (`TaskHeaderTwlProgress.tsx`) shows the phase,
the quantum, the outstanding count and the terminal settlement. The model reaches the same authority
through the single model-callable ledger tool (`TASK_WORK_LEDGER_TOOL_NAME`).

## Preconditions

- The TWL must be **opt-in** for the run: `CLINEMM_TASK_WORK_LEDGER=1`.
- The compiled Elm kernel must exist at
  `apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js`. It is git-ignored, so it must be
  built locally (the skill's §2a records the working `ELM_HOME` workaround). Without it, an
  opted-in session is **refused** — that is the correct production behavior, not a bug.
- Semantic (non machine-checkable) acceptance additionally needs
  `CLINEMM_TWL_SEMANTIC_ATTESTATION=1`.
- An isolated `sessionsDir` and a workspace root the run owns.

## Implementation authority

| Concern | Owner |
|---|---|
| Identity attachment | `attachTaskWorkLedgerForStartedSession(...)` in `apps/vscode/src/sdk/task-work-ledger/session-host.ts` — the authoritative identity boundary |
| Transition authority | the compiled **Elm** kernel (`elm-bridge.ts` → `loadTaskWorkLedgerKernel`) — the sole transition authority |
| Commit engine | `TaskWorkLedgerCoordinator` (`apps/vscode/src/sdk/task-work-ledger/coordinator.ts`) |
| Durable state | `SidecarTWLSnapshotStore` + the initialization marker (`apps/vscode/src/sdk/task-work-ledger/snapshot-store.ts`) |
| Verification | `apps/vscode/src/sdk/task-work-ledger/host-verification.ts` — `contractForItem`, `verifyItemContract`, `pathWithinRoots`, `defaultVerificationDeps` |
| Progress projection | `apps/vscode/src/sdk/task-work-ledger/progress-projection.ts` — `deriveTwlProgress`, `unavailableTwlProgress` |
| Presentation | `apps/vscode/src/shared/twl-progress.ts` + `apps/vscode/webview-ui/src/components/chat/task-header/TaskHeaderTwlProgress.tsx` — **renders the host's projection and re-derives nothing** |

## Driving it (exact recipe)

### Level 1 — direct production-seam probe (fast diagnosis)

1. Attach at the ordinary boundary: `attachTaskWorkLedgerForStartedSession({sessionId, objective,
   mode, completionCondition, sessionsDir, workspaceRoots})`. Supply **no** observation grant and
   **no** pre-made artifact — the evidence location is host-created and session-bound.
2. Decompose through the real ledger tool (`createTaskWorkLedgerTool(binding)`) driven by a
   deterministic model: `propose_breakdown` with machine-checkable conditions
   (`exists:<path>` / `structure:<path>:<marker>`).
3. Select an item and let the agent **produce the artifact with the real engineering tool**
   (`createShellTool` / `run_commands`) — the artifact must be created by the tool, not by the test.
4. Verify through the host: `binding.verifyItem(itemId)` (or `verifyItemContract` with
   `defaultVerificationDeps([workspace])`). The verdict is `verified` / `unverified` /
   `unavailable`.
5. Observe the durable state: read the sidecar snapshot
   (`new SidecarTWLSnapshotStore(sessionsDir).read(sessionId)`) and the initialization marker.
6. Observe the projection: `deriveTwlProgress(snapshot)` and the completion gate
   (`binding.coordinator.evaluateCompletion()`), then compare with what the UI would render.

### Level 2 — connected runtime/application journey (the qualified level)

The same ledger, reached through ONE task that also issues a real command, consumes its
terminal outcome and then settles the obligation. The driver and the independent verifier
live in `apps/vscode/src/dev/verify-clinemm/connected-journey.ts`
(`runConnectedJourney` / `verifyConnectedJourneyEvidence`).

**The exact command a future agent runs:**

```bash
cd apps/vscode && bunx vitest run --config vitest.config.verify-clinemm.ts \
  src/dev/verify-clinemm/__tests__/verify-clinemm.connected-journey.test.ts
```

What the connected level adds over Level 1:

- the obligation is established and selected through the **model-callable** ledger protocol
  (`inspect` → `propose_breakdown` → `select`), not by the driver calling the coordinator;
- the artifact is produced by the **production** `run_commands` tool, whose wait budget
  expires so the model receives a real `RUNNING` envelope with a job id;
- the terminal outcome is consumed by the application through the **production**
  `command_status` tool, for that same job id;
- the obligation is settled by the **real host verifier** through the ledger protocol's
  `request_verification`, and the durable sidecar must agree with the committed revision and
  the item state;
- the completion authority is **installed at the runtime's real decision seam**
  (`completionPolicy: { completionGate: taskWorkLedgerCompletionGate }`, the same seam
  production uses), so the authority HOLDS the completion while work remains and lets the
  incumbent decision proceed only after it ACCEPTS. The durable terminal disposition
  (`status.kind = "terminal"`, `disposition = "completed"`,
  `reason = "parent_completion_authorized"`) is the completion claim — the runtime's own
  terminal state is not.

### The three journeys, distinguished

| Journey | What it establishes | Status |
|---|---|---|
| **Connected runtime/tool journey** | ONE task traversed the real runtime, the real tool dispatch, the real command-job settlement and the real host verification. The runtime's own lifecycle status is what it shows. | `REAL_PRODUCTION_SEAM` (J1–J8) |
| **Authoritatively completed application journey** | The same journey, PLUS the real production completion gate: the outstanding-work hold was witnessed AT THE MODEL BOUNDARY, the remaining semantic obligation was settled through the authorized model-callable protocol, and the authority ACCEPTED with a durable terminal disposition. | `REAL_PRODUCTION_SEAM` (C1–C7) |
| **Notification-driven continuation** | The task continues because a *notification* announces a terminal event — a different mechanism from the model-request boundary used above. | `REAL_PRODUCTION_SEAM` — qualified by the Level 4 notification journey (see below) |

The verifier refuses a record in which the job id, the tool-call identities, the artifact's
namespace, the receipt or the durable state do not line up — a successful process exit alone
never certifies the journey. It ALSO refuses a record whose completion authority held, whose
durable snapshot contradicts its own claims, whose artifact is foreign, or whose cleanup failed.

The completion-authority witnesses:

```bash
cd apps/vscode && bunx vitest run --config vitest.config.verify-clinemm.ts \
  src/dev/verify-clinemm/__tests__/verify-clinemm.completion-authority.test.ts
```



## Expected observable behavior

- The decomposed items are committed through the kernel, and the sidecar carries the same revision.
- The verification verdict matches the artifact: `verified` only when the condition actually holds.
- An unauthorized path (outside the workspace roots) is refused, and a prefix sibling of a root is
  **not** inside it.
- A task with outstanding obligations is **not** completed: the completion authority holds
  (`hold_parent_completion`) and the outstanding count stays > 0.
- The progress projection reflects the committed ledger; the webview renders it verbatim.

## Invariants

1. **Host authority vs presentation:** the host owns verification and completion; the UI only
   renders. A UI pixel never establishes a verification verdict.
2. No silent fallback: an opted-in task with a missing kernel, a lost durable snapshot, or a
   conflicting revision at the same revision is **refused**.
3. Verification cannot be redirected, downgraded, or escape the workspace roots.
4. Stale proposals are refused; a round is charged at most once, and never to a fabricated item.
5. Unfinished work is conserved across dispose/restore; restoration is a suspension, not an
   implicit resumption.
6. A semantic obligation is settled by explicit attestation, and its receipt never claims a
   deterministic verification.
## Evidence sources

- Sidecar snapshot (revision + items + `chargedRoundIds`) and the initialization marker path.
- Verification receipts (`verdict`, `unavailable` reasons) per item.
- `deriveTwlProgress(...)` projection: phase, quantum, outstanding count, settlement.
- `evaluateCompletion()` result (`hold_parent_completion` vs. completion).
- The charged round identities (activation/run/turn scoped) — they are runtime identities, not
  synthesized counters.

## Known limitations

- The kernel is a local build artifact (git-ignored); a fresh checkout cannot run this feature
  until it is rebuilt with a writable `ELM_HOME`.
- The ledger is opt-in and **off by default**: the legacy path stays byte-identical when it is off.
- A semantic obligation has **no** deterministic host predicate; only an explicit attestation can
  settle it, and the receipt says so.
- The progress row is presentation; only the host projection and receipts are authoritative. A
  UI-only verification requirement exists for the *rendered* progress row and is **not** covered by
  a headless run.

## Qualification status

`REAL_PRODUCTION_SEAM` — **host-verification boundary only**. Evidence class:
`REAL_PRODUCTION_SEAM` for the recorded run and `SYNTHETIC` for the verifier counterexamples
(C1/C2). The predecessor run is recorded under
`docs/acts/ACT-CLINEMM-APPLICATION-VERIFICATION-01/evidence/`; the corrected run is recorded
under `docs/acts/ACT-CLINEMM-APPLICATION-VERIFICATION-01-CORRECTION-01/evidence/`.

**Covered by the recorded run (REAL_PRODUCTION_SEAM):** the REAL ledger attached at the ordinary
identity boundary (`attachTaskWorkLedgerForStartedSession`), the REAL compiled **Elm** kernel
committed the machine-checkable obligation (`exists:<artifact>`) on the artifact the REAL command
job produced, and the REAL host verifier settled it — `verdict=verified`, `itemState=verified`,
with a committed ledger revision. The **durable** committed state is preserved into the evidence
namespace and re-read independently by the verifier, which requires the verdict, the item state
and the durable committed state to AGREE; a missing or conflicting durable snapshot is refused.
The independent verifier (`apps/vscode/src/dev/verify-clinemm/evidence.ts`) returned PASS.

**NOT covered (`NOT_EXECUTED`):**
- the **model-driven ledger protocol** through `AgentRuntime` → the ledger tool (the pilot drove
  the coordinator and the host verifier directly);
- the **completion hold** (`hold_parent_completion`) and the round/quantum accounting;
- the **progress projection as rendered** — `TaskHeaderTwlProgress.tsx` is presentation, and this
  is an explicit UI-only verification requirement that a headless run cannot satisfy;
- the **semantic-attestation** path.

**Reopen condition for the remaining boundary:** a GUI-capable session (to exercise the rendered
progress row) and a model-boundary fixture for the ledger protocol.
