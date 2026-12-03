# ACT-CLINEMM-TWL-QUANTUM-ENFORCEMENT-RECON-01 — W1 production scheduling contract

Source-backed. Every row cites the file and line that owns the behaviour.

## 0. Where the authority lives

| Layer | Artifact |
|---|---|
| Sole transition authority | compiled Elm kernel `apps/vscode/elm/task-work-ledger/src/{Domain,Transition,Codec}.elm` (built to `apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js`) |
| Kernel loader / snapshot contract | `apps/vscode/src/sdk/task-work-ledger/elm-bridge.ts` |
| Commit engine | `apps/vscode/src/sdk/task-work-ledger/coordinator.ts` |
| Runtime integration (round feed, ownership, notice) | `apps/vscode/src/sdk/task-work-ledger/session-host.ts` |
| Model surface (proposals only) | `apps/vscode/src/sdk/task-work-ledger/ledger-tool.ts` |
| Round-feed production boundary | `apps/vscode/src/sdk/canonical-event-subscription.ts:133-161` |
| Durable persistence | `apps/vscode/src/sdk/task-work-ledger/snapshot-store.ts` (sidecar `<session>.work-ledger.json`) |
| Projections | `progress-projection.ts`, `progress-publication.ts`, `terminal-telemetry-projection.ts`, `apps/vscode/src/shared/twl-progress.ts` |

## 1. The five questions, answered from source

**Q1 — What exactly constitutes a recorded yield?**
`yieldCount` on a work item. It is incremented in exactly ONE place:
`Transition.elm:971-975` inside `yieldQuantum`, i.e. the explicit `yield_quantum`
operation, for every disposition (`continue`, `yield`, `block`, `refine`).
It is also incremented by the model-facing item HANDOFF, because the handoff is
composed as `yield_quantum(active,"yield")` + `select_item(target)`
(`ledger-tool.ts:776-800`).
It is NOT incremented by quantum exhaustion: the exhausted branch of
`recordRound` (`Transition.elm:1124-1134`) commits `chargedRoundIds`, state,
`activeItemId` and a reset quantum, and never touches `yieldCount`.
Exported as `terminal-telemetry-projection.ts:172-173,313,363-364,473`
(`yields` = sum of `item.yieldCount`).

**Q2 — What happens when a quantum is exhausted?**
Exhaustion predicate: `Transition.elm:1121-1122`
`roundsUsed = m.quantum.roundsUsed + 1; exhausted = roundsUsed >= m.quantum.roundLimit`.
Limit is 8 (`Domain.elm:134-139 initialQuantumLimit = 8`), carried in the
LEDGER-GLOBAL `model.quantum` (`Domain.elm:403-405`), not per item.
On the exhausted round the kernel commits (`Transition.elm:1124-1134`):
the item's `chargedRoundIds` gains the round id, item state becomes
`unfinishedState` (`InProgress`, `Transition.elm:1062-1068`), `activeItemId`
becomes `Nothing`, the quantum is RESET to `roundsUsed = 0`, and the effect is
`YieldToParent "quantum_expired"`.
Runtime consequence: `session-host.ts:1352-1376` publishes a scheduling notice
of kind `quantum_expired` carrying the PRE-charge count
(`roundsUsed = committed.quantum.roundsUsed + 1`, `roundLimit`), which
`consumeTaskWorkLedgerSchedulingNotice` (`session-host.ts:1478-1560`) renders
into the next ordinary model turn. The notice informs only; it reassigns no
ownership and settles nothing.

**Q3 — Who authorizes continued execution?**
Exactly one authority: `select_item` in the Elm kernel (`Transition.elm:769-818`).
Two callers may reach it.
1. The model, via the `task_work_ledger` tool `select` operation
   (`ledger-tool.ts:772-806`). A selection for a DIFFERENT item while another
   owns the quantum is refused with `duplicate_active_execution` and is then
   COMPOSED as yield+select (one handoff, one ownership transfer).
