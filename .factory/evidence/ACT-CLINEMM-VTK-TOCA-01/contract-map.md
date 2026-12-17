# ACT-CLINEMM-VTK-TOCA-01 — W0 Contract Map

| # | Event | Real producer | Source path:symbol | Authority/identity | Guard | Model postcondition | Unchanged fields | Predecessor witness | Correspondence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Successor admission | `PendingPromptsController.drain` → `pending_prompt_submitted` | `sdk-session-event-coordinator.ts:5690` (`bcbSuccessorAdmissionGeneration += 1`), `:1263` | monotonic generation + captured `(sessionId, taskId, enqueueEpoch)` | admission writer | `gen' = gen+1`, `owner' = newOwner`, `activeRun' = true`, phase=`Streaming` | observation ledger, reservations, dispositions | D08-B2-A/B2-D, D08-D | model trace H03/H18; fresh replay |
| 2 | Stale blocked-verdict publication | `enqueueCompletionContinuationIfHeld(...).then` → `applyBlockedCompletionContinuationOutcome` | `sdk-session-event-coordinator.ts:4981`, fence `:5239`, captures `:3616, :4199, :6908, :6974` | captured `successorAdmissionGeneration` | `capturedGen == gen && capturedOwner == owner && capturedEpoch == epoch` | stale/foreign → frame; current new key → `publishes+1`, marker, phase=`Stalled` | all state on refusal | D08-B2-A, D08-B2-B | H03, H04 |
| 3 | Intervention publication (idempotence) | same as #2 | `sdk-session-event-coordinator.ts:5273-5290` (`deferredCompletionBarrier.reason === reason` refusal), `recordBlockedOutcomeStalledNoProgress` | `(sessionId, taskId, epoch, reason)` marker identity | `key ∉ publishedKeys` | at most one effective publication per key; `publishes == |publishedKeys|` | all state on duplicate | D08-B2-C | H02 |
| 4 | Terminal receipt retention | `recordTerminalReceiptFromLifecycle` → `command_job_terminal_committed` | `background-notify-coordinator.ts:8153`, `:8326`, `recordTerminalReceipt:4397` | canonical owner from held obligation record (caller owner = fallback) | primary 128 → secondary 128 → `capacity_refused` | stores size ≤ 128 each, disjoint; duplicate replaces in place | held set, reservations | K11-C2, D02-C pressure | H11, H12, H13 |
| 5 | Terminal fact unretained | `retainTerminalFactForLaterObligation` | `background-notify-coordinator.ts:4191`, `:4223-4230` | canonical owner | primary store at cap | job ∈ `unretained`; no positive receipt | held set | K11-C2 C2-A | H07; model lemma T05 |
| 6 | Receipt-backed observation | `createCommandStatusTool` → `command_status` | `command-status-tool.ts:321`, `:305/:392`; BCB consume path | observer identity + evidence correlation `(job, evidenceFor)` | `observer == owner && evidenceFor == job && job ∈ held && (job ∈ receipts ∪ secondary)` | `held' = held − {job}`; `observed+{job}`; `settlements+1`; `epoch+1`; `episodeConsumed=0` | every other held obligation; reservations | F03-B2, K12, D08-B2-D | H06, H08, H09 |
| 7 | Snapshot-backed observation (deferred) | `command_status` with `deferCanonicalObservationSettlement` | `vscode-runtime-builder.ts:360`, `vscode-session-host.ts:1103` | invocation identity of the tool result | `observer == owner && job ∈ held` | adds `Deferral(inv, job)`; **no** settlement | held, observed, settlements | F03-B2-C, K12 | H10 |
| 8 | Committed handoff | `onToolResultCommitted` → `commitDeferredCanonicalObservations` | `background-notify-coordinator.ts:7311` | `(inv, job)` handoff key | `Deferral(inv,job) ∈ deferrals && job ∈ held` | settles exactly once; duplicate handoff inert | other deferrals; unrelated held | F03-B2-B/C, K12 | H10 |
| 9 | Recovery instruction consumption | execution-stagnation authority | `cline-session-factory.ts:1099-1104` (2 / 4) | owner | `actor == owner && episodeConsumed < 2 && totalConsumed < 4` | `episodeConsumed+1`, `totalConsumed+1` | held, receipts, reservations, observed | D05/K10 | H05, H06 |
| 10 | Pending-handoff reservation | pending-handoff reservation record (BCB) | `background-notify-coordinator.ts` reservation/marker store | reservation id + protected flag | capacity pressure | protected never evicted by pressure; release only authorized | observation state | D02-C (C4 pressure) | H14 |
| 11 | Containment disposition | `command_job_containment_failed` | `background-notify-coordinator.ts:8213-8257` | job identity | terminal containment verdict retained | `containment ∪ {job}`; held unchanged | held, observed, settlements | D03-F06 | H16, H17 |
| 12 | Containment reconciliation | `command_job_containment_reconciled` → `resolveContainmentRequirement` | `background-notify-coordinator.ts:5970`, `:8289-8295` | recorded owner + ORIGINAL PGID | verdict `Resolved` only | removes containment requirement only; **held unchanged** | held, observed, settlements | D03 | H15, H16 (owner mismatch), H17 (stale pgid) |
| 13 | Completion authorization | Elm completion authority | `apps/vscode/elm/completion-authority/src/Authority.elm:542-645`; `sdk-session-event-coordinator.ts:2747-2805` | owner scope | `|HoldReasons(st)| == 0` | `authorized := true`, `authHolds := 0` | all observation state | F03-B2-D | H18, H19, H20 |
| 14 | Completion commit handoff | completion commit path (`task_completion_committed`) | `sdk-session-event-coordinator.ts` commit path + Elm decision | owner + captured generation | `authorized && capturedGen == gen && |HoldReasons(st)| == 0 && !completed` | `completed := true`, `commits+1`, `authorized := false` | all observation state | F03-B2-A | H18, H21 |

## Production-vs-model discrimination (W0 item 6)

- Every modelled transition is backed by the source symbols above.
- The model's `owner`/`gen` are the real `bcbSuccessorAdmissionGeneration` and the canonical
  held-record owner, not free inputs.
- `refused` / `unretained` abstract the typed `TerminalDisposition` union
  (`capacity_refused` vs `terminal_fact_unretained`).
- Reservations are modelled as `map<nat,bool>` (id → protected); the production pending-handoff
  reservation record is the real producer.
- Not modelled (documented in assumptions.md): wall-clock timers, I/O, UI presentation projection.

## Predecessor witness correspondence map

- C01 (stale predecessor after successor) → D08-B2-A/B, model H03.
- C02 (unchanged hold set/recovery consumption) → D08-B2-C/D, model H05.
- C03 (duplicate intervention) → D08-B2-C repeat, model H02.
- C04 (receipt + foreign/stale/duplicate) → K11-C2, F03-B2, model H08/H09.
- C05 (missing/unretained/snapshot) → K11-C2 C2-A, F03-B2-C, model H07/H10.
- C06 (reservation pressure) → C4 pressure witness (c4.probe), model H14.
- C07 (containment reconcile vs observation debt) → D03, model H15/H16/H17.
- C08 (genuine progress after exhaustion) → D08-B2-D, model H06.
- C09 (completion hold / handoff) → F03-B2-A/D, model H18/H19/H20/H21.
- C10 (composed traces) → model H22; partial predecessor composition.
- C11 (canonical ownership controls) → K11-C2 C2-B/C, model owner-frame lemmas.
- C12 (no autonomous evidence producer) → K11-C2 recovery-domain finding (source reachability), model T05.
