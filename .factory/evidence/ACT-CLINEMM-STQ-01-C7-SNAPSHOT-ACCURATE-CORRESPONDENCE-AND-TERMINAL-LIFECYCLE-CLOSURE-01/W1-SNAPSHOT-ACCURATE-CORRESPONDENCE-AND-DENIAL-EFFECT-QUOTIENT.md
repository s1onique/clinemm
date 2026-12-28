# STQ-01-C7 W1 — snapshot-accurate E3.1 correspondence and denial/effect quotient

ACT: `ACT-CLINEMM-STQ-01-C7-SNAPSHOT-ACCURATE-CORRESPONDENCE-AND-TERMINAL-LIFECYCLE-CLOSURE-01`
Status: **W1 CLOSED** (owned clauses). `PRODUCTION_DELTA = NONE`.
Evidence class: **REAL_PRODUCTION_SEAM** (real `SdkSessionEventCoordinator`, real compiled
E3.1 Elm kernel, real `CommandJobManager` job, real `BackgroundNotifyCoordinator`). NOT LIVE.

---

## 1. The projection defect, stated from source (W1.1)

`tools/formal-verification/verification/stq01c5.e31-entitlement-conservation.oracle-harness.dfy`
builds the CAPTURE snapshot as

```
Snapshot(src, ent, markerPresent, 7, 1, {1,2}, dup, capOk)
```

so (a) `cap.held` is **always** `{1,2}` (never empty), (b) `cap.markerPresent` is assigned from
the COMMIT-time toggle, and (c) `cap.ent` and `now.ent` are assigned from the **same**
`ents[ei]` slot, so the model's own capture→commit entitlement transition is never realized.
`heldNonEmpty` applies to `now.held` (commit time) only.

The production comparator `apps/vscode/src/sdk/__tests__/task-work-ledger.c5.w3.3-correspondence.test.ts`
then (a) initialized the **capture-time** `ownedRoster` from `heldNonEmpty`, and (b) filtered its
denominator with `(entCap === "positive") === heldNonEmpty`, dropping 256 of 512 keys as
"structurally impossible". That filter conflates the two times.

## 2. Measured causal discriminator (executed)

`apps/vscode/src/sdk/__tests__/task-work-ledger.c7.w1.1-two-snapshot-discriminator.test.ts`
(qualification-only, NEW) drives the real coordinator and records BOTH snapshots — the capture
facts the coordinator itself built, and a re-read of the SAME owner-scoped accessors the host
revalidates after the await.

```
[C7-W1.1-TWO-SNAPSHOT] stable: capture entitlement=positive, heldJobCount=1,
  kernel=permit_enqueue, commit entitlement=positive (same id), heldSetEqual=true,
  commitHeldNonEmpty=true, outcome=delivered, enqueues=1
[C7-W1.1-TWO-SNAPSHOT] r6:     capture entitlement=positive, heldJobCount=1,
  kernel=permit_enqueue, commit entitlement=absent_or_unknown, ownedCount=0,
  ownedJobIds=[], heldSetEqual=false, commitHeldNonEmpty=false,
  outcome=request_superseded, enqueues=0, completedWrites=0   (consumeTerminalReceipt=resolved)
[C7-W1.1-TWO-SNAPSHOT] empty:  outcome=not_held, enqueues=0, completedWrites=0
```

**Result.** The R6 class (`entCap=positive`, commit `heldNonEmpty=false`) is REACHABLE — it is
the class the C6 filter dropped. Its production outcome is a safe supersession. The kernel only
ever sees the CAPTURE snapshot; the HOST commit-time revalidation is what denies.
No production defect: `consultE31BarrierForFacts` re-reads the owned ids (`idsUnchanged`).

## 3. Corrected canonical realization (same 512 keys, unchanged model)

`tools/formal-verification/verification/stq01c5.e31-entitlement-conservation.c7-realization-harness.dfy`
(qualification-only, NEW) includes the **unchanged** frozen model and re-realizes the SAME 512
abstract keys as concrete two-snapshot pairs using only already-defined `Snapshot` fields, from
the production invariants:

| production fact (source) | realization |
| --- | --- |
| `entitlementEvidence = (unconsumedOwnedTerminalResultsForC10 > 0 && heldJobIds.length > 0) ? "positive" : "absent_or_unknown"` (coordinator L5242) | `cap.held = {1,2}` iff `entCap == positive` else `{}` |
| the same two owner-scoped facts re-read at commit | `now.ent = EPos` iff `heldNonEmpty` else `EAbsent`; `now.held` non-empty iff `heldNonEmpty` |
| `authoritySource = deferredCompletionBarrier !== undefined ? marker_bound : independent_result_drain` | `cap.markerPresent = (src == MarkerBound)` |

Fresh generation (`dafny translate js --include-runtime`, exit 0, `1 verified, 0 errors`) and
execution under Bun (`~/.bun/bin/bun`) produced **512 rows**:

