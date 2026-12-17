# ACT-CLINEMM-VCC-03 — production completion authority convergence

ACT_ID: ACT-CLINEMM-VCC-03-PRODUCTION-COMPLETION-AUTHORITY-CONVERGENCE-01
EPIC: EPIC-CLINEMM-VTK-COMPLETION-CONVERGENCE-01
SHORT_ID: VCC-03
PRIMARY_PURPOSE: PRODUCTION_AUTHORITY_COMPOSITION
TERMINAL_DISPOSITION: VCC03_BOUNDED_COMPOSITION_PARTIAL (D2)

## G00 — Terminal account

```
ACT_ID=ACT-CLINEMM-VCC-03-PRODUCTION-COMPLETION-AUTHORITY-CONVERGENCE-01
TERMINAL_DISPOSITION=VCC03_BOUNDED_COMPOSITION_PARTIAL (D2)
ENTRY_HEAD=a128d0a0562b048821d327d14c48f581b5406124
ENTRY_TREE=25be4d7a1c0b14b0b7ed80045fe517ab04158dc8
SUBJECT_HEAD=46bd8d4509df929119dd2ff296c58e05a689d619
SUBJECT_TREE=9f086cbea75e9620c44122156f7101638bc52b9d
PROTECTED_STASHES_CONSERVED=YES (cb839fdfc7e47df720c924c98b9ec6a744b0226d, 7e501263a5a52a1793458e4d273ab29f9622461d)
RETENTION_NECESSITY=REQUIRED_WITH_PROVEN_CALLER (for the exercised domain)
RETENTION_DISPOSITION=RESTRICT
C08=RED->GREEN (matched causal discriminator)
C09a=PASS (truthful contract) / C09b=PASS (reclaim + measured finite horizon) / C09c=PASS
RESOURCE_NON_INTERFERENCE=ESTABLISHED (C08 GREEN, C01-C07 conserved)
RETIREMENT=ESTABLISHED for the exercised paths (C03/C05/C09a); NO once-ever claim
SUPERSEDED_WITNESS_MAPPING=none required (no existing assertion weakened or deleted)
FIRST_UNESTABLISHED_COMPOSITION_BOUNDARY=A02 (runtime abort applied between tool-result production and the commit callback)
FIRST_FAILED_AUTHORITATIVE_TRANSITION=reclaimRetainedUnbackedFact bounded-index dependence (C08) — corrected
A02 / A04 / A05 / A08 / A11 / A12=NOT ESTABLISHED in this ACT (A11 partially covered by C05/C07)
K01 / K02 / K03 / K04 / K05 / K06=NOT ESTABLISHED in this ACT
ACTUAL_COMPLETION_COMMIT_CARDINALITY=NOT OBSERVED (no completion-commit path driven)
HISTORICAL_CANCELLATION_CAUSALITY=CAPTURE_INSUFFICIENT (unchanged)
LIVE_EXACT_BLOCKING_IDENTITY=STRONGLY_SUPPORTED_INFERENCE (unchanged)
HISTORICAL_INCIDENT_REPAIR=NOT CLAIMED
DOUBLE_COMPLETION_COMMIT_ESTABLISHED=NO
PREDECESSOR_CONSERVATION=31/31 unchanged; BASELINE_FAILURE_DELTA=0
FORMAL_BOUNDARY=recorded below; TRUSTED_ASSUMPTIONS=recorded below
FORMAL_PROOF=NOT_EXECUTED
INSTALLED_ARTIFACT=NOT_EXECUTED
LIVE_QUALIFICATION=NOT_EXECUTED
VCC04_AUTHORIZATION=GO for the bounded resource-conservation subset only; full composition qualification HOLD

## G01 — Repository reconciliation (W0)

| Item | Value |
| --- | --- |
| ENTRY_HEAD | `a128d0a0562b048821d327d14c48f581b5406124` |
| ENTRY_TREE | `25be4d7a1c0b14b0b7ed80045fe517ab04158dc8` |
| Branch | `main` |
| Tracked tree at entry | CLEAN (`git status --short` empty) |
| Accepted predecessor | `a128d0a05` IS the entry HEAD; `merge-base --is-ancestor` exit `0` |
| Predecessor implementation | `4f5eeb7fa`; `a128d0a05` is evidence-only (diff touches only the VCC-02-C1 evidence markdown — no semantic delta) |
| Protected stashes | `cb839fdfc7e47df720c924c98b9ec6a744b0226d` (`stash@{0}`), `7e501263a5a52a1793458e4d273ab29f9622461d` (`stash@{1}`) — no pop/drop/apply/reset |

### Toolchain disclosure (not normalized)

`bun 1.4.4` at `$HOME/.bun/bin/bun`; the repository contract declares **1.4.2**, so a
version delta is disclosed rather than silently normalized. `node v26.0.0` at
`/opt/homebrew/bin/node`.

**CRITICAL ENVIRONMENT FINDING.** Neither `bun` nor `node` is on the default `PATH`.
With the default `PATH` the real-subprocess production caller returns
`"[Command exited with code 1]"` for EVERY command, including `echo hi`. This
produced **3 spurious failures** (`R1`/`R3`/`R4`, all `launched.status === "raw"`) in
`production-composition-vcc02c1.w1.test.ts` — i.e. the reported 31/31 initially read
as 28/31. A disposable probe (since removed; tree clean) varied **only `PATH`** and
the same harness then returned the authentic `{"status":"running","jobId":...}`
envelope. The deviation is therefore an **environment defect, not source drift and
not a behavioral RED**. Every gate below ran with
`PATH="$HOME/.bun/bin:/opt/homebrew/bin:$PATH"`. The same requirement applies to
`git commit`: the husky/lint-staged hook fails with exit `127` (`bunx: command not
found`) without it.

## G02 — Baseline at ENTRY_HEAD (corrected PATH)

| Gate (cwd `apps/vscode`) | Result |
| --- | --- |
| VCC-01 (7) + VCC-02 (7) + C1 W1 (4) + C1 W2 (9) + dca01c1 (4) | **31/31 passed**, exit `0` |

This reproduces the predecessor's reported 31/31 exactly, confirming the earlier
28/31 was the `PATH` defect.

REOPEN_CONDITION=stated in G10
```

