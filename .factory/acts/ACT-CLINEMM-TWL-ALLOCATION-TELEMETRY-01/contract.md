# ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01 — W0/W1 contract

## 0. Authority and conservation (W0)

| Fact | Value |
|---|---|
| ENTRY_HEAD | `80af6f886` (`docs(tel02): record the qualified source identity of the bounded correction`) |
| Predecessor ACT | `.factory/acts/ACT-CLINEMM-TWL-QUANTUM-ENFORCEMENT-RECON-01/` (contract.md, terminal.md, quantum-witnesses.json, historical-reconciliation.json, live-qualification.json, SHA256SUMS) |
| Predecessor witness suite | `apps/vscode/src/sdk/__tests__/task-work-ledger.quantum-enforcement-recon01.test.ts` (8/8 passing) — RETAINED unchanged |
| Predecessor terminal dispositions | `QUANTUM_ENFORCEMENT_CONFIRMED`, `YIELD_SEMANTICS_RECONCILED`, `RUNTIME_SCHEDULING_BYPASS NOT_REPRODUCED`, `YIELD_PROJECTION_DEFECT_REPRODUCED` |

The predecessor's evidence set is preserved verbatim; nothing in it is
rewritten. This ACT is its declared successor and implements ONLY the successor
recommendation in predecessor `terminal.md` §6(a): make the exhaustion
transition observable in the durable ledger so the exported counters can
witness it.

### Predecessor claim reconciliation (W0, required)

| Predecessor claim | Reconciliation accepted here |
|---|---|
| Accounting enforcement is not runtime execution enforcement | ACCEPTED. The quantum bounds round ACCOUNTING and OWNERSHIP. It does not pause the runtime, and no ordinary engineering tool is ledger-gated. This ACT changes no enforcement semantics. |
| T3 exercises the round-feed boundary, not the complete agent loop | ACCEPTED. T3 drives `feedTaskWorkLedgerRuntimeRound`, the production round-feed seam. It is not a full agent-loop replay, and it is not claimed as one here. |
| Historical aggregate: 13/13 sessions contain consecutive charged runs exceeding eight; observed maximum is 108 | ACCEPTED AS AN AGGREGATE ONLY. A consecutive charged run longer than the limit proves the item was charged across more than one allocation; it does NOT count expiry events. This ACT never derives an expiry count from charged runs. |
| Expiry mentions and consecutive charged runs are not exact expiry-event counts | ACCEPTED. Model-visible "quantum expired" notices are reconstructed evidence; a consecutive run is a lower-bound structure. Only a COMMITTED expiry transition counts, and only once. |
| Live corroboration is not exact-artifact qualification | ACCEPTED. Predecessor live evidence corroborates the enforcement behaviour; it is not a qualified read of a persisted expiry counter (none existed). |
| Predecessor P2 finding (yield counter excludes exhaustion) | ACCEPTED as the defect to repair. The predecessor's own remedy note is the design input for W1. |

No additional review cycle was performed or required.

## 1. The authoritative transition seams (W1, source-backed)

| Layer | Artifact |
|---|---|
| Sole transition authority | compiled Elm kernel `apps/vscode/elm/task-work-ledger/src/{Domain,Transition,Codec}.elm` (built by `elm/task-work-ledger/scripts/build-elm.sh` to `vendor/task-work-ledger.js`) |
| Commit engine | `apps/vscode/src/sdk/task-work-ledger/coordinator.ts` (`runExclusive` → `commitCandidate`) |
| Runtime round feed | `apps/vscode/src/sdk/task-work-ledger/session-host.ts` (`feedTaskWorkLedgerRuntimeRound`, `recordTaskWorkLedgerRound`) |
| Model surface | `apps/vscode/src/sdk/task-work-ledger/ledger-tool.ts` (composed `yield_quantum` + `select_item` handoff) |
| Durable persistence | `apps/vscode/src/sdk/task-work-ledger/snapshot-store.ts` (sidecar `<sessionId>.work-ledger.json`) |
| Canonical telemetry | `apps/vscode/src/sdk/task-work-ledger/terminal-telemetry-projection.ts` + `terminal-telemetry-report.ts` |

### 1.1 Where a committed expiry can be counted exactly once

`Transition.elm:1121-1134` — the exhausted branch of `recordRound` is the ONLY
place a quantum expiry is created. In that single transition the kernel
commits: the charged round identity, the item's `InProgress` (unfinished)
state, `activeItemId = Nothing`, a reset quantum `0/8`, and the effect
`YieldToParent "quantum_expired"`.

The COMMIT boundary is `coordinator.ts:753-828` (`runExclusive`): a candidate is
published as committed only after `commitCandidate` (`coordinator.ts:838-868`)
persisted it and the acknowledgement matched. Therefore a REFUSED transition, a
`commit_failed` (persistence failure) and a `not_persisted` outcome (an
already-known round identity, `NoEffect`) never carry an increment, while a
COMMITTED expiry carries exactly one — because the counter lives IN the
committed model and is therefore durable only if the transition was durable.

The host already observes this exact boundary: `session-host.ts:1352-1376`
publishes the `quantum_expired` scheduling notice from a COMMITTED outcome
only. Counting there would be equivalent but would NOT be canonical ledger
state; counting in the kernel model makes the measurement part of the
committed ledger, which is what the predecessor's remedy requires.

### 1.2 Where a same-item renewal can be distinguished

