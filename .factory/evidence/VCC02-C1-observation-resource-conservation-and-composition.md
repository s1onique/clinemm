# ACT-CLINEMM-VCC-02-C1 — observation resource conservation and production composition

ACT_ID: ACT-CLINEMM-VCC-02-C1-OBSERVATION-RESOURCE-CONSERVATION-AND-COMPOSITION-01
EPIC: EPIC-CLINEMM-VTK-COMPLETION-CONVERGENCE-01
SHORT_ID: VCC-02-C1
PRIMARY_PURPOSE: BOUNDED_REPAIR_QUALIFICATION
FORMAL_VERIFICATION_SUCCESSOR: VCC-04

## G00 — Terminal account

```
ACT_ID=ACT-CLINEMM-VCC-02-C1-OBSERVATION-RESOURCE-CONSERVATION-AND-COMPOSITION-01
ENTRY_HEAD=097969f6706a8de2d1394c208690d95432de2fd4
ENTRY_TREE=fa90651836ead17fa1b7d6b187ac8428bd7dc0a7
SUBJECT_HEAD=4f5eeb7fa3fd900a4fe0e1f7e9b1766a00599788
SUBJECT_TREE=4b3f9fcc6d6f4ae51ce1850e73874794e5f4de75
TERMINAL_DISPOSITION=VCC02_C1_QUALIFICATION_PARTIAL (D2)
PRODUCTION_REACHABILITY=QUALIFIED_FOR_THE_EXERCISED_CALLER (R1-R4; NOT universal)
HISTORICAL_CANCELLATION_CAUSALITY=UNPROVEN / NOT CLAIMED
LIVE_EXACT_BLOCKING_IDENTITY=STRONGLY_SUPPORTED_INFERENCE (not an exported exact join)
FIRST_FAILED_AUTHORITATIVE_TRANSITION=recordTerminalReceipt no_obligation branch (VCC-02) + the two conservation defects closed here (unreclaimable retention C01, post-settlement resurrection C03)
REPAIR_DISPOSITION=BOUNDED_CORRECT
CAPACITY_NON_INTERFERENCE=ESTABLISHED (C01 below/at/above capacity, C03 reclaimability)
ORPHAN_RECEIPT_RETIREMENT=ESTABLISHED (C03 duplicate refusal + bounded memory + reclaim)
DOUBLE_COMPLETION_COMMIT_ESTABLISHED=NO
INSTALLED_ARTIFACT=NOT_EXECUTED
LIVE_QUALIFICATION=NOT_EXECUTED
FORMAL_PROOF=NOT_EXECUTED (VCC-04 successor obligation)
```

## G01 — Repository reconciliation (W0)

| Item | Value |
| --- | --- |
| ENTRY_HEAD | `097969f6706a8de2d1394c208690d95432de2fd4` |
| ENTRY_TREE | `fa90651836ead17fa1b7d6b187ac8428bd7dc0a7` |
| Branch | `main` |
| Tracked tree at entry | CLEAN (`git status --short` empty) |
| Accepted predecessor | `097969f67` present; `merge-base --is-ancestor 097969f6 HEAD` exit `0`; HEAD **is** the predecessor (no intervening diff, no scope conflict) |
| Protected stashes (object identity) | `cb839fdfc7e47df720c924c98b9ec6a744b0226d` (`stash@{0}`, `daf01-wip`), `7e501263a5a52a1793458e4d273ab29f9622461d` (`stash@{1}`) — no pop/drop/apply/reset |
| Toolchain | `bun 1.3.14` at `/opt/homebrew/bin/bun`, `node v26.0.0` |

TOOLCHAIN DISCREPANCY (recorded, not repaired): `bun`/`node` are not on the
default `PATH`; the authoritative binary here is `/opt/homebrew/bin/bun`
(version **1.3.14**), while VCC-01/VCC-02 recorded `~/.bun/bin/bun` and the
repository contract states Bun 1.4.2. Every exit below comes from the binary
actually used.

## G02 — Baseline before any edit (W0)