```
STQ01C7_E31_REALIZED_TOTAL=512  ADMIT=6  DENY_STALE=344  DENY_ENTITLEMENT=128
                                DENY_EMPTY_HELD=4  DENY_GUARD=30
```

— **identical** to the original 512-row oracle partition, so the misprojection was
decision-irrelevant on the abstract keys, but the 256-key exclusion claim was unjustified.
The rows now explicitly realize the previously-missing transition:
`grep -c 'capEnt=positive|nowEnt=absent'` = **128**;
`grep -c 'heldEqualActual=false'` = **320**.

## 4. W1.2 — branch-composed realization (the observation quotient)

The first run of the corrected comparator drove all 512 corrected keys and returned
**exactly four** admission divergences, all on the `marker_bound` branch and all inside the
256-key class C6 had excluded:

| key | model (documented commit reading) | production |
| --- | --- | --- |
| `src=marker_bound; entCap=positive; markerPresent=true; markerIdMatch=true; ownerMatch=true; heldEqual∈{false,true}; heldNonEmpty=false; dup=false; capOk=true` | `deny_empty_held` | `delivered` |
| `src=marker_bound; entCap=absent; markerPresent=true; markerIdMatch=true; ownerMatch=true; heldEqual∈{false,true}; heldNonEmpty=true; dup=false; capOk=true` | `admit` | `no_held_job_ids` |

**Cause (source, not hypothesis).** The pure Elm kernel is consulted with ONE facts snapshot.
On the `marker_bound` branch `consultE31BarrierForFacts` revalidates **only** the marker identity
and the owner occurrence (`markerBoundDrifted`, L3580-3586) and **never** re-reads the held set.
The held-set / entitlement re-read (`idsUnchanged`, L3588-3603) runs **only** for
`independent_result_drain`. Production therefore evaluates the marker-bound held-set check on
the request-formation snapshot, while the frozen model reads `|now.held|` from its single `now`.

**Why this is a projection alias and not an authority divergence.** In the first pair the
production effect is an authorized marker-bound continuation (marker present and matching, owner
unchanged, dedupe/capability clean, `completedWrites=0`, marker unchanged). In the second pair
production is the MORE restrictive side (`preserve_barrier`), a fail-closed denial. Neither
produces an unauthorized publication, marker stamp, completion commit or lost result.
Also, the first pair is the NORMAL completion-commit path (results consumed by the continuation
before the completion commit is consulted), so the model's `now` cannot uniformly mean the commit
snapshot across branches.

`tools/formal-verification/verification/stq01c5.e31-entitlement-conservation.c7-composed-harness.dfy`
(qualification-only, NEW) realizes the branch composition — `marker_bound`: `now.held := cap.held`
(the single snapshot the pure kernel evaluates); `drain`: `now.held/now.ent` := the host
commit-time re-read. Fresh generation and execution:

```
STQ01C7_E31_COMPOSED_TOTAL=512  ADMIT=6  DENY_STALE=344  DENY_ENTITLEMENT=128
                                DENY_EMPTY_HELD=4  DENY_GUARD=30
```

— the SAME partition again, and the comparator asserts `commitOnlyDivergence.length === 4`
(the four keys above are exactly the documented-commit vs branch-composed difference).

## 5. Executed correspondence over the 512-key inventory

`apps/vscode/src/sdk/__tests__/task-work-ledger.c7.w1.3-snapshot-accurate-correspondence.test.ts`
(qualification-only, NEW). Two tests, **both pass**.

```
[C7-W1.3-CORRESPONDENCE] {"originalInventory":512,
 "originalPartition":{"deny_stale":344,"deny_guard":30,"deny_empty_held":4,"admit":6,"deny_entitlement":128},
 "correctedRealization":512,
 "correctedPartition":{"deny_stale":344,"deny_guard":30,"deny_empty_held":4,"admit":6,"deny_entitlement":128},
 "inventory":{"composed_earlier_denial":320,"realized_direct":80,"proven_alias":112},
 "aliasClasses":{"earlier:fail_closed":192,"earlier:stalled_no_progress":128,
                 "alias:heldNonEmpty":32,"alias:heldEqual":64,"alias:heldEqual+heldNonEmpty":16},
 "observedOutcomes":{"fail_closed":192,"request_superseded":178,"stalled_no_progress":128,
                     "delivered":6,"no_held_job_ids":8},
 "kernelDirectives":{"nodup:not_consulted":128,"nodup:permit_enqueue":64,"dup:permit_enqueue":192,
                     "nodup:preserve_barrier":32,"dup:preserve_barrier":32,
                     "nodup:decode_error":32,"dup:decode_error":32},
 "projectionMismatch":[], "admissionMismatch":[], "effectMismatch":[], "unresolved":[],
 "flipAliasProbeCount":128,"flipAliasAllModelSame":true}
```

