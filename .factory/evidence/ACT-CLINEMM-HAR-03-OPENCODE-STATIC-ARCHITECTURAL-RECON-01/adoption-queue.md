# Adoption Queue — ACT-CLINEMM-HAR-03 (OpenCode, static)

At most five selected findings/actions. Input to a later operator decision only; implementation authority NONE. `RUNTIME_EXECUTION=NOT_EXECUTED`; `PRODUCTION_DELTA=NONE`; `OPENCODE_MUTATION=NONE`. References resolve in `source-index.json`.

## Inherited backlog crosswalk (C1–C8)

| Backlog ID | Prior mechanism | OpenCode reference or bounded limitation | H/F IDs | Disposition | Exact guarantee scope |
| --- | --- | --- | --- | --- | --- |
| C1 | Boundary-scoped fail-closed durability before provider/tool effect (HAR-01 C1) | OC-23, OC-76, OC-77, OC-17, OC-75: durable write-ahead execution claim in the same transaction as Execution.Started; no per-tool per-effect checkpoint observed; SQLite WAL + `synchronous=NORMAL` | H08, F07 | CORROBORATES | Turn-level execution claim only; logical transaction atomicity, not documented physical durability or per-tool pre-effect checkpoint. |
| C2 | Distinct failed/retried/cancelled settlement vs visible history; intent/outcome and usage evidence (HAR-01 C2; HAR-02 narrow) | OC-32, OC-34, OC-36, OC-37, OC-38, OC-68: aborted `Step.Failed` to close an open assistant; `Compaction.Failed`; retry `freshAssistant`; held usage `addSpent` | H03, H05, F02 | CORROBORATES | Aborted/failed settlement and retry-fresh outcome observed; failed-attempt usage accounting NOT fully established. |
| C3 | Input claim/return conservation, admission idempotency and queue restoration (HAR-01 C3; HAR-02 narrow) | OC-05, OC-06, OC-07, OC-08, OC-09, OC-13, OC-14, OC-20, OC-26: pending-only inbox; first-admission-wins reconcile by message id; durable InboxEnqueued with doorbell hook; promotion deletes pending row + inserts message in one event transaction; cancel only queue/steer pending | H02, F01, F03 | CORROBORATES | In-process per-Session serialized promotion; durable pending row and atomic promotion; cross-process exclusion NOT_ESTABLISHED. |
| C4 | Context-generation-aware request series identity vs retry (HAR-01 C4) | OC-68, OC-69 (held compaction `firstID`/`keepID` staleness predicate); H04 no request-series/epoch identity observed | H04, H09, F03, F04 | NOT_ESTABLISHED | Context-prefix staleness predicate exists for held compaction summaries; request-series identity not established. |
| C5 | Exclusive scheduling, dispatch-time definition/policy recheck, unknown/missing result recovery (distinguish components) (HAR-01 C5) | OC-05, OC-19 (per-session KeyedMutex, per-aggregate durableLocks), OC-51 (policy evaluated at each assert); unknown/missing result recovery not inspected | H02, H06, F05, F09 | ALTERNATIVE_MECHANISM | Serialization and dispatch-time permission re-evaluation present, but not the same exclusive-scheduling guarantee; missing-result recovery NOT_ESTABLISHED. |
| C6 | Model-window-aware one-pass tool-result cap with provenance and evidence retention (HAR-02 NEW) | Not inspected in OpenCode (bounded limitation) | H05, H09 | NOT_ESTABLISHED | No correspondence established. |
| C7 | Manifest-scoped extension actions, host-side capability validation and audited rejection (HAR-02 NEW) | OC-56, OC-57, OC-50: Code Mode host boundary and hooks observed; no manifest-scoped capability validation observed | H10, F10 | NOT_ESTABLISHED | Host boundary exists; manifest capability enforcement not established. |
| C8 | Compaction persist-before-activation; preserve canonical history (HAR-02 NEW) | OC-68, OC-69, OC-70, OC-71, OC-72: held precomputed summary with prefix identity, staleness predicate, usage accounting; held record is in-memory; no durable persist-before-activation observed | H09, F03, F04 | ALTERNATIVE_MECHANISM | In-memory held summary with apply-time validity predicate; not durable persist-before-activation; canonical transcript untouched by held summary. |

## Selected findings/actions (5)

### Finding 1 — REFINES_C3: durable pending-only inbox with single-transaction promotion and durable doorbell

