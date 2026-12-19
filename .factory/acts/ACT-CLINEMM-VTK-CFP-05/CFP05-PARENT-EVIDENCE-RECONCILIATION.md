# ACT-CLINEMM-VTK-CFP-05 — Parent (CFP-04) Evidence Reconciliation

Date: 2026-12-20
Successor of: ACT-CLINEMM-VTK-CFP-04 (D1 CFP04_LOCAL_CONCURRENCY_AND_RECOVERY_SOURCE_QUALIFIED)
Scope: bounded integrity corrections to four CFP-04 evidence claims and one carried-forward
correspondence gap. **No parent file is modified.** This record is additive.

Parent evidence root: `.factory/acts/ACT-CLINEMM-VTK-CFP-04/` (preserved byte-for-byte).

## Q04b — "resident view" was a second storage-backend read

- **Parent claim (as recorded):** Q04b observed the durable sidecar advanced after the
  injected post-write error and that no successful publication notice was emitted.
- **Correction:** the parent's `residentView` variable was populated by
  `held.backend.readSessionCompactionState(sessionId)`, i.e. **another storage-backend
  read of the same durable file**, NOT an observation of the host's resident in-memory
  `session.compactionState` (the field the host assigns only after `persistSessionCompactionState`
  resolves — `local-runtime-host.ts` `persistActiveSessionCompactionState` line ~3504).
- **Corrected qualification (two distinct facts preserved):**
  1. **Durable advancement after the acknowledgment-failed write IS observed** (the real
     write executed before the injected throw; on-disk sidecar = the new candidate).
  2. **Absence of the successful publication notice IS observed** (0 `compacted` notices).
  3. **Resident divergence / rollback is UNOBSERVED** — no production observation of the
     in-memory `session.compactionState` after the throw was captured. The source branches
     (the in-memory assignment occurs after `await persistSessionCompactionState`, which
     threw) predict the resident field did NOT advance, but that is a *structural* reading,
     not an executed observation. It is labelled `STRUCTURAL (UNOBSERVED)` here.
- CFP-05 does not build new diagnostics to close this secondary residue. The class of
  CFP-04 Q04b is thus: durable write observed; resident state UNOBSERVED.

## Q02b — static invalid-prefix refusal vs authorized prefix mutation

- **Executed (CFP-04 Q02b):** a statically constructed candidate whose `source_prefix_hash`
  bound a *tampered* prefix was presented through the public
  `updateSessionCompactionState` API; the host refused it and nothing was written (durable
  bytes and store attempt count unchanged). This remains **observed**.
- **NOT_EXECUTED (must not be conflated):** an *authorized* mutation of a persisted
  canonical prefix *during* an asynchronous compaction (i.e. the canonical prefix changing
  under a held candidate such that an already-committed sidecar's prefix binding is
  invalidated). The real core has no source-authorized transition that rewrites a persisted
  canonical prefix, so that path is recorded as `NOT_EXECUTED` with that source reason.
- Both facts are preserved separately here:
  `Q02b_INVALID_PREFIX_STATIC_REFUSED = EXECUTED` and
  `Q02b_AUTHORIZED_PREFIX_MUTATION_DURING_COMPACTION = NOT_EXECUTED (no source transition)`.

## Replay provenance — synthetic production-shaped equivalent

- The CFP-04 executable schedule (`Cfp04ConcurrencyRecoveryScheduleWitness`,
  `cfp04.replay-harness.dfy`) is a **manually constructed production-shaped equivalent**
  of the recorded local observations. It is **not** a replay of a captured runtime trace.
- CFP-04's real local witness facts (`cfp04.local-concurrency-recovery.witness.test.ts`,
  `SYNTHETIC_REAL_PRODUCTION_SEAM`) remain genuine production-seam observations and are
  labelled separately from the `SYNTHETIC` model schedule.
- For CFP-05: the model execution harness is likewise labelled `SYNTHETIC` and, where it is
  driven by the fixture's own canonical row values, labelled
  `SYNTHETIC (source-bound fixture rows, production-shaped equivalent)`. The real connected
  comparisons stay in the `SYNTHETIC_REAL_PRODUCTION_SEAM` layer.

## Obligation identity drift — canonical FP-01..FP-10 restored

- CFP-04's `OBLIGATION-MATRIX.json` re-worded several CFP-01 frozen obligations (e.g.
  FP-02 became "canonical identity/provenance", FP-04 "authority conservation across
  unrelated stores", FP-05 "stale/cancelled/failed candidates", FP-08 "recovery
  correspondence"). CFP-05 restores the **canonical CFP-01 frozen FP-01..FP-10 text**
  (`CFP-FORMAL-CONTRACT.md` §3) verbatim in its `OBLIGATION-MATRIX.json` and reports two
  distinct status columns (abstract-proof vs production-correspondence).
- Parent verified theorems are preserved (K01–K06, K05/K06, CFP-04 prefix replay). New
  CFP-05 evidence is scoped only to the bounded selector/overflow domain.
- Standing parent scoping carried forward unchanged: **FP-03 remains PARTIAL** where carried
  identities (canonical `toolUseId`) are absent from carried text; **FP-09 abstract
  availability** is a separate claim from carry-map equality.

## G1 — timestamp-fallback vs count-dominant stale ordering

- Carried forward: `isIncomingCompactionStateStale` is count-dominant when
  `source_message_count` differs (incoming smaller ⇒ stale), and falls back to timestamp
  comparison only at equal count. BUT the durable-commit queue in
  `persistActiveSessionCompactionState` compares the incoming candidate against the current
  installed state **only while the current state still projects** over the incoming source
  view; when it does not, the guard falls back to
  `Date.parse(incoming.updated_at) < Date.parse(current.updated_at)` — admitting a
  *shorter-prefix* candidate with a *later* timestamp over a longer-prefix installed state.
- CFP-05 makes **no change** to this guard. It characterizes the branch in W3-B06 if the
  real public API can safely reach it in disposable state; otherwise records
  `NOT_EXECUTED` with the shortest reopen condition.
- Distinction preserved: a **representation-boundary regression** is not by itself proof of
  authoritative fact loss or required-availability loss; B06 carries a discriminating control.

## Summary of corrected classifications

| CFP-04 item | Corrected classification |
| --- | --- |
| Q04b durable advancement | OBSERVED |
| Q04b successful-notice absence | OBSERVED |
| Q04b resident divergence/rollback | UNOBSERVED (STRUCTURAL reading only) |
| Q02b static invalid-prefix refusal | EXECUTED (refused, no durable write) |
| Q02b authorized prefix mutation during async compaction | NOT_EXECUTED (no source transition) |
| CFP-04 schedule replay | SYNTHETIC production-shaped equivalent (not captured trace) |
| CFP-04 local witness | SYNTHETIC_REAL_PRODUCTION_SEAM (retained) |
| G1 stale-order fallback | characterized in B06; guard unchanged |

