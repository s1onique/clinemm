# Handoff — allocation-boundary observations for the expensive-episode and decomposition investigations

**From:** ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01
**To:** the expensive-episode investigation (`twl-ec-w1-expensive-episodes`) and the
decomposition investigation (`.factory/acts/ACT-CLINEMM-TWL-DECOMPOSITION-GUIDANCE-01`,
`...-HANDOFF-01`).

## 1. The question this closes

Both investigations were blocked on the same unreadable quantity: **how many
times did an obligation's execution allocation actually end?** The ledger
counted only EXPLICIT yields, so a session with 158 charged rounds and 0 yields
could not be read — the charged-round total could not say whether it was one
long allocation (impossible past the limit of 8) or several allocations.

That quantity is now committed, exact, and separately named.

## 2. The measurements

| Measurement | Meaning | Exactness | Surface |
|---|---|---|---|
| `allocation.expiries` | COMMITTED quantum expirations | exact, counted once per committed transition | `projectTerminalTelemetry(snapshot).allocation.expiries`; `ClineTerminalTelemetryReport.allocation.expiries`; the terminal telemetry footer line "allocation boundaries" |
| `allocation.renewals` | COMMITTED same-item renewals after an expiry | exact | the same three surfaces |
| `allocation.coverage` | `tracked` / `partial` / `unavailable` | exact | the same three surfaces |
| `runtimeObservations.ownerlessRounds` | runtime rounds that executed with NO owner of the quantum | exact observation, **runtime** — not canonical ledger state | `ClineTerminalTelemetryReport.runtimeObservations.ownerlessRounds`; `getTaskWorkLedgerRuntimeObservations(sessionId)` |
| `item.expiryCount`, `item.renewalCount` | per-obligation breakdown | exact | the committed sidecar `<sessionId>.work-ledger.json` |

## 3. How to read them — three rules

1. **`allocation.expiries` is NEVER `chargedRounds / 8`.** It comes only from
   committed transitions. A run's charged-round total and its expiry count are
   independent facts, and the ratio between them is not meaningful.
2. **`allocation.coverage` gates every reading.**
   - `tracked` — the counters are complete from the ledger's initialization.
   - `partial` — the counters are exact from a restore onward; the earlier
     history is UNKNOWN. This is the case for every session that ran before this
     ACT, including all 13 retained sessions in the predecessor's
     `historical-reconciliation.json`.
   - `unavailable` — the ledger does not maintain the counters at all; the
     counts are `null`, never a fabricated zero.
3. **The three counters are separate namespaces.** `yields` counts EXPLICIT
   yields (and only the composed handoff, which the model reaches as
   `yield_quantum` + `select`). `allocation.expiries` counts committed
   expiries. `allocation.renewals` counts same-item renewals after an expiry.
   A renewal is NOT a decomposition and an expiry is NOT a handoff.

## 4. For the expensive-episode investigation

An expensive episode is now attributable rather than inferred:

- `allocation.expiries` on the offending item says how many committed allocation
  boundaries it crossed;
- `allocation.renewals` says how many of those boundaries were followed by
  re-allocating the SAME obligation — the signature of an obligation that keeps
  being renewed instead of being decomposed or settled;
- `runtimeObservations.ownerlessRounds` says how many runtime rounds executed
  while nobody owned the quantum, i.e. how much execution happened outside the
  ledger's accounting entirely;
- `allocation.coverage` says whether the numbers may be read at all for a
  historical session.

Read together, they separate the three candidate explanations for an expensive
episode — a genuinely long single allocation (impossible past 8), repeated
renewals of the same obligation, and unaccounted ownerless execution — which
were previously indistinguishable.

## 5. For the decomposition investigation

`allocation.renewals` is the scheduling-side quantity, and it is now separable
from a scope decision: a same-item renewal is counted by the renewal counter, an
explicit handoff by the yield counter, and a DECOMPOSITION by neither. A
decomposition can therefore be evaluated against the number of renewals the
scheduler forced, without conflating scheduling pressure with a scoping choice.

## 6. Caveat

The counters exist only from this ACT forward. Every session that ran before it
reports `partial` (exact from its restore onward, earlier history unknown) or
`unavailable`. No historical expiry count has been reconstructed, estimated, or
backfilled from charged-round totals — that reconstruction is exactly what the
predecessor could not do honestly, and this ACT does not pretend to do it
either.