| Gate (cwd `apps/vscode`) | Result |
| --- | --- |
| VCC-01 + VCC-02 + dca01c1 | **18/18 passed**, exit `0` |
| Capacity suites (htec01 + htec02) | **3 failed / 43 passed**, exit `1` |

BASELINE FAILURE IDENTITY (exact subjects; these suites are PRE-EXISTING and
FLAKY — VCC-02 recorded **7** failures for the same subject, this run produced
**3**, so no capacity claim in this ACT rests on them):

| # | Subject | Failing assertion |
| --- | --- | --- |
| 1 | `HTEC-01 > RED->GREEN: notify=true obligation remains resolvable after the manager evicts A's heavy terminal snapshot (cap=2)` | `expect(payload.ok).toBe(true)` received `false` (`htec01.test.ts:323`) |
| 2 | `HTEC-01 > Bounded correction gates > CAP-CONSERVATION-01/02: a 129th terminal fact refused by the cap remains drainable…` | `expect(capResult.kind).toBe("at_capacity")` received `"recorded"` (`htec01.test.ts:830`) |
| 3 | `HTEC02 > Phase 7 > integration-02: with effective observation capacity exhausted, the next command is refused BEFORE manager.start` | `ObservationCapacityExhaustedError` at `vscode-run-commands-tool.ts:1327` |

Consequence honoured throughout: C01/C02/C07 capacity evidence is established
with a purpose-built deterministic witness at the REAL store limits, never by a
failing incumbent suite.

## G03 — W1 production reachability (REAL_PRODUCTION_SEAM + injected stimulus)

Subject: `apps/vscode/src/sdk/__tests__/production-composition-vcc02c1.w1.test.ts`
— drives the REAL `createVscodeRunCommandsTool`, a REAL `CommandJobManager`
(real `/bin/sh` subprocess) and the REAL lifecycle producer
`recordTerminalReceiptFromLifecycle` (the exact body of
`SdkController.handleCommandJobLifecycle`).

**Production call path established from source.**

| Boundary | Behaviour |
| --- | --- |
| Admission | `tryReserveObservationCapacity` reserves a permit **before** `manager.start` |
| Launch | `manager.start` returns `running` or a terminal state |
| Registration gate (`vscode-run-commands-tool.ts:2149`) | `start.state === "running" && !notifyRequested && coordinator && permitId !== undefined && ownerResolution` |
| Registration | `attachReservationToJob` (launch-time owner) then `recordNonNotifyTerminalObservation`, in the SAME synchronous continuation |
| Terminal fact | manager lifecycle → `recordTerminalReceiptFromLifecycle` → `recordTerminalReceipt`, only after terminalization |

| Arm | Stimulus | Observation | Result |
| --- | --- | --- | --- |
| R1 | normal running handoff, then real `manager.cancel` | at handoff `nonNotifyObservations=1`, `terminalReceipts=0`, `blockers=[jobId]`; after cancel `terminalReceipts=1`, `pending=[jobId]`, `blockers=[jobId]`; after delivery settlement `blockers=[]`, `pending=[]` | **PASS** |
| R2 | command terminalizes INSIDE `manager.start` (large wait budget) | status not `running`; `nonNotifyObservations=0`; `blockers=[]` — "fact before registration" is EXCLUDED by the gate and produces no stranded debt | **PASS** |
| R3 | registered debt + real `command_job_containment_failed` producer | `terminalReceipts=0`, `pending=[]`, `blockers=[jobId]`; `settleTerminalObservation` → `terminal_with_unavailable_result`, then `blockers=[]` | **PASS** |
| R4 | registered debt, no fact, no verdict (`isJobActive:false`) | `settleTerminalObservation` → `unknown_execution_state`; `blockers=[jobId]`; `terminalReceipts=0` | **PASS** |

