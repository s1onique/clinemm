# ACT-CLINEMM-VCC-02 — terminal observation settlement repair

ACT_ID: ACT-CLINEMM-VCC-02-TERMINAL-OBSERVATION-SETTLEMENT-REPAIR-01
EPIC: EPIC-CLINEMM-VTK-COMPLETION-CONVERGENCE-01
SHORT_ID: VCC-02
PRIMARY_PURPOSE: BOUNDED_CAUSAL_REPAIR
TERMINAL_DISPOSITION: VCC02_BOUNDED_REPAIR_QUALIFICATION_PARTIAL (D2)

## G01 — Provenance and repository reconciliation

| Item | Value |
| --- | --- |
| ENTRY_HEAD | `cac2416c417c4b3fd15fcdc39d151366b984d26a` |
| ENTRY_TREE | `6b44731da949d4dd8756cb1a60771fae64e96506` |
| Branch | `main` |
| Tracked tree at entry | CLEAN (`git status --short` empty) |
| Accepted predecessor relation | `git merge-base --is-ancestor cac2416c4 HEAD` → exit `0` (direct ancestor; no rebase, no new ancestry floor) |
| Protected stashes | `stash@{0}` = `cb839fdfc7e47df720c924c98b9ec6a744b0226d` (`daf01-wip`); `stash@{1}` = `7e501263a5a52a1793458e4d273ab29f9622461d` (WIP on `b2bf0c6c1`) — preserved by object identity; no pop/drop/apply/reset/checkout |

The predecessor report and digest were treated as evidence, not as a substitute for
reading current source. VCC-01 was not reopened and no review round was required.

## G02 — Baseline before any production edit

`bun x vitest run src/sdk/__tests__/completion-convergence-vcc01.real-seam.test.ts`
→ **7/7 passed**, exit `0`.

## G02 — THE ESTABLISHED DEFECT

**Receipt lifecycle, traced in current production source.**

| Boundary | Owner | Behaviour |
| --- | --- | --- |
| Non-notify debt registration | `vscode-run-commands-tool.ts:2189` (`recordNonNotifyTerminalObservation`) | gated at `:2149` on `start.state === "running" && !notifyRequested && coordinator && permitId !== undefined && ownerResolution` |
| Receipt production | `SdkController.handleCommandJobLifecycle` (`:8502`) → `recordTerminalReceiptFromLifecycle` (`:7862`) → `coordinator.recordTerminalReceipt` (`:4200`) | only `command_job_terminal_committed` yields a receipt; `command_job_containment_failed` yields none BY DESIGN (containment guard) |
| Receipt precondition | `recordTerminalReceipt` | `if (!hasMarker && !hasReserved && !hasNonNotify) return { kind: "no_obligation" }` |
| Delivery fallback gate | `pendingNonNotifyDeliveriesForOwner` (`:3890`) | `if (!receipt) continue` |
| Host-owned unavailable settlement | `settleTerminalObservation` (`:5111`) | refuses with `unknown_execution_state` when there is neither a receipt nor a `containment_failed` disposition |

**FIRST_FAILED_AUTHORITATIVE_TRANSITION.** `recordTerminalReceipt`'s
`no_obligation` branch. The receipt is a WRITER-TIME decision: it is kept only for
an obligation the coordinator ALREADY held at the terminal event. When the required
non-notify observation is registered at a DIFFERENT time (the RUNNING handoff), a
terminal fact processed while no obligation is held is **DISCARDED**, and the
obligation registered afterwards can never obtain a receipt.

**Executable matched arms** (real coordinator + real subprocess `CommandJobManager` +
the REAL production producer `recordTerminalReceiptFromLifecycle`):

| Arm | Stimulus | Observed (pre-repair) |
| --- | --- | --- |
| P1 control | observation, then `command_job_terminal_committed` | `recorded`; `pending=[jobId]`; `terminal_with_retained_result` |
| P2 | `command_job_containment_failed`, then `..._reconciled` | no receipt (correct guard); reconciliation releases the observation |
| **P3 (RED)** | `command_job_terminal_committed` processed while NO obligation is held, then registration | `no_obligation` → fact DROPPED → `pending=[]` → fallback structurally dead → `settleTerminalObservation` = `unknown_execution_state` ← **exactly the incident signature** (`nonNotifyObservations=1`, `primaryReceipts=0`, `secondaryReceipts=0`, barrier held) |

**RECEIPT_CAUSAL_DISCRIMINATOR.** The presence of the PUBLISHED terminal fact.
V01 (fact published) reaches the delivery transport; V07 (identical owner, job and
registration, only the published fact absent) stays dead. No arm constructs a
receipt by hand.

**Rejected first hypothesis.** A reconciliation built on the durable lifecycle store
was implemented, then **rejected**: `createDurableJobLifecycleStore` has no
production caller and the coordinator is constructed WITHOUT `durableJobLifecycle`
in production (`SdkController.ts:2283-2304`, DJO-01 production isolation). That
repair would have been production-dead code, so it was removed and the correction
was moved to the production-live receipt store.

