# Adoption Queue — ACT-CLINEMM-HAR-02 (Sakana Code, static)

At most five candidates. All are input to a later operator decision, not implementation authority. `RUNTIME_EXECUTION=NOT_EXECUTED`. Cross-cutting: Sakana corroborates some HAR-01 candidates in a narrowed form and offers three small independent mechanisms; it does not justify any rewrite, and its replaceable-engine design is not proposed as authority-bearing for ClineMM.

## HAR-01 candidate crosswalk (C1–C5, no duplicate backlog item)

| HAR-01 candidate | Sakana classification | Sakana evidence (one ref) | H/F IDs | Note |
| --- | --- | --- | --- | --- |
| C1 boundary-scoped checkpoint before provider/tool effect | contradicts/weaker | SK-48 (append best-effort, sync separate), SK-24 (sync only at turn end) | H08, F07 | No pre-dispatch flush exists; logical append is not durability. |
| C2 distinct failed/retried/cancelled attempt settlement vs committed visible history | corroborates (narrowed) | SK-16 (durable Record::turn_failed + TokenUsage before Error, no assistant message), SK-70 (retries are transient events only) | H03, H05, F02 | Per-failed-turn evidence exists; per-retried-attempt record does not. |
| C3 durable input claim/return conservation | corroborates (narrowed) | SK-21 / SK-22 / SK-29 (bounded accepted-id dedupe + persisted queue snapshot restored on resume) | H02 | Admit-side dedupe and queue snapshot rather than a claim/return ledger; accepted set bounded at 1024. |
| C4 new request series on surface/context generation change vs retry | not established | SK-25 (snapshot per call), SK-60 (retry re-invokes the same body); no series field found | H04, H09, F03 | Sakana has no series marker. |
| C5 exclusive scheduling, dispatch-time definition revalidation, missing-result recovery | different mechanism (one component corroborates) | SK-12 / SK-75 (concurrent join_all batch; conflicts left to the prompt); SK-45 (re-resolve by name, no captured definition); SK-30 (unknown outcome on restore) | H06, F05, F09 | Exclusive scheduling contradicted; missing-result conservative repair corroborated. |

## Candidates (ordered)

### Candidate 1 — CORROBORATES_HAR01_C2: durable failed-turn record and metered usage before the Error terminal

- **Mechanism and refs**: `emit_turn_failed` emits the TokenUsage snapshot, appends `Record::turn_failed`, then emits Error; `run_turn` returns on `is_err` so no TurnAborted follows; partial deltas stay transient (SK-16, SK-17, SK-25, SK-11, SK-70, SK-73).
- **ClineMM seam / gap hypothesis**: terminal settlement and the message projection seam (CM-16, CM-17); HAR-01 candidate C2 already targets attempt settlement. Sakana strengthens C2 as an independent implementation without creating a new item.
- **Guarantee to preserve**: canonical history unchanged by a failed attempt; usage precedes terminal; Elm/epoch authority remains the settlement decider.
- **Payoff / tradeoff / risk**: forensic evidence for failed turns at low cost; risk is a second settlement kind fracturing the projection.
- **Existing coverage**: C2 is already queued by HAR-01; no new ACT proposed.
- **Minimal discriminating witness**: fail a provider call after streaming text; assert one TokenUsage, one Error, one durable failure record and no assistant message. **RED**: partial text replayed as a committed message, or a TurnAborted after Error.

### Candidate 2 — CORROBORATES_HAR01_C3: admit-side accepted-id dedupe and durable queue snapshot restored on resume

- **Mechanism and refs**: bounded (1024) accepted `client_message_id` set persisted as a record; queue snapshot persisted on each push/pop; resume restores both (SK-21, SK-22, SK-29).
- **ClineMM seam / gap hypothesis**: pending-prompt admission/queue (CM-14, CM-18, CM-20); HAR-01 C3 already asks for durable input conservation. Sakana adds the narrowed admit-side dedupe variant.
- **Guarantee to preserve**: an admitted prompt is consumed once across failure and restart; no duplicate delivery.
- **Payoff / tradeoff / risk**: closes duplicate delivery after restart; risk is the bounded set allowing re-acceptance after eviction, and an extra durable write per queue change.
- **Existing coverage**: C3 queued by HAR-01; no new item.
- **Minimal discriminating witness**: admit, restart, re-submit the same client id; assert no duplicate and no loss; separately evict the set to observe the boundary. **RED**: duplicate or lost prompt after resume.

