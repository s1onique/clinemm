# ACT-CLINEMM-TWL-QUANTUM-ENFORCEMENT-RECON-01 — W5 terminal disposition

## 1. The reported observation, explained

**581 charged rounds across three tasks with 0 recorded yields is NOT a defect.**
`yieldCount` counts EXPLICIT yields only. It is incremented in exactly one place
(`Transition.elm:971-975`, inside `yieldQuantum`), which the model can reach
only as the composed item handoff (`yield_quantum` + `select`,
`ledger-tool.ts:772-806`). Quantum exhaustion — the eighth charged round —
commits the same scheduling action but increments NO counter
(`Transition.elm:1124-1134`). No retained live session ever issued a
`yield_quantum`, so 0 is the correct value in every one of them, and the
counter could not have witnessed enforcement even if enforcement had failed.

## 2. Terminal dispositions, reported independently

| Dimension | Disposition | Basis |
|---|---|---|
| Quantum enforcement (accounting) | **QUANTUM_ENFORCEMENT_CONFIRMED** | The 8th charged round commits the boundary; the 9th is refused (`no_active_item`). Live: root charged exactly 8 rounds, then the quantum was released and the item stayed outstanding. Executable: T2, T3. |
| Yield semantics | **YIELD_SEMANTICS_RECONCILED** | A recorded yield = `item.yieldCount`, moved only by an explicit yield; exhaustion never moves it. Established from source (contract.md §1 Q1) and pinned executably (T1, T6, T8). |
| Runtime scheduling bypass | **NOT_REPRODUCED** | Every continuation required a committed `select_item` — the model's own selection or the bounded host continuation. No witness produced unauthorized continuation; T4 shows same-item reselection is a legal, committed renewal. |
| Yield telemetry fidelity | **YIELD_PROJECTION_DEFECT_REPRODUCED** (P2, telemetry only) | The exported counter is named "yields" ("Total recorded quantum yields", `terminal-telemetry-projection.ts:172-173`) but excludes the exhaustion transition. It cannot distinguish "never exhausted" from "exhausted many times and re-selected each time". Counter conservation is intact (T8) — the defect is in what the counter MEANS, not in its arithmetic. |
| Live qualification | **LIVE_CONFIRMED, with a stated capture gap** | Live enforcement was observed in this ACT's own dogfood session (three complete quanta on unsettled obligations, with legal renewals). The residual gap: the exhaustion EVENT is not persisted, so it is reconstructible rather than directly readable. |

## 3. The answers, in one line each

1. **What is a recorded yield?** `item.yieldCount` — incremented only by the explicit `yield_quantum` transition (and the model-facing handoff composed of yield+select). Never by exhaustion.
2. **What happens at exhaustion?** The 8th charged round commits: the item is returned to the parent as unfinished work, `activeItemId` becomes null, the quantum resets to 0/8, the effect is `YieldToParent "quantum_expired"`, and the model is told via a scheduling notice. No scope is withdrawn; nothing is settled.
3. **Who authorizes continued execution?** `select_item` in the Elm kernel — exercised by the model's own `select`, or by the host's bounded continuation after 3 ownerless turns (`TWL_SCHEDULING_GRACE_TURNS`).
4. **Can runtime execution bypass it?** Not the AUTHORIZATION: no round is charged and no item-scoped ledger mutation commits without an owner. But the runtime is not PAUSED: ordinary model turns continue and ordinary engineering tools are not ledger-gated.
5. **Does telemetry faithfully represent the transitions?** No. The yield counter excludes exhaustion, and the exported quantum is the post-reset value (0/8), so the durable ledger cannot reconstruct that a boundary occurred.

## 4. The one defect-shaped finding (P2, telemetry)

- **Violated invariant:** an exported counter that a reader will use as evidence of scheduling transitions must cover the transitions it names.
- **Production boundary:** `apps/vscode/src/sdk/task-work-ledger/terminal-telemetry-projection.ts:172-173,313,363-364,473` (the `yields` field), over a kernel that does not count exhaustion (`apps/vscode/elm/task-work-ledger/src/Transition.elm:1124-1134`).
- **Minimal reproducible witness:** T8 plus the live session — 8 charged rounds, one exhaustion, `telemetry.yields === 0`, `quantum.roundsUsed === 0`.
- **Causal discriminator:** `yieldCount` is the wrong counter for "did a quantum boundary occur"; a boundary counter does not exist anywhere.
- **Candidate repair boundary (NOT implemented — repair is not authorized here):** persist a boundary counter beside `quantum` in the durable sidecar (the Elm model already emits the transition; the host already observes it in `session-host.ts:1352-1376`), and either count it in the telemetry or rename the existing field so it cannot be misread as a boundary count.
- **What remains unproven:** whether any downstream consumer currently misreads the `yields` field as a boundary count. No consumer was shown to do so in this ACT; the finding is that the field CAN be misread.