2. The host, via bounded continuation `ensureInitialSchedulingOwner`
   (`session-host.ts:1206-1297`): after a boundary, the model keeps scheduling
   authority for `TWL_SCHEDULING_GRACE_TURNS = 3` ordinary ownerless turns
   (`session-host.ts:1133`); if it has not chosen, the host selects
   `selectContinuationTarget(model)` (`session-host.ts:1151-1177`) with
   `runtimeOwnedScheduling: true`. At most ONE attempt per boundary
   (`continuationAttempted`), and never against suspended/terminal/blocked/
   awaiting-verification work.

**Q4 — Can runtime execution bypass that authorization?**
Partly — and this is the load-bearing finding. The quantum is an ACCOUNTING and
OWNERSHIP budget, not an execution stop:
- `feedTaskWorkLedgerRuntimeRound` (`session-host.ts:1400-1442`) always calls
  `ensureInitialSchedulingOwner` first, so a round is charged only to an item
  that owns the quantum.
- After exhaustion `activeItemId` is `Nothing`, so the next round returns
  `{charged:false, reason:"no_active_item"}` (`session-host.ts:1314-1318`):
  the round is NOT charged and NOT accounted, but the model turn still runs and
  the runtime still executes. Enforcement of the BOUNDARY is real; enforcement
  of PAUSE is not.
- Item-scoped ledger proposals without ownership are refused by the ledger
  (stale proposal / wrong owner), so an item-scoped MUTATION cannot be made
  without authorization; but ordinary engineering tools (e.g. `editor`) are not
  gated by the ledger at all.
- The model's own voluntary re-selection is unlimited and legal: `select_item`
  of the SAME item after expiry is an ordinary fresh allocation
  (`Transition.elm:799-816`), which resets the quantum to 0 and grants another
  8 rounds. The host continuation prefers the item the model last expressed
  intent on, i.e. the same item (`session-host.ts:1174-1176`).
=> The quantum is a HARD limit on rounds charged within ONE allocation, and a
COOPERATIVE budget across allocations. It is not a hard limit on total rounds
charged to an item, because `chargedRoundIds` never resets.

**Q5 — Does recorded telemetry faithfully represent actual scheduling transitions?**
Partly. `yields` (sum of `yieldCount`) faithfully reports EXPLICIT yields and
handoff yields, and it correctly reports 0 when none happened. But the
QUANTUM EXHAUSTION transition is not represented in any persisted counter:
`quantum_expired` exists only as an in-memory notice kind
(`session-host.ts:323`) and a log line
(`canonical-event-subscription.ts:151-155`). Nothing counts expiries, so
"0 yields" cannot distinguish "never exhausted" from "exhausted many times and
re-selected each time" — the exact confusion that produced the reported
581 rounds / 0 yields. The quantum state itself (`roundsUsed`/`roundLimit`) IS
exported (`progress-projection.ts:198-233`, `elm-bridge.ts:32,118-120`), but it
is a POST-RESET value: after exhaustion it reads 0/8, so it also cannot
reconstruct history.

## 2. Contract table