`Transition.elm:769-818` (`selectItem`) is the only authority that grants an
allocation. It cannot currently distinguish a FIRST allocation from a RENEWAL
of the same obligation, because the model does not remember that an allocation
ended in expiry.

The renewal discriminator must therefore be a canonical per-item fact: an
allocation that ends in expiry leaves a durable per-item marker; the NEXT
`select_item` of that same item consumes the marker and is, by construction, a
same-item renewal after expiration. Every other allocation path (a different
item, a first allocation, an explicit handoff to another item) leaves the
marker untouched and is NOT a renewal.

The explicit yield path (`Transition.elm:947-1043`) is not an expiry: it
resets the quantum and clears ownership but must NOT arm the renewal marker.

### 1.3 Ownerless runtime rounds (runtime observation, not canonical state)

`session-host.ts:1313-1318` — when the committed model has no active owner, a
runtime round is refused with `no_active_item`: the round is charged to nobody
and accounted to nobody, while the runtime keeps executing. This is a RUNTIME
observation at the existing round-feed boundary. It is deliberately NOT ledger
state: no commitment exists, so it cannot be canonical, and it must be reported
as distinct from the canonical counters.

### 1.4 Storage decision (after inspecting the schema compatibility rules)

`Codec.elm` already establishes the ADDITIVE-field pattern used by this ledger:
`pendingRequestRevision` (`Codec.elm:779-782`), `attestations` (`Codec.elm:783-789`)
and `chargedRoundIds` (`Codec.elm:790-794`) are decoded with `Decode.oneOf […]
Decode.succeed <default>`, so a snapshot that predates a field still decodes
and restores. `snapshot-store.ts:84-87` keeps `TWL_SNAPSHOT_SUPPORTED_SCHEMA_VERSIONS`
and the kernel upgrades deterministically (`Domain.elm:118-124`).

The canonical counters are therefore added to the EXISTING schema, additively,
with backward-compatible decoding:

- per item: `expiryCount` (committed expiries of that item's allocations),
  `renewalCount` (committed same-item renewals after an expiry),
  `renewalPending` (an allocation of this item ended in expiry and has not yet
  been re-selected);
- model level: `allocationTracking` (whether the ledger ever tracked allocation
  boundaries at all).

`allocationTracking` is what makes HISTORICAL COVERAGE honest: a sidecar written
before this ACT decodes with `allocationTracking = false` and is reported as
UNAVAILABLE, never as a fabricated zero. A sidecar written by this ACT tracks
from its first transition onward.

No new schema version, no new store, no new telemetry subsystem, and NO
backfill: expiry counts are never derived from charged rounds divided by the
quantum size.

## 2. The bounded implementation (W3)

### 2.1 Canonical, committed measurements (the Elm kernel)

| Field | Where it moves | Meaning |
|---|---|---|
| `item.expiryCount` | `Transition.elm`, the exhausted branch of `recordRound` — the ONLY place an expiry is created | committed quantum expirations of this item's allocations |
| `item.renewalPending` | armed by the same branch; consumed by `selectItem` | this item's allocation ended in expiry and has not yet been re-selected |
| `item.renewalCount` | `Transition.elm`, `selectItem`, only when it consumes this item's own `renewalPending` | committed same-item renewals after an expiry |
| `model.allocationTracking` | `initialize` → `True`; `restoreSnapshot` → `True` | the ledger maintains the counters at all |
| `model.allocationHistoryComplete` | `initialize` → `True`; left as the snapshot carried it on restore | the counters are complete from initialization |

Because the counters live IN the committed model, they are durable exactly when
the transition is durable: a refused transition, a `commit_failed` persistence
failure and a `not_persisted` duplicate round identity carry no increment, and
a committed expiry carries exactly one. An EXPLICIT yield (`yieldQuantum`) never
arms `renewalPending`, and `select_item` of a DIFFERENT item never consumes it.

### 2.2 Host-side RUNTIME observation (deliberately not canonical)

`session-host.ts` counts an OWNERLESS runtime round at the round-feed boundary
(`no_active_item`). It is published as `runtimeObservations.ownerlessRounds` in
the terminal telemetry report — its own field, never inside `counts`, and never
on the committed snapshot — because nothing is committed for it.

### 2.3 Exposure (existing surfaces only)

- `terminal-telemetry-projection.ts` publishes `allocation: { expiries, renewals, coverage }`.
  `coverage` is `tracked` / `partial` / `unavailable`; `unavailable` means the
  history is UNKNOWN and the counts are `null` — never a fabricated zero.
- `terminal-telemetry-report.ts` publishes `allocation` as its own field (never
  folded into `counts`, so no consumer can read `counts.yields` as a boundary
  count) and renders an explicit footer line.
- `ClineTerminalTelemetryReport` carries `allocation` and `runtimeObservations`.
- The TASK-HEADER PROGRESS BAR is untouched: the kernel's operator projection
  (`encodeProjection`) was not extended, so `deriveTwlProgress` renders exactly
  what it rendered before.

### 2.4 Legacy compatibility

The new fields are ADDITIVE and decoded with `Decode.oneOf [… Decode.succeed
<default>]`, the pattern this ledger already uses for `pendingRequestRevision`,
`attestations` and `chargedRoundIds`. A sidecar written before this ACT decodes
without them and stays adoptable; its allocation history is reported as
`partial` (exact from the restore onward, earlier history unknown) or
`unavailable` (no counters at all), never as zero. The host's `snapshotValid`
accepts the fields as absent but fails closed on a PRESENT counter that is not
a non-negative integer.
