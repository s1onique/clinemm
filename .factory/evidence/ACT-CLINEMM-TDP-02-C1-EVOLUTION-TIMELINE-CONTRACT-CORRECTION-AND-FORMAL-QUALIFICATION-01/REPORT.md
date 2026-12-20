# ACT-CLINEMM-TDP-02-C1 — Evolution Timeline Contract Correction and Formal Qualification

ACT_ID: ACT-CLINEMM-TDP-02-C1-EVOLUTION-TIMELINE-CONTRACT-CORRECTION-AND-FORMAL-QUALIFICATION-01
TERMINAL_DISPOSITION: **D2 TDP02_C1_EVOLUTION_TIMELINE_PARTIAL** — bounded correct subset verified; named
mandatory D1 witnesses remain UNAVAILABLE (see REMAINING_LIMITATIONS / Q-gates). Do not expose the timeline as
fully Q-qualified. Reopen: exercise the remaining Q-gates (Q02 full families, Q07 exported ZIP/JSONL canary,
Q08 real manual+automatic export bundle, Q09 disabled-seam/throwing-observer noninterference) on this subject
and re-run the gates; then D1 may be re-claimed.

## Custody (W0)
- ENTRY_HEAD 0aa36004e036415c3ba2cadb23af0661683f52ca / ENTRY_TREE 0801bd02056ef92fc43ad5be64bd6a3753c78dbb.
- WORKTREE clean tracked/staged; no active git op; PROTECTED_STASHES none.
- PARENT_TDP01_C1_AND_TDP02_CUSTODY: TDP-02 source 169d27acf + evidence 0aa36004e; TDP-01-C1 source 169c79000 +
  evidence 2d3c2a0c2. Predecessor hints ccbfe40/4cf4acb/6bb47db (TDP-02) and c10afcb/df55a7d (TDP-01-C1):
  the C1 hashes are ABSENT via legitimate rebase; equivalent source/evidence present in the converged checkout.
  CONVERGENCE: both contracts coexist (evolution-timeline.ts + committed-decomposition.ts schema v2).

## W0 authority & capture seams
- Acknowledged publication: coordinator commitCandidate (ack matched to candidate identity/revision/transition).
- Exact-candidate adoption: reconcileExclusive (durable == exact ambiguous candidate).
- Capture: protocol reads ONE immutable snapshot (binding.coordinator.model() or retained snapshot); timeline is
  frozen at that SAME cut via captureTwlEvolutionTimelineForSession (no second snapshot read).

## R01–R09 reproduction / expected / actual / receipts
RED reproduced against the PREDECESSOR blob: receipts/red-predecessor.txt.
GREEN against the corrected module: receipts/green-witness.txt; correspondence: receipts/correspondence-q01-q10.json.
- R01 budget size guard: RED 644B for a 1B budget -> GREEN typed unavailable `export_budget_exceeds_minimum_envelope`, no subrecord.
- R02 cut validation: RED complete_window endRev3 under snapRev1 -> GREEN `snapshot_cut_mismatch`; candidate typed separately.
- R03 raw refs: RED raw ref leaked -> GREEN capture-local `rf-1`, raw never emitted.
- R04 unavailable vs empty / restore: RED known_empty on unavailable -> GREEN `unavailable`; restore -> `partial_history`, taskHistory `partial`.
- R05 uniqueness: RED uniqueCommits 2 for two null identities -> GREEN uniqueCommits 0, commitsWithoutIdentity 2, `lower_bound`.
- R06 conservation: GREEN retained = emitted + omitted; accepted = retained + evicted; too-small envelope -> typed unavailable (no contradictory counts).
- R07 capture/cut: single snapshot cut, retained-pair validated, no stale live fallback (source; production cut-mismatch witness Q06).
- R08 bounded containers: RED unbounded alias map -> GREEN attempt/ref alias maps bounded/retired, NaN/Infinity clamped to defaults.
- R09 graph equality: production witness — normalized terminal structural graph equal, timeline sequence + revision differ.

