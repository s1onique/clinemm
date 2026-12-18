# Adoption Queue — ACT-CLINEMM-HAR-01

At most five actionable candidates, ordered by evidence strength, expected benefit and effort. Zero would have been acceptable; five bounded candidates are proposed. All are input to a later operator decision, not implementation authority. No runtime was executed (`RUNTIME_EXECUTION=NOT_EXECUTED`).

Cross-cutting assessment: this comparison suggests **bounded, seam-level changes**, not a cross-cutting architecture rewrite. DSH's event-sourced log and Cordis plugin microkernel are NOT proposed for adoption.

## Candidate 1 — Boundary-scoped fail-closed durability checkpoint before provider dispatch and top-level tool effect

- **DSH mechanism and evidence**: `dsh-session-checkpoint-policy` flushes the session before adapter dispatch (`llm/stream`) and before a top-level tool body (`tools/execute`), plus at `agent/pre-step`; a checkpoint rejection prevents the downstream side effect (fail-closed) — DSH-17; `append` is a synchronous logical commit with async buffering — DSH-25; turn/end does not await a flush — DSH-01.
- **ClineMM seam and invariant to conserve**: the SDK host session/tool execution boundary (`apps/vscode/src/sdk/`), with `StateManager` file-backed debounced persistence (CM-14) and the deliberately-unbound durable job store (CM-13). Invariant to conserve: no side effect before its authorizing decision is durable; containment verdicts and pending-prompt claims must survive restart.
- **Payoff / regression risk**: prevents an effect (provider request, tool write) whose authorizing state can be lost on crash. Risk: additional flush latency before each dispatch and a fail-closed rejection path that must be verified not to deadlock an unbound store.
- **Proposed disposition**: adapt.
- **Owning epic**: VTK-RID / EAC / durable jobs (existing); no new research topic required.
- **Minimal falsifiable next witness**: inject a persistence-flush rejection at the provider-dispatch and top-level tool boundaries; assert neither adapter nor tool body is invoked. **RED**: side effect occurs while the flush rejects.
- **Existing ACT/proof subsumption**: not established in this ACT; the ClineMM transcript persistence layer was not inspected, so an existing subsuming ACT/proof must be confirmed by the operator before any implementation.
- **Still needs executable/live evidence**: production-seam test with an injected flush failure and a restart/recovery check.

## Candidate 2 — Explicit attempt-only durable settlement distinct from a model-visible message

- **DSH mechanism and evidence**: `assistant/message` (embeds the compact stream, optional `interrupted`) vs `assistant/attempt` (turn/step/stream only; no surface placement); settle appends durably BEFORE publishing the committed end frame; failed/retried/cancelled attempts are recorded without fabricating model history — DSH-01, DSH-09, DSH-16.
- **ClineMM seam and invariant to conserve**: the streaming settlement/projection seam (`apps/vscode/src/sdk/message-translator.ts`, CM-19), which currently projects partial rows; invariant: a failed/cancelled attempt must leave evidence but never become model-visible history, and a cancelled message must keep its committed prefix (CM-19 stranded-partial handling).
- **Payoff / regression risk**: durable, replayable forensic record of failed attempts; simpler TOCA/EAC witness. Risk: introducing a second settlement kind must not duplicate or fracture the presentation projection.
- **Proposed disposition**: adapt.
- **Owning epic**: TOCA / EAC (existing).
- **Minimal falsifiable next witness**: abort after streaming text but before commitment; assert an attempt-only record exists and no committed assistant message does (or the interrupted prefix is marked), and replay reproduces the same projection. **RED**: streamed partial text is replayed as a committed message.
- **Existing ACT/proof subsumption**: turn-phase-contract and prior TOCA/EAC ACTs exist (CM-01 inventory); exact subsumption was not verified here.
- **Still needs executable/live evidence**: production-seam test on the real settlement path.

## Candidate 3 — Durable inbox claim/return conservation across failure and restart

- **DSH mechanism and evidence**: durable inbox projection over `agent/inbox/spliced`; `claim` removes the batch, `returnClaims`/`returnClaim` restore claims (skipping already-queued identities) BEFORE `turn/end`; `clear` records canceled splices; `turn/end` preserves interrupted claims; fork seed clears claims — DSH-12, DSH-13, DSH-14, DSH-15, DSH-08.
- **ClineMM seam and invariant to conserve**: the canonical pending-prompt queue (CM-06, CM-04, CM-20, CM-13). Invariant: an admitted prompt is consumed exactly once - not lost on failure/restart, not delivered twice across retry.
- **Payoff / regression risk**: closes duplicate/lost prompt semantics across crash and retry. Risk: claim state now needs durable representation and careful return ordering relative to terminal commit.
- **Proposed disposition**: adapt.
- **Owning epic**: VCC / TOCA (existing).
- **Minimal falsifiable next witness**: enqueue one prompt, claim it for a turn, fail the turn before step/start (and separately restart the host); assert the prompt is returned once and re-claimable, never lost or duplicated. **RED**: prompt disappears or is delivered twice.
- **Existing ACT/proof subsumption**: pending-prompt ACTs exist in the repository inventory (e.g. long-horizon pending-prompt authority); exact subsumption not verified.
- **Still needs executable/live evidence**: production-seam test plus a restart/claim-return witness.