### Candidate 3 — NEW: model-window-derived single hard cap on one tool result, applied once before events, transcript and history

- **Mechanism and refs**: `tool_output_max_bytes` derives a quarter of the active model context window; `call_tool` applies `cap_tool_output` once and records a TRUNCATED edit kind (SK-32, SK-26).
- **ClineMM seam / gap hypothesis**: tool result publication/projection path; whether ClineMM already bounds one tool result against the active model window was not inspected (gap hypothesis).
- **Guarantee to preserve**: containment/economics bound must be a presentation/transport bound, never evidence deletion — the truncation notice must be recorded.
- **Payoff / tradeoff / risk**: prevents one oversized result overflowing the next request; cost is a policy choice of window fraction and a visible truncation marker; low regression risk if applied once and recorded.
- **Existing coverage**: not checked here.
- **Minimal discriminating witness**: return a result larger than the cap; assert exactly one truncation, an in-band notice, and that the recorded edit kind is preserved. **RED**: uncapped result reaches the next request, or truncation is silent.

### Candidate 4 — NEW: per-manifest action permission filter for plugin hooks with audited rejection

- **Mechanism and refs**: every returned plugin action is filtered by `manifest.permits` and audited as rejected when unpermitted; wrong-hook actions are rejected; over-budget rewrites rejected; unparseable output yields no actions (SK-42, SK-40, SK-41, SK-39).
- **ClineMM seam / gap hypothesis**: the hook adapter boundary (CM-09, CM-10, CM-11) uses typed in-process hooks; whether an out-of-process or third-party hook has a per-module permission manifest was not established (gap hypothesis).
- **Guarantee to preserve**: an extension's proposal never becomes an effect without host validation; rejection is auditable; ClineMM's Elm/authority invariants remain untouched.
- **Payoff / tradeoff / risk**: a clean capability boundary for extensibility; cost is a manifest schema plus audit surface; risk is a permission manifest being mistaken for authority (it is not — the host still decides).
- **Existing coverage**: not checked here.
- **Minimal discriminating witness**: a plugin returns an action outside its manifest; assert rejection is audited, no effect occurs and the rest of the hook pass still runs. **RED**: an unpermitted action takes effect or rejection is silent.

### Candidate 5 — NEW: fail-closed persist-before-swap for a compaction record

- **Mechanism and refs**: `apply_compaction` appends the compaction record and swaps live history only if the append succeeded; `run_compaction` returns an error instead of diverging when persistence fails (SK-28, SK-49).
- **ClineMM seam / gap hypothesis**: working-context sidecar compaction (CM-08) with StateManager persistence (CM-13); whether sidecar persistence failure leaves the active working context unchanged was not inspected (gap hypothesis).
- **Guarantee to preserve**: canonical transcript is never rewritten; context savings must not become evidence reduction; a failed persistence must not leave memory and disk divergent.
- **Payoff / tradeoff / risk**: one small ordering rule that makes compaction fail closed; cost is one durability check; low risk.
- **Existing coverage**: compaction ACTs exist in inventory; exact subsumption not verified.
- **Minimal discriminating witness**: inject a sidecar write failure during compaction; assert working context is unchanged and the failure is reported. **RED**: compaction applied while its record did not persist.

## Attractive patterns to reject

1. **Concurrent tool batch with conflict avoidance left to the prompt** (SK-12, SK-75) — fail-open concurrency; contrary to the exclusive-by-default direction of HAR-01 C5.
2. **Best-effort transcript append treated as durability** (SK-48, SK-27, SK-24) — no pre-effect checkpoint; append failure for messages is silently ignored.
3. **A terminal invariant enforced only by call-site discipline** (SK-01, SK-11) — with no session latch, panic and wasm-guest paths remain source candidates for a second terminal.
4. **Wasm guest engine emitting terminals directly** (SK-51, SK-67) — replaceability reaches into terminal publication.
5. **Surface-replacement compaction in the canonical log** (SK-28, SK-49) — weaker than ClineMM's sidecar that preserves the canonical transcript.
6. **Caller-chosen event correlation id with no epoch or attempt identity** (SK-02) — cannot fence a late publication.

## Ordering rationale

Ordered by evidence strength and expected value: two HAR-01 corroborations first (C2, C3 — strengthening existing candidates), then three small independent mechanisms (tool-result cap, plugin action permission filter, persist-before-swap compaction). No implementation is authorized by this queue.