## Q01–Q10 results / evidence classes / unavailable families
- Q01 (discriminator): SYNTHETIC_REAL — graph equality (normalized nodes/edges/counts) + differing sequences; revision differs (reported, not falsified).
- Q02 (core families): PARTIAL — decompose_item acknowledged commit verified (real kernel); initialization/select/checkpoint/verification families not separately exercised. Unavailable: full family matrix.
- Q03 (failure boundary): SYNTHETIC_REAL — unresolved/refusal zero certified commits; candidateRevision separate.
- Q04 (recovery): SYNTHETIC_REAL — one reconciled commit on exact adoption.
- Q05 (identity/correlation): SYNTHETIC_REAL + SYNTHETIC controls — distinct proven identities unique, replay deduped, conflict flagged, missing identity = lower_bound.
- Q06 (retention/coverage): SYNTHETIC_REAL/SYNTHETIC — eviction conservation, cut mismatch rejected, unavailable vs known_empty, restore partial.
- Q07 (privacy/budget): PARTIAL — pure exact-UTF-8 bound + canary absence + alias; exported ZIP/JSONL canary NOT exercised (UNAVAILABLE).
- Q08 (integration): PARTIAL/UNAVAILABLE — timeline attached to allocation evidence at the single snapshot cut; real manual+automatic export bundle NOT exercised.
- Q09 (noninterference): PARTIAL/UNAVAILABLE — observer recording is failure-isolated (try/catch); explicit disabled-seam + throwing-observer comparison NOT exercised.
- Q10 (formal): PROVED_ABSTRACT_CONTRACT + RUNTIME CORRESPONDENCE EXECUTED_PASS (see Formal).

## Commit certification / identity / attempt correlation
- Committed classes only `committed_acknowledged` (ack match) / `committed_reconciled` (exact adoption).
- Authoritative identity = committed transition id (present -> tr-N alias; absent -> identityStatus `unavailable`, never fabricated).
- Attempt correlation: `attemptAlias` separate; no chronology-inferred commit linkage.

## Snapshot cut / retained pair / coverage / count namespaces
- Cut validated against committed endpoints; future/mismatched cut -> unavailable. Candidate never a committed endpoint.
- Retained pair validated on capture (snapshotRevision equality); mismatched retained pair -> undefined/unavailable.
- Namespaces: deliveries / duplicates / conflicts / uniqueEvents(accepted) / uniqueCommits(+commitsWithoutIdentity, quality) / retained(pre-export) / emittedEvents / omittedForExport / evicted.

## UTF-8 budget / retention / structural privacy / graph join
- Whole-record exact UTF-8 budget (default 32 KiB, ceiling 128 KiB) with final guard; too-small envelope -> typed unavailable, no subrecord.
- Retention default 256 / ceiling 1024; all containers bounded and retired with eviction; non-finite caps clamped.
- Structural privacy: allowlisted eventClass/family/status, capture-local tr-N/at-N/rf-N aliases; no raw model text/ids.
- Graph join: `unavailable` (timeline-local identity; not claimed across graphs).

## Schema versions / legacy / export
- Allocation evidence schema v3 (v2 constant preserved; v1 legacy constant). Timeline subrecord schema v2.
- Legacy: pre-v3 records carry no timeline -> `evolutionTimelineUnavailableReason` (never empty history).
- Manual/automatic incident export: NOT_EXERCISED in this ACT (UNAVAILABLE witness); existing export path untouched.

## Formal qualification / correspondence / nonvacuity / negative controls
- Dafny 4.11.0: PROVED_ABSTRACT_CONTRACT — 27 verified, 0 errors (receipts/dafny-verify.txt). No assume/axiom/extern.
- Runtime correspondence: 7 contract rows EXECUTED_PASS (receipts/correspondence-q01-q10.json); each row carries a predecessor-defect negative control.
- Non-vacuity examples included (positive acknowledged/reconciled, repeated/distinct identity, known-empty, truncated window, budget success; negative refusal/unresolved, future cut, restore, absent identity, duplicate, min-envelope rejection).
- Boundary: abstract proof does NOT verify the deployed TS, fsync, real delivery outside window, cryptographic anonymity, process restart durability, or live model behavior.

## Source gates / noninterference / remaining limitations
- SUBJECT_HEAD 4a2c396da3d5e2cb371229cbb6ed045bcf3be2ed, SUBJECT_TREE f5b45d7b251734ef56a1d81bae0db0cac9678916.
- Gates on subject: focused 20 passed; regression TEL-03/TDP-01-C1 23 passed; tsc exit 0; repository hygiene PASS; Dafny 27/0; correspondence exit 0.
- REMAINING_LIMITATIONS (material, blocking D1): Q02 full operation families; Q07 exported ZIP/JSONL canary; Q08 real manual+automatic export bundle; Q09 disabled-seam/throwing-observer noninterference; Q06 cancellation/resume + long-run synthetic fixtures.
- LIVE_QUALIFICATION=PENDING_OPERATOR. PUSH_RELEASE_VSIX_GUI_LIVE_EXECUTION=NOT_EXECUTED.
- NEXT=TDP03_ELIGIBILITY_REVIEW_ONLY_AFTER_D1_ACCEPTANCE.
