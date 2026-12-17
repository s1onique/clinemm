# ACT-CLINEMM-EAC-TOCA-C5-C2 — W1 / D08-B2 genuine predecessor/successor generation fencing

Date: 2026-12-17. Status: EXECUTED, 8/8 GREEN (no RED; no production repair).
Evidence class: REAL_PRODUCTION_SEAM (scripted transport — NOT live).

Witness file (extended, incumbent C5-C1 D08 probe reused):
`apps/vscode/src/sdk/__tests__/terminal-recovery-authority-c5c1.d08.probe.test.ts`
Command: `cd apps/vscode && bun run test:vitest -- src/sdk/__tests__/terminal-recovery-authority-c5c1.d08.probe.test.ts`
Receipt: `receipt-c5c2-d08b2-vitest.full.log` (exit 0; 8 tests passed).

## Source contract (frozen from the production seam)

- `SdkSessionEventCoordinator.bcbSuccessorAdmissionGeneration` (coordinator-private monotonic
  counter, L1263) is advanced at EVERY `pending_prompt_submitted` admission (L5690), whether the
  drained prompt is the host-owned BCB continuation or an independent prompt.
- The decision boundary captures it synchronously together with
  `(sessionId, taskId, enqueueEpoch)`:
  - `reevaluateDeferredCompletionBarrier` L3612–3616 (fires
    `enqueueCompletionContinuationIfHeld` at L3617, applies the verdict in `.then`);
  - `settleRequiredResultConsumption` L4196–4219;
  - `handleSessionEvent` BCB block L6907–6915 (observation_unavailable) and L6973–7002.
- The stalled verdict publication boundary `applyBlockedCompletionContinuationOutcome`
  (L4981) fences `stalled_no_progress` at L5237–5245: when the live generation differs from
  the captured one, the verdict is causally obsolete and refused (Logger.warn
  "delayed stalled_no_progress verdict refused: … successor run was admitted …").
- The regime splits at the admission boundary: a verdict decided BEFORE an admission is
  stale; a verdict decided AFTER it (same generation) is a CURRENT failure and still
  publishes (L5284–5296, L5385–5388, counter `blockedOutcomeStalledNoProgress`).

## Controlled schedule (deterministic, no sleeps as barriers)

`reevaluateDeferredCompletionBarrier()` runs its synchronous prefix through the generation
capture (L3616) and through `enqueueCompletionContinuationIfHeld` until the REAL Elm kernel
round-trip await (`invokeElmKernel`: `await new Promise(setTimeout 0)`) — a macrotask
suspension point. While the predecessor decision is suspended, the successor is admitted
SYNCHRONOUSLY through the REAL `PendingPromptsController.drain` (shift -> `emitSubmitted` ->
`handleSessionEvent` L5690 generation advance + `streaming` write under
`session-event-pending-prompt-submitted`). Microtasks (drain) complete before the timer, so
the ordering is exact and not a race against sleep. A bounded `waitFor` polls the production
Logger.warn refusal as the release observation.

## Experiment matrix (executed)

| ID | Schedule | Observed (accepted state) |
| --- | --- | --- |
| B2-A | receipt-backed held identity; queued continuation (`canStartRun()===false`); start P without awaiting (capture gen 1), then synchronous real-queue admission of S (gen 2) before release | P captured gen 1, S admission gen 2 (distinct); P really decided `stalled_no_progress` (`stalledNoProgress=1`) but publication refused: `blockedOutcomeStalledNoProgress=0`, refusal logged, 0 `error` writes, 0 `completed` writes; S phase `streaming` / writer `session-event-pending-prompt-submitted` / generation 2 conserved immediately after release and after quiescence; enqueue 1 -> drain 1 -> dispatch 1 -> send 1; queue 0; marker reason undefined; ordered accepted transitions idle->streaming->resumable->streaming |
| B2-B | same schedule; the same producer-captured predecessor identity token (gen 1 + epoch) re-delivered BEFORE and AFTER S's authentic observation (`command_status`, `evicted_receipt`) | both deliveries refused: 0 error/completed writes, phase/writer conserved, generation 2 unchanged, enqueue/drain/send stay 1; S settles the receipt exactly once (owned held set `[held]->[]`); an unrelated owner keeps its held identity (`[cmd_c5c2_b2b_unrelated]`) and no disposition; no extra admission, no cross-generation credit |
| B2-C | positive control: same-generation genuinely stalled episode (no successor admitted after capture) | publishes exactly once: 1 `error` write, writer `session-event-bcb-blocked-stalled-no-progress`, 1 `completion-continuation-stalled` incident, counter 1, marker reason `stalled_no_progress`, obligation still held `[held]`; repeat in same generation stays 1 (idempotent); no blanket suppression |
| B2-D | authentic successor progress: real `command_status` observation contracts the held set; entitlement re-granted | exact +1: enqueued 1->2, drains 1->2, sends 1->2, generation +1 each admission, second send `completion_continuation_control` with the remaining held jobId; queue 0; no fabricated completion; no Elm authorize |
| D08-D | strengthened cardinality: contraction grants EXACTLY one new entry/admission | enqueued = before+1, sends = 3, drains = 3 (was `toBeGreaterThan`) |

## Decision

D08_B2_FIRST_RESULT = B2-A GREEN, executed first; receipts retained.
D08_PREDECESSOR_CAUSAL_IDENTITY = coordinator-private `bcbSuccessorAdmissionGeneration`
captured at the decision boundary (gen 1) with the epoch identity triple; distinct from S.
D08_SUCCESSOR_ACTUAL_ADMISSION = real queue drain -> `pending_prompt_submitted` -> gen 2 +
`streaming` write (writer `session-event-pending-prompt-submitted`).
D08_FINAL_PHASE_WRITER_GENERATION = S conserved (`streaming` / pending-prompt writer / gen 2)
after release and quiescence.
D08_CURRENT_GENERATION_INTERVENTION = B2-C publishes once and holds the obligation.
D08_SUCCESSOR_POSITIVE_PROGRESS = B2-D exact +1 new admission after a real contraction.

No admissible schedule produced RED; no production repair is applicable.
Historical evidence gap (C5-C1 D08-B): that witness applied a freshly decided verdict after
admission (a CURRENT-generation verdict) and asserted an unconditional error-write count; the
C5-C2 B2-A..D arms now supply the genuinely captured predecessor identity and the positive/
negative discrimination. C5-C1 evidence bytes are preserved unchanged.

Limitations: scripted `send` (the admitted turn is not modelled); B2-B's repeat delivery of
the producer-captured identity token is a controlled replay of the verdict publication
consumer (C1 Branch B precedent), not a second production decision; the Elm completion
authority returned no `authorize` in these arms (held obligation remains), so the
"authorized successor completes" branch remains covered by W3/F03.
