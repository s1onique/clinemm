# E8-LWNQ-01 — Retirement contract (W6)

**FIRST AND ONLY FROZEN RETIREMENT BOUNDARY. No production change is authorized in the qualification ACT.**

```
CANDIDATE_ID            S02-DUP-CLEARTASK-IDLE  (inventory record WR-018)
CURRENT_SOURCE_SEAM     apps/vscode/src/sdk/SdkController.ts:6482
                        this.turnStateTracker.set("idle")
                        inside clearTask()
CURRENT_DECISION_OWNER  SdkController.clearTask — a SECOND request for a decision it
                        already made 33 lines earlier at :6449
INTENDED_CANONICAL_OWNER SdkController.clearTask:6449
                        this.turnStateTracker.setWithWriter("idle", undefined,
                          this.writerIdentity("controller-clear-task"))
```

## Writers to retire

| Writer | Site | Why |
| --- | --- | --- |
| `WR-018` untagged `set("idle")` | `SdkController.ts:6482` | Same event, same phase, same function body, no intervening mutation. It overwrites the committed writer with the `unknown-legacy-writer` sentinel and clears the committed epoch. |

## Writers to retain (explicitly NOT in scope)

| Writer | Site | Why retained |
| --- | --- | --- |
| `WR-002` `TurnStateTracker.set` alias | `turn-state-tracker.ts:130-132` | The alias is a documented compatibility contract pinned by WPROV06. Retiring *callers* is not retiring the *alias*. |
| `WR-017` tagged clearTask idle | `SdkController.ts:6449` | The canonical decision owner. |
| `WR-019`/`WR-025` untagged cloud wiring | `SdkController.ts:3492` + cloud coordinator | Real cloud transitions. Retagging them would CHANGE committed provenance and is not authority-equivalent; they need their own causal capture (`REQUIRES_CAUSAL_CAPTURE`). |
| `WR-020` untagged askResponse error | `SdkController.ts:6600-6601` | Deliberate same-phase write that must advance `seq` (documented at :6574-6576). |
| `WR-009` guarded follow-up-abandoned idle | `SdkController.ts:3258-3262` | A *different* guarded event; not the clearTask duplicate. |
| `WR-001` `setWithWriter` | `turn-state-tracker.ts:155-229` | The authoritative single commit boundary (C01). |
| `WR-016` cancel `resumable` | `SdkController.ts:6142` | Writer identity is read at `sdk-session-event-coordinator.ts:4726`/`:5601`. Load-bearing. |

```
AUTHORIZED_SOURCE_SCOPE   apps/vscode/src/sdk/SdkController.ts — the single statement at
                          :6482 (plus its comment line at :6481). Nothing else.
                          Optionally: one regression test under apps/vscode/src/sdk/__tests__/.
```


## Protected invariants

| Invariant | Witness that must stay green |
| --- | --- |
| Final `clearTask` phase is `idle` | `application-ownership-control-coherence.aoc02.c24-c-bridge.test.ts` (post-clearTask capture) |
| Exactly ONE idle publication per `clearTask` | NEW regression test (below) |
| Committed writer after `clearTask` is `controller-clear-task` | NEW regression test |
| Committed epoch is preserved (not `undefined`) | NEW regression test |
| `set()` still means `setWithWriter(..., {writerId:"unknown-legacy-writer"})` | `turn-state-writer-provenance.wprov.test.ts` WPROV06 |
| Observer isolation, seq monotonicity, same-phase notification | `turn-state-writer-provenance.*` + `TaskTelemetryTracker` suites |
| E9 effect channel stays retired | `task-state.mutation-witness.test.ts` |

```
BASELINE_WITNESS      SdkController.prototype.clearTask driven with a REAL TurnStateTracker +
                      REAL MessageIdMinter + the INCUMBENT provenance diagnostic.
                      Baseline (entry source): 2 publications, final writer
                      unknown-legacy-writer, epoch undefined, seq 4, 2 deliveries.
NECESSITY_WITNESS     Same probe against the ablated subject: 1 publication, final writer
                      controller-clear-task, epoch 0, seq 3, 1 delivery.
                      Disposition: REMOVAL_CONSERVED.
```

## Required conservation tests (for the successor)

1. After `clearTask()`, `turnStateTracker.get().phase === "idle"` — phase conserved.
2. After `clearTask()`, `currentWriterId === "controller-clear-task"` — **the new assertion; it FAILS at entry source**, so the successor starts from a genuine RED.
3. After `clearTask()`, `currentEpoch === <the minter epoch at the time>` — not `undefined`.
4. The provenance ring contains **zero** `unknown-legacy-writer` records for the clearTask event.

## Contract deltas

```
EXPECTED_PUBLICATION_DELTA   -1 transition request, -1 seq mint, -1 subscriber delivery,
                             -1 provenance ring record per clearTask().
                             postStateToWebview call count is UNCHANGED.
EXPECTED_PROVENANCE_DELTA    committed writerId: unknown-legacy-writer -> controller-clear-task.
                             This is a CONSERVATION, not a change of intended semantics: the
                             sentinel is the diagnostic's own documented failure surface.
EXPECTED_SEQUENCE_DELTA      -1 mint. Monotonicity and cross-task ordering are preserved.
                             No consumer binds the absolute seq of a clearTask write.
ROLLBACK_BOUNDARY            Restore the single commented statement at :6482. No schema,
                             wire field, persistent state, feature flag or migration is
                             involved, so rollback is a one-line revert with zero residue.
REMAINING_UNKNOWN            (a) Whether the untagged CLOUD wiring (WR-019) should be
                             retagged - needs its own causal capture, NOT covered here.
                             (b) Whether the three pre-existing failing tests
                             (SdkController remote-config ordering, WPROV07.1, CMD02.1)
                             should be repaired - separate concern, not expanded here.
                             (c) No live dogfood observation was taken (forbidden by W8),
                             so this candidate's classification is
                             REAL_PRODUCTION_SEAM + SYNTHETIC_REAL composition, not LIVE.
```

## Why this is the strongest candidate

It is the only inspected site where **all** of the following hold simultaneously:

1. Two transition requests are **causally bound to the same event** (one synchronous function body, no intervening mutation).
2. The second request **adds no lifecycle information** — phase and anchor are identical.
3. The second request is **strictly information-destroying**: it replaces a tagged writer with the sentinel and erases the epoch.
4. **No incumbent test** asserts the duplicate exists, so removal is not fought by a stale contract.
5. Removal is **provably conserved** on five observables (executed, not inferred).

Every other candidate either protects a genuine invariant (`WR-016` cancel writer identity,
`WR-020` seq advancement) or requires a provenance-changing migration with its own causal
capture (`WR-019` untagged cloud wiring).

5. Subscriber delivery count for a `clearTask` from `streaming` is exactly **1**.
6. `seq` strictly increases across the transition (no absolute-value assertion).