- **OpenCode mechanism and refs**: pending-only `SessionInboxTable`; `reconcile`/`admit` first-admission-wins publishing durable `InboxEnqueued` with a commit hook ringing the durable doorbell (OC-06), projector inserting the pending row (OC-07, OC-20), `plan`/`promoteUnlocked` (OC-13, OC-14), `InboxDelivered` projection deleting the pending row and inserting the visible message in one event transaction (OC-08, OC-20), and a two-column durable doorbell moved in one SQLite transaction (OC-26, OC-05).
- **Current ClineMM seam/authority and verified delta**: pending prompt admission/queue/projection (`CM-14` SessionPendingPromptsEvent, `CM-15` SdkSessionHost, `CM-01` TurnPhaseClaim). Verified delta: OpenCode makes pending-row deletion and message insertion one transaction and reconciles admission by message id. Gap hypothesis: ClineMM's pending-prompt queue/removal and message projection may not be bound in one durable transaction (not verified in ClineMM production this pass).
- **Invariant to preserve / existing coverage checked**: admitted prompt conserved exactly once across promotion/cancel/interruption/restart; no visible message without removing pending. Existing C3 (HAR-01) already queued; no new ACT. H02, F01, F03.
- **Payoff / cost / complexity / regression risk**: closes loss/duplicate window for pending input; cost is one durable pending row and a doorbell column; risk is schema/migration surface and stale pending rows.
- **Minimal falsifiable future witness and RED**: interrupt between admission and promotion, restart and promote; assert exactly one visible message and zero pending residue; cancel after promotion returns conflict. **RED**: duplicate or lost prompt, or cancel silently removing a visible message.

### Finding 2 — NEW: nested composite permission-decline control propagation guard (issue #69433 discriminator)

- **OpenCode mechanism and refs**: direct decline is a `die` defect recovered as typed `InteractionError` and a user stop (OC-52, OC-55, OC-37, OC-36, OC-67); nested Code Mode calls register `permission.nested` and pass `cancel: undefined` (OC-60, OC-50); Code Mode `tool-runtime.failure()` converts every non-interrupt cause (including the die defect) to `ToolError` (OC-56, OC-57, OC-59); core `toResult` catches only typed `Tool.Error`.
- **Current ClineMM seam/authority and verified delta**: approval occurrence identity (`CM-05`), tool pre-hook adapter (`CM-11`), sandbox policy (`CM-12`), HEP / VTK-AA / VTK-07 authority (prior epic coverage not re-opened). Verified delta: the pinned source path downgrades a nested decline to an ordinary tool error while still preventing the denied effect, consistent with #69433. This is a guard finding; no Code Mode adoption is proposed.
- **Invariant to preserve / existing coverage checked**: a denied effect must never execute; decline must stay distinguishable from ordinary tool failure at every composite boundary and preserve turn-stop propagation. Related C5/H06/F08.
- **Payoff / cost / complexity / regression risk**: protects any future composite-tool design from swallowing declines; zero cost if not adopted; risk of false security if the issue is assumed fixed without a source diff or runtime witness.
- **Minimal falsifiable future witness and RED**: deny a permission inside a nested composite tool; assert the denied effect did not execute AND the decline is not converted to an ordinary tool failure (turn stops or is surfaced as decline). **RED**: script catches the decline as generic tool failure and continues.
- **Classification**: STILL_SOURCE_CANDIDATE at pinned HEAD; reported against 2.5.0/dev e2e421ce; issue status/PR not checked.

### Finding 3 — REFINES_C1: write-ahead execution claim with durable two-column doorbell in the same transaction as execution start

- **OpenCode mechanism and refs**: `claimOnCommit` records the durable claim and moves the doorbell inside the same transaction as `Execution.Started` (OC-23); doorbell two-column state `(time_suspended, doorbell)` moved in one SQLite transaction with nothing in memory (OC-26); `store.claim` sets `time_suspended` with a null guard (OC-76, OC-77); terminal classification and interrupt-accepted-not-settled semantics (OC-24, OC-25, OC-80).
- **Current ClineMM seam/authority and verified delta**: turn-phase claim (`CM-01`), Elm completion authority / deferred barrier (`CM-02`, `CM-03`, `CM-04`), before-model checkpoint (`CM-06`). Verified delta: recovery is a database-claim property rather than a shutdown hook. Gap hypothesis: ClineMM's durable in-flight turn recovery may not record this claim in the same transaction as execution start (not verified here).
- **Invariant to preserve / existing coverage checked**: pre-effect intent durable before the effect; exactly one terminal; idle distinct from complete. Related C1, H03, H08; prior HAR-01 C1/C5; no new ACT.
- **Payoff / cost / complexity / regression risk**: crash recovery without relying on a shutdown hook; cost is a claim column/doorbell and migration; risk is a stale claim blocking successors if recovery is incomplete.
- **Minimal falsifiable future witness and RED**: kill between `Execution.Started` and terminal, restart; assert the turn resumes exactly once and no duplicate terminal. **RED**: lost turn or double terminal.

### Finding 4 — REFINES_C8: held background compaction summary with source-prefix identity, apply-time staleness predicate and unused-cost accounting