**PRODUCTION_REACHABILITY (honest, bounded).** For the exercised caller the
normal path orders **registration before the terminal fact**, and the reverse
ordering VCC-02 retained a fact for is excluded by the `start.state ===
"running"` gate rather than merely improbable. Reported as
`NOT_REPRODUCED_FOR_EXERCISED_CALLER`, **not** universal unreachability: not
every caller was enumerated, and the incident's own chain stays
`CAPTURE_INSUFFICIENT`. R1 also shows cancellation does **not** strand the debt
for this caller — it produces the authoritative committed terminal fact, which
is deliverable and settleable exactly once.

## G04 — W2 capacity and retirement (RED before repair)

Subject: `apps/vscode/src/sdk/__tests__/observation-resource-conservation-vcc02c1.w2.test.ts`
— real coordinator, REAL production limits (`MAX_TERMINAL_RECEIPTS = 128`, not
altered), every stimulus a production API call.

| ID | Stimulus | Oracle | Pre-repair |
| --- | --- | --- | --- |
| C01 below | 4 admitted + 1 unbacked fact + a new admitted obligation | admitted obligation still `recorded` | PASS |
| **C01 at** | 127 admitted; unbacked fact; then an admitted obligation (matched control: identical load, unbacked fact absent → `recorded`) | admitted obligation keeps real backing (`recorded`) | **RED** — `at_capacity` |
| C01 above | full store (128), then an unbacked fact | `no_obligation`, count unchanged | PASS |
| C02 | authorized pending registration (real permit, attached) vs admitted debt | backing **or** truthful `capacity_drop`; obligation visible; admitted debt untouched | PASS |
| **C03** | settle an admitted job, then publish its terminal event again (+ 10 distinct late jobs) | no revived debt, no permanently retained orphan receipt | **RED** — count `1` after settlement |
| C04 | no-obligation receipt drained by owning / foreign / stale-task identity | `not_present` / `owner_mismatch` / `owner_mismatch`; no positive settlement | PASS |
| C05 | aborted registration (reserve→release), disposal | used `0`, reservations `0`, all stores `0`, successor uncontaminated | PASS |
| C06 | duplicate publication incl. conflicting `containment_failed` | containment fact `ignored`; one slot; authoritative `exited/0` preserved | PASS |
| C07 | genuine obligation at saturation | barrier not falsely satisfied; truthful disposition; authorized recovery drains exactly that identity | PASS (note) |

C07 note (an oracle defect of mine, not a production defect): my first assertion
expected `explicitly_authorized_abandonment`, but a `capacity_drop` receipt
legitimately yields `terminal_with_retained_result` — the fact IS retained and
drainable. The arm now asserts that incumbent truthful disposition and then the
canonical `consumeTerminalReceipt → capacity_drop` recovery, which drains exactly
that identity and leaves the 128 admitted obligations intact.

**CAUSE.** VCC-02's retention was unconditional and unreclaimable. A terminal
fact for an identity holding no obligation took a primary slot (C01), and once
taken was never released — not even after that identity's obligation had been
settled and its slot logically free (C03). Boundedness alone did not stop a
retained fact from degrading a genuinely admitted obligation to `capacity_drop`.

## G05 — W3 bounded correction (one transition, causally justified)

All changes are inside the incumbent coordinator receipt lifecycle. No new
store, no new authority, no new registry, no protocol/wire/public-API change, no
barrier weakening, no capacity or retry-limit increase; the durable lifecycle
store stays deliberately unbound (DJO-01).

| Changed transition | Precondition | Prior output | Repaired output |
| --- | --- | --- | --- |
| `recordTerminalReceipt` `at_capacity` branch | primary store full AND the incoming fact is new | `at_capacity` + `capacity_drop`, even when a slot was held by a fact backing NO obligation | reclaims the OLDEST retained-unbacked fact, then records the admitted obligation normally |
| `retainTerminalFactForLaterObligation` | identity already retained once | retained again (orphan resurrected after settlement) | refuses — at most one retention per identity |
| new `reclaimRetainedUnbackedFact()` | — | — | deletes exactly one retained receipt whose identity has NO outstanding obligation (`ownsOutstandingObligation` guard); never touches admitted backing |
| `dispose()` | — | — | clears `retainedUnbackedFactJobIds` |

