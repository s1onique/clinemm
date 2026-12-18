# HAR-06 Adoption Queue

Static, decision-ready findings only. No implementation authorization. No new IDs beyond C12 were assigned (no genuinely distinct uncovered mechanism established). Candidate dispositions use `ADOPT_FOR_FOLLOWUP_RECON / DEFER / REJECT / ALREADY_SUBSUMED`. Inherited crosswalk relations use `CORROBORATES / ALTERNATIVE_MECHANISM / WEAKER_OR_CONTRADICTS / ALREADY_SUBSUMED / NOT_ESTABLISHED / NOT_APPLICABLE`.

## 1. Inherited C1–C12 crosswalk (canonical IDs, 12 rows, no renumber)

| C | Inherited mechanism | Dirac evidence (refs) | Relevant H / F | Current ClineMM status | Relation |
|---|---|---|---|---|---|
| C1 | Pre-effect durability/checkpoint, transaction-bound execution claim | DR-12, DR-13, DR-52 (task context ops; withMutationAuthorization boundary) | H08, H03 / F04, F07 | durable state is StateManager-backed (out of bounded scope); no edit pre-effect checkpoint in bounded seam | NOT_ESTABLISHED |
| C2 | Distinct failed/retried/cancelled settlement vs visible history and usage | DR-19, DR-29, DR-30 (`writesApplied`, missing saveResult, partial-success) | H05 / F02, F09 | editor read-back observation distinguishes absent/too_large/unavailable; mutation reporter best-effort (CM-11, CM-12) | CORROBORATES |
| C3 | Durable input admission idempotency, claim/promotion/return conservation | DR-54, DR-11 (tasklet key; storage-only comment) | H07, H02 / F05 | TWL before-tool adds skip/reason only (CM-02); no idempotency claim in bounded seam | NOT_ESTABLISHED |
| C4 | Context-generation-aware request-series identity vs retry | DR-27, DR-28 (prepare-time disposition not re-resolved) | H04 / F04 | command approval plan built at decision time (CM-03); no request-series identity mapped | NOT_ESTABLISHED |
| C5 | Exclusive scheduling/revalidation, missing-result recovery and write preconditions | DR-21, DR-27, DR-34, DR-29 (no revision captured; check-then-write) | H06 / F04, F09 | preview coordinator is observability only (CM-04); no write precondition found in bounded seam | WEAKER_OR_CONTRADICTS |
| C6 | Model-window-aware one-pass output cap, provenance and retained evidence | DR-43, DR-44, DR-10 (cache suppression assumes retention; 50k/20MiB caps) | H09 / F09(d) | code_intelligence bounded 5s/50 locations/8KiB (CM-05) | ALTERNATIVE_MECHANISM |
| C7 | Manifest-scoped extension capabilities, audited host rejection | DR-47, DR-49, DR-50 (unknown->manual; tasklet staticOnly) | H10 / F10 | deterministic command policy DENY / fail-closed (CM-03); no capability manifest in bounded seam | ALTERNATIVE_MECHANISM |
| C8 | Fenced persist-before-activation context compaction and held summary validity | DR-06, DR-13 (export/hydrate; order vs saves unestablished) | H08 / F07 | not mapped in bounded seam | NOT_ESTABLISHED |
| C9 | Composite permission-decline propagation, effect denial vs turn stop | DR-28, DR-49, DR-50, DR-52 (deny/required; revision re-check) | H03, H10 / F10 | beforeTool hook stop-only (CM-01); command policy DENY discards plan (CM-03) | CORROBORATES |
| C10 | Single validated/authorized argument revision and ordered result identity; preserved raw provenance; re-admission after rewrite | DR-24, DR-19, DR-20, DR-49 (resolve/validate; partial-success indexing; no dedupe) | H06 / F02, F04, F05 | beforeTool never rewrites input (CM-01); argument-revision identity not found in bounded seam | CORROBORATES |
| C11 | Whole-file content-hash read anchor, seen-line/edit provenance and stale write precondition (HAR-04 OMP) | DR-04, DR-16, DR-24, DR-21, DR-34 (reconcile, endpoint binding, no precondition) | H01, H09 / F03, F04, F08 | code_intelligence returns location only (CM-06); SHA-256 digest observation-only (CM-11); no anchor analogue in bounded seam | ALTERNATIVE_MECHANISM |
| C12 | Scoped memory trust/provenance and recall authority | none in bounded scope | — | not inspected | NOT_APPLICABLE |