## G04 — Repair boundary and production semantic delta

Two bounded changes, both inside the incumbent receipt lifecycle. No new store, no
new protocol, no new registry, no scheduler, no persistence layer, no wire/proto or
public API change, and no change to the completion barrier.

1. **Retention instead of discard** — `recordTerminalReceipt`'s `no_obligation`
   branch now RETAINS the compact receipt in the EXISTING bounded
   `terminalReceipts` store (via `retainTerminalFactForLaterObligation`) so an
   obligation registered for that identity afterwards still has deliverable,
   settleable backing. Fail-closed refusals: no authoritative owner session, a
   containment-failed classification, a `running` state, an existing slot for the
   same job, or a full store. The returned kind is **unchanged**
   (`no_obligation` → nothing was settled).
2. **A retained fact is backing, not a settlement** — `consumeTerminalReceipt`
   refuses to drain a retained fact when the OWNING caller holds no outstanding
   obligation (`{ kind: "not_present" }`). This preserves the incumbent contract
   that observation is REGISTERED at launch and never inferred at terminalization,
   and it preserves `owner_mismatch` for foreign callers (the guard applies only
   when the receipt's owner equals the caller's).

Neither change weakens `unconsumedOwnedTerminalJobIdsForOwner`, the completion
predicates, TWL qualification, or containment authority. No debt is cleared, no
blanket retirement occurs, and a missing receipt is never treated as positive
evidence.

## G05 — Conservation and idempotence (executed)

| Property | Witness | Result |
| --- | --- | --- |
| Debt is discoverable under its real owner/job identity | V01 | `blockers() == [jobId]` before and after retention |
| Retention is not settlement | V01, V02 | `pending=[jobId]` while `blockers() == [jobId]` |
| Exactly one logical settlement | V01, V05 | repeated settlement/re-publication keeps `blockers() == []`, no revival |
| Late duplicate publication does not recreate debt | V05 | after settlement, `blockers() == []` |
| One settlement discharges only its own identity | V06 | `[first, second]` → `[second]` → `[]` |
| Foreign owner cannot read or settle | V04 | foreign `pending == []`, foreign settle leaves the debt |
| Unattributed fact is not retained | V04 | orphan not deliverable; genuine identity unaffected |
| Unproven containment mints no positive receipt | V03 | `pending == []`, `blockers() == [jobId]`, `terminal_with_unavailable_result` |
| No fact ⇒ no synthetic success | V07 (necessity) | `pending == []`, `blockers() == [jobId]` after a settlement attempt |

## G06 — Executed gates

| Gate | Command | Result |
| --- | --- | --- |
| VCC-02 witness | `bun x vitest run src/sdk/__tests__/terminal-observation-settlement-vcc02.real-seam.test.ts` | **7/7 passed**, exit 0 |
| VCC-01 predecessor (re-run on the repaired source) | `bun x vitest run src/sdk/__tests__/completion-convergence-vcc01.real-seam.test.ts` | **7/7 passed**, exit 0 |
| Cancelled-termination authority | `bun x vitest run src/sdk/__tests__/dca01c1.cancelled-terminal-observation-authority.test.ts` | **passed**, exit 0 |
| Extension typecheck | `PATH=$HOME/.bun/bin:$PATH bun run check-types` (cwd `apps/vscode`) | **exit 0** (both `tsc` projects clean) |
| Repository hygiene | `bun run verify:repository-hygiene` | **PASS**, exit 0 (18247 tracked paths, 0 ephemeral root fixtures) |

**KNOWN UNRELATED FAILURES — classified independently, not caused by this change.**
`held-terminal-eviction-conservation01.htec01.test.ts` and
`held-terminal-eviction-conservation02.htec02.test.ts` fail with **7 failures**,
and they fail identically at pristine `ENTRY_HEAD`:

| Subject | Command | Result |
| --- | --- | --- |
| Pristine `HEAD` (repair removed) | `bun x vitest run htec01 htec02` | **7 failed / 39 passed** |
| Repaired source (+ dca01c1, VCC-02, VCC-01) | same suites in the same run | **7 failed / 57 passed** |

The failure count is IDENTICAL and the extra 18 tests are all passing, so the repair
introduces **zero** new failures. These 7 belong to the receipt-capacity
conservation suites and are out of this ACT's scope; they were neither edited nor
counted as current ACT evidence.

## G07 — Limitations and honest evidence classification