Memory bound: `retainedUnbackedFactJobIds` holds at most
`2 * MAX_TERMINAL_RECEIPTS` identities with FIFO drop — bounded,
process-ephemeral, no persistence, no public API.

NO-CHANGE CONTROLS: the `at_capacity` → `capacity_drop` path is unchanged when
every slot backs a live obligation; `consumeTerminalReceipt`'s retained-fact
refusal, owner isolation, the containment guard and every settlement predicate
are untouched; VCC-01, VCC-02 and dca01c1 pass unchanged.

## G06 — W4 composition qualification

| ID | Status |
| --- | --- |
| A02 actual `AgentRuntime` abort between tool result and commit callback | **NOT EXERCISED** |
| A04 `composeHostOwnedJobObservationDelivery` request-dispatch half | **PARTIAL** — authoritative settlement boundary, owner isolation and containment refusal exercised (C02/C04/C05, VCC-02 V02/V04); request-construction/dispatch acknowledgement NOT |
| A05 completion decision with unresolved containment | **EXERCISED** (R3, C06): no fabricated receipt, `terminal_with_unavailable_result`, no successful completion |
| A08 late committed handoff after host-fallback settlement | **NOT EXERCISED** (single-settlement for re-publication is conserved by VCC-02 V05; the real `commitDeferredCanonicalObservations` handoff was not driven) |
| A11 observation/reservation/receipt/claim retirement + capacity non-interference | **EXERCISED** (C01/C03/C05/C07, R1) |
| A12 `reevaluateDeferredCompletionBarrier` before/after settlement | **NOT EXERCISED** |

FIRST UNESTABLISHED COMPOSITION BOUNDARY: A02 — the `agent-runtime` abort
between tool-result production and the `state.messages.push` /
`notifyToolResultCommitted` commit callback. No valid runtime integration fixture
was established in this slice, so **no direct coordinator call was substituted**
for it and no inferred result is reported.

## G07 — Limitations and honest evidence classification

| Claim | Class | Status |
| --- | --- | --- |
| Retention was capacity-interfering and resurrected an orphan receipt after settlement | REAL_PRODUCTION_SEAM (C01 at-capacity, C03) with matched control | ESTABLISHED |
| The correction removes interference and resurrection without evicting admitted backing | REAL_PRODUCTION_SEAM (C01/C03 GREEN, C02/C06 unchanged) | ESTABLISHED |
| For the exercised caller, production orders registration before the fact; the reverse ordering is excluded by the running gate | REAL_PRODUCTION_SEAM + injected stimulus (R1, R2) | ESTABLISHED for that caller |
| Cancellation does not strand the debt for the exercised caller | REAL_PRODUCTION_SEAM (R1 cancel arm) | ESTABLISHED for that caller |
| **Historical cancellation causality / exact incident chain** | **CAPTURE_INSUFFICIENT** | NOT CLAIMED |
| **Universal unreachability of registration-after-fact** | callers not fully enumerated | NOT CLAIMED |
| A02, A04 dispatch, A08 late handoff, A12 completion decision | not exercised here | NOT CLAIMED |
| Installed bundle / live dogfood | NOT_EXECUTED | NOT CLAIMED |

`DOUBLE_COMPLETION_COMMIT_ESTABLISHED=NO`: the incident symptom is a *held*
completion. Nothing here establishes two authoritative completion commits, and
no arm observed one. The historical incident is **not** claimed repaired; what is
qualified is the actual recovery/conservation contract.

## G08 — Formal verification handoff (VCC-04, not executed)

Transitions to model: `recordTerminalReceipt` (admission, retention, capacity
disposition), `reclaimRetainedUnbackedFact`, `consumeTerminalReceipt`,
`settleTerminalObservation`, `recordNonNotifyTerminalObservation`,
`consumeNonNotifyTerminalObservation`, `dispose`. Abstract state must distinguish
**pending registration**, **admitted debt**, **retained-unbacked fact**,
**capacity-drop disposition**, **delivery claim** and **reservation permit** —
they are not interchangeable, and a receipt is not a prerequisite for every
legitimate transport (the committed `command_status` handoff and the host-owned
delivery fallback are distinct transports).