## 5. What is NOT a defect (explicitly ruled out)

- **581 rounds with 0 yields** — the counter never meant that.
- **An item charged 41 (live) or 93 (retained) rounds** — the quantum bounds an ALLOCATION, and `chargedRoundIds` are cumulative by design (`Transition.elm:1117`). Renewal is legal and bounded per allocation.
- **Re-selecting the same item after a boundary** — a committed renewal (`Transition.elm:799-816`), causally distinguishable from bypass (T4).
- **Runtime continuing to execute at a boundary** — the quantum governs accounting and ownership, not execution pause; nothing in the design claims otherwise.

## 6. Successor recommendation

**Route to a separate TELEMETRY / SCHEDULING-POLICY ACT, not a quantum-enforcement repair.**
The enforcement mechanism works. Two questions remain open and belong to their own owners:
(a) **TELEMETRY (this ACT's P2 finding):** make the exhaustion transition observable in the durable ledger so the exported counters can witness it. Smallest sufficient change: persist a boundary counter beside `quantum`; optionally rename the telemetry `yields` field or include boundaries in it.
(b) **SCHEDULING POLICY (not a defect, an open design question):** renewal is unbounded and always available to the same item, and the runtime is not paused at a boundary. Whether the quantum SHOULD be able to pause execution, force an item switch, or cap cumulative per-item charge is a policy decision this ACT was explicitly forbidden to make (prohibited: quantum-size tuning, new scheduling architecture, forced decomposition policy).

**Not recommended:** any quantum-size change, any second scheduler, any forced switch, any repair to the Elm kernel — the kernel behaved exactly as specified.

## 7. Acceptance criteria

| ID | Criterion | Status | Where |
|---|---|---|---|
| A01 | Yield semantics established from actual source | MET | contract.md §1 Q1; T1 |
| A02 | Legal quantum reset paths inventoried | MET | contract.md §3 (five paths) |
| A03 | Runtime authorization boundary identified | MET | contract.md §1 Q3/Q4 (`select_item`) |
| A04 | Exhaustion exercised through production authority | MET | T2, T3; live LW1–LW3 |
| A05 | Non-cooperative model behavior exercised | MET | T3 (24 rounds) |
| A06 | Legal same-item renewal distinguished from bypass | MET | T4 |
| A07 | Canonical accounting reconciled with projection | MET | T8 (counter conservation holds; meaning does not) |
| A08 | Historical evidence reconciled or explicitly unavailable | MET | historical-reconciliation.json (GRAI and the exact 0/8 snapshot = UNAVAILABLE_FROM_TRACE) |
| A09 | Live evidence classified without overstating observability | MET | live-qualification.json (capture limitation stated) |
| A10 | Terminal disposition supported by executable witnesses | MET | quantum-witnesses.json (8/8 pass) |

## 8. Scope discipline

No production repair, no quantum-size tuning, no new scheduling architecture,
no forced decomposition policy, no provider-specific behaviour, no fabricated
counter, no permanent diagnostic protocol field, no unrelated cleanup. The only
code added is an executable witness suite
(`apps/vscode/src/sdk/__tests__/task-work-ledger.quantum-enforcement-recon01.test.ts`,
8/8 passing) that pins the observed contract; it is left as a passing test with
no artificial expectations.

## 9. Evidence index

| Artifact | Content |
|---|---|
| `contract.md` | source-backed scheduling contract (W1) |
| `historical-reconciliation.json` | 13 retained live sessions reconciled (W2) |
| `quantum-witnesses.json` | T1–T8 executable discrimination (W3) |
| `live-qualification.json` | live evidence and capture limits (W4) |
| `terminal.md` | this document (W5) |
| `SHA256SUMS` | evidence integrity |
| `apps/vscode/src/sdk/__tests__/task-work-ledger.quantum-enforcement-recon01.test.ts` | the executable witnesses themselves |