## 2. Candidates (ordered by evidence and downstream benefit; <=5)

### CAND-01 — REFINES_C11: exact-content anchored coordinate with bound full range + pre-write precondition

- Pinned subject refs: DR-04, DR-24, DR-26, DR-16, DR-21, DR-34, DR-06.
- Dirac source guarantee and limitation: unchanged runs keep opaque IDs via Myers diff (DR-04); resolve requires a unique ID and exact `ANCHOR§CONTENT === current line` (DR-24); limitation — internal hash is 32-bit non-crypto (DR-01), multi-line replace binds only endpoints (A2), no revision captured at prepare or enforced at writer (A3), whole-document replace with no precondition (DR-33, DR-34).
- Named ClineMM production authority / bounded gap: code_intelligence location-only (CM-06) and observation-only digest (CM-11); the current ClineMM edit-tool production seam was NOT re-derived in this bounded pass — flagged as a bounded recon gap.
- Invariant: an edit coordinate binds the exact previously-observed content and full range; a stale precondition is rejected before effect.
- Payoff: safer economical line-based edits without whole-file reread; latency/complexity risk moderate (anchor state + reconciliation); regression risk: cache/staleness and 32-bit collision must never be trusted as integrity.
- Smallest production-seam witness + RED: A1/A2/A3 — insert unrelated line (unchanged anchor resolves), change interior line with matching endpoints (must reject under desired ClineMM invariant), pause after approval and mutate (must not overwrite). RED = wrong occurrence resolved / silent interior overwrite / stale overwrite while approval bound to old revision.
- Disposition: ADOPT_FOR_FOLLOWUP_RECON.

### CAND-02 — CORROBORATES_C2 / REFINES_C10: per-file partial-effect receipt, duplicate-path identity and unknown settlement

- Pinned subject refs: DR-19, DR-29, DR-30, DR-34, DR-20, DR-27.
- Dirac source guarantee and limitation: `writesApplied` only after `applyAndSave` resolves; partial-success indexes failed edits; limitation — effects inside a rejecting `applyAndSave` fall to generic "Edit failed" (F02), missing `saveResult` silently yields no applied entry then non-null assertion (F09), duplicate `files[]` entries share one card key (F05).
- Named ClineMM production authority / bounded gap: bounded read-back observation (CM-12) and best-effort mutation reporter (CM-11); duplicate-path/partial-save settlement is owned by HAA-01/C1 seam (not re-derived here — coordinate, do not duplicate).
- Invariant: per-path result identity is conserved; a landed effect is reported as landed/unknown, never as safe retry.
- Payoff: honest partial-effect accounting for multi-file batches; latency/complexity low; regression risk: changing result settlement semantics.
- Smallest production-seam witness + RED: first save ok + later save timeout/failure; duplicate-path batch. RED = earlier effect unidentifiable / whole batch reported safe to retry / missing receipt treated as success.
- Disposition: ADOPT_FOR_FOLLOWUP_RECON (coordinate with HAA-01/C1).

### CAND-03 — REFINES_C11 (ALS): semantic retrieval -> exact source span + revision -> approved mutation

- Pinned subject refs: DR-46, DR-43, DR-44, DR-41, DR-45, DR-62, DR-63, DR-16.
- Dirac source guarantee and limitation: tree-sitter outline/occurrences/implementation with anchors from current source (DR-42..DR-45); limitation — stale-index check is textual slice equality not semantic re-resolution (DR-46), cache suppression is 32-bit contentHash and assumes prior result stays model-visible (DR-43), `_fingerprintForPath` callback unused.
- Named ClineMM production authority: `code_intelligence` tool + VS Code host + session read authority (CM-05, CM-07, CM-08, CM-09); fail-closed read predicate; location shape is path + line/col with no content/revision (CM-06).
- Invariant: the semantic provider yields an exact source coordinate + immutable range/revision that the approved host edit consumes; stale source-derived plans require re-admission.
- Payoff: small common contract between ALS retrieval and the edit/mutation authority, not a new parser subsystem; latency/complexity low-moderate; regression risk: coupling provider results to edit coordinates.
- Smallest production-seam witness + RED: definition -> edit after file/index change -> validate target/revision; second request after compaction must produce fresh content. RED = wrong symbol modified / stale plan accepted / model-required content suppressed by stale cache.
- Disposition: ADOPT_FOR_FOLLOWUP_RECON (bounded ALS slice).

