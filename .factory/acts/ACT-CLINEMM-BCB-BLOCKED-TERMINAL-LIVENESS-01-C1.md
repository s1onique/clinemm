# ACT-CLINEMM-BCB-BLOCKED-TERMINAL-LIVENESS-01-C1

**Parent:** `ACT-CLINEMM-BCB-BLOCKED-TERMINAL-LIVENESS-01`
**Title:** Bounded conservation and settlement-ownership correction
**Authorization:** GO — inline fix-forward
**Disposition:** `BCB_BLOCKED_TERMINAL_LIVENESS_SOURCE_QUALIFIED`

> The parent repair is accepted and was **not** reopened. The established RED was not
> re-litigated, and the completion mechanism was not redesigned. This correction is bounded to
> (W1) settlement ownership across the asynchronous decision boundary, (W2) the accuracy of the
> conservation evidence, (W3) publication composition, and (W4) qualification and delivery.

## 1. Repository identity

| Field | Value |
| --- | --- |
| `ENTRY_HEAD` | `d70ad3cd13c9e96d9f69539f262362b79259f0d3` (verified — matched the expected entry exactly) |
| `ENTRY_WORKTREE` | clean tracked state; protected stashes conserved (`daf01-wip`, `DJO-01-CORRECTION-02` WIP) |
| `EXIT_HEAD` | `53821d8ee1dc4fe1cb8ace8756238f57bff04566` |
| `ANCESTRY` | entry HEAD is the direct parent of the exit commit; no reset, no rebase, no history rewrite |
| `EXIT_WORKTREE` | clean (verified after commit) |

## 2. W1 — delayed-verdict ownership

`applyBlockedCompletionContinuationOutcome` is invoked from an asynchronous decision boundary:
both production callers fire the enqueue and apply the verdict in a `.then`
(`sdk-session-event-coordinator.ts:3214` fire-and-forget, `:3764` awaited settlement).

New witness: `apps/vscode/src/sdk/__tests__/bcb-blocked-terminal-liveness01-c1.delayed-verdict-ownership.test.ts`
— drives the REAL coordinator, REAL `TurnStateTracker` and the REAL Elm kernel, establishes a
genuine BCB obligation episode, then replays the caller's `.then` body after the intervening
authority has acted.

| Witness | Scenario | Before repair | After repair |
| --- | --- | --- | --- |
| DV-01 | cancellation after evaluation starts, before the verdict is applied | **FAILED** — `error` overwrote the operator's `resumable` | PASS |
| DV-02 | legitimate successor execution superseding the evaluated episode | PASS (incumbent epoch/identity fences) | PASS |
| DV-03 | admitted continuation that has not yet started | PASS (identity conserved, idempotent, no second delivery) | PASS |
| DV-04 | session gone between decision and application | PASS | PASS |

**Defect and narrow repair.** The incumbent fences (identity triple, epoch binding, marker
existence, idempotence) already protected a superseded successor episode, an
admitted-but-unstarted continuation and a gone session — but NOT operator cancellation, because
`SdkController.cancelTask` writes `resumable` directly to the `TurnStateTracker` under
`controller-cancel-task` and never consults the coordinator. The repair is a
settlement-ownership fence at `sdk-session-event-coordinator.ts:4697-4737`, placed after the
epoch/identity fences and **before** the marker stamp, gated to `reason === "stalled_no_progress"`
only. It reuses the INCUMBENT committed-writer-identity mechanism (`getTurnPhaseWriterId` +
`bcbHoldResumablePublished`, the same predicate at L5486-5490) and refuses to settle when the
committed phase is `resumable` and was not published by `session-event-bcb-hold-resumable`.
No timer, no retry, no generation counter, no new lifecycle authority; `delivery_rejected` and
`observation_unavailable` are untouched.

`DELAYED_VERDICT_OWNERSHIP = REPRODUCED_AND_REPAIRED`
`CONTINUATION_OWNERSHIP_CONSERVED = TRUE` (C01/C02/C03 unchanged; 13/13 parent suite green post-commit)

