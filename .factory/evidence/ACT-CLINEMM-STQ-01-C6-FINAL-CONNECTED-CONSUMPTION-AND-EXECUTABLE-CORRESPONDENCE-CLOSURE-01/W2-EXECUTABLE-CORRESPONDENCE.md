# STQ-01-C6 W2 — executable correspondence over the existing C5 models

ACT: ACT-CLINEMM-STQ-01-C6-FINAL-CONNECTED-CONSUMPTION-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01
Status: **W2.1 denominator frozen and the reachable half COMPARED (256 of 512 rows, 0 mismatches);
W2.2 remains OPEN.** W2 is NOT attested complete.

## W2.1 — E3.1 512-row grid

### 1. Full abstract inventory (measured, not assumed)

Source: the fresh oracle rows this ACT generated from the frozen model
`tools/formal-verification/verification/stq01c5.e31-entitlement-conservation.dfy`
(`dafny translate js --include-runtime`, executed under Bun; Node is absent):
`.factory/evidence/ACT-CLINEMM-STQ-01-C6-.../w3/stq01c5.e31.oracle-rows.fresh.txt`.

Measured: **512 abstract keys, 512 unique, 0 duplicate keys.** The nine binary
dimensions are `src` (marker_bound | drain) x `entCap` (positive | absent) x
`markerPresent` x `markerIdMatch` x `ownerMatch` x `heldEqual` x `heldNonEmpty`
x `dup` x `capOk`, 2^9 = 512.

Abstract partition (unchanged from C5): ADMIT 6, DENY_STALE 344,
DENY_ENTITLEMENT 128, DENY_EMPTY_HELD 4, DENY_GUARD 30.
Cross-tabulated by the (entCap, heldNonEmpty) pair, 128 rows each:

| pair | partition |
| --- | --- |
| positive/false | deny_stale 120, deny_guard 6, deny_empty_held 2 |
| positive/true | deny_stale 112, deny_guard 12, admit 4 |
| absent/false | deny_stale 56, deny_guard 6, deny_empty_held 2, deny_entitlement 64 |
| absent/true | deny_stale 56, deny_guard 6, admit 2, deny_entitlement 64 |

### 2. Reachable production projection — proof from the production composition

`apps/vscode/src/sdk/sdk-session-event-coordinator.ts` builds BOTH facts from ONE
consult-time state in the same object literal:

```
heldJobCount: heldJobIds.length
entitlementEvidence:
  unconsumedOwnedTerminalResultsForC10 > 0 && heldJobIds.length > 0
    ? "positive" : "absent_or_unknown"
```

`heldJobIds` comes from `getUnconsumedOwnedTerminalJobIds(activeSessionId, taskId)` and
`unconsumedOwnedTerminalResultsForC10` from the owner-scoped count; in
`background-notify-coordinator.ts` the count (`unconsumedTerminalCountForOwner`) and the
id list (`unconsumedOwnedTerminalJobIdsForOwner`) enumerate the SAME three owner-keyed
collections (notificationMarkers, heldTerminalResults, nonNotifyTerminalObservations).
So `entCap positive <=> heldNonEmpty` is an identity, not an assumption.

**Disjoint partition of the 512 abstract rows:**
- **EXCLUDED (structurally impossible at this boundary): 256 rows** —
  positive/false (128) and absent/true (128).
- **EXECUTABLE: 256 rows** — the two (entCap, heldNonEmpty)-matched pairs over BOTH
  values of the duplicate dimension.
- **RESIDUAL: 0 rows** of the reachable projection. (The duplicate class is no longer
  residual: it is exercised below.)

### 3. What was extended in the harness

File (qualification-only): `apps/vscode/src/sdk/__tests__/task-work-ledger.c5.w3.3-correspondence.test.ts`.

- The compared filter is now the full reachable projection (256 rows) instead of the
  C5 projection (128 rows, `dup=false` only).