| Operation | Authority | Trigger | State delta | Runtime consequence | Evidence |
|---|---|---|---|---|---|
| Round admission | `recordRound` | `turn-started` event with `iteration` | none before charge | round is charged to the quantum owner | `canonical-event-subscription.ts:133-161`; `session-host.ts:1400-1442` |
| Round charge | `recordRound` | runtime round, active item matches | `item.chargedRoundIds += roundId`; `model.quantum.roundsUsed += 1` | charge is durable state | `Transition.elm:1086-1148` |
| Duplicate round | `recordRound` | `roundId` already present anywhere | none (`NoEffect`) | reported `quantumAdvanced:false` | `Transition.elm:1106-1108`; `session-host.ts:1326-1338` |
| Quantum exhaustion | `recordRound` | `roundsUsed+1 >= roundLimit` | `yieldCount` UNCHANGED; state→`InProgress`; `activeItemId=None`; quantum→`0/8`; effect `YieldToParent "quantum_expired"` | next round uncharged (`no_active_item`); model told via notice | `Transition.elm:1121-1134`; `session-host.ts:1314-1318,1352-1376` |
| Explicit voluntary yield | `yieldQuantum` | model `yield_quantum` | `yieldCount += 1`; quantum→`0/8`; `activeItemId=None` (except `continue`) | effect `YieldToParent "quantum_yield"/"quantum_block"/"quantum_refine"` | `Transition.elm:947-1043`; `coordinator.ts:505-512` |
| Item handoff (model) | composed `yield_quantum` + `select_item` | `select` for a different item while another is active | `yieldCount += 1` on the old owner; new owner active; quantum→`0/8` | ownership transfers, scope conserved | `ledger-tool.ts:772-806` |
| Scheduling boundary | `ensureInitialSchedulingOwner` | ownerless quantum + grace elapsed | `select_item` commits → new owner active, quantum→`0/8` | host continues outstanding work; `host_continuation` notice | `session-host.ts:1206-1297` |
| Renewal (same item) | `select_item` | model re-selects the same item after expiry | `chargedRoundIds` KEPT (cumulative), quantum→`0/8` | another 8 rounds on the same obligation | `Transition.elm:799-816` |
| Parent return | `yieldQuantum` / exhaustion | item returned unfinished | state `InProgress`, scope conserved | item stays outstanding; never a verdict | `Transition.elm:1062-1068,985-996` |
| Task settlement | `evaluate_completion` + host verification | completion condition observed | item → `verified`/`attested` | terminal disposition | `Transition.elm` completion transitions; `coordinator.ts:560-636` |
| Runtime continuation | `ensureInitialSchedulingOwner` | 3 ownerless turns | new owner | bounded, one attempt per boundary | `session-host.ts:1133,1266-1297` |

## 3. Every legal path that resets quantum accounting

1. `select_item` from an ownerless state — `Transition.elm:810-813` (new allocation).
2. `recordRound` at exhaustion — `Transition.elm:1131`.
3. `yieldQuantum`, every disposition — `Transition.elm:977-978`.
4. Decomposition ownership handoff — `Transition.elm:810-812` (same reset in the handoff branch).
5. Host continuation (which is a `select_item`) — `session-host.ts:1276`.

Only #2 is an enforcement boundary. #1/#3/#4/#5 are RENEWALS: they grant a
fresh 8-round budget without any obligation being settled, and #1/#5 are
reachable indefinitely by the model. Nothing in the ledger caps the number of
renewals or the cumulative `chargedRoundIds` of an item.

## 4. Discrepancies between stated intent and implementation

1. **Intent** (`Transition.elm:1080-1084`): "reaching the quantum limit performs
   the SCHEDULING boundary itself: the item is returned to the parent as
   unfinished work (`quantum_expired`), exactly like an explicit yield."
   In implementation it is NOT like an explicit yield: the explicit yield
   increments `yieldCount` (`Transition.elm:973`) and the exhaustion does not
   (`Transition.elm:1124-1134`). The two are the same scheduling action with
   different counters, and only the voluntary one is counted.
2. **The exported counter is named "yields"**
   (`terminal-telemetry-projection.ts:172-173`, "Total recorded quantum
   yields"), but quantum expiry is never a yield in the counter. The name
   invites exactly the false inference "0 yields ⇒ 0 quantum boundaries".
3. **The quantum is stored ledger-globally** (`Domain.elm:403-405`) while
   `chargedRoundIds` are per item, so per-item cumulative charge is unbounded
   (live: 58, 74, 93 rounds on single items — see `historical-reconciliation.json`).

## 5. Answer to the reported observation (581 charged rounds, 0 recorded yields)

Consistent with the source, and NOT evidence of bypass:
- 0 recorded yields means the model never invoked `yield_quantum` (and never
  triggered the handoff composition). It says nothing about exhaustion.
- Exhaustion is not counted anywhere, so repeated expiry+re-selection cycles
  are invisible in the persisted ledger: they show up only as
  `activeItemId: null` + a reset `roundsUsed` in a snapshot.
- Each re-selection is a legal renewal that resets the quantum to `0/8`, so the
  per-item cumulative charge can far exceed 8 (observed: 93 rounds on one item).

Conclusion of W1: **TWL governs the ACCOUNTING of rounds at quantum boundaries;
it does not pause runtime execution, and the exhaustion transition is not
represented in the exported telemetry.** Whether the accounting itself is
enforced at runtime is settled by W3.
