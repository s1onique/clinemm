# ACT-CLINEMM-OPD-01-C4-C2 — Composed Task Lifecycle and Final Qualification

ACT_ID: ACT-CLINEMM-OPD-01-C4-C2-COMPOSED-TASK-LIFECYCLE-AND-FINAL-QUALIFICATION-01
Date: 2026-12-21
Terminal disposition: **D2 OPD01_C4_C2_COMPOSED_TASK_LIFECYCLE_PARTIAL**

## W0 Admission / custody

- Repo: ClineMM, origin `git@github.com:s1onique/clinemm.git`, branch `main`
- ENTRY_HEAD `4b78b617a6a40bb390345fb963eafc7508c02918` / ENTRY_TREE `b8191a2b4670add3417c2adf89e4cf1b0da9240d`
  - `git status --short` empty; no stashes; single worktree; no active git operation
- Predecessor C4-C1 reported subject `cc77e6d0bfdce7b58231471750de17e18b161cb7` / tree
  `4bbb013c0d7a45289fddc66a7892df339e205985` is **not** an ancestor of ENTRY_HEAD; it is a
  sibling commit with the same subject message. `git diff cc77e6d0 HEAD` adds **only**
  `ACT-CLINEMM-HAA-04-03` files, so every C4-C1 source/test byte in HEAD equals the reported
  predecessor subject. Historical gap stated: C4-C1 left no completed REPORT/SHA256SUMS
  evidence root; none was manufactured.
- A02 conservation (production pause-reason bytes unchanged):
  `apps/vscode/src/shared/pause-reason.ts` sha256
  `467fd23c92b9e3f5ed9f5d17a6ae7376a3dc6fb22cc346d8f6964c0e47611242` (matches the historical
  C5-C1 native manifest expectation). Selector
  `apps/vscode/webview-ui/src/components/chat/pause-reason-selection.ts` sha256
  `5718b686f819637afe6afb7766bef404cbbdc6e422f1b3d6e8890eb899059620`.

## Incumbent failure (recorded, reproduced)

`evidence/00-incumbent-produce-failure.txt` — EXIT=1.

Command: `cd apps/vscode && OPD01C4C1_HOST_PHASE=produce
OPD01C4C1_PUBLICATION_ARTIFACT_PATH=/tmp/opd01c4c2-incumbent/publication.json bunx vitest run
--config vitest.config.opd01c4c1.ts src/sdk/__tests__/opd01c4c1.composed-pause-diagnosis.host.test.ts`

Failure: C3 `expect(c3.phase).toBe("resumable")` received `streaming`.

## W1 — Fixture repair (genuine task lifecycle)

C4-C1's scaffold hand-installed an active session + TaskProxy and never started a task, so the
publications carried no `clineMessages` and no `taskTelemetry`, and the C3 terminal was rejected
by the owner-admission authority.

The repaired fixture drives the REAL production lifecycle on the REAL `SdkController`:
`controller.initTask(prompt)` → `SdkTaskStartCoordinator.initTask` → `createAndSetTask` (real
TaskProxy) → `emitInitialTaskMessage` (real `say:"task"` transcript entry) → `sessions.startNewSession`
(real `SdkSessionLifecycle`) → `setTurnPhase("streaming","task-start-init-task")` → back in
`SdkController.initTask`: `taskTelemetry.startTask(sessionId, persistedTs)`.

The ONLY doubled boundary is the SDK platform transport: `VscodeSessionHost.create` returns a
deterministic session-host double. Every other participant (SdkController, SdkSessionLifecycle,
SdkTaskStartCoordinator, SdkMessageCoordinator, TaskProxy, transcript, TaskTelemetryTracker,
session-event coordinator, turn-state tracker, publication) is REAL. Provider credentials are a
fixture placeholder (`actModeApiProvider: anthropic`, placeholder key); no paid/live calls.

Row routes:
- C1: host activation (`pending_prompt_submitted`) supersedes the prior owner → real
  `AgentRuntime` stagnation producer (5/2/4 policy, real classifier/terminal decision, real
  applied evidence) → owner bound from the producer's own `iteration_start.runId` → the
  producer's own `done` applies → `resumable; execution_stagnation_exhausted`.
- C2: real `controller.cancelTask()` on the genuinely active (streaming) task →
  `resumable; operator_interruption`.
- C3: host activation supersedes → model-behaviour trace disabled for this producer so no
  abort-cause record is retained → owner bound from the producer's own `iteration_start.runId`
  → the producer's own `done` is admitted as an interruption → `resumable; unavailable`.

Discovered fixture-necessity cause (the former failing C3): the coordinator's
`acceptedOwnerRunId` persists across `clearTask()`; a successor's `iteration_start` cannot
rebind without a supersession (C7 O3). The production activation ingress
`pending_prompt_submitted` supersedes first, after which the successor's own start binds.

## Evidence class