## 3. W2 — corrected conservation evidence

`.factory/evidence/ACT-CLINEMM-BCB-BLOCKED-TERMINAL-LIVENESS-01.md` was corrected in place:

1. **`DUPLICATE_LOGICAL_CONSUMPTION_COUNT=0` WITHDRAWN.** It had been derived from
   *continuation-delivery* counts (`enqueueCompletionContinuation` / `sendLog`), which measure
   the host's continuation sink — not receipt consumption. Replaced by
   `DUPLICATE_CONTINUATION_DELIVERY_COUNT=0`, which is the only quantity those counts support.
2. **Scope corrected** for C04 (injected-projection conservation only, not custody), C05
   (post-consumption RELEASE authority given a harness-set zero-held projection; no real
   consumption performed), C09 ("host-owned" = typed marker + injected projection; no real lease
   store), C10 (the completion-authority decision is injected `authorize`), C11 (the
   epoch-advancing cancellation variant only).
3. **New §4a** separates the evidence classes against EXECUTED incumbent witnesses: real
   observation custody/consumption → `host-owned-terminal-settlement01.hots01-matrix.test.ts`;
   actual completion authority → `completion-authority-elm-real-provider01.test.ts`; actual
   operator cancellation → C11 + DV-01; normal authorized completion → HOTS-01 T01/T20 + Elm
   AUTHORIZE + C10.
4. **Honest boundary recorded:** no single witness establishes the end-to-end claim "a real
   receipt was observed, consumed exactly once, then committed under real Elm authority through
   this coordinator". Only the narrower, independently owned composition is demonstrated.
5. `post-terminal-working-cancel-b2po01-s4-cancel-fence.test.ts` is in the default Vitest
   `exclude` set, so it was **not** executed and is **not** counted.

`OBSERVATION_CUSTODY_EVIDENCE = HOTS-01 W3 matrix, 20/20 EXECUTED (real CommandJobManager / BackgroundNotifyCoordinator / DurableJobLifecycleStore / createCommandStatusTool)`
`COMPLETION_AUTHORITY_EVIDENCE = completion-authority-elm-real-provider01, 5/5 EXECUTED (real Elm.Main.init provider: HOLD→0, AUTHORIZE→1, FAILURE→0+classification)`

## 4. W3 — publication composition

| Layer | Evidence | Class |
| --- | --- | --- |
| real tracker settlement | C01 + DV-01…DV-04 assert the committed phase AND committed writer identity | EXECUTED |
| production publication | `TURN_PHASE_WRITER_MAP` maps `session-event-bcb-blocked-stalled-no-progress` → `error` (`turn-phase-contract.ts:419`) | SOURCE |
| non-working disposition | `turnStateSelectors.test.ts` CUI08 (terminal, `!isRunLive`, not a follow-up slot, queueing disabled) | EXECUTED (12/12) |
| operator recovery affordances | `buttonsForPhase` `case "error"` → `BUTTON_CONFIGS.api_req_failed` (Retry + Start New Task; `enableButtons: true`, composer locked), `api_req_failed_blocked` for `observation_unavailable` | SOURCE |
| live GUI observation | — | **NOT CLAIMED** |

The header selector was **not** modified: no defect was reproduced. The executable
button-selector witnesses failed to COLLECT with `TypeError: undefined is not an object
(evaluating 'z.object')` — pre-existing webview test-environment residue (no
`apps/vscode/webview-ui/` file was modified by this correction), so it is baseline, and the
recovery affordance is claimed at production-source level only.

`PUBLICATION_SELECTOR_COMPOSITION = SELECTOR_EXECUTED_DISPOSITION + SOURCE-LEVEL_RECOVERY_AFFORDANCE (live GUI NOT claimed)`
`TRACKER_SETTLEMENT = EXECUTED (committed phase + committed writer identity)`

## 5. W4 — executed qualification set

