# ACT-CLINEMM-STQ-01-C5 — W0 SEAM MAP AND CUSTODY MANIFEST

Evidence class: `RECON` (source reading, no production decision captured here).
Prepared on the committed ENTRY subject below; no mutation performed for W0.

## 1. Custody (observed)

| Fact | Value |
| --- | --- |
| Root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` |
| Branch | `main` |
| ENTRY_HEAD | `5f377a64f0b898852394e5e4d149445c817bbf0a` |
| ENTRY tree | `e349452a975496a4e0e6eac0f0d819e96cf3b55c` |
| `git status --short` | clean (no output) |
| Worktrees | primary `main` + 15 detached, mostly `prunable` |
| Stashes | 2 protected (`daf01-wip`, WIP-on-main) — untouched |
| Active Git operation | none |
| Remotes | origin `s1onique/clinemm`, upstream `cline/cline` |

The reported "integrated HEAD observed preparing C5" was
`5f377a64f0b898852394e5e4d149445c817bbf0a / e349452a975496a4e0e6eac0f0d819e96cf3b55c`,
which is the LIVE value here. No advance beyond it.

## 2. Frozen contract anchors (verified at ENTRY)

Verified `git rev-parse HEAD:<path>` blob identities — all MATCH the ACT's
historically observed anchors exactly:

| Path | Observed blob | ACT anchor | Verdict |
| --- | --- | --- | --- |
| `apps/vscode/src/sdk/task-work-ledger/completion-hold-dead-end.ts` | `ccf9a09bc408acf8b9a2e7a222e4df75e3aad589` | `ccf9a09bc408acf8b9a2e7a222e4df75e3aad589` | MATCH |
| `apps/vscode/src/sdk/task-work-ledger/session-host.ts` | `b9ce41e33027b2cbb450c254efed49ddbce774fb` | `b9ce41e33027b2cbb450c254efed49ddbce774fb` | MATCH |
| `apps/vscode/src/sdk/__tests__/task-work-ledger.stale-terminal-qualification-dead-end01.stq01.test.ts` (parent STQ fixture) | `69867cce022d7e457a76054d830f36d491a817b4` | `69867cce022d7e457a76054d830f36d491a817b4` | MATCH |
| `apps/vscode/src/sdk/completion-commit-eligibility.ts` | `3b99613ef8ba0b80200eb9ff56e5718a0a5daa00` | `3b99613ef8ba0b80200eb9ff56e5718a0a5daa00` | MATCH |

C4 Site A labelled-break control-flow repair present in
`sdk-session-event-coordinator.ts` (`handleSessionEvent` terminal-event epilogue
common body; the accepted controlled non-success branch exits only the
successful completion-commit body and falls through the shared epilogue).
C4 witness sources present and registered in `apps/vscode/vitest.config.ts`
(~L694–708):
- `apps/vscode/src/sdk/__tests__/task-work-ledger.terminal-epilogue-conservation01.c4.w1.test.ts`
- `apps/vscode/src/sdk/__tests__/task-work-ledger.owned-result-consumption01.c4.w2.test.ts`

Formal anchors observed (SHA-256):
- `tools/formal-verification/verification/stq01c1.stale-terminal-qualification.dfy` = `5b1b8b612aa2e85f7d73886f7ab622f942b1bf30b4356a246502611d87ad978d`
- `tools/formal-verification/verification/stq01c3.completion-commit-eligibility.dfy` = `fc6cf57bc4c279d2e37b15da954a1b37b608b12855cc5ece22b5d2535485afab`
- `tools/formal-verification/verification/stq01c1.correspondence-receipt.json` = `5f8347ac911de85473acdfc31bca7aee2e002b2aef1803261f3f15dcd91d84cd`
- C2 discriminator SHA-256 `61c60364515617b6ccadd69d735dbb7870a095bfc636b8024d842a02a65e27b1`
  confirmed documented in `.factory/evidence/ACT-CLINEMM-STQ-01-C2-.../W1-P0-PRODUCTION-AUTHORITY-DIVERGENCE.md`
  and cited in the C3 qualification report. C1/C3 artifacts retained unchanged.

No unexplained drift → W0 does not HALT.

## 3. E3.1 chain (source map)

### 3.1 Kernel (Elm) — `apps/vscode/elm/deferred-completion-barrier/src/`

- **Domain.elm** — closed vocabulary. `Facts` (12 fields: `sessionId`,
  `taskId`, `markerSessionId`, `markerTaskId`, `markerEpoch`, `currentEpoch`,
  `continuationSessionEpoch`, `lastContinuationSessionEpoch`,
  `currentHeldSetSorted`, `priorHeldSetSorted`, `heldJobCount`,
  `liveMarkerPresent`). `BarrierDirective` = `PermitEnqueue{mustClearRearm}` |
  `SuppressDuplicate` | `PreserveBarrier` | `RejectStaleIdentity{reason}`.
  `BarrierDecisionReason` = `MarkerAbsent` | `SessionIdentityMismatch` |
  `TaskIdentityMismatch` | `EpochMismatch`. `factsIsExpected` P0 validator.
- **Policy.elm** — `decide : Facts -> BarrierDirective`, precedence:
  P1 session mismatch → P1b task mismatch → **P2 `not liveMarkerPresent` →
  `RejectStaleIdentity MarkerAbsent`** → P3 epoch mismatch → P4 dedupe
  (`lastContinuationSessionEpoch == Just continuationSessionEpoch`) →
  P5 `heldJobCount <= 0` → P6 `PermitEnqueue{mustClearRearm = prior != Nothing}`.
  **P2 is the load-bearing restriction**: a marker-absent snapshot is rejected
  before ANY held-set/dedupe/entitlement consideration.
- **Codec.elm** — closed JSON wire (`version`, `requestId`, `facts`);
  `encodeDirective` emits `permit_enqueue`/`suppress_duplicate`/
  `preserve_barrier`/`reject_stale_identity` + reason string.
- **Main.elm** — `Platform.worker`, inbound JSON STRING → `Policy.decide` →
  outbound directive; `decode_error` correlated by `requestId`.
- **vendor/deferred-completion-barrier.js** — compiled artifact, hashed in
  `vendor/deferred-completion-barrier.js.sha256`; source module hashes in
  `src/*.elm.sha256`. Build via `scripts/build-elm.sh` (toolchain via
  `scripts/elm_toolchain.sh`).

### 3.2 TS adapter — `apps/vscode/src/sdk/deferred-completion-barrier-elm.ts`

- `DeferredCompletionBarrierFactsInput` mirrors `Facts` 1:1.
- `buildDeferredCompletionBarrierFactsJson` → wire JSON (`version:1`,
  `requestId`, sorted held sets).
- `consultDeferredCompletionBarrierElmKernel` — unique `requestId` per consult,
  pending-map correlation, 5 s `DEFAULT_RESPONSE_TIMEOUT_MS`,
  `validateConsultResult` strict boundary (requestId echo, closed directive
  schema, mandatory `mustClearRearm` boolean).
- Non-directive outcomes: `kernel_offline` / `decode_error` / `no_decision` —
  the C4/C13 `ElmUnavailable_UsePredecessor` route.
- Asset id `runtime-assets/deferred-completion-barrier.js`.

### 3.3 Receiving seam — `apps/vscode/src/sdk/sdk-session-event-coordinator.ts`

Ordering in `enqueueCompletionContinuationIfHeld(activeSessionId,
unconsumedOwnedTerminalResultsForC10, taskId)` (L4811+):

1. `no_callback` if no `options.enqueueCompletionContinuation` (L4905).
2. `not_held` if `unconsumedOwnedTerminalResultsForC10 <= 0` (L4908).
3. C4 W1 marker-absent tolerance (L4957-4966): logs but does NOT return when
   `this.deferredCompletionBarrier` is absent.
4. `epoch = minter.epoch`; `continuationSessionEpoch = S|T|E`;
   `heldJobIds = options.getUnconsumedOwnedTerminalJobIds?.(...) ?? []` (L4969).
5. Capability projection `liveTools()` → `canObserveHeldResults`
   (`command_status`) / `canRetryCompletion` (`submit_and_exit`) (L5025-5027).
6. `pickContinuationDirectiveForPublication(...)` (continuation-control Elm) →
   stall/malformed/capability fail-closed directives; `priorSortedHeld`
   REARM clear (L5099-5130).
7. **E3.1 consult** `consultE31BarrierForFacts({...})` (L5169-5182) with
   `liveMarkerPresent = this.deferredCompletionBarrier !== undefined`,
   `markerSessionId = marker?.sessionId ?? ""`, `markerEpoch = marker?.epoch ?? -1`.
8. Outcome routing (L5183-5230): `fallthrough` → TS predecessor;
   `request_superseded` → TERMINAL `{kind:"request_superseded"}` with no
   enqueue (L5190-5206); `clear_rearm` → clear dedupe; `already_sent` →
   `SuppressDuplicate`; `no_held_job_ids` → `PreserveBarrier`; `permit` → fall
   through to TS dedupe.
9. TS dedupe (L5231), `no_held_job_ids` empty check (L5244), then
   `recordEnqueueCompletionContinuationInvoked()` and the enqueue callback
   (L5273+), `lastCompletionContinuationSessionEpoch` marked before await.

`consultE31BarrierForFacts(facts)` (L3436-3614):

- consult with try/catch (throw → `fallthrough`).
- **Commit-time revalidation** (L3509-3613): `liveMarker =
  this.deferredCompletionBarrier`; `markerNeverPresent = !facts.liveMarkerPresent
  && liveMarker === undefined`; `liveStateDrifted = !markerNeverPresent &&
  (liveMarker === undefined || sessionId/taskId/epoch mismatch)`.
  - `liveStateDrifted` → `request_superseded` (outer guard).
  - `consultResult.kind !== "directive"` → `fallthrough` (still-valid request).
  - `permit_enqueue` → `mustClearRearm ? "clear_rearm" : "permit"`;
    `suppress_duplicate` → `already_sent`; `preserve_barrier` → `no_held_job_ids`;
    `reject_stale_identity` → `request_superseded` (conservative safety net,
    L3592-3610).
- **Marker-absent sentinel resolution**: for the production marker-absent request
  (`liveMarkerPresent=false`, `markerEpoch=-1`, `markerSessionId=""`) the kernel's
  P2 returns `RejectStaleIdentity MarkerAbsent`, the switch maps it to
  `request_superseded` → no enqueue callback invoked. The C4 W2 probe reports
  `outcomeKind = "request_superseded"`, `enqueued = 0` (controlled facts).

`reevaluateDeferredCompletionBarrier` (L3616+): marker absent branch calls
`await this.settleRequiredResultConsumption()` (L3672) and returns.

`settleRequiredResultConsumption` (L4660-4700): reads
`getUnconsumedOwnedTerminalResultCount(sessionId)` and
`getUnconsumedOwnedTerminalJobIds(sessionId, taskId)`; returns if neither
positive; else awaits `enqueueCompletionContinuationIfHeld(...)` and
`applyBlockedCompletionContinuationOutcome(...)`.

## 4. Ownership / notification / consumption seam map

| Role | Production symbol | Location |
| --- | --- | --- |
| Job lifecycle + ownership registry | `CommandJobManager` (`ownerSessionId`, `ownerTaskId` on `CommandJob`/snapshot; `active`/`terminal` maps; bounded FIFO eviction) | `apps/vscode/src/sdk/command-job-manager.ts:1523+`, `:1330`, `:1391` |
| Notify marker + held terminal results | `BackgroundNotifyCoordinator` (`terminalReceipts`, `capacityDroppedReceipts`, `MAX_TERMINAL_RECEIPTS`; `unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)` L3858; `consumeTerminalReceipt` L5088) | `apps/vscode/src/sdk/background-notify-coordinator.ts` |
| Canonical consuming endpoint | `createCommandStatusTool` → `consumeTerminalReceipt(...)` (Path B/C/C′) | `apps/vscode/src/sdk/command-status-tool.ts` (L626 outstanding query, L900 consume) |
| Coordinator providers | `getUnconsumedOwnedTerminalJobIds` / `getUnconsumedOwnedTerminalResultCount` wired in `SdkController` | `apps/vscode/src/sdk/SdkController.ts:4241` |
| E3.1 marker setter / getter | `deferredCompletionBarrier` field on `SdkSessionEventCoordinator`; `getCurrentDeferredCompletionBarrier()` | coordinator |

Design distinction confirmed by reading:

- The E3.1 marker (`deferredCompletionBarrier`) represents a **held
  successful-completion intent** (the completion-commit gate). It is NOT the
  ownership record of an owned terminal result.
- Owned terminal result authority is `BackgroundNotifyCoordinator`'s
  owner-scoped held terminal receipts (`unconsumedOwnedTerminalJobIdsForOwner`),
  with `CommandJobManager` as the job/ownership registry and `command_status`
  as the canonical consumer that acks/removes.
- `settleRequiredResultConsumption` and the marker-absent branch of
  `enqueueCompletionContinuationIfHeld` explicitly recognize an **independent**
  result-consumption obligation that exists with or without the completion
  marker.
- The incumbent drain invokes the pre-existing bounded
  `options.enqueueCompletionContinuation` prompt-enqueue callback — a NEW
  bounded runtime occurrence (the model gets a fresh bounded prompt listing the
  held jobIds so it can call `command_status`), NOT a resumption of the
  terminated occurrence.

## 5. Existing connected harnesses (reuse targets)

- **C3 exact-capture** (REAL_PATH):
  `apps/vscode/src/sdk/__tests__/task-work-ledger.stale-terminal-qualification-dead-end01.c3.exact-capture.test.ts`
  (registered `vitest.config.ts` ~L694; needs `vitest.config.stq01c3.ts` route).
  Real AgentRuntime, real `submit_and_exit`, real compiled completion-authority
  kernel, real `translateSessionEvent`, real coordinator, real TWL gate.
- **C4 W1 epilogue conservation**:
  `task-work-ledger.terminal-epilogue-conservation01.c4.w1.test.ts` (E1–E5;
  real `CommandJobManager`, real compiled completion-authority kernel, real
  `createVscodeSubmitExecutor`).
- **C4 W2 owned-result probe**:
  `task-work-ledger.owned-result-consumption01.c4.w2.test.ts` (real coordinator
  + real compiled E3.1 kernel; controlled facts, REAL_PRODUCTION_SEAM — not
  connected actual ownership).
- **E3.1 interop/qualification suites**:
  `deferred-completion-barrier-elm-interop-discriminator.dcbeid01.test.ts`,
  `deferred-completion-barrier-elm-settlement-and-dupes.dcbsd01.test.ts`
  (includes R8 `RejectStaleIdentity(marker_absent)`),
  `deferred-completion-barrier-elm-stale-decision.dcbesd01.test.ts`,
  `deferred-completion-barrier-elm-coordinator-qualification.dcbr01.test.ts`,
  `deferred-completion-barrier-elm-transport-correlation.dcbtc01.test.ts`.
- **W3.5**: `task-work-ledger.completion-hold-dead-end05.host-lifecycle.test.ts`.
- **Ownership/notification/consumer fixtures**:
  `background-command-notify-on-terminal01`, `host-owned-job-observation01.hojo01-*`,
  `held-terminal-eviction-conservation01.htec01`,
  `terminal-observation-drain-convergence01.todc01`,
  `async-observation-connected-witness.aol01.c24-c-bridge`,
  `committed-handoff-c5c3-c1.composed.witness`.
- **Formal gates / comparator harnesses**:
  `tools/formal-verification/verification/stq01c1.*` (correspondence-check,
  oracle-harness.dfy, semantic-mutants.dfy, oracle-rows.txt, js),
  `stq01c3.*` (completion-commit-eligibility.dfy, correspondence-check,
  oracle-harness.dfy, semantic-mutants.dfy).

## 6. Bound production file list (likely delta; to be confirmed by W1 RED)

If W1 reproduces the marker-absent independent-drain rejection and the minimal
necessary change is confined to the authorized E3.1 seam:

- `apps/vscode/elm/deferred-completion-barrier/src/Domain.elm` (add closed
  authority-source distinction fact(s))
- `apps/vscode/elm/deferred-completion-barrier/src/Policy.elm` (admit
  independently-entitled marker-free drain; keep marker-bound stale rejection)
- `apps/vscode/elm/deferred-completion-barrier/src/Codec.elm` (encode/decode
  the new fact conservatively)
- `apps/vscode/elm/deferred-completion-barrier/vendor/deferred-completion-barrier.js`
  (+ `.sha256`, via canonical `scripts/build-elm.sh`)
- `apps/vscode/src/sdk/deferred-completion-barrier-elm.ts` (facts mapping)
- `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` (consult facts +
  commit-time conservation revalidation)
- new/updated production-seam tests under `apps/vscode/src/sdk/__tests__/`
- bounded supplemental Dafny model + oracle + comparator under
  `tools/formal-verification/verification/`
- C5 evidence under `.factory/evidence/ACT-CLINEMM-STQ-01-C5-.../`

`Main.elm` changed only if actually required. No new public protocol, phase,
scheduler, queue, generic continuation route, persistent entitlement store or
global switch.

## 7. W0 exit

Seam map and custody manifest recorded. No mutations performed for W0. Next:
W1 connected owned-result RED via the real `CommandJobManager` +
`BackgroundNotifyCoordinator` + `command_status` path, driving the real E3.1
consult with real ownership facts.

