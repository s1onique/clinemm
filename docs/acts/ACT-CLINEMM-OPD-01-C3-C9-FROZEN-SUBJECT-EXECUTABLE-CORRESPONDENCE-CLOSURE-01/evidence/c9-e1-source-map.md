# E1 — A3 transport and activation premise source map (frozen C8 subject)

All paths are the frozen C8 subject `6d3fce1b`/`fa51cb7e` (qualification files only
added on top; no production byte changed).

## 1. Producer emission point vs accepted activation

- `sdk/packages/core/src/runtime/turn-queue/pending-prompt-service.ts:882-915`
  `emitSubmitted(session, entry)` emits the `pending_prompt_submitted` session
  event from the queue drain (`shiftNext`/`consumeSteer`). The drained prompt is
  the one the runtime is then asked to run — i.e. **activation emission precedes
  the runtime start of that occurrence**.
- The `pending_prompt_submitted` event is forwarded to the controller through the
  host session-event route. The controller sub-callback
  (`apps/vscode/src/sdk/SdkController.ts:2956-2960`, `3164-3168`)
  `onSessionEvent: (event) => { this.sessionEvents.handleSessionEvent(event).catch(...) }`
  invokes `handleSessionEvent` **synchronously at emit** (the promise is
  fire-and-forget; the synchronous prefix of `handleSessionEvent` runs before the
  caller returns).
- The runtime producer (`AgentRuntime`) emits `turn-started` (-> legacy
  `iteration_start`) only for its CURRENT run; a successor run starts only after
  the predecessor run finished. `A3-excl` and `E1` observe this from the real
  runtime's live snapshot at each `turn-started` (`liveRunId == eventRunId`,
  `liveStatus == "running"`) and from emission order (runA start < runB start <
  runC start).

## 2. Controller/coordinator admission decisions (synchronous ingress prefix)

`apps/vscode/src/sdk/sdk-session-event-coordinator.ts`:

- `pending_prompt_submitted` (from `:5776`): the synchronous prefix calls
  `supersedeAcceptedOwner()` (`:5906`), which sets
  `displacedOwnerRunId = acceptedOwnerRunId ?? displacedOwnerRunId`,
  `acceptedOwnerRunId = undefined`, `acceptedOwnerPendingStart = true`,
  `acceptedOwnerGeneration += 1`. This is the **activation admission**.
- `agent_event` `iteration_start` (`:5753-5754`): calls
  `bindAcceptedOwnerOccurrence(runId)` synchronously at ingress, **before any
  await** (`:1296-1314`): bound owner + same run -> repeats valid; bound owner +
  different run -> rejected; pending-start + displaced run -> rejected (single
  slot); otherwise bind the new owner and `acceptedOwnerGeneration += 1`.
- `agent_event` `done` (`:5755-5763`): **C8 admission gate** —
  `isTerminalOccurrenceAuthorized(this.terminalEventOccurrence(event))` runs at
  ingress **before** `translateSessionEvent` (`:5766`) and before any deferred
  deposit / current-owner mutation; a rejected terminal `return`s. `:1327-1344`:
  idle -> true; bound owner -> occurrence === acceptedOwnerRunId; pending-start
  -> false; legacy/no-owner -> true.


## 3. Execution order observed by the E1 witness (`REAL_PRODUCTION_SEAM`)

For each activation i in {A, B, C}: `pending_prompt_submitted` (activation) is
delivered BEFORE `runtime.run(...)` (producer start). The runtime `subscribe`
callback translates each runtime event with the real `RuntimeEventAdapter` and
delivers `iteration_start`/`done` to `handleSessionEvent` synchronously at emit
(the production `onSessionEvent` shape). Observed:

- interim (right after activation): `pendingStart == true`, `ownerRunId == undefined`.
- bound (after the run's authentic start): `ownerRunId == runtime.runId`,
  `pendingStart == false`; generation strictly increases.
- timeline: `activation:A/B/C` precedes the matching `emit:turn-started:<runId>`.
- every `turn-started` live snapshot: `liveRunId == eventRunId`, `liveStatus == "running"`.
- C's authentic terminal completes with C's own `execution_stagnation_exhausted`
  reason and `sourceOccurrence == runC.runId`.
- A delayed displaced immediate predecessor B start during pending C is rejected
  (single-slot `displacedOwnerRunId`); an older A start delivered after C bound
  cannot rebind C.

## 4. Model `generation` / `TransportAdmits` source mapping

The C8 model's `Occurrence(runId, bornGen)` and
`TransportAdmits(st, occ) = (occ.runId == st.owner.r) || occ.bornGen == st.generation`
are an **abstraction**, not a wire field. Production has no `bornGen` field. The
abstraction is valid because of these independent source facts:

1. **Producer epoch ordering** — the producer emits a run's `turn-started` only
   while that run is the runtime's CURRENT run, and the next run starts only
   after the predecessor finished. So a start is emitted only within the
   activation epoch in which the run started; a finished occurrence never
   re-emits a start.
2. **Synchronous ingress** — the activation (`pending_prompt_submitted` ->
   `supersedeAcceptedOwner`, generation++) and the start bind
   (`iteration_start` -> `bindAcceptedOwnerOccurrence`) both execute in the
   synchronous prefix of `handleSessionEvent`, in emit order, before any await.
3. **Pending-start exclusion** — during the pending interval the single-slot
   `displacedOwnerRunId` rejects the immediate predecessor; genuinely-newer
   occurrences are admitted and bind; same-run repeats stay valid.

Therefore `bornGen == current generation` expresses: "the arriving start belongs
to the activation this pending-start interval awaits, not to an occurrence the
producer could still emit for a finished/older run." The immediate predecessor
is additionally guarded by `displacedOwnerRunId`; older-than-immediate occurrences
are excluded by the producer transport constraint (1), which E1 observes.

## 5. Disposition of the C8 synthetic older-start RED

The C8 v1 `A3` coordinator-injection stress (a directly injected older
`iteration_start` adopted during pending-start) is preserved as a
`SYNTHETIC_REAL / ADVERSARIAL` result. It is **not** a production transport
counterexample: the production route cannot deliver a finished occurrence's
`iteration_start` after a successor activation (facts 1-3). Its delivery is
excluded by the source-backed actual route; the adversarial RED is preserved
unmodified in the C8 test file (byte-exact, sha256 `1577e4e4...`).

## 6. Bounded limitation

E1 is a finite real-seam chronology (one runtime, sequential A->B->C, real
subscribe -> adapter -> ingress) — not an exhaustive proof over all scheduling
interleavings. The single-slot `displacedOwnerRunId` covers only the immediate
predecessor; arbitrary older-occurrence exclusion is established by the producer
transport constraint and the source review above, not by the model predicate alone.