| Suite / check | Command scope | Result |
| --- | --- | --- |
| original BCTL-01 suite | vitest `bcb-blocked-terminal-liveness01.bctl01.test.ts` (post-commit) | **13/13 passed** |
| new delayed-verdict witnesses | vitest `…-c1.delayed-verdict-ownership.test.ts` (post-commit) | **4/4 passed** |
| conservation (real seam) | vitest `host-owned-terminal-settlement01.hots01-matrix.test.ts` | **20/20 passed** |
| completion authority | vitest `completion-authority-elm-real-provider01.test.ts` | **5/5 passed** |
| publication disposition | vitest `turnStateSelectors.test.ts` (webview) | **12/12 passed** |
| adjacent incumbents | vitest `hbop01`, `ccslt01`, `bcbobsrv01`, `bcapt01`, `tpc01` | **112 passed / 9 failed — BASELINE RESIDUE** |
| host TypeScript | `bun x tsc --noEmit` (apps/vscode) | **exit 0, clean** |

### Baseline residue — the nine incumbent failures

The nine failures are reported as **residue, not as passing tests**. They are:

- confined to `host-blocked-outcome-publication01.hbop01.test.ts` and one further incumbent file
  (HBOP-30, HBOP-31, HBOP-60 and the sendLog-cardinality cases among them);
- reproduced **identically at the unmodified entry state** by a revert-and-rerun baseline:
  restoring `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` from `d70ad3cd1` reproduced
  `Test Files 2 failed | 3 passed (5)` and `Tests 9 failed | 112 passed (121)` — the same counts
  as with the repair applied;
- the parent ACT recorded the same 112/9 at its own entry state, so the residue pre-dates both
  the parent repair and this correction.

`ACT_INDUCED_FAILURES = 0` (decisive revert-and-rerun witness: identical 9/112 with and without
the fence).

## 6. Terminal disposition records

```text
DISPOSITION                      = BCB_BLOCKED_TERMINAL_LIVENESS_SOURCE_QUALIFIED
TRACKER_SETTLEMENT               = EXECUTED (committed phase + committed writer identity)
DELAYED_VERDICT_OWNERSHIP        = REPRODUCED_AND_REPAIRED (DV-01; fence at coordinator L4697-4737)
CONTINUATION_OWNERSHIP_CONSERVED = TRUE (parent C01/C02/C03 and 13/13 suite green post-commit)
OBSERVATION_CUSTODY_EVIDENCE     = HOTS-01 W3 matrix 20/20 EXECUTED (real production classes)
COMPLETION_AUTHORITY_EVIDENCE    = completion-authority-elm-real-provider01 5/5 EXECUTED (real Elm kernel)
PUBLICATION_SELECTOR_COMPOSITION = non-working disposition EXECUTED (turnStateSelectors CUI08 12/12);
                                   recovery affordance SOURCE-LEVEL; live GUI NOT claimed
ACT_INDUCED_FAILURES             = 0 (identical 9/112 baseline with and without the repair)
DOGFOOD_SOURCE_HEAD              = 53821d8ee1dc4fe1cb8ace8756238f57bff04566
```

## 7. Limitations and operator-owned work

- **Not live-qualified.** No VSIX was built, no extension was installed and no GUI dogfood was
  performed. `LIVE_QUALIFICATION = PENDING_OPERATOR`. Packaging, installation and GUI
  qualification remain operator-owned.
- **Recovery affordance** is established at production-source level plus the executed
  disposition witness; the button-selector suites do not collect in this environment (baseline
  zod module failure), so it is not claimed as an executed button-selector result.
- **No end-to-end receipt-consumption claim.** The composition in §4a of the evidence document is
  a set of narrower, independently owned properties.
- **Scope held.** `delivery_rejected` was not expanded into (no new production defect was
  demonstrated there). No timers, retries, new lifecycle authorities or generalized generation
  infrastructure were added. LEAMAS was untouched and the epic board was not recreated.