COMPOSED **REAL_PRODUCTION_SEAM + SYNTHETIC_REAL** (jsdom for the webview half). NOT LIVE.

## Executed results

| Stage | Command | Result |
| --- | --- | --- |
| produce | `OPD01C4C1_HOST_PHASE=produce` + `vitest.config.opd01c4c1.ts` host test | **PASS** EXIT=0 (1 passed, 1 skipped) |
| webview | `webview-ui: vitest run .../opd01c4c1.composed-pause-diagnosis.test.tsx` | **PASS** EXIT=0 (6/6) |
| receive | `OPD01C4C1_HOST_PHASE=receive` + captured outbound bytes | **PASS** EXIT=0 (1 passed, 1 skipped) |
| C9 host route | `vitest.config.opd01c3c9.ts` | **PASS** EXIT=0 (4 files, 33/33) |

`evidence/01-publication.json` — genuine publications (state bytes + digest + observations).
Each row carries a distinct genuine sessionId/taskId, a real `say:"task"` transcript entry and a
numeric `taskTelemetry.startedAt` from `startTask`, with `pauseReasonSeq == seq` and a coherent
`taskHeaderPresentation` phase/seq.

`evidence/02-outbound.json` — the EXACT `grpc_request` bytes the real
`TaskServiceClient.askResponse` serialized at the platform transport for one real Resume Task
click per row (transport messages = 1, no duplicate, no render-only dispatch).

`evidence/03-host-receipt.json` — real host acceptance per row: the exact captured request fed
to `handleGrpcRequest(controller, postMessage, grpc_request)` → `cline.TaskService.askResponse`
→ real TaskProxy binding → `controller.askResponse` (accepted entry observed via a delegating
wrapper): `hostAcceptances = 1`, `acceptedResponseType = yesButtonClicked`, and the successor
publication is `streaming` with **no** `pauseReason` (diagnosis cleared).

Join boundary (honest): the receive stage reconstructs a FRESH genuine lifecycle (regenerated
session identity, startedAt, turnState.seq). Exact artifact identity is preserved for the
outbound request bytes; the publication join is lifecycle equivalence (phase, cause,
presentation phase, occurrence-to-selection coherence, transcript text, telemetry presence) —
never a cause-only comparison.

Webview DOM: the header diagnosis is asserted from the ACTUAL committed header DOM element
`[data-testid="task-header-state"]` (the real telemetry strip rendered — not the empty
placeholder), plus the production selector cross-check; the panel diagnosis is asserted from
`[data-pause-reason]`; C4's adversarial seq-incoherence row and C5's no-dispatch-on-rerender row
also pass.

## NOT executed (exact boundary of this D2)

- **C6** incumbent-ineligible/refused authority context at the real host receive boundary with
  matching positive control — NOT EXECUTED.
- C4 matrix (13 rows), header/helpers (102), ActionButtons baseline, webview typecheck,
  repository-hygiene, extension-typecheck — NOT RUN in this ACT.
- **Native OPD gate** (`--adversarial --target opd01-canonical-adversarial-gate`) — NOT RUN.
  No native PASS claim is made.
- AFV artifact-freshness receipt for a committed subject — NOT produced.
- Evidence-only successor `FINAL_HEAD/TREE` — recorded in the ACT commit that adds this root.

## Production runtime delta

**NONE.** Only ACT-owned test files changed:
- `apps/vscode/src/sdk/__tests__/opd01c4c1.composed-pause-diagnosis.host.test.ts`
- `apps/vscode/webview-ui/src/components/chat/chat-view/__tests__/opd01c4c1.composed-pause-diagnosis.test.tsx`

No pause policy, runtime, coordinator, tracker or publication source was edited. No new pause
cause, no policy change, no runtime redesign.

## Acceptance decision

**D2 — OPD01_C4_C2_COMPOSED_TASK_LIFECYCLE_PARTIAL.** The genuine lifecycle precondition, the
former failing C3 scaffold, and the C1/C2/C3 produce → real DOM → exact outbound → real host
acceptance → successor-clears chain are delivered and executed. The native OPD gate, C6, the
regression matrix and host-verified checks remain outstanding.

Minimal reopen condition: run the C4 matrix / header-helpers / webview typecheck, the
`extension-typecheck` + `repository-hygiene` host checks, the C6 negative control, and the
registered native OPD adversarial gate on the committed subject with a fresh AFV receipt (using
`XDG_CACHE_HOME=/tmp/nix-cache` and a supported job budget), then record
`OPD_QUALIFICATION_VERDICT=PASS` and the exact 27 CORP / 33 SEAM identities.

FULL_CANONICAL_ADVERSARIAL_ROSTER=INCOMPLETE_PENDING_LONGER_BUDGET_RUN
DURABILITY=NOT_DELIVERED
INCIDENT_EXPORT=NOT_DELIVERED
LIVE_QUALIFICATION=PENDING_OPERATOR
