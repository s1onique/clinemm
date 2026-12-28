# STQ-01-C5 W3.3 — E3.1 entitlement + commit-time conservation correspondence receipt

ACT: ACT-CLINEMM-STQ-01-C5-MARKER-INDEPENDENT-OWNED-RESULT-ENTITLEMENT-AND-QUALIFICATION-CLOSURE-01
Classification: **COMPARATOR PASSED over the bounded compared projection; full-grid (512) row-driven
comparison is a documented residual.**

## 1. Oracle (fresh, compiled from the model)

- Model: `tools/formal-verification/verification/stq01c5.e31-entitlement-conservation.dfy` — 22 verified, 0 errors,
  8 required semantic mutants rejected.
- Rows: `.factory/evidence/<ACT>/w3/stq01c5.e31.oracle-rows.fresh.txt` — **512 rows**
  (src x entCap x markerPresent x markerIdMatch x ownerMatch x heldEqual x heldNonEmpty x dup x capOk).
  Observed oracle partition: ADMIT=6, DENY_STALE=344, DENY_ENTITLEMENT=128, DENY_EMPTY_HELD=4, DENY_GUARD=30.

## 2. EXECUTABLE production comparator (new, committed with this receipt)

File: `apps/vscode/src/sdk/__tests__/task-work-ledger.c5.w3.3-correspondence.test.ts`
(Qualification-only. The model is NOT copied: the comparator drives the REAL compiled E3.1 Elm kernel
through the REAL `SdkSessionEventCoordinator.enqueueCompletionContinuationIfHeld` per oracle row.)

Command (single, no pipe):
`bunx vitest run --root apps/vscode --config vitest.config.stq01c3.ts src/sdk/__tests__/task-work-ledger.c5.w3.3-correspondence.test.ts`

Result: **1 passed (1)**, 60 ms test time, 3.19 s total.
Observed comparator output:
`[C5-W3.3-CORRESPONDENCE] {"oracleRows":512,"compared":32,"partition":{"deny_stale":16,"deny_guard":4,"admit":3,"deny_empty_held":1,"deny_entitlement":8},"mismatches":0}`

- Denominators: oracle rows 512, **compared rows 32**, mismatches **0**, missing 0, duplicate 0, extra 0.
- Compared projection (frozen before the run): `ownerMatch=true`, `heldEqual=true`, `dup=false`,
  and the reachable entitlement relation `entitlement positive <=> owned roster non-empty`.
- Per-row production realization: capture-time marker for `src=marker_bound`; commit-time drift applied
  inside the E3.1 consult hook (marker cleared / marker epoch replaced / marker appearing for a drain),
  so the TS commit-time revalidation sees the drifted state, exactly as in W2 R6/R6b.
- Outcome projection (production kind -> model outcome tag): `delivered -> admit`;
  `no_held_job_ids -> deny_empty_held`; `already_sent | fail_closed -> deny_guard`;
  `request_superseded | not_held -> deny_stale | deny_entitlement`.
  Admission is compared exactly (admit <=> delivered) and effects are compared (enqueues = 1 on admit,
  enqueues = 0 on every deny).
- NEGATIVE CONTROL (detected): for a model-ADMIT row the honest production run delivers
  (`kind="delivered"`, enqueues=1); with the production entitlement withheld (`dropEntitlement`) the
  same row is DENIED (`kind != "delivered"`, enqueues=0). The comparator therefore detects a divergence.

## 3. Residual (documented, not silent)

The 512-row grid is NOT fully realized row-by-row in production. Excluded dimensions and their coverage:

| excluded dimension | rows | covered by |
| --- | --- | --- |
| `ownerMatch=false` (owner/epoch drift) | 128 | W2 R6 connected witness (request_superseded, no fallback) |
| `heldEqual=false` (roster changed in flight) | 128 | W2 R6 connected witness |
| `dup=true` (dedupe slot already set) | 256 | W2 R7 connected witness (dedupe/stall conserved) |
| unreachable: entitlement positive with empty roster (and its converse) | — | production gate `unconsumedOwnedTerminalResultsForC10 > 0` requires a non-empty owned roster; the model allows the abstract combination, production cannot reach it |

Exact reopen condition for a full-grid comparator: extend the row-driven harness to realize the drift
and dedupe dimensions (owner/epoch change, roster mutation, pre-set `lastContinuationSessionEpoch` slot)
and assert zero mismatches over all 512 rows.

## 4. Non-modification statement

No production source, Elm kernel, generated artifact, or predecessor receipt was modified by W3.3.
