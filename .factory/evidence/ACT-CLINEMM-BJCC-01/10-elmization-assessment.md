# 10 — Elmization assessment

Recommendation: **AUTHORITY_CONSOLIDATION_REQUIRED_BEFORE_ELMIZATION**

An Elm transition layer is already present for notification ADMISSION
(`background-notify-authority-elm.ts`) and the coordinator dispatches its
decisions. The observed failure is not a missing decision function: it is that
the *fact* "this owned terminal identity is still owed" is spread over three
mutable collections (`notificationMarkers`, `heldTerminalResults`,
`nonNotifyTerminalObservations`) plus a reserved-marker set, read through one
concatenating accessor with no de-duplication, while settlement is performed
per-path (Path B, Path C, delivered-observation settlement). Extracting
transitions over that shape would mirror the existing distributed authority
rather than replace it.

| Domain | Current complexity | Proposed extraction boundary | Authorities replaced | Mutable state eliminated | Effects preserved | Conservation witnesses | Expected benefit | Migration risk |
|---|---|---|---|---|---|---|---|---|
| Execution lifecycle | low (one manager, one exit transition) | none | — | — | — | hoba01, command-job-manager | none | n/a |
| Observation ownership + settlement | HIGH (3 collections + reserved set, 3 settlement paths) | one observation-state authority per (session, task, jobId) | the three collections + reserved markers | yes — one entry per logical observation | Path B, Path C, delivered settlement, BCB conjunct | hce01-w5, hots01, tcd01 | removes the divergence class F1 structurally | MEDIUM (every settlement path rewires) |
| Wait admission / resolution | low-medium | none | — | — | — | hoba01, a2 | none | n/a |
| Notification eligibility / settlement | medium (Elm already owns admission) | keep Elm; feed it the consolidated state | Elm stays | partial | wake enqueue, discardQueuedWake | coordinator/Elm suites | coherence with ownership | LOW once consolidated |
| Continuation admission | medium (TWL hold + runtime) | none | — | — | — | agent-runtime suites | none | n/a |
| Queue reconciliation | medium | falls out of the consolidated authority | per-bucket cleanup | yes | discardQueuedWake | tcd01 | removes stale-entry class | LOW |

## Why not one state machine for all six domains

The six domains do not share one coherent authority: execution belongs to the
job manager, ownership/settlement to the coordinator, continuation to the
runtime plus the ledger. A single machine would have to encode three independent
epochs (process, owner task, ledger task) and would duplicate BCB, BCTL and TODC
decisions that already exist. `BOUNDED_TRANSITION_EXTRACTION_JUSTIFIED` is
therefore not recommended for this ACT either: the pre-requisite is the
consolidation of the observation-ownership state.

## Order of work

1. Consolidate the three ownership representations into one keyed authority
   (behaviour-preserving; conserves Path B/C settlement semantics).
2. Only then extract `State × Event → Next State + Effects` for observation
   ownership, with effects `enqueue wake`, `settle observation`, `publish
   projection`.
3. Leave the existing Elm admission authority in place; it already receives a
   decision-shaped input.

No extraction was implemented in this ACT.