## G03 — W1 caller inventory (source read, not historical line numbers)

| Boundary | Owner | Behaviour established from current source |
| --- | --- | --- |
| Non-notify debt registration | `vscode-run-commands-tool.ts:2189` | gated on `start.state === "running" && !notifyRequested && coordinator && permitId !== undefined && ownerResolution` |
| Receipt production | lifecycle -> `recordTerminalReceipt` (`background-notify-coordinator.ts:4327`) | `if (!hasMarker && !hasReserved && !hasNonNotify)` -> `retainTerminalFactForLaterObligation` then `{kind:"no_obligation"}` |
| Retention | `retainTerminalFactForLaterObligation` (`:4138`) | fail-closed on no session, containment-failed, `running`, existing slot, **`retainedUnbackedFactJobIds.has(jobId)`**, full store |
| Duplicate-suppression memory | `rememberRetainedFact` (`:4101`) | FIFO-bounded at `2 * MAX_TERMINAL_RECEIPTS` = **256** identities |
| Reclamation (pre-repair) | `reclaimRetainedUnbackedFact` (`:4083`) | iterated **only** `retainedUnbackedFactJobIds` |
| Ownership predicate | `ownsOutstandingObligation` (`:5419`) | the single predicate shared by settlement and barrier membership |
| Delivery fallback gate | `pendingNonNotifyDeliveriesForOwner` | `if (!receipt) continue` |
| Host-owned settlement | `settleTerminalObservation` / `settleDeliveredNonNotifyObservations` | refuses `unknown_execution_state` with neither receipt nor containment disposition |

Production store limits discovered: `MAX_TERMINAL_RECEIPTS = 128` (`:111`), history
`256`. No limit was altered in any arm.

## G04 — W1/W2 C08/C09 outcome (REAL_PRODUCTION_SEAM collection test)

Subject: `apps/vscode/src/sdk/__tests__/resource-retention-vcc03.c08-c09.test.ts`
(real coordinator, production limits, production APIs; the only non-public read is
the incumbent `diagnosticTerminalReceiptCount`).

| ID | Stimulus | Pre-repair | Post-repair |
| --- | --- | --- | --- |
| **C08/control-live-index** | retain A, churn depth 1, 127 admitted, +1 newcomer | `recorded` | `recorded` |
| **C08 (treatment)** | retain A, churn depth **256**, SAME 127 admitted, +1 newcomer | **RED `at_capacity`** | **`recorded`** |
| **C08/matched-control-no-retention** | identical deep churn, retention absent | `recorded` | `recorded` |
| C09a | register -> publish -> settle -> duplicate publication | PASS | PASS |
| C09b/reclaim | retain A -> reclaim under pressure -> republish | PASS | PASS |
| C09b/history-expiry | republish after the FIFO guard entry ages out | PASS (horizon measured) | PASS |
| C09c | pending registration whose early fact was reclaimed | PASS | PASS |