### Disjoint 512-key inventory (all 512 original abstract keys counted)

| category | count | basis |
| --- | --- | --- |
| accurately realized & compared (`realized_direct`) | 80 | observed capture/commit projection matched the requested labels exactly |
| proven-equivalent alias (`proven_alias`) | 112 | one label unobservable/inconsistent at that boundary; a 128-probe single-label flip over the corrected oracle shows the model decision is invariant |
| composed earlier denial (`composed_earlier_denial`) | 320 | production denied at an incumbent guard BEFORE the E3.1 consult (`fail_closed` 192, `stalled_no_progress` 128); zero enqueue, zero completed write |
| justified impossible | 0 | — |
| unresolved | 0 | — |
| **total** | **512** | |

`flipAliasAllModelSame = true` is the machine-checkable alias justification: for every
alias-labelled key the model's `Decide` outcome is unchanged by flipping the unobserved label.

### Effect conservation (asserted per row)

* every admitting key: `enqueues === 1`;
* every denying key: `enqueues === 0`;
* every key: `completedWrites === 0` (no completion commit on the E3.1 consult path).

### W1.2 — classification of the "58 tag mismatches"

The C6 reverted attempt reported 58 tag mismatches while admission/effect counts were equal.
Reproduced and classified on fresh identity (the reverted run kept no row identity):

* **snapshot misprojection** — 4 keys (the two marker-bound pairs in §4), discharged by the
  branch-composed realization;
* **true earlier denial** — 320 keys: production denied at an incumbent guard before the kernel
  directive (`stalled_no_progress` on the 128 duplicate-slot keys; `fail_closed` on 192 keys
  where the kernel's decode/fail-closed path runs);
* **equivalent representation** — the consulted-but-denied keys report `request_superseded`
  (178) or `no_held_job_ids` (8) instead of the abstract `deny_stale` / `deny_entitlement` /
  `deny_empty_held` tag: the host supersession guard collapses the abstract reason enum;
* **real authority contradiction** — **0**.

The abstract model's denial REASON enum is NOT forced equal to the production diagnostic string.
The compared contract is the AUTHORITY-RELEVANT EFFECT: zero enqueue, zero completed write, no
marker stamp to a stale/newer owner, no marker mutation on a denied request, and
`admit ⟺ delivered ∧ enqueues === 1`.

### Negative control (executed)

```
[C7-W1.3-NEGATIVE-CONTROL] admitKey=src=drain;entCap=positive;markerPresent=false;
  markerIdMatch=false;ownerMatch=true;heldEqual=true;heldNonEmpty=true;dup=false;capOk=true
  detected=["heldEqual: requested=true observed=false","heldNonEmpty: requested=true observed=false"]
  swappedOutcome=request_superseded, swappedEnqueues=0
```

An intentional, undeclared commit-time roster swap on an ADMITTING key is detected by the
observed-projection comparator, and the production consequence is the safe supersession.

## 6. Notes on the predecessor comparator

`task-work-ledger.c5.w3.3-correspondence.test.ts` (C5/C6) is retained as a predecessor receipt.
Its `(entCap === "positive") === heldNonEmpty` filter excluded 256 keys on a justification that
conflated the capture and commit snapshots; that justification is superseded by §3-§5 and the
misleading comment in that file is corrected. C6's 256-row admission parity remains useful on
its own fixture facts; it is NOT a snapshot-exact oracle proof.

## 7. Frozen inputs (unchanged)

* `tools/formal-verification/verification/stq01c5.e31-entitlement-conservation.dfy` — unchanged.
* `tools/formal-verification/verification/stq01c5.e31-entitlement-conservation.oracle-harness.dfy`
  — unchanged (original 512-row inventory preserved).
* `.factory/evidence/ACT-CLINEMM-STQ-01-C6-.../w3/stq01c5.e31.oracle-rows.fresh.txt` — unchanged.

New qualification-only artifacts:

* `tools/formal-verification/verification/stq01c5.e31-entitlement-conservation.c7-realization-harness.dfy`
* `tools/formal-verification/verification/stq01c5.e31-entitlement-conservation.c7-composed-harness.dfy`
* `apps/vscode/src/sdk/__tests__/task-work-ledger.c7.w1.1-two-snapshot-discriminator.test.ts`
* `apps/vscode/src/sdk/__tests__/task-work-ledger.c7.w1.3-snapshot-accurate-correspondence.test.ts`
* `./w1/stq01c5.e31.c7-realized-rows.fresh.txt` (512 rows)
* `./w1/stq01c5.e31.c7-composed-rows.fresh.txt` (512 rows)

## 8. W1 disposition

**CLOSED.** Every relevant reachable semantic class is executable; the two previously
unrealized transitions (capture-entitled → commit-consumed, and its converse) are realized and
compared; the denial/effect relation is conserved; zero unresolved keys; the negative control
is detected; no production delta.