## Candidate 4 — Request-series identity marker (retry vs fresh series) tied to context-surface change

- **DSH mechanism and evidence**: `request/header` carries reason `initial|resume|change|series` and `startsSeries`; `startsSeries` is set when the surface contentGeneration changes (compaction/surface replacement), while retries keep the same assembly and `ToolStep` — DSH-11, DSH-01, DSH-18, DSH-09.
- **ClineMM seam and invariant to conserve**: provider request preparation and the working-context/compaction seam (CM-16, CM-08). Invariant: compaction must not silently rewrite authoritative transcript history; context savings must not be confused with evidence reduction.
- **Payoff / regression risk**: distinguishes cache-prefix churn from retries for CPB/context economics and stale-epoch classification. Risk: an extra identity field must be threaded without letting it become an authority.
- **Proposed disposition**: adapt.
- **Owning epic**: VTK-09 / CPB (existing).
- **Minimal falsifiable next witness**: force one provider retry and one post-compaction re-request; assert both requests carry the same model/tool snapshot identity and only the post-compaction request carries a new series marker. **RED**: series marker reused across compaction or changed across a retry.
- **Existing ACT/proof subsumption**: compaction ACTs exist in inventory; not verified.
- **Still needs executable/live evidence**: production-seam test over retry and compaction.

## Candidate 5 — Fail-closed exclusive-by-default tool scheduling with dispatch-time definition identity re-check

- **DSH mechanism and evidence**: `executionMode` is `exclusive` unless `isConcurrencySafe(arguments) === true` (fail-closed); `capturedDefinition` re-resolves at dispatch and throws `ToolNotFoundError` if the definition changed; a step's calls execute only its captured `ToolStep` entries; missing tool results recovered on step failure (DSH-22, DSH-20, DSH-08).
- **ClineMM seam and invariant to conserve**: the tool authorization/execution trace (CM-07 approval identity; CM-17 lifecycle tool handler). Invariant: authorization binds the exact effect; a tool result is published exactly once or explicitly recovered.
- **Payoff / regression risk**: prevents concurrent effect conflicts and silently substituted tool definitions. Risk: serializing tool calls may reduce throughput for tools that are genuinely concurrency-safe.
- **Proposed disposition**: adapt.
- **Owning epic**: HEP / VTK-AA / VTK-07 (existing).
- **Minimal falsifiable next witness**: two tool calls in one assistant message where one does not declare concurrency safety -> assert serialization; a tool re-registered mid-step -> assert the unstarted call fails as unknown rather than executing the new definition. **RED**: concurrent effect or substituted definition.
- **Existing ACT/proof subsumption**: VTK-AA and VTK-07 exist (inventory); not verified.
- **Still needs executable/live evidence**: production-seam test for scheduling and definition identity.

## Attractive ideas to REJECT

1. **Event-sourcing the whole runtime / rewriting ClineMM around an append-only log** — unnecessary complexity; ClineMM's Elm/Dafny authority concentration is stronger for our invariants. Not proposed despite DSH's clean model.
2. **Cordis plugin microkernel / replaceable-core authority** — makes authority-bearing decisions (loop, session log, tool registry) replaceable by configuration; a weaker guarantee for terminal, approval and persistence invariants (H10, REJECT_WEAKER_GUARANTEE).
3. **Treating an appended event as durable** — DSH `append` is a synchronous logical commit while persistence buffers asynchronously (DSH-25), and `turn/end` does not await a flush (DSH-01). A logically appended event need not have crossed a durability checkpoint (F07). Adopt boundary checkpoints, not the assumption.
4. **Waterfall middleware with free rein over tool/step decisions** — pre-step may reject/rewrite/suppress and post-execute may replace results; our authorization invariants require the kernel to remain authoritative (DSH-21, H10).
5. **Unbounded `always` retry policy** — llm-retry supports an unbounded 'always' mode (DSH-23); reject unbounded recovery as a default.
6. **Surface-replacement compaction rewriting model history** — ClineMM's working-context sidecar preserves the canonical transcript (CM-16); do not adopt DSH's surface replace op as an authoritative history rewrite.
7. **A fallback that authorizes on Elm failure** — explicitly removed in ClineMM (CM-02); any DSH-style permissive default would be rejected.

## Ordering rationale

Ordered by evidence strength, expected benefit and effort: Candidate 1 (high-value durability barrier, source-direct evidence), Candidate 2 (attempt settlement, source-direct), Candidate 3 (inbox claim conservation, source-direct), Candidate 4 (request series marker, structural), Candidate 5 (tool scheduling/definition re-check, structural). No implementation is authorized by this queue.