### CAND-04 — DEFER: command classification (BraKet) + Utility model tier

- Pinned subject refs: DR-47, DR-48, DR-49, DR-50, DR-51, DR-55, DR-56, DR-59.
- Dirac source guarantee and limitation: unknown/non-POSIX -> `-1` -> manual + not Utility-eligible (DR-47, DR-48); `manual_tool` skips Utility (DR-49); escalate fallback (DR-51); limitation — classifier internals absent locally (NOT_ESTABLISHED), classifier is not a sandbox, native sandbox enforcement NOT_ESTABLISHED, Utility verdict is a decision candidate not independent authorization.
- Named ClineMM production authority: `evaluateCommandToolApprovalWithPlan` deterministic DENY / fail-closed (CM-03).
- Invariant (if ever pursued): unknown/unsupported never silently allowed; model verdict never overrides static/manual-only.
- Payoff: alternative permission-tier design only; latency/complexity moderate; regression risk: promoting model judgment into authorization.
- Smallest production-seam witness + RED: inject classification failure/-1 or Utility approve into host predicate in a manual-only case. RED = unknown allowed or stricter host policy bypassed.
- Disposition: DEFER (no concrete ClineMM need; separate BraKet recon is operator-owned).

### CAND-05 — DEFER: cache-suppression fidelity (do not assume prior result model-visible)

- Pinned subject refs: DR-41, DR-43, DR-44, DR-10.
- Dirac source guarantee and limitation: unchanged suppression when contentHash equals (DR-43), anchored bypass prevents stale cached body; limitation — suppression is contentHash-equality only and assumes the prior result remains in the model's window; `_fingerprintForPath` unused; no revision in cache key (DR-41).
- Named ClineMM production authority / bounded gap: code_intelligence bounded output (CM-05); no caching analogue in bounded seam.
- Invariant: any omission of content must be justified by retained model-visible evidence, not by a churn-saving cache.
- Payoff: only if material after transcript/compaction analysis; latency/complexity low; regression risk: suppressing model-required content.
- Smallest production-seam witness + RED: repeated symbol request after source change/compaction. RED = missing model-required content suppressed due to stale cache or unobserved earlier output.
- Disposition: DEFER.

## 3. Downstream handoff slices (<=3)

- SLICE-1 — HAA-03 anchor/coordinate source seam + witness (A1/A2/A3): READY_FOR_PRODUCTION_SEAM_WITNESS. Condition: re-derive the current ClineMM edit-tool production seam (not inspected in this bounded pass) before wiring any coordinate contract; coordinate with HAA-01/C1 without duplicating it.
- SLICE-2 — joint ALS semantic-to-text contract (code_intelligence coordinate -> exact span/revision -> approved edit): NEEDS_BOUNDED_RECON. Condition: confirm the ClineMM edit/mutation authority that would consume a span+revision; keep the small common contract, not a new parser subsystem.
- SLICE-3 — bounded effect-settlement slice (per-file partial receipt, duplicate-path identity, unknown settlement): NEEDS_BOUNDED_RECON. Condition: only where not already covered by HAA-01/C1; otherwise ALREADY_SUBSUMED (defer to HAA-01/C1).

## 4. Rejected / unknown items and reopen conditions

- Rejected: wholesale Dirac architecture/UI import; treating the 32-bit FNV-1a fingerprint or opaque anchor ID as authorization/integrity proof; claiming atomic multi-file save or durable transaction from the batch API; retry after an unobserved result; prompt-only conflict protection; benchmark-derived adoption without a causal discriminator.
- Unknown / NOT_ESTABLISHED: braket-cli classifier internals; native sandbox enforcement; crash-consistent ordering of anchor-state vs file saves (F07); duplicate/reorder/collision alignment behavior (F03); ClineMM edit-tool production seam (bounded recon gap).
- Reopen conditions: a selected production-seam witness contradicts the static conclusion; anchor persistence durability ordering becomes decision-relevant; ClineMM edit-tool seam is inspected and maps cleanly to CAND-01/CAND-03; HAA-01/C1 or VTK-AA changes the settlement/authority boundary.

## 5. Note

- No NEW candidate IDs were introduced beyond C12 (no genuinely distinct uncovered mechanism established). No implementation authorization is granted by any row or candidate.