- **OpenCode mechanism and refs**: held precomputed record fields `firstID`, `keepID`, `tailLimit`, `failures`, `usage`, `fiber` (OC-69); `usePrecomputed` discards for native compaction, history changed (`heldIndex < 0`) or tail too long, logs the reason, interrupts the held fiber, bills held usage and propagates `keepID` (OC-68); `due()` and prefix/cache design comment (OC-70, OC-71); background constants as design comments only (OC-72); compaction failure event (OC-34).
- **Current ClineMM seam/authority and verified delta**: sidecar compaction (`CM-08` sdk-compaction) and before-model hook (`CM-10`). Verified delta: apply-time prefix identity plus staleness predicate and cost accounting; prompt-cache reuse is a design comment, not measured savings (no savings claim). Gap hypothesis: ClineMM's sidecar may not carry a held summary validity predicate (not verified here).
- **Invariant to preserve / existing coverage checked**: a stale summary must never be applied; canonical history untouched; cost of unused held summary accounted. Related C8 (HAR-02), H09, F03, F04; CPB/ALS/VTK-09.
- **Payoff / cost / complexity / regression risk**: safe precompute overlap with current turn; cost is an in-memory held record and predicate; risk of premature discard or a stale summary if predicate is incomplete.
- **Minimal falsifiable future witness and RED**: hold a summary, then change history or exceed the tail limit before activation; assert discard with reason, held-fiber cancellation and no context swap. **RED**: stale summary applied.

### Finding 5 — ALREADY_SUBSUMED: structured job wait/block/background ownership with generation scope and durable notification identity

- **OpenCode mechanism and refs**: `Job.create` scope/generation and persisted job row before fork (OC-40, OC-48); first-class `wait` (OC-41), `block` racing done/backgrounded with consume (OC-42), `background`/`backgroundAll` (OC-43), cancel modes with acknowledged after scope close (OC-44), `cancelSession` (OC-45), hold/acknowledged (OC-46), rehydrate preserving notification id and generation (OC-47), per-session `blocking()` (OC-74).
- **Current ClineMM seam/authority and verified delta**: durable job lifecycle/containment (`CM-07`), background notify coordinator (`CM-18`), durable job lifecycle store (`CM-19`); BWA structured-command join already qualifies this (HAR-01/HAR-02 H07 ALREADY_IMPLEMENTED). Verified delta: per-job Deferreds and session-scoped blockingSessions require no global drain; no duplicate implementation work is proposed.
- **Invariant to preserve / existing coverage checked**: exactly-one consumption and notification; no global drain requirement; user precedence. Already covered; no new ACT.
- **Payoff / cost / complexity / regression risk**: none new; adopting again risks duplicating BWA. **Witness**: not proposed (already qualified); if reopened, background K and join J, assert independent completion and single consumption.

## Patterns to reject (with evidence)

1. **Effect runtime / event-sourcing rewrite** (OC-02, OC-17, OC-80): no invariant gain demonstrated for ClineMM; not proposed and outside scope.
2. **Wholesale Code Mode / composite-tool adoption without decline control preservation** (OC-56, OC-57, OC-60; issue #69433 discriminator STILL_SOURCE_CANDIDATE): the composite boundary erases decline-vs-failure distinction.
3. **Treating SQLite transaction ack or WAL+`synchronous=NORMAL` as physical durability or exactly-once external effects** (OC-75, OC-17): logical atomicity only.
4. **Treating in-process `KeyedMutex` / `durableLocks` as cross-process exclusion** (OC-05, OC-19): not established.
5. **Copying numeric compaction triggers/constants** (OC-72 design comments): values not transplanted.
6. **Conflating idle with completion** (OC-74 `blocking()`): OpenCode explicitly lists unfinished obligations separately.
7. **Assuming the event envelope carries a turn/attempt epoch** (H01): not observed in the pinned source.

## Unresolved comparisons, rejected ideas and reopen conditions

- **H04 / H11**: provider transport lifetime and request/turn epoch fencing were not inspected; reopen only as a dedicated provider-protocol recon with its own authority.
- **H10 / C7 / H12 / C6**: manifest-scoped capability enforcement, test/fixture oracle quality and tool-result cap were not inspected (NOT_ESTABLISHED); reopen only if the operator requests a narrow next recon.
- **Issue #69433**: static classification STILL_SOURCE_CANDIDATE; no runtime reproduction and issue status/PR not checked (no network). Reopen on a later pinned commit with static source diff, or under an authorized runtime-reproduction ACT.
- **C1**: no per-tool/per-effect checkpoint observed; reopen if later pinned source adds one.
- **Cross-process serialization**: not proven; reopen with SQLite concurrency inspection or a multi-process witness.
- **Recommendation on novelty**: nested permission-decline propagation warrants a small next *static recon* of the exact conversion layer and Code Mode activation default before any implementation decision; C3/C1/C8 findings warrant a *follow-up production-seam witness* in ClineMM only if the operator authorizes an implementation ACT. Job ownership (Finding 5) requires no follow-up.
