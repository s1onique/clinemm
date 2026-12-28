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

## 3A. DRIFT EXTENSION + NEW OPEN FINDING (marker-bound owner-drift divergence)

The comparator was extended to realize the DRIFT dimensions at the real commit-time revalidation
(`ownerMatch=false` by changing the active owner identity after capture; `heldEqual=false` by mutating
the owned-job roster after capture). Compared projection is now every oracle row EXCEPT the dedupe dim
(`dup=true`) over the reachable entitlement relation: **128 of 512 rows**.

Command: `bunx vitest run --root apps/vscode --config vitest.config.stq01c3.ts src/sdk/__tests__/task-work-ledger.c5.w3.3-correspondence.test.ts`
Result: **1 passed (1)**, 171 ms.
Observed:
`[C5-W3.3-CORRESPONDENCE] {"oracleRows":512,"compared":128,"partition":{"deny_stale":84,"deny_guard":6,"admit":4,"deny_empty_held":2,"deny_entitlement":32},"mismatches":[],"knownDivergence":[{"key":"marker_bound|positive|mp=true|mid=true|owner=false|held=false|cap=true","model":"deny_stale","production":"delivered"},{"key":"marker_bound|positive|mp=true|mid=true|owner=false|held=true|cap=true","model":"deny_stale","production":"delivered"}]}`

### THE FINDING — model-vs-production divergence on the `marker_bound` path

Production code (`apps/vscode/src/sdk/sdk-session-event-coordinator.ts`, the commit-time revalidation):

- `markerBoundDrifted` compares **only the marker identity** (`liveMarker.sessionId` / `taskId` / `epoch`
  against the captured facts).
- `independentDrainDrifted` — the block that revalidates `activeSession.sessionId`, `taskIdNow`,
  `epochNow`, `heldIdsNow`, `countNow`, `idsUnchanged` — runs **only** when
  `capturedAuthoritySource === "independent_result_drain"`.

Consequence, exercised at the real seam: a **marker-bound** request whose **active owner changed**
while the asynchronous consult was in flight still returns `delivered` (enqueue), whereas the proved
model `stq01c5.e31-entitlement-conservation.dfy` says `deny_stale` for that arm. Exactly **two** arms
diverge (both `owner=false`, `mp=true`, `mid=true`, `cap=true`); roster drift at `marker_bound` is
`admit` in the model and `delivered` in production (no divergence); the other 126 compared rows match
(**0 mismatches**).

### Disposition required before W3 can be attested (operator decision)

- (a) **bounded repair** — add active-owner (session/task/epoch) revalidation to the marker-bound
  commit-time path; this is inside the ACT's authorized "commit-time revalidation seam"; or
- (b) **model correction** — the marker-bound spec must model the INCUMBENT behaviour
  (F1: "incumbent marker-bound decision unchanged, except no relaxation of proven stale
  revalidation"), i.e. owner drift is not revalidated on the incumbent marker-bound path.

Either way the divergence must be resolved. The comparator does not silently accept it: the two arms
are recorded in `knownDivergence`, the expected arm list is asserted exactly, and the test FAILS if the
divergence grows or disappears without a repair.

## 4. Non-modification statement

No production source, Elm kernel, generated artifact, or predecessor receipt was modified by W3.3.