**CAUSE (the genuine defect).** `retainedUnbackedFactJobIds` served TWO unrelated
roles: duplicate suppression (a *bounded* memory) and the *only* index by which a
retained-unbacked receipt could be found for reclamation. A slot whose index entry
had aged out therefore held **no obligation** yet could **never yield** to admitted
work, so a legitimate receipt degraded to `capacity_drop`. The single varied
condition between the control and the treatment is **churn depth**; the treatment's
`churnLeftSlots = 1` proves the churn really rotated the history **without consuming
A**. This is exactly the ACT's forbidden "bounded history loses membership needed by
live resources."

C09 results are stated at their earned level: **no unrestricted once-ever
deduplication is claimed.** C09b/history-expiry measures the horizon (the guard does
not refuse after eviction) instead of implying permanence. C09a's oracle originally
asserted `count === 0`; that was **my own over-strong oracle**, not the production
contract — an identity never early-retained is not covered by the one-retention
guard — and it was replaced by the truthful obligations (no phantom debt, not
drainable, reclaimable non-interference), all of which pass.

## G05 — W2 bounded correction (RESTRICT)

One transition, inside the incumbent receipt lifecycle. No new store, no registry, no
authority, no capacity/retry increase, no public API change, no barrier weakening.

`reclaimRetainedUnbackedFact` now scans the **live `terminalReceipts` store**
(insertion order = age order) instead of the FIFO-bounded set, keeping
`ownsOutstandingObligation` as the unchanged single ownership predicate. Every live
reclaimable receipt is thus discoverable regardless of how far the duplicate history
has rotated, and an owned obligation is still never touched. The bounded set keeps
only its duplicate-suppression role.

Rationale for RESTRICT rather than REMOVE: retention itself is
`REQUIRED_WITH_PROVEN_CALLER` (VCC-02 V01-vs-V07 necessity ablation plus the R1
production ordering), so removing it would delete proven recovery. What was *not*
required was coupling **discoverability** to the bounded duplicate history.

**Post-repair GREEN** (identical stimuli): C08 `recorded`, `retainedIsBlocker=false`,
`admittedConserved=true`; C09a/b/c unchanged. Suite **7/7**, exit `0`. The conserved
predecessor set is **31/31**, exit `0` — zero delta.

## G06 — W3/W4/W5 composition: NOT ESTABLISHED

This ACT closed the bounded resource checkpoint and delivered a causally justified
production repair. It did **not** establish the runtime composition witnesses, and no
substitute is reported.

| Witness | Status | First unavailable boundary |
| --- | --- | --- |
| A02 runtime abort between tool-result production and the commit callback | **NOT ESTABLISHED** | the composed runtime fixture: `agent-runtime.ts:7398` (`state.messages.push` -> `notifyToolResultCommitted`, body at `:12482`) was **located and read**, and `abort(reason, origin, stopAuthority)` at `:3007` is the real authority, but the abort-before-commit ordering was not driven end-to-end |
| A04 HOJO claim -> request dispatch -> afterModel settlement | **NOT ESTABLISHED** (dispatch half) | real `composeHostOwnedJobObservationDelivery` (`host-owned-job-observation-delivery.ts:205`) claim/ack boundaries were read but not driven |
| A05 completion decision with unresolved containment | partially covered by conserved C06/R3 | not re-driven here |
| A08 late committed handoff after fallback settlement | **NOT ESTABLISHED** | `commitDeferredCanonicalObservations` (`:7214`) not driven |
| A11 identity conservation across transports | partially covered by C05/C07/C08 | full before/after identity join not recorded |
| A12 `reevaluateDeferredCompletionBarrier` + TWL admission | **NOT ESTABLISHED** | not driven |
| K01-K06 stagnation/continuation/terminal singularity | **NOT ESTABLISHED** | gated by W3/W4 per the ACT's own ordering |

No direct settlement helper was substituted for a delivery proof, and no coordinator
test was added to stand in for a runtime composition witness.

## G07 — Gates (executed at SUBJECT_HEAD)

| Gate | Command (cwd) | Result |
| --- | --- | --- |
| C08/C09 witness | `bun x vitest run src/sdk/__tests__/resource-retention-vcc03.c08-c09.test.ts` (`apps/vscode`) | **7/7 passed**, exit `0` |
| Conserved predecessor | VCC-01 + VCC-02 + C1 W1 + C1 W2 + dca01c1 (`apps/vscode`) | **31/31 passed**, exit `0` |
| Extension typecheck | `bun run check-types` (`apps/vscode`) | **exit `0`** |
| Repository hygiene | `bun run verify:repository-hygiene` (repo root) | **PASS**, exit `0` (18253 tracked paths, 0 ephemeral root fixtures) |