| Claim | Class | Status |
| --- | --- | --- |
| The `no_obligation` fact-discard and its two dead discharge transports | REAL_PRODUCTION_SEAM (real coordinator + real subprocess + real producer) | ESTABLISHED |
| The repair makes the stranded debt deliverable and settleable | REAL_PRODUCTION_SEAM (V01–V07 GREEN) | ESTABLISHED |
| Necessity of the retained fact | matched ablation (V01 vs V07) | ESTABLISHED |
| Conservation, owner isolation, idempotence, containment guard | executed witnesses | ESTABLISHED |
| **Historical cancellation-specific causality** | **UNPROVEN** | NOT CLAIMED |
| **Real runtime abort-before-commit (`agent-runtime` seam)** | **NOT EXERCISED** | A02 = SOURCE_UNQUALIFIED |
| **Real HOJO-01 `beforeModel` claim → dispatch → `afterModel` delivery** | **NOT EXERCISED end to end** | A04 = PARTIAL (fact, eligibility and the authoritative settlement boundary exercised; the request-dispatch boundary is not) |
| **Actual completion-barrier decision (`reevaluateDeferredCompletionBarrier`, TWL admission)** | **NOT EXERCISED** | A12 = NOT EXERCISED |
| Installed bundle / live dogfood behaviour | **NOT_EXECUTED** | NOT CLAIMED |

**Why the historical chain is not claimed.** The ordinary production registration
gate (`start.state === "running"`, `vscode-run-commands-tool.ts:2149`) makes the
observation precede termination inside one synchronous continuation, so the P3
ordering is not reachable through the plain single-launch path. The repaired defect
is therefore reported as a **general coordinator-level fact-discard**, exactly as the
ACT permits; no claim is made that the incident's exact cancellation-to-completion
chain was reconstructed. `DOUBLE_COMPLETION_COMMIT_ESTABLISHED = NO`.

## Terminal disposition — D2 (bounded repair qualification partial)

`VCC02_BOUNDED_REPAIR_QUALIFICATION_PARTIAL`. A safe, committed, causally-justified
repair exists with meaningful GREEN evidence, but the mandatory source-composition
witnesses A02 (real runtime abort before commit), the request-dispatch half of A04,
and A12 (actual completion decision + post-TWL host recovery) were not established.

Missing gates and the smallest reopen action for each:

| Missing gate | Exact boundary | Smallest reopen action |
| --- | --- | --- |
| A02 | `agent-runtime.ts` commit loop / abort application | drive the incumbent runtime harness with a controlled scheduler gate: prove the tool result is produced, the abort applied, and no commit callback fires for that invocation |
| A04 (dispatch half) | `host-owned-job-observation-delivery.ts` `beforeModel` claim → request → `afterModel` | exercise the real `composeHostOwnedJobObservationDelivery` request boundary with a delivered acknowledgement |
| A12 | `reevaluateDeferredCompletionBarrier` + TWL admission | invoke the actual completion decision under otherwise eligible predicates, before and after the authorised discharge |

## Reopen conditions

1. `pendingNonNotifyDeliveriesForOwner` stops requiring a receipt (the fallback would
   be restored by weakening the gate — forbidden).
2. `recordTerminalReceipt`'s `no_obligation` branch is changed to settle rather than
   retain, or the retained fact becomes an obligation (phantom debt).
3. A mandatory A02/A04/A12 witness contradicts the conservation properties above.
4. The capacity-conservation suites (`htec01`/`htec02`) establish that retaining a
   fact for a not-yet-admitted identity distorts the bounded-capacity accounting.

## Terminal account

```
ACT_ID=ACT-CLINEMM-VCC-02-TERMINAL-OBSERVATION-SETTLEMENT-REPAIR-01
TERMINAL_DISPOSITION=VCC02_BOUNDED_REPAIR_QUALIFICATION_PARTIAL (D2)
ENTRY_HEAD=cac2416c417c4b3fd15fcdc39d151366b984d26a / ENTRY_TREE=6b44731da949d4dd8756cb1a60771fae64e96506
ACCEPTED_PREDECESSOR_RELATION=direct ancestor (merge-base --is-ancestor exit 0)
RECEIPT_FIRST_FAILED_AUTHORITATIVE_TRANSITION=recordTerminalReceipt no_obligation branch (fact discarded, never retained/reconciled)
RECEIPT_CAUSAL_DISCRIMINATOR=presence of the published terminal fact (V01 vs V07, one condition varied)
NECESSITY_ABLATION=V01 (fact published) settles; V07 (identical identity, no fact) stays dead
LIVE_EXACT_BLOCKING_IDENTITY=STRONGLY_SUPPORTED_INFERENCE (unchanged from VCC-01; not proven)
HISTORICAL_CANCELLATION_CAUSALITY=UNPROVEN / NOT CLAIMED
ACTUAL_RUNTIME_ABORT_WITNESS=NOT EXERCISED
HOJO_ACTUAL_DELIVERY_AND_SETTLEMENT=PARTIAL (authoritative settlement boundary exercised; request dispatch not)
POST_TWL_HOST_RECOVERY=NOT EXERCISED
ACTUAL_COMPLETION_BARRIER_WITNESS=NOT EXERCISED
CONSERVATION_AND_IDEMPOTENCE=ESTABLISHED (V01-V07)
DOUBLE_COMPLETION_COMMIT_ESTABLISHED=NO
INSTALLED_ARTIFACT=NOT_EXECUTED
LIVE_QUALIFICATION=NOT_EXECUTED
```