- The duplicate dimension is realized through the REAL production dedupe route, not a
  fabricated state: the production dedupe slot is written only by an accepted enqueue
  (`lastCompletionContinuationSessionEpoch = continuationSessionEpoch` together with the
  held-set snapshot, coordinator L5323/L5336), and there is no setter for it. The
  harness therefore runs ONE genuinely **accepted priming request** in an admitted drain
  state (no marker, positive entitlement, non-empty unchanged roster, both tools
  registered) — verifying the priming outcome is `delivered` — then restores the row's
  own capture state and observes the row's OWN request. Only the row's own enqueue is
  counted; the drift hook (marker/owner/roster) is applied in the row phase only.
- Observed production kinds are recorded per duplicate class instead of being mapped
  onto a model tag for the duplicate half.

### 4. Observed result (fresh run, HEAD 21e335441)

```
[C5-W3.3-CORRESPONDENCE] {"oracleRows":512,"compared":256,
 "partition":{"deny_stale":168,"deny_guard":18,"admit":4,"deny_empty_held":2,"deny_entitlement":64},
 "observedKinds":{
   "nodup":{"fail_closed":64,"request_superseded":58,"delivered":4,"no_held_job_ids":2},
   "dup":{"stalled_no_progress":64,"fail_closed":32,"request_superseded":30,"no_held_job_ids":2}},
 "mismatches":[],"knownDivergence":[]}
```

- Denominators: abstract 512; excluded 256; **compared 256**; mismatches **0**;
  missing 0; duplicate 0; extra 0; known-divergence allowlist **empty**.
- Model partition of the compared rows: admit 4, deny_stale 168, deny_guard 18,
  deny_empty_held 2, deny_entitlement 64 (= 256).
- Effects: every admitted row enqueues exactly once; every denied row enqueues zero
  times (asserted per row).
- The duplicate half contains NO admissible row in the model, and no observed
  production decision for it was `delivered` (asserted: `observedKinds.dup.delivered = 0`).

### 5. Information-loss boundary for the duplicate half (honest quotient)

For `dup=true`, the production decision is NOT the Elm kernel's `SuppressDuplicate`
(`already_sent`): immediately before the E3.1 consult the coordinator clears the dedupe
slot whenever a prior accepted enqueue exists (`priorSortedHeld !== undefined`, L5180),
and the held-set progress classifier fires first. Decisive probe (temporary untracked
test, deleted afterwards, log line `[C6-DUP-PROBE]`): first request `delivered`
(`sentAfterFirst: true`), second and third same-epoch requests **`stalled_no_progress`**,
enqueue count stays 1.

Consequence, stated as an observation quotient and NOT as tag equality: for the 128
duplicate rows the comparator establishes **admission parity and zero-effect
cardinality** only; the specific model denial tag (deny_stale / deny_guard /
deny_entitlement) is **not observable** at that boundary because an earlier pre-consult
guard denies first. No new public field was added to obtain it, and no tag was selected
from the expected oracle outcome.

### 6. Still open in W2.1

- The committed `mapKind` still maps `request_superseded | not_held` onto the
  two-element set {deny_stale, deny_entitlement}. That is an expectation-shaped
  disjunction and must be replaced by an independently observed reason before the
  denial-tag comparison is claimed.
- The negative control is still the C5 one (perturb the production entitlement on a
  model-ADMIT row → denied, 0 enqueues). An additional **denial-class/guard**
  discriminator is still required by the ACT.

## W2.2 — C4 epilogue 12 x 6 grid — NOT STARTED

Unchanged: the comparator still compares 7 of 12 arms and 3 of 6 model effect fields;
5 arms remain residual in its own output (`stale` x accepted_success /
accepted_non_success / interruption, `current|accepted_success`,
`duplicate|accepted_success`); `reportRetained`, `payloadRetained`, `ledgerRecorded`
and `logicalTerminalCommits` are not compared; the negative control is still the bare
harness's inability to authorize success.

## Commits for this pass

- `21e335441` — ACTC6 W2.1: extend the E3.1 comparator over the reachable dup=true half
  (256 rows, real dedupe priming).
- (this document) — the W2 evidence commit.