BASELINE FAILURE DELTA: **0**. No full-suite PASS is claimed — only the gates above
were executed. The `htec01`/`htec02` capacity suites (historically 3-7 fluctuating
failures) were **not** used as evidence and no inference of safety is drawn from any
count.

## G08 — Formal boundary handed to VCC-04 (not executed)

Smallest source-linked transition kernel for the resource subset:

- `recordTerminalReceipt` — admission, retention decision, capacity disposition.
- `retainTerminalFactForLaterObligation` — retention predicates (fail-closed set).
- `reclaimRetainedUnbackedFact` — **the corrected transition**: reclamation is a
  function of the LIVE receipt set and `ownsOutstandingObligation`, never of the
  bounded duplicate history.
- `consumeTerminalReceipt` / `settleTerminalObservation` /
  `settleDeliveredNonNotifyObservations` — discharge with authentic transport.
- `recordNonNotifyTerminalObservation` / `consumeNonNotifyTerminalObservation`.
- `dispose`.

Abstract state must keep **pending registration**, **admitted debt**,
**retained-unbacked fact**, **capacity-drop disposition**, **delivery claim** and
**reservation permit** distinct; a receipt is not a prerequisite for every legitimate
transport.

Invariants with their motivating counterexamples:

1. **Reclamation discoverability** — every live receipt backing no obligation is
   reclaimable *independent of* duplicate-history extent (C08 is the counterexample
   to the pre-repair form).
2. **Capacity non-interference** — an admitted obligation is never displaced by a
   fact backing no obligation (C01).
3. **Ownership/epoch isolation** — foreign/stale owners cannot drain or reclaim (C04).
4. **Evidence conservation** — a retained fact is backing, never a settlement; no
   receipt is fabricated from exhaustion (C06, C07, C09c).
5. **Idempotence** — duplicates neither multiply nor replace authoritative evidence
   (C06, C09a).
6. **Retirement** — disposal/aborted registration reclaim every resource (C05).
7. **Finite-horizon duplicate suppression** — the once-per-identity guard holds only
   while its index entry lives; the model must state the horizon, not assume
   permanence (C09b/history-expiry).
8. **Conditional progress** — settlement needs an authoritative disposition (R3, R4).

Trusted adapters: the manager lifecycle event is the only authoritative terminal-fact
producer; `ownsOutstandingObligation` is the single ownership predicate; a
`capacity_drop` receipt is a truthful transport. **Finiteness of the duplicate history
is an explicit assumption, not an invariant.** Scheduling fairness and correspondence
to the host remain VCC-04 obligations: termination of a local scan proves termination,
never that it is scheduled.

## G09 — Remaining limitations (honest classification)

| Claim | Class | Status |
| --- | --- | --- |
| Reclamation discoverability depended on bounded duplicate history and degraded admitted work | REAL_PRODUCTION_SEAM (C08 treatment vs two matched controls) | ESTABLISHED |
| The correction removes that degradation without evicting admitted backing | REAL_PRODUCTION_SEAM (C08 GREEN, C01-C07 conserved) | ESTABLISHED |
| Duplicate suppression is finite-horizon | REAL_PRODUCTION_SEAM (C09b/history-expiry, horizon measured) | ESTABLISHED |
| **Runtime abort-before-commit (A02), HOJO dispatch (A04), late handoff (A08), completion decision (A12), K01-K06** | not driven | **NOT CLAIMED** |
| Historical cancellation causality / exact incident chain | CAPTURE_INSUFFICIENT | NOT CLAIMED |
| Live/installed dogfood behaviour | NOT_EXECUTED | NOT CLAIMED |

`DOUBLE_COMPLETION_COMMIT_ESTABLISHED=NO`. The historical incident is **not** claimed
repaired; nothing here establishes two authoritative completion commits.

## G10 — Reopen condition

1. Any caller is found that registers a non-notify observation **after** its terminal
   fact (which would reopen whether retention is needed at all).
2. `pendingNonNotifyDeliveriesForOwner` stops requiring a receipt.
3. A retained fact becomes an obligation, or is drained without an outstanding
   obligation.
4. Reclamation ever touches a slot whose identity holds an outstanding obligation.
5. An A02/A04/A08/A12 witness contradicts C01-C09.
6. The duplicate history's finite horizon is shown to matter for a *live* resource
   (the corrected scan makes this structurally impossible for reclamation, but a new
   consumer of the bounded set would reopen it).

VCC-05 packaging/install/live dogfood remain operator-only.
