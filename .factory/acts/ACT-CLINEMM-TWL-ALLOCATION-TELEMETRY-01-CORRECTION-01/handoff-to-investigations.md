# ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01-CORRECTION-01 — downstream handoff

This handoff is written for the NEXT investigation. It states what the
allocation telemetry now measures, what it does NOT measure, and the two
corrections that were applied to the predecessor's records.

## 1. What the allocation counters are

| Counter | Meaning |
|---|---|
| `expiryCount` (per item) | the number of COMMITTED quantum expirations of this item's allocations |
| `renewalCount` (per item) | the number of committed SAME-ITEM renewals that followed an expiration |
| `renewalPending` (per item) | the durable marker that an allocation of THIS item ended in expiry and has not yet been renewed |

`expiryCount` and `renewalCount` are committed ledger state: they live on the
durable snapshot and survive a restart. `renewalPending` is the durable marker
that pairs an expiration with the renewal that consumes it.

The model-level coverage flags are separate:

| Flag | Meaning |
|---|---|
| `allocationTracking` | this ledger maintains the allocation-boundary counters at all |
| `allocationHistoryComplete` | the counters are complete from this ledger's initialization onward |

A ledger restored from a pre-correction sidecar has `allocationTracking =
true` and `allocationHistoryComplete = false`: it maintains the counters FROM
THE RESTORE ONWARD, and its earlier history is UNKNOWN. The terminal report
renders that as coverage `partial`. It is never rendered as a measured zero.

## 2. `renewalCount` INCLUDES DEFERRED RESELECTION — read this before drawing conclusions

`renewalCount` counts EVERY committed same-item renewal, and a renewal is
consumed by the next `select_item` of the SAME item. That includes a
**deferred reselection**: an item whose allocation expired, and which the
model (or the host's bounded continuation) selects again LATER — after other
work, after a restoration, after a host restart — consumes the pending marker
and is counted as a renewal just the same.

**A renewal is therefore NOT evidence of an immediate continuation.** A renewal
count of 1 may mean "the model picked the item straight back up", or it may
mean "the model came back to it much later, in a different turn, under a
different activation". The counter cannot distinguish these, and this ACT did
not add anything that would.

## 3. What these counters DO NOT establish

Stated explicitly, because the temptation to over-read them is the main risk:

- **They do NOT establish stagnation.** A rising `expiryCount` says that
  allocations ran out of quantum; it does not say the work was stuck, and it
  does not distinguish a hard item from a badly-chosen quantum bound.
- **They do NOT establish causality.** Nothing here shows that an expiry
  CAUSED a later expiry, a renewal, a delay, or a waste of effort. The
  counters are counts of committed transitions, not a causal model.
- **They do NOT establish waste.** No counter here measures cost, waste,
  redundancy, or opportunity loss. A renewal is not "wasted work"; an expiry
  is not "wasted time". The counters deliberately do not name any of those.
- **They are not a quality or productivity metric.** They describe the
  SCHEDULING boundary of the ledger, nothing about the work itself.

The correction changed only the CORRECTNESS of how these counters are
recorded, validated and reported. It did not add any interpretation, and it
did not change the quantum, the decomposition rules, the renewal policy or
the execution policy.

## 4. The runtime observations are a DIFFERENT namespace

`runtimeObservations.ownerlessRounds` counts the UNIQUE runtime rounds that
executed while NO item owned the quantum. `runtimeObservations.ownerlessRoundObservations`
counts the DELIVERIES the host saw — the two differ exactly when one round
was delivered more than once, which the runtime's per-listener delivery
contract makes possible.

These are HOST-LOCAL, IN-MEMORY observations, not ledger state:

- they are never written to the committed snapshot and never enter the
  canonical expiry/renewal counts;
- the payload carries `window: "binding_lifetime"`, so they cover the CURRENT
  BINDING only — they are cleared at binding disposal and are gone after a
  host restart. **They are not task-lifetime counts and must not be read as
  such.**

## 5. The corrections applied to the predecessor's records

The predecessor ACT (`ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01`) recorded its
own qualification as `LIVE` / `ALLOCATION_TELEMETRY_LIVE_QUALIFIED`. That
classification was not supportable and is corrected, with the predecessor's
recorded observations preserved verbatim:

| Leg | Corrected classification |
|---|---|
| The real production sidecar `1796297782580_x0lh9.work-ledger.json` | **REAL** |
| The scripted round-feed execution through the new kernel | **SYNTHETIC_REAL / REAL_PRODUCTION_SEAM** |
| A running extension carrying the new implementation | **NOT_EXECUTED** |

The correction is recorded inline in the predecessor's own
`live-qualification.json` and `terminal.md`. The HISTORICAL predecessor
(`ACT-CLINEMM-TWL-QUANTUM-ENFORCEMENT-RECON-01`) was not touched at all.

## 6. What the next investigation must NOT assume

- That an allocation expiry means the work was stuck. See §3.
- That a renewal means an immediate continuation. See §2.
- That `ownerlessRounds` is a task-lifetime count. See §4.
- That the predecessor's `LIVE_QUALIFIED` disposition survived. It did not;
  see §5.
- That a legacy sidecar's allocation history is zero. It is UNKNOWN, and is
  reported as coverage `partial`.