Candidate invariant families with their motivating counterexamples:

1. **Legitimate retention** — a retained fact exists only for an identity that
   may still register an obligation (C03 is the counterexample to the
   unconstrained form).
2. **Capacity boundedness and non-interference** — an admitted obligation is
   never displaced by a fact backing no obligation (C01 at-capacity).
3. **Ownership/epoch isolation** — a foreign or stale owner cannot drain, settle
   or reclaim another owner's backing (C04).
4. **Evidence conservation** — a retained fact is backing, never a settlement; no
   receipt is fabricated from exhaustion or a missing fact (C06, C07).
5. **Idempotence** — a duplicate publication neither multiplies nor replaces
   authoritative evidence (C06); one settlement discharges exactly one identity
   (C02, R1).
6. **Retirement** — disposal and aborted registration reclaim every resource and
   contaminate no successor (C05).
7. **Conditional progress** — settlement requires an authoritative disposition,
   never a missing backing (R3, R4).

Trusted adapter assumptions: the manager lifecycle event is the only
authoritative terminal-fact producer; `ownsOutstandingObligation` is the single
ownership predicate shared by settlement and barrier membership; a
`capacity_drop` receipt is a truthful observation transport. Fairness and
scheduling correspondence remain explicit VCC-04 obligations — a decreasing
reconciliation measure proves termination of the operation, not that it is ever
scheduled.

## G09 — Gates (executed)

| Gate (cwd `apps/vscode` unless noted) | Result |
| --- | --- |
| W2 conservation witness (`observation-resource-conservation-vcc02c1.w2.test.ts`) | **9/9 passed**, exit `0` |
| W1 production reachability (`production-composition-vcc02c1.w1.test.ts`) | **4/4 passed**, exit `0` |
| W2 + VCC-02 + VCC-01 + dca01c1 in one run | **27/27 passed**, exit `0` |
| HOJO / barrier / abort / dca01 regressions (`hojo01-q3-conservation`, `hojo01-convergence-r1-r3`, `bcb01-c4`, `aboc01`, `dca01`) | **29/29 passed**, exit `0` |
| Capacity suites A/B control (`htec01` + `htec02`) | **3 failed / 43 passed** — identical to the pre-edit baseline |
| Extension typecheck (`bun run check-types`) | **exit `0`**, 0 `error TS` |
| Repository hygiene (`bun run verify:repository-hygiene`, repo root) | **PASS**, exit `0` (18249 tracked paths, 0 ephemeral root fixtures) |

BASELINE FAILURE DELTA: **0 new failures**. The three capacity-suite failures are
the same three subjects with the same assertions recorded in G02 at the pristine
ENTRY_HEAD; the correction neither fixed nor added to them, and no capacity claim
in this ACT depends on those suites. No full-suite PASS is claimed — only the
gates listed above were executed.

## G10 — Successor authorization

`VCC-03_AUTHORIZATION=GO_WITH_RESIDUALS`: the capacity/conservation contract and
the production composition for the exercised caller are qualified and committed.
VCC-03 must not inherit a stronger claim: A02, the A04 dispatch half, A08 and A12
remain unestablished, historical cancellation causality remains
`CAPTURE_INSUFFICIENT`, and the historical incident is not declared repaired.

`REOPEN_CONDITION`: reopen if (a) `pendingNonNotifyDeliveriesForOwner` stops
requiring a receipt, (b) a retained fact becomes an obligation or is drained
without an outstanding obligation, (c) `reclaimRetainedUnbackedFact` ever reclaims
a slot whose identity holds an outstanding obligation, (d) an A02/A04/A08/A12
witness contradicts C01–C07, or (e) a production caller is found that registers a
non-notify observation AFTER its terminal fact (which would justify re-examining
whether retention is needed at all).



